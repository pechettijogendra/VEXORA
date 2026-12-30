import { Reveal } from './Reveal'

const STEPS = [
  { n: '01', title: 'Import your 3D model', desc: 'Drop a GLB/GLTF — slots, meshes and materials are detected automatically.' },
  { n: '02', title: 'Customize materials', desc: 'Per-component colors, matte/satin/gloss finishes and PBR controls.' },
  { n: '03', title: 'Adjust lighting & camera', desc: 'Studio lighting presets, environment moods and cinematic camera angles.' },
  { n: '04', title: 'Save, share & export', desc: 'Autosaved projects, variants, public links, batch renders and turntable video.' },
]

export function HowItWorks() {
  return (
    <section style={{ padding: '40px 0 100px' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 40px' }}>
        <Reveal className="section-head">
          <p className="eyebrow mono">PROCESS</p>
          <h2>
            Four steps to
            <br />
            <span className="text-stone">a finished render.</span>
          </h2>
        </Reveal>
        <div className="steps-grid">
          {STEPS.map((s, i) => (
            <Reveal key={s.n} delay={i * 90}>
              <article className="step-card" data-step={s.n}>
                <span className="step-num mono">{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
