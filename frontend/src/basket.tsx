import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Fulfilment, OrderToChange } from './api'
import { clearPhotos, deletePhoto, savePhoto } from './photos'

// The order being built, kept in this browser until it is sent (D-018): one line per "Adaugă în comandă".
// No prices are kept: the server prices every line again at checkout (AGENTS.md section 4).
export interface BasketItem {
  key: string
  product_id: number
  weight_g?: number
  boxes?: number
  pieces?: number
  message?: string
  figurines?: boolean
  notes?: string
  /** The line's reference photo waits in IndexedDB under `key` (D-037). */
  photo?: boolean
  /** The line of a placed order this is, while that order is being changed. */
  saved?: SavedLine
}

interface SavedLine {
  id: number
  /** The product may no longer be in the catalog. */
  name: string
  /** Its photo stays on the server, until another is picked or it is taken off. */
  photo: boolean
  /** As it was ordered: a line left like this keeps its price (D-018). */
  was: Pick<BasketItem, 'weight_g' | 'boxes' | 'pieces' | 'message' | 'figurines' | 'notes' | 'photo'>
}

/** What the checkout's fields hold, kept while the customer looks for products to add. */
export interface OrderForm {
  fulfilment: Fulfilment
  date: string | null
  address: string
  phone: string
  recipient: string
}

/** A placed order being changed (D-018). */
export interface OrderEdit {
  id: number
  change_until: string
  /** The day it is still for, until the changes are saved. */
  fulfilment_date: string
  /** The address it was placed with: left as it is, it is not checked again (D-008). */
  address: string | null
  form: OrderForm
}

type LineOptions = Omit<BasketItem, 'key' | 'photo' | 'saved'>

interface BasketState {
  /** Says who logged in: changes begun by someone else at this browser are forgotten, their own go on. */
  signIn: (userId: number) => void
  /** The lines of the order being changed, if there is one; otherwise the basket, which waits untouched meanwhile. */
  items: BasketItem[]
  editing: OrderEdit | null
  startEditing: (order: OrderToChange) => void
  keepForm: (form: OrderForm) => void
  /** Forgets the changes, saved or given up, with their new photos; the basket comes back. */
  stopEditing: () => void
  /** The changes are on their way to the server: they cannot be given up meanwhile. */
  saving: boolean
  setSaving: (saving: boolean) => void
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
  /** Empties the basket, forgets an order being changed and deletes their photos: at logout (D-037) and once the order is placed. */
  clear: () => void
}

const STORAGE_KEY = 'cake.basket.v1'
const REQUEST_KEY = 'cake.basket.request.v1'
const EDIT_KEY = 'cake.edit.v1'
const BasketContext = createContext<BasketState | null>(null)

interface Edit {
  /** Whose order it is: it holds an address and a phone, which nobody else may see. */
  user: number
  order: OrderEdit
  items: BasketItem[]
}

function readEdit(): Edit | null {
  try {
    return JSON.parse(localStorage.getItem(EDIT_KEY) ?? 'null') as Edit | null
  } catch {
    return null
  }
}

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
  const [basket, setItems] = useState(read)
  const [stored, setEdit] = useState(readEdit)
  const [user, setUser] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const mine = (e: Edit | null) => (e !== null && e.user === user ? e : null)
  const edit = mine(stored)
  const [requestId, setRequestId] = useState(readRequestId)

  // Another tab changed the basket: follow it, so every header shows the same count.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY) setItems(read())
      if (event.key === REQUEST_KEY) setRequestId(readRequestId())
      if (event.key === EDIT_KEY) setEdit(readEdit())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  /** The lines now, of the order being changed or of the basket: from storage, as another tab may have changed them. */
  const lines = () => mine(readEdit())?.items ?? read()

  function save(next: BasketItem[]) {
    const current = mine(readEdit())
    if (current) {
      saveEdit({ ...current, items: next })
      return
    }
    setRequestId(store(next))
    setItems(next)
  }

  function saveEdit(next: Edit) {
    localStorage.setItem(EDIT_KEY, JSON.stringify(next))
    setEdit(next)
  }

  function startEditing(order: OrderToChange) {
    if (user === null) return
    stopEditing()
    saveEdit({
      user,
      order: {
        id: order.id,
        change_until: order.change_until,
        fulfilment_date: order.fulfilment_date,
        address: order.address,
        form: { fulfilment: order.fulfilment, date: order.fulfilment_date, address: order.address ?? '', phone: order.phone, recipient: order.recipient_name ?? '' },
      },
      items: order.items.map((item) => {
        const options = {
          ...(typeof item.pieces === 'number'
            ? { pieces: item.pieces }
            : item.boxes === null
              ? { weight_g: item.weight_g ?? 0, message: item.message ?? '', figurines: item.figurines }
              : { boxes: item.boxes }),
          notes: item.notes ?? '',
        }
        return { key: crypto.randomUUID(), product_id: item.product_id, ...options, saved: { id: item.id, name: item.name, photo: item.photo, was: { ...options, photo: item.photo } } }
      }),
    })
  }

  function keepForm(form: OrderForm) {
    const current = mine(readEdit())
    if (!current) return
    try {
      saveEdit({ ...current, order: { ...current.order, form } })
    } catch {
      // No room in the browser: the page still has the fields.
    }
  }

  const stopEditing = useCallback(() => {
    const photos = readEdit()?.items.filter((line) => line.photo) ?? []
    localStorage.removeItem(EDIT_KEY)
    setEdit(null)
    for (const { key } of photos) deletePhoto(key).catch(() => {})
  }, [])

  const signIn = useCallback(
    (userId: number) => {
      if (readEdit()?.user !== userId) stopEditing()
      setUser(userId)
    },
    [stopEditing],
  )

  async function add(item: LineOptions, photo?: File) {
    const line: BasketItem = { key: crypto.randomUUID(), ...item }
    if (photo) {
      await savePhoto(line.key, photo)
      line.photo = true
    }
    try {
      save([...lines(), line])
    } catch (error) {
      // The line was not stored: its photo must not stay behind.
      if (photo) await deletePhoto(line.key).catch(() => {})
      throw error
    }
  }

  async function update(key: string, changes: Partial<LineOptions>, photo?: File | null) {
    if (photo) await savePhoto(key, photo)
    save(
      lines().map((line) => {
        if (line.key !== key) return line
        const next: BasketItem = { ...line, ...changes }
        if (photo) next.photo = true
        // Another photo, or none: the one on the server goes once the changes are saved.
        if (photo !== undefined && next.saved) next.saved = { ...next.saved, photo: false }
        if (photo === null) delete next.photo
        return next
      }),
    )
    if (photo === null) await deletePhoto(key)
  }

  function remove(key: string) {
    const line = lines().find((l) => l.key === key)
    save(lines().filter((l) => l.key !== key))
    if (line?.photo) deletePhoto(key).catch(() => {})
  }

  function clear() {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(REQUEST_KEY)
    localStorage.removeItem(EDIT_KEY)
    setItems([])
    setEdit(null)
    setRequestId(crypto.randomUUID())
    // Logging out must not wait for this or fail with it.
    clearPhotos().catch(() => {})
  }

  const items = edit?.items ?? basket
  const value = { items, editing: edit?.order ?? null, count: items.length, requestId, signIn, saving, setSaving, startEditing, keepForm, stopEditing, add, update, remove, clear }
  return <BasketContext.Provider value={value}>{children}</BasketContext.Provider>
}

export function useBasket(): BasketState {
  const state = useContext(BasketContext)
  if (!state) throw new Error('useBasket() needs a <BasketProvider> above it')
  return state
}
