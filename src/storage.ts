import type {
  CameraMode,
  CarCustomization,
  CarUpgrades,
  DriftStyle,
  GameSettings,
  MissionRecord,
  SaveData,
  SmokeStyle,
  SpoilerStyle,
  TimeOfDay,
  UnderglowColor,
} from './types';
import {
  CARS,
  DEFAULT_CAR_ID,
  DEFAULT_CAR_UPGRADES,
  getDefaultCarCustomization,
  getDefaultUnlockedCarIds,
} from './data/cars';

const STORAGE_KEY = 'drift_syndicate_save_v1';
const SETTINGS_STORAGE_KEY = 'drift_syndicate_settings_v1';

const VALID_TIME_OF_DAY = new Set<TimeOfDay>(['day', 'sunset', 'night', 'auto']);
const VALID_DRIFT_STYLE = new Set<DriftStyle>(['tight', 'balanced', 'loose']);
const VALID_CAMERA_MODE = new Set<CameraMode>(['isometric', 'chase']);
const VALID_SPOILERS = new Set<SpoilerStyle>(['stock', 'ducktail', 'gt', 'twin']);
const VALID_UNDERGLOWS = new Set<UnderglowColor>([
  'none',
  'cyan',
  'pink',
  'lime',
  'gold',
  'violet',
  'crimson',
]);
const VALID_SMOKES = new Set<SmokeStyle>([
  'classic',
  'iridescent',
  'golden',
  'sakura',
  'cyber',
  'inferno',
]);

export interface NpcBenchmarkEntry {
  name: string;
  tag: string;
  value: number;
}

export interface NpcMissionBenchmark {
  name: string;
  bestTimeSec?: number;
  bestScore?: number;
}

export const NPC_LEADERBOARD_BENCHMARKS: {
  bestDrift: NpcBenchmarkEntry[];
  longestJump: NpcBenchmarkEntry[];
  totalEarned: NpcBenchmarkEntry[];
  missions: Record<string, NpcMissionBenchmark[]>;
} = {
  bestDrift: [
    { name: 'THE BOSS', tag: 'Syndicate Apex', value: 6400 },
    { name: 'SORA', tag: 'Piazza Trevi', value: 4200 },
    { name: 'LUNA', tag: 'Amalfi Corniche', value: 2800 },
    { name: 'VEX', tag: 'Villa Quarter', value: 1650 },
    { name: 'MARCO', tag: 'Porto Vecchio', value: 950 },
  ],
  longestJump: [
    { name: 'MARCO', tag: 'Dune Bruiser', value: 58 },
    { name: 'THE BOSS', tag: 'Phantom V12', value: 49 },
    { name: 'LUNA', tag: 'Amalfi Pier', value: 38 },
    { name: 'VEX', tag: 'Kuro GT-40', value: 29 },
    { name: 'SORA', tag: 'Kitsune S15', value: 21 },
  ],
  totalEarned: [
    { name: 'THE BOSS', tag: 'Riviera Syndicate', value: 42000 },
    { name: 'SORA', tag: 'Piazza Trevi', value: 22500 },
    { name: 'LUNA', tag: 'Amalfi Corniche', value: 14000 },
    { name: 'VEX', tag: 'Villa Quarter', value: 7800 },
    { name: 'MARCO', tag: 'Porto Vecchio', value: 3600 },
  ],
  missions: {
    'sakura-drift': [
      { name: 'SORA', bestTimeSec: 21.4, bestScore: 1850 },
      { name: 'THE BOSS', bestTimeSec: 17.8, bestScore: 2400 },
    ],
    'midnight-courier': [
      { name: 'VEX', bestTimeSec: 34.2 },
      { name: 'LUNA', bestTimeSec: 39.5 },
    ],
    coneageddon: [
      { name: 'RICKY', bestTimeSec: 22.8, bestScore: 15 },
      { name: 'MARCO', bestTimeSec: 28.4, bestScore: 15 },
    ],
    'dockside-heist': [
      { name: 'MARCO', bestTimeSec: 38.6 },
      { name: 'THE BOSS', bestTimeSec: 31.2 },
    ],
    'coastal-touge': [
      { name: 'LUNA', bestTimeSec: 36.4, bestScore: 1100 },
      { name: 'SORA', bestTimeSec: 41.0, bestScore: 850 },
    ],
    'syndicate-turf': [
      { name: 'THE BOSS', bestTimeSec: 52.5 },
      { name: 'VEX', bestTimeSec: 63.1 },
    ],
    'neon-duel': [
      { name: 'VEX', bestTimeSec: 42.8 },
      { name: 'SORA', bestTimeSec: 46.2 },
    ],
    'harbor-stunts': [
      { name: 'MARCO', bestTimeSec: 35.9, bestScore: 44 },
      { name: 'LUNA', bestTimeSec: 43.2, bestScore: 33 },
    ],
    'syndicate-rampage': [
      { name: 'THE BOSS', bestTimeSec: 64.0 },
      { name: 'MARCO', bestTimeSec: 76.5 },
    ],
    'midnight-gp': [
      { name: 'THE BOSS', bestTimeSec: 56.4 },
      { name: 'SORA', bestTimeSec: 61.2 },
      { name: 'LUNA', bestTimeSec: 65.8 },
    ],
  },
};

export const DEFAULT_SETTINGS: GameSettings = {
  autoGasSpeed: 0.62,
  autoStartMissions: true,
  steeringSensitivity: 1.0,
  timeOfDay: 'day',
  driftStyle: 'balanced',
  cameraMode: 'isometric',
};

function clampSetting(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function clampInt(value: unknown, min: number, max: number, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

export function sanitizeSettings(raw: Partial<GameSettings> | null | undefined): GameSettings {
  const timeOfDay: TimeOfDay =
    raw?.timeOfDay && VALID_TIME_OF_DAY.has(raw.timeOfDay)
      ? raw.timeOfDay
      : DEFAULT_SETTINGS.timeOfDay;

  const driftStyle: DriftStyle =
    raw?.driftStyle && VALID_DRIFT_STYLE.has(raw.driftStyle)
      ? raw.driftStyle
      : DEFAULT_SETTINGS.driftStyle;

  const cameraMode: CameraMode =
    raw?.cameraMode && VALID_CAMERA_MODE.has(raw.cameraMode)
      ? raw.cameraMode
      : DEFAULT_SETTINGS.cameraMode;

  return {
    autoGasSpeed: clampSetting(
      typeof raw?.autoGasSpeed === 'number' ? raw.autoGasSpeed : DEFAULT_SETTINGS.autoGasSpeed,
      0.35,
      1.0,
      DEFAULT_SETTINGS.autoGasSpeed
    ),
    autoStartMissions:
      typeof raw?.autoStartMissions === 'boolean'
        ? raw.autoStartMissions
        : DEFAULT_SETTINGS.autoStartMissions,
    steeringSensitivity: clampSetting(
      typeof raw?.steeringSensitivity === 'number'
        ? raw.steeringSensitivity
        : DEFAULT_SETTINGS.steeringSensitivity,
      0.6,
      1.4,
      DEFAULT_SETTINGS.steeringSensitivity
    ),
    timeOfDay,
    driftStyle,
    cameraMode,
  };
}

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return sanitizeSettings(parsed);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    const clean = sanitizeSettings(settings);
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

export function createDefaultSave(): SaveData {
  const carColors: Record<string, string> = {};
  const carUpgrades: Record<string, CarUpgrades> = {};
  const carCustom: Record<string, CarCustomization> = {};

  for (const car of CARS) {
    carColors[car.id] = car.defaultColor;
    carUpgrades[car.id] = { ...DEFAULT_CAR_UPGRADES };
    carCustom[car.id] = getDefaultCarCustomization(car);
  }

  return {
    cash: 0,
    totalEarned: 0,
    bestDrift: 0,
    unlockedCars: getDefaultUnlockedCarIds(),
    selectedCarId: DEFAULT_CAR_ID,
    carColors,
    completedMissions: [],
    carUpgrades,
    carCustom,
    unlockedSmokes: ['classic', 'iridescent'],
    unlockedSpoilers: ['stock'],
    unlockedUnderglows: ['none'],
    longestJumpMeters: 0,
    totalJumps: 0,
    copsEvaded: 0,
    propsSmashed: 0,
    racesWon: 0,
    missionRecords: {},
  };
}

export function loadSave(): SaveData {
  const defaults = createDefaultSave();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;

    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const validCarIds = new Set(CARS.map((c) => c.id));

    const unlockedSet = new Set<string>(defaults.unlockedCars);
    if (Array.isArray(parsed.unlockedCars)) {
      for (const id of parsed.unlockedCars) {
        if (typeof id === 'string' && validCarIds.has(id)) {
          unlockedSet.add(id);
        }
      }
    }

    const selectedCarId =
      typeof parsed.selectedCarId === 'string' && unlockedSet.has(parsed.selectedCarId)
        ? parsed.selectedCarId
        : defaults.selectedCarId;

    const carColors: Record<string, string> = { ...defaults.carColors };
    if (parsed.carColors && typeof parsed.carColors === 'object') {
      for (const [id, color] of Object.entries(parsed.carColors)) {
        if (validCarIds.has(id) && typeof color === 'string' && color.startsWith('#')) {
          const lower = color.toLowerCase();
          if (id === 'kitsune-s15' && lower === '#f5f7fa') {
            carColors[id] = defaults.carColors[id];
          } else if (id === 'pocket-rocket' && (lower === '#ffd23f' || lower === '#f2c14e')) {
            carColors[id] = defaults.carColors[id];
          } else {
            carColors[id] = color;
          }
        }
      }
    }

    const carUpgrades: Record<string, CarUpgrades> = { ...defaults.carUpgrades };
    if (parsed.carUpgrades && typeof parsed.carUpgrades === 'object') {
      for (const [id, upg] of Object.entries(parsed.carUpgrades)) {
        if (validCarIds.has(id) && upg && typeof upg === 'object') {
          carUpgrades[id] = {
            engine: clampInt(upg.engine, 0, 3, 0),
            driftKit: clampInt(upg.driftKit, 0, 3, 0),
            nitro: clampInt(upg.nitro, 0, 3, 0),
            armor: clampInt(upg.armor, 0, 3, 0),
          };
        }
      }
    }

    const carCustom: Record<string, CarCustomization> = { ...defaults.carCustom };
    if (parsed.carCustom && typeof parsed.carCustom === 'object') {
      for (const [id, cust] of Object.entries(parsed.carCustom)) {
        if (validCarIds.has(id) && cust && typeof cust === 'object') {
          const fallback = defaults.carCustom[id];
          carCustom[id] = {
            spoiler: VALID_SPOILERS.has(cust.spoiler) ? cust.spoiler : fallback.spoiler,
            underglow: VALID_UNDERGLOWS.has(cust.underglow)
              ? cust.underglow
              : fallback.underglow,
            smokeStyle: VALID_SMOKES.has(cust.smokeStyle)
              ? cust.smokeStyle
              : fallback.smokeStyle,
          };
        }
      }
    }

    const unlockedSmokesSet = new Set<SmokeStyle>(defaults.unlockedSmokes);
    if (Array.isArray(parsed.unlockedSmokes)) {
      for (const s of parsed.unlockedSmokes) {
        if (VALID_SMOKES.has(s)) unlockedSmokesSet.add(s);
      }
    }
    for (const car of CARS) {
      if (unlockedSet.has(car.id)) {
        unlockedSmokesSet.add(car.tuning.smokeStyle);
      }
    }

    const unlockedSpoilersSet = new Set<SpoilerStyle>(defaults.unlockedSpoilers);
    if (Array.isArray(parsed.unlockedSpoilers)) {
      for (const s of parsed.unlockedSpoilers) {
        if (VALID_SPOILERS.has(s)) unlockedSpoilersSet.add(s);
      }
    }

    const unlockedUnderglowsSet = new Set<UnderglowColor>(defaults.unlockedUnderglows);
    if (Array.isArray(parsed.unlockedUnderglows)) {
      for (const u of parsed.unlockedUnderglows) {
        if (VALID_UNDERGLOWS.has(u)) unlockedUnderglowsSet.add(u);
      }
    }

    const completedMissions = Array.isArray(parsed.completedMissions)
      ? Array.from(
          new Set(parsed.completedMissions.filter((m): m is string => typeof m === 'string'))
        )
      : [];

    const missionRecords: Record<string, MissionRecord> = {};
    if (parsed.missionRecords && typeof parsed.missionRecords === 'object') {
      for (const [missionId, rec] of Object.entries(parsed.missionRecords)) {
        if (typeof missionId === 'string' && rec && typeof rec === 'object') {
          const cleanRec: MissionRecord = {
            completions: clampInt(rec.completions, 0, 999999, 0),
          };
          if (typeof rec.bestTimeSec === 'number' && Number.isFinite(rec.bestTimeSec) && rec.bestTimeSec > 0) {
            cleanRec.bestTimeSec = Number(rec.bestTimeSec.toFixed(2));
          }
          if (typeof rec.bestScore === 'number' && Number.isFinite(rec.bestScore) && rec.bestScore > 0) {
            cleanRec.bestScore = Math.round(rec.bestScore);
          }
          missionRecords[missionId] = cleanRec;
        }
      }
    }

    return {
      cash: clampInt(parsed.cash, 0, 999_999_999, 0),
      totalEarned: clampInt(parsed.totalEarned, 0, 999_999_999, 0),
      bestDrift: clampInt(parsed.bestDrift, 0, 999_999_999, 0),
      unlockedCars: Array.from(unlockedSet),
      selectedCarId,
      carColors,
      completedMissions,
      carUpgrades,
      carCustom,
      unlockedSmokes: Array.from(unlockedSmokesSet),
      unlockedSpoilers: Array.from(unlockedSpoilersSet),
      unlockedUnderglows: Array.from(unlockedUnderglowsSet),
      longestJumpMeters:
        typeof parsed.longestJumpMeters === 'number' && Number.isFinite(parsed.longestJumpMeters)
          ? Math.max(0, Number(parsed.longestJumpMeters.toFixed(1)))
          : 0,
      totalJumps: clampInt(parsed.totalJumps, 0, 999_999, 0),
      copsEvaded: clampInt(parsed.copsEvaded, 0, 999_999, 0),
      propsSmashed: clampInt(parsed.propsSmashed, 0, 999_999, 0),
      racesWon: clampInt(parsed.racesWon, 0, 999_999, 0),
      missionRecords,
    };
  } catch {
    return defaults;
  }
}

export function saveProgress(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

export function resetSave(): SaveData {
  const fresh = createDefaultSave();
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
  saveProgress(fresh);
  return fresh;
}
