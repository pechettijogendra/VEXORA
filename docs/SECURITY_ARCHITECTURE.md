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

## Known gaps / roadmap

- No server-side rate limiting yet (Supabase Auth provides baseline
  protection; add Edge Functions for sensitive operations later).
- No malware scanning on uploads (consider ClamAV/S3 scanning pipeline).
- No account deletion / data export UI yet — required before public launch.
- Project thumbnails are placeholders; real thumbnails need the Storage
  bucket + signed URLs.
- GLTF external-resource restriction (textures/buffers referenced by URI)
  is not yet enforced — track for the upload pipeline.
