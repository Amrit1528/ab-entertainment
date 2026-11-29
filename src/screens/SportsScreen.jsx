import { useCallback, useEffect, useMemo, useState } from 'react'
import { loadSportsData } from '../lib/sports'
import { ChipRow, EmptyState, ErrorState, SearchField, Spinner } from '../components/Common'

const TABS = [
  { value: 'live', label: 'Live now' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'channels', label: 'Channels' },
]

function MatchCard({ match, onPlay }) {
  const live = match.status === 'live'
  return (
    <article className="list-card match-card">
      <div className="card-thumb">
        {match.image ? <img src={match.image} alt="" loading="lazy" /> : <span>🏏</span>}
      </div>
      <div className="card-content">
        <div className="card-meta">
          <span className={`status-pill ${live ? 'live' : ''}`}>{live ? '● LIVE' : 'UPCOMING'}</span>
          <span className="card-source">{match.source}</span>
        </div>
        <h3>{[match.home, match.away].filter(Boolean).join(' vs ')}</h3>
        <p>{match.league || match.sport}</p>
        {(match.time || match.sport) && (
          <span className="card-sub">{match.time || match.sport}</span>
        )}
      </div>
      <button
        type="button"
        className="play-button"
        disabled={!match.url}
        onClick={() => onPlay(match.url, [match.home, match.away].filter(Boolean).join(' vs '), 'match')}
        aria-label={`Play ${match.home} vs ${match.away}`}
      >
        {match.url ? '▶' : '—'}
      </button>
    </article>
  )
}

function ChannelCard({ channel, onPlay }) {
  return (
    <button
      type="button"
      className="channel-card"
      onClick={() => onPlay(channel.url, channel.name, 'channel')}
    >
      <div className="channel-logo">
        {channel.logo ? <img src={channel.logo} alt="" loading="lazy" /> : <span>📡</span>}
      </div>
      <span className="channel-name">{channel.name}</span>
      <span className="channel-group">{channel.group}{channel.country ? ` · ${channel.country}` : ''}</span>
    </button>
  )
}

export default function SportsScreen({ onPlay }) {
  const [data, setData] = useState({ matches: [], channels: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('live')
  const [query, setQuery] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await loadSportsData()
      setData(result)
      if (!result.matches.length && !result.channels.length) {
        setError('All sports feeds are currently unreachable.')
      }
    } catch (err) {
      setError(err?.message || 'Unable to load sports feeds')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const matches = useMemo(() => {
    const term = query.trim().toLowerCase()
    return data.matches.filter((match) => {
      if (tab === 'live' && match.status !== 'live') return false
      if (tab === 'upcoming' && match.status === 'live') return false
      if (!term) return true
      return [match.home, match.away, match.league, match.source, match.sport]
        .join(' ')
        .toLowerCase()
        .includes(term)
    })
  }, [data.matches, tab, query])

  const channels = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return data.channels
    return data.channels.filter((channel) =>
      [channel.name, channel.group, channel.country].join(' ').toLowerCase().includes(term)
    )
  }, [data.channels, query])

  return (
    <div className="screen">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Live &amp; upcoming</p>
          <h2>Sports</h2>
        </div>
        <button type="button" className="icon-button" onClick={load} aria-label="Reload sports data" disabled={loading}>
          {loading ? '◌' : '↻'}
        </button>
      </div>

      <SearchField value={query} onChange={setQuery} placeholder="Search matches or channels…" />
      <ChipRow options={TABS} active={tab} onSelect={(value) => value && setTab(value)} />

      {loading && <Spinner label="Loading live sports…" />}

      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && tab !== 'channels' && (
        matches.length ? (
          <div className="card-list">
            {matches.map((match) => <MatchCard key={match.id} match={match} onPlay={onPlay} />)}
          </div>
        ) : (
          <EmptyState icon="🏏" title="No matches found" message="Try another search or switch tabs." />
        )
      )}

      {!loading && !error && tab === 'channels' && (
        channels.length ? (
          <>
            <p className="result-count">{channels.length} channels</p>
            <div className="channel-grid">
              {channels.map((channel) => <ChannelCard key={channel.id} channel={channel} onPlay={onPlay} />)}
            </div>
          </>
        ) : (
          <EmptyState icon="📡" title="No channels found" message="The live channel sheet may be unavailable." />
        )
      )}
    </div>
  )
}
