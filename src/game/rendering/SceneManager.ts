import * as THREE from "three";
import { disposeObject3D } from "./disposeObject3D.ts";

/**
 * Owns the primary Three.js scene and separates static environment,
 * dynamic entities, and optional debug layers.
 */
export class SceneManager {
  readonly scene: THREE.Scene;
  readonly staticLayer: THREE.Group;
  readonly dynamicLayer: THREE.Group;
  readonly debugLayer: THREE.Group;

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9ec5e0);
    this.scene.fog = new THREE.FogExp2(0xa8cbe0, 0.0022);

    this.staticLayer = new THREE.Group();
    this.staticLayer.name = "layer-static";

    this.dynamicLayer = new THREE.Group();
    this.dynamicLayer.name = "layer-dynamic";

    this.debugLayer = new THREE.Group();
    this.debugLayer.name = "layer-debug";
    this.debugLayer.visible = false;

    this.scene.add(this.staticLayer, this.dynamicLayer, this.debugLayer);
  }

  addStatic(object: THREE.Object3D): void {
    this.staticLayer.add(object);
  }

  addDynamic(object: THREE.Object3D): void {
    this.dynamicLayer.add(object);
  }

  setDebugVisible(visible: boolean): void {
    this.debugLayer.visible = visible;
  }

  dispose(): void {
    disposeObject3D(this.scene);
    this.staticLayer.clear();
    this.dynamicLayer.clear();
    this.debugLayer.clear();
    this.scene.clear();
  }
}
