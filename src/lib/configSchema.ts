import { z } from 'zod'

/**
 * Validation schema for VEXORA configuration payloads.
 * Applied to JSON imports and cloud-stored configs before they reach
 * the Zustand store — imported data is untrusted input.
 */

// modelUrl may be: a bundled path (/models/…), a blob: object URL, an
// `asset:` library reference, or a Supabase signed storage URL minted
// for private assets. Arbitrary remote URLs stay rejected.
const SUPABASE_ORIGIN = (import.meta.env.VITE_SUPABASE_URL ?? '') as string

const isAllowedModelUrl = (u: string) =>
  (u.startsWith('/') && !u.startsWith('//')) ||
  u.startsWith('blob:') ||
  u.startsWith('asset:') ||
  u.startsWith('https://raw.githubusercontent.com/KhronosGroup/') ||
  (SUPABASE_ORIGIN !== '' && u.startsWith(`${SUPABASE_ORIGIN}/storage/`))

export const configSchema = z.object({
  component: z.number().int().min(0).max(64).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  finish: z.enum(['MATTE', 'SATIN', 'GLOSS', 'METALLIC', 'CUSTOM']).optional(),
  view: z
    .enum(['FRONT', 'BACK', 'LEFT', 'RIGHT', 'SIDE', 'TOP', 'BOTTOM', '¾ VIEW'])
    .optional(),
  modelUrl: z
    .string()
    .max(2048)
    .refine(isAllowedModelUrl, 'modelUrl must be a local, blob, asset or signed path')
    .optional(),
  product: z.string().max(128).optional(),
  exportedAt: z.string().max(64).optional(),
})

export type ValidatedConfig = z.infer<typeof configSchema>

export function parseConfig(input: unknown): ValidatedConfig {
  return configSchema.parse(input)
}
