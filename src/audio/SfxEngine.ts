import type { PoliceHudState, PowerUpType, VehicleState } from '../types';

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function safeFinite(v: number, fallback: number): number {
  return Number.isFinite(v) ? v : fallback;
}

function makeSoftClipCurve(drive: number): Float32Array<ArrayBuffer> {
  const n = 256;
  const curve = new Float32Array(n);
  const norm = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number, pink: boolean): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  if (!pink) {
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return buffer;
}

export class SfxEngine {
  private ctx: AudioContext | null = null;
  private outputNode: GainNode | null = null;
  private muted = false;

  private whiteNoise: AudioBuffer | null = null;
  private pinkNoise: AudioBuffer | null = null;

  // Continuous engine synth nodes
  private engineSaw: OscillatorNode | null = null;
  private engineSub: OscillatorNode | null = null;
  private engineHarm: OscillatorNode | null = null;
  private engineHarmGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Optional Roots supercharger whine (e.g. Mini Sovrano S/C)
  private scWhineOsc: OscillatorNode | null = null;
  private scWhineHarm: OscillatorNode | null = null;
  private scWhineFilter: BiquadFilterNode | null = null;
  private scWhineGain: GainNode | null = null;

  // Continuous tire screech nodes
  private screechNoiseSrc: AudioBufferSourceNode | null = null;
  private screechBandpass: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;
  private screechWhistle: OscillatorNode | null = null;
  private screechWhistleFilter: BiquadFilterNode | null = null;
  private screechWhistleGain: GainNode | null = null;

  // Continuous nitro boost jet whoosh
  private nitroSrc: AudioBufferSourceNode | null = null;
  private nitroFilter: BiquadFilterNode | null = null;
  private nitroGain: GainNode | null = null;

  // Continuous police siren nodes
  private sirenOsc: OscillatorNode | null = null;
  private sirenFilter: BiquadFilterNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenPhase = 0;

  // Smoothed engine simulation state
  private prevSpeedKmh = 0;
  private smoothedRpm = 0.12;
  private currentGear = 1;
  private gearShiftDip = 0;
  private engineSilenced = false;

  // Rate-limiting timestamps for rapid collisions/smashes/horns/jumps
  private lastSmashTime = -1;
  private lastCrashTime = -1;
  private lastHornTime = -1;
  private lastJumpLaunchTime = -1;
  private lastJumpLandTime = -1;
  private lastSkillComboTime = -1;
  private continuousStarted = false;

  public init(ctx: AudioContext, destination: AudioNode): void {
    if (this.ctx) return;
    this.ctx = ctx;

    this.outputNode = ctx.createGain();
    this.outputNode.gain.value = 1.0;
    this.outputNode.connect(destination);

    this.whiteNoise = createNoiseBuffer(ctx, 2.0, false);
    this.pinkNoise = createNoiseBuffer(ctx, 2.0, true);

    if (ctx.state === 'running') {
      this.ensureContinuousStarted();
    }
  }

  /**
   * Starts continuous engine/screech/nitro/siren sources once AudioContext is running.
   * Deferring start until running avoids iOS Safari silently stalling pre-resume oscillators.
   */
  public ensureContinuousStarted(): void {
    if (!this.ctx || !this.outputNode || this.ctx.state !== 'running') return;
    if (this.continuousStarted) {
      if (this.engineGain) {
        const now = this.ctx.currentTime;
        const target = this.muted || this.engineSilenced ? 0.0 : 0.048;
        this.engineGain.gain.setTargetAtTime(target, now, 0.05);
      }
      return;
    }

    this.continuousStarted = true;
    this.setupContinuousEngine(this.ctx, this.outputNode);
    this.setupContinuousSupercharger(this.ctx, this.outputNode);
    this.setupContinuousTireScreech(this.ctx, this.outputNode);
    this.setupContinuousNitro(this.ctx, this.outputNode);
    this.setupContinuousSiren(this.ctx, this.outputNode);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public setEngineSilenced(silenced: boolean): void {
    this.engineSilenced = silenced;
    if (this.ctx && this.ctx.state === 'running') {
      const now = this.ctx.currentTime;
      if (this.engineGain) {
        this.engineGain.gain.setTargetAtTime(
          this.muted || silenced ? 0.0 : 0.048,
          now,
          0.08,
        );
      }
      if (silenced && this.scWhineGain) {
        this.scWhineGain.gain.setTargetAtTime(0.0, now, 0.06);
      }
    }
  }

  private setupContinuousEngine(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;

    const saw = ctx.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.setValueAtTime(58, now);

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(29, now);

    const harm = ctx.createOscillator();
    harm.type = 'sawtooth';
    harm.frequency.setValueAtTime(87, now);

    const subGain = ctx.createGain();
    subGain.gain.value = 0.62;

    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.14;

    const shaper = ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve(1.65);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, now);
    filter.Q.value = 1.65;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    if (!this.muted && !this.engineSilenced) {
      gain.gain.setTargetAtTime(0.048, now, 0.04);
    }

    saw.connect(shaper);
    sub.connect(subGain);
    subGain.connect(shaper);
    harm.connect(harmGain);
    harmGain.connect(shaper);

    shaper.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    saw.start(now);
    sub.start(now);
    harm.start(now);

    this.engineSaw = saw;
    this.engineSub = sub;
    this.engineHarm = harm;
    this.engineHarmGain = harmGain;
    this.engineFilter = filter;
    this.engineGain = gain;
  }

  private setupContinuousSupercharger(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;

    // Iconic Roots blower whine: pure sine core + subtle triangle 1.5x/2x harmonic
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1100, now);

    const harm = ctx.createOscillator();
    harm.type = 'triangle';
    harm.frequency.setValueAtTime(2200, now);

    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.22;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.Q.value = 2.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0, now);

    osc.connect(bp);
    harm.connect(harmGain);
    harmGain.connect(bp);
    bp.connect(gain);
    gain.connect(dest);

    osc.start(now);
    harm.start(now);

    this.scWhineOsc = osc;
    this.scWhineHarm = harm;
    this.scWhineFilter = bp;
    this.scWhineGain = gain;
  }

  private setupContinuousTireScreech(ctx: AudioContext, dest: AudioNode): void {
    if (!this.pinkNoise) return;
    const now = ctx.currentTime;

    // Bandpass noise layer (juicy rubber scrub / hiss)
    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoise;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.Q.setValueAtTime(3.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0, now);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    src.start(now);

    // Subtle resonant rubber whistle layer for deep drifts
    const whistle = ctx.createOscillator();
    whistle.type = 'triangle';
    whistle.frequency.setValueAtTime(1020, now);

    const wFilter = ctx.createBiquadFilter();
    wFilter.type = 'bandpass';
    wFilter.frequency.setValueAtTime(1120, now);
    wFilter.Q.value = 5.0;

    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.0, now);

    whistle.connect(wFilter);
    wFilter.connect(wGain);
    wGain.connect(dest);
    whistle.start(now);

    this.screechNoiseSrc = src;
    this.screechBandpass = bp;
    this.screechGain = gain;
    this.screechWhistle = whistle;
    this.screechWhistleFilter = wFilter;
    this.screechWhistleGain = wGain;
  }

  private setupContinuousNitro(ctx: AudioContext, dest: AudioNode): void {
    if (!this.whiteNoise) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoise;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0, now);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    src.start(now);

    this.nitroSrc = src;
    this.nitroFilter = bp;
    this.nitroGain = gain;
  }

  private setupContinuousSiren(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1850, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0, now);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(dest);
    osc.start(now);

    this.sirenOsc = osc;
    this.sirenFilter = lp;
    this.sirenGain = gain;
  }

  /**
   * Frame update for continuous engine, optional supercharger whine, tire screech,
   * nitro whoosh, and police siren.
   */
  public update(
    dt: number,
    vehicle: VehicleState,
    police: PoliceHudState,
    carEnginePitch: number,
    supercharged = false,
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (!this.continuousStarted) {
      this.ensureContinuousStarted();
    }

    const safeDt = clamp(dt, 0.001, 0.1);
    const now = this.ctx.currentTime;
    const pitchScale = clamp(safeFinite(carEnginePitch, 1.0), 0.6, 1.85);

    this.updateEngine(safeDt, now, vehicle, pitchScale, Boolean(supercharged));
    this.updateTireScreech(now, vehicle);
    this.updateNitroWhoosh(now, vehicle);
    this.updatePoliceSiren(safeDt, now, police);
  }

  private updateEngine(
    dt: number,
    now: number,
    vehicle: VehicleState,
    pitchScale: number,
    supercharged: boolean,
  ): void {
    if (
      !this.engineSaw ||
      !this.engineSub ||
      !this.engineHarm ||
      !this.engineHarmGain ||
      !this.engineFilter ||
      !this.engineGain
    ) {
      return;
    }

    const speedKmh = Math.abs(safeFinite(vehicle.speedKmh, 0));
    const accelKmhPerSec = (speedKmh - this.prevSpeedKmh) / dt;
    this.prevSpeedKmh = speedKmh;

    // 5-speed simulated automatic gearbox bands (km/h)
    const gearThresholds = [0, 38, 76, 116, 158, 220];
    let targetGear = 1;
    for (let g = 1; g <= 5; g++) {
      if (speedKmh >= gearThresholds[g - 1]) {
        targetGear = g;
      }
    }
    if (targetGear > this.currentGear && speedKmh > 20) {
      // Brief satisfying shift dip on upshift
      this.gearShiftDip = 0.28;
    }
    this.currentGear = targetGear;
    this.gearShiftDip = Math.max(0, this.gearShiftDip - dt * 1.9);

    const low = gearThresholds[targetGear - 1];
    const high = gearThresholds[targetGear];
    const gearFrac = clamp((speedKmh - low) / Math.max(1, high - low), 0, 1.15);

    // Base RPM curve per gear (higher gears start a bit higher in rev range)
    const gearFloor = targetGear === 1 ? 0.1 : 0.34;
    let targetRpm = gearFloor + gearFrac * (1.0 - gearFloor);
    if (speedKmh < 3) {
      targetRpm = 0.08;
    }

    // Throttle load, drift slip surge, and nitro boost surge
    const throttleLoad = clamp(accelKmhPerSec / 55, 0, 1);
    const driftSurge = vehicle.isDrifting ? 0.14 : 0;
    const boostSurge = vehicle.isBoosting ? 0.24 : 0;
    targetRpm = clamp(targetRpm + throttleLoad * 0.1 + driftSurge + boostSurge - this.gearShiftDip, 0.08, 1.38);

    // Smooth RPM response
    this.smoothedRpm += (targetRpm - this.smoothedRpm) * clamp(dt * 12, 0.05, 1);

    const baseHz = (46 + this.smoothedRpm * 138) * pitchScale;
    this.engineSaw.frequency.setTargetAtTime(baseHz, now, 0.035);
    this.engineSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.035);
    this.engineHarm.frequency.setTargetAtTime(baseHz * 1.503, now, 0.035);

    // Filter opens warmly with RPM, throttle, and nitro
    const cutoffHz = clamp(
      230 + this.smoothedRpm * 1150 + throttleLoad * 320 + (vehicle.isBoosting ? 850 : 0),
      200,
      3200,
    );
    this.engineFilter.frequency.setTargetAtTime(cutoffHz, now, 0.045);

    // Harmonic fifth grows slightly on boost/high RPM for sporty exhaust character
    const harmLevel = clamp(0.08 + this.smoothedRpm * 0.14 + (vehicle.isBoosting ? 0.12 : 0), 0.05, 0.36);
    this.engineHarmGain.gain.setTargetAtTime(harmLevel, now, 0.05);

    // Non-fatiguing balanced engine volume (silenced cleanly while on Title Screen)
    const speedFactor = clamp(speedKmh / 140, 0, 1);
    const engGain =
      this.muted || this.engineSilenced
        ? 0.0
        : clamp(0.048 + speedFactor * 0.068 + throttleLoad * 0.022 + (vehicle.isBoosting ? 0.03 : 0), 0.04, 0.165);
    this.engineGain.gain.setTargetAtTime(engGain, now, 0.055);

    // Roots supercharger whine (~1.08kHz..3.75kHz) for supercharged cars (e.g. Mini Sovrano S/C)
    if (this.scWhineOsc && this.scWhineHarm && this.scWhineFilter && this.scWhineGain) {
      if (!supercharged || this.muted || this.engineSilenced) {
        this.scWhineGain.gain.setTargetAtTime(0.0, now, 0.05);
      } else {
        const whineHz = clamp(
          1060 + this.smoothedRpm * 1720 + speedFactor * 480 + (vehicle.isBoosting ? 420 : 0),
          1050,
          3800,
        );
        this.scWhineOsc.frequency.setTargetAtTime(whineHz, now, 0.035);
        this.scWhineHarm.frequency.setTargetAtTime(Math.min(7600, whineHz * 1.5), now, 0.035);
        this.scWhineFilter.frequency.setTargetAtTime(whineHz * 1.08, now, 0.04);

        const whineGain = clamp(
          0.004 + speedFactor * 0.014 + throttleLoad * 0.011 + (vehicle.isBoosting ? 0.008 : 0),
          0.003,
          0.034,
        );
        this.scWhineGain.gain.setTargetAtTime(whineGain, now, 0.05);
      }
    }
  }

  private updateTireScreech(now: number, vehicle: VehicleState): void {
    if (
      !this.screechBandpass ||
      !this.screechGain ||
      !this.screechWhistle ||
      !this.screechWhistleFilter ||
      !this.screechWhistleGain
    ) {
      return;
    }

    const speedKmh = Math.abs(safeFinite(vehicle.speedKmh, 0));
    const driftDeg = Math.abs(safeFinite(vehicle.driftAngleDeg, 0));
    const isDrifting = !vehicle.isAirborne && Boolean(vehicle.isDrifting) && speedKmh > 10 && driftDeg > 6;

    if (!isDrifting || this.muted) {
      this.screechGain.gain.setTargetAtTime(0.0, now, 0.05);
      this.screechWhistleGain.gain.setTargetAtTime(0.0, now, 0.045);
      return;
    }

    const angleIntensity = clamp((driftDeg - 6) / 42, 0, 1);
    const speedIntensity = clamp(speedKmh / 55, 0.25, 1.0);
    const intensity = angleIntensity * speedIntensity;

    // Bandpass noise center & Q respond smoothly to drift depth
    const centerHz = 1280 + angleIntensity * 720 + speedIntensity * 220;
    const qVal = 2.8 + angleIntensity * 5.8;
    this.screechBandpass.frequency.setTargetAtTime(centerHz, now, 0.04);
    this.screechBandpass.Q.setTargetAtTime(qVal, now, 0.05);
    this.screechGain.gain.setTargetAtTime(intensity * 0.145, now, 0.045);

    // Subtle resonant tire whistle kicks in gently during deeper drifts (>16 deg)
    const whistleAmt = clamp((driftDeg - 16) / 34, 0, 1) * speedIntensity;
    const whistleHz = 940 + angleIntensity * 340;
    this.screechWhistle.frequency.setTargetAtTime(whistleHz, now, 0.04);
    this.screechWhistleFilter.frequency.setTargetAtTime(whistleHz * 1.05, now, 0.04);
    this.screechWhistleGain.gain.setTargetAtTime(whistleAmt * 0.022, now, 0.05);
  }

  private updateNitroWhoosh(now: number, vehicle: VehicleState): void {
    if (!this.nitroFilter || !this.nitroGain) return;
    if (vehicle.isBoosting && !this.muted) {
      const speedKmh = Math.abs(safeFinite(vehicle.speedKmh, 0));
      const freq = clamp(720 + speedKmh * 5.5, 700, 1950);
      this.nitroFilter.frequency.setTargetAtTime(freq, now, 0.05);
      this.nitroGain.gain.setTargetAtTime(0.075, now, 0.04);
    } else {
      this.nitroGain.gain.setTargetAtTime(0.0, now, 0.065);
    }
  }

  private updatePoliceSiren(dt: number, now: number, police: PoliceHudState): void {
    if (!this.sirenOsc || !this.sirenGain || !this.sirenFilter) return;

    const wantedStars = safeFinite(police.wantedStars, 0);
    const activeCops = safeFinite(police.activeCops, 0);

    // Strictly silent when wantedStars === 0 or muted
    if (wantedStars <= 0 || this.muted) {
      this.sirenGain.gain.setTargetAtTime(0.0, now, 0.04);
      return;
    }

    // Distance attenuation based on closestCopDist
    const dist = safeFinite(police.closestCopDist, 220);
    const proximity = activeCops > 0
      ? clamp(1 - (dist - 16) / 145, 0.06, 1.0)
      : 0.04;

    // Classic two-tone wail speed escalates subtly with wanted level
    const wailRate = wantedStars >= 3 ? 2.35 : 1.65;
    this.sirenPhase = (this.sirenPhase + dt * wailRate) % 1;

    // Smooth arcade hi-lo wail between 610Hz and 930Hz
    const sweep = 0.5 - 0.5 * Math.cos(this.sirenPhase * Math.PI * 2);
    const targetHz = 610 + sweep * 320;
    this.sirenOsc.frequency.setTargetAtTime(targetHz, now, 0.025);

    // Distant cops sound slightly more lowpass-muffled for spatial realism
    const cutoff = 850 + proximity * 1250;
    this.sirenFilter.frequency.setTargetAtTime(cutoff, now, 0.06);

    const targetGain = proximity * (police.evading ? 0.032 : 0.062);
    this.sirenGain.gain.setTargetAtTime(targetGain, now, 0.06);
  }

  // ---------- ONE-SHOT ARCADE STINGERS ----------

  private canPlayOneShot(): boolean {
    return Boolean(this.ctx && this.outputNode && this.ctx.state === 'running' && !this.muted);
  }

  /**
   * Crisp double-chime coin/register ping (extra sparkly triad when big === true)
   */
  public playCash(big = false): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    const notes = big ? [987.77, 1318.51, 1661.22, 1975.53] : [987.77, 1318.51]; // B5, E6 (, G#6, B6)
    const spacing = big ? 0.052 : 0.058;

    notes.forEach((hz, i) => {
      const t = now + i * spacing;
      const osc = ctx.createOscillator();
      const over = ctx.createOscillator();
      const g = ctx.createGain();
      const overG = ctx.createGain();

      osc.type = 'triangle';
      over.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);
      over.frequency.setValueAtTime(hz * 2, t);

      const dur = i === notes.length - 1 ? (big ? 0.28 : 0.2) : 0.11;
      const peak = big ? 0.16 : 0.14;

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      overG.gain.setValueAtTime(0.0001, t);
      overG.gain.linearRampToValueAtTime(peak * 0.35, t + 0.005);
      overG.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.7);

      osc.connect(g);
      over.connect(overG);
      g.connect(dest);
      overG.connect(dest);

      osc.start(t);
      over.start(t);
      osc.stop(t + dur + 0.02);
      over.stop(t + dur + 0.02);
    });
  }

  /**
   * Ascending chord arpeggio that gets richer & higher at higher drift multipliers (1x..5x)
   */
  public playDriftBank(multiplier: number): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    const mult = Math.round(clamp(safeFinite(multiplier, 1), 1, 5));
    const ladders: Record<number, number[]> = {
      1: [523.25, 783.99],                                         // C5, G5
      2: [523.25, 659.25, 783.99],                                 // C5, E5, G5
      3: [523.25, 659.25, 783.99, 987.77],                         // Cmaj7
      4: [587.33, 739.99, 880.0, 1108.73, 1318.51],                // Dmaj9
      5: [659.25, 830.61, 987.77, 1244.51, 1479.98, 1975.53],      // Emaj9+oct jackpot!
    };
    const freqs = ladders[mult] ?? ladders[1];
    const step = 0.048;

    // Punchy low confirmation thump for 3x+ banks
    if (mult >= 3) {
      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(160, now);
      sub.frequency.exponentialRampToValueAtTime(62, now + 0.14);
      subG.gain.setValueAtTime(0.18, now);
      subG.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      sub.connect(subG);
      subG.connect(dest);
      sub.start(now);
      sub.stop(now + 0.17);
    }

    freqs.forEach((hz, idx) => {
      const t = now + idx * step;
      const isLast = idx === freqs.length - 1;
      const dur = isLast ? 0.34 : 0.15;

      const osc = ctx.createOscillator();
      osc.type = mult >= 4 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(hz, t);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3400, t);
      lp.frequency.exponentialRampToValueAtTime(1400, t + dur);

      const g = ctx.createGain();
      const peak = 0.12 + mult * 0.012;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(lp);
      lp.connect(g);
      g.connect(dest);

      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  /**
   * Sparkly synth sweep tailored to each PowerUpType
   */
  public playPowerUp(kind: PowerUpType): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    switch (kind) {
      case 'nitro': {
        // Fast turbo ignition sweep + high shimmer
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(1380, now + 0.24);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2600, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.16, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
        osc.connect(lp);
        lp.connect(g);
        g.connect(dest);
        osc.start(now);
        osc.stop(now + 0.3);
        this.playSparkleNotes(now + 0.06, [880, 1174.66, 1760], 0.04, 0.11);
        break;
      }
      case 'magnet': {
        // Futuristic resonant magnetic pulse sweep
        this.playSparkleNotes(now, [440, 659.25, 880, 1318.51, 1760], 0.038, 0.12);
        break;
      }
      case 'shield': {
        // Crystalline harmonic bubble swell
        const chord = [523.25, 783.99, 1046.5, 1567.98];
        chord.forEach((hz, i) => {
          const t = now + i * 0.03;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(hz * 0.96, t);
          osc.frequency.exponentialRampToValueAtTime(hz, t + 0.09);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.11, t + 0.025);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
          osc.connect(g);
          g.connect(dest);
          osc.start(t);
          osc.stop(t + 0.38);
        });
        break;
      }
      case 'heatClear': {
        // Cool stealth relief chime (down then bright resolve up)
        this.playSparkleNotes(now, [987.77, 739.99, 587.33, 880, 1174.66], 0.045, 0.13);
        break;
      }
      case 'doubleCash': {
        // Golden jackpot sparkle cascade
        this.playSparkleNotes(now, [739.99, 932.33, 1108.73, 1479.98, 1864.66], 0.042, 0.14);
        break;
      }
    }
  }

  private playSparkleNotes(startTime: number, freqs: number[], spacing: number, vol: number): void {
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    freqs.forEach((hz, i) => {
      const t = startTime + i * spacing;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      const dur = i === freqs.length - 1 ? 0.26 : 0.13;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  /**
   * Punchy low thump + plastic cone clack / wood pop with organic pitch randomization
   */
  public playSmash(): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    // Slight rate-limit so smashing a cluster of cones stays clean
    if (now - this.lastSmashTime < 0.038) return;
    this.lastSmashTime = now;

    const pitchVar = 0.88 + Math.random() * 0.24;

    // 1. Punchy low thump
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(165 * pitchVar, now);
    thump.frequency.exponentialRampToValueAtTime(44, now + 0.085);
    tGain.gain.setValueAtTime(0.24, now);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    thump.connect(tGain);
    tGain.connect(dest);
    thump.start(now);
    thump.stop(now + 0.11);

    // 2. Hollow plastic cone clack / wooden pop
    const pop = ctx.createOscillator();
    const pGain = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(720 * pitchVar, now);
    pop.frequency.exponentialRampToValueAtTime(340 * pitchVar, now + 0.042);
    pGain.gain.setValueAtTime(0.18, now);
    pGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    pop.connect(pGain);
    pGain.connect(dest);
    pop.start(now);
    pop.stop(now + 0.06);

    // 3. Short crisp noise crack
    if (this.whiteNoise) {
      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1450 * pitchVar;
      bp.Q.value = 1.8;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.16, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(dest);
      src.start(now, Math.random() * 0.8);
      src.stop(now + 0.075);
    }
  }

  /**
   * Filtered heavy impact thud + crunch scaled by collision intensity (0..1)
   */
  public playCrash(intensity: number): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    if (now - this.lastCrashTime < 0.085) return;
    this.lastCrashTime = now;

    const power = clamp(safeFinite(intensity, 0.5), 0.15, 1.0);

    // Heavy low impact body
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110 + power * 45, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.16 + power * 0.08);
    oGain.gain.setValueAtTime(0.28 * power, now);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22 + power * 0.08);
    osc.connect(oGain);
    oGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.32);

    // Filtered metal/body crunch
    if (this.pinkNoise) {
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoise;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(700 + power * 1300, now);
      lp.frequency.exponentialRampToValueAtTime(160, now + 0.18 + power * 0.1);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.32 * power, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2 + power * 0.12);

      src.connect(lp);
      lp.connect(nGain);
      nGain.connect(dest);
      src.start(now, Math.random() * 0.8);
      src.stop(now + 0.35);
    }
  }

  /**
   * GTA-style dramatic synth pulse on mission start
   */
  public playMissionStart(): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    // Deep dramatic bass pulse (E2)
    const bass = ctx.createOscillator();
    const bLp = ctx.createBiquadFilter();
    const bGain = ctx.createGain();
    bass.type = 'sawtooth';
    bass.frequency.setValueAtTime(82.41, now);
    bLp.type = 'lowpass';
    bLp.frequency.setValueAtTime(750, now);
    bLp.frequency.exponentialRampToValueAtTime(140, now + 0.55);
    bGain.gain.setValueAtTime(0.0001, now);
    bGain.gain.linearRampToValueAtTime(0.22, now + 0.015);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
    bass.connect(bLp);
    bLp.connect(bGain);
    bGain.connect(dest);
    bass.start(now);
    bass.stop(now + 0.6);

    // Atmospheric open-5th synth pulse (E4 + B4 + E5)
    const tones = [329.63, 493.88, 659.25];
    tones.forEach((hz, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, t);
      lp.frequency.exponentialRampToValueAtTime(600, t + 0.45);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
      osc.connect(lp);
      lp.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  /**
   * Triumphant upbeat arcade chord fanfare on mission complete!
   */
  public playMissionComplete(): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    // Punchy ascending melody: C5 -> E5 -> G5 -> C6
    const lead = [
      { t: 0.0, hz: 523.25, dur: 0.12 },
      { t: 0.1, hz: 659.25, dur: 0.12 },
      { t: 0.2, hz: 783.99, dur: 0.14 },
      { t: 0.32, hz: 1046.5, dur: 0.58 },
    ];
    for (const n of lead) {
      const t = now + n.t;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.hz, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3200, t);
      lp.frequency.exponentialRampToValueAtTime(1400, t + n.dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);
      osc.connect(lp);
      lp.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + n.dur + 0.02);
    }

    // Lush triumphant Cmaj9 chord hold landing at t + 0.32s
    const chordStart = now + 0.32;
    const chord = [261.63, 329.63, 392.0, 493.88, 587.33]; // C4, E4, G4, B4, D5
    chord.forEach((hz) => {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, chordStart);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2400, chordStart);
      g.gain.setValueAtTime(0.0001, chordStart);
      g.gain.linearRampToValueAtTime(0.085, chordStart + 0.03);
      g.gain.setValueAtTime(0.075, chordStart + 0.38);
      g.gain.exponentialRampToValueAtTime(0.0001, chordStart + 0.78);
      osc.connect(lp);
      lp.connect(g);
      g.connect(dest);
      osc.start(chordStart);
      osc.stop(chordStart + 0.8);
    });
  }

  /**
   * Descending dramatic synth drop when BUSTED!
   */
  public playBusted(): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    // Dramatic dark descending brassy saw unison (C4 -> Gb3 -> C3)
    const notes = [
      { t: 0.0, startHz: 261.63, endHz: 233.08, dur: 0.24 },
      { t: 0.22, startHz: 185.0, endHz: 110.0, dur: 0.62 },
    ];
    for (const n of notes) {
      const t = now + n.t;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1600, t);
      lp.frequency.exponentialRampToValueAtTime(220, t + n.dur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);

      lp.connect(g);
      g.connect(dest);

      for (const detune of [-9, 9]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(n.startHz, t);
        osc.frequency.exponentialRampToValueAtTime(n.endHz, t + n.dur);
        osc.detune.setValueAtTime(detune, t);
        osc.connect(lp);
        osc.start(t);
        osc.stop(t + n.dur + 0.02);
      }
    }

    // Sub boom underneath
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(98, now + 0.22);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.82);
    subG.gain.setValueAtTime(0.24, now + 0.22);
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
    sub.connect(subG);
    subG.connect(dest);
    sub.start(now + 0.22);
    sub.stop(now + 0.88);
  }

  /**
   * Clean tactile UI blip
   */
  public playUiClick(): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(1380, now + 0.026);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.038);
  }

  /**
   * Classic short two-tone car horn beep (390Hz + 490Hz filtered sawtooth, ~180ms)
   */
  public playHorn(): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    if (now - this.lastHornTime < 0.22) return;
    this.lastHornTime = now;

    const jitter = 0.96 + Math.random() * 0.08;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(390 * jitter, now);
    osc2.frequency.setValueAtTime(490 * jitter, now);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1350, now);
    bp.Q.value = 1.25;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.135, now + 0.012);
    g.gain.setValueAtTime(0.125, now + 0.145);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.185);

    osc1.connect(bp);
    osc2.connect(bp);
    bp.connect(g);
    g.connect(dest);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.195);
    osc2.stop(now + 0.195);
  }

  /**
   * Uplifting rising pitch-sweep air whoosh (~240ms) on stunt ramp launch
   */
  public playJumpLaunch(): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    if (now - this.lastJumpLaunchTime < 0.18) return;
    this.lastJumpLaunchTime = now;

    // 1. Rising bandpass air whoosh
    if (this.pinkNoise) {
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoise;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.65;
      bp.frequency.setValueAtTime(380, now);
      bp.frequency.exponentialRampToValueAtTime(2400, now + 0.23);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.16, now + 0.035);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.245);

      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(dest);
      src.start(now, Math.random() * 0.8);
      src.stop(now + 0.26);
    }

    // 2. Uplifting arcade synth lift sweep
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(270, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);

    oGain.gain.setValueAtTime(0.0001, now);
    oGain.gain.linearRampToValueAtTime(0.115, now + 0.024);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    osc.connect(oGain);
    oGain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  /**
   * Punchy suspension thump + celebratory shimmer ping when landing a big jump
   */
  public playJumpLand(big = false): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    if (now - this.lastJumpLandTime < 0.14) return;
    this.lastJumpLandTime = now;

    // 1. Weighty suspension thump
    const sub = ctx.createOscillator();
    const sGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(big ? 132 : 118, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.14);
    sGain.gain.setValueAtTime(0.0001, now);
    sGain.gain.linearRampToValueAtTime(big ? 0.28 : 0.21, now + 0.006);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    sub.connect(sGain);
    sGain.connect(dest);
    sub.start(now);
    sub.stop(now + 0.185);

    // 2. Damped tire/chassis landing bump
    if (this.pinkNoise) {
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoise;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520, now);
      lp.frequency.exponentialRampToValueAtTime(120, now + 0.11);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(big ? 0.16 : 0.12, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

      src.connect(lp);
      lp.connect(nGain);
      nGain.connect(dest);
      src.start(now, Math.random() * 0.8);
      src.stop(now + 0.14);
    }

    // 3. Celebratory shimmer ping for big air (>= 18m)
    if (big) {
      const shimmer = [880, 1108.73, 1318.51, 1760]; // A5, C#6, E6, A6
      shimmer.forEach((hz, i) => {
        const t = now + 0.035 + i * 0.04;
        const isLast = i === shimmer.length - 1;
        const dur = isLast ? 0.32 : 0.13;

        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const g = ctx.createGain();
        const og = ctx.createGain();

        osc.type = 'triangle';
        over.type = 'sine';
        osc.frequency.setValueAtTime(hz, t);
        over.frequency.setValueAtTime(hz * 2, t);

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.125, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        og.gain.setValueAtTime(0.0001, t);
        og.gain.linearRampToValueAtTime(0.04, t + 0.006);
        og.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.7);

        osc.connect(g);
        over.connect(og);
        g.connect(dest);
        og.connect(dest);

        osc.start(t);
        over.start(t);
        osc.stop(t + dur + 0.02);
        over.stop(t + dur + 0.02);
      });
    }
  }

  /**
   * Tactile hydraulic wrench ratchet + rising power-up synth chord on Garage upgrade/mod
   */
  public playUpgrade(): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    // 1. Pneumatic wrench ratchet (3 quick metallic snaps)
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.032;

      const click = ctx.createOscillator();
      const cGain = ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(1120 + i * 110, t);
      click.frequency.exponentialRampToValueAtTime(540, t + 0.022);
      cGain.gain.setValueAtTime(0.0001, t);
      cGain.gain.linearRampToValueAtTime(0.12, t + 0.003);
      cGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.026);
      click.connect(cGain);
      cGain.connect(dest);
      click.start(t);
      click.stop(t + 0.03);

      if (this.whiteNoise) {
        const src = ctx.createBufferSource();
        src.buffer = this.whiteNoise;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2600 + i * 250, t);
        bp.Q.value = 3.2;
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.09, t);
        nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
        src.connect(bp);
        bp.connect(nGain);
        nGain.connect(dest);
        src.start(t, Math.random() * 0.8);
        src.stop(t + 0.028);
      }
    }

    // 2. Rising power-up synth arpeggio + warm chord bloom
    const arp = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    arp.forEach((hz, idx) => {
      const t = now + 0.095 + idx * 0.038;
      const isLast = idx === arp.length - 1;
      const dur = isLast ? 0.34 : 0.14;

      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1200 + idx * 550, t);
      lp.frequency.exponentialRampToValueAtTime(1400, t + dur);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.105, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(lp);
      lp.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });

    const chordStart = now + 0.21;
    const chord = [523.25, 659.25, 783.99];
    chord.forEach((hz) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, chordStart);
      g.gain.setValueAtTime(0.0001, chordStart);
      g.gain.linearRampToValueAtTime(0.075, chordStart + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, chordStart + 0.32);
      osc.connect(g);
      g.connect(dest);
      osc.start(chordStart);
      osc.stop(chordStart + 0.34);
    });
  }

  /**
   * Crisp arcade race-start tones: 440Hz short pip for 3-2-1, bright 880Hz chord burst for GO!
   */
  public playCountdown(go = false): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    if (!go) {
      // Crisp 440Hz arcade 3-2-1 countdown pip
      const tri = ctx.createOscillator();
      const sq = ctx.createOscillator();
      tri.type = 'triangle';
      sq.type = 'square';
      tri.frequency.setValueAtTime(440, now);
      sq.frequency.setValueAtTime(440, now);

      const sqGain = ctx.createGain();
      sqGain.gain.value = 0.3;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1900, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.16, now + 0.006);
      env.gain.setValueAtTime(0.145, now + 0.12);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.175);

      tri.connect(lp);
      sq.connect(sqGain);
      sqGain.connect(lp);
      lp.connect(env);
      env.connect(dest);

      tri.start(now);
      sq.start(now);
      tri.stop(now + 0.185);
      sq.stop(now + 0.185);
      return;
    }

    // Bright 880Hz A-major chord burst + punchy octave bass for GO!
    const bass = ctx.createOscillator();
    const bGain = ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(220, now);
    bass.frequency.exponentialRampToValueAtTime(110, now + 0.18);
    bGain.gain.setValueAtTime(0.0001, now);
    bGain.gain.linearRampToValueAtTime(0.2, now + 0.006);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    bass.connect(bGain);
    bGain.connect(dest);
    bass.start(now);
    bass.stop(now + 0.26);

    const chord = [880, 1108.73, 1318.51]; // A5, C#6, E6
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3800, now);
    lp.frequency.exponentialRampToValueAtTime(1800, now + 0.42);
    lp.connect(dest);

    chord.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(hz, now);
      const peak = idx === 0 ? 0.12 : 0.1;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.008);
      g.gain.setValueAtTime(peak * 0.85, now + 0.16);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(g);
      g.connect(lp);
      osc.start(now);
      osc.stop(now + 0.44);
    });
  }

  /**
   * Crisp shimmering two-note sunlit marimba/synth accent (660Hz -> 990Hz, ~165ms)
   * for WALL TAP, TRANSITION, SKY RING, and POLIZIA TAKEDOWN!
   */
  public playSkillCombo(): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    if (now - this.lastSkillComboTime < 0.065) return;
    this.lastSkillComboTime = now;

    const notes = [
      { offset: 0.0, hz: 660, dur: 0.095, shimmer: false },
      { offset: 0.055, hz: 990, dur: 0.11, shimmer: true },
    ];

    for (const n of notes) {
      const t = now + n.offset;

      // Sunlit woody marimba fundamental
      const body = ctx.createOscillator();
      const bGain = ctx.createGain();
      body.type = 'sine';
      body.frequency.setValueAtTime(n.hz, t);
      bGain.gain.setValueAtTime(0.0001, t);
      bGain.gain.linearRampToValueAtTime(0.145, t + 0.004);
      bGain.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);
      body.connect(bGain);
      bGain.connect(dest);
      body.start(t);
      body.stop(t + n.dur + 0.015);

      // Characteristic marimba 4th-harmonic wooden mallet transient
      const mallet = ctx.createOscillator();
      const mGain = ctx.createGain();
      mallet.type = 'sine';
      mallet.frequency.setValueAtTime(n.hz * 4, t);
      mGain.gain.setValueAtTime(0.0001, t);
      mGain.gain.linearRampToValueAtTime(0.042, t + 0.002);
      mGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
      mallet.connect(mGain);
      mGain.connect(dest);
      mallet.start(t);
      mallet.stop(t + 0.032);

      // Bright sunlit synth shimmer overtone on the upper 990Hz accent
      if (n.shimmer) {
        const over = ctx.createOscillator();
        const oGain = ctx.createGain();
        over.type = 'triangle';
        over.frequency.setValueAtTime(n.hz * 2, t);
        oGain.gain.setValueAtTime(0.0001, t);
        oGain.gain.linearRampToValueAtTime(0.055, t + 0.006);
        oGain.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);
        over.connect(oGain);
        oGain.connect(dest);
        over.start(t);
        over.stop(t + n.dur + 0.015);
      }
    }
  }

  /**
   * Tactile vintage rubber-stamp thump followed by a bright warm Mediterranean
   * major-9th chime (~320ms) when completing a Daily Riviera Postcard goal or Chapter!
   */
  public playPostcardStamp(): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const dest = this.outputNode!;
    const now = ctx.currentTime;

    // 1. Tactile vintage rubber-stamp thump on parchment (0..70ms)
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(148, now);
    thump.frequency.exponentialRampToValueAtTime(46, now + 0.058);
    tGain.gain.setValueAtTime(0.0001, now);
    tGain.gain.linearRampToValueAtTime(0.24, now + 0.004);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.072);
    thump.connect(tGain);
    tGain.connect(dest);
    thump.start(now);
    thump.stop(now + 0.08);

    if (this.pinkNoise) {
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoise;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(980, now);
      lp.frequency.exponentialRampToValueAtTime(240, now + 0.052);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.15, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.058);

      src.connect(lp);
      lp.connect(nGain);
      nGain.connect(dest);
      src.start(now, Math.random() * 0.8);
      src.stop(now + 0.068);
    }

    // 2. Warm rolled Mediterranean Cmaj9 chime (52ms..320ms)
    const chord = [523.25, 659.25, 783.99, 987.77, 1174.66]; // C5, E5, G5, B5, D6
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3400, now + 0.05);
    lp.frequency.exponentialRampToValueAtTime(1650, now + 0.32);
    lp.connect(dest);

    chord.forEach((hz, idx) => {
      const t = now + 0.052 + idx * 0.016;
      const end = now + 0.325;
      const dur = end - t;

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.082, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(g);
      g.connect(lp);
      osc.start(t);
      osc.stop(end + 0.015);

      // Delicate sunlit glass overtone on upper notes
      if (idx >= 2) {
        const bell = ctx.createOscillator();
        const bG = ctx.createGain();
        bell.type = 'sine';
        bell.frequency.setValueAtTime(hz * 2, t);
        bG.gain.setValueAtTime(0.0001, t);
        bG.gain.linearRampToValueAtTime(0.028, t + 0.006);
        bG.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.8);
        bell.connect(bG);
        bG.connect(lp);
        bell.start(t);
        bell.stop(end + 0.015);
      }
    });
  }

  public dispose(): void {
    const stopNode = (node: AudioScheduledSourceNode | null): void => {
      if (!node) return;
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    };

    stopNode(this.engineSaw);
    stopNode(this.engineSub);
    stopNode(this.engineHarm);
    stopNode(this.scWhineOsc);
    stopNode(this.scWhineHarm);
    stopNode(this.screechNoiseSrc);
    stopNode(this.screechWhistle);
    stopNode(this.nitroSrc);
    stopNode(this.sirenOsc);

    try {
      this.outputNode?.disconnect();
    } catch {
      // Ignore
    }

    this.engineSaw = null;
    this.engineSub = null;
    this.engineHarm = null;
    this.engineHarmGain = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.scWhineOsc = null;
    this.scWhineHarm = null;
    this.scWhineFilter = null;
    this.scWhineGain = null;
    this.screechNoiseSrc = null;
    this.screechBandpass = null;
    this.screechGain = null;
    this.screechWhistle = null;
    this.screechWhistleFilter = null;
    this.screechWhistleGain = null;
    this.nitroSrc = null;
    this.nitroFilter = null;
    this.nitroGain = null;
    this.sirenOsc = null;
    this.sirenFilter = null;
    this.sirenGain = null;
    this.outputNode = null;
    this.ctx = null;
    this.continuousStarted = false;
  }
}
