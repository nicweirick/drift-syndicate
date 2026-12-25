import * as THREE from 'three';
import { BoxCollider, SpeechBubbleData } from '../types';
import {
  AMALFI_PIAZZA,
  COLOSSEUM_PIAZZA,
  COMO_PIAZZA,
  FLORENCE_PIAZZA,
  HERO_ROUNDABOUT,
  JUMP_RAMPS,
  SPAWN_POINT,
  WorldMapData,
} from './MapLayout';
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
 * Solar Riviera smashable props & sunlit Italian spectators across all 5 Grand Piazzas
 * (Piazza Trevi, Rome Colosseum, Florence Duomo, Amalfi Coast, Lake Como).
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

  private readonly coneMat: THREE.MeshToonMaterial;
  private readonly creamMat: THREE.MeshToonMaterial;
  private readonly espressoBaseMat: THREE.MeshToonMaterial;
  private readonly crateMat: THREE.MeshToonMaterial;
  private readonly terracottaMat: THREE.MeshToonMaterial;
  private readonly citrusLeafMat: THREE.MeshToonMaterial;
  private readonly lemonMat: THREE.MeshToonMaterial;
  private readonly hayBaleMat: THREE.MeshToonMaterial;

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

    this.coneMat = createToonMaterial(0xea8b68); // Warm peach-coral GP cone
    this.creamMat = createToonMaterial(0xf7eedc);
    this.espressoBaseMat = createToonMaterial(0x4a3525);
    this.crateMat = createToonMaterial(0xffffff, { map: createCrateTexture() });
    this.terracottaMat = createToonMaterial(0xc65d3b);
    this.citrusLeafMat = createToonMaterial(0x527f42);
    this.lemonMat = createToonMaterial(0xf7ce46);
    this.hayBaleMat = createToonMaterial(0xffffff, { map: createHayBaleTexture() });

    this.spawnAllProps(map.colliders);
    this.spawnAllPedestrians(map.colliders);
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = enabled;
      }
    });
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
    if (Math.hypot(x - SPAWN_POINT.x, z - SPAWN_POINT.z) < 12) return;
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
    // 1. Cones & Golden Hay Bales ringing ALL 5 Grand Piazzas!
    const piazzaList = [
      { rb: HERO_ROUNDABOUT, innerCount: 10, outerCount: 12 },
      { rb: COLOSSEUM_PIAZZA, innerCount: 8, outerCount: 10 },
      { rb: FLORENCE_PIAZZA, innerCount: 8, outerCount: 8 },
      { rb: AMALFI_PIAZZA, innerCount: 6, outerCount: 8 },
      { rb: COMO_PIAZZA, innerCount: 6, outerCount: 8 },
    ];
    for (const { rb, innerCount, outerCount } of piazzaList) {
      for (let i = 0; i < innerCount; i++) {
        const a = (i / innerCount) * Math.PI * 2 + 0.18;
        this.addProp('cone', rb.x + Math.cos(a) * (rb.innerR + 1.8), rb.z + Math.sin(a) * (rb.innerR + 1.8), a, colliders);
      }
      for (let i = 0; i < outerCount; i++) {
        const a = (i / outerCount) * Math.PI * 2 + 0.25;
        const modQ = Math.abs(((a + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4);
        if (modQ < 0.28) continue;
        this.addProp(
          i % 2 === 0 ? 'barrier' : 'cone',
          rb.x + Math.cos(a) * (rb.outerR - 1.8),
          rb.z + Math.sin(a) * (rb.outerR - 1.8),
          -a + Math.PI * 0.5,
          colliders,
        );
      }
    }

    // 2. Wooden Italian wine & lakeside crates along Lake Como & Florence bridges
    const crateCoords: Array<[number, number]> = [
      [58, 168],
      [61, 168],
      [112, 168],
      [115, 168],
      [278, 120],
      [278, 123],
      [278, 224],
      [278, 227],
      [105, 282],
      [108, 282],
      [212, 282],
      [215, 282],
      [-225, -191],
      [-222, -191],
    ];
    for (let i = 0; i < crateCoords.length; i++) {
      this.addProp('crate', crateCoords[i][0], crateCoords[i][1], i * 0.4, colliders);
    }

    // 3. Terracotta potted citrus planters along Florence, Rome & Piazza Trevi sidewalks
    const potCoords: Array<[number, number]> = [
      [-104, -162],
      [-76, -104],
      [-18, -104],
      [20, -164],
      [72, -196],
      [152, -104],
      [208, -104],
      [-164, -256],
      [-76, -256],
      [-18, 86],
      [18, 86],
      [-18, -86],
    ];
    for (const [hx, hz] of potCoords) {
      this.addProp('hydrant', hx, hz, 0, colliders, 0.28);
    }

    // 4. Dense "Bowling-Pin" Smash Clusters of Golden Hay Bales & Coral GP Cones along wide boulevards!
    const bowlingClusters: Array<{ x: number; z: number; rot: number; kind: PropKind }> = [
      // Florence-Rome Grand Boulevard south shoulder (x = -38..-44, z = -168.5)
      { x: -38, z: -168.5, rot: 0, kind: 'barrier' },
      { x: -41, z: -168.5, rot: 0, kind: 'barrier' },
      { x: -44, z: -168.5, rot: 0, kind: 'barrier' },
      { x: -39.5, z: -170.5, rot: 0, kind: 'cone' },
      { x: -42.5, z: -170.5, rot: 0, kind: 'cone' },
      { x: -41, z: -172.2, rot: 0, kind: 'cone' },

      // Piazza Trevi North Boulevard east shoulder (x = 12.2, z = -118..-112)
      { x: 12.2, z: -118, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: 12.2, z: -115, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: 12.2, z: -112, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: 10.2, z: -116.5, rot: 0, kind: 'cone' },
      { x: 10.2, z: -113.5, rot: 0, kind: 'cone' },
      { x: 8.6, z: -115, rot: 0, kind: 'cone' },

      // Via Appia Colosseum south shoulder (x = 168.5, z = -110..-104)
      { x: 168.5, z: -110, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: 168.5, z: -107, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: 168.5, z: -104, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: 170.6, z: -108.5, rot: 0, kind: 'cone' },
      { x: 170.6, z: -105.5, rot: 0, kind: 'cone' },

      // Piazza Trevi East Boulevard shoulder (x = 96..102, z = 12.2)
      { x: 96, z: 12.2, rot: 0, kind: 'barrier' },
      { x: 99, z: 12.2, rot: 0, kind: 'barrier' },
      { x: 102, z: 12.2, rot: 0, kind: 'barrier' },
      { x: 97.5, z: 10.2, rot: 0, kind: 'cone' },
      { x: 100.5, z: 10.2, rot: 0, kind: 'cone' },
      { x: 99, z: 8.6, rot: 0, kind: 'cone' },

      // Amalfi Beachfront chicane hay-bale bowling line (x = -164..-158, z = 252.5)
      { x: -164, z: 252.5, rot: 0, kind: 'barrier' },
      { x: -161, z: 252.5, rot: 0, kind: 'barrier' },
      { x: -158, z: 252.5, rot: 0, kind: 'barrier' },
      { x: -162.5, z: 254.6, rot: 0, kind: 'cone' },
      { x: -159.5, z: 254.6, rot: 0, kind: 'cone' },

      // Piazza Trevi South Boulevard west shoulder (x = -12.2, z = 112..118)
      { x: -12.2, z: 112, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: -12.2, z: 115, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: -12.2, z: 118, rot: Math.PI * 0.5, kind: 'barrier' },
      { x: -10.2, z: 113.5, rot: 0, kind: 'cone' },
      { x: -10.2, z: 116.5, rot: 0, kind: 'cone' },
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
    const pantsMat = createToonMaterial(0x4f4338);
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
      0xf5ecd9,
      0x2c66a3,
      0xd95f48,
      0x5d8264,
      0xedb84c,
      0x41a6b3,
      0xf29eb4,
      0x8c6244,
    ];
    const hairColors = [0x3d2a1d, 0x5c3c24, 0x8a5e36, 0x2c221b, 0xb88b52];

    const routes: Array<{ ax: number; az: number; bx: number; bz: number; y: number }> = [
      // Center Piazza Trevi (0, 0) outer promenade strollers!
      { ax: -64, az: -18, bx: -46, bz: -46, y: 0.28 },
      { ax: -46, az: -46, bx: -18, bz: -64, y: 0.28 },
      { ax: 18, az: -64, bx: 46, bz: -46, y: 0.28 },
      { ax: 46, az: -46, bx: 64, bz: -18, y: 0.28 },
      { ax: 64, az: 18, bx: 46, bz: 46, y: 0.28 },
      { ax: 46, az: 46, bx: 18, bz: 64, y: 0.28 },
      { ax: -18, az: 64, bx: -46, bz: 46, y: 0.28 },
      { ax: -46, az: 46, bx: -64, bz: 18, y: 0.28 },

      // Rome Colosseum Piazza (180, -180) outer ring spectators
      { ax: 180 - 66, az: -180 - 18, bx: 180 - 48, bz: -180 - 48, y: 0.28 },
      { ax: 180 + 18, az: -180 - 66, bx: 180 + 48, bz: -180 - 48, y: 0.28 },
      { ax: 180 + 66, az: -180 + 18, bx: 180 + 48, bz: -180 + 48, y: 0.28 },
      { ax: 180 - 18, az: -180 + 66, bx: 180 - 48, bz: -180 + 48, y: 0.28 },

      // Florence Duomo Piazza (-180, -180) & Via Roma sidewalks
      { ax: -180 - 60, az: -180 - 16, bx: -180 - 44, bz: -180 - 44, y: 0.28 },
      { ax: -180 + 16, az: -180 - 60, bx: -180 + 44, bz: -180 - 44, y: 0.28 },
      { ax: -180 + 60, az: -180 + 16, bx: -180 + 44, bz: -180 + 44, y: 0.28 },
      { ax: -74, az: -198, bx: -20, bz: -198, y: 0.28 },
      { ax: -74, az: -162, bx: -20, bz: -162, y: 0.28 },
      { ax: 24, az: -199, bx: 102, bz: -199, y: 0.28 },
      { ax: 100, az: -161, bx: 24, bz: -161, y: 0.28 },

      // Amalfi Coast beach & boardwalk strollers
      { ax: -242, az: 284, bx: -196, bz: 284, y: 0 },
      { ax: -164, az: 284, bx: -108, bz: 284, y: 0 },
      { ax: -96, az: 284, bx: -32, bz: 284, y: 0 },
      { ax: -180, az: 286, bx: -180, bz: 308, y: 0.35 },
      { ax: -290, az: 54, bx: -290, bz: 110, y: 0 },
      { ax: -290, az: 168, bx: -290, bz: 222, y: 0 },

      // Lake Como lakeside promenade strollers
      { ax: 312, az: 36, bx: 312, bz: 112, y: 0 },
      { ax: 312, az: 172, bx: 312, bz: 262, y: 0 },
      { ax: 64, az: 312, bx: 152, bz: 312, y: 0 },
      { ax: 196, az: 312, bx: 278, bz: 312, y: 0 },
      { ax: 180 - 54, az: 180 + 18, bx: 180 - 38, bz: 180 + 42, y: 0 },
      { ax: 180 + 54, az: 180 - 18, bx: 180 + 38, bz: 180 - 42, y: 0 },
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
