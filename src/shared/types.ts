export type QualityPreset = "low" | "medium" | "high";

export type CameraMode = "thirdPerson" | "cockpit";

export type RuntimeStatus = "idle" | "starting" | "running" | "paused" | "disposed" | "error";

export interface GameTelemetry {
  fps: number;
  frameTimeMs: number;
  p95FrameTimeMs: number;
  physicsTimeMs: number;
  drawCalls: number;
  triangles: number;
  activeChunks: number;
  loadedAssetBytes: number;
  speedKmh: number;
  gearLabel: string;
}

export interface GameRuntime {
  start(canvas: HTMLCanvasElement): Promise<void>;
  pause(): void;
  resume(): void;
  resetVehicle(): void;
  setQualityPreset(preset: QualityPreset): void;
  getTelemetry(): GameTelemetry;
  dispose(): Promise<void>;
}

export interface InputSnapshot {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1..1
  handbrake: boolean;
  resetPressed: boolean;
  pausePressed: boolean;
  cameraTogglePressed: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
}

export interface WorldBounds {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}
