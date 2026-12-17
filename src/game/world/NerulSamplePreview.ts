import * as THREE from "three";
import nerulSampleData from "../../data/nerul-sample/nerul-osm-sample.json";

interface LocalPt {
  x: number;
  y: number;
  z: number;
}

interface SampleRoad {
  points: LocalPt[];
}

interface SampleBuilding {
  heightMeters: number;
  footprint: LocalPt[];
}

interface SampleDataset {
  roads: SampleRoad[];
  buildings: SampleBuilding[];
}

/**
 * Builds a lightweight Phase 0 preview of the imported Nerul OSM roads and building footprints.
 */
export function buildNerulSamplePreview(): THREE.Group {
  const group = new THREE.Group();
  group.name = "nerul-osm-preview";

  const dataset = nerulSampleData as SampleDataset;

  // Merge road segments into a single LineSegments draw call
  const roadPositions: number[] = [];
  for (const road of dataset.roads) {
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      if (a && b) {
        roadPositions.push(a.x, 0.06, a.z, b.x, 0.06, b.z);
      }
    }
  }

  if (roadPositions.length > 0) {
    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute("position", new THREE.Float32BufferAttribute(roadPositions, 3));
    const roadMat = new THREE.LineBasicMaterial({ color: 0xf4a261 });
    const roadLines = new THREE.LineSegments(roadGeo, roadMat);
    roadLines.name = "nerul-roads-preview";
    group.add(roadLines);
  }

  // Merge building footprint outlines into a single LineSegments draw call
  const buildingPositions: number[] = [];
  for (const bldg of dataset.buildings) {
    for (let i = 0; i < bldg.footprint.length - 1; i++) {
      const a = bldg.footprint[i];
      const b = bldg.footprint[i + 1];
      if (a && b) {
        buildingPositions.push(a.x, 0.08, a.z, b.x, 0.08, b.z);
      }
    }
  }

  if (buildingPositions.length > 0) {
    const bldgGeo = new THREE.BufferGeometry();
    bldgGeo.setAttribute("position", new THREE.Float32BufferAttribute(buildingPositions, 3));
    const bldgMat = new THREE.LineBasicMaterial({ color: 0x4ea8de });
    const bldgLines = new THREE.LineSegments(bldgGeo, bldgMat);
    bldgLines.name = "nerul-buildings-preview";
    group.add(bldgLines);
  }

  return group;
}
