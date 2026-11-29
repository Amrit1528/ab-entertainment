import { useState } from 'react'
import { PROXY_KEY } from '../lib/fetch'
import { TMDB_KEY_STORAGE } from '../lib/tmdb'

function saved(key) {
  try { return localStorage.getItem(key) || '' } catch { return '' }
}

export default function SettingsScreen() {
  const [proxy, setProxy] = useState(saved(PROXY_KEY))
  const [tmdbKey, setTmdbKey] = useState(saved(TMDB_KEY_STORAGE))
  const [savedMessage, setSavedMessage] = useState('')

  const save = () => {
    try {
      if (proxy.trim()) localStorage.setItem(PROXY_KEY, proxy.trim())
      else localStorage.removeItem(PROXY_KEY)
      if (tmdbKey.trim()) localStorage.setItem(TMDB_KEY_STORAGE, tmdbKey.trim())
      else localStorage.removeItem(TMDB_KEY_STORAGE)
      setSavedMessage('Saved')
    } catch {
      setSavedMessage('Could not save settings')
    }
    setTimeout(() => setSavedMessage(''), 2000)
  }

  return (
    <div className="screen">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Optional configuration</p>
          <h2>Settings</h2>
        </div>
      </div>

      <div className="settings-card">
        <label className="setting-field">
          <span>Data proxy endpoint</span>
          <input
            type="url"
            value={proxy}
            onChange={(event) => setProxy(event.target.value)}
            placeholder="https://your-proxy.example.com/?url="
          />
          <small>Used only for metadata requests. Leave blank to fetch directly.</small>
        </label>

        <label className="setting-field">
          <span>TMDB API key</span>
          <input
            type="text"
            value={tmdbKey}
            onChange={(event) => setTmdbKey(event.target.value)}
            placeholder="Use built-in key"
          />
          <small>Leave blank to use the built-in key from watz.</small>
        </label>

        <button type="button" className="button primary" onClick={save}>Save settings</button>
        {savedMessage && <p className="saved-note">{savedMessage}</p>}
      </div>

      <div className="settings-card about-card">
        <h3>About AB Entertainment</h3>
        <p>One mobile app combining three sources:</p>
        <ul>
          <li><strong>Sports</strong> — crickWatcher live channels and match feeds</li>
          <li><strong>TV</strong> — iptv-org live channel playlist</li>
          <li><strong>NetEntertainment</strong> — watz TMDB catalog and player sources</li>
        </ul>
        <p className="about-note">
          Stream availability and playback depend on the original providers. This app does not host any videos.
        </p>
      </div>
    </div>
  )
}
