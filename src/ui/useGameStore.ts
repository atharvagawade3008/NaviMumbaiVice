import { create } from "zustand";
import type { CameraMode, QualityPreset } from "../shared/types.ts";

export type AppScreen = "menu" | "playing" | "paused" | "error";

interface GameUIState {
  screen: AppScreen;
  qualityPreset: QualityPreset;
  cameraMode: CameraMode;
  showTelemetry: boolean;
  errorMessage: string | null;
  startGame: () => void;
  pauseGame: () => void;
  resumeGame: () => void;
  exitToMenu: () => void;
  setQualityPreset: (preset: QualityPreset) => void;
  setCameraMode: (mode: CameraMode) => void;
  toggleTelemetry: () => void;
  setError: (message: string) => void;
}

export const useGameStore = create<GameUIState>((set) => ({
  screen: "menu",
  qualityPreset: "medium",
  cameraMode: "thirdPerson",
  showTelemetry: true,
  errorMessage: null,
  startGame: () => {
    set({ screen: "playing", errorMessage: null });
  },
  pauseGame: () => {
    set((state) => (state.screen === "playing" ? { screen: "paused" } : state));
  },
  resumeGame: () => {
    set((state) => (state.screen === "paused" ? { screen: "playing" } : state));
  },
  exitToMenu: () => {
    set({ screen: "menu", errorMessage: null });
  },
  setQualityPreset: (qualityPreset) => {
    set({ qualityPreset });
  },
  setCameraMode: (cameraMode) => {
    set({ cameraMode });
  },
  toggleTelemetry: () => {
    set((state) => ({ showTelemetry: !state.showTelemetry }));
  },
  setError: (errorMessage) => {
    set({ screen: "error", errorMessage });
  },
}));
