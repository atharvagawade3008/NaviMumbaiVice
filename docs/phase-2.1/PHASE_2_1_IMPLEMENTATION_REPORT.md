# Phase 2.1 Implementation Report — Runtime Stabilization, Genuine Chunk Streaming & Performance Hardening

## 1. Changes Made

- **M1 — Genuine Geographical Chunk Data (`tools/district-packager/buildNerulChunks.ts`, `src/game/world/ManifestSchemas.ts`, `src/game/world/WorldStreamManager.ts`)**
  - Partitioned Nerul's 887 roads and 2,025 buildings into 9 self-contained chunk JSON files (`nerul-chunk-0-0.json` .. `nerul-chunk-2-2.json`) with `1,867` unique buildings assigned strictly by centroid without duplication.
  - Updated `ChunkPayloadSchema` to validate `roads` and `buildings` arrays.
  - Updated `WorldStreamManager` to build terrain, roads, buildings, and props exclusively from each chunk's own validated payload, and compute `getSpawnTransform()` from loaded chunk road data.
- **M2 — Runtime Data Integrity (`src/game/world/ChunkLifecycle.ts`)**
  - Added `httpChunkFetcher` and `fetchChunkBytes()` to `BasicChunkRuntime` so downloaded chunk `ArrayBuffer`s are verified against `estimatedBytes` and `SHA-256` (`contentHash`) via Web Crypto before JSON parsing, while preserving `AbortController` cancellation, generation guards, and retry safety.
- **M3 — Bundle Optimization (`vite.config.ts`, `src/game/bootstrap/NaviMumbaiRuntime.ts`)**
  - Removed all static imports of `src/data/nerul-sample/nerul-osm-sample.json` from `NaviMumbaiRuntime.ts` and `WorldStreamManager.ts`.
  - Configured Rolldown `codeSplitting.groups` in `vite.config.ts` (`vendor-three`, `vendor-rapier`, `vendor-app`).
- **M4 & M5 — Traffic & Resource Lifecycle Integration (`src/game/traffic/RoadGraph.ts`, `src/game/traffic/TrafficManager.ts`, `src/game/bootstrap/NaviMumbaiRuntime.ts`)**
  - Added `addChunkRoads(chunkId, roads)` and `removeChunkRoads(chunkId)` to `RoadGraph` so road edges are added/removed dynamically per streamed chunk.
  - Added `spawnInChunk(chunkId, bounds)` (with duplicate-edge prevention) and `cleanupForChunk(chunkId, remainingBounds)` to `TrafficManager`, wired to `WorldStreamManager` `onChunkActivated` and `onChunkUnloaded` callbacks.
- **M6 — Documentation & Verification**
  - Updated `README.md`, `src/data/nerul-sample/DATA_QUALITY_REPORT.md`, `docs/phase-2/PERFORMANCE_REPORT.md`, and created `docs/phase-2.1/PHASE_2_1_AUDIT_AND_PLAN.md` and this report.

## 2. Actual Chunk Data Sizes (`public/districts/nerul/chunks/`)

| Chunk File | Size (Bytes) |
| --- | ---: |
| `nerul-chunk-0-0.json` | 78,713 |
| `nerul-chunk-0-1.json` | 98,602 |
| `nerul-chunk-0-2.json` | 22,143 |
| `nerul-chunk-1-0.json` | 97,081 |
| `nerul-chunk-1-1.json` | 64,057 |
| `nerul-chunk-1-2.json` | 62,036 |
| `nerul-chunk-2-0.json` | 88,840 |
| `nerul-chunk-2-1.json` | 98,255 |
| `nerul-chunk-2-2.json` | 84,619 |

## 3. Bundle-Size Comparison

- **Before (Phase 2):** `index-*.js` = `6,507.71 kB` (`2,305.19 kB` gzipped).
- **After (Phase 2.1):**
  - `index-*.js` = **`65.67 kB`** (`21.01 kB` gzipped) — **99.0% reduction** in initial entry JS.
  - `vendor-app-*.js` = `305.19 kB` (`92.26 kB` gzipped)
  - `vendor-three-*.js` = `646.52 kB` (`162.34 kB` gzipped)
  - `vendor-rapier-*.js` = `4,332.61 kB` (`1,669.05 kB` gzipped)
  - Total JS = `5,350.58 kB` (`1,944.97 kB` gzipped).

## 4. Automated Test & Validation Results

- `npm run format:check` — passed
- `npm run typecheck` — passed
- `npm run lint` — passed (0 errors, 0 warnings)
- `npm test` — passed (**13 test files, 50 tests**)
- `npm run validate:assets` — passed (**2 shared assets, 1 district, 9 chunks**)
- `npm run build` — passed

## 5. Chrome Browser Smoke-Test & Performance Measurements

- **URL:** `http://localhost:5173/` (`MEDIUM` preset)
- **Console Errors:** **0** application console errors.
- **Telemetry:** **60 FPS**, **16.70 ms** frame (`16.80 ms` p95), **1.400 ms** physics, **98** draw calls, **89,638** triangles, **9** active chunks, **18,852** asset bytes.
- **Verified Flows:** Main menu → Start Game → Nerul DEM terrain, asphalt roads with lane markings/sidewalks, multi-story buildings, trees, streetlights, red sedan → `C` camera toggle (`Third Person` ↔ `Cockpit`) → `Reset (R)` → `Pause` → `Resume` → `Exit to Main Menu`.

## 6. Known Limitations & Recommended Next Milestone

- Continuous multi-chunk driving across chunk boundaries (`> 950 m`) is verified in unit tests (`tests/worldStreamManager.test.ts`) rather than sustained manual driving in the automated browser tool.
- Roads use OSM centrelines with procedural width/sidewalk extrusion rather than surveyed curb polygons; traffic vehicles do not yet model traffic-signal phases.
- **Recommended Next Milestone:** **Phase 3 — Seawoods Adjacent District & Inter-District Connections, Audio Synthesis, and Mission/Garage Foundations**.
