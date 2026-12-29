import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Finish = 'MATTE' | 'SATIN' | 'GLOSS'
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

        setSurface: (patch) => set((s) => ({ surface: { ...s.surface, ...patch } })),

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
    exportedAt: new Date().toISOString(),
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
