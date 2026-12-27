import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router'
import { ApiError, me, type ApiErrorKind, type User } from './api'
import { useBasket } from './basket'
import AppHeader from './components/AppHeader'
import EditingStrip from './components/EditingStrip'
import { useT } from './i18n'
import Catalog from './pages/Catalog'
import Checkout from './pages/Checkout'
import ConfirmEmail from './pages/ConfirmEmail'
import Courier from './pages/Courier'
import Login from './pages/Login'
import MyOrders from './pages/MyOrders'
import NotFound from './pages/NotFound'
import OwnerCalendar from './pages/OwnerCalendar'
import Placeholder from './pages/Placeholder'
import Production from './pages/Production'
import Product from './pages/Product'
import Products from './pages/Products'
import SignUp from './pages/SignUp'
import { BASKET_PATH, CONFIRM_EMAIL_PATH, LOGIN_PATH, ROUTES, SIGNUP_PATH, allows, navFor, startPath, type AppRoute, type Viewer } from './routes'

// The screens built so far; every other route shows its placeholder (PATTERN-006).
const screensFor = (viewer: Viewer, user: User | null): Record<string, ReactNode> => ({
  '/catalog': <Catalog />,
  '/catalog/:id': <Product />,
  // An address still to confirm cannot send the order (D-021).
  [BASKET_PATH]: <Checkout unconfirmed={user && !user.email_verified ? user.email : undefined} />,
  '/comenzile-mele': <MyOrders />,
  '/produse': <Products />,
  '/calendar': <OwnerCalendar />,
  '/productie': <Production owner={viewer === 'owner'} />,
  '/traseu': <Courier />,
})

type Session = { status: 'loading' } | { status: 'guest' } | { status: 'user'; user: User }

// Where a guest was going when the login was asked for (D-035).
type FromState = { from?: string } | null

export default function App() {
  const { t } = useT()
  const navigate = useNavigate()
  const { clear: clearBasket, signIn } = useBasket()
  const location = useLocation()
  const [session, setSession] = useState<Session>({ status: 'loading' })
  const [error, setError] = useState<ApiErrorKind | null>(null)

  useEffect(() => {
    me()
      .then((user) => {
        if (user) signIn(user.id)
        setSession(user ? { status: 'user', user } : { status: 'guest' })
      })
      .catch((e: unknown) => {
        setError(e instanceof ApiError ? e.kind : 'server')
        setSession({ status: 'guest' })
      })
  }, [signIn])

  if (session.status === 'loading') return (
      <p className="app-status" role="status">
        {t('app.loading')}
      </p>
    )

  const user = session.status === 'user' ? session.user : null
  const viewer = user?.role ?? 'guest'
  const screens = screensFor(viewer, user)

  function handleLogin(next: User) {
    setError(null)
    signIn(next.id)
    setSession({ status: 'user', user: next })
  }

  // After login or sign-up: the page the guest was going to, if their role allows it, else their start page.
  const from = (location.state as FromState)?.from
  const afterLogin = from && allows(from.split('?')[0], viewer) ? from : startPath(viewer)

  function handleLogout() {
    // The next person at this browser must not find this customer's order (D-037).
    clearBasket()
    setSession({ status: 'guest' })
    navigate(LOGIN_PATH)
  }

  // A page for other roles: a guest is asked to log in, anyone else goes to their own start page.
  function guard(route: AppRoute, page: ReactNode) {
    if (route.roles.includes(viewer)) return page
    if (!user) return <Navigate to={LOGIN_PATH} replace state={{ from: location.pathname + location.search }} />
    return <Navigate to={startPath(viewer)} replace />
  }

  const alert = error && (
    <p className="alert app-alert" role="alert">
      {t(`error.${error}`)}
    </p>
  )

  return (
    <Routes>
      <Route
        path={LOGIN_PATH}
        element={
          user ? (
            <Navigate to={afterLogin} replace />
          ) : (
            <>
              {alert}
              <Login onLogin={handleLogin} />
            </>
          )
        }
      />
      {/* The confirmation email's link (D-021): for a guest too, as it may be opened on another device. */}
      <Route
        path={CONFIRM_EMAIL_PATH}
        element={<ConfirmEmail signedIn={user !== null} onConfirmed={() => user && setSession({ status: 'user', user: { ...user, email_verified: true } })} />}
      />
      <Route
        path={SIGNUP_PATH}
        element={
          user ? (
            <Navigate to={afterLogin} replace />
          ) : (
            <>
              {alert}
              <SignUp onSignUp={handleLogin} />
            </>
          )
        }
      />
      <Route
        element={
          <>
            <AppHeader user={user} onLogout={handleLogout} />
            {viewer === 'customer' && <EditingStrip />}
            {alert}
            <Outlet />
          </>
        }
      >
        <Route index element={<Navigate to={startPath(viewer)} replace />} />
        {ROUTES.map((route) => (
          <Route
            key={route.path}
            path={route.path}
            element={guard(route, screens[route.path] ?? <Placeholder title={route.title} hasMenu={navFor(viewer).length > 0} />)}
          />
        ))}
        <Route path="*" element={<NotFound home={startPath(viewer)} />} />
      </Route>
    </Routes>
  )
}
