import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CameraRig } from "../src/game/cameras/CameraRig.ts";
import { PhysicsWorld } from "../src/game/physics/PhysicsWorld.ts";

describe("CameraRig (M4 + Phase 1.1 Regression)", () => {
  it("defaults to thirdPerson, switches to cockpit, and resets cleanly", () => {
    const rig = new CameraRig();
    expect(rig.getMode()).toBe("thirdPerson");

    rig.setMode("cockpit");
    expect(rig.getMode()).toBe("cockpit");

    rig.applyLookDelta(100, 50, 0.01);
    rig.reset();
    expect(rig.getCockpitLookAngles()).toEqual({ yaw: 0, pitch: 0 });
  });

  it("clamps cockpit mouse look within yaw/pitch limits", () => {
    const rig = new CameraRig();
    rig.setMode("cockpit");

    rig.applyLookDelta(10000, -10000, 0.01);
    const angles = rig.getCockpitLookAngles();
    expect(angles.yaw).toBeCloseTo(-THREE.MathUtils.degToRad(70), 4);
    expect(angles.pitch).toBeCloseTo(THREE.MathUtils.degToRad(30), 4);

    // Look delta is ignored in thirdPerson mode
    rig.setMode("thirdPerson");
    rig.applyLookDelta(500, 500, 0.01);
    expect(rig.getCockpitLookAngles()).toEqual({ yaw: 0, pitch: 0 });
  });

  it("positions chase camera behind vehicle and cockpit camera inside cabin", () => {
    const rig = new CameraRig();
    const camera = new THREE.PerspectiveCamera(65, 16 / 9, 0.1, 500);
    const pos = new THREE.Vector3(10, 0, 20);
    const quat = new THREE.Quaternion();

    rig.update(camera, pos, quat, 10, 1 / 60);
    expect(camera.position.z).toBeGreaterThan(25);
    expect(camera.position.y).toBeGreaterThan(2);

    rig.setMode("cockpit");
    rig.update(camera, pos, quat, 10, 1 / 60);
    expect(camera.position.x).toBeCloseTo(9.64, 2);
    expect(camera.position.y).toBeCloseTo(1.18, 2);
  });

  it("pulls chase camera inward when obstructed by a static building collider", async () => {
    const physics = new PhysicsWorld();
    await physics.init();

    // Vehicle at (0, 0, 0) facing -Z; wall directly behind vehicle at z = +4
    physics.addBuildingColliders([
      {
        centerX: 0,
        centerY: 3,
        centerZ: 5,
        halfWidth: 8,
        halfHeight: 3,
        halfDepth: 1, // front face at z = 4
      },
    ]);
    // Step physics once so Rapier updates its query pipeline with the new static collider
    physics.step(1 / 60);

    const rig = new CameraRig({ chaseDistance: 8, chaseHeight: 2.5 });
    const camera = new THREE.PerspectiveCamera(65, 16 / 9, 0.1, 500);
    const vehiclePos = new THREE.Vector3(0, 0, 0);
    const vehicleQuat = new THREE.Quaternion();

    rig.update(camera, vehiclePos, vehicleQuat, 0, 1 / 60, physics);

    // Camera must be pulled in front of the wall (z < 4.0) rather than clipping behind z = 5
    expect(camera.position.z).toBeLessThan(4.0);
    expect(Number.isFinite(camera.position.x)).toBe(true);
    expect(Number.isFinite(camera.position.y)).toBe(true);

    physics.dispose();
  });
});
