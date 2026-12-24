import { AudioProfile, AudioSettings, TheaterConfiguration } from '../../types/cinema';
import { isIosDevice, isMobileDevice } from '../../utils/formatters';
import {
  DIALOGUE_SEPARATOR_PROCESSOR_NAME,
  getDialogueSeparatorWorkletUrl,
  StemTelemetrySnapshot,
} from './dialogueSeparatorWorklet';

type SpeakerChannelId =
  | 'L'
  | 'C'
  | 'R'
  | 'Ls'
  | 'Rs'
  | 'Lrs'
  | 'Rrs'
  | 'TopL'
  | 'TopR';

interface SpeakerPose {
  position: [number, number, number];
  orientation: [number, number, number];
  refDistance: number;
  rolloffFactor: number;
}

class CinemaAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private videoGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;

  // Input conditioning & spatial bypass vs Dolby 7.1.2 spatial array
  private lowShelf: BiquadFilterNode | null = null;
  private highShelf: BiquadFilterNode | null = null;
  private inputBus: GainNode | null = null;
  private signalAnalyser: AnalyserNode | null = null;
  private analyserBuf: Float32Array<ArrayBuffer> | null = null;
  private freqBuf: Uint8Array<ArrayBuffer> | null = null;
  private leftBassAnalyser: AnalyserNode | null = null;
  private rightBassAnalyser: AnalyserNode | null = null;
  private leftFreqBuf: Uint8Array<ArrayBuffer> | null = null;
  private rightFreqBuf: Uint8Array<ArrayBuffer> | null = null;
  private bassBaseline = 0;
  private stereoDirectGain: GainNode | null = null;
  private dolbyBusGain: GainNode | null = null;

  // Channel matrix & panners (kept cleanly separated so profile tuning never blasts surrounds)
  private splitter: ChannelSplitterNode | null = null;
  private panners = new Map<SpeakerChannelId, PannerNode>();
  private sideSurroundGains: GainNode[] = [];
  private rearSurroundGains: GainNode[] = [];
  private atmosHeightGains: GainNode[] = [];
  private reverbNode: ConvolverNode | null = null;
  private reverbWetGain: GainNode | null = null;
  private lfeGain: GainNode | null = null;
  private beachLeftFeed: GainNode | null = null;
  private beachRightFeed: GainNode | null = null;
  private beachPositionalActive = false;

  // Real-Time Dialogue / Music Separation Bus Architecture
  // Dialogue stem -> behind-the-screen speakers (panC + soft panL/panR)
  // Music/SFX/Bass stem -> ALL OTHER speakers (panLs, panRs, panLrs, panRrs, panTopL, panTopR, LFE)
  private classicBusEnableGain: GainNode | null = null;
  private isolatedDialogueGate: GainNode | null = null;
  private isolatedMusicGate: GainNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private workletLoaded = false;
  private workletLoading = false;
  private workletDialogueGain: GainNode | null = null;
  private workletMusicGain: GainNode | null = null;
  private fallbackDialogueGain: GainNode | null = null;
  private fallbackMusicGain: GainNode | null = null;
  private dialogueMasterGain: GainNode | null = null;
  private musicMasterGain: GainNode | null = null;
  private dialogueScreenPannerBus: GainNode | null = null;
  private beachDialogueBridgeGain: GainNode | null = null;
  private dialogueScreenLeftFeed: GainNode | null = null;
  private dialogueScreenRightFeed: GainNode | null = null;
  private beachClassicLeftGain: GainNode | null = null;
  private beachClassicRightGain: GainNode | null = null;
  private beachMusicLeftGain: GainNode | null = null;
  private beachMusicRightGain: GainNode | null = null;
  private stemTelemetry: StemTelemetrySnapshot = {
    active: false,
    engine: 'off',
    dialogueLevel: 0,
    musicLevel: 0,
    vocalDetected: false,
    dominantRoute: 'silent',
  };
  private dialogueAnalyser: AnalyserNode | null = null;
  private musicAnalyser: AnalyserNode | null = null;
  private dialogueTimeBuf: Float32Array<ArrayBuffer> | null = null;
  private musicTimeBuf: Float32Array<ArrayBuffer> | null = null;
  private lastDialogueIsolationEnabled = true;

  private videoSources = new Map<HTMLVideoElement, MediaElementAudioSourceNode>();
  private pendingVideos = new Set<HTMLVideoElement>();
  private stateListeners = new Set<(running: boolean) => void>();
  private lastMixState: {
    settings: AudioSettings;
    showState: 'AUDITORIUM_OPEN' | 'SHOW_STARTING' | 'SHOW_PLAYING' | 'SHOW_COMPLETED';
    windActive: boolean;
    windIntensity: number;
  } | null = null;

  private currentProfile: AudioProfile | null = null;
  private currentConfig: TheaterConfiguration | null = null;
  private lastSpatialEnabled = true;
  private isInitialized = false;
  private iosSilenceUnlocked = false;
  private videoHijackDisabled = isIosDevice();

  public async initialize(
    audioProfile: AudioProfile,
    seatOffsetRatio: number,
    theaterConfig?: TheaterConfiguration | null,
  ): Promise<void> {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.ctx.onstatechange = () => {
        if (this.ctx?.state === 'running') {
          this.flushPendingVideos();
        }
        this.notifyStateChange();
      };
      this.buildAudioGraph();
      this.isInitialized = true;
    }

    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Requires user gesture if not yet unlocked
      }
    }

    if (this.ctx.state === 'running') {
      this.flushPendingVideos();
    }

    if (theaterConfig) {
      this.configureAuditoriumSpeakers(theaterConfig);
    }
    this.applyProfile(audioProfile, seatOffsetRatio);
    this.notifyStateChange();
  }

  /**
   * Synchronously unlocks mobile iOS/Android Web Audio inside a user gesture handler
   * and connects any pending video elements once the AudioContext is running.
   */
  public unlockFromGesture(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.ctx.onstatechange = () => {
        if (this.ctx?.state === 'running') {
          this.flushPendingVideos();
        }
        this.notifyStateChange();
      };
      this.buildAudioGraph();
      this.isInitialized = true;
    }

    const ctx = this.ctx;
    if (ctx.state === 'suspended') {
      try {
        void ctx.resume().then(() => {
          if (this.ctx?.state === 'running') {
            this.flushPendingVideos();
          }
          this.notifyStateChange();
        });
      } catch {
        // Ignore
      }
    }

    // Play a 1-sample silent buffer to unlock iOS Safari WebKit audio session
    if (!this.iosSilenceUnlocked) {
      try {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
        this.iosSilenceUnlocked = true;
      } catch {
        // Ignore
      }
    }

    if (ctx.state === 'running') {
      this.flushPendingVideos();
    }
    this.notifyStateChange();
  }

  private buildAudioGraph(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    this.masterGain = ctx.createGain();
    // Transparent cinema mastering limiter (protects headroom without pumping or distortion)
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -2.5;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 2.0;
    this.compressor.attack.value = 0.008;
    this.compressor.release.value = 0.22;

    this.videoGain = ctx.createGain();
    this.ambienceGain = ctx.createGain();
    this.ambienceGain.gain.value = 0;
    this.effectsGain = ctx.createGain();
    this.effectsGain.gain.value = 0;

    this.lowShelf = ctx.createBiquadFilter();
    this.lowShelf.type = 'lowshelf';
    this.lowShelf.frequency.value = 95;

    this.highShelf = ctx.createBiquadFilter();
    this.highShelf.type = 'highshelf';
    this.highShelf.frequency.value = 5400;

    this.inputBus = ctx.createGain();
    this.inputBus.channelCount = 2;
    this.inputBus.channelCountMode = 'explicit';
    this.inputBus.channelInterpretation = 'speakers';

    this.signalAnalyser = ctx.createAnalyser();
    this.signalAnalyser.fftSize = 2048;
    this.signalAnalyser.minDecibels = -76;
    this.signalAnalyser.maxDecibels = -12;
    this.signalAnalyser.smoothingTimeConstant = 0.36;
    this.analyserBuf = new Float32Array(this.signalAnalyser.fftSize);
    this.freqBuf = new Uint8Array(this.signalAnalyser.frequencyBinCount);
    this.bassBaseline = 0;

    this.leftBassAnalyser = ctx.createAnalyser();
    this.leftBassAnalyser.fftSize = 2048;
    this.leftBassAnalyser.minDecibels = -74;
    this.leftBassAnalyser.maxDecibels = -12;
    this.leftBassAnalyser.smoothingTimeConstant = 0.25;
    this.leftFreqBuf = new Uint8Array(this.leftBassAnalyser.frequencyBinCount);

    this.rightBassAnalyser = ctx.createAnalyser();
    this.rightBassAnalyser.fftSize = 2048;
    this.rightBassAnalyser.minDecibels = -74;
    this.rightBassAnalyser.maxDecibels = -12;
    this.rightBassAnalyser.smoothingTimeConstant = 0.25;
    this.rightFreqBuf = new Uint8Array(this.rightBassAnalyser.frequencyBinCount);

    this.stereoDirectGain = ctx.createGain();
    this.stereoDirectGain.gain.value = 0;

    this.dolbyBusGain = ctx.createGain();
    this.dolbyBusGain.gain.value = 0.95;

    // Input conditioning chain
    this.lowShelf.connect(this.highShelf);
    this.highShelf.connect(this.inputBus);
    this.inputBus.connect(this.signalAnalyser);

    // Direct Stereo Bypass path (used when spatialSimulation === false)
    this.inputBus.connect(this.stereoDirectGain);
    this.stereoDirectGain.connect(this.videoGain);

    // Build Clean 7.1.2 Dolby Cinema Spatial Array -> HRTF (desktop) / equalpower (mobile)
    this.splitter = ctx.createChannelSplitter(2);
    this.inputBus.connect(this.splitter);
    this.splitter.connect(this.leftBassAnalyser, 0);
    this.splitter.connect(this.rightBassAnalyser, 1);

    const mobile = isMobileDevice();
    const createSpatialPanner = (
      id: SpeakerChannelId,
      pos: [number, number, number],
      dir: [number, number, number],
      refDist = 14,
      rolloff = 0.4,
    ): PannerNode => {
      const p = ctx.createPanner();
      if (mobile) {
        p.panningModel = 'equalpower';
      } else {
        try {
          p.panningModel = 'HRTF';
        } catch {
          p.panningModel = 'equalpower';
        }
      }
      p.distanceModel = 'inverse';
      p.refDistance = refDist;
      p.maxDistance = 140;
      p.rolloffFactor = rolloff;
      p.coneInnerAngle = 135;
      p.coneOuterAngle = 250;
      p.coneOuterGain = 0.62;
      this.setPannerTransform(p, pos, dir);
      p.connect(this.dolbyBusGain!);
      this.panners.set(id, p);
      return p;
    };

    const panL = createSpatialPanner('L', [-6, 5, -12.35], [0.25, -0.1, 1], 15, 0.38);
    const panC = createSpatialPanner('C', [0, 5, -12.35], [0, -0.1, 1], 15, 0.36);
    const panR = createSpatialPanner('R', [6, 5, -12.35], [-0.25, -0.1, 1], 15, 0.38);
    const panLs = createSpatialPanner('Ls', [-10, 4.5, 0], [1, -0.25, 0], 12, 0.45);
    const panRs = createSpatialPanner('Rs', [10, 4.5, 0], [-1, -0.25, 0], 12, 0.45);
    const panLrs = createSpatialPanner('Lrs', [-6, 4.5, 12], [0.35, -0.2, -1], 12, 0.45);
    const panRrs = createSpatialPanner('Rrs', [6, 4.5, 12], [-0.35, -0.2, -1], 12, 0.45);
    const panTopL = createSpatialPanner('TopL', [-4.5, 9.5, -1], [0.2, -1, 0], 11, 0.42);
    const panTopR = createSpatialPanner('TopR', [4.5, 9.5, -1], [-0.2, -1, 0], 11, 0.42);

    // Classic Dolby 7.1.2 bus gate (active only when dialogueIsolation === false)
    this.classicBusEnableGain = ctx.createGain();
    this.classicBusEnableGain.gain.value = 0;
    this.classicBusEnableGain.channelCount = 2;
    this.classicBusEnableGain.channelCountMode = 'explicit';
    const classicSplitter = ctx.createChannelSplitter(2);
    this.inputBus.connect(this.classicBusEnableGain);
    this.classicBusEnableGain.connect(classicSplitter);

    // 1. Classic Front Screen L / R Direct Screen Feeds
    const lMainGain = ctx.createGain();
    lMainGain.gain.value = 0.82;
    const rMainGain = ctx.createGain();
    rMainGain.gain.value = 0.82;
    classicSplitter.connect(lMainGain, 0);
    classicSplitter.connect(rMainGain, 1);
    lMainGain.connect(panL);
    rMainGain.connect(panR);

    // 1b. Outdoor Beach PA Stereo Feeds (used by Three.js PositionalAudio on L/R PA stacks)
    // In dialogueIsolation mode, beach L/R PA stacks carry ONLY the music/SFX stem while panC carries dialogue behind the screen!
    this.beachLeftFeed = ctx.createGain();
    this.beachLeftFeed.gain.value = 1.0;
    this.beachRightFeed = ctx.createGain();
    this.beachRightFeed.gain.value = 1.0;
    this.beachClassicLeftGain = ctx.createGain();
    this.beachClassicLeftGain.gain.value = 0;
    this.beachClassicRightGain = ctx.createGain();
    this.beachClassicRightGain.gain.value = 0;
    this.beachMusicLeftGain = ctx.createGain();
    this.beachMusicLeftGain.gain.value = 1;
    this.beachMusicRightGain = ctx.createGain();
    this.beachMusicRightGain.gain.value = 1;

    classicSplitter.connect(this.beachClassicLeftGain, 0);
    classicSplitter.connect(this.beachClassicRightGain, 1);
    this.beachClassicLeftGain.connect(this.beachLeftFeed);
    this.beachClassicRightGain.connect(this.beachRightFeed);

    // 2. Classic Center Screen Dialogue Channel
    const cMixL = ctx.createGain();
    const cMixR = ctx.createGain();
    cMixL.gain.value = 0.36;
    cMixR.gain.value = 0.36;
    const centerPresence = ctx.createBiquadFilter();
    centerPresence.type = 'peaking';
    centerPresence.frequency.value = 2400;
    centerPresence.Q.value = 0.75;
    centerPresence.gain.value = 1.2;

    classicSplitter.connect(cMixL, 0);
    classicSplitter.connect(cMixR, 1);
    cMixL.connect(centerPresence);
    cMixR.connect(centerPresence);
    centerPresence.connect(panC);

    // 3. Classic Side & Rear Surrounds
    const buildSurroundFeed = (
      primaryCh: 0 | 1,
      oppositeCh: 0 | 1,
      delaySec: number,
      cutoffHz: number,
      targetPanner: PannerNode,
      rearPanner: PannerNode,
      rearExtraDelaySec: number,
    ) => {
      const sumNode = ctx.createGain();
      const primGain = ctx.createGain();
      const oppGain = ctx.createGain();
      primGain.gain.value = 0.44;
      oppGain.gain.value = -0.36;

      classicSplitter.connect(primGain, primaryCh);
      classicSplitter.connect(oppGain, oppositeCh);
      primGain.connect(sumNode);
      oppGain.connect(sumNode);

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 180;

      const delay = ctx.createDelay(0.12);
      delay.delayTime.value = delaySec;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = cutoffHz;

      const sideOutGain = ctx.createGain();
      sideOutGain.gain.value = 0.24;
      this.sideSurroundGains.push(sideOutGain);

      sumNode.connect(hp);
      hp.connect(delay);
      delay.connect(lp);
      lp.connect(sideOutGain);
      sideOutGain.connect(targetPanner);

      const rearDelay = ctx.createDelay(0.12);
      rearDelay.delayTime.value = rearExtraDelaySec;
      const rearLp = ctx.createBiquadFilter();
      rearLp.type = 'lowpass';
      rearLp.frequency.value = 2800;
      const rearOutGain = ctx.createGain();
      rearOutGain.gain.value = 0.16;
      this.rearSurroundGains.push(rearOutGain);

      lp.connect(rearDelay);
      rearDelay.connect(rearLp);
      rearLp.connect(rearOutGain);
      rearOutGain.connect(rearPanner);
    };

    buildSurroundFeed(0, 1, 0.026, 3800, panLs, panLrs, 0.018);
    buildSurroundFeed(1, 0, 0.029, 3800, panRs, panRrs, 0.021);

    // 4. Classic Overhead Dolby Atmos Height Channels
    const buildAtmosFeed = (ch: 0 | 1, delaySec: number, targetPanner: PannerNode) => {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 380;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5200;
      const delay = ctx.createDelay(0.12);
      delay.delayTime.value = delaySec;
      const gain = ctx.createGain();
      gain.gain.value = 0.14;
      this.atmosHeightGains.push(gain);

      classicSplitter.connect(hp, ch);
      hp.connect(lp);
      lp.connect(delay);
      delay.connect(gain);
      gain.connect(targetPanner);
    };

    buildAtmosFeed(0, 0.031, panTopL);
    buildAtmosFeed(1, 0.034, panTopR);

    // 5. Cinema LFE Subwoofer Bus (shared by classic mix and isolated music/SFX stem — NEVER behind screen!)
    const lfeMixL = ctx.createGain();
    const lfeMixR = ctx.createGain();
    lfeMixL.gain.value = 0.5;
    lfeMixR.gain.value = 0.5;
    const lfeFilter = ctx.createBiquadFilter();
    lfeFilter.type = 'lowpass';
    lfeFilter.frequency.value = 95;
    lfeFilter.Q.value = 0.707;
    this.lfeGain = ctx.createGain();
    this.lfeGain.gain.value = 0.42;

    classicSplitter.connect(lfeMixL, 0);
    classicSplitter.connect(lfeMixR, 1);
    lfeMixL.connect(lfeFilter);
    lfeMixR.connect(lfeFilter);
    lfeFilter.connect(this.lfeGain);
    this.lfeGain.connect(this.dolbyBusGain);

    // 6. Smooth Acoustic Theater Room Impulse Convolver (fed to surround/rear ONLY)
    const revInL = ctx.createGain();
    const revInR = ctx.createGain();
    revInL.gain.value = 0.5;
    revInR.gain.value = 0.5;
    const revHp = ctx.createBiquadFilter();
    revHp.type = 'highpass';
    revHp.frequency.value = 220;
    const revLp = ctx.createBiquadFilter();
    revLp.type = 'lowpass';
    revLp.frequency.value = 2600;
    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = this.createCinemaImpulseResponse(0.85);
    this.reverbWetGain = ctx.createGain();
    this.reverbWetGain.gain.value = 0.075;

    classicSplitter.connect(revInL, 0);
    classicSplitter.connect(revInR, 1);
    revInL.connect(revHp);
    revInR.connect(revHp);
    revHp.connect(revLp);
    revLp.connect(this.reverbNode);
    this.reverbNode.connect(this.reverbWetGain);
    this.reverbWetGain.connect(panLs);
    this.reverbWetGain.connect(panRs);
    this.reverbWetGain.connect(panLrs);
    this.reverbWetGain.connect(panRrs);

    // ──────────────────────────────────────────────────────────────────────────
    // 7. REAL-TIME DIALOGUE / MUSIC SEPARATION & STRICT SPEAKER ROUTING MATRIX
    //    - Dialogue stem -> ONLY behind-the-screen speakers (panC + soft panL/R)
    //    - Music / Score / Ambience / Bass / SFX stem -> ONLY non-screen speakers
    //      (panLs, panRs, panLrs, panRrs, panTopL, panTopR, LFE Subwoofer)
    // ──────────────────────────────────────────────────────────────────────────
    this.isolatedDialogueGate = ctx.createGain();
    this.isolatedDialogueGate.gain.value = 1.0;
    this.isolatedMusicGate = ctx.createGain();
    this.isolatedMusicGate.gain.value = 1.0;

    this.dialogueMasterGain = ctx.createGain();
    this.dialogueMasterGain.gain.value = 1.0;
    this.musicMasterGain = ctx.createGain();
    this.musicMasterGain.gain.value = 1.0;

    this.workletDialogueGain = ctx.createGain();
    this.workletDialogueGain.gain.value = 0.0;
    this.workletMusicGain = ctx.createGain();
    this.workletMusicGain.gain.value = 0.0;

    this.fallbackDialogueGain = ctx.createGain();
    this.fallbackDialogueGain.gain.value = 1.0;
    this.fallbackMusicGain = ctx.createGain();
    this.fallbackMusicGain.gain.value = 1.0;

    // 7a. Instantaneous Mid/Side + Formant Fallback Separator (active immediately before worklet boots or if unavailable)
    const fbMidL = ctx.createGain();
    const fbMidR = ctx.createGain();
    fbMidL.gain.value = 0.5;
    fbMidR.gain.value = 0.5;
    const fbMidSum = ctx.createGain();
    this.splitter.connect(fbMidL, 0);
    this.splitter.connect(fbMidR, 1);
    fbMidL.connect(fbMidSum);
    fbMidR.connect(fbMidSum);

    const fbDlgHp = ctx.createBiquadFilter();
    fbDlgHp.type = 'highpass';
    fbDlgHp.frequency.value = 135;
    fbDlgHp.Q.value = 0.707;
    const fbDlgLp = ctx.createBiquadFilter();
    fbDlgLp.type = 'lowpass';
    fbDlgLp.frequency.value = 4400;
    fbDlgLp.Q.value = 0.707;
    fbMidSum.connect(fbDlgHp);
    fbDlgHp.connect(fbDlgLp);
    fbDlgLp.connect(this.fallbackDialogueGain);

    // Fallback Music = (L - D_mid, R - D_mid) preserving full bass, shimmer & stereo width!
    const fbMusicInvD = ctx.createGain();
    fbMusicInvD.gain.value = -1.0;
    fbDlgLp.connect(fbMusicInvD);

    const fbMusL = ctx.createGain();
    const fbMusR = ctx.createGain();
    this.splitter.connect(fbMusL, 0);
    this.splitter.connect(fbMusR, 1);
    fbMusicInvD.connect(fbMusL);
    fbMusicInvD.connect(fbMusR);

    const fbMusicMerger = ctx.createChannelMerger(2);
    fbMusL.connect(fbMusicMerger, 0, 0);
    fbMusR.connect(fbMusicMerger, 0, 1);
    fbMusicMerger.connect(this.fallbackMusicGain);

    // 7b. Sum worklet + fallback -> stem analysers + master gains + strict speaker buses
    const dialoguePreBus = ctx.createGain();
    const musicPreBus = ctx.createGain();
    musicPreBus.channelCount = 2;
    musicPreBus.channelCountMode = 'explicit';
    this.isolatedMusicGate.channelCount = 2;
    this.isolatedMusicGate.channelCountMode = 'explicit';
    this.musicMasterGain.channelCount = 2;
    this.musicMasterGain.channelCountMode = 'explicit';
    this.workletDialogueGain.connect(dialoguePreBus);
    this.fallbackDialogueGain.connect(dialoguePreBus);
    this.workletMusicGain.connect(musicPreBus);
    this.fallbackMusicGain.connect(musicPreBus);

    this.dialogueAnalyser = ctx.createAnalyser();
    this.dialogueAnalyser.fftSize = 512;
    this.dialogueAnalyser.smoothingTimeConstant = 0.45;
    this.dialogueTimeBuf = new Float32Array(this.dialogueAnalyser.fftSize);

    this.musicAnalyser = ctx.createAnalyser();
    this.musicAnalyser.fftSize = 512;
    this.musicAnalyser.smoothingTimeConstant = 0.45;
    this.musicTimeBuf = new Float32Array(this.musicAnalyser.fftSize);

    dialoguePreBus.connect(this.dialogueAnalyser);
    dialoguePreBus.connect(this.dialogueMasterGain);
    this.dialogueMasterGain.connect(this.isolatedDialogueGate);

    musicPreBus.connect(this.musicAnalyser);
    musicPreBus.connect(this.musicMasterGain);
    this.musicMasterGain.connect(this.isolatedMusicGate);

    // 7c. Dialogue Stem -> STRICTLY BEHIND-THE-SCREEN SPEAKERS (panC dominant + subtle panL/panR acoustic dispersion)
    // Perforated screen acoustic voicing (slight warmth + crisp vocal articulation at 2.6 kHz)
    const dlgScreenHp = ctx.createBiquadFilter();
    dlgScreenHp.type = 'highpass';
    dlgScreenHp.frequency.value = 100;
    const dlgScreenPresence = ctx.createBiquadFilter();
    dlgScreenPresence.type = 'peaking';
    dlgScreenPresence.frequency.value = 2600;
    dlgScreenPresence.Q.value = 0.72;
    dlgScreenPresence.gain.value = 1.6;
    const dlgCenterFeed = ctx.createGain();
    dlgCenterFeed.gain.value = 1.18;
    this.dialogueScreenLeftFeed = ctx.createGain();
    this.dialogueScreenLeftFeed.gain.value = 0.24;
    this.dialogueScreenRightFeed = ctx.createGain();
    this.dialogueScreenRightFeed.gain.value = 0.24;

    this.dialogueScreenPannerBus = ctx.createGain();
    this.isolatedDialogueGate.connect(dlgScreenHp);
    dlgScreenHp.connect(dlgScreenPresence);
    dlgScreenPresence.connect(this.dialogueScreenPannerBus);
    this.dialogueScreenPannerBus.connect(dlgCenterFeed);
    this.dialogueScreenPannerBus.connect(this.dialogueScreenLeftFeed);
    this.dialogueScreenPannerBus.connect(this.dialogueScreenRightFeed);
    dlgCenterFeed.connect(panC);
    this.dialogueScreenLeftFeed.connect(panL);
    this.dialogueScreenRightFeed.connect(panR);

    // Beach outdoor bridge so dialogue stays anchored behind the beach screen even when BeachPositionalAudioRig owns L/R PA stacks
    this.beachDialogueBridgeGain = ctx.createGain();
    this.beachDialogueBridgeGain.gain.value = 0;
    dlgCenterFeed.connect(this.beachDialogueBridgeGain);
    this.beachDialogueBridgeGain.connect(this.videoGain);

    // 7d. Music + Score + SFX + Bass Stem -> STRICTLY ALL OTHER SPEAKERS (ZERO connection to panL/panC/panR!)
    const musicSplitter = ctx.createChannelSplitter(2);
    this.isolatedMusicGate.connect(musicSplitter);

    // Side Surrounds (primary crisp full-range stereo music & SFX wrapping the hall)
    const musLsGain = ctx.createGain();
    musLsGain.gain.value = 0.78;
    const musRsGain = ctx.createGain();
    musRsGain.gain.value = 0.78;
    musicSplitter.connect(musLsGain, 0);
    musicSplitter.connect(musRsGain, 1);
    musLsGain.connect(panLs);
    musRsGain.connect(panRs);

    // Rear Surrounds (spacious depth wrap with natural acoustic delay)
    const musRearDelayL = ctx.createDelay(0.08);
    musRearDelayL.delayTime.value = 0.017;
    const musRearDelayR = ctx.createDelay(0.08);
    musRearDelayR.delayTime.value = 0.02;
    const musRearLpL = ctx.createBiquadFilter();
    musRearLpL.type = 'lowpass';
    musRearLpL.frequency.value = 9500;
    const musRearLpR = ctx.createBiquadFilter();
    musRearLpR.type = 'lowpass';
    musRearLpR.frequency.value = 9500;
    const musLrsGain = ctx.createGain();
    musLrsGain.gain.value = 0.56;
    const musRrsGain = ctx.createGain();
    musRrsGain.gain.value = 0.56;

    musicSplitter.connect(musRearDelayL, 0);
    musRearDelayL.connect(musRearLpL);
    musRearLpL.connect(musLrsGain);
    musLrsGain.connect(panLrs);

    musicSplitter.connect(musRearDelayR, 1);
    musRearDelayR.connect(musRearLpR);
    musRearLpR.connect(musRrsGain);
    musRrsGain.connect(panRrs);

    // Overhead Dolby Atmos Height Speakers (airy upper-band music, rain, explosions & score lift)
    const musTopHpL = ctx.createBiquadFilter();
    musTopHpL.type = 'highpass';
    musTopHpL.frequency.value = 260;
    const musTopHpR = ctx.createBiquadFilter();
    musTopHpR.type = 'highpass';
    musTopHpR.frequency.value = 260;
    const musTopDelayL = ctx.createDelay(0.08);
    musTopDelayL.delayTime.value = 0.024;
    const musTopDelayR = ctx.createDelay(0.08);
    musTopDelayR.delayTime.value = 0.026;
    const musTopLGain = ctx.createGain();
    musTopLGain.gain.value = 0.36;
    const musTopRGain = ctx.createGain();
    musTopRGain.gain.value = 0.36;

    musicSplitter.connect(musTopHpL, 0);
    musTopHpL.connect(musTopDelayL);
    musTopDelayL.connect(musTopLGain);
    musTopLGain.connect(panTopL);

    musicSplitter.connect(musTopHpR, 1);
    musTopHpR.connect(musTopDelayR);
    musTopDelayR.connect(musTopRGain);
    musTopRGain.connect(panTopR);

    // Dedicated Music/SFX -> LFE Subwoofer Feed (100% of sub-bass stays OFF screen-back speakers)
    const musLfeL = ctx.createGain();
    const musLfeR = ctx.createGain();
    musLfeL.gain.value = 0.56;
    musLfeR.gain.value = 0.56;
    musicSplitter.connect(musLfeL, 0);
    musicSplitter.connect(musLfeR, 1);
    musLfeL.connect(lfeFilter);
    musLfeR.connect(lfeFilter);

    // Dedicated Music/SFX -> Room Convolver Reverb (sent strictly to side/rear surrounds)
    const musRevL = ctx.createGain();
    const musRevR = ctx.createGain();
    musRevL.gain.value = 0.36;
    musRevR.gain.value = 0.36;
    musicSplitter.connect(musRevL, 0);
    musicSplitter.connect(musRevR, 1);
    musRevL.connect(revHp);
    musRevR.connect(revHp);

    // Beach PA Stacks carry isolated Music/SFX stereo when dialogueIsolation is ON
    musicSplitter.connect(this.beachMusicLeftGain, 0);
    musicSplitter.connect(this.beachMusicRightGain, 1);
    this.beachMusicLeftGain.connect(this.beachLeftFeed);
    this.beachMusicRightGain.connect(this.beachRightFeed);

    // Boot real-time 1024-pt STFT AudioWorklet separator asynchronously (seamlessly crossfades in once ready)
    void this.initDialogueSeparatorWorklet();

    // Final Clean Cinema Bus -> Transparent Mastering Limiter -> Destination
    this.dolbyBusGain.connect(this.videoGain);
    this.videoGain.connect(this.compressor);
    this.ambienceGain.connect(this.compressor);
    this.effectsGain.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);
  }

  private async initDialogueSeparatorWorklet(): Promise<void> {
    if (this.workletLoaded || this.workletLoading) return;
    const ctx = this.ctx;
    if (!ctx || !ctx.audioWorklet || !this.inputBus || !this.workletDialogueGain || !this.workletMusicGain) {
      return;
    }
    const url = getDialogueSeparatorWorkletUrl();
    if (!url) return;

    this.workletLoading = true;
    try {
      await ctx.audioWorklet.addModule(url);
      // Guard against engine disposal while loading module
      if (!this.ctx || this.ctx !== ctx || !this.inputBus || !this.workletDialogueGain || !this.workletMusicGain) {
        return;
      }

      const node = new AudioWorkletNode(ctx, DIALOGUE_SEPARATOR_PROCESSOR_NAME, {
        numberOfInputs: 1,
        numberOfOutputs: 2,
        outputChannelCount: [1, 2],
        channelCount: 2,
        channelCountMode: 'explicit',
      });

      node.port.onmessage = (event) => {
        const data = event.data as { dialogueLevel?: number; musicLevel?: number; vocalDetected?: boolean } | null;
        if (!data) return;
        const dLvl = Math.min(1, Math.max(0, data.dialogueLevel ?? 0));
        const mLvl = Math.min(1, Math.max(0, data.musicLevel ?? 0));
        const active = this.lastDialogueIsolationEnabled && (dLvl > 0.015 || mLvl > 0.015);
        this.stemTelemetry = {
          active: this.lastDialogueIsolationEnabled,
          engine: 'worklet-stft',
          dialogueLevel: dLvl,
          musicLevel: mLvl,
          vocalDetected: Boolean(data.vocalDetected),
          dominantRoute: !active
            ? 'silent'
            : dLvl > mLvl * 1.35
              ? 'dialogue'
              : mLvl > dLvl * 1.35
                ? 'music'
                : 'blend',
        };
      };

      node.port.postMessage({ bypassed: !this.lastDialogueIsolationEnabled });
      this.inputBus.connect(node);
      node.connect(this.workletDialogueGain, 0);
      node.connect(this.workletMusicGain, 1);

      this.workletNode = node;
      this.workletLoaded = true;

      // Crossfade smoothly from Mid/Side fallback to STFT AudioWorklet with zero click
      const now = ctx.currentTime;
      this.workletDialogueGain.gain.setTargetAtTime(1.0, now, 0.06);
      this.workletMusicGain.gain.setTargetAtTime(1.0, now, 0.06);
      this.fallbackDialogueGain?.gain.setTargetAtTime(0.0, now, 0.06);
      this.fallbackMusicGain?.gain.setTargetAtTime(0.0, now, 0.06);
    } catch {
      // Fallback Mid/Side + Formant separator stays seamlessly active
      this.workletLoaded = false;
    } finally {
      this.workletLoading = false;
    }
  }

  private setPannerTransform(
    panner: PannerNode,
    pos: [number, number, number],
    dir: [number, number, number],
  ): void {
    const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const ox = dir[0] / len;
    const oy = dir[1] / len;
    const oz = dir[2] / len;

    if (panner.positionX) {
      panner.positionX.value = pos[0];
      panner.positionY.value = pos[1];
      panner.positionZ.value = pos[2];
      panner.orientationX.value = ox;
      panner.orientationY.value = oy;
      panner.orientationZ.value = oz;
    } else {
      panner.setPosition(pos[0], pos[1], pos[2]);
      panner.setOrientation(ox, oy, oz);
    }
  }

  /**
   * Builds a smooth, acoustically damped cinema hall impulse response with soft 18ms onset
   * and dual-pole warm absorption (zero delta spikes, metallic slaps, or static fizz).
   */
  private createCinemaImpulseResponse(decaySeconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const duration = Math.min(1.25, Math.max(0.5, decaySeconds));
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp1 = 0;
      let lp2 = 0;
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const fadeIn = Math.min(1, t / 0.018);
        const decayEnv = Math.exp(-t / (duration * 0.24));
        const raw = (Math.random() * 2 - 1) * fadeIn * decayEnv * 0.14;
        lp1 = lp1 * 0.72 + raw * 0.28;
        lp2 = lp2 * 0.65 + lp1 * 0.35;
        data[i] = lp2;
      }
    }
    return buffer;
  }

  public configureAuditoriumSpeakers(config: TheaterConfiguration): void {
    this.currentConfig = config;
    if (!this.ctx || this.panners.size === 0) return;

    const {
      auditoriumWidth: W,
      auditoriumLength: L,
      auditoriumHeight: H,
      screenWidth,
      screenPosition,
      seatingRows,
      rowSpacing,
      rowElevationStep,
      firstRowZ,
    } = config;

    const topTierY = (seatingRows - 1) * rowElevationStep;
    const seatingMidZ = firstRowZ + ((seatingRows - 1) * rowSpacing) / 2;
    const sweetSpotY = Math.min(H - 1.5, topTierY * 0.55 + 1.3);
    const surroundY = Math.min(H - 1.4, Math.max(2.5, topTierY + 2.0));
    const backZ = L / 2;

    const screenRefDist = Math.max(9.0, L * 0.82);
    const surroundRefDist = Math.max(7.5, Math.min(W, L) * 0.68);

    const poses: Record<SpeakerChannelId, SpeakerPose> = {
      L: {
        position: [-screenWidth * 0.36, screenPosition[1], screenPosition[2] - 0.35],
        orientation: [screenWidth * 0.36, sweetSpotY - screenPosition[1], seatingMidZ - screenPosition[2]],
        refDistance: screenRefDist,
        rolloffFactor: 0.42,
      },
      C: {
        position: [0, screenPosition[1], screenPosition[2] - 0.35],
        orientation: [0, sweetSpotY - screenPosition[1], seatingMidZ - screenPosition[2]],
        refDistance: screenRefDist,
        rolloffFactor: 0.4,
      },
      R: {
        position: [screenWidth * 0.36, screenPosition[1], screenPosition[2] - 0.35],
        orientation: [-screenWidth * 0.36, sweetSpotY - screenPosition[1], seatingMidZ - screenPosition[2]],
        refDistance: screenRefDist,
        rolloffFactor: 0.42,
      },
      Ls: {
        position: [-(W / 2 - 0.35), surroundY, seatingMidZ],
        orientation: [W * 0.45, sweetSpotY - surroundY, 0],
        refDistance: surroundRefDist,
        rolloffFactor: 0.48,
      },
      Rs: {
        position: [W / 2 - 0.35, surroundY, seatingMidZ],
        orientation: [-W * 0.45, sweetSpotY - surroundY, 0],
        refDistance: surroundRefDist,
        rolloffFactor: 0.48,
      },
      Lrs: {
        position: [-Math.min(W * 0.34, Math.max(2.6, W / 2 - 1.4)), surroundY + 0.15, backZ - 0.3],
        orientation: [W * 0.25, sweetSpotY - surroundY, -(backZ - seatingMidZ)],
        refDistance: surroundRefDist,
        rolloffFactor: 0.48,
      },
      Rrs: {
        position: [Math.min(W * 0.34, Math.max(2.6, W / 2 - 1.4)), surroundY + 0.15, backZ - 0.3],
        orientation: [-W * 0.25, sweetSpotY - surroundY, -(backZ - seatingMidZ)],
        refDistance: surroundRefDist,
        rolloffFactor: 0.48,
      },
      TopL: {
        position: [-W * 0.22, H - 0.35, -L * 0.05],
        orientation: [W * 0.12, -(H - sweetSpotY), 0.1],
        refDistance: Math.max(5.0, H * 0.78),
        rolloffFactor: 0.45,
      },
      TopR: {
        position: [W * 0.22, H - 0.35, -L * 0.05],
        orientation: [-W * 0.12, -(H - sweetSpotY), 0.1],
        refDistance: Math.max(5.0, H * 0.78),
        rolloffFactor: 0.45,
      },
    };

    (Object.keys(poses) as SpeakerChannelId[]).forEach((id) => {
      const p = this.panners.get(id);
      const spec = poses[id];
      if (!p) return;
      p.refDistance = spec.refDistance;
      p.rolloffFactor = spec.rolloffFactor;
      this.setPannerTransform(p, spec.position, spec.orientation);
    });

    if (this.reverbNode) {
      this.reverbNode.buffer = this.createCinemaImpulseResponse(config.audioProfile.reverbDecay);
    }
  }

  private lastPose = {
    px: Number.NaN,
    py: Number.NaN,
    pz: Number.NaN,
    fx: Number.NaN,
    fy: Number.NaN,
    fz: Number.NaN,
    ux: Number.NaN,
    uy: Number.NaN,
    uz: Number.NaN,
  };

  /**
   * Smoothly interpolates Web Audio AudioListener position and head orientation only on meaningful
   * pose change so HRTF panning shifts seamlessly without zipper noise or stationary frame churn.
   */
  public updateListenerPose(
    px: number,
    py: number,
    pz: number,
    fx: number,
    fy: number,
    fz: number,
    ux: number,
    uy: number,
    uz: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.isInitialized) return;

    const lp = this.lastPose;
    if (
      Math.abs(px - lp.px) < 5e-4 &&
      Math.abs(py - lp.py) < 5e-4 &&
      Math.abs(pz - lp.pz) < 5e-4 &&
      Math.abs(fx - lp.fx) < 5e-4 &&
      Math.abs(fy - lp.fy) < 5e-4 &&
      Math.abs(fz - lp.fz) < 5e-4 &&
      Math.abs(ux - lp.ux) < 5e-4 &&
      Math.abs(uy - lp.uy) < 5e-4 &&
      Math.abs(uz - lp.uz) < 5e-4
    ) {
      return;
    }
    const isFirstSet = Number.isNaN(lp.px);
    lp.px = px;
    lp.py = py;
    lp.pz = pz;
    lp.fx = fx;
    lp.fy = fy;
    lp.fz = fz;
    lp.ux = ux;
    lp.uy = uy;
    lp.uz = uz;

    const listener = ctx.listener;
    if (listener.positionX) {
      if (isFirstSet) {
        listener.positionX.value = px;
        listener.positionY.value = py;
        listener.positionZ.value = pz;
        listener.forwardX.value = fx;
        listener.forwardY.value = fy;
        listener.forwardZ.value = fz;
        listener.upX.value = ux;
        listener.upY.value = uy;
        listener.upZ.value = uz;
      } else {
        const now = ctx.currentTime;
        listener.positionX.setTargetAtTime(px, now, 0.02);
        listener.positionY.setTargetAtTime(py, now, 0.02);
        listener.positionZ.setTargetAtTime(pz, now, 0.02);
        listener.forwardX.setTargetAtTime(fx, now, 0.02);
        listener.forwardY.setTargetAtTime(fy, now, 0.02);
        listener.forwardZ.setTargetAtTime(fz, now, 0.02);
        listener.upX.setTargetAtTime(ux, now, 0.02);
        listener.upY.setTargetAtTime(uy, now, 0.02);
        listener.upZ.setTargetAtTime(uz, now, 0.02);
      }
    } else if (typeof listener.setPosition === 'function') {
      listener.setPosition(px, py, pz);
      listener.setOrientation(fx, fy, fz, ux, uy, uz);
    }
  }

  public async resume(): Promise<void> {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Ignore resume error if blocked by autoplay policy
      }
    }
    if (this.ctx.state === 'running') {
      this.flushPendingVideos();
    }
    this.notifyStateChange();
  }

  public applyProfile(profile: AudioProfile, _seatOffsetRatio: number): void {
    this.currentProfile = profile;
    if (!this.ctx || !this.lowShelf || !this.highShelf) return;
    const now = this.ctx.currentTime;
    // Gentle cinema acoustic EQ curve (avoids muddy sub bloat or sibilant hiss)
    this.lowShelf.gain.setTargetAtTime(Math.min(2.2, profile.lowShelfGainDb * 0.6), now, 0.25);
    this.highShelf.gain.setTargetAtTime(Math.min(1.0, profile.highShelfGainDb * 0.5), now, 0.25);

    const spread = Math.max(0.35, Math.min(1.0, profile.spatialSpread));
    this.sideSurroundGains.forEach((g) => {
      g.gain.setTargetAtTime(0.16 + spread * 0.14, now, 0.25);
    });
    this.rearSurroundGains.forEach((g) => {
      g.gain.setTargetAtTime(0.11 + spread * 0.1, now, 0.25);
    });
    this.atmosHeightGains.forEach((g) => {
      g.gain.setTargetAtTime(0.1 + spread * 0.08, now, 0.25);
    });
    if (this.reverbWetGain) {
      this.reverbWetGain.gain.setTargetAtTime(0.04 + spread * 0.055, now, 0.25);
    }
  }

  public updateSeatPan(profile: AudioProfile, seatOffsetRatio: number): void {
    this.applyProfile(profile, seatOffsetRatio);
    if (this.currentConfig) {
      this.configureAuditoriumSpeakers(this.currentConfig);
    }
  }

  public attachVideoElement(videoEl: HTMLVideoElement): void {
    if (this.videoHijackDisabled) return;
    this.pendingVideos.add(videoEl);
    if (!this.ctx || !this.lowShelf) return;
    if (this.videoSources.has(videoEl)) return;
    // Only bind <video> after AudioContext is running and media has decoded frames
    if (this.ctx.state !== 'running' || videoEl.readyState < 2) return;

    try {
      const src = this.ctx.createMediaElementSource(videoEl);
      src.connect(this.lowShelf);
      videoEl.volume = 1;
      this.videoSources.set(videoEl, src);
    } catch {
      // Fallback: if browser blocks or element already bound, video plays directly
    }
  }

  private flushPendingVideos(): void {
    if (this.videoHijackDisabled || !this.ctx || !this.lowShelf || this.ctx.state !== 'running') return;
    this.pendingVideos.forEach((videoEl) => {
      if (this.videoSources.has(videoEl) || videoEl.readyState < 2) return;
      try {
        const src = this.ctx!.createMediaElementSource(videoEl);
        src.connect(this.lowShelf!);
        videoEl.volume = 1;
        this.videoSources.set(videoEl, src);
      } catch {
        // Ignore if element cannot be attached
      }
    });
    if (this.lastMixState) {
      const { settings, showState, windActive, windIntensity } = this.lastMixState;
      this.updateMix(settings, showState, windActive, windIntensity);
    }
  }

  public disableVideoHijack(): void {
    this.videoHijackDisabled = true;
    this.pendingVideos.clear();
    this.videoSources.forEach((src) => {
      try {
        src.disconnect();
      } catch {
        // Ignore
      }
    });
    this.videoSources.clear();
  }

  public hasActiveVideoSignal(): boolean {
    if (!this.signalAnalyser || !this.analyserBuf || this.ctx?.state !== 'running') {
      return false;
    }
    this.signalAnalyser.getFloatTimeDomainData(this.analyserBuf);
    for (let i = 0; i < this.analyserBuf.length; i++) {
      if (Math.abs(this.analyserBuf[i]) > 1e-5) {
        return true;
      }
    }
    return false;
  }

  public sampleAudioTelemetry(out: {
    active: boolean;
    subBass: number;
    bass: number;
    bassBalance: number;
    mid: number;
    high: number;
    transient: number;
    rms: number;
  }): void {
    if (
      this.ctx?.state === 'running' &&
      !this.videoHijackDisabled &&
      this.pendingVideos.size > this.videoSources.size
    ) {
      this.flushPendingVideos();
    }

    const mixMuted =
      Boolean(this.lastMixState?.settings.muted) ||
      (this.lastMixState ? this.lastMixState.settings.masterVolume <= 0.005 : false) ||
      (this.lastMixState ? this.lastMixState.settings.videoVolume <= 0.005 : false);

    if (
      !this.signalAnalyser ||
      !this.freqBuf ||
      this.ctx?.state !== 'running' ||
      this.videoSources.size === 0 ||
      this.videoHijackDisabled ||
      mixMuted
    ) {
      out.active = false;
      out.subBass = 0;
      out.bass = 0;
      out.bassBalance = 0;
      out.mid = 0;
      out.high = 0;
      out.transient = 0;
      out.rms = 0;
      this.bassBaseline *= 0.85;
      return;
    }

    const freq = this.freqBuf;
    this.signalAnalyser.getByteFrequencyData(freq);

    // Time-domain RMS loudness for physical sound-pressure verification
    let rms = 0;
    if (this.analyserBuf) {
      this.signalAnalyser.getFloatTimeDomainData(this.analyserBuf);
      let sqSum = 0;
      const samples = this.analyserBuf;
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        sqSum += s * s;
      }
      rms = Math.min(1, Math.sqrt(sqSum / samples.length) * 3.2);
    }

    const sr = this.ctx.sampleRate || 48000;
    const binHz = sr / this.signalAnalyser.fftSize;
    // Strict LFE & kick-drum bands only (25-115 Hz), excluding spoken dialogue & midrange instruments
    const subStart = Math.max(1, Math.floor(25 / binHz));
    const subEnd = Math.max(subStart, Math.min(freq.length - 1, Math.round(70 / binHz)));
    const bassEnd = Math.max(subEnd + 1, Math.min(freq.length - 1, Math.round(115 / binHz)));
    const midEnd = Math.max(bassEnd + 1, Math.min(freq.length - 1, Math.round(2200 / binHz)));
    const highEnd = Math.max(midEnd + 1, Math.min(freq.length - 1, Math.round(8500 / binHz)));

    let subSum = 0;
    let subPeak = 0;
    for (let i = subStart; i <= subEnd; i++) {
      const v = freq[i];
      subSum += v;
      if (v > subPeak) subPeak = v;
    }
    let bassSum = 0;
    let bassPeak = 0;
    for (let i = subStart; i <= bassEnd; i++) {
      const v = freq[i];
      bassSum += v;
      if (v > bassPeak) bassPeak = v;
    }
    let midSum = 0;
    for (let i = bassEnd + 1; i <= midEnd; i++) midSum += freq[i];
    let highSum = 0;
    for (let i = midEnd + 1; i <= highEnd; i++) highSum += freq[i];

    const subAvg = subSum / (Math.max(1, subEnd - subStart + 1) * 255);
    const bassAvg = bassSum / (Math.max(1, bassEnd - subStart + 1) * 255);
    const subRaw = (subPeak / 255) * 0.68 + subAvg * 0.32;
    const bassRaw = (bassPeak / 255) * 0.62 + bassAvg * 0.38;
    const midRaw = midSum / (Math.max(1, midEnd - bassEnd) * 255);
    const highRaw = highSum / (Math.max(1, highEnd - midEnd) * 255);

    const totalSignal = subRaw + bassRaw + midRaw + highRaw + rms;
    if (totalSignal < 0.015) {
      // Muted or completely silent audio track
      out.active = false;
      out.subBass = 0;
      out.bass = 0;
      out.bassBalance = 0;
      out.mid = 0;
      out.high = 0;
      out.transient = 0;
      out.rms = 0;
      this.bassBaseline *= 0.85;
      return;
    }

    // Calibrated noise gate so quiet speech/room floor stays strictly at 0 while real bass kicks punch cleanly
    const subBass = Math.max(0, (subRaw - 0.14) / 0.86);
    const bass = Math.max(0, (bassRaw - 0.16) / 0.84);
    const mid = Math.max(0, (midRaw - 0.06) / 0.94);
    const high = Math.max(0, (highRaw - 0.05) / 0.95);

    // Stereo L/R bass balance strictly below 115 Hz (-1 = left-heavy bass, +1 = right-heavy bass)
    let bassBalance = 0;
    if (
      this.leftBassAnalyser &&
      this.rightBassAnalyser &&
      this.leftFreqBuf &&
      this.rightFreqBuf &&
      (subBass > 0.08 || bass > 0.1)
    ) {
      this.leftBassAnalyser.getByteFrequencyData(this.leftFreqBuf);
      this.rightBassAnalyser.getByteFrequencyData(this.rightFreqBuf);
      const lrBinHz = sr / this.leftBassAnalyser.fftSize;
      const lrStart = Math.max(1, Math.floor(25 / lrBinHz));
      const lrEnd = Math.max(lrStart, Math.min(this.leftFreqBuf.length - 1, Math.round(115 / lrBinHz)));
      let lSum = 0;
      let rSum = 0;
      for (let i = lrStart; i <= lrEnd; i++) {
        lSum += this.leftFreqBuf[i];
        rSum += this.rightFreqBuf[i];
      }
      const denom = lSum + rSum;
      if (denom > 40) {
        const diff = (rSum - lSum) / denom;
        bassBalance = Math.abs(diff) < 0.07 ? 0 : Math.max(-1, Math.min(1, diff * 1.45));
      }
    }

    const peakBass = Math.max(subBass, bass);
    const deltaAboveFloor = peakBass - this.bassBaseline;
    // Asymmetric follower: locks tightly onto drum/explosion bass transients above running floor
    const floorAlpha = deltaAboveFloor > 0 ? 0.05 : 0.16;
    this.bassBaseline = this.bassBaseline * (1 - floorAlpha) + peakBass * floorAlpha;

    const transient = Math.min(
      1,
      Math.max(0, (deltaAboveFloor - 0.03) * 3.8) + Math.max(0, (peakBass - 0.72) * 0.4),
    );

    out.active = true;
    out.subBass = Math.min(1, subBass);
    out.bass = Math.min(1, bass);
    out.bassBalance = bassBalance;
    out.mid = Math.min(1, mid);
    out.high = Math.min(1, high);
    out.transient = transient;
    out.rms = rms;
  }

  public updateMix(
    settings: AudioSettings,
    showState: 'AUDITORIUM_OPEN' | 'SHOW_STARTING' | 'SHOW_PLAYING' | 'SHOW_COMPLETED',
    windActive = false,
    windIntensity = 0,
  ): void {
    this.lastMixState = { settings, showState, windActive, windIntensity };
    if (
      !this.ctx ||
      !this.masterGain ||
      !this.videoGain ||
      !this.ambienceGain ||
      !this.effectsGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const master = settings.muted ? 0 : settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.08);

    const isolateDialogue = Boolean(settings.dialogueIsolation && settings.spatialSimulation);
    this.lastDialogueIsolationEnabled = isolateDialogue;
    const dlgVol = Math.max(0, Math.min(1.5, settings.dialogueGain ?? 1.0));
    const musVol = Math.max(0, Math.min(1.5, settings.musicGain ?? 1.0));

    if (this.workletNode) {
      this.workletNode.port.postMessage({ bypassed: !isolateDialogue });
    }

    // Crossfade cleanly between:
    //   1. Strict Dialogue/Music Separated Spatial Array (dialogue -> behind screen ONLY, music/SFX -> all OTHER speakers)
    //   2. Classic 7.1.2 Dolby movie mix
    //   3. Beach PA PositionalAudio (with optional behind-screen dialogue bridge)
    //   4. Direct stereo bypass
    if (this.dolbyBusGain && this.stereoDirectGain) {
      this.lastSpatialEnabled = settings.spatialSimulation;
      if (this.beachPositionalActive && settings.spatialSimulation && !this.videoHijackDisabled) {
        this.dolbyBusGain.gain.setTargetAtTime(0, now, 0.08);
        this.stereoDirectGain.gain.setTargetAtTime(0, now, 0.08);
        this.beachDialogueBridgeGain?.gain.setTargetAtTime(isolateDialogue ? 0.92 * dlgVol : 0, now, 0.1);
        this.beachClassicLeftGain?.gain.setTargetAtTime(isolateDialogue ? 0 : 1, now, 0.1);
        this.beachClassicRightGain?.gain.setTargetAtTime(isolateDialogue ? 0 : 1, now, 0.1);
        this.beachMusicLeftGain?.gain.setTargetAtTime(isolateDialogue ? 1.0 * musVol : 0, now, 0.1);
        this.beachMusicRightGain?.gain.setTargetAtTime(isolateDialogue ? 1.0 * musVol : 0, now, 0.1);
      } else {
        this.dolbyBusGain.gain.setTargetAtTime(settings.spatialSimulation ? 0.95 : 0, now, 0.12);
        this.stereoDirectGain.gain.setTargetAtTime(settings.spatialSimulation ? 0 : 1, now, 0.12);
        this.beachDialogueBridgeGain?.gain.setTargetAtTime(0, now, 0.1);
        this.beachClassicLeftGain?.gain.setTargetAtTime(0, now, 0.1);
        this.beachClassicRightGain?.gain.setTargetAtTime(0, now, 0.1);
        this.beachMusicLeftGain?.gain.setTargetAtTime(0, now, 0.1);
        this.beachMusicRightGain?.gain.setTargetAtTime(0, now, 0.1);
      }
    }

    // Strict routing gates
    this.classicBusEnableGain?.gain.setTargetAtTime(isolateDialogue ? 0 : 1, now, 0.1);
    this.isolatedDialogueGate?.gain.setTargetAtTime(isolateDialogue ? 1 : 0, now, 0.1);
    this.isolatedMusicGate?.gain.setTargetAtTime(isolateDialogue ? 1 : 0, now, 0.1);
    this.dialogueMasterGain?.gain.setTargetAtTime(dlgVol, now, 0.06);
    this.musicMasterGain?.gain.setTargetAtTime(musVol, now, 0.06);

    if (!isolateDialogue) {
      this.stemTelemetry = {
        active: false,
        engine: 'off',
        dialogueLevel: 0,
        musicLevel: 0,
        vocalDetected: false,
        dominantRoute: 'silent',
      };
    }

    // Pure movie soundtrack output (zero artificial pink-noise ambience or wind static)
    const targetVideoGain = showState === 'SHOW_PLAYING' ? settings.videoVolume : 0.02;
    this.videoGain.gain.setTargetAtTime(targetVideoGain, now, 0.18);
    this.ambienceGain.gain.setTargetAtTime(0, now, 0.1);
    this.effectsGain.gain.setTargetAtTime(0, now, 0.1);
  }

  public fadeInVideo(durationSec = 1.0, targetVolume = 1): void {
    if (!this.ctx || !this.videoGain) return;
    const now = this.ctx.currentTime;
    this.videoGain.gain.cancelScheduledValues(now);
    if (this.ctx.state !== 'running') {
      this.videoGain.gain.setValueAtTime(targetVolume, now);
      return;
    }
    this.videoGain.gain.setValueAtTime(Math.max(0.04, Math.min(targetVolume, 0.08)), now);
    this.videoGain.gain.linearRampToValueAtTime(targetVolume, now + durationSec);
  }

  public fadeOutVideo(durationSec = 1.2): void {
    if (!this.ctx || !this.videoGain) return;
    const now = this.ctx.currentTime;
    this.videoGain.gain.cancelScheduledValues(now);
    this.videoGain.gain.setValueAtTime(this.videoGain.gain.value, now);
    this.videoGain.gain.linearRampToValueAtTime(0.0001, now + durationSec);
  }

  public modulateWind(_speedFactor: number): void {
    // Wind pink-noise modulation removed to keep cinema playback completely disturbance-free
  }

  public dispose(): void {
    this.videoSources.forEach((src) => {
      try {
        src.disconnect();
      } catch {
        // Ignore
      }
    });
    this.videoSources.clear();
    this.pendingVideos.clear();
    this.panners.clear();
    this.sideSurroundGains = [];
    this.rearSurroundGains = [];
    this.atmosHeightGains = [];
    if (this.ctx) {
      this.ctx.onstatechange = null;
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.videoGain = null;
    this.ambienceGain = null;
    this.effectsGain = null;
    this.lowShelf = null;
    this.highShelf = null;
    this.inputBus = null;
    this.signalAnalyser = null;
    this.analyserBuf = null;
    this.freqBuf = null;
    this.leftBassAnalyser = null;
    this.rightBassAnalyser = null;
    this.leftFreqBuf = null;
    this.rightFreqBuf = null;
    this.bassBaseline = 0;
    this.stereoDirectGain = null;
    this.dolbyBusGain = null;
    this.splitter = null;
    this.reverbNode = null;
    this.reverbWetGain = null;
    this.lfeGain = null;
    this.beachLeftFeed = null;
    this.beachRightFeed = null;
    this.beachPositionalActive = false;
    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      } catch {
        // Ignore
      }
    }
    this.workletNode = null;
    this.workletLoaded = false;
    this.workletLoading = false;
    this.classicBusEnableGain = null;
    this.isolatedDialogueGate = null;
    this.isolatedMusicGate = null;
    this.workletDialogueGain = null;
    this.workletMusicGain = null;
    this.fallbackDialogueGain = null;
    this.fallbackMusicGain = null;
    this.dialogueMasterGain = null;
    this.musicMasterGain = null;
    this.dialogueScreenPannerBus = null;
    this.beachDialogueBridgeGain = null;
    this.dialogueScreenLeftFeed = null;
    this.dialogueScreenRightFeed = null;
    this.beachClassicLeftGain = null;
    this.beachClassicRightGain = null;
    this.beachMusicLeftGain = null;
    this.beachMusicRightGain = null;
    this.dialogueAnalyser = null;
    this.musicAnalyser = null;
    this.dialogueTimeBuf = null;
    this.musicTimeBuf = null;
    this.stemTelemetry = {
      active: false,
      engine: 'off',
      dialogueLevel: 0,
      musicLevel: 0,
      vocalDetected: false,
      dominantRoute: 'silent',
    };
    this.currentProfile = null;
    this.currentConfig = null;
    this.lastMixState = null;
    this.isInitialized = false;
    this.iosSilenceUnlocked = false;
    this.videoHijackDisabled = isIosDevice();
    this.lastPose.px = Number.NaN;
    this.notifyStateChange();
  }

  public getStemTelemetry(): StemTelemetrySnapshot {
    if (!this.lastDialogueIsolationEnabled || this.ctx?.state !== 'running') {
      return {
        active: false,
        engine: 'off',
        dialogueLevel: 0,
        musicLevel: 0,
        vocalDetected: false,
        dominantRoute: 'silent',
      };
    }

    // When STFT AudioWorklet is active, return its exact post-mask stem levels
    if (this.workletLoaded && this.stemTelemetry.engine === 'worklet-stft') {
      return this.stemTelemetry;
    }

    // Otherwise sample RMS from the fallback Mid/Side + Formant separator analysers
    let dRms = 0;
    let mRms = 0;
    if (this.dialogueAnalyser && this.dialogueTimeBuf) {
      this.dialogueAnalyser.getFloatTimeDomainData(this.dialogueTimeBuf);
      let s = 0;
      for (let i = 0; i < this.dialogueTimeBuf.length; i++) {
        const v = this.dialogueTimeBuf[i];
        s += v * v;
      }
      dRms = Math.min(1, Math.sqrt(s / this.dialogueTimeBuf.length) * 3.8);
    }
    if (this.musicAnalyser && this.musicTimeBuf) {
      this.musicAnalyser.getFloatTimeDomainData(this.musicTimeBuf);
      let s = 0;
      for (let i = 0; i < this.musicTimeBuf.length; i++) {
        const v = this.musicTimeBuf[i];
        s += v * v;
      }
      mRms = Math.min(1, Math.sqrt(s / this.musicTimeBuf.length) * 3.4);
    }

    const active = dRms > 0.015 || mRms > 0.015;
    return {
      active: true,
      engine: 'ms-fallback',
      dialogueLevel: dRms,
      musicLevel: mRms,
      vocalDetected: dRms > mRms * 0.45 && dRms > 0.04,
      dominantRoute: !active
        ? 'silent'
        : dRms > mRms * 1.35
          ? 'dialogue'
          : mRms > dRms * 1.35
            ? 'music'
            : 'blend',
    };
  }

  public getRawContext(): AudioContext | null {
    return this.ctx;
  }

  public getAnalyserNode(): AnalyserNode | null {
    return this.signalAnalyser;
  }

  public getBeachSpeakerFeeds(): { left: GainNode | null; right: GainNode | null } {
    return { left: this.beachLeftFeed, right: this.beachRightFeed };
  }

  public setBeachPositionalActive(active: boolean): void {
    if (this.beachPositionalActive === active) return;
    this.beachPositionalActive = active;
    if (this.lastMixState) {
      const { settings, showState, windActive, windIntensity } = this.lastMixState;
      this.updateMix(settings, showState, windActive, windIntensity);
    }
  }

  private notifyStateChange(): void {
    const running = this.isRunning;
    this.stateListeners.forEach((cb) => cb(running));
  }

  public onStateChange(cb: (running: boolean) => void): () => void {
    this.stateListeners.add(cb);
    cb(this.isRunning);
    return () => {
      this.stateListeners.delete(cb);
    };
  }

  public isVideoAttached(videoEl: HTMLVideoElement | null): boolean {
    return Boolean(videoEl && this.videoSources.has(videoEl));
  }

  public get isVideoHijackDisabled(): boolean {
    return this.videoHijackDisabled;
  }

  public get initialized(): boolean {
    return this.isInitialized;
  }

  public get isRunning(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public get spatialActive(): boolean {
    return this.isInitialized && this.lastSpatialEnabled;
  }

  public get speakerCount(): number {
    return this.panners.size;
  }

  public playTicketScanSound(): void {
    try {
      this.unlockFromGesture();
      const ctx = this.ctx;
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const masterVol = this.lastMixState?.settings.muted
        ? 0
        : Math.max(0.22, this.lastMixState?.settings.masterVolume ?? 0.65);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.28 * masterVol, now);
      masterGain.connect(ctx.destination);

      // 1. Optical laser head wake-up micro-tick as ticket approaches sensor (t ~ 0.38s)
      const wakeOsc = ctx.createOscillator();
      const wakeGain = ctx.createGain();
      wakeOsc.type = 'sine';
      wakeOsc.frequency.setValueAtTime(1180, now + 0.36);
      wakeGain.gain.setValueAtTime(0.0001, now + 0.36);
      wakeGain.gain.exponentialRampToValueAtTime(0.16, now + 0.37);
      wakeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      wakeOsc.connect(wakeGain);
      wakeGain.connect(masterGain);
      wakeOsc.start(now + 0.36);
      wakeOsc.stop(now + 0.44);

      // 2. Crisp crystalline VIP optical confirmation chime (t ~ 0.88s, synced to laser sweep finish)
      const chimeTimes: [number, number, number][] = [
        [0.88, 1760, 0.36],
        [0.97, 2349.32, 0.44],
      ];
      chimeTimes.forEach(([offset, freq, peak]) => {
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + offset);
        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(freq * 2, now + offset);

        g.gain.setValueAtTime(0.0001, now + offset);
        g.gain.exponentialRampToValueAtTime(peak, now + offset + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16);

        const overGain = ctx.createGain();
        overGain.gain.value = 0.14;
        osc.connect(g);
        overtone.connect(overGain);
        overGain.connect(g);
        g.connect(masterGain);

        osc.start(now + offset);
        overtone.start(now + offset);
        osc.stop(now + offset + 0.18);
        overtone.stop(now + offset + 0.18);
      });

      // 3. Electromagnetic solenoid unlatch + smooth pneumatic glass barrier retraction (t ~ 0.96s)
      const latchOsc = ctx.createOscillator();
      const latchGain = ctx.createGain();
      latchOsc.type = 'triangle';
      latchOsc.frequency.setValueAtTime(220, now + 0.94);
      latchOsc.frequency.exponentialRampToValueAtTime(68, now + 1.02);
      latchGain.gain.setValueAtTime(0.0001, now + 0.94);
      latchGain.gain.exponentialRampToValueAtTime(0.45, now + 0.95);
      latchGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.04);
      latchOsc.connect(latchGain);
      latchGain.connect(masterGain);
      latchOsc.start(now + 0.94);
      latchOsc.stop(now + 1.06);

      // Soft pneumatic air-slide whoosh for glass turnstile wings
      const noiseLen = Math.floor(ctx.sampleRate * 0.34);
      const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.8;
      bp.frequency.setValueAtTime(520, now + 0.96);
      bp.frequency.exponentialRampToValueAtTime(160, now + 1.28);
      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.0001, now + 0.96);
      airGain.gain.exponentialRampToValueAtTime(0.18, now + 1.02);
      airGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
      noiseSrc.connect(bp);
      bp.connect(airGain);
      airGain.connect(masterGain);
      noiseSrc.start(now + 0.96);
      noiseSrc.stop(now + 1.32);
    } catch {
      // Non-fatal if browser blocks Web Audio before interaction
    }
  }
}

export const cinemaAudioEngine = new CinemaAudioEngine();
