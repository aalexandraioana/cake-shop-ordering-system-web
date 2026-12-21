import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import type { ChangedOrder, OrderDay } from '../api'
import { ro } from '../i18n/ro'
import { deletePhoto, readPhoto } from '../photos'
import { resizePhoto } from '../resizePhoto'
import { cakeProduct, catalogBody, customer, json, mockFetch, renderAt, sampleDays } from '../test/helpers'

vi.mock('../photos', () => ({
  savePhoto: vi.fn(async () => {}),
  deletePhoto: vi.fn(async () => {}),
  clearPhotos: vi.fn(async () => {}),
  readPhoto: vi.fn(async () => new File(['x'], 'nou.jpg', { type: 'image/jpeg' })),
}))
vi.mock('../resizePhoto', () => ({ resizePhoto: vi.fn(async () => new Blob(['small'], { type: 'image/jpeg' })) }))

const BASKET = 'cake.basket.v1'
const EDIT = 'cake.edit.v1'
const waiting = [{ key: 'w-1', product_id: 9, boxes: 5, notes: '' }]
const order = {
  id: 128, status: 'confirmed', fulfilment: 'delivery', fulfilment_date: '2026-12-25', from: '12:00', to: '15:00', pickup_until: '18:00',
  address: 'Str. Cetatii 10, Cisnadie', phone: '0722 000 000', recipient_name: 'Ana', estimate: '393.00', finished: false, can_change: true, change_until: '2026-12-23',
  items: [
    { id: 41, product_id: 7, name: 'Tort de test', weight_g: 2000, boxes: null, message: 'La mulți ani!', figurines: true, notes: null, photo: true, estimate: '285.00' },
    { id: 42, product_id: 9, name: 'Eclere de test', weight_g: null, boxes: 2, message: null, figurines: false, notes: null, photo: false, estimate: '108.00' },
  ],
}
type Routes = {
  open?: () => Response | Promise<Response>
  save?: (sent: ChangedOrder) => Response | Promise<Response>
  preview?: () => Response
  products?: unknown[]
  days?: OrderDay[]
  more?: Record<string, () => Response | Promise<Response>>
}

function open({ open: opened, save, preview, products, days, more }: Routes = {}, path = '/comanda?modifica=128') {
  const previews: { order_id?: number; fulfilment: string; items: Record<string, unknown>[] }[] = []
  const saves: { order: ChangedOrder; photos: string[] }[] = []
  const body = () => fetchMock.mock.lastCall![1]!.body
  const fetchMock = mockFetch({
    'GET /api/me': () => json(200, customer),
    'POST /api/logout': () => new Response(null, { status: 204 }),
    'GET /api/orders': () => json(200, { orders: [order] }),
    'GET /api/orders/128': opened ?? (() => json(200, order)),
    'GET /api/catalog': () => json(200, catalogBody(products)),
    'GET /api/catalog/7/estimate?weight_g=2000&figurines=1': () => json(200, { price_per_100g: '12.50', extras: '35.00', estimate: '285.00' }),
    'POST /api/address-check': () => json(200, { in_zone: true, zone: 'Cisnădie', matched: 'Strada Cetății, Cisnădie' }),
    'POST /api/orders/preview': () => {
      const sent = JSON.parse(String(body()))
      previews.push(sent)
      if (preview) return preview()
      const items = sent.items.map((i: { boxes?: number }) => (i.boxes ? { price_per_100g: '9.00', extras: '0.00', estimate: (54 * i.boxes).toFixed(2) } : { price_per_100g: '12.50', extras: '35.00', estimate: '285.00' }))
      return json(200, { items, estimate: items.reduce((n: number, i: { estimate: string }) => n + Number(i.estimate), 0).toFixed(2), days: days ?? sampleDays(sent.fulfilment) })
    },
    'POST /api/orders/128': () => {
      const form = body() as FormData
      const sent = JSON.parse(String(form.get('order'))) as ChangedOrder
      saves.push({ order: sent, photos: [...form.keys()].filter((k) => k.startsWith('photos')) })
      return save ? save(sent) : json(200, { id: 128, status: 'confirmed', fulfilment: sent.fulfilment, fulfilment_date: sent.fulfilment_date, from: '12:00', to: '15:00', address: sent.address, estimate: '393.00' })
    },
    ...more,
  })
  renderAt(path, <App />)
  return { previews, saves, user: userEvent.setup(), calls: (key: string) => fetchMock.mock.calls.filter(([url, init]) => `${init?.method ?? 'GET'} ${String(url)}` === key).length }
}
const button = async () => {
  const b = await screen.findByRole('button', { name: ro['edit.save'] })
  await waitFor(() => expect(b).toBeEnabled(), { timeout: 3000 })
  return b
}
const stored = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null')

describe('Changing an order (DS-cake-checkout, the "edit" states)', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem(BASKET, JSON.stringify(waiting))
    vi.mocked(deletePhoto).mockClear()
    vi.mocked(resizePhoto).mockClear()
    vi.mocked(readPhoto).mockClear()
  })

  it('opens the order filled in, says which one it is, and asks for its price and days as that order', async () => {
    const { previews } = open()
    expect(await screen.findByRole('heading', { level: 1, name: ro['edit.title'] })).toBeInTheDocument()
    expect(within(await screen.findByRole('region', { name: ro['edit.strip_label'] })).getByText('Modifici comanda nr. 128. Nimic nu se schimbă până nu salvezi.')).toBeInTheDocument()
    await button()
    expect(screen.getByLabelText(ro['checkout.address'])).toHaveValue('Str. Cetatii 10, Cisnadie')
    expect(screen.getByLabelText(ro['checkout.phone'])).toHaveValue('0722 000 000')
    expect(screen.getByLabelText(/Destinatar/)).toHaveValue('Ana')
    expect(screen.getByText(/mesaj: „La mulți ani!” · figurine sau design special · cu fotografie/)).toBeInTheDocument()
    expect(screen.getByText(/Poți salva până miercuri, 23 decembrie, inclusiv\./)).toBeInTheDocument()
    expect(await screen.findByText('Strada Cetății, Cisnădie')).toBeInTheDocument()
    expect(window.location.search).toBe('')
    expect(previews).toEqual([{
      order_id: 128, fulfilment: 'delivery',
      items: [
        { id: 41, product_id: 7, weight_g: 2000, figurines: true, message: 'La mulți ani!', notes: null, photo: 'keep' },
        { id: 42, product_id: 9, boxes: 2, notes: null, photo: null },
      ],
    }])
    expect(stored(BASKET)).toEqual(waiting)
  })

  it('saves the changes, says so, and gives the waiting basket back', async () => {
    const { saves, user } = open()
    await button()
    await user.click(screen.getByRole('button', { name: ro['product.more_boxes'] }))
    await user.clear(screen.getByLabelText(ro['checkout.phone']))
    await user.type(screen.getByLabelText(ro['checkout.phone']), '0711 111 111')
    await user.click(await button())

    expect(await screen.findByRole('heading', { level: 1, name: ro['edit.saved_title'] })).toHaveFocus()
    expect(screen.getAllByRole('link', { name: ro['nav.orders'] }).at(-1)).toHaveAttribute('href', '/comenzile-mele')
    expect(saves).toHaveLength(1)
    expect(saves[0].photos).toEqual([])
    expect(saves[0].order).toMatchObject({ fulfilment_date: '2026-12-25', phone: '0711 111 111', recipient_name: 'Ana', items: [{ id: 41, photo: 'keep' }, { id: 42, boxes: 3 }] })
    expect(saves[0].order).not.toHaveProperty('request_id')
    expect(localStorage.getItem(EDIT)).toBeNull()
    expect(stored(BASKET)).toEqual(waiting)
    expect(screen.queryByRole('region', { name: ro['edit.strip_label'] })).not.toBeInTheDocument()
  })

  it('gives up: the order stays as it was and the basket comes back', async () => {
    const { user, calls } = open()
    await button()
    await user.click(screen.getByRole('button', { name: ro['edit.stop'] }))
    expect(await screen.findByRole('heading', { level: 1, name: ro['nav.orders'] })).toBeInTheDocument()
    expect(localStorage.getItem(EDIT)).toBeNull()
    expect(stored(BASKET)).toEqual(waiting)
    expect(calls('POST /api/orders/128')).toBe(0)
  })

  it('keeps what was typed while adding from the catalog, where the reminder leads back', async () => {
    const { user } = open()
    await button()
    fireEvent.change(screen.getByLabelText(ro['checkout.phone']), { target: { value: '0733 333 333' } })
    await user.click(screen.getByRole('link', { name: ro['checkout.more'] }))
    await screen.findByRole('heading', { level: 1, name: ro['nav.catalog'] })
    await user.click(screen.getByRole('link', { name: ro['edit.back'] }))
    await button()
    expect(screen.getByLabelText(ro['checkout.phone'])).toHaveValue('0733 333 333')
  })

  it('keeps a product no longer sold as it is, or lets it be removed', async () => {
    const { saves, user, previews } = open({ products: [cakeProduct] })
    await button()
    const line = within(screen.getByRole('heading', { level: 3, name: 'Eclere de test' }).closest('li')!)
    expect(line.getByText(ro['edit.kept'])).toBeInTheDocument()
    expect(line.queryByRole('button', { name: ro['product.more_boxes'] })).not.toBeInTheDocument()
    expect(line.getByRole('button', { name: ro['checkout.remove'] })).toBeInTheDocument()
    expect(previews[0].items).toHaveLength(2)
    await user.click(await button())
    await screen.findByRole('heading', { level: 1, name: ro['edit.saved_title'] })
    expect(saves[0].order.items[1]).toMatchObject({ id: 42, boxes: 2 })
  })

  it('changes a cake on its page: a new photo replaces the one on the server', async () => {
    const { user, saves } = open()
    await button()
    await user.click(screen.getByRole('link', { name: ro['checkout.edit'] }))
    const input = await screen.findByLabelText(ro['product.photo_pick_other'])
    await user.upload(input, new File(['x'], 'nou.png', { type: 'image/png' }))
    await user.click(screen.getByRole('button', { name: ro['edit.keep_line'] }))
    await user.click(await button())
    await screen.findByRole('heading', { level: 1, name: ro['edit.saved_title'] })
    expect(saves[0].order.items[0]).toMatchObject({ id: 41, photo: 'new' })
    expect(saves[0].photos).toEqual(['photos[0]'])
    expect(deletePhoto).toHaveBeenCalledTimes(1)
  })

  it('takes the photo off', async () => {
    const { user } = open()
    await button()
    await user.click(screen.getByRole('link', { name: ro['checkout.edit'] }))
    await user.click(await screen.findByRole('button', { name: ro['product.photo_remove'] }))
    await user.click(screen.getByRole('button', { name: ro['edit.keep_line'] }))
    await button()
    expect(screen.queryByText(/cu fotografie/)).not.toBeInTheDocument()
  })

  it('says that the day has filled up, and for when the order still is', async () => {
    const { user } = open({
      save: () => json(422, { message: 'not_feasible', errors: { fulfilment_date: ['full'] }, categories: ['cake'], alternatives: ['2026-12-29'] }),
    })
    await user.click(await button())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Vineri, 25 decembrie nu mai are loc. Modificările nu s-au salvat, iar comanda a rămas pentru vineri, 25 decembrie.')
    expect(within(alert).getByRole('button', { name: 'marți, 29 decembrie' })).toBeInTheDocument()
    expect(stored(EDIT).order.id).toBe(128)
  })

  it('says when the deadline passed, on saving, on the preview and on opening', async () => {
    const late = () => json(409, { message: 'too_late' })
    const first = open({ save: late })
    await first.user.click(await button())
    expect(await screen.findByRole('alert')).toHaveTextContent(ro['edit.late_text'])
    expect(screen.queryByRole('button', { name: ro['edit.save'] })).not.toBeInTheDocument()
    expect(within(screen.getByRole('alert')).getByRole('link', { name: ro['nav.orders'] })).toHaveAttribute('href', '/comenzile-mele')
  })

  it.each<[string, Routes]>([
    ['on the preview', { preview: () => json(409, { message: 'too_late' }) }],
    ['on opening', { open: () => json(200, { ...order, can_change: false }) }],
  ])('says it is too late %s', async (_, routes) => {
    open(routes)
    expect(await screen.findByText(ro['edit.late_title'])).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: ro['edit.save'] })).not.toBeInTheDocument()
  })

  it('after no answer sends the very same change again, and does not claim more than it knows', async () => {
    let tries = 0
    const { user, saves } = open({ save: () => (++tries === 1 ? Promise.reject(new TypeError('network')) : json(409, { message: 'too_late' })) })
    await user.click(await button())
    expect(await screen.findByRole('alert')).toHaveTextContent(ro['edit.no_answer_text'])
    await user.click(screen.getByRole('button', { name: ro['edit.save_again'] }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(ro['edit.late_unknown_text']))
    expect(saves[1]).toEqual(saves[0])
  })

  it('says when the order changed in another tab meanwhile', async () => {
    const { user } = open({ save: () => json(422, { message: 'item_id', errors: { 'items.0.id': ['item_id'] } }) })
    await user.click(await button())
    expect(await screen.findByRole('alert')).toHaveTextContent(ro['edit.stale_text'])
  })

  it('offers to try again when the order cannot be loaded', async () => {
    let tries = 0
    const { user } = open({ open: () => (++tries === 1 ? json(500) : json(200, order)) })
    await user.click(within(await screen.findByRole('alert')).getByRole('button', { name: ro['catalog.retry'] }))
    await button()
  })

  it('logging out forgets both the order being changed and the basket', async () => {
    const { user } = open()
    await button()
    await user.click(screen.getByRole('button', { name: ro['account.label'] }))
    await user.click(screen.getByRole('button', { name: ro['account.logout'] }))
    await waitFor(() => expect(localStorage.getItem(EDIT)).toBeNull())
    expect(localStorage.getItem(BASKET)).toBeNull()
  })

  it('follows another tab that stopped changing the order', async () => {
    open({}, '/catalog')
    await screen.findByRole('heading', { level: 1, name: ro['nav.catalog'] })
    expect(screen.queryByRole('region', { name: ro['edit.strip_label'] })).not.toBeInTheDocument()
    const edit = { user: customer.id, order: { id: 128, change_until: '2026-12-23', fulfilment_date: '2026-12-25', form: {} }, items: [] }
    localStorage.setItem(EDIT, JSON.stringify(edit))
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: EDIT })))
    expect(await screen.findByRole('region', { name: ro['edit.strip_label'] })).toBeInTheDocument()
    localStorage.removeItem(EDIT)
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: EDIT })))
    await waitFor(() => expect(screen.queryByRole('region', { name: ro['edit.strip_label'] })).not.toBeInTheDocument())
  })

  // From the review of #36.
  const begun = (over: object = {}) => ({
    user: customer.id,
    order: { id: 128, change_until: '2026-12-23', fulfilment_date: '2026-12-25', address: 'Str. Cetatii 10, Cisnadie', form: { fulfilment: 'delivery', date: '2026-12-25', address: 'Str. Cetatii 10, Cisnadie', phone: '0799 999 999', recipient: '' } },
    items: [{ key: 'l-1', product_id: 9, boxes: 2, notes: '', saved: { id: 42, name: 'Eclere de test', photo: false, was: { boxes: 2, notes: '', photo: false } } }],
    ...over,
  })
  const strip = () => screen.queryByRole('region', { name: ro['edit.strip_label'] })

  it('another customer at the same browser never sees the order someone else was changing', async () => {
    localStorage.setItem(EDIT, JSON.stringify(begun({ items: [{ ...begun().items[0], photo: true }] })))
    const { calls } = open({ more: { 'GET /api/me': () => json(200, { ...customer, id: 77 }) } }, '/comanda')
    expect(await screen.findByRole('heading', { level: 3, name: 'Eclere de test' })).toBeInTheDocument()
    expect(screen.getByLabelText(ro['checkout.phone'])).toHaveValue('')
    expect(strip()).not.toBeInTheDocument()
    expect(localStorage.getItem(EDIT)).toBeNull()
    expect(deletePhoto).toHaveBeenCalledWith('l-1')
    expect(calls('POST /api/address-check')).toBe(0)
  })

  it('a guest sees the basket; the changes wait for their customer', async () => {
    localStorage.setItem(EDIT, JSON.stringify(begun({ items: [begun().items[0], { ...begun().items[0], key: 'l-2' }] })))
    const guest = { 'GET /api/me': () => json(401) }
    open({ more: guest }, '/catalog')
    await screen.findByRole('heading', { level: 1, name: ro['nav.catalog'] })
    expect(strip()).not.toBeInTheDocument()
    expect(screen.getAllByRole('link').find((link) => link.getAttribute('href') === '/comanda')).toHaveTextContent('(1)')
    expect(stored(EDIT).order.id).toBe(128)
  })

  it('logging out after the session expired forgets the order too', async () => {
    const { user } = open({ more: { 'POST /api/logout': () => json(401) } })
    await button()
    await user.click(screen.getByRole('button', { name: ro['account.label'] }))
    await user.click(screen.getByRole('button', { name: ro['account.logout'] }))
    await waitFor(() => expect(localStorage.getItem(EDIT)).toBeNull())
  })

  it('goes on to the waiting basket from the header once the changes are saved', async () => {
    const { user } = open()
    await user.click(await button())
    await screen.findByRole('heading', { level: 1, name: ro['edit.saved_title'] })
    await user.click(screen.getAllByRole('link').find((link) => link.getAttribute('href') === '/comanda')!)
    expect(await screen.findByRole('heading', { level: 1, name: ro['checkout.title'] })).toBeInTheDocument()
    expect(screen.queryByText(ro['edit.saved_title'])).not.toBeInTheDocument()
  })

  it('looks up the address of a pickup turned into a delivery only when the field is left', async () => {
    const pickup = { ...order, fulfilment: 'pickup', address: null }
    const { user, calls } = open({ open: () => json(200, pickup) })
    await button()
    await user.click(screen.getByRole('radio', { name: new RegExp(ro['checkout.delivery']) }))
    await user.type(screen.getByLabelText(ro['checkout.address']), 'Str. Noua 1')
    expect(calls('POST /api/address-check')).toBe(0)
    await user.tab()
    await waitFor(() => expect(calls('POST /api/address-check')).toBe(1))
  })

  it("the order's own address never stops the changes from being saved", async () => {
    const { user, saves } = open({ more: { 'POST /api/address-check': () => json(200, { in_zone: false, zone: null, matched: null }) } })
    await user.click(await button())
    await screen.findByRole('heading', { level: 1, name: ro['edit.saved_title'] })
    expect(saves[0].order.address).toBe('Str. Cetatii 10, Cisnadie')
  })

  it('cannot give up while the changes are being saved', async () => {
    let answer: (response: Response) => void = () => {}
    const { user } = open({ save: () => new Promise<Response>((resolve) => (answer = resolve)) })
    await user.click(await button())
    await waitFor(() => expect(screen.getByRole('button', { name: ro['edit.stop'] })).toBeDisabled())
    act(() => answer(json(500)))
    await waitFor(() => expect(screen.getByRole('button', { name: ro['edit.stop'] })).toBeEnabled())
  })

  it('says that the order changed elsewhere as soon as its price is asked', async () => {
    open({ preview: () => json(422, { message: 'item_id', errors: { 'items.0.id': ['item_id'] } }) })
    expect(await screen.findByText(ro['edit.stale_text'], {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: ro['catalog.retry'] })).not.toBeInTheDocument()
  })

  it('a refusal after no answer does not say that nothing was saved', async () => {
    let tries = 0
    const refusal = { message: 'not_feasible', errors: { fulfilment_date: ['too_soon'] }, categories: [], alternatives: [] }
    const { user } = open({ save: () => (++tries === 1 ? Promise.reject(new TypeError('network')) : json(422, refusal)) })
    await user.click(await button())
    await user.click(await screen.findByRole('button', { name: ro['edit.save_again'] }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(ro['edit.unknown_text']))
    expect(screen.queryByText(ro['edit.not_saved'])).not.toBeInTheDocument()
  })

  it("shows a box's kept price, not today's", async () => {
    open({ preview: () => json(200, { items: [{ price_per_100g: '12.50', extras: '35.00', estimate: '285.00' }, { price_per_100g: '8.00', extras: '0.00', estimate: '96.00' }], estimate: '381.00', days: sampleDays('delivery') }) })
    await button()
    expect(screen.getByText(/^8,00 lei \/ 100 g · /)).toBeInTheDocument()
  })

  it('after login goes back to the order that was to be changed', async () => {
    const { user } = open({ more: { 'GET /api/me': () => json(401), 'POST /api/login': () => json(200, customer) } })
    await user.type(await screen.findByLabelText(ro['login.email']), 'customer@cake.test')
    await user.type(screen.getByLabelText(ro['login.password']), 'x')
    await user.click(screen.getByRole('button', { name: ro['login.submit'] }))
    expect(await screen.findByRole('heading', { level: 1, name: ro['edit.title'] })).toBeInTheDocument()
    await button()
  })

  it('an order that is not there leads to the orders, with nothing to retry', async () => {
    open({ open: () => json(404) })
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(ro['edit.missing_text'])
    expect(within(alert).getByRole('link', { name: ro['nav.orders'] })).toHaveAttribute('href', '/comenzile-mele')
    expect(within(alert).queryByRole('button')).not.toBeInTheDocument()
  })

  it('opened too late, it says nothing about changes that were never made', async () => {
    open({ open: () => json(200, { ...order, can_change: false }) })
    expect(await screen.findByRole('alert')).toHaveTextContent(ro['edit.closed_text'])
  })

  it('asks before the changes to another order are lost', async () => {
    const other = { ...order, id: 7 }
    localStorage.setItem(EDIT, JSON.stringify(begun()))
    const { user, calls } = open({ more: { 'GET /api/orders/7': () => json(200, other) } }, '/comanda?modifica=7')
    expect(await screen.findByText(ro['edit.other_text'].replace('{old}', '128').replace('{n}', '7'))).toBeInTheDocument()
    expect(strip()).not.toBeInTheDocument()
    expect(calls('GET /api/orders/7')).toBe(0)
    expect(screen.getByRole('link', { name: ro['edit.other_back'].replace('{n}', '128') })).toHaveAttribute('href', '/comanda')
    await user.click(screen.getByRole('button', { name: ro['edit.other_open'].replace('{n}', '7') }))
    await button()
    expect(stored(EDIT).order.id).toBe(7)
  })

  it("opens the calendar on the month of the order's day", async () => {
    open({ open: () => json(200, { ...order, fulfilment_date: '2027-01-08' }) })
    await button()
    expect(screen.getByText('ianuarie 2027')).toBeInTheDocument()
  })

  it('moves the focus to what happened: too late, and after giving up', async () => {
    const { user } = open({ save: () => json(409, { message: 'too_late' }) })
    await user.click(await button())
    await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus())
    await user.click(screen.getByRole('button', { name: ro['edit.stop'] }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: ro['nav.orders'] })).toHaveFocus())
  })

  it('without products says that the placed order is still there', async () => {
    localStorage.setItem(EDIT, JSON.stringify(begun({ items: [] })))
    open({}, '/comanda')
    expect(await screen.findByText(ro['edit.empty_text'])).toBeInTheDocument()
  })
})
