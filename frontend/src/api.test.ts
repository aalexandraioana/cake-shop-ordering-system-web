import { describe, expect, it } from 'vitest'
import { ApiError, login, me } from './api'
import { json, mockFetch, owner } from './test/helpers'

describe('api', () => {
  it('fetches the CSRF cookie first, then logs in with the token, cookies and JSON', async () => {
    const fetchMock = mockFetch({ 'POST /api/login': () => json(200, owner) })

    await expect(login('owner@cake.test', 'secret')).resolves.toEqual(owner)

    expect(fetchMock.mock.calls[0][0]).toBe('/sanctum/csrf-cookie')
    const [url, init] = fetchMock.mock.calls[1]
    expect(url).toBe('/api/login')
    expect(init?.credentials).toBe('include')
    const headers = new Headers(init?.headers)
    expect(headers.get('X-XSRF-TOKEN')).toBe('tok=123')
    expect(headers.get('Accept')).toBe('application/json')
    expect(JSON.parse(String(init?.body))).toEqual({ email: 'owner@cake.test', password: 'secret' })
  })

  it.each([
    [422, 'invalid_credentials'],
    [429, 'too_many_attempts'],
    [403, 'forbidden'],
    [419, 'session_expired'],
    [500, 'server'],
  ])('maps a %i from login to the error kind %s', async (status, kind) => {
    mockFetch({ 'POST /api/login': () => json(status, { message: 'server text' }) })

    const error = await login('a@cake.test', 'x').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).kind).toBe(kind)
  })

  it('reports a network failure as the error kind network', async () => {
    mockFetch({
      'POST /api/login': () => {
        throw new TypeError('Failed to fetch')
      },
    })

    const error = await login('a@cake.test', 'x').catch((e: unknown) => e)

    expect((error as ApiError).kind).toBe('network')
  })

  it('returns null from me() for a guest (401)', async () => {
    mockFetch({ 'GET /api/me': () => json(401, { message: 'Unauthenticated.' }) })

    await expect(me()).resolves.toBeNull()
  })
})
