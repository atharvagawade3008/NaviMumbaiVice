# Phase 2 & 2.1 Performance Report

## 1. Optimization Architecture

- **Genuine On-Demand Chunk Streaming:** Geographical road and building datasets (`22–98 KB` per chunk) are fetched on demand from `public/districts/nerul/chunks/` instead of statically bundled into the application entry JS.
- **Code Splitting (Rolldown `codeSplitting.groups`):** Split `three` (`vendor-three`), `@dimforge/rapier3d-compat` (`vendor-rapier`), and React/Zustand/Zod (`vendor-app`) into dedicated vendor chunks.
- **Geometry Merging & Instancing:** Per-chunk road ribbons, sidewalks, and warm/cool building extrusions are merged into single `BufferGeometry` meshes; trees, streetlights, bollards, and AI traffic each render via `THREE.InstancedMesh`.
- **LOD & Shared Materials:** Building groups use `THREE.LOD` (`750 m` on medium/high, `500 m` on low) and share one `TerrainSampler` material, one `RoadMaterials` set, and one `BuildingMaterials` set across all active chunks.

## 2. Production Bundle-Size Comparison

| Metric | Phase 2 Baseline | Phase 2.1 Optimized | Change |
| --- | ---: | ---: | ---: |
| Main Entry JS (`index-*.js`) | `6,507.71 kB` (`2,305.19 kB` gz) | `65.67 kB` (`21.01 kB` gz) | **-99.0%** entry size |
| `vendor-app` JS | — | `305.19 kB` (`92.26 kB` gz) | Split |
| `vendor-three` JS | — | `646.52 kB` (`162.34 kB` gz) | Split |
| `vendor-rapier` JS | — | `4,332.61 kB` (`1,669.05 kB` gz) | Split |
| Total JS Across All Chunks | `6,507.71 kB` (`2,305.19 kB` gz) | `5,350.58 kB` (`1,944.97 kB` gz) | **-17.8%** (-1,157 kB) |

## 3. Measured Chrome Telemetry (Phase 2.1, `MEDIUM` Preset)

- **Environment:** Windows desktop, Google Chrome (via Chrome DevTools), `http://localhost:5173/`
- **FPS:** `60`
- **Frame Time:** `16.70 ms` (`16.80 ms` p95)
- **Physics Step Time:** `1.400 ms`
- **Draw Calls:** `98`
- **Triangles:** `89,638`
- **Active Chunks:** `9`
- **Loaded Asset Bytes:** `18,852` (SHA-256 verified `nerul_sedan01.glb` + `nerul_bollard01.glb`)
