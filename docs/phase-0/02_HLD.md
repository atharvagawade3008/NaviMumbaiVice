# 02 --- High-Level Design (HLD)

## 1. Architecture overview

The application is a client-side browser game. React owns menus, HUD,
settings and overlays. A dedicated game runtime owns the render loop,
simulation, world state and asset lifecycle. React components must not
drive per-frame simulation updates.

``` text
Browser
├── React UI Layer
│   ├── Main menu / pause / settings
│   ├── HUD / minimap / loading overlay
│   └── UI state and user preferences
│
└── Game Runtime
    ├── Game bootstrap + fixed-step loop
    ├── Three.js renderer / scene / cameras
    ├── Rapier physics world
    ├── World + district + chunk managers
    ├── Vehicle controller + camera rigs
    ├── Traffic / NPC systems (later)
    ├── Audio manager
    └── Asset registry + manifest loader
         │
         ├── Shared assets
         └── District packages (Nerul, Seawoods, ...)
```

## 2. Runtime boundaries

### React responsibilities

-   Menus, settings, HUD and overlays.
-   User input configuration and accessibility.
-   Displaying coarse game events and telemetry.
-   Starting/stopping the game runtime.
-   No per-frame vehicle position state in React.

### Game runtime responsibilities

-   Own the WebGL renderer and scene.
-   Own the simulation clock and fixed physics timestep.
-   Process input snapshots.
-   Update physics and visual transforms.
-   Manage cameras and district/chunk lifecycle.
-   Emit throttled events to the UI.

### Worker responsibilities (introduce only when justified)

-   OSM parsing, geometry preprocessing or expensive generation.
-   Potential navigation/pathfinding computations.
-   Do not move core rendering or Rapier state to workers without a
    clear technical reason.

## 3. Recommended stack

-   React + TypeScript + Vite.
-   Three.js via `three` and `@react-three/fiber` only if the team
    benefits from R3F scene composition. Avoid mixing two competing
    ownership models.
-   `@react-three/drei` for selected utilities, not as an opaque
    replacement for engine architecture.
-   `@dimforge/rapier3d-compat` for browser-compatible physics.
-   `three-stdlib` only for required loaders/helpers.
-   `zustand` may manage UI/gameplay state that is not updated every
    frame.
-   `zod` for runtime validation of JSON manifests and configuration.
-   `vitest` for unit tests; Playwright for browser smoke tests.
-   `eslint` + Prettier + TypeScript strict mode.
-   Vite static build and Vercel hosting.

**Version policy:** use current stable compatible versions at
implementation time, pin exact versions in the lockfile, and record them
in `package.json`. Do not blindly copy version numbers from an old
prompt.

## 4. World representation

### Geographic coordinate system

-   Source data: WGS84 longitude/latitude (EPSG:4326) where supplied by
    OSM.
-   Convert geographic data to a local projected metric coordinate
    system for geometry construction. A suitable local UTM zone for the
    project area should be verified during import; do not mix degrees
    with metres.
-   Store one project origin (longitude, latitude, projected east/north)
    in world metadata.
-   Convert projected coordinates to game-local coordinates through one
    shared transform utility.
-   Use a documented axis convention. Recommended: Three.js Y-up; X
    east, Z south/north according to the chosen transform. Lock sign
    conventions in tests.
-   Keep world coordinates in double-precision JavaScript numbers in
    data processing; use local floating-origin/rebasing if world extents
    cause precision issues.

### District and chunk model

-   District is a content and streaming boundary.
-   Chunk is the smaller runtime loading/unloading unit inside a
    district.
-   District manifests reference chunk manifests and shared assets.
-   Chunk dimensions are configurable and chosen after Nerul profiling;
    do not hard-code a presumed optimum.
-   Chunks have bounds, LOD metadata, dependencies and spawn/road graph
    references.
-   Adjacent district boundaries share a stable coordinate frame and
    compatible road connection identifiers.

## 5. District streaming lifecycle

``` text
UNLOADED
  -> REQUESTED
  -> DOWNLOADING
  -> VALIDATING
  -> PARSING
  -> READY
  -> ACTIVE
  -> DORMANT
  -> DISPOSED
```

Failure path:
`REQUESTED/DOWNLOADING/VALIDATING/PARSING -> FAILED -> RETRY or FALLBACK`

Rules: - Prioritise current player chunk, then adjacent chunks, then
predicted travel direction. - Preload a district before the player
reaches its boundary. - Keep a small overlap zone so visual seams do not
appear. - Do not unload a chunk containing the player or an active
mission-critical entity. - Dispose GPU resources when no longer
referenced. - Avoid duplicate downloads using a shared asset cache. - A
failed optional prop must not block the district; a failed critical
road/collision package should show a recoverable error.

## 6. Rendering architecture

-   One renderer and one primary scene per game session.
-   Separate static environment, dynamic entities, effects and UI
    overlay layers.
-   Use instanced meshes for repeated trees, lights, bollards and
    similar props.
-   Use geometry/material reuse; avoid creating a material per object.
-   Use texture atlases or trim sheets where appropriate.
-   Use LOD groups for buildings and props.
-   Use frustum and distance culling.
-   Use selective shadow casting/receiving; avoid every object casting
    dynamic shadows.
-   Use environment maps and baked lighting where practical.
-   Do not promise full real-time ray tracing or expensive screen-space
    effects.
-   Keep a graphics-quality policy that changes resolution, shadows, LOD
    distances and density.

## 7. Physics architecture

-   Rapier world runs at a fixed timestep (initial target 1/60 s;
    validate CPU cost).
-   Rendering uses variable frame time with interpolation between
    physics states.
-   Vehicle controller is a custom raycast-wheel or equivalent
    controller built on Rapier rigid bodies; do not assume a generic
    rigid body alone produces drivable vehicle behaviour.
-   Vehicle collision geometry is simplified.
-   Static environment colliders are generated separately from visual
    meshes.
-   Dynamic collision layers distinguish player, traffic, pedestrians,
    triggers and world.
-   Physics debug rendering is developer-only.

## 8. Vehicle and camera architecture

A vehicle entity comprises: - Visual GLB hierarchy. - Rigid body and
collision shape. - Wheel/suspension configuration. - Input/vehicle
controller. - Audio profile. - Camera anchor points. - Optional damage
and interaction metadata.

Camera modes: - Third-person chase camera: spring/damped follow,
collision avoidance, configurable distance and look-ahead. -
First-person cockpit camera: fixed cockpit anchor, steering
wheel/dashboard animation where available, mouse look with limits. -
Switching cameras must not change vehicle physics. - Camera mode and
sensitivity are user settings.

## 9. Traffic and NPC architecture (future)

-   Build a directed road graph from imported roads and manually
    validated lane/connector data.
-   OSM road centre lines alone are not a complete lane network.
-   Traffic vehicles follow lane paths with speed limits, junction
    priority and collision avoidance.
-   Start with low-density deterministic traffic; scale only after
    profiling.
-   Pedestrians use navigation zones/navmesh or waypoint graphs on
    walkable areas.
-   Spawn by relevance and distance; distant entities can be simplified
    or simulated statistically.
-   NPC AI must not require a remote AI API for ordinary movement.

## 10. Asset and data delivery

-   Shared assets live in a shared package.
-   District content is delivered as versioned manifests and files.
-   Large assets are loaded on demand.
-   Use GLB/GLTF for runtime 3D assets.
-   Prefer KTX2/Basis textures when the pipeline is stable and
    supported; retain fallbacks where necessary.
-   Use meshopt or Draco geometry compression only after testing decoder
    cost and compatibility.
-   Use HTTP cache headers and immutable versioned asset URLs.
-   Never bundle the whole world into the initial JavaScript bundle.

## 11. Save and settings architecture

-   IndexedDB for local saves and larger structured data.
-   localStorage only for small preferences where appropriate.
-   Version save schemas and write migrations.
-   Save stable district/chunk ID and local position, not an unqualified
    transient scene object reference.
-   Autosave at safe checkpoints and on pause/exit where possible.
-   Handle private browsing/storage failures gracefully.

## 12. Deployment and observability

-   Vercel hosts the static application and static district assets
    initially.
-   Use a content manifest with version/hash and asset sizes.
-   No backend is required for the initial single-player vertical slice.
-   Do not put secrets in client code.
-   Track errors locally in developer mode; add privacy-respecting
    remote telemetry only with explicit product need and disclosure.
-   Build output must be checked for accidental oversized bundles.

## 13. Performance strategy

Measure: - Average, median and p95 frame time. - CPU update time and GPU
frame time where available. - Draw calls, triangles, active meshes and
materials. - Texture memory estimate and loaded asset bytes. - Physics
step time and active body count. - Chunk load/parse/activation
duration. - Network transfer and cache hit rate.

Optimisation order: 1. Profile a representative scene. 2. Remove
unnecessary objects and duplicate materials. 3. Instance repeated
geometry. 4. Add LOD and culling. 5. Compress textures and geometry. 6.
Reduce shadow cost and render resolution. 7. Move expensive
preprocessing to workers if measured CPU bottlenecks justify it.

## 14. Key architecture constraints

-   No Next.js in the initial architecture; use React + Vite.
-   No mandatory paid asset service.
-   No dependency on a continuously running backend for core driving.
-   No unbounded asset loading.
-   No per-frame React re-render loop.
-   No unverified map geometry used as road collision without
    validation.
-   No asset enters the repository without licence/provenance metadata.
