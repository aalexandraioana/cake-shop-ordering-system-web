import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OrderDay } from '../api'
import { ro } from '../i18n/ro'
import { cakeProduct, catalogBody, json, mockFetch, renderAt, sampleDays } from '../test/helpers'
import Checkout from './Checkout'

vi.mock('../photos', () => ({
  savePhoto: vi.fn(async () => {}),
  deletePhoto: vi.fn(async () => {}),
  clearPhotos: vi.fn(async () => {}),
  readPhoto: vi.fn(async () => undefined),
}))

const KEY = 'cake.basket.v1'
const cakeLine = { key: 'cake-1', product_id: 7, weight_g: 2000, message: 'La mulți ani!', figurines: true, notes: '', photo: true }
const boxLine = { key: 'box-1', product_id: 9, boxes: 2, notes: '' }
const basket = () => JSON.parse(localStorage.getItem(KEY) ?? '[]')

type Sent = { fulfilment: 'delivery' | 'pickup'; items: { product_id: number; boxes?: number }[] }
type Answer = (body: Sent) => Response | Promise<Response>

/** The server's preview, priced like the server: 12.50 and 9.00 lei per 100 g, a box of 600 g, figurines 35 lei. */
function priced(body: Sent, days?: OrderDay[]) {
  const items = body.items.map((item) =>
    'boxes' in item && item.boxes
      ? { price_per_100g: '9.00', extras: '0.00', estimate: (54 * item.boxes).toFixed(2) }
      : { price_per_100g: '12.50', extras: '35.00', estimate: '285.00' },
  )
  const total = items.reduce((sum, i) => sum + Number(i.estimate), 0)
  return { items, estimate: total.toFixed(2), days: days ?? sampleDays(body.fulfilment) }
}

function renderCheckout(lines: unknown[], routes: { preview?: Answer; catalog?: () => Response | Promise<Response>; address?: () => Response | Promise<Response> } = {}) {
  localStorage.setItem(KEY, JSON.stringify(lines))
  const sent: Sent[] = []
  const fetchMock = mockFetch({
    'GET /api/catalog': routes.catalog ?? (() => json(200, catalogBody())),
    'POST /api/orders/preview': () => {
      const body = JSON.parse(String(fetchMock.mock.lastCall![1]!.body)) as Sent
      sent.push(body)
      return routes.preview ? routes.preview(body) : json(200, priced(body))
    },
    'POST /api/address-check': routes.address ?? (() => json(200, { in_zone: true, zone: 'Cisnădie', matched: 'Strada Cetății, Cisnădie' })),
  })
  renderAt(
    '/comanda',
    <Routes>
      <Route path="/comanda" element={<Checkout />} />
    </Routes>,
  )
  const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path).length
  return { sent, calls }
}

const summary = () => within(screen.getByRole('region', { name: ro['checkout.estimate'] }))

describe('Checkout, choosing (DS-cake-checkout)', () => {
  beforeEach(() => localStorage.clear())

  it('lists the products with their options and the estimate the server computed', async () => {
    const { sent } = renderCheckout([cakeLine, boxLine])

    expect(await screen.findByRole('heading', { level: 3, name: 'Tort de test' })).toHaveAttribute('lang', 'ro')
    expect(screen.getByText('2,0 kg · mesaj: „La mulți ani!” · figurine sau design special · cu fotografie')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Eclere de test' })).toBeInTheDocument()
    expect(screen.getByText('9,00 lei / 100 g · cutie de 600 g')).toBeInTheDocument()

    expect(await summary().findByText('≈ 393,00 lei')).toBeInTheDocument()
    expect(summary().getByText('Tort de test, 2,0 kg')).toBeInTheDocument()
    expect(summary().getByText('250,00 lei')).toBeInTheDocument()
    expect(summary().getByText(ro['product.figurines'])).toBeInTheDocument()
    expect(summary().getByText('35,00 lei')).toBeInTheDocument()
    expect(summary().getByText('Eclere de test, 2 cutii')).toBeInTheDocument()
    expect(summary().getByText('108,00 lei')).toBeInTheDocument()
    expect(summary().getByText(ro['checkout.free'])).toBeInTheDocument()
    expect(document.querySelectorAll('dl > :not(dt, dd)')).toHaveLength(0)

    expect(sent).toEqual([
      {
        fulfilment: 'delivery',
        items: [
          { product_id: 7, weight_g: 2000, figurines: true, message: 'La mulți ani!', notes: null },
          { product_id: 9, boxes: 2, notes: null },
        ],
      },
    ])
  })

  it('shows the notice from the shop settings next to the calendar (D-008)', async () => {
    renderCheckout([boxLine])
    expect(await screen.findByText(/cu cel puțin 2 zile înainte, iar pentru zilele aglomerate cu 4/)).toBeInTheDocument()
  })

  it('says the order is empty, without asking the server, and offers the catalog', async () => {
    const { calls } = renderCheckout([])

    expect(await screen.findByText(ro['checkout.empty'])).toBeInTheDocument()
    expect(screen.getByRole('link', { name: ro['checkout.empty_link'] })).toHaveAttribute('href', '/catalog')
    expect(calls('/api/orders/preview')).toBe(0)
  })

  it('becomes empty when the last product is removed', async () => {
    renderCheckout([boxLine])
    await screen.findByText('≈ 108,00 lei')

    await userEvent.setup().click(screen.getByRole('button', { name: ro['checkout.remove'] }))

    expect(await screen.findByText(ro['checkout.empty'])).toBeInTheDocument()
    expect(basket()).toEqual([])
  })

  it('changes the number of boxes in the order and asks the server again', async () => {
    const { sent } = renderCheckout([boxLine])
    const user = userEvent.setup()
    await screen.findByText('≈ 108,00 lei')

    await user.click(screen.getByRole('button', { name: ro['product.more_boxes'] }))

    expect(basket()[0].boxes).toBe(3)
    expect(screen.queryByText('≈ 108,00 lei')).not.toBeInTheDocument()
    expect(await screen.findByText('≈ 162,00 lei')).toBeInTheDocument()
    expect(sent.at(-1)!.items).toEqual([{ product_id: 9, boxes: 3, notes: null }])
    expect(screen.getByRole('button', { name: ro['product.fewer'] })).toBeEnabled()
  })

  it('links a cake to its page to change it; a box changes here', async () => {
    renderCheckout([cakeLine, boxLine])
    await screen.findByRole('heading', { level: 3, name: 'Tort de test' })

    const links = screen.getAllByRole('link', { name: ro['checkout.edit'] })
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveAttribute('href', '/catalog/7?linie=cake-1')
  })

  it('asks for the pickup days and hides the address for a pickup, and keeps it for a delivery', async () => {
    const { sent } = renderCheckout([boxLine])
    const user = userEvent.setup()
    await screen.findByText('≈ 108,00 lei')
    await user.type(screen.getByLabelText(ro['checkout.address']), 'Str. Cetății 10, Cisnădie')
    await user.tab()
    expect(await screen.findByText('Strada Cetății, Cisnădie')).toBeInTheDocument()

    await user.click(screen.getByLabelText(new RegExp(ro['checkout.pickup'])))
    expect(screen.queryByLabelText(ro['checkout.address'])).not.toBeInTheDocument()
    await waitFor(() => expect(sent.at(-1)!.fulfilment).toBe('pickup'))
    expect(summary().getByText(ro['checkout.pickup'])).toBeInTheDocument()

    await user.click(screen.getByLabelText(new RegExp(ro['checkout.delivery'])))
    expect(screen.getByLabelText(ro['checkout.address'])).toHaveValue('Str. Cetății 10, Cisnădie')
    expect(screen.getByText('Strada Cetății, Cisnădie')).toBeInTheDocument()
  })

  it('takes the picked day off when the order no longer fits it', async () => {
    let full = false
    renderCheckout([boxLine], { preview: (body) => json(200, priced(body, sampleDays(body.fulfilment, (d) => (full && d === '2026-12-23' ? 'full' : null)))) })
    const user = userEvent.setup()
    await screen.findByText('≈ 108,00 lei')
    await user.click(screen.getByRole('button', { name: /^miercuri, 23 decembrie/ }))
    expect(screen.getByText('miercuri, 23 decembrie, 12:00 – 15:00')).toBeInTheDocument()

    full = true
    await user.click(screen.getByRole('button', { name: ro['product.more_boxes'] }))

    expect(await screen.findByText(ro['calendar.pick'])).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^miercuri, 23 decembrie/ })).toHaveAttribute('aria-disabled', 'true')
  })

  describe('the address (C-005, D-040)', () => {
    const typeAddress = async () => {
      const user = userEvent.setup()
      await screen.findByText('≈ 108,00 lei')
      await user.type(screen.getByLabelText(ro['checkout.address']), 'Str. Cetății 10, Cisnădie')
      return user
    }

    it('is checked when the customer leaves the field, never while typing, and once for the same text', async () => {
      let answer: (r: Response) => void = () => {}
      const { calls } = renderCheckout([boxLine], { address: () => new Promise<Response>((r) => (answer = r)) })
      const user = await typeAddress()
      expect(calls('/api/address-check')).toBe(0)

      await user.tab()
      expect(screen.getByText(ro['checkout.address_wait'])).toBeInTheDocument()
      answer(json(200, { in_zone: true, zone: 'Cisnădie', matched: 'Strada Cetății, Cisnădie' }))

      expect(await screen.findByText('Strada Cetății, Cisnădie')).toBeInTheDocument()
      expect(screen.getByText(ro['checkout.address_ok'])).toBeInTheDocument()
      expect(screen.getByText(ro['checkout.osm'])).toBeInTheDocument()
      await user.click(screen.getByLabelText(ro['checkout.address']))
      await user.tab()
      expect(calls('/api/address-check')).toBe(1)
    })

    it.each([
      ['outside the zones', () => json(200, { in_zone: false, zone: null, matched: 'Strada Principală, Avrig' }), 'checkout.outside_title'],
      ['not found', () => json(422, { message: 'invalid', errors: { address: ['not_found'] } }), 'checkout.not_found_title'],
    ] as const)('says when it is %s, and offers pickup', async (_, answer, title) => {
      renderCheckout([boxLine], { address: answer })
      const user = await typeAddress()

      await user.tab()

      const input = screen.getByLabelText(ro['checkout.address'])
      expect(await screen.findByText(ro[title])).toBeInTheDocument()
      expect(input).toHaveAttribute('aria-invalid', 'true')
      expect(input).toHaveAccessibleDescription(new RegExp(ro[title]))
      expect(screen.getByText(/ridicarea de la cofetărie/)).toBeInTheDocument()
    })

    it.each([
      ['the lookup service does not answer (503)', () => json(503, { message: 'unavailable' })],
      ['the limit is reached (429)', () => json(429, { message: 'Too Many Attempts.' })],
    ])('offers to check again when %s', async (_, first) => {
      let calls = 0
      renderCheckout([boxLine], {
        address: () => (++calls === 1 ? first() : json(200, { in_zone: true, zone: 'Cisnădie', matched: 'Strada Cetății, Cisnădie' })),
      })
      const user = await typeAddress()

      await user.tab()
      expect(await screen.findByText(ro['checkout.down_title'])).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: ro['checkout.check_again'] }))

      expect(await screen.findByText('Strada Cetății, Cisnădie')).toBeInTheDocument()
      expect(calls).toBe(2)
    })

    it('forgets the last result as soon as the address is changed', async () => {
      renderCheckout([boxLine])
      const user = await typeAddress()
      await user.tab()
      await screen.findByText('Strada Cetății, Cisnădie')

      await user.type(screen.getByLabelText(ro['checkout.address']), 'x')

      expect(screen.queryByText('Strada Cetății, Cisnădie')).not.toBeInTheDocument()
      expect(screen.getByText(ro['checkout.address_hint'])).toBeInTheDocument()
    })
  })

  it('shows the phone and the optional recipient fields', async () => {
    renderCheckout([boxLine])
    expect(await screen.findByLabelText(ro['checkout.phone'])).toHaveAttribute('type', 'tel')
    expect(screen.getByLabelText(new RegExp(ro['checkout.recipient']))).toHaveAccessibleDescription(ro['checkout.recipient_hint'])
  })

  it('shows the loading state while the catalog is on its way', async () => {
    renderCheckout([boxLine], { catalog: () => new Promise(() => {}) })
    expect(await screen.findByRole('status')).toHaveTextContent(ro['app.loading'])
  })

  it.each([
    ['the catalog', { catalog: () => json(500) }],
    ['the preview', { preview: () => json(500) }],
  ])('says the order could not be loaded when %s fails, and tries again', async (_, routes) => {
    let failing = true
    const wrapped = Object.fromEntries(
      Object.entries(routes).map(([k, fail]) => [k, (body: Sent) => (failing ? (fail as () => Response)() : k === 'catalog' ? json(200, catalogBody()) : json(200, priced(body)))]),
    )
    renderCheckout([boxLine], wrapped)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(ro['checkout.load_error'])
    failing = false
    await userEvent.setup().click(within(alert).getByRole('button', { name: ro['catalog.retry'] }))

    expect(await screen.findByText('≈ 108,00 lei')).toBeInTheDocument()
    expect(basket()).toEqual([boxLine])
  })

  describe('a product no longer on sale (assumption 2 of plan 9b)', () => {
    it('is marked when the catalog no longer has it; nothing is asked until it is removed', async () => {
      const { calls } = renderCheckout([cakeLine, boxLine], { catalog: () => json(200, catalogBody([cakeProduct])) })
      const user = userEvent.setup()

      expect(await screen.findByRole('heading', { level: 3, name: ro['checkout.gone_title'] })).toBeInTheDocument()
      expect(screen.getByText(ro['checkout.gone_error'])).toBeInTheDocument()
      expect(screen.getAllByRole('link', { name: ro['checkout.edit'] })).toHaveLength(1)
      expect(calls('/api/orders/preview')).toBe(0)
      expect(screen.getByText('≈ — lei')).toBeInTheDocument()

      await user.click(screen.getAllByRole('button', { name: ro['checkout.remove'] })[1])

      expect(await screen.findByText('≈ 285,00 lei')).toBeInTheDocument()
      expect(screen.queryByText(ro['checkout.gone_title'])).not.toBeInTheDocument()
    })

    it('is marked when the server says it is not on sale', async () => {
      renderCheckout([cakeLine, boxLine], {
        preview: (body) =>
          body.items.length === 2
            ? json(422, { message: 'invalid', errors: { 'items.1.product_id': ['unavailable'] } })
            : json(200, priced(body)),
      })

      expect(await screen.findByRole('heading', { level: 3, name: ro['checkout.gone_title'] })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { level: 3, name: 'Eclere de test' })).not.toBeInTheDocument()
      expect(screen.queryByText(ro['checkout.load_error'])).not.toBeInTheDocument()
    })
  })
})
