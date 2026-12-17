# 03 --- Low-Level Design (LLD)

## 1. Code conventions

-   TypeScript strict mode enabled.
-   Prefer small modules with explicit interfaces.
-   Use `camelCase` for variables/functions, `PascalCase` for
    types/classes/components and `UPPER_SNAKE_CASE` only for constants
    where useful.
-   Avoid `any`; use `unknown` and validate at boundaries.
-   Keep rendering, physics, geographic processing and UI state
    separate.
-   Avoid circular imports.
-   No hidden singleton state except explicitly owned runtime services.
-   All long-running resources must have a disposal path.

## 2. Suggested repository structure

``` text
navi-mumbai-vice/
├── public/
│   ├── assets/shared/
│   └── districts/
├── src/
│   ├── app/
│   ├── ui/
│   ├── game/
│   │   ├── bootstrap/
│   │   ├── core/
│   │   ├── rendering/
│   │   ├── world/
│   │   ├── geography/
│   │   ├── physics/
│   │   ├── vehicles/
│   │   ├── cameras/
│   │   ├── input/
│   │   ├── audio/
│   │   ├── traffic/
│   │   ├── characters/
│   │   └── missions/
│   ├── data/
│   └── shared/
├── tools/
│   ├── osm-importer/
│   ├── city-generator/
│   ├── asset-validator/
│   └── district-packager/
├── tests/
├── docs/
└── package.json
```

The exact folders may evolve, but module boundaries must remain.

## 3. Core contracts

### Game runtime

``` ts
export interface GameRuntime {
  start(canvas: HTMLCanvasElement): Promise<void>;
  pause(): void;
  resume(): void;
  setQualityPreset(preset: QualityPreset): void;
  getTelemetry(): GameTelemetry;
  dispose(): Promise<void>;
}

export type QualityPreset = "low" | "medium" | "high";

export interface GameTelemetry {
  fps: number;
  frameTimeMs: number;
  physicsTimeMs: number;
  drawCalls: number;
  triangles: number;
  activeChunks: number;
  loadedAssetBytes: number;
}
```

Telemetry fields unavailable on a platform may be reported as
optional/unknown rather than fabricated.

### Game loop

-   Use an accumulator-based fixed timestep for physics.
-   Clamp unusually large frame deltas after tab suspension.
-   Limit catch-up steps to avoid a spiral of death.
-   Interpolate visual transforms between physics states.
-   Pause simulation when the game is intentionally paused or the tab is
    hidden, according to product policy.

Pseudo-flow:

``` ts
accumulator += Math.min(frameDelta, MAX_FRAME_DELTA);

while (accumulator >= FIXED_STEP && steps < MAX_STEPS) {
  inputSystem.update();
  physicsWorld.step(FIXED_STEP);
  gameplaySystems.fixedUpdate(FIXED_STEP);
  accumulator -= FIXED_STEP;
  steps++;
}

const alpha = accumulator / FIXED_STEP;
renderSystem.updateInterpolated(alpha);
renderer.render(scene, activeCamera);
```

### Input system

``` ts
export interface InputSnapshot {
  throttle: number;   // 0..1
  brake: number;      // 0..1
  steer: number;      // -1..1
  handbrake: boolean;
  resetPressed: boolean;
  pausePressed: boolean;
  cameraTogglePressed: boolean;
}
```

Input must be edge-aware for one-shot actions such as pause, reset and
camera toggle. Clear pressed keys on window blur to avoid stuck
controls.

## 4. Coordinate conventions

-   Source geographic coordinates are never passed directly into
    Three.js geometry.
-   Geographic importer converts input into a local metric projection.
-   `WorldCoordinates` owns all conversions.
-   Three.js uses Y-up.
-   Road/terrain geometry, vehicle spawn points, physics colliders and
    district bounds must use the same transform.
-   Add tests for known control points and round-trip tolerances.
-   Document the chosen UTM zone and project origin in generated world
    metadata.

## 5. District data model

``` ts
export interface DistrictManifest {
  schemaVersion: number;
  districtId: string;
  displayName: string;
  districtVersion: string;
  coordinateSystem: string;
  worldOrigin: { longitude: number; latitude: number };
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
  chunks: ChunkManifestRef[];
  sharedAssetIds: string[];
  connections: DistrictConnection[];
  attribution: AttributionRecord[];
}

export interface ChunkManifestRef {
  chunkId: string;
  url: string;
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
  lodLevels: number[];
  priority: number;
  critical: boolean;
  dependencies: string[];
  contentHash: string;
  estimatedBytes: number;
}

export interface DistrictConnection {
  connectionId: string;
  targetDistrictId: string;
  roadNodeId: string;
  boundaryPosition: [number, number, number];
}

export interface AttributionRecord {
  source: string;
  licence: string;
  attributionText: string;
  sourceUrl?: string;
}
```

Validate manifests with Zod at runtime. Reject unknown incompatible
schema versions with a readable error.

## 6. Chunk manager contract

``` ts
export type ChunkState =
  | "unloaded" | "requested" | "downloading"
  | "validating" | "parsing" | "ready"
  | "active" | "dormant" | "failed";

export interface ChunkRuntime {
  chunkId: string;
  state: ChunkState;
  load(signal?: AbortSignal): Promise<void>;
  activate(): Promise<void>;
  deactivate(): Promise<void>;
  dispose(): Promise<void>;
  getBounds(): WorldBounds;
}
```

Requirements: - Deduplicate concurrent requests. - Support cancellation
for chunks no longer relevant. - Verify content hash where the packaging
pipeline supplies it. - Distinguish critical and optional content. -
Dispose geometry, materials, textures and physics colliders correctly. -
Track reference counts for shared resources. - Avoid unloading assets
still referenced by another active chunk.

## 7. Asset registry

``` ts
export interface AssetManifestEntry {
  id: string;
  type: "model" | "texture" | "audio" | "data";
  url: string;
  format: string;
  bytes: number;
  contentHash: string;
  licenceId: string;
  tags: string[];
  lod?: number;
  dependencies?: string[];
}

export interface AssetRegistry {
  registerManifest(entries: AssetManifestEntry[]): void;
  load<T>(assetId: string): Promise<T>;
  preload(assetIds: string[]): Promise<void>;
  release(assetId: string): void;
  disposeUnused(): void;
}
```

Asset IDs must be stable and semantic, e.g. `vehicle.player.sedan01`,
`building.residential.tower03.lod1`, `prop.streetlight.modern01`.

## 8. Vehicle controller design

Separate: - `VehicleDefinition`: static tuning and asset references. -
`VehicleEntity`: runtime visual and physics objects. - `VehicleInput`:
controls snapshot. - `VehicleController`: acceleration, braking,
steering, traction and suspension logic. - `VehicleAudio`:
engine/revs/tyres. - `VehicleCameraAnchors`: cockpit and chase anchors.

Suggested tuning fields: - mass, centre of mass - engine force/torque
curve - brake force - steering limit and speed sensitivity - wheel
radius and suspension travel - suspension stiffness/damping - tyre grip
and handbrake grip - gear ratios only if a transmission model is
implemented

Do not claim realistic handling from arbitrary constants. Tune with
repeatable tests: straight-line acceleration, braking distance,
constant-radius turn, bump response and low-speed manoeuvring.

## 9. Camera contracts

``` ts
export type CameraMode = "thirdPerson" | "cockpit";

export interface CameraRig {
  setMode(mode: CameraMode): void;
  update(deltaSeconds: number): void;
  setLookInput(x: number, y: number): void;
  reset(): void;
}
```

Third-person: - Smooth follow using damping. - Camera obstruction
checks. - Configurable distance, height and look-ahead. - Avoid clipping
through buildings and terrain.

Cockpit: - Anchor to the vehicle interior. - Clamp mouse look. - Keep
camera orientation independent of steering wheel mesh animation. -
Provide fallback camera if a selected vehicle lacks an interior.

## 10. OSM import and city generation contracts

Pipeline stages: 1. Acquire permitted OSM extract/query result. 2. Store
source timestamp, query bounds and attribution. 3. Parse roads,
buildings, paths, land use and selected points of interest. 4. Project
coordinates to local metric space. 5. Clean invalid geometries and
report omissions. 6. Build road graph and building footprints. 7.
Generate road/sidewalk/terrain meshes. 8. Generate or assign building
archetypes. 9. Generate collision geometry separately. 10. Partition
output into chunks. 11. Emit district/chunk manifests and attribution.
12. Validate visual and geographic alignment.

Do not make live Overpass/API calls from the game client. Import data
during the content-build process, cache the resulting data and obey
service usage policies.

## 11. Error handling

-   Missing optional prop: log warning, skip prop.
-   Missing critical chunk: show recoverable district load error and
    retry option.
-   Invalid manifest: reject package and report schema/hash issue.
-   WebGL context lost: show recovery message; attempt controlled
    reinitialisation if feasible.
-   Physics initialisation failure: stop game start and show
    supported-browser guidance.
-   Save migration failure: preserve previous save where possible and
    offer reset/export.
-   Network interruption: allow retry; don't leave chunk stuck in
    `downloading`.

## 12. Testing requirements

Unit tests: - coordinate transforms - manifest validation - chunk state
transitions - asset dependency/ref-count logic - input edge detection -
vehicle tuning validation

Integration tests: - runtime boot and disposal - district manifest
loading - chunk load/activate/unload - GLB load and resource disposal -
camera switching - physics vehicle reset

Browser tests: - menu opens - start game - controls move vehicle -
camera toggle works - pause/resume works - no uncaught console errors -
failed asset request displays fallback

Performance tests: - fixed benchmark scene - recorded test
machine/browser/GPU - 60-second warm run - p50/p95 frame time, draw
calls, triangles and memory estimates
