/**
 * Original 1960s Mediterranean Riviera / Italian-caper procedural Title Screen theme
 * ("La Dolce Fuga" — 124 BPM, D minor / F major, 8-bar / 128-step lookahead sequencer).
 *
 * Instrumentation:
 *  - Bright 60s harpsichord baroque-pop counter-arpeggio
 *  - Swinging upright walking jazz bass
 *  - Brushed swing ride cymbal + bossa-caper rimshot + feathered jazz kick
 *  - Warm Riviera vibraphone / lounge 9th & 13th chords
 *  - Phrase A (bars 0–3): Cheeky Harmon-muted trumpet caper motif
 *  - Phrase B (bars 4–7): Sunlit Italian cinema jazz flute + vibraphone duet & brass turnaround
 */

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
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

const TITLE_BPM = 124;
const TITLE_SWING = 0.16;

// 8-bar lounge chord progression (128 16th-note steps):
// Bars 0–3: Dm9 -> G13 -> Cmaj9 -> A7#9
// Bars 4–7: Bbmaj7 -> A7b9 -> Dm9 -> G13 -> Gm9 -> C9 -> Fmaj7 -> A7
const LOUNGE_CHORDS: ReadonlyArray<{ step: number; notes: readonly number[]; dur: number }> = [
  { step: 0, notes: [50, 53, 57, 60, 64], dur: 12 },   // Dm9
  { step: 16, notes: [47, 53, 55, 62, 64], dur: 12 },  // G13
  { step: 32, notes: [48, 52, 55, 59, 62], dur: 12 },  // Cmaj9
  { step: 48, notes: [45, 55, 61, 64, 67], dur: 10 },  // A7
  { step: 64, notes: [46, 53, 57, 62, 65], dur: 10 },  // Bbmaj7
  { step: 74, notes: [45, 55, 61, 64], dur: 6 },       // A7 pickup
  { step: 80, notes: [50, 53, 57, 60, 64], dur: 8 },   // Dm9
  { step: 88, notes: [47, 53, 57, 62, 64], dur: 8 },   // G13
  { step: 96, notes: [46, 50, 55, 58, 62], dur: 8 },   // Gm9
  { step: 104, notes: [48, 52, 58, 62, 64], dur: 8 },  // C9
  { step: 112, notes: [48, 53, 57, 60, 64], dur: 8 },  // Fmaj7
  { step: 120, notes: [45, 55, 61, 64, 68], dur: 7 },  // A7#5 turnaround
];

// Crisp 60s harpsichord baroque-pop arpeggio (16 steps per bar, null = rest)
const HARPSICHORD_BARS: ReadonlyArray<ReadonlyArray<number | null>> = [
  // Bar 0: Dm9
  [62, null, 65, 69, null, 72, 69, null, 65, null, 69, 74, null, 72, 69, null],
  // Bar 1: G13
  [62, null, 65, 67, null, 71, 74, null, 76, null, 74, 71, null, 67, 65, null],
  // Bar 2: Cmaj9
  [60, null, 64, 67, null, 71, 74, null, 72, null, 67, 71, null, 64, 67, null],
  // Bar 3: A7
  [61, null, 64, 67, null, 69, 73, null, 76, null, 73, 69, 67, null, 64, null],
  // Bar 4: Bbmaj7 -> A7
  [62, null, 65, 70, null, 74, 70, null, 69, null, 64, 67, 73, null, 69, null],
  // Bar 5: Dm9 -> G13
  [62, null, 65, 69, 72, null, 69, null, 67, null, 71, 74, 76, null, 74, null],
  // Bar 6: Gm9 -> C9
  [62, null, 67, 70, 74, null, 70, null, 67, null, 70, 74, 76, null, 72, null],
  // Bar 7: Fmaj7 -> A7 turnaround
  [65, null, 69, 72, 76, null, 72, null, 69, 73, 76, null, 79, null, 76, 73],
];

// Swinging upright walking jazz bassline (quarter notes + cheeky syncopated pickups)
const WALKING_BASS: ReadonlyArray<{ step: number; midi: number; dur: number }> = [
  // Bar 0 (Dm9)
  { step: 0, midi: 38, dur: 4 },
  { step: 4, midi: 41, dur: 4 },
  { step: 8, midi: 45, dur: 4 },
  { step: 12, midi: 44, dur: 4 }, // Ab passing to G
  // Bar 1 (G13)
  { step: 16, midi: 43, dur: 4 },
  { step: 20, midi: 47, dur: 4 },
  { step: 24, midi: 50, dur: 4 },
  { step: 28, midi: 49, dur: 4 }, // Db passing to C
  // Bar 2 (Cmaj9)
  { step: 32, midi: 36, dur: 4 },
  { step: 36, midi: 40, dur: 4 },
  { step: 40, midi: 43, dur: 4 },
  { step: 44, midi: 46, dur: 4 }, // Bb passing to A
  // Bar 3 (A7)
  { step: 48, midi: 45, dur: 4 },
  { step: 52, midi: 43, dur: 3 },
  { step: 56, midi: 41, dur: 3 },
  { step: 60, midi: 40, dur: 2 },
  { step: 62, midi: 45, dur: 2 },
  // Bar 4 (Bbmaj7 -> A7)
  { step: 64, midi: 46, dur: 4 },
  { step: 68, midi: 50, dur: 4 },
  { step: 72, midi: 45, dur: 4 },
  { step: 76, midi: 49, dur: 4 },
  // Bar 5 (Dm9 -> G13)
  { step: 80, midi: 38, dur: 4 },
  { step: 84, midi: 45, dur: 4 },
  { step: 88, midi: 43, dur: 4 },
  { step: 92, midi: 47, dur: 4 },
  // Bar 6 (Gm9 -> C9)
  { step: 96, midi: 43, dur: 4 },
  { step: 100, midi: 46, dur: 4 },
  { step: 104, midi: 48, dur: 4 },
  { step: 108, midi: 43, dur: 4 },
  // Bar 7 (Fmaj7 -> A7)
  { step: 112, midi: 41, dur: 4 },
  { step: 116, midi: 45, dur: 4 },
  { step: 120, midi: 45, dur: 3 },
  { step: 124, midi: 43, dur: 2 },
  { step: 126, midi: 40, dur: 2 },
];

// Phrase A (Bars 0–3): Cheeky Harmon-muted trumpet caper motif
const TRUMPET_MELODY: ReadonlyArray<{ step: number; midi: number; dur: number; scoop?: boolean }> = [
  // Bar 0 (Dm9)
  { step: 0, midi: 74, dur: 3, scoop: true },
  { step: 3, midi: 77, dur: 2 },
  { step: 6, midi: 81, dur: 4 },
  { step: 11, midi: 79, dur: 2 },
  { step: 13, midi: 77, dur: 3 },
  // Bar 1 (G13)
  { step: 16, midi: 76, dur: 4, scoop: true },
  { step: 20, midi: 74, dur: 2 },
  { step: 22, midi: 71, dur: 4 },
  { step: 28, midi: 74, dur: 2 },
  { step: 30, midi: 76, dur: 2 },
  // Bar 2 (Cmaj9)
  { step: 32, midi: 79, dur: 4, scoop: true },
  { step: 36, midi: 76, dur: 2 },
  { step: 38, midi: 74, dur: 3 },
  { step: 42, midi: 72, dur: 4 },
  // Bar 3 (A7 swagger resolve)
  { step: 48, midi: 73, dur: 3, scoop: true },
  { step: 51, midi: 76, dur: 2 },
  { step: 54, midi: 79, dur: 3 },
  { step: 58, midi: 76, dur: 2 },
  { step: 60, midi: 73, dur: 3 },
];

// Phrase B (Bars 4–7): Sunlit Italian cinema jazz flute soaring melody
const FLUTE_MELODY: ReadonlyArray<{ step: number; midi: number; dur: number }> = [
  // Bar 4 (Bbmaj7 -> A7)
  { step: 64, midi: 81, dur: 4 },
  { step: 68, midi: 82, dur: 2 },
  { step: 70, midi: 81, dur: 2 },
  { step: 72, midi: 79, dur: 3 },
  { step: 76, midi: 76, dur: 4 },
  // Bar 5 (Dm9 -> G13)
  { step: 80, midi: 77, dur: 3 },
  { step: 83, midi: 81, dur: 3 },
  { step: 86, midi: 86, dur: 4 },
  { step: 90, midi: 84, dur: 2 },
  { step: 92, midi: 83, dur: 4 },
  // Bar 6 (Gm9 -> C9)
  { step: 96, midi: 82, dur: 4 },
  { step: 100, midi: 79, dur: 2 },
  { step: 102, midi: 81, dur: 2 },
  { step: 104, midi: 82, dur: 3 },
  { step: 108, midi: 79, dur: 4 },
  // Bar 7 (Fmaj7 -> A7 bright cadence)
  { step: 112, midi: 81, dur: 4 },
  { step: 116, midi: 77, dur: 2 },
  { step: 118, midi: 76, dur: 2 },
  { step: 120, midi: 79, dur: 3 },
  { step: 124, midi: 76, dur: 3 },
];

// Punchy 60s brass turnaround hits
const BRASS_STABS: ReadonlyArray<{ step: number; notes: readonly number[]; dur: number }> = [
  { step: 58, notes: [61, 67, 70, 76], dur: 2.5 },
  { step: 61, notes: [61, 67, 70, 76], dur: 2.2 },
  { step: 120, notes: [61, 67, 70, 76], dur: 2.4 },
  { step: 123, notes: [64, 69, 73, 79], dur: 3.0 },
];

export class TitleThemeEngine {
  private ctx: AudioContext | null = null;
  private outputNode: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayFilter: BiquadFilterNode | null = null;
  private delayReturn: GainNode | null = null;

  private whiteNoise: AudioBuffer | null = null;
  private pinkNoise: AudioBuffer | null = null;

  private isPlaying = false;
  private muted = false;
  private schedulerTimer: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;

  private readonly lookaheadSec = 0.12;
  private readonly schedulerIntervalMs = 25;

  public init(ctx: AudioContext, destination: AudioNode): void {
    if (this.ctx) return;
    this.ctx = ctx;

    this.outputNode = ctx.createGain();
    this.outputNode.gain.value = 1.0;
    this.outputNode.connect(destination);

    this.whiteNoise = createNoiseBuffer(ctx, 1.5, false);
    this.pinkNoise = createNoiseBuffer(ctx, 1.5, true);

    // Warm 1960s tape slapback echo for flute & vibraphone
    this.delayNode = ctx.createDelay(0.6);
    const sixteenth = 60 / TITLE_BPM / 4;
    this.delayNode.delayTime.value = Math.min(0.5, sixteenth * 3);

    this.delayFilter = ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.value = 2400;

    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.24;

    this.delayReturn = ctx.createGain();
    this.delayReturn.gain.value = 0.26;

    this.delayNode.connect(this.delayFilter);
    this.delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayFilter.connect(this.delayReturn);
    this.delayReturn.connect(this.outputNode);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isActive(): boolean {
    return this.isPlaying;
  }

  public start(): void {
    if (!this.ctx || !this.outputNode || this.ctx.state !== 'running') return;
    if (this.isPlaying && this.schedulerTimer !== null) {
      this.scheduleLoop();
      return;
    }

    this.stop();
    this.currentStep = 0;
    this.nextStepTime = this.ctx.currentTime + 0.04;
    this.isPlaying = true;

    this.scheduleLoop();
    this.schedulerTimer = window.setInterval(() => {
      this.scheduleLoop();
    }, this.schedulerIntervalMs);
  }

  public ensurePlaying(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (!this.isPlaying || this.schedulerTimer === null) {
      this.start();
      return;
    }
    this.scheduleLoop();
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  public dispose(): void {
    this.stop();
    try {
      this.delayNode?.disconnect();
      this.delayFilter?.disconnect();
      this.delayFeedback?.disconnect();
      this.delayReturn?.disconnect();
      this.outputNode?.disconnect();
    } catch {
      // Ignore already-disconnected nodes
    }
    this.ctx = null;
    this.outputNode = null;
    this.delayNode = null;
    this.delayFilter = null;
    this.delayFeedback = null;
    this.delayReturn = null;
    this.whiteNoise = null;
    this.pinkNoise = null;
  }

  private scheduleLoop(): void {
    if (!this.isPlaying || !this.ctx || !this.outputNode) return;
    if (this.ctx.state !== 'running') return;

    const stepDur = 60 / TITLE_BPM / 4;
    const now = this.ctx.currentTime;

    // Guard against tab suspension catch-up burst or iOS interruption clock jump
    if (
      !Number.isFinite(this.nextStepTime) ||
      this.nextStepTime < now - 0.35 ||
      this.nextStepTime > now + 1.0
    ) {
      this.nextStepTime = now + 0.04;
    }

    while (this.nextStepTime < now + this.lookaheadSec) {
      const swingOffset = this.currentStep % 2 === 1 ? stepDur * TITLE_SWING : 0;
      const t = Math.max(now + 0.005, this.nextStepTime + swingOffset);

      this.scheduleStep(this.currentStep, t, stepDur, this.outputNode);

      this.nextStepTime += stepDur;
      this.currentStep = (this.currentStep + 1) % 128;
    }
  }

  private scheduleStep(step: number, time: number, stepDur: number, dest: AudioNode): void {
    if (this.muted) return;

    const bar = Math.floor(step / 16);
    const barStep = step % 16;

    // 1. Feathered jazz/bossa kick
    if (barStep === 0 || barStep === 6 || barStep === 10) {
      this.playJazzKick(time, dest, barStep === 0 ? 0.34 : 0.24);
    }

    // 2. Classic bossa-caper wooden cross-stick rimshot
    if (barStep === 3 || barStep === 6 || barStep === 10 || barStep === 14) {
      this.playBossaRim(time, dest, barStep === 3 || barStep === 10 ? 0.16 : 0.11);
    }

    // 3. Swinging jazz ride cymbal ("ting - ting-a - ting - ting-a")
    if (
      barStep === 0 ||
      barStep === 4 ||
      barStep === 7 ||
      barStep === 8 ||
      barStep === 12 ||
      barStep === 15
    ) {
      const accented = barStep % 4 === 0;
      this.playSwingRide(time, dest, accented ? 0.085 : 0.055, accented ? 0.14 : 0.075);
    }

    // 4. Warm 60s lounge vibraphone/Rhodes chords
    for (const ch of LOUNGE_CHORDS) {
      if (ch.step === step) {
        this.playLoungeChord(time, dest, ch.notes, stepDur * ch.dur, 0.145);
      }
    }

    // 5. Crisp 1960s Italian-caper Harpsichord arpeggio
    const harpNote = HARPSICHORD_BARS[bar % HARPSICHORD_BARS.length][barStep];
    if (harpNote !== null) {
      this.playHarpsichord(time, dest, midiToFreq(harpNote), stepDur * 1.45, 0.105);
    }

    // 6. Swinging upright walking jazz bass
    for (const b of WALKING_BASS) {
      if (b.step === step) {
        this.playUprightBass(time, dest, midiToFreq(b.midi), stepDur * b.dur * 0.92, 0.26);
      }
    }

    // 7. Phrase A: Cheeky Harmon-muted trumpet caper lead
    for (const tr of TRUMPET_MELODY) {
      if (tr.step === step) {
        this.playMutedTrumpet(
          time,
          dest,
          midiToFreq(tr.midi),
          stepDur * tr.dur * 0.92,
          0.13,
          Boolean(tr.scoop),
        );
      }
    }

    // 8. Phrase B: Sunlit Italian cinema jazz flute melody
    for (const fl of FLUTE_MELODY) {
      if (fl.step === step) {
        this.playRivieraFlute(time, dest, midiToFreq(fl.midi), stepDur * fl.dur * 0.95, 0.125);
      }
    }

    // 9. Cheeky 60s brass turnaround stabs
    for (const st of BRASS_STABS) {
      if (st.step === step) {
        this.playBrassStab(time, dest, st.notes, stepDur * st.dur, 0.12);
      }
    }
  }

  // ---------- 1960s RIVIERA CINEMA SYNTHESIS VOICES ----------

  private playJazzKick(time: number, dest: AudioNode, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(98, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.075);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.19);

    osc.connect(lp);
    lp.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + 0.21);
  }

  private playBossaRim(time: number, dest: AudioNode, vol: number): void {
    const ctx = this.ctx!;

    // Woody cross-stick knock
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760, time);
    osc.frequency.exponentialRampToValueAtTime(410, time + 0.022);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.036);
    osc.connect(g);
    g.connect(dest);
    osc.start(time);
    osc.stop(time + 0.042);

    if (this.whiteNoise) {
      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850;
      bp.Q.value = 2.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(vol * 0.5, time);
      ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.028);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      src.start(time, Math.random() * 0.8);
      src.stop(time + 0.035);
    }
  }

  private playSwingRide(time: number, dest: AudioNode, vol: number, dur: number): void {
    const ctx = this.ctx!;
    if (this.whiteNoise) {
      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoise;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      src.connect(hp);
      hp.connect(g);
      g.connect(dest);
      src.start(time, Math.random() * 0.8);
      src.stop(time + dur + 0.01);
    }

    // Subtle metallic bronze ride bell shimmer
    const ping = ctx.createOscillator();
    const pg = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(2980, time);
    pg.gain.setValueAtTime(0.0001, time);
    pg.gain.linearRampToValueAtTime(vol * 0.24, time + 0.003);
    pg.gain.exponentialRampToValueAtTime(0.0001, time + dur * 0.75);
    ping.connect(pg);
    pg.connect(dest);
    ping.start(time);
    ping.stop(time + dur);
  }

  private playHarpsichord(
    time: number,
    dest: AudioNode,
    freq: number,
    dur: number,
    vol: number,
  ): void {
    const ctx = this.ctx!;
    const saw = ctx.createOscillator();
    const oct = ctx.createOscillator();
    saw.type = 'sawtooth';
    oct.type = 'square';
    saw.frequency.setValueAtTime(freq, time);
    oct.frequency.setValueAtTime(freq * 2, time);

    const octGain = ctx.createGain();
    octGain.gain.value = 0.22;

    // Bright resonant pluck filter
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.15;
    bp.frequency.setValueAtTime(Math.min(4800, freq * 5.2), time);
    bp.frequency.exponentialRampToValueAtTime(Math.max(700, freq * 1.9), time + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.003);
    env.gain.exponentialRampToValueAtTime(vol * 0.32, time + 0.055);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    saw.connect(bp);
    oct.connect(octGain);
    octGain.connect(bp);
    bp.connect(env);
    env.connect(dest);

    saw.start(time);
    oct.start(time);
    saw.stop(time + dur + 0.015);
    oct.stop(time + dur + 0.015);
  }

  private playUprightBass(
    time: number,
    dest: AudioNode,
    freq: number,
    dur: number,
    vol: number,
  ): void {
    const ctx = this.ctx!;
    const tri = ctx.createOscillator();
    const sub = ctx.createOscillator();
    tri.type = 'triangle';
    sub.type = 'sine';
    // Slight woody finger-pluck pitch settle
    tri.frequency.setValueAtTime(freq * 1.025, time);
    tri.frequency.exponentialRampToValueAtTime(freq, time + 0.025);
    sub.frequency.setValueAtTime(freq, time);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, time);
    lp.frequency.exponentialRampToValueAtTime(240, time + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.008);
    env.gain.exponentialRampToValueAtTime(vol * 0.48, time + dur * 0.5);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    tri.connect(lp);
    sub.connect(lp);
    lp.connect(env);
    env.connect(dest);

    tri.start(time);
    sub.start(time);
    tri.stop(time + dur + 0.02);
    sub.stop(time + dur + 0.02);
  }

  private playLoungeChord(
    time: number,
    dest: AudioNode,
    notes: readonly number[],
    dur: number,
    vol: number,
  ): void {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2100, time);
    lp.frequency.exponentialRampToValueAtTime(980, time + dur);
    lp.connect(dest);
    if (this.delayNode) {
      lp.connect(this.delayNode);
    }

    const per = vol / Math.max(1, notes.length * 0.8);
    notes.forEach((midi, idx) => {
      const t = time + idx * 0.015;
      const f = midiToFreq(midi);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(per, t + 0.014);
      env.gain.exponentialRampToValueAtTime(per * 0.45, t + dur * 0.5);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(env);
      env.connect(lp);
      osc.start(t);
      osc.stop(t + dur + 0.02);

      // Vibraphone metallic mallet overtone
      const vibe = ctx.createOscillator();
      const vg = ctx.createGain();
      vibe.type = 'sine';
      vibe.frequency.setValueAtTime(f * 3, t);
      vg.gain.setValueAtTime(per * 0.18, t);
      vg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      vibe.connect(vg);
      vg.connect(lp);
      vibe.start(t);
      vibe.stop(t + 0.1);
    });
  }

  private playMutedTrumpet(
    time: number,
    dest: AudioNode,
    freq: number,
    dur: number,
    vol: number,
    scoop: boolean,
  ): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    if (scoop) {
      osc.frequency.setValueAtTime(freq * 0.94, time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + 0.032);
    } else {
      osc.frequency.setValueAtTime(freq, time);
    }

    // Harmon-mute nasal brass formant filter
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1750, time);
    bp.Q.value = 3.2;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.018);
    env.gain.setValueAtTime(vol * 0.82, time + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(bp);
    bp.connect(env);
    env.connect(dest);
    if (this.delayNode) {
      env.connect(this.delayNode);
    }

    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private playRivieraFlute(
    time: number,
    dest: AudioNode,
    freq: number,
    dur: number,
    vol: number,
  ): void {
    const ctx = this.ctx!;

    // Pure warm flute tone + gentle 2nd harmonic
    const body = ctx.createOscillator();
    const over = ctx.createOscillator();
    body.type = 'sine';
    over.type = 'triangle';
    body.frequency.setValueAtTime(freq, time);
    over.frequency.setValueAtTime(freq * 2, time);

    const overGain = ctx.createGain();
    overGain.gain.value = 0.14;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.024);
    env.gain.setValueAtTime(vol * 0.84, time + dur * 0.75);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    body.connect(env);
    over.connect(overGain);
    overGain.connect(env);
    env.connect(dest);
    if (this.delayNode) {
      env.connect(this.delayNode);
    }

    body.start(time);
    over.start(time);
    body.stop(time + dur + 0.02);
    over.stop(time + dur + 0.02);

    // Subtle airy flute chiff breath attack
    if (this.pinkNoise) {
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(4200, freq * 2.2);
      bp.Q.value = 2.4;
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, time);
      bg.gain.linearRampToValueAtTime(vol * 0.25, time + 0.01);
      bg.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);
      src.connect(bp);
      bp.connect(bg);
      bg.connect(dest);
      src.start(time, Math.random() * 0.8);
      src.stop(time + 0.055);
    }
  }

  private playBrassStab(
    time: number,
    dest: AudioNode,
    notes: readonly number[],
    dur: number,
    vol: number,
  ): void {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.8;
    lp.frequency.setValueAtTime(2600, time);
    lp.frequency.exponentialRampToValueAtTime(850, time + dur);

    const env = ctx.createGain();
    const per = vol / Math.max(1, notes.length * 0.85);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(per, time + 0.01);
    env.gain.setValueAtTime(per * 0.8, time + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    lp.connect(env);
    env.connect(dest);

    for (const m of notes) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToFreq(m), time);
      osc.connect(lp);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  }
}
