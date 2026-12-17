import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

interface OsmSample {
  worldOrigin?: { longitude: number; latitude: number };
  origin: { longitude: number; latitude: number };
  coordinateSystem: string;
  roads: Array<{
    points: Array<{ x: number; z: number }>;
  }>;
  buildings: Array<{
    footprint: Array<{ x: number; z: number }>;
  }>;
}

const GRID_MIN = -750;
const CHUNK_SIZE = 500;
const GRID_DIM = 3; // 3x3 = 9 chunks covering [-750, 750] x [-750, 750]

async function main(): Promise<void> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, "../..");
  const samplePath = path.join(repoRoot, "src/data/nerul-sample/nerul-osm-sample.json");
  const nerulDir = path.join(repoRoot, "public/districts/nerul");
  const chunksDir = path.join(nerulDir, "chunks");

  const sample = JSON.parse(await readFile(samplePath, "utf8")) as OsmSample;

  await rm(chunksDir, { recursive: true, force: true });
  await mkdir(chunksDir, { recursive: true });

  const chunkRefs: Array<Record<string, unknown>> = [];

  for (let gz = 0; gz < GRID_DIM; gz++) {
    for (let gx = 0; gx < GRID_DIM; gx++) {
      const minX = GRID_MIN + gx * CHUNK_SIZE;
      const maxX = minX + CHUNK_SIZE;
      const minZ = GRID_MIN + gz * CHUNK_SIZE;
      const maxZ = minZ + CHUNK_SIZE;
      const chunkId = `nerul-chunk-${String(gx)}-${String(gz)}`;

      const roadCount = sample.roads.filter((r) =>
        r.points.some((p) => p.x >= minX && p.x < maxX && p.z >= minZ && p.z < maxZ),
      ).length;

      const buildingCount = sample.buildings.filter((b) => {
        if (b.footprint.length === 0) {
          return false;
        }
        const cx = b.footprint.reduce((s, p) => s + p.x, 0) / b.footprint.length;
        const cz = b.footprint.reduce((s, p) => s + p.z, 0) / b.footprint.length;
        return cx >= minX && cx < maxX && cz >= minZ && cz < maxZ;
      }).length;

      const chunkPayload = {
        chunkId,
        districtId: "nerul",
        roadCount,
        buildingCount,
        notes: `Nerul 500m chunk (${String(gx)}, ${String(gz)}) covering [${String(minX)}, ${String(maxX)}] x [${String(minZ)}, ${String(maxZ)}].`,
      };

      const fileName = `${chunkId}.json`;
      const chunkPath = path.join(chunksDir, fileName);
      const chunkText = `${JSON.stringify(chunkPayload, null, 2)}\n`;
      await writeFile(chunkPath, chunkText, "utf8");

      const chunkBytes = Buffer.from(chunkText, "utf8");
      const contentHash = `sha256:${createHash("sha256").update(chunkBytes).digest("hex")}`;

      chunkRefs.push({
        chunkId,
        url: `/districts/nerul/chunks/${fileName}`,
        bounds: { minX, minZ, maxX, maxZ },
        lodLevels: [0, 1],
        priority: gx === 1 && gz === 1 ? 1 : 2,
        critical: gx === 1 && gz === 1,
        dependencies: ["prop.bollard.nerul01"],
        contentHash,
        estimatedBytes: chunkBytes.byteLength,
      });
    }
  }

  const districtManifest = {
    schemaVersion: 1,
    districtId: "nerul",
    displayName: "Nerul (Phase 2 Multi-Chunk)",
    districtVersion: "0.2.0-phase2",
    coordinateSystem: sample.coordinateSystem,
    worldOrigin: sample.origin,
    bounds: {
      minX: GRID_MIN,
      minZ: GRID_MIN,
      maxX: GRID_MIN + CHUNK_SIZE * GRID_DIM,
      maxZ: GRID_MIN + CHUNK_SIZE * GRID_DIM,
    },
    chunks: chunkRefs,
    sharedAssetIds: ["prop.bollard.nerul01", "vehicle.player.sedan01"],
    connections: [],
    attribution: [
      {
        source: "OpenStreetMap",
        licence: "ODbL-1.0",
        attributionText: "© OpenStreetMap contributors",
        sourceUrl: "https://www.openstreetmap.org/copyright",
      },
      {
        source: "Copernicus DEM GLO-90 via Open-Meteo",
        licence: "CC-BY-4.0",
        attributionText: "Copernicus DEM via Open-Meteo Elevation API",
      },
    ],
  };

  await writeFile(
    path.join(nerulDir, "district.manifest.json"),
    `${JSON.stringify(districtManifest, null, 2)}\n`,
    "utf8",
  );

  console.log(`Packaged ${String(chunkRefs.length)} Nerul chunks with real SHA-256 hashes.`);
}

void main();
