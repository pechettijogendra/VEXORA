import { supabase } from './supabase'

export interface Profile {
  id: string
  display_name: string | null
  username: string | null
  avatar_url: string | null
  job_title: string | null
  company: string | null
  bio: string | null
  onboarded_at: string | null
  created_at: string
  updated_at: string
}

export interface Project {
  id: string
  user_id: string
  name: string
  description: string | null
  thumbnail_url: string | null
  model_url: string | null
  configuration: Record<string, unknown>
  is_public: boolean
  created_at: string
  updated_at: string
}

export type MemberRole = 'editor' | 'viewer'

export interface ProjectMember {
  project_id: string
  user_id: string
  role: MemberRole
  created_at: string
}

export interface ProjectInput {
  name: string
  description?: string
  model_url?: string | null
  configuration?: Record<string, unknown>
  is_public?: boolean
}

function client() {
  if (!supabase) throw new Error('Supabase is not configured')
  return supabase
}

/* ---------------- Profiles ---------------- */

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await client()
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw error
  return data as Profile | null
}

/** Fetch profile; create a minimal one if missing. Returns {profile, isNew}. */
export async function ensureProfile(user: {
  id: string
  email?: string
  user_metadata?: Record<string, unknown>
}): Promise<{ profile: Profile; isNew: boolean }> {
  const existing = await getProfile(user.id)
  if (existing) return { profile: existing, isNew: false }

  const meta = user.user_metadata ?? {}
  const { data, error } = await client()
    .from('profiles')
    .insert({
      id: user.id,
      display_name: (meta.full_name as string) ?? (meta.name as string) ?? user.email ?? null,
      avatar_url: (meta.avatar_url as string) ?? (meta.picture as string) ?? null,
    })
    .select()
    .single()
  if (error) {
    // Race-safe: another tab/request may have created it first
    const again = await getProfile(user.id)
    if (again) return { profile: again, isNew: false }
    throw error
  }
  return { profile: data as Profile, isNew: true }
}

export async function updateProfile(
  userId: string,
  patch: {
    display_name?: string
    username?: string | null
    avatar_url?: string | null
    job_title?: string | null
    company?: string | null
    bio?: string | null
    onboarded_at?: string
  },
): Promise<Profile> {
  const { data, error } = await client()
    .from('profiles')
    .update(patch)
    .eq('id', userId)
    .select()
    .single()
  if (error) throw error
  return data as Profile
}

/* ---------------- Projects ---------------- */

export async function listProjects(userId: string): Promise<Project[]> {
  const { data, error } = await client()
    .from('projects')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as Project[]
}

export async function getProject(id: string): Promise<Project | null> {
  const { data, error } = await client()
    .from('projects')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data as Project | null
}

export async function createProject(
  userId: string,
  input: ProjectInput,
): Promise<Project> {
  const { data, error } = await client()
    .from('projects')
    .insert({
      user_id: userId,
      name: input.name,
      description: input.description ?? null,
      model_url: input.model_url ?? null,
      configuration: input.configuration ?? {},
      is_public: input.is_public ?? false,
    })
    .select()
    .single()
  if (error) throw error
  return data as Project
}

export async function updateProject(
  id: string,
  patch: Partial<ProjectInput> & { thumbnail_url?: string | null },
): Promise<Project> {
  const { data, error } = await client()
    .from('projects')
    .update(patch)
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data as Project
}

/** Thrown when an autosave loses a race — the row changed since we read it. */
export class ProjectConflictError extends Error {
  constructor() {
    super('project was modified elsewhere')
    this.name = 'ProjectConflictError'
  }
}

/**
 * Optimistic-concurrency update: only writes if `updated_at` still matches
 * what the client last saw. Prevents silent last-writer-wins clobbering
 * when the same project is open in two tabs/devices.
 */
export async function updateProjectIfVersion(
  id: string,
  patch: Partial<ProjectInput> & { thumbnail_url?: string | null },
  seenUpdatedAt: string,
): Promise<Project> {
  const { data, error } = await client()
    .from('projects')
    .update(patch)
    .eq('id', id)
    .eq('updated_at', seenUpdatedAt)
    .select()
  if (error) throw error
  if (!data || data.length === 0) throw new ProjectConflictError()
  return data[0] as Project
}

export async function deleteProject(id: string): Promise<void> {
  const { error } = await client().from('projects').delete().eq('id', id)
  if (error) throw error
}

/** Clone a project — same model + configuration under a new row. */
export async function duplicateProject(
  userId: string,
  source: Project,
): Promise<Project> {
  return createProject(userId, {
    name: `${source.name} copy`,
    description: source.description ?? undefined,
    model_url: source.model_url,
    configuration: source.configuration,
  })
}

/* ---------------- Sharing / members ---------------- */

export async function listMembers(projectId: string): Promise<ProjectMember[]> {
  const { data, error } = await client()
    .from('project_members')
    .select('*')
    .eq('project_id', projectId)
  if (error) throw error
  return (data ?? []) as ProjectMember[]
}

export async function addMember(
  projectId: string,
  userId: string,
  role: MemberRole,
): Promise<void> {
  const { error } = await client()
    .from('project_members')
    .upsert({ project_id: projectId, user_id: userId, role })
  if (error) throw error
}

export async function updateMemberRole(
  projectId: string,
  userId: string,
  role: MemberRole,
): Promise<void> {
  const { error } = await client()
    .from('project_members')
    .update({ role })
    .eq('project_id', projectId)
    .eq('user_id', userId)
  if (error) throw error
}

export async function removeMember(projectId: string, userId: string): Promise<void> {
  const { error } = await client()
    .from('project_members')
    .delete()
    .eq('project_id', projectId)
    .eq('user_id', userId)
  if (error) throw error
}

/** Resolve a username to a user id for collaborator invites. */
export async function findUserIdByUsername(username: string): Promise<string | null> {
  const { data, error } = await client()
    .from('profiles')
    .select('id')
    .ilike('username', username.trim())
    .maybeSingle()
  if (error) throw error
  return (data as { id: string } | null)?.id ?? null
}

/** Fetch a project the caller can see (owner, member, or public). */
export async function getSharedProject(id: string): Promise<Project | null> {
  return getProject(id)
}

/* ---------------- Account ---------------- */

/** Permanently delete the caller's account (auth.users row + cascades). */
export async function deleteOwnAccount(): Promise<void> {
  const { error } = await client().rpc('delete_own_account')
  if (error) throw error
}
