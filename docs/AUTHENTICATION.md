# Authentication — VEXORA

## Flow

```
/auth ──click──> supabase.auth.signInWithOAuth({ provider: 'google' })
   │                  │
   │                  └─> Google consent ──> Supabase callback
   │                                            │
   └──<── session JWT <── /auth?code=... <───────┘
        │
        ├─ ensureProfile(user)   // SELECT, INSERT if missing (race-safe)
        │
        ├─ onboarded_at == null ──> /onboarding ──> updateProfile ──> /studio
        │
        └─ onboarded_at != null ──> /studio
```

## Session lifecycle

- **Creation**: OAuth redirect; Supabase stores the session (localStorage
  by default in supabase-js v2).
- **Restoration**: `useAuth` calls `getSession()` on mount, then subscribes
  to `onAuthStateChange` — refresh-safe.
- **Expiry/revocation**: Supabase auto-refreshes; on failure `user` becomes
  `null` → `RequireAuth` redirects to `/auth`. No manual token handling.
- **Sign-out**: `supabase.auth.signOut()` + local cleanup (config store
  persisted state, blob URLs) + navigate to `/`.

## Identity rules

- `auth.users.id` (UUID) is the only identity. `user_id` columns are
  written by the client **only at insert** and immediately constrained by
  RLS `WITH CHECK (user_id = auth.uid())` — a forged value fails the
  policy, not just the UI.
- Profile creation is idempotent: `ensureProfile` SELECTs first, INSERTs
  on miss, and re-SELECTs on conflict (double-submit / multi-tab safe).

## Redirect safety

- OAuth `redirectTo` is always `${origin}/auth` — never a user-supplied URL.
- Post-login destination is chosen server-trusted logic (profile state),
  not query params, so open-redirect via `?next=` is not possible.

## Configuration

Required env (gitignored `.env`, placeholders in `.env.example`):

```
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...   # publishable key only
```

Never put the `service_role` key in `VITE_*` vars or client code.
Supabase dashboard must allow `http://localhost:5173` (dev) and the
production origin under Authentication → URL Configuration.
