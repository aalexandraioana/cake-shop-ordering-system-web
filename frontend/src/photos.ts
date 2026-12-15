// Reference photos waiting in the browser until the order is sent (D-037): IndexedDB, keyed by the basket line.
// Plan 9 reads them back and uploads them with the order.
const DB_NAME = 'cake-basket'
const STORE = 'photos'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function write(change: (photos: IDBObjectStore) => void): Promise<void> {
  const db = await openDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      // A full storage aborts the transaction at commit, without an error event.
      tx.onabort = () => reject(tx.error)
      change(tx.objectStore(STORE))
    })
  } finally {
    db.close()
  }
}

export const savePhoto = (key: string, photo: Blob) => write((photos) => photos.put(photo, key))
export const deletePhoto = (key: string) => write((photos) => photos.delete(key))
export const clearPhotos = () => write((photos) => photos.clear())
