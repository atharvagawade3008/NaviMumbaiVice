import * as THREE from "three";
import nerulSampleData from "../../data/nerul-sample/nerul-osm-sample.json";
import type { EnvironmentTextureSet } from "../rendering/ProceduralTextures.ts";

interface LocalPt {
  x: number;
  y: number;
  z: number;
}

interface SampleRoad {
  osmId: number;
  highwayType: string;
  name: string | null;
  lanes: number | null;
  points: LocalPt[];
}

interface SampleBuilding {
  osmId: number;
  buildingType: string;
  name: string | null;
  heightMeters: number;
  heightInferred: boolean;
  footprint: LocalPt[];
}

interface SampleDataset {
  roads: SampleRoad[];
  buildings: SampleBuilding[];
}

export interface BuildingColliderBox {
  centerX: number;
  centerY: number;
  centerZ: number;
  halfWidth: number;
  halfHeight: number;
  halfDepth: number;
}

export interface SpawnTransform {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface NerulWorldResult {
  worldGroup: THREE.Group;
  buildingColliders: BuildingColliderBox[];
  spawn: SpawnTransform;
  bollardTransforms: THREE.Matrix4[];
}

function getRoadWidth(road: SampleRoad): number {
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
    default:
      return 3.5;
  }
}

function appendRibbonMeshData(
  points: LocalPt[],
  width: number,
  yHeight: number,
  positions: number[],
  normals: number[],
  uvs: number[],
  indices: number[],
): void {
  const halfW = width / 2;
  let accumulatedLength = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    if (!p0 || !p1) {
      continue;
    }

    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 0.05) {
      continue;
    }

    const nx = -dz / segLen;
    const nz = dx / segLen;

    const baseVertex = positions.length / 3;
    const v0 = accumulatedLength / 10;
    const v1 = (accumulatedLength + segLen) / 10;
    accumulatedLength += segLen;

    positions.push(
      p0.x - nx * halfW,
      yHeight,
      p0.z - nz * halfW,
      p0.x + nx * halfW,
      yHeight,
      p0.z + nz * halfW,
      p1.x - nx * halfW,
      yHeight,
      p1.z - nz * halfW,
      p1.x + nx * halfW,
      yHeight,
      p1.z + nz * halfW,
    );

    for (let k = 0; k < 4; k++) {
      normals.push(0, 1, 0);
    }

    uvs.push(0, v0, 1, v0, 0, v1, 1, v1);

    indices.push(
      baseVertex,
      baseVertex + 1,
      baseVertex + 2,
      baseVertex + 1,
      baseVertex + 3,
      baseVertex + 2,
    );
  }
}

function buildBufferGeometryFromData(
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

function mergeBufferGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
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

function findNearestRoadSpawn(roads: SampleRoad[]): SpawnTransform {
  let bestDist = Infinity;
  let bestSpawn: SpawnTransform = { x: 0, y: 0.6, z: 0, yaw: 0 };

  for (const road of roads) {
    if (road.highwayType === "footway" || road.highwayType === "path") {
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
      const dist = Math.hypot(midX, midZ);
      if (dist < bestDist) {
        bestDist = dist;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const yaw = Math.atan2(-dx, -dz);
        bestSpawn = { x: midX, y: 0.6, z: midZ, yaw };
      }
    }
  }

  return bestSpawn;
}

/**
 * Builds the Phase 1 geographically grounded Nerul environment:
 * drivable OSM road ribbons, concrete pavements, extruded buildings with LOD,
 * simplified building colliders, instanced vegetation, and roadside bollard placements.
 */
export function buildNerulWorld(textures: EnvironmentTextureSet): NerulWorldResult {
  const dataset = nerulSampleData as SampleDataset;
  const worldGroup = new THREE.Group();
  worldGroup.name = "nerul-world";

  // 1. Base terrain ground plane
  const groundGeo = new THREE.PlaneGeometry(1600, 1600);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x4b5842,
    roughness: 0.95,
    metalness: 0.02,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.name = "nerul-terrain-ground";
  worldGroup.add(ground);

  // 2. Merged Road & Pavement Ribbons
  const roadPos: number[] = [];
  const roadNorm: number[] = [];
  const roadUv: number[] = [];
  const roadIdx: number[] = [];

  const pavePos: number[] = [];
  const paveNorm: number[] = [];
  const paveUv: number[] = [];
  const paveIdx: number[] = [];

  const bollardTransforms: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (const road of dataset.roads) {
    const width = getRoadWidth(road);
    appendRibbonMeshData(road.points, width, 0.03, roadPos, roadNorm, roadUv, roadIdx);
    appendRibbonMeshData(road.points, width + 3.0, 0.015, pavePos, paveNorm, paveUv, paveIdx);

    if (
      (road.highwayType === "primary" || road.highwayType === "secondary") &&
      bollardTransforms.length < 48
    ) {
      const p0 = road.points[0];
      const p1 = road.points[1];
      if (p0 && p1) {
        const dx = p1.x - p0.x;
        const dz = p1.z - p0.z;
        const len = Math.hypot(dx, dz);
        if (len > 1) {
          const nx = -dz / len;
          const nz = dx / len;
          dummy.position.set(
            p0.x + nx * (width * 0.5 + 0.6),
            0.015,
            p0.z + nz * (width * 0.5 + 0.6),
          );
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          bollardTransforms.push(dummy.matrix.clone());
        }
      }
    }
  }

  const pavementMesh = new THREE.Mesh(
    buildBufferGeometryFromData(pavePos, paveNorm, paveUv, paveIdx),
    new THREE.MeshStandardMaterial({
      map: textures.pavementMap,
      roughness: 0.9,
      metalness: 0.05,
    }),
  );
  pavementMesh.receiveShadow = true;
  pavementMesh.name = "nerul-pavements";
  worldGroup.add(pavementMesh);

  const roadMesh = new THREE.Mesh(
    buildBufferGeometryFromData(roadPos, roadNorm, roadUv, roadIdx),
    new THREE.MeshStandardMaterial({
      map: textures.asphaltMap,
      roughnessMap: textures.asphaltRoughnessMap,
      roughness: 0.85,
      metalness: 0.08,
    }),
  );
  roadMesh.receiveShadow = true;
  roadMesh.name = "nerul-roads";
  worldGroup.add(roadMesh);

  // 3. Procedural Buildings (grouped into 2 merged facade meshes + LOD) & Physics Colliders
  const warmGeos: THREE.BufferGeometry[] = [];
  const coolGeos: THREE.BufferGeometry[] = [];
  const buildingColliders: BuildingColliderBox[] = [];

  for (const [index, bldg] of dataset.buildings.entries()) {
    if (bldg.footprint.length < 3) {
      continue;
    }

    const shape = new THREE.Shape();
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i < bldg.footprint.length; i++) {
      const pt = bldg.footprint[i];
      if (!pt) {
        continue;
      }
      minX = Math.min(minX, pt.x);
      maxX = Math.max(maxX, pt.x);
      minZ = Math.min(minZ, pt.z);
      maxZ = Math.max(maxZ, pt.z);

      if (i === 0) {
        shape.moveTo(pt.x, -pt.z);
      } else {
        shape.lineTo(pt.x, -pt.z);
      }
    }

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: bldg.heightMeters,
      bevelEnabled: false,
    });
    extrudeGeo.rotateX(-Math.PI / 2);

    if (index % 3 === 0 || bldg.buildingType === "commercial") {
      coolGeos.push(extrudeGeo);
    } else {
      warmGeos.push(extrudeGeo);
    }

    const halfWidth = Math.max(0.5, (maxX - minX) * 0.5);
    const halfDepth = Math.max(0.5, (maxZ - minZ) * 0.5);
    const halfHeight = Math.max(1.0, bldg.heightMeters * 0.5);
    buildingColliders.push({
      centerX: (minX + maxX) * 0.5,
      centerY: halfHeight,
      centerZ: (minZ + maxZ) * 0.5,
      halfWidth,
      halfHeight,
      halfDepth,
    });
  }

  const buildingGroup = new THREE.Group();
  buildingGroup.name = "nerul-buildings";

  if (warmGeos.length > 0) {
    const warmMesh = new THREE.Mesh(
      mergeBufferGeometries(warmGeos),
      new THREE.MeshStandardMaterial({
        map: textures.facadeWarmMap,
        roughness: 0.78,
        metalness: 0.08,
      }),
    );
    warmMesh.castShadow = true;
    warmMesh.receiveShadow = true;
    buildingGroup.add(warmMesh);
  }

  if (coolGeos.length > 0) {
    const coolMesh = new THREE.Mesh(
      mergeBufferGeometries(coolGeos),
      new THREE.MeshStandardMaterial({
        map: textures.facadeCoolMap,
        roughness: 0.55,
        metalness: 0.22,
      }),
    );
    coolMesh.castShadow = true;
    coolMesh.receiveShadow = true;
    buildingGroup.add(coolMesh);
  }

  const buildingLod = new THREE.LOD();
  buildingLod.addLevel(buildingGroup, 0);
  buildingLod.addLevel(new THREE.Group(), 850);
  worldGroup.add(buildingLod);

  // 4. Instanced Vegetation (trees along road shoulders)
  const treePoints: Array<{ x: number; z: number; scale: number }> = [];
  for (let i = 0; i < dataset.roads.length && treePoints.length < 180; i += 2) {
    const road = dataset.roads[i];
    if (!road || road.points.length < 2) {
      continue;
    }
    const p0 = road.points[0];
    const p1 = road.points[1];
    if (!p0 || !p1) {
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
    const offset = getRoadWidth(road) * 0.5 + 2.4;
    const tx = p0.x + nx * offset;
    const tz = p0.z + nz * offset;

    // Skip if inside any building collider AABB
    const insideBuilding = buildingColliders.some(
      (b) =>
        Math.abs(tx - b.centerX) < b.halfWidth + 1.5 &&
        Math.abs(tz - b.centerZ) < b.halfDepth + 1.5,
    );
    if (!insideBuilding) {
      treePoints.push({ x: tx, z: tz, scale: 0.85 + ((i * 17) % 5) * 0.12 });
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
      dummy.position.set(tp.x, 0, tp.z);
      dummy.scale.setScalar(tp.scale);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);
      canopies.setMatrixAt(idx, dummy.matrix);
    });

    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    worldGroup.add(trunks, canopies);
  }

  const spawn = findNearestRoadSpawn(dataset.roads);

  return {
    worldGroup,
    buildingColliders,
    spawn,
    bollardTransforms,
  };
}
