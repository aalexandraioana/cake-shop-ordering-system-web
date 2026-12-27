import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { acceptProposal, ApiError, cancelOrder, myOrders, type MyOrder } from '../api'
import { useBasket } from '../basket'
import { formatDay, romanianToday } from '../dates'
import { useT } from '../i18n'
import type { MessageKey } from '../i18n/ro'
import { boxesKey, formatKg, formatLei, piecesKey } from '../money'
import { BASKET_PATH, CHANGE_PARAM } from '../routes'
import './Page.css'
import './MyOrders.css'

/** What just happened to an order, said above the list. */
type Notice = { title: MessageKey; text: MessageKey; order: MyOrder }

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ok'; orders: MyOrder[] }

/** What a status means for the customer; the finished ones need no sentence. */
const STATUS_TEXT: Partial<Record<MyOrder['status'], MessageKey>> = {
  confirmed: 'status.confirmed_text',
  in_production: 'status.confirmed_text', // the status lasts into the next day, when "today" would be wrong
  on_the_way: 'status.on_the_way_text',
  ready_for_pickup: 'status.ready_for_pickup_text',
  unfulfilled: 'status.unfulfilled_text',
  waiting_for_customer: 'status.waiting_for_customer_text',
}

// Screen DS-cake-my-orders, built from its approved mock (docs/design/mocks/DS-cake-my-orders.html): the customer's own
// orders (D-018, C-007), each changed (in the checkout) or cancelled until midnight before its production day (D-008).
// One that no longer fits its day waits for the customer to accept another, until the same midnight (D-020, D-024).
export default function MyOrders() {
  const { t, lang } = useT()
  const { editing, stopEditing } = useBasket()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [asking, setAsking] = useState<MyOrder | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const noticeText = useRef<HTMLParagraphElement>(null)
  const title = useRef<HTMLHeadingElement>(null)

  // Come here by giving up changes: the button pressed is gone.
  const { focus } = (useLocation().state ?? {}) as { focus?: boolean }
  useEffect(() => {
    if (focus) title.current?.focus()
  }, [focus])

  useEffect(() => {
    let live = true
    myOrders()
      .then((orders) => live && setLoad({ status: 'ok', orders }))
      .catch(() => live && setLoad({ status: 'error' }))
    return () => {
      live = false
    }
  }, [attempt])

  // The button that was pressed is gone, so the focus goes to what happened.
  useEffect(() => {
    if (notice) noticeText.current?.focus()
  }, [notice])

  function done(order: MyOrder) {
    // First among the finished ones, where they look for it now; by date after the next load.
    setLoad((l) => (l.status === 'ok' ? { status: 'ok', orders: [order, ...l.orders.filter((o) => o.id !== order.id)] } : l))
    // Changes begun and not saved are for an order that is no more.
    if (editing?.id === order.id) stopEditing()
    setNotice({ title: 'orders.cancelled_title', text: 'orders.cancelled_text', order })
    setAsking(null)
  }

  function accepted(order: MyOrder) {
    setLoad((l) => (l.status === 'ok' ? { status: 'ok', orders: l.orders.map((o) => (o.id === order.id ? order : o)) } : l))
    setNotice({ title: 'orders.accepted_title', text: 'orders.accepted_text', order })
  }

  /** Too late, or another day is proposed by now: the orders as they are say the rest. */
  function notAccepted(order: MyOrder, why: 'late' | 'changed') {
    setNotice({ title: `orders.accept_${why}_title`, text: `orders.accept_${why}_text`, order })
    setAttempt((a) => a + 1)
  }

  const orders = load.status === 'ok' ? load.orders : []
  const next = orders.filter((o) => !o.finished)
  const finished = orders.filter((o) => o.finished)

  return (
    <div className="my-orders">
      <main className="wrap">
        <section className="hero">
          <span className="script write" aria-hidden="true">
            {t('orders.script')}
          </span>
          <h1 className="caps rise" ref={title} tabIndex={-1}>{t('nav.orders')}</h1>
          <div className="diamond grow" aria-hidden="true">
            ◆
          </div>
        </section>

        <div className="list">
          {notice && (
            <p className="notice" role="status" tabIndex={-1} ref={noticeText}>
              <strong>{t(notice.title, { n: String(notice.order.id) })}</strong>
              {t(notice.text, { n: String(notice.order.id), day: formatDay(notice.order.fulfilment_date, lang) })}
            </p>
          )}
          {load.status === 'loading' && (
            <div className="group">
              <p className="state" role="status">
                {t('app.loading')}
              </p>
              {[0, 1].map((i) => (
                <div key={i} className="order skeleton" aria-hidden="true">
                  <span />
                  <span />
                </div>
              ))}
            </div>
          )}
          {load.status === 'error' && (
            <div className="alert load" role="alert">
              <span>{t('orders.load_error')}</span>
              <button
                className="arrow-link"
                type="button"
                onClick={() => {
                  setLoad({ status: 'loading' })
                  setAttempt((a) => a + 1)
                }}
              >
                {t('catalog.retry')}
              </button>
            </div>
          )}
          {load.status === 'ok' && orders.length === 0 && (
            <div className="empty">
              <div className="diamond" aria-hidden="true">
                ◆
              </div>
              <p>{t('orders.empty')}</p>
              <Link className="arrow-link" to="/catalog">
                {t('checkout.empty_link')}
              </Link>
            </div>
          )}
          {next.length > 0 && (
            <section className="group" aria-labelledby="next-title">
              <h2 className="caps" id="next-title">
                {t('orders.next')}
              </h2>
              <ul className="orders">
                {next.map((order) => (
                  <NextOrder key={order.id} order={order} onCancel={() => setAsking(order)} onAccepted={accepted} onNotAccepted={notAccepted} />
                ))}
              </ul>
            </section>
          )}
          {finished.length > 0 && (
            <section className="group" aria-labelledby="finished-title">
              <h2 className="caps" id="finished-title">
                {t('orders.finished')}
              </h2>
              <ul className="orders past-list">
                {finished.map((order) => (
                  <FinishedOrder key={order.id} order={order} />
                ))}
              </ul>
            </section>
          )}
        </div>
      </main>

      <footer className="page-foot">
        <div className="diamond" aria-hidden="true">
          ◆
        </div>
        <p className="label">{t('app.title')}</p>
      </footer>

      {asking && (
        <CancelDialog
          order={asking}
          onDone={done}
          onLate={() => setAttempt((a) => a + 1)}
          onClose={(late) => {
            setAsking(null)
            // Its cancel button is gone, so the dialog has nowhere to give the focus back.
            if (late) title.current?.focus()
          }}
        />
      )}
    </div>
  )
}

function When({ order: { fulfilment, proposal, from, to } }: { order: MyOrder }) {
  const { t } = useT()
  const how = t(`checkout.${fulfilment}`)
  // The day it was for, while another one is proposed.
  const hours = proposal ?? { from, to }
  return <p className="how">{hours.from && hours.to ? t('orders.when', { how, from: hours.from, to: hours.to }) : how}</p>
}

function Products({ items }: { items: MyOrder['items'] }) {
  const { t, lang } = useT()
  return (
    <ul className="what" aria-label={t('checkout.products')}>
      {items.map((item, i) => {
        const amount =
          typeof item.pieces === 'number' ? t(piecesKey(item.pieces), { n: String(item.pieces) }) : item.boxes === null ? formatKg(item.weight_g ?? 0, lang) : t(boxesKey(item.boxes), { n: String(item.boxes) })
        const options = [
          item.message && t('checkout.opt_message', { message: item.message }),
          item.figurines && t('checkout.opt_figurines'),
          item.photo && t('checkout.opt_photo'),
          item.notes && t('orders.opt_notes', { notes: item.notes }),
        ].filter(Boolean)
        return (
          <li key={i}>
            <span className="name">
              <span lang="ro">{item.name}</span>, {amount}
            </span>
            <span className="sum">{t('product.lei', { amount: formatLei(item.estimate, lang) })}</span>
            {options.length > 0 && <span className="opts">{options.join(' · ')}</span>}
          </li>
        )
      })}
    </ul>
  )
}

/** An order of pieces only has an exact total (Q-028); any other is an estimate. */
function Total({ estimate, items }: { estimate: string; items: MyOrder['items'] }) {
  const { t, lang } = useT()
  const exact = items.length > 0 && items.every((item) => typeof item.pieces === 'number')
  return (
    <>
      <dt className="label">{t(exact ? 'product.total_piece' : 'checkout.total')}</dt>
      <dd className="total">
        {exact ? '' : '≈ '}
        {t('product.lei', { amount: formatLei(estimate, lang) })}
      </dd>
    </>
  )
}

interface NextOrderProps {
  order: MyOrder
  onCancel: () => void
  onAccepted: (order: MyOrder) => void
  onNotAccepted: (order: MyOrder, why: 'late' | 'changed') => void
}

function NextOrder({ order, onCancel, onAccepted, onNotAccepted }: NextOrderProps) {
  const { t, lang } = useT()
  const [accepting, setAccepting] = useState<'no' | 'sending' | Refusal>('no')
  const accept = useRef<HTMLButtonElement>(null)
  const n = String(order.id)
  const { collect, proposal } = order
  const sending = accepting === 'sending'
  const refusal = typeof accepting === 'object' ? accepting : null
  // Nobody could deliver it that day (Q-023); once that day has passed, until when it can be collected matters more.
  const instead = order.pickup_instead && !collect && TO_PICK_UP.includes(order.status)
  // The ones that ask something of the customer stand out; the word says it, the colour only repeats it.
  const bad = order.status === 'unfulfilled' || order.status === 'waiting_for_customer' || instead
  const until = { day: formatDay(order.change_until, lang) }

  // Disabled while it was sent, the button lost the focus.
  useEffect(() => {
    if (refusal) accept.current?.focus()
  }, [refusal])

  function statusText(): string | null {
    if (collect) return t(collect.today ? 'status.collect_today_text' : 'status.collect_closed_text', { time: collect.until, day: formatDay(collect.date, lang) })
    if (proposal) return t(proposal.reason === 'no_delivery' ? 'status.no_delivery_text' : 'status.not_made_text')
    if (instead) return t('status.pickup_instead_text')
    const text = STATUS_TEXT[order.status]
    return text ? t(text, { time: order.pickup_until ?? '' }) : null
  }
  const text = statusText()

  async function send() {
    setAccepting('sending')
    try {
      const now = await acceptProposal(order.id, order.fulfilment_date)
      setAccepting('no')
      onAccepted(now)
    } catch (e) {
      const { status, code, kind } = asApiError(e)
      if (status === 409) {
        setAccepting('no')
        onNotAccepted(order, code === 'changed' ? 'changed' : 'late')
      } else if (isLost(status)) {
        // It may have been accepted all the same; asking again changes nothing more (C-007).
        setAccepting({ late: false, title: 'orders.cancel_no_answer_title', text: 'orders.accept_no_answer_text' })
      } else {
        setAccepting({ late: false, title: 'orders.accept_error_title', text: `error.${kind}` })
      }
    }
  }

  const cancel = (
    <button className="linkish label" type="button" disabled={sending} aria-label={t('orders.cancel_label', { n })} onClick={onCancel}>
      {t('orders.cancel')}
    </button>
  )
  const change = `${BASKET_PATH}?${CHANGE_PARAM}=${n}`
  return (
    <li className={`order${bad ? ' bad' : ''}${proposal ? ' moved' : ''}`}>
      <div className="top">
        <div>
          <h3>{formatDay(proposal?.date ?? order.fulfilment_date, lang)}</h3>
          <When order={order} />
        </div>
        <span className="no label">{t('production.no', { n })}</span>
      </div>
      <p className="status">
        <strong>{t(instead ? 'status.pickup_instead' : `status.${order.status}`)}</strong>
        {text && <span>{text}</span>}
      </p>
      {proposal && (
        <div className="offer">
          <span className="label">{t('orders.proposed')}</span>
          <p className="new">
            {formatDay(order.fulfilment_date, lang)}
            {order.from && order.to && `, ${order.from} – ${order.to}`}
          </p>
          <p className="until">{order.change_until === romanianToday() ? t('orders.answer_until_today') : t('orders.answer_until', until)}</p>
        </div>
      )}
      <Products items={order.items} />
      <dl>
        <dt className="label">{t(order.fulfilment === 'delivery' ? 'checkout.placed_address' : 'checkout.placed_where')}</dt>
        <dd>{order.fulfilment === 'delivery' ? order.address : t('checkout.shop')}</dd>
        <dt className="label">{t('checkout.phone')}</dt>
        <dd>{order.phone}</dd>
        {order.recipient_name !== null && (
          <>
            <dt className="label">{t('checkout.recipient')}</dt>
            <dd>{order.recipient_name}</dd>
          </>
        )}
        <Total estimate={order.estimate} items={order.items} />
      </dl>
      {refusal && (
        <p className="field-error" role="alert">
          <strong>{t(refusal.title)}</strong>
          {t(refusal.text)}
        </p>
      )}
      {!order.can_change ? (
        order.status === 'confirmed' && !instead && <p className="until">{t('orders.too_late', until)}</p>
      ) : proposal ? (
        <div className="acts">
          <button className="btn btn-primary" type="button" ref={accept} disabled={sending} aria-label={t('orders.accept_label', { n })} onClick={() => void send()}>
            {t(sending ? 'orders.accepting' : 'orders.accept')}
          </button>
          <Link className="btn btn-outline" to={change} aria-label={t(proposal.reason === 'no_delivery' ? 'orders.other_way_label' : 'orders.other_day_label', { n })}>
            {t(proposal.reason === 'no_delivery' ? 'orders.other_way' : 'orders.other_day')}
          </Link>
          {cancel}
        </div>
      ) : (
        <div className="acts">
          <p className="until">{t('orders.until', until)}</p>
          <Link className="btn btn-outline" to={change} aria-label={t('orders.change_label', { n })}>
            {t('orders.change')}
          </Link>
          {cancel}
        </div>
      )}
    </li>
  )
}

/** A finished pickup still in one of these was never collected; not only "ready", as the clock may have been off that day. */
const TO_PICK_UP: readonly MyOrder['status'][] = ['confirmed', 'in_production', 'ready_for_pickup']

function FinishedOrder({ order }: { order: MyOrder }) {
  const { t, lang } = useT()
  const notCollected = order.fulfilment === 'pickup' && TO_PICK_UP.includes(order.status)
  return (
    <li className="past">
      <details>
        <summary>
          <span>{formatDay(order.fulfilment_date, lang)}</span>
          <span className="st">{t(notCollected ? 'status.not_collected' : `status.${order.status}`)}</span>
          <span className="no label">{t('production.no', { n: String(order.id) })}</span>
        </summary>
        <div className="in">
          {order.unanswered && <p className="until">{t('orders.unanswered')}</p>}
          <When order={order} />
          <Products items={order.items} />
          <dl>
            <Total estimate={order.estimate} items={order.items} />
          </dl>
        </div>
      </details>
    </li>
  )
}

/** Anything else thrown is an answer cut short: no answer. */
const asApiError = (e: unknown) => (e instanceof ApiError ? e : new ApiError('network', 0))
const isLost = (status: number) => status === 0 || status === 502 || status === 504

/** Why it was not cancelled or accepted, as far as is known; `late`: it cannot be any more. */
interface Refusal {
  late: boolean
  title: MessageKey
  text: MessageKey
}

interface CancelDialogProps {
  order: MyOrder
  onDone: (order: MyOrder) => void
  onLate: () => void
  onClose: (late: boolean) => void
}

/** Asks once; a cancelled order cannot be put back (D-020). */
function CancelDialog({ order, onDone, onLate, onClose }: CancelDialogProps) {
  const { t, lang } = useT()
  const dialog = useRef<HTMLDialogElement>(null)
  const [state, setState] = useState<'asking' | 'sending' | Refusal>('asking')
  const sending = state === 'sending'
  const refusal = typeof state === 'object' ? state : null

  useEffect(() => {
    const el = dialog.current
    if (el && !el.open) el.showModal()
  }, [])

  async function send() {
    setState('sending')
    try {
      onDone(await cancelOrder(order.id))
    } catch (e) {
      const { status, kind } = asApiError(e)
      if (status === 409) {
        setState({ late: true, title: 'orders.cancel_late_title', text: 'orders.cancel_late_text' })
        onLate()
      } else if (isLost(status)) {
        // It may have been cancelled all the same; asking again changes nothing more (C-007).
        setState({ late: false, title: 'orders.cancel_no_answer_title', text: 'orders.cancel_no_answer_text' })
      } else {
        setState({ late: false, title: 'orders.cancel_error_title', text: `error.${kind}` })
      }
    }
  }

  return (
    // Escape does not close it while the answer is on its way.
    <dialog ref={dialog} aria-labelledby="cancel-title" onCancel={(e) => sending && e.preventDefault()} onClose={() => onClose(refusal?.late ?? false)}>
      <h2 className="caps" id="cancel-title">
        {t('orders.cancel_title')}
      </h2>
      <p>{t('orders.cancel_text', { n: String(order.id), day: formatDay(order.proposal?.date ?? order.fulfilment_date, lang) })}</p>
      {refusal && (
        <p className="field-error" role="alert">
          <strong>{t(refusal.title)}</strong>
          {t(refusal.text)}
        </p>
      )}
      <div className="two">
        <button className="btn btn-outline" type="button" disabled={sending} onClick={() => dialog.current?.close()}>
          {t(refusal?.late ? 'orders.close' : 'orders.keep')}
        </button>
        {!refusal?.late && (
          <button className="btn btn-primary" type="button" disabled={sending} onClick={() => void send()}>
            {t(sending ? 'orders.cancelling' : 'orders.cancel')}
          </button>
        )}
      </div>
    </dialog>
  )
}
