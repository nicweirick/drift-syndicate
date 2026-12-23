import * as THREE from 'three';
import type { CarCustomization, CarSpec, VehicleState } from '../types';
import { buildPlayerCar } from './CarMeshBuilder';
import type { PlayerCarHandle } from './CarMeshBuilder';

const PARKED_SHOWROOM_STATE: VehicleState = {
  x: 0,
  z: 0,
  y: 0,
  vx: 0,
  vz: 0,
  vy: 0,
  heading: 0,
  angularVel: 0,
  speed: 0,
  speedKmh: 0,
  forwardSpeed: 0,
  lateralSpeed: 0,
  steerAngle: 0.24, // Classic hero 3/4 showroom front wheel angle!
  driftAngleDeg: 0,
  isDrifting: false,
  driftDuration: 0,
  driftCash: 0,
  driftMultiplier: 1,
  driftRingProgress: 0,
  driftComboTimer: 0,
  inDriftZone: false,
  isAirborne: false,
  airTime: 0,
  airPitch: 0,
  nitro: 100,
  maxNitro: 100,
  isBoosting: false,
  pitch: 0,
  roll: 0,
  wheelSpin: 0,
};

/**
 * Self-contained, mobile-friendly 3D Spinning Garage Showroom!
 * Reuses a single lightweight WebGLRenderer (zero shadow maps, DPR <= 1.5),
 * stops its RAF loop immediately when hidden (`setActive(false)` -> 0% GPU cost while driving),
 * updates paint/spoiler/underglow in-place without rebuilding geometry, and supports drag-to-spin!
 */
export class ShowroomPreview {
  private readonly container: HTMLElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly turntable: THREE.Group;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly skyColorDay = new THREE.Color(0xdbeaf0);
  private readonly skyColorNight = new THREE.Color(0x131d33);

  private readonly pedestalMat: THREE.MeshLambertMaterial;
  private readonly trimRingMat: THREE.MeshStandardMaterial;
  private readonly innerDiscMat: THREE.MeshLambertMaterial;
  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  private carHandle: PlayerCarHandle | null = null;
  private currentSpecId: string | null = null;
  private isNight = false;
  private active = false;
  private disposed = false;

  private rafId: number | null = null;
  private lastFrameMs = 0;

  // Turntable rotation & pointer drag-to-spin state
  private spinAngle = 0.56;
  private dragPointerId: number | null = null;
  private lastPointerX = 0;
  private dragAngularVel = 0;

  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = this.skyColorDay.clone();

    const width = Math.max(160, container.clientWidth || 320);
    const height = Math.max(100, container.clientHeight || 180);
    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.5, 60);
    this.updateCameraFraming(width, height);

    // Warm Solar Riviera 3-point showroom lighting (zero shadow maps = locked mobile 60fps)
    this.sunLight = new THREE.DirectionalLight(0xfff5dc, 2.05);
    this.sunLight.position.set(8, 12, 9);
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(0xbce4f5, 0xe8cfa8, 1.15);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(0xffdca6, 0.78);
    this.rimLight.position.set(-9, 6, -8);
    this.scene.add(this.rimLight);

    // Sunlit Travertine Circular Turntable Pedestal
    this.turntable = new THREE.Group();
    this.turntable.rotation.y = this.spinAngle;
    this.scene.add(this.turntable);

    this.pedestalMat = new THREE.MeshLambertMaterial({ color: 0xefe1c4 });
    this.innerDiscMat = new THREE.MeshLambertMaterial({ color: 0x9b9085 });
    this.trimRingMat = new THREE.MeshStandardMaterial({
      color: 0xe6ac36,
      roughness: 0.28,
      metalness: 0.45,
      emissive: 0x2b1d06,
      emissiveIntensity: 0.25,
    });
    this.disposableMats.push(this.pedestalMat, this.innerDiscMat, this.trimRingMat);

    // Stepped travertine stone base (top flush at y = 0!)
    const baseGeo = new THREE.CylinderGeometry(3.45, 3.72, 0.34, 40);
    this.disposableGeos.push(baseGeo);
    const baseMesh = new THREE.Mesh(baseGeo, this.pedestalMat);
    baseMesh.position.y = -0.175;
    this.turntable.add(baseMesh);

    // Subtle warm taupe showroom deck inlay so neon underglow contrasts crisply!
    const deckGeo = new THREE.CylinderGeometry(3.15, 3.15, 0.02, 40);
    this.disposableGeos.push(deckGeo);
    const deckMesh = new THREE.Mesh(deckGeo, this.innerDiscMat);
    deckMesh.position.y = -0.008;
    this.turntable.add(deckMesh);

    // Brass / Riviera Gold turntable edge bevel ring
    const ringGeo = new THREE.TorusGeometry(3.46, 0.055, 10, 48);
    ringGeo.rotateX(Math.PI / 2);
    this.disposableGeos.push(ringGeo);
    const ringMesh = new THREE.Mesh(ringGeo, this.trimRingMat);
    ringMesh.position.y = -0.02;
    this.turntable.add(ringMesh);

    // Create dedicated lightweight WebGLRenderer safely (degrades gracefully if headless lacks WebGL)
    if (typeof document !== 'undefined' && typeof WebGLRenderingContext !== 'undefined') {
      try {
        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: false,
          powerPreference: 'default',
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setSize(width, height, false);
        renderer.shadowMap.enabled = false;
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.touchAction = 'none';
        renderer.domElement.style.cursor = 'grab';
        container.appendChild(renderer.domElement);
        this.renderer = renderer;
      } catch {
        this.renderer = null;
      }
    }

    // Bind drag-to-spin pointer events
    this.onPointerDownBound = (e: PointerEvent) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e: PointerEvent) => this.handlePointerMove(e);
    this.onPointerUpBound = (e: PointerEvent) => this.handlePointerUp(e);

    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.addEventListener('pointerdown', this.onPointerDownBound);
      dom.addEventListener('pointermove', this.onPointerMoveBound);
      dom.addEventListener('pointerup', this.onPointerUpBound);
      dom.addEventListener('pointercancel', this.onPointerUpBound);
    }

    this.applyLighting();
  }

  private updateCameraFraming(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;
    // Frame the full car + spoiler + turntable comfortably across tall, square, and wide-banner containers
    const narrowPull = aspect < 1.35 ? 1 + (1.35 - aspect) * 0.42 : 1.0;
    const wideScale = aspect > 2.2 ? 0.94 : 1.0;
    const scale = narrowPull * wideScale;
    this.camera.fov = aspect < 1.2 ? 38 : aspect > 2.2 ? 32 : 34;
    this.camera.position.set(5.3 * scale, 2.7 * scale, 6.1 * scale);
    this.camera.lookAt(0, 0.72, 0);
    this.camera.updateProjectionMatrix();
  }

  private applyLighting(): void {
    if (this.isNight) {
      (this.scene.background as THREE.Color).copy(this.skyColorNight);
      this.sunLight.color.setHex(0x88b4e8);
      this.sunLight.intensity = 0.65;
      this.hemiLight.color.setHex(0x2c4878);
      this.hemiLight.groundColor.setHex(0x1b2234);
      this.hemiLight.intensity = 0.72;
      this.rimLight.color.setHex(0xf5c249);
      this.rimLight.intensity = 0.85;
      this.pedestalMat.color.setHex(0x474f63);
      this.innerDiscMat.color.setHex(0x282f40);
    } else {
      (this.scene.background as THREE.Color).copy(this.skyColorDay);
      this.sunLight.color.setHex(0xfff5dc);
      this.sunLight.intensity = 2.05;
      this.hemiLight.color.setHex(0xbce4f5);
      this.hemiLight.groundColor.setHex(0xe8cfa8);
      this.hemiLight.intensity = 1.15;
      this.rimLight.color.setHex(0xffdca6);
      this.rimLight.intensity = 0.78;
      this.pedestalMat.color.setHex(0xefe1c4);
      this.innerDiscMat.color.setHex(0x8f857b);
    }
    if (this.carHandle) {
      this.carHandle.setNightMode(this.isNight ? 1.0 : 0.0);
    }
  }

  public setCar(spec: CarSpec, colorHex: string, custom?: CarCustomization): void {
    if (this.disposed) return;

    // Fast in-place update when swapping Paint / Spoiler / Underglow on the same car (zero geometry churn!)
    if (this.carHandle && this.currentSpecId === spec.id) {
      this.carHandle.setColor(colorHex);
      this.carHandle.setSpoiler(custom?.spoiler ?? 'stock');
      this.carHandle.setUnderglow(custom?.underglow ?? 'none');
      this.carHandle.setNightMode(this.isNight ? 1.0 : 0.0);
      this.renderOnce();
      return;
    }

    // Switching to a different car model -> cleanly dispose previous mesh before building new one
    if (this.carHandle) {
      this.turntable.remove(this.carHandle.group);
      this.carHandle.dispose();
      this.carHandle = null;
    }

    this.currentSpecId = spec.id;
    const handle = buildPlayerCar(spec, colorHex, custom);
    handle.setNightMode(this.isNight ? 1.0 : 0.0);
    handle.updateVisuals(PARKED_SHOWROOM_STATE, 0);
    this.carHandle = handle;
    this.turntable.add(handle.group);
    this.renderOnce();
  }

  public setNightPreview(night: boolean): void {
    if (this.disposed) return;
    this.isNight = Boolean(night);
    this.applyLighting();
    this.renderOnce();
  }

  public setActive(active: boolean): void {
    if (this.disposed) return;
    const next = Boolean(active);
    if (next === this.active) {
      if (next) this.resize();
      return;
    }
    this.active = next;

    if (this.active) {
      this.resize();
      this.lastFrameMs = typeof performance !== 'undefined' ? performance.now() : 0;
      this.scheduleNextFrame();
    } else {
      if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(this.rafId);
      }
      this.rafId = null;
      this.dragPointerId = null;
      this.dragAngularVel = 0;
    }
  }

  public resize(): void {
    if (this.disposed || !this.renderer) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 2 || height <= 2) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height, false);
    this.updateCameraFraming(width, height);
    this.renderOnce();
  }

  private renderOnce(): void {
    if (this.disposed || !this.renderer) return;
    this.renderer.render(this.scene, this.camera);
  }

  private scheduleNextFrame(): void {
    if (!this.active || this.disposed || typeof requestAnimationFrame === 'undefined') return;
    this.rafId = requestAnimationFrame((nowMs) => {
      this.rafId = null;
      if (!this.active || this.disposed) return;
      const dt = Math.min(0.05, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
      this.lastFrameMs = nowMs;

      if (this.dragPointerId === null) {
        // Gentle automatic showroom turntable rotation + smooth decay of manual drag inertia
        this.spinAngle += (0.44 + this.dragAngularVel) * dt;
        this.dragAngularVel *= Math.exp(-4.5 * dt);
        if (Math.abs(this.dragAngularVel) < 0.005) this.dragAngularVel = 0;
      }
      this.turntable.rotation.y = this.spinAngle;

      // Keep car visual sheen & idle subtle life updated cleanly
      if (this.carHandle) {
        this.carHandle.updateVisuals(PARKED_SHOWROOM_STATE, dt);
      }

      this.renderOnce();
      this.scheduleNextFrame();
    });
  }

  private handlePointerDown(e: PointerEvent): void {
    if (!this.active || this.dragPointerId !== null) return;
    this.dragPointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.dragAngularVel = 0;
    if (this.renderer) {
      this.renderer.domElement.style.cursor = 'grabbing';
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Safe for synthetic events
      }
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.dragPointerId !== e.pointerId) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    const deltaRad = dx * 0.011;
    this.spinAngle += deltaRad;
    this.dragAngularVel = Math.max(-5, Math.min(5, deltaRad * 32));
    this.turntable.rotation.y = this.spinAngle;
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.dragPointerId !== e.pointerId) return;
    this.dragPointerId = null;
    if (this.renderer) {
      this.renderer.domElement.style.cursor = 'grab';
      try {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Safe for synthetic events
      }
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.setActive(false);
    this.disposed = true;

    if (this.carHandle) {
      this.turntable.remove(this.carHandle.group);
      this.carHandle.dispose();
      this.carHandle = null;
    }

    for (let i = 0; i < this.disposableGeos.length; i++) {
      this.disposableGeos[i].dispose();
    }
    for (let i = 0; i < this.disposableMats.length; i++) {
      this.disposableMats[i].dispose();
    }

    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('pointerdown', this.onPointerDownBound);
      dom.removeEventListener('pointermove', this.onPointerMoveBound);
      dom.removeEventListener('pointerup', this.onPointerUpBound);
      dom.removeEventListener('pointercancel', this.onPointerUpBound);
      this.renderer.dispose();
      if (dom.parentElement === this.container) {
        this.container.removeChild(dom);
      }
      this.renderer = null;
    }
  }
}
