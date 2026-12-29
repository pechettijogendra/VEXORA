import { Link } from 'react-router-dom'
import { Reveal } from './Reveal'

export function FinalCta() {
  return (
    <section className="final-cta">
      <Reveal>
        <p className="eyebrow mono">READY WHEN YOU ARE</p>
        <h2>
          Your next product
          <br />
          <span className="text-stone">starts in 3D.</span>
        </h2>
        <Link className="btn btn-primary" to="/auth">
          Start Creating
        </Link>
      </Reveal>
    </section>
  )
}
