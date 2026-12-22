import type { InputState } from '../types';

export class TouchControls {
  public readonly element: HTMLDivElement;

  private readonly steerPad: HTMLDivElement;
  private readonly steerLeftHalf: HTMLDivElement;
  private readonly steerRightHalf: HTMLDivElement;
  private readonly brakeBtn: HTMLButtonElement;
  private readonly autoGasBtn: HTMLButtonElement;
  private readonly gasBtn: HTMLButtonElement;
  private readonly driftBtn: HTMLButtonElement;
  private readonly nitroBtn: HTMLButtonElement;

  private readonly steerPointers = new Map<number, 'left' | 'right'>();
  private readonly brakePointers = new Set<number>();
  private readonly gasPointers = new Set<number>();
  private readonly driftPointers = new Set<number>();
  private readonly nitroPointers = new Set<number>();

  private enabled: boolean;
  private suppressed = false;
  private autoGas = true;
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

    this.element = document.createElement('div');
    this.element.className = 'ds-touch-layer';
    this.element.addEventListener('contextmenu', (e) => e.preventDefault());

    // ==================== LEFT THUMB: BRK/REV + DUAL STEER PAD ====================
    const leftCluster = document.createElement('div');
    leftCluster.className = 'ds-touch-left';

    this.brakeBtn = document.createElement('button');
    this.brakeBtn.type = 'button';
    this.brakeBtn.className = 'ds-touch-btn ds-touch-brake';
    this.brakeBtn.setAttribute('aria-label', 'Brake or Reverse');
    this.brakeBtn.textContent = 'BRK / REV';

    this.steerPad = document.createElement('div');
    this.steerPad.className = 'ds-touch-steer-pad';
    this.steerPad.setAttribute('role', 'group');
    this.steerPad.setAttribute('aria-label', 'Steering Pad');

    this.steerLeftHalf = document.createElement('div');
    this.steerLeftHalf.className = 'ds-touch-steer-half ds-touch-steer-left';
    this.steerLeftHalf.innerHTML = '<span class="ds-touch-arrow">◀</span>';

    const steerDivider = document.createElement('div');
    steerDivider.className = 'ds-touch-steer-divider';

    this.steerRightHalf = document.createElement('div');
    this.steerRightHalf.className = 'ds-touch-steer-half ds-touch-steer-right';
    this.steerRightHalf.innerHTML = '<span class="ds-touch-arrow">▶</span>';

    this.steerPad.append(this.steerLeftHalf, steerDivider, this.steerRightHalf);
    leftCluster.append(this.brakeBtn, this.steerPad);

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
    this.bindSteerPad();
    this.bindHoldButton(this.brakeBtn, this.brakePointers);
    this.bindHoldButton(this.driftBtn, this.driftPointers);
    this.bindHoldButton(this.nitroBtn, this.nitroPointers);
    this.bindHoldButton(this.gasBtn, this.gasPointers);

    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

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

  private bindSteerPad(): void {
    const resolveSide = (clientX: number): 'left' | 'right' => {
      const rect = this.steerPad.getBoundingClientRect();
      if (rect.width <= 0) return 'left';
      return clientX - rect.left < rect.width * 0.5 ? 'left' : 'right';
    };

    const syncSteerVisuals = (): void => {
      let hasLeft = false;
      let hasRight = false;
      for (const side of this.steerPointers.values()) {
        if (side === 'left') hasLeft = true;
        else hasRight = true;
      }
      this.steerLeftHalf.classList.toggle('pressed', hasLeft);
      this.steerRightHalf.classList.toggle('pressed', hasRight);
    };

    this.steerPad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        this.steerPad.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic test PointerEvents may not have an active pointerId to capture
      }
      this.steerPointers.set(e.pointerId, resolveSide(e.clientX));
      syncSteerVisuals();
    });

    this.steerPad.addEventListener('pointermove', (e) => {
      if (!this.steerPointers.has(e.pointerId)) return;
      e.preventDefault();
      this.steerPointers.set(e.pointerId, resolveSide(e.clientX));
      syncSteerVisuals();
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
        // Ignore capture release errors on synthetic events
      }
      syncSteerVisuals();
    };

    this.steerPad.addEventListener('pointerup', releaseSteer);
    this.steerPad.addEventListener('pointercancel', releaseSteer);
    this.steerPad.addEventListener('lostpointercapture', releaseSteer);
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
        // Ignore capture release errors on synthetic events
      }
    };

    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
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

  public setSuppressed(suppressed: boolean): void {
    if (this.suppressed === suppressed) return;
    this.suppressed = suppressed;
    this.syncVisibility();
  }

  public resetInputs(): void {
    this.steerPointers.clear();
    this.brakePointers.clear();
    this.gasPointers.clear();
    this.driftPointers.clear();
    this.nitroPointers.clear();

    this.steerLeftHalf.classList.remove('pressed');
    this.steerRightHalf.classList.remove('pressed');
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
      };
    }

    let left = false;
    let right = false;
    for (const side of this.steerPointers.values()) {
      if (side === 'left') left = true;
      else right = true;
    }

    const brake = this.brakePointers.size > 0;
    const handbrake = this.driftPointers.size > 0;
    const nitro = this.nitroPointers.size > 0;
    const throttle = brake ? false : this.autoGas || this.gasPointers.size > 0;

    return {
      throttle,
      brake,
      left,
      right,
      handbrake,
      nitro,
    };
  }

  public dispose(): void {
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.resetInputs();
    this.element.remove();
  }
}
