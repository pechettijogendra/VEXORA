import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, OrbitControls, TransformControls, useProgress } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'
import type { Group, Material, MeshStandardMaterial, Object3D } from 'three'
import { gsap } from '../lib/gsap'
import { Scene } from './Scene'
import { ModelLoader } from './ModelLoader'
import type {
  MaterialRegistry,
  ModelInfo,
  ModelStats,
  NodeRegistry,
  SceneNode,
} from './ModelLoader'
import { Hierarchy } from './Hierarchy'
import { Reveal } from './Reveal'
import {
  useConfigStore,
  exportConfig,
  FINISH_PROPS,
  type CameraView,
  type Finish,
  type KeyframeSample,
  type LightSpec,
  type LightTune,
  type StudioLight,
  type NodeTransform,
  type Quality,
  type SurfaceProps,
  type SavedView,
  type TextureKind,
} from '../store/configStore'
import { useAuth } from '../hooks/useAuth'
import {
  saveConfigCloud,
  listConfigFiles,
  downloadConfig,
} from '../lib/supabase'
import { parseConfig } from '../lib/configSchema'
import { validateModelFile } from '../lib/modelValidation'
import { ErrorBoundary, webgl2Available } from './ErrorBoundary'
import { Modal } from './Modal'
import JSZip from 'jszip'
import {
  listModels,
  modelSignedUrl,
  textureSignedUrl,
  uploadTexture,
  type AssetItem,
} from '../lib/assets'
import {
  hdriUrl,
  listHdri,
  resolveAcgMaps,
  searchAcg,
  type AcgAsset,
  type HdriAsset,
} from '../lib/freeAssets'
import {
  listFreeModels,
  searchFreeModels,
  type FreeModel,
} from '../lib/freeModels'

const FALLBACK_COMPONENTS = ['MF_UPPER', 'MF_SOLE', 'MF_LACES', 'MF_TONGUE', 'MF_LOGO']
const SWATCHES = ['#111311', '#F5F5F0', '#A5D66F', '#898D88', '#B4552D']
const FINISHES: Finish[] = ['MATTE', 'SATIN', 'GLOSS', 'METALLIC', 'CUSTOM']

/** CSS gradient chips previewing each finish before it's applied. */
const FINISH_CHIP: Record<Finish, string> = {
  MATTE: 'linear-gradient(135deg,#9a9a9a 0%,#5f5f5f 100%)',
  SATIN: 'linear-gradient(135deg,#c9c9c9 0%,#8a8a8a 55%,#b0b0b0 100%)',
  GLOSS: 'radial-gradient(circle at 32% 28%,#ffffff 0%,#d8d8d8 28%,#6a6a6a 78%)',
  METALLIC: 'linear-gradient(135deg,#f2f2f2 0%,#8f8f8f 30%,#e6e6e6 52%,#5c5c5c 100%)',
  CUSTOM: 'linear-gradient(135deg,#c8ec9a 0%,#7fae4e 100%)',
}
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
function LightRig({
  preset,
  tune,
  extra,
}: {
  preset: LightingPreset
  tune: LightTune
  extra: StudioLight[]
}) {
  const l = LIGHT_RIG[preset]
  return (
    <>
      <ambientLight intensity={l.ambient * tune.ambient} />
      <directionalLight
        position={tune.keyPos}
        intensity={l.key * tune.key}
        color={tune.keyColor}
      />
      <directionalLight
        position={tune.fill.pos}
        intensity={l.fill * tune.fill.power}
        color={tune.fill.color || '#ffffff'}
      />
      <directionalLight
        position={tune.rim.pos}
        intensity={l.rim * tune.rim.power}
        color={tune.rim.color || l.rimColor}
      />
      {extra.map((lt) => (
        <ExtraLight key={lt.id} l={lt} />
      ))}
    </>
  )
}

/** One user-placed light; spotlights get a target object for aiming. */
function ExtraLight({ l }: { l: StudioLight }) {
  const target = useMemo(() => new THREE.Object3D(), [l.id])
  if (l.type === 'point') {
    return (
      <pointLight position={l.pos} color={l.color} intensity={l.power} />
    )
  }
  return (
    <>
      <spotLight
        position={l.pos}
        color={l.color}
        intensity={l.power}
        angle={l.angle}
        penumbra={l.penumbra}
        target={target}
      />
      <primitive object={target} position={l.target ?? [0, 0, 0]} />
    </>
  )
}

/** Power / color / XYZ controls for one tunable light (fill or rim). */
function SpecControls({
  label,
  spec,
  accent,
  onPatch,
}: {
  label: string
  spec: LightSpec
  accent: string
  onPatch: (p: Partial<LightSpec>) => void
}) {
  return (
    <>
      <label className="slider-row">
        <span className="mono">
          {label} {Math.round(spec.power * 100)}%
        </span>
        <input
          type="range"
          min={0}
          max={2}
          step={0.05}
          value={spec.power}
          onChange={(e) => onPatch({ power: +e.target.value })}
        />
      </label>
      <label className="slider-row">
        <span className="mono">{label} COLOR</span>
        <span className="light-color-ctl">
          <input
            type="color"
            value={spec.color || accent}
            onChange={(e) => onPatch({ color: e.target.value })}
          />
          {spec.color && (
            <button
              type="button"
              className="mono light-auto"
              onClick={() => onPatch({ color: '' })}
              title="Reset to preset color"
            >
              AUTO
            </button>
          )}
        </span>
      </label>
      {(['X', 'Y', 'Z'] as const).map((axis, i) => (
        <label key={axis} className="slider-row">
          <span className="mono">
            {label} {axis} {spec.pos[i].toFixed(0)}
          </span>
          <input
            type="range"
            min={-8}
            max={8}
            step={0.5}
            value={spec.pos[i]}
            onChange={(e) => {
              const pos: [number, number, number] = [...spec.pos]
              pos[i] = +e.target.value
              onPatch({ pos })
            }}
          />
        </label>
      ))}
    </>
  )
}

function findNodeByName(nodes: SceneNode[], name: string): SceneNode | null {
  for (const n of nodes) {
    if (n.name === name) return n
    const found = findNodeByName(n.children, name)
    if (found) return found
  }
  return null
}

function applyNodeTransform(obj: Object3D, t: NodeTransform) {
  obj.position.set(t.position[0], t.position[1], t.position[2])
  obj.rotation.set(
    (t.rotation[0] * Math.PI) / 180,
    (t.rotation[1] * Math.PI) / 180,
    (t.rotation[2] * Math.PI) / 180,
  )
  obj.scale.set(t.scale[0], t.scale[1], t.scale[2])
}

function nodeTransformOf(obj: Object3D): NodeTransform {
  return {
    position: [+obj.position.x.toFixed(3), +obj.position.y.toFixed(3), +obj.position.z.toFixed(3)],
    rotation: [
      +((obj.rotation.x * 180) / Math.PI).toFixed(1),
      +((obj.rotation.y * 180) / Math.PI).toFixed(1),
      +((obj.rotation.z * 180) / Math.PI).toFixed(1),
    ],
    scale: [+obj.scale.x.toFixed(3), +obj.scale.y.toFixed(3), +obj.scale.z.toFixed(3)],
  }
}

const QUALITY_DPR: Record<Quality, [number, number]> = {
  LOW: [1, 1],
  BALANCED: [1, 1.5],
  HIGH: [1, 2],
}

/* ---------------- Workshop panel layout (collapse + resize) ---------------- */

type PanelState = { pl: number; pr: number; lc: boolean; rc: boolean }
const PANEL_KEY = 'vexora-workshop-panels'
const PANEL_DEFAULTS: PanelState = { pl: 230, pr: 240, lc: false, rc: false }

function loadPanelState(): PanelState {
  try {
    const raw = localStorage.getItem(PANEL_KEY)
    if (!raw) return PANEL_DEFAULTS
    const p = JSON.parse(raw) as Partial<PanelState>
    return {
      pl: typeof p.pl === 'number' ? Math.min(420, Math.max(140, p.pl)) : PANEL_DEFAULTS.pl,
      pr: typeof p.pr === 'number' ? Math.min(420, Math.max(140, p.pr)) : PANEL_DEFAULTS.pr,
      lc: p.lc === true,
      rc: p.rc === true,
    }
  } catch {
    return PANEL_DEFAULTS
  }
}

function savePanelState(p: PanelState) {
  try {
    localStorage.setItem(PANEL_KEY, JSON.stringify(p))
  } catch {
    /* storage unavailable — session-only layout */
  }
}

/** Smoothly moves the orbit target to a node's world position (focus). */
function FocusControls({ target }: { target: THREE.Vector3 | null }) {
  const controls = useThree(
    (s) => s.controls as OrbitControlsImpl | null,
  )
  useEffect(() => {
    if (!controls || !target) return
    gsap.to(controls.target, {
      x: target.x,
      y: target.y,
      z: target.z,
      duration: 0.6,
      ease: 'power2.inOut',
      onUpdate: () => controls.update(),
    })
  }, [target, controls])
  return null
}

/**
 * Image-based lighting: procedural RoomEnvironment by default, or a real
 * Poly Haven HDRI (.hdr → PMREM) when `hdriId` is set. Falls back to the
 * procedural env if the HDR fetch/load fails. `bgColor` restores the solid
 * backdrop when the HDRI is removed.
 */
function StudioEnvironment({
  intensity,
  hdriId,
  bgColor,
}: {
  intensity: number
  hdriId: string | null
  bgColor: string
}) {
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)
  // Latest bg color via ref — keeps it out of the effect deps so switching
  // backdrop presets doesn't reload the HDRI.
  const bgRef = useRef(bgColor)
  bgRef.current = bgColor

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    let cancelled = false
    let envTex: THREE.Texture | null = null
    let hdriTex: THREE.Texture | null = null
    let roomTex: THREE.Texture | null = null

    const applyRoom = () => {
      if (cancelled || envTex) return
      roomTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
      scene.environment = roomTex
    }

    if (!hdriId) {
      applyRoom()
    } else {
      void (async () => {
        try {
          const url = await hdriUrl(hdriId)
          if (cancelled) return
          const tex = await new RGBELoader().loadAsync(url)
          if (cancelled) {
            tex.dispose()
            return
          }
          tex.mapping = THREE.EquirectangularReflectionMapping
          hdriTex = tex
          envTex = pmrem.fromEquirectangular(tex).texture
          scene.environment = envTex
          scene.background = tex // HDRI doubles as the backdrop
        } catch {
          applyRoom()
        }
      })()
    }

    return () => {
      cancelled = true
      scene.environment = null
      scene.background = new THREE.Color(bgRef.current)
      envTex?.dispose()
      hdriTex?.dispose()
      roomTex?.dispose()
      pmrem.dispose()
    }
  }, [hdriId, gl, scene])

  useEffect(() => {
    scene.environmentIntensity = intensity
  }, [scene, intensity])
  return null
}

/** Exposes camera pose + smooth apply to UI outside the Canvas. */
interface CameraApi {
  /** Live camera — used by modal transform drag-plane math. */
  camera: THREE.Camera | null
  getPose: () => { position: [number, number, number]; target: [number, number, number] }
  applyPose: (
    position: [number, number, number],
    target: [number, number, number],
  ) => void
  /** Smoothly frame every mesh in the scene from the current view direction. */
  frameAll: () => void
}

function CameraBridge({ api }: { api: { current: CameraApi | null } }) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    api.current = {
      camera,
      frameAll: () => {
        const box = new THREE.Box3()
        scene.traverse((o) => {
          const m = o as THREE.Mesh
          if (m.isMesh && m.geometry) box.expandByObject(o)
        })
        if (box.isEmpty()) return
        const center = box.getCenter(new THREE.Vector3())
        const size = box.getSize(new THREE.Vector3())
        const maxDim = Math.max(size.x, size.y, size.z) || 1
        // Perspective fit: distance so the largest dimension fills ~70% of view
        const dist = (maxDim / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))) * 1.35
        const dir = camera.position.clone().sub(controls?.target ?? new THREE.Vector3()).normalize()
        if (dir.lengthSq() < 0.01) dir.set(1, 0.6, 1).normalize()
        const dest = center.clone().add(dir.multiplyScalar(dist))
        gsap.to(camera.position, {
          x: dest.x,
          y: dest.y,
          z: dest.z,
          duration: 1.1,
          ease: 'power3.inOut',
        })
        if (controls) {
          gsap.to(controls.target, {
            x: center.x,
            y: center.y,
            z: center.z,
            duration: 1.1,
            ease: 'power3.inOut',
            onUpdate: () => controls.update(),
          })
        }
      },
      getPose: () => ({
        position: [camera.position.x, camera.position.y, camera.position.z],
        target: controls
          ? [controls.target.x, controls.target.y, controls.target.z]
          : [0, 0.4, 0],
      }),
      applyPose: (position, target) => {
        gsap.to(camera.position, {
          x: position[0],
          y: position[1],
          z: position[2],
          duration: 1.2,
          ease: 'power3.inOut',
        })
        if (controls) {
          gsap.to(controls.target, {
            x: target[0],
            y: target[1],
            z: target[2],
            duration: 1.2,
            ease: 'power3.inOut',
            onUpdate: () => controls.update(),
          })
        }
      },
    }
    return () => {
      api.current = null
    }
  }, [camera, controls, scene, api])
  return null
}

interface Pose {
  name: string
  position: [number, number, number]
  target: [number, number, number]
}

interface BatchJob {
  views: Pose[]
  onDone: (results: { name: string; blob: Blob }[]) => void
}

const waitFrames = (n: number) =>
  new Promise<void>((resolve) => {
    let left = n
    const tick = () => {
      left -= 1
      if (left <= 0) resolve()
      else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })

/** Renders each pose to a PNG blob — runs inside the Canvas. */
function BatchRenderer({ job }: { job: BatchJob | null }) {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const jobRef = useRef<BatchJob | null>(null)
  jobRef.current = job

  useEffect(() => {
    const j = jobRef.current
    if (!j) return
    let cancelled = false
    const prevEnabled = controls?.enabled ?? true
    const prevAuto = controls?.autoRotate ?? false
    if (controls) {
      controls.enabled = false
      controls.autoRotate = false
    }
    void (async () => {
      const results: { name: string; blob: Blob }[] = []
      const editorObjs: Object3D[] = []
      scene.traverse((o) => {
        if (o.name?.startsWith('EDITOR_')) {
          editorObjs.push(o)
          o.visible = false
        }
      })
      try {
        for (const v of j.views) {
          if (cancelled) break
          camera.position.set(v.position[0], v.position[1], v.position[2])
          if (controls) {
            controls.target.set(v.target[0], v.target[1], v.target[2])
            controls.update()
          }
          await waitFrames(3)
          const blob = await new Promise<Blob | null>((res) =>
            gl.domElement.toBlob(res, 'image/png'),
          )
          if (blob) results.push({ name: v.name, blob })
        }
      } finally {
        editorObjs.forEach((o) => {
          o.visible = true
        })
        if (controls) {
          controls.enabled = prevEnabled
          controls.autoRotate = prevAuto
        }
        if (!cancelled) j.onDone(results)
      }
    })()
    return () => {
      cancelled = true
      if (controls) controls.enabled = prevEnabled
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job])

  return null
}

/** Catches per-model load failures inside the Canvas without killing
 *  the whole viewport (dead blob:/expired URLs, corrupt GLBs). */
class ModelErrorBoundary extends Component<
  { onError?: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError?.()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

/** Loading overlay driven by drei's shared progress store. */
function LoadProgress() {
  const { active, progress } = useProgress()
  if (!active) return null
  return (
    <div className="load-progress mono">
      <span>LOADING MODEL</span>
      <span>{Math.round(progress)}%</span>
    </div>
  )
}

/** Blender-style translate/rotate/scale gizmo on the selected scene node.
 *  OrbitControls is suspended while the gizmo is dragged. */
function SceneGizmo({
  object,
  mode,
  onDragEnd,
}: {
  object: Object3D | null
  mode: 'translate' | 'rotate' | 'scale'
  onDragEnd: () => void
}) {
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null
  const gizmoRef = useRef<{ getHelper?: () => Object3D } | null>(null)
  // Name the in-scene helper so render paths can hide it (EDITOR_* prefix).
  useEffect(() => {
    const helper = gizmoRef.current?.getHelper?.()
    if (helper) helper.name = 'EDITOR_GIZMO'
  })
  if (!object) return null
  return (
    <TransformControls
      ref={gizmoRef as never}
      object={object}
      mode={mode}
      onMouseDown={() => {
        if (controls) controls.enabled = false
      }}
      onMouseUp={() => {
        if (controls) controls.enabled = true
        onDragEnd()
      }}
    />
  )
}

const SPIN_SPEED = 0.9 // rad/s — full turntable rev every ~7s

/** Blender-style single-key shortcuts → hotkeysRef action names. */
const BLENDER_KEYS: Record<string, string> = {
  g: 'move', // grab → translate gizmo
  r: 'rotate',
  s: 'scale',
  '1': 'front', // numpad-style views
  '3': 'right',
  '7': 'top',
  '0': 'persp',
  h: 'hide', // hide selected node (Alt+H shows all)
}

type SpinState = { playing: boolean; duration: number; t: number; offset: number; loop: boolean }

/** Drives whole-scene rotation for the timeline/turntable preview.
 *  rotation.y = offset + t * SPIN_SPEED — scrubbing is exact. */
function SpinDriver({
  group,
  spin,
}: {
  group: RefObject<Group | null>
  spin: RefObject<SpinState>
}) {
  useFrame((_, delta) => {
    const s = spin.current
    const g = group.current
    if (!g) return
    if (s.playing) {
      s.t += delta
      if (s.t >= s.duration) {
        if (s.loop) s.t = 0
        else {
          s.t = s.duration
          s.playing = false
        }
      }
    }
    g.rotation.y = s.offset + s.t * SPIN_SPEED
  })
  return null
}

/* ---------------- Hi-res render + keyframe animation ---------------- */

type RenderFormat = 'png' | 'jpeg'

interface RenderApi {
  /** Render the scene at `scale`× the current pixel ratio → image blob. */
  render: (scale: number, format?: RenderFormat) => Promise<Blob | null>
  /** Render an exact W×H image in tiles (low GPU memory, yields between
   *  tiles so the editor stays responsive) → image blob. */
  renderTiled: (opts: {
    width: number
    height: number
    tile?: number
    format?: RenderFormat
    onProgress?: (done: number, total: number) => void
  }) => Promise<Blob | null>
  /** Temporarily set the drawing-buffer size + camera aspect (video render). */
  setSize: (w: number, h: number) => void
  restoreSize: () => void
  /** Toggle editor-only helpers (grid, edit overlays, gizmo) for export. */
  setHelpersVisible: (v: boolean) => void
}

/** Exposes offscreen-resolution renders to UI outside the Canvas.
 *  `render` is a single framebuffer pass; `renderTiled` stitches tiles via
 *  camera view offsets so 4K/8K output never allocates one huge buffer. */
function RenderBridge({ api }: { api: { current: RenderApi | null } }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const sizeBackup = useRef<{ w: number; h: number; pr: number; aspect: number } | null>(null)
  const mimeFor = (f?: RenderFormat) => (f === 'jpeg' ? 'image/jpeg' : 'image/png')
  useEffect(() => {
    const hideHelpers = (v: boolean) => {
      scene.traverse((o) => {
        if (o.name?.startsWith('EDITOR_')) o.visible = v
      })
    }
    api.current = {
      setHelpersVisible: hideHelpers,
      setSize: (w, h) => {
        const size = new THREE.Vector2()
        gl.getSize(size)
        if (!sizeBackup.current) {
          sizeBackup.current = {
            w: size.x,
            h: size.y,
            pr: gl.getPixelRatio(),
            aspect: (camera as THREE.PerspectiveCamera).aspect,
          }
        }
        gl.setPixelRatio(1)
        gl.setSize(w, h, false)
        const cam = camera as THREE.PerspectiveCamera
        cam.aspect = w / h
        cam.updateProjectionMatrix()
      },
      restoreSize: () => {
        const b = sizeBackup.current
        if (!b) return
        sizeBackup.current = null
        gl.setPixelRatio(b.pr)
        gl.setSize(b.w, b.h, false)
        const cam = camera as THREE.PerspectiveCamera
        cam.aspect = b.aspect
        cam.updateProjectionMatrix()
      },
      render: (scale, format) =>
        new Promise((resolve) => {
          const size = new THREE.Vector2()
          gl.getSize(size)
          const prevPR = gl.getPixelRatio()
          hideHelpers(false)
          gl.setPixelRatio(prevPR * scale)
          gl.setSize(size.x, size.y, false)
          gl.render(scene, camera)
          gl.domElement.toBlob(
            (b) => {
              gl.setPixelRatio(prevPR)
              gl.setSize(size.x, size.y, false)
              hideHelpers(true)
              resolve(b)
            },
            mimeFor(format),
            format === 'jpeg' ? 0.92 : undefined,
          )
        }),
      renderTiled: ({ width, height, tile = 2048, format, onProgress }) =>
        new Promise((resolve) => {
          const size = new THREE.Vector2()
          gl.getSize(size)
          const prevPR = gl.getPixelRatio()
          const cam = camera as THREE.PerspectiveCamera
          const prevAspect = cam.aspect
          cam.aspect = width / height
          cam.updateProjectionMatrix()

          const cols = Math.ceil(width / tile)
          const rows = Math.ceil(height / tile)
          const total = cols * rows
          const out = document.createElement('canvas')
          out.width = width
          out.height = height
          const octx = out.getContext('2d')
          if (!octx) {
            resolve(null)
            return
          }
          const yieldFrame = () => new Promise((r) => setTimeout(r, 0))
          let done = 0

          const run = async () => {
            hideHelpers(false)
            gl.setPixelRatio(1)
            for (let ty = 0; ty < rows; ty++) {
              for (let tx = 0; tx < cols; tx++) {
                const x = tx * tile
                const y = ty * tile
                const w = Math.min(tile, width - x)
                const h = Math.min(tile, height - y)
                gl.setSize(w, h, false)
                cam.setViewOffset(width, height, x, y, w, h)
                cam.updateProjectionMatrix()
                gl.render(scene, cam)
                octx.drawImage(gl.domElement, 0, 0, w, h, x, y, w, h)
                done += 1
                onProgress?.(done, total)
                await yieldFrame()
              }
            }
            cam.clearViewOffset()
            cam.aspect = prevAspect
            cam.updateProjectionMatrix()
            gl.setPixelRatio(prevPR)
            gl.setSize(size.x, size.y, false)
            hideHelpers(true)
            out.toBlob(
              (b) => resolve(b),
              mimeFor(format),
              format === 'jpeg' ? 0.92 : undefined,
            )
          }
          void run()
        }),
    }
    return () => {
      api.current = null
    }
  }, [gl, scene, camera, api])
  return null
}

interface AnimState {
  t: number
  duration: number
  playing: boolean
}

const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const DEG = Math.PI / 180

/** Plays back per-node transform keyframes with linear interpolation.
 *  Holds first/last pose outside the keyed range; loops at duration. */
function AnimDriver({
  nodeMapRef,
  keysRef,
  anim,
}: {
  nodeMapRef: RefObject<NodeRegistry>
  keysRef: RefObject<Record<string, KeyframeSample[]>>
  anim: RefObject<AnimState>
}) {
  useFrame((_, delta) => {
    const a = anim.current
    const keys = keysRef.current
    const map = nodeMapRef.current
    if (a.playing) {
      a.t += delta
      if (a.t >= a.duration) a.t = a.t % a.duration
    }
    const t = a.t
    for (const [id, kfs] of Object.entries(keys)) {
      if (kfs.length === 0) continue
      const obj = map.get(id)
      if (!obj) continue
      let lo = kfs[0]
      let hi = kfs[kfs.length - 1]
      if (kfs.length > 1) {
        if (t <= kfs[0].t) {
          lo = hi = kfs[0]
        } else if (t >= kfs[kfs.length - 1].t) {
          lo = hi = kfs[kfs.length - 1]
        } else {
          for (let i = 0; i < kfs.length - 1; i++) {
            if (t >= kfs[i].t && t <= kfs[i + 1].t) {
              lo = kfs[i]
              hi = kfs[i + 1]
              break
            }
          }
        }
      }
      const span = hi.t - lo.t
      const u = span > 0 ? Math.min(1, Math.max(0, (t - lo.t) / span)) : 1
      const mix = (x: number, y: number) => lerp(x, y, u)
      obj.position.set(
        mix(lo.tr.position[0], hi.tr.position[0]),
        mix(lo.tr.position[1], hi.tr.position[1]),
        mix(lo.tr.position[2], hi.tr.position[2]),
      )
      obj.rotation.set(
        mix(lo.tr.rotation[0], hi.tr.rotation[0]) * DEG,
        mix(lo.tr.rotation[1], hi.tr.rotation[1]) * DEG,
        mix(lo.tr.rotation[2], hi.tr.rotation[2]) * DEG,
      )
      obj.scale.set(
        mix(lo.tr.scale[0], hi.tr.scale[0]),
        mix(lo.tr.scale[1], hi.tr.scale[1]),
        mix(lo.tr.scale[2], hi.tr.scale[2]),
      )
    }
  })
  return null
}

/** Click-to-select: raycasts on click (ignoring drags) and maps the hit
 *  object back to its SceneNode, so viewport picking matches the
 *  hierarchy and auto-selects the node's material slot. */
function ViewportPicker({
  nodeById,
  onPick,
}: {
  nodeById: RefObject<Map<string, SceneNode>>
  onPick: (node: SceneNode | null) => void
}) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const raycaster = useThree((s) => s.raycaster)
  const pickRef = useRef(onPick)
  useEffect(() => {
    pickRef.current = onPick
  }, [onPick])

  useEffect(() => {
    const el = gl.domElement
    let downX = 0
    let downY = 0
    const onDown = (e: PointerEvent) => {
      if (e.button === 0) {
        downX = e.clientX
        downY = e.clientY
      }
    }
    const onUp = (e: PointerEvent) => {
      if (e.button !== 0) return
      // Ignore orbit/pan/gizmo drags — only true clicks select.
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return
      const rect = el.getBoundingClientRect()
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      )
      raycaster.setFromCamera(ndc, camera)
      const hits = raycaster.intersectObjects(scene.children, true)
      const map = nodeById.current
      for (const hit of hits) {
        let o: THREE.Object3D | null = hit.object
        while (o) {
          const node = map.get(o.uuid)
          if (node) {
            pickRef.current(node)
            return
          }
          o = o.parent
        }
      }
      pickRef.current(null)
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointerup', onUp)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointerup', onUp)
    }
  }, [gl, scene, camera, raycaster, nodeById])
  return null
}

/** Highlights the selected node's materials with a lime emissive so the
 *  active object reads clearly in the viewport. Restores on deselect. */
function SelectionHighlight({ object }: { object: Object3D | null }) {
  const saved = useRef(
    new Map<Material, { emissive: THREE.Color; intensity: number }>(),
  )
  useEffect(() => {
    for (const [m, o] of saved.current) {
      const sm = m as THREE.MeshStandardMaterial
      sm.emissive.copy(o.emissive)
      sm.emissiveIntensity = o.intensity
    }
    saved.current.clear()
    if (!object) return
    object.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const m of mats) {
        const sm = m as THREE.MeshStandardMaterial
        if (!sm.emissive) continue
        if (!saved.current.has(sm)) {
          saved.current.set(sm, {
            emissive: sm.emissive.clone(),
            intensity: sm.emissiveIntensity,
          })
        }
        sm.emissive.set('#a5d66f')
        sm.emissiveIntensity = Math.max(sm.emissiveIntensity, 0.4)
      }
    })
    return () => {
      for (const [m, o] of saved.current) {
        const sm = m as THREE.MeshStandardMaterial
        sm.emissive.copy(o.emissive)
        sm.emissiveIntensity = o.intensity
      }
      saved.current.clear()
    }
  }, [object])
  return null
}

/* ---------------- Edit mode: vertex / edge / face selection ---------------- */

type EditSelMode = 'vertex' | 'edge' | 'face'

interface EditGeo {
  pos: THREE.BufferAttribute
  index: THREE.BufferAttribute | null
  posCount: number
  triCount: number
  diag: number
  edges: [number, number][] | null
  allEdgePos: Float32Array | null
}

const buildEditGeo = (mesh: THREE.Mesh): EditGeo => {
  const geo = mesh.geometry
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  const index = geo.getIndex()
  const posCount = pos.count
  const triCount = Math.floor((index ? index.count : posCount) / 3)
  const box = new THREE.Box3().setFromBufferAttribute(pos)
  const diag = box.getSize(new THREE.Vector3()).length() || 1
  return { pos, index, posCount, triCount, diag, edges: null, allEdgePos: null }
}

const geoVert = (g: EditGeo, t: number, i: number): number =>
  g.index ? (g.index.array as ArrayLike<number>)[t * 3 + i] : t * 3 + i

const faceVerts = (g: EditGeo, f: number): [number, number, number] => [
  geoVert(g, f, 0),
  geoVert(g, f, 1),
  geoVert(g, f, 2),
]

/** Unique edges of the whole mesh — built lazily on first edge-mode use. */
const ensureEdges = (g: EditGeo): [number, number][] => {
  if (g.edges) return g.edges
  const edges: [number, number][] = []
  const seen = new Set<number>()
  const n = g.posCount
  for (let t = 0; t < g.triCount; t++) {
    const a = geoVert(g, t, 0)
    const b = geoVert(g, t, 1)
    const c = geoVert(g, t, 2)
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const k = p < q ? p * n + q : q * n + p
      if (!seen.has(k)) {
        seen.add(k)
        edges.push([p, q])
      }
    }
  }
  g.edges = edges
  return edges
}

/** Raycast pick → vertex / edge / face ids under the cursor (mesh-local). */
function pickEditElement(
  hit: THREE.Intersection,
  g: EditGeo,
  mode: EditSelMode,
): number[] | null {
  const p = hit.point.clone()
  ;(hit.object as THREE.Object3D).worldToLocal(p)
  const arr = g.pos.array as ArrayLike<number>
  const distToVert = (i: number) => {
    const x = arr[i * 3] - p.x
    const y = arr[i * 3 + 1] - p.y
    const z = arr[i * 3 + 2] - p.z
    return x * x + y * y + z * z
  }
  if (mode === 'face') {
    return hit.faceIndex != null && hit.faceIndex >= 0 ? [hit.faceIndex] : null
  }
  if (mode === 'vertex') {
    const limit = (g.diag * 0.12) ** 2
    let best = -1
    let bestD = limit
    for (let i = 0; i < g.posCount; i++) {
      const d = distToVert(i)
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    if (best >= 0) return [best]
    // Fallback: nearest corner of the struck face — guarantees a pick.
    if (hit.faceIndex != null && hit.faceIndex >= 0) {
      const [a, b, c] = faceVerts(g, hit.faceIndex)
      let fb = a
      let fd = distToVert(a)
      for (const i of [b, c]) {
        const d = distToVert(i)
        if (d < fd) {
          fd = d
          fb = i
        }
      }
      return [fb]
    }
    return null
  }
  // Edge mode — nearest mesh edge to the hit point (full scan; edge
  // counts are modest and this runs once per click).
  if (hit.faceIndex == null || hit.faceIndex < 0) return null
  const edges = ensureEdges(g)
  let bestEi = -1
  let bestD = (g.diag * 0.06) ** 2
  for (let ei = 0; ei < edges.length; ei++) {
    const [i, j] = edges[ei]
    const ax = arr[i * 3]
    const ay = arr[i * 3 + 1]
    const az = arr[i * 3 + 2]
    const abx = arr[j * 3] - ax
    const aby = arr[j * 3 + 1] - ay
    const abz = arr[j * 3 + 2] - az
    const apx = p.x - ax
    const apy = p.y - ay
    const apz = p.z - az
    const len2 = abx * abx + aby * aby + abz * abz || 1e-9
    const u = Math.min(1, Math.max(0, (apx * abx + apy * aby + apz * abz) / len2))
    const dx = apx - abx * u
    const dy = apy - aby * u
    const dz = apz - abz * u
    const d = dx * dx + dy * dy + dz * dz
    if (d < bestD) {
      bestD = d
      bestEi = ei
    }
  }
  return bestEi >= 0 ? [bestEi] : null
}

/** Edit-mode viewport picking — clicks resolve to mesh elements instead of
 *  scene nodes. Shift-click toggles elements, plain click replaces. */
function EditPicker({
  active,
  mesh,
  geo,
  mode,
  modalActive,
  onElement,
}: {
  active: boolean
  mesh: THREE.Mesh | null
  geo: EditGeo | null
  mode: EditSelMode
  modalActive: boolean
  onElement: (ids: number[] | null, additive: boolean) => void
}) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const raycaster = useThree((s) => s.raycaster)
  const cb = useRef(onElement)
  useEffect(() => {
    cb.current = onElement
  }, [onElement])

  useEffect(() => {
    if (!active || !mesh || !geo) return
    const el = gl.domElement
    let downX = 0
    let downY = 0
    const onDown = (e: PointerEvent) => {
      if (e.button === 0) {
        downX = e.clientX
        downY = e.clientY
      }
    }
    const onUp = (e: PointerEvent) => {
      if (e.button !== 0 || modalActive) return
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return
      const rect = el.getBoundingClientRect()
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      )
      raycaster.setFromCamera(ndc, camera)
      const hits = raycaster.intersectObject(mesh, true)
      const hit = hits.find((h) => {
        let o: THREE.Object3D | null = h.object
        while (o) {
          if (o === mesh) return true
          o = o.parent
        }
        return false
      })
      if (!hit) {
        cb.current(null, e.shiftKey)
        return
      }
      cb.current(pickEditElement(hit, geo, mode), e.shiftKey)
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointerup', onUp)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointerup', onUp)
    }
  }, [active, mesh, geo, mode, modalActive, gl, scene, camera, raycaster])
  return null
}

/** Renders the active edit-mode selection: vertex points, edge lines or
 *  translucent face patches. Named EDITOR_* so render paths can hide it. */
function EditOverlay({
  geo,
  mode,
  ids,
}: {
  geo: EditGeo
  mode: EditSelMode
  ids: number[]
}) {
  const overlay = useMemo(() => {
    if (ids.length === 0) return null
    const group = new THREE.Group()
    group.name = 'EDITOR_OVERLAYS'
    const arr = geo.pos.array as ArrayLike<number>
    const lime = new THREE.Color('#a5d66f')

    if (mode === 'vertex') {
      const g = new THREE.BufferGeometry()
      g.setAttribute(
        'position',
        new THREE.BufferAttribute(
          geo.pos.array instanceof Float32Array
            ? geo.pos.array
            : new Float32Array(geo.pos.array as ArrayLike<number>),
          3,
        ),
      )
      const colors = new Float32Array(geo.posCount * 3)
      const dim = new THREE.Color('#3a3f46')
      for (let i = 0; i < geo.posCount; i++) {
        colors[i * 3] = dim.r
        colors[i * 3 + 1] = dim.g
        colors[i * 3 + 2] = dim.b
      }
      for (const i of ids) {
        colors[i * 3] = lime.r
        colors[i * 3 + 1] = lime.g
        colors[i * 3 + 2] = lime.b
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      const pts = new THREE.Points(
        g,
        new THREE.PointsMaterial({
          size: 5,
          sizeAttenuation: false,
          vertexColors: true,
          depthTest: false,
          transparent: true,
          opacity: 0.9,
        }),
      )
      pts.renderOrder = 999
      pts.frustumCulled = false
      group.add(pts)
    } else if (mode === 'edge') {
      const edges = ensureEdges(geo)
      const pos: number[] = []
      const col: number[] = []
      for (const ei of ids) {
        const [a, b] = edges[ei] ?? [-1, -1]
        if (a < 0) continue
        pos.push(arr[a * 3], arr[a * 3 + 1], arr[a * 3 + 2], arr[b * 3], arr[b * 3 + 1], arr[b * 3 + 2])
        col.push(lime.r, lime.g, lime.b, lime.r, lime.g, lime.b)
      }
      if (pos.length) {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3))
        const lines = new THREE.LineSegments(
          g,
          new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }),
        )
        lines.renderOrder = 999
        group.add(lines)
      }
      // Faint full wireframe for context on reasonably-sized meshes.
      if (geo.triCount <= 30000) {
        const all = ensureEdges(geo)
        const fp = new Float32Array(all.length * 6)
        let k = 0
        for (const [a, b] of all) {
          fp[k++] = arr[a * 3]; fp[k++] = arr[a * 3 + 1]; fp[k++] = arr[a * 3 + 2]
          fp[k++] = arr[b * 3]; fp[k++] = arr[b * 3 + 1]; fp[k++] = arr[b * 3 + 2]
        }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(fp, 3))
        const wl = new THREE.LineSegments(
          g,
          new THREE.LineBasicMaterial({ color: '#2c3138', depthTest: false, transparent: true, opacity: 0.5 }),
        )
        wl.renderOrder = 998
        group.add(wl)
      }
    } else {
      // Face mode — translucent lime patches over selected triangles.
      const pos: number[] = []
      for (const f of ids) {
        const [a, b, c] = faceVerts(geo, f)
        for (const i of [a, b, c]) {
          pos.push(arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2])
        }
      }
      if (pos.length) {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
        const m = new THREE.MeshBasicMaterial({
          color: lime,
          transparent: true,
          opacity: 0.38,
          depthTest: false,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
        const mesh = new THREE.Mesh(g, m)
        mesh.renderOrder = 998
        group.add(mesh)
      }
    }
    return group.children.length ? group : null
  }, [geo, mode, ids])

  useEffect(
    () => () => {
      overlay?.traverse((o) => {
        const anyO = o as THREE.Mesh
        anyO.geometry?.dispose?.()
        const mat = anyO.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
        else mat?.dispose?.()
      })
    },
    [overlay],
  )
  if (!overlay) return null
  return <primitive object={overlay} />
}

/** Editor-only ground grid — named EDITOR_GRID so render/record paths hide it. */
function EditorGrid() {
  const ref = useRef<THREE.GridHelper>(null)
  useEffect(() => {
    const m = ref.current?.material as THREE.LineBasicMaterial | undefined
    if (m) {
      m.transparent = true
      m.opacity = 0.45
      m.depthWrite = false
    }
  }, [])
  return (
    <gridHelper
      ref={ref}
      name="EDITOR_GRID"
      args={[30, 30, '#2e333b', '#1b1e23']}
      position={[0, -1.416, 0]}
    />
  )
}

/** Writes a live perf readout (FPS + scene triangles + mesh count) into a
 *  DOM node outside the Canvas. */
function FpsProbe({ target }: { target: RefObject<HTMLElement | null> }) {
  const scene = useThree((s) => s.scene)
  const frames = useRef(0)
  const last = useRef(performance.now())
  useFrame(() => {
    frames.current += 1
    const now = performance.now()
    const elapsed = now - last.current
    if (elapsed >= 500) {
      if (target.current) {
        let tris = 0
        let meshes = 0
        scene.traverse((o) => {
          const m = o as THREE.Mesh
          if (!m.isMesh || !m.visible) return
          meshes += 1
          const g = m.geometry
          const count = g.index ? g.index.count : g.attributes.position?.count ?? 0
          const instances = (m as THREE.InstancedMesh).isInstancedMesh
            ? (m as THREE.InstancedMesh).count
            : 1
          tris += Math.floor((count / 3) * instances)
        })
        const t =
          tris >= 1000 ? `${(tris / 1000).toFixed(1)}K` : `${tris}`
        target.current.textContent = `${Math.round((frames.current * 1000) / elapsed)} FPS · ${t} TRI · ${meshes} MESH`
      }
      frames.current = 0
      last.current = now
    }
  })
  return null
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

/** Custom point/spot lights — power, color, position and beam controls. */
function CustomLights() {
  const extraLights = useConfigStore((s) => s.extraLights)
  const setExtraLights = useConfigStore((s) => s.setExtraLights)
  const updateExtraLight = useConfigStore((s) => s.updateExtraLight)

  const addLight = () => {
    const id = `light-${Date.now()}`
    setExtraLights([
      ...extraLights,
      {
        id,
        type: 'point',
        power: 60,
        color: '#ffe8b0',
        pos: [2.5, 3.5, 1.5],
        angle: 0.7,
        penumbra: 0.45,
      },
    ])
  }

  const posRow = (l: StudioLight, axis: 0 | 1 | 2, label: string) => (
    <label className="slider-row" key={label}>
      <span className="mono">
        {`LIGHT ${label}`} {l.pos[axis].toFixed(1)}
      </span>
      <input
        type="range"
        min={-8}
        max={8}
        step={0.1}
        value={l.pos[axis]}
        onChange={(e) => {
          const pos: [number, number, number] = [...l.pos]
          pos[axis] = Number(e.target.value)
          updateExtraLight(l.id, { pos })
        }}
      />
    </label>
  )

  return (
    <>
      {extraLights.length === 0 && (
        <p className="mono preset-empty">NO CUSTOM LIGHTS</p>
      )}
      {extraLights.map((l, i) => (
        <div key={l.id} className="cl-item">
          <div className="cl-head mono">
            <span>
              LIGHT {i + 1} · {l.type === 'point' ? 'POINT' : 'SPOT'}
            </span>
            <span>
              <button
                className="cam-btn mono"
                onClick={() =>
                  updateExtraLight(l.id, {
                    type: l.type === 'point' ? 'spot' : 'point',
                  })
                }
              >
                {l.type === 'point' ? 'PT' : 'SP'}
              </button>
              <button
                className="cam-btn mono"
                onClick={() =>
                  setExtraLights(extraLights.filter((x) => x.id !== l.id))
                }
              >
                ×
              </button>
            </span>
          </div>
          <label className="slider-row">
            <span className="mono">POWER {l.power}%</span>
            <input
              type="range"
              min={0}
              max={300}
              value={l.power}
              onChange={(e) =>
                updateExtraLight(l.id, { power: Number(e.target.value) })
              }
            />
          </label>
          <label className="slider-row">
            <span className="mono">COLOR</span>
            <span className="light-color-ctl">
              <input
                type="color"
                value={l.color}
                onChange={(e) =>
                  updateExtraLight(l.id, { color: e.target.value })
                }
              />
            </span>
          </label>
          {posRow(l, 0, 'X')}
          {posRow(l, 1, 'Y')}
          {posRow(l, 2, 'Z')}
          {l.type === 'spot' && (
            <>
              <label className="slider-row">
                <span className="mono">
                  ANGLE {Math.round(l.angle * 57.2958)}°
                </span>
                <input
                  type="range"
                  min={10}
                  max={170}
                  value={Math.round(l.angle * 57.2958)}
                  onChange={(e) =>
                    updateExtraLight(l.id, {
                      angle: Number(e.target.value) / 57.2958,
                    })
                  }
                />
              </label>
              <label className="slider-row">
                <span className="mono">
                  PEN {Math.round(l.penumbra * 100)}%
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(l.penumbra * 100)}
                  onChange={(e) =>
                    updateExtraLight(l.id, {
                      penumbra: Number(e.target.value) / 100,
                    })
                  }
                />
              </label>
              {(['X', 'Y', 'Z'] as const).map((axis, ai) => {
                const tgt = l.target ?? ([0, 0, 0] as [number, number, number])
                return (
                  <label className="slider-row" key={`tgt-${axis}`}>
                    <span className="mono">
                      AIM {axis} {tgt[ai].toFixed(1)}
                    </span>
                    <input
                      type="range"
                      min={-8}
                      max={8}
                      step={0.1}
                      value={tgt[ai]}
                      onChange={(e) => {
                        const next: [number, number, number] = [...tgt]
                        next[ai] = Number(e.target.value)
                        updateExtraLight(l.id, { target: next })
                      }}
                    />
                  </label>
                )
              })}
            </>
          )}
        </div>
      ))}
      <button className="cam-btn mono cl-add" onClick={addLight}>
        + ADD LIGHT
      </button>
    </>
  )
}

export function StudioMock({
  onSaveRequest,
  onLoadAsset,
  readOnly = false,
}: {
  onSaveRequest?: () => void
  onLoadAsset?: (signedUrl: string, assetPath: string) => void
  /** Public share view: viewport stays interactive, chrome is disabled. */
  readOnly?: boolean
} = {}) {
  const component = useConfigStore((s) => s.component)
  const color = useConfigStore((s) => s.color)
  const finish = useConfigStore((s) => s.finish)
  const view = useConfigStore((s) => s.view)
  const modelUrl = useConfigStore((s) => s.modelUrl)
  const slots = useConfigStore((s) => s.slots)
  const surface = useConfigStore((s) => s.surface)
  const quality = useConfigStore((s) => s.quality)
  const lighting = useConfigStore((s) => s.lighting) as LightingPreset
  const envPreset = useConfigStore((s) => s.envPreset) as EnvPreset
  const autoRotate = useConfigStore((s) => s.autoRotate)
  const showShadows = useConfigStore((s) => s.showShadows)
  const lightTune = useConfigStore((s) => s.lightTune)
  const extraLights = useConfigStore((s) => s.extraLights)
  const hiddenNodeNames = useConfigStore((s) => s.hiddenNodes)
  const nodeTransforms = useConfigStore((s) => s.nodeTransforms)
  const materialPresets = useConfigStore((s) => s.materialPresets)
  const variants = useConfigStore((s) => s.variants)
  const slotTextures = useConfigStore((s) => s.slotTextures)
  const envHdri = useConfigStore((s) => s.envHdri)
  const savedViews = useConfigStore((s) => s.savedViews)
  const extraModels = useConfigStore((s) => s.extraModels)
  const {
    setComponent,
    setColor,
    setFinish,
    setView,
    setModelUrl,
    setSlots,
    setSurface,
    setQuality,
    setLighting,
    setEnvPreset,
    setAutoRotate,
    setShowShadows,
    setLightTune,
    setNodeTransform,
    setHiddenNodes,
    saveMaterialPreset,
    deleteMaterialPreset,
    saveVariant,
    deleteVariant,
    applyLook,
    setSlotTexture,
    setSlotTextures,
    setEnvHdri,
    saveView,
    deleteView,
    addExtraModel,
    removeExtraModel,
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
  const extraFileRef = useRef<HTMLInputElement>(null)
  const registryRef = useRef<MaterialRegistry>(new Map())
  const [initialColor] = useState(() => useConfigStore.getState().color)
  const [dragging, setDragging] = useState(false)
  const [cloudMsg, setCloudMsg] = useState('')
  const [stats, setStats] = useState<ModelStats | null>(null)
  const [nodes, setNodes] = useState<SceneNode[]>([])
  const [nodeMap, setNodeMap] = useState<NodeRegistry>(new Map())
  const [selectedNode, setSelectedNode] = useState<SceneNode | null>(null)
  const [focusTarget, setFocusTarget] = useState<THREE.Vector3 | null>(null)
  const [webglOk] = useState(() => webgl2Available())
  const [applyAll, setApplyAll] = useState(false)
  const [mobilePanels, setMobilePanels] = useState(false)
  const [assetsOpen, setAssetsOpen] = useState(false)
  const [assets, setAssets] = useState<AssetItem[]>([])
  const [assetsLoading, setAssetsLoading] = useState(false)
  const [colorHistory, setColorHistory] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('vexora-color-history') ?? '[]')
    } catch {
      return []
    }
  })
  const [presetName, setPresetName] = useState('')
  const [variantName, setVariantName] = useState('')
  const [texKind, setTexKind] = useState<TextureKind>('map')
  type LibraryTab = 'tex' | 'hdri' | 'models'
  const [libOpen, setLibOpen] = useState<LibraryTab | null>(null)
  const [acgQuery, setAcgQuery] = useState('')
  const [acgResults, setAcgResults] = useState<AcgAsset[]>([])
  const [acgLoading, setAcgLoading] = useState(false)
  const [acgError, setAcgError] = useState('')
  const [hdriQuery, setHdriQuery] = useState('')
  const [hdriResults, setHdriResults] = useState<HdriAsset[]>([])
  const [hdriLoading, setHdriLoading] = useState(false)
  const [modelCatalog, setModelCatalog] = useState<FreeModel[] | null>(null)
  const [modelQuery, setModelQuery] = useState('')
  const [modelLoading, setModelLoading] = useState(false)
  const [modelError, setModelError] = useState('')
  const texInputRef = useRef<HTMLInputElement>(null)
  const camApi = useRef<CameraApi | null>(null)
  const recRef = useRef<MediaRecorder | null>(null)
  const [viewsOpen, setViewsOpen] = useState(false)
  const [viewName, setViewName] = useState('')
  const [batchJob, setBatchJob] = useState<BatchJob | null>(null)
  const [rendering, setRendering] = useState(false)
  const [recording, setRecording] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteQuery, setPaletteQuery] = useState('')
  const [paletteIndex, setPaletteIndex] = useState(0)
  const [panels, setPanels] = useState<PanelState>(loadPanelState)
  const fpsRef = useRef<HTMLSpanElement>(null)
  const [gizmoMode, setGizmoMode] = useState<'translate' | 'rotate' | 'scale'>('translate')
  /** Blender-style modal transform (G/R/S) — non-null while a drag-modal
   *  is capturing the mouse. */
  const [modalMode, setModalMode] = useState<'translate' | 'rotate' | 'scale' | null>(null)
  const [modalAxis, setModalAxis] = useState<string | null>(null)
  const [timelineOpen, setTimelineOpen] = useState(false)
  const [spinUi, setSpinUi] = useState({ playing: false, t: 0, duration: 6 })
  const spinRef = useRef<SpinState>({ playing: false, duration: 6, t: 0, offset: 0, loop: true })
  const spinGroupRef = useRef<Group>(null)
  const [assetBrowser, setAssetBrowser] = useState<AssetItem[]>([])
  const [assetQuery, setAssetQuery] = useState('')
  const [resolvedExtras, setResolvedExtras] = useState<Record<string, string>>({})
  // Per-model load results — merged into one scene for multi-model support
  const infosRef = useRef(new Map<string, ModelInfo>())
  // Signed texture URLs cached ~50 min (they live 1h); blob:/http pass through
  const texCache = useRef(new Map<string, { url: string; at: number }>())
  const [texTick, setTexTick] = useState(0)
  const { user, signInWithGoogle } = useAuth()

  /** Merge every loaded model into slots/registry/nodes/stats. */
  const mergeScene = useCallback(() => {
    const allSlots: { id: string; label: string }[] = []
    const registry: MaterialRegistry = new Map()
    const allNodes: SceneNode[] = []
    const nodeMap: NodeRegistry = new Map()
    let meshes = 0
    let triangles = 0
    let dims = { x: 0, y: 0, z: 0 }
    const extras = useConfigStore.getState().extraModels
    const nameOf = (key: string) =>
      key === 'primary' ? 'PRIMARY' : (extras.find((m) => m.id === key)?.name ?? 'MODEL')

    for (const [key, info] of infosRef.current) {
      const isPrimary = key === 'primary'
      const name = nameOf(key)
      for (const s of info.slots) {
        allSlots.push({
          ...s,
          label: isPrimary ? s.label : `${name} · ${s.label}`,
        })
        const mats = info.registry.get(s.id) ?? []
        const existing = registry.get(s.id)
        if (existing) existing.push(...mats)
        else registry.set(s.id, [...mats])
      }
      if (isPrimary) {
        allNodes.push(...info.nodes)
      } else {
        // Extra models sit under a named group root in the hierarchy
        allNodes.push({
          id: `model-${key}`,
          name,
          type: 'GROUP',
          slotId: null,
          children: info.nodes,
        })
      }
      for (const [id, obj] of info.nodeMap) nodeMap.set(id, obj)
      meshes += info.stats.meshes
      triangles += info.stats.triangles
      if (isPrimary) dims = info.stats.dimensions
    }

    registryRef.current = registry
    setSlots(allSlots)
    setStats({
      meshes,
      materials: allSlots.length,
      triangles,
      dimensions: dims,
    })
    setNodes(allNodes)
    setNodeMap(nodeMap)
    setSelectedNode(null)
  }, [setSlots])

  // Callbacks must be referentially stable per model key — ModelLoader's
  // effect depends on `onReady`, so a fresh closure each render would loop.
  const readyCache = useRef(new Map<string, (info: ModelInfo) => void>())
  // Auto-frame once per primary model so new loads are never tiny/off-center
  const didFrameRef = useRef(false)

  const onModelReady = useCallback(
    (key: string) => {
      let cb = readyCache.current.get(key)
      if (!cb) {
        cb = (info: ModelInfo) => {
          infosRef.current.set(key, info)
          mergeScene()
          if (key === 'primary' && !didFrameRef.current) {
            didFrameRef.current = true
            // Wait two frames so the loaded meshes exist in the scene graph
            requestAnimationFrame(() =>
              requestAnimationFrame(() => camApi.current?.frameAll()),
            )
          }
          // Persisted node transforms + visibility are re-applied by the
          // sync effect keyed on nodeTransforms/hiddenNodes.
        }
        readyCache.current.set(key, cb)
      }
      return cb
    },
    [mergeScene],
  )

  // Resolve extra-model refs (`asset:` → signed URL) for rendering
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const next: Record<string, string> = {}
      for (const m of extraModels) {
        if (m.ref.startsWith('asset:')) {
          try {
            next[m.id] = await modelSignedUrl(m.ref.slice(6))
          } catch {
            /* unresolvable asset — skipped */
          }
        } else {
          next[m.id] = m.ref
        }
      }
      if (!cancelled) setResolvedExtras(next)
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extraModels, texTick])

  // Primary model swap → drop its stale load info before the new one arrives
  useEffect(() => {
    infosRef.current.delete('primary')
    didFrameRef.current = false
    mergeScene()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelUrl])

  const removeExtra = (id: string) => {
    infosRef.current.delete(id)
    mergeScene()
    removeExtraModel(id)
  }

  /** Add an uploaded GLB as an extra scene model (does not replace primary). */
  const addExtraFile = async (file: File) => {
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
    addExtraModel(URL.createObjectURL(file), file.name.replace(/\.glb?$|\.gltf$/i, ''))
    setCloudMsg('MODEL ADDED TO SCENE')
  }

  // Extra models render side-by-side; the row is centered on the origin
  const extraList = extraModels
    .map((m) => ({ ...m, url: resolvedExtras[m.id] }))
    .filter((m) => m.url)
  const modelCount = (modelUrl ? 1 : 0) + extraList.length
  const modelOffset = (i: number) =>
    modelCount > 1 ? (i - (modelCount - 1) / 2) * 3.4 : 0

  /** Materials targeted by color/finish edits for the active slot. */
  const activeMaterials = (): Material[] => {
    if (modelUrl && slots.length > 0) {
      const slot = slots[component]
      return slot ? (registryRef.current.get(slot.id) ?? []) : []
    }
    return bodyMat.current ? [bodyMat.current] : []
  }

  // Materials targeted by color/finish edits — active slot, or every
  // slot when "apply to all parts" is on.
  const targetMaterials = (): Material[] => {
    if (applyAll && modelUrl && slots.length > 0) {
      return slots.flatMap((s) => registryRef.current.get(s.id) ?? [])
    }
    return activeMaterials()
  }

  const pushColorHistory = (hex: string) => {
    setColorHistory((h) => {
      const next = [hex, ...h.filter((c) => c !== hex)].slice(0, 8)
      localStorage.setItem('vexora-color-history', JSON.stringify(next))
      return next
    })
  }

  // Smooth GSAP material color transitions
  const applyColor = (hex: string) => {
    setColor(hex)
    pushColorHistory(hex)
    const target = new THREE.Color(hex)
    for (const mat of targetMaterials()) {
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

  // Finish presets drive the surface sliders (single source of truth for
  // PBR props) — CUSTOM leaves them to manual adjustment.
  const pickFinish = (f: Finish) => {
    setFinish(f)
    if (f === 'CUSTOM') return
    const props = FINISH_PROPS[f]
    setSurface({ roughness: props.roughness, metalness: props.metalness })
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

  /** Apply surface overrides — the sync effect repaints materials. */
  const applySurface = (patch: Partial<SurfaceProps>) => setSurface(patch)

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

  // Undo/redo (and any store-driven change) must repaint the active slot:
  // color + surface are the persisted source of truth for materials.
  useEffect(() => {
    const s = useConfigStore.getState()
    const target = new THREE.Color(s.color)
    const emissive = new THREE.Color(s.surface.emissive)
    for (const mat of activeMaterials()) {
      const m = mat as unknown as Record<string, unknown>
      if ('color' in m) {
        const c = (m as { color: THREE.Color }).color
        if (c.getHexString() !== s.color.slice(1)) {
          gsap.to(c, { r: target.r, g: target.g, b: target.b, duration: 0.4 })
        }
      }
      if ('roughness' in m) (m as { roughness: number }).roughness = s.surface.roughness
      if ('metalness' in m) (m as { metalness: number }).metalness = s.surface.metalness
      if ('opacity' in m) {
        ;(mat as { transparent: boolean }).transparent = s.surface.opacity < 1
        ;(m as { opacity: number }).opacity = s.surface.opacity
      }
      if ('emissive' in m) {
        const e = m.emissive as THREE.Color | undefined
        e?.set(emissive)
        if ('emissiveIntensity' in m) {
          ;(m as { emissiveIntensity: number }).emissiveIntensity =
            s.surface.emissive === '#000000' ? 0 : 1
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [color, surface, component, slots])

  /* ---------- Texture Studio ----------
   * `tex:<path>` refs resolve to 1h signed URLs (cached ~50 min); blob:/http
   * refs pass through. Originals are stashed in userData so removing a
   * texture restores the GLB's own maps. Runs per material slot. */
  useEffect(() => {
    if (!modelUrl || slots.length === 0) return
    let cancelled = false
    const loader = new THREE.TextureLoader()
    const TEX_KINDS: TextureKind[] = [
      'map',
      'roughnessMap',
      'metalnessMap',
      'normalMap',
      'aoMap',
    ]

    const resolve = async (ref: string): Promise<string | null> => {
      if (ref.startsWith('tex:')) {
        const path = ref.slice(4)
        const hit = texCache.current.get(path)
        if (hit && Date.now() - hit.at < 50 * 60 * 1000) return hit.url
        try {
          const url = await textureSignedUrl(path)
          texCache.current.set(path, { url, at: Date.now() })
          return url
        } catch {
          return null
        }
      }
      return ref
    }

    void (async () => {
      for (const slot of slots) {
        const assign = slotTextures[slot.id]
        // ambientCG library sets are stored as `acg:<id>` on the color slot
        // and expand to a full map set (zip → object URLs, cached per session)
        let acgMaps: Partial<Record<TextureKind, string>> | null = null
        if (assign?.map?.startsWith('acg:')) {
          try {
            acgMaps = await resolveAcgMaps(assign.map.slice(4))
          } catch {
            acgMaps = {}
          }
          if (cancelled) return
        }
        const eff = acgMaps ?? assign
        const mats = registryRef.current.get(slot.id) ?? []
        for (const mat of mats) {
          const m = mat as unknown as MeshStandardMaterial & {
            userData: { origMaps?: Record<string, THREE.Texture | null> }
          }
          if (!m.userData.origMaps) {
            m.userData.origMaps = {
              map: m.map ?? null,
              roughnessMap: m.roughnessMap ?? null,
              metalnessMap: m.metalnessMap ?? null,
              normalMap: m.normalMap ?? null,
              aoMap: m.aoMap ?? null,
            }
          }
          for (const kind of TEX_KINDS) {
            const ref = eff?.[kind]
            const orig = m.userData.origMaps[kind] ?? null
            if (!ref) {
              // No override — restore whatever the GLB shipped with
              ;(m as unknown as Record<string, unknown>)[kind] = orig
              continue
            }
            const url = await resolve(ref)
            if (!url || cancelled) continue
            try {
              const tex = await loader.loadAsync(url)
              if (cancelled) {
                tex.dispose()
                continue
              }
              tex.colorSpace =
                kind === 'map' ? THREE.SRGBColorSpace : THREE.NoColorSpace
              if (kind === 'normalMap') m.normalScale?.set(1, 1)
              if (kind === 'aoMap') {
                // GLTFs usually ship only TEXCOORD_0 — pin AO to it
                try {
                  ;(tex as unknown as { channel: number }).channel = 0
                } catch {
                  /* older three — aoMap stays on default channel */
                }
              }
              ;(m as unknown as Record<string, unknown>)[kind] = tex
            } catch {
              /* unreadable texture — keep previous map */
            }
          }
          m.needsUpdate = true
        }
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slotTextures, slots, modelUrl, texTick])

  // Signed texture URLs expire — re-resolve every 50 min on long sessions
  useEffect(() => {
    const t = window.setInterval(() => setTexTick((n) => n + 1), 50 * 60 * 1000)
    return () => window.clearInterval(t)
  }, [])

  /* ---------- Free libraries (ambientCG textures / Poly Haven HDRI) ---------- */

  const searchFree = async () => {
    setAcgLoading(true)
    setAcgError('')
    try {
      setAcgResults(await searchAcg(acgQuery))
    } catch {
      setAcgError('LIBRARY UNAVAILABLE')
    } finally {
      setAcgLoading(false)
    }
  }

  const openFree = () => {
    setLibOpen('tex')
    if (acgResults.length === 0 && !acgLoading) void searchFree()
  }

  const applyAcg = (a: AcgAsset) => {
    const slotId = slots[component]?.id
    if (!slotId) return
    // `acg:<id>` on the color slot expands to the full map set at render
    setSlotTextures(slotId, { map: `acg:${a.id}` })
    setLibOpen(null)
    setCloudMsg(`LIBRARY · ${a.name.toUpperCase().slice(0, 30)}`)
  }

  const searchHdri = async () => {
    setHdriLoading(true)
    try {
      setHdriResults(await listHdri(hdriQuery))
    } catch {
      setHdriResults([])
    } finally {
      setHdriLoading(false)
    }
  }

  const openHdri = () => {
    setLibOpen('hdri')
    if (hdriResults.length === 0 && !hdriLoading) void searchHdri()
  }

  const pickHdri = (h: HdriAsset) => {
    setEnvHdri(h.id)
    setLibOpen(null)
    setCloudMsg(`ENV · ${h.name.toUpperCase().slice(0, 30)}`)
  }

  /* ---------------- Free model catalog (Khronos glTF samples, CC0) ---------------- */

  const openModels = () => {
    setLibOpen('models')
    if (modelCatalog === null && !modelLoading) void loadModelCatalog()
  }

  const loadModelCatalog = async () => {
    setModelLoading(true)
    setModelError('')
    try {
      setModelCatalog(await listFreeModels())
    } catch {
      setModelError('CATALOG UNAVAILABLE')
      setModelCatalog([])
    } finally {
      setModelLoading(false)
    }
  }

  const modelResults = useMemo(
    () => (modelCatalog ? searchFreeModels(modelCatalog, modelQuery) : []),
    [modelCatalog, modelQuery],
  )

  const pickFreeModel = (m: FreeModel, asExtra: boolean) => {
    if (asExtra) {
      addExtraModel(m.glb, m.name)
      setLibOpen(null)
      setCloudMsg(`MODEL ADDED · ${m.name.toUpperCase().slice(0, 28)}`)
      return
    }
    const current = useConfigStore.getState().modelUrl
    if (current?.startsWith('blob:')) URL.revokeObjectURL(current)
    setModelUrl(m.glb)
    setLibOpen(null)
    setCloudMsg(`MODEL · ${m.name.toUpperCase().slice(0, 28)}`)
  }

  const uploadSlotTexture = async (file: File) => {
    const slot = slots[component]
    if (!slot) return
    if (!user) {
      signInWithGoogle()
      return
    }
    try {
      const t = await uploadTexture(user.id, file)
      setSlotTexture(slot.id, texKind, `tex:${t.path}`)
      setCloudMsg('TEXTURE UPLOADED')
    } catch (e) {
      setCloudMsg(
        e instanceof Error ? e.message.toUpperCase().slice(0, 40) : 'UPLOAD FAILED',
      )
    }
  }

  // uuid → SceneNode lookup for viewport click-picking.
  const nodeByIdRef = useRef(new Map<string, SceneNode>())
  useEffect(() => {
    const m = new Map<string, SceneNode>()
    const walk = (list: SceneNode[]) =>
      list.forEach((n) => {
        m.set(n.id, n)
        walk(n.children)
      })
    walk(nodes)
    nodeByIdRef.current = m
  }, [nodes])

  // Undo/redo for hierarchy: re-apply stored transforms + visibility.
  useEffect(() => {
    if (!nodes.length || !nodeMap.size) return
    const hidden = new Set(hiddenNodeNames)
    const walk = (list: SceneNode[]) =>
      list.forEach((n) => {
        const obj = nodeMap.get(n.id)
        if (obj) obj.visible = !hidden.has(n.name)
        walk(n.children)
      })
    walk(nodes)
    for (const [name, t] of Object.entries(nodeTransforms)) {
      const n = findNodeByName(nodes, name)
      const obj = n ? nodeMap.get(n.id) : undefined
      if (obj) applyNodeTransform(obj, t)
    }
  }, [nodeTransforms, hiddenNodeNames, nodes, nodeMap])

  /* ---------- Scene hierarchy: select / hide / transform ---------- */

  const selectNode = (node: SceneNode) => {
    setSelectedNode(node)
    const obj = nodeMap.get(node.id)
    if (!obj) return
    // Focus the orbit target on the selected component
    const world = new THREE.Vector3()
    obj.getWorldPosition(world)
    setFocusTarget(world)
    gsap.fromTo(
      obj.scale,
      { x: obj.scale.x * 0.9, y: obj.scale.y * 0.9, z: obj.scale.z * 0.9 },
      { x: obj.scale.x, y: obj.scale.y, z: obj.scale.z, duration: 0.25, ease: 'power2.out' },
    )
    // Mesh nodes also select their material slot in the COMPONENTS list
    if (node.slotId) {
      const idx = slots.findIndex((s) => s.id === node.slotId)
      if (idx >= 0 && idx !== component) setComponent(idx)
    }
  }

  const toggleNodeVisible = (node: SceneNode) => {
    const obj = nodeMap.get(node.id)
    if (!obj) return
    const next = hiddenNodeNames.includes(node.name)
      ? hiddenNodeNames.filter((n) => n !== node.name)
      : [...hiddenNodeNames, node.name]
    setHiddenNodes(next)
    obj.visible = !next.includes(node.name)
  }

  /** Current transform for the selected node (store override or live). */
  const selectedTransform = (): NodeTransform | null => {
    if (!selectedNode) return null
    const obj = nodeMap.get(selectedNode.id)
    if (!obj) return null
    return useConfigStore.getState().nodeTransforms[selectedNode.name] ?? nodeTransformOf(obj)
  }

  const editTransform = (
    axis: 'position' | 'rotation' | 'scale',
    i: number,
    value: number,
  ) => {
    if (!selectedNode) return
    const obj = nodeMap.get(selectedNode.id)
    if (!obj) return
    const t = selectedTransform()
    if (!t) return
    const next: NodeTransform = {
      position: [...t.position],
      rotation: [...t.rotation],
      scale: [...t.scale],
    }
    next[axis][i] = value
    // Protect against invalid transforms: sane scale/rotation ranges
    next.scale = next.scale.map((v) => Math.min(10, Math.max(0.01, v))) as NodeTransform['scale']
    next.rotation = next.rotation.map((v) =>
      Math.min(360, Math.max(-360, v)),
    ) as NodeTransform['rotation']
    setNodeTransform(selectedNode.name, next)
    applyNodeTransform(obj, next)
  }

  const resetNodeTransform = () => {
    if (!selectedNode) return
    const obj = nodeMap.get(selectedNode.id)
    setNodeTransform(selectedNode.name, null)
    if (obj) {
      obj.position.set(0, 0, 0)
      obj.rotation.set(0, 0, 0)
      obj.scale.set(1, 1, 1)
    }
    setSelectedNode(null)
  }

  /** Viewport click → same selection path as the hierarchy list;
   *  clicking empty space deselects. Suppressed during modal transform. */
  const handleViewportPick = (node: SceneNode | null) => {
    if (modalRef.current || editMode) return
    if (node) selectNode(node)
    else setSelectedNode(null)
  }

  /* ---------------- Edit mode (Tab) — vertex/edge/face ---------------- */

  const [editMode, setEditMode] = useState(false)
  const [editSelMode, setEditSelMode] = useState<EditSelMode>('face')
  // Blender keeps a separate selection per element type.
  const [editSel, setEditSel] = useState<Record<EditSelMode, number[]>>({
    vertex: [],
    edge: [],
    face: [],
  })
  const [editGeo, setEditGeo] = useState<EditGeo | null>(null)
  const [editCounts, setEditCounts] = useState({ v: 0, e: 0, f: 0 })
  const editGeoRef = useRef(new Map<string, EditGeo>())

  const geoForMesh = (mesh: THREE.Mesh): EditGeo => {
    let g = editGeoRef.current.get(mesh.uuid)
    if (!g) {
      g = buildEditGeo(mesh)
      editGeoRef.current.set(mesh.uuid, g)
    }
    return g
  }

  const editMesh: THREE.Mesh | null = useMemo(() => {
    if (!editMode || !selectedNode) return null
    const o = nodeMap.get(selectedNode.id)
    return o && (o as THREE.Mesh).isMesh ? (o as THREE.Mesh) : null
  }, [editMode, selectedNode, nodeMap])

  // Leaving edit mode if the active mesh goes away (deselect/reload).
  useEffect(() => {
    if (editMode && !editMesh) {
      setEditMode(false)
      setEditSel({ vertex: [], edge: [], face: [] })
      setEditGeo(null)
    }
  }, [editMesh, editMode])

  /** Tab — enter/leave edit mode on the selected mesh node. */
  const toggleEditMode = () => {
    if (editMode) {
      setEditMode(false)
      setEditSel({ vertex: [], edge: [], face: [] })
      setEditGeo(null)
      setCloudMsg('EDIT MODE OFF')
      return
    }
    const o = selectedNode ? nodeMap.get(selectedNode.id) : null
    const mesh = o && (o as THREE.Mesh).isMesh ? (o as THREE.Mesh) : null
    if (!mesh) {
      setCloudMsg('SELECT A MESH NODE FIRST')
      return
    }
    const g = geoForMesh(mesh)
    setEditGeo(g)
    setEditSel({ vertex: [], edge: [], face: [] })
    setEditSelMode('face')
    setEditCounts({ v: g.posCount, e: ensureEdges(g).length, f: g.triCount })
    setEditMode(true)
    setCloudMsg('EDIT MODE — 1/2/3 ELEMENT · G/R/S MOVE · TAB DONE')
  }

  /** EditPicker result — toggle ids into the active element selection. */
  const handleEditPick = (ids: number[] | null, additive: boolean) => {
    if (!editGeo) return
    setEditSel((prev) => {
      const cur = [...prev[editSelMode]]
      if (!ids || ids.length === 0) {
        return additive ? prev : { ...prev, [editSelMode]: [] }
      }
      if (!additive) return { ...prev, [editSelMode]: ids }
      const set = new Set(cur)
      for (const i of ids) {
        if (set.has(i)) set.delete(i)
        else set.add(i)
      }
      return { ...prev, [editSelMode]: [...set] }
    })
  }

  /** Unique vertex indices covered by the active element selection. */
  const editVertIdx = useMemo(() => {
    if (!editGeo) return [] as number[]
    const ids = editSel[editSelMode]
    const set = new Set<number>()
    if (editSelMode === 'vertex') {
      ids.forEach((i) => set.add(i))
    } else if (editSelMode === 'face') {
      ids.forEach((f) => {
        const [a, b, c] = faceVerts(editGeo, f)
        set.add(a)
        set.add(b)
        set.add(c)
      })
    } else {
      const edges = ensureEdges(editGeo)
      ids.forEach((ei) => {
        const e = edges[ei]
        if (e) {
          set.add(e[0])
          set.add(e[1])
        }
      })
    }
    return [...set]
  }, [editGeo, editSel, editSelMode])

  /* ---------------- Blender-style modal transform (G/R/S) ---------------- */

  interface ModalDrag {
    mode: 'translate' | 'rotate' | 'scale'
    obj: THREE.Object3D
    nodeName: string
    // Edit-mode element transform state (mutates geometry positions).
    edit?: {
      mesh: THREE.Mesh
      geo: EditGeo
      vertIdx: number[]
      start: Float32Array // 3 floats per vert, mesh-local
      centroid: THREE.Vector3 // mesh-local
      planePoint: THREE.Vector3 // world-space plane anchor (selection centre)
    }
    // World-space anchors captured at grab time.
    startWorldPos: THREE.Vector3
    startWorldQuat: THREE.Quaternion
    startLocalPos: THREE.Vector3
    startLocalQuat: THREE.Quaternion
    startScale: THREE.Vector3
    planeN: THREE.Vector3 // camera-forward drag plane normal
    hit0: THREE.Vector3 | null // first ray∩plane hit (delta origin)
    accumAngle: number // radians, rotate mode
    accumDY: number // pixels, scale mode
    lastX: number
    lastY: number
    // Blender axis constraint: X/Y/Z during modal locks the transform axis;
    // pressing the same axis again flips its direction.
    axis: 'x' | 'y' | 'z' | null
    axisSign: 1 | -1
  }
  const modalRef = useRef<ModalDrag | null>(null)
  const modalCleanup = useRef<(() => void) | null>(null)

  const ndcFromEvent = (e: PointerEvent, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect()
    return new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    )
  }

  const endModal = (commit: boolean) => {
    const m = modalRef.current
    modalCleanup.current?.()
    modalCleanup.current = null
    modalRef.current = null
    setModalMode(null)
    setModalAxis(null)
    if (!m) return
    if (m.edit) {
      if (commit) {
        const g = m.edit.mesh.geometry
        g.computeVertexNormals()
        g.computeBoundingSphere()
        g.computeBoundingBox()
        setCloudMsg(
          `${m.mode.toUpperCase()} APPLIED — ${m.edit.vertIdx.length} VERTS`,
        )
      } else {
        const { geo, vertIdx, start } = m.edit
        const arr = geo.pos.array as Float32Array
        vertIdx.forEach((vi, k) => {
          arr[vi * 3] = start[k * 3]
          arr[vi * 3 + 1] = start[k * 3 + 1]
          arr[vi * 3 + 2] = start[k * 3 + 2]
        })
        geo.pos.needsUpdate = true
        setCloudMsg('TRANSFORM CANCELLED')
      }
      return
    }
    if (commit) {
      setNodeTransform(m.nodeName, nodeTransformOf(m.obj))
      setCloudMsg(`${m.mode.toUpperCase()} APPLIED — ${m.nodeName.toUpperCase()}`)
    } else {
      m.obj.position.copy(m.startLocalPos)
      m.obj.quaternion.copy(m.startLocalQuat)
      m.obj.scale.copy(m.startScale)
      setCloudMsg('TRANSFORM CANCELLED')
    }
  }

  /** G/R/S — enter modal transform on the selected node (or selected
   *  mesh elements while in edit mode). */
  const startModalTransform = (mode: 'translate' | 'rotate' | 'scale') => {
    if (!selectedNode) {
      setCloudMsg('SELECT A NODE FIRST')
      return
    }
    const cam = camApi.current?.camera
    const canvas = mockRef.current?.querySelector('canvas')
    if (!cam || !canvas) return

    // Edit mode: transform the selected vertices/edges/faces instead.
    if (editMode) {
      if (!editMesh || !editGeo || editVertIdx.length === 0) {
        setCloudMsg('SELECT ELEMENTS FIRST (1/2/3)')
        return
      }
      const arr = editGeo.pos.array as ArrayLike<number>
      const start = new Float32Array(editVertIdx.length * 3)
      const centroid = new THREE.Vector3()
      editVertIdx.forEach((vi, k) => {
        const x = arr[vi * 3]
        const y = arr[vi * 3 + 1]
        const z = arr[vi * 3 + 2]
        start[k * 3] = x
        start[k * 3 + 1] = y
        start[k * 3 + 2] = z
        centroid.x += x
        centroid.y += y
        centroid.z += z
      })
      centroid.divideScalar(editVertIdx.length)
      const planePoint = editMesh.localToWorld(centroid.clone())
      const wp = planePoint.clone()
      const wq = new THREE.Quaternion()
      editMesh.getWorldQuaternion(wq)
      const n = new THREE.Vector3()
      cam.getWorldDirection(n)
      modalRef.current = {
        mode,
        obj: editMesh,
        nodeName: selectedNode.name,
        edit: {
          mesh: editMesh,
          geo: editGeo,
          vertIdx: editVertIdx,
          start,
          centroid,
          planePoint,
        },
        startWorldPos: wp,
        startWorldQuat: wq,
        startLocalPos: editMesh.position.clone(),
        startLocalQuat: editMesh.quaternion.clone(),
        startScale: editMesh.scale.clone(),
        planeN: n,
        hit0: null,
        accumAngle: 0,
        accumDY: 0,
        lastX: 0,
        lastY: 0,
        axis: null,
        axisSign: 1,
      }
      setModalMode(mode)
      setModalAxis(null)
      setCloudMsg(
        `${mode.toUpperCase()} ELEMENTS — MOVE MOUSE · X/Y/Z AXIS · LMB OK · RMB/ESC CANCEL`,
      )
      attachModalListeners(canvas)
      return
    }

    const obj = nodeMap.get(selectedNode.id)
    if (!obj) return

    const wp = new THREE.Vector3()
    obj.getWorldPosition(wp)
    const wq = new THREE.Quaternion()
    obj.getWorldQuaternion(wq)
    const n = new THREE.Vector3()
    cam.getWorldDirection(n)

    modalRef.current = {
      mode,
      obj,
      nodeName: selectedNode.name,
      startWorldPos: wp,
      startWorldQuat: wq,
      startLocalPos: obj.position.clone(),
      startLocalQuat: obj.quaternion.clone(),
      startScale: obj.scale.clone(),
      planeN: n,
      hit0: null,
      accumAngle: 0,
      accumDY: 0,
      lastX: 0,
      lastY: 0,
      axis: null,
      axisSign: 1,
    }
    setModalMode(mode)
    setModalAxis(null)
    setCloudMsg(
      `${mode.toUpperCase()} — MOVE MOUSE · X/Y/Z AXIS · LMB CONFIRM · RMB/ESC CANCEL`,
    )
    attachModalListeners(canvas)
  }

  /** Pointer listeners shared by object- and element-level modal transforms. */
  const attachModalListeners = (canvas: HTMLCanvasElement) => {
    const ray = new THREE.Raycaster()
    const onMove = (e: PointerEvent) => {
      const m = modalRef.current
      const c = camApi.current?.camera
      if (!m || !c) return
      if (m.lastX === 0 && m.lastY === 0) {
        m.lastX = e.clientX
        m.lastY = e.clientY
      }
      if (m.mode === 'translate') {
        ray.setFromCamera(ndcFromEvent(e, canvas), c)
        const hit = new THREE.Vector3()
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
          m.planeN,
          m.edit ? m.edit.planePoint : m.startWorldPos,
        )
        if (!ray.ray.intersectPlane(plane, hit)) return
        if (!m.hit0) m.hit0 = hit.clone()
        if (m.edit) {
          // World-space drag delta → mesh-local via worldToLocal on both ends
          // (translation cancels, rotation+scale of the delta survive).
          const mesh = m.edit.mesh
          mesh.updateMatrixWorld()
          const a = mesh.worldToLocal(m.hit0.clone())
          const b = mesh.worldToLocal(hit.clone())
          let dx = b.x - a.x
          let dy = b.y - a.y
          let dz = b.z - a.z
          // Axis constraint: keep only the chosen mesh-local component.
          if (m.axis) {
            const d = [dx, dy, dz]
            const i = m.axis === 'x' ? 0 : m.axis === 'y' ? 1 : 2
            for (let j = 0; j < 3; j++) d[j] = j === i ? d[j] * m.axisSign : 0
            ;[dx, dy, dz] = d
          }
          const arr = m.edit.geo.pos.array as Float32Array
          const { vertIdx, start } = m.edit
          for (let k = 0; k < vertIdx.length; k++) {
            const vi = vertIdx[k] * 3
            const si = k * 3
            arr[vi] = start[si] + dx
            arr[vi + 1] = start[si + 1] + dy
            arr[vi + 2] = start[si + 2] + dz
          }
          m.edit.geo.pos.needsUpdate = true
        } else {
          // World-space drag delta, optionally projected onto the
          // constrained world axis (X/Y/Z, sign-flippable).
          const delta = hit.clone().sub(m.hit0)
          if (m.axis) {
            const dir = new THREE.Vector3(
              m.axis === 'x' ? m.axisSign : 0,
              m.axis === 'y' ? m.axisSign : 0,
              m.axis === 'z' ? m.axisSign : 0,
            )
            delta.copy(dir.multiplyScalar(delta.dot(dir)))
          }
          const target = m.startWorldPos.clone().add(delta)
          if (m.obj.parent) m.obj.parent.worldToLocal(target)
          m.obj.position.copy(target)
        }
      } else if (m.mode === 'rotate') {
        const dx = e.clientX - m.lastX
        m.lastX = e.clientX
        m.accumAngle += dx * 0.00873 // ~0.5° per px
        const axis = new THREE.Vector3()
        if (m.axis) {
          // Constrained: rotate about the world X/Y/Z axis.
          axis.set(
            m.axis === 'x' ? m.axisSign : 0,
            m.axis === 'y' ? m.axisSign : 0,
            m.axis === 'z' ? m.axisSign : 0,
          )
        } else {
          c.getWorldDirection(axis)
        }
        const qd = new THREE.Quaternion().setFromAxisAngle(axis, m.accumAngle)
        if (m.edit) {
          // Rotate selected verts about their centroid. The accumulated
          // view-axis delta is conjugated into mesh-local space:
          // qLocal = W⁻¹ · qDelta · W (W = mesh world rotation).
          const mesh = m.edit.mesh
          const wq = new THREE.Quaternion()
          mesh.getWorldQuaternion(wq)
          const qLocal = wq.clone().invert().multiply(qd).multiply(wq)
          const arr = m.edit.geo.pos.array as Float32Array
          const { vertIdx, start, centroid } = m.edit
          const v = new THREE.Vector3()
          for (let k = 0; k < vertIdx.length; k++) {
            const vi = vertIdx[k] * 3
            const si = k * 3
            v.set(
              start[si] - centroid.x,
              start[si + 1] - centroid.y,
              start[si + 2] - centroid.z,
            )
            v.applyQuaternion(qLocal)
            arr[vi] = centroid.x + v.x
            arr[vi + 1] = centroid.y + v.y
            arr[vi + 2] = centroid.z + v.z
          }
          m.edit.geo.pos.needsUpdate = true
        } else {
          const worldQ = qd.multiply(m.startWorldQuat)
          const parentQ = new THREE.Quaternion()
          if (m.obj.parent) m.obj.parent.getWorldQuaternion(parentQ)
          else parentQ.identity()
          m.obj.quaternion.copy(parentQ.invert().multiply(worldQ))
        }
      } else {
        const dy = e.clientY - m.lastY
        m.lastY = e.clientY
        m.accumDY += dy
        // Mouse up (negative dy) scales up — Blender convention.
        const f = Math.min(20, Math.max(0.05, 1 - m.accumDY * 0.004))
        if (m.axis) {
          // Constrained: scale only the chosen component.
          const s = m.startScale.clone()
          const comp: [number, number, number] = [s.x, s.y, s.z]
          const i = m.axis === 'x' ? 0 : m.axis === 'y' ? 1 : 2
          comp[i] *= f
          s.set(comp[0], comp[1], comp[2])
          if (m.edit) {
            const arr = m.edit.geo.pos.array as Float32Array
            const { vertIdx, start, centroid } = m.edit
            for (let k = 0; k < vertIdx.length; k++) {
              const vi = vertIdx[k] * 3
              const si = k * 3
              arr[vi] = centroid.x + (start[si] - centroid.x) * (i === 0 ? f : 1)
              arr[vi + 1] = centroid.y + (start[si + 1] - centroid.y) * (i === 1 ? f : 1)
              arr[vi + 2] = centroid.z + (start[si + 2] - centroid.z) * (i === 2 ? f : 1)
            }
            m.edit.geo.pos.needsUpdate = true
          } else {
            m.obj.scale.copy(s)
          }
        } else if (m.edit) {
          const arr = m.edit.geo.pos.array as Float32Array
          const { vertIdx, start, centroid } = m.edit
          for (let k = 0; k < vertIdx.length; k++) {
            const vi = vertIdx[k] * 3
            const si = k * 3
            arr[vi] = centroid.x + (start[si] - centroid.x) * f
            arr[vi + 1] = centroid.y + (start[si + 1] - centroid.y) * f
            arr[vi + 2] = centroid.z + (start[si + 2] - centroid.z) * f
          }
          m.edit.geo.pos.needsUpdate = true
        } else {
          m.obj.scale.copy(m.startScale.clone().multiplyScalar(f))
        }
      }
    }
    const onDown = (e: PointerEvent) => {
      if (e.button === 0) endModal(true)
      else if (e.button === 2) {
        e.preventDefault()
        endModal(false)
      }
    }
    const onCtx = (e: Event) => e.preventDefault()
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerdown', onDown, true)
    canvas.addEventListener('contextmenu', onCtx)
    modalCleanup.current = () => {
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerdown', onDown, true)
      canvas.removeEventListener('contextmenu', onCtx)
    }
  }

  /** Reset active slot color to the model's original material color. */
  const resetSlotColor = () => {
    if (modelUrl && slots.length > 0) {
      const slot = slots[component]
      const mats = slot ? registryRef.current.get(slot.id) : undefined
      const orig = mats?.[0] as { userData?: { origColor?: THREE.Color } } | undefined
      const c = orig?.userData?.origColor
      if (c) applyColor(`#${c.getHexString()}`)
      return
    }
    applyColor(initialColor)
  }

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

  /* ---------- Camera Studio / Batch Render / Turntable ---------- */

  const saveCurrentView = () => {
    const pose = camApi.current?.getPose()
    if (!pose || !viewName.trim()) return
    saveView(viewName, pose.position, pose.target)
    setViewName('')
  }

  const applySavedView = (v: SavedView) => {
    camApi.current?.applyPose(v.position, v.target)
    setViewsOpen(false)
  }

  const runBatchRender = () => {
    if (rendering) return
    const views: Pose[] = [
      ...CAMERAS.map((c) => ({
        name: c,
        position: CAM_POSITIONS[c],
        target: [0, 0.4, 0] as [number, number, number],
      })),
      ...savedViews.map((v) => ({
        name: `saved-${v.name}`,
        position: v.position,
        target: v.target,
      })),
    ]
    setRendering(true)
    setBatchJob({
      views,
      onDone: (results) => {
        setRendering(false)
        setBatchJob(null)
        void (async () => {
          const zip = new JSZip()
          for (const r of results) {
            zip.file(
              `${r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`,
              r.blob,
            )
          }
          const blob = await zip.generateAsync({ type: 'blob' })
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = 'vexora-renders.zip'
          a.click()
          URL.revokeObjectURL(url)
          setCloudMsg(`${results.length} RENDERS → ZIP`)
        })()
      },
    })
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

  // Asset library picker — signed URLs keep private models fetchable
  const openAssets = async () => {
    if (!user) {
      signInWithGoogle()
      return
    }
    setAssetsOpen(true)
    setAssetsLoading(true)
    try {
      setAssets(await listModels(user.id))
    } catch {
      setAssets([])
    } finally {
      setAssetsLoading(false)
    }
  }

  const pickAsset = async (a: AssetItem) => {
    try {
      const url = await modelSignedUrl(a.path)
      if (onLoadAsset) onLoadAsset(url, a.path)
      else setModelUrl(url)
      setAssetsOpen(false)
      setCloudMsg(`LOADED ${a.name.toUpperCase()}`)
    } catch {
      setCloudMsg('ASSET LOAD FAILED')
    }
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

  // Keyboard shortcuts — ignored while typing in inputs or in read-only mode
  useEffect(() => {
    if (readOnly) return
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      // Blender Tab toggles edit mode on the selected mesh.
      if (e.key === 'Tab') {
        e.preventDefault()
        hotkeysRef.current.edit?.()
        return
      }
      // Blender Esc cancels the active modal transform first, then clears
      // the edit-mode element selection.
      if (e.key === 'Escape') {
        if (modalRef.current) {
          e.preventDefault()
          hotkeysRef.current.cancel?.()
        } else if (editMode) {
          e.preventDefault()
          setEditSel((s) => ({ ...s, [editSelMode]: [] }))
        }
        return
      }
      // Blender axis constraint: X/Y/Z during a modal transform locks the
      // axis; pressing the same axis again flips its direction.
      if (modalRef.current) {
        const ak = e.key.toLowerCase()
        if (
          !e.ctrlKey && !e.metaKey && !e.altKey &&
          (ak === 'x' || ak === 'y' || ak === 'z')
        ) {
          e.preventDefault()
          const m = modalRef.current
          if (m.axis === ak) m.axisSign = m.axisSign === 1 ? -1 : 1
          else {
            m.axis = ak as 'x' | 'y' | 'z'
            m.axisSign = 1
          }
          const label = `${m.axis!.toUpperCase()}${m.axisSign < 0 ? '−' : '+'}`
          setModalAxis(label)
          setCloudMsg(
            `${m.mode.toUpperCase()} — ${label} — LMB OK · RMB/ESC CANCEL`,
          )
          return
        }
      }
      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase()
        if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo() }
        else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo() }
        else if (k === 's') {
          e.preventDefault()
          if (onSaveRequest) onSaveRequest()
          else exportConfig()
        }
        // Blender numpad views; Ctrl+digit variants keep working in edit
        // mode where plain digits select element types.
        else if (e.key === '1') { e.preventDefault(); setView('BACK') }
        else if (e.key === '3') { e.preventDefault(); setView('RIGHT') }
        else if (e.key === '7') { e.preventDefault(); setView('TOP') }
        else if (e.key === '0') { e.preventDefault(); setView('¾ VIEW') }
        else if (k === 'f12') { e.preventDefault(); hotkeysRef.current.render?.() }
        return
      }
      // Edit mode: 1/2/3 switch vertex/edge/face selection (Blender parity).
      if (editMode) {
        if (e.key === '1') { e.preventDefault(); setEditSelMode('vertex'); return }
        if (e.key === '2') { e.preventDefault(); setEditSelMode('edge'); return }
        if (e.key === '3') { e.preventDefault(); setEditSelMode('face'); return }
      }
      if (e.key === 'f' || e.key === 'F') setView('¾ VIEW')
      // Blender numpad '.' frames the selection/scene.
      if (e.key === '.') {
        e.preventDefault()
        hotkeysRef.current.frame?.()
        return
      }
      // Blender X/Del removes — closest safe equivalent is hide node.
      if (e.key === 'Delete' || e.key === 'x' || e.key === 'X') {
        e.preventDefault()
        hotkeysRef.current.del?.()
        return
      }
      if (e.altKey && (e.key === 'h' || e.key === 'H')) {
        e.preventDefault()
        hotkeysRef.current.unhide?.()
        return
      }
      const bk = BLENDER_KEYS[e.key.length === 1 ? e.key.toLowerCase() : '']
      if (bk) {
        e.preventDefault()
        hotkeysRef.current[bk]?.()
        return
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, reset, setView, onSaveRequest, readOnly, editMode, editSelMode])

  // Side panels slide in via IntersectionObserver (Lenis-safe)
  useEffect(() => {
    const el = mockRef.current
    if (!el) return
    const panels = el.querySelectorAll('.mock-panel')
    const play = () =>
      gsap.fromTo(
        panels,
        { opacity: 0, x: (i) => (i === 0 ? -24 : 24) },
        { opacity: 1, x: 0, duration: 0.9, stagger: 0.12, ease: 'power3.out', delay: 0.15 },
      )
    let played = false
    const check = () => {
      if (played) return
      if (el.getBoundingClientRect().top < window.innerHeight * 0.9) {
        played = true
        window.removeEventListener('scroll', check)
        play()
      }
    }
    gsap.set(panels, { opacity: 0 })
    check()
    window.addEventListener('scroll', check, { passive: true })
    return () => window.removeEventListener('scroll', check)
  }, [])

  /* ---------------- Workshop chrome: panels, palette, fullscreen ---------------- */

  const patchPanels = (patch: Partial<PanelState>) => {
    setPanels((prev) => {
      const next = { ...prev, ...patch }
      savePanelState(next)
      return next
    })
  }

  const togglePanel = (side: 'lc' | 'rc') => patchPanels({ [side]: !panels[side] })

  const startResize = (side: 'pl' | 'pr') => (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault()
    const startX = e.clientX
    const startW = side === 'pl' ? panels.pl : panels.pr
    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX
      const w = Math.min(420, Math.max(140, side === 'pl' ? startW + dx : startW - dx))
      patchPanels({ [side]: w })
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      document.body.style.cursor = ''
    }
    document.body.style.cursor = 'col-resize'
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const toggleFullscreen = () => {
    const el = mockRef.current?.querySelector('.mock-viewport')
    if (!el) return
    if (document.fullscreenElement) void document.exitFullscreen()
    else void el.requestFullscreen?.()
  }

  /* ---------------- Gizmo / timeline / asset browser ---------------- */

  const gizmoObject = selectedNode ? (nodeMap.get(selectedNode.id) ?? null) : null

  /** Commit the gizmo's live transform into the store (one undo step). */
  const commitGizmo = () => {
    if (!selectedNode || !gizmoObject) return
    setNodeTransform(selectedNode.name, nodeTransformOf(gizmoObject))
  }

  const toggleSpin = () => {
    const s = spinRef.current
    const g = spinGroupRef.current
    if (s.playing) {
      s.playing = false
    } else {
      // Continue from the current angle — offset absorbs t*speed
      s.offset = g ? g.rotation.y - s.t * SPIN_SPEED : 0
      s.playing = true
    }
    setSpinUi({ playing: s.playing, t: s.t, duration: s.duration })
  }

  const scrubSpin = (v: number) => {
    const s = spinRef.current
    s.t = v
    const g = spinGroupRef.current
    if (g) g.rotation.y = s.offset + v * SPIN_SPEED
    setSpinUi({ playing: s.playing, t: v, duration: s.duration })
  }

  const setSpinDuration = (d: number) => {
    spinRef.current.duration = d
    if (spinRef.current.t > d) scrubSpin(d)
    else setSpinUi((u) => ({ ...u, duration: d }))
  }

  // Mirror spin state into React at ~5Hz for the timeline UI
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = spinRef.current
      setSpinUi((u) =>
        u.playing === s.playing && Math.abs(u.t - s.t) < 0.05 && u.duration === s.duration
          ? u
          : { playing: s.playing, t: +s.t.toFixed(1), duration: s.duration },
      )
    }, 200)
    return () => window.clearInterval(id)
  }, [])

  // Asset browser — recent uploads for quick scene assembly
  useEffect(() => {
    if (readOnly || !user) return
    let cancelled = false
    void listModels(user.id)
      .then((list) => {
        if (!cancelled) setAssetBrowser(list)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [readOnly, user])

  const browserAssets = useMemo(() => {
    const q = assetQuery.trim().toLowerCase()
    const list = q ? assetBrowser.filter((a) => a.name.toLowerCase().includes(q)) : assetBrowser
    return list.slice(0, 6)
  }, [assetBrowser, assetQuery])

  /* ---------------- Render image / render animation ---------------- */

  const renderApi = useRef<RenderApi | null>(null)
  const [renderingHi, setRenderingHi] = useState(false)
  const [renderProgress, setRenderProgress] = useState<{
    done: number
    total: number
  } | null>(null)

  const downloadBlob = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    URL.revokeObjectURL(url)
  }

  // All renders serialize through this lock so two jobs never fight over
  // the WebGL framebuffer state at once.
  const renderLock = useRef<Promise<unknown>>(Promise.resolve())

  /** Output dims for a long-edge preset, aspect follows the viewport. */
  const outDims = (longEdge: number): readonly [number, number] => {
    const canvas = mockRef.current?.querySelector('canvas')
    const aspect = (canvas?.clientWidth || 800) / (canvas?.clientHeight || 600)
    let w = longEdge
    let h = Math.round(longEdge / aspect)
    if (h > longEdge) {
      h = longEdge
      w = Math.round(longEdge * aspect)
    }
    return [w - (w % 2), h - (h % 2)]
  }

  const renderOnce = (
    longEdge: number,
    format: RenderFormat,
    onProgress?: (done: number, total: number) => void,
  ): Promise<{
    blob: Blob
    name: string
    w: number
    h: number
    tiled: boolean
  } | null> => {
    const run = renderLock.current.then(async () => {
      const api = renderApi.current
      if (!api) return null
      const canvas = mockRef.current?.querySelector('canvas')
      const [outW, outH] = outDims(longEdge)
      // Above ~6 MP, render in tiles so the GPU never holds one huge buffer.
      const tiled = outW * outH > 6_000_000
      const ext = format === 'jpeg' ? 'jpg' : 'png'
      const blob = tiled
        ? await api.renderTiled({
            width: outW,
            height: outH,
            format,
            onProgress,
          })
        : await api.render(outW / (canvas?.width || outW), format)
      if (!blob) return null
      return {
        blob,
        name: `vexora-${longEdge >= 3840 ? '4k+' : longEdge >= 2560 ? '2k' : '1k'}-${outW}x${outH}.${ext}`,
        w: outW,
        h: outH,
        tiled,
      }
    })
    renderLock.current = run.catch(() => undefined)
    return run
  }

  /** RENDER IMAGE options — PNG 2K/4K/8K, JPG 1K/2K/4K/8K. */
  const IMAGE_RENDERS = [
    { label: 'PNG 2K', fmt: 'png' as const, long: 2560 },
    { label: 'PNG 4K', fmt: 'png' as const, long: 3840 },
    { label: 'PNG 8K', fmt: 'png' as const, long: 7680 },
    { label: 'JPG 1K', fmt: 'jpeg' as const, long: 1920 },
    { label: 'JPG 2K', fmt: 'jpeg' as const, long: 2560 },
    { label: 'JPG 4K', fmt: 'jpeg' as const, long: 3840 },
    { label: 'JPG 8K', fmt: 'jpeg' as const, long: 7680 },
  ]

  /** RENDER ANIMATION options — MP4 at 2K/4K/8K buffer resolution. */
  const ANIM_RENDERS = [
    { label: 'MP4 2K', long: 2560 },
    { label: 'MP4 4K', long: 3840 },
    { label: 'MP4 8K', long: 7680 },
  ]

  const renderImage = async (fmt: RenderFormat, longEdge: number) => {
    if (renderingHi) return
    setRenderingHi(true)
    setRenderProgress(null)
    try {
      const r = await renderOnce(longEdge, fmt, (done, total) =>
        setRenderProgress({ done, total }),
      )
      if (!r) {
        setCloudMsg('RENDER FAILED')
        return
      }
      downloadBlob(r.blob, r.name)
      setCloudMsg(
        `RENDER EXPORTED ${r.w}×${r.h} ${fmt === 'jpeg' ? 'JPG' : 'PNG'}${r.tiled ? ' · TILED' : ''}`,
      )
    } finally {
      setRenderingHi(false)
      setRenderProgress(null)
    }
  }

  /** RENDER ANIMATION — records the keyframe take (or a 6s turntable when
   *  no keys exist) at the chosen buffer resolution. */
  const renderAnimation = (longEdge: number) => {
    const canvas = mockRef.current?.querySelector('canvas')
    if (!canvas || typeof MediaRecorder === 'undefined') {
      setCloudMsg('RECORDER UNAVAILABLE')
      return
    }
    if (recording || renderingHi) return
    const hasKeys = Object.values(keyframes).some((k) => k.length > 0)
    const [w, h] = outDims(longEdge)
    renderApi.current?.setSize(w, h)
    try {
      if (hasKeys && !animRef.current.playing) toggleAnim()
      startRecording({
        seconds: hasKeys ? Math.ceil(animRef.current.duration) : 6,
        autoRotate: !hasKeys,
        tag: `${longEdge >= 3840 ? '4k' : longEdge >= 2560 ? '2k' : '1k'}-${w}x${h}`,
        afterStop: () => renderApi.current?.restoreSize(),
      })
    } catch {
      renderApi.current?.restoreSize()
      setCloudMsg('RECORD FAILED')
    }
  }

  // Recording is parameterized: turntable (auto-orbit, fixed 6s) or a
  // custom take (e.g. keyframe animation) of arbitrary length.
  const recOpts = useRef<{ seconds: number; autoRotate: boolean; restoreAuto: boolean } | null>(null)

  const startRecording = (opts: {
    seconds: number
    autoRotate?: boolean
    tag?: string
    afterStop?: () => void
  }) => {
    const canvas = mockRef.current?.querySelector('canvas')
    if (!canvas || typeof MediaRecorder === 'undefined') {
      setCloudMsg('RECORDER UNAVAILABLE')
      return
    }
    const restoreAuto = autoRotate
    if (opts.autoRotate) setAutoRotate(true)
    // Editor-only helpers (grid, gizmo, edit overlays) never appear in video.
    renderApi.current?.setHelpersVisible(false)
    const stream = canvas.captureStream(30)
    const mime = [
      'video/mp4;codecs=avc1.640028',
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ].find((m) => MediaRecorder.isTypeSupported(m))
    const isMp4 = !!mime && mime.startsWith('video/mp4')
    const rec = new MediaRecorder(
      stream,
      mime ? { mimeType: mime, videoBitsPerSecond: 12_000_000 } : undefined,
    )
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: isMp4 ? 'video/mp4' : 'video/webm' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `vexora-${opts.tag ? `${opts.tag}-` : ''}${Date.now()}.${isMp4 ? 'mp4' : 'webm'}`
      a.click()
      URL.revokeObjectURL(url)
      stream.getTracks().forEach((t) => t.stop())
      setRecording(false)
      if (restoreAuto) setAutoRotate(false)
      renderApi.current?.setHelpersVisible(true)
      opts.afterStop?.()
      setCloudMsg(isMp4 ? 'MP4 EXPORTED' : 'VIDEO EXPORTED (WEBM)')
    }
    rec.start()
    recRef.current = rec
    recOpts.current = { seconds: opts.seconds, autoRotate: !!opts.autoRotate, restoreAuto }
    setRecording(true)
    setCloudMsg(`RECORDING ${opts.seconds}S…`)
    window.setTimeout(() => {
      if (rec.state !== 'inactive') rec.stop()
    }, opts.seconds * 1000)
  }

  const toggleTurntable = () => {
    if (recording) {
      recRef.current?.stop()
      return
    }
    startRecording({ seconds: 6, autoRotate: true })
  }

  /** Record the keyframe animation playing for its full duration. */
  const recordAnimation = () => {
    if (recording) {
      recRef.current?.stop()
      return
    }
    if (!animRef.current.playing) toggleAnim()
    startRecording({ seconds: Math.ceil(animRef.current.duration), autoRotate: false })
  }

  /* ---------------- Keyframe animation ---------------- */

  const keyframes = useConfigStore((s) => s.keyframes)
  const setKeyframes = useConfigStore((s) => s.setKeyframes)
  const keysRef = useRef<Record<string, KeyframeSample[]>>({})
  const nodeMapRef = useRef<NodeRegistry>(new Map())
  const animRef = useRef<AnimState>({ t: 0, duration: 10, playing: false })
  const [animUi, setAnimUi] = useState({ t: 0, duration: 10, playing: false, keys: 0 })
  const [animMode, setAnimMode] = useState<'spin' | 'keys'>('spin')

  useEffect(() => {
    keysRef.current = keyframes
  }, [keyframes])
  useEffect(() => {
    nodeMapRef.current = nodeMap
  }, [nodeMap])

  // Mirror anim state into React for the timeline UI (~5Hz)
  useEffect(() => {
    const id = window.setInterval(() => {
      const a = animRef.current
      const keys = keysRef.current
      const count = Object.values(keys).reduce((n, k) => n + k.length, 0)
      setAnimUi((u) =>
        u.playing === a.playing &&
        Math.abs(u.t - a.t) < 0.05 &&
        u.duration === a.duration &&
        u.keys === count
          ? u
          : { playing: a.playing, t: +a.t.toFixed(1), duration: a.duration, keys: count },
      )
    }, 200)
    return () => window.clearInterval(id)
  }, [])

  const setAnimDuration = (d: number) => {
    const a = animRef.current
    a.duration = Math.min(60, Math.max(1, d))
    if (a.t > a.duration) a.t = a.duration
  }

  const toggleAnim = () => {
    animRef.current.playing = !animRef.current.playing
  }

  const scrubAnim = (v: number) => {
    animRef.current.t = v
  }

  /** Capture the selected node's live transform as a key at the playhead. */
  const setKey = () => {
    if (!selectedNode) {
      setCloudMsg('SELECT A NODE FIRST')
      return
    }
    const obj = nodeMap.get(selectedNode.id)
    if (!obj) return
    const t = +animRef.current.t.toFixed(2)
    const list = [...(keyframes[selectedNode.id] ?? [])]
    const i = list.findIndex((k) => Math.abs(k.t - t) < 0.05)
    const sample: KeyframeSample = { t, tr: nodeTransformOf(obj) }
    if (i >= 0) list[i] = sample
    else {
      list.push(sample)
      list.sort((a, b) => a.t - b.t)
    }
    setKeyframes({ ...keyframes, [selectedNode.id]: list })
    setCloudMsg(`KEY @ ${t.toFixed(1)}S — ${selectedNode.name.toUpperCase()}`)
  }

  const clearKeys = () => {
    setKeyframes({})
    animRef.current.t = 0
    animRef.current.playing = false
  }

  /** Command palette (Ctrl+K) — every workshop action in one place. */
  const paletteActions = useMemo(() => {
    type Action = { id: string; label: string; hint?: string; run: () => void; keywords?: string }
    const list: Action[] = [
      { id: 'import', label: 'Import GLB model', hint: 'FILE', keywords: 'load glb gltf model', run: () => modelFileRef.current?.click() },
      { id: 'add-model', label: 'Add model to scene', hint: 'FILE', keywords: 'multi model scene', run: () => extraFileRef.current?.click() },
      { id: 'assets', label: 'Browse my assets', keywords: 'library upload', run: () => void openAssets() },
      { id: 'sample', label: 'Load sample model', run: loadSample },
      ...CAMERAS.map((c) => ({
        id: `cam-${c}`,
        label: `Camera · ${c}`,
        keywords: 'view angle preset',
        run: () => setView(c),
      })),
      { id: 'frame', label: 'Frame model in view', keywords: 'center zoom fit camera', run: () => camApi.current?.frameAll() },
      { id: 'undo', label: 'Undo', hint: 'CTRL+Z', run: undo },
      { id: 'redo', label: 'Redo', hint: 'CTRL+Y', run: redo },
      { id: 'reset', label: 'Reset scene', run: reset },
      { id: 'export-png', label: 'Export PNG render', keywords: 'screenshot image', run: exportPng },
      { id: 'export-json', label: 'Export JSON config', keywords: 'save configuration', run: exportConfig },
      { id: 'import-json', label: 'Import JSON config', keywords: 'load configuration', run: () => fileRef.current?.click() },
      { id: 'views', label: 'Saved camera views', keywords: 'camera bookmark', run: () => setViewsOpen(true) },
      { id: 'batch', label: rendering ? 'Batch render (running…)' : 'Batch render all views', keywords: 'png zip renders', run: runBatchRender },
      { id: 'turntable', label: recording ? 'Stop turntable export' : 'Turntable video export', keywords: 'webm animation record', run: toggleTurntable },
      { id: 'textures', label: 'Browse free textures', hint: 'CC0', keywords: 'ambientcg pbr maps library', run: openFree },
      { id: 'hdri', label: 'Browse HDRI environments', hint: 'CC0', keywords: 'polyhaven lighting sky', run: openHdri },
      { id: 'models', label: 'Browse free models', hint: 'CC0', keywords: 'gltf glb library samples', run: openModels },
      { id: 'quality-low', label: 'Quality · LOW', run: () => setQuality('LOW') },
      { id: 'quality-balanced', label: 'Quality · BALANCED', run: () => setQuality('BALANCED') },
      { id: 'quality-high', label: 'Quality · HIGH', run: () => setQuality('HIGH') },
      { id: 'panel-left', label: panels.lc ? 'Show left panel' : 'Hide left panel', keywords: 'sidebar collapse', run: () => togglePanel('lc') },
      { id: 'panel-right', label: panels.rc ? 'Show right panel' : 'Hide right panel', keywords: 'sidebar collapse', run: () => togglePanel('rc') },
      { id: 'fullscreen', label: 'Fullscreen viewport', keywords: 'focus distraction free', run: toggleFullscreen },
      { id: 'save', label: 'Save project', hint: 'CTRL+S', run: () => onSaveRequest?.() },
      { id: 'cloud-save', label: 'Cloud save config', run: saveCloud },
      { id: 'cloud-load', label: 'Cloud load config', run: loadCloud },
    ]
    return list.filter((a) => !readOnly || ['cam-import', 'import', 'export-png', 'export-json', 'views', 'fullscreen', 'panel-left', 'panel-right', 'quality-low', 'quality-balanced', 'quality-high'].includes(a.id) || a.id.startsWith('cam-'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rendering, recording, panels, readOnly, view])

  const paletteFiltered = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase()
    if (!q) return paletteActions
    return paletteActions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        (a.keywords ?? '').includes(q) ||
        (a.hint ?? '').toLowerCase().includes(q),
    )
  }, [paletteActions, paletteQuery])

  useEffect(() => setPaletteIndex(0), [paletteQuery, paletteOpen])

  const runPaletteAction = (a: (typeof paletteActions)[number]) => {
    setPaletteOpen(false)
    setPaletteQuery('')
    a.run()
  }

  // Ctrl+K opens the command palette (editor only, not read-only shares)
  useEffect(() => {
    if (readOnly) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
        setPaletteQuery('')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [readOnly])

  const labels = modelUrl && slots.length > 0 ? slots.map((s) => s.label) : FALLBACK_COMPONENTS
  const activeSwatch = SWATCHES.indexOf(color)
  const activeLabel = labels[Math.min(component, labels.length - 1)]
  const selT = selectedTransform()
  // Hierarchy rows key visibility by node id; the store tracks names.
  const hiddenIds = useMemo(() => {
    const ids = new Set<string>()
    const walk = (list: SceneNode[]) =>
      list.forEach((n) => {
        if (hiddenNodeNames.includes(n.name)) ids.add(n.id)
        walk(n.children)
      })
    walk(nodes)
    return ids
  }, [nodes, hiddenNodeNames])

  // Blender-style hotkey actions — synced every render so the single
  // window keydown listener always invokes the latest closures.
  const hotkeysRef = useRef<Record<string, () => void>>({})
  useEffect(() => {
    hotkeysRef.current = {
      move: () =>
        selectedNode
          ? startModalTransform('translate')
          : setGizmoMode('translate'),
      rotate: () =>
        selectedNode
          ? startModalTransform('rotate')
          : setGizmoMode('rotate'),
      scale: () =>
        selectedNode
          ? startModalTransform('scale')
          : setGizmoMode('scale'),
      cancel: () => endModal(false),
      edit: () => toggleEditMode(),
      front: () => setView('FRONT'),
      back: () => setView('BACK'),
      right: () => setView('RIGHT'),
      top: () => setView('TOP'),
      persp: () => setView('¾ VIEW'),
      frame: () => void camApi.current?.frameAll(),
      hide: () => {
        if (selectedNode) toggleNodeVisible(selectedNode)
      },
      unhide: () => setHiddenNodes([]),
      del: () => {
        if (selectedNode) toggleNodeVisible(selectedNode)
      },
      render: () => void renderImage('png', 3840),
    }
  })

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
        <div className={`mock ${readOnly ? 'readonly' : ''}`} ref={mockRef}>
          <div className="mock-bar">
            <span className="mono">VEXORA / {modelUrl ? 'CUSTOM MODEL' : 'RUNNER-001'}</span>
            <span className="mono mock-bar-right">
              <button
                className="cam-btn mono mobile-panels-btn"
                onClick={() => setMobilePanels((v) => !v)}
              >
                {mobilePanels ? 'HIDE PANELS' : 'PANELS'}
              </button>
              SAVED · JSON
            </span>
          </div>
          <div
            className={`mock-body ${mobilePanels ? 'panels-open' : ''}`}
            style={
              {
                '--pl': `${panels.pl}px`,
                '--pr': `${panels.pr}px`,
              } as CSSProperties
            }
          >
            <aside className={`mock-panel mock-left ${panels.lc ? 'collapsed' : ''}`}>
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
              {nodes.length > 0 && (
                <>
                  <p className="panel-label mono">HIERARCHY</p>
                  <Hierarchy
                    nodes={nodes}
                    hidden={hiddenIds}
                    selectedId={selectedNode?.id ?? null}
                    onSelect={selectNode}
                    onToggleVisible={toggleNodeVisible}
                  />
                </>
              )}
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
              {!readOnly && (modelUrl || extraModels.length > 0) && (
                <>
                  <p className="panel-label mono">SCENE MODELS</p>
                  {modelUrl && (
                    <div className="preset-row">
                      <span className="panel-item mono scene-model">PRIMARY</span>
                    </div>
                  )}
                  {extraModels.map((m) => (
                    <div key={m.id} className="preset-row">
                      <span className="panel-item mono scene-model" title={m.name}>
                        {m.name.toUpperCase()}
                      </span>
                      <button
                        className="preset-del mono"
                        aria-label={`Remove ${m.name}`}
                        onClick={() => removeExtra(m.id)}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </>
              )}
              {!readOnly && user && (
                <>
                  <p className="panel-label mono">ASSETS</p>
                  <input
                    className="preset-input mono asset-filter"
                    placeholder="SEARCH MODELS"
                    value={assetQuery}
                    onChange={(e) => setAssetQuery(e.target.value)}
                  />
                  <div className="asset-browser">
                    {browserAssets.map((a) => (
                      <div key={a.path} className="asset-browser-row">
                        <span className="asset-browser-name mono" title={a.name}>
                          {a.name.replace(/\.gltf?$/i, '').toUpperCase()}
                        </span>
                        <span className="asset-browser-size mono">
                          {(a.size / 1024 / 1024).toFixed(1)}M
                        </span>
                        <button
                          className="cam-btn mono tex-up"
                          title="Load as primary model"
                          onClick={() => void pickAsset(a)}
                        >
                          USE
                        </button>
                        <button
                          className="cam-btn mono tex-up"
                          title="Add to scene"
                          onClick={() => {
                            addExtraModel(`asset:${a.path}`, a.name.replace(/\.gltf?$/i, ''))
                            setCloudMsg('MODEL ADDED TO SCENE')
                          }}
                        >
                          +
                        </button>
                      </div>
                    ))}
                    {browserAssets.length === 0 && (
                      <p className="mono preset-empty">
                        {assetBrowser.length === 0 ? 'NO UPLOADED MODELS' : 'NO MATCHES'}
                      </p>
                    )}
                  </div>
                  <button className="panel-item mono" onClick={openModels}>
                    FREE MODELS…
                  </button>
                  <button className="panel-item mono" onClick={() => void openAssets()}>
                    BROWSE ALL ASSETS…
                  </button>
                </>
              )}
            </aside>
            {!panels.lc && !readOnly && (
              <div
                className="panel-resizer rl"
                onMouseDown={startResize('pl')}
                title="Drag to resize panel"
              />
            )}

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
              {webglOk ? (
                <ErrorBoundary>
                  <Canvas
                    camera={{ position: [5.5, 4, 6.5], fov: 40 }}
                    // preserveDrawingBuffer lets the editor capture thumbnails
                    gl={{ preserveDrawingBuffer: true }}
                    dpr={QUALITY_DPR[quality]}
                  >
                    <color attach="background" args={[ENV_BG[envPreset as EnvPreset] ?? ENV_BG.CARBON]} />
                    {envPreset === 'MIDNIGHT' && (
                      <fog attach="fog" args={['#0c0e0c', 14, 26]} />
                    )}
                    <LightRig preset={lighting} tune={lightTune} extra={extraLights} />
                    <StudioEnvironment
                      intensity={lightTune.envIntensity}
                      hdriId={envHdri}
                      bgColor={ENV_BG[envPreset as EnvPreset] ?? ENV_BG.CARBON}
                    />
                    <FocusControls target={focusTarget} />
                    <group ref={spinGroupRef}>
                    <Suspense fallback={null}>
                      {modelUrl ? (
                        <ModelErrorBoundary key={modelUrl} onError={() => setCloudMsg('MODEL FAILED TO LOAD — RE-IMPORT OR PICK FROM ASSETS')}>
                          <ModelLoader
                            url={modelUrl}
                            onReady={onModelReady('primary')}
                            groupRef={groupRef}
                            xOffset={modelOffset(0)}
                          />
                        </ModelErrorBoundary>
                      ) : extraList.length === 0 ? (
                        <Scene
                          groupRef={groupRef}
                          bodyMatRef={bodyMat}
                          bodyColor={initialColor}
                        />
                      ) : null}
                      {extraList.map((m, i) => (
                        <ModelErrorBoundary
                          key={`${m.id}:${m.url}`}
                          onError={() => setCloudMsg(`MODEL "${m.name}" FAILED TO LOAD`)}
                        >
                          <ModelLoader
                            url={m.url}
                            onReady={onModelReady(m.id)}
                            xOffset={modelOffset(i + 1)}
                            namePrefix={m.name}
                          />
                        </ModelErrorBoundary>
                      ))}
                    </Suspense>
                    </group>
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
                    {!readOnly && <EditorGrid />}
                    <CameraRig view={view} />
                    <CameraBridge api={camApi} />
                    <BatchRenderer job={batchJob} />
                    <FpsProbe target={fpsRef} />
                    <SpinDriver group={spinGroupRef} spin={spinRef} />
                    <AnimDriver nodeMapRef={nodeMapRef} keysRef={keysRef} anim={animRef} />
                    <RenderBridge api={renderApi} />
                    <ViewportPicker
                      nodeById={nodeByIdRef}
                      onPick={handleViewportPick}
                    />
                    {!readOnly && editMode && editMesh && editGeo && (
                      <>
                        <EditPicker
                          active={!modalMode}
                          mesh={editMesh}
                          geo={editGeo}
                          mode={editSelMode}
                          modalActive={!!modalMode}
                          onElement={handleEditPick}
                        />
                        <EditOverlay
                          geo={editGeo}
                          mode={editSelMode}
                          ids={editSel[editSelMode]}
                        />
                      </>
                    )}
                    {!readOnly && (
                      <>
                        <SceneGizmo
                          object={modalMode || editMode ? null : gizmoObject}
                          mode={gizmoMode}
                          onDragEnd={commitGizmo}
                        />
                        <SelectionHighlight
                          object={editMode ? null : gizmoObject}
                        />
                      </>
                    )}
                    <OrbitControls
                      makeDefault
                      enabled={!modalMode}
                      enablePan
                      enableDamping
                      dampingFactor={0.08}
                      zoomToCursor
                      rotateSpeed={0.85}
                      panSpeed={0.9}
                      minDistance={1.5}
                      maxDistance={24}
                      screenSpacePanning={false}
                      autoRotate={autoRotate}
                      autoRotateSpeed={0.8}
                    />
                  </Canvas>
                </ErrorBoundary>
              ) : (
                <div className="webgl-fallback">
                  <span className="mono">WEBGL UNAVAILABLE</span>
                  <p>
                    This device or browser can't run the 3D viewport. Try a
                    recent Chrome, Edge, or Firefox with hardware acceleration
                    enabled.
                  </p>
                </div>
              )}
              <LoadProgress />
              <span className="viewport-tag tag-tl mono">
                {modelUrl ? 'MODEL / GLB' : 'PRODUCT / RUNNER-001'}
              </span>
              <span className="viewport-tag tag-tr mono">{activeLabel}</span>
              <span className="viewport-tag tag-br mono">{view}</span>
              {dragging && <div className="drop-overlay mono">DROP GLB MODEL</div>}
              {!readOnly && (
                <>
                  <button
                    className="edge-tab edge-l mono"
                    onClick={() => togglePanel('lc')}
                    title={panels.lc ? 'Show left panel' : 'Hide left panel'}
                  >
                    {panels.lc ? '›' : '‹'}
                  </button>
                  <button
                    className="edge-tab edge-r mono"
                    onClick={() => togglePanel('rc')}
                    title={panels.rc ? 'Show right panel' : 'Hide right panel'}
                  >
                    {panels.rc ? '‹' : '›'}
                  </button>
                  <button
                    className="viewport-full mono"
                    onClick={toggleFullscreen}
                    title="Fullscreen viewport"
                  >
                    ⛶
                  </button>
                  <span className="viewport-hints mono">
                    {modalMode
                      ? `${modalMode.toUpperCase()}${modalAxis ? ` · ${modalAxis}` : ''} — MOVE MOUSE · LMB OK · RMB/ESC CANCEL`
                      : editMode
                        ? 'EDIT MODE · 1/2/3 ELEMENT · SHIFT+CLICK MULTI · G/R/S MOVE · TAB DONE'
                        : 'G/R/S TRANSFORM · TAB EDIT · 1/3/7/0 VIEWS · L-DRAG ORBIT'}
                  </span>
                  <span className="viewport-tag tag-perf mono" ref={fpsRef}>
                    — FPS
                  </span>
                </>
              )}
            </div>
            {!panels.rc && !readOnly && (
              <div
                className="panel-resizer rr"
                onMouseDown={startResize('pr')}
                title="Drag to resize panel"
              />
            )}

            <aside className={`mock-panel mock-right ${panels.rc ? 'collapsed' : ''}`}>
              <p className="panel-label mono">
                {selectedNode ? `OBJECT / ${selectedNode.name.toUpperCase()}` : 'MATERIAL / SCENE'}
              </p>
              {editMode && editGeo && (
                <details className="mat-sec" open>
                  <summary className="panel-label mono mat-sum">
                    EDIT MODE · {editMesh ? editMesh.name.toUpperCase() : ''}
                  </summary>
                  <div className="gizmo-modes mono">
                    {(
                      [
                        ['vertex', 'VERTS'],
                        ['edge', 'EDGES'],
                        ['face', 'FACES'],
                      ] as [EditSelMode, string][]
                    ).map(([m, label]) => (
                      <button
                        key={m}
                        className={`cam-btn mono ${editSelMode === m ? 'active' : ''}`}
                        onClick={() => setEditSelMode(m)}
                        title={`${label} select — key ${m === 'vertex' ? 1 : m === 'edge' ? 2 : 3}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="mono preset-empty edit-stats">
                    {editCounts.v.toLocaleString()} V · {editCounts.e.toLocaleString()} E ·{' '}
                    {editCounts.f.toLocaleString()} F — {editSel[editSelMode].length} SELECTED
                  </p>
                  <button className="panel-item mono" onClick={toggleEditMode}>
                    DONE EDIT [TAB]
                  </button>
                </details>
              )}
              {selectedNode && selT && !editMode && (
                <>
                  <div className="gizmo-modes mono">
                    {(['translate', 'rotate', 'scale'] as const).map((m) => (
                      <button
                        key={m}
                        className={`cam-btn mono ${gizmoMode === m ? 'active' : ''}`}
                        onClick={() => setGizmoMode(m)}
                        title={`Gizmo: ${m}`}
                      >
                        {m === 'translate' ? 'MOVE' : m === 'rotate' ? 'ROTATE' : 'SCALE'}
                      </button>
                    ))}
                  </div>
                  <div className="transform-grid">
                    {(['position', 'rotation', 'scale'] as const).map((axis) => (
                      <div key={axis} className="transform-axis mono">
                        <span>{axis === 'position' ? 'POS' : axis === 'rotation' ? 'ROT°' : 'SCL'}</span>
                        {selT[axis].map((v, i) => (
                          <input
                            key={i}
                            type="number"
                            step={axis === 'rotation' ? 1 : 0.05}
                            value={v}
                            onChange={(e) =>
                              editTransform(axis, i, +e.target.value || 0)
                            }
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                  <button className="panel-item mono" onClick={resetNodeTransform}>
                    RESET TRANSFORM
                  </button>
                </>
              )}
              {!selectedNode && nodes.length > 0 && (
                <p className="mono preset-empty">SELECT A NODE TO MOVE / ROTATE / SCALE</p>
              )}
              <details className="mat-sec" open>
              <summary className="panel-label mono mat-sum">BASE COLOR</summary>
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
              <div className="color-extras">
                <label className="slider-row">
                  <span className="mono">HEX</span>
                  <input
                    type="text"
                    className="hex-input mono"
                    defaultValue={color}
                    maxLength={7}
                    onBlur={(e) => {
                      const v = e.target.value.trim()
                      if (/^#[0-9a-fA-F]{6}$/.test(v)) applyColor(v)
                      else e.target.value = color
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                    }}
                  />
                </label>
                <div className="rgb-row mono">
                  {(['r', 'g', 'b'] as const).map((ch) => {
                    const v = Math.round(parseInt(color.slice(1), 16) / (ch === 'r' ? 65536 : ch === 'g' ? 256 : 1) % 256)
                    return (
                      <label key={ch} className="rgb-cell">
                        <span>{ch.toUpperCase()}</span>
                        <input
                          type="number" min={0} max={255}
                          defaultValue={v}
                          onBlur={(e) => {
                            const n = Math.min(255, Math.max(0, +e.target.value || 0))
                            const cur = new THREE.Color(color)
                            const rgb = { r: Math.round(cur.r * 255), g: Math.round(cur.g * 255), b: Math.round(cur.b * 255) }
                            rgb[ch] = n
                            const hex = `#${((rgb.r << 16) | (rgb.g << 8) | rgb.b).toString(16).padStart(6, '0')}`
                            applyColor(hex)
                          }}
                        />
                      </label>
                    )
                  })}
                </div>
                {colorHistory.length > 0 && (
                  <div className="color-history">
                    {colorHistory.map((h) => (
                      <button
                        key={h}
                        className="swatch"
                        style={{ background: h }}
                        onClick={() => applyColor(h)}
                        aria-label={`recent color ${h}`}
                      />
                    ))}
                  </div>
                )}
                <label className="apply-all mono">
                  <input
                    type="checkbox"
                    checked={applyAll}
                    onChange={(e) => setApplyAll(e.target.checked)}
                  />
                  APPLY TO ALL PARTS
                </label>
                <button className="panel-item mono" onClick={resetSlotColor}>
                  RESET COLOR
                </button>
              </div>
              </details>

              <details className="mat-sec" open>
              <summary className="panel-label mono mat-sum">FINISH</summary>
              <div className="finishes">
                {FINISHES.map((f) => (
                  <button
                    key={f}
                    onClick={() => pickFinish(f)}
                    className={`panel-item mono finish-item ${finish === f ? 'active' : ''}`}
                  >
                    <span
                      className="finish-chip"
                      style={{ background: FINISH_CHIP[f] }}
                    />
                    {f}
                  </button>
                ))}
              </div>
              </details>

              <details className="mat-sec" open>
              <summary className="panel-label mono mat-sum">SURFACE</summary>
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
              </details>

              {modelUrl && slots.length > 0 && (
              <details className="mat-sec" open>
              <summary className="panel-label mono mat-sum">
                TEXTURES / {activeLabel}
              </summary>
              {(() => {
                const slotId = slots[component]?.id
                const assign = slotId ? slotTextures[slotId] : undefined
                const acgId = assign?.map?.startsWith('acg:')
                  ? assign.map.slice(4)
                  : null
                return (
                  <>
                    {acgId ? (
                      <div className="tex-rows">
                        <div className="tex-row tex-acg">
                          <span className="mono tex-kind">LIB</span>
                          <span className="mono tex-name" title={acgId}>
                            {acgId}
                          </span>
                          <button
                            className="preset-del mono"
                            aria-label="Remove library texture set"
                            onClick={() => {
                              if (slotId) setSlotTextures(slotId, {})
                            }}
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="tex-rows">
                        {(
                          [
                            'map',
                            'roughnessMap',
                            'metalnessMap',
                            'normalMap',
                            'aoMap',
                          ] as TextureKind[]
                        ).map((kind) => {
                          const ref = slotId ? assign?.[kind] : undefined
                          const texName = ref
                            ? decodeURIComponent(ref.split('/').pop() ?? ref)
                                .replace(/^\d+-/, '')
                            : null
                          return (
                            <div key={kind} className="tex-row">
                              <span className="mono tex-kind">
                                {kind === 'map'
                                  ? 'COLOR'
                                  : kind === 'roughnessMap'
                                    ? 'ROUGH'
                                    : kind === 'metalnessMap'
                                      ? 'METAL'
                                      : kind === 'normalMap'
                                        ? 'NORMAL'
                                        : 'AO'}
                              </span>
                              <span className="mono tex-name" title={texName ?? undefined}>
                                {texName ?? '—'}
                              </span>
                              <button
                                className="cam-btn mono tex-up"
                                onClick={() => {
                                  setTexKind(kind)
                                  texInputRef.current?.click()
                                }}
                              >
                                UP
                              </button>
                              {ref && (
                                <button
                                  className="preset-del mono"
                                  aria-label={`Remove ${kind} texture`}
                                  onClick={() => {
                                    if (slotId) setSlotTexture(slotId, kind, null)
                                  }}
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                    <div className="preset-save">
                      <button className="cam-btn mono" onClick={openFree}>
                        FREE LIBRARY
                      </button>
                    </div>
                    <input
                      ref={texInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) void uploadSlotTexture(f)
                        e.target.value = ''
                      }}
                    />
                    <p className="mono preset-empty">
                      PNG / JPG / WEBP · MAX 8MB · REQUIRES SIGN-IN · LIBRARY SETS
                      APPLY ALL MAPS
                    </p>
                  </>
                )
              })()}
              </details>
              )}

              <details className="mat-sec" open>
              <summary className="panel-label mono mat-sum">LIGHTING</summary>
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
              <div className="sliders">
                <label className="slider-row">
                  <span className="mono">KEY {Math.round(lightTune.key * 100)}%</span>
                  <input
                    type="range" min={0} max={2} step={0.05}
                    value={lightTune.key}
                    onChange={(e) => setLightTune({ key: +e.target.value })}
                  />
                </label>
                <label className="slider-row">
                  <span className="mono">AMBIENT {Math.round(lightTune.ambient * 100)}%</span>
                  <input
                    type="range" min={0} max={2} step={0.05}
                    value={lightTune.ambient}
                    onChange={(e) => setLightTune({ ambient: +e.target.value })}
                  />
                </label>
                <label className="slider-row">
                  <span className="mono">KEY COLOR</span>
                  <input
                    type="color"
                    value={lightTune.keyColor}
                    onChange={(e) => setLightTune({ keyColor: e.target.value })}
                  />
                </label>
                {(['X', 'Y', 'Z'] as const).map((axis, i) => (
                  <label key={axis} className="slider-row">
                    <span className="mono">KEY {axis} {lightTune.keyPos[i].toFixed(0)}</span>
                    <input
                      type="range" min={-8} max={8} step={0.5}
                      value={lightTune.keyPos[i]}
                      onChange={(e) => {
                        const pos: [number, number, number] = [...lightTune.keyPos]
                        pos[i] = +e.target.value
                        setLightTune({ keyPos: pos })
                      }}
                    />
                  </label>
                ))}
                <SpecControls
                  label="FILL"
                  spec={lightTune.fill}
                  accent="#ffffff"
                  onPatch={(p) =>
                    setLightTune({ fill: { ...lightTune.fill, ...p } })
                  }
                />
                <SpecControls
                  label="RIM"
                  spec={lightTune.rim}
                  accent={
                    LIGHT_RIG[lighting as LightingPreset]?.rimColor ?? '#ffffff'
                  }
                  onPatch={(p) =>
                    setLightTune({ rim: { ...lightTune.rim, ...p } })
                  }
                />
                <label className="slider-row">
                  <span className="mono">ENV {Math.round(lightTune.envIntensity * 100)}%</span>
                  <input
                    type="range" min={0} max={1.5} step={0.05}
                    value={lightTune.envIntensity}
                    onChange={(e) => setLightTune({ envIntensity: +e.target.value })}
                  />
                </label>
              </div>
              </details>

              <details className="mat-sec" open>
              <summary className="panel-label mono mat-sum">ENVIRONMENT</summary>
              <div className="finishes">
                {(Object.keys(ENV_BG) as EnvPreset[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => setEnvPreset(p)}
                    className={`panel-item mono ${envPreset === p ? 'active' : ''}`}
                  >
                    {p}
                  </button>
                ))}
                <button
                  onClick={() => setShowShadows(!showShadows)}
                  className={`panel-item mono ${showShadows ? 'active' : ''}`}
                >
                  SHADOWS {showShadows ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() => setAutoRotate(!autoRotate)}
                  className={`panel-item mono ${autoRotate ? 'active' : ''}`}
                >
                  ROTATE {autoRotate ? 'ON' : 'OFF'}
                </button>
                <button className="panel-item mono" onClick={openHdri}>
                  HDRI {envHdri ? '· ON' : ''}
                </button>
              </div>
              {envHdri && (
                <div className="tex-row">
                  <span className="mono tex-kind">ENV</span>
                  <span className="mono tex-name" title={envHdri}>
                    {envHdri}
                  </span>
                  <button
                    className="preset-del mono"
                    aria-label="Remove HDRI environment"
                    onClick={() => setEnvHdri(null)}
                  >
                    ×
                  </button>
                </div>
              )}
              </details>

              <details className="mat-sec" open>
              <summary className="panel-label mono mat-sum">CUSTOM LIGHTS</summary>
              {selectedNode === null && <CustomLights />}
              {selectedNode !== null && (
                <p className="mono preset-empty">SELECT NOTHING TO EDIT LIGHTS</p>
              )}
              </details>

          <details className="mat-sec" open>
          <summary className="panel-label mono mat-sum">QUALITY</summary>
              <div className="finishes">
                {(['LOW', 'BALANCED', 'HIGH'] as Quality[]).map((q) => (
                  <button
                    key={q}
                    onClick={() => setQuality(q)}
                    className={`panel-item mono ${quality === q ? 'active' : ''}`}
                  >
                    {q}
                  </button>
                ))}
              </div>
          </details>

              {!readOnly && (
                <>
                  <details className="mat-sec" open>
                  <summary className="panel-label mono mat-sum">VARIANTS</summary>
                  <div className="preset-list">
                    {variants.map((v) => (
                      <div key={v.id} className="preset-row">
                        <button
                          className="panel-item mono"
                          onClick={() => applyLook(v.look)}
                          title={`${v.look.color} · ${v.look.finish}`}
                        >
                          {v.name.toUpperCase()}
                        </button>
                        <button
                          className="preset-del mono"
                          onClick={() => deleteVariant(v.id)}
                          aria-label={`Delete variant ${v.name}`}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    {variants.length === 0 && (
                      <p className="mono preset-empty">NO VARIANTS YET</p>
                    )}
                  </div>
                  <div className="preset-save">
                    <input
                      className="preset-input mono"
                      placeholder="VARIANT NAME"
                      value={variantName}
                      onChange={(e) => setVariantName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && variantName.trim()) {
                          saveVariant(variantName)
                          setVariantName('')
                        }
                      }}
                    />
                    <button
                      className="cam-btn mono"
                      disabled={!variantName.trim()}
                      onClick={() => {
                        saveVariant(variantName)
                        setVariantName('')
                      }}
                    >
                      SAVE
                    </button>
                  </div>
                  </details>

                  <details className="mat-sec" open>
                  <summary className="panel-label mono mat-sum">MATERIAL LIBRARY</summary>
                  <div className="preset-list">
                    {materialPresets.map((p) => (
                      <div key={p.id} className="preset-row">
                        <button
                          className="panel-item mono"
                          onClick={() => applyLook(p.look)}
                          title={`${p.look.color} · ${p.look.finish}`}
                        >
                          {p.name.toUpperCase()}
                        </button>
                        <button
                          className="preset-del mono"
                          onClick={() => deleteMaterialPreset(p.id)}
                          aria-label={`Delete preset ${p.name}`}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    {materialPresets.length === 0 && (
                      <p className="mono preset-empty">NO SAVED MATERIALS</p>
                    )}
                  </div>
                  <div className="preset-save">
                    <input
                      className="preset-input mono"
                      placeholder="MATERIAL NAME"
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && presetName.trim()) {
                          saveMaterialPreset(presetName)
                          setPresetName('')
                        }
                      }}
                    />
                    <button
                      className="cam-btn mono"
                      disabled={!presetName.trim()}
                      onClick={() => {
                        saveMaterialPreset(presetName)
                        setPresetName('')
                      }}
                    >
                      SAVE
                    </button>
                  </div>
                  </details>
                </>
              )}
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
            <button
              className="cam-btn mono"
              onClick={() => camApi.current?.frameAll()}
              title="Frame whole model in view"
            >
              FRAME
            </button>
            <span className="mock-tools">
              <span className="tb-group">
              <button className="cam-btn mono" onClick={undo} title="Undo (Ctrl+Z)">
                UNDO
              </button>
              <button className="cam-btn mono" onClick={redo} title="Redo (Ctrl+Shift+Z)">
                REDO
              </button>
              <button className="cam-btn mono" onClick={reset}>
                RESET
              </button>
              </span>
              <i className="tb-sep" />
              <span className="tb-group">
              <button className="cam-btn mono" onClick={loadSample}>
                SAMPLE
              </button>
              <button className="cam-btn mono" onClick={() => void openAssets()}>
                MY ASSETS
              </button>
              <button
                className="cam-btn mono"
                onClick={() => modelFileRef.current?.click()}
              >
                LOAD GLB
              </button>
              {!readOnly && (
                <button
                  className="cam-btn mono"
                  onClick={() => extraFileRef.current?.click()}
                  title="Add another model to the scene"
                >
                  + MODEL
                </button>
              )}
              </span>
              <i className="tb-sep" />
              {!readOnly && (
                <span className="tb-group">
                  <button className="cam-btn mono" onClick={() => setLibOpen('tex')}>
                    TEXTURES
                  </button>
                  <button className="cam-btn mono" onClick={() => setLibOpen('hdri')}>
                    HDRI
                  </button>
                </span>
              )}
              {!readOnly && <i className="tb-sep" />}
              <span className="tb-group">
              <button className="cam-btn mono" onClick={exportConfig}>
                EXPORT JSON
              </button>
              <button className="cam-btn mono accent" onClick={exportPng}>
                EXPORT PNG
              </button>
              {!readOnly && (
                <>
                  <span className="render-dd">
                    <button
                      className="cam-btn mono accent"
                      disabled={renderingHi}
                      title="Render still image — tiled automatically at 4K/8K"
                    >
                      {renderingHi
                        ? renderProgress
                          ? `RENDER ${renderProgress.done}/${renderProgress.total}`
                          : 'RENDERING…'
                        : 'RENDER IMAGE ▾'}
                    </button>
                    <span className="render-dd-menu mono">
                      {IMAGE_RENDERS.map((o) => (
                        <button
                          key={o.label}
                          className="render-dd-item"
                          onClick={() => void renderImage(o.fmt, o.long)}
                        >
                          {o.label}
                        </button>
                      ))}
                    </span>
                  </span>
                  <span className="render-dd">
                    <button
                      className="cam-btn mono accent"
                      disabled={recording}
                      title="Render animation to MP4 — keyframes if set, else turntable"
                    >
                      {recording ? '■ STOP' : 'RENDER ANIMATION ▾'}
                    </button>
                    <span className="render-dd-menu mono">
                      {ANIM_RENDERS.map((o) => (
                        <button
                          key={o.label}
                          className="render-dd-item"
                          onClick={() => renderAnimation(o.long)}
                        >
                          {o.label}
                        </button>
                      ))}
                    </span>
                  </span>
                  <button
                    className={`cam-btn mono ${timelineOpen ? 'active' : ''}`}
                    onClick={() => setTimelineOpen((o) => !o)}
                    title="Animation timeline"
                  >
                    TIMELINE
                  </button>
                </>
              )}
              </span>
              <i className="tb-sep" />
              <span className="tb-group">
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
              </span>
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
                ref={extraFileRef}
                type="file"
                accept=".glb,.gltf"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void addExtraFile(f)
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
          {timelineOpen && !readOnly && (
            <div className="mock-timeline mono">
              <span className="tl-label">TIMELINE</span>
              <div className="tl-modes">
                <button
                  className={`cam-btn mono ${animMode === 'spin' ? 'active' : ''}`}
                  onClick={() => setAnimMode('spin')}
                >
                  SPIN
                </button>
                <button
                  className={`cam-btn mono ${animMode === 'keys' ? 'active' : ''}`}
                  onClick={() => setAnimMode('keys')}
                >
                  KEYS
                </button>
              </div>
              {animMode === 'spin' ? (
                <>
                  <input
                    type="range"
                    className="tl-scrub"
                    min={0}
                    max={spinUi.duration}
                    step={0.05}
                    value={spinUi.t}
                    onChange={(e) => scrubSpin(+e.target.value)}
                  />
                  <span className="tl-time">
                    {spinUi.t.toFixed(1)}s / {spinUi.duration}s
                  </span>
                  <button className="cam-btn mono" onClick={toggleSpin}>
                    {spinUi.playing ? '❚❚' : '▶'}
                  </button>
                  <label className="tl-len">
                    LEN
                    <input
                      type="number"
                      min={2}
                      max={30}
                      step={1}
                      value={spinUi.duration}
                      onChange={(e) =>
                        setSpinDuration(Math.min(30, Math.max(2, +e.target.value || 6)))
                      }
                    />
                  </label>
                </>
              ) : (
                <>
                  <input
                    type="range"
                    className="tl-scrub"
                    min={0}
                    max={animUi.duration}
                    step={0.05}
                    value={animUi.t}
                    onChange={(e) => scrubAnim(+e.target.value)}
                  />
                  <span className="tl-time">
                    {animUi.t.toFixed(1)}s / {animUi.duration}s · {animUi.keys} KEYS
                  </span>
                  <button
                    className="cam-btn mono"
                    onClick={setKey}
                    disabled={!selectedNode}
                    title={
                      selectedNode
                        ? `Key ${selectedNode.name} at playhead`
                        : 'Select a node in HIERARCHY first'
                    }
                  >
                    SET KEY
                  </button>
                  <button className="cam-btn mono" onClick={clearKeys} disabled={animUi.keys === 0}>
                    CLEAR
                  </button>
                  <button className="cam-btn mono" onClick={toggleAnim}>
                    {animUi.playing ? '❚❚' : '▶'}
                  </button>
                  <label className="tl-len">
                    LEN
                    <input
                      type="number"
                      min={1}
                      max={60}
                      step={1}
                      value={animUi.duration}
                      onChange={(e) =>
                        setAnimDuration(Math.min(60, Math.max(1, +e.target.value || 10)))
                      }
                    />
                  </label>
                  <button
                    className="cam-btn mono accent"
                    onClick={recordAnimation}
                    disabled={animUi.keys === 0}
                    title="Record the animation to MP4/WebM"
                  >
                    {recording ? '■ STOP' : '● REC'}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </Reveal>

      {libOpen && (
        <Modal
          title="Asset library · CC0"
          onClose={() => setLibOpen(null)}
        >
          <div className="lib-tabs mono">
            {(
              [
                ['tex', 'TEXTURES'],
                ['hdri', 'ENVIRONMENTS'],
                ['models', 'MODELS'],
              ] as [LibraryTab, string][]
            ).map(([tab, label]) => (
              <button
                key={tab}
                className={`lib-tab ${libOpen === tab ? 'active' : ''}`}
                onClick={() => {
                  setLibOpen(tab)
                  if (tab === 'tex' && acgResults.length === 0 && !acgLoading)
                    void searchFree()
                  if (tab === 'hdri' && hdriResults.length === 0 && !hdriLoading)
                    void searchHdri()
                  if (tab === 'models') openModels()
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {libOpen === 'tex' && (
            <>
              <div className="preset-save">
                <input
                  className="preset-input mono"
                  placeholder="SEARCH — FABRIC, METAL, WOOD…"
                  value={acgQuery}
                  onChange={(e) => setAcgQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void searchFree()
                  }}
                />
                <button className="cam-btn mono" onClick={() => void searchFree()}>
                  GO
                </button>
              </div>
              {acgError && <p className="mono preset-empty">{acgError}</p>}
              {acgLoading ? (
                <p className="mono page-note">LOADING…</p>
              ) : (
                <div className="asset-grid">
                  {acgResults.map((a) => (
                    <button
                      key={a.id}
                      className="asset-cell"
                      onClick={() => applyAcg(a)}
                      title={a.name}
                    >
                      <img src={a.thumb} alt={a.name} loading="lazy" />
                      <span className="mono">{a.name.toUpperCase()}</span>
                    </button>
                  ))}
                  {acgResults.length === 0 && !acgError && (
                    <p className="mono page-note">NO RESULTS</p>
                  )}
                </div>
              )}
              <p className="mono preset-empty">
                APPLIES COLOR + ROUGHNESS + NORMAL + AO MAPS · 1K JPG · AMBIENTCG
              </p>
            </>
          )}

          {libOpen === 'hdri' && (
            <>
              <div className="preset-save">
                <input
                  className="preset-input mono"
                  placeholder="SEARCH — STUDIO, CITY, FOREST…"
                  value={hdriQuery}
                  onChange={(e) => setHdriQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void searchHdri()
                  }}
                />
                <button className="cam-btn mono" onClick={() => void searchHdri()}>
                  GO
                </button>
              </div>
              {hdriLoading ? (
                <p className="mono page-note">LOADING…</p>
              ) : (
                <div className="asset-grid">
                  {hdriResults.map((h) => (
                    <button
                      key={h.id}
                      className={`asset-cell ${envHdri === h.id ? 'active' : ''}`}
                      onClick={() => pickHdri(h)}
                      title={h.categories.join(' · ')}
                    >
                      <img src={h.thumb} alt={h.name} loading="lazy" />
                      <span className="mono">{h.name.toUpperCase()}</span>
                    </button>
                  ))}
                  {hdriResults.length === 0 && (
                    <p className="mono page-note">NO RESULTS</p>
                  )}
                </div>
              )}
              <p className="mono preset-empty">
                1K HDR · REAL IMAGE-BASED LIGHTING + BACKDROP · POLY HAVEN
              </p>
            </>
          )}

          {libOpen === 'models' && (
            <>
              <div className="preset-save">
                <input
                  className="preset-input mono"
                  placeholder="SEARCH — CAMERA, VEHICLE, FURNITURE…"
                  value={modelQuery}
                  onChange={(e) => setModelQuery(e.target.value)}
                />
                <button
                  className="cam-btn mono"
                  onClick={() => void loadModelCatalog()}
                  disabled={modelLoading}
                >
                  {modelLoading ? '…' : 'RELOAD'}
                </button>
              </div>
              {modelError && <p className="mono preset-empty">{modelError}</p>}
              {modelLoading && modelCatalog === null ? (
                <p className="mono page-note">LOADING CATALOG…</p>
              ) : (
                <div className="asset-grid">
                  {modelResults.map((m) => (
                    <div key={m.id} className="asset-cell model-cell">
                      <button
                        className="model-thumb-btn"
                        onClick={() => pickFreeModel(m, false)}
                        title={`Load ${m.name} as primary model`}
                      >
                        <img src={m.thumb} alt={m.name} loading="lazy" />
                      </button>
                      <span className="mono model-cell-name">
                        {m.name.toUpperCase()}
                        {m.size > 0 && (
                          <em className="model-cell-size">
                            {(m.size / 1024 / 1024).toFixed(1)} MB
                          </em>
                        )}
                      </span>
                      <button
                        className="cam-btn mono tex-up"
                        onClick={() => pickFreeModel(m, true)}
                        title="Add to scene alongside current model"
                      >
                        + ADD
                      </button>
                    </div>
                  ))}
                  {modelResults.length === 0 && !modelError && (
                    <p className="mono page-note">NO RESULTS</p>
                  )}
                </div>
              )}
              <p className="mono preset-empty">
                CLICK THUMB = PRIMARY MODEL · + ADD = EXTRA MODEL · KHRONOS glTF SAMPLES (CC0)
              </p>
            </>
          )}
        </Modal>
      )}

      {viewsOpen && (
        <Modal title="Saved camera views" onClose={() => setViewsOpen(false)}>
          <div className="preset-save">
            <input
              className="preset-input mono"
              placeholder="VIEW NAME"
              value={viewName}
              onChange={(e) => setViewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveCurrentView()
              }}
            />
            <button
              className="cam-btn mono"
              disabled={!viewName.trim()}
              onClick={saveCurrentView}
            >
              SAVE
            </button>
          </div>
          <p className="mono preset-empty">
            ORBIT TO A POSITION, NAME IT, SAVE — INCLUDED IN BATCH RENDERS
          </p>
          <div className="preset-list">
            {savedViews.map((v) => (
              <div key={v.id} className="preset-row">
                <button className="panel-item mono" onClick={() => applySavedView(v)}>
                  {v.name.toUpperCase()}
                </button>
                <button
                  className="preset-del mono"
                  aria-label={`Delete view ${v.name}`}
                  onClick={() => deleteView(v.id)}
                >
                  ×
                </button>
              </div>
            ))}
            {savedViews.length === 0 && (
              <p className="mono preset-empty">NO SAVED VIEWS</p>
            )}
          </div>
        </Modal>
      )}

      {assetsOpen && (
        <Modal title="My assets" onClose={() => setAssetsOpen(false)}>
          {assetsLoading ? (
            <p className="mono page-note">LOADING…</p>
          ) : assets.length === 0 ? (
            <p className="mono page-note">
              NO UPLOADED MODELS — ADD SOME IN STUDIO → ASSETS
            </p>
          ) : (
            <div className="asset-pick-list">
              {assets.map((a) => (
                <div key={a.path} className="preset-row">
                  <button
                    className="panel-item mono"
                    onClick={() => void pickAsset(a)}
                  >
                    {a.name}
                    <span className="asset-pick-size">
                      {(a.size / 1024 / 1024).toFixed(1)} MB
                    </span>
                  </button>
                  <button
                    className="cam-btn mono tex-up"
                    title="Add to scene alongside current model"
                    onClick={() => {
                      addExtraModel(`asset:${a.path}`, a.name)
                      setAssetsOpen(false)
                      setCloudMsg('MODEL ADDED TO SCENE')
                    }}
                  >
                    ADD
                  </button>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}

      {paletteOpen && !readOnly && (
        <div
          className="modal-backdrop"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="palette-card"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Command palette"
          >
            <input
              className="palette-input mono"
              placeholder="TYPE A COMMAND — IMPORT, EXPORT, CAMERA…"
              value={paletteQuery}
              autoFocus
              onChange={(e) => setPaletteQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault()
                  setPaletteIndex((i) => Math.min(i + 1, paletteFiltered.length - 1))
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault()
                  setPaletteIndex((i) => Math.max(i - 1, 0))
                } else if (e.key === 'Enter' && paletteFiltered[paletteIndex]) {
                  runPaletteAction(paletteFiltered[paletteIndex])
                } else if (e.key === 'Escape') {
                  setPaletteOpen(false)
                }
              }}
            />
            <div className="palette-list">
              {paletteFiltered.map((a, i) => (
                <button
                  key={a.id}
                  className={`palette-item mono ${i === paletteIndex ? 'active' : ''}`}
                  onMouseEnter={() => setPaletteIndex(i)}
                  onClick={() => runPaletteAction(a)}
                >
                  <span>{a.label}</span>
                  {a.hint && <span className="palette-hint">{a.hint}</span>}
                </button>
              ))}
              {paletteFiltered.length === 0 && (
                <p className="mono preset-empty">NO MATCHING COMMANDS</p>
              )}
            </div>
            <p className="mono palette-foot">
              ↑↓ NAVIGATE · ENTER RUN · ESC CLOSE
            </p>
          </div>
        </div>
      )}
    </section>
  )
}
