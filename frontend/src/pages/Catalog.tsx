import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { CATEGORIES, catalog, type Catalog as CatalogData, type CategoryKey, type Product } from '../api'
import CakeArt from '../components/CakeArt'
import { useT } from '../i18n'
import { formatLei, priceOf } from '../money'
import { useReveal } from '../reveal'
import './Page.css'
import './Catalog.css'

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ok'; data: CatalogData }

// Screen DS-cake-catalog, built from its approved mock (docs/design/mocks/DS-cake-catalog.html).
// The customer's home (D-019); guests browse it too (D-035). Names and descriptions are Romanian only (D-030).
export default function Catalog() {
  const { t, lang } = useT()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [filter, setFilter] = useState<CategoryKey | 'all'>('all')
  const page = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    catalog()
      .then((data) => live && setLoad({ status: 'ok', data }))
      .catch(() => live && setLoad({ status: 'error' }))
    return () => {
      live = false
    }
  }, [attempt])

  const products = load.status === 'ok' ? load.data.products : []
  // Only the categories that have products (A1).
  const present = CATEGORIES.filter((c) => products.some((p) => p.category === c))
  const shown = filter === 'all' ? products : products.filter((p) => p.category === filter)
  useReveal(page, `${load.status}${filter}`)

  function retry() {
    setLoad({ status: 'loading' })
    setAttempt((a) => a + 1)
  }

  const meta = (p: Product) =>
    p.unit === 'cake' ? t('catalog.meta_cake') : p.unit === 'piece' ? t('catalog.meta_piece') : t('catalog.meta_box', { category: t(`category.${p.category}`) })
  const price = (p: Product) => {
    const [key, lei] = priceOf(p)
    return t(key, { price: formatLei(lei, lang) })
  }

  return (
    <div className="catalog" ref={page}>
      <main className="wrap">
        <section className="hero">
          <span className="label kicker rise">{t('catalog.kicker')}</span>
          <div className="titlerow">
            <CakeArt />
            <div>
              <span className="script write" aria-hidden="true">
                {t('catalog.script')}
              </span>
              <h1 className="caps rise">{t('nav.catalog')}</h1>
            </div>
          </div>
          <div className="diamond grow" aria-hidden="true">
            ◆
          </div>
          {load.status === 'ok' && (
            <p className="italic lead rise">
              {t('catalog.lead', { notice: String(load.data.notice_days), busy: String(load.data.busy_notice_days) })}
            </p>
          )}
        </section>

        {present.length > 0 && (
          <div className="cats label" role="group" aria-label={t('catalog.categories')}>
            {(['all', ...present] as const).map((c) => (
              <button key={c} type="button" aria-pressed={filter === c} onClick={() => setFilter(c)}>
                {c === 'all' ? t('catalog.all') : t(`category.${c}`)}
              </button>
            ))}
          </div>
        )}

        {load.status === 'error' && (
          <div className="alert catalog-state" role="alert">
            <span>{t('catalog.error')}</span>
            <button className="arrow-link" type="button" onClick={retry}>
              {t('catalog.retry')}
            </button>
          </div>
        )}
        {load.status === 'ok' && products.length === 0 && <p className="italic catalog-state empty">{t('catalog.empty')}</p>}

        <ul className="grid" aria-label={t('nav.catalog')} aria-busy={load.status === 'loading'}>
          {load.status === 'loading'
            ? [0, 1, 2].map((i) => (
                <li key={i} className="product skeleton" aria-hidden="true">
                  <div className="ph">
                    <div className="img" />
                  </div>
                </li>
              ))
            : shown.map((p) => (
                <li key={p.id} className="product on-scroll">
                  <div className="ph" aria-hidden="true">
                    {p.photo_url ? <img className="img" loading="lazy" src={p.photo_url} alt="" /> : <div className="img" />}
                  </div>
                  <h2 lang="ro">{p.name}</h2>
                  <p className="meta italic">{meta(p)}</p>
                  <p className="price italic">{price(p)}</p>
                  <Link className="arrow-link" to={`/catalog/${p.id}`} aria-label={t('catalog.order_label', { name: p.name })}>
                    {t('catalog.order')}
                  </Link>
                </li>
              ))}
        </ul>
      </main>

      <section className="how" aria-labelledby="how-title">
        <div className="wrap">
          <h2 id="how-title" className="caps on-scroll">
            {t('catalog.how')}
          </h2>
          <div className="diamond on-scroll" aria-hidden="true">
            ◆
          </div>
          <ol>
            <li className="on-scroll">
              <svg className="art draw icon" viewBox="0 0 48 48" aria-hidden="true">
                <path pathLength={1} d="M6 40 H42" />
                <rect pathLength={1} x="10" y="28" width="28" height="12" />
                <rect pathLength={1} x="15" y="18" width="18" height="10" />
                <path pathLength={1} d="M24 18 V12" />
                <path pathLength={1} d="M24 6 C22 8.5 22 11 24 11 C26 11 26 8.5 24 6Z" />
                <path className="soft" pathLength={1} d="M15 21 q3 3 6 0 q3 3 6 0 q3 3 6 0" />
                <path className="soft" pathLength={1} d="M10 31 q3.5 3 7 0 q3.5 3 7 0 q3.5 3 7 0 q3.5 3 7 0" />
              </svg>
              <h3>{t('catalog.how1_title')}</h3>
              <p className="italic">{t('catalog.how1')}</p>
            </li>
            <li className="on-scroll">
              <svg className="art draw icon" viewBox="0 0 48 48" aria-hidden="true">
                <rect pathLength={1} x="8" y="12" width="32" height="28" rx="2" />
                <path pathLength={1} d="M8 20 H40" />
                <path pathLength={1} d="M16 8 V15" />
                <path pathLength={1} d="M32 8 V15" />
                <path className="soft" pathLength={1} d="M17 30 l5 5 l10 -10" />
              </svg>
              <h3>{t('catalog.how2_title')}</h3>
              <p className="italic">{t('catalog.how2')}</p>
            </li>
            <li className="on-scroll">
              <svg className="art draw icon" viewBox="0 0 48 48" aria-hidden="true">
                <path pathLength={1} d="M12 16 C12 9 22 9 22 16 C22 22 17 27 17 27 C17 27 12 22 12 16Z" />
                <circle pathLength={1} cx="17" cy="16" r="2" />
                <path className="soft" pathLength={1} d="M17 31 C17 41 36 40 36 30" />
                <path pathLength={1} d="M32 24 C32 19 40 19 40 24 C40 28 36 31 36 31 C36 31 32 28 32 24Z" />
              </svg>
              <h3>{t('catalog.how3_title')}</h3>
              <p className="italic">{t('catalog.how3')}</p>
            </li>
          </ol>
        </div>
      </section>

      <footer className="page-foot">
        <div className="diamond" aria-hidden="true">
          ◆
        </div>
        <p className="label">{t('app.title')}</p>
      </footer>
    </div>
  )
}
