import type { QualityPreset } from "../../shared/types.ts";

export interface QualityConfig {
  maxPixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  farPlane: number;
}

const QUALITY_PRESETS: Record<QualityPreset, QualityConfig> = {
  low: {
    maxPixelRatio: 1,
    shadowsEnabled: false,
    shadowMapSize: 512,
    farPlane: 450,
  },
  medium: {
    maxPixelRatio: 1.5,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    farPlane: 700,
  },
  high: {
    maxPixelRatio: 2,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    farPlane: 1000,
  },
};

export function getQualityConfig(preset: QualityPreset): QualityConfig {
  return QUALITY_PRESETS[preset];
}
