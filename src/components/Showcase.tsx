import { Link } from 'react-router-dom'
import { Reveal } from './Reveal'
import { ModelThumb } from './ModelThumb'

// Only models whose files are bundled and licensed ship here.
const PRODUCTS = [
  {
    name: 'BoomBox',
    category: 'CONSUMER ELECTRONICS',
    desc: 'PBR speaker with detected material slots — the studio default model.',
    tag: 'GLB / 2.2 MB',
    model: '/models/boom-box.glb',
  },
  {
    name: 'Coffee Mug',
    category: 'HOME PRODUCTS',
    desc: 'Minimal ceramic form for material and finish studies.',
    tag: 'GLB / 528 KB',
    model: '/models/coffee-mug.glb',
  },
]

export function Showcase() {
  return (
    <section className="showcase" id="showcase" style={{ padding: '0 0 100px' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 40px' }}>
        <Reveal className="section-head">
          <p className="eyebrow mono">PRODUCT LIBRARY</p>
          <h2>
            Start from a
            <br />
            <span className="text-stone">real product.</span>
          </h2>
        </Reveal>
        <div className="showcase-grid">
          {PRODUCTS.map((p, i) => (
            <Reveal key={p.name} delay={i * 100}>
              <article className="showcase-card">
                <div className="showcase-visual">
                  <ModelThumb url={p.model} />
                  <span className="project-thumb-type mono">{p.tag}</span>
                </div>
                <div className="showcase-body">
                  <p className="mono explore-type">{p.category}</p>
                  <h3>{p.name}</h3>
                  <p>{p.desc}</p>
                  <Link className="mini-btn primary" to="/auth">
                    OPEN DEMO
                  </Link>
                </div>
              </article>
            </Reveal>
          ))}
          <Reveal delay={200}>
            <article className="showcase-card showcase-card-cta">
              <div className="showcase-body" style={{ justifyContent: 'center', minHeight: 220 }}>
                <p className="mono explore-type">CUSTOM</p>
                <h3>Your product</h3>
                <p>Drop any GLB/GLTF — up to 50 MB — and VEXORA detects its material slots automatically.</p>
                <Link className="mini-btn" to="/auth">
                  IMPORT MODEL
                </Link>
              </div>
            </article>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
