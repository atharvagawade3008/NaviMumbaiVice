# 01 --- Product Requirements Document (PRD)

## 1. Product summary

**Navi Mumbai Vice** is a desktop-browser, realistic, district-based
open-world driving game set in a geographically recognisable Navi
Mumbai. Players can enter through a URL, select a vehicle, drive through
connected city districts, explore roads and landmarks, and later
participate in missions and interactions.

The first release is a technically credible playable experience, not a
promise to reproduce every building or every street at photorealistic
fidelity. The game will use real geographic data as its spatial
foundation and selectively enhance it with custom-built assets and
fictional gameplay content.

## 2. Vision and product principles

1.  **Recognisable geography:** road alignments, major junctions,
    district relationships and selected landmarks should correspond to
    real Navi Mumbai.
2.  **Believable presentation:** lighting, materials, scale, vehicle
    motion, road markings, audio and environmental density should work
    together.
3.  **Playable before enormous:** one polished, measured district is
    more valuable than a huge empty map.
4.  **Progressive loading:** districts and smaller chunks load around
    the player without visible hard boundaries.
5.  **Browser-first engineering:** memory, GPU time, download size and
    startup time are product constraints.
6.  **AI-assisted, human-verified:** AI may write code and assist with
    assets, but outputs must pass tests, licence checks and visual
    review.
7.  **Modular content:** assets and district data must be replaceable
    without rewriting core engine systems.

## 3. Target platform and audience

-   Initial platform: desktop browsers, prioritising current
    Chromium-based browsers.
-   Input: keyboard and mouse initially; controller support may be added
    after keyboard controls are stable.
-   Initial target hardware: ordinary desktop/laptop systems, including
    integrated GPUs.
-   Initial audience: players interested in driving, exploration and a
    recognisable local urban environment.
-   Mobile and multiplayer are explicitly deferred.

## 4. Core experience

### First-session flow

1.  User opens the hosted game URL.
2.  A lightweight boot screen checks WebGL support and available
    graphics settings.
3.  The game loads the menu and essential shared assets.
4.  User selects **Start**.
5.  The game loads the Nerul starting area and a default vehicle.
6.  User drives using keyboard controls.
7.  The player can switch between third-person chase camera and
    first-person cockpit camera.
8.  The game autosaves appropriate local progress and returns safely to
    the menu.

### Initial controls

  Action                  Default input
  ----------------------- -----------------
  Accelerate              W / Arrow Up
  Brake / reverse         S / Arrow Down
  Steer left              A / Arrow Left
  Steer right             D / Arrow Right
  Handbrake               Space
  Camera switch           C
  Reset vehicle           R
  Pause                   Escape
  Look around (cockpit)   Mouse, optional

Controls must be remappable in a later settings milestone. Avoid browser
page scrolling while the game canvas has focus.

## 5. Geographic scope

### Initial district sequence

1.  **Nerul:** first playable district and pipeline validation area.
2.  **Seawoods:** first adjacent district used to validate seamless
    district transition.
3.  **CBD Belapur:** subsequent expansion district.

Potential later districts: Sanpada, Vashi, Kharghar and additional Navi
Mumbai areas. These are not Phase 0 commitments.

### Geographic accuracy policy

-   Use OpenStreetMap (OSM) as an initial source for road networks,
    building footprints, paths, land-use hints and named features.
-   Use authoritative or suitably licensed elevation/terrain sources
    where available.
-   Preserve source identifiers and provenance in imported data.
-   Treat OSM tags as incomplete and inconsistent; never assume every
    building has a reliable height or classification.
-   Where data is missing, use documented procedural inference or
    manually authored enhancement.
-   Major road geometry and district connectivity should be reviewed
    against current maps and reference imagery.
-   Do not reproduce private or sensitive location data.

## 6. Scope by release phase

### Phase 0 --- foundation

-   Repository and build setup.
-   Architecture and technical decisions.
-   Asset pipeline prototype.
-   Geographic import prototype.
-   Rendering and performance benchmark scene.
-   Automated checks and AI-agent instructions.

### Phase 1 --- playable vertical slice

-   One small Nerul area, not the entire district.
-   One drivable vehicle.
-   Third-person and cockpit cameras.
-   Basic road, terrain, collision and lighting.
-   Keyboard controls and reset.
-   Measured performance on target hardware.
-   A repeatable district build/import process.

### Later phases

-   Full Nerul coverage and district streaming.
-   Traffic and pedestrians.
-   More vehicles and garage.
-   Seawoods and CBD Belapur.
-   Missions, police, economy, customisation, weather and day/night.
-   Multiplayer only after single-player architecture and performance
    are proven.

## 7. Functional requirements

### P0 --- required for the first playable slice

-   **FR-001:** The game shall boot in a supported desktop browser and
    display a clear unsupported-WebGL message if necessary.
-   **FR-002:** The player shall be able to start and enter the Nerul
    test area.
-   **FR-003:** A vehicle shall accelerate, brake, reverse and steer.
-   **FR-004:** The vehicle shall collide with configured static world
    geometry.
-   **FR-005:** The player shall switch between third-person and cockpit
    cameras.
-   **FR-006:** The player shall reset the vehicle if stuck or
    overturned.
-   **FR-007:** The game shall pause and resume without corrupting the
    simulation.
-   **FR-008:** District assets shall be loaded through a manifest, not
    hard-coded scattered paths.
-   **FR-009:** The game shall show loading progress and handle failed
    asset loads.
-   **FR-010:** Quality settings shall allow reduced rendering cost.
-   **FR-011:** Developer diagnostics shall expose FPS/frame time,
    active chunk count, draw calls, triangle count and approximate asset
    memory where supported.
-   **FR-012:** All third-party assets shall have recorded source and
    licence metadata.

### P1 --- after the vertical slice

-   **FR-101:** Stream nearby chunks and preload the next district.
-   **FR-102:** Preserve player state while districts are unloaded and
    reloaded.
-   **FR-103:** Spawn basic traffic using a road graph.
-   **FR-104:** Spawn pedestrians in selected pedestrian zones.
-   **FR-105:** Save local settings and basic progress.
-   **FR-106:** Support a vehicle selection/garage screen.

### P2 --- later

-   Missions, dialogue, police response, economy, vehicle upgrades,
    weather, day/night, advanced damage, controller support and
    multiplayer.

## 8. Non-functional requirements

-   **NFR-001 Performance:** target 30 FPS on the agreed integrated-GPU
    baseline at low/medium settings; target 60 FPS on stronger hardware.
    These are measured targets, not guarantees.
-   **NFR-002 Frame pacing:** measure p95 frame time, not only average
    FPS.
-   **NFR-003 Startup:** keep the boot bundle small; load district
    content after the menu where practical.
-   **NFR-004 Memory:** enforce budgets for active chunks, textures,
    geometry and audio; define numeric budgets after baseline profiling.
-   **NFR-005 Reliability:** asset-load failure must not crash the whole
    application.
-   **NFR-006 Compatibility:** test current Chrome and Edge desktop
    releases; record exact browser/GPU test matrix.
-   **NFR-007 Maintainability:** strict TypeScript, linting, formatting
    and documented module contracts.
-   **NFR-008 Security:** no secrets or private API keys in frontend
    code; validate downloaded manifests and remote content.
-   **NFR-009 Accessibility:** readable UI, clear control hints, pause
    option and adjustable audio.
-   **NFR-010 Legal:** comply with all asset licences, OSM attribution
    and applicable data terms.

## 9. Visual quality definition

"Realistic" means a coherent visual result, not maximum polygon count.

Priority order: 1. Correct scale and road layout. 2. Vehicle
proportions, materials and believable suspension/handling. 3. Lighting,
shadows and atmospheric depth. 4. Road surfaces, markings, pavements and
street furniture. 5. Building silhouettes and facade variation. 6.
Vegetation, signage and ambient details. 7. Interiors and small props
where the player can approach them.

Use high-detail assets selectively for hero vehicles, close landmarks
and foreground buildings. Use modular/procedural assets and LOD for the
wider city.

## 10. Success metrics

Phase 0 is successful when: - A clean clone can install dependencies and
run documented commands. - A small geographic sample can be imported
reproducibly. - A GLB asset can pass automated validation and appear in
the test scene. - A district manifest can be loaded and validated. - A
benchmark scene reports frame time, draw calls and memory indicators. -
CI runs typecheck, lint and tests. - Architecture and agent rules are
documented and accepted.

Phase 1 is successful when a new player can load the Nerul vertical
slice, drive, switch cameras, collide, reset and exit without a critical
error.

## 11. Out of scope / explicit exclusions

-   Native downloadable game.
-   Mobile-first optimisation.
-   Multiplayer or authoritative online servers.
-   Full 1:1 reconstruction of all Navi Mumbai.
-   Real-time AI-generated 3D assets while playing.
-   Guaranteed photorealism on integrated graphics.
-   Paid asset subscriptions as a required dependency.
-   Scraping assets or map tiles in violation of provider terms.

## 12. Key risks and mitigations

  -----------------------------------------------------------------------
  Risk                                Mitigation
  ----------------------------------- -----------------------------------
  Browser GPU limits                  Profile early; LOD, instancing,
                                      texture compression, quality
                                      presets

  OSM data gaps                       Data-quality report, manual review,
                                      procedural fallback

  AI asset defects                    Validation pipeline and human
                                      review

  Huge download size                  District packages, compression,
                                      lazy loading

  Physics feels poor                  Tune against measurable test
                                      scenarios

  Agent architecture drift            Decision log, contracts, PR review
                                      checklist

  Licence uncertainty                 Asset manifest; reject assets
                                      without clear provenance

  Scope explosion                     Vertical-slice gate; no new systems
                                      before acceptance
  -----------------------------------------------------------------------

## 13. Acceptance criteria for Phase 0

All Phase 0 deliverables must be reviewable in the repository. No claim
of "complete" is accepted without a runnable demo, test output or
documented evidence appropriate to that deliverable.
