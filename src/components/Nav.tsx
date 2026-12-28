export function Nav() {
  return (
    <nav className="nav">
      <a className="nav-brand" href="#top">
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="#A5D66F" />
          <path
            d="M14 18 L32 46 L50 18"
            fill="none"
            stroke="#111311"
            strokeWidth="6"
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
        </svg>
        <span>VEXORA</span>
      </a>
      <div className="nav-links">
        <a href="#studio">Studio</a>
        <a href="#features">Engine</a>
        <a href="#footer">Docs</a>
      </div>
      <a className="nav-cta" href="#studio">
        Launch App
      </a>
    </nav>
  )
}
