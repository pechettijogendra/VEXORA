import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import {
  getProject,
  updateProject,
  updateProjectIfVersion,
  ProjectConflictError,
  type Project,
} from '../lib/db'
import { uploadThumbnail, ASSETS_BUCKET, getSignedUrl } from '../lib/supabase'
import { useConfigStore } from '../store/configStore'
import { StudioMock } from '../components/StudioMock'
import { Modal } from '../components/Modal'
import { SharePanel } from '../components/SharePanel'

export function EditorPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const { user } = useAuth()
  const [project, setProject] = useState<Project | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [saveState, setSaveState] = useState<'idle' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict'>('idle')
  const [lastSaved, setLastSaved] = useState<Date | null>(null)
  const [name, setName] = useState('')
  const [shareOpen, setShareOpen] = useState(false)
  const hydrated = useRef(false)
  // Tracks an `asset:` model reference: { signed: resolved URL, stored: `asset:path` }
  const assetRef = useRef<{ signed: string; stored: string } | null>(null)
  // Last known projects.updated_at — optimistic-concurrency token for saves
  const versionRef = useRef('')
  // Once a conflict is detected, autosave pauses until the user reloads
  const conflicted = useRef(false)

  /** Called by the editor when a library asset is picked. */
  const handleLoadAsset = useCallback((signedUrl: string, assetPath: string) => {
    assetRef.current = { signed: signedUrl, stored: `asset:${assetPath}` }
    useConfigStore.getState().setModelUrl(signedUrl)
  }, [])

  // Signed URLs expire after 1h — re-mint every 50 min so long editing
  // sessions don't lose the model mid-work.
  useEffect(() => {
    if (state !== 'ready' || !assetRef.current) return
    const timer = window.setInterval(() => {
      const ref = assetRef.current
      if (!ref) return
      void getSignedUrl(ASSETS_BUCKET, ref.stored.slice(6), 3600)
        .then((signed) => {
          if (!signed) return
          const stillActive = useConfigStore.getState().modelUrl === ref.signed
          ref.signed = signed
          // Only swap the URL if the asset model is still active —
          // a user-replaced model must not be clobbered.
          if (stillActive) {
            useConfigStore.getState().setModelUrl(signed)
          }
        })
        .catch(() => {})
    }, 50 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [state])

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
        versionRef.current = p.updated_at
        const cfg = (p.configuration ?? {}) as Record<string, unknown>
        const store = useConfigStore.getState()
        store.loadConfig({
          component: typeof cfg.component === 'number' ? cfg.component : undefined,
          color: typeof cfg.color === 'string' ? cfg.color : undefined,
          finish: typeof cfg.finish === 'string' ? (cfg.finish as never) : undefined,
          view: typeof cfg.view === 'string' ? (cfg.view as never) : undefined,
        })
        // `asset:` references resolve to a 1h signed URL for the loader;
        // the portable `asset:path` form is what we persist back.
        if (p.model_url?.startsWith('asset:')) {
          const path = p.model_url.slice(6)
          const signed = await getSignedUrl(ASSETS_BUCKET, path, 3600)
          if (signed) {
            assetRef.current = { signed, stored: p.model_url }
            useConfigStore.getState().setModelUrl(signed)
          }
        } else if (p.model_url?.startsWith('blob:')) {
          // blob: URLs die with the browser session — a persisted one can
          // never load. Clear it; the next autosave writes the clean value.
          store.setModelUrl(null)
        } else {
          store.setModelUrl(p.model_url ?? null)
        }
        const surf = cfg.surface as Record<string, unknown> | undefined
        if (surf && typeof surf === 'object') {
          useConfigStore.setState({
            surface: {
              roughness: typeof surf.roughness === 'number' ? surf.roughness : 0.45,
              metalness: typeof surf.metalness === 'number' ? surf.metalness : 0.1,
              opacity: typeof surf.opacity === 'number' ? surf.opacity : 1,
              emissive: typeof surf.emissive === 'string' ? surf.emissive : '#000000',
            },
          })
        }
        // Persisted studio state: lighting/env/quality/shadows/rotation/tuning
        const lt = cfg.lightTune as Record<string, unknown> | undefined
        const nt = cfg.nodeTransforms as Record<string, unknown> | undefined
        const hn = cfg.hiddenNodes
        useConfigStore.setState({
          quality: cfg.quality === 'LOW' || cfg.quality === 'HIGH' ? cfg.quality : 'BALANCED',
          lighting: typeof cfg.lighting === 'string' ? cfg.lighting : 'SOFT STUDIO',
          envPreset: typeof cfg.envPreset === 'string' ? cfg.envPreset : 'CARBON',
          autoRotate: cfg.autoRotate === true,
          showShadows: cfg.showShadows !== false,
          lightTune: {
            key: typeof lt?.key === 'number' ? lt.key : 1,
            ambient: typeof lt?.ambient === 'number' ? lt.ambient : 1,
            keyColor: typeof lt?.keyColor === 'string' ? lt.keyColor : '#ffffff',
            keyPos:
              Array.isArray(lt?.keyPos) && lt.keyPos.length === 3
                ? (lt.keyPos as [number, number, number])
                : [4, 6, 4],
            envIntensity:
              typeof lt?.envIntensity === 'number' ? lt.envIntensity : 0.6,
          },
          nodeTransforms:
            nt && typeof nt === 'object'
              ? (nt as never)
              : {},
          hiddenNodes: Array.isArray(hn) ? (hn as string[]) : [],
          // Only override when the project actually stores presets —
          // otherwise keep the device-local library from the zustand persist.
          materialPresets: Array.isArray(cfg.materialPresets)
            ? (cfg.materialPresets as never)
            : useConfigStore.getState().materialPresets,
          variants: Array.isArray(cfg.variants)
            ? (cfg.variants as never)
            : useConfigStore.getState().variants,
          slotTextures:
            cfg.slotTextures && typeof cfg.slotTextures === 'object'
              ? (cfg.slotTextures as never)
              : useConfigStore.getState().slotTextures,
          envHdri: typeof cfg.envHdri === 'string' ? cfg.envHdri : null,
          savedViews: Array.isArray(cfg.savedViews)
            ? (cfg.savedViews as never)
            : useConfigStore.getState().savedViews,
          // blob: URLs die with the session — only portable refs survive
          extraModels: Array.isArray(cfg.extraModels)
            ? (cfg.extraModels as { ref?: string }[]).filter(
                (m) => m && typeof m.ref === 'string' && !m.ref.startsWith('blob:'),
              ) as never
            : useConfigStore.getState().extraModels,
        })
        setState('ready')
      } catch {
        setState('error')
      }
    })()
  }, [projectId, user])

  // Autosave: debounce store changes → projects.configuration / model_url.
  // States: dirty (unsaved changes) → saving → saved | error (with retry).
  const saveNow = useCallback(async () => {
    if (!project || conflicted.current) {
      if (conflicted.current) setSaveState('conflict')
      return
    }
    setSaveState('saving')
    const s = useConfigStore.getState()
    try {
      const p = await updateProjectIfVersion(
        project.id,
        {
          configuration: {
            component: s.component,
            color: s.color,
            finish: s.finish,
            view: s.view,
            surface: s.surface,
            quality: s.quality,
            lighting: s.lighting,
            envPreset: s.envPreset,
            autoRotate: s.autoRotate,
            showShadows: s.showShadows,
            lightTune: s.lightTune,
            nodeTransforms: s.nodeTransforms,
            hiddenNodes: s.hiddenNodes,
            materialPresets: s.materialPresets,
            variants: s.variants,
            slotTextures: s.slotTextures,
            envHdri: s.envHdri,
            savedViews: s.savedViews,
            extraModels: s.extraModels,
          },
          // Persist the portable asset reference while the resolved signed
          // URL is still the active model; a replaced model stores its URL.
          model_url:
            assetRef.current && s.modelUrl === assetRef.current.signed
              ? assetRef.current.stored
              : s.modelUrl,
        },
        versionRef.current,
      )
      versionRef.current = p.updated_at
      conflicted.current = false
      setProject(p)
      setSaveState('saved')
      setLastSaved(new Date())
    } catch (e) {
      if (e instanceof ProjectConflictError) {
        conflicted.current = true
        setSaveState('conflict')
      } else {
        setSaveState('error')
      }
    }
  }, [project])

  useEffect(() => {
    if (state !== 'ready' || !project) return
    let timer = 0
    const unsub = useConfigStore.subscribe(() => {
      setSaveState('dirty')
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void saveNow(), 1200)
    })
    return () => {
      window.clearTimeout(timer)
      unsub()
    }
  }, [state, project, saveNow])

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
          versionRef.current = p.updated_at
          setProject(p)
        } catch {
          /* thumbnail is best-effort */
        }
      })()
    }, 'image/png')
  }

  const handleSaveRequest = useCallback(() => void saveNow(), [saveNow])

  // Auto-capture a thumbnail once after load when the project has none —
  // project cards otherwise fall back to the placeholder mark.
  const thumbTried = useRef(false)
  useEffect(() => {
    if (state !== 'ready' || !project || project.thumbnail_url || thumbTried.current) return
    thumbTried.current = true
    const t = window.setTimeout(() => captureThumb(), 5000)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, project?.id])

  const commitName = () => {
    const trimmed = name.trim()
    if (!project || !trimmed || trimmed === project.name) return
    void updateProject(project.id, { name: trimmed }).then((p) => {
      versionRef.current = p.updated_at
      setProject(p)
    })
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
              ? `SAVED ${lastSaved ? lastSaved.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}`
              : saveState === 'dirty'
                ? 'UNSAVED CHANGES'
                : saveState === 'error'
                  ? 'SAVE FAILED'
                  : saveState === 'conflict'
                    ? 'CONFLICT'
                    : 'READY'}
        </span>
        {saveState === 'conflict' && (
          <button
            className="mini-btn"
            title="This project changed in another session — reload to get the latest version"
            onClick={() => window.location.reload()}
          >
            RELOAD
          </button>
        )}
        {saveState === 'error' && (
          <button className="mini-btn" onClick={() => void saveNow()}>
            RETRY
          </button>
        )}
        <button className="mini-btn" onClick={captureThumb} title="Save viewport as project thumbnail">
          THUMB
        </button>
        <button className="mini-btn" onClick={() => setShareOpen(true)}>
          SHARE
        </button>
      </header>
      <div className="editor-body">
        <StudioMock onSaveRequest={handleSaveRequest} onLoadAsset={handleLoadAsset} />
      </div>

      {shareOpen && (
        <Modal title="Share project" onClose={() => setShareOpen(false)}>
          <SharePanel project={project} onUpdated={setProject} />
        </Modal>
      )}
    </div>
  )
}
