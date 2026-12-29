import { describe, expect, it } from 'vitest'
import { validateModelFile } from './modelValidation'

/* ---------- GLB builder helpers ---------- */

const te = new TextEncoder()

function glb(json: unknown, opts: { bin?: Uint8Array; declaredLength?: number } = {}): ArrayBuffer {
  const jsonBytes = te.encode(JSON.stringify(json))
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4
  const jsonLen = jsonBytes.length + jsonPad
  const binLen = opts.bin?.length ?? 0
  const binPad = binLen ? (4 - (binLen % 4)) % 4 : 0
  const total = 12 + 8 + jsonLen + (binLen ? 8 + binLen + binPad : 0)

  // Always allocate the real size — declaredLength only falsifies the
  // header field, simulating a truncated/malicious file cheaply.
  const buf = new ArrayBuffer(total)
  const dv = new DataView(buf)
  const u8 = new Uint8Array(buf)
  dv.setUint32(0, 0x46546c67, true) // 'glTF'
  dv.setUint32(4, 2, true) // version
  dv.setUint32(8, opts.declaredLength ?? total, true)

  let off = 12
  dv.setUint32(off, jsonLen, true)
  dv.setUint32(off + 4, 0x4e4f534a, true) // 'JSON'
  u8.set(jsonBytes, off + 8)
  // GLB spec: JSON chunk is space-padded to a 4-byte boundary
  u8.fill(0x20, off + 8 + jsonBytes.length, off + 8 + jsonLen)
  off += 8 + jsonLen

  if (binLen) {
    dv.setUint32(off, binLen + binPad, true)
    dv.setUint32(off + 4, 0x004e4942, true) // 'BIN\0'
    u8.set(opts.bin!, off + 8)
    off += 8 + binLen + binPad
  }
  return buf
}

const MIN_GLTF = {
  asset: { version: '2.0' },
  scenes: [],
  nodes: [],
}

function fileFrom(buf: ArrayBuffer | string, name = 'model.glb'): File {
  if (typeof buf === 'string') return new File([buf], name, { type: 'model/gltf+json' })
  return new File([buf], name, { type: 'model/gltf-binary' })
}

/* ---------- Tests ---------- */

describe('validateModelFile — GLB container', () => {
  it('accepts a minimal valid GLB', async () => {
    const v = await validateModelFile(fileFrom(glb(MIN_GLTF)))
    expect(v.ok).toBe(true)
  })

  it('accepts GLB with embedded BIN chunk', async () => {
    const v = await validateModelFile(
      fileFrom(glb(MIN_GLTF, { bin: new Uint8Array([1, 2, 3, 4]) })),
    )
    expect(v.ok).toBe(true)
  })

  it('rejects bad magic bytes (renamed file)', async () => {
    const buf = glb(MIN_GLTF)
    new DataView(buf).setUint32(0, 0xdeadbeef, true)
    const v = await validateModelFile(fileFrom(buf))
    expect(v).toEqual({ ok: false, reason: 'NOT A GLB FILE' })
  })

  it('rejects truncated files where declared length exceeds actual', async () => {
    // Small buffer whose header claims a huge length — must fail fast
    // without allocating the declared size.
    const buf = glb(MIN_GLTF)
    new DataView(buf).setUint32(8, 500 * 1024 * 1024, true)
    const v = await validateModelFile(fileFrom(buf))
    expect(v.ok).toBe(false)
    expect(v.reason).toBe('TRUNCATED GLB')
  })

  it('rejects unsupported GLB versions', async () => {
    const buf = glb(MIN_GLTF)
    new DataView(buf).setUint32(4, 1, true)
    const v = await validateModelFile(fileFrom(buf))
    expect(v.reason).toBe('UNSUPPORTED GLB VERSION')
  })

  it('rejects corrupt JSON chunk', async () => {
    const bad = glb(MIN_GLTF)
    // Corrupt the first byte of the JSON chunk payload (offset 20)
    new Uint8Array(bad)[20] = 0xff
    const v = await validateModelFile(fileFrom(bad))
    expect(v.ok).toBe(false)
    expect(v.reason).toBe('CORRUPT JSON CHUNK')
  })

  it('rejects missing asset.version', async () => {
    const v = await validateModelFile(fileFrom(glb({ scenes: [] })))
    expect(v.reason).toBe('MISSING ASSET.VERSION')
  })
})

describe('validateModelFile — remote/external resource blocking', () => {
  it('rejects GLB whose JSON references a remote buffer URI', async () => {
    const doc = {
      ...MIN_GLTF,
      buffers: [{ uri: 'https://evil.example.com/big.bin', byteLength: 4 }],
    }
    const v = await validateModelFile(fileFrom(glb(doc)))
    expect(v.ok).toBe(false)
    expect(v.reason).toMatch(/REMOTE LINKS BLOCKED/)
  })

  it('rejects protocol-relative URIs', async () => {
    const doc = {
      ...MIN_GLTF,
      images: [{ uri: '//evil.example.com/x.png' }],
    }
    const v = await validateModelFile(fileFrom(glb(doc)))
    expect(v.ok).toBe(false)
  })

  it('rejects GLB with separate-file buffer references', async () => {
    const doc = {
      ...MIN_GLTF,
      buffers: [{ uri: 'model.bin', byteLength: 4 }],
    }
    const v = await validateModelFile(fileFrom(glb(doc)))
    expect(v.ok).toBe(false)
    expect(v.reason).toMatch(/SEPARATE FILES BLOCKED/)
  })

  it('accepts data: URI buffers and images', async () => {
    const doc = {
      ...MIN_GLTF,
      buffers: [{ uri: 'data:application/octet-stream;base64,AAAA', byteLength: 4 }],
      images: [{ uri: 'data:image/png;base64,iVBORw0KGgo=' }],
    }
    const v = await validateModelFile(fileFrom(glb(doc)))
    expect(v.ok).toBe(true)
  })

  it('accepts buffers without uri (GLB BIN chunk backed)', async () => {
    const doc = { ...MIN_GLTF, buffers: [{ byteLength: 4 }] }
    const v = await validateModelFile(
      fileFrom(glb(doc, { bin: new Uint8Array(4) })),
    )
    expect(v.ok).toBe(true)
  })
})

describe('validateModelFile — .gltf JSON documents', () => {
  it('accepts a valid .gltf', async () => {
    const v = await validateModelFile(
      fileFrom(JSON.stringify(MIN_GLTF), 'model.gltf'),
    )
    expect(v.ok).toBe(true)
  })

  it('rejects non-JSON .gltf', async () => {
    const v = await validateModelFile(fileFrom('not json{{{', 'model.gltf'))
    expect(v).toEqual({ ok: false, reason: 'NOT VALID JSON' })
  })

  it('rejects .gltf with remote texture URI', async () => {
    const doc = {
      ...MIN_GLTF,
      images: [{ uri: 'https://tracker.example.com/pixel.png' }],
    }
    const v = await validateModelFile(
      fileFrom(JSON.stringify(doc), 'model.gltf'),
    )
    expect(v.ok).toBe(false)
  })

  it('rejects oversized chunk counts in GLB', async () => {
    // Craft a GLB with 65 tiny unknown-free chunks — JSON first, then BINs.
    const jsonBytes = te.encode(JSON.stringify(MIN_GLTF))
    const jsonPad = (4 - (jsonBytes.length % 4)) % 4
    const chunkCount = 66
    const total =
      12 + 8 + jsonBytes.length + jsonPad + chunkCount * (8 + 4 + 3)
    const buf = new ArrayBuffer(total)
    const dv = new DataView(buf)
    const u8 = new Uint8Array(buf)
    dv.setUint32(0, 0x46546c67, true)
    dv.setUint32(4, 2, true)
    dv.setUint32(8, total, true)
    let off = 12
    dv.setUint32(off, jsonBytes.length + jsonPad, true)
    dv.setUint32(off + 4, 0x4e4f534a, true)
    u8.set(jsonBytes, off + 8)
    off += 8 + jsonBytes.length + jsonPad
    for (let i = 0; i < chunkCount; i++) {
      dv.setUint32(off, 7, true)
      dv.setUint32(off + 4, 0x004e4942, true)
      off += 8 + 4 + 3
    }
    const v = await validateModelFile(fileFrom(buf))
    expect(v.ok).toBe(false)
  })
})
