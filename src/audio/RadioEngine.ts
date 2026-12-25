import type { RadioState, RadioStationId } from '../types';

export interface RadioStationMeta {
  id: RadioStationId;
  name: string;
  freq: string;
  genre: string;
  accentColor: string;
  bpm: number;
}

export const RADIO_STATIONS: readonly RadioStationMeta[] = [
  {
    id: 'synthwave',
    name: 'RIVIERA 94.6 FM',
    freq: '94.6 FM',
    genre: 'Sunset Outrun',
    accentColor: '#e09f24',
    bpm: 118,
  },
  {
    id: 'phonk',
    name: 'CORNICHE 96.9 FM',
    freq: '96.9 FM',
    genre: 'Drift Beats',
    accentColor: '#d4533b',
    bpm: 132,
  },
  {
    id: 'lofi',
    name: 'CAFÉ 101.2 FM',
    freq: '101.2 FM',
    genre: 'Riviera Lounge',
    accentColor: '#2ea3b2',
    bpm: 92,
  },
  {
    id: 'funk',
    name: 'SOLEIL 104.7 FM',
    freq: '104.7 FM',
    genre: 'Italo-Disco / Funk',
    accentColor: '#2463a8',
    bpm: 122,
  },
  {
    id: 'off',
    name: 'RADIO OFF',
    freq: 'OFF',
    genre: 'Engine Only',
    accentColor: '#7a5e44',
    bpm: 0,
  },
] as const;

export function getStationMeta(id: RadioStationId): RadioStationMeta {
  return RADIO_STATIONS.find((s) => s.id === id) ?? RADIO_STATIONS[0];
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function makeDistortionCurve(drive: number): Float32Array<ArrayBuffer> {
  const samples = 512;
  const curve = new Float32Array(samples);
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

function createWhiteNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createPinkNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
  return buffer;
}

function createVinylCrackleBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let prev = 0;
  for (let i = 0; i < length; i++) {
    // Soft warm surface hiss
    const hiss = (Math.random() * 2 - 1) * 0.04;
    prev = prev * 0.82 + hiss * 0.18;
    let sample = prev;
    // Sparse dusty crackles & tiny vinyl pops
    const r = Math.random();
    if (r < 0.00045) {
      sample += (Math.random() * 2 - 1) * (0.35 + Math.random() * 0.55);
    } else if (r < 0.0018) {
      sample += (Math.random() * 2 - 1) * 0.14;
    }
    data[i] = Math.max(-1, Math.min(1, sample));
  }
  return buffer;
}

// ---------- STATION PATTERNS (128 steps = 8 bars of 16th notes) ----------

// 1. SYNTHWAVE (NEON 88.4 FM — 118 BPM, A minor: Am -> F -> C -> G)
const SYNTH_BASS_ROOTS = [45, 41, 48, 43, 45, 41, 48, 43]; // A2, F2, C3, G2
const SYNTH_PADS: number[][] = [
  [57, 60, 64, 71], // Am9
  [53, 57, 60, 64], // Fmaj7
  [55, 60, 64, 67], // C
  [55, 59, 62, 67], // G
  [57, 60, 64, 69], // Am
  [53, 57, 60, 65], // F
  [55, 60, 64, 71], // Cmaj7
  [55, 59, 62, 69], // G6
];
const SYNTH_ARPS: number[][] = [
  [69, 72, 76, 81, 76, 72, 79, 76, 69, 72, 76, 81, 83, 81, 76, 72], // Am
  [65, 69, 72, 76, 72, 69, 77, 72, 65, 69, 72, 76, 79, 76, 72, 69], // Fmaj7
  [67, 72, 76, 79, 76, 72, 84, 79, 67, 72, 76, 79, 83, 79, 76, 72], // C
  [67, 71, 74, 79, 74, 71, 83, 79, 67, 71, 74, 79, 81, 79, 74, 71], // G
];
// Catchy soaring 80s lead melody for bars 4-7 (steps 64..127), null = rest
const SYNTH_LEAD_B: Array<{ step: number; midi: number; dur: number }> = [
  // Bar 4 (Am)
  { step: 64, midi: 76, dur: 4 },
  { step: 68, midi: 79, dur: 2 },
  { step: 70, midi: 81, dur: 4 },
  { step: 74, midi: 79, dur: 2 },
  { step: 76, midi: 76, dur: 4 },
  // Bar 5 (F)
  { step: 80, midi: 72, dur: 4 },
  { step: 84, midi: 76, dur: 2 },
  { step: 86, midi: 77, dur: 4 },
  { step: 90, midi: 76, dur: 2 },
  { step: 92, midi: 72, dur: 4 },
  // Bar 6 (C)
  { step: 96, midi: 76, dur: 3 },
  { step: 99, midi: 79, dur: 3 },
  { step: 102, midi: 84, dur: 4 },
  { step: 106, midi: 83, dur: 2 },
  { step: 108, midi: 79, dur: 4 },
  // Bar 7 (G)
  { step: 112, midi: 79, dur: 3 },
  { step: 115, midi: 76, dur: 3 },
  { step: 118, midi: 74, dur: 6 },
];

// 2. PHONK (PHONK 96.9 FM — 132 BPM, F minor, iconic 808 cowbell & sliding 808 sub)
// Cowbell notes (MIDI): F5=77, G5=79, Ab5=80, Bb5=82, C6=84, Db6=85, Eb5=75
// Note: we scale cowbell fundamentals down an octave in synthesis so dual-square hits classic 540-850Hz band!
const PHONK_COWBELL_A: (number | null)[] = [
  // Bar 0 (Fm)
  77, null, 77, 80, null, 77, 84, null, 82, null, 80, null, 77, null, 75, null,
  // Bar 1 (Fm)
  77, null, 77, 80, null, 84, 85, null, 84, null, 80, 79, 77, null, null, null,
  // Bar 2 (Db)
  80, null, 80, 84, null, 80, 85, null, 84, null, 82, null, 80, null, 77, null,
  // Bar 3 (C7 / Fm turnaround)
  79, null, 79, 82, null, 80, 79, null, 77, null, 75, null, 72, null, 75, 76,
];
const PHONK_COWBELL_B: (number | null)[] = [
  // Bar 4 (intense double-time motif)
  77, 80, 77, 84, null, 82, 80, null, 77, 80, 84, 85, 84, null, 80, null,
  // Bar 5
  77, null, 84, 84, null, 85, 84, 82, 80, null, 77, 79, 80, null, 75, null,
  // Bar 6 (Db)
  85, null, 84, 80, null, 82, 80, null, 77, 80, 82, null, 80, null, 77, null,
  // Bar 7 (C tension)
  79, 82, 84, null, 82, 79, 76, null, 79, null, 76, 72, 75, 76, 77, null,
];
const PHONK_808_EVENTS: Array<{ step: number; midi: number; slideTo?: number; dur: number }> = [
  // Bar 0 (F1 = 29, F2 = 41)
  { step: 0, midi: 29, dur: 5 },
  { step: 6, midi: 29, dur: 4 },
  { step: 10, midi: 29, slideTo: 41, dur: 4 },
  // Bar 1
  { step: 16, midi: 29, dur: 5 },
  { step: 22, midi: 32, dur: 4 }, // Ab1
  { step: 26, midi: 31, slideTo: 29, dur: 5 },
  // Bar 2 (Db2 = 37 -> Db1 = 25, use 37 / 29 for punch)
  { step: 32, midi: 37, dur: 5 },
  { step: 38, midi: 37, slideTo: 49, dur: 3 },
  { step: 42, midi: 37, dur: 5 },
  // Bar 3 (C2 = 36)
  { step: 48, midi: 36, dur: 5 },
  { step: 54, midi: 36, dur: 3 },
  { step: 58, midi: 34, slideTo: 36, dur: 5 },
];
const PHONK_DARK_CHORDS: number[][] = [
  [53, 56, 60, 63], // Fm7
  [53, 56, 60, 67], // Fm9
  [49, 53, 56, 60], // Dbmaj7
  [48, 52, 55, 58], // C7
];

// 3. LO-FI / CITY POP (SAKURA 101.2 FM — 92 BPM, swung jazz Fmaj7 -> Em7 -> Dm7 -> Cmaj7)
const LOFI_CHORDS: Array<{ step: number; notes: number[]; dur: number }> = [
  // Bars 0-3
  { step: 0, notes: [53, 57, 60, 64, 67], dur: 14 },  // Fmaj9
  { step: 16, notes: [52, 55, 59, 62, 67], dur: 14 }, // Em7
  { step: 32, notes: [50, 53, 57, 60, 64], dur: 14 }, // Dm9
  { step: 48, notes: [48, 52, 55, 59, 62], dur: 14 }, // Cmaj9
  // Bars 4-7 with City Pop A7 turnaround & G13 resolution
  { step: 64, notes: [53, 57, 60, 64, 67], dur: 14 }, // Fmaj9
  { step: 80, notes: [52, 55, 59, 62], dur: 7 },      // Em7
  { step: 88, notes: [45, 55, 61, 64], dur: 7 },      // A7
  { step: 96, notes: [50, 53, 57, 60, 64], dur: 14 }, // Dm9
  { step: 112, notes: [43, 53, 57, 59, 64], dur: 7 }, // G13
  { step: 120, notes: [48, 52, 55, 59, 64], dur: 7 }, // Cmaj7
];
const LOFI_BASS: Array<{ step: number; midi: number; dur: number }> = [
  // Bar 0 (F)
  { step: 0, midi: 41, dur: 6 },
  { step: 7, midi: 41, dur: 3 },
  { step: 10, midi: 45, dur: 3 },
  { step: 14, midi: 43, dur: 2 },
  // Bar 1 (E)
  { step: 16, midi: 40, dur: 6 },
  { step: 23, midi: 40, dur: 3 },
  { step: 26, midi: 43, dur: 3 },
  { step: 30, midi: 42, dur: 2 },
  // Bar 2 (D)
  { step: 32, midi: 38, dur: 6 },
  { step: 39, midi: 38, dur: 3 },
  { step: 42, midi: 41, dur: 3 },
  { step: 46, midi: 39, dur: 2 },
  // Bar 3 (C)
  { step: 48, midi: 36, dur: 6 },
  { step: 55, midi: 40, dur: 3 },
  { step: 58, midi: 43, dur: 4 },
  { step: 62, midi: 40, dur: 2 },
  // Bar 4 (F)
  { step: 64, midi: 41, dur: 6 },
  { step: 71, midi: 45, dur: 3 },
  { step: 74, midi: 48, dur: 4 },
  // Bar 5 (Em -> A7)
  { step: 80, midi: 40, dur: 6 },
  { step: 88, midi: 45, dur: 5 },
  { step: 94, midi: 43, dur: 2 },
  // Bar 6 (Dm9)
  { step: 96, midi: 38, dur: 6 },
  { step: 103, midi: 41, dur: 3 },
  { step: 106, midi: 45, dur: 4 },
  // Bar 7 (G13 -> C)
  { step: 112, midi: 43, dur: 6 },
  { step: 120, midi: 36, dur: 6 },
];
const LOFI_BELLS: Array<{ step: number; midi: number; dur: number }> = [
  { step: 2, midi: 76, dur: 4 },
  { step: 8, midi: 79, dur: 3 },
  { step: 12, midi: 81, dur: 4 },
  { step: 20, midi: 79, dur: 4 },
  { step: 26, midi: 76, dur: 4 },
  { step: 34, midi: 74, dur: 4 },
  { step: 40, midi: 76, dur: 3 },
  { step: 44, midi: 72, dur: 4 },
  { step: 52, midi: 79, dur: 5 },
  { step: 60, midi: 76, dur: 4 },
  // Second phrase (dreamy higher sparkle)
  { step: 66, midi: 84, dur: 4 },
  { step: 72, midi: 81, dur: 4 },
  { step: 78, midi: 79, dur: 3 },
  { step: 84, midi: 76, dur: 4 },
  { step: 90, midi: 79, dur: 4 },
  { step: 98, midi: 81, dur: 4 },
  { step: 104, midi: 79, dur: 3 },
  { step: 108, midi: 76, dur: 4 },
  { step: 114, midi: 74, dur: 4 },
  { step: 122, midi: 72, dur: 5 },
];

// 4. FUNK / NU-DISCO (GROOVE 104.7 FM — 122 BPM, E Dorian funk)
const FUNK_BASS_BARS: Array<Array<{ step: number; midi: number; accent?: boolean; dur: number }>> = [
  // Bar 0 (Em9)
  [
    { step: 0, midi: 40, accent: true, dur: 2 },
    { step: 3, midi: 52, accent: true, dur: 1 },
    { step: 4, midi: 40, dur: 2 },
    { step: 6, midi: 50, dur: 1 },
    { step: 8, midi: 40, accent: true, dur: 2 },
    { step: 10, midi: 43, dur: 1 },
    { step: 11, midi: 45, dur: 1 },
    { step: 12, midi: 47, accent: true, dur: 2 },
    { step: 14, midi: 52, accent: true, dur: 1 },
  ],
  // Bar 1 (Em9 groove variation)
  [
    { step: 0, midi: 40, accent: true, dur: 2 },
    { step: 3, midi: 52, dur: 1 },
    { step: 6, midi: 47, accent: true, dur: 2 },
    { step: 8, midi: 40, dur: 2 },
    { step: 11, midi: 50, accent: true, dur: 1 },
    { step: 12, midi: 47, dur: 2 },
    { step: 14, midi: 45, dur: 1 },
    { step: 15, midi: 43, dur: 1 },
  ],
  // Bar 2 (A13)
  [
    { step: 0, midi: 45, accent: true, dur: 2 },
    { step: 3, midi: 57, accent: true, dur: 1 },
    { step: 4, midi: 45, dur: 2 },
    { step: 6, midi: 55, dur: 1 },
    { step: 8, midi: 45, accent: true, dur: 2 },
    { step: 10, midi: 49, dur: 1 },
    { step: 12, midi: 52, accent: true, dur: 2 },
    { step: 14, midi: 55, dur: 1 },
  ],
  // Bar 3 (Bm7 -> D turnaround)
  [
    { step: 0, midi: 47, accent: true, dur: 2 },
    { step: 3, midi: 59, dur: 1 },
    { step: 6, midi: 47, dur: 2 },
    { step: 8, midi: 50, accent: true, dur: 2 },
    { step: 11, midi: 50, dur: 1 },
    { step: 12, midi: 47, dur: 1 },
    { step: 14, midi: 45, dur: 1 },
    { step: 15, midi: 43, dur: 1 },
  ],
  // Bar 4 (Cmaj7)
  [
    { step: 0, midi: 48, accent: true, dur: 2 },
    { step: 3, midi: 60, accent: true, dur: 1 },
    { step: 6, midi: 55, dur: 2 },
    { step: 8, midi: 48, accent: true, dur: 2 },
    { step: 11, midi: 55, dur: 1 },
    { step: 12, midi: 52, dur: 2 },
    { step: 14, midi: 50, dur: 1 },
  ],
  // Bar 5 (Bm7)
  [
    { step: 0, midi: 47, accent: true, dur: 2 },
    { step: 3, midi: 59, accent: true, dur: 1 },
    { step: 6, midi: 54, dur: 2 },
    { step: 8, midi: 47, accent: true, dur: 2 },
    { step: 10, midi: 50, dur: 2 },
    { step: 12, midi: 54, accent: true, dur: 2 },
    { step: 14, midi: 50, dur: 1 },
  ],
  // Bar 6 (Am9)
  [
    { step: 0, midi: 45, accent: true, dur: 2 },
    { step: 3, midi: 57, accent: true, dur: 1 },
    { step: 6, midi: 52, dur: 2 },
    { step: 8, midi: 45, accent: true, dur: 2 },
    { step: 11, midi: 52, dur: 1 },
    { step: 12, midi: 55, accent: true, dur: 2 },
    { step: 14, midi: 52, dur: 1 },
  ],
  // Bar 7 (B7#9 funky climb)
  [
    { step: 0, midi: 47, accent: true, dur: 2 },
    { step: 3, midi: 59, dur: 1 },
    { step: 6, midi: 51, accent: true, dur: 2 },
    { step: 8, midi: 54, accent: true, dur: 2 },
    { step: 10, midi: 57, dur: 2 },
    { step: 12, midi: 59, accent: true, dur: 2 },
    { step: 14, midi: 57, dur: 1 },
    { step: 15, midi: 54, dur: 1 },
  ],
];
const FUNK_STABS: Array<{ bar: number; steps: number[]; notes: number[] }> = [
  { bar: 0, steps: [0, 3, 10, 14], notes: [64, 67, 71, 74] }, // Em7
  { bar: 1, steps: [0, 6, 11], notes: [64, 67, 71, 78] },     // Em9
  { bar: 2, steps: [0, 3, 10, 14], notes: [61, 64, 67, 73] }, // A7
  { bar: 3, steps: [0, 6, 12], notes: [62, 66, 69, 74] },     // D/Bm
  { bar: 4, steps: [0, 3, 10], notes: [64, 67, 71, 76] },     // Cmaj7
  { bar: 5, steps: [0, 6, 14], notes: [62, 66, 69, 71] },     // Bm7
  { bar: 6, steps: [0, 3, 10, 14], notes: [60, 64, 67, 71] }, // Am9
  { bar: 7, steps: [0, 6, 10, 12], notes: [63, 66, 69, 74] }, // B7#9
];
const FUNK_LICKS: Array<{ step: number; midi: number; dur: number }> = [
  // Lick 1 (bars 2-3)
  { step: 38, midi: 76, dur: 2 },
  { step: 40, midi: 79, dur: 1 },
  { step: 42, midi: 76, dur: 2 },
  { step: 44, midi: 74, dur: 2 },
  { step: 46, midi: 76, dur: 2 },
  { step: 54, midi: 79, dur: 2 },
  { step: 56, midi: 81, dur: 2 },
  { step: 58, midi: 79, dur: 2 },
  { step: 60, midi: 76, dur: 3 },
  // Lick 2 (bars 5-7)
  { step: 86, midi: 79, dur: 2 },
  { step: 88, midi: 78, dur: 2 },
  { step: 90, midi: 76, dur: 2 },
  { step: 92, midi: 74, dur: 2 },
  { step: 102, midi: 76, dur: 2 },
  { step: 104, midi: 79, dur: 2 },
  { step: 106, midi: 83, dur: 3 },
  { step: 110, midi: 81, dur: 2 },
  { step: 118, midi: 79, dur: 2 },
  { step: 120, midi: 81, dur: 2 },
  { step: 122, midi: 83, dur: 4 },
];

export class RadioEngine {
  private ctx: AudioContext | null = null;
  private outputNode: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;

  private stationBus: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayFilter: BiquadFilterNode | null = null;
  private delayReturn: GainNode | null = null;
  private vinylSource: AudioBufferSourceNode | null = null;
  private vinylGain: GainNode | null = null;

  private whiteNoise: AudioBuffer | null = null;
  private pinkNoise: AudioBuffer | null = null;
  private vinylNoise: AudioBuffer | null = null;
  private satCurveSoft: Float32Array<ArrayBuffer> | null = null;
  private satCurveHard: Float32Array<ArrayBuffer> | null = null;

  private currentStationId: RadioStationId = 'synthwave';
  private isPlaying = false;
  private muted = false;

  private schedulerTimer: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private readonly lookaheadSec = 0.12;
  private readonly schedulerIntervalMs = 25;

  private eqBands: number[] = [0, 0, 0, 0, 0];

  public init(ctx: AudioContext, destination: AudioNode): void {
    if (this.ctx) return;
    this.ctx = ctx;

    // Master radio output -> Analyser -> destination (music bus)
    this.outputNode = ctx.createGain();
    this.outputNode.gain.value = 1.0;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.72;
    this.freqBins = new Uint8Array(this.analyser.frequencyBinCount);

    this.outputNode.connect(this.analyser);
    this.analyser.connect(destination);

    // Pre-generate shared noise buffers and saturation curves once
    this.whiteNoise = createWhiteNoiseBuffer(ctx, 2.0);
    this.pinkNoise = createPinkNoiseBuffer(ctx, 2.0);
    this.vinylNoise = createVinylCrackleBuffer(ctx, 4.0);
    this.satCurveSoft = makeDistortionCurve(2.2);
    this.satCurveHard = makeDistortionCurve(5.2);

    // Tempo-synced stereo-style ping/echo bus for retro arps, bells, and licks
    this.delayNode = ctx.createDelay(1.0);
    this.delayNode.delayTime.value = 0.35;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.28;
    this.delayFilter = ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.value = 2800;
    this.delayReturn = ctx.createGain();
    this.delayReturn.gain.value = 0.34;

    this.delayNode.connect(this.delayFilter);
    this.delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayFilter.connect(this.delayReturn);
    this.delayReturn.connect(this.outputNode);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public getStationId(): RadioStationId {
    return this.currentStationId;
  }

  public setStation(id: RadioStationId, playStaticEffect = true): RadioState {
    const changed = id !== this.currentStationId;
    this.currentStationId = id;

    if (this.ctx && this.ctx.state === 'running') {
      if (changed) {
        if (playStaticEffect) {
          this.playTuningStatic();
        }
        this.switchPlayback(playStaticEffect ? 0.14 : 0.02);
      } else if (!this.isPlaying && id !== 'off') {
        this.switchPlayback(0.02);
      }
    }

    return this.getRadioState();
  }

  public nextStation(): RadioState {
    const idx = RADIO_STATIONS.findIndex((s) => s.id === this.currentStationId);
    const nextIdx = (idx + 1) % RADIO_STATIONS.length;
    return this.setStation(RADIO_STATIONS[nextIdx].id, true);
  }

  public prevStation(): RadioState {
    const idx = RADIO_STATIONS.findIndex((s) => s.id === this.currentStationId);
    const prevIdx = (idx - 1 + RADIO_STATIONS.length) % RADIO_STATIONS.length;
    return this.setStation(RADIO_STATIONS[prevIdx].id, true);
  }

  public ensurePlaying(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (this.currentStationId === 'off') {
      this.stopPlayback();
      return;
    }
    if (!this.isPlaying || !this.stationBus || this.schedulerTimer === null) {
      this.switchPlayback(0.03);
      return;
    }
    // Recovering from iOS 'interrupted' / background: immediately kick scheduler
    const now = this.ctx.currentTime;
    this.stationBus.gain.cancelScheduledValues(now);
    this.stationBus.gain.setTargetAtTime(1.0, now, 0.02);
    this.scheduleLoop();
  }

  public pausePlayback(): void {
    this.stopPlayback();
  }

  public getRadioState(): RadioState {
    const meta = getStationMeta(this.currentStationId);
    return {
      stationId: meta.id,
      name: meta.name,
      freq: meta.freq,
      genre: meta.genre,
      accentColor: meta.accentColor,
      muted: this.muted,
      eqBands: this.sampleEqBands(),
    };
  }

  public dispose(): void {
    this.stopPlayback();
    if (this.delayNode) {
      try {
        this.delayNode.disconnect();
        this.delayFeedback?.disconnect();
        this.delayFilter?.disconnect();
        this.delayReturn?.disconnect();
      } catch {
        // Ignore already-disconnected errors
      }
    }
    if (this.outputNode) {
      try {
        this.outputNode.disconnect();
      } catch {
        // Ignore
      }
    }
    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch {
        // Ignore
      }
    }
    this.ctx = null;
    this.outputNode = null;
    this.analyser = null;
    this.freqBins = null;
  }

  // ---------- PLAYBACK & ANALOG FM TUNING ----------

  private stopPlayback(): void {
    this.isPlaying = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.stopVinylLayer();
    this.fadeOutStationBus();
  }

  private fadeOutStationBus(): void {
    const bus = this.stationBus;
    this.stationBus = null;
    if (!bus || !this.ctx) return;

    const now = this.ctx.currentTime;
    try {
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(bus.gain.value, now);
      bus.gain.linearRampToValueAtTime(0.0001, now + 0.045);
      window.setTimeout(() => {
        try {
          bus.disconnect();
        } catch {
          // Ignore
        }
      }, 90);
    } catch {
      // Ignore
    }
  }

  private stopVinylLayer(): void {
    if (this.vinylSource) {
      try {
        this.vinylSource.stop();
        this.vinylSource.disconnect();
      } catch {
        // Ignore
      }
      this.vinylSource = null;
    }
    if (this.vinylGain) {
      try {
        this.vinylGain.disconnect();
      } catch {
        // Ignore
      }
      this.vinylGain = null;
    }
  }

  private switchPlayback(startDelaySec: number): void {
    this.stopPlayback();

    if (!this.ctx || !this.outputNode || this.currentStationId === 'off') {
      return;
    }

    const now = this.ctx.currentTime;
    const meta = getStationMeta(this.currentStationId);

    // Fresh station bus that smoothly fades in as tuning static ends
    const bus = this.ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.setValueAtTime(0.0001, now + Math.max(0, startDelaySec - 0.01));
    bus.gain.linearRampToValueAtTime(1.0, now + startDelaySec + 0.06);
    bus.connect(this.outputNode);
    this.stationBus = bus;

    // Configure dotted-8th delay time to match the new station's BPM
    if (this.delayNode && this.delayFeedback && this.delayReturn && meta.bpm > 0) {
      const sixteenth = 60 / meta.bpm / 4;
      const dottedEighth = Math.min(0.95, sixteenth * 3);
      this.delayNode.delayTime.setTargetAtTime(dottedEighth, now, 0.03);
      if (this.currentStationId === 'synthwave') {
        this.delayFeedback.gain.setTargetAtTime(0.32, now, 0.03);
        this.delayReturn.gain.setTargetAtTime(0.36, now, 0.03);
      } else if (this.currentStationId === 'lofi') {
        this.delayFeedback.gain.setTargetAtTime(0.28, now, 0.03);
        this.delayReturn.gain.setTargetAtTime(0.28, now, 0.03);
      } else if (this.currentStationId === 'funk') {
        this.delayFeedback.gain.setTargetAtTime(0.18, now, 0.03);
        this.delayReturn.gain.setTargetAtTime(0.22, now, 0.03);
      } else {
        this.delayFeedback.gain.setTargetAtTime(0.16, now, 0.03);
        this.delayReturn.gain.setTargetAtTime(0.18, now, 0.03);
      }
    }

    // Start dusty vinyl crackle layer for Sakura 101.2 FM
    if (this.currentStationId === 'lofi' && this.vinylNoise) {
      const vSrc = this.ctx.createBufferSource();
      vSrc.buffer = this.vinylNoise;
      vSrc.loop = true;

      const vFilter = this.ctx.createBiquadFilter();
      vFilter.type = 'bandpass';
      vFilter.frequency.value = 2100;
      vFilter.Q.value = 0.65;

      const vGain = this.ctx.createGain();
      vGain.gain.value = 0.055;

      vSrc.connect(vFilter);
      vFilter.connect(vGain);
      vGain.connect(bus);
      vSrc.start(now + startDelaySec);
      this.vinylSource = vSrc;
      this.vinylGain = vGain;
    }

    // Start at bar 0 or bar 4 so tuning in feels immediate and musical
    this.currentStep = 0;
    this.nextStepTime = now + startDelaySec;
    this.isPlaying = true;

    this.scheduleLoop();
    this.schedulerTimer = window.setInterval(() => {
      this.scheduleLoop();
    }, this.schedulerIntervalMs);
  }

  /**
   * Crisp 180ms analog FM dial static sweep + tactile mechanical click
   */
  public playTuningStatic(): void {
    if (!this.ctx || !this.outputNode || !this.whiteNoise || this.muted) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;

    // 1. Tactile mechanical dial click
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(1900, now);
    clickOsc.frequency.exponentialRampToValueAtTime(420, now + 0.014);
    clickGain.gain.setValueAtTime(0.22, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
    clickOsc.connect(clickGain);
    clickGain.connect(this.outputNode);
    clickOsc.start(now);
    clickOsc.stop(now + 0.02);

    // 2. Filtered white-noise FM static sweep (180ms)
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoise;
    src.loop = true;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.0;
    bp.frequency.setValueAtTime(950, now);
    bp.frequency.exponentialRampToValueAtTime(3600, now + 0.075);
    bp.frequency.exponentialRampToValueAtTime(1300, now + 0.175);

    const staticGain = this.ctx.createGain();
    staticGain.gain.setValueAtTime(0.001, now);
    staticGain.gain.linearRampToValueAtTime(0.26, now + 0.018);
    staticGain.gain.setValueAtTime(0.22, now + 0.11);
    staticGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    src.connect(bp);
    bp.connect(staticGain);
    staticGain.connect(this.outputNode);

    const offset = Math.random() * 1.2;
    src.start(now, offset);
    src.stop(now + 0.185);

    // 3. Subtle analog superheterodyne FM carrier whistle chirp
    const carrier = this.ctx.createOscillator();
    const carrierGain = this.ctx.createGain();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(1350, now + 0.02);
    carrier.frequency.exponentialRampToValueAtTime(2750, now + 0.085);
    carrier.frequency.exponentialRampToValueAtTime(1100, now + 0.15);
    carrierGain.gain.setValueAtTime(0.0001, now);
    carrierGain.gain.linearRampToValueAtTime(0.028, now + 0.055);
    carrierGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.155);
    carrier.connect(carrierGain);
    carrierGain.connect(this.outputNode);
    carrier.start(now + 0.015);
    carrier.stop(now + 0.16);
  }

  // ---------- LOOKAHEAD STEP SEQUENCER ----------

  private scheduleLoop(): void {
    if (!this.isPlaying || !this.ctx || !this.stationBus) return;
    if (this.ctx.state !== 'running') return;

    const meta = getStationMeta(this.currentStationId);
    if (meta.bpm <= 0) return;

    const stepDur = 60 / meta.bpm / 4; // 16th note duration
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
      const swing = this.getStationSwing(this.currentStationId);
      const swingOffset = this.currentStep % 2 === 1 ? stepDur * swing : 0;
      const t = Math.max(now + 0.005, this.nextStepTime + swingOffset);

      this.scheduleStep(this.currentStationId, this.currentStep, t, stepDur, this.stationBus);

      this.nextStepTime += stepDur;
      this.currentStep = (this.currentStep + 1) % 128;
    }
  }

  private getStationSwing(station: RadioStationId): number {
    switch (station) {
      case 'lofi':
        return 0.24;
      case 'funk':
        return 0.09;
      default:
        return 0;
    }
  }

  private scheduleStep(
    station: RadioStationId,
    step: number,
    time: number,
    stepDur: number,
    dest: AudioNode,
  ): void {
    switch (station) {
      case 'synthwave':
        this.scheduleSynthwaveStep(step, time, stepDur, dest);
        break;
      case 'phonk':
        this.schedulePhonkStep(step, time, stepDur, dest);
        break;
      case 'lofi':
        this.scheduleLofiStep(step, time, stepDur, dest);
        break;
      case 'funk':
        this.scheduleFunkStep(step, time, stepDur, dest);
        break;
      case 'off':
        break;
    }
  }

  // ========== 1. NEON 88.4 FM (SYNTHWAVE / OUTRUN) ==========

  private scheduleSynthwaveStep(step: number, time: number, stepDur: number, dest: AudioNode): void {
    const bar = Math.floor(step / 16);
    const barStep = step % 16;

    // 1. Punchy 4-on-the-floor kick
    if (barStep % 4 === 0) {
      this.playKick(time, dest, 145, 44, 0.22, 0.56);
    }

    // 2. Classic 80s gated reverb snare on beats 2 & 4
    if (barStep === 4 || barStep === 12) {
      this.playGatedSnare(time, dest, 0.34);
    }

    // 3. Crispy driving hi-hats
    if (barStep % 2 === 0) {
      const open = barStep === 14 && bar % 2 === 1;
      const vel = barStep % 4 === 2 ? 0.16 : 0.075;
      this.playHiHat(time, dest, open ? 0.19 : 0.04, vel, 7600);
    } else if (bar >= 4 && barStep % 4 === 3) {
      this.playHiHat(time, dest, 0.03, 0.045, 8400);
    }

    // 4. Driving 16th-note saw/pulse outrun bassline
    const bassRoot = SYNTH_BASS_ROOTS[bar % SYNTH_BASS_ROOTS.length];
    const octaveJump = barStep === 14 || barStep === 15 ? 12 : barStep === 6 ? 12 : 0;
    const accent = barStep % 4 === 0 ? 1.0 : barStep % 2 === 0 ? 0.84 : 0.65;
    this.playOutrunBass(time, dest, midiToFreq(bassRoot + octaveJump), stepDur * 0.92, 0.24 * accent, accent);

    // 5. Warm detuned saw chord pad (bar start) with lowpass sweep
    if (barStep === 0) {
      const chord = SYNTH_PADS[bar % SYNTH_PADS.length];
      this.playWarmPad(time, dest, chord, stepDur * 15.8, 0.14);
    }

    // 6. Shimmering retro arpeggio (bars 0-3 full, bars 4-7 softer backing)
    const arpBar = SYNTH_ARPS[bar % 4];
    const arpNote = arpBar[barStep];
    if (arpNote) {
      const arpVol = bar < 4 ? 0.11 : 0.055;
      this.playSynthArp(time, dest, midiToFreq(arpNote), stepDur * 0.82, arpVol);
    }

    // 7. Soaring 80s synth lead melody on bars 4-7
    for (const ev of SYNTH_LEAD_B) {
      if (ev.step === step) {
        this.playRetroLead(time, dest, midiToFreq(ev.midi), stepDur * ev.dur * 0.95, 0.15);
      }
    }

    // 8. Simmons 80s tom fill at the end of bar 7 (steps 122..127)
    if (step >= 122 && step <= 127) {
      const tomFreqs = [270, 240, 200, 175, 145, 118];
      this.playSimmonsTom(time, dest, tomFreqs[step - 122], 0.22);
    }
  }

  // ========== 2. PHONK 96.9 FM (DRIFT PHONK) ==========

  private schedulePhonkStep(step: number, time: number, stepDur: number, dest: AudioNode): void {
    const bar = Math.floor(step / 16);
    const barStep = step % 16;
    const phraseStep = step % 64;

    // 1. Hard punchy kick synced with 808 hits
    if (barStep === 0 || barStep === 6 || barStep === 10 || (bar % 2 === 1 && barStep === 14)) {
      this.playKick(time, dest, 165, 48, 0.16, 0.52);
    }

    // 2. Heavy saturated 808 sub-bass slides
    for (const ev of PHONK_808_EVENTS) {
      if (ev.step === phraseStep) {
        this.playPhonk808(
          time,
          dest,
          midiToFreq(ev.midi),
          ev.slideTo ? midiToFreq(ev.slideTo) : undefined,
          stepDur * ev.dur,
          0.34,
        );
      }
    }

    // 3. Snappy trap clap on beat 3 (half-time feel) + ghost bounce
    if (barStep === 8) {
      this.playTrapClap(time, dest, 0.34);
    } else if ((bar === 3 || bar === 7) && (barStep === 14 || barStep === 15)) {
      this.playTrapClap(time, dest, 0.2);
    }

    // 4. Crisp trap hi-hats + fast triplet/32nd hi-hat rolls!
    if (barStep === 7 || (bar % 2 === 1 && barStep === 15) || (bar === 3 && barStep === 11)) {
      // Triplet rapid roll inside a single 16th-note slot
      for (let i = 0; i < 3; i++) {
        this.playHiHat(
          time + (i * stepDur) / 3,
          dest,
          0.024,
          0.095 - i * 0.015,
          9200 - i * 700,
        );
      }
    } else if (barStep === 14 && bar % 2 === 0) {
      // Crisp 32nd-note double hit
      this.playHiHat(time, dest, 0.025, 0.1, 8800);
      this.playHiHat(time + stepDur * 0.5, dest, 0.025, 0.08, 8200);
    } else if (barStep % 2 === 0) {
      this.playHiHat(time, dest, 0.032, barStep % 4 === 2 ? 0.12 : 0.075, 8600);
    }

    // 5. Iconic metallic 808 Cowbell melody!
    const cowbellPattern = step < 64 ? PHONK_COWBELL_A : PHONK_COWBELL_B;
    const cowNote = cowbellPattern[phraseStep];
    if (cowNote !== null) {
      // Map MIDI note around iconic 540Hz / 800Hz dual-square cowbell range
      const cowFreq = midiToFreq(cowNote - 3);
      this.play808Cowbell(time, dest, cowFreq, stepDur * 1.45, 0.24);
    }

    // 6. Dark atmospheric chord hits on bar downbeats
    if (barStep === 0) {
      const chord = PHONK_DARK_CHORDS[bar % 4];
      this.playDarkStab(time, dest, chord, stepDur * 12, 0.12);
    }
  }

  // ========== 3. SAKURA 101.2 FM (LO-FI / CITY POP) ==========

  private scheduleLofiStep(step: number, time: number, stepDur: number, dest: AudioNode): void {
    const barStep = step % 16;

    // 1. Dusty boom-bap kick (swung & warm)
    if (barStep === 0 || barStep === 7 || barStep === 10 || (step % 32 === 30)) {
      const vel = barStep === 0 ? 0.44 : barStep === 10 ? 0.36 : 0.24;
      this.playLofiKick(time, dest, vel);
    }

    // 2. Soft wooden rim/snare on beats 2 & 4
    if (barStep === 4 || barStep === 12) {
      this.playLofiSnare(time, dest, 0.22);
    }

    // 3. Brushed dusty hi-hats
    if (barStep % 2 === 0) {
      const vel = barStep % 4 === 2 ? 0.085 : 0.045;
      this.playHiHat(time, dest, barStep === 14 ? 0.11 : 0.035, vel, 5200);
    }

    // 4. Warm Rhodes electric piano 7th/9th chords (gently strummed)
    for (const ch of LOFI_CHORDS) {
      if (ch.step === step) {
        this.playRhodesChord(time, dest, ch.notes, stepDur * ch.dur, 0.16);
      }
    }

    // 5. Smooth walking fingered bass
    for (const b of LOFI_BASS) {
      if (b.step === step) {
        this.playLofiBass(time, dest, midiToFreq(b.midi), stepDur * b.dur * 0.92, 0.26);
      }
    }

    // 6. Dreamy pentatonic bell melody
    for (const bell of LOFI_BELLS) {
      if (bell.step === step) {
        this.playDreamBell(time, dest, midiToFreq(bell.midi), stepDur * bell.dur, 0.105);
      }
    }
  }

  // ========== 4. GROOVE 104.7 FM (FUNK / NU-DISCO) ==========

  private scheduleFunkStep(step: number, time: number, stepDur: number, dest: AudioNode): void {
    const bar = Math.floor(step / 16);
    const barStep = step % 16;

    // 1. Four-on-the-floor punchy disco kick
    if (barStep % 4 === 0) {
      this.playKick(time, dest, 150, 48, 0.19, 0.54);
    }

    // 2. Bright disco clap + tight snare on 2 & 4
    if (barStep === 4 || barStep === 12) {
      this.playTrapClap(time, dest, 0.28);
      this.playLofiSnare(time, dest, 0.16);
    }

    // 3. Iconic disco closed/open offbeat hi-hats
    if (barStep % 4 === 2) {
      // Sizzling open hi-hat on the "&" of every beat
      this.playHiHat(time, dest, 0.17, 0.16, 8400);
    } else if (barStep % 2 === 0 || barStep % 4 === 1) {
      this.playHiHat(time, dest, 0.032, barStep % 4 === 0 ? 0.08 : 0.055, 9200);
    }

    // 4. Slappy resonant-filter synth bassline with syncopated octaves
    const bassBar = FUNK_BASS_BARS[bar % FUNK_BASS_BARS.length];
    for (const ev of bassBar) {
      if (ev.step === barStep) {
        this.playFunkSlapBass(
          time,
          dest,
          midiToFreq(ev.midi),
          stepDur * ev.dur * 0.92,
          ev.accent ? 0.28 : 0.21,
          Boolean(ev.accent),
        );
      }
    }

    // 5. Punchy brass / clavinet chord stabs
    const stabCfg = FUNK_STABS[bar % FUNK_STABS.length];
    if (stabCfg.steps.includes(barStep)) {
      this.playFunkStab(time, dest, stabCfg.notes, stepDur * 1.4, 0.13);
    }

    // 6. Upbeat funky lead licks
    for (const lick of FUNK_LICKS) {
      if (lick.step === step) {
        this.playFunkLead(time, dest, midiToFreq(lick.midi), stepDur * lick.dur * 0.9, 0.125);
      }
    }
  }

  // ---------- SYNTHESIZER VOICES ----------

  private playKick(
    time: number,
    dest: AudioNode,
    startHz: number,
    endHz: number,
    dur: number,
    vol: number,
  ): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(endHz, time + 0.065);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endHz * 0.8), time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.01);

    // Subtle punchy click transient
    const click = ctx.createOscillator();
    const cGain = ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(950, time);
    click.frequency.exponentialRampToValueAtTime(140, time + 0.012);
    cGain.gain.setValueAtTime(vol * 0.24, time);
    cGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.015);
    click.connect(cGain);
    cGain.connect(dest);
    click.start(time);
    click.stop(time + 0.018);
  }

  private playGatedSnare(time: number, dest: AudioNode, vol: number): void {
    const ctx = this.ctx!;

    // Snare tonal body
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(215, time);
    body.frequency.exponentialRampToValueAtTime(125, time + 0.09);
    bodyGain.gain.setValueAtTime(vol * 0.72, time);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);
    body.connect(bodyGain);
    bodyGain.connect(dest);
    body.start(time);
    body.stop(time + 0.14);

    // Iconic 80s gated reverb noise tail
    if (this.pinkNoise) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.pinkNoise;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1750, time);
      bp.Q.value = 0.85;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, time);
      nGain.gain.linearRampToValueAtTime(vol * 0.95, time + 0.005);
      // Hold wide, then abruptly gate shut!
      nGain.gain.setValueAtTime(vol * 0.7, time + 0.135);
      nGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.195);

      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(dest);
      noise.start(time, Math.random() * 0.8);
      noise.stop(time + 0.205);
    }
  }

  private playTrapClap(time: number, dest: AudioNode, vol: number): void {
    const ctx = this.ctx!;
    if (!this.whiteNoise) return;

    // 3 micro-staggered bursts + airy tail = crisp layered clap
    const taps = [0, 0.011, 0.022];
    for (let i = 0; i < taps.length; i++) {
      const t = time + taps[i];
      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoise;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1450 + i * 180;
      bp.Q.value = 1.6;

      const g = ctx.createGain();
      const tail = i === taps.length - 1 ? 0.12 : 0.022;
      g.gain.setValueAtTime(vol * (i === taps.length - 1 ? 0.85 : 0.6), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + tail);

      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.start(t, Math.random() * 0.9);
      src.stop(t + tail + 0.01);
    }
  }

  private playHiHat(time: number, dest: AudioNode, dur: number, vol: number, cutoffHz: number): void {
    const ctx = this.ctx!;
    if (!this.whiteNoise) return;

    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoise;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = cutoffHz;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    src.connect(hp);
    hp.connect(g);
    g.connect(dest);
    src.start(time, Math.random() * 1.1);
    src.stop(time + dur + 0.008);
  }

  private playSimmonsTom(time: number, dest: AudioNode, startHz: number, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(startHz * 0.48, time + 0.14);

    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

    osc.connect(g);
    g.connect(dest);
    osc.start(time);
    osc.stop(time + 0.17);
  }

  private playOutrunBass(
    time: number,
    dest: AudioNode,
    freq: number,
    dur: number,
    vol: number,
    accent: number,
  ): void {
    const ctx = this.ctx!;
    const saw = ctx.createOscillator();
    const sub = ctx.createOscillator();
    saw.type = 'sawtooth';
    sub.type = 'square';
    saw.frequency.setValueAtTime(freq, time);
    sub.frequency.setValueAtTime(freq * 0.5, time);

    const subGain = ctx.createGain();
    subGain.gain.value = 0.42;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 3.2;
    lp.frequency.setValueAtTime(420 + 1150 * accent, time);
    lp.frequency.exponentialRampToValueAtTime(240, time + dur * 0.85);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.005);
    env.gain.setValueAtTime(vol * 0.82, time + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    saw.connect(lp);
    sub.connect(subGain);
    subGain.connect(lp);
    lp.connect(env);
    env.connect(dest);

    saw.start(time);
    sub.start(time);
    saw.stop(time + dur + 0.015);
    sub.stop(time + dur + 0.015);
  }

  private playWarmPad(time: number, dest: AudioNode, notes: number[], dur: number, vol: number): void {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.4;
    lp.frequency.setValueAtTime(480, time);
    lp.frequency.linearRampToValueAtTime(1650, time + dur * 0.52);
    lp.frequency.linearRampToValueAtTime(620, time + dur);

    const env = ctx.createGain();
    const perNote = vol / Math.max(1, notes.length * 0.85);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(perNote, time + 0.14);
    env.gain.setValueAtTime(perNote * 0.85, time + dur - 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    lp.connect(env);
    env.connect(dest);

    for (const midi of notes) {
      const f = midiToFreq(midi);
      for (const detune of [-7, 7]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, time);
        osc.detune.setValueAtTime(detune, time);
        osc.connect(lp);
        osc.start(time);
        osc.stop(time + dur + 0.02);
      }
    }
  }

  private playSynthArp(time: number, dest: AudioNode, freq: number, dur: number, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2.4;
    lp.frequency.setValueAtTime(3200, time);
    lp.frequency.exponentialRampToValueAtTime(850, time + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(lp);
    lp.connect(env);
    env.connect(dest);
    if (this.delayNode) {
      env.connect(this.delayNode);
    }

    osc.start(time);
    osc.stop(time + dur + 0.015);
  }

  private playRetroLead(time: number, dest: AudioNode, freq: number, dur: number, vol: number): void {
    const ctx = this.ctx!;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'square';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq, time);
    osc2.detune.setValueAtTime(9, time);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2.2;
    lp.frequency.setValueAtTime(2800, time);
    lp.frequency.exponentialRampToValueAtTime(1400, time + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.016);
    env.gain.setValueAtTime(vol * 0.78, time + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(env);
    env.connect(dest);
    if (this.delayNode) {
      env.connect(this.delayNode);
    }

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.02);
    osc2.stop(time + dur + 0.02);
  }

  /**
   * Iconic Drift Phonk 808 Cowbell: classic dual-square (~1.481 ratio, 540Hz / 800Hz sweet spot)
   * through a sharp resonant bandpass filter!
   */
  private play808Cowbell(time: number, dest: AudioNode, baseFreq: number, dur: number, vol: number): void {
    const ctx = this.ctx!;
    const sq1 = ctx.createOscillator();
    const sq2 = ctx.createOscillator();
    sq1.type = 'square';
    sq2.type = 'square';

    // Classic TR-808 cowbell uses 540Hz & 800Hz (ratio 1.4815)
    sq1.frequency.setValueAtTime(baseFreq, time);
    sq2.frequency.setValueAtTime(baseFreq * 1.4815, time);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(baseFreq * 1.38, time);
    bp.Q.value = 2.8;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.003);
    env.gain.exponentialRampToValueAtTime(vol * 0.28, time + 0.045);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    sq1.connect(bp);
    sq2.connect(bp);
    bp.connect(env);
    env.connect(dest);
    if (this.delayNode) {
      env.connect(this.delayNode);
    }

    sq1.start(time);
    sq2.start(time);
    sq1.stop(time + dur + 0.015);
    sq2.stop(time + dur + 0.015);
  }

  /**
   * Heavy saturated 808 sub-bass with smooth pitch slide
   */
  private playPhonk808(
    time: number,
    dest: AudioNode,
    startFreq: number,
    slideToFreq: number | undefined,
    dur: number,
    vol: number,
  ): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    osc.type = 'sine';
    harm.type = 'triangle';

    // Quick initial punch pitch drop
    osc.frequency.setValueAtTime(startFreq * 1.4, time);
    osc.frequency.exponentialRampToValueAtTime(startFreq, time + 0.025);
    harm.frequency.setValueAtTime(startFreq * 2.0, time);

    if (slideToFreq) {
      osc.frequency.setValueAtTime(startFreq, time + dur * 0.42);
      osc.frequency.exponentialRampToValueAtTime(slideToFreq, time + dur * 0.88);
      harm.frequency.setValueAtTime(startFreq * 2.0, time + dur * 0.42);
      harm.frequency.exponentialRampToValueAtTime(slideToFreq * 2.0, time + dur * 0.88);
    }

    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.25;

    const shaper = ctx.createWaveShaper();
    if (this.satCurveHard) {
      shaper.curve = this.satCurveHard;
    }
    shaper.oversample = 'none';

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(360, time);
    lp.Q.value = 1.1;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.006);
    env.gain.setValueAtTime(vol * 0.88, time + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(shaper);
    harm.connect(harmGain);
    harmGain.connect(shaper);
    shaper.connect(lp);
    lp.connect(env);
    env.connect(dest);

    osc.start(time);
    harm.start(time);
    osc.stop(time + dur + 0.02);
    harm.stop(time + dur + 0.02);
  }

  private playDarkStab(time: number, dest: AudioNode, notes: number[], dur: number, vol: number): void {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, time);
    lp.frequency.exponentialRampToValueAtTime(280, time + dur);

    const env = ctx.createGain();
    const per = vol / notes.length;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(per, time + 0.025);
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

  private playLofiKick(time: number, dest: AudioNode, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(112, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.075);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 440;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);

    osc.connect(lp);
    lp.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + 0.24);
  }

  private playLofiSnare(time: number, dest: AudioNode, vol: number): void {
    const ctx = this.ctx!;

    // Soft woody rim body
    const rim = ctx.createOscillator();
    const rGain = ctx.createGain();
    rim.type = 'triangle';
    rim.frequency.setValueAtTime(440, time);
    rim.frequency.exponentialRampToValueAtTime(210, time + 0.04);
    rGain.gain.setValueAtTime(vol * 0.55, time);
    rGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);
    rim.connect(rGain);
    rGain.connect(dest);
    rim.start(time);
    rim.stop(time + 0.065);

    // Warm brushed snare noise
    if (this.pinkNoise) {
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoise;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1250;
      bp.Q.value = 1.1;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(vol * 0.8, time);
      nGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);

      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(dest);
      src.start(time, Math.random() * 0.9);
      src.stop(time + 0.12);
    }
  }

  private playRhodesChord(time: number, dest: AudioNode, notes: number[], dur: number, vol: number): void {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1950, time);
    lp.frequency.exponentialRampToValueAtTime(920, time + dur);

    const chordGain = ctx.createGain();
    chordGain.gain.value = 1.0;
    lp.connect(chordGain);
    chordGain.connect(dest);

    const perNote = vol / Math.max(1, notes.length * 0.72);
    notes.forEach((midi, idx) => {
      // Organic keyboard roll (14ms per finger)
      const noteTime = time + idx * 0.014;
      const f = midiToFreq(midi);

      // Warm sine/triangle chorus body
      const body1 = ctx.createOscillator();
      const body2 = ctx.createOscillator();
      body1.type = 'sine';
      body2.type = 'triangle';
      body1.frequency.setValueAtTime(f, noteTime);
      body2.frequency.setValueAtTime(f, noteTime);
      body2.detune.setValueAtTime(5.5, noteTime);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, noteTime);
      env.gain.linearRampToValueAtTime(perNote, noteTime + 0.015);
      env.gain.exponentialRampToValueAtTime(perNote * 0.45, noteTime + dur * 0.45);
      env.gain.exponentialRampToValueAtTime(0.0001, noteTime + dur);

      const b2Gain = ctx.createGain();
      b2Gain.gain.value = 0.25;

      body1.connect(env);
      body2.connect(b2Gain);
      b2Gain.connect(env);
      env.connect(lp);

      body1.start(noteTime);
      body2.start(noteTime);
      body1.stop(noteTime + dur + 0.02);
      body2.stop(noteTime + dur + 0.02);

      // Subtle glassy electric piano tine ping
      const tine = ctx.createOscillator();
      const tEnv = ctx.createGain();
      tine.type = 'sine';
      tine.frequency.setValueAtTime(f * 3, noteTime);
      tEnv.gain.setValueAtTime(perNote * 0.22, noteTime);
      tEnv.gain.exponentialRampToValueAtTime(0.0001, noteTime + 0.11);
      tine.connect(tEnv);
      tEnv.connect(lp);
      tine.start(noteTime);
      tine.stop(noteTime + 0.12);
    });
  }

  private playLofiBass(time: number, dest: AudioNode, freq: number, dur: number, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq, time);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.012);
    env.gain.setValueAtTime(vol * 0.78, time + dur * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(lp);
    osc2.connect(lp);
    lp.connect(env);
    env.connect(dest);

    osc.start(time);
    osc2.start(time);
    osc.stop(time + dur + 0.02);
    osc2.stop(time + dur + 0.02);
  }

  private playDreamBell(time: number, dest: AudioNode, freq: number, dur: number, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    osc.type = 'sine';
    overtone.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    overtone.frequency.setValueAtTime(freq * 2.0, time);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(vol * 0.24, time);
    overGain.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.18, dur * 0.5));

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(env);
    overtone.connect(overGain);
    overGain.connect(dest);
    env.connect(dest);
    if (this.delayNode) {
      env.connect(this.delayNode);
    }

    osc.start(time);
    overtone.start(time);
    osc.stop(time + dur + 0.02);
    overtone.stop(time + dur + 0.02);
  }

  private playFunkSlapBass(
    time: number,
    dest: AudioNode,
    freq: number,
    dur: number,
    vol: number,
    accent: boolean,
  ): void {
    const ctx = this.ctx!;
    const saw = ctx.createOscillator();
    const sq = ctx.createOscillator();
    saw.type = 'sawtooth';
    sq.type = 'square';
    saw.frequency.setValueAtTime(freq, time);
    sq.frequency.setValueAtTime(freq, time);
    sq.detune.setValueAtTime(-5, time);

    const shaper = ctx.createWaveShaper();
    if (this.satCurveSoft) {
      shaper.curve = this.satCurveSoft;
    }

    // Resonant envelope filter ("bwow" slap funk!)
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = accent ? 6.2 : 3.8;
    lp.frequency.setValueAtTime(accent ? 2350 : 1250, time);
    lp.frequency.exponentialRampToValueAtTime(240, time + Math.min(0.15, dur));

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.004);
    env.gain.setValueAtTime(vol * 0.72, time + dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    saw.connect(shaper);
    sq.connect(shaper);
    shaper.connect(lp);
    lp.connect(env);
    env.connect(dest);

    saw.start(time);
    sq.start(time);
    saw.stop(time + dur + 0.015);
    sq.stop(time + dur + 0.015);
  }

  private playFunkStab(time: number, dest: AudioNode, notes: number[], dur: number, vol: number): void {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2.6;
    lp.frequency.setValueAtTime(3200, time);
    lp.frequency.exponentialRampToValueAtTime(720, time + dur);

    const env = ctx.createGain();
    const per = vol / Math.max(1, notes.length * 0.8);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(per, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    lp.connect(env);
    env.connect(dest);

    for (const m of notes) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToFreq(m), time);
      osc.connect(lp);
      osc.start(time);
      osc.stop(time + dur + 0.015);
    }
  }

  private playFunkLead(time: number, dest: AudioNode, freq: number, dur: number, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    // Funky little pitch scoop into the note
    osc.frequency.setValueAtTime(freq * 0.955, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.025);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(2400, time);
    bp.frequency.exponentialRampToValueAtTime(1100, time + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.008);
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

  // ---------- 5-BAND REAL-TIME EQUALIZER ----------

  private sampleEqBands(): number[] {
    if (this.muted || this.currentStationId === 'off') {
      for (let i = 0; i < 5; i++) {
        this.eqBands[i] *= 0.72;
        if (this.eqBands[i] < 0.01) this.eqBands[i] = 0;
      }
      return [...this.eqBands];
    }

    // Real FFT analysis when Web Audio is running
    if (this.ctx && this.ctx.state === 'running' && this.analyser && this.freqBins && this.isPlaying) {
      this.analyser.getByteFrequencyData(this.freqBins);

      // 5 logarithmic perceptual bands from 128 FFT bins
      const ranges: ReadonlyArray<readonly [number, number, number]> = [
        [1, 2, 1.05],   // Sub / Kick
        [3, 5, 1.12],   // Bass
        [6, 12, 1.25],  // Mids / Chords
        [13, 25, 1.45], // High-mids / Lead / Cowbell
        [26, 52, 1.75], // Air / Hats
      ];

      for (let b = 0; b < 5; b++) {
        const [start, end, boost] = ranges[b];
        let sum = 0;
        let count = 0;
        for (let i = start; i <= end && i < this.freqBins.length; i++) {
          sum += this.freqBins[i];
          count++;
        }
        const avg = count > 0 ? sum / (count * 255) : 0;
        const shaped = Math.min(1, Math.pow(avg * boost, 0.85));
        this.eqBands[b] = this.eqBands[b] * 0.42 + shaped * 0.58;
      }
      return [...this.eqBands];
    }

    // Beat-reactive synthesized fallback when AudioContext is suspended / before gesture
    const meta = getStationMeta(this.currentStationId);
    const t = performance.now() * 0.001;
    const beatHz = (meta.bpm || 118) / 60;
    const beatPhase = (t * beatHz) % 1;
    const kickPulse = Math.pow(Math.max(0, 1 - beatPhase * 2.4), 2);
    const offbeatPulse = Math.pow(Math.max(0, 1 - ((beatPhase + 0.5) % 1) * 3.0), 2);

    const targets = [
      0.16 + kickPulse * 0.62,
      0.18 + Math.abs(Math.sin(t * beatHz * Math.PI)) * 0.52,
      0.14 + (0.5 + 0.5 * Math.sin(t * 3.7)) * 0.46,
      0.12 + offbeatPulse * 0.55 + Math.abs(Math.sin(t * 5.3)) * 0.18,
      0.10 + offbeatPulse * 0.48 + Math.abs(Math.cos(t * 7.1)) * 0.22,
    ];
    for (let i = 0; i < 5; i++) {
      this.eqBands[i] = this.eqBands[i] * 0.55 + Math.min(1, targets[i]) * 0.45;
    }
    return [...this.eqBands];
  }
}
