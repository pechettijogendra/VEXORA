import { Link } from 'react-router-dom'
import { Reveal } from './Reveal'

export function FinalCta() {
  return (
    <section className="final-cta">
      <Reveal>
        <p className="eyebrow mono">OPEN SOURCE · MIT LICENSED</p>
        <h2>
          Your next product
          <br />
          <span className="text-stone">starts in 3D.</span>
        </h2>
        <div className="hero-actions" style={{ justifyContent: 'center' }}>
          <Link className="btn btn-primary" to="/auth">
            Start Creating
          </Link>
          <Link className="btn btn-gloss" to="/auth">
            Sign Up Free
          </Link>
          <a
            className="btn btn-ghost"
            href="https://github.com/pechettijogendra/VEXORA"
            target="_blank"
            rel="noreferrer"
          >
            View on GitHub
          </a>
        </div>
      </Reveal>
    </section>
  )
}
