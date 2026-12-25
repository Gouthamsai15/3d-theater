import * as THREE from 'three';
import { EnvironmentProfile, SideLightStyle } from '../../types/cinema';

export interface AuditoriumTextureSet {
  carpetMap: THREE.CanvasTexture;
  carpetBumpMap: THREE.CanvasTexture;
  carpetNormalMap: THREE.DataTexture;
  carpetRoughnessMap: THREE.DataTexture;
  wallMap: THREE.CanvasTexture;
  wallBumpMap: THREE.CanvasTexture;
  wallNormalMap: THREE.DataTexture;
  wallRoughnessMap: THREE.DataTexture;
  exitSignMap: THREE.CanvasTexture;
  standbyScreenMap: THREE.CanvasTexture;
  speakerGrilleMap: THREE.CanvasTexture;
  curtainMap: THREE.CanvasTexture;
  posterMap: THREE.CanvasTexture;
  entranceSignMap: THREE.CanvasTexture;
  sconceWashMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface BrushedMetalTextureSet {
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

export interface SeatUpholsteryTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

export function createCarpetTexture(
  env: EnvironmentProfile,
  sideLightStyle?: SideLightStyle,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = env.carpetColor;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = env.carpetAccentColor;
  ctx.fillStyle = env.carpetAccentColor;

  if (sideLightStyle === 'art_deco_navy_sunburst') {
    // Dark patterned acoustic carpeting with subtle warm bronze & crimson geometric Deco arches
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2.2;
    for (let y = 0; y < 512; y += 64) {
      for (let x = 0; x < 512; x += 64) {
        ctx.strokeStyle = env.carpetAccentColor;
        [14, 24, 34].forEach((r) => {
          ctx.beginPath();
          ctx.arc(x + 32, y + 64, r, Math.PI, Math.PI * 2);
          ctx.stroke();
        });
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.28)';
        ctx.beginPath();
        ctx.moveTo(x + 32, y + 8);
        ctx.lineTo(x + 56, y + 32);
        ctx.lineTo(x + 32, y + 56);
        ctx.lineTo(x + 8, y + 32);
        ctx.closePath();
        ctx.stroke();
      }
    }
  } else if (sideLightStyle === 'modern_charcoal_navy_diagonal') {
    // Dark low-pile commercial multiplex carpet with subtle charcoal & midnight woven micro-stripes
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 1.2;
    for (let y = 0; y < 512; y += 24) {
      ctx.strokeStyle = y % 48 === 0 ? env.carpetAccentColor : '#161922';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.14;
    for (let x = 0; x < 512; x += 32) {
      ctx.fillStyle = (x / 32) % 2 === 0 ? '#181c26' : '#12151d';
      ctx.fillRect(x, 0, 14, 512);
    }
  } else if (sideLightStyle === 'volcanic_copper_ribbons') {
    // Deep-pile dark woven-pattern acoustic carpet (deep basalt charcoal with crisp basketweave threads & subtle bronze undertones)
    ctx.fillStyle = '#0f1116';
    ctx.fillRect(0, 0, 512, 512);

    const tile = 32;
    for (let y = 0; y < 512; y += tile) {
      for (let x = 0; x < 512; x += tile) {
        const horiz = ((x / tile) + (y / tile)) % 2 === 0;
        ctx.fillStyle = horiz ? '#181b22' : '#12151b';
        ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
        ctx.strokeStyle = horiz ? '#26211e' : '#1e222b';
        ctx.lineWidth = 2;
        for (let k = 6; k < tile - 4; k += 6) {
          ctx.beginPath();
          if (horiz) {
            ctx.moveTo(x + 3, y + k);
            ctx.lineTo(x + tile - 3, y + k);
          } else {
            ctx.moveTo(x + k, y + 3);
            ctx.lineTo(x + k, y + tile - 3);
          }
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'private_volcanic_copper_ribbons') {
    // Custom hand-tufted espresso-and-taupe wool acoustic carpet (Walnut Reserve Salon)
    ctx.fillStyle = '#1c1614';
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 11000; i++) {
      const px = (i * 83 + (i % 19) * 17) % 512;
      const py = (i * 149 + (i % 13) * 23) % 512;
      const len = 3 + (i % 4);
      ctx.fillStyle =
        i % 5 === 0
          ? 'rgba(138, 118, 102, 0.32)'
          : i % 3 === 0
            ? 'rgba(84, 68, 57, 0.38)'
            : 'rgba(18, 13, 11, 0.42)';
      if (i % 2 === 0) {
        ctx.fillRect(px, py, len, 1.8);
      } else {
        ctx.fillRect(px, py, 1.8, len);
      }
    }

    // Refined hand-tufted taupe wool geometric border & tonal bands
    ctx.strokeStyle = 'rgba(138, 118, 102, 0.28)';
    ctx.lineWidth = 3;
    for (let y = 0; y < 512; y += 128) {
      ctx.strokeRect(10, y + 10, 492, 108);
    }
    ctx.strokeStyle = 'rgba(201, 168, 97, 0.08)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x < 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'champagne_fluted_oak_alcoves') {
    // Thick hand-tufted charcoal wool rug with rich heather wool pile flecks & subtle tonal weave
    ctx.fillStyle = '#1b1e24';
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 9500; i++) {
      const px = (i * 89 + (i % 17) * 13) % 512;
      const py = (i * 137 + (i % 11) * 23) % 512;
      const len = 3 + (i % 4);
      ctx.fillStyle =
        i % 7 === 0
          ? 'rgba(155, 158, 166, 0.22)'
          : i % 3 === 0
            ? 'rgba(72, 76, 86, 0.34)'
            : 'rgba(14, 16, 20, 0.38)';
      if (i % 2 === 0) {
        ctx.fillRect(px, py, len, 1.8);
      } else {
        ctx.fillRect(px, py, 1.8, len);
      }
    }

    ctx.strokeStyle = 'rgba(210, 195, 165, 0.08)';
    ctx.lineWidth = 1.5;
    for (let y = 0; y < 512; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'screenx_panoramic_walls' || sideLightStyle === 'screenx_silver_baffles') {
    // Deep obsidian acoustic broadloom carpet with fine woven charcoal broadloom micro-tufts
    ctx.fillStyle = '#07090d';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 12000; i++) {
      const px = (i * 89 + (i % 19) * 11) % 512;
      const py = (i * 139 + (i % 17) * 17) % 512;
      ctx.fillStyle =
        i % 5 === 0
          ? 'rgba(38, 46, 58, 0.24)'
          : i % 2 === 0
            ? 'rgba(18, 22, 30, 0.35)'
            : 'rgba(3, 4, 7, 0.45)';
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'ice_faceted_cyan') {
    // Dark geometric micro-patterned acoustic carpet (Flagship)
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(0, 0, 512, 512);
    const step = 32;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        const alt = ((x / step) + (y / step)) % 2 === 0;
        ctx.fillStyle = alt ? '#131722' : '#0e1118';
        ctx.beginPath();
        ctx.moveTo(x + step * 0.5, y + 3);
        ctx.lineTo(x + step - 3, y + step * 0.5);
        ctx.lineTo(x + step * 0.5, y + step - 3);
        ctx.lineTo(x + 3, y + step * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'ice_faceted_cobalt') {
    // Custom woven bronze-and-charcoal acoustic carpet (Cobalt Grand)
    ctx.fillStyle = '#111216';
    ctx.fillRect(0, 0, 512, 512);
    const tile = 32;
    for (let y = 0; y < 512; y += tile) {
      for (let x = 0; x < 512; x += tile) {
        const horiz = ((x / tile) + (y / tile)) % 2 === 0;
        ctx.fillStyle = horiz ? '#1a1715' : '#141519';
        ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
        ctx.strokeStyle = horiz ? 'rgba(138, 99, 58, 0.34)' : 'rgba(62, 56, 52, 0.36)';
        ctx.lineWidth = 2;
        for (let k = 5; k < tile - 3; k += 6) {
          ctx.beginPath();
          if (horiz) {
            ctx.moveTo(x + 2, y + k);
            ctx.lineTo(x + tile - 2, y + k);
          } else {
            ctx.moveTo(x + k, y + 2);
            ctx.lineTo(x + k, y + tile - 2);
          }
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'ice_faceted_amber') {
    // Dark lichen-textured woven acoustic carpet (Obsidian Amber)
    ctx.fillStyle = '#0d0f12';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6500; i++) {
      const px = (i * 83 + (i % 19) * 17) % 512;
      const py = (i * 149 + (i % 11) * 23) % 512;
      const sz = i % 7 === 0 ? 4 : 2.5;
      ctx.fillStyle =
        i % 9 === 0
          ? 'rgba(42, 62, 52, 0.34)'
          : i % 3 === 0
            ? 'rgba(30, 36, 38, 0.4)'
            : 'rgba(10, 12, 14, 0.46)';
      ctx.fillRect(px, py, sz, sz * 0.7);
    }
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.05)';
    ctx.lineWidth = 1.2;
    for (let y = 0; y < 512; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'imax_cobalt_wave') {
    // Dark geometric-patterned acoustic carpet for IMAX Cobalt Horizon
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 2.0;
    const step = 64;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        const isAlt = ((x / step) + (y / step)) % 2 === 0;
        ctx.fillStyle = isAlt ? '#131926' : '#0f131c';
        ctx.beginPath();
        ctx.moveTo(x + step * 0.5, y + 4);
        ctx.lineTo(x + step - 4, y + step * 0.5);
        ctx.lineTo(x + step * 0.5, y + step - 4);
        ctx.lineTo(x + 4, y + step * 0.5);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = isAlt ? env.carpetAccentColor : '#1f283b';
        ctx.stroke();

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + step * 0.5, y + step * 0.5);
        ctx.lineTo(x + step, y);
        ctx.stroke();
        ctx.lineWidth = 2.0;
      }
    }
  } else if (sideLightStyle === 'obsidian_slat_grazers') {
    // Clean dark architectural geometric patterned acoustic carpet for Dolby Obsidian Reference
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 1.6;
    const step = 64;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        const isAlt = ((x / step) + (y / step)) % 2 === 0;
        ctx.fillStyle = isAlt ? '#141720' : '#0f1218';
        ctx.beginPath();
        ctx.moveTo(x + step * 0.5, y + 6);
        ctx.lineTo(x + step - 6, y + step * 0.5);
        ctx.lineTo(x + step * 0.5, y + step - 6);
        ctx.lineTo(x + 6, y + step * 0.5);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = isAlt ? '#1f2636' : '#181c26';
        ctx.stroke();

        ctx.strokeStyle = 'rgba(96, 165, 250, 0.08)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(x + 8, y + 8);
        ctx.lineTo(x + step - 8, y + step - 8);
        ctx.stroke();
        ctx.lineWidth = 1.6;
      }
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'cobalt_veil_laser_recess') {
    const isGreenGrey650 = env.wallMaterialColor === '#1a1e24';
    // Deep matte-obsidian / charcoal-grey low-pile architectural carpet
    ctx.fillStyle = isGreenGrey650 ? '#0b0d10' : '#09090c';
    ctx.fillRect(0, 0, 512, 512);
    ctx.globalAlpha = 0.2;
    ctx.lineWidth = 1.0;
    for (let y = 0; y < 512; y += 8) {
      ctx.strokeStyle = y % 16 === 0 ? (isGreenGrey650 ? '#181c22' : '#181412') : '#050507';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.12;
    for (let x = 0; x < 512; x += 16) {
      ctx.fillStyle = (x / 16) % 2 === 0 ? (isGreenGrey650 ? '#161b1e' : '#151218') : '#08080b';
      ctx.fillRect(x, 0, 6, 512);
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'telugu_kakatiya_dolby') {
    // Rich dark slate-charcoal architectural wool broadloom carpet matching muted cinema terrace floors
    ctx.fillStyle = '#181619';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(255, 232, 200, 0.024)' : 'rgba(6, 5, 8, 0.24)';
      ctx.fillRect(0, y, 512, 1.5);
    }
    for (let x = 0; x < 512; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? 'rgba(255, 224, 185, 0.016)' : 'rgba(0, 0, 0, 0.16)';
      ctx.fillRect(x, 0, 1.5, 512);
    }
    for (let i = 0; i < 6500; i++) {
      const px = (i * 83 + (i % 17) * 11) % 512;
      const py = (i * 139 + (i % 13) * 19) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 230, 195, 0.02)' : 'rgba(0, 0, 0, 0.34)';
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'deccan_basalt_monsoon') {
    // Dark charcoal-slate broadloom acoustic carpet matching the matte slate floor apron
    ctx.fillStyle = '#12171b';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(30, 52, 46, 0.06)' : 'rgba(5, 7, 9, 0.24)';
      ctx.fillRect(0, y, 512, 1.5);
    }
    for (let x = 0; x < 512; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? 'rgba(138, 108, 70, 0.025)' : 'rgba(0, 0, 0, 0.18)';
      ctx.fillRect(x, 0, 1.5, 512);
    }
    for (let i = 0; i < 6200; i++) {
      const px = (i * 79 + (i % 19) * 13) % 512;
      const py = (i * 131 + (i % 11) * 17) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(42, 68, 60, 0.045)' : 'rgba(0, 0, 0, 0.3)';
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'diagonal_parabolic_ribs') {
    // Clean dark low-pile acoustic theater carpet with ultra-subtle matte weave
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 1.0;
    for (let y = 0; y < 512; y += 6) {
      ctx.strokeStyle = y % 12 === 0 ? '#16181f' : '#090a0e';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.08;
    for (let x = 0; x < 512; x += 12) {
      ctx.fillStyle = (x / 12) % 2 === 0 ? '#14171e' : '#0a0b0f';
      ctx.fillRect(x, 0, 5, 512);
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'imax_wood_qrd_400') {
    // Polished dark charcoal architectural concrete floor with subtle trowel clouds & control-joint grid
    ctx.fillStyle = '#121418';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4800; i++) {
      const px = (i * 97 + (i % 13) * 19) % 512;
      const py = (i * 151 + (i % 11) * 23) % 512;
      const r = 1.2 + (i % 5) * 0.6;
      ctx.fillStyle =
        i % 7 === 0
          ? 'rgba(42, 46, 54, 0.28)'
          : i % 3 === 0
            ? 'rgba(26, 29, 34, 0.34)'
            : 'rgba(10, 11, 14, 0.42)';
      ctx.fillRect(px, py, r, r);
    }
    ctx.strokeStyle = 'rgba(6, 7, 10, 0.65)';
    ctx.lineWidth = 2;
    for (let g = 0; g <= 512; g += 128) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, g);
      ctx.lineTo(512, g);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'aurora_ribbon_waves') {
    // Dark low-pile geometric-patterned acoustic carpet for IMAX Polar Aurora
    ctx.globalAlpha = 0.36;
    ctx.lineWidth = 1.6;
    const step = 64;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        const isAlt = ((x / step) + (y / step)) % 2 === 0;
        ctx.fillStyle = isAlt ? '#151b28' : '#0f131c';
        ctx.beginPath();
        ctx.moveTo(x + step * 0.5, y + 5);
        ctx.lineTo(x + step - 5, y + step * 0.5);
        ctx.lineTo(x + step * 0.5, y + step - 5);
        ctx.lineTo(x + 5, y + step * 0.5);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = isAlt ? '#202b40' : '#182030';
        ctx.stroke();

        ctx.strokeStyle = 'rgba(147, 197, 253, 0.1)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(x + 12, y + 12);
        ctx.lineTo(x + step - 12, y + step - 12);
        ctx.stroke();
        ctx.lineWidth = 1.6;
      }
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'horizon_tier_strips') {
    // Dark low-pile striped acoustic carpet for IMAX Obsidian Amber
    ctx.globalAlpha = 0.28;
    for (let x = 0; x < 512; x += 24) {
      ctx.fillStyle = (x / 24) % 2 === 0 ? '#141920' : '#0c1216';
      ctx.fillRect(x, 0, 12, 512);
    }
    ctx.globalAlpha = 0.2;
    ctx.lineWidth = 1.0;
    for (let x = 0; x < 512; x += 48) {
      ctx.strokeStyle = '#1b353e';
      ctx.beginPath();
      ctx.moveTo(x + 6, 0);
      ctx.lineTo(x + 6, 512);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.12;
    for (let y = 0; y < 512; y += 8) {
      ctx.strokeStyle = '#090b0f';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'imax_tree_of_life') {
    // Deep charcoal-espresso low-pile carpet with subtle warm sandstone-taupe woven geometric bands
    ctx.fillStyle = '#151517';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const px = (i * 89 + (i % 17) * 11) % 512;
      const py = (i * 139 + (i % 13) * 19) % 512;
      ctx.fillStyle =
        i % 5 === 0
          ? 'rgba(72, 63, 52, 0.28)'
          : i % 2 === 0
            ? 'rgba(30, 29, 32, 0.42)'
            : 'rgba(10, 10, 12, 0.48)';
      ctx.fillRect(px, py, 2.5, 2.5);
    }
    ctx.globalAlpha = 0.26;
    ctx.strokeStyle = '#4a4035';
    ctx.lineWidth = 10;
    for (let y = 32; y < 512; y += 96) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(160, y - 16, 352, y + 16, 512, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'thunder_emerald_waves') {
    // Dark speckled rubberized acoustic flooring (matte charcoal rubber base + fine mineral speckles)
    ctx.fillStyle = '#0e1014';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle seamless rubber floor tile joints
    ctx.strokeStyle = '#15181f';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 256) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Fine mineral rubber speckles across surface
    for (let i = 0; i < 4200; i++) {
      const px = (i * 97 + (i % 13) * 19) % 512;
      const py = (i * 151 + (i % 7) * 29) % 512;
      const sz = i % 9 === 0 ? 2.4 : 1.5;
      ctx.fillStyle =
        i % 7 === 0
          ? 'rgba(180, 190, 204, 0.28)'
          : i % 3 === 0
            ? 'rgba(120, 130, 145, 0.22)'
            : 'rgba(55, 62, 74, 0.24)';
      ctx.fillRect(px, py, sz, sz);
    }
    ctx.globalAlpha = 1;
  } else if (
    sideLightStyle === 'crimson_velocity_4dx' ||
    sideLightStyle === 'arctic_parametric_fins' ||
    sideLightStyle === 'exoskeleton_crimson_matrix_4dx' ||
    sideLightStyle === 'kinetic_slate_baffles_4dx'
  ) {
    // Dark non-slip waterproof acoustic flooring: rubberized matte carbon deck with subtle diamond-tread & waterproof tile seams
    ctx.fillStyle = '#0c0d11';
    ctx.fillRect(0, 0, 512, 512);

    // Waterproof modular acoustic deck tiles
    ctx.strokeStyle = '#181b22';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Subtle non-slip industrial rubber tread lugs
    ctx.globalAlpha = 0.32;
    for (let y = 8; y < 512; y += 24) {
      for (let x = 8; x < 512; x += 24) {
        const alt = ((x + y) / 24) % 2 === 0;
        ctx.fillStyle = alt ? '#1c2028' : '#14171d';
        ctx.save();
        ctx.translate(x + 4, y + 4);
        ctx.rotate(alt ? Math.PI / 4 : -Math.PI / 4);
        ctx.fillRect(-5, -1.6, 10, 3.2);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'indian_mandap_jali') {
    // Deep crimson-espresso royal woven carpet with muted antiqued-gold diamond rosettes
    ctx.fillStyle = '#12080a';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(148, 116, 59, 0.18)';
    ctx.lineWidth = 2;
    for (let y = 0; y < 512; y += 64) {
      for (let x = 0; x < 512; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x + 32, y + 8);
        ctx.lineTo(x + 56, y + 32);
        ctx.lineTo(x + 32, y + 56);
        ctx.lineTo(x + 8, y + 32);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = 'rgba(99, 17, 28, 0.4)';
        ctx.beginPath();
        ctx.arc(x + 32, y + 32, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (sideLightStyle === 'sovereign_wave_mandap') {
    // Dead-matte deep midnight-obsidian wool carpet with subtle charcoal/burgundy/moss weave (zero metallic shine)
    ctx.fillStyle = '#0d0f14';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const px = (i * 89 + (i % 19) * 11) % 512;
      const py = (i * 139 + (i % 17) * 17) % 512;
      ctx.fillStyle =
        i % 7 === 0
          ? 'rgba(38, 42, 52, 0.22)'
          : i % 2 === 0
            ? 'rgba(18, 20, 26, 0.36)'
            : 'rgba(6, 7, 10, 0.44)';
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.strokeStyle = 'rgba(92, 78, 56, 0.14)';
    ctx.lineWidth = 2;
    for (let y = 0; y < 512; y += 64) {
      for (let x = 0; x < 512; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x + 32, y + 6);
        ctx.lineTo(x + 58, y + 32);
        ctx.lineTo(x + 32, y + 58);
        ctx.lineTo(x + 6, y + 32);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = (x + y) % 128 === 0 ? 'rgba(54, 18, 26, 0.26)' : 'rgba(38, 52, 40, 0.22)';
        ctx.beginPath();
        ctx.arc(x + 32, y + 32, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (sideLightStyle === 'violet_zigzag_waves') {
    // Soft mauve-grey / cool lavender-taupe woven multiplex swirl broadloom matching reference photograph
    ctx.fillStyle = '#8b7f8e';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 11000; i++) {
      const px = (i * 73 + (i % 23) * 13) % 512;
      const py = (i * 127 + (i % 19) * 17) % 512;
      ctx.fillStyle =
        i % 7 === 0
          ? 'rgba(176, 162, 182, 0.34)'
          : i % 4 === 0
            ? 'rgba(92, 80, 96, 0.36)'
            : i % 2 === 0
              ? 'rgba(128, 114, 134, 0.3)'
              : 'rgba(64, 54, 68, 0.28)';
      ctx.fillRect(px, py, 2, 2);
    }
    // Subtle concentric organic loop-pile swirl motifs
    ctx.strokeStyle = 'rgba(72, 60, 78, 0.22)';
    ctx.lineWidth = 1.6;
    for (let y = 32; y < 512; y += 64) {
      for (let x = 32; x < 512; x += 64) {
        const jx = ((x * 13 + y * 7) % 14) - 7;
        const jy = ((x * 11 + y * 17) % 14) - 7;
        ctx.beginPath();
        ctx.arc(x + jx, y + jy, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + jx, y + jy, 9, 0, Math.PI * 1.65);
        ctx.stroke();
      }
    }
  } else if (sideLightStyle === 'parametric_obsidian_waves') {
    // Deep matte carbon-obsidian commercial broadloom with crisp charcoal woven micro-texture
    ctx.fillStyle = '#0c0d12';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 10500; i++) {
      const px = (i * 89 + (i % 19) * 11) % 512;
      const py = (i * 139 + (i % 17) * 17) % 512;
      ctx.fillStyle =
        i % 7 === 0
          ? 'rgba(54, 58, 72, 0.24)'
          : i % 2 === 0
            ? 'rgba(20, 22, 30, 0.36)'
            : 'rgba(5, 6, 9, 0.44)';
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.05)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 512; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (sideLightStyle === 'biophilic_crystalline_moss') {
    // Deep matte charcoal-espresso woven broadloom carpet with subtle sage-moss flecks
    ctx.fillStyle = '#12110e';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 11000; i++) {
      const px = (i * 83 + (i % 17) * 13) % 512;
      const py = (i * 149 + (i % 19) * 11) % 512;
      ctx.fillStyle =
        i % 9 === 0
          ? 'rgba(93, 118, 86, 0.24)'
          : i % 5 === 0
            ? 'rgba(155, 138, 112, 0.14)'
            : i % 2 === 0
              ? 'rgba(28, 25, 22, 0.42)'
              : 'rgba(10, 9, 8, 0.48)';
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.globalAlpha = 1;
  } else if (env.architectureStyle === 'classic') {
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = 2;
    for (let y = 0; y < 512; y += 64) {
      for (let x = 0; x < 512; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x + 32, y + 6);
        ctx.lineTo(x + 58, y + 32);
        ctx.lineTo(x + 32, y + 58);
        ctx.lineTo(x + 6, y + 32);
        ctx.closePath();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(x + 32, y + 32, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (env.architectureStyle === 'private') {
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 3;
    for (let y = 0; y < 512; y += 32) {
      for (let x = 0; x < 512; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 16, y + 16);
        ctx.lineTo(x + 32, y);
        ctx.stroke();
      }
    }
  } else {
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 512; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.1;
    for (let i = 0; i < 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  }

  // Fine plush pile grain
  ctx.globalAlpha = 0.09;
  for (let i = 0; i < 3600; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#000000';
    ctx.fillRect(px, py, 2, 2);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 12);
  tex.anisotropy = 8;
  return tex;
}

export function createCarpetBumpTexture(sideLightStyle?: SideLightStyle): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  if (sideLightStyle === 'thunder_emerald_waves') {
    // Tactile speckled acoustic rubber flooring micro-grain
    for (let i = 0; i < 4200; i++) {
      const px = (i * 73) % 256;
      const py = (i * 131) % 256;
      ctx.fillStyle = i % 3 === 0 ? '#a4a4a4' : '#646464';
      ctx.fillRect(px, py, 2, 2);
    }
  } else if (
    sideLightStyle === 'crimson_velocity_4dx' ||
    sideLightStyle === 'arctic_parametric_fins' ||
    sideLightStyle === 'exoskeleton_crimson_matrix_4dx' ||
    sideLightStyle === 'kinetic_slate_baffles_4dx'
  ) {
    // Tactile non-slip waterproof rubberized diamond tread lugs
    for (let y = 6; y < 256; y += 16) {
      for (let x = 6; x < 256; x += 16) {
        const alt = ((x + y) / 16) % 2 === 0;
        ctx.fillStyle = '#d4d4d4';
        ctx.save();
        ctx.translate(x + 2, y + 2);
        ctx.rotate(alt ? Math.PI / 4 : -Math.PI / 4);
        ctx.fillRect(-3.5, -1.2, 7, 2.4);
        ctx.restore();
      }
    }
    ctx.strokeStyle = '#383838';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  } else if (sideLightStyle === 'volcanic_copper_ribbons') {
    // Deep-pile basketweave acoustic carpet bump
    for (let y = 0; y < 256; y += 16) {
      for (let x = 0; x < 256; x += 16) {
        const horiz = ((x / 16) + (y / 16)) % 2 === 0;
        for (let k = 2; k < 14; k += 4) {
          ctx.fillStyle = '#b4b4b4';
          if (horiz) ctx.fillRect(x + 1, y + k, 14, 2);
          else ctx.fillRect(x + k, y + 1, 2, 14);
        }
      }
    }
  } else if (sideLightStyle === 'private_volcanic_copper_ribbons') {
    // Thick hand-tufted espresso-and-taupe wool acoustic carpet bump
    for (let i = 0; i < 7200; i++) {
      const px = (i * 67) % 256;
      const py = (i * 113) % 256;
      ctx.fillStyle = i % 2 === 0 ? '#c2c2c2' : '#464646';
      ctx.fillRect(px, py, 2.6, 2.6);
    }
  } else if (sideLightStyle === 'champagne_fluted_oak_alcoves') {
    // Thick hand-tufted charcoal wool rug bump
    for (let i = 0; i < 6800; i++) {
      const px = (i * 67) % 256;
      const py = (i * 113) % 256;
      ctx.fillStyle = i % 2 === 0 ? '#bcbcbc' : '#4a4a4a';
      ctx.fillRect(px, py, 2.5, 2.5);
    }
  } else if (
    sideLightStyle === 'screenx_panoramic_walls' ||
    sideLightStyle === 'screenx_silver_baffles' ||
    sideLightStyle === 'parametric_obsidian_waves' ||
    sideLightStyle === 'biophilic_crystalline_moss' ||
    sideLightStyle === 'cobalt_veil_laser_recess' ||
    sideLightStyle === 'telugu_kakatiya_dolby' ||
    sideLightStyle === 'deccan_basalt_monsoon'
  ) {
    // Tight woven obsidian acoustic broadloom loop-pile bump
    for (let i = 0; i < 7200; i++) {
      const px = (i * 73) % 256;
      const py = (i * 127) % 256;
      ctx.fillStyle = i % 2 === 0 ? '#9e9e9e' : '#606060';
      ctx.fillRect(px, py, 2, 2);
    }
  } else if (sideLightStyle === 'indian_mandap_jali') {
    // Plush heritage wool-pile weave bump
    for (let i = 0; i < 6200; i++) {
      const px = (i * 71 + (i % 11) * 9) % 256;
      const py = (i * 129 + (i % 13) * 7) % 256;
      ctx.fillStyle = i % 2 === 0 ? '#b2b2b2' : '#525252';
      ctx.fillRect(px, py, 2.2, 2.2);
    }
  } else if (sideLightStyle === 'ice_faceted_cyan') {
    for (let y = 0; y < 256; y += 16) {
      for (let x = 0; x < 256; x += 16) {
        ctx.strokeStyle = '#505050';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + 8, y + 2);
        ctx.lineTo(x + 14, y + 8);
        ctx.lineTo(x + 8, y + 14);
        ctx.lineTo(x + 2, y + 8);
        ctx.closePath();
        ctx.stroke();
      }
    }
  } else if (sideLightStyle === 'ice_faceted_cobalt') {
    for (let y = 0; y < 256; y += 16) {
      for (let x = 0; x < 256; x += 16) {
        const horiz = ((x / 16) + (y / 16)) % 2 === 0;
        for (let k = 2; k < 14; k += 4) {
          ctx.fillStyle = '#aeaeae';
          if (horiz) ctx.fillRect(x + 1, y + k, 14, 2);
          else ctx.fillRect(x + k, y + 1, 2, 14);
        }
      }
    }
  } else if (sideLightStyle === 'ice_faceted_amber') {
    for (let i = 0; i < 5400; i++) {
      const px = (i * 71) % 256;
      const py = (i * 127) % 256;
      ctx.fillStyle = i % 2 === 0 ? '#b2b2b2' : '#525252';
      ctx.fillRect(px, py, 2.6, 2);
    }
  } else {
    for (let i = 0; i < 5200; i++) {
      const px = Math.random() * 256;
      const py = Math.random() * 256;
      ctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#565656';
      ctx.fillRect(px, py, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 20);
  tex.anisotropy = 8;
  return tex;
}

export function createAcousticWallTexture(
  env: EnvironmentProfile,
  sideLightStyle?: SideLightStyle,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = env.wallMaterialColor;
  ctx.fillRect(0, 0, 512, 512);

  if (sideLightStyle === 'art_deco_navy_sunburst') {
    // Rich matte midnight navy blue & charcoal slate textured acoustic fabric panels
    const bgGrad = ctx.createLinearGradient(0, 0, 512, 512);
    bgGrad.addColorStop(0, '#0d1930');
    bgGrad.addColorStop(0.5, '#172133');
    bgGrad.addColorStop(1, '#1a202c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 512);

    // Textured acoustic linen/fabric cross-weave
    ctx.strokeStyle = 'rgba(255,255,255,0.032)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 512; i += 4) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    for (let x = 0; x < 512; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }

    // Symmetrical outer warm bronze & brushed gold stepped panel border
    ctx.strokeStyle = '#9c6b3b';
    ctx.lineWidth = 5;
    ctx.strokeRect(18, 18, 476, 476);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(28, 28, 456, 456);

    // Charcoal slate stepped inner field
    ctx.fillStyle = 'rgba(22, 28, 39, 0.72)';
    ctx.fillRect(48, 48, 416, 416);

    // Upper & lower symmetrical Art Deco radial sunburst fans
    const drawSunburst = (cx: number, cy: number, startAngle: number, endAngle: number) => {
      const rays = 14;
      for (let i = 0; i <= rays; i++) {
        const a = startAngle + (i / rays) * (endAngle - startAngle);
        const len = i % 2 === 0 ? 158 : 118;
        ctx.strokeStyle = i % 2 === 0 ? '#d4af37' : '#a36e38';
        ctx.lineWidth = i % 2 === 0 ? 3.2 : 2.0;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        ctx.stroke();
      }
      [42, 68, 94].forEach((r, ri) => {
        ctx.strokeStyle = ri === 1 ? '#e2be60' : '#9c6b3b';
        ctx.lineWidth = ri === 1 ? 3 : 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, startAngle, endAngle);
        ctx.stroke();
      });
    };
    drawSunburst(256, 44, 0.16 * Math.PI, 0.84 * Math.PI);
    drawSunburst(256, 468, 1.16 * Math.PI, 1.84 * Math.PI);

    // Symmetrical central Art Deco nested chevron / diamond lattice
    for (let k = 0; k < 5; k++) {
      const spreadY = 38 + k * 28;
      const spreadX = 165 - k * 14;
      ctx.strokeStyle = k % 2 === 0 ? '#d4af37' : '#9c6b3b';
      ctx.lineWidth = k === 0 ? 4 : 2.6;
      ctx.beginPath();
      ctx.moveTo(256 - spreadX, 256);
      ctx.lineTo(256, 256 - spreadY);
      ctx.lineTo(256 + spreadX, 256);
      ctx.lineTo(256, 256 + spreadY);
      ctx.closePath();
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'modern_charcoal_navy_diagonal') {
    // Matte charcoal grey & deep midnight blue fabric-wrapped acoustic panels in angled geometric & diagonal line patterns
    ctx.fillStyle = '#20242d';
    ctx.fillRect(0, 0, 512, 512);

    const drawPoly = (pts: [number, number][], fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fill();
    };

    // Crisp angled geometric & diagonal faceted fabric zones
    drawPoly([[0, 0], [310, 0], [160, 270], [0, 190]], '#111f3b');
    drawPoly([[310, 0], [512, 0], [512, 230], [335, 340], [160, 270]], '#252934');
    drawPoly([[0, 190], [160, 270], [335, 340], [190, 512], [0, 512]], '#1c2029');
    drawPoly([[335, 340], [512, 230], [512, 512], [190, 512]], '#152546');

    // Fine commercial acoustic fabric micro-weave
    ctx.strokeStyle = 'rgba(255,255,255,0.024)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 512; y += 3) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    for (let x = 0; x < 512; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }

    // Crisp recessed dark shadow-gap seams along the diagonal boundaries
    const seams: [[number, number], [number, number]][] = [
      [[0, 190], [335, 340]],
      [[310, 0], [160, 270]],
      [[335, 340], [512, 230]],
      [[335, 340], [190, 512]],
      [[160, 270], [335, 340]],
    ];
    ctx.strokeStyle = '#07090d';
    ctx.lineWidth = 5;
    seams.forEach(([a, b]) => {
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'volcanic_copper_ribbons') {
    // Broad gently angled interlocking bands of matte volcanic-basalt fabric & warm muted terracotta-copper suede panels with dark-bronze shadow reveals
    ctx.fillStyle = '#242831';
    ctx.fillRect(0, 0, 512, 512);

    const drawRibbon = (pts: [number, number][], fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fill();
    };

    drawRibbon([[0, 0], [512, 0], [512, 190], [260, 140], [0, 200]], '#262a33');
    drawRibbon([[0, 200], [260, 140], [512, 190], [512, 340], [250, 290], [0, 355]], '#95503b');
    drawRibbon([[0, 355], [250, 290], [512, 340], [512, 512], [0, 512]], '#22262f');

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.02)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 512; y += 3) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#332419';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 200);
    ctx.lineTo(260, 140);
    ctx.lineTo(512, 190);
    ctx.moveTo(0, 355);
    ctx.lineTo(250, 290);
    ctx.lineTo(512, 340);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'private_volcanic_copper_ribbons') {
    // Vertical fluted American walnut panels & softly curved oatmeal bouclé / cognac suede backing texture
    ctx.fillStyle = '#3c2416';
    ctx.fillRect(0, 0, 512, 512);

    for (let x = 0; x < 512; x += 24) {
      const grad = ctx.createLinearGradient(x, 0, x + 16, 0);
      grad.addColorStop(0, '#361f12');
      grad.addColorStop(0.45, '#593620');
      grad.addColorStop(1, '#2d1a0f');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 16, 512);
      ctx.fillStyle = '#18100c';
      ctx.fillRect(x + 16, 0, 8, 512);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'champagne_fluted_oak_alcoves') {
    // Rhythmic vertical fluted smoked-oak slats, warm alabaster plaster & muted sage-slate fabric panels with champagne-gold inlays
    ctx.fillStyle = '#36271d';
    ctx.fillRect(0, 0, 512, 512);

    // Smoked-oak fluted strip left & right thirds
    const drawFlutes = (x0: number, w: number) => {
      for (let x = x0; x < x0 + w; x += 14) {
        ctx.fillStyle = '#433023';
        ctx.fillRect(x, 0, 8, 512);
        ctx.fillStyle = '#1d140e';
        ctx.fillRect(x + 8, 0, 6, 512);
      }
    };
    drawFlutes(0, 140);
    drawFlutes(372, 140);

    // Warm alabaster plaster frame & sage-slate inner fabric panel
    ctx.fillStyle = '#cbc0ad';
    ctx.fillRect(140, 0, 232, 512);
    ctx.fillStyle = '#475752';
    ctx.fillRect(168, 36, 176, 440);

    // Hairline champagne-gold metallic inlays
    ctx.fillStyle = '#d4b87c';
    ctx.fillRect(138, 0, 4, 512);
    ctx.fillRect(370, 0, 4, 512);
    ctx.strokeStyle = '#d4b87c';
    ctx.lineWidth = 3;
    ctx.strokeRect(168, 36, 176, 440);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'imax_cobalt_wave') {
    // Matte obsidian black & deep charcoal acoustic wave panels with subtle angled geometric grooves
    ctx.fillStyle = '#07090d';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle undulating vertical/angled obsidian-charcoal acoustic wave bands
    for (let x = 0; x < 512; x += 32) {
      const grad = ctx.createLinearGradient(x, 0, x + 32, 0);
      grad.addColorStop(0, '#040508');
      grad.addColorStop(0.28, '#0c0f16');
      grad.addColorStop(0.55, '#131722');
      grad.addColorStop(0.85, '#090b10');
      grad.addColorStop(1, '#040508');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 32, 512);
    }

    // Angled geometric wave groove lines (non-reflective deep charcoal absorption ribs)
    ctx.strokeStyle = '#030406';
    ctx.lineWidth = 3.5;
    for (let i = -512; i < 1024; i += 48) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 220, 256);
      ctx.lineTo(i + 80, 512);
      ctx.stroke();
    }

    // Subtle matte acoustic felt grain
    for (let i = 0; i < 2400; i++) {
      const px = (i * 89) % 512;
      const py = (i * 151) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.012)' : 'rgba(0,0,0,0.38)';
      ctx.fillRect(px, py, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'aurora_ribbon_waves') {
    // Matte slate-grey & deep indigo-charcoal hexagonal and angled polygon acoustic fabric panels with brushed dark-aluminum trims
    ctx.fillStyle = '#1b2134';
    ctx.fillRect(0, 0, 512, 512);

    const drawHex = (cx: number, cy: number, r: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#404856';
      ctx.lineWidth = 4;
      ctx.stroke();
    };

    drawHex(128, 128, 112, '#343c4d');
    drawHex(384, 128, 112, '#1d253d');
    drawHex(256, 256, 112, '#2d3545');
    drawHex(128, 384, 112, '#1b2236');
    drawHex(384, 384, 112, '#363f50');

    // Subtle acoustic fabric weave
    ctx.fillStyle = 'rgba(255,255,255,0.016)';
    for (let y = 0; y < 512; y += 4) {
      ctx.fillRect(0, y, 512, 1);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'horizon_tier_strips') {
    // 3D origami-folded triangular and trapezoidal acoustic fabric panels in matte graphite-black & deep ocean-teal with satin-black shadow gaps
    ctx.fillStyle = '#161920';
    ctx.fillRect(0, 0, 512, 512);

    const drawTri = (pts: [number, number][], fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#07090d';
      ctx.lineWidth = 5;
      ctx.stroke();
    };

    drawTri([[0, 0], [256, 0], [160, 220], [0, 180]], '#1a1e26');
    drawTri([[256, 0], [512, 0], [512, 190], [310, 250], [160, 220]], '#12424f');
    drawTri([[0, 180], [160, 220], [120, 512], [0, 512]], '#103945');
    drawTri([[160, 220], [310, 250], [380, 512], [120, 512]], '#181c24');
    drawTri([[310, 250], [512, 190], [512, 512], [380, 512]], '#144957');

    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 2; y < 512; y += 4) {
      ctx.fillRect(0, y, 512, 1);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'imax_tree_of_life') {
    // Deep warm espresso-walnut matte acoustic backing behind sculpted Tree of Life bays
    ctx.fillStyle = '#1f1510';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 12) {
      ctx.fillStyle = '#0c0806';
      ctx.fillRect(x, 0, 4, 512);
      ctx.fillStyle = '#2d1e15';
      ctx.fillRect(x + 4, 0, 8, 512);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'imax_wood_qrd_400') {
    // Deep matte-obsidian acoustic backing canvas for rear/perimeter walls
    ctx.fillStyle = '#0c0d10';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 3200; i++) {
      const px = (i * 83) % 512;
      const py = (i * 149) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(28,30,36,0.22)' : 'rgba(5,6,8,0.45)';
      ctx.fillRect(px, py, 2, 2);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'crimson_velocity_4dx') {
    // Matte carbon-black and dark gunmetal-grey angular acoustic panels with perforated micro-weave
    ctx.fillStyle = '#111318';
    ctx.fillRect(0, 0, 512, 512);

    const drawFacet = (pts: [number, number][], fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fill();
    };

    drawFacet([[0, 0], [320, 0], [185, 250], [0, 170]], '#1d212a');
    drawFacet([[320, 0], [512, 0], [512, 220], [350, 315], [185, 250]], '#12151b');
    drawFacet([[0, 170], [185, 250], [350, 315], [190, 512], [0, 512]], '#151820');
    drawFacet([[350, 315], [512, 220], [512, 512], [190, 512]], '#232833');

    // Fine perforated acoustic micro-dot grid
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    for (let y = 4; y < 512; y += 8) {
      for (let x = 4; x < 512; x += 8) {
        ctx.fillRect(x, y, 2, 2);
      }
    }

    // Crisp recessed shadow-gap seams along angular panel joints
    ctx.strokeStyle = '#050608';
    ctx.lineWidth = 5;
    [
      [[0, 170], [350, 315]],
      [[320, 0], [185, 250]],
      [[350, 315], [512, 220]],
      [[350, 315], [190, 512]],
    ].forEach(([a, b]) => {
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'exoskeleton_crimson_matrix_4dx') {
    // Deep-charcoal porous commercial acoustic wire-mesh perforated panel finish
    ctx.fillStyle = '#12151b';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle brushed steel backing sheen beneath wire mesh
    const bg = ctx.createLinearGradient(0, 0, 512, 512);
    bg.addColorStop(0, '#14171e');
    bg.addColorStop(0.5, '#191d26');
    bg.addColorStop(1, '#101319');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);

    // Porous staggered hexagonal/round perforation matrix
    ctx.fillStyle = '#050608';
    for (let y = 4; y < 512; y += 8) {
      const offset = ((y / 8) % 2) * 4;
      for (let x = 4; x < 512; x += 8) {
        ctx.beginPath();
        ctx.arc((x + offset) % 512, y, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Fine carbon-steel acoustic seam lines dividing modular wall cassettes
    ctx.strokeStyle = '#07080b';
    ctx.lineWidth = 4;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 2.5);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'kinetic_slate_baffles_4dx') {
    // Deep charcoal/slate matte paint (#131720 to #1a1f2b) with perforated acoustic absorption micro-dots
    const bg = ctx.createLinearGradient(0, 0, 512, 512);
    bg.addColorStop(0, '#131720');
    bg.addColorStop(0.5, '#171c26');
    bg.addColorStop(1, '#12151c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle geometric slate panel facets
    ctx.fillStyle = '#1a1f2b';
    ctx.fillRect(0, 0, 254, 254);
    ctx.fillRect(258, 258, 254, 254);

    // Perforated acoustic absorption matrix
    ctx.fillStyle = 'rgba(5, 7, 10, 0.56)';
    for (let y = 5; y < 512; y += 10) {
      const off = ((y / 10) % 2) * 5;
      for (let x = 5; x < 512; x += 10) {
        ctx.beginPath();
        ctx.arc((x + off) % 512, y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Crisp recessed dark shadow seams
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 508);
    ctx.beginPath();
    ctx.moveTo(256, 0);
    ctx.lineTo(256, 512);
    ctx.moveTo(0, 256);
    ctx.lineTo(512, 256);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 2);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'arctic_parametric_fins') {
    // Interlocking diamond & diagonal-cut acoustic panels in matte slate-grey, deep indigo, and pitch-black + bold painted geometric line patterns
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(0, 0, 512, 512);

    const drawFacet = (pts: [number, number][], fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fill();
    };

    drawFacet([[0, 0], [256, 0], [128, 256], [0, 128]], '#384152');
    drawFacet([[256, 0], [512, 0], [512, 128], [384, 256]], '#1e1b4b');
    drawFacet([[256, 0], [384, 256], [256, 512], [128, 256]], '#0c0e14');
    drawFacet([[0, 128], [128, 256], [0, 384]], '#1e1b4b');
    drawFacet([[512, 128], [512, 384], [384, 256]], '#384152');
    drawFacet([[128, 256], [256, 512], [0, 512], [0, 384]], '#313949');
    drawFacet([[384, 256], [512, 384], [512, 512], [256, 512]], '#17153b');

    // Bold painted geometric line patterns inside the diamond facets
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(256, 46);
    ctx.lineTo(356, 256);
    ctx.lineTo(256, 466);
    ctx.lineTo(156, 256);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.24)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 182);
    ctx.lineTo(96, 256);
    ctx.lineTo(0, 330);
    ctx.moveTo(512, 182);
    ctx.lineTo(416, 256);
    ctx.lineTo(512, 330);
    ctx.stroke();

    // Fine perforated acoustic micro-dot grid
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    for (let y = 4; y < 512; y += 8) {
      for (let x = 4; x < 512; x += 8) {
        ctx.fillRect(x, y, 2, 2);
      }
    }

    // Crisp recessed shadow-gap diamond seams
    ctx.strokeStyle = '#050608';
    ctx.lineWidth = 5;
    [
      [[256, 0], [0, 256]],
      [[256, 0], [512, 256]],
      [[0, 256], [256, 512]],
      [[512, 256], [256, 512]],
      [[0, 128], [256, 384]],
      [[512, 128], [256, 384]],
    ].forEach(([a, b]) => {
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'thunder_emerald_waves') {
    // Matte titanium grey and deep espresso-bronze acoustic backing behind parametric fins
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, '#2a201b');
    grad.addColorStop(0.5, '#3b2b22');
    grad.addColorStop(1, '#323741');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    for (let x = 0; x < 512; x += 16) {
      ctx.fillRect(x, 0, 3, 512);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'obsidian_slat_grazers') {
    // Matte charcoal-black & deep midnight-slate acoustic fabric panels divided by clean diagonal & vertical gunmetal seams
    ctx.fillStyle = '#151820';
    ctx.fillRect(0, 0, 512, 512);

    const drawPoly = (pts: [number, number][], fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fill();
    };

    drawPoly([[0, 0], [256, 0], [256, 220], [0, 320]], '#162136');
    drawPoly([[256, 0], [512, 0], [512, 260], [256, 180]], '#1b1f29');
    drawPoly([[0, 320], [256, 220], [256, 512], [0, 512]], '#171a22');
    drawPoly([[256, 180], [512, 260], [512, 512], [256, 512]], '#141e32');

    // Fine acoustic fabric micro-weave
    ctx.strokeStyle = 'rgba(255,255,255,0.02)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 512; y += 3) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // Clean vertical & diagonal brushed gunmetal division trims
    ctx.strokeStyle = '#4b5563';
    ctx.lineWidth = 5;
    [
      [[256, 0], [256, 512]],
      [[0, 320], [256, 220]],
      [[256, 180], [512, 260]],
    ].forEach(([a, b]) => {
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'cobalt_veil_laser_recess') {
    const isGreenGrey650 = env.wallMaterialColor === '#1a1e24';
    // Acoustically porous suede substrate behind overlapping 3D carbon-fiber scales
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, isGreenGrey650 ? '#0d1014' : '#09090c');
    grad.addColorStop(0.5, isGreenGrey650 ? '#1a1e24' : '#131419');
    grad.addColorStop(1, isGreenGrey650 ? '#0a0c0f' : '#08080b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Fine porous acoustic suede micro-nap
    for (let i = 0; i < 6000; i++) {
      const px = (i * 73) % 512;
      const py = (i * 139) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.22)';
      ctx.fillRect(px, py, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'telugu_kakatiya_dolby') {
    // Deep matte wine-red, burnt-maroon & dark charcoal acoustic wool weave
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#16171d');
    grad.addColorStop(0.35, '#48131d');
    grad.addColorStop(0.7, '#581a22');
    grad.addColorStop(1, '#14151b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(212, 175, 55, 0.04)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 512; y += 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    for (let i = 0; i < 6400; i++) {
      const px = (i * 79) % 512;
      const py = (i * 149) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 185, 0.03)' : 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(px, py, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'deccan_basalt_monsoon') {
    // Nocturnal black Deccan basalt stone micro-grain with deep emerald acoustic pores
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#0f1215');
    grad.addColorStop(0.5, '#15191c');
    grad.addColorStop(1, '#0b0e10');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(16, 185, 129, 0.03)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 512; y += 8) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(256, y + Math.sin(y * 0.04) * 6, 512, y);
      ctx.stroke();
    }
    for (let i = 0; i < 6800; i++) {
      const px = (i * 83) % 512;
      const py = (i * 151) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(160, 195, 185, 0.025)' : 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(px, py, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'diagonal_parabolic_ribs') {
    // Horizontal charcoal-slate fabric acoustic bands & warm dark walnut-bronze wood slats separated by satin-black trims
    ctx.fillStyle = '#1e222b';
    ctx.fillRect(0, 0, 512, 512);

    // Upper & lower walnut-bronze vertical acoustic slat zones
    const drawWalnutBand = (y0: number, h: number) => {
      ctx.fillStyle = '#1c120d';
      ctx.fillRect(0, y0, 512, h);
      for (let x = 0; x < 512; x += 14) {
        ctx.fillStyle = (x / 14) % 2 === 0 ? '#462c1e' : '#3a2418';
        ctx.fillRect(x, y0, 9, h);
        ctx.fillStyle = '#0e0a08';
        ctx.fillRect(x + 9, y0, 5, h);
      }
    };
    drawWalnutBand(0, 150);
    drawWalnutBand(362, 150);

    // Mid horizontal charcoal-slate fabric band
    ctx.fillStyle = '#242934';
    ctx.fillRect(0, 158, 512, 196);
    ctx.strokeStyle = 'rgba(255,255,255,0.02)';
    ctx.lineWidth = 1;
    for (let y = 160; y < 354; y += 3) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // Clean satin-black horizontal & vertical separation trims
    ctx.fillStyle = '#0d0f14';
    ctx.fillRect(0, 150, 512, 8);
    ctx.fillRect(0, 354, 512, 8);
    ctx.fillRect(252, 0, 8, 512);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'ice_faceted_cyan') {
    // Matte-black carbon-weave acoustic wall modules separated by precision brushed-aluminum reveals
    ctx.fillStyle = '#111318';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 8) {
      for (let x = 0; x < 512; x += 8) {
        const shift = ((x + y) / 8) % 2 === 0;
        ctx.fillStyle = shift ? '#181b22' : '#0e1015';
        ctx.fillRect(x, y, 6, 4);
      }
    }
    ctx.strokeStyle = '#6c7687';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 252);
    ctx.strokeRect(2, 258, 508, 252);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 2);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'ice_faceted_cobalt') {
    // Sculpted sandblasted-taupe acoustic plaster walls with fine warm mineral plaster grain
    ctx.fillStyle = '#5f544a';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 8200; i++) {
      const px = (i * 83 + (i % 13) * 19) % 512;
      const py = (i * 139 + (i % 17) * 11) % 512;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(154, 138, 122, 0.22)' : 'rgba(54, 46, 39, 0.24)';
      ctx.fillRect(px, py, 2.5, 2.5);
    }
    ctx.strokeStyle = '#473d34';
    ctx.lineWidth = 3;
    for (let y = 128; y < 512; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 2);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'ice_faceted_amber') {
    // Charred Shou Sugi Ban vertical timber slats & dark basalt acoustic fabric bays
    ctx.fillStyle = '#181b21';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 24) {
      ctx.fillStyle = (x / 24) % 2 === 0 ? '#161210' : '#120f0e';
      ctx.fillRect(x + 2, 0, 16, 512);
      ctx.fillStyle = '#07080a';
      ctx.fillRect(x + 18, 0, 6, 512);
      ctx.strokeStyle = 'rgba(255,255,255,0.03)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 6, 0);
      ctx.lineTo(x + 6, 512);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 2);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'screenx_panoramic_walls' || sideLightStyle === 'screenx_silver_baffles') {
    // Seamless dark obsidian / non-reflective matte-indigo acoustic finish
    ctx.fillStyle = sideLightStyle === 'screenx_silver_baffles' ? '#171c3d' : '#0c0f15';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 6) {
      for (let x = 0; x < 512; x += 6) {
        ctx.fillStyle = (x + y) % 12 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.28)';
        ctx.fillRect(x, y, 2, 2);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 2);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'indian_mandap_jali') {
    // Non-reflective matte terracotta & deep royal crimson textured acoustic wool-fabric bays
    ctx.fillStyle = '#5f131b';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#843623';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = 'rgba(255, 224, 186, 0.028)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 512; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
    for (let x = 0; x < 512; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    ctx.fillStyle = '#22140f';
    ctx.fillRect(0, 252, 512, 8);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.anisotropy = 8;
    return tex;
  }

  if (sideLightStyle === 'parametric_obsidian_waves') {
    // Deep matte obsidian & carbon-grey acoustic backing fabric
    ctx.fillStyle = '#0c0e13';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 6) {
      for (let x = 0; x < 512; x += 6) {
        ctx.fillStyle = (x + y) % 12 === 0 ? 'rgba(56, 62, 76, 0.08)' : 'rgba(0, 0, 0, 0.34)';
        ctx.fillRect(x, y, 2, 2);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 2);
    tex.anisotropy = 8;
    return tex;
  }

  if (env.architectureStyle === 'dolby') {
    for (let x = 0; x < 512; x += 16) {
      ctx.fillStyle = '#020204';
      ctx.fillRect(x, 0, 6, 512);
      ctx.fillStyle = env.wallMaterialColor;
      ctx.fillRect(x + 6, 0, 10, 512);
    }
  } else if (env.architectureStyle === 'private') {
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, env.wallMaterialColor);
    grad.addColorStop(0.5, env.carpetAccentColor);
    grad.addColorStop(1, env.wallMaterialColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(10, 6, 4, 0.34)';
    ctx.lineWidth = 2;
    for (let x = 0; x < 512; x += 10) {
      ctx.beginPath();
      ctx.moveTo(x + Math.sin(x * 0.1) * 3, 0);
      ctx.lineTo(x + Math.cos(x * 0.15) * 4, 512);
      ctx.stroke();
    }
  } else if (sideLightStyle === 'biophilic_crystalline_moss') {
    // Organic preserved moss & acoustic mineral wool backing with fine matte stipple
    ctx.fillStyle = '#1b1f1e';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 12000; i++) {
      const px = (i * 97 + (i % 23) * 7) % 512;
      const py = (i * 163 + (i % 13) * 19) % 512;
      ctx.fillStyle =
        i % 7 === 0
          ? 'rgba(93, 118, 86, 0.22)'
          : i % 4 === 0
            ? 'rgba(197, 178, 150, 0.12)'
            : i % 2 === 0
              ? 'rgba(42, 48, 45, 0.35)'
              : 'rgba(10, 12, 12, 0.42)';
      ctx.fillRect(px, py, 2, 2);
    }
  } else {
    // Perforated & woven acoustic theater fabric with recessed panel seams
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 512; y += 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    for (let x = 0; x < 512; x += 64) {
      ctx.fillStyle = 'rgba(0,0,0,0.44)';
      ctx.fillRect(x, 0, 4, 512);
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      ctx.fillRect(x + 4, 0, 2, 512);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < 512; y += 128) {
      ctx.fillRect(0, y, 512, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.anisotropy = 8;
  return tex;
}

export function createAcousticWallBumpTexture(
  env: EnvironmentProfile,
  sideLightStyle?: SideLightStyle,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  if (sideLightStyle === 'modern_charcoal_navy_diagonal') {
    for (let y = 0; y < 256; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? '#909090' : '#707070';
      ctx.fillRect(0, y, 256, 1.5);
    }
    ctx.strokeStyle = '#242424';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 95);
    ctx.lineTo(168, 170);
    ctx.lineTo(256, 115);
    ctx.moveTo(155, 0);
    ctx.lineTo(80, 135);
    ctx.moveTo(168, 170);
    ctx.lineTo(95, 256);
    ctx.stroke();
  } else if (sideLightStyle === 'volcanic_copper_ribbons') {
    for (let y = 0; y < 256; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? '#8c8c8c' : '#747474';
      ctx.fillRect(0, y, 256, 1.5);
    }
    ctx.strokeStyle = '#282828';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 100);
    ctx.lineTo(128, 70);
    ctx.lineTo(256, 95);
    ctx.moveTo(0, 178);
    ctx.lineTo(128, 145);
    ctx.lineTo(256, 170);
    ctx.stroke();
  } else if (sideLightStyle === 'private_volcanic_copper_ribbons') {
    for (let x = 0; x < 256; x += 12) {
      ctx.fillStyle = '#c8c8c8';
      ctx.fillRect(x, 0, 8, 256);
      ctx.fillStyle = '#262626';
      ctx.fillRect(x + 8, 0, 4, 256);
    }
  } else if (sideLightStyle === 'champagne_fluted_oak_alcoves') {
    for (let x = 0; x < 70; x += 7) {
      ctx.fillStyle = '#c8c8c8';
      ctx.fillRect(x, 0, 4, 256);
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(x + 4, 0, 3, 256);
    }
    for (let x = 186; x < 256; x += 7) {
      ctx.fillStyle = '#c8c8c8';
      ctx.fillRect(x, 0, 4, 256);
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(x + 4, 0, 3, 256);
    }
    ctx.fillStyle = '#848484';
    ctx.fillRect(70, 0, 116, 256);
  } else if (sideLightStyle === 'screenx_panoramic_walls' || sideLightStyle === 'screenx_silver_baffles') {
    // Specialized micro-perforated acoustic screen fabric bump (no joints or seams)
    for (let y = 2; y < 256; y += 4) {
      for (let x = 2; x < 256; x += 4) {
        ctx.fillStyle = '#484848';
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
  } else if (sideLightStyle === 'biophilic_crystalline_moss') {
    // Tactile organic moss-tuft cellular bump relief
    for (let i = 0; i < 9500; i++) {
      const px = (i * 79 + (i % 11) * 5) % 256;
      const py = (i * 137 + (i % 13) * 7) % 256;
      ctx.fillStyle = i % 3 === 0 ? '#bcbcbc' : i % 2 === 0 ? '#686868' : '#4a4a4a';
      ctx.fillRect(px, py, 2.5, 2.5);
    }
  } else if (sideLightStyle === 'ice_faceted_cyan') {
    for (let y = 0; y < 256; y += 6) {
      for (let x = 0; x < 256; x += 6) {
        const alt = ((x + y) / 6) % 2 === 0;
        ctx.fillStyle = alt ? '#a2a2a2' : '#5e5e5e';
        ctx.fillRect(x, y, 4, 3);
      }
    }
  } else if (sideLightStyle === 'ice_faceted_cobalt') {
    for (let i = 0; i < 6200; i++) {
      const px = (i * 71) % 256;
      const py = (i * 119) % 256;
      ctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#5a5a5a';
      ctx.fillRect(px, py, 2, 2);
    }
  } else if (sideLightStyle === 'ice_faceted_amber') {
    for (let x = 0; x < 256; x += 12) {
      ctx.fillStyle = '#bcbcbc';
      ctx.fillRect(x + 1, 0, 8, 256);
      ctx.fillStyle = '#2e2e2e';
      ctx.fillRect(x + 9, 0, 3, 256);
    }
  } else if (sideLightStyle === 'imax_cobalt_wave') {
    // Angled wave ridges and deep acoustic groove channels
    for (let x = 0; x < 256; x += 16) {
      const grad = ctx.createLinearGradient(x, 0, x + 16, 0);
      grad.addColorStop(0, '#363636');
      grad.addColorStop(0.5, '#b8b8b8');
      grad.addColorStop(1, '#363636');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 16, 256);
    }
    ctx.strokeStyle = '#202020';
    ctx.lineWidth = 3;
    for (let i = -256; i < 512; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 110, 128);
      ctx.lineTo(i + 40, 256);
      ctx.stroke();
    }
  } else if (sideLightStyle === 'aurora_ribbon_waves') {
    // Hexagonal & angled polygon fabric grooves
    ctx.strokeStyle = '#323232';
    ctx.lineWidth = 3;
    [
      [64, 64, 54],
      [192, 64, 54],
      [128, 128, 54],
      [64, 192, 54],
      [192, 192, 54],
    ].forEach(([cx, cy, r]) => {
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    });
  } else if (sideLightStyle === 'horizon_tier_strips') {
    // Origami folded triangular creases
    ctx.strokeStyle = '#282828';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 90);
    ctx.lineTo(80, 110);
    ctx.lineTo(155, 125);
    ctx.lineTo(256, 95);
    ctx.moveTo(128, 0);
    ctx.lineTo(80, 110);
    ctx.lineTo(60, 256);
    ctx.moveTo(155, 125);
    ctx.lineTo(190, 256);
    ctx.stroke();
  } else if (sideLightStyle === 'imax_tree_of_life') {
    // Vertical acoustic wood slat shadow channels
    for (let x = 0; x < 256; x += 12) {
      ctx.fillStyle = '#242424';
      ctx.fillRect(x, 0, 4, 256);
      ctx.fillStyle = '#b4b4b4';
      ctx.fillRect(x + 4, 0, 8, 256);
    }
  } else if (sideLightStyle === 'crimson_velocity_4dx') {
    // Micro-perforated matte carbon/gunmetal acoustic texture + angular seam grooves
    ctx.fillStyle = '#606060';
    for (let y = 3; y < 256; y += 6) {
      for (let x = 3; x < 256; x += 6) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.strokeStyle = '#242424';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 85);
    ctx.lineTo(175, 158);
    ctx.lineTo(256, 110);
    ctx.moveTo(160, 0);
    ctx.lineTo(92, 125);
    ctx.moveTo(175, 158);
    ctx.lineTo(95, 256);
    ctx.stroke();
  } else if (sideLightStyle === 'exoskeleton_crimson_matrix_4dx') {
    // Tactile perforated porous acoustic mesh micro-holes + cassette grooves
    ctx.fillStyle = '#3c3c3c';
    for (let y = 4; y < 256; y += 8) {
      const offset = ((y / 8) % 2) * 4;
      for (let x = 4; x < 256; x += 8) {
        ctx.beginPath();
        ctx.arc((x + offset) % 256, y, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#202020';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  } else if (sideLightStyle === 'kinetic_slate_baffles_4dx') {
    ctx.fillStyle = '#484848';
    for (let y = 4; y < 256; y += 8) {
      const off = ((y / 8) % 2) * 4;
      for (let x = 4; x < 256; x += 8) {
        ctx.beginPath();
        ctx.arc((x + off) % 256, y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();
  } else if (sideLightStyle === 'arctic_parametric_fins') {
    ctx.fillStyle = '#606060';
    for (let y = 3; y < 256; y += 6) {
      for (let x = 3; x < 256; x += 6) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.strokeStyle = '#242424';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(0, 128);
    ctx.lineTo(128, 256);
    ctx.lineTo(256, 128);
    ctx.closePath();
    ctx.stroke();
  } else if (sideLightStyle === 'thunder_emerald_waves') {
    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = x % 16 === 0 ? '#989898' : '#585858';
      ctx.fillRect(x, 0, 4, 256);
    }
  } else if (sideLightStyle === 'obsidian_slat_grazers') {
    // Acoustic fabric micro-weave + clean diagonal & vertical trim seams
    for (let y = 0; y < 256; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? '#8c8c8c' : '#747474';
      ctx.fillRect(0, y, 256, 1.5);
    }
    ctx.strokeStyle = '#282828';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.moveTo(0, 160);
    ctx.lineTo(128, 110);
    ctx.moveTo(128, 90);
    ctx.lineTo(256, 130);
    ctx.stroke();
  } else if (sideLightStyle === 'cobalt_veil_laser_recess' || sideLightStyle === 'telugu_kakatiya_dolby' || sideLightStyle === 'deccan_basalt_monsoon') {
    // Acoustically porous matte wool/suede & volcanic mineral micro-nap bump
    for (let i = 0; i < 4200; i++) {
      const px = (i * 53) % 256;
      const py = (i * 97) % 256;
      ctx.fillStyle = i % 2 === 0 ? '#969696' : '#646464';
      ctx.fillRect(px, py, 2, 2);
    }
  } else if (sideLightStyle === 'diagonal_parabolic_ribs') {
    // Horizontal walnut acoustic slat grooves + smooth charcoal-slate mid band
    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = '#c4c4c4';
      ctx.fillRect(x, 0, 5, 76);
      ctx.fillRect(x, 180, 5, 76);
      ctx.fillStyle = '#282828';
      ctx.fillRect(x + 5, 0, 3, 76);
      ctx.fillRect(x + 5, 180, 3, 76);
    }
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 76, 256, 104);
    ctx.fillStyle = '#262626';
    ctx.fillRect(0, 74, 256, 4);
    ctx.fillRect(0, 178, 256, 4);
  } else if (sideLightStyle === 'indian_mandap_jali') {
    // Tightly woven matte acoustic tapestry fabric bump
    for (let y = 0; y < 256; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? '#929292' : '#6c6c6c';
      ctx.fillRect(0, y, 256, 1.5);
    }
    for (let x = 0; x < 256; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.18)';
      ctx.fillRect(x, 0, 1.5, 256);
    }
  } else if (sideLightStyle === 'parametric_obsidian_waves') {
    for (let y = 2; y < 256; y += 4) {
      for (let x = 2; x < 256; x += 4) {
        ctx.fillStyle = (x + y) % 8 === 0 ? '#969696' : '#585858';
        ctx.fillRect(x, y, 1.6, 1.6);
      }
    }
  } else if (env.architectureStyle === 'dolby') {
    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(x, 0, 3, 256);
      ctx.fillStyle = '#d0d0d0';
      ctx.fillRect(x + 3, 0, 5, 256);
    }
  } else {
    for (let y = 0; y < 256; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? '#989898' : '#686868';
      ctx.fillRect(0, y, 256, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.anisotropy = 8;
  return tex;
}

export function createSeatUpholsteryTextures(
  isLeather: boolean,
  isQuilted = false,
  isRedStitched = false,
  styleVariant: 'default' | 'perforated' | 'suede' | 'violet_stitched' | 'orange_stitched' | 'blue_stitched' | 'boucle' | 'charcoal_knit' | 'crimson_tech_leather' | 'maroon_gold_leather' | 'forest_emerald_bronze_leather' | 'forest_green_weave' = 'default',
): SeatUpholsteryTextureSet {
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = 256;
  mapCanvas.height = 256;
  const mCtx = mapCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Neutral white-ish base so Three.js instanceColor tints accurately without darkening too much
  mCtx.fillStyle = '#ececec';
  mCtx.fillRect(0, 0, 256, 256);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);

  if (isLeather) {
    // Pebbled leather grain + optional diamond quilting or twin-needle seams
    for (let i = 0; i < 4200; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const shade = i % 2 === 0 ? 245 : 225;
      mCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
      mCtx.fillRect(x, y, 2, 2);

      const bShade = i % 2 === 0 ? 148 : 108;
      bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
      bCtx.fillRect(x, y, 2, 2);
    }

    if (styleVariant === 'perforated') {
      // Crisp perforated leather center panel micro-pores + twin-needle saddle seams
      mCtx.fillStyle = 'rgba(20, 16, 12, 0.34)';
      bCtx.fillStyle = '#323232';
      for (let y = 10; y < 246; y += 10) {
        for (let x = 36; x < 220; x += 10) {
          mCtx.beginPath();
          mCtx.arc(x + ((y / 10) % 2) * 5, y, 1.4, 0, Math.PI * 2);
          mCtx.fill();
          bCtx.beginPath();
          bCtx.arc(x + ((y / 10) % 2) * 5, y, 1.6, 0, Math.PI * 2);
          bCtx.fill();
        }
      }
      [42, 214].forEach((sx) => {
        mCtx.fillStyle = 'rgba(0,0,0,0.22)';
        mCtx.fillRect(sx, 0, 3, 256);
        bCtx.fillStyle = '#282828';
        bCtx.fillRect(sx, 0, 3, 256);
        mCtx.strokeStyle = 'rgba(255, 224, 185, 0.45)';
        mCtx.setLineDash([4, 4]);
        mCtx.lineWidth = 1.4;
        mCtx.beginPath();
        mCtx.moveTo(sx - 4, 0);
        mCtx.lineTo(sx - 4, 256);
        mCtx.moveTo(sx + 6, 0);
        mCtx.lineTo(sx + 6, 256);
        mCtx.stroke();
        mCtx.setLineDash([]);
      });
    } else if (styleVariant === 'suede') {
      // Soft matte suede-and-leather dual-finish microfiber nap + charcoal bolster seams
      for (let i = 0; i < 5200; i++) {
        const px = (i * 83) % 256;
        const py = (i * 149) % 256;
        mCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
        mCtx.fillRect(px, py, 3, 1.5);
        bCtx.fillStyle = i % 2 === 0 ? '#989898' : '#646464';
        bCtx.fillRect(px, py, 3, 1.5);
      }
      [44, 212].forEach((sx) => {
        mCtx.fillStyle = 'rgba(0,0,0,0.28)';
        mCtx.fillRect(sx, 0, 3, 256);
        bCtx.fillStyle = '#2c2c2c';
        bCtx.fillRect(sx, 0, 3, 256);
        mCtx.strokeStyle = 'rgba(110, 231, 183, 0.25)';
        mCtx.setLineDash([4, 4]);
        mCtx.lineWidth = 1.2;
        mCtx.beginPath();
        mCtx.moveTo(sx - 4, 0);
        mCtx.lineTo(sx - 4, 256);
        mCtx.stroke();
        mCtx.setLineDash([]);
      });
    } else if (styleVariant === 'boucle') {
      // Rich textured Italian bouclé & saddle leather micro-grain weave
      for (let i = 0; i < 6500; i++) {
        const px = (i * 71 + (i % 19) * 11) % 256;
        const py = (i * 139 + (i % 13) * 17) % 256;
        mCtx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)';
        mCtx.fillRect(px, py, 2.6, 2.6);
        bCtx.fillStyle = i % 2 === 0 ? '#b6b6b6' : '#525252';
        bCtx.fillRect(px, py, 2.5, 2.5);
      }
      [46, 210].forEach((sx) => {
        mCtx.fillStyle = 'rgba(0,0,0,0.2)';
        mCtx.fillRect(sx, 0, 2.5, 256);
        bCtx.fillStyle = '#2c2c2c';
        bCtx.fillRect(sx, 0, 2.5, 256);
      });
    } else if (isQuilted) {
      // Luxury diamond-quilted leather puff & subtle stitched channels
      const step = 64;
      for (let y = 0; y < 256; y += step) {
        for (let x = 0; x < 256; x += step) {
          const cx = x + step / 2;
          const cy = y + step / 2;
          const grad = bCtx.createRadialGradient(cx, cy, 4, cx, cy, step * 0.65);
          grad.addColorStop(0, 'rgba(218,218,218,0.42)');
          grad.addColorStop(1, 'rgba(80,80,80,0.0)');
          bCtx.fillStyle = grad;
          bCtx.fillRect(x, y, step, step);
        }
      }
      const drawDiamondGrid = (ctx: CanvasRenderingContext2D, color: string, width: number, dash: number[]) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.setLineDash(dash);
        for (let d = -256; d <= 512; d += step) {
          ctx.beginPath();
          ctx.moveTo(d, 0);
          ctx.lineTo(d + 256, 256);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(d, 256);
          ctx.lineTo(d + 256, 0);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      };
      drawDiamondGrid(bCtx, '#323232', 2.5, []);
      drawDiamondGrid(mCtx, 'rgba(0,0,0,0.18)', 2, []);
      drawDiamondGrid(mCtx, 'rgba(255,255,255,0.22)', 1, [3, 4]);
    } else if (
      isRedStitched ||
      styleVariant === 'violet_stitched' ||
      styleVariant === 'orange_stitched' ||
      styleVariant === 'blue_stitched' ||
      styleVariant === 'crimson_tech_leather' ||
      styleVariant === 'maroon_gold_leather' ||
      styleVariant === 'forest_emerald_bronze_leather'
    ) {
      // Heavy-duty leather bolster seams with crisp accent or muted-bronze twin-needle stitching
      const stitchHex =
        styleVariant === 'violet_stitched'
          ? '#a855f7'
          : styleVariant === 'orange_stitched'
            ? '#f97316'
            : styleVariant === 'blue_stitched'
              ? '#60a5fa'
              : styleVariant === 'maroon_gold_leather'
                ? '#d4af37'
                : styleVariant === 'forest_emerald_bronze_leather'
                  ? 'rgba(116, 92, 58, 0.42)'
                  : '#ef4444';
      [48, 128, 208].forEach((sy) => {
        mCtx.fillStyle = 'rgba(0,0,0,0.26)';
        mCtx.fillRect(0, sy, 256, 3);
        bCtx.fillStyle = '#282828';
        bCtx.fillRect(0, sy, 256, 3);

        mCtx.strokeStyle = stitchHex;
        mCtx.setLineDash([5, 4]);
        mCtx.lineWidth = 1.8;
        mCtx.beginPath();
        mCtx.moveTo(0, sy - 4);
        mCtx.lineTo(256, sy - 4);
        mCtx.moveTo(0, sy + 6);
        mCtx.lineTo(256, sy + 6);
        mCtx.stroke();
        mCtx.setLineDash([]);
      });
      [40, 216].forEach((sx) => {
        mCtx.fillStyle = 'rgba(0,0,0,0.24)';
        mCtx.fillRect(sx, 0, 3, 256);
        bCtx.fillStyle = '#282828';
        bCtx.fillRect(sx, 0, 3, 256);

        mCtx.strokeStyle = stitchHex;
        mCtx.setLineDash([5, 4]);
        mCtx.lineWidth = 1.8;
        mCtx.beginPath();
        mCtx.moveTo(sx - 4, 0);
        mCtx.lineTo(sx - 4, 256);
        mCtx.moveTo(sx + 6, 0);
        mCtx.lineTo(sx + 6, 256);
        mCtx.stroke();
        mCtx.setLineDash([]);
      });
    } else {
      // Twin-needle upholstery seams
      [64, 192].forEach((sy) => {
        mCtx.fillStyle = 'rgba(0,0,0,0.18)';
        mCtx.fillRect(0, sy, 256, 3);
        bCtx.fillStyle = '#303030';
        bCtx.fillRect(0, sy, 256, 3);

        mCtx.strokeStyle = 'rgba(255,255,255,0.22)';
        mCtx.setLineDash([4, 4]);
        mCtx.lineWidth = 1;
        mCtx.beginPath();
        mCtx.moveTo(0, sy - 3);
        mCtx.lineTo(256, sy - 3);
        mCtx.moveTo(0, sy + 5);
        mCtx.lineTo(256, sy + 5);
        mCtx.stroke();
        mCtx.setLineDash([]);
      });
    }
  } else if (styleVariant === 'charcoal_knit') {
    // Fine matte-charcoal technical knit upholstery with precision twin-ribbed diagonal interlock
    for (let y = 0; y < 256; y += 4) {
      for (let x = 0; x < 256; x += 4) {
        const rib = ((x + y) / 4) % 2 === 0;
        mCtx.fillStyle = rib ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
        mCtx.fillRect(x, y, 3, 3);
        bCtx.fillStyle = rib ? '#9c9c9c' : '#666666';
        bCtx.fillRect(x, y, 3, 3);
      }
    }
    [44, 212].forEach((sx) => {
      mCtx.fillStyle = 'rgba(0,0,0,0.22)';
      mCtx.fillRect(sx, 0, 2.5, 256);
      bCtx.fillStyle = '#303030';
      bCtx.fillRect(sx, 0, 2.5, 256);
    });
  } else if (styleVariant === 'forest_green_weave') {
    // Rich heavy architectural wool-linen upholstery weave for Arbor Sanctuary IMAX
    for (let y = 0; y < 256; y += 3) {
      for (let x = 0; x < 256; x += 3) {
        const warp = ((x / 3) + (y / 3)) % 2 === 0;
        mCtx.fillStyle = warp ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.11)';
        mCtx.fillRect(x, y, 2, 2);
        bCtx.fillStyle = warp ? '#a2a2a2' : '#5e5e5e';
        bCtx.fillRect(x, y, 2, 2);
      }
    }
    [40, 216].forEach((sx) => {
      mCtx.fillStyle = 'rgba(0,0,0,0.24)';
      mCtx.fillRect(sx, 0, 2.5, 256);
      bCtx.fillStyle = '#2d2d2d';
      bCtx.fillRect(sx, 0, 2.5, 256);
    });
  } else {
    // Plush cinema velvet / acoustic fabric micro-rib
    for (let y = 0; y < 256; y += 3) {
      mCtx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      mCtx.fillRect(0, y, 256, 2);
      bCtx.fillStyle = y % 6 === 0 ? '#949494' : '#6c6c6c';
      bCtx.fillRect(0, y, 256, 2);
    }
    for (let i = 0; i < 3000; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      mCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
      mCtx.fillRect(x, y, 2, 2);
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = 4;

  // Derive tangent-space Sobel normalMap + calibrated linear roughnessMap from bump heightfield
  const texW = 256;
  const texH = 256;
  const bData = bCtx.getImageData(0, 0, texW, texH).data;
  const normBytes = new Uint8Array(texW * texH * 4);
  const roughBytes = new Uint8Array(texW * texH * 4);
  const normalStrength =
    styleVariant === 'suede' || styleVariant === 'boucle' || styleVariant === 'forest_green_weave'
      ? 1.75
      : isLeather
        ? 2.25
        : 1.55;
  const isMatteNap =
    !isLeather ||
    styleVariant === 'suede' ||
    styleVariant === 'boucle' ||
    styleVariant === 'charcoal_knit' ||
    styleVariant === 'forest_green_weave';

  const hAt = (x: number, y: number) => {
    const wx = (x + texW) % texW;
    const wy = (y + texH) % texH;
    return bData[(wy * texW + wx) * 4] / 255;
  };

  for (let y = 0; y < texH; y++) {
    for (let x = 0; x < texW; x++) {
      const idx = (y * texW + x) * 4;
      const hL = hAt(x - 1, y);
      const hR = hAt(x + 1, y);
      const hD = hAt(x, y - 1);
      const hU = hAt(x, y + 1);
      const dx = (hL - hR) * normalStrength;
      const dy = (hD - hU) * normalStrength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);
      normBytes[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      normBytes[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      normBytes[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      normBytes[idx + 3] = 255;

      // Raised pebbles/tufts catch slightly crisper speculars; recessed seams/pores stay deeply matte
      const h = hAt(x, y);
      const roughVal = isMatteNap
        ? THREE.MathUtils.clamp(0.95 - (h - 0.5) * 0.24, 0.72, 0.98)
        : THREE.MathUtils.clamp(0.88 - h * 0.34, 0.52, 0.96);
      const rByte = Math.round(roughVal * 255);
      roughBytes[idx] = rByte;
      roughBytes[idx + 1] = rByte;
      roughBytes[idx + 2] = rByte;
      roughBytes[idx + 3] = 255;
    }
  }

  const normalMap = new THREE.DataTexture(normBytes, texW, texH, THREE.RGBAFormat);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(2, 2);
  normalMap.anisotropy = 4;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughBytes, texW, texH, THREE.RGBAFormat);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

  return {
    map,
    bumpMap,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createPedestalContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(0.78, 'rgba(0, 0, 0, 0.12)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSconceWashTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 128, 256);

  // Dual upward and downward architectural wall sconce light cones
  const upGrad = ctx.createRadialGradient(64, 128, 2, 64, 52, 92);
  upGrad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  upGrad.addColorStop(0.4, 'rgba(255, 255, 255, 0.35)');
  upGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = upGrad;
  ctx.fillRect(0, 0, 128, 128);

  const downGrad = ctx.createRadialGradient(64, 128, 2, 64, 204, 92);
  downGrad.addColorStop(0, 'rgba(255, 255, 255, 0.75)');
  downGrad.addColorStop(0.4, 'rgba(255, 255, 255, 0.3)');
  downGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = downGrad;
  ctx.fillRect(0, 128, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createExitSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#03120a';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 248, 88);

  ctx.fillStyle = '#10b981';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', 128, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  trackingPx: number,
): number {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((acc, w) => acc + w, 0) + Math.max(0, chars.length - 1) * trackingPx;
  let cursorX = centerX - totalWidth / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, cursorX, centerY);
    cursorX += widths[idx] + trackingPx;
  });
  return totalWidth;
}

export function createCarbonFiberTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#12151b';
  ctx.fillRect(0, 0, 256, 256);

  // Diagonal 2x2 twill carbon weave + subtle brushed directional grain
  const cell = 8;
  for (let y = 0; y < 256; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      const diag = ((x / cell) + (y / cell)) % 2 === 0;
      const grad = ctx.createLinearGradient(x, y, x + cell, y + cell);
      if (diag) {
        grad.addColorStop(0, '#1e242e');
        grad.addColorStop(0.5, '#2b323f');
        grad.addColorStop(1, '#151921');
      } else {
        grad.addColorStop(0, '#0d1016');
        grad.addColorStop(0.5, '#191e27');
        grad.addColorStop(1, '#0b0d12');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, cell, cell);
    }
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let y = 0; y < 256; y += 3) {
    ctx.fillRect(0, y, 256, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.anisotropy = 8;
  return tex;
}

export function createAmberVioletGradientTexture(reverse = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  if (reverse) {
    grad.addColorStop(0, '#6d28d9');
    grad.addColorStop(0.28, '#8b35a3');
    grad.addColorStop(0.55, '#d96b27');
    grad.addColorStop(0.82, '#ff981a');
    grad.addColorStop(1, '#ffb347');
  } else {
    grad.addColorStop(0, '#ffb347');
    grad.addColorStop(0.22, '#ff8f1c');
    grad.addColorStop(0.48, '#c24d66');
    grad.addColorStop(0.75, '#7c3aed');
    grad.addColorStop(1, '#5b21b6');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createCrimsonStormGradientTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 512, 0, 0);
  grad.addColorStop(0, '#ff1f38');
  grad.addColorStop(0.28, '#ef4444');
  grad.addColorStop(0.54, '#a64d68');
  grad.addColorStop(0.78, '#7c8ba1');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createAmberCoveWashTexture(
  stops: [string, string, string, string, string] = ['#ffd98a', '#ff9c1e', '#b8560e', '#421d08', '#181416'],
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // y=256 maps to UV v=0 (bottom recessed LED crease); y=0 maps to UV v=1 (top outer lip)
  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, stops[0]);
  grad.addColorStop(0.14, stops[1]);
  grad.addColorStop(0.42, stops[2]);
  grad.addColorStop(0.75, stops[3]);
  grad.addColorStop(1, stops[4]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createVioletCoveWashTexture(
  stops: [string, string, string, string, string] = ['#ebd8ff', '#a470ff', '#572ca3', '#211838', '#161820'],
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, stops[0]);
  grad.addColorStop(0.18, stops[1]);
  grad.addColorStop(0.46, stops[2]);
  grad.addColorStop(0.78, stops[3]);
  grad.addColorStop(1, stops[4]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createMarbleTrayTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#17191f';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle dark stone mottling
  for (let i = 0; i < 1800; i++) {
    const x = (i * 73) % 256;
    const y = (i * 131) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.2)';
    ctx.fillRect(x, y, 4, 3);
  }

  // Fine honed golden-amber & warm-ivory Nero Marquina mineral veins
  const veins = [
    { x0: 0, y0: 42, cx: 118, cy: 96, x1: 256, y1: 158, color: 'rgba(235, 186, 120, 0.34)', w: 1.5 },
    { x0: 18, y0: 256, cx: 144, cy: 140, x1: 242, y1: 0, color: 'rgba(244, 240, 232, 0.24)', w: 1.1 },
    { x0: 0, y0: 190, cx: 96, cy: 210, x1: 256, y1: 112, color: 'rgba(218, 142, 62, 0.28)', w: 1.2 },
    { x0: 84, y0: 0, cx: 168, cy: 128, x1: 210, y1: 256, color: 'rgba(255, 250, 240, 0.18)', w: 0.9 },
  ];
  veins.forEach((v) => {
    ctx.strokeStyle = v.color;
    ctx.lineWidth = v.w;
    ctx.beginPath();
    ctx.moveTo(v.x0, v.y0);
    ctx.quadraticCurveTo(v.cx, v.cy, v.x1, v.y1);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

export function createStandbyScreenTexture(
  theaterName: string,
  architectureStyle?: EnvironmentProfile['architectureStyle'],
  sideLightStyle?: SideLightStyle,
  _theaterId?: string,
  categoryLabel?: string,
  wallColor?: string,
  accentColor?: string,
): THREE.CanvasTexture {
  const W = 2048;
  const H = 1024;
  const cx = W / 2;
  const cy = H / 2;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const drawTitleBlock = (
    eyebrow: string,
    title: string,
    subtitle: string,
    primaryHex: string,
    accentHex: string,
    glowRgba: string,
    serifTitle = false,
  ) => {
    // Safe horizontal span ~1320px so wide names never clip on mobile or desktop
    const safeW = 1320;

    if (eyebrow) {
      ctx.font = '600 28px "Montserrat", "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = 'rgba(236, 240, 248, 0.78)';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 12;
      const ew = drawTrackedText(ctx, eyebrow.toUpperCase(), cx, cy - 118, 12);
      ctx.shadowBlur = 0;

      const span = 88;
      const gap = 24;
      ctx.strokeStyle = accentHex;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - ew / 2 - gap - span, cy - 118);
      ctx.lineTo(cx - ew / 2 - gap, cy - 118);
      ctx.moveTo(cx + ew / 2 + gap, cy - 118);
      ctx.lineTo(cx + ew / 2 + gap + span, cy - 118);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    let fontSize = serifTitle ? 110 : 104;
    const tracking = serifTitle ? 14 : 16;
    while (fontSize > 46) {
      ctx.font = serifTitle
        ? `800 ${fontSize}px "Cinzel", Georgia, serif`
        : `800 ${fontSize}px "Montserrat", "Plus Jakarta Sans", sans-serif`;
      const chars = Array.from(title.toUpperCase());
      const estW =
        chars.reduce((acc, ch) => acc + ctx.measureText(ch).width, 0) +
        (chars.length - 1) * tracking;
      if (estW <= safeW) break;
      fontSize -= 4;
    }

    ctx.fillStyle = primaryHex;
    ctx.shadowColor = glowRgba;
    ctx.shadowBlur = 32;
    drawTrackedText(ctx, title.toUpperCase(), cx, cy - 4, tracking);
    ctx.shadowBlur = 0;

    // Tapered ornamental divider
    const divY = cy + 84;
    const divGrad = ctx.createLinearGradient(cx - 280, divY, cx + 280, divY);
    divGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    divGrad.addColorStop(0.5, accentHex);
    divGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.strokeStyle = divGrad;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 280, divY);
    ctx.lineTo(cx + 280, divY);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, divY);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = accentHex;
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();

    if (subtitle) {
      ctx.fillStyle = accentHex;
      ctx.font = '600 28px "Montserrat", "Plus Jakarta Sans", sans-serif';
      drawTrackedText(ctx, subtitle.toUpperCase(), cx, cy + 136, 11);
    }
  };

  const drawStandbyArtwork = () => {
    ctx.clearRect(0, 0, W, H);

    // 1. The Deccan – Monsoon: Frameless stormy Deccan monsoon plateau & dark forested hills landscape
    if (sideLightStyle === 'deccan_basalt_monsoon') {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.56);
      skyGrad.addColorStop(0, '#2a3338');
      skyGrad.addColorStop(0.32, '#445158');
      skyGrad.addColorStop(0.68, '#6e7c82');
      skyGrad.addColorStop(1, '#414f4e');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H * 0.58);

      for (let i = 0; i < 42; i++) {
        const clX = ((i * 211 + 83) % (W + 300)) - 150;
        const clY = 40 + ((i * 97) % Math.floor(H * 0.42));
        const clR = 160 + ((i * 67) % 240);
        const isBrightPatch = i % 4 === 1;
        const clGrad = ctx.createRadialGradient(clX, clY, clR * 0.08, clX, clY, clR);
        clGrad.addColorStop(
          0,
          isBrightPatch ? 'rgba(176, 190, 194, 0.36)' : 'rgba(26, 32, 36, 0.46)',
        );
        clGrad.addColorStop(
          0.55,
          isBrightPatch ? 'rgba(130, 144, 148, 0.18)' : 'rgba(38, 46, 52, 0.22)',
        );
        clGrad.addColorStop(1, 'rgba(28, 34, 38, 0)');
        ctx.fillStyle = clGrad;
        ctx.beginPath();
        ctx.ellipse(clX, clY, clR * 1.45, clR * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#293933';
      ctx.beginPath();
      ctx.moveTo(0, H * 0.52);
      ctx.lineTo(W * 0.14, H * 0.46);
      ctx.lineTo(W * 0.42, H * 0.47);
      ctx.lineTo(W * 0.56, H * 0.51);
      ctx.lineTo(W * 0.72, H * 0.48);
      ctx.lineTo(W * 0.88, H * 0.49);
      ctx.lineTo(W, H * 0.53);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();

      const mistGrad = ctx.createLinearGradient(0, H * 0.42, 0, H * 0.62);
      mistGrad.addColorStop(0, 'rgba(145, 162, 162, 0)');
      mistGrad.addColorStop(0.5, 'rgba(135, 152, 150, 0.28)');
      mistGrad.addColorStop(1, 'rgba(22, 36, 30, 0)');
      ctx.fillStyle = mistGrad;
      ctx.fillRect(0, H * 0.42, W, H * 0.22);

      const valleyGrad = ctx.createLinearGradient(0, H * 0.5, 0, H);
      valleyGrad.addColorStop(0, '#203329');
      valleyGrad.addColorStop(0.38, '#17291f');
      valleyGrad.addColorStop(1, '#0a140f');
      ctx.fillStyle = valleyGrad;
      ctx.beginPath();
      ctx.moveTo(0, H * 0.56);
      ctx.quadraticCurveTo(W * 0.22, H * 0.5, W * 0.48, H * 0.58);
      ctx.quadraticCurveTo(W * 0.76, H * 0.64, W, H * 0.55);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(156, 178, 172, 0.28)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(W * 0.36, H * 0.96);
      ctx.bezierCurveTo(W * 0.44, H * 0.82, W * 0.34, H * 0.72, W * 0.46, H * 0.61);
      ctx.stroke();

      for (let i = 0; i < 190; i++) {
        const bx = (i * 173 + 29) % W;
        const depthT = ((i * 59) % 100) / 100;
        const by = H * (0.58 + depthT * 0.4);
        const bw = 22 + depthT * 52 + (i % 19);
        const bh = 10 + depthT * 26 + (i % 11);
        ctx.fillStyle =
          i % 3 === 0
            ? `rgba(16, 38, 27, ${0.42 + depthT * 0.35})`
            : i % 3 === 1
              ? `rgba(28, 56, 40, ${0.34 + depthT * 0.3})`
              : `rgba(8, 17, 12, ${0.46 + depthT * 0.36})`;
        ctx.beginPath();
        ctx.ellipse(bx, by, bw, bh, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const vig = ctx.createRadialGradient(cx, cy, W * 0.28, cx, cy, W * 0.66);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, 'rgba(2, 4, 5, 0.42)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
      return;
    }

    // 2. Surya Mandap Royal Heritage: Deep royal crimson & terracotta Indian Mandap arch crest with antiqued-gold Jali filigree
    if (sideLightStyle === 'indian_mandap_jali') {
      const bgGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 1180);
      bgGrad.addColorStop(0, '#5a1621');
      bgGrad.addColorStop(0.45, '#2b0b11');
      bgGrad.addColorStop(0.8, '#130609');
      bgGrad.addColorStop(1, '#070305');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle warm antiqued-gold Jali lattice watermark behind central crest
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.08)';
      ctx.lineWidth = 1.5;
      for (let gx = 128; gx < W; gx += 128) {
        for (let gy = 128; gy < H; gy += 128) {
          ctx.beginPath();
          ctx.moveTo(gx, gy - 44);
          ctx.lineTo(gx + 44, gy);
          ctx.lineTo(gx, gy + 44);
          ctx.lineTo(gx - 44, gy);
          ctx.closePath();
          ctx.stroke();
        }
      }

      // Warm golden aura framing royal Mandap arch
      const sunHalo = ctx.createRadialGradient(cx, cy - 20, 20, cx, cy - 20, 520);
      sunHalo.addColorStop(0, 'rgba(245, 176, 65, 0.28)');
      sunHalo.addColorStop(0.5, 'rgba(212, 175, 55, 0.1)');
      sunHalo.addColorStop(1, 'rgba(212, 175, 55, 0)');
      ctx.fillStyle = sunHalo;
      ctx.fillRect(cx - 540, cy - 480, 1080, 960);

      // Ornamental Mughal scalloped Mandap arch silhouette
      ctx.strokeStyle = 'rgba(245, 176, 65, 0.42)';
      ctx.lineWidth = 3.2;
      const aw = 470;
      ctx.beginPath();
      ctx.moveTo(cx - aw, H - 96);
      ctx.lineTo(cx - aw, cy + 120);
      ctx.quadraticCurveTo(cx - aw * 0.88, cy - 210, cx - aw * 0.34, cy - 265);
      ctx.quadraticCurveTo(cx, cy - 355, cx + aw * 0.34, cy - 265);
      ctx.quadraticCurveTo(cx + aw * 0.88, cy - 210, cx + aw, cy + 120);
      ctx.lineTo(cx + aw, H - 96);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(212, 175, 55, 0.2)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(72, 64, W - 144, H - 128);

      drawTitleBlock(
        'GRAND HERITAGE AUDITORIUM',
        'SURYA MANDAP',
        'ROYAL TERRACOTTA · CRIMSON · ANTIQUED GOLD',
        '#FFF3D6',
        '#F5B041',
        'rgba(245, 176, 65, 0.56)',
        true,
      );
      return;
    }

    // 3. ScreenX 270° Obsidian Panorama & ScreenX Multiplex 400
    if (architectureStyle === 'screenx' || sideLightStyle === 'screenx_silver_baffles') {
      const isSilver = sideLightStyle === 'screenx_silver_baffles';
      const slateGrad = ctx.createLinearGradient(0, 0, W, 0);
      if (isSilver) {
        slateGrad.addColorStop(0, '#18202c');
        slateGrad.addColorStop(0.5, '#273549');
        slateGrad.addColorStop(1, '#18202c');
      } else {
        slateGrad.addColorStop(0, '#1e2c40');
        slateGrad.addColorStop(0.22, '#253750');
        slateGrad.addColorStop(0.5, '#2d4360');
        slateGrad.addColorStop(0.78, '#253750');
        slateGrad.addColorStop(1, '#1e2c40');
      }
      ctx.fillStyle = slateGrad;
      ctx.fillRect(0, 0, W, H);

      const vGrad = ctx.createLinearGradient(0, 0, 0, H);
      vGrad.addColorStop(0, 'rgba(6, 10, 18, 0.72)');
      vGrad.addColorStop(0.22, 'rgba(8, 14, 24, 0.14)');
      vGrad.addColorStop(0.5, 'rgba(8, 14, 24, 0)');
      vGrad.addColorStop(0.78, 'rgba(8, 14, 24, 0.14)');
      vGrad.addColorStop(1, 'rgba(6, 10, 18, 0.78)');
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, W, H);

      if (!isSilver) {
        const horizonY = cy + 68;
        const towerCount = 26;
        for (let i = 0; i < towerCount; i++) {
          const tx = (i / towerCount) * W;
          const tw = 34 + ((i * 29) % 44);
          const th = 90 + ((i * 67) % 195);
          const distFromCenter = Math.abs(tx + tw * 0.5 - cx) / cx;
          const edgeFade = 1 - Math.pow(distFromCenter, 1.8) * 0.65;
          ctx.fillStyle = `rgba(11, 18, 30, ${0.42 * edgeFade})`;
          ctx.fillRect(tx, horizonY - th * 0.45, tw, th + 260);
          if (i % 2 === 0) {
            ctx.fillStyle = `rgba(34, 211, 238, ${0.22 * edgeFade})`;
            ctx.fillRect(tx + tw - 3, horizonY - th * 0.42, 2, th * 0.7);
          }
        }
      }

      ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
      for (let y = 0; y < H; y += 8) {
        for (let x = 0; x < W; x += 8) {
          ctx.fillRect(x, y, 2, 2);
        }
      }

      const horizonGlow = ctx.createLinearGradient(0, cy - 175, 0, cy + 175);
      horizonGlow.addColorStop(0, 'rgba(6, 182, 212, 0)');
      horizonGlow.addColorStop(0.4, 'rgba(6, 182, 212, 0.24)');
      horizonGlow.addColorStop(0.5, 'rgba(34, 211, 238, 0.52)');
      horizonGlow.addColorStop(0.6, 'rgba(6, 182, 212, 0.24)');
      horizonGlow.addColorStop(1, 'rgba(6, 182, 212, 0)');
      ctx.fillStyle = horizonGlow;
      ctx.fillRect(0, cy - 175, W, 350);

      const beamGrad = ctx.createLinearGradient(0, cy - 4, 0, cy + 4);
      beamGrad.addColorStop(0, 'rgba(103, 232, 249, 0)');
      beamGrad.addColorStop(0.5, 'rgba(165, 243, 252, 0.85)');
      beamGrad.addColorStop(1, 'rgba(103, 232, 249, 0)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(0, cy - 4, W, 8);

      ctx.strokeStyle = 'rgba(56, 224, 248, 0.34)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 118);
      ctx.lineTo(W, 118);
      ctx.moveTo(0, H - 118);
      ctx.lineTo(W, H - 118);
      ctx.stroke();

      const coreGlow = ctx.createRadialGradient(cx, cy, 24, cx, cy, 620);
      coreGlow.addColorStop(0, 'rgba(34, 211, 238, 0.38)');
      coreGlow.addColorStop(0.5, 'rgba(6, 182, 212, 0.14)');
      coreGlow.addColorStop(1, 'rgba(6, 182, 212, 0)');
      ctx.fillStyle = coreGlow;
      ctx.fillRect(cx - 640, cy - 320, 1280, 640);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 32px "Montserrat", "Plus Jakarta Sans", sans-serif';
      drawTrackedText(ctx, '270° MULTI-PROJECTION', cx, cy - 92, 16);

      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(34, 211, 238, 0.72)';
      ctx.shadowBlur = 32;
      ctx.font = '800 108px "Montserrat", "Plus Jakarta Sans", sans-serif';
      drawTrackedText(ctx, 'SCREENX', cx, cy + 8, 28);
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#67e8f9';
      ctx.font = '600 28px "Montserrat", "Plus Jakarta Sans", sans-serif';
      drawTrackedText(
        ctx,
        isSilver ? 'MULTIPLEX 400 PANORAMA' : 'OBSIDIAN PANORAMA',
        cx,
        cy + 98,
        14,
      );
      return;
    }

    // 4. Dolby Kakatiya Heritage: Dark temple stone field + glowing warm-amber cusped Kakatiya arch silhouette
    if (sideLightStyle === 'telugu_kakatiya_dolby') {
      const bgGrad = ctx.createRadialGradient(cx, cy, 30, cx, cy, 1150);
      bgGrad.addColorStop(0, '#2a1a0d');
      bgGrad.addColorStop(0.35, '#120d0c');
      bgGrad.addColorStop(0.75, '#070607');
      bgGrad.addColorStop(1, '#020203');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Concentric sacred Kakatiya lotus mandala + cusped temple arch silhouette
      const glow = ctx.createRadialGradient(cx, cy - 10, 18, cx, cy - 10, 440);
      glow.addColorStop(0, 'rgba(245, 166, 56, 0.24)');
      glow.addColorStop(0.55, 'rgba(212, 154, 69, 0.08)');
      glow.addColorStop(1, 'rgba(212, 154, 69, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - 460, cy - 460, 920, 920);

      // Glowing multi-cusped arch outline motif behind title
      ctx.strokeStyle = 'rgba(245, 166, 56, 0.34)';
      ctx.lineWidth = 3;
      const aw = 410;
      ctx.beginPath();
      ctx.moveTo(cx - aw, H - 90);
      ctx.lineTo(cx - aw, cy + 120);
      ctx.quadraticCurveTo(cx - aw * 0.9, cy - 130, cx - aw * 0.42, cy - 230);
      ctx.quadraticCurveTo(cx - aw * 0.14, cy - 340, cx, cy - 385);
      ctx.quadraticCurveTo(cx + aw * 0.14, cy - 340, cx + aw * 0.42, cy - 230);
      ctx.quadraticCurveTo(cx + aw * 0.9, cy - 130, cx + aw, cy + 120);
      ctx.lineTo(cx + aw, H - 90);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(212, 175, 55, 0.2)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy - 10, 290, 0, Math.PI * 2);
      ctx.stroke();

      drawTitleBlock(
        'DOLBY VISION · DOLBY ATMOS',
        'DOLBY KAKATIYA',
        'TELUGU HERITAGE REFERENCE HALL',
        '#FFF5DC',
        '#F5A638',
        'rgba(245, 166, 56, 0.52)',
        true,
      );
      return;
    }

    // 5. Dolby Veil 250 & 650: Eclipse corona
    if (sideLightStyle === 'cobalt_veil_laser_recess') {
      const isGreenGrey650 = (theaterName || '').includes('650');
      const bgGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 1120);
      bgGrad.addColorStop(0, isGreenGrey650 ? '#13241e' : '#191326');
      bgGrad.addColorStop(0.42, isGreenGrey650 ? '#0d1114' : '#0d0c14');
      bgGrad.addColorStop(1, '#030305');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      const corona = ctx.createLinearGradient(cx - 380, cy, cx + 380, cy);
      if (isGreenGrey650) {
        corona.addColorStop(0, 'rgba(16, 185, 129, 0.8)');
        corona.addColorStop(0.5, 'rgba(110, 231, 183, 0.58)');
        corona.addColorStop(1, 'rgba(156, 163, 175, 0.76)');
      } else {
        corona.addColorStop(0, 'rgba(245, 158, 11, 0.72)');
        corona.addColorStop(0.5, 'rgba(232, 121, 249, 0.55)');
        corona.addColorStop(1, 'rgba(139, 92, 246, 0.78)');
      }
      ctx.strokeStyle = corona;
      ctx.lineWidth = 10;
      ctx.shadowColor = isGreenGrey650 ? 'rgba(16, 185, 129, 0.55)' : 'rgba(168, 85, 247, 0.55)';
      ctx.shadowBlur = 42;
      ctx.beginPath();
      ctx.arc(cx, cy, 315, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;

      drawTitleBlock(
        'DOLBY CINEMA · CARBON ACOUSTICS',
        theaterName || 'DOLBY VEIL 250',
        'ECLIPSE REFERENCE AUDITORIUM',
        '#F8FAFC',
        isGreenGrey650 ? '#6EE7B7' : '#E0B06A',
        isGreenGrey650 ? 'rgba(16, 185, 129, 0.55)' : 'rgba(168, 85, 247, 0.55)',
        false,
      );
      return;
    }

    // 6. Arbor Sanctuary IMAX (Tree of Life): Warm glowing golden-amber canopy crest on deep walnut-espresso backdrop
    if (sideLightStyle === 'imax_tree_of_life') {
      const bgGrad = ctx.createRadialGradient(cx, cy - 20, 30, cx, cy, 1180);
      bgGrad.addColorStop(0, '#3a2515');
      bgGrad.addColorStop(0.38, '#1a1410');
      bgGrad.addColorStop(0.76, '#0b0a09');
      bgGrad.addColorStop(1, '#040404');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      const canopyGlow = ctx.createRadialGradient(cx, cy - 40, 20, cx, cy - 20, 620);
      canopyGlow.addColorStop(0, 'rgba(255, 210, 138, 0.28)');
      canopyGlow.addColorStop(0.5, 'rgba(255, 170, 68, 0.1)');
      canopyGlow.addColorStop(1, 'rgba(255, 170, 68, 0)');
      ctx.fillStyle = canopyGlow;
      ctx.fillRect(cx - 640, cy - 480, 1280, 960);

      // Symmetrical branching Tree of Life silhouette framing the focal crest
      ctx.strokeStyle = 'rgba(255, 196, 112, 0.34)';
      ctx.lineWidth = 4;
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.moveTo(cx + side * 420, H - 80);
        ctx.bezierCurveTo(
          cx + side * 400,
          cy + 140,
          cx + side * 380,
          cy - 120,
          cx + side * 140,
          cy - 320,
        );
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx + side * 365, cy + 40);
        ctx.quadraticCurveTo(cx + side * 520, cy - 110, cx + side * 660, cy - 230);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx + side * 315, cy - 110);
        ctx.quadraticCurveTo(cx + side * 450, cy - 220, cx + side * 590, cy - 330);
        ctx.stroke();
      });

      drawTitleBlock(
        'IMAX WITH LASER · BIOPHILIC SANCTUARY',
        'ARBOR SANCTUARY IMAX',
        'TREE OF LIFE · FOREST GREEN · WARM WALNUT',
        '#FFF4DE',
        '#FFBF69',
        'rgba(255, 170, 68, 0.56)',
        false,
      );
      return;
    }

    // 7. All Remaining IMAX Halls
    if (architectureStyle === 'imax') {
      const isAurora = sideLightStyle === 'aurora_ribbon_waves';
      const isAmber = sideLightStyle === 'horizon_tier_strips';
      const isReference400 = sideLightStyle === 'imax_wood_qrd_400';
      const isDecoImax = sideLightStyle === 'art_deco_navy_sunburst';
      const primaryGlow = isDecoImax
        ? '#d4af37'
        : isReference400
          ? '#f97316'
          : isAurora
            ? '#34d399'
            : isAmber
              ? '#f59e0b'
              : '#38bdf8';
      const secondaryGlow = isDecoImax
        ? '#ffb347'
        : isReference400
          ? '#ef4444'
          : isAurora
            ? '#38bdf8'
            : isAmber
              ? '#fbbf24'
              : '#60a5fa';

      const bgGrad = ctx.createRadialGradient(cx, cy, 30, cx, cy, 1180);
      bgGrad.addColorStop(
        0,
        isDecoImax
          ? '#0d1930'
          : isReference400
            ? '#1e130c'
            : isAurora
              ? '#0b2626'
              : isAmber
                ? '#241608'
                : '#081a38',
      );
      bgGrad.addColorStop(0.45, '#060912');
      bgGrad.addColorStop(1, '#020205');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Sweeping IMAX curved horizon arc
      ctx.strokeStyle = primaryGlow;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(cx, H * 1.15, W * 0.62, H * 0.72, 0, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      ctx.globalAlpha = 1;

      drawTitleBlock(
        isReference400
          ? 'IMAX REFERENCE · ACOUSTIC HALL'
          : 'IMAX WITH LASER · LARGE FORMAT',
        theaterName || 'IMAX CINEMA',
        categoryLabel || 'PANORAMIC STADIUM EXPERIENCE',
        '#FFFFFF',
        secondaryGlow,
        isReference400
          ? 'rgba(239, 68, 68, 0.52)'
          : isAurora
            ? 'rgba(52, 211, 153, 0.55)'
            : isAmber
              ? 'rgba(245, 158, 11, 0.55)'
              : 'rgba(56, 189, 248, 0.58)',
        false,
      );
      return;
    }

    // 7. All 4DX Motion Halls
    if (architectureStyle === '4dx') {
      const isArctic = sideLightStyle === 'arctic_parametric_fins' || sideLightStyle === 'glacier_hex_matrix';
      const isThunder = sideLightStyle === 'thunder_emerald_waves';
      const isKinetic250 = sideLightStyle === 'kinetic_slate_baffles_4dx';
      const accentHex = isKinetic250
        ? '#38bdf8'
        : isArctic
          ? '#22d3ee'
          : isThunder
            ? '#10b981'
            : '#ef4444';

      const bgGrad = ctx.createRadialGradient(cx, cy, 30, cx, cy, 1150);
      bgGrad.addColorStop(
        0,
        isKinetic250 ? '#112236' : isArctic ? '#0c2536' : isThunder ? '#0a261c' : '#2a090c',
      );
      bgGrad.addColorStop(0.48, '#080a10');
      bgGrad.addColorStop(1, '#020204');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      if (isKinetic250) {
        // Full edge-to-edge luminous widescreen ice-steel atmospheric cinema visual matching the slate-cyan auditorium palette
        const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
        skyGrad.addColorStop(0.0, '#1e2c3e');
        skyGrad.addColorStop(0.32, '#4d6b88');
        skyGrad.addColorStop(0.62, '#a7c4d8');
        skyGrad.addColorStop(0.84, '#6d8aa2');
        skyGrad.addColorStop(1.0, '#16202c');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, W, H);

        // Luminous volumetric cloud/mist corona behind center horizon
        const sunGlow = ctx.createRadialGradient(cx, cy - 30, 30, cx, cy - 30, 920);
        sunGlow.addColorStop(0.0, 'rgba(240, 250, 255, 0.92)');
        sunGlow.addColorStop(0.32, 'rgba(186, 230, 253, 0.58)');
        sunGlow.addColorStop(0.7, 'rgba(100, 145, 180, 0.22)');
        sunGlow.addColorStop(1.0, 'rgba(20, 32, 46, 0.0)');
        ctx.fillStyle = sunGlow;
        ctx.fillRect(0, 0, W, H);

        // Atmospheric faceted steel-slate terrain silhouettes framing bottom corners
        ctx.fillStyle = 'rgba(16, 24, 34, 0.88)';
        ctx.beginPath();
        ctx.moveTo(0, H);
        ctx.lineTo(0, H * 0.62);
        ctx.lineTo(W * 0.16, H * 0.72);
        ctx.lineTo(W * 0.34, H * 0.82);
        ctx.lineTo(W * 0.52, H * 0.87);
        ctx.lineTo(W * 0.72, H * 0.79);
        ctx.lineTo(W * 0.88, H * 0.66);
        ctx.lineTo(W, H * 0.58);
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();

        // Crisp subtle dark architectural vignette only at extreme corners
        const vig = ctx.createRadialGradient(cx, cy, W * 0.34, cx, cy, W * 0.72);
        vig.addColorStop(0, 'rgba(8, 12, 18, 0)');
        vig.addColorStop(1, 'rgba(6, 9, 14, 0.45)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);

        // Clean high-contrast centered theater typography
        ctx.fillStyle = '#0c1522';
        ctx.font = '700 28px "Montserrat", "Plus Jakarta Sans", sans-serif';
        drawTrackedText(ctx, '4DX KINETIC ARENA · 250 SEATS', cx, cy - 84, 14);

        ctx.fillStyle = '#08101b';
        ctx.shadowColor = 'rgba(255, 255, 255, 0.75)';
        ctx.shadowBlur = 24;
        ctx.font = '900 104px "Montserrat", "Plus Jakarta Sans", sans-serif';
        drawTrackedText(ctx, '4DX KINETIC', cx, cy + 10, 22);
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#14263a';
        ctx.font = '700 26px "Montserrat", "Plus Jakarta Sans", sans-serif';
        drawTrackedText(ctx, 'MOTION · WIND · ATMOS · CURVED LASER PROJECTION', cx, cy + 92, 12);
        return;
      }

      // Dynamic kinetic speed streaks matching 4DX fins/exoskeleton
      ctx.strokeStyle = accentHex;
      ctx.globalAlpha = 0.24;
      ctx.lineWidth = 4;
      for (let i = -4; i <= 4; i++) {
        const yOff = i * 54;
        ctx.beginPath();
        ctx.moveTo(120, cy + yOff + i * 18);
        ctx.lineTo(420, cy + yOff);
        ctx.moveTo(W - 120, cy + yOff - i * 18);
        ctx.lineTo(W - 420, cy + yOff);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      drawTitleBlock(
        '4DX MULTI-SENSORY MOTION ARENA',
        theaterName || '4DX CINEMA',
        'WIND · FOG · MOTION · ATMOS',
        '#F8FAFC',
        accentHex,
        isArctic
          ? 'rgba(34, 211, 238, 0.56)'
          : isThunder
            ? 'rgba(16, 185, 129, 0.56)'
            : 'rgba(239, 68, 68, 0.58)',
        false,
      );
      return;
    }

    // 8. All ICE Immersive Halls
    if (architectureStyle === 'ice') {
      const isAmber = sideLightStyle === 'ice_faceted_amber';
      const isCobalt = sideLightStyle === 'ice_faceted_cobalt';
      const accentHex = isAmber ? '#f59e0b' : isCobalt ? '#60a5fa' : '#22d3ee';

      const bgGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 1150);
      bgGrad.addColorStop(0, isAmber ? '#24180c' : '#0b182c');
      bgGrad.addColorStop(0.5, '#07090f');
      bgGrad.addColorStop(1, '#020305');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle faceted prism geometric polygon outlines echoing ICE peripheral panels
      ctx.strokeStyle = accentHex;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 2.5;
      [-1, 1].forEach((side) => {
        const bx = cx + side * 680;
        ctx.beginPath();
        ctx.moveTo(bx, 130);
        ctx.lineTo(bx + side * 140, cy);
        ctx.lineTo(bx, H - 130);
        ctx.lineTo(bx - side * 90, cy);
        ctx.closePath();
        ctx.stroke();
      });
      ctx.globalAlpha = 1;

      drawTitleBlock(
        'ICE · IMMERSIVE CINEMA EXPERIENCE',
        theaterName || 'ICE THEATER',
        'PERIPHERAL LIGHT ARCHITECTURE',
        '#FFFFFF',
        accentHex,
        'rgba(56, 189, 248, 0.48)',
        false,
      );
      return;
    }

    // 9. Beach Coastal Open-Air Cinemas
    if (architectureStyle === 'beach') {
      const isBio = sideLightStyle === 'beach_neon_palm_bollards';
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      if (isBio) {
        skyGrad.addColorStop(0, '#020617');
        skyGrad.addColorStop(0.58, '#082f49');
        skyGrad.addColorStop(1, '#042f2e');
      } else {
        skyGrad.addColorStop(0, '#13162b');
        skyGrad.addColorStop(0.52, '#5c2d38');
        skyGrad.addColorStop(0.75, '#c26d3a');
        skyGrad.addColorStop(1, '#101828');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      drawTitleBlock(
        'OPEN-AIR COASTAL AMPHITHEATER',
        theaterName || 'BEACH CINEMA',
        isBio ? 'BIOLUMINESCENT SURF & STARLIGHT' : 'TWILIGHT OCEAN COVE',
        '#FFFBEB',
        isBio ? '#22d3ee' : '#fbbf24',
        isBio ? 'rgba(34, 211, 238, 0.55)' : 'rgba(251, 191, 36, 0.55)',
        true,
      );
      return;
    }

    // 10. All Other Standard 2D, Dolby & Private Luxury Halls (tailored using interior colors & motif)
    const wallHex = wallColor || '#d4af37';
    const accHex = accentColor || '#f5c451';
    const isPrivate = architectureStyle === 'private';
    const isDolby = architectureStyle === 'dolby';
    const isBiophilic = sideLightStyle === 'biophilic_crystalline_moss';
    const isParametric = sideLightStyle === 'parametric_obsidian_waves';
    const isArtDeco = sideLightStyle === 'art_deco_navy_sunburst';

    const bgGrad = ctx.createRadialGradient(cx, cy - 10, 30, cx, cy, 1120);
    if (isBiophilic) {
      bgGrad.addColorStop(0, '#1b2b1e');
      bgGrad.addColorStop(0.42, '#0f1612');
      bgGrad.addColorStop(1, '#040605');
    } else if (isParametric) {
      bgGrad.addColorStop(0, '#221436');
      bgGrad.addColorStop(0.42, '#0e0f16');
      bgGrad.addColorStop(1, '#030306');
    } else if (isArtDeco) {
      bgGrad.addColorStop(0, '#152544');
      bgGrad.addColorStop(0.45, '#091122');
      bgGrad.addColorStop(1, '#02040a');
    } else if (isDolby) {
      bgGrad.addColorStop(0, '#1a1520');
      bgGrad.addColorStop(0.4, '#0a0b10');
      bgGrad.addColorStop(1, '#020204');
    } else if (isPrivate) {
      bgGrad.addColorStop(0, '#281d15');
      bgGrad.addColorStop(0.44, '#120e0b');
      bgGrad.addColorStop(1, '#040303');
    } else {
      bgGrad.addColorStop(0, '#291614');
      bgGrad.addColorStop(0.44, '#100c0f');
      bgGrad.addColorStop(1, '#030305');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle interior-matched geometric motif
    ctx.strokeStyle = wallHex;
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 2.5;
    if (isArtDeco) {
      for (let i = -5; i <= 5; i++) {
        ctx.beginPath();
        ctx.moveTo(cx, H);
        ctx.lineTo(cx + i * 240, 0);
        ctx.stroke();
      }
    } else if (isParametric) {
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(0, cy - 190 + i * 76);
        ctx.bezierCurveTo(W * 0.32, cy - 260 + i * 76, W * 0.68, cy - 110 + i * 76, W, cy - 190 + i * 76);
        ctx.stroke();
      }
    } else {
      ctx.strokeRect(86, 86, W - 172, H - 172);
      ctx.globalAlpha = 0.12;
      ctx.strokeRect(108, 108, W - 216, H - 216);
    }
    ctx.globalAlpha = 1;

    const eyebrow = isDolby
      ? 'DOLBY VISION · DOLBY ATMOS'
      : isPrivate
        ? 'PRIVATE SCREENING SALON'
        : isBiophilic
          ? 'BIOPHILIC ACOUSTIC AUDITORIUM'
          : isParametric
            ? 'PARAMETRIC GRAND AUDITORIUM'
            : 'SIGNATURE CINEMA AUDITORIUM';

    drawTitleBlock(
      eyebrow,
      theaterName || 'AURELIA CINEMA',
      categoryLabel || 'REFERENCE SOUND & PROJECTION',
      '#FAF6EC',
      accHex,
      'rgba(212, 175, 55, 0.42)',
      isPrivate || architectureStyle === 'classic',
    );
  };

  drawStandbyArtwork();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    document.fonts.ready.then(() => {
      drawStandbyArtwork();
      tex.needsUpdate = true;
    });
  }

  return tex;
}

export function createScreenXSideStandbyTexture(
  side: -1 | 1 = 1,
  isSilverMatte = false,
): THREE.CanvasTexture {
  const W = 2048;
  const H = 512;
  const cy = H * 0.5;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const drawSidePanorama = () => {
    ctx.clearRect(0, 0, W, H);

    if (isSilverMatte) {
      // Smooth continuous micro-perforated matte silver-grey acoustic screen fabric with zero seams or fixtures
      const silverGrad = ctx.createLinearGradient(0, 0, W, 0);
      silverGrad.addColorStop(0, '#9ba3b0');
      silverGrad.addColorStop(0.35, '#8f97a5');
      silverGrad.addColorStop(1, '#848c9a');
      ctx.fillStyle = silverGrad;
      ctx.fillRect(0, 0, W, H);

      const vShade = ctx.createLinearGradient(0, 0, 0, H);
      vShade.addColorStop(0, 'rgba(20, 24, 34, 0.14)');
      vShade.addColorStop(0.15, 'rgba(20, 24, 34, 0.03)');
      vShade.addColorStop(0.5, 'rgba(255, 255, 255, 0.02)');
      vShade.addColorStop(0.85, 'rgba(20, 24, 34, 0.03)');
      vShade.addColorStop(1, 'rgba(20, 24, 34, 0.16)');
      ctx.fillStyle = vShade;
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.055)';
      for (let y = 0; y < H; y += 6) {
        for (let x = 0; x < W; x += 6) {
          ctx.fillRect(x, y, 1.5, 1.5);
        }
      }
      return;
    }

    // Seamless edge match at x=0 (#1e2c40) tapering smoothly into deep obsidian-slate toward rear (x=W)
    const bgGrad = ctx.createLinearGradient(0, 0, W, 0);
    bgGrad.addColorStop(0, '#1e2c40');
    bgGrad.addColorStop(0.28, '#1a2638');
    bgGrad.addColorStop(0.65, '#141d2c');
    bgGrad.addColorStop(1, '#0e1420');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Matching vertical studio vignette (exact proportion to main standby 1024px canvas)
    const vGrad = ctx.createLinearGradient(0, 0, 0, H);
    vGrad.addColorStop(0, 'rgba(6, 10, 18, 0.72)');
    vGrad.addColorStop(0.22, 'rgba(8, 14, 24, 0.14)');
    vGrad.addColorStop(0.5, 'rgba(8, 14, 24, 0)');
    vGrad.addColorStop(0.78, 'rgba(8, 14, 24, 0.14)');
    vGrad.addColorStop(1, 'rgba(6, 10, 18, 0.78)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, W, H);

    // Continuous cyberpunk architectural perspective vista extending seamlessly from curved corner
    const horizonY = cy + 34;
    const buildingCount = 34;
    for (let i = 0; i < buildingCount; i++) {
      const t = i / buildingCount;
      const bx = t * W;
      const bw = 28 + ((i * 23) % 44);
      const bh = 48 + ((i * 41) % 135);
      const fade = 1 - Math.pow(t, 1.35) * 0.72;
      // Leave clean margin at x=0..30 so front corner edge match stays 100% pure gradient
      const cornerRamp = Math.min(1, bx / 48);
      const alpha = 0.44 * fade * cornerRamp;

      ctx.fillStyle = `rgba(10, 16, 28, ${alpha})`;
      ctx.fillRect(bx, horizonY - bh * 0.45, bw, bh + 150);

      if (i % 3 === 1) {
        ctx.fillStyle = `rgba(34, 211, 238, ${0.26 * fade * cornerRamp})`;
        ctx.fillRect(bx + 2, horizonY - bh * 0.42, 2, bh * 0.68);
      }

      ctx.fillStyle = `rgba(165, 243, 252, ${0.2 * fade * cornerRamp})`;
      for (let wy = horizonY - bh * 0.35; wy < horizonY + 70; wy += 10) {
        for (let wx = bx + 5; wx < bx + bw - 6; wx += 8) {
          if (((wx + wy + i) % 5) < 2) {
            ctx.fillRect(wx, wy, 3, 3);
          }
        }
      }
    }

    // Continuous panoramic cyan horizon glow fading gently toward rear
    const horizonGlow = ctx.createLinearGradient(0, cy - 88, 0, cy + 88);
    horizonGlow.addColorStop(0, 'rgba(6, 182, 212, 0)');
    horizonGlow.addColorStop(0.4, 'rgba(6, 182, 212, 0.24)');
    horizonGlow.addColorStop(0.5, 'rgba(34, 211, 238, 0.52)');
    horizonGlow.addColorStop(0.6, 'rgba(6, 182, 212, 0.24)');
    horizonGlow.addColorStop(1, 'rgba(6, 182, 212, 0)');
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, cy - 88, W, 176);

    // Mask horizon beam opacity smoothly toward far rear
    const beamHGrad = ctx.createLinearGradient(0, 0, W, 0);
    beamHGrad.addColorStop(0, 'rgba(165, 243, 252, 0.85)');
    beamHGrad.addColorStop(0.45, 'rgba(103, 232, 249, 0.58)');
    beamHGrad.addColorStop(0.85, 'rgba(34, 211, 238, 0.22)');
    beamHGrad.addColorStop(1, 'rgba(34, 211, 238, 0.08)');
    ctx.fillStyle = beamHGrad;
    ctx.fillRect(0, cy - 2, W, 4);

    // Continuous top & bottom architectural framing hairlines aligned at 118/1024 & 906/1024
    const topY = (118 / 1024) * H;
    const botY = H - topY;
    const hairlineGrad = ctx.createLinearGradient(0, 0, W, 0);
    hairlineGrad.addColorStop(0, 'rgba(56, 224, 248, 0.34)');
    hairlineGrad.addColorStop(0.65, 'rgba(56, 224, 248, 0.18)');
    hairlineGrad.addColorStop(1, 'rgba(56, 224, 248, 0.06)');
    ctx.strokeStyle = hairlineGrad;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, topY);
    ctx.lineTo(W, topY);
    ctx.moveTo(0, botY);
    ctx.lineTo(W, botY);
    ctx.stroke();

    // Crisp subtle SCREENX wing emblem oriented cleanly left-to-right from inside the auditorium
    ctx.save();
    if (side === -1) {
      ctx.translate(640, 92);
      ctx.scale(-1, 1);
    } else {
      ctx.translate(440, 92);
    }
    ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
    ctx.shadowColor = 'rgba(34, 211, 238, 0.55)';
    ctx.shadowBlur = 16;
    ctx.font = '800 34px "Montserrat", "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('S C R E E N X', 0, 0);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(103, 232, 249, 0.6)';
    ctx.font = '600 13px "Montserrat", "Plus Jakarta Sans", sans-serif';
    ctx.fillText('270° PANORAMIC WING', 2, 30);
    ctx.restore();
  };

  drawSidePanorama();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    document.fonts.ready.then(() => {
      drawSidePanorama();
      tex.needsUpdate = true;
    });
  }

  return tex;
}

export function createSpeakerGrilleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Dark anodized perforated steel sheet base with subtle brushed horizontal sheen
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#1c1f27');
  bg.addColorStop(0.5, '#171a21');
  bg.addColorStop(1, '#1e222b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle metallic micro-grain streaks
  for (let y = 0; y < 512; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.024)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, 512, 1);
  }

  // Staggered hexagonal perforated acoustic grille holes with chamfered highlight rims
  const spacingX = 16;
  const spacingY = 14;
  const holeR = 5.4;

  for (let row = -1; row < 40; row++) {
    const cy = row * spacingY;
    const xOffset = (row % 2) * (spacingX * 0.5);
    for (let col = -1; col < 36; col++) {
      const cx = col * spacingX + xOffset;

      // Subtle upper-rim chamfer highlight on punched steel edge
      ctx.fillStyle = 'rgba(255, 255, 255, 0.085)';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + Math.PI / 6;
        const px = cx + Math.cos(a) * (holeR + 0.7);
        const py = cy + 0.6 + Math.sin(a) * (holeR + 0.7);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      // Deep dark acoustic cavity perforation
      ctx.fillStyle = '#030406';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + Math.PI / 6;
        const px = cx + Math.cos(a) * holeR;
        const py = cy + Math.sin(a) * holeR;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 5);
  return tex;
}

export function createRowMarkerTexture(rowLabel: string, accentHex = '#38bdf8'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#06080c';
  ctx.fillRect(0, 0, 96, 96);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 76, 76);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(rowLabel, 48, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCurtainTexture(baseHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 24) {
    const grad = ctx.createLinearGradient(x, 0, x + 24, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0.68)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.14)');
    grad.addColorStop(0.8, 'rgba(0,0,0,0.42)');
    grad.addColorStop(1, 'rgba(0,0,0,0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, 24, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.anisotropy = 4;
  return tex;
}

export function createPosterLightboxTexture(theaterName: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 384);
  grad.addColorStop(0, '#0a0e1a');
  grad.addColorStop(0.55, '#1b1410');
  grad.addColorStop(1, '#070709');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 384);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 155, 62, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, 228, 356);

  ctx.fillStyle = '#f4f1ea';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('AURELIA PREMIERE', 128, 290);

  ctx.fillStyle = accentHex;
  ctx.font = '600 13px sans-serif';
  ctx.fillText(theaterName.toUpperCase().slice(0, 20), 128, 322);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEntranceSignTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070a10';
  ctx.fillRect(0, 0, 256, 72);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 64);

  ctx.fillStyle = '#e5f0ff';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AUDITORIUM', 128, 37);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function deriveNormalAndRoughnessMapsFromBump(
  bumpTex: THREE.CanvasTexture,
  normalStrength: number,
  minRough: number,
  maxRough: number,
  anisotropy = 8,
): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  const srcCanvas = bumpTex.image as HTMLCanvasElement;
  const texW = srcCanvas.width;
  const texH = srcCanvas.height;
  const ctx = srcCanvas.getContext('2d')!;
  const bData = ctx.getImageData(0, 0, texW, texH).data;
  const normBytes = new Uint8Array(texW * texH * 4);
  const roughBytes = new Uint8Array(texW * texH * 4);

  const hAt = (x: number, y: number) => {
    const wx = (x + texW) % texW;
    const wy = (y + texH) % texH;
    return bData[(wy * texW + wx) * 4] / 255;
  };

  for (let y = 0; y < texH; y++) {
    for (let x = 0; x < texW; x++) {
      const idx = (y * texW + x) * 4;
      const hL = hAt(x - 1, y);
      const hR = hAt(x + 1, y);
      const hD = hAt(x, y - 1);
      const hU = hAt(x, y + 1);
      const dx = (hL - hR) * normalStrength;
      const dy = (hD - hU) * normalStrength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);
      normBytes[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      normBytes[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      normBytes[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      normBytes[idx + 3] = 255;

      const h = hAt(x, y);
      const roughVal = THREE.MathUtils.clamp(maxRough - h * (maxRough - minRough), minRough, maxRough);
      const rByte = Math.round(roughVal * 255);
      roughBytes[idx] = rByte;
      roughBytes[idx + 1] = rByte;
      roughBytes[idx + 2] = rByte;
      roughBytes[idx + 3] = 255;
    }
  }

  const normalMap = new THREE.DataTexture(normBytes, texW, texH, THREE.RGBAFormat);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = bumpTex.wrapS;
  normalMap.wrapT = bumpTex.wrapT;
  normalMap.repeat.copy(bumpTex.repeat);
  normalMap.anisotropy = anisotropy;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughBytes, texW, texH, THREE.RGBAFormat);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = bumpTex.wrapS;
  roughnessMap.wrapT = bumpTex.wrapT;
  roughnessMap.repeat.copy(bumpTex.repeat);
  roughnessMap.anisotropy = anisotropy;
  roughnessMap.needsUpdate = true;

  return { normalMap, roughnessMap };
}

export function createBrushedMetalTextures(anisotropy = 8): BrushedMetalTextureSet {
  const texW = 256;
  const texH = 256;
  const hField = new Float32Array(texW * texH);

  for (let y = 0; y < texH; y++) {
    const rowSeed = Math.sin(y * 12.9898) * 43758.5453;
    const bandBias = (rowSeed - Math.floor(rowSeed) - 0.5) * 0.55;
    for (let x = 0; x < texW; x++) {
      const fine =
        Math.sin(x * 0.14 + y * 2.1) * 0.18 +
        Math.sin(x * 0.05 + y * 5.7) * 0.14 +
        Math.cos(x * 0.27 - y * 3.4) * 0.12;
      hField[y * texW + x] = THREE.MathUtils.clamp(0.5 + bandBias * 0.55 + fine * 0.5, 0, 1);
    }
  }

  const normBytes = new Uint8Array(texW * texH * 4);
  const roughBytes = new Uint8Array(texW * texH * 4);
  for (let y = 0; y < texH; y++) {
    const ym = (y - 1 + texH) % texH;
    const yp = (y + 1) % texH;
    for (let x = 0; x < texW; x++) {
      const xm = (x - 1 + texW) % texW;
      const xp = (x + 1) % texW;
      const dx = (hField[y * texW + xm] - hField[y * texW + xp]) * 0.9;
      const dy = (hField[ym * texW + x] - hField[yp * texW + x]) * 1.45;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);
      const idx = (y * texW + x) * 4;
      normBytes[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      normBytes[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      normBytes[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      normBytes[idx + 3] = 255;

      const rByte = Math.round(
        THREE.MathUtils.clamp(0.22 + (1 - hField[y * texW + x]) * 0.16, 0.18, 0.42) * 255,
      );
      roughBytes[idx] = rByte;
      roughBytes[idx + 1] = rByte;
      roughBytes[idx + 2] = rByte;
      roughBytes[idx + 3] = 255;
    }
  }

  const normalMap = new THREE.DataTexture(normBytes, texW, texH, THREE.RGBAFormat);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(3, 3);
  normalMap.anisotropy = anisotropy;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughBytes, texW, texH, THREE.RGBAFormat);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);
  roughnessMap.anisotropy = anisotropy;
  roughnessMap.needsUpdate = true;

  return {
    normalMap,
    roughnessMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createAuditoriumTextures(
  env: EnvironmentProfile,
  theaterName: string,
  accentHex = '#38bdf8',
  sideLightStyle?: SideLightStyle,
): AuditoriumTextureSet {
  const carpetMap = createCarpetTexture(env, sideLightStyle);
  const carpetBumpMap = createCarpetBumpTexture(sideLightStyle);
  const { normalMap: carpetNormalMap, roughnessMap: carpetRoughnessMap } =
    deriveNormalAndRoughnessMapsFromBump(carpetBumpMap, 1.85, 0.84, 0.99, 8);
  const wallMap = createAcousticWallTexture(env, sideLightStyle);
  const wallBumpMap = createAcousticWallBumpTexture(env, sideLightStyle);
  const { normalMap: wallNormalMap, roughnessMap: wallRoughnessMap } =
    deriveNormalAndRoughnessMapsFromBump(wallBumpMap, 2.05, 0.78, 0.97, 8);
  const exitSignMap = createExitSignTexture();
  const standbyScreenMap = createStandbyScreenTexture(
    theaterName,
    env.architectureStyle,
    sideLightStyle,
  );
  const speakerGrilleMap = createSpeakerGrilleTexture();
  const curtainBase =
    env.curtainColor ??
    (env.architectureStyle === 'classic'
      ? '#4b0d17'
      : env.architectureStyle === 'imax'
        ? '#0f2347'
        : env.architectureStyle === 'ice'
          ? '#0A0A0D'
          : env.architectureStyle === 'private'
            ? '#2a1d17'
            : '#111420');
  const curtainMap = createCurtainTexture(curtainBase);
  const posterMap = createPosterLightboxTexture(theaterName, accentHex);
  const entranceSignMap = createEntranceSignTexture(accentHex);
  const sconceWashMap = createSconceWashTexture();

  return {
    carpetMap,
    carpetBumpMap,
    carpetNormalMap,
    carpetRoughnessMap,
    wallMap,
    wallBumpMap,
    wallNormalMap,
    wallRoughnessMap,
    exitSignMap,
    standbyScreenMap,
    speakerGrilleMap,
    curtainMap,
    posterMap,
    entranceSignMap,
    sconceWashMap,
    dispose: () => {
      carpetMap.dispose();
      carpetBumpMap.dispose();
      carpetNormalMap.dispose();
      carpetRoughnessMap.dispose();
      wallMap.dispose();
      wallBumpMap.dispose();
      wallNormalMap.dispose();
      wallRoughnessMap.dispose();
      exitSignMap.dispose();
      standbyScreenMap.dispose();
      speakerGrilleMap.dispose();
      curtainMap.dispose();
      posterMap.dispose();
      entranceSignMap.dispose();
      sconceWashMap.dispose();
    },
  };
}

export interface JaliLatticeTextureSet {
  map: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates seamless intricate non-reflective matte antiqued-gold Indian Mughal Jali latticework
 * with crisp octagonal-star & geometric cusp cutouts via paired color map + alpha mask.
 */
export function createJaliLatticeTexture(): JaliLatticeTextureSet {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const alphaCanvas = document.createElement('canvas');
  alphaCanvas.width = size;
  alphaCanvas.height = size;
  const aCtx = alphaCanvas.getContext('2d')!;

  // Matte antiqued-gold carved Jali lattice tone
  const goldGrad = cCtx.createLinearGradient(0, 0, size, size);
  goldGrad.addColorStop(0, '#9e7c3f');
  goldGrad.addColorStop(0.5, '#8a692f');
  goldGrad.addColorStop(1, '#9a773a');
  cCtx.fillStyle = goldGrad;
  cCtx.fillRect(0, 0, size, size);

  // Subtle carved sandstone micro-grain
  for (let i = 0; i < 4800; i++) {
    const px = (i * 79) % size;
    const py = (i * 137) % size;
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(255, 232, 200, 0.06)' : 'rgba(28, 18, 8, 0.08)';
    cCtx.fillRect(px, py, 2, 2);
  }

  // Opaque lattice background (white = solid antiqued-gold rib, black = pierced cutout)
  aCtx.fillStyle = '#ffffff';
  aCtx.fillRect(0, 0, size, size);

  const cell = 64;
  const drawOctaStarCutout = (cx: number, cy: number, rOuter: number, rInner: number) => {
    aCtx.fillStyle = '#000000';
    aCtx.beginPath();
    const pts = 16;
    for (let i = 0; i < pts; i++) {
      const a = (i * Math.PI * 2) / pts;
      const rad = i % 2 === 0 ? rOuter : rInner;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) aCtx.moveTo(px, py);
      else aCtx.lineTo(px, py);
    }
    aCtx.closePath();
    aCtx.fill();

    // Inner stone filigree ring preserved inside each star medallion
    aCtx.fillStyle = '#ffffff';
    aCtx.beginPath();
    aCtx.arc(cx, cy, rInner * 0.44, 0, Math.PI * 2);
    aCtx.fill();

    aCtx.fillStyle = '#000000';
    aCtx.beginPath();
    aCtx.arc(cx, cy, rInner * 0.2, 0, Math.PI * 2);
    aCtx.fill();

    // Subtle carved edge shadow on color canvas around cutouts
    cCtx.strokeStyle = 'rgba(42, 26, 12, 0.5)';
    cCtx.lineWidth = 2.2;
    cCtx.beginPath();
    for (let i = 0; i < pts; i++) {
      const a = (i * Math.PI * 2) / pts;
      const rad = i % 2 === 0 ? rOuter : rInner;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) cCtx.moveTo(px, py);
      else cCtx.lineTo(px, py);
    }
    cCtx.closePath();
    cCtx.stroke();
  };

  for (let y = cell * 0.5; y < size; y += cell) {
    for (let x = cell * 0.5; x < size; x += cell) {
      drawOctaStarCutout(x, y, 22, 14);
    }
  }
  // Corner/edge diamond-petal cutouts bridging adjacent tiles
  for (let y = 0; y <= size; y += cell) {
    for (let x = 0; x <= size; x += cell) {
      aCtx.fillStyle = '#000000';
      aCtx.beginPath();
      aCtx.moveTo(x, y - 11);
      aCtx.lineTo(x + 11, y);
      aCtx.lineTo(x, y + 11);
      aCtx.lineTo(x - 11, y);
      aCtx.closePath();
      aCtx.fill();
    }
  }

  // Outer carved molding frame lines
  cCtx.strokeStyle = '#6c5124';
  cCtx.lineWidth = 5;
  cCtx.strokeRect(2.5, 2.5, size - 5, size - 5);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const alphaMap = new THREE.CanvasTexture(alphaCanvas);
  alphaMap.wrapS = THREE.RepeatWrapping;
  alphaMap.wrapT = THREE.RepeatWrapping;
  alphaMap.anisotropy = 8;

  return {
    map,
    alphaMap,
    dispose: () => {
      map.dispose();
      alphaMap.dispose();
    },
  };
}

/**
 * Smooth horizontal Gaussian neon-purple glow texture for recessed vertical S-wave
 * channel canyons in Obsidian Wave 550 (bright lavender-white core fading across violet cheeks).
 */
export function createVioletChannelGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, '#07050c');
  grad.addColorStop(0.16, '#1f0b38');
  grad.addColorStop(0.32, '#5b21b6');
  grad.addColorStop(0.44, '#a855f7');
  grad.addColorStop(0.5, '#f3e8ff');
  grad.addColorStop(0.56, '#a855f7');
  grad.addColorStop(0.68, '#5b21b6');
  grad.addColorStop(0.84, '#1f0b38');
  grad.addColorStop(1.0, '#07050c');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Crisp matte-black suspended acoustic T-bar grid tile texture for modern commercial auditorium ceilings.
 */
export function createTBarCeilingGridTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Dark slate perforated mineral acoustic ceiling field
  ctx.fillStyle = '#171c25';
  ctx.fillRect(0, 0, size, size);

  // Subtle acoustic micro-perforation stipple
  for (let i = 0; i < 6400; i++) {
    const px = (i * 73 + (i % 19) * 11) % size;
    const py = (i * 131 + (i % 23) * 7) % size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(42, 50, 64, 0.28)' : 'rgba(6, 8, 12, 0.52)';
    ctx.fillRect(px, py, 2, 2);
  }

  // Crisp 4x4 dark-slate suspended T-bar grid rails
  const step = size / 4;
  ctx.strokeStyle = '#333b4a';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 4; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Fine dark inner shadow seam flanking T-bars
  ctx.strokeStyle = '#090c12';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      ctx.strokeRect(i * step + 3, j * step + 3, step - 6, step - 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 11);
  tex.anisotropy = 8;
  return tex;
}

/**
 * High-relief preserved moss / stabilized lichen cluster diffuse & bump textures
 * for Sylva Moss 250 polygonal crystalline acoustic wall panels.
 */
export function createMossFoliageTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 512;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const mCtx = mapCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Base deep moss crevice fill
  mCtx.fillStyle = '#8b8b8b';
  mCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, size, size);

  const hash = (a: number, b: number) => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // Multi-scale organic coral-like moss tufts wrapped across edges for seamless tiling
  const drawTuft = (cx: number, cy: number, rad: number, bright: number, dark: number) => {
    for (let ox = -size; ox <= size; ox += size) {
      for (let oy = -size; oy <= size; oy += size) {
        const x = cx + ox;
        const y = cy + oy;
        if (x < -rad || x > size + rad || y < -rad || y > size + rad) continue;

        // Shadow pore beneath tuft
        mCtx.fillStyle = `rgb(${dark},${dark},${dark})`;
        mCtx.beginPath();
        mCtx.arc(x + 1.5, y + 2.0, rad * 1.05, 0, Math.PI * 2);
        mCtx.fill();

        // Highlight tuft crown
        mCtx.fillStyle = `rgb(${bright},${bright},${bright})`;
        mCtx.beginPath();
        mCtx.arc(x, y, rad * 0.78, 0, Math.PI * 2);
        mCtx.fill();

        // Matching bump height gradient
        const grad = bCtx.createRadialGradient(x, y, 0, x, y, rad);
        grad.addColorStop(0, `rgb(${Math.min(255, bright + 24)},${Math.min(255, bright + 24)},${Math.min(255, bright + 24)})`);
        grad.addColorStop(0.65, `rgb(${Math.max(40, bright - 40)},${Math.max(40, bright - 40)},${Math.max(40, bright - 40)})`);
        grad.addColorStop(1, 'rgba(32,32,32,0)');
        bCtx.fillStyle = grad;
        bCtx.beginPath();
        bCtx.arc(x, y, rad, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  };

  // Coarse foliage clusters
  for (let i = 0; i < 620; i++) {
    const cx = hash(i, 1) * size;
    const cy = hash(i, 2) * size;
    const rad = 6 + hash(i, 3) * 11;
    const bright = Math.round(165 + hash(i, 4) * 70);
    const dark = Math.round(62 + hash(i, 5) * 42);
    drawTuft(cx, cy, rad, bright, dark);
  }

  // Fine granular lichen stipple
  for (let i = 0; i < 3600; i++) {
    const cx = hash(i, 11) * size;
    const cy = hash(i, 12) * size;
    const rad = 1.6 + hash(i, 13) * 3.4;
    const val = hash(i, 14) > 0.42 ? Math.round(195 + hash(i, 15) * 58) : Math.round(45 + hash(i, 16) * 48);
    mCtx.fillStyle = `rgb(${val},${val},${val})`;
    mCtx.fillRect(cx, cy, rad, rad);

    bCtx.fillStyle = `rgb(${val},${val},${val})`;
    bCtx.fillRect(cx, cy, rad, rad);
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Matte dark-espresso/charcoal suspended acoustic tile ceiling texture with subtle micro-grid seams.
 */
export function createEspressoAcousticTileCeilingTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#151311';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6000; i++) {
    const px = (i * 79 + (i % 17) * 13) % size;
    const py = (i * 137 + (i % 23) * 11) % size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(38, 34, 30, 0.26)' : 'rgba(6, 5, 4, 0.5)';
    ctx.fillRect(px, py, 2, 2);
  }

  const step = size / 4;
  ctx.strokeStyle = '#25211d';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = 8;
  return tex;
}

/**
 * Smooth asymmetric cyan-blue channel wash texture for IMAX Cobalt Horizon
 * diagonal recessed light slots grazing adjacent dark acoustic wave panels.
 */
export function createImaxCyanChannelWashTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, '#04070c');
  grad.addColorStop(0.24, '#072240');
  grad.addColorStop(0.45, '#0ea5e9');
  grad.addColorStop(0.5, '#e0f7ff');
  grad.addColorStop(0.55, '#0ea5e9');
  grad.addColorStop(0.76, '#072240');
  grad.addColorStop(1.0, '#04070c');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * High-contrast illuminated "IMAX with Laser" architectural wall plaque texture
 * mounted on the dark acoustic front side-wall margin flanking the screen.
 */
export function createImaxWithLaserSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;

  // Matte anodized dark charcoal plaque background
  ctx.fillStyle = '#0e131d';
  ctx.fillRect(0, 0, 640, 240);

  // Subtle brushed metal highlight border
  ctx.strokeStyle = '#243045';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 632, 232);

  // Soft backlit blue halo behind IMAX lettering
  const halo = ctx.createRadialGradient(320, 102, 24, 320, 102, 270);
  halo.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
  halo.addColorStop(0.55, 'rgba(37, 99, 235, 0.16)');
  halo.addColorStop(1, 'rgba(14, 19, 29, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 640, 240);

  // Crisp glowing "IMAX" block wordmark
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 112px "Arial Black", Impact, sans-serif';
  ctx.shadowColor = '#38bdf8';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#60a5fa';
  ctx.fillText('IMAX', 320, 98);
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#e0f2fe';
  ctx.fillText('IMAX', 320, 98);
  ctx.restore();

  // "with Laser" subtitle aligned neatly below the right half
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = '600 34px "Segoe UI", Arial, sans-serif';
  ctx.shadowColor = '#38bdf8';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#dbeafe';
  ctx.fillText('with Laser', 486, 174);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Matte obsidian-charcoal acoustic tile grid texture for IMAX Cobalt Horizon ceiling soffits & central tray.
 */
export function createImaxAcousticTileCeilingTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c1018';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 5400; i++) {
    const px = (i * 83 + (i % 19) * 11) % size;
    const py = (i * 139 + (i % 23) * 9) % size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(30, 40, 58, 0.24)' : 'rgba(3, 5, 9, 0.48)';
    ctx.fillRect(px, py, 2, 2);
  }

  const step = size / 4;
  ctx.strokeStyle = '#19202e';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 10);
  tex.anisotropy = 8;
  return tex;
}

export interface TeluguWallPanelTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates full-height cusped-arch monolithic stone/acoustic bas-relief artwork panels (0..9)
 * in dark slate-charcoal & warm umber stone tones with dramatic warm-amber perimeter halo
 * backlighting hugging the exact multi-cusped Kakatiya/Charminar arch contour.
 */
export function createTeluguHeritageWallPanelTextures(
  variant: number,
): TeluguWallPanelTextureSet {
  const W = 768;
  const H = 1536;

  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = W;
  mapCanvas.height = H;
  const ctx = mapCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Base monolithic dark slate-charcoal stone / acoustic stone surface
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#1e1918');
  bgGrad.addColorStop(0.45, '#252020');
  bgGrad.addColorStop(1, '#181517');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, W, H);

  // Subtle carved stone mineral grain & micro-acoustic porosity
  for (let i = 0; i < 14000; i++) {
    const px = (i * 97 + (i % 23) * 13) % W;
    const py = (i * 179 + (i % 19) * 17) % H;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 232, 204, 0.022)' : 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(px, py, 2, 2);
    bCtx.fillStyle = i % 2 === 0 ? '#8a8a8a' : '#747474';
    bCtx.fillRect(px, py, 2, 2);
  }

  // Compute exact multi-cusped Charminar / Kakatiya arch contour inside canvas space
  // Note: canvas Y=0 is TOP (arch crown), Y=H is BOTTOM (floor)
  const marginX = W * 0.11;
  const xL = marginX;
  const xR = W - marginX;
  const cx = W * 0.5;
  const archSpanHalf = cx - xL;
  const springTopY = H * 0.42; // 58% up from bottom
  const crownTopY = H * 0.08;  // Peak near top of arch

  const traceCuspedArchPath = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    c.moveTo(xL, H);
    c.lineTo(xL, springTopY);
    // Scalloped 3-cusp upward curve to sharp ogee temple peak
    c.quadraticCurveTo(xL + archSpanHalf * 0.08, springTopY - (springTopY - crownTopY) * 0.36, xL + archSpanHalf * 0.32, springTopY - (springTopY - crownTopY) * 0.48);
    c.quadraticCurveTo(xL + archSpanHalf * 0.52, springTopY - (springTopY - crownTopY) * 0.72, xL + archSpanHalf * 0.74, crownTopY + (springTopY - crownTopY) * 0.18);
    c.quadraticCurveTo(cx - archSpanHalf * 0.08, crownTopY + 14, cx, crownTopY);
    c.quadraticCurveTo(cx + archSpanHalf * 0.08, crownTopY + 14, xR - archSpanHalf * 0.74, crownTopY + (springTopY - crownTopY) * 0.18);
    c.quadraticCurveTo(xR - archSpanHalf * 0.52, springTopY - (springTopY - crownTopY) * 0.72, xR - archSpanHalf * 0.32, springTopY - (springTopY - crownTopY) * 0.48);
    c.quadraticCurveTo(xR - archSpanHalf * 0.08, springTopY - (springTopY - crownTopY) * 0.36, xR, springTopY);
    c.lineTo(xR, H);
    c.closePath();
  };

  // Clip to inside of arch and apply rich warm-amber indirect perimeter halo glow!
  ctx.save();
  traceCuspedArchPath(ctx);
  ctx.clip();

  // Warm ambient stone wash strongest along the cusped arch perimeter, fading softly toward center
  traceCuspedArchPath(ctx);
  ctx.strokeStyle = 'rgba(180, 108, 42, 0.28)';
  ctx.lineWidth = 175;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(232, 148, 62, 0.34)';
  ctx.lineWidth = 96;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 194, 106, 0.52)';
  ctx.lineWidth = 42;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 226, 168, 0.72)';
  ctx.lineWidth = 14;
  ctx.stroke();

  // Soft overhead crown amber bloom pool right under the cusped peak
  const crownGlow = ctx.createRadialGradient(cx, crownTopY + 120, 10, cx, crownTopY + 210, 320);
  crownGlow.addColorStop(0, 'rgba(255, 202, 122, 0.42)');
  crownGlow.addColorStop(0.55, 'rgba(196, 118, 44, 0.14)');
  crownGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = crownGlow;
  ctx.fillRect(0, 0, W, H * 0.55);

  const motifType = ((variant % 10) + 10) % 10;

  // Helpers to carve crisp bas-relief artwork (dark shadow groove + subtle warm stone rim + strong bump relief)
  const carveStroke = (fn: (c: CanvasRenderingContext2D) => void, lineW: number) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.translate(3, 4);
    ctx.strokeStyle = 'rgba(8, 6, 7, 0.72)';
    ctx.lineWidth = lineW + 2;
    fn(ctx);
    ctx.restore();

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(235, 192, 142, 0.24)';
    ctx.lineWidth = Math.max(1.5, lineW * 0.72);
    fn(ctx);
    ctx.restore();

    bCtx.save();
    bCtx.lineCap = 'round';
    bCtx.lineJoin = 'round';
    bCtx.strokeStyle = '#c8c8c8';
    bCtx.lineWidth = lineW + 1.5;
    fn(bCtx);
    bCtx.restore();
  };

  const carveFill = (fn: (c: CanvasRenderingContext2D) => void) => {
    ctx.save();
    ctx.translate(3, 4);
    ctx.fillStyle = 'rgba(7, 5, 6, 0.65)';
    fn(ctx);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(54, 42, 36, 0.55)';
    fn(ctx);
    ctx.restore();

    bCtx.save();
    bCtx.fillStyle = '#484848';
    fn(bCtx);
    bCtx.restore();
  };

  if (motifType === 0 || motifType === 9) {
    // 0 & 9: Flowing full-height Kalamkari botanical floral vines, stems & lotus petals
    const flip = motifType === 9 ? -1 : 1;
    for (let strand = -1; strand <= 1; strand += 2) {
      carveStroke((c) => {
        c.beginPath();
        for (let t = 0; t <= 1; t += 0.02) {
          const py = H * 0.22 + t * (H * 0.7);
          const px = cx + flip * (strand * 95 + Math.sin(t * Math.PI * 3.2 + strand) * 78);
          if (t === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.stroke();
      }, 6);
    }

    // Lush curling Kalamkari tendrils & large lotus blossoms
    const nodes = [0.3, 0.44, 0.58, 0.72, 0.85];
    nodes.forEach((nt, ni) => {
      const ny = H * nt;
      const nx = cx + flip * Math.sin(nt * Math.PI * 3.1) * 95;
      const rad = 54 + (ni % 2) * 16;

      // Leaf curls branching left and right
      [-1, 1].forEach((dir) => {
        carveStroke((c) => {
          c.beginPath();
          c.moveTo(nx, ny);
          c.bezierCurveTo(
            nx + dir * 110,
            ny - 45,
            nx + dir * 165,
            ny + 35,
            nx + dir * 120,
            ny + 95,
          );
          c.stroke();
        }, 4.5);
      });

      // Multi-petal lotus blossom
      for (let p = 0; p < 8; p++) {
        const ang = (p * Math.PI) / 4;
        carveStroke((c) => {
          c.save();
          c.translate(nx, ny);
          c.rotate(ang);
          c.beginPath();
          c.moveTo(0, 12);
          c.quadraticCurveTo(22, rad * 0.55, 0, rad);
          c.quadraticCurveTo(-22, rad * 0.55, 0, 12);
          c.stroke();
          c.restore();
        }, 3.5);
      }
    });
  } else if (motifType === 1 || motifType === 4) {
    // 1 & 4: Kondapalli geometric jali lattice bands + large central carved diamond medallion
    const drawLatticeBand = (yTop: number, bandH: number) => {
      const rows = 5;
      const cols = 10;
      const dx = (xR - xL - 80) / cols;
      const dy = bandH / rows;
      carveStroke((c) => {
        c.strokeRect(xL + 36, yTop, xR - xL - 72, bandH);
        for (let r = 0; r < rows; r++) {
          for (let col = 0; col < cols; col++) {
            const px = xL + 40 + (col + 0.5) * dx;
            const py = yTop + (r + 0.5) * dy;
            c.beginPath();
            c.moveTo(px, py - dy * 0.42);
            c.lineTo(px + dx * 0.42, py);
            c.lineTo(px, py + dy * 0.42);
            c.lineTo(px - dx * 0.42, py);
            c.closePath();
            c.stroke();
          }
        }
      }, 3);
    };

    drawLatticeBand(H * 0.34, H * 0.14);
    drawLatticeBand(H * 0.72, H * 0.16);

    // Ornate central faceted diamond mandala
    const my = H * 0.6;
    [168, 126, 84, 42].forEach((r, idx) => {
      carveStroke((c) => {
        c.beginPath();
        c.moveTo(cx, my - r);
        c.lineTo(cx + r, my);
        c.lineTo(cx, my + r);
        c.lineTo(cx - r, my);
        c.closePath();
        c.stroke();
        if (idx === 1) {
          c.beginPath();
          c.arc(cx, my, r * 0.58, 0, Math.PI * 2);
          c.stroke();
        }
      }, idx === 0 ? 5.5 : 3.5);
    });
  } else if (motifType === 2) {
    // 2: Towering symmetrical Peacock Feather plumage carving
    const baseOriginY = H * 0.92;
    const plumes = [
      { tx: cx, ty: H * 0.35, s: 1.15 },
      { tx: cx - 108, ty: H * 0.43, s: 0.95 },
      { tx: cx + 108, ty: H * 0.43, s: 0.95 },
      { tx: cx - 155, ty: H * 0.58, s: 0.85 },
      { tx: cx + 155, ty: H * 0.58, s: 0.85 },
      { tx: cx - 72, ty: H * 0.54, s: 0.9 },
      { tx: cx + 72, ty: H * 0.54, s: 0.9 },
      { tx: cx, ty: H * 0.57, s: 1.0 },
    ];
    plumes.forEach((p) => {
      carveStroke((c) => {
        c.beginPath();
        c.moveTo(cx, baseOriginY);
        c.quadraticCurveTo(p.tx * 0.5 + cx * 0.5, (p.ty + baseOriginY) * 0.5, p.tx, p.ty);
        c.stroke();

        // Fine barbs radiating off stem
        for (let b = 0.25; b <= 0.9; b += 0.14) {
          const sx = THREE.MathUtils.lerp(cx, p.tx, b);
          const sy = THREE.MathUtils.lerp(baseOriginY, p.ty, b);
          c.beginPath();
          c.moveTo(sx, sy);
          c.lineTo(sx - 44 * p.s, sy - 38 * p.s);
          c.moveTo(sx, sy);
          c.lineTo(sx + 44 * p.s, sy - 38 * p.s);
          c.stroke();
        }
      }, 3);

      // Concentric peacock eye ocelli
      [58 * p.s, 36 * p.s, 18 * p.s].forEach((rad, ri) => {
        carveStroke((c) => {
          c.beginPath();
          c.ellipse(p.tx, p.ty, rad * 0.72, rad, 0, 0, Math.PI * 2);
          c.stroke();
        }, ri === 0 ? 4.5 : 3);
      });
    });
  } else if (motifType === 3 || motifType === 7) {
    // 3 & 7: Monumental Kakatiya concentric Mandala Chakra wheel relief
    const my = H * 0.58;
    const rings = [225, 185, 142, 96, 48];
    rings.forEach((r, ri) => {
      carveStroke((c) => {
        c.beginPath();
        c.arc(cx, my, r, 0, Math.PI * 2);
        c.stroke();
      }, ri === 0 ? 6 : 3.5);
    });

    const spokes = motifType === 7 ? 16 : 12;
    for (let i = 0; i < spokes; i++) {
      const ang = (i * Math.PI * 2) / spokes;
      carveStroke((c) => {
        c.save();
        c.translate(cx, my);
        c.rotate(ang);
        c.beginPath();
        c.moveTo(0, 48);
        c.quadraticCurveTo(28, 130, 0, 185);
        c.quadraticCurveTo(-28, 130, 0, 48);
        c.stroke();
        c.beginPath();
        c.moveTo(0, 185);
        c.lineTo(0, 225);
        c.stroke();
        c.restore();
      }, 3.2);
    }

    // Stepped temple frieze band across bottom
    carveStroke((c) => {
      c.strokeRect(xL + 44, H * 0.84, xR - xL - 88, 72);
    }, 4);
  } else if (motifType === 5) {
    // 5 (Right foreground): Sculpted Kakatiya Thousand-Pillar Lotus Torana & Stepped Temple Pillar Bas-Relief (no text)
    const drawStarLotus = (lx: number, ly: number, radius: number, petals: number) => {
      for (let p = 0; p < petals; p++) {
        const ang = (p * Math.PI * 2) / petals;
        carveStroke((c) => {
          c.save();
          c.translate(lx, ly);
          c.rotate(ang);
          c.beginPath();
          c.moveTo(0, radius * 0.22);
          c.quadraticCurveTo(radius * 0.26, radius * 0.65, 0, radius);
          c.quadraticCurveTo(-radius * 0.26, radius * 0.65, 0, radius * 0.22);
          c.stroke();
          c.restore();
        }, 3.2);
      }
      carveStroke((c) => {
        c.beginPath();
        c.arc(lx, ly, radius * 0.24, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.arc(lx, ly, radius * 1.06, 0, Math.PI * 2);
        c.stroke();
      }, 4);
    };

    // Twin vertical temple torana pilasters framing 3 stacked star-lotus medallions
    [-1, 1].forEach((side) => {
      const px = cx + side * 172;
      carveFill((c) => {
        c.fillRect(px - 16, H * 0.36, 32, H * 0.52);
      });
      carveStroke((c) => {
        c.strokeRect(px - 16, H * 0.36, 32, H * 0.52);
        c.strokeRect(px - 28, H * 0.34, 56, 26);
        c.strokeRect(px - 28, H * 0.86, 56, 28);
      }, 3.5);
    });

    // Horizontal architectural stone courses & triple stacked carved temple lotus rosettes
    carveStroke((c) => {
      [H * 0.34, H * 0.52, H * 0.70, H * 0.88].forEach((jy) => {
        c.beginPath();
        c.moveTo(xL, jy);
        c.lineTo(xR, jy);
        c.stroke();
      });
    }, 3.2);

    drawStarLotus(cx, H * 0.43, 86, 12);
    drawStarLotus(cx, H * 0.61, 108, 16);
    drawStarLotus(cx, H * 0.79, 86, 12);
  } else {
    // 6 & 8: Carved Kakatiya Thousand-Pillar Shrine Gateway bas-relief
    const gx = cx;
    const gBaseY = H * 0.87;
    const gW = 360;
    const gH = H * 0.48;
    const gTopY = gBaseY - gH;

    // Stepped temple plinth base
    [0, 1, 2].forEach((step) => {
      const sw = gW + (2 - step) * 44;
      carveFill((c) => {
        c.fillRect(gx - sw * 0.5, gBaseY - step * 34 - 30, sw, 30);
      });
      carveStroke((c) => {
        c.strokeRect(gx - sw * 0.5, gBaseY - step * 34 - 30, sw, 30);
      }, 3.5);
    });

    // Twin carved sanctum pillars & recessed sanctum shrine doorway
    const pOffset = gW * 0.36;
    [-1, 1].forEach((side) => {
      carveFill((c) => {
        c.fillRect(gx + side * pOffset - 26, gTopY + 95, 52, gH - 190);
      });
      carveStroke((c) => {
        c.strokeRect(gx + side * pOffset - 26, gTopY + 95, 52, gH - 190);
        c.strokeRect(gx + side * pOffset - 38, gTopY + 75, 76, 22);
      }, 3.5);
    });

    // Tiered ornate Kakatiya stepped lintel & kalash crown
    [0, 1, 2].forEach((ti) => {
      const lw = gW * (1.06 - ti * 0.16);
      const ly = gTopY + (2 - ti) * 32;
      carveFill((c) => {
        c.fillRect(gx - lw * 0.5, ly, lw, 28);
      });
      carveStroke((c) => {
        c.strokeRect(gx - lw * 0.5, ly, lw, 28);
      }, 3.5);
    });

    // Central carved archway & temple icon silhouette inside shrine
    carveStroke((c) => {
      c.beginPath();
      c.arc(gx, gBaseY - 210, 56, Math.PI, 0);
      c.lineTo(gx + 56, gBaseY - 98);
      c.lineTo(gx - 56, gBaseY - 98);
      c.closePath();
      c.stroke();

      // Delicate temple deity/lotus silhouette inside doorway
      c.beginPath();
      c.arc(gx, gBaseY - 195, 22, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.moveTo(gx - 30, gBaseY - 102);
      c.quadraticCurveTo(gx, gBaseY - 185, gx + 30, gBaseY - 102);
      c.stroke();
    }, 4);
  }

  ctx.restore();

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 8;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

export interface DeccanBasaltTextureSet {
  basaltMap: THREE.CanvasTexture;
  basaltBumpMap: THREE.CanvasTexture;
  emeraldFabricMap: THREE.CanvasTexture;
  emeraldFabricBumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates dark fractured black Deccan basalt mineral strata textures and deep
 * emerald micro-perforated acoustic fabric maps etched with organic rainwater &
 * river contour lines (purely natural geological/landscape textures, no bright colors).
 */
export function createDeccanBasaltWallTextures(variant = 0): DeccanBasaltTextureSet {
  const W = 512;
  const H = 512;

  const basaltCanvas = document.createElement('canvas');
  basaltCanvas.width = W;
  basaltCanvas.height = H;
  const sCtx = basaltCanvas.getContext('2d')!;

  const basaltBumpCanvas = document.createElement('canvas');
  basaltBumpCanvas.width = W;
  basaltBumpCanvas.height = H;
  const sbCtx = basaltBumpCanvas.getContext('2d')!;

  // Fractured dark charcoal-basalt rock mineral base with crisp weathered slate facets
  const grad = sCtx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#252d35');
  grad.addColorStop(0.5, '#343f49');
  grad.addColorStop(1, '#1b2229');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, W, H);

  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, W, H);

  // Angular volcanic stone cleavage planes & craggy fractures
  for (let i = 0; i < 64; i++) {
    const x0 = (i * 97 + variant * 53) % W;
    const y0 = (i * 149 + variant * 89) % H;
    const dx = (i % 2 === 0 ? 1 : -1) * (34 + ((i * 17) % 68));
    const dy = (i % 3 === 0 ? 1 : -1) * (28 + ((i * 23) % 62));
    sCtx.fillStyle = i % 3 === 0 ? 'rgba(110, 126, 140, 0.45)' : 'rgba(6, 9, 12, 0.54)';
    sCtx.beginPath();
    sCtx.moveTo(x0, y0);
    sCtx.lineTo(x0 + dx, y0 + dy * 0.35);
    sCtx.lineTo(x0 + dx * 0.45, y0 + dy);
    sCtx.closePath();
    sCtx.fill();

    sbCtx.fillStyle = i % 2 === 0 ? '#c4c4c4' : '#282828';
    sbCtx.beginPath();
    sbCtx.moveTo(x0, y0);
    sbCtx.lineTo(x0 + dx, y0 + dy * 0.35);
    sbCtx.lineTo(x0 + dx * 0.45, y0 + dy);
    sbCtx.closePath();
    sbCtx.fill();
  }

  for (let i = 0; i < 8400; i++) {
    const px = (i * 89 + variant * 37) % W;
    const py = (i * 157 + variant * 61) % H;
    const sz = 1.4 + (i % 3);
    sCtx.fillStyle = i % 4 === 0 ? 'rgba(178, 196, 206, 0.16)' : 'rgba(3, 5, 7, 0.42)';
    sCtx.fillRect(px, py, sz, sz);
    sbCtx.fillStyle = i % 2 === 0 ? '#aeaeae' : '#404040';
    sbCtx.fillRect(px, py, sz, sz);
  }

  // Deep forest-emerald vertical-seamed acoustic fabric wall panels (subtle architectural shadow seams, zero wide black stripes)
  const emCanvas = document.createElement('canvas');
  emCanvas.width = 512;
  emCanvas.height = 512;
  const eCtx = emCanvas.getContext('2d')!;

  const emBumpCanvas = document.createElement('canvas');
  emBumpCanvas.width = 512;
  emBumpCanvas.height = 512;
  const ebCtx = emBumpCanvas.getContext('2d')!;

  const emGrad = eCtx.createLinearGradient(0, 0, 0, 512);
  emGrad.addColorStop(0, '#124637');
  emGrad.addColorStop(0.45, '#1b5f4b');
  emGrad.addColorStop(1, '#103e30');
  eCtx.fillStyle = emGrad;
  eCtx.fillRect(0, 0, 512, 512);

  ebCtx.fillStyle = '#848484';
  ebCtx.fillRect(0, 0, 512, 512);

  // Fine matte acoustic fabric micro-weave
  for (let y = 0; y < 512; y += 4) {
    eCtx.fillStyle = y % 8 === 0 ? 'rgba(54, 152, 122, 0.08)' : 'rgba(4, 15, 11, 0.12)';
    eCtx.fillRect(0, y, 512, 2);
  }
  for (let y = 4; y < 512; y += 6) {
    for (let x = 4; x < 512; x += 6) {
      eCtx.fillStyle = 'rgba(2, 10, 8, 0.16)';
      eCtx.fillRect(x, y, 2, 2);
      ebCtx.fillStyle = '#686868';
      ebCtx.fillRect(x, y, 2, 2);
    }
  }

  // Crisp 2px vertical architectural panel joints (2 panels per 512px tile, repeated cleanly across wall)
  [0, 256].forEach((jx) => {
    eCtx.fillStyle = '#08231b';
    eCtx.fillRect(jx, 0, 2, 512);
    eCtx.fillStyle = 'rgba(72, 178, 144, 0.18)';
    eCtx.fillRect(jx + 2, 0, 1, 512);

    ebCtx.fillStyle = '#383838';
    ebCtx.fillRect(jx, 0, 2, 512);
  });

  const basaltMap = new THREE.CanvasTexture(basaltCanvas);
  basaltMap.colorSpace = THREE.SRGBColorSpace;
  basaltMap.wrapS = THREE.RepeatWrapping;
  basaltMap.wrapT = THREE.RepeatWrapping;
  basaltMap.repeat.set(2, 2);
  basaltMap.anisotropy = 8;

  const basaltBumpMap = new THREE.CanvasTexture(basaltBumpCanvas);
  basaltBumpMap.wrapS = THREE.RepeatWrapping;
  basaltBumpMap.wrapT = THREE.RepeatWrapping;
  basaltBumpMap.repeat.set(2, 2);
  basaltBumpMap.anisotropy = 8;

  const emeraldFabricMap = new THREE.CanvasTexture(emCanvas);
  emeraldFabricMap.colorSpace = THREE.SRGBColorSpace;
  emeraldFabricMap.wrapS = THREE.RepeatWrapping;
  emeraldFabricMap.wrapT = THREE.RepeatWrapping;
  emeraldFabricMap.repeat.set(7, 1);
  emeraldFabricMap.anisotropy = 8;

  const emeraldFabricBumpMap = new THREE.CanvasTexture(emBumpCanvas);
  emeraldFabricBumpMap.wrapS = THREE.RepeatWrapping;
  emeraldFabricBumpMap.wrapT = THREE.RepeatWrapping;
  emeraldFabricBumpMap.repeat.set(7, 1);
  emeraldFabricBumpMap.anisotropy = 8;

  return {
    basaltMap,
    basaltBumpMap,
    emeraldFabricMap,
    emeraldFabricBumpMap,
    dispose: () => {
      basaltMap.dispose();
      basaltBumpMap.dispose();
      emeraldFabricMap.dispose();
      emeraldFabricBumpMap.dispose();
    },
  };
}

export interface DeccanWaterfallTextureSet {
  canyonStoneMap: THREE.CanvasTexture;
  waterStreamMap: THREE.CanvasTexture;
  waterBumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates stratified weathered Deccan canyon rock textures and silky braided
 * flowing water-stream diffuse + bump maps for The Deccan – Monsoon side walls.
 */
export function createDeccanWaterfallTextures(): DeccanWaterfallTextureSet {
  const W = 256;
  const H = 512;

  // 1. Stratified warm-dark canyon stone texture for sculpted waterfall banks
  const stoneCanvas = document.createElement('canvas');
  stoneCanvas.width = W;
  stoneCanvas.height = H;
  const stCtx = stoneCanvas.getContext('2d')!;

  stCtx.fillStyle = '#786857';
  stCtx.fillRect(0, 0, W, H);

  for (let i = 0; i < 96; i++) {
    const x = (i * 29) % W;
    const w = 4 + (i % 14);
    stCtx.fillStyle =
      i % 3 === 0
        ? 'rgba(182, 162, 138, 0.34)'
        : i % 3 === 1
          ? 'rgba(26, 21, 17, 0.44)'
          : 'rgba(116, 100, 84, 0.28)';
    stCtx.fillRect(x, 0, w, H);
  }
  for (let i = 0; i < 4200; i++) {
    const px = (i * 71) % W;
    const py = (i * 137) % H;
    stCtx.fillStyle = i % 3 === 0 ? 'rgba(205, 186, 162, 0.22)' : 'rgba(12, 10, 8, 0.38)';
    stCtx.fillRect(px, py, 2, 3);
  }

  // 2. Silky cascading water stream diffuse & bump textures (flows vertically along V)
  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = W;
  waterCanvas.height = H;
  const wCtx = waterCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d')!;

  const baseGrad = wCtx.createLinearGradient(0, 0, W, 0);
  baseGrad.addColorStop(0.0, '#1d2d2a');
  baseGrad.addColorStop(0.25, '#35534d');
  baseGrad.addColorStop(0.5, '#476d65');
  baseGrad.addColorStop(0.75, '#35534d');
  baseGrad.addColorStop(1.0, '#1d2d2a');
  wCtx.fillStyle = baseGrad;
  wCtx.fillRect(0, 0, W, H);

  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, W, H);

  // Flowing braided water filaments & misty aerated cascade ribbons
  for (let i = 0; i < 190; i++) {
    const cx = ((i * 53 + 17) % (W - 12)) + 6;
    const cy = (i * 89) % H;
    const len = 54 + ((i * 37) % 150);
    const width = 1.8 + (i % 5) * 1.05;
    const bright = i % 3 === 0;

    const grad = wCtx.createLinearGradient(cx, cy, cx, cy + len);
    grad.addColorStop(0, 'rgba(218, 245, 240, 0)');
    grad.addColorStop(0.32, bright ? 'rgba(240, 252, 248, 0.72)' : 'rgba(164, 210, 200, 0.38)');
    grad.addColorStop(0.7, bright ? 'rgba(235, 242, 232, 0.56)' : 'rgba(130, 178, 168, 0.28)');
    grad.addColorStop(1, 'rgba(218, 245, 240, 0)');

    wCtx.strokeStyle = grad;
    wCtx.lineWidth = width;
    for (const dyWrap of [-H, 0, H]) {
      wCtx.beginPath();
      wCtx.moveTo(cx, cy + dyWrap);
      wCtx.bezierCurveTo(
        cx + Math.sin(i) * 6,
        cy + len * 0.33 + dyWrap,
        cx - Math.cos(i) * 6,
        cy + len * 0.66 + dyWrap,
        cx,
        cy + len + dyWrap,
      );
      wCtx.stroke();
    }

    bCtx.strokeStyle = bright ? 'rgba(245, 245, 245, 0.58)' : 'rgba(38, 38, 38, 0.42)';
    bCtx.lineWidth = width + 0.9;
    for (const dyWrap of [-H, 0, H]) {
      bCtx.beginPath();
      bCtx.moveTo(cx, cy + dyWrap);
      bCtx.bezierCurveTo(
        cx + Math.sin(i) * 6,
        cy + len * 0.33 + dyWrap,
        cx - Math.cos(i) * 6,
        cy + len * 0.66 + dyWrap,
        cx,
        cy + len + dyWrap,
      );
      bCtx.stroke();
    }
  }

  // Crisp aerated whitewater cascade shelf ripples across the waterfall flow
  for (let y = 0; y < H; y += 28) {
    wCtx.fillStyle = 'rgba(236, 248, 244, 0.16)';
    wCtx.fillRect(0, y, W, 3.5);
    bCtx.fillStyle = 'rgba(225, 225, 225, 0.34)';
    bCtx.fillRect(0, y, W, 4.5);
  }

  const canyonStoneMap = new THREE.CanvasTexture(stoneCanvas);
  canyonStoneMap.colorSpace = THREE.SRGBColorSpace;
  canyonStoneMap.wrapS = THREE.RepeatWrapping;
  canyonStoneMap.wrapT = THREE.RepeatWrapping;
  canyonStoneMap.repeat.set(1, 2);
  canyonStoneMap.anisotropy = 8;

  const waterStreamMap = new THREE.CanvasTexture(waterCanvas);
  waterStreamMap.colorSpace = THREE.SRGBColorSpace;
  waterStreamMap.wrapS = THREE.RepeatWrapping;
  waterStreamMap.wrapT = THREE.RepeatWrapping;
  waterStreamMap.repeat.set(1, 3);
  waterStreamMap.anisotropy = 8;

  const waterBumpMap = new THREE.CanvasTexture(bumpCanvas);
  waterBumpMap.wrapS = THREE.RepeatWrapping;
  waterBumpMap.wrapT = THREE.RepeatWrapping;
  waterBumpMap.repeat.set(1, 3);
  waterBumpMap.anisotropy = 8;

  return {
    canyonStoneMap,
    waterStreamMap,
    waterBumpMap,
    dispose: () => {
      canyonStoneMap.dispose();
      waterStreamMap.dispose();
      waterBumpMap.dispose();
    },
  };
}

export interface WalnutWoodTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates rich satin dark walnut wood grain diffuse & bump maps for sculpted Tree of Life trunks, boughs, dado rail, and seat shells.
 */
export function createWalnutWoodTextures(): WalnutWoodTextureSet {
  const W = 512;
  const H = 512;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d')!;

  const baseGrad = ctx.createLinearGradient(0, 0, W, 0);
  baseGrad.addColorStop(0, '#3e2315');
  baseGrad.addColorStop(0.35, '#54301d');
  baseGrad.addColorStop(0.7, '#472818');
  baseGrad.addColorStop(1, '#3b2013');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, W, H);

  // Flowing longitudinal walnut grain ribbons
  for (let i = 0; i < 160; i++) {
    const x = (i * 19 + (i % 7) * 5) % W;
    const w = 1.2 + (i % 4) * 0.8;
    const isDark = i % 3 !== 0;
    ctx.strokeStyle = isDark ? 'rgba(22, 10, 5, 0.36)' : 'rgba(132, 82, 50, 0.22)';
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(
      x + Math.sin(i * 0.7) * 14,
      H * 0.33,
      x - Math.cos(i * 0.9) * 14,
      H * 0.66,
      x,
      H,
    );
    ctx.stroke();

    bCtx.strokeStyle = isDark ? '#545454' : '#a6a6a6';
    bCtx.lineWidth = w;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.bezierCurveTo(
      x + Math.sin(i * 0.7) * 14,
      H * 0.33,
      x - Math.cos(i * 0.9) * 14,
      H * 0.66,
      x,
      H,
    );
    bCtx.stroke();
  }

  // Fine porous wood vessel flecks
  for (let i = 0; i < 2400; i++) {
    const px = (i * 83) % W;
    const py = (i * 137) % H;
    ctx.fillStyle = 'rgba(16, 7, 3, 0.25)';
    ctx.fillRect(px, py, 1, 5);
    bCtx.fillStyle = '#484848';
    bCtx.fillRect(px, py, 1, 5);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = 8;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Generates mottled warm taupe/sandstone earth-plaster textures for oval speaker bays and the central ceiling spine.
 */
export function createTaupeEarthPlasterTextures(): WalnutWoodTextureSet {
  const W = 512;
  const H = 512;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#6b5642';
  ctx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, W, H);

  // Subtle hand-troweled mineral plaster clouding
  for (let i = 0; i < 90; i++) {
    const cx = (i * 97 + 31) % W;
    const cy = (i * 149 + 53) % H;
    const r = 42 + (i % 5) * 18;
    const light = i % 2 === 0;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    g.addColorStop(0, light ? 'rgba(136, 110, 84, 0.24)' : 'rgba(66, 51, 38, 0.26)');
    g.addColorStop(1, 'rgba(107, 86, 66, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = light ? 'rgba(165, 165, 165, 0.14)' : 'rgba(95, 95, 95, 0.14)';
    bCtx.beginPath();
    bCtx.arc(cx, cy, r * 0.7, 0, Math.PI * 2);
    bCtx.fill();
  }

  for (let i = 0; i < 6500; i++) {
    const px = (i * 71) % W;
    const py = (i * 131) % H;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(164, 138, 110, 0.16)' : 'rgba(38, 28, 20, 0.22)';
    ctx.fillRect(px, py, 2, 2);
    bCtx.fillStyle = i % 2 === 0 ? '#9c9c9c' : '#646464';
    bCtx.fillRect(px, py, 2, 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = 8;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Generates dark acoustic vertical walnut slat textures with recessed acoustic felt shadow channels.
 */
export function createWalnutAcousticSlatTextures(): WalnutWoodTextureSet {
  const W = 512;
  const H = 512;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#090706';
  ctx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, W, H);

  const pitch = 16;
  const slatW = 10;
  for (let x = 0; x < W; x += pitch) {
    const tone = ((x / pitch) % 3) * 6;
    const g = ctx.createLinearGradient(x, 0, x + slatW, 0);
    g.addColorStop(0, `rgb(${48 + tone}, ${28 + tone}, ${17 + tone})`);
    g.addColorStop(0.5, `rgb(${78 + tone}, ${46 + tone}, ${28 + tone})`);
    g.addColorStop(1, `rgb(${44 + tone}, ${25 + tone}, ${15 + tone})`);
    ctx.fillStyle = g;
    ctx.fillRect(x + 3, 0, slatW, H);

    // Subtle wood grain lines along each slat
    ctx.fillStyle = 'rgba(20, 10, 5, 0.25)';
    ctx.fillRect(x + 6, 0, 1.5, H);

    bCtx.fillStyle = '#d4d4d4';
    bCtx.fillRect(x + 3, 0, slatW, H);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);
  bumpMap.anisotropy = 8;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Generates dark honed grey-slate stone floor textures for the semi-circular front IMAX stage.
 */
export function createDarkSlateStoneStageTextures(): WalnutWoodTextureSet {
  const W = 512;
  const H = 512;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#252629';
  ctx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, W, H);

  for (let i = 0; i < 65; i++) {
    const cx = (i * 103) % W;
    const cy = (i * 149) % H;
    const r = 30 + (i % 5) * 14;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(62, 65, 70, 0.24)' : 'rgba(20, 21, 24, 0.3)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 4200; i++) {
    const px = (i * 89) % W;
    const py = (i * 131) % H;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(96, 98, 102, 0.16)' : 'rgba(12, 13, 15, 0.28)';
    ctx.fillRect(px, py, 2, 2);
    bCtx.fillStyle = i % 2 === 0 ? '#9e9e9e' : '#626262';
    bCtx.fillRect(px, py, 2, 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);
  bumpMap.anisotropy = 8;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Generates aged bronze and olive patina leaf textures for sculpted 3D Tree of Life leaves.
 */
export function createBronzePatinaLeafTextures(): WalnutWoodTextureSet {
  const W = 256;
  const H = 256;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#5a5837');
  grad.addColorStop(0.5, '#7c6b42');
  grad.addColorStop(1, '#48492e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, W, H);

  // Central spine & lateral leaf veins
  ctx.strokeStyle = 'rgba(205, 175, 108, 0.42)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W * 0.5, 8);
  ctx.lineTo(W * 0.5, H - 8);
  ctx.stroke();

  bCtx.strokeStyle = '#d8d8d8';
  bCtx.lineWidth = 4;
  bCtx.beginPath();
  bCtx.moveTo(W * 0.5, 8);
  bCtx.lineTo(W * 0.5, H - 8);
  bCtx.stroke();

  for (let y = 36; y < H - 24; y += 26) {
    [-1, 1].forEach((dir) => {
      ctx.strokeStyle = 'rgba(195, 165, 100, 0.28)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(W * 0.5, y);
      ctx.quadraticCurveTo(W * 0.5 + dir * 48, y - 10, W * 0.5 + dir * 92, y - 28);
      ctx.stroke();

      bCtx.strokeStyle = '#bcbcbc';
      bCtx.lineWidth = 2;
      bCtx.beginPath();
      bCtx.moveTo(W * 0.5, y);
      bCtx.quadraticCurveTo(W * 0.5 + dir * 48, y - 10, W * 0.5 + dir * 92, y - 28);
      bCtx.stroke();
    });
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

/**
 * Soft warm amber-to-gold gradient texture for Tree of Life backlit cove aura washes.
 */
export function createTreeOfLifeAmberWashTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0.0, 'rgba(255, 224, 160, 0.92)');
  grad.addColorStop(0.28, 'rgba(255, 170, 68, 0.45)');
  grad.addColorStop(0.68, 'rgba(218, 122, 34, 0.14)');
  grad.addColorStop(1.0, 'rgba(180, 90, 20, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}




