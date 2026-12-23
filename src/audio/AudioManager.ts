import type {
  PoliceHudState,
  PowerUpType,
  RadioState,
  RadioStationId,
  VehicleState,
} from '../types';
import { RadioEngine } from './RadioEngine';
import { SfxEngine } from './SfxEngine';

const MASTER_VOLUME = 0.85;
const RADIO_BUS_VOLUME = 0.48;
const SFX_BUS_VOLUME = 0.78;

// 256-sample (~5.8ms) native 44.1kHz 16-bit mono silent PCM WAV used to promote
// iOS Safari into the Media Playback audio channel so sound works even when the
// iPhone physical Silent/Ring switch is ON.
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRiQCAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==';

export interface AudioStatus {
  state: string;
  muted: boolean;
  stationId: RadioStationId;
}

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

interface NavigatorWithAudioSession {
  audioSession?: {
    type?: string;
  };
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterCompressor: DynamicsCompressorNode | null = null;
  private radioBusGain: GainNode | null = null;
  private sfxBusGain: GainNode | null = null;

  private readonly radio = new RadioEngine();
  private readonly sfx = new SfxEngine();

  private iosSilentAudio: HTMLAudioElement | null = null;
  private iosAudioUnlocked = false;
  private iosAudioUnlockPending = false;
  private didPlaySilentBuffer = false;
  private wasRunning = false;

  private muted = false;
  private disposed = false;

  private readonly handleContextStateChange = (): void => {
    if (this.disposed || !this.ctx) return;
    if (this.ctx.state === 'running') {
      this.onContextRunning();
    } else {
      // iOS 'interrupted' or 'suspended': reset flags so next resume restores buses & session
      this.wasRunning = false;
      this.didPlaySilentBuffer = false;
      this.iosAudioUnlocked = false;
    }
  };

  /**
   * Safely creates and/or resumes the Web Audio API context on user gesture,
   * promotes iOS Safari to Media Playback mode (bypassing the hardware silent switch),
   * and handles both 'suspended' and iOS 'interrupted' states.
   * Never throws if called before a gesture or in headless environments.
   */
  public unlock(): void {
    if (this.disposed) return;

    // 1. iOS 17+ Media Playback channel + legacy iOS <audio playsinline> silent-switch bypass
    this.ensurePlaybackAudioSession();
    this.triggerIosSilentAudio();

    const ctx = this.ensureContext();
    if (!ctx) return;

    const state = ctx.state as string;
    if (state === 'closed') return;

    // 2. Synchronous 1-sample silent buffer wake-up for iOS Safari Web Audio hardware
    if (state !== 'running' || !this.didPlaySilentBuffer) {
      this.playSilentWebAudioBuffer(ctx);
    }

    if (state === 'running') {
      this.onContextRunning();
      return;
    }

    // 3. Resume from BOTH 'suspended' AND iOS Safari's 'interrupted' state
    try {
      const res = ctx.resume();
      if (res && typeof res.then === 'function') {
        res
          .then(() => {
            if (!this.disposed && this.ctx && this.ctx.state === 'running') {
              this.onContextRunning();
            }
          })
          .catch(() => {
            // Autoplay blocked before gesture; will succeed on next gesture
          });
      }
    } catch {
      // Ignore resume errors safely
    }
  }

  private ensurePlaybackAudioSession(): void {
    if (typeof navigator === 'undefined') return;
    try {
      const nav = navigator as unknown as NavigatorWithAudioSession;
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // Ignore browsers without writable navigator.audioSession
    }
  }

  private triggerIosSilentAudio(): void {
    if (this.iosAudioUnlocked || this.iosAudioUnlockPending) return;
    if (typeof document === 'undefined' || typeof Audio === 'undefined') return;

    try {
      if (!this.iosSilentAudio) {
        const el = document.createElement('audio');
        el.setAttribute('playsinline', '');
        el.setAttribute('webkit-playsinline', '');
        el.preload = 'auto';
        el.muted = false;
        el.volume = 1;
        el.src = SILENT_WAV_DATA_URI;
        this.iosSilentAudio = el;
      }

      this.iosAudioUnlockPending = true;
      const playPromise = this.iosSilentAudio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            this.iosAudioUnlockPending = false;
            this.iosAudioUnlocked = true;
          })
          .catch(() => {
            this.iosAudioUnlockPending = false;
          });
      } else {
        this.iosAudioUnlockPending = false;
        this.iosAudioUnlocked = true;
      }
    } catch {
      this.iosAudioUnlockPending = false;
    }
  }

  private playSilentWebAudioBuffer(ctx: AudioContext): void {
    try {
      const rate =
        Number.isFinite(ctx.sampleRate) && ctx.sampleRate > 0 ? ctx.sampleRate : 44100;
      const buf = ctx.createBuffer(1, 1, rate);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore buffer wake errors safely
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;

    const AudioCtxCtor =
      window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext;
    if (!AudioCtxCtor) return null;

    try {
      const ctx = new AudioCtxCtor();

      // Master dynamics compressor so layered music + engine + SFX never clip or distort
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(12, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(this.muted ? 0.0 : MASTER_VOLUME, ctx.currentTime);

      const radioBus = ctx.createGain();
      radioBus.gain.setValueAtTime(RADIO_BUS_VOLUME, ctx.currentTime);

      const sfxBus = ctx.createGain();
      sfxBus.gain.setValueAtTime(SFX_BUS_VOLUME, ctx.currentTime);

      radioBus.connect(compressor);
      sfxBus.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      if (typeof ctx.addEventListener === 'function') {
        ctx.addEventListener('statechange', this.handleContextStateChange);
      }

      this.ctx = ctx;
      this.masterCompressor = compressor;
      this.masterGain = masterGain;
      this.radioBusGain = radioBus;
      this.sfxBusGain = sfxBus;

      this.radio.init(ctx, radioBus);
      this.radio.setMuted(this.muted);
      this.sfx.init(ctx, sfxBus);
      this.sfx.setMuted(this.muted);

      return ctx;
    } catch {
      return null;
    }
  }

  private onContextRunning(): void {
    if (!this.ctx || this.disposed) return;
    this.didPlaySilentBuffer = true;

    if (!this.wasRunning) {
      this.wasRunning = true;
      const now = this.ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(this.muted ? 0.0 : MASTER_VOLUME, now, 0.02);
      }
      if (this.radioBusGain) {
        this.radioBusGain.gain.cancelScheduledValues(now);
        this.radioBusGain.gain.setTargetAtTime(RADIO_BUS_VOLUME, now, 0.02);
      }
      if (this.sfxBusGain) {
        this.sfxBusGain.gain.cancelScheduledValues(now);
        this.sfxBusGain.gain.setTargetAtTime(SFX_BUS_VOLUME, now, 0.02);
      }
    }

    this.radio.ensurePlaying();
    this.sfx.ensureContinuousStarted();
  }

  public getAudioStatus(): AudioStatus {
    return {
      state: this.ctx ? this.ctx.state : 'uninitialized',
      muted: this.muted,
      stationId: this.radio.getStationId(),
    };
  }

  public nextStation(): RadioState {
    if (!this.disposed) {
      this.ensurePlaybackAudioSession();
      this.triggerIosSilentAudio();
      this.ensureContext();
    }
    const state = this.radio.nextStation();
    if (!this.disposed) {
      this.unlock();
    }
    return state;
  }

  public prevStation(): RadioState {
    if (!this.disposed) {
      this.ensurePlaybackAudioSession();
      this.triggerIosSilentAudio();
      this.ensureContext();
    }
    const state = this.radio.prevStation();
    if (!this.disposed) {
      this.unlock();
    }
    return state;
  }

  public setStation(id: RadioStationId): RadioState {
    return this.radio.setStation(id, true);
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.radio.setMuted(this.muted);
    this.sfx.setMuted(this.muted);

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0.0 : MASTER_VOLUME, now, 0.02);
    }

    return this.muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getRadioState(): RadioState {
    return this.radio.getRadioState();
  }

  public update(
    dt: number,
    vehicle: VehicleState,
    police: PoliceHudState,
    carEnginePitch: number,
  ): void {
    if (this.disposed) return;
    this.sfx.update(dt, vehicle, police, carEnginePitch);
  }

  // ---------- ONE-SHOT SFX FACADE ----------

  public playCash(big?: boolean): void {
    if (this.disposed) return;
    this.sfx.playCash(big);
  }

  public playDriftBank(multiplier: number): void {
    if (this.disposed) return;
    this.sfx.playDriftBank(multiplier);
  }

  public playPowerUp(kind: PowerUpType): void {
    if (this.disposed) return;
    this.sfx.playPowerUp(kind);
  }

  public playSmash(): void {
    if (this.disposed) return;
    this.sfx.playSmash();
  }

  public playCrash(intensity: number): void {
    if (this.disposed) return;
    this.sfx.playCrash(intensity);
  }

  public playMissionStart(): void {
    if (this.disposed) return;
    this.duckRadio(0.28, 0.55);
    this.sfx.playMissionStart();
  }

  public playMissionComplete(): void {
    if (this.disposed) return;
    this.duckRadio(0.24, 0.9);
    this.sfx.playMissionComplete();
  }

  public playBusted(): void {
    if (this.disposed) return;
    this.duckRadio(0.2, 0.95);
    this.sfx.playBusted();
  }

  public playUiClick(): void {
    if (this.disposed) return;
    this.sfx.playUiClick();
  }

  public playHorn(): void {
    if (this.disposed) return;
    this.sfx.playHorn();
  }

  public playJumpLaunch(): void {
    if (this.disposed) return;
    this.sfx.playJumpLaunch();
  }

  public playJumpLand(big?: boolean): void {
    if (this.disposed) return;
    this.sfx.playJumpLand(big);
  }

  public playUpgrade(): void {
    if (this.disposed) return;
    this.sfx.playUpgrade();
  }

  public playCountdown(go?: boolean): void {
    if (this.disposed) return;
    this.sfx.playCountdown(go);
  }

  public playSkillCombo(): void {
    if (this.disposed) return;
    this.sfx.playSkillCombo();
  }

  public playPostcardStamp(): void {
    if (this.disposed) return;
    this.duckRadio(0.3, 0.36);
    this.sfx.playPostcardStamp();
  }

  private duckRadio(duckGain: number, holdSec: number): void {
    if (!this.ctx || !this.radioBusGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    try {
      this.radioBusGain.gain.cancelScheduledValues(now);
      this.radioBusGain.gain.setValueAtTime(this.radioBusGain.gain.value, now);
      this.radioBusGain.gain.linearRampToValueAtTime(duckGain, now + 0.04);
      this.radioBusGain.gain.setValueAtTime(duckGain, now + holdSec);
      this.radioBusGain.gain.linearRampToValueAtTime(RADIO_BUS_VOLUME, now + holdSec + 0.38);
    } catch {
      // Ignore scheduling errors
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.radio.dispose();
    this.sfx.dispose();

    if (this.iosSilentAudio) {
      try {
        this.iosSilentAudio.pause();
        this.iosSilentAudio.removeAttribute('src');
        this.iosSilentAudio.load();
      } catch {
        // Ignore cleanup errors
      }
      this.iosSilentAudio = null;
    }

    try {
      this.radioBusGain?.disconnect();
      this.sfxBusGain?.disconnect();
      this.masterCompressor?.disconnect();
      this.masterGain?.disconnect();
    } catch {
      // Ignore
    }

    if (this.ctx) {
      try {
        if (typeof this.ctx.removeEventListener === 'function') {
          this.ctx.removeEventListener('statechange', this.handleContextStateChange);
        }
        void this.ctx.close();
      } catch {
        // Ignore
      }
      this.ctx = null;
    }

    this.radioBusGain = null;
    this.sfxBusGain = null;
    this.masterCompressor = null;
    this.masterGain = null;
    this.wasRunning = false;
    this.didPlaySilentBuffer = false;
    this.iosAudioUnlocked = false;
    this.iosAudioUnlockPending = false;
  }
}
