import { useCallback, useState } from "react";
import type { GameRuntime, QualityPreset } from "../shared/types.ts";
import { GameCanvasHost } from "../ui/GameCanvasHost.tsx";
import { TelemetryOverlay } from "../ui/TelemetryOverlay.tsx";
import { useGameStore } from "../ui/useGameStore.ts";
import "./App.css";

const QUALITY_OPTIONS: QualityPreset[] = ["low", "medium", "high"];

export function App() {
  const [runtime, setRuntime] = useState<GameRuntime | null>(null);

  const screen = useGameStore((s) => s.screen);
  const qualityPreset = useGameStore((s) => s.qualityPreset);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const showTelemetry = useGameStore((s) => s.showTelemetry);
  const errorMessage = useGameStore((s) => s.errorMessage);

  const startGame = useGameStore((s) => s.startGame);
  const pauseGame = useGameStore((s) => s.pauseGame);
  const resumeGame = useGameStore((s) => s.resumeGame);
  const exitToMenu = useGameStore((s) => s.exitToMenu);
  const setQualityPreset = useGameStore((s) => s.setQualityPreset);
  const toggleTelemetry = useGameStore((s) => s.toggleTelemetry);

  const handleRuntimeReady = useCallback((nextRuntime: GameRuntime | null) => {
    setRuntime(nextRuntime);
  }, []);

  const isRuntimeActive = screen === "playing" || screen === "paused";

  return (
    <div className="app-shell">
      <GameCanvasHost
        active={isRuntimeActive}
        paused={screen === "paused"}
        onRuntimeReady={handleRuntimeReady}
      />

      {screen === "menu" && (
        <main className="overlay-backdrop">
          <section className="menu-card">
            <p className="eyebrow">Phase 0 Runtime Shell</p>
            <h1>Navi Mumbai Vice</h1>
            <p className="subtitle">
              Desktop-browser driving foundation. Nerul district vertical slice in preparation.
            </p>

            <div className="control-group">
              <label htmlFor="quality-select">Quality Preset</label>
              <select
                id="quality-select"
                value={qualityPreset}
                onChange={(e) => {
                  setQualityPreset(e.target.value as QualityPreset);
                }}
              >
                {QUALITY_OPTIONS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            <div className="button-row">
              <button type="button" className="btn-primary" onClick={startGame}>
                Start Test Drive
              </button>
              <button type="button" className="btn-secondary" onClick={toggleTelemetry}>
                Telemetry: {showTelemetry ? "ON" : "OFF"}
              </button>
            </div>

            <footer className="attribution-note">
              Geographic data attribution: © OpenStreetMap contributors (ODbL).
            </footer>
          </section>
        </main>
      )}

      {isRuntimeActive && (
        <>
          <div className="hud-top-left">
            <span className="hud-badge">
              Camera: {cameraMode === "thirdPerson" ? "Chase" : "Cockpit"}
            </span>
            <span className="hud-badge">Quality: {qualityPreset.toUpperCase()}</span>
            <button type="button" className="hud-btn" onClick={toggleTelemetry}>
              {showTelemetry ? "Hide Telemetry" : "Show Telemetry"}
            </button>
            {screen === "playing" && (
              <button type="button" className="hud-btn" onClick={pauseGame}>
                Pause (Esc)
              </button>
            )}
          </div>

          <TelemetryOverlay runtime={runtime} visible={showTelemetry} />

          <div className="hud-controls-hint">
            W/S/A/D or Arrows: Drive · Space: Handbrake · C: Camera · R: Reset · Esc: Pause
          </div>
        </>
      )}

      {screen === "paused" && (
        <div className="overlay-backdrop">
          <section className="menu-card">
            <h2>Paused</h2>
            <div className="control-group">
              <label htmlFor="pause-quality-select">Quality Preset</label>
              <select
                id="pause-quality-select"
                value={qualityPreset}
                onChange={(e) => {
                  setQualityPreset(e.target.value as QualityPreset);
                }}
              >
                {QUALITY_OPTIONS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
            <div className="button-row">
              <button type="button" className="btn-primary" onClick={resumeGame}>
                Resume
              </button>
              <button type="button" className="btn-secondary" onClick={exitToMenu}>
                Exit to Menu
              </button>
            </div>
          </section>
        </div>
      )}

      {screen === "error" && (
        <div className="overlay-backdrop">
          <section className="menu-card">
            <h2>Runtime Error</h2>
            <p className="error-text">{errorMessage ?? "An unexpected error occurred."}</p>
            <div className="button-row">
              <button type="button" className="btn-primary" onClick={exitToMenu}>
                Return to Menu
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
