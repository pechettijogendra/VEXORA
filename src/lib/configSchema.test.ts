import { describe, expect, it } from 'vitest'
import { parseConfig } from './configSchema'

describe('parseConfig', () => {
  it('accepts a full valid config', () => {
    const cfg = parseConfig({
      component: 2,
      color: '#A5D66F',
      finish: 'METALLIC',
      view: '¾ VIEW',
      modelUrl: '/models/boom-box.glb',
      product: 'runner-001',
      exportedAt: new Date().toISOString(),
    })
    expect(cfg.finish).toBe('METALLIC')
    expect(cfg.view).toBe('¾ VIEW')
  })

  it('accepts every finish and camera preset', () => {
    for (const finish of ['MATTE', 'SATIN', 'GLOSS', 'METALLIC', 'CUSTOM']) {
      expect(parseConfig({ finish }).finish).toBe(finish)
    }
    for (const view of ['FRONT', 'BACK', 'LEFT', 'RIGHT', 'SIDE', 'TOP', 'BOTTOM', '¾ VIEW']) {
      expect(parseConfig({ view }).view).toBe(view)
    }
  })

  it('accepts blob:, asset: and local model URLs', () => {
    for (const u of [
      'blob:https://app/123',
      'asset:user-id/models/model.glb',
      '/models/x.glb',
    ]) {
      expect(parseConfig({ modelUrl: u }).modelUrl).toBe(u)
    }
  })

  it('rejects remote model URLs', () => {
    expect(() =>
      parseConfig({ modelUrl: 'https://evil.example.com/model.glb' }),
    ).toThrow()
    expect(() => parseConfig({ modelUrl: '//evil.example.com/x.glb' })).toThrow()
  })

  it('rejects malformed colors and bad shapes', () => {
    expect(() => parseConfig({ color: 'red' })).toThrow()
    expect(() => parseConfig({ color: '#12345' })).toThrow()
    expect(() => parseConfig({ component: -1 })).toThrow()
    expect(() => parseConfig({ component: 1.5 })).toThrow()
    expect(() => parseConfig(null)).toThrow()
    expect(() => parseConfig('string')).toThrow()
  })

  it('round-trips a full exportConfig() payload', () => {
    // Mirrors the object built in configStore.exportConfig() — every
    // field the exporter writes must survive schema validation.
    const exported = {
      product: 'runner-001',
      component: 0,
      color: '#A5D66F',
      finish: 'SATIN',
      view: '¾ VIEW',
      surface: { roughness: 0.45, metalness: 0.1, opacity: 1, emissive: '#000000' },
      quality: 'BALANCED',
      lighting: 'SOFT STUDIO',
      envPreset: 'CARBON',
      autoRotate: false,
      showShadows: true,
      lightTune: { key: 1, ambient: 1, keyColor: '#fff', keyPos: [4, 6, 4], envIntensity: 0.6 },
      nodeTransforms: {},
      hiddenNodes: [],
      modelUrl: '/models/boom-box.glb',
      exportedAt: new Date().toISOString(),
      schemaVersion: 1,
    }
    const cfg = parseConfig(exported)
    expect(cfg.color).toBe('#A5D66F')
    expect(cfg.modelUrl).toBe('/models/boom-box.glb')
  })

  it('strips unknown fields instead of trusting them', () => {
    const cfg = parseConfig({ color: '#111311', admin: true, role: 'owner' })
    expect(cfg).not.toHaveProperty('admin')
    expect(cfg).not.toHaveProperty('role')
  })
})
