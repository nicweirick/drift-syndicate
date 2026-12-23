import * as THREE from 'three';
import { BoxCollider, SpeechBubbleData } from '../types';
import { DOCKS_DRIFT_DONUT, HERO_ROUNDABOUT, JUMP_RAMPS, WorldMapData } from './MapLayout';
import {
  createCrateTexture,
  createHayBaleTexture,
  createToonMaterial,
} from './ToonMaterials';

export type PropKind = 'cone' | 'crate' | 'hydrant' | 'barrier';

interface SmashProp {
  id: number;
  kind: PropKind;
  mesh: THREE.Group;
  homeX: number;
  homeY: number;
  homeZ: number;
  homeRotY: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  radius: number;
  halfH: number;
  cashValue: number;
  state: 'intact' | 'flying' | 'waiting' | 'spawning';
  timer: number;
}

interface Pedestrian {
  id: string;
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  t: number;
  dir: number;
  walkSpeed: number;
  x: number;
  z: number;
  baseY: number;
  dodgeX: number;
  dodgeZ: number;
  hopVel: number;
  hopY: number;
  heading: number;
  walkPhase: number;
  bubbleText: string | null;
  bubbleAge: number;
  bubbleDuration: number;
  bubbleCooldown: number;
}

export interface PropsAndPedsUpdateResult {
  smashedCount: number;
  smashCash: number;
  smashPositions: Array<{ x: number; z: number }>;
  speechBubbles: SpeechBubbleData[];
}

export interface PlayerMotionSample {
  x: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
  isDrifting: boolean;
  driftAngleDeg: number;
}

const SMASH_QUOTES = [
  'CONES HAVE FAMILIES!',
  'WATCH THE HAY BALES!',
  'GOLD IN THE TRUNK!',
  'MY TERRACOTTA POT!!',
  'MAMMA MIA!!',
  'WHO PAYS FOR THAT?!',
  'NOT THE LEMONS!!',
];

const DRIFT_QUOTES = [
  'TREVI DRIFT!!',
  'MAKE A WISH!',
  'MY ESPRESSO!',
  "THE MINI'S LOOSE!",
  'GOLD IN THE TRUNK!',
  'BELLISSIMO DRIFT!',
  'MAGNIFICO ANGLE!',
  'BRAVO!! 10/10!',
];

const SPEED_QUOTES = [
  "THE MINI'S LOOSE!",
  'PIANO, PIANO!!',
  'MY GELATO!!',
  'MAKE A WISH!',
  'SLOW DOWN MANIACO!',
  'ATTENZIONE!!',
];

const RESPAWN_SECONDS = 25;

/**
 * Solar Riviera smashable props (coral/cream GP cones, golden straw hay bales,
 * terracotta potted citrus planters, Mediterranean wooden wine crates) & sunlit
 * Riviera sidewalk spectators/strollers with zero black outlines!
 */
export class PropsAndPedsManager {
  private readonly root: THREE.Group;
  private readonly props: SmashProp[] = [];
  private readonly peds: Pedestrian[] = [];

  private smashQuoteIdx = 0;
  private driftQuoteIdx = 0;
  private speedQuoteIdx = 0;
  private globalBubbleCooldown = 0;

  private readonly coneGeo: THREE.ConeGeometry;
  private readonly coneBandGeo: THREE.CylinderGeometry;
  private readonly coneBaseGeo: THREE.BoxGeometry;
  private readonly crateGeo: THREE.BoxGeometry;
  private readonly potGeo: THREE.CylinderGeometry;
  private readonly potRimGeo: THREE.CylinderGeometry;
  private readonly bushGeo: THREE.IcosahedronGeometry;
  private readonly lemonGeo: THREE.SphereGeometry;
  private readonly hayBaleGeo: THREE.BoxGeometry;

  private readonly coneMat: THREE.MeshLambertMaterial;
  private readonly creamMat: THREE.MeshLambertMaterial;
  private readonly espressoBaseMat: THREE.MeshLambertMaterial;
  private readonly crateMat: THREE.MeshLambertMaterial;
  private readonly terracottaMat: THREE.MeshLambertMaterial;
  private readonly citrusLeafMat: THREE.MeshLambertMaterial;
  private readonly lemonMat: THREE.MeshLambertMaterial;
  private readonly hayBaleMat: THREE.MeshLambertMaterial;

  constructor(scene: THREE.Scene, map: WorldMapData) {
    this.root = new THREE.Group();
    this.root.name = 'PropsAndPedestrians';
    scene.add(this.root);

    this.coneGeo = new THREE.ConeGeometry(0.42, 1.22, 12);
    this.coneBandGeo = new THREE.CylinderGeometry(0.21, 0.29, 0.28, 12);
    this.coneBaseGeo = new THREE.BoxGeometry(0.94, 0.14, 0.94);
    this.crateGeo = new THREE.BoxGeometry(1.75, 1.75, 1.75);
    this.potGeo = new THREE.CylinderGeometry(0.46, 0.34, 0.78, 10);
    this.potRimGeo = new THREE.CylinderGeometry(0.52, 0.48, 0.14, 10);
    this.bushGeo = new THREE.IcosahedronGeometry(0.54, 1);
    this.lemonGeo = new THREE.SphereGeometry(0.11, 6, 5);
    this.hayBaleGeo = new THREE.BoxGeometry(2.35, 1.12, 1.25);

    this.coneMat = createToonMaterial(0xd9534f); // Coral-red GP cone
    this.creamMat = createToonMaterial(0xf7eedc); // Warm Riviera cream
    this.espressoBaseMat = createToonMaterial(0x4a3525);
    this.crateMat = createToonMaterial(0xffffff, { map: createCrateTexture() });
    this.terracottaMat = createToonMaterial(0xc65d3b);
    this.citrusLeafMat = createToonMaterial(0x527f42);
    this.lemonMat = createToonMaterial(0xf7ce46);
    this.hayBaleMat = createToonMaterial(0xffffff, { map: createHayBaleTexture() });

    this.spawnAllProps(map.colliders);
    this.spawnAllPedestrians(map.colliders);
  }

  private insideAnyCollider(x: number, z: number, pad: number, colliders: BoxCollider[]): boolean {
    for (const c of colliders) {
      if (x >= c.minX - pad && x <= c.maxX + pad && z >= c.minZ - pad && z <= c.maxZ + pad) {
        return true;
      }
    }
    return false;
  }

  private buildPropGroup(kind: PropKind): { group: THREE.Group; radius: number; halfH: number; cash: number } {
    const group = new THREE.Group();

    if (kind === 'cone') {
      const base = new THREE.Mesh(this.coneBaseGeo, this.espressoBaseMat);
      base.position.y = -0.55;
      base.castShadow = true;
      group.add(base);

      const cone = new THREE.Mesh(this.coneGeo, this.coneMat);
      cone.position.y = 0.06;
      cone.castShadow = true;
      group.add(cone);

      const band = new THREE.Mesh(this.coneBandGeo, this.creamMat);
      band.position.y = 0.1;
      group.add(band);

      return { group, radius: 0.75, halfH: 0.62, cash: 15 };
    }

    if (kind === 'crate') {
      const box = new THREE.Mesh(this.crateGeo, this.crateMat);
      box.castShadow = true;
      box.receiveShadow = true;
      group.add(box);
      return { group, radius: 1.15, halfH: 0.88, cash: 25 };
    }

    if (kind === 'hydrant') {
      // Terracotta Riviera flowerpot with tiny lemon bush!
      const pot = new THREE.Mesh(this.potGeo, this.terracottaMat);
      pot.position.y = -0.25;
      pot.castShadow = true;
      pot.receiveShadow = true;
      group.add(pot);

      const rim = new THREE.Mesh(this.potRimGeo, this.terracottaMat);
      rim.position.y = 0.14;
      group.add(rim);

      const bush = new THREE.Mesh(this.bushGeo, this.citrusLeafMat);
      bush.position.y = 0.56;
      bush.castShadow = true;
      group.add(bush);

      // Tiny sunlit yellow lemons nestled in the foliage!
      for (const [lx, ly, lz] of [
        [0.32, 0.68, 0.22],
        [-0.3, 0.56, 0.28],
        [0.06, 0.82, -0.32],
      ]) {
        const lemon = new THREE.Mesh(this.lemonGeo, this.lemonMat);
        lemon.position.set(lx, ly, lz);
        group.add(lemon);
      }

      return { group, radius: 0.8, halfH: 0.65, cash: 30 };
    }

    // Golden Riviera Straw Hay Bale (matching mockup_solar_riviera!)
    const bale = new THREE.Mesh(this.hayBaleGeo, this.hayBaleMat);
    bale.castShadow = true;
    bale.receiveShadow = true;
    group.add(bale);
    return { group, radius: 1.28, halfH: 0.56, cash: 25 };
  }

  private addProp(
    kind: PropKind,
    x: number,
    z: number,
    rotY: number,
    colliders: BoxCollider[],
    baseElevation = 0,
  ): void {
    if (this.insideAnyCollider(x, z, 0.7, colliders)) return;
    if (Math.hypot(x - 112, z - -180) < 10) return;
    for (const ramp of JUMP_RAMPS) {
      if (Math.hypot(x - ramp.x, z - ramp.z) < 14) return;
    }

    const built = this.buildPropGroup(kind);
    const homeY = baseElevation + built.halfH;
    built.group.position.set(x, homeY, z);
    built.group.rotation.y = rotY;
    this.root.add(built.group);

    this.props.push({
      id: this.props.length,
      kind,
      mesh: built.group,
      homeX: x,
      homeY,
      homeZ: z,
      homeRotY: rotY,
      x,
      y: homeY,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: rotY,
      rz: 0,
      vrx: 0,
      vry: 0,
      vrz: 0,
      radius: built.radius,
      halfH: built.halfH,
      cashValue: built.cash,
      state: 'intact',
      timer: 0,
    });
  }

  private spawnAllProps(colliders: BoxCollider[]): void {
    const rcx = HERO_ROUNDABOUT.x;
    const rcz = HERO_ROUNDABOUT.z;

    // 1. Coral & cream GP racing cones around Piazza del Sole roundabout
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.14;
      this.addProp('cone', rcx + Math.cos(a) * 27.6, rcz + Math.sin(a) * 27.6, a, colliders);
    }
    // Golden Riviera hay bales lining the outer curve of Piazza del Sole (just like the mockup!)
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.22;
      const modQ = Math.abs(((a + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4);
      if (modQ < 0.28) continue;
      this.addProp(
        i % 2 === 0 ? 'barrier' : 'cone',
        rcx + Math.cos(a) * 60.2,
        rcz + Math.sin(a) * 60.2,
        -a + Math.PI * 0.5,
        colliders,
      );
    }

    // 2. Cones along Approach Boulevard, Villa Quarter corners & Amalfi Corniche
    const coneCoords: Array<[number, number]> = [
      [96, -192],
      [92, -192],
      [88, -192],
      [70, -168],
      [66, -168],
      [40, -192],
      [36, -192],
      [-167, -193],
      [-167, -167],
      [-193, -193],
      [-193, -167],
      [-101, -193],
      [-79, -167],
      [-167, -101],
      [-193, -79],
      [-167, -281],
      [-16, -193],
      [-16, -167],
      [16, -16],
      [-16, -16],
      [-257, 250],
      [-253, 254],
      [-248, 258],
      [-195, 251],
      [-190, 251],
      [-120, 276],
      [-115, 276],
      [-50, 276],
      [-257, 168],
      [-257, 163],
      [DOCKS_DRIFT_DONUT.x + 17.5, DOCKS_DRIFT_DONUT.z],
      [DOCKS_DRIFT_DONUT.x - 17.5, DOCKS_DRIFT_DONUT.z],
      [DOCKS_DRIFT_DONUT.x, DOCKS_DRIFT_DONUT.z + 17.5],
      [DOCKS_DRIFT_DONUT.x, DOCKS_DRIFT_DONUT.z - 17.5],
      [DOCKS_DRIFT_DONUT.x + 12.5, DOCKS_DRIFT_DONUT.z + 12.5],
      [DOCKS_DRIFT_DONUT.x - 12.5, DOCKS_DRIFT_DONUT.z - 12.5],
    ];
    for (const [cx, cz] of coneCoords) {
      this.addProp('cone', cx, cz, 0, colliders);
    }

    // 3. Mediterranean wine & harbor wooden crates in Porto Vecchio
    const crateCoords: Array<[number, number]> = [
      [58, 56],
      [60, 58],
      [56, 58],
      [122, 122],
      [124, 124],
      [120, 124],
      [122, 56],
      [124, 58],
      [58, 124],
      [60, 122],
      [212, 86],
      [214, 88],
      [246, 88],
      [248, 90],
      [158, 212],
      [158, 215],
      [196, 206],
      [198, 208],
      [278, 164],
      [280, 166],
      [105, 276],
      [108, 276],
    ];
    for (let i = 0; i < crateCoords.length; i++) {
      this.addProp('crate', crateCoords[i][0], crateCoords[i][1], i * 0.4, colliders);
    }

    // 4. Terracotta potted citrus planters along Villa Quarter & Piazza sidewalks
    const potCoords: Array<[number, number]> = [
      [-196, -162],
      [-164, -196],
      [-104, -162],
      [-76, -104],
      [-196, -76],
      [-18, -104],
      [20, -164],
      [72, -196],
      [152, -104],
      [208, -104],
      [-164, -256],
      [-76, -256],
    ];
    for (const [hx, hz] of potCoords) {
      this.addProp('hydrant', hx, hz, 0, colliders, 0.28);
    }

    // 5. Golden Riviera Hay Bales along Corniche bends, Porto Vecchio & wide boulevard shoulders!
    const haySpecs: Array<[number, number, number]> = [
      [16, 46, Math.PI * 0.5],
      [16, 50, Math.PI * 0.5],
      [280, 250, Math.PI * 0.5],
      [280, 254, Math.PI * 0.5],
      [164, 282, 0],
      [168, 282, 0],
      [-282, 120, Math.PI * 0.5],
      [-282, 124, Math.PI * 0.5],
      [-214, 276, 0],
      [-210, 276, 0],
      [-80, 276, 0],
      [-76, 276, 0],
      [-310, -140, Math.PI * 0.5],
      [308, -140, Math.PI * 0.5],
    ];
    for (const [bx, bz, rot] of haySpecs) {
      this.addProp('barrier', bx, bz, rot, colliders);
    }

    // 6. Dense "Bowling-Pin" Smash Clusters of Golden Hay Bales & Coral GP Cones
    // along wide boulevard shoulders & Piazza Trevi approaches (keeping main lanes & ramps clear!)
    const bowlingClusters: Array<{ x: number; z: number; rot: number; kind: PropKind }> = [
      // Villa Quarter Grand Boulevard south shoulder (x = -40..-70, z = -168) — 6-pin triangle!
      { x: -38, z: -168.5, rot: 0, kind: 'barrier' },
      { x: -41, z: -168.5, rot: 0, kind: 'barrier' },
      { x: -44, z: -168.5, rot: 0, kind: 'barrier' },
      { x: -39.5, z: -170.5, rot: 0, kind: 'cone' },
      { x: -42.5, z: -170.5, rot: 0, kind: 'cone' },
      { x: -41, z: -172.2, rot: 0, kind: 'cone' },

      // Grand Central Ave wide east shoulder (x = 12, z = -120..-108) — bowling strip!
      { x: 12.2, z: -118, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: 12.2, z: -115, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: 12.2, z: -112, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: 10.2, z: -116.5, rot: 0, kind: 'cone' },
      { x: 10.2, z: -113.5, rot: 0, kind: 'cone' },
      { x: 8.6, z: -115, rot: 0, kind: 'cone' },

      // Piazza Trevi south boulevard shoulder (x = 168.5, z = -112..-102)
      { x: 168.5, z: -110, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: 168.5, z: -107, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: 168.5, z: -104, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: 170.6, z: -108.5, rot: 0, kind: 'cone' },
      { x: 170.6, z: -105.5, rot: 0, kind: 'cone' },

      // Cross-City Boulevard wide shoulder near Piazza/Porto border (x = 85..100, z = 12.2)
      { x: 88, z: 12.2, rot: 0, kind: 'barrier' },
      { x: 91, z: 12.2, rot: 0, kind: 'barrier' },
      { x: 94, z: 12.2, rot: 0, kind: 'barrier' },
      { x: 89.5, z: 10.2, rot: 0, kind: 'cone' },
      { x: 92.5, z: 10.2, rot: 0, kind: 'cone' },
      { x: 91, z: 8.6, rot: 0, kind: 'cone' },

      // Villa Quarter west main ave shoulder (x = -191.5, z = -225..-215)
      { x: -191.5, z: -224, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: -191.5, z: -221, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: -191.5, z: -218, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: -189.4, z: -222.5, rot: 0, kind: 'cone' },
      { x: -189.4, z: -219.5, rot: 0, kind: 'cone' },

      // Amalfi Corniche beachfront chicane hay-bale bowling line (x = -165..-155, z = 252.5)
      { x: -164, z: 252.5, rot: 0, kind: 'barrier' },
      { x: -161, z: 252.5, rot: 0, kind: 'barrier' },
      { x: -158, z: 252.5, rot: 0, kind: 'barrier' },
      { x: -162.5, z: 254.6, rot: 0, kind: 'cone' },
      { x: -159.5, z: 254.6, rot: 0, kind: 'cone' },
    ];
    for (const bp of bowlingClusters) {
      this.addProp(bp.kind, bp.x, bp.z, bp.rot, colliders);
    }
  }

  private buildPedestrianMesh(
    shirtHex: number,
    hairHex: number,
    hasSunHat: boolean,
  ): {
    group: THREE.Group;
    leftLeg: THREE.Mesh;
    rightLeg: THREE.Mesh;
  } {
    const group = new THREE.Group();

    const shirtMat = createToonMaterial(shirtHex);
    const pantsMat = createToonMaterial(0x4f4338); // Warm linen-khaki/espresso trousers
    const skinMat = createToonMaterial(0xf2c29d);
    const hairMat = createToonMaterial(hairHex);

    const legGeo = new THREE.BoxGeometry(0.24, 0.72, 0.24);
    const leftLeg = new THREE.Mesh(legGeo, pantsMat);
    leftLeg.position.set(-0.15, 0.36, 0);
    leftLeg.castShadow = true;
    group.add(leftLeg);

    const rightLeg = new THREE.Mesh(legGeo, pantsMat);
    rightLeg.position.set(0.15, 0.36, 0);
    rightLeg.castShadow = true;
    group.add(rightLeg);

    const torsoGeo = new THREE.BoxGeometry(0.66, 0.85, 0.42);
    const torso = new THREE.Mesh(torsoGeo, shirtMat);
    torso.position.y = 1.12;
    torso.castShadow = true;
    group.add(torso);

    const headGeo = new THREE.SphereGeometry(0.32, 10, 8);
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.82;
    head.castShadow = true;
    group.add(head);

    if (hasSunHat) {
      const brimGeo = new THREE.CylinderGeometry(0.56, 0.58, 0.06, 12);
      const crownGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.22, 10);
      const hatMat = createToonMaterial(0xebd29b);
      const brim = new THREE.Mesh(brimGeo, hatMat);
      brim.position.y = 2.04;
      brim.castShadow = true;
      group.add(brim);
      const crown = new THREE.Mesh(crownGeo, hatMat);
      crown.position.y = 2.15;
      group.add(crown);
    } else {
      const hairGeo = new THREE.SphereGeometry(0.34, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58);
      const hair = new THREE.Mesh(hairGeo, hairMat);
      hair.position.set(0, 1.85, -0.02);
      group.add(hair);
    }

    return { group, leftLeg, rightLeg };
  }

  private spawnAllPedestrians(colliders: BoxCollider[]): void {
    const shirtColors = [
      0xf5ecd9, // Sunlit Riviera linen
      0x2c66a3, // Riviera cobalt polo
      0xd95f48, // Terracotta coral shirt
      0x5d8264, // Olive sage linen
      0xedb84c, // Lemon ochre cardigan
      0x41a6b3, // Mediterranean aqua
      0xd9738c, // Bougainvillea rose
      0x8c6244, // Warm espresso knit
    ];
    const hairColors = [0x3d2a1d, 0x5c3c24, 0x8a5e36, 0x2c221b, 0xb88b52];

    const rcx = HERO_ROUNDABOUT.x;
    const rcz = HERO_ROUNDABOUT.z;

    const routes: Array<{ ax: number; az: number; bx: number; bz: number; y: number }> = [
      { ax: rcx - 66, az: rcz - 18, bx: rcx - 48, bz: rcz - 48, y: 0.28 },
      { ax: rcx - 48, az: rcz - 48, bx: rcx - 18, bz: rcz - 66, y: 0.28 },
      { ax: rcx + 18, az: rcz - 66, bx: rcx + 48, bz: rcz - 48, y: 0.28 },
      { ax: rcx + 48, az: rcz - 48, bx: rcx + 66, bz: rcz - 18, y: 0.28 },
      { ax: rcx + 66, az: rcz + 18, bx: rcx + 48, bz: rcz + 48, y: 0.28 },
      { ax: rcx + 48, az: rcz + 48, bx: rcx + 18, bz: rcz + 66, y: 0.28 },
      { ax: rcx - 18, az: rcz + 66, bx: rcx - 48, bz: rcz + 48, y: 0.28 },
      { ax: rcx - 48, az: rcz + 48, bx: rcx - 66, bz: rcz + 18, y: 0.28 },

      { ax: 24, az: -199, bx: 102, bz: -199, y: 0.28 },
      { ax: 100, az: -161, bx: 24, bz: -161, y: 0.28 },
      { ax: 62, az: -199, bx: 108, bz: -199, y: 0.28 },
      { ax: 159, az: -108, bx: 159, bz: -24, y: 0.28 },
      { ax: 201, az: -24, bx: 201, bz: -108, y: 0.28 },
      { ax: 159, az: -335, bx: 159, bz: -252, y: 0.28 },

      { ax: -198, az: -162, bx: -292, bz: -162, y: 0.28 },
      { ax: -198, az: -198, bx: -292, bz: -198, y: 0.28 },
      { ax: -162, az: -162, bx: -106, bz: -162, y: 0.28 },
      { ax: -162, az: -198, bx: -106, bz: -198, y: 0.28 },
      { ax: -74, az: -162, bx: -20, bz: -162, y: 0.28 },
      { ax: -74, az: -198, bx: -20, bz: -198, y: 0.28 },
      { ax: -162, az: -106, bx: -162, bz: -160, y: 0.28 },
      { ax: -198, az: -254, bx: -198, bz: -200, y: 0.28 },
      { ax: -74, az: -74, bx: -20, bz: -74, y: 0.28 },
      { ax: -162, az: -74, bx: -106, bz: -74, y: 0.28 },
      { ax: -198, az: -74, bx: -290, bz: -74, y: 0.28 },
      { ax: -162, az: -286, bx: -106, bz: -286, y: 0.28 },

      { ax: -242, az: 284, bx: -196, bz: 284, y: 0 },
      { ax: -164, az: 284, bx: -108, bz: 284, y: 0 },
      { ax: -96, az: 284, bx: -32, bz: 284, y: 0 },
      { ax: -180, az: 286, bx: -180, bz: 308, y: 0.35 },
      { ax: -290, az: 54, bx: -290, bz: 110, y: 0 },
      { ax: -290, az: 168, bx: -290, bz: 222, y: 0 },

      { ax: 312, az: 36, bx: 312, bz: 112, y: 0 },
      { ax: 312, az: 172, bx: 312, bz: 262, y: 0 },
      { ax: 64, az: 312, bx: 152, bz: 312, y: 0 },
      { ax: 196, az: 312, bx: 278, bz: 312, y: 0 },
    ];

    for (let i = 0; i < routes.length; i++) {
      const r = routes[i];
      const midX = (r.ax + r.bx) * 0.5;
      const midZ = (r.az + r.bz) * 0.5;
      if (this.insideAnyCollider(midX, midZ, 0.5, colliders)) continue;

      const built = this.buildPedestrianMesh(
        shirtColors[i % shirtColors.length],
        hairColors[i % hairColors.length],
        i % 3 === 0,
      );
      const tInit = (i * 0.37) % 1;
      const startX = r.ax + (r.bx - r.ax) * tInit;
      const startZ = r.az + (r.bz - r.az) * tInit;
      built.group.position.set(startX, r.y, startZ);
      this.root.add(built.group);

      this.peds.push({
        id: `ped-${i}`,
        group: built.group,
        leftLeg: built.leftLeg,
        rightLeg: built.rightLeg,
        ax: r.ax,
        az: r.az,
        bx: r.bx,
        bz: r.bz,
        t: tInit,
        dir: i % 2 === 0 ? 1 : -1,
        walkSpeed: 2.3 + (i % 4) * 0.45,
        x: startX,
        z: startZ,
        baseY: r.y,
        dodgeX: 0,
        dodgeZ: 0,
        hopVel: 0,
        hopY: 0,
        heading: Math.atan2(r.bx - r.ax, r.bz - r.az),
        walkPhase: i * 1.1,
        bubbleText: null,
        bubbleAge: 0,
        bubbleDuration: 3.1,
        bubbleCooldown: 0,
      });
    }
  }

  public update(dt: number, player: PlayerMotionSample): PropsAndPedsUpdateResult {
    const safeDt = Math.min(dt, 0.05);
    let smashedCount = 0;
    let smashCash = 0;
    const smashPositions: Array<{ x: number; z: number }> = [];

    const carRadius = 2.25;
    for (let i = 0; i < this.props.length; i++) {
      const p = this.props[i];

      if (p.state === 'intact') {
        const dx = p.x - player.x;
        const dz = p.z - player.z;
        const hitDist = carRadius + p.radius;
        if (dx * dx + dz * dz < hitDist * hitDist && player.speed > 1.8) {
          const d = Math.hypot(dx, dz) || 1;
          const nx = dx / d;
          const nz = dz / d;
          const launchBoost = Math.min(26, Math.max(8, player.speed * 0.65));

          p.state = 'flying';
          p.timer = 0;
          p.vx = player.vx * 1.08 + nx * launchBoost;
          p.vz = player.vz * 1.08 + nz * launchBoost;
          p.vy = 8.5 + Math.min(10, player.speed * 0.25) + ((i * 7) % 4);
          p.vrx = (i % 2 === 0 ? 1 : -1) * (8 + (i % 5) * 2.2);
          p.vry = ((i % 3) - 1) * 9;
          p.vrz = (i % 2 === 1 ? 1 : -1) * (7 + (i % 4) * 2.4);

          smashedCount++;
          smashCash += p.cashValue;
          smashPositions.push({ x: p.x, z: p.z });
        }
      } else if (p.state === 'flying') {
        p.timer += safeDt;
        p.vy -= 34 * safeDt;
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
        p.z += p.vz * safeDt;
        p.rx += p.vrx * safeDt;
        p.ry += p.vry * safeDt;
        p.rz += p.vrz * safeDt;

        if (p.y < p.halfH) {
          p.y = p.halfH;
          if (Math.abs(p.vy) > 2.2) {
            p.vy = -p.vy * 0.42;
            p.vx *= 0.72;
            p.vz *= 0.72;
            p.vrx *= 0.68;
            p.vrz *= 0.68;
          } else {
            p.vy = 0;
            p.vx *= Math.pow(0.08, safeDt);
            p.vz *= Math.pow(0.08, safeDt);
            p.vrx *= Math.pow(0.05, safeDt);
            p.vry *= Math.pow(0.05, safeDt);
            p.vrz *= Math.pow(0.05, safeDt);
          }
        }

        const fadeStart = 3.6;
        const hideAt = 4.3;
        if (p.timer > fadeStart) {
          const s = Math.max(0.01, 1 - (p.timer - fadeStart) / (hideAt - fadeStart));
          p.mesh.scale.setScalar(s);
        }

        p.mesh.position.set(p.x, p.y, p.z);
        p.mesh.rotation.set(p.rx, p.ry, p.rz);

        if (p.timer >= hideAt) {
          p.state = 'waiting';
          p.timer = 0;
          p.mesh.visible = false;
        }
      } else if (p.state === 'waiting') {
        p.timer += safeDt;
        if (p.timer >= RESPAWN_SECONDS - 4.3) {
          if (Math.hypot(p.homeX - player.x, p.homeZ - player.z) > 6.5) {
            p.state = 'spawning';
            p.timer = 0;
            p.x = p.homeX;
            p.y = p.homeY;
            p.z = p.homeZ;
            p.rx = 0;
            p.ry = p.homeRotY;
            p.rz = 0;
            p.mesh.position.set(p.x, p.y, p.z);
            p.mesh.rotation.set(0, p.ry, 0);
            p.mesh.scale.setScalar(0.05);
            p.mesh.visible = true;
          }
        }
      } else if (p.state === 'spawning') {
        p.timer += safeDt;
        const k = Math.min(1, p.timer / 0.35);
        const s = k < 0.7 ? (k / 0.7) * 1.15 : 1.15 - ((k - 0.7) / 0.3) * 0.15;
        p.mesh.scale.setScalar(s);
        if (k >= 1) {
          p.mesh.scale.setScalar(1);
          p.state = 'intact';
        }
      }
    }

    if (this.globalBubbleCooldown > 0) {
      this.globalBubbleCooldown = Math.max(0, this.globalBubbleCooldown - safeDt);
    }

    let activeBubbleCount = 0;
    for (const ped of this.peds) {
      if (ped.bubbleText !== null) activeBubbleCount++;
    }

    const speechBubbles: SpeechBubbleData[] = [];

    for (let i = 0; i < this.peds.length; i++) {
      const ped = this.peds[i];
      if (ped.bubbleCooldown > 0) ped.bubbleCooldown = Math.max(0, ped.bubbleCooldown - safeDt);

      const segLen = Math.hypot(ped.bx - ped.ax, ped.bz - ped.az) || 1;
      ped.t += (ped.dir * ped.walkSpeed * safeDt) / segLen;
      if (ped.t >= 1) {
        ped.t = 1;
        ped.dir = -1;
      } else if (ped.t <= 0) {
        ped.t = 0;
        ped.dir = 1;
      }

      const routeX = ped.ax + (ped.bx - ped.ax) * ped.t;
      const routeZ = ped.az + (ped.bz - ped.az) * ped.t;

      const decay = Math.exp(-3.2 * safeDt);
      ped.dodgeX *= decay;
      ped.dodgeZ *= decay;

      if (ped.hopY > 0 || ped.hopVel !== 0) {
        ped.hopVel -= 26 * safeDt;
        ped.hopY += ped.hopVel * safeDt;
        if (ped.hopY <= 0) {
          ped.hopY = 0;
          ped.hopVel = 0;
        }
      }

      ped.x = routeX + ped.dodgeX;
      ped.z = routeZ + ped.dodgeZ;

      const dxPlayer = ped.x - player.x;
      const dzPlayer = ped.z - player.z;
      const distPlayer = Math.hypot(dxPlayer, dzPlayer);

      if (distPlayer < 10.5 && player.speed > 3) {
        const inv = 1 / (distPlayer || 1);
        const push = (10.5 - distPlayer) * 0.45;
        ped.dodgeX = Math.max(-3.6, Math.min(3.6, ped.dodgeX + dxPlayer * inv * push * safeDt * 12));
        ped.dodgeZ = Math.max(-3.6, Math.min(3.6, ped.dodgeZ + dzPlayer * inv * push * safeDt * 12));
        if (ped.hopY === 0) ped.hopVel = 6.2;
      }

      if (
        ped.bubbleText === null &&
        ped.bubbleCooldown <= 0 &&
        this.globalBubbleCooldown <= 0 &&
        activeBubbleCount < 3
      ) {
        let triggeredQuote: string | null = null;

        if (smashPositions.length > 0) {
          for (const sp of smashPositions) {
            if (Math.hypot(ped.x - sp.x, ped.z - sp.z) < 34) {
              triggeredQuote = SMASH_QUOTES[this.smashQuoteIdx % SMASH_QUOTES.length];
              this.smashQuoteIdx++;
              if (ped.hopY === 0) ped.hopVel = 7.0;
              break;
            }
          }
        }

        if (!triggeredQuote && player.isDrifting && player.driftAngleDeg > 16 && distPlayer < 29) {
          triggeredQuote = DRIFT_QUOTES[this.driftQuoteIdx % DRIFT_QUOTES.length];
          this.driftQuoteIdx++;
          if (ped.hopY === 0) ped.hopVel = 5.2;
        }

        if (!triggeredQuote && player.speed > 17 && distPlayer < 16) {
          triggeredQuote = SPEED_QUOTES[this.speedQuoteIdx % SPEED_QUOTES.length];
          this.speedQuoteIdx++;
          if (ped.hopY === 0) ped.hopVel = 6.0;
        }

        if (triggeredQuote) {
          ped.bubbleText = triggeredQuote;
          ped.bubbleAge = 0;
          ped.bubbleDuration = 3.1;
          ped.bubbleCooldown = 7.5;
          this.globalBubbleCooldown = 0.85;
          activeBubbleCount++;
        }
      }

      if (ped.bubbleText !== null && distPlayer < 36) {
        ped.heading = Math.atan2(player.x - ped.x, player.z - ped.z);
      } else {
        ped.heading = Math.atan2((ped.bx - ped.ax) * ped.dir, (ped.bz - ped.az) * ped.dir);
      }

      ped.walkPhase += safeDt * (ped.walkSpeed * 3.4);
      const stride = Math.sin(ped.walkPhase) * 0.45;
      ped.leftLeg.rotation.x = stride;
      ped.rightLeg.rotation.x = -stride;
      const walkBob = Math.abs(Math.cos(ped.walkPhase)) * 0.08;

      ped.group.position.set(ped.x, ped.baseY + ped.hopY + walkBob, ped.z);
      ped.group.rotation.y = ped.heading;

      if (ped.bubbleText !== null) {
        ped.bubbleAge += safeDt;
        if (ped.bubbleAge >= ped.bubbleDuration) {
          ped.bubbleText = null;
        } else {
          let opacity = 1;
          if (ped.bubbleAge < 0.18) {
            opacity = ped.bubbleAge / 0.18;
          } else if (ped.bubbleAge > ped.bubbleDuration - 0.5) {
            opacity = Math.max(0, (ped.bubbleDuration - ped.bubbleAge) / 0.5);
          }
          speechBubbles.push({
            id: ped.id,
            text: ped.bubbleText,
            x: ped.x,
            y: ped.baseY + ped.hopY + 2.85,
            z: ped.z,
            opacity,
          });
        }
      }
    }

    return {
      smashedCount,
      smashCash,
      smashPositions,
      speechBubbles,
    };
  }
}
