import path from "node:path";
import { describe, expect, it } from "vitest";
import type { InputSnapshot } from "../src/shared/types.ts";
import { PhysicsWorld } from "../src/game/physics/PhysicsWorld.ts";
import { VehicleController } from "../src/game/vehicles/VehicleController.ts";
import { validateGlbFile } from "../tools/asset-validator/validateGlb.ts";

function makeInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
  return {
    throttle: 0,
    brake: 0,
    steer: 0,
    handbrake: false,
    resetPressed: false,
    pausePressed: false,
    cameraTogglePressed: false,
    lookDeltaX: 0,
    lookDeltaY: 0,
    ...overrides,
  };
}

describe("Vehicle & Rapier Physics (M3)", () => {
  it("validates nerul_sedan01.glb asset structure and bounds", async () => {
    const result = await validateGlbFile(
      path.resolve("public/assets/shared/vehicles/nerul_sedan01.glb"),
    );
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.stats.nodeCount).toBe(13);
  });

  it("accelerates, brakes, reverses, steers, and resets deterministically", async () => {
    const physics = new PhysicsWorld();
    await physics.init();

    const spawn = { x: 0, y: 0.5, z: 0, yaw: 0 };
    const vehicle = new VehicleController(physics, spawn);

    const dt = 1 / 60;

    // Settle on ground for 0.5s
    for (let i = 0; i < 30; i++) {
      vehicle.fixedUpdate(dt, makeInput());
      physics.step(dt);
    }

    // 1. Straight-line acceleration for 2s
    for (let i = 0; i < 120; i++) {
      vehicle.fixedUpdate(dt, makeInput({ throttle: 1 }));
      physics.step(dt);
    }
    const topSpeed = vehicle.getSpeedKmh();
    expect(topSpeed).toBeGreaterThan(25);
    expect(vehicle.getGearLabel()).toBe("D");

    // 2. Braking to stop
    for (let i = 0; i < 90; i++) {
      vehicle.fixedUpdate(dt, makeInput({ brake: 1 }));
      physics.step(dt);
    }
    expect(vehicle.getSpeedKmh()).toBeLessThan(topSpeed);

    // 3. Reset
    vehicle.reset(spawn);
    expect(vehicle.getSpeedKmh()).toBe(0);
    const posAfterReset = vehicle.body.translation();
    expect(posAfterReset.x).toBeCloseTo(spawn.x, 3);
    expect(posAfterReset.z).toBeCloseTo(spawn.z, 3);

    // 4. Reverse from rest
    for (let i = 0; i < 60; i++) {
      vehicle.fixedUpdate(dt, makeInput({ brake: 1 }));
      physics.step(dt);
    }
    expect(vehicle.getGearLabel()).toBe("R");
    expect(vehicle.getSpeedKmh()).toBeGreaterThan(3);

    // 5. Steering while accelerating
    vehicle.reset(spawn);
    for (let i = 0; i < 120; i++) {
      vehicle.fixedUpdate(dt, makeInput({ throttle: 1, steer: 1 }));
      physics.step(dt);
    }
    const steeredPos = vehicle.body.translation();
    expect(Math.abs(steeredPos.x)).toBeGreaterThan(1.0);

    physics.dispose();
  });
});
