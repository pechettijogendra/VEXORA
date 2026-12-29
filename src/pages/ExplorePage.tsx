import { Link } from 'react-router-dom'
import { Reveal } from '../components/Reveal'
import { ModelThumb } from '../components/ModelThumb'

const MODELS = [
  {
    name: 'BoomBox',
    type: 'PRODUCT / SPEAKER',
    desc: 'PBR speaker model with detected material slots — the studio default.',
    model: '/models/boom-box.glb',
    size: '2.2 MB',
  },
  {
    name: 'Coffee Mug',
    type: 'PRODUCT / TABLETOP',
    desc: 'Minimal ceramic mug — clean silhouette for material studies.',
    model: '/models/coffee-mug.glb',
    size: '528 KB',
  },
]

export function ExplorePage() {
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
          <Link to="/features">Features</Link>
          <Link to="/auth" className="nav-cta" style={{ padding: '9px 18px' }}>
            SIGN IN
          </Link>
        </nav>
      </header>

      <section className="public-hero">
        <Reveal>
          <p className="eyebrow mono">GALLERY</p>
          <h1>
            Explore the
            <br />
            <span className="text-stone">model library.</span>
          </h1>
          <p className="public-sub">
            Bundled sample GLBs ready for customization. Sign in to open them
            in your personal studio.
          </p>
        </Reveal>
      </section>

      <section className="explore-grid">
        {MODELS.map((m, i) => (
          <Reveal key={m.name} delay={i * 100}>
            <article className="explore-card">
              <div className="explore-thumb">
                <ModelThumb url={m.model} />
                <span className="project-thumb-type mono">GLB / {m.size}</span>
              </div>
              <div className="explore-body">
                <p className="mono explore-type">{m.type}</p>
                <h3>{m.name}</h3>
                <p>{m.desc}</p>
                <code className="mono explore-path">{m.model}</code>
                <Link className="mini-btn primary" to="/auth">
                  OPEN IN STUDIO
                </Link>
              </div>
            </article>
          </Reveal>
        ))}
      </section>
    </div>
  )
}
