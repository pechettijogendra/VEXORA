import { Link } from 'react-router-dom'
import { Features } from '../components/Features'
import { Reveal } from '../components/Reveal'

export function FeaturesPage() {
  return (
    <div className="public-page">
      <header className="public-nav">
        <Link to="/" className="nav-brand">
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
        <nav className="nav-links">
          <Link to="/">Home</Link>
          <Link to="/explore">Explore</Link>
          <Link to="/auth" className="nav-cta" style={{ padding: '9px 18px' }}>
            SIGN IN
          </Link>
        </nav>
      </header>

      <section className="public-hero">
        <Reveal>
          <p className="eyebrow mono">ENGINE</p>
          <h1>
            Under the hood,
            <br />
            <span className="text-stone">precisely engineered.</span>
          </h1>
        </Reveal>
      </section>

      <Features />

      <section className="public-cta">
        <Reveal>
          <h2>Ready to configure?</h2>
          <Link className="btn btn-primary" to="/auth">
            OPEN YOUR WORKSPACE
          </Link>
        </Reveal>
      </section>
    </div>
  )
}
