import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { detectWebGLSupport } from '../../utils/formatters';

interface TheaterLoading3DProps {
  theaterName: string;
  accentColor: string;
  sceneReady: boolean;
  onComplete: () => void;
}

const MIN_SHOWCASE_SEC = 2.75;
const FADE_OUT_MS = 420;

const _scratchVecA = new THREE.Vector3();
const _scratchVecB = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchMat4 = new THREE.Matrix4();

function easeInOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutQuart(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - x, 4);
}

/**
 * Generates an authentic commercial softbox cyclorama studio reflection map in <2ms.
 * Gives crisp specular softbox wraps on anodized black metal, chrome rails, and coated optics
 * with zero PMREM compile freeze.
 */
function createStudioCycloramaEnv(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#07080b');
    bg.addColorStop(0.42, '#14171e');
    bg.addColorStop(0.54, '#0c0d12');
    bg.addColorStop(1, '#040507');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    // Overhead studio scrim softbox bank
    const overhead = ctx.createLinearGradient(0, 14, 0, 74);
    overhead.addColorStop(0, 'rgba(255,250,242,0.02)');
    overhead.addColorStop(0.4, 'rgba(255,249,238,0.92)');
    overhead.addColorStop(0.85, 'rgba(240,244,255,0.65)');
    overhead.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = overhead;
    ctx.fillRect(92, 18, 328, 48);

    // Left vertical tungsten-neutral stripbox
    const leftStrip = ctx.createLinearGradient(56, 0, 108, 0);
    leftStrip.addColorStop(0, 'rgba(255,244,226,0)');
    leftStrip.addColorStop(0.5, 'rgba(255,240,214,0.82)');
    leftStrip.addColorStop(1, 'rgba(255,244,226,0)');
    ctx.fillStyle = leftStrip;
    ctx.fillRect(56, 56, 52, 128);

    // Right cool daylight kicker stripbox
    const rightStrip = ctx.createLinearGradient(390, 0, 444, 0);
    rightStrip.addColorStop(0, 'rgba(210,228,255,0)');
    rightStrip.addColorStop(0.5, 'rgba(214,232,255,0.72)');
    rightStrip.addColorStop(1, 'rgba(210,228,255,0)');
    ctx.fillStyle = rightStrip;
    ctx.fillRect(390, 48, 54, 134);

    // Horizon cyclorama bounce band
    const bounce = ctx.createLinearGradient(0, 136, 0, 168);
    bounce.addColorStop(0, 'rgba(255,255,255,0)');
    bounce.addColorStop(0.5, 'rgba(180,192,214,0.18)');
    bounce.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = bounce;
    ctx.fillRect(0, 136, 512, 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

/** Fine bead-blasted anodized billet aluminum grain texture. */
function createAnodizedMetalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#888888';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3200; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const v = 112 + Math.floor(Math.random() * 44);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
    for (let y = 0; y < 256; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(0, y, 256, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

/** Realistic engraved cinema prime lens barrel markings (feet/meter witness ticks + T-stops). */
function createLensScaleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#121419';
    ctx.fillRect(0, 0, 1024, 256);

    // Subtle brushed sheen band
    ctx.fillStyle = '#1b1e25';
    ctx.fillRect(0, 74, 1024, 108);

    // Witness horizontal divider lines
    ctx.fillStyle = 'rgba(235, 228, 210, 0.28)';
    ctx.fillRect(0, 74, 1024, 2);
    ctx.fillRect(0, 182, 1024, 2);

    // Precision tick marks
    for (let x = 24; x < 1000; x += 16) {
      const isMajor = x % 80 === 24;
      ctx.fillStyle = isMajor ? '#e6c269' : '#d8d4ca';
      ctx.fillRect(x, 76, isMajor ? 3 : 1.5, isMajor ? 22 : 12);
    }

    // Focus distance labels
    ctx.fillStyle = '#f3efe6';
    ctx.font = '700 22px "Inter", system-ui, sans-serif';
    const focusMarks = ["3'", "4'", "5'", "7'", "10'", "15'", "25'", "50'", '∞'];
    focusMarks.forEach((lbl, idx) => {
      ctx.fillText(lbl, 42 + idx * 108, 124);
    });

    // Metric sub-row
    ctx.fillStyle = '#d4af37';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    const meterMarks = ['0.9m', '1.2', '1.5', '2.1', '3.0', '4.5', '8.0', '15', '∞'];
    meterMarks.forEach((lbl, idx) => {
      ctx.fillText(lbl, 40 + idx * 108, 162);
    });

    // Cinema prime designation line
    ctx.fillStyle = 'rgba(244,241,234,0.72)';
    ctx.font = '700 18px "Inter", system-ui, sans-serif';
    ctx.fillText('50MM  T1.4  MASTER ANAMORPHIC', 48, 224);
    ctx.fillText('65MM SENSOR', 740, 224);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Miniature realistic operator OLED side-screen on the camera body (no floating HUD text). */
function createCameraBodyOledTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#07090d';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#2b303c';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 240);

    // Subtle REC badge
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(46, 52, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3f4f6';
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillText('RAW 6.5K', 70, 61);

    ctx.fillStyle = '#e5c158';
    ctx.font = '700 44px "JetBrains Mono", monospace';
    ctx.fillText('24.000 FPS', 38, 136);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText('180.0°   800 EI   5600K', 38, 206);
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
    const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 128);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.92)');
    grad.addColorStop(0.52, 'rgba(0, 0, 0, 0.45)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export const TheaterLoading3D: React.FC<TheaterLoading3DProps> = ({
  theaterName,
  accentColor,
  sceneReady,
  onComplete,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneReadyRef = useRef(sceneReady);
  sceneReadyRef.current = sceneReady;

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const completionTriggeredRef = useRef(false);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [contextLost, setContextLost] = useState(false);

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
          setIsFadingOut(true);
          window.setTimeout(() => onCompleteRef.current(), 350);
        }
      }, 150);
      return () => window.clearInterval(timer);
    }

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

    // Single-pass hardware renderer (zero FBO transmission or shadowMap bottlenecks)
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: isSoftwareGl ? 'default' : 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = false;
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
    scene.background = new THREE.Color('#06070a');
    scene.fog = new THREE.FogExp2('#06070a', 0.068);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    // Hero low front-left macro-3/4 framing looking across the coated cine prime lens
    camera.position.set(-1.55, 0.08, 2.38);

    const envTex = registerTex(createStudioCycloramaEnv());
    scene.environment = envTex;
    scene.environmentIntensity = 1.15;

    const maxAniso = Math.min(6, renderer.capabilities.getMaxAnisotropy());
    const anodizedTex = registerTex(createAnodizedMetalTexture());
    anodizedTex.anisotropy = maxAniso;

    const lensScaleTex = registerTex(createLensScaleTexture());
    lensScaleTex.anisotropy = maxAniso;

    const bodyOledTex = registerTex(createCameraBodyOledTexture());
    const shadowTex = registerTex(createContactShadowTexture());

    // Authentic Physical Cinema Hardware Materials
    const matteMagnesiumMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#17191f',
        metalness: 0.72,
        roughness: 0.44,
        roughnessMap: anodizedTex,
        bumpMap: anodizedTex,
        bumpScale: 0.006,
        clearcoat: 0.18,
        clearcoatRoughness: 0.42,
      }),
    );

    const darkGraphiteMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#252932',
        metalness: 0.84,
        roughness: 0.34,
        roughnessMap: anodizedTex,
      }),
    );

    const brushedSteelMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#cfd5df',
        metalness: 0.96,
        roughness: 0.16,
      }),
    );

    const machinedBrassMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#caa54b',
        metalness: 0.92,
        roughness: 0.22,
      }),
    );

    const carbonMatteMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#111318',
        metalness: 0.35,
        roughness: 0.38,
        roughnessMap: anodizedTex,
        clearcoat: 0.3,
        clearcoatRoughness: 0.32,
      }),
    );

    const rubberGripMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#0c0d11',
        metalness: 0.08,
        roughness: 0.86,
      }),
    );

    const lensScaleMat = registerMat(
      new THREE.MeshStandardMaterial({
        map: lensScaleTex,
        metalness: 0.65,
        roughness: 0.32,
      }),
    );

    const coatedOpticMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#0a1426',
        metalness: 0.14,
        roughness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        iridescence: 0.95,
        iridescenceIOR: 1.38,
        iridescenceThicknessRange: [220, 480],
        reflectivity: 1.0,
      }),
    );

    const innerOpticMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#050b16',
        metalness: 0.22,
        roughness: 0.04,
        iridescence: 0.78,
        iridescenceIOR: 1.45,
        clearcoat: 1.0,
      }),
    );

    const oledBodyMat = registerMat(
      new THREE.MeshStandardMaterial({
        map: bodyOledTex,
        emissive: '#ffffff',
        emissiveMap: bodyOledTex,
        emissiveIntensity: 0.65,
        roughness: 0.2,
      }),
    );

    const tallyLedMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#dc2626',
        emissiveIntensity: 1.4,
        roughness: 0.2,
      }),
    );

    const followWhiteDiscMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#ebe7de',
        roughness: 0.38,
        metalness: 0.05,
      }),
    );

    const studioFloorMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#090b0f',
        metalness: 0.28,
        roughness: 0.44,
        clearcoat: 0.42,
        clearcoatRoughness: 0.38,
      }),
    );

    // Three-Point Film Studio Cyclorama Lights
    const hemiLight = new THREE.HemisphereLight('#c8d4e8', '#141210', 0.42);
    scene.add(hemiLight);

    const keySweepLight = new THREE.DirectionalLight('#fff5e6', 2.8);
    keySweepLight.position.set(2.4, 4.6, 3.8);
    scene.add(keySweepLight);

    const rimLeftLight = new THREE.DirectionalLight('#d8e6ff', 1.75);
    rimLeftLight.position.set(-4.4, 2.8, -2.5);
    scene.add(rimLeftLight);

    const subtleAccentRim = /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : '#d4af37';
    const kickerLight = new THREE.DirectionalLight(subtleAccentRim, 0.85);
    kickerLight.position.set(3.2, 1.4, -4.2);
    scene.add(kickerLight);

    // =========================================================================
    // 1. CYCLORAMA STUDIO FLOOR + GROUND CONTACT SHADOW
    // =========================================================================
    const stageY = -1.18;
    const studioFloor = new THREE.Mesh(
      registerGeo(new THREE.CircleGeometry(14, 64)),
      studioFloorMat,
    );
    studioFloor.rotation.x = -Math.PI * 0.5;
    studioFloor.position.y = stageY;
    scene.add(studioFloor);

    const contactShadow = new THREE.Mesh(
      registerGeo(new THREE.PlaneGeometry(3.2, 3.2)),
      registerMat(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        }),
      ),
    );
    contactShadow.rotation.x = -Math.PI * 0.5;
    contactShadow.position.y = stageY + 0.005;
    scene.add(contactShadow);

    // =========================================================================
    // 2. MITCHELL STUDIO PEDESTAL & FLUID-HEAD PAN/TILT BASE
    // =========================================================================
    const tripodPedestal = new THREE.Group();
    tripodPedestal.position.y = stageY;
    scene.add(tripodPedestal);

    const basePlate = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.56, 0.64, 0.08, 36)),
      matteMagnesiumMat,
    );
    basePlate.position.y = 0.04;
    tripodPedestal.add(basePlate);

    const riserCol = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.18, 0.24, 0.48, 28)),
      darkGraphiteMat,
    );
    riserCol.position.y = 0.31;
    tripodPedestal.add(riserCol);

    const fluidBowl = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.24, 0.19, 0.14, 28)),
      matteMagnesiumMat,
    );
    fluidBowl.position.y = 0.6;
    tripodPedestal.add(fluidBowl);

    // Pan-axis rotatable fluid head assembly
    const fluidPanGroup = new THREE.Group();
    fluidPanGroup.position.set(0, stageY + 0.72, 0);
    scene.add(fluidPanGroup);

    const headBlock = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.38, 0.22, 0.42)),
      matteMagnesiumMat,
    );
    fluidPanGroup.add(headBlock);

    // Machined fluid drag dial knobs on side of head
    [-0.22, 0.22].forEach((xSide) => {
      const knob = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.055, 20)),
        darkGraphiteMat,
      );
      knob.rotation.z = Math.PI * 0.5;
      knob.position.set(xSide, -0.02, 0.02);
      fluidPanGroup.add(knob);
    });

    // Studio Sliding Dovetail Bridge Plate + Dual 15mm Chrome Rails
    const tiltPivotGroup = new THREE.Group();
    tiltPivotGroup.position.set(0, 0.14, 0);
    fluidPanGroup.add(tiltPivotGroup);

    const dovetailPlate = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.32, 0.055, 1.38)),
      darkGraphiteMat,
    );
    dovetailPlate.position.set(0, 0, 0.08);
    tiltPivotGroup.add(dovetailPlate);

    const bridgeBlock = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.36, 0.1, 0.42)),
      matteMagnesiumMat,
    );
    bridgeBlock.position.set(0, 0.075, 0.38);
    tiltPivotGroup.add(bridgeBlock);

    // Dual Stainless Steel 15mm Studio Support Rods extending forward (+Z)
    [-0.105, 0.105].forEach((rx) => {
      const rod = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.017, 0.017, 1.48, 20)),
        brushedSteelMat,
      );
      rod.rotation.x = Math.PI * 0.5;
      rod.position.set(rx, 0.075, 0.54);
      tiltPivotGroup.add(rod);

      // Machined brass rod end-caps
      const cap = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.024, 16)),
        machinedBrassMat,
      );
      cap.rotation.x = Math.PI * 0.5;
      cap.position.set(rx, 0.075, 1.28);
      tiltPivotGroup.add(cap);
    });

    // =========================================================================
    // 3. BILLET CINEMA CAMERA CHASSIS (ARRI / PANAVISION INSPIRED PROPORTIONS)
    // =========================================================================
    const cameraBodyGroup = new THREE.Group();
    cameraBodyGroup.position.set(0, 0.35, 0.02);
    tiltPivotGroup.add(cameraBodyGroup);

    // Main Chamfered Billet Body Profile (YZ side silhouette extruded along X)
    const bodySideShape = new THREE.Shape();
    bodySideShape.moveTo(-0.46, -0.22);
    bodySideShape.lineTo(0.42, -0.22);
    bodySideShape.lineTo(0.48, -0.15);
    bodySideShape.lineTo(0.48, 0.18);
    bodySideShape.lineTo(0.36, 0.26);
    bodySideShape.lineTo(-0.38, 0.26);
    bodySideShape.lineTo(-0.46, 0.16);
    bodySideShape.closePath();

    const bodyGeo = registerGeo(
      new THREE.ExtrudeGeometry(bodySideShape, {
        depth: 0.44,
        bevelEnabled: true,
        bevelThickness: 0.022,
        bevelSize: 0.02,
        bevelSegments: 3,
      }),
    );
    bodyGeo.center();
    bodyGeo.rotateY(Math.PI * 0.5); // Forward axis along +Z

    const mainBodyMesh = new THREE.Mesh(bodyGeo, matteMagnesiumMat);
    cameraBodyGroup.add(mainBodyMesh);

    // Upper Chamfered Bridge Crown Plate
    const topDeck = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.42, 0.045, 0.78)),
      darkGraphiteMat,
    );
    topDeck.position.set(0, 0.275, -0.02);
    cameraBodyGroup.add(topDeck);

    // Side Cooling Louver Vent Fins (InstancedMesh on both left & right sides)
    const finGeo = registerGeo(new THREE.BoxGeometry(0.022, 0.15, 0.026));
    const finMesh = new THREE.InstancedMesh(finGeo, darkGraphiteMat, 16);
    let finIdx = 0;
    [-0.245, 0.245].forEach((fx) => {
      for (let i = 0; i < 8; i++) {
        _scratchMat4.makeTranslation(fx, -0.06, -0.22 + i * 0.048);
        finMesh.setMatrixAt(finIdx++, _scratchMat4);
      }
    });
    finMesh.instanceMatrix.needsUpdate = true;
    cameraBodyGroup.add(finMesh);

    // Operator Side Recessed OLED Control Panel & Tactile Menu Knobs (-X / +X visible in arc)
    const oledBezel = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.024, 0.17, 0.32)),
      darkGraphiteMat,
    );
    oledBezel.position.set(0.246, 0.06, -0.04);
    cameraBodyGroup.add(oledBezel);

    const oledScreen = new THREE.Mesh(
      registerGeo(new THREE.PlaneGeometry(0.28, 0.14)),
      oledBodyMat,
    );
    oledScreen.rotation.y = Math.PI * 0.5;
    oledScreen.position.set(0.259, 0.06, -0.04);
    cameraBodyGroup.add(oledScreen);

    // Tactile Rotary Brass Function Knobs & Red REC Button next to OLED
    for (let k = 0; k < 3; k++) {
      const dial = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.022, 16)),
        k === 0 ? machinedBrassMat : brushedSteelMat,
      );
      dial.rotation.z = Math.PI * 0.5;
      dial.position.set(0.256, 0.14 - k * 0.07, 0.2);
      cameraBodyGroup.add(dial);
    }

    // Subtle Realistic Front/Top Red Tally LED
    const tallyHousing = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.018, 12)),
      darkGraphiteMat,
    );
    tallyHousing.rotation.x = Math.PI * 0.5;
    tallyHousing.position.set(-0.15, 0.21, 0.485);
    cameraBodyGroup.add(tallyHousing);

    const tallyLed = new THREE.Mesh(
      registerGeo(new THREE.SphereGeometry(0.011, 12, 12)),
      tallyLedMat,
    );
    tallyLed.position.set(-0.15, 0.21, 0.494);
    cameraBodyGroup.add(tallyLed);

    // Rear Coaxial Studio Magazine / Cinema Battery Module
    const magBody = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.38, 0.42, 0.28)),
      matteMagnesiumMat,
    );
    magBody.position.set(0, 0.01, -0.62);
    cameraBodyGroup.add(magBody);

    // Dual Coaxial Cinema Reel Dome Covers on Rear Magazine
    [-0.1, 0.1].forEach((my) => {
      const magHub = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.11, 0.125, 0.055, 28)),
        darkGraphiteMat,
      );
      magHub.rotation.z = Math.PI * 0.5;
      magHub.position.set(-0.21, my * 1.15, -0.62);
      cameraBodyGroup.add(magHub);

      const centerScrew = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.07, 16)),
        machinedBrassMat,
      );
      centerScrew.rotation.z = Math.PI * 0.5;
      centerScrew.position.set(-0.215, my * 1.15, -0.62);
      cameraBodyGroup.add(centerScrew);
    });

    // Rear Gold-Plated SDI & Power Port Cluster
    for (let p = 0; p < 4; p++) {
      const bnc = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.036, 12)),
        p < 2 ? brushedSteelMat : machinedBrassMat,
      );
      bnc.rotation.x = Math.PI * 0.5;
      bnc.position.set(-0.12 + p * 0.075, -0.1, -0.77);
      cameraBodyGroup.add(bnc);
    }

    // Ergonomic Top Carry Handle + Knurled Rubber Grip + Articulated EVF Viewfinder
    const handleGroup = new THREE.Group();
    handleGroup.position.set(0, 0.3, 0.02);
    cameraBodyGroup.add(handleGroup);

    const handleFrontPost = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.08, 0.16, 0.09)),
      darkGraphiteMat,
    );
    handleFrontPost.position.set(0, 0.08, 0.24);
    handleGroup.add(handleFrontPost);

    const handleRearPost = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.08, 0.16, 0.09)),
      darkGraphiteMat,
    );
    handleRearPost.position.set(0, 0.08, -0.24);
    handleGroup.add(handleRearPost);

    const handleBar = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.092, 0.056, 0.62)),
      matteMagnesiumMat,
    );
    handleBar.position.set(0, 0.17, -0.01);
    handleGroup.add(handleBar);

    const handleRubber = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.36, 16)),
      rubberGripMat,
    );
    handleRubber.rotation.x = Math.PI * 0.5;
    handleRubber.position.set(0, 0.17, 0);
    handleGroup.add(handleRubber);

    // Left-Side Articulated Electronic Viewfinder (EVF) + Rubber Eyecup
    const evfGroup = new THREE.Group();
    evfGroup.position.set(-0.28, 0.3, 0.12);
    cameraBodyGroup.add(evfGroup);

    const evfArm = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 14)),
      brushedSteelMat,
    );
    evfArm.rotation.z = Math.PI * 0.5;
    evfArm.position.set(0.11, 0, 0.04);
    evfGroup.add(evfArm);

    const evfHousing = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.11, 0.11, 0.24)),
      matteMagnesiumMat,
    );
    evfHousing.position.set(-0.02, 0, -0.02);
    evfGroup.add(evfHousing);

    const eyecupPoints = [
      new THREE.Vector2(0.048, 0.0),
      new THREE.Vector2(0.052, 0.04),
      new THREE.Vector2(0.068, 0.1),
      new THREE.Vector2(0.074, 0.12),
      new THREE.Vector2(0.062, 0.12),
      new THREE.Vector2(0.044, 0.02),
    ];
    const eyecupGeo = registerGeo(new THREE.LatheGeometry(eyecupPoints, 24));
    eyecupGeo.rotateX(-Math.PI * 0.5);
    const eyecupMesh = new THREE.Mesh(eyecupGeo, rubberGripMat);
    eyecupMesh.position.set(-0.02, 0, -0.14);
    evfGroup.add(eyecupMesh);

    // =========================================================================
    // 4. PRECISION PL-MOUNT ANAMORPHIC PRIME CINE LENS & INTERNAL IRIS
    // =========================================================================
    const lensGroup = new THREE.Group();
    lensGroup.position.set(0, 0.02, 0.48);
    cameraBodyGroup.add(lensGroup);

    // Stainless PL-Mount Collar
    const plMount = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.225, 0.24, 0.06, 36)),
      brushedSteelMat,
    );
    plMount.rotation.x = Math.PI * 0.5;
    plMount.position.z = 0.03;
    lensGroup.add(plMount);

    // Stepped Cine-Prime Outer Barrel (LatheGeometry)
    const barrelProfile = [
      new THREE.Vector2(0.17, 0.05),
      new THREE.Vector2(0.215, 0.05),
      new THREE.Vector2(0.222, 0.16),
      new THREE.Vector2(0.238, 0.18),
      new THREE.Vector2(0.238, 0.38),
      new THREE.Vector2(0.252, 0.4),
      new THREE.Vector2(0.252, 0.54),
      new THREE.Vector2(0.242, 0.56),
      new THREE.Vector2(0.242, 0.62),
      new THREE.Vector2(0.198, 0.62),
      new THREE.Vector2(0.188, 0.54),
      new THREE.Vector2(0.17, 0.36),
    ];
    const barrelGeo = registerGeo(new THREE.LatheGeometry(barrelProfile, 48));
    barrelGeo.rotateX(Math.PI * 0.5);
    const barrelMesh = new THREE.Mesh(barrelGeo, darkGraphiteMat);
    lensGroup.add(barrelMesh);

    // Rotating Geared Focus Scale Collar + 0.8 MOD Follow-Focus Gear Teeth
    const focusRingGroup = new THREE.Group();
    focusRingGroup.position.z = 0.29;
    lensGroup.add(focusRingGroup);

    const focusScaleSleeve = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.242, 0.242, 0.16, 48, 1, true)),
      lensScaleMat,
    );
    focusScaleSleeve.rotation.x = Math.PI * 0.5;
    focusRingGroup.add(focusScaleSleeve);

    // Machined Gear Ring Teeth (InstancedMesh)
    const toothCount = 44;
    const toothGeo = registerGeo(new THREE.BoxGeometry(0.012, 0.016, 0.036));
    const teethInst = new THREE.InstancedMesh(toothGeo, brushedSteelMat, toothCount);
    for (let i = 0; i < toothCount; i++) {
      const a = (i / toothCount) * Math.PI * 2;
      _scratchVecA.set(Math.cos(a) * 0.248, Math.sin(a) * 0.248, -0.055);
      _scratchQuat.setFromAxisAngle(_scratchVecB.set(0, 0, 1), a);
      _scratchMat4.compose(_scratchVecA, _scratchQuat, _scratchVecB.set(1, 1, 1));
      teethInst.setMatrixAt(i, _scratchMat4);
    }
    teethInst.instanceMatrix.needsUpdate = true;
    focusRingGroup.add(teethInst);

    // Machined Gold Cine Trim Ring
    const cineGoldRing = new THREE.Mesh(
      registerGeo(new THREE.TorusGeometry(0.246, 0.008, 10, 48)),
      machinedBrassMat,
    );
    cineGoldRing.position.z = 0.42;
    lensGroup.add(cineGoldRing);

    // Deep Inner Optical Glass Element + 10-Blade Mechanical Diaphragm + Multi-Coated Front Convex Glass
    const deepRearOptic = new THREE.Mesh(
      registerGeo(new THREE.SphereGeometry(0.16, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.35)),
      innerOpticMat,
    );
    deepRearOptic.rotation.x = Math.PI * 0.5;
    deepRearOptic.position.z = 0.28;
    lensGroup.add(deepRearOptic);

    const irisBladeShape = new THREE.Shape();
    irisBladeShape.moveTo(0, -0.018);
    irisBladeShape.lineTo(0.14, -0.01);
    irisBladeShape.lineTo(0.12, 0.088);
    irisBladeShape.lineTo(-0.01, 0.068);
    irisBladeShape.closePath();
    const irisBladeGeo = registerGeo(
      new THREE.ExtrudeGeometry(irisBladeShape, { depth: 0.004, bevelEnabled: false }),
    );

    const irisBlades: THREE.Mesh[] = [];
    const irisGroup = new THREE.Group();
    irisGroup.position.z = 0.44;
    lensGroup.add(irisGroup);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const mount = new THREE.Group();
      mount.position.set(Math.cos(ang) * 0.165, Math.sin(ang) * 0.165, (i % 2) * 0.002);
      mount.rotation.z = ang + Math.PI;
      const blade = new THREE.Mesh(irisBladeGeo, matteMagnesiumMat);
      mount.add(blade);
      irisGroup.add(mount);
      irisBlades.push(blade);
    }

    // Coated Anti-Reflective Front Optical Glass Dome (Zero FBO transmission cost)
    const frontLensGlass = new THREE.Mesh(
      registerGeo(new THREE.SphereGeometry(0.22, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.34)),
      coatedOpticMat,
    );
    frontLensGlass.rotation.x = Math.PI * 0.5;
    frontLensGlass.position.z = 0.41;
    lensGroup.add(frontLensGlass);

    // =========================================================================
    // 5. STUDIO FOLLOW-FOCUS MECHANISM + CARBON-FIBER MATTE BOX & FRENCH FLAG
    // =========================================================================
    const followFocusGroup = new THREE.Group();
    followFocusGroup.position.set(0.26, 0.02, 0.72);
    cameraBodyGroup.add(followFocusGroup);

    const ffArm = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.12, 0.06, 0.09)),
      darkGraphiteMat,
    );
    ffArm.position.set(-0.04, -0.1, 0);
    followFocusGroup.add(ffArm);

    const ffWheelGroup = new THREE.Group();
    ffWheelGroup.position.set(0.04, -0.08, 0);
    followFocusGroup.add(ffWheelGroup);

    const ffDrum = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.065, 0.072, 0.055, 24)),
      followWhiteDiscMat,
    );
    ffDrum.rotation.z = Math.PI * 0.5;
    ffWheelGroup.add(ffDrum);

    const ffKnob = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.05, 20)),
      matteMagnesiumMat,
    );
    ffKnob.rotation.z = Math.PI * 0.5;
    ffKnob.position.x = 0.048;
    ffWheelGroup.add(ffKnob);

    // Wide Studio Carbon-Fiber Matte Box Mounted on Lens Front
    const matteBoxGroup = new THREE.Group();
    matteBoxGroup.position.set(0, 0.02, 1.12);
    cameraBodyGroup.add(matteBoxGroup);

    const mbFrameOuter = new THREE.Shape();
    mbFrameOuter.moveTo(-0.34, -0.22);
    mbFrameOuter.lineTo(0.34, -0.22);
    mbFrameOuter.lineTo(0.38, 0.22);
    mbFrameOuter.lineTo(-0.38, 0.22);
    mbFrameOuter.closePath();

    const mbHole = new THREE.Path();
    mbHole.moveTo(-0.3, -0.18);
    mbHole.lineTo(0.3, -0.18);
    mbHole.lineTo(0.33, 0.18);
    mbHole.lineTo(-0.33, 0.18);
    mbHole.closePath();
    mbFrameOuter.holes.push(mbHole);

    const matteBoxGeo = registerGeo(
      new THREE.ExtrudeGeometry(mbFrameOuter, {
        depth: 0.18,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.008,
        bevelSegments: 2,
      }),
    );
    const matteBoxMesh = new THREE.Mesh(matteBoxGeo, carbonMatteMat);
    matteBoxGroup.add(matteBoxMesh);

    // Filter stage locking brass thumbscrews on top of matte box
    [-0.14, 0.14].forEach((kx) => {
      const thumb = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.036, 12)),
        machinedBrassMat,
      );
      thumb.position.set(kx, 0.24, 0.06);
      matteBoxGroup.add(thumb);
    });

    // Articulated Top Carbon-Fiber French Flag Eyebrow
    const frenchFlagPivot = new THREE.Group();
    frenchFlagPivot.position.set(0, 0.22, 0.18);
    matteBoxGroup.add(frenchFlagPivot);

    const frenchFlagPlate = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.76, 0.012, 0.22)),
      carbonMatteMat,
    );
    frenchFlagPlate.position.set(0, 0, 0.11);
    frenchFlagPivot.add(frenchFlagPlate);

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

    // Pre-compile shaders cleanly once on init
    renderer.compile(scene, camera);

    let rafId = 0;
    let disposed = false;
    let fadeTimer = 0;
    let prevNow = performance.now();
    let animTime = 0;
    let showcaseSec = 0;
    let revealProgress = 0;

    let smoothCamX = -1.55;
    let smoothCamY = 0.08;
    let smoothCamZ = 2.38;
    let smoothLookX = 0.0;
    let smoothLookY = 0.06;
    let smoothLookZ = 0.65;
    let smoothFov = 36;

    const triggerExit = () => {
      if (completionTriggeredRef.current || disposed) return;
      completionTriggeredRef.current = true;
      setIsFadingOut(true);
      fadeTimer = window.setTimeout(() => {
        if (!disposed) {
          onCompleteRef.current();
        }
      }, FADE_OUT_MS);
    };

    const tick = (now: number) => {
      if (disposed) return;

      const rawDt = Math.max(0.001, (now - prevNow) / 1000);
      prevNow = now;
      const dt = Math.min(0.022, rawDt);

      animTime += dt;
      const ready = sceneReadyRef.current;

      const timeCap = ready ? 1.0 : 0.84;
      showcaseSec += dt * (ready ? 1.0 : 0.72);
      const targetProgress = Math.min(timeCap, showcaseSec / MIN_SHOWCASE_SEC);
      revealProgress = THREE.MathUtils.damp(revealProgress, targetProgress, ready ? 5.6 : 3.6, dt);
      if (ready && targetProgress >= 0.995 && revealProgress > 0.98) {
        revealProgress = 1.0;
      }

      if (!prefersReducedMotion) {
        const mechT = easeInOutCubic(revealProgress);

        // 1. Real fluid-head horizontal pan & subtle operator tilt settling level
        fluidPanGroup.rotation.y = THREE.MathUtils.lerp(0.24, -0.06, mechT);
        tiltPivotGroup.rotation.x = THREE.MathUtils.lerp(0.05, -0.015, mechT);

        // 2. Follow-focus handwheel & geared prime focus barrel turning in mechanical sync
        const focusTurn = Math.sin(mechT * Math.PI * 0.92) * 1.15;
        focusRingGroup.rotation.z = focusTurn;
        ffWheelGroup.rotation.x = -focusTurn * 1.6;

        // 3. Internal 10-blade optical diaphragm breathing open cleanly
        const irisOpen = easeInOutCubic((revealProgress - 0.1) / 0.75);
        const bladeTilt = THREE.MathUtils.lerp(0.26, 0.84, irisOpen);
        for (let b = 0; b < irisBlades.length; b++) {
          irisBlades[b].rotation.z = bladeTilt;
        }

        // 4. Matte box top French flag lowering smoothly into shooting brow angle
        frenchFlagPivot.rotation.x = THREE.MathUtils.lerp(0.65, 0.24, easeOutQuart(revealProgress));

        // 5. Overhead studio softbox key light gliding across the billet metal chamfers
        const keyAngle = THREE.MathUtils.lerp(-0.65, 0.72, mechT);
        keySweepLight.position.set(Math.sin(keyAngle) * 4.8, 4.4, Math.cos(keyAngle) * 4.2);

        // 6. Authentic Film Commercial Product Camera Arc:
        // Low front-left lens close-up -> right 3/4 body & follow-focus sweep -> hero lens push-in
        const arcPhase = easeInOutCubic(Math.min(1, revealProgress / 0.88));
        const pushPhase = easeInOutCubic((revealProgress - 0.74) / 0.26);

        const orbitTheta = THREE.MathUtils.lerp(-0.62, 0.78, arcPhase);
        const finalTheta = THREE.MathUtils.lerp(orbitTheta, 0.08, pushPhase);
        const radius = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(2.75, 2.95, Math.sin(arcPhase * Math.PI)),
          1.45,
          pushPhase,
        );

        const targetCamX =
          Math.sin(finalTheta) * radius + pointerX * 0.16 * (1 - pushPhase);
        const targetCamY =
          THREE.MathUtils.lerp(0.06, 0.42, Math.sin(arcPhase * Math.PI)) * (1 - pushPhase) +
          THREE.MathUtils.lerp(0.06, 0.03, pushPhase) -
          pointerY * 0.1 * (1 - pushPhase);
        const targetCamZ =
          0.35 + Math.cos(finalTheta) * radius + pointerX * 0.08 * (1 - pushPhase);

        smoothCamX = THREE.MathUtils.damp(smoothCamX, targetCamX, 5.8, dt);
        smoothCamY = THREE.MathUtils.damp(smoothCamY, targetCamY, 5.8, dt);
        smoothCamZ = THREE.MathUtils.damp(smoothCamZ, targetCamZ, 5.8, dt);

        camera.position.set(smoothCamX, smoothCamY, smoothCamZ);

        // Gaze smoothly shifts from front lens collar -> camera chassis -> center of prime lens glass
        const tLookX = THREE.MathUtils.lerp(0.02, 0.0, pushPhase);
        const tLookY = THREE.MathUtils.lerp(0.06, -0.02, pushPhase);
        const tLookZ = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(0.68, 0.18, Math.sin(arcPhase * Math.PI)),
          0.92,
          pushPhase,
        );

        smoothLookX = THREE.MathUtils.damp(smoothLookX, tLookX, 6.2, dt);
        smoothLookY = THREE.MathUtils.damp(smoothLookY, tLookY, 6.2, dt);
        smoothLookZ = THREE.MathUtils.damp(smoothLookZ, tLookZ, 6.2, dt);
        camera.lookAt(smoothLookX, smoothLookY, smoothLookZ);

        // Cinema lens focal breath (36mm portrait -> 42mm push-in)
        const targetFov = THREE.MathUtils.lerp(36, 44, pushPhase);
        if (Math.abs(targetFov - smoothFov) > 0.02) {
          smoothFov = THREE.MathUtils.damp(smoothFov, targetFov, 5.5, dt);
          camera.fov = smoothFov;
          camera.updateProjectionMatrix();
        }
      } else {
        camera.position.set(1.9, 0.28, 2.55);
        camera.lookAt(0, 0.02, 0.35);
      }

      renderer.render(scene, camera);

      if (ready && (revealProgress >= 0.996 || (prefersReducedMotion && animTime > 0.6))) {
        triggerExit();
        return;
      }

      if (isSoftwareGl) {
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
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [accentColor]);

  return (
    <div
      className={`fixed inset-0 z-40 overflow-hidden bg-[#06070a] text-[#F4F1EA] transition-opacity duration-500 ${
        isFadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      aria-live="polite"
    >
      {/* 3D WebGL Realistic Cinema Camera Studio Stage */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Subtle Soft Cyclorama Edge Vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(6,7,10,0) 44%, rgba(6,7,10,0.74) 100%)',
        }}
      />

      {/* Software / Context-Loss Fallback */}
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#D4AF37]/25 border-t-[#D4AF37]" />
        </div>
      )}

      {/* Theater Name Only — Zero Other Text */}
      <div className="pointer-events-none absolute inset-x-0 bottom-10 z-10 flex justify-center px-6 text-center sm:bottom-12">
        <h2 className="font-display text-3xl font-medium tracking-[0.06em] text-[#F4F1EA] drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)] sm:text-5xl">
          {theaterName}
        </h2>
      </div>
    </div>
  );
};
