import type RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { WorldBounds } from "../../shared/types.ts";
import type { AssetRegistry } from "../core/AssetRegistry.ts";
import type { TerrainSampler } from "../geography/TerrainSampler.ts";
import type { PhysicsWorld } from "../physics/PhysicsWorld.ts";
import type { EnvironmentTextureSet } from "../rendering/ProceduralTextures.ts";
import type { SceneManager } from "../rendering/SceneManager.ts";
import {
  buildChunkBuildings,
  createSharedBuildingMaterials,
  type BuildingMaterials,
} from "./BuildingBuilder.ts";
import { BasicChunkRuntime, httpChunkFetcher, type ChunkDataFetcher } from "./ChunkLifecycle.ts";
import type { ChunkManifestRef, DistrictManifest } from "./ManifestSchemas.ts";
import type { SpawnTransform } from "./NerulWorldBuilder.ts";
import { buildChunkProps } from "./PropBuilder.ts";
import {
  buildChunkRoads,
  createSharedRoadMaterials,
  isDrivableHighway,
  type RoadMaterials,
  type WorldRoadData,
} from "./RoadBuilder.ts";
import { buildTerrainChunk } from "./TerrainBuilder.ts";

export interface StreamManagerOptions {
  loadRadiusMeters?: number;
  unloadRadiusMeters?: number;
  terrainSegments?: number;
  lodDistanceMeters?: number;
  maxConcurrentLoads?: number;
  fetcher?: ChunkDataFetcher;
  onChunkActivated?: (chunkId: string, bounds: WorldBounds, roads: WorldRoadData[]) => void;
  onChunkUnloaded?: (chunkId: string, remainingActiveBounds: WorldBounds[]) => void;
}

interface ManagedChunk {
  ref: ChunkManifestRef;
  runtime: BasicChunkRuntime;
  controller: AbortController | null;
  group: THREE.Group | null;
  rigidBodies: RAPIER.RigidBody[];
}

function distanceToBoundsSq(px: number, pz: number, b: WorldBounds): number {
  const cx = Math.max(b.minX, Math.min(b.maxX, px));
  const cz = Math.max(b.minZ, Math.min(b.maxZ, pz));
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

function disposeGeometriesOnly(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as { geometry?: unknown };
    if (mesh.geometry instanceof THREE.BufferGeometry) {
      mesh.geometry.dispose();
    }
  });
}

/**
 * Player-position and direction-prioritized multi-chunk streaming manager.
 * Builds terrain, roads, buildings, and props exclusively from each chunk's
 * verified payload, and coordinates Rapier collider + traffic lifecycles.
 */
export class WorldStreamManager {
  private readonly sampler: TerrainSampler;
  private readonly sceneManager: SceneManager;
  private readonly physics: PhysicsWorld;
  private readonly assets: AssetRegistry;
  private readonly fetcher: ChunkDataFetcher;
  private readonly onChunkActivated?: (
    chunkId: string,
    bounds: WorldBounds,
    roads: WorldRoadData[],
  ) => void;
  private readonly onChunkUnloaded?: (
    chunkId: string,
    remainingActiveBounds: WorldBounds[],
  ) => void;

  private readonly loadRadiusSq: number;
  private readonly unloadRadiusSq: number;
  private readonly terrainSegments: number;
  private readonly lodDistanceMeters: number;
  private readonly maxConcurrentLoads: number;

  private readonly terrainMat: THREE.MeshStandardMaterial;
  private readonly roadMats: RoadMaterials;
  private readonly buildingMats: BuildingMaterials;
  private readonly chunks = new Map<string, ManagedChunk>();

  private activeLoadingCount = 0;
  private disposed = false;

  constructor(
    manifest: DistrictManifest,
    sampler: TerrainSampler,
    sceneManager: SceneManager,
    physics: PhysicsWorld,
    assets: AssetRegistry,
    textures: EnvironmentTextureSet,
    options: StreamManagerOptions = {},
  ) {
    this.sampler = sampler;
    this.sceneManager = sceneManager;
    this.physics = physics;
    this.assets = assets;
    this.fetcher = options.fetcher ?? httpChunkFetcher;
    this.onChunkActivated = options.onChunkActivated;
    this.onChunkUnloaded = options.onChunkUnloaded;

    const loadRadius = options.loadRadiusMeters ?? 650;
    const unloadRadius = options.unloadRadiusMeters ?? 950;
    this.loadRadiusSq = loadRadius * loadRadius;
    this.unloadRadiusSq = unloadRadius * unloadRadius;
    this.terrainSegments = options.terrainSegments ?? 20;
    this.lodDistanceMeters = options.lodDistanceMeters ?? 750;
    this.maxConcurrentLoads = options.maxConcurrentLoads ?? 2;

    this.terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    });
    this.roadMats = createSharedRoadMaterials(textures);
    this.buildingMats = createSharedBuildingMaterials(textures);

    for (const ref of manifest.chunks) {
      this.chunks.set(ref.chunkId, {
        ref,
        runtime: new BasicChunkRuntime(ref, this.fetcher),
        controller: null,
        group: null,
        rigidBodies: [],
      });
    }
  }

  getActiveChunkIds(): string[] {
    const active: string[] = [];
    for (const [id, rec] of this.chunks.entries()) {
      if (rec.runtime.state === "active") {
        active.push(id);
      }
    }
    return active;
  }

  getActiveBounds(): WorldBounds[] {
    const bounds: WorldBounds[] = [];
    for (const rec of this.chunks.values()) {
      if (rec.runtime.state === "active") {
        bounds.push(rec.ref.bounds);
      }
    }
    return bounds;
  }

  getActiveChunkCount(): number {
    let count = 0;
    for (const rec of this.chunks.values()) {
      if (rec.runtime.state === "active") {
        count++;
      }
    }
    return count;
  }

  /**
   * Computes a road-aligned spawn transform from the currently loaded chunks.
   */
  getSpawnTransform(nearX = 0, nearZ = 0): SpawnTransform {
    let bestDist = Infinity;
    let bestSpawn: SpawnTransform = {
      x: nearX,
      y: this.sampler.sampleHeight(nearX, nearZ) + 0.6,
      z: nearZ,
      yaw: 0,
    };

    for (const rec of this.chunks.values()) {
      const payload = rec.runtime.getPayload();
      if (!payload) {
        continue;
      }
      for (const road of payload.roads) {
        if (!isDrivableHighway(road.highwayType)) {
          continue;
        }
        for (let i = 0; i < road.points.length - 1; i++) {
          const a = road.points[i];
          const b = road.points[i + 1];
          if (!a || !b) {
            continue;
          }
          const midX = (a.x + b.x) * 0.5;
          const midZ = (a.z + b.z) * 0.5;
          const dist = Math.hypot(midX - nearX, midZ - nearZ);
          if (dist < bestDist) {
            bestDist = dist;
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            bestSpawn = {
              x: midX,
              y: this.sampler.sampleHeight(midX, midZ) + 0.6,
              z: midZ,
              yaw: Math.atan2(-dx, -dz),
            };
          }
        }
      }
    }

    return bestSpawn;
  }

  async loadInitialChunks(spawnPos: THREE.Vector3): Promise<void> {
    const candidates = this.rankChunks(spawnPos, new THREE.Vector3(0, 0, -1));
    const initial = candidates.filter((c) => c.distSq <= this.loadRadiusSq).slice(0, 4);
    await Promise.all(initial.map((c) => this.loadAndActivateChunk(c.chunk)));
  }

  update(playerPos: THREE.Vector3, playerForward: THREE.Vector3): void {
    if (this.disposed) {
      return;
    }

    const ranked = this.rankChunks(playerPos, playerForward);

    // 1. Unload distant chunks
    for (const { chunk, distSq } of ranked) {
      if (distSq > this.unloadRadiusSq && chunk.runtime.state !== "unloaded") {
        this.unloadChunk(chunk);
      }
    }

    // 2. Load nearby chunks prioritized by distance + forward travel direction
    for (const { chunk, distSq } of ranked) {
      if (this.activeLoadingCount >= this.maxConcurrentLoads) {
        break;
      }
      if (distSq <= this.loadRadiusSq && chunk.runtime.state === "unloaded") {
        void this.loadAndActivateChunk(chunk);
      }
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    for (const chunk of this.chunks.values()) {
      this.unloadChunk(chunk);
    }
    this.chunks.clear();
    this.terrainMat.dispose();
    this.roadMats.asphalt.dispose();
    this.roadMats.pavement.dispose();
    this.roadMats.footpath.dispose();
    this.buildingMats.warm.dispose();
    this.buildingMats.cool.dispose();
  }

  private rankChunks(
    playerPos: THREE.Vector3,
    playerForward: THREE.Vector3,
  ): Array<{ chunk: ManagedChunk; distSq: number; score: number }> {
    const ranked: Array<{ chunk: ManagedChunk; distSq: number; score: number }> = [];
    for (const chunk of this.chunks.values()) {
      const b = chunk.ref.bounds;
      const distSq = distanceToBoundsSq(playerPos.x, playerPos.z, b);
      const cx = (b.minX + b.maxX) * 0.5;
      const cz = (b.minZ + b.maxZ) * 0.5;
      const toChunkX = cx - playerPos.x;
      const toChunkZ = cz - playerPos.z;
      const len = Math.hypot(toChunkX, toChunkZ) || 1;
      const dot = (toChunkX / len) * playerForward.x + (toChunkZ / len) * playerForward.z;
      const score = Math.sqrt(distSq) - Math.max(0, dot) * 150;
      ranked.push({ chunk, distSq, score });
    }
    ranked.sort((a, b) => a.score - b.score);
    return ranked;
  }

  private async loadAndActivateChunk(chunk: ManagedChunk): Promise<void> {
    if (this.disposed || chunk.runtime.state !== "unloaded") {
      return;
    }

    const controller = new AbortController();
    chunk.controller = controller;
    this.activeLoadingCount++;

    try {
      await chunk.runtime.load(controller.signal);
      if (this.isCancelled(controller)) {
        chunk.runtime.dispose();
        return;
      }

      const payload = chunk.runtime.getPayload();
      if (!payload) {
        return;
      }

      const bounds = chunk.ref.bounds;
      const group = new THREE.Group();
      group.name = `streamed-${chunk.ref.chunkId}`;

      // 1. Terrain + Rapier heightfield
      const terrain = buildTerrainChunk(
        bounds,
        this.sampler,
        this.terrainSegments,
        this.terrainMat,
      );
      group.add(terrain.mesh);
      const terrainBody = this.physics.addTerrainHeightfield(terrain.heightfield);
      chunk.rigidBodies.push(terrainBody);

      // 2. Classified Roads from chunk payload
      const roadsGroup = buildChunkRoads(payload.roads, bounds, this.sampler, this.roadMats);
      group.add(roadsGroup);

      // 3. Buildings + Colliders from chunk payload
      const { lod, colliders } = buildChunkBuildings(
        payload.buildings,
        payload.roads,
        bounds,
        this.sampler,
        this.buildingMats,
        this.lodDistanceMeters,
      );
      group.add(lod);
      const bldgBodies = this.physics.addBuildingColliders(colliders);
      chunk.rigidBodies.push(...bldgBodies);

      // 4. Instanced Props from chunk payload
      const { group: propGroup, bollardMatrices } = buildChunkProps(
        payload.roads,
        colliders,
        bounds,
        this.sampler,
      );
      group.add(propGroup);

      await this.attachBollards(group, bollardMatrices);
      if (this.isCancelled(controller)) {
        disposeGeometriesOnly(group);
        for (const body of chunk.rigidBodies) {
          this.physics.removeRigidBody(body);
        }
        chunk.rigidBodies = [];
        chunk.runtime.dispose();
        return;
      }

      chunk.group = group;
      this.sceneManager.addStatic(group);
      chunk.runtime.activate();
      this.onChunkActivated?.(chunk.ref.chunkId, bounds, payload.roads);
    } catch {
      // Failed chunks remain in "failed" or "unloaded" state without crashing the runtime.
    } finally {
      if (chunk.controller === controller) {
        chunk.controller = null;
      }
      this.activeLoadingCount = Math.max(0, this.activeLoadingCount - 1);
    }
  }

  private isCancelled(controller: AbortController): boolean {
    return this.disposed || controller.signal.aborted;
  }

  private findFirstMesh(root: THREE.Object3D): THREE.Mesh | null {
    let found: THREE.Mesh | null = null;
    root.traverse((child) => {
      if (!found && child instanceof THREE.Mesh) {
        found = child;
      }
    });
    return found;
  }

  private async attachBollards(group: THREE.Group, matrices: THREE.Matrix4[]): Promise<void> {
    if (matrices.length === 0 || !this.assets.has("prop.bollard.nerul01")) {
      return;
    }
    try {
      const gltf = await this.assets.load<GLTF>("prop.bollard.nerul01");
      const meshRef = this.findFirstMesh(gltf.scene);
      if (!meshRef) {
        return;
      }
      const instanced = new THREE.InstancedMesh(
        meshRef.geometry,
        meshRef.material,
        matrices.length,
      );
      instanced.castShadow = true;
      matrices.forEach((m, idx) => {
        instanced.setMatrixAt(idx, m);
      });
      instanced.instanceMatrix.needsUpdate = true;
      group.add(instanced);
    } catch {
      // Optional prop failure does not block chunk activation.
    }
  }

  private unloadChunk(chunk: ManagedChunk): void {
    chunk.controller?.abort();
    chunk.controller = null;

    const wasActive = chunk.runtime.state === "active";

    if (chunk.group) {
      this.sceneManager.staticLayer.remove(chunk.group);
      disposeGeometriesOnly(chunk.group);
      chunk.group = null;
    }

    for (const body of chunk.rigidBodies) {
      this.physics.removeRigidBody(body);
    }
    chunk.rigidBodies = [];

    chunk.runtime.dispose();

    if (wasActive) {
      this.onChunkUnloaded?.(chunk.ref.chunkId, this.getActiveBounds());
    }
  }
}
