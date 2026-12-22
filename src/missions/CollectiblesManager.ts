import * as THREE from 'three';
import {
  ActiveBuffs,
  BoxCollider,
  FloatingPopupData,
  PowerUpType,
  ROUNDABOUT_CENTER,
} from '../types';
import { ensureClearPosition } from './MissionDefinitions';
import { createMissionToonMaterial } from './toonHelper';

export interface CollectedPowerUpEvent {
  type: PowerUpType;
  x: number;
  z: number;
  color: string;
  label: string;
}

export interface CollectiblesUpdateResult {
  /** Cash collected this frame (already reflects active 2x doubleCash buff). */
  cashCollected: number;
  cashPickupCount: number;
  cashPickupPositions: Array<{ x: number; z: number }>;
  nitroAdded: number;
  heatClearedStars: number;
  powerUpsCollected: CollectedPowerUpEvent[];
  buffs: ActiveBuffs;
  /** Newly spawned floating popups for pickups triggered this frame. */
  popups: FloatingPopupData[];
  minimapMarkers: Array<{
    x: number;
    z: number;
    kind: 'cash' | 'powerup';
    color: string;
  }>;
}

interface CashItem {
  id: number;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  active: boolean;
  respawnTimer: number;
  phase: number;
  group: THREE.Group;
  body: THREE.Group;
}

interface PowerUpItem {
  id: number;
  type: PowerUpType;
  x: number;
  z: number;
  active: boolean;
  respawnTimer: number;
  phase: number;
  group: THREE.Group;
  icon: THREE.Object3D;
  ring: THREE.Mesh;
}

interface PowerUpMeta {
  color: string;
  label: string;
  popupText: string;
}

export const POWER_UP_META: Record<PowerUpType, PowerUpMeta> = {
  nitro: {
    color: '#00e5ff',
    label: 'Nitro Surge',
    popupText: '+60 NITRO!',
  },
  magnet: {
    color: '#ff2e97',
    label: 'Cash Magnet',
    popupText: 'MAGNET 12s!',
  },
  shield: {
    color: '#10b981',
    label: 'Drift Shield',
    popupText: 'SHIELD 12s!',
  },
  heatClear: {
    color: '#a855f7',
    label: 'Bribe / Heat Clear',
    popupText: '-2 WANTED ★!',
  },
  doubleCash: {
    color: '#fbbf24',
    label: '2X Cash Boost',
    popupText: '2X CASH 12s!',
  },
};

export const CASH_STACK_VALUE = 75;
export const NITRO_ORB_AMOUNT = 60;
export const HEAT_CLEAR_STARS = 2;
export const BUFF_DURATION_SEC = 12;
export const MAGNET_PULL_RADIUS = 28;
export const COLLECTIBLE_RESPAWN_SEC = 35;

const CASH_PICKUP_RADIUS = 4.6;
const POWERUP_PICKUP_RADIUS = 5.2;

function buildCashSpawnCoords(): Array<{ x: number; z: number }> {
  const coords: Array<{ x: number; z: number }> = [];

  // 8 cash stacks arcing smoothly around Cherry Blossom Roundabout (r = 47)
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    coords.push({
      x: ROUNDABOUT_CENTER.x + Math.cos(angle) * 47,
      z: ROUNDABOUT_CENTER.z + Math.sin(angle) * 47,
    });
  }

  // Sakura Plaza approaches (8)
  coords.push(
    { x: 45, z: -180 },
    { x: 82, z: -180 },
    { x: 180, z: -255 },
    { x: 180, z: -295 },
    { x: 255, z: -180 },
    { x: 295, z: -180 },
    { x: 180, z: -95 },
    { x: 180, z: -50 }
  );

  // Downtown avenues (10)
  coords.push(
    { x: -180, z: -290 },
    { x: -180, z: -225 },
    { x: -180, z: -130 },
    { x: -180, z: -65 },
    { x: -260, z: -180 },
    { x: -125, z: -180 },
    { x: -65, z: -180 },
    { x: 0, z: -265 },
    { x: 0, z: -115 },
    { x: -115, z: 0 }
  );

  // Coastal Highway — beachfront drift strip, S-curves & avenues (10)
  coords.push(
    { x: -245, z: 0 },
    { x: -55, z: 0 },
    { x: -225, z: 135 }, // coastal-scurve-1
    { x: -225, z: 222 }, // coastal-scurve-2 magenta drift hairpin
    { x: -180, z: 264 }, // beachfront west
    { x: -115, z: 264 }, // beachfront magenta drift strip
    { x: -50, z: 264 },  // beachfront east
    { x: -130, z: 180 },
    { x: -45, z: 135 },  // coastal-scurve-3
    { x: 0, z: 140 }
  );

  // Industrial Docks — Docks Drift Donut (90,90 r=32), South Quay & avenues (10)
  coords.push(
    { x: 90, z: 58 },    // Docks Donut north
    { x: 122, z: 90 },   // Docks Donut east
    { x: 90, z: 122 },   // Docks Donut south
    { x: 58, z: 90 },    // Docks Donut west
    { x: 180, z: 55 },
    { x: 180, z: 125 },
    { x: 180, z: 245 },
    { x: 95, z: 295 },   // South Quay drift straight
    { x: 245, z: 180 },
    { x: 245, z: 295 }   // South Quay east
  );

  return coords;
}

function buildPowerUpSpawns(): Array<{ x: number; z: number; type: PowerUpType }> {
  return [
    // Sakura Plaza (4)
    { x: 134, z: -180, type: 'nitro' },
    { x: 226, z: -180, type: 'magnet' },
    { x: 180, z: -226, type: 'doubleCash' },
    { x: 180, z: -20, type: 'shield' },
    // Downtown (4)
    { x: -180, z: -100, type: 'nitro' },
    { x: -100, z: -180, type: 'heatClear' },
    { x: -250, z: -180, type: 'shield' },
    { x: 0, z: -85, type: 'doubleCash' },
    // Coastal Highway (4)
    { x: -145, z: 180, type: 'nitro' },
    { x: -40, z: 180, type: 'magnet' },
    { x: -180, z: 20, type: 'doubleCash' },
    { x: -215, z: 0, type: 'heatClear' },
    // Industrial Docks (4)
    { x: 90, z: 180, type: 'nitro' },
    { x: 180, z: 90, type: 'shield' },
    { x: 260, z: 180, type: 'heatClear' },
    { x: 100, z: 0, type: 'magnet' },
  ];
}

export class CollectiblesManager {
  private readonly scene: THREE.Scene;
  private readonly rootGroup = new THREE.Group();

  private readonly cashItems: CashItem[] = [];
  private readonly powerUpItems: PowerUpItem[] = [];

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];

  private readonly buffs: ActiveBuffs = {
    magnet: 0,
    shield: 0,
    doubleCash: 0,
  };

  private elapsed = 0;
  private popupSeq = 0;

  constructor(scene: THREE.Scene, colliders?: BoxCollider[]) {
    this.scene = scene;
    this.rootGroup.name = 'CollectiblesManagerRoot';
    this.scene.add(this.rootGroup);

    this.buildCashStacks();
    this.buildPowerUps();

    if (colliders && colliders.length > 0) {
      this.ensureClearOfColliders(colliders);
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.ownedGeometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.ownedMaterials.push(mat);
    return mat;
  }

  private buildCashStacks(): void {
    const billGeo = this.trackGeo(new THREE.BoxGeometry(1.75, 0.72, 1.05));
    const billEdges = this.trackGeo(new THREE.EdgesGeometry(billGeo, 20));
    const bandGeo = this.trackGeo(new THREE.BoxGeometry(0.46, 0.78, 1.11));
    const bandEdges = this.trackGeo(new THREE.EdgesGeometry(bandGeo, 20));
    const shadowGeo = this.trackGeo(new THREE.CircleGeometry(1.35, 16));

    const billMat = this.trackMat(
      createMissionToonMaterial('#22c55e', {
        emissive: '#16a34a',
        emissiveIntensity: 0.28,
      })
    );
    const bandMat = this.trackMat(
      createMissionToonMaterial('#fbbf24', {
        emissive: '#f59e0b',
        emissiveIntensity: 0.35,
      })
    );
    const inkMat = this.trackMat(new THREE.LineBasicMaterial({ color: 0x141824 }));
    const haloMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#4ade80',
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    const coords = buildCashSpawnCoords();
    for (let i = 0; i < coords.length; i++) {
      const { x, z } = coords[i];
      const group = new THREE.Group();
      group.position.set(x, 0, z);

      const halo = new THREE.Mesh(shadowGeo, haloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.06;
      group.add(halo);

      const body = new THREE.Group();
      body.position.y = 1.45;

      const billMesh = new THREE.Mesh(billGeo, billMat);
      billMesh.add(new THREE.LineSegments(billEdges, inkMat));
      body.add(billMesh);

      const bandMesh = new THREE.Mesh(bandGeo, bandMat);
      bandMesh.add(new THREE.LineSegments(bandEdges, inkMat));
      body.add(bandMesh);

      // Slight stylized tilt
      body.rotation.z = 0.16;
      group.add(body);
      this.rootGroup.add(group);

      this.cashItems.push({
        id: i,
        homeX: x,
        homeZ: z,
        x,
        z,
        active: true,
        respawnTimer: 0,
        phase: i * 0.65,
        group,
        body,
      });
    }
  }

  private buildPowerUps(): void {
    const orbGeo = this.trackGeo(new THREE.SphereGeometry(1.65, 16, 12));
    const ringGeo = this.trackGeo(new THREE.TorusGeometry(2.1, 0.14, 8, 24));
    const padGeo = this.trackGeo(new THREE.RingGeometry(1.5, 2.3, 24));
    const inkMat = this.trackMat(new THREE.LineBasicMaterial({ color: 0x141824 }));

    // Distinct icon geometries per power-up kind
    const nitroGeo = this.trackGeo(new THREE.ConeGeometry(0.62, 1.9, 5));
    const nitroEdges = this.trackGeo(new THREE.EdgesGeometry(nitroGeo, 18));

    const magnetArcGeo = this.trackGeo(
      new THREE.TorusGeometry(0.68, 0.22, 8, 16, Math.PI)
    );
    const magnetTipGeo = this.trackGeo(new THREE.BoxGeometry(0.42, 0.45, 0.42));
    const magnetTipEdges = this.trackGeo(new THREE.EdgesGeometry(magnetTipGeo, 20));

    const shieldGeo = this.trackGeo(new THREE.OctahedronGeometry(0.95, 0));
    const shieldEdges = this.trackGeo(new THREE.EdgesGeometry(shieldGeo, 15));

    const starGeo = this.trackGeo(new THREE.IcosahedronGeometry(0.88, 0));
    const starEdges = this.trackGeo(new THREE.EdgesGeometry(starGeo, 15));

    const coinGeo = this.trackGeo(new THREE.CylinderGeometry(0.92, 0.92, 0.3, 12));
    const coinEdges = this.trackGeo(new THREE.EdgesGeometry(coinGeo, 20));

    const silverMat = this.trackMat(
      createMissionToonMaterial('#e2e8f0', {
        emissive: '#ffffff',
        emissiveIntensity: 0.2,
      })
    );

    const orbMats = {} as Record<PowerUpType, THREE.MeshBasicMaterial>;
    const iconMats = {} as Record<PowerUpType, THREE.MeshToonMaterial>;
    const ringMats = {} as Record<PowerUpType, THREE.MeshBasicMaterial>;

    (Object.keys(POWER_UP_META) as PowerUpType[]).forEach((type) => {
      const col = new THREE.Color(POWER_UP_META[type].color);
      orbMats[type] = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
        })
      );
      iconMats[type] = this.trackMat(
        createMissionToonMaterial(col, {
          emissive: col,
          emissiveIntensity: 0.55,
        })
      );
      ringMats[type] = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
    });

    const spawns = buildPowerUpSpawns();
    for (let i = 0; i < spawns.length; i++) {
      const sp = spawns[i];
      const group = new THREE.Group();
      group.position.set(sp.x, 0, sp.z);

      // Ground glow ring
      const pad = new THREE.Mesh(padGeo, ringMats[sp.type]);
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.08;
      group.add(pad);

      // Floating outer bubble
      const orb = new THREE.Mesh(orbGeo, orbMats[sp.type]);
      orb.position.y = 2.2;
      group.add(orb);

      // Spinning halo ring
      const ring = new THREE.Mesh(ringGeo, ringMats[sp.type]);
      ring.position.y = 2.2;
      ring.rotation.x = Math.PI * 0.35;
      group.add(ring);

      // Distinct recognizable 3D icon inside the orb
      const icon = new THREE.Group();
      icon.position.y = 2.2;

      switch (sp.type) {
        case 'nitro': {
          // Twin stacked lightning/turbo cones
          const top = new THREE.Mesh(nitroGeo, iconMats.nitro);
          top.position.y = 0.15;
          top.rotation.z = -0.22;
          top.add(new THREE.LineSegments(nitroEdges, inkMat));
          icon.add(top);
          break;
        }
        case 'magnet': {
          // Classic horseshoe U-magnet with silver poles
          const uArc = new THREE.Mesh(magnetArcGeo, iconMats.magnet);
          uArc.rotation.z = Math.PI;
          uArc.position.y = 0.15;
          icon.add(uArc);
          const leftTip = new THREE.Mesh(magnetTipGeo, silverMat);
          leftTip.position.set(-0.68, 0.32, 0);
          leftTip.add(new THREE.LineSegments(magnetTipEdges, inkMat));
          const rightTip = new THREE.Mesh(magnetTipGeo, silverMat);
          rightTip.position.set(0.68, 0.32, 0);
          rightTip.add(new THREE.LineSegments(magnetTipEdges, inkMat));
          icon.add(leftTip, rightTip);
          break;
        }
        case 'shield': {
          const crest = new THREE.Mesh(shieldGeo, iconMats.shield);
          crest.scale.set(0.95, 1.25, 0.65);
          crest.add(new THREE.LineSegments(shieldEdges, inkMat));
          icon.add(crest);
          break;
        }
        case 'heatClear': {
          const badge = new THREE.Mesh(starGeo, iconMats.heatClear);
          badge.add(new THREE.LineSegments(starEdges, inkMat));
          icon.add(badge);
          break;
        }
        case 'doubleCash': {
          const coin = new THREE.Mesh(coinGeo, iconMats.doubleCash);
          coin.rotation.x = Math.PI / 2;
          coin.add(new THREE.LineSegments(coinEdges, inkMat));
          icon.add(coin);
          break;
        }
      }

      group.add(icon);
      this.rootGroup.add(group);

      this.powerUpItems.push({
        id: i,
        type: sp.type,
        x: sp.x,
        z: sp.z,
        active: true,
        respawnTimer: 0,
        phase: i * 0.9,
        group,
        icon,
        ring,
      });
    }
  }

  /**
   * Ensures every cash stack and power-up orb rests cleanly on open pavement
   * outside all world BoxColliders.
   */
  public ensureClearOfColliders(colliders: BoxCollider[]): void {
    for (const item of this.cashItems) {
      const clear = ensureClearPosition(item.homeX, item.homeZ, colliders, 3.0);
      item.homeX = clear.x;
      item.homeZ = clear.z;
      item.x = clear.x;
      item.z = clear.z;
      item.group.position.set(clear.x, 0, clear.z);
    }

    for (const orb of this.powerUpItems) {
      const clear = ensureClearPosition(orb.x, orb.z, colliders, 3.2);
      orb.x = clear.x;
      orb.z = clear.z;
      orb.group.position.set(clear.x, 0, clear.z);
    }
  }

  public getActiveBuffs(): ActiveBuffs {
    return {
      magnet: this.buffs.magnet,
      shield: this.buffs.shield,
      doubleCash: this.buffs.doubleCash,
    };
  }

  public getCashMultiplier(): number {
    return this.buffs.doubleCash > 0 ? 2 : 1;
  }

  public isShieldActive(): boolean {
    return this.buffs.shield > 0;
  }

  public getMinimapMarkers(): Array<{
    x: number;
    z: number;
    kind: 'cash' | 'powerup';
    color: string;
  }> {
    const markers: Array<{
      x: number;
      z: number;
      kind: 'cash' | 'powerup';
      color: string;
    }> = [];

    for (const c of this.cashItems) {
      if (!c.active) continue;
      markers.push({
        x: c.x,
        z: c.z,
        kind: 'cash',
        color: '#4ade80',
      });
    }

    for (const p of this.powerUpItems) {
      if (!p.active) continue;
      markers.push({
        x: p.x,
        z: p.z,
        kind: 'powerup',
        color: POWER_UP_META[p.type].color,
      });
    }

    return markers;
  }

  public update(
    dt: number,
    playerX: number,
    playerZ: number
  ): CollectiblesUpdateResult {
    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    this.elapsed += clampedDt;

    // Tick active buff timers
    if (this.buffs.magnet > 0) {
      this.buffs.magnet = Math.max(0, this.buffs.magnet - clampedDt);
    }
    if (this.buffs.shield > 0) {
      this.buffs.shield = Math.max(0, this.buffs.shield - clampedDt);
    }
    if (this.buffs.doubleCash > 0) {
      this.buffs.doubleCash = Math.max(0, this.buffs.doubleCash - clampedDt);
    }

    let cashCollected = 0;
    let cashPickupCount = 0;
    const cashPickupPositions: Array<{ x: number; z: number }> = [];
    let nitroAdded = 0;
    let heatClearedStars = 0;
    const powerUpsCollected: CollectedPowerUpEvent[] = [];
    const popups: FloatingPopupData[] = [];

    // 1. Update Power-Up Orbs first so grabbing doubleCash or magnet takes effect immediately
    for (const orb of this.powerUpItems) {
      if (!orb.active) {
        orb.respawnTimer -= clampedDt;
        if (orb.respawnTimer <= 0) {
          orb.active = true;
          orb.group.visible = true;
        }
        continue;
      }

      const bob = Math.sin(this.elapsed * 2.9 + orb.phase) * 0.35;
      orb.icon.position.y = 2.2 + bob;
      orb.icon.rotation.y += clampedDt * 2.3;
      orb.ring.position.y = 2.2 + bob;
      orb.ring.rotation.z += clampedDt * 2.0;

      const dist = Math.hypot(playerX - orb.x, playerZ - orb.z);
      if (dist <= POWERUP_PICKUP_RADIUS) {
        orb.active = false;
        orb.respawnTimer = COLLECTIBLE_RESPAWN_SEC;
        orb.group.visible = false;

        const meta = POWER_UP_META[orb.type];
        switch (orb.type) {
          case 'nitro':
            nitroAdded += NITRO_ORB_AMOUNT;
            break;
          case 'magnet':
            this.buffs.magnet = BUFF_DURATION_SEC;
            break;
          case 'shield':
            this.buffs.shield = BUFF_DURATION_SEC;
            break;
          case 'heatClear':
            heatClearedStars += HEAT_CLEAR_STARS;
            break;
          case 'doubleCash':
            this.buffs.doubleCash = BUFF_DURATION_SEC;
            break;
        }

        powerUpsCollected.push({
          type: orb.type,
          x: orb.x,
          z: orb.z,
          color: meta.color,
          label: meta.label,
        });

        popups.push({
          id: `pu-${++this.popupSeq}`,
          text: meta.popupText,
          x: orb.x,
          y: 3.4,
          z: orb.z,
          color: meta.color,
          scale: 1.2,
          age: 0,
          duration: 1.4,
        });
      }
    }

    // 2. Update Cash Stacks (bob, spin, magnet pull, pickup & respawn)
    const magnetOn = this.buffs.magnet > 0;
    const cashMult = this.buffs.doubleCash > 0 ? 2 : 1;

    for (const item of this.cashItems) {
      if (!item.active) {
        item.respawnTimer -= clampedDt;
        if (item.respawnTimer <= 0) {
          item.active = true;
          item.x = item.homeX;
          item.z = item.homeZ;
          item.group.position.set(item.x, 0, item.z);
          item.group.visible = true;
        }
        continue;
      }

      const dx = playerX - item.x;
      const dz = playerZ - item.z;
      let dist = Math.hypot(dx, dz);

      // Magnet pull acceleration toward player car
      if (magnetOn && dist < MAGNET_PULL_RADIUS && dist > 0.01) {
        const pullFactor = 1 - dist / MAGNET_PULL_RADIUS;
        const pullSpeed = 24 + pullFactor * 44;
        const step = Math.min(dist, pullSpeed * clampedDt);
        item.x += (dx / dist) * step;
        item.z += (dz / dist) * step;
        item.group.position.set(item.x, 0, item.z);
        dist = Math.hypot(playerX - item.x, playerZ - item.z);
      }

      item.body.position.y = 1.45 + Math.sin(this.elapsed * 3.1 + item.phase) * 0.28;
      item.body.rotation.y += clampedDt * (magnetOn && dist < MAGNET_PULL_RADIUS ? 6.5 : 2.2);

      if (dist <= CASH_PICKUP_RADIUS) {
        item.active = false;
        item.respawnTimer = COLLECTIBLE_RESPAWN_SEC;
        item.group.visible = false;

        const value = CASH_STACK_VALUE * cashMult;
        cashCollected += value;
        cashPickupCount++;
        cashPickupPositions.push({ x: item.x, z: item.z });

        popups.push({
          id: `cash-${++this.popupSeq}`,
          text: cashMult > 1 ? `+$${value} (2X!)` : `+$${value}`,
          x: item.x,
          y: 2.8,
          z: item.z,
          color: cashMult > 1 ? '#fbbf24' : '#4ade80',
          scale: cashMult > 1 ? 1.15 : 0.95,
          age: 0,
          duration: 1.05,
        });
      }
    }

    return {
      cashCollected,
      cashPickupCount,
      cashPickupPositions,
      nitroAdded,
      heatClearedStars,
      powerUpsCollected,
      buffs: this.getActiveBuffs(),
      popups,
      minimapMarkers: this.getMinimapMarkers(),
    };
  }

  public reset(): void {
    this.buffs.magnet = 0;
    this.buffs.shield = 0;
    this.buffs.doubleCash = 0;
    for (const c of this.cashItems) {
      c.active = true;
      c.respawnTimer = 0;
      c.x = c.homeX;
      c.z = c.homeZ;
      c.group.position.set(c.x, 0, c.z);
      c.group.visible = true;
    }
    for (const p of this.powerUpItems) {
      p.active = true;
      p.respawnTimer = 0;
      p.group.visible = true;
    }
  }

  public dispose(): void {
    for (const g of this.ownedGeometries) g.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    this.scene.remove(this.rootGroup);
  }
}
