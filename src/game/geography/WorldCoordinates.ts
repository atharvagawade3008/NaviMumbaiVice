export interface Wgs84Point {
  longitude: number;
  latitude: number;
  elevationMeters?: number;
}

export interface UtmPoint {
  easting: number;
  northing: number;
  zone: number;
  hemisphere: "N" | "S";
}

export interface GameLocalPoint {
  x: number; // +X = East (metres)
  y: number; // +Y = Up (metres)
  z: number; // -Z = North, +Z = South (metres)
}

export interface WorldOriginMetadata {
  coordinateSystem: string;
  utmZone: number;
  hemisphere: "N" | "S";
  longitude: number;
  latitude: number;
  easting: number;
  northing: number;
}

// WGS84 ellipsoid constants
const WGS84_A = 6378137.0;
const WGS84_F = 1 / 298.257223563;
const WGS84_E2 = 2 * WGS84_F - WGS84_F * WGS84_F;
const WGS84_EP2 = WGS84_E2 / (1 - WGS84_E2);
const UTM_K0 = 0.9996;
const UTM_FALSE_EASTING = 500000.0;

export const NAVI_MUMBAI_UTM_ZONE = 43;
export const NAVI_MUMBAI_EPSG = "EPSG:32643";

/**
 * Default Nerul project origin near Nerul Sector 19 / Palm Beach Road corridor.
 */
export const DEFAULT_NERUL_ORIGIN: Wgs84Point = {
  longitude: 73.017,
  latitude: 19.033,
};

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function wgs84ToUtm(point: Wgs84Point, zone = NAVI_MUMBAI_UTM_ZONE): UtmPoint {
  const latRad = degToRad(point.latitude);
  const lonRad = degToRad(point.longitude);
  const centralMeridianRad = degToRad((zone - 1) * 6 - 180 + 3);

  const sinLat = Math.sin(latRad);
  const cosLat = Math.cos(latRad);
  const tanLat = Math.tan(latRad);

  const n = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  const t = tanLat * tanLat;
  const c = WGS84_EP2 * cosLat * cosLat;
  const aTerm = cosLat * (lonRad - centralMeridianRad);

  const e4 = WGS84_E2 * WGS84_E2;
  const e6 = e4 * WGS84_E2;

  const m =
    WGS84_A *
    ((1 - WGS84_E2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * latRad -
      ((3 * WGS84_E2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * latRad) +
      ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * latRad) -
      ((35 * e6) / 3072) * Math.sin(6 * latRad));

  const easting =
    UTM_FALSE_EASTING +
    UTM_K0 *
      n *
      (aTerm +
        ((1 - t + c) * Math.pow(aTerm, 3)) / 6 +
        ((5 - 18 * t + t * t + 72 * c - 58 * WGS84_EP2) * Math.pow(aTerm, 5)) / 120);

  let northing =
    UTM_K0 *
    (m +
      n *
        tanLat *
        ((aTerm * aTerm) / 2 +
          ((5 - t + 9 * c + 4 * c * c) * Math.pow(aTerm, 4)) / 24 +
          ((61 - 58 * t + t * t + 600 * c - 330 * WGS84_EP2) * Math.pow(aTerm, 6)) / 720));

  const hemisphere: "N" | "S" = point.latitude >= 0 ? "N" : "S";
  if (hemisphere === "S") {
    northing += 10000000.0;
  }

  return { easting, northing, zone, hemisphere };
}

export function utmToWgs84(utm: UtmPoint): Wgs84Point {
  const e1 = (1 - Math.sqrt(1 - WGS84_E2)) / (1 + Math.sqrt(1 - WGS84_E2));
  const x = utm.easting - UTM_FALSE_EASTING;
  const y = utm.hemisphere === "S" ? utm.northing - 10000000.0 : utm.northing;

  const m = y / UTM_K0;
  const mu =
    m /
    (WGS84_A *
      (1 - WGS84_E2 / 4 - (3 * WGS84_E2 * WGS84_E2) / 64 - (5 * Math.pow(WGS84_E2, 3)) / 256));

  const phi1Rad =
    mu +
    ((3 * e1) / 2 - (27 * Math.pow(e1, 3)) / 32) * Math.sin(2 * mu) +
    ((21 * e1 * e1) / 16 - (55 * Math.pow(e1, 4)) / 32) * Math.sin(4 * mu) +
    ((151 * Math.pow(e1, 3)) / 96) * Math.sin(6 * mu) +
    ((1097 * Math.pow(e1, 4)) / 512) * Math.sin(8 * mu);

  const sinPhi1 = Math.sin(phi1Rad);
  const cosPhi1 = Math.cos(phi1Rad);
  const tanPhi1 = Math.tan(phi1Rad);

  const n1 = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinPhi1 * sinPhi1);
  const t1 = tanPhi1 * tanPhi1;
  const c1 = WGS84_EP2 * cosPhi1 * cosPhi1;
  const r1 = (WGS84_A * (1 - WGS84_E2)) / Math.pow(1 - WGS84_E2 * sinPhi1 * sinPhi1, 1.5);
  const d = x / (n1 * UTM_K0);

  const latRad =
    phi1Rad -
    ((n1 * tanPhi1) / r1) *
      ((d * d) / 2 -
        ((5 + 3 * t1 + 10 * c1 - 4 * c1 * c1 - 9 * WGS84_EP2) * Math.pow(d, 4)) / 24 +
        ((61 + 90 * t1 + 298 * c1 + 45 * t1 * t1 - 252 * WGS84_EP2 - 3 * c1 * c1) *
          Math.pow(d, 6)) /
          720);

  const centralMeridianRad = degToRad((utm.zone - 1) * 6 - 180 + 3);
  const lonRad =
    centralMeridianRad +
    (d -
      ((1 + 2 * t1 + c1) * Math.pow(d, 3)) / 6 +
      ((5 - 2 * c1 + 28 * t1 - 3 * c1 * c1 + 8 * WGS84_EP2 + 24 * t1 * t1) * Math.pow(d, 5)) /
        120) /
      cosPhi1;

  return {
    latitude: radToDeg(latRad),
    longitude: radToDeg(lonRad),
  };
}

/**
 * Shared coordinate converter between WGS84, UTM Zone 43N, and Three.js Y-up game-local space.
 * Convention: +X = East, +Y = Up, -Z = North.
 */
export class WorldCoordinates {
  private readonly originUtm: UtmPoint;
  private readonly originWgs84: Wgs84Point;

  constructor(origin: Wgs84Point = DEFAULT_NERUL_ORIGIN, zone = NAVI_MUMBAI_UTM_ZONE) {
    this.originWgs84 = { ...origin };
    this.originUtm = wgs84ToUtm(origin, zone);
  }

  getOriginMetadata(): WorldOriginMetadata {
    return {
      coordinateSystem: NAVI_MUMBAI_EPSG,
      utmZone: this.originUtm.zone,
      hemisphere: this.originUtm.hemisphere,
      longitude: this.originWgs84.longitude,
      latitude: this.originWgs84.latitude,
      easting: this.originUtm.easting,
      northing: this.originUtm.northing,
    };
  }

  wgs84ToGameLocal(point: Wgs84Point): GameLocalPoint {
    const utm = wgs84ToUtm(point, this.originUtm.zone);
    return {
      x: utm.easting - this.originUtm.easting,
      y: point.elevationMeters ?? 0,
      z: -(utm.northing - this.originUtm.northing),
    };
  }

  gameLocalToWgs84(local: GameLocalPoint): Wgs84Point {
    const utm: UtmPoint = {
      easting: this.originUtm.easting + local.x,
      northing: this.originUtm.northing - local.z,
      zone: this.originUtm.zone,
      hemisphere: this.originUtm.hemisphere,
    };
    const wgs = utmToWgs84(utm);
    return {
      ...wgs,
      elevationMeters: local.y,
    };
  }
}
