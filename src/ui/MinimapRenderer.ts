import { WORLD_HALF_SIZE, type MinimapData, type MissionType } from '../types';

const MAP_CSS_SIZE = 176;
const WORLD_SPAN = WORLD_HALF_SIZE * 2;

export class MinimapRenderer {
  public readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly staticCanvas: HTMLCanvasElement;
  private readonly staticCtx: CanvasRenderingContext2D;
  private readonly dpr: number;
  private staticSignature = '';

  constructor() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'ds-minimap-canvas';
    this.canvas.width = Math.round(MAP_CSS_SIZE * this.dpr);
    this.canvas.height = Math.round(MAP_CSS_SIZE * this.dpr);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create 2D context for MinimapRenderer');
    }
    this.ctx = ctx;

    this.staticCanvas = document.createElement('canvas');
    this.staticCanvas.width = this.canvas.width;
    this.staticCanvas.height = this.canvas.height;

    const staticCtx = this.staticCanvas.getContext('2d');
    if (!staticCtx) {
      throw new Error('Failed to create offscreen 2D context for MinimapRenderer');
    }
    this.staticCtx = staticCtx;
  }

  private worldToMap(v: number): number {
    return ((v + WORLD_HALF_SIZE) / WORLD_SPAN) * MAP_CSS_SIZE;
  }

  private worldScale(len: number): number {
    return (len / WORLD_SPAN) * MAP_CSS_SIZE;
  }

  private drawStarShape(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    outerR: number,
    innerR: number
  ): void {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  private drawHouseIcon(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    s: number,
    fillColor: string,
    doorColor: string
  ): void {
    // Pitched roof + solid house walls silhouette
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 1.05); // roof peak
    ctx.lineTo(cx + s * 1.12, cy - s * 0.06); // right eave
    ctx.lineTo(cx + s * 0.78, cy - s * 0.06);
    ctx.lineTo(cx + s * 0.78, cy + s * 0.88); // bottom right
    ctx.lineTo(cx - s * 0.78, cy + s * 0.88); // bottom left
    ctx.lineTo(cx - s * 0.78, cy - s * 0.06);
    ctx.lineTo(cx - s * 1.12, cy - s * 0.06); // left eave
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();

    // Small centered doorway cutout for unmistakable house readability
    const dw = s * 0.44;
    const dh = s * 0.56;
    ctx.fillStyle = doorColor;
    ctx.fillRect(cx - dw * 0.5, cy + s * 0.88 - dh, dw, dh);
  }

  private buildStaticLayer(data: MinimapData): void {
    const ctx = this.staticCtx;
    const size = MAP_CSS_SIZE;
    const half = size * 0.5;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    // 1. Four warm sunlit Solar Riviera district quadrants
    // NW (x < 0, z < 0): Villa Quarter — sunlit ochre sandstone
    ctx.fillStyle = '#e5cfa9';
    ctx.fillRect(0, 0, half, half);

    // NE (x >= 0, z < 0): Piazza del Sole — warm travertine & citrus grove
    ctx.fillStyle = '#dfd2ad';
    ctx.fillRect(half, 0, half, half);
    const piazzaGrad = ctx.createRadialGradient(
      this.worldToMap(180),
      this.worldToMap(-180),
      4,
      this.worldToMap(180),
      this.worldToMap(-180),
      46
    );
    piazzaGrad.addColorStop(0, 'rgba(217, 98, 72, 0.24)');
    piazzaGrad.addColorStop(1, 'rgba(217, 98, 72, 0)');
    ctx.fillStyle = piazzaGrad;
    ctx.fillRect(half, 0, half, half);

    // SW (x < 0, z >= 0): Amalfi Corniche — warm coastal golden sand
    ctx.fillStyle = '#ebd7af';
    ctx.fillRect(0, half, half, half);

    // SE (x >= 0, z >= 0): Porto Vecchio — sunlit limestone harbor
    ctx.fillStyle = '#d8c8af';
    ctx.fillRect(half, half, half, half);

    // Subtle vintage map grid dividers in soft warm sepia
    ctx.strokeStyle = 'rgba(74, 53, 37, 0.22)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(half, 0);
    ctx.lineTo(half, size);
    ctx.moveTo(0, half);
    ctx.lineTo(size, half);
    ctx.stroke();
    ctx.setLineDash([]);

    // 2. Mediterranean turquoise coastal coves & harbor
    const waterRects = data.waterZones.map((wz) => {
      const isCenter =
        wz.x + wz.w > WORLD_HALF_SIZE + 4 || wz.z + wz.h > WORLD_HALF_SIZE + 4;
      const minX = isCenter ? wz.x - wz.w * 0.5 : wz.x;
      const minZ = isCenter ? wz.z - wz.h * 0.5 : wz.z;
      return {
        rx: this.worldToMap(minX),
        ry: this.worldToMap(minZ),
        rw: this.worldScale(wz.w),
        rh: this.worldScale(wz.h),
      };
    });

    // Warm stone seawall rim + cream seafoam edge + Mediterranean turquoise fill
    ctx.fillStyle = '#735a43';
    for (const r of waterRects) {
      ctx.fillRect(r.rx - 2.6, r.ry - 2.6, r.rw + 5.2, r.rh + 5.2);
    }
    ctx.fillStyle = '#f7eedc';
    for (const r of waterRects) {
      ctx.fillRect(r.rx - 1.5, r.ry - 1.5, r.rw + 3, r.rh + 3);
    }
    ctx.fillStyle = '#39a8b8';
    for (const r of waterRects) {
      ctx.fillRect(r.rx, r.ry, r.rw, r.rh);
    }

    // Gentle sunlit turquoise wave ripples
    ctx.strokeStyle = 'rgba(247, 238, 220, 0.42)';
    ctx.lineWidth = 1;
    ctx.lineCap = 'round';
    for (const r of waterRects) {
      const stepY = 8;
      const stepX = 14;
      for (let y = r.ry + 5; y < r.ry + r.rh - 3; y += stepY) {
        const offset = (Math.floor(y / stepY) % 2) * 6;
        for (let x = r.rx + 4 + offset; x < r.rx + r.rw - 6; x += stepX) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 4, y);
          ctx.stroke();
        }
      }
    }

    // 3. Road network — warm espresso edging + sun-bleached taupe-gray asphalt
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const road of data.roads) {
      const x1 = this.worldToMap(road.x1);
      const y1 = this.worldToMap(road.z1);
      const x2 = this.worldToMap(road.x2);
      const y2 = this.worldToMap(road.z2);
      const w = Math.max(2.4, this.worldScale(road.width));

      ctx.strokeStyle = '#5c4635';
      ctx.lineWidth = w + 2.0;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    for (const road of data.roads) {
      const x1 = this.worldToMap(road.x1);
      const y1 = this.worldToMap(road.z1);
      const x2 = this.worldToMap(road.x2);
      const y2 = this.worldToMap(road.z2);
      const w = Math.max(2.2, this.worldScale(road.width));

      ctx.strokeStyle = '#978d82';
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // 4. Roundabouts (Piazza del Sole Solstice Fountain & Porto Vecchio Donut)
    for (const rb of data.roundabouts) {
      const cx = this.worldToMap(rb.x);
      const cy = this.worldToMap(rb.z);
      const outerR = Math.max(6, this.worldScale(rb.outerR));
      const innerR = Math.max(2.5, this.worldScale(rb.innerR));

      ctx.beginPath();
      ctx.arc(cx, cy, outerR + 1.1, 0, Math.PI * 2);
      ctx.fillStyle = '#5c4635';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.fillStyle = '#978d82';
      ctx.fill();

      // Peach drift strip around outer curve (matches Wave 2 piazzas)
      const driftR = innerR + (outerR - innerR) * 0.74;
      ctx.beginPath();
      ctx.arc(cx, cy, driftR, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffc8a2';
      ctx.lineWidth = Math.max(1.8, (outerR - innerR) * 0.24);
      ctx.stroke();

      // Solstice Fountain center island: turquoise pool + sunlit olive grass
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.fillStyle = '#39a8b8';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.5, innerR * 0.62), 0, Math.PI * 2);
      ctx.fillStyle = '#6f9c5d';
      ctx.fill();

      // Coral-red & cream Grand Prix inner curb
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.strokeStyle = '#d4533b';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.strokeStyle = '#f7eedc';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([2.2, 2.2]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Warm parchment vintage inner bezel vignette
    const vig = ctx.createRadialGradient(
      half,
      half,
      size * 0.36,
      half,
      half,
      size * 0.72
    );
    vig.addColorStop(0, 'rgba(58, 39, 24, 0)');
    vig.addColorStop(1, 'rgba(58, 39, 24, 0.22)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, size, size);

    ctx.restore();
  }

  public render(
    data: MinimapData,
    timeMs: number,
    missionActive = false,
    missionType?: MissionType
  ): void {
    const sig = `${data.roads.length}:${data.roundabouts.length}:${data.waterZones.length}`;
    if (sig !== this.staticSignature) {
      this.staticSignature = sig;
      this.buildStaticLayer(data);
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.staticCanvas, 0, 0);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const pulse = 0.5 + 0.5 * Math.sin(timeMs * 0.0075);

    // 1. Subtle power-up specks ONLY in free-roam
    if (!missionActive) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      for (const c of data.collectibles) {
        if (c.kind !== 'powerup') continue;
        const cx = this.worldToMap(c.x);
        const cy = this.worldToMap(c.z);
        ctx.beginPath();
        ctx.arc(cx, cy, 1.9, 0, Math.PI * 2);
        ctx.fillStyle = c.color || '#2ea3b2';
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Subtle sunlit gold jump chevrons (free-roam & stunt missions only)
    if (data.ramps && data.ramps.length > 0 && (!missionActive || missionType === 'stunt')) {
      ctx.save();
      const highlight = missionType === 'stunt';
      ctx.globalAlpha = highlight ? 0.96 : 0.8;
      for (const ramp of data.ramps) {
        const rx = this.worldToMap(ramp.x);
        const ry = this.worldToMap(ramp.z);
        const sz = highlight ? 3.6 : 2.8;

        ctx.beginPath();
        ctx.moveTo(rx, ry - sz);
        ctx.lineTo(rx + sz, ry + sz * 0.85);
        ctx.lineTo(rx - sz, ry + sz * 0.85);
        ctx.closePath();

        ctx.fillStyle = '#f5c249';
        ctx.fill();
        ctx.strokeStyle = '#4a3525';
        ctx.lineWidth = 1.2;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Unified sunlit Gold Star Mission Pins in free-roam ONLY
    if (!missionActive) {
      for (const beacon of data.beacons) {
        if (!beacon.completed) continue;
        const bx = this.worldToMap(beacon.x);
        const by = this.worldToMap(beacon.z);

        ctx.beginPath();
        ctx.arc(bx, by, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = '#4f7a5a';
        ctx.fill();
        ctx.strokeStyle = '#4a3525';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(bx - 2.3, by + 0.2);
        ctx.lineTo(bx - 0.5, by + 2.0);
        ctx.lineTo(bx + 2.6, by - 1.9);
        ctx.strokeStyle = '#fffaf0';
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }

      for (const beacon of data.beacons) {
        if (beacon.completed) continue;
        const bx = this.worldToMap(beacon.x);
        const by = this.worldToMap(beacon.z);

        ctx.beginPath();
        ctx.arc(bx, by, 8.2 + pulse * 3.0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(245, 194, 73, 0.32)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
        ctx.fillStyle = '#f5c249';
        ctx.fill();
        ctx.strokeStyle = '#4a3525';
        ctx.lineWidth = 1.7;
        ctx.stroke();

        this.drawStarShape(ctx, bx, by, 4.6, 2.1);
        ctx.fillStyle = '#3a2718';
        ctx.fill();
      }
    }

    const px = this.worldToMap(data.player.x);
    const py = this.worldToMap(data.player.z);

    // 4. Active Zone Ring (glowing pulsing terracotta-coral / gold drift ring)
    if (data.zoneRing) {
      const zr = data.zoneRing;
      const zx = this.worldToMap(zr.x);
      const zy = this.worldToMap(zr.z);
      const radius = Math.max(8, this.worldScale(zr.radius));
      const ringColor = '#d4533b';
      const wavePhase = (timeMs * 0.0012) % 1;

      ctx.save();
      ctx.beginPath();
      ctx.arc(zx, zy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#f5c249';
      ctx.globalAlpha = 0.34 + pulse * 0.28;
      ctx.lineWidth = 6.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(zx, zy, radius + wavePhase * 7, 0, Math.PI * 2);
      ctx.strokeStyle = ringColor;
      ctx.globalAlpha = (1 - wavePhase) * 0.72;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(zx, zy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#4a3525';
      ctx.lineWidth = 4.0;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(zx, zy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    // 5. Active Physical Checkpoint / Ramp Waypoint + warm cream-and-gold dashed route
    //    (If an unlocked safehouse occupies the exact same coordinate, render the dedicated Safehouse badge instead!)
    const safehouseOwnsTarget = Boolean(
      data.safehouse &&
        data.safehouse.unlocked &&
        data.activeTarget &&
        Math.hypot(
          data.activeTarget.x - data.safehouse.x,
          data.activeTarget.z - data.safehouse.z
        ) < 2.5
    );

    if (data.activeTarget && !safehouseOwnsTarget) {
      const tx = this.worldToMap(data.activeTarget.x);
      const ty = this.worldToMap(data.activeTarget.z);

      ctx.save();
      ctx.strokeStyle = '#4a3525';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([4, 3.5]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      ctx.strokeStyle = '#fff5d6';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.restore();

      const ringPhase = (timeMs * 0.0016) % 1;
      ctx.beginPath();
      ctx.arc(tx, ty, 5 + ringPhase * 11, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(245, 194, 73, ${(1 - ringPhase) * 0.92})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tx, ty, 5.2 + pulse * 0.8, 0, Math.PI * 2);
      ctx.fillStyle = '#f5c249';
      ctx.fill();
      ctx.strokeStyle = '#4a3525';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tx, ty, 2, 0, Math.PI * 2);
      ctx.fillStyle = '#fffaf0';
      ctx.fill();
    }

    // 5b. Heist Safehouse Badge (⌂) — locked slate-parchment while Polizia chase, pulsing turquoise when unlocked!
    if (data.safehouse) {
      const sh = data.safehouse;
      const sx = this.worldToMap(sh.x);
      const sy = this.worldToMap(sh.z);

      if (sh.unlocked) {
        // Dashed route line from player to unlocked Safehouse
        ctx.save();
        ctx.strokeStyle = '#4a3525';
        ctx.lineWidth = 3.4;
        ctx.setLineDash([4, 3.5]);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        ctx.stroke();

        ctx.strokeStyle = '#9ef2f6';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.restore();

        // Expanding glowing turquoise pulse ring
        const ringPhase = (timeMs * 0.0016) % 1;
        ctx.beginPath();
        ctx.arc(sx, sy, 8.5 + ringPhase * 11, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(46, 163, 178, ${(1 - ringPhase) * 0.92})`;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Bright pulsing Mediterranean Turquoise badge
        const r = 8.8 + pulse * 0.7;
        ctx.beginPath();
        ctx.arc(sx, sy, r + 2.4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(46, 163, 178, 0.32)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = '#2ea3b2';
        ctx.fill();
        ctx.strokeStyle = '#4a3525';
        ctx.lineWidth = 1.9;
        ctx.stroke();

        this.drawHouseIcon(ctx, sx, sy, 5.2, '#fffaf0', '#1d6c78');
      } else {
        // Locked Safehouse: subtle dashed outline + warm slate-parchment badge + espresso house + amber lock dot
        ctx.save();
        ctx.beginPath();
        ctx.arc(sx, sy, 10.6, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(74, 53, 37, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([2.5, 2.5]);
        ctx.stroke();
        ctx.restore();

        ctx.beginPath();
        ctx.arc(sx, sy, 8.2, 0, Math.PI * 2);
        ctx.fillStyle = '#dcd4c5';
        ctx.fill();
        ctx.strokeStyle = '#4a3525';
        ctx.lineWidth = 1.7;
        ctx.stroke();

        this.drawHouseIcon(ctx, sx, sy, 4.7, '#4a3525', '#dcd4c5');

        // Tiny amber lock indicator dot at bottom-right edge
        ctx.beginPath();
        ctx.arc(sx + 6.0, sy + 5.6, 3.0, 0, Math.PI * 2);
        ctx.fillStyle = '#e09f24';
        ctx.fill();
        ctx.strokeStyle = '#4a3525';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // 6. Active AI Rival Racers (vivid terracotta/cobalt directional arrows)
    if (data.rivals && data.rivals.length > 0) {
      for (const rival of data.rivals) {
        const rx = this.worldToMap(rival.x);
        const ry = this.worldToMap(rival.z);
        const rAngle = Math.atan2(
          Math.cos(rival.heading),
          Math.sin(rival.heading)
        );
        const rColor = rival.color || '#d4533b';

        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(rAngle);

        ctx.beginPath();
        ctx.arc(0, 0, 6.0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(212, 83, 59, 0.25)';
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(5.8, 0);
        ctx.lineTo(-3.8, -3.9);
        ctx.lineTo(-1.8, 0);
        ctx.lineTo(-3.8, 3.9);
        ctx.closePath();

        ctx.fillStyle = rColor;
        ctx.fill();
        ctx.strokeStyle = '#4a3525';
        ctx.lineWidth = 1.6;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      }
    }

    // 7. Flashing Riviera Police Dots (Sapphire Navy & Terracotta Coral)
    const sirenFlip = Math.floor(timeMs / 170) % 2 === 0;
    for (let i = 0; i < data.cops.length; i++) {
      const cop = data.cops[i];
      const cx = this.worldToMap(cop.x);
      const cy = this.worldToMap(cop.z);
      const isCoral = i % 2 === 0 ? sirenFlip : !sirenFlip;
      const copColor = isCoral ? '#d4533b' : '#2463a8';

      ctx.beginPath();
      ctx.arc(cx, cy, 6.2, 0, Math.PI * 2);
      ctx.fillStyle = isCoral
        ? 'rgba(212, 83, 59, 0.34)'
        : 'rgba(36, 99, 168, 0.34)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, 3.3, 0, Math.PI * 2);
      ctx.fillStyle = copColor;
      ctx.fill();
      ctx.strokeStyle = '#f7eedc';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // 8. Crisp Riviera Cobalt & Cream Player Directional Arrow
    const heading = data.player.heading;
    const arrowAngle = Math.atan2(Math.cos(heading), Math.sin(heading));

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(arrowAngle);

    ctx.beginPath();
    ctx.arc(0, 0, 8.8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(247, 238, 220, 0.45)';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(7.4, 0);
    ctx.lineTo(-4.8, -5.0);
    ctx.lineTo(-2.4, 0);
    ctx.lineTo(-4.8, 5.0);
    ctx.closePath();

    ctx.fillStyle = '#2463a8';
    ctx.fill();
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 2.0;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }
}
