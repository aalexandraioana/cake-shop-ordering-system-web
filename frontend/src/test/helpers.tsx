import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { BrowserRouter } from 'react-router'
import { vi } from 'vitest'
import { LanguageProvider } from '../i18n'

export function renderWithLang(ui: ReactElement) {
  return render(<LanguageProvider>{ui}</LanguageProvider>)
}

/** Renders with the language and a real browser router, starting at `path`. */
export function renderAt(path: string, ui: ReactElement) {
  window.history.replaceState({}, '', path)
  return render(
    <LanguageProvider>
      <BrowserRouter>{ui}</BrowserRouter>
    </LanguageProvider>,
  )
}

export function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

type Handler = () => Response | Promise<Response>

/**
 * Stubs fetch with one handler per "METHOD /path". GET /sanctum/csrf-cookie sets
 * the XSRF-TOKEN cookie the way Laravel does (URL-encoded).
 */
export function mockFetch(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`
    if (key === 'GET /sanctum/csrf-cookie' && !routes[key]) {
      document.cookie = 'XSRF-TOKEN=tok%3D123; path=/'
      return new Response(null, { status: 204 })
    }
    const handler = routes[key]
    if (!handler) throw new Error(`unexpected fetch: ${key}`)
    return handler()
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export const owner = { id: 1, name: 'Ana', email: 'owner@cake.test', role: 'owner' as const }
export const customer = { id: 2, name: 'Ioana', email: 'customer@cake.test', role: 'customer' as const }
export const confectioner = { id: 3, name: 'Mihai', email: 'confectioner@cake.test', role: 'confectioner' as const }
export const courier = { id: 4, name: 'Radu', email: 'courier@cake.test', role: 'courier' as const }
