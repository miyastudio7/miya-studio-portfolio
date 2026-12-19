import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface BrolexSceneController {
  setScrollProgress: (p: number) => void;
  setShowreelMode: (active: boolean, targetCanvas?: HTMLCanvasElement | null) => void;
  resize: () => void;
  dispose: () => void;
}

const FACE_UV_URL = '/src/assets/images/avatar_face_uv_1797411058775.jpg';

const BG_HEX = 0xe9e6e1;
const _lookTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createWoolTextures(maxAniso: number): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2ede3';
  ctx.fillRect(0, 0, 256, 256);

  const b = document.createElement('canvas');
  b.width = 256;
  b.height = 256;
  const btx = b.getContext('2d')!;
  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = 230 + Math.floor(Math.random() * 22);
    ctx.fillStyle = `rgb(${shade},${shade - 5},${shade - 12})`;
    ctx.fillRect(x, y, 2, 1.5);

    const bShade = 110 + Math.floor(Math.random() * 38);
    btx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    btx.fillRect(x, y, 2, 1.5);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

function createRibbingTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Cream base with burnt-orange double stripes matching the varsity cuff/collar
  ctx.fillStyle = '#f1ece2';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#ff5a1f';
  ctx.fillRect(0, 48, 256, 44);
  ctx.fillRect(0, 164, 256, 44);

  // Fine knitted vertical rib lines
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let x = 0; x < 256; x += 6) {
    ctx.fillRect(x, 0, 2, 256);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createBackPatchTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f2ede3';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle wool grain
  for (let i = 0; i < 3000; i++) {
    const shade = 232 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgb(${shade},${shade - 5},${shade - 12})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // Chenille "26" varsity back patch
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 220px Archivo, Arial Black, sans-serif';

  // Cream felt border
  ctx.lineWidth = 24;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText('26', 256, 256);

  // Outer burnt-orange stitch shadow
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#c93c09';
  ctx.strokeText('26', 256, 256);

  // Core burnt-orange chenille fill
  ctx.fillStyle = '#ff5a1f';
  ctx.fillText('26', 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(35, 30, 26, 0.34)');
  grad.addColorStop(0.55, 'rgba(35, 30, 26, 0.14)');
  grad.addColorStop(1, 'rgba(35, 30, 26, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSeamlessFaceAtlas(img: HTMLImageElement, maxAniso: number): {
  texture: THREE.CanvasTexture;
  skinHex: number;
} {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;

  // Sample average skin color from cheeks of loaded portrait
  const probe = document.createElement('canvas');
  probe.width = 256;
  probe.height = 256;
  const ptx = probe.getContext('2d', { willReadFrequently: true })!;
  ptx.drawImage(img, 0, 0, 256, 256);

  const sampleBox = (sx: number, sy: number, sw: number, sh: number): [number, number, number] => {
    const d = ptx.getImageData(sx, sy, sw, sh).data;
    let r = 0, g = 0, b = 0;
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i];
      g += d[i + 1];
      b += d[i + 2];
    }
    return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
  };

  // Sample left & right cheek patches cleanly inside the face oval
  const lc = sampleBox(92, 122, 14, 14);
  const rc = sampleBox(150, 122, 14, 14);
  const skinR = Math.round((lc[0] + rc[0]) / 2);
  const skinG = Math.round((lc[1] + rc[1]) / 2);
  const skinB = Math.round((lc[2] + rc[2]) / 2);
  const skinHex = (skinR << 16) | (skinG << 8) | skinB;

  // Base fill = exact matched skin tone so side/back of head & ears match seamlessly
  ctx.fillStyle = `rgb(${skinR},${skinG},${skinB})`;
  ctx.fillRect(0, 0, size, size);

  // Hair cap zone in top 22% of UV atlas
  ctx.fillStyle = '#151414';
  ctx.fillRect(0, 0, size, Math.round(size * 0.24));

  // Crop centered face from portrait (x: 0.28..0.72, y: 0.14..0.74) onto front hemisphere of UV (u: 0.29..0.71, v-top: 0.14..0.82)
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  // Draw elliptical feathered face patch directly centered at (512, 500)
  const patch = document.createElement('canvas');
  patch.width = size;
  patch.height = size;
  const pct = patch.getContext('2d')!;
  pct.drawImage(
    img,
    srcW * 0.275, srcH * 0.16, srcW * 0.45, srcH * 0.57,
    size * 0.255, size * 0.15, size * 0.49, size * 0.69
  );

  // Soft elliptical alpha mask so face edges melt invisibly into matched skin tone
  pct.globalCompositeOperation = 'destination-in';
  const maskGrad = pct.createRadialGradient(
    size * 0.5, size * 0.49, size * 0.15,
    size * 0.5, size * 0.49, size * 0.275
  );
  maskGrad.addColorStop(0, 'rgba(0,0,0,1)');
  maskGrad.addColorStop(0.68, 'rgba(0,0,0,0.92)');
  maskGrad.addColorStop(1, 'rgba(0,0,0,0)');
  pct.fillStyle = maskGrad;
  pct.fillRect(0, 0, size, size);

  ctx.drawImage(patch, 0, 0);

  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAniso;
  texture.needsUpdate = true;

  return { texture, skinHex };
}

function createSculptedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.132, 48, 36);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Proportions: oval human cranium + slightly tapered jawline below cheek level
    y *= 1.18;
    if (y < 0) {
      const jawT = Math.min(1, -y / 0.155);
      x *= 1 - jawT * 0.24;
      z *= 1 - jawT * 0.18;
    } else {
      z *= 1.06; // subtle cranium back depth
    }

    // Subtle anatomical nose bridge + tip protrusion on front (+Z)
    if (z > 0.04) {
      const nx = x / 0.024;
      const ny = (y + 0.006) / 0.036;
      const noseBump = Math.exp(-(nx * nx + ny * ny * 0.7)) * 0.022;
      z += noseBump;
    }

    // Subtle brow ridge & cheek fullness
    if (z > 0.03 && y > 0.015 && y < 0.055) {
      z += 0.005 * Math.cos((x / 0.08) * Math.PI * 0.5);
    }

    pos.setXYZ(i, x, y, z);

    // Front cylindrical-planar UV projection centered cleanly on +Z
    const angle = Math.atan2(x, z); // 0 straight ahead
    const u = THREE.MathUtils.clamp(0.5 + (angle / Math.PI) * 0.92, 0.02, 0.98);
    const v = THREE.MathUtils.clamp(0.51 + (y / 0.165) * 0.36, 0.04, 0.96);
    uv.setXY(i, u, v);
  }

  geo.computeVertexNormals();
  return geo;
}

export function initBrolex3DScene(canvas: HTMLCanvasElement): BrolexSceneController {
  const isSoftwareGl = detectSoftwareGl();

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(BG_HEX, 1);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG_HEX);
  scene.fog = new THREE.Fog(BG_HEX, 6.0, 14.0);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 40);

  // Warm/Cool Balanced Studio Rig (<= 2 shadow casters)
  const hemiLight = new THREE.HemisphereLight(0xf6f3ee, 0xcac3b8, 1.05);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.05);
  keyLight.position.set(2.4, 3.8, 3.0);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    const d = 1.8;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xeef2f7, 0.85);
  rimLight.position.set(-2.2, 2.4, -2.5);
  scene.add(rimLight);

  // Studio Shadow Catcher Floor
  const floorGeo = new THREE.PlaneGeometry(18, 18);
  const floorMat = new THREE.ShadowMaterial({ opacity: 0.13 });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = 0;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Procedural textures
  const woolTex = createWoolTextures(maxAniso);
  const ribTex = createRibbingTexture(maxAniso);
  const backPatchTex = createBackPatchTexture(maxAniso);
  const shadowTex = createContactShadowTexture();

  // Materials
  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: woolTex.map,
    bumpMap: woolTex.bumpMap,
    bumpScale: 0.004,
    roughness: 0.88,
    metalness: 0.02
  });

  const backPatchMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: backPatchTex,
    bumpMap: woolTex.bumpMap,
    bumpScale: 0.005,
    roughness: 0.84,
    metalness: 0.02
  });

  const ribMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: ribTex,
    roughness: 0.78,
    metalness: 0.04
  });

  const teeMat = new THREE.MeshStandardMaterial({
    color: 0xfbfaf7,
    roughness: 0.85,
    metalness: 0.0
  });

  const trouserMat = new THREE.MeshStandardMaterial({
    color: 0xebe6da,
    bumpMap: woolTex.bumpMap,
    bumpScale: 0.002,
    roughness: 0.86,
    metalness: 0.02
  });

  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xe5e9ee,
    metalness: 0.94,
    roughness: 0.16
  });

  const darkHairMat = new THREE.MeshStandardMaterial({
    color: 0x151414,
    roughness: 0.84,
    metalness: 0.04
  });

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x181716,
    roughness: 0.34,
    metalness: 0.15
  });

  const orangeLensMat = new THREE.MeshPhysicalMaterial({
    color: 0xff5a1f,
    transparent: true,
    opacity: 0.56,
    roughness: 0.08,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    ior: 1.5
  });

  const accentOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    roughness: 0.55,
    metalness: 0.06
  });

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xb07550,
    roughness: 0.62,
    metalness: 0.02
  });

  const headFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.02
  });

  // Load UV Face portrait texture and match skin color seamlessly
  const faceImg = new Image();
  faceImg.decoding = 'async';
  faceImg.onload = () => {
    const { texture, skinHex } = buildSeamlessFaceAtlas(faceImg, maxAniso);
    headFaceMat.map = texture;
    headFaceMat.needsUpdate = true;
    skinMat.color.setHex(skinHex);
  };
  faceImg.src = FACE_UV_URL;

  // ========== ARTICULATED 3D CHARACTER HIERARCHY ==========
  const character = new THREE.Group();
  scene.add(character);

  // Soft contact shadows under feet
  const contactMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85
  });
  const shadowL = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.42), contactMat);
  shadowL.rotation.x = -Math.PI / 2;
  shadowL.position.set(-0.11, 0.005, 0);
  character.add(shadowL);

  const shadowR = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.42), contactMat);
  shadowR.rotation.x = -Math.PI / 2;
  shadowR.position.set(0.11, 0.005, 0);
  character.add(shadowR);

  // Pelvis pivot (root for walk bob & leg swings)
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.94, 0);
  character.add(pelvis);

  const hipMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.14, 0.16, 24), trouserMat);
  hipMesh.position.y = -0.02;
  hipMesh.castShadow = true;
  pelvis.add(hipMesh);

  // Spine -> Torso (Oversized Cream Varsity Jacket)
  const spine = new THREE.Group();
  spine.position.set(0, 0.05, 0);
  pelvis.add(spine);

  // Inner white tee cylinder
  const teeTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.142, 0.50, 24), teeMat);
  teeTorso.position.set(0, 0.25, 0.015);
  teeTorso.castShadow = true;
  spine.add(teeTorso);

  // Left & right open front jacket panels
  const jacketLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.178, 0.50, 24, 1, false, 0.22, Math.PI * 0.88), jacketMat);
  jacketLeft.position.set(-0.008, 0.25, 0.0);
  jacketLeft.scale.set(1.08, 1, 0.92);
  jacketLeft.castShadow = true;
  spine.add(jacketLeft);

  const jacketRight = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.178, 0.50, 24, 1, false, Math.PI * 0.90, Math.PI * 0.88), jacketMat);
  jacketRight.position.set(0.008, 0.25, 0.0);
  jacketRight.scale.set(1.08, 1, 0.92);
  jacketRight.castShadow = true;
  spine.add(jacketRight);

  // Crisp Back Panel with "26" Chenille Patch (smooth curved shield on upper back)
  const backGeo = new THREE.CylinderGeometry(0.188, 0.182, 0.34, 24, 1, true, Math.PI * 0.72, Math.PI * 0.56);
  const backPanel = new THREE.Mesh(backGeo, backPatchMat);
  backPanel.position.set(0, 0.30, -0.006);
  backPanel.scale.set(1.08, 1, 0.92);
  spine.add(backPanel);

  // Jacket Waist Ribbed Hem
  const waistHem = new THREE.Mesh(new THREE.CylinderGeometry(0.182, 0.174, 0.068, 28, 1, false, 0.18, Math.PI * 1.64), ribMat);
  waistHem.position.set(0, 0.015, 0);
  waistHem.scale.set(1.08, 1, 0.92);
  waistHem.castShadow = true;
  spine.add(waistHem);

  // Jacket Striped Collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.132, 0.055, 24, 1, false, 0.34, Math.PI * 1.32), ribMat);
  collar.position.set(0, 0.505, -0.005);
  spine.add(collar);

  // Silver Snap Buttons along right front placket
  for (let s = 0; s < 5; s++) {
    const snap = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 12), silverMat);
    snap.rotation.x = Math.PI / 2;
    snap.position.set(0.052, 0.09 + s * 0.095, 0.166);
    spine.add(snap);
  }

  // Chunky Silver Cuban Link Chain Necklace (24 interlocking tilted torus links)
  const chainGroup = new THREE.Group();
  chainGroup.position.set(0, 0.485, 0.018);
  chainGroup.rotation.x = 0.22;
  spine.add(chainGroup);
  const linkGeo = new THREE.TorusGeometry(0.015, 0.0052, 10, 18);
  const chainCount = 24;
  for (let i = 0; i < chainCount; i++) {
    const theta = (i / chainCount) * Math.PI * 2;
    const link = new THREE.Mesh(linkGeo, silverMat);
    link.position.set(Math.sin(theta) * 0.088, 0, Math.cos(theta) * 0.092);
    link.rotation.y = theta;
    link.rotation.z = (i % 2 === 0 ? 0.55 : -0.55);
    chainGroup.add(link);
  }

  // Neck + Sculpted 3D Head Group
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.12, 20), skinMat);
  neck.position.set(0, 0.54, 0.005);
  neck.castShadow = true;
  spine.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.675, 0.012);
  spine.add(headGroup);

  const headGeo = createSculptedHeadGeometry();
  const headMesh = new THREE.Mesh(headGeo, headFaceMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Left & Right Ears
  const earGeo = new THREE.SphereGeometry(0.024, 14, 12);
  earGeo.scale(0.55, 1.35, 0.75);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.128, -0.005, -0.01);
  headGroup.add(earL);
  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.position.set(0.128, -0.005, -0.01);
  headGroup.add(earR);

  // Sculpted 3D Tousled Black Hair (crown + nape + forehead curly bangs)
  const hairGroup = new THREE.Group();
  headGroup.add(hairGroup);

  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.142, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.58), darkHairMat);
  hairCrown.position.set(0, 0.025, -0.012);
  hairCrown.scale.set(1.02, 1.12, 1.09);
  hairCrown.rotation.x = -0.18;
  hairCrown.castShadow = true;
  hairGroup.add(hairCrown);

  // Back-of-head hair sweep (covers nape cleanly from behind)
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.138, 22, 16, Math.PI * 0.65, Math.PI * 0.70, Math.PI * 0.35, Math.PI * 0.42), darkHairMat);
  hairBack.position.set(0, 0.0, -0.016);
  hairBack.scale.set(1.01, 1.12, 1.07);
  hairGroup.add(hairBack);

  // Layered messy wavy bangs framing the forehead hairline
  const curlTufts = [
    [-0.085, 0.095, 0.092, 0.042, 0.35],
    [-0.045, 0.105, 0.112, 0.046, 0.18],
    [0.002, 0.102, 0.118, 0.048, -0.05],
    [0.048, 0.104, 0.112, 0.045, -0.22],
    [0.086, 0.092, 0.092, 0.040, -0.40],
    [-0.068, 0.132, 0.055, 0.050, 0.2],
    [0.0, 0.145, 0.045, 0.055, 0],
    [0.068, 0.132, 0.055, 0.050, -0.2],
    [-0.105, 0.065, 0.042, 0.036, 0.45],
    [0.105, 0.065, 0.042, 0.036, -0.45],
    [-0.032, 0.088, 0.125, 0.028, 0.32],
    [0.036, 0.084, 0.124, 0.026, -0.35]
  ];
  const tuftGeo = new THREE.SphereGeometry(1, 14, 12);
  curlTufts.forEach(([tx, ty, tz, r, rot]) => {
    const tuft = new THREE.Mesh(tuftGeo, darkHairMat);
    tuft.position.set(tx, ty, tz);
    tuft.scale.set(r * 1.15, r * 0.78, r * 0.95);
    tuft.rotation.z = rot;
    headGroup.add(tuft);
  });

  // Real 3D Matte-Black Round Sunglasses with Glossy Translucent Burnt-Orange Lenses
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(0, 0.024, 0.132);
  headGroup.add(glassesGroup);

  const rimGeo = new THREE.TorusGeometry(0.0285, 0.0036, 12, 28);
  const lensGeo = new THREE.CylinderGeometry(0.027, 0.027, 0.0025, 24);
  lensGeo.rotateX(Math.PI / 2);

  [-0.036, 0.036].forEach((gx) => {
    const rim = new THREE.Mesh(rimGeo, frameMat);
    rim.position.set(gx, 0, 0);
    glassesGroup.add(rim);

    const lens = new THREE.Mesh(lensGeo, orangeLensMat);
    lens.position.set(gx, 0, -0.001);
    lens.renderOrder = 2;
    glassesGroup.add(lens);
  });

  // Nose bridge + Side temples
  const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.020, 8), frameMat);
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, 0.005, 0.002);
  glassesGroup.add(bridge);

  const templeGeo = new THREE.BoxGeometry(0.0035, 0.0045, 0.135);
  [-0.064, 0.064].forEach((tx) => {
    const temple = new THREE.Mesh(templeGeo, frameMat);
    temple.position.set(tx, 0.003, -0.068);
    glassesGroup.add(temple);
  });

  // ========== ARMS ==========
  function buildArm(side: -1 | 1) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.215, 0.44, 0);
    spine.add(shoulder);

    const upperSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.22, 8, 18), jacketMat);
    upperSleeve.position.set(side * 0.015, -0.14, 0);
    upperSleeve.castShadow = true;
    shoulder.add(upperSleeve);

    const elbow = new THREE.Group();
    elbow.position.set(side * 0.02, -0.28, 0);
    shoulder.add(elbow);

    const lowerSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.19, 8, 18), jacketMat);
    lowerSleeve.position.set(0, -0.12, 0);
    lowerSleeve.castShadow = true;
    elbow.add(lowerSleeve);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.052, 0.055, 18), ribMat);
    cuff.position.set(0, -0.23, 0);
    elbow.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.040, 14, 12), skinMat);
    hand.scale.set(0.85, 1.28, 0.72);
    hand.position.set(0, -0.285, 0.008);
    elbow.add(hand);

    return { shoulder, elbow };
  }

  const armL = buildArm(-1);
  const armR = buildArm(1);

  // ========== LEGS & RETRO SNEAKERS ==========
  function buildLeg(side: -1 | 1) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.095, -0.05, 0);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.076, 0.30, 8, 20), trouserMat);
    thigh.position.set(0, -0.20, 0);
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.30, 8, 20), trouserMat);
    shin.position.set(0, -0.19, 0);
    shin.castShadow = true;
    knee.add(shin);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.40, 0);
    knee.add(ankle);

    // Chunky Retro White & Burnt-Orange Sneaker
    const shoeGroup = new THREE.Group();
    ankle.add(shoeGroup);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.036, 0.255), teeMat);
    sole.position.set(0, -0.050, 0.042);
    sole.castShadow = true;
    shoeGroup.add(sole);

    const orangeOutsole = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.014, 0.258), accentOrangeMat);
    orangeOutsole.position.set(0, -0.066, 0.042);
    shoeGroup.add(orangeOutsole);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.12, 8, 16), teeMat);
    upper.rotation.x = Math.PI / 2;
    upper.scale.set(1.04, 1.0, 0.85);
    upper.position.set(0, -0.018, 0.042);
    upper.castShadow = true;
    shoeGroup.add(upper);

    const heelCup = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.056, 0.065, 16, 1, false, Math.PI * 0.55, Math.PI * 0.90), accentOrangeMat);
    heelCup.position.set(0, -0.01, -0.025);
    shoeGroup.add(heelCup);

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), accentOrangeMat);
    toeCap.rotation.x = Math.PI / 2;
    toeCap.scale.set(1.02, 0.9, 0.65);
    toeCap.position.set(0, -0.025, 0.122);
    shoeGroup.add(toeCap);

    return { hip, knee, ankle };
  }

  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // ========== STATE & ANIMATION LOOP ==========
  let targetScrollProgress = 0;
  let smoothProgress = 0;
  let showreelActive = false;
  let showreelStart = 0;
  let showreelTargetCanvas: HTMLCanvasElement | null = null;

  let rafId = 0;
  let afterDrawTimer = 0;
  let disposed = false;
  const clock = new THREE.Clock();

  function resize() {
    if (disposed) return;
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  resize();

  function updateWalkKinematics(walkPhase: number) {
    // Smooth biomechanical treadmill walk cycle
    const s = Math.sin(walkPhase);
    const c = Math.cos(walkPhase);
    const bob = Math.abs(s);

    // Pelvis height (feet sit flush around y = 0) + subtle sway
    pelvis.position.y = 0.94 + bob * 0.026;
    pelvis.position.x = c * 0.012;
    pelvis.rotation.z = s * 0.03;
    pelvis.rotation.y = s * 0.08;

    // Legs (natural knee bend during swing phase)
    const swingL = s * 0.42;
    const swingR = -s * 0.42;
    legL.hip.rotation.x = swingL;
    legR.hip.rotation.x = swingR;

    legL.knee.rotation.x = Math.max(0.06, -c * 0.48 + 0.16);
    legR.knee.rotation.x = Math.max(0.06, c * 0.48 + 0.16);

    legL.ankle.rotation.x = -swingL * 0.38 - Math.max(0, c * 0.18);
    legR.ankle.rotation.x = -swingR * 0.38 - Math.max(0, -c * 0.18);

    // Ground shadows track foot stride
    shadowL.position.z = -swingL * 0.34;
    shadowR.position.z = -swingR * 0.34;

    // Spine counter-twist + relaxed forward runway lean
    spine.rotation.y = -s * 0.10;
    spine.rotation.x = 0.04 + bob * 0.015;
    spine.rotation.z = -s * 0.02;

    // Head stabilization (stays balanced facing forward)
    headGroup.rotation.y = s * 0.05;
    headGroup.rotation.x = -0.03 - bob * 0.012;

    // Arms swing opposite to legs
    armL.shoulder.rotation.x = -swingL * 0.62 + 0.06;
    armR.shoulder.rotation.x = -swingR * 0.62 + 0.06;
    armL.shoulder.rotation.z = 0.08;
    armR.shoulder.rotation.z = -0.08;

    armL.elbow.rotation.x = -0.22 - Math.max(0, -s) * 0.22;
    armR.elbow.rotation.x = -0.22 - Math.max(0, s) * 0.22;
  }

  function updateOrbitCamera(P: number) {
    // 360-degree continuous camera orbit matching the original Novu fox choreography:
    // 0.00 (Hero chest close-up) -> 0.25 (Left profile) -> 0.45 (Back view "26") -> 0.65 (Right profile on left for Panel 01) -> 1.00 (Front full-body walk on right for Panel 02)
    const pullRaw = THREE.MathUtils.clamp((P - 0.02) / 0.30, 0, 1);
    const pull = pullRaw * pullRaw * (3 - 2 * pullRaw);

    const dist = THREE.MathUtils.lerp(1.42, 3.35, pull);
    const targetY = THREE.MathUtils.lerp(1.46, 0.98, pull);
    const camY = THREE.MathUtils.lerp(1.52, 1.24, pull);

    // Continuous 360° azimuth sweep (-2*PI back to 0° front)
    const azimuth = -P * (Math.PI * 1.94);

    // Horizontal screen composition offset for Story Panel 01 (left half) and Panel 02 (right half)
    let lateralShift = 0;
    if (P >= 0.42 && P <= 0.72) {
      const t1 = Math.sin(THREE.MathUtils.clamp((P - 0.42) / 0.30, 0, 1) * Math.PI);
      lateralShift = t1 * 0.56; // shifts character cleanly left while Panel 01 reads on right
    } else if (P > 0.72) {
      const t2 = THREE.MathUtils.clamp((P - 0.72) / 0.16, 0, 1);
      const s2 = t2 * t2 * (3 - 2 * t2);
      lateralShift = -s2 * 0.54; // shifts character cleanly right while Panel 02 reads on left
    }

    // Transform lateral shift relative to camera azimuth so it always offsets cleanly horizontally on screen
    const rightX = Math.cos(azimuth);
    const rightZ = -Math.sin(azimuth);

    _lookTarget.set(
      rightX * lateralShift,
      targetY,
      rightZ * lateralShift
    );

    _camPos.set(
      _lookTarget.x + Math.sin(azimuth) * dist,
      camY,
      _lookTarget.z + Math.cos(azimuth) * dist
    );

    camera.position.copy(_camPos);
    camera.lookAt(_lookTarget);
  }

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          afterDrawTimer = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          afterDrawTimer = window.setTimeout(cb, 80);
        }
      };
      afterDrawTimer = window.setTimeout(poll, 5);
    } else {
      afterDrawTimer = window.setTimeout(cb, 80);
    }
  }

  function tick() {
    if (disposed) return;
    const dt = Math.min(0.05, clock.getDelta());
    const elapsed = clock.elapsedTime;

    smoothProgress = THREE.MathUtils.damp(smoothProgress, targetScrollProgress, 8.5, dt);

    // Continuous walking cadence (~3.4 rad/s = crisp natural runway stride)
    updateWalkKinematics(elapsed * 3.4);

    if (showreelActive && showreelTargetCanvas) {
      const srElapsed = (performance.now() - showreelStart) / 1000;
      const srLoop = (srElapsed % 9) / 9;
      const srPull = 0.22 + 0.78 * (0.5 - 0.5 * Math.cos(srLoop * Math.PI * 2));
      const az = -srLoop * Math.PI * 2;
      const dist = THREE.MathUtils.lerp(1.55, 3.15, srPull);
      const tgtY = THREE.MathUtils.lerp(1.42, 0.98, srPull);

      _lookTarget.set(0, tgtY, 0);
      _camPos.set(Math.sin(az) * dist, THREE.MathUtils.lerp(1.50, 1.24, srPull), Math.cos(az) * dist);
      camera.position.copy(_camPos);
      camera.lookAt(_lookTarget);
      renderer.render(scene, camera);

      const sctx = showreelTargetCanvas.getContext('2d');
      if (sctx && showreelTargetCanvas.width > 0 && showreelTargetCanvas.height > 0) {
        sctx.drawImage(renderer.domElement, 0, 0, showreelTargetCanvas.width, showreelTargetCanvas.height);
      }
    } else {
      updateOrbitCamera(smoothProgress);
      renderer.render(scene, camera);
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      rafId = requestAnimationFrame(tick);
    }
  }

  // Pre-warm shaders on GPU
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }
  updateWalkKinematics(0);
  updateOrbitCamera(0);
  renderer.render(scene, camera);

  if (isSoftwareGl) {
    afterDraw(tick);
  } else {
    rafId = requestAnimationFrame(tick);
  }

  return {
    setScrollProgress(p: number) {
      targetScrollProgress = THREE.MathUtils.clamp(p, 0, 1);
    },
    setShowreelMode(active: boolean, targetCanvas?: HTMLCanvasElement | null) {
      showreelActive = active;
      showreelTargetCanvas = targetCanvas || null;
      if (active) showreelStart = performance.now();
    },
    resize,
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(afterDrawTimer);
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
          else m.material?.dispose();
        }
      });
      woolTex.map.dispose();
      woolTex.bumpMap.dispose();
      ribTex.dispose();
      backPatchTex.dispose();
      shadowTex.dispose();
      headFaceMat.map?.dispose();
      renderer.dispose();
    }
  };
}

declare global {
  interface Window {
    initBrolex3DScene?: typeof initBrolex3DScene;
  }
}

window.initBrolex3DScene = initBrolex3DScene;
window.dispatchEvent(new CustomEvent('brolex3d-ready'));
