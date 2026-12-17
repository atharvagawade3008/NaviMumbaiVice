import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { InputSnapshot } from "../../shared/types.ts";
import { COLLISION_GROUP_VEHICLE, type PhysicsWorld } from "../physics/PhysicsWorld.ts";
import type { SpawnTransform } from "../world/NerulWorldBuilder.ts";

export interface VehicleDefinition {
  massKg: number;
  halfExtents: [number, number, number];
  wheelRadius: number;
  suspensionRestLength: number;
  suspensionStiffness: number;
  suspensionDamping: number;
  maxDriveForce: number;
  maxReverseForce: number;
  brakeForce: number;
  maxSteerAngleRad: number;
  lateralGrip: number;
  handbrakeLateralGrip: number;
}

export const DEFAULT_SEDAN_DEFINITION: VehicleDefinition = {
  massKg: 1350,
  halfExtents: [0.92, 0.42, 2.15],
  wheelRadius: 0.35,
  suspensionRestLength: 0.48,
  suspensionStiffness: 42000,
  suspensionDamping: 4800,
  maxDriveForce: 9200,
  maxReverseForce: 5200,
  brakeForce: 13500,
  maxSteerAngleRad: 0.52,
  lateralGrip: 9.5,
  handbrakeLateralGrip: 2.2,
};

export interface VehicleAudioState {
  rpm: number;
  throttle: number;
  speedKmh: number;
  isBraking: boolean;
}

interface WheelMount {
  name: string;
  localPos: THREE.Vector3;
  isFront: boolean;
  isGrounded: boolean;
  compression: number;
  spinAngle: number;
}

/**
 * Custom raycast-wheel suspension & drivetrain controller on a Rapier dynamic rigid body.
 */
export class VehicleController {
  readonly body: RAPIER.RigidBody;
  readonly definition: VehicleDefinition;
  private readonly physics: PhysicsWorld;
  private readonly wheels: WheelMount[];

  private prevPos = new THREE.Vector3();
  private currPos = new THREE.Vector3();
  private prevQuat = new THREE.Quaternion();
  private currQuat = new THREE.Quaternion();

  private currentSteer = 0;
  private forwardSpeedMs = 0;
  private lastThrottle = 0;
  private lastBraking = false;

  // Reusable math scratch objects to avoid per-frame allocations
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpForward = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly tmpWheelWorld = new THREE.Vector3();
  private readonly tmpRayDir = new THREE.Vector3();
  private readonly tmpVel = new THREE.Vector3();

  constructor(
    physics: PhysicsWorld,
    spawn: SpawnTransform,
    definition: VehicleDefinition = DEFAULT_SEDAN_DEFINITION,
  ) {
    this.physics = physics;
    this.definition = definition;

    const halfY = spawn.y + 0.35;
    const spawnQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      spawn.yaw,
    );

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawn.x, halfY, spawn.z)
      .setRotation({ x: spawnQuat.x, y: spawnQuat.y, z: spawnQuat.z, w: spawnQuat.w })
      .setLinearDamping(0.15)
      .setAngularDamping(1.4)
      .setCanSleep(false);

    this.body = physics.world.createRigidBody(bodyDesc);

    const membership = (COLLISION_GROUP_VEHICLE << 16) | 0xffff;
    const colliderDesc = RAPIER.ColliderDesc.cuboid(
      definition.halfExtents[0],
      definition.halfExtents[1],
      definition.halfExtents[2],
    )
      .setTranslation(0, 0.52, 0)
      .setMass(definition.massKg)
      .setCollisionGroups(membership)
      .setFriction(0.35)
      .setRestitution(0.05);

    physics.world.createCollider(colliderDesc, this.body);

    this.wheels = [
      {
        name: "Wheel_FL",
        localPos: new THREE.Vector3(-0.92, 0.35, -1.35),
        isFront: true,
        isGrounded: false,
        compression: 0,
        spinAngle: 0,
      },
      {
        name: "Wheel_FR",
        localPos: new THREE.Vector3(0.92, 0.35, -1.35),
        isFront: true,
        isGrounded: false,
        compression: 0,
        spinAngle: 0,
      },
      {
        name: "Wheel_RL",
        localPos: new THREE.Vector3(-0.92, 0.35, 1.35),
        isFront: false,
        isGrounded: false,
        compression: 0,
        spinAngle: 0,
      },
      {
        name: "Wheel_RR",
        localPos: new THREE.Vector3(0.92, 0.35, 1.35),
        isFront: false,
        isGrounded: false,
        compression: 0,
        spinAngle: 0,
      },
    ];

    this.capturePose(true);
  }

  reset(spawn: SpawnTransform): void {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spawn.yaw);
    this.body.setTranslation({ x: spawn.x, y: spawn.y + 0.35, z: spawn.z }, true);
    this.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.currentSteer = 0;
    this.forwardSpeedMs = 0;
    this.capturePose(true);
  }

  fixedUpdate(dt: number, input: InputSnapshot): void {
    this.capturePose(false);

    const t = this.body.translation();
    const r = this.body.rotation();
    this.tmpPos.set(t.x, t.y, t.z);
    this.tmpQuat.set(r.x, r.y, r.z, r.w);

    this.tmpForward.set(0, 0, -1).applyQuaternion(this.tmpQuat).normalize();
    this.tmpRight.set(1, 0, 0).applyQuaternion(this.tmpQuat).normalize();
    this.tmpUp.set(0, 1, 0).applyQuaternion(this.tmpQuat).normalize();
    this.tmpRayDir.copy(this.tmpUp).negate();

    const lv = this.body.linvel();
    this.tmpVel.set(lv.x, lv.y, lv.z);
    this.forwardSpeedMs = this.tmpVel.dot(this.tmpForward);

    // Speed-sensitive steering smoothing
    const speedFactor = 1 / (1 + Math.abs(this.forwardSpeedMs) * 0.045);
    const targetSteer = input.steer * this.definition.maxSteerAngleRad * speedFactor;
    this.currentSteer = THREE.MathUtils.lerp(this.currentSteer, targetSteer, Math.min(1, dt * 10));

    let groundedCount = 0;
    const maxRayDist = this.definition.suspensionRestLength + this.definition.wheelRadius;

    for (const wheel of this.wheels) {
      this.tmpWheelWorld.copy(wheel.localPos).applyQuaternion(this.tmpQuat).add(this.tmpPos);
      const hit = this.physics.castWorldRay(
        { x: this.tmpWheelWorld.x, y: this.tmpWheelWorld.y, z: this.tmpWheelWorld.z },
        { x: this.tmpRayDir.x, y: this.tmpRayDir.y, z: this.tmpRayDir.z },
        maxRayDist,
        this.body,
      );

      if (hit) {
        wheel.isGrounded = true;
        groundedCount++;
        const currentLength = Math.max(0, hit.toi - this.definition.wheelRadius);
        const compression = Math.max(0, this.definition.suspensionRestLength - currentLength);
        const compressionVel = (compression - wheel.compression) / Math.max(0.0001, dt);
        wheel.compression = compression;

        const springForce =
          compression * this.definition.suspensionStiffness +
          compressionVel * this.definition.suspensionDamping;

        if (springForce > 0) {
          this.body.applyImpulseAtPoint(
            {
              x: this.tmpUp.x * springForce * dt,
              y: this.tmpUp.y * springForce * dt,
              z: this.tmpUp.z * springForce * dt,
            },
            { x: this.tmpWheelWorld.x, y: this.tmpWheelWorld.y, z: this.tmpWheelWorld.z },
            true,
          );
        }
      } else {
        wheel.isGrounded = false;
        wheel.compression = 0;
      }

      wheel.spinAngle -= (this.forwardSpeedMs / this.definition.wheelRadius) * dt;
    }

    this.lastThrottle = input.throttle;
    this.lastBraking = input.brake > 0 || input.handbrake;

    if (groundedCount > 0) {
      const groundScale = groundedCount / 4;

      // Longitudinal drive / brake / reverse
      let driveForce = 0;
      if (input.throttle > 0) {
        driveForce += input.throttle * this.definition.maxDriveForce;
      }
      if (input.brake > 0) {
        if (this.forwardSpeedMs > 0.8) {
          driveForce -= input.brake * this.definition.brakeForce;
        } else {
          driveForce -= input.brake * this.definition.maxReverseForce;
        }
      }
      if (input.handbrake) {
        driveForce -= Math.sign(this.forwardSpeedMs) * this.definition.brakeForce * 0.8;
      }

      // Aerodynamic + rolling resistance
      const dragForce =
        -this.forwardSpeedMs * 18 - this.forwardSpeedMs * Math.abs(this.forwardSpeedMs) * 0.45;
      const netLongitudinal = (driveForce + dragForce) * groundScale;

      this.body.applyImpulse(
        {
          x: this.tmpForward.x * netLongitudinal * dt,
          y: 0,
          z: this.tmpForward.z * netLongitudinal * dt,
        },
        true,
      );

      // Lateral tyre grip
      const lateralSpeed = this.tmpVel.dot(this.tmpRight);
      const grip = input.handbrake
        ? this.definition.handbrakeLateralGrip
        : this.definition.lateralGrip;
      const lateralImpulse =
        -lateralSpeed * this.definition.massKg * Math.min(1, grip * dt) * groundScale;
      this.body.applyImpulse(
        {
          x: this.tmpRight.x * lateralImpulse,
          y: 0,
          z: this.tmpRight.z * lateralImpulse,
        },
        true,
      );

      // Steering yaw torque
      if (Math.abs(this.forwardSpeedMs) > 0.25) {
        const directionSign = this.forwardSpeedMs >= 0 ? 1 : -1;
        const speedNorm = Math.min(1, Math.abs(this.forwardSpeedMs) / 7);
        const yawTorque = this.currentSteer * 18500 * speedNorm * directionSign * groundScale;
        this.body.applyTorqueImpulse({ x: 0, y: yawTorque * dt, z: 0 }, true);
      }
    }
  }

  syncVisual(alpha: number, vehicleRoot: THREE.Object3D): void {
    vehicleRoot.position.lerpVectors(this.prevPos, this.currPos, alpha);
    vehicleRoot.quaternion.slerpQuaternions(this.prevQuat, this.currQuat, alpha);

    for (const wheel of this.wheels) {
      const node = vehicleRoot.getObjectByName(wheel.name);
      if (node) {
        node.rotation.order = "YXZ";
        node.rotation.y = wheel.isFront ? this.currentSteer : 0;
        node.rotation.x = wheel.spinAngle;
      }
    }

    const steeringWheel = vehicleRoot.getObjectByName("SteeringWheel");
    if (steeringWheel) {
      steeringWheel.rotation.z = -this.currentSteer * 1.6;
    }
  }

  getInterpolatedPose(alpha: number, outPos: THREE.Vector3, outQuat: THREE.Quaternion): void {
    outPos.lerpVectors(this.prevPos, this.currPos, alpha);
    outQuat.slerpQuaternions(this.prevQuat, this.currQuat, alpha);
  }

  getSpeedKmh(): number {
    return Math.round(Math.abs(this.forwardSpeedMs) * 3.6);
  }

  getGearLabel(): string {
    if (this.forwardSpeedMs < -0.3) {
      return "R";
    }
    if (Math.abs(this.forwardSpeedMs) < 0.3) {
      return "N";
    }
    return "D";
  }

  getAudioState(): VehicleAudioState {
    const speedKmh = this.getSpeedKmh();
    const rpm = Math.min(6800, 850 + speedKmh * 48 + this.lastThrottle * 1400);
    return {
      rpm: Math.round(rpm),
      throttle: this.lastThrottle,
      speedKmh,
      isBraking: this.lastBraking,
    };
  }

  private capturePose(initializeBoth: boolean): void {
    const t = this.body.translation();
    const r = this.body.rotation();
    if (initializeBoth) {
      this.prevPos.set(t.x, t.y, t.z);
      this.currPos.set(t.x, t.y, t.z);
      this.prevQuat.set(r.x, r.y, r.z, r.w);
      this.currQuat.set(r.x, r.y, r.z, r.w);
    } else {
      this.prevPos.copy(this.currPos);
      this.prevQuat.copy(this.currQuat);
      this.currPos.set(t.x, t.y, t.z);
      this.currQuat.set(r.x, r.y, r.z, r.w);
    }
  }
}
