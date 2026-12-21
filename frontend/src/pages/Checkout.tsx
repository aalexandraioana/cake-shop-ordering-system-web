import { useEffect, useRef, useState, type FocusEvent, type ReactNode, type Ref } from 'react'
import { Link } from 'react-router'
import {
  ApiError,
  catalog,
  checkAddress,
  previewOrder,
  type Catalog,
  type Fulfilment,
  type OrderDay,
  type OrderItem,
  type OrderPreview,
  type Product,
} from '../api'
import { useBasket, type BasketItem } from '../basket'
import { useT } from '../i18n'
import { bani, boxesKey, formatBani, formatKg, formatLei } from '../money'
import { useReveal } from '../reveal'
import Calendar from './Calendar'
import './Checkout.css'
import './Page.css'

// Screen DS-cake-checkout, built from its approved mock: the choosing part (plan 9c). Sending the order is plan 9d,
// which also puts this screen on /comanda (until then it shows "în pregătire").
// Prices and days come from the server's preview (C-007); the address is checked when the field is left (C-005).

// The preview is asked once the customer stops changing the order (60 a minute per customer, C-007).
const PREVIEW_DELAY_MS = 600

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ok'; catalog: Catalog }
// `of`: the order it was asked for; after a change, the old answer no longer counts.
type Quote = { of: string } & ({ preview: OrderPreview } | { gone: string[] } | { failed: true })
type AddressState =
  | { status: 'idle' }
  | { status: 'checking'; text: string }
  | { status: 'ok'; text: string; matched: string }
  | { status: 'outside' | 'not_found' | 'down'; text: string }

/** A basket line as the server takes it (C-007): an empty text is no text. */
function orderItem(line: BasketItem): OrderItem {
  const notes = line.notes?.trim() || null
  if (line.boxes !== undefined) return { product_id: line.product_id, boxes: line.boxes, notes }
  return { product_id: line.product_id, weight_g: line.weight_g ?? 0, figurines: line.figurines ?? false, message: line.message?.trim() || null, notes }
}

/** The lines the server said are not on sale: `items.<position>.product_id: unavailable`. */
function unavailable(error: unknown, keys: string[]): string[] {
  if (!(error instanceof ApiError) || error.status !== 422) return []
  return Object.entries(error.fields)
    .filter(([field, codes]) => /^items\.\d+\.product_id$/.test(field) && codes.includes('unavailable'))
    .map(([field]) => keys[Number(field.split('.')[1])])
    .filter((key): key is string => key !== undefined)
}

export default function Checkout() {
  const { t, lang } = useT()
  const { items: lines, update, remove } = useBasket()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [fulfilment, setFulfilment] = useState<Fulfilment>('delivery')
  const [quote, setQuote] = useState<Quote | null>(null)
  // The last days the server gave, shown greyed while a newer answer is on its way.
  const [lastDays, setLastDays] = useState<OrderDay[] | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [address, setAddress] = useState('')
  const [check, setCheck] = useState<AddressState>({ status: 'idle' })
  const [phone, setPhone] = useState('')
  const [recipient, setRecipient] = useState('')
  const checking = useRef(0)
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

  const products = new Map<number, Product>(load.status === 'ok' ? load.catalog.products.map((p) => [p.id, p]) : [])
  const productOf = (line: BasketItem) => {
    const product = products.get(line.product_id)
    // A line whose product changed unit is not on sale as it was chosen.
    return product && (product.unit === 'box') === (line.boxes !== undefined) ? product : undefined
  }
  const offCatalog = load.status === 'ok' ? lines.filter((line) => !productOf(line)).map((l) => l.key) : []
  // What the preview is asked for, with the lines' keys (to mark the ones off sale) and the attempt (to ask again).
  const asked = JSON.stringify({ order: { fulfilment, items: lines.map(orderItem) }, keys: lines.map((l) => l.key), attempt })
  const current = quote?.of === asked ? quote : null
  const gone = new Set([...offCatalog, ...(current && 'gone' in current ? current.gone : [])])
  const preview = current && 'preview' in current ? current.preview : null
  const failed = load.status === 'error' || (current !== null && 'failed' in current)
  const canAsk = load.status === 'ok' && lines.length > 0 && offCatalog.length === 0
  useReveal(page, `${load.status} ${lines.length > 0}`)

  // The server's estimate and days for the order as it is now; a newer change cancels the older request.
  useEffect(() => {
    if (!canAsk) return
    const { order, keys } = JSON.parse(asked) as { order: { fulfilment: Fulfilment; items: OrderItem[] }; keys: string[] }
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
          const off = unavailable(e, keys)
          setQuote(off.length ? { of: asked, gone: off } : { of: asked, failed: true })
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

  async function runCheck(text: string) {
    const run = ++checking.current
    setCheck({ status: 'checking', text })
    try {
      const answer = await checkAddress(text)
      if (run !== checking.current) return
      setCheck(answer.in_zone && answer.matched ? { status: 'ok', text, matched: answer.matched } : { status: 'outside', text })
    } catch (e) {
      if (run !== checking.current) return
      const notFound = e instanceof ApiError && e.status === 422 && e.fields.address?.includes('not_found')
      // The service down, the limit reached, no network: the same advice, try again (C-005).
      setCheck({ status: notFound ? 'not_found' : 'down', text })
    }
  }

  function leaveAddress(event: FocusEvent<HTMLInputElement>) {
    const text = event.target.value.trim()
    if (text && (check.status === 'idle' || check.text !== text)) runCheck(text)
  }

  function typeAddress(value: string) {
    setAddress(value)
    if (check.status !== 'idle') {
      checking.current++
      setCheck({ status: 'idle' })
    }
  }

  if (lines.length === 0) {
    return (
      <Shell>
        <div className="empty">
          <p>{t('checkout.empty')}</p>
          <Link className="arrow-link" to="/catalog">
            {t('checkout.empty_link')}
          </Link>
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
  const total = priced && preview ? `≈ ${money(bani(preview.estimate))}` : gone.size || failed ? '≈ — lei' : '≈ … lei'
  const addressError = check.status === 'outside' || check.status === 'not_found' || check.status === 'down'
  const addressNote = check.status === 'idle' ? 'addr-hint' : check.status === 'checking' ? 'addr-wait' : check.status === 'ok' ? 'addr-ok' : 'addr-error'
  const ERROR_TEXT = {
    outside: ['checkout.outside_title', 'checkout.outside_text'],
    not_found: ['checkout.not_found_title', 'checkout.not_found_text'],
    down: ['checkout.down_title', 'checkout.down_text'],
  } as const

  return (
    <Shell pageRef={page}>
      <form className="co" noValidate onSubmit={(e) => e.preventDefault()}>
        <div>
          <fieldset className="on-scroll">
            <legend className="label">
              <span className="num" aria-hidden="true">
                i.
              </span>
              {t('checkout.products')}
            </legend>
            <ul className="items">
              {lines.map((line) => {
                const product = gone.has(line.key) ? undefined : productOf(line)
                const boxesText = line.boxes !== undefined ? t(boxesKey(line.boxes), { n: String(line.boxes) }) : ''
                const options =
                  line.boxes !== undefined
                    ? product
                      ? `${t('catalog.per_100g', { price: formatLei(product.price_per_100g, lang) })} · ${t('products.box', { n: String(product.box_weight_g) })}`
                      : boxesText
                    : [
                        formatKg(line.weight_g ?? 0, lang),
                        line.message && t('checkout.opt_message', { message: line.message }),
                        line.figurines && t('checkout.opt_figurines'),
                        line.photo && t('checkout.opt_photo'),
                      ]
                        .filter(Boolean)
                        .join(' · ')
                return (
                  <li key={line.key} className={`item${product ? '' : ' gone'}`}>
                    <div className="ph" aria-hidden="true">
                      {product?.photo_url ? <img className="img" src={product.photo_url} alt="" /> : <div className="img" />}
                    </div>
                    {product ? <h3 lang="ro">{product.name}</h3> : <h3>{t('checkout.gone_title')}</h3>}
                    <p className="opts">{options}</p>
                    {!product && (
                      <p className="field-error">
                        <strong>{t('checkout.gone_error')}</strong>
                        {t('checkout.gone_text')}
                      </p>
                    )}
                    <div className="acts">
                      {product && line.boxes === undefined && (
                        <Link className="label" to={`/catalog/${line.product_id}?linie=${line.key}`}>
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
                      <button type="button" className="linkish label" onClick={() => remove(line.key)}>
                        {t('checkout.remove')}
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
            <Link className="arrow-link" to="/catalog">
              {t('checkout.more')}
            </Link>
          </fieldset>

          <fieldset className="on-scroll">
            <legend className="label">
              <span className="num" aria-hidden="true">
                ii.
              </span>
              {t('checkout.how')}
            </legend>
            <div className="choices">
              {(['delivery', 'pickup'] as const).map((how) => (
                <label key={how} className="choice">
                  <input type="radio" name="how" value={how} checked={fulfilment === how} onChange={() => setFulfilment(how)} />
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
                  aria-invalid={addressError || undefined}
                  aria-describedby={addressNote}
                />
                {check.status === 'idle' && (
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
                onChange={(e) => setPhone(e.target.value)}
                aria-describedby="phone-hint"
              />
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

          <fieldset className="on-scroll">
            <legend className="label">
              <span className="num" aria-hidden="true">
                iii.
              </span>
              {t('checkout.date')}
            </legend>
            <p className="hint">{t('checkout.date_hint', { notice: String(notice_days), busy: String(busy_notice_days) })}</p>
            <Calendar
              days={preview?.days ?? lastDays}
              waiting={!preview && gone.size === 0}
              paused={gone.size > 0}
              fulfilment={fulfilment}
              picked={picked}
              onPick={setPicked}
            />
          </fieldset>
        </div>

        <section className="summary on-scroll" aria-labelledby="sum-title">
          <h2 id="sum-title" className="label">
            {t('checkout.estimate')}
          </h2>
          <dl aria-busy={!preview}>
            {lines.map((line, i) => {
              const product = gone.has(line.key) ? undefined : productOf(line)
              if (!product) return null
              const est = priced?.[i]
              if (line.boxes !== undefined) {
                return [
                  <dt key={`${line.key}-t`}>{t('product.line_box', { name: product.name, boxes: t(boxesKey(line.boxes), { n: String(line.boxes) }) })}</dt>,
                  <dd key={`${line.key}-d`}>{est ? money(bani(est.estimate)) : '— lei'}</dd>,
                ]
              }
              return [
                <dt key={`${line.key}-t`}>{t('checkout.line_cake', { name: product.name, weight: formatKg(line.weight_g ?? 0, lang) })}</dt>,
                <dd key={`${line.key}-d`}>{est ? money(bani(est.estimate) - bani(est.extras)) : '— lei'}</dd>,
                line.figurines && <dt key={`${line.key}-ft`}>{t('product.figurines')}</dt>,
                line.figurines && <dd key={`${line.key}-fd`}>{est ? money(bani(est.extras)) : '— lei'}</dd>,
              ]
            })}
            <dt>{t(fulfilment === 'delivery' ? 'checkout.delivery' : 'checkout.pickup')}</dt>
            <dd>{t('checkout.free')}</dd>
            <dt className="total">{t('checkout.total')}</dt>
            <dd className="total">{total}</dd>
          </dl>
          <p className="note">{t('checkout.note')}</p>
        </section>
      </form>
    </Shell>
  )
}

/** The page around every state: back to the catalog, the heading, the footer. */
function Shell({ children, pageRef }: { children: ReactNode; pageRef?: Ref<HTMLDivElement> }) {
  const { t } = useT()
  return (
    <div className="checkout-page" ref={pageRef}>
      <main className="wrap">
        <Link className="back label" to="/catalog">
          {t('nav.catalog')}
        </Link>
        <div className="page-head">
          <span className="label kicker rise">{t('checkout.kicker')}</span>
          <h1 className="caps rise">{t('checkout.title')}</h1>
          <div className="diamond grow" aria-hidden="true">
            ◆
          </div>
        </div>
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
