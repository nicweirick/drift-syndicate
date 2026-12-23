import * as THREE from 'three';
import type { SmokeStyle, VehicleState } from '../types';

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

// Solar Riviera signature lush warm golden-cream & sunlit ivory clouds (mockup_solar_riviera!)
const CLASSIC_COLORS = [
  new THREE.Color(0xf6e9cc), // Warm sunlit cream
  new THREE.Color(0xebd6ae), // Golden-cream cloud
  new THREE.Color(0xdec292), // Warm honey sand
  new THREE.Color(0xf8efd8), // Sunlit ivory
];

const IRIDESCENT_COLORS = [
  new THREE.Color(0xffb48e), // Tuscan sunlit peach
  new THREE.Color(0xf786b4), // Bougainvillea rose
  new THREE.Color(0x76e2ea), // Mediterranean turquoise mist
  new THREE.Color(0xc996ff), // Sunset Riviera lilac
  new THREE.Color(0xf7d29c), // Warm apricot cream
  new THREE.Color(0xff9cc0), // Soft Riviera coral-pink
];

const GOLDEN_LOW_COLORS = [
  new THREE.Color(0xf8e5b4),
  new THREE.Color(0xf2d184),
  new THREE.Color(0xfbf0d0),
];

const GOLDEN_HIGH_COLORS = [
  new THREE.Color(0xf5c249), // Sunlit Grand Prix gold
  new THREE.Color(0xf28763), // Warm terracotta coral
  new THREE.Color(0xff92c2), // Bougainvillea blush
  new THREE.Color(0x6ad9e0), // Riviera turquoise shimmer
  new THREE.Color(0xf9dd82), // Champagne gold
];

const SAKURA_COLORS = [
  new THREE.Color(0xf06ca8), // Bougainvillea pink
  new THREE.Color(0xff99c4), // Rose petal
  new THREE.Color(0xffbdd9), // Soft blush pink
  new THREE.Color(0xe04f8c), // Deep Mediterranean rose
  new THREE.Color(0xffd4e6), // Cream-rose mist
];

const CYBER_COLORS = [
  new THREE.Color(0x28e2f0), // Electric Riviera cyan
  new THREE.Color(0x45c8f5), // Azure sea spray
  new THREE.Color(0x2492e8), // Deep cobalt glow
  new THREE.Color(0x88f2fa), // Pale seafoam glow
  new THREE.Color(0x52b6ff), // Bright sky blue
];

const INFERNO_COLORS = [
  new THREE.Color(0xe85a2a), // Molten terracotta-orange
  new THREE.Color(0xf58e28), // Blazing amber
  new THREE.Color(0xd9383a), // Fiery coral-crimson
  new THREE.Color(0xf5ba38), // Sun-flame gold
  new THREE.Color(0xf06e3e), // Hot ember
];

const RIVIERA_CREAM_CLOUD = new THREE.Color(0xf2e3c4);
const WARM_IVORY_CLOUD = new THREE.Color(0xf7eed8);
const SAKURA_CLOUD_WHITE = new THREE.Color(0xfcf0f4);
const CYBER_CLOUD_WHITE = new THREE.Color(0xe8f9fb);
const INFERNO_CLOUD_WHITE = new THREE.Color(0xf0e4d8);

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
      0.12 * Math.sin(vx * 3.7 + vy * 2.3) +
      0.08 * Math.cos(vy * 4.1 - vz * 3.1) +
      0.06 * Math.sin(vz * 3.3 + vx * 2.9);
    posAttr.setXYZ(i, vx * n, vy * n * 0.9, vz * n);
  }
  geo.computeVertexNormals();
  return geo;
}

export class DriftVFX {
  public readonly group: THREE.Group;

  private readonly puffGeo: THREE.BufferGeometry;
  private readonly smokeMat: THREE.MeshLambertMaterial;
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly smokeSelfLitUniform = { value: 0.48 };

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

    // 1. Pooled Smooth Sunlit Gouache/Clay Tire Smoke (1 draw call, self-lit floor so Night smoke stays vivid!)
    this.puffGeo = createLumpyCloudGeo();
    this.smokeMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
    });
    const selfLitUniform = this.smokeSelfLitUniform;
    this.smokeMat.onBeforeCompile = (shader) => {
      shader.uniforms.uSelfLit = selfLitUniform;
      shader.fragmentShader =
        'uniform float uSelfLit;\n' +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * uSelfLit;'
        );
    };
    this.smokeMat.customProgramCacheKey = () => 'riviera-selflit-smoke-v1';

    this.smokeMesh = new THREE.InstancedMesh(this.puffGeo, this.smokeMat, MAX_PUFFS);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.castShadow = false;
    this.smokeMesh.receiveShadow = false;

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
      this.smokeMesh.setColorAt(i, RIVIERA_CREAM_CLOUD);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
    this.group.add(this.smokeMesh);

    // 2. Pooled Warm Charcoal-Espresso Tire Skid Marks (ring buffer, 1 draw call)
    this.skidGeo = new THREE.PlaneGeometry(1, 1);
    this.skidGeo.rotateX(-Math.PI / 2);
    this.skidMat = new THREE.MeshBasicMaterial({
      color: 0x3b322b,
      transparent: true,
      opacity: 0.44,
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
      this.sparkMesh.setColorAt(i, WARM_IVORY_CLOUD);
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

  /**
   * Scales smoke self-illumination cleanly with time-of-day darkness (0=day .. 1=night)
   * so Inferno, Cyber, Sakura, Iridescent, Golden & Riviera Cream clouds glow vividly at Night!
   */
  public setNightMode(darkness: number): void {
    const d = Math.max(0, Math.min(1, Number.isFinite(darkness) ? darkness : 0));
    this.smokeSelfLitUniform.value = 0.48 + d * 0.34;
  }

  public reset(): void {
    this.hasPrevSkid = false;
    this.smokeAccumulator = 0;
    this.nitroSparkAccumulator = 0;
    this.zoneSparkAccumulator = 0;

    for (let i = 0; i < MAX_PUFFS; i++) {
      this.puffs[i].active = false;
      this.smokeMesh.setMatrixAt(i, _zeroMat);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;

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
   * Directional fiery spark spray for wall/traffic/cop collisions.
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
      const g = t < 0.35 ? 0.96 : t < 0.75 ? 0.74 : 0.44;
      const b = t < 0.35 ? 0.78 : 0.16;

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

    // 1. Emit lush warm billowing tire smoke & espresso skid marks ONLY when grounded!
    const grounded = !state.isAirborne && state.y < 0.28;
    const slidingHard =
      grounded && (state.isDrifting || (state.speed > 7.5 && state.driftAngleDeg >= 10.5));

    if (slidingHard) {
      const intensity = Math.min(
        1.45,
        0.45 + (state.driftAngleDeg / 44) * 0.65 + (state.speed / 45) * 0.35
      );
      const puffsPerSec = 34 + intensity * 30;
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

      // Warm gold & terracotta coral drift-zone sparks off rear tires
      if (state.inDriftZone) {
        this.zoneSparkAccumulator += (16 + state.driftMultiplier * 5) * dt;
        while (this.zoneSparkAccumulator >= 1) {
          this.zoneSparkAccumulator -= 1;
          const useLeft = Math.random() > 0.5;
          const sx = useLeft ? leftWheelX : rightWheelX;
          const sz = useLeft ? leftWheelZ : rightWheelZ;
          const isCoral = Math.random() > 0.45;
          this.allocSpark(
            sx + (Math.random() - 0.5) * 0.4,
            0.22,
            sz + (Math.random() - 0.5) * 0.4,
            -state.vx * 0.18 + (Math.random() - 0.5) * 5.2,
            2.2 + Math.random() * 4.4,
            -state.vz * 0.18 + (Math.random() - 0.5) * 5.2,
            0.24 + Math.random() * 0.2,
            0.55 + Math.random() * 0.5,
            isCoral ? 0.92 : 0.98,
            isCoral ? 0.39 : 0.78,
            isCoral ? 0.29 : 0.28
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
        const isGold = smokeStyle === 'golden' || smokeStyle === 'classic';
        const isInferno = smokeStyle === 'inferno';
        const isSakura = smokeStyle === 'sakura';
        const isCyan = smokeStyle === 'cyber' || (!isGold && !isInferno && !isSakura && Math.random() > 0.45);

        let r = 1.0;
        let g = 0.72;
        let b = 0.26;
        if (isGold) {
          r = 0.98;
          g = 0.78;
          b = 0.28;
        } else if (isInferno) {
          r = 0.96;
          g = 0.38;
          b = 0.18;
        } else if (isSakura) {
          r = 0.98;
          g = 0.48;
          b = 0.72;
        } else if (isCyan) {
          r = 0.22;
          g = 0.88;
          b = 0.96;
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

    p.vx = state.vx * 0.14 + (Math.random() - 0.5) * 2.5;
    p.vy = 1.1 + Math.random() * 1.25 + intensity * 0.42;
    p.vz = state.vz * 0.14 + (Math.random() - 0.5) * 2.5;

    p.rotX = Math.random() * Math.PI * 2;
    p.rotY = Math.random() * Math.PI * 2;
    p.rotZ = Math.random() * Math.PI * 2;
    p.rotSpeedX = (Math.random() - 0.5) * 1.3;
    p.rotSpeedY = (Math.random() - 0.5) * 1.5;

    p.age = 0;
    p.maxAge = 1.12 + Math.random() * 0.54;
    p.startScale = 0.38 + Math.random() * 0.24;
    p.peakScale = (1.2 + Math.random() * 0.78) * (0.85 + intensity * 0.32);

    // Smooth, vibrant, outline-free smoke palettes matching Solar Riviera!
    let birthColor: THREE.Color;
    let endColor = RIVIERA_CREAM_CLOUD;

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
      endColor = WARM_IVORY_CLOUD;
      if (state.driftMultiplier >= 3) {
        const palIdx =
          Math.floor(this.colorPhase + Math.random() * 1.6) % GOLDEN_HIGH_COLORS.length;
        birthColor = GOLDEN_HIGH_COLORS[palIdx];
      } else {
        const palIdx = Math.floor(Math.random() * GOLDEN_LOW_COLORS.length);
        birthColor = GOLDEN_LOW_COLORS[palIdx];
      }
    } else if (smokeStyle === 'iridescent' && state.driftMultiplier >= 3) {
      endColor = WARM_IVORY_CLOUD;
      const palIdx =
        Math.floor(this.colorPhase + Math.random() * 1.8) % IRIDESCENT_COLORS.length;
      const rawPastel = IRIDESCENT_COLORS[palIdx];
      const satMix = state.driftMultiplier >= 4 ? 0.96 : 0.74;
      _color.copy(WARM_IVORY_CLOUD).lerp(rawPastel, satMix);
      birthColor = _color;
    } else {
      // Classic default (and 1x-2x iridescent): lush warm golden-cream & sunlit ivory plumes!
      endColor = RIVIERA_CREAM_CLOUD;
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
    }

    if (anyChanged) {
      this.smokeMesh.instanceMatrix.needsUpdate = true;
      if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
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
    this.skidGeo.dispose();
    this.skidMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
  }
}
