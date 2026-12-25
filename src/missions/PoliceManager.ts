import * as THREE from 'three';
import {
  BoxCollider,
  PoliceHudState,
  ROUNDABOUT_CENTER,
  WORLD_HALF_SIZE,
} from '../types';
import type { StageId } from '../data/stages';
import {
  MAIN_ROAD_CORRIDORS,
  STAGE_1_PIAZZAS,
  isPointBlocked,
} from './MissionDefinitions';
import {
  createMissionToonMaterial,
  disposeSubtree,
  wrapAngle,
} from './toonHelper';

// Stage 2 (Dolomites & Venice) piazza rings matching Stage2WorldBuilder (#204)
const STAGE_2_SPAWN_PIAZZAS = [
  { x: 0, z: 0, drivableRadius: 40 },
  { x: -180, z: -180, drivableRadius: 33 },
  { x: 180, z: -180, drivableRadius: 33 },
  { x: -180, z: 180, drivableRadius: 32 },
  { x: 180, z: 180, drivableRadius: 32 },
] as const;

/**
 * Matches `@vehicles`'s `PoliceCarHandle` from `CarMeshBuilder.ts` directly,
 * while also accepting a raw `THREE.Group` if provided.
 */
export interface PoliceMeshHandle {
  group: THREE.Group;
  updateVisuals?: (
    dt: number,
    speed: number,
    steerAngle: number,
    sirenOn: boolean
  ) => void;
  dispose?: () => void;
}

export type PoliceMeshFactory = () => THREE.Group | PoliceMeshHandle;

export interface PolicePlayerSnapshot {
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  speed: number;
  speedKmh: number;
  isBoosting?: boolean;
  mass?: number;
}

export interface PoliceUpdateResult {
  hud: PoliceHudState;
  cops: Array<{ x: number; z: number; heading: number }>;
  closestCopDist: number;
  /** Normalized 0..1 intensity if a cruiser rammed/bumped the player this frame. */
  copBumpIntensity: number;
  /** Suggested impulse/separation delta in XZ to push player on ram. */
  playerPushX: number;
  playerPushZ: number;
  bumpPoint: { x: number; z: number } | null;
  /** World positions of any Polizia cruisers disabled via high-speed/Nitro/heavy-car Takedown this frame. */
  takedowns: Array<{ x: number; z: number }>;
  /** True on the frame the player finishes evading police for 6.5 continuous seconds. */
  escaped: boolean;
  escapedStars: number;
  escapeBonus: number;
  /** True on the frame a cop pins the player (<9u, <14 km/h) for 3.2s. */
  busted: boolean;
}

interface ActivePoliceUnit {
  slot: number;
  active: boolean;
  handle: PoliceMeshHandle;
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  speed: number;
  steerAngle: number;
  stuckTimer: number;
  reverseTimer: number;
  reverseTurnDir: number;
  bumpCooldown: number;
  disabledTimer: number;
  spinVel: number;
  wobblePhase: number;
}

const MAX_WANTED_STARS = 4;
const EVADE_SAFE_DISTANCE = 65;
const EVADE_REQUIRED_SEC = 6.5;
const BUST_PIN_DISTANCE = 9.0;
const BUST_MAX_SPEED_KMH = 14.0;
const BUST_REQUIRED_SEC = 3.2;
const CLEAN_GETAWAY_BONUS_PER_STAR = 250;
const TAKEDOWN_DISABLE_SEC = 3.8;

const COP_RADIUS = 1.95;
const PLAYER_RADIUS = 1.95;
const COMBINED_CAR_RADIUS = COP_RADIUS + PLAYER_RADIUS;

const FLANK_OFFSETS = [0, 6.0, -6.0, -2.8];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Fallback sunlit Mediterranean Polizia interceptor if no external factory is injected.
 */
function buildFallbackPoliceMesh(): PoliceMeshHandle {
  const group = new THREE.Group();

  const creamMat = createMissionToonMaterial('#f5ecd9', { roughness: 0.28, metalness: 0.2 });
  const navyMat = createMissionToonMaterial('#1d3557', { roughness: 0.28, metalness: 0.22 });
  const glassMat = createMissionToonMaterial('#2a3648', { roughness: 0.2, metalness: 0.35 });
  const blueMat = new THREE.MeshBasicMaterial({ color: 0x3b9eff });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xfff8e7 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.72, 4.7), navyMat);
  chassis.position.y = 0.65;
  chassis.castShadow = true;
  group.add(chassis);

  const doors = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.56, 2.0), creamMat);
  doors.position.set(0, 0.72, -0.1);
  group.add(doors);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.62, 2.15), glassMat);
  cabin.position.set(0, 1.25, -0.15);
  cabin.castShadow = true;
  group.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 1.8), creamMat);
  roof.position.set(0, 1.58, -0.15);
  group.add(roof);

  const leftLight = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.34), blueMat);
  leftLight.position.set(-0.36, 1.74, -0.1);
  group.add(leftLight);

  const rightLight = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.34), whiteMat);
  rightLight.position.set(0.36, 1.74, -0.1);
  group.add(rightLight);

  let flashClock = 0;
  return {
    group,
    updateVisuals: (dt: number, _speed: number, _steerAngle: number, sirenOn: boolean) => {
      if (!sirenOn) {
        blueMat.color.setHex(0x1a3a66);
        whiteMat.color.setHex(0x888172);
        return;
      }
      flashClock += dt;
      const phase = Math.floor(flashClock * 9) % 2 === 0;
      blueMat.color.setHex(phase ? 0x3b9eff : 0x183a6e);
      whiteMat.color.setHex(phase ? 0x777064 : 0xfff8e7);
    },
    dispose: () => {
      disposeSubtree(group);
    },
  };
}

export class PoliceManager {
  private readonly scene: THREE.Scene;
  private readonly rootGroup = new THREE.Group();
  private readonly meshFactory: PoliceMeshFactory;

  private readonly pool: ActivePoliceUnit[] = [];
  private stageId: StageId = 'stage-1';

  private heatLevel = 0; // Continuous 0..4 (floor = wantedStars)
  private calmTimer = 0;
  private evadeTimer = 0;
  private bustedTimer = 0;
  private spawnCooldown = 0;
  private heatGraceTimer = 0;
  private closestCopDist = 999;

  private lastHud: PoliceHudState = {
    wantedStars: 0,
    heatProgress: 0,
    evading: false,
    evadeProgress: 0,
    bustedProgress: 0,
    activeCops: 0,
    closestCopDist: 999,
  };

  constructor(scene: THREE.Scene, buildPoliceMesh?: PoliceMeshFactory) {
    this.scene = scene;
    this.meshFactory = buildPoliceMesh ?? buildFallbackPoliceMesh;
    this.rootGroup.name = 'PoliceManagerRoot';
    this.scene.add(this.rootGroup);
  }

  private ensureUnit(slot: number): ActivePoliceUnit {
    if (this.pool[slot]) {
      return this.pool[slot];
    }

    const built = this.meshFactory();
    const handle: PoliceMeshHandle =
      built instanceof THREE.Group ? { group: built } : built;

    handle.group.visible = false;
    this.rootGroup.add(handle.group);

    const unit: ActivePoliceUnit = {
      slot,
      active: false,
      handle,
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      heading: 0,
      speed: 0,
      steerAngle: 0,
      stuckTimer: 0,
      reverseTimer: 0,
      reverseTurnDir: 1,
      bumpCooldown: 0,
      disabledTimer: 0,
      spinVel: 0,
      wobblePhase: 0,
    };
    this.pool[slot] = unit;
    return unit;
  }

  public getWantedStars(): number {
    return Math.min(MAX_WANTED_STARS, Math.floor(this.heatLevel));
  }

  public getClosestCopDist(): number {
    return this.closestCopDist;
  }

  public getHudState(): PoliceHudState {
    return this.lastHud;
  }

  public getMinimapCops(): Array<{ x: number; z: number; heading: number }> {
    const out: Array<{ x: number; z: number; heading: number }> = [];
    for (const u of this.pool) {
      if (u && u.active) {
        out.push({ x: u.x, z: u.z, heading: u.heading });
      }
    }
    return out;
  }

  private syncHudSnapshot(): void {
    const currentStars = this.getWantedStars();
    let activeCops = 0;
    for (const u of this.pool) {
      if (u && u.active) activeCops++;
    }
    this.lastHud = {
      wantedStars: currentStars,
      heatProgress:
        currentStars >= MAX_WANTED_STARS ? 1 : this.heatLevel - currentStars,
      evading:
        currentStars > 0 &&
        this.heatGraceTimer <= 0 &&
        this.closestCopDist > EVADE_SAFE_DISTANCE,
      evadeProgress:
        currentStars > 0 ? clamp(this.evadeTimer / EVADE_REQUIRED_SEC, 0, 1) : 0,
      bustedProgress:
        currentStars > 0 ? clamp(this.bustedTimer / BUST_REQUIRED_SEC, 0, 1) : 0,
      activeCops,
      closestCopDist: activeCops > 0 ? this.closestCopDist : 999,
    };
  }

  /**
   * Adds wanted stars and/or fractional heat progress (0..1 per star).
   * Example: `addHeat(0, 0.22)` on prop smash, or `addHeat(3, 0)` on heist alarm.
   */
  public addHeat(stars: number, amount = 0): void {
    const prevStars = this.getWantedStars();
    const delta = Math.max(0, stars) + Math.max(0, amount);
    if (delta <= 0) return;

    this.heatLevel = clamp(this.heatLevel + delta, 0, MAX_WANTED_STARS);
    this.calmTimer = 0;

    const nextStars = this.getWantedStars();
    if (nextStars > prevStars || stars > 0) {
      this.evadeTimer = 0;
      this.spawnCooldown = 0;
      this.heatGraceTimer = 2.0;
    }
    this.syncHudSnapshot();
  }

  /**
   * Guarantees wanted level is at least `minStars` (ideal for mission heat triggers).
   */
  public setMinStars(minStars: number): void {
    const target = clamp(Math.floor(minStars), 0, MAX_WANTED_STARS);
    if (this.heatLevel < target) {
      this.heatLevel = target;
      this.calmTimer = 0;
      this.evadeTimer = 0;
      this.spawnCooldown = 0;
      this.heatGraceTimer = 2.0;
    }
    this.syncHudSnapshot();
  }

  /**
   * Drops wanted stars (e.g. Heat Clear power-up drops 2 stars).
   */
  public reduceHeat(starsToDrop: number): void {
    if (starsToDrop <= 0) return;
    const prevStars = this.getWantedStars();
    this.heatLevel = Math.max(0, this.heatLevel - starsToDrop);
    if (this.getWantedStars() === 0) {
      this.clearHeat();
    } else {
      if (this.getWantedStars() < prevStars) {
        this.bustedTimer = 0;
        this.trimExcessCops(this.getWantedStars());
      }
      this.syncHudSnapshot();
    }
  }

  /**
   * Completely clears wanted level and despawns all active cruisers.
   */
  public clearHeat(): void {
    this.heatLevel = 0;
    this.calmTimer = 0;
    this.evadeTimer = 0;
    this.bustedTimer = 0;
    this.heatGraceTimer = 0;
    this.closestCopDist = 999;
    this.trimExcessCops(0);
    this.lastHud = {
      wantedStars: 0,
      heatProgress: 0,
      evading: false,
      evadeProgress: 0,
      bustedProgress: 0,
      activeCops: 0,
      closestCopDist: 999,
    };
  }

  public getStageId(): StageId {
    return this.stageId;
  }

  public setStage(stageId: StageId): void {
    this.stageId = stageId;
    this.clearHeat();
  }

  private trimExcessCops(maxActive: number): void {
    let kept = 0;
    for (const u of this.pool) {
      if (!u || !u.active) continue;
      if (kept < maxActive) {
        kept++;
      } else {
        u.active = false;
        u.handle.group.visible = false;
        u.handle.group.rotation.z = 0;
        u.vx = 0;
        u.vz = 0;
        u.speed = 0;
        u.disabledTimer = 0;
        u.spinVel = 0;
      }
    }
  }

  private pickRoadSpawnPoint(
    player: PolicePlayerSnapshot,
    colliders: BoxCollider[],
    slot: number
  ): { x: number; z: number; heading: number } | null {
    const fwdX = Math.sin(player.heading);
    const fwdZ = Math.cos(player.heading);

    let bestScore = -Infinity;
    let bestPt: { x: number; z: number; heading: number } | null = null;

    const evaluateCandidate = (cx: number, cz: number): void => {
      const dx = cx - player.x;
      const dz = cz - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 48 || dist > 108) return;
      if (isPointBlocked(cx, cz, colliders, 3.2)) return;

      // Avoid stacking onto other active cruisers
      for (const other of this.pool) {
        if (!other || !other.active || other.slot === slot) continue;
        if (Math.hypot(cx - other.x, cz - other.z) < 16) return;
      }

      // Prefer ~56..72u away (edge of isometric view) slightly ahead/flanking the player
      const distPenalty = Math.abs(dist - 62) * 0.75;
      const aheadDot = (dx * fwdX + dz * fwdZ) / Math.max(1, dist);
      const jitter = Math.sin(cx * 0.13 + cz * 0.17 + slot * 2.1) * 4;
      const score = aheadDot * 18 - distPenalty + jitter;

      if (score > bestScore) {
        bestScore = score;
        bestPt = {
          x: cx,
          z: cz,
          heading: Math.atan2(player.x - cx, player.z - cz),
        };
      }
    };

    // Sample all main road corridors
    for (let i = 0; i < MAIN_ROAD_CORRIDORS.length; i++) {
      const seg = MAIN_ROAD_CORRIDORS[i];
      const segLen = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1);
      const steps = Math.max(2, Math.floor(segLen / 28));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        evaluateCandidate(
          seg.x1 + (seg.x2 - seg.x1) * t,
          seg.z1 + (seg.z2 - seg.z1) * t
        );
      }
    }

    // Sample all 5 grand piazza drivable rings for the active stage
    const activePiazzas =
      this.stageId === 'stage-2' ? STAGE_2_SPAWN_PIAZZAS : STAGE_1_PIAZZAS;
    for (let p = 0; p < activePiazzas.length; p++) {
      const pz = activePiazzas[p];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        evaluateCandidate(
          pz.x + Math.cos(a) * pz.drivableRadius,
          pz.z + Math.sin(a) * pz.drivableRadius
        );
      }
    }

    return bestPt;
  }

  private spawnUnit(
    slot: number,
    player: PolicePlayerSnapshot,
    colliders: BoxCollider[]
  ): boolean {
    const pt = this.pickRoadSpawnPoint(player, colliders, slot);
    if (!pt) return false;

    const unit = this.ensureUnit(slot);
    unit.active = true;
    unit.x = pt.x;
    unit.z = pt.z;
    unit.heading = pt.heading;
    unit.speed = 24;
    unit.vx = Math.sin(pt.heading) * unit.speed;
    unit.vz = Math.cos(pt.heading) * unit.speed;
    unit.steerAngle = 0;
    unit.stuckTimer = 0;
    unit.reverseTimer = 0;
    unit.bumpCooldown = 0;
    unit.disabledTimer = 0;
    unit.spinVel = 0;
    unit.wobblePhase = 0;
    unit.handle.group.position.set(unit.x, 0, unit.z);
    unit.handle.group.rotation.set(0, unit.heading, 0);
    unit.handle.group.visible = true;
    return true;
  }

  /**
   * 5-whisker obstacle feeler steering bias against static BoxColliders,
   * roundabout islands, and map/water boundaries.
   */
  private computeWhiskerAvoidance(
    unit: ActivePoliceUnit,
    colliders: BoxCollider[]
  ): { steerBias: number; forwardBlocked: boolean } {
    const rays: Array<{ angleOffset: number; len: number; weight: number }> = [
      { angleOffset: 0, len: 14.5, weight: 1.5 },
      { angleOffset: -0.38, len: 12.0, weight: 1.15 },
      { angleOffset: 0.38, len: 12.0, weight: 1.15 },
      { angleOffset: -0.82, len: 9.0, weight: 0.85 },
      { angleOffset: 0.82, len: 9.0, weight: 0.85 },
    ];

    let steerBias = 0;
    let forwardBlocked = false;
    let leftHits = 0;
    let rightHits = 0;

    for (let i = 0; i < rays.length; i++) {
      const r = rays[i];
      const a = unit.heading + r.angleOffset;
      const dx = Math.sin(a);
      const dz = Math.cos(a);

      let hit = false;
      for (const frac of [0.55, 1.0]) {
        const px = unit.x + dx * r.len * frac;
        const pz = unit.z + dz * r.len * frac;
        if (isPointBlocked(px, pz, colliders, 2.0)) {
          hit = true;
          break;
        }
      }

      if (!hit) continue;

      if (r.angleOffset === 0) {
        forwardBlocked = true;
      } else if (r.angleOffset < 0) {
        // Obstacle on right/clockwise side -> steer left (+angle)
        steerBias += r.weight;
        rightHits++;
      } else {
        // Obstacle on left/counter-clockwise side -> steer right (-angle)
        steerBias -= r.weight;
        leftHits++;
      }
    }

    if (forwardBlocked && Math.abs(steerBias) < 0.25) {
      // Pick clearer side when blocked straight ahead
      steerBias += leftHits <= rightHits ? 1.35 : -1.35;
    }

    return { steerBias, forwardBlocked };
  }

  /**
   * Resolves circle vs AABB collisions so police cruisers slide smoothly along walls.
   */
  private resolveWallCollisions(
    unit: ActivePoliceUnit,
    colliders: BoxCollider[]
  ): void {
    const limit = WORLD_HALF_SIZE - 10;
    unit.x = clamp(unit.x, -limit, limit);
    unit.z = clamp(unit.z, -limit, limit);

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const closestX = clamp(unit.x, c.minX, c.maxX);
      const closestZ = clamp(unit.z, c.minZ, c.maxZ);
      const dx = unit.x - closestX;
      const dz = unit.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq >= COP_RADIUS * COP_RADIUS) continue;

      let nx = 0;
      let nz = 0;
      let pen = 0;

      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        nx = dx / dist;
        nz = dz / dist;
        pen = COP_RADIUS - dist;
      } else {
        // Center penetrated inside box: push out along nearest edge
        const toLeft = Math.abs(unit.x - c.minX);
        const toRight = Math.abs(c.maxX - unit.x);
        const toTop = Math.abs(unit.z - c.minZ);
        const toBottom = Math.abs(c.maxZ - unit.z);
        const minEdge = Math.min(toLeft, toRight, toTop, toBottom);
        if (minEdge === toLeft) {
          nx = -1;
          pen = toLeft + COP_RADIUS;
        } else if (minEdge === toRight) {
          nx = 1;
          pen = toRight + COP_RADIUS;
        } else if (minEdge === toTop) {
          nz = -1;
          pen = toTop + COP_RADIUS;
        } else {
          nz = 1;
          pen = toBottom + COP_RADIUS;
        }
      }

      unit.x += nx * pen;
      unit.z += nz * pen;

      const vn = unit.vx * nx + unit.vz * nz;
      if (vn < 0) {
        unit.vx -= 1.35 * vn * nx;
        unit.vz -= 1.35 * vn * nz;
        unit.vx *= 0.85;
        unit.vz *= 0.85;
      }
    }
  }

  public update(
    dt: number,
    player: PolicePlayerSnapshot,
    colliders: BoxCollider[]
  ): PoliceUpdateResult {
    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    const wantedStars = this.getWantedStars();

    // Gently decay sub-1-star misdemeanor heat if player stays out of trouble
    if (wantedStars === 0 && this.heatLevel > 0) {
      this.calmTimer += clampedDt;
      if (this.calmTimer > 5.5) {
        this.heatLevel = Math.max(0, this.heatLevel - clampedDt * 0.12);
      }
    }

    if (wantedStars === 0) {
      this.trimExcessCops(0);
      this.evadeTimer = 0;
      this.bustedTimer = 0;
      this.closestCopDist = 999;

      this.lastHud = {
        wantedStars: 0,
        heatProgress: this.heatLevel,
        evading: false,
        evadeProgress: 0,
        bustedProgress: 0,
        activeCops: 0,
        closestCopDist: 999,
      };

      return {
        hud: this.lastHud,
        cops: [],
        closestCopDist: 999,
        copBumpIntensity: 0,
        playerPushX: 0,
        playerPushZ: 0,
        bumpPoint: null,
        takedowns: [],
        escaped: false,
        escapedStars: 0,
        escapeBonus: 0,
        busted: false,
      };
    }

    // Count active cruisers & check current closest cop
    let activeCount = 0;
    let preClosestDist = 999;
    for (const u of this.pool) {
      if (!u || !u.active) continue;
      activeCount++;
      const d = Math.hypot(player.x - u.x, player.z - u.z);
      if (d < preClosestDist) preClosestDist = d;
    }

    // Spawn up to `wantedStars` cruisers (never block initial multi-star squad deployment!)
    this.heatGraceTimer = Math.max(0, this.heatGraceTimer - clampedDt);
    this.spawnCooldown = Math.max(0, this.spawnCooldown - clampedDt);
    const activelyEvadingExisting =
      this.heatGraceTimer <= 0 &&
      this.evadeTimer >= 2.0 &&
      activeCount > 0 &&
      preClosestDist > EVADE_SAFE_DISTANCE;

    if (
      activeCount < wantedStars &&
      this.spawnCooldown <= 0 &&
      !activelyEvadingExisting
    ) {
      for (let slot = 0; slot < wantedStars; slot++) {
        if (!this.pool[slot] || !this.pool[slot].active) {
          if (this.spawnUnit(slot, player, colliders)) {
            activeCount++;
            this.spawnCooldown = 0.28;
            break;
          }
        }
      }
    }

    // Update each active police cruiser
    let closestDist = 999;
    let closestOperationalDist = 999;
    let copBumpIntensity = 0;
    let playerPushX = 0;
    let playerPushZ = 0;
    let bumpPoint: { x: number; z: number } | null = null;
    const takedowns: Array<{ x: number; z: number }> = [];

    const baseTopSpeed = 41 + wantedStars * 3.2;

    for (let i = 0; i < this.pool.length; i++) {
      const u = this.pool[i];
      if (!u || !u.active) continue;

      if (u.bumpCooldown > 0) {
        u.bumpCooldown = Math.max(0, u.bumpCooldown - clampedDt);
      }

      const toPlayerX = player.x - u.x;
      const toPlayerZ = player.z - u.z;
      const dist = Math.hypot(toPlayerX, toPlayerZ);

      // Handle spun-out / disabled cruiser from a Polizia Takedown (3.8s!)
      if (u.disabledTimer > 0) {
        u.disabledTimer = Math.max(0, u.disabledTimer - clampedDt);
        u.wobblePhase += clampedDt * 24;
        const drag = Math.exp(-2.6 * clampedDt);
        u.vx *= drag;
        u.vz *= drag;
        u.heading = wrapAngle(u.heading + u.spinVel * clampedDt);
        u.spinVel *= Math.exp(-1.9 * clampedDt);
        u.speed = Math.hypot(u.vx, u.vz);

        u.x += u.vx * clampedDt;
        u.z += u.vz * clampedDt;
        this.resolveWallCollisions(u, colliders);

        const finalDistDisabled = Math.hypot(player.x - u.x, player.z - u.z);
        if (finalDistDisabled < closestDist) {
          closestDist = finalDistDisabled;
        }

        const wobbleFrac = u.disabledTimer / TAKEDOWN_DISABLE_SEC;
        const flickerSiren = Math.floor(u.wobblePhase * 0.5) % 3 !== 0;
        u.handle.group.position.set(u.x, 0, u.z);
        u.handle.group.rotation.y = u.heading;
        u.handle.group.rotation.z =
          u.disabledTimer > 0 ? Math.sin(u.wobblePhase) * 0.13 * wobbleFrac : 0;
        u.handle.updateVisuals?.(clampedDt, u.speed, u.steerAngle, flickerSiren);
        continue;
      }

      u.handle.group.rotation.z = 0;

      // Reposition a hopelessly lost cruiser ONLY if another cop still has visual contact
      if (dist > 185 && preClosestDist < EVADE_SAFE_DISTANCE - 4) {
        this.spawnUnit(u.slot, player, colliders);
      }

      // Compute lead-intercept target ahead of player + distinct flank offset per cruiser
      const leadTime = clamp(dist / 42, 0.12, 1.2);
      const flankScale = clamp((dist - 14) / 28, 0, 1);
      const flankMag = (FLANK_OFFSETS[u.slot % FLANK_OFFSETS.length] ?? 0) * flankScale;

      // Perpendicular to player heading
      const perpX = Math.cos(player.heading);
      const perpZ = -Math.sin(player.heading);

      const targetX = player.x + player.vx * leadTime + perpX * flankMag;
      const targetZ = player.z + player.vz * leadTime + perpZ * flankMag;

      const desiredHeading = Math.atan2(targetX - u.x, targetZ - u.z);
      let headingErr = wrapAngle(desiredHeading - u.heading);

      // Add whisker feeler obstacle avoidance
      const { steerBias, forwardBlocked } = this.computeWhiskerAvoidance(u, colliders);

      // Add soft separation from sibling police cars
      let sepX = 0;
      let sepZ = 0;
      for (let j = 0; j < this.pool.length; j++) {
        if (i === j) continue;
        const other = this.pool[j];
        if (!other || !other.active) continue;
        const sdx = u.x - other.x;
        const sdz = u.z - other.z;
        const sDist = Math.hypot(sdx, sdz);
        if (sDist > 0.01 && sDist < 6.8) {
          const strength = (6.8 - sDist) / 6.8;
          sepX += (sdx / sDist) * strength;
          sepZ += (sdz / sDist) * strength;
        }
      }
      if (sepX * sepX + sepZ * sepZ > 0.01) {
        const sepHeading = Math.atan2(sepX, sepZ);
        const sepErr = wrapAngle(sepHeading - u.heading);
        headingErr += sepErr * 0.45;
      }

      // Stuck recovery (brief reverse + turn away from wall)
      if (u.reverseTimer > 0) {
        u.reverseTimer = Math.max(0, u.reverseTimer - clampedDt);
        u.steerAngle = -u.reverseTurnDir * 0.55;
        u.heading = wrapAngle(u.heading + u.reverseTurnDir * 2.1 * clampedDt);
        const revSpeed = -15;
        u.vx = Math.sin(u.heading) * revSpeed;
        u.vz = Math.cos(u.heading) * revSpeed;
        u.speed = Math.abs(revSpeed);
      } else {
        const combinedSteer = clamp(headingErr * 1.45 + steerBias * 0.85, -1.0, 1.0);
        const maxTurnRate = 2.85;
        u.heading = wrapAngle(u.heading + combinedSteer * maxTurnRate * clampedDt);
        u.steerAngle = clamp(combinedSteer * 0.55, -0.55, 0.55);

        // Gentle rubber-banding: thrilling chase when close, fair escape past 65u!
        let desiredSpeed = baseTopSpeed;
        if (dist > EVADE_SAFE_DISTANCE) {
          // Player broke away -> turn off rubber-band boost so clean getaways are earned
          desiredSpeed = baseTopSpeed * 0.94;
        } else if (dist > 30) {
          // Mild catch-up to stay exciting in isometric view
          desiredSpeed = Math.min(63, Math.max(baseTopSpeed, player.speed * 1.08));
        } else if (dist < 14) {
          // Close-range box-in pace
          desiredSpeed = Math.max(24, Math.min(baseTopSpeed, player.speed * 1.02 + 5));
        }

        if (forwardBlocked) {
          desiredSpeed *= 0.52;
        } else if (Math.abs(headingErr) > 1.1) {
          desiredSpeed *= 0.65;
        }

        const fwdX = Math.sin(u.heading);
        const fwdZ = Math.cos(u.heading);

        // Smooth arcade grip interpolation so cruisers corner crisply with slight tail slide
        const targetVx = fwdX * desiredSpeed;
        const targetVz = fwdZ * desiredSpeed;
        const accelBlend = Math.min(1, clampedDt * 3.8);
        u.vx += (targetVx - u.vx) * accelBlend;
        u.vz += (targetVz - u.vz) * accelBlend;
        u.speed = Math.hypot(u.vx, u.vz);

        // Stuck detection
        if (u.speed < 4.5 && dist > 11) {
          u.stuckTimer += clampedDt;
          if (u.stuckTimer > 1.1) {
            u.stuckTimer = 0;
            u.reverseTimer = 0.62;
            u.reverseTurnDir = steerBias >= 0 ? 1 : -1;
          }
        } else {
          u.stuckTimer = Math.max(0, u.stuckTimer - clampedDt * 2);
        }
      }

      // Integrate position & slide cleanly along static colliders
      u.x += u.vx * clampedDt;
      u.z += u.vz * clampedDt;
      this.resolveWallCollisions(u, colliders);

      // Check car-to-car ram/collision & Polizia Takedown with player
      const cdx = player.x - u.x;
      const cdz = player.z - u.z;
      const cDist = Math.hypot(cdx, cdz);

      if (cDist < COMBINED_CAR_RADIUS && cDist > 1e-4) {
        const nx = cdx / cDist;
        const nz = cdz / cDist;
        const overlap = COMBINED_CAR_RADIUS - cDist;

        // Separate cruiser cleanly out of overlap
        u.x -= nx * (overlap * 0.72);
        u.z -= nz * (overlap * 0.72);

        const relVx = u.vx - player.vx;
        const relVz = u.vz - player.vz;
        const relSpeed = Math.hypot(relVx, relVz);
        const approachSpeed = Math.max(0, relVx * nx + relVz * nz);

        // Check high-speed / Nitro / heavy-car Polizia Takedown!
        const isHeavyRam = (player.mass ?? 1.0) >= 1.35 && relSpeed >= 16 && player.speed >= 15;
        const isNitroRam = Boolean(player.isBoosting) && relSpeed >= 15;
        const isHighSpeedRam = relSpeed >= 24 && player.speed >= 18;
        const triggeredTakedown = isHighSpeedRam || isNitroRam || isHeavyRam;

        if (triggeredTakedown) {
          u.disabledTimer = TAKEDOWN_DISABLE_SEC;
          u.wobblePhase = 0;
          u.spinVel = (u.slot % 2 === 0 ? 1 : -1) * 9.6;
          const knockSpeed = Math.max(24, relSpeed * 0.92);
          u.vx = -nx * knockSpeed + player.vx * 0.35;
          u.vz = -nz * knockSpeed + player.vz * 0.35;
          u.speed = Math.hypot(u.vx, u.vz);
          takedowns.push({ x: u.x, z: u.z });

          copBumpIntensity = Math.max(copBumpIntensity, 0.92);
          bumpPoint = {
            x: (player.x + u.x) * 0.5,
            z: (player.z + u.z) * 0.5,
          };
          // Lighter recoil on player so Takedowns feel powerful!
          playerPushX += nx * (overlap * 0.22 + 1.8);
          playerPushZ += nz * (overlap * 0.22 + 1.8);
          u.bumpCooldown = 0.45;
        } else {
          // Standard cruiser bump / pit attempt
          u.vx -= nx * (approachSpeed * 0.65 + 4);
          u.vz -= nz * (approachSpeed * 0.65 + 4);
          u.speed = Math.hypot(u.vx, u.vz);

          if (u.bumpCooldown <= 0) {
            const intensity = clamp((approachSpeed + 4) / 36, 0.18, 1.0);
            if (intensity > copBumpIntensity) {
              copBumpIntensity = intensity;
              bumpPoint = {
                x: (player.x + u.x) * 0.5,
                z: (player.z + u.z) * 0.5,
              };
            }
            playerPushX += nx * (overlap * 0.38 + approachSpeed * 0.14);
            playerPushZ += nz * (overlap * 0.38 + approachSpeed * 0.14);
            u.bumpCooldown = 0.25;
          }
        }
      }

      const finalDist = Math.hypot(player.x - u.x, player.z - u.z);
      if (finalDist < closestDist) {
        closestDist = finalDist;
      }
      if (u.disabledTimer <= 0 && finalDist < closestOperationalDist) {
        closestOperationalDist = finalDist;
      }

      // Sync 3D cruiser transform & lightbar / wheel animation
      u.handle.group.position.set(u.x, 0, u.z);
      u.handle.group.rotation.y = u.heading;
      u.handle.updateVisuals?.(clampedDt, u.speed, u.steerAngle, true);
    }

    this.closestCopDist = closestDist;

    // Evasion check: no operational cop within 65u for 6.5 continuous seconds -> Clean Getaway Bonus!
    let escaped = false;
    let escapedStars = 0;
    let escapeBonus = 0;
    const isEvading =
      this.heatGraceTimer <= 0 && closestOperationalDist > EVADE_SAFE_DISTANCE;

    if (isEvading) {
      this.evadeTimer += clampedDt;
      if (this.evadeTimer >= EVADE_REQUIRED_SEC) {
        escaped = true;
        escapedStars = wantedStars;
        escapeBonus = CLEAN_GETAWAY_BONUS_PER_STAR * wantedStars;
        this.clearHeat();
      }
    } else {
      this.evadeTimer = Math.max(0, this.evadeTimer - clampedDt * 2.5);
    }

    // Bust check: operational cop within 9u while player speed < 14 km/h for 3.2 continuous seconds!
    let busted = false;
    if (
      !escaped &&
      closestOperationalDist < BUST_PIN_DISTANCE &&
      player.speedKmh < BUST_MAX_SPEED_KMH
    ) {
      this.bustedTimer += clampedDt;
      if (this.bustedTimer >= BUST_REQUIRED_SEC) {
        busted = true;
        this.clearHeat();
      }
    } else {
      this.bustedTimer = Math.max(0, this.bustedTimer - clampedDt * 1.8);
    }

    const currentStars = this.getWantedStars();
    const copsList = this.getMinimapCops();

    this.lastHud = {
      wantedStars: currentStars,
      heatProgress:
        currentStars >= MAX_WANTED_STARS ? 1 : this.heatLevel - currentStars,
      evading: currentStars > 0 && isEvading,
      evadeProgress:
        currentStars > 0 ? clamp(this.evadeTimer / EVADE_REQUIRED_SEC, 0, 1) : 0,
      bustedProgress:
        currentStars > 0 ? clamp(this.bustedTimer / BUST_REQUIRED_SEC, 0, 1) : 0,
      activeCops: copsList.length,
      closestCopDist: this.closestCopDist,
    };

    return {
      hud: this.lastHud,
      cops: copsList,
      closestCopDist: this.closestCopDist,
      copBumpIntensity,
      playerPushX,
      playerPushZ,
      bumpPoint,
      takedowns,
      escaped,
      escapedStars,
      escapeBonus,
      busted,
    };
  }

  public dispose(): void {
    for (const u of this.pool) {
      if (!u) continue;
      if (u.handle.dispose) {
        u.handle.dispose();
      } else {
        disposeSubtree(u.handle.group);
      }
    }
    this.pool.length = 0;
    this.scene.remove(this.rootGroup);
  }
}
