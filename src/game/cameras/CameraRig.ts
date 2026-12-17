import type RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { CameraMode } from "../../shared/types.ts";
import type { PhysicsWorld } from "../physics/PhysicsWorld.ts";

export interface CameraRigOptions {
  chaseDistance?: number;
  chaseHeight?: number;
  lookAheadDistance?: number;
  cockpitOffset?: THREE.Vector3;
}

const MAX_COCKPIT_YAW_RAD = THREE.MathUtils.degToRad(70);
const MIN_COCKPIT_PITCH_RAD = THREE.MathUtils.degToRad(-25);
const MAX_COCKPIT_PITCH_RAD = THREE.MathUtils.degToRad(30);

/**
 * Dual-mode vehicle camera rig:
 * - thirdPerson: damped chase camera with look-ahead and Rapier raycast collision avoidance
 * - cockpit: interior driver anchor with clamped mouse look
 */
export class CameraRig {
  private mode: CameraMode = "thirdPerson";
  private chaseDistance: number;
  private readonly chaseHeight: number;
  private readonly lookAheadDistance: number;
  private readonly cockpitOffset: THREE.Vector3;

  private cockpitYaw = 0;
  private cockpitPitch = 0;
  private initialized = false;

  private readonly currentCamPos = new THREE.Vector3();
  private readonly currentLookAt = new THREE.Vector3();

  private readonly tmpForward = new THREE.Vector3();
  private readonly tmpFocus = new THREE.Vector3();
  private readonly tmpDesiredPos = new THREE.Vector3();
  private readonly tmpDesiredLook = new THREE.Vector3();
  private readonly tmpRayDir = new THREE.Vector3();
  private readonly tmpEuler = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly tmpLookQuat = new THREE.Quaternion();

  constructor(options: CameraRigOptions = {}) {
    this.chaseDistance = options.chaseDistance ?? 7.5;
    this.chaseHeight = options.chaseHeight ?? 3.0;
    this.lookAheadDistance = options.lookAheadDistance ?? 6.0;
    this.cockpitOffset = options.cockpitOffset ?? new THREE.Vector3(-0.36, 1.18, -0.05);
  }

  getMode(): CameraMode {
    return this.mode;
  }

  setMode(mode: CameraMode): void {
    if (this.mode !== mode) {
      this.mode = mode;
      this.cockpitYaw = 0;
      this.cockpitPitch = 0;
    }
  }

  setChaseDistance(distance: number): void {
    this.chaseDistance = THREE.MathUtils.clamp(distance, 4.5, 14);
  }

  applyLookDelta(deltaX: number, deltaY: number, sensitivity = 0.0025): void {
    if (this.mode !== "cockpit") {
      return;
    }
    this.cockpitYaw = THREE.MathUtils.clamp(
      this.cockpitYaw - deltaX * sensitivity,
      -MAX_COCKPIT_YAW_RAD,
      MAX_COCKPIT_YAW_RAD,
    );
    this.cockpitPitch = THREE.MathUtils.clamp(
      this.cockpitPitch - deltaY * sensitivity,
      MIN_COCKPIT_PITCH_RAD,
      MAX_COCKPIT_PITCH_RAD,
    );
  }

  getCockpitLookAngles(): { yaw: number; pitch: number } {
    return { yaw: this.cockpitYaw, pitch: this.cockpitPitch };
  }

  reset(): void {
    this.cockpitYaw = 0;
    this.cockpitPitch = 0;
    this.initialized = false;
  }

  update(
    camera: THREE.PerspectiveCamera,
    vehiclePos: THREE.Vector3,
    vehicleQuat: THREE.Quaternion,
    speedMs: number,
    deltaSeconds: number,
    physics?: PhysicsWorld,
    excludeBody?: RAPIER.RigidBody,
  ): void {
    this.tmpForward.set(0, 0, -1).applyQuaternion(vehicleQuat).normalize();

    if (this.mode === "thirdPerson") {
      this.tmpFocus.set(vehiclePos.x, vehiclePos.y + 1.4, vehiclePos.z);

      const speedLookAhead = THREE.MathUtils.clamp(
        Math.abs(speedMs) * 0.2,
        0,
        this.lookAheadDistance,
      );
      this.tmpDesiredLook.copy(this.tmpFocus).addScaledVector(this.tmpForward, speedLookAhead);

      this.tmpDesiredPos.copy(this.tmpFocus).addScaledVector(this.tmpForward, -this.chaseDistance);
      this.tmpDesiredPos.y = Math.max(vehiclePos.y + this.chaseHeight, 0.8);

      // Raycast collision avoidance against buildings and ground
      if (physics) {
        this.tmpRayDir.subVectors(this.tmpDesiredPos, this.tmpFocus);
        const rayLen = this.tmpRayDir.length();
        if (rayLen > 0.1) {
          this.tmpRayDir.divideScalar(rayLen);
          const hit = physics.castWorldRay(
            { x: this.tmpFocus.x, y: this.tmpFocus.y, z: this.tmpFocus.z },
            { x: this.tmpRayDir.x, y: this.tmpRayDir.y, z: this.tmpRayDir.z },
            rayLen,
            excludeBody,
          );
          if (hit && hit.toi < rayLen) {
            const safeDist = Math.max(1.2, hit.toi - 0.35);
            this.tmpDesiredPos.copy(this.tmpFocus).addScaledVector(this.tmpRayDir, safeDist);
          }
        }
      }

      if (!this.initialized) {
        this.currentCamPos.copy(this.tmpDesiredPos);
        this.currentLookAt.copy(this.tmpDesiredLook);
        this.initialized = true;
      } else {
        const posAlpha = 1 - Math.exp(-8 * Math.max(0.001, deltaSeconds));
        const lookAlpha = 1 - Math.exp(-12 * Math.max(0.001, deltaSeconds));
        this.currentCamPos.lerp(this.tmpDesiredPos, posAlpha);
        this.currentLookAt.lerp(this.tmpDesiredLook, lookAlpha);
      }

      camera.position.copy(this.currentCamPos);
      camera.lookAt(this.currentLookAt);
      return;
    }

    // Cockpit mode: fixed interior anchor + clamped mouse look
    this.tmpDesiredPos.copy(this.cockpitOffset).applyQuaternion(vehicleQuat).add(vehiclePos);
    camera.position.copy(this.tmpDesiredPos);

    this.tmpEuler.set(this.cockpitPitch, this.cockpitYaw, 0, "YXZ");
    this.tmpLookQuat.setFromEuler(this.tmpEuler);
    camera.quaternion.copy(vehicleQuat).multiply(this.tmpLookQuat);
    this.initialized = false;
  }
}
