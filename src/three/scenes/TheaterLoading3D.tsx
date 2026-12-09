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

// Module-scoped scratch math objects to prevent per-frame GC allocations
const _scratchColorA = new THREE.Color();
const _scratchColorB = new THREE.Color();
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
 * Generates an equirectangular studio reflection texture in <2ms on CPU,
 * giving crisp metallic highlights with zero PMREM shader-compile stall.
 */
function createStudioEnvTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 256);
    bgGrad.addColorStop(0, '#070910');
    bgGrad.addColorStop(0.38, '#171c29');
    bgGrad.addColorStop(0.5, '#2b241c');
    bgGrad.addColorStop(0.62, '#12151f');
    bgGrad.addColorStop(1, '#040508');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 256);

    // Overhead warm softbox key strip
    const topStrip = ctx.createLinearGradient(80, 18, 430, 88);
    topStrip.addColorStop(0, 'rgba(255,244,218,0)');
    topStrip.addColorStop(0.35, 'rgba(255,244,218,0.88)');
    topStrip.addColorStop(0.65, 'rgba(255,234,186,0.92)');
    topStrip.addColorStop(1, 'rgba(255,244,218,0)');
    ctx.fillStyle = topStrip;
    ctx.fillRect(80, 26, 350, 34);

    // Accent rim light horizon band
    const rimGrad = ctx.createRadialGradient(130, 128, 6, 130, 128, 130);
    rimGrad.addColorStop(0, accentHex);
    rimGrad.addColorStop(0.45, 'rgba(212,175,55,0.28)');
    rimGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rimGrad;
    ctx.fillRect(0, 20, 270, 210);

    // Cool sapphire opposing studio fill panel
    const coolGrad = ctx.createRadialGradient(392, 118, 8, 392, 118, 118);
    coolGrad.addColorStop(0, 'rgba(138,184,255,0.68)');
    coolGrad.addColorStop(0.5, 'rgba(72,112,188,0.2)');
    coolGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = coolGrad;
    ctx.fillRect(270, 10, 242, 220);

    // Crisp specular floor reflection gleam
    const floorStrip = ctx.createLinearGradient(0, 152, 512, 152);
    floorStrip.addColorStop(0, 'rgba(229,193,88,0)');
    floorStrip.addColorStop(0.5, 'rgba(245,215,130,0.34)');
    floorStrip.addColorStop(1, 'rgba(229,193,88,0)');
    ctx.fillStyle = floorStrip;
    ctx.fillRect(0, 148, 512, 18);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

function createFloorDialTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = 512;
    const cy = 512;
    ctx.clearRect(0, 0, 1024, 1024);

    // Subtle radial architectural glow
    const bgGlow = ctx.createRadialGradient(cx, cy, 40, cx, cy, 495);
    bgGlow.addColorStop(0, 'rgba(212, 175, 55, 0.14)');
    bgGlow.addColorStop(0.55, 'rgba(212, 175, 55, 0.04)');
    bgGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, 1024, 1024);

    [175, 255, 340, 425, 488].forEach((r, idx) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle =
        idx % 2 === 0 ? 'rgba(229, 193, 88, 0.25)' : 'rgba(255, 255, 255, 0.07)';
      ctx.lineWidth = idx === 3 ? 2.4 : 1.2;
      ctx.stroke();
    });

    for (let deg = 0; deg < 360; deg += 3) {
      const rad = (deg * Math.PI) / 180;
      const isMajor = deg % 30 === 0;
      const isMid = deg % 15 === 0;
      const innerR = isMajor ? 406 : isMid ? 414 : 419;
      const outerR = 427;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * innerR, cy + Math.sin(rad) * innerR);
      ctx.lineTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
      ctx.strokeStyle = isMajor ? accentHex : 'rgba(229, 193, 88, 0.28)';
      ctx.lineWidth = isMajor ? 2.4 : 1;
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBokehSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 250, 232, 1)');
    grad.addColorStop(0.32, 'rgba(242, 210, 130, 0.62)');
    grad.addColorStop(1, 'rgba(242, 210, 130, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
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

    // Single-pass hardware renderer: zero shadow-map overhead and zero transmission FBO pass
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: isSoftwareGl ? 'default' : 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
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

    const safeAccent = /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : '#D4AF37';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040509');
    scene.fog = new THREE.FogExp2('#040509', 0.052);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(-2.55, -0.58, 5.45);

    const studioEnvTex = registerTex(createStudioEnvTexture(safeAccent));
    scene.environment = studioEnvTex;
    scene.environmentIntensity = 1.1;

    const dialTex = registerTex(createFloorDialTexture(safeAccent));
    dialTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const bokehTex = registerTex(createBokehSpriteTexture());

    // Sleek Architectural PBR Materials
    const brushedGoldMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#dfc05c',
        metalness: 0.94,
        roughness: 0.16,
        clearcoat: 0.38,
        clearcoatRoughness: 0.15,
      }),
    );

    const obsidianMetalMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#131722',
        metalness: 0.86,
        roughness: 0.24,
        clearcoat: 0.65,
        clearcoatRoughness: 0.18,
      }),
    );

    const gunmetalMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#2b3242',
        metalness: 0.88,
        roughness: 0.26,
      }),
    );

    const chromeAccentMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: '#d9e0ea',
        metalness: 0.96,
        roughness: 0.12,
      }),
    );

    const accentGlowMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: safeAccent,
        emissive: safeAccent,
        emissiveIntensity: 1.65,
        roughness: 0.18,
        metalness: 0.25,
      }),
    );

    const prismCrystalMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#e8f4ff',
        emissive: safeAccent,
        emissiveIntensity: 0.28,
        metalness: 0.15,
        roughness: 0.04,
        iridescence: 1.0,
        iridescenceIOR: 1.45,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        flatShading: true,
      }),
    );

    const stageFloorMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: '#07090f',
        metalness: 0.52,
        roughness: 0.26,
        clearcoat: 0.85,
        clearcoatRoughness: 0.16,
      }),
    );

    // Three-Point Cinematic Light Rig
    const hemiLight = new THREE.HemisphereLight('#a9c7f8', '#1c150c', 0.55);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff1d4', 2.4);
    keyLight.position.set(4.5, 5.8, 5.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(safeAccent, 2.2);
    rimLight.position.set(-5.2, 2.6, -4.4);
    scene.add(rimLight);

    const coreLight = new THREE.PointLight(safeAccent, 4.2, 12, 1.5);
    coreLight.position.set(0, 0.1, 0.4);
    scene.add(coreLight);

    // =========================================================================
    // 1. ARCHITECTURAL OBSIDIAN & GOLD FLOOR DAIS
    // =========================================================================
    const stageGroup = new THREE.Group();
    stageGroup.position.y = -1.72;
    scene.add(stageGroup);

    const floorMesh = new THREE.Mesh(
      registerGeo(new THREE.CircleGeometry(15, 64)),
      stageFloorMat,
    );
    floorMesh.rotation.x = -Math.PI * 0.5;
    stageGroup.add(floorMesh);

    const dialMesh = new THREE.Mesh(
      registerGeo(new THREE.PlaneGeometry(8.2, 8.2)),
      registerMat(
        new THREE.MeshBasicMaterial({
          map: dialTex,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
    );
    dialMesh.rotation.x = -Math.PI * 0.5;
    dialMesh.position.y = 0.008;
    stageGroup.add(dialMesh);

    // Stepped concentric architectural plinth rings
    const daisSteps = [
      { rTop: 2.38, rBot: 2.52, h: 0.1, y: 0.05, mat: obsidianMetalMat },
      { rTop: 1.98, rBot: 2.12, h: 0.1, y: 0.14, mat: gunmetalMat },
      { rTop: 1.54, rBot: 1.66, h: 0.08, y: 0.22, mat: obsidianMetalMat },
    ];
    daisSteps.forEach((step) => {
      const m = new THREE.Mesh(
        registerGeo(new THREE.CylinderGeometry(step.rTop, step.rBot, step.h, 48)),
        step.mat,
      );
      m.position.y = step.y;
      stageGroup.add(m);
    });

    const horizonGlowRing = new THREE.Mesh(
      registerGeo(new THREE.TorusGeometry(2.44, 0.016, 10, 80)),
      accentGlowMat,
    );
    horizonGlowRing.rotation.x = Math.PI * 0.5;
    horizonGlowRing.position.y = 0.11;
    stageGroup.add(horizonGlowRing);

    // =========================================================================
    // 2. MONUMENTAL KINETIC GOLDEN APERTURE PORTAL (18 SCULPTED TURBINE BLADES)
    // =========================================================================
    const sculptureRoot = new THREE.Group();
    sculptureRoot.position.set(0, 0.16, 0);
    scene.add(sculptureRoot);

    // Heavy Architectural Outer Ring Frame
    const outerFrame = new THREE.Mesh(
      registerGeo(new THREE.TorusGeometry(2.08, 0.095, 18, 84)),
      obsidianMetalMat,
    );
    sculptureRoot.add(outerFrame);

    const innerGoldCollar = new THREE.Mesh(
      registerGeo(new THREE.TorusGeometry(1.92, 0.032, 14, 84)),
      brushedGoldMat,
    );
    innerGoldCollar.position.z = 0.075;
    sculptureRoot.add(innerGoldCollar);

    const rearGoldCollar = new THREE.Mesh(
      registerGeo(new THREE.TorusGeometry(1.92, 0.026, 12, 84)),
      accentGlowMat,
    );
    rearGoldCollar.position.z = -0.075;
    sculptureRoot.add(rearGoldCollar);

    // Instanced Precision Brass Studs around Portal Perimeter
    const studCount = 48;
    const studGeo = registerGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.14, 8));
    const studsInst = new THREE.InstancedMesh(studGeo, chromeAccentMat, studCount);
    for (let i = 0; i < studCount; i++) {
      const a = (i / studCount) * Math.PI * 2;
      _scratchVecA.set(Math.cos(a) * 2.08, Math.sin(a) * 2.08, 0.05);
      _scratchQuat.setFromAxisAngle(_scratchVecB.set(0, 0, 1), a);
      _scratchMat4.compose(_scratchVecA, _scratchQuat, _scratchVecB.set(1, 1, 1));
      studsInst.setMatrixAt(i, _scratchMat4);
    }
    studsInst.instanceMatrix.needsUpdate = true;
    sculptureRoot.add(studsInst);

    // 18 Swept Beveled Turbine Iris Blades radiating inward
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, -0.09);
    bladeShape.lineTo(1.22, -0.14);
    bladeShape.lineTo(1.36, 0.08);
    bladeShape.lineTo(0.18, 0.24);
    bladeShape.closePath();

    const bladeGeo = registerGeo(
      new THREE.ExtrudeGeometry(bladeShape, {
        depth: 0.026,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.008,
        bevelSegments: 2,
      }),
    );

    const bladeCount = 18;
    const bladePivotGroups: THREE.Group[] = [];
    for (let i = 0; i < bladeCount; i++) {
      const angle = (i / bladeCount) * Math.PI * 2;
      const mount = new THREE.Group();
      mount.position.set(Math.cos(angle) * 1.9, Math.sin(angle) * 1.9, (i % 2 === 0 ? 1 : -1) * 0.018);
      mount.rotation.z = angle + Math.PI;

      const hinge = new THREE.Group();
      const mesh = new THREE.Mesh(
        bladeGeo,
        i % 3 === 0 ? brushedGoldMat : gunmetalMat,
      );
      hinge.add(mesh);
      mount.add(hinge);
      sculptureRoot.add(mount);

      bladePivotGroups.push(hinge);
    }

    // =========================================================================
    // 3. COUNTER-PRECESSING GYROSCOPIC ARCS
    // =========================================================================
    const gyroRingA = new THREE.Group();
    const arcGeoA = registerGeo(new THREE.TorusGeometry(1.56, 0.03, 12, 64, Math.PI * 0.78));
    [-0.1, 1.0].forEach((rotOffset, idx) => {
      const arc = new THREE.Mesh(arcGeoA, idx === 0 ? brushedGoldMat : obsidianMetalMat);
      arc.rotation.z = rotOffset * Math.PI;
      gyroRingA.add(arc);
    });
    sculptureRoot.add(gyroRingA);

    const gyroRingB = new THREE.Group();
    const arcGeoB = registerGeo(new THREE.TorusGeometry(1.26, 0.022, 12, 64, Math.PI * 0.82));
    [0.25, 1.25].forEach((rotOffset, idx) => {
      const arc = new THREE.Mesh(arcGeoB, idx === 0 ? accentGlowMat : chromeAccentMat);
      arc.rotation.z = rotOffset * Math.PI;
      gyroRingB.add(arc);
    });
    sculptureRoot.add(gyroRingB);

    // =========================================================================
    // 4. HOVERING IRIDESCENT PRISM CORE + FRESNEL AURA SHELL
    // =========================================================================
    const coreGroup = new THREE.Group();
    sculptureRoot.add(coreGroup);

    const prismCore = new THREE.Mesh(
      registerGeo(new THREE.OctahedronGeometry(0.56, 1)),
      prismCrystalMat,
    );
    coreGroup.add(prismCore);

    const innerSpark = new THREE.Mesh(
      registerGeo(new THREE.OctahedronGeometry(0.24, 0)),
      registerMat(new THREE.MeshBasicMaterial({ color: '#fff8e3' })),
    );
    coreGroup.add(innerSpark);

    const auraUniforms = {
      uColor: { value: _scratchColorA.set(safeAccent).clone() },
      uTime: { value: 0 },
      uBoost: { value: 1.0 },
    };
    const auraMat = registerMat(
      new THREE.ShaderMaterial({
        uniforms: auraUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        vertexShader: /* glsl */ `
          varying vec3 vNorm;
          varying vec3 vView;
          void main() {
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNorm = normalize(normalMatrix * normal);
            vView = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uTime;
          uniform float uBoost;
          varying vec3 vNorm;
          varying vec3 vView;
          void main() {
            float fresnel = pow(1.0 - max(0.0, dot(normalize(vNorm), normalize(vView))), 2.3);
            float pulse = 0.84 + 0.16 * sin(uTime * 3.0);
            gl_FragColor = vec4(uColor * 1.35 + vec3(0.28), fresnel * pulse * 0.72 * uBoost);
          }
        `,
      }),
    );
    const auraSphere = new THREE.Mesh(
      registerGeo(new THREE.SphereGeometry(0.76, 32, 24)),
      auraMat,
    );
    coreGroup.add(auraSphere);

    // =========================================================================
    // 5. THREE SWEEPING LUMINOUS LIGHT-RIBBON HELICES (CatmullRomCurve3)
    // =========================================================================
    const ribbonUniforms = {
      uColorA: { value: _scratchColorA.set(safeAccent).clone() },
      uColorB: { value: _scratchColorB.set('#fff5d6').clone() },
      uTime: { value: 0 },
    };
    const ribbonMat = registerMat(
      new THREE.ShaderMaterial({
        uniforms: ribbonUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            float endFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
            float wave = pow(0.5 + 0.5 * sin(vUv.x * 16.0 - uTime * 3.8), 2.4);
            vec3 col = mix(uColorA, uColorB, wave * 0.8);
            gl_FragColor = vec4(col, endFade * (0.32 + 0.68 * wave));
          }
        `,
      }),
    );

    const ribbonsGroup = new THREE.Group();
    sculptureRoot.add(ribbonsGroup);

    for (let r = 0; r < 3; r++) {
      const baseAngle = (r / 3) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 32; s++) {
        const u = s / 32;
        const theta = baseAngle + u * Math.PI * 2.15;
        const rad = 1.18 + Math.sin(u * Math.PI) * 1.15;
        const zOff = (u - 0.5) * 3.4;
        pts.push(new THREE.Vector3(Math.cos(theta) * rad, Math.sin(theta) * rad, zOff));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = registerGeo(new THREE.TubeGeometry(curve, 84, 0.022, 8, false));
      ribbonsGroup.add(new THREE.Mesh(tubeGeo, ribbonMat));
    }

    // =========================================================================
    // 6. VOLUMETRIC PORTAL LIGHT CONE + 240 BOKEH DUST MOTES
    // =========================================================================
    const beamUniforms = {
      uColor: { value: _scratchColorA.set(safeAccent).clone() },
      uTime: { value: 0 },
      uOpen: { value: 0.25 },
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
          uniform float uTime;
          uniform float uOpen;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewDir;
          void main() {
            float axial = smoothstep(0.0, 0.16, vUv.y) * pow(1.0 - vUv.y, 1.65);
            float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.5);
            float shimmer = 0.88 + 0.12 * sin(vUv.x * 18.85 + uTime * 1.9);
            float alpha = axial * fresnel * shimmer * (0.08 + 0.28 * uOpen);
            gl_FragColor = vec4(uColor * 1.25 + vec3(0.18), alpha);
          }
        `,
      }),
    );

    const beamGeo = registerGeo(new THREE.CylinderGeometry(0.75, 2.55, 7.2, 40, 1, true));
    const beamUv = beamGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < beamUv.count; i++) {
      beamUv.setY(i, 1 - beamUv.getY(i));
    }
    beamGeo.rotateX(Math.PI * 0.5);
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.z = 3.25;
    sculptureRoot.add(beamMesh);

    const moteCount = isSoftwareGl ? 90 : 240;
    const motePositions = new Float32Array(moteCount * 3);
    const moteSeeds = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const z = -2.0 + Math.random() * 7.8;
      const spread = 1.2 + Math.random() * 3.4;
      const theta = Math.random() * Math.PI * 2;
      motePositions[i * 3] = Math.cos(theta) * spread;
      motePositions[i * 3 + 1] = 0.15 + Math.sin(theta) * spread * 0.72;
      motePositions[i * 3 + 2] = z;

      moteSeeds[i * 3] = Math.random() * 100;
      moteSeeds[i * 3 + 1] = 0.35 + Math.random() * 0.65;
      moteSeeds[i * 3 + 2] = motePositions[i * 3 + 1];
    }
    const moteGeo = registerGeo(new THREE.BufferGeometry());
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));

    const moteMat = registerMat(
      new THREE.PointsMaterial({
        map: bokehTex,
        color: '#ffeac0',
        size: 0.085,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    );
    const motesPoints = new THREE.Points(moteGeo, moteMat);
    scene.add(motesPoints);

    // Subtle responsive pointer parallax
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

    // Pre-compile initial shader state cleanly once before animation begins
    renderer.compile(scene, camera);

    // Animation State & Clamped Accumulated Timeline (Immune to frame-1 compile jumps!)
    let rafId = 0;
    let disposed = false;
    let fadeTimer = 0;
    let prevNow = performance.now();
    let animTime = 0;
    let showcaseSec = 0;
    let portalProgress = 0;

    let smoothCamX = -2.55;
    let smoothCamY = -0.58;
    let smoothCamZ = 5.45;
    let smoothLookX = 0.15;
    let smoothLookY = 0.08;
    let smoothRoll = 0.0;
    let smoothFov = 42;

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

      // Clamp delta strictly to <= 22ms so any initial shader compile never causes a visible jump
      const rawDt = Math.max(0.001, (now - prevNow) / 1000);
      prevNow = now;
      const dt = Math.min(0.022, rawDt);

      animTime += dt;
      const ready = sceneReadyRef.current;

      // Pace normalized timeline: smoothly glides toward 0.84 while waiting, then finishes portal dive
      const timeCap = ready ? 1.0 : 0.84;
      showcaseSec += dt * (ready ? 1.0 : 0.72);
      const targetProgress = Math.min(timeCap, showcaseSec / MIN_SHOWCASE_SEC);
      portalProgress = THREE.MathUtils.damp(portalProgress, targetProgress, ready ? 5.8 : 3.6, dt);
      if (ready && targetProgress >= 0.995 && portalProgress > 0.98) {
        portalProgress = 1.0;
      }

      if (!prefersReducedMotion) {
        // Gentle harmonic turbine wave + expanding portal iris bloom
        const openEase = easeInOutCubic((portalProgress - 0.12) / 0.82);
        for (let i = 0; i < bladeCount; i++) {
          const wave = Math.sin(animTime * 2.1 - (i / bladeCount) * Math.PI * 2) * 0.045;
          const baseTilt = THREE.MathUtils.lerp(0.28, 1.38, openEase);
          bladePivotGroups[i].rotation.z = baseTilt + wave * (1 - openEase * 0.75);
        }

        // Smooth continuous counter-rotation of outer ring + gyroscopic arcs
        sculptureRoot.rotation.z = animTime * 0.08;
        gyroRingA.rotation.x = Math.sin(animTime * 0.55) * 0.34 * (1 - openEase * 0.85);
        gyroRingA.rotation.y = animTime * 0.42;
        gyroRingB.rotation.x = Math.cos(animTime * 0.48) * 0.42 * (1 - openEase * 0.85);
        gyroRingB.rotation.y = -animTime * 0.58;

        // Prism diamond hovers & rotates smoothly, parting gracefully right before camera passes through
        const diveT = easeInOutCubic((portalProgress - 0.74) / 0.26);
        coreGroup.rotation.y = animTime * 0.75;
        coreGroup.rotation.x = Math.sin(animTime * 0.9) * 0.22;
        const prismScale = THREE.MathUtils.lerp(1.0, 0.08, diveT);
        coreGroup.scale.setScalar(prismScale);
        coreGroup.position.y = Math.sin(animTime * 1.4) * 0.07 + diveT * 0.45;

        // Flowing golden ribbon helices rotate slowly in depth
        ribbonsGroup.rotation.z = -animTime * 0.28;

        // Shader uniforms & core luminescence
        ribbonUniforms.uTime.value = animTime;
        auraUniforms.uTime.value = animTime;
        auraUniforms.uBoost.value = 0.8 + openEase * 0.65;
        beamUniforms.uTime.value = animTime;
        beamUniforms.uOpen.value = 0.25 + openEase * 0.85;
        coreLight.intensity = 3.2 + openEase * 3.4;

        // Floating bokeh dust shimmer
        const posAttr = moteGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < moteCount; i++) {
          const seed = moteSeeds[i * 3];
          const spd = moteSeeds[i * 3 + 1];
          const baseY = moteSeeds[i * 3 + 2];
          posAttr.setY(i, baseY + Math.sin(animTime * spd + seed) * 0.09);
        }
        posAttr.needsUpdate = true;

        // =====================================================================
        // SWEEPING LOW-ANGLE CRANE ARC -> PORTAL PUSH-THROUGH CAMERA
        // =====================================================================
        const sweepT = easeOutQuart(Math.min(1, portalProgress / 0.85));
        const orbitAngle = THREE.MathUtils.lerp(-0.48, 0.0, sweepT);
        const orbitRadius = THREE.MathUtils.lerp(6.0, 3.85, sweepT);

        // Arc crests softly mid-glide then glides straight through center aperture z = -1.1
        const craneArcY =
          Math.sin(sweepT * Math.PI) * 0.68 +
          THREE.MathUtils.lerp(-0.62, 0.16, sweepT);

        const targetX =
          Math.sin(orbitAngle) * orbitRadius +
          pointerX * 0.24 * (1 - diveT);
        const targetY =
          craneArcY - pointerY * 0.16 * (1 - diveT);
        const targetZ = THREE.MathUtils.lerp(
          Math.cos(orbitAngle) * orbitRadius,
          -1.15,
          diveT,
        );

        smoothCamX = THREE.MathUtils.damp(smoothCamX, targetX, 6.2, dt);
        smoothCamY = THREE.MathUtils.damp(smoothCamY, targetY, 6.2, dt);
        smoothCamZ = THREE.MathUtils.damp(smoothCamZ, targetZ, 6.2, dt);

        camera.position.set(smoothCamX, smoothCamY, smoothCamZ);

        // Subtle banked cinema roll during arc sweep, leveling smoothly to 0 on entry
        const targetRoll = Math.sin(sweepT * Math.PI) * -0.055 * (1 - diveT);
        smoothRoll = THREE.MathUtils.damp(smoothRoll, targetRoll, 5.5, dt);

        const targetLookX = THREE.MathUtils.lerp(0.14, 0, sweepT);
        const targetLookY = THREE.MathUtils.lerp(0.08, 0.16, sweepT);
        smoothLookX = THREE.MathUtils.damp(smoothLookX, targetLookX, 6.0, dt);
        smoothLookY = THREE.MathUtils.damp(smoothLookY, targetLookY, 6.0, dt);

        camera.lookAt(smoothLookX, smoothLookY, THREE.MathUtils.lerp(0, -3.5, diveT));
        camera.rotateZ(smoothRoll);

        // Dynamic cinema lens FOV breath: 42° wide hero -> 55° portal push-through
        const targetFov = THREE.MathUtils.lerp(42, 55, easeInOutCubic(portalProgress));
        if (Math.abs(targetFov - smoothFov) > 0.02) {
          smoothFov = THREE.MathUtils.damp(smoothFov, targetFov, 5.5, dt);
          camera.fov = smoothFov;
          camera.updateProjectionMatrix();
        }
      } else {
        camera.position.set(0, 0.12, 4.9);
        camera.lookAt(0, 0.16, 0);
      }

      renderer.render(scene, camera);

      if (ready && (portalProgress >= 0.996 || (prefersReducedMotion && animTime > 0.6))) {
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
      className={`fixed inset-0 z-40 overflow-hidden bg-[#040509] text-[#F4F1EA] transition-opacity duration-500 ${
        isFadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      aria-live="polite"
    >
      {/* 3D WebGL Aperture Showcase Stage */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Subtle Bottom Vignette for Clean Legibility (Zero Backdrop-Blur) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(4,5,9,0) 40%, rgba(4,5,9,0.72) 100%)',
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
