-- VEXORA — extended profile fields collected at onboarding
-- and editable in profile settings.

alter table public.profiles
  add column if not exists job_title text,
  add column if not exists company text,
  add column if not exists bio text;
