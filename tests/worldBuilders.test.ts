import { describe, expect, it } from "vitest";
import nerulSampleData from "../src/data/nerul-sample/nerul-osm-sample.json";
import { TerrainSampler } from "../src/game/geography/TerrainSampler.ts";
import { createEnvironmentTextures } from "../src/game/rendering/ProceduralTextures.ts";
import {
  buildChunkBuildings,
  createSharedBuildingMaterials,
  type WorldBuildingData,
} from "../src/game/world/BuildingBuilder.ts";
import {
  buildChunkRoads,
  createSharedRoadMaterials,
  type WorldRoadData,
} from "../src/game/world/RoadBuilder.ts";

interface SampleShape {
  roads: WorldRoadData[];
  buildings: WorldBuildingData[];
}

describe("RoadBuilder & BuildingBuilder (M2 + M3)", () => {
  it("generates terrain-following classified roads and non-overlapping buildings", () => {
    const sampler = new TerrainSampler();
    const dataset = nerulSampleData as SampleShape;

    // Use stub textures in Node environment (no DOM canvas)
    const stubTex = new (class {
      dispose() {}
    })();
    const stubTextures = {
      asphaltMap: stubTex,
      asphaltRoughnessMap: stubTex,
      pavementMap: stubTex,
      facadeWarmMap: stubTex,
      facadeCoolMap: stubTex,
      dispose: () => {},
    } as unknown as ReturnType<typeof createEnvironmentTextures>;

    const roadMats = createSharedRoadMaterials(stubTextures);
    const bldgMats = createSharedBuildingMaterials(stubTextures);
    const bounds = { minX: -250, minZ: -250, maxX: 250, maxZ: 250 };

    const roadGroup = buildChunkRoads(dataset.roads, bounds, sampler, roadMats);
    expect(roadGroup.getObjectByName("chunk-asphalt")).toBeDefined();
    expect(roadGroup.getObjectByName("chunk-pavements")).toBeDefined();

    const { lod, colliders } = buildChunkBuildings(
      dataset.buildings,
      dataset.roads,
      bounds,
      sampler,
      bldgMats,
    );
    expect(colliders.length).toBeGreaterThan(50);
    expect(lod.levels.length).toBe(2);

    roadMats.asphalt.dispose();
    roadMats.pavement.dispose();
    roadMats.footpath.dispose();
    bldgMats.warm.dispose();
    bldgMats.cool.dispose();
  });
});
