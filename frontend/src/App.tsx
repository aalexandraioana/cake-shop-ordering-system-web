import { useEffect, useState } from 'react'
import { ApiError, me, type ApiErrorKind, type User } from './api'
import { useT } from './i18n'
import Home from './pages/Home'
import Login from './pages/Login'

type Session = { status: 'loading' } | { status: 'guest' } | { status: 'user'; user: User }

export default function App() {
  const { t } = useT()
  const [session, setSession] = useState<Session>({ status: 'loading' })
  const [error, setError] = useState<ApiErrorKind | null>(null)

  useEffect(() => {
    me()
      .then((user) => setSession(user ? { status: 'user', user } : { status: 'guest' }))
      .catch((e: unknown) => {
        setError(e instanceof ApiError ? e.kind : 'server')
        setSession({ status: 'guest' })
      })
  }, [])

  if (session.status === 'loading') return (
      <p className="app-status" role="status">
        {t('app.loading')}
      </p>
    )

  if (session.status === 'user') {
    return <Home user={session.user} onLogout={() => setSession({ status: 'guest' })} />
  }

  return (
    <>
      {error && (
        <p className="alert app-alert" role="alert">
          {t(`error.${error}`)}
        </p>
      )}
      <Login
        onLogin={(user) => {
          setError(null)
          setSession({ status: 'user', user })
        }}
      />
    </>
  )
}
