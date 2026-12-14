import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { savePhoto } from './photos'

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

interface BasketState {
  items: BasketItem[]
  count: number
  add: (item: Omit<BasketItem, 'key' | 'photo'>, photo?: File) => Promise<void>
}

const STORAGE_KEY = 'cake.basket.v1'
const BasketContext = createContext<BasketState | null>(null)

function read(): BasketItem[] {
  try {
    const items: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(items) ? (items as BasketItem[]) : []
  } catch {
    return []
  }
}

export function BasketProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState(read)

  // Another tab changed the basket: follow it, so every header shows the same count.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY) setItems(read())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  async function add(item: Omit<BasketItem, 'key' | 'photo'>, photo?: File) {
    const line: BasketItem = { key: crypto.randomUUID(), ...item }
    if (photo) {
      await savePhoto(line.key, photo)
      line.photo = true
    }
    const next = [...read(), line]
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    setItems(next)
  }

  return <BasketContext.Provider value={{ items, count: items.length, add }}>{children}</BasketContext.Provider>
}

export function useBasket(): BasketState {
  const state = useContext(BasketContext)
  if (!state) throw new Error('useBasket() needs a <BasketProvider> above it')
  return state
}
