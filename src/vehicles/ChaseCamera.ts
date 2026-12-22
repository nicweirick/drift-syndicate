import * as THREE from 'three';
import { ROUNDABOUT_CENTER } from '../types';
import type { VehicleState } from '../types';

const BASE_FOV = 30;
const BOOST_FOV_ADD = 3.2;
const PORTRAIT_MAX_FOV_ADD = 5.5;
const PORTRAIT_MAX_DIST_ADD = 0.38; // ramps smoothly to 1.38x at aspect = 0.46 (390x844 iPhone)

// Angled isometric-style diagonal offset matching photo-1..3.jpg (~48.3 deg pitch, ~72.3u dist)
const BASE_OFFSET_X = 34;
const BASE_OFFSET_Y = 54;
const BASE_OFFSET_Z = 34;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class ChaseCamera {
  public readonly camera: THREE.PerspectiveCamera;

  private readonly targetPos = new THREE.Vector3();
  private readonly targetVel = new THREE.Vector3();
  private readonly lookAhead = new THREE.Vector3();
  private readonly desiredLook = new THREE.Vector3();
  private readonly desiredCamPos = new THREE.Vector3();

  private zoomScale = 1.0;
  private currentFov = BASE_FOV;
  private portraitDistMult = 1.0;
  private portraitFovAdd = 0.0;
  private lastComputedAspect = -1;
  private shakeIntensity = 0;
  private shakeTime = 0;
  private titleAngle = 0.72;
  private initialized = false;

  constructor(cameraOrAspect?: THREE.PerspectiveCamera | number) {
    if (cameraOrAspect instanceof THREE.PerspectiveCamera) {
      this.camera = cameraOrAspect;
      this.camera.near = 1;
      this.camera.far = 620;
    } else {
      const aspect =
        typeof cameraOrAspect === 'number' && cameraOrAspect > 0
          ? cameraOrAspect
          : typeof window !== 'undefined' && window.innerHeight > 0
            ? window.innerWidth / window.innerHeight
            : 16 / 9;
      this.camera = new THREE.PerspectiveCamera(BASE_FOV, aspect, 1, 620);
    }
    this.syncPortraitMetrics();
    this.currentFov = BASE_FOV + this.portraitFovAdd;
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Computes smooth pullback distance & FOV boost for narrow portrait phone viewports
   * (aspect < 1.0) while leaving landscape phones and desktop completely untouched.
   */
  private syncPortraitMetrics(): void {
    const aspect = this.camera.aspect;
    if (Math.abs(aspect - this.lastComputedAspect) < 1e-4) return;
    this.lastComputedAspect = aspect;

    if (aspect < 1.0 && aspect > 0) {
      // Smoothly ramps from 0 at square (1.0) to 1.0 at iPhone portrait (0.46), clamped up to 1.12 for ultra-tall phones
      const portraitT = clamp((1.0 - aspect) / (1.0 - 0.46), 0, 1.12);
      this.portraitDistMult = 1.0 + portraitT * PORTRAIT_MAX_DIST_ADD;
      this.portraitFovAdd = clamp(portraitT * PORTRAIT_MAX_FOV_ADD, 0, 6.0);
    } else {
      this.portraitDistMult = 1.0;
      this.portraitFovAdd = 0.0;
    }
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.syncPortraitMetrics();
    this.currentFov = BASE_FOV + this.portraitFovAdd;
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
  }

  public addShake(intensity: number): void {
    if (!Number.isFinite(intensity) || intensity <= 0) return;
    this.shakeIntensity = Math.min(2.4, Math.max(this.shakeIntensity, intensity));
  }

  public snapTo(x: number, z: number): void {
    this.syncPortraitMetrics();
    this.targetPos.set(x, 0.7, z);
    this.targetVel.set(0, 0, 0);
    this.lookAhead.set(0, 0, 0);
    this.zoomScale = 1.0;
    this.currentFov = BASE_FOV + this.portraitFovAdd;
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
    const distScale = this.portraitDistMult;
    this.camera.position.set(
      x + BASE_OFFSET_X * distScale,
      BASE_OFFSET_Y * distScale,
      z + BASE_OFFSET_Z * distScale
    );
    this.camera.lookAt(this.targetPos);
    this.initialized = true;
  }

  public update(state: VehicleState, rawDt: number): void {
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0, 0, 0.05);
    this.syncPortraitMetrics();
    if (!this.initialized) {
      this.snapTo(state.x, state.z);
    }
    if (dt <= 0) return;

    // 1. Velocity look-ahead so corners, props & intersections stay generously visible ahead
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

    // 2. Critically-damped spring follow on look target (silky smooth, zero overshoot)
    this.desiredLook.set(
      state.x + this.lookAhead.x,
      0.7,
      state.z + this.lookAhead.z
    );

    const omega = 9.5;
    const f = 1 + 2 * dt * omega;
    const oo = omega * omega;
    const hoo = dt * oo;
    const hhoo = dt * hoo;
    const detInv = 1 / (f + hhoo);

    // X axis spring
    const detX = f * this.targetPos.x + dt * this.targetVel.x + hhoo * this.desiredLook.x;
    const detVx = this.targetVel.x + hoo * (this.desiredLook.x - this.targetPos.x);
    this.targetPos.x = detX * detInv;
    this.targetVel.x = detVx * detInv;

    // Z axis spring
    const detZ = f * this.targetPos.z + dt * this.targetVel.z + hhoo * this.desiredLook.z;
    const detVz = this.targetVel.z + hoo * (this.desiredLook.z - this.targetPos.z);
    this.targetPos.z = detZ * detInv;
    this.targetVel.z = detVz * detInv;

    // 3. Speed & nitro dynamic zoom-out + portrait pullback + subtle FOV punch
    const speedRatio = clamp(state.speed / 60, 0, 1.25);
    const driftZoom = state.isDrifting ? 0.04 : 0;
    const boostZoom = state.isBoosting ? 0.1 : 0;
    const desiredZoom = 1.0 + speedRatio * 0.13 + driftZoom + boostZoom;
    this.zoomScale = lerp(this.zoomScale, desiredZoom, 1 - Math.exp(-3.6 * dt));

    const desiredFov =
      BASE_FOV +
      this.portraitFovAdd +
      (state.isBoosting ? BOOST_FOV_ADD : 0) +
      speedRatio * 0.9;
    const nextFov = lerp(this.currentFov, desiredFov, 1 - Math.exp(-5.0 * dt));
    if (Math.abs(nextFov - this.currentFov) > 0.01) {
      this.currentFov = nextFov;
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    // 4. Camera shake overlay (decays cleanly without disturbing spring target)
    let shakeX = 0;
    let shakeY = 0;
    let shakeZ = 0;
    if (this.shakeIntensity > 0.005) {
      this.shakeTime += dt;
      const amp = this.shakeIntensity * 0.72;
      shakeX =
        (Math.sin(this.shakeTime * 57) * 0.6 + Math.cos(this.shakeTime * 93) * 0.4) * amp;
      shakeY = Math.sin(this.shakeTime * 71) * amp * 0.55;
      shakeZ =
        (Math.cos(this.shakeTime * 61) * 0.6 - Math.sin(this.shakeTime * 87) * 0.4) * amp;
      this.shakeIntensity *= Math.exp(-7.5 * dt);
      if (this.shakeIntensity < 0.005) this.shakeIntensity = 0;
    }

    const totalScale = this.zoomScale * this.portraitDistMult;
    this.desiredCamPos.set(
      this.targetPos.x + BASE_OFFSET_X * totalScale + shakeX,
      BASE_OFFSET_Y * totalScale + shakeY,
      this.targetPos.z + BASE_OFFSET_Z * totalScale + shakeZ
    );

    this.camera.position.copy(this.desiredCamPos);
    this.camera.lookAt(
      this.targetPos.x + shakeX * 0.35,
      this.targetPos.y + shakeY * 0.25,
      this.targetPos.z + shakeZ * 0.35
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

    const targetTitleFov = BASE_FOV + this.portraitFovAdd;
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
