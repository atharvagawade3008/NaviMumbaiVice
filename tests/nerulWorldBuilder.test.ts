import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { EnvironmentTextureSet } from "../src/game/rendering/ProceduralTextures.ts";
import { buildNerulWorld } from "../src/game/world/NerulWorldBuilder.ts";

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

describe("buildNerulWorld (M2)", () => {
  it("builds Nerul roads, buildings, simplified colliders, and a road spawn", () => {
    const textures = makeStubTextures();
    const result = buildNerulWorld(textures);

    expect(result.buildingColliders.length).toBeGreaterThanOrEqual(275);
    expect(Number.isFinite(result.spawn.x)).toBe(true);
    expect(Number.isFinite(result.spawn.z)).toBe(true);
    expect(result.worldGroup.getObjectByName("nerul-roads")).toBeDefined();
    expect(result.worldGroup.getObjectByName("nerul-pavements")).toBeDefined();
    expect(result.worldGroup.getObjectByName("nerul-buildings")).toBeDefined();

    textures.dispose();
  });
});
