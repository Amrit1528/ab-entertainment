import { useCallback, useEffect, useRef, useState } from 'react'
import { ScreenOrientation } from '@capacitor/screen-orientation'
import { getResumePosition, saveWatchProgress, startWatch } from '../lib/watchHistory'

const HLS_RE = /\.m3u8(\?|$)/i
const VIDEO_RE = /\.(mp4|webm|ogg|ogv|mov|m4v)(\?|$)/i
const DASH_RE = /\.mpd(\?|$)/i
const VIDRIFT_ORIGIN = 'https://embed.vidrift.net'

const isVidrift = (url = '') => url.startsWith(`${VIDRIFT_ORIGIN}/`)

const postVidrift = (win, message) => {
  try {
    win?.postMessage(message, VIDRIFT_ORIGIN)
  } catch { /* cross-origin posting can fail before the frame is ready */ }
}

function forceEnglishSubs(win) {
  postVidrift(win, { type: 'vidrift:set', subtitle: 'en' })
}

// Vidrift audio labels look like "Hindi", "Hindi · Orion" or a bare "hi"/"hin" code.
// Devanagari spellings appear on some dubs, so accept those too.
const isHindiAudio = (label = '') => {
  const name = String(label).split(' · ')[0].trim().toLowerCase()
  return /^(hi|hin|hindi|hindī)$/.test(name) || /hindi|hindī|हिन्दी|हिंदी/.test(name)
}

// Direct HLS streams (if a movies/series source ever returns one) expose tracks
// on hls.js. Keep the viewer's Hindi preference there as well.
function selectHindiHlsAudio(hls, isMovieOrSeries) {
  if (!isMovieOrSeries || !hls?.audioTracks?.length) return
  const current = hls.audioTracks[hls.audioTrack]
  if (isHindiAudio(current?.name) || isHindiAudio(current?.lang)) return
  const index = hls.audioTracks.findIndex(
    (track) => isHindiAudio(track.name) || isHindiAudio(track.lang)
  )
  if (index >= 0) hls.audioTrack = index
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
  const [isFullscreen, setIsFullscreen] = useState(false)
  const overlayRef = useRef(null)
  const videoRef = useRef(null)
  const hlsRef = useRef(null)
  const subsForcedRef = useRef(false)
  const audioAttemptRef = useRef({ value: null, at: 0 })
  const audioTriedRef = useRef(false)
  const gateReadyRef = useRef(false)
  const defaultAppliedRef = useRef(false)
  const resumeRef = useRef({ position: 0, sent: false, done: true })
  const latestProgressRef = useRef({ position: 0, duration: 0 })
  const progressSaveRef = useRef(0)

  const kind = item ? mediaKind(item.url) : null
  const isVideo = kind === 'hls' || kind === 'video'

  // Vidrift applies `vidrift:resume` immediately when it has metadata, or keeps
  // it as its pending start position if the stream is still loading.
  const sendResume = useCallback((win) => {
    const resume = resumeRef.current
    if (!resume.position || resume.done || resume.attempts >= 3) return
    if (resume.attempts > 0 && Date.now() - resume.lastSentAt < 2500) return
    resume.attempts += 1
    resume.sent = true
    resume.lastSentAt = Date.now()
    postVidrift(win, { type: 'vidrift:resume', currentTime: resume.position })
  }, [])

  const persistProgress = useCallback((position, duration, force = false) => {
    if (!item?.watch) return
    const positionValue = Number(position)
    const durationValue = Number(duration)
    const next = {
      position: Number.isFinite(positionValue) ? Math.max(0, positionValue) : 0,
      duration: Number.isFinite(durationValue) ? Math.max(0, durationValue) : 0,
    }
    latestProgressRef.current = next
    if (!next.position && !next.duration) return
    const now = Date.now()
    if (!force && now - progressSaveRef.current < 5000) return
    progressSaveRef.current = now
    saveWatchProgress(item.watch, next.position, next.duration)
  }, [item])

  const flushProgress = useCallback(() => {
    if (!item?.watch) return
    const { position, duration } = latestProgressRef.current
    if (!position && !duration) return
    saveWatchProgress(item.watch, position, duration)
  }, [item])

  const toggleFullscreen = useCallback(async () => {
    if (isFullscreen || document.fullscreenElement) {
      setIsFullscreen(false)
      try {
        if (document.fullscreenElement) await document.exitFullscreen()
      } catch { /* ignore */ }
      return
    }
    setIsFullscreen(true)
    try {
      await overlayRef.current?.requestFullscreen?.()
    } catch { /* CSS fullscreen remains available */ }
  }, [isFullscreen])

  const close = useCallback(() => {
    flushProgress()
    setIsFullscreen(false)
    try {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    } catch { /* ignore */ }
    if (hlsRef.current) {
      try { hlsRef.current.destroy() } catch { /* ignore */ }
      hlsRef.current = null
    }
    onClose?.()
  }, [flushProgress, onClose])

  // Keep playback in portrait on mobile, even when an embed enters its own
  // fullscreen mode and tries to rotate to landscape.
  const isDesktop = typeof window !== 'undefined' && window.location.protocol === 'file:'

  useEffect(() => {
    if (!item || isDesktop) return
    let cancelled = false
    let handle = null
    const keepPortrait = () => {
      if (!cancelled) ScreenOrientation.lock({ orientation: 'portrait' }).catch(() => {})
    }
    keepPortrait()
    ScreenOrientation.addListener('screenOrientationChange', (result) => {
      if (cancelled) return
      if (!String(result?.type || '').startsWith('portrait')) keepPortrait()
    }).then((listener) => {
      if (cancelled) listener.remove()
      else handle = listener
    }).catch(() => {})
    return () => {
      cancelled = true
      if (handle) handle.remove()
      ScreenOrientation.unlock().catch(() => {})
    }
  }, [item, isDesktop])

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setIsFullscreen(false)
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      if (isFullscreen || document.fullscreenElement) {
        event.preventDefault()
        toggleFullscreen()
        return
      }
      close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close, isFullscreen, toggleFullscreen])

  // Save the latest position if the player unmounts without using Close.
  useEffect(() => () => {
    flushProgress()
    try {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    } catch { /* ignore */ }
  }, [flushProgress])

  useEffect(() => {
    setForceNative(false)
    setRetryKey(0)
    setStatus('loading')
    setIsFullscreen(false)
    try {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    } catch { /* ignore */ }
    subsForcedRef.current = false
    audioAttemptRef.current = { value: null, at: 0 }
    audioTriedRef.current = false
    gateReadyRef.current = false
    defaultAppliedRef.current = false
    latestProgressRef.current = { position: 0, duration: 0 }
    progressSaveRef.current = 0
    if (item?.watch) {
      const position = getResumePosition(item.watch)
      resumeRef.current = {
        position,
        sent: false,
        done: position === 0,
        attempts: 0,
        lastSentAt: 0,
      }
      startWatch(item.watch)
    } else {
      resumeRef.current = { position: 0, sent: false, done: true, attempts: 0, lastSentAt: 0 }
    }
  }, [item])

  // Vidrift's URL `sub` value is only a default: a viewer's saved choice wins.
  // Re-assert English once the player becomes interactive so it actually sticks.
  // Audio has no URL parameter, so read the track list from vidrift:state and
  // pick Hindi there whenever a Hindi dub is offered for this title.
  useEffect(() => {
    if (!item || kind !== 'embed' || !isVidrift(item.url)) return

    const askForState = (win) => postVidrift(win, { type: 'vidrift:get-state' })

    const applyHindiAudio = (win, state) => {
      if (defaultAppliedRef.current) return
      const options = Array.isArray(state?.audios) ? state.audios : []
      if (!options.length) return
      const current = options.find((option) => String(option.value) === String(state.audio))
      if (isHindiAudio(current?.label)) {
        defaultAppliedRef.current = true
        return
      }
      const hindi = options.find((option) => isHindiAudio(option.label))
      if (!hindi) return
      const now = Date.now()
      // The state stream can repeat while tracks settle; don't spam the same pick.
      if (audioAttemptRef.current.value === String(hindi.value) && now - audioAttemptRef.current.at < 5000) return
      audioAttemptRef.current = { value: String(hindi.value), at: now }
      postVidrift(win, { type: 'vidrift:set', audio: hindi.value })
    }

    const handleEmbedProgress = (win, state) => {
      if (!item?.watch) return
      const current = Math.max(0, Number(state.currentTime) || 0)
      const duration = Math.max(0, Number(state.duration) || 0)
      const resume = resumeRef.current
      if (resume.position > 0 && !resume.done) {
        if ((duration && resume.position >= duration - 20) || current >= resume.position - 10) {
          resume.done = true
        } else if (resume.attempts >= 3 && current > 5) {
          // The player did not take the resume point; track its real position.
          resume.done = true
        } else {
          // Retry a couple of times if the first message raced frame setup.
          sendResume(win)
        }
      }
      if (!resume.position || resume.done) persistProgress(current, duration)
    }

    const onMessage = (event) => {
      if (event.origin !== VIDRIFT_ORIGIN) return
      const data = event.data || {}
      if (data.type === 'vidrift:command-error' && data.command === 'set' &&
          ['not-ready', 'click-required'].includes(data.reason)) {
        // The player only accepts changes after its first click; wait for that.
        gateReadyRef.current = false
        audioAttemptRef.current = { value: null, at: 0 }
      }
      if (data.type === 'vidrift:command-error' && data.field === 'subtitle' &&
          ['not-ready', 'click-required'].includes(data.reason)) {
        subsForcedRef.current = false
      }
      if (data.type === 'vidrift:ui-visible') {
        gateReadyRef.current = true
        audioTriedRef.current = false
        if (!subsForcedRef.current) {
          subsForcedRef.current = true
          forceEnglishSubs(event.source)
        }
        askForState(event.source)
      }
      if (data.type === 'vidrift:state') {
        handleEmbedProgress(event.source, data)
        if (gateReadyRef.current || !audioTriedRef.current) {
          audioTriedRef.current = true
          applyHindiAudio(event.source, data)
        }
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [item, kind, persistProgress, sendResume])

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
            selectHindiHlsAudio(hls, item.type === 'embed')
            setStatus('ready')
            video.play().catch(() => {})
          })

          hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
            if (!cancelled) selectHindiHlsAudio(hls, item.type === 'embed')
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

  // Give embeds a grace period, then show a retry/open-external path. The timer
  // is cancelled as soon as the frame loads, so a playing video never flips to
  // "Playback failed" after 18 seconds.
  useEffect(() => {
    if (!item || kind !== 'embed' || status === 'ready' || status === 'error') return
    const timer = setTimeout(() => setStatus('error'), 18000)
    return () => clearTimeout(timer)
  }, [item, kind, retryKey, status])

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
      ref={overlayRef}
      className={`player-overlay${isFullscreen ? ' is-fullscreen' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onClick={close}
    >
      <div className="player-panel" onClick={(event) => event.stopPropagation()}>
        <header className="player-header">
          <span className={`player-badge ${item.type || 'stream'}`}>{isVideo ? 'LIVE' : 'PLAY'}</span>
          <span className="player-title" title={item.title}>{item.title}</span>
          <button
            type="button"
            className="icon-button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          >
            {isFullscreen ? '⤡' : '⤢'}
          </button>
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
              onLoadedMetadata={(event) => {
                const video = event.currentTarget
                const resume = resumeRef.current
                if (resume.position > 0 && !resume.done) {
                  const target = !video.duration || resume.position < video.duration - 20
                    ? resume.position
                    : 0
                  if (target > 0) {
                    try { video.currentTime = target } catch { /* metadata may not allow seeking yet */ }
                  }
                  resume.done = true
                }
                persistProgress(video.currentTime, video.duration, true)
              }}
              onTimeUpdate={(event) => persistProgress(event.currentTarget.currentTime, event.currentTarget.duration)}
              onPause={(event) => persistProgress(event.currentTarget.currentTime, event.currentTarget.duration, true)}
              onEnded={(event) => persistProgress(event.currentTarget.duration, event.currentTarget.duration, true)}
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
                if (isVidrift(item.url)) {
                  const win = event.currentTarget.contentWindow
                  sendResume(win)
                  postVidrift(win, { type: 'vidrift:get-state' })
                  if (!subsForcedRef.current) {
                    subsForcedRef.current = true
                    forceEnglishSubs(win)
                  }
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
        {isFullscreen && (
          <button
            type="button"
            className="player-fs-exit"
            onClick={toggleFullscreen}
            aria-label="Exit fullscreen"
          >
            ⤡
          </button>
        )}
      </div>
    </div>
  )
}
