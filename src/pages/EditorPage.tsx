import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { getProject, updateProject, type Project } from '../lib/db'
import { uploadThumbnail } from '../lib/supabase'
import { useConfigStore } from '../store/configStore'
import { StudioMock } from '../components/StudioMock'

export function EditorPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const { user } = useAuth()
  const [project, setProject] = useState<Project | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [name, setName] = useState('')
  const hydrated = useRef(false)

  // Load project and hydrate the configurator store once
  useEffect(() => {
    if (!projectId || !user || hydrated.current) return
    hydrated.current = true
    void (async () => {
      try {
        const p = await getProject(projectId)
        if (!p || p.user_id !== user.id) {
          setState('error')
          return
        }
        setProject(p)
        setName(p.name)
        const cfg = (p.configuration ?? {}) as Record<string, unknown>
        const store = useConfigStore.getState()
        store.loadConfig({
          component: typeof cfg.component === 'number' ? cfg.component : undefined,
          color: typeof cfg.color === 'string' ? cfg.color : undefined,
          finish: typeof cfg.finish === 'string' ? (cfg.finish as never) : undefined,
          view: typeof cfg.view === 'string' ? (cfg.view as never) : undefined,
        })
        store.setModelUrl(p.model_url ?? null)
        setState('ready')
      } catch {
        setState('error')
      }
    })()
  }, [projectId, user])

  // Autosave: debounce store changes → projects.configuration / model_url
  useEffect(() => {
    if (state !== 'ready' || !project) return
    let timer = 0
    const unsub = useConfigStore.subscribe((s) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        setSaveState('saving')
        void updateProject(project.id, {
          configuration: {
            component: s.component,
            color: s.color,
            finish: s.finish,
            view: s.view,
          },
          model_url: s.modelUrl,
        })
          .then(() => setSaveState('saved'))
          .catch(() => setSaveState('idle'))
      }, 1200)
    })
    return () => {
      window.clearTimeout(timer)
      unsub()
    }
  }, [state, project])

  // Capture the viewport canvas → private storage → projects.thumbnail_url
  const captureThumb = () => {
    if (!user || !project) return
    const canvas = document.querySelector<HTMLCanvasElement>('.editor-body canvas')
    if (!canvas) return
    canvas.toBlob((blob) => {
      if (!blob) return
      void (async () => {
        try {
          const path = await uploadThumbnail(user.id, project.id, blob)
          const p = await updateProject(project.id, { thumbnail_url: path })
          setProject(p)
        } catch {
          /* thumbnail is best-effort */
        }
      })()
    }, 'image/png')
  }

  const commitName = () => {
    const trimmed = name.trim()
    if (!project || !trimmed || trimmed === project.name) return
    void updateProject(project.id, { name: trimmed }).then((p) =>
      setProject(p),
    )
  }

  if (state === 'loading') {
    return (
      <div className="auth-loading">
        <div className="auth-loading-mark" />
        <span className="mono">VEXORA / LOADING PROJECT</span>
      </div>
    )
  }

  if (state === 'error' || !project) {
    return (
      <div className="auth-loading">
        <span className="mono">PROJECT NOT FOUND OR ACCESS DENIED</span>
        <Link className="mini-btn" to="/studio/projects" style={{ marginTop: 16 }}>
          BACK TO PROJECTS
        </Link>
      </div>
    )
  }

  return (
    <div className="editor-shell">
      <header className="editor-bar">
        <Link to="/studio/projects" className="editor-back mono">
          ← PROJECTS
        </Link>
        <input
          className="editor-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => e.key === 'Enter' && commitName()}
          aria-label="Project name"
        />
        <span className={`editor-save mono ${saveState}`}>
          {saveState === 'saving'
            ? 'SAVING…'
            : saveState === 'saved'
              ? 'SAVED'
              : 'READY'}
        </span>
        <button className="mini-btn" onClick={captureThumb} title="Save viewport as project thumbnail">
          THUMB
        </button>
      </header>
      <div className="editor-body">
        <StudioMock />
      </div>
    </div>
  )
}
