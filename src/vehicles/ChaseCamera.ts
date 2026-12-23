import * as THREE from 'three';
import { ROUNDABOUT_CENTER } from '../types';
import type { CameraMode, VehicleState } from '../types';

const ISO_BASE_FOV = 30;
const ISO_BOOST_FOV_ADD = 3.2;
const ISO_PORTRAIT_MAX_FOV_ADD = 5.5;
const ISO_PORTRAIT_MAX_DIST_ADD = 0.38; // smoothly reaches 1.38x at aspect = 0.46 (390x844 iPhone)

// Angled isometric-style diagonal offset matching photo-1..3.jpg (~48.3 deg pitch, ~72.3u dist)
const ISO_OFFSET_X = 34;
const ISO_OFFSET_Y = 54;
const ISO_OFFSET_Z = 34;

// Follow-behind arcade chase camera parameters
const CHASE_BASE_FOV = 52;
const CHASE_BOOST_FOV_ADD = 6.0;
const CHASE_PORTRAIT_MAX_FOV_ADD = 11.0;
const CHASE_PORTRAIT_MAX_DIST_ADD = 0.18;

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

export class ChaseCamera {
  public readonly camera: THREE.PerspectiveCamera;

  private readonly targetPos = new THREE.Vector3();
  private readonly targetVel = new THREE.Vector3();
  private readonly lookAhead = new THREE.Vector3();
  private readonly desiredLook = new THREE.Vector3();

  private readonly isoCamPos = new THREE.Vector3();
  private readonly isoLookPos = new THREE.Vector3();
  private readonly chaseCamPos = new THREE.Vector3();
  private readonly chaseLookPos = new THREE.Vector3();
  private readonly blendedCamPos = new THREE.Vector3();
  private readonly blendedLookPos = new THREE.Vector3();

  private mode: CameraMode = 'isometric';
  private modeBlend = 0; // 0 = isometric, 1 = follow-behind chase
  private chaseYaw = 0;
  private chaseYawInitialized = false;

  private zoomScale = 1.0;
  private currentFov = ISO_BASE_FOV;
  private portraitDistMult = 1.0;
  private portraitFovAdd = 0.0;
  private chasePortraitDistMult = 1.0;
  private chasePortraitFovAdd = 0.0;
  private lastComputedAspect = -1;

  private shakeIntensity = 0;
  private shakeTime = 0;
  private titleAngle = 0.72;
  private initialized = false;

  constructor(cameraOrAspect?: THREE.PerspectiveCamera | number) {
    if (cameraOrAspect instanceof THREE.PerspectiveCamera) {
      this.camera = cameraOrAspect;
      this.camera.near = 1;
      this.camera.far = 650;
    } else {
      const aspect =
        typeof cameraOrAspect === 'number' && cameraOrAspect > 0
          ? cameraOrAspect
          : typeof window !== 'undefined' && window.innerHeight > 0
            ? window.innerWidth / window.innerHeight
            : 16 / 9;
      this.camera = new THREE.PerspectiveCamera(ISO_BASE_FOV, aspect, 1, 650);
    }
    this.syncPortraitMetrics();
    this.currentFov = ISO_BASE_FOV + this.portraitFovAdd;
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode === 'chase' ? 'chase' : 'isometric';
  }

  public getMode(): CameraMode {
    return this.mode;
  }

  /**
   * Computes smooth pullback distance & FOV boost for narrow portrait phone viewports
   * (aspect < 1.0) in both isometric and follow-behind chase modes while keeping desktop/landscape untouched.
   */
  private syncPortraitMetrics(): void {
    const aspect = this.camera.aspect;
    if (Math.abs(aspect - this.lastComputedAspect) < 1e-4) return;
    this.lastComputedAspect = aspect;

    if (aspect < 1.0 && aspect > 0) {
      const portraitT = clamp((1.0 - aspect) / (1.0 - 0.46), 0, 1.12);
      this.portraitDistMult = 1.0 + portraitT * ISO_PORTRAIT_MAX_DIST_ADD;
      this.portraitFovAdd = clamp(portraitT * ISO_PORTRAIT_MAX_FOV_ADD, 0, 6.0);
      this.chasePortraitDistMult = 1.0 + portraitT * CHASE_PORTRAIT_MAX_DIST_ADD;
      this.chasePortraitFovAdd = clamp(portraitT * CHASE_PORTRAIT_MAX_FOV_ADD, 0, 12.0);
    } else {
      this.portraitDistMult = 1.0;
      this.portraitFovAdd = 0.0;
      this.chasePortraitDistMult = 1.0;
      this.chasePortraitFovAdd = 0.0;
    }
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.syncPortraitMetrics();
    const isoFov = ISO_BASE_FOV + this.portraitFovAdd;
    const chaseFov = CHASE_BASE_FOV + this.chasePortraitFovAdd;
    this.currentFov = lerp(isoFov, chaseFov, this.modeBlend);
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
  }

  public addShake(intensity: number): void {
    if (!Number.isFinite(intensity) || intensity <= 0) return;
    this.shakeIntensity = Math.min(2.4, Math.max(this.shakeIntensity, intensity));
  }

  public snapTo(x: number, z: number, heading = 0): void {
    this.syncPortraitMetrics();
    this.targetPos.set(x, 0.7, z);
    this.targetVel.set(0, 0, 0);
    this.lookAhead.set(0, 0, 0);
    this.zoomScale = 1.0;
    this.chaseYaw = wrapAngle(heading);
    this.chaseYawInitialized = true;
    this.modeBlend = this.mode === 'chase' ? 1 : 0;

    if (this.mode === 'chase') {
      const dist = 17.5 * this.chasePortraitDistMult;
      const height = 8.6 * (1 + (this.chasePortraitDistMult - 1) * 0.75);
      const sinY = Math.sin(this.chaseYaw);
      const cosY = Math.cos(this.chaseYaw);
      this.currentFov = CHASE_BASE_FOV + this.chasePortraitFovAdd;
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(x - sinY * dist, height, z - cosY * dist);
      this.blendedLookPos.set(x + sinY * 10.5, 1.8, z + cosY * 10.5);
      this.camera.lookAt(this.blendedLookPos);
    } else {
      this.currentFov = ISO_BASE_FOV + this.portraitFovAdd;
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
      const distScale = this.portraitDistMult;
      this.camera.position.set(
        x + ISO_OFFSET_X * distScale,
        ISO_OFFSET_Y * distScale,
        z + ISO_OFFSET_Z * distScale
      );
      this.camera.lookAt(this.targetPos);
    }
    this.initialized = true;
  }

  public update(state: VehicleState, rawDt: number): void {
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0, 0, 0.05);
    this.syncPortraitMetrics();
    if (!this.initialized) {
      this.snapTo(state.x, state.z, state.heading);
    }
    if (dt <= 0) return;

    // Smooth mode blend (0 = isometric, 1 = chase)
    const targetBlend = this.mode === 'chase' ? 1 : 0;
    // If transitioning fresh into chase from pure isometric, align chaseYaw immediately to car heading so it never whips 180°
    if (targetBlend === 1 && this.modeBlend < 0.02) {
      this.chaseYaw = state.heading;
      this.chaseYawInitialized = true;
    }
    this.modeBlend = lerp(this.modeBlend, targetBlend, 1 - Math.exp(-6.5 * dt));
    if (Math.abs(this.modeBlend - targetBlend) < 0.001) {
      this.modeBlend = targetBlend;
    }

    const speedRatio = clamp(state.speed / 60, 0, 1.25);
    const carY = Math.max(0, state.y || 0);

    // ------------------------------------------------------------------
    // A. Isometric camera pose (critically damped spring + velocity look-ahead)
    // ------------------------------------------------------------------
    const lookTime = 0.27;
    let rawAheadX = state.vx * lookTime;
    let rawAheadZ = state.vz * lookTime;
    const aheadDist = Math.hypot(rawAheadX, rawAheadZ);
    const maxAhead = 13.5;
    if (aheadDist > maxAhead) {
      const s = maxAhead / aheadDist;
      rawAheadX *= s;
      rawAheadZ *= s;
    }

    const aheadAlpha = 1 - Math.exp(-4.6 * dt);
    this.lookAhead.x = lerp(this.lookAhead.x, rawAheadX, aheadAlpha);
    this.lookAhead.z = lerp(this.lookAhead.z, rawAheadZ, aheadAlpha);

    this.desiredLook.set(
      state.x + this.lookAhead.x,
      0.7 + carY * 0.45,
      state.z + this.lookAhead.z
    );

    const omega = 9.5;
    const f = 1 + 2 * dt * omega;
    const oo = omega * omega;
    const hoo = dt * oo;
    const hhoo = dt * hoo;
    const detInv = 1 / (f + hhoo);

    const detX = f * this.targetPos.x + dt * this.targetVel.x + hhoo * this.desiredLook.x;
    const detVx = this.targetVel.x + hoo * (this.desiredLook.x - this.targetPos.x);
    this.targetPos.x = detX * detInv;
    this.targetVel.x = detVx * detInv;

    const detZ = f * this.targetPos.z + dt * this.targetVel.z + hhoo * this.desiredLook.z;
    const detVz = this.targetVel.z + hoo * (this.desiredLook.z - this.targetPos.z);
    this.targetPos.z = detZ * detInv;
    this.targetVel.z = detVz * detInv;

    this.targetPos.y = lerp(this.targetPos.y, this.desiredLook.y, 1 - Math.exp(-8 * dt));

    const driftZoom = state.isDrifting ? 0.04 : 0;
    const boostZoom = state.isBoosting ? 0.1 : 0;
    const airZoom = state.isAirborne ? clamp(carY * 0.025, 0, 0.18) : 0;
    const desiredZoom = 1.0 + speedRatio * 0.13 + driftZoom + boostZoom + airZoom;
    this.zoomScale = lerp(this.zoomScale, desiredZoom, 1 - Math.exp(-3.6 * dt));

    const isoTotalScale = this.zoomScale * this.portraitDistMult;
    this.isoCamPos.set(
      this.targetPos.x + ISO_OFFSET_X * isoTotalScale,
      ISO_OFFSET_Y * isoTotalScale + carY * 0.35,
      this.targetPos.z + ISO_OFFSET_Z * isoTotalScale
    );
    this.isoLookPos.copy(this.targetPos);
    const isoFov =
      ISO_BASE_FOV +
      this.portraitFovAdd +
      (state.isBoosting ? ISO_BOOST_FOV_ADD : 0) +
      speedRatio * 0.9;

    // ------------------------------------------------------------------
    // B. Follow-Behind Chase camera pose (tracks car heading + subtle drift swing!)
    // ------------------------------------------------------------------
    if (!this.chaseYawInitialized) {
      this.chaseYaw = state.heading;
      this.chaseYawInitialized = true;
    }

    const velHeading =
      state.speed > 5.5 && state.forwardSpeed > 0.5
        ? Math.atan2(state.vx, state.vz)
        : state.heading;
    // Blend 65% nose heading + 35% velocity direction for exciting arcade drift-swing framing
    const desiredChaseYaw =
      state.forwardSpeed < -1.5
        ? state.heading
        : wrapAngle(state.heading + wrapAngle(velHeading - state.heading) * 0.35);

    const yawFollowRate = state.isDrifting ? 4.4 : 6.2;
    this.chaseYaw = wrapAngle(
      this.chaseYaw + wrapAngle(desiredChaseYaw - this.chaseYaw) * (1 - Math.exp(-yawFollowRate * dt))
    );

    const cSin = Math.sin(this.chaseYaw);
    const cCos = Math.cos(this.chaseYaw);
    const chaseDist =
      (17.5 + speedRatio * 3.2 + (state.isBoosting ? 2.6 : 0) + (state.isAirborne ? 2.0 : 0)) *
      this.chasePortraitDistMult;
    const chaseHeight =
      (8.6 + speedRatio * 0.95 + carY * 0.58) * (1 + (this.chasePortraitDistMult - 1) * 0.72);
    const chaseLookAheadDist = 10.5 + speedRatio * 3.0;

    this.chaseCamPos.set(
      state.x - cSin * chaseDist,
      chaseHeight,
      state.z - cCos * chaseDist
    );
    this.chaseLookPos.set(
      state.x + cSin * chaseLookAheadDist,
      1.85 + carY * 0.65,
      state.z + cCos * chaseLookAheadDist
    );
    const chaseFov =
      CHASE_BASE_FOV +
      this.chasePortraitFovAdd +
      (state.isBoosting ? CHASE_BOOST_FOV_ADD : 0) +
      speedRatio * 3.8;

    // ------------------------------------------------------------------
    // C. Smoothstep blend between Isometric & Follow-Behind Chase + Camera Shake
    // ------------------------------------------------------------------
    const b = this.modeBlend * this.modeBlend * (3 - 2 * this.modeBlend);
    this.blendedCamPos.lerpVectors(this.isoCamPos, this.chaseCamPos, b);
    this.blendedLookPos.lerpVectors(this.isoLookPos, this.chaseLookPos, b);

    const desiredFov = lerp(isoFov, chaseFov, b);
    const nextFov = lerp(this.currentFov, desiredFov, 1 - Math.exp(-6.2 * dt));
    if (Math.abs(nextFov - this.currentFov) > 0.01) {
      this.currentFov = nextFov;
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    let shakeX = 0;
    let shakeY = 0;
    let shakeZ = 0;
    if (this.shakeIntensity > 0.005) {
      this.shakeTime += dt;
      // Scale shake amplitude nicely for closer chase camera so it feels punchy without disorienting
      const modeShakeScale = lerp(0.72, 0.36, b);
      const amp = this.shakeIntensity * modeShakeScale;
      shakeX =
        (Math.sin(this.shakeTime * 57) * 0.6 + Math.cos(this.shakeTime * 93) * 0.4) * amp;
      shakeY = Math.sin(this.shakeTime * 71) * amp * 0.55;
      shakeZ =
        (Math.cos(this.shakeTime * 61) * 0.6 - Math.sin(this.shakeTime * 87) * 0.4) * amp;
      this.shakeIntensity *= Math.exp(-7.5 * dt);
      if (this.shakeIntensity < 0.005) this.shakeIntensity = 0;
    }

    this.camera.position.set(
      this.blendedCamPos.x + shakeX,
      this.blendedCamPos.y + shakeY,
      this.blendedCamPos.z + shakeZ
    );
    this.camera.lookAt(
      this.blendedLookPos.x + shakeX * 0.35,
      this.blendedLookPos.y + shakeY * 0.25,
      this.blendedLookPos.z + shakeZ * 0.35
    );
  }

  /**
   * Sweeping cinematic title-screen vista orbiting the Cherry Blossom Roundabout!
   */
  public updateTitleOrbit(
    rawDt: number,
    centerX: number = ROUNDABOUT_CENTER.x,
    centerZ: number = ROUNDABOUT_CENTER.z
  ): void {
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0, 0, 0.05);
    this.syncPortraitMetrics();
    this.titleAngle += dt * 0.14;

    const portraitOrbitMult = 1.0 + (this.portraitDistMult - 1.0) * 0.9;
    const orbitRadius = (66 + Math.sin(this.titleAngle * 1.4) * 5) * portraitOrbitMult;
    const orbitHeight = (44 + Math.cos(this.titleAngle * 0.9) * 4) * portraitOrbitMult;

    const camX = centerX + Math.cos(this.titleAngle) * orbitRadius;
    const camZ = centerZ + Math.sin(this.titleAngle) * orbitRadius;

    const targetTitleFov = ISO_BASE_FOV + this.portraitFovAdd;
    if (Math.abs(this.currentFov - targetTitleFov) > 0.05) {
      this.currentFov = targetTitleFov;
      this.camera.fov = targetTitleFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(camX, orbitHeight, camZ);
    this.targetPos.set(centerX, 1.5, centerZ);
    this.camera.lookAt(this.targetPos);
    this.initialized = false;
  }
}
