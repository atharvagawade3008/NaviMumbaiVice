import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateGlbBuffer, validateGlbFile } from "../tools/asset-validator/validateGlb.ts";

describe("GLB Asset Validator", () => {
  it("validates the generated nerul_bollard01.glb sample asset", async () => {
    const filePath = path.resolve("public/assets/shared/props/nerul_bollard01.glb");
    const result = await validateGlbFile(filePath);

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.stats.nodeCount).toBe(1);
    expect(result.stats.meshCount).toBe(1);
    expect(result.stats.materialCount).toBe(1);
    expect(result.stats.triangleCount).toBe(12);
    expect(result.stats.boundsSize).toEqual([0.22, 0.9, 0.22]);
  });

  it("rejects truncated or non-GLB buffers", () => {
    const bad = new Uint8Array([1, 2, 3, 4, 5]);
    const result = validateGlbBuffer(bad);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});
