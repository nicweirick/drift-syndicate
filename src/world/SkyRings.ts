import * as THREE from 'three';
import { JumpRamp } from '../types';
import { createGlossyRivieraMaterial } from './ToonMaterials';

export interface SkyRingCheckResult {
  ringsHit: number;
  jackpot: boolean;
  cash: number;
  hitPositions: Array<{ x: number; y: number; z: number }>;
}

interface SkyRingNode {
  rampIndex: number;
  ringSlot: number; // 0, 1, 2
  group: THREE.Group;
  outerMesh: THREE.Mesh;
  innerMesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  phase: number;
  state: 'active' | 'popping' | 'waiting' | 'spawning';
  timer: number;
}

const RING_DISTANCES = [8, 17, 26] as const;
const RING_HEIGHTS = [3.6, 5.6, 6.2] as const;
const RING_RADIUS = 2.6;
const HIT_RADIUS = 4.2;
const RING_CASH = 75;
const SKY_JACKPOT_CASH = 400;
const RESPAWN_SECONDS = 16;

/**
 * Floating Golden Sky Stunt Rings arranged in a parabolic air arc above all 8 Jump Ramps.
 * Zero per-frame mesh/material allocations, zero PointLights, zero collider impact!
 */
export class SkyRingsManager {
  private readonly root: THREE.Group;
  private readonly rings: SkyRingNode[] = [];
  private readonly rampStreakMask: Uint8Array;

  private readonly outerMat: THREE.MeshStandardMaterial;
  private readonly innerMat: THREE.MeshStandardMaterial;
  private elapsed = 0;

  constructor(scene: THREE.Scene, ramps: JumpRamp[]) {
    this.root = new THREE.Group();
    this.root.name = 'SkyStuntRings';
    scene.add(this.root);

    this.rampStreakMask = new Uint8Array(ramps.length);

    // Sunlit Riviera Gold glossy self-lit materials (zero black outlines!)
    this.outerMat = createGlossyRivieraMaterial(0xf5c249, {
      roughness: 0.24,
      metalness: 0.58,
      emissive: 0xf0a820,
      emissiveIntensity: 0.42,
    });
    this.innerMat = createGlossyRivieraMaterial(0xfff1b8, {
      roughness: 0.2,
      metalness: 0.45,
      emissive: 0xffd566,
      emissiveIntensity: 0.65,
    });

    const outerGeo = new THREE.TorusGeometry(RING_RADIUS, 0.24, 10, 28);
    const innerGeo = new THREE.TorusGeometry(RING_RADIUS - 0.52, 0.08, 6, 20);

    for (let rIdx = 0; rIdx < ramps.length; rIdx++) {
      const ramp = ramps[rIdx];
      const fwdX = Math.sin(ramp.heading);
      const fwdZ = Math.cos(ramp.heading);

      for (let slot = 0; slot < 3; slot++) {
        const dist = RING_DISTANCES[slot];
        const y = RING_HEIGHTS[slot];
        const x = ramp.x + fwdX * dist;
        const z = ramp.z + fwdZ * dist;

        const group = new THREE.Group();
        group.position.set(x, y, z);
        // Align ring opening perpendicular to ramp launch heading (+Z local faces launch dir!)
        group.rotation.y = ramp.heading;

        const outerMesh = new THREE.Mesh(outerGeo, this.outerMat);
        const innerMesh = new THREE.Mesh(innerGeo, this.innerMat);
        group.add(outerMesh, innerMesh);
        this.root.add(group);

        this.rings.push({
          rampIndex: rIdx,
          ringSlot: slot,
          group,
          outerMesh,
          innerMesh,
          x,
          y,
          z,
          phase: rIdx * 1.1 + slot * 0.85,
          state: 'active',
          timer: 0,
        });
      }
    }
  }

  public setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  public setNightMode(darkness: number): void {
    const d = Math.max(0, Math.min(1, darkness));
    const nightBoost = Math.max(0, (d - 0.18) / 0.82);
    this.outerMat.emissiveIntensity = 0.42 + nightBoost * 1.15;
    this.innerMat.emissiveIntensity = 0.65 + nightBoost * 1.35;
  }

  public update(dt: number): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    this.elapsed += safeDt;

    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i];

      if (ring.state === 'active') {
        const bob = Math.sin(this.elapsed * 2.6 + ring.phase) * 0.18;
        ring.group.position.y = ring.y + bob;
        ring.outerMesh.rotation.z = this.elapsed * 1.1 + ring.phase;
        ring.innerMesh.rotation.z = -this.elapsed * 2.1 + ring.phase;
        const pulse = 1.0 + Math.sin(this.elapsed * 3.4 + ring.phase) * 0.035;
        ring.group.scale.setScalar(pulse);
      } else if (ring.state === 'popping') {
        ring.timer += safeDt;
        const k = Math.min(1, ring.timer / 0.26);
        // Crisp celebratory burst-expand then shrink out
        const s = k < 0.45 ? 1 + (k / 0.45) * 0.55 : Math.max(0.01, 1.55 * (1 - (k - 0.45) / 0.55));
        ring.group.scale.setScalar(s);
        ring.outerMesh.rotation.z += safeDt * 9;
        if (k >= 1) {
          ring.state = 'waiting';
          ring.timer = 0;
          ring.group.visible = false;
        }
      } else if (ring.state === 'waiting') {
        ring.timer += safeDt;
        if (ring.timer >= RESPAWN_SECONDS) {
          ring.state = 'spawning';
          ring.timer = 0;
          ring.group.scale.setScalar(0.05);
          ring.group.position.y = ring.y;
          ring.group.visible = true;
        }
      } else if (ring.state === 'spawning') {
        ring.timer += safeDt;
        const k = Math.min(1, ring.timer / 0.36);
        const s = k < 0.7 ? (k / 0.7) * 1.14 : 1.14 - ((k - 0.7) / 0.3) * 0.14;
        ring.group.scale.setScalar(s);
        if (k >= 1) {
          ring.group.scale.setScalar(1);
          ring.state = 'active';
        }
      }
    }
  }

  /**
   * Checks whether an airborne car flew through any active Golden Sky Stunt Rings.
   * Awards +$75 per ring and a +$400 SKY JACKPOT when all 3 rings of a ramp are cleared in one jump!
   */
  public checkSkyRings(
    x: number,
    y: number,
    z: number,
    isAirborne: boolean,
  ): SkyRingCheckResult {
    // When grounded, clear per-jump streak masks so every new jump starts fresh
    if (!isAirborne && y <= 0.15) {
      this.rampStreakMask.fill(0);
      return { ringsHit: 0, jackpot: false, cash: 0, hitPositions: [] };
    }

    // Require genuine altitude so ground traffic/cars beneath rings never falsely trigger them
    if (y <= 0.8) {
      return { ringsHit: 0, jackpot: false, cash: 0, hitPositions: [] };
    }

    let ringsHit = 0;
    let jackpot = false;
    let cash = 0;
    const hitPositions: Array<{ x: number; y: number; z: number }> = [];
    const hitDistSq = HIT_RADIUS * HIT_RADIUS;

    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i];
      if (ring.state !== 'active') continue;

      const dx = x - ring.x;
      const dy = y - ring.y;
      const dz = z - ring.z;
      if (dx * dx + dy * dy + dz * dz <= hitDistSq) {
        ring.state = 'popping';
        ring.timer = 0;
        ringsHit++;
        cash += RING_CASH;
        hitPositions.push({ x: ring.x, y: ring.y, z: ring.z });

        const prevMask = this.rampStreakMask[ring.rampIndex];
        const nextMask = prevMask | (1 << ring.ringSlot);
        this.rampStreakMask[ring.rampIndex] = nextMask;

        if (prevMask !== 0b111 && nextMask === 0b111) {
          jackpot = true;
          cash += SKY_JACKPOT_CASH;
        }
      }
    }

    return { ringsHit, jackpot, cash, hitPositions };
  }
}
