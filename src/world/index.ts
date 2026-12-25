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
import { TrafficSystem } from './TrafficSystem';
import { WorldBuilder, WorldQualityTier } from './WorldBuilder';

export class WorldSystem {
  public readonly mapData: WorldMapData;
  private readonly builder: WorldBuilder;
  private readonly propsAndPeds: PropsAndPedsManager;
  private readonly traffic: TrafficSystem;
  private readonly lighting: LightingSystem;
  private readonly skyRings: SkyRingsManager;
  private readonly minimapStatic: {
    roads: MinimapRoad[];
    roundabouts: MinimapRoundabout[];
    waterZones: MinimapWater[];
  };
  private readonly minimapRamps: Array<{ x: number; z: number }>;
  private qualityTier: WorldQualityTier = 'high';

  constructor(scene: THREE.Scene) {
    this.mapData = buildWorldMapData();
    this.builder = new WorldBuilder(scene, this.mapData);
    this.propsAndPeds = new PropsAndPedsManager(scene, this.mapData);
    this.traffic = new TrafficSystem(scene);
    this.lighting = new LightingSystem();
    this.skyRings = new SkyRingsManager(scene, this.mapData.jumpRamps);
    this.minimapStatic = buildMinimapStaticData(this.mapData);
    this.minimapRamps = this.mapData.jumpRamps.map((r) => ({ x: r.x, z: r.z }));
  }

  public getQualityTier(): WorldQualityTier {
    return this.qualityTier;
  }

  public setQualityTier(tier: WorldQualityTier): void {
    this.qualityTier = tier;
    this.builder.setQualityTier(tier);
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
    return getDistrictAt(x, z);
  }

  public isInDriftZone(x: number, z: number): boolean {
    return queryIsInDriftZone(x, z, this.mapData.driftZones);
  }

  public isOnRoad(x: number, z: number): boolean {
    return queryIsOnRoad(x, z, this.mapData);
  }

  public getSpawnPoint(): { x: number; z: number; heading: number } {
    return {
      x: SPAWN_POINT.x,
      z: SPAWN_POINT.z,
      heading: SPAWN_POINT.heading,
    };
  }

  public getNearestRoadPoint(x: number, z: number): { x: number; z: number; heading: number } {
    return queryNearestRoadPoint(x, z, this.mapData);
  }

  public getMinimapStaticData(): {
    roads: MinimapRoad[];
    roundabouts: MinimapRoundabout[];
    waterZones: MinimapWater[];
  } {
    return this.minimapStatic;
  }

  // ---------------------------------------------------------------------------
  // V2 / V3 APIs: Stunt Ramps, Sky Stunt Rings, AI Traffic & Day/Sunset/Night
  // ---------------------------------------------------------------------------

  public getJumpRamps(): JumpRamp[] {
    return this.mapData.jumpRamps;
  }

  public getMinimapRamps(): Array<{ x: number; z: number }> {
    return this.minimapRamps;
  }

  public checkSkyRings(
    x: number,
    y: number,
    z: number,
    isAirborne: boolean,
  ): SkyRingCheckResult {
    return this.skyRings.checkSkyRings(x, y, z, isAirborne);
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
    this.builder.setNightMode(res.darkness);
    this.traffic.setNightMode(res.darkness);
    this.skyRings.setNightMode(res.darkness);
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
    this.builder.update(dt);
    this.skyRings.update(dt);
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
export { TrafficSystem } from './TrafficSystem';
export { WorldBuilder } from './WorldBuilder';
export type { WorldQualityTier } from './WorldBuilder';
export * from './ToonMaterials';
