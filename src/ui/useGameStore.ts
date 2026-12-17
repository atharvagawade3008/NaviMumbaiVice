import { create } from "zustand";
import type { CameraMode, QualityPreset } from "../shared/types.ts";

export type AppScreen = "menu" | "loading" | "playing" | "paused" | "error";

interface GameUIState {
  screen: AppScreen;
  qualityPreset: QualityPreset;
  cameraMode: CameraMode;
  showTelemetry: boolean;
  loadingPercent: number;
  loadingStage: string;
  errorMessage: string | null;
  startGame: () => void;
  setLoadingProgress: (percent: number, stage: string) => void;
  finishLoading: () => void;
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
  loadingPercent: 0,
  loadingStage: "Preparing...",
  errorMessage: null,
  startGame: () => {
    set({
      screen: "loading",
      loadingPercent: 0,
      loadingStage: "Initializing...",
      cameraMode: "thirdPerson",
      errorMessage: null,
    });
  },
  setLoadingProgress: (loadingPercent, loadingStage) => {
    set({ loadingPercent, loadingStage });
  },
  finishLoading: () => {
    set((state) => (state.screen === "loading" ? { screen: "playing" } : state));
  },
  pauseGame: () => {
    set((state) => (state.screen === "playing" ? { screen: "paused" } : state));
  },
  resumeGame: () => {
    set((state) => (state.screen === "paused" ? { screen: "playing" } : state));
  },
  exitToMenu: () => {
    set({ screen: "menu", errorMessage: null, loadingPercent: 0 });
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
