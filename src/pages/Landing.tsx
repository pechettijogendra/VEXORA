import { Nav } from '../components/Nav'
import { Hero } from '../components/Hero'
import { Marquee } from '../components/Marquee'
import { Showcase } from '../components/Showcase'
import { Features } from '../components/Features'
import { HowItWorks } from '../components/HowItWorks'
import { StudioMock } from '../components/StudioMock'
import { FinalCta } from '../components/FinalCta'
import { Footer } from '../components/Footer'
import { Reveal } from '../components/Reveal'
import { useLenis } from '../hooks/useLenis'

const STATS = [
  { v: '60 FPS', l: 'REALTIME VIEWPORT' },
  { v: '8K', l: 'TILED RENDER OUTPUT' },
  { v: '40+', l: 'CC0 SAMPLE MODELS' },
  { v: '16', l: 'CUSTOM LIGHTS / SCENE' },
]

function StatsStrip() {
  return (
    <section className="stats-strip" aria-label="Studio capabilities">
      <div className="stats-inner">
        {STATS.map((s, i) => (
          <Reveal key={s.l} delay={i * 90} className="stat-cell">
            <span className="stat-value mono">{s.v}</span>
            <span className="stat-label mono">{s.l}</span>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

export function Landing() {
  useLenis()

  return (
    <>
      <div className="aurora" aria-hidden="true">
        <i className="blob blob-a" />
        <i className="blob blob-b" />
        <i className="blob blob-c" />
      </div>
      <Nav />
      <main>
        <Hero />
        <StatsStrip />
        <Marquee />
        <Showcase />
        <Features />
        <HowItWorks />
        <StudioMock />
        <FinalCta />
      </main>
      <Footer />
    </>
  )
}
