import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MyOrder, OrderStatus } from '../api'
import { en } from '../i18n/en'
import { ro } from '../i18n/ro'
import { json, mockFetch, renderAt } from '../test/helpers'
import MyOrders from './MyOrders'

const cake = { name: 'Tort de test', weight_g: 2000, boxes: null, message: 'La mulți ani!', figurines: true, notes: 'Fără nuci.', photo: true, estimate: '285.00' }
const box = { name: 'Ecler de test', weight_g: null, boxes: 2, message: null, figurines: false, notes: null, photo: false, estimate: '108.00' }
const order: MyOrder = {
  id: 128, status: 'confirmed', fulfilment: 'delivery', fulfilment_date: '2026-12-24', from: '12:00', to: '15:00', pickup_until: '18:00',
  address: 'Strada de probă 1, Sibiu', phone: '0722 000 000', recipient_name: 'Ana', estimate: '393.00',
  finished: false, can_change: true, change_until: '2026-12-22', items: [cake, box],
}
const late: MyOrder = { ...order, id: 127, fulfilment: 'pickup', fulfilment_date: '2026-12-22', from: '10:00', to: '18:00', address: null, recipient_name: null, can_change: false, change_until: '2026-12-20', items: [box] }
const old: MyOrder = { ...late, id: 112, status: 'picked_up', finished: true, fulfilment_date: '2026-11-21' }
const cancelled: MyOrder = { ...order, status: 'cancelled', finished: true, can_change: false }

type Answer = () => Response | Promise<Response>
function render(orders: MyOrder[] | Answer = [late, order, old], cancel?: Answer) {
  const fetchMock = mockFetch({
    'GET /api/orders': typeof orders === 'function' ? orders : () => json(200, { orders }),
    ...(cancel ? { 'POST /api/orders/128/cancel': cancel } : {}),
  })
  renderAt('/comenzile-mele', <MyOrders />)
  return (key: string) => fetchMock.mock.calls.filter(([url, init]) => `${init?.method ?? 'GET'} ${String(url)}` === key)
}
const card = (n: number) => within(screen.getByText(`Nr. ${n}`).closest<HTMLElement>('li')!)
async function openCancel() {
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Anulează comanda 128' }))
  return { user, dialog: within(screen.getByRole('dialog', { name: ro['orders.cancel_title'] })) }
}

describe('MyOrders (DS-cake-my-orders)', () => {
  beforeEach(() => {
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')) }
  })

  it('shows an order to come in full, and until when it can be cancelled', async () => {
    render()
    expect(await screen.findByRole('heading', { level: 3, name: 'joi, 24 decembrie' })).toBeInTheDocument()
    const c = card(128)
    expect(c.getByText('Livrare, 12:00 – 15:00')).toBeInTheDocument()
    expect(c.getByText(ro['status.confirmed'])).toBeInTheDocument()
    expect(c.getByText('Tort de test').parentElement).toHaveTextContent('Tort de test, 2,0 kg')
    expect(c.getByText('mesaj: „La mulți ani!” · figurine sau design special · cu fotografie · observații: Fără nuci.')).toBeInTheDocument()
    expect(c.getByText('Ecler de test').parentElement).toHaveTextContent('Ecler de test, 2 cutii')
    expect(c.getByText('108,00 lei')).toBeInTheDocument()
    for (const text of ['Strada de probă 1, Sibiu', '0722 000 000', 'Ana', '≈ 393,00 lei']) expect(c.getByText(text)).toBeInTheDocument()
    expect(c.getByText('O poți modifica sau anula până marți, 22 decembrie, inclusiv.')).toBeInTheDocument()
  })

  it('says when it is too late, and offers nothing', async () => {
    render()
    await screen.findByText('Nr. 127')
    expect(card(127).getByText('Nu se mai poate modifica sau anula: a fost posibil până duminică, 20 decembrie, inclusiv.')).toBeInTheDocument()
    expect(card(127).queryByRole('button')).not.toBeInTheDocument()
    expect(card(127).getByText(ro['checkout.shop'])).toBeInTheDocument()
    expect(card(127).queryByText(ro['checkout.recipient'])).not.toBeInTheDocument()
  })

  it('offers to change an order in the checkout, only while it can be changed', async () => {
    render()
    expect(await screen.findByRole('link', { name: 'Modifică comanda 128' })).toHaveAttribute('href', '/comanda?modifica=128')
    expect(screen.getAllByRole('link', { name: /Modifică/ })).toHaveLength(1)
  })

  it('keeps finished orders apart, one line each', async () => {
    render()
    const finished = within(await screen.findByRole('region', { name: ro['orders.finished'] }))
    expect(finished.getByText('sâmbătă, 21 noiembrie')).toBeInTheDocument()
    expect(finished.getByText(ro['status.picked_up'])).toBeInTheDocument()
    expect(finished.queryByText('Nr. 128')).not.toBeInTheDocument()
    expect(finished.queryByRole('button', { name: /Anulează/ })).not.toBeInTheDocument()
  })

  it.each<[OrderStatus, string]>([
    ['in_production', 'O pregătim cu o zi înainte.'],
    ['on_the_way', 'Curierul e pe drum spre tine.'],
    ['ready_for_pickup', 'Te așteptăm la cofetărie până la 18:00.'],
    ['unfulfilled', 'Livrarea nu a reușit. O poți ridica astăzi de la cofetărie, până la 18:00.'],
    ['waiting_for_customer', 'Ziua aleasă nu mai e posibilă; ți-am propus alta.'],
  ])('says in words what %s means (D-020)', async (status, text) => {
    render([{ ...order, status, can_change: false }])
    expect(await screen.findByText(ro[`status.${status}`])).toBeInTheDocument()
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.queryByText(/Nu se mai poate modifica sau anula/)).not.toBeInTheDocument()
  })

  // Plan 14 (D-020): an order ready for pickup waits one more open day, then it is "Neridicată".
  it.each<[string, MyOrder['collect'], string]>([
    ['still today', { date: '2026-12-23', until: '18:00', today: true }, 'O mai poți ridica astăzi, până la 18:00.'],
    ['closed today', { date: '2026-12-29', until: '18:00', today: false }, 'Astăzi e închis. O mai poți ridica marți, 29 decembrie, până la 18:00.'],
  ])('says until when an order not collected on its day can still be, %s', async (_, collect, text) => {
    render([{ ...late, status: 'ready_for_pickup', collect }])
    expect(await screen.findByText(ro['status.ready_for_pickup'])).toBeInTheDocument()
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.queryByText(/Te așteptăm la cofetărie/)).not.toBeInTheDocument()
  })

  // The two others: the clock was off all that day.
  it.each<OrderStatus>(['ready_for_pickup', 'in_production', 'confirmed'])('calls an order nobody collected "Neridicată" among the finished ones (%s)', async (status) => {
    render([{ ...old, fulfilment: 'pickup', status }])
    const finished = within(await screen.findByRole('region', { name: ro['orders.finished'] }))
    expect(finished.getByText('Neridicată')).toBeInTheDocument()
    expect(finished.queryByText(ro[`status.${status}`])).not.toBeInTheDocument()
  })

  it('invites to the catalog when there are no orders', async () => {
    render([])
    expect(await screen.findByText(ro['orders.empty'])).toBeInTheDocument()
    expect(screen.getByRole('link', { name: ro['checkout.empty_link'] })).toHaveAttribute('href', '/catalog')
    expect(screen.queryByRole('region', { name: ro['orders.next'] })).not.toBeInTheDocument()
  })

  it('shows the loading state, then an error that can be tried again', async () => {
    let tries = 0
    render(() => (++tries === 1 ? json(500) : json(200, { orders: [order] })))
    expect(screen.getByRole('status')).toHaveTextContent(ro['app.loading'])
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(ro['orders.load_error'])
    await userEvent.setup().click(within(alert).getByRole('button', { name: ro['catalog.retry'] }))
    expect(await screen.findByText('Nr. 128')).toBeInTheDocument()
  })

  it('asks before cancelling; keeping the order sends nothing', async () => {
    const calls = render()
    const { user, dialog } = await openCancel()
    expect(dialog.getByText(/Comanda nr\. 128, pentru joi, 24 decembrie\./)).toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: ro['orders.keep'] }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(calls('POST /api/orders/128/cancel')).toHaveLength(0)
  })

  it('cancels once, says so, and moves the order to the finished ones', async () => {
    let answer: (r: Response) => void = () => {}
    const calls = render(undefined, () => new Promise<Response>((r) => (answer = r)))
    const { user, dialog } = await openCancel()
    await user.click(dialog.getByRole('button', { name: ro['orders.cancel'] }))
    expect(dialog.getByRole('button', { name: ro['orders.cancelling'] })).toBeDisabled()
    expect(dialog.getByRole('button', { name: ro['orders.keep'] })).toBeDisabled()
    answer(json(200, cancelled))

    const notice = await screen.findByRole('status')
    expect(notice).toHaveTextContent('Comanda nr. 128 e anulată')
    expect(notice).toHaveFocus()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const finished = within(screen.getByRole('region', { name: ro['orders.finished'] }))
    expect(finished.getAllByText(/^Nr\. /).map((e) => e.textContent)).toEqual(['Nr. 128', 'Nr. 112'])
    expect(calls('POST /api/orders/128/cancel')).toHaveLength(1)
  })

  it.each<[string, Answer, string, string]>([
    ['the answer was lost', () => Promise.reject(new TypeError('network')), ro['orders.cancel_no_answer_title'], ro['orders.cancel_no_answer_text']],
    ['the server gave the proxy no answer', () => json(502), ro['orders.cancel_no_answer_title'], ro['orders.cancel_no_answer_text']],
    ['the server failed', () => json(500), ro['orders.cancel_error_title'], ro['error.server']],
    ['the session expired', () => json(419), ro['orders.cancel_error_title'], ro['error.session_expired']],
  ])('says what is known when %s, and lets them try again', async (_, first, title, text) => {
    let tries = 0
    render(undefined, () => (++tries === 1 ? first() : json(200, cancelled)))
    const { user, dialog } = await openCancel()
    await user.click(dialog.getByRole('button', { name: ro['orders.cancel'] }))
    const alert = await dialog.findByRole('alert')
    expect(alert).toHaveTextContent(title)
    expect(alert).toHaveTextContent(text)
    await user.click(dialog.getByRole('button', { name: ro['orders.cancel'] }))
    expect(await screen.findByRole('status')).toHaveTextContent('Comanda nr. 128 e anulată')
  })

  it('says when the deadline passed meanwhile, and reloads the orders', async () => {
    let tries = 0
    render(
      () => json(200, { orders: [++tries === 1 ? order : { ...order, can_change: false }] }),
      () => json(409, { message: 'too_late' }),
    )
    const { user, dialog } = await openCancel()
    await user.click(dialog.getByRole('button', { name: ro['orders.cancel'] }))
    expect(await dialog.findByRole('alert')).toHaveTextContent(ro['orders.cancel_late_title'])
    expect(dialog.queryByRole('button', { name: ro['orders.cancel'] })).not.toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: ro['orders.close'] }))
    await waitFor(() => expect(card(128).queryByRole('button')).not.toBeInTheDocument())
    expect(card(128).getByText(/Nu se mai poate modifica sau anula/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  // --- plan 17: another day proposed (D-020, D-024), a pickup instead of a delivery (Q-023) ---

  /** Order 128, for Thursday 24, proposed for Wednesday 23. */
  const proposed: MyOrder = {
    ...order, status: 'waiting_for_customer', fulfilment_date: '2026-12-23', change_until: '2026-12-21',
    proposal: { date: '2026-12-24', from: '12:00', to: '15:00', reason: 'no_delivery' },
  }
  const accepted: MyOrder = { ...order, fulfilment_date: '2026-12-23', change_until: '2026-12-21' }
  const ACCEPT = 'POST /api/orders/128/accept'
  function renderProposal(answer: Answer, orders: Answer = () => json(200, { orders: [late, proposed, old] })) {
    const fetchMock = mockFetch({ 'GET /api/orders': orders, [ACCEPT]: answer })
    renderAt('/comenzile-mele', <MyOrders />)
    return () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/accept')).map(([, init]) => JSON.parse(String(init?.body)))
  }
  const acceptButton = () => screen.findByRole('button', { name: 'Accept ziua propusă pentru comanda 128' })

  it('shows the day that is gone, the one proposed, until when to answer, and the three answers', async () => {
    render([proposed])
    await screen.findByText('Nr. 128')
    const c = card(128)
    expect(c.getByRole('heading', { level: 3, name: 'joi, 24 decembrie' })).toBeInTheDocument()
    expect(c.getByText('Livrare, 12:00 – 15:00')).toBeInTheDocument()
    expect(c.getByText('În această zi nu mai putem livra. Îți propunem altă zi.')).toBeInTheDocument()
    expect(c.getByText('miercuri, 23 decembrie, 12:00 – 15:00')).toBeInTheDocument()
    expect(c.getByText('Răspunde până luni, 21 decembrie, inclusiv. Fără răspuns, comanda se anulează.')).toBeInTheDocument()
    expect(await acceptButton()).toBeEnabled()
    expect(c.getByRole('link', { name: 'Altă zi sau ridicare, comanda 128' })).toHaveAttribute('href', '/comanda?modifica=128')
    expect(c.getByRole('button', { name: 'Anulează comanda 128' })).toBeInTheDocument()
    expect(c.queryByText(/O poți modifica sau anula/)).not.toBeInTheDocument()
  })

  it.each(['closed', 'capacity'] as const)('a day the shop cannot make the order for (%s) offers only another day', async (reason) => {
    render([{ ...proposed, proposal: { ...proposed.proposal!, reason } }])
    expect(await screen.findByText('Pentru această zi nu mai putem pregăti comanda. Îți propunem altă zi.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Altă zi, comanda 128' })).toBeInTheDocument()
  })

  it('on the last day to answer it says until midnight', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T22:30:00Z') }) // already the 21st in the shop
    try {
      render([proposed])
      expect(await screen.findByText('Răspunde până azi, la miezul nopții. Fără răspuns, comanda se anulează.')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('once the deadline has passed, the answers are gone', async () => {
    render([{ ...proposed, can_change: false }])
    await screen.findByText('Nr. 128')
    expect(card(128).queryByRole('button')).not.toBeInTheDocument()
    expect(card(128).queryByRole('link')).not.toBeInTheDocument()
  })

  it('accepts the day shown, once, and says the order is confirmed', async () => {
    let answer: (r: Response) => void = () => {}
    const sent = renderProposal(() => new Promise<Response>((r) => (answer = r)))
    await userEvent.click(await acceptButton())
    expect(await acceptButton()).toHaveTextContent('Se trimite…')
    expect(await acceptButton()).toBeDisabled()
    expect(card(128).getByRole('button', { name: 'Anulează comanda 128' })).toBeDisabled()
    answer(json(200, accepted))

    const notice = await screen.findByRole('status')
    expect(notice).toHaveTextContent('Comanda nr. 128 e confirmatăO pregătim pentru miercuri, 23 decembrie. Ți-am trimis și un email.')
    expect(notice).toHaveFocus()
    expect(sent()).toEqual([{ date: '2026-12-23' }])
    expect(card(128).getByRole('heading', { level: 3, name: 'miercuri, 23 decembrie' })).toBeInTheDocument()
    expect(card(128).getByText(ro['status.confirmed'])).toBeInTheDocument()
  })

  it.each<[string, Answer, string]>([
    ['the answer was lost', () => Promise.reject(new TypeError('network')), 'Nu am primit răspunsS-ar putea ca acceptarea să fi reușit.'],
    ['the server failed', () => json(500), 'Ziua nu s-a acceptat'],
  ])('says what is known when %s, and lets them try again', async (_, first, text) => {
    let tries = 0
    renderProposal(() => (++tries === 1 ? first() : json(200, accepted)))
    await userEvent.click(await acceptButton())
    expect(await card(128).findByRole('alert')).toHaveTextContent(text)
    expect(await acceptButton()).toHaveFocus()
    await userEvent.click(await acceptButton())
    expect(await screen.findByRole('status')).toHaveTextContent('Comanda nr. 128 e confirmată')
  })

  it.each([
    ['too_late', { ...cancelled, unanswered: true }, 'Nu se mai poate acceptaTermenul pentru comanda nr. 128 a trecut între timp. O vezi la „Încheiate”.'],
    ['changed', { ...proposed, fulfilment_date: '2026-12-29' }, 'Ziua propusă s-a schimbatÎntre timp ți-am propus altă zi pentru comanda nr. 128. O vezi mai jos.'],
  ])('when it can no longer be accepted (%s) it says why and loads the orders again', async (message, now, text) => {
    let tries = 0
    renderProposal(() => json(409, { message }), () => json(200, { orders: [++tries === 1 ? proposed : now] }))
    await userEvent.click(await acceptButton())
    const notice = await screen.findByRole('status')
    expect(notice).toHaveTextContent(text)
    expect(notice).toHaveFocus()
    await waitFor(() => expect(tries).toBe(2))
  })

  it('an order cancelled without an answer says so among the finished ones', async () => {
    render([{ ...cancelled, unanswered: true }, old])
    const finished = within(await screen.findByRole('region', { name: ro['orders.finished'] }))
    expect(finished.getByText('Nu am primit un răspuns la ziua propusă, așa că am anulat comanda. Nu ai nimic de plătit.')).toBeInTheDocument()
  })

  it.each<OrderStatus>(['confirmed', 'in_production', 'ready_for_pickup'])('a delivery that became a pickup says where it waits (%s)', async (status) => {
    render([{ ...late, status, pickup_instead: true }])
    expect(await screen.findByText('De ridicat')).toBeInTheDocument()
    expect(screen.getByText('În această zi nu putem livra. Comanda ta te așteaptă la cofetărie.')).toBeInTheDocument()
    expect(screen.queryByText(/Nu se mai poate modifica/)).not.toBeInTheDocument()
  })

  it('marks product names as Romanian, not the amounts (D-030)', async () => {
    render()
    await screen.findByText('Nr. 128')
    expect(card(128).getByText('Tort de test')).toHaveAttribute('lang', 'ro')
    expect(card(128).getByText('Tort de test').parentElement).toHaveTextContent('Tort de test, 2,0 kg')
  })

  it('names the cancel button with the words it shows, in both languages', () => {
    for (const texts of [ro, en]) expect(texts['orders.cancel_label'].startsWith(texts['orders.cancel'])).toBe(true)
  })
})
