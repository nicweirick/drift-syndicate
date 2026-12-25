import * as THREE from 'three';
import {
  BoxCollider,
  DistrictId,
  JumpRamp,
  MinimapWater,
  ROUNDABOUT_CENTER,
  WORLD_HALF_SIZE,
} from '../types';
import {
  BuildingDef,
  DriftZoneDef,
  RoadSegment,
  RoundaboutDef,
  TreeDef,
  WorldMapData,
} from './MapLayout';
import {
  createAwningTexture,
  createCobblestoneTexture,
  createDriftPaintTexture,
  createGlossyRivieraMaterial,
  createGrassTexture,
  createJumpRampDeckTexture,
  createLakeWaterTexture,
  createNightWindowGlowMap,
  createSeawallTexture,
  createSidewalkTexture,
  createTerracottaRoofTexture,
  createToonMaterial,
  createWindowFacadeTexture,
  setWorldRimStrength,
  setWorldTextureAnisotropy,
} from './ToonMaterials';
import type { WorldQualityTier } from './WorldBuilder';

export const STAGE_2_DISTRICT_LABELS: Record<DistrictId, string> = {
  downtown: 'Dolomites Pass',
  sakura: 'Cortina Alpine',
  coastal: 'Venice Grand Canal',
  docks: 'Rialto Vaults',
};

export const STAGE_2_SPAWN_POINT = {
  x: 0,
  z: 70,
  heading: Math.PI, // Facing North (-Z) straight into Piazza San Marco!
} as const;

export function getStage2DistrictAt(x: number, z: number): { id: DistrictId; label: string } {
  if (Math.hypot(x - ROUNDABOUT_CENTER.x, z - ROUNDABOUT_CENTER.z) <= 64) {
    return { id: 'sakura', label: 'Piazza San Marco' };
  }
  let id: DistrictId;
  if (x < 0 && z < 0) id = 'downtown';
  else if (x >= 0 && z < 0) id = 'sakura';
  else if (x < 0 && z >= 0) id = 'coastal';
  else id = 'docks';
  return { id, label: STAGE_2_DISTRICT_LABELS[id] };
}

export const STAGE_2_PIAZZAS: RoundaboutDef[] = [
  {
    id: 's2-piazza-san-marco',
    x: 0,
    z: 0,
    innerR: 24,
    outerR: 56,
    driftInnerR: 38,
    driftOuterR: 52,
    isHero: true,
    theme: 'trevi',
  },
  {
    id: 's2-dolomites-summit',
    x: -180,
    z: -180,
    innerR: 20,
    outerR: 46,
    driftInnerR: 32,
    driftOuterR: 43,
    isHero: false,
    theme: 'florence',
  },
  {
    id: 's2-cortina-alpine',
    x: 180,
    z: -180,
    innerR: 20,
    outerR: 46,
    driftInnerR: 32,
    driftOuterR: 43,
    isHero: false,
    theme: 'colosseum',
  },
  {
    id: 's2-grand-canal',
    x: -180,
    z: 180,
    innerR: 20,
    outerR: 44,
    driftInnerR: 30,
    driftOuterR: 41,
    isHero: false,
    theme: 'amalfi',
  },
  {
    id: 's2-rialto-vaults',
    x: 180,
    z: 180,
    innerR: 20,
    outerR: 44,
    driftInnerR: 30,
    driftOuterR: 41,
    isHero: false,
    theme: 'como',
  },
];

export const STAGE_2_JUMP_RAMPS: JumpRamp[] = [
  {
    id: 's2-ramp-san-marco-east',
    name: 'San Marco Bridge Launch',
    x: 90,
    z: 0,
    heading: Math.PI / 2,
    width: 9.5,
    length: 12,
    launchAngleDeg: 22,
    minSpeed: 13,
  },
  {
    id: 's2-ramp-dolomites-west',
    name: 'Stelvio Hairpin Leap',
    x: -270,
    z: -135,
    heading: 0,
    width: 9.5,
    length: 12,
    launchAngleDeg: 24,
    minSpeed: 13,
  },
  {
    id: 's2-ramp-dolomites-north',
    name: 'Alpine Ridge Kicker',
    x: -45,
    z: -270,
    heading: Math.PI / 2,
    width: 9.5,
    length: 12,
    launchAngleDeg: 23,
    minSpeed: 13,
  },
  {
    id: 's2-ramp-cortina-south',
    name: 'Cortina Ski-Jump Ramp',
    x: 180,
    z: -68,
    heading: 0,
    width: 10,
    length: 13,
    launchAngleDeg: 25,
    minSpeed: 13,
  },
  {
    id: 's2-ramp-canal-west',
    name: 'Accademia Canal Jump',
    x: -135,
    z: 264,
    heading: Math.PI / 2,
    width: 9.5,
    length: 12,
    launchAngleDeg: 24,
    minSpeed: 13,
  },
  {
    id: 's2-ramp-canal-bridge',
    name: 'Grand Canal Arch Leap',
    x: -45,
    z: 180,
    heading: Math.PI / 2,
    width: 9.5,
    length: 12,
    launchAngleDeg: 23,
    minSpeed: 13,
  },
  {
    id: 's2-ramp-rialto-east',
    name: 'Arsenal Quay Mega-Ramp',
    x: 240,
    z: 295,
    heading: -Math.PI / 2,
    width: 10,
    length: 13,
    launchAngleDeg: 25,
    minSpeed: 13,
  },
  {
    id: 's2-ramp-rialto-north',
    name: 'Rialto Approach Kicker',
    x: 180,
    z: 72,
    heading: 0,
    width: 9.5,
    length: 12,
    launchAngleDeg: 24,
    minSpeed: 13,
  },
];

function pointToSegDist(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - x1, pz - z1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
}

export function buildStage2MapData(): WorldMapData {
  const roundabouts = STAGE_2_PIAZZAS;

  // Complete road grid covering ALL 10 Stage 2 mission waypoints & alpine hairpins!
  const roads: RoadSegment[] = [
    // East-West arterials
    { id: 's2-ew-n360', x1: -270, z1: -360, x2: 295, z2: -360, width: 26, district: 'downtown', isMainArterial: true },
    { id: 's2-ew-n270', x1: -270, z1: -270, x2: 295, z2: -270, width: 26, district: 'downtown', hasArrows: true, isMainArterial: true },
    { id: 's2-ew-n180', x1: -270, z1: -180, x2: 295, z2: -180, width: 26, district: 'sakura', hasArrows: true, isMainArterial: true },
    { id: 's2-ew-n90', x1: -270, z1: -90, x2: 295, z2: -90, width: 24, district: 'downtown' },
    { id: 's2-ew-0', x1: -270, z1: 0, x2: 295, z2: 0, width: 28, district: 'sakura', hasArrows: true, isMainArterial: true },
    { id: 's2-ew-90', x1: -270, z1: 90, x2: 295, z2: 90, width: 24, district: 'coastal' },
    { id: 's2-ew-180', x1: -270, z1: 180, x2: 295, z2: 180, width: 26, district: 'docks', hasArrows: true, isMainArterial: true },
    { id: 's2-ew-264', x1: -270, z1: 264, x2: 295, z2: 264, width: 26, district: 'coastal', hasArrows: true, isMainArterial: true },
    { id: 's2-ew-295', x1: -270, z1: 295, x2: 295, z2: 295, width: 26, district: 'docks', isMainArterial: true },

    // North-South arterials (forming flush bridges across Venice canals!)
    { id: 's2-ns-w270', x1: -270, z1: -360, x2: -270, z2: 295, width: 26, district: 'downtown', isMainArterial: true },
    { id: 's2-ns-w180', x1: -180, z1: -360, x2: -180, z2: 295, width: 26, district: 'downtown', hasArrows: true, isMainArterial: true },
    { id: 's2-ns-w90', x1: -90, z1: -360, x2: -90, z2: 295, width: 24, district: 'coastal' },
    { id: 's2-ns-0', x1: 0, z1: -360, x2: 0, z2: 295, width: 28, district: 'sakura', hasArrows: true, isMainArterial: true },
    { id: 's2-ns-90', x1: 90, z1: -360, x2: 90, z2: 295, width: 24, district: 'docks' },
    { id: 's2-ns-180', x1: 180, z1: -360, x2: 180, z2: 295, width: 26, district: 'sakura', hasArrows: true, isMainArterial: true },
    { id: 's2-ns-295', x1: 295, z1: -360, x2: 295, z2: 295, width: 26, district: 'docks', isMainArterial: true },
  ];

  const driftZones: DriftZoneDef[] = roundabouts.map((rb) => ({
    id: `${rb.id}-drift`,
    kind: 'ring',
    cx: rb.x,
    cz: rb.z,
    innerR: rb.driftInnerR,
    outerR: rb.driftOuterR,
  }));
  driftZones.push(
    { id: 's2-stelvio-strip', kind: 'strip', x1: -255, z1: -270, x2: -105, z2: -270, width: 9 },
    { id: 's2-canal-strip', kind: 'strip', x1: -155, z1: 264, x2: 155, z2: 264, width: 9 },
  );

  // Venice Grand Canal channels + South Venetian Lagoon!
  const waterZones: MinimapWater[] = [
    { x: -340, z: 120, w: 680, h: 28 },
    { x: -340, z: 212, w: 680, h: 28 },
    { x: -WORLD_HALF_SIZE, z: 325, w: WORLD_HALF_SIZE * 2, h: WORLD_HALF_SIZE - 325 },
  ];

  const colliders: BoxCollider[] = [
    { minX: -WORLD_HALF_SIZE - 20, maxX: WORLD_HALF_SIZE + 20, minZ: -WORLD_HALF_SIZE - 20, maxZ: -386, height: 40, tag: 'boundary:north' },
    { minX: -WORLD_HALF_SIZE - 20, maxX: -315, minZ: -WORLD_HALF_SIZE, maxZ: WORLD_HALF_SIZE + 20, height: 30, tag: 'boundary:west' },
    { minX: 335, maxX: WORLD_HALF_SIZE + 20, minZ: -WORLD_HALF_SIZE, maxZ: WORLD_HALF_SIZE + 20, height: 30, tag: 'boundary:east' },
    { minX: -WORLD_HALF_SIZE, maxX: WORLD_HALF_SIZE, minZ: 325, maxZ: WORLD_HALF_SIZE + 20, height: 15, tag: 'water:venice-lagoon' },
  ];

  // Smooth circular island colliders for all 5 Stage 2 piazzas
  for (const rb of roundabouts) {
    const r = rb.innerR - 0.6;
    colliders.push(
      { minX: rb.x - r * 0.72, maxX: rb.x + r * 0.72, minZ: rb.z - r * 0.72, maxZ: rb.z + r * 0.72, height: 22, tag: `piazza:${rb.id}` },
      { minX: rb.x - r * 0.94, maxX: rb.x + r * 0.94, minZ: rb.z - r * 0.36, maxZ: rb.z + r * 0.36, height: 22, tag: `piazza:${rb.id}` },
      { minX: rb.x - r * 0.36, maxX: rb.x + r * 0.36, minZ: rb.z - r * 0.94, maxZ: rb.z + r * 0.94, height: 22, tag: `piazza:${rb.id}` },
    );
  }

  // Place charming Venetian palazzi (south) & alpine snow chalets (north) cleanly between road cells!
  const buildings: BuildingDef[] = [];
  const trees: TreeDef[] = [];
  const venicePalette = ['#eab8a0', '#f4d9a8', '#e29d8e', '#f5ead6', '#ecd0b4'];
  const chaletPalette = ['#f2e8d8', '#d9c3a6', '#e6d3ba'];

  const cellXs = [-225, -135, -45, 45, 135, 238];
  const cellZs = [-315, -225, -135, -45, 45, 135, 226];

  const isClear = (x: number, z: number, pad: number): boolean => {
    for (const r of roads) {
      if (pointToSegDist(x, z, r.x1, r.z1, r.x2, r.z2) < r.width * 0.5 + pad) return false;
    }
    for (const rb of roundabouts) {
      if (Math.hypot(x - rb.x, z - rb.z) < rb.outerR + pad) return false;
    }
    return true;
  };

  for (let ix = 0; ix < cellXs.length; ix++) {
    for (let iz = 0; iz < cellZs.length; iz++) {
      const cx = cellXs[ix];
      const cz = cellZs[iz];
      // Skip canal strips for building bases
      if (cz > 105 && cz < 245) continue;
      if (!isClear(cx, cz, 15)) continue;

      const isNorth = cz < 0;
      const district: DistrictId =
        cx < 0 && cz < 0 ? 'downtown' : cx >= 0 && cz < 0 ? 'sakura' : cx < 0 ? 'coastal' : 'docks';
      const w = 24;
      const d = 22;
      const h = isNorth ? 11 + ((ix + iz) % 3) * 3 : 15 + ((ix + iz) % 3) * 4;
      const palette = isNorth ? chaletPalette : venicePalette;

      buildings.push({
        x: cx,
        z: cz,
        w,
        d,
        h,
        kind: isNorth ? 'townhome' : 'shop',
        district,
        wallColor: palette[(ix * 3 + iz) % palette.length],
        roofColor: isNorth ? '#7a5a42' : '#c65d3b',
        pitchedRoof: true,
        floors: isNorth ? 2 : 3,
        awningSide: isNorth ? undefined : 'south',
        awningColor: ix % 2 === 0 ? '#2ea3b2' : '#c65d3b',
      });
      colliders.push({
        minX: cx - w * 0.5,
        maxX: cx + w * 0.5,
        minZ: cz - d * 0.5,
        maxZ: cz + d * 0.5,
        height: h,
        tag: `s2-building:${district}`,
      });

      // Add alpine pine or light-pink blossom trees flanking buildings
      const tx = cx + (ix % 2 === 0 ? 15 : -15);
      const tz = cz + 14;
      if (isClear(tx, tz, 4)) {
        trees.push({
          x: tx,
          z: tz,
          kind: isNorth ? (iz % 2 === 0 ? 'pine' : 'cypress') : 'sakura',
          scale: 1.05 + ((ix + iz) % 2) * 0.16,
          seed: 9000 + ix * 37 + iz * 19,
        });
      }
    }
  }

  // Extra alpine pine & light-pink blossom groves ringing the Dolomites & San Marco
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const modQ = Math.abs(((a + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4);
    if (modQ < 0.28) continue;
    trees.push({
      x: Math.cos(a) * 62,
      z: Math.sin(a) * 62,
      kind: i % 2 === 0 ? 'sakura' : 'cypress',
      scale: 1.1,
      seed: 9600 + i * 17,
      inPlanter: true,
    });
  }

  return {
    roads,
    roundabouts,
    asphaltPads: [],
    driftZones,
    jumpRamps: STAGE_2_JUMP_RAMPS,
    waterZones,
    sidewalks: [],
    buildings,
    containers: [],
    cranes: [],
    trees,
    streetLamps: [],
    crosswalks: [],
    arrows: [],
    colliders,
  };
}

/**
 * Self-contained Stage 2: **Dolomites & Venice** 3D WorldBuilder.
 * Reuses Solar Riviera 5-band cel-shading + Fresnel rim light + procedural textures,
 * zero black comic outlines, zero memory leaks, and full Low/Med/High quality-tier support!
 */
export class Stage2WorldBuilder {
  public readonly root: THREE.Group;
  private readonly canalTex: THREE.CanvasTexture;
  private readonly gondolas: THREE.Group[] = [];
  private readonly nightFacadeMats: THREE.MeshToonMaterial[] = [];
  private readonly nightAccentMats: Array<{
    mat: THREE.MeshToonMaterial | THREE.MeshStandardMaterial;
    dayIntensity: number;
    nightIntensity: number;
  }> = [];
  private petalMesh: THREE.InstancedMesh | null = null;
  private maxPetals = 110;
  private petals: Array<{ x: number; y: number; z: number; sy: number; phase: number }> = [];
  private readonly dummyObj = new THREE.Object3D();
  private elapsed = 0;

  constructor(scene: THREE.Scene, map: WorldMapData) {
    this.root = new THREE.Group();
    this.root.name = 'Stage2DolomitesVenice';
    scene.add(this.root);

    this.canalTex = createLakeWaterTexture().clone();
    this.canalTex.repeat.set(22, 1.8);
    this.canalTex.needsUpdate = true;

    this.buildTerrainAndCanals();
    this.buildDolomitesPeaks();
    this.buildRoads(map);
    this.buildPiazzasAndDriftRings(map);
    this.buildSanMarcoCenterpiece();
    this.buildJumpRamps(map.jumpRamps);
    this.buildBuildings(map.buildings);
    this.buildGondolas();
    this.buildTrees(map.trees);
    this.buildSnowAndBlossomPetals();
  }

  public setQualityTier(tier: WorldQualityTier): void {
    if (tier === 'low') {
      setWorldRimStrength(0.0);
      setWorldTextureAnisotropy(1);
      if (this.petalMesh) this.petalMesh.count = 0;
    } else if (tier === 'medium') {
      setWorldRimStrength(0.16);
      setWorldTextureAnisotropy(2);
      if (this.petalMesh) this.petalMesh.count = Math.min(55, this.maxPetals);
    } else {
      setWorldRimStrength(0.28);
      setWorldTextureAnisotropy(4);
      if (this.petalMesh) this.petalMesh.count = this.maxPetals;
    }
  }

  private buildTerrainAndCanals(): void {
    // North Half: Dolomites alpine meadow dusted with crisp sunlit snow!
    const snowTex = createGrassTexture().clone();
    snowTex.repeat.set(24, 14);
    snowTex.needsUpdate = true;
    const northGround = new THREE.Mesh(
      new THREE.BoxGeometry(WORLD_HALF_SIZE * 2 + 120, 1.4, 420),
      createToonMaterial(0xeef3f7, { map: snowTex, noRim: true }),
    );
    northGround.position.set(0, -1.0, -210);
    northGround.receiveShadow = true;
    this.root.add(northGround);

    // South Half: Venice warm travertine lagoon islands
    const stoneTex = createSidewalkTexture().clone();
    stoneTex.repeat.set(32, 16);
    stoneTex.needsUpdate = true;
    const southGround = new THREE.Mesh(
      new THREE.BoxGeometry(WORLD_HALF_SIZE * 2 + 80, 1.4, 340),
      createToonMaterial(0xf1e6d2, { map: stoneTex, noRim: true }),
    );
    southGround.position.set(0, -1.0, 170);
    southGround.receiveShadow = true;
    this.root.add(southGround);

    // Turquoise Venice Lagoon surrounding the city
    const lagoonTex = createLakeWaterTexture().clone();
    lagoonTex.repeat.set(30, 30);
    lagoonTex.needsUpdate = true;
    const lagoon = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      createToonMaterial(0xffffff, { map: lagoonTex, noRim: true }),
    );
    lagoon.rotation.x = -Math.PI / 2;
    lagoon.position.y = -1.25;
    this.root.add(lagoon);

    // 2 Grand Canal turquoise E-W ribbons cutting through Venice!
    const canalMat = createToonMaterial(0xffffff, { map: this.canalTex, noRim: true });
    const bankMat = createToonMaterial(0xffffff, { map: createSeawallTexture(), noRim: true });
    for (const cz of [134, 226]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(720, 28), canalMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, -0.18, cz);
      strip.receiveShadow = true;
      this.root.add(strip);

      // Stone canal embankment parapets
      for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(720, 0.55, 1.4), bankMat);
        wall.position.set(0, -0.1, cz + side * 14.4);
        this.root.add(wall);
      }
    }
  }

  private buildDolomitesPeaks(): void {
    // Pale sculpted Dolomites limestone spires + sunlit snow caps ringing the North horizon!
    const rockMat = createToonMaterial(0xd8d2cb, { noRim: true });
    const rockCoolMat = createToonMaterial(0xbfc7d2, { noRim: true });
    const snowMat = createToonMaterial(0xf7fafe, { noRim: true });

    const peaks: Array<[number, number, number, number]> = [
      [-340, -455, 92, 130],
      [-210, -480, 108, 165],
      [-70, -468, 96, 148],
      [75, -485, 112, 172],
      [215, -465, 98, 152],
      [350, -450, 90, 128],
      [-430, -295, 86, 118],
      [-445, -135, 82, 108],
      [445, -280, 88, 122],
      [455, -120, 80, 104],
    ];

    for (let i = 0; i < peaks.length; i++) {
      const [px, pz, rad, h] = peaks[i];
      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(rad, h, 6),
        i % 2 === 0 ? rockMat : rockCoolMat,
      );
      spire.position.set(px, h * 0.5 - 4, pz);
      spire.rotation.y = i * 0.6;
      this.root.add(spire);

      const capH = h * 0.42;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.43, capH, 6), snowMat);
      cap.position.set(px, h - capH * 0.5 - 3.5, pz);
      cap.rotation.y = i * 0.6;
      this.root.add(cap);
    }
  }

  private buildRoads(map: WorldMapData): void {
    const cobbleTex = createCobblestoneTexture();
    for (const r of map.roads) {
      const dx = r.x2 - r.x1;
      const dz = r.z2 - r.z1;
      const len = Math.hypot(dx, dz);
      const extLen = len + r.width;
      const tex = cobbleTex.clone();
      tex.repeat.set(Math.max(1, r.width / 14), Math.max(1, extLen / 14));
      tex.needsUpdate = true;
      const geo = new THREE.PlaneGeometry(r.width, extLen);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, createToonMaterial(0xf6f0e6, { map: tex, noRim: true }));
      const isHoriz = Math.abs(dz) < 0.01;
      mesh.position.set((r.x1 + r.x2) * 0.5, isHoriz ? 0.0 : 0.008, (r.z1 + r.z2) * 0.5);
      mesh.rotation.y = Math.atan2(dx, dz);
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
  }

  private buildPiazzasAndDriftRings(map: WorldMapData): void {
    const peachCurbMat = createToonMaterial(0xf0a27c);
    const creamCurbMat = createToonMaterial(0xfaf2e3);
    const baseDriftTex = createDriftPaintTexture();

    for (const rb of map.roundabouts) {
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(rb.innerR - 0.8, rb.innerR - 0.4, 0.36, 40),
        createToonMaterial(0xf1e4cd, { noRim: true }),
      );
      plinth.position.set(rb.x, 0.18, rb.z);
      plinth.receiveShadow = true;
      this.root.add(plinth);

      // Peach & Cream apex curbs
      const segs = rb.isHero ? 40 : 28;
      const curbR = rb.innerR - 0.6;
      const step = (Math.PI * 2) / segs;
      const segLen = 2 * curbR * Math.sin(step * 0.5) + 0.12;
      const curbGeo = new THREE.BoxGeometry(1.6, 0.4, segLen);
      for (let i = 0; i < segs; i++) {
        const a = (i + 0.5) * step;
        const m = new THREE.Mesh(curbGeo, i % 2 === 0 ? peachCurbMat : creamCurbMat);
        m.position.set(rb.x + Math.cos(a) * curbR, 0.2, rb.z + Math.sin(a) * curbR);
        m.rotation.y = -a;
        this.root.add(m);
      }
    }

    // Peach #FFC8A2 drift rings & strips
    for (const dz of map.driftZones) {
      const tex = baseDriftTex.clone();
      tex.needsUpdate = true;
      const mat = createToonMaterial(0xffffff, {
        map: tex,
        transparent: true,
        alphaTest: 0.08,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        noRim: true,
      });
      if (dz.kind === 'ring') {
        const geo = new THREE.RingGeometry(dz.innerR, dz.outerR, 72);
        geo.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(geo, mat);
        m.position.set(dz.cx, 0.068, dz.cz);
        m.renderOrder = 2;
        this.root.add(m);
      } else {
        const dx = dz.x2 - dz.x1;
        const dzLen = dz.z2 - dz.z1;
        const len = Math.hypot(dx, dzLen);
        tex.repeat.set(Math.max(2, Math.round(len / 36)), 1);
        const geo = new THREE.PlaneGeometry(len, dz.width);
        geo.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(geo, mat);
        m.position.set((dz.x1 + dz.x2) * 0.5, 0.068, (dz.z1 + dz.z2) * 0.5);
        m.rotation.y = -Math.atan2(dzLen, dx);
        m.renderOrder = 2;
        this.root.add(m);
      }
    }
  }

  private buildSanMarcoCenterpiece(): void {
    const g = new THREE.Group();
    g.position.set(0, 0.36, 0);
    this.root.add(g);

    const brickMat = createToonMaterial(0xc85d40);
    const creamMat = createToonMaterial(0xf7efe0);
    const roseMat = createToonMaterial(0xf0c2b8);
    const roofGreenMat = createToonMaterial(0x4b7f6e);
    const goldMat = createGlossyRivieraMaterial(0xf2ba38, {
      roughness: 0.22,
      metalness: 0.72,
      emissive: 0xe6a022,
      emissiveIntensity: 0.28,
    });
    this.nightAccentMats.push({ mat: goldMat, dayIntensity: 0.24, nightIntensity: 1.1 });

    // St. Mark's Campanile brick bell tower!
    const tower = new THREE.Mesh(new THREE.BoxGeometry(6.8, 28, 6.8), brickMat);
    tower.position.set(0, 14, -4);
    tower.castShadow = true;
    tower.receiveShadow = true;
    g.add(tower);

    const belfry = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.4, 7.2), creamMat);
    belfry.position.set(0, 30.2, -4);
    g.add(belfry);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(5.6, 11, 4), roofGreenMat);
    spire.position.set(0, 38.4, -4);
    spire.rotation.y = Math.PI * 0.25;
    spire.castShadow = true;
    g.add(spire);

    const angel = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), goldMat);
    angel.position.set(0, 44.5, -4);
    g.add(angel);

    // Doge's Palace cream & rose loggia flanking the north side
    const palace = new THREE.Mesh(new THREE.BoxGeometry(22, 9.5, 7.5), roseMat);
    palace.position.set(0, 4.75, -13);
    palace.castShadow = true;
    g.add(palace);
    const arcade = new THREE.Mesh(new THREE.BoxGeometry(23, 3.2, 8.2), creamMat);
    arcade.position.set(0, 1.6, -13);
    g.add(arcade);

    // Twin Piazzetta San Marco Columns facing the south approach!
    for (const sx of [-7.5, 7.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.8, 10.5, 10), creamMat);
      col.position.set(sx, 5.25, 11);
      col.castShadow = true;
      g.add(col);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), goldMat);
      cap.position.set(sx, 11.1, 11);
      g.add(cap);
    }

    // Centerpiece markers for the 4 quadrant piazzas!
    // NW Dolomites Alpine Chalet Monument
    const summit = new THREE.Mesh(new THREE.ConeGeometry(10, 14, 5), createToonMaterial(0xf4f7fb));
    summit.position.set(-180, 7, -180);
    this.root.add(summit);

    // NE Cortina Olympic-style Flame Beacon
    const cortinaBase = new THREE.Mesh(new THREE.CylinderGeometry(6, 7.5, 4, 12), creamMat);
    cortinaBase.position.set(180, 2, -180);
    this.root.add(cortinaBase);
    const cortinaOrb = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 10), goldMat);
    cortinaOrb.position.set(180, 7, -180);
    this.root.add(cortinaOrb);

    // SW & SE Venetian Lion Obelisks
    for (const ox of [-180, 180]) {
      const ob = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, 13, 6), brickMat);
      ob.position.set(ox, 6.5, 180);
      ob.castShadow = true;
      this.root.add(ob);
      const top = new THREE.Mesh(new THREE.OctahedronGeometry(1.3, 0), goldMat);
      top.position.set(ox, 14, 180);
      this.root.add(top);
    }
  }

  private buildJumpRamps(ramps: JumpRamp[]): void {
    const sideMat = createToonMaterial(0xffffff, { map: createSeawallTexture() });
    const deckMat = createToonMaterial(0xffffff, {
      map: createJumpRampDeckTexture(),
      emissive: 0xf5c249,
      emissiveIntensity: 0.25,
    });
    for (const ramp of ramps) {
      const g = new THREE.Group();
      g.position.set(ramp.x, 0, ramp.z);
      g.rotation.y = ramp.heading;
      this.root.add(g);

      const halfLen = ramp.length * 0.5;
      const peakH = Math.min(2.6, Math.tan((ramp.launchAngleDeg * Math.PI) / 180) * ramp.length * 0.52);
      const deckLen = Math.hypot(ramp.length, peakH);
      const slopeAngle = Math.atan2(peakH, ramp.length);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(ramp.width, 0.26, deckLen), deckMat);
      deck.position.set(0, peakH * 0.5, 0);
      deck.rotation.x = -slopeAngle;
      g.add(deck);

      const back = new THREE.Mesh(new THREE.BoxGeometry(ramp.width, peakH, 0.5), sideMat);
      back.position.set(0, peakH * 0.5, halfLen - 0.25);
      g.add(back);
    }
  }

  private buildBuildings(buildings: BuildingDef[]): void {
    const facadeCache = new Map<string, THREE.MeshToonMaterial>();
    const roofCache = new Map<string, THREE.MeshToonMaterial>();

    for (const b of buildings) {
      const fKey = `${b.wallColor}_${b.kind}_${b.floors}`;
      let facadeMat = facadeCache.get(fKey);
      if (!facadeMat) {
        facadeMat = createToonMaterial(0xffffff, {
          map: createWindowFacadeTexture(b.wallColor, b.kind === 'shop' ? 'shop' : 'townhome', b.floors),
          emissive: 0xffd98a,
          emissiveMap: createNightWindowGlowMap(b.kind === 'shop' ? 'shop' : 'townhome', b.floors),
          emissiveIntensity: 0,
        });
        facadeCache.set(fKey, facadeMat);
        this.nightFacadeMats.push(facadeMat);
      }

      let roofMat = roofCache.get(b.roofColor);
      if (!roofMat) {
        roofMat = createToonMaterial(0xffffff, { map: createTerracottaRoofTexture(b.roofColor) });
        roofCache.set(b.roofColor, roofMat);
      }

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(b.w, b.h, b.d),
        [facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat],
      );
      body.position.set(b.x, b.h * 0.5, b.z);
      body.castShadow = true;
      body.receiveShadow = true;
      this.root.add(body);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.68, 3.6, 4), roofMat);
      roof.position.set(b.x, b.h + 1.8, b.z);
      roof.rotation.y = Math.PI * 0.25;
      roof.scale.set(b.w / Math.max(b.w, b.d), 1, b.d / Math.max(b.w, b.d));
      this.root.add(roof);

      if (b.awningSide && b.awningColor) {
        const aw = new THREE.Mesh(
          new THREE.BoxGeometry(b.w * 0.85, 0.35, 2.2),
          createToonMaterial(0xffffff, { map: createAwningTexture(b.awningColor) }),
        );
        aw.position.set(b.x, 3.6, b.z + b.d * 0.5 + 1.0);
        this.root.add(aw);
      }
    }
  }

  private buildGondolas(): void {
    const hullMat = createGlossyRivieraMaterial(0x2a2320, { roughness: 0.26, metalness: 0.18 });
    const seatMat = createToonMaterial(0xd4533b);
    const canals = [
      { z: 134, count: 5 },
      { z: 226, count: 5 },
    ];
    for (const c of canals) {
      for (let i = 0; i < c.count; i++) {
        const gg = new THREE.Group();
        const x = -230 + i * 115;
        gg.position.set(x, 0.12, c.z + (i % 2 === 0 ? -4 : 4));
        gg.rotation.y = i % 2 === 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        gg.userData.dir = i % 2 === 0 ? 1 : -1;
        gg.userData.speed = 6.5 + (i % 3) * 1.4;
        const hull = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.65, 8.2), hullMat);
        gg.add(hull);
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 2.8), seatMat);
        cushion.position.y = 0.45;
        gg.add(cushion);
        this.root.add(gg);
        this.gondolas.push(gg);
      }
    }
  }

  private buildTrees(trees: TreeDef[]): void {
    const trunkMat = createToonMaterial(0x704e36);
    const pineCrownMat = createToonMaterial(0x466d48);
    const pinkMat = createToonMaterial(0xf7bfd1);
    const cypressMat = createToonMaterial(0x3f5e35);

    for (const t of trees) {
      const s = t.scale;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 4.2, 7), trunkMat);
      trunk.position.set(t.x, 2.1 * s, t.z);
      trunk.scale.setScalar(s);
      this.root.add(trunk);

      if (t.kind === 'pine') {
        const crown = new THREE.Mesh(new THREE.ConeGeometry(2.6, 6.2, 8), pineCrownMat);
        crown.position.set(t.x, 6.2 * s, t.z);
        crown.scale.setScalar(s);
        this.root.add(crown);
      } else if (t.kind === 'cypress') {
        const crown = new THREE.Mesh(new THREE.ConeGeometry(1.3, 6.8, 8), cypressMat);
        crown.position.set(t.x, 6.4 * s, t.z);
        crown.scale.setScalar(s);
        this.root.add(crown);
      } else {
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 1), pinkMat);
        crown.position.set(t.x, 5.4 * s, t.z);
        crown.scale.setScalar(s);
        this.root.add(crown);
      }
    }
  }

  private buildSnowAndBlossomPetals(): void {
    const count = 110;
    this.maxPetals = count;
    const inst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.42, 0.42),
      new THREE.MeshBasicMaterial({ color: 0xfbe8f0, side: THREE.DoubleSide }),
      count,
    );
    inst.frustumCulled = false;
    for (let i = 0; i < count; i++) {
      this.petals.push({
        x: ((i * 53) % 420) - 210,
        y: 1 + (i % 16),
        z: ((i * 71) % 420) - 210,
        sy: 0.9 + (i % 4) * 0.25,
        phase: i * 0.6,
      });
    }
    this.petalMesh = inst;
    this.root.add(inst);
  }

  public setNightMode(darkness: number): void {
    const nightBoost = Math.max(0, (darkness - 0.18) / 0.82);
    for (const mat of this.nightFacadeMats) {
      mat.emissiveIntensity = nightBoost * 0.95;
    }
    for (const entry of this.nightAccentMats) {
      entry.mat.emissiveIntensity =
        entry.dayIntensity + (entry.nightIntensity - entry.dayIntensity) * nightBoost;
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.canalTex.offset.x = (this.elapsed * 0.04) % 1;

    for (const gg of this.gondolas) {
      gg.position.x += (gg.userData.dir as number) * (gg.userData.speed as number) * dt;
      if (gg.position.x > 290) gg.position.x = -290;
      if (gg.position.x < -290) gg.position.x = 290;
    }

    if (this.petalMesh) {
      for (let i = 0; i < this.petals.length; i++) {
        const p = this.petals[i];
        p.y -= p.sy * dt;
        if (p.y < 0.2) p.y = 16;
        this.dummyObj.position.set(p.x + Math.sin(this.elapsed + p.phase) * 1.4, p.y, p.z);
        this.dummyObj.rotation.set(this.elapsed + p.phase, this.elapsed * 0.8, 0);
        this.dummyObj.scale.setScalar(0.9);
        this.dummyObj.updateMatrix();
        this.petalMesh.setMatrixAt(i, this.dummyObj.matrix);
      }
      this.petalMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.root);
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
