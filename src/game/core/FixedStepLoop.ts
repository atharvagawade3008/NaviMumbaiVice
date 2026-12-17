export const FIXED_STEP_SECONDS = 1 / 60;
export const MAX_FRAME_DELTA_SECONDS = 0.1;
export const MAX_CATCHUP_STEPS = 5;

export interface FixedStepCallbacks {
  onFixedUpdate: (fixedStepSeconds: number) => void;
  onRender: (interpolationAlpha: number, frameDeltaSeconds: number) => void;
}

export interface FrameMetrics {
  fps: number;
  frameTimeMs: number;
  p95FrameTimeMs: number;
  physicsTimeMs: number;
}

/**
 * Accumulator-based fixed-timestep loop with spiral-of-death clamping and p95 frame-time tracking.
 */
export class FixedStepLoop {
  private accumulator = 0;
  private lastTimestampMs: number | null = null;
  private readonly frameHistoryMs: number[] = [];
  private readonly maxHistorySize = 120;
  private lastPhysicsTimeMs = 0;
  private lastFrameTimeMs = 0;

  resetClock(): void {
    this.accumulator = 0;
    this.lastTimestampMs = null;
  }

  tick(nowMs: number, callbacks: FixedStepCallbacks): void {
    if (this.lastTimestampMs === null) {
      this.lastTimestampMs = nowMs;
      callbacks.onRender(0, 0);
      return;
    }

    const rawDeltaMs = Math.max(0, nowMs - this.lastTimestampMs);
    this.lastTimestampMs = nowMs;
    this.lastFrameTimeMs = rawDeltaMs;

    this.frameHistoryMs.push(rawDeltaMs);
    if (this.frameHistoryMs.length > this.maxHistorySize) {
      this.frameHistoryMs.shift();
    }

    const clampedDeltaSeconds = Math.min(rawDeltaMs / 1000, MAX_FRAME_DELTA_SECONDS);
    this.accumulator += clampedDeltaSeconds;

    const physicsStart = performance.now();
    let steps = 0;
    while (this.accumulator >= FIXED_STEP_SECONDS && steps < MAX_CATCHUP_STEPS) {
      callbacks.onFixedUpdate(FIXED_STEP_SECONDS);
      this.accumulator -= FIXED_STEP_SECONDS;
      steps++;
    }
    this.lastPhysicsTimeMs = performance.now() - physicsStart;

    if (steps === MAX_CATCHUP_STEPS && this.accumulator >= FIXED_STEP_SECONDS) {
      this.accumulator = 0;
    }

    const alpha = this.accumulator / FIXED_STEP_SECONDS;
    callbacks.onRender(alpha, clampedDeltaSeconds);
  }

  getMetrics(): FrameMetrics {
    const count = this.frameHistoryMs.length;
    if (count === 0) {
      return {
        fps: 0,
        frameTimeMs: 0,
        p95FrameTimeMs: 0,
        physicsTimeMs: 0,
      };
    }

    const sum = this.frameHistoryMs.reduce((acc, value) => acc + value, 0);
    const avgMs = sum / count;
    const sorted = [...this.frameHistoryMs].sort((a, b) => a - b);
    const p95Index = Math.min(count - 1, Math.floor(count * 0.95));
    const p95Ms = sorted[p95Index] ?? avgMs;

    return {
      fps: avgMs > 0 ? 1000 / avgMs : 0,
      frameTimeMs: this.lastFrameTimeMs,
      p95FrameTimeMs: p95Ms,
      physicsTimeMs: this.lastPhysicsTimeMs,
    };
  }
}
