import { readFile } from "node:fs/promises";

export interface GlbValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    fileBytes: number;
    nodeCount: number;
    meshCount: number;
    materialCount: number;
    triangleCount: number;
    boundsSize: [number, number, number] | null;
  };
}

interface GltfAccessor {
  count?: number;
  type?: string;
  min?: number[];
  max?: number[];
}

interface GltfPrimitive {
  attributes?: Record<string, number>;
  indices?: number;
  material?: number;
}

interface GltfMesh {
  name?: string;
  primitives?: GltfPrimitive[];
}

interface GltfNode {
  name?: string;
  mesh?: number;
}

interface GltfJson {
  asset?: { version?: string };
  nodes?: GltfNode[];
  meshes?: GltfMesh[];
  materials?: Array<{ name?: string }>;
  accessors?: GltfAccessor[];
}

const GLB_MAGIC = 0x46546c67; // "glTF"
const GLB_JSON_CHUNK_TYPE = 0x4e4f534a; // "JSON"
const MAX_PHASE0_BYTES = 10 * 1024 * 1024;

export function validateGlbBuffer(
  buffer: Uint8Array,
  maxBytes = MAX_PHASE0_BYTES,
): GlbValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (buffer.byteLength < 20) {
    return {
      valid: false,
      errors: ["File is too small to be a valid GLB."],
      warnings,
      stats: {
        fileBytes: buffer.byteLength,
        nodeCount: 0,
        meshCount: 0,
        materialCount: 0,
        triangleCount: 0,
        boundsSize: null,
      },
    };
  }

  if (buffer.byteLength > maxBytes) {
    errors.push(
      `File size ${String(buffer.byteLength)} bytes exceeds limit ${String(maxBytes)} bytes.`,
    );
  }

  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const declaredLength = view.getUint32(8, true);

  if (magic !== GLB_MAGIC) {
    errors.push("Invalid GLB magic header.");
  }
  if (version !== 2) {
    errors.push(`Unsupported glTF version ${String(version)}; expected 2.`);
  }
  if (declaredLength !== buffer.byteLength) {
    errors.push(
      `Declared GLB length (${String(declaredLength)}) does not match file size (${String(buffer.byteLength)}).`,
    );
  }

  const chunk0Length = view.getUint32(12, true);
  const chunk0Type = view.getUint32(16, true);
  if (chunk0Type !== GLB_JSON_CHUNK_TYPE) {
    errors.push("First GLB chunk is not JSON.");
  }

  if (20 + chunk0Length > buffer.byteLength) {
    errors.push("GLB JSON chunk exceeds file bounds.");
    return {
      valid: false,
      errors,
      warnings,
      stats: {
        fileBytes: buffer.byteLength,
        nodeCount: 0,
        meshCount: 0,
        materialCount: 0,
        triangleCount: 0,
        boundsSize: null,
      },
    };
  }

  const jsonBytes = buffer.subarray(20, 20 + chunk0Length);
  const jsonText = new TextDecoder().decode(jsonBytes);
  let gltf: GltfJson;
  try {
    gltf = JSON.parse(jsonText) as GltfJson;
  } catch {
    errors.push("Failed to parse GLB JSON chunk.");
    return {
      valid: false,
      errors,
      warnings,
      stats: {
        fileBytes: buffer.byteLength,
        nodeCount: 0,
        meshCount: 0,
        materialCount: 0,
        triangleCount: 0,
        boundsSize: null,
      },
    };
  }

  const nodes = gltf.nodes ?? [];
  const meshes = gltf.meshes ?? [];
  const materials = gltf.materials ?? [];
  const accessors = gltf.accessors ?? [];

  if (nodes.length === 0) {
    errors.push("GLB contains no nodes.");
  }
  if (meshes.length === 0) {
    errors.push("GLB contains no meshes.");
  }

  for (const [index, node] of nodes.entries()) {
    if (!node.name || node.name.trim().length === 0) {
      warnings.push(`Node at index ${String(index)} has no semantic name.`);
    }
  }

  let triangleCount = 0;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const mesh of meshes) {
    for (const prim of mesh.primitives ?? []) {
      if (prim.material !== undefined && !materials[prim.material]) {
        errors.push(`Primitive references missing material index ${String(prim.material)}.`);
      }

      const posAccessorIndex = prim.attributes?.["POSITION"];
      if (posAccessorIndex === undefined || !accessors[posAccessorIndex]) {
        errors.push("Mesh primitive is missing POSITION accessor.");
      } else {
        const posAcc = accessors[posAccessorIndex];
        if (posAcc.min && posAcc.max && posAcc.min.length === 3 && posAcc.max.length === 3) {
          minX = Math.min(minX, posAcc.min[0] ?? 0);
          minY = Math.min(minY, posAcc.min[1] ?? 0);
          minZ = Math.min(minZ, posAcc.min[2] ?? 0);
          maxX = Math.max(maxX, posAcc.max[0] ?? 0);
          maxY = Math.max(maxY, posAcc.max[1] ?? 0);
          maxZ = Math.max(maxZ, posAcc.max[2] ?? 0);
        }
      }

      if (prim.indices !== undefined && accessors[prim.indices]) {
        triangleCount += Math.floor((accessors[prim.indices]?.count ?? 0) / 3);
      } else if (posAccessorIndex !== undefined && accessors[posAccessorIndex]) {
        triangleCount += Math.floor((accessors[posAccessorIndex]?.count ?? 0) / 3);
      }
    }
  }

  let boundsSize: [number, number, number] | null = null;
  if (Number.isFinite(minX) && Number.isFinite(maxX)) {
    boundsSize = [
      Number((maxX - minX).toFixed(4)),
      Number((maxY - minY).toFixed(4)),
      Number((maxZ - minZ).toFixed(4)),
    ];
    if (boundsSize[0] <= 0 && boundsSize[1] <= 0 && boundsSize[2] <= 0) {
      errors.push("GLB bounding box is zero-sized.");
    }
  } else {
    errors.push("GLB is missing POSITION min/max bounds.");
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      fileBytes: buffer.byteLength,
      nodeCount: nodes.length,
      meshCount: meshes.length,
      materialCount: materials.length,
      triangleCount,
      boundsSize,
    },
  };
}

export async function validateGlbFile(filePath: string): Promise<GlbValidationResult> {
  const bytes = await readFile(filePath);
  return validateGlbBuffer(bytes);
}
