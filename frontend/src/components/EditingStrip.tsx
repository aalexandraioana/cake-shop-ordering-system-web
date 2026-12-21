import { Link, useLocation, useNavigate } from 'react-router'
import { useBasket } from '../basket'
import { useT } from '../i18n'
import { BASKET_PATH } from '../routes'
import './EditingStrip.css'

/** While a placed order is being changed: says so in the checkout, the catalog and on the product pages (D-018). */
export default function EditingStrip() {
  const { t } = useT()
  const { editing, stopEditing } = useBasket()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const shopping = pathname.startsWith('/catalog')
  if (!editing || !(shopping || pathname === BASKET_PATH)) return null

  function giveUp() {
    navigate('/comenzile-mele')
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
        <button className="label" type="button" onClick={giveUp}>
          {t('edit.stop')}
        </button>
      </div>
    </div>
  )
}
