import * as THREE from 'three';
import { SpeechBubbleData, TrafficObstacle } from '../types';
import {
  AMALFI_PIAZZA,
  COLOSSEUM_PIAZZA,
  COMO_PIAZZA,
  FLORENCE_PIAZZA,
  HERO_ROUNDABOUT,
} from './MapLayout';
import { createGlossyRivieraMaterial, createToonMaterial } from './ToonMaterials';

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
  knockX: number;
  knockZ: number;
  knockVx: number;
  knockVz: number;
  stunTimer: number;
  wobblePhase: number;
  wobbleAmp: number;
  bubbleText: string | null;
  bubbleAge: number;
  bubbleDuration: number;
  bubbleCooldown: number;
}

const TRAFFIC_QUOTES = [
  'MAMMA MIA! MY PAINT!',
  'WATCH THE CHROME!',
  'INSURANCE!!',
  'ATTENZIONE!!',
  'MY ESPRESSO VAN!!',
  'I JUST WAXED THIS!',
  'BELLISSIMO... NOT!',
];

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function buildPolylineLoop(rawPoints: Waypoint[]): TrafficLoop {
  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < rawPoints.length; i++) {
    const a = rawPoints[i];
    const b = rawPoints[(i + 1) % rawPoints.length];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    segLengths.push(d);
    totalLen += d;
  }
  return { kind: 'poly', points: rawPoints, segLengths, totalLen };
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
 * 16 pooled vintage European Riviera vehicles cruising ALL 5 Grand Piazzas
 * (Piazza Trevi, Colosseum, Florence Duomo, Amalfi Coast, Lake Como) + the Grand Outer Italian Perimeter Ring!
 * Supports dynamic activeCount & shadow toggling for Low/Med/High Android quality tiers.
 */
export class TrafficSystem {
  private readonly root: THREE.Group;
  private readonly loops: TrafficLoop[];
  private readonly cars: TrafficCar[] = [];
  private readonly obstacles: TrafficObstacle[] = [];
  private readonly minimapPoints: Array<{ x: number; z: number }> = [];
  private readonly sampleScratch = { x: 0, z: 0, heading: 0 };

  private readonly headlightMat: THREE.MeshToonMaterial;
  private readonly taillightMat: THREE.MeshToonMaterial;
  private readonly taxiSignMat: THREE.MeshToonMaterial;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly beamMeshes: THREE.Mesh[] = [];
  private readonly chromeMat: THREE.MeshStandardMaterial;

  private activeCount = 16;
  private quoteIdx = 0;
  private darkness = 0;

  constructor(scene: THREE.Scene) {
    this.root = new THREE.Group();
    this.root.name = 'AmbientStreetTraffic';
    scene.add(this.root);

    this.chromeMat = createGlossyRivieraMaterial(0xeae6dc, { roughness: 0.22, metalness: 0.65 });
    this.headlightMat = createToonMaterial(0xfff7dc, {
      emissive: 0xffe8a6,
      emissiveIntensity: 0.28,
      noRim: true,
    });
    this.taillightMat = createToonMaterial(0xd9483b, {
      emissive: 0xff3b30,
      emissiveIntensity: 0.35,
      noRim: true,
    });
    this.taxiSignMat = createToonMaterial(0xf5c249, {
      emissive: 0xf5b832,
      emissiveIntensity: 0.25,
      noRim: true,
    });
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0xffefc2,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // 6 clean loops: 5 Grand Piazzas (inner cruise lanes clear of peach outer drift strips!) + Grand Italian Outer Perimeter Ring!
    this.loops = [
      // Loop 0: Center Piazza Trevi (0, 0) inner lane r = 34.5
      buildCircleLoop(HERO_ROUNDABOUT.x, HERO_ROUNDABOUT.z, 34.5, true),
      // Loop 1: Rome Colosseum Piazza (180, -180) inner lane r = 36.5
      buildCircleLoop(COLOSSEUM_PIAZZA.x, COLOSSEUM_PIAZZA.z, 36.5, true),
      // Loop 2: Florence Duomo Piazza (-180, -180) inner lane r = 33.5
      buildCircleLoop(FLORENCE_PIAZZA.x, FLORENCE_PIAZZA.z, 33.5, true),
      // Loop 3: Amalfi Coast Belvedere Piazza (-180, 180) inner lane r = 30.0
      buildCircleLoop(AMALFI_PIAZZA.x, AMALFI_PIAZZA.z, 30.0, true),
      // Loop 4: Lake Como Marina Piazza (180, 180) inner lane r = 30.0
      buildCircleLoop(COMO_PIAZZA.x, COMO_PIAZZA.z, 30.0, true),
      // Loop 5: Grand Italian Outer Perimeter Ring (100% paved right-hand lane, 8.2u clear of all ramps & all 5 piazzas!)
      buildPolylineLoop([
        { x: -301.8, z: -351.8 },
        { x: 311.8, z: -351.8 },
        { x: 311.8, z: -8.2 },
        { x: 286.8, z: -8.2 },
        { x: 286.8, z: 286.8 },
        { x: 8.2, z: 286.8 },
        { x: 8.2, z: 255.8 },
        { x: -261.8, z: 255.8 },
        { x: -261.8, z: -8.2 },
        { x: -301.8, z: -8.2 },
      ]),
    ];

    // Ordered so lower activeCount (8 or 12 on Low/Med Android) keeps cars balanced across ALL 5 regions!
    const specs: Array<{
      loop: number;
      frac: number;
      archetype: TrafficArchetype;
      color: number;
      speed: number;
    }> = [
      // First 8 (always active on Low/Med/High)
      { loop: 0, frac: 0.08, archetype: 'taxi', color: 0xf4e8ce, speed: 11.4 },
      { loop: 1, frac: 0.14, archetype: 'sedan', color: 0x3874ad, speed: 11.6 },
      { loop: 2, frac: 0.2, archetype: 'hatch', color: 0xd96148, speed: 11.4 },
      { loop: 3, frac: 0.12, archetype: 'hatch', color: 0x52c2cc, speed: 11.2 },
      { loop: 4, frac: 0.18, archetype: 'sedan', color: 0x4aa89c, speed: 11.2 },
      { loop: 5, frac: 0.05, archetype: 'van', color: 0x5d402d, speed: 12.6 },
      { loop: 5, frac: 0.38, archetype: 'taxi', color: 0xf2c24f, speed: 13.0 },
      { loop: 5, frac: 0.72, archetype: 'sedan', color: 0xf2e4c8, speed: 12.8 },

      // Next 4 (active on Med & High = 12)
      { loop: 0, frac: 0.42, archetype: 'hatch', color: 0x5ab59e, speed: 11.4 },
      { loop: 1, frac: 0.52, archetype: 'taxi', color: 0xf2c24f, speed: 11.6 },
      { loop: 2, frac: 0.68, archetype: 'van', color: 0x6b4c36, speed: 11.4 },
      { loop: 5, frac: 0.22, archetype: 'hatch', color: 0xe38c64, speed: 13.0 },

      // Final 4 (active on High = 16)
      { loop: 0, frac: 0.76, archetype: 'sedan', color: 0xe38c64, speed: 11.4 },
      { loop: 3, frac: 0.62, archetype: 'taxi', color: 0xf4e8ce, speed: 11.2 },
      { loop: 4, frac: 0.68, archetype: 'van', color: 0xc96442, speed: 11.2 },
      { loop: 5, frac: 0.55, archetype: 'sedan', color: 0x67839c, speed: 12.6 },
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

  public setActiveCount(count: number): void {
    this.activeCount = Math.max(0, Math.min(this.cars.length, Math.round(count)));
    for (let i = 0; i < this.cars.length; i++) {
      this.cars[i].group.visible = i < this.activeCount;
    }
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = enabled;
      }
    });
  }

  private buildTrafficCarMesh(
    archetype: TrafficArchetype,
    colorHex: number,
  ): { group: THREE.Group; bodyTilt: THREE.Group; wheels: THREE.Mesh[] } {
    const group = new THREE.Group();
    const bodyTilt = new THREE.Group();
    group.add(bodyTilt);

    const bodyMat = createGlossyRivieraMaterial(colorHex, { roughness: 0.28, metalness: 0.2 });
    const creamTopMat = createGlossyRivieraMaterial(0xf7eedc, { roughness: 0.3, metalness: 0.15 });
    const glassMat = createGlossyRivieraMaterial(0x2c4257, { roughness: 0.16, metalness: 0.35 });
    const wheelMat = createToonMaterial(0x302924, { noRim: true });
    const hubMat = this.chromeMat;

    let w = 2.04;
    let h = 0.8;
    let len = 4.32;
    let cabW = 1.76;
    let cabH = 0.7;
    let cabLen = 2.12;
    let cabZ = -0.15;

    if (archetype === 'hatch') {
      w = 1.9;
      h = 0.74;
      len = 3.68;
      cabW = 1.66;
      cabH = 0.68;
      cabLen = 1.92;
      cabZ = -0.22;
    } else if (archetype === 'van') {
      w = 2.14;
      h = 1.52;
      len = 4.82;
      cabW = 2.04;
      cabH = 0.42;
      cabLen = 3.6;
      cabZ = -0.22;
    }

    const bodyGeo = new THREE.BoxGeometry(w, h, len);
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.position.y = 0.42 + h * 0.5;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bodyTilt.add(bodyMesh);

    const cabGeo = new THREE.BoxGeometry(cabW, cabH, cabLen);
    const cabMesh = new THREE.Mesh(cabGeo, archetype === 'van' ? creamTopMat : glassMat);
    cabMesh.position.set(0, 0.42 + h + cabH * 0.48, cabZ);
    cabMesh.castShadow = true;
    bodyTilt.add(cabMesh);

    if (archetype !== 'van') {
      const roofGeo = new THREE.BoxGeometry(cabW * 0.94, 0.13, cabLen * 0.88);
      const roofMesh = new THREE.Mesh(roofGeo, archetype === 'hatch' ? creamTopMat : bodyMat);
      roofMesh.position.set(0, 0.42 + h + cabH + 0.04, cabZ);
      bodyTilt.add(roofMesh);
    } else {
      const wsGeo = new THREE.BoxGeometry(w * 0.84, 0.62, 0.14);
      const wsMesh = new THREE.Mesh(wsGeo, glassMat);
      wsMesh.position.set(0, 1.48, len * 0.5 - 0.04);
      bodyTilt.add(wsMesh);
    }

    if (archetype === 'taxi') {
      const signGeo = new THREE.BoxGeometry(0.76, 0.26, 0.34);
      const signMesh = new THREE.Mesh(signGeo, this.taxiSignMat);
      signMesh.position.set(0, 0.42 + h + cabH + 0.22, cabZ + 0.1);
      bodyTilt.add(signMesh);
    }

    const bumperGeo = new THREE.BoxGeometry(w * 1.03, 0.22, 0.22);
    const fBumper = new THREE.Mesh(bumperGeo, this.chromeMat);
    fBumper.position.set(0, 0.46, len * 0.5 + 0.05);
    bodyTilt.add(fBumper);
    const rBumper = new THREE.Mesh(bumperGeo, this.chromeMat);
    rBumper.position.set(0, 0.46, -len * 0.5 - 0.05);
    bodyTilt.add(rBumper);

    const hlGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 10);
    hlGeo.rotateX(Math.PI * 0.5);
    const tlGeo = new THREE.BoxGeometry(0.36, 0.2, 0.1);
    for (const sx of [-w * 0.34, w * 0.34]) {
      const hl = new THREE.Mesh(hlGeo, this.headlightMat);
      hl.position.set(sx, 0.78, len * 0.5 + 0.02);
      bodyTilt.add(hl);

      const tl = new THREE.Mesh(tlGeo, this.taillightMat);
      tl.position.set(sx, 0.78, -len * 0.5 - 0.02);
      bodyTilt.add(tl);
    }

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

    const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 12);
    wheelGeo.rotateZ(Math.PI * 0.5);
    const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 10);
    hubGeo.rotateZ(Math.PI * 0.5);
    const wheels: THREE.Mesh[] = [];
    const wheelZ = len * 0.32;
    const wheelX = w * 0.49;
    for (const [wx, wz] of [
      [-wheelX, wheelZ],
      [wheelX, wheelZ],
      [-wheelX, -wheelZ],
      [wheelX, -wheelZ],
    ]) {
      const wm = new THREE.Mesh(wheelGeo, wheelMat);
      wm.position.set(wx, 0.38, wz);
      wm.castShadow = true;
      const hub = new THREE.Mesh(hubGeo, hubMat);
      wm.add(hub);
      group.add(wm);
      wheels.push(wm);
    }

    return { group, bodyTilt, wheels };
  }

  public setNightMode(darkness: number): void {
    this.darkness = Math.max(0, Math.min(1, darkness));
    const nightBoost = Math.max(0, (this.darkness - 0.2) / 0.8);

    this.headlightMat.emissiveIntensity = 0.28 + nightBoost * 1.45;
    this.taillightMat.emissiveIntensity = 0.35 + nightBoost * 1.15;
    this.taxiSignMat.emissiveIntensity = 0.22 + nightBoost * 1.25;

    const beamOp = nightBoost * 0.34;
    this.beamMat.opacity = beamOp;
    const showBeams = beamOp > 0.02;
    for (let i = 0; i < this.beamMeshes.length; i++) {
      this.beamMeshes[i].visible = showBeams;
    }
  }

  public notifyTrafficHit(id: string, pushX: number, pushZ: number): void {
    for (let i = 0; i < this.activeCount; i++) {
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
          car.archetype === 'van' && this.quoteIdx % 2 === 0
            ? 'MY ESPRESSO VAN!!'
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
    return this.activeCount === this.obstacles.length
      ? this.obstacles
      : this.obstacles.slice(0, this.activeCount);
  }

  public getMinimapTraffic(): Array<{ x: number; z: number }> {
    return this.activeCount === this.minimapPoints.length
      ? this.minimapPoints
      : this.minimapPoints.slice(0, this.activeCount);
  }

  public update(
    dt: number,
    playerX: number,
    playerZ: number,
    outSpeechBubbles: SpeechBubbleData[],
  ): void {
    const safeDt = Math.min(dt, 0.05);

    for (let i = 0; i < this.activeCount; i++) {
      const car = this.cars[i];
      const loop = this.loops[car.loopIndex];

      if (car.bubbleCooldown > 0) {
        car.bubbleCooldown = Math.max(0, car.bubbleCooldown - safeDt);
      }

      let desiredSpeed = car.baseSpeed;

      if (car.stunTimer > 0) {
        car.stunTimer = Math.max(0, car.stunTimer - safeDt);
        desiredSpeed = 0;
      } else {
        const fwdX = Math.sin(car.heading);
        const fwdZ = Math.cos(car.heading);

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

        for (let j = 0; j < this.activeCount; j++) {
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

      const rate = desiredSpeed < car.curSpeed ? 6.5 : 3.2;
      car.curSpeed += (desiredSpeed - car.curSpeed) * Math.min(1, rate * safeDt);
      car.distAlong = (car.distAlong + car.curSpeed * safeDt) % loop.totalLen;

      sampleLoop(loop, car.distAlong, this.sampleScratch);

      car.knockX += car.knockVx * safeDt;
      car.knockZ += car.knockVz * safeDt;
      const velDamp = Math.exp(-5.0 * safeDt);
      car.knockVx *= velDamp;
      car.knockVz *= velDamp;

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

      const dh = wrapAngle(this.sampleScratch.heading - car.heading);
      car.heading = wrapAngle(car.heading + dh * Math.min(1, 9.5 * safeDt));

      if (car.wobbleAmp > 0.004) {
        car.wobblePhase += safeDt * 18;
        car.wobbleAmp *= Math.exp(-3.4 * safeDt);
        car.bodyTilt.rotation.z = Math.sin(car.wobblePhase) * car.wobbleAmp;
        car.bodyTilt.rotation.x = Math.cos(car.wobblePhase * 0.8) * car.wobbleAmp * 0.5;
      } else {
        car.bodyTilt.rotation.z = 0;
        car.bodyTilt.rotation.x = 0;
      }

      const spinDelta = (car.curSpeed / 0.38) * safeDt;
      for (let w = 0; w < car.wheels.length; w++) {
        car.wheels[w].rotation.x += spinDelta;
      }

      car.group.position.set(car.x, 0, car.z);
      car.group.rotation.y = car.heading;

      const obs = this.obstacles[i];
      obs.x = car.x;
      obs.z = car.z;
      obs.vx = car.vx;
      obs.vz = car.vz;
      obs.heading = car.heading;

      const mp = this.minimapPoints[i];
      mp.x = car.x;
      mp.z = car.z;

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
