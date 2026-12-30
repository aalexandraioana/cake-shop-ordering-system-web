import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { LanguageToggle } from '../i18n'
import { json, mockFetch, renderAt } from '../test/helpers'
import Reports from './Reports'

// A month in the shape of C-011, with made-up products and counts. Today is 9 February 2027 on the server.
const LIMITS = [['cake', 20], ['prajituri', 50], ['saratele', 50], ['bucata', 300]] as const
const dayOf = (date: string, used: number[], cake = 20) => ({
  date, capacity: LIMITS.map(([category, base], i) => ({ category, used: used[i], capacity: category === 'cake' ? cake : base })),
})
const quantity = (over: object) => ({ weight_g: null, boxes: null, pieces: null, ...over })
const NO_DELIVERIES = { on_time: 0, late: 0, early: 0, failed: 0, unmarked: 0 }

function reportBody(month = '2027-02', over: object = {}) {
  return {
    month, first_month: '2026-02', last_month: '2027-04',
    products: [
      { id: 7, name: 'Tort de probă', orders: 31, ...quantity({ weight_g: 68500 }) },
      { id: 8, name: 'Prăjituri de probă', orders: 19, ...quantity({ boxes: 27 }) },
      { id: 9, name: 'Bucată de probă', orders: 1, ...quantity({ pieces: 12 }) },
    ],
    load: [dayOf(`${month}-05`, [14, 31, 7, 126]), dayOf(`${month}-06`, [20, 43, 10, 180])],
    deliveries: { on_time: 46, late: 3, early: 1, failed: 2, unmarked: 0 },
    ...over,
  }
}
const EMPTY = { products: [], load: [], deliveries: NO_DELIVERIES }
const loads = (month?: string, over?: object) => () => json(200, reportBody(month, over))

function renderReports(routes: Parameters<typeof mockFetch>[0] = {}) {
  const fetchMock = mockFetch({ 'GET /api/reports': loads(), ...routes })
  renderAt(
    '/rapoarte',
    <>
      <LanguageToggle />
      <Reports />
    </>,
  )
  return fetchMock
}

const section = (name: string) => screen.findByRole('region', { name })
const rows = async (name: string) =>
  within(await section(name)).getAllByRole<HTMLTableRowElement>('row').map((row) => Array.from(row.cells, (cell) => cell.textContent))
/** What is counted beside the share, by its name. */
const counts = async () => {
  const list = await section('Livrări la timp')
  return Object.fromEntries(within(list).getAllByRole('term').map((term, i) => [term.textContent, within(list).getAllByRole('definition')[i].textContent]))
}
const arrow = (name: 'Luna anterioară' | 'Luna următoare') => screen.getByRole('button', { name })

describe('Reports (DS-cake-reports)', () => {
  it('shows the orders and the quantity of each product, in the order the server gives', async () => {
    renderReports()

    expect(await rows('Comenzi pe produs')).toEqual([
      ['Produs', 'Comenzi', 'Cantitate'],
      ['Tort de probă', '31', '68,5 kg'],
      ['Prăjituri de probă', '19', '27 de cutii'],
      ['Bucată de probă', '1', '12 bucăți'],
    ])
    expect(screen.getByRole('heading', { level: 2, name: 'februarie 2027' })).toBeInTheDocument()
  })

  it('shows each production day against its limits, a full and an over-full one marked', async () => {
    renderReports({ 'GET /api/reports': loads('2027-02', { load: [dayOf('2027-02-05', [14, 31, 7, 126]), dayOf('2027-02-06', [20, 43, 10, 300]), dayOf('2027-02-08', [18, 0, 0, 0], 15)] }) })

    expect(await rows('Încărcare pe zi')).toEqual([
      ['Zi', 'Torturi', 'Platouri și cutii', 'Sărățele', 'La bucată'],
      [expect.stringMatching(/^vin\.?,? 5$/), '14 / 20', '31 / 50', '7 / 50', '126 / 300'],
      [expect.stringMatching(/^sâm\.?,? 6$/), '20 / 20', '43 / 50', '10 / 50', '300 / 300'],
      [expect.stringMatching(/^lun\.?,? 8$/), '18 / 15', '0 / 50', '0 / 50', '0 / 300'],
    ])
    expect(screen.getByRole('cell', { name: '14 / 20' })).not.toHaveClass('full', 'over')
    expect(screen.getByRole('cell', { name: '20 / 20' })).toHaveClass('full')
    expect(screen.getByRole('cell', { name: '18 / 15' })).toHaveClass('over')
  })

  it('gives the share of the deliveries made that arrived in the window, the failed and unmarked ones beside it', async () => {
    renderReports({ 'GET /api/reports': loads('2027-02', { deliveries: { on_time: 46, late: 3, early: 1, failed: 2, unmarked: 4 } }) })

    const deliveries = within(await section('Livrări la timp'))
    expect(deliveries.getByText('92%')).toBeInTheDocument()
    expect(deliveries.getByText('46 din 50 de livrări făcute au ajuns în interval')).toBeInTheDocument()
    expect(await counts()).toEqual({ 'Mai târziu': '3', 'Mai devreme': '1', Nelivrate: '2', 'Nemarcate de curier': '4' })
  })

  it.each([
    [{ on_time: 1, late: 0 }, '100%', '1 din 1 livrare făcută a ajuns în interval'],
    [{ on_time: 1, late: 2 }, '33%', '1 din 3 livrări făcute a ajuns în interval'],
    // Never rounded up: 100% means every one of them.
    [{ on_time: 199, late: 1 }, '99%', '199 din 200 de livrări făcute au ajuns în interval'],
  ])('words the share for %o', async (some, share, sentence) => {
    renderReports({ 'GET /api/reports': loads('2027-02', { deliveries: { ...NO_DELIVERIES, ...some } }) })

    expect(await screen.findByText(sentence)).toBeInTheDocument()
    expect(screen.getByText(share)).toBeInTheDocument()
  })

  it('has no share when no delivery was made, and still says which ones failed or were not marked', async () => {
    renderReports({ 'GET /api/reports': loads('2027-02', { deliveries: { ...NO_DELIVERIES, failed: 1, unmarked: 2 } }) })

    expect(await screen.findByText('Nicio livrare făcută în această lună.')).toBeInTheDocument()
    expect(screen.queryByText(/%/)).not.toBeInTheDocument()
    expect(await counts()).toEqual({ 'Mai târziu': '0', 'Mai devreme': '0', Nelivrate: '1', 'Nemarcate de curier': '2' })
  })

  it('says in each report that a month is empty', async () => {
    renderReports({ 'GET /api/reports': loads('2027-02', EMPTY) })

    expect(await screen.findByText('Nicio comandă pentru această lună.')).toBeInTheDocument()
    expect(screen.getByText('Nicio livrare făcută în această lună.')).toBeInTheDocument()
    expect(screen.getByText('Nimic de produs în această lună.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('term')).not.toBeInTheDocument()
  })

  it('goes to another month with the arrows, across the year, and stops at both ends', async () => {
    renderReports({
      'GET /api/reports': loads('2027-01', { first_month: '2026-12', last_month: '2027-02' }),
      'GET /api/reports?month=2026-12': loads('2026-12', { ...EMPTY, first_month: '2026-12', last_month: '2027-02' }),
      'GET /api/reports?month=2027-01': loads('2027-01', { first_month: '2026-12', last_month: '2027-02' }),
      'GET /api/reports?month=2027-02': loads('2027-02', { first_month: '2026-12', last_month: '2027-02' }),
    })
    await screen.findByText('Tort de probă')

    await userEvent.click(arrow('Luna anterioară'))
    expect(await screen.findByText('Nicio comandă pentru această lună.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'decembrie 2026' })).toBeInTheDocument()
    expect(arrow('Luna anterioară')).toBeDisabled()

    await userEvent.click(arrow('Luna următoare'))
    await userEvent.click(arrow('Luna următoare'))
    expect(await screen.findByRole('heading', { level: 2, name: 'februarie 2027' })).toBeInTheDocument()
    expect(await screen.findByText('Tort de probă')).toBeInTheDocument()
    expect(arrow('Luna următoare')).toBeDisabled()
    expect(arrow('Luna anterioară')).toBeEnabled()
  })

  it('never shows the answer for a month that was left', async () => {
    let answerMarch: (response: Response) => void = () => {}
    renderReports({
      'GET /api/reports?month=2027-03': () => new Promise<Response>((resolve) => (answerMarch = resolve)),
      'GET /api/reports?month=2027-04': loads('2027-04', { products: [{ id: 1, name: 'Tort de aprilie', orders: 2, ...quantity({ weight_g: 4000 }) }] }),
    })
    await screen.findByText('Tort de probă')

    await userEvent.click(arrow('Luna următoare'))
    expect(screen.getByRole('status')).toHaveTextContent('Se încarcă…')
    expect(screen.queryByText('Tort de probă')).not.toBeInTheDocument()
    await userEvent.click(arrow('Luna următoare'))
    expect(await screen.findByText('Tort de aprilie')).toBeInTheDocument()

    answerMarch(json(200, reportBody('2027-03')))
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'aprilie 2027' })).toBeInTheDocument())
    expect(screen.getByText('Tort de aprilie')).toBeInTheDocument()
    expect(screen.queryByText('Tort de probă')).not.toBeInTheDocument()
  })

  it('says when the reports could not be loaded, and loads them again', async () => {
    let calls = 0
    renderReports({ 'GET /api/reports': () => (++calls === 1 ? json(500) : json(200, reportBody())) })

    expect(await screen.findByRole('alert')).toHaveTextContent('Nu am putut încărca rapoartele.')
    await userEvent.click(screen.getByRole('button', { name: 'Încearcă din nou' }))

    expect(await screen.findByText('Tort de probă')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('is in English too, the product names as the owner typed them (D-030)', async () => {
    renderReports()
    await screen.findByText('Tort de probă')

    await userEvent.click(screen.getByRole('button', { name: 'English' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Reports' })).toBeInTheDocument()
    expect((await rows('Orders per product')).slice(0, 2)).toEqual([['Product', 'Orders', 'Quantity'], ['Tort de probă', '31', '68.5 kg']])
    expect(screen.getByRole('rowheader', { name: 'Tort de probă' })).toHaveAttribute('lang', 'ro')
    expect(screen.getByText('46 of 50 deliveries made arrived in the window')).toBeInTheDocument()
    expect(await section('Load per day')).toBeInTheDocument()
  })
})
