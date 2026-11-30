import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  PLAYER_SOURCES,
  imgUrl,
  ratingOf,
  sourceUrl,
  titleOf,
  tmdb,
  yearOf,
} from '../lib/tmdb'
import { EmptyState, ErrorState, PosterCard, SearchField, Spinner } from '../components/Common'
import {
  clearRecentWatches,
  findWatch,
  loadRecentWatches,
} from '../lib/watchHistory'

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`
}

function recentMeta(entry) {
  const parts = [entry.mediaType === 'tv' ? `S${entry.season}E${entry.episode}` : 'Movie']
  const fraction = entry.duration ? entry.position / entry.duration : 0
  if (fraction >= 0.98) parts.push('Finished')
  else if (entry.duration && entry.position > 0) parts.push(`${formatDuration(entry.duration - entry.position)} left`)
  else parts.push('Resume')
  return parts.join(' · ')
}

function recentPercent(entry) {
  if (!entry.duration) return 0
  return Math.min(100, Math.max(0, (entry.position / entry.duration) * 100))
}

export default function NetScreen({ onPlay }) {
  const [mediaType, setMediaType] = useState('movie')
  const [query, setQuery] = useState('')
  const [items, setItems] = useState([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [detail, setDetail] = useState(null)
  const [detailType, setDetailType] = useState('movie')
  const [seasons, setSeasons] = useState([])
  const [season, setSeason] = useState(1)
  const [episodes, setEpisodes] = useState([])
  const [episode, setEpisode] = useState(1)
  const [detailLoading, setDetailLoading] = useState(false)
  const [sourceId, setSourceId] = useState('vidrift')
  const [recent, setRecent] = useState(() => loadRecentWatches())

  useEffect(() => {
    const refresh = () => setRecent(loadRecentWatches())
    refresh()
    window.addEventListener('abe:watch-history', refresh)
    return () => window.removeEventListener('abe:watch-history', refresh)
  }, [])

  const fetchPage = useCallback(async (type, targetPage, term, append) => {
    const path = term
      ? `/search/${type}?query=${encodeURIComponent(term)}&page=${targetPage}`
      : `/${type}/popular?page=${targetPage}`
    const data = await tmdb(path)
    const results = Array.isArray(data.results) ? data.results : []
    setItems((current) => (append ? [...current, ...results] : results))
    setHasMore(Boolean(data.total_pages && targetPage < data.total_pages && !term))
    setPage(targetPage)
  }, [])

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      await fetchPage(mediaType, 1, query.trim(), false)
    } catch (err) {
      setError(err?.message || 'TMDB is unreachable')
    } finally {
      setLoading(false)
    }
  }, [fetchPage, mediaType, query])

  // Debounce typing; reset to page 1 on every new term/type.
  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(async () => {
      setLoading(true)
      setError('')
      try {
        await fetchPage(mediaType, 1, query.trim(), false)
      } catch (err) {
        if (!cancelled) setError(err?.message || 'TMDB is unreachable')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, query ? 450 : 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [fetchPage, mediaType, query])

  const loadMore = async () => {
    if (!hasMore || loading) return
    setLoading(true)
    try {
      await fetchPage(mediaType, page + 1, '', true)
    } catch (err) {
      setError(err?.message || 'Unable to load more')
    } finally {
      setLoading(false)
    }
  }

  const openDetail = async (item, type) => {
    const saved = findWatch(type, item.id)
    const initialSeason = type === 'tv' ? Number(saved?.season) || 1 : 1
    const initialEpisode = type === 'tv' ? Number(saved?.episode) || 1 : 1
    setDetail(item)
    setDetailType(type)
    setSeasons([])
    setEpisodes([])
    setSeason(initialSeason)
    setEpisode(initialEpisode)
    setSourceId(saved?.sourceId || 'vidrift')
    setDetailLoading(true)
    try {
      if (type === 'tv') {
        const show = await tmdb(`/tv/${item.id}`)
        setDetail(show)
        const list = Array.isArray(show.seasons) ? show.seasons.filter((s) => s.season_number > 0) : []
        setSeasons(list)
        if (list.length) {
          const seasonNumber = list.some((entry) => entry.season_number === initialSeason)
            ? initialSeason
            : list[0].season_number
          setSeason(seasonNumber)
          const seasonData = await tmdb(`/tv/${item.id}/season/${seasonNumber}`)
          const episodeList = Array.isArray(seasonData.episodes) ? seasonData.episodes : []
          setEpisodes(episodeList)
          if (seasonNumber !== initialSeason ||
              !episodeList.some((entry) => entry.episode_number === initialEpisode)) {
            setEpisode(episodeList[0]?.episode_number || 1)
          }
        }
      }
    } catch (err) {
      setError(err?.message || 'Unable to load details')
    } finally {
      setDetailLoading(false)
    }
  }

  const selectSeason = async (value) => {
    const selected = Number(value)
    setSeason(selected)
    setEpisode(1)
    setEpisodes([])
    setDetailLoading(true)
    try {
      const data = await tmdb(`/tv/${detail.id}/season/${selected}`)
      setEpisodes(Array.isArray(data.episodes) ? data.episodes : [])
    } catch (err) {
      setError(err?.message || 'Unable to load episodes')
    } finally {
      setDetailLoading(false)
    }
  }

  const selectedEpisode = useMemo(
    () => episodes.find((entry) => entry.episode_number === Number(episode)),
    [episodes, episode]
  )

  const play = () => {
    const source = PLAYER_SOURCES.find((entry) => entry.id === sourceId) || PLAYER_SOURCES[0]
    const title = titleOf(detail)
    const url = sourceUrl(source, detailType, detail.id, season, episode)
    onPlay(
      url,
      detailType === 'tv' ? `${title} · S${season}E${episode}` : title,
      'embed',
      {
        mediaType: detailType,
        id: detail.id,
        title,
        posterPath: detail.poster_path,
        backdropPath: detail.backdrop_path,
        season: detailType === 'tv' ? Number(season) : null,
        episode: detailType === 'tv' ? Number(episode) : null,
        episodeTitle: selectedEpisode?.name || '',
        sourceId: source.id,
      }
    )
  }

  const resumeRecent = (entry) => {
    const source = PLAYER_SOURCES.find((item) => item.id === entry.sourceId) || PLAYER_SOURCES[0]
    const url = sourceUrl(source, entry.mediaType, entry.id, entry.season || 1, entry.episode || 1)
    const title = entry.mediaType === 'tv'
      ? `${entry.title} · S${entry.season}E${entry.episode}`
      : entry.title
    onPlay(url, title, 'embed', {
      mediaType: entry.mediaType,
      id: entry.id,
      title: entry.title,
      posterPath: entry.posterPath,
      backdropPath: entry.backdropPath,
      season: entry.season,
      episode: entry.episode,
      episodeTitle: entry.episodeTitle,
      sourceId: source.id,
    })
  }

  const clearRecent = () => {
    if (window.confirm('Clear all recent watches?')) clearRecentWatches()
  }

  return (
    <div className="screen">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">TMDB catalog</p>
          <h2>MadCineAma</h2>
          <p className="screen-subtitle">Movies & Series from Around the Globe</p>
        </div>
        <button type="button" className="icon-button" onClick={reload} aria-label="Reload" disabled={loading}>
          {loading ? '◌' : '↻'}
        </button>
      </div>

      {!query.trim() && recent.length > 0 && (
        <section className="recent-block">
          <div className="recent-head">
            <span className="filter-label">Recent watches</span>
            <button type="button" className="recent-clear" onClick={clearRecent}>Clear</button>
          </div>
          <div className="recent-row">
            {recent.map((entry) => (
              <button
                type="button"
                key={entry.key}
                className="recent-card"
                onClick={() => resumeRecent(entry)}
              >
                <span className="recent-thumb">
                  {imgUrl(entry.posterPath || entry.backdropPath, 'w185')
                    ? <img src={imgUrl(entry.posterPath || entry.backdropPath, 'w185')} alt="" loading="lazy" />
                    : <span className="recent-placeholder">🎬</span>}
                  <span className="recent-progress">
                    <span style={{ width: `${recentPercent(entry)}%` }} />
                  </span>
                </span>
                <span className="recent-title">{entry.title}</span>
                <span className="recent-meta">{recentMeta(entry)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <SearchField
        value={query}
        onChange={setQuery}
        placeholder={mediaType === 'movie' ? 'Search movies…' : 'Search TV series…'}
      />

      <div className="segmented">
        <button type="button" className={mediaType === 'movie' ? 'active' : ''} onClick={() => setMediaType('movie')}>
          Movies
        </button>
        <button type="button" className={mediaType === 'tv' ? 'active' : ''} onClick={() => setMediaType('tv')}>
          TV Series
        </button>
      </div>

      {loading && !items.length && <Spinner label="Loading titles…" />}
      {!loading && error && !items.length && <ErrorState message={error} onRetry={reload} />}

      {items.length > 0 && (
        <>
          <div className="poster-grid">
            {items.map((item) => (
              <PosterCard
                key={`${mediaType}-${item.id}`}
                image={imgUrl(item.poster_path || item.backdrop_path, 'w342')}
                title={titleOf(item)}
                subtitle={`${yearOf(item)} · ★ ${ratingOf(item)}`}
                onClick={() => openDetail(item, mediaType)}
              />
            ))}
          </div>
          {hasMore && (
            <button type="button" className="button ghost load-more" onClick={loadMore} disabled={loading}>
              {loading ? 'Loading…' : 'Load more'}
            </button>
          )}
        </>
      )}

      {!loading && !error && !items.length && (
        <EmptyState icon="🎬" title="Nothing found" message="Try another search term." />
      )}

      {detail && (
        <div className="detail-overlay" onClick={() => setDetail(null)}>
          <div className="detail-panel" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="detail-close icon-button" onClick={() => setDetail(null)} aria-label="Close">✕</button>
            <div className="detail-hero">
              {imgUrl(detail.backdrop_path || detail.poster_path, 'w780') && (
                <img src={imgUrl(detail.backdrop_path || detail.poster_path, 'w780')} alt="" />
              )}
              <div className="detail-hero-copy">
                <h3>{titleOf(detail)}</h3>
                <p className="detail-meta">
                  {yearOf(detail)} · ★ {ratingOf(detail)} · {detailType === 'tv' ? 'TV series' : 'Movie'}
                </p>
              </div>
            </div>

            <p className="detail-overview">{detail.overview || 'No description available.'}</p>

            {detailType === 'tv' && (
              <div className="episode-picker">
                <label>
                  Season
                  <select value={season} onChange={(event) => selectSeason(event.target.value)}>
                    {(seasons.length ? seasons : [{ season_number: 1, name: 'Season 1' }]).map((entry) => (
                      <option key={entry.season_number} value={entry.season_number}>
                        {entry.name || `Season ${entry.season_number}`}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Episode
                  <select value={episode} onChange={(event) => setEpisode(Number(event.target.value))}>
                    {(episodes.length ? episodes : [{ episode_number: 1, name: 'Episode 1' }]).map((entry) => (
                      <option key={entry.episode_number} value={entry.episode_number}>
                        {entry.episode_number}. {entry.name || 'Episode'}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {detailLoading && <Spinner label="Loading episodes…" />}

            {selectedEpisode?.overview && <p className="episode-overview">{selectedEpisode.overview}</p>}

            <p className="source-note">Choose a player source, then press Play. Vidrift is selected by default with Hindi audio (when available) and English subtitles on.</p>
            <div className="source-grid">
              {PLAYER_SOURCES.map((source) => (
                <button
                  type="button"
                  key={source.id}
                  className={`button source-button${source.id === sourceId ? ' active' : ''}`}
                  onClick={() => setSourceId(source.id)}
                >
                  {source.label}
                </button>
              ))}
            </div>
            <button type="button" className="button primary watch-button" onClick={play}>▶ Play</button>
          </div>
        </div>
      )}
    </div>
  )
}
