-- VEXORA — public sharing + collaborator roles
-- Owner (projects.user_id) > editor > viewer via project_members.

alter table public.projects
  add column if not exists is_public boolean not null default false;

create index if not exists projects_public_idx
  on public.projects (id) where is_public;

-- Anyone (incl. anonymous) can read projects explicitly marked public.
drop policy if exists "projects_public_read" on public.projects;
create policy "projects_public_read" on public.projects
  for select using (is_public = true);

-- Collaborator memberships
create table if not exists public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'viewer' check (role in ('editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create index if not exists project_members_user_idx
  on public.project_members (user_id);

alter table public.project_members enable row level security;

-- Security-definer helpers so policies can check membership/ownership
-- without recursive RLS evaluation.
create or replace function public.project_role(pid uuid)
returns text
language sql stable security definer set search_path = public as $$
  select case
    when exists (
      select 1 from public.projects p
      where p.id = pid and p.user_id = auth.uid()
    ) then 'owner'
    else coalesce((
      select m.role from public.project_members m
      where m.project_id = pid and m.user_id = auth.uid()
      limit 1
    ), 'none')
  end
$$;

create or replace function public.is_project_member(pid uuid, min_role text default 'viewer')
returns boolean
language sql stable security definer set search_path = public as $$
  select public.project_role(pid) = 'owner'
      or (min_role = 'viewer' and public.project_role(pid) in ('viewer', 'editor'))
      or (min_role = 'editor' and public.project_role(pid) = 'editor')
$$;

-- Members can read projects shared with them (public projects already covered).
drop policy if exists "projects_select_shared" on public.projects;
create policy "projects_select_shared" on public.projects
  for select using (public.is_project_member(id, 'viewer'));

-- Editors (role=editor) can update shared projects, but cannot reassign
-- ownership — user_id must remain the original owner's id.
drop policy if exists "projects_update_editor" on public.projects;
create policy "projects_update_editor" on public.projects
  for update
  using (public.is_project_member(id, 'editor'))
  with check (
    public.is_project_member(id, 'editor')
    and user_id = (
      select p.user_id from public.projects p where p.id = projects.id
    )
  );

-- Members table: readable by project owner + the member themselves;
-- writable only by the project owner.
drop policy if exists "members_select" on public.project_members;
create policy "members_select" on public.project_members
  for select using (
    user_id = auth.uid()
    or public.project_role(project_id) = 'owner'
  );

drop policy if exists "members_insert" on public.project_members;
create policy "members_insert" on public.project_members
  for insert with check (public.project_role(project_id) = 'owner');

drop policy if exists "members_update" on public.project_members;
create policy "members_update" on public.project_members
  for update
  using (public.project_role(project_id) = 'owner')
  with check (public.project_role(project_id) = 'owner');

drop policy if exists "members_delete" on public.project_members;
create policy "members_delete" on public.project_members
  for delete using (public.project_role(project_id) = 'owner');

-- Authenticated users may look up other profiles (username → id) so
-- owners can invite collaborators by username. Still authenticated-only.
drop policy if exists "profiles_directory_read" on public.profiles;
create policy "profiles_directory_read" on public.profiles
  for select to authenticated using (true);
