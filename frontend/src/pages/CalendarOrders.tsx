import type { ReactNode } from 'react'
import type { CalendarPlan, TouchedOrder, WaitingOrder } from '../api'
import { useAmount } from '../amount'
import { formatDay } from '../dates'
import { useT } from '../i18n'

// The orders a change of the owner's calendar touches (plan 17, D-024, Q-023), as DS-cake-owner-calendar shows them: in
// "Ce se schimbă", before saving, and under the month, until each customer answers.

/** "azi, la miezul nopții" or "miercuri, 10 februarie, inclusiv": the customer answers until that midnight (D-020). */
function useDeadline(today: string) {
  const { t, lang } = useT()
  return (date: string) => (date <= today ? t('owner_calendar.deadline_today') : t('owner_calendar.deadline', { day: formatDay(date, lang) }))
}

function ByDay<T>({ list, dayOf, children }: { list: T[]; dayOf: (item: T) => string; children: (item: T) => ReactNode }) {
  const { lang } = useT()
  return [...new Set(list.map(dayOf))].sort().map((day) => (
    <section key={day}>
      <h4>{formatDay(day, lang)}</h4>
      <ul>{list.filter((item) => dayOf(item) === day).map(children)}</ul>
    </section>
  ))
}

function About({ order }: { order: TouchedOrder }) {
  const { t } = useT()
  const amount = useAmount()
  return (
    <>
      <span className="label">
        {t(`owner_calendar.order_${order.fulfilment}`, { n: String(order.order) })}
        {order.zone && `, ${order.zone}`}
      </span>
      <span className="what">
        {order.items.map((item, i) => (
          <span key={i}>
            {i > 0 && ' · '}
            <span lang="ro">{item.name}</span>, {amount(item)}
          </span>
        ))}
      </span>
    </>
  )
}

interface TouchedProps {
  plan: CalendarPlan
  /** The server's day. */
  today: string
  /** The owner's own choices, until the server answers with them. */
  chosen: Record<number, string>
  disabled: boolean
  onChoose: (order: number, date: string) => void
}

/** Each order that moves, with the day proposed for it, and each delivery that becomes a pickup. */
export function TouchedOrders({ plan, today, chosen, disabled, onChoose }: TouchedProps) {
  const { t, lang } = useT()
  const deadline = useDeadline(today)
  if (plan.moves.length + plan.pickups.length === 0) return null
  return (
    <>
      <div className="moves">
        <ByDay list={plan.pickups} dayOf={(order) => order.date}>
          {(order) => (
            <li key={order.order} className="move">
              <About order={order} />
              <span className="until">{t('owner_calendar.pickup_at', { from: order.from, to: order.to })}</span>
            </li>
          )}
        </ByDay>
        <ByDay list={plan.moves} dayOf={(order) => order.from}>
          {(order) => {
            const to = order.options.find((o) => o.date === chosen[order.order]) ?? order.options.find((o) => o.date === order.date)
            return (
              <li key={order.order} className="move">
                <About order={order} />
                <select
                  aria-label={t('owner_calendar.proposed_label', { n: String(order.order) })}
                  value={to?.date}
                  disabled={disabled}
                  onChange={(e) => onChoose(order.order, e.target.value)}
                >
                  {order.options.map((o) => (
                    <option key={o.date} value={o.date}>
                      {t('owner_calendar.option', { day: formatDay(o.date, lang), from: o.from, to: o.to })}
                    </option>
                  ))}
                </select>
                {to && <span className={`until${to.answer_until <= today ? ' soon' : ''}`}>{t('owner_calendar.answer', { deadline: deadline(to.answer_until) })}</span>}
              </li>
            )
          }}
        </ByDay>
      </div>
      <p className="hint">
        {plan.moves.length > 0 && t('owner_calendar.moves_hint')} {plan.pickups.length > 0 && t('owner_calendar.pickups_hint')}
      </p>
    </>
  )
}

/** Who still has to answer, with the phone, so that the owner can call. */
export function Waiting({ orders, today }: { orders: WaitingOrder[]; today: string }) {
  const { t, lang } = useT()
  const deadline = useDeadline(today)
  if (orders.length === 0) return null
  return (
    <section className="block waiting" aria-labelledby="waiting-title">
      <h3 id="waiting-title">{t('owner_calendar.waiting', { n: String(orders.length) })}</h3>
      <ul>
        {orders.map(({ order, name, phone, from, date, answer_until }) => (
          <li key={order}>
            <span className="label">{t('owner_calendar.waiting_name', { n: String(order), name })}</span>
            <a className="label" href={`tel:${phone.replace(/[^\d+]/g, '')}`} aria-label={t('owner_calendar.waiting_call', { n: String(order) })}>
              {phone}
            </a>
            <p>{t('owner_calendar.waiting_days', { from: formatDay(from, lang), to: formatDay(date, lang) })}</p>
            <span className="hint">{t('owner_calendar.waiting_until', { deadline: deadline(answer_until) })}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
