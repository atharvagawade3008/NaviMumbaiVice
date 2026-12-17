import { useEffect, useRef } from "react";
import { NaviMumbaiRuntime } from "../game/bootstrap/NaviMumbaiRuntime.ts";
import type { GameRuntime } from "../shared/types.ts";
import { useGameStore } from "./useGameStore.ts";

interface GameCanvasHostProps {
  active: boolean;
  paused: boolean;
  onRuntimeReady: (runtime: GameRuntime | null) => void;
}

function checkWebGLAvailable(canvas: HTMLCanvasElement): boolean {
  try {
    const gl2 = canvas.getContext("webgl2");
    if (gl2) {
      return true;
    }
    const gl1 = canvas.getContext("webgl");
    return Boolean(gl1);
  } catch {
    return false;
  }
}

export function GameCanvasHost({ active, paused, onRuntimeReady }: GameCanvasHostProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runtimeRef = useRef<NaviMumbaiRuntime | null>(null);

  const qualityPreset = useGameStore((s) => s.qualityPreset);
  const pauseGame = useGameStore((s) => s.pauseGame);
  const setCameraMode = useGameStore((s) => s.setCameraMode);
  const setLoadingProgress = useGameStore((s) => s.setLoadingProgress);
  const finishLoading = useGameStore((s) => s.finishLoading);
  const setError = useGameStore((s) => s.setError);

  useEffect(() => {
    if (!active) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    if (!checkWebGLAvailable(canvas)) {
      setError("WebGL is not supported or is disabled in this browser.");
      return;
    }

    const runtime = new NaviMumbaiRuntime({
      onPauseRequested: () => {
        pauseGame();
      },
      onCameraModeChanged: (mode) => {
        setCameraMode(mode);
      },
      onLoadingProgress: (percent, stage) => {
        setLoadingProgress(percent, stage);
      },
      onContextLost: (reason) => {
        setError(reason);
      },
    });

    runtimeRef.current = runtime;
    onRuntimeReady(runtime);

    void runtime
      .start(canvas)
      .then(() => {
        finishLoading();
        canvas.focus();
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : "Failed to initialize game runtime.";
        setError(message);
      });

    return () => {
      onRuntimeReady(null);
      runtimeRef.current = null;
      void runtime.dispose();
    };
  }, [
    active,
    finishLoading,
    onRuntimeReady,
    pauseGame,
    setCameraMode,
    setError,
    setLoadingProgress,
  ]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime || !active) {
      return;
    }
    if (paused) {
      runtime.pause();
    } else {
      runtime.resume();
      canvasRef.current?.focus();
    }
  }, [active, paused]);

  useEffect(() => {
    runtimeRef.current?.setQualityPreset(qualityPreset);
  }, [qualityPreset]);

  return <canvas ref={canvasRef} className="game-canvas" tabIndex={0} />;
}
