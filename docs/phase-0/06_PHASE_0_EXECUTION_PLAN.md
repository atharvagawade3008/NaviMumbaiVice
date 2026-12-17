# 06 --- Phase 0 Execution Plan

## 1. Goal

Create the smallest complete engineering foundation that makes Phase 1
safe to begin. Phase 0 is not full game production.

## 2. Workstreams and tasks

### Workstream A --- Repository foundation

-   Create/verify React + TypeScript + Vite app.
-   Configure strict TypeScript.
-   Add lint, format, test and build scripts.
-   Add `.editorconfig`, `.gitignore`, README and environment example.
-   Add CI workflow for install, typecheck, lint, tests and build.
-   Confirm clean clone instructions.

### Workstream B --- Runtime shell

-   Create game canvas host component.
-   Implement runtime start/pause/resume/dispose lifecycle.
-   Create renderer and basic scene.
-   Add one test vehicle placeholder or primitive.
-   Add FPS/frame-time and draw-call diagnostics.
-   Verify React UI does not re-render every frame.

### Workstream C --- Geography prototype

-   Select a small Nerul test bounding box.
-   Record source/query date, bounds, OSM attribution and source
    identifiers.
-   Convert coordinates to a verified local metric projection.
-   Generate a basic road/building-footprint preview.
-   Produce data-quality report.
-   Do not yet model the entire Nerul district.

### Workstream D --- Asset pipeline prototype

-   Select one legally usable sample vehicle or building asset.
-   Record source/licence.
-   Import into Blender if cleanup is required.
-   Export GLB.
-   Validate dimensions, material references, geometry counts and file
    size.
-   Load in browser test scene.

### Workstream E --- World data contracts

-   Define district/chunk manifest schema.
-   Add runtime schema validation.
-   Create a tiny sample district manifest and one sample chunk.
-   Test valid and invalid manifests.
-   Implement basic chunk lifecycle without full streaming optimisation.

### Workstream F --- Performance baseline

-   Create repeatable benchmark scene.
-   Capture browser, OS, GPU, resolution, quality preset and warm-up
    duration.
-   Record average and p95 frame time, draw calls, triangles, physics
    time and loaded asset bytes.
-   Establish numeric budgets only after measurement.

### Workstream G --- Documentation and handoff

-   Confirm PRD/HLD/LLD match implementation.
-   Document unresolved assumptions.
-   Produce Phase 1 backlog and acceptance gate.

## 3. Recommended order

1.  Repository audit and architecture approval.
2.  Build/tooling baseline.
3.  Runtime shell and diagnostics.
4.  Coordinate transform tests.
5.  OSM sample import.
6.  Asset validation and GLB browser load.
7.  District/chunk manifest validation.
8.  Benchmark and performance report.
9.  CI and documentation review.
10. Phase 1 approval.

## 4. Suggested initial scripts

``` json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "typecheck": "tsc -b --pretty",
    "lint": "eslint .",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

Scripts are a suggested baseline; adapt to the selected project template
and tool versions. Do not add scripts for tools that are not installed.

## 5. Phase 0 deliverables

-   Approved repository structure.
-   Reproducible local development setup.
-   CI pipeline.
-   Game runtime shell with clean lifecycle.
-   Coordinate conversion module and tests.
-   Small OSM import sample with attribution and quality report.
-   One validated GLB asset and in-browser render.
-   District/chunk manifest schema and tests.
-   Benchmark scene and baseline report.
-   Phase 1 task backlog.

## 6. Phase 0 exit gate

Do not begin full Nerul generation until all are true: - Clean install
and build succeed. - Runtime can start and dispose without leaks or
console errors in the smoke test. - Geographic transform passes
known-point tests. - Sample roads align with reference data within a
documented tolerance. - Sample GLB loads with expected
scale/materials. - Manifest validation rejects malformed content. -
Benchmark report records the actual test environment. - Asset provenance
and OSM attribution are documented. - User has reviewed the Phase 0
evidence.

## 7. Phase 1 first vertical slice

The first playable slice should be deliberately small: - One bounded
area of Nerul. - One road loop or connected road segment with safe
turnaround. - One player vehicle. - Third-person and cockpit cameras. -
Basic road/terrain collision. - Basic lighting and a small number of
recognisable buildings/props. - Reset, pause and settings. - Developer
telemetry.

Acceptance: - User can start, drive, brake, steer, switch cameras,
collide, reset and exit. - The scene is geographically aligned to its
selected reference area. - The browser remains responsive and the
measured frame-time target is met on the agreed baseline or the gap is
documented with a corrective plan.

## 8. Risks to actively monitor

-   Coordinate axis inversion or incorrect projection.
-   Road centreline geometry not matching drivable lane geometry.
-   Missing building heights and incomplete OSM tags.
-   Large GLB files or too many unique materials.
-   GPU memory growth from undisposed textures.
-   Physics timestep instability.
-   Browser tab suspension and input focus bugs.
-   AI agents editing shared contracts concurrently.
