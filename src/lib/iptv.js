// IPTV data from the iptv-org playlist used by the local iptv UI.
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
    channels.push({
      id: tvgId || `${channels.length}-${url}`,
      name: pending.name || 'Unknown channel',
      logo: pending.logo || '',
      url,
      country,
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
