import * as THREE from "three";

const TEXTURE_KEYS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "aoMap",
  "emissiveMap",
  "alphaMap",
  "bumpMap",
  "displacementMap",
  "envMap",
] as const;

function isThreeMaterial(value: unknown): value is THREE.Material {
  return value instanceof THREE.Material;
}

function disposeMaterial(material: THREE.Material): void {
  const record = material as unknown as Record<string, unknown>;
  for (const key of TEXTURE_KEYS) {
    const value = record[key];
    if (value instanceof THREE.Texture) {
      value.dispose();
    }
  }
  material.dispose();
}

interface RenderableObject {
  geometry?: unknown;
  material?: unknown;
}

/**
 * Recursively disposes geometries, materials, and textures attached to an Object3D subtree.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((object) => {
    const renderable = object as RenderableObject;
    if (renderable.geometry instanceof THREE.BufferGeometry) {
      renderable.geometry.dispose();
    }

    if (Array.isArray(renderable.material)) {
      for (const mat of renderable.material) {
        if (isThreeMaterial(mat)) {
          disposeMaterial(mat);
        }
      }
    } else if (isThreeMaterial(renderable.material)) {
      disposeMaterial(renderable.material);
    }
  });
}
