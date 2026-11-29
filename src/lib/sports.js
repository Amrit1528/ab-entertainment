// Sports data from the crickWatcher feeds.
// Feeds: FanCode, SonyLIV, Willow and the LIVE CHANNELS Google Sheet.

import { fetchJson, fetchText } from './fetch.js'
import { resolveChannelUrl, WILLOW_LIVE_URL } from './streamSources.js'

const SHEET_ID = '1UcPVLGxSTJmAdtfPHsA_f5VCtbABwVdwef-va512HQU'
const SHEET_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=LIVE%20CHANNELS`

const FEEDS = {
  fancode: 'https://raw.githubusercontent.com/kajju027/Fancode-Events-Json/main/fan.json',
  sonyliv: 'https://raw.githubusercontent.com/kajju027/SonyLiv-Events-Json/refs/heads/main/sonyliv.json',
  willow: 'https://sonujson-v7.pages.dev/Data/willow.json',
}

function parseCSV(text) {
  const rows = []
  let current = ''
  let inQuotes = false
  let row = []
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const next = text[i + 1]
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        current += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        current += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(current.trim())
      current = ''
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && next === '\n') i++
      row.push(current.trim())
      if (row.some((cell) => cell)) rows.push(row)
      row = []
      current = ''
    } else {
      current += ch
    }
  }
  if (current || row.length) {
    row.push(current.trim())
    if (row.some((cell) => cell)) rows.push(row)
  }
  return rows
}

function rowsToObjects(rows) {
  if (rows.length < 2) return []
  const headers = rows[0].map((h) =>
    h.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')
  )
  return rows.slice(1).map((row) => {
    const item = {}
    headers.forEach((header, index) => {
      item[header] = (row[index] || '').trim()
    })
    return item
  })
}

function splitTeams(title = '') {
  const parts = String(title).split(/\s+vs\.?\s+/i)
  return { home: parts[0]?.trim() || String(title), away: parts[1]?.trim() || '' }
}

function statusOf(value) {
  const status = String(value || '').toLowerCase()
  if (status === 'live') return 'live'
  if (status.includes('upcoming') || status.includes('scheduled')) return 'upcoming'
  return status || 'upcoming'
}

function normalizeFanCode(match) {
  const { home, away } = splitTeams(match.title)
  return {
    id: `fan-${match.match_id}`,
    home,
    away,
    league: match.tournament || 'FanCode',
    time: match.startTime || '',
    status: statusOf(match.status),
    sport: match.category || 'Sport',
    image: match.image || '',
    url: match.cnptv_cdn || match.stream_url || '',
    source: 'FanCode',
  }
}

function normalizeSonyLiv(match) {
  const { home, away } = splitTeams(match.match_name)
  return {
    id: `sony-${match.match_id}`,
    home,
    away,
    league: match.event_name || 'SonyLIV',
    time: String(match.match_name || '').split(' - ')[1] || '',
    status: statusOf(match.status),
    sport: match.category || 'Sport',
    image: match.poster || '',
    url: match.video_url || match.dai_url || match.pub_url || '',
    source: 'SonyLIV',
  }
}

function normalizeWillow(match) {
  const event = match.event_name || ''
  const parts = event.split(' - ')
  const { home, away } = splitTeams(parts[parts.length - 1])
  const status = statusOf(match.status)
  const original =
    match.CnpTV?.akamai_server1 ||
    match.CnpTV?.fastly_server1 ||
    match.CnpTV?.amazon_server1 ||
    match.CnpTV?.cloudfront_server1 ||
    match.stream_url ||
    ''
  const isDrmDash = /\.mpd(\?|$)/i.test(original)
  return {
    id: `willow-${match.id}`,
    home,
    away,
    league: parts.slice(0, -1).join(' - ') || 'Willow',
    time: match.time || '',
    status,
    sport: 'Cricket',
    image: match.image || '',
    url: status === 'live' && (!original || isDrmDash) ? WILLOW_LIVE_URL : original,
    source: 'Willow',
  }
}

function matchArray(value) {
  if (Array.isArray(value)) return value
  if (value?.matches) return value.matches
  if (value?.Matches) return value.Matches
  return []
}

async function loadMatches() {
  const results = await Promise.allSettled([
    fetchJson(FEEDS.fancode),
    fetchJson(FEEDS.sonyliv),
    fetchJson(FEEDS.willow),
  ])

  const matches = []
  if (results[0].status === 'fulfilled') matches.push(...matchArray(results[0].value).map(normalizeFanCode))
  if (results[1].status === 'fulfilled') matches.push(...matchArray(results[1].value).map(normalizeSonyLiv))
  if (results[2].status === 'fulfilled') matches.push(...matchArray(results[2].value).map(normalizeWillow))

  return matches
    .filter((match) => match.status !== 'finished' && match.status !== 'completed')
    .sort((a, b) => (a.status === 'live' ? 0 : 1) - (b.status === 'live' ? 0 : 1))
}

async function loadChannels() {
  const text = await fetchText(SHEET_URL)
  return rowsToObjects(parseCSV(text))
    .map((channel) => {
      const watchUrl = resolveChannelUrl(channel)
      let group = channel.group || channel.channel_group || 'Sports'
      if (!group || group.toLowerCase() === 'false') group = 'Sports'
      return {
        id: `cw-${channel.channel_name || watchUrl}`,
        name: channel.channel_name || 'Unknown channel',
        logo: channel.icon_url || '',
        group,
        country: channel.country || channel.country_ || '',
        quality: channel.quality || '',
        status: channel.status_live_off || '',
        url: watchUrl,
        source: 'crickWatcher',
      }
    })
    .filter((channel) => channel.url && channel.name)
}

export async function loadSportsData() {
  const [matches, channels] = await Promise.allSettled([loadMatches(), loadChannels()])
  return {
    matches: matches.status === 'fulfilled' ? matches.value : [],
    channels: channels.status === 'fulfilled' ? channels.value : [],
  }
}
