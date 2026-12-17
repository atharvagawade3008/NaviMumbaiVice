import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import nerulSampleData from "../../data/nerul-sample/nerul-osm-sample.json";
import type {
  CameraMode,
  GameRuntime,
  GameTelemetry,
  QualityPreset,
  RuntimeStatus,
} from "../../shared/types.ts";
import { CameraRig } from "../cameras/CameraRig.ts";
import { AssetRegistry } from "../core/AssetRegistry.ts";
import { FixedStepLoop } from "../core/FixedStepLoop.ts";
import { TerrainSampler } from "../geography/TerrainSampler.ts";
import { InputSystem } from "../input/InputSystem.ts";
import { PhysicsWorld } from "../physics/PhysicsWorld.ts";
import {
  createEnvironmentTextures,
  type EnvironmentTextureSet,
} from "../rendering/ProceduralTextures.ts";
import { getQualityConfig } from "../rendering/QualitySettings.ts";
import { SceneManager } from "../rendering/SceneManager.ts";
import { RoadGraph } from "../traffic/RoadGraph.ts";
import { TrafficManager } from "../traffic/TrafficManager.ts";
import { VehicleController } from "../vehicles/VehicleController.ts";
import { parseDistrictManifest } from "../world/ManifestSchemas.ts";
import type { SpawnTransform } from "../world/NerulWorldBuilder.ts";
import { isDrivableHighway, type WorldRoadData } from "../world/RoadBuilder.ts";
import { WorldStreamManager } from "../world/WorldStreamManager.ts";

export interface RuntimeCallbacks {
  onPauseRequested?: () => void;
  onCameraModeChanged?: (mode: CameraMode) => void;
  onLoadingProgress?: (percent: number, stage: string) => void;
  onContextLost?: (reason: string) => void;
}

function findSpawnOnNerulRoad(roads: WorldRoadData[], sampler: TerrainSampler): SpawnTransform {
  let bestDist = Infinity;
  let bestSpawn: SpawnTransform = { x: 0, y: sampler.sampleHeight(0, 0) + 0.6, z: 0, yaw: 0 };

  for (const road of roads) {
    if (!isDrivableHighway(road.highwayType)) {
      continue;
    }
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      if (!a || !b) {
        continue;
      }
      const midX = (a.x + b.x) * 0.5;
      const midZ = (a.z + b.z) * 0.5;
      const dist = Math.hypot(midX, midZ);
      if (dist < bestDist) {
        bestDist = dist;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        bestSpawn = {
          x: midX,
          y: sampler.sampleHeight(midX, midZ) + 0.6,
          z: midZ,
          yaw: Math.atan2(-dx, -dz),
        };
      }
    }
  }

  return bestSpawn;
}

function getTrafficDensityForPreset(preset: QualityPreset): number {
  switch (preset) {
    case "low":
      return 6;
    case "medium":
      return 12;
    case "high":
      return 20;
  }
}

/**
 * Dedicated Three.js + Rapier 3D game runtime for Navi Mumbai Vice.
 * Owns renderer, SceneManager, PhysicsWorld, AssetRegistry, WorldStreamManager,
 * TrafficManager, VehicleController, and CameraRig.
 */
export class NaviMumbaiRuntime implements GameRuntime {
  private renderer: THREE.WebGLRenderer | null = null;
  private sceneManager: SceneManager | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private sunLight: THREE.DirectionalLight | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private textures: EnvironmentTextureSet | null = null;

  private readonly input = new InputSystem();
  private readonly loop = new FixedStepLoop();
  private readonly assets = new AssetRegistry();
  private readonly physics = new PhysicsWorld();
  private readonly cameraRig = new CameraRig();
  private readonly callbacks: RuntimeCallbacks;

  private streamManager: WorldStreamManager | null = null;
  private trafficManager: TrafficManager | null = null;
  private vehicleController: VehicleController | null = null;
  private vehicleRoot: THREE.Object3D | null = null;
  private spawnTransform: SpawnTransform = { x: 0, y: 0.6, z: 0, yaw: 0 };

  private status: RuntimeStatus = "idle";
  private qualityPreset: QualityPreset = "medium";
  private rafId: number | null = null;
  private streamTickCounter = 0;

  private readonly tmpPosePos = new THREE.Vector3();
  private readonly tmpPoseQuat = new THREE.Quaternion();
  private readonly tmpForward = new THREE.Vector3();

  private readonly handleResize = (): void => {
    if (!this.renderer || !this.camera || !this.canvas) {
      return;
    }
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  };

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.pause();
    this.status = "error";
    this.callbacks.onContextLost?.("WebGL context was lost. Please reload or return to menu.");
  };

  constructor(callbacks: RuntimeCallbacks = {}) {
    this.callbacks = callbacks;
  }

  async start(canvas: HTMLCanvasElement): Promise<void> {
    if (this.status === "running" || this.status === "starting") {
      return;
    }
    this.status = "starting";
    this.canvas = canvas;

    try {
      this.callbacks.onLoadingProgress?.(10, "Initializing WebGL renderer...");
      const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: "high-performance",
      });
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer = renderer;

      const sceneManager = new SceneManager();
      this.sceneManager = sceneManager;

      const width = canvas.clientWidth || window.innerWidth;
      const height = canvas.clientHeight || window.innerHeight;
      const camera = new THREE.PerspectiveCamera(65, width / Math.max(1, height), 0.1, 800);
      this.camera = camera;

      this.setupLighting(sceneManager.scene);

      this.callbacks.onLoadingProgress?.(25, "Initializing Rapier 3D physics...");
      await this.physics.init();
      if (this.isDisposed()) {
        return;
      }

      this.callbacks.onLoadingProgress?.(45, "Verifying shared assets...");
      await this.loadSharedManifestAndAssets();
      if (this.isDisposed()) {
        return;
      }

      this.callbacks.onLoadingProgress?.(65, "Streaming Nerul terrain and roads...");
      const districtResp = await fetch("/districts/nerul/district.manifest.json");
      if (!districtResp.ok) {
        throw new Error(`Failed to load Nerul district manifest: ${String(districtResp.status)}`);
      }
      const districtManifest = parseDistrictManifest((await districtResp.json()) as unknown);
      if (this.isDisposed()) {
        return;
      }

      const sampler = new TerrainSampler();
      const dataset = nerulSampleData as { roads: WorldRoadData[] };
      this.spawnTransform = findSpawnOnNerulRoad(dataset.roads, sampler);

      const textures = createEnvironmentTextures();
      this.textures = textures;

      const streamManager = new WorldStreamManager(
        districtManifest,
        sampler,
        sceneManager,
        this.physics,
        this.assets,
        textures,
        {
          terrainSegments: this.qualityPreset === "low" ? 14 : 22,
          lodDistanceMeters: this.qualityPreset === "low" ? 500 : 750,
        },
      );
      this.streamManager = streamManager;
      await streamManager.loadInitialChunks(
        new THREE.Vector3(this.spawnTransform.x, this.spawnTransform.y, this.spawnTransform.z),
      );
      if (this.isDisposed()) {
        return;
      }

      this.callbacks.onLoadingProgress?.(82, "Initializing Nerul road traffic...");
      const roadGraph = new RoadGraph(dataset.roads);
      const traffic = new TrafficManager(
        roadGraph,
        sampler,
        sceneManager,
        20,
        getTrafficDensityForPreset(this.qualityPreset),
      );
      traffic.spawnInBounds({ minX: -300, minZ: -300, maxX: 300, maxZ: 300 });
      this.trafficManager = traffic;

      this.callbacks.onLoadingProgress?.(92, "Spawning player vehicle...");
      this.vehicleController = new VehicleController(this.physics, this.spawnTransform);
      this.vehicleRoot = await this.createVehicleVisual();
      sceneManager.addDynamic(this.vehicleRoot);

      this.applyQualityPreset();

      canvas.addEventListener("webglcontextlost", this.handleContextLost);
      window.addEventListener("resize", this.handleResize);
      this.handleResize();

      this.input.attach(window);
      this.cameraRig.reset();
      this.loop.resetClock();
      this.status = "running";
      this.callbacks.onLoadingProgress?.(100, "Ready");
      this.scheduleNextFrame();
    } catch (err) {
      await this.dispose();
      this.status = "error";
      throw err;
    }
  }

  pause(): void {
    if (this.status !== "running") {
      return;
    }
    this.status = "paused";
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resume(): void {
    if (this.status !== "paused") {
      return;
    }
    this.status = "running";
    this.loop.resetClock();
    this.scheduleNextFrame();
  }

  resetVehicle(): void {
    this.vehicleController?.reset(this.spawnTransform);
    this.cameraRig.reset();
  }

  setQualityPreset(preset: QualityPreset): void {
    this.qualityPreset = preset;
    this.trafficManager?.setDensityCount(getTrafficDensityForPreset(preset));
    this.applyQualityPreset();
  }

  getCameraMode(): CameraMode {
    return this.cameraRig.getMode();
  }

  setCameraMode(mode: CameraMode): void {
    if (this.cameraRig.getMode() !== mode) {
      this.cameraRig.setMode(mode);
      this.callbacks.onCameraModeChanged?.(mode);
    }
  }

  getTelemetry(): GameTelemetry {
    const metrics = this.loop.getMetrics();
    const info = this.renderer?.info;
    return {
      fps: Math.round(metrics.fps),
      frameTimeMs: Number(metrics.frameTimeMs.toFixed(2)),
      p95FrameTimeMs: Number(metrics.p95FrameTimeMs.toFixed(2)),
      physicsTimeMs: Number(metrics.physicsTimeMs.toFixed(3)),
      drawCalls: info?.render.calls ?? 0,
      triangles: info?.render.triangles ?? 0,
      activeChunks: this.streamManager?.getActiveChunkCount() ?? 0,
      loadedAssetBytes: this.assets.getLoadedBytes(),
      speedKmh: this.vehicleController?.getSpeedKmh() ?? 0,
      gearLabel: this.vehicleController?.getGearLabel() ?? "N",
    };
  }

  async dispose(): Promise<void> {
    if (this.status === "disposed") {
      return;
    }
    this.status = "disposed";
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    if (typeof window !== "undefined") {
      this.input.detach(window);
      window.removeEventListener("resize", this.handleResize);
    }
    if (this.canvas) {
      this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    }

    this.trafficManager?.dispose();
    this.trafficManager = null;

    this.streamManager?.dispose();
    this.streamManager = null;

    this.textures?.dispose();
    this.textures = null;

    this.sceneManager?.dispose();
    this.sceneManager = null;

    this.assets.disposeAll();
    this.physics.dispose();

    this.renderer?.dispose();
    this.renderer = null;
    this.camera = null;
    this.sunLight = null;
    this.vehicleController = null;
    this.vehicleRoot = null;
    this.canvas = null;

    await Promise.resolve();
  }

  private scheduleNextFrame(): void {
    if (this.status !== "running") {
      return;
    }
    this.rafId = requestAnimationFrame((nowMs) => {
      this.tickFrame(nowMs);
    });
  }

  private tickFrame(nowMs: number): void {
    if (this.status !== "running") {
      return;
    }

    this.loop.tick(nowMs, {
      onFixedUpdate: (dt) => {
        this.fixedUpdate(dt);
      },
      onRender: (alpha, frameDelta) => {
        this.renderScene(alpha, frameDelta);
      },
    });

    this.scheduleNextFrame();
  }

  private fixedUpdate(dt: number): void {
    const snapshot = this.input.sample();

    if (snapshot.pausePressed) {
      this.pause();
      this.callbacks.onPauseRequested?.();
      return;
    }

    if (snapshot.cameraTogglePressed) {
      this.setCameraMode(this.cameraRig.getMode() === "thirdPerson" ? "cockpit" : "thirdPerson");
    }

    if (snapshot.lookDeltaX !== 0 || snapshot.lookDeltaY !== 0) {
      this.cameraRig.applyLookDelta(snapshot.lookDeltaX, snapshot.lookDeltaY);
    }

    if (snapshot.resetPressed) {
      this.resetVehicle();
      return;
    }

    if (this.vehicleController) {
      this.vehicleController.fixedUpdate(dt, snapshot);
      this.physics.step(dt);

      const t = this.vehicleController.body.translation();
      const r = this.vehicleController.body.rotation();
      this.tmpPosePos.set(t.x, t.y, t.z);
      this.tmpPoseQuat.set(r.x, r.y, r.z, r.w);
      this.tmpForward.set(0, 0, -1).applyQuaternion(this.tmpPoseQuat).normalize();

      this.trafficManager?.update(dt, this.tmpPosePos);

      this.streamTickCounter++;
      if (this.streamTickCounter >= 15) {
        this.streamTickCounter = 0;
        this.streamManager?.update(this.tmpPosePos, this.tmpForward);
      }
    }
  }

  private renderScene(alpha: number, frameDelta: number): void {
    if (
      !this.renderer ||
      !this.sceneManager ||
      !this.camera ||
      !this.vehicleController ||
      !this.vehicleRoot
    ) {
      return;
    }

    this.vehicleController.syncVisual(alpha, this.vehicleRoot);
    this.vehicleController.getInterpolatedPose(alpha, this.tmpPosePos, this.tmpPoseQuat);

    if (this.sunLight) {
      this.sunLight.position.set(
        this.tmpPosePos.x + 45,
        this.tmpPosePos.y + 75,
        this.tmpPosePos.z + 35,
      );
      this.sunLight.target.position.copy(this.tmpPosePos);
      this.sunLight.target.updateMatrixWorld();
    }

    this.cameraRig.update(
      this.camera,
      this.tmpPosePos,
      this.tmpPoseQuat,
      this.vehicleController.getSpeedKmh() / 3.6,
      frameDelta,
      this.physics,
      this.vehicleController.body,
    );

    this.renderer.render(this.sceneManager.scene, this.camera);
  }

  private setupLighting(scene: THREE.Scene): void {
    const hemi = new THREE.HemisphereLight(0xdff1ff, 0x454e45, 0.9);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 2.0);
    sun.position.set(45, 75, 35);
    sun.castShadow = true;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 220;
    sun.shadow.camera.left = -70;
    sun.shadow.camera.right = 70;
    sun.shadow.camera.top = 70;
    sun.shadow.camera.bottom = -70;
    sun.shadow.bias = -0.0005;
    scene.add(sun);
    scene.add(sun.target);
    this.sunLight = sun;
  }

  private async loadSharedManifestAndAssets(): Promise<void> {
    try {
      const response = await fetch("/assets/shared/asset-manifest.json");
      if (!response.ok) {
        return;
      }
      const raw = (await response.json()) as unknown;
      this.assets.registerManifest(raw);
      await this.assets.preload(["vehicle.player.sedan01", "prop.bollard.nerul01"]);
    } catch {
      // Fallback primitives remain available if manifest preload fails.
    }
  }

  private async createVehicleVisual(): Promise<THREE.Object3D> {
    if (this.assets.has("vehicle.player.sedan01")) {
      try {
        const gltf = await this.assets.load<GLTF>("vehicle.player.sedan01");
        const clone = gltf.scene.clone(true);
        clone.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        return clone;
      } catch {
        // Fall through to fallback box visual.
      }
    }

    const fallback = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.75, 4.2),
      new THREE.MeshStandardMaterial({ color: 0xd1232d, roughness: 0.35 }),
    );
    body.position.y = 0.65;
    body.castShadow = true;
    fallback.add(body);
    return fallback;
  }

  private isDisposed(): boolean {
    return this.status === "disposed";
  }

  private applyQualityPreset(): void {
    const config = getQualityConfig(this.qualityPreset);
    if (this.renderer) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, config.maxPixelRatio));
      this.renderer.shadowMap.enabled = config.shadowsEnabled;
    }
    if (this.sunLight) {
      this.sunLight.castShadow = config.shadowsEnabled;
      this.sunLight.shadow.mapSize.set(config.shadowMapSize, config.shadowMapSize);
    }
    if (this.camera) {
      this.camera.far = config.farPlane;
      this.camera.updateProjectionMatrix();
    }
  }
}
