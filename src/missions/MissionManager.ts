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
  ROUNDABOUT_DRIVABLE_RADIUS,
  ensureClearPosition,
  getMissionById,
} from './MissionDefinitions';
import {
  addInkOutline,
  createMissionToonMaterial,
  disposeSubtree,
  lerpAngle,
} from './toonHelper';

export interface MissionCallbacks {
  onMissionStart?: (mission: MissionDefinition) => void;
  onMissionComplete?: (
    mission: MissionDefinition,
    reward: number,
    timeRemaining: number
  ) => void;
  onMissionFail?: (mission: MissionDefinition, reason: string) => void;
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
  bankedDriftCash?: number;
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
  beam: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  outerRing: THREE.Mesh;
  diamond: THREE.Mesh;
  halo: THREE.Mesh;
  phase: number;
}

const PROMPT_DISTANCE = 20;
const AUTO_START_DISTANCE = 11;
const AUTO_START_SPEED_KMH = 18;
const AUTO_START_HOLD_SEC = 0.6;
const RETRIGGER_COOLDOWN_SEC = 4.0;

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
  private propsSmashed = 0;
  private checkpointIndex = 0;
  private getawayEscaped = false;
  private nearSafehouseWithHeat = false;

  // Beacon interaction / auto-trigger state
  private beaconDwellId: string | null = null;
  private beaconDwellTime = 0;
  private retriggerCooldown = 0;

  private elapsed = 0;
  private lastHudState: MissionHudState = {
    active: false,
    targetPoint: null,
    nearestBeacon: null,
  };

  constructor(
    scene: THREE.Scene,
    callbacks: MissionCallbacks = {},
    colliders?: BoxCollider[]
  ) {
    this.scene = scene;
    this.callbacks = callbacks;
    // Clone definitions so collider-clearance adjustments stay local to this instance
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

      // Sync existing beacon mesh position if already built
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

      // 1. Translucent vertical light pillar
      const beamGeo = new THREE.CylinderGeometry(2.4, 3.8, 22, 16, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 11;
      group.add(beam);

      // 2. Inner crisp neon ground ring
      const innerRingGeo = new THREE.RingGeometry(3.4, 4.4, 28);
      const innerRingMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
      innerRing.rotation.x = -Math.PI / 2;
      innerRing.position.y = 0.09;
      group.add(innerRing);

      // 3. Outer pulsing ground ring
      const outerRingGeo = new THREE.RingGeometry(5.1, 6.0, 32);
      const outerRingMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
      outerRing.rotation.x = -Math.PI / 2;
      outerRing.position.y = 0.08;
      group.add(outerRing);

      // 4. Floating cel-shaded diamond marker with bold ink outline
      const diamondGeo = new THREE.OctahedronGeometry(1.65, 0);
      const diamondMat = createMissionToonMaterial(color, {
        emissive: color,
        emissiveIntensity: 0.35,
      });
      const diamond = new THREE.Mesh(diamondGeo, diamondMat);
      diamond.position.y = 4.6;
      diamond.scale.set(0.95, 1.35, 0.95);
      addInkOutline(diamond, 15);
      group.add(diamond);

      // 5. Tilted orbiting halo torus
      const haloGeo = new THREE.TorusGeometry(2.55, 0.16, 8, 24);
      const haloMat = createMissionToonMaterial(0xffffff, {
        emissive: color,
        emissiveIntensity: 0.55,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.y = 4.6;
      halo.rotation.x = Math.PI * 0.36;
      group.add(halo);

      this.rootGroup.add(group);
      this.beacons.push({
        mission,
        group,
        beam,
        beamMat,
        outerRing,
        diamond,
        halo,
        phase: i * 1.15,
      });
    }
  }

  private buildCheckpointGate(): void {
    this.checkpointGroup.visible = false;

    const defaultColor = new THREE.Color('#00d9ff');

    // Tall vertical target beam visible across districts
    const beamGeo = new THREE.CylinderGeometry(4.0, 6.2, 38, 20, 1, true);
    this.checkpointBeamMat = new THREE.MeshBasicMaterial({
      color: defaultColor,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, this.checkpointBeamMat);
    beam.position.y = 19;
    this.checkpointGroup.add(beam);

    // Pulsing ground target ring
    const ringGeo = new THREE.RingGeometry(7.2, 9.2, 32);
    this.checkpointRingMat = new THREE.MeshBasicMaterial({
      color: defaultColor,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.checkpointOuterRing = new THREE.Mesh(ringGeo, this.checkpointRingMat);
    this.checkpointOuterRing.rotation.x = -Math.PI / 2;
    this.checkpointOuterRing.position.y = 0.12;
    this.checkpointGroup.add(this.checkpointOuterRing);

    // Inner subtle pad
    const discGeo = new THREE.CircleGeometry(7.2, 32);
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

    // Stylized cel-shaded gate arch (left pylon, right pylon, top crossbar)
    this.checkpointArchMat = createMissionToonMaterial(defaultColor, {
      emissive: defaultColor,
      emissiveIntensity: 0.4,
    });

    const pylonGeo = new THREE.BoxGeometry(1.15, 9.5, 1.15);
    const leftPylon = new THREE.Mesh(pylonGeo, this.checkpointArchMat);
    leftPylon.position.set(-7.6, 4.75, 0);
    addInkOutline(leftPylon, 20);
    this.checkpointGroup.add(leftPylon);

    const rightPylon = new THREE.Mesh(pylonGeo, this.checkpointArchMat);
    rightPylon.position.set(7.6, 4.75, 0);
    addInkOutline(rightPylon, 20);
    this.checkpointGroup.add(rightPylon);

    const barGeo = new THREE.BoxGeometry(16.6, 1.25, 1.35);
    const topBar = new THREE.Mesh(barGeo, this.checkpointArchMat);
    topBar.position.set(0, 9.8, 0);
    addInkOutline(topBar, 20);
    this.checkpointGroup.add(topBar);

    // Floating overhead diamond
    const diamGeo = new THREE.OctahedronGeometry(1.9, 0);
    this.checkpointDiamond = new THREE.Mesh(diamGeo, this.checkpointArchMat);
    this.checkpointDiamond.position.set(0, 12.8, 0);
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

    // Sleek 3D extruded chevron/arrow shape laid flat facing +Z
    const shape = new THREE.Shape();
    shape.moveTo(0, 1.9); // tip (+Z after rotation)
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
    // Rotate X by +PI/2 so shape +Y maps to +Z and thickness sits along Y!
    extrudeGeo.rotateX(Math.PI / 2);
    extrudeGeo.translate(0, 0.22, 0);

    const arrowMesh = new THREE.Mesh(extrudeGeo, this.gpsArrowMat);
    addInkOutline(arrowMesh, 22);
    this.gpsArrowPivot.add(arrowMesh);

    // Slight forward offset along +Z so arrow orbits neatly ahead of car roof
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

  public getActiveTarget(): { x: number; z: number; label?: string } | null {
    if (!this.activeMission) return null;
    const m = this.activeMission;
    if (
      (m.type === 'courier' || m.type === 'touge' || m.type === 'turf') &&
      m.checkpoints &&
      this.checkpointIndex < m.checkpoints.length
    ) {
      const cp = m.checkpoints[this.checkpointIndex];
      return { x: cp.x, z: cp.z, label: cp.label };
    }
    if (m.type === 'getaway' && m.safehousePoint) {
      return {
        x: m.safehousePoint.x,
        z: m.safehousePoint.z,
        label: m.safehousePoint.label ?? 'Safehouse',
      };
    }
    if (m.type === 'drift') {
      return {
        x: ROUNDABOUT_CENTER.x,
        z: ROUNDABOUT_CENTER.z - ROUNDABOUT_DRIVABLE_RADIUS,
        label: 'Sakura Roundabout',
      };
    }
    return null;
  }

  public startMissionById(id: string): boolean {
    const mission = this.missions.find((m) => m.id === id) ?? getMissionById(id);
    if (!mission) return false;

    this.activeMission = mission;
    this.timeRemaining = mission.timeLimit;
    this.driftEarned = 0;
    this.propsSmashed = 0;
    this.checkpointIndex = 0;
    this.getawayEscaped = false;
    this.nearSafehouseWithHeat = false;
    this.beaconDwellId = null;
    this.beaconDwellTime = 0;

    // Hide start beacons while mission is active
    for (const b of this.beacons) {
      b.group.visible = false;
    }

    this.syncCheckpointVisuals(mission.startPoint.x, mission.startPoint.z, 0);

    if (mission.initialHeatStars && mission.initialHeatStars > 0) {
      this.callbacks.onRequestHeat?.(mission.initialHeatStars, 0);
    }

    this.callbacks.onMissionStart?.(mission);
    return true;
  }

  public tryStartNearestMission(playerX: number, playerZ: number): boolean {
    if (this.activeMission) return false;
    let best: MissionDefinition | null = null;
    let bestDist = PROMPT_DISTANCE;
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
    return false;
  }

  public cancelMission(): void {
    if (!this.activeMission) return;
    const failed = this.activeMission;
    this.clearActiveMissionState();
    this.callbacks.onMissionFail?.(failed, 'Mission cancelled');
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
    this.clearActiveMissionState();
    this.callbacks.onMissionFail?.(failed, 'BUSTED by Police!');
  }

  private clearActiveMissionState(): void {
    this.activeMission = null;
    this.timeRemaining = 0;
    this.driftEarned = 0;
    this.propsSmashed = 0;
    this.checkpointIndex = 0;
    this.getawayEscaped = false;
    this.nearSafehouseWithHeat = false;
    this.beaconDwellId = null;
    this.beaconDwellTime = 0;
    this.retriggerCooldown = RETRIGGER_COOLDOWN_SEC;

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
    } else if (m.type === 'getaway' && m.safehousePoint) {
      const sp = m.safehousePoint;
      this.checkpointGroup.visible = true;
      this.checkpointGroup.position.set(sp.x, 0, sp.z);
      this.checkpointGroup.rotation.y = 0;
      // Amber/red while wanted, vivid emerald green once heat is clear!
      this.setCheckpointTint(wantedStars > 0 ? '#f59e0b' : '#10b981');
      this.nextCheckpointGroup.visible = false;
    } else {
      this.checkpointGroup.visible = false;
      this.nextCheckpointGroup.visible = false;
    }
  }

  public update(dt: number, input: MissionUpdateInput): MissionHudState {
    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    this.elapsed += clampedDt;

    if (this.retriggerCooldown > 0) {
      this.retriggerCooldown = Math.max(0, this.retriggerCooldown - clampedDt);
    }

    // Apply per-frame incremental progress if supplied in input
    if (input.bankedDriftCash && input.bankedDriftCash > 0) {
      this.notifyDriftBanked(input.bankedDriftCash);
    }
    if (input.smashedCount && input.smashedCount > 0) {
      this.notifyPropsSmashed(input.smashedCount);
    }
    if (input.busted && this.activeMission) {
      this.notifyBusted();
    }

    // Animate start beacons when in free roam
    if (!this.activeMission) {
      this.animateBeacons(clampedDt, input.completedIds);
      this.handleFreeRoamBeaconTriggers(clampedDt, input);
    }

    // Update active mission logic
    if (this.activeMission) {
      this.updateActiveMission(clampedDt, input);
    }

    // Update 3D GPS arrow above car
    const hudState = this.buildHudState(input.playerX, input.playerZ, input.wantedStars);
    this.updateGpsArrow(
      clampedDt,
      input.playerX,
      input.playerZ,
      hudState.targetPoint ?? null,
      hudState.nearestBeacon ?? null,
      input.wantedStars
    );

    this.lastHudState = hudState;
    return hudState;
  }

  private animateBeacons(dt: number, completedIds?: string[]): void {
    for (const b of this.beacons) {
      b.group.visible = true;
      const t = this.elapsed * 2.4 + b.phase;
      b.diamond.rotation.y += dt * 1.9;
      b.diamond.position.y = 4.6 + Math.sin(t) * 0.55;
      b.halo.rotation.z += dt * 1.4;
      b.halo.position.y = b.diamond.position.y;

      const pulse = 1 + Math.sin(t * 1.3) * 0.14;
      b.outerRing.scale.set(pulse, pulse, 1);

      const isDone = completedIds ? completedIds.includes(b.mission.id) : false;
      b.beamMat.opacity = (isDone ? 0.15 : 0.24) + Math.sin(t) * 0.05;
    }
  }

  private handleFreeRoamBeaconTriggers(
    dt: number,
    input: MissionUpdateInput
  ): void {
    let nearest: MissionDefinition | null = null;
    let nearestDist = Infinity;

    for (const m of this.missions) {
      const d = Math.hypot(
        input.playerX - m.startPoint.x,
        input.playerZ - m.startPoint.z
      );
      if (d < nearestDist) {
        nearestDist = d;
        nearest = m;
      }
    }

    if (!nearest) return;

    // Explicit F-key trigger within PROMPT_DISTANCE
    if (input.interactPressed && nearestDist < PROMPT_DISTANCE) {
      this.startMissionById(nearest.id);
      return;
    }

    // Smooth auto-trigger if slowing down inside the glowing beacon circle
    if (
      this.retriggerCooldown <= 0 &&
      nearestDist < AUTO_START_DISTANCE &&
      input.playerSpeedKmh < AUTO_START_SPEED_KMH
    ) {
      if (this.beaconDwellId === nearest.id) {
        this.beaconDwellTime += dt;
        if (this.beaconDwellTime >= AUTO_START_HOLD_SEC) {
          this.startMissionById(nearest.id);
        }
      } else {
        this.beaconDwellId = nearest.id;
        this.beaconDwellTime = dt;
      }
    } else {
      this.beaconDwellId = null;
      this.beaconDwellTime = 0;
    }
  }

  private updateActiveMission(dt: number, input: MissionUpdateInput): void {
    const m = this.activeMission;
    if (!m) return;

    // Animate active checkpoint gate
    if (this.checkpointGroup.visible) {
      this.checkpointDiamond.rotation.y += dt * 2.4;
      this.checkpointDiamond.position.y =
        12.8 + Math.sin(this.elapsed * 3.2) * 0.6;
      const ringPulse = 1 + Math.sin(this.elapsed * 4.0) * 0.1;
      this.checkpointOuterRing.scale.set(ringPulse, ringPulse, 1);
    }

    // Countdown timer
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    if (this.timeRemaining <= 0) {
      const failed = m;
      this.clearActiveMissionState();
      this.callbacks.onMissionFail?.(failed, "Time's up!");
      return;
    }

    switch (m.type) {
      case 'drift': {
        const target = m.driftTarget ?? 1200;
        if (this.driftEarned >= target) {
          this.completeActiveMission();
        }
        break;
      }

      case 'smash': {
        const target = m.smashTarget ?? 15;
        if (this.propsSmashed >= target) {
          this.completeActiveMission();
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
          this.driftEarned >= driftGoal
        ) {
          this.completeActiveMission();
        }
        break;
      }

      case 'getaway': {
        const sp = m.safehousePoint;
        if (!sp) return;
        const heatClear = input.wantedStars === 0;
        if (heatClear) {
          this.getawayEscaped = true;
        }
        // Keep safehouse tint responsive to wanted stars
        this.setCheckpointTint(heatClear ? '#10b981' : '#f59e0b');

        const radius = sp.radius ?? 18;
        const dist = Math.hypot(input.playerX - sp.x, input.playerZ - sp.z);
        this.nearSafehouseWithHeat = dist <= radius * 1.4 && !heatClear;

        if (dist <= radius && heatClear) {
          this.completeActiveMission();
        }
        break;
      }
    }
  }

  private completeActiveMission(): void {
    const m = this.activeMission;
    if (!m) return;
    const reward = m.reward;
    const remaining = this.timeRemaining;
    this.clearActiveMissionState();
    this.callbacks.onMissionComplete?.(m, reward, remaining);
  }

  private buildHudState(
    playerX: number,
    playerZ: number,
    wantedStars: number
  ): MissionHudState {
    if (!this.activeMission) {
      let nearestBeacon: MissionHudState['nearestBeacon'] = null;
      let nearestDist = Infinity;

      for (const m of this.missions) {
        const d = Math.hypot(
          playerX - m.startPoint.x,
          playerZ - m.startPoint.z
        );
        if (d < nearestDist) {
          nearestDist = d;
          nearestBeacon = {
            id: m.id,
            title: m.title,
            reward: m.reward,
            dist: d,
            x: m.startPoint.x,
            z: m.startPoint.z,
          };
        }
      }

      return {
        active: false,
        targetPoint: null,
        nearestBeacon,
      };
    }

    const m = this.activeMission;
    let progressText = '';
    let progressRatio = 0;
    let targetPoint: { x: number; z: number } | null = null;

    switch (m.type) {
      case 'drift': {
        const goal = m.driftTarget ?? 1200;
        const cur = Math.min(goal, Math.round(this.driftEarned));
        progressText = `Drift Banked: $${cur.toLocaleString()} / $${goal.toLocaleString()}`;
        progressRatio = Math.min(1, this.driftEarned / Math.max(1, goal));

        // Guide player toward / smoothly around the Cherry Blossom Roundabout
        const dx = playerX - ROUNDABOUT_CENTER.x;
        const dz = playerZ - ROUNDABOUT_CENTER.z;
        const distToRoundabout = Math.hypot(dx, dz);
        if (distToRoundabout > 76) {
          targetPoint = {
            x: ROUNDABOUT_CENTER.x,
            z: ROUNDABOUT_CENTER.z + ROUNDABOUT_DRIVABLE_RADIUS,
          };
        } else {
          // Point ~42 deg ahead along roundabout ring to encourage sideways drifting
          const angle = Math.atan2(dz, dx) + 0.72;
          targetPoint = {
            x: ROUNDABOUT_CENTER.x + Math.cos(angle) * ROUNDABOUT_DRIVABLE_RADIUS,
            z: ROUNDABOUT_CENTER.z + Math.sin(angle) * ROUNDABOUT_DRIVABLE_RADIUS,
          };
        }
        break;
      }

      case 'smash': {
        const goal = m.smashTarget ?? 15;
        const cur = Math.min(goal, this.propsSmashed);
        progressText = `Props Smashed: ${cur} / ${goal}`;
        progressRatio = Math.min(1, cur / Math.max(1, goal));
        // Guide toward cone-packed Sakura Roundabout if player wanders far away
        const distToPlaza = Math.hypot(
          playerX - ROUNDABOUT_CENTER.x,
          playerZ - ROUNDABOUT_CENTER.z
        );
        targetPoint =
          distToPlaza > 95
            ? {
                x: ROUNDABOUT_CENTER.x - ROUNDABOUT_DRIVABLE_RADIUS,
                z: ROUNDABOUT_CENTER.z,
              }
            : null;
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
        targetPoint = cp ? { x: cp.x, z: cp.z } : null;
        break;
      }

      case 'touge': {
        const cps = m.checkpoints ?? [];
        const total = Math.max(1, cps.length);
        const driftGoal = m.driftTarget ?? 600;
        const driftCur = Math.min(driftGoal, Math.round(this.driftEarned));
        const cp = cps[this.checkpointIndex];

        if (this.checkpointIndex >= cps.length && this.driftEarned < driftGoal) {
          progressText = `All gates clear! Bank $${(driftGoal - driftCur).toLocaleString()} more drift!`;
        } else {
          progressText = `Gates ${this.checkpointIndex}/${total} · Drift $${driftCur}/$${driftGoal}`;
        }
        const cpRatio = this.checkpointIndex / total;
        const driftRatio = Math.min(1, this.driftEarned / Math.max(1, driftGoal));
        progressRatio = Math.min(1, cpRatio * 0.6 + driftRatio * 0.4);
        targetPoint = cp ? { x: cp.x, z: cp.z } : null;
        break;
      }

      case 'getaway': {
        const sp = m.safehousePoint;
        if (wantedStars > 0) {
          progressText = this.nearSafehouseWithHeat
            ? `SHAKE THE COPS (${wantedStars}★) BEFORE ENTERING SAFEHOUSE!`
            : `Outrun Police (${wantedStars}★) -> Downtown Safehouse`;
          progressRatio = 0.25;
        } else {
          progressText = this.getawayEscaped
            ? 'HEAT CLEAR! Reach the Downtown Safehouse!'
            : 'Head to the Downtown Safehouse!';
          progressRatio = 0.72;
        }
        targetPoint = sp ? { x: sp.x, z: sp.z } : null;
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
      nearestBeacon: null,
    };
  }

  private updateGpsArrow(
    dt: number,
    playerX: number,
    playerZ: number,
    activeTarget: { x: number; z: number } | null,
    nearestBeacon: MissionHudState['nearestBeacon'],
    wantedStars: number
  ): void {
    let targetX: number | null = null;
    let targetZ: number | null = null;
    let isFreeRoamHint = false;

    if (this.activeMission && activeTarget) {
      targetX = activeTarget.x;
      targetZ = activeTarget.z;
    } else if (!this.activeMission && nearestBeacon && nearestBeacon.dist > 18) {
      targetX = nearestBeacon.x;
      targetZ = nearestBeacon.z;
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

    if (isFreeRoamHint) {
      const m = this.missions.find((item) => item.id === nearestBeacon?.id);
      const col = m ? m.color : '#ffd23f';
      this.gpsArrowMat.color.set(col);
      this.gpsArrowMat.emissive.set(col);
      this.gpsArrowMat.opacity = 0.62;
      this.gpsArrowPivot.scale.setScalar(0.68);
    } else {
      let col = this.activeMission?.color ?? '#ffd23f';
      if (this.activeMission?.type === 'getaway') {
        col = wantedStars > 0 ? '#f59e0b' : '#10b981';
      }
      this.gpsArrowMat.color.set(col);
      this.gpsArrowMat.emissive.set(col);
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
