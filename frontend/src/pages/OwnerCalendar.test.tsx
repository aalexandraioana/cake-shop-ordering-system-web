import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { LanguageToggle } from '../i18n'
import { json, mockFetch, renderAt } from '../test/helpers'
import OwnerCalendar from './OwnerCalendar'

// Days in the shape of C-010. Today is Tuesday 9 February 2027 on the server; the order numbers are made up.
type Over = { busy?: boolean; closed?: boolean; no_delivery?: boolean; used?: number[]; capacity?: number[]; deliveries?: number[]; pickups?: number[]; made?: number[] }
const LIMITS = [['cake', 20], ['prajituri', 50], ['saratele', 50], ['bucata', 300]] as const
const iso = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)

function ownerDay(date: string, { used = [], capacity = [], ...over }: Over = {}) {
  return {
    date, busy: false, closed: false, no_delivery: false, deliveries: [], pickups: [], made: [], ...over,
    capacity: LIMITS.map(([category, base], i) => ({ category, used: used[i] ?? 0, capacity: capacity[i] ?? base, default: base })),
  }
}
const SAT = '2027-02-13'
const SUN = '2027-02-14'
/** Valentine's weekend: Saturday is nearly full, Sunday is busy and has 4 deliveries and 2 pickups, all made on Saturday. */
const WEEKEND: Record<string, Over> = {
  [SAT]: { used: [19, 38, 9, 171], deliveries: [1158, 1160], pickups: [1159], made: [1203, 1205, 1207, 1209, 1211, 1214] },
  [SUN]: { busy: true, deliveries: [1203, 1207, 1211, 1214], pickups: [1205, 1209] },
}
/** A month and the 61 days after it, never past the last day that can be changed. */
function calendarBody(month = '2027-02', over: Record<string, Over> = WEEKEND) {
  const [y, m] = month.split('-').map(Number)
  const dates = Array.from({ length: 62 + 31 }, (_, i) => iso(y, m - 1, i + 1)).filter((d) => d <= iso(y, m, 61) && (d <= '2028-02-09' || d.startsWith(month)))
  return { month, today: '2027-02-09', last_date: '2028-02-09', notice_days: 2, busy_notice_days: 4, days: dates.map((d) => ownerDay(d, over[d])) }
}
const loads = (body: object = calendarBody()) => () => json(200, body)
const saves = (...days: ReturnType<typeof ownerDay>[]) => () => json(200, { notice_days: 2, busy_notice_days: 4, days })

/** What a change does to the orders, as the server answers it (plan 17). */
const plans = (over: object = {}) => () => json(200, { moves: [], pickups: [], making: [], no_date: [], collect: [], ...over })
const CAKE = { name: 'Tort de probă', weight_g: 2000, boxes: null, pieces: null }
const option = (date: string, from: string, to: string, answer_until: string) => ({ date, from, to, answer_until })
const TUESDAY = option('2027-02-16', '12:00', '15:00', '2027-02-14')
const FRIDAY = option('2027-02-12', '12:00', '15:00', '2027-02-10')
const THURSDAY = option('2027-02-11', '12:00', '15:00', '2027-02-09')
const moveOf = (order: number, over: object = {}) => ({
  order, fulfilment: 'delivery', zone: 'Sibiu', items: [CAKE], from: SUN, reason: 'no_delivery', date: '2027-02-12', options: [THURSDAY, FRIDAY, TUESDAY], ...over,
})
const PREVIEW = 'POST /api/calendar/preview'
const bodies = (fetchMock: ReturnType<typeof mockFetch>) =>
  fetchMock.mock.calls.filter(([url]) => String(url) === '/api/calendar/preview').map(([, init]) => JSON.parse(String(init?.body)))

function renderCalendar(routes: Parameters<typeof mockFetch>[0] = {}) {
  const fetchMock = mockFetch({ 'GET /api/calendar': loads(), [PREVIEW]: plans(), ...routes })
  renderAt(
    '/calendar',
    <>
      <LanguageToggle />
      <OwnerCalendar />
    </>,
  )
  return fetchMock
}
const puts = (fetchMock: ReturnType<typeof mockFetch>) =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT').map(([, init]) => JSON.parse(String(init?.body)))
const day = (name: string) => screen.findByRole('button', { name: new RegExp(`^${name}(,|$)`) })
const pick = async (name: string) => userEvent.click(await day(name))
const until = (name: string) => userEvent.selectOptions(screen.getByLabelText('Până la'), name)
const box = (name: RegExp) => screen.getByRole('checkbox', { name })
const button = (name: string) => screen.getByRole('button', { name })
const stepper = (name: string) => within(screen.getByRole('group', { name }))
const step = (group: string, way: 'Mai mult' | 'Mai puțin') => userEvent.click(stepper(group).getByRole('button', { name: way }))
/** The box that says what saving would change. */
const effect = () => screen.getByRole('region', { name: 'Ce se schimbă dacă salvezi' })

describe('OwnerCalendar (DS-cake-owner-calendar)', () => {
  it('shows the month from the server: load, marks, today, and past days that cannot be changed', async () => {
    renderCalendar({
      'GET /api/calendar': loads(calendarBody('2027-02', { ...WEEKEND, '2027-02-17': { capacity: [30] }, '2027-02-18': { closed: true }, '2027-02-19': { no_delivery: true } })),
    })

    expect(await day('sâmbătă, 13 februarie')).toHaveAccessibleName('sâmbătă, 13 februarie, torturi 19 din 20')
    expect(screen.getByRole('heading', { level: 1, name: 'Calendar' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'februarie 2027' })).toBeInTheDocument()
    expect(await day('duminică, 14 februarie')).toHaveAccessibleName('duminică, 14 februarie, nu se produce, zi aglomerată')
    expect(await day('miercuri, 17 februarie')).toHaveAccessibleName('miercuri, 17 februarie, torturi 0 din 30, capacitate mărită')
    expect(await day('joi, 18 februarie')).toHaveAccessibleName(/, închis$/)
    expect(await day('vineri, 19 februarie')).toHaveAccessibleName(/, fără livrări$/)
    expect(await day('marți, 9 februarie')).toHaveAccessibleName(/, azi, /)

    const past = await day('luni, 8 februarie')
    expect(past).toHaveAccessibleName(/, a trecut, /)
    expect(past).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(past)
    // Today is the day open at first.
    expect(screen.getByRole('heading', { level: 2, name: 'marți, 9 februarie' })).toBeInTheDocument()
  })

  it('raises the capacity of one day, says what it frees, and saves only what changed', async () => {
    const fetchMock = renderCalendar({ 'PUT /api/calendar': saves(ownerDay(SAT, { ...WEEKEND[SAT], capacity: [25, 50, 50, 325] })) })
    await pick('sâmbătă, 13 februarie')
    expect(screen.getByText('pentru livrările și ridicările de duminică, 14 februarie')).toBeInTheDocument()
    expect(effect()).toHaveTextContent('Nimic, deocamdată.')
    expect(button('Salvează')).toBeDisabled()

    await step('Capacitate, torturi', 'Mai mult')
    await step('Capacitate, la bucată', 'Mai mult')

    expect(stepper('Capacitate, torturi').getByText('25')).toBeInTheDocument()
    expect(screen.getByText('de obicei 20')).toBeInTheDocument()
    expect(effect()).toHaveTextContent('Locuri libere pentru duminică, 14 februarie: torturi 6 (era 1), la bucată 154 (era 129). Comenzile deja plasate rămân cum sunt.')
    expect(puts(fetchMock)).toEqual([])
    await userEvent.click(button('Salvează'))

    expect(puts(fetchMock)).toEqual([
      { days: [{ date: SAT, capacity: { cake: 25, bucata: 325 } }] },
    ])
    // The save button is gone, so the focus goes to what replaced it.
    const done = await screen.findByText('Clienții văd acum calendarul așa.')
    expect(done.closest('[role="status"]')).toHaveFocus()
    expect(await day('sâmbătă, 13 februarie')).toHaveAccessibleName('sâmbătă, 13 februarie, torturi 19 din 25, capacitate mărită')
    expect(screen.queryByRole('button', { name: 'Salvează' })).not.toBeInTheDocument()

    // The next change can be saved again.
    await step('Capacitate, torturi', 'Mai puțin')
    expect(button('Salvează')).toBeEnabled()
    expect(effect()).toHaveTextContent('torturi 1 (era 6)')
  })

  it('steps by 5 cakes or boxes and 25 pieces, from 1 up to double', async () => {
    renderCalendar()
    await pick('sâmbătă, 13 februarie')

    const cakes = stepper('Capacitate, torturi')
    // Below the 19 ordered too: the last ones are then moved (plan 17).
    for (const n of ['15', '10', '5', '1']) {
      await step('Capacitate, torturi', 'Mai puțin')
      expect(cakes.getByText(n)).toBeInTheDocument()
    }
    expect(cakes.getByRole('button', { name: 'Mai puțin' })).toBeDisabled()
    for (let i = 0; i < 4; i++) await step('Capacitate, torturi', 'Mai mult')
    expect(cakes.getByText('20')).toBeInTheDocument()
    for (let i = 0; i < 4; i++) await step('Capacitate, torturi', 'Mai mult')
    expect(cakes.getByText('40')).toBeInTheDocument()
    expect(cakes.getByRole('button', { name: 'Mai mult' })).toBeDisabled()

    await step('Capacitate, platouri și cutii', 'Mai mult')
    expect(stepper('Capacitate, platouri și cutii').getByText('55')).toBeInTheDocument()
    await step('Capacitate, la bucată', 'Mai puțin')
    expect(stepper('Capacitate, la bucată').getByText('275')).toBeInTheDocument()
  })

  it('marks a range busy at once, leaving out its Monday', async () => {
    const fetchMock = renderCalendar({ 'PUT /api/calendar': saves() })
    await pick('vineri, 12 februarie')
    await until('marți, 16 februarie')

    expect(screen.getByRole('heading', { level: 2, name: 'vineri, 12 – marți, 16 februarie' })).toBeInTheDocument()
    expect(screen.getByText('Capacitatea o schimbi pe fiecare zi în parte.')).toBeInTheDocument()
    expect(screen.getByText('Livrări și ridicări în aceste 5 zile')).toBeInTheDocument()
    expect(await day('sâmbătă, 13 februarie')).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(box(/^Zi aglomerată/))

    // Sunday 14 was busy already.
    expect(effect()).toHaveTextContent('Comenzile noi pentru 12 – 13 februarie, 16 februarie cer 4 zile de avans.')
    await userEvent.click(button('Salvează'))
    expect(puts(fetchMock)[0].days).toEqual(['2027-02-12', SAT, '2027-02-16'].map((date) => ({ date, busy: true })))
  })

  it('closes a holiday that goes into the next month', async () => {
    const fetchMock = renderCalendar({ 'GET /api/calendar?month=2027-03': loads(calendarBody('2027-03')), 'PUT /api/calendar': saves() })
    await day('sâmbătă, 13 februarie')
    await userEvent.click(button('Luna următoare'))
    await pick('sâmbătă, 27 martie')
    await until('duminică, 4 aprilie')
    await userEvent.click(box(/^Închis/))

    expect(screen.getByRole('heading', { level: 2, name: 'sâmbătă, 27 martie – duminică, 4 aprilie' })).toBeInTheDocument()
    expect(effect()).toHaveTextContent('27 martie – 4 aprilie: închis, clienții nu mai pot alege aceste zile.')
    await userEvent.click(button('Salvează'))
    const { days } = puts(fetchMock)[0]
    expect([days.length, days[0].date, days.at(-1).date, days.every((d: Over) => d.closed)]).toEqual([9, '2027-03-27', '2027-04-04', true])
  })

  it('a range has at most 62 days', async () => {
    renderCalendar()
    await pick('sâmbătă, 13 februarie')

    const options = within(screen.getByLabelText('Până la')).getAllByRole('option')
    expect(options).toHaveLength(62)
    expect(options[0]).toHaveTextContent('doar această zi')
    expect(options.at(-1)).toHaveTextContent('joi, 15 aprilie')
  })

  it('a closed day also stops the orders made on it, and says so', async () => {
    renderCalendar()
    await pick('miercuri, 17 februarie')
    await userEvent.click(box(/^Închis/))

    expect(effect()).toHaveTextContent('17 februarie: închis, clienții nu mai pot alege această zi. Nu se mai poate comanda nici pentru joi, 18 februarie: s-ar face în ziua închisă.')
  })

  it('a Monday can only be closed, and a Sunday makes nothing', async () => {
    renderCalendar()
    await pick('luni, 15 februarie')
    expect(screen.getByText('Lunea nu sunt livrări sau ridicări.')).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox')).toHaveLength(1)
    expect(box(/^Închis/)).toBeInTheDocument()

    await pick('duminică, 21 februarie')
    expect(screen.getByText('Duminica nu se produce: lunea nu sunt livrări sau ridicări.')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Capacitate, torturi' })).not.toBeInTheDocument()
  })

  it('a Monday that is closed only stops the production', async () => {
    renderCalendar()
    await pick('luni, 15 februarie')
    await userEvent.click(box(/^Închis/))
    expect(effect()).toHaveTextContent('15 februarie: închis, nu se produce. Nu se mai poate comanda nici pentru marți, 16 februarie: s-ar face în ziua închisă.')
  })

  it('says when a day opened again still cannot be ordered for', async () => {
    const holiday = Object.fromEntries(['2027-02-17', '2027-02-18', '2027-02-19', '2027-02-20'].map((d) => [d, { closed: true }]))
    renderCalendar({ 'GET /api/calendar': loads(calendarBody('2027-02', holiday)) })
    await pick('vineri, 19 februarie')
    await until('sâmbătă, 20 februarie')
    await userEvent.click(box(/^Închis/))

    expect(effect()).toHaveTextContent('19 – 20 februarie: deschis din nou. Pentru vineri, 19 februarie tot nu se poate comanda: s-ar face joi, 18 februarie, când e închis. Comenzile')
  })

  it('promises no free places for a day customers cannot order for', async () => {
    renderCalendar({ 'GET /api/calendar': loads(calendarBody('2027-02', { '2027-02-18': { closed: true } })) })
    // Tomorrow is inside the 2 days of notice.
    await pick('marți, 9 februarie')
    await step('Capacitate, torturi', 'Mai mult')
    expect(effect()).toHaveTextContent('Capacitatea se schimbă, dar pentru miercuri, 10 februarie nu se poate comanda.')
    expect(effect()).not.toHaveTextContent('Locuri libere')
    await userEvent.click(button('Renunță la modificări'))

    // Made on a closed day, or due on one.
    for (const [made, due] of [['miercuri, 17 februarie', 'joi, 18 februarie'], ['joi, 18 februarie', 'vineri, 19 februarie']]) {
      await pick(made)
      await step('Capacitate, torturi', 'Mai mult')
      expect(effect()).toHaveTextContent(`Capacitatea se schimbă, dar pentru ${due} nu se poate comanda.`)
      await userEvent.click(button('Renunță la modificări'))
    }

    // The longer notice counts for a busy day: 12 February is 3 days ahead.
    await pick('vineri, 12 februarie')
    await userEvent.click(box(/^Zi aglomerată/))
    await pick('joi, 11 februarie')
    await step('Capacitate, torturi', 'Mai mult')
    expect(effect()).toHaveTextContent('Capacitatea se schimbă, dar pentru vineri, 12 februarie nu se poate comanda.')
  })

  it('a closed day says nothing about its other marks', async () => {
    renderCalendar({ 'GET /api/calendar': loads(calendarBody('2027-02', { '2027-02-24': { closed: true } })) })
    await pick('miercuri, 17 februarie')
    await userEvent.click(box(/^Zi aglomerată/))
    await userEvent.click(box(/^Fără livrări/))
    await userEvent.click(box(/^Închis/))
    expect(effect()).not.toHaveTextContent('ridicarea')
    expect(effect()).not.toHaveTextContent('de avans')
    expect(effect()).toHaveTextContent('17 februarie: închis, clienții nu mai pot alege această zi.')
    await userEvent.click(button('Renunță la modificări'))

    await pick('miercuri, 24 februarie')
    await userEvent.click(box(/^Fără livrări/))
    expect(effect()).toHaveTextContent('24 februarie: închis, așa că pentru clienți nu se schimbă nimic.')
    expect(button('Salvează')).toBeEnabled()
  })

  it('a range with only some days marked says so, and one click marks them all', async () => {
    renderCalendar({ 'GET /api/calendar': loads(calendarBody('2027-02', { '2027-02-18': { closed: true } })) })
    await pick('miercuri, 17 februarie')
    expect(box(/^Închis/)).not.toBePartiallyChecked()
    await until('vineri, 19 februarie')
    expect(box(/^Închis/)).toBePartiallyChecked()
    expect(box(/^Zi aglomerată/)).not.toBePartiallyChecked()

    await userEvent.click(box(/^Închis/))
    expect(box(/^Închis/)).toBeChecked()
    expect(box(/^Închis/)).not.toBePartiallyChecked()
  })

  // --- plan 17: the orders that no longer fit (D-024, Q-023) ---

  it('shows where each delivery would go when the deliveries stop, and saves it as shown', async () => {
    const waiting = [
      { order: 1203, name: 'Ana Probă', phone: '0722 000 000', from: SUN, date: '2027-02-11', answer_until: '2027-02-09' },
      { order: 1207, name: 'Ion Probă', phone: '0733 000 000', from: SUN, date: '2027-02-12', answer_until: '2027-02-10' },
    ]
    const fetchMock = renderCalendar({
      [PREVIEW]: plans({ moves: [moveOf(1203, { date: '2027-02-11' }), moveOf(1207, { zone: null, items: [CAKE, { ...CAKE, name: 'Prăjituri de probă', weight_g: null, boxes: 2 }] })] }),
      'PUT /api/calendar': () => json(200, { notice_days: 2, busy_notice_days: 4, days: [ownerDay(SUN, { busy: true, no_delivery: true, pickups: [1205, 1209] })], waiting }),
    })
    await pick('duminică, 14 februarie')
    expect(screen.queryByRole('region', { name: /^Așteaptă răspuns/ })).not.toBeInTheDocument()
    await userEvent.click(box(/^Fără livrări/))

    expect(await within(effect()).findByRole('heading', { level: 4, name: 'duminică, 14 februarie' })).toBeInTheDocument()
    expect(bodies(fetchMock)).toEqual([{ days: [{ date: SUN, no_delivery: true }] }])
    expect(effect()).toHaveTextContent('14 februarie: clienții pot alege doar ridicarea. 2 comenzi trebuie mutate. Le propunem cea mai apropiată zi liberă, pe care o poți schimba.')
    expect(effect()).not.toHaveTextContent('rămân cum sunt')
    const [first, second] = within(effect()).getAllByRole('listitem')
    expect(first).toHaveTextContent('Nr. 1203 · Livrare, SibiuTort de probă, 2,0 kg')
    expect(first).toHaveTextContent('Răspunsul clientului: până azi, la miezul nopții')
    expect(second).toHaveTextContent('Nr. 1207 · LivrareTort de probă, 2,0 kg · Prăjituri de probă, 2 cutii')
    expect(second).toHaveTextContent('Răspunsul clientului: până miercuri, 10 februarie, inclusiv')
    expect(within(second).getByLabelText('Ziua propusă, comanda 1207')).toHaveDisplayValue('vineri, 12 februarie, 12:00 – 15:00')
    expect(effect()).toHaveTextContent('Fără răspuns până la termen, comanda se anulează.')

    await userEvent.click(button('Salvează și trimite 2 propuneri'))

    expect(puts(fetchMock)).toEqual([{ days: [{ date: SUN, no_delivery: true }], moves: [{ order: 1203, date: '2027-02-11' }, { order: 1207, date: '2027-02-12' }] }])
    const done = await screen.findByText('Am trimis 2 propuneri. Le vezi la „Așteaptă răspuns” până răspunde fiecare client.')
    expect(done.closest('[role="status"]')).toHaveFocus()
    expect(within(effect()).queryByRole('listitem')).not.toBeInTheDocument()
    const list = within(screen.getByRole('region', { name: 'Așteaptă răspuns (2)' })).getAllByRole('listitem')
    expect(list[0]).toHaveTextContent('Nr. 1203 · Ana Probă0722 000 000duminică, 14 februarie → joi, 11 februariePână azi, la miezul nopții. Fără răspuns, comanda se anulează.')
    expect(within(list[1]).getByRole('link', { name: 'Sună clientul comenzii 1207' })).toHaveAttribute('href', 'tel:0733000000')
  })

  it('who still has to answer is there from the start', async () => {
    renderCalendar({ 'GET /api/calendar': loads({ ...calendarBody(), waiting: [{ order: 7, name: 'Ana Probă', phone: '0722 000 000', from: SUN, date: '2027-02-16', answer_until: '2027-02-14' }] }) })
    expect(await screen.findByRole('region', { name: 'Așteaptă răspuns (1)' })).toHaveTextContent('Până duminică, 14 februarie, inclusiv.')
  })

  it('the owner changes a proposed day, and the others are asked for again around it', async () => {
    const answers = [plans({ moves: [moveOf(1203), moveOf(1207, { date: '2027-02-16' })] }), plans({ moves: [moveOf(1203, { date: '2027-02-16' }), moveOf(1207)] })]
    const fetchMock = renderCalendar({ [PREVIEW]: () => answers.shift()!(), 'PUT /api/calendar': () => json(200, { notice_days: 2, busy_notice_days: 4, days: [], waiting: [] }) })
    await pick('duminică, 14 februarie')
    await userEvent.click(box(/^Fără livrări/))
    const select = await screen.findByLabelText('Ziua propusă, comanda 1203')
    await userEvent.selectOptions(select, 'marți, 16 februarie, 12:00 – 15:00')

    await waitFor(() => expect(screen.getByLabelText('Ziua propusă, comanda 1207')).toHaveValue('2027-02-12'))
    expect(bodies(fetchMock)[1]).toEqual({ days: [{ date: SUN, no_delivery: true }], moves: [{ order: 1203, date: '2027-02-16' }] })
    expect(screen.getByLabelText('Ziua propusă, comanda 1203')).toHaveFocus()
    expect(within(effect()).getAllByRole('listitem')[0]).toHaveTextContent('Răspunsul clientului: până duminică, 14 februarie, inclusiv')
    await userEvent.click(button('Salvează și trimite 2 propuneri'))
    expect(puts(fetchMock)[0].moves).toEqual([{ order: 1203, date: '2027-02-16' }, { order: 1207, date: '2027-02-12' }])
  })

  it('a lowered capacity moves the orders placed last', async () => {
    const fetchMock = renderCalendar({ [PREVIEW]: plans({ moves: [moveOf(1214, { reason: 'capacity', fulfilment: 'pickup', zone: null })] }), 'PUT /api/calendar': saves() })
    await pick('sâmbătă, 13 februarie')
    await step('Capacitate, torturi', 'Mai puțin')

    expect(await within(effect()).findByRole('listitem')).toHaveTextContent('Nr. 1214 · Ridicare')
    expect(effect()).toHaveTextContent('O comandă pentru duminică, 14 februarie nu mai încape: cea plasată ultima. Îi propunem cea mai apropiată zi liberă, pe care o poți schimba.')
    expect(effect()).not.toHaveTextContent('Locuri libere')
    expect(await day('sâmbătă, 13 februarie')).toHaveAccessibleName('sâmbătă, 13 februarie, torturi 19 din 15, peste capacitate')
    await userEvent.click(button('Salvează și trimite o propunere'))
    expect(puts(fetchMock)[0].days).toEqual([{ date: SAT, capacity: { cake: 15 } }])
  })

  it('quick changes in a row ask the server once more when they stop, not once each', async () => {
    const fetchMock = renderCalendar({ [PREVIEW]: plans({ moves: [moveOf(1214, { reason: 'capacity', fulfilment: 'pickup', zone: null })] }) })
    await pick('sâmbătă, 13 februarie')
    await step('Capacitate, torturi', 'Mai puțin')
    await step('Capacitate, torturi', 'Mai puțin')
    await step('Capacitate, torturi', 'Mai puțin')

    await waitFor(() => expect(bodies(fetchMock)).toHaveLength(2))
    expect(bodies(fetchMock)[1]).toEqual({ days: [{ date: SAT, capacity: { cake: 5 } }] })
    expect(await within(effect()).findByRole('listitem')).toHaveTextContent('Nr. 1214 · Ridicare')
    expect(bodies(fetchMock)).toHaveLength(2)
  })

  it('a day already over its capacity shows its orders as soon as it is chosen, and they can be sent without another change', async () => {
    const over = { '2027-02-19': { used: [40], capacity: [25] } }
    const moves = Array.from({ length: 20 }, (_, i) => moveOf(1300 + i, { from: '2027-02-20', reason: 'capacity' }))
    const fetchMock = renderCalendar({ 'GET /api/calendar': loads(calendarBody('2027-02', over)), [PREVIEW]: plans({ moves }), 'PUT /api/calendar': saves(ownerDay('2027-02-19', { used: [25], capacity: [25] })) })
    await day('sâmbătă, 13 februarie')
    expect(bodies(fetchMock)).toEqual([])
    await pick('vineri, 19 februarie')

    expect(await within(effect()).findAllByRole('listitem')).toHaveLength(20)
    expect(effect()).toHaveTextContent('20 de comenzi pentru sâmbătă, 20 februarie nu mai încap: cele plasate ultimele.')
    expect(button('Renunță la modificări')).toBeDisabled()
    await userEvent.click(button('Trimite 20 de propuneri'))
    expect(puts(fetchMock)[0]).toMatchObject({ days: [{ date: '2027-02-19' }], moves: expect.arrayContaining([{ order: 1300, date: '2027-02-12' }]) })
    expect(await screen.findByText(/^Am trimis 20 de propuneri\./)).toBeInTheDocument()
  })

  it('deliveries already being made become pickups the same day', async () => {
    const instead = (order: number) => ({ order, fulfilment: 'delivery', zone: 'Sibiu', items: [CAKE], date: '2027-02-10', from: '10:00', to: '18:00' })
    const fetchMock = renderCalendar({
      'GET /api/calendar': loads(calendarBody('2027-02', { '2027-02-10': { deliveries: [1190, 1191] } })),
      [PREVIEW]: plans({ pickups: [instead(1190), instead(1191)] }), 'PUT /api/calendar': saves(),
    })
    await pick('miercuri, 10 februarie')
    await userEvent.click(box(/^Fără livrări/))

    expect(await within(effect()).findAllByRole('listitem')).toHaveLength(2)
    expect(effect()).toHaveTextContent('2 livrări sunt deja în lucru, așa că devin ridicări în aceeași zi.')
    expect(effect()).toHaveTextContent('Ridicare de la cofetărie, 10:00 – 18:00')
    expect(effect()).toHaveTextContent('primesc un email; nu trebuie să răspundă.')
    await userEvent.click(button('Salvează și anunță 2 clienți'))
    expect(puts(fetchMock)).toEqual([{ days: [{ date: '2027-02-10', no_delivery: true }], pickups: [1190, 1191] }])
    expect(await screen.findByText('Am anunțat 2 clienți: comenzile se ridică de la cofetărie.')).toBeInTheDocument()
  })

  it('proposals and pickups together are counted as emails', async () => {
    renderCalendar({ [PREVIEW]: plans({ moves: [moveOf(1203)], pickups: [{ order: 1190, fulfilment: 'delivery', zone: null, items: [CAKE], date: '2027-02-10', from: '10:00', to: '18:00' }] }) })
    await pick('duminică, 14 februarie')
    await userEvent.click(box(/^Fără livrări/))
    expect(await screen.findByRole('button', { name: 'Salvează și trimite 2 emailuri' })).toBeEnabled()
  })

  it('a day whose orders are already being made cannot be closed', async () => {
    renderCalendar({ [PREVIEW]: plans({ moves: [moveOf(1250)], making: [{ order: 1190, date: '2027-02-10' }, { order: 1192, date: '2027-02-10' }] }) })
    await pick('miercuri, 10 februarie')
    await userEvent.click(box(/^Închis/))

    const alert = await within(effect()).findByRole('alert')
    expect(alert).toHaveTextContent('Nu se poate salva2 comenzi sunt deja în lucru, așa că nu poți închide ziua.Pentru miercuri, 10 februarienr. 1190, 1192')
    expect(within(effect()).queryByRole('listitem')).not.toBeInTheDocument()
    expect(button('Salvează')).toBeDisabled()
  })

  it('an order without any free day is named, with what to do', async () => {
    renderCalendar({ [PREVIEW]: plans({ no_date: [{ order: 1214, date: SUN }] }) })
    await pick('duminică, 14 februarie')
    await userEvent.click(box(/^Fără livrări/))

    expect(await within(effect()).findByRole('alert')).toHaveTextContent(
      'Pentru o comandă nu mai e nicio zi liberă în următoarele 60 de zile. Vorbește cu clientul înainte să schimbi ziua.Fără altă zi liberănr. 1214')
    expect(button('Salvează')).toBeDisabled()
  })

  it.each([
    [{ orders: 2, date: '2027-02-09' }, '2 comenzi gata de ridicare azi se mai pot ridica joi, 11 februarie, în loc de miercuri. Clienții primesc un email.'],
    [{ orders: 1, date: '2027-02-07' }, 'O comandă gata de ridicare se mai poate ridica joi, 11 februarie, în loc de miercuri. Clientul primește un email.'],
  ])('says who is told of a new last day to collect their order (%o)', async (group, text) => {
    renderCalendar({ [PREVIEW]: plans({ collect: [{ ...group, was: '2027-02-10', until: '2027-02-11' }] }) })
    await pick('miercuri, 10 februarie')
    await userEvent.click(box(/^Închis/))
    await waitFor(() => expect(effect()).toHaveTextContent(text))
    expect(effect()).not.toHaveTextContent('rămân cum sunt')
    expect(button('Salvează')).toBeEnabled()
  })

  it('while the free days are looked for nothing can be saved; when that fails it can be tried again', async () => {
    let answer: (r: Response) => void = () => {}
    const answers = [() => new Promise<Response>((r) => (answer = r)), plans({ moves: [moveOf(1203)] })]
    renderCalendar({ [PREVIEW]: () => answers.shift()!() })
    await pick('duminică, 14 februarie')
    await userEvent.click(box(/^Fără livrări/))

    expect(within(effect()).getByRole('status')).toHaveTextContent('Căutăm zile libere pentru comenzile acestea…')
    expect(button('Salvează')).toBeDisabled()
    answer(json(500, {}))
    const alert = await within(effect()).findByRole('alert')
    expect(alert).toHaveTextContent('Nu am putut căuta zile libere pentru comenzile acestea.')
    expect(button('Salvează')).toBeDisabled()
    await userEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    expect(await screen.findByRole('button', { name: 'Salvează și trimite o propunere' })).toBeEnabled()
    expect(within(effect()).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('an order placed meanwhile: nothing is saved, and the new list is there to be checked', async () => {
    const now = { moves: [moveOf(1203), moveOf(1230)], pickups: [], making: [], no_date: [], collect: [] }
    const answers = [() => json(409, { message: 'has_orders', days: [ownerDay(SUN, { busy: true, deliveries: [1203, 1230] })], ...now }), saves()]
    const fetchMock = renderCalendar({ [PREVIEW]: plans({ moves: [moveOf(1203)] }), 'PUT /api/calendar': () => answers.shift()!() })
    await pick('duminică, 14 februarie')
    await userEvent.click(box(/^Fără livrări/))
    await userEvent.click(await screen.findByRole('button', { name: 'Salvează și trimite o propunere' }))

    const alert = await within(effect()).findByRole('alert')
    expect(alert).toHaveTextContent('Nu am salvat încăÎntre timp s-au schimbat comenzile. Am refăcut lista: verific-o și salvează din nou.')
    expect(alert).toHaveFocus()
    expect(box(/^Fără livrări/)).toBeChecked()
    expect(bodies(fetchMock)).toHaveLength(1)
    await userEvent.click(button('Salvează și trimite 2 propuneri'))
    expect(puts(fetchMock)[1].moves.map((m: { order: number }) => m.order)).toEqual([1203, 1230])
    expect(await screen.findByText(/^Am trimis 2 propuneri/)).toBeInTheDocument()
  })

  it('an order placed meanwhile on a day that had none shows its proposal', async () => {
    renderCalendar({
      'PUT /api/calendar': () => json(409, { message: 'has_orders', days: [ownerDay('2027-02-17', { deliveries: [1400] })], moves: [moveOf(1400, { from: '2027-02-17' })], pickups: [], making: [], no_date: [], collect: [] }),
      [PREVIEW]: plans({ moves: [moveOf(1400, { from: '2027-02-17' })] }),
    })
    await pick('miercuri, 17 februarie')
    await userEvent.click(box(/^Fără livrări/))
    await userEvent.click(button('Salvează'))

    expect(await within(effect()).findByRole('alert')).toHaveTextContent('Nu am salvat încă')
    expect(within(effect()).getByRole('listitem')).toHaveTextContent('Nr. 1400')
  })

  it('stopping the deliveries of a day that has only pickups asks for nothing', async () => {
    const fetchMock = renderCalendar({ 'GET /api/calendar': loads(calendarBody('2027-02', { '2027-02-18': { pickups: [1302] } })) })
    await pick('joi, 18 februarie')
    await userEvent.click(box(/^Fără livrări/))
    expect(effect()).toHaveTextContent('18 februarie: clienții pot alege doar ridicarea. Comenzile deja plasate rămân cum sunt.')
    expect(button('Salvează')).toBeEnabled()
    expect(bodies(fetchMock)).toEqual([])
  })

  it('keeps the changes when saving fails, and saves them on the next try', async () => {
    const answers = [() => json(500, {}), saves(ownerDay('2027-02-17', { busy: true }))]
    const fetchMock = renderCalendar({ 'PUT /api/calendar': () => answers.shift()!() })
    await pick('miercuri, 17 februarie')
    await userEvent.click(box(/^Zi aglomerată/))
    await userEvent.click(button('Salvează'))

    const alert = await within(effect()).findByRole('alert')
    expect(alert).toHaveTextContent('Nu am putut salva')
    expect(alert).toHaveTextContent('Modificările tale sunt încă aici.')
    expect(box(/^Zi aglomerată/)).toBeChecked()
    expect(button('Salvează')).toHaveFocus()

    await userEvent.click(button('Salvează'))
    expect(await screen.findByText('Clienții văd acum calendarul așa.')).toBeInTheDocument()
    expect(puts(fetchMock)).toHaveLength(2)
  })

  it('shows that it is saving, and sends it once', async () => {
    const fetchMock = renderCalendar({ 'PUT /api/calendar': () => new Promise<Response>(() => {}) })
    await pick('miercuri, 17 februarie')
    await userEvent.click(box(/^Zi aglomerată/))
    await userEvent.dblClick(button('Salvează'))

    expect(button('Se salvează…')).toBeDisabled()
    expect(button('Renunță la modificări')).toBeDisabled()
    // Nothing can be changed under a save on its way.
    expect(box(/^Zi aglomerată/)).toBeDisabled()
    expect(puts(fetchMock)).toHaveLength(1)
  })

  it('gives up all the changes', async () => {
    renderCalendar()
    await pick('miercuri, 17 februarie')
    await userEvent.click(box(/^Zi aglomerată/))
    await step('Zile de avans, zile obișnuite', 'Mai mult')
    await userEvent.click(button('Renunță la modificări'))

    expect(box(/^Zi aglomerată/)).not.toBeChecked()
    expect(stepper('Zile de avans, zile obișnuite').getByText('2')).toBeInTheDocument()
    expect(effect()).toHaveTextContent('Nimic, deocamdată.')
    expect(screen.getByRole('heading', { level: 2, name: 'miercuri, 17 februarie' })).toHaveFocus()
  })

  it('changes the notice, between 1 and 60 days, without any day', async () => {
    const fetchMock = renderCalendar({ 'PUT /api/calendar': () => json(200, { notice_days: 1, busy_notice_days: 5, days: [] }) })
    await day('sâmbătă, 13 februarie')
    await step('Zile de avans, zile obișnuite', 'Mai puțin')
    await step('Zile de avans, zile aglomerate', 'Mai mult')

    expect(stepper('Zile de avans, zile obișnuite').getByRole('button', { name: 'Mai puțin' })).toBeDisabled()
    expect(screen.getByText('Comenzile noi cer 5 zile de avans în loc de 1.')).toBeInTheDocument()
    expect(effect()).toHaveTextContent('Comenzile noi cer o zi de avans (era 2). Pentru zilele aglomerate, comenzile noi cer 5 zile de avans (era 4).')
    await userEvent.click(button('Salvează'))
    expect(puts(fetchMock)).toEqual([{ notice_days: 1, busy_notice_days: 5, days: [] }])
    await screen.findByText('Clienții văd acum calendarul așa.')
  })

  it('keeps the changes of one day while another is opened, and saves them together', async () => {
    const fetchMock = renderCalendar({ 'PUT /api/calendar': saves() })
    await pick('joi, 18 februarie')
    await userEvent.click(box(/^Zi aglomerată/))
    await pick('miercuri, 17 februarie')
    expect(box(/^Zi aglomerată/)).not.toBeChecked()
    await userEvent.click(box(/^Fără livrări/))
    await userEvent.click(button('Salvează'))

    expect(puts(fetchMock)[0].days.map((d: { date: string }) => d.date)).toEqual(['2027-02-17', '2027-02-18'])
  })

  it('more than 62 changed days must be saved in turns', async () => {
    renderCalendar({ 'GET /api/calendar': loads(calendarBody('2027-02', {})) })
    await pick('sâmbătă, 13 februarie')
    await until('joi, 15 aprilie')
    await userEvent.click(box(/^Închis/))
    expect(button('Salvează')).toBeEnabled()

    await pick('miercuri, 10 februarie')
    await userEvent.click(box(/^Zi aglomerată/))
    expect(within(effect()).getByRole('alert')).toHaveTextContent('Poți salva cel mult 62 de zile odată.')
    expect(button('Salvează')).toBeDisabled()
  })

  it('goes through the months, from this one to the one a year ahead', async () => {
    const fetchMock = renderCalendar({
      'GET /api/calendar?month=2027-03': loads(calendarBody('2027-03')),
      'GET /api/calendar?month=2027-02': loads(),
    })
    await day('sâmbătă, 13 februarie')
    expect(button('Luna anterioară')).toBeDisabled()

    await userEvent.click(button('Luna următoare'))
    expect(await screen.findByRole('heading', { level: 2, name: 'martie 2027' })).toBeInTheDocument()
    expect(await day('luni, 1 martie')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/calendar?month=2027-03', expect.anything())
    await userEvent.click(button('Luna anterioară'))
    expect(await screen.findByRole('heading', { level: 2, name: 'februarie 2027' })).toBeInTheDocument()
  })

  it('stops at the last month, whose days after a year cannot be changed', async () => {
    renderCalendar({ 'GET /api/calendar': loads({ ...calendarBody('2027-02'), last_date: '2027-02-20' }) })

    expect(await day('duminică, 21 februarie')).toHaveAttribute('aria-disabled', 'true')
    expect(button('Luna următoare')).toBeDisabled()
    await pick('vineri, 19 februarie')
    expect(within(screen.getByLabelText('Până la')).getAllByRole('option')).toHaveLength(2)
  })

  it('a month that could not be asked for again is shown as it was loaded, and a range stays within it', async () => {
    renderCalendar({ 'GET /api/calendar?month=2027-03': () => json(500, {}) })
    await day('sâmbătă, 13 februarie')
    await userEvent.click(button('Luna următoare'))
    await pick('miercuri, 31 martie')

    const options = within(screen.getByLabelText('Până la')).getAllByRole('option')
    expect(options.at(-1)).toHaveTextContent('vineri, 30 aprilie')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('asks again for a month that was on its way while the calendar was saved', async () => {
    const february = calendarBody()
    let answer: (response: Response) => void = () => {}
    const march = [() => new Promise<Response>((resolve) => (answer = resolve)), loads(calendarBody('2027-03'))]
    renderCalendar({
      'GET /api/calendar': loads({ ...february, days: february.days.slice(0, 28) }),
      'GET /api/calendar?month=2027-03': () => march.shift()!(),
      'PUT /api/calendar': saves(ownerDay('2027-02-17', { busy: true })),
    })
    await pick('miercuri, 17 februarie')
    await userEvent.click(box(/^Zi aglomerată/))
    await userEvent.click(button('Luna următoare'))
    await userEvent.click(button('Salvează'))
    await screen.findByText('Clienții văd acum calendarul așa.')
    answer(json(200, calendarBody('2027-03')))

    expect(await day('luni, 1 martie')).toBeInTheDocument()
    expect(march).toHaveLength(0)
  })

  it.each([
    [419, 'Sesiunea a expirat.'],
    [401, 'Nu mai ești autentificat.'],
  ])('a session that ended (%i) does not promise that the changes are kept', async (status, text) => {
    renderCalendar({ 'PUT /api/calendar': () => json(status, {}) })
    await day('sâmbătă, 13 februarie')
    await userEvent.click(box(/^Zi aglomerată/))
    await userEvent.click(button('Salvează'))

    const alert = await within(effect()).findByRole('alert')
    expect(alert).toHaveTextContent(text)
    expect(alert).toHaveTextContent('Modificările nesalvate se pierd la reîncărcare.')
    expect(alert).not.toHaveTextContent('încă aici')
  })

  it('open since yesterday, it says to reload the page', async () => {
    renderCalendar({ 'PUT /api/calendar': () => json(422, { message: 'invalid', errors: { 'days.0.date': ['invalid'] } }) })
    await day('sâmbătă, 13 februarie')
    await userEvent.click(box(/^Zi aglomerată/))
    await userEvent.click(button('Salvează'))

    expect(await within(effect()).findByRole('alert')).toHaveTextContent('Calendarul e deschis de ieri. Reîncarcă pagina și încearcă din nou.')
  })

  it('shows that it is loading, and an error with a way to try again', async () => {
    const answers = [() => json(500, {}), loads()]
    renderCalendar({ 'GET /api/calendar': () => answers.shift()!() })

    expect(screen.getByRole('status')).toHaveTextContent('Se încarcă…')
    expect(await screen.findByRole('alert')).toHaveTextContent('Nu am putut încărca calendarul.')
    expect(screen.queryByLabelText('Până la')).not.toBeInTheDocument()
    await userEvent.click(button('Încearcă din nou'))

    expect(await day('sâmbătă, 13 februarie')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('works from the keyboard', async () => {
    vi.stubGlobal('innerWidth', 1440)
    renderCalendar()
    const wednesday = await day('miercuri, 17 februarie')
    wednesday.focus()
    await userEvent.keyboard('{Enter}')

    expect(wednesday).toHaveAttribute('aria-pressed', 'true')
    expect(wednesday).toHaveFocus()
    box(/^Zi aglomerată/).focus()
    await userEvent.keyboard(' ')
    expect(box(/^Zi aglomerată/)).toBeChecked()
  })

  it('on a small screen a chosen day brings its settings into view', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    renderCalendar()
    vi.stubGlobal('innerWidth', 390)
    await pick('miercuri, 17 februarie')
    expect(scroll).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { level: 2, name: 'miercuri, 17 februarie' })).toHaveFocus()
    vi.stubGlobal('innerWidth', 1440)
    await pick('joi, 18 februarie')
    expect(scroll).toHaveBeenCalledTimes(1)
    expect(await day('joi, 18 februarie')).toHaveFocus()
    scroll.mockRestore()
  })

  it('speaks English', async () => {
    const effect_en = () => screen.getByRole('region', { name: 'What changes if you save' })
    renderCalendar({ [PREVIEW]: plans({ moves: [moveOf(1203, { reason: 'closed' })] }) })
    await day('sâmbătă, 13 februarie')
    await userEvent.click(button('English'))
    await userEvent.click(screen.getByRole('button', { name: /^Saturday 13 February/ }))
    await userEvent.click(screen.getByRole('checkbox', { name: /^Closed/ }))

    expect(screen.getByRole('heading', { level: 2, name: 'Saturday 13 February' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Save and send 1 proposal' })).toBeEnabled()
    expect(effect_en()).toHaveTextContent('1 order must be moved. We propose the nearest free day, which you can change.')
  })
})
