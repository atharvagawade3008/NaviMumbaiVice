import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_NERUL_ORIGIN,
  WorldCoordinates,
  type Wgs84Point,
} from "../../src/game/geography/WorldCoordinates.ts";

export interface DemGridData {
  schemaVersion: number;
  source: string;
  licence: string;
  attribution: string;
  queryDateIso: string;
  coordinateSystem: string;
  origin: Wgs84Point;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cols: number;
  rows: number;
  stepMeters: number;
  /** Row-major elevations in metres relative to baseline sea-level offset. */
  elevationsMeters: number[];
  baseElevationMeters: number;
}

const GRID_MIN_X = -900;
const GRID_MAX_X = 900;
const GRID_MIN_Z = -900;
const GRID_MAX_Z = 900;
const STEP_METERS = 100;

async function fetchOpenMeteoElevations(points: Wgs84Point[]): Promise<number[]> {
  const elevations: number[] = [];
  const batchSize = 100;

  for (let i = 0; i < points.length; i += batchSize) {
    const batch = points.slice(i, i + batchSize);
    const lats = batch.map((p) => p.latitude.toFixed(6)).join(",");
    const lons = batch.map((p) => p.longitude.toFixed(6)).join(",");
    const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lons}`;

    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "NaviMumbaiVice-Phase2-DEM/0.2",
      },
    });
    if (!res.ok) {
      throw new Error(`Elevation API returned ${String(res.status)} ${res.statusText}`);
    }
    const json = (await res.json()) as { elevation?: number[] };
    if (!Array.isArray(json.elevation) || json.elevation.length !== batch.length) {
      throw new Error("Unexpected elevation API response shape.");
    }
    elevations.push(...json.elevation);
  }

  return elevations;
}

async function main(): Promise<void> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, "../..");
  const outDir = path.join(repoRoot, "src/data/nerul-sample");
  await mkdir(outDir, { recursive: true });

  const coords = new WorldCoordinates(DEFAULT_NERUL_ORIGIN);
  const cols = Math.floor((GRID_MAX_X - GRID_MIN_X) / STEP_METERS) + 1;
  const rows = Math.floor((GRID_MAX_Z - GRID_MIN_Z) / STEP_METERS) + 1;

  const samplePoints: Wgs84Point[] = [];
  for (let r = 0; r < rows; r++) {
    const z = GRID_MIN_Z + r * STEP_METERS;
    for (let c = 0; c < cols; c++) {
      const x = GRID_MIN_X + c * STEP_METERS;
      samplePoints.push(coords.gameLocalToWgs84({ x, y: 0, z }));
    }
  }

  const rawElevations = await fetchOpenMeteoElevations(samplePoints);
  const minRaw = Math.min(...rawElevations);
  const relativeElevations = rawElevations.map((e) => Number((e - minRaw).toFixed(2)));

  const demData: DemGridData = {
    schemaVersion: 1,
    source: "Open-Meteo Elevation API (Copernicus DEM GLO-90)",
    licence: "CC-BY-4.0 (Copernicus DEM)",
    attribution: "Copernicus DEM via Open-Meteo Elevation API",
    queryDateIso: new Date().toISOString(),
    coordinateSystem: coords.getOriginMetadata().coordinateSystem,
    origin: DEFAULT_NERUL_ORIGIN,
    minX: GRID_MIN_X,
    maxX: GRID_MAX_X,
    minZ: GRID_MIN_Z,
    maxZ: GRID_MAX_Z,
    cols,
    rows,
    stepMeters: STEP_METERS,
    baseElevationMeters: Number(minRaw.toFixed(2)),
    elevationsMeters: relativeElevations,
  };

  await writeFile(path.join(outDir, "nerul-dem.json"), JSON.stringify(demData, null, 2), "utf8");
  console.log(
    `Fetched ${String(rawElevations.length)} DEM samples (${String(cols)}x${String(rows)}), base=${String(demData.baseElevationMeters)}m, maxRel=${String(Math.max(...relativeElevations))}m.`,
  );
}

void main();
