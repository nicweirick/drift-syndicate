import type { MedalTier, StoryChapter } from '../types';

export const STORY_CHAPTERS: StoryChapter[] = [
  {
    id: 1,
    roman: 'I',
    title: 'Piazza Trevi Rookie',
    subtitle: 'Make your name around the fountain & Villa Quarter.',
    fixer: 'SORA',
    reward: 800,
    missionIds: ['sakura-drift', 'midnight-courier', 'coneageddon'],
  },
  {
    id: 2,
    roman: 'II',
    title: 'Amalfi Corniche Runner',
    subtitle: 'Carve coastal cliffs, launch the ramps & beat Vex.',
    fixer: 'LUNA',
    reward: 1400,
    missionIds: ['coastal-touge', 'harbor-stunts', 'neon-duel'],
  },
  {
    id: 3,
    roman: 'III',
    title: 'Porto Bullion Heist',
    subtitle: 'Load the trunks in Porto Vecchio and lose the Polizia.',
    fixer: 'MARCO',
    reward: 2000,
    missionIds: ['dockside-heist', 'syndicate-turf'],
  },
  {
    id: 4,
    roman: 'IV',
    title: 'The Riviera Grand Prix',
    subtitle: 'Rule all four districts and take The Boss’s crown.',
    fixer: 'THE BOSS',
    reward: 3500,
    missionIds: ['syndicate-rampage', 'midnight-gp'],
  },
];

export const MISSION_DIFFICULTY: Record<string, 1 | 2 | 3> = {
  'sakura-drift': 1,
  'midnight-courier': 1,
  coneageddon: 1,
  'coastal-touge': 2,
  'harbor-stunts': 2,
  'neon-duel': 2,
  'dockside-heist': 2,
  'syndicate-turf': 3,
  'syndicate-rampage': 3,
  'midnight-gp': 3,
};

export interface MissionMedalConfig {
  mode: 'time' | 'score';
  /** Maximum time (for mode='time') or minimum score (for mode='score') for each tier. */
  bronze: number;
  silver: number;
  gold: number;
  ace: number;
  unit: 's' | '$' | 'm';
}

export const MISSION_MEDALS: Record<string, MissionMedalConfig> = {
  'sakura-drift': { mode: 'time', bronze: 50, silver: 38, gold: 28, ace: 20, unit: 's' },
  'midnight-courier': { mode: 'time', bronze: 65, silver: 52, gold: 42, ace: 34, unit: 's' },
  coneageddon: { mode: 'time', bronze: 50, silver: 40, gold: 30, ace: 22, unit: 's' },
  'dockside-heist': { mode: 'time', bronze: 120, silver: 65, gold: 48, ace: 35, unit: 's' },
  'coastal-touge': { mode: 'time', bronze: 60, silver: 50, gold: 42, ace: 35, unit: 's' },
  'syndicate-turf': { mode: 'time', bronze: 95, silver: 78, gold: 64, ace: 52, unit: 's' },
  'neon-duel': { mode: 'time', bronze: 85, silver: 62, gold: 50, ace: 42, unit: 's' },
  'harbor-stunts': { mode: 'time', bronze: 80, silver: 60, gold: 46, ace: 35, unit: 's' },
  'syndicate-rampage': { mode: 'time', bronze: 120, silver: 94, gold: 76, ace: 62, unit: 's' },
  'midnight-gp': { mode: 'time', bronze: 110, silver: 80, gold: 66, ace: 56, unit: 's' },
};

const DEFAULT_MEDAL_CONFIG: MissionMedalConfig = {
  mode: 'time',
  bronze: 90,
  silver: 65,
  gold: 48,
  ace: 36,
  unit: 's',
};

export const MEDAL_RANK: Record<MedalTier, number> = {
  none: 0,
  bronze: 1,
  silver: 2,
  gold: 3,
  ace: 4,
};

export function compareMedalTier(a?: MedalTier, b?: MedalTier): number {
  return MEDAL_RANK[a ?? 'none'] - MEDAL_RANK[b ?? 'none'];
}

export function maxMedalTier(a?: MedalTier, b?: MedalTier): MedalTier {
  return compareMedalTier(a, b) >= 0 ? (a ?? 'none') : (b ?? 'none');
}

export function getChapterForMission(missionId: string): StoryChapter | undefined {
  return STORY_CHAPTERS.find((ch) => ch.missionIds.includes(missionId));
}

export function getMissionDifficulty(missionId: string): 1 | 2 | 3 {
  return MISSION_DIFFICULTY[missionId] ?? 1;
}

export function getNextStoryMission(
  completedIds: string[]
): { id: string; chapter: StoryChapter } | null {
  const done = new Set(completedIds);
  for (const ch of STORY_CHAPTERS) {
    for (const id of ch.missionIds) {
      if (!done.has(id)) {
        return { id, chapter: ch };
      }
    }
  }
  // All 10 jobs completed: point back to Riviera Grand Prix finale for Ace medal chasing
  const finalCh = STORY_CHAPTERS[STORY_CHAPTERS.length - 1];
  return {
    id: finalCh.missionIds[finalCh.missionIds.length - 1],
    chapter: finalCh,
  };
}

export function getMissionMedalsConfig(missionId: string): MissionMedalConfig {
  return MISSION_MEDALS[missionId] ?? DEFAULT_MEDAL_CONFIG;
}

export function computeMedalTier(
  missionId: string,
  elapsedSec?: number,
  scoreMetric?: number
): MedalTier {
  const cfg = getMissionMedalsConfig(missionId);
  if (cfg.mode === 'score') {
    const val = typeof scoreMetric === 'number' && Number.isFinite(scoreMetric) ? scoreMetric : 0;
    if (val >= cfg.ace) return 'ace';
    if (val >= cfg.gold) return 'gold';
    if (val >= cfg.silver) return 'silver';
    return 'bronze';
  }

  const t = typeof elapsedSec === 'number' && Number.isFinite(elapsedSec) && elapsedSec > 0
    ? elapsedSec
    : cfg.bronze;

  if (t <= cfg.ace) return 'ace';
  if (t <= cfg.gold) return 'gold';
  if (t <= cfg.silver) return 'silver';
  return 'bronze';
}
