import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from './App'
import { en } from './i18n/en'
import { ro } from './i18n/ro'
import { catalogBody, confectioner, courier, customer, json, mockFetch, owner, renderAt, sampleDays } from './test/helpers'

const nav = () => screen.getByRole('navigation', { name: ro['nav.label'] })
const navLinks = () => within(nav()).queryAllByRole('link').map((a) => a.textContent)

async function logIn(email: string) {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText(ro['login.email']), email)
  await user.type(screen.getByLabelText(ro['login.password']), 'secret')
  await user.click(screen.getByRole('button', { name: ro['login.submit'] }))
}

describe('App', () => {
  it('shows the login form for a guest', async () => {
    mockFetch({ 'GET /api/me': () => json(401) })
    renderAt('/comenzile-mele', <App />)

    expect(await screen.findByRole('heading', { name: ro['login.title'] })).toBeInTheDocument()
  })

  it("shows the owner's start page when already logged in, with the name and translated role in the account menu", async () => {
    mockFetch({ 'GET /api/me': () => json(200, owner) })
    renderAt('/', <App />)
    const user = userEvent.setup()

    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.production'] })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: ro['account.label'] }))
    expect(screen.getByText('Ana')).toBeInTheDocument()
    expect(screen.getByText(ro['role.owner'])).toBeInTheDocument()
  })

  it("shows the role's start page after a successful login", async () => {
    mockFetch({ 'GET /api/me': () => json(401), 'POST /api/login': () => json(200, owner) })
    renderAt('/autentificare', <App />)

    await logIn('owner@cake.test')

    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.production'] })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/productie')
  })

  it('logs out and returns to the login form', async () => {
    const fetchMock = mockFetch({
      'GET /api/me': () => json(200, owner),
      'POST /api/logout': () => new Response(null, { status: 204 }),
    })
    renderAt('/', <App />)
    const user = userEvent.setup()

    // The start page first: the redirect to it closes a menu opened before it.
    await screen.findByRole('heading', { level: 1, name: ro['nav.production'] })
    await user.click(screen.getByRole('button', { name: ro['account.label'] }))
    await user.click(screen.getByRole('button', { name: ro['account.logout'] }))

    expect(await screen.findByRole('heading', { name: ro['login.title'] })).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url, init]) => url === '/api/logout' && init?.method === 'POST')).toBe(true)
  })

  it('lets a guest browse the catalog, with a link to log in (D-035)', async () => {
    mockFetch({ 'GET /api/me': () => json(401) })
    renderAt('/', <App />)

    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.catalog'] })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/catalog')
    expect(navLinks()).toEqual([ro['nav.catalog']])
    expect(screen.getAllByRole('link', { name: ro['account.signin'] })[0]).toHaveAttribute('href', '/autentificare')
  })

  it.each([
    ['customer', customer, '/catalog', 'nav.catalog', ['nav.catalog', 'nav.orders']],
    ['confectioner', confectioner, '/productie', 'nav.production', ['nav.production']],
    ['owner', owner, '/productie', 'nav.production', ['nav.production', 'nav.products', 'nav.calendar', 'nav.reports']],
    ['courier', courier, '/traseu', 'nav.route', []],
  ] as const)('sends the %s to their start page with only their links', async (_role, who, path, title, links) => {
    mockFetch({ 'GET /api/me': () => json(200, who) })
    renderAt('/', <App />)

    expect(await screen.findByRole('heading', { level: 1, name: ro[title] })).toBeInTheDocument()
    expect(window.location.pathname).toBe(path)
    if (links.length) expect(navLinks()).toEqual(links.map((k) => ro[k]))
    else expect(screen.queryByRole('navigation', { name: ro['nav.label'] })).not.toBeInTheDocument()
  })

  it('after login, returns a guest to the page they asked for when their role allows it (D-035)', async () => {
    mockFetch({ 'GET /api/me': () => json(401), 'POST /api/login': () => json(200, owner) })
    renderAt('/calendar', <App />)

    await logIn('owner@cake.test')

    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.calendar'] })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/calendar')
  })

  it("after login, sends the user to their own start page when the page asked for is another role's", async () => {
    mockFetch({ 'GET /api/me': () => json(401), 'POST /api/login': () => json(200, customer) })
    renderAt('/calendar', <App />)

    await logIn('customer@cake.test')

    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.catalog'] })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/catalog')
  })

  it("sends a user on another role's page to their own start page (D-035)", async () => {
    mockFetch({ 'GET /api/me': () => json(200, customer) })
    renderAt('/productie', <App />)

    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.catalog'] })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/catalog')
  })

  it('shows the 404 page for an unknown path, with a link back to the start page', async () => {
    mockFetch({ 'GET /api/me': () => json(200, owner) })
    renderAt('/nu-exista', <App />)
    const user = userEvent.setup()

    expect(await screen.findByRole('heading', { level: 1, name: ro['notfound.title'] })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: ro['notfound.home'] }))
    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.production'] })).toBeInTheDocument()
  })

  it('marks the current page in the nav, keeps one h1, and the back button returns to the previous page', async () => {
    mockFetch({ 'GET /api/me': () => json(200, owner) })
    renderAt('/productie', <App />)
    const user = userEvent.setup()

    await screen.findByRole('heading', { level: 1, name: ro['nav.production'] })
    expect(within(nav()).getByRole('link', { name: ro['nav.production'] })).toHaveAttribute('aria-current', 'page')

    await user.click(within(nav()).getByRole('link', { name: ro['nav.calendar'] }))
    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.calendar'] })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(within(nav()).getByRole('link', { name: ro['nav.calendar'] })).toHaveAttribute('aria-current', 'page')

    window.history.back()
    await waitFor(() => expect(window.location.pathname).toBe('/productie'))
    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.production'] })).toBeInTheDocument()
  })

  it('switches the header to English with the language toggle', async () => {
    mockFetch({ 'GET /api/me': () => json(200, customer) })
    renderAt('/catalog', <App />)
    const user = userEvent.setup()

    await screen.findByRole('heading', { level: 1, name: ro['nav.catalog'] })
    await user.click(screen.getByRole('button', { name: 'English' }))

    expect(within(screen.getByRole('navigation', { name: en['nav.label'] })).getAllByRole('link').map((a) => a.textContent)).toEqual([
      en['nav.catalog'],
      en['nav.orders'],
    ])
    expect(screen.getByRole('button', { name: en['account.label'] })).toBeInTheDocument()
  })

  it('opens the reports for the owner from the menu (PATTERN-006)', async () => {
    mockFetch({
      'GET /api/me': () => json(200, owner),
      'GET /api/reports': () => json(200, {
        month: '2027-02', first_month: '2026-02', last_month: '2027-04', products: [], load: [],
        deliveries: { on_time: 0, late: 0, early: 0, failed: 0, unmarked: 0 },
      }),
    })
    renderAt('/productie', <App />)
    const user = userEvent.setup()

    await screen.findByRole('heading', { level: 1, name: ro['nav.production'] })
    await user.click(within(nav()).getByRole('link', { name: ro['nav.reports'] }))

    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.reports'] })).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Comenzi pe produs' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/rapoarte')
  })

  it('goes from the login page to sign-up and back', async () => {
    mockFetch({ 'GET /api/me': () => json(401) })
    renderAt('/autentificare', <App />)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('link', { name: ro['login.signup_link'] }))
    expect(await screen.findByRole('heading', { level: 1, name: ro['signup.title'] })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/cont-nou')

    await user.click(screen.getByRole('link', { name: ro['signup.login_link'] }))
    expect(await screen.findByRole('heading', { level: 1, name: ro['login.title'] })).toBeInTheDocument()
  })

  it('after sign-up, takes the new customer to the page they were going to (D-035)', async () => {
    mockFetch({ 'GET /api/me': () => json(401), 'POST /api/register': () => json(201, customer) })
    renderAt('/comenzile-mele', <App />)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('link', { name: ro['login.signup_link'] }))
    await user.type(await screen.findByLabelText(ro['signup.name']), 'Ioana')
    await user.type(screen.getByLabelText(ro['login.email']), 'customer@cake.test')
    await user.type(screen.getByLabelText(ro['login.password']), 'Tort-cu-visine9')
    await user.click(screen.getByLabelText(ro['signup.age']))
    await user.click(screen.getByRole('button', { name: ro['signup.submit'] }))

    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.orders'] })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/comenzile-mele')
  })

  it('after sign-up from the catalog, starts the new customer on the catalog', async () => {
    mockFetch({ 'GET /api/me': () => json(401), 'POST /api/register': () => json(201, customer) })
    renderAt('/cont-nou', <App />)
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText(ro['signup.name']), 'Ioana')
    await user.type(screen.getByLabelText(ro['login.email']), 'customer@cake.test')
    await user.type(screen.getByLabelText(ro['login.password']), 'Tort-cu-visine9')
    await user.click(screen.getByLabelText(ro['signup.age']))
    await user.click(screen.getByRole('button', { name: ro['signup.submit'] }))

    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.catalog'] })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/catalog')
  })

  it('sends a logged-in user away from the sign-up page to their start page', async () => {
    mockFetch({ 'GET /api/me': () => json(200, owner) })
    renderAt('/cont-nou', <App />)

    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.production'] })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/productie')
  })

  it('opens a product page from the catalog, with the catalog still marked in the menu (D-035)', async () => {
    mockFetch({
      'GET /api/me': () => json(401),
      'GET /api/catalog': () => json(200, catalogBody()),
      'GET /api/catalog/7/estimate?weight_g=2000&figurines=0': () => json(200, { price_per_100g: '12.50', extras: '0.00', estimate: '250.00' }),
    })
    renderAt('/catalog', <App />)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('link', { name: 'Comandă: Tort de test' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Tort de test' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/catalog/7')
    expect(within(nav()).getByRole('link', { name: ro['nav.catalog'] })).toHaveAttribute('aria-current', 'page')
  })

  it('asks a guest who opens the order to log in, then brings them back to it', async () => {
    mockFetch({ 'GET /api/me': () => json(401), 'GET /api/catalog': () => json(200, catalogBody()), 'POST /api/login': () => json(200, customer) })
    renderAt('/catalog', <App />)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('link', { name: `${ro['basket.word']} (0)` }))
    expect(window.location.pathname).toBe('/autentificare')
    await logIn('customer@cake.test')

    expect(await screen.findByRole('heading', { level: 1, name: ro['checkout.title'] })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/comanda')
  })

  it('opens the checkout for a customer with products in the order (PATTERN-006)', async () => {
    localStorage.setItem('cake.basket.v1', JSON.stringify([{ key: 'a', product_id: 7, weight_g: 2000 }]))
    mockFetch({
      'GET /api/me': () => json(200, customer),
      'GET /api/catalog': () => json(200, catalogBody()),
      'POST /api/orders/preview': () => json(200, { items: [{ price_per_100g: '12.50', extras: '0.00', estimate: '250.00' }], estimate: '250.00', days: sampleDays() }),
    })
    renderAt('/comanda', <App />)

    expect(await screen.findByRole('heading', { level: 1, name: ro['checkout.title'] })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: ro['checkout.send'] })).toBeInTheDocument()
  })

  it.each([
    ['the owner, with the pickups', owner, 1],
    ['the confectioner, without them', confectioner, 0],
  ] as const)('opens the production board for %s (D-025)', async (_, who, asked) => {
    const fetchMock = mockFetch({
      'GET /api/me': () => json(200, who),
      'GET /api/production': () => json(200, { days: [] }),
      'GET /api/pickups': () => json(200, { date: '2026-12-22', from: '10:00', to: '18:00', orders: [] }),
    })
    renderAt('/productie', <App />)

    await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => url === '/api/production')).toHaveLength(1))
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/pickups')).toHaveLength(asked)
  })

  it("opens the owner's products (D-035)", async () => {
    mockFetch({ 'GET /api/me': () => json(200, owner), 'GET /api/menu': () => json(200, { products: [] }) })
    renderAt('/produse', <App />)

    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.products'] })).toBeInTheDocument()
    expect(await screen.findByText(ro['products.empty'])).toBeInTheDocument()
    expect(within(nav()).getByRole('link', { name: ro['nav.products'] })).toHaveAttribute('aria-current', 'page')
  })

  it.each([
    ['confectioner', confectioner, '/productie'],
    ['customer', customer, '/catalog'],
    ['courier', courier, '/traseu'],
  ] as const)('sends the %s away from the products to their start page (D-038)', async (_role, who, path) => {
    mockFetch({ 'GET /api/me': () => json(200, who), 'GET /api/catalog': () => json(200, catalogBody()) })
    renderAt('/produse', <App />)

    await waitFor(() => expect(window.location.pathname).toBe(path))
  })

  it('sends a confectioner on a product page to their start page', async () => {
    mockFetch({ 'GET /api/me': () => json(200, confectioner) })
    renderAt('/catalog/7', <App />)

    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.production'] })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/productie')
  })

  it('empties the order being built when the customer logs out (D-037)', async () => {
    localStorage.setItem('cake.basket.v1', JSON.stringify([{ key: 'a', product_id: 7, weight_g: 2000, message: 'La mulți ani!' }]))
    mockFetch({ 'GET /api/me': () => json(200, customer), 'GET /api/catalog': () => json(200, catalogBody()), 'POST /api/logout': () => new Response(null, { status: 204 }) })
    renderAt('/catalog', <App />)
    const user = userEvent.setup()
    expect(await screen.findByRole('link', { name: `${ro['basket.word']} (1)` })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: ro['account.label'] }))
    await user.click(screen.getByRole('button', { name: ro['account.logout'] }))

    expect(await screen.findByRole('heading', { level: 1, name: ro['login.title'] })).toBeInTheDocument()
    expect(localStorage.getItem('cake.basket.v1')).toBeNull()
  })
})
