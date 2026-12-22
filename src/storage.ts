import type { SaveData } from './types';
import { CARS, DEFAULT_CAR_ID, getDefaultUnlockedCarIds } from './data/cars';

const STORAGE_KEY = 'drift_syndicate_save_v1';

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
