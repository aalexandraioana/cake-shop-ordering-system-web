import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BasketProvider, useBasket } from './basket'
import { clearPhotos, deletePhoto, savePhoto } from './photos'

vi.mock('./photos', () => ({ savePhoto: vi.fn(async () => {}), deletePhoto: vi.fn(async () => {}), clearPhotos: vi.fn(async () => {}) }))

const KEY = 'cake.basket.v1'

function Probe() {
  const { count, items, add, clear } = useBasket()
  const [failed, setFailed] = useState(false)
  return (
    <>
      <output>{count}</output>
      <ul>
        {items.map((i) => (
          <li key={i.key}>{i.product_id}</li>
        ))}
      </ul>
      <button type="button" onClick={() => add({ product_id: 7, weight_g: 2000, figurines: false })}>
        cake
      </button>
      <button type="button" onClick={() => add({ product_id: 7, weight_g: 2000 }, new File(['x'], 'tort.jpg', { type: 'image/jpeg' })).catch(() => setFailed(true))}>
        photo
      </button>
      <button type="button" onClick={() => clear()}>
        clear
      </button>
      {failed && <p>failed</p>}
    </>
  )
}

const renderProbe = () =>
  render(
    <BasketProvider>
      <Probe />
    </BasketProvider>,
  )

describe('basket (kept in the browser, D-018)', () => {
  beforeEach(() => localStorage.clear())

  it('adds a new line on each add, even for the same product, and keeps it across reloads', async () => {
    const first = renderProbe()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'cake' }))
    await user.click(screen.getByRole('button', { name: 'cake' }))
    expect(screen.getByRole('status')).toHaveTextContent('2')

    const stored = JSON.parse(localStorage.getItem(KEY)!)
    expect(stored).toHaveLength(2)
    expect(stored[0]).toMatchObject({ product_id: 7, weight_g: 2000, figurines: false })
    expect(stored[0].key).not.toBe(stored[1].key)
    // No prices are kept: the server prices everything again at checkout (A3).
    expect(JSON.stringify(stored)).not.toMatch(/price|estimate/)

    first.unmount()
    renderProbe()
    expect(screen.getByRole('status')).toHaveTextContent('2')
  })

  it('follows a change made in another tab', () => {
    renderProbe()
    const items = [{ key: 'a', product_id: 9, boxes: 1 }]

    act(() => {
      localStorage.setItem(KEY, JSON.stringify(items))
      window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: JSON.stringify(items) }))
    })

    expect(screen.getByRole('status')).toHaveTextContent('1')
  })

  it('keeps the reference photo in the browser under the line it belongs to (D-037)', async () => {
    renderProbe()

    await userEvent.setup().click(screen.getByRole('button', { name: 'photo' }))

    const [line] = JSON.parse(localStorage.getItem(KEY)!)
    expect(line.photo).toBe(true)
    expect(savePhoto).toHaveBeenCalledWith(line.key, expect.any(File))
  })

  it('starts empty when what is stored cannot be read', () => {
    localStorage.setItem(KEY, '{not json')
    renderProbe()
    expect(screen.getByRole('status')).toHaveTextContent('0')
  })

  it('deletes the photo again when the line cannot be stored', async () => {
    renderProbe()
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })

    await userEvent.setup().click(screen.getByRole('button', { name: 'photo' }))

    expect(await screen.findByText('failed')).toBeInTheDocument()
    full.mockRestore()
    const key = vi.mocked(savePhoto).mock.lastCall![0]
    expect(deletePhoto).toHaveBeenCalledWith(key)
    expect(screen.getByRole('status')).toHaveTextContent('0')
  })

  it('empties the basket and deletes its photos (D-037)', async () => {
    renderProbe()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'cake' }))

    await user.click(screen.getByRole('button', { name: 'clear' }))

    expect(screen.getByRole('status')).toHaveTextContent('0')
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(clearPhotos).toHaveBeenCalled()
  })
})
