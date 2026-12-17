# Nerul OSM Sample — Data Quality Report

- **Query Date (ISO):** 2026-12-17T07:45:22.735Z
- **OSM Base Timestamp:** 2026-12-17T07:44:10Z
- **Coordinate System:** EPSG:32643
- **Bounds (WGS84):** lat [19.026, 19.04], lon [73.01, 73.026]
- **Attribution:** © OpenStreetMap contributors
- **Licence:** ODbL-1.0

## Summary Counts

| Metric                        | Count |
| ----------------------------- | ----: |
| Raw OSM nodes                 | 15364 |
| Raw OSM ways                  |  2912 |
| Valid roads                   |   887 |
| Omitted roads (< 2 nodes)     |     0 |
| Valid buildings               |  2025 |
| Omitted buildings (< 3 nodes) |     0 |

## Tag Completeness & Limitations

- Buildings with explicit `height`: **2**
- Buildings with inferred height (from `building:levels` or default 12 m): **2023**
- Roads missing `name` tag: **729**
- Roads missing `lanes` tag: **828**
- Road geometries are OSM centrelines, not full lane/curb polygons.
- Elevation is supplied separately by `nerul-dem.json` (Copernicus DEM GLO-90, 100 m grid) with 0 m fallback when unavailable.
