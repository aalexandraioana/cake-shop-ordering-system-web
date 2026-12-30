// Client for the API: auth (contract C-002: sign-up, login, the current user, logout), the catalog (C-003),
// the owner's menu (C-004), the address check (C-005), orders (C-007),
// the production board (C-008), the courier's route (C-009) and the owner's calendar (C-010). Same origin as the backend (D-004):
// the session cookie travels automatically; POSTs carry the CSRF token.

export type Role = 'customer' | 'confectioner' | 'courier' | 'owner'

export interface User {
  id: number
  name: string
  email: string
  role: Role
  /** The address was confirmed with the emailed link; always true for staff (D-021, plan 10b). */
  email_verified: boolean
}

/** Error cases the UI translates itself (D-005): server texts are never shown. */
export type ApiErrorKind =
  | 'invalid_credentials'
  | 'too_many_attempts'
  | 'forbidden'
  | 'session_expired'
  | 'unauthenticated'
  | 'server'
  | 'network'
  | 'unavailable'
  | 'too_large'

/** Field errors of a 422: codes such as "taken" or "min" per field (C-002), never sentences. */
export type FieldErrors = Record<string, string[]>

/** A date the shop cannot fulfil (C-007): the categories without room and the later possible dates. */
export interface NotFeasible {
  categories: string[]
  alternatives: string[]
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number
  readonly fields: FieldErrors
  /** Seconds to wait before asking again, from a 429's Retry-After header. */
  readonly retryAfter: number | null
  readonly notFeasible: NotFeasible | null
  /** What saving the calendar would do now, from its 409 (C-010). */
  readonly calendar: NotSaved | null
  /** Why, in the server's own word, from a 409: "too_late", "changed"… */
  readonly code: string | null

  constructor(kind: ApiErrorKind, status: number, fields: FieldErrors = {}, retryAfter: number | null = null, notFeasible: NotFeasible | null = null, calendar: NotSaved | null = null, code: string | null = null) {
    super(kind)
    this.kind = kind
    this.status = status
    this.fields = fields
    this.retryAfter = retryAfter
    this.notFeasible = notFeasible
    this.calendar = calendar
    this.code = code
  }
}

const KIND_BY_STATUS: Record<number, ApiErrorKind> = {
  401: 'unauthenticated',
  403: 'forbidden',
  419: 'session_expired',
  413: 'too_large',
  422: 'invalid_credentials',
  429: 'too_many_attempts',
  // The address could not be checked (C-005, C-007): nothing was saved, send it again later.
  503: 'unavailable',
}

function xsrfToken(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/)
  return match ? decodeURIComponent(match[1]) : null
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  const token = xsrfToken()
  if (token) headers.set('X-XSRF-TOKEN', token)

  let response: Response
  try {
    response = await fetch(path, { ...init, headers, credentials: 'include' })
  } catch {
    throw new ApiError('network', 0)
  }

  if (!response.ok) {
    const retryAfter = response.status === 429 ? Number(response.headers.get('Retry-After')) || null : null
    const { fields, notFeasible, calendar, code } = await refusal(response)
    throw new ApiError(KIND_BY_STATUS[response.status] ?? 'server', response.status, fields, retryAfter, notFeasible, calendar, code)
  }
  return response
}

/** What a 422 or a 409 says besides its status. */
async function refusal(response: Response): Promise<{ fields: FieldErrors; notFeasible: NotFeasible | null; calendar: NotSaved | null; code: string | null }> {
  const nothing = { fields: {}, notFeasible: null, calendar: null, code: null }
  if (response.status !== 422 && response.status !== 409) return nothing
  try {
    const body = (await response.json()) as { message?: string; errors?: FieldErrors } & Partial<NotFeasible>
    const notFeasible = body.message === 'not_feasible' ? { categories: body.categories ?? [], alternatives: body.alternatives ?? [] } : null
    return {
      fields: body.errors ?? {},
      notFeasible,
      calendar: body.message === 'has_orders' ? (body as unknown as NotSaved) : null,
      code: response.status === 409 ? (body.message ?? null) : null,
    }
  } catch {
    return nothing
  }
}

export async function csrf(): Promise<void> {
  await request('/sanctum/csrf-cookie')
}

export async function login(email: string, password: string): Promise<User> {
  await csrf()
  const response = await request('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  return (await response.json()) as User
}

export interface SignUpForm {
  name: string
  email: string
  password: string
  age_confirmed: boolean
}

/** Creates a customer account and logs it in (C-002). */
export async function register(form: SignUpForm): Promise<User> {
  await csrf()
  const response = await request('/api/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(form),
  })
  return (await response.json()) as User
}

/** The values of the confirmation email's link, as /confirmare-email received them (C-002). */
export interface EmailLink {
  id: string
  hash: string
  expires: string
  signature: string
}

/** Confirms the address with the link's values; no login needed. A 403 is an expired or wrong link. */
export async function verifyEmail(link: EmailLink): Promise<void> {
  await csrf()
  const query = new URLSearchParams({ expires: link.expires, signature: link.signature })
  await request(`/api/email/verify/${encodeURIComponent(link.id)}/${encodeURIComponent(link.hash)}?${query.toString()}`, { method: 'POST' })
}

/** A new confirmation link for the logged-in customer: at most once a minute and 5 times a day (429). */
export async function resendEmailLink(): Promise<void> {
  await request('/api/email/resend', { method: 'POST' })
}

/** The logged-in user, or null for a guest. */
export async function me(): Promise<User | null> {
  try {
    return (await (await request('/api/me')).json()) as User
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'unauthenticated') return null
    throw error
  }
}

export async function logout(): Promise<void> {
  await request('/api/logout', { method: 'POST' })
}

export type CategoryKey = 'cake' | 'prajituri' | 'tarte' | 'eclere' | 'saratele' | 'bucata'

/** In the shop's order (D-010). */
export const CATEGORIES: readonly CategoryKey[] = ['cake', 'prajituri', 'tarte', 'eclere', 'saratele', 'bucata']

/** The photo types the shop accepts, for customers' photos (D-037) and for products (D-039). */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** A product on sale (C-003). Money is lei as a string with 2 decimals, as the server sends it. */
export interface Product {
  id: number
  category: CategoryKey
  unit: 'cake' | 'box' | 'piece'
  name: string
  description: string | null
  /** One of the two: a single piece is priced per piece, every other product per 100 g. */
  price_per_100g: string | null
  price_per_piece?: string | null
  box_weight_g: number | null
  photo_url: string | null
}

export interface Catalog {
  notice_days: number
  busy_notice_days: number
  products: Product[]
}

export interface Estimate {
  price_per_100g: string | null
  price_per_piece: string | null
  extras: string
  estimate: string
}

export type ItemOptions = { weight_g: number; figurines: boolean } | { boxes: number } | { pieces: number }

/** The products on sale, in the shop's order (C-003); guests too. */
export async function catalog(): Promise<Catalog> {
  return (await (await request('/api/catalog')).json()) as Catalog
}

/** The server's estimate of one configured item (C-003): prices are never computed here. */
export async function estimate(productId: number, options: ItemOptions, signal?: AbortSignal): Promise<Estimate> {
  const query =
    'pieces' in options ? `pieces=${options.pieces}` : 'boxes' in options ? `boxes=${options.boxes}` : `weight_g=${options.weight_g}&figurines=${options.figurines ? 1 : 0}`
  return (await (await request(`/api/catalog/${productId}/estimate?${query}`, { signal })).json()) as Estimate
}

/** A product in the owner's menu (C-004): as in the catalog, plus whether it is on sale. */
export interface MenuProduct extends Product {
  active: boolean
}

/** What the owner typed. The server checks every field (C-004), so a weight that is not a number goes as text. */
export interface MenuForm {
  name: string
  description: string | null
  /** A single piece has a price per piece instead (C-004). */
  price_per_100g?: string
  price_per_piece?: string
  box_weight_g: number | string | null
  active: boolean
}

/** Every product, hidden ones too, in the shop's order (C-004). */
export async function menu(): Promise<MenuProduct[]> {
  return ((await (await request('/api/menu')).json()) as { products: MenuProduct[] }).products
}

async function saveProduct(path: string, method: 'POST' | 'PUT', body: object): Promise<MenuProduct> {
  const response = await request(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return (await response.json()) as MenuProduct
}

/** The category is chosen when adding and stays (D-038). */
export const addProduct = (category: CategoryKey, form: MenuForm) => saveProduct('/api/menu', 'POST', { category, ...form })
export const updateProduct = (id: number, form: MenuForm) => saveProduct(`/api/menu/${id}`, 'PUT', form)

export async function uploadProductPhoto(id: number, photo: Blob): Promise<MenuProduct> {
  const body = new FormData()
  body.append('photo', photo, 'photo.jpg')
  return (await (await request(`/api/menu/${id}/photo`, { method: 'POST', body })).json()) as MenuProduct
}

/** Is an address in a delivery zone (C-005). POST, so the address stays out of URLs and logs; never sent while typing. */
export interface AddressCheck {
  in_zone: boolean
  zone: string | null
  /** The street and town found, never a house number. */
  matched: string | null
}

export async function checkAddress(address: string): Promise<AddressCheck> {
  const response = await request('/api/address-check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address }),
  })
  return (await response.json()) as AddressCheck
}

export type Fulfilment = 'delivery' | 'pickup'

/** One line of an order as the server takes it (C-007). No price: the server sets it. */
export type OrderItem = ChangedLine &
  (
    | { product_id: number; weight_g: number; figurines: boolean; message: string | null; notes: string | null }
    | { product_id: number; boxes: number; notes: string | null }
    | { product_id: number; pieces: number; notes: string | null }
  )

/** Only when an order is changed: which of its lines this is, and whether its photo stays or comes with the request. */
interface ChangedLine {
  id?: number
  photo?: 'keep' | 'new' | null
}

export type DayReason = 'too_soon' | 'too_far' | 'monday' | 'closed' | 'no_delivery' | 'window_full' | 'full'

/** One of the next 60 days: the window or the pickup hours, and why it cannot be picked (null: it can). */
export interface OrderDay {
  date: string
  reason: DayReason | null
  from: string | null
  to: string | null
}

export interface OrderPreview {
  items: Estimate[]
  estimate: string
  days: OrderDay[]
}

/** What the order would cost and the days it can be made for (C-007); nothing is stored. */
/** `order_id`: an order being changed, whose own place counts as free; a 409 means it is too late to change it. */
export async function previewOrder(order: { order_id?: number; fulfilment: Fulfilment; items: OrderItem[] }, signal?: AbortSignal): Promise<OrderPreview> {
  const response = await request('/api/orders/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(order),
    signal,
  })
  return (await response.json()) as OrderPreview
}

export interface NewOrder {
  /** The same id sends the same order again without placing it twice. */
  request_id: string
  fulfilment: Fulfilment
  fulfilment_date: string
  address: string | null
  phone: string
  recipient_name: string | null
  items: OrderItem[]
}

export interface PlacedOrder {
  id: number
  status: string
  fulfilment: Fulfilment
  fulfilment_date: string
  from: string | null
  to: string | null
  address: string | null
  estimate: string
}

/** Places the order (C-007): the order as one JSON field, so numbers stay numbers, and each photo at its item's position. */
export function placeOrder(order: NewOrder, photos: Map<number, Blob>): Promise<PlacedOrder> {
  return sendOrder('/api/orders', order, photos)
}

/** An order already placed, as it should be from now on (C-007). */
export type ChangedOrder = Omit<NewOrder, 'request_id'>

/** Changes an order; a 409 means it is too late. Sent again after no answer, it gives the same order. */
export function changeOrder(id: number, order: ChangedOrder, photos: Map<number, Blob>): Promise<PlacedOrder> {
  return sendOrder(`/api/orders/${id}`, order, photos)
}

async function sendOrder(path: string, order: ChangedOrder, photos: Map<number, Blob>): Promise<PlacedOrder> {
  const body = new FormData()
  body.append('order', JSON.stringify(order))
  for (const [position, photo] of photos) body.append(`photos[${position}]`, photo, 'photo.jpg')
  return (await (await request(path, { method: 'POST', body })).json()) as PlacedOrder
}

/** The parts of a product ticked on the board; a part the product does not have stays false. */
export type ProductionPart = 'product' | 'message' | 'figurines'

export interface BoardItem {
  id: number
  category: CategoryKey
  name: string
  weight_g: number | null
  boxes: number | null
  pieces?: number | null
  message: string | null
  figurines: boolean
  notes: string | null
  /** The customer's reference photo, for the staff only (D-037). */
  photo_url: string | null
  /** Another one once the customer changes the product; its ticks do not count. */
  version: string
  done: Record<ProductionPart, boolean>
}

/** An order as the kitchen sees it (C-008): a number and a zone, no personal data. */
export interface BoardOrder {
  id: number
  fulfilment: Fulfilment
  from: string | null
  to: string | null
  zone: string | null
  items: BoardItem[]
}

export interface BoardDay {
  /** The day it is made; it leaves on `fulfilment_date` (D-009). */
  date: string
  fulfilment_date: string
  /** One for each daily limit; `prajituri` is the one shared by the boxes of prăjituri, tarte and eclere (D-009). */
  capacity: { category: CategoryKey; used: number; capacity: number }[]
  orders: BoardOrder[]
}

/** Today and tomorrow in the kitchen (C-008), for the confectioner and the owner. */
export async function productionBoard(): Promise<BoardDay[]> {
  return ((await (await request('/api/production')).json()) as { days: BoardDay[] }).days
}

const put = (path: string, body: object) =>
  request(path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

/** A 409: the product is no longer the `version` shown, so nothing was ticked. */
export async function saveTick(itemId: number, part: ProductionPart, done: boolean, version: string): Promise<void> {
  await put(`/api/production/items/${itemId}`, { part, done, version })
}

/** An order someone comes for today, with how to reach them: the owner only (D-025, C-008). */
export interface Pickup {
  id: number
  /** A delivery that failed today, now waiting at the shop (D-017). */
  failed_delivery: boolean
  /** Its own day, when it was not collected then: today is the last day it can be (D-020). */
  since?: string
  picked_up_at: string | null
  customer: string
  recipient: string | null
  email: string
  phone: string
  items: { name: string; weight_g: number | null; boxes: number | null; pieces?: number | null }[]
}

export interface TodaysPickups {
  date: string
  from: string | null
  to: string | null
  orders: Pickup[]
}

export async function pickups(): Promise<TodaysPickups> {
  return (await (await request('/api/pickups')).json()) as TodaysPickups
}

/** Marks an order picked up, or puts it back as it was, the same day. */
export async function savePickup(id: number, pickedUp: boolean): Promise<Pickup> {
  return (await (await put(`/api/pickups/${id}`, { picked_up: pickedUp })).json()) as Pickup
}

/** One delivery on today's route (C-009). Times are "12:50" in Romanian time. */
export interface RouteStop {
  order_id: number
  position: number
  address: string
  zone: string | null
  /** The street's point; null when it has none, and then there is no `eta` either. */
  lat: number | null
  lng: number | null
  recipient: string
  phone: string
  items: { name: string; weight_g: number | null; boxes: number | null; pieces: number | null }[]
  eta: string | null
  state: 'next' | 'delivered' | 'problem'
  /** When it was marked. */
  at: string | null
  /** "nu răspunde", "altă problemă" or the courier's own note. */
  problem: string | null
  photo_url: string | null
}

export interface CourierRoute {
  date: string
  from: string | null
  to: string | null
  /** Null until the courier leaves. */
  started_at: string | null
  /** Before the start, the recommended time to leave. */
  departure: string | null
  last_eta: string | null
  stops: RouteStop[]
}

const routeOf = async (path: string, init?: RequestInit) => (await (await request(path, init)).json()) as CourierRoute

/** Today's deliveries, in the order to visit them: the courier only. */
export const courierRoute = () => routeOf('/api/route')

/** Leaves the shop: each customer is emailed. Sent again after no answer, it changes nothing and emails nobody twice. */
export const startRoute = () => routeOf('/api/route/start', { method: 'POST' })

/** A 409: the stop was already marked, and there is no way back (Q-031). */
export function markDelivered(orderId: number, photo: Blob): Promise<CourierRoute> {
  const body = new FormData()
  body.append('photo', photo, 'photo.jpg')
  return routeOf(`/api/route/orders/${orderId}/delivered`, { method: 'POST', body })
}

/** The delivery failed: the customer is emailed, without the note (D-017). A 409 as above. */
export const reportProblem = (orderId: number, problem: 'no_answer' | 'other', note: string | null) =>
  routeOf(`/api/route/orders/${orderId}/problem`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ problem, note }) })

/** Where an order is (D-020). */
export type OrderStatus =
  | 'confirmed'
  | 'in_production'
  | 'on_the_way'
  | 'delivered'
  | 'ready_for_pickup'
  | 'picked_up'
  | 'unfulfilled'
  | 'waiting_for_customer'
  | 'cancelled'

/** One of the customer's own orders (C-007), as it was placed. */
export interface MyOrder {
  id: number
  status: OrderStatus
  fulfilment: Fulfilment
  fulfilment_date: string
  from: string | null
  to: string | null
  /** Until when the shop hands orders over that day. */
  pickup_until: string | null
  address: string | null
  phone: string
  recipient_name: string | null
  estimate: string
  finished: boolean
  /** Ready for pickup and not collected on its day: the last day it still can be (D-020), and whether that is today. */
  collect?: { date: string; until: string; today: boolean }
  /** The server decides: confirmed or waiting for the customer, and no later than `change_until` (D-008). */
  can_change: boolean
  change_until: string
  /** While it waits for the customer: the day it was for, and why another is proposed, which `fulfilment_date` is (D-024). */
  proposal?: { date: string; from: string | null; to: string | null; reason: MoveReason }
  /** Cancelled because the proposed day got no answer. */
  unanswered?: boolean
  /** It was to be delivered, but nobody could and it was already being made (Q-023). */
  pickup_instead?: boolean
  items: {
    name: string
    weight_g: number | null
    boxes: number | null
    pieces?: number | null
    message: string | null
    figurines: boolean
    notes: string | null
    photo: boolean
    estimate: string
  }[]
}

/** The orders to come, the nearest first, then the finished ones, the newest first. */
export async function myOrders(): Promise<MyOrder[]> {
  return ((await (await request('/api/orders')).json()) as { orders: MyOrder[] }).orders
}

/** Cancels an order; a 409 means it is too late. Sent again after no answer, it changes nothing. */
export async function cancelOrder(id: number): Promise<MyOrder> {
  return (await (await request(`/api/orders/${id}/cancel`, { method: 'POST' })).json()) as MyOrder
}

/** Accepts the proposed day, the one shown: a 409 "changed" means another is proposed now, "too_late" that it is over. Sent again, it changes nothing. */
export async function acceptProposal(id: number, date: string): Promise<MyOrder> {
  const response = await request(`/api/orders/${id}/accept`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date }) })
  return (await response.json()) as MyOrder
}

/** One of the customer's orders, to be changed: its lines with their ids and products too (C-007). */
export interface OrderToChange extends MyOrder {
  items: (MyOrder['items'][number] & { id: number; product_id: number })[]
}

export async function orderToChange(id: number): Promise<OrderToChange> {
  return (await (await request(`/api/orders/${id}`)).json()) as OrderToChange
}

/** The marks the owner puts on a day (D-008). */
export interface DayMarks {
  busy: boolean
  closed: boolean
  no_delivery: boolean
}

/** A day of the owner's calendar (C-010). */
export interface OwnerDay extends DayMarks {
  date: string
  /** One for each daily limit, as on the production board; `default` is the usual one. */
  capacity: { category: CategoryKey; used: number; capacity: number; default: number }[]
  /** The numbers of the orders not finished yet: due that day, or made that day for the next one. */
  deliveries: number[]
  pickups: number[]
  made: number[]
}

export interface Notice {
  notice_days: number
  busy_notice_days: number
}

export interface OwnerCalendar extends Notice {
  month: string
  /** The server's day, and the last one that can be changed. */
  today: string
  last_date: string
  /** The month, then the days a range starting in it can reach. */
  days: OwnerDay[]
  waiting?: WaitingOrder[]
}

/** An order whose customer has not answered the proposed day yet, with how to reach them. */
export interface WaitingOrder {
  order: number
  name: string
  phone: string
  from: string
  date: string
  answer_until: string
}

/** Why an order leaves its day (D-024). */
export type MoveReason = 'closed' | 'no_delivery' | 'capacity'

/** An order that a change of the calendar touches. */
export interface TouchedOrder {
  order: number
  fulfilment: Fulfilment
  zone: string | null
  items: { name: string; weight_g: number | null; boxes: number | null; pieces: number | null }[]
}

/** What saving would do to the orders already placed (D-024, Q-023). */
export interface CalendarPlan {
  /** Each goes from its day to `date`, or to another of the `options`, and waits for its customer. */
  moves: (TouchedOrder & { from: string; reason: MoveReason; date: string; options: { date: string; from: string; to: string; answer_until: string }[] })[]
  /** Deliveries already being made: they become pickups that day. */
  pickups: (TouchedOrder & { date: string; from: string; to: string })[]
  /** Already being made on a day to be closed, or without any other free day: nothing can be saved. */
  making: { order: number; date: string }[]
  no_date: { order: number; date: string }[]
  /** Orders ready at the shop whose last day to be collected is closed. */
  collect: { orders: number; date: string; was: string; until: string }[]
}

/** The calendar's 409: the plan as it is now, and the days it is about. */
export type NotSaved = CalendarPlan & { days: OwnerDay[] }

/** A month such as "2027-02"; without one, the current month. */
export async function ownerCalendar(month: string | null): Promise<OwnerCalendar> {
  return (await (await request(`/api/calendar${month ? `?month=${month}` : ''}`)).json()) as OwnerCalendar
}

/** The owner's reports of a month (C-011): totals only, without cancelled and simulated orders. */
export interface OwnerReports {
  month: string
  /** How far the months go. */
  first_month: string
  last_month: string
  /** By the day of delivery or pickup, the product in the most orders first; one of the three quantities is a number. */
  products: { id: number; name: string; orders: number; weight_g: number | null; boxes: number | null; pieces: number | null }[]
  /** The production days with something made on them, each with its limits as on the production board. */
  load: { date: string; capacity: { category: CategoryKey; used: number; capacity: number }[] }[]
  /** Made in the window, after it, before it; not delivered; of past days and never marked by the courier. */
  deliveries: { on_time: number; late: number; early: number; failed: number; unmarked: number }
}

/** A month such as "2027-02"; without one, the current month. */
export async function ownerReports(month: string | null): Promise<OwnerReports> {
  return (await (await request(`/api/reports${month ? `?month=${month}` : ''}`)).json()) as OwnerReports
}

export type ChangedDay = Partial<DayMarks> & { date: string; capacity?: Partial<Record<CategoryKey, number>> }

/** What is left out stays as it is; a day sent without a change only has to fit its capacity. */
export type CalendarChange = Partial<Notice> & { days: ChangedDay[]; moves?: { order: number; date: string }[] }

/** What saving would do to the orders. `moves`: the days the owner chose instead of the nearest. Nothing is saved. */
export async function previewCalendar(change: CalendarChange, signal?: AbortSignal): Promise<CalendarPlan> {
  const response = await request('/api/calendar/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change), signal })
  return (await response.json()) as CalendarPlan
}

/**
 * Saves everything or nothing. `moves` and `pickups` are all the orders the owner saw: when saving would do anything else
 * by now, a 409 brings what it would do (`ApiError.calendar`).
 */
export async function saveCalendar(change: CalendarChange & { pickups?: number[] }): Promise<Notice & { days: OwnerDay[]; waiting?: WaitingOrder[] }> {
  return (await (await put('/api/calendar', change)).json()) as Notice & { days: OwnerDay[]; waiting?: WaitingOrder[] }
}
