import * as THREE from "three";
import type { WorldBounds } from "../../shared/types.ts";
import type { TerrainSampler } from "../geography/TerrainSampler.ts";

export interface TerrainHeightfieldData {
  nrows: number;
  ncols: number;
  heights: Float32Array;
  scale: { x: number; y: number; z: number };
  centerX: number;
  centerZ: number;
}

export interface BuiltTerrainChunk {
  mesh: THREE.Mesh;
  heightfield: TerrainHeightfieldData;
}

/**
 * Generates a seam-free terrain mesh with slope/elevation vertex-color blending
 * and matching Rapier heightfield collision data for a given chunk's bounds.
 */
export function buildTerrainChunk(
  bounds: WorldBounds,
  sampler: TerrainSampler,
  segments = 24,
  material?: THREE.MeshStandardMaterial,
): BuiltTerrainChunk {
  const width = bounds.maxX - bounds.minX;
  const depth = bounds.maxZ - bounds.minZ;
  const centerX = (bounds.minX + bounds.maxX) * 0.5;
  const centerZ = (bounds.minZ + bounds.maxZ) * 0.5;

  const cols = segments + 1;
  const rows = segments + 1;
  const vertexCount = cols * rows;

  const positions = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const rapierHeights = new Float32Array(vertexCount);

  const lowColor = new THREE.Color(0x4a5d42); // Urban coastal green
  const highColor = new THREE.Color(0x6e6a5e); // Elevated rocky/hillside
  const steepColor = new THREE.Color(0x7c7465); // Slope soil
  const scratchColor = new THREE.Color();

  for (let r = 0; r < rows; r++) {
    const v = r / segments;
    const worldZ = bounds.minZ + v * depth;
    for (let c = 0; c < cols; c++) {
      const u = c / segments;
      const worldX = bounds.minX + u * width;
      const h = sampler.sampleHeight(worldX, worldZ);
      const slope = sampler.sampleSlope(worldX, worldZ);

      const idx = r * cols + c;
      positions[idx * 3] = worldX;
      positions[idx * 3 + 1] = h;
      positions[idx * 3 + 2] = worldZ;

      uvs[idx * 2] = u * 8;
      uvs[idx * 2 + 1] = v * 8;

      // Rapier heightfield expects column-major order: col * rows + row
      rapierHeights[c * rows + r] = h;

      const elevBlend = Math.min(1, Math.max(0, h / 22));
      const slopeBlend = Math.min(1, Math.max(0, slope * 2.2));
      scratchColor
        .copy(lowColor)
        .lerp(highColor, elevBlend)
        .lerp(steepColor, slopeBlend * 0.65);

      colors[idx * 3] = scratchColor.r;
      colors[idx * 3 + 1] = scratchColor.g;
      colors[idx * 3 + 2] = scratchColor.b;
    }
  }

  const indices: number[] = [];
  for (let r = 0; r < segments; r++) {
    for (let c = 0; c < segments; c++) {
      const i0 = r * cols + c;
      const i1 = i0 + 1;
      const i2 = (r + 1) * cols + c;
      const i3 = i2 + 1;
      indices.push(i0, i2, i1, i1, i2, i3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const mat =
    material ??
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = "nerul-terrain-chunk";

  return {
    mesh,
    heightfield: {
      nrows: segments,
      ncols: segments,
      heights: rapierHeights,
      scale: { x: width, y: 1, z: depth },
      centerX,
      centerZ,
    },
  };
}
