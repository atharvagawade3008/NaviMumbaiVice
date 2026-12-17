# Phase 2.1 Audit & Remediation Plan

**Baseline Commit:** `772c65f2e4e098dffe9b2b3ddab8dabe2ae38ee5`

## 1. Audit Findings

1. **Non-Geographical Chunk Payloads (`public/districts/nerul/chunks/*.json`, `WorldStreamManager.ts`):**
   - Each of the 9 chunk JSON files (`188–200` bytes) currently holds only `{ chunkId, districtId, roadCount, buildingCount, notes }`.
   - `WorldStreamManager.ts` and `NaviMumbaiRuntime.ts` statically import `src/data/nerul-sample/nerul-osm-sample.json` (~1.1 MB) into the main application bundle, so every chunk builds geometry from the global dataset instead of its own payload.
2. **Missing Runtime Byte-Size & SHA-256 Verification on Chunk Fetch (`WorldStreamManager.ts`, `ChunkLifecycle.ts`):**
   - `BasicChunkRuntime` validates the Zod schema (`ChunkPayloadSchema`) and supports `AbortController` cancellation, but `defaultFetcher` parses JSON directly without verifying actual downloaded `byteLength` or `SHA-256` against `ChunkManifestRef.contentHash` and `estimatedBytes`.
3. **Oversized Production Bundle (`dist/assets/index-*.js`):**
   - Currently `6,507.71 kB` uncompressed (`2,305.19 kB` gzipped) because `nerul-osm-sample.json` is statically bundled and Three.js / Rapier / React are in a single entry chunk.
   - Target: Reduce the main entry JS chunk by at least **20%+** uncompressed (removing ~1.1 MB static OSM JSON + splitting `three` and `rapier` vendor chunks).
4. **Traffic & Chunk Streaming Decoupling (`TrafficManager.ts`, `NaviMumbaiRuntime.ts`):**
   - `NaviMumbaiRuntime` currently builds a single static `RoadGraph` at startup and spawns traffic once in `[-300, 300]`.
   - `TrafficManager` does not dynamically register/unregister chunk road segments or spawn/cleanup per activated/unloaded chunk.
5. **Outdated Documentation:**
   - `README.md` still lists Phase 2 features (DEM terrain, multi-chunk streaming, traffic AI) under "Not yet implemented".

## 2. Remediation Plan (M1–M6)

- **M1 — Genuine Geographical Chunk Data:** Update `tools/district-packager/buildNerulChunks.ts` to partition `nerul-osm-sample.json` into 9 self-contained chunk JSON files with `roads`, `buildings`, and `spawnCandidate`, clipping/assigning roads and buildings cleanly without duplicating buildings across chunk boundaries. Update `ChunkPayloadSchema` and `WorldStreamManager` to build geometry exclusively from `chunk.runtime.getPayload()`.
- **M2 — Runtime Data Integrity:** Update `BasicChunkRuntime` / `WorldStreamManager` fetcher to read `ArrayBuffer`, verify `byteLength === ref.estimatedBytes`, compute Web Crypto `SHA-256` and compare against `ref.contentHash`, reject mismatches before JSON parsing, and preserve `AbortController` cancellation and retry safety.
- **M3 — Bundle Optimization:** Remove static `nerul-osm-sample.json` imports from `NaviMumbaiRuntime.ts` and `WorldStreamManager.ts`, add `nerul-spawn.json` (or read spawn from initial chunk payload), and configure Vite `manualChunks` (`three`, `rapier`, `react-vendor`). Measure and record before/after sizes.
- **M4 — Traffic & Streaming Integration:** Upgrade `RoadGraph` to support adding/removing chunk road edges (`addChunkRoads`, `removeChunkRoads`), and hook `WorldStreamManager` chunk activation/unloading callbacks into `TrafficManager` (`onChunkActivated`, `onChunkUnloaded`) so traffic spawns in newly activated chunks, preserves agents in active chunks, avoids duplicates, and cleans up unloaded chunks.
- **M5 — Resource Management:** Audit `AssetRegistry`, `GLTF` clones, chunk geometries, shared materials, Rapier rigid bodies, and `InstancedMesh` disposal; add regression tests for chunk-unload resource cleanup.
- **M6 — Documentation & Browser Verification:** Update `README.md`, `DATA_QUALITY_REPORT.md`, and `docs/phase-2/*`, run the full verification suite (`typecheck`, `lint`, `format:check`, `test`, `validate:assets`, `build`), execute a real Chrome browser smoke test across chunk boundaries, and produce `docs/phase-2.1/PHASE_2_1_IMPLEMENTATION_REPORT.md`.
