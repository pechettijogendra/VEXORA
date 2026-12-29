-- VEXORA — RLS / sharing / rate-limit verification
-- Run in the Supabase SQL Editor AFTER migrations 0001–0005.
-- Every check raises an exception on failure; success = "Success. No rows returned".

do $$
declare
  missing text[] := '{}';
  pol text;
begin
  -- ---- projects columns ----
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='projects' and column_name='is_public'
  ) then missing := array_append(missing, 'projects.is_public'); end if;

  -- ---- expected policies (0001 + 0004 + 0005) ----
  foreach pol in array array[
    'profiles_select_own','profiles_insert_own','profiles_update_own',
    'projects_select_own','projects_insert_own','projects_update_own','projects_delete_own',
    'projects_public_read','projects_select_shared','projects_update_editor',
    'members_select','members_insert','members_update','members_delete',
    'profiles_directory_read',
    'configs_own_prefix','assets_own_prefix','assets_shared_read'
  ] loop
    if not exists (
      select 1 from pg_policies
      where schemaname in ('public','storage') and policyname = pol
    ) then
      missing := array_append(missing, pol);
    end if;
  end loop;

  -- ---- tables + RLS enabled ----
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='project_members' and c.relrowsecurity
  ) then missing := array_append(missing, 'project_members(RLS)'); end if;

  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='rate_limits' and c.relrowsecurity
  ) then missing := array_append(missing, 'rate_limits(RLS)'); end if;

  -- ---- functions ----
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='project_role') then
    missing := array_append(missing, 'project_role()');
  end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='is_project_member') then
    missing := array_append(missing, 'is_project_member()');
  end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='hit_rate_limit') then
    missing := array_append(missing, 'hit_rate_limit()');
  end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='is_shared_asset_path') then
    missing := array_append(missing, 'is_shared_asset_path()');
  end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='delete_own_account') then
    missing := array_append(missing, 'delete_own_account()');
  end if;

  -- ---- rate-limit triggers ----
  if not exists (select 1 from pg_trigger where tgname='projects_rate_limit') then
    missing := array_append(missing, 'trigger:projects_rate_limit');
  end if;
  if not exists (select 1 from pg_trigger where tgname='projects_delete_rate_limit') then
    missing := array_append(missing, 'trigger:projects_delete_rate_limit');
  end if;
  if not exists (select 1 from pg_trigger where tgname='members_rate_limit') then
    missing := array_append(missing, 'trigger:members_rate_limit');
  end if;

  if array_length(missing, 1) > 0 then
    raise exception 'MISSING: %', array_to_string(missing, ', ');
  end if;
end $$;

-- Behavioral spot-check: hit_rate_limit must reject the 4th call within
-- a 3-per-minute window.
do $$
declare i int; blocked boolean := false;
begin
  for i in 1..4 loop
    begin
      perform public.hit_rate_limit('rls-selftest', 3, 60);
    exception when raise_exception then
      blocked := true;
    end;
  end loop;
  if not blocked then
    raise exception 'RATE LIMIT DID NOT FIRE';
  end if;
end $$;
