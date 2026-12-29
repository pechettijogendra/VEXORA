import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Finish = 'MATTE' | 'SATIN' | 'GLOSS' | 'METALLIC' | 'CUSTOM'
export type Quality = 'LOW' | 'BALANCED' | 'HIGH'
export type CameraView =
  | 'FRONT'
  | 'BACK'
  | 'LEFT'
  | 'RIGHT'
  | 'SIDE'
  | 'TOP'
  | 'BOTTOM'
  | '¾ VIEW'

/** Per-material surface overrides applied to the active slot. */
export interface SurfaceProps {
  roughness: number
  metalness: number
  opacity: number
  emissive: string
}

export interface ConfigSnapshot {
  component: number
  color: string
  finish: Finish
  view: CameraView
}

export const FINISH_PROPS: Record<Finish, { roughness: number; metalness: number }> = {
  MATTE: { roughness: 0.85, metalness: 0.0 },
  SATIN: { roughness: 0.45, metalness: 0.1 },
  GLOSS: { roughness: 0.15, metalness: 0.35 },
  METALLIC: { roughness: 0.25, metalness: 0.9 },
  CUSTOM: { roughness: 0.45, metalness: 0.1 },
}

/** Per-node transform override, keyed by node name (persistable). */
export interface NodeTransform {
  position: [number, number, number]
  rotation: [number, number, number] // degrees
  scale: [number, number, number]
}

//** A tunable studio light: power multiplier, color ('' = preset default), position. */
export interface LightSpec {
  power: number
  color: string
  pos: [number, number, number]
}

/** One captured transform sample on the animation timeline (seconds). */
export interface KeyframeSample {
  t: number
  tr: NodeTransform
}

export interface LightTune {
  key: number
  ambient: number
  keyColor: string
  keyPos: [number, number, number]
  envIntensity: number
  fill: LightSpec
  rim: LightSpec
}

export const DEFAULT_LIGHT_TUNE: LightTune = {
  key: 1,
  ambient: 1,
  keyColor: '#ffffff',
  keyPos: [4, 6, 4],
  envIntensity: 0.6,
  fill: { power: 1, color: '', pos: [-5, 3, -3] },
  rim: { power: 1, color: '', pos: [-3, 5, -6] },
}

const isVec3 = (v: unknown): v is [number, number, number] =>
  Array.isArray(v) &&
  v.length === 3 &&
  v.every((n) => typeof n === 'number' && Number.isFinite(n))

const numOr = (v: unknown, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : d

/** Merge a persisted/partial lightTune over defaults — old configs lack fill/rim. */
export function cloneLightTune(lt?: Partial<LightTune> | null): LightTune {
  const d = DEFAULT_LIGHT_TUNE
  const spec = (
    s: Partial<LightSpec> | undefined,
    base: LightSpec,
  ): LightSpec => ({
    power: Math.min(4, Math.max(0, numOr(s?.power, base.power))),
    color: typeof s?.color === 'string' ? s.color : base.color,
    pos: isVec3(s?.pos) ? [...s.pos] : [...base.pos],
  })
  return {
    key: numOr(lt?.key, d.key),
    ambient: numOr(lt?.ambient, d.ambient),
    keyColor: typeof lt?.keyColor === 'string' ? lt.keyColor : d.keyColor,
    keyPos: isVec3(lt?.keyPos) ? [...lt.keyPos] : [...d.keyPos],
    envIntensity: numOr(lt?.envIntensity, d.envIntensity),
    fill: spec(lt?.fill, d.fill),
    rim: spec(lt?.rim, d.rim),
  }
}

/** A user-added scene light (point or spot) with full properties. */
export interface StudioLight {
  id: string
  type: 'point' | 'spot'
  color: string
  /** Radiant intensity (0–300, ~candela scale for point/spot). */
  power: number
  pos: [number, number, number]
  /** Spot cone angle in radians (spot only). */
  angle: number
  /** Spot edge softness 0–1 (spot only). */
  penumbra: number
  /** Spot aim point in world space (spot only, default origin). */
  target?: [number, number, number]
}

/** Validate a persisted extraLights array — drops malformed entries. */
export function sanitizeExtraLights(raw: unknown): StudioLight[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((l): l is StudioLight => {
      if (!l || typeof l !== 'object') return false
      const o = l as Partial<StudioLight>
      return (
        typeof o.id === 'string' &&
        (o.type === 'point' || o.type === 'spot') &&
        Array.isArray(o.pos) &&
        o.pos.length === 3 &&
        o.pos.every((n) => typeof n === 'number' && Number.isFinite(n))
      )
    })
    .map((l) => ({
      id: l.id,
      type: l.type,
      power:
        typeof l.power === 'number' && Number.isFinite(l.power) ? l.power : 60,
      color: typeof l.color === 'string' ? l.color : '#ffffff',
      pos: [...l.pos] as [number, number, number],
      angle: typeof l.angle === 'number' ? l.angle : 0.7,
      penumbra: typeof l.penumbra === 'number' ? l.penumbra : 0.45,
      target:
        Array.isArray(l.target) &&
        l.target.length === 3 &&
        l.target.every((n) => typeof n === 'number' && Number.isFinite(n))
          ? ([...l.target] as [number, number, number])
          : undefined,
    }))
    .slice(0, 16)
}

/** Validate a persisted keyframes map — drops malformed samples. */
export function sanitizeKeyframes(raw: unknown): Record<string, KeyframeSample[]> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, KeyframeSample[]> = {}
  for (const [id, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue
    const clean = list
      .filter((k): k is KeyframeSample => {
        if (!k || typeof k !== 'object') return false
        const o = k as Partial<KeyframeSample>
        const tr = o.tr as NodeTransform | undefined
        return (
          typeof o.t === 'number' &&
          Number.isFinite(o.t) &&
          !!tr &&
          Array.isArray(tr.position) &&
          Array.isArray(tr.rotation) &&
          Array.isArray(tr.scale)
        )
      })
      .slice(0, 200)
    if (clean.length) out[id] = clean
  }
  return out
}

/** Everything undo/redo can restore — one snapshot per history step. */
export interface HistoryState {
  component: number
  color: string
  finish: Finish
  view: CameraView
  surface: SurfaceProps
  quality: Quality
  lighting: string
  envPreset: string
  autoRotate: boolean
  showShadows: boolean
  lightTune: LightTune
  nodeTransforms: Record<string, NodeTransform>
  hiddenNodes: string[]
  slotTextures: Record<string, SlotTextures>
  envHdri: string | null
  extraLights: StudioLight[]
}

export interface MaterialSlot {
  id: string
  label: string
}

/** A reusable look: color + finish + surface + lighting + environment. */
export interface LookSnapshot {
  color: string
  finish: Finish
  surface: SurfaceProps
  lighting: string
  envPreset: string
  lightTune: LightTune
}

export interface LookPreset {
  id: string
  name: string
  look: LookSnapshot
}

/** Texture map kinds that can be assigned per material slot. */
export type TextureKind =
  | 'map'
  | 'roughnessMap'
  | 'metalnessMap'
  | 'normalMap'
  | 'aoMap'

/** Portable texture refs per slot: `tex:<storage-path>` or blob:/http URL. */
export type SlotTextures = Partial<Record<TextureKind, string>>

/** A user-saved camera position + orbit target (Camera Studio). */
export interface SavedView {
  id: string
  name: string
  position: [number, number, number]
  target: [number, number, number]
}

/** An additional model loaded into the scene alongside the primary one. */
export interface SceneModel {
  id: string
  name: string
  /** Portable ref: `asset:<path>`, `/models/…`, http(s), or blob:. */
  ref: string
}

interface ConfigState extends ConfigSnapshot {
  past: HistoryState[]
  future: HistoryState[]
  modelUrl: string | null
  slots: MaterialSlot[]
  surface: SurfaceProps
  setSurface: (patch: Partial<SurfaceProps>) => void
  quality: Quality
  setQuality: (q: Quality) => void
  lighting: string
  setLighting: (l: string) => void
  envPreset: string
  setEnvPreset: (e: string) => void
  autoRotate: boolean
  setAutoRotate: (v: boolean) => void
  showShadows: boolean
  setShowShadows: (v: boolean) => void
  lightTune: LightTune
  setLightTune: (patch: Partial<LightTune>) => void
  nodeTransforms: Record<string, NodeTransform>
  setNodeTransform: (name: string, t: NodeTransform | null) => void
  hiddenNodes: string[]
  setHiddenNodes: (names: string[]) => void
  materialPresets: LookPreset[]
  variants: LookPreset[]
  saveMaterialPreset: (name: string) => void
  deleteMaterialPreset: (id: string) => void
  saveVariant: (name: string) => void
  deleteVariant: (id: string) => void
  /** Apply a stored look as ONE undoable step. */
  applyLook: (look: LookSnapshot) => void
  slotTextures: Record<string, SlotTextures>
  setSlotTexture: (slotId: string, kind: TextureKind, ref: string | null) => void
  /** Replace a slot's whole texture assignment in ONE history step. */
  setSlotTextures: (slotId: string, patch: SlotTextures) => void
  envHdri: string | null
  setEnvHdri: (id: string | null) => void
  extraLights: StudioLight[]
  /** Replace the custom light list in ONE undoable step. */
  setExtraLights: (lights: StudioLight[]) => void
  /** Per-node transform keyframes, keyed by node id (persisted, not undoable). */
  keyframes: Record<string, KeyframeSample[]>
  setKeyframes: (keys: Record<string, KeyframeSample[]>) => void
  /** Patch one light's properties (debounced undo, slider-friendly). */
  updateExtraLight: (id: string, patch: Partial<StudioLight>) => void
  savedViews: SavedView[]
  saveView: (name: string, position: [number, number, number], target: [number, number, number]) => void
  deleteView: (id: string) => void
  extraModels: SceneModel[]
  addExtraModel: (ref: string, name: string) => void
  removeExtraModel: (id: string) => void
  setModelUrl: (url: string | null) => void
  setSlots: (slots: MaterialSlot[]) => void
  setComponent: (i: number) => void
  setColor: (hex: string) => void
  setFinish: (f: Finish) => void
  setView: (v: CameraView) => void
  reset: () => void
  undo: () => void
  redo: () => void
  loadConfig: (cfg: Partial<ConfigSnapshot>) => void
}

const DEFAULTS: ConfigSnapshot = {
  component: 0,
  color: '#A5D66F',
  finish: 'SATIN',
  view: '¾ VIEW',
}

const snapshot = (s: ConfigState): HistoryState => ({
  component: s.component,
  color: s.color,
  finish: s.finish,
  view: s.view,
  surface: { ...s.surface },
  quality: s.quality,
  lighting: s.lighting,
  envPreset: s.envPreset,
  autoRotate: s.autoRotate,
  showShadows: s.showShadows,
  lightTune: cloneLightTune(s.lightTune),
  nodeTransforms: Object.fromEntries(
    Object.entries(s.nodeTransforms).map(([k, v]) => [
      k,
      {
        position: [...v.position] as [number, number, number],
        rotation: [...v.rotation] as [number, number, number],
        scale: [...v.scale] as [number, number, number],
      },
    ]),
  ),
  hiddenNodes: [...s.hiddenNodes],
  slotTextures: Object.fromEntries(
    Object.entries(s.slotTextures).map(([k, v]) => [k, { ...v }]),
  ),
  envHdri: s.envHdri,
  extraLights: s.extraLights.map((l) => ({ ...l, pos: [...l.pos] as [number, number, number] })),
})

/** Fields a history step may patch. */
type Patch = Partial<HistoryState>

export const useConfigStore = create<ConfigState>()(
  persist(
    (set, get) => {
      // Continuous controls (sliders, numeric transform fields) would flood
      // history — record at most one step per group per 800 ms.
      const softTimes: Record<string, number> = {}
      const SOFT_MS = 800

      const apply = (patch: Patch, recordHistory: boolean) =>
        set((s) =>
          recordHistory
            ? {
                ...patch,
                past: [...s.past.slice(-49), snapshot(s)],
                future: [],
              }
            : patch,
        )

      const commit = (patch: Patch) => apply(patch, true)

      const softCommit = (key: string, patch: Patch) => {
        const now = Date.now()
        if (now - (softTimes[key] ?? 0) > SOFT_MS) {
          softTimes[key] = now
          commit(patch)
        } else {
          apply(patch, false)
        }
      }

      return {
        ...DEFAULTS,
        past: [],
        future: [],
        modelUrl: '/models/boom-box.glb',
        slots: [],
        surface: { roughness: 0.45, metalness: 0.1, opacity: 1, emissive: '#000000' },
        quality: 'BALANCED',
        lighting: 'SOFT STUDIO',
        envPreset: 'CARBON',
        autoRotate: false,
        showShadows: true,
        lightTune: cloneLightTune(),
        nodeTransforms: {},
        hiddenNodes: [],
        materialPresets: [],
        variants: [],
        slotTextures: {},
        envHdri: null,
        extraLights: [],
        savedViews: [],
        keyframes: {},
        extraModels: [],

        addExtraModel: (ref, name) => {
          set((s) => {
            if (s.extraModels.some((m) => m.ref === ref)) return s
            if (s.extraModels.length >= 4) return s // scene cap: 1 primary + 4
            const base = name.trim() || 'MODEL'
            let candidate = base
            let n = 2
            while (s.extraModels.some((m) => m.name === candidate)) {
              candidate = `${base} ${n++}`
            }
            return {
              extraModels: [
                ...s.extraModels,
                { id: crypto.randomUUID(), name: candidate, ref },
              ],
            }
          })
        },
        removeExtraModel: (id) =>
          set((s) => ({ extraModels: s.extraModels.filter((m) => m.id !== id) })),

        saveView: (name, position, target) => {
          const v: SavedView = {
            id: crypto.randomUUID(),
            name: name.trim() || 'VIEW',
            position: [...position] as [number, number, number],
            target: [...target] as [number, number, number],
          }
          set((s) => ({ savedViews: [...s.savedViews, v].slice(-16) }))
        },
        deleteView: (id) =>
          set((s) => ({ savedViews: s.savedViews.filter((v) => v.id !== id) })),

        setSlotTexture: (slotId, kind, ref) => {
          const next: Record<string, SlotTextures> = {
            ...get().slotTextures,
            [slotId]: { ...get().slotTextures[slotId] },
          }
          if (ref) next[slotId][kind] = ref
          else delete next[slotId][kind]
          if (Object.keys(next[slotId]).length === 0) delete next[slotId]
          commit({ slotTextures: next })
        },
        setSlotTextures: (slotId, patch) => {
          const next: Record<string, SlotTextures> = { ...get().slotTextures }
          const clean = Object.fromEntries(
            Object.entries(patch).filter(([, v]) => typeof v === 'string' && v),
          ) as SlotTextures
          if (Object.keys(clean).length === 0) delete next[slotId]
          else next[slotId] = clean
          commit({ slotTextures: next })
        },
        setEnvHdri: (envHdri) => commit({ envHdri }),
        setExtraLights: (extraLights) => commit({ extraLights }),
        setKeyframes: (keyframes) => set({ keyframes }),
        updateExtraLight: (id, patch) => {
          const next = get().extraLights.map((l) =>
            l.id === id
              ? {
                  ...l,
                  ...patch,
                  pos: patch.pos ? ([...patch.pos] as [number, number, number]) : l.pos,
                  target: patch.target
                    ? ([...patch.target] as [number, number, number])
                    : l.target,
                }
              : l,
          )
          softCommit(`light:${id}`, { extraLights: next })
        },

        saveMaterialPreset: (name) => {
          const s = get()
          const preset: LookPreset = {
            id: crypto.randomUUID(),
            name: name.trim() || 'UNTITLED',
            look: {
              color: s.color,
              finish: s.finish,
              surface: { ...s.surface },
              lighting: s.lighting,
              envPreset: s.envPreset,
              lightTune: cloneLightTune(s.lightTune),
            },
          }
          set({ materialPresets: [...s.materialPresets, preset].slice(-24) })
        },
        deleteMaterialPreset: (id) =>
          set((s) => ({
            materialPresets: s.materialPresets.filter((p) => p.id !== id),
          })),
        saveVariant: (name) => {
          const s = get()
          const variant: LookPreset = {
            id: crypto.randomUUID(),
            name: name.trim() || 'VARIANT',
            look: {
              color: s.color,
              finish: s.finish,
              surface: { ...s.surface },
              lighting: s.lighting,
              envPreset: s.envPreset,
              lightTune: cloneLightTune(s.lightTune),
            },
          }
          set({ variants: [...s.variants, variant].slice(-24) })
        },
        deleteVariant: (id) =>
          set((s) => ({ variants: s.variants.filter((v) => v.id !== id) })),
        applyLook: (look) =>
          commit({
            color: look.color,
            finish: look.finish,
            surface: { ...look.surface },
            lighting: look.lighting,
            envPreset: look.envPreset,
            lightTune: cloneLightTune(look.lightTune),
          }),

        setSurface: (patch) =>
          softCommit('surface', {
            surface: { ...get().surface, ...patch },
          }),
        setQuality: (quality) => commit({ quality }),
        setLighting: (lighting) => commit({ lighting }),
        setEnvPreset: (envPreset) => commit({ envPreset }),
        setAutoRotate: (autoRotate) => commit({ autoRotate }),
        setShowShadows: (showShadows) => commit({ showShadows }),
        setLightTune: (patch) =>
          softCommit('lightTune', {
            lightTune: { ...get().lightTune, ...patch },
          }),
        setNodeTransform: (name, t) => {
          const next = { ...get().nodeTransforms }
          if (t) next[name] = t
          else delete next[name]
          if (t) softCommit(`node:${name}`, { nodeTransforms: next })
          else commit({ nodeTransforms: next })
        },
        setHiddenNodes: (hiddenNodes) => commit({ hiddenNodes }),

        setModelUrl: (modelUrl) => set({ modelUrl, slots: [], component: 0 }),
        setSlots: (slots) => set({ slots }),

        setComponent: (component) => commit({ component }),
        setColor: (color) => commit({ color }),
        setFinish: (finish) => commit({ finish }),
        setView: (view) => commit({ view }),

        reset: () => commit(DEFAULTS),

        loadConfig: (cfg) =>
          commit({
            component: cfg.component ?? get().component,
            color: cfg.color ?? get().color,
            finish: cfg.finish ?? get().finish,
            view: cfg.view ?? get().view,
          }),

        undo: () =>
          set((s) => {
            const prev = s.past[s.past.length - 1]
            if (!prev) return s
            return {
              ...s,
              ...prev,
              past: s.past.slice(0, -1),
              future: [snapshot(s), ...s.future],
            }
          }),

        redo: () =>
          set((s) => {
            const next = s.future[0]
            if (!next) return s
            return {
              ...s,
              ...next,
              past: [...s.past, snapshot(s)],
              future: s.future.slice(1),
            }
          }),
      }
    },
    {
      name: 'vexora-config',
      partialize: (s) => ({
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
        extraLights: s.extraLights,
        savedViews: s.savedViews,
        extraModels: s.extraModels,
        keyframes: s.keyframes,
      }),
    },
  ),
)

/** Clear private client-side state on sign-out (persisted config + blob URLs). */
export function clearPersistedConfig() {
  const s = useConfigStore.getState()
  if (s.modelUrl?.startsWith('blob:')) URL.revokeObjectURL(s.modelUrl)
  localStorage.removeItem('vexora-config')
}

export function exportConfig() {
  const s = useConfigStore.getState()
  const config = {
    product: 'runner-001',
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
    extraLights: s.extraLights,
    savedViews: s.savedViews,
    extraModels: s.extraModels,
    keyframes: s.keyframes,
    modelUrl: s.modelUrl?.startsWith('blob:') ? null : s.modelUrl,
    exportedAt: new Date().toISOString(),
    schemaVersion: 1,
  }
  const blob = new Blob([JSON.stringify(config, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'vexora-config.json'
  a.click()
  URL.revokeObjectURL(url)
}
