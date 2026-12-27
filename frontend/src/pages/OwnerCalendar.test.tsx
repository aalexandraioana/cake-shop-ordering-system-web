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
const loads = (body = calendarBody()) => () => json(200, body)
const saves = (...days: ReturnType<typeof ownerDay>[]) => () => json(200, { notice_days: 2, busy_notice_days: 4, days })

function renderCalendar(routes: Parameters<typeof mockFetch>[0] = {}) {
  const fetchMock = mockFetch({ 'GET /api/calendar': loads(), ...routes })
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

  it('steps by 5 cakes or boxes and 25 pieces, from what is ordered up to double', async () => {
    renderCalendar()
    await pick('sâmbătă, 13 februarie')

    const cakes = stepper('Capacitate, torturi')
    await step('Capacitate, torturi', 'Mai puțin')
    expect(cakes.getByText('19')).toBeInTheDocument()
    expect(cakes.getByRole('button', { name: 'Mai puțin' })).toBeDisabled()
    await step('Capacitate, torturi', 'Mai mult')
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

  it('closing one day and stopping the deliveries of another are refused in two sentences', async () => {
    renderCalendar({ 'GET /api/calendar': loads(calendarBody('2027-02', { '2027-02-17': { pickups: [1300] }, '2027-02-23': { deliveries: [1301, 1302] } })) })
    await pick('miercuri, 17 februarie')
    await userEvent.click(box(/^Închis/))
    await pick('marți, 23 februarie')
    await userEvent.click(box(/^Fără livrări/))

    const alert = within(effect()).getByRole('alert')
    expect(alert).toHaveTextContent('O comandă deja plasată are nevoie de această zi, așa că nu o poți închide.')
    expect(alert).toHaveTextContent('2 comenzi deja plasate au nevoie de livrare în această zi, așa că nu poți opri livrările.')
  })

  it('says at once which orders keep a day from being closed, and cannot save', async () => {
    renderCalendar()
    await pick('sâmbătă, 13 februarie')
    await userEvent.click(box(/^Închis/))

    const alert = within(effect()).getByRole('alert')
    expect(alert).toHaveTextContent('Nu se poate salva')
    expect(alert).toHaveTextContent('9 comenzi deja plasate au nevoie de această zi, așa că nu o poți închide.')
    expect(alert).toHaveTextContent('De livrat sau de ridicat sâmbătă, 13 februarienr. 1158, 1159, 1160')
    expect(alert).toHaveTextContent('Pregătite sâmbătă, 13 februarie, pentru duminică, 14 februarienr. 1203, 1205, 1207, 1209, 1211, 1214')
    expect(button('Salvează')).toBeDisabled()

    // With Sunday closed too, its orders are named once.
    await until('duminică, 14 februarie')
    await userEvent.click(box(/^Închis/))
    expect(alert).toHaveTextContent('9 comenzi deja plasate au nevoie de aceste zile, așa că nu le poți închide.')
    expect(alert).toHaveTextContent('De livrat sau de ridicat duminică, 14 februarienr. 1203, 1205, 1207, 1209, 1211, 1214')
    expect(alert).not.toHaveTextContent('Pregătite')
  })

  it('only deliveries keep the deliveries of a day from being stopped', async () => {
    renderCalendar({ 'GET /api/calendar': loads(calendarBody('2027-02', { '2027-02-17': { deliveries: [1300], pickups: [1301] }, '2027-02-18': { pickups: [1302] } })) })
    await pick('miercuri, 17 februarie')
    await userEvent.click(box(/^Fără livrări/))
    expect(within(effect()).getByRole('alert')).toHaveTextContent('O comandă deja plasată are nevoie de livrare în această zi, așa că nu poți opri livrările.De livrat miercuri, 17 februarienr. 1300')
    await userEvent.click(box(/^Fără livrări/))
    expect(within(effect()).queryByRole('alert')).not.toBeInTheDocument()

    await pick('joi, 18 februarie')
    await userEvent.click(box(/^Fără livrări/))
    expect(effect()).toHaveTextContent('18 februarie: clienții pot alege doar ridicarea.')
    expect(button('Salvează')).toBeEnabled()
  })

  it('an order placed meanwhile: nothing is saved, its number appears, and the changes stay', async () => {
    renderCalendar({ 'PUT /api/calendar': () => json(409, { message: 'has_orders', days: [ownerDay('2027-02-17', { deliveries: [1400] })] }) })
    await pick('miercuri, 17 februarie')
    await userEvent.click(box(/^Închis/))
    await userEvent.click(button('Salvează'))

    expect(await within(effect()).findByRole('alert')).toHaveTextContent('O comandă deja plasată are nevoie de această zi, așa că nu o poți închide.De livrat sau de ridicat miercuri, 17 februarienr. 1400')
    expect(box(/^Închis/)).toBeChecked()
    expect(button('Salvează')).toBeDisabled()
  })

  it('an order placed meanwhile over a lowered capacity says how much is ordered now', async () => {
    renderCalendar({ 'PUT /api/calendar': () => json(409, { message: 'has_orders', days: [ownerDay('2027-02-17', { used: [18] })] }) })
    await pick('miercuri, 17 februarie')
    await step('Capacitate, torturi', 'Mai puțin')
    await userEvent.click(button('Salvează'))

    const alert = await within(effect()).findByRole('alert')
    expect(alert).toHaveTextContent('Nu se poate salvaCapacitatea nu poate coborî sub cât e deja comandat.miercuri, 17 februarietorturi: 18 comandate')
    // Raised back to 20, as it was: nothing is left to save or to refuse.
    await step('Capacitate, torturi', 'Mai mult')
    expect(within(effect()).queryByRole('alert')).not.toBeInTheDocument()
    expect(effect()).toHaveTextContent('Nimic, deocamdată.')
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
    renderCalendar()
    await day('sâmbătă, 13 februarie')
    await userEvent.click(button('English'))
    await userEvent.click(screen.getByRole('button', { name: /^Saturday 13 February/ }))
    await userEvent.click(screen.getByRole('checkbox', { name: /^Closed/ }))

    expect(screen.getByRole('heading', { level: 2, name: 'Saturday 13 February' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('9 orders already placed need this day, so you cannot close it.'))
  })
})
