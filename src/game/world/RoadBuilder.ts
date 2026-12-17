import * as THREE from "three";
import type { WorldBounds } from "../../shared/types.ts";
import type { TerrainSampler } from "../geography/TerrainSampler.ts";
import type { EnvironmentTextureSet } from "../rendering/ProceduralTextures.ts";

export interface LocalPoint2D {
  x: number;
  z: number;
}

export interface WorldRoadData {
  osmId: number;
  highwayType: string;
  name: string | null;
  lanes: number | null;
  oneway?: boolean;
  points: LocalPoint2D[];
}

export interface RoadMaterials {
  asphalt: THREE.MeshStandardMaterial;
  pavement: THREE.MeshStandardMaterial;
  footpath: THREE.MeshStandardMaterial;
}

export function createSharedRoadMaterials(textures: EnvironmentTextureSet): RoadMaterials {
  return {
    asphalt: new THREE.MeshStandardMaterial({
      map: textures.asphaltMap,
      roughnessMap: textures.asphaltRoughnessMap,
      roughness: 0.85,
      metalness: 0.08,
    }),
    pavement: new THREE.MeshStandardMaterial({
      map: textures.pavementMap,
      roughness: 0.9,
      metalness: 0.05,
    }),
    footpath: new THREE.MeshStandardMaterial({
      color: 0x8b867e,
      roughness: 0.94,
      metalness: 0.02,
    }),
  };
}

export function getClassifiedRoadWidth(road: WorldRoadData): number {
  if (road.lanes && road.lanes > 0) {
    return Math.min(18, Math.max(4, road.lanes * 3.5));
  }
  switch (road.highwayType) {
    case "trunk":
    case "primary":
      return 11.0;
    case "secondary":
      return 9.5;
    case "tertiary":
      return 8.0;
    case "residential":
    case "unclassified":
      return 6.5;
    case "service":
      return 4.5;
    case "footway":
    case "path":
    case "pedestrian":
      return 2.4;
    default:
      return 5.0;
  }
}

export function isDrivableHighway(highwayType: string): boolean {
  return highwayType !== "footway" && highwayType !== "path" && highwayType !== "steps";
}

function segmentIntersectsBounds(a: LocalPoint2D, b: LocalPoint2D, bounds: WorldBounds): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minZ = Math.min(a.z, b.z);
  const maxZ = Math.max(a.z, b.z);
  return maxX >= bounds.minX && minX <= bounds.maxX && maxZ >= bounds.minZ && minZ <= bounds.maxZ;
}

function appendTerrainRibbon(
  p0: LocalPoint2D,
  p1: LocalPoint2D,
  width: number,
  yOffset: number,
  sampler: TerrainSampler,
  positions: number[],
  normals: number[],
  uvs: number[],
  indices: number[],
  uvStart: number,
): number {
  const dx = p1.x - p0.x;
  const dz = p1.z - p0.z;
  const segLen = Math.hypot(dx, dz);
  if (segLen < 0.05) {
    return uvStart;
  }

  const steps = Math.max(1, Math.ceil(segLen / 12));
  const nx = -dz / segLen;
  const nz = dx / segLen;
  const halfW = width * 0.5;
  let accumUv = uvStart;

  for (let s = 0; s < steps; s++) {
    const t0 = s / steps;
    const t1 = (s + 1) / steps;
    const ax = p0.x + dx * t0;
    const az = p0.z + dz * t0;
    const bx = p0.x + dx * t1;
    const bz = p0.z + dz * t1;

    const subLen = segLen / steps;
    const v0 = accumUv;
    const v1 = accumUv + subLen / 10;
    accumUv = v1;

    const axL = ax - nx * halfW;
    const azL = az - nz * halfW;
    const axR = ax + nx * halfW;
    const azR = az + nz * halfW;
    const bxL = bx - nx * halfW;
    const bzL = bx - nx * halfW ? bz - nz * halfW : bz - nz * halfW;
    const bxR = bx + nx * halfW;
    const bzR = bz + nz * halfW;

    const yAL = sampler.sampleHeight(axL, azL) + yOffset;
    const yAR = sampler.sampleHeight(axR, azR) + yOffset;
    const yBL = sampler.sampleHeight(bxL, bzL) + yOffset;
    const yBR = sampler.sampleHeight(bxR, bzR) + yOffset;

    const base = positions.length / 3;
    positions.push(axL, yAL, azL, axR, yAR, azR, bxL, yBL, bzL, bxR, yBR, bzR);
    for (let k = 0; k < 4; k++) {
      normals.push(0, 1, 0);
    }
    uvs.push(0, v0, 1, v0, 0, v1, 1, v1);
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }

  return accumUv;
}

function appendJunctionPad(
  cx: number,
  cz: number,
  radius: number,
  yOffset: number,
  sampler: TerrainSampler,
  positions: number[],
  normals: number[],
  uvs: number[],
  indices: number[],
): void {
  const sides = 8;
  const centerIdx = positions.length / 3;
  const centerY = sampler.sampleHeight(cx, cz) + yOffset;
  positions.push(cx, centerY, cz);
  normals.push(0, 1, 0);
  uvs.push(0.5, 0.5);

  for (let i = 0; i <= sides; i++) {
    const angle = (i / sides) * Math.PI * 2;
    const px = cx + Math.cos(angle) * radius;
    const pz = cz + Math.sin(angle) * radius;
    const py = sampler.sampleHeight(px, pz) + yOffset;
    positions.push(px, py, pz);
    normals.push(0, 1, 0);
    uvs.push(0.5 + Math.cos(angle) * 0.2, 0.5 + Math.sin(angle) * 0.2);
  }

  for (let i = 1; i <= sides; i++) {
    indices.push(centerIdx, centerIdx + i + 1, centerIdx + i);
  }
}

function toBufferGeometry(
  positions: number[],
  normals: number[],
  uvs: number[],
  indices: number[],
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds terrain-following classified roads, sidewalks/curbs, footpaths, and junction pads
 * for a chunk's bounds.
 */
export function buildChunkRoads(
  roads: WorldRoadData[],
  bounds: WorldBounds,
  sampler: TerrainSampler,
  materials: RoadMaterials,
): THREE.Group {
  const group = new THREE.Group();
  group.name = "chunk-roads";

  const roadPos: number[] = [];
  const roadNorm: number[] = [];
  const roadUv: number[] = [];
  const roadIdx: number[] = [];

  const pavePos: number[] = [];
  const paveNorm: number[] = [];
  const paveUv: number[] = [];
  const paveIdx: number[] = [];

  const footPos: number[] = [];
  const footNorm: number[] = [];
  const footUv: number[] = [];
  const footIdx: number[] = [];

  const endpointCounts = new Map<string, { x: number; z: number; count: number; maxW: number }>();

  for (const road of roads) {
    const width = getClassifiedRoadWidth(road);
    const drivable = isDrivableHighway(road.highwayType);
    let uvRoad = 0;
    let uvPave = 0;
    let uvFoot = 0;

    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      if (!a || !b || !segmentIntersectsBounds(a, b, bounds)) {
        continue;
      }

      if (drivable) {
        uvRoad = appendTerrainRibbon(
          a,
          b,
          width,
          0.08,
          sampler,
          roadPos,
          roadNorm,
          roadUv,
          roadIdx,
          uvRoad,
        );
        uvPave = appendTerrainRibbon(
          a,
          b,
          width + 3.0,
          0.04,
          sampler,
          pavePos,
          paveNorm,
          paveUv,
          paveIdx,
          uvPave,
        );

        for (const pt of [a, b]) {
          const key = `${pt.x.toFixed(1)},${pt.z.toFixed(1)}`;
          const existing = endpointCounts.get(key);
          if (existing) {
            existing.count++;
            existing.maxW = Math.max(existing.maxW, width);
          } else {
            endpointCounts.set(key, { x: pt.x, z: pt.z, count: 1, maxW: width });
          }
        }
      } else {
        uvFoot = appendTerrainRibbon(
          a,
          b,
          width,
          0.03,
          sampler,
          footPos,
          footNorm,
          footUv,
          footIdx,
          uvFoot,
        );
      }
    }
  }

  for (const ep of endpointCounts.values()) {
    if (ep.count >= 3) {
      appendJunctionPad(
        ep.x,
        ep.z,
        ep.maxW * 0.55,
        0.075,
        sampler,
        roadPos,
        roadNorm,
        roadUv,
        roadIdx,
      );
    }
  }

  if (pavePos.length > 0) {
    const paveMesh = new THREE.Mesh(
      toBufferGeometry(pavePos, paveNorm, paveUv, paveIdx),
      materials.pavement,
    );
    paveMesh.receiveShadow = true;
    paveMesh.name = "chunk-pavements";
    group.add(paveMesh);
  }

  if (footPos.length > 0) {
    const footMesh = new THREE.Mesh(
      toBufferGeometry(footPos, footNorm, footUv, footIdx),
      materials.footpath,
    );
    footMesh.receiveShadow = true;
    footMesh.name = "chunk-footpaths";
    group.add(footMesh);
  }

  if (roadPos.length > 0) {
    const roadMesh = new THREE.Mesh(
      toBufferGeometry(roadPos, roadNorm, roadUv, roadIdx),
      materials.asphalt,
    );
    roadMesh.receiveShadow = true;
    roadMesh.name = "chunk-asphalt";
    group.add(roadMesh);
  }

  return group;
}
