import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { en } from '../i18n/en'
import { ro } from '../i18n/ro'
import { json, mockFetch, owner, renderAt } from '../test/helpers'
import Login from './Login'

async function submit(email = 'owner@cake.test', password = 'secret') {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText(ro['login.email']), email)
  await user.type(screen.getByLabelText(ro['login.password']), password)
  await user.click(screen.getByRole('button', { name: ro['login.submit'] }))
  return user
}

describe('Login', () => {
  it('labels the email and password inputs', () => {
    renderAt('/autentificare', <Login onLogin={vi.fn()} />)

    expect(screen.getByLabelText(ro['login.email'])).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText(ro['login.password'])).toHaveAttribute('type', 'password')
  })

  it('shows its own translated message for wrong credentials (422) and stays usable', async () => {
    mockFetch({ 'POST /api/login': () => json(422, { message: 'These credentials do not match our records.' }) })
    renderAt('/autentificare', <Login onLogin={vi.fn()} />)

    await submit()

    expect(await screen.findByRole('alert')).toHaveTextContent(ro['error.invalid_credentials'])
    expect(screen.queryByText('These credentials do not match our records.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: ro['login.submit'] })).toBeEnabled()
  })

  it('shows the too-many-attempts message on 429', async () => {
    mockFetch({ 'POST /api/login': () => json(429) })
    renderAt('/autentificare', <Login onLogin={vi.fn()} />)

    await submit()

    expect(await screen.findByRole('alert')).toHaveTextContent(ro['error.too_many_attempts'])
  })

  it('disables the button while logging in', async () => {
    let finish: (r: Response) => void = () => {}
    mockFetch({ 'POST /api/login': () => new Promise<Response>((resolve) => (finish = resolve)) })
    const onLogin = vi.fn()
    renderAt('/autentificare', <Login onLogin={onLogin} />)

    await submit()

    expect(screen.getByRole('button', { name: ro['login.submitting'] })).toBeDisabled()
    await act(async () => finish(json(200, owner)))
    expect(onLogin).toHaveBeenCalledWith(owner)
  })

  it('translates a shown error when the language changes', async () => {
    mockFetch({ 'POST /api/login': () => json(422) })
    renderAt('/autentificare', <Login onLogin={vi.fn()} />)
    const user = await submit()
    await screen.findByRole('alert')

    await user.click(screen.getByRole('button', { name: 'English' }))

    expect(screen.getByRole('alert')).toHaveTextContent(en['error.invalid_credentials'])
  })

  it('has one heading; the script word and the line art are decoration, hidden from screen readers', () => {
    const { container } = renderAt('/autentificare', <Login onLogin={vi.fn()} />)

    expect(screen.getAllByRole('heading')).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: ro['login.title'] })).toBeInTheDocument()
    expect(screen.getByText(ro['login.welcome'])).toHaveAttribute('aria-hidden', 'true')
    const art = container.querySelectorAll('svg')
    expect(art.length).toBeGreaterThan(0)
    art.forEach((svg) => expect(svg).toHaveAttribute('aria-hidden', 'true'))
  })

  it('titles the error box, and the title follows the language too', async () => {
    mockFetch({ 'POST /api/login': () => json(422) })
    renderAt('/autentificare', <Login onLogin={vi.fn()} />)
    const user = await submit()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(ro['login.error_title'])
    expect(alert).toHaveTextContent(ro['error.invalid_credentials'])

    await user.click(screen.getByRole('button', { name: 'English' }))

    expect(screen.getByRole('alert')).toHaveTextContent(en['login.error_title'])
    expect(screen.getByRole('alert')).toHaveTextContent(en['error.invalid_credentials'])
  })

  it("links to the sign-up page and shows the shop's logo, linked to the catalog", () => {
    renderAt('/autentificare', <Login onLogin={vi.fn()} />)

    expect(screen.getByRole('link', { name: ro['login.signup_link'] })).toHaveAttribute('href', '/cont-nou')
    expect(screen.getByRole('link', { name: ro['nav.home'] })).toHaveAttribute('href', '/catalog')
  })
})
