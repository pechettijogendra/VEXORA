// VEXORA — upload scanning edge function (Supabase Edge Functions / Deno)
//
// Server-side structural validation for GLB/GLTF uploads. This is the
// enforcement layer that client-side validation (src/lib/modelValidation.ts)
// cannot provide: a modified client could skip it entirely.
//
// DEPLOY:  supabase functions deploy scan-upload
// INVOKE:  POST /functions/v1/scan-upload  (Authorization: Bearer <user JWT>)
//          body: raw file bytes, header  x-file-name: model.glb
//
// NOTE: client uploads currently go straight to Supabase Storage, so this
// function alone does not intercept them. Full enforcement requires routing
// uploads through this function (e.g., function returns a short-lived signed
// upload URL after validation, or performs the storage upload itself with
// the user's JWT). See docs/SECURITY_ARCHITECTURE.md.

const MAX_BYTES = 50 * 1024 * 1024
const GLB_MAGIC = 0x46546c67
const CHUNK_JSON = 0x4e4f534a
const CHUNK_BIN = 0x004e4942

interface Verdict {
  ok: boolean
  reason?: string
}

const fail = (reason: string): Verdict => ({ ok: false, reason })
const ok: Verdict = { ok: true }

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

function validateGltfJson(doc: unknown): Verdict {
  if (!doc || typeof doc !== 'object') return fail('NOT A GLTF DOCUMENT')
  const asset = (doc as { asset?: { version?: unknown } }).asset
  if (typeof asset?.version !== 'string') return fail('MISSING ASSET.VERSION')
  if (hasRemoteUri(doc)) return fail('REMOTE LINKS BLOCKED')
  if (externalResources(doc as Record<string, unknown>).length) {
    return fail('SEPARATE FILES BLOCKED')
  }
  return ok
}

function validateGlb(buf: ArrayBuffer): Verdict {
  if (buf.byteLength < 20) return fail('FILE TOO SMALL')
  const dv = new DataView(buf)
  if (dv.getUint32(0, true) !== GLB_MAGIC) return fail('NOT A GLB FILE')
  if (dv.getUint32(4, true) !== 2) return fail('UNSUPPORTED GLB VERSION')
  if (dv.getUint32(8, true) !== buf.byteLength) return fail('TRUNCATED GLB')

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
    if (++chunks > 64) return fail('TOO MANY CHUNKS')
  }
  if (offset !== buf.byteLength) return fail('CHUNK LENGTH MISMATCH')
  if (!jsonChunk) return fail('MISSING JSON CHUNK')
  try {
    return validateGltfJson(JSON.parse(new TextDecoder().decode(jsonChunk)))
  } catch {
    return fail('CORRUPT JSON CHUNK')
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('method not allowed', { status: 405 })
  }
  // Require a valid user JWT — never scan for anonymous callers.
  const auth = req.headers.get('Authorization')
  if (!auth?.startsWith('Bearer ')) {
    return Response.json({ ok: false, reason: 'UNAUTHORIZED' }, { status: 401 })
  }

  const name = req.headers.get('x-file-name') ?? ''
  if (!/\.(glb|gltf)$/i.test(name)) {
    return Response.json({ ok: false, reason: 'UNSUPPORTED FORMAT' }, { status: 415 })
  }

  const buf = await req.arrayBuffer()
  if (buf.byteLength === 0 || buf.byteLength > MAX_BYTES) {
    return Response.json({ ok: false, reason: 'SIZE LIMIT' }, { status: 413 })
  }

  const verdict = /\.glb$/i.test(name)
    ? validateGlb(buf)
    : (() => {
        try {
          return validateGltfJson(JSON.parse(new TextDecoder().decode(buf)))
        } catch {
          return fail('NOT VALID JSON')
        }
      })()

  return Response.json(verdict, { status: verdict.ok ? 200 : 422 })
})
