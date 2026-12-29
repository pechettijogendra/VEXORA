/**
 * Free CC0 models — Khronos glTF-Sample-Assets (github.com/KhronosGroup).
 * One GitHub git-tree request enumerates every model that ships both a
 * glTF-Binary .glb and a screenshot thumbnail; results are cached per
 * session. No API key required.
 */

export interface FreeModel {
  id: string
  name: string
  glb: string
  thumb: string
  /** GLB size in bytes — shown as a badge before download. */
  size: number
  /** e.g. ['2.0', 'PBR'] hints parsed from folder names — display only */
  tags: string[]
}

const RAW = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main'
const TREE_API =
  'https://api.github.com/repos/KhronosGroup/glTF-Sample-Assets/git/trees/main?recursive=1'

/** Curated product-worthy models from the sample repo — the rest are
 *  tech demos (compare-*, test grids, shader probes) not useful here. */
const ALLOW = new Set([
  'AntiqueCamera',
  'Avocado',
  'BarramundiFish',
  'BoomBox',
  'BoomBoxWithAxes',
  'CarConcept',
  'CesiumMan',
  'CesiumMilkTruck',
  'ChairDamaskPurplegold',
  'ChronographWatch',
  'CommercialRefrigerator',
  'DamagedHelmet',
  'DiffuseTransmissionPlant',
  'DiffuseTransmissionTeacup',
  'Duck',
  'FlightHelmet',
  'Fox',
  'GlamVelvetSofa',
  'GlassHurricaneCandleHolder',
  'GlassVaseFlowers',
  'IridescenceLamp',
  'IridescentDishWithOlives',
  'Lantern',
  'MandarinOrange',
  'MaterialsVariantsShoe',
  'MosquitoInAmber',
  'PotOfCoals',
  'RiggedFigure',
  'RiggedSimple',
  'SciFiHelmet',
  'SheenChair',
  'SheenWoodLeatherSofa',
  'SimpleMeshes',
  'Sponza',
  'StainedGlassLamp',
  'SunglassesKhronos',
  'Suzanne',
  'ToyCar',
  'TrafficCone',
  'WaterBottle',
  'XmpMetadataRoundedCube',
])

interface TreeNode {
  path: string
  type: string
  size?: number
}

let catalogPromise: Promise<FreeModel[]> | null = null

export function listFreeModels(): Promise<FreeModel[]> {
  if (!catalogPromise) {
    catalogPromise = (async () => {
      const res = await fetch(TREE_API)
      if (!res.ok) throw new Error(`model catalog ${res.status}`)
      const data = (await res.json()) as { tree?: TreeNode[]; truncated?: boolean }
      const paths = (data.tree ?? [])
        .filter((n) => n.type === 'blob')
        .map((n) => n.path)

      const sizes = new Map<string, number>()
      const glbs = new Map<string, string>()
      const thumbs = new Set<string>()
      for (const p of paths) {
        const m = p.match(/^Models\/([^/]+)\/glTF-Binary\/(.+\.glb)$/i)
        if (m) {
          const node = data.tree?.find((n) => n.path === p)
          if (node?.size) sizes.set(p, node.size)
          // Prefer the binary whose filename matches the folder
          const prev = glbs.get(m[1])
          if (!prev || m[2].toLowerCase() === `${m[1].toLowerCase()}.glb`)
            glbs.set(m[1], p)
        }
        const t = p.match(/^Models\/([^/]+)\/screenshot\/screenshot\.jpg$/i)
        if (t) thumbs.add(t[1])
      }

      const out: FreeModel[] = []
      for (const [dir, glbPath] of glbs) {
        if (!thumbs.has(dir) || !ALLOW.has(dir)) continue
        const name = dir.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
        out.push({
          id: dir,
          name,
          glb: `${RAW}/${glbPath}`,
          thumb: `${RAW}/Models/${dir}/screenshot/screenshot.jpg`,
          size: sizes.get(glbPath) ?? 0,
          tags: [],
        })
      }
      return out.sort((a, b) => a.name.localeCompare(b.name))
    })()
    catalogPromise.catch(() => {
      catalogPromise = null
    })
  }
  return catalogPromise
}

export function searchFreeModels(
  models: FreeModel[],
  query: string,
  limit = 60,
): FreeModel[] {
  const q = query.trim().toLowerCase()
  if (!q) return models.slice(0, limit)
  return models
    .filter((m) => m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q))
    .slice(0, limit)
}
