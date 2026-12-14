import { useT } from '../i18n'
import type { MessageKey } from '../i18n/ro'
import './Page.css'

// A screen not built yet (D-035), from DS-cake-shell: its later plan replaces this page.
// `hasMenu`: whether the line can point to the menu (the courier has none).
export default function Placeholder({ title, hasMenu }: { title: MessageKey; hasMenu: boolean }) {
  const { t } = useT()

  return (
    <main className="wrap">
      <section className="page-hero">
        <span className="label">{t('placeholder.label')}</span>
        <span className="script" aria-hidden="true">
          {t('placeholder.script')}
        </span>
        <h1 className="caps">{t(title)}</h1>
        <div className="diamond" aria-hidden="true">
          ◆
        </div>
        <p className="italic">{t(hasMenu ? 'placeholder.text' : 'placeholder.text_no_menu')}</p>
      </section>
    </main>
  )
}
