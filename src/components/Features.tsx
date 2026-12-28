import { SpotlightCard } from './SpotlightCard'
import { Reveal } from './Reveal'

const features = [
  {
    index: '01',
    title: 'GLB-Native Engine',
    body: 'Drop in GLB/GLTF models and VEXORA handles materials, cameras and lighting automatically.',
    tag: 'ASSET PIPELINE',
  },
  {
    index: '02',
    title: 'Material Slots',
    body: 'Semantic component naming maps every mesh to a customizable PBR material — colors, roughness, metalness.',
    tag: 'PBR / WEBGL',
  },
  {
    index: '03',
    title: 'Config Export',
    body: 'Every customization serializes to JSON and renders to PNG. Shareable, embeddable, versionable.',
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
          <Reveal key={f.index} delay={i * 120} className={i === 0 ? 'span-2' : ''}>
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
