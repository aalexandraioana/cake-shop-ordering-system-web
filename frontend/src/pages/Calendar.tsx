import { useState } from 'react'
import type { DayReason, Fulfilment, OrderDay } from '../api'
import { useT, type Lang } from '../i18n'
import type { MessageKey } from '../i18n/ro'

// The checkout's calendar (DS-cake-checkout): one month at a time, from the server's days (C-007). Only a day without
// a reason can be picked; the others say why in words (D-041). Dates are the server's (Romanian time, D-029), so they
// are read and shown in UTC, never through the browser's own time zone.

/** How each reason is said; on the day itself, too soon and too far are only struck through (D-041). */
const SPOKEN: Record<DayReason, MessageKey> = {
  monday: 'calendar.closed',
  closed: 'calendar.closed',
  full: 'calendar.full',
  no_delivery: 'calendar.no_delivery',
  window_full: 'calendar.no_delivery',
  too_soon: 'calendar.too_soon',
  too_far: 'calendar.too_far',
}
const STRUCK_ONLY: readonly DayReason[] = ['too_soon', 'too_far']

const utc = (date: string) => new Date(`${date}T00:00:00Z`)
const iso = (d: Date) => d.toISOString().slice(0, 10)
const locale = (lang: Lang) => (lang === 'ro' ? 'ro-RO' : 'en-GB')
const monthOf = (date: string) => date.slice(0, 7)

function formatDay(date: string, lang: Lang): string {
  return utc(date).toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
}

interface Props {
  /** null until the server has answered once. */
  days: OrderDay[] | null
  /** A newer answer is on its way: the days shown are greyed and cannot be picked. */
  waiting: boolean
  /** Greyed like `waiting`, without saying the days are coming (a product off sale must be removed first). */
  paused?: boolean
  fulfilment: Fulfilment
  picked: string | null
  onPick: (date: string) => void
}

export default function Calendar({ days, waiting, paused = false, fulfilment, picked, onPick }: Props) {
  const { t, lang } = useT()
  const first = days?.[0]?.date
  const last = days?.at(-1)?.date
  const [view, setView] = useState<string | null>(null)

  if (!days || !first || !last) {
    return waiting ? (
      <p className="state" role="status">
        {t('calendar.wait')}
      </p>
    ) : null
  }

  const month = view && view >= monthOf(first) && view <= monthOf(last) ? view : monthOf(first)
  const byDate = new Map(days.map((d) => [d.date, d]))
  const none = days.every((d) => d.reason !== null)
  const greyed = waiting || paused
  const start = utc(`${month}-01`)
  const length = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate()
  const blanks = (start.getUTCDay() + 6) % 7
  const move = (by: number) => setView(iso(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + by, 1))).slice(0, 7))
  const pickedDay = picked ? byDate.get(picked) : undefined

  return (
    <>
      {none && (
        <div className="alert" role="alert">
          <span>
            <strong>{t('calendar.none_title')}</strong>
            {t('calendar.none_text')}
          </span>
        </div>
      )}
      {waiting && (
        <p className="state" role="status">
          {t('calendar.wait')}
        </p>
      )}
      <div>
        <div className="cal-head">
          <button type="button" aria-label={t('calendar.prev')} disabled={month <= monthOf(first)} onClick={() => move(-1)}>
            ←
          </button>
          <h3 id="cal-month" aria-live="polite">
            {start.toLocaleDateString(locale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' })}
          </h3>
          <button type="button" aria-label={t('calendar.next')} disabled={month >= monthOf(last)} onClick={() => move(1)}>
            →
          </button>
        </div>
        <div className={`cal label${greyed ? ' waiting' : ''}`} role="group" aria-labelledby="cal-month" aria-busy={waiting}>
          {t('calendar.weekdays')
            .split(',')
            .map((d, i) => (
              <span key={i} className="dow" aria-hidden="true">
                {d}
              </span>
            ))}
          {Array.from({ length: blanks }, (_, i) => (
            <span key={`b${i}`} />
          ))}
          {Array.from({ length }, (_, i) => {
            const date = `${month}-${String(i + 1).padStart(2, '0')}`
            const reason: DayReason | null = date < first ? 'too_soon' : date > last ? 'too_far' : (byDate.get(date)?.reason ?? null)
            const word = reason && !STRUCK_ONLY.includes(reason) ? SPOKEN[reason] : null
            const open = !reason && !greyed
            return (
              <button
                key={date}
                type="button"
                className="day"
                aria-label={`${formatDay(date, lang)}, ${t(reason ? SPOKEN[reason] : 'calendar.available')}`}
                aria-disabled={reason || greyed ? true : undefined}
                aria-pressed={reason ? undefined : picked === date}
                onClick={open ? () => onPick(date) : undefined}
              >
                <span className="n">{i + 1}</span>
                {word && <small>{t(word)}</small>}
              </button>
            )
          })}
        </div>
      </div>
      <p className="legend">
        <span>
          <span className="swatch" aria-hidden="true" /> {t('calendar.legend_picked')}
        </span>
        <span>{t('calendar.legend_full')}</span>
        <span>{t('calendar.legend_closed')}</span>
        <span>{t('calendar.legend_no_delivery')}</span>
        <span>
          <s>{t('calendar.legend_struck_word')}</s> {t('calendar.legend_struck')}
        </span>
      </p>
      {!none && !waiting && (
        <div className="when" aria-live="polite">
          <span className="label">{t(fulfilment === 'delivery' ? 'checkout.delivery' : 'checkout.pickup')}</span>
          <strong>
            {pickedDay?.from && pickedDay.to
              ? t('calendar.hours', { day: formatDay(pickedDay.date, lang), from: pickedDay.from, to: pickedDay.to })
              : t('calendar.pick')}
          </strong>
        </div>
      )}
    </>
  )
}
