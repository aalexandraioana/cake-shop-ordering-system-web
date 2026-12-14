import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { ApiError, login, type ApiErrorKind, type User } from '../api'
import CakeArt from '../components/CakeArt'
import ShopLogo from '../components/ShopLogo'
import { LanguageToggle, useT } from '../i18n'
import { SIGNUP_PATH, startPath } from '../routes'
import './Login.css'

// Screen DS-cake-login, built from its approved mock (docs/design/mocks/DS-cake-login.html).
export default function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const { t } = useT()
  // Passed on to sign-up, so a new customer also lands where they were going (D-035).
  const { state } = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // The error kind, not its text: the message follows the language toggle.
  const [error, setError] = useState<ApiErrorKind | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      onLogin(await login(email, password))
    } catch (e) {
      setError(e instanceof ApiError ? e.kind : 'server')
      setSubmitting(false)
    }
  }

  return (
    <div className="login">
      <div className="photo ph ambient" aria-hidden="true">
        <div className="img" />
      </div>

      <main className="side">
        <div className="side-top">
          <ShopLogo to={startPath('guest')} />
          <LanguageToggle />
        </div>

        <div className="content">
          <div className="title">
            <CakeArt />
            <span className="script write" aria-hidden="true">
              {t('login.welcome')}
            </span>
            <h1 className="caps rise">{t('login.title')}</h1>
            <div className="diamond grow" aria-hidden="true">
              ◆
            </div>
          </div>
          <p className="lead italic rise">{t('login.lead')}</p>
          <form className="rise" onSubmit={handleSubmit}>
            {error && (
              <div className="alert" role="alert">
                <span>
                  <strong>{t('login.error_title')}</strong>
                  {t(`error.${error}`)}
                </span>
              </div>
            )}
            <div className="field">
              <label htmlFor="email">{t('login.email')}</label>
              <input
                id="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="password">{t('login.password')}</label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button className="btn btn-primary" type="submit" disabled={submitting}>
              {submitting ? t('login.submitting') : t('login.submit')}
            </button>
          </form>
          <p className="switch italic rise">
            {t('login.no_account')}{' '}
            <Link className="arrow-link" to={SIGNUP_PATH} state={state}>
              {t('login.signup_link')}
            </Link>
          </p>
        </div>

        <p className="foot label">{t('app.title')}</p>
      </main>
    </div>
  )
}
