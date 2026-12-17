import { describe, expect, it } from "vitest";
import { TerrainSampler } from "../src/game/geography/TerrainSampler.ts";
import { PhysicsWorld } from "../src/game/physics/PhysicsWorld.ts";
import { VehicleController } from "../src/game/vehicles/VehicleController.ts";
import { buildTerrainChunk } from "../src/game/world/TerrainBuilder.ts";

describe("Terrain & Elevation (M1)", () => {
  it("loads Nerul DEM grid and falls back cleanly to flat 0m when unavailable", () => {
    const realSampler = new TerrainSampler();
    expect(realSampler.hasElevationData()).toBe(true);
    const h = realSampler.sampleHeight(0, 0);
    expect(Number.isFinite(h)).toBe(true);
    expect(h).toBeGreaterThanOrEqual(0);

    const fallbackSampler = new TerrainSampler(null);
    expect(fallbackSampler.hasElevationData()).toBe(false);
    expect(fallbackSampler.sampleHeight(123, -456)).toBe(0);
  });

  it("produces identical vertex heights along shared neighbouring chunk boundaries", () => {
    const sampler = new TerrainSampler();
    const leftChunk = buildTerrainChunk({ minX: -400, minZ: -400, maxX: 0, maxZ: 0 }, sampler, 16);
    const rightChunk = buildTerrainChunk({ minX: 0, minZ: -400, maxX: 400, maxZ: 0 }, sampler, 16);

    const leftPos = leftChunk.mesh.geometry.getAttribute("position");
    const rightPos = rightChunk.mesh.geometry.getAttribute("position");

    const cols = 17;
    for (let r = 0; r < cols; r++) {
      const leftBoundaryY = leftPos.getY(r * cols + (cols - 1));
      const rightBoundaryY = rightPos.getY(r * cols + 0);
      expect(leftBoundaryY).toBeCloseTo(rightBoundaryY, 5);
    }

    leftChunk.mesh.geometry.dispose();
    rightChunk.mesh.geometry.dispose();
  });

  it("supports Rapier heightfield collision and natural vehicle driving on terrain", async () => {
    const sampler = new TerrainSampler();
    const terrain = buildTerrainChunk(
      { minX: -200, minZ: -200, maxX: 200, maxZ: 200 },
      sampler,
      16,
    );

    const physics = new PhysicsWorld();
    await physics.init();
    physics.addTerrainHeightfield(terrain.heightfield);
    physics.step(1 / 60);

    const spawnY = sampler.sampleHeight(0, 0) + 0.5;
    const vehicle = new VehicleController(physics, { x: 0, y: spawnY, z: 0, yaw: 0 });

    const dt = 1 / 60;
    for (let i = 0; i < 90; i++) {
      vehicle.fixedUpdate(dt, {
        throttle: 1,
        brake: 0,
        steer: 0,
        handbrake: false,
        resetPressed: false,
        pausePressed: false,
        cameraTogglePressed: false,
        lookDeltaX: 0,
        lookDeltaY: 0,
      });
      physics.step(dt);
    }

    const pos = vehicle.body.translation();
    const expectedGroundY = sampler.sampleHeight(pos.x, pos.z);
    expect(pos.y).toBeGreaterThan(expectedGroundY - 0.3);
    expect(pos.y).toBeLessThan(expectedGroundY + 2.5);
    expect(vehicle.getSpeedKmh()).toBeGreaterThan(15);

    physics.dispose();
    terrain.mesh.geometry.dispose();
  });
});
