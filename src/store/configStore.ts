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

export interface MaterialSlot {
  id: string
  label: string
}

interface ConfigState extends ConfigSnapshot {
  past: ConfigSnapshot[]
  future: ConfigSnapshot[]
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
  lightTune: {
    key: number
    ambient: number
    keyColor: string
    keyPos: [number, number, number]
  }
  setLightTune: (
    patch: Partial<{
      key: number
      ambient: number
      keyColor: string
      keyPos: [number, number, number]
    }>,
  ) => void
  nodeTransforms: Record<string, NodeTransform>
  setNodeTransform: (name: string, t: NodeTransform | null) => void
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

const snapshot = (s: ConfigSnapshot): ConfigSnapshot => ({
  component: s.component,
  color: s.color,
  finish: s.finish,
  view: s.view,
})

export const useConfigStore = create<ConfigState>()(
  persist(
    (set, get) => {
      const commit = (patch: Partial<ConfigSnapshot>) =>
        set((s) => ({
          ...patch,
          past: [...s.past.slice(-49), snapshot(s)],
          future: [],
        }))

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
        lightTune: {
          key: 1,
          ambient: 1,
          keyColor: '#ffffff',
          keyPos: [4, 6, 4],
        },
        nodeTransforms: {},

        setSurface: (patch) => set((s) => ({ surface: { ...s.surface, ...patch } })),
        setQuality: (quality) => set({ quality }),
        setLighting: (lighting) => set({ lighting }),
        setEnvPreset: (envPreset) => set({ envPreset }),
        setAutoRotate: (autoRotate) => set({ autoRotate }),
        setShowShadows: (showShadows) => set({ showShadows }),
        setLightTune: (patch) =>
          set((s) => ({ lightTune: { ...s.lightTune, ...patch } })),
        setNodeTransform: (name, t) =>
          set((s) => {
            const next = { ...s.nodeTransforms }
            if (t) next[name] = t
            else delete next[name]
            return { nodeTransforms: next }
          }),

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
