export {
  MISSIONS,
  getMissionById,
  MAIN_ROAD_CORRIDORS,
  ROUNDABOUT_DRIVABLE_RADIUS,
  DOCKS_DONUT_CENTER,
  DOCKS_DONUT_DRIVABLE_RADIUS,
  isPointBlocked,
  nearestRoadPoint,
  ensureClearPosition,
} from './MissionDefinitions';
export type {
  MissionDefinition,
  MissionPoint,
  RivalProfile,
  ChainMissionConfig,
  RoadCorridorSegment,
} from './MissionDefinitions';

export {
  MissionManager,
  MISSION_PROMPT_DISTANCE,
  MISSION_DRIVE_THROUGH_DISTANCE,
} from './MissionManager';
export type {
  MissionCallbacks,
  MissionCompleteMeta,
  MissionUpdateInput,
  MissionListItem,
  MissionZoneRing,
  MinimapSafehouse,
} from './MissionManager';

export { RivalManager } from './RivalManager';
export type {
  RivalMeshHandle,
  RivalMeshFactory,
  RivalPlayerProgress,
  RivalUpdateResult,
} from './RivalManager';

export { GhostManager } from './GhostManager';

export {
  CollectiblesManager,
  POWER_UP_META,
  CASH_STACK_VALUE,
  NITRO_ORB_AMOUNT,
  HEAT_CLEAR_STARS,
  BUFF_DURATION_SEC,
  MAGNET_PULL_RADIUS,
  COLLECTIBLE_RESPAWN_SEC,
} from './CollectiblesManager';
export type {
  CollectedPowerUpEvent,
  CollectiblesUpdateResult,
} from './CollectiblesManager';

export { PoliceManager } from './PoliceManager';
export type {
  PoliceMeshHandle,
  PoliceMeshFactory,
  PolicePlayerSnapshot,
  PoliceUpdateResult,
} from './PoliceManager';
