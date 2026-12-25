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
  theme: 'trevi' | 'colosseum' | 'florence' | 'amalfi' | 'como';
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
  kind: 'green' | 'sakura' | 'palm' | 'cypress' | 'lemon' | 'pine';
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

export const ARNO_RIVER = {
  centerX: -245,
  minX: -258,
  maxX: -232,
  minZ: -420,
  maxZ: 0,
} as const;

export const LANDMARK_SPOTS = {
  // Center Piazza Trevi Triumphal Arch spanning South boulevard right ahead of spawn (0, 72)!
  treviArch: { x: 0, z: 64, pillarOffsetX: 16.4, pillarRadius: 1.15 },
  treviFountain: { x: ROUNDABOUT_CENTER.x, z: ROUNDABOUT_CENTER.z },
  colosseum: { x: 180, z: -180 },
  florenceDuomo: { x: -180, z: -180 },
  ponteVecchio: { x: ARNO_RIVER.centerX, z: -180, spanX: 30, roadHalfZ: 14 },
  amalfiBelvedere: { x: -180, z: 180 },
  comoPavilion: { x: 180, z: 180 },
  coastalLighthouse: { x: -298, z: 294, radius: 5.2, height: 32 },
  boardwalkArch: { x: -180, z: 284, halfSpanX: 8.2 },
  comoFerry: { x: 364, z: 148, width: 32, length: 112 },
  // Backwards-compat keys
  syndicateTower: { x: -46.5, z: -134, halfW: 16, halfD: 16, height: 50 },
  toriiGate: { x: 0, z: 64, pillarOffsetZ: 16.4, pillarRadius: 1.15 },
  koiSpire: { x: ROUNDABOUT_CENTER.x, z: ROUNDABOUT_CENTER.z },
  cargoShip: { x: 364, z: 148, width: 32, length: 112 },
} as const;

/**
 * 5 Grand Italian Piazzas (Center Piazza Trevi + 4 Quadrant Piazzas),
 * ALL ringed in sunlit Warm Peach (#FFC8A2) drift paint!
 */
export const HERO_ROUNDABOUT: RoundaboutDef = {
  id: 'piazza-trevi',
  x: ROUNDABOUT_CENTER.x, // 0
  z: ROUNDABOUT_CENTER.z, // 0
  innerR: 26,
  outerR: 60,
  driftInnerR: 47,
  driftOuterR: 56,
  isHero: true,
  theme: 'trevi',
};

export const COLOSSEUM_PIAZZA: RoundaboutDef = {
  id: 'rome-colosseum',
  x: 180,
  z: -180,
  innerR: 28,
  outerR: 62,
  driftInnerR: 49,
  driftOuterR: 58,
  isHero: false,
  theme: 'colosseum',
};

export const FLORENCE_PIAZZA: RoundaboutDef = {
  id: 'florence-duomo',
  x: -180,
  z: -180,
  innerR: 25,
  outerR: 56,
  driftInnerR: 44,
  driftOuterR: 52,
  isHero: false,
  theme: 'florence',
};

export const AMALFI_PIAZZA: RoundaboutDef = {
  id: 'amalfi-belvedere',
  x: -180,
  z: 180,
  innerR: 22,
  outerR: 50,
  driftInnerR: 38,
  driftOuterR: 46,
  isHero: false,
  theme: 'amalfi',
};

export const COMO_PIAZZA: RoundaboutDef = {
  id: 'lake-como-marina',
  x: 180,
  z: 180,
  innerR: 22,
  outerR: 50,
  driftInnerR: 38,
  driftOuterR: 46,
  isHero: false,
  theme: 'como',
};

/** Backwards-compat alias pointing to Lake Como Piazza in SE quadrant */
export const DOCKS_DRIFT_DONUT: RoundaboutDef = COMO_PIAZZA;

/**
 * Player spawns on the grand south approach boulevard facing North (-Z)
 * straight through the Sandstone Triumphal Arch (0, 64) at the sunlit Trevi Fountain (0, 0)!
 */
export const SPAWN_POINT = {
  x: 0,
  z: 72,
  heading: Math.PI, // -Z North straight into Piazza Trevi!
} as const;

/**
 * 8 big-air Stunt Jump Ramps (2 per region), validated 100% clear of all 5 Piazzas & Arno River.
 * All 8 IDs preserved for save/mission compatibility!
 */
export const JUMP_RAMPS: JumpRamp[] = [
  // Rome (2)
  {
    id: 'ramp-sakura-blvd',
    name: 'Via Roma Colosseum Launch',
    x: 88,
    z: -180,
    heading: Math.PI / 2, // +X East toward Colosseum Piazza
    width: 9.5,
    length: 12,
    launchAngleDeg: 22,
    minSpeed: 13,
  },
  {
    id: 'ramp-sakura-south',
    name: 'Via Appia Overpass',
    x: 180,
    z: -68,
    heading: 0, // +Z South toward Lake Como
    width: 9.5,
    length: 12,
    launchAngleDeg: 23,
    minSpeed: 13,
  },
  // Florence (2)
  {
    id: 'ramp-downtown-ave',
    name: 'Florence Duomo Leap',
    x: -180,
    z: -74,
    heading: Math.PI, // -Z North toward Florence Duomo
    width: 9.5,
    length: 12,
    launchAngleDeg: 22,
    minSpeed: 13,
  },
  {
    id: 'ramp-downtown-plaza',
    name: 'Ponte Vecchio Kicker',
    x: -95,
    z: -180,
    heading: Math.PI / 2, // +X East toward Rome
    width: 9.5,
    length: 12,
    launchAngleDeg: 22,
    minSpeed: 13,
  },
  // Amalfi Coast (2)
  {
    id: 'ramp-coastal-beach',
    name: 'Amalfi Beach Mega-Ramp',
    x: -110,
    z: 264,
    heading: -Math.PI / 2, // -X West along Amalfi Beachfront
    width: 10,
    length: 13,
    launchAngleDeg: 25,
    minSpeed: 13,
  },
  {
    id: 'ramp-coastal-touge',
    name: 'Corniche Touge Launcher',
    x: -270,
    z: 118,
    heading: 0, // +Z South down West Amalfi Corniche
    width: 9.5,
    length: 12,
    launchAngleDeg: 23,
    minSpeed: 13,
  },
  // Lake Como (2)
  {
    id: 'ramp-docks-quay',
    name: 'Lake Como Promenade Jump',
    x: 115,
    z: 295,
    heading: Math.PI / 2, // +X East along South Lake Shore
    width: 10,
    length: 13,
    launchAngleDeg: 25,
    minSpeed: 13,
  },
  {
    id: 'ramp-docks-yard',
    name: 'Bellagio Marina Sky-Jump',
    x: 180,
    z: 76,
    heading: 0, // +Z South toward Lake Como Marina Piazza
    width: 9.5,
    length: 12,
    launchAngleDeg: 24,
    minSpeed: 13,
  },
];

export const DISTRICT_LABELS: Record<DistrictId, string> = {
  downtown: 'Florence',
  sakura: 'Rome',
  coastal: 'Amalfi Coast',
  docks: 'Lake Como',
};

export function getDistrictAt(x: number, z: number): { id: DistrictId; label: string } {
  // Center Piazza Trevi gets its iconic Rome hub title!
  if (Math.hypot(x - HERO_ROUNDABOUT.x, z - HERO_ROUNDABOUT.z) <= 72) {
    return { id: 'sakura', label: 'Piazza Trevi' };
  }
  let id: DistrictId;
  if (x < 0 && z < 0) id = 'downtown';
  else if (x >= 0 && z < 0) id = 'sakura';
  else if (x < 0 && z >= 0) id = 'coastal';
  else id = 'docks';
  return { id, label: DISTRICT_LABELS[id] };
}

function pointToSegmentDist(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): { dist: number; projX: number; projZ: number; t: number } {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) {
    return { dist: Math.hypot(px - x1, pz - z1), projX: x1, projZ: z1, t: 0 };
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  const projX = x1 + t * dx;
  const projZ = z1 + t * dz;
  return { dist: Math.hypot(px - projX, pz - projZ), projX, projZ, t };
}

function isPointNearRoad(
  px: number,
  pz: number,
  roads: RoadSegment[],
  roundabouts: RoundaboutDef[],
  asphaltPads: AsphaltPadDef[],
  extraMargin: number,
  includePads = false,
): boolean {
  for (const r of roads) {
    const { dist } = pointToSegmentDist(px, pz, r.x1, r.z1, r.x2, r.z2);
    if (dist < r.width * 0.5 + extraMargin) return true;
  }
  for (const rb of roundabouts) {
    const d = Math.hypot(px - rb.x, pz - rb.z);
    if (d < rb.outerR + extraMargin) return true;
  }
  if (includePads) {
    for (const pad of asphaltPads) {
      if (
        px > pad.minX - extraMargin &&
        px < pad.maxX + extraMargin &&
        pz > pad.minZ - extraMargin &&
        pz < pad.maxZ + extraMargin
      ) {
        return true;
      }
    }
  }
  // Keep Arno River channel clear of buildings/trees!
  if (
    px > ARNO_RIVER.minX - extraMargin &&
    px < ARNO_RIVER.maxX + extraMargin &&
    pz < ARNO_RIVER.maxZ + extraMargin
  ) {
    return true;
  }
  return false;
}

function boxOverlapsRoad(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  roads: RoadSegment[],
  roundabouts: RoundaboutDef[],
  asphaltPads: AsphaltPadDef[],
  margin: number,
  ignorePads = false,
): boolean {
  const sampleXs = [minX, (minX + maxX) * 0.5, maxX];
  const sampleZs = [minZ, (minZ + maxZ) * 0.5, maxZ];
  for (const sx of sampleXs) {
    for (const sz of sampleZs) {
      if (isPointNearRoad(sx, sz, roads, roundabouts, asphaltPads, margin, !ignorePads)) {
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
  const rand = seededRand(20260711);

  const roundabouts: RoundaboutDef[] = [
    HERO_ROUNDABOUT,
    COLOSSEUM_PIAZZA,
    FLORENCE_PIAZZA,
    AMALFI_PIAZZA,
    COMO_PIAZZA,
  ];

  // ---------------------------------------------------------------------------
  // 1. CONNECTED ITALIAN ROAD NETWORK (All 5 Piazzas linked seamlessly!)
  // ---------------------------------------------------------------------------
  const roads: RoadSegment[] = [
    // --- GRAND CENTRAL N-S & E-W ARTERIALS (Converge at Center Piazza Trevi (0,0)!) ---
    { id: 'central-ns-north', x1: 0, z1: -360, x2: 0, z2: -54, width: 28, district: 'sakura', hasArrows: true, isMainArterial: true },
    { id: 'central-ns-south', x1: 0, z1: 54, x2: 0, z2: 295, width: 28, district: 'docks', hasArrows: true, isMainArterial: true },
    { id: 'central-ew-west', x1: -310, z1: 0, x2: -54, z2: 0, width: 28, district: 'downtown', hasArrows: true, isMainArterial: true },
    { id: 'central-ew-east', x1: 54, z1: 0, x2: 320, z2: 0, width: 28, district: 'sakura', hasArrows: true, isMainArterial: true },

    // --- NORTH TRANS-ITALIAN CORRIDOR (Florence Duomo (-180,-180) <-> Rome Colosseum (180,-180)) ---
    { id: 'florence-west-bridge', x1: -310, z1: -180, x2: -230, z2: -180, width: 26, district: 'downtown', hasArrows: true, isMainArterial: true },
    { id: 'florence-rome-link', x1: -130, z1: -180, x2: 124, z2: -180, width: 28, district: 'sakura', hasArrows: true, isMainArterial: true },
    { id: 'rome-east-exit', x1: 236, z1: -180, x2: 320, z2: -180, width: 26, district: 'sakura', hasArrows: true },

    // --- OUTER RING HIGHWAYS ---
    { id: 'north-ring', x1: -310, z1: -360, x2: 320, z2: -360, width: 26, district: 'downtown', isMainArterial: true },
    { id: 'west-ring-florence', x1: -310, z1: -360, x2: -310, z2: 0, width: 26, district: 'downtown', isMainArterial: true },
    { id: 'east-ring-rome', x1: 320, z1: -360, x2: 320, z2: 0, width: 26, district: 'sakura', isMainArterial: true },

    // --- FLORENCE GRID STREETS (NW, crossing Arno River on stone arch bridges!) ---
    { id: 'florence-ns-north', x1: -180, z1: -360, x2: -180, z2: -230, width: 26, district: 'downtown' },
    { id: 'florence-ns-south', x1: -180, z1: -130, x2: -180, z2: 0, width: 26, district: 'downtown', hasArrows: true, isMainArterial: true },
    { id: 'florence-ns-inner', x1: -90, z1: -360, x2: -90, z2: 0, width: 24, district: 'downtown' },
    { id: 'florence-ew-north', x1: -310, z1: -270, x2: 0, z2: -270, width: 24, district: 'downtown' },
    { id: 'florence-ew-south', x1: -310, z1: -90, x2: 0, z2: -90, width: 24, district: 'downtown' },

    // --- ROME COLOSSEUM APPROACH BOULEVARDS (NE) ---
    { id: 'rome-ns-north', x1: 180, z1: -360, x2: 180, z2: -236, width: 26, district: 'sakura', hasArrows: true },
    { id: 'rome-ns-south', x1: 180, z1: -124, x2: 180, z2: 0, width: 26, district: 'sakura', hasArrows: true, isMainArterial: true },

    // --- AMALFI COAST CORNICHE & PIAZZA ROADS (SW) ---
    { id: 'amalfi-west-blvd', x1: -270, z1: 0, x2: -270, z2: 264, width: 26, district: 'coastal', isMainArterial: true },
    { id: 'amalfi-beach-hwy', x1: -270, z1: 264, x2: 0, z2: 264, width: 28, district: 'coastal', hasArrows: true, isMainArterial: true },
    { id: 'amalfi-ns-north', x1: -180, z1: 0, x2: -180, z2: 136, width: 26, district: 'coastal', isMainArterial: true },
    { id: 'amalfi-ns-south', x1: -180, z1: 224, x2: -180, z2: 264, width: 26, district: 'coastal' },
    { id: 'amalfi-ew-west', x1: -270, z1: 180, x2: -224, z2: 180, width: 24, district: 'coastal' },
    { id: 'amalfi-ew-east', x1: -136, z1: 180, x2: 0, z2: 180, width: 24, district: 'coastal' },
    { id: 'amalfi-curve-sw', x1: -270, z1: 180, x2: -180, z2: 264, width: 24, district: 'coastal' },
    { id: 'amalfi-curve-ne', x1: -115, z1: 115, x2: 0, z2: 90, width: 24, district: 'coastal' },

    // --- LAKE COMO LAKESIDE PROMENADES & PIAZZA ROADS (SE) ---
    { id: 'como-east-promenade', x1: 295, z1: 0, x2: 295, z2: 295, width: 26, district: 'docks', isMainArterial: true },
    { id: 'como-south-promenade', x1: 0, z1: 295, x2: 295, z2: 295, width: 28, district: 'docks', hasArrows: true, isMainArterial: true },
    { id: 'como-ns-north', x1: 180, z1: 0, x2: 180, z2: 136, width: 26, district: 'docks', hasArrows: true, isMainArterial: true },
    { id: 'como-ns-south', x1: 180, z1: 224, x2: 180, z2: 295, width: 26, district: 'docks' },
    { id: 'como-ew-west', x1: 0, z1: 180, x2: 136, z2: 180, width: 26, district: 'docks', hasArrows: true },
    { id: 'como-ew-east', x1: 224, z1: 180, x2: 295, z2: 180, width: 26, district: 'docks' },
  ];

  // No concrete dock pads — Lake Como features sunlit lush villa grounds & lakeside stone promenades!
  const asphaltPads: AsphaltPadDef[] = [];

  // ---------------------------------------------------------------------------
  // 2. WARM PEACH (#FFC8A2) PIAZZA DRIFT RINGS & BOULEVARD DRIFT STRIPS!
  // ---------------------------------------------------------------------------
  const driftZones: DriftZoneDef[] = [
    // All 5 Piazza Drift Rings!
    {
      id: 'piazza-trevi-ring',
      kind: 'ring',
      cx: HERO_ROUNDABOUT.x,
      cz: HERO_ROUNDABOUT.z,
      innerR: HERO_ROUNDABOUT.driftInnerR,
      outerR: HERO_ROUNDABOUT.driftOuterR,
    },
    {
      id: 'colosseum-ring',
      kind: 'ring',
      cx: COLOSSEUM_PIAZZA.x,
      cz: COLOSSEUM_PIAZZA.z,
      innerR: COLOSSEUM_PIAZZA.driftInnerR,
      outerR: COLOSSEUM_PIAZZA.driftOuterR,
    },
    {
      id: 'florence-duomo-ring',
      kind: 'ring',
      cx: FLORENCE_PIAZZA.x,
      cz: FLORENCE_PIAZZA.z,
      innerR: FLORENCE_PIAZZA.driftInnerR,
      outerR: FLORENCE_PIAZZA.driftOuterR,
    },
    {
      id: 'amalfi-belvedere-ring',
      kind: 'ring',
      cx: AMALFI_PIAZZA.x,
      cz: AMALFI_PIAZZA.z,
      innerR: AMALFI_PIAZZA.driftInnerR,
      outerR: AMALFI_PIAZZA.driftOuterR,
    },
    {
      id: 'lake-como-ring',
      kind: 'ring',
      cx: COMO_PIAZZA.x,
      cz: COMO_PIAZZA.z,
      innerR: COMO_PIAZZA.driftInnerR,
      outerR: COMO_PIAZZA.driftOuterR,
    },
    // Scenic Boulevard Peach Drift Strips
    {
      id: 'amalfi-beach-strip',
      kind: 'strip',
      x1: -235,
      z1: 270,
      x2: -35,
      z2: 270,
      width: 9,
    },
    {
      id: 'amalfi-hairpin-diag',
      kind: 'strip',
      x1: -260,
      z1: 188,
      x2: -188,
      z2: 256,
      width: 9,
    },
    {
      id: 'florence-rome-strip',
      kind: 'strip',
      x1: -105,
      z1: -173,
      x2: 105,
      z2: -173,
      width: 8.5,
    },
    {
      id: 'como-promenade-strip',
      kind: 'strip',
      x1: 75,
      z1: 301,
      x2: 265,
      z2: 301,
      width: 9,
    },
  ];

  // ---------------------------------------------------------------------------
  // 3. WATER ZONES (Amalfi Sea + Lake Como + Arno River Canal in Florence!)
  // ---------------------------------------------------------------------------
  const waterZones: MinimapWater[] = [
    // West Amalfi Mediterranean Sea (x < -330, z >= 0)
    { x: -WORLD_HALF_SIZE, z: 0, w: WORLD_HALF_SIZE - 330, h: WORLD_HALF_SIZE },
    // South Amalfi Mediterranean Sea (x < 0, z > 315)
    { x: -WORLD_HALF_SIZE, z: 315, w: WORLD_HALF_SIZE, h: WORLD_HALF_SIZE - 315 },
    // East Lake Como Waters (x > 335, z >= 0)
    { x: 335, z: 0, w: WORLD_HALF_SIZE - 335, h: WORLD_HALF_SIZE },
    // South Lake Como Waters (x >= 0, z > 335)
    { x: 0, z: 335, w: WORLD_HALF_SIZE, h: WORLD_HALF_SIZE - 335 },
    // Florence Arno River Canal (x = -258..-232, z = -420..0)
    { x: ARNO_RIVER.minX, z: ARNO_RIVER.minZ, w: ARNO_RIVER.maxX - ARNO_RIVER.minX, h: ARNO_RIVER.maxZ - ARNO_RIVER.minZ },
  ];

  // ---------------------------------------------------------------------------
  // 4. SIDEWALKS, BUILDINGS, TREES, LAMPS & VALIDATED COLLIDERS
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
    if (boxOverlapsRoad(minX, maxX, minZ, maxZ, roads, roundabouts, asphaltPads, margin, true)) {
      return false;
    }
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
    { minX: -WORLD_HALF_SIZE - 20, maxX: WORLD_HALF_SIZE + 20, minZ: -WORLD_HALF_SIZE - 20, maxZ: -395, height: 30, tag: 'boundary:north' },
    { minX: -WORLD_HALF_SIZE - 20, maxX: -395, minZ: -WORLD_HALF_SIZE, maxZ: 0, height: 30, tag: 'boundary:west-north' },
    { minX: 395, maxX: WORLD_HALF_SIZE + 20, minZ: -WORLD_HALF_SIZE, maxZ: 0, height: 30, tag: 'boundary:east-north' },
    // Amalfi Sea & Lake Como water edges
    { minX: -WORLD_HALF_SIZE - 20, maxX: -330, minZ: 0, maxZ: WORLD_HALF_SIZE + 20, height: 15, tag: 'water:amalfi-west' },
    { minX: -WORLD_HALF_SIZE, maxX: 0, minZ: 315, maxZ: WORLD_HALF_SIZE + 20, height: 15, tag: 'water:amalfi-south' },
    { minX: 335, maxX: WORLD_HALF_SIZE + 20, minZ: 0, maxZ: WORLD_HALF_SIZE + 20, height: 15, tag: 'water:como-east' },
    { minX: 0, maxX: WORLD_HALF_SIZE + 20, minZ: 335, maxZ: WORLD_HALF_SIZE + 20, height: 15, tag: 'water:como-south' },
  );

  // Arno River bank colliders ONLY between bridges (z = -360, -270, -180, -90, 0 are wide open bridges!)
  const arnoSpans: Array<[number, number]> = [
    [-345, -285],
    [-255, -195],
    [-165, -105],
    [-75, -16],
  ];
  for (const [zMin, zMax] of arnoSpans) {
    colliders.push({
      minX: ARNO_RIVER.minX + 1,
      maxX: ARNO_RIVER.maxX - 1,
      minZ: zMin,
      maxZ: zMax,
      height: 12,
      tag: 'water:arno-river',
    });
  }

  // --- SMOOTH 5-BOX CIRCULAR ISLAND COLLIDERS FOR ALL 5 GRAND PIAZZAS ---
  const pushCircularIslandCollider = (cx: number, cz: number, innerR: number, height: number, tag: string) => {
    const r = innerR - 0.5;
    colliders.push(
      { minX: cx - r * 0.72, maxX: cx + r * 0.72, minZ: cz - r * 0.72, maxZ: cz + r * 0.72, height, tag },
      { minX: cx - r * 0.96, maxX: cx + r * 0.96, minZ: cz - r * 0.36, maxZ: cz + r * 0.36, height, tag },
      { minX: cx - r * 0.36, maxX: cx + r * 0.36, minZ: cz - r * 0.96, maxZ: cz + r * 0.96, height, tag },
      { minX: cx - r * 0.88, maxX: cx + r * 0.88, minZ: cz - r * 0.52, maxZ: cz + r * 0.52, height, tag },
      { minX: cx - r * 0.52, maxX: cx + r * 0.52, minZ: cz - r * 0.88, maxZ: cz + r * 0.88, height, tag },
    );
  };

  pushCircularIslandCollider(HERO_ROUNDABOUT.x, HERO_ROUNDABOUT.z, HERO_ROUNDABOUT.innerR, 18, 'piazza:trevi');
  pushCircularIslandCollider(COLOSSEUM_PIAZZA.x, COLOSSEUM_PIAZZA.z, COLOSSEUM_PIAZZA.innerR, 18, 'piazza:colosseum');
  pushCircularIslandCollider(FLORENCE_PIAZZA.x, FLORENCE_PIAZZA.z, FLORENCE_PIAZZA.innerR, 24, 'piazza:florence-duomo');
  pushCircularIslandCollider(AMALFI_PIAZZA.x, AMALFI_PIAZZA.z, AMALFI_PIAZZA.innerR, 14, 'piazza:amalfi-belvedere');
  pushCircularIslandCollider(COMO_PIAZZA.x, COMO_PIAZZA.z, COMO_PIAZZA.innerR, 14, 'piazza:como-marina');

  // --- LANDMARK COLLIDERS (Coastal Lighthouse + Piazza Trevi Triumphal Arch Sidewalk Pillars) ---
  const lh = LANDMARK_SPOTS.coastalLighthouse;
  colliders.push({
    minX: lh.x - lh.radius,
    maxX: lh.x + lh.radius,
    minZ: lh.z - lh.radius,
    maxZ: lh.z + lh.radius,
    height: lh.height,
    tag: 'landmark:coastal-lighthouse',
  });
  const ta = LANDMARK_SPOTS.treviArch;
  for (const side of [-1, 1]) {
    const px = ta.x + side * ta.pillarOffsetX;
    colliders.push({
      minX: px - ta.pillarRadius,
      maxX: px + ta.pillarRadius,
      minZ: ta.z - ta.pillarRadius,
      maxZ: ta.z + ta.pillarRadius,
      height: 14,
      tag: 'landmark:trevi-arch-pillar',
    });
  }

  // ---------------------------------------------------------------------------
  // QUADRANT 1: FLORENCE (NW, x < 0, z < 0) — Duomo, Arno River & Tuscan Palazzi!
  // ---------------------------------------------------------------------------
  const florencePalette = ['#f5e8cf', '#ebd1a7', '#e8be8c', '#f3dec0', '#ebc5b2', '#f7edd9', '#e5c496'];
  const terracottaRoofs = ['#c65d3b', '#b84f2f', '#d26d48', '#b55638', '#c96742'];
  const awningPalette = ['#5a3d2b', '#c65d3b', '#52735a'];

  // Clean sidewalk spans avoiding Arno River (-258..-232), Florence Duomo (-180,-180 r=56), & Center Trevi (0,0 r=60)
  const flBlocks: Array<[number, number, number, number]> = [
    [-297, -262, -347, -282],
    [-297, -262, -258, -194],
    [-297, -262, -166, -102],
    [-297, -262, -78, -15],
    [-228, -194, -347, -282],
    [-228, -194, -78, -15],
    [-166, -102, -347, -282],
    [-166, -102, -78, -15],
    [-78, -15, -347, -282],
    [-78, -15, -258, -194],
    [-78, -15, -166, -102],
  ];

  for (let i = 0; i < flBlocks.length; i++) {
    const [minX, maxX, minZ, maxZ] = flBlocks[i];
    sidewalks.push({ minX, maxX, minZ, maxZ, district: 'downtown', hasGrassInner: maxX - minX > 45 });

    const pad = 5.5;
    const iw = maxX - minX - pad * 2;
    const id = maxZ - minZ - pad * 2;
    const cols = iw > 44 ? 2 : 1;
    const rows = id > 44 ? 2 : 1;
    const gap = 3.0;
    const cellW = (iw - gap * (cols - 1)) / cols;
    const cellD = (id - gap * (rows - 1)) / rows;

    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const cx = minX + pad + c * (cellW + gap) + cellW * 0.5;
        const cz = minZ + pad + r * (cellD + gap) + cellD * 0.5;
        const floors = 2 + Math.floor(rand() * 3);
        const h = floors * 5.0 + 2.5 + rand() * 3.2;
        const isShop = rand() < 0.7;
        pushBuilding(
          {
            x: cx,
            z: cz,
            w: Math.min(28, cellW * 0.9),
            d: Math.min(26, cellD * 0.88),
            h,
            kind: isShop ? 'shop' : 'townhome',
            district: 'downtown',
            wallColor: florencePalette[(i + c + r) % florencePalette.length],
            roofColor: terracottaRoofs[(i + c * 2) % terracottaRoofs.length],
            pitchedRoof: true,
            floors,
            awningSide: isShop ? (r === rows - 1 ? 'south' : 'north') : undefined,
            awningColor: awningPalette[(i + c + r) % awningPalette.length],
          },
          4.5,
        );
      }
    }

    pushLamp({ x: minX + 2.4, z: (minZ + maxZ) * 0.5, rotY: Math.PI * 0.5, hasBanner: false, bannerColor: '#e0a028' });
    pushTree(
      {
        x: maxX - 3.6,
        z: minZ + 8,
        kind: i % 2 === 0 ? 'sakura' : 'cypress',
        scale: 1.0 + rand() * 0.25,
        seed: 400 + i * 29,
        inPlanter: true,
      },
      2.4,
    );
  }

  // Florence Duomo Outer Ring Trees (light-pink blossom + slender cypresses!) & Lamps
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    const modQ = Math.abs(((a + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4);
    if (modQ < 0.28) continue;
    const lx = FLORENCE_PIAZZA.x + Math.cos(a) * 60;
    const lz = FLORENCE_PIAZZA.z + Math.sin(a) * 60;
    pushLamp({ x: lx, z: lz, rotY: Math.atan2(FLORENCE_PIAZZA.x - lx, FLORENCE_PIAZZA.z - lz), hasBanner: true, bannerColor: '#e0a028' });
    pushTree(
      {
        x: FLORENCE_PIAZZA.x + Math.cos(a) * 68,
        z: FLORENCE_PIAZZA.z + Math.sin(a) * 68,
        kind: i % 2 === 0 ? 'sakura' : 'cypress',
        scale: 1.1,
        seed: 5100 + i * 17,
        inPlanter: true,
      },
      2.8,
    );
  }

  // Florence outer west & north skyline palazzi
  for (let z = -345; z <= -35; z += 42) {
    pushBuilding(
      {
        x: -350,
        z,
        w: 32,
        d: 30,
        h: 16 + rand() * 10,
        kind: 'townhome',
        district: 'downtown',
        wallColor: florencePalette[Math.floor(rand() * florencePalette.length)],
        roofColor: terracottaRoofs[Math.floor(rand() * terracottaRoofs.length)],
        pitchedRoof: true,
        floors: 3,
        awningSide: 'east',
        awningColor: awningPalette[Math.floor(rand() * awningPalette.length)],
      },
      5.0,
    );
  }
  for (let x = -305; x <= -25; x += 44) {
    if (x > ARNO_RIVER.minX - 18 && x < ARNO_RIVER.maxX + 18) continue;
    pushBuilding(
      {
        x,
        z: -386,
        w: 32,
        d: 18,
        h: 15 + rand() * 9,
        kind: 'townhome',
        district: 'downtown',
        wallColor: florencePalette[Math.floor(rand() * florencePalette.length)],
        roofColor: terracottaRoofs[Math.floor(rand() * terracottaRoofs.length)],
        pitchedRoof: true,
        floors: 3,
      },
      5.0,
    );
  }

  // ---------------------------------------------------------------------------
  // QUADRANT 2: ROME — COLOSSEUM & PIAZZA TREVI (NE, x >= 0, z < 0)
  // Ochre & Terracotta Roman Palazzi, Umbrella Pines, Cypress & Pink Blossoms!
  // ---------------------------------------------------------------------------
  const romePalette = ['#edd09d', '#e5b57c', '#de986e', '#f4e3c5', '#e8bf8e', '#f0d5aa'];
  const romeRoofs = ['#c65d3b', '#b84f2f', '#d26f48'];

  sidewalks.push(
    { minX: 15, maxX: 112, minZ: -347, maxZ: -212, district: 'sakura', hasGrassInner: true },
    { minX: 248, maxX: 307, minZ: -347, maxZ: -212, district: 'sakura', hasGrassInner: true },
    { minX: 248, maxX: 307, minZ: -148, maxZ: -15, district: 'sakura', hasGrassInner: true },
    { minX: 74, maxX: 156, minZ: -148, maxZ: -15, district: 'sakura', hasGrassInner: true },
  );

  const romePalazzi: Array<{
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    awning?: BuildingDef['awningSide'];
    awningColor?: string;
    kind?: BuildingKind;
  }> = [
    // Framing the Rome-Florence Boulevard (z = -180)
    { x: 42, z: -222, w: 30, d: 24, h: 16, awning: 'south', awningColor: '#5a3d2b', kind: 'shop' },
    { x: 84, z: -222, w: 28, d: 24, h: 17, awning: 'south', awningColor: '#c65d3b', kind: 'shop' },
    { x: 96, z: -138, w: 28, d: 24, h: 15, awning: 'north', awningColor: '#52735a', kind: 'shop' },
    { x: 132, z: -120, w: 26, d: 22, h: 16, awning: 'east', awningColor: '#5a3d2b', kind: 'shop' },

    // Framing the Colosseum Piazza (180, -180)
    { x: 42, z: -315, w: 30, d: 28, h: 18, awning: 'east', awningColor: '#5a3d2b', kind: 'townhome' },
    { x: 86, z: -315, w: 30, d: 28, h: 16, awning: 'south', awningColor: '#c65d3b', kind: 'shop' },
    { x: 42, z: -270, w: 28, d: 26, h: 17, awning: 'west', awningColor: '#52735a', kind: 'townhome' },
    { x: 132, z: -318, w: 28, d: 28, h: 15, awning: 'east', awningColor: '#5a3d2b', kind: 'shop' },

    { x: 278, z: -315, w: 30, d: 28, h: 16, awning: 'south', awningColor: '#5a3d2b', kind: 'shop' },
    { x: 278, z: -268, w: 30, d: 28, h: 15, awning: 'west', awningColor: '#c65d3b', kind: 'townhome' },
    { x: 230, z: -318, w: 26, d: 26, h: 17, awning: 'west', awningColor: '#5a3d2b', kind: 'shop' },

    { x: 278, z: -48, w: 30, d: 28, h: 17, awning: 'south', awningColor: '#52735a', kind: 'shop' },
    { x: 278, z: -95, w: 30, d: 28, h: 15, awning: 'west', awningColor: '#5a3d2b', kind: 'townhome' },
    { x: 230, z: -48, w: 26, d: 26, h: 16, awning: 'west', awningColor: '#c65d3b', kind: 'shop' },
    { x: 112, z: -48, w: 28, d: 24, h: 16, awning: 'south', awningColor: '#c65d3b', kind: 'shop' },
    { x: 136, z: -86, w: 26, d: 24, h: 15, awning: 'east', awningColor: '#5a3d2b', kind: 'townhome' },
  ];

  for (let i = 0; i < romePalazzi.length; i++) {
    const s = romePalazzi[i];
    pushBuilding(
      {
        x: s.x,
        z: s.z,
        w: s.w,
        d: s.d,
        h: s.h,
        kind: s.kind ?? 'shop',
        district: 'sakura',
        wallColor: romePalette[i % romePalette.length],
        roofColor: romeRoofs[i % romeRoofs.length],
        pitchedRoof: true,
        floors: Math.max(2, Math.round(s.h / 5)),
        awningSide: s.awning,
        awningColor: s.awningColor ?? '#5a3d2b',
      },
      5.5,
    );
  }

  for (let z = -340; z <= -35; z += 44) {
    pushBuilding(
      {
        x: 356,
        z,
        w: 28,
        d: 30,
        h: 14 + rand() * 8,
        kind: 'shop',
        district: 'sakura',
        wallColor: romePalette[Math.floor(rand() * romePalette.length)],
        roofColor: romeRoofs[Math.floor(rand() * romeRoofs.length)],
        pitchedRoof: true,
        floors: 3,
        awningSide: 'west',
        awningColor: awningPalette[Math.floor(rand() * awningPalette.length)],
      },
      5.0,
    );
  }

  // Center Piazza Trevi (0,0) Rear-Flank Cypresses + Outer Ring Pink Blossoms, Cypresses & Lamps!
  trees.push(
    { x: HERO_ROUNDABOUT.x - 14.5, z: HERO_ROUNDABOUT.z - 14.2, kind: 'cypress', scale: 1.12, seed: 901 },
    { x: HERO_ROUNDABOUT.x + 14.5, z: HERO_ROUNDABOUT.z - 14.2, kind: 'cypress', scale: 1.12, seed: 902 },
  );
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + Math.PI / 16;
    const modQ = Math.abs(((angle + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4);
    if (modQ < 0.28) continue;
    const lx = HERO_ROUNDABOUT.x + Math.cos(angle) * 63.5;
    const lz = HERO_ROUNDABOUT.z + Math.sin(angle) * 63.5;
    pushLamp({ x: lx, z: lz, rotY: Math.atan2(-lx, -lz), hasBanner: true, bannerColor: '#e0a028' });
    pushTree(
      {
        x: HERO_ROUNDABOUT.x + Math.cos(angle) * 72,
        z: HERO_ROUNDABOUT.z + Math.sin(angle) * 72,
        kind: i % 3 === 0 ? 'cypress' : 'sakura',
        scale: 1.12 + (i % 2) * 0.14,
        seed: 1100 + i * 31,
        inPlanter: true,
      },
      2.6,
    );
  }

  // Rome Colosseum Piazza (180, -180) Outer Ring: Iconic Roman Umbrella Pines, Cypresses & Pink Blossoms!
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + Math.PI / 16;
    const modQ = Math.abs(((angle + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4);
    if (modQ < 0.27) continue;

    const lx = COLOSSEUM_PIAZZA.x + Math.cos(angle) * 65.5;
    const lz = COLOSSEUM_PIAZZA.z + Math.sin(angle) * 65.5;
    pushLamp({
      x: lx,
      z: lz,
      rotY: Math.atan2(COLOSSEUM_PIAZZA.x - lx, COLOSSEUM_PIAZZA.z - lz),
      hasBanner: true,
      bannerColor: '#e0a028',
    });

    const treeKind: TreeDef['kind'] = i % 3 === 0 ? 'pine' : i % 3 === 1 ? 'sakura' : 'cypress';
    pushTree(
      {
        x: COLOSSEUM_PIAZZA.x + Math.cos(angle) * 75.5,
        z: COLOSSEUM_PIAZZA.z + Math.sin(angle) * 75.5,
        kind: treeKind,
        scale: 1.15 + (i % 3) * 0.14,
        seed: 1200 + i * 53,
        inPlanter: true,
      },
      3.0,
    );
  }

  // Extra Roman pines, cypresses & pink blossom groves across Rome quadrant
  const romeGroves: Array<[number, number, number, number]> = [
    [15, 166, -347, -194],
    [194, 307, -347, -194],
    [74, 166, -166, -15],
    [194, 307, -166, -15],
  ];
  for (let qi = 0; qi < romeGroves.length; qi++) {
    const [bMinX, bMaxX, bMinZ, bMaxZ] = romeGroves[qi];
    for (let k = 0; k < 8; k++) {
      const tx = bMinX + 10 + rand() * (bMaxX - bMinX - 20);
      const tz = bMinZ + 10 + rand() * (bMaxZ - bMinZ - 20);
      const roll = rand();
      const kind: TreeDef['kind'] = roll < 0.42 ? 'sakura' : roll < 0.72 ? 'pine' : 'cypress';
      pushTree({ x: tx, z: tz, kind, scale: 1.0 + rand() * 0.35, seed: 1600 + qi * 100 + k * 17 }, 4.0);
    }
  }

  // ---------------------------------------------------------------------------
  // QUADRANT 3: AMALFI COAST (SW, x < 0, z >= 0) — Pastel Cliffside Villas, Lemon Groves & Sea!
  // ---------------------------------------------------------------------------
  const amalfiPalette = ['#f7ecd4', '#f7cf9c', '#f5b8bc', '#f9e39e', '#d6eee8', '#f6efe0'];
  const amalfiRoofs = ['#c65d3b', '#d16e47', '#b84f2f', '#c96640'];

  const amalfiVillas: Array<[number, number, number, number]> = [
    [-225, 48, 26, 20],
    [-135, 48, 28, 22],
    [-225, 110, 22, 18],
    [-108, 128, 22, 18],
    [-108, 224, 24, 18],
    [-46, 224, 28, 22],
    [-46, 134, 22, 18],
  ];
  for (let i = 0; i < amalfiVillas.length; i++) {
    const [vx, vz, vw, vd] = amalfiVillas[i];
    pushBuilding(
      {
        x: vx,
        z: vz,
        w: vw,
        d: vd,
        h: 9.5 + (i % 3) * 3.0,
        kind: 'shop',
        district: 'coastal',
        wallColor: amalfiPalette[i % amalfiPalette.length],
        roofColor: amalfiRoofs[i % amalfiRoofs.length],
        pitchedRoof: true,
        floors: 2,
        awningSide: vz > 180 ? 'south' : 'north',
        awningColor: i % 2 === 0 ? '#5a3d2b' : '#2e7d8a',
      },
      6.0,
    );
  }

  // Stacked pastel seaside cabanas lining South Cove Beach & West Beach
  const southHutXs = [-250, -216, -142, -108, -72, -36];
  for (let i = 0; i < southHutXs.length; i++) {
    pushBuilding(
      {
        x: southHutXs[i],
        z: 294,
        w: 12,
        d: 10,
        h: 6.2 + (i % 2) * 1.8,
        kind: 'beach_hut',
        district: 'coastal',
        wallColor: amalfiPalette[(i + 1) % amalfiPalette.length],
        roofColor: '#c65d3b',
        pitchedRoof: true,
        floors: 1,
        awningSide: 'north',
        awningColor: i % 2 === 0 ? '#2e8c9c' : '#c65d3b',
      },
      4.0,
    );
  }
  const westHutZs = [42, 118, 162, 224];
  for (let i = 0; i < westHutZs.length; i++) {
    pushBuilding(
      {
        x: -304,
        z: westHutZs[i],
        w: 10,
        d: 12,
        h: 6.2 + (i % 2) * 1.8,
        kind: 'beach_hut',
        district: 'coastal',
        wallColor: amalfiPalette[(i + 2) % amalfiPalette.length],
        roofColor: '#c65d3b',
        pitchedRoof: true,
        floors: 1,
        awningSide: 'east',
        awningColor: i % 2 === 0 ? '#c65d3b' : '#2e8c9c',
      },
      4.0,
    );
  }

  // Amalfi Lemon Groves, Coastal Palms & Light-Pink Blossoms!
  for (let x = -275; x <= -18; x += 24) {
    if (Math.abs(x - -180) < 16) continue;
    pushTree({ x, z: 284, kind: Math.abs(x) % 48 === 0 ? 'lemon' : 'palm', scale: 1.05 + rand() * 0.25, seed: 3100 + x }, 2.6);
  }
  for (let z = 25; z <= 275; z += 26) {
    pushTree({ x: -290, z, kind: z % 52 === 0 ? 'lemon' : 'palm', scale: 1.05 + rand() * 0.25, seed: 3400 + z }, 2.6);
  }
  const amalfiGroveSpots: Array<[number, number]> = [
    [-218, 86],
    [-242, 140],
    [-124, 96],
    [-92, 156],
    [-112, 242],
    [-64, 178],
    [-58, 92],
    [-156, 72],
    [-232, 232],
    [-142, 232],
  ];
  for (let i = 0; i < amalfiGroveSpots.length; i++) {
    pushTree(
      {
        x: amalfiGroveSpots[i][0],
        z: amalfiGroveSpots[i][1],
        kind: i % 3 === 0 ? 'lemon' : i % 3 === 1 ? 'sakura' : 'cypress',
        scale: 1.1,
        seed: 3800 + i * 19,
      },
      3.5,
    );
  }
  for (let x = -245; x <= -25; x += 44) {
    pushLamp({ x, z: 247.5, rotY: 0, hasBanner: false, bannerColor: '#2ea3b2' });
  }

  // ---------------------------------------------------------------------------
  // QUADRANT 4: LAKE COMO (SE, x >= 0, z >= 0) — Lakeside Villas, Cypress & Pink Blossoms!
  // ---------------------------------------------------------------------------
  const comoPalette = ['#f6ebd6', '#f2cfbe', '#ebd29f', '#f4e0c8', '#e6c2a8', '#f5e8cc'];
  const comoRoofs = ['#c65d3b', '#b84f2f', '#cf6d49'];

  // Luxury Bellagio / Villa del Balbianello style Italian Lakeside Villas (replacing old dockyards!)
  const comoVillaSpecs: Array<{
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    awning?: BuildingDef['awningSide'];
    kind?: BuildingKind;
  }> = [
    // NW Lake Como Estate Gardens (clear of Center Trevi r=60 & Como Piazza (180,180) r=50)
    { x: 96, z: 62, w: 30, d: 24, h: 15, awning: 'south', kind: 'townhome' },
    { x: 54, z: 118, w: 28, d: 24, h: 14, awning: 'east', kind: 'shop' },
    { x: 108, z: 122, w: 28, d: 22, h: 16, awning: 'south', kind: 'townhome' },

    // NE Lake Como Waterfront Villas overlooking East Lake Como!
    { x: 240, z: 54, w: 32, d: 24, h: 16, awning: 'east', kind: 'townhome' },
    { x: 242, z: 106, w: 30, d: 24, h: 15, awning: 'east', kind: 'shop' },

    // SW Lake Como Lakeside Estates
    { x: 56, z: 238, w: 34, d: 26, h: 15, awning: 'south', kind: 'townhome' },
    { x: 112, z: 242, w: 28, d: 24, h: 14, awning: 'south', kind: 'shop' },

    // SE Bellagio Lakeside Grand Villas overlooking South & East Lake Como!
    { x: 244, z: 242, w: 32, d: 26, h: 16, awning: 'south', kind: 'townhome' },
    // Cozy lakeside wooden boathouses along the Lake Como promenade edge
    { x: 318, z: 68, w: 14, d: 24, h: 8.5, awning: 'west', kind: 'warehouse' },
    { x: 318, z: 222, w: 14, d: 24, h: 8.5, awning: 'west', kind: 'warehouse' },
    { x: 226, z: 318, w: 24, d: 14, h: 8.5, awning: 'north', kind: 'warehouse' },
  ];

  for (let i = 0; i < comoVillaSpecs.length; i++) {
    const v = comoVillaSpecs[i];
    pushBuilding(
      {
        x: v.x,
        z: v.z,
        w: v.w,
        d: v.d,
        h: v.h,
        kind: v.kind ?? 'townhome',
        district: 'docks',
        wallColor: comoPalette[i % comoPalette.length],
        roofColor: comoRoofs[i % comoRoofs.length],
        pitchedRoof: true,
        floors: v.kind === 'warehouse' ? 1 : 3,
        awningSide: v.awning,
        awningColor: awningPalette[i % awningPalette.length],
      },
      5.5,
    );
  }

  // Lake Como lush manicured Cypress & Light-Pink Blossom lakeside promenade trees!
  for (let z = 34; z <= 274; z += 30) {
    pushTree({ x: 312, z, kind: z % 60 === 0 ? 'sakura' : 'cypress', scale: 1.15, seed: 6100 + z, inPlanter: true }, 2.4);
  }
  for (let x = 36; x <= 276; x += 30) {
    pushTree({ x, z: 312, kind: x % 60 === 0 ? 'sakura' : 'cypress', scale: 1.15, seed: 6400 + x, inPlanter: true }, 2.4);
  }
  const comoGardenSpots: Array<[number, number]> = [
    [66, 86],
    [138, 86],
    [82, 152],
    [136, 150],
    [224, 82],
    [262, 146],
    [88, 214],
    [142, 264],
    [228, 214],
    [266, 266],
  ];
  for (let i = 0; i < comoGardenSpots.length; i++) {
    pushTree(
      {
        x: comoGardenSpots[i][0],
        z: comoGardenSpots[i][1],
        kind: i % 2 === 0 ? 'sakura' : 'cypress',
        scale: 1.12,
        seed: 6700 + i * 23,
      },
      3.5,
    );
  }

  // Lake Como lakeside cast-iron lamps
  for (let z = 48; z <= 264; z += 48) {
    pushLamp({ x: 279, z, rotY: Math.PI * 0.5, hasBanner: false, bannerColor: '#e0a028' });
  }
  for (let x = 48; x <= 264; x += 48) {
    pushLamp({ x, z: 279, rotY: 0, hasBanner: false, bannerColor: '#e0a028' });
  }

  // ---------------------------------------------------------------------------
  // 5. CROSSWALKS & ROAD ARROWS AROUND ALL 5 GRAND PIAZZAS!
  // ---------------------------------------------------------------------------
  const crosswalks: CrosswalkDef[] = [];
  const arrows: RoadArrowDef[] = [];

  for (const rb of roundabouts) {
    const entryR = rb.outerR + 5;
    const arrowR = rb.outerR + 18;
    crosswalks.push(
      { x: rb.x - entryR, z: rb.z, width: 24, depth: 5.5, rotY: Math.PI * 0.5, hasYieldTeeth: rb.isHero, yieldOffsetZ: -4.2 },
      { x: rb.x + entryR, z: rb.z, width: 24, depth: 5.5, rotY: -Math.PI * 0.5, hasYieldTeeth: rb.isHero, yieldOffsetZ: -4.2 },
      { x: rb.x, z: rb.z - entryR, width: 24, depth: 5.5, rotY: 0, hasYieldTeeth: rb.isHero, yieldOffsetZ: -4.2 },
      { x: rb.x, z: rb.z + entryR, width: 24, depth: 5.5, rotY: Math.PI, hasYieldTeeth: rb.isHero, yieldOffsetZ: -4.2 },
    );
    arrows.push(
      { x: rb.x - arrowR, z: rb.z + 6, rotY: Math.PI * 0.5 },
      { x: rb.x + arrowR, z: rb.z - 6, rotY: -Math.PI * 0.5 },
      { x: rb.x - 6, z: rb.z - arrowR, rotY: 0 },
      { x: rb.x + 6, z: rb.z + arrowR, rotY: Math.PI },
    );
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

export function queryIsOnRoad(x: number, z: number, map: WorldMapData): boolean {
  for (const rb of map.roundabouts) {
    const d = Math.hypot(x - rb.x, z - rb.z);
    if (d >= rb.innerR - 0.5 && d <= rb.outerR + 1.0) return true;
  }
  for (const r of map.roads) {
    const { dist } = pointToSegmentDist(x, z, r.x1, r.z1, r.x2, r.z2);
    if (dist <= r.width * 0.5 + 1.0) return true;
  }
  for (const pad of map.asphaltPads) {
    if (x >= pad.minX && x <= pad.maxX && z >= pad.minZ && z <= pad.maxZ) {
      return true;
    }
  }
  return false;
}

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
    const { dist, projX, projZ } = pointToSegmentDist(x, z, r.x1, r.z1, r.x2, r.z2);
    if (dist < bestDist) {
      bestDist = dist;
      bestX = projX;
      bestZ = projZ;
      bestHeading = Math.atan2(r.x2 - r.x1, r.z2 - r.z1);
    }
  }

  for (const rb of map.roundabouts) {
    const dx = x - rb.x;
    const dz = z - rb.z;
    const d = Math.hypot(dx, dz) || 1;
    const midR = (rb.innerR + rb.outerR) * 0.5;
    const ringDist = Math.abs(d - midR);
    if (ringDist < bestDist) {
      bestDist = ringDist;
      bestX = rb.x + (dx / d) * midR;
      bestZ = rb.z + (dz / d) * midR;
      bestHeading = Math.atan2(dz / d, -dx / d);
    }
  }

  return { x: bestX, z: bestZ, heading: bestHeading };
}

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
    waterZones: map.waterZones,
  };
}
