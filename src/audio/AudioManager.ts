import type {
  PoliceHudState,
  PowerUpType,
  RadioState,
  RadioStationId,
  VehicleState,
} from '../types';
import { RadioEngine } from './RadioEngine';
import { SfxEngine } from './SfxEngine';
import { TitleThemeEngine } from './TitleThemeEngine';

const DEFAULT_MASTER_VOLUME = 0.85;
const RADIO_BUS_BASE_VOLUME = 0.48;
const TITLE_THEME_BUS_GAIN = 1.35;
const SFX_BUS_BASE_VOLUME = 0.78;
const DEFAULT_CROSSFADE_SEC = 0.9;

// 256-sample (~5.8ms) native 44.1kHz 16-bit mono silent PCM WAV used to promote
// iOS Safari into the Media Playback audio channel so sound works even when the
// iPhone physical Silent/Ring switch is ON.
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRiQCAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==';

export type AudioMusicMode = 'title' | 'radio';

export interface AudioStatus {
  state: string;
  muted: boolean;
  stationId: RadioStationId;
  mode: AudioMusicMode;
  titleMusicPlaying: boolean;
}

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

interface NavigatorWithAudioSession {
  audioSession?: {
    type?: string;
  };
}

function clampUnit(v: number, fallback: number): number {
  if (!Number.isFinite(v)) return fallback;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterCompressor: DynamicsCompressorNode | null = null;
  private musicMasterGain: GainNode | null = null;
  private titleBusGain: GainNode | null = null;
  private radioBusGain: GainNode | null = null;
  private sfxBusGain: GainNode | null = null;

  private readonly radio = new RadioEngine();
  private readonly titleTheme = new TitleThemeEngine();
  private readonly sfx = new SfxEngine();

  private iosSilentAudio: HTMLAudioElement | null = null;
  private iosAudioUnlocked = false;
  private iosAudioUnlockPending = false;
  private didPlaySilentBuffer = false;
  private wasRunning = false;

  private musicMode: AudioMusicMode = 'title';
  private crossfadeStopTimer: number | null = null;

  private masterVolume = DEFAULT_MASTER_VOLUME;
  private musicVolume = 1.0;
  private sfxVolume = 1.0;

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
   * Starts Title Screen music automatically if still in 'title' mode.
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
      const now = ctx.currentTime;

      // Master dynamics compressor so layered music + engine + SFX never clip or distort
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, now);
      compressor.knee.setValueAtTime(12, now);
      compressor.ratio.setValueAtTime(4, now);
      compressor.attack.setValueAtTime(0.004, now);
      compressor.release.setValueAtTime(0.18, now);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(this.muted ? 0.0 : this.masterVolume, now);

      const musicMaster = ctx.createGain();
      musicMaster.gain.setValueAtTime(RADIO_BUS_BASE_VOLUME * this.musicVolume, now);

      const titleBus = ctx.createGain();
      titleBus.gain.setValueAtTime(this.musicMode === 'title' ? 0.0001 : 0.0001, now);

      const radioBus = ctx.createGain();
      radioBus.gain.setValueAtTime(this.musicMode === 'radio' ? 1.0 : 0.0001, now);

      const sfxBus = ctx.createGain();
      sfxBus.gain.setValueAtTime(SFX_BUS_BASE_VOLUME * this.sfxVolume, now);

      titleBus.connect(musicMaster);
      radioBus.connect(musicMaster);
      musicMaster.connect(compressor);
      sfxBus.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      if (typeof ctx.addEventListener === 'function') {
        ctx.addEventListener('statechange', this.handleContextStateChange);
      }

      this.ctx = ctx;
      this.masterCompressor = compressor;
      this.masterGain = masterGain;
      this.musicMasterGain = musicMaster;
      this.titleBusGain = titleBus;
      this.radioBusGain = radioBus;
      this.sfxBusGain = sfxBus;

      this.titleTheme.init(ctx, titleBus);
      this.titleTheme.setMuted(this.muted);
      this.radio.init(ctx, radioBus);
      this.radio.setMuted(this.muted);
      this.sfx.init(ctx, sfxBus);
      this.sfx.setMuted(this.muted);
      this.sfx.setEngineSilenced(this.musicMode === 'title');

      return ctx;
    } catch {
      return null;
    }
  }

  private clearCrossfadeTimer(): void {
    if (this.crossfadeStopTimer !== null) {
      if (typeof window !== 'undefined' && typeof window.clearTimeout === 'function') {
        window.clearTimeout(this.crossfadeStopTimer);
      }
      this.crossfadeStopTimer = null;
    }
  }

  private onContextRunning(): void {
    if (!this.ctx || this.disposed) return;
    this.didPlaySilentBuffer = true;

    const now = this.ctx.currentTime;
    if (!this.wasRunning) {
      this.wasRunning = true;
      if (this.masterGain) {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(this.muted ? 0.0 : this.masterVolume, now, 0.02);
      }
      if (this.musicMasterGain) {
        this.musicMasterGain.gain.cancelScheduledValues(now);
        this.musicMasterGain.gain.setTargetAtTime(
          RADIO_BUS_BASE_VOLUME * this.musicVolume,
          now,
          0.02,
        );
      }
      if (this.sfxBusGain) {
        this.sfxBusGain.gain.cancelScheduledValues(now);
        this.sfxBusGain.gain.setTargetAtTime(SFX_BUS_BASE_VOLUME * this.sfxVolume, now, 0.02);
      }
    }

    this.sfx.setEngineSilenced(this.musicMode === 'title');
    this.sfx.ensureContinuousStarted();

    if (this.musicMode === 'title') {
      if (this.radioBusGain) {
        this.radioBusGain.gain.cancelScheduledValues(now);
        this.radioBusGain.gain.setTargetAtTime(0.0001, now, 0.03);
      }
      if (this.titleBusGain) {
        const alreadyActive = this.titleTheme.isActive();
        this.titleBusGain.gain.cancelScheduledValues(now);
        if (!alreadyActive) {
          this.titleBusGain.gain.setValueAtTime(0.0001, now);
          this.titleBusGain.gain.linearRampToValueAtTime(TITLE_THEME_BUS_GAIN, now + 0.24);
        } else {
          this.titleBusGain.gain.setTargetAtTime(TITLE_THEME_BUS_GAIN, now, 0.03);
        }
      }
      this.titleTheme.ensurePlaying();
    } else {
      if (this.titleBusGain && !this.crossfadeStopTimer) {
        this.titleBusGain.gain.cancelScheduledValues(now);
        this.titleBusGain.gain.setTargetAtTime(0.0001, now, 0.03);
      }
      if (this.radioBusGain && !this.crossfadeStopTimer) {
        this.radioBusGain.gain.cancelScheduledValues(now);
        this.radioBusGain.gain.setTargetAtTime(1.0, now, 0.03);
      }
      this.radio.ensurePlaying();
    }
  }

  // ---------- TITLE SCREEN MUSIC & CROSSFADE ----------

  /**
   * Best-effort autoplay attempt on Title Screen mount.
   * Silently succeeds in browsers/PWAs that permit autoplay, and quietly waits
   * for the first gesture/tap (or the Title Screen music pill) otherwise.
   */
  public tryAutoStartTitleMusic(): void {
    if (this.disposed || this.musicMode !== 'title') return;
    this.unlock();
  }

  /**
   * Toggles Title Screen music cleanly from the Title Screen `♪ MUSIC` pill
   * without launching gameplay: unlocks audio & starts La Dolce Fuga if not yet
   * running, or toggles mute once active.
   */
  public toggleTitleMusic(): { playing: boolean; muted: boolean } {
    if (this.disposed) {
      return { playing: false, muted: this.muted };
    }
    this.musicMode = 'title';
    const wasRunning = Boolean(this.ctx && this.ctx.state === 'running');
    if (!wasRunning) {
      // First tap on the pill: always unmute & start the theme immediately
      if (this.muted) {
        this.muted = false;
        this.titleTheme.setMuted(false);
        this.radio.setMuted(false);
        this.sfx.setMuted(false);
      }
      this.unlock();
      this.startTitleMusic(0.25);
      return { playing: true, muted: false };
    }
    if (this.muted) {
      this.toggleMute();
      this.startTitleMusic(0.25);
      return { playing: true, muted: false };
    }
    if (!this.titleTheme.isActive()) {
      this.startTitleMusic(0.25);
      return { playing: true, muted: false };
    }
    const nowMuted = this.toggleMute();
    return { playing: !nowMuted, muted: nowMuted };
  }

  /**
   * Enters Title Screen mode and starts (or crossfades into) the original
   * 1960s Italian Job-style Riviera theme. Safe to call before unlock().
   */
  public startTitleMusic(fadeSec = 0.7): void {
    if (this.disposed) return;
    const dur = Math.max(0.05, Number.isFinite(fadeSec) ? fadeSec : 0.7);
    this.clearCrossfadeTimer();
    this.musicMode = 'title';
    this.sfx.setEngineSilenced(true);

    if (!this.ctx || this.ctx.state !== 'running') {
      return;
    }

    const now = this.ctx.currentTime;
    this.titleTheme.ensurePlaying();

    if (this.titleBusGain) {
      this.titleBusGain.gain.cancelScheduledValues(now);
      this.titleBusGain.gain.setValueAtTime(
        Math.max(0.0001, this.titleBusGain.gain.value),
        now,
      );
      this.titleBusGain.gain.linearRampToValueAtTime(TITLE_THEME_BUS_GAIN, now + dur);
    }

    if (this.radioBusGain) {
      this.radioBusGain.gain.cancelScheduledValues(now);
      this.radioBusGain.gain.setValueAtTime(
        Math.max(0.0001, this.radioBusGain.gain.value),
        now,
      );
      this.radioBusGain.gain.linearRampToValueAtTime(0.0001, now + dur);
    }

    if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
      this.crossfadeStopTimer = window.setTimeout(() => {
        this.crossfadeStopTimer = null;
        if (!this.disposed && this.musicMode === 'title') {
          this.radio.pausePlayback();
        }
      }, Math.round((dur + 0.08) * 1000));
    } else {
      this.radio.pausePlayback();
    }
  }

  /**
   * Fades out and stops Title Screen music cleanly.
   */
  public stopTitleMusic(fadeSec = 0.35): void {
    if (this.disposed) return;
    const dur = Math.max(0.02, Number.isFinite(fadeSec) ? fadeSec : 0.35);
    this.clearCrossfadeTimer();

    if (!this.ctx || this.ctx.state !== 'running' || !this.titleBusGain) {
      this.titleTheme.stop();
      return;
    }

    const now = this.ctx.currentTime;
    this.titleBusGain.gain.cancelScheduledValues(now);
    this.titleBusGain.gain.setValueAtTime(
      Math.max(0.0001, this.titleBusGain.gain.value),
      now,
    );
    this.titleBusGain.gain.linearRampToValueAtTime(0.0001, now + dur);

    if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
      this.crossfadeStopTimer = window.setTimeout(() => {
        this.crossfadeStopTimer = null;
        if (!this.disposed && this.musicMode !== 'title') {
          this.titleTheme.stop();
        }
      }, Math.round((dur + 0.06) * 1000));
    } else {
      this.titleTheme.stop();
    }
  }

  /**
   * Smoothly crossfades from Title Screen music into in-game Radio on game start
   * and brings the continuous car engine audio online.
   */
  public crossfadeToRadio(
    stationId?: RadioStationId,
    durationSec = DEFAULT_CROSSFADE_SEC,
  ): RadioState {
    if (this.disposed) return this.radio.getRadioState();

    const targetStation = stationId ?? this.radio.getStationId();
    const fadeSec = Math.max(0.08, Number.isFinite(durationSec) ? durationSec : DEFAULT_CROSSFADE_SEC);
    const wasTitle = this.musicMode === 'title';

    this.clearCrossfadeTimer();
    this.musicMode = 'radio';
    this.sfx.setEngineSilenced(false);

    // If AudioContext is not running yet, record desired station; onContextRunning starts it immediately
    if (!this.ctx || this.ctx.state !== 'running') {
      return this.radio.setStation(targetStation, false);
    }

    const now = this.ctx.currentTime;
    const titleWasPlaying = wasTitle && this.titleTheme.isActive();

    if (titleWasPlaying) {
      // Smooth crossfade out of 60s Riviera Title Theme
      if (this.titleBusGain) {
        this.titleBusGain.gain.cancelScheduledValues(now);
        this.titleBusGain.gain.setValueAtTime(
          Math.max(0.0001, this.titleBusGain.gain.value),
          now,
        );
        this.titleBusGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      }

      if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
        this.crossfadeStopTimer = window.setTimeout(() => {
          this.crossfadeStopTimer = null;
          if (!this.disposed && this.musicMode === 'radio') {
            this.titleTheme.stop();
          }
        }, Math.round((fadeSec + 0.08) * 1000));
      } else {
        this.titleTheme.stop();
      }

      // Smooth crossfade into selected radio station (no harsh FM static burst during musical crossfade)
      if (this.radioBusGain) {
        this.radioBusGain.gain.cancelScheduledValues(now);
        this.radioBusGain.gain.setValueAtTime(0.0001, now);
        this.radioBusGain.gain.linearRampToValueAtTime(1.0, now + fadeSec);
      }
      const state = this.radio.setStation(targetStation, false);
      this.radio.ensurePlaying();
      return state;
    }

    // Direct start into radio (e.g. Play was the first tap before title music began)
    this.titleTheme.stop();
    if (this.titleBusGain) {
      this.titleBusGain.gain.cancelScheduledValues(now);
      this.titleBusGain.gain.setValueAtTime(0.0001, now);
    }
    if (this.radioBusGain) {
      this.radioBusGain.gain.cancelScheduledValues(now);
      this.radioBusGain.gain.setValueAtTime(1.0, now);
    }
    const state = this.radio.setStation(targetStation, !wasTitle);
    this.radio.ensurePlaying();
    return state;
  }

  public isTitleMusicPlaying(): boolean {
    return this.musicMode === 'title' && this.titleTheme.isActive();
  }

  // ---------- VOLUME & MUTE CONTROLS ----------

  public setMasterVolume(volume: number): void {
    this.masterVolume = clampUnit(volume, DEFAULT_MASTER_VOLUME);
    if (this.ctx && this.masterGain && !this.muted) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.masterVolume, now, 0.025);
    }
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public setMusicVolume(volume: number): void {
    this.musicVolume = clampUnit(volume, 1.0);
    if (this.ctx && this.musicMasterGain) {
      const now = this.ctx.currentTime;
      this.musicMasterGain.gain.cancelScheduledValues(now);
      this.musicMasterGain.gain.setTargetAtTime(
        RADIO_BUS_BASE_VOLUME * this.musicVolume,
        now,
        0.025,
      );
    }
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setSfxVolume(volume: number): void {
    this.sfxVolume = clampUnit(volume, 1.0);
    if (this.ctx && this.sfxBusGain) {
      const now = this.ctx.currentTime;
      this.sfxBusGain.gain.cancelScheduledValues(now);
      this.sfxBusGain.gain.setTargetAtTime(
        SFX_BUS_BASE_VOLUME * this.sfxVolume,
        now,
        0.025,
      );
    }
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public getAudioStatus(): AudioStatus {
    return {
      state: this.ctx ? this.ctx.state : 'uninitialized',
      muted: this.muted,
      stationId: this.radio.getStationId(),
      mode: this.musicMode,
      titleMusicPlaying: this.isTitleMusicPlaying(),
    };
  }

  public nextStation(): RadioState {
    if (!this.disposed) {
      this.ensurePlaybackAudioSession();
      this.triggerIosSilentAudio();
      this.ensureContext();
    }
    if (this.musicMode === 'title') {
      const next = this.radio.nextStation();
      this.crossfadeToRadio(next.stationId, 0.6);
      if (!this.disposed) this.unlock();
      return this.radio.getRadioState();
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
    if (this.musicMode === 'title') {
      const prev = this.radio.prevStation();
      this.crossfadeToRadio(prev.stationId, 0.6);
      if (!this.disposed) this.unlock();
      return this.radio.getRadioState();
    }
    const state = this.radio.prevStation();
    if (!this.disposed) {
      this.unlock();
    }
    return state;
  }

  public setStation(id: RadioStationId): RadioState {
    if (this.musicMode === 'title') {
      return this.crossfadeToRadio(id, DEFAULT_CROSSFADE_SEC);
    }
    return this.radio.setStation(id, true);
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.titleTheme.setMuted(this.muted);
    this.radio.setMuted(this.muted);
    this.sfx.setMuted(this.muted);

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0.0 : this.masterVolume, now, 0.02);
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
    supercharged = false,
  ): void {
    if (this.disposed) return;
    this.sfx.update(dt, vehicle, police, carEnginePitch, supercharged);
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
    this.duckMusic(0.58, 0.55);
    this.sfx.playMissionStart();
  }

  public playMissionComplete(): void {
    if (this.disposed) return;
    this.duckMusic(0.5, 0.9);
    this.sfx.playMissionComplete();
  }

  public playBusted(): void {
    if (this.disposed) return;
    this.duckMusic(0.42, 0.95);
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
    this.duckMusic(0.62, 0.36);
    this.sfx.playPostcardStamp();
  }

  private duckMusic(scaleFactor: number, holdSec: number): void {
    if (!this.ctx || !this.musicMasterGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const normalGain = RADIO_BUS_BASE_VOLUME * this.musicVolume;
    const duckGain = Math.max(0.0001, normalGain * clampUnit(scaleFactor, 0.55));
    try {
      this.musicMasterGain.gain.cancelScheduledValues(now);
      this.musicMasterGain.gain.setValueAtTime(this.musicMasterGain.gain.value, now);
      this.musicMasterGain.gain.linearRampToValueAtTime(duckGain, now + 0.04);
      this.musicMasterGain.gain.setValueAtTime(duckGain, now + holdSec);
      this.musicMasterGain.gain.linearRampToValueAtTime(normalGain, now + holdSec + 0.38);
    } catch {
      // Ignore scheduling errors
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearCrossfadeTimer();

    this.titleTheme.dispose();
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
      this.titleBusGain?.disconnect();
      this.radioBusGain?.disconnect();
      this.musicMasterGain?.disconnect();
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

    this.titleBusGain = null;
    this.radioBusGain = null;
    this.musicMasterGain = null;
    this.sfxBusGain = null;
    this.masterCompressor = null;
    this.masterGain = null;
    this.wasRunning = false;
    this.didPlaySilentBuffer = false;
    this.iosAudioUnlocked = false;
    this.iosAudioUnlockPending = false;
  }
}
