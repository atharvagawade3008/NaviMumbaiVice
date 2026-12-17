# Phase 2 Data Sources & Attribution

## 1. Road Network & Building Footprints

- **Source:** OpenStreetMap via Overpass API (`https://overpass-api.de/api/interpreter`)
- **Licence:** Open Database License (ODbL-1.0)
- **Attribution:** `© OpenStreetMap contributors`
- **Bounds (WGS84):** `lat [19.026, 19.040]`, `lon [73.010, 73.026]` (Nerul, Navi Mumbai)
- **Imported Dataset:** `src/data/nerul-sample/nerul-osm-sample.json` (887 roads, 2,025 buildings)
- **Known Limitations:** See `src/data/nerul-sample/DATA_QUALITY_REPORT.md` — building heights are largely inferred when `height` tags are absent; OSM road geometries are centrelines rather than surveyed curb polygons.

## 2. Elevation / Terrain (DEM)

- **Source:** Copernicus DEM GLO-90 via Open-Meteo Elevation API (`https://api.open-meteo.com/v1/elevation`)
- **Licence:** CC-BY-4.0 (Copernicus DEM)
- **Attribution:** `Copernicus DEM via Open-Meteo Elevation API`
- **Grid Coverage:** `[-900, 900]` m × `[-900, 900]` m at `100 m` spacing (`19 × 19 = 361` samples), baseline `2 m` above sea level, max relative relief `35 m`.
- **Dataset:** `src/data/nerul-sample/nerul-dem.json`

## 3. 3D Assets

- `public/assets/shared/ASSET_CATALOG.csv` — `prop.bollard.nerul01` and `vehicle.player.sedan01` (project-authored, `CC0-1.0`).
