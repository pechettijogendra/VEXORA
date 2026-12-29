import { afterEach, describe, expect, it, vi } from 'vitest'
import { rateLimit } from './rateLimit'

describe('rateLimit', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('allows up to the limit then blocks', () => {
    const key = `t-${Math.random()}`
    for (let i = 0; i < 5; i++) {
      expect(rateLimit(key, 5, 60_000)).toBe(true)
    }
    expect(rateLimit(key, 5, 60_000)).toBe(false)
    expect(rateLimit(key, 5, 60_000)).toBe(false)
  })

  it('resets after the window', () => {
    vi.useFakeTimers()
    const key = `t-${Math.random()}`
    expect(rateLimit(key, 2, 1_000)).toBe(true)
    expect(rateLimit(key, 2, 1_000)).toBe(true)
    expect(rateLimit(key, 2, 1_000)).toBe(false)
    vi.advanceTimersByTime(1_001)
    expect(rateLimit(key, 2, 1_000)).toBe(true)
  })

  it('tracks keys independently', () => {
    const a = `a-${Math.random()}`
    const b = `b-${Math.random()}`
    expect(rateLimit(a, 1, 60_000)).toBe(true)
    expect(rateLimit(a, 1, 60_000)).toBe(false)
    expect(rateLimit(b, 1, 60_000)).toBe(true)
  })
})
