import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { BasicChunkRuntime } from "../src/game/world/ChunkLifecycle.ts";
import {
  parseAssetManifestList,
  parseDistrictManifest,
} from "../src/game/world/ManifestSchemas.ts";

describe("ManifestSchemas", () => {
  it("validates the Nerul sample district manifest", async () => {
    const raw = JSON.parse(
      await readFile(path.resolve("public/districts/nerul/district.manifest.json"), "utf8"),
    ) as unknown;
    const manifest = parseDistrictManifest(raw);
    expect(manifest.districtId).toBe("nerul");
    expect(manifest.chunks).toHaveLength(1);
  });

  it("validates the shared asset manifest", async () => {
    const raw = JSON.parse(
      await readFile(path.resolve("public/assets/shared/asset-manifest.json"), "utf8"),
    ) as unknown;
    const entries = parseAssetManifestList(raw);
    expect(entries.length).toBeGreaterThanOrEqual(2);
    expect(entries.some((e) => e.id === "prop.bollard.nerul01")).toBe(true);
    expect(entries.some((e) => e.id === "vehicle.player.sedan01")).toBe(true);
  });

  it("rejects unsupported schemaVersion and invalid bounds", async () => {
    const raw = JSON.parse(
      await readFile(path.resolve("public/districts/nerul/district.manifest.json"), "utf8"),
    ) as Record<string, unknown>;

    expect(() => parseDistrictManifest({ ...raw, schemaVersion: 99 })).toThrow();
    expect(() =>
      parseDistrictManifest({ ...raw, bounds: { minX: 10, minZ: 0, maxX: 5, maxZ: 10 } }),
    ).toThrow();
  });

  it("rejects duplicate asset IDs", async () => {
    const raw = JSON.parse(
      await readFile(path.resolve("public/assets/shared/asset-manifest.json"), "utf8"),
    ) as unknown[];
    expect(() => parseAssetManifestList([...raw, ...raw])).toThrow(/Duplicate asset ID/);
  });
});

describe("BasicChunkRuntime", () => {
  const sampleRef = {
    chunkId: "nerul-chunk-00",
    url: "/districts/nerul/chunks/nerul-chunk-00.json",
    bounds: { minX: -100, minZ: -100, maxX: 100, maxZ: 100 },
    lodLevels: [0],
    priority: 1,
    critical: true,
    dependencies: [],
    contentHash: "sha256:0000000000000000000000000000000000000000000000000000000000000000",
    estimatedBytes: 128,
  };

  it("deduplicates concurrent loads and transitions through lifecycle states", async () => {
    const fetchChunk = vi.fn().mockResolvedValue({ ok: true });
    const chunk = new BasicChunkRuntime(sampleRef, { fetchChunk });

    expect(chunk.state).toBe("unloaded");
    await Promise.all([chunk.load(), chunk.load()]);
    expect(fetchChunk).toHaveBeenCalledTimes(1);
    expect(chunk.state).toBe("ready");

    chunk.activate();
    expect(chunk.state).toBe("active");

    chunk.deactivate();
    expect(chunk.state).toBe("dormant");

    chunk.activate();
    expect(chunk.state).toBe("active");

    chunk.dispose();
    expect(chunk.state).toBe("unloaded");
  });

  it("enters failed state when chunk fetch rejects", async () => {
    const fetchChunk = vi.fn().mockRejectedValue(new Error("Network offline"));
    const chunk = new BasicChunkRuntime(sampleRef, { fetchChunk });

    await expect(chunk.load()).rejects.toThrow("Network offline");
    expect(chunk.state).toBe("failed");
  });
});
