import type { WorldBounds } from "../../shared/types.ts";
import type { ChunkManifestRef } from "./ManifestSchemas.ts";

export type ChunkState =
  | "unloaded"
  | "requested"
  | "downloading"
  | "validating"
  | "parsing"
  | "ready"
  | "active"
  | "dormant"
  | "failed";

export interface ChunkDataFetcher {
  fetchChunk(url: string, signal?: AbortSignal): Promise<unknown>;
}

/**
 * Basic Phase 0 chunk lifecycle implementation with concurrent-load deduplication
 * and AbortSignal cancellation.
 */
export class BasicChunkRuntime {
  readonly chunkId: string;
  private currentState: ChunkState = "unloaded";
  private inFlightLoad: Promise<void> | null = null;
  private payload: unknown = null;
  private readonly ref: ChunkManifestRef;
  private readonly fetcher: ChunkDataFetcher;

  constructor(ref: ChunkManifestRef, fetcher: ChunkDataFetcher) {
    this.chunkId = ref.chunkId;
    this.ref = ref;
    this.fetcher = fetcher;
  }

  get state(): ChunkState {
    return this.currentState;
  }

  getBounds(): WorldBounds {
    return this.ref.bounds;
  }

  getPayload(): unknown {
    return this.payload;
  }

  async load(signal?: AbortSignal): Promise<void> {
    if (this.currentState === "ready" || this.currentState === "active") {
      return;
    }
    if (this.inFlightLoad) {
      return this.inFlightLoad;
    }

    const loadPromise = (async () => {
      try {
        this.currentState = "requested";
        if (signal?.aborted) {
          throw new DOMException("Chunk load aborted", "AbortError");
        }

        this.currentState = "downloading";
        const data = await this.fetcher.fetchChunk(this.ref.url, signal);

        this.currentState = "validating";
        if (data === null || typeof data !== "object") {
          throw new Error(`Invalid chunk payload for ${this.chunkId}`);
        }

        this.currentState = "parsing";
        this.payload = data;
        this.currentState = "ready";
      } catch (err) {
        this.currentState = "failed";
        throw err;
      } finally {
        this.inFlightLoad = null;
      }
    })();

    this.inFlightLoad = loadPromise;
    return loadPromise;
  }

  activate(): void {
    if (this.currentState !== "ready" && this.currentState !== "dormant") {
      throw new Error(`Cannot activate chunk ${this.chunkId} from state "${this.currentState}".`);
    }
    this.currentState = "active";
  }

  deactivate(): void {
    if (this.currentState !== "active") {
      throw new Error(`Cannot deactivate chunk ${this.chunkId} from state "${this.currentState}".`);
    }
    this.currentState = "dormant";
  }

  dispose(): void {
    this.payload = null;
    this.inFlightLoad = null;
    this.currentState = "unloaded";
  }
}
