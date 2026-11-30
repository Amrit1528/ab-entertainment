// Live TV playlist data and parsing.
// Parsed in the app so no local Node/proxy server is required on mobile.

import { fetchText } from './fetch.js'

export const IPTV_PLAYLIST = 'https://iptv-org.github.io/iptv/index.m3u'

const FLAGS = {
  us: '🇺🇸', uk: '🇬🇧', gb: '🇬🇧', in: '🇮🇳', ca: '🇨🇦', au: '🇦🇺',
  de: '🇩🇪', fr: '🇫🇷', es: '🇪🇸', it: '🇮🇹', nl: '🇳🇱', br: '🇧🇷',
  ru: '🇷🇺', ua: '🇺🇦', pk: '🇵🇰', bd: '🇧🇩', lk: '🇱🇰', nz: '🇳🇿',
  za: '🇿🇦', jp: '🇯🇵', kr: '🇰🇷', cn: '🇨🇳', tr: '🇹🇷', ar: '🇦🇷',
  mx: '🇲🇽', se: '🇸🇪', no: '🇳🇴', fi: '🇫🇮', dk: '🇩🇰', pl: '🇵🇱',
  ch: '🇨🇭', at: '🇦🇹', be: '🇧🇪', ie: '🇮🇪', sg: '🇸🇬', my: '🇲🇾',
  id: '🇮🇩', th: '🇹🇭', vn: '🇻🇳', ph: '🇵🇭', ae: '🇦🇪', sa: '🇸🇦',
}

export function countryFlag(code = '') {
  return FLAGS[String(code).toLowerCase()] || '🌐'
}

// Full names let the TV search box match "India" or "United States", not just
// the two-letter code parsed out of tvg-id. Intl covers every ISO code in the
// playlist; the map keeps common ones stable and handles non-ISO "uk".
const COUNTRY_NAMES = {
  us: 'United States', uk: 'United Kingdom', gb: 'United Kingdom', in: 'India',
  ca: 'Canada', au: 'Australia', de: 'Germany', fr: 'France', es: 'Spain',
  it: 'Italy', nl: 'Netherlands', br: 'Brazil', ru: 'Russia', ua: 'Ukraine',
  pk: 'Pakistan', bd: 'Bangladesh', lk: 'Sri Lanka', nz: 'New Zealand',
  za: 'South Africa', jp: 'Japan', kr: 'South Korea', cn: 'China', tr: 'Turkey',
  ar: 'Argentina', mx: 'Mexico', se: 'Sweden', no: 'Norway', fi: 'Finland',
  dk: 'Denmark', pl: 'Poland', ch: 'Switzerland', at: 'Austria', be: 'Belgium',
  ie: 'Ireland', sg: 'Singapore', my: 'Malaysia', id: 'Indonesia', th: 'Thailand',
  vn: 'Vietnam', ph: 'Philippines', ae: 'United Arab Emirates', sa: 'Saudi Arabia',
}

const REGION_NAMES = (() => {
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      return new Intl.DisplayNames(['en'], { type: 'region' })
    }
  } catch { /* older WebViews fall back to the map above */ }
  return null
})()

export function countryName(code = '') {
  const key = String(code).toLowerCase().trim()
  if (!key) return ''
  if (COUNTRY_NAMES[key]) return COUNTRY_NAMES[key]
  try {
    const iso = key.toUpperCase()
    const name = REGION_NAMES?.of(iso)
    if (name && name.toUpperCase() !== iso && !/unknown/i.test(name)) return name
  } catch { /* unknown or non-ISO code */ }
  return ''
}

const COUNTRY_ALIASES = {
  us: ['usa', 'america', 'american', 'united states of america'],
  uk: ['gb', 'great britain', 'britain', 'england', 'british'],
  gb: ['uk', 'great britain', 'britain', 'england', 'british'],
  in: ['indian', 'bharat'],
  kr: ['korea', 'korean'],
  ru: ['russian federation', 'russian'],
  cn: ['chinese'],
  jp: ['japanese'],
  de: ['german'],
  fr: ['french'],
  es: ['spanish'],
  it: ['italian'],
  br: ['brazilian'],
  ca: ['canadian'],
  au: ['australian'],
}

export function countryKeywords(code = '') {
  const key = String(code).toLowerCase().trim()
  if (!key) return []
  return [...new Set([key, countryName(key), ...(COUNTRY_ALIASES[key] || [])]
    .filter(Boolean)
    .map((value) => value.toLowerCase()))]
}

function parseAttributes(line) {
  const attrs = {}
  const regex = /([\w-]+)="([^"]*)"/g
  let match
  while ((match = regex.exec(line)) !== null) attrs[match[1]] = match[2]
  return attrs
}

export function parseM3U(text) {
  const channels = []
  const lines = String(text).split(/\r?\n/)
  let pending = null
  let userAgent = ''

  const commit = (url) => {
    if (!pending || !url) {
      pending = null
      return
    }
    const tvgId = pending.tvgId || ''
    const codeMatch = tvgId.match(/\.([a-z]{2})(?:@|$)/i)
    const country = (codeMatch?.[1] || pending.country || '').toLowerCase()
    const groups = (pending.group || 'Other').split(';').map((g) => g.trim()).filter(Boolean)
    const keywords = countryKeywords(country)
    channels.push({
      id: tvgId || `${channels.length}-${url}`,
      name: pending.name || 'Unknown channel',
      logo: pending.logo || '',
      url,
      country,
      countryName: countryName(country),
      countryKeywords: keywords,
      searchText: [pending.name, groups.join(' '), country, ...keywords, url]
        .filter(Boolean)
        .join(' ')
        .toLowerCase(),
      flag: countryFlag(country),
      groups,
      group: groups[0] || 'Other',
      userAgent,
    })
    pending = null
    userAgent = ''
  }

  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith('#EXTM3U')) continue
    if (line.startsWith('#EXTVLCOPT:')) {
      const match = line.match(/^#EXTVLCOPT:http-user-agent=(.*)$/i)
      if (match) userAgent = match[1]
      continue
    }
    if (line.startsWith('#EXTINF:')) {
      const attrs = parseAttributes(line)
      const name = line.includes(',') ? line.slice(line.indexOf(',') + 1).trim() : ''
      pending = {
        name,
        logo: attrs['tvg-logo'] || '',
        tvgId: attrs['tvg-id'] || '',
        group: attrs['group-title'] || 'Other',
        country: attrs['tvg-country'] || '',
      }
      continue
    }
    if (line.startsWith('#')) continue
    if (!/^https?:\/\//i.test(line)) continue
    commit(line)
  }

  return channels
}

export async function loadIptvChannels() {
  const text = await fetchText(IPTV_PLAYLIST, 2, 30000)
  const channels = parseM3U(text)
  if (!channels.length) throw new Error('Playlist contained no channels')
  return channels
}

export function facets(channels) {
  const countries = new Map()
  const groups = new Map()
  channels.forEach((channel) => {
    if (channel.country) countries.set(channel.country, (countries.get(channel.country) || 0) + 1)
    channel.groups.forEach((group) => groups.set(group, (groups.get(group) || 0) + 1))
  })
  const toList = (map, limit) =>
    [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([value, count]) => ({ value, count }))
  return { countries: toList(countries, 40), groups: toList(groups, 30) }
}
