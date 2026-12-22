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
 * The 6 repeatable GTA-inspired mini-missions spread across all 4 districts.
 * Every beacon, checkpoint, and safehouse sits cleanly on MapLayout.ts roads.
 */
export const MISSIONS: MissionDefinition[] = [
  {
    id: 'sakura-drift',
    title: 'Sakura Drift Showdown',
    subtitle: 'Bank $1,200 in drift cash around Cherry Blossom Plaza',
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
    subtitle: 'Hit 5 timed delivery drops from Downtown to Coastal Boardwalk',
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
    subtitle: 'Smash 15 street props across Downtown & Sakura Plaza',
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
    subtitle: 'Escape 3-star Police Heat and reach the Downtown Safehouse',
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
    subtitle: 'Blaze through 6 coastal gates while banking $600 drift cash',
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
    subtitle: 'Hit all 4 District Drop Zones with 2-star Police Heat on your tail',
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
];

export function getMissionById(id: string): MissionDefinition | undefined {
  return MISSIONS.find((m) => m.id === id);
}
