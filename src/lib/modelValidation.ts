/**
 * Deep validation for untrusted GLB/GLTF uploads.
 *
 * Goes beyond magic bytes: parses the GLB container structure (header,
 * chunk walk, JSON chunk) or the .gltf JSON document, then rejects any
 * external resource references so Three.js loaders never fetch remote
 * buffers, textures or scripts on the user's behalf.
 */

export interface ModelValidation {
  ok: boolean
  reason?: string
}

const GLB_MAGIC = 0x46546c67 // 'glTF' as a little-endian uint32
const CHUNK_JSON = 0x4e4f534a // 'JSON'
const CHUNK_BIN = 0x004e4942 // 'BIN\0'
const GLB_VERSION = 2

const ok: ModelValidation = { ok: true }
const fail = (reason: string): ModelValidation => ({ ok: false, reason })

/** True if any `uri` field anywhere in the document is remote. */
function hasRemoteUri(node: unknown): boolean {
  if (Array.isArray(node)) return node.some(hasRemoteUri)
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === 'uri' && typeof value === 'string') {
        if (/^https?:\/\//i.test(value) || value.startsWith('//')) return true
      } else if (hasRemoteUri(value)) {
        return true
      }
    }
  }
  return false
}

/**
 * Buffers/images without a bufferView must embed their data as a data:
 * URI. Anything else (relative paths, remote URLs) cannot resolve from a
 * blob: object URL anyway — reject early with a clear reason.
 */
function externalResources(doc: Record<string, unknown>): string[] {
  const bad: string[] = []
  for (const section of ['buffers', 'images'] as const) {
    const list = doc[section]
    if (!Array.isArray(list)) continue
    for (const item of list) {
      const uri = (item as { uri?: unknown })?.uri
      if (typeof uri === 'string' && !uri.startsWith('data:')) bad.push(uri)
    }
  }
  return bad
}

function validateGltfJson(doc: unknown): ModelValidation {
  if (!doc || typeof doc !== 'object') return fail('NOT A GLTF DOCUMENT')
  const asset = (doc as { asset?: { version?: unknown } }).asset
  if (typeof asset?.version !== 'string') return fail('MISSING ASSET.VERSION')
  if (hasRemoteUri(doc)) {
    return fail('REMOTE LINKS BLOCKED — EXPORT THE MODEL AS GLB')
  }
  const ext = externalResources(doc as Record<string, unknown>)
  if (ext.length) {
    return fail('SEPARATE FILES BLOCKED — EXPORT THE MODEL AS GLB')
  }
  return ok
}

function validateGlbJsonChunk(json: Uint8Array): ModelValidation {
  let doc: unknown
  try {
    doc = JSON.parse(new TextDecoder().decode(json))
  } catch {
    return fail('CORRUPT JSON CHUNK')
  }
  return validateGltfJson(doc)
}

async function validateGlb(buf: ArrayBuffer): Promise<ModelValidation> {
  if (buf.byteLength < 20) return fail('FILE TOO SMALL')
  const dv = new DataView(buf)
  if (dv.getUint32(0, true) !== GLB_MAGIC) return fail('NOT A GLB FILE')
  if (dv.getUint32(4, true) !== GLB_VERSION) return fail('UNSUPPORTED GLB VERSION')
  if (dv.getUint32(8, true) !== buf.byteLength) return fail('TRUNCATED GLB')

  // Walk chunks: [len u32][type u32][data]. First chunk must be JSON.
  let offset = 12
  let jsonChunk: Uint8Array | null = null
  let chunks = 0
  while (offset + 8 <= buf.byteLength) {
    const len = dv.getUint32(offset, true)
    const type = dv.getUint32(offset + 4, true)
    const start = offset + 8
    if (start + len > buf.byteLength) return fail('CORRUPT CHUNK LAYOUT')
    if (type === CHUNK_JSON) {
      if (jsonChunk) return fail('DUPLICATE JSON CHUNK')
      jsonChunk = new Uint8Array(buf, start, len)
    } else if (type !== CHUNK_BIN) {
      return fail('UNKNOWN CHUNK TYPE')
    }
    offset = start + len
    chunks++
    if (chunks > 64) return fail('TOO MANY CHUNKS')
  }
  if (offset !== buf.byteLength) return fail('CHUNK LENGTH MISMATCH')
  if (!jsonChunk) return fail('MISSING JSON CHUNK')
  return validateGlbJsonChunk(jsonChunk)
}

async function validateGltf(file: File): Promise<ModelValidation> {
  let doc: unknown
  try {
    doc = JSON.parse(await file.text())
  } catch {
    return fail('NOT VALID JSON')
  }
  return validateGltfJson(doc)
}

/**
 * Validate an uploaded model file. Caller must already enforce the
 * extension allowlist and size cap.
 */
export async function validateModelFile(file: File): Promise<ModelValidation> {
  const buf = await file.arrayBuffer()
  return /\.glb$/i.test(file.name) ? validateGlb(buf) : validateGltf(file)
}
