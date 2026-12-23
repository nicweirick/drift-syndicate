import * as THREE from 'three';
import type { SmokeStyle, VehicleState } from '../types';
import { getVehicleToonGradient } from './CarMeshBuilder';

const MAX_PUFFS = 320;
const MAX_SKIDS = 640;
const MAX_SPARKS = 240;

const SKID_Y = 0.06;
const SKID_WIDTH = 0.42;
const SKID_MIN_STEP = 0.5;
const SKID_MAX_STEP = 9.0;

interface SmokePuff {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  rotSpeedX: number;
  rotSpeedY: number;
  age: number;
  maxAge: number;
  startScale: number;
  peakScale: number;
  sr: number;
  sg: number;
  sb: number;
  er: number;
  eg: number;
  eb: number;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  scale: number;
  r: number;
  g: number;
  b: number;
}

// Curated smoke palettes (all 6 SmokeStyles)
const CLASSIC_COLORS = [
  new THREE.Color(0xffffff),
  new THREE.Color(0xf6f8fc),
  new THREE.Color(0xeef3fa),
];

const IRIDESCENT_COLORS = [
  new THREE.Color(0xff84c4), // Cotton-candy pink
  new THREE.Color(0xffb494), // Warm pastel peach
  new THREE.Color(0xc287ff), // Pastel lavender violet
  new THREE.Color(0x8ae8ff), // Icy pastel cyan
  new THREE.Color(0xffcfa8), // Soft apricot cream
  new THREE.Color(0xe09eff), // Orchid mist
];

const GOLDEN_LOW_COLORS = [
  new THREE.Color(0xfff0be),
  new THREE.Color(0xffe184),
  new THREE.Color(0xfff7dc),
];

const GOLDEN_HIGH_COLORS = [
  new THREE.Color(0xffd23f), // Shimmering gold
  new THREE.Color(0xff8566), // Hot coral
  new THREE.Color(0xff8ad4), // Prism pink
  new THREE.Color(0x8cf0ff), // Prism cyan
  new THREE.Color(0xffe57f), // Warm champagne gold
];

const SAKURA_COLORS = [
  new THREE.Color(0xff72b4), // Cherry blossom pink
  new THREE.Color(0xff9ac9), // Cotton-candy rose
  new THREE.Color(0xffbddb), // Soft petal pink
  new THREE.Color(0xff5298), // Deep sakura magenta
  new THREE.Color(0xffd2e8), // Blush sakura cream
];

const CYBER_COLORS = [
  new THREE.Color(0x00f0ff), // Electric cyan
  new THREE.Color(0x38d6ff), // Plasma sky
  new THREE.Color(0x00a8ff), // Neon azure
  new THREE.Color(0x7ef7ff), // Ice glow
  new THREE.Color(0x5682ff), // Electric cobalt
];

const INFERNO_COLORS = [
  new THREE.Color(0xff5a1f), // Molten orange
  new THREE.Color(0xff8c24), // Blazing amber
  new THREE.Color(0xff2c49), // Hot crimson
  new THREE.Color(0xffbb33), // Flame gold
  new THREE.Color(0xff6b35), // Ember coral
];

const CLOUD_WHITE = new THREE.Color(0xf6f8fd);
const WARM_CLOUD_WHITE = new THREE.Color(0xfcf9f0);
const SAKURA_CLOUD_WHITE = new THREE.Color(0xfff1f7);
const CYBER_CLOUD_WHITE = new THREE.Color(0xe8fbff);
const INFERNO_CLOUD_WHITE = new THREE.Color(0xf2e8e2);

// Reusable scratch math objects (zero per-frame GC allocations!)
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);
const _color = new THREE.Color();
const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

function createLumpyCloudGeo(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const posAttr = geo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const n =
      1.0 +
      0.11 * Math.sin(vx * 3.7 + vy * 2.3) +
      0.08 * Math.cos(vy * 4.1 - vz * 3.1) +
      0.06 * Math.sin(vz * 3.3 + vx * 2.9);
    posAttr.setXYZ(i, vx * n, vy * n * 0.92, vz * n);
  }
  geo.computeVertexNormals();
  return geo;
}

export class DriftVFX {
  public readonly group: THREE.Group;

  private readonly puffGeo: THREE.BufferGeometry;
  private readonly smokeMat: THREE.MeshToonMaterial;
  private readonly smokeOutlineMat: THREE.MeshBasicMaterial;
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly smokeOutlineMesh: THREE.InstancedMesh;

  private readonly skidGeo: THREE.BufferGeometry;
  private readonly skidMat: THREE.MeshBasicMaterial;
  private readonly skidMesh: THREE.InstancedMesh;

  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkMat: THREE.MeshBasicMaterial;
  private readonly sparkMesh: THREE.InstancedMesh;

  private readonly puffs: SmokePuff[] = [];
  private readonly sparks: SparkParticle[] = [];

  private puffCursor = 0;
  private skidCursor = 0;
  private sparkCursor = 0;

  private smokeAccumulator = 0;
  private nitroSparkAccumulator = 0;
  private zoneSparkAccumulator = 0;
  private colorPhase = 0;

  // Rear wheel local offsets (updated when switching cars)
  private rearTrackHalf = 1.12;
  private rearWheelZ = -1.36;

  // Skid strip continuity tracking
  private hasPrevSkid = false;
  private prevLeftX = 0;
  private prevLeftZ = 0;
  private prevRightX = 0;
  private prevRightZ = 0;

  constructor(scene?: THREE.Scene) {
    this.group = new THREE.Group();
    this.group.name = 'drift-vfx';

    // 1. Pooled Billowy Cel-Shaded Tire Smoke (2 draw calls total: puffs + subtle unified outline)
    this.puffGeo = createLumpyCloudGeo();
    this.smokeMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      gradientMap: getVehicleToonGradient(),
    });
    this.smokeOutlineMat = new THREE.MeshBasicMaterial({
      color: 0x353e52,
      side: THREE.BackSide,
    });

    this.smokeMesh = new THREE.InstancedMesh(this.puffGeo, this.smokeMat, MAX_PUFFS);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.castShadow = false;
    this.smokeMesh.receiveShadow = false;

    this.smokeOutlineMesh = new THREE.InstancedMesh(
      this.puffGeo,
      this.smokeOutlineMat,
      MAX_PUFFS
    );
    this.smokeOutlineMesh.frustumCulled = false;
    this.smokeOutlineMesh.castShadow = false;
    this.smokeOutlineMesh.receiveShadow = false;

    for (let i = 0; i < MAX_PUFFS; i++) {
      this.puffs.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        rotSpeedX: 0,
        rotSpeedY: 0,
        age: 0,
        maxAge: 1,
        startScale: 0.4,
        peakScale: 1.5,
        sr: 1,
        sg: 1,
        sb: 1,
        er: 1,
        eg: 1,
        eb: 1,
      });
      this.smokeMesh.setMatrixAt(i, _zeroMat);
      this.smokeMesh.setColorAt(i, CLOUD_WHITE);
      this.smokeOutlineMesh.setMatrixAt(i, _zeroMat);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
    this.smokeOutlineMesh.instanceMatrix.needsUpdate = true;

    this.group.add(this.smokeMesh);
    this.group.add(this.smokeOutlineMesh);

    // 2. Pooled Persistent Dark Tire Skid Marks (ring buffer, 1 draw call)
    this.skidGeo = new THREE.PlaneGeometry(1, 1);
    this.skidGeo.rotateX(-Math.PI / 2);
    this.skidMat = new THREE.MeshBasicMaterial({
      color: 0x181b24,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });

    this.skidMesh = new THREE.InstancedMesh(this.skidGeo, this.skidMat, MAX_SKIDS);
    this.skidMesh.frustumCulled = false;
    this.skidMesh.renderOrder = 1;
    for (let i = 0; i < MAX_SKIDS; i++) {
      this.skidMesh.setMatrixAt(i, _zeroMat);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.skidMesh);

    // 3. Pooled Sparks, Nitro Embers & Particle Bursts (1 draw call)
    this.sparkGeo = new THREE.OctahedronGeometry(0.18, 0);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.sparkMesh = new THREE.InstancedMesh(this.sparkGeo, this.sparkMat, MAX_SPARKS);
    this.sparkMesh.frustumCulled = false;

    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparks.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.5,
        scale: 1,
        r: 1,
        g: 1,
        b: 1,
      });
      this.sparkMesh.setMatrixAt(i, _zeroMat);
      this.sparkMesh.setColorAt(i, CLOUD_WHITE);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    this.group.add(this.sparkMesh);

    if (scene) {
      scene.add(this.group);
    }
  }

  public setRearWheelOffsets(trackHalf: number, rearZ: number): void {
    this.rearTrackHalf = trackHalf;
    this.rearWheelZ = rearZ;
    this.hasPrevSkid = false;
  }

  public reset(): void {
    this.hasPrevSkid = false;
    this.smokeAccumulator = 0;
    this.nitroSparkAccumulator = 0;
    this.zoneSparkAccumulator = 0;

    for (let i = 0; i < MAX_PUFFS; i++) {
      this.puffs[i].active = false;
      this.smokeMesh.setMatrixAt(i, _zeroMat);
      this.smokeOutlineMesh.setMatrixAt(i, _zeroMat);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    this.smokeOutlineMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_SKIDS; i++) {
      this.skidMesh.setMatrixAt(i, _zeroMat);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.skidCursor = 0;

    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparks[i].active = false;
      this.sparkMesh.setMatrixAt(i, _zeroMat);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * General purpose radial particle burst (cash pickups, prop smashes, power-ups, jump landings).
   */
  public spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: string | number,
    count = 16
  ): void {
    _color.set(colorHex);
    const n = Math.min(Math.max(1, Math.round(count)), 48);

    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const horizSpeed = 4.5 + Math.random() * 10.5;
      const upSpeed = 4.5 + Math.random() * 8.5;
      const bright = 0.85 + Math.random() * 0.3;
      this.allocSpark(
        x + (Math.random() - 0.5) * 0.5,
        Math.max(0.25, y) + Math.random() * 0.35,
        z + (Math.random() - 0.5) * 0.5,
        Math.cos(ang) * horizSpeed,
        upSpeed,
        Math.sin(ang) * horizSpeed,
        0.38 + Math.random() * 0.34,
        0.85 + Math.random() * 0.85,
        Math.min(1, _color.r * bright),
        Math.min(1, _color.g * bright),
        Math.min(1, _color.b * bright)
      );
    }
  }

  /**
   * Directional fiery spark spray for building/wall/traffic/cop collisions.
   */
  public spawnCollisionSparks(
    x: number,
    y: number,
    z: number,
    nx: number,
    nz: number,
    intensity = 1.0
  ): void {
    const count = Math.round(10 + Math.min(1, Math.max(0.1, intensity)) * 18);
    const baseAng = Math.atan2(nz, nx);
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 1.9;
      const ang = baseAng + spread;
      const spd = (5 + Math.random() * 13) * (0.65 + intensity * 0.55);
      const up = 3.5 + Math.random() * 7.5;

      const t = Math.random();
      const r = 1.0;
      const g = t < 0.35 ? 0.98 : t < 0.75 ? 0.74 : 0.42;
      const b = t < 0.35 ? 0.82 : 0.14;

      this.allocSpark(
        x,
        Math.max(0.35, y),
        z,
        Math.cos(ang) * spd,
        up,
        Math.sin(ang) * spd,
        0.28 + Math.random() * 0.28,
        0.65 + Math.random() * 0.7,
        r,
        g,
        b
      );
    }
  }

  public update(state: VehicleState, smokeStyle: SmokeStyle, rawDt: number): void {
    const dt = Math.min(Math.max(Number.isFinite(rawDt) ? rawDt : 0, 0), 0.05);
    if (dt <= 0) return;

    this.colorPhase += dt * 3.4;

    const sinH = Math.sin(state.heading);
    const cosH = Math.cos(state.heading);
    const fwdX = sinH;
    const fwdZ = cosH;
    const leftX = cosH;
    const leftZ = -sinH;

    const rearCenterX = state.x + fwdX * this.rearWheelZ;
    const rearCenterZ = state.z + fwdZ * this.rearWheelZ;

    const leftWheelX = rearCenterX + leftX * this.rearTrackHalf;
    const leftWheelZ = rearCenterZ + leftZ * this.rearTrackHalf;
    const rightWheelX = rearCenterX - leftX * this.rearTrackHalf;
    const rightWheelZ = rearCenterZ - leftZ * this.rearTrackHalf;

    // 1. Emit billowy tire smoke & lay dark skid marks ONLY when grounded!
    const grounded = !state.isAirborne && state.y < 0.28;
    const slidingHard =
      grounded && (state.isDrifting || (state.speed > 7.5 && state.driftAngleDeg >= 10.5));

    if (slidingHard) {
      const intensity = Math.min(
        1.45,
        0.45 + (state.driftAngleDeg / 44) * 0.65 + (state.speed / 45) * 0.35
      );
      const puffsPerSec = 32 + intensity * 30;
      this.smokeAccumulator += puffsPerSec * dt;

      let spawnedThisFrame = 0;
      while (this.smokeAccumulator >= 1 && spawnedThisFrame < 6) {
        this.smokeAccumulator -= 1;
        spawnedThisFrame++;

        const useLeft = (this.puffCursor & 1) === 0;
        const wx = useLeft ? leftWheelX : rightWheelX;
        const wz = useLeft ? leftWheelZ : rightWheelZ;

        this.spawnSmokePuff(wx, wz, state, smokeStyle, intensity);
      }

      this.updateSkidMarks(leftWheelX, leftWheelZ, rightWheelX, rightWheelZ);

      if (state.inDriftZone) {
        this.zoneSparkAccumulator += (18 + state.driftMultiplier * 6) * dt;
        while (this.zoneSparkAccumulator >= 1) {
          this.zoneSparkAccumulator -= 1;
          const useLeft = Math.random() > 0.5;
          const sx = useLeft ? leftWheelX : rightWheelX;
          const sz = useLeft ? leftWheelZ : rightWheelZ;
          const isPink = Math.random() > 0.35;
          this.allocSpark(
            sx + (Math.random() - 0.5) * 0.4,
            0.22,
            sz + (Math.random() - 0.5) * 0.4,
            -state.vx * 0.18 + (Math.random() - 0.5) * 5.5,
            2.2 + Math.random() * 4.5,
            -state.vz * 0.18 + (Math.random() - 0.5) * 5.5,
            0.24 + Math.random() * 0.2,
            0.6 + Math.random() * 0.55,
            1.0,
            isPink ? 0.32 : 0.78,
            isPink ? 0.68 : 0.25
          );
        }
      }
    } else {
      this.hasPrevSkid = false;
      this.smokeAccumulator = Math.min(this.smokeAccumulator, 0.5);
    }

    // 2. Emit nitro boost embers trailing behind the exhaust (works midair on jumps too!)
    if (state.isBoosting) {
      this.nitroSparkAccumulator += 36 * dt;
      const tailX = state.x - fwdX * 2.55;
      const tailZ = state.z - fwdZ * 2.55;
      const baseY = Math.max(0, state.y) + 0.34;

      while (this.nitroSparkAccumulator >= 1) {
        this.nitroSparkAccumulator -= 1;
        const sideJitter = (Math.random() - 0.5) * 1.1;
        const isGold = smokeStyle === 'golden';
        const isInferno = smokeStyle === 'inferno';
        const isSakura = smokeStyle === 'sakura';
        const isCyan = !isGold && !isInferno && !isSakura && Math.random() > 0.35;

        let r = 1.0;
        let g = 0.65;
        let b = 0.22;
        if (isGold) {
          r = 1.0;
          g = 0.85;
          b = 0.25;
        } else if (isInferno) {
          r = 1.0;
          g = 0.38;
          b = 0.14;
        } else if (isSakura) {
          r = 1.0;
          g = 0.48;
          b = 0.78;
        } else if (isCyan) {
          r = 0.2;
          g = 0.94;
          b = 1.0;
        }

        this.allocSpark(
          tailX + leftX * sideJitter,
          baseY + Math.random() * 0.18,
          tailZ + leftZ * sideJitter,
          -fwdX * (10 + Math.random() * 9) + (Math.random() - 0.5) * 3.5,
          1.2 + Math.random() * 2.6,
          -fwdZ * (10 + Math.random() * 9) + (Math.random() - 0.5) * 3.5,
          0.18 + Math.random() * 0.2,
          0.65 + Math.random() * 0.5,
          r,
          g,
          b
        );
      }
    }

    // 3. Simulate & upload active smoke puffs
    this.stepPuffs(dt);

    // 4. Simulate & upload active sparks
    this.stepSparks(dt);
  }

  private spawnSmokePuff(
    wx: number,
    wz: number,
    state: VehicleState,
    smokeStyle: SmokeStyle,
    intensity: number
  ): void {
    const idx = this.puffCursor;
    this.puffCursor = (this.puffCursor + 1) % MAX_PUFFS;
    const p = this.puffs[idx];

    const jitter = 0.42;
    p.active = true;
    p.x = wx + (Math.random() - 0.5) * jitter;
    p.y = 0.34 + Math.random() * 0.22;
    p.z = wz + (Math.random() - 0.5) * jitter;

    p.vx = state.vx * 0.14 + (Math.random() - 0.5) * 2.6;
    p.vy = 1.15 + Math.random() * 1.35 + intensity * 0.45;
    p.vz = state.vz * 0.14 + (Math.random() - 0.5) * 2.6;

    p.rotX = Math.random() * Math.PI * 2;
    p.rotY = Math.random() * Math.PI * 2;
    p.rotZ = Math.random() * Math.PI * 2;
    p.rotSpeedX = (Math.random() - 0.5) * 1.4;
    p.rotSpeedY = (Math.random() - 0.5) * 1.6;

    p.age = 0;
    p.maxAge = 1.08 + Math.random() * 0.52;
    p.startScale = 0.36 + Math.random() * 0.24;
    p.peakScale = (1.18 + Math.random() * 0.78) * (0.85 + intensity * 0.32);

    // Pick signature color progression across all 6 SmokeStyles
    let birthColor: THREE.Color;
    let endColor = CLOUD_WHITE;

    if (smokeStyle === 'sakura') {
      endColor = SAKURA_CLOUD_WHITE;
      const palIdx =
        Math.floor(this.colorPhase + Math.random() * 1.7) % SAKURA_COLORS.length;
      const satMix = state.driftMultiplier >= 3 ? 1.0 : 0.82;
      _color.copy(SAKURA_CLOUD_WHITE).lerp(SAKURA_COLORS[palIdx], satMix);
      birthColor = _color;
    } else if (smokeStyle === 'cyber') {
      endColor = CYBER_CLOUD_WHITE;
      const palIdx =
        Math.floor(this.colorPhase + Math.random() * 1.7) % CYBER_COLORS.length;
      const satMix = state.driftMultiplier >= 3 ? 1.0 : 0.84;
      _color.copy(CYBER_CLOUD_WHITE).lerp(CYBER_COLORS[palIdx], satMix);
      birthColor = _color;
    } else if (smokeStyle === 'inferno') {
      endColor = INFERNO_CLOUD_WHITE;
      const palIdx =
        Math.floor(this.colorPhase + Math.random() * 1.7) % INFERNO_COLORS.length;
      const satMix = state.driftMultiplier >= 3 ? 1.0 : 0.84;
      _color.copy(INFERNO_CLOUD_WHITE).lerp(INFERNO_COLORS[palIdx], satMix);
      birthColor = _color;
    } else if (smokeStyle === 'golden') {
      endColor = WARM_CLOUD_WHITE;
      if (state.driftMultiplier >= 3) {
        const palIdx =
          Math.floor(this.colorPhase + Math.random() * 1.6) % GOLDEN_HIGH_COLORS.length;
        birthColor = GOLDEN_HIGH_COLORS[palIdx];
      } else {
        const palIdx = Math.floor(Math.random() * GOLDEN_LOW_COLORS.length);
        birthColor = GOLDEN_LOW_COLORS[palIdx];
      }
    } else if (smokeStyle === 'iridescent' && state.driftMultiplier >= 3) {
      const palIdx =
        Math.floor(this.colorPhase + Math.random() * 1.8) % IRIDESCENT_COLORS.length;
      const rawPastel = IRIDESCENT_COLORS[palIdx];
      const satMix = state.driftMultiplier >= 4 ? 1.0 : 0.76;
      _color.copy(CLOUD_WHITE).lerp(rawPastel, satMix);
      birthColor = _color;
    } else {
      const palIdx = Math.floor(Math.random() * CLASSIC_COLORS.length);
      birthColor = CLASSIC_COLORS[palIdx];
    }

    p.sr = birthColor.r;
    p.sg = birthColor.g;
    p.sb = birthColor.b;
    p.er = endColor.r;
    p.eg = endColor.g;
    p.eb = endColor.b;
  }

  private stepPuffs(dt: number): void {
    const drag = Math.exp(-2.3 * dt);
    const upDrag = Math.exp(-0.9 * dt);
    let anyChanged = false;

    for (let i = 0; i < MAX_PUFFS; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;

      anyChanged = true;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.smokeMesh.setMatrixAt(i, _zeroMat);
        this.smokeOutlineMesh.setMatrixAt(i, _zeroMat);
        continue;
      }

      p.vx *= drag;
      p.vz *= drag;
      p.vy *= upDrag;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rotX += p.rotSpeedX * dt;
      p.rotY += p.rotSpeedY * dt;

      const t = p.age / p.maxAge;
      let s: number;
      if (t < 0.28) {
        const u = t / 0.28;
        const easeOut = 1 - (1 - u) * (1 - u);
        s = p.startScale + (p.peakScale - p.startScale) * easeOut;
      } else if (t < 0.68) {
        const u = (t - 0.28) / 0.4;
        s = p.peakScale * (1 + 0.1 * Math.sin(u * Math.PI));
      } else {
        const u = (t - 0.68) / 0.32;
        const easeIn = 1 - u * u;
        s = p.peakScale * easeIn;
      }

      const colorMix = t < 0.16 ? 0 : t > 0.68 ? 1 : (t - 0.16) / 0.52;
      _color.setRGB(
        p.sr + (p.er - p.sr) * colorMix,
        p.sg + (p.eg - p.sg) * colorMix,
        p.sb + (p.eb - p.sb) * colorMix
      );
      this.smokeMesh.setColorAt(i, _color);

      _pos.set(p.x, p.y, p.z);
      _euler.set(p.rotX, p.rotY, p.rotZ);
      _quat.setFromEuler(_euler);
      _scale.set(s, s * 0.9, s);
      _mat4.compose(_pos, _quat, _scale);
      this.smokeMesh.setMatrixAt(i, _mat4);

      const outS = s * 1.065;
      _scale.set(outS, outS * 0.9, outS);
      _mat4.compose(_pos, _quat, _scale);
      this.smokeOutlineMesh.setMatrixAt(i, _mat4);
    }

    if (anyChanged) {
      this.smokeMesh.instanceMatrix.needsUpdate = true;
      if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
      this.smokeOutlineMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateSkidMarks(lx: number, lz: number, rx: number, rz: number): void {
    if (!this.hasPrevSkid) {
      this.prevLeftX = lx;
      this.prevLeftZ = lz;
      this.prevRightX = rx;
      this.prevRightZ = rz;
      this.hasPrevSkid = true;
      return;
    }

    const dl = Math.hypot(lx - this.prevLeftX, lz - this.prevLeftZ);
    const dr = Math.hypot(rx - this.prevRightX, rz - this.prevRightZ);

    if (dl > SKID_MAX_STEP || dr > SKID_MAX_STEP) {
      this.prevLeftX = lx;
      this.prevLeftZ = lz;
      this.prevRightX = rx;
      this.prevRightZ = rz;
      return;
    }

    let placed = false;

    if (dl >= SKID_MIN_STEP) {
      this.placeSkidSegment(this.prevLeftX, this.prevLeftZ, lx, lz, dl);
      this.prevLeftX = lx;
      this.prevLeftZ = lz;
      placed = true;
    }

    if (dr >= SKID_MIN_STEP) {
      this.placeSkidSegment(this.prevRightX, this.prevRightZ, rx, rz, dr);
      this.prevRightX = rx;
      this.prevRightZ = rz;
      placed = true;
    }

    if (placed) {
      this.skidMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private placeSkidSegment(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    dist: number
  ): void {
    const idx = this.skidCursor;
    this.skidCursor = (this.skidCursor + 1) % MAX_SKIDS;

    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const angle = Math.atan2(x2 - x1, z2 - z1);

    _pos.set(midX, SKID_Y, midZ);
    _quat.setFromAxisAngle(_yAxis, angle);
    _scale.set(SKID_WIDTH, 1, dist + 0.16);
    _mat4.compose(_pos, _quat, _scale);
    this.skidMesh.setMatrixAt(idx, _mat4);
  }

  private allocSpark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxAge: number,
    scale: number,
    r: number,
    g: number,
    b: number
  ): void {
    const idx = this.sparkCursor;
    this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
    const sp = this.sparks[idx];
    sp.active = true;
    sp.x = x;
    sp.y = y;
    sp.z = z;
    sp.vx = vx;
    sp.vy = vy;
    sp.vz = vz;
    sp.age = 0;
    sp.maxAge = maxAge;
    sp.scale = scale;
    sp.r = r;
    sp.g = g;
    sp.b = b;

    _color.setRGB(r, g, b);
    this.sparkMesh.setColorAt(idx, _color);
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
  }

  private stepSparks(dt: number): void {
    const gravity = 24;
    let anyChanged = false;

    for (let i = 0; i < MAX_SPARKS; i++) {
      const sp = this.sparks[i];
      if (!sp.active) continue;

      anyChanged = true;
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        sp.active = false;
        this.sparkMesh.setMatrixAt(i, _zeroMat);
        continue;
      }

      sp.vy -= gravity * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.z += sp.vz * dt;

      if (sp.y < 0.12) {
        sp.y = 0.12;
        sp.vy = Math.abs(sp.vy) * 0.42;
        sp.vx *= 0.78;
        sp.vz *= 0.78;
      }

      const lifeLeft = 1 - sp.age / sp.maxAge;
      const s = sp.scale * lifeLeft;

      _pos.set(sp.x, sp.y, sp.z);
      _euler.set(sp.age * 11, sp.age * 15, 0);
      _quat.setFromEuler(_euler);
      _scale.set(s * 0.85, s * 0.85, s * 1.45);
      _mat4.compose(_pos, _quat, _scale);
      this.sparkMesh.setMatrixAt(i, _mat4);
    }

    if (anyChanged) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.puffGeo.dispose();
    this.smokeMat.dispose();
    this.smokeOutlineMat.dispose();
    this.skidGeo.dispose();
    this.skidMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
  }
}
