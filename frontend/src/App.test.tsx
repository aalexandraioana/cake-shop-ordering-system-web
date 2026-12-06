import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from './App'
import { ro } from './i18n/ro'
import { json, mockFetch, owner, renderWithLang } from './test/helpers'

const hello = ro['home.hello'].replace('{name}', 'Ana')

describe('App', () => {
  it('shows the login form for a guest', async () => {
    mockFetch({ 'GET /api/me': () => json(401) })
    renderWithLang(<App />)

    expect(await screen.findByRole('heading', { name: ro['login.title'] })).toBeInTheDocument()
  })

  it('shows Home with the name and translated role when already logged in', async () => {
    mockFetch({ 'GET /api/me': () => json(200, owner) })
    renderWithLang(<App />)

    expect(await screen.findByRole('heading', { name: hello })).toBeInTheDocument()
    expect(screen.getByText(ro['home.role'].replace('{role}', ro['role.owner']))).toBeInTheDocument()
  })

  it('shows Home after a successful login', async () => {
    mockFetch({ 'GET /api/me': () => json(401), 'POST /api/login': () => json(200, owner) })
    renderWithLang(<App />)
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText(ro['login.email']), 'owner@cake.test')
    await user.type(screen.getByLabelText(ro['login.password']), 'secret')
    await user.click(screen.getByRole('button', { name: ro['login.submit'] }))

    expect(await screen.findByRole('heading', { name: hello })).toBeInTheDocument()
  })

  it('logs out and returns to the login form', async () => {
    const fetchMock = mockFetch({
      'GET /api/me': () => json(200, owner),
      'POST /api/logout': () => new Response(null, { status: 204 }),
    })
    renderWithLang(<App />)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: ro['home.logout'] }))

    expect(await screen.findByRole('heading', { name: ro['login.title'] })).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url, init]) => url === '/api/logout' && init?.method === 'POST')).toBe(true)
  })
})
