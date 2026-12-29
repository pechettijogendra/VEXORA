import {
  ASSETS_BUCKET,
  deleteStorageObject,
  getSignedUrl,
  supabase,
} from './supabase'
import { validateModelFile } from './modelValidation'

export interface AssetItem {
  /** Full storage path: `${userId}/models/<file>` */
  path: string
  name: string
  size: number
  createdAt: string
}

const MAX_MODEL_BYTES = 50 * 1024 * 1024

function modelsPrefix(userId: string) {
  return `${userId}/models`
}

/**
 * Validate + upload a GLB/GLTF into the user's private assets folder.
 * Returns the storage path; reference it in projects as `asset:<path>`.
 */
export async function uploadModel(userId: string, file: File): Promise<AssetItem> {
  if (!/\.(glb|gltf)$/i.test(file.name)) {
    throw new Error('Only .glb / .gltf files are supported')
  }
  if (file.size === 0 || file.size > MAX_MODEL_BYTES) {
    throw new Error('Model must be between 1 byte and 50 MB')
  }
  const verdict = await validateModelFile(file)
  if (!verdict.ok) {
    throw new Error(verdict.reason ?? 'Invalid model file')
  }
  if (!supabase) throw new Error('Supabase is not configured')

  const safe = file.name.replace(/[^\w.-]+/g, '_')
  const path = `${modelsPrefix(userId)}/${Date.now()}-${safe}`
  const { error } = await supabase.storage.from(ASSETS_BUCKET).upload(path, file, {
    contentType: 'model/gltf-binary',
    upsert: false,
  })
  if (error) throw error
  return { path, name: file.name, size: file.size, createdAt: new Date().toISOString() }
}

/** List the user's uploaded models, newest first. */
export async function listModels(userId: string): Promise<AssetItem[]> {
  if (!supabase) return []
  const { data, error } = await supabase.storage
    .from(ASSETS_BUCKET)
    .list(modelsPrefix(userId), {
      sortBy: { column: 'created_at', order: 'desc' },
      limit: 200,
    })
  if (error) throw error
  return (data ?? [])
    .filter((f) => /\.(glb|gltf)$/i.test(f.name))
    .map((f) => ({
      path: `${modelsPrefix(userId)}/${f.name}`,
      name: f.name.replace(/^\d+-/, ''),
      size: (f.metadata as { size?: number } | null)?.size ?? 0,
      createdAt: (f as { created_at?: string }).created_at ?? '',
    }))
}

/** Signed URL (1h) so the private model can be fetched by the loader. */
export async function modelSignedUrl(path: string): Promise<string> {
  const url = await getSignedUrl(ASSETS_BUCKET, path, 3600)
  if (!url) throw new Error('Could not create signed URL')
  return url
}

export async function deleteModel(path: string): Promise<void> {
  await deleteStorageObject(ASSETS_BUCKET, path)
}
