// Recent watches for MadCineAma, persisted locally so they survive app restarts.

const STORAGE_KEY = 'abe_recent_watches'
const MAX_ITEMS = 20
const FINISHED_WINDOW = 20 // seconds; near the end we restart instead of resuming

export const watchKey = (mediaType, id) => `${mediaType}-${id}`

function read() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter((entry) => entry && entry.key && entry.mediaType && entry.id != null)
  } catch {
    return []
  }
}

function write(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_ITEMS)))
  } catch { /* storage can be unavailable in private/kiosk modes */ }
  try {
    window.dispatchEvent(new Event('abe:watch-history'))
  } catch { /* non-browser context */ }
}

export function loadRecentWatches() {
  return read().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}

export function findWatch(mediaType, id) {
  return read().find((entry) => entry.key === watchKey(mediaType, id)) || null
}

export function getResumePosition(meta = {}) {
  const entry = findWatch(meta.mediaType, meta.id)
  if (!entry) return 0
  if (meta.mediaType === 'tv' &&
      (Number(entry.season) !== Number(meta.season) || Number(entry.episode) !== Number(meta.episode))) {
    return 0
  }
  const position = Math.max(0, Number(entry.position) || 0)
  const duration = Math.max(0, Number(entry.duration) || 0)
  if (duration && position >= duration - FINISHED_WINDOW) return 0
  return position
}

// Add or refresh a title in Recent Watches. A new episode starts from zero;
// reopening the same episode keeps its saved position.
export function startWatch(meta = {}) {
  if (!meta.mediaType || meta.id == null) return null
  const key = watchKey(meta.mediaType, meta.id)
  const list = read()
  const existing = list.find((entry) => entry.key === key)
  const sameEpisode = Boolean(existing) && (meta.mediaType !== 'tv' ||
    (Number(existing.season) === Number(meta.season) && Number(existing.episode) === Number(meta.episode)))
  const position = sameEpisode ? Math.max(0, Number(existing.position) || 0) : 0
  const duration = sameEpisode ? Math.max(0, Number(existing.duration) || 0) : 0
  const entry = {
    key,
    mediaType: meta.mediaType,
    id: meta.id,
    title: meta.title || existing?.title || 'Untitled',
    posterPath: meta.posterPath || existing?.posterPath || '',
    backdropPath: meta.backdropPath || existing?.backdropPath || '',
    season: meta.mediaType === 'tv' ? Number(meta.season) || 1 : null,
    episode: meta.mediaType === 'tv' ? Number(meta.episode) || 1 : null,
    episodeTitle: meta.episodeTitle || (sameEpisode ? existing?.episodeTitle : '') || '',
    sourceId: meta.sourceId || existing?.sourceId || 'vidrift',
    position,
    duration,
    updatedAt: Date.now(),
  }
  write([entry, ...list.filter((item) => item.key !== key)])
  return entry
}

export function saveWatchProgress(meta = {}, position, duration) {
  if (!meta.mediaType || meta.id == null) return
  const key = watchKey(meta.mediaType, meta.id)
  const list = read()
  const index = list.findIndex((entry) => entry.key === key)
  if (index < 0) return
  const entry = list[index]
  if (meta.mediaType === 'tv' &&
      (Number(entry.season) !== Number(meta.season) || Number(entry.episode) !== Number(meta.episode))) {
    return
  }
  const next = {
    ...entry,
    position: Math.max(0, Number(position) || 0),
    duration: Math.max(0, Number(duration) || Number(entry.duration) || 0),
    updatedAt: Date.now(),
  }
  list.splice(index, 1)
  write([next, ...list])
}

export function removeWatch(key) {
  write(read().filter((entry) => entry.key !== key))
}

export function clearRecentWatches() {
  write([])
}
