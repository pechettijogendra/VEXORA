import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getSharedProject, type Project } from '../lib/db'
import { ASSETS_BUCKET, getSignedUrl } from '../lib/supabase'
import { useConfigStore } from '../store/configStore'
import { StudioMock } from '../components/StudioMock'

/**
 * Public read-only view of a project shared via `/share/:id`.
 * Relies on the `projects_public_read` RLS policy (is_public = true).
 */
export function SharePage() {
  const { id } = useParams<{ id: string }>()
  const [project, setProject] = useState<Project | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    if (!id) return
    let cancelled = false
    void (async () => {
      try {
        const p = await getSharedProject(id)
        if (cancelled) return
        if (!p || !p.is_public) {
          setState('error')
          return
        }
        setProject(p)
        hydrateStore(p)
        setState('ready')
      } catch {
        if (!cancelled) setState('error')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id])

  if (state === 'loading') {
    return (
      <div className="auth-loading">
        <div className="auth-loading-mark" />
        <span className="mono">VEXORA / LOADING SHARED PROJECT</span>
      </div>
    )
  }

  if (state === 'error' || !project) {
    return (
      <div className="auth-loading">
        <span className="mono">THIS PROJECT IS NOT PUBLICLY AVAILABLE</span>
        <Link className="mini-btn" to="/" style={{ marginTop: 16 }}>
          GO TO VEXORA
        </Link>
      </div>
    )
  }

  return (
    <div className="share-page">
      <header className="share-bar">
        <span className="mono">VEXORA / SHARED PROJECT</span>
        <strong>{project.name}</strong>
        <Link className="mini-btn primary" to="/auth">
          CUSTOMIZE IN VEXORA
        </Link>
      </header>
      <StudioMock readOnly />
    </div>
  )
}

/** Apply a project's saved configuration to the local store (read-only). */
async function hydrateStore(p: Project) {
  const cfg = (p.configuration ?? {}) as Record<string, unknown>
  const store = useConfigStore.getState()
  store.loadConfig({
    component: typeof cfg.component === 'number' ? cfg.component : undefined,
    color: typeof cfg.color === 'string' ? cfg.color : undefined,
    finish: typeof cfg.finish === 'string' ? (cfg.finish as never) : undefined,
    view: typeof cfg.view === 'string' ? (cfg.view as never) : undefined,
  })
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
  const lt = cfg.lightTune as Record<string, unknown> | undefined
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
    hiddenNodes: Array.isArray(hn) ? (hn as string[]) : [],
    envHdri: typeof cfg.envHdri === 'string' ? cfg.envHdri : null,
    slotTextures:
      cfg.slotTextures && typeof cfg.slotTextures === 'object'
        ? (cfg.slotTextures as never)
        : {},
    savedViews: Array.isArray(cfg.savedViews) ? (cfg.savedViews as never) : [],
    extraModels: Array.isArray(cfg.extraModels)
      ? (cfg.extraModels as { ref?: string }[]).filter(
          (m) => m && typeof m.ref === 'string' && !m.ref.startsWith('blob:'),
        ) as never
      : [],
  })
  // Resolve model: bundled paths work publicly; asset:/blob: references
  // are private and fall back to the default scene for anonymous viewers.
  const url = p.model_url
  if (url?.startsWith('asset:')) {
    const signed = await getSignedUrl(ASSETS_BUCKET, url.slice(6), 3600).catch(
      () => null,
    )
    store.setModelUrl(signed)
  } else if (
    url &&
    ((url.startsWith('/') && !url.startsWith('blob:')) ||
      url.startsWith('https://raw.githubusercontent.com/KhronosGroup/'))
  ) {
    // Bundled paths + free CC0 sample models are publicly fetchable
    store.setModelUrl(url)
  } else {
    store.setModelUrl(null)
  }
}
