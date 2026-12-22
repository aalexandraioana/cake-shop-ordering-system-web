import { useEffect, useRef, useState, type FocusEvent, type FormEvent, type ReactNode, type Ref } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import {
  ApiError,
  catalog,
  changeOrder,
  checkAddress,
  orderToChange,
  placeOrder,
  previewOrder,
  type Catalog,
  type Fulfilment,
  type NewOrder,
  type OrderDay,
  type OrderItem,
  type OrderPreview,
  type PlacedOrder,
  type Product,
} from '../api'
import { useBasket, type BasketItem } from '../basket'
import { formatDay, locale } from '../dates'
import ResendLink from '../components/ResendLink'
import { useT } from '../i18n'
import type { MessageKey } from '../i18n/ro'
import { bani, boxesKey, formatBani, formatKg, formatLei, MAX_PIECES, piecesKey, piecesOk } from '../money'
import { PieceCount } from '../PieceCount'
import { readPhoto } from '../photos'
import { resizePhoto } from '../resizePhoto'
import { useReveal } from '../reveal'
import { BASKET_PATH, CHANGE_PARAM } from '../routes'
import { untouched } from '../untouched'
import Calendar from './Calendar'
import './Checkout.css'
import './Page.css'

// Screen DS-cake-checkout, built from its approved mock: choosing, sending and the confirmation.
// The same page changes an order already placed (D-018, the mock's "edit" states).
// Prices and days come from the server's preview (C-007); the address is checked when the field is left (C-005).

// The preview is asked once the customer stops changing the order (60 a minute per customer, C-007).
const PREVIEW_DELAY_MS = 600

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ok'; catalog: Catalog }
// `of`: the order it was asked for; after a change, the old answer no longer counts.
type Quote = { of: string } & ({ preview: OrderPreview } | { gone: string[] } | { failed: true; stale?: boolean })
type AddressState =
  | { status: 'idle' }
  | { status: 'checking'; text: string }
  | { status: 'ok'; text: string; matched: string }
  | { status: 'outside' | 'not_found' | 'down'; text: string }

// As the server's check (C-007): 10 to 15 digits, with spaces and a leading +.
const PHONE = /^\s*\+?(?:\s*\d){10,15}\s*$/
/** How many of the server's later days are offered when the chosen one filled up, as in the mock. */
const FREE_DAYS = 3

type Field = 'address' | 'phone' | 'date'
/** Why the chosen day has to be chosen again; `days`: the nearest ones the server offers. */
// `route`: window_full, the 10 places or the route (plan 15), so said for the address.
type DateError = { reason: 'missing' | 'gone' } | { reason: 'filled'; day: string; days: string[]; route: boolean }
/** Said above the button. `focus`: the id of the element the customer goes to. */
interface Refusal {
  title?: MessageKey
  text?: string
  focus?: string
}
interface Sending {
  order: NewOrder
  photos: Map<number, Blob>
  /** The lines' keys, in the order of `order.items`. */
  keys: string[]
}

/** A basket line as the server takes it (C-007): an empty text is no text. */
function orderItem(line: BasketItem): OrderItem {
  const notes = line.notes?.trim() || null
  if (line.pieces !== undefined) return { product_id: line.product_id, pieces: line.pieces, notes }
  if (line.boxes !== undefined) return { product_id: line.product_id, boxes: line.boxes, notes }
  return { product_id: line.product_id, weight_g: line.weight_g ?? 0, figurines: line.figurines ?? false, message: line.message?.trim() || null, notes }
}

/** How a line is ordered: by weight, by the box or by the piece. */
function unitOf(line: BasketItem): Product['unit'] {
  return line.pieces !== undefined ? 'piece' : line.boxes !== undefined ? 'box' : 'cake'
}

/** The number of pieces of a line, typed or stepped. A possible number counts at once, so Enter sends it; one that is
 * not possible is brought into 1 to 300 when the field is left, as in the mock. */
function LinePieces({ id, name, pieces, onPieces }: { id: string; name: string; pieces: number; onPieces: (pieces: number) => void }) {
  const { t } = useT()
  const [text, setText] = useState(String(pieces))
  // Changed elsewhere (another tab, the order loaded again): shown here, without remounting the buttons.
  const [shown, setShown] = useState(pieces)
  if (pieces !== shown) {
    setShown(pieces)
    if (Number(text) !== pieces) setText(String(pieces))
  }
  return (
    <PieceCount
      id={id}
      text={text}
      label={t('product.pieces_of', { name })}
      onText={(next) => {
        setText(next)
        if (piecesOk(next) && Number(next) !== pieces) onPieces(Number(next))
      }}
      onBlur={() => {
        if (piecesOk(text)) return
        const fixed = Math.min(MAX_PIECES, Math.max(1, parseInt(text, 10) || 1))
        setText(String(fixed))
        if (fixed !== pieces) onPieces(fixed)
      }}
    />
  )
}

/** The same line in an order being changed: which one it was, and what happens to its photo (C-007). */
function changedItem(line: BasketItem): OrderItem {
  return { ...(line.saved && { id: line.saved.id }), ...orderItem(line), photo: line.photo ? 'new' : line.saved?.photo ? 'keep' : null }
}

/** An order placed or changed, and whether its price is exact: an order of pieces only, which nothing weighs (Q-028). */
interface Confirmed {
  order: PlacedOrder
  exact: boolean
}

/** What is said differently while a placed order is being changed. */
const EDIT_TEXT: Partial<Record<MessageKey, MessageKey>> = {
  'checkout.gone_text': 'edit.gone_text',
  'checkout.not_sent': 'edit.not_saved',
  'checkout.filled_text': 'edit.filled_text',
  'checkout.route_text': 'edit.route_text',
  'checkout.day_gone_text': 'edit.day_gone_text',
  'checkout.no_answer_text': 'edit.no_answer_text',
  'checkout.send': 'edit.save',
  'checkout.sending': 'edit.saving',
  'checkout.send_again': 'edit.save_again',
}

/** The lines the server said are not on sale: `items.<position>.product_id: unavailable`. */
function unavailable(error: unknown, keys: string[]): string[] {
  if (!(error instanceof ApiError) || error.status !== 422) return []
  return Object.entries(error.fields)
    .filter(([field, codes]) => /^items\.\d+\.product_id$/.test(field) && codes.includes('unavailable'))
    .map(([field]) => keys[Number(field.split('.')[1])])
    .filter((key): key is string => key !== undefined)
}

/** A line the order no longer has: it was changed in another tab or on another device. */
const isStale = (fields: object) => Object.keys(fields).some((field) => /^items\.\d+\.id$/.test(field))

/** `unconfirmed`: the customer's address, while it is still to be confirmed; the order cannot be sent then (D-021). */
export default function Checkout({ unconfirmed }: { unconfirmed?: string } = {}) {
  const { editing, stopEditing } = useBasket()
  const [search] = useSearchParams()
  const [saved, setSaved] = useState<Confirmed | null>(null)
  const asked = Number(search.get(CHANGE_PARAM))
  // Coming here again, as from the header, goes on to the basket.
  const { key } = useLocation()
  const [at, setAt] = useState(key)
  if (at !== key) {
    setAt(key)
    setSaved(null)
  }

  if (saved) return <Placed {...saved} changed />
  if (asked) return <OpenOrder key={asked} id={asked} />
  return (
    <OrderForm
      key={editing?.id ?? 'new'}
      unconfirmed={unconfirmed}
      onChanged={(confirmed) => {
        setSaved(confirmed)
        stopEditing()
      }}
    />
  )
}

/** ?modifica=<number>, from "Comenzile mele": loads that order to be changed here, then shows it as the order. */
function OpenOrder({ id }: { id: number }) {
  const { t } = useT()
  const { editing, startEditing, stopEditing } = useBasket()
  const navigate = useNavigate()
  const [state, setState] = useState<'loading' | 'error' | 'late' | 'missing'>('loading')
  const [attempt, setAttempt] = useState(0)
  // Changes already begun on this order go on.
  const begun = editing?.id === id
  // Changes begun on another order would be lost: the customer says so first.
  const other = editing && !begun ? editing.id : null
  const start = useRef(startEditing)
  useEffect(() => {
    start.current = startEditing
  })

  useEffect(() => {
    if (begun) {
      navigate(BASKET_PATH, { replace: true })
      return
    }
    if (other !== null) return
    let live = true
    orderToChange(id)
      .then((order) => {
        if (!live) return
        if (order.can_change) start.current(order)
        else setState('late')
      })
      .catch((e: unknown) => live && setState(e instanceof ApiError && e.status === 404 ? 'missing' : 'error'))
    return () => {
      live = false
    }
  }, [id, begun, other, attempt, navigate])

  return (
    <Shell order={id}>
      {other !== null && (
        <div className="alert load" role="alert">
          <span>
            {t('edit.other_text', { old: String(other), n: String(id) })}
            <br />
            <Link className="arrow-link" to={BASKET_PATH}>
              {t('edit.other_back', { n: String(other) })}
            </Link>
          </span>
          <button className="arrow-link" type="button" onClick={stopEditing}>
            {t('edit.other_open', { n: String(id) })}
          </button>
        </div>
      )}
      {other === null && state === 'loading' && (
        <p role="status" className="state">
          {t('app.loading')}
        </p>
      )}
      {state === 'late' && <TooLate text="edit.closed_text" />}
      {state === 'missing' && <TooLate title="edit.missing_title" text="edit.missing_text" />}
      {state === 'error' && (
        <div className="alert load" role="alert">
          <span>{t('orders.load_error')}</span>
          <button
            className="arrow-link"
            type="button"
            onClick={() => {
              setState('loading')
              setAttempt((a) => a + 1)
            }}
          >
            {t('catalog.retry')}
          </button>
        </div>
      )}
    </Shell>
  )
}

function TooLate({ title = 'edit.late_title', text }: { title?: MessageKey; text: MessageKey }) {
  const { t } = useT()
  const alert = useRef<HTMLDivElement>(null)
  // The button pressed is gone, or the fields are locked.
  useEffect(() => alert.current?.focus(), [])
  return (
    <div className="alert" role="alert" tabIndex={-1} ref={alert}>
      <span>
        <strong>{t(title)}</strong>
        {t(text)}
        <br />
        <Link className="arrow-link" to="/comenzile-mele">
          {t('nav.orders')}
        </Link>
      </span>
    </div>
  )
}

/** The order being built, or a placed one being changed: the same page, sent to its own address. */
function OrderForm({ onChanged, unconfirmed }: { onChanged: (confirmed: Confirmed) => void; unconfirmed?: string }) {
  const { t, lang } = useT()
  const { items: lines, requestId, editing, setSaving, keepForm, update, remove, clear } = useBasket()
  const form = editing?.form
  const say = (key: MessageKey) => (editing && EDIT_TEXT[key]) || key
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [fulfilment, setFulfilment] = useState<Fulfilment>(form?.fulfilment ?? 'delivery')
  const [quote, setQuote] = useState<Quote | null>(null)
  // The last days the server gave, shown greyed while a newer answer is on its way.
  const [lastDays, setLastDays] = useState<OrderDay[] | null>(null)
  const [picked, setPicked] = useState<string | null>(form?.date ?? null)
  const [address, setAddress] = useState(form?.address ?? '')
  const [check, setCheck] = useState<AddressState>({ status: 'idle' })
  const [phone, setPhone] = useState(form?.phone ?? '')
  const [recipient, setRecipient] = useState(form?.recipient ?? '')
  const [missing, setMissing] = useState<{ address?: boolean; phone?: boolean }>({})
  const [badPhotos, setBadPhotos] = useState<string[]>([])
  const [dateError, setDateError] = useState<DateError | null>(null)
  const [refusal, setRefusal] = useState<Refusal | null>(null)
  const [sending, setSending] = useState(false)
  // Sent without an answer: it may have been saved, so only the very same order can be sent again (C-007).
  const [unanswered, setUnanswered] = useState<Sending | null>(null)
  const [placed, setPlaced] = useState<Confirmed | null>(null)
  // The order's last day for changes passed meanwhile; `unknown`: an earlier try may have been saved.
  const [late, setLate] = useState<'late' | 'unknown' | null>(null)
  const checking = useRef(0)
  /** The address check under way: the server refuses a second one from the same customer meanwhile (C-005). */
  const pending = useRef<Promise<AddressState> | null>(null)
  const busy = useRef(false)
  const mounted = useRef(true)
  const page = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    catalog()
      .then((data) => live && setLoad({ status: 'ok', catalog: data }))
      .catch(() => live && setLoad({ status: 'error' }))
    return () => {
      live = false
    }
  }, [attempt])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // Kept with the order being changed, for the way to the catalog and back.
  const keep = useRef(keepForm)
  useEffect(() => {
    keep.current = keepForm
  })
  const changing = editing !== null
  useEffect(() => {
    if (changing) keep.current({ fulfilment, date: picked, address, phone, recipient })
  }, [changing, fulfilment, picked, address, phone, recipient])

  // The address the order already has is checked once, to show the street it was found on.
  const opened = useRef(false)
  useEffect(() => {
    if (opened.current) return
    // Once, whatever it was: an address typed later is checked when the field is left (C-005).
    opened.current = true
    if (form?.address) runCheck(form.address)
  })

  // The fields can be focused only once they are enabled again, so after the render.
  useEffect(() => {
    if (refusal?.focus) document.getElementById(refusal.focus)?.focus()
  }, [refusal])

  const products = new Map<number, Product>(load.status === 'ok' ? load.catalog.products.map((p) => [p.id, p]) : [])
  const productOf = (line: BasketItem) => {
    const product = products.get(line.product_id)
    // A line whose product changed unit is not on sale as it was chosen.
    return product && product.unit === unitOf(line) ? product : undefined
  }
  // Left as it was ordered, a product no longer sold stays, at its price (D-018).
  const kept = (line: BasketItem) => !productOf(line) && untouched(line)
  const offCatalog = load.status === 'ok' ? lines.filter((line) => !productOf(line) && !kept(line)).map((l) => l.key) : []
  // What the preview is asked for, with the lines' keys (to mark the ones off sale) and the attempt (to ask again).
  const asked = JSON.stringify({ order: { ...(editing && { order_id: editing.id }), fulfilment, items: lines.map(editing ? changedItem : orderItem) }, keys: lines.map((l) => l.key), attempt })
  const current = quote?.of === asked ? quote : null
  const gone = new Set([...offCatalog, ...(current && 'gone' in current ? current.gone : [])])
  const preview = current && 'preview' in current ? current.preview : null
  const failed = load.status === 'error' || (current !== null && 'failed' in current)
  const canAsk = load.status === 'ok' && lines.length > 0 && offCatalog.length === 0
  useReveal(page, `${load.status} ${lines.length > 0}`)

  // The server's estimate and days for the order as it is now; a newer change cancels the older request.
  useEffect(() => {
    if (!canAsk) return
    const { order, keys } = JSON.parse(asked) as { order: { order_id?: number; fulfilment: Fulfilment; items: OrderItem[] }; keys: string[] }
    const controller = new AbortController()
    let timer = setTimeout(() => ask(true), PREVIEW_DELAY_MS)
    function ask(retry: boolean) {
      previewOrder(order, controller.signal)
        .then((answer) => {
          if (controller.signal.aborted) return
          setQuote({ of: asked, preview: answer })
          setLastDays(answer.days)
        })
        .catch((e: unknown) => {
          if (controller.signal.aborted) return
          // At the limit (C-007): wait as long as the server says, then ask once more.
          if (retry && e instanceof ApiError && e.retryAfter) {
            timer = setTimeout(() => ask(false), e.retryAfter * 1000)
            return
          }
          if (e instanceof ApiError && e.status === 409) {
            setLate((l) => l ?? 'late')
            return
          }
          const off = unavailable(e, keys)
          setQuote(off.length ? { of: asked, gone: off } : { of: asked, failed: true, stale: e instanceof ApiError && isStale(e.fields) })
        })
    }
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [asked, canAsk])

  // A picked day the order no longer fits is taken off (it shows why in the calendar).
  if (preview && picked && preview.days.find((d) => d.date === picked)?.reason !== null) setPicked(null)

  function retry() {
    setLoad({ status: 'loading' })
    setAttempt((a) => a + 1)
  }

  function runCheck(text: string) {
    const run = ++checking.current
    setCheck({ status: 'checking', text })
    // The order's own address is not checked again on saving (D-008), so nothing is asked about it here.
    const own = text === editing?.address
    const result = checkAddress(text).then<AddressState, AddressState>(
      (answer) => (answer.in_zone && answer.matched ? { status: 'ok', text, matched: answer.matched } : { status: 'outside', text }),
      (e: unknown) => {
        const notFound = e instanceof ApiError && e.status === 422 && e.fields.address?.includes('not_found')
        // The service down, the limit reached, no network: the same advice, try again (C-005).
        return { status: notFound ? 'not_found' : 'down', text }
      },
    )
    pending.current = own ? result.then((state) => (state.status === 'ok' ? state : { status: 'idle' })) : result
    const latest = pending.current
    latest.then((state) => {
      if (pending.current === latest) pending.current = null
      if (run === checking.current) setCheck(state)
    })
  }

  function leaveAddress(event: FocusEvent<HTMLInputElement>) {
    if (busy.current) return
    const text = event.target.value.trim()
    if (text && (check.status === 'idle' || check.text !== text)) runCheck(text)
  }

  function typeAddress(value: string) {
    setAddress(value)
    setMissing((m) => ({ ...m, address: false }))
    if (check.status !== 'idle') {
      checking.current++
      setCheck({ status: 'idle' })
    }
  }

  function choose(how: Fulfilment) {
    setFulfilment(how)
    // The days offered were for the other way of getting the order.
    setDateError(null)
  }

  function pick(date: string) {
    setPicked(date)
    setDateError(null)
  }

  /** Says which fields to look at and goes to the first one. */
  function refuse(fields: Field[]) {
    const names = fields.map((f) => t(`checkout.field_${f}`))
    const list = new Intl.ListFormat(locale(lang), { type: 'conjunction' }).format(names)
    const FOCUS = { address: 'addr', phone: 'phone', date: 'date-alert' }
    setRefusal({ title: say('checkout.not_sent'), text: t('checkout.check_fields', { fields: list }), focus: FOCUS[fields[0]] })
  }

  function refusePhotos(keys: string[]) {
    setBadPhotos(keys)
    setRefusal({ title: say('checkout.not_sent'), text: t('checkout.check_photo'), focus: `edit-${keys[0]}` })
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy.current) return
    busy.current = true
    setRefusal(null)
    setSending(true)
    setSaving(editing !== null)
    try {
      const order = unanswered ?? (await prepare())
      if (order) await send(order)
    } finally {
      busy.current = false
      setSending(false)
      setSaving(false)
    }
  }

  /** The order as it is on the page, or null when something is missing (said at its place). */
  async function prepare(): Promise<Sending | null> {
    setBadPhotos([])
    setMissing({})
    if (gone.size) {
      setRefusal({ title: say('checkout.not_sent'), text: t('checkout.check_product') })
      return null
    }
    const text = address.trim()
    const fields: Field[] = []
    if (fulfilment === 'delivery') {
      const state = (await pending.current) ?? check
      // The check that was under way may be of an address changed since.
      const refused = (state.status === 'outside' || state.status === 'not_found') && state.text === text
      if (!text) setMissing((m) => ({ ...m, address: true }))
      if (!text || refused) fields.push('address')
    }
    if (!PHONE.test(phone)) {
      setMissing((m) => ({ ...m, phone: true }))
      fields.push('phone')
    }
    if (!picked) {
      setDateError({ reason: 'missing' })
      fields.push('date')
    }
    if (fields.length || !picked) {
      refuse(fields)
      return null
    }

    const photos = new Map<number, Blob>()
    const unreadable: string[] = []
    for (const [position, line] of lines.entries()) {
      if (!line.photo) continue
      try {
        const photo = await readPhoto(line.key)
        if (!photo) throw new Error('the photo is no longer in this browser')
        photos.set(position, await resizePhoto(photo))
      } catch {
        unreadable.push(line.key)
      }
    }
    if (unreadable.length) {
      refusePhotos(unreadable)
      return null
    }
    return {
      order: {
        request_id: requestId,
        fulfilment,
        fulfilment_date: picked,
        address: fulfilment === 'delivery' ? text : null,
        phone: phone.trim(),
        recipient_name: recipient.trim() || null,
        items: lines.map(editing ? changedItem : orderItem),
      },
      photos,
      keys: lines.map((l) => l.key),
    }
  }

  async function send(sent: Sending) {
    const exact = sent.order.items.every((item) => 'pieces' in item)
    try {
      if (editing) {
        const { request_id: _, ...order } = sent.order
        const answer = await changeOrder(editing.id, order, sent.photos)
        // Left meanwhile: the changes stay, and saving them again gives this same order (C-007).
        if (mounted.current) onChanged({ order: answer, exact })
        return
      }
      const answer = await placeOrder(sent.order, sent.photos)
      // Left meanwhile: the basket stays, and sending it again shows this same order (C-007).
      if (!mounted.current) return
      setPlaced({ order: answer, exact })
      clear()
    } catch (e) {
      refused(e, sent)
    }
  }

  function refused(error: unknown, sent: Sending) {
    // Anything else thrown is an answer cut short: no answer.
    const { status, kind, fields, notFeasible } = error instanceof ApiError ? error : new ApiError('network', 0)
    if (status === 0 || (status >= 500 && status !== 503)) {
      setUnanswered(sent)
      setRefusal({ title: 'checkout.no_answer_title', text: t(say('checkout.no_answer_text')) })
      return
    }
    if (status === 409) {
      setLate(unanswered ? 'unknown' : 'late')
      return
    }
    // Only these two say that the order itself was looked at and is not saved; after an unanswered try, any other
    // refusal leaves that try's result unknown.
    if (status !== 422 && status !== 503) {
      setRefusal({ title: unanswered ? undefined : say('checkout.not_sent'), text: t(`error.${kind}`) })
      return
    }
    // The first try may have been saved, and this one compared with it.
    if (editing && unanswered && status === 422) {
      setRefusal({ text: t('edit.unknown_text') })
      return
    }
    setUnanswered(null)

    if (notFeasible) {
      const reason = fields.fulfilment_date?.[0]
      const filled = reason === 'full' || reason === 'window_full'
      setDateError(filled ? { reason: 'filled', day: sent.order.fulfilment_date, days: notFeasible.alternatives.slice(0, FREE_DAYS), route: reason === 'window_full' } : { reason: 'gone' })
      setPicked(null)
      setAttempt((a) => a + 1)
      setRefusal({ focus: 'date-alert' })
      return
    }
    const off = unavailable(error, sent.keys)
    if (off.length) {
      setQuote({ of: asked, gone: off })
      setRefusal({ title: say('checkout.not_sent'), text: t('checkout.check_product') })
      return
    }
    const photoKeys = Object.keys(fields)
      .filter((field) => field.startsWith('photos.'))
      .map((field) => sent.keys[Number(field.split('.')[1])])
      .filter((key) => key !== undefined)
    if (photoKeys.length) {
      refusePhotos(photoKeys)
      return
    }
    if (isStale(fields)) {
      setRefusal({ title: say('checkout.not_sent'), text: t('edit.stale_text') })
      return
    }
    const wrong: Field[] = []
    if (status === 503 || fields.address) {
      const code = fields.address?.[0]
      const text = sent.order.address ?? ''
      if (status === 503) setCheck({ status: 'down', text })
      else if (code === 'outside_zone') setCheck({ status: 'outside', text })
      else if (code === 'not_found') setCheck({ status: 'not_found', text })
      else setMissing((m) => ({ ...m, address: true }))
      wrong.push('address')
    }
    if (fields.phone) {
      setMissing((m) => ({ ...m, phone: true }))
      wrong.push('phone')
    }
    if (fields.fulfilment_date) {
      setDateError({ reason: 'missing' })
      wrong.push('date')
    }
    if (wrong.length) refuse(wrong)
    else setRefusal({ title: say('checkout.not_sent'), text: t('error.server') })
  }

  if (placed) return <Placed {...placed} />

  if (lines.length === 0) {
    return (
      <Shell>
        <div className="empty">
          <p>{t(editing ? 'edit.empty_text' : 'checkout.empty')}</p>
          <Link className="arrow-link" to="/catalog">
            {t('checkout.empty_link')}
          </Link>
        </div>
      </Shell>
    )
  }

  if (current && 'failed' in current && current.stale) {
    return (
      <Shell>
        <div className="alert load" role="alert">
          <span>{t('edit.stale_text')}</span>
        </div>
      </Shell>
    )
  }

  if (failed) {
    return (
      <Shell>
        <div className="alert load" role="alert">
          <span>{t('checkout.load_error')}</span>
          <button className="arrow-link" type="button" onClick={retry}>
            {t('catalog.retry')}
          </button>
        </div>
      </Shell>
    )
  }

  if (load.status === 'loading') {
    return (
      <Shell>
        <p role="status" className="state">
          {t('app.loading')}
        </p>
        <ul className="items" aria-hidden="true">
          {lines.map((line) => (
            <li key={line.key} className="item skeleton">
              <div className="ph">
                <div className="img" />
              </div>
              <span />
              <span />
            </li>
          ))}
        </ul>
      </Shell>
    )
  }

  const { notice_days, busy_notice_days } = load.catalog
  const money = (b: number) => t('product.lei', { amount: formatBani(b, lang) })
  const priced = preview && lines.length === preview.items.length ? preview.items : null
  // An order of pieces only has an exact price (Q-028); any other is an estimate.
  const exact = lines.length > 0 && lines.every((line) => line.pieces !== undefined)
  const about = exact ? '' : '≈ '
  const total = priced && preview ? `${about}${money(bani(preview.estimate))}` : gone.size || failed ? `${about}— lei` : `${about}… lei`
  const locked = sending || unanswered !== null || late !== null
  const addressError = check.status === 'outside' || check.status === 'not_found' || check.status === 'down'
  const addressNote = missing.address ? 'addr-missing' : check.status === 'idle' ? 'addr-hint' : check.status === 'checking' ? 'addr-wait' : check.status === 'ok' ? 'addr-ok' : 'addr-error'
  const ERROR_TEXT = {
    outside: ['checkout.outside_title', 'checkout.outside_text'],
    not_found: ['checkout.not_found_title', 'checkout.not_found_text'],
    down: ['checkout.down_title', 'checkout.down_text'],
  } as const

  return (
    <Shell pageRef={page}>
      <form className="co" noValidate onSubmit={submit}>
        <div>
          <fieldset className="on-scroll" disabled={locked}>
            <legend className="label">
              <span className="num" aria-hidden="true">
                i.
              </span>
              {t('checkout.products')}
            </legend>
            <ul className="items">
              {lines.map((line, i) => {
                const product = gone.has(line.key) ? undefined : productOf(line)
                const stays = !gone.has(line.key) && kept(line)
                const boxesText = line.boxes !== undefined ? t(boxesKey(line.boxes), { n: String(line.boxes) }) : ''
                const options =
                  line.pieces !== undefined
                    ? product
                      ? t('catalog.per_piece', { price: formatLei(priced?.[i]?.price_per_piece ?? product.price_per_piece ?? '0.00', lang) })
                      : t(piecesKey(line.pieces), { n: String(line.pieces) })
                    : line.boxes !== undefined
                    ? product
                      ? `${t('catalog.per_100g', { price: formatLei(priced?.[i]?.price_per_100g ?? product.price_per_100g ?? '0.00', lang) })} · ${t('products.box', { n: String(product.box_weight_g) })}`
                      : boxesText
                    : [
                        formatKg(line.weight_g ?? 0, lang),
                        line.message && t('checkout.opt_message', { message: line.message }),
                        line.figurines && t('checkout.opt_figurines'),
                        (line.photo || line.saved?.photo) && t('checkout.opt_photo'),
                      ]
                        .filter(Boolean)
                        .join(' · ')
                return (
                  <li key={line.key} className={`item${product || stays ? '' : ' gone'}`}>
                    <div className="ph" aria-hidden="true">
                      {product?.photo_url ? <img className="img" src={product.photo_url} alt="" /> : <div className="img" />}
                    </div>
                    {product || stays ? <h3 lang="ro">{product?.name ?? line.saved?.name}</h3> : <h3>{t('checkout.gone_title')}</h3>}
                    <p className="opts">{options}</p>
                    {stays && <p className="kept">{t('edit.kept')}</p>}
                    {!product && !stays && (
                      <p className="field-error">
                        <strong>{t('checkout.gone_error')}</strong>
                        {t(say('checkout.gone_text'))}
                      </p>
                    )}
                    {product && badPhotos.includes(line.key) && (
                      <p className="field-error">
                        <strong>{t('checkout.photo_title')}</strong>
                        {t('checkout.photo_text')}
                      </p>
                    )}
                    <div className="acts">
                      {product && unitOf(line) === 'cake' && (
                        <Link className="label" inert={locked} id={`edit-${line.key}`} to={`/catalog/${line.product_id}?linie=${line.key}`}>
                          {t('checkout.edit')}
                        </Link>
                      )}
                      {product && line.boxes !== undefined && (
                        <div className="stepper" role="group" aria-label={t('product.boxes')}>
                          <button type="button" aria-label={t('product.fewer')} disabled={line.boxes <= 1} onClick={() => update(line.key, { boxes: (line.boxes ?? 1) - 1 })}>
                            −
                          </button>
                          <output aria-live="polite">{boxesText}</output>
                          <button type="button" aria-label={t('product.more_boxes')} onClick={() => update(line.key, { boxes: (line.boxes ?? 1) + 1 })}>
                            +
                          </button>
                        </div>
                      )}
                      {product && line.pieces !== undefined && <LinePieces id={`pieces-${line.key}`} name={product.name} pieces={line.pieces} onPieces={(pieces) => update(line.key, { pieces })} />}
                      <button type="button" className="linkish label" onClick={() => remove(line.key)}>
                        {t('checkout.remove')}
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
            <Link className="arrow-link" inert={locked} to="/catalog">
              {t('checkout.more')}
            </Link>
          </fieldset>

          <fieldset className="on-scroll" disabled={locked}>
            <legend className="label">
              <span className="num" aria-hidden="true">
                ii.
              </span>
              {t('checkout.how')}
            </legend>
            <div className="choices">
              {(['delivery', 'pickup'] as const).map((how) => (
                <label key={how} className="choice">
                  <input type="radio" name="how" value={how} checked={fulfilment === how} onChange={() => choose(how)} />
                  <span className="t">{t(how === 'delivery' ? 'checkout.delivery' : 'checkout.pickup')}</span>
                  <span className="s">{t(how === 'delivery' ? 'checkout.free' : 'checkout.pickup_sub')}</span>
                </label>
              ))}
            </div>
            {fulfilment === 'delivery' && (
              <div className="field">
                <label htmlFor="addr">{t('checkout.address')}</label>
                <input
                  id="addr"
                  type="text"
                  autoComplete="street-address"
                  maxLength={255}
                  placeholder={t('checkout.address_placeholder')}
                  value={address}
                  onChange={(e) => typeAddress(e.target.value)}
                  onBlur={leaveAddress}
                  aria-invalid={addressError || missing.address || undefined}
                  aria-describedby={addressNote}
                />
                {missing.address && (
                  <p className="field-error" id="addr-missing">
                    <strong>{t('checkout.placed_address')}</strong>
                    {t('checkout.address_missing')}
                  </p>
                )}
                {check.status === 'idle' && !missing.address && (
                  <p className="hint" id="addr-hint">
                    {t('checkout.address_hint')}
                  </p>
                )}
                {check.status === 'checking' && (
                  <p className="hint" id="addr-wait" role="status">
                    {t('checkout.address_wait')}
                  </p>
                )}
                {check.status === 'ok' && (
                  <div className="found" id="addr-ok" role="status">
                    <span>
                      <strong>{t('checkout.address_ok')}</strong>
                      {check.matched}
                    </span>
                    <span className="osm">{t('checkout.osm')}</span>
                  </div>
                )}
                {addressError && (
                  <div className="field-error" id="addr-error">
                    <strong>{t(ERROR_TEXT[check.status][0])}</strong>
                    {t(ERROR_TEXT[check.status][1])}
                    {check.status === 'down' && (
                      <>
                        <br />
                        <button className="arrow-link" type="button" onClick={() => runCheck(check.text)}>
                          {t('checkout.check_again')}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
            <div className="field">
              <label htmlFor="phone">{t('checkout.phone')}</label>
              <input
                id="phone"
                type="tel"
                autoComplete="tel"
                required
                maxLength={30}
                placeholder={t('checkout.phone_placeholder')}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value)
                  setMissing((m) => ({ ...m, phone: false }))
                }}
                aria-invalid={missing.phone || undefined}
                aria-describedby={missing.phone ? 'phone-error phone-hint' : 'phone-hint'}
              />
              {missing.phone && (
                <p className="field-error" id="phone-error">
                  <strong>{t('checkout.phone')}</strong>
                  {t('checkout.phone_error')}
                </p>
              )}
              <p className="hint" id="phone-hint">
                {t('checkout.phone_hint')}
              </p>
            </div>
            <div className="field">
              <label htmlFor="recipient">
                {t('checkout.recipient')} <span className="opt">{t('product.optional')}</span>
              </label>
              <input id="recipient" type="text" autoComplete="off" maxLength={120} value={recipient} onChange={(e) => setRecipient(e.target.value)} aria-describedby="recipient-hint" />
              <p className="hint" id="recipient-hint">
                {t('checkout.recipient_hint')}
              </p>
            </div>
          </fieldset>

          <fieldset className="on-scroll" disabled={locked}>
            <legend className="label">
              <span className="num" aria-hidden="true">
                iii.
              </span>
              {t('checkout.date')}
            </legend>
            <p className="hint">{t('checkout.date_hint', { notice: String(notice_days), busy: String(busy_notice_days) })}</p>
            {dateError && (
              <div className="alert" id="date-alert" role="alert" tabIndex={-1}>
                <span>
                  <strong>
                    {t(dateError.reason === 'filled' ? 'checkout.filled_title' : dateError.reason === 'gone' ? 'checkout.day_gone_title' : 'checkout.date')}
                  </strong>
                  {dateError.reason === 'missing' && t('checkout.date_missing')}
                  {dateError.reason === 'gone' && t(say('checkout.day_gone_text'))}
                  {dateError.reason === 'filled' && (
                    <>
                      {t(say(dateError.route ? 'checkout.route_text' : 'checkout.filled_text'), { day: dateError.route ? formatDay(dateError.day, lang) : sentence(formatDay(dateError.day, lang)), old: editing ? formatDay(editing.fulfilment_date, lang) : '' })}
                      {dateError.days.length > 0 && (
                        <>
                          {' '}
                          {t('checkout.filled_days')}
                          <span className="free-days">
                            {dateError.days.map((day) => (
                              <button key={day} type="button" onClick={() => pick(day)}>
                                {formatDay(day, lang)}
                              </button>
                            ))}
                          </span>
                        </>
                      )}
                    </>
                  )}
                </span>
              </div>
            )}
            <Calendar
              days={preview?.days ?? lastDays}
              waiting={!preview && gone.size === 0 && !late}
              paused={gone.size > 0}
              fulfilment={fulfilment}
              picked={picked}
              onPick={pick}
            />
          </fieldset>
        </div>

        <section className="summary on-scroll" aria-labelledby="sum-title">
          <h2 id="sum-title" className="label">
            {t(exact ? 'product.estimate_piece' : 'checkout.estimate')}
          </h2>
          <dl aria-busy={!preview}>
            {lines.map((line, i) => {
              const product = gone.has(line.key) ? undefined : productOf(line)
              const name = product?.name ?? (!gone.has(line.key) && kept(line) ? line.saved?.name : undefined)
              if (name === undefined) return null
              const est = priced?.[i]
              if (line.pieces !== undefined) {
                return [
                  <dt key={`${line.key}-t`}>
                    <span lang="ro">{name}</span>, {t(piecesKey(line.pieces), { n: String(line.pieces) })}
                  </dt>,
                  <dd key={`${line.key}-d`}>{est ? money(bani(est.estimate)) : '— lei'}</dd>,
                ]
              }
              if (line.boxes !== undefined) {
                return [
                  <dt key={`${line.key}-t`}>{t('product.line_box', { name, boxes: t(boxesKey(line.boxes), { n: String(line.boxes) }) })}</dt>,
                  <dd key={`${line.key}-d`}>{est ? money(bani(est.estimate)) : '— lei'}</dd>,
                ]
              }
              return [
                <dt key={`${line.key}-t`}>{t('checkout.line_cake', { name, weight: formatKg(line.weight_g ?? 0, lang) })}</dt>,
                <dd key={`${line.key}-d`}>{est ? money(bani(est.estimate) - bani(est.extras)) : '— lei'}</dd>,
                line.figurines && <dt key={`${line.key}-ft`}>{t('product.figurines')}</dt>,
                line.figurines && <dd key={`${line.key}-fd`}>{est ? money(bani(est.extras)) : '— lei'}</dd>,
              ]
            })}
            <dt>{t(fulfilment === 'delivery' ? 'checkout.delivery' : 'checkout.pickup')}</dt>
            <dd>{t('checkout.free')}</dd>
            <dt className="total">{t(exact ? 'product.total_piece' : 'checkout.total')}</dt>
            <dd className="total">{total}</dd>
          </dl>
          <p className="note">{t(exact ? 'checkout.note_exact' : 'checkout.note')}</p>
          {editing && !late && <p className="note">{t('edit.note', { day: formatDay(editing.change_until, lang) })}</p>}
          {late && <TooLate text={late === 'unknown' ? 'edit.late_unknown_text' : 'edit.late_text'} />}
          {!late && refusal?.text && (
            <div className="alert" role="alert">
              <span>
                {refusal.title && <strong>{t(refusal.title)}</strong>}
                {refusal.text}
              </span>
            </div>
          )}
          {unconfirmed !== undefined && (
            <div className="verify" id="verify">
              <p>
                <strong>{t('checkout.verify_title')}</strong>
                {t('checkout.verify_text', { email: unconfirmed })}
              </p>
              <ResendLink look="link" />
            </div>
          )}
          {/* An order is sent only with its estimate on the screen; a product off sale is said on submit. */}
          {!late && (
            <button
              className="btn btn-primary"
              type="submit"
              disabled={unconfirmed !== undefined || sending || (!unanswered && !preview && gone.size === 0)}
              aria-describedby={unconfirmed !== undefined ? 'verify' : undefined}
            >
              {t(say(sending ? 'checkout.sending' : unanswered ? 'checkout.send_again' : 'checkout.send'))}
            </button>
          )}
          {sending && (
            <p className="note" role="status">
              {t('checkout.send_wait')}
            </p>
          )}
        </section>
      </form>
    </Shell>
  )
}

/** "joi, 10 decembrie" → "Joi, 10 decembrie", at the start of a sentence. */
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** The order was placed, or changed: what the server saved, never what the form says. */
function Placed({ order, exact, changed = false }: Confirmed & { changed?: boolean }) {
  const { t, lang } = useT()
  useEffect(() => document.getElementById('placed-title')?.focus(), [])
  const delivery = order.fulfilment === 'delivery'
  const day = formatDay(order.fulfilment_date, lang)
  return (
    <Shell bare>
      <section className="placed">
        <span className="script write" aria-hidden="true">
          {t(changed ? 'edit.saved_script' : 'checkout.placed_script')}
        </span>
        <h1 className="caps" id="placed-title" tabIndex={-1}>
          {t(changed ? 'edit.saved_title' : 'checkout.placed_title')}
        </h1>
        <div className="diamond" aria-hidden="true">
          ◆
        </div>
        <dl>
          <dt className="label">{t('checkout.placed_number')}</dt>
          <dd>{order.id}</dd>
          <dt className="label">{t(delivery ? 'checkout.delivery' : 'checkout.pickup')}</dt>
          <dd>{order.from && order.to ? t('calendar.hours', { day, from: order.from, to: order.to }) : day}</dd>
          <dt className="label">{t(delivery ? 'checkout.placed_address' : 'checkout.placed_where')}</dt>
          <dd>{delivery ? order.address : t('checkout.shop')}</dd>
          <dt className="label">{t(exact ? 'product.total_piece' : 'checkout.total')}</dt>
          <dd className="sum">
            {exact ? '' : '≈ '}
            {t('product.lei', { amount: formatBani(bani(order.estimate), lang) })}
          </dd>
        </dl>
        <p className="note">
          {t(delivery ? (exact ? 'checkout.placed_note_delivery_exact' : 'checkout.placed_note_delivery') : exact ? 'checkout.placed_note_pickup_exact' : 'checkout.placed_note_pickup')}
        </p>
        <Link className="arrow-link" to={changed ? '/comenzile-mele' : '/catalog'}>
          {t(changed ? 'nav.orders' : 'checkout.placed_back')}
        </Link>
      </section>
    </Shell>
  )
}

/**
 * The page around every state: the way back, the heading (not when `bare`), the footer. `order`: the placed order being
 * opened; once open, it is the one being changed.
 */
function Shell({ children, pageRef, bare = false, order }: { children: ReactNode; pageRef?: Ref<HTMLDivElement>; bare?: boolean; order?: number }) {
  const { t } = useT()
  const { editing } = useBasket()
  const changing = order ?? editing?.id
  return (
    <div className="checkout-page" ref={pageRef}>
      <main className="wrap">
        {!bare && (
          <>
            <Link className="back label" to={changing ? '/comenzile-mele' : '/catalog'}>
              {t(changing ? 'nav.orders' : 'nav.catalog')}
            </Link>
            <div className="page-head">
              <span className="label kicker rise">{changing ? t('edit.kicker', { n: String(changing) }) : t('checkout.kicker')}</span>
              <h1 className="caps rise">{t(changing ? 'edit.title' : 'checkout.title')}</h1>
              <div className="diamond grow" aria-hidden="true">
                ◆
              </div>
            </div>
          </>
        )}
        {children}
      </main>
      <footer className="page-foot">
        <div className="diamond" aria-hidden="true">
          ◆
        </div>
        <p className="label">{t('app.title')}</p>
      </footer>
    </div>
  )
}
