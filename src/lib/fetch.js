// Small network helpers shared by all three sources.
// A user-supplied proxy can be set in Settings; it is appended to data
// requests (not media requests) as "?url=<encoded target>".

export const PROXY_KEY = 'abe_proxy_url'

export function proxyUrl(url) {
  let prefix = ''
  try {
    prefix = (localStorage.getItem(PROXY_KEY) || '').trim()
  } catch {
    prefix = ''
  }
  if (!prefix || !url) return url
  const sep = prefix.includes('?') ? '&' : '?'
  return `${prefix}${sep}url=${encodeURIComponent(url)}`
}

export async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const incoming = options.signal
  if (incoming) {
    if (incoming.aborted) controller.abort()
    else incoming.addEventListener('abort', () => controller.abort(), { once: true })
  }
  try {
    return await fetch(proxyUrl(url), { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function withRetry(url, retries, timeoutMs, parser) {
  let lastError
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetchWithTimeout(url, { headers: { Accept: '*/*' } }, timeoutMs)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return await parser(response)
    } catch (error) {
      lastError = error
      if (attempt < retries) await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)))
    }
  }
  throw lastError || new Error('Request failed')
}

export const fetchText = (url, retries = 2, timeoutMs = 20000) =>
  withRetry(url, retries, timeoutMs, (response) => response.text())

export const fetchJson = (url, retries = 2, timeoutMs = 15000) =>
  withRetry(url, retries, timeoutMs, (response) => response.json())
