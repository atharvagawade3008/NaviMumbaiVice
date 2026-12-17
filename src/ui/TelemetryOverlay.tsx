import { useEffect, useState } from "react";
import type { GameRuntime, GameTelemetry } from "../shared/types.ts";

interface TelemetryOverlayProps {
  runtime: GameRuntime | null;
  visible: boolean;
}

const EMPTY_TELEMETRY: GameTelemetry = {
  fps: 0,
  frameTimeMs: 0,
  p95FrameTimeMs: 0,
  physicsTimeMs: 0,
  drawCalls: 0,
  triangles: 0,
  activeChunks: 0,
  loadedAssetBytes: 0,
  speedKmh: 0,
  gearLabel: "N",
};

/**
 * Coarse-polling diagnostics overlay (4 Hz). Never driven by per-frame React state.
 */
export function TelemetryOverlay({ runtime, visible }: TelemetryOverlayProps) {
  const [telemetry, setTelemetry] = useState<GameTelemetry>(EMPTY_TELEMETRY);

  useEffect(() => {
    if (!visible || !runtime) {
      return;
    }

    const update = () => {
      setTelemetry(runtime.getTelemetry());
    };

    update();
    const intervalId = window.setInterval(update, 250);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [runtime, visible]);

  if (!visible) {
    return null;
  }

  return (
    <aside className="telemetry-panel" aria-label="Developer Telemetry">
      <div className="telemetry-title">Telemetry</div>
      <div className="telemetry-row">
        <span>FPS</span>
        <span>{telemetry.fps}</span>
      </div>
      <div className="telemetry-row">
        <span>Frame (ms)</span>
        <span>{telemetry.frameTimeMs.toFixed(2)}</span>
      </div>
      <div className="telemetry-row">
        <span>p95 Frame (ms)</span>
        <span>{telemetry.p95FrameTimeMs.toFixed(2)}</span>
      </div>
      <div className="telemetry-row">
        <span>Physics (ms)</span>
        <span>{telemetry.physicsTimeMs.toFixed(3)}</span>
      </div>
      <div className="telemetry-row">
        <span>Draw Calls</span>
        <span>{telemetry.drawCalls}</span>
      </div>
      <div className="telemetry-row">
        <span>Triangles</span>
        <span>{telemetry.triangles}</span>
      </div>
      <div className="telemetry-row">
        <span>Active Chunks</span>
        <span>{telemetry.activeChunks}</span>
      </div>
      <div className="telemetry-row">
        <span>Asset Bytes</span>
        <span>{telemetry.loadedAssetBytes}</span>
      </div>
    </aside>
  );
}
