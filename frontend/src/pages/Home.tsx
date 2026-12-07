import { useState } from 'react'
import { ApiError, logout, type ApiErrorKind, type User } from '../api'
import { LanguageToggle, useT } from '../i18n'

// Placeholder screen DS-cake-home: shows who is logged in. No mock yet, so base styles only (DESIGN.md).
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
    <main className="home">
      <LanguageToggle />
      <h1 className="caps">{t('home.hello', { name: user.name })}</h1>
      <p className="italic">{t('home.role', { role: t(`role.${user.role}`) })}</p>
      {error && (
        <p className="alert" role="alert">
          {t(`error.${error}`)}
        </p>
      )}
      <button className="btn btn-outline" type="button" onClick={handleLogout}>
        {t('home.logout')}
      </button>
    </main>
  )
}
