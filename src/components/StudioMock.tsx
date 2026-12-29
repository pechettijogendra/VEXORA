import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import type { Group, Material, MeshStandardMaterial } from 'three'
import { gsap } from '../lib/gsap'
import { Scene } from './Scene'
import { ModelLoader } from './ModelLoader'
import type { MaterialRegistry } from './ModelLoader'
import { Reveal } from './Reveal'
import {
  useConfigStore,
  exportConfig,
  FINISH_PROPS,
  type CameraView,
  type Finish,
  type MaterialSlot,
} from '../store/configStore'
import { useAuth } from '../hooks/useAuth'
import {
  saveConfigCloud,
  listConfigFiles,
  downloadConfig,
} from '../lib/supabase'
import { parseConfig } from '../lib/configSchema'

const FALLBACK_COMPONENTS = ['MF_UPPER', 'MF_SOLE', 'MF_LACES', 'MF_TONGUE', 'MF_LOGO']
const SWATCHES = ['#111311', '#F5F5F0', '#A5D66F', '#898D88', '#B4552D']
const FINISHES: Finish[] = ['MATTE', 'SATIN', 'GLOSS']
const CAMERAS: CameraView[] = ['FRONT', 'SIDE', 'TOP', '¾ VIEW']
const SAMPLE_MODEL = '/models/boom-box.glb'
const MAX_MODEL_BYTES = 50 * 1024 * 1024 // 50 MB — GLB/GLTF upload limit
const MAX_CONFIG_BYTES = 1024 * 1024 // 1 MB — JSON config limit

const CAM_POSITIONS: Record<CameraView, [number, number, number]> = {
  FRONT: [0, 0.6, 8],
  SIDE: [8, 0.6, 0],
  TOP: [0.01, 9, 0.01],
  '¾ VIEW': [5.5, 4, 6.5],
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

export function StudioMock() {
  const component = useConfigStore((s) => s.component)
  const color = useConfigStore((s) => s.color)
  const finish = useConfigStore((s) => s.finish)
  const view = useConfigStore((s) => s.view)
  const modelUrl = useConfigStore((s) => s.modelUrl)
  const slots = useConfigStore((s) => s.slots)
  const {
    setComponent,
    setColor,
    setFinish,
    setView,
    setModelUrl,
    setSlots,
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
  const { user, signInWithGoogle } = useAuth()

  const onModelReady = useCallback(
    (newSlots: MaterialSlot[], registry: MaterialRegistry) => {
      registryRef.current = registry
      setSlots(newSlots)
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

  // GLB loading: sample model or user file (drag & drop / file picker).
  // Uploaded files are untrusted — validate size and magic bytes, never
  // trust the extension alone.
  const loadModelFile = async (file: File) => {
    if (!/\.(glb|gltf)$/i.test(file.name)) return
    if (file.size === 0 || file.size > MAX_MODEL_BYTES) {
      setCloudMsg('MODEL MUST BE 1B–50MB')
      return
    }
    const isGlb = /\.glb$/i.test(file.name)
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer())
    // GLB binary header magic: 'glTF' = 0x67 0x6C 0x54 0x46
    const glbMagic =
      head[0] === 0x67 && head[1] === 0x6c && head[2] === 0x54 && head[3] === 0x46
    if (isGlb !== glbMagic) {
      setCloudMsg('INVALID MODEL — EXPECTED GLB/GLTF')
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

  // Keyboard: Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Ctrl+Y redo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo() }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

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
              <Canvas camera={{ position: [5.5, 4, 6.5], fov: 40 }}>
                <color attach="background" args={['#111311']} />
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
                {modelUrl && (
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
                <OrbitControls makeDefault enablePan={false} />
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
