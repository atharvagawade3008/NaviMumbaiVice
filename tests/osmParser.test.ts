import { describe, expect, it } from "vitest";
import {
  parseOverpassToNerulSample,
  type OverpassResponse,
} from "../tools/osm-importer/osmParser.ts";

describe("parseOverpassToNerulSample", () => {
  it("projects valid roads/buildings and omits degenerate ways", () => {
    const mockOverpass: OverpassResponse = {
      osm3s: { timestamp_osm_base: "2026-12-01T00:00:00Z" },
      elements: [
        { type: "node", id: 1, lat: 19.033, lon: 73.017 },
        { type: "node", id: 2, lat: 19.0335, lon: 73.0175 },
        { type: "node", id: 3, lat: 19.034, lon: 73.0175 },
        { type: "node", id: 4, lat: 19.034, lon: 73.017 },
        {
          type: "way",
          id: 100,
          nodes: [1, 2],
          tags: { highway: "residential", name: "Sector 19 Road", lanes: "2" },
        },
        {
          type: "way",
          id: 101,
          nodes: [1], // degenerate road
          tags: { highway: "service" },
        },
        {
          type: "way",
          id: 200,
          nodes: [1, 2, 3, 4],
          tags: { building: "apartments", "building:levels": "5" },
        },
        {
          type: "way",
          id: 201,
          nodes: [1, 2], // degenerate building
          tags: { building: "yes" },
        },
      ],
    };

    const sample = parseOverpassToNerulSample(
      mockOverpass,
      { minLat: 19.03, minLon: 73.014, maxLat: 19.036, maxLon: 73.021 },
      "2026-12-17T06:30:00.000Z",
    );

    expect(sample.roads).toHaveLength(1);
    expect(sample.roads[0]?.osmId).toBe(100);
    expect(sample.roads[0]?.lanes).toBe(2);
    expect(sample.qualityReport.omittedRoadCount).toBe(1);

    expect(sample.buildings).toHaveLength(1);
    expect(sample.buildings[0]?.heightMeters).toBeCloseTo(16, 2);
    expect(sample.buildings[0]?.heightInferred).toBe(true);
    expect(sample.qualityReport.omittedBuildingCount).toBe(1);
  });
});
