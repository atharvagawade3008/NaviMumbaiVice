import { useCallback, useState } from "react";
import type { GameRuntime, QualityPreset } from "../shared/types.ts";
import { GameCanvasHost } from "../ui/GameCanvasHost.tsx";
import { SpeedometerHud } from "../ui/SpeedometerHud.tsx";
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
  const loadingPercent = useGameStore((s) => s.loadingPercent);
  const loadingStage = useGameStore((s) => s.loadingStage);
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

  const handleResetVehicle = () => {
    runtime?.resetVehicle();
    if (screen === "paused") {
      resumeGame();
    }
  };

  const isRuntimeActive = screen === "loading" || screen === "playing" || screen === "paused";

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
            <p className="eyebrow">Phase 1 · Nerul Vertical Slice</p>
            <h1>Navi Mumbai Vice</h1>
            <p className="subtitle">
              Geographically grounded open-world driving in Nerul, Navi Mumbai.
            </p>

            <div className="control-group">
              <label htmlFor="district-select">Starting District</label>
              <select id="district-select" value="nerul" disabled>
                <option value="nerul">Nerul (Sector 19 / Palm Beach Corridor)</option>
              </select>
            </div>

            <div className="control-group">
              <label htmlFor="quality-select">Graphics Quality</label>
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
                Start Game
              </button>
              <button type="button" className="btn-secondary" onClick={toggleTelemetry}>
                Telemetry: {showTelemetry ? "ON" : "OFF"}
              </button>
            </div>

            <footer className="attribution-note">
              Map data © OpenStreetMap contributors (ODbL).
            </footer>
          </section>
        </main>
      )}

      {screen === "loading" && (
        <div className="overlay-backdrop" role="status" aria-live="polite">
          <section className="menu-card">
            <p className="eyebrow">Loading Nerul</p>
            <h2>Preparing Vertical Slice</h2>
            <p className="subtitle">{loadingStage}</p>
            <div className="loading-track">
              <div className="loading-fill" style={{ width: `${String(loadingPercent)}%` }} />
            </div>
            <div className="loading-percent">{loadingPercent}%</div>
          </section>
        </div>
      )}

      {(screen === "playing" || screen === "paused") && (
        <>
          <div className="hud-top-left">
            <span className="hud-badge">
              Camera: {cameraMode === "thirdPerson" ? "Third Person" : "Cockpit"}
            </span>
            <span className="hud-badge">Quality: {qualityPreset.toUpperCase()}</span>
            <button type="button" className="hud-btn" onClick={toggleTelemetry}>
              {showTelemetry ? "Hide Telemetry" : "Show Telemetry"}
            </button>
            {screen === "playing" && (
              <>
                <button type="button" className="hud-btn" onClick={handleResetVehicle}>
                  Reset (R)
                </button>
                <button type="button" className="hud-btn" onClick={pauseGame}>
                  Pause (Esc)
                </button>
              </>
            )}
          </div>

          <TelemetryOverlay runtime={runtime} visible={showTelemetry} />
          <SpeedometerHud runtime={runtime} />

          <div className="hud-controls-hint">
            W/S/A/D or Arrows: Drive · Space: Handbrake · C: Camera · R: Reset · Drag: Look
            (Cockpit) · Esc: Pause
          </div>
        </>
      )}

      {screen === "paused" && (
        <div className="overlay-backdrop">
          <section className="menu-card">
            <h2>Paused</h2>
            <div className="control-group">
              <label htmlFor="pause-quality-select">Graphics Quality</label>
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
              <button type="button" className="btn-secondary" onClick={handleResetVehicle}>
                Reset Vehicle
              </button>
              <button type="button" className="btn-secondary" onClick={exitToMenu}>
                Exit to Main Menu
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
