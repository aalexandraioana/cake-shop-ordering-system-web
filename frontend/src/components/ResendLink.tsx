import { useState } from 'react'
import { ApiError, resendEmailLink } from '../api'
import { useT } from '../i18n'
import type { MessageKey } from '../i18n/ro'

/** Over a minute to wait means the 5 of the day are used up (C-002: 1 a minute, 5 a day). */
const MINUTE = 60

/**
 * "Trimite din nou": a new confirmation link (D-021, plan 10b), with what happened said under it. `button` is the
 * main outline button of the sign-up page, `link` the arrow link of the checkout's box.
 */
export default function ResendLink({ look = 'button' }: { look?: 'button' | 'link' }) {
  const { t } = useT()
  const [state, setState] = useState<'idle' | 'sending' | MessageKey>('idle')
  const limit = state === 'verify.limit'

  async function send() {
    setState('sending')
    try {
      await resendEmailLink()
      setState('verify.resent')
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) setState((e.retryAfter ?? 0) > MINUTE ? 'verify.limit' : 'verify.wait')
      else setState(e instanceof ApiError && e.kind === 'network' ? 'error.network' : 'error.server')
    }
  }

  const said = state === 'idle' || state === 'sending' ? '' : t(state)
  const failed = limit || state === 'error.network' || state === 'error.server'
  return (
    <>
      <button
        className={look === 'button' ? 'btn btn-outline' : 'arrow-link'}
        type="button"
        disabled={state === 'sending' || limit}
        aria-describedby={said ? 'resend-status' : undefined}
        onClick={send}
      >
        {t(state === 'sending' ? 'verify.resending' : 'verify.resend')}
      </button>
      <p className={failed ? 'resend-status err' : 'resend-status'} id="resend-status" role="status">
        {said}
      </p>
    </>
  )
}
