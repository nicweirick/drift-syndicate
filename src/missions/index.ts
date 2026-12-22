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
  RoadCorridorSegment,
} from './MissionDefinitions';

export { MissionManager } from './MissionManager';
export type {
  MissionCallbacks,
  MissionUpdateInput,
  MissionListItem,
} from './MissionManager';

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
