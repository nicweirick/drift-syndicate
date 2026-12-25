export const WORLD_HALF_SIZE = 420;
export const ROUNDABOUT_CENTER = { x: 0, z: 0 } as const;

export type DistrictId = 'downtown' | 'sakura' | 'coastal' | 'docks';
export type PowerUpType = 'nitro' | 'magnet' | 'shield' | 'heatClear' | 'doubleCash';
export type RadioStationId = 'synthwave' | 'phonk' | 'lofi' | 'funk' | 'off';
export type MissionType =
  | 'drift'
  | 'courier'
  | 'smash'
  | 'getaway'
  | 'touge'
  | 'turf'
  | 'race'
  | 'stunt'
  | 'chain';
export type CarBodyStyle =
  | 'jdm'
  | 'hatch'
  | 'mini_sc'
  | 'muscle'
  | 'tuner'
  | 'super'
  | 'boss'
  | 'retro'
  | 'truck'
  | 'gt'
  | 'hyper';
export type SmokeStyle =
  | 'classic'
  | 'iridescent'
  | 'golden'
  | 'sakura'
  | 'cyber'
  | 'inferno';
export type TimeOfDay = 'day' | 'sunset' | 'night' | 'auto';
export type DriftStyle = 'tight' | 'balanced' | 'loose' | 'pro';
export type CameraMode = 'isometric' | 'chase';
export type SpoilerStyle = 'stock' | 'ducktail' | 'gt' | 'twin';
export type UnderglowColor =
  | 'none'
  | 'cyan'
  | 'pink'
  | 'lime'
  | 'gold'
  | 'violet'
  | 'crimson';
export type CarUpgradeKey = 'engine' | 'driftKit' | 'nitro' | 'armor';
export type MedalTier = 'none' | 'bronze' | 'silver' | 'gold' | 'ace';
export type DailyGoalKind =
  | 'drift_cash'
  | 'smash_props'
  | 'jump_ramp'
  | 'complete_mission'
  | 'sky_rings'
  | 'wall_tap'
  | 'collect_bullion';

export interface DailyGoal {
  id: string;
  title: string;
  kind: DailyGoalKind;
  target: number;
  progress: number;
  reward: number;
  completed: boolean;
}

export interface DailyPostcardState {
  dateKey: string;
  streak: number;
  postcardId: string;
  postcardTitle: string;
  postcardDistrict: DistrictId;
  goals: DailyGoal[];
  bonusClaimed: boolean;
  bonusReward: number;
  collectedPostcards: string[];
}

export interface GhostFrame {
  t: number;
  x: number;
  z: number;
  h: number;
}

export interface TestDriveState {
  active: boolean;
  carId: string | null;
  carName: string | null;
  timeRemaining: number;
  usedThisSession: string[];
  /** Per-car 60-minute Test Drive cooldown expiration timestamps (epoch ms, persisted in localStorage). */
  cooldowns?: Record<string, number>;
}

export interface StoryChapter {
  id: number;
  roman: string;
  title: string;
  subtitle: string;
  fixer: string;
  reward: number;
  missionIds: string[];
}

export interface CarUpgrades {
  engine: number;
  driftKit: number;
  nitro: number;
  armor: number;
}

export interface CarCustomization {
  spoiler: SpoilerStyle;
  underglow: UnderglowColor;
  smokeStyle: SmokeStyle;
}

export interface JumpRamp {
  id: string;
  name: string;
  x: number;
  z: number;
  heading: number;
  width: number;
  length: number;
  launchAngleDeg: number;
  minSpeed: number;
}

export interface TrafficObstacle {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  radius: number;
}

export interface RivalHudMarker {
  id: string;
  name: string;
  color: string;
  x: number;
  z: number;
  heading: number;
}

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
    /** When true, layers a crisp RPM-tracked Roots supercharger whine onto the engine SFX. */
    supercharged?: boolean;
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
  y: number;
  vx: number;
  vz: number;
  vy: number;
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
  isAirborne: boolean;
  airTime: number;
  airPitch: number;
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
  racePosition?: number;
  raceTotal?: number;
  stageText?: string;
  splitDeltaSec?: number | null;
  chapterNumber?: number;
  difficulty?: 1 | 2 | 3;
  ghostActive?: boolean;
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

export interface MissionRecord {
  bestTimeSec?: number;
  bestScore?: number;
  completions: number;
  medal?: MedalTier;
}

export interface SaveData {
  cash: number;
  totalEarned: number;
  bestDrift: number;
  unlockedCars: string[];
  selectedCarId: string;
  carColors: Record<string, string>;
  completedMissions: string[];
  carUpgrades: Record<string, CarUpgrades>;
  carCustom: Record<string, CarCustomization>;
  unlockedSmokes: SmokeStyle[];
  unlockedSpoilers: SpoilerStyle[];
  unlockedUnderglows: UnderglowColor[];
  longestJumpMeters: number;
  totalJumps: number;
  copsEvaded: number;
  propsSmashed: number;
  racesWon: number;
  missionRecords: Record<string, MissionRecord>;
  dailyPostcard: DailyPostcardState;
  claimedChapters: number[];
  totalTakedowns: number;
  totalWallTaps: number;
  totalTransitions: number;
  skyRingsCleared: number;
}

export interface GameSettings {
  autoGasSpeed: number;
  autoStartMissions: boolean;
  steeringSensitivity: number;
  timeOfDay: TimeOfDay;
  driftStyle: DriftStyle;
  cameraMode: CameraMode;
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
  safehouse?: { x: number; z: number; unlocked: boolean } | null;
  cops: Array<{ x: number; z: number; heading: number }>;
  rivals?: RivalHudMarker[];
  ramps?: Array<{ x: number; z: number }>;
  traffic?: Array<{ x: number; z: number }>;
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
  testDrive?: TestDriveState;
  dailyPostcard?: DailyPostcardState;
  nextStoryMission?: { id: string; title: string; chapterLabel: string } | null;
}

export const PAINT_SWATCHES: string[] = [
  '#2463a8', // Riviera Cobalt
  '#f5ecd9', // Racing Cream
  '#c84b31', // Terracotta Red
  '#3caea3', // Mediterranean Mint
  '#f2c14e', // Lemon Zest
  '#5c4033', // Espresso Bronze
  '#c94c7c', // Bougainvillea Rose
  '#1d2d44', // Midnight Navy
];

export const UPGRADE_PRICES: number[] = [400, 900, 1800];

export const SPOILER_PRICES: Record<SpoilerStyle, number> = {
  stock: 0,
  ducktail: 350,
  gt: 750,
  twin: 1200,
};

export const UNDERGLOW_PRICES: Record<UnderglowColor, number> = {
  none: 0,
  cyan: 300,
  pink: 300,
  lime: 350,
  gold: 500,
  violet: 400,
  crimson: 400,
};

export const SMOKE_PRICES: Record<SmokeStyle, number> = {
  classic: 0,
  iridescent: 0,
  sakura: 450,
  cyber: 600,
  inferno: 750,
  golden: 1100,
};

export const UNDERGLOW_HEX: Record<UnderglowColor, string | null> = {
  none: null,
  cyan: '#00e5ff',
  pink: '#ff2e97',
  lime: '#7ae582',
  gold: '#ffd23f',
  violet: '#a855f7',
  crimson: '#ff3b5c',
};
