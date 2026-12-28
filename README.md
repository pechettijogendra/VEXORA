# VEXORA Studio

**Open-source 3D product configurator** built with **Three.js**, **React** and **TypeScript**.

Customize. Visualize. Export.

VEXORA Studio lets developers, designers and businesses load GLB/GLTF product
models and give customers a premium, no-code customization experience —
materials, colors, components, camera presets and exportable configurations.

![Status](https://img.shields.io/badge/status-v0.5.0%20alpha-orange)
![License](https://img.shields.io/badge/license-MIT-green)

---

## Features

### 3D Viewer

- React Three Fiber + Drei powered WebGL viewport
- Orbit controls (rotate / zoom), auto-rotate, cinematic camera presets
  (FRONT / SIDE / TOP / ¾ VIEW) with GSAP camera tweens
- Real-time PBR rendering with contact shadows and cinematic fog
- Auto-framing: any loaded model is scaled and ground-rested automatically

### Product Customization

- **GLB/GLTF import** — drag-and-drop onto the viewport or use the file picker
- **Automatic material-slot detection** — traverses the model and turns every
  unique material into a selectable component (works with PBR, unlit and
  physical materials)
- **Color customization** — five-swatch palette plus custom colors, applied
  per-component with smooth GSAP transitions
- **Material finishes** — MATTE / SATIN / GLOSS presets that tween
  `roughness` and `metalness` live on the model
- **Component selection** — click any detected material slot to edit it
  independently

### Configuration System

- **JSON export/import** — every customization serializes to a portable
  `vexora-config.json` and loads back with one click
- **Undo / redo** — 50-step history stack, plus `Ctrl+Z` /
  `Ctrl+Shift+Z` / `Ctrl+Y` keyboard shortcuts
- **Reset** — one-click restore to defaults
- **Persistent state** — configuration survives page reloads via
  `localStorage` (Zustand persist middleware)

### Experience & Motion

- **Lenis** smooth scrolling synced with the GSAP ticker
- **GSAP + ScrollTrigger** — cinematic load reveals, scroll-scrubbed 3D
  rotation, parallax viewport, panel slide-ins
- **anime.js** split-text headline animation
- Scroll-triggered section reveals throughout

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | React 19 + TypeScript |
| Build | Vite 8 |
| 3D engine | Three.js, React Three Fiber, Drei |
| State | Zustand (with persist middleware) |
| Animation | GSAP + ScrollTrigger, anime.js, Lenis |
| Styling | CSS custom properties, no UI framework |
| Lint / types | oxlint, TypeScript strict |

### Languages

- **TypeScript** — all application code
- **TSX** — React components
- **CSS** — design tokens and layout
- **GLB/GLTF** — 3D asset format
- **JSON** — portable configuration format

---

## Design System

**Identity:** Industrial Minimalism × Editorial Luxury — large typography,
generous whitespace, matte surfaces, precise 1px borders, structured grids.

| Token | Hex | Usage |
| --- | --- | --- |
| Carbon | `#111311` | Navigation, footer, 3D viewports, primary buttons |
| Ivory | `#F5F5F0` | Workspace, panels, cards, page background |
| Lime | `#A5D66F` | Active buttons, selected swatches, highlights — used sparingly (~5%) |
| Stone | `#898D88` | Secondary labels, disabled controls, metadata |

**Typography**

- Headings: **Space Grotesk**
- Body: **Inter**
- Technical labels / data: **JetBrains Mono**

**Logo direction:** geometric V-shaped monogram (also reads as intersecting
3D surfaces) + `VEXORA` wordmark. SVG favicon included in `public/`.

---

## Project Structure

```
public/
  models/            Sample GLB assets (boom-box.glb, coffee-mug.glb)
  favicon.svg        VEXORA V-mark

src/
  components/
    Hero.tsx         Landing hero — headline animation + 3D viewport
    Nav.tsx          Carbon top navigation
    Marquee.tsx      Technical ticker strip
    Features.tsx     Engine feature cards (spotlight hover)
    StudioMock.tsx   Interactive configurator workspace
    ModelLoader.tsx  GLB loader + material-slot detection + auto-framing
    Scene.tsx        Default placeholder product scene
    Reveal.tsx       GSAP scroll-reveal wrapper
    SpotlightCard.tsx Cursor-tracking highlight card
    Footer.tsx       Editorial footer
  hooks/
    useLenis.ts      Lenis smooth scroll + GSAP ticker sync
    useParallax.ts   Scroll-driven parallax transforms
  lib/
    gsap.ts          GSAP + ScrollTrigger registration
  store/
    configStore.ts   Zustand store: config, history, model, slots
```

**Architecture note:** UI state lives in Zustand, completely separate from the
Three.js scene. Material edits tween live THREE.js objects via refs — the
store never touches WebGL directly.

---

## Installation

### Requirements

- **Node.js** ≥ 20 (developed on Node 26)
- **npm** ≥ 10
- A modern browser with **WebGL2** support
- ~500 MB free disk space for `node_modules`

No backend, database, or API keys required — fully client-side.

### Setup

```bash
git clone https://github.com/pechettijogendra/VEXORA.git
cd VEXORA
npm install
npm run dev
```

Open **http://localhost:5173**.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start dev server with HMR |
| `npm run build` | TypeScript check + production build → `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Lint with oxlint |

---

## Usage Examples

### Customize the demo product

1. Open the app and scroll to **THE STUDIO**.
2. The BoomBox model loads automatically — detected materials appear under
   **COMPONENTS**.
3. Select a component → pick a swatch → the material tweens live.
4. Switch **FINISH** presets to change roughness/metalness.
5. Use camera presets, then **EXPORT JSON** to save the configuration.

### Load your own model

- **Drag & drop** any `.glb`/`.gltf` file onto the 3D viewport, or
- Click **LOAD GLB** in the bottom toolbar.

The model is auto-framed, its materials are auto-detected as components, and
every edit applies to the selected slot.

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` or `Ctrl/Cmd + Y` | Redo |

### Configuration format

```json
{
  "product": "runner-001",
  "component": 0,
  "color": "#A5D66F",
  "finish": "SATIN",
  "view": "¾ VIEW",
  "exportedAt": "2026-12-29T00:00:00.000Z"
}
```

---

## Component Guide

| Component | Responsibility |
| --- | --- |
| `ModelLoader` | GLB fetch/parse, `SkeletonUtils` clone, bounding-box auto-fit, material-slot detection, registry build |
| `Scene` | Default placeholder product (rounded box + accent base + contact shadows) |
| `StudioMock` | Configurator UI: panels, swatches, finishes, camera bar, file I/O, dropzone |
| `CameraRig` | GSAP tweens of camera position + orbit target per preset |
| `Reveal` | IntersectionObserver + GSAP entrance animation for sections |
| `SpotlightCard` | Mouse-tracked radial highlight (React Bits–style) |
| `configStore` | Zustand state: snapshot fields, undo/redo stacks, model URL, slots, persistence |

### Material slot convention

For best results, name materials and meshes meaningfully in Blender
(e.g. `MF_Upper`, `MF_Sole`). VEXORA prettifies `MF_`-prefixed names into
component labels automatically; unnamed materials fall back to
`Material N`.

---

## Performance Notes

- Demand-friendly rendering; models are lazy-loaded via `Suspense`
- GLB assets are auto-scaled to a normalized bounding box
- Textures come from the GLB itself — keep source models optimized
  (Draco/meshopt compression, ≤2K textures recommended)
- Config state is persisted locally; nothing leaves the browser

---

## Roadmap

| Version | Scope |
| --- | --- |
| `v0.1.0` | ✅ Initial 3D viewer + branded shell |
| `v0.2.0` | ✅ Material customization (color + finish) |
| `v0.3.0` | ✅ Product configuration (store, undo/redo, JSON I/O) |
| `v0.5.0` | ✅ GLB model import + slot detection |
| `v0.6.0` | Screenshot/PNG export, environment & lighting picker |
| `v0.7.0` | Product presets, shareable config URLs |
| `v1.0.0` | Public open-source release |

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for setup, conventions and the PR
process. Please read [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) and
[SECURITY.md](./SECURITY.md) before participating.

Good first issues: new camera presets, material preset packs, mobile
controls, GLB loading error states, additional sample products.

---

## License

[MIT](./LICENSE) © 2026 VEXORA.

The license covers the source code only. 3D models in `public/models/` are
third-party sample assets (three.js examples, MIT) included for demo purposes
— see their upstream licenses before redistribution. Fonts (Space Grotesk,
Inter, JetBrains Mono) are used under their respective open licenses.

---

**VEXORA** — Design in three dimensions.
