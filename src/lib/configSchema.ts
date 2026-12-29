import { z } from 'zod'

/**
 * Validation schema for VEXORA configuration payloads.
 * Applied to JSON imports and cloud-stored configs before they reach
 * the Zustand store — imported data is untrusted input.
 */
export const configSchema = z.object({
  component: z.number().int().min(0).max(64).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  finish: z.enum(['MATTE', 'SATIN', 'GLOSS']).optional(),
  view: z.enum(['FRONT', 'SIDE', 'TOP', '¾ VIEW']).optional(),
  modelUrl: z
    .string()
    .max(2048)
    .refine(
      (u) => u.startsWith('/') || u.startsWith('blob:'),
      'modelUrl must be a local or blob path',
    )
    .optional(),
  product: z.string().max(128).optional(),
  exportedAt: z.string().max(64).optional(),
})

export type ValidatedConfig = z.infer<typeof configSchema>

export function parseConfig(input: unknown): ValidatedConfig {
  return configSchema.parse(input)
}
