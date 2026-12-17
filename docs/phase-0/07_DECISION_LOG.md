# 07 --- Architecture Decision Log

This file is the authority for locked architectural decisions. Propose
changes here before implementing a conflicting approach.

## ADR-001 --- Desktop browser first

**Status:** Accepted\
**Decision:** Target desktop browsers first.\
**Reason:** Focuses engineering and performance work on one
input/display class.\
**Consequence:** Mobile layout and touch controls are deferred.

## ADR-002 --- React + TypeScript + Vite

**Status:** Accepted\
**Decision:** Use React, TypeScript and Vite; do not use Next.js for the
initial game.\
**Reason:** Static browser game with a client-side runtime; no
server-rendering requirement.\
**Consequence:** Keep application UI and game runtime clearly separated.

## ADR-003 --- Three.js rendering

**Status:** Accepted\
**Decision:** Use Three.js, with React Three Fiber as the React
integration layer where useful.\
**Reason:** Mature browser 3D ecosystem and GLTF support.\
**Consequence:** Establish one clear owner for renderer/scene lifecycle;
avoid competing imperative and declarative scene ownership.

## ADR-004 --- Rapier physics

**Status:** Accepted\
**Decision:** Use Rapier 3D for collision and physics foundations.\
**Reason:** Browser-compatible physics engine.\
**Consequence:** Vehicle handling still requires a custom controller and
tuning; engine choice alone does not deliver realistic driving.

## ADR-005 --- District-based streaming

**Status:** Accepted\
**Decision:** Divide the world into districts and smaller chunks.\
**Reason:** Controls memory, download size and runtime scene
complexity.\
**Consequence:** District manifests, stable coordinates, chunk lifecycle
and resource disposal are core systems.

## ADR-006 --- Real Navi Mumbai geography

**Status:** Accepted\
**Decision:** Use real geographic data for road layout, district
relationships and selected landmarks. Enhance with custom/procedural
content.\
**Reason:** Recognisable location is a defining product feature.\
**Consequence:** Geographic provenance, coordinate transforms, OSM
attribution and data-quality checks are mandatory.

## ADR-007 --- Two camera modes

**Status:** Accepted\
**Decision:** Support third-person chase and first-person cockpit
cameras.\
**Reason:** Different driving preferences and immersion.\
**Consequence:** Vehicle models need camera anchors; cockpit fallback
required for vehicles without interiors.

## ADR-008 --- GLB/GLTF runtime assets

**Status:** Accepted\
**Decision:** Use GLB/GLTF for 3D runtime assets.\
**Reason:** Browser-friendly glTF ecosystem.\
**Consequence:** Blender/source pipeline must validate materials, scale,
hierarchy and compression compatibility.

## ADR-009 --- Static hosting initially

**Status:** Accepted\
**Decision:** Use Vercel static deployment for the initial single-player
game.\
**Reason:** No always-on backend is required for the first playable
experience.\
**Consequence:** Do not put secrets in the client. Use versioned static
asset packages.

## ADR-010 --- AI-assisted development with verification

**Status:** Accepted\
**Decision:** AI agents may implement bounded tasks but must follow the
playbook, tests and review process.\
**Reason:** Reduces implementation time without sacrificing
architectural control.\
**Consequence:** No agent may silently change core architecture or claim
unverified completion.

## Decisions deliberately deferred

-   Exact UTM zone and project origin: verify during geographic import.
-   Exact chunk dimensions: determine from profiling and geography.
-   Vehicle controller implementation details: prototype and compare.
-   Numeric memory/texture/draw-call budgets: set after benchmark on
    agreed hardware.
-   OSM acquisition method/provider: choose based on data coverage,
    terms and service policies.
-   Texture compression and geometry compression: benchmark
    compatibility and decode cost.
-   Audio asset source and engine sound design: decide during vehicle
    vertical slice.
-   Traffic lane model: derive from road data plus manual validation;
    OSM road centre lines are insufficient alone.
-   Backend, accounts, multiplayer and cloud saves: out of scope until
    single-player product justifies them.
