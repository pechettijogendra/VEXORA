import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { createProject } from '../../lib/db'
import { rateLimit } from '../../lib/rateLimit'

const MODELS = [
  { url: '/models/boom-box.glb', label: 'BoomBox — GLB' },
  { url: '/models/coffee-mug.glb', label: 'Coffee Mug — GLB' },
  { url: null, label: 'Empty scene' },
]

export function NewProjectPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('Untitled Project')
  const [description, setDescription] = useState('')
  const [modelUrl, setModelUrl] = useState<string | null>('/models/boom-box.glb')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!user) return
    if (!rateLimit(`project-create-${user.id}`, 10)) {
      setError('Too many requests — please wait a minute')
      return
    }
    setSaving(true)
    setError('')
    try {
      const project = await createProject(user.id, {
        name: name.trim() || 'Untitled Project',
        description: description.trim() || undefined,
        model_url: modelUrl,
        configuration: {},
      })
      navigate(`/editor/${project.id}`)
    } catch {
      setError('Could not create project — try again')
      setSaving(false)
    }
  }

  return (
    <div className="page page-narrow">
      <header className="page-head">
        <div>
          <p className="eyebrow mono">NEW</p>
          <h1>Create project</h1>
        </div>
      </header>

      <form className="form-card" onSubmit={submit}>
        <label className="field">
          <span className="mono">PROJECT NAME</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Untitled Project"
            autoFocus
          />
        </label>

        <label className="field">
          <span className="mono">DESCRIPTION · OPTIONAL</span>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What are you configuring?"
          />
        </label>

        <div className="field">
          <span className="mono">STARTING MODEL</span>
          <div className="model-options">
            {MODELS.map((m) => (
              <button
                type="button"
                key={m.label}
                className={`model-option mono ${modelUrl === m.url ? 'active' : ''}`}
                onClick={() => setModelUrl(m.url)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="auth-error mono">{error}</p>}

        <div className="form-actions">
          <button
            type="button"
            className="mini-btn"
            onClick={() => navigate('/studio/projects')}
          >
            CANCEL
          </button>
          <button type="submit" className="btn-primary-link" disabled={saving}>
            {saving ? 'CREATING…' : 'CREATE & OPEN'}
          </button>
        </div>
      </form>
    </div>
  )
}
