-- VEXORA — extend shared-asset read to multi-model scenes and textures.
--
-- 0005's is_shared_asset_path() only matched the primary model_url.
-- Multi-model scenes store extra models as `asset:<path>` refs inside
-- configuration.extraModels[].ref, and Texture Studio stores maps as
-- `tex:<path>` refs inside configuration.slotTextures. Public viewers
-- need signed URLs for those too — same rule: only objects referenced
-- by a project whose is_public flag is currently true.

create or replace function public.is_shared_asset_path(objname text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.projects p
    where p.is_public
      and (
        p.model_url = 'asset:' || objname
        or exists (
          select 1
          from jsonb_array_elements(
            coalesce(p.configuration -> 'extraModels', '[]'::jsonb)
          ) m
          where m ->> 'ref' = 'asset:' || objname
        )
        or exists (
          select 1
          from jsonb_each(
            coalesce(p.configuration -> 'slotTextures', '{}'::jsonb)
          ) slot
          cross join lateral jsonb_each_text(slot.value) kv
          where kv.value = 'tex:' || objname
        )
      )
  )
$$;
