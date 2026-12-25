import * as THREE from 'three';
import { GhostFrame } from '../types';
import { loadGhost, saveGhost } from '../storage';
import { getMissionMedalsConfig } from '../data/chapters';
import { STAGE_2_MEDALS } from '../data/stages';
import { MissionDefinition, MissionPoint } from './MissionDefinitions';
import { lerpAngle } from './toonHelper';

const RECORD_INTERVAL_SEC = 1 / 12; // 12Hz lightweight keyframes
const MAX_RECORD_FRAMES = 750;
const SPLIT_HOLD_SEC = 3.2;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Builds a sleek, outline-free translucent sunlit-gold 3D Ghost Coupe silhouette
 * (zero castShadow/receiveShadow, zero collisions, lightweight 6-mesh group).
 */
function buildGoldenGhostCar(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'GhostCar';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#f5c249',
    emissive: '#e09f24',
    emissiveIntensity: 0.58,
    roughness: 0.25,
    metalness: 0.3,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });

  const trimMat = new THREE.MeshBasicMaterial({
    color: '#fff6d6',
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });

  const haloMat = new THREE.MeshBasicMaterial({
    color: '#f5c249',
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Ground halo ring under ghost so it reads clearly on sunlit taupe asphalt
  const halo = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.35, 24), haloMat);
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.08;
  group.add(halo);

  // Lower sculpted chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.62, 4.68), bodyMat);
  chassis.position.set(0, 0.58, 0);
  group.add(chassis);

  // Sloped nose hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.22, 1.55), bodyMat);
  hood.position.set(0, 0.94, 1.25);
  hood.rotation.x = 0.09;
  group.add(hood);

  // Sleek touring greenhouse cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.56, 2.02), trimMat);
  cabin.position.set(0, 1.15, -0.22);
  group.add(cabin);

  // Center GP stripe accent
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 4.55), trimMat);
  stripe.position.set(0, 0.93, 0);
  group.add(stripe);

  // Subtle ducktail lip
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.16, 0.36), trimMat);
  wing.position.set(0, 1.18, -2.14);
  wing.rotation.x = -0.2;
  group.add(wing);

  // Ensure zero shadow overhead on every child
  group.traverse((obj) => {
    obj.castShadow = false;
    obj.receiveShadow = false;
  });

  group.visible = false;
  return group;
}

/**
 * Generates a smooth Syndicate Gold Target Ghost along a mission's checkpoint spline
 * paced to the mission's Gold Medal time threshold when no Personal Best ghost exists yet.
 */
function buildSyntheticGoldGhost(
  startPoint: { x: number; z: number },
  checkpoints: MissionPoint[],
  targetDurationSec: number
): { frames: GhostFrame[]; checkpointTimes: number[] } {
  const waypoints: Array<{ x: number; z: number }> = [
    { x: startPoint.x, z: startPoint.z },
    ...checkpoints.map((cp) => ({ x: cp.x, z: cp.z })),
  ];

  const segLengths: number[] = [];
  let totalDist = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const d = Math.hypot(
      waypoints[i + 1].x - waypoints[i].x,
      waypoints[i + 1].z - waypoints[i].z
    );
    segLengths.push(Math.max(1, d));
    totalDist += Math.max(1, d);
  }

  const duration = Math.max(8, targetDurationSec);
  const checkpointTimes: number[] = [];
  let accumDist = 0;
  for (let i = 0; i < segLengths.length; i++) {
    accumDist += segLengths[i];
    checkpointTimes.push(Number(((accumDist / totalDist) * duration).toFixed(2)));
  }

  // Sample 12Hz frames along the spline with smooth heading transitions around corners
  const frames: GhostFrame[] = [];
  const totalSamples = Math.min(
    MAX_RECORD_FRAMES - 1,
    Math.max(24, Math.round(duration / RECORD_INTERVAL_SEC))
  );

  let smoothedHeading = Math.atan2(
    waypoints[1].x - waypoints[0].x,
    waypoints[1].z - waypoints[0].z
  );

  for (let s = 0; s <= totalSamples; s++) {
    const frac = s / totalSamples;
    const t = frac * duration;
    const targetDist = frac * totalDist;

    let dAcc = 0;
    let segIdx = 0;
    while (segIdx < segLengths.length - 1 && dAcc + segLengths[segIdx] < targetDist) {
      dAcc += segLengths[segIdx];
      segIdx++;
    }
    const segT = clamp((targetDist - dAcc) / segLengths[segIdx], 0, 1);
    const a = waypoints[segIdx];
    const b = waypoints[segIdx + 1];

    const x = a.x + (b.x - a.x) * segT;
    const z = a.z + (b.z - a.z) * segT;
    const rawH = Math.atan2(b.x - a.x, b.z - a.z);
    smoothedHeading = s === 0 ? rawH : lerpAngle(smoothedHeading, rawH, 0.35);

    frames.push({
      t: Number(t.toFixed(2)),
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
      h: Number(smoothedHeading.toFixed(3)),
    });
  }

  return { frames, checkpointTimes };
}

/**
 * Estimates the exact timestamp when a recorded PB ghost passed each checkpoint.
 */
function extractCheckpointTimes(
  frames: GhostFrame[],
  checkpoints: MissionPoint[]
): number[] {
  const times: number[] = [];
  let searchStart = 0;
  for (let c = 0; c < checkpoints.length; c++) {
    const cp = checkpoints[c];
    let bestIdx = searchStart;
    let bestDistSq = Infinity;

    for (let i = searchStart; i < frames.length; i++) {
      const dx = frames[i].x - cp.x;
      const dz = frames[i].z - cp.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
      // Once close enough and moving away, lock this pass
      if (dSq < 256 && i > bestIdx + 6) break;
    }

    searchStart = bestIdx;
    times.push(frames[bestIdx]?.t ?? 0);
  }
  return times;
}

export class GhostManager {
  private readonly scene: THREE.Scene;
  private readonly ghostGroup: THREE.Group;

  private active = false;
  private missionId: string | null = null;
  private checkpoints: MissionPoint[] = [];

  // Recording state (12Hz)
  private recordedFrames: GhostFrame[] = [];
  private recordAccum = 0;

  // Playback state (saved PB ghost OR synthetic Syndicate Gold Target Ghost)
  private playbackFrames: GhostFrame[] = [];
  private hasSavedPbGhost = false;
  private savedPbDuration = Infinity;
  private ghostCheckpointTimes: number[] = [];
  private playbackCursor = 0;

  // Split delta state (negative = ahead, positive = behind)
  private splitDeltaSec: number | null = null;
  private checkpointSplitHoldTimer = 0;
  private elapsedClock = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.ghostGroup = buildGoldenGhostCar();
    this.scene.add(this.ghostGroup);
  }

  public isGhostActive(): boolean {
    return this.active && this.playbackFrames.length >= 2;
  }

  public getSplitDeltaSec(): number | null {
    return this.splitDeltaSec;
  }

  public getRecordedFrameCount(): number {
    return this.recordedFrames.length;
  }

  /**
   * Starts recording (and playing back PB or Gold-pace Ghost Car) for timed missions.
   */
  public startMission(
    mission: MissionDefinition,
    startX: number,
    startZ: number,
    startHeading: number
  ): void {
    this.stop();

    const supportsGhost =
      mission.type === 'courier' ||
      mission.type === 'touge' ||
      mission.type === 'turf' ||
      mission.type === 'race' ||
      mission.type === 'stunt' ||
      mission.type === 'getaway';

    if (!supportsGhost) return;

    this.active = true;
    this.missionId = mission.id;
    this.checkpoints = mission.checkpoints ? mission.checkpoints.map((cp) => ({ ...cp })) : [];
    this.recordedFrames = [
      {
        t: 0,
        x: Number(startX.toFixed(2)),
        z: Number(startZ.toFixed(2)),
        h: Number(startHeading.toFixed(3)),
      },
    ];
    this.recordAccum = 0;
    this.playbackCursor = 0;
    this.splitDeltaSec = null;
    this.checkpointSplitHoldTimer = 0;
    this.elapsedClock = 0;

    // 1. Try player's saved Personal Best ghost first
    const saved = loadGhost(mission.id);
    if (saved && saved.length >= 2) {
      this.playbackFrames = saved;
      this.hasSavedPbGhost = true;
      this.savedPbDuration = saved[saved.length - 1].t;
      this.ghostCheckpointTimes =
        this.checkpoints.length > 0
          ? extractCheckpointTimes(saved, this.checkpoints)
          : [];
    } else if (this.checkpoints.length > 0) {
      // 2. No PB ghost yet -> synthesize Syndicate Gold Target Ghost paced to Gold medal time!
      const medalCfg = STAGE_2_MEDALS[mission.id] ?? getMissionMedalsConfig(mission.id);
      const targetSec = medalCfg.mode === 'time' ? medalCfg.gold : mission.timeLimit * 0.65;
      const synth = buildSyntheticGoldGhost(
        mission.startPoint,
        this.checkpoints,
        targetSec
      );
      this.playbackFrames = synth.frames;
      this.hasSavedPbGhost = false;
      this.savedPbDuration = Infinity;
      this.ghostCheckpointTimes = synth.checkpointTimes;
    } else {
      this.playbackFrames = [];
      this.hasSavedPbGhost = false;
      this.savedPbDuration = Infinity;
      this.ghostCheckpointTimes = [];
    }

    if (this.playbackFrames.length >= 2) {
      const f0 = this.playbackFrames[0];
      this.ghostGroup.position.set(f0.x, 0, f0.z);
      this.ghostGroup.rotation.y = f0.h;
      this.ghostGroup.visible = true;
    } else {
      this.ghostGroup.visible = false;
    }
  }

  /**
   * Records exact sector split delta when the player crosses a checkpoint gate.
   */
  public notifyCheckpoint(checkpointIdx: number, playerElapsedSec: number): void {
    if (!this.active || checkpointIdx < 0) return;
    if (checkpointIdx < this.ghostCheckpointTimes.length) {
      const ghostTime = this.ghostCheckpointTimes[checkpointIdx];
      this.splitDeltaSec = clamp(
        Number((playerElapsedSec - ghostTime).toFixed(2)),
        -99.9,
        99.9
      );
      this.checkpointSplitHoldTimer = SPLIT_HOLD_SEC;
    }
  }

  public update(
    dt: number,
    missionElapsedSec: number,
    playerX: number,
    playerZ: number,
    playerHeading: number,
    playerCheckpointIndex: number
  ): { ghostActive: boolean; splitDeltaSec: number | null } {
    if (!this.active) {
      return { ghostActive: false, splitDeltaSec: null };
    }

    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    this.elapsedClock += clampedDt;

    // 1. Record 12Hz player keyframes
    this.recordAccum += clampedDt;
    if (
      this.recordAccum >= RECORD_INTERVAL_SEC &&
      this.recordedFrames.length < MAX_RECORD_FRAMES
    ) {
      this.recordAccum -= RECORD_INTERVAL_SEC;
      this.recordedFrames.push({
        t: Number(missionElapsedSec.toFixed(2)),
        x: Number(playerX.toFixed(2)),
        z: Number(playerZ.toFixed(2)),
        h: Number(playerHeading.toFixed(3)),
      });
    }

    // 2. Interpolate & animate Ghost Car mesh
    if (this.playbackFrames.length >= 2) {
      const frames = this.playbackFrames;
      const last = frames[frames.length - 1];

      if (missionElapsedSec >= last.t) {
        this.ghostGroup.position.set(last.x, 0, last.z);
        this.ghostGroup.rotation.y = last.h;
      } else {
        while (
          this.playbackCursor < frames.length - 2 &&
          frames[this.playbackCursor + 1].t < missionElapsedSec
        ) {
          this.playbackCursor++;
        }
        const a = frames[this.playbackCursor];
        const b = frames[this.playbackCursor + 1];
        const span = Math.max(0.001, b.t - a.t);
        const alpha = clamp((missionElapsedSec - a.t) / span, 0, 1);

        const gx = a.x + (b.x - a.x) * alpha;
        const gz = a.z + (b.z - a.z) * alpha;
        const gh = lerpAngle(a.h, b.h, alpha);

        // Subtle sunlit hover shimmer
        const hoverY = 0.04 + Math.sin(this.elapsedClock * 4.5) * 0.04;
        this.ghostGroup.position.set(gx, hoverY, gz);
        this.ghostGroup.rotation.y = gh;
      }
      this.ghostGroup.visible = true;
    } else {
      this.ghostGroup.visible = false;
    }

    // 3. Continuous split delta estimation between checkpoints
    if (this.checkpointSplitHoldTimer > 0) {
      this.checkpointSplitHoldTimer = Math.max(
        0,
        this.checkpointSplitHoldTimer - clampedDt
      );
    } else if (
      this.checkpoints.length > 0 &&
      this.ghostCheckpointTimes.length === this.checkpoints.length &&
      playerCheckpointIndex < this.checkpoints.length
    ) {
      const prevPt =
        playerCheckpointIndex === 0
          ? this.playbackFrames[0] ?? { x: playerX, z: playerZ }
          : this.checkpoints[playerCheckpointIndex - 1];
      const nextPt = this.checkpoints[playerCheckpointIndex];
      const prevGhostT =
        playerCheckpointIndex === 0
          ? 0
          : this.ghostCheckpointTimes[playerCheckpointIndex - 1];
      const nextGhostT = this.ghostCheckpointTimes[playerCheckpointIndex];

      const segTotal = Math.max(
        1,
        Math.hypot(nextPt.x - prevPt.x, nextPt.z - prevPt.z)
      );
      const distRemaining = Math.hypot(nextPt.x - playerX, nextPt.z - playerZ);
      const segFrac = clamp(1 - distRemaining / segTotal, 0, 1);
      const ghostTimeAtSameProgress =
        prevGhostT + (nextGhostT - prevGhostT) * segFrac;

      this.splitDeltaSec = clamp(
        Number((missionElapsedSec - ghostTimeAtSameProgress).toFixed(2)),
        -99.9,
        99.9
      );
    }

    return {
      ghostActive: this.isGhostActive(),
      splitDeltaSec: this.splitDeltaSec,
    };
  }

  /**
   * Finalizes recording on mission win and persists a new PB ghost whenever faster
   * than any previous PB ghost (or on the player's first completion).
   */
  public finishMission(
    elapsedSec: number,
    playerX: number,
    playerZ: number,
    playerHeading: number
  ): { savedNewGhost: boolean } {
    if (!this.active || !this.missionId) {
      this.stop();
      return { savedNewGhost: false };
    }

    const missionId = this.missionId;
    if (this.recordedFrames.length < MAX_RECORD_FRAMES) {
      this.recordedFrames.push({
        t: Number(elapsedSec.toFixed(2)),
        x: Number(playerX.toFixed(2)),
        z: Number(playerZ.toFixed(2)),
        h: Number(playerHeading.toFixed(3)),
      });
    }

    const isNewPb = !this.hasSavedPbGhost || elapsedSec < this.savedPbDuration;
    if (isNewPb && this.recordedFrames.length >= 2) {
      saveGhost(missionId, this.recordedFrames);
    }

    this.stop();
    return { savedNewGhost: isNewPb };
  }

  public stop(): void {
    this.active = false;
    this.missionId = null;
    this.checkpoints = [];
    this.recordedFrames = [];
    this.playbackFrames = [];
    this.ghostCheckpointTimes = [];
    this.playbackCursor = 0;
    this.splitDeltaSec = null;
    this.checkpointSplitHoldTimer = 0;
    this.ghostGroup.visible = false;
  }

  public dispose(): void {
    this.stop();
    this.ghostGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m?.dispose();
      }
    });
    this.scene.remove(this.ghostGroup);
  }
}
