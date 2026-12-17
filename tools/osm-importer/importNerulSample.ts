import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseOverpassToNerulSample, type OsmBounds, type OverpassResponse } from "./osmParser.ts";

const NERUL_TEST_BOUNDS: OsmBounds = {
  minLat: 19.03,
  minLon: 73.014,
  maxLat: 19.036,
  maxLon: 73.021,
};

function buildOverpassQuery(bounds: OsmBounds): string {
  const bbox = `${String(bounds.minLat)},${String(bounds.minLon)},${String(bounds.maxLat)},${String(bounds.maxLon)}`;
  return `[out:json][timeout:25];
(
  way["highway"](${bbox});
  way["building"](${bbox});
);
(._;>;);
out body;`;
}

function formatQualityReportMarkdown(
  sample: ReturnType<typeof parseOverpassToNerulSample>,
): string {
  const r = sample.qualityReport;
  return `# Nerul OSM Sample — Data Quality Report

- **Query Date (ISO):** ${r.queryDateIso}
- **OSM Base Timestamp:** ${r.osmBaseTimestamp ?? "unknown"}
- **Coordinate System:** ${sample.coordinateSystem}
- **Bounds (WGS84):** lat [${String(r.bounds.minLat)}, ${String(r.bounds.maxLat)}], lon [${String(r.bounds.minLon)}, ${String(r.bounds.maxLon)}]
- **Attribution:** ${r.attribution}
- **Licence:** ${r.licence}

## Summary Counts

| Metric | Count |
| --- | ---: |
| Raw OSM nodes | ${String(r.rawNodeCount)} |
| Raw OSM ways | ${String(r.rawWayCount)} |
| Valid roads | ${String(r.validRoadCount)} |
| Omitted roads (< 2 nodes) | ${String(r.omittedRoadCount)} |
| Valid buildings | ${String(r.validBuildingCount)} |
| Omitted buildings (< 3 nodes) | ${String(r.omittedBuildingCount)} |

## Tag Completeness & Limitations

- Buildings with explicit \`height\`: **${String(r.buildingsWithExplicitHeight)}**
- Buildings with inferred height (from \`building:levels\` or default 12 m): **${String(r.buildingsWithInferredHeight)}**
- Roads missing \`name\` tag: **${String(r.roadsMissingName)}**
- Roads missing \`lanes\` tag: **${String(r.roadsMissingLanes)}**
- Road geometries are OSM centrelines, not full lane/curb polygons.
- Elevation is flat (0 m) pending terrain/DEM integration.
`;
}

async function main(): Promise<void> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, "../..");
  const outDir = path.join(repoRoot, "src/data/nerul-sample");
  const rawCachePath = path.join(here, "nerul-sample.overpass.json");

  let rawData: OverpassResponse;
  const useCache = process.argv.includes("--cached");

  if (useCache) {
    const rawText = await readFile(rawCachePath, "utf8");
    rawData = JSON.parse(rawText) as OverpassResponse;
  } else {
    const query = buildOverpassQuery(NERUL_TEST_BOUNDS);
    const response = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        Accept: "application/json",
        "User-Agent": "NaviMumbaiVice-Phase0-Importer/0.1",
      },
      body: `data=${encodeURIComponent(query)}`,
    });
    if (!response.ok) {
      throw new Error(`Overpass API returned ${String(response.status)} ${response.statusText}`);
    }
    rawData = (await response.json()) as OverpassResponse;
    await writeFile(rawCachePath, JSON.stringify(rawData, null, 2), "utf8");
  }

  const sample = parseOverpassToNerulSample(rawData, NERUL_TEST_BOUNDS, new Date().toISOString());

  await mkdir(outDir, { recursive: true });
  await writeFile(
    path.join(outDir, "nerul-osm-sample.json"),
    JSON.stringify(sample, null, 2),
    "utf8",
  );
  await writeFile(
    path.join(outDir, "DATA_QUALITY_REPORT.md"),
    formatQualityReportMarkdown(sample),
    "utf8",
  );

  console.log(
    `Imported ${String(sample.qualityReport.validRoadCount)} roads and ${String(sample.qualityReport.validBuildingCount)} buildings.`,
  );
}

void main();
