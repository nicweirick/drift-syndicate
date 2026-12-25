import * as THREE from 'three';
import {
  BoxCollider,
  CarCustomization,
  CarSpec,
  RivalHudMarker,
  TrafficObstacle,
  VehicleState,
  WORLD_HALF_SIZE,
} from '../types';
import { CARS, getCarById } from '../data/cars';
import {
  MissionPoint,
  RivalProfile,
  ensureClearPosition,
  isPointBlocked,
} from './MissionDefinitions';
import {
  createMissionToonMaterial,
  disposeSubtree,
  wrapAngle,
} from './toonHelper';

export type { RivalProfile };

/**
 * Matches `@vehicles`'s `PlayerCarHandle` directly while also supporting
 * a raw `THREE.Group` fallback.
 */
export interface RivalMeshHandle {
  group: THREE.Group;
  updateVisuals?: (state: VehicleState, dt: number) => void;
  setColor?: (hex: string) => void;
  setNightMode?: (darkness: number) => void;
  dispose?: () => void;
}

export type RivalMeshFactory = (
  spec: CarSpec,
  colorOverride?: string,
  custom?: CarCustomization
) => THREE.Group | RivalMeshHandle;

export interface RivalPlayerProgress {
  x: number;
  z: number;
  vx: number;
  vz: number;
  checkpointIndex: number;
  finished: boolean;
  finishOrder: number;
}

export interface RivalUpdateResult {
  playerPosition: number;
  totalRacers: number;
  finishedRivalsCount: number;
  minimapRivals: RivalHudMarker[];
  obstacles: TrafficObstacle[];
}

interface ActiveRival {
  profile: RivalProfile;
  spec: CarSpec;
  handle: RivalMeshHandle;
  markerMesh: THREE.Mesh;
  active: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  speed: number;
  steerAngle: number;
  wheelSpin: number;
  checkpointIndex: number;
  finished: boolean;
  finishOrder: number;
  stuckTimer: number;
  reverseTimer: number;
  reverseTurnDir: number;
  /** Reused VehicleState passed to PlayerCarHandle.updateVisuals (zero per-frame allocs). */
  vState: VehicleState;
}

const RIVAL_RADIUS = 1.95;
const SPEED_TO_KMH = 2.15;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function createEmptyVehicleState(): VehicleState {
  return {
    x: 0,
    z: 0,
    y: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    heading: 0,
    angularVel: 0,
    speed: 0,
    speedKmh: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    steerAngle: 0,
    driftAngleDeg: 0,
    isDrifting: false,
    driftDuration: 0,
    driftCash: 0,
    driftMultiplier: 1,
    driftRingProgress: 0,
    driftComboTimer: 0,
    inDriftZone: false,
    isAirborne: false,
    airTime: 0,
    airPitch: 0,
    nitro: 100,
    maxNitro: 100,
    isBoosting: false,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
  };
}

/**
 * Fallback sunlit satin-painted racer mesh if no external `buildPlayerCar` factory is provided.
 */
function buildFallbackRivalMesh(_spec: CarSpec, colorOverride?: string): RivalMeshHandle {
  const group = new THREE.Group();
  const bodyMat = createMissionToonMaterial(colorOverride ?? '#c84b31', {
    roughness: 0.28,
    metalness: 0.22,
  });
  const glassMat = createMissionToonMaterial('#2a3648', {
    roughness: 0.2,
    metalness: 0.35,
  });
  const wingMat = createMissionToonMaterial('#4a3525', {
    roughness: 0.45,
    metalness: 0.15,
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.72, 4.75), bodyMat);
  chassis.position.y = 0.62;
  chassis.castShadow = true;
  group.add(chassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.58, 2.05), glassMat);
  cabin.position.set(0, 1.2, -0.2);
  cabin.castShadow = true;
  group.add(cabin);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.14, 0.45), wingMat);
  wing.position.set(0, 1.38, -2.05);
  group.add(wing);

  return {
    group,
    setColor: (hex: string) => bodyMat.color.set(hex),
    dispose: () => disposeSubtree(group),
  };
}

export class RivalManager {
  private readonly scene: THREE.Scene;
  private readonly rootGroup = new THREE.Group();
  private meshFactory: RivalMeshFactory;

  // Pool keyed by `${carId}:${color}` so meshes are reused across retries with zero leaks
  private readonly meshPool = new Map<string, { handle: RivalMeshHandle; markerMesh: THREE.Mesh }>();
  private readonly activeRivals: ActiveRival[] = [];
  private checkpoints: MissionPoint[] = [];
  private nextFinishOrder = 1;
  private raceActive = false;
  private launchHoldTimer = 0;
  private darkness = 0;
  private elapsed = 0;

  // Reusable output arrays to minimize GC churn
  private readonly minimapBuffer: RivalHudMarker[] = [];
  private readonly obstacleBuffer: TrafficObstacle[] = [];

  constructor(scene: THREE.Scene, buildRivalMesh?: RivalMeshFactory) {
    this.scene = scene;
    this.meshFactory = buildRivalMesh ?? buildFallbackRivalMesh;
    this.rootGroup.name = 'RivalManagerRoot';
    this.scene.add(this.rootGroup);
  }

  public setMeshFactory(factory: RivalMeshFactory): void {
    this.meshFactory = factory;
  }

  public setNightMode(darkness: number): void {
    this.darkness = clamp(darkness, 0, 1);
    for (const entry of this.meshPool.values()) {
      entry.handle.setNightMode?.(this.darkness);
    }
  }

  public isRaceActive(): boolean {
    return this.raceActive;
  }

  private acquireMesh(profile: RivalProfile, spec: CarSpec): {
    handle: RivalMeshHandle;
    markerMesh: THREE.Mesh;
  } {
    const key = `${spec.id}:${profile.color}`;
    const existing = this.meshPool.get(key);
    if (existing) {
      return existing;
    }

    const colLower = profile.color.toLowerCase();
    const custom: CarCustomization = {
      spoiler: spec.bodyStyle === 'boss' || spec.bodyStyle === 'hyper' ? 'twin' : 'gt',
      underglow:
        colLower === '#c94c7c' || colLower === '#ff4da6'
          ? 'pink'
          : colLower === '#2ea3b2' || colLower === '#2dd4bf'
          ? 'cyan'
          : colLower === '#c84b31' || colLower === '#d4533b'
          ? 'crimson'
          : 'gold',
      smokeStyle: spec.tuning.smokeStyle,
    };

    const built = this.meshFactory(spec, profile.color, custom);
    const handle: RivalMeshHandle =
      built instanceof THREE.Group ? { group: built } : built;

    // Floating sunlit inverted pyramid rival marker above roof (no black comic outlines)
    const coneGeo = new THREE.ConeGeometry(0.75, 1.35, 4);
    coneGeo.rotateX(Math.PI);
    const markerMat = createMissionToonMaterial(profile.color, {
      emissive: profile.color,
      emissiveIntensity: 0.48,
      roughness: 0.35,
    });
    const markerMesh = new THREE.Mesh(coneGeo, markerMat);
    markerMesh.position.set(0, 3.6, 0);
    handle.group.add(markerMesh);

    handle.setNightMode?.(this.darkness);
    handle.group.visible = false;
    this.rootGroup.add(handle.group);

    const record = { handle, markerMesh };
    this.meshPool.set(key, record);
    return record;
  }

  /**
   * Starts a street race, placing 1-3 AI rivals on a clean staggered grid beside the start point.
   */
  public startRace(
    profiles: RivalProfile[],
    checkpoints: MissionPoint[],
    startPoint: { x: number; z: number },
    colliders: BoxCollider[] = [],
    launchHoldSec = 0.9
  ): void {
    this.stopRace();

    if (profiles.length === 0 || checkpoints.length === 0) return;

    this.checkpoints = checkpoints;
    this.nextFinishOrder = 1;
    this.raceActive = true;
    this.launchHoldTimer = Math.max(0, launchHoldSec);

    const firstCp = checkpoints[0];
    const startHeading = Math.atan2(
      firstCp.x - startPoint.x,
      firstCp.z - startPoint.z
    );
    const fwdX = Math.sin(startHeading);
    const fwdZ = Math.cos(startHeading);
    // Perpendicular right vector
    const rightX = Math.cos(startHeading);
    const rightZ = -Math.sin(startHeading);

    for (let i = 0; i < profiles.length; i++) {
      const profile = profiles[i];
      const spec = getCarById(profile.carId) ?? CARS[0];
      const { handle, markerMesh } = this.acquireMesh(profile, spec);

      // Clean 2x2 staggered lateral grid (±4.6u — NEVER lat=0 dead-ahead of the player!)
      const lateralSlots = profiles.length === 1 ? [4.6] : [-4.6, 4.6, 4.6];
      const forwardSlots = profiles.length === 1 ? [1.5] : [3.2, 3.2, -4.5];
      const lat = lateralSlots[i % lateralSlots.length];
      const fwd = forwardSlots[i % forwardSlots.length];

      const rawX = startPoint.x + rightX * lat + fwdX * fwd;
      const rawZ = startPoint.z + rightZ * lat + fwdZ * fwd;
      const clear =
        colliders.length > 0
          ? ensureClearPosition(rawX, rawZ, colliders, 2.8)
          : { x: rawX, z: rawZ };

      const vState = createEmptyVehicleState();
      vState.x = clear.x;
      vState.z = clear.z;
      vState.heading = startHeading;

      handle.group.position.set(clear.x, 0, clear.z);
      handle.group.rotation.y = startHeading;
      handle.group.visible = true;

      this.activeRivals.push({
        profile,
        spec,
        handle,
        markerMesh,
        active: true,
        x: clear.x,
        z: clear.z,
        vx: 0,
        vz: 0,
        heading: startHeading,
        speed: 0,
        steerAngle: 0,
        wheelSpin: 0,
        checkpointIndex: 0,
        finished: false,
        finishOrder: 0,
        stuckTimer: 0,
        reverseTimer: 0,
        reverseTurnDir: 1,
        vState,
      });
    }
  }

  public stopRace(): void {
    this.raceActive = false;
    this.launchHoldTimer = 0;
    this.checkpoints = [];
    this.nextFinishOrder = 1;
    for (const r of this.activeRivals) {
      r.active = false;
      r.handle.group.visible = false;
    }
    this.activeRivals.length = 0;
    this.minimapBuffer.length = 0;
    this.obstacleBuffer.length = 0;
  }

  /**
   * Reserves the next finish position (1, 2, 3...) when the player crosses the final gate.
   */
  public claimPlayerFinishOrder(): number {
    return this.nextFinishOrder++;
  }

  /**
   * Applies knockback when the player trades paint with an AI rival racer.
   */
  public notifyRivalHit(id: string, pushX: number, pushZ: number): void {
    const cleanId = id.startsWith('rival:') ? id.slice(6) : id;
    for (const r of this.activeRivals) {
      if (!r.active || r.profile.id !== cleanId) continue;
      r.vx += pushX * 0.65;
      r.vz += pushZ * 0.65;
      r.x += pushX * 0.08;
      r.z += pushZ * 0.08;
      break;
    }
  }

  public getMinimapRivals(): RivalHudMarker[] {
    return this.minimapBuffer;
  }

  public getRivalObstacles(): TrafficObstacle[] {
    return this.obstacleBuffer;
  }

  private computeProgressMetric(
    x: number,
    z: number,
    cpIndex: number,
    finished: boolean,
    finishOrder: number
  ): number {
    if (finished) {
      return 1_000_000 - finishOrder * 1000;
    }
    const clampedIdx = Math.min(cpIndex, Math.max(0, this.checkpoints.length - 1));
    const cp = this.checkpoints[clampedIdx];
    const dist = cp ? Math.hypot(cp.x - x, cp.z - z) : 0;
    return cpIndex * 10_000 - dist;
  }

  private computeWhiskerAvoidance(
    r: ActiveRival,
    colliders: BoxCollider[]
  ): { steerBias: number; forwardBlocked: boolean } {
    const rays: Array<{ angleOffset: number; len: number; weight: number }> = [
      { angleOffset: 0, len: 14, weight: 1.45 },
      { angleOffset: -0.38, len: 11.5, weight: 1.1 },
      { angleOffset: 0.38, len: 11.5, weight: 1.1 },
      { angleOffset: -0.8, len: 8.5, weight: 0.8 },
      { angleOffset: 0.8, len: 8.5, weight: 0.8 },
    ];

    let steerBias = 0;
    let forwardBlocked = false;
    let leftHits = 0;
    let rightHits = 0;

    for (let i = 0; i < rays.length; i++) {
      const ray = rays[i];
      const a = r.heading + ray.angleOffset;
      const dx = Math.sin(a);
      const dz = Math.cos(a);

      let hit = false;
      for (const frac of [0.55, 1.0]) {
        const px = r.x + dx * ray.len * frac;
        const pz = r.z + dz * ray.len * frac;
        if (isPointBlocked(px, pz, colliders, 2.0)) {
          hit = true;
          break;
        }
      }
      if (!hit) continue;

      if (ray.angleOffset === 0) {
        forwardBlocked = true;
      } else if (ray.angleOffset < 0) {
        steerBias += ray.weight;
        rightHits++;
      } else {
        steerBias -= ray.weight;
        leftHits++;
      }
    }

    if (forwardBlocked && Math.abs(steerBias) < 0.25) {
      steerBias += leftHits <= rightHits ? 1.3 : -1.3;
    }

    return { steerBias, forwardBlocked };
  }

  private resolveWallCollisions(r: ActiveRival, colliders: BoxCollider[]): void {
    const limit = WORLD_HALF_SIZE - 10;
    r.x = clamp(r.x, -limit, limit);
    r.z = clamp(r.z, -limit, limit);

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const closestX = clamp(r.x, c.minX, c.maxX);
      const closestZ = clamp(r.z, c.minZ, c.maxZ);
      const dx = r.x - closestX;
      const dz = r.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq >= RIVAL_RADIUS * RIVAL_RADIUS) continue;

      let nx = 0;
      let nz = 0;
      let pen = 0;

      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        nx = dx / dist;
        nz = dz / dist;
        pen = RIVAL_RADIUS - dist;
      } else {
        const toLeft = Math.abs(r.x - c.minX);
        const toRight = Math.abs(c.maxX - r.x);
        const toTop = Math.abs(r.z - c.minZ);
        const toBottom = Math.abs(c.maxZ - r.z);
        const minEdge = Math.min(toLeft, toRight, toTop, toBottom);
        if (minEdge === toLeft) {
          nx = -1;
          pen = toLeft + RIVAL_RADIUS;
        } else if (minEdge === toRight) {
          nx = 1;
          pen = toRight + RIVAL_RADIUS;
        } else if (minEdge === toTop) {
          nz = -1;
          pen = toTop + RIVAL_RADIUS;
        } else {
          nz = 1;
          pen = toBottom + RIVAL_RADIUS;
        }
      }

      r.x += nx * pen;
      r.z += nz * pen;

      const vn = r.vx * nx + r.vz * nz;
      if (vn < 0) {
        r.vx -= 1.3 * vn * nx;
        r.vz -= 1.3 * vn * nz;
        r.vx *= 0.85;
        r.vz *= 0.85;
      }
    }
  }

  public update(
    dt: number,
    player: RivalPlayerProgress,
    colliders: BoxCollider[]
  ): RivalUpdateResult {
    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    this.elapsed += clampedDt;

    this.minimapBuffer.length = 0;
    this.obstacleBuffer.length = 0;

    if (!this.raceActive || this.activeRivals.length === 0) {
      return {
        playerPosition: 1,
        totalRacers: 1,
        finishedRivalsCount: 0,
        minimapRivals: this.minimapBuffer,
        obstacles: this.obstacleBuffer,
      };
    }

    if (this.launchHoldTimer > 0) {
      this.launchHoldTimer = Math.max(0, this.launchHoldTimer - clampedDt);
    }

    const playerMetric = this.computeProgressMetric(
      player.x,
      player.z,
      player.checkpointIndex,
      player.finished,
      player.finishOrder
    );

    let finishedRivalsCount = 0;
    let rivalsAhead = 0;

    for (let i = 0; i < this.activeRivals.length; i++) {
      const r = this.activeRivals[i];
      if (!r.active) continue;

      // Animate floating chevron marker above rival roof
      r.markerMesh.position.y = 3.6 + Math.sin(this.elapsed * 4.5 + i * 1.4) * 0.25;
      r.markerMesh.rotation.y += clampedDt * 2.2;

      if (this.launchHoldTimer <= 0) {
        this.stepRivalAI(r, i, clampedDt, player, playerMetric, colliders);
      } else {
        // Brief race-start revving on the grid
        r.vState.pitch = Math.sin(this.elapsed * 22 + i) * 0.015;
        r.handle.updateVisuals?.(r.vState, clampedDt);
      }

      if (r.finished) {
        finishedRivalsCount++;
      }

      const rivalMetric = this.computeProgressMetric(
        r.x,
        r.z,
        r.checkpointIndex,
        r.finished,
        r.finishOrder
      );
      if (rivalMetric > playerMetric) {
        rivalsAhead++;
      }

      this.minimapBuffer.push({
        id: r.profile.id,
        name: r.profile.name,
        color: r.profile.color,
        x: r.x,
        z: r.z,
        heading: r.heading,
      });

      this.obstacleBuffer.push({
        id: `rival:${r.profile.id}`,
        x: r.x,
        z: r.z,
        vx: r.vx,
        vz: r.vz,
        heading: r.heading,
        radius: RIVAL_RADIUS,
      });
    }

    return {
      playerPosition: 1 + rivalsAhead,
      totalRacers: 1 + this.activeRivals.length,
      finishedRivalsCount,
      minimapRivals: this.minimapBuffer,
      obstacles: this.obstacleBuffer,
    };
  }

  private stepRivalAI(
    r: ActiveRival,
    index: number,
    dt: number,
    player: RivalPlayerProgress,
    playerMetric: number,
    colliders: BoxCollider[]
  ): void {
    const cps = this.checkpoints;
    if (cps.length === 0) return;

    // After crossing finish line, cruise gently forward & decelerate
    if (r.finished) {
      const decel = Math.exp(-2.2 * dt);
      r.vx *= decel;
      r.vz *= decel;
      r.x += r.vx * dt;
      r.z += r.vz * dt;
      r.speed = Math.hypot(r.vx, r.vz);
      this.resolveWallCollisions(r, colliders);
      this.syncRivalVisuals(r, dt, 0);
      return;
    }

    const cp = cps[r.checkpointIndex];
    const distToCp = Math.hypot(cp.x - r.x, cp.z - r.z);
    const gateRadius = (cp.radius ?? 15) + 2.5;

    if (distToCp <= gateRadius) {
      r.checkpointIndex++;
      if (r.checkpointIndex >= cps.length) {
        r.finished = true;
        r.finishOrder = this.nextFinishOrder++;
        this.syncRivalVisuals(r, dt, 0);
        return;
      }
    }

    const curCp = cps[r.checkpointIndex];
    const nextCp =
      r.checkpointIndex + 1 < cps.length ? cps[r.checkpointIndex + 1] : null;
    const distCur = Math.hypot(curCp.x - r.x, curCp.z - r.z);

    // Smooth look-ahead corner blending when approaching a gate
    let targetX = curCp.x;
    let targetZ = curCp.z;
    if (nextCp && distCur < 26) {
      const blend = clamp((26 - distCur) / 26, 0, 0.42);
      targetX = curCp.x + (nextCp.x - curCp.x) * blend;
      targetZ = curCp.z + (nextCp.z - curCp.z) * blend;
    }

    // Apply per-rival lane offset perpendicular to path (shrinks near gate center)
    const laneScale = clamp((distCur - 16) / 30, 0, 1);
    if (laneScale > 0.05 && Math.abs(r.profile.laneOffset) > 0.1) {
      const toX = targetX - r.x;
      const toZ = targetZ - r.z;
      const toLen = Math.hypot(toX, toZ);
      if (toLen > 1) {
        const perpX = toZ / toLen;
        const perpZ = -toX / toLen;
        targetX += perpX * r.profile.laneOffset * laneScale;
        targetZ += perpZ * r.profile.laneOffset * laneScale;
      }
    }

    const desiredHeading = Math.atan2(targetX - r.x, targetZ - r.z);
    let headingErr = wrapAngle(desiredHeading - r.heading);

    // Obstacle avoidance whiskers
    const { steerBias, forwardBlocked } = this.computeWhiskerAvoidance(r, colliders);

    // Soft separation from other active rivals
    let sepX = 0;
    let sepZ = 0;
    for (let j = 0; j < this.activeRivals.length; j++) {
      if (j === index) continue;
      const other = this.activeRivals[j];
      if (!other.active) continue;
      const sdx = r.x - other.x;
      const sdz = r.z - other.z;
      const sDist = Math.hypot(sdx, sdz);
      if (sDist > 0.01 && sDist < 6.4) {
        const strength = (6.4 - sDist) / 6.4;
        sepX += (sdx / sDist) * strength;
        sepZ += (sdz / sDist) * strength;
      }
    }
    if (sepX * sepX + sepZ * sepZ > 0.01) {
      const sepHeading = Math.atan2(sepX, sepZ);
      headingErr += wrapAngle(sepHeading - r.heading) * 0.4;
    }

    // Fair arcade rubber-banding so duels stay close, dramatic & winnable in starter cars
    const rivalMetric = this.computeProgressMetric(
      r.x,
      r.z,
      r.checkpointIndex,
      r.finished,
      r.finishOrder
    );
    const metricDiff = rivalMetric - playerMetric;
    let rubberMult = 1.0;
    if (metricDiff < -35) {
      // Rival behind -> mild smooth catch-up boost (up to 1.09x)
      const t = clamp((-35 - metricDiff) / 110, 0, 1);
      rubberMult = 1.0 + t * 0.09;
    } else if (metricDiff > 25) {
      // Rival ahead -> strong smooth ease-off (down to 0.68x) so they never park 50s ahead
      const t = clamp((metricDiff - 25) / 115, 0, 1);
      rubberMult = 1.0 - t * 0.32;
    }

    // Calibrated arcade cruise pace (~56-71 km/h before corners/rubber-banding),
    // targeting ~40-52s on neon-duel and ~60-74s on midnight-gp (aligned to Gold/Silver medals).
    const specPace = clamp(r.spec.tuning.maxSpeed * 0.56, 26, 33);
    const baseCruise = specPace * r.profile.skill * rubberMult;
    let lateralSlide = 0;

    if (r.reverseTimer > 0) {
      r.reverseTimer = Math.max(0, r.reverseTimer - dt);
      r.steerAngle = -r.reverseTurnDir * 0.52;
      r.heading = wrapAngle(r.heading + r.reverseTurnDir * 2.1 * dt);
      const revSpeed = -15;
      r.vx = Math.sin(r.heading) * revSpeed;
      r.vz = Math.cos(r.heading) * revSpeed;
      r.speed = Math.abs(revSpeed);
    } else {
      const combinedSteer = clamp(headingErr * 1.55 + steerBias * 0.85, -1, 1);
      r.heading = wrapAngle(r.heading + combinedSteer * 3.05 * dt);
      r.steerAngle = clamp(combinedSteer * 0.55, -0.55, 0.55);

      let desiredSpeed = baseCruise;
      if (forwardBlocked) {
        desiredSpeed *= 0.52;
      } else if (Math.abs(headingErr) > 0.9) {
        desiredSpeed *= 0.64;
      } else if (Math.abs(headingErr) > 0.48) {
        desiredSpeed *= 0.82;
      }

      const fwdX = Math.sin(r.heading);
      const fwdZ = Math.cos(r.heading);
      const targetVx = fwdX * desiredSpeed;
      const targetVz = fwdZ * desiredSpeed;

      // Slightly looser blend in corners so rivals visually drift around intersections!
      const gripBlend = Math.min(1, dt * (Math.abs(headingErr) > 0.45 ? 2.6 : 4.2));
      r.vx += (targetVx - r.vx) * gripBlend;
      r.vz += (targetVz - r.vz) * gripBlend;
      r.speed = Math.hypot(r.vx, r.vz);

      // Compute visual lateral velocity for body roll
      const rightX = Math.cos(r.heading);
      const rightZ = -Math.sin(r.heading);
      lateralSlide = r.vx * rightX + r.vz * rightZ;

      // Stuck recovery
      if (r.speed < 4.5 && distCur > 10) {
        r.stuckTimer += dt;
        if (r.stuckTimer > 1.0) {
          r.stuckTimer = 0;
          r.reverseTimer = 0.55;
          r.reverseTurnDir = steerBias >= 0 ? 1 : -1;
        }
      } else {
        r.stuckTimer = Math.max(0, r.stuckTimer - dt * 2);
      }
    }

    r.x += r.vx * dt;
    r.z += r.vz * dt;
    this.resolveWallCollisions(r, colliders);

    // Soft side-by-side separation from player so rival doesn't overlap player center
    const pdx = r.x - player.x;
    const pdz = r.z - player.z;
    const pDist = Math.hypot(pdx, pdz);
    const minPlayerSep = RIVAL_RADIUS * 1.92;
    if (pDist > 1e-4 && pDist < minPlayerSep) {
      const push = (minPlayerSep - pDist) * 0.5;
      r.x += (pdx / pDist) * push;
      r.z += (pdz / pDist) * push;
    }

    this.syncRivalVisuals(r, dt, lateralSlide);
  }

  private syncRivalVisuals(r: ActiveRival, dt: number, lateralSlide: number): void {
    r.wheelSpin += r.speed * dt * 1.8;
    const vs = r.vState;
    vs.x = r.x;
    vs.z = r.z;
    vs.vx = r.vx;
    vs.vz = r.vz;
    vs.heading = r.heading;
    vs.speed = r.speed;
    vs.speedKmh = r.speed * SPEED_TO_KMH;
    vs.forwardSpeed = r.speed;
    vs.lateralSpeed = lateralSlide;
    vs.steerAngle = r.steerAngle;
    vs.wheelSpin = r.wheelSpin;
    vs.roll = clamp(-lateralSlide * 0.008, -0.14, 0.14);
    vs.pitch = clamp((r.speed > 44 ? -0.025 : 0), -0.04, 0.04);
    vs.isBoosting = r.speed > 49;
    vs.isDrifting = Math.abs(lateralSlide) > 6.5 && r.speed > 18;

    r.handle.group.position.set(r.x, 0, r.z);
    r.handle.group.rotation.y = r.heading;
    r.handle.updateVisuals?.(vs, dt);
  }

  public dispose(): void {
    this.stopRace();
    for (const entry of this.meshPool.values()) {
      if (entry.handle.dispose) {
        entry.handle.dispose();
      } else {
        disposeSubtree(entry.handle.group);
      }
    }
    this.meshPool.clear();
    this.scene.remove(this.rootGroup);
  }
}
