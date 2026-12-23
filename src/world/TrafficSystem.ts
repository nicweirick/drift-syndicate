import * as THREE from 'three';
import { SpeechBubbleData, TrafficObstacle } from '../types';
import { HERO_ROUNDABOUT } from './MapLayout';
import {
  INK_COLOR,
  addInkEdges,
  addInvertedOutline,
  createToonMaterial,
} from './ToonMaterials';

type TrafficArchetype = 'taxi' | 'sedan' | 'hatch' | 'van';

interface Waypoint {
  x: number;
  z: number;
}

interface TrafficLoop {
  kind: 'poly' | 'circle';
  points: Waypoint[];
  segLengths: number[];
  totalLen: number;
  cx?: number;
  cz?: number;
  radius?: number;
  ccw?: boolean;
}

interface TrafficCar {
  id: string;
  archetype: TrafficArchetype;
  group: THREE.Group;
  bodyTilt: THREE.Group;
  wheels: THREE.Mesh[];
  loopIndex: number;
  distAlong: number;
  baseSpeed: number;
  curSpeed: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  radius: number;
  // Knockback & recovery stun state
  knockX: number;
  knockZ: number;
  knockVx: number;
  knockVz: number;
  stunTimer: number;
  wobblePhase: number;
  wobbleAmp: number;
  // Comic speech bubble on bump!
  bubbleText: string | null;
  bubbleAge: number;
  bubbleDuration: number;
  bubbleCooldown: number;
}

const TRAFFIC_QUOTES = [
  'HEY! MY PAINT!',
  'INSURANCE!!',
  'WATCH THE BUMPER!',
  'I JUST WAXED THIS!',
  'MY CAB!!',
  'CHECK YOUR MIRRORS!',
  'EASY MANIAC!!',
];

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Generates a smooth rounded-corner clockwise closed waypoint polyline inset by `laneOffset`
 * so cars travel cleanly in the right-hand lane (`+8.2u` off road centerline, clear of all
 * centered jump ramps and 3+ units inside road curbs!).
 */
function buildInsetRectLoop(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  laneOffset = 8.2,
  cornerRadius = 6.5,
): TrafficLoop {
  const x0 = minX + laneOffset;
  const x1 = maxX - laneOffset;
  const z0 = minZ + laneOffset;
  const z1 = maxZ - laneOffset;
  const r = cornerRadius;

  // Clockwise in XZ (+X east, +Z south): Top (W->E), Right (N->S), Bottom (E->W), Left (S->N)
  const corners: Array<{ cx: number; cz: number; startA: number; endA: number }> = [
    { cx: x1 - r, cz: z0 + r, startA: -Math.PI * 0.5, endA: 0 }, // NE corner
    { cx: x1 - r, cz: z1 - r, startA: 0, endA: Math.PI * 0.5 }, // SE corner
    { cx: x0 + r, cz: z1 - r, startA: Math.PI * 0.5, endA: Math.PI }, // SW corner
    { cx: x0 + r, cz: z0 + r, startA: Math.PI, endA: Math.PI * 1.5 }, // NW corner
  ];

  const points: Waypoint[] = [];
  const arcSteps = 4;
  for (const c of corners) {
    for (let s = 0; s <= arcSteps; s++) {
      const a = c.startA + ((c.endA - c.startA) * s) / arcSteps;
      points.push({
        x: c.cx + Math.cos(a) * r,
        z: c.cz + Math.sin(a) * r,
      });
    }
  }

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    segLengths.push(d);
    totalLen += d;
  }

  return { kind: 'poly', points, segLengths, totalLen };
}

function buildCircleLoop(cx: number, cz: number, radius: number, ccw = true): TrafficLoop {
  return {
    kind: 'circle',
    points: [],
    segLengths: [],
    totalLen: Math.PI * 2 * radius,
    cx,
    cz,
    radius,
    ccw,
  };
}

function sampleLoop(
  loop: TrafficLoop,
  dist: number,
  out: { x: number; z: number; heading: number },
): void {
  const dWrap = ((dist % loop.totalLen) + loop.totalLen) % loop.totalLen;

  if (loop.kind === 'circle' && loop.cx !== undefined && loop.cz !== undefined && loop.radius) {
    const angle = (dWrap / loop.radius) * (loop.ccw ? -1 : 1);
    out.x = loop.cx + Math.cos(angle) * loop.radius;
    out.z = loop.cz + Math.sin(angle) * loop.radius;
    // Tangent direction
    const tx = loop.ccw ? Math.sin(angle) : -Math.sin(angle);
    const tz = loop.ccw ? -Math.cos(angle) : Math.cos(angle);
    out.heading = Math.atan2(tx, tz);
    return;
  }

  let acc = 0;
  const n = loop.points.length;
  for (let i = 0; i < n; i++) {
    const len = loop.segLengths[i];
    if (acc + len >= dWrap || i === n - 1) {
      const t = len > 1e-4 ? (dWrap - acc) / len : 0;
      const a = loop.points[i];
      const b = loop.points[(i + 1) % n];
      out.x = a.x + (b.x - a.x) * t;
      out.z = a.z + (b.z - a.z) * t;
      out.heading = Math.atan2(b.x - a.x, b.z - a.z);
      return;
    }
    acc += len;
  }
}

/**
 * 16 pooled cel-shaded AI civilian vehicles cruising closed right-hand-lane loops
 * across all 4 districts (Downtown, Sakura Plaza + Hero Roundabout inner lane,
 * Coastal Highway, Industrial Docks). Zero per-frame mesh or array allocations!
 */
export class TrafficSystem {
  private readonly root: THREE.Group;
  private readonly loops: TrafficLoop[];
  private readonly cars: TrafficCar[] = [];
  private readonly obstacles: TrafficObstacle[] = [];
  private readonly minimapPoints: Array<{ x: number; z: number }> = [];
  private readonly sampleScratch = { x: 0, z: 0, heading: 0 };

  // Shared emissive & headlight beam materials driven cleanly by setNightMode(darkness)
  private readonly headlightMat: THREE.MeshToonMaterial;
  private readonly taillightMat: THREE.MeshToonMaterial;
  private readonly taxiSignMat: THREE.MeshToonMaterial;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly beamMeshes: THREE.Mesh[] = [];

  private quoteIdx = 0;
  private darkness = 0;

  constructor(scene: THREE.Scene) {
    this.root = new THREE.Group();
    this.root.name = 'AmbientStreetTraffic';
    scene.add(this.root);

    this.headlightMat = createToonMaterial(0xfff9dc, {
      emissive: 0xffeeb0,
      emissiveIntensity: 0.25,
    });
    this.taillightMat = createToonMaterial(0xd92b3a, {
      emissive: 0xff2838,
      emissiveIntensity: 0.35,
    });
    this.taxiSignMat = createToonMaterial(0xffe156, {
      emissive: 0xffd23f,
      emissiveIntensity: 0.25,
    });
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff0ba,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // 5 closed loops covering all 4 districts cleanly on right-hand lanes!
    this.loops = [
      // Loop 0: Downtown City Loop (4 cars)
      buildInsetRectLoop(-310, 0, -360, 0, 8.2, 6.5),
      // Loop 1: Sakura Plaza Perimeter Loop (3 cars)
      buildInsetRectLoop(0, 320, -360, 0, 8.2, 6.5),
      // Loop 2: Hero Roundabout Inner Cruise Lane (3 cars, r = 34.5 inside magenta drift ring!)
      buildCircleLoop(HERO_ROUNDABOUT.x, HERO_ROUNDABOUT.z, 34.5, true),
      // Loop 3: Coastal Oceanfront Loop (3 cars)
      buildInsetRectLoop(-270, 0, 0, 264, 8.2, 6.5),
      // Loop 4: Industrial Docks Harbor Loop (3 cars)
      buildInsetRectLoop(0, 295, 0, 295, 8.2, 6.5),
    ];

    const specs: Array<{
      loop: number;
      frac: number;
      archetype: TrafficArchetype;
      color: number;
      speed: number;
    }> = [
      // Downtown (4)
      { loop: 0, frac: 0.08, archetype: 'taxi', color: 0xf5c42e, speed: 12.8 },
      { loop: 0, frac: 0.33, archetype: 'sedan', color: 0x5c9fd6, speed: 12.2 },
      { loop: 0, frac: 0.58, archetype: 'van', color: 0xece8de, speed: 11.2 },
      { loop: 0, frac: 0.83, archetype: 'hatch', color: 0xe05858, speed: 13.0 },

      // Sakura Perimeter (3)
      { loop: 1, frac: 0.14, archetype: 'sedan', color: 0x62c4a0, speed: 12.5 },
      { loop: 1, frac: 0.48, archetype: 'taxi', color: 0xf5c42e, speed: 13.0 },
      { loop: 1, frac: 0.80, archetype: 'hatch', color: 0xf28da8, speed: 12.4 },

      // Sakura Roundabout Inner Ring (3)
      { loop: 2, frac: 0.05, archetype: 'taxi', color: 0xf5c42e, speed: 11.4 },
      { loop: 2, frac: 0.38, archetype: 'hatch', color: 0x79cc52, speed: 11.4 },
      { loop: 2, frac: 0.72, archetype: 'sedan', color: 0xeae2d0, speed: 11.4 },

      // Coastal Highway (3)
      { loop: 3, frac: 0.12, archetype: 'hatch', color: 0x4bc6d8, speed: 13.4 },
      { loop: 3, frac: 0.46, archetype: 'sedan', color: 0xf27a5e, speed: 13.0 },
      { loop: 3, frac: 0.78, archetype: 'van', color: 0xf5e9cc, speed: 11.8 },

      // Industrial Docks (3)
      { loop: 4, frac: 0.10, archetype: 'van', color: 0xf08c32, speed: 11.4 },
      { loop: 4, frac: 0.44, archetype: 'sedan', color: 0x7c8ea8, speed: 12.2 },
      { loop: 4, frac: 0.76, archetype: 'taxi', color: 0xf5c42e, speed: 12.6 },
    ];

    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const loop = this.loops[sp.loop];
      const distAlong = sp.frac * loop.totalLen;
      sampleLoop(loop, distAlong, this.sampleScratch);

      const built = this.buildTrafficCarMesh(sp.archetype, sp.color);
      built.group.position.set(this.sampleScratch.x, 0, this.sampleScratch.z);
      built.group.rotation.y = this.sampleScratch.heading;
      this.root.add(built.group);

      const id = `traffic-${i}`;
      const car: TrafficCar = {
        id,
        archetype: sp.archetype,
        group: built.group,
        bodyTilt: built.bodyTilt,
        wheels: built.wheels,
        loopIndex: sp.loop,
        distAlong,
        baseSpeed: sp.speed,
        curSpeed: sp.speed,
        x: this.sampleScratch.x,
        z: this.sampleScratch.z,
        vx: Math.sin(this.sampleScratch.heading) * sp.speed,
        vz: Math.cos(this.sampleScratch.heading) * sp.speed,
        heading: this.sampleScratch.heading,
        radius: sp.archetype === 'van' ? 2.05 : 1.8,
        knockX: 0,
        knockZ: 0,
        knockVx: 0,
        knockVz: 0,
        stunTimer: 0,
        wobblePhase: 0,
        wobbleAmp: 0,
        bubbleText: null,
        bubbleAge: 0,
        bubbleDuration: 2.8,
        bubbleCooldown: 0,
      };
      this.cars.push(car);

      this.obstacles.push({
        id,
        x: car.x,
        z: car.z,
        vx: car.vx,
        vz: car.vz,
        heading: car.heading,
        radius: car.radius,
      });
      this.minimapPoints.push({ x: car.x, z: car.z });
    }
  }

  private buildTrafficCarMesh(
    archetype: TrafficArchetype,
    colorHex: number,
  ): { group: THREE.Group; bodyTilt: THREE.Group; wheels: THREE.Mesh[] } {
    const group = new THREE.Group();
    const bodyTilt = new THREE.Group();
    group.add(bodyTilt);

    const bodyMat = createToonMaterial(colorHex);
    const glassMat = createToonMaterial(0x28384d);
    const bumperMat = createToonMaterial(0x282d38);
    const wheelMat = createToonMaterial(0x1f222c);

    // Dimensions per archetype (facing +Z in local space!)
    let w = 2.05;
    let h = 0.82;
    let len = 4.35;
    let cabW = 1.78;
    let cabH = 0.72;
    let cabLen = 2.15;
    let cabZ = -0.15;

    if (archetype === 'hatch') {
      w = 1.92;
      h = 0.76;
      len = 3.7;
      cabW = 1.68;
      cabH = 0.7;
      cabLen = 1.95;
      cabZ = -0.22;
    } else if (archetype === 'van') {
      w = 2.15;
      h = 1.55;
      len = 4.85;
      cabW = 2.05;
      cabH = 0.42;
      cabLen = 3.6;
      cabZ = -0.25;
    }

    // Main lower chassis
    const bodyGeo = new THREE.BoxGeometry(w, h, len);
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.position.y = 0.42 + h * 0.5;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    addInkEdges(bodyMesh, 25);
    bodyTilt.add(bodyMesh);

    // Cabin / Greenhouse
    const cabGeo = new THREE.BoxGeometry(cabW, cabH, cabLen);
    const cabMesh = new THREE.Mesh(cabGeo, archetype === 'van' ? bodyMat : glassMat);
    cabMesh.position.set(0, 0.42 + h + cabH * 0.48, cabZ);
    cabMesh.castShadow = true;
    addInkEdges(cabMesh, 25);
    bodyTilt.add(cabMesh);

    // Roof cap on sedan / taxi / hatch
    if (archetype !== 'van') {
      const roofGeo = new THREE.BoxGeometry(cabW * 0.94, 0.12, cabLen * 0.88);
      const roofMesh = new THREE.Mesh(roofGeo, bodyMat);
      roofMesh.position.set(0, 0.42 + h + cabH + 0.04, cabZ);
      addInkEdges(roofMesh, 25);
      bodyTilt.add(roofMesh);
    } else {
      // Van front windshield band
      const wsGeo = new THREE.BoxGeometry(w * 0.86, 0.62, 0.14);
      const wsMesh = new THREE.Mesh(wsGeo, glassMat);
      wsMesh.position.set(0, 1.48, len * 0.5 - 0.04);
      bodyTilt.add(wsMesh);
    }

    // Taxi glowing roof sign!
    if (archetype === 'taxi') {
      const signGeo = new THREE.BoxGeometry(0.76, 0.28, 0.34);
      const signMesh = new THREE.Mesh(signGeo, this.taxiSignMat);
      signMesh.position.set(0, 0.42 + h + cabH + 0.22, cabZ + 0.1);
      addInkEdges(signMesh, 25);
      bodyTilt.add(signMesh);
    }

    // Front & rear dark bumpers
    const bumperGeo = new THREE.BoxGeometry(w * 1.03, 0.26, 0.24);
    const fBumper = new THREE.Mesh(bumperGeo, bumperMat);
    fBumper.position.set(0, 0.46, len * 0.5 + 0.05);
    bodyTilt.add(fBumper);
    const rBumper = new THREE.Mesh(bumperGeo, bumperMat);
    rBumper.position.set(0, 0.46, -len * 0.5 - 0.05);
    bodyTilt.add(rBumper);

    // Headlights (+Z front) & Taillights (-Z rear)
    const lampGeo = new THREE.BoxGeometry(0.38, 0.22, 0.1);
    for (const sx of [-w * 0.34, w * 0.34]) {
      const hl = new THREE.Mesh(lampGeo, this.headlightMat);
      hl.position.set(sx, 0.78, len * 0.5 + 0.02);
      bodyTilt.add(hl);

      const tl = new THREE.Mesh(lampGeo, this.taillightMat);
      tl.position.set(sx, 0.78, -len * 0.5 - 0.02);
      bodyTilt.add(tl);
    }

    // Translucent ground headlight light-cone (glows brightly at Sunset & Night, 0 PointLight cost!)
    const beamShape = new THREE.Shape();
    beamShape.moveTo(-0.82, 0);
    beamShape.lineTo(0.82, 0);
    beamShape.lineTo(2.4, 8.2);
    beamShape.lineTo(-2.4, 8.2);
    beamShape.closePath();
    const beamGeo = new THREE.ShapeGeometry(beamShape);
    beamGeo.rotateX(Math.PI / 2);
    const beam = new THREE.Mesh(beamGeo, this.beamMat);
    beam.position.set(0, 0.09, len * 0.5 + 0.1);
    beam.visible = false;
    beam.renderOrder = 2;
    group.add(beam);
    this.beamMeshes.push(beam);

    // 4 stylized cel-shaded wheels with inverted-hull ink outlines
    const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 10);
    wheelGeo.rotateZ(Math.PI * 0.5);
    const wheels: THREE.Mesh[] = [];
    const wheelZ = len * 0.32;
    const wheelX = w * 0.49;
    const wheelSpots: Array<[number, number]> = [
      [-wheelX, wheelZ],
      [wheelX, wheelZ],
      [-wheelX, -wheelZ],
      [wheelX, -wheelZ],
    ];
    for (const [wx, wz] of wheelSpots) {
      const wm = new THREE.Mesh(wheelGeo, wheelMat);
      wm.position.set(wx, 0.38, wz);
      wm.castShadow = true;
      addInvertedOutline(wm, 1.12, INK_COLOR);
      group.add(wm);
      wheels.push(wm);
    }

    return { group, bodyTilt, wheels };
  }

  public setNightMode(darkness: number): void {
    this.darkness = Math.max(0, Math.min(1, darkness));
    const nightBoost = Math.max(0, (this.darkness - 0.2) / 0.8);

    this.headlightMat.emissiveIntensity = 0.25 + nightBoost * 1.45;
    this.taillightMat.emissiveIntensity = 0.35 + nightBoost * 1.15;
    this.taxiSignMat.emissiveIntensity = 0.2 + nightBoost * 1.25;

    const beamOp = nightBoost * 0.34;
    this.beamMat.opacity = beamOp;
    const showBeams = beamOp > 0.02;
    for (let i = 0; i < this.beamMeshes.length; i++) {
      this.beamMeshes[i].visible = showBeams;
    }
  }

  public notifyTrafficHit(id: string, pushX: number, pushZ: number): void {
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      if (car.id !== id) continue;

      const mag = Math.hypot(pushX, pushZ) || 1;
      const clamped = Math.min(18, Math.max(6, mag));
      car.knockVx = (pushX / mag) * clamped;
      car.knockVz = (pushZ / mag) * clamped;
      car.stunTimer = 1.9;
      car.curSpeed = 0;
      car.wobbleAmp = 0.26;
      car.wobblePhase = 0;

      if (car.bubbleCooldown <= 0) {
        car.bubbleText =
          car.archetype === 'taxi' && this.quoteIdx % 2 === 0
            ? 'MY CAB!!'
            : TRAFFIC_QUOTES[this.quoteIdx % TRAFFIC_QUOTES.length];
        this.quoteIdx++;
        car.bubbleAge = 0;
        car.bubbleDuration = 2.8;
        car.bubbleCooldown = 5.5;
      }
      return;
    }
  }

  public getTrafficObstacles(): TrafficObstacle[] {
    return this.obstacles;
  }

  public getMinimapTraffic(): Array<{ x: number; z: number }> {
    return this.minimapPoints;
  }

  public update(
    dt: number,
    playerX: number,
    playerZ: number,
    outSpeechBubbles: SpeechBubbleData[],
  ): void {
    const safeDt = Math.min(dt, 0.05);

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      const loop = this.loops[car.loopIndex];

      if (car.bubbleCooldown > 0) {
        car.bubbleCooldown = Math.max(0, car.bubbleCooldown - safeDt);
      }

      // Compute forward spacing & yield against cars ahead + player
      let desiredSpeed = car.baseSpeed;

      if (car.stunTimer > 0) {
        car.stunTimer = Math.max(0, car.stunTimer - safeDt);
        desiredSpeed = 0;
      } else {
        const fwdX = Math.sin(car.heading);
        const fwdZ = Math.cos(car.heading);

        // Yield gently if player is directly in front
        const pdx = playerX - car.x;
        const pdz = playerZ - car.z;
        const pDistSq = pdx * pdx + pdz * pdz;
        if (pDistSq < 18 * 18) {
          const pFwd = pdx * fwdX + pdz * fwdZ;
          const pLat = Math.abs(pdx * fwdZ - pdz * fwdX);
          if (pFwd > 0 && pFwd < 16 && pLat < 3.6) {
            desiredSpeed = Math.min(desiredSpeed, Math.max(0, (pFwd - 5.5) * 1.1));
          }
        }

        // Prevent stacking against any other traffic car ahead!
        for (let j = 0; j < this.cars.length; j++) {
          if (i === j) continue;
          const other = this.cars[j];
          const dx = other.x - car.x;
          const dz = other.z - car.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > 16 * 16) continue;
          const fDot = dx * fwdX + dz * fwdZ;
          const lat = Math.abs(dx * fwdZ - dz * fwdX);
          if (fDot > 0 && fDot < 15 && lat < 3.2) {
            desiredSpeed = Math.min(desiredSpeed, Math.max(0, (fDot - 6.2) * 1.3));
          }
        }
      }

      // Smooth acceleration / braking
      const rate = desiredSpeed < car.curSpeed ? 6.5 : 3.2;
      car.curSpeed += (desiredSpeed - car.curSpeed) * Math.min(1, rate * safeDt);
      car.distAlong = (car.distAlong + car.curSpeed * safeDt) % loop.totalLen;

      // Sample lane centerline
      sampleLoop(loop, car.distAlong, this.sampleScratch);

      // Integrate damped knockback displacement + smooth return to lane
      car.knockX += car.knockVx * safeDt;
      car.knockZ += car.knockVz * safeDt;
      const velDamp = Math.exp(-5.0 * safeDt);
      car.knockVx *= velDamp;
      car.knockVz *= velDamp;

      // Clamp max lateral knockback so car never gets pushed inside buildings
      const kLen = Math.hypot(car.knockX, car.knockZ);
      if (kLen > 5.2) {
        const s = 5.2 / kLen;
        car.knockX *= s;
        car.knockZ *= s;
      }

      if (car.stunTimer <= 0) {
        const laneReturn = Math.exp(-2.4 * safeDt);
        car.knockX *= laneReturn;
        car.knockZ *= laneReturn;
      }

      const prevX = car.x;
      const prevZ = car.z;
      car.x = this.sampleScratch.x + car.knockX;
      car.z = this.sampleScratch.z + car.knockZ;
      car.vx = safeDt > 1e-4 ? (car.x - prevX) / safeDt : 0;
      car.vz = safeDt > 1e-4 ? (car.z - prevZ) / safeDt : 0;

      // Smooth heading turn around corners
      const dh = wrapAngle(this.sampleScratch.heading - car.heading);
      car.heading = wrapAngle(car.heading + dh * Math.min(1, 9.5 * safeDt));

      // Body wobble rock after being bumped
      if (car.wobbleAmp > 0.004) {
        car.wobblePhase += safeDt * 18;
        car.wobbleAmp *= Math.exp(-3.4 * safeDt);
        car.bodyTilt.rotation.z = Math.sin(car.wobblePhase) * car.wobbleAmp;
        car.bodyTilt.rotation.x = Math.cos(car.wobblePhase * 0.8) * car.wobbleAmp * 0.5;
      } else {
        car.bodyTilt.rotation.z = 0;
        car.bodyTilt.rotation.x = 0;
      }

      // Spin wheels cleanly
      const spinDelta = (car.curSpeed / 0.38) * safeDt;
      for (let w = 0; w < car.wheels.length; w++) {
        car.wheels[w].rotation.x += spinDelta;
      }

      car.group.position.set(car.x, 0, car.z);
      car.group.rotation.y = car.heading;

      // Sync pre-allocated obstacle & minimap records
      const obs = this.obstacles[i];
      obs.x = car.x;
      obs.z = car.z;
      obs.vx = car.vx;
      obs.vz = car.vz;
      obs.heading = car.heading;

      const mp = this.minimapPoints[i];
      mp.x = car.x;
      mp.z = car.z;

      // Emit comic speech bubble if bumped!
      if (car.bubbleText !== null) {
        car.bubbleAge += safeDt;
        if (car.bubbleAge >= car.bubbleDuration) {
          car.bubbleText = null;
        } else {
          let opacity = 1;
          if (car.bubbleAge < 0.16) opacity = car.bubbleAge / 0.16;
          else if (car.bubbleAge > car.bubbleDuration - 0.45) {
            opacity = Math.max(0, (car.bubbleDuration - car.bubbleAge) / 0.45);
          }
          outSpeechBubbles.push({
            id: car.id,
            text: car.bubbleText,
            x: car.x,
            y: 3.1,
            z: car.z,
            opacity,
          });
        }
      }
    }
  }
}
