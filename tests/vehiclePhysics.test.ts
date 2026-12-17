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

function stepVehicle(
  physics: PhysicsWorld,
  vehicle: VehicleController,
  steps: number,
  input: InputSnapshot,
  dt = 1 / 60,
): void {
  for (let i = 0; i < steps; i++) {
    vehicle.fixedUpdate(dt, input);
    physics.step(dt);
  }
}

describe("Vehicle & Rapier Physics (M3 + Phase 1.1 Regression)", () => {
  it("validates nerul_sedan01.glb asset structure and bounds", async () => {
    const result = await validateGlbFile(
      path.resolve("public/assets/shared/vehicles/nerul_sedan01.glb"),
    );
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.stats.nodeCount).toBe(13);
  });

  it("settles stably on flat ground without falling through or bouncing", async () => {
    const physics = new PhysicsWorld();
    await physics.init();

    const spawn = { x: 0, y: 0.5, z: 0, yaw: 0 };
    const vehicle = new VehicleController(physics, spawn);

    stepVehicle(physics, vehicle, 120, makeInput());
    const pos1 = vehicle.body.translation();
    expect(pos1.y).toBeGreaterThan(-0.2);
    expect(pos1.y).toBeLessThan(1.5);
    expect(vehicle.getSpeedKmh()).toBe(0);

    stepVehicle(physics, vehicle, 60, makeInput());
    const pos2 = vehicle.body.translation();
    expect(Math.abs(pos2.y - pos1.y)).toBeLessThan(0.05);

    physics.dispose();
  });

  it("accelerates, brakes, handbrakes, reverses, steers, and handles repeated transitions", async () => {
    const physics = new PhysicsWorld();
    await physics.init();

    const spawn = { x: 0, y: 0.5, z: 0, yaw: 0 };
    const vehicle = new VehicleController(physics, spawn);

    // Settle
    stepVehicle(physics, vehicle, 30, makeInput());

    // 1. Accelerate
    stepVehicle(physics, vehicle, 120, makeInput({ throttle: 1 }));
    const topSpeed = vehicle.getSpeedKmh();
    expect(topSpeed).toBeGreaterThan(25);
    expect(vehicle.getGearLabel()).toBe("D");

    // 2. Handbrake slows vehicle rapidly
    stepVehicle(physics, vehicle, 60, makeInput({ handbrake: true }));
    expect(vehicle.getSpeedKmh()).toBeLessThan(topSpeed * 0.6);

    // 3. Brake + repeated throttle/brake transitions
    stepVehicle(physics, vehicle, 60, makeInput({ brake: 1 }));
    stepVehicle(physics, vehicle, 30, makeInput({ throttle: 1 }));
    stepVehicle(physics, vehicle, 30, makeInput({ brake: 1 }));
    expect(Number.isFinite(vehicle.getSpeedKmh())).toBe(true);

    // 4. Reset & Reverse from rest
    vehicle.reset(spawn);
    expect(vehicle.getSpeedKmh()).toBe(0);
    const posAfterReset = vehicle.body.translation();
    expect(posAfterReset.x).toBeCloseTo(spawn.x, 3);
    expect(posAfterReset.z).toBeCloseTo(spawn.z, 3);

    stepVehicle(physics, vehicle, 60, makeInput({ brake: 1 }));
    expect(vehicle.getGearLabel()).toBe("R");
    expect(vehicle.getSpeedKmh()).toBeGreaterThan(3);

    // 5. Steering while accelerating
    vehicle.reset(spawn);
    stepVehicle(physics, vehicle, 120, makeInput({ throttle: 1, steer: 1 }));
    const steeredPos = vehicle.body.translation();
    expect(Math.abs(steeredPos.x)).toBeGreaterThan(1.0);

    physics.dispose();
  });

  it("collides with static building colliders, stays responsive, and recovers via reset", async () => {
    const physics = new PhysicsWorld();
    await physics.init();

    // Building wall directly ahead (-Z) at z = -14 (halfDepth = 2 -> front face at z = -12)
    physics.addBuildingColliders([
      {
        centerX: 0,
        centerY: 5,
        centerZ: -14,
        halfWidth: 10,
        halfHeight: 5,
        halfDepth: 2,
      },
    ]);

    const spawn = { x: 0, y: 0.5, z: 0, yaw: 0 };
    const vehicle = new VehicleController(physics, spawn);
    stepVehicle(physics, vehicle, 20, makeInput());

    // Drive straight into building
    stepVehicle(physics, vehicle, 180, makeInput({ throttle: 1 }));
    const impactPos = vehicle.body.translation();

    // Vehicle must not pass through the building wall (z = -14)
    expect(impactPos.z).toBeGreaterThan(-12.5);

    // Vehicle remains responsive: reverse away from wall
    stepVehicle(physics, vehicle, 90, makeInput({ brake: 1 }));
    const reversedPos = vehicle.body.translation();
    expect(reversedPos.z).toBeGreaterThan(impactPos.z + 0.5);

    // Reset recovers cleanly to spawn
    vehicle.reset(spawn);
    const resetPos = vehicle.body.translation();
    expect(resetPos.z).toBeCloseTo(spawn.z, 2);

    physics.dispose();
  });

  it("produces deterministic results across identical simulation runs", async () => {
    const runScenario = async (): Promise<{ x: number; z: number; speed: number }> => {
      const physics = new PhysicsWorld();
      await physics.init();
      const vehicle = new VehicleController(physics, { x: 0, y: 0.5, z: 0, yaw: 0 });
      stepVehicle(physics, vehicle, 30, makeInput());
      stepVehicle(physics, vehicle, 90, makeInput({ throttle: 1, steer: 0.5 }));
      stepVehicle(physics, vehicle, 30, makeInput({ brake: 1 }));
      const pos = vehicle.body.translation();
      const speed = vehicle.getSpeedKmh();
      physics.dispose();
      return { x: pos.x, z: pos.z, speed };
    };

    const runA = await runScenario();
    const runB = await runScenario();

    expect(runA.x).toBeCloseTo(runB.x, 4);
    expect(runA.z).toBeCloseTo(runB.z, 4);
    expect(runA.speed).toBe(runB.speed);
  });
});
