import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { disposeObject3D } from "../rendering/disposeObject3D.ts";
import { parseAssetManifestList, type AssetManifestEntry } from "../world/ManifestSchemas.ts";

interface CachedAsset {
  entry: AssetManifestEntry;
  value: unknown;
  refCount: number;
}

/**
 * Centralized, reference-counted asset registry for GLB models and data assets.
 * Deduplicates concurrent loads and disposes unreferenced GPU resources.
 */
export class AssetRegistry {
  private readonly entries = new Map<string, AssetManifestEntry>();
  private readonly cache = new Map<string, CachedAsset>();
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private readonly gltfLoader = new GLTFLoader();
  private totalLoadedBytes = 0;

  registerManifest(rawEntries: unknown): void {
    const validated = parseAssetManifestList(rawEntries);
    for (const entry of validated) {
      if (this.entries.has(entry.id)) {
        throw new Error(`Duplicate asset ID "${entry.id}" registered in AssetRegistry.`);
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

    const existingPromise = this.inFlight.get(assetId);
    if (existingPromise) {
      const value = (await existingPromise) as T;
      const populated = this.cache.get(assetId);
      if (populated) {
        populated.refCount++;
      }
      return value;
    }

    const entry = this.entries.get(assetId);
    if (!entry) {
      throw new Error(`Asset "${assetId}" is not registered in AssetRegistry.`);
    }

    const loadPromise = this.fetchAndParse(entry).then((value) => {
      this.cache.set(assetId, { entry, value, refCount: 1 });
      this.totalLoadedBytes += entry.bytes;
      return value;
    });

    this.inFlight.set(assetId, loadPromise);
    try {
      return (await loadPromise) as T;
    } finally {
      this.inFlight.delete(assetId);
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

  disposeAll(): void {
    for (const cached of this.cache.values()) {
      this.disposeCachedValue(cached.value);
    }
    this.cache.clear();
    this.inFlight.clear();
    this.totalLoadedBytes = 0;
  }

  private async fetchAndParse(entry: AssetManifestEntry): Promise<unknown> {
    const response = await fetch(entry.url);
    if (!response.ok) {
      throw new Error(
        `Failed to fetch asset "${entry.id}" from ${entry.url}: ${String(response.status)}`,
      );
    }

    if (entry.type === "model") {
      const buffer = await response.arrayBuffer();
      const basePath = entry.url.slice(0, entry.url.lastIndexOf("/") + 1);
      return await this.gltfLoader.parseAsync(buffer, basePath);
    }

    if (entry.type === "data") {
      return (await response.json()) as unknown;
    }

    return await response.arrayBuffer();
  }

  private disposeCachedValue(value: unknown): void {
    if (value && typeof value === "object" && "scene" in value) {
      const gltf = value as GLTF;
      disposeObject3D(gltf.scene);
    }
  }
}
