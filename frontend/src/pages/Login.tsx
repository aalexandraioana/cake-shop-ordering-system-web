import { useState, type FormEvent } from 'react'
import { ApiError, login, type ApiErrorKind, type User } from '../api'
import { LanguageToggle, useT } from '../i18n'
import './Login.css'

// Screen DS-cake-login, built from its approved mock (docs/design/mocks/DS-cake-login.html).
export default function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const { t } = useT()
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
          <span className="brand label">{t('app.title')}</span>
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
        </div>

        <p className="foot label">{t('app.title')}</p>
      </main>
    </div>
  )
}

// Gold line art: a cake on a stand that draws itself (decoration, hidden from screen readers).
function CakeArt() {
  return (
    <svg className="art draw cake-art" viewBox="0 0 80 66" aria-hidden="true">
      <g className="stand">
        <path pathLength={1} d="M8 50 Q40 56 72 50" />
        <path pathLength={1} d="M40 53 V60" />
        <path pathLength={1} d="M29 62 Q40 58 51 62" />
      </g>
      <g className="cake">
        <path pathLength={1} d="M18 31 V49" />
        <path pathLength={1} d="M62 31 V49" />
        <path pathLength={1} d="M18 31 Q40 23 62 31 Q40 37 18 31Z" />
      </g>
      <g className="drips">
        <path
          className="soft"
          pathLength={1}
          d="M18 33 q2.75 7 5.5 0 q2.75 9 5.5 0 q2.75 5 5.5 0 q2.75 8 5.5 0 q2.75 6 5.5 0 q2.75 9 5.5 0 q2.75 5 5.5 0 q2.75 7 5.5 0"
        />
      </g>
      <g className="top">
        <circle pathLength={1} cx="28" cy="28" r="1.6" />
        <circle pathLength={1} cx="52" cy="28" r="1.6" />
        <circle pathLength={1} cx="40" cy="22" r="3.2" />
        <path pathLength={1} d="M40 19 q2 -7 8 -9" />
      </g>
    </svg>
  )
}
