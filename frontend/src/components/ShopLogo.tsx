import { Link } from 'react-router'
import logoDark from '../assets/logo-dark.png'
import logoLight from '../assets/logo-light.png'
import { useT } from '../i18n'

// The shop's logo, linked to a start page: brown ink in light, cream in dark (the switch is in base.css).
export default function ShopLogo({ to }: { to: string }) {
  const { t } = useT()

  return (
    <Link className="logo" to={to} aria-label={t('nav.home')}>
      <img className="on-light" src={logoLight} alt="" width={400} height={238} />
      <img className="on-dark" src={logoDark} alt="" width={400} height={238} />
    </Link>
  )
}
