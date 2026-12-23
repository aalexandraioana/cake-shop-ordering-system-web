import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { useAmount } from '../amount'
import { ApiError, courierRoute, markDelivered, reportProblem, startRoute, type CourierRoute, type RouteStop } from '../api'
import type { RouteMapProps } from '../components/RouteMap'
import { formatDay } from '../dates'
import { useT } from '../i18n'
import type { MessageKey } from '../i18n/ro'
import { resizePhoto } from '../resizePhoto'
import { useReveal } from '../reveal'
import './Page.css'
import './Courier.css'

// Leaflet is loaded only here, never by customers; if it cannot be loaded, the list still works without the map.
const RouteMap = lazy<ComponentType<RouteMapProps>>(() => import('../components/RouteMap').catch(() => ({ default: () => null })))

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ok'; route: CourierRoute; stale: boolean }
type Problem = { title: MessageKey; text: MessageKey }

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
/** Now, as "12:42" in Romania (D-029), whatever the phone's own time zone. */
const clock = () => new Date().toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Bucharest' })

/** How long the cakes have been in the car, "0:52": until now, or until the last stop was marked. */
function inCar(route: CourierRoute, now: string): string {
  const open = route.stops.some((s) => s.state === 'next')
  const until = open ? now : route.stops.reduce((last, s) => (s.at !== null && s.at > last ? s.at : last), route.started_at!)
  const spent = Math.max(0, minutes(until) - minutes(route.started_at!))
  return `${Math.floor(spent / 60)}:${String(spent % 60).padStart(2, '0')}`
}

/** No answer: it may have worked all the same. */
const noAnswer = (e: unknown) => !(e instanceof ApiError) || e.status === 0 || e.status === 502 || e.status === 504

// Screen DS-cake-courier, built from its approved mock (docs/design/mocks/DS-cake-courier.html): today's route on the
// courier's phone (C-009, D-007, D-011, D-017).
export default function Courier() {
  const { t, lang } = useT()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [dialog, setDialog] = useState<'photo' | 'problem' | null>(null)
  const [now, setNow] = useState(clock)
  const page = useRef<HTMLDivElement>(null)
  // Goes up at each load and at each change, so an answer asked for before a change never undoes it.
  const version = useRef(0)
  // A stop was just marked or the route started: its button is gone, so the focus goes to the next stop.
  const moved = useRef(false)

  const refresh = useCallback(() => {
    const mine = ++version.current
    courierRoute()
      .then((route) => mine === version.current && setLoad({ status: 'ok', route, stale: false }))
      .catch(() => mine === version.current && setLoad((l) => (l.status === 'ok' ? { ...l, stale: true } : { status: 'error' })))
  }, [])

  useEffect(() => {
    // Back from the maps app or a call, or the next morning with the page still open.
    const whenSeen = () => {
      if (document.visibilityState !== 'visible') return
      setNow(clock())
      refresh()
    }
    refresh()
    const timer = setInterval(() => setNow(clock()), 30_000)
    document.addEventListener('visibilitychange', whenSeen)
    return () => {
      version.current += 1
      clearInterval(timer)
      document.removeEventListener('visibilitychange', whenSeen)
    }
  }, [refresh])

  const route = load.status === 'ok' ? load.route : null
  const current = route?.started_at ? route.stops.find((s) => s.state === 'next') : undefined
  useReveal(page, route?.stops.map((s) => s.order_id).join())

  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    page.current?.querySelector<HTMLElement>('[aria-current="step"]')?.focus()
  }, [route])

  function changed(next: CourierRoute) {
    version.current += 1
    moved.current = true
    setNow(clock())
    setDialog(null)
    setLoad({ status: 'ok', route: next, stale: false })
  }

  function outdated() {
    setDialog(null)
    refresh()
  }

  return (
    <div className="courier" ref={page}>
      <main className="wrap">
        <section className="hero">
          <span className="label rise">{t('route.kicker')}</span>
          <span className="script write" aria-hidden="true">
            {t('route.script')}
          </span>
          <h1 className="caps rise">{t('nav.route')}</h1>
          {route && (
            <p className="when rise">
              {route.from === null ? formatDay(route.date, lang) : t('route.when', { day: formatDay(route.date, lang), from: route.from, to: route.to ?? '' })}
            </p>
          )}
        </section>

        {load.status === 'loading' && (
          <>
            <p className="state" role="status">
              {t('app.loading')}
            </p>
            <div className="stops" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="stop skeleton">
                  <span />
                  <span />
                </div>
              ))}
            </div>
          </>
        )}
        {(load.status === 'error' || (load.status === 'ok' && load.stale)) && (
          <div className="alert load" role="alert">
            <span>{t(load.status === 'error' ? 'route.load_error' : 'route.stale')}</span>
            <button
              className="arrow-link"
              type="button"
              onClick={() => {
                if (load.status === 'error') setLoad({ status: 'loading' })
                refresh()
              }}
            >
              {t('catalog.retry')}
            </button>
          </div>
        )}

        {route && route.stops.length === 0 && (
          <div className="empty">
            <div className="diamond" aria-hidden="true">
              ◆
            </div>
            <p>{t('route.empty')}</p>
          </div>
        )}
        {route && route.stops.length > 0 && (
          <div className="layout">
            <div className="side rise">
              <div className="map">
                <Suspense fallback={null}>
                  <RouteMap stops={route.stops} current={current?.order_id} label={t('route.map', { n: String(route.stops.length) })} />
                </Suspense>
                <p className="note">
                  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                    {t('route.map_osm')}
                  </a>{' '}
                  <span>
                    · <span aria-hidden="true">■</span> {t('route.map_shop')}
                  </span>
                </p>
              </div>
              {route.started_at === null ? <Start route={route} onStarted={changed} onOutdated={outdated} /> : <Glance route={route} now={now} />}
            </div>

            <ol className="stops" aria-label={t('route.stops')}>
              {route.stops.map((stop) => (
                // The entrance stays on the li: its class must not change, or the card would hide again.
                <li key={stop.order_id} className="on-scroll" aria-current={stop === current ? 'step' : undefined} tabIndex={stop === current ? -1 : undefined}>
                  <StopCard stop={stop} current={stop === current} onDelivered={() => setDialog('photo')} onProblem={() => setDialog('problem')} />
                </li>
              ))}
            </ol>
          </div>
        )}
      </main>

      <footer className="page-foot">
        <div className="diamond" aria-hidden="true">
          ◆
        </div>
        <p className="label">{t('app.title')}</p>
      </footer>

      {current && dialog === 'photo' && <PhotoDialog key={current.order_id} order={current.order_id} onSaved={changed} onOutdated={outdated} onClose={() => setDialog(null)} />}
      {current && dialog === 'problem' && <ProblemDialog key={current.order_id} order={current.order_id} onSaved={changed} onOutdated={outdated} onClose={() => setDialog(null)} />}
    </div>
  )
}

interface Changes {
  /** The server's answer: the route as it is now. */
  onSaved: (route: CourierRoute) => void
  /** The route is no longer the one shown (another phone, or an answer that was lost). */
  onOutdated: () => void
}

function Start({ route, onStarted, onOutdated }: { route: CourierRoute; onStarted: Changes['onSaved']; onOutdated: Changes['onOutdated'] }) {
  const { t } = useT()
  const [starting, setStarting] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)

  async function start() {
    setStarting(true)
    setProblem(null)
    try {
      onStarted(await startRoute())
    } catch (e) {
      setStarting(false)
      if (e instanceof ApiError && e.status === 409) onOutdated()
      else setProblem(noAnswer(e) ? { title: 'checkout.no_answer_title', text: 'route.start_no_answer' } : { title: 'route.start_error', text: `error.${(e as ApiError).kind}` })
    }
  }

  return (
    <div className="start">
      <p>
        {route.departure !== null && `${t('route.departure', { time: route.departure, from: route.from ?? '', to: route.to ?? '' })} `}
        {t('route.start_note')}
      </p>
      {problem && <Refused {...problem} />}
      <button className="btn btn-primary" type="button" disabled={starting} onClick={() => void start()}>
        {t(starting ? 'route.starting' : 'route.start')}
      </button>
    </div>
  )
}

/** The day at a glance: delivered, the last stop, and the time in the car out of the 2 hours of D-011. */
function Glance({ route, now }: { route: CourierRoute; now: string }) {
  const { t } = useT()
  const failed = route.stops.filter((s) => s.state === 'problem').length
  const done = route.stops.filter((s) => s.state === 'delivered').length
  const { last_eta: last, to } = route
  return (
    <div className="glance">
      <div>
        <span className="v">{t('route.done', { done: String(done), all: String(route.stops.length) })}</span>
        <span className="label">{t('route.delivered')}</span>
        {failed > 0 && <span className="sub">{t(failed === 1 ? 'route.failed_one' : 'route.failed_many', { n: String(failed) })}</span>}
      </div>
      <div>
        <span className="v">{last === null ? '–' : `~${last}`}</span>
        <span className="label">{t('route.last')}</span>
        {last !== null && to !== null && <span className="sub">{last <= to ? t('route.in_window') : t('route.after_window', { to })}</span>}
      </div>
      <div className="warn">
        <span className="v">{inCar(route, now)}</span>
        <span className="label">{t('route.in_car')}</span>
        <span className="sub">{t('route.in_car_max')}</span>
      </div>
    </div>
  )
}

function StopCard({ stop, current, onDelivered, onProblem }: { stop: RouteStop; current: boolean; onDelivered: () => void; onProblem: () => void }) {
  const { t } = useT()
  const amount = useAmount()
  const look = stop.state === 'delivered' ? 'ok' : stop.state === 'problem' ? 'issue' : current ? 'current' : ''
  const marked = stop.state !== 'next'
  const time = marked ? stop.at : stop.eta && `~${stop.eta}`
  const products = stop.items.map((item) => t('product.line_box', { name: item.name, boxes: amount(item) }))
  // The server keeps the two fixed problems in Romanian (C-009); a note stays as the courier wrote it.
  const problem = stop.problem === 'nu răspunde' ? t('route.problem_no_answer') : stop.problem === 'altă problemă' ? t('route.problem_other') : (stop.problem ?? '')
  // The house number is only in the typed address (C-005), so the maps app gets the address, not the street's point.
  const maps = `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: [stop.address, stop.zone].filter(Boolean).join(', '), travelmode: 'driving' })}`

  return (
    <div className={`stop ${look}`}>
      <div className="head">
        <span className="num" aria-hidden="true">
          {stop.position}
        </span>
        <div className="where">
          <span className="addr">{stop.address}</span>
          <span className="meta">{[t('production.no', { n: String(stop.order_id) }), ...products].join(' · ')}</span>
        </div>
        <span className="eta">
          {time ?? '–'}
          <small>{t(stop.state === 'delivered' ? 'route.stop_delivered' : stop.state === 'problem' ? 'route.stop_failed' : stop.eta === null ? 'route.no_eta' : 'route.eta')}</small>
        </span>
      </div>
      {stop.state === 'delivered' && (
        <p className="status">
          {stop.photo_url !== null && <img className="thumb" src={stop.photo_url} alt={t('route.photo_alt')} loading="lazy" />}
          <span aria-hidden="true">◆</span>
          <span>{t('route.status_delivered', { time: stop.at ?? '' })}</span>
        </p>
      )}
      {stop.state === 'problem' && <p className="status">{t('route.status_failed', { time: stop.at ?? '', problem })}</p>}
      {current && (
        <>
          <div className="what">
            <span className="k">{t('route.recipient')}</span>
            <p>{`${stop.recipient} · ${stop.phone}`}</p>
          </div>
          <div className="actions">
            <a className="btn btn-outline wide" href={maps} target="_blank" rel="noreferrer">
              {t('route.navigate')}
            </a>
            <a className="btn btn-quiet" href={`tel:${stop.phone.replace(/[^\d+]/g, '')}`}>
              {t('route.call')}
            </a>
            <button className="btn btn-quiet" type="button" onClick={onProblem}>
              {t('route.problem')}
            </button>
            <button className="btn btn-primary wide" type="button" onClick={onDelivered}>
              {t('route.deliver')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

function Refused({ title, text }: Problem) {
  const { t } = useT()
  return (
    <p className="field-error" role="alert">
      <strong>{t(title)}</strong>
      {t(text)}
    </p>
  )
}

type DialogProps = Changes & { order: number; onClose: () => void }

/** Sends one mark and says what went wrong; a stop already marked (409) or gone (404) shows the route as it is now. */
function useMark({ onSaved, onOutdated }: Changes) {
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)

  async function mark(send: () => Promise<CourierRoute>) {
    setSending(true)
    setProblem(null)
    try {
      onSaved(await send())
    } catch (e) {
      setSending(false)
      const status = e instanceof ApiError ? e.status : 0
      if (status === 409 || status === 404) onOutdated()
      else if (noAnswer(e)) setProblem({ title: 'checkout.no_answer_title', text: 'route.no_answer_text' })
      else if (status === 422) setProblem({ title: 'route.not_saved', text: 'products.photo_error' })
      else setProblem({ title: 'route.not_saved', text: `error.${(e as ApiError).kind}` })
    }
  }
  return { sending, setSending, problem, setProblem, mark }
}

/** Delivered needs a photo of the handover (P34 Definition of Done, D-028). */
function PhotoDialog({ order, onClose, ...changes }: DialogProps) {
  const { t } = useT()
  const [photo, setPhoto] = useState<File | null>(null)
  const { sending, setSending, problem, setProblem, mark } = useMark(changes)

  async function confirm() {
    if (!photo) return setProblem({ title: 'route.not_saved', text: 'route.photo_missing' })
    setSending(true)
    let small: Blob
    try {
      small = await resizePhoto(photo)
    } catch {
      setSending(false)
      return setProblem({ title: 'route.not_saved', text: 'products.photo_error' })
    }
    await mark(() => markDelivered(order, small))
  }

  return (
    <StopDialog title="route.deliver" action="route.confirm" sending={sending} problem={problem} onSubmit={() => void confirm()} onClose={onClose}>
      <div className="shot">
        <svg className="art" viewBox="0 0 44 44" aria-hidden="true">
          <rect x="5" y="12" width="34" height="24" rx="2" />
          <circle cx="22" cy="24" r="7" />
          <path d="M15 12 l3 -5 h8 l3 5" />
        </svg>
        {photo && <p role="status">{t('route.photo_ready')}</p>}
        <input
          id="cam"
          type="file"
          accept="image/*"
          capture="environment"
          disabled={sending}
          onChange={(e) => {
            // Closing the camera without a photo keeps the one already taken.
            const taken = e.target.files?.[0]
            if (!taken) return
            setPhoto(taken)
            setProblem(null)
          }}
        />
        <label htmlFor="cam" className="arrow-link">
          {t(photo ? 'route.photo_again' : 'route.photo_take')}
        </label>
      </div>
      <p className="hint">{t('route.photo_hint', { n: String(order) })}</p>
    </StopDialog>
  )
}

/** A failed delivery (D-017): the customer is emailed, so the dialog says it before sending. */
function ProblemDialog({ order, onClose, ...changes }: DialogProps) {
  const { t } = useT()
  const [what, setWhat] = useState<'no_answer' | 'other'>('no_answer')
  const [note, setNote] = useState('')
  const { sending, problem, mark } = useMark(changes)

  return (
    <StopDialog
      title="route.problem"
      action="route.send"
      sending={sending}
      problem={problem}
      onSubmit={() => void mark(() => reportProblem(order, what, what === 'other' ? note.trim() || null : null))}
      onClose={onClose}
    >
      <fieldset disabled={sending}>
        <legend className="label">{t('route.what_happened', { n: String(order) })}</legend>
        {(['no_answer', 'other'] as const).map((value) => (
          <label key={value} className="check">
            <input type="radio" name="problem" checked={what === value} onChange={() => setWhat(value)} /> {t(`route.${value}`)}
          </label>
        ))}
      </fieldset>
      <p className="hint">{t('route.problem_hint')}</p>
      {/* The server keeps details only for another problem (C-009). */}
      {what === 'other' && (
        <div className="field">
          <label htmlFor="problem-note">
            {t('route.details')} <span className="opt">{t('product.optional')}</span>
          </label>
          <input id="problem-note" type="text" maxLength={500} value={note} disabled={sending} onChange={(e) => setNote(e.target.value)} />
        </div>
      )}
    </StopDialog>
  )
}

interface StopDialogProps {
  title: MessageKey
  action: MessageKey
  sending: boolean
  problem: Problem | null
  onSubmit: () => void
  onClose: () => void
  children: ReactNode
}

function StopDialog({ title, action, sending, problem, onSubmit, onClose, children }: StopDialogProps) {
  const { t } = useT()
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const el = dialog.current
    if (el && !el.open) el.showModal()
  }, [])

  return (
    // Escape does not close it while the answer is on its way.
    <dialog ref={dialog} aria-labelledby="stop-dialog-title" onCancel={(e) => sending && e.preventDefault()} onClose={onClose}>
      <h2 id="stop-dialog-title" className="caps">
        {t(title)}
      </h2>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit()
        }}
      >
        {children}
        {problem && <Refused {...problem} />}
        <div className="row">
          <button className="btn btn-quiet" type="button" disabled={sending} onClick={() => dialog.current?.close()}>
            {t('route.back')}
          </button>
          <button className="btn btn-primary" type="submit" disabled={sending}>
            {t(sending ? 'checkout.sending' : action)}
          </button>
        </div>
      </form>
    </dialog>
  )
}
