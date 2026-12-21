import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { LanguageToggle } from '../i18n'
import { en } from '../i18n/en'
import { ro } from '../i18n/ro'
import { boxProduct, cakeProduct, catalogBody, json, mockFetch, renderAt, tartProduct } from '../test/helpers'
import Catalog from './Catalog'

const renderCatalog = () =>
  renderAt(
    '/catalog',
    <>
      <LanguageToggle />
      <Catalog />
    </>,
  )

const names = () => within(screen.getByRole('list', { name: ro['nav.catalog'] })).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)

describe('Catalog (DS-cake-catalog)', () => {
  it('lists the products in the order the server gives, each with its details, price and page', async () => {
    mockFetch({ 'GET /api/catalog': () => json(200, catalogBody([cakeProduct, boxProduct])) })
    renderCatalog()

    expect(screen.getByRole('heading', { level: 1, name: ro['nav.catalog'] })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 2, name: 'Tort de test' })).toBeInTheDocument()
    expect(names()).toEqual(['Tort de test', 'Eclere de test'])
    expect(screen.getByText(ro['catalog.meta_cake'])).toBeInTheDocument()
    expect(screen.getByText('Eclere · la cutie')).toBeInTheDocument()
    expect(screen.getByText('12,50 lei / 100 g')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Comandă: Tort de test' })).toHaveAttribute('href', '/catalog/7')
    expect(screen.getByRole('link', { name: 'Comandă: Eclere de test' })).toHaveAttribute('href', '/catalog/9')
  })

  it('says how far ahead to order, with the notice the owner set (D-008)', async () => {
    mockFetch({ 'GET /api/catalog': () => json(200, { ...catalogBody(), notice_days: 3, busy_notice_days: 5 }) })
    renderCatalog()

    expect(await screen.findByText(ro['catalog.lead'].replace('{notice}', '3').replace('{busy}', '5'))).toBeInTheDocument()
  })

  it('filters by category, offering only the categories that have products', async () => {
    mockFetch({ 'GET /api/catalog': () => json(200, catalogBody([cakeProduct, tartProduct, boxProduct])) })
    renderCatalog()
    const user = userEvent.setup()
    await screen.findByRole('heading', { level: 2, name: 'Tort de test' })

    const group = screen.getByRole('group', { name: ro['catalog.categories'] })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual([
      ro['catalog.all'],
      ro['category.cake'],
      ro['category.tarte'],
      ro['category.eclere'],
    ])
    expect(within(group).getByRole('button', { name: ro['catalog.all'] })).toHaveAttribute('aria-pressed', 'true')

    await user.click(within(group).getByRole('button', { name: ro['category.tarte'] }))
    expect(within(group).getByRole('button', { name: ro['category.tarte'] })).toHaveAttribute('aria-pressed', 'true')
    expect(names()).toEqual(['Tartă de test'])

    await user.click(within(group).getByRole('button', { name: ro['catalog.all'] }))
    expect(names()).toHaveLength(3)
  })

  it('has a heading for sărățele, after the others', async () => {
    mockFetch({ 'GET /api/catalog': () => json(200, catalogBody([{ ...boxProduct, id: 12, category: 'saratele', name: 'Sărățele de test' }, boxProduct])) })
    renderCatalog()
    const group = await screen.findByRole('group', { name: ro['catalog.categories'] })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual([ro['catalog.all'], 'Eclere', 'Sărățele'])
    expect(screen.getByText('Sărățele · la cutie')).toBeInTheDocument()
  })

  it('says the menu is coming when there are no products yet (Q-017)', async () => {
    mockFetch({ 'GET /api/catalog': () => json(200, catalogBody([])) })
    renderCatalog()

    expect(await screen.findByText(ro['catalog.empty'])).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: ro['catalog.categories'] })).not.toBeInTheDocument()
  })

  it('shows skeletons while loading', () => {
    mockFetch({ 'GET /api/catalog': () => new Promise<Response>(() => {}) })
    renderCatalog()

    expect(screen.getByRole('list', { name: ro['nav.catalog'] })).toHaveAttribute('aria-busy', 'true')
  })

  it('shows an error with a way to try again', async () => {
    let calls = 0
    mockFetch({ 'GET /api/catalog': () => (++calls === 1 ? json(500) : json(200, catalogBody())) })
    renderCatalog()
    const user = userEvent.setup()

    expect(await screen.findByRole('alert')).toHaveTextContent(ro['catalog.error'])
    await user.click(screen.getByRole('button', { name: ro['catalog.retry'] }))

    expect(await screen.findByRole('heading', { level: 2, name: 'Tort de test' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows prices and category names in English, product names stay Romanian (D-030)', async () => {
    mockFetch({ 'GET /api/catalog': () => json(200, catalogBody()) })
    renderCatalog()
    await screen.findByRole('heading', { level: 2, name: 'Tort de test' })

    await userEvent.setup().click(screen.getByRole('button', { name: 'English' }))

    expect(screen.getByText('12.50 lei / 100 g')).toBeInTheDocument()
    expect(screen.getByText('Eclairs · by the box')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Tort de test' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: en['catalog.how'] })).toBeInTheDocument()
  })

  it('loads each photo only as it nears the screen', async () => {
    mockFetch({ 'GET /api/catalog': () => json(200, catalogBody([{ ...cakeProduct, photo_url: '/storage/products/a.jpg' }])) })
    const { container } = renderCatalog()
    await screen.findByRole('heading', { level: 2, name: 'Tort de test' })

    expect(container.querySelector('.product img')).toHaveAttribute('loading', 'lazy')
  })

  it('marks the product names as Romanian for screen readers (D-030)', async () => {
    mockFetch({ 'GET /api/catalog': () => json(200, catalogBody()) })
    renderCatalog()

    expect(await screen.findByRole('heading', { level: 2, name: 'Tort de test' })).toHaveAttribute('lang', 'ro')
  })
})
