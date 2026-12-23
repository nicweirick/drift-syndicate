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
 * Hero Cherry Blossom Roundabout & Industrial Docks Drift Donut constants
 * aligned 1:1 with MapLayout.ts.
 */
export const ROUNDABOUT_DRIVABLE_RADIUS = 44;
export const ROUNDABOUT_INNER_CLEAR_RADIUS = 29;
export const DOCKS_DONUT_CENTER = { x: 90, z: 90 } as const;
export const DOCKS_DONUT_DRIVABLE_RADIUS = 32;
export const DOCKS_DONUT_INNER_CLEAR_RADIUS = 19;

/**
 * Full connected drivable road centerline network aligned with MapLayout.ts
 * (width 24-30 units across all 4 districts).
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
  // Sweeping Diagonal Coastal Touge S-Curves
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

  // Hero Cherry Blossom Roundabout center grass island
  const dxR = x - ROUNDABOUT_CENTER.x;
  const dzR = z - ROUNDABOUT_CENTER.z;
  if (dxR * dxR + dzR * dzR < (ROUNDABOUT_INNER_CLEAR_RADIUS + padding) ** 2) {
    return true;
  }

  // Industrial Docks Drift Donut center island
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

  // Check Hero Roundabout ring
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

  // Check Docks Drift Donut ring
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
 * All 10 repeatable GTA-inspired mini-missions spread across the 4 districts
 * (6 V1 classics + 4 V2 races, stunt showcase, and multi-stage rampage chain).
 * Every beacon, checkpoint, and safehouse sits cleanly on MapLayout.ts roads.
 */
export const MISSIONS: MissionDefinition[] = [
  {
    id: 'sakura-drift',
    title: 'Sakura Drift Showdown',
    subtitle: 'Hold DRIFT + steer to slide! (Pink ring = 1.5×)',
    fixerName: 'SORA',
    fixerQuote:
      'SORA: Show the Plaza some real smoke — bank $1,200 before the crowd leaves!',
    type: 'drift',
    district: 'sakura',
    districtLabel: 'Cherry Blossom Plaza',
    startPoint: { x: 180, z: -136 }, // South arc of Hero Roundabout (r = 44)
    color: '#ff4da6',
    reward: 900,
    timeLimit: 50,
    driftTarget: 1200,
  },
  {
    id: 'midnight-courier',
    title: 'Midnight Courier',
    subtitle: 'Drive through all 5 glowing gold checkpoint arches!',
    fixerName: 'VEX',
    fixerQuote: "VEX: Hot briefcase. Five drops. Don't scratch the leather.",
    type: 'courier',
    district: 'downtown',
    districtLabel: 'Downtown',
    startPoint: { x: -180, z: -180 }, // Downtown central avenue intersection
    color: '#00d9ff',
    reward: 1100,
    timeLimit: 65,
    checkpoints: [
      { x: -180, z: -90, label: 'Midtown Alley Drop', radius: 15 },
      { x: -90, z: 0, label: 'Central Crossing', radius: 15 },
      { x: 0, z: 90, label: 'South Avenue Gate', radius: 15 },
      { x: -90, z: 180, label: 'Sunset Boulevard', radius: 15 },
      { x: -180, z: 264, label: 'Coastal Boardwalk', radius: 17 },
    ],
  },
  {
    id: 'coneageddon',
    title: 'Coneageddon',
    subtitle: 'Smash 15 cones, crates & hydrants around town!',
    fixerName: 'RICKY',
    fixerQuote:
      "RICKY: The city put up new cones. Teach 'em who owns these streets.",
    type: 'smash',
    district: 'downtown',
    districtLabel: 'Downtown & Sakura',
    startPoint: { x: 0, z: -180 }, // Grand Avenue between Downtown & Sakura Plaza
    color: '#ff8c24',
    reward: 1000,
    timeLimit: 50,
    smashTarget: 15,
  },
  {
    id: 'dockside-heist',
    title: 'Dockside Heist Getaway',
    subtitle: 'Lose the cops first, then reach the green Safehouse!',
    fixerName: 'MARCO',
    fixerQuote:
      'MARCO: Alarms just tripped at Pier 9! Lose the heat and get to the safehouse!',
    type: 'getaway',
    district: 'docks',
    districtLabel: 'Industrial Docks',
    startPoint: { x: 180, z: 180 }, // Pier 9 Main Docks Intersection
    color: '#ef4444',
    reward: 1800,
    timeLimit: 120,
    initialHeatStars: 3,
    requireHeatClear: true,
    safehousePoint: {
      x: -180,
      z: -270,
      label: 'Downtown Safehouse',
      radius: 18,
    },
  },
  {
    id: 'coastal-touge',
    title: 'Coastal Touge Burn',
    subtitle: 'Hit all 6 gold arches + drift $600 along the coast!',
    fixerName: 'LUNA',
    fixerQuote:
      'LUNA: Ocean breeze, hot tires — hit every gate and keep it sideways!',
    type: 'touge',
    district: 'coastal',
    districtLabel: 'Coastal Highway',
    startPoint: { x: -270, z: 90 }, // Coastal Highway NW Overlook
    color: '#2dd4bf',
    reward: 1400,
    timeLimit: 60,
    driftTarget: 600,
    checkpoints: [
      { x: -270, z: 180, label: 'Cliffside Turn-In', radius: 15 },
      { x: -225, z: 222, label: 'Sunset Hairpin', radius: 15 },
      { x: -135, z: 264, label: 'Beachfront Drift Strip', radius: 16 },
      { x: -45, z: 264, label: 'Boardwalk Sweep', radius: 16 },
      { x: -90, z: 180, label: 'Harbor S-Curve', radius: 15 },
      { x: 0, z: 90, label: 'Bayview Touge Finish', radius: 17 },
    ],
  },
  {
    id: 'syndicate-turf',
    title: 'Syndicate Turf Run',
    subtitle: 'Hit all 4 gold drop arches while dodging cops!',
    fixerName: 'THE BOSS',
    fixerQuote:
      'THE BOSS: Four districts, four drops, cops everywhere. Earn your stripes.',
    type: 'turf',
    district: 'sakura',
    districtLabel: 'Cross-District',
    startPoint: { x: 0, z: 0 }, // Grand Central 4-District Crossroads
    color: '#a855f7',
    reward: 2500,
    timeLimit: 95,
    initialHeatStars: 2,
    checkpoints: [
      { x: 180, z: -224, label: 'Sakura Plaza Drop', radius: 16 },
      { x: -180, z: -180, label: 'Downtown Drop', radius: 16 },
      { x: -180, z: 264, label: 'Coastal Boardwalk Drop', radius: 16 },
      { x: 180, z: 295, label: 'Pier 9 Quay Drop', radius: 18 },
    ],
  },

  // --- V2 EXPANSION MISSIONS (7–10) ---
  {
    id: 'neon-duel',
    title: 'Neon Street Duel',
    subtitle: 'Beat Vex through all 8 glowing gold gates!',
    fixerName: 'VEX',
    fixerQuote:
      'VEX: Just you, me, and 8 neon gates from Downtown to the Coast. First place takes $2,200!',
    type: 'race',
    district: 'downtown',
    districtLabel: 'Downtown → Coast',
    startPoint: { x: -90, z: -270 }, // Downtown North Boulevard
    color: '#00e5ff',
    reward: 2200,
    timeLimit: 95,
    podiumRewards: [2200], // Winner-take-all 1v1 duel!
    rivals: [
      {
        id: 'vex',
        name: 'VEX',
        carId: 'kuro-gt',
        color: '#ff2e97',
        skill: 0.94,
        laneOffset: 4.5,
      },
    ],
    checkpoints: [
      { x: 0, z: -270, label: 'Grand North Gate', radius: 16 },
      { x: 0, z: -180, label: 'Sakura Approach', radius: 16 },
      { x: 136, z: -180, label: 'Plaza Entry', radius: 16 },
      { x: 180, z: -136, label: 'Cherry Blossom Sweep', radius: 16 },
      { x: 180, z: 0, label: 'Eastside Boulevard', radius: 16 },
      { x: 0, z: 0, label: 'Syndicate Crossroads', radius: 16 },
      { x: 0, z: 180, label: 'Harbor Crossing', radius: 16 },
      { x: -180, z: 264, label: 'Boardwalk Finish', radius: 18 },
    ],
  },
  {
    id: 'harbor-stunts',
    title: 'Harbor Sky-High Stunts',
    subtitle: 'Hit 3 glowing stunt ramps for 16m+ air!',
    fixerName: 'MARCO',
    fixerQuote:
      'MARCO: Three harbor & coast ramps, 16 meters minimum each. Launch it into orbit!',
    type: 'stunt',
    district: 'docks',
    districtLabel: 'Coastal & Docks',
    startPoint: { x: 90, z: 180 }, // Docks South Avenue near Pier 9 & Donut
    color: '#facc15',
    reward: 1600,
    timeLimit: 80,
    stuntTargetCount: 3,
    stuntMinMeters: 16,
  },
  {
    id: 'syndicate-rampage',
    title: 'Syndicate Rampage Chain',
    subtitle: 'Smash 8 cones, crates & hydrants around town!',
    fixerName: 'THE BOSS',
    fixerQuote:
      'THE BOSS: Wreck the block, tear through 3 heat traps, shake the cops, and drift $400!',
    type: 'chain',
    district: 'docks',
    districtLabel: 'Cross-District',
    startPoint: { x: 180, z: 0 }, // Eastside Boulevard between Sakura & Docks
    color: '#f97316',
    reward: 3000,
    timeLimit: 135,
    chainConfig: {
      stage1SmashTarget: 8,
      stage1HeatStars: 2,
      stage2Checkpoints: [
        { x: 180, z: 180, label: 'Pier 9 Heat Trap', radius: 16 },
        { x: 0, z: 180, label: 'South Crossing Gate', radius: 16 },
        { x: -180, z: 0, label: 'Westside Escape Gate', radius: 17 },
      ],
      stage2HeatStars: 3,
      stage3DriftTarget: 400,
    },
  },
  {
    id: 'midnight-gp',
    title: 'Midnight Touge GP',
    subtitle: 'Finish top 3 across the 10-gate city circuit!',
    fixerName: 'SORA',
    fixerQuote:
      'SORA: Four cars, ten gates, every district. Top three get paid — 1st takes $3,800!',
    type: 'race',
    district: 'sakura',
    districtLabel: '4-District Circuit',
    startPoint: { x: 180, z: -295 }, // Sakura North Boulevard
    color: '#a855f7',
    reward: 3800,
    timeLimit: 140,
    podiumRewards: [3800, 1800, 900], // 1st, 2nd, 3rd win; 4th fails -> Retry!
    rivals: [
      {
        id: 'sora',
        name: 'SORA',
        carId: 'sakura-gtr',
        color: '#ff4da6',
        skill: 0.96,
        laneOffset: -4.6,
      },
      {
        id: 'luna',
        name: 'LUNA',
        carId: 'valkyrie-outrun',
        color: '#2dd4bf',
        skill: 0.91,
        laneOffset: 4.6,
      },
      {
        id: 'boss',
        name: 'THE BOSS',
        carId: 'golden-apex',
        color: '#ffd23f',
        skill: 1.03,
        laneOffset: 0,
      },
    ],
    checkpoints: [
      { x: 0, z: -360, label: 'North Ring Straight', radius: 16 },
      { x: -180, z: -360, label: 'Downtown Skyline', radius: 16 },
      { x: -180, z: -180, label: 'Midtown Apex', radius: 16 },
      { x: -180, z: 0, label: 'West Avenue Chicane', radius: 16 },
      { x: -270, z: 180, label: 'Coastal Cliff Hairpin', radius: 16 },
      { x: -180, z: 264, label: 'Sunset Beachfront', radius: 16 },
      { x: 0, z: 264, label: 'Harbor Bridge', radius: 16 },
      { x: 180, z: 295, label: 'Pier 9 Quay', radius: 16 },
      { x: 180, z: 0, label: 'Industrial Sprint', radius: 16 },
      { x: 180, z: -136, label: 'Sakura Roundabout Finish', radius: 18 },
    ],
  },
];

export function getMissionById(id: string): MissionDefinition | undefined {
  return MISSIONS.find((m) => m.id === id);
}
