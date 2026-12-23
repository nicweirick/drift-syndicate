import type { InputState } from '../types';

export type TouchSteeringMode = 'stick' | 'buttons';

export interface StickVector {
  /** Normalized horizontal deflection (-1 = full left, +1 = full right). */
  x: number;
  /** Normalized vertical deflection (-1 = full up, +1 = full down). */
  y: number;
  /** Overall deflection magnitude in [0, 1]. */
  magnitude: number;
}

const STEER_MODE_STORAGE_KEY = 'drift_syndicate_steer_mode';
const SVG_NS = 'http://www.w3.org/2000/svg';

function loadSavedSteeringMode(): TouchSteeringMode {
  try {
    const raw = window.localStorage.getItem(STEER_MODE_STORAGE_KEY);
    if (raw === 'buttons' || raw === 'stick') {
      return raw;
    }
  } catch {
    // Ignore restricted storage environments (private browsing / sandbox)
  }
  return 'stick';
}

function persistSteeringMode(mode: TouchSteeringMode): void {
  try {
    window.localStorage.setItem(STEER_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage write errors
  }
}

export class TouchControls {
  public readonly element: HTMLDivElement;

  // Left cluster refs
  private readonly brakeBtn: HTMLButtonElement;
  private readonly steerModeBtn: HTMLButtonElement;

  // Virtual 360° Thumbstick refs
  private readonly stickZone: HTMLDivElement;
  private readonly stickRing: HTMLDivElement;
  private readonly stickArcGroup: SVGGElement;
  private readonly stickArcPath: SVGPathElement;
  private readonly stickKnob: HTMLDivElement;
  private stickPointerId: number | null = null;
  private stickX = 0;
  private stickY = 0;
  private stickMag = 0;

  // Proportional L/R dual pad refs (alternate mode)
  private readonly steerPad: HTMLDivElement;
  private readonly steerLeftHalf: HTMLDivElement;
  private readonly steerRightHalf: HTMLDivElement;
  private readonly steerLeftFill: HTMLDivElement;
  private readonly steerRightFill: HTMLDivElement;
  private readonly steerPointers = new Map<number, number>(); // pointerId -> steerAxis (-1..+1)

  // Right cluster refs
  private readonly autoGasBtn: HTMLButtonElement;
  private readonly gasBtn: HTMLButtonElement;
  private readonly driftBtn: HTMLButtonElement;
  private readonly nitroBtn: HTMLButtonElement;

  private readonly brakePointers = new Set<number>();
  private readonly gasPointers = new Set<number>();
  private readonly driftPointers = new Set<number>();
  private readonly nitroPointers = new Set<number>();

  private enabled: boolean;
  private suppressed = false;
  private autoGas = true;
  private steeringMode: TouchSteeringMode;
  private readonly onVisibilityChange?: (actuallyVisible: boolean) => void;

  private readonly handleWindowBlur = (): void => {
    this.resetInputs();
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.resetInputs();
    }
  };

  constructor(
    parent: HTMLElement,
    onVisibilityChange?: (actuallyVisible: boolean) => void
  ) {
    this.onVisibilityChange = onVisibilityChange;
    this.enabled = TouchControls.detectTouchDevice();
    this.steeringMode = loadSavedSteeringMode();

    this.element = document.createElement('div');
    this.element.className = 'ds-touch-layer';
    this.element.addEventListener('contextmenu', (e) => e.preventDefault());

    // ==================== LEFT THUMB: BRK/REV + STICK/L-R TOGGLE + THUMBSTICK / PAD ====================
    const leftCluster = document.createElement('div');
    leftCluster.className = 'ds-touch-left';

    const leftTopRow = document.createElement('div');
    leftTopRow.className = 'ds-touch-left-top';

    this.brakeBtn = document.createElement('button');
    this.brakeBtn.type = 'button';
    this.brakeBtn.className = 'ds-touch-btn ds-touch-brake';
    this.brakeBtn.setAttribute('aria-label', 'Brake or Reverse');
    this.brakeBtn.textContent = 'BRK / REV';

    this.steerModeBtn = document.createElement('button');
    this.steerModeBtn.type = 'button';
    this.steerModeBtn.className = 'ds-touch-mode-toggle';
    this.steerModeBtn.setAttribute('aria-label', 'Toggle Steering Mode');
    this.steerModeBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.setSteeringMode(this.steeringMode === 'stick' ? 'buttons' : 'stick');
      this.steerModeBtn.blur();
    });

    leftTopRow.append(this.brakeBtn, this.steerModeBtn);

    // 360° Virtual Thumbstick (default)
    this.stickZone = document.createElement('div');
    this.stickZone.className = 'ds-touch-stick-zone';
    this.stickZone.setAttribute('role', 'slider');
    this.stickZone.setAttribute('aria-label', '360 Degree Steering Stick');

    this.stickRing = document.createElement('div');
    this.stickRing.className = 'ds-touch-stick-ring';

    // Subtle 4-way compass ticks + directional aim arc SVG
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'ds-touch-stick-svg');
    svg.setAttribute('viewBox', '0 0 120 120');

    // Inner track ring
    const trackCircle = document.createElementNS(SVG_NS, 'circle');
    trackCircle.setAttribute('class', 'ds-stick-track');
    trackCircle.setAttribute('cx', '60');
    trackCircle.setAttribute('cy', '60');
    trackCircle.setAttribute('r', '44');
    svg.appendChild(trackCircle);

    // 4-way compass ticks (N, E, S, W)
    const ticks: Array<[number, number, number, number]> = [
      [60, 7, 60, 15],
      [113, 60, 105, 60],
      [60, 113, 60, 105],
      [7, 60, 15, 60],
    ];
    for (const [x1, y1, x2, y2] of ticks) {
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('class', 'ds-stick-tick');
      line.setAttribute('x1', String(x1));
      line.setAttribute('y1', String(y1));
      line.setAttribute('x2', String(x2));
      line.setAttribute('y2', String(y2));
      svg.appendChild(line);
    }

    // Rotating directional aim arc (pointing +X at angle 0, ~64° sweep)
    this.stickArcGroup = document.createElementNS(SVG_NS, 'g');
    this.stickArcGroup.setAttribute('class', 'ds-stick-arc-group');
    this.stickArcPath = document.createElementNS(SVG_NS, 'path');
    this.stickArcPath.setAttribute('class', 'ds-stick-arc');
    // Arc of radius 51 centered at (60,60) from -32° to +32°
    const arcR = 51;
    const halfSweep = (32 * Math.PI) / 180;
    const sx = (60 + Math.cos(-halfSweep) * arcR).toFixed(2);
    const sy = (60 + Math.sin(-halfSweep) * arcR).toFixed(2);
    const ex = (60 + Math.cos(halfSweep) * arcR).toFixed(2);
    const ey = (60 + Math.sin(halfSweep) * arcR).toFixed(2);
    this.stickArcPath.setAttribute(
      'd',
      `M ${sx} ${sy} A ${arcR} ${arcR} 0 0 1 ${ex} ${ey}`
    );
    this.stickArcGroup.appendChild(this.stickArcPath);
    svg.appendChild(this.stickArcGroup);

    this.stickKnob = document.createElement('div');
    this.stickKnob.className = 'ds-touch-stick-knob';

    this.stickRing.append(svg, this.stickKnob);
    this.stickZone.appendChild(this.stickRing);

    // Classic L/R proportional dual steering pad (alternate mode)
    this.steerPad = document.createElement('div');
    this.steerPad.className = 'ds-touch-steer-pad';
    this.steerPad.setAttribute('role', 'group');
    this.steerPad.setAttribute('aria-label', 'Left and Right Steering Pad');

    this.steerLeftHalf = document.createElement('div');
    this.steerLeftHalf.className = 'ds-touch-steer-half ds-touch-steer-left';
    this.steerLeftFill = document.createElement('div');
    this.steerLeftFill.className = 'ds-touch-steer-fill left';
    const leftArrow = document.createElement('span');
    leftArrow.className = 'ds-touch-arrow';
    leftArrow.textContent = '◀';
    this.steerLeftHalf.append(this.steerLeftFill, leftArrow);

    const steerDivider = document.createElement('div');
    steerDivider.className = 'ds-touch-steer-divider';

    this.steerRightHalf = document.createElement('div');
    this.steerRightHalf.className = 'ds-touch-steer-half ds-touch-steer-right';
    this.steerRightFill = document.createElement('div');
    this.steerRightFill.className = 'ds-touch-steer-fill right';
    const rightArrow = document.createElement('span');
    rightArrow.className = 'ds-touch-arrow';
    rightArrow.textContent = '▶';
    this.steerRightHalf.append(this.steerRightFill, rightArrow);

    this.steerPad.append(this.steerLeftHalf, steerDivider, this.steerRightHalf);

    leftCluster.append(leftTopRow, this.stickZone, this.steerPad);

    // ==================== RIGHT THUMB: AUTO-GAS + DRIFT + NOS (+ GAS) ====================
    const rightCluster = document.createElement('div');
    rightCluster.className = 'ds-touch-right';

    const topTools = document.createElement('div');
    topTools.className = 'ds-touch-right-top';

    this.autoGasBtn = document.createElement('button');
    this.autoGasBtn.type = 'button';
    this.autoGasBtn.className = 'ds-touch-autogas on';
    this.autoGasBtn.setAttribute('aria-pressed', 'true');
    this.autoGasBtn.textContent = 'AUTO-GAS: ON';
    this.autoGasBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.autoGas = !this.autoGas;
      if (this.autoGas) {
        this.gasPointers.clear();
        this.gasBtn.classList.remove('pressed');
      }
      this.syncAutoGasUI();
      this.autoGasBtn.blur();
    });

    topTools.appendChild(this.autoGasBtn);

    const pedalsGrid = document.createElement('div');
    pedalsGrid.className = 'ds-touch-pedals';

    this.nitroBtn = document.createElement('button');
    this.nitroBtn.type = 'button';
    this.nitroBtn.className = 'ds-touch-btn ds-touch-nitro';
    this.nitroBtn.setAttribute('aria-label', 'Nitro Boost');
    this.nitroBtn.innerHTML =
      '<span class="ds-touch-main">NOS</span><span class="ds-touch-sub">BOOST</span>';

    this.driftBtn = document.createElement('button');
    this.driftBtn.type = 'button';
    this.driftBtn.className = 'ds-touch-btn ds-touch-drift';
    this.driftBtn.setAttribute('aria-label', 'Handbrake Drift');
    this.driftBtn.innerHTML =
      '<span class="ds-touch-main">DRIFT</span><span class="ds-touch-sub">SLIDE</span>';

    this.gasBtn = document.createElement('button');
    this.gasBtn.type = 'button';
    this.gasBtn.className = 'ds-touch-btn ds-touch-gas ds-hidden';
    this.gasBtn.setAttribute('aria-label', 'Accelerate');
    this.gasBtn.innerHTML =
      '<span class="ds-touch-main">GAS</span><span class="ds-touch-sub">DRIVE</span>';

    pedalsGrid.append(this.nitroBtn, this.driftBtn, this.gasBtn);
    rightCluster.append(topTools, pedalsGrid);

    this.element.append(leftCluster, rightCluster);
    parent.appendChild(this.element);

    // Wire multi-touch Pointer Events
    this.bindVirtualStick();
    this.bindSteerPad();
    this.bindHoldButton(this.brakeBtn, this.brakePointers);
    this.bindHoldButton(this.driftBtn, this.driftPointers);
    this.bindHoldButton(this.nitroBtn, this.nitroPointers);
    this.bindHoldButton(this.gasBtn, this.gasPointers);

    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.syncSteeringModeUI();
    this.syncAutoGasUI();
    this.syncVisibility();
  }

  public static detectTouchDevice(): boolean {
    if (typeof window === 'undefined') return false;
    const coarse =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const hasTouch = 'ontouchstart' in window;
    const maxTouch =
      typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
    return coarse || hasTouch || maxTouch;
  }

  private bindVirtualStick(): void {
    const updateFromClientPos = (clientX: number, clientY: number): void => {
      const rect = this.stickRing.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);

      // Reach full deflection cleanly near outer ring perimeter
      const maxInputR = Math.max(22, rect.width * 0.34);
      const maxKnobR = Math.max(18, rect.width * 0.29);

      if (dist <= 0.5) {
        this.stickX = 0;
        this.stickY = 0;
        this.stickMag = 0;
        this.syncStickVisuals(0, 0, 0);
        return;
      }

      const ux = dx / dist;
      const uy = dy / dist;
      const mag = Math.min(1, dist / maxInputR);
      this.stickX = ux * mag;
      this.stickY = uy * mag;
      this.stickMag = mag;

      const knobTravel = Math.min(dist, maxKnobR);
      this.syncStickVisuals(ux * knobTravel, uy * knobTravel, mag);
    };

    this.stickZone.addEventListener('pointerdown', (e) => {
      if (this.steeringMode !== 'stick') return;
      e.preventDefault();
      e.stopPropagation();
      if (this.stickPointerId !== null && this.stickPointerId !== e.pointerId) {
        return;
      }
      this.stickPointerId = e.pointerId;
      try {
        this.stickZone.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic PointerEvents in automated tests may not support capture
      }
      this.stickRing.classList.add('active');
      updateFromClientPos(e.clientX, e.clientY);
    });

    this.stickZone.addEventListener('pointermove', (e) => {
      if (this.stickPointerId !== e.pointerId) return;
      e.preventDefault();
      updateFromClientPos(e.clientX, e.clientY);
    });

    const releaseStick = (e: PointerEvent): void => {
      if (this.stickPointerId !== e.pointerId) return;
      e.preventDefault();
      this.stickPointerId = null;
      this.stickX = 0;
      this.stickY = 0;
      this.stickMag = 0;
      this.stickRing.classList.remove('active');
      this.syncStickVisuals(0, 0, 0);
      try {
        if (this.stickZone.hasPointerCapture(e.pointerId)) {
          this.stickZone.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture release errors
      }
    };

    this.stickZone.addEventListener('pointerup', releaseStick);
    this.stickZone.addEventListener('pointercancel', releaseStick);
    this.stickZone.addEventListener('lostpointercapture', releaseStick);
  }

  private syncStickVisuals(knobX: number, knobY: number, mag: number): void {
    this.stickKnob.style.transform = `translate3d(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px, 0)`;

    if (mag > 0.1) {
      const deg = (Math.atan2(this.stickY, this.stickX) * 180) / Math.PI;
      this.stickArcGroup.setAttribute('transform', `rotate(${deg.toFixed(1)} 60 60)`);
      this.stickArcPath.style.opacity = Math.min(1, 0.35 + mag * 0.65).toFixed(2);
    } else {
      this.stickArcPath.style.opacity = '0';
    }
  }

  private bindSteerPad(): void {
    // Returns proportional steerAxis in [-1, +1] (+1 = full left, -1 = full right)
    const resolveSteerAxis = (clientX: number): number => {
      const rect = this.steerPad.getBoundingClientRect();
      if (rect.width <= 0) return 0;
      const u = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const centered = (0.5 - u) * 2; // +1 at far left, -1 at far right
      const deadzone = 0.1;
      const abs = Math.abs(centered);
      if (abs <= deadzone) return 0;
      const scaled = Math.min(1, (abs - deadzone) / (0.86 - deadzone));
      return Math.sign(centered) * scaled;
    };

    const syncPadVisuals = (): void => {
      const axis = this.computeButtonsSteerAxis();
      const leftAmt = axis > 0.04 ? axis : 0;
      const rightAmt = axis < -0.04 ? -axis : 0;

      this.steerLeftHalf.classList.toggle('pressed', leftAmt > 0);
      this.steerRightHalf.classList.toggle('pressed', rightAmt > 0);
      this.steerLeftFill.style.transform = `scaleX(${leftAmt.toFixed(3)})`;
      this.steerRightFill.style.transform = `scaleX(${rightAmt.toFixed(3)})`;
    };

    this.steerPad.addEventListener('pointerdown', (e) => {
      if (this.steeringMode !== 'buttons') return;
      e.preventDefault();
      e.stopPropagation();
      try {
        this.steerPad.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic test PointerEvents may skip capture
      }
      this.steerPointers.set(e.pointerId, resolveSteerAxis(e.clientX));
      syncPadVisuals();
    });

    this.steerPad.addEventListener('pointermove', (e) => {
      if (!this.steerPointers.has(e.pointerId)) return;
      e.preventDefault();
      this.steerPointers.set(e.pointerId, resolveSteerAxis(e.clientX));
      syncPadVisuals();
    });

    const releaseSteer = (e: PointerEvent): void => {
      if (!this.steerPointers.has(e.pointerId)) return;
      e.preventDefault();
      this.steerPointers.delete(e.pointerId);
      try {
        if (this.steerPad.hasPointerCapture(e.pointerId)) {
          this.steerPad.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture release errors
      }
      syncPadVisuals();
    };

    this.steerPad.addEventListener('pointerup', releaseSteer);
    this.steerPad.addEventListener('pointercancel', releaseSteer);
    this.steerPad.addEventListener('lostpointercapture', releaseSteer);
  }

  private computeButtonsSteerAxis(): number {
    if (this.steerPointers.size === 0) return 0;
    let sum = 0;
    for (const v of this.steerPointers.values()) {
      sum += v;
    }
    return Math.max(-1, Math.min(1, sum));
  }

  private bindHoldButton(btn: HTMLButtonElement, bucket: Set<number>): void {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic test PointerEvents may skip capture
      }
      bucket.add(e.pointerId);
      btn.classList.add('pressed');
      btn.blur();
    });

    const release = (e: PointerEvent): void => {
      if (!bucket.has(e.pointerId)) return;
      e.preventDefault();
      bucket.delete(e.pointerId);
      btn.classList.toggle('pressed', bucket.size > 0);
      try {
        if (btn.hasPointerCapture(e.pointerId)) {
          btn.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture release errors
      }
    };

    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
  }

  private syncSteeringModeUI(): void {
    const isStick = this.steeringMode === 'stick';
    this.stickZone.classList.toggle('ds-hidden', !isStick);
    this.steerPad.classList.toggle('ds-hidden', isStick);
    this.element.classList.toggle('mode-stick', isStick);
    this.element.classList.toggle('mode-buttons', !isStick);
    this.steerModeBtn.classList.toggle('stick-active', isStick);
    this.steerModeBtn.textContent = isStick ? 'STICK' : 'L / R';
    this.steerModeBtn.title = isStick
      ? '360° Thumbstick active — tap for L/R buttons'
      : 'L/R Buttons active — tap for 360° Thumbstick';
  }

  private syncAutoGasUI(): void {
    this.autoGasBtn.classList.toggle('on', this.autoGas);
    this.autoGasBtn.setAttribute('aria-pressed', this.autoGas ? 'true' : 'false');
    this.autoGasBtn.textContent = this.autoGas ? 'AUTO-GAS: ON' : 'AUTO-GAS: OFF';
    this.gasBtn.classList.toggle('ds-hidden', this.autoGas);
    this.element.classList.toggle('manual-gas', !this.autoGas);
  }

  private syncVisibility(): void {
    const show = this.enabled && !this.suppressed;
    this.element.classList.toggle('ds-hidden', !show);
    if (!show) {
      this.resetInputs();
    }
    this.onVisibilityChange?.(show);
  }

  public getSteeringMode(): TouchSteeringMode {
    return this.steeringMode;
  }

  public setSteeringMode(mode: TouchSteeringMode): void {
    if (mode !== 'stick' && mode !== 'buttons') return;
    if (this.steeringMode !== mode) {
      this.steeringMode = mode;
      persistSteeringMode(mode);
      this.resetSteeringInputs();
      this.syncSteeringModeUI();
    }
  }

  public getStickVector(): StickVector {
    if (!this.isVisible() || this.steeringMode !== 'stick') {
      return { x: 0, y: 0, magnitude: 0 };
    }
    return {
      x: this.stickX,
      y: this.stickY,
      magnitude: this.stickMag,
    };
  }

  public setVisible(visible: boolean): void {
    this.enabled = visible;
    this.syncVisibility();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isVisible(): boolean {
    return this.enabled && !this.suppressed;
  }

  public isAutoGasDriving(): boolean {
    return this.isVisible() && this.autoGas && this.gasPointers.size === 0;
  }

  public setSuppressed(suppressed: boolean): void {
    if (this.suppressed === suppressed) return;
    this.suppressed = suppressed;
    this.syncVisibility();
  }

  private resetSteeringInputs(): void {
    this.stickPointerId = null;
    this.stickX = 0;
    this.stickY = 0;
    this.stickMag = 0;
    this.stickRing.classList.remove('active');
    this.syncStickVisuals(0, 0, 0);

    this.steerPointers.clear();
    this.steerLeftHalf.classList.remove('pressed');
    this.steerRightHalf.classList.remove('pressed');
    this.steerLeftFill.style.transform = 'scaleX(0)';
    this.steerRightFill.style.transform = 'scaleX(0)';
  }

  public resetInputs(): void {
    this.resetSteeringInputs();
    this.brakePointers.clear();
    this.gasPointers.clear();
    this.driftPointers.clear();
    this.nitroPointers.clear();

    this.brakeBtn.classList.remove('pressed');
    this.gasBtn.classList.remove('pressed');
    this.driftBtn.classList.remove('pressed');
    this.nitroBtn.classList.remove('pressed');
  }

  public getInput(): InputState {
    if (!this.isVisible()) {
      return {
        throttle: false,
        brake: false,
        left: false,
        right: false,
        handbrake: false,
        nitro: false,
        steerAxis: 0,
        targetHeading: null,
        stickMagnitude: 0,
      };
    }

    const brake = this.brakePointers.size > 0;
    const handbrake = this.driftPointers.size > 0;
    const nitro = this.nitroPointers.size > 0;
    const throttle = brake ? false : this.autoGas || this.gasPointers.size > 0;

    if (this.steeringMode === 'stick') {
      return {
        throttle,
        brake,
        left: false,
        right: false,
        handbrake,
        nitro,
        steerAxis: 0,
        targetHeading: null,
        stickMagnitude: this.stickMag,
      };
    }

    const steerAxis = this.computeButtonsSteerAxis();
    return {
      throttle,
      brake,
      left: steerAxis > 0.05,
      right: steerAxis < -0.05,
      handbrake,
      nitro,
      steerAxis,
      targetHeading: null,
      stickMagnitude: 0,
    };
  }

  public dispose(): void {
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.resetInputs();
    this.element.remove();
  }
}
