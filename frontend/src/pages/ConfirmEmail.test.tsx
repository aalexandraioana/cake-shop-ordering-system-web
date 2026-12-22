import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ro } from '../i18n/ro'
import { customer, json, mockFetch, renderAt } from '../test/helpers'
import ConfirmEmail from './ConfirmEmail'
import SignUp from './SignUp'

// Plan 10b (D-021, C-002): the address is confirmed with a link before the customer can order.
const fresh = { ...customer, email: 'ioana@example.ro', email_verified: false }
const tooMany = (seconds: number) => () => new Response(null, { status: 429, headers: { 'Retry-After': String(seconds) } })

async function signUp() {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText(ro['signup.name']), 'Ioana')
  await user.type(screen.getByLabelText(ro['login.email']), 'ioana@example.ro')
  await user.type(screen.getByLabelText(ro['login.password']), 'Tort-cu-visine9')
  await user.click(screen.getByLabelText(ro['signup.age']))
  await user.click(screen.getByRole('button', { name: ro['signup.submit'] }))
  return user
}

describe('after sign-up', () => {
  it('says where the link went and hands the customer over only when they go on', async () => {
    mockFetch({ 'POST /api/register': () => json(201, fresh) })
    const onSignUp = vi.fn()
    renderAt('/cont-nou', <SignUp onSignUp={onSignUp} />)

    const user = await signUp()

    expect(await screen.findByRole('heading', { level: 1, name: ro['verify.sent_title'] })).toBeInTheDocument()
    expect(screen.getByText('ioana@example.ro')).toBeInTheDocument()
    expect(screen.getByText(ro['verify.sent_text'])).toBeInTheDocument()
    expect(onSignUp).not.toHaveBeenCalled()
    await user.click(screen.getByRole('link', { name: ro['verify.to_catalog'] }))
    expect(onSignUp).toHaveBeenCalledWith(fresh)
  })

  it('sends the link again, and says when to wait or that today is used up', async () => {
    let answer: () => Response = () => new Response(null, { status: 204 })
    const fetchMock = mockFetch({ 'POST /api/register': () => json(201, fresh), 'POST /api/email/resend': () => answer() })
    renderAt('/cont-nou', <SignUp onSignUp={vi.fn()} />)
    const user = await signUp()
    const again = await screen.findByRole('button', { name: ro['verify.resend'] })

    await user.click(again)
    expect(await screen.findByText(ro['verify.resent'])).toBeInTheDocument()
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/email/resend')).toHaveLength(1)

    answer = tooMany(40)
    await user.click(again)
    expect(await screen.findByText(ro['verify.wait'])).toBeInTheDocument()
    expect(again).toBeEnabled()

    answer = tooMany(50_000)
    await user.click(again)
    expect(await screen.findByText(ro['verify.limit'])).toBeInTheDocument()
    expect(again).toBeDisabled()
  })

  it('hands over at once an account that is already confirmed', async () => {
    mockFetch({ 'POST /api/register': () => json(201, { ...customer, email_verified: true }) })
    const onSignUp = vi.fn()
    renderAt('/cont-nou', <SignUp onSignUp={onSignUp} />)

    await signUp()

    await vi.waitFor(() => expect(onSignUp).toHaveBeenCalled())
  })
})

describe('ConfirmEmail', () => {
  const link = '/confirmare-email?id=2&hash=abc123&expires=1700000000&signature=s1g'

  it("sends the link's values back and says the address is confirmed", async () => {
    const fetchMock = mockFetch({ 'POST /api/email/verify/2/abc123?expires=1700000000&signature=s1g': () => new Response(null, { status: 204 }) })
    const onConfirmed = vi.fn()
    renderAt(link, <ConfirmEmail signedIn onConfirmed={onConfirmed} />)

    expect(await screen.findByRole('heading', { level: 1, name: ro['verify.ok_title'] })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: ro['verify.to_catalog'] })).toHaveAttribute('href', '/catalog')
    expect(onConfirmed).toHaveBeenCalled()
    const call = fetchMock.mock.calls.find(([url]) => String(url).startsWith('/api/email/verify'))!
    expect(new Headers(call[1]?.headers).get('X-XSRF-TOKEN')).toBe('tok=123')
  })

  it('offers a new link for an expired one, after logging in for a guest', async () => {
    mockFetch({
      'POST /api/email/verify/2/abc123?expires=1700000000&signature=s1g': () => json(403, { message: 'invalid_link' }),
      'POST /api/email/resend': () => new Response(null, { status: 204 }),
    })
    const { unmount } = renderAt(link, <ConfirmEmail signedIn onConfirmed={vi.fn()} />)

    expect(await screen.findByRole('heading', { level: 1, name: ro['verify.bad_title'] })).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: ro['verify.resend'] }))
    expect(await screen.findByText(ro['verify.resent'])).toBeInTheDocument()
    unmount()

    renderAt(link, <ConfirmEmail signedIn={false} onConfirmed={vi.fn()} />)
    expect(await screen.findByRole('heading', { level: 1, name: ro['verify.bad_title'] })).toBeInTheDocument()
    expect(screen.getByText(ro['verify.bad_login'])).toBeInTheDocument()
    expect(screen.getByRole('link', { name: ro['signup.login_link'] })).toHaveAttribute('href', '/autentificare')
    expect(screen.queryByRole('button', { name: ro['verify.resend'] })).not.toBeInTheDocument()
  })

  // Review of PR #44: the result is announced, and the signed values leave the address bar.
  it('announces the result once and takes the signed values out of the address bar', async () => {
    mockFetch({ 'POST /api/email/verify/2/abc123?expires=1700000000&signature=s1g': () => new Response(null, { status: 204 }) })
    renderAt(link, <ConfirmEmail signedIn onConfirmed={vi.fn()} />)

    expect(screen.getAllByText(ro['verify.checking'])).toHaveLength(1)
    const heading = await screen.findByRole('heading', { level: 1, name: ro['verify.ok_title'] })
    expect(heading.closest('[aria-live="polite"]')).not.toBeNull()
    expect(screen.getByText(ro['verify.ok_text']).closest('[aria-live="polite"]')).not.toBeNull()
    expect(window.location.pathname + window.location.search).toBe('/confirmare-email')
  })

  it('treats a link with missing values as expired, without asking the server', async () => {
    const fetchMock = mockFetch({})
    renderAt('/confirmare-email?id=2', <ConfirmEmail signedIn={false} onConfirmed={vi.fn()} />)

    expect(await screen.findByRole('heading', { level: 1, name: ro['verify.bad_title'] })).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
