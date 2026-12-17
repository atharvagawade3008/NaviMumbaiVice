import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

interface BoxPart {
  name: string;
  materialIndex: number;
  center: [number, number, number];
  size: [number, number, number];
}

interface BuiltMeshData {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint16Array;
  min: [number, number, number];
  max: [number, number, number];
}

function makeBoxGeometry(
  size: [number, number, number],
  offset: [number, number, number] = [0, 0, 0],
): BuiltMeshData {
  const hx = size[0] / 2;
  const hy = size[1] / 2;
  const hz = size[2] / 2;
  const [ox, oy, oz] = offset;

  const positions = new Float32Array([
    // +Z
    ox - hx,
    oy - hy,
    oz + hz,
    ox + hx,
    oy - hy,
    oz + hz,
    ox + hx,
    oy + hy,
    oz + hz,
    ox - hx,
    oy + hy,
    oz + hz,
    // -Z
    ox + hx,
    oy - hy,
    oz - hz,
    ox - hx,
    oy - hy,
    oz - hz,
    ox - hx,
    oy + hy,
    oz - hz,
    ox + hx,
    oy + hy,
    oz - hz,
    // +Y
    ox - hx,
    oy + hy,
    oz + hz,
    ox + hx,
    oy + hy,
    oz + hz,
    ox + hx,
    oy + hy,
    oz - hz,
    ox - hx,
    oy + hy,
    oz - hz,
    // -Y
    ox - hx,
    oy - hy,
    oz - hz,
    ox + hx,
    oy - hy,
    oz - hz,
    ox + hx,
    oy - hy,
    oz + hz,
    ox - hx,
    oy - hy,
    oz + hz,
    // +X
    ox + hx,
    oy - hy,
    oz + hz,
    ox + hx,
    oy - hy,
    oz - hz,
    ox + hx,
    oy + hy,
    oz - hz,
    ox + hx,
    oy + hy,
    oz + hz,
    // -X
    ox - hx,
    oy - hy,
    oz - hz,
    ox - hx,
    oy - hy,
    oz + hz,
    ox - hx,
    oy + hy,
    oz + hz,
    ox - hx,
    oy + hy,
    oz - hz,
  ]);

  const normals = new Float32Array([
    0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 1, 0, 0, 1, 0, 0,
    1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1,
    0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0,
  ]);

  const indices = new Uint16Array([
    0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11, 12, 13, 14, 12, 14, 15, 16, 17, 18, 16,
    18, 19, 20, 21, 22, 20, 22, 23,
  ]);

  return {
    positions,
    normals,
    indices,
    min: [ox - hx, oy - hy, oz - hz],
    max: [ox + hx, oy + hy, oz + hz],
  };
}

function buildSedanGlb(): Uint8Array {
  // Forward is -Z, Right is +X, Up is +Y
  const parts: BoxPart[] = [
    // Main lower body
    { name: "ChassisLower", materialIndex: 0, center: [0, 0.48, 0], size: [1.86, 0.56, 4.35] },
    // Cabin roof
    { name: "CabinRoof", materialIndex: 0, center: [0, 1.33, 0.2], size: [1.46, 0.08, 1.85] },
    // Pillars & rear deck
    { name: "CabinGlass", materialIndex: 1, center: [0, 1.04, 0.18], size: [1.44, 0.52, 1.78] },
    // Interior dashboard (visible in cockpit view)
    { name: "Dashboard", materialIndex: 2, center: [0, 0.86, -0.58], size: [1.38, 0.22, 0.42] },
    // Steering wheel
    {
      name: "SteeringWheel",
      materialIndex: 2,
      center: [-0.36, 0.98, -0.35],
      size: [0.34, 0.34, 0.06],
    },
    // Headlights
    {
      name: "Headlight_L",
      materialIndex: 3,
      center: [-0.66, 0.56, -2.18],
      size: [0.34, 0.14, 0.04],
    },
    {
      name: "Headlight_R",
      materialIndex: 3,
      center: [0.66, 0.56, -2.18],
      size: [0.34, 0.14, 0.04],
    },
    // Taillights
    {
      name: "Taillight_L",
      materialIndex: 4,
      center: [-0.66, 0.58, 2.18],
      size: [0.36, 0.14, 0.04],
    },
    { name: "Taillight_R", materialIndex: 4, center: [0.66, 0.58, 2.18], size: [0.36, 0.14, 0.04] },
    // 4 separate wheel nodes (centred at local origin for rotation)
    { name: "Wheel_FL", materialIndex: 2, center: [-0.96, 0.35, -1.35], size: [0.26, 0.7, 0.7] },
    { name: "Wheel_FR", materialIndex: 2, center: [0.96, 0.35, -1.35], size: [0.26, 0.7, 0.7] },
    { name: "Wheel_RL", materialIndex: 2, center: [-0.96, 0.35, 1.35], size: [0.26, 0.7, 0.7] },
    { name: "Wheel_RR", materialIndex: 2, center: [0.96, 0.35, 1.35], size: [0.26, 0.7, 0.7] },
  ];

  const bufferChunks: Uint8Array[] = [];
  const bufferViews: Array<Record<string, number>> = [];
  const accessors: Array<Record<string, unknown>> = [];
  const meshes: Array<Record<string, unknown>> = [];
  const nodes: Array<Record<string, unknown>> = [];
  let byteOffset = 0;

  for (const [idx, part] of parts.entries()) {
    const geom = makeBoxGeometry(part.size);
    const posBytes = new Uint8Array(geom.positions.buffer);
    const normBytes = new Uint8Array(geom.normals.buffer);
    const idxBytes = new Uint8Array(geom.indices.buffer);

    const posViewIdx = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset, byteLength: posBytes.byteLength, target: 34962 });
    bufferChunks.push(posBytes);
    byteOffset += posBytes.byteLength;

    const normViewIdx = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset, byteLength: normBytes.byteLength, target: 34962 });
    bufferChunks.push(normBytes);
    byteOffset += normBytes.byteLength;

    const idxViewIdx = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset, byteLength: idxBytes.byteLength, target: 34963 });
    bufferChunks.push(idxBytes);
    byteOffset += idxBytes.byteLength;

    const posAccIdx = accessors.length;
    accessors.push({
      bufferView: posViewIdx,
      componentType: 5126,
      count: 24,
      type: "VEC3",
      min: geom.min,
      max: geom.max,
    });

    const normAccIdx = accessors.length;
    accessors.push({
      bufferView: normViewIdx,
      componentType: 5126,
      count: 24,
      type: "VEC3",
    });

    const idxAccIdx = accessors.length;
    accessors.push({
      bufferView: idxViewIdx,
      componentType: 5123,
      count: 36,
      type: "SCALAR",
    });

    meshes.push({
      name: `${part.name}_Mesh`,
      primitives: [
        {
          attributes: { POSITION: posAccIdx, NORMAL: normAccIdx },
          indices: idxAccIdx,
          material: part.materialIndex,
        },
      ],
    });

    nodes.push({
      name: part.name,
      mesh: idx,
      translation: part.center,
    });
  }

  const binPadding = (4 - (byteOffset % 4)) % 4;
  const totalBinBytes = byteOffset + binPadding;
  const binBuffer = new Uint8Array(totalBinBytes);
  let writeCursor = 0;
  for (const chunk of bufferChunks) {
    binBuffer.set(chunk, writeCursor);
    writeCursor += chunk.byteLength;
  }

  const gltfJson = {
    asset: { version: "2.0", generator: "NaviMumbaiVice-Phase1-SedanGenerator" },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    materials: [
      {
        name: "SedanPaintCrimson",
        pbrMetallicRoughness: {
          baseColorFactor: [0.82, 0.14, 0.18, 1.0],
          metallicFactor: 0.45,
          roughnessFactor: 0.28,
        },
      },
      {
        name: "CabinTintedGlass",
        pbrMetallicRoughness: {
          baseColorFactor: [0.1, 0.15, 0.22, 0.72],
          metallicFactor: 0.1,
          roughnessFactor: 0.12,
        },
        alphaMode: "BLEND",
      },
      {
        name: "TrimAndTyres",
        pbrMetallicRoughness: {
          baseColorFactor: [0.12, 0.13, 0.15, 1.0],
          metallicFactor: 0.15,
          roughnessFactor: 0.78,
        },
      },
      {
        name: "HeadlightEmissive",
        pbrMetallicRoughness: {
          baseColorFactor: [0.95, 0.96, 1.0, 1.0],
          metallicFactor: 0.0,
          roughnessFactor: 0.2,
        },
        emissiveFactor: [0.9, 0.92, 1.0],
      },
      {
        name: "TaillightEmissive",
        pbrMetallicRoughness: {
          baseColorFactor: [0.95, 0.1, 0.1, 1.0],
          metallicFactor: 0.0,
          roughnessFactor: 0.25,
        },
        emissiveFactor: [0.85, 0.08, 0.08],
      },
    ],
    bufferViews,
    accessors,
    buffers: [{ byteLength: totalBinBytes }],
  };

  const jsonString = JSON.stringify(gltfJson);
  const jsonRawBytes = new TextEncoder().encode(jsonString);
  const jsonPadding = (4 - (jsonRawBytes.byteLength % 4)) % 4;
  const jsonChunkLength = jsonRawBytes.byteLength + jsonPadding;

  const totalLength = 12 + 8 + jsonChunkLength + 8 + binBuffer.byteLength;
  const glb = new Uint8Array(totalLength);
  const view = new DataView(glb.buffer);

  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLength, true);

  view.setUint32(12, jsonChunkLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  glb.set(jsonRawBytes, 20);
  for (let i = 0; i < jsonPadding; i++) {
    glb[20 + jsonRawBytes.byteLength + i] = 0x20;
  }

  const binHeaderOffset = 20 + jsonChunkLength;
  view.setUint32(binHeaderOffset, binBuffer.byteLength, true);
  view.setUint32(binHeaderOffset + 4, 0x004e4942, true);
  glb.set(binBuffer, binHeaderOffset + 8);

  return glb;
}

async function main(): Promise<void> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, "../..");
  const sharedDir = path.join(repoRoot, "public/assets/shared");
  const vehiclesDir = path.join(sharedDir, "vehicles");
  await mkdir(vehiclesDir, { recursive: true });

  const glbBytes = buildSedanGlb();
  const glbPath = path.join(vehiclesDir, "nerul_sedan01.glb");
  await writeFile(glbPath, glbBytes);

  const hash = createHash("sha256").update(glbBytes).digest("hex");
  const contentHash = `sha256:${hash}`;

  const manifestPath = path.join(sharedDir, "asset-manifest.json");
  const existingManifest = JSON.parse(await readFile(manifestPath, "utf8")) as Array<
    Record<string, unknown>
  >;
  const filtered = existingManifest.filter((e) => e["id"] !== "vehicle.player.sedan01");
  filtered.push({
    id: "vehicle.player.sedan01",
    type: "model",
    url: "/assets/shared/vehicles/nerul_sedan01.glb",
    format: "glb",
    bytes: glbBytes.byteLength,
    contentHash,
    licenceId: "project-authored-cc0",
    tags: ["vehicle", "player", "sedan"],
    lod: 0,
    dependencies: [],
  });
  await writeFile(manifestPath, JSON.stringify(filtered, null, 2), "utf8");

  const catalogPath = path.join(sharedDir, "ASSET_CATALOG.csv");
  const existingCatalog = await readFile(catalogPath, "utf8");
  if (!existingCatalog.includes("vehicle.player.sedan01")) {
    const row =
      "vehicle.player.sedan01,public/assets/shared/vehicles/nerul_sedan01.glb,Navi Mumbai Vice Project,local:tools/asset-validator/createSedanGlb.ts,CC0-1.0,None required,No,Yes,Yes,2026-12-17,Phase1-Agent,Approved";
    await writeFile(catalogPath, `${existingCatalog.trimEnd()}\n${row}\n`, "utf8");
  }

  console.log(`Created nerul_sedan01.glb (${String(glbBytes.byteLength)} bytes, ${contentHash})`);
}

void main();
