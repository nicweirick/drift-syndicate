import { WORLD_HALF_SIZE } from '../types';
import type { BoxCollider, CarSpec, InputState, VehicleState } from '../types';

export interface PhysicsStepOptions {
  inDriftZone?: boolean;
  shieldActive?: boolean;
  /** Optional steering responsiveness multiplier (0.6..1.4, default 1.0). */
  steeringSensitivity?: number;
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
}

const CAR_COLLISION_RADIUS = 1.52;
const WORLD_MARGIN = 6;
const SPEED_TO_KMH = 2.15;
const DRIFT_GRACE_DURATION = 1.65;
const MAX_MULTIPLIER = 5;
const MAX_RINGS = 4;
const MAX_NITRO = 100;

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

  constructor(spec: CarSpec, startX = 0, startZ = 0, startHeading = 0) {
    this.spec = spec;
    this.state = {
      x: startX,
      z: startZ,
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
      nitro: MAX_NITRO,
      maxNitro: MAX_NITRO,
      isBoosting: false,
      pitch: 0,
      roll: 0,
      wheelSpin: 0,
    };
  }

  public setSpec(spec: CarSpec): void {
    this.spec = spec;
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
    s.nitro = MAX_NITRO;
    this.driftBlend = 0;
    this.prevForwardSpeed = 0;
    this.collisionCooldown = 0;
    this.smoothedSteerAxis = 0;
    this.hardLockTimer = 0;
    this.uTurnSign = 0;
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

    const s = this.state;
    const t = this.spec.tuning;
    s.inDriftZone = inDriftZone;

    let bankedCash = 0;
    let bankedMultiplier = 1;
    let driftCancelled = false;
    let cancelledCash = 0;
    let collisionIntensity = 0;
    let collisionPoint: { x: number; z: number } | null = null;
    let collisionNormal: { x: number; z: number } | null = null;
    let multiplierUp = 0;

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
      };
    }

    if (this.collisionCooldown > 0) {
      this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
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
      // so the car holds a juicy 35-55° drift angle while arcing cleanly toward the stick aim!
      const driftAimRef =
        input.handbrake && speedPre > 10 && absSlipPre > 0.12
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
      // Keep smoothed axis aligned if player switches modes mid-turn
      this.smoothedSteerAxis = steerInput;
    } else {
      this.uTurnSign = 0;
      const rawAxis =
        input.steerAxis != null && Number.isFinite(input.steerAxis)
          ? clamp(input.steerAxis, -1, 1)
          : (input.left ? 1 : 0) - (input.right ? 1 : 0);

      if (Math.abs(rawAxis) < 0.001) {
        // Snappy release back to neutral
        this.smoothedSteerAxis = lerp(
          this.smoothedSteerAxis,
          0,
          1 - Math.exp(-22 * dt)
        );
        if (Math.abs(this.smoothedSteerAxis) < 0.01) this.smoothedSteerAxis = 0;
      } else if (rawAxis * this.smoothedSteerAxis < 0) {
        // Instant flip across zero on counter-steer for razor-sharp transitions
        this.smoothedSteerAxis = rawAxis * 0.45;
      } else {
        // Smooth ~14/s ramp-in (scaled gently by steeringSensitivity) so quick taps nudge smoothly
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
      // Passive trickle recharge + big drift recharge below
      s.nitro = Math.min(s.maxNitro, s.nitro + 2.4 * dt);
    }

    const boostSpeedMult = s.isBoosting ? 1 + (t.nitroPower - 1) * 0.62 : 1;
    const boostAccelMult = s.isBoosting ? t.nitroPower : 1;
    const effectiveMaxSpeed = t.maxSpeed * boostSpeedMult;
    const usingCruiseThrottle = !s.isBoosting && throttleScale < 0.99;
    const targetMaxSpeed = usingCruiseThrottle ? t.maxSpeed * throttleScale : effectiveMaxSpeed;
    const throttleAccelScale = usingCruiseThrottle ? 0.55 + 0.45 * throttleScale : 1.0;
    const reverseMaxSpeed = t.maxSpeed * 0.4;

    // 3. Planted normal cornering vs intentional juicy drift transition
    const handbrakeDrift = input.handbrake && speedPre > 7.0;

    // Only auto-trigger power-oversteer without handbrake when holding sharp lock at high speed (> ~56 km/h) for a beat!
    if (!input.handbrake && Math.abs(steerInput) > 0.85 && speedPre > 26 && forwardSpeed > 12) {
      this.hardLockTimer += dt;
    } else {
      this.hardLockTimer = Math.max(0, this.hardLockTimer - dt * 3.5);
    }
    const powerOversteer = this.hardLockTimer > 0.18;

    const sustainingDrift =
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

    // 4. Longitudinal acceleration, braking, reverse, drift sustain thrust
    if (input.throttle || s.isBoosting) {
      if (forwardSpeed < 0) {
        // Quick recovery from reverse
        forwardSpeed += t.accel * 2.4 * dt;
      } else if (forwardSpeed < targetMaxSpeed) {
        const speedRatio = clamp(forwardSpeed / Math.max(1, targetMaxSpeed), 0, 1.35);
        // Punchy launch curve that tapers smoothly into targetMaxSpeed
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
      // Natural coasting drag
      const coastDrag = Math.exp(-1.55 * dt);
      forwardSpeed *= coastDrag;
      if (Math.abs(forwardSpeed) < 0.18) forwardSpeed = 0;
    }

    // Handbrake gently scrubs forward speed slightly while initiating slide
    if (input.handbrake && forwardSpeed > 6) {
      forwardSpeed *= Math.exp(-0.55 * dt);
    }

    // Smooth decay back down to cruiseCap (or effectiveMaxSpeed) after Nitro boost ends
    if (forwardSpeed > targetMaxSpeed) {
      const capDecayRate = usingCruiseThrottle ? 2.8 : 3.4;
      forwardSpeed = lerp(forwardSpeed, targetMaxSpeed, 1 - Math.exp(-capDecayRate * dt));
    }

    // 5. Steering & angular velocity with snappy low-speed agility, snap-lock damping & drift stabilizer
    const speedSteerFactor =
      speedPre > 0.5 || input.throttle || input.brake
        ? clamp(speedPre / 4.2, 0.28, 1)
        : 0;
    const reverseSign = isReversing ? -1 : 1;

    // Slightly snappier yaw initiation when handbrake-kicking or drifting
    const driftTurnBonus = 1 + this.driftBlend * 0.24 + (handbrakeDrift ? 0.24 : 0);
    // Slightly calm high-speed straight steering so cruising feels composed
    const highSpeedStability = 1 - clamp((speedPre - 38) / 90, 0, 0.2);
    const maxSafeAngularVel = t.turnRate * 1.55;
    let desiredAngularVel = clamp(
      steerInput *
        t.turnRate *
        steerSens *
        driftTurnBonus *
        highSpeedStability *
        speedSteerFactor *
        reverseSign,
      -maxSafeAngularVel,
      maxSafeAngularVel
    );

    // Subtle automatic drift-angle stabilizer:
    // Prevents uncontrollable spinout past ~48°-62° while letting player hold gorgeous 35°-58° arcs!
    const COMFORT_SLIP = 0.84; // ~48 deg
    const MAX_SLIP = 1.18; // ~67.5 deg
    if (speedPre > 8 && forwardSpeed > 1 && absSlipPre > 0.14) {
      const slipSign = Math.sign(slipPre);

      if (absSlipPre > COMFORT_SLIP) {
        const excess = (absSlipPre - COMFORT_SLIP) / (MAX_SLIP - COMFORT_SLIP);
        if (Math.sign(desiredAngularVel) === slipSign) {
          desiredAngularVel *= clamp(1 - excess * 0.72, 0.15, 1);
        }
        desiredAngularVel -= slipSign * clamp(excess, 0, 1.5) * 1.45;
      }

      // When steering is released mid-drift, smoothly straighten out instead of snapping violently
      if (Math.abs(steerInput) < 0.04) {
        desiredAngularVel -= slipSign * Math.min(absSlipPre, 0.9) * 1.4;
      }
    }

    // Extra yaw damping near targetHeading so 360° thumbstick snaps dead-on with zero overshoot or fishtailing!
    const baseYawResp = snapLockHeading
      ? 19.0
      : handbrakeDrift
        ? 12.5
        : usingTargetHeading
          ? 12.0
          : 10.2;
    const yawResponsiveness = baseYawResp * steerSensSqrt;

    if (snapLockHeading) {
      // Cap desiredAngularVel to prevent overshooting the remaining headingDelta within ~100ms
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

    if (snapLockHeading && Math.abs(headingDelta) <= TARGET_DEADZONE) {
      s.angularVel *= Math.exp(-16 * dt);
    }

    if (speedPre < 0.35 && !input.throttle && !input.brake) {
      s.angularVel *= Math.exp(-12 * dt);
    }

    s.heading = wrapAngle(s.heading + s.angularVel * dt);

    // 6. Recompute velocity in updated heading frame & apply planted grip vs juicy drift slide
    const nSin = Math.sin(s.heading);
    const nCos = Math.cos(s.heading);
    const nFwdX = nSin;
    const nFwdZ = nCos;
    const nRightX = -nCos;
    const nRightZ = nSin;

    // Re-project world velocity onto new heading so turning naturally induces lateral velocity!
    const oldWorldVx = fwdX * forwardSpeed + rightX * lateralSpeed;
    const oldWorldVz = fwdZ * forwardSpeed + rightZ * lateralSpeed;

    let newForward = oldWorldVx * nFwdX + oldWorldVz * nFwdZ;
    let newLateral = oldWorldVx * nRightX + oldWorldVz * nRightZ;

    // Kick the rear out cleanly when initiating a handbrake drift (even at moderate stick angles!)
    if (handbrakeDrift && Math.abs(steerInput) > 0.25 && Math.abs(newLateral) < 17) {
      newLateral += Math.sign(steerInput) * clamp(Math.abs(steerInput) * 1.25, 0.4, 1) * 11.5 * dt;
    }

    // Lateral friction: super planted & grippy in normal driving (13.5), lush and controllable in drift mode!
    const gripLateralDamp = 13.5;
    const driftLateralDamp = handbrakeDrift
      ? 1.15 + t.driftGrip * 0.9
      : 1.55 + t.driftGrip * 2.15;
    const lateralDamp = lerp(gripLateralDamp, driftLateralDamp, this.driftBlend);
    newLateral *= Math.exp(-lateralDamp * dt);

    // Prevent extreme perpendicular sideways stall (clamp slip angle gracefully)
    const maxLatForSpeed = Math.max(9.0, Math.abs(newForward) * 1.65);
    newLateral = clamp(newLateral, -maxLatForSpeed, maxLatForSpeed);

    // Subtle drift momentum preservation: convert a slice of scrubbed lateral energy into forward carry
    // Respects active cruiseCap when Auto-Gas throttleScale < 1.0!
    if (this.driftBlend > 0.35 && input.throttle && newForward > 5) {
      const carrySpeed = Math.hypot(newForward, newLateral);
      const carryCap = targetMaxSpeed * (usingCruiseThrottle ? 0.92 : 0.86);
      if (carrySpeed < carryCap) {
        newForward += Math.min(Math.abs(newLateral) * 0.38, 12.5) * dt;
      }
    }

    // Recombine into world XZ velocity
    s.vx = nFwdX * newForward + nRightX * newLateral;
    s.vz = nFwdZ * newForward + nRightZ * newLateral;

    // 7. Substepped movement + bulletproof circle-vs-AABB wall resolution + shallow glance slide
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

      // Two solver passes handle corners cleanly without getting wedged between two boxes
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < colliders.length; i++) {
          const box = colliders[i];
          // Quick broad-phase rejection
          if (
            s.x + CAR_COLLISION_RADIUS < box.minX ||
            s.x - CAR_COLLISION_RADIUS > box.maxX ||
            s.z + CAR_COLLISION_RADIUS < box.minZ ||
            s.z - CAR_COLLISION_RADIUS > box.maxZ
          ) {
            continue;
          }

          // Closest point on AABB to car center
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
            // Center is inside AABB — eject along minimum penetration face axis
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

          // Push cleanly out of obstacle
          s.x += nx * (penetration + 0.005);
          s.z += nz * (penetration + 0.005);

          // Elastic bounce + smooth tangential wall slide
          const vn = s.vx * nx + s.vz * nz;
          if (vn < 0) {
            const impact = -vn;
            const restitution = impact > 10 ? 0.34 : 0.18;
            // Remove inward normal velocity and bounce
            s.vx -= (1 + restitution) * vn * nx;
            s.vz -= (1 + restitution) * vn * nz;
            // Retain ~88% tangential speed so the car slides cleanly along walls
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

    // Gentle wall-glance tangent alignment (~12%) so shallow scrapes glide cleanly along walls instead of wedging nose-first!
    if (hasWallGlance && forwardSpeed > 1.0) {
      const tx = -glanceNormalZ;
      const tz = glanceNormalX;
      const fwdDotN = nFwdX * glanceNormalX + nFwdZ * glanceNormalZ;
      const fwdDotT = nFwdX * tx + nFwdZ * tz;
      // Shallow glance: nose is angled into wall (fwdDotN < -0.05) and not dead-on perpendicular (|fwdDotT| > 0.25)
      if (fwdDotN < -0.05 && Math.abs(fwdDotT) > 0.25) {
        const signT = fwdDotT >= 0 ? 1 : -1;
        const tangentHeading = Math.atan2(tx * signT, tz * signT);
        const alignDiff = wrapAngle(tangentHeading - s.heading);
        s.heading = wrapAngle(s.heading + alignDiff * 0.12);
      }
    }

    // Evaluate collision intensity & drift cancellation
    if (maxImpactSpeed > 5.5 && this.collisionCooldown <= 0) {
      collisionIntensity = clamp((maxImpactSpeed - 5.5) / 26, 0.12, 1.0);
      this.collisionCooldown = 0.14;

      // Heavy wall smash cancels unbanked drift unless Shield buff is active!
      if (maxImpactSpeed > 13.5 && !shieldActive && s.driftCash >= 8) {
        driftCancelled = true;
        cancelledCash = Math.round(s.driftCash * s.driftMultiplier);
        s.driftCash = 0;
        s.driftMultiplier = 1;
        s.driftRingProgress = 0;
        s.driftDuration = 0;
        s.driftComboTimer = 0;
      }
    }

    // 8. Final speed / slip measurements for state & drift engine
    s.forwardSpeed = s.vx * nFwdX + s.vz * nFwdZ;
    s.lateralSpeed = s.vx * nRightX + s.vz * nRightZ;
    s.speed = Math.hypot(s.vx, s.vz);
    s.speedKmh = Math.round(s.speed * SPEED_TO_KMH);

    const slipRad =
      s.speed > 4.0 ? Math.atan2(s.lateralSpeed, Math.abs(s.forwardSpeed) + 0.001) : 0;
    const rawAngleDeg = Math.abs(slipRad) * (180 / Math.PI);
    s.driftAngleDeg = s.speed > 4.5 ? Math.min(89, Math.round(rawAngleDeg)) : 0;

    // Hysteresis on isDrifting makes combos feel juicy and uninterrupted
    const enterDrift = s.speed > 8.5 && rawAngleDeg >= 13.0 && s.forwardSpeed > -2.5;
    const stayDrift = s.isDrifting && s.speed > 6.5 && rawAngleDeg >= 9.5 && s.forwardSpeed > -2.5;
    s.isDrifting = !driftCancelled && (enterDrift || stayDrift);

    // 9. Drift Combo, 4-Ring Multiplier & Banking Engine
    const zoneBonus = inDriftZone ? 1.5 : 1.0;

    if (s.isDrifting) {
      s.driftDuration += dt;
      s.driftComboTimer = DRIFT_GRACE_DURATION;

      // Sweet-spot angle factor: rewards lush 25°–65° drifts
      const angleFactor = clamp((rawAngleDeg - 8) / 38, 0.25, 1.35);
      const speedFactor = clamp(s.speed / 24, 0.35, 1.85);

      const cashRate = 34 * angleFactor * speedFactor * t.driftScoreMult * zoneBonus;
      s.driftCash += cashRate * dt;

      // Fill the 4 circular multiplier rings (0..4 -> multiplier 1x..5x)
      const prevMult = s.driftMultiplier;
      const ringRate = 0.42 * angleFactor * clamp(s.speed / 24, 0.45, 1.55) * zoneBonus;
      s.driftRingProgress = clamp(s.driftRingProgress + ringRate * dt, 0, MAX_RINGS);
      s.driftMultiplier = Math.min(MAX_MULTIPLIER, 1 + Math.floor(s.driftRingProgress + 1e-6));

      if (s.driftMultiplier > prevMult) {
        multiplierUp = s.driftMultiplier;
      }

      // Recharge nitro while drifting!
      if (!s.isBoosting) {
        const nitroGain = 13.5 * angleFactor * (inDriftZone ? 1.35 : 1.0);
        s.nitro = Math.min(s.maxNitro, s.nitro + nitroGain * dt);
      }
    } else if (s.driftCash > 0) {
      // Grace period to link S-curves or straighten into the next corner
      s.driftComboTimer = Math.max(0, s.driftComboTimer - dt);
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

    // 10. Visual suspension (pitch, roll), front wheel steering, and wheel spin
    // Visual wheel steer blends player input with subtle counter-steer into deep drifts!
    let targetSteer = steerInput * 0.46;
    if (s.isDrifting && Math.abs(slipRad) > 0.3) {
      const counterHint = -Math.sign(slipRad) * clamp((Math.abs(slipRad) - 0.25) * 0.52, 0, 0.44);
      targetSteer = lerp(targetSteer, counterHint, 0.55);
    }
    s.steerAngle = lerp(s.steerAngle, clamp(targetSteer, -0.52, 0.52), 1 - Math.exp(-14 * dt));

    // Pitch: negative = nose lifts (accel/nitro), positive = nose dips (braking)
    const longAccel = (s.forwardSpeed - this.prevForwardSpeed) / dt;
    this.prevForwardSpeed = s.forwardSpeed;
    const boostPitchKick = s.isBoosting ? -0.045 : 0;
    const targetPitch = clamp(-longAccel * 0.0022 + boostPitchKick, -0.095, 0.085);
    s.pitch = lerp(s.pitch, targetPitch, 1 - Math.exp(-10 * dt));

    // Roll: positive rotation.z lifts left (+X) and dips right (-X), matching outward lean during left turns!
    const lateralLoad =
      (s.angularVel * Math.min(Math.abs(s.forwardSpeed), 35) * 0.0022) +
      (s.lateralSpeed * 0.0055);
    const targetRoll = clamp(lateralLoad, -0.17, 0.17);
    s.roll = lerp(s.roll, targetRoll, 1 - Math.exp(-9 * dt));

    // Wheel spin (radians): positive rotates wheel forward along +Z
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
    };
  }
}
