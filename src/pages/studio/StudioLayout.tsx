import { useState } from 'react'
import { NavLink, Outlet, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { clearPersistedConfig } from '../../store/configStore'

const NAV = [
  { to: '/studio', label: 'OVERVIEW', end: true },
  { to: '/studio/projects', label: 'MY PROJECTS' },
  { to: '/studio/recent', label: 'RECENT' },
  { to: '/studio/templates', label: 'TEMPLATES' },
  { to: '/studio/assets', label: 'ASSETS' },
  { to: '/studio/profile', label: 'PROFILE' },
  { to: '/studio/settings', label: 'SETTINGS' },
]

export function StudioLayout() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('q') ?? ''
  const [menuOpen, setMenuOpen] = useState(false)

  // Sign-out must clear application-level private state: persisted
  // configurator data and any live blob: model URLs.
  const handleSignOut = () => {
    clearPersistedConfig()
    setMenuOpen(false)
    signOut()
    navigate('/')
  }

  const meta = (user?.user_metadata ?? {}) as Record<string, string | undefined>
  const avatar = meta.avatar_url ?? meta.picture
  const name = meta.full_name ?? meta.name ?? user?.email ?? 'USER'

  return (
    <div className="studio-shell">
      <aside className="studio-sidebar">
        <NavLink to="/" className="studio-logo">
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
        </NavLink>

        <nav className="studio-nav">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `studio-nav-item mono ${isActive ? 'active' : ''}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <button className="studio-new" onClick={() => navigate('/studio/projects/new')}>
          + NEW PROJECT
        </button>
      </aside>

      <div className="studio-main">
        <header className="studio-topbar">
          <div className="topbar-search">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
            </svg>
            <input
              placeholder="Search projects…"
              value={query}
              onChange={(e) => {
                const q = e.target.value
                setSearchParams(q ? { q } : {}, { replace: true })
              }}
            />
          </div>
          <div className="topbar-right">
            <button className="topbar-icon" title="Notifications">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16z" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path d="M10 21a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </button>
            <div className="topbar-user">
              <button
                className="topbar-avatar"
                onClick={() => setMenuOpen((v) => !v)}
              >
                {avatar ? (
                  <img src={avatar} alt="" referrerPolicy="no-referrer" />
                ) : (
                  <span>{name.slice(0, 1).toUpperCase()}</span>
                )}
              </button>
              {menuOpen && (
                <div className="user-menu">
                  <div className="user-menu-head">
                    <strong>{name}</strong>
                    <span className="mono">{user?.email}</span>
                  </div>
                  <button onClick={() => { setMenuOpen(false); navigate('/studio/profile') }}>
                    Profile
                  </button>
                  <button onClick={() => { setMenuOpen(false); navigate('/studio/settings') }}>
                    Settings
                  </button>
                  <button
                    className="danger"
                    onClick={handleSignOut}
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="studio-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
