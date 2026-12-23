import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CourierRoute, RouteStop } from '../api'
import { ro } from '../i18n/ro'
import { resizePhoto } from '../resizePhoto'
import { json, mockFetch, renderAt } from '../test/helpers'
import Courier from './Courier'

vi.mock('../resizePhoto', () => ({ resizePhoto: vi.fn() }))

const cake = { name: 'Tort de test', weight_g: 2500, boxes: null, pieces: null }
const box = { name: 'Ecler de test', weight_g: null, boxes: 2, pieces: null }
const stop = (n: number, over: Partial<RouteStop> = {}): RouteStop => ({
  order_id: 100 + n, position: n, address: `Strada de test ${n}`, zone: 'Sibiu', lat: 45.79 + n / 1000, lng: 24.15, recipient: `Destinatar ${n}`, phone: '0722 000 000',
  items: [cake], eta: `12:${n}5`, state: 'next', at: null, problem: null, photo_url: null, ...over,
})
const delivered = stop(1, { state: 'delivered', at: '12:08', photo_url: '/api/route/orders/101/photo' })
const failed = stop(2, { state: 'problem', at: '12:31', problem: 'nu răspunde' })
const route = (over: Partial<CourierRoute> = {}): CourierRoute => ({
  date: '2026-12-22', from: '12:00', to: '15:00', started_at: '11:50', departure: '11:50', last_eta: '12:45',
  stops: [delivered, failed, stop(3, { items: [cake, box] }), stop(4)], ...over,
})
const planned = route({ started_at: null, departure: '11:40', stops: [stop(1), stop(2)] })
const none = route({ from: null, to: null, started_at: null, departure: null, last_eta: null, stops: [] })

type Answer = () => Response | Promise<Response>
function render(first: CourierRoute = route(), routes: Record<string, Answer> = {}) {
  const fetchMock = mockFetch({ 'GET /api/route': () => json(200, first), ...routes })
  renderAt('/traseu', <Courier />)
  const calls = (key: string) => fetchMock.mock.calls.filter(([url, init]) => `${init?.method ?? 'GET'} ${String(url)}` === key)
  return { calls }
}
const card = (n: number) => within(screen.getByText(`Strada de test ${n}`).closest<HTMLElement>('li')!)
const photo = new File(['photo'], 'poza.jpg', { type: 'image/jpeg' })
const DELIVERED = 'POST /api/route/orders/103/delivered'
const PROBLEM = 'POST /api/route/orders/103/problem'

describe('Courier (DS-cake-courier)', () => {
  beforeEach(() => {
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')) }
    vi.mocked(resizePhoto).mockReset()
    vi.mocked(resizePhoto).mockResolvedValue(new Blob(['small'], { type: 'image/jpeg' }))
  })
  afterEach(() => vi.useRealTimers())

  it('before leaving, shows the stops in order with their times, the departure and the start button', async () => {
    render(planned)
    expect(await screen.findByText('marți, 22 decembrie · 12:00 – 15:00')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: ro['route.stops'] })).getAllByRole('listitem')).toHaveLength(2)
    expect(card(1).getByText('~12:15')).toBeInTheDocument()
    expect(card(1).getByText('Nr. 101 · Tort de test, 2,5 kg')).toBeInTheDocument()
    expect(screen.getByText(/Plecare recomandată la 11:40/)).toHaveTextContent('între 12:00 și 15:00')
    expect(screen.getByRole('button', { name: 'Pornesc traseul' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Livrat' })).not.toBeInTheDocument()
    expect(screen.queryByText(ro['route.in_car'])).not.toBeInTheDocument()
  })

  it('starts the route and moves to the first stop', async () => {
    const { calls } = render(planned, { 'POST /api/route/start': () => json(200, route({ stops: [stop(1), stop(2)] })) })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Pornesc traseul' }))

    expect(await card(1).findByRole('button', { name: 'Livrat' })).toBeInTheDocument()
    expect(card(1).getByText('Strada de test 1').closest('li')).toHaveAttribute('aria-current', 'step')
    expect(card(2).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pornesc traseul' })).not.toBeInTheDocument()
    expect(calls('POST /api/route/start')).toHaveLength(1)
  })

  it('says when starting got no answer, and that pressing again is safe', async () => {
    render(planned, { 'POST /api/route/start': () => Promise.reject(new TypeError('network')) })
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Pornesc traseul' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('niciun email nu se trimite de două ori')
    expect(screen.getByRole('button', { name: 'Pornesc traseul' })).toBeEnabled()
  })

  it('on the way, shows what is done, what failed and only the current stop to work on', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T12:42:00+02:00') })
    render()
    expect(await screen.findByText('1 din 4')).toBeInTheDocument()
    expect(screen.getByText('1 nelivrată')).toBeInTheDocument()
    expect(screen.getByText('în interval')).toBeInTheDocument()
    expect(screen.getByText('0:52')).toBeInTheDocument()

    expect(card(1).getByText('Livrat la 12:08, cu fotografie')).toBeInTheDocument()
    expect(card(1).getByRole('img', { name: ro['route.photo_alt'] })).toHaveAttribute('src', delivered.photo_url)
    expect(card(2).getByText(/Nelivrată la 12:31: nu răspunde\./)).toBeInTheDocument()

    expect(card(3).getByText('Destinatar 3 · 0722 000 000')).toBeInTheDocument()
    expect(card(3).getByText('Nr. 103 · Tort de test, 2,5 kg · Ecler de test, 2 cutii')).toBeInTheDocument()
    expect(card(3).getByRole('link', { name: 'Sună' })).toHaveAttribute('href', 'tel:0722000000')
    const maps = new URL(card(3).getByRole('link', { name: 'Navighează' }).getAttribute('href')!)
    expect(maps.origin + maps.pathname).toBe('https://www.google.com/maps/dir/')
    expect(maps.searchParams.get('destination')).toBe('Strada de test 3, Sibiu')
    expect(card(4).queryByRole('link')).not.toBeInTheDocument()
  })

  it('stops counting the time in the car once every stop is marked', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T17:00:00+02:00') })
    render(route({ stops: [delivered, failed] }))
    expect(await screen.findByText('0:41')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Livrat' })).not.toBeInTheDocument()
  })

  it('shows a stop without a map point, with no time', async () => {
    render(route({ stops: [stop(1), stop(2, { lat: null, lng: null, eta: null })] }))
    await screen.findByText('Strada de test 2')
    expect(card(2).getByText(ro['route.no_eta'])).toBeInTheDocument()
  })

  it('says when the last stop is after the window', async () => {
    render(route({ last_eta: '15:20' }))
    expect(await screen.findByText('după 15:00')).toBeInTheDocument()
  })

  it('marks a stop delivered only with a photo, made smaller first', async () => {
    const after = route({ stops: [delivered, failed, stop(3, { state: 'delivered', at: '12:50', photo_url: '/api/route/orders/103/photo' }), stop(4)] })
    const { calls } = render(route(), { [DELIVERED]: () => json(200, after) })
    const user = userEvent.setup()
    await screen.findByText('1 din 4')

    await user.click(card(3).getByRole('button', { name: 'Livrat' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Livrat' }))
    await user.click(dialog.getByRole('button', { name: 'Confirmă livrarea' }))
    expect(dialog.getByRole('alert')).toHaveTextContent(ro['route.photo_missing'])
    expect(calls(DELIVERED)).toHaveLength(0)

    await user.upload(dialog.getByLabelText('Fă o fotografie'), photo)
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: 'Confirmă livrarea' }))

    expect(await screen.findByText('2 din 4')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(resizePhoto).toHaveBeenCalledWith(photo)
    expect((calls(DELIVERED)[0][1]!.body as FormData).get('photo')).toHaveProperty('size', 5)
    // The next stop is the current one, and the focus goes there.
    expect(card(4).getByRole('button', { name: 'Livrat' })).toBeInTheDocument()
    expect(screen.getByText('Strada de test 4').closest('li')).toHaveFocus()
  })

  it('keeps the photo when sending it fails, to try again', async () => {
    let online = false
    const { calls } = render(route(), { [DELIVERED]: () => (online ? json(200, route({ stops: [delivered] })) : Promise.reject(new TypeError('network'))) })
    const user = userEvent.setup()
    await screen.findByText('1 din 4')
    await user.click(card(3).getByRole('button', { name: 'Livrat' }))
    const dialog = within(screen.getByRole('dialog'))
    await user.upload(dialog.getByLabelText('Fă o fotografie'), photo)
    await user.click(dialog.getByRole('button', { name: 'Confirmă livrarea' }))
    expect(await dialog.findByRole('alert')).toHaveTextContent(ro['checkout.no_answer_title'])

    online = true
    await user.click(dialog.getByRole('button', { name: 'Confirmă livrarea' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls(DELIVERED)).toHaveLength(2)
  })

  it('refuses a file that is not a photo', async () => {
    vi.mocked(resizePhoto).mockRejectedValue(new Error('no image'))
    const { calls } = render()
    const user = userEvent.setup()
    await screen.findByText('1 din 4')
    await user.click(card(3).getByRole('button', { name: 'Livrat' }))
    const dialog = within(screen.getByRole('dialog'))
    await user.upload(dialog.getByLabelText('Fă o fotografie'), photo)
    await user.click(dialog.getByRole('button', { name: 'Confirmă livrarea' }))
    expect(await dialog.findByRole('alert')).toHaveTextContent(ro['products.photo_error'])
    expect(calls(DELIVERED)).toHaveLength(0)
  })

  it('shows the route as it is now when the stop was already marked', async () => {
    let marked = false
    render(route(), {
      'GET /api/route': () => json(200, marked ? route({ stops: [delivered, failed, stop(3, { state: 'delivered', at: '12:44' }), stop(4)] }) : route()),
      [DELIVERED]: () => {
        marked = true
        return json(409, { message: 'done' })
      },
    })
    const user = userEvent.setup()
    await screen.findByText('1 din 4')
    await user.click(card(3).getByRole('button', { name: 'Livrat' }))
    await user.upload(screen.getByLabelText('Fă o fotografie'), photo)
    await user.click(screen.getByRole('button', { name: 'Confirmă livrarea' }))

    expect(await screen.findByText('2 din 4')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it.each([
    ['nobody answers', null, { problem: 'no_answer', note: null }],
    ['another problem, with details', 'Adresa nu există', { problem: 'other', note: 'Adresa nu există' }],
  ])('reports a problem: %s', async (_name, note, body) => {
    const { calls } = render(route(), { [PROBLEM]: () => json(200, route({ stops: [delivered, failed, stop(3, { state: 'problem', at: '12:50', problem: note ?? 'nu răspunde' }), stop(4)] })) })
    const user = userEvent.setup()
    await screen.findByText('1 din 4')

    await user.click(card(3).getByRole('button', { name: 'Problemă' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Problemă' }))
    expect(dialog.getByRole('radio', { name: 'Nu răspunde' })).toBeChecked()
    if (note) {
      await user.click(dialog.getByRole('radio', { name: 'Altă problemă' }))
      await user.type(dialog.getByRole('textbox', { name: /Detalii/ }), note)
    }
    await user.click(dialog.getByRole('button', { name: 'Trimite' }))

    expect(await screen.findByText('2 nelivrate')).toBeInTheDocument()
    expect(calls(PROBLEM).map(([, init]) => JSON.parse(String(init!.body)))).toEqual([body])
  })

  it('goes back from a dialog without sending anything', async () => {
    const { calls } = render()
    const user = userEvent.setup()
    await screen.findByText('1 din 4')
    await user.click(card(3).getByRole('button', { name: 'Problemă' }))
    await user.click(screen.getByRole('button', { name: 'Înapoi' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(calls(PROBLEM)).toHaveLength(0)
  })

  it('draws the stops that have a point on an OpenStreetMap map, with its credit', async () => {
    render(route({ stops: [delivered, failed, stop(3), stop(4, { lat: null, lng: null })] }))
    const map = await screen.findByRole('img', { name: /Harta traseului/ })
    await waitFor(() => expect([...map.querySelectorAll('.pin')].map((pin) => pin.textContent)).toEqual(['1', '2', '3']))
    expect(map.querySelectorAll('.shop')).toHaveLength(1)
    expect(screen.getByRole('link', { name: '© OpenStreetMap contributors' })).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright')
  })

  it('says when there is nothing to deliver today', async () => {
    render(none)
    expect(await screen.findByText(ro['route.empty'])).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pornesc traseul' })).not.toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /Harta/ })).not.toBeInTheDocument()
  })

  it('says when the route cannot be loaded, and tries again', async () => {
    let up = false
    render(route(), { 'GET /api/route': () => (up ? json(200, route()) : json(500)) })
    expect(await screen.findByRole('alert')).toHaveTextContent(ro['route.load_error'])
    up = true
    await userEvent.setup().click(screen.getByRole('button', { name: ro['catalog.retry'] }))
    expect(await screen.findByText('1 din 4')).toBeInTheDocument()
  })

  it('looks again when the courier comes back to the page, and keeps the route without a signal', async () => {
    let answer: Answer = () => json(200, route())
    render(route(), { 'GET /api/route': () => answer() })
    await screen.findByText('1 din 4')

    answer = () => Promise.reject(new TypeError('network'))
    fireEvent(document, new Event('visibilitychange'))
    expect(await screen.findByRole('alert')).toHaveTextContent(ro['route.stale'])
    expect(card(3).getByRole('button', { name: 'Livrat' })).toBeInTheDocument()

    answer = () => json(200, route({ stops: [delivered, stop(2, { state: 'delivered', at: '12:30' })] }))
    fireEvent(document, new Event('visibilitychange'))
    expect(await screen.findByText('2 din 2')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
