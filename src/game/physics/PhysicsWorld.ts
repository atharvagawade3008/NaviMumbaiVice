import RAPIER from "@dimforge/rapier3d-compat";
import type { BuildingColliderBox } from "../world/NerulWorldBuilder.ts";

export const COLLISION_GROUP_WORLD = 0x0001;
export const COLLISION_GROUP_VEHICLE = 0x0002;

export interface RaycastHit {
  toi: number;
  point: { x: number; y: number; z: number };
  normal: { x: number; y: number; z: number };
}

/**
 * Rapier 3D physics world wrapper for static environment colliders,
 * dynamic vehicle bodies, and raycasts (wheels & camera obstruction).
 */
export class PhysicsWorld {
  private rapierWorld: RAPIER.World | null = null;
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) {
      return;
    }
    await RAPIER.init();
    this.rapierWorld = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.createGroundCollider();
    this.initialized = true;
  }

  get world(): RAPIER.World {
    if (!this.rapierWorld) {
      throw new Error("PhysicsWorld has not been initialized.");
    }
    return this.rapierWorld;
  }

  addBuildingColliders(boxes: BuildingColliderBox[]): void {
    const world = this.world;
    const membership = (COLLISION_GROUP_WORLD << 16) | 0xffff;

    for (const box of boxes) {
      const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
        box.centerX,
        box.centerY,
        box.centerZ,
      );
      const body = world.createRigidBody(bodyDesc);
      const colliderDesc = RAPIER.ColliderDesc.cuboid(box.halfWidth, box.halfHeight, box.halfDepth)
        .setCollisionGroups(membership)
        .setFriction(0.6)
        .setRestitution(0.1);
      world.createCollider(colliderDesc, body);
    }
  }

  castWorldRay(
    origin: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    maxToi: number,
    excludeRigidBody?: RAPIER.RigidBody,
  ): RaycastHit | null {
    const world = this.world;
    const ray = new RAPIER.Ray(origin, dir);
    const hit = world.castRayAndGetNormal(
      ray,
      maxToi,
      true,
      undefined,
      undefined,
      undefined,
      excludeRigidBody,
    );
    if (!hit) {
      return null;
    }
    const point = ray.pointAt(hit.timeOfImpact);
    return {
      toi: hit.timeOfImpact,
      point: { x: point.x, y: point.y, z: point.z },
      normal: { x: hit.normal.x, y: hit.normal.y, z: hit.normal.z },
    };
  }

  step(fixedStepSeconds: number): void {
    const world = this.world;
    world.timestep = fixedStepSeconds;
    world.step();
  }

  dispose(): void {
    if (this.rapierWorld) {
      this.rapierWorld.free();
      this.rapierWorld = null;
    }
    this.initialized = false;
  }

  private createGroundCollider(): void {
    const world = this.world;
    const membership = (COLLISION_GROUP_WORLD << 16) | 0xffff;
    const groundBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0),
    );
    const groundCollider = RAPIER.ColliderDesc.cuboid(800, 0.5, 800)
      .setCollisionGroups(membership)
      .setFriction(1.0)
      .setRestitution(0.0);
    world.createCollider(groundCollider, groundBody);
  }
}
