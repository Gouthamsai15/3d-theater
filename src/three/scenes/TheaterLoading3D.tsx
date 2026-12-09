import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { detectWebGLSupport } from '../../utils/formatters';

interface TheaterLoading3DProps {
  theaterName: string;
  category: string;
  seatLabel: string;
  accentColor: string;
  sceneReady: boolean;
  onComplete: () => void;
}

interface StageCopy {
  label: string;
}

const MIN_SHOWCASE_MS = 2500;
const FADE_OUT_MS = 440;

const STAGE_MESSAGES: StageCopy[] = [
  { label: 'Calibrating 70mm optical core' },
  { label: 'Aligning auditorium acoustics & lighting' },
  { label: 'Opening theater doors' },
];

// Module-scoped scratch math objects to prevent per-frame GC allocations
const _scratchColorA = new THREE.Color();
const _scratchColorB = new THREE.Color();
const _scratchVecA = new THREE.Vector3();
const _scratchVecB = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchMat4 = new THREE.Matrix4();

function createBrushedMetalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#888888';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const lum = 105 + Math.floor(Math.sin(y * 0.7) * 18 + (Math.random() - 0.5) * 34);
      ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
      ctx.fillRect(0, y, 256, 1);
    }
    for (let i = 0; i < 420; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const w = 24 + Math.random() * 90;
      const alpha = 0.05 + Math.random() * 0.12;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      ctx.fillRect(x, y, w, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function createFilmStripTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Glossy celluloid dark base
    ctx.fillStyle = '#0e0c0a';
    ctx.fillRect(0, 0, 512, 128);

    // Subtle metallic edge rails
    ctx.fillStyle = '#1b1712';
    ctx.fillRect(0, 0, 512, 20);
    ctx.fillRect(0, 108, 512, 20);

    // Illuminated 70mm frame cells
    const frameCount = 4;
    const frameW = 512 / frameCount;
    for (let f = 0; f < frameCount; f++) {
      const fx = f * frameW + 8;
      const fw = frameW - 16;
      const grad = ctx.createLinearGradient(fx, 24, fx + fw, 104);
      grad.addColorStop(0, '#2c1e0e');
      grad.addColorStop(0.45, accentHex);
      grad.addColorStop(1, '#3b2b14');
      ctx.fillStyle = grad;
      ctx.fillRect(fx, 25, fw, 78);

      // Subtle widescreen letterbox inside each film frame
      ctx.fillStyle = 'rgba(8, 8, 12, 0.45)';
      ctx.fillRect(fx + 4, 30, fw - 8, 68);

      // Horizon cinema highlight inside frame
      ctx.fillStyle = 'rgba(255, 242, 205, 0.55)';
      ctx.fillRect(fx + 10, 58, fw - 20, 12);
    }

    // Perforated sprocket holes along top and bottom margins
    ctx.fillStyle = '#e7cf8b';
    const holeStep = 16;
    for (let x = 4; x < 512; x += holeStep) {
      ctx.fillRect(x, 5, 9, 10);
      ctx.fillRect(x, 113, 9, 10);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3.5, 1);
  tex.needsUpdate = true;
  return tex;
}

function createTurntableDialTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = 512;
    const cy = 512;
    ctx.clearRect(0, 0, 1024, 1024);

    // Subtle concentric calibration tracks
    const radii = [210, 275, 345, 420, 475];
    radii.forEach((r, idx) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = idx % 2 === 0 ? 'rgba(212, 175, 55, 0.24)' : 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = idx === 2 ? 2.2 : 1.2;
      ctx.stroke();
    });

    // Precision degree tick marks around outer circle
    for (let deg = 0; deg < 360; deg += 3) {
      const rad = (deg * Math.PI) / 180;
      const isMajor = deg % 30 === 0;
      const isMid = deg % 15 === 0;
      const innerR = isMajor ? 404 : isMid ? 412 : 416;
      const outerR = 423;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * innerR, cy + Math.sin(rad) * innerR);
      ctx.lineTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
      ctx.strokeStyle = isMajor ? accentHex : 'rgba(229, 193, 88, 0.28)';
      ctx.lineWidth = isMajor ? 2.5 : 1;
      ctx.stroke();
    }

    // Crosshair optical axes
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 485, cy);
    ctx.lineTo(cx + 485, cy);
    ctx.moveTo(cx, cy - 485);
    ctx.lineTo(cx, cy + 485);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.36)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createDustSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 250, 232, 1)');
    grad.addColorStop(0.32, 'rgba(242, 210, 130, 0.65)');
    grad.addColorStop(1, 'rgba(242, 210, 130, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a flat 3D ribbon strip along a smooth CatmullRomCurve3 so film sprocket textures
 * travel cleanly over guide rollers without twisting.
 */
function buildFilmRibbonGeometry(
  points: THREE.Vector3[],
  width: number,
  segments = 96,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.35);
  const sideAxis = new THREE.Vector3(0, 0, 1);
  const halfW = width * 0.5;

  const positions = new Float32Array((segments + 1) * 2 * 3);
  const normals = new Float32Array((segments + 1) * 2 * 3);
  const uvs = new Float32Array((segments + 1) * 2 * 2);
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, pt);
    curve.getTangentAt(t, tangent).normalize();
    normal.crossVectors(tangent, sideAxis).normalize();

    const vIdx = i * 2;
    positions[vIdx * 3] = pt.x;
    positions[vIdx * 3 + 1] = pt.y;
    positions[vIdx * 3 + 2] = pt.z - halfW;

    positions[(vIdx + 1) * 3] = pt.x;
    positions[(vIdx + 1) * 3 + 1] = pt.y;
    positions[(vIdx + 1) * 3 + 2] = pt.z + halfW;

    normals[vIdx * 3] = normal.x;
    normals[vIdx * 3 + 1] = normal.y;
    normals[vIdx * 3 + 2] = normal.z;

    normals[(vIdx + 1) * 3] = normal.x;
    normals[(vIdx + 1) * 3 + 1] = normal.y;
    normals[(vIdx + 1) * 3 + 2] = normal.z;

    uvs[vIdx * 2] = t;
    uvs[vIdx * 2 + 1] = 0;

    uvs[(vIdx + 1) * 2] = t;
    uvs[(vIdx + 1) * 2 + 1] = 1;

    if (i < segments) {
      const a = vIdx;
      const b = vIdx + 1;
      const c = vIdx + 2;
      const d = vIdx + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Builds a precision 70mm film reel sub-assembly (flanges, spokes, coiled celluloid spool, locknut). */
function buildFilmReelAssembly(
  outerRadius: number,
  flangeMat: THREE.Material,
  spoolMat: THREE.Material,
  hubMat: THREE.Material,
  registerGeo: (g: THREE.BufferGeometry) => THREE.BufferGeometry,
): THREE.Group {
  const reel = new THREE.Group();
  const spoolRadius = outerRadius * 0.72;
  const reelWidth = 0.22;

  // Inner coiled film pack
  const spool = new THREE.Mesh(
    registerGeo(new THREE.CylinderGeometry(spoolRadius, spoolRadius, reelWidth * 0.78, 36)),
    spoolMat,
  );
  spool.rotation.x = Math.PI * 0.5;
  spool.castShadow = true;
  reel.add(spool);

  // Front and rear machined outer rim rings
  [-reelWidth * 0.45, reelWidth * 0.45].forEach((zPos) => {
    const rim = new THREE.Mesh(
      registerGeo(new THREE.TorusGeometry(outerRadius, 0.032, 12, 48)),
      flangeMat,
    );
    rim.position.z = zPos;
    rim.castShadow = true;
    reel.add(rim);

    // 6 machined radial spokes per flange
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(outerRadius * 1.88, 0.048, 0.022)),
        flangeMat,
      );
      spoke.rotation.z = (i * Math.PI) / 3;
      spoke.position.z = zPos;
      reel.add(spoke);
    }
  });

  // Central knurled lock hub
  const hub = new THREE.Mesh(
    registerGeo(new THREE.CylinderGeometry(outerRadius * 0.21, outerRadius * 0.24, reelWidth * 1.24, 24)),
    hubMat,
  );
  hub.rotation.x = Math.PI * 0.5;
  reel.add(hub);

  const cap = new THREE.Mesh(
    registerGeo(new THREE.CylinderGeometry(outerRadius * 0.11, outerRadius * 0.14, reelWidth * 1.42, 16)),
    flangeMat,
  );
  cap.rotation.x = Math.PI * 0.5;
  reel.add(cap);

  return reel;
}

export const TheaterLoading3D: React.FC<TheaterLoading3DProps> = ({
  theaterName,
  category,
  seatLabel,
  accentColor,
  sceneReady,
  onComplete,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneReadyRef = useRef(sceneReady);
  sceneReadyRef.current = sceneReady;

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const skipRequestedRef = useRef(false);
  const completionTriggeredRef = useRef(false);

  const [progressPct, setProgressPct] = useState(0);
  const [stageIndex, setStageIndex] = useState(0);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const handleSkip = () => {
    skipRequestedRef.current = true;
    if (!completionTriggeredRef.current && sceneReadyRef.current) {
      completionTriggeredRef.current = true;
      setProgressPct(100);
      setStageIndex(2);
      setIsFadingOut(true);
      window.setTimeout(() => onCompleteRef.current(), 280);
    }
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const webglCheck = detectWebGLSupport();
    const isSoftwareGl = webglCheck.isSoftwareGl;

    if (!webglCheck.supported) {
      setContextLost(true);
      const timer = window.setInterval(() => {
        if (sceneReadyRef.current) {
          window.clearInterval(timer);
          setProgressPct(100);
          setStageIndex(2);
          setIsFadingOut(true);
          window.setTimeout(() => onCompleteRef.current(), 350);
        }
      }, 150);
      return () => window.clearInterval(timer);
    }

    // Track disposable GPU resources strictly
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const registerGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
      geometries.push(geo);
      return geo;
    };
    const registerMat = <T extends THREE.Material>(mat: T): T => {
      materials.push(mat);
      return mat;
    };
    const registerTex = <T extends THREE.Texture>(tex: T): T => {
      textures.push(tex);
      return tex;
    };

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: isSoftwareGl ? 'default' : 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050609');
    scene.fog = new THREE.FogExp2('#050609', 0.056);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80);
    camera.position.set(4.5, 2.05, 5.1);

    // Environment reflection map via RoomEnvironment (disposed cleanly on unmount)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.85;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const safeAccent = /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : '#D4AF37';

    // Procedural PBR textures
    const brushedTex = registerTex(createBrushedMetalTexture());
    brushedTex.anisotropy = maxAniso;

    const filmStripTex = registerTex(createFilmStripTexture(safeAccent));
    filmStripTex.anisotropy = maxAniso;

    const dialTex = registerTex(createTurntableDialTexture(safeAccent));
    dialTex.anisotropy = maxAniso;

    const shadowTex = registerTex(createContactShadowTexture());
    const dustSpriteTex = registerTex(createDustSpriteTexture());

    // PBR Materials
    const chassisObsidianMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#171a21',
        metalness: 0.78,
        roughness: 0.34,
        roughnessMap: brushedTex,
        bumpMap: brushedTex,
        bumpScale: 0.008,
        clearcoat: 0.45,
        clearcoatRoughness: 0.25,
      }),
    );

    const brushedGoldMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#d9b44a',
        metalness: 0.94,
        roughness: 0.18,
        roughnessMap: brushedTex,
        anisotropy: isSoftwareGl ? 0 : 0.82,
        clearcoat: 0.25,
      }),
    );

    const darkTitaniumMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#2e333e',
        metalness: 0.88,
        roughness: 0.28,
        roughnessMap: brushedTex,
      }),
    );

    const chromeSteelMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#cfd5df',
        metalness: 0.96,
        roughness: 0.14,
      }),
    );

    const spoolCelluloidMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#120d08',
        metalness: 0.22,
        roughness: 0.22,
      }),
    );

    const accentGlowMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: safeAccent,
        emissive: safeAccent,
        emissiveIntensity: 1.55,
        roughness: 0.2,
        metalness: 0.3,
      }),
    );

    const lampCoreMat = registerMat(
      new THREE.MeshBasicMaterial({
        color: '#fff6de',
      }),
    );

    const sapphireLensMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#d6ecff',
        metalness: 0.02,
        roughness: 0.03,
        ior: 1.76,
        iridescence: 0.92,
        iridescenceIOR: 1.38,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        transparent: true,
        opacity: isSoftwareGl ? 0.34 : 0.95,
        transmission: isSoftwareGl ? 0 : 0.88,
        thickness: 0.42,
      }),
    );

    const filmStripMat = registerMat(
      new THREE.MeshStandardMaterial({
        map: filmStripTex,
        emissiveMap: filmStripTex,
        emissive: new THREE.Color('#ffdca8'),
        emissiveIntensity: 0.32,
        roughness: 0.28,
        metalness: 0.15,
        side: THREE.DoubleSide,
      }),
    );

    const stageFloorMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#0a0b10',
        metalness: 0.35,
        roughness: 0.46,
        clearcoat: 0.5,
        clearcoatRoughness: 0.35,
      }),
    );

    // Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight('#b9cef2', '#17120c', 0.48);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff0d6', 2.45);
    keyLight.position.set(4.8, 6.2, 4.4);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      keyLight.shadow.camera.left = -4.5;
      keyLight.shadow.camera.right = 4.5;
      keyLight.shadow.camera.top = 4.5;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(safeAccent, 1.9);
    rimLight.position.set(-5.2, 3.2, -4.6);
    scene.add(rimLight);

    const underFillLight = new THREE.DirectionalLight('#496b9e', 0.65);
    underFillLight.position.set(0, -3.5, 3.5);
    scene.add(underFillLight);

    // Stage / Turntable Ground & Calibration Dial
    const stageGroup = new THREE.Group();
    stageGroup.position.y = -1.68;
    scene.add(stageGroup);

    const floorMesh = new THREE.Mesh(
      registerGeo(new THREE.CircleGeometry(14, 64)),
      stageFloorMat,
    );
    floorMesh.rotation.x = -Math.PI * 0.5;
    floorMesh.receiveShadow = !isSoftwareGl;
    stageGroup.add(floorMesh);

    const dialMesh = new THREE.Mesh(
      registerGeo(new THREE.PlaneGeometry(7.2, 7.2)),
      registerMat(
        new THREE.MeshBasicMaterial({
          map: dialTex,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        }),
      ),
    );
    dialMesh.rotation.x = -Math.PI * 0.5;
    dialMesh.position.y = 0.006;
    stageGroup.add(dialMesh);

    const contactShadow = new THREE.Mesh(
      registerGeo(new THREE.PlaneGeometry(4.4, 4.4)),
      registerMat(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        }),
      ),
    );
    contactShadow.rotation.x = -Math.PI * 0.5;
    contactShadow.position.y = 0.01;
    stageGroup.add(contactShadow);

    // Stepped Precision Pedestal & Gimbal Yoke Arms
    const pedestalGroup = new THREE.Group();
    stageGroup.add(pedestalGroup);

    const baseTier1 = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(1.52, 1.66, 0.14, 8)),
      chassisObsidianMat,
    );
    baseTier1.position.y = 0.07;
    baseTier1.receiveShadow = !isSoftwareGl;
    pedestalGroup.add(baseTier1);

    const baseGoldCollar = new THREE.Mesh(
      registerGeo(new THREE.TorusGeometry(1.42, 0.024, 12, 48)),
      brushedGoldMat,
    );
    baseGoldCollar.rotation.x = Math.PI * 0.5;
    baseGoldCollar.position.y = 0.145;
    pedestalGroup.add(baseGoldCollar);

    const baseTier2 = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(1.06, 1.32, 0.2, 32)),
      darkTitaniumMat,
    );
    baseTier2.position.y = 0.24;
    pedestalGroup.add(baseTier2);

    const riserColumn = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.46, 0.58, 0.42, 24)),
      chassisObsidianMat,
    );
    riserColumn.position.y = 0.52;
    pedestalGroup.add(riserColumn);

    // Dual Yoke Cradle Arms supporting the projector body
    const yokeArmShape = new THREE.Shape();
    yokeArmShape.moveTo(-0.22, 0);
    yokeArmShape.lineTo(0.24, 0);
    yokeArmShape.lineTo(0.18, 1.05);
    yokeArmShape.lineTo(-0.15, 1.05);
    yokeArmShape.closePath();

    const yokeArmGeo = registerGeo(
      new THREE.ExtrudeGeometry(yokeArmShape, {
        depth: 0.1,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 2,
      }),
    );
    yokeArmGeo.center();

    [-0.78, 0.78].forEach((zSide) => {
      const arm = new THREE.Mesh(yokeArmGeo, darkTitaniumMat);
      arm.position.set(-0.08, 1.15, zSide);
      arm.castShadow = !isSoftwareGl;
      pedestalGroup.add(arm);

      const pivotPin = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 20)),
        brushedGoldMat,
      );
      pivotPin.rotation.x = Math.PI * 0.5;
      pivotPin.position.set(-0.08, 1.56, zSide + (zSide > 0 ? 0.04 : -0.04));
      pedestalGroup.add(pivotPin);
    });

    // Main Suspended 70mm Laser-Film Projector Core (centered near origin y=0)
    const projectorGroup = new THREE.Group();
    projectorGroup.position.set(0, 0.05, 0);
    scene.add(projectorGroup);

    // Angular chamfered chassis body (ExtrudeGeometry)
    const chassisShape = new THREE.Shape();
    chassisShape.moveTo(-1.26, -0.44);
    chassisShape.lineTo(0.72, -0.44);
    chassisShape.lineTo(0.92, -0.22);
    chassisShape.lineTo(0.92, 0.38);
    chassisShape.lineTo(0.62, 0.56);
    chassisShape.lineTo(-1.05, 0.56);
    chassisShape.lineTo(-1.34, 0.24);
    chassisShape.closePath();

    const chassisGeo = registerGeo(
      new THREE.ExtrudeGeometry(chassisShape, {
        depth: 1.12,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.05,
        bevelSegments: 3,
      }),
    );
    chassisGeo.center();

    const chassisMesh = new THREE.Mesh(chassisGeo, chassisObsidianMat);
    chassisMesh.position.set(-0.18, 0, 0);
    chassisMesh.castShadow = !isSoftwareGl;
    chassisMesh.receiveShadow = !isSoftwareGl;
    projectorGroup.add(chassisMesh);

    // Side brushed gold armor rails + recessed accent light channels
    [-0.64, 0.64].forEach((zSide) => {
      const goldRail = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(1.78, 0.11, 0.06)),
        brushedGoldMat,
      );
      goldRail.position.set(-0.22, -0.18, zSide);
      projectorGroup.add(goldRail);

      const glowStrip = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(1.38, 0.028, 0.03)),
        accentGlowMat,
      );
      glowStrip.position.set(-0.2, 0.04, zSide);
      projectorGroup.add(glowStrip);
    });

    // Top Heat-Sink Cooling Fin Array (InstancedMesh)
    const finCount = 16;
    const finGeo = registerGeo(new THREE.BoxGeometry(0.036, 0.15, 0.78));
    const finsMesh = new THREE.InstancedMesh(finGeo, darkTitaniumMat, finCount);
    for (let i = 0; i < finCount; i++) {
      _scratchMat4.makeTranslation(-1.05 + i * 0.095, 0.62, 0);
      finsMesh.setMatrixAt(i, _scratchMat4);
    }
    finsMesh.instanceMatrix.needsUpdate = true;
    projectorGroup.add(finsMesh);

    // Internal glowing lamp core visible between fins & optical gate
    const ventGlowMesh = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(1.42, 0.04, 0.56)),
      accentGlowMat,
    );
    ventGlowMesh.position.set(-0.34, 0.56, 0);
    projectorGroup.add(ventGlowMesh);

    // Telescopic Anamorphic Prime Lens Assembly (LatheGeometry)
    const lensGroup = new THREE.Group();
    lensGroup.position.set(0.82, 0.03, 0);
    projectorGroup.add(lensGroup);

    const barrelPoints = [
      new THREE.Vector2(0.46, 0.0),
      new THREE.Vector2(0.56, 0.0),
      new THREE.Vector2(0.58, 0.24),
      new THREE.Vector2(0.5, 0.28),
      new THREE.Vector2(0.5, 0.52),
      new THREE.Vector2(0.54, 0.54),
      new THREE.Vector2(0.54, 0.74),
      new THREE.Vector2(0.47, 0.78),
      new THREE.Vector2(0.44, 1.05),
      new THREE.Vector2(0.49, 1.12),
      new THREE.Vector2(0.42, 1.16),
      new THREE.Vector2(0.37, 1.14),
      new THREE.Vector2(0.37, 0.1),
    ];
    const barrelGeo = registerGeo(new THREE.LatheGeometry(barrelPoints, 48));
    barrelGeo.rotateZ(-Math.PI * 0.5);

    const barrelMesh = new THREE.Mesh(barrelGeo, darkTitaniumMat);
    barrelMesh.castShadow = !isSoftwareGl;
    lensGroup.add(barrelMesh);

    // Brushed gold focus & aperture rings around lens barrel
    [0.16, 0.62, 1.08].forEach((xOffset, idx) => {
      const collar = new THREE.Mesh(
        registerGeo(new THREE.TorusGeometry(idx === 2 ? 0.49 : 0.56 - idx * 0.02, 0.025, 12, 48)),
        brushedGoldMat,
      );
      collar.rotation.y = Math.PI * 0.5;
      collar.position.x = xOffset;
      lensGroup.add(collar);
    });

    // Illuminated xenon arc core deep inside the lens chamber
    const arcEmitter = new THREE.Mesh(
      registerGeo(new THREE.CircleGeometry(0.3, 32)),
      lampCoreMat,
    );
    arcEmitter.rotation.y = Math.PI * 0.5;
    arcEmitter.position.x = 0.24;
    lensGroup.add(arcEmitter);

    const chamberPointLight = new THREE.PointLight(safeAccent, 2.8, 9, 1.7);
    chamberPointLight.position.set(1.25, 0.03, 0);
    projectorGroup.add(chamberPointLight);

    // 8-Blade Mechanical Aperture Iris inside the lens throat
    const irisCenterGroup = new THREE.Group();
    irisCenterGroup.position.x = 0.88;
    lensGroup.add(irisCenterGroup);

    const irisBladeShape = new THREE.Shape();
    irisBladeShape.moveTo(0, -0.04);
    irisBladeShape.lineTo(0.34, -0.02);
    irisBladeShape.lineTo(0.28, 0.22);
    irisBladeShape.lineTo(-0.02, 0.16);
    irisBladeShape.closePath();

    const irisBladeGeo = registerGeo(
      new THREE.ExtrudeGeometry(irisBladeShape, {
        depth: 0.012,
        bevelEnabled: false,
      }),
    );

    const irisBlades: THREE.Mesh[] = [];
    const irisBladeCount = 8;
    const irisRingRadius = 0.34;
    for (let i = 0; i < irisBladeCount; i++) {
      const angle = (i / irisBladeCount) * Math.PI * 2;
      const ringAnchor = new THREE.Group();
      ringAnchor.position.set(0, Math.sin(angle) * irisRingRadius, Math.cos(angle) * irisRingRadius);
      ringAnchor.rotation.x = angle;

      const hingeGroup = new THREE.Group();
      hingeGroup.rotation.y = Math.PI * 0.5;

      const bladeMesh = new THREE.Mesh(irisBladeGeo, darkTitaniumMat);
      bladeMesh.position.z = (i % 2) * 0.008;
      hingeGroup.add(bladeMesh);

      ringAnchor.add(hingeGroup);
      irisCenterGroup.add(ringAnchor);
      irisBlades.push(bladeMesh);
    }

    // Sapphire Front Objective Curved Lens Element
    const sapphireCap = new THREE.Mesh(
      registerGeo(new THREE.SphereGeometry(0.41, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.36)),
      sapphireLensMat,
    );
    sapphireCap.rotation.z = -Math.PI * 0.5;
    sapphireCap.position.x = 0.94;
    lensGroup.add(sapphireCap);

    // Dual Counter-Rotating 70mm Film Reels & Animated Perforated Film Loop
    const topReel = buildFilmReelAssembly(
      0.72,
      brushedGoldMat,
      spoolCelluloidMat,
      darkTitaniumMat,
      registerGeo,
    );
    topReel.position.set(-0.55, 1.32, 0);
    projectorGroup.add(topReel);

    const rearReel = buildFilmReelAssembly(
      0.58,
      brushedGoldMat,
      spoolCelluloidMat,
      darkTitaniumMat,
      registerGeo,
    );
    rearReel.position.set(-1.68, 0.72, 0);
    projectorGroup.add(rearReel);

    // Reel mounting struts & guide rollers
    const strutA = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.14, 0.95, 0.14)),
      darkTitaniumMat,
    );
    strutA.position.set(-0.55, 0.85, -0.18);
    projectorGroup.add(strutA);

    const strutB = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.82, 0.13, 0.13)),
      darkTitaniumMat,
    );
    strutB.position.set(-1.32, 0.52, -0.18);
    strutB.rotation.z = -0.35;
    projectorGroup.add(strutB);

    // Chrome guide rollers along film path
    const rollerCoords: [number, number][] = [
      [-0.08, 0.86],
      [0.34, 0.62],
      [0.34, -0.26],
      [-1.08, 0.18],
    ];
    const rollerMeshes: THREE.Mesh[] = [];
    const rollerGeo = registerGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.24, 20));
    rollerCoords.forEach(([rx, ry]) => {
      const roller = new THREE.Mesh(rollerGeo, chromeSteelMat);
      roller.rotation.x = Math.PI * 0.5;
      roller.position.set(rx, ry, 0.0);
      projectorGroup.add(roller);
      rollerMeshes.push(roller);
    });

    // Animated 3D Sweeping 70mm Celluloid Film Strip Ribbon around reels & gate
    const filmPathPoints = [
      new THREE.Vector3(-0.98, 1.32, 0),
      new THREE.Vector3(-0.35, 1.18, 0),
      new THREE.Vector3(-0.08, 0.93, 0),
      new THREE.Vector3(0.38, 0.65, 0),
      new THREE.Vector3(0.41, 0.08, 0),
      new THREE.Vector3(0.38, -0.32, 0),
      new THREE.Vector3(-0.22, -0.28, 0),
      new THREE.Vector3(-1.08, 0.12, 0),
      new THREE.Vector3(-1.68, 0.45, 0),
    ];
    const filmRibbonMesh = new THREE.Mesh(
      registerGeo(buildFilmRibbonGeometry(filmPathPoints, 0.16, 110)),
      filmStripMat,
    );
    filmRibbonMesh.position.z = 0.01;
    projectorGroup.add(filmRibbonMesh);

    // Illuminated Optical Gate Frame where film passes behind the lens
    const gateFrame = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.18, 0.42, 0.28)),
      accentGlowMat,
    );
    gateFrame.position.set(0.42, 0.03, 0);
    projectorGroup.add(gateFrame);

    // 3 Concentric Gyroscopic Calibration Rings + Instanced Calibration Studs
    const gyroRoot = new THREE.Group();
    gyroRoot.position.set(0.15, 0.05, 0);
    scene.add(gyroRoot);

    const ringSpecs = [
      { radius: 2.15, tube: 0.028, mat: brushedGoldMat, studs: 32 },
      { radius: 2.58, tube: 0.022, mat: darkTitaniumMat, studs: 40 },
      { radius: 3.02, tube: 0.016, mat: accentGlowMat, studs: 48 },
    ];
    const gyroRings: THREE.Group[] = [];
    const studGeo = registerGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.06, 8));

    ringSpecs.forEach((spec, idx) => {
      const ringGroup = new THREE.Group();
      const torus = new THREE.Mesh(
        registerGeo(new THREE.TorusGeometry(spec.radius, spec.tube, 14, 96)),
        spec.mat,
      );
      torus.rotation.y = Math.PI * 0.5;
      ringGroup.add(torus);

      // 4 machined caliper brackets around each gyro ring
      for (let b = 0; b < 4; b++) {
        const a = (b * Math.PI) / 2;
        const bracket = new THREE.Mesh(
          registerGeo(new THREE.BoxGeometry(0.12, 0.09, 0.1)),
          idx === 1 ? brushedGoldMat : darkTitaniumMat,
        );
        bracket.position.set(0, Math.sin(a) * spec.radius, Math.cos(a) * spec.radius);
        bracket.rotation.x = a;
        ringGroup.add(bracket);
      }

      // Instanced precision calibration studs along the circumference
      const studInst = new THREE.InstancedMesh(studGeo, chromeSteelMat, spec.studs);
      for (let s = 0; s < spec.studs; s++) {
        const a = (s / spec.studs) * Math.PI * 2;
        _scratchVecA.set(0, Math.sin(a) * spec.radius, Math.cos(a) * spec.radius);
        _scratchQuat.setFromAxisAngle(_scratchVecB.set(1, 0, 0), a);
        _scratchMat4.compose(_scratchVecA, _scratchQuat, _scratchVecB.set(1, 1, 1));
        studInst.setMatrixAt(s, _scratchMat4);
      }
      studInst.instanceMatrix.needsUpdate = true;
      ringGroup.add(studInst);

      gyroRoot.add(ringGroup);
      gyroRings.push(ringGroup);
    });

    // Volumetric Optical Beam Cone (ShaderMaterial with Fresnel + Axial Falloff)
    const beamUniforms = {
      uColor: { value: _scratchColorA.set(safeAccent).clone() },
      uCoreColor: { value: _scratchColorB.set('#fff5dc').clone() },
      uTime: { value: 0 },
      uOpen: { value: 0.15 },
    };

    const beamMat = registerMat(
      new THREE.ShaderMaterial({
        uniforms: beamUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewDir;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormalView = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform vec3 uCoreColor;
          uniform float uTime;
          uniform float uOpen;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewDir;
          void main() {
            float axial = smoothstep(0.0, 0.14, vUv.y) * pow(1.0 - vUv.y, 1.55);
            float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.35);
            float shimmer = 0.88 + 0.12 * sin(vUv.x * 25.1327 + uTime * 2.2) * sin(vUv.y * 12.0 - uTime * 3.1);
            vec3 col = mix(uColor, uCoreColor, smoothstep(0.4, 0.98, fresnel) * (1.0 - vUv.y * 0.6));
            float alpha = axial * fresnel * shimmer * (0.04 + 0.42 * uOpen);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      }),
    );

    const beamLength = 7.4;
    const beamGeo = registerGeo(new THREE.CylinderGeometry(0.38, 2.35, beamLength, 48, 16, true));
    // Flip UV.y so 0 is at narrow lens throat and 1 is far edge
    const uvAttr = beamGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setY(i, 1 - uvAttr.getY(i));
    }
    beamGeo.rotateZ(Math.PI * 0.5);
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.set(1.9 + beamLength * 0.5, 0.08, 0);
    projectorGroup.add(beamMesh);

    // 180 Shimmering Optical Dust Motes floating through the projection cone
    const moteCount = 180;
    const motePositions = new Float32Array(moteCount * 3);
    const moteSeeds = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const dist = 1.6 + Math.random() * 6.5;
      const spread = 0.45 + (dist - 1.6) * 0.34;
      const theta = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * spread;
      motePositions[i * 3] = dist;
      motePositions[i * 3 + 1] = 0.08 + Math.sin(theta) * r;
      motePositions[i * 3 + 2] = Math.cos(theta) * r;

      moteSeeds[i * 3] = Math.random() * 100;
      moteSeeds[i * 3 + 1] = 0.3 + Math.random() * 0.7;
      moteSeeds[i * 3 + 2] = motePositions[i * 3 + 1];
    }
    const moteGeo = registerGeo(new THREE.BufferGeometry());
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));

    const moteMat = registerMat(
      new THREE.PointsMaterial({
        map: dustSpriteTex,
        color: '#ffe9b8',
        size: 0.085,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    );
    const motesPoints = new THREE.Points(moteGeo, moteMat);
    scene.add(motesPoints);

    // Subtle pointer parallax
    let pointerX = 0;
    let pointerY = 0;
    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    // ResizeObserver for crisp layout adaptation
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, Math.floor(entry.contentRect.width));
      const h = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation State & Lifecycle Timing
    let rafId = 0;
    let disposed = false;
    let fadeTimer = 0;
    const startTime = performance.now();
    let prevTime = startTime;
    let visualProgress = 0;
    let smoothCamX = 4.5;
    let smoothCamY = 2.05;
    let smoothCamZ = 5.1;
    let lastReportedPct = -1;
    let lastReportedStage = -1;
    let clenchingLock = 0;

    const triggerExit = () => {
      if (completionTriggeredRef.current || disposed) return;
      completionTriggeredRef.current = true;
      setProgressPct(100);
      setStageIndex(2);
      setIsFadingOut(true);
      fadeTimer = window.setTimeout(() => {
        if (!disposed) {
          onCompleteRef.current();
        }
      }, FADE_OUT_MS);
    };

    const tick = (now: number) => {
      if (disposed) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      const elapsedMs = now - startTime;
      const elapsedSec = elapsedMs / 1000;

      // Determine normalized target progress (waits cleanly near 88% if sceneReady is still false)
      const timeProgress = Math.min(1, elapsedMs / MIN_SHOWCASE_MS);
      const ready = sceneReadyRef.current;
      const skipped = skipRequestedRef.current;

      let targetProgress: number;
      if (prefersReducedMotion) {
        targetProgress = ready ? 1 : Math.min(0.85, timeProgress);
      } else if (skipped && ready) {
        targetProgress = 1;
      } else if (!ready) {
        targetProgress = Math.min(0.88, timeProgress * 0.88);
      } else {
        targetProgress = timeProgress;
      }

      visualProgress = THREE.MathUtils.damp(visualProgress, targetProgress, ready ? 6.5 : 4.0, dt);
      if (targetProgress >= 0.995 && visualProgress > 0.975) {
        visualProgress = 1;
      }

      const pct = Math.min(100, Math.round(visualProgress * 100));
      if (pct !== lastReportedPct) {
        lastReportedPct = pct;
        setProgressPct(pct);
      }

      const nextStage = pct < 38 ? 0 : pct < 80 ? 1 : 2;
      if (nextStage !== lastReportedStage) {
        lastReportedStage = nextStage;
        setStageIndex(nextStage);
      }

      if (!prefersReducedMotion) {
        // Counter-rotating 70mm film reels & guide rollers
        const reelSpeed = 1.6 + visualProgress * 2.1;
        topReel.rotation.z -= dt * reelSpeed;
        rearReel.rotation.z -= dt * reelSpeed * 0.86;
        for (let r = 0; r < rollerMeshes.length; r++) {
          rollerMeshes[r].rotation.y += dt * reelSpeed * 2.8;
        }

        // Scroll continuous sprocket-perforated 70mm film strip through the optical gate
        filmStripTex.offset.x -= dt * (0.48 + visualProgress * 0.45);

        // Subtle projector pitch breathing
        projectorGroup.rotation.z = Math.sin(elapsedSec * 1.1) * 0.025;
        projectorGroup.position.y = 0.05 + Math.sin(elapsedSec * 1.4) * 0.02;

        // Gyro rings precess independently then smoothly lock coaxial into a portal at >= 72%
        const alignT = THREE.MathUtils.smoothstep(visualProgress, 0.7, 0.98);
        clenchingLock = THREE.MathUtils.damp(clenchingLock, alignT, 6, dt);

        const spinA = elapsedSec * 0.85;
        const spinB = -elapsedSec * 0.62;
        const spinC = elapsedSec * 0.44;

        gyroRings[0].rotation.set(
          THREE.MathUtils.lerp(Math.sin(spinA * 0.7) * 0.55, 0, clenchingLock),
          THREE.MathUtils.lerp(spinA, 0, clenchingLock),
          THREE.MathUtils.lerp(0.38, 0, clenchingLock),
        );
        gyroRings[1].rotation.set(
          THREE.MathUtils.lerp(0.65, 0, clenchingLock),
          THREE.MathUtils.lerp(spinB, 0, clenchingLock),
          THREE.MathUtils.lerp(Math.cos(spinB * 0.8) * 0.5, 0, clenchingLock),
        );
        gyroRings[2].rotation.set(
          THREE.MathUtils.lerp(-0.42 + Math.sin(spinC) * 0.35, 0, clenchingLock),
          THREE.MathUtils.lerp(spinC * 0.85, 0, clenchingLock),
          THREE.MathUtils.lerp(-0.28, 0, clenchingLock),
        );

        // 8-Blade Mechanical Iris opens smoothly flat in the YZ optical aperture plane
        const irisOpen = THREE.MathUtils.smoothstep(visualProgress, 0.12, 0.94);
        const bladeAngle = THREE.MathUtils.lerp(0.16, 1.18, irisOpen);
        for (let b = 0; b < irisBlades.length; b++) {
          irisBlades[b].rotation.z = bladeAngle;
        }

        // Lamp core & volumetric beam brighten dynamically with iris opening
        beamUniforms.uTime.value = elapsedSec;
        beamUniforms.uOpen.value = 0.15 + irisOpen * 0.95;
        chamberPointLight.intensity = 1.4 + irisOpen * 3.8 + Math.sin(elapsedSec * 8) * 0.08;
        accentGlowMat.emissiveIntensity = 1.15 + irisOpen * 1.1;

        // Dust mote gentle upward shimmer inside projection beam
        const motePosAttr = moteGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < moteCount; i++) {
          const seed = moteSeeds[i * 3];
          const speed = moteSeeds[i * 3 + 1];
          const baseY = moteSeeds[i * 3 + 2];
          motePosAttr.setY(i, baseY + Math.sin(elapsedSec * speed + seed) * 0.08);
        }
        motePosAttr.needsUpdate = true;

        // Camera choreography: heroic slow orbit sweeping around to lens-front, then diving in
        const orbitAngle = THREE.MathUtils.lerp(0.88, 0.06, THREE.MathUtils.smoothstep(visualProgress, 0.0, 0.88));
        const diveT = THREE.MathUtils.smoothstep(visualProgress, 0.82, 1.0);
        const orbitRadius = THREE.MathUtils.lerp(5.85, 2.35, diveT);
        const targetCamX = Math.cos(orbitAngle) * orbitRadius + pointerX * 0.35 * (1 - diveT);
        const targetCamY = THREE.MathUtils.lerp(1.75, 0.12, THREE.MathUtils.smoothstep(visualProgress, 0.25, 0.98)) - pointerY * 0.24 * (1 - diveT);
        const targetCamZ = Math.sin(orbitAngle) * orbitRadius + pointerX * 0.22 * (1 - diveT);

        smoothCamX = THREE.MathUtils.damp(smoothCamX, targetCamX, 4.5, dt);
        smoothCamY = THREE.MathUtils.damp(smoothCamY, targetCamY, 4.5, dt);
        smoothCamZ = THREE.MathUtils.damp(smoothCamZ, targetCamZ, 4.5, dt);

        camera.position.set(smoothCamX, smoothCamY, smoothCamZ);
        const lookX = THREE.MathUtils.lerp(0.25, 1.85, diveT);
        camera.lookAt(lookX, 0.05, 0);
      } else {
        camera.position.set(4.1, 1.4, 3.6);
        camera.lookAt(0.25, 0.05, 0);
      }

      renderer.render(scene, camera);

      if (ready && (visualProgress >= 0.999 || (prefersReducedMotion && elapsedMs > 550))) {
        triggerExit();
        return;
      }

      if (isSoftwareGl) {
        // Cooperative pacing on software renderers per threejs guidelines
        window.setTimeout(() => {
          if (!disposed) {
            rafId = requestAnimationFrame(tick);
          }
        }, 16);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (fadeTimer) window.clearTimeout(fadeTimer);
      window.removeEventListener('pointermove', handlePointerMove);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTarget.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [accentColor]);

  return (
    <div
      className={`fixed inset-0 z-40 overflow-hidden bg-[#050609] text-[#F4F1EA] transition-opacity duration-500 ${
        isFadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      aria-live="polite"
    >
      {/* 3D WebGL Projection Showcase Stage */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Subtle radial edge vignette (solid/transparent gradient, zero backdrop-blur) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(5,6,9,0) 38%, rgba(5,6,9,0.72) 100%)',
        }}
      />

      {/* Software / Context-Loss Fallback Center Card */}
      {contextLost && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
          <div className="h-11 w-11 animate-spin rounded-full border-2 border-[#D4AF37]/25 border-t-[#D4AF37]" />
          <p className="mt-5 font-display text-3xl text-[#F4F1EA]">{theaterName}</p>
        </div>
      )}

      {/* Top-Left Editorial Title HUD (Unboxed, Zero Pills/Dots) */}
      <header className="pointer-events-none absolute top-6 left-6 right-6 z-10 sm:top-8 sm:left-10">
        <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]/85">
          {category} &middot; Seat {seatLabel}
        </p>
        <h2 className="mt-1.5 font-display text-3xl font-medium tracking-tight text-[#F4F1EA] sm:text-4xl">
          {theaterName}
        </h2>
      </header>

      {/* Bottom Precision Progress & Skip Dock (Solid RGBA Surface, No Backdrop Blur) */}
      <div className="absolute inset-x-0 bottom-6 z-10 flex justify-center px-5 sm:bottom-8">
        <div className="flex w-full max-w-md flex-col gap-2.5 rounded-xl border border-white/12 bg-[#090A0F]/88 px-5 py-4 shadow-2xl">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-medium tracking-wide text-neutral-300">
              {STAGE_MESSAGES[stageIndex]?.label ?? STAGE_MESSAGES[0].label}
            </span>
            <span className="font-mono-tabular text-xs font-semibold text-[#E5C158]">
              {progressPct}%
            </span>
          </div>

          <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full transition-[width] duration-150 ease-out"
              style={{
                width: `${progressPct}%`,
                backgroundColor: /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : '#D4AF37',
              }}
            />
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <span className="text-[11px] text-neutral-500">
              Preparing auditorium entrance
            </span>
            <button
              type="button"
              onClick={handleSkip}
              disabled={!sceneReady}
              className={`rounded px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider transition-colors whitespace-nowrap ${
                sceneReady
                  ? 'text-[#E5C158] hover:bg-white/8 hover:text-[#F4F1EA] cursor-pointer'
                  : 'text-neutral-600 cursor-default'
              }`}
            >
              Skip
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
