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

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterCompressor: DynamicsCompressorNode | null = null;
  private radioBusGain: GainNode | null = null;
  private sfxBusGain: GainNode | null = null;

  private readonly radio = new RadioEngine();
  private readonly sfx = new SfxEngine();

  private muted = false;
  private disposed = false;

  /**
   * Safely creates and/or resumes the Web Audio API context on user gesture.
   * Never throws if called before a gesture or in headless environments.
   */
  public unlock(): void {
    if (this.disposed) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'running') {
      this.onContextRunning();
      return;
    }

    if (ctx.state === 'suspended') {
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
    this.radio.ensurePlaying();
  }

  public nextStation(): RadioState {
    if (!this.disposed) {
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
  }
}
