# Navi Mumbai Vice

Desktop-browser, district-based open-world driving game grounded in Navi Mumbai geography.

## Stack

- React 19 + TypeScript 6 (strict) + Vite (Rolldown code-splitting)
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

## Current Scope & Limitations (Phase 2.1)

**Implemented:**

- Dedicated Three.js + Rapier 3D runtime with 60 Hz fixed-step simulation loop.
- Copernicus DEM GLO-90 terrain (`TerrainSampler` + `TerrainBuilder`) with Rapier `heightfield` collision.
- Genuine multi-chunk Nerul streaming (`3 × 3` grid of 9 `500 m × 500 m` chunks in `public/districts/nerul/chunks/`) with SHA-256 & byte-size verification before JSON parsing.
- Classified OSM roads (`RoadBuilder`) with sidewalks/curbs and junction pads, terrain-seated procedural buildings (`BuildingBuilder`) with `THREE.LOD` and AABB colliders, and instanced trees, streetlights, and bollards (`PropBuilder`).
- Playable sedan (`nerul_sedan01.glb`) with 4-wheel raycast suspension, acceleration, braking, reverse, steering, handbrake, and reset.
- Third-person chase camera (with Rapier raycast obstruction avoidance) and first-person cockpit camera (with clamped mouse look).
- Foundational road-graph AI traffic (`RoadGraph` + `TrafficManager`) integrated with chunk activation and unloading.

**Not yet implemented (deferred to Phase 3+):**

- Full survey-grade curb/lane polygon geometry (currently OSM centrelines with procedural width/sidewalk extrusion).
- Multi-district transitions to Seawoods and CBD Belapur.
- Traffic-signal phases and pedestrian AI.
- Missions, economy, and audio synthesis.

## Documentation

- Phase 0 baseline & specs: `docs/phase-0/`
- Phase 1.1 hardening report: `docs/phase-1.1/PHASE_1_1_IMPLEMENTATION_REPORT.md`
- Phase 2 architecture, data sources & reports: `docs/phase-2/`
- Phase 2.1 audit, plan & report: `docs/phase-2.1/`
- Nerul OSM data quality report: `src/data/nerul-sample/DATA_QUALITY_REPORT.md`
