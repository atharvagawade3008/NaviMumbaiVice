# Phase 2 Implementation Plan — Full Nerul District Streaming, DEM Terrain & Traffic Graph

## 1. Repository Audit Summary

- **Existing Core Systems (Reusable):**
  - `NaviMumbaiRuntime`: Dedicated Three.js + Rapier 3D runtime, 60 Hz `FixedStepLoop`, `SceneManager` (`staticLayer`, `dynamicLayer`, `debugLayer`).
  - `AssetRegistry`: Reference-counted, SHA-256 & byte-size verified loader with `AbortController` disposal safety.
  - `BasicChunkRuntime`: Hardened chunk state machine (`unloaded -> requested -> downloading -> validating -> parsing -> ready -> active -> dormant -> unloaded`) with Zod `ChunkPayloadSchema` validation.
  - `WorldCoordinates`: WGS84 ↔ UTM Zone 43N (`EPSG:32643`) ↔ Three.js Y-up (`+X` East, `+Y` Up, `-Z` North).
  - `VehicleController` & `CameraRig`: 4-wheel raycast suspension + chase/cockpit cameras.
- **Gaps Addressed in Phase 2:**
  - Flat `y = 0` ground plane → DEM-grounded terrain mesh + Rapier heightfield collision.
  - Single `nerul-chunk-00` placeholder → multi-chunk Nerul district grid with player-position streaming.
  - Flat road ribbons → terrain-following classified roads, sidewalks/curbs, and intersection pads.
  - Static sample only → expanded Nerul OSM extract, terrain-seated buildings, instanced street props, and road-graph AI traffic.

## 2. Milestones

- **M1 — Terrain & Elevation:** `TerrainSampler`, `TerrainBuilder`, Rapier heightfield colliders, DEM importer + offline fallback, chunk-boundary seam-free tests.
- **M2 — Realistic Road Geometry:** `RoadBuilder` with OSM road classification widths, curbs/sidewalks, intersection pads, terrain elevation sampling, and road connectivity across chunk borders.
- **M3 — Complete Nerul World:** Expanded Nerul OSM + DEM datasets, `BuildingBuilder` (road-overlap safe, terrain-seated, LOD), `PropBuilder` (instanced trees, streetlights, bollards), and partitioned chunk manifests with real SHA-256 hashes.
- **M4 — Multi-Chunk World Streaming:** `WorldStreamManager` with distance + direction prioritization, background loading, safe disposal of distant chunks/colliders, and `NaviMumbaiRuntime` integration.
- **M5 — Traffic Graph Foundation:** `RoadGraph` (nodes, directed lane edges, intersections) + `TrafficManager` (spawning, path following, collision avoidance, density config, chunk-unload cleanup).
- **M6 — Optimization, Documentation & Verification:** Quality scaling, full verification suite (`typecheck`, `lint`, `format:check`, `test`, `validate:assets`, `build`), browser verification, and `docs/phase-2/` reports.
