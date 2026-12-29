import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import type { Group, Material, MeshStandardMaterial } from 'three'
import { gsap } from '../lib/gsap'
import { Scene } from './Scene'
import { ModelLoader } from './ModelLoader'
import type { MaterialRegistry, ModelStats } from './ModelLoader'
import { Reveal } from './Reveal'
import {
  useConfigStore,
  exportConfig,
  FINISH_PROPS,
  type CameraView,
  type Finish,
  type MaterialSlot,
  type SurfaceProps,
} from '../store/configStore'
import { useAuth } from '../hooks/useAuth'
import {
  saveConfigCloud,
  listConfigFiles,
  downloadConfig,
} from '../lib/supabase'
import { parseConfig } from '../lib/configSchema'
import { validateModelFile } from '../lib/modelValidation'

const FALLBACK_COMPONENTS = ['MF_UPPER', 'MF_SOLE', 'MF_LACES', 'MF_TONGUE', 'MF_LOGO']
const SWATCHES = ['#111311', '#F5F5F0', '#A5D66F', '#898D88', '#B4552D']
const FINISHES: Finish[] = ['MATTE', 'SATIN', 'GLOSS']
const CAMERAS: CameraView[] = [
  'FRONT',
  'BACK',
  'LEFT',
  'RIGHT',
  'TOP',
  'BOTTOM',
  '¾ VIEW',
]
const SAMPLE_MODEL = '/models/boom-box.glb'
const MAX_MODEL_BYTES = 50 * 1024 * 1024 // 50 MB — GLB/GLTF upload limit
const MAX_CONFIG_BYTES = 1024 * 1024 // 1 MB — JSON config limit

const CAM_POSITIONS: Record<CameraView, [number, number, number]> = {
  FRONT: [0, 0.6, 8],
  BACK: [0, 0.6, -8],
  LEFT: [-8, 0.6, 0],
  RIGHT: [8, 0.6, 0],
  SIDE: [8, 0.6, 0],
  TOP: [0.01, 9, 0.01],
  BOTTOM: [0.01, -9, 0.01],
  '¾ VIEW': [5.5, 4, 6.5],
}

/* ---------------- Lighting & environment presets ---------------- */

type LightingPreset = 'SOFT STUDIO' | 'SHOWCASE' | 'DRAMATIC' | 'DAYLIGHT' | 'WARM' | 'HIGH CONTRAST'
type EnvPreset = 'MIDNIGHT' | 'CARBON' | 'STONE' | 'IVORY'

const LIGHTING_PRESETS: LightingPreset[] = [
  'SOFT STUDIO',
  'SHOWCASE',
  'DRAMATIC',
  'DAYLIGHT',
  'WARM',
  'HIGH CONTRAST',
]

const LIGHT_RIG: Record<
  LightingPreset,
  { ambient: number; key: number; keyColor: string; fill: number; rim: number; rimColor: string }
> = {
  'SOFT STUDIO': { ambient: 0.5, key: 1.4, keyColor: '#ffffff', fill: 0.5, rim: 0.4, rimColor: '#A5D66F' },
  SHOWCASE: { ambient: 0.35, key: 2.0, keyColor: '#ffffff', fill: 0.6, rim: 0.5, rimColor: '#ffffff' },
  DRAMATIC: { ambient: 0.15, key: 2.4, keyColor: '#ffffff', fill: 0.15, rim: 1.1, rimColor: '#ffffff' },
  DAYLIGHT: { ambient: 0.7, key: 1.6, keyColor: '#fff4e0', fill: 0.7, rim: 0.3, rimColor: '#fff4e0' },
  WARM: { ambient: 0.45, key: 1.5, keyColor: '#ffd9a8', fill: 0.45, rim: 0.4, rimColor: '#ffc98a' },
  'HIGH CONTRAST': { ambient: 0.1, key: 2.8, keyColor: '#ffffff', fill: 0.1, rim: 0.8, rimColor: '#ffffff' },
}

const ENV_BG: Record<EnvPreset, string> = {
  MIDNIGHT: '#0c0e0c',
  CARBON: '#111311',
  STONE: '#898D88',
  IVORY: '#F5F5F0',
}

/** Preset-driven studio light rig — renders inside the Canvas. */
function LightRig({ preset }: { preset: LightingPreset }) {
  const l = LIGHT_RIG[preset]
  return (
    <>
      <ambientLight intensity={l.ambient} />
      <directionalLight position={[4, 6, 4]} intensity={l.key} color={l.keyColor} />
      <directionalLight position={[-5, 3, -3]} intensity={l.fill} color="#ffffff" />
      <directionalLight position={[-3, 5, -6]} intensity={l.rim} color={l.rimColor} />
    </>
  )
}

/** GSAP camera preset tweens — runs inside the Canvas. */
function CameraRig({ view }: { view: CameraView }) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null
  const first = useRef(true)

  useEffect(() => {
    const pos = CAM_POSITIONS[view]
    if (first.current) {
      first.current = false
      camera.position.set(...pos)
      controls?.target.set(0, 0.4, 0)
      controls?.update()
      return
    }
    gsap.to(camera.position, {
      x: pos[0],
      y: pos[1],
      z: pos[2],
      duration: 1.4,
      ease: 'power3.inOut',
    })
    if (controls) {
      gsap.to(controls.target, {
        x: 0,
        y: 0.4,
        z: 0,
        duration: 1.4,
        ease: 'power3.inOut',
        onUpdate: () => controls.update(),
      })
    }
  }, [view, camera, controls])

  return null
}

export function StudioMock({ onSaveRequest }: { onSaveRequest?: () => void } = {}) {
  const component = useConfigStore((s) => s.component)
  const color = useConfigStore((s) => s.color)
  const finish = useConfigStore((s) => s.finish)
  const view = useConfigStore((s) => s.view)
  const modelUrl = useConfigStore((s) => s.modelUrl)
  const slots = useConfigStore((s) => s.slots)
  const surface = useConfigStore((s) => s.surface)
  const {
    setComponent,
    setColor,
    setFinish,
    setView,
    setModelUrl,
    setSlots,
    setSurface,
    reset,
    undo,
    redo,
    loadConfig,
  } = useConfigStore()

  const bodyMat = useRef<MeshStandardMaterial>(null)
  const groupRef = useRef<Group>(null)
  const mockRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const modelFileRef = useRef<HTMLInputElement>(null)
  const registryRef = useRef<MaterialRegistry>(new Map())
  const [initialColor] = useState(() => useConfigStore.getState().color)
  const [dragging, setDragging] = useState(false)
  const [cloudMsg, setCloudMsg] = useState('')
  const [stats, setStats] = useState<ModelStats | null>(null)
  const [lighting, setLighting] = useState<LightingPreset>('SOFT STUDIO')
  const [env, setEnv] = useState<EnvPreset>('CARBON')
  const [autoRotate, setAutoRotate] = useState(false)
  const [showShadows, setShowShadows] = useState(true)
  const { user, signInWithGoogle } = useAuth()

  const onModelReady = useCallback(
    (newSlots: MaterialSlot[], registry: MaterialRegistry, modelStats: ModelStats) => {
      registryRef.current = registry
      setSlots(newSlots)
      setStats(modelStats)
    },
    [setSlots],
  )

  /** Materials targeted by color/finish edits for the active slot. */
  const activeMaterials = (): Material[] => {
    if (modelUrl && slots.length > 0) {
      const slot = slots[component]
      return slot ? (registryRef.current.get(slot.id) ?? []) : []
    }
    return bodyMat.current ? [bodyMat.current] : []
  }

  // Smooth GSAP material color transitions
  const applyColor = (hex: string) => {
    setColor(hex)
    const target = new THREE.Color(hex)
    for (const mat of activeMaterials()) {
      if (!('color' in mat)) continue
      const colorObj = (mat as unknown as { color: THREE.Color }).color
      gsap.to(colorObj, {
        r: target.r,
        g: target.g,
        b: target.b,
        duration: 0.6,
        ease: 'power2.inOut',
      })
    }
  }

  const pickSwatch = (i: number) => applyColor(SWATCHES[i])

  // Finish presets tween PBR properties (skipped for unlit materials)
  const pickFinish = (f: Finish) => {
    setFinish(f)
    const props = FINISH_PROPS[f]
    for (const mat of activeMaterials()) {
      if (!('roughness' in mat)) continue
      gsap.to(mat, {
        roughness: props.roughness,
        metalness: props.metalness,
        duration: 0.7,
        ease: 'power2.inOut',
      })
    }
  }

  // Component select: pulse feedback on the model
  const pickComponent = (i: number) => {
    setComponent(i)
    const g = groupRef.current
    if (!g) return
    gsap.fromTo(
      g.scale,
      { x: 1, y: 1, z: 1 },
      { x: 1.04, y: 1.04, z: 1.04, duration: 0.18, yoyo: true, repeat: 1, ease: 'power2.out' },
    )
  }

  /** Apply surface overrides (roughness/metalness/opacity/emissive). */
  const applySurface = (patch: Partial<SurfaceProps>) => {
    setSurface(patch)
    const next = { ...useConfigStore.getState().surface, ...patch }
    const emissive = new THREE.Color(next.emissive)
    for (const mat of activeMaterials()) {
      const m = mat as unknown as Record<string, unknown>
      if ('roughness' in m) gsap.to(m, { roughness: next.roughness, duration: 0.4 })
      if ('metalness' in m) gsap.to(m, { metalness: next.metalness, duration: 0.4 })
      if ('opacity' in m) {
        ;(mat as { transparent: boolean }).transparent = next.opacity < 1
        gsap.to(m, { opacity: next.opacity, duration: 0.4 })
      }
      if ('emissive' in m && 'emissiveIntensity' in m) {
        const e = (m.emissive as THREE.Color) ?? new THREE.Color()
        gsap.to(e, { r: emissive.r, g: emissive.g, b: emissive.b, duration: 0.4 })
        ;(m as { emissiveIntensity: number }).emissiveIntensity =
          next.emissive === '#000000' ? 0 : 1
      }
    }
  }

  // Re-apply surface props when the active slot changes
  useEffect(() => {
    const s = useConfigStore.getState().surface
    for (const mat of activeMaterials()) {
      const m = mat as unknown as Record<string, unknown>
      if ('roughness' in m) (m as { roughness: number }).roughness = s.roughness
      if ('metalness' in m) (m as { metalness: number }).metalness = s.metalness
      if ('opacity' in m) {
        ;(mat as { transparent: boolean }).transparent = s.opacity < 1
        ;(m as { opacity: number }).opacity = s.opacity
      }
      if ('emissive' in m) {
        const e = m.emissive as THREE.Color | undefined
        e?.set(s.emissive)
        if ('emissiveIntensity' in m) {
          ;(m as { emissiveIntensity: number }).emissiveIntensity =
            s.emissive === '#000000' ? 0 : 1
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [component, slots])

  // PNG export — capture the viewport canvas
  const exportPng = () => {
    const canvas = mockRef.current?.querySelector('canvas')
    if (!canvas) return
    canvas.toBlob((blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'vexora-render.png'
      a.click()
      URL.revokeObjectURL(url)
    }, 'image/png')
  }

  // GLB loading: sample model or user file (drag & drop / file picker).
  // Uploaded files are untrusted — size cap + deep structural validation,
  // never trust the extension alone.
  const loadModelFile = async (file: File) => {
    if (!/\.(glb|gltf)$/i.test(file.name)) return
    if (file.size === 0 || file.size > MAX_MODEL_BYTES) {
      setCloudMsg('MODEL MUST BE 1B–50MB')
      return
    }
    const v = await validateModelFile(file)
    if (!v.ok) {
      setCloudMsg(v.reason ?? 'INVALID MODEL FILE')
      return
    }
    const current = useConfigStore.getState().modelUrl
    if (current?.startsWith('blob:')) URL.revokeObjectURL(current)
    setModelUrl(URL.createObjectURL(file))
  }

  const loadSample = () => {
    const current = useConfigStore.getState().modelUrl
    if (current?.startsWith('blob:')) URL.revokeObjectURL(current)
    setModelUrl(SAMPLE_MODEL)
  }

  // JSON config import — schema-validated before touching the store
  const onImport = async (file: File) => {
    try {
      if (file.size > MAX_CONFIG_BYTES) {
        setCloudMsg('CONFIG TOO LARGE')
        return
      }
      const cfg = parseConfig(JSON.parse(await file.text()))
      loadConfig({
        component: cfg.component,
        color: cfg.color,
        finish: cfg.finish,
        view: cfg.view,
      })
      setCloudMsg('IMPORTED')
    } catch {
      setCloudMsg('INVALID CONFIG FILE')
    }
  }

  // Cloud save/load via Supabase Storage (requires Google sign-in)
  const saveCloud = async () => {
    setCloudMsg('')
    if (!user) {
      signInWithGoogle()
      return
    }
    const s = useConfigStore.getState()
    try {
      await saveConfigCloud(user.id, {
        component: s.component,
        color: s.color,
        finish: s.finish,
        view: s.view,
        modelUrl: s.modelUrl,
      })
      setCloudMsg('SAVED')
    } catch {
      setCloudMsg('SAVE FAILED')
    }
  }

  const loadCloud = async () => {
    setCloudMsg('')
    if (!user) {
      signInWithGoogle()
      return
    }
    try {
      const files = await listConfigFiles(user.id)
      if (!files.length) {
        setCloudMsg('NO SAVED CONFIGS')
        return
      }
      const cfg = parseConfig(await downloadConfig(`${user.id}/${files[0].name}`))
      loadConfig({
        component: cfg.component,
        color: cfg.color,
        finish: cfg.finish,
        view: cfg.view,
      })
      // Only bundled model paths survive a session — blob: URLs cannot
      if (cfg.modelUrl?.startsWith('/')) setModelUrl(cfg.modelUrl)
      setCloudMsg('LOADED')
    } catch {
      setCloudMsg('LOAD FAILED')
    }
  }

  // Keyboard shortcuts — ignored while typing in inputs
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase()
        if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo() }
        else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo() }
        else if (k === 's') {
          e.preventDefault()
          if (onSaveRequest) onSaveRequest()
          else exportConfig()
        }
        return
      }
      if (e.key === 'f' || e.key === 'F') setView('¾ VIEW')
      else if (e.key === 'r' || e.key === 'R') reset()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, reset, setView, onSaveRequest])

  // Side panels slide in with ScrollTrigger
  useEffect(() => {
    const el = mockRef.current
    if (!el) return
    const tween = gsap.fromTo(
      el.querySelectorAll('.mock-panel'),
      { opacity: 0, x: (i) => (i === 0 ? -24 : 24) },
      {
        opacity: 1,
        x: 0,
        duration: 0.9,
        stagger: 0.12,
        ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 80%', once: true },
      },
    )
    return () => {
      tween.scrollTrigger?.kill()
      tween.kill()
    }
  }, [])

  const labels = modelUrl && slots.length > 0 ? slots.map((s) => s.label) : FALLBACK_COMPONENTS
  const activeSwatch = SWATCHES.indexOf(color)
  const activeLabel = labels[Math.min(component, labels.length - 1)]

  return (
    <section className="studio" id="studio">
      <Reveal className="section-head">
        <p className="eyebrow mono">THE STUDIO</p>
        <h2>
          A workspace,
          <br />
          <span className="text-stone">not a dashboard.</span>
        </h2>
      </Reveal>

      <Reveal delay={100}>
        <div className="mock" ref={mockRef}>
          <div className="mock-bar">
            <span className="mono">VEXORA / {modelUrl ? 'CUSTOM MODEL' : 'RUNNER-001'}</span>
            <span className="mono mock-bar-right">SAVED · JSON</span>
          </div>
          <div className="mock-body">
            <aside className="mock-panel mock-left">
              <p className="panel-label mono">COMPONENTS</p>
              {labels.map((c, i) => (
                <button
                  key={c}
                  onClick={() => pickComponent(i)}
                  className={`panel-item mono ${i === component ? 'active' : ''}`}
                >
                  {c}
                </button>
              ))}
              {stats && (
                <div className="model-stats mono">
                  <p className="panel-label mono">MODEL INFO</p>
                  <span>{stats.meshes} MESHES</span>
                  <span>{stats.triangles.toLocaleString()} TRIS</span>
                  <span>{stats.materials} MATERIALS</span>
                  <span>
                    {stats.dimensions.x}×{stats.dimensions.y}×{stats.dimensions.z}
                  </span>
                </div>
              )}
            </aside>

            <div
              className={`mock-viewport ${dragging ? 'dragging' : ''}`}
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragging(false)
                const f = e.dataTransfer.files?.[0]
                if (f) void loadModelFile(f)
              }}
            >
              <Canvas
                camera={{ position: [5.5, 4, 6.5], fov: 40 }}
                // preserveDrawingBuffer lets the editor capture thumbnails
                gl={{ preserveDrawingBuffer: true }}
              >
                <color attach="background" args={[ENV_BG[env]]} />
                {env === 'MIDNIGHT' && (
                  <fog attach="fog" args={['#0c0e0c', 14, 26]} />
                )}
                <LightRig preset={lighting} />
                <Suspense fallback={null}>
                  {modelUrl ? (
                    <ModelLoader
                      url={modelUrl}
                      onReady={onModelReady}
                      groupRef={groupRef}
                    />
                  ) : (
                    <Scene
                      groupRef={groupRef}
                      bodyMatRef={bodyMat}
                      bodyColor={initialColor}
                    />
                  )}
                </Suspense>
                {modelUrl && showShadows && (
                  <ContactShadows
                    position={[0, -1.42, 0]}
                    opacity={0.5}
                    scale={7}
                    blur={2.5}
                    far={3}
                    color="#111311"
                  />
                )}
                <CameraRig view={view} />
                <OrbitControls
                  makeDefault
                  enablePan={false}
                  autoRotate={autoRotate}
                  autoRotateSpeed={0.8}
                />
              </Canvas>
              <span className="viewport-tag tag-tl mono">
                {modelUrl ? 'MODEL / GLB' : 'PRODUCT / RUNNER-001'}
              </span>
              <span className="viewport-tag tag-tr mono">{activeLabel}</span>
              <span className="viewport-tag tag-br mono">{view}</span>
              {dragging && <div className="drop-overlay mono">DROP GLB MODEL</div>}
            </div>

            <aside className="mock-panel mock-right">
              <p className="panel-label mono">COLOR / MATERIAL</p>
              <div className="swatches">
                {SWATCHES.map((c, i) => (
                  <button
                    key={c}
                    onClick={() => pickSwatch(i)}
                    className={`swatch ${i === activeSwatch ? 'active' : ''}`}
                    style={{ background: c }}
                    aria-label={`color ${c}`}
                  />
                ))}
                <label
                  className={`swatch custom-color ${activeSwatch === -1 ? 'active' : ''}`}
                  style={{ background: color }}
                  title="Custom color"
                >
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => applyColor(e.target.value)}
                    aria-label="custom color"
                  />
                </label>
              </div>
              <p className="panel-label mono">FINISH</p>
              <div className="finishes">
                {FINISHES.map((f) => (
                  <button
                    key={f}
                    onClick={() => pickFinish(f)}
                    className={`panel-item mono ${finish === f ? 'active' : ''}`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <p className="panel-label mono">SURFACE</p>
              <div className="sliders">
                <label className="slider-row">
                  <span className="mono">ROUGH {surface.roughness.toFixed(2)}</span>
                  <input
                    type="range" min={0} max={1} step={0.01}
                    value={surface.roughness}
                    onChange={(e) => applySurface({ roughness: +e.target.value })}
                  />
                </label>
                <label className="slider-row">
                  <span className="mono">METAL {surface.metalness.toFixed(2)}</span>
                  <input
                    type="range" min={0} max={1} step={0.01}
                    value={surface.metalness}
                    onChange={(e) => applySurface({ metalness: +e.target.value })}
                  />
                </label>
                <label className="slider-row">
                  <span className="mono">OPACITY {surface.opacity.toFixed(2)}</span>
                  <input
                    type="range" min={0.05} max={1} step={0.01}
                    value={surface.opacity}
                    onChange={(e) => applySurface({ opacity: +e.target.value })}
                  />
                </label>
                <label className="slider-row">
                  <span className="mono">EMISSIVE</span>
                  <input
                    type="color"
                    value={surface.emissive}
                    onChange={(e) => applySurface({ emissive: e.target.value })}
                  />
                </label>
              </div>

              <p className="panel-label mono">LIGHTING</p>
              <div className="finishes">
                {LIGHTING_PRESETS.map((l) => (
                  <button
                    key={l}
                    onClick={() => setLighting(l)}
                    className={`panel-item mono ${lighting === l ? 'active' : ''}`}
                  >
                    {l}
                  </button>
                ))}
              </div>

              <p className="panel-label mono">ENVIRONMENT</p>
              <div className="finishes">
                {(Object.keys(ENV_BG) as EnvPreset[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => setEnv(p)}
                    className={`panel-item mono ${env === p ? 'active' : ''}`}
                  >
                    {p}
                  </button>
                ))}
                <button
                  onClick={() => setShowShadows((v) => !v)}
                  className={`panel-item mono ${showShadows ? 'active' : ''}`}
                >
                  SHADOWS {showShadows ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() => setAutoRotate((v) => !v)}
                  className={`panel-item mono ${autoRotate ? 'active' : ''}`}
                >
                  ROTATE {autoRotate ? 'ON' : 'OFF'}
                </button>
              </div>
            </aside>
          </div>
          <div className="mock-bar mock-bottom">
            {CAMERAS.map((c) => (
              <button
                key={c}
                onClick={() => setView(c)}
                className={`cam-btn mono ${view === c ? 'active' : ''}`}
              >
                {c}
              </button>
            ))}
            <span className="mock-tools">
              <button className="cam-btn mono" onClick={undo} title="Undo (Ctrl+Z)">
                UNDO
              </button>
              <button className="cam-btn mono" onClick={redo} title="Redo (Ctrl+Shift+Z)">
                REDO
              </button>
              <button className="cam-btn mono" onClick={reset}>
                RESET
              </button>
              <button className="cam-btn mono" onClick={loadSample}>
                SAMPLE
              </button>
              <button
                className="cam-btn mono"
                onClick={() => modelFileRef.current?.click()}
              >
                LOAD GLB
              </button>
              <button className="cam-btn mono" onClick={exportConfig}>
                EXPORT JSON
              </button>
              <button className="cam-btn mono accent" onClick={exportPng}>
                EXPORT PNG
              </button>
              <button className="cam-btn mono accent" onClick={saveCloud}>
                CLOUD SAVE
              </button>
              <button className="cam-btn mono" onClick={loadCloud}>
                CLOUD LOAD
              </button>
              {cloudMsg && <span className="cloud-msg mono">{cloudMsg}</span>}
              <button
                className="cam-btn mono"
                onClick={() => fileRef.current?.click()}
              >
                IMPORT
              </button>
              <input
                ref={modelFileRef}
                type="file"
                accept=".glb,.gltf"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void loadModelFile(f)
                  e.target.value = ''
                }}
              />
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void onImport(f)
                  e.target.value = ''
                }}
              />
            </span>
          </div>
        </div>
      </Reveal>
    </section>
  )
}
