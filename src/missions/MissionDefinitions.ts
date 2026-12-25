import {
  BoxCollider,
  DistrictId,
  MissionType,
  ROUNDABOUT_CENTER,
  WORLD_HALF_SIZE,
} from '../types';
import type { StageId } from '../data/stages';
import { STAGE_2_MISSIONS } from './Stage2Missions';

export interface MissionPoint {
  x: number;
  z: number;
  label?: string;
  radius?: number;
}

export interface RivalProfile {
  id: string;
  name: string;
  carId: string;
  color: string;
  /** Speed multiplier relative to base race pace (~0.88..1.05). */
  skill: number;
  /** Lateral lane offset in units (-5..+5) so racers spread door-to-door. */
  laneOffset: number;
}

export interface ChainMissionConfig {
  stage1SmashTarget: number;
  stage1HeatStars: number;
  stage2Checkpoints: MissionPoint[];
  stage2HeatStars: number;
  stage3DriftTarget: number;
}

export interface MissionDefinition {
  id: string;
  title: string;
  subtitle: string;
  fixerName: string;
  fixerQuote: string;
  winQuote: string;
  failQuote: string;
  bustedQuote: string;
  chapter: 1 | 2 | 3 | 4;
  difficulty: 1 | 2 | 3;
  type: MissionType;
  district: DistrictId;
  districtLabel: string;
  startPoint: { x: number; z: number };
  color: string;
  reward: number;
  timeLimit: number;
  driftTarget?: number;
  smashTarget?: number;
  checkpoints?: MissionPoint[];
  safehousePoint?: MissionPoint;
  initialHeatStars?: number;
  requireHeatClear?: boolean;
  /** V2 Race missions: AI rival racers & podium cash rewards [1st, 2nd?, 3rd?]. */
  rivals?: RivalProfile[];
  podiumRewards?: number[];
  /** V2 Stunt missions: number of ramps to clear & minimum jump distance in meters. */
  stuntTargetCount?: number;
  stuntMinMeters?: number;
  /** V2 Chain missions: 3-stage GTA escalation parameters. */
  chainConfig?: ChainMissionConfig;
}

export interface RoadCorridorSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

export interface PiazzaRingSpec {
  id: string;
  name: string;
  x: number;
  z: number;
  innerClearRadius: number;
  drivableRadius: number;
  outerRadius: number;
}

/**
 * 5 Grand Stage 1 Piazzas aligned 1:1 with MapLayout.ts (#190):
 * Center Piazza Trevi (Rome) + 4 Quadrant Piazzas (Colosseum, Florence Duomo,
 * Amalfi Belvedere, Lake Como Marina).
 */
export const STAGE_1_PIAZZAS: PiazzaRingSpec[] = [
  {
    id: 'trevi-center',
    name: 'Piazza Trevi',
    x: ROUNDABOUT_CENTER.x,
    z: ROUNDABOUT_CENTER.z,
    innerClearRadius: 29,
    drivableRadius: 44,
    outerRadius: 60,
  },
  {
    id: 'rome-colosseum',
    name: 'Colosseum Piazza',
    x: 180,
    z: -180,
    innerClearRadius: 31,
    drivableRadius: 46,
    outerRadius: 62,
  },
  {
    id: 'florence-duomo',
    name: 'Duomo Piazza',
    x: -180,
    z: -180,
    innerClearRadius: 28,
    drivableRadius: 42,
    outerRadius: 56,
  },
  {
    id: 'amalfi-belvedere',
    name: 'Amalfi Belvedere Piazza',
    x: -180,
    z: 180,
    innerClearRadius: 25,
    drivableRadius: 38,
    outerRadius: 50,
  },
  {
    id: 'como-marina',
    name: 'Lake Como Marina Piazza',
    x: 180,
    z: 180,
    innerClearRadius: 25,
    drivableRadius: 38,
    outerRadius: 50,
  },
];

// Legacy aliases kept exported for backwards compatibility
export const ROUNDABOUT_DRIVABLE_RADIUS = 44;
export const ROUNDABOUT_INNER_CLEAR_RADIUS = 29;
export const DOCKS_DONUT_CENTER = { x: 180, z: 180 } as const;
export const DOCKS_DONUT_DRIVABLE_RADIUS = 38;
export const DOCKS_DONUT_INNER_CLEAR_RADIUS = 25;

/**
 * Full connected drivable road centerline network aligned with the 5-piazza
 * Stage 1 MapLayout.ts (trims cleanly around all 5 piazza center islands).
 */
export const MAIN_ROAD_CORRIDORS: RoadCorridorSegment[] = [
  // Major North-South Arterials (split cleanly around Center Trevi & Quadrant Piazzas)
  { x1: 0, z1: -350, x2: 0, z2: -56 },
  { x1: 0, z1: 56, x2: 0, z2: 290 },
  { x1: -180, z1: -350, x2: -180, z2: -234 },
  { x1: -180, z1: -126, x2: -180, z2: 132 },
  { x1: -180, z1: 228, x2: -180, z2: 264 },
  { x1: 180, z1: -350, x2: 180, z2: -240 },
  { x1: 180, z1: -120, x2: 180, z2: 132 },
  { x1: 180, z1: 228, x2: 180, z2: 295 },
  // Secondary North-South Avenues
  { x1: -310, z1: -350, x2: -310, z2: 0 },
  { x1: -90, z1: -350, x2: -90, z2: 264 },
  { x1: 320, z1: -350, x2: 320, z2: 0 },
  { x1: -270, z1: 0, x2: -270, z2: 264 },
  { x1: 295, z1: 0, x2: 295, z2: 295 },
  // Major East-West Arterials (split cleanly around all 5 piazza center islands)
  { x1: -310, z1: 0, x2: -56, z2: 0 },
  { x1: 56, z1: 0, x2: 320, z2: 0 },
  { x1: -310, z1: -180, x2: -234, z2: -180 },
  { x1: -126, z1: -180, x2: 120, z2: -180 },
  { x1: 240, z1: -180, x2: 320, z2: -180 },
  { x1: -270, z1: 180, x2: -228, z2: 180 },
  { x1: -132, z1: 180, x2: 132, z2: 180 },
  { x1: 228, z1: 180, x2: 295, z2: 180 },
  // Secondary East-West Streets & Waterfront Boulevards
  { x1: -310, z1: -360, x2: 320, z2: -360 },
  { x1: -310, z1: -270, x2: 0, z2: -270 },
  { x1: -310, z1: -90, x2: 0, z2: -90 },
  { x1: -270, z1: 90, x2: 0, z2: 90 },
  { x1: -270, z1: 264, x2: 0, z2: 264 },
  { x1: 0, z1: 295, x2: 295, z2: 295 },
  // Sweeping Diagonal Amalfi Corniche S-Curves
  { x1: -270, z1: 90, x2: -214, z2: 146 },
  { x1: -270, z1: 180, x2: -180, z2: 264 },
  { x1: -90, z1: 180, x2: 0, z2: 90 },
];

/**
 * Checks whether a point sits inside any BoxCollider (with padding),
 * inside ANY of the 5 grand piazza islands, or in water/out-of-bounds areas.
 */
export function isPointBlocked(
  x: number,
  z: number,
  colliders: BoxCollider[],
  padding = 3.0
): boolean {
  const limit = WORLD_HALF_SIZE - 26;
  if (Math.abs(x) > limit || Math.abs(z) > limit) return true;

  // Water & coastal/lakeside perimeter safety boundaries matching MapLayout.ts
  if (z < -385) return true;
  if (x < -370 && z <= 2) return true;
  if (x > 372 && z <= 2) return true;
  if (x < -320 && z >= 0) return true;
  if (x <= 0 && z > 306) return true;
  if (x > 326 && z >= 0) return true;
  if (x >= 0 && z > 326) return true;

  // All 5 grand piazza monument islands
  for (let i = 0; i < STAGE_1_PIAZZAS.length; i++) {
    const p = STAGE_1_PIAZZAS[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const minR = p.innerClearRadius + padding;
    if (dx * dx + dz * dz < minR * minR) {
      return true;
    }
  }

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      x >= c.minX - padding &&
      x <= c.maxX + padding &&
      z >= c.minZ - padding &&
      z <= c.maxZ + padding
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Returns the nearest point on the drivable road network (corridors + all 5 piazza rings).
 */
export function nearestRoadPoint(
  x: number,
  z: number
): { x: number; z: number; heading: number } {
  let bestDistSq = Infinity;
  let bestX = 0;
  let bestZ = 44;
  let bestHeading = 0;

  // Check all 5 grand piazza drivable rings
  for (let i = 0; i < STAGE_1_PIAZZAS.length; i++) {
    const p = STAGE_1_PIAZZAS[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const dist = Math.hypot(dx, dz);
    const nx = dist > 0.001 ? dx / dist : 0;
    const nz = dist > 0.001 ? dz / dist : 1;
    const rx = p.x + nx * p.drivableRadius;
    const rz = p.z + nz * p.drivableRadius;
    const dSq = (x - rx) ** 2 + (z - rz) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = rx;
      bestZ = rz;
      bestHeading = Math.atan2(-nz, nx);
    }
  }

  // Check road corridor segments
  for (let i = 0; i < MAIN_ROAD_CORRIDORS.length; i++) {
    const seg = MAIN_ROAD_CORRIDORS[i];
    const vx = seg.x2 - seg.x1;
    const vz = seg.z2 - seg.z1;
    const lenSq = vx * vx + vz * vz;
    if (lenSq < 1e-4) continue;
    const t = Math.max(
      0,
      Math.min(1, ((x - seg.x1) * vx + (z - seg.z1) * vz) / lenSq)
    );
    const px = seg.x1 + vx * t;
    const pz = seg.z1 + vz * t;
    const dSq = (x - px) ** 2 + (z - pz) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = px;
      bestZ = pz;
      bestHeading = Math.atan2(vx, vz);
    }
  }

  return { x: bestX, z: bestZ, heading: bestHeading };
}

/**
 * Nudges a coordinate out of any overlapping collider or piazza island onto clear pavement.
 */
export function ensureClearPosition(
  x: number,
  z: number,
  colliders: BoxCollider[],
  padding = 3.5
): { x: number; z: number } {
  if (!isPointBlocked(x, z, colliders, padding)) {
    return { x, z };
  }

  const roadPt = nearestRoadPoint(x, z);
  if (!isPointBlocked(roadPt.x, roadPt.z, colliders, padding)) {
    return { x: roadPt.x, z: roadPt.z };
  }

  for (let radius = 4; radius <= 48; radius += 4) {
    for (let step = 0; step < 12; step++) {
      const a = (step / 12) * Math.PI * 2;
      const cx = roadPt.x + Math.cos(a) * radius;
      const cz = roadPt.z + Math.sin(a) * radius;
      if (!isPointBlocked(cx, cz, colliders, padding)) {
        return { x: cx, z: cz };
      }
    }
  }

  return { x: roadPt.x, z: roadPt.z };
}

/**
 * All 10 Stage 1 Solar Riviera missions spanning Center Piazza Trevi + the 4 Italian
 * quadrant piazzas: Rome (Colosseum), Florence (Duomo & Ponte Vecchio), Amalfi Coast,
 * and Lake Como. All 10 mission IDs remain 100% save & leaderboard compatible.
 */
export const MISSIONS: MissionDefinition[] = [
  {
    id: 'sakura-drift',
    title: 'Trevi Fountain Showdown',
    subtitle: 'Hold DRIFT + steer around Trevi Fountain! (Peach ring = 1.5×)',
    fixerName: 'SORA',
    fixerQuote:
      'SORA: Tear up Piazza Trevi — drift $1,200 around Rome’s central fountain!',
    winQuote:
      'SORA: Magnifico! Half of Piazza Trevi just tossed coins in your honor!',
    failQuote:
      'SORA: Too gentle on the handbrake — kick the tail out around Trevi next run!',
    bustedQuote:
      'SORA: Polizia crashed the show! Pay the fine and slide back to the fountain.',
    chapter: 1,
    difficulty: 1,
    type: 'drift',
    district: 'sakura',
    districtLabel: 'Piazza Trevi',
    startPoint: { x: 0, z: 44 }, // South arc of Center Piazza Trevi (0,0) right in front of spawn!
    color: '#d9534f',
    reward: 900,
    timeLimit: 50,
    driftTarget: 1200,
  },
  {
    id: 'midnight-courier',
    title: 'Florence Express Courier',
    subtitle: 'Drive through all 5 glowing gold checkpoint arches!',
    fixerName: 'VEX',
    fixerQuote:
      "VEX: Sealed Florentine leather case. Five drops from the Duomo to Amalfi. Don't scratch the paint.",
    winQuote:
      "VEX: Five drops, zero dents. You've got real Riviera nerves.",
    failQuote:
      'VEX: Clock ran dry before Amalfi. Fire Nitro on the straights!',
    bustedQuote:
      "VEX: Polizia seized the leather case — shake 'em quicker next time!",
    chapter: 1,
    difficulty: 1,
    type: 'courier',
    district: 'downtown',
    districtLabel: 'Florence',
    startPoint: { x: -180, z: -138 }, // South arc of Florence Duomo Piazza (r = 42)
    color: '#2463a8',
    reward: 1100,
    timeLimit: 65,
    checkpoints: [
      { x: -180, z: -90, label: 'Ponte Vecchio Approach', radius: 15 },
      { x: -90, z: 0, label: 'Via Trevi West', radius: 15 },
      { x: 0, z: 90, label: 'South Corso Gate', radius: 15 },
      { x: -90, z: 180, label: 'Amalfi Ridge Turn', radius: 15 },
      { x: -180, z: 264, label: 'Amalfi Seafront Promenade', radius: 17 },
    ],
  },
  {
    id: 'coneageddon',
    title: 'Hay Bale Havoc',
    subtitle: 'Smash 15 hay bales, cones & crates around town!',
    fixerName: 'RICKY',
    fixerQuote:
      "RICKY: The Rome-Florence Grand Prix marshals set up fresh hay bales and cones. Rearrange 'em!",
    winQuote:
      'RICKY: Straw in the air, marshals in tears — pure Italian artistry!',
    failQuote:
      'RICKY: Left half the hay bales standing! Aim for the boulevard stacks!',
    bustedQuote:
      'RICKY: Marshals called the Polizia on us! Worth every hay bale though.',
    chapter: 1,
    difficulty: 1,
    type: 'smash',
    district: 'downtown',
    districtLabel: 'Florence & Rome',
    startPoint: { x: 0, z: -180 }, // Grand Corso between Florence Duomo & Rome Colosseum
    color: '#e08a2e',
    reward: 1000,
    timeLimit: 50,
    smashTarget: 15,
  },
  {
    id: 'dockside-heist',
    title: 'The Lake Como Bullion Job',
    subtitle: 'Gold in the trunk! Shake the Polizia, then drive to ⌂ Safehouse!',
    fixerName: 'MARCO',
    fixerQuote:
      "MARCO: Lake Como vault's empty, gold bars loaded! Ditch the Polizia like Turin '69 and sprint to Florence!",
    winQuote:
      "MARCO: Bullion's in the Florence vault! Just like Turin '69 — espresso's on me!",
    failQuote:
      'MARCO: Too slow getting the gold to Florence — shake the Polizia fast and bolt!',
    bustedQuote:
      'MARCO: Polizia impounded the bullion by Lake Como! Grab a faster line and retry!',
    chapter: 3,
    difficulty: 2,
    type: 'getaway',
    district: 'docks',
    districtLabel: 'Lake Como',
    startPoint: { x: 180, z: 142 }, // North arc of Lake Como Marina Piazza (r = 38)
    color: '#d4533b',
    reward: 1800,
    timeLimit: 120,
    initialHeatStars: 3,
    requireHeatClear: true,
    safehousePoint: {
      x: -180,
      z: -270,
      label: 'Florence Villa Safehouse',
      radius: 18,
    },
  },
  {
    id: 'coastal-touge',
    title: 'Amalfi Touge Burn',
    subtitle: 'Hit all 6 gold arches + drift $600 along the Amalfi Coast!',
    fixerName: 'LUNA',
    fixerQuote:
      'LUNA: Lemon groves, sea breeze, warm tires — clip every Amalfi gate and hold it sideways!',
    winQuote:
      'LUNA: Bellissimo! That Amalfi seafront drift line belongs on a vintage postcard.',
    failQuote:
      'LUNA: Almost had the Amalfi rhythm — hold wider angles through the hairpins!',
    bustedQuote:
      "LUNA: Coastal Polizia boxed you in near the cliffs. Shake 'em on the S-curves!",
    chapter: 2,
    difficulty: 2,
    type: 'touge',
    district: 'coastal',
    districtLabel: 'Amalfi Coast',
    startPoint: { x: -270, z: 90 }, // Amalfi Coast NW Overlook
    color: '#2ea3b2',
    reward: 1400,
    timeLimit: 60,
    driftTarget: 600,
    checkpoints: [
      { x: -270, z: 180, label: 'Cliffside Turn-In', radius: 15 },
      { x: -225, z: 222, label: 'Lemon Grove Hairpin', radius: 15 },
      { x: -135, z: 264, label: 'Amalfi Seafront Strip', radius: 16 },
      { x: -45, z: 264, label: 'Marina Sweep', radius: 16 },
      { x: -90, z: 180, label: 'Belvedere S-Curve', radius: 15 },
      { x: 0, z: 90, label: 'South Trevi Finish', radius: 17 },
    ],
  },
  {
    id: 'syndicate-turf',
    title: 'Four Piazzas Syndicate Run',
    subtitle: 'Hit all 4 piazza gold arches while dodging Polizia!',
    fixerName: 'THE BOSS',
    fixerQuote:
      'THE BOSS: Rome, Florence, Amalfi, Lake Como — four grand piazzas, Polizia everywhere. Claim Italy.',
    winQuote:
      'THE BOSS: Four iconic piazzas, zero hesitation. The Syndicate salutes you.',
    failQuote:
      'THE BOSS: Italy waits for no one. Tighten your piazza lines and run it back.',
    bustedQuote:
      'THE BOSS: Never let Polizia box you in on Syndicate business. Bail out and try again.',
    chapter: 3,
    difficulty: 3,
    type: 'turf',
    district: 'sakura',
    districtLabel: 'All 4 Quarters',
    startPoint: { x: 0, z: -44 }, // North arc of Center Piazza Trevi (r = 44)
    color: '#c94c7c',
    reward: 2500,
    timeLimit: 95,
    initialHeatStars: 2,
    checkpoints: [
      { x: 180, z: -226, label: 'Rome Colosseum Ring', radius: 16 },
      { x: -138, z: -180, label: 'Florence Duomo Ring', radius: 16 },
      { x: -180, z: 218, label: 'Amalfi Belvedere Ring', radius: 16 },
      { x: 180, z: 218, label: 'Lake Como Marina Ring', radius: 18 },
    ],
  },

  // --- V2 EXPANSION MISSIONS (7–10) ---
  {
    id: 'neon-duel',
    title: 'Rome to Amalfi Duel',
    subtitle: 'Beat Vex through all 8 glowing gold gates!',
    fixerName: 'VEX',
    fixerQuote:
      'VEX: Just you, me, and 8 sunlit gates from Florence past the Colosseum to Amalfi. First takes $2,200!',
    winQuote:
      'VEX: Okay, okay — you smoked my Kuro GT-40. From Rome to Amalfi, you own the road.',
    failQuote:
      "VEX: Saw you fading in my mirrors! Rematch whenever you're ready.",
    bustedQuote:
      'VEX: Polizia ended our duel early — dodge the roadblocks next time!',
    chapter: 2,
    difficulty: 2,
    type: 'race',
    district: 'downtown',
    districtLabel: 'Florence → Amalfi',
    startPoint: { x: -90, z: -270 }, // Florence North Corso
    color: '#2463a8',
    reward: 2200,
    timeLimit: 95,
    podiumRewards: [2200],
    rivals: [
      {
        id: 'vex',
        name: 'VEX',
        carId: 'kuro-gt',
        color: '#c84b31',
        skill: 0.94,
        laneOffset: 4.5,
      },
    ],
    checkpoints: [
      { x: 0, z: -270, label: 'North Corso Gate', radius: 16 },
      { x: 0, z: -180, label: 'Colosseum Approach', radius: 16 },
      { x: 134, z: -180, label: 'Colosseum West Arch', radius: 16 },
      { x: 180, z: -134, label: 'Colosseum South Sweep', radius: 16 },
      { x: 180, z: 0, label: 'Cypress Corso', radius: 16 },
      { x: 44, z: 0, label: 'Piazza Trevi East', radius: 16 },
      { x: 0, z: 180, label: 'Como-Amalfi Crossing', radius: 16 },
      { x: -180, z: 264, label: 'Amalfi Promenade Finish', radius: 18 },
    ],
  },
  {
    id: 'harbor-stunts',
    title: 'Como & Amalfi Sky-Stunts',
    subtitle: 'Hit 3 glowing gold ramps for 16m+ air!',
    fixerName: 'MARCO',
    fixerQuote:
      'MARCO: Three Lake Como & Amalfi ramps, 16 meters minimum each. Launch over the water!',
    winQuote:
      "MARCO: You flew right over the Riva boats! Lake Como won't forget that airtime.",
    failQuote:
      'MARCO: Need more speed hitting the ramps — fire Nitro right before liftoff!',
    bustedQuote:
      'MARCO: Polizia caught you on touchdown — stay on the gas the instant wheels meet road!',
    chapter: 2,
    difficulty: 2,
    type: 'stunt',
    district: 'docks',
    districtLabel: 'Amalfi & Lake Como',
    startPoint: { x: 90, z: 180 }, // Lake Como West Corso
    color: '#f0b429',
    reward: 1600,
    timeLimit: 80,
    stuntTargetCount: 3,
    stuntMinMeters: 16,
  },
  {
    id: 'syndicate-rampage',
    title: 'Italian Job Rampage Chain',
    subtitle: 'Smash 8 hay bales, cones & crates around town!',
    fixerName: 'THE BOSS',
    fixerQuote:
      'THE BOSS: Wreck the bales, tear through 3 Polizia traps across Lake Como & Florence, shake the heat, and drift $400!',
    winQuote:
      'THE BOSS: Hay bales flying, Polizia spinning, smoke over Piazza Trevi — legendary.',
    failQuote:
      "THE BOSS: Halfway to glory isn't enough. Chain all three stages cleanly!",
    bustedQuote:
      'THE BOSS: Three-star heat got you pinned. Slam a Polizia cruiser for a Takedown next run!',
    chapter: 4,
    difficulty: 3,
    type: 'chain',
    district: 'docks',
    districtLabel: 'Rome & Lake Como',
    startPoint: { x: 180, z: 0 }, // East Corso between Rome Colosseum & Lake Como
    color: '#d9534f',
    reward: 3000,
    timeLimit: 135,
    chainConfig: {
      stage1SmashTarget: 8,
      stage1HeatStars: 2,
      stage2Checkpoints: [
        { x: 180, z: 142, label: 'Lake Como Marina Trap', radius: 16 },
        { x: 0, z: 180, label: 'South Crossing Gate', radius: 16 },
        { x: -180, z: 0, label: 'Florence West Gate', radius: 17 },
      ],
      stage2HeatStars: 3,
      stage3DriftTarget: 400,
    },
  },
  {
    id: 'midnight-gp',
    title: 'Gran Premio d’Italia',
    subtitle: 'Finish top 3 across the 10-gate Italian circuit!',
    fixerName: 'SORA',
    fixerQuote:
      'SORA: Four cars, ten gates — Rome, Florence, Amalfi, Lake Como, finishing at Piazza Trevi! 1st takes $3,800!',
    winQuote:
      'SORA: Podium at the Gran Premio d’Italia! Champagne on the Trevi steps tonight!',
    failQuote:
      'SORA: Missed the top three — tune your Engine & Nitro and claim the crown!',
    bustedQuote:
      'SORA: Polizia flagged down the Grand Prix! Back to the grid for a rematch!',
    chapter: 4,
    difficulty: 3,
    type: 'race',
    district: 'sakura',
    districtLabel: '4-Quarter Circuit',
    startPoint: { x: 180, z: -295 }, // Rome North Colosseum Boulevard
    color: '#f0b429',
    reward: 3800,
    timeLimit: 140,
    podiumRewards: [3800, 1800, 900],
    rivals: [
      {
        id: 'sora',
        name: 'SORA',
        carId: 'sakura-gtr',
        color: '#c94c7c',
        skill: 0.96,
        laneOffset: -4.6,
      },
      {
        id: 'luna',
        name: 'LUNA',
        carId: 'valkyrie-outrun',
        color: '#2ea3b2',
        skill: 0.91,
        laneOffset: 4.6,
      },
      {
        id: 'boss',
        name: 'THE BOSS',
        carId: 'golden-apex',
        color: '#f0b429',
        skill: 1.03,
        laneOffset: 0,
      },
    ],
    checkpoints: [
      { x: 0, z: -360, label: 'North Ring Straight', radius: 16 },
      { x: -180, z: -360, label: 'Florence Skyline', radius: 16 },
      { x: -222, z: -180, label: 'Ponte Vecchio Duomo Turn', radius: 16 },
      { x: -180, z: 0, label: 'West Cypress Chicane', radius: 16 },
      { x: -270, z: 180, label: 'Amalfi Cliff Hairpin', radius: 16 },
      { x: -180, z: 264, label: 'Amalfi Seafront', radius: 16 },
      { x: 0, z: 264, label: 'Coastal Causeway', radius: 16 },
      { x: 180, z: 295, label: 'Lake Como South Quay', radius: 16 },
      { x: 180, z: 0, label: 'Rome Sprint', radius: 16 },
      { x: 44, z: 0, label: 'Piazza Trevi Finish', radius: 18 },
    ],
  },
];

export function getMissionsForStage(stageId: StageId): MissionDefinition[] {
  if (stageId === 'stage-2') return STAGE_2_MISSIONS;
  return MISSIONS;
}

export function getMissionById(id: string): MissionDefinition | undefined {
  return (
    MISSIONS.find((m) => m.id === id) ??
    STAGE_2_MISSIONS.find((m) => m.id === id)
  );
}
