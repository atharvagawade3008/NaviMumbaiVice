import { describe, expect, it } from "vitest";
import {
  DEFAULT_NERUL_ORIGIN,
  NAVI_MUMBAI_EPSG,
  WorldCoordinates,
  wgs84ToUtm,
} from "../src/game/geography/WorldCoordinates.ts";

describe("WorldCoordinates (UTM 43N / Three.js Y-up)", () => {
  const coords = new WorldCoordinates(DEFAULT_NERUL_ORIGIN);

  it("records EPSG:32643 metadata and maps origin to (0, 0, 0)", () => {
    const meta = coords.getOriginMetadata();
    expect(meta.coordinateSystem).toBe(NAVI_MUMBAI_EPSG);
    expect(meta.utmZone).toBe(43);

    const localOrigin = coords.wgs84ToGameLocal(DEFAULT_NERUL_ORIGIN);
    expect(localOrigin.x).toBeCloseTo(0, 6);
    expect(localOrigin.y).toBe(0);
    expect(localOrigin.z).toBeCloseTo(0, 6);
  });

  it("locks axis sign conventions (+X East, -Z North, +Y Up)", () => {
    const eastPoint = coords.wgs84ToGameLocal({
      longitude: DEFAULT_NERUL_ORIGIN.longitude + 0.01,
      latitude: DEFAULT_NERUL_ORIGIN.latitude,
      elevationMeters: 12,
    });
    expect(eastPoint.x).toBeGreaterThan(900);
    expect(eastPoint.x).toBeLessThan(1200);
    expect(eastPoint.y).toBe(12);

    const northPoint = coords.wgs84ToGameLocal({
      longitude: DEFAULT_NERUL_ORIGIN.longitude,
      latitude: DEFAULT_NERUL_ORIGIN.latitude + 0.01,
    });
    expect(northPoint.z).toBeLessThan(-900);
    expect(northPoint.z).toBeGreaterThan(-1200);
  });

  it("round-trips Nerul and Seawoods control points within 1 cm", () => {
    const controlPoints = [
      { name: "Nerul Station", longitude: 73.0169, latitude: 19.0332, elevationMeters: 5.5 },
      { name: "DY Patil Stadium", longitude: 73.0268, latitude: 19.0422, elevationMeters: 8.0 },
      {
        name: "Seawoods Grand Central",
        longitude: 73.0186,
        latitude: 19.0226,
        elevationMeters: 4.2,
      },
    ];

    for (const pt of controlPoints) {
      const local = coords.wgs84ToGameLocal(pt);
      const roundTrip = coords.gameLocalToWgs84(local);
      expect(roundTrip.longitude).toBeCloseTo(pt.longitude, 7);
      expect(roundTrip.latitude).toBeCloseTo(pt.latitude, 7);
      expect(roundTrip.elevationMeters).toBeCloseTo(pt.elevationMeters, 6);

      const utmOriginal = wgs84ToUtm(pt);
      const utmRoundTrip = wgs84ToUtm(roundTrip);
      const errorMeters = Math.hypot(
        utmOriginal.easting - utmRoundTrip.easting,
        utmOriginal.northing - utmRoundTrip.northing,
      );
      expect(errorMeters).toBeLessThan(0.01);
    }
  });
});
