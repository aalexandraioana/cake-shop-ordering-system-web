import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import {
  ApiError,
  CATEGORIES,
  PHOTO_TYPES,
  addProduct,
  menu,
  updateProduct,
  uploadProductPhoto,
  type ApiErrorKind,
  type CategoryKey,
  type FieldErrors,
  type MenuForm,
  type MenuProduct,
} from '../api'
import { useT } from '../i18n'
import type { MessageKey } from '../i18n/ro'
import { formatLei, productsKey, priceOf } from '../money'
import { resizePhoto } from '../resizePhoto'
import './Page.css'
import './Products.css'

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ok'; products: MenuProduct[] }
// The open form; `key` is new at each opening, so a product keeps its form when its first save gives it an id.
type Open = { key: number; product: MenuProduct | null }

/** Puts a saved product in the list; a new one goes last, as on the server (D-038). */
function withProduct(products: MenuProduct[], saved: MenuProduct): MenuProduct[] {
  return products.some((p) => p.id === saved.id) ? products.map((p) => (p.id === saved.id ? saved : p)) : [...products, saved]
}

function Photo({ url }: { url: string | null }) {
  if (url) return <div className="ph" aria-hidden="true"><img className="img" loading="lazy" src={url} alt="" /></div>
  return (
    <div className="ph none" aria-hidden="true">
      <svg className="art" viewBox="0 0 40 40">
        <rect x="5" y="9" width="30" height="24" rx="1" />
        <circle cx="14" cy="17" r="3" />
        <path d="M5 29 L15 21 L22 27 L27 23 L35 30" />
      </svg>
    </div>
  )
}

// Screen DS-cake-products, built from its approved mock (docs/design/mocks/DS-cake-products.html): the owner's menu
// with its prices and photos (C-004, D-038, D-039). Names and descriptions are Romanian only (D-030).
export default function Products() {
  const { t, lang } = useT()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [open, setOpen] = useState<Open | null>(null)
  const [unsaved, setUnsaved] = useState(false)
  // Another product was asked for while this one has unsaved changes.
  const [blocked, setBlocked] = useState(false)
  const openings = useRef(0)
  const page = useRef<HTMLDivElement>(null)
  // The button the focus returns to when the form closes.
  const returnTo = useRef<string | null>(null)

  useEffect(() => {
    let live = true
    menu()
      .then((products) => live && setLoad({ status: 'ok', products }))
      .catch(() => live && setLoad({ status: 'error' }))
    return () => {
      live = false
    }
  }, [attempt])

  useEffect(() => {
    if (open || !returnTo.current) return
    page.current?.querySelector<HTMLElement>(`[data-opens="${returnTo.current}"]`)?.focus()
    returnTo.current = null
  }, [open])

  function retry() {
    setLoad({ status: 'loading' })
    setAttempt((a) => a + 1)
  }

  function openForm(product: MenuProduct | null) {
    if (open && open.product?.id === product?.id) return
    if (open && unsaved) return setBlocked(true)
    openings.current += 1
    setOpen({ key: openings.current, product })
  }

  function closeForm() {
    returnTo.current = String(open?.product?.id ?? 'new')
    setOpen(null)
    changed(false)
  }

  function changed(now: boolean) {
    setUnsaved(now)
    setBlocked(false)
  }

  function saved(product: MenuProduct) {
    setLoad((l) => (l.status === 'ok' ? { ...l, products: withProduct(l.products, product) } : l))
    setOpen((o) => o && { ...o, product })
  }

  const products = load.status === 'ok' ? load.products : []

  return (
    <div className={`products${open ? ' editing' : ''}`} ref={page}>
      <main className="wrap">
        <section className="hero">
          <span className="script write" aria-hidden="true">
            {t('products.script')}
          </span>
          <h1 className="caps rise">{t('nav.products')}</h1>
          <div className="diamond grow" aria-hidden="true">
            ◆
          </div>
          <p className="italic rise">{t('products.lead')}</p>
          {load.status === 'ok' && (
            <button className="btn btn-primary" type="button" data-opens="new" onClick={() => openForm(null)}>
              {t('products.add')}
            </button>
          )}
        </section>

        <div className={`layout${open ? ' open' : ''}`}>
          <div className="list">
            {load.status === 'loading' && (
              <>
                <p className="state" role="status">
                  {t('app.loading')}
                </p>
                <div className="group" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="row skeleton">
                      <div className="ph">
                        <div className="img" />
                      </div>
                      <div className="about">
                        <span />
                        <span />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
            {load.status === 'error' && (
              <div className="alert load" role="alert">
                <span>{t('products.load_error')}</span>
                <button className="arrow-link" type="button" onClick={retry}>
                  {t('catalog.retry')}
                </button>
              </div>
            )}
            {load.status === 'ok' && products.length === 0 && <p className="state">{t('products.empty')}</p>}

            {CATEGORIES.map((category) => ({ category, items: products.filter((p) => p.category === category) }))
              .filter(({ items }) => items.length > 0)
              .map(({ category, items }) => (
                <section key={category} className="group" aria-labelledby={`group-${category}`}>
                  <h2 className="caps" id={`group-${category}`}>
                    {t(`category.${category}`)} <span className="n">{t(productsKey(items.length), { n: String(items.length) })}</span>
                  </h2>
                  <ul>
                    {items.map((p) => {
                      const current = open?.product?.id === p.id
                      const [priceKey, priceLei] = priceOf(p)
                      const price = t(priceKey, { price: formatLei(priceLei, lang) })
                      return (
                        <li key={p.id} className={`row${p.active ? '' : ' hidden-product'}${current ? ' current' : ''}`}>
                          <Photo url={p.photo_url} />
                          <div className="about">
                            <h3 lang="ro">{p.name}</h3>
                            <p className="price">
                              {p.box_weight_g === null ? price : `${price} · ${t('products.box', { n: String(p.box_weight_g) })}`}
                            </p>
                            {!p.active && (
                              <p className="off">
                                <b>{t('products.hidden')}</b> · {t('products.hidden_text')}
                              </p>
                            )}
                            {!p.photo_url && <p className="off">{t('products.no_photo')}</p>}
                          </div>
                          <button
                            className="arrow-link"
                            type="button"
                            data-opens={p.id}
                            aria-label={t(current ? 'products.opened_label' : 'products.edit_label', { name: p.name })}
                            aria-current={current || undefined}
                            onClick={() => openForm(p)}
                          >
                            {t(current ? 'products.opened' : 'products.edit')}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ))}
          </div>

          {open && <ProductForm key={open.key} product={open.product} blocked={blocked} onChanged={changed} onSaved={saved} onClose={closeForm} />}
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

type Note = { what: 'save_failed'; why: MessageKey } | { what: 'photo_failed' } | { what: 'saved' }

interface FormProps {
  /** null while a new product has not been saved yet. */
  product: MenuProduct | null
  blocked: boolean
  onChanged: (unsaved: boolean) => void
  onSaved: (product: MenuProduct) => void
  onClose: () => void
}

function ProductForm({ product, blocked, onChanged, onSaved, onClose }: FormProps) {
  const { t, lang } = useT()
  const [category, setCategory] = useState<CategoryKey>(product?.category ?? 'cake')
  const [name, setName] = useState(product?.name ?? '')
  const [description, setDescription] = useState(product?.description ?? '')
  const [price, setPrice] = useState(product ? formatLei(priceOf(product)[1], lang) : '')
  const [boxWeight, setBoxWeight] = useState(String(product?.box_weight_g ?? ''))
  const [active, setActive] = useState(product?.active ?? true)
  // A chosen photo, already made smaller, waiting to be uploaded.
  const [photo, setPhoto] = useState<{ name: string; blob: Blob } | null>(null)
  const [photoError, setPhotoError] = useState(false)
  const [busy, setBusy] = useState<'no' | 'photo' | 'saving'>('no')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [note, setNote] = useState<Note | null>(null)
  const panel = useRef<HTMLElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  const photoNote = useRef<HTMLParagraphElement>(null)
  // What had the focus before it was disabled.
  const focused = useRef<Element | null>(null)
  const isPiece = category === 'bucata'
  const isBox = category !== 'cake' && !isPiece

  // Opening a product brings the form, with its buttons, into view and moves the focus to its title.
  useEffect(() => {
    panel.current?.scrollIntoView()
    title.current?.focus({ preventScroll: true })
  }, [])

  // A disabled or removed control loses the focus: give it back, or to the save button when the control is gone.
  useEffect(() => {
    if (busy !== 'no' || !focused.current) return
    const back = focused.current.isConnected ? (focused.current as HTMLElement) : saveButton.current
    focused.current = null
    if (document.activeElement === document.body) back?.focus({ preventScroll: true })
  }, [busy])

  useEffect(() => {
    if (photoError) photoNote.current?.scrollIntoView({ block: 'nearest' })
  }, [photoError])

  function start(what: 'photo' | 'saving') {
    focused.current = document.activeElement
    setBusy(what)
  }

  function edited() {
    onChanged(true)
    if (note?.what === 'saved') setNote(null)
  }

  async function pickPhoto(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    start('photo')
    setPhotoError(false)
    try {
      if (!PHOTO_TYPES.includes(file.type)) throw new Error('not a photo')
      setPhoto({ name: file.name, blob: await resizePhoto(file) })
    } catch {
      setPhoto(null)
      setPhotoError(true)
    }
    // Choosing the same file again counts as a new choice.
    input.value = ''
    setBusy('no')
  }

  async function upload(id: number, blob: Blob) {
    try {
      onSaved(await uploadProductPhoto(id, blob))
      setPhoto(null)
      setNote({ what: 'saved' })
      onChanged(false)
    } catch {
      setNote({ what: 'photo_failed' })
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy !== 'no') return
    start('saving')
    setNote(null)
    setErrors({})
    // Until it is saved, the form must stay open.
    onChanged(true)

    const weight = boxWeight.trim()
    const form: MenuForm = {
      name: name.trim(),
      description: description.trim() || null,
      // Romanian writes the decimals with a comma, the server takes a point.
      ...(isPiece ? { price_per_piece: price.trim().replace(',', '.') } : { price_per_100g: price.trim().replace(',', '.') }),
      box_weight_g: !isBox || weight === '' ? null : /^\d+$/.test(weight) ? Number(weight) : weight,
      active,
    }
    try {
      const next = product ? await updateProduct(product.id, form) : await addProduct(category, form)
      onSaved(next)
      setPrice(formatLei(priceOf(next)[1], lang))
      if (photo) {
        await upload(next.id, photo.blob)
      } else {
        setNote({ what: 'saved' })
        onChanged(false)
      }
    } catch (e) {
      const error = e instanceof ApiError ? e : null
      setErrors(error?.fields ?? {})
      const kind: ApiErrorKind = error?.kind ?? 'server'
      setNote({ what: 'save_failed', why: error?.status === 422 ? 'products.check_fields' : `error.${kind}` })
    }
    setBusy('no')
  }

  async function retryPhoto() {
    if (!product || !photo || busy !== 'no') return
    start('saving')
    setNote(null)
    await upload(product.id, photo.blob)
    setBusy('no')
  }

  const saving = busy === 'saving'

  return (
    <section className="panel" ref={panel} aria-labelledby="form-title">
      <button className="back label" type="button" disabled={saving} onClick={onClose}>
        {t('nav.products')}
      </button>
      <h2 className="caps" id="form-title" ref={title} tabIndex={-1} lang={product ? 'ro' : undefined}>
        {product?.name ?? t('products.new')}
      </h2>
      <form noValidate onSubmit={save} onChange={edited}>
        {product ? (
          <div className="field">
            <span className="label-text">{t('products.category')}</span>
            <span className="fixed">{t(`category.${product.category}`)}</span>
            <p className="hint">{t('products.category_fixed')}</p>
          </div>
        ) : (
          <Field id="category" label={t('products.category')} hint={t('products.category_hint')}>
            {(aria) => (
              <select {...aria} value={category} onChange={(e) => setCategory(e.target.value as CategoryKey)}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`category.${c}`)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        <Field id="name" label={t('products.name')} error={errors.name && t('products.name_error')}>
          {(aria) => <input {...aria} type="text" lang="ro" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field
          id="description"
          label={
            <>
              {t('products.description')} <span className="opt">{t('product.optional')}</span>
            </>
          }
          hint={t(isPiece ? 'products.description_hint_piece' : 'products.description_hint')}
        >
          {(aria) => <textarea {...aria} lang="ro" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />}
        </Field>
        <div className={`pair${isBox ? ' two' : ''}`}>
          <Field id="price" label={t('products.price')} hint={t('products.price_hint')} error={(errors.price_per_100g || errors.price_per_piece) && t('products.price_error')}>
            {(aria) => (
              <div className="unit">
                <input {...aria} type="text" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
                <span className="u">{t(isPiece ? 'products.price_unit_piece' : 'products.price_unit')}</span>
              </div>
            )}
          </Field>
          {isBox && (
            <Field
              id="box-weight"
              label={t('products.box_weight')}
              hint={t('products.box_weight_hint')}
              error={errors.box_weight_g && t('products.box_weight_error')}
            >
              {(aria) => (
                <div className="unit">
                  <input {...aria} type="text" inputMode="numeric" value={boxWeight} onChange={(e) => setBoxWeight(e.target.value)} />
                  <span className="u">g</span>
                </div>
              )}
            </Field>
          )}
        </div>
        <div className="field">
          <span className="label-text">
            {t('products.photo')} <span className="opt">{t('product.optional')}</span>
          </span>
          <div className="photo">
            <Photo url={product?.photo_url ?? null} />
            <div className="pick">
              <input
                id="photo"
                type="file"
                accept={PHOTO_TYPES.join(',')}
                disabled={busy !== 'no'}
                aria-invalid={photoError || undefined}
                aria-describedby="photo-note"
                onChange={pickPhoto}
              />
              <label className="arrow-link" htmlFor="photo">
                {t(product?.photo_url ? 'products.photo_change' : 'product.photo_pick')}
              </label>
              <p className={photoError ? 'field-error' : 'hint'} id="photo-note" ref={photoNote} aria-live="polite">
                {photoError ? t('products.photo_error') : photo ? t('product.photo_chosen', { name: photo.name }) : t('products.photo_hint')}
              </p>
            </div>
          </div>
        </div>
        <div>
          <label className="check">
            <input type="checkbox" aria-describedby="active-hint" checked={active} onChange={(e) => setActive(e.target.checked)} /> {t('products.active')}
          </label>
          <p className="hint" id="active-hint">
            {t('products.active_hint')}
          </p>
        </div>

        <div className="foot">
          {note?.what === 'save_failed' && (
            <Alert title={t('products.save_failed')}>{t(note.why)}</Alert>
          )}
          {note?.what === 'photo_failed' && (
            <Alert title={t('products.photo_failed')}>
              {t('products.photo_failed_text')}
              <br />
              <button className="arrow-link" type="button" onClick={retryPhoto}>
                {t('products.photo_retry')}
              </button>
            </Alert>
          )}
          {blocked && <Alert title={t('products.unsaved')}>{t('products.unsaved_text')}</Alert>}
          {note?.what === 'saved' && (
            <div className="done" role="status">
              <strong>{t('products.saved')}</strong>
              <span>{t(product?.active ? 'products.saved_text' : 'products.saved_hidden')}</span>
            </div>
          )}
          <div className="actions">
            <button ref={saveButton} className="btn btn-primary" type="submit" disabled={busy !== 'no'}>
              {t(saving ? 'products.saving' : 'products.save')}
            </button>
            <button className="btn btn-outline" type="button" disabled={saving} onClick={onClose}>
              {t(note?.what === 'saved' ? 'products.close' : 'products.cancel')}
            </button>
          </div>
        </div>
      </form>
    </section>
  )
}

function Alert({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="alert" role="alert">
      <span>
        <strong>{title}</strong>
        {children}
      </span>
    </div>
  )
}

type FieldAria = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }

/** A labelled control with its hint, or its error in the hint's place. */
function Field({ id, label, hint, error, children }: { id: string; label: ReactNode; hint?: string; error?: string; children: (aria: FieldAria) => ReactNode }) {
  const note = error ?? hint
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && (
        <p className={error ? 'field-error' : 'hint'} id={`${id}-note`}>
          {note}
        </p>
      )}
    </div>
  )
}
