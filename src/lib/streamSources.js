// Channel overrides for sources that have gone offline.
//
// The LIVE CHANNELS sheet still points a lot of channels at two embed hosts
// that no longer work:
//   • epiembeds.online  — domain no longer resolves (NXDOMAIN)
//   • exmxbxe.cfd       — resolves, but the server never responds
//
// DaddyLiveHD carries the same channels with stable numeric stream pages.
// We only rewrite a URL when it points at one of those dead hosts *and* we
// have a known channel mapping, so a future sheet fix wins automatically.

export const DADDY_STREAM_BASE = 'https://thedaddy.li/stream/stream-';

// Main Willow Cricket feed; used as the playback target for live Willow
// matches (their original URLs are DASH/DRM and cannot play in a browser).
export const WILLOW_LIVE_URL = `${DADDY_STREAM_BASE}346.php`;

const DEAD_EMBED_HOSTS = new Set(['epiembeds.online', 'exmxbxe.cfd']);

// Normalized sheet channel name → DaddyLiveHD channel id.
const DADDY_CHANNEL_IDS = {
  // TNT Sports
  'TNT SPORTS 1': 31,
  'TNT SPORTS 2': 32,
  'TNT SPORTS 3': 33,
  'TNT SPORTS 4': 34,
  'TNT USA': 338,

  // Sky Sports UK
  'SKY SPORTS PLUS': 36,
  'SKY SPORTS ACTION': 37,
  'SKY SPORTS CRICKET': 65,
  'SKY SPORTS F1': 60,
  'SKY SPORTS FOOTBALL': 35,
  'SKY SPORTS MIX': 449,
  'SKY SPORTS NEWS': 366,
  'SKY SPORTS PREMIER LEAGUE': 130,
  'SKY SPORTS RACING': 554,
  'SKY SPORTS MAIN EVENT': 38,
  'SKY SPORTS TENNIS': 46,
  'SKY SPORTS GOLF': 70,

  // Sky Sports NZ
  'SKY SPORTS 1': 588,
  'SKY SPORTS 2': 589,
  'SKY SPORTS 3': 590,
  'SKY SPORTS 4': 591,
  'SKY SPORTS 5': 592,
  'SKY SPORTS 6': 593,
  'SKY SPORTS 7': 594,
  'SKY SPORTS 8': 595,
  'SKY SPORTS 9': 596,

  // Sky Sports Italy
  'SKY SPORTS 24': 869,
  'SKY SPORTS UNO': 461,

  // Willow
  'WILLOW BY CRICBUZZ': 346,
  'WILLOW 2': 598,

  // Fox Network (AU Fox Sports / Fox Cricket)
  'FOX-501': 369,
  'FOX-502': 820,
  'FOX-503': 821,
  'FOX-504': 822,
  'FOX-505': 823,
  'FOX-506': 824,
  'FOX-507': 825,
  'FOX-USA': 54,
  FS1: 39,
  FS2: 758,

  // Sony Ten
  'SONY SPORTS TEN 1': 885,
  'SONY SPORTS TEN 2': 886,
  'SONY SPORTS TEN 3': 887,

  // ESPN
  'ESPN 1': 44,
  'ESPN 2': 45,
  'ESPN DESPORTS': 375,
  'ESPN NEWS': 288,
  ESPNU: 316,

  // Other affected channels
  'BEIN SPORTS USA': 425,
  'TSN CANDA 1': 111,
  'CARTOON NETWORK (CN)': 339,
  'NICKELODEON (NICK)': 330,
};

export const normalizeChannelName = (name = '') =>
  name.toUpperCase().replace(/\s+/g, ' ').trim();

const hostnameOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
};

/**
 * Return a browser-friendly playback URL for a sheet channel.
 * Channels on live hosts are returned untouched; channels on the dead embed
 * hosts are remapped to the matching DaddyLiveHD stream page when known.
 */
export function resolveChannelUrl(channel = {}) {
  const raw = (channel.watch_url || channel.url || '').trim();
  if (!raw || !DEAD_EMBED_HOSTS.has(hostnameOf(raw))) return raw;
  const id = DADDY_CHANNEL_IDS[normalizeChannelName(channel.channel_name || channel.name)];
  return id ? `${DADDY_STREAM_BASE}${id}.php` : raw;
}
