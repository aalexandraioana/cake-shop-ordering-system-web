import { useEffect, useState } from 'react'
import { ownerReports, type CategoryKey, type OwnerReports } from '../api'
import { useAmount } from '../amount'
import { locale, romanianToday, utc } from '../dates'
import { useT } from '../i18n'
import type { MessageKey } from '../i18n/ro'
import './Page.css'
import './Reports.css'

const limitName = (category: CategoryKey): MessageKey => (category === 'prajituri' ? 'production.capacity_boxes' : `category.${category}`)

/** "2026-12", 1 → "2027-01" */
function addMonths(month: string, months: number): string {
  const day = utc(`${month}-01`)
  day.setUTCMonth(day.getUTCMonth() + months)
  return day.toISOString().slice(0, 7)
}

// Screen DS-cake-reports, built from its approved mock (docs/design/mocks/DS-cake-reports.html): what was ordered, how
// full production was and how many deliveries arrived on time, one month at a time (C-011, D-019).
export default function Reports() {
  const { t, lang } = useT()
  const [report, setReport] = useState<OwnerReports | null>(null)
  // null: the server's current month.
  const [month, setMonth] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    let live = true
    ownerReports(month)
      .then((next) => live && setReport(next))
      .catch(() => live && setLoadFailed(true))
    return () => {
      live = false
    }
  }, [month, attempt])

  const shown = month ?? report?.month ?? romanianToday().slice(0, 7)
  // While another month loads, the last one is kept only for how far the arrows go.
  const loaded = !loadFailed && report?.month === shown ? report : null

  function move(months: number) {
    setLoadFailed(false)
    setMonth(addMonths(shown, months))
  }

  function retry() {
    setLoadFailed(false)
    setAttempt((a) => a + 1)
  }

  return (
    <div className="reports">
      <main className="wrap">
        <section className="hero">
          <span className="label kicker rise">{t('role.owner')}</span>
          <span className="script write" aria-hidden="true">
            {t('reports.script')}
          </span>
          <h1 className="caps rise">{t('nav.reports')}</h1>
          <div className="diamond grow" aria-hidden="true">
            ◆
          </div>
          <p className="italic rise">{t('reports.lead')}</p>
        </section>

        <div className="month-head">
          <button className="icon-btn" type="button" aria-label={t('calendar.prev')} disabled={!report || shown <= report.first_month} onClick={() => move(-1)}>
            ‹
          </button>
          <h2 className="caps" aria-live="polite">
            {utc(`${shown}-01`).toLocaleDateString(locale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' })}
          </h2>
          <button className="icon-btn" type="button" aria-label={t('calendar.next')} disabled={!report || shown >= report.last_month} onClick={() => move(1)}>
            ›
          </button>
        </div>

        {loadFailed && (
          <div className="alert load" role="alert">
            <span>{t('reports.load_error')}</span>
            <button className="arrow-link" type="button" onClick={retry}>
              {t('catalog.retry')}
            </button>
          </div>
        )}
        {!loaded && !loadFailed && (
          <>
            <p className="state" role="status">
              {t('app.loading')}
            </p>
            <div className="skeleton" aria-hidden="true">
              {Array.from({ length: 5 }, (_, i) => (
                <span key={i} />
              ))}
            </div>
          </>
        )}
        {loaded && (
          <div className="layout">
            <div className="side">
              <Products products={loaded.products} />
              <Deliveries deliveries={loaded.deliveries} />
            </div>
            <Load days={loaded.load} />
          </div>
        )}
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

function Products({ products }: { products: OwnerReports['products'] }) {
  const { t } = useT()
  const amount = useAmount()

  return (
    <section className="report" aria-labelledby="products-title">
      <h3 id="products-title">{t('reports.products')}</h3>
      <p className="hint">{t('reports.products_hint')}</p>
      {products.length === 0 ? (
        <p className="none">{t('reports.products_none')}</p>
      ) : (
        <table className="products">
          <thead>
            <tr className="label">
              <th scope="col">{t('reports.product')}</th>
              <th scope="col">{t('reports.orders')}</th>
              <th scope="col">{t('reports.quantity')}</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product.id}>
                <th scope="row" lang="ro">
                  {product.name}
                </th>
                <td>{product.orders}</td>
                <td>{amount(product)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function Deliveries({ deliveries }: { deliveries: OwnerReports['deliveries'] }) {
  const { t } = useT()
  const { on_time, late, early, failed, unmarked } = deliveries
  const made = on_time + late + early

  return (
    <section className="report" aria-labelledby="deliveries-title">
      <h3 id="deliveries-title">{t('reports.deliveries')}</h3>
      {made === 0 ? (
        <p className="none">{t('reports.deliveries_none')}</p>
      ) : (
        <div>
          {/* Never rounded up: 100% is every one of them. */}
          <p className="share">{Math.floor((100 * on_time) / made)}%</p>
          <p className="share-of">{t(shareKey(on_time, made), { n: String(on_time), made: String(made) })}</p>
        </div>
      )}
      {made + failed + unmarked > 0 && (
        <dl className="counts">
          {(['late', 'early', 'failed', 'unmarked'] as const).map((name) => (
            <div key={name}>
              <dt className="label">{t(`reports.${name}`)}</dt>
              <dd>{deliveries[name]}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

/** The verb goes with the deliveries on time, the noun with those made: "1 din 3 livrări făcute a ajuns", "46 din 50 de livrări făcute au ajuns". */
function shareKey(onTime: number, made: number): MessageKey {
  if (made === 1) return 'reports.share_of_one'
  const noun = made % 100 >= 1 && made % 100 <= 19 ? 'few' : 'many'
  return onTime === 1 ? `reports.share_one_of_${noun}` : `reports.share_of_${noun}`
}

function Load({ days }: { days: OwnerReports['load'] }) {
  const { t, lang } = useT()

  return (
    <section className="report" aria-labelledby="days-title">
      <h3 id="days-title">{t('reports.load')}</h3>
      <p className="hint">{t('reports.load_hint')}</p>
      {days.length === 0 ? (
        <p className="none">{t('reports.load_none')}</p>
      ) : (
        <>
          <table className="days">
            <thead>
              <tr className="label">
                <th scope="col">{t('reports.day')}</th>
                {days[0].capacity.map(({ category }) => (
                  <th key={category} scope="col">
                    {t(limitName(category))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map(({ date, capacity }) => (
                <tr key={date}>
                  <th scope="row">{utc(date).toLocaleDateString(locale(lang), { weekday: 'short', day: 'numeric', timeZone: 'UTC' })}</th>
                  {capacity.map(({ category, used, capacity: limit }) => (
                    <td key={category} className={used > limit ? 'over' : used > 0 && used === limit ? 'full' : undefined}>
                      {used} / {limit}
                      <span className="meter" aria-hidden="true">
                        <span style={{ width: `${Math.min(100, Math.round((100 * used) / (limit || 1)))}%` }} />
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="hint">{t('reports.load_days')}</p>
        </>
      )}
    </section>
  )
}
