import { createClient, type User } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isSupabaseConfigured = Boolean(url && anonKey)

export const supabase = isSupabaseConfigured
  ? createClient(url!, anonKey!)
  : null

const BUCKET = 'vexora-configs'

export interface CloudConfig {
  product?: string
  component?: number
  color?: string
  finish?: string
  view?: string
  modelUrl?: string | null
}

/** Upload a configuration JSON to the user's private storage prefix. */
export async function saveConfigCloud(userId: string, config: CloudConfig) {
  if (!supabase) throw new Error('Supabase is not configured')
  const path = `${userId}/${Date.now()}.json`
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, JSON.stringify(config, null, 2), {
      contentType: 'application/json',
      upsert: true,
    })
  if (error) throw error
  return path
}

/** List the user's saved configuration files, newest first. */
export async function listConfigFiles(userId: string) {
  if (!supabase) return []
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .list(userId, { sortBy: { column: 'created_at', order: 'desc' } })
  if (error) throw error
  return (data ?? []).filter((f) => f.name.endsWith('.json'))
}

/** Download and parse a saved configuration file. */
export async function downloadConfig(path: string): Promise<CloudConfig> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase.storage.from(BUCKET).download(path)
  if (error) throw error
  return JSON.parse(await data.text()) as CloudConfig
}

export type { User }
