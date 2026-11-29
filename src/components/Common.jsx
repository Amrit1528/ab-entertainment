export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="state-block">
      <div className="spinner" />
      <span>{label}</span>
    </div>
  )
}

export function EmptyState({ icon = '📭', title, message, action }) {
  return (
    <div className="state-block empty-state">
      <div className="empty-icon">{icon}</div>
      <strong>{title}</strong>
      {message && <p>{message}</p>}
      {action}
    </div>
  )
}

export function ErrorState({ message, onRetry }) {
  return (
    <EmptyState
      icon="⚠️"
      title="Couldn't load content"
      message={message}
      action={
        onRetry ? (
          <button type="button" className="button primary small" onClick={onRetry}>Try again</button>
        ) : null
      }
    />
  )
}

export function SearchField({ value, onChange, placeholder = 'Search…' }) {
  return (
    <label className="search-field">
      <span aria-hidden="true">⌕</span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Clear search">✕</button>
      )}
    </label>
  )
}

export function ChipRow({ options, active, onSelect }) {
  return (
    <div className="chip-row">
      {options.map((option) => {
        const value = typeof option === 'string' ? option : option.value
        const label = typeof option === 'string' ? option : option.label
        return (
          <button
            type="button"
            key={value}
            className={`chip ${active === value ? 'active' : ''}`}
            onClick={() => onSelect(active === value ? '' : value)}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

export function PosterCard({ image, title, subtitle, onClick }) {
  return (
    <button type="button" className="poster-card" onClick={onClick}>
      <div className="poster-image">
        {image ? <img src={image} alt={title} loading="lazy" /> : <span className="poster-placeholder">🎬</span>}
      </div>
      <span className="poster-title">{title}</span>
      {subtitle && <span className="poster-subtitle">{subtitle}</span>}
    </button>
  )
}
