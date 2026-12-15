import { describe, expect, it, vi } from 'vitest'
import { savePhoto } from './photos'

describe('photos (kept in IndexedDB, D-037)', () => {
  it('fails, instead of waiting forever, when the browser is out of storage', async () => {
    // jsdom has no IndexedDB: a stand-in whose transaction is aborted at commit, as browsers do when the quota is full.
    const full = new DOMException('full', 'QuotaExceededError')
    const tx: Record<string, unknown> = { error: full, objectStore: () => ({ put: () => setTimeout(() => (tx.onabort as () => void)?.()) }) }
    const open: Record<string, unknown> = { result: { transaction: () => tx, close: vi.fn() } }
    vi.stubGlobal('indexedDB', {
      open: () => {
        setTimeout(() => (open.onsuccess as () => void)())
        return open
      },
    })

    await expect(savePhoto('a', new Blob(['x']))).rejects.toBe(full)
  }, 1000)
})
