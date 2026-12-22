import * as THREE from 'three';
import {
  BoxCollider,
  DistrictId,
  MinimapRoad,
  MinimapRoundabout,
  MinimapWater,
  SpeechBubbleData,
} from '../types';
import {
  DOCKS_DRIFT_DONUT,
  HERO_ROUNDABOUT,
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
import { WorldBuilder } from './WorldBuilder';

export class WorldSystem {
  public readonly mapData: WorldMapData;
  private readonly builder: WorldBuilder;
  private readonly propsAndPeds: PropsAndPedsManager;
  private readonly minimapStatic: {
    roads: MinimapRoad[];
    roundabouts: MinimapRoundabout[];
    waterZones: MinimapWater[];
  };

  constructor(scene: THREE.Scene) {
    this.mapData = buildWorldMapData();
    this.builder = new WorldBuilder(scene, this.mapData);
    this.propsAndPeds = new PropsAndPedsManager(scene, this.mapData);
    this.minimapStatic = buildMinimapStaticData(this.mapData);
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
    return this.propsAndPeds.update(dt, player);
  }
}

export {
  DOCKS_DRIFT_DONUT,
  HERO_ROUNDABOUT,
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
export { PropsAndPedsManager } from './PropsAndPeds';
export type { PlayerMotionSample, PropsAndPedsUpdateResult } from './PropsAndPeds';
export { WorldBuilder } from './WorldBuilder';
export * from './ToonMaterials';
