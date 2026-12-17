import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { computeSha256Hash } from "../src/game/core/AssetRegistry.ts";
import { BasicChunkRuntime } from "../src/game/world/ChunkLifecycle.ts";
import {
  parseAssetManifestList,
  parseChunkPayload,
  parseDistrictManifest,
} from "../src/game/world/ManifestSchemas.ts";

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

describe("ManifestSchemas", () => {
  it("validates the Nerul sample district manifest", async () => {
    const raw = JSON.parse(
      await readFile(path.resolve("public/districts/nerul/district.manifest.json"), "utf8"),
    ) as unknown;
    const manifest = parseDistrictManifest(raw);
    expect(manifest.districtId).toBe("nerul");
    expect(manifest.chunks).toHaveLength(9);
  });

  it("validates a real geographical Nerul chunk payload", async () => {
    const raw = JSON.parse(
      await readFile(path.resolve("public/districts/nerul/chunks/nerul-chunk-1-1.json"), "utf8"),
    ) as unknown;
    const payload = parseChunkPayload(raw);
    expect(payload.chunkId).toBe("nerul-chunk-1-1");
    expect(payload.districtId).toBe("nerul");
    expect(payload.roads.length).toBeGreaterThan(0);
    expect(payload.buildings.length).toBeGreaterThan(0);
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
  const validPayload = {
    chunkId: "nerul-chunk-1-1",
    districtId: "nerul",
    roadCount: 1,
    buildingCount: 1,
    roads: [
      {
        osmId: 101,
        highwayType: "residential",
        name: "Test Road",
        lanes: 2,
        oneway: false,
        points: [
          { x: -10, z: -10 },
          { x: 10, z: 10 },
        ],
      },
    ],
    buildings: [
      {
        osmId: 201,
        buildingType: "apartments",
        name: null,
        heightMeters: 12,
        heightInferred: true,
        footprint: [
          { x: 20, z: 20 },
          { x: 30, z: 20 },
          { x: 30, z: 30 },
        ],
      },
    ],
  };

  const sampleRef = {
    chunkId: "nerul-chunk-1-1",
    url: "/districts/nerul/chunks/nerul-chunk-1-1.json",
    bounds: { minX: -250, minZ: -250, maxX: 250, maxZ: 250 },
    lodLevels: [0, 1],
    priority: 1,
    critical: true,
    dependencies: [],
    contentHash: "sha256:0000000000000000000000000000000000000000000000000000000000000000",
    estimatedBytes: 180,
  };

  it("verifies real chunk byte size and SHA-256 hash when using fetchChunkBytes", async () => {
    const rawBytes = await readFile(
      path.resolve("public/districts/nerul/chunks/nerul-chunk-1-1.json"),
    );
    const ab = toArrayBuffer(rawBytes);
    const realHash = await computeSha256Hash(ab);

    const realRef = {
      ...sampleRef,
      estimatedBytes: rawBytes.byteLength,
      contentHash: realHash,
    };

    const chunk = new BasicChunkRuntime(realRef, {
      fetchChunkBytes: vi.fn().mockResolvedValue(ab),
    });

    await chunk.load();
    expect(chunk.state).toBe("ready");
    expect(chunk.getPayload()?.roads.length).toBeGreaterThan(0);

    // Tampered hash must fail
    const badHashChunk = new BasicChunkRuntime(
      { ...realRef, contentHash: `sha256:${"a".repeat(64)}` },
      { fetchChunkBytes: vi.fn().mockResolvedValue(ab) },
    );
    await expect(badHashChunk.load()).rejects.toThrow(/SHA-256 mismatch/);
    expect(badHashChunk.state).toBe("failed");

    // Wrong byte size must fail
    const badSizeChunk = new BasicChunkRuntime(
      { ...realRef, estimatedBytes: rawBytes.byteLength + 10 },
      { fetchChunkBytes: vi.fn().mockResolvedValue(ab) },
    );
    await expect(badSizeChunk.load()).rejects.toThrow(/byte size mismatch/);
    expect(badSizeChunk.state).toBe("failed");
  });

  it("deduplicates concurrent loads and transitions through lifecycle states", async () => {
    const fetchChunk = vi.fn().mockResolvedValue(validPayload);
    const chunk = new BasicChunkRuntime(sampleRef, { fetchChunk });

    expect(chunk.state).toBe("unloaded");
    await Promise.all([chunk.load(), chunk.load()]);
    expect(fetchChunk).toHaveBeenCalledTimes(1);
    expect(chunk.state).toBe("ready");
    expect(chunk.getPayload()).toEqual(validPayload);

    chunk.activate();
    expect(chunk.state).toBe("active");

    chunk.deactivate();
    expect(chunk.state).toBe("dormant");

    chunk.activate();
    expect(chunk.state).toBe("active");

    chunk.dispose();
    expect(chunk.state).toBe("unloaded");
    expect(chunk.getPayload()).toBeNull();
  });

  it("supports ready -> dormant and rejects invalid state transitions", async () => {
    const chunk = new BasicChunkRuntime(sampleRef, {
      fetchChunk: vi.fn().mockResolvedValue(validPayload),
    });

    expect(() => {
      chunk.activate();
    }).toThrow();
    expect(() => {
      chunk.deactivate();
    }).toThrow();

    await chunk.load();
    chunk.deactivate();
    expect(chunk.state).toBe("dormant");
  });

  it("rejects invalid chunk payloads and chunkId mismatches", async () => {
    const badSchema = new BasicChunkRuntime(sampleRef, {
      fetchChunk: vi.fn().mockResolvedValue({ ok: true }),
    });
    await expect(badSchema.load()).rejects.toThrow();
    expect(badSchema.state).toBe("failed");

    const wrongId = new BasicChunkRuntime(sampleRef, {
      fetchChunk: vi.fn().mockResolvedValue({ ...validPayload, chunkId: "other-chunk" }),
    });
    await expect(wrongId.load()).rejects.toThrow(/Chunk ID mismatch/);
    expect(wrongId.state).toBe("failed");
  });

  it("handles cancellation before and during download", async () => {
    const preAborted = new AbortController();
    preAborted.abort();

    const fetchSpy = vi.fn().mockResolvedValue(validPayload);
    const chunk1 = new BasicChunkRuntime(sampleRef, { fetchChunk: fetchSpy });
    await expect(chunk1.load(preAborted.signal)).rejects.toThrow();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(chunk1.state).toBe("failed");

    const duringController = new AbortController();
    let capturedSignal: AbortSignal | undefined;
    let resolveFetch: ((v: unknown) => void) | undefined;
    const chunk2 = new BasicChunkRuntime(sampleRef, {
      fetchChunk: (_url, signal) => {
        capturedSignal = signal;
        return new Promise((resolve) => {
          resolveFetch = resolve;
        });
      },
    });

    const loadPromise = chunk2.load(duringController.signal);
    duringController.abort();
    expect(capturedSignal?.aborted).toBe(true);
    if (resolveFetch) {
      resolveFetch(validPayload);
    }
    await expect(loadPromise).rejects.toThrow();
    expect(chunk2.state).toBe("failed");
  });

  it("prevents late responses from reactivating a disposed chunk and supports retry", async () => {
    let resolveFetch: ((v: unknown) => void) | undefined;
    let capturedSignal: AbortSignal | undefined;
    const fetchChunk = vi.fn().mockImplementation((_url: string, signal?: AbortSignal) => {
      capturedSignal = signal;
      return new Promise((resolve) => {
        resolveFetch = resolve;
      });
    });

    const chunk = new BasicChunkRuntime(sampleRef, { fetchChunk });
    const pending = chunk.load();
    chunk.dispose();

    expect(capturedSignal?.aborted).toBe(true);
    if (resolveFetch) {
      resolveFetch(validPayload);
    }
    await expect(pending).rejects.toThrow();
    expect(chunk.state).toBe("unloaded");
    expect(chunk.getPayload()).toBeNull();

    fetchChunk.mockResolvedValueOnce(validPayload);
    await chunk.load();
    expect(chunk.state).toBe("ready");
  });

  it("enters failed state on network failure and recovers on retry", async () => {
    const fetchChunk = vi
      .fn()
      .mockRejectedValueOnce(new Error("Network offline"))
      .mockResolvedValueOnce(validPayload);

    const chunk = new BasicChunkRuntime(sampleRef, { fetchChunk });

    await expect(chunk.load()).rejects.toThrow("Network offline");
    expect(chunk.state).toBe("failed");

    await chunk.load();
    expect(chunk.state).toBe("ready");
  });
});
