export type MediaMode = 'dance' | 'exercise'
export type MediaTrack = {
  id: string
  title: string
  artist: string
  audioName: string
  videoName: string | null
  audioBlob: Blob
  videoBlob: Blob | null
  coverBlob: Blob | null
  duration: number
  createdAt: number
  mode: MediaMode
  order?: number
}

const DATABASE_NAME = 'motion-vision-media'
const STORE_NAME = 'tracks'
const DATABASE_VERSION = 2

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)

    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'id' })
      } else {
        // The old library was shared. Preserve dance entries and make one-time
        // independent audio-only exercise entries, so neither mode loses music.
        const store = request.transaction!.objectStore(STORE_NAME)
        const existing = store.getAll()
        existing.onsuccess = () => {
          const tracks = existing.result as MediaTrack[]
          // The user identified the two latest uploaded audio-only tracks as
          // exercise music. Older shared items remain independently available.
          const latestExercise = new Set(tracks.filter(track => !track.mode && !track.videoBlob)
            .sort((a, b) => b.createdAt - a.createdAt).slice(0, 2).map(track => track.id))
          for (const track of tracks) {
            if (track.mode) continue
            if (latestExercise.has(track.id)) {
              store.put({ ...track, mode: 'exercise', order: track.createdAt })
              continue
            }
            store.put({ ...track, mode: 'dance' })
            store.put({ ...track, id: `exercise:${track.id}`, mode: 'exercise', order: track.createdAt,
              videoBlob: null, videoName: null, coverBlob: null })
          }
        }
      }
    }
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
    request.onerror = () => reject(request.error)
  })
}

function runRequest<T>(
  mode: IDBTransactionMode,
  execute: (store: IDBObjectStore) => IDBRequest<T>,
) {
  return openDatabase().then((database) => new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode)
    const request = execute(transaction.objectStore(STORE_NAME))

    let result: T
    request.onsuccess = () => { result = request.result }
    transaction.oncomplete = () => { database.close(); resolve(result) }
    transaction.onabort = transaction.onerror = () => { database.close(); reject(transaction.error ?? request.error) }
  }))
}

export function orderMediaTracks(tracks: MediaTrack[], mode: MediaMode) {
  return tracks.filter(track => track.mode === mode).sort((a, b) => mode === 'exercise'
    ? (a.order ?? a.createdAt) - (b.order ?? b.createdAt) || a.createdAt - b.createdAt || a.id.localeCompare(b.id)
    : b.createdAt - a.createdAt)
}

export function listMediaTracks(mode: MediaMode = 'dance') {
  return runRequest<MediaTrack[]>('readonly', (store) => store.getAll())
    .then((tracks) => orderMediaTracks(tracks, mode))
}

export function nextPlaylistTrackId(tracks: Pick<MediaTrack, 'id'>[], current: string, direction = 1) {
  if (!tracks.length) return null
  const index = tracks.findIndex(track => track.id === current)
  return tracks[index < 0 ? 0 : (index + direction + tracks.length) % tracks.length].id
}

export function saveMediaTrackOrder(mode: MediaMode, ids: string[]) {
  if (new Set(ids).size !== ids.length) return Promise.reject(new Error('曲目顺序重复'))
  return openDatabase().then(database => new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    const request = store.getAll()
    request.onsuccess = () => {
      const tracks = request.result as MediaTrack[]
      const ordered = ids.map(id => tracks.find(track => track.id === id && track.mode === mode))
      if (ordered.some(track => !track) || tracks.filter(track => track.mode === mode).length !== ids.length) {
        transaction.abort()
        return
      }
      ordered.forEach((track, order) => store.put({ ...track!, order }))
    }
    transaction.oncomplete = () => { database.close(); resolve() }
    transaction.onabort = transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error('保存顺序失败，请刷新曲库后重试')) }
  }))
}

export function getMediaTrack(id: string) {
  return runRequest<MediaTrack | undefined>('readonly', (store) => store.get(id))
}

export function saveMediaTrack(track: MediaTrack) {
  return runRequest<IDBValidKey>('readwrite', (store) => store.put(track))
}

export function deleteMediaTrack(id: string) {
  return runRequest<undefined>('readwrite', (store) => store.delete(id))
}

export function selectMediaTrack(id: string) {
  localStorage.setItem('motion-vision-selected-track', id)
}

export function getSelectedMediaTrackId() {
  return localStorage.getItem('motion-vision-selected-track') ?? 'default'
}
