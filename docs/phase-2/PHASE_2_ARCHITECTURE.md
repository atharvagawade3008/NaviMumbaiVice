# Phase 2 Architecture — Terrain, Streaming & Traffic

## Module Separation

- **Geography & Terrain:**
  - `src/game/geography/WorldCoordinates.ts`: WGS84 ↔ UTM Zone 43N (`EPSG:32643`) ↔ Three.js Y-up (`+X` East, `+Y` Up, `-Z` North).
  - `src/game/geography/TerrainSampler.ts`: Bilinear DEM elevation & slope sampling with flat `0 m` fallback.
  - `src/game/world/TerrainBuilder.ts`: Per-chunk terrain `BufferGeometry` with vertex-color slope/elevation blending and matching Rapier `heightfield` collider data.
- **World Builders (Shared Materials, Geometry Merging, Instancing):**
  - `src/game/world/RoadBuilder.ts`: Classified OSM roads (`primary`..`footway`), terrain-following subdivisions, sidewalks, and intersection junction pads.
  - `src/game/world/BuildingBuilder.ts`: Terrain-seated extruded buildings with road-overlap filtering, `THREE.LOD`, and simplified AABB colliders.
  - `src/game/world/PropBuilder.ts`: Instanced roadside trees, streetlights, and bollard placement matrices.
- **Streaming & Assets:**
  - `src/game/world/WorldStreamManager.ts`: Player-position & forward-direction chunk prioritization, concurrent load throttling, and safe disposal of distant chunk geometries and Rapier rigid bodies.
  - `src/game/core/AssetRegistry.ts` & `src/game/world/ChunkLifecycle.ts`: SHA-256 + byte-size verification and `AbortController` cancellation.
- **Traffic Simulation:**
  - `src/game/traffic/RoadGraph.ts`: Directed road graph with junction nodes, speed limits, and left-hand lane offsets.
  - `src/game/traffic/TrafficManager.ts`: Single-`InstancedMesh` AI vehicles following graph edges with forward collision avoidance and chunk-unload cleanup.
