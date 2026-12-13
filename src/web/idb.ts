/**
 * A very small IndexedDB store for the web build. Two object stores:
 * - `files`: media and JSON blobs by virtual path (`/ff/<folder>/recording.mp4`)
 * - `projects`: project records by virtual path (`/ff/<folder>/project.frameflow`)
 * Blobs stay on disk in the browser's storage, so large recordings are not held in memory.
 */

const DB_NAME = 'frameflow'
const DB_VERSION = 1
export const FILES = 'files'
export const PROJECTS = 'projects'

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(FILES)) db.createObjectStore(FILES)
      if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Browser storage is unavailable.'))
    req.onblocked = () => reject(new Error('Browser storage is blocked by another FrameFlow tab. Close it and try again.'))
  })
  dbPromise.catch(() => {
    dbPromise = null
  })
  return dbPromise
}

function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('A browser storage request failed.'))
  })
}

export async function idbGet<T>(store: string, key: string): Promise<T | undefined> {
  const db = await openDb()
  return done(db.transaction(store, 'readonly').objectStore(store).get(key) as IDBRequest<T | undefined>)
}

export async function idbPut(store: string, key: string, value: unknown): Promise<void> {
  const db = await openDb()
  await done(db.transaction(store, 'readwrite').objectStore(store).put(value, key))
}

export async function idbDelete(store: string, key: string): Promise<void> {
  const db = await openDb()
  await done(db.transaction(store, 'readwrite').objectStore(store).delete(key))
}

export async function idbKeys(store: string): Promise<string[]> {
  const db = await openDb()
  const keys = await done(db.transaction(store, 'readonly').objectStore(store).getAllKeys())
  return keys.map(String)
}

export async function idbAll<T>(store: string): Promise<Array<{ key: string; value: T }>> {
  const db = await openDb()
  const os = db.transaction(store, 'readonly').objectStore(store)
  const [keys, values] = await Promise.all([done(os.getAllKeys()), done(os.getAll() as IDBRequest<T[]>)])
  return keys.map((k, i) => ({ key: String(k), value: values[i] as T }))
}
