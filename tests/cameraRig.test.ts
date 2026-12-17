import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CameraRig } from "../src/game/cameras/CameraRig.ts";

describe("CameraRig (M4)", () => {
  it("defaults to thirdPerson and switches cleanly to cockpit", () => {
    const rig = new CameraRig();
    expect(rig.getMode()).toBe("thirdPerson");

    rig.setMode("cockpit");
    expect(rig.getMode()).toBe("cockpit");
  });

  it("clamps cockpit mouse look within yaw/pitch limits", () => {
    const rig = new CameraRig();
    rig.setMode("cockpit");

    rig.applyLookDelta(10000, -10000, 0.01);
    const angles = rig.getCockpitLookAngles();
    expect(angles.yaw).toBeCloseTo(-THREE.MathUtils.degToRad(70), 4);
    expect(angles.pitch).toBeCloseTo(THREE.MathUtils.degToRad(30), 4);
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
});
