import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { ApiError, register, type ApiErrorKind, type FieldErrors, type User } from '../api'
import CakeArt from '../components/CakeArt'
import { EmailSent } from './ConfirmEmail'
import ShopLogo from '../components/ShopLogo'
import { LanguageToggle, useT } from '../i18n'
import type { MessageKey } from '../i18n/ro'
import { LOGIN_PATH, startPath } from '../routes'
import './Login.css'
import './SignUp.css'

// What went wrong, as message keys (the text follows the language toggle); the server sends codes (C-002).
interface Problems {
  general?: MessageKey
  password?: boolean
  age?: boolean
}

function problemsOf(kind: ApiErrorKind, fields: FieldErrors): Problems {
  if (kind !== 'invalid_credentials') return { general: `error.${kind}` }
  const problems: Problems = { password: 'password' in fields, age: 'age_confirmed' in fields }
  if (fields.email?.includes('taken')) problems.general = 'signup.taken'
  else if ('name' in fields || 'email' in fields) problems.general = 'signup.invalid'
  return problems
}

// Screen DS-cake-signup, built from its approved mock (docs/design/mocks/DS-cake-signup.html).
// Name, email, password and "Am cel puțin 16 ani" (D-021); the password rule is D-036.
export default function SignUp({ onSignUp }: { onSignUp: (user: User) => void }) {
  const { t } = useT()
  const { state } = useLocation()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [age, setAge] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [problems, setProblems] = useState<Problems>({})
  const [sent, setSent] = useState<User | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setProblems({})
    try {
      const user = await register({ name, email, password, age_confirmed: age })
      // D-021: an address still to confirm is said first; the customer goes on from there.
      if (user.email_verified) onSignUp(user)
      else setSent(user)
    } catch (e) {
      setProblems(e instanceof ApiError ? problemsOf(e.kind, e.fields) : { general: 'error.server' })
      setSubmitting(false)
    }
  }

  if (sent) return <EmailSent user={sent} onContinue={() => onSignUp(sent)} />

  return (
    <div className="login signup">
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
              {t('signup.welcome')}
            </span>
            <h1 className="caps rise">{t('signup.title')}</h1>
            <div className="diamond grow" aria-hidden="true">
              ◆
            </div>
          </div>
          <p className="lead italic rise">{t('signup.lead')}</p>
          <form className="rise" onSubmit={handleSubmit}>
            {problems.general && (
              <div className="alert" role="alert">
                <span>
                  <strong>{t('signup.error_title')}</strong>
                  {t(problems.general)}
                </span>
              </div>
            )}
            <div className="field">
              <label htmlFor="name">{t('signup.name')}</label>
              <input id="name" type="text" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="email">{t('login.email')}</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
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
                autoComplete="new-password"
                required
                aria-invalid={problems.password || undefined}
                aria-describedby={problems.password ? 'password-error' : 'password-hint'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {problems.password ? (
                <p className="field-error" id="password-error">
                  {t('signup.password_error')}
                </p>
              ) : (
                <p className="field-hint" id="password-hint">
                  {t('signup.password_hint')}
                </p>
              )}
            </div>
            <div className="age">
              {/* No `required`: the server decides (D-021) and the mock's own message explains it. */}
              <label className="check">
                <input
                  type="checkbox"
                  aria-invalid={problems.age || undefined}
                  aria-describedby={problems.age ? 'age-error' : undefined}
                  checked={age}
                  onChange={(e) => setAge(e.target.checked)}
                />{' '}
                {t('signup.age')}
              </label>
              {problems.age && (
                <p className="field-error" id="age-error">
                  {t('signup.age_error')}
                </p>
              )}
            </div>
            <button className="btn btn-primary" type="submit" disabled={submitting}>
              {submitting ? t('signup.submitting') : t('signup.submit')}
            </button>
          </form>
          <p className="switch italic rise">
            {t('signup.has_account')}{' '}
            <Link className="arrow-link" to={LOGIN_PATH} state={state}>
              {t('signup.login_link')}
            </Link>
          </p>
        </div>

        <p className="foot label">{t('app.title')}</p>
      </main>
    </div>
  )
}
