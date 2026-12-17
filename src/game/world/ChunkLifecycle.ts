import type { WorldBounds } from "../../shared/types.ts";
import { parseChunkPayload, type ChunkManifestRef, type ChunkPayload } from "./ManifestSchemas.ts";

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
 * Hardened chunk lifecycle with internal AbortController cancellation,
 * Zod payload validation, safe disposal, and retry support.
 */
export class BasicChunkRuntime {
  readonly chunkId: string;
  private currentState: ChunkState = "unloaded";
  private inFlightLoad: Promise<void> | null = null;
  private activeController: AbortController | null = null;
  private payload: ChunkPayload | null = null;
  private generation = 0;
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

  getPayload(): ChunkPayload | null {
    return this.payload;
  }

  async load(externalSignal?: AbortSignal): Promise<void> {
    if (this.currentState === "ready" || this.currentState === "active") {
      return;
    }
    if (this.inFlightLoad) {
      return this.inFlightLoad;
    }

    const controller = new AbortController();
    const myGeneration = this.generation;
    this.activeController = controller;

    const onExternalAbort = (): void => {
      controller.abort();
    };
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener("abort", onExternalAbort, { once: true });
      }
    }

    const loadPromise = (async () => {
      try {
        this.currentState = "requested";
        if (this.isStale(myGeneration, controller.signal)) {
          throw new DOMException("Chunk load aborted", "AbortError");
        }

        this.currentState = "downloading";
        const data = await this.fetcher.fetchChunk(this.ref.url, controller.signal);
        if (this.isStale(myGeneration, controller.signal)) {
          throw new DOMException("Chunk load aborted during download", "AbortError");
        }

        this.currentState = "validating";
        const parsed = parseChunkPayload(data);
        if (parsed.chunkId !== this.chunkId) {
          throw new Error(
            `Chunk ID mismatch: expected "${this.chunkId}", got "${parsed.chunkId}".`,
          );
        }

        this.currentState = "parsing";
        if (this.isStale(myGeneration, controller.signal)) {
          throw new DOMException("Chunk load aborted before activation", "AbortError");
        }

        this.payload = parsed;
        this.currentState = "ready";
      } catch (err) {
        if (myGeneration === this.generation) {
          this.currentState = "failed";
        }
        throw err;
      } finally {
        externalSignal?.removeEventListener("abort", onExternalAbort);
        if (this.activeController === controller) {
          this.inFlightLoad = null;
          this.activeController = null;
        }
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
    if (this.currentState !== "active" && this.currentState !== "ready") {
      throw new Error(`Cannot deactivate chunk ${this.chunkId} from state "${this.currentState}".`);
    }
    this.currentState = "dormant";
  }

  dispose(): void {
    this.generation++;
    this.activeController?.abort();
    this.activeController = null;
    this.inFlightLoad = null;
    this.payload = null;
    this.currentState = "unloaded";
  }

  private isStale(myGeneration: number, signal: AbortSignal): boolean {
    return myGeneration !== this.generation || signal.aborted;
  }
}
