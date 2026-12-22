import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  ApiError,
  pickups as fetchPickups,
  productionBoard,
  savePickup,
  saveTick,
  type BoardDay,
  type BoardItem,
  type BoardOrder,
  type Pickup,
  type ProductionPart,
  type TodaysPickups,
} from '../api'
import { formatDay, locale, utc } from '../dates'
import { useT, type Lang } from '../i18n'
import type { MessageKey } from '../i18n/ro'
import { boxesKey, formatKg, piecesKey, productsKey } from '../money'
import { useReveal } from '../reveal'
import './Page.css'
import './Production.css'

type Data = { days: BoardDay[]; pickups: TodaysPickups | null }
type Load = { status: 'loading' } | { status: 'error' } | { status: 'ok'; data: Data; at: Date; stale: boolean }

/** New orders show up without anyone reloading the page (plan 13). */
const REFRESH_MS = 60_000

/** "2026-12-22" → "marți, 22 dec." */
const shortDay = (date: string, lang: Lang) =>
  utc(date).toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' })
const weekday = (date: string, lang: Lang) => utc(date).toLocaleDateString(locale(lang), { weekday: 'long', timeZone: 'UTC' })
/** The time in Romania (D-029), whatever the device's own time zone. */
const clock = (at: Date, lang: Lang) => at.toLocaleTimeString(locale(lang), { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Bucharest' })

/** `changed`: the customer changed the product after the board was loaded. */
type NotSaved = { part: MessageKey; changed: boolean }

/** What of a product gets made, each ticked on its own; its notes and photo are only read. */
const partsOf = (item: BoardItem): ProductionPart[] => [
  'product',
  ...(item.message === null ? [] : ['message' as const]),
  ...(item.figurines ? ['figurines' as const] : []),
]

function partLabel(item: BoardItem, part: ProductionPart): MessageKey {
  if (part !== 'product') return `production.part_${part}`
  return item.category === 'cake' ? 'production.part_cake' : `category.${item.category}`
}

function useAmount() {
  const { t, lang } = useT()
  return (item: { weight_g: number | null; boxes: number | null; pieces?: number | null }) =>
    typeof item.pieces === 'number'
      ? t(piecesKey(item.pieces), { n: String(item.pieces) })
      : item.boxes === null
        ? formatKg(item.weight_g ?? 0, lang)
        : t(boxesKey(item.boxes), { n: String(item.boxes) })
}

/** The board with one part of one product ticked or not. */
function withTick(data: Data, itemId: number, part: ProductionPart, done: boolean): Data {
  const tick = (item: BoardItem) => (item.id === itemId ? { ...item, done: { ...item.done, [part]: done } } : item)
  return { ...data, days: data.days.map((day) => ({ ...day, orders: day.orders.map((o) => ({ ...o, items: o.items.map(tick) })) })) }
}

// Screen DS-cake-production, built from its approved mock (docs/design/mocks/DS-cake-production.html): what is made
// today and tomorrow (C-008, D-009, D-014), and for the owner the orders picked up today (D-025).
export default function Production({ owner }: { owner: boolean }) {
  const { t, lang } = useT()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [selected, setSelected] = useState(0)
  const [photo, setPhoto] = useState<{ order: number; url: string } | null>(null)
  // The part whose tick was not saved, by order.
  const [notSaved, setNotSaved] = useState<Record<number, NotSaved | undefined>>({})
  // Goes up at each load and at each save, so an answer asked for before a change never undoes it.
  const version = useRef(0)
  // The last save of each part: the next one waits for it, so the server gets them in the order they were made.
  const saves = useRef(new Map<string, Promise<void>>())
  const page = useRef<HTMLDivElement>(null)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  const refresh = useCallback(() => {
    const mine = ++version.current
    Promise.all([productionBoard(), owner ? fetchPickups() : null])
      .then(([days, pickups]) => {
        if (mine === version.current) setLoad({ status: 'ok', data: { days, pickups }, at: new Date(), stale: false })
      })
      .catch(() => {
        if (mine === version.current) setLoad((l) => (l.status === 'ok' ? { ...l, stale: true } : { status: 'error' }))
      })
  }, [owner])

  useEffect(() => {
    const whenSeen = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    refresh()
    const timer = setInterval(whenSeen, REFRESH_MS)
    document.addEventListener('visibilitychange', whenSeen)
    return () => {
      // An answer that comes after the page is left is dropped.
      version.current += 1
      clearInterval(timer)
      document.removeEventListener('visibilitychange', whenSeen)
    }
  }, [refresh])

  const days = load.status === 'ok' ? load.data.days : []
  useReveal(page, days.map((day) => day.orders.map((order) => order.id).join()).join('|'))

  const change = (next: (data: Data) => Data) => setLoad((l) => (l.status === 'ok' ? { ...l, data: next(l.data) } : l))

  function tick(order: BoardOrder, item: BoardItem, part: ProductionPart, done: boolean) {
    const key = `${item.id}-${part}`
    version.current += 1
    change((data) => withTick(data, item.id, part, done))
    setNotSaved((all) => ({ ...all, [order.id]: undefined }))
    const save = async () => {
      try {
        await saveTick(item.id, part, done, item.version)
        version.current += 1
      } catch (e) {
        change((data) => withTick(data, item.id, part, !done))
        setNotSaved((all) => ({ ...all, [order.id]: { part: partLabel(item, part), changed: e instanceof ApiError && e.status === 409 } }))
        // The order may have changed or left the board meanwhile.
        refresh()
      }
    }
    saves.current.set(key, (saves.current.get(key) ?? Promise.resolve()).then(save))
  }

  async function pickUp(id: number, pickedUp: boolean) {
    version.current += 1
    const saved = await savePickup(id, pickedUp)
    version.current += 1
    change((data) => data.pickups === null ? data : { ...data, pickups: { ...data.pickups, orders: data.pickups.orders.map((p) => (p.id === id ? saved : p)) } })
  }

  function onTabKey(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    // Two days: either arrow goes to the other one.
    const next = 1 - selected
    setSelected(next)
    tabs.current[next]?.focus()
  }

  const names = [t('production.today'), t('production.tomorrow')]

  return (
    <div className="production" ref={page}>
      <main className="wrap">
        <section className="hero">
          <span className="label rise">{t('production.kicker')}</span>
          <span className="script write" aria-hidden="true">
            {t('production.script')}
          </span>
          <h1 className="caps rise">{t('nav.production')}</h1>
          <div className="diamond grow" aria-hidden="true">
            ◆
          </div>
          <p className="italic rise">{t('production.lead')}</p>
        </section>

        {load.status === 'loading' && (
          <>
            <p className="state" role="status">
              {t('app.loading')}
            </p>
            <div className="days skeletons" aria-hidden="true">
              {[0, 1].map((column) => (
                <div key={column} className="orders">
                  {[0, 1].map((i) => (
                    <div key={i} className="order skeleton">
                      <span />
                      <span />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </>
        )}
        {load.status === 'error' && (
          <div className="alert load" role="alert">
            <span>{t('production.load_error')}</span>
            <button
              className="arrow-link"
              type="button"
              onClick={() => {
                setLoad({ status: 'loading' })
                refresh()
              }}
            >
              {t('catalog.retry')}
            </button>
          </div>
        )}
        {load.status === 'ok' && load.stale && (
          <div className="alert load" role="alert">
            <span>
              <strong>{t('production.stale_title')}</strong>
              {t('production.stale_text', { time: clock(load.at, lang) })}
            </span>
            <button className="arrow-link" type="button" onClick={refresh}>
              {t('production.stale_retry')}
            </button>
          </div>
        )}

        {load.status === 'ok' && load.data.pickups && <Pickups today={load.data.pickups} onPickUp={pickUp} />}

        {load.status === 'ok' && (
          <>
            <div className="tabs label" role="tablist" aria-label={t('production.days')} onKeyDown={onTabKey}>
              {days.map((day, i) => (
                <button
                  key={names[i]}
                  ref={(el) => {
                    tabs.current[i] = el
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${i}`}
                  aria-controls={`day-${i}`}
                  aria-selected={i === selected}
                  tabIndex={i === selected ? 0 : -1}
                  onClick={() => setSelected(i)}
                >
                  {names[i]}
                  <span className="when">{shortDay(day.date, lang)}</span>
                </button>
              ))}
            </div>

            <div className="days">
              {days.map((day, i) => (
                <section key={names[i]} className="day" id={`day-${i}`} role="tabpanel" aria-labelledby={`tab-${i}`} hidden={i !== selected}>
                  <div className="day-head">
                    <h2 className="caps">{t('production.day_title', { which: names[i], day: shortDay(day.date, lang) })}</h2>
                    <p className="sub">{t('production.day_for', { day: formatDay(day.fulfilment_date, lang) })}</p>
                  </div>
                  <Capacity rows={day.capacity} />
                  {day.orders.length > 0 ? (
                    <ul className="orders">
                      {day.orders.map((order) => (
                        // The entrance stays on the li: its class must not change, or the card would hide again.
                        <li key={order.id} className="on-scroll">
                          <OrderCard
                            order={order}
                            date={day.fulfilment_date}
                            notSaved={notSaved[order.id]}
                            onTick={(item, part, done) => tick(order, item, part, done)}
                            onPhoto={(url) => setPhoto({ order: order.id, url })}
                          />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="empty">
                      <div className="diamond" aria-hidden="true">
                        ◆
                      </div>
                      <p>{t(i === 0 ? 'production.empty_today' : 'production.empty_tomorrow')}</p>
                      {i === 1 && <span className="label">{t('production.empty_tomorrow_note')}</span>}
                    </div>
                  )}
                </section>
              ))}
            </div>
          </>
        )}
      </main>

      <footer className="page-foot">
        <div className="diamond" aria-hidden="true">
          ◆
        </div>
        <p className="label">{t('app.title')}</p>
      </footer>

      {photo && <PhotoDialog order={photo.order} url={photo.url} onClose={() => setPhoto(null)} />}
    </div>
  )
}

/** Units used of each daily limit (D-009); the number says it, the bar only repeats it. */
function Capacity({ rows }: { rows: BoardDay['capacity'] }) {
  const { t } = useT()
  return (
    <ul className="cap label" aria-label={t('production.capacity')}>
      {rows.map(({ category, used, capacity }) => {
        const full = used >= capacity
        return (
          <li key={category} className={full ? 'full' : undefined}>
            <div className="row">
              <span>{t(category === 'prajituri' ? 'production.capacity_boxes' : `category.${category}`)}</span>
              <span className="n">
                {used} / {capacity}
                {full && <small> · {t('production.full')}</small>}
              </span>
            </div>
            <div className="meter" aria-hidden="true">
              <span style={{ width: full ? '100%' : `${(used / capacity) * 100}%` }} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

interface OrderCardProps {
  order: BoardOrder
  /** The day it is delivered or picked up. */
  date: string
  notSaved: NotSaved | undefined
  onTick: (item: BoardItem, part: ProductionPart, done: boolean) => void
  onPhoto: (url: string) => void
}

function OrderCard({ order, date, notSaved, onTick, onPhoto }: OrderCardProps) {
  const { t, lang } = useT()
  const amount = useAmount()
  const { items } = order
  const ticks = items.flatMap((item) => partsOf(item).map((part) => item.done[part]))
  const done = ticks.filter(Boolean).length
  const ready = done === ticks.length
  const hours = order.from === null ? '' : `, ${order.from} – ${order.to}`

  return (
    <div className={`order${ready ? ' ready' : ''}`}>
      <div className="top">
        <p className="deadline">
          <span className="how">{t(`checkout.${order.fulfilment}`)}</span>
          {`${weekday(date, lang)}${hours}${order.zone === null ? '' : ` · ${order.zone}`}`}
        </p>
        <span className="no label">{t('production.no', { n: String(order.id) })}</span>
      </div>
      <h3>{items.length === 1 ? `${items[0].name} · ${amount(items[0])}` : t(productsKey(items.length), { n: String(items.length) })}</h3>
      {notSaved && (
        <p className="field-error" role="alert">
          <strong>{t('production.not_saved')}</strong>
          {notSaved.changed ? t('production.tick_changed') : t('production.tick_error', { part: t(notSaved.part) })}
        </p>
      )}
      {items.map((item) => (
        <div key={item.id} className={items.length === 1 ? 'only' : 'product'}>
          {(item.notes !== null || item.photo_url !== null) && (
            <div className="info">
              {item.notes !== null && (
                <div>
                  <span className="k">{t('production.notes')}</span>
                  <p>{item.notes}</p>
                </div>
              )}
              {item.photo_url !== null && (
                <div className="photo">
                  <button className="thumb" type="button" aria-label={t('production.photo_open')} onClick={() => onPhoto(item.photo_url!)}>
                    <img src={item.photo_url} alt="" loading="lazy" />
                  </button>
                  <span className="k">{t('production.photo')}</span>
                </div>
              )}
            </div>
          )}
          <ul className="checks">
            {partsOf(item).map((part) => (
              <li key={part}>
                <label>
                  <input type="checkbox" checked={item.done[part]} onChange={(e) => onTick(item, part, e.target.checked)} />
                  <span>
                    {/* The order only says yes or no to figurines; what they are is in the notes. */}
                    {part !== 'figurines' && <span className="k">{t(partLabel(item, part))}</span>}
                    {part === 'product' && t('product.line_box', { name: item.name, boxes: amount(item) })}
                    {part === 'message' && <q>{item.message}</q>}
                    {part === 'figurines' && t('product.figurines')}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="progress" aria-live="polite">
        {ready ? t('production.ready') : t('production.progress', { done: String(done), all: String(ticks.length) })}
      </p>
    </div>
  )
}

/** The owner only: who comes today, how to reach them and what they take (D-025). */
function Pickups({ today, onPickUp }: { today: TodaysPickups; onPickUp: (id: number, pickedUp: boolean) => Promise<void> }) {
  const { t, lang } = useT()
  const list = useRef<HTMLUListElement>(null)
  // The order whose card has just changed: its button is gone, so the focus goes to the card.
  const changed = useRef<number | null>(null)
  const taken = today.orders.filter((p) => p.picked_up_at !== null)
  const orders = [...today.orders.filter((p) => p.picked_up_at === null), ...taken]

  useEffect(() => {
    if (changed.current === null) return
    list.current?.querySelector<HTMLElement>(`[data-order="${changed.current}"]`)?.focus({ preventScroll: true })
    changed.current = null
  }, [today])

  async function pickUp(id: number, pickedUp: boolean) {
    changed.current = id
    try {
      await onPickUp(id, pickedUp)
    } catch (e) {
      changed.current = null
      throw e
    }
  }

  const when = [formatDay(today.date, lang), ...(today.from === null ? [] : [`${today.from} – ${today.to}`])].join(', ')
  const count = orders.length > 0 && t('pickups.count', { done: String(taken.length), all: String(orders.length) })

  return (
    <section className="pickups" aria-labelledby="pickups-title">
      <div className="pickups-head">
        <h2 className="caps" id="pickups-title">
          {t('pickups.title')}
        </h2>
        <p className="sub">{count ? `${when} · ${count}` : when}</p>
      </div>
      {orders.length > 0 ? (
        <ul className="pickup-list" ref={list}>
          {orders.map((p) => (
            <PickupCard key={p.id} pickup={p} onPickUp={(pickedUp) => pickUp(p.id, pickedUp)} />
          ))}
        </ul>
      ) : (
        <div className="empty">
          <div className="diamond" aria-hidden="true">
            ◆
          </div>
          <p>{t('pickups.empty')}</p>
        </div>
      )}
    </section>
  )
}

function PickupCard({ pickup, onPickUp }: { pickup: Pickup; onPickUp: (pickedUp: boolean) => Promise<void> }) {
  const { t } = useT()
  const amount = useAmount()
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const n = String(pickup.id)
  const no = <span className="no label">{t('production.no', { n })}</span>
  const error = failed && (
    <p className="field-error" role="alert">
      <strong>{t('production.not_saved')}</strong>
      {t('pickups.error')}
    </p>
  )

  async function save(pickedUp: boolean) {
    setSaving(true)
    setFailed(false)
    try {
      await onPickUp(pickedUp)
    } catch {
      setFailed(true)
    }
    setSaving(false)
  }

  if (pickup.picked_up_at !== null) return (
      <li className="pickup done" data-order={n} tabIndex={-1}>
        <span className="taken">{t('pickups.done', { time: pickup.picked_up_at, name: pickup.customer })}</span>
        {no}
        <button className="linkish label" type="button" aria-label={t('pickups.undo_label', { n })} disabled={saving} onClick={() => void save(false)}>
          {t('pickups.undo')}
        </button>
        {error}
      </li>
    )

  return (
    <li className="pickup" data-order={n} tabIndex={-1}>
      <div className="top">
        <h3>{pickup.customer}</h3>
        {no}
      </div>
      {pickup.failed_delivery && (
        <p className="missed">
          <strong>{t('pickups.failed_title')}</strong>
          {t('pickups.failed_text')}
        </p>
      )}
      <dl>
        {pickup.recipient !== null && (
          <>
            <dt className="label">{t('pickups.recipient')}</dt>
            <dd>{pickup.recipient}</dd>
          </>
        )}
        <dt className="label">{t('pickups.phone')}</dt>
        <dd>
          <a href={`tel:${pickup.phone.replace(/[^\d+]/g, '')}`}>{pickup.phone}</a>
        </dd>
        <dt className="label">{t('pickups.email')}</dt>
        <dd>
          <a href={`mailto:${pickup.email}`}>{pickup.email}</a>
        </dd>
      </dl>
      <ul className="what" aria-label={t('pickups.products')}>
        {pickup.items.map((item, i) => (
          <li key={i}>{t('product.line_box', { name: item.name, boxes: amount(item) })}</li>
        ))}
      </ul>
      {error}
      <button className="btn btn-primary" type="button" disabled={saving} onClick={() => void save(true)}>
        {t('pickups.mark')}
      </button>
    </li>
  )
}

function PhotoDialog({ order, url, onClose }: { order: number; url: string; onClose: () => void }) {
  const { t } = useT()
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const el = dialog.current
    if (el && !el.open) el.showModal()
  }, [])

  return (
    <dialog ref={dialog} aria-labelledby="photo-title" onClose={onClose}>
      <h2 className="caps" id="photo-title">
        {t('production.photo_title', { n: String(order) })}
      </h2>
      <img src={url} alt={t('production.photo_alt')} />
      <button className="btn btn-outline" type="button" onClick={() => dialog.current?.close()}>
        {t('production.close')}
      </button>
    </dialog>
  )
}
