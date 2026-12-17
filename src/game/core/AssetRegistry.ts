import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { disposeObject3D } from "../rendering/disposeObject3D.ts";
import { parseAssetManifestList, type AssetManifestEntry } from "../world/ManifestSchemas.ts";

interface CachedAsset {
  entry: AssetManifestEntry;
  value: unknown;
  refCount: number;
}

interface InFlightLoad {
  promise: Promise<unknown>;
  controller: AbortController;
  pendingRefCount: number;
  generation: number;
}

const PLACEHOLDER_HASH_RE = /^sha256:0{64}$/i;

function bytesToSha256Hex(digest: ArrayBuffer): string {
  const view = new Uint8Array(digest);
  let hex = "";
  for (const byte of view) {
    hex += byte.toString(16).padStart(2, "0");
  }
  return hex;
}

export async function computeSha256Hash(buffer: ArrayBuffer): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", buffer);
  return `sha256:${bytesToSha256Hex(digest)}`;
}

/**
 * Centralized, reference-counted asset registry for GLB models and data assets.
 * Verifies byte length and SHA-256 content hashes before parsing, deduplicates
 * concurrent loads, and safely aborts/disposes pending loads on disposeAll().
 */
export class AssetRegistry {
  private readonly entries = new Map<string, AssetManifestEntry>();
  private readonly cache = new Map<string, CachedAsset>();
  private readonly inFlight = new Map<string, InFlightLoad>();
  private readonly gltfLoader = new GLTFLoader();
  private totalLoadedBytes = 0;
  private generation = 0;

  registerManifest(rawEntries: unknown): void {
    const validated = parseAssetManifestList(rawEntries);
    for (const entry of validated) {
      if (this.entries.has(entry.id)) {
        throw new Error(`Duplicate asset ID "${entry.id}" registered in AssetRegistry.`);
      }
      if (PLACEHOLDER_HASH_RE.test(entry.contentHash)) {
        throw new Error(`Asset "${entry.id}" uses a placeholder all-zero contentHash.`);
      }
      this.entries.set(entry.id, entry);
    }
  }

  has(assetId: string): boolean {
    return this.entries.has(assetId);
  }

  getEntry(assetId: string): AssetManifestEntry | undefined {
    return this.entries.get(assetId);
  }

  getLoadedBytes(): number {
    return this.totalLoadedBytes;
  }

  getRefCount(assetId: string): number {
    return this.cache.get(assetId)?.refCount ?? 0;
  }

  async load<T>(assetId: string): Promise<T> {
    const cached = this.cache.get(assetId);
    if (cached) {
      cached.refCount++;
      return cached.value as T;
    }

    const existing = this.inFlight.get(assetId);
    if (existing) {
      existing.pendingRefCount++;
      return (await existing.promise) as T;
    }

    const entry = this.entries.get(assetId);
    if (!entry) {
      throw new Error(`Asset "${assetId}" is not registered in AssetRegistry.`);
    }

    const controller = new AbortController();
    const myGeneration = this.generation;
    const inFlightRecord: InFlightLoad = {
      promise: Promise.resolve(undefined),
      controller,
      pendingRefCount: 1,
      generation: myGeneration,
    };

    const loadPromise = this.fetchVerifyAndParse(entry, controller.signal, myGeneration).then(
      (value) => {
        if (myGeneration !== this.generation || controller.signal.aborted) {
          this.disposeCachedValue(value);
          throw new DOMException(`Asset "${entry.id}" load was disposed.`, "AbortError");
        }
        this.cache.set(assetId, {
          entry,
          value,
          refCount: inFlightRecord.pendingRefCount,
        });
        this.totalLoadedBytes += entry.bytes;
        return value;
      },
    );

    inFlightRecord.promise = loadPromise;
    this.inFlight.set(assetId, inFlightRecord);

    try {
      return (await loadPromise) as T;
    } finally {
      const current = this.inFlight.get(assetId);
      if (current === inFlightRecord) {
        this.inFlight.delete(assetId);
      }
    }
  }

  async preload(assetIds: string[]): Promise<void> {
    await Promise.all(assetIds.map((id) => this.load(id)));
  }

  release(assetId: string): void {
    const cached = this.cache.get(assetId);
    if (!cached) {
      return;
    }
    cached.refCount = Math.max(0, cached.refCount - 1);
  }

  disposeUnused(): void {
    for (const [id, cached] of this.cache.entries()) {
      if (cached.refCount <= 0) {
        this.disposeCachedValue(cached.value);
        this.totalLoadedBytes = Math.max(0, this.totalLoadedBytes - cached.entry.bytes);
        this.cache.delete(id);
      }
    }
  }

  /**
   * Aborts all in-flight fetches, invalidates pending parses, and disposes all cached assets.
   * The registry remains safe to reuse for deliberate subsequent loads after disposal.
   */
  disposeAll(): void {
    this.generation++;
    for (const pending of this.inFlight.values()) {
      pending.controller.abort();
    }
    this.inFlight.clear();

    for (const cached of this.cache.values()) {
      this.disposeCachedValue(cached.value);
    }
    this.cache.clear();
    this.totalLoadedBytes = 0;
  }

  private async fetchVerifyAndParse(
    entry: AssetManifestEntry,
    signal: AbortSignal,
    myGeneration: number,
  ): Promise<unknown> {
    const response = await fetch(entry.url, { signal });
    if (!response.ok) {
      throw new Error(
        `Failed to fetch asset "${entry.id}" from ${entry.url}: ${String(response.status)}`,
      );
    }

    const buffer = await response.arrayBuffer();
    if (myGeneration !== this.generation || signal.aborted) {
      throw new DOMException(`Asset "${entry.id}" load was aborted.`, "AbortError");
    }

    if (buffer.byteLength !== entry.bytes) {
      throw new Error(
        `Asset "${entry.id}" byte size mismatch: expected ${String(entry.bytes)} bytes, got ${String(buffer.byteLength)} bytes.`,
      );
    }

    if (PLACEHOLDER_HASH_RE.test(entry.contentHash)) {
      throw new Error(`Asset "${entry.id}" has a placeholder contentHash.`);
    }

    const actualHash = await computeSha256Hash(buffer);
    if (actualHash.toLowerCase() !== entry.contentHash.toLowerCase()) {
      throw new Error(
        `Asset "${entry.id}" SHA-256 mismatch: expected ${entry.contentHash}, got ${actualHash}.`,
      );
    }

    if (this.isStale(myGeneration, signal)) {
      throw new DOMException(`Asset "${entry.id}" load was aborted.`, "AbortError");
    }

    if (entry.type === "model") {
      const basePath = entry.url.slice(0, entry.url.lastIndexOf("/") + 1);
      const gltf = await this.gltfLoader.parseAsync(buffer, basePath);
      if (this.isStale(myGeneration, signal)) {
        this.disposeCachedValue(gltf);
        throw new DOMException(
          `Asset "${entry.id}" load was disposed during parsing.`,
          "AbortError",
        );
      }
      return gltf;
    }

    if (entry.type === "data") {
      const text = new TextDecoder().decode(buffer);
      return JSON.parse(text) as unknown;
    }

    return buffer;
  }

  private isStale(myGeneration: number, signal: AbortSignal): boolean {
    return myGeneration !== this.generation || signal.aborted;
  }

  private disposeCachedValue(value: unknown): void {
    if (value && typeof value === "object" && "scene" in value) {
      const gltf = value as GLTF;
      disposeObject3D(gltf.scene);
    }
  }
}
