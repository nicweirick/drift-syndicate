import * as THREE from 'three';
import {
  BoxCollider,
  JumpRamp,
  MedalTier,
  MissionHudState,
  ROUNDABOUT_CENTER,
  RivalHudMarker,
  TrafficObstacle,
} from '../types';
import { computeAnyMissionMedalTier, type StageId } from '../data/stages';
import {
  MISSIONS,
  MissionDefinition,
  MissionPoint,
  ensureClearPosition,
  getMissionById,
  getMissionsForStage,
} from './MissionDefinitions';
import {
  RivalManager,
  RivalMeshFactory,
} from './RivalManager';
import { GhostManager } from './GhostManager';
import {
  createMissionToonMaterial,
  disposeSubtree,
  lerpAngle,
} from './toonHelper';

export const MISSION_PROMPT_DISTANCE = 36;
export const MISSION_DRIVE_THROUGH_DISTANCE = 13.5;

export interface MissionZoneRing {
  x: number;
  z: number;
  radius: number;
  color: string;
}

export interface MinimapSafehouse {
  x: number;
  z: number;
  unlocked: boolean;
}

export interface MissionCompleteMeta {
  elapsedSec: number;
  scoreMetric?: number;
  racePosition?: number;
  raceTotal?: number;
  medal?: MedalTier;
  savedNewGhost?: boolean;
}

export interface MissionCallbacks {
  onMissionStart?: (mission: MissionDefinition) => void;
  onMissionComplete?: (
    mission: MissionDefinition,
    reward: number,
    timeRemaining: number,
    meta?: MissionCompleteMeta
  ) => void;
  onMissionFail?: (
    mission: MissionDefinition,
    reason: string,
    wasCancelled?: boolean
  ) => void;
  onCheckpointHit?: (
    mission: MissionDefinition,
    index: number,
    total: number,
    point: MissionPoint
  ) => void;
  onRequestHeat?: (stars: number, amount?: number) => void;
  onStageAdvance?: (
    mission: MissionDefinition,
    stage: number,
    totalStages: number,
    label: string
  ) => void;
  onStuntCleared?: (
    mission: MissionDefinition,
    clearedCount: number,
    targetCount: number,
    meters: number,
    rampName?: string
  ) => void;
  onRaceCountdown?: (count: number, go: boolean) => void;
}

export interface MissionUpdateInput {
  playerX: number;
  playerZ: number;
  playerHeading: number;
  playerSpeedKmh: number;
  playerVx?: number;
  playerVz?: number;
  wantedStars: number;
  interactPressed?: boolean;
  autoStartOnDriveThrough?: boolean;
  bankedDriftCash?: number;
  /** Current live unbanked drift value (Math.round(driftCash * driftMultiplier)) while sliding. */
  liveDriftPending?: number;
  smashedCount?: number;
  jumpLanded?: { rampId: string | null; meters: number } | null;
  busted?: boolean;
  completedIds?: string[];
}

export interface MissionListItem {
  id: string;
  title: string;
  district: string;
  reward: number;
  type: string;
  completed: boolean;
  chapter: 1 | 2 | 3 | 4;
  difficulty: 1 | 2 | 3;
}

interface BeaconVisual {
  mission: MissionDefinition;
  group: THREE.Group;
  beamMat: THREE.MeshBasicMaterial;
  coronaWallMat: THREE.MeshBasicMaterial;
  outerRing: THREE.Mesh;
  star: THREE.Mesh;
  halo: THREE.Mesh;
  phase: number;
}

interface StuntRampTarget {
  id: string;
  name: string;
  x: number;
  z: number;
  heading: number;
  cleared: boolean;
}

const STICKY_PROMPT_GRACE_SEC = 2.5;
const PER_MISSION_COOLDOWN_SEC = 4.5;
const DRIFT_ZONE_RING_RADIUS = 52;
const DRIFT_ZONE_COLOR = '#FFC8A2';
const DRIFT_ARROW_HIDE_RADIUS = 95;
const GOLD_ACCENT = 0xf0b429;
const GOLD_HEX = '#f0b429';
const SAFEHOUSE_HEX = '#2ea3b2';

const FALLBACK_STUNT_TARGETS: Array<{ id: string; name: string; x: number; z: number; heading: number }> = [
  { id: 'fallback-docks-1', name: 'Porto Pier Ramp', x: 180, z: 225, heading: 0 },
  { id: 'fallback-docks-2', name: 'South Quay Ramp', x: 120, z: 295, heading: -Math.PI / 2 },
  { id: 'fallback-coastal-1', name: 'Corniche Seafront Ramp', x: -135, z: 264, heading: Math.PI / 2 },
];

function formatOrdinal(n: number): string {
  if (n === 1) return '1ST';
  if (n === 2) return '2ND';
  if (n === 3) return '3RD';
  return `${n}TH`;
}

/**
 * Creates a chunky 3D 5-point star geometry centered at the origin, matching
 * the Gold ★ mission pins on the minimap.
 */
function createStarGeometry(outerR = 1.85, innerR = 0.82, depth = 0.52): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const points = 5;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 1,
  });
  geo.center();
  return geo;
}

export class MissionManager {
  private readonly scene: THREE.Scene;
  private readonly rootGroup = new THREE.Group();
  private callbacks: MissionCallbacks;
  private readonly rivals: RivalManager;
  private readonly ghost: GhostManager;
  private colliders: BoxCollider[] = [];
  private worldRamps: JumpRamp[] = [];

  private stageId: StageId = 'stage-1';
  private missions: MissionDefinition[];
  private readonly beacons: BeaconVisual[] = [];

  // Active checkpoint & preview visuals (pre-built once, zero per-frame allocations)
  private readonly checkpointGroup = new THREE.Group();
  private checkpointBeamMat!: THREE.MeshBasicMaterial;
  private checkpointRingMat!: THREE.MeshBasicMaterial;
  private checkpointInnerRingMat!: THREE.MeshBasicMaterial;
  private checkpointArchMat!: THREE.MeshStandardMaterial;
  private checkpointDiamond!: THREE.Mesh;
  private checkpointOuterRing!: THREE.Mesh;
  private lastCheckpointTint = '';

  private readonly nextCheckpointGroup = new THREE.Group();
  private nextCheckpointMat!: THREE.MeshBasicMaterial;

  // Floating 3D sunlit GPS arrow above the player car
  private readonly gpsGroup = new THREE.Group();
  private readonly gpsArrowPivot = new THREE.Group();
  private gpsArrowMat!: THREE.MeshStandardMaterial;
  private currentArrowAngle = 0;
  private arrowInitialized = false;

  // Mission runtime state
  private activeMission: MissionDefinition | null = null;
  private timeRemaining = 0;
  private missionElapsedSec = 0;
  private driftEarned = 0;
  private liveDriftPending = 0;
  private propsSmashed = 0;
  private checkpointIndex = 0;
  private getawayEscaped = false;
  private lastWantedStars = 0;
  private lastPlayerX = 0;
  private lastPlayerZ = 0;
  private lastPlayerHeading = 0;

  // V2 Race state
  private racePosition = 1;
  private raceTotal = 1;
  private raceCountdownClock = 0;
  private raceCountdownStep = 0; // 3 -> 2 -> 1 -> 0 (GO!)

  // V2 Stunt state
  private stuntTargets: StuntRampTarget[] = [];
  private stuntClearedIds = new Set<string>();
  private stuntClearedCount = 0;
  private bestStuntMeters = 0;
  private lastStuntFeedback = '';
  private lastStuntFeedbackTimer = 0;

  // V2 Chain state (1..3)
  private chainStage: 1 | 2 | 3 = 1;
  private chainStage2HeatEscalated = false;

  // Per-mission drive-through retrigger cooldowns (4.5s)
  private readonly missionCooldowns = new Map<string, number>();

  // Sticky nearby beacon prompt state (36u trigger radius + 2.5s sticky grace)
  private stickyBeacon: MissionHudState['nearestBeacon'] = null;
  private stickyBeaconTimer = 0;

  private elapsed = 0;
  private lastHudState: MissionHudState = {
    active: false,
    targetPoint: null,
    targetKind: null,
    nearestBeacon: null,
  };

  constructor(
    scene: THREE.Scene,
    callbacks: MissionCallbacks = {},
    colliders?: BoxCollider[],
    buildRivalMesh?: RivalMeshFactory
  ) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.rivals = new RivalManager(scene, buildRivalMesh);
    this.ghost = new GhostManager(scene);
    this.missions = MISSIONS.map((m) => ({
      ...m,
      startPoint: { ...m.startPoint },
      checkpoints: m.checkpoints?.map((cp) => ({ ...cp })),
      safehousePoint: m.safehousePoint ? { ...m.safehousePoint } : undefined,
      rivals: m.rivals?.map((r) => ({ ...r })),
      podiumRewards: m.podiumRewards ? [...m.podiumRewards] : undefined,
      chainConfig: m.chainConfig
        ? {
            ...m.chainConfig,
            stage2Checkpoints: m.chainConfig.stage2Checkpoints.map((cp) => ({ ...cp })),
          }
        : undefined,
    }));

    this.rootGroup.name = 'MissionManagerRoot';
    this.scene.add(this.rootGroup);

    if (colliders && colliders.length > 0) {
      this.ensureClearOfColliders(colliders);
    }

    this.buildBeacons();
    this.buildCheckpointGate();
    this.buildNextCheckpointRing();
    this.buildGpsArrow();
  }

  public setCallbacks(callbacks: MissionCallbacks): void {
    this.callbacks = callbacks;
  }

  public setRivalMeshFactory(factory: RivalMeshFactory): void {
    this.rivals.setMeshFactory(factory);
  }

  public setNightMode(darkness: number): void {
    this.rivals.setNightMode(darkness);
  }

  /**
   * Locks stunt missions onto the exact 3D JumpRamps created by WorldSystem.
   */
  public setRamps(ramps: JumpRamp[]): void {
    this.worldRamps = ramps.map((r) => ({ ...r }));
    if (this.activeMission?.type === 'stunt') {
      this.selectStuntTargets();
      this.syncCheckpointVisuals(
        this.activeMission.startPoint.x,
        this.activeMission.startPoint.z,
        this.lastWantedStars
      );
    }
  }

  public getMinimapRivals(): RivalHudMarker[] {
    return this.rivals.getMinimapRivals();
  }

  public getRivalObstacles(): TrafficObstacle[] {
    return this.rivals.getRivalObstacles();
  }

  public notifyRivalHit(id: string, pushX: number, pushZ: number): void {
    this.rivals.notifyRivalHit(id, pushX, pushZ);
  }

  /**
   * Ensures every mission start beacon, checkpoint, and safehouse lies on
   * clear open pavement outside all world BoxColliders.
   */
  public ensureClearOfColliders(colliders: BoxCollider[]): void {
    this.colliders = colliders;
    for (let i = 0; i < this.missions.length; i++) {
      const m = this.missions[i];
      const clearStart = ensureClearPosition(
        m.startPoint.x,
        m.startPoint.z,
        colliders,
        4.0
      );
      m.startPoint.x = clearStart.x;
      m.startPoint.z = clearStart.z;

      if (m.checkpoints) {
        for (const cp of m.checkpoints) {
          const clearCp = ensureClearPosition(cp.x, cp.z, colliders, 4.0);
          cp.x = clearCp.x;
          cp.z = clearCp.z;
        }
      }

      if (m.chainConfig?.stage2Checkpoints) {
        for (const cp of m.chainConfig.stage2Checkpoints) {
          const clearCp = ensureClearPosition(cp.x, cp.z, colliders, 4.0);
          cp.x = clearCp.x;
          cp.z = clearCp.z;
        }
      }

      if (m.safehousePoint) {
        const clearSafe = ensureClearPosition(
          m.safehousePoint.x,
          m.safehousePoint.z,
          colliders,
          4.0
        );
        m.safehousePoint.x = clearSafe.x;
        m.safehousePoint.z = clearSafe.z;
      }

      const beacon = this.beacons[i];
      if (beacon) {
        beacon.group.position.set(m.startPoint.x, 0, m.startPoint.z);
      }
    }
  }

  private buildBeacons(): void {
    for (let i = 0; i < this.missions.length; i++) {
      const mission = this.missions[i];
      const group = new THREE.Group();
      group.position.set(mission.startPoint.x, 0, mission.startPoint.z);

      const color = new THREE.Color(mission.color);

      // 1. Tall translucent vertical light beam (visible blocks away)
      const beamGeo = new THREE.CylinderGeometry(2.6, 4.4, 24, 18, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 12;
      group.add(beam);

      // 2. Unmistakable Gold/Star street corona wall (r = 6.5) marking drive-through zone
      const coronaWallGeo = new THREE.CylinderGeometry(6.35, 6.55, 3.1, 28, 1, true);
      const coronaWallMat = new THREE.MeshBasicMaterial({
        color: GOLD_ACCENT,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const coronaWall = new THREE.Mesh(coronaWallGeo, coronaWallMat);
      coronaWall.position.y = 1.55;
      group.add(coronaWall);

      // 3. Soft illuminated street pad inside the drive-through circle
      const padGeo = new THREE.CircleGeometry(6.1, 28);
      const padMat = new THREE.MeshBasicMaterial({
        color: GOLD_ACCENT,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.07;
      group.add(pad);

      // 4. Inner mission-colored accent ring
      const innerRingGeo = new THREE.RingGeometry(4.1, 5.15, 28);
      const innerRingMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
      innerRing.rotation.x = -Math.PI / 2;
      innerRing.position.y = 0.09;
      group.add(innerRing);

      // 5. Outer bright gold pulsing corona ring (r ~ 6.5)
      const outerRingGeo = new THREE.RingGeometry(5.85, 6.95, 32);
      const outerRingMat = new THREE.MeshBasicMaterial({
        color: GOLD_ACCENT,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
      outerRing.rotation.x = -Math.PI / 2;
      outerRing.position.y = 0.1;
      group.add(outerRing);

      // 6. Floating sunlit Gold 3D Star matching the minimap ★ pins (zero black outlines)
      const starGeo = createStarGeometry(1.85, 0.82, 0.5);
      const starMat = createMissionToonMaterial(GOLD_ACCENT, {
        emissive: GOLD_ACCENT,
        emissiveIntensity: 0.42,
        roughness: 0.28,
        metalness: 0.28,
      });
      const star = new THREE.Mesh(starGeo, starMat);
      star.position.y = 5.0;
      group.add(star);

      // 7. Tilted orbiting mission-colored halo ring around the gold star
      const haloGeo = new THREE.TorusGeometry(2.75, 0.19, 10, 28);
      const haloMat = createMissionToonMaterial(color, {
        emissive: color,
        emissiveIntensity: 0.45,
        roughness: 0.34,
        metalness: 0.16,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.y = 5.0;
      halo.rotation.x = Math.PI * 0.36;
      group.add(halo);

      this.rootGroup.add(group);
      this.beacons.push({
        mission,
        group,
        beamMat,
        coronaWallMat,
        outerRing,
        star,
        halo,
        phase: i * 1.15,
      });
    }
  }

  private buildCheckpointGate(): void {
    this.checkpointGroup.visible = false;

    const defaultColor = new THREE.Color(GOLD_HEX);

    // Tall sunlit translucent target beam visible across quarters
    const beamGeo = new THREE.CylinderGeometry(4.2, 6.6, 40, 20, 1, true);
    this.checkpointBeamMat = new THREE.MeshBasicMaterial({
      color: defaultColor,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, this.checkpointBeamMat);
    beam.position.y = 20;
    this.checkpointGroup.add(beam);

    // Bold pulsing outer ground target ring
    const ringGeo = new THREE.RingGeometry(7.6, 10.2, 32);
    this.checkpointRingMat = new THREE.MeshBasicMaterial({
      color: defaultColor,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.checkpointOuterRing = new THREE.Mesh(ringGeo, this.checkpointRingMat);
    this.checkpointOuterRing.rotation.x = -Math.PI / 2;
    this.checkpointOuterRing.position.y = 0.12;
    this.checkpointGroup.add(this.checkpointOuterRing);

    // Inner bright sunlit gold bullseye ring
    const innerRingGeo = new THREE.RingGeometry(4.4, 5.5, 28);
    this.checkpointInnerRingMat = new THREE.MeshBasicMaterial({
      color: GOLD_ACCENT,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, this.checkpointInnerRingMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.13;
    this.checkpointGroup.add(innerRing);

    // Inner translucent ground pad
    const discGeo = new THREE.CircleGeometry(7.6, 32);
    const discMat = new THREE.MeshBasicMaterial({
      color: defaultColor,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.1;
    this.checkpointGroup.add(disc);
    this.checkpointGroup.userData.discMat = discMat;

    // Smooth sunlit Grand Prix gate arch (left pylon, right pylon, top crossbar)
    this.checkpointArchMat = createMissionToonMaterial(defaultColor, {
      emissive: defaultColor,
      emissiveIntensity: 0.42,
      roughness: 0.32,
      metalness: 0.18,
    });

    const pylonGeo = new THREE.BoxGeometry(1.3, 10.0, 1.3);
    const leftPylon = new THREE.Mesh(pylonGeo, this.checkpointArchMat);
    leftPylon.position.set(-7.8, 5.0, 0);
    this.checkpointGroup.add(leftPylon);

    const rightPylon = new THREE.Mesh(pylonGeo, this.checkpointArchMat);
    rightPylon.position.set(7.8, 5.0, 0);
    this.checkpointGroup.add(rightPylon);

    const barGeo = new THREE.BoxGeometry(17.2, 1.35, 1.45);
    const topBar = new THREE.Mesh(barGeo, this.checkpointArchMat);
    topBar.position.set(0, 10.3, 0);
    this.checkpointGroup.add(topBar);

    // Floating overhead faceted gem
    const diamGeo = new THREE.OctahedronGeometry(2.1, 0);
    this.checkpointDiamond = new THREE.Mesh(diamGeo, this.checkpointArchMat);
    this.checkpointDiamond.position.set(0, 13.4, 0);
    this.checkpointDiamond.scale.set(1, 1.35, 1);
    this.checkpointGroup.add(this.checkpointDiamond);

    this.rootGroup.add(this.checkpointGroup);
  }

  private buildNextCheckpointRing(): void {
    this.nextCheckpointGroup.visible = false;
    const geo = new THREE.RingGeometry(5.5, 6.8, 28);
    this.nextCheckpointMat = new THREE.MeshBasicMaterial({
      color: 0xf7eedc,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(geo, this.nextCheckpointMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.1;
    this.nextCheckpointGroup.add(ring);
    this.rootGroup.add(this.nextCheckpointGroup);
  }

  private buildGpsArrow(): void {
    // Arrow points strictly along +Z in local space so rotation.y = atan2(dx, dz)
    this.gpsArrowMat = createMissionToonMaterial(GOLD_HEX, {
      emissive: GOLD_HEX,
      emissiveIntensity: 0.42,
      roughness: 0.3,
      metalness: 0.22,
      transparent: true,
      opacity: 0.95,
    });

    const shape = new THREE.Shape();
    shape.moveTo(0, 1.9);
    shape.lineTo(1.25, 0.25);
    shape.lineTo(0.48, 0.35);
    shape.lineTo(0.48, -1.35);
    shape.lineTo(-0.48, -1.35);
    shape.lineTo(-0.48, 0.35);
    shape.lineTo(-1.25, 0.25);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.45,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 1,
    });
    extrudeGeo.rotateX(Math.PI / 2);
    extrudeGeo.translate(0, 0.22, 0);

    const arrowMesh = new THREE.Mesh(extrudeGeo, this.gpsArrowMat);
    this.gpsArrowPivot.add(arrowMesh);

    this.gpsArrowPivot.position.set(0, 0, 2.5);
    this.gpsGroup.add(this.gpsArrowPivot);
    this.gpsGroup.visible = false;
    this.rootGroup.add(this.gpsGroup);
  }

  private selectStuntTargets(): void {
    const targetCount = this.activeMission?.stuntTargetCount ?? 3;
    let chosen: Array<{ id: string; name: string; x: number; z: number; heading: number }> = [];

    if (this.worldRamps.length > 0) {
      // Prioritize Coastal & Industrial Docks ramps (z >= 0) sorted cleanly from Docks -> Coastal
      const southRamps = this.worldRamps
        .filter((r) => r.z >= 0)
        .sort((a, b) => b.x - a.x);
      const otherRamps = this.worldRamps.filter((r) => r.z < 0);
      chosen = [...southRamps, ...otherRamps].slice(0, targetCount);
    } else {
      chosen = FALLBACK_STUNT_TARGETS.slice(0, targetCount);
    }

    this.stuntTargets = chosen.map((r) => ({
      id: r.id,
      name: r.name,
      x: r.x,
      z: r.z,
      heading: r.heading,
      cleared: this.stuntClearedIds.has(r.id),
    }));
  }

  private getNextStuntTarget(): StuntRampTarget | null {
    for (const t of this.stuntTargets) {
      if (!t.cleared) return t;
    }
    return null;
  }

  public getAllMissions(): MissionDefinition[] {
    return this.missions;
  }

  public getMissionListForUI(completedIds: string[] = []): MissionListItem[] {
    const doneSet = new Set(completedIds);
    return this.missions.map((m) => ({
      id: m.id,
      title: m.title,
      district: m.districtLabel,
      reward: m.reward,
      type: m.type,
      completed: doneSet.has(m.id),
      chapter: m.chapter,
      difficulty: m.difficulty,
    }));
  }

  public getGhostManager(): GhostManager {
    return this.ghost;
  }

  public getStageId(): StageId {
    return this.stageId;
  }

  /**
   * Switches active mission set & 3D start beacons between Stage 1 (Classic Italy)
   * and Stage 2 (Dolomites & Venice), clearing any active mission/cooldowns cleanly.
   */
  public setStage(
    stageId: StageId,
    colliders?: BoxCollider[],
    ramps?: JumpRamp[]
  ): void {
    this.clearActiveMissionState();
    this.missionCooldowns.clear();
    this.stageId = stageId;

    const source = getMissionsForStage(stageId);
    this.missions = source.map((m) => ({
      ...m,
      startPoint: { ...m.startPoint },
      checkpoints: m.checkpoints?.map((cp) => ({ ...cp })),
      safehousePoint: m.safehousePoint ? { ...m.safehousePoint } : undefined,
      rivals: m.rivals?.map((r) => ({ ...r })),
      podiumRewards: m.podiumRewards ? [...m.podiumRewards] : undefined,
      chainConfig: m.chainConfig
        ? {
            ...m.chainConfig,
            stage2Checkpoints: m.chainConfig.stage2Checkpoints.map((cp) => ({ ...cp })),
          }
        : undefined,
    }));

    if (colliders) {
      this.ensureClearOfColliders(colliders);
    }
    if (ramps) {
      this.setRamps(ramps);
    }

    // Dispose and rebuild start beacons cleanly for the new stage
    for (const b of this.beacons) {
      disposeSubtree(b.group);
      this.rootGroup.remove(b.group);
    }
    this.beacons.length = 0;
    this.buildBeacons();
    this.lastHudState = this.buildHudState(0);
  }

  public getActiveMission(): MissionDefinition | null {
    return this.activeMission;
  }

  public isActive(): boolean {
    return this.activeMission !== null;
  }

  public getHudState(): MissionHudState {
    return this.lastHudState;
  }

  /**
   * Returns the nearby mission beacon eligible for tap / [F] prompt
   * (within 36u or inside the 2.5s sticky grace window), or null.
   */
  public getPromptBeacon(): MissionHudState['nearestBeacon'] {
    if (this.activeMission) return null;
    return this.stickyBeaconTimer > 0 ? this.stickyBeacon : null;
  }

  public getMinimapBeacons(
    completedIds: string[] = []
  ): Array<{ x: number; z: number; color: string; completed: boolean }> {
    const doneSet = new Set(completedIds);
    return this.missions.map((m) => ({
      x: m.startPoint.x,
      z: m.startPoint.z,
      color: m.color,
      completed: doneSet.has(m.id),
    }));
  }

  /**
   * STRICT 1:1 PHYSICAL TARGET INVARIANT:
   * Only returns a target coordinate when there is a real, visible 3D
   * Checkpoint Arch, Stunt Ramp Target, or unlocked Safehouse Gate currently
   * standing at that exact spot!
   */
  public getActiveTarget(): { x: number; z: number; label?: string } | null {
    const m = this.activeMission;
    if (!m) return null;

    if (
      (m.type === 'courier' || m.type === 'touge' || m.type === 'turf' || m.type === 'race') &&
      m.checkpoints &&
      this.checkpointIndex < m.checkpoints.length
    ) {
      const cp = m.checkpoints[this.checkpointIndex];
      return { x: cp.x, z: cp.z, label: cp.label };
    }

    if (m.type === 'chain' && this.chainStage === 2) {
      const cps = m.chainConfig?.stage2Checkpoints ?? [];
      if (this.checkpointIndex < cps.length) {
        const cp = cps[this.checkpointIndex];
        return { x: cp.x, z: cp.z, label: cp.label };
      }
    }

    if (m.type === 'stunt') {
      const nextRamp = this.getNextStuntTarget();
      if (nextRamp) {
        return { x: nextRamp.x, z: nextRamp.z, label: nextRamp.name };
      }
    }

    if (m.type === 'getaway' && m.safehousePoint && this.lastWantedStars === 0) {
      return {
        x: m.safehousePoint.x,
        z: m.safehousePoint.z,
        label: m.safehousePoint.label ?? 'Riviera Safehouse',
      };
    }

    return null;
  }

  /**
   * Returns a minimap highlight zone ring when an area/drift mission is active
   * (e.g., Piazza Trevi coral drift ring for Trevi Fountain Showdown).
   */
  public getActiveZoneRing(): MissionZoneRing | null {
    if (!this.activeMission) return null;
    if (this.activeMission.type === 'drift') {
      return {
        x: ROUNDABOUT_CENTER.x,
        z: ROUNDABOUT_CENTER.z,
        radius: DRIFT_ZONE_RING_RADIUS,
        color: DRIFT_ZONE_COLOR,
      };
    }
    return null;
  }

  /**
   * Always exposes the Safehouse location during getaway missions (e.g., The Riviera
   * Bullion Job) so players see where the ⌂ Safehouse sits in NW Villa Quarter even
   * while Polizia are still chasing (`unlocked: wantedStars === 0`).
   */
  public getMinimapSafehouse(): MinimapSafehouse | null {
    const m = this.activeMission;
    if (!m || m.type !== 'getaway' || !m.safehousePoint) return null;
    return {
      x: m.safehousePoint.x,
      z: m.safehousePoint.z,
      unlocked: this.lastWantedStars === 0,
    };
  }

  /**
   * Exposes whether the physical 3D checkpoint/ramp/safehouse arch is currently visible
   * and where it stands (used for automated 1:1 QA invariant checks).
   */
  public getVisible3DTargetPosition(): { x: number; z: number } | null {
    if (!this.checkpointGroup.visible) return null;
    return {
      x: this.checkpointGroup.position.x,
      z: this.checkpointGroup.position.z,
    };
  }

  public startMissionById(id: string): boolean {
    const mission = this.missions.find((m) => m.id === id) ?? getMissionById(id);
    if (!mission) return false;

    this.rivals.stopRace();
    this.ghost.stop();

    this.activeMission = mission;
    this.timeRemaining = mission.timeLimit;
    this.missionElapsedSec = 0;
    this.driftEarned = 0;
    this.liveDriftPending = 0;
    this.propsSmashed = 0;
    this.checkpointIndex = 0;
    this.getawayEscaped = false;
    this.lastWantedStars = mission.initialHeatStars ?? 0;
    this.stickyBeacon = null;
    this.stickyBeaconTimer = 0;
    this.missionCooldowns.delete(mission.id);

    // Reset V2 states
    this.racePosition = 1;
    this.raceTotal = 1 + (mission.rivals?.length ?? 0);
    this.raceCountdownClock = 0;
    this.raceCountdownStep = 0;

    this.stuntTargets = [];
    this.stuntClearedIds.clear();
    this.stuntClearedCount = 0;
    this.bestStuntMeters = 0;
    this.lastStuntFeedback = '';
    this.lastStuntFeedbackTimer = 0;

    this.chainStage = 1;
    this.chainStage2HeatEscalated = false;

    // Hide start beacons while mission is active
    for (const b of this.beacons) {
      b.group.visible = false;
    }

    if (mission.type === 'race' && mission.rivals && mission.checkpoints) {
      this.rivals.startRace(
        mission.rivals,
        mission.checkpoints,
        mission.startPoint,
        this.colliders,
        0.0
      );
      this.raceCountdownStep = 3;
      this.raceCountdownClock = 0.3;
      this.callbacks.onRaceCountdown?.(3, false);
    } else if (mission.type === 'stunt') {
      this.selectStuntTargets();
    }

    // Start 12Hz ghost recording & translucent sunlit-gold ghost car playback
    const firstCp = mission.checkpoints?.[0];
    const startHeading = firstCp
      ? Math.atan2(
          firstCp.x - mission.startPoint.x,
          firstCp.z - mission.startPoint.z
        )
      : this.lastPlayerHeading;
    this.ghost.startMission(
      mission,
      mission.startPoint.x,
      mission.startPoint.z,
      startHeading
    );

    this.syncCheckpointVisuals(
      mission.startPoint.x,
      mission.startPoint.z,
      this.lastWantedStars
    );

    if (mission.initialHeatStars && mission.initialHeatStars > 0) {
      this.callbacks.onRequestHeat?.(mission.initialHeatStars, 0);
    }

    // Immediately rebuild cached HUD state so getHudState() never flashes the previous mission!
    this.lastHudState = this.buildHudState(this.lastWantedStars);

    this.callbacks.onMissionStart?.(mission);
    return true;
  }

  public tryStartNearestMission(playerX: number, playerZ: number): boolean {
    if (this.activeMission) return false;
    let best: MissionDefinition | null = null;
    let bestDist = MISSION_PROMPT_DISTANCE;
    for (const m of this.missions) {
      const d = Math.hypot(playerX - m.startPoint.x, playerZ - m.startPoint.z);
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
    if (best) {
      return this.startMissionById(best.id);
    }
    if (this.stickyBeacon && this.stickyBeaconTimer > 0) {
      return this.startMissionById(this.stickyBeacon.id);
    }
    return false;
  }

  public cancelMission(): void {
    if (!this.activeMission) return;
    const failed = this.activeMission;
    this.clearActiveMissionState(failed.id);
    this.callbacks.onMissionFail?.(failed, 'Mission cancelled', true);
  }

  public notifyDriftBanked(amount: number): void {
    if (!this.activeMission || amount <= 0) return;
    if (
      this.activeMission.type === 'drift' ||
      this.activeMission.type === 'touge' ||
      (this.activeMission.type === 'chain' && this.chainStage === 3)
    ) {
      this.driftEarned += amount;
    }
  }

  public notifyPropsSmashed(count: number): void {
    if (!this.activeMission || count <= 0) return;
    if (
      this.activeMission.type === 'smash' ||
      (this.activeMission.type === 'chain' && this.chainStage === 1)
    ) {
      this.propsSmashed += count;
    }
  }

  /**
   * Notifies MissionManager when the player lands a jump ramp for `stunt` missions.
   */
  public notifyJumpLanded(rampId: string | null, meters: number): void {
    if (!this.activeMission || this.activeMission.type !== 'stunt') return;
    const m = this.activeMission;
    const minMeters = m.stuntMinMeters ?? 16;
    const targetCount = m.stuntTargetCount ?? 3;
    const roundedMeters = Math.round(meters);

    if (meters < minMeters) {
      if (roundedMeters >= 5) {
        this.lastStuntFeedback = `Short jump (${roundedMeters}m) — need ${minMeters}m+!`;
        this.lastStuntFeedbackTimer = 2.8;
      }
      return;
    }

    // Prevent double-counting the exact same ramp twice
    if (rampId && this.stuntClearedIds.has(rampId)) {
      this.lastStuntFeedback = `Already cleared! Hit another glowing ramp (${this.stuntClearedCount}/${targetCount})`;
      this.lastStuntFeedbackTimer = 2.8;
      return;
    }

    let matchedName: string | undefined;
    let markedTarget = false;

    if (rampId) {
      this.stuntClearedIds.add(rampId);
      const found = this.stuntTargets.find((t) => t.id === rampId && !t.cleared);
      if (found) {
        found.cleared = true;
        matchedName = found.name;
        markedTarget = true;
      }
    }

    // If player landed a 16m+ jump on any other valid city ramp, still count it cleanly!
    if (!markedTarget) {
      const next = this.getNextStuntTarget();
      if (next) {
        next.cleared = true;
        matchedName = next.name;
      }
    }

    this.stuntClearedCount++;
    if (roundedMeters > this.bestStuntMeters) {
      this.bestStuntMeters = roundedMeters;
    }

    this.lastStuntFeedback = `LANDED ${roundedMeters}m JUMP! (${this.stuntClearedCount}/${targetCount})`;
    this.lastStuntFeedbackTimer = 3.5;

    this.callbacks.onStuntCleared?.(
      m,
      this.stuntClearedCount,
      targetCount,
      roundedMeters,
      matchedName
    );

    if (this.stuntClearedCount >= targetCount) {
      this.completeActiveMission();
      return;
    }

    this.syncCheckpointVisuals(0, 0, this.lastWantedStars);
    this.lastHudState = this.buildHudState(this.lastWantedStars);
  }

  public notifyBusted(): void {
    if (!this.activeMission) return;
    const failed = this.activeMission;
    this.clearActiveMissionState(failed.id);
    this.callbacks.onMissionFail?.(failed, 'BUSTED by Polizia!', false);
  }

  private clearActiveMissionState(endedMissionId?: string): void {
    if (endedMissionId) {
      this.missionCooldowns.set(endedMissionId, PER_MISSION_COOLDOWN_SEC);
    }
    this.rivals.stopRace();
    this.ghost.stop();
    this.activeMission = null;
    this.timeRemaining = 0;
    this.missionElapsedSec = 0;
    this.driftEarned = 0;
    this.liveDriftPending = 0;
    this.propsSmashed = 0;
    this.checkpointIndex = 0;
    this.getawayEscaped = false;
    this.lastWantedStars = 0;
    this.racePosition = 1;
    this.raceTotal = 1;
    this.raceCountdownClock = 0;
    this.raceCountdownStep = 0;
    this.stuntTargets = [];
    this.stuntClearedIds.clear();
    this.stuntClearedCount = 0;
    this.bestStuntMeters = 0;
    this.lastStuntFeedback = '';
    this.lastStuntFeedbackTimer = 0;
    this.chainStage = 1;
    this.chainStage2HeatEscalated = false;
    this.stickyBeacon = null;
    this.stickyBeaconTimer = 0;

    this.checkpointGroup.visible = false;
    this.nextCheckpointGroup.visible = false;

    for (const b of this.beacons) {
      b.group.visible = true;
    }

    // Immediately reset cached HUD state so getHudState() reflects active: false right away!
    this.lastHudState = this.buildHudState(0);
  }

  private setCheckpointTint(hexColor: string): void {
    if (this.lastCheckpointTint === hexColor) return;
    this.lastCheckpointTint = hexColor;
    this.checkpointBeamMat.color.set(hexColor);
    this.checkpointRingMat.color.set(hexColor);
    this.checkpointArchMat.color.set(hexColor);
    this.checkpointArchMat.emissive.set(hexColor);
    const discMat = this.checkpointGroup.userData.discMat as
      | THREE.MeshBasicMaterial
      | undefined;
    if (discMat) discMat.color.set(hexColor);
  }

  private syncCheckpointVisuals(
    fromX: number,
    fromZ: number,
    wantedStars: number
  ): void {
    const m = this.activeMission;
    if (!m) {
      this.checkpointGroup.visible = false;
      this.nextCheckpointGroup.visible = false;
      return;
    }

    // Standard checkpoint / race missions
    if (
      (m.type === 'courier' || m.type === 'touge' || m.type === 'turf' || m.type === 'race') &&
      m.checkpoints &&
      this.checkpointIndex < m.checkpoints.length
    ) {
      const cp = m.checkpoints[this.checkpointIndex];
      this.checkpointGroup.visible = true;
      this.checkpointGroup.position.set(cp.x, 0, cp.z);

      const dx = cp.x - fromX;
      const dz = cp.z - fromZ;
      if (dx * dx + dz * dz > 1) {
        this.checkpointGroup.rotation.y = Math.atan2(dx, dz);
      }
      this.setCheckpointTint(GOLD_HEX);

      if (this.checkpointIndex + 1 < m.checkpoints.length) {
        const nextCp = m.checkpoints[this.checkpointIndex + 1];
        this.nextCheckpointGroup.visible = true;
        this.nextCheckpointGroup.position.set(nextCp.x, 0, nextCp.z);
        this.nextCheckpointMat.color.set(GOLD_HEX);
      } else {
        this.nextCheckpointGroup.visible = false;
      }
      return;
    }

    // Chain Stage 2 checkpoints (unified sunlit Riviera Gold arches)
    if (m.type === 'chain' && this.chainStage === 2) {
      const cps = m.chainConfig?.stage2Checkpoints ?? [];
      if (this.checkpointIndex < cps.length) {
        const cp = cps[this.checkpointIndex];
        this.checkpointGroup.visible = true;
        this.checkpointGroup.position.set(cp.x, 0, cp.z);
        const dx = cp.x - fromX;
        const dz = cp.z - fromZ;
        if (dx * dx + dz * dz > 1) {
          this.checkpointGroup.rotation.y = Math.atan2(dx, dz);
        }
        this.setCheckpointTint(GOLD_HEX);
        if (this.checkpointIndex + 1 < cps.length) {
          const nextCp = cps[this.checkpointIndex + 1];
          this.nextCheckpointGroup.visible = true;
          this.nextCheckpointGroup.position.set(nextCp.x, 0, nextCp.z);
          this.nextCheckpointMat.color.set(GOLD_HEX);
        } else {
          this.nextCheckpointGroup.visible = false;
        }
        return;
      }
    }

    // Stunt mission: place glowing sunlit gold arch right over the next uncompleted jump ramp!
    if (m.type === 'stunt') {
      const nextRamp = this.getNextStuntTarget();
      if (nextRamp) {
        this.checkpointGroup.visible = true;
        this.checkpointGroup.position.set(nextRamp.x, 0, nextRamp.z);
        this.checkpointGroup.rotation.y = nextRamp.heading;
        this.setCheckpointTint(GOLD_HEX);
        this.nextCheckpointGroup.visible = false;
        return;
      }
    }

    // Getaway safehouse (ONLY when wantedStars === 0!)
    if (m.type === 'getaway' && m.safehousePoint && wantedStars === 0) {
      const sp = m.safehousePoint;
      this.checkpointGroup.visible = true;
      this.checkpointGroup.position.set(sp.x, 0, sp.z);
      this.checkpointGroup.rotation.y = 0;
      this.setCheckpointTint(SAFEHOUSE_HEX);
      this.nextCheckpointGroup.visible = false;
      return;
    }

    // Drift, Smash, Chain Stage 1 & 3, post-gate Touge, or Getaway while wanted -> NO 3D arch
    this.checkpointGroup.visible = false;
    this.nextCheckpointGroup.visible = false;
  }

  public update(dt: number, input: MissionUpdateInput): MissionHudState {
    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    this.elapsed += clampedDt;

    // Tick per-mission retrigger cooldowns
    if (this.missionCooldowns.size > 0) {
      for (const [id, remaining] of this.missionCooldowns) {
        const next = remaining - clampedDt;
        if (next <= 0) {
          this.missionCooldowns.delete(id);
        } else {
          this.missionCooldowns.set(id, next);
        }
      }
    }

    // Apply per-frame incremental progress if supplied in input
    if (input.bankedDriftCash && input.bankedDriftCash > 0) {
      this.notifyDriftBanked(input.bankedDriftCash);
    }
    this.liveDriftPending = Math.max(0, Math.round(input.liveDriftPending ?? 0));
    if (input.smashedCount && input.smashedCount > 0) {
      this.notifyPropsSmashed(input.smashedCount);
    }
    if (input.jumpLanded) {
      this.notifyJumpLanded(input.jumpLanded.rampId, input.jumpLanded.meters);
    }
    if (input.busted && this.activeMission) {
      this.notifyBusted();
    }

    // Free roam: animate street beacons & check drive-through / prompt triggers
    let globalNearest: MissionDefinition | null = null;
    let globalNearestDist = Infinity;
    let startedThisFrame = false;

    if (!this.activeMission) {
      this.animateBeacons(clampedDt, input.completedIds);

      for (const m of this.missions) {
        const d = Math.hypot(
          input.playerX - m.startPoint.x,
          input.playerZ - m.startPoint.z
        );
        if (d < globalNearestDist) {
          globalNearestDist = d;
          globalNearest = m;
        }
      }

      this.handleFreeRoamBeaconTriggers(
        clampedDt,
        input,
        globalNearest,
        globalNearestDist
      );
      if (this.activeMission) {
        startedThisFrame = true;
      }
    }

    const effectiveWantedStars =
      startedThisFrame && this.activeMission?.initialHeatStars
        ? Math.max(input.wantedStars, this.activeMission.initialHeatStars)
        : input.wantedStars;
    this.lastWantedStars = effectiveWantedStars;

    // Active mission tick (skip the exact frame a mission just started via trigger)
    if (this.activeMission && !startedThisFrame) {
      this.updateActiveMission(clampedDt, input);
    }

    // Build HUD state & sync 3D GPS arrow cleanly
    const hudState = this.buildHudState(effectiveWantedStars);
    this.updateGpsArrow(
      clampedDt,
      input.playerX,
      input.playerZ,
      hudState.targetPoint ?? null,
      globalNearest,
      globalNearestDist,
      effectiveWantedStars
    );

    this.lastHudState = hudState;
    return hudState;
  }

  private animateBeacons(dt: number, completedIds?: string[]): void {
    for (const b of this.beacons) {
      b.group.visible = true;
      const t = this.elapsed * 2.5 + b.phase;
      b.star.rotation.y += dt * 1.9;
      b.star.position.y = 5.0 + Math.sin(t) * 0.55;
      b.halo.rotation.z += dt * 1.5;
      b.halo.position.y = b.star.position.y;

      const pulse = 1 + Math.sin(t * 1.4) * 0.1;
      b.outerRing.scale.set(pulse, pulse, 1);

      const isDone = completedIds ? completedIds.includes(b.mission.id) : false;
      const onCooldown = this.missionCooldowns.has(b.mission.id);
      b.beamMat.opacity =
        (onCooldown ? 0.1 : isDone ? 0.18 : 0.28) + Math.sin(t) * 0.05;
      b.coronaWallMat.opacity =
        (onCooldown ? 0.14 : 0.34) + Math.sin(t * 1.4) * 0.08;
    }
  }

  private handleFreeRoamBeaconTriggers(
    dt: number,
    input: MissionUpdateInput,
    nearest: MissionDefinition | null,
    nearestDist: number
  ): void {
    if (!nearest) {
      this.stickyBeacon = null;
      this.stickyBeaconTimer = 0;
      return;
    }

    // Update 36u prompt + 2.5s sticky grace window
    if (nearestDist < MISSION_PROMPT_DISTANCE) {
      this.stickyBeacon = {
        id: nearest.id,
        title: nearest.title,
        reward: nearest.reward,
        dist: nearestDist,
        x: nearest.startPoint.x,
        z: nearest.startPoint.z,
      };
      this.stickyBeaconTimer = STICKY_PROMPT_GRACE_SEC;
    } else if (this.stickyBeaconTimer > 0 && this.stickyBeacon) {
      this.stickyBeaconTimer = Math.max(0, this.stickyBeaconTimer - dt);
      if (this.stickyBeaconTimer <= 0) {
        this.stickyBeacon = null;
      } else {
        this.stickyBeacon = {
          ...this.stickyBeacon,
          dist: Math.hypot(
            input.playerX - this.stickyBeacon.x,
            input.playerZ - this.stickyBeacon.z
          ),
        };
      }
    }

    // Explicit F-key / button interact starts nearby or sticky mission immediately
    if (input.interactPressed && this.stickyBeacon && this.stickyBeaconTimer > 0) {
      this.startMissionById(this.stickyBeacon.id);
      return;
    }

    // Effortless GTA-corona drive-through start (dist < 13.5 at ANY speed!)
    const autoStart = input.autoStartOnDriveThrough ?? true;
    const onCooldown = this.missionCooldowns.has(nearest.id);
    if (
      autoStart &&
      !onCooldown &&
      nearestDist < MISSION_DRIVE_THROUGH_DISTANCE
    ) {
      this.startMissionById(nearest.id);
    }
  }

  private updateActiveMission(dt: number, input: MissionUpdateInput): void {
    const m = this.activeMission;
    if (!m) return;

    // Animate active checkpoint gate
    if (this.checkpointGroup.visible) {
      this.checkpointDiamond.rotation.y += dt * 2.4;
      this.checkpointDiamond.position.y =
        13.4 + Math.sin(this.elapsed * 3.2) * 0.6;
      const ringPulse = 1 + Math.sin(this.elapsed * 4.0) * 0.1;
      this.checkpointOuterRing.scale.set(ringPulse, ringPulse, 1);
    }

    if (this.lastStuntFeedbackTimer > 0) {
      this.lastStuntFeedbackTimer = Math.max(0, this.lastStuntFeedbackTimer - dt);
      if (this.lastStuntFeedbackTimer <= 0) {
        this.lastStuntFeedback = '';
      }
    }

    // Track elapsed time & decrement countdown (ALWAYS check win BEFORE timeout!)
    this.lastPlayerX = input.playerX;
    this.lastPlayerZ = input.playerZ;
    this.lastPlayerHeading = input.playerHeading;
    this.missionElapsedSec += dt;
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    const effectiveDrift = this.driftEarned + this.liveDriftPending;

    // Step 12Hz ghost recorder, translucent gold Ghost Car playback, and live split delta
    this.ghost.update(
      dt,
      this.missionElapsedSec,
      input.playerX,
      input.playerZ,
      input.playerHeading,
      this.checkpointIndex
    );

    switch (m.type) {
      case 'drift': {
        const target = m.driftTarget ?? 1200;
        if (effectiveDrift >= target) {
          this.completeActiveMission();
          return;
        }
        break;
      }

      case 'smash': {
        const target = m.smashTarget ?? 15;
        if (this.propsSmashed >= target) {
          this.completeActiveMission();
          return;
        }
        break;
      }

      case 'courier':
      case 'turf': {
        const cps = m.checkpoints ?? [];
        if (this.checkpointIndex < cps.length) {
          const cp = cps[this.checkpointIndex];
          const radius = cp.radius ?? 15;
          const dist = Math.hypot(input.playerX - cp.x, input.playerZ - cp.z);
          if (dist <= radius) {
            const hitIdx = this.checkpointIndex;
            this.checkpointIndex++;
            this.ghost.notifyCheckpoint(hitIdx, this.missionElapsedSec);
            this.callbacks.onCheckpointHit?.(m, hitIdx, cps.length, cp);
            if (this.checkpointIndex >= cps.length) {
              this.completeActiveMission();
              return;
            }
            this.syncCheckpointVisuals(
              input.playerX,
              input.playerZ,
              input.wantedStars
            );
          }
        }
        break;
      }

      case 'touge': {
        const cps = m.checkpoints ?? [];
        const driftGoal = m.driftTarget ?? 600;
        if (this.checkpointIndex < cps.length) {
          const cp = cps[this.checkpointIndex];
          const radius = cp.radius ?? 15;
          const dist = Math.hypot(input.playerX - cp.x, input.playerZ - cp.z);
          if (dist <= radius) {
            const hitIdx = this.checkpointIndex;
            this.checkpointIndex++;
            this.ghost.notifyCheckpoint(hitIdx, this.missionElapsedSec);
            this.callbacks.onCheckpointHit?.(m, hitIdx, cps.length, cp);
            this.syncCheckpointVisuals(
              input.playerX,
              input.playerZ,
              input.wantedStars
            );
          }
        }
        if (
          this.checkpointIndex >= cps.length &&
          effectiveDrift >= driftGoal
        ) {
          this.completeActiveMission();
          return;
        }
        break;
      }

      case 'getaway': {
        const sp = m.safehousePoint;
        if (!sp) break;
        const heatClear = input.wantedStars === 0;
        if (heatClear) {
          this.getawayEscaped = true;
        }
        if (heatClear !== this.checkpointGroup.visible) {
          this.syncCheckpointVisuals(
            input.playerX,
            input.playerZ,
            input.wantedStars
          );
        }

        if (heatClear) {
          const radius = sp.radius ?? 18;
          const dist = Math.hypot(input.playerX - sp.x, input.playerZ - sp.z);
          if (dist <= radius) {
            this.completeActiveMission();
            return;
          }
        }
        break;
      }

      case 'race': {
        // Snappy 3-2-1-GO countdown audio cues during the 0.9s launch hold
        if (this.raceCountdownStep > 0) {
          this.raceCountdownClock -= dt;
          if (this.raceCountdownClock <= 0) {
            this.raceCountdownStep--;
            if (this.raceCountdownStep > 0) {
              this.raceCountdownClock = 0.3;
              this.callbacks.onRaceCountdown?.(this.raceCountdownStep, false);
            } else {
              this.callbacks.onRaceCountdown?.(0, true);
            }
          }
        }

        const cps = m.checkpoints ?? [];
        // Step AI rivals & compute live player position
        const rivalRes = this.rivals.update(
          dt,
          {
            x: input.playerX,
            z: input.playerZ,
            vx: input.playerVx ?? 0,
            vz: input.playerVz ?? 0,
            checkpointIndex: this.checkpointIndex,
            finished: false,
            finishOrder: 0,
          },
          this.colliders
        );
        this.racePosition = rivalRes.playerPosition;
        this.raceTotal = rivalRes.totalRacers;

        // Check player checkpoint arrival
        if (this.checkpointIndex < cps.length) {
          const cp = cps[this.checkpointIndex];
          const radius = cp.radius ?? 16;
          const dist = Math.hypot(input.playerX - cp.x, input.playerZ - cp.z);
          if (dist <= radius) {
            const hitIdx = this.checkpointIndex;
            this.checkpointIndex++;
            this.ghost.notifyCheckpoint(hitIdx, this.missionElapsedSec);
            this.callbacks.onCheckpointHit?.(m, hitIdx, cps.length, cp);

            if (this.checkpointIndex >= cps.length) {
              const finalPos = this.rivals.claimPlayerFinishOrder();
              this.racePosition = finalPos;
              const podium = m.podiumRewards ?? [m.reward];
              if (finalPos <= podium.length) {
                this.completeActiveMission(podium[finalPos - 1], finalPos);
              } else {
                const failed = m;
                const failReason =
                  this.raceTotal === 2
                    ? `Finished 2nd — ${m.rivals?.[0]?.name ?? 'Rival'} beat you to the finish!`
                    : `Finished ${formatOrdinal(finalPos)} — Top ${podium.length} required!`;
                this.clearActiveMissionState(failed.id);
                this.callbacks.onMissionFail?.(failed, failReason, false);
              }
              return;
            }

            this.syncCheckpointVisuals(
              input.playerX,
              input.playerZ,
              input.wantedStars
            );
          }
        }
        break;
      }

      case 'stunt': {
        const targetCount = m.stuntTargetCount ?? 3;
        if (this.stuntClearedCount >= targetCount) {
          this.completeActiveMission();
          return;
        }
        break;
      }

      case 'chain': {
        const cfg = m.chainConfig;
        if (!cfg) break;

        if (this.chainStage === 1) {
          if (this.propsSmashed >= cfg.stage1SmashTarget) {
            this.chainStage = 2;
            this.checkpointIndex = 0;
            this.callbacks.onRequestHeat?.(cfg.stage1HeatStars, 0);
            this.syncCheckpointVisuals(
              input.playerX,
              input.playerZ,
              cfg.stage1HeatStars
            );
            this.callbacks.onStageAdvance?.(
              m,
              2,
              3,
              'STAGE 2/3 — HIT 3 GOLD GATES!'
            );
          }
        } else if (this.chainStage === 2) {
          const cps = cfg.stage2Checkpoints;
          if (this.checkpointIndex < cps.length) {
            const cp = cps[this.checkpointIndex];
            const radius = cp.radius ?? 16;
            const dist = Math.hypot(input.playerX - cp.x, input.playerZ - cp.z);
            if (dist <= radius) {
              const hitIdx = this.checkpointIndex;
              this.checkpointIndex++;
              this.callbacks.onCheckpointHit?.(m, hitIdx, cps.length, cp);

              // Escalate to 3-star pursuit on Gate 1!
              if (!this.chainStage2HeatEscalated && cfg.stage2HeatStars > cfg.stage1HeatStars) {
                this.chainStage2HeatEscalated = true;
                this.callbacks.onRequestHeat?.(cfg.stage2HeatStars, 0);
              }

              if (this.checkpointIndex >= cps.length) {
                this.chainStage = 3;
                this.driftEarned = 0;
                this.syncCheckpointVisuals(
                  input.playerX,
                  input.playerZ,
                  input.wantedStars
                );
                this.callbacks.onStageAdvance?.(
                  m,
                  3,
                  3,
                  `STAGE 3/3 — LOSE POLIZIA & DRIFT $${cfg.stage3DriftTarget}!`
                );
              } else {
                this.syncCheckpointVisuals(
                  input.playerX,
                  input.playerZ,
                  input.wantedStars
                );
              }
            }
          }
        } else if (this.chainStage === 3) {
          const heatClear = input.wantedStars === 0;
          if (heatClear && effectiveDrift >= cfg.stage3DriftTarget) {
            this.completeActiveMission();
            return;
          }
        }
        break;
      }
    }

    // Only fail on timeout if the objective wasn't completed on this frame!
    if (this.activeMission && this.timeRemaining <= 0) {
      const failed = this.activeMission;
      this.clearActiveMissionState(failed.id);
      this.callbacks.onMissionFail?.(failed, "Time's up!", false);
    }
  }

  private completeActiveMission(rewardOverride?: number, racePosOverride?: number): void {
    const m = this.activeMission;
    if (!m) return;
    const reward = rewardOverride ?? m.reward;
    const remaining = this.timeRemaining;
    const elapsedSec = Number(this.missionElapsedSec.toFixed(2));
    const effectiveDrift = Math.round(this.driftEarned + this.liveDriftPending);

    let scoreMetric: number | undefined;
    if (m.type === 'drift' || m.type === 'touge') {
      scoreMetric = effectiveDrift;
    } else if (m.type === 'smash') {
      scoreMetric = this.propsSmashed;
    } else if (m.type === 'stunt') {
      scoreMetric = this.bestStuntMeters;
    }

    const { savedNewGhost } = this.ghost.finishMission(
      elapsedSec,
      this.lastPlayerX,
      this.lastPlayerZ,
      this.lastPlayerHeading
    );
    const medal = computeAnyMissionMedalTier(m.id, elapsedSec, scoreMetric);

    const meta: MissionCompleteMeta = {
      elapsedSec,
      scoreMetric,
      racePosition: m.type === 'race' ? (racePosOverride ?? this.racePosition) : undefined,
      raceTotal: m.type === 'race' ? this.raceTotal : undefined,
      medal,
      savedNewGhost,
    };

    this.clearActiveMissionState(m.id);
    this.callbacks.onMissionComplete?.(m, reward, remaining, meta);
  }

  private buildHudState(wantedStars: number): MissionHudState {
    if (!this.activeMission) {
      return {
        active: false,
        targetPoint: null,
        targetKind: null,
        nearestBeacon: this.stickyBeaconTimer > 0 ? this.stickyBeacon : null,
      };
    }

    const m = this.activeMission;
    const effectiveDrift = this.driftEarned + this.liveDriftPending;
    let subtitle = m.subtitle;
    let progressText = '';
    let progressRatio = 0;
    let targetPoint: { x: number; z: number } | null = null;
    let targetKind: MissionHudState['targetKind'] = null;
    let racePosition: number | undefined;
    let raceTotal: number | undefined;
    let stageText: string | undefined;
    let suppressSplit = false;

    switch (m.type) {
      case 'drift': {
        const goal = m.driftTarget ?? 1200;
        const cur = Math.min(goal, Math.round(effectiveDrift));
        progressText =
          this.liveDriftPending > 0
            ? `Drift: $${cur.toLocaleString()} / $${goal.toLocaleString()} (sliding +$${this.liveDriftPending.toLocaleString()}!)`
            : `Drift: $${cur.toLocaleString()} / $${goal.toLocaleString()}`;
        progressRatio = Math.min(1, effectiveDrift / Math.max(1, goal));
        targetPoint = null;
        targetKind = 'drift-zone';
        break;
      }

      case 'smash': {
        const goal = m.smashTarget ?? 15;
        const cur = Math.min(goal, this.propsSmashed);
        progressText = `Smash ${cur} / ${goal} hay bales, cones & crates!`;
        progressRatio = Math.min(1, cur / Math.max(1, goal));
        targetPoint = null;
        targetKind = null;
        break;
      }

      case 'courier':
      case 'turf': {
        const cps = m.checkpoints ?? [];
        const total = Math.max(1, cps.length);
        const cp = cps[this.checkpointIndex];
        const label = cp?.label ? ` · ${cp.label}` : '';
        const unitLabel = m.type === 'turf' ? 'Drops' : 'Deliveries';
        progressText = `${unitLabel}: ${this.checkpointIndex} / ${total}${label}`;
        progressRatio = Math.min(1, this.checkpointIndex / total);
        if (cp) {
          targetPoint = { x: cp.x, z: cp.z };
          targetKind = 'checkpoint';
        }
        break;
      }

      case 'touge': {
        const cps = m.checkpoints ?? [];
        const total = Math.max(1, cps.length);
        const driftGoal = m.driftTarget ?? 600;
        const driftCur = Math.min(driftGoal, Math.round(effectiveDrift));
        const cp = cps[this.checkpointIndex];
        const slideTag =
          this.liveDriftPending > 0
            ? ` (sliding +$${this.liveDriftPending.toLocaleString()}!)`
            : '';

        if (this.checkpointIndex >= cps.length && effectiveDrift < driftGoal) {
          subtitle = `All ${total}/${total} arches cleared! Hold DRIFT + steer to finish!`;
          progressText = `Gates clear! Drift $${driftCur.toLocaleString()} / $${driftGoal.toLocaleString()}${slideTag}`;
          targetPoint = null;
          targetKind = 'drift-zone';
          suppressSplit = true;
        } else {
          if (effectiveDrift >= driftGoal) {
            subtitle = `Drift $${driftGoal} ✓! Hit remaining gold arches (${this.checkpointIndex}/${total})!`;
          }
          progressText = `Gates ${this.checkpointIndex}/${total} · Drift $${driftCur}/$${driftGoal}${slideTag}`;
          if (cp) {
            targetPoint = { x: cp.x, z: cp.z };
            targetKind = 'checkpoint';
          }
        }
        const cpRatio = this.checkpointIndex / total;
        const driftRatio = Math.min(1, effectiveDrift / Math.max(1, driftGoal));
        progressRatio = Math.min(1, cpRatio * 0.6 + driftRatio * 0.4);
        break;
      }

      case 'getaway': {
        const sp = m.safehousePoint;
        if (wantedStars > 0) {
          subtitle = 'Shake the Polizia first to unlock ⌂ Safehouse!';
          progressText = `OUTRUN POLIZIA (${wantedStars}★) · Safehouse locked (⌂ on map)`;
          progressRatio = 0.25;
          targetPoint = null;
          targetKind = null;
        } else {
          subtitle = 'Polizia lost! Sprint to the glowing ⌂ Safehouse!';
          progressText = 'SAFEHOUSE UNLOCKED! Drive to ⌂ in Villa Quarter!';
          progressRatio = 0.72;
          if (sp) {
            targetPoint = { x: sp.x, z: sp.z };
            targetKind = 'safehouse';
          }
        }
        break;
      }

      case 'race': {
        const cps = m.checkpoints ?? [];
        const total = Math.max(1, cps.length);
        const cp = cps[this.checkpointIndex];
        const label = cp?.label ? ` · ${cp.label}` : '';
        racePosition = this.racePosition;
        raceTotal = this.raceTotal;
        progressText = `Gate ${this.checkpointIndex} / ${total} · ${formatOrdinal(this.racePosition)} / ${this.raceTotal}${label}`;
        progressRatio = Math.min(1, this.checkpointIndex / total);
        if (cp) {
          targetPoint = { x: cp.x, z: cp.z };
          targetKind = 'checkpoint';
        }
        break;
      }

      case 'stunt': {
        const targetCount = m.stuntTargetCount ?? 3;
        const minMeters = m.stuntMinMeters ?? 16;
        const nextRamp = this.getNextStuntTarget();
        progressRatio = Math.min(1, this.stuntClearedCount / Math.max(1, targetCount));
        if (this.lastStuntFeedback) {
          progressText = this.lastStuntFeedback;
        } else {
          const rampTag = nextRamp ? ` · ${nextRamp.name}` : '';
          progressText = `Jumps: ${this.stuntClearedCount}/${targetCount} (${minMeters}m+)${rampTag}`;
        }
        if (nextRamp) {
          targetPoint = { x: nextRamp.x, z: nextRamp.z };
          targetKind = 'checkpoint';
        }
        break;
      }

      case 'chain': {
        const cfg = m.chainConfig;
        stageText = `STAGE ${this.chainStage}/3`;
        if (!cfg) break;

        if (this.chainStage === 1) {
          const cur = Math.min(cfg.stage1SmashTarget, this.propsSmashed);
          subtitle = `Smash ${cfg.stage1SmashTarget} hay bales, cones & crates!`;
          progressText = `Props Smashed: ${cur} / ${cfg.stage1SmashTarget}`;
          progressRatio = (cur / Math.max(1, cfg.stage1SmashTarget)) * 0.33;
          targetPoint = null;
          targetKind = null;
        } else if (this.chainStage === 2) {
          const cps = cfg.stage2Checkpoints;
          const total = Math.max(1, cps.length);
          const cp = cps[this.checkpointIndex];
          const label = cp?.label ? ` · ${cp.label}` : '';
          subtitle = `Blaze through ${total} gold gates under Polizia pursuit!`;
          progressText = `Gates: ${this.checkpointIndex} / ${total}${label}`;
          progressRatio = 0.33 + (this.checkpointIndex / total) * 0.34;
          if (cp) {
            targetPoint = { x: cp.x, z: cp.z };
            targetKind = 'checkpoint';
          }
        } else {
          const goal = cfg.stage3DriftTarget;
          const cur = Math.min(goal, Math.round(effectiveDrift));
          const slideTag =
            this.liveDriftPending > 0
              ? ` (+$${this.liveDriftPending.toLocaleString()}!)`
              : '';
          if (wantedStars > 0 && effectiveDrift < goal) {
            subtitle = `Lose Polizia & drift $${goal} to seal the job!`;
            progressText = `Lose Polizia (${wantedStars}★) · Drift $${cur}/$${goal}${slideTag}`;
          } else if (wantedStars === 0) {
            subtitle = `Heat clear! Hold DRIFT + steer to hit $${goal}!`;
            progressText = `Drift: $${cur} / $${goal}${slideTag}`;
          } else {
            subtitle = 'Drift done! Lose the Polizia to finish!';
            progressText = `Drift $${goal} ✓ · Outrun Polizia (${wantedStars}★)!`;
          }
          const driftFrac = Math.min(1, effectiveDrift / Math.max(1, goal));
          const heatFrac = wantedStars === 0 ? 1 : 0;
          progressRatio = 0.67 + (driftFrac * 0.5 + heatFrac * 0.5) * 0.33;
          targetPoint = null;
          targetKind = wantedStars === 0 ? 'drift-zone' : null;
        }
        break;
      }
    }

    return {
      active: true,
      id: m.id,
      title: m.title,
      subtitle,
      fixerQuote: m.fixerQuote,
      type: m.type,
      progressText,
      progressRatio,
      timeRemaining: this.timeRemaining,
      reward: m.reward,
      targetPoint,
      targetKind,
      racePosition,
      raceTotal,
      stageText,
      splitDeltaSec: suppressSplit ? null : this.ghost.getSplitDeltaSec(),
      chapterNumber: m.chapter,
      difficulty: m.difficulty,
      ghostActive: this.ghost.isGhostActive(),
      nearestBeacon: null,
    };
  }

  private updateGpsArrow(
    dt: number,
    playerX: number,
    playerZ: number,
    physicalTarget: { x: number; z: number } | null,
    globalNearest: MissionDefinition | null,
    globalNearestDist: number,
    wantedStars: number
  ): void {
    let targetX: number | null = null;
    let targetZ: number | null = null;
    let isFreeRoamHint = false;
    let arrowColor = GOLD_HEX;

    if (this.activeMission) {
      if (physicalTarget) {
        // Real, visible 3D Gold Checkpoint/Ramp Arch or unlocked Turquoise Safehouse Gate
        targetX = physicalTarget.x;
        targetZ = physicalTarget.z;
        arrowColor =
          this.activeMission.type === 'getaway' && wantedStars === 0
            ? SAFEHOUSE_HEX
            : GOLD_HEX;
      } else if (this.activeMission.type === 'drift') {
        // Guide player back toward the coral Trevi Fountain ring ONLY if far away (>95u)
        const dxC = playerX - ROUNDABOUT_CENTER.x;
        const dzC = playerZ - ROUNDABOUT_CENTER.z;
        const distC = Math.hypot(dxC, dzC);
        if (distC > DRIFT_ARROW_HIDE_RADIUS) {
          targetX = ROUNDABOUT_CENTER.x + (dxC / distC) * 48;
          targetZ = ROUNDABOUT_CENTER.z + (dzC / distC) * 48;
          arrowColor = DRIFT_ZONE_COLOR;
        }
      }
      // Smash, Getaway while wanted, Chain Stage 1 & 3, and Drift inside Piazza Trevi -> arrow hidden!
    } else if (globalNearest && globalNearestDist > 22) {
      targetX = globalNearest.startPoint.x;
      targetZ = globalNearest.startPoint.z;
      arrowColor = GOLD_HEX;
      isFreeRoamHint = true;
    }

    if (targetX === null || targetZ === null) {
      this.gpsGroup.visible = false;
      return;
    }

    const dx = targetX - playerX;
    const dz = targetZ - playerZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 6) {
      this.gpsGroup.visible = false;
      return;
    }

    this.gpsGroup.visible = true;
    const bob = Math.sin(this.elapsed * 4.2) * 0.28;
    this.gpsGroup.position.set(playerX, 4.7 + bob, playerZ);

    const desiredAngle = Math.atan2(dx, dz);
    if (!this.arrowInitialized) {
      this.currentArrowAngle = desiredAngle;
      this.arrowInitialized = true;
    } else {
      this.currentArrowAngle = lerpAngle(
        this.currentArrowAngle,
        desiredAngle,
        Math.min(1, dt * 10)
      );
    }
    this.gpsGroup.rotation.y = this.currentArrowAngle;

    this.gpsArrowMat.color.set(arrowColor);
    this.gpsArrowMat.emissive.set(arrowColor);
    if (isFreeRoamHint) {
      this.gpsArrowMat.opacity = 0.58;
      this.gpsArrowPivot.scale.setScalar(0.64);
    } else {
      this.gpsArrowMat.opacity = 0.96;
      const pulse = 0.96 + Math.sin(this.elapsed * 5.2) * 0.08;
      this.gpsArrowPivot.scale.setScalar(pulse);
    }
  }

  public dispose(): void {
    this.rivals.dispose();
    this.ghost.dispose();
    disposeSubtree(this.rootGroup);
    this.scene.remove(this.rootGroup);
  }
}
