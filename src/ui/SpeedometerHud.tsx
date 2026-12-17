import { useEffect, useState } from "react";
import type { GameRuntime } from "../shared/types.ts";

interface SpeedometerHudProps {
  runtime: GameRuntime | null;
}

/**
 * Coarse-polling speedometer and gear display (10 Hz).
 */
export function SpeedometerHud({ runtime }: SpeedometerHudProps) {
  const [speedKmh, setSpeedKmh] = useState(0);
  const [gearLabel, setGearLabel] = useState("N");

  useEffect(() => {
    if (!runtime) {
      return;
    }
    const update = () => {
      const t = runtime.getTelemetry();
      setSpeedKmh(t.speedKmh);
      setGearLabel(t.gearLabel);
    };
    update();
    const id = window.setInterval(update, 100);
    return () => {
      window.clearInterval(id);
    };
  }, [runtime]);

  return (
    <div className="speedometer-panel" aria-label="Speedometer">
      <div className="speed-value">{speedKmh}</div>
      <div className="speed-meta">
        <span className="speed-unit">KM/H</span>
        <span className="gear-badge">{gearLabel}</span>
      </div>
    </div>
  );
}
