import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { detectWebGLSupport, isMobileDevice } from '../../utils/formatters';

interface TheaterLoading3DProps {
  theaterName: string;
  accentColor: string;
  sceneReady: boolean;
  onComplete: () => void;
}

const FADE_OUT_MS = 280;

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

/** Lightweight 128x64 softbox cyclorama studio reflection map (<0.5ms CPU build). */
function createStudioCycloramaEnv(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 0, 64);
    bg.addColorStop(0, '#07080b');
    bg.addColorStop(0.44, '#151922');
    bg.addColorStop(0.56, '#0c0e13');
    bg.addColorStop(1, '#050608');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 64);

    // Overhead studio scrim softbox bank
    const overhead = ctx.createLinearGradient(0, 4, 0, 18);
    overhead.addColorStop(0, 'rgba(255,250,242,0)');
    overhead.addColorStop(0.45, 'rgba(255,249,238,0.92)');
    overhead.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = overhead;
    ctx.fillRect(22, 4, 84, 14);

    // Dual opposing stripboxes
    const leftStrip = ctx.createLinearGradient(12, 0, 28, 0);
    leftStrip.addColorStop(0, 'rgba(255,244,226,0)');
    leftStrip.addColorStop(0.5, 'rgba(255,240,214,0.82)');
    leftStrip.addColorStop(1, 'rgba(255,244,226,0)');
    ctx.fillStyle = leftStrip;
    ctx.fillRect(12, 14, 16, 32);

    const rightStrip = ctx.createLinearGradient(96, 0, 112, 0);
    rightStrip.addColorStop(0, 'rgba(210,228,255,0)');
    rightStrip.addColorStop(0.5, 'rgba(214,232,255,0.75)');
    rightStrip.addColorStop(1, 'rgba(210,228,255,0)');
    ctx.fillStyle = rightStrip;
    ctx.fillRect(96, 12, 16, 34);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

/** Fast 512x128 engraved cinema prime lens barrel markings. */
function createLensScaleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#121419';
    ctx.fillRect(0, 0, 512, 128);

    ctx.fillStyle = '#1b1e25';
    ctx.fillRect(0, 36, 512, 54);

    ctx.fillStyle = 'rgba(235, 228, 210, 0.28)';
    ctx.fillRect(0, 36, 512, 1.5);
    ctx.fillRect(0, 90, 512, 1.5);

    for (let x = 12; x < 500; x += 8) {
      const isMajor = x % 40 === 12;
      ctx.fillStyle = isMajor ? '#e6c269' : '#d8d4ca';
      ctx.fillRect(x, 38, isMajor ? 2 : 1, isMajor ? 11 : 6);
    }

    ctx.fillStyle = '#f3efe6';
    ctx.font = '700 12px "Inter", system-ui, sans-serif';
    ["3'", "4'", "5'", "7'", "10'", "15'", "25'", "50'", '∞'].forEach((lbl, idx) => {
      ctx.fillText(lbl, 20 + idx * 54, 62);
    });

    ctx.fillStyle = '#d4af37';
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ['0.9m', '1.2', '1.5', '2.1', '3.0', '4.5', '8.0', '15', '∞'].forEach((lbl, idx) => {
      ctx.fillText(lbl, 19 + idx * 54, 81);
    });

    ctx.fillStyle = 'rgba(244,241,234,0.74)';
    ctx.font = '700 10px "Inter", system-ui, sans-serif';
    ctx.fillText('50MM  T1.4  MASTER ANAMORPHIC', 24, 113);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Fast 256x128 side-camera status display texture. */
function createCameraBodyOledTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#07090d';
    ctx.fillRect(0, 0, 256, 128);

    ctx.strokeStyle = '#2b303c';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 248, 120);

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(23, 26, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3f4f6';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText('RAW 6.5K', 35, 31);

    ctx.fillStyle = '#e5c158';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText('24.000 FPS', 19, 68);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillText('180.0°   800 EI   5600K', 19, 103);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 7, 64, 64, 64);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.92)');
    grad.addColorStop(0.52, 'rgba(0, 0, 0, 0.45)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Fast 128x64 diagonal black-and-white cinema clapper stick stripe texture. */
function createClapperStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#111216';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = '#ece9e1';
    for (let x = -64; x < 160; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + 16, 64);
      ctx.lineTo(x + 42, 0);
      ctx.lineTo(x + 26, 0);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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

    const isMobile = isMobileDevice();
    const minShowcaseSec = isMobile ? 1.25 : 1.5;

    const webglCheck = detectWebGLSupport();
    const isSoftwareGl = webglCheck.isSoftwareGl;

    if (!webglCheck.supported) {
      setContextLost(true);
      const timer = window.setInterval(() => {
        if (sceneReadyRef.current) {
          window.clearInterval(timer);
          setIsFadingOut(true);
          window.setTimeout(() => onCompleteRef.current(), 280);
        }
      }, 120);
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

    // Lightweight single-pass renderer for instant startup on mobile & desktop
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !isMobile,
      alpha: false,
      powerPreference: isMobile || isSoftwareGl ? 'default' : 'high-performance',
    });
    renderer.setPixelRatio(
      isMobile || isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5),
    );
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

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 55);
    camera.position.set(-1.72, 0.06, 2.55);

    const envTex = registerTex(createStudioCycloramaEnv());
    scene.environment = envTex;
    scene.environmentIntensity = 1.15;

    const lensScaleTex = registerTex(createLensScaleTexture());
    const bodyOledTex = registerTex(createCameraBodyOledTexture());
    const shadowTex = registerTex(createContactShadowTexture());
    const clapperStripeTex = registerTex(createClapperStripeTexture());

    // Mobile-optimized MeshStandardMaterials (instant shader compile across Adreno/Mali/Apple)
    const matteMagnesiumMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#17191f',
        metalness: 0.72,
        roughness: 0.42,
      }),
    );

    const darkGraphiteMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#262a34',
        metalness: 0.85,
        roughness: 0.32,
      }),
    );

    const brushedSteelMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#cfd5df',
        metalness: 0.96,
        roughness: 0.16,
      }),
    );

    const aluminumCanisterMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#b4bcc8',
        metalness: 0.88,
        roughness: 0.28,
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
      new THREE.MeshStandardMaterial({
        color: '#111318',
        metalness: 0.38,
        roughness: 0.36,
      }),
    );

    const rubberGripMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#0c0d11',
        metalness: 0.08,
        roughness: 0.86,
      }),
    );

    const clapperStripeMat = registerMat(
      new THREE.MeshStandardMaterial({
        map: clapperStripeTex,
        roughness: 0.48,
        metalness: 0.05,
      }),
    );

    const fresnelBulbMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#ffd99e',
        emissive: '#ffb85c',
        emissiveIntensity: 1.5,
        roughness: 0.25,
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
      isMobile || isSoftwareGl
        ? new THREE.MeshStandardMaterial({
            color: '#0b1830',
            metalness: 0.88,
            roughness: 0.04,
            envMapIntensity: 1.65,
          })
        : new THREE.MeshPhysicalMaterial({
            color: '#0a1426',
            metalness: 0.14,
            roughness: 0.02,
            clearcoat: 1.0,
            clearcoatRoughness: 0.02,
            iridescence: 0.95,
            iridescenceIOR: 1.38,
          }),
    );

    const innerOpticMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#060d1c',
        metalness: 0.82,
        roughness: 0.08,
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
      new THREE.MeshStandardMaterial({
        color: '#090b0f',
        metalness: 0.34,
        roughness: 0.4,
      }),
    );

    // Three-Point Film Studio Cyclorama Lights
    const hemiLight = new THREE.HemisphereLight('#c8d4e8', '#141210', 0.44);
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

    // 1. Cyclorama Studio Floor + Ground Contact Shadow
    const stageY = -1.18;
    const studioFloor = new THREE.Mesh(
      registerGeo(new THREE.CircleGeometry(14, 32)),
      studioFloorMat,
    );
    studioFloor.rotation.x = -Math.PI * 0.5;
    studioFloor.position.y = stageY;
    scene.add(studioFloor);

    const contactShadow = new THREE.Mesh(
      registerGeo(new THREE.PlaneGeometry(3.6, 4.2)),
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

    // 2. Heavy-Duty Steel Cinema Dolly Track + Rolling 4-Wheel Dolly Car & Fluid Head
    const dollyTrackGroup = new THREE.Group();
    dollyTrackGroup.position.y = stageY;
    scene.add(dollyTrackGroup);

    const railGeo = registerGeo(new THREE.CylinderGeometry(0.026, 0.026, 4.8, 12));
    [-0.52, 0.52].forEach((rx) => {
      const rail = new THREE.Mesh(railGeo, brushedSteelMat);
      rail.rotation.x = Math.PI * 0.5;
      rail.position.set(rx, 0.045, 0);
      dollyTrackGroup.add(rail);
    });

    const tieGeo = registerGeo(new THREE.BoxGeometry(1.24, 0.025, 0.08));
    const tieInst = new THREE.InstancedMesh(tieGeo, darkGraphiteMat, 9);
    for (let t = 0; t < 9; t++) {
      _scratchMat4.makeTranslation(0, 0.012, -2.0 + t * 0.5);
      tieInst.setMatrixAt(t, _scratchMat4);
    }
    tieInst.instanceMatrix.needsUpdate = true;
    dollyTrackGroup.add(tieInst);

    // Rolling 4-Wheel Cinema Dolly Chassis carrying Pedestal & Camera Rig
    const dollyCarGroup = new THREE.Group();
    dollyCarGroup.position.set(0, stageY + 0.06, -0.18);
    scene.add(dollyCarGroup);

    const dollyDeck = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(1.16, 0.065, 1.05)),
      matteMagnesiumMat,
    );
    dollyDeck.position.y = 0.08;
    dollyCarGroup.add(dollyDeck);

    const dollyTrimDeck = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.92, 0.025, 0.86)),
      darkGraphiteMat,
    );
    dollyTrimDeck.position.y = 0.125;
    dollyCarGroup.add(dollyTrimDeck);

    const dollyWheels: THREE.Mesh[] = [];
    const wheelGeo = registerGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.055, 16));
    [
      [-0.52, -0.36],
      [0.52, -0.36],
      [-0.52, 0.36],
      [0.52, 0.36],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wheelGeo, rubberGripMat);
      w.rotation.z = Math.PI * 0.5;
      w.position.set(wx, 0.032, wz);
      dollyCarGroup.add(w);
      dollyWheels.push(w);
    });

    const basePlate = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.32, 0.38, 0.06, 20)),
      matteMagnesiumMat,
    );
    basePlate.position.y = 0.16;
    dollyCarGroup.add(basePlate);

    const riserCol = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.16, 0.21, 0.38, 18)),
      darkGraphiteMat,
    );
    riserCol.position.y = 0.38;
    dollyCarGroup.add(riserCol);

    const fluidBowl = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.22, 0.17, 0.12, 18)),
      matteMagnesiumMat,
    );
    fluidBowl.position.y = 0.6;
    dollyCarGroup.add(fluidBowl);

    const fluidPanGroup = new THREE.Group();
    fluidPanGroup.position.set(0, 0.72, 0);
    dollyCarGroup.add(fluidPanGroup);

    const headBlock = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.38, 0.22, 0.42)),
      matteMagnesiumMat,
    );
    fluidPanGroup.add(headBlock);

    [-0.22, 0.22].forEach((xSide) => {
      const knob = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.055, 14)),
        darkGraphiteMat,
      );
      knob.rotation.z = Math.PI * 0.5;
      knob.position.set(xSide, -0.02, 0.02);
      fluidPanGroup.add(knob);
    });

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

    [-0.105, 0.105].forEach((rx) => {
      const rod = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.017, 0.017, 1.48, 12)),
        brushedSteelMat,
      );
      rod.rotation.x = Math.PI * 0.5;
      rod.position.set(rx, 0.075, 0.54);
      tiltPivotGroup.add(rod);

      const cap = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.024, 12)),
        machinedBrassMat,
      );
      cap.rotation.x = Math.PI * 0.5;
      cap.position.set(rx, 0.075, 1.28);
      tiltPivotGroup.add(cap);
    });

    // 3. Billet Cinema Camera Chassis
    const cameraBodyGroup = new THREE.Group();
    cameraBodyGroup.position.set(0, 0.35, 0.02);
    tiltPivotGroup.add(cameraBodyGroup);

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
        bevelThickness: 0.02,
        bevelSize: 0.018,
        bevelSegments: 1,
      }),
    );
    bodyGeo.center();
    bodyGeo.rotateY(Math.PI * 0.5);

    const mainBodyMesh = new THREE.Mesh(bodyGeo, matteMagnesiumMat);
    cameraBodyGroup.add(mainBodyMesh);

    const topDeck = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.42, 0.045, 0.78)),
      darkGraphiteMat,
    );
    topDeck.position.set(0, 0.275, -0.02);
    cameraBodyGroup.add(topDeck);

    // Side Cooling Louver Vent Fins (InstancedMesh)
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

    for (let k = 0; k < 3; k++) {
      const dial = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.022, 12)),
        k === 0 ? machinedBrassMat : brushedSteelMat,
      );
      dial.rotation.z = Math.PI * 0.5;
      dial.position.set(0.256, 0.14 - k * 0.07, 0.2);
      cameraBodyGroup.add(dial);
    }

    const tallyHousing = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.018, 10)),
      darkGraphiteMat,
    );
    tallyHousing.rotation.x = Math.PI * 0.5;
    tallyHousing.position.set(-0.15, 0.21, 0.485);
    cameraBodyGroup.add(tallyHousing);

    const tallyLed = new THREE.Mesh(
      registerGeo(new THREE.SphereGeometry(0.011, 10, 10)),
      tallyLedMat,
    );
    tallyLed.position.set(-0.15, 0.21, 0.494);
    cameraBodyGroup.add(tallyLed);

    const magBody = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.38, 0.42, 0.28)),
      matteMagnesiumMat,
    );
    magBody.position.set(0, 0.01, -0.62);
    cameraBodyGroup.add(magBody);

    [-0.1, 0.1].forEach((my) => {
      const magHub = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.11, 0.125, 0.055, 18)),
        darkGraphiteMat,
      );
      magHub.rotation.z = Math.PI * 0.5;
      magHub.position.set(-0.21, my * 1.15, -0.62);
      cameraBodyGroup.add(magHub);

      const centerScrew = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.07, 12)),
        machinedBrassMat,
      );
      centerScrew.rotation.z = Math.PI * 0.5;
      centerScrew.position.set(-0.215, my * 1.15, -0.62);
      cameraBodyGroup.add(centerScrew);
    });

    for (let p = 0; p < 4; p++) {
      const bnc = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.036, 10)),
        p < 2 ? brushedSteelMat : machinedBrassMat,
      );
      bnc.rotation.x = Math.PI * 0.5;
      bnc.position.set(-0.12 + p * 0.075, -0.1, -0.77);
      cameraBodyGroup.add(bnc);
    }

    // Ergonomic Top Carry Handle & EVF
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
      registerGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.36, 12)),
      rubberGripMat,
    );
    handleRubber.rotation.x = Math.PI * 0.5;
    handleRubber.position.set(0, 0.17, 0);
    handleGroup.add(handleRubber);

    const evfGroup = new THREE.Group();
    evfGroup.position.set(-0.28, 0.3, 0.12);
    cameraBodyGroup.add(evfGroup);

    const evfArm = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 10)),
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
    const eyecupGeo = registerGeo(new THREE.LatheGeometry(eyecupPoints, 16));
    eyecupGeo.rotateX(-Math.PI * 0.5);
    const eyecupMesh = new THREE.Mesh(eyecupGeo, rubberGripMat);
    eyecupMesh.position.set(-0.02, 0, -0.14);
    evfGroup.add(eyecupMesh);

    // 4. Precision PL-Mount Prime Cine Lens & Diaphragm
    const lensGroup = new THREE.Group();
    lensGroup.position.set(0, 0.02, 0.48);
    cameraBodyGroup.add(lensGroup);

    const plMount = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.225, 0.24, 0.06, 24)),
      brushedSteelMat,
    );
    plMount.rotation.x = Math.PI * 0.5;
    plMount.position.z = 0.03;
    lensGroup.add(plMount);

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
    const barrelGeo = registerGeo(new THREE.LatheGeometry(barrelProfile, 28));
    barrelGeo.rotateX(Math.PI * 0.5);
    const barrelMesh = new THREE.Mesh(barrelGeo, darkGraphiteMat);
    lensGroup.add(barrelMesh);

    const focusRingGroup = new THREE.Group();
    focusRingGroup.position.z = 0.29;
    lensGroup.add(focusRingGroup);

    const focusScaleSleeve = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.242, 0.242, 0.16, 28, 1, true)),
      lensScaleMat,
    );
    focusScaleSleeve.rotation.x = Math.PI * 0.5;
    focusRingGroup.add(focusScaleSleeve);

    const toothCount = 36;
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

    const cineGoldRing = new THREE.Mesh(
      registerGeo(new THREE.TorusGeometry(0.246, 0.008, 8, 28)),
      machinedBrassMat,
    );
    cineGoldRing.position.z = 0.42;
    lensGroup.add(cineGoldRing);

    const deepRearOptic = new THREE.Mesh(
      registerGeo(new THREE.SphereGeometry(0.16, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.35)),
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

    const frontLensGlass = new THREE.Mesh(
      registerGeo(new THREE.SphereGeometry(0.22, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.34)),
      coatedOpticMat,
    );
    frontLensGlass.rotation.x = Math.PI * 0.5;
    frontLensGlass.position.z = 0.41;
    lensGroup.add(frontLensGlass);

    // 5. Follow Focus + Carbon-Fiber Matte Box & French Flag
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
      registerGeo(new THREE.CylinderGeometry(0.065, 0.072, 0.055, 16)),
      followWhiteDiscMat,
    );
    ffDrum.rotation.z = Math.PI * 0.5;
    ffWheelGroup.add(ffDrum);

    const ffKnob = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.05, 16)),
      matteMagnesiumMat,
    );
    ffKnob.rotation.z = Math.PI * 0.5;
    ffKnob.position.x = 0.048;
    ffWheelGroup.add(ffKnob);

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
        bevelThickness: 0.008,
        bevelSize: 0.006,
        bevelSegments: 1,
      }),
    );
    const matteBoxMesh = new THREE.Mesh(matteBoxGeo, carbonMatteMat);
    matteBoxGroup.add(matteBoxMesh);

    [-0.14, 0.14].forEach((kx) => {
      const thumb = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.036, 10)),
        machinedBrassMat,
      );
      thumb.position.set(kx, 0.24, 0.06);
      matteBoxGroup.add(thumb);
    });

    const frenchFlagPivot = new THREE.Group();
    frenchFlagPivot.position.set(0, 0.22, 0.18);
    matteBoxGroup.add(frenchFlagPivot);

    const frenchFlagPlate = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.76, 0.012, 0.22)),
      carbonMatteMat,
    );
    frenchFlagPlate.position.set(0, 0, 0.11);
    frenchFlagPivot.add(frenchFlagPlate);

    // =========================================================================
    // 6. REAL FILMMAKING STUDIO PROPS (CLAPPER SLATE, BOOM MIC, FILM CANISTERS, FRESNEL LAMP)
    // =========================================================================
    // A. Director's / AC Hinged Clapperboard Slate beside front-left track
    const clapperGroup = new THREE.Group();
    clapperGroup.position.set(-1.05, stageY + 0.26, 0.96);
    clapperGroup.rotation.set(-0.22, 0.48, 0.03);
    scene.add(clapperGroup);

    // Equipment Apple-Box Stand Supporting Slate
    const appleBox = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.46, 0.22, 0.3)),
      carbonMatteMat,
    );
    appleBox.position.set(-1.05, stageY + 0.11, 0.96);
    appleBox.rotation.y = 0.48;
    scene.add(appleBox);

    const slateBoard = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.38, 0.26, 0.018)),
      matteMagnesiumMat,
    );
    clapperGroup.add(slateBoard);

    // Subtle matte white film-slate divider rules on board front face
    [0.055, -0.015, -0.075].forEach((ly) => {
      const rule = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(0.33, 0.006, 0.02)),
        followWhiteDiscMat,
      );
      rule.position.y = ly;
      clapperGroup.add(rule);
    });

    // Lower stationary striped clapper stick
    const clapStickLower = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.38, 0.036, 0.022)),
      clapperStripeMat,
    );
    clapStickLower.position.y = 0.148;
    clapperGroup.add(clapStickLower);

    // Hinged upper clapper stick (snaps shut in animation)
    const clapStickPivot = new THREE.Group();
    clapStickPivot.position.set(-0.185, 0.168, 0);
    clapperGroup.add(clapStickPivot);

    const clapStickUpper = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.38, 0.036, 0.022)),
      clapperStripeMat,
    );
    clapStickUpper.position.set(0.185, 0.018, 0);
    clapStickPivot.add(clapStickUpper);

    // B. Brushed Aluminum 65mm/70mm Film Canisters & Lens Case (rear-left)
    const propClusterLeft = new THREE.Group();
    propClusterLeft.position.set(-1.26, stageY, -0.62);
    scene.add(propClusterLeft);

    const flightCase = new THREE.Mesh(
      registerGeo(new THREE.BoxGeometry(0.56, 0.34, 0.42)),
      carbonMatteMat,
    );
    flightCase.position.set(0, 0.17, 0);
    flightCase.rotation.y = 0.28;
    propClusterLeft.add(flightCase);

    const canisterGeo = registerGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.065, 20));
    [0, 1, 2].forEach((ci) => {
      const can = new THREE.Mesh(canisterGeo, aluminumCanisterMat);
      can.position.set(0.06 + (ci % 2) * 0.015, 0.375 + ci * 0.067, -0.02);
      propClusterLeft.add(can);
    });

    // C. Studio C-Stand & Overhead Boom Shotgun Microphone
    const boomStandGroup = new THREE.Group();
    boomStandGroup.position.set(-1.42, stageY, -0.25);
    scene.add(boomStandGroup);

    const standPole = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.022, 0.028, 2.35, 10)),
      brushedSteelMat,
    );
    standPole.position.y = 1.18;
    boomStandGroup.add(standPole);

    const boomArmGroup = new THREE.Group();
    boomArmGroup.position.set(0, 2.28, 0);
    boomArmGroup.rotation.set(0.12, 0.38, -0.24);
    boomStandGroup.add(boomArmGroup);

    const boomPole = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.014, 0.016, 1.55, 10)),
      carbonMatteMat,
    );
    boomPole.rotation.z = Math.PI * 0.5;
    boomPole.position.x = 0.65;
    boomArmGroup.add(boomPole);

    const boomMicBlimp = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.048, 0.044, 0.34, 12)),
      rubberGripMat,
    );
    boomMicBlimp.rotation.z = Math.PI * 0.5;
    boomMicBlimp.position.set(1.42, -0.07, 0);
    boomArmGroup.add(boomMicBlimp);

    // D. Studio Fresnel Cinema Lamp + 4-Leaf Barn Doors (rear-right background)
    const fresnelGroup = new THREE.Group();
    fresnelGroup.position.set(1.62, stageY, -1.28);
    fresnelGroup.rotation.y = -0.78;
    scene.add(fresnelGroup);

    const lampStand = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.022, 0.03, 1.95, 10)),
      darkGraphiteMat,
    );
    lampStand.position.y = 0.98;
    fresnelGroup.add(lampStand);

    const lampHead = new THREE.Group();
    lampHead.position.set(0, 1.92, 0);
    lampHead.rotation.x = 0.32;
    fresnelGroup.add(lampHead);

    const lampCan = new THREE.Mesh(
      registerGeo(new THREE.CylinderGeometry(0.14, 0.15, 0.28, 16)),
      matteMagnesiumMat,
    );
    lampCan.rotation.x = Math.PI * 0.5;
    lampHead.add(lampCan);

    const lampGlowDisc = new THREE.Mesh(
      registerGeo(new THREE.CircleGeometry(0.115, 16)),
      fresnelBulbMat,
    );
    lampGlowDisc.position.z = 0.145;
    lampHead.add(lampGlowDisc);

    // 4-Leaf Barn Doors on Lamp Front
    [
      [0, 0.14, 0.24, 0.14, -0.45, 0],
      [0, -0.14, 0.24, 0.14, 0.45, 0],
      [-0.14, 0, 0.14, 0.24, 0, -0.45],
      [0.14, 0, 0.14, 0.24, 0, 0.45],
    ].forEach(([bx, by, bw, bh, rx, ry]) => {
      const door = new THREE.Mesh(
        registerGeo(new THREE.BoxGeometry(bw, bh, 0.01)),
        carbonMatteMat,
      );
      door.position.set(bx, by, 0.2);
      door.rotation.set(rx, ry, 0);
      lampHead.add(door);
    });

    let pointerX = 0;
    let pointerY = 0;
    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    if (!isMobile) {
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
    }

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

    let rafId = 0;
    let disposed = false;
    let fadeTimer = 0;
    let prevNow = performance.now();
    let animTime = 0;
    let showcaseSec = 0;
    let revealProgress = 0;

    let smoothCamX = -1.72;
    let smoothCamY = 0.06;
    let smoothCamZ = 2.55;
    let smoothLookX = -0.1;
    let smoothLookY = 0.02;
    let smoothLookZ = 0.58;
    let smoothFov = 38;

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
      const dt = Math.min(0.025, rawDt);

      animTime += dt;
      const ready = sceneReadyRef.current;

      const timeCap = ready ? 1.0 : 0.85;
      showcaseSec += dt * (ready ? 1.0 : 0.78);
      const targetProgress = Math.min(timeCap, showcaseSec / minShowcaseSec);
      revealProgress = THREE.MathUtils.damp(revealProgress, targetProgress, ready ? 7.2 : 4.2, dt);
      if (ready && targetProgress >= 0.995 && revealProgress > 0.97) {
        revealProgress = 1.0;
      }

      if (!prefersReducedMotion) {
        const mechT = easeInOutCubic(revealProgress);

        // Dolly car glides smoothly forward along the steel rails with spinning wheels
        const dollyTravel = THREE.MathUtils.lerp(-0.22, 0.16, mechT);
        dollyCarGroup.position.z = dollyTravel;
        const wheelSpin = dollyTravel / 0.062;
        for (let w = 0; w < dollyWheels.length; w++) {
          dollyWheels[w].rotation.x = wheelSpin;
        }

        // Director's Clapperboard stick snaps briskly closed early in the take
        const clapT = easeOutQuart(Math.min(1, revealProgress / 0.28));
        clapStickPivot.rotation.z = THREE.MathUtils.lerp(0.46, 0.0, clapT);

        fluidPanGroup.rotation.y = THREE.MathUtils.lerp(0.24, -0.06, mechT);
        tiltPivotGroup.rotation.x = THREE.MathUtils.lerp(0.05, -0.015, mechT);

        const focusTurn = Math.sin(mechT * Math.PI * 0.92) * 1.15;
        focusRingGroup.rotation.z = focusTurn;
        ffWheelGroup.rotation.x = -focusTurn * 1.6;

        const irisOpen = easeInOutCubic((revealProgress - 0.1) / 0.75);
        const bladeTilt = THREE.MathUtils.lerp(0.26, 0.84, irisOpen);
        for (let b = 0; b < irisBlades.length; b++) {
          irisBlades[b].rotation.z = bladeTilt;
        }

        frenchFlagPivot.rotation.x = THREE.MathUtils.lerp(0.65, 0.24, easeOutQuart(revealProgress));

        const keyAngle = THREE.MathUtils.lerp(-0.65, 0.72, mechT);
        keySweepLight.position.set(Math.sin(keyAngle) * 4.8, 4.4, Math.cos(keyAngle) * 4.2);

        const arcPhase = easeInOutCubic(Math.min(1, revealProgress / 0.88));
        const pushPhase = easeInOutCubic((revealProgress - 0.72) / 0.28);

        const orbitTheta = THREE.MathUtils.lerp(-0.66, 0.76, arcPhase);
        const finalTheta = THREE.MathUtils.lerp(orbitTheta, 0.06, pushPhase);
        const radius = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(2.95, 3.12, Math.sin(arcPhase * Math.PI)),
          1.45,
          pushPhase,
        );

        const targetCamX =
          Math.sin(finalTheta) * radius + pointerX * 0.16 * (1 - pushPhase);
        const targetCamY =
          THREE.MathUtils.lerp(0.04, 0.42, Math.sin(arcPhase * Math.PI)) * (1 - pushPhase) +
          THREE.MathUtils.lerp(0.04, 0.02, pushPhase) -
          pointerY * 0.1 * (1 - pushPhase);
        const targetCamZ =
          0.35 + Math.cos(finalTheta) * radius + pointerX * 0.08 * (1 - pushPhase);

        smoothCamX = THREE.MathUtils.damp(smoothCamX, targetCamX, 6.8, dt);
        smoothCamY = THREE.MathUtils.damp(smoothCamY, targetCamY, 6.8, dt);
        smoothCamZ = THREE.MathUtils.damp(smoothCamZ, targetCamZ, 6.8, dt);

        camera.position.set(smoothCamX, smoothCamY, smoothCamZ);

        const tLookX = THREE.MathUtils.lerp(-0.08, 0.0, pushPhase);
        const tLookY = THREE.MathUtils.lerp(0.02, -0.02, pushPhase);
        const tLookZ = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(0.62, 0.16, Math.sin(arcPhase * Math.PI)),
          0.95 + dollyTravel,
          pushPhase,
        );

        smoothLookX = THREE.MathUtils.damp(smoothLookX, tLookX, 7.2, dt);
        smoothLookY = THREE.MathUtils.damp(smoothLookY, tLookY, 7.2, dt);
        smoothLookZ = THREE.MathUtils.damp(smoothLookZ, tLookZ, 7.2, dt);
        camera.lookAt(smoothLookX, smoothLookY, smoothLookZ);

        const targetFov = THREE.MathUtils.lerp(38, 44, pushPhase);
        if (Math.abs(targetFov - smoothFov) > 0.02) {
          smoothFov = THREE.MathUtils.damp(smoothFov, targetFov, 6.5, dt);
          camera.fov = smoothFov;
          camera.updateProjectionMatrix();
        }
      } else {
        camera.position.set(1.9, 0.28, 2.55);
        camera.lookAt(0, 0.02, 0.35);
      }

      renderer.render(scene, camera);

      if (ready && (revealProgress >= 0.996 || (prefersReducedMotion && animTime > 0.45))) {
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
      if (!isMobile) {
        window.removeEventListener('pointermove', handlePointerMove);
      }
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
      className={`fixed inset-0 z-40 overflow-hidden bg-[#06070a] text-[#F4F1EA] transition-opacity duration-300 ${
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
