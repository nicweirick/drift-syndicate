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

  private buildStaticLayer(data: MinimapData): void {
    const ctx = this.staticCtx;
    const size = MAP_CSS_SIZE;
    const half = size * 0.5;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    // 1. Four color-coded district quadrants
    ctx.fillStyle = '#3b4459';
    ctx.fillRect(0, 0, half, half);

    ctx.fillStyle = '#4e5d52';
    ctx.fillRect(half, 0, half, half);
    const sakuraGrad = ctx.createRadialGradient(
      this.worldToMap(180),
      this.worldToMap(-180),
      4,
      this.worldToMap(180),
      this.worldToMap(-180),
      46
    );
    sakuraGrad.addColorStop(0, 'rgba(255, 132, 178, 0.32)');
    sakuraGrad.addColorStop(1, 'rgba(255, 132, 178, 0)');
    ctx.fillStyle = sakuraGrad;
    ctx.fillRect(half, 0, half, half);

    ctx.fillStyle = '#6f6c4f';
    ctx.fillRect(0, half, half, half);

    ctx.fillStyle = '#464d57';
    ctx.fillRect(half, half, half, half);

    ctx.strokeStyle = 'rgba(20, 24, 36, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(half, 0);
    ctx.lineTo(half, size);
    ctx.moveTo(0, half);
    ctx.lineTo(size, half);
    ctx.stroke();
    ctx.setLineDash([]);

    // 2. Coastal / Dock turquoise water zones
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

    ctx.fillStyle = '#141824';
    for (const r of waterRects) {
      ctx.fillRect(r.rx - 2.6, r.ry - 2.6, r.rw + 5.2, r.rh + 5.2);
    }
    ctx.fillStyle = '#9cf5f8';
    for (const r of waterRects) {
      ctx.fillRect(r.rx - 1.4, r.ry - 1.4, r.rw + 2.8, r.rh + 2.8);
    }
    ctx.fillStyle = '#17b9d6';
    for (const r of waterRects) {
      ctx.fillRect(r.rx, r.ry, r.rw, r.rh);
    }

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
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

    // 3. Road network — dark ink underpass + gray asphalt
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const road of data.roads) {
      const x1 = this.worldToMap(road.x1);
      const y1 = this.worldToMap(road.z1);
      const x2 = this.worldToMap(road.x2);
      const y2 = this.worldToMap(road.z2);
      const w = Math.max(2.4, this.worldScale(road.width));

      ctx.strokeStyle = '#161b29';
      ctx.lineWidth = w + 2.2;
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

      ctx.strokeStyle = '#9aa3b2';
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // 4. Roundabouts
    for (const rb of data.roundabouts) {
      const cx = this.worldToMap(rb.x);
      const cy = this.worldToMap(rb.z);
      const outerR = Math.max(6, this.worldScale(rb.outerR));
      const innerR = Math.max(2.5, this.worldScale(rb.innerR));

      ctx.beginPath();
      ctx.arc(cx, cy, outerR + 1.2, 0, Math.PI * 2);
      ctx.fillStyle = '#161b29';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.fillStyle = '#9aa3b2';
      ctx.fill();

      const driftR = innerR + (outerR - innerR) * 0.74;
      ctx.beginPath();
      ctx.arc(cx, cy, driftR, 0, Math.PI * 2);
      ctx.strokeStyle = '#e03e7b';
      ctx.lineWidth = Math.max(1.8, (outerR - innerR) * 0.24);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.fillStyle = '#1997b3';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.5, innerR * 0.65), 0, Math.PI * 2);
      ctx.fillStyle = '#73c64f';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.strokeStyle = '#e63946';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([2.2, 2.2]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const vig = ctx.createRadialGradient(
      half,
      half,
      size * 0.36,
      half,
      half,
      size * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(14, 18, 28, 0.34)');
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

    // 1. Subtle power-up specks ONLY in free-roam (never draw cash stack clutter!)
    if (!missionActive) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      for (const c of data.collectibles) {
        if (c.kind !== 'powerup') continue;
        const cx = this.worldToMap(c.x);
        const cy = this.worldToMap(c.z);
        ctx.beginPath();
        ctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = c.color || '#00d9ff';
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Subtle tiny yellow jump chevrons (free-roam & stunt missions only)
    if (data.ramps && data.ramps.length > 0 && (!missionActive || missionType === 'stunt')) {
      ctx.save();
      const highlight = missionType === 'stunt';
      ctx.globalAlpha = highlight ? 0.95 : 0.78;
      for (const ramp of data.ramps) {
        const rx = this.worldToMap(ramp.x);
        const ry = this.worldToMap(ramp.z);
        const sz = highlight ? 3.5 : 2.7;

        ctx.beginPath();
        ctx.moveTo(rx, ry - sz);
        ctx.lineTo(rx + sz, ry + sz * 0.85);
        ctx.lineTo(rx - sz, ry + sz * 0.85);
        ctx.closePath();

        ctx.fillStyle = '#ffd23f';
        ctx.fill();
        ctx.strokeStyle = '#141824';
        ctx.lineWidth = 1.2;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Unified Gold Star Mission Pins in free-roam ONLY
    if (!missionActive) {
      for (const beacon of data.beacons) {
        if (!beacon.completed) continue;
        const bx = this.worldToMap(beacon.x);
        const by = this.worldToMap(beacon.z);

        ctx.beginPath();
        ctx.arc(bx, by, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = '#22c55e';
        ctx.fill();
        ctx.strokeStyle = '#141824';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(bx - 2.3, by + 0.2);
        ctx.lineTo(bx - 0.5, by + 2.0);
        ctx.lineTo(bx + 2.6, by - 1.9);
        ctx.strokeStyle = '#ffffff';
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
        ctx.fillStyle = 'rgba(255, 210, 63, 0.26)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd23f';
        ctx.fill();
        ctx.strokeStyle = '#141824';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        this.drawStarShape(ctx, bx, by, 4.6, 2.1);
        ctx.fillStyle = '#141824';
        ctx.fill();
      }
    }

    const px = this.worldToMap(data.player.x);
    const py = this.worldToMap(data.player.z);

    // 4. Active Zone Ring (e.g., Sakura Drift Showdown glowing pulsing pink ring)
    if (data.zoneRing) {
      const zr = data.zoneRing;
      const zx = this.worldToMap(zr.x);
      const zy = this.worldToMap(zr.z);
      const radius = Math.max(8, this.worldScale(zr.radius));
      const ringColor = zr.color || '#ff3b8d';
      const wavePhase = (timeMs * 0.0012) % 1;

      ctx.save();
      ctx.beginPath();
      ctx.arc(zx, zy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = ringColor;
      ctx.globalAlpha = 0.28 + pulse * 0.28;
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
      ctx.strokeStyle = '#141824';
      ctx.lineWidth = 4.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(zx, zy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    // 5. Active Physical Checkpoint / Ramp / Safehouse Waypoint + dashed route
    if (data.activeTarget) {
      const tx = this.worldToMap(data.activeTarget.x);
      const ty = this.worldToMap(data.activeTarget.z);

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 210, 63, 0.78)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([3.5, 3]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.restore();

      const ringPhase = (timeMs * 0.0016) % 1;
      ctx.beginPath();
      ctx.arc(tx, ty, 5 + ringPhase * 11, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 210, 63, ${(1 - ringPhase) * 0.92})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tx, ty, 5.2 + pulse * 0.8, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd23f';
      ctx.fill();
      ctx.strokeStyle = '#141824';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tx, ty, 2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    // 6. Active AI Rival Racers (vivid directional arrows)
    if (data.rivals && data.rivals.length > 0) {
      for (const rival of data.rivals) {
        const rx = this.worldToMap(rival.x);
        const ry = this.worldToMap(rival.z);
        const rAngle = Math.atan2(
          Math.cos(rival.heading),
          Math.sin(rival.heading)
        );
        const rColor = rival.color || '#ff8c00';

        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(rAngle);

        ctx.beginPath();
        ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 140, 0, 0.25)';
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(5.8, 0);
        ctx.lineTo(-3.8, -3.9);
        ctx.lineTo(-1.8, 0);
        ctx.lineTo(-3.8, 3.9);
        ctx.closePath();

        ctx.fillStyle = rColor;
        ctx.fill();
        ctx.strokeStyle = '#141824';
        ctx.lineWidth = 1.6;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      }
    }

    // 7. Flashing Red/Blue Police Dots
    const sirenFlip = Math.floor(timeMs / 170) % 2 === 0;
    for (let i = 0; i < data.cops.length; i++) {
      const cop = data.cops[i];
      const cx = this.worldToMap(cop.x);
      const cy = this.worldToMap(cop.z);
      const isRed = i % 2 === 0 ? sirenFlip : !sirenFlip;
      const copColor = isRed ? '#ff2e55' : '#00b4ff';

      ctx.beginPath();
      ctx.arc(cx, cy, 6.2, 0, Math.PI * 2);
      ctx.fillStyle = isRed
        ? 'rgba(255, 46, 85, 0.36)'
        : 'rgba(0, 180, 255, 0.36)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = copColor;
      ctx.fill();
      ctx.strokeStyle = '#141824';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // 8. Player Directional Arrow
    const heading = data.player.heading;
    const arrowAngle = Math.atan2(Math.cos(heading), Math.sin(heading));

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(arrowAngle);

    ctx.beginPath();
    ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 217, 255, 0.25)';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(7.2, 0);
    ctx.lineTo(-4.8, -5.0);
    ctx.lineTo(-2.4, 0);
    ctx.lineTo(-4.8, 5.0);
    ctx.closePath();

    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#141824';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }
}
