import {
  BoxCollider,
  DistrictId,
  MissionType,
  ROUNDABOUT_CENTER,
  WORLD_HALF_SIZE,
} from '../types';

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

/**
 * Piazza del Sole Hero Roundabout & Porto Vecchio Drift Ring constants
 * aligned 1:1 with MapLayout.ts.
 */
export const ROUNDABOUT_DRIVABLE_RADIUS = 44;
export const ROUNDABOUT_INNER_CLEAR_RADIUS = 29;
export const DOCKS_DONUT_CENTER = { x: 90, z: 90 } as const;
export const DOCKS_DONUT_DRIVABLE_RADIUS = 32;
export const DOCKS_DONUT_INNER_CLEAR_RADIUS = 19;

/**
 * Full connected drivable road centerline network aligned with MapLayout.ts
 * (width 24-30 units across all 4 Solar Riviera quarters).
 */
export const MAIN_ROAD_CORRIDORS: RoadCorridorSegment[] = [
  // Major North-South Arterials
  { x1: 0, z1: -350, x2: 0, z2: 290 },
  { x1: -180, z1: -350, x2: -180, z2: 264 },
  { x1: 180, z1: -350, x2: 180, z2: -236 },
  { x1: 180, z1: -124, x2: 180, z2: 295 },
  // Secondary North-South Avenues
  { x1: -310, z1: -350, x2: -310, z2: 0 },
  { x1: -90, z1: -350, x2: -90, z2: 264 },
  { x1: 320, z1: -350, x2: 320, z2: 0 },
  { x1: -270, z1: 0, x2: -270, z2: 264 },
  { x1: 295, z1: 0, x2: 295, z2: 295 },
  // Major East-West Arterials
  { x1: -310, z1: 0, x2: 320, z2: 0 },
  { x1: -310, z1: -180, x2: 124, z2: -180 },
  { x1: 236, z1: -180, x2: 320, z2: -180 },
  { x1: -270, z1: 180, x2: 295, z2: 180 },
  // Secondary East-West Streets & Waterfront Boulevards
  { x1: -310, z1: -360, x2: 320, z2: -360 },
  { x1: -310, z1: -270, x2: 0, z2: -270 },
  { x1: -310, z1: -90, x2: 0, z2: -90 },
  { x1: -270, z1: 90, x2: 0, z2: 90 },
  { x1: -270, z1: 264, x2: 0, z2: 264 },
  { x1: 0, z1: 295, x2: 295, z2: 295 },
  // Sweeping Diagonal Amalfi Corniche S-Curves
  { x1: -270, z1: 90, x2: -180, z2: 180 },
  { x1: -270, z1: 180, x2: -180, z2: 264 },
  { x1: -90, z1: 180, x2: 0, z2: 90 },
];

/**
 * Checks whether a point sits inside any BoxCollider (with padding),
 * inside either roundabout center island, or in water/out-of-bounds areas.
 */
export function isPointBlocked(
  x: number,
  z: number,
  colliders: BoxCollider[],
  padding = 3.0
): boolean {
  const limit = WORLD_HALF_SIZE - 26;
  if (Math.abs(x) > limit || Math.abs(z) > limit) return true;

  // Water & coastal/harbor perimeter safety boundaries matching MapLayout.ts
  if (z < -385) return true;
  if (x < -370 && z <= 2) return true;
  if (x > 372 && z <= 2) return true;
  if (x < -320 && z >= 0) return true;
  if (x <= 0 && z > 306) return true;
  if (x > 326 && z >= 0) return true;
  if (x >= 0 && z > 326) return true;

  // Piazza del Sole center fountain island
  const dxR = x - ROUNDABOUT_CENTER.x;
  const dzR = z - ROUNDABOUT_CENTER.z;
  if (dxR * dxR + dzR * dzR < (ROUNDABOUT_INNER_CLEAR_RADIUS + padding) ** 2) {
    return true;
  }

  // Porto Vecchio Drift Ring center island
  const dxD = x - DOCKS_DONUT_CENTER.x;
  const dzD = z - DOCKS_DONUT_CENTER.z;
  if (dxD * dxD + dzD * dzD < (DOCKS_DONUT_INNER_CLEAR_RADIUS + padding) ** 2) {
    return true;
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
 * Returns the nearest point on the drivable road network (corridors + roundabouts).
 */
export function nearestRoadPoint(
  x: number,
  z: number
): { x: number; z: number; heading: number } {
  let bestDistSq = Infinity;
  let bestX = 0;
  let bestZ = 0;
  let bestHeading = 0;

  // Check Piazza del Sole Roundabout ring
  const dxR = x - ROUNDABOUT_CENTER.x;
  const dzR = z - ROUNDABOUT_CENTER.z;
  const distR = Math.hypot(dxR, dzR);
  if (distR > 0.001) {
    const rx = ROUNDABOUT_CENTER.x + (dxR / distR) * ROUNDABOUT_DRIVABLE_RADIUS;
    const rz = ROUNDABOUT_CENTER.z + (dzR / distR) * ROUNDABOUT_DRIVABLE_RADIUS;
    const dSq = (x - rx) ** 2 + (z - rz) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = rx;
      bestZ = rz;
      bestHeading = Math.atan2(-dzR, dxR);
    }
  }

  // Check Porto Vecchio Drift Ring
  const dxD = x - DOCKS_DONUT_CENTER.x;
  const dzD = z - DOCKS_DONUT_CENTER.z;
  const distD = Math.hypot(dxD, dzD);
  if (distD > 0.001) {
    const rx = DOCKS_DONUT_CENTER.x + (dxD / distD) * DOCKS_DONUT_DRIVABLE_RADIUS;
    const rz = DOCKS_DONUT_CENTER.z + (dzD / distD) * DOCKS_DONUT_DRIVABLE_RADIUS;
    const dSq = (x - rx) ** 2 + (z - rz) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = rx;
      bestZ = rz;
      bestHeading = Math.atan2(-dzD, dxD);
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
 * Nudges a coordinate out of any overlapping collider onto clear pavement.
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
 * All 10 repeatable Solar Riviera Grand Prix & street-job missions across
 * Piazza del Sole, Villa Quarter, Amalfi Corniche, and Porto Vecchio.
 * All 10 mission IDs remain 100% save & leaderboard compatible.
 */
export const MISSIONS: MissionDefinition[] = [
  {
    id: 'sakura-drift',
    title: 'Solstice Drift Showdown',
    subtitle: 'Hold DRIFT + steer to slide! (Coral ring = 1.5×)',
    fixerName: 'SORA',
    fixerQuote:
      'SORA: Show Piazza del Sole some real Riviera smoke — bank $1,200 before aperitivo!',
    type: 'drift',
    district: 'sakura',
    districtLabel: 'Piazza del Sole',
    startPoint: { x: 180, z: -136 }, // South arc of Piazza del Sole Roundabout (r = 44)
    color: '#d9534f',
    reward: 900,
    timeLimit: 50,
    driftTarget: 1200,
  },
  {
    id: 'midnight-courier',
    title: 'Riviera Express Courier',
    subtitle: 'Drive through all 5 glowing gold checkpoint arches!',
    fixerName: 'VEX',
    fixerQuote:
      "VEX: Sealed espresso-leather case. Five coastal drops. Don't scratch the coachwork.",
    type: 'courier',
    district: 'downtown',
    districtLabel: 'Villa Quarter',
    startPoint: { x: -180, z: -180 }, // Villa Quarter central piazza
    color: '#2463a8',
    reward: 1100,
    timeLimit: 65,
    checkpoints: [
      { x: -180, z: -90, label: 'Via Roma Drop', radius: 15 },
      { x: -90, z: 0, label: 'Central Terrace', radius: 15 },
      { x: 0, z: 90, label: 'South Corniche Gate', radius: 15 },
      { x: -90, z: 180, label: 'Boulevard du Soleil', radius: 15 },
      { x: -180, z: 264, label: 'Amalfi Promenade', radius: 17 },
    ],
  },
  {
    id: 'coneageddon',
    title: 'Hay Bale Havoc',
    subtitle: 'Smash 15 hay bales, cones & crates around town!',
    fixerName: 'RICKY',
    fixerQuote:
      "RICKY: The Grand Prix marshals set up fresh hay bales and cones. Rearrange 'em!",
    type: 'smash',
    district: 'downtown',
    districtLabel: 'Villa Quarter & Piazza',
    startPoint: { x: 0, z: -180 }, // Grand Corso between Villa Quarter & Piazza del Sole
    color: '#e08a2e',
    reward: 1000,
    timeLimit: 50,
    smashTarget: 15,
  },
  {
    id: 'dockside-heist',
    title: 'Porto Heist Getaway',
    subtitle: 'Lose the Polizia first, then reach the Riviera Safehouse!',
    fixerName: 'MARCO',
    fixerQuote:
      'MARCO: Alarms just tripped at Porto Vecchio! Shake the Polizia and hit the Villa Safehouse!',
    type: 'getaway',
    district: 'docks',
    districtLabel: 'Porto Vecchio',
    startPoint: { x: 180, z: 180 }, // Porto Vecchio Main Quay
    color: '#d4533b',
    reward: 1800,
    timeLimit: 120,
    initialHeatStars: 3,
    requireHeatClear: true,
    safehousePoint: {
      x: -180,
      z: -270,
      label: 'Riviera Safehouse',
      radius: 18,
    },
  },
  {
    id: 'coastal-touge',
    title: 'Amalfi Touge Burn',
    subtitle: 'Hit all 6 gold arches + drift $600 along the Corniche!',
    fixerName: 'LUNA',
    fixerQuote:
      'LUNA: Sea breeze, warm tires — clip every Corniche gate and hold it sideways!',
    type: 'touge',
    district: 'coastal',
    districtLabel: 'Amalfi Corniche',
    startPoint: { x: -270, z: 90 }, // Amalfi Corniche NW Overlook
    color: '#2ea3b2',
    reward: 1400,
    timeLimit: 60,
    driftTarget: 600,
    checkpoints: [
      { x: -270, z: 180, label: 'Cliffside Turn-In', radius: 15 },
      { x: -225, z: 222, label: 'Corniche Hairpin', radius: 15 },
      { x: -135, z: 264, label: 'Seafront Drift Strip', radius: 16 },
      { x: -45, z: 264, label: 'Marina Sweep', radius: 16 },
      { x: -90, z: 180, label: 'Cove S-Curve', radius: 15 },
      { x: 0, z: 90, label: 'Belvedere Finish', radius: 17 },
    ],
  },
  {
    id: 'syndicate-turf',
    title: 'Grand Tour Syndicate Run',
    subtitle: 'Hit all 4 gold drop arches while dodging Polizia!',
    fixerName: 'THE BOSS',
    fixerQuote:
      'THE BOSS: Four Riviera quarters, four drops, Polizia everywhere. Claim the coast.',
    type: 'turf',
    district: 'sakura',
    districtLabel: 'Cross-Riviera',
    startPoint: { x: 0, z: 0 }, // Grand Crossroads
    color: '#c94c7c',
    reward: 2500,
    timeLimit: 95,
    initialHeatStars: 2,
    checkpoints: [
      { x: 180, z: -224, label: 'Piazza del Sole Drop', radius: 16 },
      { x: -180, z: -180, label: 'Villa Quarter Drop', radius: 16 },
      { x: -180, z: 264, label: 'Amalfi Corniche Drop', radius: 16 },
      { x: 180, z: 295, label: 'Porto Vecchio Quay Drop', radius: 18 },
    ],
  },

  // --- V2 EXPANSION MISSIONS (7–10) ---
  {
    id: 'neon-duel',
    title: 'Riviera Street Duel',
    subtitle: 'Beat Vex through all 8 glowing gold gates!',
    fixerName: 'VEX',
    fixerQuote:
      'VEX: Just you, me, and 8 sunlit gates from Villa Quarter to the Corniche. First takes $2,200!',
    type: 'race',
    district: 'downtown',
    districtLabel: 'Villa → Corniche',
    startPoint: { x: -90, z: -270 }, // Villa Quarter North Corso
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
      { x: 0, z: -270, label: 'Grand Terrace Gate', radius: 16 },
      { x: 0, z: -180, label: 'Piazza Approach', radius: 16 },
      { x: 136, z: -180, label: 'Triumphal Arch Entry', radius: 16 },
      { x: 180, z: -136, label: 'Solstice Fountain Sweep', radius: 16 },
      { x: 180, z: 0, label: 'Cypress Boulevard', radius: 16 },
      { x: 0, z: 0, label: 'Grand Crossroads', radius: 16 },
      { x: 0, z: 180, label: 'Harbor Crossing', radius: 16 },
      { x: -180, z: 264, label: 'Amalfi Promenade Finish', radius: 18 },
    ],
  },
  {
    id: 'harbor-stunts',
    title: 'Porto Sky-High Stunts',
    subtitle: 'Hit 3 glowing stunt ramps for 16m+ air!',
    fixerName: 'MARCO',
    fixerQuote:
      'MARCO: Three harbor & coastal ramps, 16 meters minimum each. Soar above the coves!',
    type: 'stunt',
    district: 'docks',
    districtLabel: 'Corniche & Porto',
    startPoint: { x: 90, z: 180 }, // Porto Vecchio South Corso
    color: '#f0b429',
    reward: 1600,
    timeLimit: 80,
    stuntTargetCount: 3,
    stuntMinMeters: 16,
  },
  {
    id: 'syndicate-rampage',
    title: 'Riviera Rampage Chain',
    subtitle: 'Smash 8 hay bales, cones & crates around town!',
    fixerName: 'THE BOSS',
    fixerQuote:
      'THE BOSS: Wreck the bales, tear through 3 Polizia traps, shake the heat, and drift $400!',
    type: 'chain',
    district: 'docks',
    districtLabel: 'Cross-Riviera',
    startPoint: { x: 180, z: 0 }, // Cypress Boulevard between Piazza & Porto
    color: '#d9534f',
    reward: 3000,
    timeLimit: 135,
    chainConfig: {
      stage1SmashTarget: 8,
      stage1HeatStars: 2,
      stage2Checkpoints: [
        { x: 180, z: 180, label: 'Porto Vecchio Trap', radius: 16 },
        { x: 0, z: 180, label: 'South Quay Gate', radius: 16 },
        { x: -180, z: 0, label: 'Villa Escape Gate', radius: 17 },
      ],
      stage2HeatStars: 3,
      stage3DriftTarget: 400,
    },
  },
  {
    id: 'midnight-gp',
    title: 'Riviera Grand Prix',
    subtitle: 'Finish top 3 across the 10-gate Riviera circuit!',
    fixerName: 'SORA',
    fixerQuote:
      'SORA: Four cars, ten gates, every quarter of the coast. Top three get paid — 1st takes $3,800!',
    type: 'race',
    district: 'sakura',
    districtLabel: '4-Quarter Circuit',
    startPoint: { x: 180, z: -295 }, // Piazza del Sole North Boulevard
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
      { x: 0, z: -360, label: 'North Terrace Straight', radius: 16 },
      { x: -180, z: -360, label: 'Villa Skyline', radius: 16 },
      { x: -180, z: -180, label: 'Via Roma Apex', radius: 16 },
      { x: -180, z: 0, label: 'West Cypress Chicane', radius: 16 },
      { x: -270, z: 180, label: 'Corniche Cliff Hairpin', radius: 16 },
      { x: -180, z: 264, label: 'Seafront Promenade', radius: 16 },
      { x: 0, z: 264, label: 'Harbor Bridge', radius: 16 },
      { x: 180, z: 295, label: 'Porto Vecchio Quay', radius: 16 },
      { x: 180, z: 0, label: 'Marina Sprint', radius: 16 },
      { x: 180, z: -136, label: 'Piazza del Sole Finish', radius: 18 },
    ],
  },
];

export function getMissionById(id: string): MissionDefinition | undefined {
  return MISSIONS.find((m) => m.id === id);
}
