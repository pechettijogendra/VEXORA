import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import { NotFoundScene } from '../components/NotFoundScene'

export function NotFoundPage() {
  const root = useRef<HTMLDivElement>(null)

  // Entrance + looping glitch on the 404 glyph
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.nf-eyebrow', { opacity: 0, y: 18, duration: 0.7, ease: 'power3.out' })
      gsap.from('.nf-code', {
        opacity: 0,
        scale: 0.7,
        rotateX: -40,
        duration: 1,
        ease: 'back.out(1.6)',
        delay: 0.15,
      })
      gsap.from('.nf-copy > *', {
        opacity: 0,
        y: 24,
        duration: 0.8,
        stagger: 0.12,
        ease: 'power3.out',
        delay: 0.45,
      })
      gsap.from('.nf-scene', { opacity: 0, scale: 0.92, duration: 1.2, ease: 'power2.out', delay: 0.3 })

      // periodic RGB-split glitch on the big code
      const glitch = gsap.timeline({ repeat: -1, repeatDelay: 4.5, delay: 3 })
      glitch
        .to('.nf-code', { x: -8, skewX: -6, duration: 0.06 })
        .to('.nf-code', { x: 9, skewX: 5, duration: 0.06 })
        .to('.nf-code', { x: -4, skewX: -3, duration: 0.06 })
        .to('.nf-code', { x: 0, skewX: 0, duration: 0.12 })
    }, root)
    return () => ctx.revert()
  }, [])

  return (
    <div className="public-page nf-page" ref={root}>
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
          <Link to="/explore">Explore</Link>
          <Link to="/auth" className="nav-cta" style={{ padding: '9px 18px' }}>
            SIGN IN
          </Link>
        </nav>
      </header>

      <section className="nf-hero">
        <div className="nf-copy">
          <p className="eyebrow mono nf-eyebrow">ERROR // 404</p>
          <h1 className="nf-code" aria-label="404">
            4<span className="nf-zero">0</span>4
          </h1>
          <p className="nf-title">This page took a wrong turn in the viewport.</p>
          <p className="nf-sub">
            The model you're looking for isn't in this scene — it may have been
            moved, renamed, or never exported at all.
          </p>
          <div className="nf-actions">
            <Link to="/" className="mini-btn primary nf-btn">
              ← BACK TO HOME
            </Link>
            <Link to="/explore" className="mini-btn nf-btn">
              BROWSE MODELS
            </Link>
          </div>
          <p className="nf-hint mono">TIP — press ESC in the editor to cancel any transform</p>
        </div>
        <div className="nf-scene" aria-hidden="true">
          <NotFoundScene />
        </div>
      </section>

      <div className="nf-orbs" aria-hidden="true">
        <span className="nf-orb nf-orb-a" />
        <span className="nf-orb nf-orb-b" />
        <span className="nf-orb nf-orb-c" />
      </div>
    </div>
  )
}
