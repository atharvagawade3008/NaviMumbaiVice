import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateAllAssets } from "../tools/asset-validator/validateAssets.ts";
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

describe("validateAllAssets CLI suite", () => {
  it("passes on the real public/ manifests and assets", async () => {
    const result = await validateAllAssets(path.resolve("public"));
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.checkedSharedAssets).toBeGreaterThanOrEqual(2);
    expect(result.checkedDistricts).toBe(1);
    expect(result.checkedChunks).toBe(9);
  });

  it("fails on tampered SHA-256 hash or placeholder hash", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "nmv-validate-"));
    try {
      await cp(path.resolve("public"), tmpDir, { recursive: true });
      const districtPath = path.join(tmpDir, "districts/nerul/district.manifest.json");
      const raw = JSON.parse(await readFile(districtPath, "utf8")) as {
        chunks: Array<{ contentHash: string }>;
      };
      if (raw.chunks[0]) {
        raw.chunks[0].contentHash =
          "sha256:0000000000000000000000000000000000000000000000000000000000000000";
      }
      await writeFile(districtPath, JSON.stringify(raw, null, 2), "utf8");

      const result = await validateAllAssets(tmpDir);
      expect(result.valid).toBe(false);
      expect(
        result.errors.some((e) => e.includes("placeholder") || e.includes("SHA-256 mismatch")),
      ).toBe(true);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
