const MODES = [
  {
    id: 'sports',
    icon: '🏏',
    title: 'Sports',
    subtitle: 'crickWatcher',
    description: 'Live cricket & sports channels, FanCode, SonyLIV and Willow feeds.',
    action: 'Watch live matches',
  },
  {
    id: 'tv',
    icon: '📺',
    title: 'TV',
    subtitle: 'iptv',
    description: 'Thousands of live TV channels from the iptv-org playlist.',
    action: 'Browse channels',
  },
  {
    id: 'net',
    icon: '🎬',
    title: 'NetEntertainment',
    subtitle: 'watz',
    description: 'Movies & series from TMDB with multiple embedded player sources.',
    action: 'Explore movies',
  },
]

export default function HomeScreen({ onSelect, onSettings }) {
  return (
    <div className="home-screen">
      <section className="hero">
        <div className="hero-mark">AB</div>
        <div>
          <p className="eyebrow">One app · three worlds</p>
          <h1>AB Entertainment</h1>
          <p className="hero-copy">Choose what you want to watch right now.</p>
        </div>
      </section>

      <div className="mode-grid">
        {MODES.map((mode) => (
          <button
            type="button"
            key={mode.id}
            className={`mode-card mode-${mode.id}`}
            onClick={() => onSelect(mode.id)}
          >
            <span className="mode-icon">{mode.icon}</span>
            <span className="mode-source">{mode.subtitle}</span>
            <span className="mode-title">{mode.title}</span>
            <span className="mode-description">{mode.description}</span>
            <span className="mode-action">{mode.action} →</span>
          </button>
        ))}
      </div>

      <button type="button" className="home-settings" onClick={onSettings}>
        ⚙️ Settings & sources
      </button>
    </div>
  )
}
