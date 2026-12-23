import * as THREE from 'three';
import type {
  FloatingPopupData,
  HudSnapshot,
  SpeechBubbleData,
} from '../types';

interface ProjectedPoint {
  x: number;
  y: number;
  visible: boolean;
}

export class FloatingOverlay {
  public readonly element: HTMLDivElement;

  // Drift pill DOM refs (persistent, never re-created)
  private readonly driftWrap: HTMLDivElement;
  private readonly driftMetaText: HTMLSpanElement;
  private readonly driftZoneChip: HTMLSpanElement;
  private readonly driftBadge: HTMLDivElement;
  private lastDriftMeta = '';
  private lastDriftCash = '';
  private lastDriftTier = -1;
  private lastInZone = false;
  private driftPillVisible = false;
  private driftScreenVisible = false;
  private driftScreenX = 0;
  private driftScreenY = 0;

  // Pooled DOM maps for bubbles & popups
  private readonly activeBubbles = new Map<string, HTMLDivElement>();
  private readonly bubblePool: HTMLDivElement[] = [];

  private readonly activePopups = new Map<string, HTMLDivElement>();
  private readonly popupPool: HTMLDivElement[] = [];

  // Reusable math scratchpad to avoid per-frame allocations
  private readonly projVec = new THREE.Vector3();
  private readonly seenIds = new Set<string>();

  constructor(parent: HTMLElement) {
    this.element = document.createElement('div');
    this.element.className = 'ds-floating-layer';

    // Build persistent Car Drift Pill
    this.driftWrap = document.createElement('div');
    this.driftWrap.className = 'ds-drift-pill-wrap';
    this.driftWrap.style.display = 'none';

    const metaRow = document.createElement('div');
    metaRow.className = 'ds-drift-pill-meta';

    this.driftMetaText = document.createElement('span');
    this.driftZoneChip = document.createElement('span');
    this.driftZoneChip.className = 'ds-drift-zone-chip';
    this.driftZoneChip.textContent = 'ZONE';
    this.driftZoneChip.style.display = 'none';

    metaRow.appendChild(this.driftMetaText);
    metaRow.appendChild(this.driftZoneChip);

    this.driftBadge = document.createElement('div');
    this.driftBadge.className = 'ds-drift-pill-badge mult-1';
    this.driftBadge.textContent = '$0';

    this.driftWrap.appendChild(metaRow);
    this.driftWrap.appendChild(this.driftBadge);
    this.element.appendChild(this.driftWrap);

    parent.appendChild(this.element);
  }

  public setVisible(visible: boolean): void {
    this.element.style.display = visible ? '' : 'none';
  }

  private projectWorld(
    wx: number,
    wy: number,
    wz: number,
    camera: THREE.Camera,
    width: number,
    height: number
  ): ProjectedPoint {
    // Transform to view space first so points behind camera are rejected cleanly
    this.projVec.set(wx, wy, wz).applyMatrix4(camera.matrixWorldInverse);
    if (this.projVec.z >= -0.25) {
      return { x: 0, y: 0, visible: false };
    }

    this.projVec.applyMatrix4(camera.projectionMatrix);
    if (this.projVec.z < -1.05 || this.projVec.z > 1.05) {
      return { x: 0, y: 0, visible: false };
    }

    const sx = (this.projVec.x * 0.5 + 0.5) * width;
    const sy = (-this.projVec.y * 0.5 + 0.5) * height;
    const margin = 140;
    const visible =
      sx >= -margin &&
      sx <= width + margin &&
      sy >= -margin &&
      sy <= height + margin;

    return { x: sx, y: sy, visible };
  }

  public update(
    snapshot: HudSnapshot,
    camera: THREE.Camera,
    width: number,
    height: number,
    touchActive = false
  ): void {
    if (width <= 0 || height <= 0) return;
    camera.updateMatrixWorld();
    this.updateDriftPill(snapshot, camera, width, height);
    this.updateSpeechBubbles(
      snapshot.speechBubbles,
      camera,
      width,
      height,
      touchActive
    );
    this.updatePopups(snapshot.popups, camera, width, height);
  }

  private updateDriftPill(
    snapshot: HudSnapshot,
    camera: THREE.Camera,
    width: number,
    height: number
  ): void {
    const v = snapshot.vehicle;
    const show =
      v.driftCash >= 1 && (v.isDrifting || v.driftComboTimer > 0.04);

    if (!show) {
      if (this.driftPillVisible) {
        this.driftWrap.style.display = 'none';
        this.driftPillVisible = false;
      }
      this.driftScreenVisible = false;
      return;
    }

    const proj = this.projectWorld(v.x, 3.6, v.z, camera, width, height);
    if (!proj.visible) {
      if (this.driftPillVisible) {
        this.driftWrap.style.display = 'none';
        this.driftPillVisible = false;
      }
      this.driftScreenVisible = false;
      return;
    }

    if (!this.driftPillVisible) {
      this.driftWrap.style.display = 'flex';
      this.driftPillVisible = true;
    }

    const mult = Math.max(1, Math.min(5, Math.round(v.driftMultiplier)));
    const angle = Math.max(0, Math.min(99, Math.round(Math.abs(v.driftAngleDeg))));
    const metaStr = `DRIFT x${mult} · ${angle}°`;
    if (metaStr !== this.lastDriftMeta) {
      this.driftMetaText.textContent = metaStr;
      this.lastDriftMeta = metaStr;
    }

    const inZone = Boolean(v.inDriftZone && v.isDrifting);
    if (inZone !== this.lastInZone) {
      this.driftZoneChip.style.display = inZone ? 'inline-block' : 'none';
      this.lastInZone = inZone;
    }

    const cashStr = `$${Math.floor(v.driftCash).toLocaleString()}`;
    if (cashStr !== this.lastDriftCash) {
      this.driftBadge.textContent = cashStr;
      this.lastDriftCash = cashStr;
    }

    if (mult !== this.lastDriftTier) {
      this.driftBadge.className = `ds-drift-pill-badge mult-${mult}`;
      this.lastDriftTier = mult;
    }

    // Subtle fade as combo grace window closes when no longer actively sliding
    let opacity = 1;
    if (!v.isDrifting && v.driftComboTimer < 0.45) {
      opacity = Math.max(0.25, v.driftComboTimer / 0.45);
    }

    const scale = mult >= 5 ? 1.07 : mult >= 4 ? 1.03 : 1;
    const driftX = Math.max(66, Math.min(width - 66, proj.x));
    const driftY = Math.max(88, Math.min(height - 90, proj.y - 22));
    this.driftScreenVisible = true;
    this.driftScreenX = driftX;
    this.driftScreenY = driftY;
    this.driftWrap.style.opacity = opacity.toFixed(2);
    this.driftWrap.style.transform = `translate3d(${driftX.toFixed(1)}px, ${driftY.toFixed(1)}px, 0) translate(-50%, -100%) scale(${scale})`;
  }

  private updateSpeechBubbles(
    bubbles: SpeechBubbleData[],
    camera: THREE.Camera,
    width: number,
    height: number,
    touchActive: boolean
  ): void {
    this.seenIds.clear();

    const marginX = Math.min(82, Math.max(64, width * 0.2));
    const baseMinY = width <= 640 ? 156 : 118;
    const defaultMaxY = Math.max(baseMinY + 40, height - 110);
    const touchCornerClearance = height <= 500 ? 160 : 220;
    const touchCornerMaxY = Math.max(baseMinY + 24, height - touchCornerClearance);

    for (const b of bubbles) {
      if (b.opacity <= 0.02) continue;
      const proj = this.projectWorld(b.x, b.y, b.z, camera, width, height);
      if (!proj.visible) continue;

      this.seenIds.add(b.id);
      let node = this.activeBubbles.get(b.id);
      if (!node) {
        node = this.bubblePool.pop();
        if (!node) {
          node = document.createElement('div');
          node.className = 'ds-speech-bubble';
          this.element.appendChild(node);
        } else {
          node.style.display = 'block';
        }
        this.activeBubbles.set(b.id, node);
      }

      if (node.dataset.text !== b.text) {
        node.textContent = b.text;
        node.dataset.text = b.text;
      }

      const clampedOpacity = Math.max(0, Math.min(1, b.opacity));
      const bx = Math.max(marginX, Math.min(width - marginX, proj.x));
      // Extra top clearance under top-left minimap + district pill zone
      const minY = bx < 215 ? Math.max(baseMinY, 158) : baseMinY;
      // Keep speech bubbles cleanly above bottom-left/right touch thumbstick & pedals
      const inTouchCorner = touchActive && (bx < 205 || bx > width - 210);
      const maxY = inTouchCorner ? touchCornerMaxY : defaultMaxY;
      let by = Math.max(minY, Math.min(maxY, proj.y - 10));
      // Nudge upward if overlapping the car's active floating drift pill
      if (
        this.driftScreenVisible &&
        Math.abs(bx - this.driftScreenX) < 120 &&
        Math.abs(by - this.driftScreenY) < 46
      ) {
        by = Math.max(minY, by - 46);
      }
      node.style.opacity = clampedOpacity.toFixed(2);
      node.style.transform = `translate3d(${bx.toFixed(1)}px, ${by.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }

    // Recycle unused speech bubble DOM nodes
    for (const [id, node] of this.activeBubbles.entries()) {
      if (!this.seenIds.has(id)) {
        node.style.display = 'none';
        this.activeBubbles.delete(id);
        this.bubblePool.push(node);
      }
    }
  }

  private updatePopups(
    popups: FloatingPopupData[],
    camera: THREE.Camera,
    width: number,
    height: number
  ): void {
    this.seenIds.clear();

    const placedSlots: Array<{ x: number; y: number }> = [];
    const marginX = Math.min(90, Math.max(64, width * 0.18));
    const minY = width <= 640 ? 156 : 118;

    for (const p of popups) {
      const dur = Math.max(0.05, p.duration);
      const t = Math.max(0, Math.min(1, p.age / dur));
      if (t >= 1) continue;

      const proj = this.projectWorld(p.x, p.y, p.z, camera, width, height);
      if (!proj.visible) continue;

      this.seenIds.add(p.id);
      let node = this.activePopups.get(p.id);
      if (!node) {
        node = this.popupPool.pop();
        if (!node) {
          node = document.createElement('div');
          node.className = 'ds-score-popup';
          this.element.appendChild(node);
        } else {
          node.style.display = 'block';
        }
        this.activePopups.set(p.id, node);
      }

      if (node.dataset.text !== p.text) {
        node.textContent = p.text;
        node.dataset.text = p.text;
      }
      if (node.dataset.color !== p.color) {
        node.style.color = p.color;
        node.dataset.color = p.color;
      }

      // Snappy pop-in scale + smooth vertical rise + end fade
      const baseScale = p.scale ?? 1;
      let animScale = 1;
      if (t < 0.14) {
        animScale = 0.65 + (t / 0.14) * 0.5;
      } else if (t < 0.28) {
        animScale = 1.15 - ((t - 0.14) / 0.14) * 0.15;
      }
      const finalScale = baseScale * animScale;

      const opacity = t < 0.65 ? 1 : Math.max(0, (1 - t) / 0.35);
      const risePx = t * 54;

      const px = Math.max(marginX, Math.min(width - marginX, proj.x));
      let py = Math.max(minY, proj.y - risePx);

      // Vertical stagger so simultaneous popups near the same X never mash together
      let guard = 0;
      while (
        guard < 6 &&
        placedSlots.some(
          (slot) => Math.abs(slot.x - px) < 115 && Math.abs(slot.y - py) < 26
        )
      ) {
        py -= 26;
        guard++;
      }
      py = Math.max(64, py);
      placedSlots.push({ x: px, y: py });

      node.style.opacity = opacity.toFixed(2);
      node.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%) scale(${finalScale.toFixed(3)})`;
    }

    // Recycle unused popup DOM nodes
    for (const [id, node] of this.activePopups.entries()) {
      if (!this.seenIds.has(id)) {
        node.style.display = 'none';
        this.activePopups.delete(id);
        this.popupPool.push(node);
      }
    }
  }

  public dispose(): void {
    this.element.remove();
    this.activeBubbles.clear();
    this.activePopups.clear();
    this.bubblePool.length = 0;
    this.popupPool.length = 0;
  }
}
