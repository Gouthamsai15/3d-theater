import * as THREE from 'three';

export interface FourDxAudioTelemetry {
  active: boolean;
  subBass: number;
  bass: number;
  bassBalance: number;
  mid: number;
  high: number;
  transient: number;
  rms: number;
}

export interface FourDxLiveTelemetry {
  audioActive: boolean;
  bass: number;
  subBass: number;
  bassBalance: number;
  bassTransient: number;
  highFreq: number;
  rms: number;
  sceneMotion: number;
  panBias: number;
  pitchBias: number;
  rainLevel: number;
  snowLevel: number;
  windLevel: number;
  lightningFlash: number;
  flashColor: string;
  // Unified spring-damped motion outputs shared 1:1 by SeatModels & FirstPersonCameraRig
  seatHeaveY: number;
  seatPitchX: number;
  seatRollZ: number;
}

export function createInitialFourDxTelemetry(): FourDxLiveTelemetry {
  return {
    audioActive: false,
    bass: 0,
    subBass: 0,
    bassBalance: 0,
    bassTransient: 0,
    highFreq: 0,
    rms: 0,
    sceneMotion: 0,
    panBias: 0,
    pitchBias: 0,
    rainLevel: 0,
    snowLevel: 0,
    windLevel: 0,
    lightningFlash: 0,
    flashColor: '#7dd3fc',
    seatHeaveY: 0,
    seatPitchX: 0,
    seatRollZ: 0,
  };
}

export interface OpticalFrameAnalysis {
  motionEnergy: number;
  panBias: number;
  pitchBias: number;
  rainScore: number;
  snowScore: number;
  windScore: number;
  flashSpike: number;
  meanLuminance: number;
}

export const SAMPLE_W = 16;
export const SAMPLE_H = 9;
export const SAMPLE_PIXELS = SAMPLE_W * SAMPLE_H;

/**
 * Zero-allocation real-time optical analyzer over a 16x9 downsampled video frame.
 * Extracts scene movement, horizontal/vertical pan bias, light rain, blizzard/snow,
 * wind gusts, and sudden brightness flashes directly from the playing video.
 */
export function analyzeVideoFrameOptical(
  rgba: Uint8ClampedArray,
  prevRgb: Float32Array,
  hasPrevFrame: boolean,
  prevMeanLum: number,
  out: OpticalFrameAnalysis,
): void {
  let lumSum = 0;
  let nonBlackCount = 0;
  let motionSum = 0;
  let leftMotion = 0;
  let rightMotion = 0;
  let topMotion = 0;
  let bottomMotion = 0;
  let shimmerCount = 0;
  let coolSlateCount = 0;
  let brightColdCount = 0;
  let vertStreakEnergy = 0;

  for (let y = 0; y < SAMPLE_H; y++) {
    for (let x = 0; x < SAMPLE_W; x++) {
      const pIdx = y * SAMPLE_W + x;
      const i4 = pIdx * 4;
      const i3 = pIdx * 3;

      const r = rgba[i4] / 255;
      const g = rgba[i4 + 1] / 255;
      const b = rgba[i4 + 2] / 255;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lumSum += lum;
      if (lum > 0.055) nonBlackCount++;

      let diff = 0;
      if (hasPrevFrame) {
        const dr = Math.abs(r - prevRgb[i3]);
        const dg = Math.abs(g - prevRgb[i3 + 1]);
        const db = Math.abs(b - prevRgb[i3 + 2]);
        diff = (dr + dg + db) * 0.3333;
        motionSum += diff;
        if (diff > 0.018 && diff < 0.32) {
          shimmerCount++;
        }
        if (x < SAMPLE_W * 0.5) leftMotion += diff;
        else rightMotion += diff;
        if (y < SAMPLE_H * 0.5) topMotion += diff;
        else bottomMotion += diff;
      }

      // Vertical spatial texture variance for falling rain streaks
      if (y > 0) {
        const upIdx = ((y - 1) * SAMPLE_W + x) * 4;
        const upLum =
          (0.2126 * rgba[upIdx] + 0.7152 * rgba[upIdx + 1] + 0.0722 * rgba[upIdx + 2]) / 255;
        vertStreakEnergy += Math.abs(lum - upLum);
      }

      prevRgb[i3] = r;
      prevRgb[i3 + 1] = g;
      prevRgb[i3 + 2] = b;

      // Cool/overcast rain slate palette check
      if (lum > 0.05 && lum < 0.76 && b >= r - 0.045 && r - b < 0.1) {
        coolSlateCount++;
      }

      // Cold icy snow/blizzard palette check
      if (lum > 0.48 && b >= r - 0.03 && r - b < 0.08) {
        brightColdCount++;
      }
    }
  }

  const meanLum = lumSum / SAMPLE_PIXELS;
  const nonBlackFrac = nonBlackCount / SAMPLE_PIXELS;
  const rawMotion = hasPrevFrame ? THREE.MathUtils.clamp((motionSum / SAMPLE_PIXELS) * 6.5, 0, 1) : 0;

  // Directional pan/pitch bias from left-right & top-bottom optical movement asymmetry
  const halfPixels = SAMPLE_PIXELS * 0.5;
  const rawPanBias = hasPrevFrame
    ? THREE.MathUtils.clamp(((rightMotion - leftMotion) / halfPixels) * 7.5, -1, 1)
    : 0;
  const rawPitchBias = hasPrevFrame
    ? THREE.MathUtils.clamp(((topMotion - bottomMotion) / halfPixels) * 6.5, -1, 1)
    : 0;

  // Rain detection: cool/overcast slate tone + vertical droplet/shimmer activity
  const coolFrac = coolSlateCount / SAMPLE_PIXELS;
  const shimmerFrac = hasPrevFrame ? shimmerCount / SAMPLE_PIXELS : 0;
  const avgVertEnergy = vertStreakEnergy / (SAMPLE_W * (SAMPLE_H - 1));
  const isNotCredits = nonBlackFrac > 0.22;
  const rainPaletteOk = isNotCredits && coolFrac > 0.36 && meanLum < 0.76;
  const rainActivity = THREE.MathUtils.clamp(shimmerFrac * 2.1 + Math.max(0, avgVertEnergy - 0.03) * 3.8, 0, 1);
  const rainScore = rainPaletteOk && rainActivity > 0.18
    ? THREE.MathUtils.clamp((coolFrac - 0.28) * 1.45 * rainActivity, 0, 1)
    : 0;

  // Snow / Blizzard detection: bright cool icy scenes with dynamic shimmer/motion
  const coldFrac = brightColdCount / SAMPLE_PIXELS;
  const snowScore =
    isNotCredits && coldFrac > 0.34 && rawMotion > 0.12
      ? THREE.MathUtils.clamp((coldFrac - 0.28) * 1.6 * Math.min(1, rawMotion * 1.6), 0, 1)
      : 0;

  // Wind level from fast scene motion + rain/storm gusts
  const windScore = THREE.MathUtils.clamp(
    Math.max(0, rawMotion - 0.14) * 1.25 + rainScore * 0.35,
    0,
    1,
  );

  // Sudden bright flash spike (lightning strike, strobe burst)
  const lumDelta = hasPrevFrame ? meanLum - prevMeanLum : 0;
  const flashSpike =
    lumDelta > 0.16 ? THREE.MathUtils.clamp((lumDelta - 0.14) * 4.5, 0, 1) : 0;

  out.motionEnergy = rawMotion;
  out.panBias = rawPanBias;
  out.pitchBias = rawPitchBias;
  out.rainScore = rainScore;
  out.snowScore = snowScore;
  out.windScore = windScore;
  out.flashSpike = flashSpike;
  out.meanLuminance = meanLum;
}

export interface FourDxMotionSpringState {
  heavePos: number;
  heaveVel: number;
  pitchPos: number;
  pitchVel: number;
  rollPos: number;
  rollVel: number;
  prevBass: number;
  rumblePhase: number;
  groovePhase: number;
  beatCooldown: number;
  beatSign: number;
}

export function createFourDxMotionSpring(): FourDxMotionSpringState {
  return {
    heavePos: 0,
    heaveVel: 0,
    pitchPos: 0,
    pitchVel: 0,
    rollPos: 0,
    rollVel: 0,
    prevBass: 0,
    rumblePhase: 0,
    groovePhase: 0,
    beatCooldown: 0,
    beatSign: 1,
  };
}

/**
 * Advances the unified 4DX seat & camera hydraulic actuator strictly from
 * live audio sub-bass, bass envelope, kick transients, and stereo L/R bass balance.
 * Zero artificial sine oscillators or random ringing overshoot.
 */
export function stepFourDxSeatPhysics(
  spring: FourDxMotionSpringState,
  telemetry: FourDxLiveTelemetry,
  dt: number,
  active: boolean,
): void {
  const safeDt = Math.min(Math.max(dt, 0.001), 0.04);

  if (!active || !telemetry.audioActive) {
    telemetry.seatHeaveY =
      Math.abs(telemetry.seatHeaveY) < 1e-4 ? 0 : THREE.MathUtils.damp(telemetry.seatHeaveY, 0, 10, safeDt);
    telemetry.seatPitchX =
      Math.abs(telemetry.seatPitchX) < 1e-4 ? 0 : THREE.MathUtils.damp(telemetry.seatPitchX, 0, 10, safeDt);
    telemetry.seatRollZ =
      Math.abs(telemetry.seatRollZ) < 1e-4 ? 0 : THREE.MathUtils.damp(telemetry.seatRollZ, 0, 10, safeDt);
    spring.heavePos = telemetry.seatHeaveY;
    spring.heaveVel *= 0.72;
    spring.pitchPos = telemetry.seatPitchX;
    spring.pitchVel *= 0.72;
    spring.rollPos = telemetry.seatRollZ;
    spring.rollVel *= 0.72;
    spring.prevBass = 0;
    return;
  }

  // Pure low-frequency audio bass energy (25-115 Hz strictly; 0 during dialogue/silence)
  const bassDrive = THREE.MathUtils.clamp(
    telemetry.subBass * 0.72 + telemetry.bass * 0.28,
    0,
    1.25,
  );
  const kickPunch = THREE.MathUtils.clamp(
    Math.max(telemetry.bassTransient, Math.max(0, telemetry.subBass - spring.prevBass) * 2.8),
    0,
    1.2,
  );

  const hasBass = bassDrive > 0.03 || kickPunch > 0.05;
  const bassEnergy = hasBass ? bassDrive : 0;
  const punchEnergy = hasBass && kickPunch > 0.05 ? kickPunch : 0;

  // Direct proportional hydraulic actuation mapped 1:1 to bass pressure & kick punch
  const nonLinearBass = bassEnergy * (0.65 + 0.55 * bassEnergy);
  const targetHeave = -(nonLinearBass * 0.068 + punchEnergy * 0.042);
  const targetPitch = nonLinearBass * 0.05 + punchEnergy * 0.054;
  const targetRoll = telemetry.bassBalance * bassEnergy * 0.062;

  // Critically damped actuator springs (zeta ~ 0.96) for instant bass slam with zero post-hit bounce
  const stiffnessH = 128;
  const dampingH = 21.6;
  spring.heaveVel += (-stiffnessH * (spring.heavePos - targetHeave) - dampingH * spring.heaveVel) * safeDt;
  spring.heavePos += spring.heaveVel * safeDt;

  const stiffnessR = 84;
  const dampingR = 17.5;
  spring.pitchVel += (-stiffnessR * (spring.pitchPos - targetPitch) - dampingR * spring.pitchVel) * safeDt;
  spring.pitchPos += spring.pitchVel * safeDt;

  spring.rollVel += (-stiffnessR * (spring.rollPos - targetRoll) - dampingR * spring.rollVel) * safeDt;
  spring.rollPos += spring.rollVel * safeDt;

  telemetry.seatHeaveY = THREE.MathUtils.clamp(spring.heavePos, -0.115, 0.095);
  telemetry.seatPitchX = THREE.MathUtils.clamp(spring.pitchPos, -0.11, 0.125);
  telemetry.seatRollZ = THREE.MathUtils.clamp(spring.rollPos, -0.1, 0.1);
  spring.prevBass = telemetry.subBass;
}
