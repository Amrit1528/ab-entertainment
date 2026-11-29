// MadCineAma metadata and player sources, trimmed for mobile.

import { fetchJson } from './fetch.js'

const TMDB_BASE = 'https://api.themoviedb.org/3'
const IMAGE_BASE = 'https://image.tmdb.org/t/p'
export const TMDB_KEY_STORAGE = 'abe_tmdb_key'
const DEFAULT_KEY = '3fd2be6f0c70a2a598f084ddfb75487c'

export function getTmdbKey() {
  try {
    return (localStorage.getItem(TMDB_KEY_STORAGE) || '').trim() || DEFAULT_KEY
  } catch {
    return DEFAULT_KEY
  }
}

export const imgUrl = (path, size = 'w500') =>
  path ? `${IMAGE_BASE}/${size}${path}` : null

export async function tmdb(path) {
  const separator = path.includes('?') ? '&' : '?'
  return fetchJson(`${TMDB_BASE}${path}${separator}api_key=${encodeURIComponent(getTmdbKey())}`)
}

export const PLAYER_SOURCES = [
  {
    id: 'vidrift',
    label: 'Vidrift',
    movieUrl: (id) => `https://embed.vidrift.net/embed/movie/${id}?sub=en`,
    tvUrl: (id, season, episode) => `https://embed.vidrift.net/embed/tv/${id}/${season}/${episode}?sub=en`,
  },
  {
    id: 'vidsrc',
    label: 'VidSrc',
    movieUrl: (id) => `https://vsembed.su/embed/movie/${id}`,
    tvUrl: (id, season, episode) => `https://vsembed.su/embed/tv/${id}/${season}/${episode}`,
  },
  {
    id: 'vidfast',
    label: 'Vidfast',
    movieUrl: (id) => `https://vidfast.vc/movie/${id}?autoPlay=true`,
    tvUrl: (id, season, episode) => `https://vidfast.vc/tv/${id}/${season}/${episode}?autoPlay=true`,
  },
  {
    id: 'vidlove',
    label: 'Vidlove',
    movieUrl: (id) => `https://player.vidlove.cc/embed/movie/${id}?autoplay=true`,
    tvUrl: (id, season, episode) => `https://player.vidlove.cc/embed/tv/${id}/${season}/${episode}?autoplay=true`,
  },
  {
    id: 'aether',
    label: 'Aether',
    movieUrl: (id) => `https://aether.ist/media/tmdb-movie-${id}`,
    tvUrl: (id, season, episode) => `https://aether.ist/media/tmdb-tv-${id}/${season}/${episode}`,
  },
  {
    id: 'vidnest',
    label: 'Vidnest',
    movieUrl: (id) => `https://vidnest.fun/movie/${id}`,
    tvUrl: (id, season, episode) => `https://vidnest.fun/tv/${id}/${season}/${episode}`,
  },
]

export function sourceUrl(source, mediaType, id, season, episode) {
  if (mediaType === 'tv') return source.tvUrl(id, season || 1, episode || 1)
  return source.movieUrl(id)
}

export function titleOf(item) {
  return item?.title || item?.name || 'Untitled'
}

export function yearOf(item) {
  const date = item?.release_date || item?.first_air_date || ''
  return date ? date.slice(0, 4) : ''
}

export function ratingOf(item) {
  const value = Number(item?.vote_average || 0)
  return value ? value.toFixed(1) : '—'
}
