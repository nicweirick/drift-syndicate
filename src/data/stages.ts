import type { DistrictId, MedalTier, StoryChapter } from '../types';
import { STORY_CHAPTERS, computeMedalTier, type MissionMedalConfig } from './chapters';
import type { NpcMissionBenchmark } from '../storage';

export type StageId = 'stage-1' | 'stage-2' | 'stage-3' | 'stage-4';

export const DEFAULT_STAGE_ID: StageId = 'stage-1';

export interface StageQuadrantInfo {
  districtId: DistrictId;
  name: string;
  landmark: string;
}

export interface StageDefinition {
  id: StageId;
  number: 1 | 2 | 3 | 4;
  roman: 'I' | 'II' | 'III' | 'IV';
  title: string;
  subtitle: string;
  regionLabel: string;
  centerPiazzaLabel: string;
  centerPiazzaPoint: { x: number; z: number; radius: number };
  quadrants: StageQuadrantInfo[];
  accentColor: string;
  playable: boolean;
  comingSoon: boolean;
  unlockRequirement: string;
  requiredStageId?: StageId;
  missionIds: string[];
  chapters: StoryChapter[];
  mapTheme: 'riviera-rome' | 'dolomites-venice' | 'tuscany-sicily' | 'monaco-milan';
}

export const STAGE_1_MISSION_IDS: string[] = [
  'sakura-drift',
  'midnight-courier',
  'coneageddon',
  'coastal-touge',
  'harbor-stunts',
  'neon-duel',
  'dockside-heist',
  'syndicate-turf',
  'syndicate-rampage',
  'midnight-gp',
];

export const STAGE_2_MISSION_IDS: string[] = [
  's2-san-marco-drift',
  's2-canal-courier',
  's2-gondola-havoc',
  's2-passo-stelvio-touge',
  's2-alpine-stunts',
  's2-cortina-duel',
  's2-rialto-heist',
  's2-veneto-turf',
  's2-dolomites-rampage',
  's2-veneto-gp',
];

export const STAGE_2_CHAPTERS: StoryChapter[] = [
  {
    id: 5,
    roman: 'V',
    title: 'Piazza San Marco Arrival',
    subtitle: 'Slide the lagoon stones, run canal drops & shake up the Venice market.',
    fixer: 'ELENA',
    reward: 1500,
    missionIds: ['s2-san-marco-drift', 's2-canal-courier', 's2-gondola-havoc'],
  },
  {
    id: 6,
    roman: 'VI',
    title: 'Dolomites Snow Hairpins',
    subtitle: 'Conquer high-altitude snow switchbacks, alpine jumps & Cortina duels.',
    fixer: 'DANTE',
    reward: 2400,
    missionIds: ['s2-passo-stelvio-touge', 's2-alpine-stunts', 's2-cortina-duel'],
  },
  {
    id: 7,
    roman: 'VII',
    title: 'The Rialto Canal Heist',
    subtitle: 'Hit the Venetian gold vault and thread Polizia across the alpine bridges.',
    fixer: 'MARCO',
    reward: 3200,
    missionIds: ['s2-rialto-heist', 's2-veneto-turf'],
  },
  {
    id: 8,
    roman: 'VIII',
    title: 'Alps & Lagoon Finale',
    subtitle: 'Survive the Veneto rampage and claim the Dolomites & Venice Grand Prix.',
    fixer: 'THE BOSS',
    reward: 5000,
    missionIds: ['s2-dolomites-rampage', 's2-veneto-gp'],
  },
];

export const STAGE_2_MEDALS: Record<string, MissionMedalConfig> = {
  's2-san-marco-drift': { mode: 'time', bronze: 55, silver: 42, gold: 31, ace: 23, unit: 's' },
  's2-canal-courier': { mode: 'time', bronze: 70, silver: 56, gold: 45, ace: 36, unit: 's' },
  's2-gondola-havoc': { mode: 'time', bronze: 55, silver: 43, gold: 33, ace: 24, unit: 's' },
  's2-passo-stelvio-touge': { mode: 'time', bronze: 70, silver: 56, gold: 46, ace: 38, unit: 's' },
  's2-alpine-stunts': { mode: 'time', bronze: 85, silver: 64, gold: 48, ace: 37, unit: 's' },
  's2-cortina-duel': { mode: 'time', bronze: 90, silver: 66, gold: 52, ace: 43, unit: 's' },
  's2-rialto-heist': { mode: 'time', bronze: 120, silver: 72, gold: 52, ace: 39, unit: 's' },
  's2-veneto-turf': { mode: 'time', bronze: 100, silver: 82, gold: 66, ace: 54, unit: 's' },
  's2-dolomites-rampage': { mode: 'time', bronze: 135, silver: 104, gold: 82, ace: 66, unit: 's' },
  's2-veneto-gp': { mode: 'time', bronze: 120, silver: 88, gold: 72, ace: 60, unit: 's' },
};

export const STAGE_2_NPC_BENCHMARKS: Record<string, NpcMissionBenchmark[]> = {
  's2-san-marco-drift': [
    { name: 'ELENA', bestTimeSec: 25.4, bestScore: 2200 },
    { name: 'THE BOSS', bestTimeSec: 21.8, bestScore: 2900 },
  ],
  's2-canal-courier': [
    { name: 'VEX', bestTimeSec: 39.2 },
    { name: 'ELENA', bestTimeSec: 44.5 },
  ],
  's2-gondola-havoc': [
    { name: 'RICKY', bestTimeSec: 26.8, bestScore: 18 },
    { name: 'MARCO', bestTimeSec: 32.1, bestScore: 18 },
  ],
  's2-passo-stelvio-touge': [
    { name: 'DANTE', bestTimeSec: 40.2, bestScore: 1350 },
    { name: 'LUNA', bestTimeSec: 45.6, bestScore: 1050 },
  ],
  's2-alpine-stunts': [
    { name: 'DANTE', bestTimeSec: 38.4, bestScore: 52 },
    { name: 'MARCO', bestTimeSec: 46.0, bestScore: 41 },
  ],
  's2-cortina-duel': [
    { name: 'ELENA', bestTimeSec: 45.5 },
    { name: 'DANTE', bestTimeSec: 49.0 },
  ],
  's2-rialto-heist': [
    { name: 'MARCO', bestTimeSec: 44.8 },
    { name: 'THE BOSS', bestTimeSec: 37.6 },
  ],
  's2-veneto-turf': [
    { name: 'THE BOSS', bestTimeSec: 56.2 },
    { name: 'DANTE', bestTimeSec: 65.4 },
  ],
  's2-dolomites-rampage': [
    { name: 'THE BOSS', bestTimeSec: 69.5 },
    { name: 'MARCO', bestTimeSec: 81.2 },
  ],
  's2-veneto-gp': [
    { name: 'THE BOSS', bestTimeSec: 61.8 },
    { name: 'ELENA', bestTimeSec: 66.4 },
    { name: 'DANTE', bestTimeSec: 71.0 },
  ],
};

export const STAGES: StageDefinition[] = [
  {
    id: 'stage-1',
    number: 1,
    roman: 'I',
    title: 'Rome, Florence, Como & Amalfi',
    subtitle:
      'Piazza Trevi at the heart of four iconic Italian quarters — Colosseum arches, Duomo domes, Lake Como villas & Amalfi cliffs.',
    regionLabel: 'Stage 1 · Classic Italy',
    centerPiazzaLabel: 'Piazza Trevi',
    centerPiazzaPoint: { x: 0, z: 0, radius: 52 },
    quadrants: [
      { districtId: 'sakura', name: 'Rome (Colosseum)', landmark: 'The Colosseum' },
      { districtId: 'downtown', name: 'Florence', landmark: 'Duomo & Ponte Vecchio' },
      { districtId: 'docks', name: 'Lake Como', landmark: 'Lakeside Villas & Marina' },
      { districtId: 'coastal', name: 'Amalfi Coast', landmark: 'Cliffside Corniche' },
    ],
    accentColor: '#e09f24',
    playable: true,
    comingSoon: false,
    unlockRequirement: 'Unlocked from start',
    missionIds: STAGE_1_MISSION_IDS,
    chapters: STORY_CHAPTERS,
    mapTheme: 'riviera-rome',
  },
  {
    id: 'stage-2',
    number: 2,
    roman: 'II',
    title: 'Dolomites & Venice',
    subtitle:
      'Snowy alpine hairpin touges high in the Dolomites descending straight into Venice canal-side alleys, stone bridges & the Rialto vault heist.',
    regionLabel: 'Stage 2 · Alps & Lagoon',
    centerPiazzaLabel: 'Piazza San Marco',
    centerPiazzaPoint: { x: 0, z: 0, radius: 52 },
    quadrants: [
      { districtId: 'downtown', name: 'Dolomites Pass', landmark: 'Passo Stelvio Hairpins' },
      { districtId: 'sakura', name: 'Cortina Alpine', landmark: 'Snow Chalet Ridge' },
      { districtId: 'coastal', name: 'Venice Grand Canal', landmark: 'Arched Stone Bridges' },
      { districtId: 'docks', name: 'Rialto Vaults', landmark: 'Canal-Side Arsenal' },
    ],
    accentColor: '#2ea3b2',
    playable: true,
    comingSoon: false,
    unlockRequirement: 'Complete all 10 Stage 1 missions to unlock',
    requiredStageId: 'stage-1',
    missionIds: STAGE_2_MISSION_IDS,
    chapters: STAGE_2_CHAPTERS,
    mapTheme: 'dolomites-venice',
  },
  {
    id: 'stage-3',
    number: 3,
    roman: 'III',
    title: 'Tuscany & Sicily',
    subtitle:
      'Golden Chianti vineyards, cypress-lined hill roads & volcanic Mount Etna summit drifts.',
    regionLabel: 'Stage 3 · Vineyards & Volcano',
    centerPiazzaLabel: 'Piazza del Campo',
    centerPiazzaPoint: { x: 0, z: 0, radius: 52 },
    quadrants: [
      { districtId: 'downtown', name: 'Siena Hills', landmark: 'Torre del Mangia' },
      { districtId: 'sakura', name: 'Chianti Vineyards', landmark: 'Cypress Estate' },
      { districtId: 'coastal', name: 'Taormina Coast', landmark: 'Greek Cliff Amphitheater' },
      { districtId: 'docks', name: 'Mount Etna Pass', landmark: 'Volcanic Rim Road' },
    ],
    accentColor: '#c84b31',
    playable: false,
    comingSoon: true,
    unlockRequirement: 'Coming soon — Complete Stage 2 (Dolomites & Venice)',
    requiredStageId: 'stage-2',
    missionIds: [],
    chapters: [],
    mapTheme: 'tuscany-sicily',
  },
  {
    id: 'stage-4',
    number: 4,
    roman: 'IV',
    title: 'Monaco & Milan Finale',
    subtitle:
      'Monte Carlo Grand Prix harbor hairpins, Riviera cliff tunnels & the midnight Milan vault heist.',
    regionLabel: 'Stage 4 · Grand Finale',
    centerPiazzaLabel: 'Place du Casino',
    centerPiazzaPoint: { x: 0, z: 0, radius: 52 },
    quadrants: [
      { districtId: 'downtown', name: 'Milan Centro', landmark: 'Galleria Midnight Vault' },
      { districtId: 'sakura', name: 'Monte Carlo', landmark: 'Grand Casino Hairpin' },
      { districtId: 'coastal', name: 'Côte d’Azur', landmark: 'Corniche Sea Tunnels' },
      { districtId: 'docks', name: 'Port Hercule', landmark: 'Superyacht Quay' },
    ],
    accentColor: '#2463a8',
    playable: false,
    comingSoon: true,
    unlockRequirement: 'Coming soon — Complete Stage 3 (Tuscany & Sicily)',
    requiredStageId: 'stage-3',
    missionIds: [],
    chapters: [],
    mapTheme: 'monaco-milan',
  },
];

export function getStageById(id: StageId | string): StageDefinition {
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
}

export function getStageProgress(
  stageId: StageId,
  completedMissions: string[]
): { completed: number; total: number; allCleared: boolean; ratio: number } {
  const stage = getStageById(stageId);
  const total = stage.missionIds.length;
  if (total === 0) {
    return { completed: 0, total: 0, allCleared: false, ratio: 0 };
  }
  const doneSet = new Set(completedMissions);
  let completed = 0;
  for (const id of stage.missionIds) {
    if (doneSet.has(id)) completed++;
  }
  return {
    completed,
    total,
    allCleared: completed >= total,
    ratio: completed / total,
  };
}

export function isStageUnlocked(
  stageId: StageId,
  completedMissions: string[]
): boolean {
  const stage = getStageById(stageId);
  if (stage.comingSoon || !stage.playable) return false;
  if (!stage.requiredStageId) return true;
  return getStageProgress(stage.requiredStageId, completedMissions).allCleared;
}

/**
 * Returns true on the exact completion that unlocks Stage 2 (Dolomites & Venice).
 */
export function didJustUnlockStage2(
  prevCompleted: string[],
  nextCompleted: string[]
): boolean {
  return (
    !isStageUnlocked('stage-2', prevCompleted) &&
    isStageUnlocked('stage-2', nextCompleted)
  );
}

export interface StageSelectCardData {
  stage: StageDefinition;
  unlocked: boolean;
  active: boolean;
  comingSoon: boolean;
  completed: number;
  total: number;
  statusLabel: string;
}

/**
 * Ready-to-render Stage Select UI hook data for `@ui` / `@core`.
 */
export function getStageSelectCards(
  completedMissions: string[],
  activeStageId: StageId = DEFAULT_STAGE_ID
): StageSelectCardData[] {
  return STAGES.map((stage) => {
    const unlocked = isStageUnlocked(stage.id, completedMissions);
    const prog = getStageProgress(stage.id, completedMissions);
    const statusLabel = stage.comingSoon
      ? 'COMING SOON'
      : !unlocked
      ? `LOCKED (${getStageProgress(stage.requiredStageId ?? 'stage-1', completedMissions).completed}/10 Stage 1)`
      : prog.allCleared
      ? `CLEARED (${prog.completed}/${prog.total})`
      : `${prog.completed}/${prog.total} JOBS`;
    return {
      stage,
      unlocked,
      active: stage.id === activeStageId,
      comingSoon: stage.comingSoon,
      completed: prog.completed,
      total: prog.total,
      statusLabel,
    };
  });
}

/**
 * Computes MedalTier for any Stage 1 OR Stage 2 mission seamlessly.
 */
export function computeAnyMissionMedalTier(
  missionId: string,
  elapsedSec?: number,
  scoreMetric?: number
): MedalTier {
  const s2Cfg = STAGE_2_MEDALS[missionId];
  if (!s2Cfg) {
    return computeMedalTier(missionId, elapsedSec, scoreMetric);
  }
  if (s2Cfg.mode === 'score') {
    const val = typeof scoreMetric === 'number' && Number.isFinite(scoreMetric) ? scoreMetric : 0;
    if (val >= s2Cfg.ace) return 'ace';
    if (val >= s2Cfg.gold) return 'gold';
    if (val >= s2Cfg.silver) return 'silver';
    return 'bronze';
  }
  const t =
    typeof elapsedSec === 'number' && Number.isFinite(elapsedSec) && elapsedSec > 0
      ? elapsedSec
      : s2Cfg.bronze;
  if (t <= s2Cfg.ace) return 'ace';
  if (t <= s2Cfg.gold) return 'gold';
  if (t <= s2Cfg.silver) return 'silver';
  return 'bronze';
}
