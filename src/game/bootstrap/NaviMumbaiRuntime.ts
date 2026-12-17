import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type {
  CameraMode,
  GameRuntime,
  GameTelemetry,
  QualityPreset,
  RuntimeStatus,
} from "../../shared/types.ts";
import { FixedStepLoop } from "../core/FixedStepLoop.ts";
import { InputSystem } from "../input/InputSystem.ts";
import { disposeObject3D } from "../rendering/disposeObject3D.ts";
import { getQualityConfig } from "../rendering/QualitySettings.ts";
import { buildNerulSamplePreview } from "../world/NerulSamplePreview.ts";

export interface RuntimeCallbacks {
  onPauseRequested?: () => void;
  onCameraModeChanged?: (mode: CameraMode) => void;
  onContextLost?: (reason: string) => void;
}

interface PlaceholderVehicleState {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  prevX: number;
  prevZ: number;
  prevYaw: number;
}

/**
 * Dedicated Three.js game runtime. Owns the WebGLRenderer, scene graph,
 * fixed-timestep simulation loop, input sampling, and GPU resource disposal.
 */
export class NaviMumbaiRuntime implements GameRuntime {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private sunLight: THREE.DirectionalLight | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private worldRoot: THREE.Group | null = null;
  private vehicleGroup: THREE.Group | null = null;

  private readonly input = new InputSystem();
  private readonly loop = new FixedStepLoop();
  private readonly callbacks: RuntimeCallbacks;

  private status: RuntimeStatus = "idle";
  private qualityPreset: QualityPreset = "medium";
  private cameraMode: CameraMode = "thirdPerson";
  private rafId: number | null = null;
  private activeChunksCount = 1;
  private loadedAssetBytes = 0;

  private readonly vehicle: PlaceholderVehicleState = {
    x: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    prevX: 0,
    prevZ: 0,
    prevYaw: 0,
  };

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
    this.callbacks.onContextLost?.("WebGL context was lost. Please reload or resume.");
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

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87b7d6);
    scene.fog = new THREE.Fog(0x87b7d6, 120, 650);
    this.scene = scene;

    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(65, width / Math.max(1, height), 0.1, 700);
    this.camera = camera;

    this.setupLighting(scene);
    this.setupPlaceholderWorld(scene);
    this.applyQualityPreset();
    void this.loadSampleGlb(scene);

    canvas.addEventListener("webglcontextlost", this.handleContextLost);
    window.addEventListener("resize", this.handleResize);
    this.handleResize();

    this.input.attach(window);
    this.loop.resetClock();
    this.status = "running";
    this.scheduleNextFrame();

    await Promise.resolve();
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

  setQualityPreset(preset: QualityPreset): void {
    this.qualityPreset = preset;
    this.applyQualityPreset();
  }

  getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  setCameraMode(mode: CameraMode): void {
    if (this.cameraMode !== mode) {
      this.cameraMode = mode;
      this.callbacks.onCameraModeChanged?.(mode);
    }
  }

  getScene(): THREE.Scene | null {
    return this.scene;
  }

  addLoadedAssetBytes(bytes: number): void {
    this.loadedAssetBytes += Math.max(0, bytes);
  }

  setActiveChunksCount(count: number): void {
    this.activeChunksCount = Math.max(0, count);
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
      activeChunks: this.activeChunksCount,
      loadedAssetBytes: this.loadedAssetBytes,
    };
  }

  async dispose(): Promise<void> {
    this.status = "disposed";
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.input.detach(window);
    window.removeEventListener("resize", this.handleResize);
    if (this.canvas) {
      this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    }

    if (this.scene) {
      disposeObject3D(this.scene);
      this.scene.clear();
    }

    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.sunLight = null;
    this.worldRoot = null;
    this.vehicleGroup = null;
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
      onRender: (alpha) => {
        this.renderScene(alpha);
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
      this.setCameraMode(this.cameraMode === "thirdPerson" ? "cockpit" : "thirdPerson");
    }

    this.vehicle.prevX = this.vehicle.x;
    this.vehicle.prevZ = this.vehicle.z;
    this.vehicle.prevYaw = this.vehicle.yaw;

    if (snapshot.resetPressed) {
      this.vehicle.x = 0;
      this.vehicle.z = 0;
      this.vehicle.yaw = 0;
      this.vehicle.speed = 0;
      this.vehicle.prevX = 0;
      this.vehicle.prevZ = 0;
      this.vehicle.prevYaw = 0;
      return;
    }

    // Phase 0 placeholder kinematic motion until Rapier vehicle controller in Phase 1.
    const accel = 14;
    const reverseAccel = 10;
    const drag = snapshot.handbrake ? 8.5 : 2.2;
    const maxForwardSpeed = 28;
    const maxReverseSpeed = -10;

    if (snapshot.throttle > 0) {
      this.vehicle.speed += accel * snapshot.throttle * dt;
    }
    if (snapshot.brake > 0) {
      this.vehicle.speed -= reverseAccel * snapshot.brake * dt;
    }

    const dragSign = Math.sign(this.vehicle.speed);
    const dragDelta = drag * dt;
    if (Math.abs(this.vehicle.speed) <= dragDelta) {
      this.vehicle.speed = 0;
    } else {
      this.vehicle.speed -= dragSign * dragDelta;
    }

    this.vehicle.speed = Math.max(maxReverseSpeed, Math.min(maxForwardSpeed, this.vehicle.speed));

    if (Math.abs(this.vehicle.speed) > 0.25) {
      const steerFactor = Math.min(1, Math.abs(this.vehicle.speed) / 8);
      const directionSign = this.vehicle.speed >= 0 ? 1 : -1;
      this.vehicle.yaw += snapshot.steer * 2.1 * steerFactor * directionSign * dt;
    }

    this.vehicle.x -= Math.sin(this.vehicle.yaw) * this.vehicle.speed * dt;
    this.vehicle.z -= Math.cos(this.vehicle.yaw) * this.vehicle.speed * dt;
  }

  private renderScene(alpha: number): void {
    if (!this.renderer || !this.scene || !this.camera || !this.vehicleGroup) {
      return;
    }

    const interpX = THREE.MathUtils.lerp(this.vehicle.prevX, this.vehicle.x, alpha);
    const interpZ = THREE.MathUtils.lerp(this.vehicle.prevZ, this.vehicle.z, alpha);
    const interpYaw = THREE.MathUtils.lerp(this.vehicle.prevYaw, this.vehicle.yaw, alpha);

    this.vehicleGroup.position.set(interpX, 0, interpZ);
    this.vehicleGroup.rotation.y = interpYaw;

    if (this.cameraMode === "thirdPerson") {
      const chaseDistance = 9;
      const chaseHeight = 4;
      const camX = interpX + Math.sin(interpYaw) * chaseDistance;
      const camZ = interpZ + Math.cos(interpYaw) * chaseDistance;
      this.camera.position.set(camX, chaseHeight, camZ);
      this.camera.lookAt(interpX, 1.1, interpZ);
    } else {
      const cockpitForward = 0.35;
      const cockpitHeight = 1.35;
      const camX = interpX - Math.sin(interpYaw) * cockpitForward;
      const camZ = interpZ - Math.cos(interpYaw) * cockpitForward;
      const lookX = interpX - Math.sin(interpYaw) * 20;
      const lookZ = interpZ - Math.cos(interpYaw) * 20;
      this.camera.position.set(camX, cockpitHeight, camZ);
      this.camera.lookAt(lookX, 1.25, lookZ);
    }

    this.renderer.render(this.scene, this.camera);
  }

  private setupLighting(scene: THREE.Scene): void {
    const hemi = new THREE.HemisphereLight(0xdff1ff, 0x3b444b, 0.85);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4e0, 1.8);
    sun.position.set(45, 75, 35);
    sun.castShadow = true;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 220;
    sun.shadow.camera.left = -60;
    sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 60;
    sun.shadow.camera.bottom = -60;
    scene.add(sun);
    this.sunLight = sun;
  }

  private setupPlaceholderWorld(scene: THREE.Scene): void {
    const worldRoot = new THREE.Group();
    worldRoot.name = "world-root";

    const groundGeo = new THREE.PlaneGeometry(400, 400);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x353b42,
      roughness: 0.92,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    worldRoot.add(ground);

    const grid = new THREE.GridHelper(400, 80, 0x6c7a89, 0x4b5563);
    grid.position.y = 0.02;
    worldRoot.add(grid);

    const vehicleGroup = new THREE.Group();
    vehicleGroup.name = "player-vehicle-placeholder";

    const bodyGeo = new THREE.BoxGeometry(1.85, 0.75, 4.2);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xe63946,
      roughness: 0.35,
      metalness: 0.4,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.75;
    body.castShadow = true;
    vehicleGroup.add(body);

    const cabinGeo = new THREE.BoxGeometry(1.55, 0.55, 2.0);
    const cabinMat = new THREE.MeshStandardMaterial({
      color: 0x1d2633,
      roughness: 0.2,
      metalness: 0.6,
    });
    const cabin = new THREE.Mesh(cabinGeo, cabinMat);
    cabin.position.set(0, 1.32, 0.15);
    cabin.castShadow = true;
    vehicleGroup.add(cabin);

    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({
      color: 0x181a1f,
      roughness: 0.85,
      metalness: 0.1,
    });
    const wheelOffsets: Array<[number, number, number]> = [
      [-0.95, 0.36, -1.3],
      [0.95, 0.36, -1.3],
      [-0.95, 0.36, 1.3],
      [0.95, 0.36, 1.3],
    ];
    for (const [wx, wy, wz] of wheelOffsets) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(wx, wy, wz);
      wheel.castShadow = true;
      vehicleGroup.add(wheel);
    }

    worldRoot.add(vehicleGroup);
    worldRoot.add(buildNerulSamplePreview());
    scene.add(worldRoot);

    this.worldRoot = worldRoot;
    this.vehicleGroup = vehicleGroup;
  }

  private async loadSampleGlb(scene: THREE.Scene): Promise<void> {
    const loader = new GLTFLoader();
    try {
      const response = await fetch("/assets/shared/props/nerul_bollard01.glb");
      if (!response.ok) {
        return;
      }
      const buffer = await response.arrayBuffer();
      if (this.isDisposed()) {
        return;
      }
      const gltf = await loader.parseAsync(buffer, "/assets/shared/props/");
      if (this.isDisposed()) {
        disposeObject3D(gltf.scene);
        return;
      }
      gltf.scene.position.set(4, 0, -6);
      scene.add(gltf.scene);
      this.addLoadedAssetBytes(buffer.byteLength);
    } catch {
      // Non-critical sample prop failure must not crash the runtime.
    }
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
    if (this.worldRoot) {
      this.worldRoot.visible = true;
    }
  }
}
