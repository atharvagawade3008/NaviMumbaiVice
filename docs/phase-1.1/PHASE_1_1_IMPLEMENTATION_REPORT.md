# Phase 1.1 Implementation Report — Hardening, Integrity & Lifecycle Reliability

## 1. Changes Made

- **Asset Integrity & Disposal (`src/game/core/AssetRegistry.ts`)**
  - Added genuine byte-size validation (`buffer.byteLength === entry.bytes`) and Web Crypto `SHA-256` verification (`computeSha256Hash`) before parsing any asset, using a single `fetch()` per asset.
  - Rejected placeholder all-zero hashes (`sha256:0000...`) at registration and verification time.
  - Added per-load `AbortController` and generation/epoch tracking so `disposeAll()` aborts in-flight fetches, disposes any GLTF scenes parsed after disposal, prevents stale `finally` handlers from deleting newer loads, and keeps `loadedAssetBytes` consistent.
  - Tracked `pendingRefCount` on concurrent in-flight loads so reference counts remain accurate across simultaneous callers.
- **Chunk Lifecycle & Payload Schema (`src/game/world/ChunkLifecycle.ts`, `src/game/world/ManifestSchemas.ts`)**
  - Added `ChunkPayloadSchema` matching the real `nerul-chunk-00.json` schema (`chunkId`, `districtId`, `roadCount`, `buildingCount`, `notes`).
  - Added internal `AbortController`, external `AbortSignal` forwarding, generation tracking, `ready -> dormant` transition, and safe retry after failure or disposal.
- **Real Manifest Hashes & Validator CLI (`public/districts/nerul/district.manifest.json`, `tools/asset-validator/validateAssets.ts`)**
  - Replaced the all-zero placeholder hash and `180` byte estimate on `nerul-chunk-00` with the real SHA-256 (`sha256:444b2555ae14985527fb924ea87370f5565a8bb7d7639de5cb8e2becdd6e6354`) and exact byte count (`191`).
  - Added `npm run validate:assets` (`tools/asset-validator/validateAssets.ts`) and wired it into `.github/workflows/ci.yml`.
- **Runtime Disposal Safety (`src/game/bootstrap/NaviMumbaiRuntime.ts`)**
  - Made `dispose()` idempotent (`if (this.status === "disposed") return;`) so scene and physics resources are disposed exactly once.
  - Guarded `window` access in `dispose()` so non-DOM test environments do not throw `ReferenceError`.
  - Wrapped `start()` in `try/catch` to dispose partial resources and set `error` state if startup fails.

## 2. Files Changed

- `src/game/core/AssetRegistry.ts`
- `src/game/world/ChunkLifecycle.ts`
- `src/game/world/ManifestSchemas.ts`
- `src/game/bootstrap/NaviMumbaiRuntime.ts`
- `public/districts/nerul/district.manifest.json`
- `tools/asset-validator/validateAssets.ts` (new)
- `package.json`
- `.github/workflows/ci.yml`
- `README.md`
- `tests/assetRegistry.test.ts`
- `tests/assetValidator.test.ts`
- `tests/manifestAndChunks.test.ts`
- `tests/vehiclePhysics.test.ts`
- `tests/cameraRig.test.ts`
- `tests/runtime.test.ts`

## 3. Bugs Discovered & Fixed

1. `AssetRegistry` did not verify downloaded byte lengths or SHA-256 hashes, and `disposeAll()` could allow late async fetches/parses to repopulate the cache.
2. `BasicChunkRuntime.dispose()` did not abort in-flight fetches or guard against late responses overwriting `"unloaded"` with `"ready"` or `"failed"`.
3. `public/districts/nerul/district.manifest.json` contained an all-zero placeholder `contentHash` and an inaccurate `estimatedBytes` (`180` vs actual `191`).
4. `NaviMumbaiRuntime.dispose()` threw `ReferenceError: window is not defined` when called in Node/non-DOM environments and lacked an idempotency guard for repeated `dispose()` calls.

## 4. Tests Added & Results

- Expanded from 24 tests across 9 files to **42 tests across 9 files**:
  - `tests/assetRegistry.test.ts` (6 tests): SHA-256/byte-size verification, tampered hash rejection, 404 & corrupt GLB rejection, concurrent load deduplication, refCount/release/disposeUnused, `disposeAll()` abort & late-completion safety, and real `nerul_bollard01.glb` verification.
  - `tests/manifestAndChunks.test.ts` (11 tests): `ChunkPayloadSchema`, `ready -> dormant`, invalid state transitions, pre/mid-download cancellation, late response after disposal, retry after failure.
  - `tests/assetValidator.test.ts` (4 tests): `validateAllAssets` passing on `public/` and failing on tampered/placeholder hashes.
  - `tests/vehiclePhysics.test.ts` (5 tests): ground settling stability, full driving/handbrake/reverse/steer cycle, building collider collision & recovery, and simulation determinism.
  - `tests/cameraRig.test.ts` (4 tests): chase/cockpit switching, look-delta clamping, and Rapier raycast obstruction avoidance.
  - `tests/runtime.test.ts` (7 tests): `InputSystem` blur/detach cleanup, `FixedStepLoop` pause/resume clock reset, and idempotent `NaviMumbaiRuntime.dispose()`.

## 5. Verification & Build Results

- `npm run typecheck`: passed
- `npm run lint`: passed (0 errors, 0 warnings)
- `npm run format:check`: passed
- `npm test`: passed (9 test files, 42 tests)
- `npm run validate:assets`: passed (2 shared assets, 1 district, 1 chunk)
- `npm run build`: passed (`tsc -b && vite build`)

## 6. Remaining Limitations & Next Milestone

- Flat 0 m ground plane (no DEM/terrain elevation yet).
- OSM road centrelines only (no full curb/lane polygon generation).
- Single sample chunk (`nerul-chunk-00`) rather than full multi-district streaming.
- Recommended next milestone: **Phase 2 — Full Nerul District Streaming, DEM Terrain & Traffic Graph**.
