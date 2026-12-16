import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resizePhoto } from './resizePhoto'

// jsdom has no image decoder and no canvas: both are stubbed, the real resize is checked in a browser.
const drawImage = vi.fn()
const fillRect = vi.fn()
let size: { width: number; height: number }
let asked: { type?: string; width: number; height: number }

beforeEach(() => {
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ ...size, close: vi.fn() })))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage, fillRect } as unknown as RenderingContext)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, done, type) {
    asked = { type, width: this.width, height: this.height }
    done(new Blob(['x'], { type }))
  })
})
afterEach(() => vi.restoreAllMocks())

const file = new File(['x'], 'poza.png', { type: 'image/png' })

describe('resizePhoto (D-039)', () => {
  it.each([
    ['a wide photo', 4000, 3000, 1600, 1200],
    ['a tall photo', 3000, 4000, 1200, 1600],
    ['a small photo, never enlarged', 800, 600, 800, 600],
    ['a very thin photo', 8000, 2, 1600, 1],
  ])('fits %s in 1600 px and saves it as JPEG', async (_name, width, height, w, h) => {
    size = { width, height }

    const blob = await resizePhoto(file)

    expect(blob.type).toBe('image/jpeg')
    expect(asked).toEqual({ type: 'image/jpeg', width: w, height: h })
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, w, h)
  })

  it('fails for a file that is not an image', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => Promise.reject(new DOMException('no image', 'InvalidStateError'))))

    await expect(resizePhoto(file)).rejects.toThrow()
  })
})
