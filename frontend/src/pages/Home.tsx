import { useState } from 'react'
import { ApiError, logout, type ApiErrorKind, type User } from '../api'
import { LanguageToggle, useT } from '../i18n'

// Placeholder screen DS-cake-home: shows who is logged in (Q-013 for the real design).
export default function Home({ user, onLogout }: { user: User; onLogout: () => void }) {
  const { t } = useT()
  const [error, setError] = useState<ApiErrorKind | null>(null)

  async function handleLogout() {
    setError(null)
    try {
      await logout()
      onLogout()
    } catch (e) {
      setError(e instanceof ApiError ? e.kind : 'server')
    }
  }

  return (
    <main>
      <LanguageToggle />
      <h1>{t('home.hello', { name: user.name })}</h1>
      <p>{t('home.role', { role: t(`role.${user.role}`) })}</p>
      {error && <p role="alert">{t(`error.${error}`)}</p>}
      <button type="button" onClick={handleLogout}>
        {t('home.logout')}
      </button>
    </main>
  )
}
