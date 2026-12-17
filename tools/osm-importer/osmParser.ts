import {
  DEFAULT_NERUL_ORIGIN,
  WorldCoordinates,
  type GameLocalPoint,
  type Wgs84Point,
} from "../../src/game/geography/WorldCoordinates.ts";

export interface OverpassNodeElement {
  type: "node";
  id: number;
  lat: number;
  lon: number;
}

export interface OverpassWayElement {
  type: "way";
  id: number;
  nodes: number[];
  tags?: Record<string, string>;
}

export type OverpassElement = OverpassNodeElement | OverpassWayElement;

export interface OverpassResponse {
  version?: number;
  generator?: string;
  osm3s?: {
    timestamp_osm_base?: string;
  };
  elements: OverpassElement[];
}

export interface OsmBounds {
  minLat: number;
  minLon: number;
  maxLat: number;
  maxLon: number;
}

export interface ProjectedRoad {
  osmId: number;
  highwayType: string;
  name: string | null;
  lanes: number | null;
  oneway: boolean;
  points: GameLocalPoint[];
}

export interface ProjectedBuilding {
  osmId: number;
  buildingType: string;
  name: string | null;
  heightMeters: number;
  heightInferred: boolean;
  footprint: GameLocalPoint[];
}

export interface OsmQualityReport {
  queryDateIso: string;
  osmBaseTimestamp: string | null;
  bounds: OsmBounds;
  attribution: string;
  licence: string;
  rawNodeCount: number;
  rawWayCount: number;
  validRoadCount: number;
  omittedRoadCount: number;
  validBuildingCount: number;
  omittedBuildingCount: number;
  buildingsWithExplicitHeight: number;
  buildingsWithInferredHeight: number;
  roadsMissingName: number;
  roadsMissingLanes: number;
}

export interface NerulOsmSample {
  schemaVersion: number;
  coordinateSystem: string;
  origin: Wgs84Point;
  qualityReport: OsmQualityReport;
  roads: ProjectedRoad[];
  buildings: ProjectedBuilding[];
}

const DEFAULT_BUILDING_HEIGHT_METERS = 12;
const METERS_PER_LEVEL = 3.2;

function inferBuildingHeight(tags: Record<string, string>): {
  heightMeters: number;
  heightInferred: boolean;
} {
  const rawHeight = tags["height"];
  if (rawHeight) {
    const parsed = Number.parseFloat(rawHeight);
    if (Number.isFinite(parsed) && parsed > 0) {
      return { heightMeters: parsed, heightInferred: false };
    }
  }

  const rawLevels = tags["building:levels"];
  if (rawLevels) {
    const levels = Number.parseFloat(rawLevels);
    if (Number.isFinite(levels) && levels > 0) {
      return { heightMeters: Number((levels * METERS_PER_LEVEL).toFixed(2)), heightInferred: true };
    }
  }

  return { heightMeters: DEFAULT_BUILDING_HEIGHT_METERS, heightInferred: true };
}

export function parseOverpassToNerulSample(
  raw: OverpassResponse,
  bounds: OsmBounds,
  queryDateIso: string,
  origin: Wgs84Point = DEFAULT_NERUL_ORIGIN,
): NerulOsmSample {
  const coords = new WorldCoordinates(origin);
  const nodeMap = new Map<number, OverpassNodeElement>();
  const ways: OverpassWayElement[] = [];

  for (const el of raw.elements) {
    if (el.type === "node") {
      nodeMap.set(el.id, el);
    } else {
      ways.push(el);
    }
  }

  const roads: ProjectedRoad[] = [];
  const buildings: ProjectedBuilding[] = [];
  let omittedRoadCount = 0;
  let omittedBuildingCount = 0;
  let buildingsWithExplicitHeight = 0;
  let buildingsWithInferredHeight = 0;
  let roadsMissingName = 0;
  let roadsMissingLanes = 0;

  for (const way of ways) {
    const tags = way.tags ?? {};
    const points: GameLocalPoint[] = [];

    for (const nodeId of way.nodes) {
      const node = nodeMap.get(nodeId);
      if (node) {
        points.push(coords.wgs84ToGameLocal({ longitude: node.lon, latitude: node.lat }));
      }
    }

    if (tags["highway"]) {
      if (points.length < 2) {
        omittedRoadCount++;
        continue;
      }
      const name = tags["name"] ?? null;
      if (!name) {
        roadsMissingName++;
      }
      const rawLanes = tags["lanes"] ? Number.parseInt(tags["lanes"], 10) : NaN;
      const lanes = Number.isFinite(rawLanes) && rawLanes > 0 ? rawLanes : null;
      if (lanes === null) {
        roadsMissingLanes++;
      }
      const oneway =
        tags["oneway"] === "yes" || tags["oneway"] === "1" || tags["oneway"] === "true";
      roads.push({
        osmId: way.id,
        highwayType: tags["highway"],
        name,
        lanes,
        oneway,
        points,
      });
    } else if (tags["building"]) {
      if (points.length < 3) {
        omittedBuildingCount++;
        continue;
      }
      const { heightMeters, heightInferred } = inferBuildingHeight(tags);
      if (heightInferred) {
        buildingsWithInferredHeight++;
      } else {
        buildingsWithExplicitHeight++;
      }
      buildings.push({
        osmId: way.id,
        buildingType: tags["building"],
        name: tags["name"] ?? null,
        heightMeters,
        heightInferred,
        footprint: points,
      });
    }
  }

  return {
    schemaVersion: 1,
    coordinateSystem: coords.getOriginMetadata().coordinateSystem,
    origin,
    qualityReport: {
      queryDateIso,
      osmBaseTimestamp: raw.osm3s?.timestamp_osm_base ?? null,
      bounds,
      attribution: "© OpenStreetMap contributors",
      licence: "ODbL-1.0",
      rawNodeCount: nodeMap.size,
      rawWayCount: ways.length,
      validRoadCount: roads.length,
      omittedRoadCount,
      validBuildingCount: buildings.length,
      omittedBuildingCount,
      buildingsWithExplicitHeight,
      buildingsWithInferredHeight,
      roadsMissingName,
      roadsMissingLanes,
    },
    roads,
    buildings,
  };
}
