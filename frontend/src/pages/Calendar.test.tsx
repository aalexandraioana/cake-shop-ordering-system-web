import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ro } from '../i18n/ro'
import { renderWithLang, sampleDays } from '../test/helpers'
import Calendar from './Calendar'

function renderCalendar(props: Partial<Parameters<typeof Calendar>[0]> = {}) {
  const onPick = vi.fn()
  renderWithLang(<Calendar days={sampleDays()} waiting={false} fulfilment="delivery" picked={null} onPick={onPick} {...props} />)
  return onPick
}

const day = (name: RegExp) => screen.getByRole('button', { name })

describe('Calendar (DS-cake-checkout, D-041)', () => {
  it('lets only the days without a reason be picked', async () => {
    const onPick = renderCalendar()
    const user = userEvent.setup()

    await user.click(day(/^miercuri, 23 decembrie/))
    expect(onPick).toHaveBeenCalledWith('2026-12-23')

    for (const name of [/^sâmbătă, 26 decembrie/, /^marți, 22 decembrie/, /^luni, 28 decembrie/, /^sâmbătă, 19 decembrie/]) {
      expect(day(name)).toHaveAttribute('aria-disabled', 'true')
      await user.click(day(name))
    }
    expect(onPick).toHaveBeenCalledTimes(1)
  })

  it('says in words why a day cannot be picked (D-041)', () => {
    renderCalendar()

    expect(day(/^sâmbătă, 26 decembrie/)).toHaveTextContent('26' + ro['calendar.full'])
    expect(day(/^joi, 31 decembrie/)).toHaveTextContent('31' + ro['calendar.closed'])
    expect(day(/^luni, 28 decembrie/)).toHaveTextContent('28' + ro['calendar.closed'])
    expect(day(/^joi, 24 decembrie/)).toHaveTextContent('24' + ro['calendar.no_delivery'])
    expect(day(/^duminică, 27 decembrie/)).toHaveTextContent('27' + ro['calendar.no_delivery'])
    // Too soon or too far: only struck through, the reason in the accessible name.
    expect(day(/^marți, 22 decembrie/)).toHaveTextContent(/^22$/)
    expect(day(/^marți, 22 decembrie/)).toHaveAccessibleName(`marți, 22 decembrie, ${ro['calendar.too_soon']}`)
    expect(day(/^sâmbătă, 19 decembrie/)).toHaveAccessibleName(`sâmbătă, 19 decembrie, ${ro['calendar.too_soon']}`)
    expect(day(/^miercuri, 23 decembrie/)).toHaveAccessibleName(`miercuri, 23 decembrie, ${ro['calendar.available']}`)
    expect(screen.getByText(ro['calendar.legend_no_delivery'])).toBeInTheDocument()
  })

  it('shows the picked day with its window, or the shop hours for a pickup', () => {
    renderCalendar({ picked: '2026-12-23' })
    expect(day(/^miercuri, 23 decembrie/)).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('miercuri, 23 decembrie, 12:00 – 15:00')).toBeInTheDocument()
    expect(screen.getByText(ro['checkout.delivery'], { selector: '.when .label' })).toBeInTheDocument()
  })

  it('shows the pickup hours for a pickup', () => {
    renderCalendar({ fulfilment: 'pickup', days: sampleDays('pickup'), picked: '2026-12-24' })
    expect(screen.getByText('joi, 24 decembrie, 10:00 – 18:00')).toBeInTheDocument()
    expect(screen.getByText(ro['checkout.pickup'], { selector: '.when .label' })).toBeInTheDocument()
  })

  it('asks for a day while none is picked', () => {
    renderCalendar()
    expect(screen.getByText(ro['calendar.pick'])).toBeInTheDocument()
  })

  it('says so when no day is possible', () => {
    renderCalendar({ days: sampleDays('delivery', () => 'full') })

    expect(screen.getByRole('alert')).toHaveTextContent(ro['calendar.none_title'])
    expect(screen.queryByText(ro['calendar.pick'])).not.toBeInTheDocument()
  })

  it('waits for the days', () => {
    renderCalendar({ days: null, waiting: true })
    expect(screen.getByRole('status')).toHaveTextContent(ro['calendar.wait'])
  })

  it('moves between the first and the last month of the 60 days', async () => {
    renderCalendar()
    const user = userEvent.setup()
    const prev = screen.getByRole('button', { name: ro['calendar.prev'] })
    const next = screen.getByRole('button', { name: ro['calendar.next'] })

    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('decembrie 2026')
    expect(prev).toBeDisabled()
    await user.click(next)
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('ianuarie 2027')
    await user.click(next)
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('februarie 2027')
    expect(next).toBeDisabled()
    // 19 February is the 60th day; the 20th is too far.
    expect(day(/^sâmbătă, 20 februarie/)).toHaveAccessibleName(`sâmbătă, 20 februarie, ${ro['calendar.too_far']}`)
  })
})
