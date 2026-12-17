# Navi Mumbai Vice

Desktop-browser, district-based open-world driving game grounded in Navi Mumbai geography.

## Stack

- React + TypeScript (strict) + Vite
- Three.js (dedicated game runtime)
- Rapier 3D (`@dimforge/rapier3d-compat`)
- Zod for manifest and data validation
- Vitest for unit and integration tests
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
- `npm run test` — Run Vitest test suite once
- `npm run test:watch` — Run Vitest in watch mode

## Documentation

Phase 0 architecture and specifications live in `docs/phase-0/`:

- `docs/phase-0/README.md`
- `docs/phase-0/01_PRD.md`
- `docs/phase-0/02_HLD.md`
- `docs/phase-0/03_LLD.md`
- `docs/phase-0/04_ASSET_PIPELINE.md`
- `docs/phase-0/05_AI_AGENT_PLAYBOOK.md`
- `docs/phase-0/06_PHASE_0_EXECUTION_PLAN.md`
- `docs/phase-0/07_DECISION_LOG.md`
