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

  describe('changing and removing a line (plan 9b)', () => {
    const lines = [
      { key: 'cake-1', product_id: 7, weight_g: 2000, message: 'La mulți ani!', figurines: false, notes: '', photo: true },
      { key: 'box-1', product_id: 9, boxes: 2, notes: '' },
    ]

    function Lines() {
      const { items, requestId, update, remove } = useBasket()
      return (
        <>
          <output data-testid="id">{requestId}</output>
          <ul>
            {items.map((i) => (
              <li key={i.key}>{`${i.key} ${i.weight_g ?? i.boxes} ${i.photo ? 'photo' : 'none'}`}</li>
            ))}
          </ul>
          <button type="button" onClick={() => update('cake-1', { weight_g: 2500, message: 'Ana', figurines: true, notes: 'Fără nuci' })}>
            keep photo
          </button>
          <button type="button" onClick={() => update('cake-1', { weight_g: 2500 }, new File(['y'], 'alta.jpg', { type: 'image/jpeg' }))}>
            new photo
          </button>
          <button type="button" onClick={() => update('cake-1', { weight_g: 2500 }, null)}>
            no photo
          </button>
          <button type="button" onClick={() => update('box-1', { boxes: 3 })}>
            boxes
          </button>
          <button type="button" onClick={() => remove('cake-1')}>
            remove cake
          </button>
          <button type="button" onClick={() => remove('box-1')}>
            remove box
          </button>
        </>
      )
    }

    const renderLines = () => {
      localStorage.setItem(KEY, JSON.stringify(lines))
      return render(
        <BasketProvider>
          <Lines />
        </BasketProvider>,
      )
    }
    const stored = () => JSON.parse(localStorage.getItem(KEY)!)
    const id = () => screen.getByTestId('id').textContent

    beforeEach(() => vi.clearAllMocks())

    it('changes a line in place, under the same key, and keeps its photo', async () => {
      renderLines()

      await userEvent.setup().click(screen.getByRole('button', { name: 'keep photo' }))

      expect(stored()).toEqual([{ ...lines[0], weight_g: 2500, message: 'Ana', figurines: true, notes: 'Fără nuci' }, lines[1]])
      expect(screen.getByText('cake-1 2500 photo')).toBeInTheDocument()
      expect(savePhoto).not.toHaveBeenCalled()
      expect(deletePhoto).not.toHaveBeenCalled()
    })

    it('replaces the photo of a line under its key (D-037)', async () => {
      renderLines()

      await userEvent.setup().click(screen.getByRole('button', { name: 'new photo' }))

      expect(savePhoto).toHaveBeenCalledWith('cake-1', expect.objectContaining({ name: 'alta.jpg' }))
      expect(stored()[0].photo).toBe(true)
    })

    it('takes the photo off a line and deletes it from the browser (D-037)', async () => {
      renderLines()

      await userEvent.setup().click(screen.getByRole('button', { name: 'no photo' }))

      expect(await screen.findByText('cake-1 2500 none')).toBeInTheDocument()
      expect(stored()[0]).not.toHaveProperty('photo')
      expect(deletePhoto).toHaveBeenCalledWith('cake-1')
    })

    it('removes a line with its photo; a line without a photo deletes none', async () => {
      renderLines()
      const user = userEvent.setup()

      await user.click(screen.getByRole('button', { name: 'remove box' }))
      expect(deletePhoto).not.toHaveBeenCalled()
      await user.click(screen.getByRole('button', { name: 'remove cake' }))

      expect(stored()).toEqual([])
      expect(deletePhoto).toHaveBeenCalledWith('cake-1')
    })

    it('keeps one id for sending the same order again, and makes a new one when the order changes (C-007)', async () => {
      const first = renderLines()
      const user = userEvent.setup()
      const sent = id()
      expect(sent).toMatch(/^[0-9a-f-]{36}$/)

      // A send that got no answer is repeated with the same id, even after a reload.
      first.unmount()
      render(
        <BasketProvider>
          <Lines />
        </BasketProvider>,
      )
      expect(id()).toBe(sent)

      const seen = new Set([sent])
      for (const change of ['boxes', 'keep photo', 'remove box']) {
        await user.click(screen.getByRole('button', { name: change }))
        expect(seen.has(id()!)).toBe(false)
        seen.add(id()!)
      }
    })
  })

  it('forgets the id when the basket is emptied', async () => {
    localStorage.setItem(KEY, JSON.stringify([{ key: 'a', product_id: 9, boxes: 1 }]))
    function Id() {
      const { requestId, clear } = useBasket()
      return (
        <>
          <output data-testid="id">{requestId}</output>
          <button type="button" onClick={clear}>
            clear
          </button>
        </>
      )
    }
    render(
      <BasketProvider>
        <Id />
      </BasketProvider>,
    )
    const before = screen.getByTestId('id').textContent

    await userEvent.setup().click(screen.getByRole('button', { name: 'clear' }))

    expect(screen.getByTestId('id').textContent).not.toBe(before)
    expect(Object.keys(localStorage).filter((k) => k.startsWith('cake.basket'))).toEqual([])
  })
})
