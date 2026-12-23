import {
  BoxCollider,
  DistrictId,
  JumpRamp,
  MinimapRoad,
  MinimapRoundabout,
  MinimapWater,
  ROUNDABOUT_CENTER,
  WORLD_HALF_SIZE,
} from '../types';

export interface RoadSegment {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  district: DistrictId;
  hasArrows?: boolean;
  isMainArterial?: boolean;
}

export interface RoundaboutDef {
  id: string;
  x: number;
  z: number;
  innerR: number;
  outerR: number;
  driftInnerR: number;
  driftOuterR: number;
  isHero: boolean;
}

export type DriftZoneDef =
  | {
      id: string;
      kind: 'ring';
      cx: number;
      cz: number;
      innerR: number;
      outerR: number;
      startAngle?: number;
      endAngle?: number;
    }
  | {
      id: string;
      kind: 'strip';
      x1: number;
      z1: number;
      x2: number;
      z2: number;
      width: number;
    };

export interface SidewalkBlockDef {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  district: DistrictId;
  hasGrassInner?: boolean;
}

export type BuildingKind = 'townhome' | 'shop' | 'modern' | 'warehouse' | 'beach_hut';

export interface BuildingDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  kind: BuildingKind;
  district: DistrictId;
  wallColor: string;
  roofColor: string;
  pitchedRoof: boolean;
  floors: number;
  awningSide?: 'north' | 'south' | 'east' | 'west';
  awningColor?: string;
  hasACUnit?: boolean;
}

export interface ContainerDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  yBase: number;
  color: string;
  code: string;
  addCollider: boolean;
}

export interface CraneDef {
  x: number;
  z: number;
  rotY: number;
  color: string;
}

export interface TreeDef {
  x: number;
  z: number;
  kind: 'green' | 'sakura' | 'palm';
  scale: number;
  seed: number;
  inPlanter?: boolean;
}

export interface StreetLampDef {
  x: number;
  z: number;
  rotY: number;
  hasBanner: boolean;
  bannerColor: string;
}

export interface CrosswalkDef {
  x: number;
  z: number;
  width: number;
  depth: number;
  rotY: number;
  hasYieldTeeth?: boolean;
  yieldOffsetZ?: number;
}

export interface RoadArrowDef {
  x: number;
  z: number;
  rotY: number;
}

export interface AsphaltPadDef {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WorldMapData {
  roads: RoadSegment[];
  roundabouts: RoundaboutDef[];
  asphaltPads: AsphaltPadDef[];
  driftZones: DriftZoneDef[];
  jumpRamps: JumpRamp[];
  waterZones: MinimapWater[];
  sidewalks: SidewalkBlockDef[];
  buildings: BuildingDef[];
  containers: ContainerDef[];
  cranes: CraneDef[];
  trees: TreeDef[];
  streetLamps: StreetLampDef[];
  crosswalks: CrosswalkDef[];
  arrows: RoadArrowDef[];
  colliders: BoxCollider[];
}

export const LANDMARK_SPOTS = {
  syndicateTower: { x: -46.5, z: -134, halfW: 16, halfD: 16, height: 50 },
  toriiGate: { x: 116, z: -180, pillarOffsetZ: 16.4, pillarRadius: 1.15 },
  koiSpire: { x: ROUNDABOUT_CENTER.x, z: ROUNDABOUT_CENTER.z },
  coastalLighthouse: { x: -298, z: 294, radius: 5.2, height: 32 },
  boardwalkArch: { x: -180, z: 284, halfSpanX: 8.2 },
  cargoShip: { x: 364, z: 148, width: 34, length: 118 },
} as const;

/**
 * 8 big-air cel-shaded stunt jump ramps (2 per district) placed on wide,
 * collider-free open roadways with clear approach and landing runways.
 * Convention: heading = 0 points along +Z (fwdX = sin(heading), fwdZ = cos(heading)).
 */
export const JUMP_RAMPS: JumpRamp[] = [
  // Cherry Blossom Plaza (2)
  {
    id: 'ramp-sakura-blvd',
    name: 'Sakura Boulevard Launch',
    x: 56,
    z: -180,
    heading: Math.PI / 2, // +X East toward Hero Roundabout
    width: 9.5,
    length: 12,
    launchAngleDeg: 22,
    minSpeed: 13,
  },
  {
    id: 'ramp-sakura-south',
    name: 'Sakura South Overpass',
    x: 180,
    z: -64,
    heading: 0, // +Z South toward Industrial Docks
    width: 9.5,
    length: 12,
    launchAngleDeg: 23,
    minSpeed: 13,
  },
  // Downtown (2)
  {
    id: 'ramp-downtown-ave',
    name: 'Midtown Sky Leap',
    x: -180,
    z: -135,
    heading: Math.PI, // -Z North up Downtown Main Ave
    width: 9.5,
    length: 12,
    launchAngleDeg: 22,
    minSpeed: 13,
  },
  {
    id: 'ramp-downtown-plaza',
    name: 'Syndicate Alley Kicker',
    x: -135,
    z: -180,
    heading: Math.PI / 2, // +X East toward Grand Central & Sakura
    width: 9.5,
    length: 12,
    launchAngleDeg: 22,
    minSpeed: 13,
  },
  // Coastal Highway (2)
  {
    id: 'ramp-coastal-beach',
    name: 'Sunset Beach Mega-Ramp',
    x: -130,
    z: 264,
    heading: -Math.PI / 2, // -X West along Beachfront Highway
    width: 10,
    length: 13,
    launchAngleDeg: 25,
    minSpeed: 13,
  },
  {
    id: 'ramp-coastal-touge',
    name: 'Palm Touge Launcher',
    x: -270,
    z: 135,
    heading: 0, // +Z South down West Beach Blvd
    width: 9.5,
    length: 12,
    launchAngleDeg: 23,
    minSpeed: 13,
  },
  // Industrial Docks (2)
  {
    id: 'ramp-docks-quay',
    name: 'Harbor Pier Mega-Jump',
    x: 115,
    z: 295,
    heading: Math.PI / 2, // +X East along South Quay waterfront
    width: 10,
    length: 13,
    launchAngleDeg: 25,
    minSpeed: 13,
  },
  {
    id: 'ramp-docks-yard',
    name: 'Container Yard Sky-Jump',
    x: 180,
    z: 95,
    heading: 0, // +Z South down Docks Meridian Ave
    width: 9.5,
    length: 12,
    launchAngleDeg: 24,
    minSpeed: 13,
  },
];

export const HERO_ROUNDABOUT: RoundaboutDef = {
  id: 'cherry-blossom-roundabout',
  x: ROUNDABOUT_CENTER.x, // 180
  z: ROUNDABOUT_CENTER.z, // -180
  innerR: 26,
  outerR: 62,
  driftInnerR: 49,
  driftOuterR: 58,
  isHero: true,
};

export const DOCKS_DRIFT_DONUT: RoundaboutDef = {
  id: 'docks-drift-donut',
  x: 90,
  z: 90,
  innerR: 16,
  outerR: 46,
  driftInnerR: 28,
  driftOuterR: 37,
  isHero: false,
};

export const SPAWN_POINT = {
  x: 112,
  z: -180,
  heading: Math.PI / 2, // +X toward Cherry Blossom Roundabout (heading=0 is +Z)
} as const;

export const DISTRICT_LABELS: Record<DistrictId, string> = {
  downtown: 'DOWNTOWN',
  sakura: 'CHERRY BLOSSOM PLAZA',
  coastal: 'COASTAL HIGHWAY',
  docks: 'INDUSTRIAL DOCKS',
};

export function getDistrictAt(x: number, z: number): { id: DistrictId; label: string } {
  let id: DistrictId;
  if (x < 0 && z < 0) id = 'downtown';
  else if (x >= 0 && z < 0) id = 'sakura';
  else if (x < 0 && z >= 0) id = 'coastal';
  else id = 'docks';
  return { id, label: DISTRICT_LABELS[id] };
}

/**
 * Shortest distance from point (px, pz) to line segment (x1, z1)-(x2, z2),
 * also returning closest point.
 */
export function pointToSegmentDist(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): { dist: number; cx: number; cz: number; t: number } {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) {
    return { dist: Math.hypot(px - x1, pz - z1), cx: x1, cz: z1, t: 0 };
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  const cx = x1 + t * dx;
  const cz = z1 + t * dz;
  return { dist: Math.hypot(px - cx, pz - cz), cx, cz, t };
}

/**
 * Axis-aligned or diagonal road overlap test for a point (with extra clearance margin).
 */
function isPointNearRoad(
  px: number,
  pz: number,
  roads: RoadSegment[],
  roundabouts: RoundaboutDef[],
  asphaltPads: AsphaltPadDef[],
  margin = 0,
): boolean {
  for (const r of roads) {
    const halfW = r.width * 0.5 + margin;
    // Fast AABB reject
    const minX = Math.min(r.x1, r.x2) - halfW;
    const maxX = Math.max(r.x1, r.x2) + halfW;
    const minZ = Math.min(r.z1, r.z2) - halfW;
    const maxZ = Math.max(r.z1, r.z2) + halfW;
    if (px < minX || px > maxX || pz < minZ || pz > maxZ) continue;

    // For axis-aligned roads, include square corner extension by width/2 at junctions
    const isHoriz = Math.abs(r.z1 - r.z2) < 0.01;
    const isVert = Math.abs(r.x1 - r.x2) < 0.01;
    if (isHoriz) {
      const ext = r.width * 0.5;
      if (
        px >= Math.min(r.x1, r.x2) - ext - margin &&
        px <= Math.max(r.x1, r.x2) + ext + margin &&
        Math.abs(pz - r.z1) <= halfW
      ) {
        return true;
      }
    } else if (isVert) {
      const ext = r.width * 0.5;
      if (
        pz >= Math.min(r.z1, r.z2) - ext - margin &&
        pz <= Math.max(r.z1, r.z2) + ext + margin &&
        Math.abs(px - r.x1) <= halfW
      ) {
        return true;
      }
    } else {
      const { dist } = pointToSegmentDist(px, pz, r.x1, r.z1, r.x2, r.z2);
      if (dist <= halfW) return true;
    }
  }

  for (const rb of roundabouts) {
    const d = Math.hypot(px - rb.x, pz - rb.z);
    if (d >= Math.max(0, rb.innerR - margin) && d <= rb.outerR + margin) {
      return true;
    }
  }

  for (const pad of asphaltPads) {
    if (
      px >= pad.minX - margin &&
      px <= pad.maxX + margin &&
      pz >= pad.minZ - margin &&
      pz <= pad.maxZ + margin
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Validates that an axis-aligned footprint does not intrude into any road,
 * roundabout asphalt, or open dock drift yard.
 */
function boxOverlapsRoad(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  roads: RoadSegment[],
  roundabouts: RoundaboutDef[],
  asphaltPads: AsphaltPadDef[],
  margin: number,
  allowPads = false,
): boolean {
  const padsToCheck = allowPads ? [] : asphaltPads;
  const stepsX = Math.max(2, Math.ceil((maxX - minX) / 8));
  const stepsZ = Math.max(2, Math.ceil((maxZ - minZ) / 8));
  for (let ix = 0; ix <= stepsX; ix++) {
    const x = minX + ((maxX - minX) * ix) / stepsX;
    for (let iz = 0; iz <= stepsZ; iz++) {
      const z = minZ + ((maxZ - minZ) * iz) / stepsZ;
      if (isPointNearRoad(x, z, roads, roundabouts, padsToCheck, margin)) {
        return true;
      }
      // Also protect Hero Roundabout entire inner + outer sidewalk collar
      if (Math.hypot(x - HERO_ROUNDABOUT.x, z - HERO_ROUNDABOUT.z) < HERO_ROUNDABOUT.outerR + margin + 6) {
        return true;
      }
    }
  }
  return false;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildWorldMapData(): WorldMapData {
  const rand = seededRand(20261222);

  // ---------------------------------------------------------------------------
  // 1. SEAMLESS 4-DISTRICT ROAD NETWORK (width 24-30, zero dead-ends!)
  // ---------------------------------------------------------------------------
  const roads: RoadSegment[] = [
    // Major North-South Arterials (includes x = -180, 0, 180!)
    { id: 'central-ns', x1: 0, z1: -360, x2: 0, z2: 295, width: 30, district: 'downtown', hasArrows: true, isMainArterial: true },
    { id: 'west-main-ns', x1: -180, z1: -360, x2: -180, z2: 264, width: 28, district: 'downtown', hasArrows: true, isMainArterial: true },
    { id: 'sakura-north-arm', x1: 180, z1: -360, x2: 180, z2: -236, width: 28, district: 'sakura', hasArrows: true, isMainArterial: true },
    { id: 'sakura-docks-ns', x1: 180, z1: -124, x2: 180, z2: 295, width: 28, district: 'docks', hasArrows: true, isMainArterial: true },

    // Secondary North-South Avenues & Perimeter Loops
    { id: 'downtown-west-ns', x1: -310, z1: -360, x2: -310, z2: 0, width: 26, district: 'downtown', hasArrows: true },
    { id: 'downtown-mid-ns', x1: -90, z1: -360, x2: -90, z2: 0, width: 24, district: 'downtown', hasArrows: true },
    { id: 'sakura-east-ns', x1: 320, z1: -360, x2: 320, z2: 0, width: 26, district: 'sakura', hasArrows: true },
    { id: 'coastal-west-ns', x1: -270, z1: 0, x2: -270, z2: 264, width: 26, district: 'coastal', hasArrows: true },
    { id: 'coastal-mid-ns', x1: -90, z1: 0, x2: -90, z2: 264, width: 24, district: 'coastal', hasArrows: true },
    { id: 'docks-east-quay-ns', x1: 295, z1: 0, x2: 295, z2: 295, width: 26, district: 'docks', hasArrows: true },

    // Major East-West Arterials (includes z = -180, 0, 180!)
    { id: 'cross-city-ew', x1: -310, z1: 0, x2: 320, z2: 0, width: 30, district: 'downtown', hasArrows: true, isMainArterial: true },
    { id: 'midtown-sakura-west-ew', x1: -310, z1: -180, x2: 124, z2: -180, width: 28, district: 'sakura', hasArrows: true, isMainArterial: true },
    { id: 'sakura-east-arm-ew', x1: 236, z1: -180, x2: 320, z2: -180, width: 28, district: 'sakura', hasArrows: true, isMainArterial: true },
    { id: 'south-cross-ew', x1: -270, z1: 180, x2: 295, z2: 180, width: 28, district: 'coastal', hasArrows: true, isMainArterial: true },

    // Secondary East-West Streets & Waterfront Boulevards
    { id: 'north-ring-ew', x1: -310, z1: -360, x2: 320, z2: -360, width: 26, district: 'sakura', hasArrows: true },
    { id: 'downtown-north-ew', x1: -310, z1: -270, x2: 0, z2: -270, width: 24, district: 'downtown' },
    { id: 'downtown-south-ew', x1: -310, z1: -90, x2: 0, z2: -90, width: 24, district: 'downtown' },
    { id: 'coastal-mid-ew', x1: -270, z1: 90, x2: 0, z2: 90, width: 24, district: 'coastal' },
    { id: 'coastal-beachfront-ew', x1: -270, z1: 264, x2: 0, z2: 264, width: 28, district: 'coastal', hasArrows: true },
    { id: 'docks-south-quay-ew', x1: 0, z1: 295, x2: 295, z2: 295, width: 28, district: 'docks', hasArrows: true },

    // Sweeping Diagonal Coastal Touge S-Curves!
    { id: 'coastal-scurve-1', x1: -270, z1: 90, x2: -180, z2: 180, width: 24, district: 'coastal', hasArrows: true },
    { id: 'coastal-scurve-2', x1: -270, z1: 180, x2: -180, z2: 264, width: 24, district: 'coastal', hasArrows: true },
    { id: 'coastal-scurve-3', x1: -90, z1: 180, x2: 0, z2: 90, width: 24, district: 'coastal', hasArrows: true },
  ];

  const roundabouts: RoundaboutDef[] = [HERO_ROUNDABOUT, DOCKS_DRIFT_DONUT];

  // Wide open industrial asphalt drift yards in Docks
  const asphaltPads: AsphaltPadDef[] = [
    { minX: 15, maxX: 166, minZ: 15, maxZ: 166 }, // North-West Docks Drift Donut Yard
    { minX: 15, maxX: 166, minZ: 194, maxZ: 281 }, // South-West Docks Container Drift Yard
    { minX: 194, maxX: 282, minZ: 15, maxZ: 166 }, // North-East Docks Container Alleys
    { minX: 194, maxX: 282, minZ: 194, maxZ: 281 }, // South-East Docks Cargo Yard
  ];

  // ---------------------------------------------------------------------------
  // 2. PAINTED MAGENTA WEATHERED DRIFT ZONES (visual paint + 1.5x bonus!)
  // ---------------------------------------------------------------------------
  const driftZones: DriftZoneDef[] = [
    // Signature Hero Cherry Blossom Roundabout Outer Ring (r = 49..58)
    {
      id: 'sakura-hero-ring',
      kind: 'ring',
      cx: HERO_ROUNDABOUT.x,
      cz: HERO_ROUNDABOUT.z,
      innerR: 49,
      outerR: 58,
    },
    // Industrial Docks Drift Donut Ring around (90, 90)
    {
      id: 'docks-donut-ring',
      kind: 'ring',
      cx: DOCKS_DRIFT_DONUT.x,
      cz: DOCKS_DRIFT_DONUT.z,
      innerR: 28,
      outerR: 37,
    },
    // Coastal Sunset Beachfront Sweeper Strip (along z = 264 beachfront highway)
    {
      id: 'coastal-beach-strip',
      kind: 'strip',
      x1: -235,
      z1: 270,
      x2: -35,
      z2: 270,
      width: 9,
    },
    // Coastal Touge Diagonal Hairpin Strip
    {
      id: 'coastal-hairpin-diag',
      kind: 'strip',
      x1: -260,
      z1: 188,
      x2: -188,
      z2: 256,
      width: 9,
    },
    // Downtown Grand Boulevard Drift Strip
    {
      id: 'downtown-ave-strip',
      kind: 'strip',
      x1: -173,
      z1: -250,
      x2: -173,
      z2: -110,
      width: 8.5,
    },
    // Industrial Docks South Quay Drift Straight
    {
      id: 'docks-quay-strip',
      kind: 'strip',
      x1: 75,
      z1: 301,
      x2: 265,
      z2: 301,
      width: 9,
    },
  ];

  // ---------------------------------------------------------------------------
  // 3. WATER ZONES (Coastal Turquoise Ocean + Industrial Harbor)
  // ---------------------------------------------------------------------------
  const waterZones: MinimapWater[] = [
    // West Coastal Ocean (x < -330, z >= 0)
    { x: -WORLD_HALF_SIZE, z: 0, w: WORLD_HALF_SIZE - 330, h: WORLD_HALF_SIZE },
    // South Coastal Ocean (x < 0, z > 315)
    { x: -WORLD_HALF_SIZE, z: 315, w: WORLD_HALF_SIZE, h: WORLD_HALF_SIZE - 315 },
    // East Industrial Harbor (x > 335, z >= 0)
    { x: 335, z: 0, w: WORLD_HALF_SIZE - 335, h: WORLD_HALF_SIZE },
    // South Industrial Harbor (x >= 0, z > 335)
    { x: 0, z: 335, w: WORLD_HALF_SIZE, h: WORLD_HALF_SIZE - 335 },
  ];

  // ---------------------------------------------------------------------------
  // 4. SIDEWALK BLOCKS, BUILDINGS, CONTAINERS, CRANES, TREES, LAMPS & COLLIDERS
  // ---------------------------------------------------------------------------
  const sidewalks: SidewalkBlockDef[] = [];
  const buildings: BuildingDef[] = [];
  const containers: ContainerDef[] = [];
  const cranes: CraneDef[] = [];
  const trees: TreeDef[] = [];
  const streetLamps: StreetLampDef[] = [];
  const colliders: BoxCollider[] = [];

  const pushBuilding = (b: BuildingDef, margin = 4.0): boolean => {
    const minX = b.x - b.w * 0.5;
    const maxX = b.x + b.w * 0.5;
    const minZ = b.z - b.d * 0.5;
    const maxZ = b.z + b.d * 0.5;
    if (boxOverlapsRoad(minX, maxX, minZ, maxZ, roads, roundabouts, asphaltPads, margin, b.district === 'docks')) {
      return false;
    }
    // Check overlap with existing colliders
    for (const c of colliders) {
      if (maxX + 1.5 > c.minX && minX - 1.5 < c.maxX && maxZ + 1.5 > c.minZ && minZ - 1.5 < c.maxZ) {
        return false;
      }
    }
    buildings.push(b);
    colliders.push({ minX, maxX, minZ, maxZ, height: b.h, tag: `building:${b.district}` });
    return true;
  };

  const pushTree = (t: TreeDef, roadMargin = 3.2): boolean => {
    if (isPointNearRoad(t.x, t.z, roads, roundabouts, asphaltPads, roadMargin)) {
      return false;
    }
    for (const c of colliders) {
      if (t.x > c.minX - 2.2 && t.x < c.maxX + 2.2 && t.z > c.minZ - 2.2 && t.z < c.maxZ + 2.2) {
        return false;
      }
    }
    trees.push(t);
    return true;
  };

  const pushLamp = (l: StreetLampDef): void => {
    if (isPointNearRoad(l.x, l.z, roads, roundabouts, [], 0.8)) return;
    for (const c of colliders) {
      if (l.x > c.minX - 1.0 && l.x < c.maxX + 1.0 && l.z > c.minZ - 1.0 && l.z < c.maxZ + 1.0) {
        return;
      }
    }
    streetLamps.push(l);
  };

  // --- WORLD & WATER BOUNDARY COLLIDERS ---
  colliders.push(
    // North outer boundary (well north of z = -360 road edge at -373)
    { minX: -WORLD_HALF_SIZE - 10, maxX: WORLD_HALF_SIZE + 10, minZ: -WORLD_HALF_SIZE - 10, maxZ: -395, height: 12, tag: 'boundary:north' },
    // West north-half boundary (well west of x = -310 road edge at -323)
    { minX: -WORLD_HALF_SIZE - 10, maxX: -378, minZ: -WORLD_HALF_SIZE - 10, maxZ: 2, height: 12, tag: 'boundary:west-north' },
    // East north-half boundary (well east of x = 320 road edge at 333)
    { minX: 382, maxX: WORLD_HALF_SIZE + 10, minZ: -WORLD_HALF_SIZE - 10, maxZ: 2, height: 12, tag: 'boundary:east-north' },
    // West Coastal Ocean surf boundary
    { minX: -WORLD_HALF_SIZE - 10, maxX: -326, minZ: 0, maxZ: WORLD_HALF_SIZE + 10, height: 8, tag: 'water:coastal-west' },
    // South Coastal Ocean surf boundary
    { minX: -WORLD_HALF_SIZE - 10, maxX: 0, minZ: 312, maxZ: WORLD_HALF_SIZE + 10, height: 8, tag: 'water:coastal-south' },
    // East Docks Quay Water boundary
    { minX: 332, maxX: WORLD_HALF_SIZE + 10, minZ: 0, maxZ: WORLD_HALF_SIZE + 10, height: 8, tag: 'water:docks-east' },
    // South Docks Quay Water boundary
    { minX: 0, maxX: WORLD_HALF_SIZE + 10, minZ: 332, maxZ: WORLD_HALF_SIZE + 10, height: 8, tag: 'water:docks-south' },
  );

  // --- HERO ROUNDABOUT CENTER ISLAND COLLIDER (smooth 5-box inscribed circle, r ~ 25.3) ---
  const rcx = HERO_ROUNDABOUT.x;
  const rcz = HERO_ROUNDABOUT.z;
  const islandBoxes: Array<[number, number]> = [
    [24.4, 6.4],
    [6.4, 24.4],
    [21.2, 13.4],
    [13.4, 21.2],
    [17.8, 17.8],
  ];
  for (const [hx, hz] of islandBoxes) {
    colliders.push({
      minX: rcx - hx,
      maxX: rcx + hx,
      minZ: rcz - hz,
      maxZ: rcz + hz,
      height: 5,
      tag: 'roundabout:sakura-island',
    });
  }

  // --- DOCKS DRIFT DONUT CENTER ISLAND COLLIDER (around (90, 90), r ~ 15) ---
  colliders.push({
    minX: DOCKS_DRIFT_DONUT.x - 13,
    maxX: DOCKS_DRIFT_DONUT.x + 13,
    minZ: DOCKS_DRIFT_DONUT.z - 13,
    maxZ: DOCKS_DRIFT_DONUT.z + 13,
    height: 7.5,
    tag: 'docks:donut-island',
  });

  // ---------------------------------------------------------------------------
  // --- ICONIC DISTRICT LANDMARK COLLIDERS (all outside roads & clear of roundabouts!) ---
  const st = LANDMARK_SPOTS.syndicateTower;
  colliders.push({
    minX: st.x - st.halfW,
    maxX: st.x + st.halfW,
    minZ: st.z - st.halfD,
    maxZ: st.z + st.halfD,
    height: st.height,
    tag: 'landmark:syndicate-tower',
  });
  const lh = LANDMARK_SPOTS.coastalLighthouse;
  colliders.push({
    minX: lh.x - lh.radius,
    maxX: lh.x + lh.radius,
    minZ: lh.z - lh.radius,
    maxZ: lh.z + lh.radius,
    height: lh.height,
    tag: 'landmark:coastal-lighthouse',
  });
  const tg = LANDMARK_SPOTS.toriiGate;
  for (const side of [-1, 1]) {
    const pz = tg.z + side * tg.pillarOffsetZ;
    colliders.push({
      minX: tg.x - tg.pillarRadius,
      maxX: tg.x + tg.pillarRadius,
      minZ: pz - tg.pillarRadius,
      maxZ: pz + tg.pillarRadius,
      height: 12,
      tag: 'landmark:torii-pillar',
    });
  }

  // DISTRICT 1: DOWNTOWN (x < 0, z < 0) — dense townhome & shop blocks!
  // ---------------------------------------------------------------------------
  const downtownPalette = ['#e8e1d4', '#c2694f', '#7391ab', '#d8ae5b', '#81a692', '#cf7b6b', '#d9d3c7', '#8f8ba6'];
  const downtownRoofs = ['#753935', '#46515e', '#c8c2b6', '#5e4c49', '#3f4c59'];
  const awningPalette = ['#d4383b', '#228a99'];

  const dtXSpans: Array<[number, number]> = [
    [-297, -194],
    [-166, -102],
    [-78, -15],
  ];
  const dtZSpans: Array<[number, number]> = [
    [-347, -282],
    [-258, -194],
    [-166, -102],
    [-78, -15],
  ];

  for (let bx = 0; bx < dtXSpans.length; bx++) {
    for (let bz = 0; bz < dtZSpans.length; bz++) {
      const [minX, maxX] = dtXSpans[bx];
      const [minZ, maxZ] = dtZSpans[bz];
      const isTowerPlaza = bx === 2 && bz === 2;
      sidewalks.push({ minX, maxX, minZ, maxZ, district: 'downtown', hasGrassInner: !isTowerPlaza });

      if (isTowerPlaza) {
        // Reserve central block for the towering Syndicate Tower + clean plaza streetlamps/trees!
        const lampInset = 2.4;
        pushLamp({ x: minX + lampInset, z: minZ + 12, rotY: Math.PI * 0.5, hasBanner: true, bannerColor: '#cf3438' });
        pushLamp({ x: maxX - lampInset, z: maxZ - 12, rotY: -Math.PI * 0.5, hasBanner: true, bannerColor: '#cf3438' });
        pushLamp({ x: (minX + maxX) * 0.5, z: minZ + lampInset, rotY: Math.PI, hasBanner: true, bannerColor: '#cf3438' });
        pushLamp({ x: (minX + maxX) * 0.5, z: maxZ - lampInset, rotY: 0, hasBanner: true, bannerColor: '#cf3438' });
        pushTree({ x: minX + 6, z: minZ + 6, kind: 'sakura', scale: 1.05, seed: 8801, inPlanter: true }, 2.2);
        pushTree({ x: maxX - 6, z: minZ + 6, kind: 'sakura', scale: 1.05, seed: 8802, inPlanter: true }, 2.2);
        pushTree({ x: minX + 6, z: maxZ - 6, kind: 'green', scale: 1.05, seed: 8803, inPlanter: true }, 2.2);
        pushTree({ x: maxX - 6, z: maxZ - 6, kind: 'green', scale: 1.05, seed: 8804, inPlanter: true }, 2.2);
        continue;
      }

      const bw = maxX - minX;
      const bd = maxZ - minZ;
      const pad = 7.5; // generous tiled stone sidewalk border!
      const innerMinX = minX + pad;
      const innerMaxX = maxX - pad;
      const innerMinZ = minZ + pad;
      const innerMaxZ = maxZ - pad;
      const iw = innerMaxX - innerMinX;
      const id = innerMaxZ - innerMinZ;

      const cols = bw > 80 ? 3 : 2;
      const rows = 2;
      const gap = 3.2;
      const cellW = (iw - gap * (cols - 1)) / cols;
      const cellD = (id - gap * (rows - 1)) / rows;

      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const cx = innerMinX + c * (cellW + gap) + cellW * 0.5;
          const cz = innerMinZ + r * (cellD + gap) + cellD * 0.5;
          const bW = cellW * (0.88 + rand() * 0.1);
          const bD = cellD * (0.86 + rand() * 0.12);
          const floors = 2 + Math.floor(rand() * 3); // 2-4 floors
          const h = floors * 5.2 + 2.5 + rand() * 3.5;
          const isShop = (r === 1 && rand() < 0.65) || (c === 0 && rand() < 0.45);
          const kind: BuildingKind = isShop ? 'shop' : rand() < 0.35 ? 'modern' : 'townhome';
          const pitchedRoof = kind === 'townhome' && rand() < 0.65;
          const wallColor = downtownPalette[Math.floor(rand() * downtownPalette.length)];
          const roofColor = pitchedRoof
            ? downtownRoofs[Math.floor(rand() * 2)]
            : downtownRoofs[2 + Math.floor(rand() * 3)];

          let awningSide: BuildingDef['awningSide'];
          if (isShop) {
            if (r === 1) awningSide = 'south';
            else if (r === 0) awningSide = 'north';
            else if (c === 0) awningSide = 'west';
            else awningSide = 'east';
          }

          pushBuilding(
            {
              x: cx,
              z: cz,
              w: bW,
              d: bD,
              h,
              kind,
              district: 'downtown',
              wallColor,
              roofColor,
              pitchedRoof,
              floors,
              awningSide,
              awningColor: awningPalette[(bx + bz + c + r) % 2],
              hasACUnit: !pitchedRoof && rand() < 0.85,
            },
            4.5,
          );
        }
      }

      // Corner streetlamps with red hanging banners + vibrant green sidewalk trees
      const lampInset = 2.4;
      pushLamp({ x: minX + lampInset, z: minZ + lampInset + 10, rotY: Math.PI * 0.5, hasBanner: true, bannerColor: '#cf3438' });
      pushLamp({ x: maxX - lampInset, z: maxZ - lampInset - 10, rotY: -Math.PI * 0.5, hasBanner: true, bannerColor: '#cf3438' });
      pushLamp({ x: (minX + maxX) * 0.5, z: maxZ - lampInset, rotY: 0, hasBanner: true, bannerColor: '#cf3438' });

      // Sidewalk trees in dark soil planters (matching photo-1!)
      pushTree({ x: minX + 3.8, z: (minZ + maxZ) * 0.5, kind: 'green', scale: 0.95 + rand() * 0.3, seed: bx * 31 + bz * 17, inPlanter: true }, 2.2);
      pushTree({ x: maxX - 3.8, z: minZ + 12, kind: 'green', scale: 0.9 + rand() * 0.25, seed: bx * 43 + bz * 19 + 5, inPlanter: true }, 2.2);
    }
  }

  // Outer West & North Downtown Skyline Backdrop Buildings (frame the edge of the city!)
  for (let z = -345; z <= -35; z += 42) {
    pushBuilding(
      {
        x: -350,
        z,
        w: 32,
        d: 30,
        h: 18 + rand() * 14,
        kind: rand() > 0.4 ? 'townhome' : 'modern',
        district: 'downtown',
        wallColor: downtownPalette[Math.floor(rand() * downtownPalette.length)],
        roofColor: '#485361',
        pitchedRoof: rand() < 0.4,
        floors: 4,
        awningSide: 'east',
        awningColor: awningPalette[Math.floor(rand() * 2)],
        hasACUnit: true,
      },
      5.0,
    );
  }
  for (let x = -305; x <= -25; x += 44) {
    pushBuilding(
      {
        x,
        z: -386,
        w: 32,
        d: 18,
        h: 17 + rand() * 12,
        kind: 'modern',
        district: 'downtown',
        wallColor: downtownPalette[Math.floor(rand() * downtownPalette.length)],
        roofColor: '#c9c3b8',
        pitchedRoof: false,
        floors: 4,
        hasACUnit: true,
      },
      5.0,
    );
  }

  // ---------------------------------------------------------------------------
  // DISTRICT 2: CHERRY BLOSSOM PLAZA (x >= 0, z < 0) — Hero Roundabout & Sakura Shops!
  // ---------------------------------------------------------------------------
  const sakuraPalette = ['#efe7da', '#f2dcd4', '#e8d7be', '#c77a66', '#83a4b5', '#92b09c'];
  const sakuraRoofs = ['#7d3d3c', '#45515e', '#d0c9bc'];

  // 4 lush plaza quadrants framing the Cherry Blossom Roundabout
  const sakuraBlocks: Array<[number, number, number, number]> = [
    [15, 166, -347, -194], // NW of roundabout
    [194, 307, -347, -194], // NE of roundabout
    [15, 166, -166, -15], // SW of roundabout (visible right beside spawn!)
    [194, 307, -166, -15], // SE of roundabout
  ];

  // Sidewalk corner blocks (clipped cleanly outside roundabout circle visually in WorldBuilder,
  // and sidewalk promenades along the approach boulevards!)
  sidewalks.push(
    // Approach sidewalks lining z = -180 west boulevard (right at player spawn!)
    { minX: 15, maxX: 112, minZ: -206, maxZ: -194, district: 'sakura' },
    { minX: 15, maxX: 112, minZ: -166, maxZ: -154, district: 'sakura' },
    // Approach sidewalks lining x = 180 south boulevard
    { minX: 154, maxX: 166, minZ: -112, maxZ: -15, district: 'sakura' },
    { minX: 194, maxX: 206, minZ: -112, maxZ: -15, district: 'sakura' },
    // Approach sidewalks lining x = 180 north boulevard
    { minX: 154, maxX: 166, minZ: -347, maxZ: -248, district: 'sakura' },
    { minX: 194, maxX: 206, minZ: -347, maxZ: -248, district: 'sakura' },
    // Plaza corner shop pads
    { minX: 15, maxX: 112, minZ: -347, maxZ: -230, district: 'sakura', hasGrassInner: true },
    { minX: 15, maxX: 112, minZ: -130, maxZ: -15, district: 'sakura', hasGrassInner: true },
    { minX: 248, maxX: 307, minZ: -347, maxZ: -230, district: 'sakura', hasGrassInner: true },
    { minX: 248, maxX: 307, minZ: -130, maxZ: -15, district: 'sakura', hasGrassInner: true },
  );

  // Cozy boutique buildings framing the Sakura Plaza quadrants (well clear of r = 74!)
  const sakuraBuildingSpecs: Array<{
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    awning?: BuildingDef['awningSide'];
    awningColor?: string;
    kind?: BuildingKind;
  }> = [
    // Right beside the player's spawn boulevard (z = -180)! Instant eye-candy!
    { x: 45, z: -220, w: 28, d: 22, h: 14, awning: 'south', awningColor: '#d4383b', kind: 'shop' },
    { x: 84, z: -220, w: 26, d: 22, h: 16, awning: 'south', awningColor: '#228a99', kind: 'shop' },
    { x: 45, z: -140, w: 28, d: 22, h: 13, awning: 'north', awningColor: '#228a99', kind: 'shop' },
    { x: 84, z: -140, w: 26, d: 22, h: 15, awning: 'north', awningColor: '#d4383b', kind: 'shop' },

    // NW Sakura Terrace
    { x: 42, z: -315, w: 30, d: 28, h: 18, awning: 'east', awningColor: '#d4383b', kind: 'townhome' },
    { x: 86, z: -315, w: 30, d: 28, h: 15, awning: 'south', awningColor: '#228a99', kind: 'shop' },
    { x: 42, z: -272, w: 28, d: 26, h: 16, awning: 'west', awningColor: '#228a99', kind: 'townhome' },
    { x: 132, z: -318, w: 28, d: 28, h: 14, awning: 'east', awningColor: '#d4383b', kind: 'shop' },

    // SW Sakura Terrace
    { x: 42, z: -48, w: 30, d: 28, h: 17, awning: 'south', awningColor: '#d4383b', kind: 'shop' },
    { x: 86, z: -48, w: 30, d: 28, h: 14, awning: 'south', awningColor: '#228a99', kind: 'townhome' },
    { x: 42, z: -92, w: 28, d: 26, h: 15, awning: 'west', awningColor: '#d4383b', kind: 'townhome' },
    { x: 132, z: -48, w: 26, d: 28, h: 16, awning: 'east', awningColor: '#228a99', kind: 'shop' },

    // NE Sakura Terrace
    { x: 278, z: -315, w: 30, d: 28, h: 15, awning: 'south', awningColor: '#d4383b', kind: 'shop' },
    { x: 278, z: -268, w: 30, d: 28, h: 13, awning: 'west', awningColor: '#228a99', kind: 'townhome' },
    { x: 230, z: -318, w: 26, d: 26, h: 16, awning: 'west', awningColor: '#d4383b', kind: 'shop' },

    // SE Sakura Terrace
    { x: 278, z: -48, w: 30, d: 28, h: 16, awning: 'south', awningColor: '#228a99', kind: 'shop' },
    { x: 278, z: -95, w: 30, d: 28, h: 14, awning: 'west', awningColor: '#d4383b', kind: 'townhome' },
    { x: 230, z: -48, w: 26, d: 26, h: 15, awning: 'west', awningColor: '#228a99', kind: 'shop' },
  ];

  for (let i = 0; i < sakuraBuildingSpecs.length; i++) {
    const s = sakuraBuildingSpecs[i];
    const pitched = i % 3 !== 0;
    pushBuilding(
      {
        x: s.x,
        z: s.z,
        w: s.w,
        d: s.d,
        h: s.h,
        kind: s.kind ?? 'shop',
        district: 'sakura',
        wallColor: sakuraPalette[i % sakuraPalette.length],
        roofColor: sakuraRoofs[i % sakuraRoofs.length],
        pitchedRoof: pitched,
        floors: Math.max(2, Math.round(s.h / 5)),
        awningSide: s.awning,
        awningColor: s.awningColor ?? '#d4383b',
        hasACUnit: !pitched,
      },
      5.5,
    );
  }

  // Outer East & North Sakura Backdrop Shops
  for (let z = -340; z <= -35; z += 44) {
    pushBuilding(
      {
        x: 356,
        z,
        w: 28,
        d: 30,
        h: 13 + rand() * 8,
        kind: 'shop',
        district: 'sakura',
        wallColor: sakuraPalette[Math.floor(rand() * sakuraPalette.length)],
        roofColor: sakuraRoofs[Math.floor(rand() * sakuraRoofs.length)],
        pitchedRoof: rand() < 0.6,
        floors: 3,
        awningSide: 'west',
        awningColor: awningPalette[Math.floor(rand() * 2)],
      },
      5.0,
    );
  }

  // Hero Roundabout Center Island CHERRY BLOSSOM TREES! (inside r < 14, placed directly)
  const islandTreeAngles = [0.2, 1.45, 2.75, 4.05, 5.25];
  for (let i = 0; i < islandTreeAngles.length; i++) {
    const a = islandTreeAngles[i];
    const r = i === 0 ? 3.5 : 10.5;
    trees.push({
      x: rcx + Math.cos(a) * r,
      z: rcz + Math.sin(a) * r,
      kind: i === 2 ? 'green' : 'sakura',
      scale: i === 0 ? 1.55 : 1.2 + (i % 2) * 0.18,
      seed: 900 + i * 37,
    });
  }

  // Outer Roundabout Plaza Ring: Cherry Blossom Trees & Banner Streetlamps! (r = 66..71, skipping N/S/E/W road openings!)
  const ringCount = 16;
  for (let i = 0; i < ringCount; i++) {
    const angle = (i / ringCount) * Math.PI * 2 + Math.PI / 16;
    // Skip angles close to 0, PI/2, PI, 3PI/2 where approach roads enter!
    const modQuarter = Math.abs(((angle + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4);
    if (modQuarter < 0.27) continue;

    const lx = rcx + Math.cos(angle) * 65.5;
    const lz = rcz + Math.sin(angle) * 65.5;
    pushLamp({
      x: lx,
      z: lz,
      rotY: Math.atan2(rcx - lx, rcz - lz),
      hasBanner: true,
      bannerColor: '#d1343a',
    });

    const tx = rcx + Math.cos(angle) * 75.5;
    const tz = rcz + Math.sin(angle) * 75.5;
    pushTree(
      {
        x: tx,
        z: tz,
        kind: i % 4 === 0 ? 'green' : 'sakura',
        scale: 1.15 + (i % 3) * 0.15,
        seed: 1200 + i * 53,
        inPlanter: true,
      },
      3.0,
    );
  }

  // Extra lush Sakura Park groves in the 4 quadrants around the roundabout
  for (let qi = 0; qi < sakuraBlocks.length; qi++) {
    const [bMinX, bMaxX, bMinZ, bMaxZ] = sakuraBlocks[qi];
    for (let k = 0; k < 10; k++) {
      const tx = bMinX + 10 + rand() * (bMaxX - bMinX - 20);
      const tz = bMinZ + 10 + rand() * (bMaxZ - bMinZ - 20);
      if (Math.hypot(tx - rcx, tz - rcz) < 70) continue;
      pushTree(
        {
          x: tx,
          z: tz,
          kind: rand() < 0.72 ? 'sakura' : 'green',
          scale: 1.0 + rand() * 0.4,
          seed: 1600 + qi * 100 + k * 17,
        },
        4.0,
      );
    }
  }

  // Streetlamps along Spawn Boulevard (z = -180, x = 25..105)
  for (let x = 28; x <= 104; x += 26) {
    pushLamp({ x, z: -196.5, rotY: 0, hasBanner: true, bannerColor: '#d1343a' });
    pushLamp({ x, z: -163.5, rotY: Math.PI, hasBanner: true, bannerColor: '#d1343a' });
    pushTree({ x: x + 12, z: -201, kind: 'sakura', scale: 1.05, seed: 2100 + x, inPlanter: true }, 2.4);
    pushTree({ x: x + 12, z: -159, kind: 'sakura', scale: 1.05, seed: 2200 + x, inPlanter: true }, 2.4);
  }

  // ---------------------------------------------------------------------------
  // DISTRICT 3: COASTAL HIGHWAY (x < 0, z >= 0) — Turquoise Ocean, Beach Huts & Palms!
  // ---------------------------------------------------------------------------
  const coastalPalette = ['#f7e6c4', '#9de0d6', '#f7b2a8', '#ffe184', '#a8d5f2', '#f2f0ea'];
  const coastalRoofs = ['#f5f2ea', '#d65a4f', '#2e97a8', '#e8a838'];

  // Inland coastal resort villas (auto-validated against diagonal S-curves!)
  const coastalVillaSpots: Array<[number, number, number, number]> = [
    [-225, 45, 26, 20],
    [-135, 45, 28, 22],
    [-46, 45, 28, 22],
    [-135, 135, 24, 20],
    [-135, 224, 26, 20],
    [-46, 224, 28, 22],
    [-26, 154, 18, 16],
  ];
  for (let i = 0; i < coastalVillaSpots.length; i++) {
    const [vx, vz, vw, vd] = coastalVillaSpots[i];
    pushBuilding(
      {
        x: vx,
        z: vz,
        w: vw,
        d: vd,
        h: 9.5 + (i % 3) * 2.5,
        kind: 'shop',
        district: 'coastal',
        wallColor: coastalPalette[i % coastalPalette.length],
        roofColor: coastalRoofs[i % coastalRoofs.length],
        pitchedRoof: true,
        floors: 2,
        awningSide: vz > 180 ? 'south' : 'north',
        awningColor: i % 2 === 0 ? '#228a99' : '#e05848',
      },
      6.0,
    );
  }

  // Pastel Beach Huts lining South Beach (z = 294, right between Beachfront Hwy z=264 and Ocean z=315!)
  const southHutXs = [-250, -216, -142, -108, -72, -36];
  for (let i = 0; i < southHutXs.length; i++) {
    pushBuilding(
      {
        x: southHutXs[i],
        z: 294,
        w: 12,
        d: 10,
        h: 6.2,
        kind: 'beach_hut',
        district: 'coastal',
        wallColor: coastalPalette[(i + 1) % coastalPalette.length],
        roofColor: '#f5f1e6',
        pitchedRoof: true,
        floors: 1,
        awningSide: 'north',
        awningColor: i % 2 === 0 ? '#2299a8' : '#e65a50',
      },
      4.0,
    );
  }

  // Pastel Beach Huts lining West Beach (x = -304, between West Beach Blvd x=-270 and West Ocean x=-330!)
  const westHutZs = [42, 118, 162, 224];
  for (let i = 0; i < westHutZs.length; i++) {
    pushBuilding(
      {
        x: -304,
        z: westHutZs[i],
        w: 10,
        d: 12,
        h: 6.2,
        kind: 'beach_hut',
        district: 'coastal',
        wallColor: coastalPalette[(i + 2) % coastalPalette.length],
        roofColor: '#f5f1e6',
        pitchedRoof: true,
        floors: 1,
        awningSide: 'east',
        awningColor: i % 2 === 0 ? '#e65a50' : '#2299a8',
      },
      4.0,
    );
  }

  // Palm Trees lining the Golden Beach & Coastal Boulevards!
  for (let x = -275; x <= -18; x += 24) {
    if (Math.abs(x - -180) < 16) continue; // Keep pier entrance clear!
    pushTree({ x, z: 284, kind: 'palm', scale: 1.0 + rand() * 0.3, seed: 3100 + x }, 2.6);
  }
  for (let z = 25; z <= 275; z += 26) {
    pushTree({ x: -290, z, kind: 'palm', scale: 1.05 + rand() * 0.25, seed: 3400 + z }, 2.6);
  }
  // Inland scenic palms along coastal curves
  const inlandPalms: Array<[number, number]> = [
    [-218, 128],
    [-242, 152],
    [-198, 212],
    [-232, 240],
    [-58, 112],
    [-34, 134],
    [-154, 72],
    [-112, 72],
    [-156, 200],
    [-112, 242],
  ];
  for (let i = 0; i < inlandPalms.length; i++) {
    pushTree({ x: inlandPalms[i][0], z: inlandPalms[i][1], kind: 'palm', scale: 1.1, seed: 3800 + i * 19 }, 3.5);
  }

  // Coastal boulevard streetlamps
  for (let x = -245; x <= -25; x += 44) {
    pushLamp({ x, z: 247.5, rotY: 0, hasBanner: true, bannerColor: '#20a8b8' });
  }

  // ---------------------------------------------------------------------------
  // DISTRICT 4: INDUSTRIAL DOCKS (x >= 0, z >= 0) — Containers, Warehouses & Cranes!
  // ---------------------------------------------------------------------------
  const containerColors = ['#d93e3c', '#f0b832', '#2b8da3', '#e8782e', '#496a8a'];
  const containerCodes = ['DS-01', 'DS-04', 'KTS-9', 'SYN-7', 'DRF-2'];

  const pushContainerStack = (
    x: number,
    z: number,
    w: number,
    d: number,
    levels: number,
    colorIdx: number,
    skipRoadCheck = false,
  ): void => {
    const minX = x - w * 0.5;
    const maxX = x + w * 0.5;
    const minZ = z - d * 0.5;
    const maxZ = z + d * 0.5;
    if (!skipRoadCheck && boxOverlapsRoad(minX, maxX, minZ, maxZ, roads, roundabouts, asphaltPads, 3.0, true)) {
      return;
    }
    const ch = 4.6;
    for (let lv = 0; lv < levels; lv++) {
      const ci = (colorIdx + lv * 2) % containerColors.length;
      containers.push({
        x,
        z,
        w,
        d,
        h: ch,
        yBase: lv * ch,
        color: containerColors[ci],
        code: containerCodes[ci],
        addCollider: lv === 0,
      });
    }
    if (!skipRoadCheck) {
      colliders.push({ minX, maxX, minZ, maxZ, height: ch * levels, tag: 'docks:container' });
    }
  };

  // Central Drift Donut Island Container Stack at (90, 90) (uses already-pushed island collider!)
  pushContainerStack(90, 86, 18, 6.5, 2, 0, true);
  pushContainerStack(90, 94, 18, 6.5, 1, 1, true);

  // Corner Container Stacks framing the NW Docks Drift Donut Yard (leaving massive 45u drift alleys!)
  pushContainerStack(34, 34, 20, 7, 2, 2);
  pushContainerStack(146, 34, 20, 7, 2, 3);
  pushContainerStack(34, 146, 20, 7, 2, 0);
  pushContainerStack(146, 146, 20, 7, 1, 1);

  // East Docks Container Yard (x = 194..282, z = 15..166): wide 24-unit drift alleys between stacks!
  pushContainerStack(220, 44, 22, 7.2, 2, 0);
  pushContainerStack(220, 53, 22, 7.2, 1, 1);
  pushContainerStack(262, 48, 7.2, 22, 2, 2);

  pushContainerStack(220, 128, 22, 7.2, 2, 3);
  pushContainerStack(262, 128, 7.2, 22, 2, 4);

  // South-West Docks Container & Warehouse Yard (x = 15..166, z = 194..281)
  pushBuilding(
    {
      x: 56,
      z: 238,
      w: 44,
      d: 32,
      h: 15,
      kind: 'warehouse',
      district: 'docks',
      wallColor: '#8d96a1',
      roofColor: '#4c5663',
      pitchedRoof: true,
      floors: 2,
      hasACUnit: false,
    },
    6.0,
  );
  pushContainerStack(126, 220, 22, 7.2, 2, 1);
  pushContainerStack(126, 256, 22, 7.2, 2, 2);

  // South-East Docks Warehouse & Container Yard (x = 194..282, z = 194..281)
  pushBuilding(
    {
      x: 238,
      z: 238,
      w: 44,
      d: 32,
      h: 16,
      kind: 'warehouse',
      district: 'docks',
      wallColor: '#99897c',
      roofColor: '#49525e',
      pitchedRoof: true,
      floors: 2,
      hasACUnit: false,
    },
    6.0,
  );

  // 3 Tall Stylized Dock Gantry Cranes along the Harbor Water Edge (clear of quay roads!)
  cranes.push(
    { x: 320, z: 72, rotY: Math.PI * 0.5, color: '#f0b829' },
    { x: 320, z: 222, rotY: Math.PI * 0.5, color: '#dc453a' },
    { x: 225, z: 320, rotY: 0, color: '#f0b829' },
  );
  for (const cr of cranes) {
    colliders.push({
      minX: cr.x - 6,
      maxX: cr.x + 6,
      minZ: cr.z - 6,
      maxZ: cr.z + 6,
      height: 28,
      tag: 'docks:crane',
    });
  }

  // Dockside industrial streetlamps
  for (let z = 30; z <= 270; z += 60) {
    pushLamp({ x: 311, z, rotY: -Math.PI * 0.5, hasBanner: false, bannerColor: '#f0b829' });
  }
  for (let x = 35; x <= 265; x += 58) {
    pushLamp({ x, z: 311, rotY: Math.PI, hasBanner: false, bannerColor: '#f0b829' });
  }

  // ---------------------------------------------------------------------------
  // 5. CROSSWALKS, YIELD SHARK-TEETH & ROAD ARROWS (matching photo-1..3!)
  // ---------------------------------------------------------------------------
  const crosswalks: CrosswalkDef[] = [
    // 4 Hero Roundabout entrances with crosswalk + white yield shark-teeth triangles!
    { x: rcx - 67, z: rcz, width: 26, depth: 6.5, rotY: Math.PI * 0.5, hasYieldTeeth: true, yieldOffsetZ: 5.5 },
    { x: rcx + 67, z: rcz, width: 26, depth: 6.5, rotY: -Math.PI * 0.5, hasYieldTeeth: true, yieldOffsetZ: 5.5 },
    { x: rcx, z: rcz - 67, width: 26, depth: 6.5, rotY: 0, hasYieldTeeth: true, yieldOffsetZ: 5.5 },
    { x: rcx, z: rcz + 67, width: 26, depth: 6.5, rotY: Math.PI, hasYieldTeeth: true, yieldOffsetZ: 5.5 },

    // Major Downtown & Cross-City Intersections
    { x: -180, z: -180 + 18, width: 25, depth: 5.5, rotY: 0 },
    { x: -180, z: -180 - 18, width: 25, depth: 5.5, rotY: 0 },
    { x: -180 + 18, z: -180, width: 25, depth: 5.5, rotY: Math.PI * 0.5 },
    { x: -180 - 18, z: -180, width: 25, depth: 5.5, rotY: Math.PI * 0.5 },

    { x: -90, z: -180 + 18, width: 22, depth: 5.0, rotY: 0 },
    { x: -90, z: -90 + 16, width: 22, depth: 5.0, rotY: 0 },
    { x: 0, z: -180 + 18, width: 26, depth: 5.5, rotY: 0 },
    { x: 0, z: -180 - 18, width: 26, depth: 5.5, rotY: 0 },
    { x: 18, z: -180, width: 25, depth: 5.5, rotY: Math.PI * 0.5 },
    { x: -18, z: -180, width: 25, depth: 5.5, rotY: Math.PI * 0.5 },

    { x: 0, z: 18, width: 26, depth: 5.5, rotY: 0 },
    { x: 0, z: -18, width: 26, depth: 5.5, rotY: 0 },
    { x: -180, z: 18, width: 25, depth: 5.5, rotY: 0 },
    { x: 180, z: 18, width: 25, depth: 5.5, rotY: 0 },
    { x: -180, z: 180 + 18, width: 25, depth: 5.5, rotY: 0 },
    { x: 180, z: 180 + 18, width: 25, depth: 5.5, rotY: 0 },
  ];

  const arrows: RoadArrowDef[] = [];
  // Roundabout tangential arrows (counter-clockwise drift flow, matching photo-2 & photo-3!)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const ar = 38;
    const ax = rcx + Math.cos(a) * ar;
    const az = rcz + Math.sin(a) * ar;
    // Tangent along counter-clockwise
    arrows.push({ x: ax, z: az, rotY: -a });
  }
  // Avenue directional lane arrows (matching photo-1!)
  const straightArrowPairs: Array<{ x: number; z: number; horiz: boolean }> = [
    { x: 55, z: -180, horiz: true },
    { x: 92, z: -180, horiz: true },
    { x: -45, z: -180, horiz: true },
    { x: -135, z: -180, horiz: true },
    { x: -245, z: -180, horiz: true },
    { x: -180, z: -225, horiz: false },
    { x: -180, z: -135, horiz: false },
    { x: -180, z: -45, horiz: false },
    { x: 0, z: -90, horiz: false },
    { x: 0, z: 90, horiz: false },
    { x: 180, z: -60, horiz: false },
    { x: 180, z: 90, horiz: false },
    { x: -135, z: 264, horiz: true },
    { x: -45, z: 264, horiz: true },
    { x: 90, z: 180, horiz: true },
    { x: 240, z: 295, horiz: true },
  ];
  for (const p of straightArrowPairs) {
    if (p.horiz) {
      arrows.push({ x: p.x, z: p.z - 6.5, rotY: -Math.PI * 0.5 });
      arrows.push({ x: p.x, z: p.z + 6.5, rotY: Math.PI * 0.5 });
    } else {
      arrows.push({ x: p.x - 6.5, z: p.z, rotY: 0 });
      arrows.push({ x: p.x + 6.5, z: p.z, rotY: Math.PI });
    }
  }

  return {
    roads,
    roundabouts,
    asphaltPads,
    driftZones,
    jumpRamps: JUMP_RAMPS,
    waterZones,
    sidewalks,
    buildings,
    containers,
    cranes,
    trees,
    streetLamps,
    crosswalks,
    arrows,
    colliders,
  };
}

/**
 * Spatial query: is point (x, z) currently inside any painted Magenta Drift Zone?
 */
export function queryIsInDriftZone(x: number, z: number, driftZones: DriftZoneDef[]): boolean {
  for (const dz of driftZones) {
    if (dz.kind === 'ring') {
      const dist = Math.hypot(x - dz.cx, z - dz.cz);
      if (dist >= dz.innerR - 0.8 && dist <= dz.outerR + 0.8) {
        return true;
      }
    } else {
      const { dist } = pointToSegmentDist(x, z, dz.x1, dz.z1, dz.x2, dz.z2);
      if (dist <= dz.width * 0.5 + 0.8) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Spatial query: is point (x, z) on drivable asphalt road or dock drift yard?
 */
export function queryIsOnRoad(x: number, z: number, map: WorldMapData): boolean {
  for (const c of map.colliders) {
    if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
      return false;
    }
  }
  return isPointNearRoad(x, z, map.roads, map.roundabouts, map.asphaltPads, 0);
}

/**
 * Finds the nearest drivable road center point + road heading (useful for unstuck / busted respawn!).
 */
export function queryNearestRoadPoint(
  x: number,
  z: number,
  map: WorldMapData,
): { x: number; z: number; heading: number } {
  let bestDist = Infinity;
  let bestX: number = SPAWN_POINT.x;
  let bestZ: number = SPAWN_POINT.z;
  let bestHeading: number = SPAWN_POINT.heading;

  for (const r of map.roads) {
    const res = pointToSegmentDist(x, z, r.x1, r.z1, r.x2, r.z2);
    if (res.dist < bestDist) {
      bestDist = res.dist;
      bestX = res.cx;
      bestZ = res.cz;
      bestHeading = Math.atan2(r.x2 - r.x1, r.z2 - r.z1);
    }
  }

  for (const rb of map.roundabouts) {
    const midR = (rb.innerR + rb.outerR) * 0.5;
    const dx = x - rb.x;
    const dz = z - rb.z;
    const d = Math.hypot(dx, dz) || 1;
    const radialDist = Math.abs(d - midR);
    if (radialDist < bestDist) {
      bestDist = radialDist;
      const angle = Math.atan2(dz, dx);
      bestX = rb.x + Math.cos(angle) * midR;
      bestZ = rb.z + Math.sin(angle) * midR;
      // Tangent heading counter-clockwise
      bestHeading = Math.atan2(-Math.sin(angle), Math.cos(angle));
    }
  }

  return { x: bestX, z: bestZ, heading: bestHeading };
}

/**
 * Converts map data into clean static minimap geometry for MinimapRenderer.
 */
export function buildMinimapStaticData(map: WorldMapData): {
  roads: MinimapRoad[];
  roundabouts: MinimapRoundabout[];
  waterZones: MinimapWater[];
} {
  return {
    roads: map.roads.map((r) => ({
      x1: r.x1,
      z1: r.z1,
      x2: r.x2,
      z2: r.z2,
      width: r.width,
    })),
    roundabouts: map.roundabouts.map((rb) => ({
      x: rb.x,
      z: rb.z,
      innerR: rb.innerR,
      outerR: rb.outerR,
    })),
    waterZones: map.waterZones.map((w) => ({ ...w })),
  };
}
