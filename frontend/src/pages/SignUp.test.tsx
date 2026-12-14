import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { en } from '../i18n/en'
import { ro } from '../i18n/ro'
import { customer, json, mockFetch, renderAt } from '../test/helpers'
import SignUp from './SignUp'

const GOOD_PASSWORD = 'Tort-cu-visine9'

async function fill({ age = true, password = GOOD_PASSWORD } = {}) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText(ro['signup.name']), 'Ioana')
  await user.type(screen.getByLabelText(ro['login.email']), 'ioana@example.ro')
  await user.type(screen.getByLabelText(ro['login.password']), password)
  if (age) await user.click(screen.getByLabelText(ro['signup.age']))
  await user.click(screen.getByRole('button', { name: ro['signup.submit'] }))
  return user
}

const refused = (errors: Record<string, string[]>) => () => json(422, { message: 'The given data was invalid.', errors })

describe('SignUp', () => {
  it('labels every input and describes the password with its rule (D-036)', () => {
    renderAt('/cont-nou', <SignUp onSignUp={vi.fn()} />)

    expect(screen.getByRole('heading', { level: 1, name: ro['signup.title'] })).toBeInTheDocument()
    expect(screen.getByLabelText(ro['signup.name'])).toHaveAttribute('autocomplete', 'name')
    expect(screen.getByLabelText(ro['login.email'])).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText(ro['login.password'])).toHaveAttribute('autocomplete', 'new-password')
    expect(screen.getByLabelText(ro['login.password'])).toHaveAccessibleDescription(ro['signup.password_hint'])
    expect(screen.getByLabelText(ro['signup.age'])).toHaveAttribute('type', 'checkbox')
    expect(screen.getByRole('link', { name: ro['signup.login_link'] })).toHaveAttribute('href', '/autentificare')
  })

  it('sends the form after the CSRF cookie and hands over the new customer', async () => {
    const fetchMock = mockFetch({ 'POST /api/register': () => json(201, customer) })
    const onSignUp = vi.fn()
    renderAt('/cont-nou', <SignUp onSignUp={onSignUp} />)

    await fill()

    await vi.waitFor(() => expect(onSignUp).toHaveBeenCalledWith(customer))
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/register')!
    expect(JSON.parse(String(call[1]?.body))).toEqual({
      name: 'Ioana',
      email: 'ioana@example.ro',
      password: GOOD_PASSWORD,
      age_confirmed: true,
    })
    expect(new Headers(call[1]?.headers).get('X-XSRF-TOKEN')).toBe('tok=123')
  })

  it('says so when the email already has an account', async () => {
    mockFetch({ 'POST /api/register': refused({ email: ['taken'] }) })
    renderAt('/cont-nou', <SignUp onSignUp={vi.fn()} />)

    await fill()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(ro['signup.error_title'])
    expect(alert).toHaveTextContent(ro['signup.taken'])
  })

  it('marks the age box when it was not ticked (D-021)', async () => {
    mockFetch({ 'POST /api/register': refused({ age_confirmed: ['accepted'] }) })
    renderAt('/cont-nou', <SignUp onSignUp={vi.fn()} />)

    await fill({ age: false })

    const box = screen.getByLabelText(ro['signup.age'])
    await vi.waitFor(() => expect(box).toHaveAttribute('aria-invalid', 'true'))
    expect(box).toHaveAccessibleDescription(ro['signup.age_error'])
  })

  it('shows the password rule as the error when the server refuses the password', async () => {
    mockFetch({ 'POST /api/register': refused({ password: ['symbols'] }) })
    renderAt('/cont-nou', <SignUp onSignUp={vi.fn()} />)

    await fill({ password: 'Tortcuvisine9' })

    const input = screen.getByLabelText(ro['login.password'])
    await vi.waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'))
    expect(input).toHaveAccessibleDescription(ro['signup.password_error'])
    expect(screen.queryByText(ro['signup.password_hint'])).not.toBeInTheDocument()
  })

  it('shows a general message for other refused fields, and errors follow the language', async () => {
    mockFetch({ 'POST /api/register': refused({ email: ['email'] }) })
    renderAt('/cont-nou', <SignUp onSignUp={vi.fn()} />)

    const user = await fill()
    expect(await screen.findByRole('alert')).toHaveTextContent(ro['signup.invalid'])

    await user.click(screen.getByRole('button', { name: 'English' }))
    expect(screen.getByRole('alert')).toHaveTextContent(en['signup.invalid'])
  })

  it('shows the too-many-attempts message on 429 and disables the button while sending', async () => {
    let release: (r: Response) => void = () => {}
    mockFetch({ 'POST /api/register': () => new Promise<Response>((r) => (release = r)) })
    renderAt('/cont-nou', <SignUp onSignUp={vi.fn()} />)

    await fill()
    expect(screen.getByRole('button', { name: ro['signup.submitting'] })).toBeDisabled()

    release(json(429))
    expect(await screen.findByRole('alert')).toHaveTextContent(ro['error.too_many_attempts'])
    expect(screen.getByRole('button', { name: ro['signup.submit'] })).toBeEnabled()
  })
})
