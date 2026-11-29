import { useCallback, useEffect, useRef, useState } from 'react'
import { ScreenOrientation } from '@capacitor/screen-orientation'

const HLS_RE = /\.m3u8(\?|$)/i
const VIDEO_RE = /\.(mp4|webm|ogg|ogv|mov|m4v)(\?|$)/i
const DASH_RE = /\.mpd(\?|$)/i
const VIDRIFT_ORIGIN = 'https://embed.vidrift.net'

const isVidrift = (url = '') => url.startsWith(`${VIDRIFT_ORIGIN}/`)

function forceEnglishSubs(win) {
  try {
    win?.postMessage({ type: 'vidrift:set', subtitle: 'en' }, VIDRIFT_ORIGIN)
  } catch { /* cross-origin posting can fail before the frame is ready */ }
}

const KIND_LABELS = {
  hls: 'HLS stream',
  video: 'Video file',
  embed: 'Embedded player',
  dash: 'DASH stream',
  empty: 'No stream link',
}

function mediaKind(url = '') {
  if (!url) return 'empty'
  if (DASH_RE.test(url)) return 'dash'
  if (HLS_RE.test(url)) return 'hls'
  if (VIDEO_RE.test(url)) return 'video'
  return 'embed'
}

export default function Player({ item, onClose }) {
  const [status, setStatus] = useState('loading')
  const [engine, setEngine] = useState('')
  const [retryKey, setRetryKey] = useState(0)
  const [forceNative, setForceNative] = useState(false)
  const videoRef = useRef(null)
  const hlsRef = useRef(null)
  const subsForcedRef = useRef(false)

  const kind = item ? mediaKind(item.url) : null
  const isVideo = kind === 'hls' || kind === 'video'

  const close = useCallback(() => {
    if (hlsRef.current) {
      try { hlsRef.current.destroy() } catch { /* ignore */ }
      hlsRef.current = null
    }
    onClose?.()
  }, [onClose])

  // Landscape + fullscreen only on native mobile. Electron/macOS stays in-window;
  // forcing fullscreen there is a common source of renderer crashes.
  const isDesktop = typeof window !== 'undefined' && window.location.protocol === 'file:'

  useEffect(() => {
    if (!item || isDesktop) return
    ScreenOrientation.lock({ orientation: 'landscape' }).catch(() => {})
    try {
      const root = document.documentElement
      if (root.requestFullscreen && !document.fullscreenElement) root.requestFullscreen().catch(() => {})
    } catch { /* fullscreen may be unavailable in the WebView */ }

    return () => {
      ScreenOrientation.unlock().catch(() => {})
      try {
        if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {})
      } catch { /* ignore */ }
    }
  }, [item, isDesktop])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  useEffect(() => {
    setForceNative(false)
    setRetryKey(0)
    setStatus('loading')
    subsForcedRef.current = false
  }, [item])

  // Vidrift's URL `sub` value is only a default: a viewer's saved choice wins.
  // Re-assert English once the player becomes interactive so it actually sticks.
  useEffect(() => {
    if (!item || kind !== 'embed' || !isVidrift(item.url)) return
    const onMessage = (event) => {
      if (event.origin !== VIDRIFT_ORIGIN) return
      if (event.data?.type === 'vidrift:command-error' &&
          event.data?.field === 'subtitle' &&
          ['not-ready', 'click-required'].includes(event.data?.reason)) {
        subsForcedRef.current = false
      }
      if (event.data?.type === 'vidrift:ui-visible' && !subsForcedRef.current) {
        subsForcedRef.current = true
        forceEnglishSubs(event.source)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [item, kind])

  // HLS playback: hls.js where CORS allows it, native HLS as fallback.
  useEffect(() => {
    if (!item || !isVideo) return
    const video = videoRef.current
    if (!video) return

    let cancelled = false
    let native = false
    let stallTimer = null
    setStatus('loading')
    setEngine('')

    const useNative = () => {
      if (native) return true
      native = true
      if (hlsRef.current) {
        try { hlsRef.current.destroy() } catch { /* ignore */ }
        hlsRef.current = null
      }
      setEngine('native')
      setStatus('loading')
      video.src = item.url
      video.load()
      video.play().catch(() => {})
      return true
    }

    const setup = async () => {
      if (kind === 'video') {
        video.src = item.url
        setEngine('native')
        video.load()
        video.play().catch(() => {})
        return
      }

      if (forceNative) {
        useNative()
        return
      }

      try {
        const { default: Hls } = await import('hls.js')
        if (cancelled) return
        if (Hls.isSupported()) {
          const hls = new Hls({ enableWorker: true, lowLatencyMode: true, backBufferLength: 90 })
          hlsRef.current = hls
          setEngine('hls.js')
          hls.loadSource(item.url)
          hls.attachMedia(video)

          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            if (cancelled) return
            clearTimeout(stallTimer)
            setStatus('ready')
            video.play().catch(() => {})
          })

          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (!data?.fatal || cancelled) return
            clearTimeout(stallTimer)
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR && useNative()) return
            if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              try { hls.recoverMediaError(); return } catch { /* fall through */ }
            }
            setStatus('error')
          })

          stallTimer = setTimeout(() => {
            if (!cancelled && video.readyState === 0 && !useNative()) setStatus('error')
          }, 10000)
          return
        }
      } catch (error) {
        console.warn('HLS setup failed:', error)
      }
      if (!cancelled && !useNative()) setStatus('error')
    }

    setup()
    return () => {
      cancelled = true
      clearTimeout(stallTimer)
      if (hlsRef.current) {
        try { hlsRef.current.destroy() } catch { /* ignore */ }
        hlsRef.current = null
      }
      video.removeAttribute('src')
      video.load()
    }
  }, [item, isVideo, kind, retryKey, forceNative])

  // Give embeds a grace period, then show a retry/open-external path.
  useEffect(() => {
    if (!item || kind !== 'embed') return
    setStatus('loading')
    const timer = setTimeout(() => setStatus('error'), 18000)
    return () => clearTimeout(timer)
  }, [item, kind, retryKey])

  if (!item) return null

  const notice =
    kind === 'empty'
      ? { title: 'No stream link', message: 'This item does not have a playable URL yet.' }
      : kind === 'dash'
        ? { title: 'Unsupported stream', message: 'This stream uses DASH/DRM. Open it in a compatible external player.' }
        : status === 'error'
          ? { title: 'Playback failed', message: 'The source may be offline, geo-blocked, or blocking embedded playback.' }
          : null

  const openExternal = () => {
    try {
      const win = window.open(item.url, '_system', 'noopener')
      if (win) return
    } catch { /* fall through */ }
    window.open(item.url, '_blank', 'noopener')
  }

  return (
    <div
      className="player-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onClick={close}
    >
      <div className="player-panel" onClick={(event) => event.stopPropagation()}>
        <header className="player-header">
          <span className={`player-badge ${item.type || 'stream'}`}>{isVideo ? 'LIVE' : 'PLAY'}</span>
          <span className="player-title" title={item.title}>{item.title}</span>
          <button type="button" className="icon-button" onClick={close} aria-label="Close player">✕</button>
        </header>

        <div className="player-body">
          {isVideo && !notice && (
            <video
              ref={videoRef}
              controls
              autoPlay
              playsInline
              referrerPolicy="no-referrer"
              onLoadedData={() => setStatus('ready')}
              onPlaying={() => setStatus('ready')}
              onError={() => setStatus('error')}
            />
          )}

          {kind === 'embed' && (
            <iframe
              key={retryKey}
              src={item.url}
              title={item.title}
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={(event) => {
                setStatus('ready')
                if (isVidrift(item.url) && !subsForcedRef.current) {
                  subsForcedRef.current = true
                  forceEnglishSubs(event.currentTarget.contentWindow)
                }
              }}
            />
          )}

          {notice && (
            <div className="player-notice">
              <div className="player-notice-icon">⚠️</div>
              <strong>{notice.title}</strong>
              <p>{notice.message}</p>
              <div className="player-notice-actions">
                {item.type !== 'channel' && item.type !== 'embed' && (
                  <button type="button" className="button primary" onClick={openExternal}>Open in browser</button>
                )}
                {isVideo ? (
                  <button
                    type="button"
                    className="button ghost"
                    onClick={() => { setForceNative(true); setStatus('loading') }}
                  >
                    Try native player
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button ghost"
                    onClick={() => { setRetryKey((key) => key + 1); setStatus('loading') }}
                  >
                    Retry
                  </button>
                )}
              </div>
            </div>
          )}

          {status === 'loading' && !notice && <div className="spinner" aria-label="Loading" />}
        </div>

        <footer className="player-footer">
          <span className="player-kind">
            {KIND_LABELS[kind] || 'Stream'}
            {engine ? ` · ${engine}` : ''}
          </span>
          <span className="player-actions">
            {item.url && item.type !== 'channel' && item.type !== 'embed' && (
              <button type="button" className="button ghost small" onClick={openExternal}>Open link ↗</button>
            )}
            <button type="button" className="button ghost small" onClick={close}>Close</button>
          </span>
        </footer>
      </div>
    </div>
  )
}
