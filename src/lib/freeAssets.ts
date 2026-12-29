import JSZip from 'jszip'
import type { TextureKind } from '../store/configStore'

/**
 * Free CC0 asset sources:
 *  - ambientCG (https://ambientcg.com) — PBR material sets, 1K-JPG zips
 *  - Poly Haven (https://polyhaven.com) — HDRI environments
 * Both are public-domain (CC0); no API keys required.
 */

export interface AcgAsset {
  id: string
  name: string
  thumb: string
}

export interface HdriAsset {
  id: string
  name: string
  thumb: string
  categories: string[]
}

const ACG_API = 'https://ambientcg.com/api/v2/full_json'
const PH_API = 'https://api.polyhaven.com'
const ACG_ZIP = (id: string) =>
  `https://ambientcg.com/get?file=${encodeURIComponent(id)}_1K-JPG.zip`

export async function searchAcg(query: string, limit = 48): Promise<AcgAsset[]> {
  const u = new URL(ACG_API)
  u.searchParams.set('type', 'Material')
  u.searchParams.set('limit', String(limit))
  if (query.trim()) u.searchParams.set('q', query.trim())
  const res = await fetch(u.toString(), {
    headers: { 'User-Agent': 'VEXORA-Studio/1.0' },
  })
  if (!res.ok) throw new Error(`ambientCG ${res.status}`)
  const data = (await res.json()) as {
    foundAssets?: {
      assetId: string
      displayName?: string
      previewImage?: Record<string, string>
    }[]
  }
  return (data.foundAssets ?? [])
    .map((a) => ({
      id: a.assetId,
      name: a.displayName ?? a.assetId,
      thumb:
        a.previewImage?.['256-JPG-FFFFFF'] ??
        a.previewImage?.['256-WEBP'] ??
        '',
    }))
    .filter((a) => a.thumb)
}

/* ---------- ambientCG map extraction ---------- */

const KIND_SUFFIX: Record<TextureKind, string> = {
  map: '_Color.',
  roughnessMap: '_Roughness.',
  metalnessMap: '_Metalness.',
  normalMap: '_NormalGL.',
  aoMap: '_AmbientOcclusion.',
}

const acgCache = new Map<string, Promise<Partial<Record<TextureKind, string>>>>()

/**
 * Download + unzip a 1K-JPG ambientCG set once per session and return
 * object URLs keyed by texture kind. Cached — repeat applies are instant.
 */
export function resolveAcgMaps(
  assetId: string,
): Promise<Partial<Record<TextureKind, string>>> {
  let p = acgCache.get(assetId)
  if (!p) {
    p = (async () => {
      const res = await fetch(ACG_ZIP(assetId))
      if (!res.ok) throw new Error(`ambientCG download ${res.status}`)
      const zip = await JSZip.loadAsync(await res.arrayBuffer())
      const out: Partial<Record<TextureKind, string>> = {}
      const lower = Object.fromEntries(
        Object.entries(zip.files)
          .filter(([, f]) => !f.dir)
          .map(([name]) => [name.toLowerCase(), name]),
      )
      for (const [kind, suffix] of Object.entries(KIND_SUFFIX) as [
        TextureKind,
        string,
      ][]) {
        const entry = Object.entries(lower).find(([n]) => n.endsWith(suffix.toLowerCase() + 'jpg'))
        if (!entry) continue
        const file = zip.file(entry[1])
        if (!file) continue
        const blob = await file.async('blob')
        out[kind] = URL.createObjectURL(
          new Blob([blob], { type: 'image/jpeg' }),
        )
      }
      if (Object.keys(out).length === 0) throw new Error('no maps in package')
      return out
    })()
    // Don't cache failures — let the user retry
    p.catch(() => acgCache.delete(assetId))
    acgCache.set(assetId, p)
  }
  return p
}

/* ---------- Poly Haven HDRIs ---------- */

export async function listHdri(query = '', limit = 60): Promise<HdriAsset[]> {
  const res = await fetch(`${PH_API}/assets?t=hdris`)
  if (!res.ok) throw new Error(`Poly Haven ${res.status}`)
  const data = (await res.json()) as Record<
    string,
    {
      name?: string
      thumbnail_url?: string
      categories?: string[]
      tags?: string[]
      download_count?: number
    }
  >
  const q = query.trim().toLowerCase()
  return Object.entries(data)
    .map(([id, a]) => ({
      id,
      name: a.name ?? id,
      thumb: a.thumbnail_url ?? '',
      categories: a.categories ?? [],
      _score: a.download_count ?? 0,
      _hay: `${a.name ?? ''} ${(a.tags ?? []).join(' ')} ${(a.categories ?? []).join(' ')}`.toLowerCase(),
    }))
    .filter((a) => !q || a._hay.includes(q))
    .sort((a, b) => b._score - a._score)
    .slice(0, limit)
    .map(({ id, name, thumb, categories }) => ({ id, name, thumb, categories }))
}

/** 1K .hdr URL for a Poly Haven asset (smallest practical IBL source). */
export async function hdriUrl(id: string): Promise<string> {
  const res = await fetch(`${PH_API}/files/${encodeURIComponent(id)}`)
  if (!res.ok) throw new Error(`Poly Haven files ${res.status}`)
  const data = (await res.json()) as {
    hdri?: Record<string, { hdr?: { url?: string } }>
  }
  const url = data.hdri?.['1k']?.hdr?.url ?? data.hdri?.['2k']?.hdr?.url
  if (!url) throw new Error('no HDR download for this asset')
  return url
}
