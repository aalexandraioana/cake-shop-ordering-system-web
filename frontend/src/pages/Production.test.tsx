import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoardOrder, Pickup } from '../api'
import { ro } from '../i18n/ro'
import { json, mockFetch, renderAt } from '../test/helpers'
import Production from './Production'

const none = { product: false, message: false, figurines: false }
const cake = { id: 11, category: 'cake' as const, name: 'Tort de test', weight_g: 2500, boxes: null, message: 'La mulți ani!', figurines: true, notes: 'Fără nuci.', photo_url: '/api/production/items/11/photo', version: 'v-11', done: { ...none, product: true } }
const box = { id: 12, category: 'eclere' as const, name: 'Ecler de test', weight_g: null, boxes: 2, message: null, figurines: false, notes: null, photo_url: null, version: 'v-12', done: none }
const pickupOrder: BoardOrder = { id: 41, fulfilment: 'pickup', from: '10:00', to: '18:00', zone: null, items: [box] }
const delivery: BoardOrder = { id: 38, fulfilment: 'delivery', from: '12:00', to: '15:00', zone: 'Șelimbăr', items: [cake, { ...box, id: 13 }] }
const capacity = [
  { category: 'cake', used: 14, capacity: 20 },
  { category: 'prajituri', used: 50, capacity: 50 },
  { category: 'saratele', used: 0, capacity: 50 },
]
const board = (today: BoardOrder[] = [pickupOrder, delivery], tomorrow: BoardOrder[] = []) => ({
  days: [
    { date: '2026-12-22', fulfilment_date: '2026-12-23', capacity, orders: today },
    { date: '2026-12-23', fulfilment_date: '2026-12-24', capacity, orders: tomorrow },
  ],
})
const waiting: Pickup = { id: 29, failed_delivery: false, picked_up_at: null, customer: 'Client de test', recipient: 'Ana', email: 'client@example.ro', phone: '0722 000 000', items: [{ name: 'Tort de test', weight_g: 2000, boxes: null }, { name: 'Ecler de test', weight_g: null, boxes: 2 }] }
const failed: Pickup = { ...waiting, id: 30, failed_delivery: true, recipient: null, customer: 'Alt client' }
const taken: Pickup = { ...waiting, id: 25, picked_up_at: '10:20', customer: 'Client plecat' }
const pickups = (orders: Pickup[]) => ({ date: '2026-12-22', from: '10:00', to: '18:00', orders })

type Answer = () => Response | Promise<Response>
function render(routes: Record<string, Answer> = {}, owner = false) {
  const fetchMock = mockFetch({
    'GET /api/production': () => json(200, board()),
    ...(owner ? { 'GET /api/pickups': () => json(200, pickups([taken, waiting, failed])) } : {}),
    ...routes,
  })
  renderAt('/productie', <Production owner={owner} />)
  const calls = (key: string) => fetchMock.mock.calls.filter(([url, init]) => `${init?.method ?? 'GET'} ${String(url)}` === key)
  return { calls }
}
const today = () => within(screen.getByRole('tabpanel', { name: /^Azi/ }))
const card = (n: number) => within(screen.getByText(`Nr. ${n}`).closest<HTMLElement>('li')!)

describe('Production (DS-cake-production)', () => {
  beforeEach(() => {
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')) }
  })
  afterEach(() => vi.useRealTimers())

  it('shows the day, its capacity and each order with its deadline, products and progress', async () => {
    render()
    expect(await screen.findByRole('heading', { level: 2, name: 'Azi · marți, 22 dec.' })).toBeInTheDocument()
    expect(today().getByText('pentru livrările și ridicările de miercuri, 23 decembrie')).toBeInTheDocument()
    expect(today().getByText('14 / 20')).toBeInTheDocument()
    expect(today().getByText(/50 \/ 50/)).toHaveTextContent('50 / 50 · complet')
    expect(within(today().getByRole('list', { name: ro['production.capacity'] })).getAllByRole('listitem').map((li) => li.querySelector('.row > span')!.textContent)).toEqual(['Torturi', 'Platouri și cutii', 'Sărățele'])

    expect(card(41).getByText(/miercuri, 10:00 – 18:00/)).toHaveTextContent('Ridicaremiercuri, 10:00 – 18:00')
    expect(card(41).getByRole('heading', { level: 3, name: 'Ecler de test · 2 cutii' })).toBeInTheDocument()
    expect(card(41).getByText('0 din 1 gata')).toBeInTheDocument()

    expect(card(38).getByText(/12:00 – 15:00 · Șelimbăr/)).toBeInTheDocument()
    expect(card(38).getByRole('heading', { level: 3, name: '2 produse' })).toBeInTheDocument()
    expect(card(38).getByText('Fără nuci.')).toBeInTheDocument()
    expect(card(38).getByRole('checkbox', { name: /Tort de test, 2,5 kg/ })).toBeChecked()
    expect(card(38).getByRole('checkbox', { name: /La mulți ani!/ })).not.toBeChecked()
    expect(card(38).getByRole('checkbox', { name: new RegExp(ro['production.part_figurines']) })).not.toBeChecked()
    expect(card(38).getByText('1 din 4 gata')).toBeInTheDocument()
    expect(screen.queryByText(ro['pickups.title'])).not.toBeInTheDocument()
  })

  it('ticks a part at once and says when the whole order is ready', async () => {
    const { calls } = render({ 'PUT /api/production/items/12': () => json(200, { id: 12, done: { ...none, product: true } }) })
    const user = userEvent.setup()
    await screen.findByText('Nr. 41')

    await user.click(card(41).getByRole('checkbox'))

    expect(card(41).getByRole('checkbox')).toBeChecked()
    expect(card(41).getByText(ro['production.ready'])).toBeInTheDocument()
    expect(calls('PUT /api/production/items/12').map(([, init]) => JSON.parse(String(init!.body)))).toEqual([{ part: 'product', done: true, version: 'v-12' }])
  })

  it('takes a tick back when it could not be saved, and says which', async () => {
    render({ 'PUT /api/production/items/11': () => Promise.reject(new TypeError('network')) })
    const user = userEvent.setup()
    await screen.findByText('Nr. 38')

    await user.click(card(38).getByRole('checkbox', { name: /La mulți ani!/ }))

    const alert = await card(38).findByRole('alert')
    expect(alert).toHaveTextContent('Schimbarea de la „Mesajul scris pe tort” nu s-a păstrat.')
    expect(card(38).getByRole('checkbox', { name: /La mulți ani!/ })).not.toBeChecked()
    expect(card(38).getByRole('checkbox', { name: /Tort de test/ })).toBeChecked()
  })

  it('shows the product as it is now when it was changed before the tick', async () => {
    let changed = false
    render({
      'GET /api/production': () => json(200, board([{ ...pickupOrder, items: [changed ? { ...box, boxes: 3, version: 'v-new' } : box] }])),
      'PUT /api/production/items/12': () => {
        changed = true
        return json(409, { message: 'changed' })
      },
    })
    const user = userEvent.setup()
    await screen.findByText('Nr. 41')

    await user.click(card(41).getByRole('checkbox'))

    expect(await card(41).findByRole('alert')).toHaveTextContent('Clientul a schimbat produsul între timp. Vezi cum e acum, apoi bifează din nou.')
    expect(await card(41).findByRole('heading', { level: 3, name: 'Ecler de test · 3 cutii' })).toBeInTheDocument()
    expect(card(41).getByRole('checkbox')).not.toBeChecked()
  })

  it('opens the inspiration photo large and closes it', async () => {
    render()
    const user = userEvent.setup()
    await screen.findByText('Nr. 38')

    await user.click(card(38).getByRole('button', { name: ro['production.photo_open'] }))
    const dialog = screen.getByRole('dialog', { name: 'Fotografie de inspirație · Nr. 38' })
    expect(within(dialog).getByRole('img', { name: ro['production.photo_alt'] })).toHaveAttribute('src', cake.photo_url)

    await user.click(within(dialog).getByRole('button', { name: ro['production.close'] }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('switches the day with the tabs, by click and by arrow keys', async () => {
    render()
    const user = userEvent.setup()
    const tabs = await screen.findAllByRole('tab')
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')

    await user.click(tabs[1])
    expect(screen.getByRole('tabpanel', { name: /^Mâine/ })).toBeVisible()
    expect(screen.getByText(ro['production.empty_tomorrow'])).toBeVisible()

    await user.keyboard('{ArrowLeft}')
    expect(tabs[0]).toHaveFocus()
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[1]).toHaveAttribute('tabindex', '-1')
  })

  it('says when there is nothing to make today', async () => {
    render({ 'GET /api/production': () => json(200, board([])) })
    expect(await screen.findByText(ro['production.empty_today'])).toBeInTheDocument()
  })

  it('shows the loading state, then a load error that can be tried again', async () => {
    let answer: (r: Response) => void = () => {}
    let tries = 0
    render({ 'GET /api/production': () => (++tries === 1 ? new Promise<Response>((r) => (answer = r)) : json(200, board())) })
    expect(screen.getByRole('status')).toHaveTextContent(ro['app.loading'])

    answer(json(500))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(ro['production.load_error'])
    await userEvent.setup().click(within(alert).getByRole('button', { name: ro['catalog.retry'] }))

    expect(await screen.findByText('Nr. 41')).toBeInTheDocument()
  })

  it('brings new orders every minute, and says when it could not', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let answer: Answer = () => json(200, board([pickupOrder]))
    render({ 'GET /api/production': () => answer() })
    await screen.findByText('Nr. 41')
    expect(screen.queryByText('Nr. 38')).not.toBeInTheDocument()

    answer = () => json(200, board())
    await act(() => vi.advanceTimersByTimeAsync(60_000))
    expect(screen.getByText('Nr. 38')).toBeInTheDocument()

    answer = () => Promise.reject(new TypeError('network'))
    await act(() => vi.advanceTimersByTimeAsync(60_000))
    expect(screen.getByRole('alert')).toHaveTextContent(ro['production.stale_title'])
    expect(screen.getByText('Nr. 38')).toBeInTheDocument()

    answer = () => json(200, board())
    fireEvent.click(screen.getByRole('button', { name: ro['production.stale_retry'] }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('reloads when the page is looked at again, not while it is hidden', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    const { calls } = render()
    await screen.findByText('Nr. 41')
    await act(() => vi.advanceTimersByTimeAsync(120_000))
    expect(calls('GET /api/production')).toHaveLength(1)

    visibility.mockReturnValue('visible')
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
    expect(calls('GET /api/production')).toHaveLength(2)
    visibility.mockRestore()
  })

  it('does not let an older answer undo a tick made meanwhile', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let answer: (r: Response) => void = () => {}
    let tries = 0
    render({
      'GET /api/production': () => (++tries === 1 ? json(200, board()) : new Promise<Response>((r) => (answer = r))),
      'PUT /api/production/items/12': () => json(200, { id: 12, done: { ...none, product: true } }),
    })
    await screen.findByText('Nr. 41')
    await act(() => vi.advanceTimersByTimeAsync(60_000))
    fireEvent.click(card(41).getByRole('checkbox'))
    await act(async () => answer(json(200, board())))

    expect(card(41).getByRole('checkbox')).toBeChecked()
  })

  describe("the owner's pickups (D-025)", () => {
    it('lists who comes, how to reach them and what they take, the picked-up ones last', async () => {
      render({}, true)
      const section = within(await screen.findByRole('region', { name: ro['pickups.title'] }))

      expect(section.getByText('marți, 22 decembrie, 10:00 – 18:00 · 1 din 3 ridicate')).toBeInTheDocument()
      expect(section.getAllByText(/^Nr\. /).map((e) => e.textContent)).toEqual(['Nr. 29', 'Nr. 30', 'Nr. 25'])
      expect(card(29).getByRole('heading', { name: 'Client de test' })).toBeInTheDocument()
      expect(card(29).getByText('Ana')).toBeInTheDocument()
      expect(card(29).getByRole('link', { name: '0722 000 000' })).toHaveAttribute('href', 'tel:0722000000')
      expect(card(29).getByRole('link', { name: 'client@example.ro' })).toHaveAttribute('href', 'mailto:client@example.ro')
      expect(card(29).getByText('Tort de test, 2,0 kg')).toBeInTheDocument()
      expect(card(29).getByText('Ecler de test, 2 cutii')).toBeInTheDocument()
      expect(card(29).queryByText(ro['pickups.failed_title'])).not.toBeInTheDocument()
      expect(card(30).getByText(ro['pickups.failed_title']).parentElement).toHaveTextContent(`${ro['pickups.failed_title']} ${ro['pickups.failed_text']}`)
      expect(card(30).queryByText(ro['pickups.recipient'])).not.toBeInTheDocument()
      expect(card(25).getByText('Ridicată la 10:20 · Client plecat')).toBeInTheDocument()
    })

    it('says since when an order waits, on its last day (D-020, plan 14)', async () => {
      render({ 'GET /api/pickups': () => json(200, pickups([{ ...waiting, id: 19, since: '2026-12-20' }, waiting])) }, true)
      await screen.findByText('Nr. 19')

      expect(card(19).getByText('De duminică, 20 decembrie')).toBeInTheDocument()
      expect(card(19).getByText('Azi e ultima zi în care poate fi ridicată.')).toBeInTheDocument()
      expect(card(29).queryByText(/ultima zi/)).not.toBeInTheDocument()
      // Read as two sentences, not one word.
      expect(card(19).getByText('De duminică, 20 decembrie').parentElement).toHaveTextContent('De duminică, 20 decembrie Azi e ultima zi')
    })

    it('marks one picked up, and puts it back', async () => {
      const { calls } = render(
        { 'PUT /api/pickups/29': () => json(200, { ...waiting, picked_up_at: calls('PUT /api/pickups/29').length === 1 ? '11:05' : null }) },
        true,
      )
      const user = userEvent.setup()
      await screen.findByText('Nr. 29')

      await user.click(card(29).getByRole('button', { name: ro['pickups.mark'] }))
      expect(await card(29).findByText('Ridicată la 11:05 · Client de test')).toBeInTheDocument()
      expect(screen.getByText('Nr. 29').closest('li')).toHaveFocus()

      await user.click(card(29).getByRole('button', { name: 'Anulează ridicarea comenzii 29' }))
      expect(await card(29).findByRole('button', { name: ro['pickups.mark'] })).toBeInTheDocument()
      expect(calls('PUT /api/pickups/29').map(([, init]) => JSON.parse(String(init!.body)))).toEqual([{ picked_up: true }, { picked_up: false }])
    })

    it('says when a pickup could not be saved', async () => {
      render({ 'PUT /api/pickups/29': () => json(500) }, true)
      const user = userEvent.setup()
      await screen.findByText('Nr. 29')
      await user.click(card(29).getByRole('button', { name: ro['pickups.mark'] }))

      expect(await card(29).findByRole('alert')).toHaveTextContent(ro['production.not_saved'])
      expect(card(29).getByRole('button', { name: ro['pickups.mark'] })).toBeEnabled()
    })

    it('says when nobody comes today', async () => {
      render({ 'GET /api/pickups': () => json(200, { date: '2026-12-21', from: null, to: null, orders: [] }) }, true)
      expect(await screen.findByText(ro['pickups.empty'])).toBeInTheDocument()
      expect(screen.getByText('luni, 21 decembrie')).toBeInTheDocument()
    })
  })
})
