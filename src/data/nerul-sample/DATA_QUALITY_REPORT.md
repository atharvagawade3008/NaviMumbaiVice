# Nerul OSM Sample — Data Quality Report

- **Query Date (ISO):** 2026-12-17T06:36:39.086Z
- **OSM Base Timestamp:** 2026-12-17T06:35:01Z
- **Coordinate System:** EPSG:32643
- **Bounds (WGS84):** lat [19.03, 19.036], lon [73.014, 73.021]
- **Attribution:** © OpenStreetMap contributors
- **Licence:** ODbL-1.0

## Summary Counts

| Metric                        | Count |
| ----------------------------- | ----: |
| Raw OSM nodes                 |  2882 |
| Raw OSM ways                  |   513 |
| Valid roads                   |   238 |
| Omitted roads (< 2 nodes)     |     0 |
| Valid buildings               |   275 |
| Omitted buildings (< 3 nodes) |     0 |

## Tag Completeness & Limitations

- Buildings with explicit `height`: **0**
- Buildings with inferred height (from `building:levels` or default 12 m): **275**
- Roads missing `name` tag: **200**
- Roads missing `lanes` tag: **218**
- Road geometries are OSM centrelines, not full lane/curb polygons.
- Elevation is flat (0 m) pending terrain/DEM integration.
