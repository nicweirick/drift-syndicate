import { WORLD_HALF_SIZE } from '../types';
import type {
  BoxCollider,
  CarSpec,
  DriftStyle,
  InputState,
  JumpRamp,
  TrafficObstacle,
  VehicleState,
} from '../types';

export interface PhysicsStepOptions {
  inDriftZone?: boolean;
  shieldActive?: boolean;
  /** Optional steering responsiveness multiplier (0.6..1.4, default 1.0). */
  steeringSensitivity?: number;
  /** Optional drift angle / rear looseness style ('tight' | 'balanced' | 'loose'). */
  driftStyle?: DriftStyle;
  /** Stunt jump ramps in the world for 3D vertical launch physics. */
  jumpRamps?: JumpRamp[];
  /** Moving AI traffic / rival vehicles for circle-vs-circle collisions. */
  traffic?: TrafficObstacle[];
  /** Optional upgraded maximum nitro capacity (default 100). */
  maxNitro?: number;
  /** Optional armor upgrade level (0..3) raising heavy-crash drift cancel threshold. */
  armorLevel?: number;
}

export interface SkillComboEvent {
  kind: 'transition' | 'wallTap';
  cash: number;
  label: string;
  x: number;
  z: number;
}

export interface PhysicsStepResult {
  state: VehicleState;
  bankedCash: number;
  bankedMultiplier: number;
  driftCancelled: boolean;
  cancelledCash: number;
  collisionIntensity: number;
  collisionPoint: { x: number; z: number } | null;
  collisionNormal: { x: number; z: number } | null;
  multiplierUp: number;
  jumpLaunched: JumpRamp | null;
  jumpLandedMeters: number;
  jumpLandedRampId: string | null;
  trafficHit: { id: string; intensity: number; pushX: number; pushZ: number } | null;
  skillCombo: SkillComboEvent | null;
}

const CAR_COLLISION_RADIUS = 1.52;
const WORLD_MARGIN = 6;
const SPEED_TO_KMH = 2.15;
const DRIFT_GRACE_DURATION = 1.65;
const MAX_MULTIPLIER = 5;
const MAX_RINGS = 4;
const DEFAULT_MAX_NITRO = 100;
const JUMP_GRAVITY = 34;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

interface DriftStyleParams {
  comfortSlip: number;
  maxSlip: number;
  driftGripScale: number;
  handbrakeKickScale: number;
  carryBoost: number;
  handbrakeScrub: number;
  stabilizerScale: number;
  selfStraightenScale: number;
  scoreMult: number;
}

function getDriftStyleParams(style?: DriftStyle): DriftStyleParams {
  switch (style) {
    case 'tight':
      return {
        comfortSlip: 0.54, // ~31 deg
        maxSlip: 0.78, // ~44.7 deg
        driftGripScale: 1.68,
        handbrakeKickScale: 0.72,
        carryBoost: 1.0,
        handbrakeScrub: 0.55,
        stabilizerScale: 1.0,
        selfStraightenScale: 1.0,
        scoreMult: 1.0,
      };
    case 'loose':
      return {
        comfortSlip: 1.06, // ~60.7 deg
        maxSlip: 1.34, // ~76.8 deg
        driftGripScale: 0.68,
        handbrakeKickScale: 1.34,
        carryBoost: 3.3,
        handbrakeScrub: 0.08,
        stabilizerScale: 1.0,
        selfStraightenScale: 1.0,
        scoreMult: 1.0,
      };
    case 'pro':
      return {
        comfortSlip: 1.12, // ~64.2 deg — wide skill-controlled arcs (55-75°)
        maxSlip: 1.44, // ~82.5 deg
        driftGripScale: 0.72,
        handbrakeKickScale: 1.32,
        carryBoost: 3.15,
        handbrakeScrub: 0.09,
        stabilizerScale: 0.38, // ~62% reduced auto-stabilizer -> active feathering & countersteer!
        selfStraightenScale: 0.4, // ~60% reduced auto-straightening
        scoreMult: 1.5, // +50% PRO drift cash bonus!
      };
    case 'balanced':
    default:
      return {
        comfortSlip: 0.84, // ~48.1 deg
        maxSlip: 1.18, // ~67.5 deg
        driftGripScale: 1.0,
        handbrakeKickScale: 1.0,
        carryBoost: 1.0,
        handbrakeScrub: 0.55,
        stabilizerScale: 1.0,
        selfStraightenScale: 1.0,
        scoreMult: 1.0,
      };
  }
}

export class CarPhysics {
  private spec: CarSpec;
  private state: VehicleState;

  // Internal continuous simulation memory
  private driftBlend = 0; // 0 = full grip, 1 = full drift
  private prevForwardSpeed = 0;
  private collisionCooldown = 0;
  private smoothedSteerAxis = 0;
  private hardLockTimer = 0;
  private uTurnSign = 0;

  // 3D jump & landing memory
  private jumpStartX = 0;
  private jumpStartZ = 0;
  private jumpRampId: string | null = null;
  private rampCooldown = 0;
  private landingSquish = 0;

  // Skill Combo (TRANSITION & WALL TAP) memory
  private lastDriftSign = 0;
  private lastDriftSignAge = 99;
  private transitionCooldown = 0;
  private wallTapCooldown = 0;

  constructor(spec: CarSpec, startX = 0, startZ = 0, startHeading = 0) {
    this.spec = spec;
    this.state = {
      x: startX,
      z: startZ,
      y: 0,
      vy: 0,
      isAirborne: false,
      airTime: 0,
      airPitch: 0,
      vx: 0,
      vz: 0,
      heading: startHeading,
      angularVel: 0,
      speed: 0,
      speedKmh: 0,
      forwardSpeed: 0,
      lateralSpeed: 0,
      steerAngle: 0,
      driftAngleDeg: 0,
      isDrifting: false,
      driftDuration: 0,
      driftCash: 0,
      driftMultiplier: 1,
      driftRingProgress: 0,
      driftComboTimer: 0,
      inDriftZone: false,
      nitro: DEFAULT_MAX_NITRO,
      maxNitro: DEFAULT_MAX_NITRO,
      isBoosting: false,
      pitch: 0,
      roll: 0,
      wheelSpin: 0,
    };
  }

  public setSpec(spec: CarSpec, maxNitro?: number): void {
    this.spec = spec;
    if (typeof maxNitro === 'number' && Number.isFinite(maxNitro) && maxNitro > 0) {
      this.state.maxNitro = maxNitro;
      this.state.nitro = Math.min(this.state.nitro, maxNitro);
    }
  }

  public getSpec(): CarSpec {
    return this.spec;
  }

  public getState(): VehicleState {
    return this.state;
  }

  public reset(x: number, z: number, heading = 0): void {
    const s = this.state;
    s.x = x;
    s.z = z;
    s.y = 0;
    s.vy = 0;
    s.isAirborne = false;
    s.airTime = 0;
    s.airPitch = 0;
    s.vx = 0;
    s.vz = 0;
    s.heading = wrapAngle(heading);
    s.angularVel = 0;
    s.speed = 0;
    s.speedKmh = 0;
    s.forwardSpeed = 0;
    s.lateralSpeed = 0;
    s.steerAngle = 0;
    s.driftAngleDeg = 0;
    s.isDrifting = false;
    s.driftDuration = 0;
    s.driftCash = 0;
    s.driftMultiplier = 1;
    s.driftRingProgress = 0;
    s.driftComboTimer = 0;
    s.isBoosting = false;
    s.pitch = 0;
    s.roll = 0;
    s.nitro = s.maxNitro;
    this.driftBlend = 0;
    this.prevForwardSpeed = 0;
    this.collisionCooldown = 0;
    this.smoothedSteerAxis = 0;
    this.hardLockTimer = 0;
    this.uTurnSign = 0;
    this.jumpStartX = x;
    this.jumpStartZ = z;
    this.jumpRampId = null;
    this.rampCooldown = 0;
    this.landingSquish = 0;
    this.lastDriftSign = 0;
    this.lastDriftSignAge = 99;
    this.transitionCooldown = 0;
    this.wallTapCooldown = 0;
  }

  public addNitro(amount: number): void {
    this.state.nitro = clamp(this.state.nitro + amount, 0, this.state.maxNitro);
  }

  public applyImpulse(ix: number, iz: number): void {
    const invMass = 1 / Math.max(0.5, this.spec.tuning.mass);
    this.state.vx += ix * invMass;
    this.state.vz += iz * invMass;
  }

  public update(
    input: InputState,
    rawDt: number,
    colliders: BoxCollider[],
    options?: PhysicsStepOptions
  ): PhysicsStepResult {
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0, 0, 0.05);
    const inDriftZone = options?.inDriftZone ?? false;
    const shieldActive = options?.shieldActive ?? false;
    const steerSens = clamp(
      Number.isFinite(options?.steeringSensitivity)
        ? (options!.steeringSensitivity as number)
        : 1.0,
      0.6,
      1.4
    );
    const steerSensSqrt = Math.sqrt(steerSens);
    const driftParams = getDriftStyleParams(options?.driftStyle);
    const armorLevel = clamp(options?.armorLevel ?? 0, 0, 3);
    const heavyCrashCancelSpeed = 13.5 + armorLevel * 2.5;
    const jumpRamps = options?.jumpRamps;
    const traffic = options?.traffic;

    const s = this.state;
    const t = this.spec.tuning;
    s.inDriftZone = inDriftZone;

    if (
      typeof options?.maxNitro === 'number' &&
      Number.isFinite(options.maxNitro) &&
      options.maxNitro > 0
    ) {
      s.maxNitro = options.maxNitro;
      if (s.nitro > s.maxNitro) s.nitro = s.maxNitro;
    }

    let bankedCash = 0;
    let bankedMultiplier = 1;
    let driftCancelled = false;
    let cancelledCash = 0;
    let collisionIntensity = 0;
    let collisionPoint: { x: number; z: number } | null = null;
    let collisionNormal: { x: number; z: number } | null = null;
    let multiplierUp = 0;
    let jumpLaunched: JumpRamp | null = null;
    let jumpLandedMeters = 0;
    let jumpLandedRampId: string | null = null;
    let trafficHit: { id: string; intensity: number; pushX: number; pushZ: number } | null = null;
    let skillCombo: SkillComboEvent | null = null;

    if (dt <= 0) {
      return {
        state: s,
        bankedCash,
        bankedMultiplier,
        driftCancelled,
        cancelledCash,
        collisionIntensity,
        collisionPoint,
        collisionNormal,
        multiplierUp,
        jumpLaunched,
        jumpLandedMeters,
        jumpLandedRampId,
        trafficHit,
        skillCombo,
      };
    }

    if (this.collisionCooldown > 0) {
      this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
    }
    if (this.rampCooldown > 0) {
      this.rampCooldown = Math.max(0, this.rampCooldown - dt);
    }
    if (this.transitionCooldown > 0) {
      this.transitionCooldown = Math.max(0, this.transitionCooldown - dt);
    }
    if (this.wallTapCooldown > 0) {
      this.wallTapCooldown = Math.max(0, this.wallTapCooldown - dt);
    }
    this.lastDriftSignAge = Math.min(99, this.lastDriftSignAge + dt);
    if (this.landingSquish > 0.001) {
      this.landingSquish *= Math.exp(-11 * dt);
      if (this.landingSquish < 0.001) this.landingSquish = 0;
    }

    // 1. Local basis vectors (heading = 0 -> +Z forward, +X left, -X right)
    const sinH = Math.sin(s.heading);
    const cosH = Math.cos(s.heading);
    const fwdX = sinH;
    const fwdZ = cosH;
    const rightX = -cosH;
    const rightZ = sinH;

    // Decompose current velocity
    let forwardSpeed = s.vx * fwdX + s.vz * fwdZ;
    let lateralSpeed = s.vx * rightX + s.vz * rightZ;
    const speedPre = Math.hypot(s.vx, s.vz);

    const slipPre =
      speedPre > 2.5 ? Math.atan2(lateralSpeed, Math.abs(forwardSpeed) + 0.5) : 0;
    const absSlipPre = Math.abs(slipPre);

    // 1b. Resolve steering input:
    //     Mode A: 360° screen-space targetHeading (mobile virtual thumbstick)
    //     Mode B: continuous analog steerAxis or smoothed left/right button/keyboard steering
    const isReversing = forwardSpeed < -0.6;
    const usingTargetHeading =
      input.targetHeading != null &&
      Number.isFinite(input.targetHeading) &&
      !isReversing;

    let steerInput = 0;
    let headingDelta = 0;
    let snapLockHeading = false;
    const TARGET_DEADZONE = 0.087; // ~5 degrees

    if (usingTargetHeading) {
      const stickMag = clamp(input.stickMagnitude ?? 1, 0, 1);
      // During active handbrake drift with stick, reference a blend of nose & travel direction
      // so the car holds a juicy slide while arcing cleanly toward the stick aim!
      const driftAimRef =
        input.handbrake && speedPre > 10 && absSlipPre > 0.12 && !s.isAirborne
          ? wrapAngle(s.heading - slipPre * 0.42)
          : s.heading;

      let delta = wrapAngle((input.targetHeading as number) - driftAimRef);

      // Hysteresis across the ±PI seam so 180° U-turns commit cleanly without jittering
      if (Math.abs(delta) > 2.75) {
        if (this.uTurnSign === 0) {
          this.uTurnSign = delta >= 0 ? 1 : -1;
        }
        delta = this.uTurnSign * Math.abs(delta);
      } else if (Math.abs(delta) < 2.55) {
        this.uTurnSign = 0;
      }

      headingDelta = delta;
      const absDelta = Math.abs(delta);

      if (absDelta <= TARGET_DEADZONE) {
        steerInput = 0;
        snapLockHeading = !input.handbrake;
      } else {
        const magScale = Math.min(1, stickMag * 1.15);
        steerInput = clamp(delta / 0.58, -1, 1) * magScale;
        snapLockHeading = !input.handbrake && absDelta < 0.25;
      }
      this.smoothedSteerAxis = steerInput;
    } else {
      this.uTurnSign = 0;
      const rawAxis =
        input.steerAxis != null && Number.isFinite(input.steerAxis)
          ? clamp(input.steerAxis, -1, 1)
          : (input.left ? 1 : 0) - (input.right ? 1 : 0);

      if (Math.abs(rawAxis) < 0.001) {
        this.smoothedSteerAxis = lerp(
          this.smoothedSteerAxis,
          0,
          1 - Math.exp(-22 * dt)
        );
        if (Math.abs(this.smoothedSteerAxis) < 0.01) this.smoothedSteerAxis = 0;
      } else if (rawAxis * this.smoothedSteerAxis < 0) {
        this.smoothedSteerAxis = rawAxis * 0.45;
      } else {
        this.smoothedSteerAxis = lerp(
          this.smoothedSteerAxis,
          rawAxis,
          1 - Math.exp(-14 * steerSensSqrt * dt)
        );
      }
      steerInput = this.smoothedSteerAxis;
    }

    // 2. Nitro boost & configurable Auto-Gas cruise speed (throttleScale)
    const throttleScale = clamp(
      Number.isFinite(input.throttleScale) ? (input.throttleScale as number) : 1.0,
      0.3,
      1.0
    );
    const wantsNitro = input.nitro && s.nitro > 0.5 && (input.throttle || forwardSpeed > 4);
    s.isBoosting = wantsNitro;
    if (s.isBoosting) {
      s.nitro = Math.max(0, s.nitro - 27 * dt);
    } else {
      s.nitro = Math.min(s.maxNitro, s.nitro + 2.4 * dt);
    }

    const boostSpeedMult = s.isBoosting ? 1 + (t.nitroPower - 1) * 0.62 : 1;
    const boostAccelMult = s.isBoosting ? t.nitroPower : 1;
    const effectiveMaxSpeed = t.maxSpeed * boostSpeedMult;
    const usingCruiseThrottle = !s.isBoosting && throttleScale < 0.99;
    const targetMaxSpeed = usingCruiseThrottle ? t.maxSpeed * throttleScale : effectiveMaxSpeed;
    const throttleAccelScale = usingCruiseThrottle ? 0.55 + 0.45 * throttleScale : 1.0;
    const reverseMaxSpeed = t.maxSpeed * 0.4;

    // 3. Planted normal cornering vs intentional juicy drift transition (ground only)
    const handbrakeDrift = !s.isAirborne && input.handbrake && speedPre > 7.0;

    if (
      !s.isAirborne &&
      !input.handbrake &&
      Math.abs(steerInput) > 0.85 &&
      speedPre > 26 &&
      forwardSpeed > 12
    ) {
      this.hardLockTimer += dt;
    } else {
      this.hardLockTimer = Math.max(0, this.hardLockTimer - dt * 3.5);
    }
    const powerOversteer = !s.isAirborne && this.hardLockTimer > 0.18;

    const sustainingDrift =
      !s.isAirborne &&
      this.driftBlend > 0.42 &&
      absSlipPre > 0.25 &&
      speedPre > 11.0 &&
      forwardSpeed > 2.0 &&
      Math.abs(steerInput) > 0.35;

    let targetDriftBlend = 0;
    if (handbrakeDrift) {
      targetDriftBlend = 1.0;
    } else if (sustainingDrift) {
      targetDriftBlend = 0.88;
    } else if (powerOversteer) {
      targetDriftBlend = 0.78;
    }

    const blendRate = targetDriftBlend > this.driftBlend ? (handbrakeDrift ? 12.5 : 4.8) : 5.4;
    this.driftBlend = lerp(this.driftBlend, targetDriftBlend, 1 - Math.exp(-blendRate * dt));

    // 4. Longitudinal acceleration, braking, reverse, drift sustain thrust (or airborne carry!)
    if (!s.isAirborne) {
      if (input.throttle || s.isBoosting) {
        if (forwardSpeed < 0) {
          forwardSpeed += t.accel * 2.4 * dt;
        } else if (forwardSpeed < targetMaxSpeed) {
          const speedRatio = clamp(forwardSpeed / Math.max(1, targetMaxSpeed), 0, 1.35);
          const powerCurve = 1.15 - 0.68 * speedRatio * speedRatio;
          const driftThrust = this.driftBlend > 0.35 && absSlipPre > 0.18 ? t.driftBoost : 1.0;
          const accelForce =
            t.accel * boostAccelMult * throttleAccelScale * driftThrust * Math.max(0.18, powerCurve);
          forwardSpeed += accelForce * dt;
          if (usingCruiseThrottle && forwardSpeed > targetMaxSpeed) {
            forwardSpeed = targetMaxSpeed;
          }
        }
      } else if (input.brake) {
        if (forwardSpeed > 1.4) {
          forwardSpeed -= t.accel * 2.05 * dt;
          if (forwardSpeed < 0) forwardSpeed = 0;
        } else {
          forwardSpeed -= t.accel * 0.88 * dt;
          if (forwardSpeed < -reverseMaxSpeed) {
            forwardSpeed = lerp(forwardSpeed, -reverseMaxSpeed, 1 - Math.exp(-6 * dt));
          }
        }
      } else {
        const coastDrag = Math.exp(-1.55 * dt);
        forwardSpeed *= coastDrag;
        if (Math.abs(forwardSpeed) < 0.18) forwardSpeed = 0;
      }

      if (input.handbrake && forwardSpeed > 6) {
        forwardSpeed *= Math.exp(-driftParams.handbrakeScrub * dt);
      }

      if (forwardSpeed > targetMaxSpeed) {
        const capDecayRate = usingCruiseThrottle ? 2.8 : 3.4;
        forwardSpeed = lerp(forwardSpeed, targetMaxSpeed, 1 - Math.exp(-capDecayRate * dt));
      }
    } else {
      // Airborne: preserve horizontal flight momentum with tiny nitro midair boost + negligible air drag
      const airDrag = Math.exp(-0.18 * dt);
      forwardSpeed *= airDrag;
      if (s.isBoosting && forwardSpeed < effectiveMaxSpeed * 1.1) {
        forwardSpeed += t.accel * 0.35 * dt;
      }
    }

    // 5. Steering & angular velocity with driftStyle stabilizer
    const speedSteerFactor =
      speedPre > 0.5 || input.throttle || input.brake
        ? clamp(speedPre / 4.2, 0.28, 1)
        : 0;
    const reverseSign = isReversing ? -1 : 1;

    const driftTurnBonus = 1 + this.driftBlend * 0.24 + (handbrakeDrift ? 0.24 : 0);
    const highSpeedStability = 1 - clamp((speedPre - 38) / 90, 0, 0.2);
    const maxSafeAngularVel = t.turnRate * 1.55;
    const airControlScale = s.isAirborne ? 0.16 : 1.0;

    let desiredAngularVel = clamp(
      steerInput *
        t.turnRate *
        steerSens *
        driftTurnBonus *
        highSpeedStability *
        speedSteerFactor *
        reverseSign *
        airControlScale,
      -maxSafeAngularVel,
      maxSafeAngularVel
    );

    // Automatic drift-angle stabilizer tuned to active driftStyle ('tight' | 'balanced' | 'loose' | 'pro')
    if (!s.isAirborne && speedPre > 8 && forwardSpeed > 1 && absSlipPre > 0.14) {
      const slipSign = Math.sign(slipPre);

      if (absSlipPre > driftParams.comfortSlip) {
        const excess =
          (absSlipPre - driftParams.comfortSlip) /
          Math.max(0.15, driftParams.maxSlip - driftParams.comfortSlip);
        if (Math.sign(desiredAngularVel) === slipSign) {
          desiredAngularVel *= clamp(1 - excess * 0.76 * driftParams.stabilizerScale, 0.12, 1);
        }
        desiredAngularVel -= slipSign * clamp(excess, 0, 1.6) * 1.55 * driftParams.stabilizerScale;
      }

      if (Math.abs(steerInput) < 0.04) {
        desiredAngularVel -= slipSign * Math.min(absSlipPre, 0.9) * 1.4 * driftParams.selfStraightenScale;
      }
    }

    const baseYawResp = snapLockHeading
      ? 19.0
      : handbrakeDrift
        ? 12.5
        : usingTargetHeading
          ? 12.0
          : 10.2;
    const yawResponsiveness = baseYawResp * steerSensSqrt;

    if (snapLockHeading && !s.isAirborne) {
      const maxNoOvershoot = Math.abs(headingDelta) / Math.max(dt * 3.5, 0.08);
      if (Math.abs(desiredAngularVel) > maxNoOvershoot) {
        desiredAngularVel = Math.sign(headingDelta) * maxNoOvershoot;
      }
    }

    s.angularVel = lerp(
      s.angularVel,
      desiredAngularVel,
      1 - Math.exp(-yawResponsiveness * dt)
    );

    if (snapLockHeading && !s.isAirborne && Math.abs(headingDelta) <= TARGET_DEADZONE) {
      s.angularVel *= Math.exp(-16 * dt);
    }

    if (speedPre < 0.35 && !input.throttle && !input.brake) {
      s.angularVel *= Math.exp(-12 * dt);
    }

    s.heading = wrapAngle(s.heading + s.angularVel * dt);

    // 6. Recompute velocity in updated heading frame & apply ground grip/drift or airborne flight
    const nSin = Math.sin(s.heading);
    const nCos = Math.cos(s.heading);
    const nFwdX = nSin;
    const nFwdZ = nCos;
    const nRightX = -nCos;
    const nRightZ = nSin;

    const oldWorldVx = fwdX * forwardSpeed + rightX * lateralSpeed;
    const oldWorldVz = fwdZ * forwardSpeed + rightZ * lateralSpeed;

    let newForward = oldWorldVx * nFwdX + oldWorldVz * nFwdZ;
    let newLateral = oldWorldVx * nRightX + oldWorldVz * nRightZ;

    if (!s.isAirborne) {
      // Kick the rear out cleanly when initiating a handbrake drift (scaled by driftStyle)
      if (handbrakeDrift && Math.abs(steerInput) > 0.25 && Math.abs(newLateral) < 19) {
        newLateral +=
          Math.sign(steerInput) *
          clamp(Math.abs(steerInput) * 1.25, 0.4, 1) *
          11.5 *
          driftParams.handbrakeKickScale *
          dt;
      }

      // Lateral friction: planted grip (13.5) vs driftStyle-modulated drift damping
      const gripLateralDamp = 13.5;
      const baseDriftDamp = handbrakeDrift
        ? 1.15 + t.driftGrip * 0.9
        : 1.55 + t.driftGrip * 2.15;
      const driftLateralDamp = baseDriftDamp * driftParams.driftGripScale;
      const lateralDamp = lerp(gripLateralDamp, driftLateralDamp, this.driftBlend);
      newLateral *= Math.exp(-lateralDamp * dt);

      const maxLatRatio =
        options?.driftStyle === 'pro'
          ? 2.65
          : options?.driftStyle === 'loose'
            ? 2.1
            : options?.driftStyle === 'tight'
              ? 1.15
              : 1.65;
      const maxLatForSpeed = Math.max(9.0, Math.abs(newForward) * maxLatRatio);
      newLateral = clamp(newLateral, -maxLatForSpeed, maxLatForSpeed);

      // Drift momentum carry (respects Auto-Gas cruiseCap when throttleScale < 1.0)
      if (this.driftBlend > 0.35 && input.throttle && newForward > 5) {
        const carrySpeed = Math.hypot(newForward, newLateral);
        const wideCarryMode = options?.driftStyle === 'loose' || options?.driftStyle === 'pro';
        const carryCap = targetMaxSpeed * (usingCruiseThrottle ? 0.96 : wideCarryMode ? 0.94 : 0.86);
        if (carrySpeed < carryCap) {
          const maxCarryStep = wideCarryMode ? 36.0 : 16.0;
          newForward += Math.min(Math.abs(newLateral) * 0.38 * driftParams.carryBoost, maxCarryStep) * dt;
        }
      }

      s.vx = nFwdX * newForward + nRightX * newLateral;
      s.vz = nFwdZ * newForward + nRightZ * newLateral;
    } else {
      // Airborne: preserve world-space horizontal trajectory cleanly
      s.vx = oldWorldVx * Math.exp(-0.18 * dt);
      s.vz = oldWorldVz * Math.exp(-0.18 * dt);
    }

    // 7. Substepped movement + AABB wall resolution + traffic circle-vs-circle collisions
    const moveDist = Math.hypot(s.vx, s.vz) * dt;
    const substeps = moveDist > 0.85 ? Math.min(4, Math.ceil(moveDist / 0.85)) : 1;
    const subDt = dt / substeps;

    let maxImpactSpeed = 0;
    let glanceNormalX = 0;
    let glanceNormalZ = 0;
    let hasWallGlance = false;

    for (let step = 0; step < substeps; step++) {
      s.x += s.vx * subDt;
      s.z += s.vz * subDt;

      // Resolve world outer boundaries cleanly
      const boundLimit = WORLD_HALF_SIZE - WORLD_MARGIN;
      if (s.x < -boundLimit) {
        const imp = -s.vx;
        s.x = -boundLimit;
        if (s.vx < 0) s.vx = -s.vx * 0.35;
        hasWallGlance = true;
        glanceNormalX = 1;
        glanceNormalZ = 0;
        if (imp > maxImpactSpeed) {
          maxImpactSpeed = imp;
          collisionNormal = { x: 1, z: 0 };
          collisionPoint = { x: -boundLimit, z: s.z };
        }
      } else if (s.x > boundLimit) {
        const imp = s.vx;
        s.x = boundLimit;
        if (s.vx > 0) s.vx = -s.vx * 0.35;
        hasWallGlance = true;
        glanceNormalX = -1;
        glanceNormalZ = 0;
        if (imp > maxImpactSpeed) {
          maxImpactSpeed = imp;
          collisionNormal = { x: -1, z: 0 };
          collisionPoint = { x: boundLimit, z: s.z };
        }
      }

      if (s.z < -boundLimit) {
        const imp = -s.vz;
        s.z = -boundLimit;
        if (s.vz < 0) s.vz = -s.vz * 0.35;
        hasWallGlance = true;
        glanceNormalX = 0;
        glanceNormalZ = 1;
        if (imp > maxImpactSpeed) {
          maxImpactSpeed = imp;
          collisionNormal = { x: 0, z: 1 };
          collisionPoint = { x: s.x, z: -boundLimit };
        }
      } else if (s.z > boundLimit) {
        const imp = s.vz;
        s.z = boundLimit;
        if (s.vz > 0) s.vz = -s.vz * 0.35;
        hasWallGlance = true;
        glanceNormalX = 0;
        glanceNormalZ = -1;
        if (imp > maxImpactSpeed) {
          maxImpactSpeed = imp;
          collisionNormal = { x: 0, z: -1 };
          collisionPoint = { x: s.x, z: boundLimit };
        }
      }

      // Two solver passes handle building corners cleanly
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < colliders.length; i++) {
          const box = colliders[i];
          // Allow jumping cleanly OVER low obstacles when high enough in 3D air!
          if (s.isAirborne && s.y > box.height + 0.2) {
            continue;
          }
          if (
            s.x + CAR_COLLISION_RADIUS < box.minX ||
            s.x - CAR_COLLISION_RADIUS > box.maxX ||
            s.z + CAR_COLLISION_RADIUS < box.minZ ||
            s.z - CAR_COLLISION_RADIUS > box.maxZ
          ) {
            continue;
          }

          const qx = clamp(s.x, box.minX, box.maxX);
          const qz = clamp(s.z, box.minZ, box.maxZ);
          const dx = s.x - qx;
          const dz = s.z - qz;
          const distSq = dx * dx + dz * dz;

          if (distSq >= CAR_COLLISION_RADIUS * CAR_COLLISION_RADIUS) {
            continue;
          }

          let nx = 0;
          let nz = 0;
          let penetration = 0;

          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            nx = dx / dist;
            nz = dz / dist;
            penetration = CAR_COLLISION_RADIUS - dist;
          } else {
            const dMinX = Math.abs(s.x - box.minX);
            const dMaxX = Math.abs(box.maxX - s.x);
            const dMinZ = Math.abs(s.z - box.minZ);
            const dMaxZ = Math.abs(box.maxZ - s.z);
            const minD = Math.min(dMinX, dMaxX, dMinZ, dMaxZ);
            if (minD === dMinX) {
              nx = -1;
              nz = 0;
              penetration = dMinX + CAR_COLLISION_RADIUS;
            } else if (minD === dMaxX) {
              nx = 1;
              nz = 0;
              penetration = dMaxX + CAR_COLLISION_RADIUS;
            } else if (minD === dMinZ) {
              nx = 0;
              nz = -1;
              penetration = dMinZ + CAR_COLLISION_RADIUS;
            } else {
              nx = 0;
              nz = 1;
              penetration = dMaxZ + CAR_COLLISION_RADIUS;
            }
          }

          s.x += nx * (penetration + 0.005);
          s.z += nz * (penetration + 0.005);

          const vn = s.vx * nx + s.vz * nz;
          if (vn < 0) {
            const impact = -vn;
            const restitution = impact > 10 ? 0.34 : 0.18;
            s.vx -= (1 + restitution) * vn * nx;
            s.vz -= (1 + restitution) * vn * nz;
            const vnAfter = s.vx * nx + s.vz * nz;
            const tx = -nz;
            const tz = nx;
            const vt = s.vx * tx + s.vz * tz;
            const slideKeep = 0.88;
            s.vx = vnAfter * nx + vt * slideKeep * tx;
            s.vz = vnAfter * nz + vt * slideKeep * tz;

            hasWallGlance = true;
            glanceNormalX = nx;
            glanceNormalZ = nz;

            if (impact > maxImpactSpeed) {
              maxImpactSpeed = impact;
              collisionNormal = { x: nx, z: nz };
              collisionPoint = { x: qx, z: qz };
            }
          }
        }
      }
    }

    // 7b. Circle-vs-circle collisions against AI traffic & rival cars (skipped if soaring overhead!)
    if (traffic && traffic.length > 0 && s.y < 2.2) {
      const playerMass = Math.max(0.7, t.mass);
      for (let i = 0; i < traffic.length; i++) {
        const obs = traffic[i];
        const minDist = CAR_COLLISION_RADIUS + Math.max(0.8, obs.radius);
        const dx = s.x - obs.x;
        const dz = s.z - obs.z;
        const distSq = dx * dx + dz * dz;
        if (distSq >= minDist * minDist) continue;

        let nx = 1;
        let nz = 0;
        let dist = 0;
        if (distSq > 1e-6) {
          dist = Math.sqrt(distSq);
          nx = dx / dist;
          nz = dz / dist;
        }
        const penetration = minDist - dist;
        // Separate cleanly (heavier player cars push through more decisively)
        const pushBack = penetration * clamp(0.85 / playerMass, 0.45, 0.95);
        s.x += nx * (pushBack + 0.01);
        s.z += nz * (pushBack + 0.01);

        const relVx = s.vx - obs.vx;
        const relVz = s.vz - obs.vz;
        const relVn = relVx * nx + relVz * nz;

        if (relVn < 0) {
          const closing = -relVn;
          // Mass-weighted elastic response: player bounces back less when armored/heavy
          const playerBounceFactor = clamp(1.0 / (0.65 + playerMass * 0.55), 0.42, 0.92);
          s.vx -= relVn * (1.18 * playerBounceFactor) * nx;
          s.vz -= relVn * (1.18 * playerBounceFactor) * nz;

          // Knockback impulse transferred to the hit traffic vehicle
          const knockSpeed = clamp(closing * (0.72 + playerMass * 0.32), 7, 34);
          const pushX = -nx * knockSpeed;
          const pushZ = -nz * knockSpeed;
          const hitIntensity = clamp(closing / 26, 0.16, 1.0);

          if (!trafficHit || hitIntensity > trafficHit.intensity) {
            trafficHit = {
              id: obs.id,
              intensity: hitIntensity,
              pushX,
              pushZ,
            };
          }

          if (closing > maxImpactSpeed) {
            maxImpactSpeed = closing;
            collisionNormal = { x: nx, z: nz };
            collisionPoint = { x: obs.x + nx * obs.radius, z: obs.z + nz * obs.radius };
          }
        }
      }
    }

    // Gentle wall-glance tangent alignment (~12%) so shallow scrapes glide cleanly along walls!
    if (hasWallGlance && !s.isAirborne && forwardSpeed > 1.0) {
      const tx = -glanceNormalZ;
      const tz = glanceNormalX;
      const fwdDotN = nFwdX * glanceNormalX + nFwdZ * glanceNormalZ;
      const fwdDotT = nFwdX * tx + nFwdZ * tz;
      if (fwdDotN < -0.05 && Math.abs(fwdDotT) > 0.25) {
        const signT = fwdDotT >= 0 ? 1 : -1;
        const tangentHeading = Math.atan2(tx * signT, tz * signT);
        const alignDiff = wrapAngle(tangentHeading - s.heading);
        s.heading = wrapAngle(s.heading + alignDiff * 0.12);
      }
    }

    // Evaluate collision intensity & drift cancellation (armorLevel raises heavy impact threshold!)
    if (maxImpactSpeed > 5.5 && this.collisionCooldown <= 0) {
      collisionIntensity = clamp((maxImpactSpeed - 5.5) / 26, 0.12, 1.0);
      this.collisionCooldown = 0.14;

      if (maxImpactSpeed > heavyCrashCancelSpeed && !shieldActive && s.driftCash >= 8) {
        driftCancelled = true;
        cancelledCash = Math.round(s.driftCash * s.driftMultiplier);
        s.driftCash = 0;
        s.driftMultiplier = 1;
        s.driftRingProgress = 0;
        s.driftDuration = 0;
        s.driftComboTimer = 0;
      }
    }

    // 7c. 3D Vertical Jump Ramp Detection, Airborne Flight & Touchdown!
    const speedAfterCollision = Math.hypot(s.vx, s.vz);

    if (!s.isAirborne) {
      let ridingRampDeck = false;
      if (jumpRamps && jumpRamps.length > 0 && speedAfterCollision > 1.5) {
        for (let i = 0; i < jumpRamps.length; i++) {
          const ramp = jumpRamps[i];
          const dx = s.x - ramp.x;
          const dz = s.z - ramp.z;
          const rSin = Math.sin(ramp.heading);
          const rCos = Math.cos(ramp.heading);
          // Ramp forward = (rSin, rCos), ramp left (+X local) = (rCos, -rSin)
          const localZ = dx * rSin + dz * rCos;
          const localX = dx * rCos - dz * rSin;

          const halfW = ramp.width * 0.58;
          const halfL = ramp.length * 0.56;
          if (Math.abs(localX) > halfW || localZ < -halfL || localZ > halfL + 1.4) {
            continue;
          }

          const velDot = (s.vx * rSin + s.vz * rCos) / Math.max(0.01, speedAfterCollision);
          if (velDot <= 0.45) continue;

          const u = clamp((localZ + ramp.length * 0.5) / Math.max(1, ramp.length), 0, 1.25);
          const launchRad = clamp(ramp.launchAngleDeg, 12, 42) * (Math.PI / 180);
          const deckHeight = Math.min(2.3, Math.tan(launchRad) * ramp.length * 0.5 * clamp(u, 0, 1));

          if (this.rampCooldown <= 0 && speedAfterCollision >= ramp.minSpeed && u >= 0.48) {
            // LAUNCH INTO 3D AIR!
            const launchVy = clamp(
              Math.max(10.8, speedAfterCollision * Math.sin(launchRad) * 1.18),
              10.8,
              25.5
            );
            // Subtle heroic carry boost off the lip
            if (speedAfterCollision < effectiveMaxSpeed * 1.12) {
              s.vx *= 1.06;
              s.vz *= 1.06;
            }
            s.y = Math.max(s.y, deckHeight, 0.42);
            s.vy = launchVy;
            s.isAirborne = true;
            s.airTime = 0;
            s.airPitch = -clamp(launchRad * 0.85, 0.14, 0.44);
            this.jumpStartX = s.x;
            this.jumpStartZ = s.z;
            this.jumpRampId = ramp.id;
            this.rampCooldown = 0.65;
            jumpLaunched = ramp;
            ridingRampDeck = true;
            break;
          } else if (u < 1.05) {
            // Climbing smoothly up the wedge deck toward the lip
            s.y = Math.max(s.y, deckHeight);
            s.airPitch = lerp(s.airPitch, -launchRad * 0.72, 1 - Math.exp(-16 * dt));
            ridingRampDeck = true;
            break;
          }
        }
      }

      if (!ridingRampDeck) {
        if (s.y > 0) {
          s.y = lerp(s.y, 0, 1 - Math.exp(-20 * dt));
          if (s.y < 0.015) s.y = 0;
        }
        s.airPitch = lerp(s.airPitch, 0, 1 - Math.exp(-14 * dt));
      }
    } else {
      // Airborne flight integration
      s.vy -= JUMP_GRAVITY * dt;
      s.y += s.vy * dt;
      s.airTime += dt;

      // Dynamic nose pitch follows vertical flight arc (nose up rising, gently dips descending)
      const targetAirPitch = clamp(
        -Math.atan2(s.vy, Math.max(12, speedAfterCollision)) * 0.82,
        -0.46,
        0.34
      );
      s.airPitch = lerp(s.airPitch, targetAirPitch, 1 - Math.exp(-8.5 * dt));

      if (s.y <= 0) {
        // TOUCHDOWN!
        s.y = 0;
        s.vy = 0;
        s.isAirborne = false;
        const distMeters = Math.round(Math.hypot(s.x - this.jumpStartX, s.z - this.jumpStartZ));
        if (s.airTime >= 0.24 && distMeters >= 5) {
          jumpLandedMeters = distMeters;
          jumpLandedRampId = this.jumpRampId;
        }
        this.landingSquish = 0.088;
        s.airTime = 0;
        this.jumpRampId = null;
      }
    }

    // 8. Final speed / slip measurements for state & drift engine
    const fSin = Math.sin(s.heading);
    const fCos = Math.cos(s.heading);
    s.forwardSpeed = s.vx * fSin + s.vz * fCos;
    s.lateralSpeed = s.vx * -fCos + s.vz * fSin;
    s.speed = Math.hypot(s.vx, s.vz);
    s.speedKmh = Math.round(s.speed * SPEED_TO_KMH);

    const slipRad =
      s.speed > 4.0 ? Math.atan2(s.lateralSpeed, Math.abs(s.forwardSpeed) + 0.001) : 0;
    const rawAngleDeg = Math.abs(slipRad) * (180 / Math.PI);
    s.driftAngleDeg = !s.isAirborne && s.speed > 4.5 ? Math.min(89, Math.round(rawAngleDeg)) : 0;

    // Hysteresis on isDrifting makes combos feel juicy and uninterrupted (grounded only)
    const enterDrift = !s.isAirborne && s.speed > 8.5 && rawAngleDeg >= 13.0 && s.forwardSpeed > -2.5;
    const stayDrift =
      !s.isAirborne &&
      s.isDrifting &&
      s.speed > 6.5 &&
      rawAngleDeg >= 9.5 &&
      s.forwardSpeed > -2.5;
    s.isDrifting = !driftCancelled && (enterDrift || stayDrift);

    // 9. Drift Combo, 4-Ring Multiplier, Skill Combos & Banking Engine
    const zoneBonus = inDriftZone ? 1.5 : 1.0;

    if (driftCancelled || collisionIntensity > 0.25) {
      this.lastDriftSign = 0;
      this.lastDriftSignAge = 99;
    }

    if (s.isDrifting) {
      s.driftDuration += dt;
      s.driftComboTimer = DRIFT_GRACE_DURATION;

      const angleFactor = clamp((rawAngleDeg - 8) / 38, 0.25, 1.68);
      const speedFactor = clamp(s.speed / 24, 0.35, 1.85);

      const cashRate =
        34 * angleFactor * speedFactor * t.driftScoreMult * zoneBonus * driftParams.scoreMult;
      s.driftCash += cashRate * dt;

      const prevMult = s.driftMultiplier;
      const ringRate = 0.42 * angleFactor * clamp(s.speed / 24, 0.45, 1.55) * zoneBonus;
      s.driftRingProgress = clamp(s.driftRingProgress + ringRate * dt, 0, MAX_RINGS);
      s.driftMultiplier = Math.min(MAX_MULTIPLIER, 1 + Math.floor(s.driftRingProgress + 1e-6));

      if (s.driftMultiplier > prevMult) {
        multiplierUp = s.driftMultiplier;
      }

      if (!s.isBoosting) {
        const nitroGain = 13.5 * angleFactor * (inDriftZone ? 1.35 : 1.0) * Math.max(1, t.driftScoreMult * 0.9);
        s.nitro = Math.min(s.maxNitro, s.nitro + nitroGain * dt);
      }

      // 9b. Skill Combo #1: TRANSITION (+$150) on clean left<->right switchback within 1.25s
      if (rawAngleDeg >= 22 && s.speedKmh >= 32 && collisionIntensity === 0) {
        const curSign = slipRad >= 0 ? 1 : -1;
        if (
          this.lastDriftSign !== 0 &&
          curSign !== this.lastDriftSign &&
          this.lastDriftSignAge <= 1.25 &&
          this.transitionCooldown <= 0
        ) {
          skillCombo = {
            kind: 'transition',
            cash: 150,
            label: 'TRANSITION! +$150',
            x: s.x,
            z: s.z,
          };
          this.transitionCooldown = 2.0;
        }
        this.lastDriftSign = curSign;
        this.lastDriftSignAge = 0;
      }

      // 9c. Skill Combo #2: WALL TAP (+$200) when rear bumper glides within 2.6u of a collider without hitting it!
      if (
        !skillCombo &&
        rawAngleDeg >= 26 &&
        s.speedKmh >= 35 &&
        collisionIntensity === 0 &&
        this.wallTapCooldown <= 0
      ) {
        const bumperX = s.x - fSin * 2.2;
        const bumperZ = s.z - fCos * 2.2;
        const tapRadiusSq = 2.6 * 2.6;
        for (let i = 0; i < colliders.length; i++) {
          const box = colliders[i];
          if (
            bumperX + 2.6 < box.minX ||
            bumperX - 2.6 > box.maxX ||
            bumperZ + 2.6 < box.minZ ||
            bumperZ - 2.6 > box.maxZ
          ) {
            continue;
          }
          const qx = clamp(bumperX, box.minX, box.maxX);
          const qz = clamp(bumperZ, box.minZ, box.maxZ);
          const dSq = (bumperX - qx) * (bumperX - qx) + (bumperZ - qz) * (bumperZ - qz);
          if (dSq <= tapRadiusSq) {
            skillCombo = {
              kind: 'wallTap',
              cash: 200,
              label: 'WALL TAP! +$200',
              x: bumperX,
              z: bumperZ,
            };
            this.wallTapCooldown = 2.5;
            break;
          }
        }
      }
    } else if (s.driftCash > 0) {
      // Pause combo grace timer decay while soaring off a stunt ramp so jump-to-drift chains work!
      if (!s.isAirborne) {
        s.driftComboTimer = Math.max(0, s.driftComboTimer - dt);
      }
      if (s.driftComboTimer <= 0) {
        if (s.driftCash >= 5) {
          bankedCash = Math.round(s.driftCash * s.driftMultiplier);
          bankedMultiplier = s.driftMultiplier;
        }
        s.driftCash = 0;
        s.driftMultiplier = 1;
        s.driftRingProgress = 0;
        s.driftDuration = 0;
        s.driftComboTimer = 0;
      }
    } else {
      s.driftDuration = 0;
      s.driftMultiplier = 1;
      s.driftRingProgress = 0;
      s.driftComboTimer = 0;
    }

    // 10. Visual suspension (pitch + landing squish, roll), front wheel steering, and wheel spin
    let targetSteer = steerInput * 0.46;
    if (s.isDrifting && Math.abs(slipRad) > 0.3) {
      const counterHint = -Math.sign(slipRad) * clamp((Math.abs(slipRad) - 0.25) * 0.52, 0, 0.44);
      targetSteer = lerp(targetSteer, counterHint, 0.55);
    }
    s.steerAngle = lerp(s.steerAngle, clamp(targetSteer, -0.52, 0.52), 1 - Math.exp(-14 * dt));

    const longAccel = (s.forwardSpeed - this.prevForwardSpeed) / dt;
    this.prevForwardSpeed = s.forwardSpeed;
    const boostPitchKick = s.isBoosting ? -0.045 : 0;
    const targetPitch = clamp(
      -longAccel * 0.0022 + boostPitchKick + this.landingSquish,
      -0.095,
      0.12
    );
    s.pitch = lerp(s.pitch, targetPitch, 1 - Math.exp(-10 * dt));

    const lateralLoad = s.isAirborne
      ? 0
      : s.angularVel * Math.min(Math.abs(s.forwardSpeed), 35) * 0.0022 +
        s.lateralSpeed * 0.0055;
    const targetRoll = clamp(lateralLoad, -0.17, 0.17);
    s.roll = lerp(s.roll, targetRoll, 1 - Math.exp(-9 * dt));

    const wheelRadius = 0.42;
    const spinSpeed = s.forwardSpeed + (input.throttle && s.isDrifting ? 14 : 0);
    s.wheelSpin = (s.wheelSpin + (spinSpeed / wheelRadius) * dt) % (Math.PI * 200);

    return {
      state: s,
      bankedCash,
      bankedMultiplier,
      driftCancelled,
      cancelledCash,
      collisionIntensity,
      collisionPoint,
      collisionNormal,
      multiplierUp,
      jumpLaunched,
      jumpLandedMeters,
      jumpLandedRampId,
      trafficHit,
      skillCombo,
    };
  }
}
