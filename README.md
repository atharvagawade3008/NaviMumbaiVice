# Navi Mumbai Vice

Desktop-browser, district-based open-world driving game grounded in Navi Mumbai geography.

## Stack

- React 19 + TypeScript 6 (strict) + Vite
- Three.js (dedicated game runtime)
- Rapier 3D (`@dimforge/rapier3d-compat`)
- Zod for manifest and chunk payload validation
- Zustand for UI state
- Vitest for unit and regression tests
- ESLint + Prettier

## Prerequisites

- Node.js 20+ (verified on Node 24)
- npm 10+

## Getting Started

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start Vite development server
- `npm run build` — Typecheck (`tsc -b`) and build production bundle
- `npm run preview` — Preview production build locally
- `npm run typecheck` — Run TypeScript typechecking
- `npm run lint` — Run ESLint
- `npm run format` — Format files with Prettier
- `npm run format:check` — Check formatting with Prettier
- `npm test` — Run Vitest test suite once
- `npm run test:watch` — Run Vitest in watch mode
- `npm run validate:assets` — Validate asset & district manifests, byte counts, SHA-256 hashes, and GLB files

## Current Scope & Limitations (Phase 1.1)

**Implemented:**

- Dedicated Three.js + Rapier 3D runtime with 60 Hz fixed-step simulation loop.
- OSM road centreline-based Nerul test area (`src/data/nerul-sample/nerul-osm-sample.json`), procedural pavements, merged procedural buildings with LOD, simplified AABB building colliders, and flat ground.
- Playable sedan (`nerul_sedan01.glb`) with 4-wheel raycast suspension, acceleration, braking, reverse, steering, handbrake, and reset.
- Third-person chase camera (with Rapier raycast obstruction avoidance) and first-person cockpit camera (with clamped mouse look).
- SHA-256 and byte-size integrity verification in `AssetRegistry`, Zod chunk payload validation, and `npm run validate:assets`.

**Not yet implemented (deferred to Phase 2+):**

- Accurate terrain/DEM elevation (currently flat 0 m ground).
- Full lane and curb geometry (OSM centrelines only).
- Multi-chunk / multi-district streaming across Nerul, Seawoods, and CBD Belapur.
- Traffic AI and pedestrian AI.

## Documentation

- Phase 0 baseline & specs: `docs/phase-0/`
- Phase 1.1 hardening report: `docs/phase-1.1/PHASE_1_1_IMPLEMENTATION_REPORT.md`
- Nerul OSM data quality report: `src/data/nerul-sample/DATA_QUALITY_REPORT.md`
