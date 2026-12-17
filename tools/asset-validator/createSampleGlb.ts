import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Generates a minimal, valid glTF 2.0 binary (.glb) roadside bollard prop
 * (0.2m x 0.9m x 0.2m) with PBR material, normals, and indexed triangles.
 */
function buildBoxGlb(width: number, height: number, depth: number): Uint8Array {
  const hw = width / 2;
  const hd = depth / 2;
  const y0 = 0;
  const y1 = height;

  // 24 vertices (4 per face) for crisp face normals
  const positions = new Float32Array([
    // Front (+Z)
    -hw,
    y0,
    hd,
    hw,
    y0,
    hd,
    hw,
    y1,
    hd,
    -hw,
    y1,
    hd,
    // Back (-Z)
    hw,
    y0,
    -hd,
    -hw,
    y0,
    -hd,
    -hw,
    y1,
    -hd,
    hw,
    y1,
    -hd,
    // Top (+Y)
    -hw,
    y1,
    hd,
    hw,
    y1,
    hd,
    hw,
    y1,
    -hd,
    -hw,
    y1,
    -hd,
    // Bottom (-Y)
    -hw,
    y0,
    -hd,
    hw,
    y0,
    -hd,
    hw,
    y0,
    hd,
    -hw,
    y0,
    hd,
    // Right (+X)
    hw,
    y0,
    hd,
    hw,
    y0,
    -hd,
    hw,
    y1,
    -hd,
    hw,
    y1,
    hd,
    // Left (-X)
    -hw,
    y0,
    -hd,
    -hw,
    y0,
    hd,
    -hw,
    y1,
    hd,
    -hw,
    y1,
    -hd,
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

  const posBytes = new Uint8Array(positions.buffer);
  const normBytes = new Uint8Array(normals.buffer);
  const idxBytes = new Uint8Array(indices.buffer);

  const binLengthRaw = posBytes.byteLength + normBytes.byteLength + idxBytes.byteLength;
  const binPadding = (4 - (binLengthRaw % 4)) % 4;
  const binBuffer = new Uint8Array(binLengthRaw + binPadding);
  binBuffer.set(posBytes, 0);
  binBuffer.set(normBytes, posBytes.byteLength);
  binBuffer.set(idxBytes, posBytes.byteLength + normBytes.byteLength);

  const gltfJson = {
    asset: { version: "2.0", generator: "NaviMumbaiVice-Phase0-Generator" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: "prop.bollard.nerul01", mesh: 0 }],
    meshes: [
      {
        name: "BollardMesh",
        primitives: [
          {
            attributes: { POSITION: 0, NORMAL: 1 },
            indices: 2,
            material: 0,
          },
        ],
      },
    ],
    materials: [
      {
        name: "BollardYellowReflective",
        pbrMetallicRoughness: {
          baseColorFactor: [0.95, 0.72, 0.12, 1.0],
          metallicFactor: 0.15,
          roughnessFactor: 0.45,
        },
      },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBytes.byteLength, target: 34962 },
      {
        buffer: 0,
        byteOffset: posBytes.byteLength,
        byteLength: normBytes.byteLength,
        target: 34962,
      },
      {
        buffer: 0,
        byteOffset: posBytes.byteLength + normBytes.byteLength,
        byteLength: idxBytes.byteLength,
        target: 34963,
      },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 24,
        type: "VEC3",
        min: [-hw, y0, -hd],
        max: [hw, y1, hd],
      },
      {
        bufferView: 1,
        componentType: 5126,
        count: 24,
        type: "VEC3",
      },
      {
        bufferView: 2,
        componentType: 5123,
        count: 36,
        type: "SCALAR",
      },
    ],
    buffers: [{ byteLength: binBuffer.byteLength }],
  };

  const jsonString = JSON.stringify(gltfJson);
  const jsonRawBytes = new TextEncoder().encode(jsonString);
  const jsonPadding = (4 - (jsonRawBytes.byteLength % 4)) % 4;
  const jsonChunkLength = jsonRawBytes.byteLength + jsonPadding;

  const totalLength = 12 + 8 + jsonChunkLength + 8 + binBuffer.byteLength;
  const glb = new Uint8Array(totalLength);
  const view = new DataView(glb.buffer);

  // Header
  view.setUint32(0, 0x46546c67, true); // glTF
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLength, true);

  // JSON chunk
  view.setUint32(12, jsonChunkLength, true);
  view.setUint32(16, 0x4e4f534a, true); // JSON
  glb.set(jsonRawBytes, 20);
  for (let i = 0; i < jsonPadding; i++) {
    glb[20 + jsonRawBytes.byteLength + i] = 0x20; // space padding
  }

  // BIN chunk
  const binHeaderOffset = 20 + jsonChunkLength;
  view.setUint32(binHeaderOffset, binBuffer.byteLength, true);
  view.setUint32(binHeaderOffset + 4, 0x004e4942, true); // BIN
  glb.set(binBuffer, binHeaderOffset + 8);

  return glb;
}

async function main(): Promise<void> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, "../..");
  const sharedDir = path.join(repoRoot, "public/assets/shared");
  const propsDir = path.join(sharedDir, "props");
  await mkdir(propsDir, { recursive: true });

  const glbBytes = buildBoxGlb(0.22, 0.9, 0.22);
  const glbPath = path.join(propsDir, "nerul_bollard01.glb");
  await writeFile(glbPath, glbBytes);

  const hash = createHash("sha256").update(glbBytes).digest("hex");
  const contentHash = `sha256:${hash}`;

  const manifest = [
    {
      id: "prop.bollard.nerul01",
      type: "model",
      url: "/assets/shared/props/nerul_bollard01.glb",
      format: "glb",
      bytes: glbBytes.byteLength,
      contentHash,
      licenceId: "project-authored-cc0",
      tags: ["prop", "street", "bollard"],
      lod: 0,
      dependencies: [],
    },
  ];

  await writeFile(
    path.join(sharedDir, "asset-manifest.json"),
    JSON.stringify(manifest, null, 2),
    "utf8",
  );

  const csvHeader =
    "asset_id,filename,creator,source_url,licence,attribution,modified,commercial_use,redistribution,date_acquired,reviewer,status";
  const csvRow =
    "prop.bollard.nerul01,public/assets/shared/props/nerul_bollard01.glb,Navi Mumbai Vice Project,local:tools/asset-validator/createSampleGlb.ts,CC0-1.0,None required,No,Yes,Yes,2026-12-17,Phase0-Agent,Approved";
  await writeFile(path.join(sharedDir, "ASSET_CATALOG.csv"), `${csvHeader}\n${csvRow}\n`, "utf8");

  console.log(`Created nerul_bollard01.glb (${String(glbBytes.byteLength)} bytes, ${contentHash})`);
}

void main();
