import type {
  CameraMode,
  CarCustomization,
  CarUpgrades,
  DailyGoal,
  DailyGoalKind,
  DailyPostcardState,
  DistrictId,
  DriftStyle,
  GameSettings,
  GhostFrame,
  MedalTier,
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
const GHOST_STORAGE_PREFIX = 'drift_syndicate_ghost_';
const MAX_GHOST_FRAMES = 750;

const VALID_TIME_OF_DAY = new Set<TimeOfDay>(['day', 'sunset', 'night', 'auto']);
const VALID_DRIFT_STYLE = new Set<DriftStyle>(['tight', 'balanced', 'loose', 'pro']);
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
const VALID_MEDALS = new Set<MedalTier>(['none', 'bronze', 'silver', 'gold', 'ace']);
const VALID_DISTRICTS = new Set<DistrictId>(['downtown', 'sakura', 'coastal', 'docks']);
const VALID_DAILY_KINDS = new Set<DailyGoalKind>([
  'drift_cash',
  'smash_props',
  'jump_ramp',
  'complete_mission',
  'sky_rings',
  'wall_tap',
  'collect_bullion',
]);

export interface PostcardTemplate {
  id: string;
  title: string;
  district: DistrictId;
}

export const RIVIERA_POSTCARDS: PostcardTemplate[] = [
  { id: 'trevi-sun', title: 'Greetings from Piazza Trevi', district: 'sakura' },
  { id: 'amalfi-breeze', title: 'Sunset on Amalfi Corniche', district: 'coastal' },
  { id: 'villa-aperitivo', title: 'Aperitivo in Villa Quarter', district: 'downtown' },
  { id: 'porto-gold', title: 'Golden Hour at Porto Vecchio', district: 'docks' },
  { id: 'dolce-derapata', title: 'La Dolce Derapata', district: 'sakura' },
  { id: 'corniche-lighthouse', title: 'Lighthouse & Sea Spray', district: 'coastal' },
  { id: 'campanile-espresso', title: 'Espresso & Tire Smoke', district: 'downtown' },
  { id: 'turin-69', title: 'Bullion Run — Riviera ’69', district: 'docks' },
];

interface DailyGoalTemplate {
  kind: DailyGoalKind;
  title: string;
  target: number;
  reward: number;
}

const DAILY_GOAL_POOL: DailyGoalTemplate[] = [
  { kind: 'drift_cash', title: 'Bank $800 in drift cash', target: 800, reward: 250 },
  { kind: 'smash_props', title: 'Smash 10 hay bales or cones', target: 10, reward: 250 },
  { kind: 'jump_ramp', title: 'Land 2 stunt ramp jumps', target: 2, reward: 250 },
  { kind: 'collect_bullion', title: 'Grab 6 street bullion stacks', target: 6, reward: 250 },
  { kind: 'sky_rings', title: 'Fly through 3 golden Sky Rings', target: 3, reward: 300 },
  { kind: 'wall_tap', title: 'Nail 2 Wall Tap drifts', target: 2, reward: 300 },
  { kind: 'complete_mission', title: 'Complete any street job', target: 1, reward: 300 },
];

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

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function daysBetweenKeys(prevKey: string, nextKey: string): number {
  const p = Date.parse(`${prevKey}T12:00:00Z`);
  const n = Date.parse(`${nextKey}T12:00:00Z`);
  if (!Number.isFinite(p) || !Number.isFinite(n)) return 999;
  return Math.round((n - p) / 86_400_000);
}

export function getTodayDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildDailyPostcardState(
  existing?: Partial<DailyPostcardState> | null,
  todayKey = getTodayDateKey()
): DailyPostcardState {
  const collectedPostcards = Array.isArray(existing?.collectedPostcards)
    ? Array.from(
        new Set(existing.collectedPostcards.filter((id): id is string => typeof id === 'string'))
      )
    : [];

  // Preserve today's active progress if dateKey matches and goals are valid
  if (
    existing &&
    existing.dateKey === todayKey &&
    Array.isArray(existing.goals) &&
    existing.goals.length === 3
  ) {
    const validGoals: DailyGoal[] = [];
    for (let i = 0; i < 3; i++) {
      const g = existing.goals[i];
      if (
        g &&
        typeof g.id === 'string' &&
        typeof g.title === 'string' &&
        VALID_DAILY_KINDS.has(g.kind) &&
        typeof g.target === 'number' &&
        g.target > 0
      ) {
        const progress = clampInt(g.progress, 0, g.target, 0);
        validGoals.push({
          id: g.id,
          title: g.title,
          kind: g.kind,
          target: Math.round(g.target),
          progress,
          reward: clampInt(g.reward, 50, 5000, 250),
          completed: Boolean(g.completed) || progress >= g.target,
        });
      }
    }
    if (validGoals.length === 3) {
      const fallbackCard = RIVIERA_POSTCARDS[hashDateKey(todayKey) % RIVIERA_POSTCARDS.length];
      return {
        dateKey: todayKey,
        streak: clampInt(existing.streak, 1, 9999, 1),
        postcardId:
          typeof existing.postcardId === 'string' && existing.postcardId.length > 0
            ? existing.postcardId
            : fallbackCard.id,
        postcardTitle:
          typeof existing.postcardTitle === 'string' && existing.postcardTitle.length > 0
            ? existing.postcardTitle
            : fallbackCard.title,
        postcardDistrict:
          existing.postcardDistrict && VALID_DISTRICTS.has(existing.postcardDistrict)
            ? existing.postcardDistrict
            : fallbackCard.district,
        goals: validGoals,
        bonusClaimed: Boolean(existing.bonusClaimed),
        bonusReward: clampInt(existing.bonusReward, 250, 5000, 1000),
        collectedPostcards,
      };
    }
  }

  // Generate deterministic daily postcard & 3 distinct bite-sized goals for today
  const seed = hashDateKey(todayKey);
  const card = RIVIERA_POSTCARDS[seed % RIVIERA_POSTCARDS.length];

  let nextStreak = 1;
  if (typeof existing?.dateKey === 'string') {
    const diff = daysBetweenKeys(existing.dateKey, todayKey);
    if (diff === 1) {
      nextStreak = clampInt(existing.streak, 1, 9999, 1) + 1;
    } else if (diff === 0) {
      nextStreak = clampInt(existing.streak, 1, 9999, 1);
    }
  }

  // Pick 3 distinct goals: 1 casual driving/collection goal + 1 stunt/skill goal + 1 action/job goal
  const pool = [...DAILY_GOAL_POOL];
  const picked: DailyGoal[] = [];
  let cursor = seed;
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    cursor = Math.imul(cursor ^ 0x9e3779b9, 1664525) + 1013904223;
    const idx = (cursor >>> 0) % pool.length;
    const tpl = pool.splice(idx, 1)[0];
    picked.push({
      id: `${todayKey}-${tpl.kind}`,
      title: tpl.title,
      kind: tpl.kind,
      target: tpl.target,
      progress: 0,
      reward: tpl.reward,
      completed: false,
    });
  }

  return {
    dateKey: todayKey,
    streak: nextStreak,
    postcardId: card.id,
    postcardTitle: card.title,
    postcardDistrict: card.district,
    goals: picked,
    bonusClaimed: false,
    bonusReward: 1000,
    collectedPostcards,
  };
}

export function loadGhost(missionId: string): GhostFrame[] | null {
  try {
    const raw = window.localStorage.getItem(`${GHOST_STORAGE_PREFIX}${missionId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length < 2) return null;

    const frames: GhostFrame[] = [];
    for (let i = 0; i < parsed.length && frames.length < MAX_GHOST_FRAMES; i++) {
      const f = parsed[i] as Partial<GhostFrame> | null;
      if (
        f &&
        typeof f.t === 'number' &&
        typeof f.x === 'number' &&
        typeof f.z === 'number' &&
        typeof f.h === 'number' &&
        Number.isFinite(f.t) &&
        Number.isFinite(f.x) &&
        Number.isFinite(f.z) &&
        Number.isFinite(f.h)
      ) {
        frames.push({ t: f.t, x: f.x, z: f.z, h: f.h });
      }
    }
    return frames.length >= 2 ? frames : null;
  } catch {
    return null;
  }
}

export function saveGhost(missionId: string, frames: GhostFrame[]): void {
  if (!Array.isArray(frames) || frames.length < 2) return;
  try {
    // Downsample cleanly if longer than MAX_GHOST_FRAMES while keeping start & finish exact
    const step = frames.length > MAX_GHOST_FRAMES ? frames.length / MAX_GHOST_FRAMES : 1;
    const compact: GhostFrame[] = [];
    for (let i = 0; i < frames.length && compact.length < MAX_GHOST_FRAMES; i += step) {
      const f = frames[Math.min(frames.length - 1, Math.floor(i))];
      compact.push({
        t: Math.round(f.t * 100) / 100,
        x: Math.round(f.x * 100) / 100,
        z: Math.round(f.z * 100) / 100,
        h: Math.round(f.h * 1000) / 1000,
      });
    }
    const last = frames[frames.length - 1];
    const tail = compact[compact.length - 1];
    if (tail && Math.abs(tail.t - last.t) > 0.02) {
      compact[compact.length - 1] = {
        t: Math.round(last.t * 100) / 100,
        x: Math.round(last.x * 100) / 100,
        z: Math.round(last.z * 100) / 100,
        h: Math.round(last.h * 1000) / 1000,
      };
    }
    window.localStorage.setItem(`${GHOST_STORAGE_PREFIX}${missionId}`, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors gracefully
  }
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
    dailyPostcard: buildDailyPostcardState(null),
    claimedChapters: [],
    totalTakedowns: 0,
    totalWallTaps: 0,
    totalTransitions: 0,
    skyRingsCleared: 0,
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
          if (rec.medal && VALID_MEDALS.has(rec.medal)) {
            cleanRec.medal = rec.medal;
          }
          missionRecords[missionId] = cleanRec;
        }
      }
    }

    const claimedChapters = Array.isArray(parsed.claimedChapters)
      ? Array.from(
          new Set(
            parsed.claimedChapters
              .filter((c): c is number => typeof c === 'number' && Number.isFinite(c))
              .map((c) => Math.floor(c))
              .filter((c) => c >= 1 && c <= 4)
          )
        )
      : [];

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
      dailyPostcard: buildDailyPostcardState(parsed.dailyPostcard),
      claimedChapters,
      totalTakedowns: clampInt(parsed.totalTakedowns, 0, 999_999, 0),
      totalWallTaps: clampInt(parsed.totalWallTaps, 0, 999_999, 0),
      totalTransitions: clampInt(parsed.totalTransitions, 0, 999_999, 0),
      skyRingsCleared: clampInt(parsed.skyRingsCleared, 0, 999_999, 0),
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
