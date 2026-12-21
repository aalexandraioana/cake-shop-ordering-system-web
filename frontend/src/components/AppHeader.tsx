import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { ApiError, logout, type ApiErrorKind, type User } from '../api'
import { useBasket } from '../basket'
import { LanguageToggle, useT } from '../i18n'
import { BASKET_PATH, LOGIN_PATH, navFor, startPath } from '../routes'
import ShopLogo from './ShopLogo'
import './AppHeader.css'

type Open = 'none' | 'menu' | 'account'

// Component DS-cake-shell, built from its approved mock (docs/design/mocks/DS-cake-shell.html):
// the role's links, the shop's logo, the account menu, the order being built and the language; on phones a menu panel.
export default function AppHeader({ user, onLogout }: { user: User | null; onLogout: () => void }) {
  const { t } = useT()
  const { pathname } = useLocation()
  // What is open, and on which page: following a link closes it (no effect needed).
  const [opened, setOpened] = useState<{ what: Open; on: string }>({ what: 'none', on: pathname })
  const open = opened.on === pathname ? opened.what : 'none'
  const setOpen = (what: Open) => setOpened({ what, on: pathname })
  const [error, setError] = useState<ApiErrorKind | null>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const accountButton = useRef<HTMLButtonElement>(null)
  const account = useRef<HTMLDivElement>(null)

  const viewer = user?.role ?? 'guest'
  const links = navFor(viewer)
  const courier = viewer === 'courier'
  // The owner's four links need more room: the menu button stays up to 1100 px (DS-cake-products).
  const owner = viewer === 'owner'
  // The order being built, for those who shop: guests and customers (DS-cake-shell).
  const shops = viewer === 'guest' || viewer === 'customer'
  const { count } = useBasket()

  useEffect(() => {
    if (open === 'none') return
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setOpened((o) => ({ ...o, what: 'none' }))
      ;(open === 'menu' ? menuButton : accountButton).current?.focus()
    }
    function onClick(event: MouseEvent) {
      if (open === 'account' && !account.current?.contains(event.target as Node)) setOpened((o) => ({ ...o, what: 'none' }))
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('click', onClick)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('click', onClick)
    }
  }, [open])

  async function handleLogout() {
    setError(null)
    try {
      // A session that has already expired is logged out too: what this browser keeps must go all the same (D-037).
      await logout().catch((e: unknown) => {
        if (!(e instanceof ApiError && e.kind === 'unauthenticated')) throw e
      })
      setOpen('none')
      onLogout()
    } catch (e) {
      setError(e instanceof ApiError ? e.kind : 'server')
    }
  }

  const navLinks = links.map((r) => (
    <NavLink key={r.path} to={r.path}>
      {t(r.title)}
    </NavLink>
  ))

  return (
    <header className={`app-header${courier ? ' courier' : ''}${owner ? ' owner' : ''}`}>
      <div className="wrap bar">
        {links.length > 0 && (
          <>
            <nav className="label" aria-label={t('nav.label')}>
              {navLinks}
            </nav>
            <button
              ref={menuButton}
              className="menu-btn label"
              type="button"
              aria-expanded={open === 'menu'}
              aria-controls="app-menu"
              onClick={() => setOpen(open === 'menu' ? 'none' : 'menu')}
            >
              <span aria-hidden="true">☰&nbsp;</span>
              {t('nav.menu')}
            </button>
          </>
        )}

        <ShopLogo to={startPath(viewer)} />

        <div className="right">
          {user ? (
            <div className="account label" ref={account}>
              <button
                ref={accountButton}
                type="button"
                aria-expanded={open === 'account'}
                aria-controls="account-menu"
                onClick={() => setOpen(open === 'account' ? 'none' : 'account')}
              >
                {t(courier ? 'account.short' : 'account.label')}
              </button>
              <div className="account-menu" id="account-menu" hidden={open !== 'account'}>
                <span className="who">{user.name}</span>
                <span className="role italic">{t(`role.${user.role}`)}</span>
                <button className="out label" type="button" onClick={handleLogout}>
                  {t('account.logout')}
                </button>
              </div>
            </div>
          ) : (
            <Link className="signin wide label" to={LOGIN_PATH}>
              {t('account.signin')}
            </Link>
          )}
          {shops && (
            <Link className="basket label" to={BASKET_PATH}>
              <span className="word">{t('basket.word')}</span> <span className="count">({count})</span>
            </Link>
          )}
          <LanguageToggle />
        </div>
      </div>

      {open === 'menu' && (
        <div className="wrap panel" id="app-menu">
          <ul className="label">
            {navLinks.map((link) => (
              <li key={link.key}>{link}</li>
            ))}
          </ul>
          <div className="acct">
            {user ? (
              <>
                <span className="who">{user.name}</span>
                <button className="out label" type="button" onClick={handleLogout}>
                  {t('account.logout')}
                </button>
              </>
            ) : (
              <Link className="label" to={LOGIN_PATH}>
                {t('account.signin')}
              </Link>
            )}
          </div>
        </div>
      )}

      {error && (
        <p className="alert wrap" role="alert">
          {t(`error.${error}`)}
        </p>
      )}
    </header>
  )
}
