import { useCallback, useEffect, useMemo, useState } from 'react'
import { countryKeywords, countryName, facets, loadIptvChannels } from '../lib/iptv'
import { ChipRow, EmptyState, ErrorState, SearchField, Spinner } from '../components/Common'

let cachedChannels = null
const PAGE_SIZE = 120

export default function TvScreen({ onPlay }) {
  const [channels, setChannels] = useState(cachedChannels || [])
  const [loading, setLoading] = useState(!cachedChannels)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [country, setCountry] = useState('')
  const [group, setGroup] = useState('')
  const [visible, setVisible] = useState(PAGE_SIZE)

  const load = useCallback(async (force = false) => {
    if (cachedChannels && !force) {
      setChannels(cachedChannels)
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const list = await loadIptvChannels()
      cachedChannels = list
      setChannels(list)
    } catch (err) {
      setError(err?.message || 'Unable to load the IPTV playlist')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const availableFacets = useMemo(() => facets(channels), [channels])

  const countryOptions = useMemo(
    () => availableFacets.countries.map(({ value, count }) => ({
      value,
      label: `${channels.find((c) => c.country === value)?.flag || '🌐'} ${value.toUpperCase()} (${count})`,
    })),
    [availableFacets.countries, channels]
  )

  const groupOptions = useMemo(
    () => availableFacets.groups.map(({ value, count }) => ({ value, label: `${value} (${count})` })),
    [availableFacets.groups]
  )

  // Map country codes, names and aliases ("in", "india", "usa", "uk"…) to the
  // code used by the playlist, so the search box can filter by country.
  const countryLookup = useMemo(() => {
    const map = new Map()
    channels.forEach((channel) => {
      if (!channel.country) return
      countryKeywords(channel.country).forEach((keyword) => {
        if (keyword.length > 1 && !map.has(keyword)) map.set(keyword, channel.country)
      })
    })
    return map
  }, [channels])

  const { filtered, resultCountry } = useMemo(() => {
    const rawTerm = query.trim().toLowerCase()
    const explicitCountry = rawTerm.startsWith('country:')
    const term = explicitCountry ? rawTerm.slice(8).trim() : rawTerm
    const countryFromTerm = countryLookup.get(term) || ''
    const list = channels.filter((channel) => {
      if (country && channel.country !== country) return false
      if (group && !channel.groups.includes(group)) return false
      if (!term) return true
      if (countryFromTerm) return channel.country === countryFromTerm
      if (explicitCountry) return false
      return channel.searchText.includes(term)
    })
    return { filtered: list, resultCountry: countryName(countryFromTerm || country) }
  }, [channels, query, country, group, countryLookup])

  useEffect(() => { setVisible(PAGE_SIZE) }, [query, country, group])

  return (
    <div className="screen">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Global live TV</p>
          <h2>TV Channels</h2>
          <p className="screen-subtitle">Thousands of Live TV Channels from Around the Globe</p>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={() => load(true)}
          aria-label="Reload playlist"
          disabled={loading}
        >
          {loading ? '◌' : '↻'}
        </button>
      </div>

      <SearchField value={query} onChange={setQuery} placeholder="Search channels or countries…" />

      <div className="filter-block">
        <span className="filter-label">Country</span>
        <ChipRow options={countryOptions} active={country} onSelect={setCountry} />
      </div>
      <div className="filter-block">
        <span className="filter-label">Category</span>
        <ChipRow options={groupOptions} active={group} onSelect={setGroup} />
      </div>

      {loading && <Spinner label="Loading channel playlist…" />}
      {!loading && error && <ErrorState message={error} onRetry={() => load(true)} />}

      {!loading && !error && (
        <>
          <p className="result-count">
            {filtered.length} channels{resultCountry ? ` · ${resultCountry}` : ''}
          </p>
          {filtered.length ? (
            <>
              <div className="channel-grid">
                {filtered.slice(0, visible).map((channel) => (
                  <button
                    type="button"
                    key={channel.id}
                    className="channel-card"
                    onClick={() => onPlay(channel.url, channel.name, 'channel')}
                  >
                    <div className="channel-logo">
                      {channel.logo ? <img src={channel.logo} alt="" loading="lazy" /> : <span>{channel.flag}</span>}
                    </div>
                    <span className="channel-name">{channel.name}</span>
                    <span className="channel-group">{channel.flag} {channel.group}</span>
                  </button>
                ))}
              </div>
              {visible < filtered.length && (
                <button type="button" className="button ghost load-more" onClick={() => setVisible((n) => n + PAGE_SIZE)}>
                  Load more ({filtered.length - visible} remaining)
                </button>
              )}
            </>
          ) : (
            <EmptyState icon="📺" title="No channels found" message="Try a different country, category, or search term." />
          )}
        </>
      )}
    </div>
  )
}
