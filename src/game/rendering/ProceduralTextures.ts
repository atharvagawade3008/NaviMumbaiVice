import * as THREE from "three";

export interface EnvironmentTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughnessMap: THREE.CanvasTexture;
  pavementMap: THREE.CanvasTexture;
  facadeWarmMap: THREE.CanvasTexture;
  facadeCoolMap: THREE.CanvasTexture;
  dispose: () => void;
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D canvas context unavailable for procedural textures.");
  }
  return [canvas, ctx];
}

function makeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates power-of-two procedural PBR textures for roads, pavements, and buildings.
 */
export function createEnvironmentTextures(): EnvironmentTextureSet {
  // 1. Asphalt Albedo (256x256) with subtle aggregate noise and dashed centre line
  const [asphaltCanvas, aCtx] = createCanvas(256);
  aCtx.fillStyle = "#2d3138";
  aCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3500; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const v = 38 + (i % 20);
    aCtx.fillStyle = `rgb(${String(v)},${String(v + 2)},${String(v + 5)})`;
    aCtx.fillRect(x, y, 2, 2);
  }
  // Edge lines
  aCtx.fillStyle = "#d9dee6";
  aCtx.fillRect(10, 0, 5, 256);
  aCtx.fillRect(241, 0, 5, 256);
  // Dashed centre line
  aCtx.fillStyle = "#f4c430";
  aCtx.fillRect(125, 16, 6, 96);
  aCtx.fillRect(125, 144, 6, 96);
  const asphaltMap = makeTexture(asphaltCanvas, 1, 1, true);

  // 2. Asphalt Roughness (256x256)
  const [roughCanvas, rCtx] = createCanvas(256);
  rCtx.fillStyle = "#c8c8c8";
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) {
    const x = (i * 59) % 256;
    const y = (i * 101) % 256;
    const g = 175 + (i % 50);
    rCtx.fillStyle = `rgb(${String(g)},${String(g)},${String(g)})`;
    rCtx.fillRect(x, y, 3, 3);
  }
  const asphaltRoughnessMap = makeTexture(roughCanvas, 1, 1, false);

  // 3. Concrete Pavement (128x128)
  const [paveCanvas, pCtx] = createCanvas(128);
  pCtx.fillStyle = "#7a7e85";
  pCtx.fillRect(0, 0, 128, 128);
  pCtx.strokeStyle = "#62666d";
  pCtx.lineWidth = 2;
  pCtx.strokeRect(1, 1, 62, 62);
  pCtx.strokeRect(65, 1, 62, 62);
  pCtx.strokeRect(1, 65, 62, 62);
  pCtx.strokeRect(65, 65, 62, 62);
  const pavementMap = makeTexture(paveCanvas, 1, 1, true);

  // 4. Facade Warm Residential (256x256)
  const [warmCanvas, wCtx] = createCanvas(256);
  wCtx.fillStyle = "#d9cbb8";
  wCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      wCtx.fillStyle = "#314357";
      wCtx.fillRect(14 + col * 62, 16 + row * 62, 34, 38);
      wCtx.fillStyle = "#b8ab98";
      wCtx.fillRect(12 + col * 62, 54 + row * 62, 38, 4);
    }
  }
  const facadeWarmMap = makeTexture(warmCanvas, 1, 1, true);

  // 5. Facade Cool Commercial (256x256)
  const [coolCanvas, cCtx] = createCanvas(256);
  cCtx.fillStyle = "#9aa7b5";
  cCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    cCtx.fillStyle = "#2b4257";
    cCtx.fillRect(8, 12 + row * 64, 240, 42);
    cCtx.fillStyle = "#7d8b99";
    for (let col = 1; col < 4; col++) {
      cCtx.fillRect(col * 64 - 2, 12 + row * 64, 4, 42);
    }
  }
  const facadeCoolMap = makeTexture(coolCanvas, 1, 1, true);

  return {
    asphaltMap,
    asphaltRoughnessMap,
    pavementMap,
    facadeWarmMap,
    facadeCoolMap,
    dispose: () => {
      asphaltMap.dispose();
      asphaltRoughnessMap.dispose();
      pavementMap.dispose();
      facadeWarmMap.dispose();
      facadeCoolMap.dispose();
    },
  };
}
