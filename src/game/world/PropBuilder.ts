import * as THREE from "three";
import type { WorldBounds } from "../../shared/types.ts";
import type { TerrainSampler } from "../geography/TerrainSampler.ts";
import type { BuildingColliderBox } from "./NerulWorldBuilder.ts";
import { getClassifiedRoadWidth, isDrivableHighway, type WorldRoadData } from "./RoadBuilder.ts";

/**
 * Generates instanced roadside trees and streetlights seated on DEM terrain
 * and filtered against building colliders.
 */
export function buildChunkProps(
  roads: WorldRoadData[],
  colliders: BuildingColliderBox[],
  bounds: WorldBounds,
  sampler: TerrainSampler,
): { group: THREE.Group; bollardMatrices: THREE.Matrix4[] } {
  const group = new THREE.Group();
  group.name = "chunk-props";

  const treePoints: Array<{ x: number; y: number; z: number; scale: number; rotY: number }> = [];
  const lightPoints: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  const bollardMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < roads.length; i++) {
    const road = roads[i];
    if (!road || !isDrivableHighway(road.highwayType) || road.points.length < 2) {
      continue;
    }

    const p0 = road.points[0];
    const p1 = road.points[1];
    if (!p0 || !p1) {
      continue;
    }
    if (p0.x < bounds.minX || p0.x >= bounds.maxX || p0.z < bounds.minZ || p0.z >= bounds.maxZ) {
      continue;
    }

    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const len = Math.hypot(dx, dz);
    if (len < 1) {
      continue;
    }

    const nx = -dz / len;
    const nz = dx / len;
    const width = getClassifiedRoadWidth(road);
    const yaw = Math.atan2(dx, dz);

    const tx = p0.x + nx * (width * 0.5 + 2.4);
    const tz = p0.z + nz * (width * 0.5 + 2.4);

    const insideBuilding = colliders.some(
      (b) =>
        Math.abs(tx - b.centerX) < b.halfWidth + 1.5 &&
        Math.abs(tz - b.centerZ) < b.halfDepth + 1.5,
    );
    if (insideBuilding) {
      continue;
    }

    const ty = sampler.sampleHeight(tx, tz);
    if (i % 2 === 0 && treePoints.length < 90) {
      treePoints.push({
        x: tx,
        y: ty,
        z: tz,
        scale: 0.85 + ((i * 17) % 5) * 0.12,
        rotY: i * 0.7,
      });
    } else if (lightPoints.length < 40) {
      lightPoints.push({ x: tx, y: ty, z: tz, rotY: yaw });
    }

    if (
      (road.highwayType === "primary" || road.highwayType === "secondary") &&
      bollardMatrices.length < 24
    ) {
      const bx = p0.x + nx * (width * 0.5 + 0.6);
      const bz = p0.z + nz * (width * 0.5 + 0.6);
      const by = sampler.sampleHeight(bx, bz);
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bollardMatrices.push(dummy.matrix.clone());
    }
  }

  if (treePoints.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 2.8, 7);
    trunkGeo.translate(0, 1.4, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePoints.length);
    trunks.castShadow = true;

    const canopyGeo = new THREE.ConeGeometry(1.7, 3.6, 8);
    canopyGeo.translate(0, 4.0, 0);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.88 });
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treePoints.length);
    canopies.castShadow = true;

    treePoints.forEach((tp, idx) => {
      dummy.position.set(tp.x, tp.y, tp.z);
      dummy.scale.setScalar(tp.scale);
      dummy.rotation.set(0, tp.rotY, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);
      canopies.setMatrixAt(idx, dummy.matrix);
    });

    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    group.add(trunks, canopies);
  }

  if (lightPoints.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 5.5, 6);
    poleGeo.translate(0, 2.75, 0);
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x555d66,
      metalness: 0.6,
      roughness: 0.4,
    });
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lightPoints.length);

    lightPoints.forEach((lp, idx) => {
      dummy.position.set(lp.x, lp.y, lp.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, lp.rotY, 0);
      dummy.updateMatrix();
      poles.setMatrixAt(idx, dummy.matrix);
    });

    poles.instanceMatrix.needsUpdate = true;
    group.add(poles);
  }

  return { group, bollardMatrices };
}
