# Database Policies — VEXORA

Schema and policies live in `supabase/migrations/0001_init.sql`.
Apply via Supabase Dashboard → SQL Editor (or `supabase db push`).

## Tables

### profiles

| Column | Notes |
|---|---|
| id | `uuid pk references auth.users(id) on delete cascade` |
| display_name / username / avatar_url | profile fields; `username` unique (case-insensitive index) |
| onboarded_at | `null` → first login routes to `/onboarding` |
| created_at / updated_at | `updated_at` via trigger |

Policies: SELECT/INSERT/UPDATE where `id = auth.uid()`. No DELETE policy —
profile rows die with the auth user via cascade.

### projects

| Column | Notes |
|---|---|
| id | `uuid pk default gen_random_uuid()` |
| user_id | `uuid not null references auth.users(id) on delete cascade` |
| name / description | display fields |
| thumbnail_url / model_url | asset references (private bucket paths when implemented) |
| configuration | `jsonb` — component/color/finish/view snapshot |
| created_at / updated_at | `updated_at` via trigger |

Policies (all scoped to `auth.uid()`):

- SELECT: `user_id = auth.uid()`
- INSERT: `WITH CHECK (user_id = auth.uid())`
- UPDATE: `USING` + `WITH CHECK` `user_id = auth.uid()`
- DELETE: `user_id = auth.uid()`

Indexes: `projects(user_id)`, `projects(updated_at desc)`.

## Rules enforced here

- Ownership is a database property, not a UI filter — RLS is the boundary.
- `user_id` is never UPDATEable to another user: UPDATE policies require
  the row to already belong to `auth.uid()` and the new row to keep it.
- Future tables (`project_assets`, `project_versions`, `activity_logs`)
  must ship with equivalent `auth.uid()` ownership policies in the same
  migration that creates them.
- Collaboration (owner/editor/viewer roles) requires a separate
  `project_members` table + role checks — never weaken these policies.
