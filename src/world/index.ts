import * as THREE from 'three';
import {
  BoxCollider,
  DistrictId,
  JumpRamp,
  MinimapRoad,
  MinimapRoundabout,
  MinimapWater,
  SpeechBubbleData,
  TimeOfDay,
  TrafficObstacle,
} from '../types';
import {
  LightingSystem,
  LightingUpdateResult,
} from './LightingSystem';
import {
  DOCKS_DRIFT_DONUT,
  HERO_ROUNDABOUT,
  JUMP_RAMPS,
  LANDMARK_SPOTS,
  SPAWN_POINT,
  WorldMapData,
  buildMinimapStaticData,
  buildWorldMapData,
  getDistrictAt,
  queryIsInDriftZone,
  queryIsOnRoad,
  queryNearestRoadPoint,
} from './MapLayout';
import {
  PlayerMotionSample,
  PropsAndPedsManager,
  PropsAndPedsUpdateResult,
} from './PropsAndPeds';
import { SkyRingCheckResult, SkyRingsManager } from './SkyRings';
import {
  STAGE_2_SPAWN_POINT,
  Stage2WorldBuilder,
  buildStage2MapData,
  getStage2DistrictAt,
} from './Stage2WorldBuilder';
import { TrafficSystem } from './TrafficSystem';
import { WorldBuilder, WorldQualityTier } from './WorldBuilder';

export class WorldSystem {
  private readonly scene: THREE.Scene;
  private stageId: 'stage-1' | 'stage-2' = 'stage-1';

  // Stage 1 (Rome, Florence, Amalfi Coast, Lake Como)
  private readonly stage1Map: WorldMapData;
  private readonly stage1Builder: WorldBuilder;
  private readonly stage1SkyRings: SkyRingsManager;
  private readonly stage1MinimapStatic: {
    roads: MinimapRoad[];
    roundabouts: MinimapRoundabout[];
    waterZones: MinimapWater[];
  };
  private readonly stage1MinimapRamps: Array<{ x: number; z: number }>;

  // Stage 2 (Dolomites & Venice — lazily built on first switch!)
  private stage2Map: WorldMapData | null = null;
  private stage2Builder: Stage2WorldBuilder | null = null;
  private stage2SkyRings: SkyRingsManager | null = null;
  private stage2MinimapStatic: {
    roads: MinimapRoad[];
    roundabouts: MinimapRoundabout[];
    waterZones: MinimapWater[];
  } | null = null;
  private stage2MinimapRamps: Array<{ x: number; z: number }> | null = null;

  public mapData: WorldMapData;
  private readonly propsAndPeds: PropsAndPedsManager;
  private readonly traffic: TrafficSystem;
  private readonly lighting: LightingSystem;
  private qualityTier: WorldQualityTier = 'high';

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.stage1Map = buildWorldMapData();
    this.stage1Builder = new WorldBuilder(scene, this.stage1Map);
    this.stage1SkyRings = new SkyRingsManager(scene, this.stage1Map.jumpRamps);
    this.stage1MinimapStatic = buildMinimapStaticData(this.stage1Map);
    this.stage1MinimapRamps = this.stage1Map.jumpRamps.map((r) => ({ x: r.x, z: r.z }));

    this.mapData = this.stage1Map;
    this.propsAndPeds = new PropsAndPedsManager(scene, this.stage1Map);
    this.traffic = new TrafficSystem(scene);
    this.lighting = new LightingSystem();
  }

  public getStageId(): 'stage-1' | 'stage-2' {
    return this.stageId;
  }

  /**
   * Switches between Stage 1 (Solar Riviera) and Stage 2 (Dolomites & Venice).
   * Stage 2 is lazily constructed on first visit and cleanly toggled thereafter (0ms repeat switch!).
   */
  public setStage(stageId: 'stage-1' | 'stage-2' | 'stage-3' | 'stage-4'): void {
    const resolved: 'stage-1' | 'stage-2' = stageId === 'stage-2' ? 'stage-2' : 'stage-1';
    if (resolved === this.stageId) return;

    if (resolved === 'stage-2') {
      if (!this.stage2Map || !this.stage2Builder || !this.stage2SkyRings) {
        this.stage2Map = buildStage2MapData();
        this.stage2Builder = new Stage2WorldBuilder(this.scene, this.stage2Map);
        this.stage2SkyRings = new SkyRingsManager(this.scene, this.stage2Map.jumpRamps);
        this.stage2MinimapStatic = buildMinimapStaticData(this.stage2Map);
        this.stage2MinimapRamps = this.stage2Map.jumpRamps.map((r) => ({ x: r.x, z: r.z }));
        this.stage2Builder.setQualityTier(this.qualityTier);
      }
      this.stage1Builder.root.visible = false;
      this.stage1SkyRings.setVisible(false);
      this.stage2Builder.root.visible = true;
      this.stage2SkyRings.setVisible(true);
      this.mapData = this.stage2Map;
    } else {
      this.stage1Builder.root.visible = true;
      this.stage1SkyRings.setVisible(true);
      if (this.stage2Builder) this.stage2Builder.root.visible = false;
      if (this.stage2SkyRings) this.stage2SkyRings.setVisible(false);
      this.mapData = this.stage1Map;
    }

    this.stageId = resolved;
    this.setQualityTier(this.qualityTier);
  }

  public getQualityTier(): WorldQualityTier {
    return this.qualityTier;
  }

  public setQualityTier(tier: WorldQualityTier): void {
    this.qualityTier = tier;
    this.stage1Builder.setQualityTier(tier);
    if (this.stage2Builder) this.stage2Builder.setQualityTier(tier);
    if (tier === 'low') {
      this.traffic.setActiveCount(8);
      this.traffic.setShadowsEnabled(false);
      this.propsAndPeds.setShadowsEnabled(false);
    } else if (tier === 'medium') {
      this.traffic.setActiveCount(12);
      this.traffic.setShadowsEnabled(false);
      this.propsAndPeds.setShadowsEnabled(false);
    } else {
      this.traffic.setActiveCount(16);
      this.traffic.setShadowsEnabled(true);
      this.propsAndPeds.setShadowsEnabled(true);
    }
  }

  public getColliders(): BoxCollider[] {
    return this.mapData.colliders;
  }

  public getDistrictAt(x: number, z: number): { id: DistrictId; label: string } {
    return this.stageId === 'stage-2' ? getStage2DistrictAt(x, z) : getDistrictAt(x, z);
  }

  public isInDriftZone(x: number, z: number): boolean {
    return queryIsInDriftZone(x, z, this.mapData.driftZones);
  }

  public isOnRoad(x: number, z: number): boolean {
    return queryIsOnRoad(x, z, this.mapData);
  }

  public getSpawnPoint(): { x: number; z: number; heading: number } {
    const sp = this.stageId === 'stage-2' ? STAGE_2_SPAWN_POINT : SPAWN_POINT;
    return { x: sp.x, z: sp.z, heading: sp.heading };
  }

  public getNearestRoadPoint(x: number, z: number): { x: number; z: number; heading: number } {
    return queryNearestRoadPoint(x, z, this.mapData);
  }

  public getMinimapStaticData(): {
    roads: MinimapRoad[];
    roundabouts: MinimapRoundabout[];
    waterZones: MinimapWater[];
  } {
    return this.stageId === 'stage-2' && this.stage2MinimapStatic
      ? this.stage2MinimapStatic
      : this.stage1MinimapStatic;
  }

  public getJumpRamps(): JumpRamp[] {
    return this.mapData.jumpRamps;
  }

  public getMinimapRamps(): Array<{ x: number; z: number }> {
    return this.stageId === 'stage-2' && this.stage2MinimapRamps
      ? this.stage2MinimapRamps
      : this.stage1MinimapRamps;
  }

  public checkSkyRings(
    x: number,
    y: number,
    z: number,
    isAirborne: boolean,
  ): SkyRingCheckResult {
    const activeRings =
      this.stageId === 'stage-2' && this.stage2SkyRings
        ? this.stage2SkyRings
        : this.stage1SkyRings;
    return activeRings.checkSkyRings(x, y, z, isAirborne);
  }

  public getTrafficObstacles(): TrafficObstacle[] {
    return this.traffic.getTrafficObstacles();
  }

  public notifyTrafficHit(id: string, pushX: number, pushZ: number): void {
    this.traffic.notifyTrafficHit(id, pushX, pushZ);
  }

  public getMinimapTraffic(): Array<{ x: number; z: number }> {
    return this.traffic.getMinimapTraffic();
  }

  public setTimeOfDay(mode: TimeOfDay): void {
    this.lighting.setTimeOfDay(mode);
  }

  public getDarkness(): number {
    return this.lighting.getDarkness();
  }

  public updateLighting(
    dt: number,
    timeOfDay: TimeOfDay,
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
    scene: THREE.Scene,
  ): LightingUpdateResult {
    const res = this.lighting.updateLighting(dt, timeOfDay, sunLight, hemiLight, scene);
    this.stage1Builder.setNightMode(res.darkness);
    this.stage1SkyRings.setNightMode(res.darkness);
    if (this.stage2Builder) this.stage2Builder.setNightMode(res.darkness);
    if (this.stage2SkyRings) this.stage2SkyRings.setNightMode(res.darkness);
    this.traffic.setNightMode(res.darkness);
    return res;
  }

  public update(
    dt: number,
    player: PlayerMotionSample,
  ): {
    smashedCount: number;
    smashCash: number;
    smashPositions: Array<{ x: number; z: number }>;
    speechBubbles: SpeechBubbleData[];
  } {
    if (this.stageId === 'stage-2' && this.stage2Builder && this.stage2SkyRings) {
      this.stage2Builder.update(dt);
      this.stage2SkyRings.update(dt);
    } else {
      this.stage1Builder.update(dt);
      this.stage1SkyRings.update(dt);
    }
    const res = this.propsAndPeds.update(dt, player);
    this.traffic.update(dt, player.x, player.z, res.speechBubbles);
    return res;
  }
}

export {
  AMALFI_PIAZZA,
  ARNO_RIVER,
  COLOSSEUM_PIAZZA,
  COMO_PIAZZA,
  DOCKS_DRIFT_DONUT,
  FLORENCE_PIAZZA,
  HERO_ROUNDABOUT,
  JUMP_RAMPS,
  LANDMARK_SPOTS,
  SPAWN_POINT,
  buildWorldMapData,
  getDistrictAt,
  queryIsInDriftZone,
  queryIsOnRoad,
  queryNearestRoadPoint,
} from './MapLayout';
export type {
  BuildingDef,
  DriftZoneDef,
  RoadSegment,
  RoundaboutDef,
  WorldMapData,
} from './MapLayout';
export { LightingSystem } from './LightingSystem';
export type { LightingUpdateResult } from './LightingSystem';
export { PropsAndPedsManager } from './PropsAndPeds';
export type { PlayerMotionSample, PropsAndPedsUpdateResult } from './PropsAndPeds';
export { SkyRingsManager } from './SkyRings';
export type { SkyRingCheckResult } from './SkyRings';
export {
  STAGE_2_DISTRICT_LABELS,
  STAGE_2_JUMP_RAMPS,
  STAGE_2_PIAZZAS,
  STAGE_2_SPAWN_POINT,
  Stage2WorldBuilder,
  buildStage2MapData,
  getStage2DistrictAt,
} from './Stage2WorldBuilder';
export { TrafficSystem } from './TrafficSystem';
export { WorldBuilder } from './WorldBuilder';
export type { WorldQualityTier } from './WorldBuilder';
export * from './ToonMaterials';
