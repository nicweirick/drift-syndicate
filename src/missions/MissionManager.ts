import * as THREE from 'three';
import {
  BoxCollider,
  MissionHudState,
  ROUNDABOUT_CENTER,
} from '../types';
import {
  MISSIONS,
  MissionDefinition,
  MissionPoint,
  ensureClearPosition,
  getMissionById,
} from './MissionDefinitions';
import {
  addInkOutline,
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

export interface MissionCallbacks {
  onMissionStart?: (mission: MissionDefinition) => void;
  onMissionComplete?: (
    mission: MissionDefinition,
    reward: number,
    timeRemaining: number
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
}

export interface MissionUpdateInput {
  playerX: number;
  playerZ: number;
  playerHeading: number;
  playerSpeedKmh: number;
  wantedStars: number;
  interactPressed?: boolean;
  autoStartOnDriveThrough?: boolean;
  bankedDriftCash?: number;
  /** Current live unbanked drift value (Math.round(driftCash * driftMultiplier)) while sliding. */
  liveDriftPending?: number;
  smashedCount?: number;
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

const STICKY_PROMPT_GRACE_SEC = 2.5;
const PER_MISSION_COOLDOWN_SEC = 4.5;
const DRIFT_ZONE_RING_RADIUS = 52;
const DRIFT_ZONE_COLOR = '#ff3b8d';
const DRIFT_ARROW_HIDE_RADIUS = 95;
const GOLD_ACCENT = 0xffd23f;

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

  private readonly missions: MissionDefinition[];
  private readonly beacons: BeaconVisual[] = [];

  // Active checkpoint & preview visuals (pre-built once, zero per-frame allocations)
  private readonly checkpointGroup = new THREE.Group();
  private checkpointBeamMat!: THREE.MeshBasicMaterial;
  private checkpointRingMat!: THREE.MeshBasicMaterial;
  private checkpointInnerRingMat!: THREE.MeshBasicMaterial;
  private checkpointArchMat!: THREE.MeshToonMaterial;
  private checkpointDiamond!: THREE.Mesh;
  private checkpointOuterRing!: THREE.Mesh;
  private lastCheckpointTint = '';

  private readonly nextCheckpointGroup = new THREE.Group();
  private nextCheckpointMat!: THREE.MeshBasicMaterial;

  // Floating 3D cel-shaded GPS arrow above the player car
  private readonly gpsGroup = new THREE.Group();
  private readonly gpsArrowPivot = new THREE.Group();
  private gpsArrowMat!: THREE.MeshToonMaterial;
  private currentArrowAngle = 0;
  private arrowInitialized = false;

  // Mission runtime state
  private activeMission: MissionDefinition | null = null;
  private timeRemaining = 0;
  private driftEarned = 0;
  private liveDriftPending = 0;
  private propsSmashed = 0;
  private checkpointIndex = 0;
  private getawayEscaped = false;
  private lastWantedStars = 0;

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
    colliders?: BoxCollider[]
  ) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.missions = MISSIONS.map((m) => ({
      ...m,
      startPoint: { ...m.startPoint },
      checkpoints: m.checkpoints?.map((cp) => ({ ...cp })),
      safehousePoint: m.safehousePoint ? { ...m.safehousePoint } : undefined,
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

  /**
   * Ensures every mission start beacon, checkpoint, and safehouse lies on
   * clear open pavement outside all world BoxColliders.
   */
  public ensureClearOfColliders(colliders: BoxCollider[]): void {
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

      // 6. Floating cel-shaded Gold 3D Star matching the minimap ★ pins!
      const starGeo = createStarGeometry(1.85, 0.82, 0.5);
      const starMat = createMissionToonMaterial(GOLD_ACCENT, {
        emissive: GOLD_ACCENT,
        emissiveIntensity: 0.45,
      });
      const star = new THREE.Mesh(starGeo, starMat);
      star.position.y = 5.0;
      addInkOutline(star, 20);
      group.add(star);

      // 7. Tilted orbiting mission-colored halo ring around the gold star
      const haloGeo = new THREE.TorusGeometry(2.75, 0.19, 8, 28);
      const haloMat = createMissionToonMaterial(color, {
        emissive: color,
        emissiveIntensity: 0.6,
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

    const defaultColor = new THREE.Color('#00d9ff');

    // Tall vertical target beam visible across districts
    const beamGeo = new THREE.CylinderGeometry(4.4, 6.8, 42, 20, 1, true);
    this.checkpointBeamMat = new THREE.MeshBasicMaterial({
      color: defaultColor,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, this.checkpointBeamMat);
    beam.position.y = 21;
    this.checkpointGroup.add(beam);

    // Bold pulsing outer ground target ring
    const ringGeo = new THREE.RingGeometry(7.6, 10.2, 32);
    this.checkpointRingMat = new THREE.MeshBasicMaterial({
      color: defaultColor,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.checkpointOuterRing = new THREE.Mesh(ringGeo, this.checkpointRingMat);
    this.checkpointOuterRing.rotation.x = -Math.PI / 2;
    this.checkpointOuterRing.position.y = 0.12;
    this.checkpointGroup.add(this.checkpointOuterRing);

    // Inner bright gold bullseye ring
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
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.1;
    this.checkpointGroup.add(disc);
    this.checkpointGroup.userData.discMat = discMat;

    // Stylized cel-shaded gate arch (left pylon, right pylon, top crossbar)
    this.checkpointArchMat = createMissionToonMaterial(defaultColor, {
      emissive: defaultColor,
      emissiveIntensity: 0.48,
    });

    const pylonGeo = new THREE.BoxGeometry(1.3, 10.0, 1.3);
    const leftPylon = new THREE.Mesh(pylonGeo, this.checkpointArchMat);
    leftPylon.position.set(-7.8, 5.0, 0);
    addInkOutline(leftPylon, 20);
    this.checkpointGroup.add(leftPylon);

    const rightPylon = new THREE.Mesh(pylonGeo, this.checkpointArchMat);
    rightPylon.position.set(7.8, 5.0, 0);
    addInkOutline(rightPylon, 20);
    this.checkpointGroup.add(rightPylon);

    const barGeo = new THREE.BoxGeometry(17.2, 1.35, 1.45);
    const topBar = new THREE.Mesh(barGeo, this.checkpointArchMat);
    topBar.position.set(0, 10.3, 0);
    addInkOutline(topBar, 20);
    this.checkpointGroup.add(topBar);

    // Floating overhead diamond
    const diamGeo = new THREE.OctahedronGeometry(2.1, 0);
    this.checkpointDiamond = new THREE.Mesh(diamGeo, this.checkpointArchMat);
    this.checkpointDiamond.position.set(0, 13.4, 0);
    this.checkpointDiamond.scale.set(1, 1.35, 1);
    addInkOutline(this.checkpointDiamond, 15);
    this.checkpointGroup.add(this.checkpointDiamond);

    this.rootGroup.add(this.checkpointGroup);
  }

  private buildNextCheckpointRing(): void {
    this.nextCheckpointGroup.visible = false;
    const geo = new THREE.RingGeometry(5.5, 6.8, 28);
    this.nextCheckpointMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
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
    this.gpsArrowMat = createMissionToonMaterial('#ffd23f', {
      emissive: '#ffd23f',
      emissiveIntensity: 0.45,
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
    addInkOutline(arrowMesh, 22);
    this.gpsArrowPivot.add(arrowMesh);

    this.gpsArrowPivot.position.set(0, 0, 2.5);
    this.gpsGroup.add(this.gpsArrowPivot);
    this.gpsGroup.visible = false;
    this.rootGroup.add(this.gpsGroup);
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
    }));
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
   * Checkpoint Arch or Safehouse Gate currently standing at that exact spot!
   * Returns null for drift/smash missions, post-gate touge drift, and getaway while wanted.
   */
  public getActiveTarget(): { x: number; z: number; label?: string } | null {
    const m = this.activeMission;
    if (!m) return null;

    if (
      (m.type === 'courier' || m.type === 'touge' || m.type === 'turf') &&
      m.checkpoints &&
      this.checkpointIndex < m.checkpoints.length
    ) {
      const cp = m.checkpoints[this.checkpointIndex];
      return { x: cp.x, z: cp.z, label: cp.label };
    }

    if (m.type === 'getaway' && m.safehousePoint && this.lastWantedStars === 0) {
      return {
        x: m.safehousePoint.x,
        z: m.safehousePoint.z,
        label: m.safehousePoint.label ?? 'Downtown Safehouse',
      };
    }

    return null;
  }

  /**
   * Returns a minimap highlight zone ring when an area/drift mission is active
   * (e.g., Cherry Blossom Roundabout pink ring for Sakura Drift Showdown),
   * replacing any phantom point waypoint!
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
   * Exposes whether the physical 3D checkpoint/safehouse arch is currently visible
   * and where it stands (useful for automated QA invariant checks).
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

    this.activeMission = mission;
    this.timeRemaining = mission.timeLimit;
    this.driftEarned = 0;
    this.liveDriftPending = 0;
    this.propsSmashed = 0;
    this.checkpointIndex = 0;
    this.getawayEscaped = false;
    this.lastWantedStars = mission.initialHeatStars ?? 0;
    this.stickyBeacon = null;
    this.stickyBeaconTimer = 0;
    this.missionCooldowns.delete(mission.id);

    // Hide start beacons while mission is active
    for (const b of this.beacons) {
      b.group.visible = false;
    }

    this.syncCheckpointVisuals(
      mission.startPoint.x,
      mission.startPoint.z,
      this.lastWantedStars
    );

    if (mission.initialHeatStars && mission.initialHeatStars > 0) {
      this.callbacks.onRequestHeat?.(mission.initialHeatStars, 0);
    }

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
    // Also honor active sticky prompt grace window so pressing F / tapping never misses!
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
      this.activeMission.type === 'touge'
    ) {
      this.driftEarned += amount;
    }
  }

  public notifyPropsSmashed(count: number): void {
    if (!this.activeMission || count <= 0) return;
    if (this.activeMission.type === 'smash') {
      this.propsSmashed += count;
    }
  }

  public notifyBusted(): void {
    if (!this.activeMission) return;
    const failed = this.activeMission;
    this.clearActiveMissionState(failed.id);
    this.callbacks.onMissionFail?.(failed, 'BUSTED by Police!', false);
  }

  private clearActiveMissionState(endedMissionId?: string): void {
    if (endedMissionId) {
      this.missionCooldowns.set(endedMissionId, PER_MISSION_COOLDOWN_SEC);
    }
    this.activeMission = null;
    this.timeRemaining = 0;
    this.driftEarned = 0;
    this.liveDriftPending = 0;
    this.propsSmashed = 0;
    this.checkpointIndex = 0;
    this.getawayEscaped = false;
    this.lastWantedStars = 0;
    this.stickyBeacon = null;
    this.stickyBeaconTimer = 0;

    this.checkpointGroup.visible = false;
    this.nextCheckpointGroup.visible = false;

    for (const b of this.beacons) {
      b.group.visible = true;
    }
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

    if (
      (m.type === 'courier' || m.type === 'touge' || m.type === 'turf') &&
      m.checkpoints &&
      this.checkpointIndex < m.checkpoints.length
    ) {
      const cp = m.checkpoints[this.checkpointIndex];
      this.checkpointGroup.visible = true;
      this.checkpointGroup.position.set(cp.x, 0, cp.z);

      // Face arch perpendicular to approach vector so player drives cleanly through the pylons
      const dx = cp.x - fromX;
      const dz = cp.z - fromZ;
      if (dx * dx + dz * dz > 1) {
        this.checkpointGroup.rotation.y = Math.atan2(dx, dz);
      }
      this.setCheckpointTint(m.color);

      // Show upcoming checkpoint preview ring
      if (this.checkpointIndex + 1 < m.checkpoints.length) {
        const nextCp = m.checkpoints[this.checkpointIndex + 1];
        this.nextCheckpointGroup.visible = true;
        this.nextCheckpointGroup.position.set(nextCp.x, 0, nextCp.z);
        this.nextCheckpointMat.color.set(m.color);
      } else {
        this.nextCheckpointGroup.visible = false;
      }
    } else if (m.type === 'getaway' && m.safehousePoint && wantedStars === 0) {
      const sp = m.safehousePoint;
      this.checkpointGroup.visible = true;
      this.checkpointGroup.position.set(sp.x, 0, sp.z);
      this.checkpointGroup.rotation.y = 0;
      this.setCheckpointTint('#10b981');
      this.nextCheckpointGroup.visible = false;
    } else {
      // Drift, Smash, post-gate Touge, or Getaway while still wanted -> NO 3D arch
      this.checkpointGroup.visible = false;
      this.nextCheckpointGroup.visible = false;
    }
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

    // Decrement countdown timer, but ALWAYS evaluate win conditions BEFORE checking timeout!
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    const effectiveDrift = this.driftEarned + this.liveDriftPending;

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
        // Only reveal the physical 3D Safehouse arch once cops are escaped!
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
    }

    // Only fail on timeout if the objective wasn't completed on this frame!
    if (this.activeMission && this.timeRemaining <= 0) {
      const failed = this.activeMission;
      this.clearActiveMissionState(failed.id);
      this.callbacks.onMissionFail?.(failed, "Time's up!", false);
    }
  }

  private completeActiveMission(): void {
    const m = this.activeMission;
    if (!m) return;
    const reward = m.reward;
    const remaining = this.timeRemaining;
    this.clearActiveMissionState(m.id);
    this.callbacks.onMissionComplete?.(m, reward, remaining);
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
    let progressText = '';
    let progressRatio = 0;
    let targetPoint: { x: number; z: number } | null = null;
    let targetKind: MissionHudState['targetKind'] = null;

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
        progressText = `Smash ${cur} / ${goal} cones, crates & hydrants!`;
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
          progressText = `Gates clear! Drift $${driftCur.toLocaleString()} / $${driftGoal.toLocaleString()}${slideTag}`;
          targetPoint = null;
          targetKind = 'drift-zone';
        } else {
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
          progressText = `OUTRUN THE COPS FIRST! (${wantedStars}★)`;
          progressRatio = 0.25;
          targetPoint = null;
          targetKind = null;
        } else {
          progressText = this.getawayEscaped
            ? 'GO TO DOWNTOWN SAFEHOUSE!'
            : 'GO TO DOWNTOWN SAFEHOUSE!';
          progressRatio = 0.72;
          if (sp) {
            targetPoint = { x: sp.x, z: sp.z };
            targetKind = 'safehouse';
          }
        }
        break;
      }
    }

    return {
      active: true,
      id: m.id,
      title: m.title,
      subtitle: m.subtitle,
      fixerQuote: m.fixerQuote,
      type: m.type,
      progressText,
      progressRatio,
      timeRemaining: this.timeRemaining,
      reward: m.reward,
      targetPoint,
      targetKind,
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
    let arrowColor = this.activeMission?.color ?? '#ffd23f';

    if (this.activeMission) {
      if (physicalTarget) {
        // Real, visible 3D Checkpoint Arch or unlocked Safehouse Gate
        targetX = physicalTarget.x;
        targetZ = physicalTarget.z;
        if (this.activeMission.type === 'getaway' && wantedStars === 0) {
          arrowColor = '#10b981';
        }
      } else if (this.activeMission.type === 'drift') {
        // Guide player back toward the pink roundabout ring ONLY if far away (>95u)
        const dxC = playerX - ROUNDABOUT_CENTER.x;
        const dzC = playerZ - ROUNDABOUT_CENTER.z;
        const distC = Math.hypot(dxC, dzC);
        if (distC > DRIFT_ARROW_HIDE_RADIUS) {
          // Point to the near edge of the roundabout ring (never into center island!)
          targetX = ROUNDABOUT_CENTER.x + (dxC / distC) * 48;
          targetZ = ROUNDABOUT_CENTER.z + (dzC / distC) * 48;
          arrowColor = DRIFT_ZONE_COLOR;
        }
      }
      // Smash, Getaway while wanted, and Drift inside Sakura Plaza -> arrow stays hidden!
    } else if (globalNearest && globalNearestDist > 22) {
      targetX = globalNearest.startPoint.x;
      targetZ = globalNearest.startPoint.z;
      arrowColor = '#ffd23f';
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
    disposeSubtree(this.rootGroup);
    this.scene.remove(this.rootGroup);
  }
}
