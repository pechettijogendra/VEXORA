-- VEXORA — security hardening: private assets bucket, storage RLS,
-- self-service account deletion.
--
-- Storage layout convention: every object path MUST start with the
-- owner's auth.users.id as the first folder segment, e.g.
--   {user_id}/config-123.json
--   {user_id}/thumbs/{project_id}.png
-- Policies below enforce that prefix == auth.uid().

-- 1. Private assets bucket for project thumbnails (created via SQL so no
--    dashboard step is required; safe to re-run).
insert into storage.buckets (id, name, public)
values ('vexora-assets', 'vexora-assets', false)
on conflict (id) do nothing;

-- 2. Storage RLS — users can only touch objects under their own prefix.
drop policy if exists "configs_own_prefix" on storage.objects;
create policy "configs_own_prefix" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'vexora-configs'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'vexora-configs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "assets_own_prefix" on storage.objects;
create policy "assets_own_prefix" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'vexora-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'vexora-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 3. Account deletion — security definer so the user can delete their
--    own auth.users row (cascades to profiles + projects via FK), and
--    removes every storage object under their prefix first.
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  delete from storage.objects
  where bucket_id in ('vexora-configs', 'vexora-assets')
    and (storage.foldername(name))[1] = uid::text;

  -- auth.users delete cascades: profiles, projects (on delete cascade)
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
