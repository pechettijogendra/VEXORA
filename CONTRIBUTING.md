# Contributing to VEXORA

Thanks for your interest in contributing. VEXORA is an open-source 3D product
configurator built with Three.js, React and TypeScript.

## Getting started

```bash
git clone https://github.com/pechettijogendra/VEXORA.git
cd VEXORA
npm install
npm run dev
```

## Project structure

```
src/
  components/   UI sections and viewer surfaces
  hooks/        Lenis, parallax and scroll utilities
  lib/          GSAP setup
  store/        Zustand configuration state
```

Keep UI components in `components/`, state in `store/`, and 3D plumbing
inside the Canvas where possible.

## Before submitting

```bash
npm run lint     # oxlint — must pass
npm run build    # typecheck + production build — must pass
```

## Conventions

- TypeScript strict mode; no `any` without a reason.
- Brand palette lives in `src/index.css` as CSS custom properties — reuse the
  tokens (`--carbon`, `--ivory`, `--lime`, `--stone`) instead of hardcoding
  colors.
- Lime (`#A5D66F`) is reserved for active/important interactions only.
- GSAP animations go through `src/lib/gsap.ts`; scroll reveals use the
  `Reveal` component.
- Commit messages follow conventional commits (`feat:`, `fix:`, `docs:`, ...).

## Submitting changes

1. Fork the repository and create a feature branch.
2. Keep pull requests focused — one feature or fix per PR.
3. Describe what changed and why in the PR description.
4. Link related issues.

## Reporting bugs

Open an issue with steps to reproduce, expected vs actual behavior, and your
browser/OS. For crashes, include the browser console output.
