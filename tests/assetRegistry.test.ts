import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssetRegistry, computeSha256Hash } from "../src/game/core/AssetRegistry.ts";

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

describe("AssetRegistry (Integrity & Disposal)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const samplePayload = new TextEncoder().encode(JSON.stringify({ ok: true, count: 42 }));

  async function makeDataManifest(id = "data.test.sample") {
    const hash = await computeSha256Hash(toArrayBuffer(samplePayload));
    return [
      {
        id,
        type: "data" as const,
        url: "/data/sample.json",
        format: "json",
        bytes: samplePayload.byteLength,
        contentHash: hash,
        licenceId: "cc0",
        tags: ["test"],
      },
    ];
  }

  it("rejects duplicate IDs, placeholder hashes, and unregistered assets", async () => {
    const registry = new AssetRegistry();
    const manifest = await makeDataManifest();
    registry.registerManifest(manifest);

    expect(() => {
      registry.registerManifest(manifest);
    }).toThrow(/Duplicate asset ID/);

    expect(() => {
      registry.registerManifest([
        {
          ...manifest[0],
          id: "data.placeholder",
          contentHash: "sha256:0000000000000000000000000000000000000000000000000000000000000000",
        },
      ]);
    }).toThrow(/placeholder/);

    await expect(registry.load("missing.asset")).rejects.toThrow(/not registered/);
  });

  it("verifies SHA-256 and byte size for valid assets and deduplicates concurrent loads", async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(toArrayBuffer(samplePayload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const registry = new AssetRegistry();
    registry.registerManifest(await makeDataManifest());

    const [a, b] = await Promise.all([
      registry.load<{ ok: boolean; count: number }>("data.test.sample"),
      registry.load<{ ok: boolean; count: number }>("data.test.sample"),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ ok: true, count: 42 });
    expect(b).toEqual({ ok: true, count: 42 });
    expect(registry.getRefCount("data.test.sample")).toBe(2);
    expect(registry.getLoadedBytes()).toBe(samplePayload.byteLength);

    registry.release("data.test.sample");
    registry.disposeUnused();
    expect(registry.getRefCount("data.test.sample")).toBe(1);
    expect(registry.getLoadedBytes()).toBe(samplePayload.byteLength);

    registry.release("data.test.sample");
    registry.disposeUnused();
    expect(registry.getRefCount("data.test.sample")).toBe(0);
    expect(registry.getLoadedBytes()).toBe(0);
  });

  it("rejects byte size mismatches and SHA-256 mismatches", async () => {
    const wrongSizeBytes = new TextEncoder().encode('{"ok":true}');
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(toArrayBuffer(wrongSizeBytes), { status: 200 })),
    );

    const registry = new AssetRegistry();
    registry.registerManifest(await makeDataManifest());

    await expect(registry.load("data.test.sample")).rejects.toThrow(/byte size mismatch/);
    expect(registry.getLoadedBytes()).toBe(0);

    // Same byte length, different content -> SHA-256 mismatch
    const tampered = new Uint8Array(samplePayload.byteLength);
    tampered.set(samplePayload);
    tampered[0] = tampered[0] === 123 ? 91 : 123;

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(toArrayBuffer(tampered), { status: 200 })),
    );

    await expect(registry.load("data.test.sample")).rejects.toThrow(/SHA-256 mismatch/);
    expect(registry.getLoadedBytes()).toBe(0);
  });

  it("rejects failed HTTP responses and corrupted GLB model data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Not Found", { status: 404 })));

    const registry = new AssetRegistry();
    registry.registerManifest(await makeDataManifest());
    await expect(registry.load("data.test.sample")).rejects.toThrow(/404/);

    const corruptGlb = new Uint8Array([0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08]);
    const corruptHash = await computeSha256Hash(toArrayBuffer(corruptGlb));
    registry.registerManifest([
      {
        id: "model.corrupt",
        type: "model",
        url: "/assets/corrupt.glb",
        format: "glb",
        bytes: corruptGlb.byteLength,
        contentHash: corruptHash,
        licenceId: "cc0",
        tags: ["test"],
      },
    ]);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(toArrayBuffer(corruptGlb), { status: 200 })),
    );

    await expect(registry.load("model.corrupt")).rejects.toThrow();
  });

  it("aborts pending fetches and prevents late completions from repopulating after disposeAll()", async () => {
    let resolveFetch: ((res: Response) => void) | undefined;
    let capturedSignal: AbortSignal | null | undefined;

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
        capturedSignal = init?.signal;
        return new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        });
      }),
    );

    const registry = new AssetRegistry();
    registry.registerManifest(await makeDataManifest());

    const loadA = registry.load("data.test.sample");
    const loadB = registry.load("data.test.sample");

    registry.disposeAll();
    expect(capturedSignal?.aborted).toBe(true);

    if (resolveFetch) {
      resolveFetch(new Response(toArrayBuffer(samplePayload), { status: 200 }));
    }

    await expect(loadA).rejects.toThrow();
    await expect(loadB).rejects.toThrow();
    expect(registry.getLoadedBytes()).toBe(0);
    expect(registry.getRefCount("data.test.sample")).toBe(0);
  });

  it("loads and verifies real nerul_bollard01.glb bytes from disk", async () => {
    const glbBytes = await readFile(path.resolve("public/assets/shared/props/nerul_bollard01.glb"));
    const manifestRaw = JSON.parse(
      await readFile(path.resolve("public/assets/shared/asset-manifest.json"), "utf8"),
    ) as unknown;

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(toArrayBuffer(glbBytes), { status: 200 })),
    );

    const registry = new AssetRegistry();
    registry.registerManifest(manifestRaw);

    const gltf = await registry.load<{ scene: unknown }>("prop.bollard.nerul01");
    expect(gltf.scene).toBeDefined();
    expect(registry.getLoadedBytes()).toBe(glbBytes.byteLength);

    registry.disposeAll();
    expect(registry.getLoadedBytes()).toBe(0);
  });
});
