import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

interface RawPoint {
  x: number;
  z: number;
}

interface RawRoad {
  osmId: number;
  highwayType: string;
  name: string | null;
  lanes: number | null;
  oneway?: boolean;
  points: RawPoint[];
}

interface RawBuilding {
  osmId: number;
  buildingType: string;
  name: string | null;
  heightMeters: number;
  heightInferred: boolean;
  footprint: RawPoint[];
}

interface OsmSample {
  origin: { longitude: number; latitude: number };
  coordinateSystem: string;
  roads: RawRoad[];
  buildings: RawBuilding[];
}

const GRID_MIN = -750;
const CHUNK_SIZE = 500;
const GRID_DIM = 3; // 3x3 = 9 chunks covering [-750, 750] x [-750, 750]

function roundCoord(n: number): number {
  return Number(n.toFixed(2));
}

function segmentIntersectsBounds(
  a: RawPoint,
  b: RawPoint,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): boolean {
  const sMinX = Math.min(a.x, b.x);
  const sMaxX = Math.max(a.x, b.x);
  const sMinZ = Math.min(a.z, b.z);
  const sMaxZ = Math.max(a.z, b.z);
  return sMaxX >= minX && sMinX < maxX && sMaxZ >= minZ && sMinZ < maxZ;
}

function extractRoadSegmentsForBounds(
  roads: RawRoad[],
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): RawRoad[] {
  const out: RawRoad[] = [];
  for (const road of roads) {
    // Split into contiguous sub-polylines whose segments intersect this chunk's bounds
    let currentRun: RawPoint[] = [];
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      if (segmentIntersectsBounds(a, b, minX, maxX, minZ, maxZ)) {
        if (currentRun.length === 0) {
          currentRun.push({ x: roundCoord(a.x), z: roundCoord(a.z) });
        }
        currentRun.push({ x: roundCoord(b.x), z: roundCoord(b.z) });
      } else if (currentRun.length >= 2) {
        out.push({
          osmId: road.osmId,
          highwayType: road.highwayType,
          name: road.name,
          lanes: road.lanes,
          oneway: Boolean(road.oneway),
          points: currentRun,
        });
        currentRun = [];
      }
    }
    if (currentRun.length >= 2) {
      out.push({
        osmId: road.osmId,
        highwayType: road.highwayType,
        name: road.name,
        lanes: road.lanes,
        oneway: Boolean(road.oneway),
        points: currentRun,
      });
    }
  }
  return out;
}

async function main(): Promise<void> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, "../..");
  const samplePath = path.join(repoRoot, "src/data/nerul-sample/nerul-osm-sample.json");
  const nerulDir = path.join(repoRoot, "public/districts/nerul");
  const chunksDir = path.join(nerulDir, "chunks");

  const sample = JSON.parse(await readFile(samplePath, "utf8")) as OsmSample;

  await rm(chunksDir, { recursive: true, force: true });
  await mkdir(chunksDir, { recursive: true });

  const assignedBuildingOsmIds = new Set<number>();
  const chunkRefs: Array<Record<string, unknown>> = [];

  for (let gz = 0; gz < GRID_DIM; gz++) {
    for (let gx = 0; gx < GRID_DIM; gx++) {
      const minX = GRID_MIN + gx * CHUNK_SIZE;
      const maxX = minX + CHUNK_SIZE;
      const minZ = GRID_MIN + gz * CHUNK_SIZE;
      const maxZ = minZ + CHUNK_SIZE;
      const chunkId = `nerul-chunk-${String(gx)}-${String(gz)}`;

      const chunkRoads = extractRoadSegmentsForBounds(sample.roads, minX, maxX, minZ, maxZ);

      const chunkBuildings: RawBuilding[] = [];
      for (const b of sample.buildings) {
        if (b.footprint.length < 3 || assignedBuildingOsmIds.has(b.osmId)) {
          continue;
        }
        const cx = b.footprint.reduce((s, p) => s + p.x, 0) / b.footprint.length;
        const cz = b.footprint.reduce((s, p) => s + p.z, 0) / b.footprint.length;
        if (cx >= minX && cx < maxX && cz >= minZ && cz < maxZ) {
          assignedBuildingOsmIds.add(b.osmId);
          chunkBuildings.push({
            osmId: b.osmId,
            buildingType: b.buildingType,
            name: b.name,
            heightMeters: b.heightMeters,
            heightInferred: b.heightInferred,
            footprint: b.footprint.map((p) => ({ x: roundCoord(p.x), z: roundCoord(p.z) })),
          });
        }
      }

      const chunkPayload = {
        chunkId,
        districtId: "nerul",
        roadCount: chunkRoads.length,
        buildingCount: chunkBuildings.length,
        roads: chunkRoads,
        buildings: chunkBuildings,
        notes: `Nerul 500m chunk (${String(gx)}, ${String(gz)}) covering [${String(minX)}, ${String(maxX)}] x [${String(minZ)}, ${String(maxZ)}].`,
      };

      const fileName = `${chunkId}.json`;
      const chunkPath = path.join(chunksDir, fileName);
      const chunkText = `${JSON.stringify(chunkPayload)}\n`;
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
    displayName: "Nerul (Phase 2.1 Streamed)",
    districtVersion: "0.2.1-phase2.1",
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

  console.log(
    `Packaged ${String(chunkRefs.length)} geographical Nerul chunks (${String(assignedBuildingOsmIds.size)} unique buildings).`,
  );
}

void main();
