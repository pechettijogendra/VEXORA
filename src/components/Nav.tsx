import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

const GITHUB = 'https://github.com/pechettijogendra/VEXORA'

export function Nav() {
  const { user, loading, configured } = useAuth()
  const meta = (user?.user_metadata ?? {}) as Record<string, string | undefined>
  const avatar = meta.avatar_url ?? meta.picture

  return (
    <nav className="nav">
      <Link className="nav-brand" to="/">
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
      </Link>
      <div className="nav-links">
        <a href="#studio">Product</a>
        <Link to="/features">Features</Link>
        <Link to="/explore">Explore</Link>
        <a href={`${GITHUB}#readme`} target="_blank" rel="noreferrer">
          Docs
        </a>
      </div>
      <div className="nav-actions">
        {configured && !loading && user ? (
          <Link className="nav-auth" to="/studio">
            {avatar ? (
              <img className="nav-avatar" src={avatar} alt="" referrerPolicy="no-referrer" />
            ) : null}
            <span>WORKSPACE</span>
          </Link>
        ) : (
          <Link className="nav-auth" to="/auth">
            SIGN IN
          </Link>
        )}
        <Link className="nav-cta" to={user ? '/studio' : '/auth'}>
          Launch Studio
        </Link>
      </div>
    </nav>
  )
}
