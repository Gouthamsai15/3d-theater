import * as THREE from 'three';
import { TheaterConfiguration } from '../../types/cinema';

export interface CinemaEnvironmentResult {
  envScene: THREE.Scene;
  dispose: () => void;
}

/**
 * Builds a procedural, theater-matched HDR-style studio reflection environment
 * for PMREMGenerator.fromScene(). Replaces Three.js's generic bright white
 * RoomEnvironment so brass, brushed aluminum, titanium, glass, and satin leather
 * catch authentic warm/cool overhead coves, side sconces, dark floor absorption,
 * and subtle forward screen glow tailored to each auditorium's exact palette.
 */
export function buildCinemaEnvironmentScene(config: TheaterConfiguration): CinemaEnvironmentResult {
  const envScene = new THREE.Scene();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const track = <G extends THREE.BufferGeometry, M extends THREE.Material>(
    geo: G,
    mat: M,
  ): THREE.Mesh<G, M> => {
    geometries.push(geo);
    materials.push(mat);
    return new THREE.Mesh(geo, mat);
  };

  const makeGlowMat = (color: THREE.ColorRepresentation, intensity: number): THREE.MeshBasicMaterial => {
    const c = new THREE.Color(color).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
    return mat;
  };

  const isBeach = config.environmentProfile.architectureStyle === 'beach';
  const isBio = config.theaterId === 'beach_bioluminescent';
  const { lightingProfile, environmentProfile } = config;

  if (isBeach) {
    // Open-air twilight / moonlit dome for natural outdoor metal/wood reflections
    const skyGeo = new THREE.SphereGeometry(28, 24, 16);
    const skyMat = makeGlowMat(isBio ? '#07142e' : '#182442', isBio ? 0.95 : 1.05);
    const sky = track(skyGeo, skyMat);
    sky.material.side = THREE.BackSide;
    envScene.add(sky);

    // Horizon warm/cool band
    const horizonGeo = new THREE.CylinderGeometry(24, 24, 6.5, 24, 1, true);
    const horizonMat = makeGlowMat(isBio ? '#0d3b66' : '#c86a3a', isBio ? 0.85 : 1.15);
    const horizon = track(horizonGeo, horizonMat);
    horizon.position.set(0, -1.5, 0);
    envScene.add(horizon);

    // Lunar / twilight softbox highlight for crisp glints on brass & aluminum fixtures
    const moonGeo = new THREE.CircleGeometry(3.2, 20);
    const moonMat = makeGlowMat(isBio ? '#b8d8ff' : '#ffd2a1', isBio ? 4.2 : 3.2);
    const moon = track(moonGeo, moonMat);
    moon.position.set(-10, 11, -18);
    moon.lookAt(0, 0, 0);
    envScene.add(moon);

    // Lower ocean / sand bounce card
    const groundGeo = new THREE.PlaneGeometry(46, 46);
    const groundMat = makeGlowMat(isBio ? '#0891b2' : '#4a3d2d', isBio ? 0.65 : 0.42);
    const ground = track(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -6.5, 0);
    envScene.add(ground);
  } else {
    // Enclosed architectural auditorium reflection box
    const roomW = 18;
    const roomH = 9.5;
    const roomD = 26;

    const shellGeo = new THREE.BoxGeometry(roomW, roomH, roomD);
    const ceilingCol = new THREE.Color(lightingProfile.ceilingColor).lerp(new THREE.Color('#090b10'), 0.72);
    const shellMat = new THREE.MeshBasicMaterial({
      color: ceilingCol,
      side: THREE.BackSide,
    });
    const shell = track(shellGeo, shellMat);
    envScene.add(shell);

    // Sound-absorbing dark carpet floor plane so downward normals stay grounded & rich
    const floorGeo = new THREE.PlaneGeometry(roomW - 0.2, roomD - 0.2);
    const floorCol = new THREE.Color(environmentProfile.carpetColor).lerp(new THREE.Color('#06070a'), 0.55);
    const floorMat = makeGlowMat(floorCol, 0.35);
    const floor = track(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -roomH / 2 + 0.08, 0);
    envScene.add(floor);

    // Primary twin ceiling architectural cove strips (longitudinal softboxes)
    const wallTint = new THREE.Color(lightingProfile.wallColor);
    const accentTint = new THREE.Color(lightingProfile.accentColor);
    const stepTint = new THREE.Color(lightingProfile.stepLightColor);
    const coveColor = wallTint.clone().lerp(new THREE.Color('#fff4e4'), 0.38);

    const coveOffsetsX = [-4.6, 4.6];
    const coveGeo = new THREE.PlaneGeometry(1.15, roomD * 0.72);
    for (let i = 0; i < coveOffsetsX.length; i++) {
      const stripMat = makeGlowMat(coveColor, 2.85);
      const strip = track(coveGeo, stripMat);
      strip.rotation.x = Math.PI / 2;
      strip.position.set(coveOffsetsX[i], roomH / 2 - 0.14, 0.5);
      envScene.add(strip);
    }

    // Center skylight / coffer bounce panel (gives top curves of brass/leather a continuous satin sheen)
    const centerPanelGeo = new THREE.PlaneGeometry(3.8, roomD * 0.52);
    const centerPanelMat = makeGlowMat(
      wallTint.clone().lerp(accentTint, 0.22).lerp(new THREE.Color('#e8e4ec'), 0.35),
      1.35,
    );
    const centerPanel = track(centerPanelGeo, centerPanelMat);
    centerPanel.rotation.x = Math.PI / 2;
    centerPanel.position.set(0, roomH / 2 - 0.12, -0.5);
    envScene.add(centerPanel);

    // Subtle lateral wall sconce light cards for authentic horizontal glints along handrails & armrests
    const sconceGeo = new THREE.PlaneGeometry(0.45, 2.6);
    const sconceZ = [-7.8, -2.6, 2.6, 7.8];
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < sconceZ.length; i++) {
        const sColor = i % 2 === 0 ? accentTint : stepTint.clone().lerp(wallTint, 0.45);
        const sconceMat = makeGlowMat(sColor, 1.95);
        const sconce = track(sconceGeo, sconceMat);
        sconce.position.set(side * (roomW / 2 - 0.14), -0.35, sconceZ[i]);
        sconce.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        envScene.add(sconce);
      }
    }

    // Soft forward screen-face bounce panel (subtle cool cinema luminance reflected in brass, glass & leather)
    const screenCardGeo = new THREE.PlaneGeometry(11.6, 4.9);
    const screenCardMat = makeGlowMat('#b9d4f7', 1.15);
    const screenCard = track(screenCardGeo, screenCardMat);
    screenCard.position.set(0, 0.35, -roomD / 2 + 0.18);
    envScene.add(screenCard);

    // Faint projection booth rear window glint
    const boothCardGeo = new THREE.PlaneGeometry(3.4, 1.0);
    const boothCardMat = makeGlowMat('#d9ecff', 1.65);
    const boothCard = track(boothCardGeo, boothCardMat);
    boothCard.position.set(0, 2.1, roomD / 2 - 0.18);
    boothCard.rotation.y = Math.PI;
    envScene.add(boothCard);
  }

  return {
    envScene,
    dispose: () => {
      // Deduplicate shared geometries in case reused across meshes
      const seenGeo = new Set<THREE.BufferGeometry>();
      for (const g of geometries) {
        if (!seenGeo.has(g)) {
          seenGeo.add(g);
          g.dispose();
        }
      }
      for (const m of materials) {
        m.dispose();
      }
    },
  };
}
