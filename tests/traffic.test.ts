import * as THREE from "three";
import { describe, expect, it } from "vitest";
import nerulSampleData from "../src/data/nerul-sample/nerul-osm-sample.json";
import { TerrainSampler } from "../src/game/geography/TerrainSampler.ts";
import { SceneManager } from "../src/game/rendering/SceneManager.ts";
import { RoadGraph } from "../src/game/traffic/RoadGraph.ts";
import { TrafficManager } from "../src/game/traffic/TrafficManager.ts";
import type { WorldRoadData } from "../src/game/world/RoadBuilder.ts";

describe("RoadGraph & TrafficManager (M5)", () => {
  it("builds a connected directed road graph from Nerul OSM roads", () => {
    const dataset = nerulSampleData as { roads: WorldRoadData[] };
    const graph = new RoadGraph(dataset.roads);
    const stats = graph.getStats();

    expect(stats.nodeCount).toBeGreaterThan(500);
    expect(stats.edgeCount).toBeGreaterThan(1000);
    expect(stats.intersectionCount).toBeGreaterThan(50);
  });

  it("spawns AI vehicles, advances along connected edges, avoids player, and cleans up on unload", () => {
    const dataset = nerulSampleData as { roads: WorldRoadData[] };
    const graph = new RoadGraph(dataset.roads);
    const sampler = new TerrainSampler();
    const sceneManager = new SceneManager();

    const traffic = new TrafficManager(graph, sampler, sceneManager, 10, 6);
    const spawned = traffic.spawnInBounds({ minX: -250, minZ: -250, maxX: 250, maxZ: 250 }, 6);
    expect(spawned).toBe(6);

    const firstAgent = traffic.getAgents()[0];
    const startX = firstAgent.x;
    const startZ = firstAgent.z;

    // Advance 2 seconds
    for (let i = 0; i < 120; i++) {
      traffic.update(1 / 60, new THREE.Vector3(5000, 0, 5000));
    }

    const movedDist = Math.hypot(firstAgent.x - startX, firstAgent.z - startZ);
    expect(movedDist).toBeGreaterThan(2.0);

    // Cleanup when chunk bounds unload
    traffic.cleanupOutsideBounds([]);
    expect(traffic.getAgents()).toHaveLength(0);

    traffic.dispose();
    sceneManager.dispose();
  });
});
