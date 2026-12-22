import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NewOrder, OrderDay } from '../api'
import { ro } from '../i18n/ro'
import { readPhoto } from '../photos'
import { resizePhoto } from '../resizePhoto'
import { cakeProduct, catalogBody, json, mockFetch, renderAt, sampleDays } from '../test/helpers'
import Checkout from './Checkout'

vi.mock('../photos', () => ({
  savePhoto: vi.fn(async () => {}),
  deletePhoto: vi.fn(async () => {}),
  clearPhotos: vi.fn(async () => {}),
  readPhoto: vi.fn(async () => undefined),
}))

vi.mock('../resizePhoto', () => ({ resizePhoto: vi.fn() }))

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

/** The server's answer to a placed order (C-007). */
const placedAnswer = (order: NewOrder) => ({
  id: 128,
  status: 'confirmed',
  fulfilment: order.fulfilment,
  fulfilment_date: order.fulfilment_date,
  ...(order.fulfilment === 'delivery' ? { from: '12:00', to: '15:00' } : { from: '10:00', to: '18:00' }),
  address: order.address,
  estimate: '108.00',
})

function renderCheckout(lines: unknown[], routes: { preview?: Answer; catalog?: () => Response | Promise<Response>; address?: () => Response | Promise<Response>; order?: (order: NewOrder) => Response | Promise<Response> } = {}, unconfirmed?: string) {
  localStorage.setItem(KEY, JSON.stringify(lines))
  const sent: Sent[] = []
  const orders: { order: NewOrder; photos: string[] }[] = []
  const fetchMock = mockFetch({
    'GET /api/catalog': routes.catalog ?? (() => json(200, catalogBody())),
    'POST /api/orders/preview': () => {
      const body = JSON.parse(String(fetchMock.mock.lastCall![1]!.body)) as Sent
      sent.push(body)
      return routes.preview ? routes.preview(body) : json(200, priced(body))
    },
    'POST /api/orders': () => {
      const form = fetchMock.mock.lastCall![1]!.body as FormData
      const order = JSON.parse(String(form.get('order'))) as NewOrder
      orders.push({ order, photos: [...form.keys()].filter((k) => k.startsWith('photos')) })
      return routes.order ? routes.order(order) : json(201, placedAnswer(order))
    },
    'POST /api/address-check': routes.address ?? (() => json(200, { in_zone: true, zone: 'Cisnădie', matched: 'Strada Cetății, Cisnădie' })),
    'POST /api/email/resend': () => new Response(null, { status: 204 }),
  })
  renderAt(
    '/comanda',
    <Routes>
      <Route path="/comanda" element={<Checkout unconfirmed={unconfirmed} />} />
    </Routes>,
  )
  const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path).length
  return { sent, calls, orders }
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

describe('Checkout, sending (DS-cake-checkout)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.mocked(readPhoto).mockReset().mockResolvedValue(new Blob(['photo'], { type: 'image/png' }))
    vi.mocked(resizePhoto).mockReset().mockResolvedValue(new Blob(['small'], { type: 'image/jpeg' }))
  })

  const ADDRESS = 'Str. Cetății 10, Cisnădie'
  const send = () => screen.getByRole('button', { name: ro['checkout.send'] })
  const day = (name: RegExp) => screen.getByRole('button', { name })
  const notSent = async (text: string) => {
    const title = await screen.findByText(ro['checkout.not_sent'])
    expect(title.closest('[role=alert]')).toHaveTextContent(text)
  }

  /** Everything the customer has to fill in, for a delivery on Wednesday 23 December. */
  async function fill(how: 'delivery' | 'pickup' = 'delivery') {
    const user = userEvent.setup()
    await waitFor(() => expect(send()).toBeEnabled())
    if (how === 'pickup') await user.click(screen.getByLabelText(new RegExp(ro['checkout.pickup'])))
    else {
      await user.type(screen.getByLabelText(ro['checkout.address']), ADDRESS)
      await user.tab()
      await screen.findByText(ro['checkout.address_ok'])
    }
    await user.type(screen.getByLabelText(ro['checkout.phone']), '0722 000 000')
    await waitFor(() => expect(send()).toBeEnabled())
    await user.click(day(/^miercuri, 23 decembrie/))
    return user
  }

  it('sends a delivery: the lines, each shrunk photo at the position of its cake, and the one-time id', async () => {
    const { orders } = renderCheckout([boxLine, cakeLine])
    const user = await fill()
    const id = localStorage.getItem('cake.basket.request.v1')
    await user.type(screen.getByLabelText(new RegExp(ro['checkout.recipient'])), ' Ana ')
    await user.click(send())

    await screen.findByRole('heading', { level: 1, name: ro['checkout.placed_title'] })
    expect(orders).toEqual([
      {
        order: {
          request_id: id,
          fulfilment: 'delivery',
          fulfilment_date: '2026-12-23',
          address: ADDRESS,
          phone: '0722 000 000',
          recipient_name: 'Ana',
          items: [
            { product_id: 9, boxes: 2, notes: null },
            { product_id: 7, weight_g: 2000, figurines: true, message: 'La mulți ani!', notes: null },
          ],
        },
        photos: ['photos[1]'],
      },
    ])
    expect(readPhoto).toHaveBeenCalledWith('cake-1')
    expect(resizePhoto).toHaveBeenCalledTimes(1)
  })

  it("confirms a delivery with the server's answer and empties the basket", async () => {
    // The server's date wins over the picked one: the first try was saved and its answer lost (C-007).
    renderCheckout([boxLine], { order: (order) => json(200, { ...placedAnswer(order), fulfilment_date: '2026-12-25' }) })
    const user = await fill()
    expect(basket()).toHaveLength(1)
    await user.click(send())

    const title = await screen.findByRole('heading', { level: 1, name: ro['checkout.placed_title'] })
    expect(title).toHaveFocus()
    expect(screen.getByText('128')).toBeInTheDocument()
    expect(screen.getByText('vineri, 25 decembrie, 12:00 – 15:00')).toBeInTheDocument()
    expect(screen.getByText(ADDRESS)).toBeInTheDocument()
    expect(screen.getByText('≈ 108,00 lei')).toBeInTheDocument()
    expect(screen.getByText(ro['checkout.placed_note_delivery'])).toBeInTheDocument()
    expect(screen.getByRole('link', { name: ro['checkout.placed_back'] })).toHaveAttribute('href', '/catalog')
    expect(basket()).toEqual([])
  })

  // Plan 20c (Q-028): an order of pieces only has an exact price; any other order is an estimate.
  const pieceProduct = { id: 21, category: 'bucata' as const, unit: 'piece' as const, name: 'Cannoli cu fistic', description: null, price_per_100g: null, price_per_piece: '6.90', box_weight_g: null, photo_url: null }
  const pieceLine = { key: 'piece-1', product_id: 21, pieces: 6, notes: '' }
  const withPieces = { catalog: () => json(200, catalogBody([...catalogBody().products, pieceProduct])), preview: (body: Sent) => {
    const items = body.items.map((item) => ('pieces' in item ? { price_per_100g: null, price_per_piece: '6.90', extras: '0.00', estimate: '41.40' } : { price_per_100g: '12.50', price_per_piece: null, extras: '35.00', estimate: '285.00' }))
    return json(200, { items, estimate: items.reduce((sum, i) => sum + Number(i.estimate), 0).toFixed(2), days: sampleDays(body.fulfilment) })
  } }

  it('shows an order of pieces only at its exact price: "Preț", "Total", no "≈", no sentence about the weight (Q-028)', async () => {
    renderCheckout([pieceLine], withPieces)
    expect(await screen.findByText('41,40 lei', { selector: 'dd.total' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: ro['product.estimate_piece'] })).toBeInTheDocument()
    expect(screen.getByText(ro['product.total_piece'], { selector: 'dt.total' })).toBeInTheDocument()
    expect(screen.queryByText(/≈/)).not.toBeInTheDocument()
    expect(screen.getByText(ro['checkout.note_exact'])).toBeInTheDocument()
    expect(screen.queryByText(/greutatea reală/)).not.toBeInTheDocument()
  })

  it('keeps an order with a cake and pieces an estimate', async () => {
    renderCheckout([cakeLine, pieceLine], withPieces)
    expect(await screen.findByText('≈ 326,40 lei', { selector: 'dd.total' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: ro['checkout.estimate'] })).toBeInTheDocument()
    expect(screen.getByText(ro['checkout.total'], { selector: 'dt.total' })).toBeInTheDocument()
    expect(screen.getByText(ro['checkout.note'])).toBeInTheDocument()
  })

  it('confirms an order of pieces only at its exact price, for a delivery and a pickup (Q-028)', async () => {
    renderCheckout([pieceLine], { ...withPieces, order: (order) => json(201, { ...placedAnswer(order), estimate: '41.40' }) })
    const user = await fill()
    await user.click(send())
    await screen.findByRole('heading', { level: 1, name: ro['checkout.placed_title'] })
    expect(screen.getByText('41,40 lei')).toBeInTheDocument()
    expect(screen.queryByText(/≈/)).not.toBeInTheDocument()
    expect(screen.getByText(ro['product.total_piece'])).toBeInTheDocument()
    expect(screen.getByText(ro['checkout.placed_note_delivery_exact'])).toBeInTheDocument()
  })

  it('confirms a pickup of pieces only with the short note (Q-028)', async () => {
    renderCheckout([pieceLine], { ...withPieces, order: (order) => json(201, { ...placedAnswer(order), estimate: '41.40' }) })
    const user = await fill('pickup')
    await user.click(send())
    await screen.findByRole('heading', { level: 1, name: ro['checkout.placed_title'] })
    expect(screen.getByText(ro['checkout.placed_note_pickup_exact'])).toBeInTheDocument()
    expect(screen.queryByText(/≈/)).not.toBeInTheDocument()
  })

  // Plan 10b (D-021): an address still to confirm sees the price and the days, but cannot send.
  it('keeps an unconfirmed customer from sending, says why and sends the link again', async () => {
    const { calls } = renderCheckout([cakeLine], {}, 'ioana@example.ro')
    const user = userEvent.setup()
    // The price and the days still come (C-007): the customer can choose everything.
    await user.click(await screen.findByLabelText(new RegExp(ro['checkout.pickup'])))
    await user.type(screen.getByLabelText(ro['checkout.phone']), '0722 000 000')
    await user.click(await screen.findByRole('button', { name: /^miercuri, 23 decembrie/ }))

    const box = await screen.findByText(ro['checkout.verify_title'])
    expect(box.closest('.verify')).toHaveTextContent(ro['checkout.verify_text'].replace('{email}', 'ioana@example.ro'))
    expect(send()).toBeDisabled()
    expect(send()).toHaveAccessibleDescription(new RegExp(ro['checkout.verify_title']))
    expect(await screen.findByText(/^≈ \d/, { selector: 'dd.total' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: ro['verify.resend'] }))
    expect(await screen.findByText(ro['verify.resent'])).toBeInTheDocument()
    expect(calls('/api/email/resend')).toBe(1)
    expect(calls('/api/orders')).toBe(0)
  })

  it('sends a pickup without an address and says where to come', async () => {
    const { orders } = renderCheckout([boxLine])
    const user = await fill('pickup')
    await user.click(send())

    expect(await screen.findByText(ro['checkout.shop'])).toBeInTheDocument()
    expect(screen.getByText('miercuri, 23 decembrie, 10:00 – 18:00')).toBeInTheDocument()
    expect(screen.getByText(ro['checkout.placed_note_pickup'])).toBeInTheDocument()
    expect(orders[0].order).toMatchObject({ fulfilment: 'pickup', address: null, recipient_name: null })
  })

  it('says at each field what is missing, sends nothing and goes to the first one', async () => {
    const { calls } = renderCheckout([boxLine])
    const user = userEvent.setup()
    await waitFor(() => expect(send()).toBeEnabled())
    await user.type(screen.getByLabelText(ro['checkout.phone']), '0722')
    await user.click(send())

    await notSent('Verifică adresa, telefonul și data.')
    const address = screen.getByLabelText(ro['checkout.address'])
    expect(address).toHaveFocus()
    expect(address).toHaveAccessibleDescription(new RegExp(ro['checkout.address_missing']))
    expect(address).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText(ro['checkout.phone'])).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText(ro['checkout.phone'])).toHaveAccessibleDescription(new RegExp(ro['checkout.phone_error']))
    expect(screen.getByText(ro['checkout.date_missing'])).toBeInTheDocument()
    expect(calls('/api/orders')).toBe(0)

    await user.type(address, 'S')
    await user.type(screen.getByLabelText(ro['checkout.phone']), '0')
    await user.click(day(/^miercuri, 23 decembrie/))
    expect(address).not.toHaveAttribute('aria-invalid')
    expect(screen.getByLabelText(ro['checkout.phone'])).not.toHaveAttribute('aria-invalid')
    expect(screen.queryByText(ro['checkout.date_missing'])).not.toBeInTheDocument()
  })

  it('does not send to an address already found to be outside the zones', async () => {
    const { calls } = renderCheckout([boxLine], { address: () => json(200, { in_zone: false, zone: null, matched: 'Strada Principală, Avrig' }) })
    const user = userEvent.setup()
    await waitFor(() => expect(send()).toBeEnabled())
    await user.type(screen.getByLabelText(ro['checkout.phone']), '0722000000')
    await user.click(day(/^miercuri, 23 decembrie/))
    await user.type(screen.getByLabelText(ro['checkout.address']), 'Str. Principală 12, Avrig')
    await user.click(send())

    await notSent('Verifică adresa.')
    expect(screen.getByText(ro['checkout.outside_title'])).toBeInTheDocument()
    expect(calls('/api/orders')).toBe(0)
  })

  it('waits for the address check under way before sending, and sends once', async () => {
    let answer: (r: Response) => void = () => {}
    const { calls } = renderCheckout([boxLine], { address: () => new Promise<Response>((r) => (answer = r)) })
    const user = userEvent.setup()
    await waitFor(() => expect(send()).toBeEnabled())
    await user.type(screen.getByLabelText(ro['checkout.phone']), '0722000000')
    await user.click(day(/^miercuri, 23 decembrie/))
    await user.type(screen.getByLabelText(ro['checkout.address']), ADDRESS)
    await user.dblClick(send())

    expect(screen.getByRole('button', { name: ro['checkout.sending'] })).toBeDisabled()
    expect(screen.getByText(ro['checkout.send_wait'])).toBeInTheDocument()
    expect(screen.getByLabelText(ro['checkout.phone'])).toBeDisabled()
    expect(calls('/api/orders')).toBe(0)
    answer(json(200, { in_zone: true, zone: 'Cisnădie', matched: 'Strada Cetății, Cisnădie' }))

    await screen.findByRole('heading', { level: 1, name: ro['checkout.placed_title'] })
    expect(calls('/api/address-check')).toBe(1)
    expect(calls('/api/orders')).toBe(1)
  })

  it('is not stopped by a check of an address changed since', async () => {
    let answer: (r: Response) => void = () => {}
    const { orders } = renderCheckout([boxLine], { address: () => new Promise<Response>((r) => (answer = r)) })
    const user = userEvent.setup()
    await waitFor(() => expect(send()).toBeEnabled())
    await user.type(screen.getByLabelText(ro['checkout.phone']), '0722000000')
    await user.click(day(/^miercuri, 23 decembrie/))
    const address = screen.getByLabelText(ro['checkout.address'])
    await user.type(address, 'Avrig')
    await user.tab()
    await user.clear(address)
    await user.type(address, `${ADDRESS}{Enter}`)
    answer(json(200, { in_zone: false, zone: null, matched: 'Strada Principală, Avrig' }))

    await screen.findByRole('heading', { level: 1, name: ro['checkout.placed_title'] })
    expect(orders[0].order.address).toBe(ADDRESS)
  })

  it.each([
    ['outside_zone', 'checkout.outside_title'],
    ['not_found', 'checkout.not_found_title'],
  ] as const)('shows the address refused by the server (%s) at its field', async (code, title) => {
    renderCheckout([boxLine], { order: () => json(422, { message: code, errors: { address: [code] } }) })
    const user = await fill()
    await user.click(send())

    await notSent('Verifică adresa.')
    expect(screen.getByLabelText(ro['checkout.address'])).toHaveAccessibleDescription(new RegExp(ro[title]))
    expect(screen.getByLabelText(ro['checkout.address'])).toHaveFocus()
    expect(basket()).toHaveLength(1)
  })

  it('shows the phone refused by the server at its field', async () => {
    renderCheckout([boxLine], { order: () => json(422, { message: 'phone', errors: { phone: ['phone'] } }) })
    const user = await fill()
    await user.click(send())

    await notSent('Verifică telefonul.')
    expect(screen.getByLabelText(ro['checkout.phone'])).toHaveFocus()
    expect(screen.getByLabelText(ro['checkout.phone'])).toHaveAttribute('aria-invalid', 'true')
  })

  it('offers to check the address again when it could not be checked (503): the order was not sent', async () => {
    renderCheckout([boxLine], { order: () => json(503, { message: 'unavailable' }) })
    const user = await fill()
    await user.click(send())

    await notSent('Verifică adresa.')
    expect(screen.getByText(ro['checkout.down_title'])).toBeInTheDocument()
    expect(screen.getByRole('button', { name: ro['checkout.check_again'] })).toBeEnabled()
    expect(send()).toBeEnabled()
  })

  it.each([
    ['is no longer in the browser', () => vi.mocked(readPhoto).mockResolvedValue(undefined), 0],
    ['cannot be read back', () => vi.mocked(readPhoto).mockRejectedValue(new Error('storage')), 0],
    ['is not an image', () => vi.mocked(resizePhoto).mockRejectedValue(new Error('decode')), 0],
    ['is refused by the server', () => {}, 1],
  ])('marks the cake whose photo %s', async (_, breakIt, sent) => {
    breakIt()
    const { calls } = renderCheckout([boxLine, cakeLine], { order: () => json(422, { message: 'photo', errors: { 'photos.1': ['photo_size'] } }) })
    const user = await fill()
    await user.click(send())

    await notSent(ro['checkout.check_photo'])
    const cake = screen.getByRole('heading', { level: 3, name: 'Tort de test' }).closest('li')!
    expect(cake).toHaveTextContent(ro['checkout.photo_title'])
    expect(within(cake).getByRole('link', { name: ro['checkout.edit'] })).toHaveFocus()
    expect(calls('/api/orders')).toBe(sent)
  })

  it('marks a product that went off sale meanwhile', async () => {
    renderCheckout([cakeLine, boxLine], { order: () => json(422, { message: 'unavailable', errors: { 'items.1.product_id': ['unavailable'] } }) })
    const user = await fill()
    await user.click(send())

    await notSent(ro['checkout.check_product'])
    expect(screen.getByRole('heading', { level: 3, name: ro['checkout.gone_title'] })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Tort de test' })).toBeInTheDocument()
  })

  it.each(['full', 'window_full'])('offers the nearest free days when the day has just filled up (%s), and sends for the one picked', async (reason) => {
    let filled = false
    const { orders, calls } = renderCheckout([boxLine], {
      preview: (body) => json(200, priced(body, sampleDays(body.fulfilment, (d) => (filled && d === '2026-12-23' ? 'full' : null)))),
      order: (order) => {
        if (filled) return json(201, placedAnswer(order))
        filled = true
        const alternatives = ['2026-12-25', '2026-12-29', '2026-12-30', '2027-01-02']
        return json(422, { message: 'not_feasible', errors: { fulfilment_date: [reason] }, categories: ['eclere'], alternatives })
      },
    })
    const user = await fill()
    const previews = calls('/api/orders/preview')
    await user.click(send())

    const alert = (await screen.findByText(ro['checkout.filled_title'])).closest<HTMLElement>('[role=alert]')!
    // window_full: the 10 places or the route (plan 15), so said for this address (PR #45 review).
    expect(alert).toHaveTextContent(reason === 'full' ? 'Miercuri, 23 decembrie nu mai are loc.' : 'Pe miercuri, 23 decembrie nu mai putem livra la această adresă.')
    expect(alert).toHaveFocus()
    expect(within(alert).getAllByRole('button').map((b) => b.textContent)).toEqual(['vineri, 25 decembrie', 'marți, 29 decembrie', 'miercuri, 30 decembrie'])
    await user.click(within(alert).getByRole('button', { name: 'marți, 29 decembrie' }))
    expect(screen.queryByText(ro['checkout.filled_title'])).not.toBeInTheDocument()
    await waitFor(() => expect(day(/^miercuri, 23 decembrie/)).toHaveAccessibleName(/complet/))
    expect(calls('/api/orders/preview')).toBe(previews + 1)
    await user.click(send())

    await screen.findByText('marți, 29 decembrie, 12:00 – 15:00')
    expect(orders.map((o) => o.order.fulfilment_date)).toEqual(['2026-12-23', '2026-12-29'])
  })

  it('asks for another day when the chosen one is refused for another reason', async () => {
    renderCheckout([boxLine], {
      order: () => json(422, { message: 'not_feasible', errors: { fulfilment_date: ['closed'] }, categories: [], alternatives: [] }),
    })
    const user = await fill()
    await user.click(send())

    expect(await screen.findByText(ro['checkout.day_gone_title'])).toBeInTheDocument()
    expect(screen.getByText(ro['checkout.day_gone_text'])).toBeInTheDocument()
    expect(screen.queryByText(ro['checkout.filled_title'])).not.toBeInTheDocument()
  })

  it.each([
    ['no network', () => Promise.reject(new TypeError('network'))],
    ['a server error', () => json(500)],
    ['a gateway error', () => json(504)],
    ['an answer cut short', () => new Response('{"id": 1', { status: 201 })],
  ])('keeps the order locked after %s and sends exactly the same one again', async (_, first) => {
    let tries = 0
    const { orders } = renderCheckout([cakeLine], { order: (order) => (++tries === 1 ? first() : json(200, placedAnswer(order))) })
    const user = await fill()
    await user.click(send())

    expect((await screen.findByText(ro['checkout.no_answer_title'])).closest('[role=alert]')).toHaveTextContent(ro['checkout.no_answer_text'])
    expect(screen.getByLabelText(ro['checkout.phone'])).toBeDisabled()
    // A changed basket would be a new order (C-007), next to the one that may have been saved.
    expect(screen.getByRole('link', { name: ro['checkout.edit'] })).toHaveAttribute('inert')
    expect(screen.getByRole('link', { name: ro['checkout.more'] })).toHaveAttribute('inert')
    expect(basket()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: ro['checkout.send_again'] }))

    await screen.findByRole('heading', { level: 1, name: ro['checkout.placed_title'] })
    expect(orders).toHaveLength(2)
    expect(orders[1]).toEqual(orders[0])
  })

  it('stays locked when the second try is stopped before it reaches the order: the first may have been saved', async () => {
    let tries = 0
    renderCheckout([boxLine], { order: () => (++tries === 1 ? json(500) : json(429)) })
    const user = await fill()
    await user.click(send())
    await user.click(await screen.findByRole('button', { name: ro['checkout.send_again'] }))

    expect(await screen.findByText(ro['error.too_many_attempts'])).toBeInTheDocument()
    expect(screen.queryByText(ro['checkout.not_sent'])).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: ro['checkout.send_again'] })).toBeEnabled()
    expect(screen.getByLabelText(ro['checkout.phone'])).toBeDisabled()
  })

  it.each([
    [401, 'error.unauthenticated'],
    [413, 'error.too_large'],
    [419, 'error.session_expired'],
    [429, 'error.too_many_attempts'],
  ] as const)('says the order was not sent on a %i, and keeps it', async (status, text) => {
    renderCheckout([boxLine], { order: () => json(status, {}) })
    const user = await fill()
    await user.click(send())

    await notSent(ro[text])
    expect(send()).toBeEnabled()
    expect(screen.getByLabelText(ro['checkout.phone'])).toBeEnabled()
    expect(basket()).toHaveLength(1)
  })
})
