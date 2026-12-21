import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { clearPhotos, deletePhoto, savePhoto } from './photos'

// The order being built, kept in this browser until it is sent (D-018): one line per "Adaugă în comandă".
// No prices are kept: the server prices every line again at checkout (AGENTS.md section 4).
export interface BasketItem {
  key: string
  product_id: number
  weight_g?: number
  boxes?: number
  message?: string
  figurines?: boolean
  notes?: string
  /** The line's reference photo waits in IndexedDB under `key` (D-037). */
  photo?: boolean
}

type LineOptions = Omit<BasketItem, 'key' | 'photo'>

interface BasketState {
  items: BasketItem[]
  count: number
  /**
   * The one-time id of this order (C-007): sending again after no answer reuses it, so the order is not placed twice;
   * any change to the basket makes a new one.
   */
  requestId: string
  add: (item: LineOptions, photo?: File) => Promise<void>
  /** Changes a line in place. `photo`: a File replaces the line's photo, null takes it off, undefined keeps it. */
  update: (key: string, changes: Partial<LineOptions>, photo?: File | null) => Promise<void>
  remove: (key: string) => void
  /** Empties the basket and deletes its photos: at logout (D-037) and once the order is placed. */
  clear: () => void
}

const STORAGE_KEY = 'cake.basket.v1'
const REQUEST_KEY = 'cake.basket.request.v1'
const BasketContext = createContext<BasketState | null>(null)

function read(): BasketItem[] {
  try {
    const items: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(items) ? (items as BasketItem[]) : []
  } catch {
    return []
  }
}

function readRequestId(): string {
  const stored = localStorage.getItem(REQUEST_KEY)
  if (stored) return stored
  const id = crypto.randomUUID()
  try {
    localStorage.setItem(REQUEST_KEY, id)
  } catch {
    // Kept in memory only: an order not sent from this page yet is not at risk.
  }
  return id
}

/** Stores the lines with a new one-time id: a changed order must not be taken for the one sent before (C-007). */
function store(items: BasketItem[]): string {
  const id = crypto.randomUUID()
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  localStorage.setItem(REQUEST_KEY, id)
  return id
}

export function BasketProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState(read)
  const [requestId, setRequestId] = useState(readRequestId)

  // Another tab changed the basket: follow it, so every header shows the same count.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY) setItems(read())
      if (event.key === REQUEST_KEY) setRequestId(readRequestId())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  function save(next: BasketItem[]) {
    setRequestId(store(next))
    setItems(next)
  }

  async function add(item: LineOptions, photo?: File) {
    const line: BasketItem = { key: crypto.randomUUID(), ...item }
    if (photo) {
      await savePhoto(line.key, photo)
      line.photo = true
    }
    try {
      save([...read(), line])
    } catch (error) {
      // The line was not stored: its photo must not stay behind.
      if (photo) await deletePhoto(line.key).catch(() => {})
      throw error
    }
  }

  async function update(key: string, changes: Partial<LineOptions>, photo?: File | null) {
    if (photo) await savePhoto(key, photo)
    save(
      read().map((line) => {
        if (line.key !== key) return line
        const next: BasketItem = { ...line, ...changes }
        if (photo) next.photo = true
        if (photo === null) delete next.photo
        return next
      }),
    )
    if (photo === null) await deletePhoto(key)
  }

  function remove(key: string) {
    const line = read().find((l) => l.key === key)
    save(read().filter((l) => l.key !== key))
    if (line?.photo) deletePhoto(key).catch(() => {})
  }

  function clear() {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(REQUEST_KEY)
    setItems([])
    setRequestId(crypto.randomUUID())
    // Logging out must not wait for this or fail with it.
    clearPhotos().catch(() => {})
  }

  return (
    <BasketContext.Provider value={{ items, count: items.length, requestId, add, update, remove, clear }}>{children}</BasketContext.Provider>
  )
}

export function useBasket(): BasketState {
  const state = useContext(BasketContext)
  if (!state) throw new Error('useBasket() needs a <BasketProvider> above it')
  return state
}
