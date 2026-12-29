# VEXORA STUDIO — PERMANENT ENGINEERING RULES

All developers and AI coding agents must follow these rules when working on VEXORA Studio.

## RULE 1 — PRESERVE EXISTING FUNCTIONALITY
- Inspect existing code before modifying it.
- Never replace working functionality unnecessarily.
- Preserve existing Three.js, React, Zustand and GSAP integrations.
- Avoid duplicate components and dependencies.
- Refactor incrementally.

## RULE 2 — SECURITY FIRST
- Supabase Auth is the authentication authority.
- Never expose service-role keys or secrets.
- Never trust frontend authentication state as an authorization boundary.
- Use Row Level Security for private database tables.
- Validate permissions on every sensitive operation.
- Never bypass RLS for convenience.

## RULE 3 — USER DATA ISOLATION
- Every private resource must have a verified owner.
- Users must only access their own private projects and assets.
- Never trust user_id supplied by frontend requests.
- Enforce ownership in database policies.
- Clear private client-side state on logout.

## RULE 4 — SAFE FILE HANDLING
- Treat every uploaded GLB, GLTF, image and JSON file as untrusted.
- Validate file types, size and contents.
- Never execute uploaded content.
- Restrict external asset references.
- Handle corrupted files safely.
- Prevent oversized uploads and resource exhaustion.

## RULE 5 — DATABASE INTEGRITY
- Use version-controlled database migrations.
- Add appropriate foreign keys and indexes.
- Use constraints to protect data integrity.
- Implement RLS for all private user tables.
- Never perform destructive database changes without reviewing their impact.

## RULE 6 — AUTHENTICATION UX
- Handle loading, success and failure states.
- Protect authenticated routes.
- Prevent redirect loops.
- Support session restoration.
- Handle expired sessions.
- Do not expose private user data during authentication transitions.

## RULE 7 — PERFORMANCE
- Keep the application efficient on integrated GPUs.
- Lazy-load large 3D assets.
- Dispose of Three.js resources.
- Avoid unnecessary React re-renders.
- Optimize GLB models and textures.
- Respect reduced-motion settings.

## RULE 8 — CODE QUALITY
- Use strict TypeScript.
- Prefer reusable components.
- Keep UI, business logic and 3D rendering responsibilities separated.
- Validate external and imported data.
- Avoid unnecessary dependencies.
- Handle errors explicitly.

## RULE 9 — GITHUB DISCIPLINE
- Never commit secrets or private customer assets.
- Write meaningful commit messages.
- Keep main branch stable.
- Run lint, type checks and production builds before merging.
- Review dependency security alerts.

## RULE 10 — CHANGE MANAGEMENT
Before implementing a feature:
1. Inspect related existing files.
2. Explain the intended changes.
3. Identify security and compatibility risks.
4. Implement the smallest appropriate change.
5. Run relevant tests.
6. Report modified files and test results.
Never claim a feature is complete without verifying it.

## RULE 11 — SECURITY REVIEW
For every feature involving authentication, storage, database access, file uploads or sharing:
- Review authorization.
- Review input validation.
- Review ownership.
- Review error handling.
- Review data exposure.
- Add appropriate tests.

## RULE 12 — NO SECURITY SHORTCUTS
Never disable authentication, RLS, validation or access controls to make a feature work.

If a security issue is discovered, explain it and fix it before proceeding with dependent functionality.
