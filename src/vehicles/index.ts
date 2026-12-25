export { CarPhysics } from './CarPhysics';
export type { PhysicsStepOptions, PhysicsStepResult, SkillComboEvent } from './CarPhysics';

export { buildPlayerCar, buildPoliceCar, getVehicleToonGradient } from './CarMeshBuilder';
export type { PlayerCarHandle, PoliceCarHandle } from './CarMeshBuilder';

export { DriftVFX } from './DriftVFX';

export { ChaseCamera } from './ChaseCamera';

export { ShowroomPreview } from './ShowroomPreview';

export {
  TEST_DRIVE_DURATION_SEC,
  TEST_DRIVE_COOLDOWN_MS,
  TEST_DRIVE_COOLDOWN_STORAGE_KEY,
  loadTestDriveCooldowns,
  saveTestDriveCooldowns,
  recordTestDriveCooldown,
  clearTestDriveCooldown,
  getTestDriveCooldownRemainingMs,
  isTestDriveOnCooldown,
  formatTestDriveCooldown,
  getTestDriveCooldownSignature,
} from './TestDriveCooldown';
