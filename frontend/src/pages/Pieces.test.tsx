import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoardOrder } from '../api'
import { LanguageToggle } from '../i18n'
import { ro } from '../i18n/ro'
import { cakeProduct, catalogBody, json, mockFetch, renderAt, sampleDays } from '../test/helpers'
import Catalog from './Catalog'
import Checkout from './Checkout'
import MyOrders from './MyOrders'
import Product from './Product'
import Production from './Production'
import Products from './Products'

vi.mock('../photos', () => ({
  savePhoto: vi.fn(async () => {}),
  deletePhoto: vi.fn(async () => {}),
  clearPhotos: vi.fn(async () => {}),
  readPhoto: vi.fn(async () => undefined),
}))

// Single pieces (plan 20b, DS-cake-piece): priced each by the server, 1 to 300 a line, notes only.
const piece = {
  id: 21, category: 'bucata' as const, unit: 'piece' as const, name: 'Cannoli cu fistic', description: 'Coji de cannoli, umplutură de fistic. 40 g bucata.',
  price_per_100g: null, price_per_piece: '6.90', box_weight_g: null, photo_url: null,
}
const priced = (n: number) => ({ price_per_100g: null, price_per_piece: '6.90', extras: '0.00', estimate: (6.9 * n).toFixed(2) })
// A summary line, whose product name is in its own lang="ro" element.
const line = (text: string) => (_: string, el: Element | null) => el?.tagName === 'DT' && el.textContent === text
const basket = () => JSON.parse(localStorage.getItem('cake.basket.v1') ?? '[]')
const calls = (fetchMock: ReturnType<typeof mockFetch>, start: string) => fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith(start))

describe('A single piece (DS-cake-piece)', () => {
  beforeEach(() => localStorage.clear())

  function renderPiece() {
    const fetchMock = mockFetch({
      'GET /api/catalog': () => json(200, catalogBody([cakeProduct, piece])),
      ...Object.fromEntries([1, 2, 6, 7, 300].map((n) => [`GET /api/catalog/21/estimate?pieces=${n}`, () => json(200, priced(n))])),
    })
    renderAt('/catalog/21', <Routes><Route path="/catalog/:id" element={<Product />} /></Routes>)
    return fetchMock
  }

  it('shows the price per piece and the exact total the server computed, for a number typed or stepped', async () => {
    const fetchMock = renderPiece()
    const user = userEvent.setup()

    expect(await screen.findByRole('heading', { level: 1, name: 'Cannoli cu fistic' })).toBeInTheDocument()
    expect(screen.getByText(ro['category.bucata'])).toBeInTheDocument()
    expect(screen.getByText('6,90 lei / bucată')).toBeInTheDocument()
    for (const absent of ['product.message', 'product.figurines', 'product.photo_pick']) expect(screen.queryByLabelText(new RegExp(ro[absent as keyof typeof ro]))).not.toBeInTheDocument()
    expect(await screen.findByText(line('Cannoli cu fistic, 1 bucată'))).toBeInTheDocument()
    expect(await screen.findAllByText('6,90 lei')).toHaveLength(2)
    expect(screen.queryByText(/≈/)).not.toBeInTheDocument()
    expect(screen.getByText(ro['product.total_piece'], { selector: 'dt.total' })).toBeInTheDocument()
    expect(screen.queryByText(ro['product.note_box'])).not.toBeInTheDocument()

    const count = screen.getByRole('textbox', { name: ro['product.pieces'] })
    await user.clear(count)
    await user.type(count, '6')
    expect(await screen.findByText(line('Cannoli cu fistic, 6 bucăți'))).toBeInTheDocument()
    expect(await screen.findAllByText('41,40 lei')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: ro['product.more_pieces'] }))
    expect(await screen.findByText('48,30 lei', { selector: 'dd.total' })).toBeInTheDocument()
    expect(calls(fetchMock, '/api/catalog/21/estimate')).toContain('/api/catalog/21/estimate?pieces=7')

    await user.click(screen.getByRole('button', { name: ro['product.add'] }))
    await waitFor(() => expect(basket()).toEqual([expect.objectContaining({ product_id: 21, pieces: 7, notes: '' })]))
  })

  it('names the field by its visible label, says each step, and marks the product name as Romanian (review of #40)', async () => {
    renderPiece()
    const user = userEvent.setup()
    const count = await screen.findByLabelText(ro['product.pieces'])
    expect(count).toHaveRole('textbox')
    expect(screen.queryByRole('group', { name: ro['product.pieces'] })).not.toBeInTheDocument()
    expect(await screen.findByText('Cannoli cu fistic', { selector: 'dt span[lang="ro"]' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: ro['product.more_pieces'] }))
    expect(count).toHaveValue('2')
    expect(screen.getByText('2 bucăți', { selector: '[aria-live="polite"]' })).toBeInTheDocument()
  })

  it('steps from a number that is not possible as the mock does: + from 500 is 300, − from 0 is 1', async () => {
    renderPiece()
    const user = userEvent.setup()
    const count = await screen.findByRole('textbox', { name: ro['product.pieces'] })
    await user.clear(count)
    await user.type(count, '500')
    await user.click(screen.getByRole('button', { name: ro['product.more_pieces'] }))
    expect(count).toHaveValue('300')
    await user.clear(count)
    await user.type(count, '0')
    await user.click(screen.getByRole('button', { name: ro['product.fewer'] }))
    expect(count).toHaveValue('1')
  })

  it('says when the number is not possible, asks nothing and adds nothing', async () => {
    const fetchMock = renderPiece()
    const user = userEvent.setup()
    const count = await screen.findByRole('textbox', { name: ro['product.pieces'] })
    await screen.findByText(line('Cannoli cu fistic, 1 bucată'))

    for (const wrong of ['0', '301', '2a']) {
      await user.clear(count)
      await user.type(count, wrong)
      expect(await screen.findByText(ro['product.pieces_error'])).toBeInTheDocument()
      expect(count).toHaveAttribute('aria-invalid', 'true')
    }
    expect(calls(fetchMock, '/api/catalog/21/estimate').every((url) => /pieces=(1|30)$/.test(url))).toBe(true)
    await user.click(screen.getByRole('button', { name: ro['product.add'] }))
    expect(basket()).toEqual([])

    await user.clear(count)
    await user.type(count, '300')
    expect(await screen.findByText('2.070,00 lei', { selector: 'dd.total' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: ro['product.more_pieces'] })).toBeDisabled()
  })
})

describe('Single pieces elsewhere', () => {
  beforeEach(() => localStorage.clear())

  it('the catalog shows them last, with their price per piece', async () => {
    mockFetch({ 'GET /api/catalog': () => json(200, catalogBody([cakeProduct, piece])) })
    renderAt('/catalog', <><LanguageToggle /><Catalog /></>)
    expect(await screen.findByRole('heading', { level: 2, name: 'Cannoli cu fistic' })).toBeInTheDocument()
    expect(screen.getByText('6,90 lei / bucată')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: ro['catalog.categories'] })).getAllByRole('button').map((b) => b.textContent)).toEqual([ro['catalog.all'], 'Torturi', 'La bucată'])
  })

  it('the checkout changes the number of pieces and sends them, priced by the server', async () => {
    localStorage.setItem('cake.basket.v1', JSON.stringify([{ key: 'p-1', product_id: 21, pieces: 6, notes: '' }]))
    const sent: unknown[] = []
    const fetchMock = mockFetch({
      'GET /api/catalog': () => json(200, catalogBody([cakeProduct, piece])),
      'POST /api/orders/preview': () => {
        const body = JSON.parse(String(fetchMock.mock.lastCall![1]!.body)) as { fulfilment: 'delivery'; items: { pieces: number }[] }
        sent.push(body.items)
        return json(200, { items: body.items.map((i) => priced(i.pieces)), estimate: priced(body.items[0].pieces).estimate, days: sampleDays() })
      },
    })
    renderAt('/comanda', <Routes><Route path="/comanda" element={<Checkout />} /></Routes>)
    const user = userEvent.setup()

    expect(await screen.findByRole('heading', { level: 3, name: 'Cannoli cu fistic' })).toBeInTheDocument()
    expect(screen.getByText('6,90 lei / bucată')).toBeInTheDocument()
    expect(await screen.findByText(line('Cannoli cu fistic, 6 bucăți'))).toBeInTheDocument()
    expect(await screen.findByText('41,40 lei', { selector: 'dd:not(.total)' })).toBeInTheDocument()

    const count = screen.getByRole('textbox', { name: 'Câte bucăți: Cannoli cu fistic' })
    await user.clear(count)
    await user.type(count, '20')
    await user.tab()
    expect(await screen.findByText(line('Cannoli cu fistic, 20 de bucăți'))).toBeInTheDocument()
    expect(basket()[0].pieces).toBe(20)
    await waitFor(() => expect(sent.at(-1)).toEqual([{ product_id: 21, pieces: 20, notes: null }]))
    expect(screen.getByText('Cannoli cu fistic', { selector: 'dt span[lang="ro"]' })).toBeInTheDocument()
  })

  it('the checkout takes a typed number at once, so Enter sends it; a step keeps the focus; a number not possible is brought into 1 to 300 (review of #40)', async () => {
    localStorage.setItem('cake.basket.v1', JSON.stringify([{ key: 'p-1', product_id: 21, pieces: 6, notes: '' }]))
    const sent: { pieces: number }[][] = []
    const fetchMock = mockFetch({
      'GET /api/catalog': () => json(200, catalogBody([cakeProduct, piece])),
      'POST /api/orders/preview': () => {
        const body = JSON.parse(String(fetchMock.mock.lastCall![1]!.body)) as { items: { pieces: number }[] }
        sent.push(body.items)
        return json(200, { items: body.items.map((i) => priced(i.pieces)), estimate: priced(body.items[0].pieces).estimate, days: sampleDays() })
      },
    })
    renderAt('/comanda', <Routes><Route path="/comanda" element={<Checkout />} /></Routes>)
    const user = userEvent.setup()
    const count = await screen.findByRole('textbox', { name: 'Câte bucăți: Cannoli cu fistic' })

    await user.clear(count)
    await user.type(count, '60')
    await waitFor(() => expect(basket()[0].pieces).toBe(60))
    await waitFor(() => expect(sent.at(-1)).toEqual([{ product_id: 21, pieces: 60, notes: null }]))
    expect(count).toHaveFocus()

    const more = screen.getByRole('button', { name: ro['product.more_pieces'] })
    await user.click(more)
    expect(more).toHaveFocus()
    expect(count).toHaveValue('61')
    await user.keyboard(' ')
    expect(more).toHaveFocus()
    expect(count).toHaveValue('62')

    await user.clear(count)
    await user.type(count, '400')
    await user.tab()
    expect(count).toHaveValue('300')
    expect(basket()[0].pieces).toBe(300)
    await user.clear(count)
    await user.type(count, '0')
    await user.tab()
    expect(count).toHaveValue('1')
    expect(basket()[0].pieces).toBe(1)
  })

  it('the owner adds a piece with a price per piece and no box weight', async () => {
    const fetchMock = mockFetch({ 'GET /api/menu': () => json(200, { products: [{ ...piece, active: true }] }), 'POST /api/menu': () => json(201, { ...piece, id: 22, name: 'Mini pavlova', price_per_piece: '18.00', active: true }) })
    renderAt('/produse', <Products />)
    expect(await screen.findByText('6,90 lei / bucată')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'La bucată 1 produs' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: ro['products.add'] }))
    await userEvent.selectOptions(screen.getByRole('combobox', { name: ro['products.category'] }), 'bucata')
    expect(screen.queryByLabelText(new RegExp(ro['products.box_weight']))).not.toBeInTheDocument()
    expect(screen.getByText(ro['products.price_unit_piece'])).toBeInTheDocument()
    expect(screen.getByText(ro['products.description_hint_piece'])).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(new RegExp(`^${ro['products.name']}`)), 'Mini pavlova')
    await userEvent.type(screen.getByLabelText(new RegExp(`^${ro['products.price']}`)), '18')
    await userEvent.click(screen.getByRole('button', { name: ro['products.save'] }))

    expect(await screen.findByRole('status')).toHaveTextContent(ro['products.saved'])
    const post = fetchMock.mock.calls.find(([url, init]) => url === '/api/menu' && init?.method === 'POST')!
    expect(JSON.parse(String(post[1]!.body))).toEqual({ category: 'bucata', name: 'Mini pavlova', description: null, price_per_piece: '18', box_weight_g: null, active: true })
  })

  it('"Comenzile mele" says how many pieces', async () => {
    const line = { name: 'Cannoli cu fistic', weight_g: null, boxes: null, pieces: 6, message: null, figurines: false, notes: null, photo: false, estimate: '41.40' }
    mockFetch({ 'GET /api/orders': () => json(200, { orders: [{ id: 128, status: 'confirmed', fulfilment: 'pickup', fulfilment_date: '2026-12-24', from: '10:00', to: '18:00', pickup_until: '18:00', address: null, phone: '0722 000 000', recipient_name: null, estimate: '41.40', finished: false, can_change: true, change_until: '2026-12-22', items: [line] }] }) })
    renderAt('/comenzile-mele', <MyOrders />)
    expect((await screen.findByText('Cannoli cu fistic')).parentElement).toHaveTextContent('Cannoli cu fistic, 6 bucăți')
  })

  it('"Comenzile mele" shows an order of pieces only at its exact total, and keeps a mixed one an estimate (Q-028)', async () => {
    const piecesLine = { name: 'Cannoli cu fistic', weight_g: null, boxes: null, pieces: 6, message: null, figurines: false, notes: null, photo: false, estimate: '41.40' }
    const cakeLine = { name: 'Tort de test', weight_g: 2000, boxes: null, pieces: null, message: null, figurines: false, notes: null, photo: false, estimate: '250.00' }
    const order = { status: 'confirmed', fulfilment: 'pickup', fulfilment_date: '2026-12-24', from: '10:00', to: '18:00', pickup_until: '18:00', address: null, phone: '0722 000 000', recipient_name: null, finished: false, can_change: false, change_until: '2026-12-22' }
    mockFetch({ 'GET /api/orders': () => json(200, { orders: [{ ...order, id: 127, estimate: '41.40', items: [piecesLine] }, { ...order, id: 128, estimate: '291.40', items: [cakeLine, piecesLine] }] }) })
    renderAt('/comenzile-mele', <MyOrders />)
    const only = (await screen.findByText('41,40 lei', { selector: 'dd.total' })).closest('dl')!
    expect(within(only).getByText(ro['product.total_piece'])).toBeInTheDocument()
    expect(screen.getByText('≈ 291,40 lei', { selector: 'dd.total' })).toBeInTheDocument()
    expect(screen.getAllByText(/≈/)).toHaveLength(1)
  })

  it('the board shows the limit for pieces and what to make', async () => {
    const item = { id: 31, category: 'bucata' as const, name: 'Cannoli cu fistic', weight_g: null, boxes: null, pieces: 6, message: null, figurines: false, notes: null, photo_url: null, version: 'v-31', done: { product: false, message: false, figurines: false } }
    const order: BoardOrder = { id: 42, fulfilment: 'pickup', from: '10:00', to: '18:00', zone: null, items: [item] }
    const capacity = [{ category: 'cake', used: 0, capacity: 20 }, { category: 'prajituri', used: 0, capacity: 50 }, { category: 'saratele', used: 0, capacity: 50 }, { category: 'bucata', used: 126, capacity: 300 }]
    mockFetch({ 'GET /api/production': () => json(200, { days: [{ date: '2026-12-22', fulfilment_date: '2026-12-23', capacity, orders: [order] }, { date: '2026-12-23', fulfilment_date: '2026-12-24', capacity, orders: [] }] }) })
    renderAt('/productie', <Production owner={false} />)
    const today = within(await screen.findByRole('tabpanel', { name: /^Azi/ }))
    expect(within(today.getByRole('list', { name: ro['production.capacity'] })).getAllByRole('listitem').map((li) => li.querySelector('.row > span')!.textContent)).toEqual(['Torturi', 'Platouri și cutii', 'Sărățele', 'La bucată'])
    expect(today.getByText('126 / 300')).toBeInTheDocument()
    expect(today.getByRole('heading', { level: 3, name: 'Cannoli cu fistic · 6 bucăți' })).toBeInTheDocument()
    expect(today.getByRole('checkbox', { name: /Cannoli cu fistic, 6 bucăți/ })).toBeInTheDocument()
  })
})
