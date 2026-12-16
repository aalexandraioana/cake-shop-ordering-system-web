// Client for the API: auth (contract C-002: sign-up, login, the current user, logout), the catalog (C-003)
// and the owner's menu (C-004). Same origin as the backend (D-004):
// the session cookie travels automatically; POSTs carry the CSRF token.

export type Role = 'customer' | 'confectioner' | 'courier' | 'owner'

export interface User {
  id: number
  name: string
  email: string
  role: Role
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

/** Field errors of a 422: codes such as "taken" or "min" per field (C-002), never sentences. */
export type FieldErrors = Record<string, string[]>

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number
  readonly fields: FieldErrors
  /** Seconds to wait before asking again, from a 429's Retry-After header. */
  readonly retryAfter: number | null

  constructor(kind: ApiErrorKind, status: number, fields: FieldErrors = {}, retryAfter: number | null = null) {
    super(kind)
    this.kind = kind
    this.status = status
    this.fields = fields
    this.retryAfter = retryAfter
  }
}

const KIND_BY_STATUS: Record<number, ApiErrorKind> = {
  401: 'unauthenticated',
  403: 'forbidden',
  419: 'session_expired',
  422: 'invalid_credentials',
  429: 'too_many_attempts',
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
    throw new ApiError(KIND_BY_STATUS[response.status] ?? 'server', response.status, await fieldErrors(response), retryAfter)
  }
  return response
}

async function fieldErrors(response: Response): Promise<FieldErrors> {
  if (response.status !== 422) return {}
  try {
    const body = (await response.json()) as { errors?: FieldErrors }
    return body.errors ?? {}
  } catch {
    return {}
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

export type CategoryKey = 'cake' | 'prajituri' | 'tarte' | 'eclere'

/** In the shop's order (D-010). */
export const CATEGORIES: readonly CategoryKey[] = ['cake', 'prajituri', 'tarte', 'eclere']

/** The photo types the shop accepts, for customers' photos (D-037) and for products (D-039). */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** A product on sale (C-003). Money is lei as a string with 2 decimals, as the server sends it. */
export interface Product {
  id: number
  category: CategoryKey
  unit: 'cake' | 'box'
  name: string
  description: string | null
  price_per_100g: string
  box_weight_g: number | null
  photo_url: string | null
}

export interface Catalog {
  notice_days: number
  busy_notice_days: number
  products: Product[]
}

export interface Estimate {
  price_per_100g: string
  extras: string
  estimate: string
}

export type ItemOptions = { weight_g: number; figurines: boolean } | { boxes: number }

/** The products on sale, in the shop's order (C-003); guests too. */
export async function catalog(): Promise<Catalog> {
  return (await (await request('/api/catalog')).json()) as Catalog
}

/** The server's estimate of one configured item (C-003): prices are never computed here. */
export async function estimate(productId: number, options: ItemOptions, signal?: AbortSignal): Promise<Estimate> {
  const query =
    'boxes' in options ? `boxes=${options.boxes}` : `weight_g=${options.weight_g}&figurines=${options.figurines ? 1 : 0}`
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
  price_per_100g: string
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
