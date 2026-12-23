import type { GameSettings, SaveData } from './types';
import { CARS, DEFAULT_CAR_ID, getDefaultUnlockedCarIds } from './data/cars';

const STORAGE_KEY = 'drift_syndicate_save_v1';
const SETTINGS_STORAGE_KEY = 'drift_syndicate_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  autoGasSpeed: 0.62,
  autoStartMissions: true,
  steeringSensitivity: 1.0,
};

function clampSetting(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeSettings(raw: Partial<GameSettings> | null | undefined): GameSettings {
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
  for (const car of CARS) {
    carColors[car.id] = car.defaultColor;
  }

  return {
    cash: 0,
    totalEarned: 0,
    bestDrift: 0,
    unlockedCars: getDefaultUnlockedCarIds(),
    selectedCarId: DEFAULT_CAR_ID,
    carColors,
    completedMissions: [],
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
          carColors[id] = color;
        }
      }
    }

    const completedMissions = Array.isArray(parsed.completedMissions)
      ? Array.from(new Set(parsed.completedMissions.filter((m): m is string => typeof m === 'string')))
      : [];

    return {
      cash: typeof parsed.cash === 'number' && Number.isFinite(parsed.cash) ? Math.max(0, Math.floor(parsed.cash)) : 0,
      totalEarned:
        typeof parsed.totalEarned === 'number' && Number.isFinite(parsed.totalEarned)
          ? Math.max(0, Math.floor(parsed.totalEarned))
          : 0,
      bestDrift:
        typeof parsed.bestDrift === 'number' && Number.isFinite(parsed.bestDrift)
          ? Math.max(0, Math.floor(parsed.bestDrift))
          : 0,
      unlockedCars: Array.from(unlockedSet),
      selectedCarId,
      carColors,
      completedMissions,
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
