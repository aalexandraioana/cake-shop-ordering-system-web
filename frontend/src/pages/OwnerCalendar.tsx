import { useEffect, useRef, useState, type RefObject } from 'react'
import { ApiError, ownerCalendar, previewCalendar, saveCalendar, type CalendarPlan, type CategoryKey, type ChangedDay, type DayMarks, type Notice, type OwnerDay, type WaitingOrder } from '../api'
import { addDays, formatDay, formatSpan, locale, romanianToday, utc } from '../dates'
import { useT } from '../i18n'
import type { MessageKey } from '../i18n/ro'
import { TouchedOrders, Waiting } from './CalendarOrders'
import './Page.css'
import './OwnerCalendar.css'

/** The longest range, and the most days in one save (C-010). */
const MAX_DAYS = 62
/** Changes closer together than this are asked about once, when they stop: the server finishes every request it gets. */
const QUIET_MS = 300
const MAX_NOTICE = 60
/** What − and + change: cakes and boxes by 5, single pieces by 25. */
const stepOf = (category: CategoryKey) => (category === 'bucata' ? 25 : 5)
/** From here up the panel stands beside the month; on a smaller screen it is below it. */
const WIDE = 1100

const monthOf = (date: string) => date.slice(0, 7)
const isMonday = (date: string) => utc(date).getUTCDay() === 1
const isSunday = (date: string) => utc(date).getUTCDay() === 0
/** These ask to reload the page or log in again, and the changes are only in this page. */
const RELOAD: readonly MessageKey[] = ['owner_calendar.outdated', 'error.session_expired', 'error.unauthenticated']
const plural = (n: number) => (n === 1 ? 'one' : n % 100 >= 1 && n % 100 <= 19 ? 'few' : 'many')
const limitName = (category: CategoryKey): MessageKey => (category === 'prajituri' ? 'production.capacity_boxes' : `category.${category}`)

interface Loaded extends Notice {
  today: string
  last_date: string
  days: Record<string, OwnerDay>
  waiting: WaitingOrder[]
}

/** What the owner changed on a day and has not saved. */
type Edit = Partial<DayMarks> & { capacity?: Partial<Record<CategoryKey, number>> }
type Change = { was: OwnerDay; now: OwnerDay }
const MARKS = ['busy', 'no_delivery', 'closed'] as const
type Saving = 'no' | 'saving' | 'refused' | { saved: Sent } | { failed: MessageKey }
/** How many customers were asked for another day, and told to come to the shop. */
type Sent = { moves: number; pickups: number }

/** What the server said saving would do to the orders, and to which question. */
interface Answer {
  asked: string
  /** The question without the owner's own choices of a day: a list stays on the screen while only those change. */
  about: string
  plan: CalendarPlan | null
  failed: boolean
}

const byDate = (days: OwnerDay[]) => Object.fromEntries(days.map((d) => [d.date, d]))

function edited(day: OwnerDay, edit: Edit | undefined): OwnerDay {
  if (!edit) return day
  const { capacity, ...marks } = edit
  return { ...day, ...marks, capacity: day.capacity.map((l) => ({ ...l, capacity: capacity?.[l.category] ?? l.capacity })) }
}

/** The limits that are no longer what they were, each with what it was. */
const changedLimits = ({ was, now }: Change) => now.capacity.map((l, i) => ({ ...l, was: was.capacity[i].capacity })).filter((l) => l.capacity !== l.was)

/** More is ordered than can be made. What is made today, or before, stays as it is (D-024). */
const isOver = (day: OwnerDay, today: string) => day.date > today && !day.closed && day.capacity.some((l) => l.used > l.capacity)

const changedMarks = ({ was, now }: Change) => MARKS.filter((mark) => now[mark] !== was[mark])

/** Days one after the other become one span; `skipMonday`: a Monday left out does not cut it. */
function spansOf(dates: string[], skipMonday: boolean): [string, string][] {
  const spans: [string, string][] = []
  for (const date of dates) {
    const last = spans.at(-1)
    const next = last && addDays(last[1], 1)
    if (last && next && (date === next || (skipMonday && isMonday(next) && date === addDays(next, 1)))) last[1] = date
    else spans.push([date, date])
  }
  return spans
}

// Screen DS-cake-owner-calendar, built from its approved mock (docs/design/mocks/DS-cake-owner-calendar.html): each day's
// load and marks, and the notice (C-010, D-008, D-009). Changes wait in the browser until they are saved together, with
// what they do to the orders already placed: the server says it first, the owner sends it (plan 17, D-024).
export default function OwnerCalendar() {
  const { t, lang } = useT()
  const [calendar, setCalendar] = useState<Loaded | null>(null)
  // null: the server's current month.
  const [month, setMonth] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [loadFailed, setLoadFailed] = useState(false)
  const [range, setRange] = useState<{ from: string; to: string } | null>(null)
  const [edits, setEdits] = useState<Record<string, Edit>>({})
  const [noticeEdit, setNoticeEdit] = useState<Partial<Notice>>({})
  const [saving, setSaving] = useState<Saving>('no')
  // The days the owner chose for orders that move, instead of the nearest.
  const [picks, setPicks] = useState<Record<number, string>>({})
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [tries, setTries] = useState(0)
  // The last question answered: not asked again, and after a refused save its answer is already here.
  const answered = useRef<string | null>(null)
  const changedAt = useRef(0)
  // Changes when a save starts and when it ends.
  const saves = useRef(0)
  // A day was chosen on a small screen, where the panel is below the month.
  const toPanel = useRef(false)
  const panel = useRef<HTMLElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  const done = useRef<HTMLDivElement>(null)
  const refusal = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    const before = saves.current
    ownerCalendar(month)
      .then(({ days, today, last_date, notice_days, busy_notice_days, waiting = [] }) => {
        if (!live) return
        // Asked before a save ended, it may bring the old days back: ask again.
        if (saves.current !== before) return setAttempt((a) => a + 1)
        setCalendar((c) => ({ today, last_date, notice_days, busy_notice_days, waiting, days: { ...c?.days, ...byDate(days) } }))
      })
      .catch(() => live && setLoadFailed(true))
    return () => {
      live = false
    }
  }, [month, attempt])

  useEffect(() => {
    if (!toPanel.current) return
    toPanel.current = false
    panel.current?.scrollIntoView({ block: 'start' })
    title.current?.focus({ preventScroll: true })
  }, [range])

  // The save button was disabled while saving, or is gone: the focus goes where the answer is.
  useEffect(() => {
    if (saving === 'refused') refusal.current?.focus({ preventScroll: true })
    else if (typeof saving === 'object') ('saved' in saving ? done : saveButton).current?.focus({ preventScroll: true })
  }, [saving])

  const today = calendar?.today ?? romanianToday()
  const shown = month ?? monthOf(today)
  const start = utc(`${shown}-01`)
  const length = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate()
  const loaded = calendar?.days[`${shown}-01`] !== undefined
  const from = range?.from ?? today
  const to = range?.to ?? from

  const dayOf = (date: string): OwnerDay | undefined => calendar?.days[date] && edited(calendar.days[date], edits[date])
  const days = (n: number) => t(`owner_calendar.days_${plural(n)}`, { n: String(n) })

  const chosen: string[] = []
  for (let date = from; date <= to; date = addDays(date, 1)) chosen.push(date)
  const notice: Notice = { notice_days: calendar?.notice_days ?? 0, busy_notice_days: calendar?.busy_notice_days ?? 0, ...noticeEdit }
  const changes: Change[] = Object.keys(edits)
    .sort()
    .map((date) => ({ was: calendar!.days[date], now: dayOf(date)! }))
    .filter((c) => changedMarks(c).length > 0 || changedLimits(c).length > 0)
  const changedNotice = (['notice_days', 'busy_notice_days'] as const).filter((key) => calendar && notice[key] !== calendar[key])
  const changed = changes.length > 0 || changedNotice.length > 0
  const busy = saving === 'saving'

  // Only what was changed here: the rest may have been changed on another screen since this one was opened.
  const changedDays: ChangedDay[] = changes.map((c) => {
    const limits = changedLimits(c)
    return {
      date: c.now.date,
      ...Object.fromEntries(changedMarks(c).map((mark) => [mark, c.now[mark]])),
      ...(limits.length > 0 && { capacity: Object.fromEntries(limits.map((l) => [l.category, l.capacity])) }),
    }
  })
  const sentNotice: Partial<Notice> = Object.fromEntries(changedNotice.map((key) => [key, notice[key]]))

  /** What to send, with the days as the server last gave them, and what to ask first; nothing when no order can be touched. */
  function sending(known: Record<string, OwnerDay>) {
    const day = (date: string) => known[date] && edited(known[date], edits[date])
    // A chosen day already over its capacity is made to fit, even without another change.
    const over = from === to && known[from] && isOver(day(from), today) && !changedDays.some((d) => d.date === from)
    const days = over ? [...changedDays, { date: from }] : changedDays
    // On a closed day also the orders ready at the shop, which it does not list; a pickup does not need the courier.
    const orders = days.some(({ date }) => day(date).no_delivery && !day(date).closed && !known[date].no_delivery && known[date].deliveries.length > 0) || days.some(({ date }) => isOver(day(date), today))
    const closing = days.some(({ date }) => day(date).closed && !known[date].closed)
    const listed = orders || days.some(({ date }) => day(date).closed && !known[date].closed && [...known[date].deliveries, ...known[date].pickups, ...known[date].made].length > 0)
    const change = { ...sentNotice, days }
    const moves = Object.entries(picks).map(([order, date]) => ({ order: Number(order), date }))
    const about = JSON.stringify(change)
    return { change, about, asked: (orders || closing) && days.length <= MAX_DAYS ? JSON.stringify({ ...change, ...(moves.length > 0 && { moves }) }) : null, listed }
  }
  const { change, about, asked, listed } = calendar ? sending(calendar.days) : { change: null, about: '', asked: null, listed: false }
  const plan = asked !== null && answer?.about === about ? answer.plan : null
  const searching = asked !== null && answer?.asked !== asked
  const searchFailed = asked !== null && answer?.asked === asked && answer.failed

  useEffect(() => {
    if (asked === null || answered.current === asked) return
    const controller = new AbortController()
    const settle = (next: (before: Answer | null) => Answer) => {
      if (controller.signal.aborted) return
      answered.current = asked
      setAnswer(next)
    }
    // The first change is asked about at once; the ones right after it, once they stop.
    const now = Date.now()
    const wait = now - changedAt.current < QUIET_MS ? QUIET_MS : 0
    changedAt.current = now
    const timer = setTimeout(() => {
      previewCalendar(JSON.parse(asked), controller.signal)
        .then((plan) => settle(() => ({ asked, about, plan, failed: false })))
        .catch(() => settle((before) => ({ asked, about, plan: before?.about === about ? before.plan : null, failed: true })))
    }, wait)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [asked, about, tries])

  function searchAgain() {
    answered.current = null
    setAnswer((a) => a && { ...a, asked: '' })
    setTries((n) => n + 1)
  }

  function forgetOrders() {
    answered.current = null
    setPicks({})
    setAnswer(null)
  }

  function choose(order: number, date: string) {
    setPicks((all) => ({ ...all, [order]: date }))
    setSaving('no')
  }

  function move(by: number) {
    setLoadFailed(false)
    setMonth(monthOf(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + by, 1)).toISOString()))
  }

  function retry() {
    setLoadFailed(false)
    setAttempt((a) => a + 1)
  }

  function select(date: string) {
    setRange({ from: date, to: date })
    if (!busy) setSaving('no')
    toPanel.current = window.innerWidth < WIDE
  }

  function edit(dates: string[], change: Edit) {
    setEdits((all) => ({
      ...all,
      ...Object.fromEntries(dates.map((d) => [d, { ...all[d], ...change, capacity: { ...all[d]?.capacity, ...change.capacity } }])),
    }))
    setSaving('no')
  }

  function editNotice(change: Partial<Notice>) {
    setNoticeEdit((n) => ({ ...n, ...change }))
    setSaving('no')
  }

  function reset() {
    setEdits({})
    setNoticeEdit({})
    forgetOrders()
    setSaving('no')
    // The button is disabled now.
    title.current?.focus({ preventScroll: true })
  }

  async function save() {
    if (!change) return
    saves.current += 1
    setSaving('saving')
    const moves = plan?.moves.map(({ order, date }) => ({ order, date })) ?? []
    const pickups = plan?.pickups.map(({ order }) => order) ?? []
    try {
      const saved = await saveCalendar({ ...change, ...(moves.length > 0 && { moves }), ...(pickups.length > 0 && { pickups }) })
      saves.current += 1
      setCalendar((c) => c && { ...c, notice_days: saved.notice_days, busy_notice_days: saved.busy_notice_days, waiting: saved.waiting ?? c.waiting, days: { ...c.days, ...byDate(saved.days) } })
      setEdits({})
      setNoticeEdit({})
      forgetOrders()
      setSaving({ saved: { moves: moves.length, pickups: pickups.length } })
    } catch (e) {
      saves.current += 1
      const error = e instanceof ApiError ? e : null
      if (error?.calendar && calendar) {
        // The orders changed meanwhile: with the days as they are now, the panel says what saving would do.
        const days = byDate(error.calendar.days)
        const now = sending({ ...calendar.days, ...days })
        answered.current = now.asked
        setCalendar((c) => c && { ...c, days: { ...c.days, ...days } })
        setAnswer({ asked: now.asked ?? '', about: now.about, plan: error.calendar, failed: false })
        setSaving('refused')
      } else {
        // A 422 is a day that has passed since the page was opened: the screen sends no other wrong value.
        setSaving({ failed: error?.status === 422 ? 'owner_calendar.outdated' : `error.${error?.kind ?? 'server'}` })
      }
    }
  }

  return (
    <div className="owner-calendar">
      <main className="wrap">
        <section className="hero">
          <span className="label kicker rise">{t('role.owner')}</span>
          <span className="script write" aria-hidden="true">
            {t('owner_calendar.script')}
          </span>
          <h1 className="caps rise">{t('nav.calendar')}</h1>
          <div className="diamond grow" aria-hidden="true">
            ◆
          </div>
          <p className="italic rise">{t('owner_calendar.lead')}</p>
        </section>

        <div className="layout">
          <section aria-labelledby="month">
            <div className="month-head">
              <button className="icon-btn" type="button" aria-label={t('calendar.prev')} disabled={!calendar || shown <= monthOf(today)} onClick={() => move(-1)}>
                ‹
              </button>
              <h2 className="caps" id="month" aria-live="polite">
                {start.toLocaleDateString(locale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' })}
              </h2>
              <button className="icon-btn" type="button" aria-label={t('calendar.next')} disabled={!calendar || shown >= monthOf(calendar.last_date)} onClick={() => move(1)}>
                ›
              </button>
            </div>
            {!loaded && loadFailed && (
              <div className="alert load" role="alert">
                <span>{t('owner_calendar.load_error')}</span>
                <button className="arrow-link" type="button" onClick={retry}>
                  {t('catalog.retry')}
                </button>
              </div>
            )}
            {!loaded && !loadFailed && (
              <p className="state" role="status">
                {t('app.loading')}
              </p>
            )}
            {(loaded || !loadFailed) && (
              <div className="grid label" role="group" aria-labelledby="month">
                {t('calendar.weekdays')
                  .split(',')
                  .map((d, i) => (
                    <span key={i} className="dow" aria-hidden="true">
                      {d}
                    </span>
                  ))}
                {Array.from({ length: (start.getUTCDay() + 6) % 7 }, (_, i) => (
                  <span key={`gap${i}`} />
                ))}
                {Array.from({ length }, (_, i) => {
                  const date = `${shown}-${String(i + 1).padStart(2, '0')}`
                  const day = dayOf(date)
                  if (!day || !calendar) return <span key={date} className="day skeleton" />
                  return (
                    <Day
                      key={date}
                      day={day}
                      today={date === today}
                      past={date < today}
                      open={date >= today && date <= calendar.last_date}
                      chosen={date >= from && date <= to}
                      onSelect={() => select(date)}
                    />
                  )
                })}
              </div>
            )}

            {calendar && (
              <>
                <ul className="legend label">
                  <li>{t('owner_calendar.legend_load')}</li>
                  <li>
                    <u>{t('owner_calendar.today')}</u>
                  </li>
                  <li>
                    <b aria-hidden="true">↑</b>
                    {t('owner_calendar.raised')}
                  </li>
                  <li>
                    <b aria-hidden="true">◆</b>
                    {t('owner_calendar.busy')}
                  </li>
                  <li>
                    <b aria-hidden="true">⊘</b>
                    {t('owner_calendar.no_delivery')}
                  </li>
                  <li>
                    <span className="hatch" aria-hidden="true" />
                    {t('owner_calendar.closed')}
                  </li>
                </ul>
                <section className="block notice" aria-labelledby="notice-title">
                  <h3 id="notice-title">{t('owner_calendar.notice')}</h3>
                  {(['notice_days', 'busy_notice_days'] as const).map((key) => (
                    <div key={key} className="cap-row">
                      <span className="label">{t(key === 'notice_days' ? 'owner_calendar.notice_normal' : 'owner_calendar.notice_busy')}</span>
                      <Stepper
                        label={t(key === 'notice_days' ? 'owner_calendar.notice_normal_label' : 'owner_calendar.notice_busy_label')}
                        value={notice[key]}
                        min={1}
                        max={MAX_NOTICE}
                        step={1}
                        disabled={busy}
                        onValue={(n) => editNotice({ [key]: n })}
                      />
                    </div>
                  ))}
                  <p className="hint">{t('owner_calendar.notice_hint')}</p>
                </section>
                <Waiting orders={calendar.waiting} today={today} />
              </>
            )}
          </section>

          {calendar && (
            <section className="panel" aria-labelledby="sel-title" ref={panel}>
              <h2 className="caps" id="sel-title" ref={title} tabIndex={-1}>
                {formatSpan(from, to, lang, formatDay)}
              </h2>
              <div className="range">
                <label className="label" htmlFor="until">
                  {t('owner_calendar.until')}
                </label>
                <select id="until" aria-describedby="until-hint" value={to} disabled={busy} onChange={(e) => setRange({ from, to: e.target.value })}>
                  {Array.from({ length: MAX_DAYS }, (_, i) => addDays(from, i))
                    .filter((date) => date <= calendar.last_date && calendar.days[date])
                    .map((date) => (
                      <option key={date} value={date}>
                        {date === from ? t('owner_calendar.only_this_day') : formatDay(date, lang)}
                      </option>
                    ))}
                </select>
                <p className="hint" id="until-hint">
                  {t('owner_calendar.until_hint')}
                </p>
              </div>

              <div className="block">
                <h3>{t(from === to ? 'owner_calendar.production' : 'owner_calendar.production_range')}</h3>
                {from !== to ? (
                  <p className="note-none">{t('owner_calendar.production_range_text')}</p>
                ) : isSunday(from) ? (
                  <p className="note-none">{t('owner_calendar.production_sunday')}</p>
                ) : (
                  <>
                    <p className="sub">{t('owner_calendar.production_for', { day: formatDay(addDays(from, 1), lang) })}</p>
                    <div>
                      {dayOf(from)?.capacity.map((limit) => (
                        <Limit key={limit.category} limit={limit} disabled={busy} onValue={(n) => edit([from], { capacity: { [limit.category]: n } })} />
                      ))}
                    </div>
                    <p className="hint">{t('owner_calendar.capacity_hint')}</p>
                  </>
                )}
              </div>

              <div className="block">
                <h3 id="due-title">
                  {from === to ? t('owner_calendar.due', { day: formatDay(from, lang) }) : t('owner_calendar.due_range', { days: days(chosen.length) })}
                </h3>
                {from === to && isMonday(from) && <p className="note-none">{t('owner_calendar.monday')}</p>}
                <ul className="toggles" aria-labelledby="due-title">
                  {MARKS.map((mark) => {
                    // Nothing is delivered or picked up on a Monday: it can only be closed.
                    const on = mark === 'closed' ? chosen : chosen.filter((d) => !isMonday(d))
                    if (on.length === 0) return null
                    const marked = on.filter((d) => dayOf(d)?.[mark]).length
                    return (
                      <li key={mark}>
                        <label>
                          <input
                            type="checkbox"
                            disabled={busy}
                            checked={marked === on.length}
                            ref={(input) => {
                              if (input) input.indeterminate = marked > 0 && marked < on.length
                            }}
                            onChange={(e) => edit(on, { [mark]: e.target.checked })}
                          />
                          <span>
                            <span className="t">
                              {mark !== 'closed' && <b aria-hidden="true">{mark === 'busy' ? '◆' : '⊘'}</b>}
                              {t(`owner_calendar.mark_${mark}`)}
                            </span>{' '}
                            <span className="h">
                              {t(`owner_calendar.mark_${mark}_hint`, { days: days(notice.busy_notice_days), normal: String(notice.notice_days) })}
                            </span>
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              </div>

              <Effect
                calendar={calendar}
                changes={changes}
                notice={notice}
                changed={changed}
                saving={saving}
                isClosed={(date) => dayOf(date)?.closed ?? false}
                isBusy={(date) => dayOf(date)?.busy ?? false}
                plan={plan}
                search={searchFailed ? 'failed' : searching ? (listed && !plan ? 'shown' : 'quiet') : null}
                picks={picks}
                onChoose={choose}
                onSearch={searchAgain}
                refs={{ saveButton, done, refusal }}
                onSave={save}
                onReset={reset}
              />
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
    </div>
  )
}

interface DayProps {
  day: OwnerDay
  today: boolean
  past: boolean
  /** It can be changed. */
  open: boolean
  chosen: boolean
  onSelect: () => void
}

function Day({ day, today, past, open, chosen, onSelect }: DayProps) {
  const { t, lang } = useT()
  const cakes = day.capacity[0]
  const none = isSunday(day.date)
  const raised = day.capacity.some((l) => l.capacity > l.default)
  const over = !none && cakes.used > cakes.capacity
  const said = [
    formatDay(day.date, lang),
    today && t('owner_calendar.today'),
    past && t('owner_calendar.past'),
    none ? t('owner_calendar.no_production') : t('owner_calendar.load', { used: String(cakes.used), capacity: String(cakes.capacity) }),
    over && t('owner_calendar.over'),
    raised && t('owner_calendar.raised'),
    day.busy && t('owner_calendar.busy'),
    day.no_delivery && t('owner_calendar.no_delivery'),
    day.closed && t('owner_calendar.closed'),
  ]
  const look = ['day', none && 'none', day.closed && 'closed', today && 'today']
  return (
    <button
      type="button"
      className={look.filter(Boolean).join(' ')}
      aria-label={said.filter(Boolean).join(', ')}
      aria-disabled={!open || undefined}
      aria-pressed={open ? chosen : undefined}
      onClick={open ? onSelect : undefined}
    >
      <span className="top">
        <span className="d">{Number(day.date.slice(8))}</span>
        <span className="marks">
          {raised && '↑'}
          {day.busy && '◆'}
          {day.no_delivery && '⊘'}
        </span>
      </span>
      <span className={`load${over ? ' over' : ''}`}>{none ? '—' : `${cakes.used} / ${cakes.capacity}`}</span>
      {!none && (
        <span className="meter">
          <span style={{ width: `${Math.min(100, Math.round((100 * cakes.used) / cakes.capacity))}%` }} />
        </span>
      )}
    </button>
  )
}

interface StepperProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  disabled: boolean
  onValue: (value: number) => void
}

/** − and +, to the next round number, never past the ends. */
function Stepper({ label, value, min, max, step, disabled, onValue }: StepperProps) {
  const { t } = useT()
  return (
    <span className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label={t('product.less')} disabled={disabled || value <= min} onClick={() => onValue(Math.max(min, (Math.ceil(value / step) - 1) * step))}>
        −
      </button>
      <output>{value}</output>
      <button type="button" aria-label={t('product.more')} disabled={disabled || value >= max} onClick={() => onValue(Math.min(max, (Math.floor(value / step) + 1) * step))}>
        +
      </button>
    </span>
  )
}

function useOrdered() {
  const { t } = useT()
  return ({ category, used }: { category: CategoryKey; used: number }) =>
    used === 1 ? t(category === 'cake' ? 'owner_calendar.ordered_one_cake' : 'owner_calendar.ordered_one') : t('owner_calendar.ordered', { n: String(used) })
}

function Limit({ limit, disabled, onValue }: { limit: OwnerDay['capacity'][number]; disabled: boolean; onValue: (value: number) => void }) {
  const { t } = useT()
  const ordered = useOrdered()
  const { category, capacity, default: usual } = limit
  const of = category === 'prajituri' || category === 'saratele' || category === 'bucata' ? `${t(`owner_calendar.of_${category}`)} · ` : ''
  return (
    <div className="cap-row">
      <span className="name">
        <span className="label">{t(limitName(category))}</span>
        <span className="booked">
          {of}
          {ordered(limit)}
          {capacity !== usual && (
            <>
              {' · '}
              <span className="was">{t('owner_calendar.usual', { n: String(usual) })}</span>
            </>
          )}
        </span>
      </span>
      <Stepper
        label={t('owner_calendar.capacity_label', { limit: t(limitName(category)).toLowerCase() })}
        value={capacity}
        min={1}
        max={usual * 2}
        step={stepOf(category)}
        disabled={disabled}
        onValue={onValue}
      />
    </div>
  )
}

interface EffectProps {
  calendar: Loaded
  changes: Change[]
  notice: Notice
  changed: boolean
  saving: Saving
  isClosed: (date: string) => boolean
  isBusy: (date: string) => boolean
  /** What it does to the orders, as the server said; null while it is not known, or when it touches none. */
  plan: CalendarPlan | null
  /** The free days are being looked for ("shown": there is no list yet to look at), or could not be. */
  search: 'shown' | 'quiet' | 'failed' | null
  picks: Record<number, string>
  onChoose: (order: number, date: string) => void
  onSearch: () => void
  refs: { saveButton: RefObject<HTMLButtonElement | null>; done: RefObject<HTMLDivElement | null>; refusal: RefObject<HTMLDivElement | null> }
  onSave: () => void
  onReset: () => void
}

/** What saving would change, or why it cannot be saved, with the buttons. */
function Effect({ calendar, changes, notice, changed, saving, isClosed, isBusy, plan, search, picks, onChoose, onSearch, refs, onSave, onReset }: EffectProps) {
  const { t, lang } = useT()
  const days = (n: number) => t(`owner_calendar.days_${plural(n)}`, { n: String(n) })
  const orders = (n: number) => t(`owner_calendar.orders_${plural(n)}`, { n: String(n) })
  const tooMany = changes.length > MAX_DAYS
  const { making = [], no_date: noDate = [] } = plan ?? {}
  const stopped = making.length + noDate.length > 0 || tooMany
  const saved = typeof saving === 'object' && 'saved' in saving ? saving.saved : null
  const failed = typeof saving === 'object' && 'failed' in saving ? saving.failed : null
  const moves = plan?.moves.length ?? 0
  const pickups = plan?.pickups.length ?? 0

  /** What happens to the orders already placed. */
  function ordersEffect(): string[] {
    if (!plan) return []
    const parts: string[] = []
    const from = new Set(plan.moves.map((m) => m.from))
    const over = from.size === 1 && plan.moves.every((m) => m.reason === 'capacity')
    if (moves > 0) {
      parts.push(t(`owner_calendar.effect_${over ? 'over' : 'move'}${moves === 1 ? '_one' : ''}`, { orders: orders(moves), day: formatDay([...from][0], lang) }))
    }
    if (pickups === 1) parts.push(t('owner_calendar.effect_instead_one'))
    if (pickups > 1) parts.push(t('owner_calendar.effect_instead', { deliveries: t(plural(pickups) === 'many' ? 'owner_calendar.deliveries_many' : 'owner_calendar.deliveries_few', { n: String(pickups) }) }))
    for (const group of plan.collect) {
      const was = utc(group.was).toLocaleDateString(locale(lang), { weekday: 'long', timeZone: 'UTC' })
      const today = group.date === calendar.today ? t('owner_calendar.effect_collect_today') : ''
      parts.push(t(`owner_calendar.effect_collect${group.orders === 1 ? '_one' : ''}`, { orders: orders(group.orders), today, until: formatDay(group.until, lang), was }))
    }
    return parts
  }

  function effects(): string {
    const touched = ordersEffect()
    if (!changed) return touched.join(' ') || t('owner_calendar.effect_nothing')
    // A closed day takes no orders, whatever its other marks.
    const turned = (mark: keyof DayMarks, on: boolean) =>
      changes.filter((c) => c.now[mark] === on && c.was[mark] !== on && (mark === 'closed' || !c.now.closed)).map((c) => c.now.date)
    // Mondays are left out of a range marked busy or without deliveries.
    const span = (dates: string[], skipMonday = false) => spansOf(dates, skipMonday).map(([a, b]) => formatSpan(a, b, lang)).join(', ')
    const parts: string[] = []
    for (const change of changes) {
      const changedHere = changedLimits(change)
      // Below what is ordered nothing is free: its orders are said instead.
      const limits = changedHere.filter((l) => l.capacity >= l.used).map((l) =>
        t('owner_calendar.effect_free_limit', { limit: t(limitName(l.category)).toLowerCase(), n: String(Math.max(0, l.capacity - l.used)), was: String(Math.max(0, l.was - l.used)) }),
      )
      if (changedHere.length === 0) continue
      const due = addDays(change.now.date, 1)
      const day = formatDay(due, lang)
      const early = due < addDays(calendar.today, isBusy(due) ? notice.busy_notice_days : notice.notice_days)
      if (early || change.now.closed || isClosed(due)) parts.push(t('owner_calendar.effect_free_none', { day }))
      else if (limits.length > 0) parts.push(t('owner_calendar.effect_free', { day, list: limits.join(', ') }))
    }
    for (const [dates, n] of [[turned('busy', true), notice.busy_notice_days], [turned('busy', false), notice.notice_days]] as const) {
      if (dates.length > 0) parts.push(t('owner_calendar.effect_notice_days', { span: span(dates, true), days: days(n) }))
    }
    const stop = turned('no_delivery', true)
    const deliver = turned('no_delivery', false)
    const close = turned('closed', true)
    const reopen = turned('closed', false)
    if (stop.length > 0) parts.push(t('owner_calendar.effect_no_delivery', { span: span(stop, true) }))
    if (deliver.length > 0) parts.push(t('owner_calendar.effect_delivery', { span: span(deliver, true) }))
    if (close.length > 0) {
      const what = close.length > 1 ? 'effect_closed' : isMonday(close[0]) ? 'effect_closed_monday' : 'effect_closed_one'
      parts.push(t(`owner_calendar.${what}`, { span: span(close) }))
    }
    // Everything is made the day before (D-009), so the day after a closed one is lost too; nothing is due on a Monday.
    for (const next of close.map((d) => addDays(d, 1))) {
      if (!isMonday(next) && !isClosed(next)) parts.push(t('owner_calendar.effect_closed_next', { day: formatDay(next, lang) }))
    }
    if (reopen.length > 0) parts.push(t('owner_calendar.effect_open', { span: span(reopen) }))
    for (const date of reopen) {
      const before = addDays(date, -1)
      if (!isMonday(date) && isClosed(before)) parts.push(t('owner_calendar.effect_open_not_yet', { day: formatDay(date, lang), before: formatDay(before, lang) }))
    }
    if (notice.notice_days !== calendar.notice_days) parts.push(t('owner_calendar.effect_notice', { days: days(notice.notice_days), was: String(calendar.notice_days) }))
    if (notice.busy_notice_days !== calendar.busy_notice_days) {
      parts.push(t('owner_calendar.effect_busy_notice', { days: days(notice.busy_notice_days), was: String(calendar.busy_notice_days) }))
    }
    // Only other marks of closed days.
    if (parts.length === 0 && touched.length === 0 && changes.every((c) => c.now.closed)) return t('owner_calendar.effect_still_closed', { span: span(changes.map((c) => c.now.date)) })
    // While the orders are looked for, nothing is promised about them.
    return [...parts, ...(touched.length > 0 || search ? touched : [t('owner_calendar.effect_placed')])].join(' ')
  }

  /** "Salvează și trimite 4 propuneri": what the button does besides saving. */
  function saveLabel(): string {
    if (saving === 'saving') return t(moves + pickups > 0 ? 'owner_calendar.sending' : 'owner_calendar.saving')
    if (stopped || moves + pickups === 0) return t('owner_calendar.save')
    const count = (what: 'proposals' | 'clients', n: number) => t(`owner_calendar.${what}_${plural(n)}`, { n: String(n) })
    if (moves === 0) return t('owner_calendar.save_and_tell', { what: count('clients', pickups) })
    const all = moves + pickups
    const what = pickups === 0 ? count('proposals', moves) : t(plural(all) === 'many' ? 'owner_calendar.emails_many' : 'owner_calendar.emails_few', { n: String(all) })
    return t(changed ? 'owner_calendar.save_and_send' : 'owner_calendar.send', { what })
  }

  function doneText(sent: Sent): string {
    const parts: string[] = []
    if (sent.moves > 0) parts.push(t(sent.moves === 1 ? 'owner_calendar.sent_one' : 'owner_calendar.sent', { proposals: t(`owner_calendar.proposals_${plural(sent.moves)}`, { n: String(sent.moves) }) }))
    if (sent.pickups > 0) parts.push(t(sent.pickups === 1 ? 'owner_calendar.told_one' : 'owner_calendar.told', { clients: t(`owner_calendar.clients_${plural(sent.pickups)}`, { n: String(sent.pickups) }) }))
    return parts.join(' ') || t('owner_calendar.saved_text')
  }

  const numbers = (list: { order: number }[]) => t('owner_calendar.order_numbers', { list: list.map((o) => o.order).join(', ') })
  const cannotSave = stopped || search !== null || saving === 'saving' || (!changed && moves === 0)
  return (
    <section className="effect" aria-labelledby="effect-title" aria-busy={saving === 'saving'}>
      <h3 className="label" id="effect-title">
        {t('owner_calendar.effect')}
      </h3>
      <p className="lead" aria-live="polite">
        {!stopped && !saved && effects()}
      </p>
      {stopped && (
        <div className="blocked" role="alert" ref={refs.refusal} tabIndex={-1}>
          <strong>{t('owner_calendar.blocked')}</strong>
          {tooMany && <p>{t('owner_calendar.blocked_many')}</p>}
          {making.length > 0 && <p>{t(making.length === 1 ? 'owner_calendar.making_one' : 'owner_calendar.making', { orders: orders(making.length) })}</p>}
          {noDate.length > 0 && <p>{t(noDate.length === 1 ? 'owner_calendar.no_date_one' : 'owner_calendar.no_date', { orders: orders(noDate.length) })}</p>}
          <dl>
            {[...new Set(making.map((o) => o.date))].map((date) => (
              <div key={date}>
                <dt>{t('owner_calendar.making_for', { day: formatDay(date, lang) })}</dt>
                <dd>{numbers(making.filter((o) => o.date === date))}</dd>
              </div>
            ))}
            {noDate.length > 0 && (
              <div>
                <dt>{t('owner_calendar.no_date_for')}</dt>
                <dd>{numbers(noDate)}</dd>
              </div>
            )}
          </dl>
        </div>
      )}
      {search === 'shown' && (
        <p className="state" role="status">
          {t('owner_calendar.searching')}
        </p>
      )}
      {search === 'failed' && (
        <div className="alert load" role="alert">
          <span>{t('owner_calendar.search_error')}</span>
          <button className="arrow-link" type="button" onClick={onSearch}>
            {t('catalog.retry')}
          </button>
        </div>
      )}
      {saving === 'refused' && !stopped && (
        <div className="alert" role="alert" ref={refs.refusal} tabIndex={-1}>
          <span>
            <strong>{t('owner_calendar.changed_title')}</strong>
            {t('owner_calendar.changed_text')}
          </span>
        </div>
      )}
      {plan && !stopped && <TouchedOrders plan={plan} today={calendar.today} chosen={picks} disabled={saving === 'saving'} onChoose={onChoose} />}
      {saved && (
        <div className="done" role="status" ref={refs.done} tabIndex={-1}>
          <strong>{t('owner_calendar.saved')}</strong>
          <span>{doneText(saved)}</span>
        </div>
      )}
      {failed && (
        <div className="alert" role="alert">
          <span>
            <strong>{t('owner_calendar.save_failed')}</strong>
            {t(failed)} {t(RELOAD.includes(failed) ? 'owner_calendar.lost' : 'owner_calendar.kept')}
          </span>
        </div>
      )}
      {!saved && (
        <div className="actions">
          <button ref={refs.saveButton} className="btn btn-primary" type="button" disabled={cannotSave} onClick={onSave}>
            {saveLabel()}
          </button>
          <button className="btn btn-outline" type="button" disabled={!changed || saving === 'saving'} onClick={onReset}>
            {t('owner_calendar.reset')}
          </button>
        </div>
      )}
    </section>
  )
}
