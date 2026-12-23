export const WORLD_HALF_SIZE = 420;
export const ROUNDABOUT_CENTER = { x: 180, z: -180 } as const;

export type DistrictId = 'downtown' | 'sakura' | 'coastal' | 'docks';
export type PowerUpType = 'nitro' | 'magnet' | 'shield' | 'heatClear' | 'doubleCash';
export type RadioStationId = 'synthwave' | 'phonk' | 'lofi' | 'funk' | 'off';
export type MissionType = 'drift' | 'courier' | 'smash' | 'getaway' | 'touge' | 'turf';
export type CarBodyStyle = 'jdm' | 'hatch' | 'muscle' | 'tuner' | 'super' | 'boss';
export type SmokeStyle = 'classic' | 'iridescent' | 'golden';

export interface CarSpec {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  defaultUnlocked: boolean;
  bodyStyle: CarBodyStyle;
  defaultColor: string;
  accentColor: string;
  stats: {
    speed: number;
    drift: number;
    handling: number;
    armor: number;
  };
  tuning: {
    maxSpeed: number;
    accel: number;
    turnRate: number;
    driftGrip: number;
    driftBoost: number;
    nitroPower: number;
    mass: number;
    enginePitch: number;
    driftScoreMult: number;
    smokeStyle: SmokeStyle;
  };
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  tag?: string;
}

export interface InputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
  nitro: boolean;
  /** Optional continuous analog steering (-1 = full right .. +1 = full left). */
  steerAxis?: number;
  /** Optional desired world heading in radians (0 = +Z, +PI/2 = +X) from 360° screen-space thumbstick. */
  targetHeading?: number | null;
  /** Optional virtual thumbstick deflection magnitude (0..1). */
  stickMagnitude?: number;
  /** Optional cruise throttle scale (0..1, default 1.0; used by configurable Auto-Gas speed). */
  throttleScale?: number;
}

export interface VehicleState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  angularVel: number;
  speed: number;
  speedKmh: number;
  forwardSpeed: number;
  lateralSpeed: number;
  steerAngle: number;
  driftAngleDeg: number;
  isDrifting: boolean;
  driftDuration: number;
  driftCash: number;
  driftMultiplier: number;
  driftRingProgress: number;
  driftComboTimer: number;
  inDriftZone: boolean;
  nitro: number;
  maxNitro: number;
  isBoosting: boolean;
  pitch: number;
  roll: number;
  wheelSpin: number;
}

export interface SpeechBubbleData {
  id: string;
  text: string;
  x: number;
  y: number;
  z: number;
  opacity: number;
}

export interface FloatingPopupData {
  id: string;
  text: string;
  x: number;
  y: number;
  z: number;
  color: string;
  scale?: number;
  age: number;
  duration: number;
}

export interface MissionHudState {
  active: boolean;
  id?: string;
  title?: string;
  subtitle?: string;
  fixerQuote?: string;
  type?: MissionType;
  progressText?: string;
  progressRatio?: number;
  timeRemaining?: number;
  reward?: number;
  targetPoint?: { x: number; z: number } | null;
  targetKind?: 'checkpoint' | 'safehouse' | 'drift-zone' | null;
  nearestBeacon?: {
    id: string;
    title: string;
    reward: number;
    dist: number;
    x: number;
    z: number;
  } | null;
}

export interface RadioState {
  stationId: RadioStationId;
  name: string;
  freq: string;
  genre: string;
  accentColor: string;
  muted: boolean;
  eqBands: number[];
}

export interface ActiveBuffs {
  magnet: number;
  shield: number;
  doubleCash: number;
}

export interface PoliceHudState {
  wantedStars: number;
  heatProgress: number;
  evading: boolean;
  evadeProgress: number;
  bustedProgress: number;
  activeCops: number;
  closestCopDist: number;
}

export interface SaveData {
  cash: number;
  totalEarned: number;
  bestDrift: number;
  unlockedCars: string[];
  selectedCarId: string;
  carColors: Record<string, string>;
  completedMissions: string[];
}

export interface GameSettings {
  autoGasSpeed: number;
  autoStartMissions: boolean;
  steeringSensitivity: number;
}

export interface OutcomeModalState {
  kind: 'failed' | 'busted';
  title: string;
  subtitle: string;
  canRetryMission: boolean;
  missionTitle?: string;
}

export interface MinimapRoad {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
}

export interface MinimapRoundabout {
  x: number;
  z: number;
  innerR: number;
  outerR: number;
}

export interface MinimapWater {
  x: number;
  z: number;
  w: number;
  h: number;
}

export interface MinimapData {
  roads: MinimapRoad[];
  roundabouts: MinimapRoundabout[];
  waterZones: MinimapWater[];
  player: { x: number; z: number; heading: number };
  beacons: Array<{ x: number; z: number; color: string; completed: boolean }>;
  activeTarget: { x: number; z: number; label?: string } | null;
  zoneRing?: { x: number; z: number; radius: number; color: string } | null;
  cops: Array<{ x: number; z: number; heading: number }>;
  collectibles: Array<{ x: number; z: number; kind: 'cash' | 'powerup'; color: string }>;
}

export interface HudSnapshot {
  vehicle: VehicleState;
  cash: number;
  sessionCash: number;
  bestDrift: number;
  district: DistrictId;
  districtLabel: string;
  mission: MissionHudState;
  police: PoliceHudState;
  radio: RadioState;
  buffs: ActiveBuffs;
  activeCarName: string;
  minimap: MinimapData;
  speechBubbles: SpeechBubbleData[];
  popups: FloatingPopupData[];
  nearbyMissionPrompt: string | null;
}

export const PAINT_SWATCHES: string[] = [
  '#f5f7fa', // Pearl White
  '#ff6b9d', // Sakura Pink
  '#00d9ff', // Cyber Cyan
  '#ffd23f', // Taxi Yellow
  '#e63946', // Crimson Red
  '#7ae582', // Acid Lime
  '#8338ec', // Outrun Purple
  '#232733', // Midnight Carbon
];
