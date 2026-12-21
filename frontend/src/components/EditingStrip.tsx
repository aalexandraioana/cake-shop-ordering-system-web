import { Link, useLocation, useNavigate } from 'react-router'
import { useBasket } from '../basket'
import { useT } from '../i18n'
import { BASKET_PATH, CHANGE_PARAM } from '../routes'
import './EditingStrip.css'

/** While a placed order is being changed: says so in the checkout, the catalog and on the product pages (D-018). */
export default function EditingStrip() {
  const { t } = useT()
  const { editing, saving, stopEditing } = useBasket()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const shopping = pathname.startsWith('/catalog')
  if (!editing || !(shopping || pathname === BASKET_PATH)) return null
  // Another order is being opened: this one's number would be the wrong one.
  const opening = new URLSearchParams(search).get(CHANGE_PARAM)
  if (opening && Number(opening) !== editing.id) return null

  function giveUp() {
    navigate('/comenzile-mele', { state: { focus: true } })
    stopEditing()
  }

  return (
    <div className="editing" role="region" aria-label={t('edit.strip_label')}>
      <div className="wrap">
        <p>{t('edit.strip', { n: String(editing.id) })}</p>
        {shopping && (
          <Link className="label" to={BASKET_PATH}>
            {t('edit.back')}
          </Link>
        )}
        <button className="label" type="button" disabled={saving} onClick={giveUp}>
          {t('edit.stop')}
        </button>
      </div>
    </div>
  )
}
