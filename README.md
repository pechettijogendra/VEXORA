# VEXORA Studio

**An open-source 3D product creation and customization studio for designers
and developers.**

Customize. Visualize. Configure. Share.

VEXORA is a Three.js-native editor for building product configurator
experiences — GLB-first model workflows, deep material/lighting/environment
controls, reusable configuration logic, and embeddable share links. MIT
licensed, TypeScript-first, built to be forked and extended.

![Status](https://img.shields.io/badge/status-v1.0.0-orange)
![License](https://img.shields.io/badge/license-MIT-green)

---

## Positioning

VEXORA differentiates on six axes:

1. **Open-source and developer-friendly** — MIT-licensed React + Three.js
   codebase with clean separation between UI state (Zustand) and the WebGL
   scene.
2. **Three.js-based extensible editor** — every studio (materials, lighting,
   textures, camera, export) is a composable module inside one viewport.
3. **GLB-first secure model workflow** — deep binary validation before
   render, private storage buckets, Postgres RLS, signed URLs, rate limits.
4. **Advanced material, lighting and environment controls** — per-slot PBR
   sliders, texture maps, lighting rigs, procedural IBL and real HDRIs.
5. **Reusable product configurator engine** — variants, material presets,
   saved views and portable JSON configs that persist per project.
6. **Embeddable product experiences** — public read-only `/share/:id` links
   render any project as a live 3D experience without an account.

---

## Features

### Editor

- **GLB/GLTF import** — drag-and-drop or file picker, 50 MB cap, deep
  structural validation (magic bytes, chunk walk, external-URI rejection)
- **Scene hierarchy** — real GLB node tree with expand/collapse, per-node
  hide/show and click-to-focus camera
- **3D transform gizmo** — Blender-style move / rotate / scale handles on
  the selected node, committed as a single undo step
- **Transform studio** — per-node position / rotation / scale with clamped
  numeric inputs
- **Keyframe animation** — capture per-node transform keys on a timeline,
  scrub and play interpolated motion; keys persist per project
- **Multi-model scenes** — compose products from up to 5 GLBs in one scene
  with merged hierarchy and per-model material slots
- **Asset library** — private GLB storage, search, reuse across projects
- **Free model browser** — ~40 curated CC0 Khronos glTF sample models with
  real thumbnails and file-size badges

### Material, Lighting & Environment

- **Material studio** — per-slot color (HEX/RGB/history/apply-all), five
  finish presets, roughness / metalness / opacity / emissive sliders
- **Texture studio** — per-slot COLOR / ROUGHNESS / METALNESS / NORMAL / AO
  maps; upload your own or pull CC0 sets from the built-in ambientCG library
- **Lighting studio** — 6 presets + independently tunable key / fill / rim
  lights (power, color, position) plus **custom point & spot lights** the
  user places with power, color, position, aim target, cone angle and
  penumbra
- **Environment studio** — 4 backdrops, fog, shadows, quality tiers,
  procedural IBL (RoomEnvironment) and real 1K HDRIs from Poly Haven
- **Color history, material presets and product variants** — reusable looks
  saved per project
- **Collapsible material sections** — BASE COLOR / FINISH / SURFACE /
  TEXTURES grouped in expandable panels with finish preview chips

### Camera, Export & Automation

- **7 camera presets** + user-saved views with smooth GSAP transitions +
  **FRAME** auto-fit of the scene bounding box
- **PNG export** — HD / 2K / 4K / 8K presets; outputs above ~6 MP render
  **tiled** (camera view offsets + 2K tiles) so integrated GPUs never
  allocate one huge framebuffer, with live tile progress
- **Background render queue** — enqueue views at any resolution and keep
  editing; jobs render sequentially, auto-download, and show per-job
  status. All renders serialize through a lock so jobs never fight over
  the WebGL state
- **Video export** — turntable / animation recorder → MP4 (avc1) with
  WebM fallback, up to 30 s
- **JSON config export/import** (Zod-validated)
- **Batch render** — all presets + saved views → single ZIP of PNGs
- **Command palette** — `Ctrl+K` fuzzy search over ~30 editor actions
- **Resizable, collapsible side panels** — dimensions persist per device
- **Fullscreen viewport** + live perf badge (FPS, scene triangles, mesh
  count via scene traversal)
- **Full undo/redo** — 50-step history covering every editor control
- **Autosave** with dirty/saving/saved/error states and optimistic
  concurrency conflict detection

### Platform

- **Auth** — Google sign-in, onboarding, profiles, avatars
- **Workspace** — projects dashboard with search, sort, duplicate, real
  thumbnails
- **Sharing** — public `/share/:id` links + editor/viewer collaborators
- **Security** — RLS on every table, private storage prefixes, DB-enforced
  rate limits, signed-URL refresh for long sessions
- **Free CC0 libraries** — ambientCG textures, Poly Haven HDRIs and
  Khronos glTF models in one tabbed browser, no API keys

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | React 19 + TypeScript |
| Build | Vite 8 |
| 3D engine | Three.js, React Three Fiber, Drei |
| State | Zustand (with persist middleware) |
| Backend | Supabase (Auth, Postgres + RLS, Storage) |
| Animation | GSAP + ScrollTrigger, anime.js, Lenis |
| Styling | CSS custom properties, no UI framework |
| Validation | Zod 4 |
| Tests | Vitest (`npm test`) |
| Lint / types | oxlint, TypeScript strict |

### Languages

- **TypeScript** — all application code
- **TSX** — React components
- **CSS** — design tokens and layout
- **GLB/GLTF** — 3D asset format
- **SQL** — migrations in `supabase/migrations/`
- **JSON** — portable configuration format

---

## Design System

**Identity:** Industrial Minimalism × Editorial Luxury — large typography,
generous whitespace, matte surfaces, precise 1px borders, structured grids.

| Token | Hex | Usage |
| --- | --- | --- |
| Carbon | `#111311` | Navigation, footer |
| Studio dark | `#0a0b0d`–`#1a1c22` | Workshop panels, viewport, toolbars |
| Ivory | `#F5F5F0` | Workspace, panels, cards, page background |
| Lime | `#A5D66F` | Active buttons, selected swatches, highlights — used sparingly (~5%) |
| Stone | `#898D88` | Secondary labels, disabled controls, metadata |

The workshop uses a dedicated near-black theme (`#0a0b0d` body, `#1a1c22`
panels) with light-alpha borders so controls stay legible against the
viewport — separate from the light editorial landing pages.

**Typography**

- Headings: **Space Grotesk**
- Body: **Inter**
- Technical labels / data: **JetBrains Mono**

---

## Project Structure

```
public/
  models/            Sample GLB assets (boom-box.glb, coffee-mug.glb)
  favicon.svg        VEXORA V-mark

src/
  components/        Landing sections + StudioMock editor + ModelLoader
  pages/             Auth, editor, share, studio dashboard, legal
  hooks/             useAuth, useLenis, useParallax, useThumbnails
  lib/               supabase, db, assets, freeAssets, freeModels,
                     configSchema, modelValidation, gsap
  store/
    configStore.ts   Editor state: look, surface, lighting, transforms,
                     textures, variants, presets, views, undo history

supabase/
  migrations/        0001–0006 schema, RLS, rate limits, sharing
  functions/         scan-upload Edge Function (optional AV-style gate)
  tests/             rls_verification.sql
```

**Architecture note:** UI state lives in Zustand, completely separate from
the Three.js scene. Material edits tween live THREE.js objects via refs —
the store never touches WebGL directly. Config is persisted per project in
Postgres and mirrored to `localStorage` for offline resilience.

---

## Installation

### Requirements

- **Node.js** ≥ 20 (developed on Node 26)
- **npm** ≥ 10
- A modern browser with **WebGL2** support
- A [Supabase](https://supabase.com) project for auth/workspace features
  (the editor works without one in demo mode)

### Setup

```bash
git clone https://github.com/pechettijogendra/VEXORA.git
cd VEXORA
npm install
cp .env.example .env   # fill in your Supabase URL + anon key
npm run dev
```

Open **http://localhost:5173**.

Apply the SQL migrations in `supabase/migrations/` (0001 → 0006) in the
Supabase SQL editor, in order.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start dev server with HMR |
| `npm run build` | TypeScript check + production build → `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Lint with oxlint |
| `npm test` | Vitest suite (schema, model validation, rate limits) |

---

## Usage

1. **Sign in** (Google) → onboarding → Studio dashboard.
2. **New project** → the editor opens with the sample model.
3. Import GLBs via drag-and-drop, **LOAD GLB**, **MY ASSETS**, or **+ MODEL**
   for multi-model scenes.
4. Edit materials, textures, lighting (rig + custom lights), environment,
   transforms, keyframes — everything autosaves and is undoable.
5. **Ctrl+K** for actions, **SHARE** for public links and collaborators;
   **BATCH** / **TURNTABLE** / **PNG 4×** / **MP4** for deliverables.

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/Cmd + S` | Save project (editor) / export JSON (landing) |
| `Ctrl/Cmd + K` | Command palette — search & run editor actions |
| `Ctrl/Cmd + Z` / `Ctrl/Cmd + Y` | Undo / redo |
| `F` | Frame default camera |
| `R` | Reset configuration |
| `L-DRAG` / `R-DRAG` / `WHEEL` | Orbit / pan / zoom in viewport |

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for setup, conventions and the PR
process. Please read [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) and
[SECURITY.md](./SECURITY.md) before participating.

Good first issues: new camera presets, material preset packs, mobile
controls, GLB loading error states, additional sample products, embeddable
configurator widget.

---

## License

[MIT](./LICENSE) © 2026 VEXORA.

The license covers the source code only. 3D models in `public/models/` are
third-party sample assets (three.js examples, MIT) included for demo
purposes. ambientCG textures and Poly Haven HDRIs are CC0. Fonts (Space
Grotesk, Inter, JetBrains Mono) are used under their respective open
licenses.

---

**VEXORA** — Design in three dimensions.
