import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { verifyEmail, type User } from '../api'
import CakeArt from '../components/CakeArt'
import ResendLink from '../components/ResendLink'
import ShopLogo from '../components/ShopLogo'
import { LanguageToggle, useT } from '../i18n'
import type { MessageKey } from '../i18n/ro'
import { CONFIRM_EMAIL_PATH, LOGIN_PATH, startPath } from '../routes'
import './Login.css'
import './SignUp.css'

// Plan 10b (D-021, C-002), from the mock DS-cake-signup (?state=sent, sent-again, limit, confirmed, expired):
// after sign-up, and /confirmare-email, the page the confirmation email's link opens. Same layout as the sign-up.

const CATALOG = '/catalog'

/** `live`: the heading and text are announced when they change (the link's result). */
function Frame({ script, title, live, children }: { script: MessageKey; title: MessageKey; live?: boolean; children: ReactNode }) {
  const { t } = useT()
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
        <div className="content" aria-live={live ? 'polite' : undefined}>
          <div className="title">
            <CakeArt />
            <span className="script write" aria-hidden="true">
              {t(script)}
            </span>
            <h1 className="caps rise">{t(title)}</h1>
            <div className="diamond grow" aria-hidden="true">
              ◆
            </div>
          </div>
          <div className="sent rise">{children}</div>
        </div>
        <p className="foot label">{t('app.title')}</p>
      </main>
    </div>
  )
}

/** After sign-up: where the link went, sending it again, and going on to the catalogue. */
export function EmailSent({ user, onContinue }: { user: User; onContinue: () => void }) {
  const { t } = useT()
  return (
    <Frame script="verify.sent_script" title="verify.sent_title">
      <p className="steps">{t('verify.sent_to')}</p>
      <p className="to">{user.email}</p>
      <p className="steps">{t('verify.sent_text')}</p>
      <p className="steps">{t('verify.meanwhile')}</p>
      <ResendLink />
      <Link className="arrow-link" to={CATALOG} onClick={onContinue}>
        {t('verify.to_catalog')}
      </Link>
    </Frame>
  )
}

/** /confirmare-email?id=…&hash=…&expires=…&signature=…: sends the link back and says how it went. */
export default function ConfirmEmail({ signedIn, onConfirmed }: { signedIn: boolean; onConfirmed: () => void }) {
  const { t } = useT()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  // Read once: the signed values then leave the address bar and the history (review of PR #44).
  const [link] = useState(() => ({ id: search.get('id') ?? '', hash: search.get('hash') ?? '', expires: search.get('expires') ?? '', signature: search.get('signature') ?? '' }))
  useEffect(() => {
    if (search.size > 0) navigate(CONFIRM_EMAIL_PATH, { replace: true })
  }, [search, navigate])
  const complete = Object.values(link).every((value) => value !== '')
  const [state, setState] = useState<'checking' | 'ok' | 'bad'>(complete ? 'checking' : 'bad')
  const asked = JSON.stringify(link)
  const confirmed = useRef(onConfirmed)
  useEffect(() => {
    confirmed.current = onConfirmed
  })

  useEffect(() => {
    if (!complete) return
    let live = true
    verifyEmail(JSON.parse(asked) as typeof link)
      .then(() => {
        if (!live) return
        setState('ok')
        confirmed.current()
      })
      .catch(() => live && setState('bad'))
    return () => {
      live = false
    }
  }, [asked, complete])

  if (state === 'checking')
    return (
      <Frame script="verify.sent_script" title="verify.checking" live>
        {null}
      </Frame>
    )
  if (state === 'ok')
    return (
      <Frame script="verify.ok_script" title="verify.ok_title" live>
        <p className="steps">{t('verify.ok_text')}</p>
        <Link className="btn btn-primary" to={CATALOG}>
          {t('verify.to_catalog')}
        </Link>
      </Frame>
    )
  return (
    <Frame script="verify.bad_script" title="verify.bad_title" live>
      {signedIn ? (
        <>
          <p className="steps">{t('verify.bad_text')}</p>
          <ResendLink />
        </>
      ) : (
        <>
          <p className="steps">{t('verify.bad_login')}</p>
          <Link className="arrow-link" to={LOGIN_PATH}>
            {t('signup.login_link')}
          </Link>
        </>
      )}
    </Frame>
  )
}
