import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ro } from '../i18n/ro'
import { courier, owner, renderAt } from '../test/helpers'
import AppHeader from './AppHeader'

describe('AppHeader', () => {
  it('opens and closes the mobile menu, which lists the links and the account', async () => {
    renderAt('/productie', <AppHeader user={owner} onLogout={vi.fn()} />)
    const user = userEvent.setup()
    const button = screen.getByRole('button', { name: ro['nav.menu'] })

    expect(button).toHaveAttribute('aria-expanded', 'false')
    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const panel = document.getElementById(button.getAttribute('aria-controls')!)!
    expect(panel).toBeVisible()
    expect(within(panel).getAllByRole('link').map((a) => a.textContent)).toEqual([
      ro['nav.production'],
      ro['nav.calendar'],
      ro['nav.reports'],
    ])
    expect(within(panel).getByRole('button', { name: ro['account.logout'] })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(panel).not.toBeVisible()
    expect(button).toHaveFocus()
  })

  it('closes the mobile menu when a link in it is followed', async () => {
    renderAt('/productie', <AppHeader user={owner} onLogout={vi.fn()} />)
    const user = userEvent.setup()
    const button = screen.getByRole('button', { name: ro['nav.menu'] })

    await user.click(button)
    const panel = document.getElementById(button.getAttribute('aria-controls')!)!
    await user.click(within(panel).getByRole('link', { name: ro['nav.calendar'] }))

    expect(window.location.pathname).toBe('/calendar')
    expect(button).toHaveAttribute('aria-expanded', 'false')
  })

  it('opens the account menu with the keyboard and closes it with Escape, returning the focus', async () => {
    renderAt('/productie', <AppHeader user={owner} onLogout={vi.fn()} />)
    const user = userEvent.setup()
    const button = screen.getByRole('button', { name: ro['account.label'] })

    button.focus()
    await user.keyboard('{Enter}')
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: ro['account.logout'] })).toBeVisible()

    await user.keyboard('{Escape}')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
  })

  it("links the logo to the user's start page", () => {
    renderAt('/productie', <AppHeader user={owner} onLogout={vi.fn()} />)

    expect(screen.getByRole('link', { name: ro['nav.home'] })).toHaveAttribute('href', '/productie')
  })

  it('gives the courier no nav and no menu button, only the account', () => {
    renderAt('/traseu', <AppHeader user={courier} onLogout={vi.fn()} />)

    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: ro['nav.menu'] })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: ro['account.short'] })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: ro['nav.home'] })).toHaveAttribute('href', '/traseu')
  })
})
