import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ApiError, PHOTO_TYPES, catalog, estimate as fetchEstimate, type Estimate, type ItemOptions, type Product as ProductData } from '../api'
import { useBasket } from '../basket'
import { readPhoto } from '../photos'
import { useT } from '../i18n'
import { bani, boxesKey, formatBani, formatKg, formatLei, piecesKey, piecesOk, priceOf } from '../money'
import { PieceCount } from '../PieceCount'
import { useReveal } from '../reveal'
import { BASKET_PATH, startPath } from '../routes'
import NotFound from './NotFound'
import './Page.css'
import './Product.css'

// Cakes: 1.5 to 4 kg in 100 g steps, 2 kg to start, as in the mock (D-012).
const MIN_G = 1500
const MAX_G = 4000
const STEP_G = 100
// Reference photo (D-037): checked again by the server when the order is sent.
const PHOTO_MAX_BYTES = 10 * 1024 * 1024
// The message written on the cake: a technical limit, as on the server (Q-027).
const MESSAGE_MAX = 100
// The estimate is asked once the customer stops clicking (60 a minute per IP, C-003).
const ESTIMATE_DELAY_MS = 600

type Load = { status: 'loading' } | { status: 'error' } | { status: 'missing' } | { status: 'ok'; product: ProductData }
// `of`: the options it was asked for; after a change, the old answer no longer counts.
type Quote = { of: string; estimate: Estimate | null }

// Screens DS-cake-order (a cake), DS-cake-box (a box) and DS-cake-piece (a single piece), built from their approved mocks. The page adds one line to
// the order kept in the browser (D-018); the date, delivery or pickup and the whole estimate are at checkout (plan 9).
// With ?linie=<key> (DS-cake-order ?state=edit) it changes that cake of the order instead, then goes back to the order.
export default function Product() {
  const { id } = useParams()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const { t, lang } = useT()
  const { items, editing: placed, add, update } = useBasket()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [weight, setWeight] = useState(2000)
  const [boxes, setBoxes] = useState(2)
  // As typed: a number that is not possible is said at once and never asked for.
  const [pieces, setPieces] = useState('1')
  const [message, setMessage] = useState('')
  const [figurines, setFigurines] = useState(false)
  const [notes, setNotes] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoError, setPhotoError] = useState(false)
  // Changing a cake: its photo stays until another is picked or it is taken off; its name is read back from the browser.
  const [keptPhoto, setKeptPhoto] = useState<{ key: string; name: string } | null>(null)
  const [quote, setQuote] = useState<Quote | null>(null)
  const [added, setAdded] = useState(false)
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState(false)
  const page = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    catalog()
      .then((data) => {
        if (!live) return
        const product = data.products.find((p) => String(p.id) === id)
        setLoad(product ? { status: 'ok', product } : { status: 'missing' })
      })
      .catch(() => live && setLoad({ status: 'error' }))
    return () => {
      live = false
    }
  }, [id, attempt])

  const product = load.status === 'ok' ? load.product : null
  const cake = product?.unit === 'cake'
  const piece = product?.unit === 'piece'
  const piecesWrong = piece && !piecesOk(pieces)
  useReveal(page, load.status)

  // The cake of the order being changed; a line that is gone, or of another product, shows the normal page.
  const editing = cake ? items.find((line) => line.key === search.get('linie') && line.product_id === product.id) : undefined
  const editKey = editing?.key
  const editPhoto = editing?.photo
  // Filled in once per line opened, while rendering (not in an effect): typing afterwards is never undone.
  const [filledFor, setFilledFor] = useState<string | null>(null)
  if (editing && filledFor !== editing.key) {
    setFilledFor(editing.key)
    setWeight(editing.weight_g ?? 2000)
    setMessage(editing.message ?? '')
    setFigurines(editing.figurines ?? false)
    setNotes(editing.notes ?? '')
    setKeptPhoto(editing.photo || editing.saved?.photo ? { key: editing.key, name: '' } : null)
  }
  useEffect(() => {
    if (!editKey || !editPhoto) return
    let live = true
    readPhoto(editKey)
      .then((blob) => {
        if (!live) return
        // A photo no longer in the browser is taken off the line when it is saved.
        setKeptPhoto((kept) => (kept?.key !== editKey ? kept : blob ? { key: editKey, name: blob instanceof File ? blob.name : '' } : null))
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [editKey, editPhoto])

  // The server's estimate for the current options; a newer change cancels the older request.
  const asked = `${product?.id} ${weight} ${figurines} ${boxes} ${pieces}`
  useEffect(() => {
    if (!product || (product.unit === 'piece' && !piecesOk(pieces))) return
    const options: ItemOptions = product.unit === 'cake' ? { weight_g: weight, figurines } : product.unit === 'piece' ? { pieces: Number(pieces) } : { boxes }
    const controller = new AbortController()
    const productId = product.id
    let timer = setTimeout(() => ask(true), ESTIMATE_DELAY_MS)
    function ask(retry: boolean) {
      fetchEstimate(productId, options, controller.signal)
        .then((estimate) => !controller.signal.aborted && setQuote({ of: asked, estimate }))
        .catch((e: unknown) => {
          if (controller.signal.aborted) return
          // At the limit (C-003): wait as long as the server says, then ask once more.
          if (retry && e instanceof ApiError && e.retryAfter) timer = setTimeout(() => ask(false), e.retryAfter * 1000)
          else setQuote({ of: asked, estimate: null })
        })
    }
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [product, weight, figurines, boxes, pieces, asked])

  if (load.status === 'missing') return <NotFound home={startPath('guest')} />
  if (!product) {
    return (
      <main className="wrap product-page">
        {load.status === 'error' ? (
          <div className="alert product-state" role="alert">
            <span>{t('catalog.error')}</span>
            <button className="arrow-link" type="button" onClick={() => { setLoad({ status: 'loading' }); setAttempt((a) => a + 1) }}>
              {t('catalog.retry')}
            </button>
          </div>
        ) : (
          <p className="product-state italic" role="status">
            {t('app.loading')}
          </p>
        )}
      </main>
    )
  }

  // Any change after adding offers the button again, for another line.
  function changed<T>(set: (v: T) => void) {
    return (value: T) => {
      set(value)
      setAdded(false)
    }
  }

  function pickPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const ok = PHOTO_TYPES.includes(file.type) && file.size <= PHOTO_MAX_BYTES
    setPhotoError(!ok)
    setPhoto(ok ? file : null)
    if (ok) setKeptPhoto(null)
    setAdded(false)
  }

  function removePhoto() {
    setPhoto(null)
    setKeptPhoto(null)
    setPhotoError(false)
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!product || piecesWrong) return
    setAdding(true)
    setAddError(false)
    try {
      if (editing) {
        // A new photo replaces the old one; one taken off is deleted; otherwise it stays.
        const photoChange = photo ?? ((editing.photo || editing.saved?.photo) && !keptPhoto ? null : undefined)
        await update(editing.key, { weight_g: weight, message, figurines, notes }, photoChange)
        navigate(BASKET_PATH)
        return
      }
      if (product.unit === 'cake') {
        await add({ product_id: product.id, weight_g: weight, message, figurines, notes }, photo ?? undefined)
      } else if (product.unit === 'piece') {
        await add({ product_id: product.id, pieces: Number(pieces), notes })
      } else {
        await add({ product_id: product.id, boxes, notes })
      }
      setAdded(true)
    } catch {
      setAddError(true)
    } finally {
      setAdding(false)
    }
  }

  const quoted = quote?.of === asked
  const est = quoted ? quote.estimate : null
  const money = (b: number) => t('product.lei', { amount: formatBani(b, lang) })
  const base = est ? money(bani(est.estimate) - bani(est.extras)) : '— lei'
  // A piece is not weighed: its price is exact (DS-cake-piece).
  const about = piece ? '' : '≈ '
  const total = est && !piecesWrong ? `${about}${money(bani(est.estimate))}` : quoted || piecesWrong ? `${about}— lei` : `${about}… lei`
  const boxesText = t(boxesKey(boxes), { n: String(boxes) })
  const amountText = piece ? (piecesOk(pieces) ? t(piecesKey(Number(pieces)), { n: pieces }) : '') : boxesText
  const [priceKey, priceLei] = priceOf(product)

  return (
    <div className="product-page" ref={page}>
      <main className="wrap">
        <Link className="back label" to={editing ? BASKET_PATH : '/catalog'}>
          {t(editing ? 'product.back_order' : 'nav.catalog')}
        </Link>
        <div className="layout">
          <div className="photo rise">
            <div className="ph ambient" aria-hidden="true">
              {product.photo_url ? <img className="img" src={product.photo_url} alt="" /> : <div className="img" />}
            </div>
          </div>
          <div>
            <div className="intro">
              <span className="label kicker rise">{t(`category.${product.category}`)}</span>
              <h1 className="caps rise" lang="ro">{product.name}</h1>
              {product.description && <p className="desc italic rise" lang="ro">{product.description}</p>}
              <p className="price italic rise">{t(priceKey, { price: formatLei(priceLei, lang) })}</p>
              <div className="diamond grow" aria-hidden="true">
                ◆
              </div>
            </div>

            <form onSubmit={handleAdd}>
              <fieldset className="on-scroll">
                <legend className="label">{t(cake ? 'product.cake_legend' : piece ? 'product.piece_legend' : 'product.box_legend')}</legend>
                {cake ? (
                  <>
                    <div className="field">
                      <span className="label-text" id="w-label">
                        {t('product.weight')}
                      </span>
                      <div className="stepper" role="group" aria-labelledby="w-label">
                        <button type="button" aria-label={t('product.less')} disabled={weight <= MIN_G} onClick={() => changed(setWeight)(weight - STEP_G)}>
                          −
                        </button>
                        <output aria-live="polite">{formatKg(weight, lang)}</output>
                        <button type="button" aria-label={t('product.more')} disabled={weight >= MAX_G} onClick={() => changed(setWeight)(weight + STEP_G)}>
                          +
                        </button>
                      </div>
                      <p className="hint">{t('product.weight_hint')}</p>
                    </div>
                    <div className="field">
                      <label htmlFor="msg">
                        {t('product.message')} <span className="opt">{t('product.message_opt')}</span>
                      </label>
                      <input id="msg" type="text" maxLength={MESSAGE_MAX} placeholder={t('product.message_placeholder')} value={message} onChange={(e) => changed(setMessage)(e.target.value)} />
                    </div>
                    <div className="check-field">
                      <label className="check">
                        <input type="checkbox" aria-describedby="fig-hint" checked={figurines} onChange={(e) => changed(setFigurines)(e.target.checked)} />{' '}
                        {t('product.figurines')} <span className="extra">+35 lei</span>
                      </label>
                      <p className="hint" id="fig-hint">
                        {t('product.figurines_hint')}
                      </p>
                    </div>
                    <div className="field">
                      <span className="label-text">
                        {t('product.photo')} <span className="opt">{t('product.optional')}</span>
                      </span>
                      <div className="upload">
                        <svg className="art" viewBox="0 0 40 40" aria-hidden="true">
                          <rect x="5" y="9" width="30" height="24" rx="1" />
                          <circle cx="14" cy="17" r="3" />
                          <path d="M5 29 L15 21 L22 27 L27 23 L35 30" />
                        </svg>
                        <input
                          id="photo"
                          type="file"
                          accept={PHOTO_TYPES.join(',')}
                          aria-invalid={photoError || undefined}
                          aria-describedby={photoError ? 'photo-error' : undefined}
                          onChange={pickPhoto}
                        />
                        <label htmlFor="photo" className="arrow-link">
                          {t(editing && (photo || keptPhoto) ? 'product.photo_pick_other' : 'product.photo_pick')}
                        </label>
                        {photo || keptPhoto?.name ? (
                          <span className="hint">{t('product.photo_chosen', { name: photo?.name ?? keptPhoto?.name ?? '' })}</span>
                        ) : (
                          <span className="hint">{t('product.photo_hint')}</span>
                        )}
                        {editing && (photo || keptPhoto) && (
                          <button type="button" className="label photo-remove" onClick={removePhoto}>
                            {t('product.photo_remove')}
                          </button>
                        )}
                        {photoError && (
                          <p className="field-error" id="photo-error">
                            {t('product.photo_error')}
                          </p>
                        )}
                      </div>
                      <p className="hint">{t('product.photo_warning')}</p>
                    </div>
                  </>
                ) : piece ? (
                  <div className="field">
                    <label className="label-text" htmlFor="pieces">
                      {t('product.pieces')}
                    </label>
                    <PieceCount id="pieces" text={pieces} errorId="pieces-error" invalid={piecesWrong} onText={(text) => changed(setPieces)(text)} />
                    {piecesWrong && (
                      <p className="field-error" id="pieces-error" role="alert">
                        {t('product.pieces_error')}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="field">
                    <span className="label-text" id="b-label">
                      {t('product.boxes')}
                    </span>
                    <div className="stepper" role="group" aria-labelledby="b-label">
                      <button type="button" aria-label={t('product.fewer')} disabled={boxes <= 1} onClick={() => changed(setBoxes)(boxes - 1)}>
                        −
                      </button>
                      <output aria-live="polite">{boxesText}</output>
                      <button type="button" aria-label={t('product.more_boxes')} onClick={() => changed(setBoxes)(boxes + 1)}>
                        +
                      </button>
                    </div>
                  </div>
                )}
                <div className="field">
                  <label htmlFor="notes">
                    {t('product.notes')} <span className="opt">{t('product.optional')}</span>
                  </label>
                  <textarea id="notes" placeholder={t('product.notes_placeholder')} value={notes} onChange={(e) => changed(setNotes)(e.target.value)} />
                </div>
              </fieldset>

              <section className="summary on-scroll" aria-labelledby="sum-title">
                <h2 id="sum-title" className="label">
                  {t(cake ? 'product.estimate_cake' : piece ? 'product.estimate_piece' : 'product.estimate_box')}
                </h2>
                <dl aria-busy={!quoted && !piecesWrong}>
                  <dt>
                    {cake ? (
                      t('product.line_cake', { weight: formatKg(weight, lang) })
                    ) : !piece ? (
                      t('product.line_box', { name: product.name, boxes: boxesText })
                    ) : (
                      <>
                        <span lang="ro">{product.name}</span>
                        {amountText && `, ${amountText}`}
                      </>
                    )}
                  </dt>
                  <dd>{piecesWrong ? '— lei' : base}</dd>
                  {cake && figurines && (
                    <>
                      <dt>{t('product.figurines')}</dt>
                      <dd>{est ? money(bani(est.extras)) : '— lei'}</dd>
                    </>
                  )}
                  <dt className="total">{t(piece ? 'product.total_piece' : 'product.total')}</dt>
                  <dd className="total">{total}</dd>
                </dl>
                {!piece && <p className="note">{t(cake ? 'product.note_cake' : 'product.note_box')}</p>}
                {addError && (
                  <p className="alert" role="alert">
                    {t('product.add_error')}
                  </p>
                )}
                {added ? (
                  <div className="added" role="status">
                    <strong>{t('product.added')}</strong>
                    <span>{t(placed ? 'edit.added_text' : 'product.added_text')}</span>
                    <span className="links">
                      <Link className="arrow-link" to={BASKET_PATH}>
                        {t('product.see_order')}
                      </Link>
                      <Link className="label more" to="/catalog">
                        {t('product.choose_more')}
                      </Link>
                    </span>
                  </div>
                ) : editing ? (
                  <>
                    <button className="btn btn-primary" type="submit" disabled={adding}>
                      {t(placed ? 'edit.keep_line' : 'product.save')}
                    </button>
                    <Link className="label cancel" to={BASKET_PATH}>
                      {t('product.cancel')}
                    </Link>
                  </>
                ) : (
                  <button className="btn btn-primary" type="submit" disabled={adding}>
                    {t('product.add')}
                  </button>
                )}
              </section>
            </form>
          </div>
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
