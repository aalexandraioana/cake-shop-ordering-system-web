import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Login from '../pages/Login'
import { renderAt } from '../test/helpers'
import { en } from './en'
import { ro } from './ro'

describe('language toggle', () => {
  it('starts in Romanian and switches every visible text to English', async () => {
    renderAt('/autentificare', <Login onLogin={vi.fn()} />)
    expect(document.documentElement.lang).toBe('ro')
    expect(screen.getByRole('heading', { name: ro['login.title'] })).toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: 'English' }))

    expect(document.documentElement.lang).toBe('en')
    expect(screen.getByRole('heading', { name: en['login.title'] })).toBeInTheDocument()
    expect(screen.getByLabelText(en['login.email'])).toBeInTheDocument()
    expect(screen.getByLabelText(en['login.password'])).toBeInTheDocument()
    expect(screen.getByRole('button', { name: en['login.submit'] })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('remembers the choice across reloads', async () => {
    const first = renderAt('/autentificare', <Login onLogin={vi.fn()} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'English' }))
    first.unmount()

    renderAt('/autentificare', <Login onLogin={vi.fn()} />)

    expect(screen.getByRole('heading', { name: en['login.title'] })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
  })

  it('translates the welcome word, the lead line and the shop name', async () => {
    renderAt('/autentificare', <Login onLogin={vi.fn()} />)
    expect(screen.getByText(ro['login.lead'])).toBeInTheDocument()
    expect(screen.getAllByText(ro['app.title']).length).toBeGreaterThan(0)

    await userEvent.setup().click(screen.getByRole('button', { name: 'English' }))

    expect(screen.getByText(en['login.welcome'])).toBeInTheDocument()
    expect(screen.getByText(en['login.lead'])).toBeInTheDocument()
    expect(screen.getAllByText(en['app.title']).length).toBeGreaterThan(0)
  })
})

describe('category names', () => {
  // The four categories of D-009/D-010; their names are UI text in both dictionaries (D-005, D-030).
  const keys = ['category.cake', 'category.prajituri', 'category.tarte', 'category.eclere']

  it('has a Romanian and an English name for each category', () => {
    for (const key of keys) {
      expect((ro as Record<string, string>)[key], key).toBeTruthy()
      expect((en as Record<string, string>)[key], key).toBeTruthy()
    }
  })
})
