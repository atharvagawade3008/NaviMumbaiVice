# Phase 2 Performance Report

## 1. Optimization Architecture Implemented

- **Geometry Merging:** Per-chunk road asphalt, pavements, footpaths, and warm/cool building extrusions are merged into single `BufferGeometry` draw calls per material rather than emitting per-building or per-segment meshes.
- **Instancing:** Roadside trees (`trunks` + `canopies`), streetlight poles, roadside bollards (`nerul_bollard01.glb`), and AI traffic vehicles (`TrafficManager`) each render via `THREE.InstancedMesh`.
- **LOD & Culling:** Building groups per chunk use `THREE.LOD` (detail up to `750 m` on medium/high, `500 m` on low).
- **Shared Materials & Textures:** `WorldStreamManager` allocates one shared `TerrainSampler` material, one `RoadMaterials` set, and one `BuildingMaterials` set across all active chunks, disposing only chunk-local geometries and Rapier rigid bodies on chunk unload.
- **Quality Scaling:** `low` / `medium` / `high` presets scale pixel ratio, shadow map resolution, far plane, terrain segment density (`14` vs `22`), LOD distance (`500 m` vs `750 m`), and AI traffic density (`6` / `12` / `20` vehicles).

## 2. Measurement Status

- **Automated Build & Tests:** Verified on Windows (Node `v24.14.0`):
  - `npm test`: 13 test files, 49 tests passed (`3.32 s`).
  - `npm run build`: `dist/assets/index-Be0SV-16.js` (`6,507.71 kB` / `2,305.19 kB` gzipped, `747 ms`).
- **Live Browser Telemetry:** The automated Chrome browser verifier hit an upstream `RESOURCE_EXHAUSTED (429)` quota error before returning telemetry for the Phase 2 multi-chunk scene. Run `npm run dev` and open `http://localhost:5173/` in Chrome to record live Phase 2 FPS, frame-time p95, draw calls, and triangle counts on target hardware.
