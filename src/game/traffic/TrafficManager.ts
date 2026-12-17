import * as THREE from "three";
import type { WorldBounds } from "../../shared/types.ts";
import type { TerrainSampler } from "../geography/TerrainSampler.ts";
import type { SceneManager } from "../rendering/SceneManager.ts";
import type { RoadGraph, RoadGraphEdge } from "./RoadGraph.ts";

export interface TrafficAgent {
  id: number;
  edgeId: string;
  distanceAlongEdge: number;
  speedMs: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  colorIndex: number;
}

const TRAFFIC_COLORS = [
  new THREE.Color(0xf4f4f6), // white
  new THREE.Color(0x9ca3af), // silver
  new THREE.Color(0x1e3a5f), // navy
  new THREE.Color(0x374151), // charcoal
  new THREE.Color(0xb45309), // taxi amber
];

/**
 * Foundational road-graph AI traffic manager using a single InstancedMesh
 * for low draw-call overhead, forward collision avoidance, and chunk-aware cleanup.
 */
export class TrafficManager {
  private readonly graph: RoadGraph;
  private readonly sampler: TerrainSampler;
  private readonly sceneManager: SceneManager;
  private readonly maxVehicles: number;
  private readonly agents: TrafficAgent[] = [];

  private readonly instancedMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private targetDensityCount: number;
  private nextAgentId = 1;
  private rngState = 1337;
  private disposed = false;

  constructor(
    graph: RoadGraph,
    sampler: TerrainSampler,
    sceneManager: SceneManager,
    maxVehicles = 20,
    initialDensityCount = 12,
  ) {
    this.graph = graph;
    this.sampler = sampler;
    this.sceneManager = sceneManager;
    this.maxVehicles = maxVehicles;
    this.targetDensityCount = Math.min(maxVehicles, Math.max(0, initialDensityCount));

    const bodyGeo = new THREE.BoxGeometry(1.75, 1.15, 4.0);
    bodyGeo.translate(0, 0.72, 0);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.35,
    });

    this.instancedMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, maxVehicles);
    this.instancedMesh.name = "nerul-ai-traffic";
    this.instancedMesh.castShadow = true;
    this.instancedMesh.count = 0;
    this.instancedMesh.frustumCulled = false;

    this.sceneManager.addDynamic(this.instancedMesh);
  }

  setDensityCount(count: number): void {
    this.targetDensityCount = Math.min(this.maxVehicles, Math.max(0, count));
    while (this.agents.length > this.targetDensityCount) {
      this.agents.pop();
    }
    this.syncInstancedMesh();
  }

  getAgents(): readonly TrafficAgent[] {
    return this.agents;
  }

  spawnInChunk(chunkId: string, bounds: WorldBounds, maxPerChunk = 4): number {
    if (this.disposed || this.agents.length >= this.targetDensityCount) {
      return 0;
    }
    const chunkEdges = this.graph.getEdgesForChunk(chunkId).filter((e) => e.lengthMeters >= 15);
    const candidateEdges =
      chunkEdges.length > 0
        ? chunkEdges
        : this.graph.getEdgesInBounds(bounds).filter((e) => e.lengthMeters >= 15);

    if (candidateEdges.length === 0) {
      return 0;
    }

    let spawned = 0;
    let attempts = 0;
    while (
      this.agents.length < this.targetDensityCount &&
      spawned < maxPerChunk &&
      attempts < maxPerChunk * 4
    ) {
      attempts++;
      const edgeIdx = Math.floor(this.nextRandom() * candidateEdges.length);
      const edge = candidateEdges[edgeIdx];
      if (!edge) {
        continue;
      }

      // Avoid spawning duplicate/overlapping vehicles on the same edge
      if (this.agents.some((a) => a.edgeId === edge.id)) {
        continue;
      }

      const dist = edge.lengthMeters * 0.25;
      const agent: TrafficAgent = {
        id: this.nextAgentId++,
        edgeId: edge.id,
        distanceAlongEdge: dist,
        speedMs: edge.speedLimitMs * 0.7,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        colorIndex: this.nextAgentId % TRAFFIC_COLORS.length,
      };
      this.updateAgentPose(agent, edge);
      this.agents.push(agent);
      spawned++;
    }

    this.syncInstancedMesh();
    return spawned;
  }

  cleanupForChunk(chunkId: string, activeBoundsList: WorldBounds[]): void {
    for (let i = this.agents.length - 1; i >= 0; i--) {
      const agent = this.agents[i];
      if (!agent) {
        continue;
      }
      const edge = this.graph.getEdge(agent.edgeId);
      const belongsToUnloadedChunk = !edge || edge.chunkId === chunkId;
      const insideActiveBounds = activeBoundsList.some(
        (b) => agent.x >= b.minX && agent.x <= b.maxX && agent.z >= b.minZ && agent.z <= b.maxZ,
      );
      if (belongsToUnloadedChunk || !insideActiveBounds) {
        this.agents.splice(i, 1);
      }
    }
    this.syncInstancedMesh();
  }

  spawnInBounds(bounds: WorldBounds, count = this.targetDensityCount): number {
    if (this.disposed) {
      return 0;
    }
    const candidateEdges = this.graph.getEdgesInBounds(bounds).filter((e) => e.lengthMeters >= 15);
    if (candidateEdges.length === 0) {
      return 0;
    }

    let spawned = 0;
    while (this.agents.length < this.targetDensityCount && spawned < count) {
      const edgeIdx = Math.floor(this.nextRandom() * candidateEdges.length);
      const edge = candidateEdges[edgeIdx];
      if (!edge) {
        break;
      }

      const dist = edge.lengthMeters * 0.25;
      const agent: TrafficAgent = {
        id: this.nextAgentId++,
        edgeId: edge.id,
        distanceAlongEdge: dist,
        speedMs: edge.speedLimitMs * 0.7,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        colorIndex: this.nextAgentId % TRAFFIC_COLORS.length,
      };
      this.updateAgentPose(agent, edge);
      this.agents.push(agent);
      spawned++;
    }

    this.syncInstancedMesh();
    return spawned;
  }

  cleanupOutsideBounds(activeBoundsList: WorldBounds[]): void {
    if (activeBoundsList.length === 0) {
      this.agents.length = 0;
      this.syncInstancedMesh();
      return;
    }

    for (let i = this.agents.length - 1; i >= 0; i--) {
      const agent = this.agents[i];
      if (!agent) {
        continue;
      }
      const insideAny = activeBoundsList.some(
        (b) => agent.x >= b.minX && agent.x <= b.maxX && agent.z >= b.minZ && agent.z <= b.maxZ,
      );
      if (!insideAny) {
        this.agents.splice(i, 1);
      }
    }
    this.syncInstancedMesh();
  }

  update(dt: number, playerPos: THREE.Vector3): void {
    if (this.disposed || this.agents.length === 0) {
      return;
    }

    for (const agent of this.agents) {
      let edge = this.graph.getEdge(agent.edgeId);
      if (!edge) {
        continue;
      }

      const blocked = this.isBlockedAhead(agent, edge, playerPos);
      const targetSpeed = blocked ? 0 : edge.speedLimitMs;
      const accelRate = blocked ? 8.0 : 3.5;
      agent.speedMs += (targetSpeed - agent.speedMs) * Math.min(1, accelRate * dt);

      agent.distanceAlongEdge += agent.speedMs * dt;

      if (agent.distanceAlongEdge >= edge.lengthMeters) {
        const nextEdge = this.pickNextEdge(edge);
        if (nextEdge) {
          agent.edgeId = nextEdge.id;
          agent.distanceAlongEdge = Math.max(0, agent.distanceAlongEdge - edge.lengthMeters);
          edge = nextEdge;
        } else {
          agent.distanceAlongEdge = 0;
        }
      }

      this.updateAgentPose(agent, edge);
    }

    this.syncInstancedMesh();
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.agents.length = 0;
    this.sceneManager.dynamicLayer.remove(this.instancedMesh);
    this.instancedMesh.geometry.dispose();
    if (Array.isArray(this.instancedMesh.material)) {
      for (const m of this.instancedMesh.material) {
        m.dispose();
      }
    } else {
      this.instancedMesh.material.dispose();
    }
  }

  private isBlockedAhead(
    agent: TrafficAgent,
    edge: RoadGraphEdge,
    playerPos: THREE.Vector3,
  ): boolean {
    const safeGapSq = 11 * 11;

    // Check player vehicle
    const pdx = playerPos.x - agent.x;
    const pdz = playerPos.z - agent.z;
    const pDistSq = pdx * pdx + pdz * pdz;
    if (pDistSq < safeGapSq && pdx * edge.dirX + pdz * edge.dirZ > 0) {
      return true;
    }

    // Check other traffic vehicles
    for (const other of this.agents) {
      if (other.id === agent.id) {
        continue;
      }
      const dx = other.x - agent.x;
      const dz = other.z - agent.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < safeGapSq && dx * edge.dirX + dz * edge.dirZ > 2.0) {
        return true;
      }
    }

    return false;
  }

  private pickNextEdge(current: RoadGraphEdge): RoadGraphEdge | null {
    const outgoing = this.graph.getOutgoingEdges(current.toNodeId);
    if (outgoing.length === 0) {
      return null;
    }
    // Prefer continuing without immediate U-turn when alternatives exist
    const nonUTurn = outgoing.filter((e) => e.toNodeId !== current.fromNodeId);
    const pool = nonUTurn.length > 0 ? nonUTurn : outgoing;
    const idx = Math.floor(this.nextRandom() * pool.length);
    return pool[idx] ?? null;
  }

  private updateAgentPose(agent: TrafficAgent, edge: RoadGraphEdge): void {
    const from = this.graph.getNode(edge.fromNodeId);
    if (!from) {
      return;
    }
    const nx = -edge.dirZ;
    const nz = edge.dirX;
    const x = from.x + edge.dirX * agent.distanceAlongEdge + nx * edge.laneOffsetMeters;
    const z = from.z + edge.dirZ * agent.distanceAlongEdge + nz * edge.laneOffsetMeters;
    agent.x = x;
    agent.z = z;
    agent.y = this.sampler.sampleHeight(x, z);
    agent.yaw = Math.atan2(-edge.dirX, -edge.dirZ);
  }

  private syncInstancedMesh(): void {
    this.instancedMesh.count = this.agents.length;
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (!a) {
        continue;
      }
      this.dummy.position.set(a.x, a.y, a.z);
      this.dummy.rotation.set(0, a.yaw, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.instancedMesh.setMatrixAt(i, this.dummy.matrix);
      const color = TRAFFIC_COLORS[a.colorIndex] ?? TRAFFIC_COLORS[0];
      if (color) {
        this.instancedMesh.setColorAt(i, color);
      }
    }
    this.instancedMesh.instanceMatrix.needsUpdate = true;
    if (this.instancedMesh.instanceColor) {
      this.instancedMesh.instanceColor.needsUpdate = true;
    }
  }

  private nextRandom(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 0x100000000;
  }
}
