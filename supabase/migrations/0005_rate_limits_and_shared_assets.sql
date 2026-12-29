-- VEXORA — server-side rate limiting + shared-asset read for public projects

-- Fixed-window counters. No client access: RLS enabled with zero policies.
create table if not exists public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 0
);

alter table public.rate_limits enable row level security;

-- Atomically increments the counter for p_key; raises when over p_max
-- within the p_window_seconds window. Called by triggers below.
create or replace function public.hit_rate_limit(
  p_key text,
  p_max integer,
  p_window_seconds integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hits integer;
  v_start timestamptz;
begin
  insert into public.rate_limits (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update set
    hits = case
      when rate_limits.window_start < now() - make_interval(secs => p_window_seconds)
        then 1
      else rate_limits.hits + 1
    end,
    window_start = case
      when rate_limits.window_start < now() - make_interval(secs => p_window_seconds)
        then now()
      else rate_limits.window_start
    end
  returning hits, window_start into v_hits, v_start;

  if v_hits > p_max then
    raise exception 'rate limit exceeded for %', p_key
      using errcode = 'P0001';
  end if;
end;
$$;

-- Project creation: 30/min per user (generous for humans, blocks abuse).
create or replace function public.tg_projects_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.hit_rate_limit('project-create:' || auth.uid()::text, 30, 60);
  return new;
end;
$$;

drop trigger if exists projects_rate_limit on public.projects;
create trigger projects_rate_limit
  before insert on public.projects
  for each row execute function public.tg_projects_rate_limit();

-- Project deletion: 30/min per user.
create or replace function public.tg_projects_delete_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.hit_rate_limit('project-delete:' || auth.uid()::text, 30, 60);
  return old;
end;
$$;

drop trigger if exists projects_delete_rate_limit on public.projects;
create trigger projects_delete_rate_limit
  before delete on public.projects
  for each row execute function public.tg_projects_delete_rate_limit();

-- Collaborator invites: 20/min per owner.
create or replace function public.tg_members_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.hit_rate_limit('member-add:' || auth.uid()::text, 20, 60);
  return new;
end;
$$;

drop trigger if exists members_rate_limit on public.project_members;
create trigger members_rate_limit
  before insert on public.project_members
  for each row execute function public.tg_members_rate_limit();

-- Public share viewers must be able to fetch `asset:` models referenced by
-- is_public projects. Grants SELECT on storage.objects only for object
-- names that exactly match a public project's model_url suffix.
create or replace function public.is_shared_asset_path(objname text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.projects p
    where p.is_public
      and p.model_url = 'asset:' || objname
  )
$$;

drop policy if exists "assets_shared_read" on storage.objects;
create policy "assets_shared_read" on storage.objects
  for select using (
    bucket_id = 'vexora-assets'
    and public.is_shared_asset_path(name)
  );
