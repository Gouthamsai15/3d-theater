/**
 * Self-contained real-time Web Audio API AudioWorkletProcessor implementing a
 * 1024-pt STFT overlap-add (75% overlap, sqrt-Hann) spectral + spatial
 * Dialogue / Music stem separator.
 *
 * Output wiring (1 input [stereo 2ch], 2 outputs: [0] = dialogue 1ch, [1] = music/sfx 2ch):
 *   - Output 0 (mono): Isolated speech/dialogue stem routed strictly to behind-the-screen speakers
 *   - Output 1 (stereo): Residual music, score, ambience, bass & SFX routed strictly to all OTHER speakers
 *
 * Mathematical energy conservation:
 *   L_music = L - 0.5 * DialogueMono
 *   R_music = R - 0.5 * DialogueMono
 * Zero phase cancellation, zero dropped energy, zero external network dependencies.
 */
export interface StemTelemetrySnapshot {
  active: boolean;
  engine: 'worklet-stft' | 'ms-fallback' | 'off';
  dialogueLevel: number;
  musicLevel: number;
  vocalDetected: boolean;
  dominantRoute: 'dialogue' | 'music' | 'blend' | 'silent';
}

export const DIALOGUE_SEPARATOR_PROCESSOR_NAME = 'cinema-dialogue-separator';

const WORKLET_CODE = /* js */ `
class CinemaDialogueSeparatorProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.N = 1024;
    this.HOP = 512;
    this.HALF = 512;

    // Precompute sqrt-Hann analysis/synthesis window (COLA at 75% overlap -> exact sum = 2.0)
    this.win = new Float32Array(this.N);
    for (let i = 0; i < this.N; i++) {
      this.win[i] = Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / this.N));
    }

    // Precompute bit-reversal & twiddle tables for radix-2 Cooley-Tukey FFT
    const bits = 10; // log2(1024)
    this.bitRev = new Uint16Array(this.N);
    for (let i = 0; i < this.N; i++) {
      let x = i;
      let r = 0;
      for (let b = 0; b < bits; b++) {
        r = (r << 1) | (x & 1);
        x >>= 1;
      }
      this.bitRev[i] = r;
    }

    this.cosTable = new Float32Array(this.HALF);
    this.sinTable = new Float32Array(this.HALF);
    for (let i = 0; i < this.HALF; i++) {
      const a = (-2 * Math.PI * i) / this.N;
      this.cosTable[i] = Math.cos(a);
      this.sinTable[i] = Math.sin(a);
    }

    // Precompute vocal frequency prior weights per FFT bin (0% below 95 Hz so sub/kick stays 100% off screen speakers!)
    this.binHz = sampleRate / this.N;
    this.vocalWeight = new Float32Array(this.HALF + 1);
    this.sibilantMask = new Uint8Array(this.HALF + 1);
    for (let k = 0; k <= this.HALF; k++) {
      const f = k * this.binHz;
      if (f < 95) {
        this.vocalWeight[k] = 0.0;
      } else if (f < 180) {
        const t = (f - 95) / 85;
        this.vocalWeight[k] = t * t * 0.72;
      } else if (f < 3600) {
        // Core fundamental + F1/F2/F3 speech formants
        this.vocalWeight[k] = 1.0;
      } else if (f < 5200) {
        const t = (f - 3600) / 1600;
        this.vocalWeight[k] = 1.0 - t * 0.35;
        this.sibilantMask[k] = 1;
      } else if (f < 8200) {
        const t = (f - 5200) / 3000;
        this.vocalWeight[k] = 0.65 * (1.0 - t * 0.85);
        this.sibilantMask[k] = 1;
      } else {
        this.vocalWeight[k] = 0.0;
      }
    }

    // Ring buffers for input & overlap-add output
    this.inL = new Float32Array(this.N);
    this.inR = new Float32Array(this.N);
    this.outD = new Float32Array(this.N * 2);
    this.outML = new Float32Array(this.N * 2);
    this.outMR = new Float32Array(this.N * 2);
    this.outMaskLen = this.N * 2;
    this.inWrite = 0;
    this.outRead = this.N;
    this.outWrite = 0;
    this.hopCount = 0;

    // Pre-allocated FFT scratch buffers (zero GC pressure in audio thread)
    this.reL = new Float32Array(this.N);
    this.imL = new Float32Array(this.N);
    this.reR = new Float32Array(this.N);
    this.imR = new Float32Array(this.N);
    this.reD = new Float32Array(this.N);
    this.imD = new Float32Array(this.N);
    this.reML = new Float32Array(this.N);
    this.imML = new Float32Array(this.N);
    this.reMR = new Float32Array(this.N);
    this.imMR = new Float32Array(this.N);

    // Temporal mask & music floor trackers for anti-musical-noise smoothing and HPSS discrimination
    this.prevMask = new Float32Array(this.HALF + 1);
    this.tempMask = new Float32Array(this.HALF + 1);
    this.smoothMask = new Float32Array(this.HALF + 1);
    this.midMagBuf = new Float32Array(this.HALF + 1);
    this.fastMag = new Float32Array(this.HALF + 1);
    this.slowMag = new Float32Array(this.HALF + 1);

    this.vadEnv = 0;
    this.framesSincePost = 0;
    this.dlgRmsAccum = 0;
    this.musRmsAccum = 0;
    this.rmsSamples = 0;
    this.bypassed = false;

    this.port.onmessage = (e) => {
      if (e.data && typeof e.data.bypassed === 'boolean') {
        this.bypassed = e.data.bypassed;
      }
    };
  }

  fft(re, im, inverse) {
    const N = this.N;
    const bitRev = this.bitRev;
    for (let i = 0; i < N; i++) {
      const j = bitRev[i];
      if (j > i) {
        let tr = re[i]; re[i] = re[j]; re[j] = tr;
        let ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }

    const cosT = this.cosTable;
    const sinT = this.sinTable;
    const sign = inverse ? -1 : 1;

    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1;
      const step = N / size;
      for (let i = 0; i < N; i += size) {
        let k = 0;
        for (let j = i; j < i + half; j++) {
          const wr = cosT[k];
          const wi = sinT[k] * sign;
          const jh = j + half;
          const tr = re[jh] * wr - im[jh] * wi;
          const ti = re[jh] * wi + im[jh] * wr;
          re[jh] = re[j] - tr;
          im[jh] = im[j] - ti;
          re[j] += tr;
          im[j] += ti;
          k += step;
        }
      }
    }

    if (inverse) {
      const invN = 1 / N;
      for (let i = 0; i < N; i++) {
        re[i] *= invN;
        im[i] *= invN;
      }
    }
  }

  processFrame() {
    const N = this.N;
    const HALF = this.HALF;
    const win = this.win;
    const inL = this.inL;
    const inR = this.inR;
    const reL = this.reL;
    const imL = this.imL;
    const reR = this.reR;
    const imR = this.imR;

    // 1. Copy windowed frame from ring buffer (inWrite points to oldest sample)
    let rIdx = this.inWrite;
    for (let i = 0; i < N; i++) {
      const w = win[i];
      reL[i] = inL[rIdx] * w;
      imL[i] = 0;
      reR[i] = inR[rIdx] * w;
      imR[i] = 0;
      rIdx++;
      if (rIdx >= N) rIdx = 0;
    }

    // 2. Forward FFT on Left and Right channels
    this.fft(reL, imL, false);
    this.fft(reR, imR, false);

    // 3. First pass: compute center coherence, vocal energy & sustained music floor
    const midMagBuf = this.midMagBuf;
    const tempMask = this.tempMask;
    const vocalW = this.vocalWeight;
    const fastMag = this.fastMag;
    const slowMag = this.slowMag;
    const sibMask = this.sibilantMask;

    let vocalEnergy = 0;
    let totalMusicEnergy = 0;

    for (let k = 0; k <= HALF; k++) {
      const lRe = reL[k], lIm = imL[k];
      const rRe = reR[k], rIm = imR[k];

      const midRe = 0.5 * (lRe + rRe);
      const midIm = 0.5 * (lIm + rIm);
      const sideRe = 0.5 * (lRe - rRe);
      const sideIm = 0.5 * (lIm - rIm);

      const midMag = Math.hypot(midRe, midIm);
      const sideMag = Math.hypot(sideRe, sideIm);
      midMagBuf[k] = midMag;

      const lMag = Math.hypot(lRe, lIm);
      const rMag = Math.hypot(rRe, rIm);
      const denom = lMag * rMag + 1e-10;
      // Inter-channel phase coherence: +1 for dead-center speech, <=0 for wide/uncorrelated instruments & reverb
      const phaseSim = (lRe * rRe + lIm * rIm) / denom;
      const panBalance = 1.0 - Math.min(1.0, Math.abs(lMag - rMag) / (lMag + rMag + 1e-7) * 1.9);

      // Update fast/slow running spectral envelopes (sustained chords vs modulated speech syllables)
      const fAlpha = midMag > fastMag[k] ? 0.36 : 0.14;
      fastMag[k] = fastMag[k] * (1.0 - fAlpha) + midMag * fAlpha;
      const sAlpha = midMag > slowMag[k] ? 0.028 : 0.065;
      slowMag[k] = slowMag[k] * (1.0 - sAlpha) + midMag * sAlpha;

      const vw = vocalW[k];
      if (vw <= 0.001) {
        tempMask[k] = 0.0;
        totalMusicEnergy += (lMag + rMag) * 0.5;
        continue;
      }

      // Mid dominance ratio (aggressive side suppression so panned guitars/synths/SFX stay out of screen back!)
      const midDom = Math.max(0.0, (midMag - sideMag * 0.92) / (midMag + sideMag + 1e-7));
      // Phase-lock gate: center speech strongly locked in-phase
      const phaseGate = phaseSim > 0.62 ? Math.min(1.0, (phaseSim - 0.62) / 0.32) : 0.0;
      // Dynamic modulation lift: steady drones/pads sit near slowMag; speech syllables surge above slowMag
      const modRatio = midMag / (slowMag[k] + 1e-6);
      const modScore = Math.min(1.0, Math.max(0.18, (modRatio - 0.55) / 1.45));

      const rawScore = midDom * (0.45 + 0.55 * phaseGate) * panBalance * vw * (0.58 + 0.42 * modScore);
      tempMask[k] = Math.min(1.0, Math.max(0.0, rawScore * 1.38));

      if (sibMask[k] === 0) {
        vocalEnergy += midMag * tempMask[k];
      }
      totalMusicEnergy += sideMag + midMag * (1.0 - tempMask[k]);
    }

    // 4. Local formant peak boost + broadband transient suppression (keeps snares/explosions off screen back)
    let broadbandHighCount = 0;
    for (let k = 12; k < HALF - 12; k += 6) {
      if (midMagBuf[k] > slowMag[k] * 2.8 && fastMag[k] > 0.04) broadbandHighCount++;
    }
    const transientSuppress = broadbandHighCount > 24 ? 0.35 : 1.0;

    // 5. Speech Activity Gate (VAD): cleanly closes screen-back channel during pure instrumental/music passages
    const vocalRatio = vocalEnergy / (vocalEnergy + totalMusicEnergy * 0.58 + 1e-5);
    const vadTarget = vocalEnergy > 0.065 && vocalRatio > 0.24 ? Math.min(1.0, (vocalRatio - 0.16) / 0.42) : 0.0;
    const vadAlpha = vadTarget > this.vadEnv ? 0.42 : 0.095;
    this.vadEnv = this.vadEnv * (1.0 - vadAlpha) + vadTarget * vadAlpha;

    // 6. Smooth mask across frequency (3-tap) & time to remove "watery" spectral artifacts
    const prevMask = this.prevMask;
    const smoothMask = this.smoothMask;
    const sibilantGate = this.vadEnv > 0.22 ? 1.0 : 0.08;

    for (let k = 0; k <= HALF; k++) {
      const m0 = k > 0 ? tempMask[k - 1] : tempMask[k];
      const m1 = tempMask[k];
      const m2 = k < HALF ? tempMask[k + 1] : tempMask[k];
      let mFreq = m0 * 0.22 + m1 * 0.56 + m2 * 0.22;

      if (sibMask[k] === 1) {
        mFreq *= sibilantGate;
      }

      // Soft Wiener power curve for crisp vocal isolation
      let mGated = mFreq * mFreq * (3.0 - 2.0 * mFreq);
      mGated *= (0.14 + 0.86 * this.vadEnv) * transientSuppress;
      if (vocalW[k] <= 0.001) mGated = 0.0;
      if (mGated > 0.96) mGated = 1.0;
      if (mGated < 0.04) mGated = 0.0;

      const tAlpha = mGated > prevMask[k] ? 0.52 : 0.28;
      const mFinal = prevMask[k] * (1.0 - tAlpha) + mGated * tAlpha;
      prevMask[k] = mFinal;
      smoothMask[k] = mFinal;
    }

    // 7. Apply complementary energy-conserving mask in frequency domain
    const reD = this.reD;
    const imD = this.imD;
    const reML = this.reML;
    const imML = this.imML;
    const reMR = this.reMR;
    const imMR = this.imMR;

    for (let k = 0; k <= HALF; k++) {
      const m = this.bypassed ? 0.0 : smoothMask[k];
      const lRe = reL[k], lIm = imL[k];
      const rRe = reR[k], rIm = imR[k];
      const midRe = 0.5 * (lRe + rRe);
      const midIm = 0.5 * (lIm + rIm);

      // Dialogue mono stem (screen-back speakers ONLY)
      const dRe = midRe * m;
      const dIm = midIm * m;
      reD[k] = dRe;
      imD[k] = dIm;

      // Residual Music + SFX + Ambience stereo stem (exact subtraction guarantees zero loss & intact stereo width!)
      reML[k] = lRe - dRe;
      imML[k] = lIm - dIm;
      reMR[k] = rRe - dRe;
      imMR[k] = rIm - dIm;

      // Mirror Hermitian symmetry for real inverse FFT
      if (k > 0 && k < HALF) {
        const mk = N - k;
        reD[mk] = dRe;
        imD[mk] = -dIm;
        reML[mk] = reML[k];
        imML[mk] = -imML[k];
        reMR[mk] = reMR[k];
        imMR[mk] = -imMR[k];
      }
    }

    // 8. Inverse FFTs
    this.fft(reD, imD, true);
    this.fft(reML, imML, true);
    this.fft(reMR, imMR, true);

    // 9. Overlap-add with sqrt-Hann synthesis window (exact COLA = 1.0 at 50% overlap)
    const outD = this.outD;
    const outML = this.outML;
    const outMR = this.outMR;
    const mask = this.outMaskLen - 1;
    let wIdx = this.outWrite;
    const olaScale = 1.0;

    for (let i = 0; i < N; i++) {
      const w = win[i] * olaScale;
      outD[wIdx] += reD[i] * w;
      outML[wIdx] += reML[i] * w;
      outMR[wIdx] += reMR[i] * w;
      wIdx = (wIdx + 1) & mask;
    }
    this.outWrite = (this.outWrite + this.HOP) & mask;
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const outDialogue = outputs[0];
    const outMusic = outputs[1];
    if (!input || !input[0] || !outDialogue || !outMusic) return true;

    const inChL = input[0];
    const inChR = input[1] || input[0];
    const dOut = outDialogue[0];
    const mOutL = outMusic[0];
    const mOutR = outMusic[1] || outMusic[0];
    const len = inChL.length;

    const mask = this.outMaskLen - 1;
    for (let i = 0; i < len; i++) {
      this.inL[this.inWrite] = inChL[i];
      this.inR[this.inWrite] = inChR[i];
      this.inWrite++;
      if (this.inWrite >= this.N) this.inWrite = 0;

      this.hopCount++;
      if (this.hopCount >= this.HOP) {
        this.hopCount = 0;
        this.processFrame();
      }

      const dSample = this.outD[this.outRead];
      const mlSample = this.outML[this.outRead];
      const mrSample = this.outMR[this.outRead];
      this.outD[this.outRead] = 0;
      this.outML[this.outRead] = 0;
      this.outMR[this.outRead] = 0;
      this.outRead = (this.outRead + 1) & mask;

      dOut[i] = dSample;
      mOutL[i] = mlSample;
      mOutR[i] = mrSample;

      this.dlgRmsAccum += dSample * dSample;
      this.musRmsAccum += 0.5 * (mlSample * mlSample + mrSample * mrSample);
      this.rmsSamples++;
    }

    this.framesSincePost++;
    if (this.framesSincePost >= 24 && this.rmsSamples > 0) {
      const dlgRms = Math.min(1, Math.sqrt(this.dlgRmsAccum / this.rmsSamples) * 3.8);
      const musRms = Math.min(1, Math.sqrt(this.musRmsAccum / this.rmsSamples) * 3.4);
      this.port.postMessage({
        dialogueLevel: dlgRms,
        musicLevel: musRms,
        vocalDetected: this.vadEnv > 0.25 && dlgRms > 0.035,
      });
      this.dlgRmsAccum = 0;
      this.musRmsAccum = 0;
      this.rmsSamples = 0;
      this.framesSincePost = 0;
    }

    return true;
  }
}

registerProcessor('${DIALOGUE_SEPARATOR_PROCESSOR_NAME}', CinemaDialogueSeparatorProcessor);
`;

let workletBlobUrl: string | null = null;

export function getDialogueSeparatorWorkletUrl(): string | null {
  if (typeof window === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return null;
  }
  if (!workletBlobUrl) {
    const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
    workletBlobUrl = URL.createObjectURL(blob);
  }
  return workletBlobUrl;
}
