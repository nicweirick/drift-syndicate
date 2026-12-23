import * as THREE from 'three';
import { ROUNDABOUT_CENTER } from '../types';
import type { CameraMode, VehicleState } from '../types';

const ISO_BASE_FOV = 30;
const ISO_BOOST_FOV_ADD = 3.2;

// Angled isometric-style diagonal offset (~48.3 deg pitch, ~72.3u dist)
const ISO_OFFSET_X = 34;
const ISO_OFFSET_Y = 54;
const ISO_OFFSET_Z = 34;

// Follow-behind arcade chase camera parameters
const CHASE_BASE_FOV = 52;
const CHASE_BOOST_FOV_ADD = 6.0;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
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

  // Aspect-adaptive framing multipliers (portrait 21:9, iPhone portrait, Foldable/Duo square, ultra-wide Android landscape)
  private isoDistMult = 1.0;
  private isoFovDelta = 0.0;
  private chaseDistMult = 1.0;
  private chaseFovDelta = 0.0;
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
    this.syncViewportMetrics();
    this.currentFov = ISO_BASE_FOV + this.isoFovDelta;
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
   * Computes smooth, continuous framing across ALL real mobile, foldable, and desktop aspect ratios:
   * - Ultra-tall Android 21:9 portrait (~0.43, Pixel 9 / Galaxy S25): 1.44x Iso pullback & 66° Chase FOV
   * - iPhone portrait (~0.46, 390x844): ~1.39x Iso pullback & ~64.5° Chase FOV
   * - Square-ish Foldable / Duo inner displays (0.85..1.25, 768x720 / 820x720): ~1.12x Iso pullback & 56° Chase FOV
   * - Desktop / iPad landscape (~1.55..1.90, 1280x720 / 900x520): classic 1.0x Iso (30°) & 52° Chase
   * - Ultra-wide Android landscape (> 2.05, 915x412 / 800x360): tighter 28° Iso / 49° Chase FOV
   */
  private syncViewportMetrics(): void {
    const aspect = this.camera.aspect;
    if (Math.abs(aspect - this.lastComputedAspect) < 1e-4) return;
    this.lastComputedAspect = aspect;

    if (!Number.isFinite(aspect) || aspect <= 0) {
      this.isoDistMult = 1.0;
      this.isoFovDelta = 0.0;
      this.chaseDistMult = 1.0;
      this.chaseFovDelta = 0.0;
      return;
    }

    if (aspect < 1.0) {
      // Blend smoothly from square foldable (aspect = 1.0: 1.12x Iso, +1.5° Iso, +4° Chase)
      // down to ultra-tall 21:9 Android portrait (aspect = 0.43: 1.44x Iso, +6.5° Iso, +14° Chase = 66°)
      const tallT = clamp((1.0 - aspect) / (1.0 - 0.43), 0, 1.05);
      this.isoDistMult = lerp(1.12, 1.44, tallT);
      this.isoFovDelta = lerp(1.5, 6.5, tallT);
      this.chaseDistMult = lerp(1.06, 1.22, tallT);
      this.chaseFovDelta = lerp(4.0, 14.0, tallT);
    } else if (aspect <= 1.55) {
      // Smooth fade from Square-ish Foldable / Duo inner screens (1.0..1.25 -> 1.12x Iso, 56° Chase)
      // back to standard widescreen desktop/tablet (1.55 -> 1.0x Iso, 52° Chase)
      const foldWeight = 1.0 - smoothstep(1.14, 1.52, aspect);
      this.isoDistMult = 1.0 + foldWeight * 0.12;
      this.isoFovDelta = foldWeight * 1.5;
      this.chaseDistMult = 1.0 + foldWeight * 0.06;
      this.chaseFovDelta = foldWeight * 4.0;
    } else if (aspect > 2.0) {
      // Ultra-wide Android 20:9 / 21:9 landscape (e.g. 915x412 = 2.22, 800x360 = 2.22):
      // Gently tighten vertical FOV to 28° Iso (-2°) / 49° Chase (-3°) so roads look lush & bold!
      const wideT = smoothstep(2.02, 2.26, aspect);
      this.isoDistMult = 1.0;
      this.isoFovDelta = -2.0 * wideT;
      this.chaseDistMult = 1.0;
      this.chaseFovDelta = -3.0 * wideT;
    } else {
      // Classic 16:9 / 16:10 desktop & iPad landscape
      this.isoDistMult = 1.0;
      this.isoFovDelta = 0.0;
      this.chaseDistMult = 1.0;
      this.chaseFovDelta = 0.0;
    }
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.syncViewportMetrics();
    const isoFov = ISO_BASE_FOV + this.isoFovDelta;
    const chaseFov = CHASE_BASE_FOV + this.chaseFovDelta;
    this.currentFov = lerp(isoFov, chaseFov, this.modeBlend);
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
  }

  public addShake(intensity: number): void {
    if (!Number.isFinite(intensity) || intensity <= 0) return;
    this.shakeIntensity = Math.min(2.4, Math.max(this.shakeIntensity, intensity));
  }

  public snapTo(x: number, z: number, heading = 0): void {
    this.syncViewportMetrics();
    this.targetPos.set(x, 0.7, z);
    this.targetVel.set(0, 0, 0);
    this.lookAhead.set(0, 0, 0);
    this.zoomScale = 1.0;
    this.chaseYaw = wrapAngle(heading);
    this.chaseYawInitialized = true;
    this.modeBlend = this.mode === 'chase' ? 1 : 0;

    if (this.mode === 'chase') {
      const dist = 17.5 * this.chaseDistMult;
      const height = 8.6 * (1 + (this.chaseDistMult - 1) * 0.75);
      const sinY = Math.sin(this.chaseYaw);
      const cosY = Math.cos(this.chaseYaw);
      this.currentFov = CHASE_BASE_FOV + this.chaseFovDelta;
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(x - sinY * dist, height, z - cosY * dist);
      this.blendedLookPos.set(x + sinY * 10.5, 1.8, z + cosY * 10.5);
      this.camera.lookAt(this.blendedLookPos);
    } else {
      this.currentFov = ISO_BASE_FOV + this.isoFovDelta;
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
      const distScale = this.isoDistMult;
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
    this.syncViewportMetrics();
    if (!this.initialized) {
      this.snapTo(state.x, state.z, state.heading);
    }
    if (dt <= 0) return;

    // Smooth mode blend (0 = isometric, 1 = chase)
    const targetBlend = this.mode === 'chase' ? 1 : 0;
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

    const isoTotalScale = this.zoomScale * this.isoDistMult;
    this.isoCamPos.set(
      this.targetPos.x + ISO_OFFSET_X * isoTotalScale,
      ISO_OFFSET_Y * isoTotalScale + carY * 0.35,
      this.targetPos.z + ISO_OFFSET_Z * isoTotalScale
    );
    this.isoLookPos.copy(this.targetPos);
    const isoFov =
      ISO_BASE_FOV +
      this.isoFovDelta +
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
      this.chaseDistMult;
    const chaseHeight =
      (8.6 + speedRatio * 0.95 + carY * 0.58) * (1 + (this.chaseDistMult - 1) * 0.72);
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
      this.chaseFovDelta +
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
   * Sweeping cinematic title-screen vista orbiting Trevi Fountain!
   */
  public updateTitleOrbit(
    rawDt: number,
    centerX: number = ROUNDABOUT_CENTER.x,
    centerZ: number = ROUNDABOUT_CENTER.z
  ): void {
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0, 0, 0.05);
    this.syncViewportMetrics();
    this.titleAngle += dt * 0.14;

    const orbitMult = 1.0 + (this.isoDistMult - 1.0) * 0.9;
    const orbitRadius = (66 + Math.sin(this.titleAngle * 1.4) * 5) * orbitMult;
    const orbitHeight = (44 + Math.cos(this.titleAngle * 0.9) * 4) * orbitMult;

    const camX = centerX + Math.cos(this.titleAngle) * orbitRadius;
    const camZ = centerZ + Math.sin(this.titleAngle) * orbitRadius;

    const targetTitleFov = ISO_BASE_FOV + this.isoFovDelta;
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
