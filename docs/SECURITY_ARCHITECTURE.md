# VEXORA Security Architecture

## Trust boundaries

| Layer | Trust level | Enforcement |
|---|---|---|
| React UI | Untrusted | Route guards, input validation, Zod schemas |
| Supabase Auth | Authority | JWT session, `auth.uid()` server-side |
| Postgres (RLS) | Security boundary | Row Level Security on every private table |
| Supabase Storage | Private by default | Private buckets, per-user path prefixes |
| Uploaded GLB/GLTF | Untrusted input | Size caps, magic-byte checks, no script execution |

## Authentication

- Google OAuth via `supabase.auth.signInWithOAuth` — the only sign-in path.
- Sessions persist via Supabase's built-in token storage; restored on reload.
- `RequireAuth` guards every `/studio/*` and `/editor/:id` route.
- `/auth` resolves the profile (`ensureProfile`) and redirects:
  first-time users (`onboarded_at IS NULL`) → `/onboarding`,
  returning users → `/studio`.
- OAuth errors surface via `error`/`error_description` query params.
- Sign-out clears the persisted `vexora-config` localStorage entry and
  revokes live `blob:` model URLs before ending the session.

## Database

- `profiles` — one row per `auth.users.id`; users can only read/insert/
  update their own row (`id = auth.uid()`).
- `projects` — `user_id` is set server-side from the session; all CRUD
  policies require `user_id = auth.uid()`. Clients never supply `user_id`
  for reads — ownership is re-verified in `EditorPage` before hydration.
- `updated_at` maintained by triggers, not client clocks.
- See `supabase/migrations/0001_init.sql` and `docs/DATABASE_POLICIES.md`.

## File handling

- GLB/GLTF drops: extension check + 50 MB cap + magic-byte validation
  (`glTF` header for binary GLB). Corrupt/mislabeled files are rejected
  before reaching Three.js loaders.
- JSON configs: 1 MB cap + Zod schema (`src/lib/configSchema.ts`) before
  touching the store — both for file imports and cloud downloads.
- `modelUrl` values are restricted to local (`/`) or `blob:` paths —
  remote URLs are rejected by the schema.
- Blob URLs are revoked when replaced or on sign-out.

## Implemented hardening

- **Rate limiting** — two layers: client-side token bucket
  (`src/lib/rateLimit.ts`) for UX, and database-enforced fixed-window
  counters (`rate_limits` table + `hit_rate_limit()` + triggers on
  project insert/delete and member insert, migration `0005`). Triggers
  cannot be bypassed by API clients.
- **Upload validation** — GLB container parsing (header, version, chunk
  walk, JSON chunk) and .gltf document validation in
  `src/lib/modelValidation.ts`; remote `uri` references and non-`data:`
  buffer/image URIs are rejected before Three.js sees the file.
- **Account deletion / export** — `delete_own_account()` Postgres
  function (security definer, deletes storage objects + cascades
  profiles/projects) exposed via Settings → Danger zone with
  type-to-confirm. Data export downloads profile + projects + local
  config as JSON.
- **Thumbnails** — `vexora-assets` private bucket (created by migration
  `0002_security.sql`), per-user storage RLS, 1-hour signed URLs via
  `useThumbnails`, canvas capture in the editor (THUMB button),
  thumbnail cleanup on project delete.
- **Sign-out hygiene** — `clearPersistedConfig()` wipes the persisted
  Zustand slice and revokes `blob:` URLs.

## Known gaps / roadmap

- Malware scanning — structural validation only; no AV engine. Consider
  a scanning pipeline for production uploads.
- Signed URLs expire after 1h — fine for session use; public share links
  mint fresh signed URLs per page load via the `assets_shared_read`
  storage policy (only objects referenced by `is_public` projects).
- No project sharing/roles yet (owner/editor/viewer is a future
  `project_members` table — do not weaken ownership policies).
