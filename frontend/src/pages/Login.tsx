import { useState, type FormEvent } from 'react'
import { ApiError, login, type ApiErrorKind, type User } from '../api'
import { LanguageToggle, useT } from '../i18n'

// Placeholder screen DS-cake-login: accessible, unstyled until the design exists (Q-013).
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
    <main>
      <LanguageToggle />
      <h1>{t('login.title')}</h1>
      <form onSubmit={handleSubmit}>
        <p>
          <label htmlFor="email">{t('login.email')}</label>
          <br />
          <input
            id="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </p>
        <p>
          <label htmlFor="password">{t('login.password')}</label>
          <br />
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </p>
        {error && <p role="alert">{t(`error.${error}`)}</p>}
        <button type="submit" disabled={submitting}>
          {submitting ? t('login.submitting') : t('login.submit')}
        </button>
      </form>
    </main>
  )
}
