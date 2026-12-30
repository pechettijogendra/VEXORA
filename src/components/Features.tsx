import { SpotlightCard } from './SpotlightCard'
import { Reveal } from './Reveal'

const features = [
  {
    index: '01',
    title: 'Open-Source Engine',
    body: 'MIT-licensed Three.js, React and TypeScript codebase. Fork it, extend it, ship your own product configurator.',
    tag: 'OPEN SOURCE',
  },
  {
    index: '02',
    title: 'GLB-First, Secure by Design',
    body: 'Deep model validation, private storage, row-level security and signed URLs — untrusted assets never reach the scene unvetted.',
    tag: 'SECURITY',
  },
  {
    index: '03',
    title: 'Material, Lighting & Environment Studio',
    body: 'Per-slot PBR controls, texture maps, six lighting rigs, procedural IBL and real 1K HDRIs from Poly Haven.',
    tag: 'PBR / IBL',
  },
  {
    index: '04',
    title: 'Reusable Configurator Engine',
    body: 'Variants, material presets, saved camera views and portable JSON configs — product logic that survives reloads and devices.',
    tag: 'CONFIGURATOR',
  },
  {
    index: '05',
    title: 'Multi-Model Scenes',
    body: 'Compose products from multiple GLBs in one scene — merged hierarchy, per-model materials, side-by-side staging.',
    tag: 'SCENE GRAPH',
  },
  {
    index: '06',
    title: 'Share & Export',
    body: 'Public read-only links, collaborator roles, batch PNG renders, turntable video and JSON configurations.',
    tag: 'EXPORT / SHARE',
  },
]

export function Features() {
  return (
    <section className="features" id="features">
      <Reveal className="section-head">
        <p className="eyebrow mono">THE ENGINE</p>
        <h2>
          Built for developers.
          <br />
          <span className="text-stone">Loved by designers.</span>
        </h2>
      </Reveal>
      <div className="features-grid">
        {features.map((f, i) => (
          <Reveal
            key={f.index}
            delay={i * 90}
            className={i === 0 ? 'span-2' : undefined}
          >
            <SpotlightCard className="feature-card">
              <span className="feature-index mono">{f.index}</span>
              <h3>{f.title}</h3>
              <p>{f.body}</p>
              <span className="feature-tag mono">{f.tag}</span>
            </SpotlightCard>
          </Reveal>
        ))}
      </div>
    </section>
  )
}
