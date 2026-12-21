import { describe, expect, it } from 'vitest'
import { ApiError, checkAddress, login, me, placeOrder, previewOrder } from './api'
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

  describe('orders (C-007) and the address check (C-005)', () => {
    const cake = { product_id: 7, weight_g: 2000, figurines: true, message: 'La mulți ani!', notes: null }
    const box = { product_id: 9, boxes: 2, notes: null }

    it('asks for the preview with the fulfilment and the items, as JSON with the token', async () => {
      document.cookie = 'XSRF-TOKEN=tok%3D123; path=/'
      const body = { items: [], estimate: '0.00', days: [{ date: '2026-12-22', reason: null, from: '12:00', to: '15:00' }] }
      const fetchMock = mockFetch({ 'POST /api/orders/preview': () => json(200, body) })

      await expect(previewOrder({ fulfilment: 'delivery', items: [cake, box] })).resolves.toEqual(body)

      const [, init] = fetchMock.mock.calls[0]
      expect(new Headers(init?.headers).get('X-XSRF-TOKEN')).toBe('tok=123')
      expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json')
      expect(JSON.parse(String(init?.body))).toEqual({ fulfilment: 'delivery', items: [cake, box] })
    })

    it('checks an address with a POST, so it stays out of the URL', async () => {
      const fetchMock = mockFetch({ 'POST /api/address-check': () => json(200, { in_zone: true, zone: 'Cisnădie', matched: 'Strada Cetății, Cisnădie' }) })

      await expect(checkAddress('Str. Cetății 10, Cisnădie')).resolves.toEqual({ in_zone: true, zone: 'Cisnădie', matched: 'Strada Cetății, Cisnădie' })

      expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ address: 'Str. Cetății 10, Cisnădie' })
    })

    it('places an order as one JSON field with each photo at its item position', async () => {
      const placed = { id: 128, status: 'confirmed', fulfilment: 'delivery', fulfilment_date: '2026-12-22', from: '12:00', to: '15:00', address: 'Str. Cetății 10, Cisnădie', estimate: '285.00' }
      const fetchMock = mockFetch({ 'POST /api/orders': () => json(201, placed) })
      const order = {
        request_id: '0b8f6c3e-2c4a-4c1e-9d55-6d1c3c1f9a10',
        fulfilment: 'delivery' as const,
        fulfilment_date: '2026-12-22',
        address: 'Str. Cetății 10, Cisnădie',
        phone: '0722 000 000',
        recipient_name: null,
        items: [box, cake],
      }
      const photo = new Blob(['jpg'], { type: 'image/jpeg' })

      await expect(placeOrder(order, new Map([[1, photo]]))).resolves.toEqual(placed)

      const body = fetchMock.mock.calls[0][1]?.body as FormData
      expect(body).toBeInstanceOf(FormData)
      expect(JSON.parse(String(body.get('order')))).toEqual(order)
      expect(body.get('photos[1]')).toBeInstanceOf(Blob)
      expect(body.get('photos[0]')).toBeNull()
    })

    it('keeps the full categories and the later days of a date that is not possible', async () => {
      mockFetch({
        'POST /api/orders': () =>
          json(422, { message: 'not_feasible', errors: { fulfilment_date: ['full'] }, categories: ['cake'], alternatives: ['2026-12-23', '2026-12-24'] }),
      })

      const error = (await placeOrder({ request_id: 'x', fulfilment: 'pickup', fulfilment_date: '2026-12-22', address: null, phone: '0722000000', recipient_name: null, items: [box] }, new Map()).catch((e: unknown) => e)) as ApiError

      expect(error.fields).toEqual({ fulfilment_date: ['full'] })
      expect(error.notFeasible).toEqual({ categories: ['cake'], alternatives: ['2026-12-23', '2026-12-24'] })
    })

    it.each([
      [503, 'unavailable'],
      [413, 'too_large'],
    ])('maps a %i to the error kind %s', async (status, kind) => {
      mockFetch({ 'POST /api/address-check': () => json(status, { message: 'unavailable' }) })

      const error = (await checkAddress('Str. Cetății 10, Cisnădie').catch((e: unknown) => e)) as ApiError

      expect(error.kind).toBe(kind)
      expect(error.notFeasible).toBeNull()
    })
  })
})
