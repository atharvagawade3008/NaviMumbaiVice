import { readFile } from "node:fs/promises";
import path from "node:path";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { AssetRegistry } from "../src/game/core/AssetRegistry.ts";
import { TerrainSampler } from "../src/game/geography/TerrainSampler.ts";
import { PhysicsWorld } from "../src/game/physics/PhysicsWorld.ts";
import type { EnvironmentTextureSet } from "../src/game/rendering/ProceduralTextures.ts";
import { SceneManager } from "../src/game/rendering/SceneManager.ts";
import { parseDistrictManifest } from "../src/game/world/ManifestSchemas.ts";
import { WorldStreamManager } from "../src/game/world/WorldStreamManager.ts";

function makeStubTextures(): EnvironmentTextureSet {
  const tex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  return {
    asphaltMap: tex as unknown as THREE.CanvasTexture,
    asphaltRoughnessMap: tex as unknown as THREE.CanvasTexture,
    pavementMap: tex as unknown as THREE.CanvasTexture,
    facadeWarmMap: tex as unknown as THREE.CanvasTexture,
    facadeCoolMap: tex as unknown as THREE.CanvasTexture,
    dispose: () => {
      tex.dispose();
    },
  };
}

describe("WorldStreamManager (M4)", () => {
  it("loads nearby Nerul chunks and safely unloads distant chunks", async () => {
    const manifest = parseDistrictManifest(
      JSON.parse(
        await readFile(path.resolve("public/districts/nerul/district.manifest.json"), "utf8"),
      ) as unknown,
    );

    const physics = new PhysicsWorld();
    await physics.init();

    const sceneManager = new SceneManager();
    const sampler = new TerrainSampler();
    const assets = new AssetRegistry();
    const textures = makeStubTextures();

    const fetcher = {
      fetchChunk: vi.fn().mockImplementation((url: string) => {
        const match = /nerul-chunk-\d+-\d+/.exec(url);
        const chunkId = match ? match[0] : "nerul-chunk-1-1";
        return Promise.resolve({
          chunkId,
          districtId: "nerul",
          roadCount: 10,
          buildingCount: 10,
        });
      }),
    };

    const streamer = new WorldStreamManager(
      manifest,
      sampler,
      sceneManager,
      physics,
      assets,
      textures,
      {
        loadRadiusMeters: 260,
        unloadRadiusMeters: 500,
        terrainSegments: 8,
        fetcher,
      },
    );

    // Center chunk is [-250, 250] x [-250, 250] -> nerul-chunk-1-1
    await streamer.loadInitialChunks(new THREE.Vector3(0, 0, 0));
    expect(streamer.getActiveChunkIds()).toContain("nerul-chunk-1-1");

    // Move player far away (> 1200m) -> central chunk must unload cleanly
    streamer.update(new THREE.Vector3(2000, 0, 2000), new THREE.Vector3(0, 0, -1));
    expect(streamer.getActiveChunkCount()).toBe(0);
    expect(sceneManager.staticLayer.children).toHaveLength(0);

    streamer.dispose();
    sceneManager.dispose();
    physics.dispose();
    textures.dispose();
  });
});
