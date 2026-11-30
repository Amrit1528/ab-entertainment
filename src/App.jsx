import { useCallback, useEffect, useState } from 'react'
import Player from './components/Player'
import ErrorBoundary from './components/ErrorBoundary'
import HomeScreen from './screens/HomeScreen'
import SportsScreen from './screens/SportsScreen'
import TvScreen from './screens/TvScreen'
import NetScreen from './screens/NetScreen'
import SettingsScreen from './screens/SettingsScreen'

const NAV = [
  { id: 'home', label: 'Home', icon: '⌂' },
  { id: 'sports', label: 'Sports', icon: '🏏' },
  { id: 'tv', label: 'TV', icon: '📺' },
  { id: 'net', label: 'Net', icon: '🎬' },
]

const TITLES = {
  home: 'AB Entertainment',
  sports: 'Sports',
  tv: 'TV Channels',
  net: 'MadCineAma',
  settings: 'Settings',
}

export default function App() {
  const [mode, setMode] = useState('home')
  const [player, setPlayer] = useState(null)

  const navigate = useCallback((next) => {
    setMode(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const play = useCallback((url, title, type = 'stream', watch = null) => {
    setPlayer({ url: (url || '').trim(), title: title || 'Video', type, watch })
  }, [])

  useEffect(() => {
    document.title = `${TITLES[mode] || 'AB Entertainment'} · AB Entertainment`
  }, [mode])

  return (
    <div className="app" data-mode={mode}>
      <header className="app-header">
        {mode !== 'home' ? (
          <button type="button" className="icon-button back-button" onClick={() => navigate('home')} aria-label="Back to home">
            ‹
          </button>
        ) : (
          <span className="app-logo">AB</span>
        )}
        <div className="header-copy">
          <span className="header-title">{TITLES[mode] || 'AB Entertainment'}</span>
          {mode === 'home' && <span className="header-subtitle">Sports · TV · Entertainment</span>}
        </div>
        {mode !== 'settings' && (
          <button type="button" className="icon-button" onClick={() => navigate('settings')} aria-label="Settings">
            ⚙
          </button>
        )}
      </header>

      <main className="app-main" key={mode}>
        <ErrorBoundary key={mode} label={TITLES[mode]}>
          {mode === 'home' && <HomeScreen onSelect={navigate} onSettings={() => navigate('settings')} />}
          {mode === 'sports' && <SportsScreen onPlay={play} />}
          {mode === 'tv' && <TvScreen onPlay={play} />}
          {mode === 'net' && <NetScreen onPlay={play} />}
          {mode === 'settings' && <SettingsScreen />}
        </ErrorBoundary>
      </main>

      {mode !== 'settings' && (
        <nav className="bottom-nav" aria-label="Main navigation">
          {NAV.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`nav-item ${mode === item.id ? 'active' : ''}`}
              onClick={() => navigate(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              <span className="nav-label">{item.label}</span>
            </button>
          ))}
        </nav>
      )}

      <ErrorBoundary label="Player" key={player ? 'open' : 'closed'}>
        <Player item={player} onClose={() => setPlayer(null)} />
      </ErrorBoundary>
    </div>
  )
}
