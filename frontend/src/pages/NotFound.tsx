import { Link } from 'react-router'
import { useT } from '../i18n'
import './Page.css'

// The 404 page, from DS-cake-shell.
export default function NotFound({ home }: { home: string }) {
  const { t } = useT()

  return (
    <main className="wrap">
      <section className="page-hero">
        <span className="label">{t('notfound.label')}</span>
        <h1 className="caps">{t('notfound.title')}</h1>
        <div className="diamond" aria-hidden="true">
          ◆
        </div>
        <p className="italic">{t('notfound.text')}</p>
        <Link className="arrow-link" to={home}>
          {t('notfound.home')}
        </Link>
      </section>
    </main>
  )
}
