import demJson from "../../data/nerul-sample/nerul-dem.json";

export interface DemGrid {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cols: number;
  rows: number;
  stepMeters: number;
  elevationsMeters: number[];
}

/**
 * Bilinear DEM terrain height & slope sampler with flat fallback when data is unavailable.
 */
export class TerrainSampler {
  private readonly grid: DemGrid | null;

  constructor(grid: DemGrid | null = demJson) {
    if (
      grid &&
      grid.cols >= 2 &&
      grid.rows >= 2 &&
      grid.stepMeters > 0 &&
      grid.elevationsMeters.length >= grid.cols * grid.rows
    ) {
      this.grid = grid;
    } else {
      this.grid = null;
    }
  }

  hasElevationData(): boolean {
    return this.grid !== null;
  }

  sampleHeight(x: number, z: number): number {
    if (!this.grid) {
      return 0;
    }

    const { minX, maxX, minZ, maxZ, cols, rows, stepMeters, elevationsMeters } = this.grid;
    const clampedX = Math.max(minX, Math.min(maxX, x));
    const clampedZ = Math.max(minZ, Math.min(maxZ, z));

    const fx = (clampedX - minX) / stepMeters;
    const fz = (clampedZ - minZ) / stepMeters;

    const c0 = Math.min(cols - 2, Math.max(0, Math.floor(fx)));
    const r0 = Math.min(rows - 2, Math.max(0, Math.floor(fz)));
    const c1 = c0 + 1;
    const r1 = r0 + 1;

    const tx = Math.max(0, Math.min(1, fx - c0));
    const tz = Math.max(0, Math.min(1, fz - r0));

    const h00 = elevationsMeters[r0 * cols + c0] ?? 0;
    const h10 = elevationsMeters[r0 * cols + c1] ?? 0;
    const h01 = elevationsMeters[r1 * cols + c0] ?? 0;
    const h11 = elevationsMeters[r1 * cols + c1] ?? 0;

    const h0 = h00 + (h10 - h00) * tx;
    const h1 = h01 + (h11 - h01) * tx;
    return h0 + (h1 - h0) * tz;
  }

  sampleSlope(x: number, z: number, delta = 2.0): number {
    const hL = this.sampleHeight(x - delta, z);
    const hR = this.sampleHeight(x + delta, z);
    const hD = this.sampleHeight(x, z - delta);
    const hU = this.sampleHeight(x, z + delta);

    const dx = (hR - hL) / (2 * delta);
    const dz = (hU - hD) / (2 * delta);
    return Math.hypot(dx, dz);
  }
}
