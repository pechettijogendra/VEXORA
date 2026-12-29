import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { createProject } from '../../lib/db'
import { rateLimit } from '../../lib/rateLimit'
import { ModelThumb } from '../../components/ModelThumb'

const TEMPLATES = [
  {
    id: 'product-configurator',
    name: 'Product Configurator',
    desc: 'Full material + component customization on a GLB model.',
    model: '/models/boom-box.glb',
  },
  {
    id: 'material-study',
    name: 'Material Study',
    desc: 'PBR finish exploration — matte, satin, gloss comparisons.',
    model: '/models/coffee-mug.glb',
  },
  {
    id: 'empty-canvas',
    name: 'Empty Canvas',
    desc: 'Start from a blank scene and drop in your own GLB.',
    model: null,
  },
]

export function TemplatesPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState('')

  const applyTemplate = async (t: (typeof TEMPLATES)[number]) => {
    if (!user) return
    if (!rateLimit(`project-create-${user.id}`, 10)) {
      setBusy('')
      return
    }
    setBusy(t.id)
    try {
      const project = await createProject(user.id, {
        name: t.name,
        description: t.desc,
        model_url: t.model,
        configuration: {},
      })
      navigate(`/editor/${project.id}`)
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow mono">STARTING POINTS</p>
          <h1>Templates</h1>
        </div>
      </header>

      <div className="template-grid">
        {TEMPLATES.map((t) => (
          <article key={t.id} className="template-card">
            <div className="template-thumb">
              {t.model ? (
                <ModelThumb url={t.model} />
              ) : (
                <span className="project-thumb-mark">V</span>
              )}
            </div>
            <div className="template-body">
              <h3>{t.name}</h3>
              <p>{t.desc}</p>
              <button
                className="mini-btn primary"
                disabled={busy === t.id}
                onClick={() => applyTemplate(t)}
              >
                {busy === t.id ? 'CREATING…' : 'USE TEMPLATE'}
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
