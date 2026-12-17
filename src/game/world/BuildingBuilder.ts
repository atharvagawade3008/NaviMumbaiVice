import * as THREE from "three";
import type { WorldBounds } from "../../shared/types.ts";
import type { TerrainSampler } from "../geography/TerrainSampler.ts";
import type { EnvironmentTextureSet } from "../rendering/ProceduralTextures.ts";
import type { BuildingColliderBox } from "./NerulWorldBuilder.ts";
import { getClassifiedRoadWidth, isDrivableHighway, type WorldRoadData } from "./RoadBuilder.ts";

export interface WorldBuildingData {
  osmId: number;
  buildingType: string;
  name: string | null;
  heightMeters: number;
  heightInferred: boolean;
  footprint: Array<{ x: number; z: number }>;
}

export interface BuildingMaterials {
  warm: THREE.MeshStandardMaterial;
  cool: THREE.MeshStandardMaterial;
}

export function createSharedBuildingMaterials(textures: EnvironmentTextureSet): BuildingMaterials {
  return {
    warm: new THREE.MeshStandardMaterial({
      map: textures.facadeWarmMap,
      roughness: 0.78,
      metalness: 0.08,
    }),
    cool: new THREE.MeshStandardMaterial({
      map: textures.facadeCoolMap,
      roughness: 0.55,
      metalness: 0.22,
    }),
  };
}

function pointToSegmentDistSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) {
    return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const projX = ax + t * dx;
  const projZ = az + t * dz;
  return (px - projX) * (px - projX) + (pz - projZ) * (pz - projZ);
}

function overlapsAnyRoad(cx: number, cz: number, roads: WorldRoadData[]): boolean {
  for (const road of roads) {
    if (!isDrivableHighway(road.highwayType)) {
      continue;
    }
    const clearance = getClassifiedRoadWidth(road) * 0.5 + 1.2;
    const clearanceSq = clearance * clearance;
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      if (!a || !b) {
        continue;
      }
      if (pointToSegmentDistSq(cx, cz, a.x, a.z, b.x, b.z) < clearanceSq) {
        return true;
      }
    }
  }
  return false;
}

function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVertices = 0;
  let totalIndices = 0;
  for (const g of geos) {
    const pos = g.getAttribute("position");
    totalVertices += pos.count;
    totalIndices += g.index ? g.index.count : pos.count;
  }

  const mergedPos = new Float32Array(totalVertices * 3);
  const mergedNorm = new Float32Array(totalVertices * 3);
  const mergedUv = new Float32Array(totalVertices * 2);
  const mergedIdx = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geos) {
    const pos = g.getAttribute("position");
    const norm = g.getAttribute("normal");
    const uv = g.getAttribute("uv");
    const count = pos.count;

    mergedPos.set(pos.array, vOffset * 3);
    mergedNorm.set(norm.array, vOffset * 3);
    mergedUv.set(uv.array, vOffset * 2);

    if (g.index) {
      const srcIdx = g.index.array;
      for (let i = 0; i < srcIdx.length; i++) {
        mergedIdx[iOffset + i] = (srcIdx[i] ?? 0) + vOffset;
      }
      iOffset += srcIdx.length;
    } else {
      for (let i = 0; i < count; i++) {
        mergedIdx[iOffset + i] = vOffset + i;
      }
      iOffset += count;
    }

    vOffset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(mergedPos, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(mergedNorm, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(mergedUv, 2));
  merged.setIndex(new THREE.BufferAttribute(mergedIdx, 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds terrain-seated procedural buildings with LOD and simplified Rapier colliders,
 * filtering out footprints whose centroids overlap drivable roads.
 */
export function buildChunkBuildings(
  buildings: WorldBuildingData[],
  roads: WorldRoadData[],
  bounds: WorldBounds,
  sampler: TerrainSampler,
  materials: BuildingMaterials,
  lodDistance = 750,
): { lod: THREE.LOD; colliders: BuildingColliderBox[] } {
  const warmGeos: THREE.BufferGeometry[] = [];
  const coolGeos: THREE.BufferGeometry[] = [];
  const colliders: BuildingColliderBox[] = [];

  for (const [index, bldg] of buildings.entries()) {
    if (bldg.footprint.length < 3) {
      continue;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (const pt of bldg.footprint) {
      minX = Math.min(minX, pt.x);
      maxX = Math.max(maxX, pt.x);
      minZ = Math.min(minZ, pt.z);
      maxZ = Math.max(maxZ, pt.z);
    }

    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    if (cx < bounds.minX || cx >= bounds.maxX || cz < bounds.minZ || cz >= bounds.maxZ) {
      continue;
    }

    if (overlapsAnyRoad(cx, cz, roads)) {
      continue;
    }

    const terrainY = sampler.sampleHeight(cx, cz);
    const baseY = terrainY - 0.6;
    const totalHeight = bldg.heightMeters + 0.6;

    const shape = new THREE.Shape();
    for (let i = 0; i < bldg.footprint.length; i++) {
      const pt = bldg.footprint[i];
      if (!pt) {
        continue;
      }
      if (i === 0) {
        shape.moveTo(pt.x, -pt.z);
      } else {
        shape.lineTo(pt.x, -pt.z);
      }
    }

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: totalHeight,
      bevelEnabled: false,
    });
    extrudeGeo.rotateX(-Math.PI / 2);
    extrudeGeo.translate(0, baseY, 0);

    if (index % 3 === 0 || bldg.buildingType === "commercial") {
      coolGeos.push(extrudeGeo);
    } else {
      warmGeos.push(extrudeGeo);
    }

    const halfWidth = Math.max(0.5, (maxX - minX) * 0.5);
    const halfDepth = Math.max(0.5, (maxZ - minZ) * 0.5);
    const halfHeight = Math.max(1.0, bldg.heightMeters * 0.5);
    colliders.push({
      centerX: cx,
      centerY: terrainY + halfHeight,
      centerZ: cz,
      halfWidth,
      halfHeight,
      halfDepth,
    });
  }

  const buildingGroup = new THREE.Group();
  buildingGroup.name = "chunk-buildings";

  if (warmGeos.length > 0) {
    const warmMesh = new THREE.Mesh(mergeGeometries(warmGeos), materials.warm);
    warmMesh.castShadow = true;
    warmMesh.receiveShadow = true;
    buildingGroup.add(warmMesh);
  }

  if (coolGeos.length > 0) {
    const coolMesh = new THREE.Mesh(mergeGeometries(coolGeos), materials.cool);
    coolMesh.castShadow = true;
    coolMesh.receiveShadow = true;
    buildingGroup.add(coolMesh);
  }

  const lod = new THREE.LOD();
  lod.position.set((bounds.minX + bounds.maxX) * 0.5, 0, (bounds.minZ + bounds.maxZ) * 0.5);
  // Offset buildingGroup back to world origin since geometries are in world coordinates
  buildingGroup.position.set(-lod.position.x, 0, -lod.position.z);
  lod.addLevel(buildingGroup, 0);
  lod.addLevel(new THREE.Group(), lodDistance);

  return { lod, colliders };
}
