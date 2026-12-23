import * as THREE from 'three';

export const INK_COLOR = 0x191c26;

let cachedGradientMap: THREE.DataTexture | null = null;
const lineMaterialCache = new Map<string, THREE.LineBasicMaterial>();
const outlineMaterialCache = new Map<number, THREE.MeshBasicMaterial>();
const textureCache = new Map<string, THREE.CanvasTexture>();

/**
 * 4-step nearest-neighbor cel-shading gradient map.
 * Shadow bands stay relatively lifted so HemisphereLight paints them
 * cool blue-violet rather than muddy black (matching the art reference).
 */
export function getToonGradientMap(): THREE.DataTexture {
  if (cachedGradientMap) return cachedGradientMap;
  const levels = [128, 174, 224, 255];
  const data = new Uint8Array(levels.length * 4);
  for (let i = 0; i < levels.length; i++) {
    const v = levels[i];
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, levels.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  cachedGradientMap = tex;
  return tex;
}

export interface ToonMaterialOptions {
  map?: THREE.Texture | null;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  emissiveMap?: THREE.Texture | null;
  alphaTest?: number;
  depthWrite?: boolean;
  polygonOffset?: boolean;
  polygonOffsetFactor?: number;
  polygonOffsetUnits?: number;
}

export function createToonMaterial(
  color: THREE.ColorRepresentation,
  opts: ToonMaterialOptions = {},
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientMap(),
    map: opts.map ?? null,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    emissiveMap: opts.emissiveMap ?? null,
    alphaTest: opts.alphaTest ?? 0,
    depthWrite: opts.depthWrite ?? true,
    polygonOffset: opts.polygonOffset ?? false,
    polygonOffsetFactor: opts.polygonOffsetFactor ?? 0,
    polygonOffsetUnits: opts.polygonOffsetUnits ?? 0,
  });
}

export function getInkLineMaterial(
  color: number = INK_COLOR,
  opacity = 0.9,
): THREE.LineBasicMaterial {
  const key = `${color}_${opacity.toFixed(2)}`;
  let mat = lineMaterialCache.get(key);
  if (!mat) {
    mat = new THREE.LineBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
    });
    lineMaterialCache.set(key, mat);
  }
  return mat;
}

export function getOutlineMaterial(color: number = INK_COLOR): THREE.MeshBasicMaterial {
  let mat = outlineMaterialCache.get(color);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.BackSide,
    });
    outlineMaterialCache.set(color, mat);
  }
  return mat;
}

/**
 * Adds crisp dark comic/architectural ink crease lines onto a mesh.
 */
export function addInkEdges(
  mesh: THREE.Mesh,
  thresholdAngle = 22,
  color: number = INK_COLOR,
  opacity = 0.9,
): THREE.LineSegments {
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const lines = new THREE.LineSegments(edges, getInkLineMaterial(color, opacity));
  lines.renderOrder = 2;
  mesh.add(lines);
  return lines;
}

/**
 * Adds an inverted-hull dark silhouette outline for rounded/organic meshes
 * (trees, cherry blossoms, traffic cones, pedestrians, hydrants).
 */
export function addInvertedOutline(
  mesh: THREE.Mesh,
  scale: number | [number, number, number] = 1.07,
  color: number = INK_COLOR,
): THREE.Mesh {
  const outline = new THREE.Mesh(mesh.geometry, getOutlineMaterial(color));
  if (typeof scale === 'number') {
    outline.scale.setScalar(scale);
  } else {
    outline.scale.set(scale[0], scale[1], scale[2]);
  }
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
  return outline;
}

/**
 * Helper: deterministic pseudo-random generator for reproducible procedural textures.
 */
function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvasTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts: { repeatX?: number; repeatY?: number; wrap?: THREE.Wrapping } = {},
): THREE.CanvasTexture {
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  const wrap = opts.wrap ?? THREE.RepeatWrapping;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  if (opts.repeatX !== undefined || opts.repeatY !== undefined) {
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Warm weathered gray asphalt with subtle aggregate grit, tire patina,
 * and faint surface patching (matching photo-1..3).
 */
export function createAsphaltTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('asphalt_v1', 512, 512, (ctx, w, h) => {
    const rand = seededRng(104729);
    ctx.fillStyle = '#828186';
    ctx.fillRect(0, 0, w, h);

    // Subtle warm/cool tonal patches for lived-in asphalt look
    for (let i = 0; i < 42; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 24 + rand() * 72;
      const shade = rand() > 0.5 ? 'rgba(98, 97, 105, 0.14)' : 'rgba(154, 151, 152, 0.12)';
      const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, shade);
      grad.addColorStop(1, 'rgba(128,128,132,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      // Tile wraparound
      if (x + r > w) ctx.fillRect(x - w - r, y - r, r * 2, r * 2);
      if (y + r > h) ctx.fillRect(x - r, y - h - r, r * 2, r * 2);
    }

    // Subtle dark rubber patina streaks
    ctx.strokeStyle = 'rgba(66, 67, 76, 0.10)';
    ctx.lineWidth = 10;
    for (let i = 0; i < 7; i++) {
      const x = 40 + rand() * (w - 80);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + (rand() - 0.5) * 18, h * 0.35, x + (rand() - 0.5) * 18, h * 0.7, x, h);
      ctx.stroke();
    }

    // Fine mineral speckle
    for (let i = 0; i < 4500; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const bright = rand() > 0.52;
      ctx.fillStyle = bright ? 'rgba(220,218,224,0.11)' : 'rgba(48,50,58,0.13)';
      ctx.fillRect(x, y, 1.8, 1.8);
    }

    // Faint hairline cracks
    ctx.strokeStyle = 'rgba(54, 55, 64, 0.24)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      let cx = rand() * w;
      let cy = rand() * h;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (rand() - 0.5) * 34;
        cy += (rand() - 0.5) * 34;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  });
}

/**
 * Tiled warm beige-gray stone sidewalk pavers with crisp recessed grout grid.
 */
export function createSidewalkTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('sidewalk_v1', 512, 512, (ctx, w, h) => {
    const rand = seededRng(20391);
    const cells = 8;
    const step = w / cells;

    ctx.fillStyle = '#cfc8bc';
    ctx.fillRect(0, 0, w, h);

    for (let gx = 0; gx < cells; gx++) {
      for (let gy = 0; gy < cells; gy++) {
        const delta = Math.floor((rand() - 0.5) * 14);
        const r = Math.min(245, Math.max(185, 208 + delta));
        const g = Math.min(238, Math.max(178, 201 + delta));
        const b = Math.min(228, Math.max(168, 190 + delta));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(gx * step + 1.5, gy * step + 1.5, step - 3, step - 3);

        // Subtle sunlit inner bevel
        ctx.strokeStyle = 'rgba(255,252,245,0.28)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(gx * step + 2.5, gy * step + 2.5, step - 5, step - 5);
      }
    }

    // Subtle speckle grain
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(90,82,74,0.09)';
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }

    // Crisp recessed grout lines
    ctx.strokeStyle = '#8b847b';
    ctx.lineWidth = 3;
    for (let i = 0; i <= cells; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }
  });
}

/**
 * Red-and-white alternating painted curb stripe texture (roundabout inner apex curb).
 */
export function createRedWhiteCurbTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('rw_curb_v1', 512, 128, (ctx, w, h) => {
    const rand = seededRng(8842);
    const segs = 8;
    const sw = w / segs;
    for (let i = 0; i < segs; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#d83438' : '#f2efe8';
      ctx.fillRect(i * sw, 0, sw, h);
      // Dark seam divider
      ctx.fillStyle = '#232630';
      ctx.fillRect(i * sw, 0, 3, h);
    }
    // Slight dark lip edge top & bottom
    ctx.fillStyle = 'rgba(25, 28, 38, 0.55)';
    ctx.fillRect(0, 0, w, 6);
    ctx.fillRect(0, h - 6, w, 6);

    // Subtle tire scuff speckles
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = 'rgba(42, 42, 48, 0.16)';
      ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 5, 2);
    }
  });
}

/**
 * Iconic weathered magenta/pink drift zone paint strip (matches photo-2 & photo-3!).
 * Transparent alpha gaps let the gray asphalt peek through scuffed tire areas.
 */
export function createDriftPaintTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('drift_paint_v1', 512, 128, (ctx, w, h) => {
    const rand = seededRng(55109);
    ctx.clearRect(0, 0, w, h);

    // Rich vibrant hot-magenta paint band
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#c82d6b');
    grad.addColorStop(0.18, '#de3b7c');
    grad.addColorStop(0.5, '#e64686');
    grad.addColorStop(0.82, '#dc397a');
    grad.addColorStop(1, '#c62c6a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 6, w, h - 12);

    // Subtle brush & wear highlights along the painted band
    for (let i = 0; i < 28; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 130, 180, 0.18)' : 'rgba(140, 20, 72, 0.16)';
      ctx.fillRect(rand() * w, 10 + rand() * (h - 24), 18 + rand() * 50, 3 + rand() * 6);
    }

    // Punch organic weathered asphalt chips using destination-out
    ctx.globalCompositeOperation = 'destination-out';

    // Rough chipped top & bottom paint edges
    for (let x = 0; x < w; x += 6) {
      const topChip = rand() * 14;
      const botChip = rand() * 14;
      ctx.beginPath();
      ctx.arc(x, 4, topChip * 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, h - 4, botChip * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tire-chewed weathered patches inside the paint (like photo-2 & photo-3!)
    for (let i = 0; i < 42; i++) {
      const cx = rand() * w;
      const cy = 14 + rand() * (h - 28);
      const blobs = 3 + Math.floor(rand() * 5);
      for (let b = 0; b < blobs; b++) {
        const bx = cx + (rand() - 0.5) * 28;
        const by = cy + (rand() - 0.5) * 14;
        const rx = 3 + rand() * 11;
        const ry = 2 + rand() * 6;
        ctx.beginPath();
        ctx.ellipse(bx, by, rx, ry, (rand() - 0.5) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Fine tire-track grit speckles punched through
    for (let i = 0; i < 260; i++) {
      ctx.fillRect(rand() * w, 8 + rand() * (h - 16), 2 + rand() * 4, 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  });
}

/**
 * Teal tiled decorative ring for the Cherry Blossom Roundabout fountain border.
 */
export function createTealTileTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('teal_tile_v1', 512, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#23758c');
    grad.addColorStop(0.45, '#308fa8');
    grad.addColorStop(0.85, '#3ba1ba');
    grad.addColorStop(1, '#267990');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Concentric dark teal grout bands (running along U)
    ctx.strokeStyle = '#184454';
    ctx.lineWidth = 3;
    const rows = 5;
    for (let r = 0; r <= rows; r++) {
      const y = (r / rows) * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Subtle radial tile dividers
    ctx.strokeStyle = 'rgba(24, 68, 84, 0.38)';
    ctx.lineWidth = 2;
    const cols = 16;
    for (let c = 0; c <= cols; c++) {
      const x = (c / cols) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    // Bright cel highlight stripe
    ctx.fillStyle = 'rgba(175, 240, 250, 0.16)';
    ctx.fillRect(0, h * 0.22, w, 10);
  });
}

/**
 * Vibrant stylized cel-shaded lawn grass with soft dappled lime/clover tufts.
 */
export function createGrassTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('grass_v1', 512, 512, (ctx, w, h) => {
    const rand = seededRng(77123);
    ctx.fillStyle = '#7eba36';
    ctx.fillRect(0, 0, w, h);

    // Dappled cel-shaded patches
    for (let i = 0; i < 85; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = 14 + rand() * 34;
      const ry = 10 + rand() * 24;
      ctx.fillStyle = rand() > 0.48 ? 'rgba(155, 212, 72, 0.45)' : 'rgba(98, 155, 42, 0.36)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stylized little grass blade ticks
    ctx.strokeStyle = 'rgba(72, 120, 30, 0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 220; i++) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3, y - 7);
      ctx.moveTo(x, y);
      ctx.lineTo(x + 3, y - 6);
      ctx.stroke();
    }
  });
}

/**
 * Golden coastal beach sand with soft wind ripples.
 */
export function createSandTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('sand_v1', 512, 512, (ctx, w, h) => {
    const rand = seededRng(91827);
    ctx.fillStyle = '#edd498';
    ctx.fillRect(0, 0, w, h);

    // Soft scalloped wind ripples
    ctx.strokeStyle = 'rgba(214, 178, 114, 0.45)';
    ctx.lineWidth = 5;
    for (let y = 16; y < h; y += 36) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 32) {
        const wy = y + Math.sin((x / w) * Math.PI * 4 + y * 0.1) * 6;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,248,225,0.22)' : 'rgba(180,142,84,0.18)';
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }
  });
}

/**
 * Turquoise cel-shaded ocean water with stylized crisp foam ripples.
 */
export function createOceanTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('ocean_v1', 512, 512, (ctx, w, h) => {
    const rand = seededRng(3319);
    ctx.fillStyle = '#25b5c8';
    ctx.fillRect(0, 0, w, h);

    // Deeper cel bands
    for (let i = 0; i < 24; i++) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(26, 152, 176, 0.42)' : 'rgba(84, 212, 224, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x, y, 42 + rand() * 55, 10 + rand() * 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp cel-shaded white/aqua wave arcs
    ctx.strokeStyle = 'rgba(225, 252, 255, 0.72)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 32; i++) {
      const x = rand() * (w - 60);
      const y = rand() * h;
      const len = 26 + rand() * 44;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len * 0.5, y - 6, x + len, y);
      ctx.stroke();
    }
  });
}

/**
 * Industrial concrete yard texture for the Docks district.
 */
export function createConcreteTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('concrete_v1', 512, 512, (ctx, w, h) => {
    const rand = seededRng(6623);
    ctx.fillStyle = '#a3a5a8';
    ctx.fillRect(0, 0, w, h);

    const slabs = 4;
    const step = w / slabs;
    for (let x = 0; x < slabs; x++) {
      for (let y = 0; y < slabs; y++) {
        const d = Math.floor((rand() - 0.5) * 14);
        ctx.fillStyle = `rgb(${162 + d},${164 + d},${168 + d})`;
        ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      }
    }

    // Faint oil stains
    for (let i = 0; i < 10; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 10 + rand() * 24;
      ctx.fillStyle = 'rgba(65, 68, 76, 0.14)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Expansion joints
    ctx.strokeStyle = '#6f7278';
    ctx.lineWidth = 3;
    for (let i = 0; i <= slabs; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }
  });
}

/**
 * Striped storefront awning texture (crimson/white or teal/white, matching photo-1!).
 */
export function createAwningTexture(stripeHex: string): THREE.CanvasTexture {
  return makeCanvasTexture(`awning_${stripeHex}`, 256, 256, (ctx, w, h) => {
    const stripes = 8;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? stripeHex : '#f5f2ea';
      ctx.fillRect(i * sw, 0, sw, h);
      ctx.fillStyle = 'rgba(25, 28, 38, 0.35)';
      ctx.fillRect(i * sw, 0, 2, h);
    }
    // Bottom valance trim line
    ctx.fillStyle = '#1d202b';
    ctx.fillRect(0, h - 10, w, 4);
  });
}

export type FacadeStyle = 'townhome' | 'shop' | 'modern' | 'warehouse';

/**
 * Stylized cel-shaded architectural window facade with inset frames,
 * diagonal blue-glass reflections, and crisp comic ink outlines (matching photo-1!).
 */
export function createWindowFacadeTexture(
  wallHex: string,
  style: FacadeStyle = 'townhome',
  floors = 3,
): THREE.CanvasTexture {
  const key = `facade_${wallHex}_${style}_${floors}`;
  return makeCanvasTexture(key, 512, 512, (ctx, w, h) => {
    const rand = seededRng(
      wallHex.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7) + floors * 131,
    );

    ctx.fillStyle = wallHex;
    ctx.fillRect(0, 0, w, h);

    // Subtle architectural siding / brick lines
    ctx.strokeStyle = 'rgba(30, 34, 46, 0.08)';
    ctx.lineWidth = 2;
    const bandH = style === 'warehouse' ? 24 : 32;
    for (let y = bandH; y < h; y += bandH) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Stone base plinth at bottom
    ctx.fillStyle = 'rgba(38, 42, 54, 0.18)';
    ctx.fillRect(0, h - 22, w, 22);
    ctx.fillStyle = '#202430';
    ctx.fillRect(0, h - 24, w, 3);

    // Top cornice band
    ctx.fillStyle = 'rgba(255, 252, 244, 0.32)';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillStyle = '#202430';
    ctx.fillRect(0, 16, w, 3);

    if (style === 'warehouse') {
      // Corrugated vertical ribs
      for (let x = 0; x < w; x += 18) {
        ctx.fillStyle = x % 36 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
        ctx.fillRect(x, 20, 8, h - 44);
      }
      // High clerestory industrial windows
      const cols = 4;
      const cw = w / cols;
      for (let c = 0; c < cols; c++) {
        const wx = c * cw + 18;
        const wy = 48;
        const ww = cw - 36;
        const wh = 62;
        drawStylizedWindow(ctx, wx, wy, ww, wh, '#3d566b');
      }
      // Big rolling bay door at bottom center
      const dw = w * 0.46;
      const dh = h * 0.42;
      const dx = (w - dw) * 0.5;
      const dy = h - dh - 4;
      ctx.fillStyle = '#6c7380';
      ctx.fillRect(dx, dy, dw, dh);
      ctx.strokeStyle = '#1b1e28';
      ctx.lineWidth = 4;
      ctx.strokeRect(dx, dy, dw, dh);
      ctx.strokeStyle = 'rgba(28,32,42,0.45)';
      ctx.lineWidth = 2;
      for (let y = dy + 16; y < dy + dh; y += 16) {
        ctx.beginPath();
        ctx.moveTo(dx, y);
        ctx.lineTo(dx + dw, y);
        ctx.stroke();
      }
      return;
    }

    const cols = style === 'modern' ? 4 : 3;
    const rows = Math.max(2, Math.min(5, floors));
    const marginX = 28;
    const usableW = w - marginX * 2;
    const cellW = usableW / cols;
    const topPad = 30;
    const groundFloorH = h * (style === 'shop' ? 0.31 : 0.25);
    const upperH = h - topPad - groundFloorH - 12;
    const upperRows = Math.max(1, rows - 1);
    const cellH = upperH / upperRows;

    // Upper floor inset framed windows (matches photo-1 townhomes!)
    for (let r = 0; r < upperRows; r++) {
      for (let c = 0; c < cols; c++) {
        const ww = cellW * (style === 'modern' ? 0.68 : 0.58);
        const wh = Math.min(cellH * 0.68, 92);
        const wx = marginX + c * cellW + (cellW - ww) * 0.5;
        const wy = topPad + r * cellH + (cellH - wh) * 0.5;
        const litWarm = rand() < 0.16;
        drawStylizedWindow(ctx, wx, wy, ww, wh, litWarm ? '#e5c176' : '#46647d');
      }
    }

    // Ground floor storefront windows + doorway
    const gy = h - groundFloorH - 6;
    if (style === 'shop') {
      // Wide display window on left 2/3, crisp doorway on right 1/3
      drawStylizedWindow(ctx, marginX, gy + 10, usableW * 0.62, groundFloorH - 22, '#3d5e78');
      const doorX = marginX + usableW * 0.68;
      const doorW = usableW * 0.28;
      ctx.fillStyle = '#3c6e5c';
      ctx.fillRect(doorX, gy + 12, doorW, groundFloorH - 12);
      ctx.strokeStyle = '#1b1e28';
      ctx.lineWidth = 4;
      ctx.strokeRect(doorX, gy + 12, doorW, groundFloorH - 12);
      // Door glass panel
      drawStylizedWindow(ctx, doorX + 12, gy + 24, doorW - 24, (groundFloorH - 30) * 0.55, '#5b7f99');
    } else {
      // Classic townhome ground floor: big double window + front door
      drawStylizedWindow(ctx, marginX + 6, gy + 12, usableW * 0.52, groundFloorH - 28, '#3f5a72');
      const doorX = marginX + usableW * 0.64;
      const doorW = usableW * 0.26;
      ctx.fillStyle = '#386352';
      ctx.fillRect(doorX, gy + 12, doorW, groundFloorH - 12);
      ctx.strokeStyle = '#ece6da';
      ctx.lineWidth = 6;
      ctx.strokeRect(doorX - 3, gy + 9, doorW + 6, groundFloorH - 9);
      ctx.strokeStyle = '#1b1e28';
      ctx.lineWidth = 4;
      ctx.strokeRect(doorX, gy + 12, doorW, groundFloorH - 12);
    }
  });
}

function drawStylizedWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  glassHex: string,
): void {
  // Protruding warm-white outer frame
  ctx.fillStyle = '#ece7dc';
  ctx.fillRect(x - 6, y - 6, w + 12, h + 14);
  ctx.strokeStyle = '#1c1f2b';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(x - 6, y - 6, w + 12, h + 14);

  // Subtle drop shadow under sill
  ctx.fillStyle = 'rgba(28, 32, 48, 0.25)';
  ctx.fillRect(x - 4, y + h + 8, w + 10, 6);

  // Dark glass interior
  ctx.fillStyle = glassHex;
  ctx.fillRect(x, y, w, h);

  // Crisp cel diagonal sky-reflection highlight
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = 'rgba(210, 238, 255, 0.28)';
  ctx.beginPath();
  ctx.moveTo(x - 6, y + h * 0.65);
  ctx.lineTo(x + w * 0.55, y - 6);
  ctx.lineTo(x + w * 0.82, y - 6);
  ctx.lineTo(x + w * 0.16, y + h + 6);
  ctx.closePath();
  ctx.fill();

  // Inner top shadow lip
  ctx.fillStyle = 'rgba(20, 26, 38, 0.28)';
  ctx.fillRect(x, y, w, 7);
  ctx.restore();

  // Window pane cross mullions & crisp dark outline
  ctx.strokeStyle = '#1c1f2b';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.52);
  ctx.lineTo(x + w, y + h * 0.52);
  ctx.stroke();
}

/**
 * Corrugated shipping container texture with industrial ribs & stencil badge.
 */
export function createContainerTexture(baseHex: string, code = 'DS-09'): THREE.CanvasTexture {
  return makeCanvasTexture(`container_${baseHex}_${code}`, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    // Corrugated vertical ribs
    for (let x = 10; x < w - 10; x += 14) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(x, 14, 5, h - 28);
      ctx.fillStyle = 'rgba(18, 22, 34, 0.22)';
      ctx.fillRect(x + 5, 14, 4, h - 28);
    }

    // Thick structural steel frame border
    ctx.strokeStyle = 'rgba(20, 24, 34, 0.65)';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);

    // Stencil badge
    ctx.fillStyle = 'rgba(248, 246, 238, 0.85)';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(code, 26, 56);
    ctx.fillRect(26, 66, 76, 5);
  });
}

/**
 * Worn white painted lane arrow decal (straight or slightly curved, matching photo-1..3!).
 */
export function createRoadArrowTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'road_arrow_v1',
    256,
    512,
    (ctx, w, h) => {
      const rand = seededRng(4112);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#e7e4dc';

      // Arrow shaft
      ctx.fillRect(w * 0.42, h * 0.34, w * 0.16, h * 0.56);
      // Arrow head pointing toward -V (top of canvas)
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.08);
      ctx.lineTo(w * 0.84, h * 0.40);
      ctx.lineTo(w * 0.16, h * 0.40);
      ctx.closePath();
      ctx.fill();

      // Subtle distressed tire-scuff wear on paint
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 65; i++) {
        ctx.beginPath();
        ctx.ellipse(
          w * 0.2 + rand() * w * 0.6,
          h * 0.1 + rand() * h * 0.8,
          2 + rand() * 8,
          1.5 + rand() * 4,
          rand() * Math.PI,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
    { wrap: THREE.ClampToEdgeWrapping },
  );
}

/**
 * Wooden shipping crate texture for smashable dock crates.
 */
export function createCrateTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('wood_crate_v1', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#cc9554';
    ctx.fillRect(0, 0, w, h);

    // Horizontal planks
    ctx.strokeStyle = '#7c5328';
    ctx.lineWidth = 3;
    for (let y = 24; y < h; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Diagonal brace
    ctx.fillStyle = '#dda663';
    ctx.beginPath();
    ctx.moveTo(10, 22);
    ctx.lineTo(22, 10);
    ctx.lineTo(w - 10, h - 22);
    ctx.lineTo(w - 22, h - 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#241e1c';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Outer wooden border frame
    ctx.strokeStyle = '#b47d3e';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.strokeStyle = '#1f1d24';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  });
}

/**
 * Yellow-and-black hazard stripe texture for dock quay borders & street barriers.
 */
export function createHazardStripeTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('hazard_v1', 256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#f2be29';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1e212b';
    const stripe = 32;
    for (let x = -h; x < w + h; x += stripe * 2) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + stripe, h);
      ctx.lineTo(x + stripe + h * 0.7, 0);
      ctx.lineTo(x + h * 0.7, 0);
      ctx.closePath();
      ctx.fill();
    }
  });
}

/**
 * Bold cel-shaded stunt jump ramp deck texture:
 * charcoal deck + bright yellow/black hazard edges + glowing cyan/gold launch chevrons!
 */
export function createJumpRampDeckTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'jump_ramp_deck_v2',
    256,
    512,
    (ctx, w, h) => {
      // Dark steel grip decking
      ctx.fillStyle = '#2d3444';
      ctx.fillRect(0, 0, w, h);

      // Horizontal ribbed traction plates
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      for (let y = 0; y < h; y += 22) {
        ctx.fillRect(28, y, w - 56, 8);
      }

      // Left & Right bold yellow/black hazard stripe rails
      const railW = 30;
      const stripeH = 36;
      for (const rx of [0, w - railW]) {
        ctx.fillStyle = '#ffd23f';
        ctx.fillRect(rx, 0, railW, h);
        ctx.fillStyle = '#181c26';
        for (let y = -stripeH; y < h + stripeH; y += stripeH * 2) {
          ctx.beginPath();
          ctx.moveTo(rx, y);
          ctx.lineTo(rx + railW, y + 18);
          ctx.lineTo(rx + railW, y + 18 + stripeH);
          ctx.lineTo(rx, y + stripeH);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = '#141824';
        ctx.lineWidth = 4;
        ctx.strokeRect(rx, 0, railW, h);
      }

      // 3 crisp glowing cyan/gold launch chevrons pointing toward top of ramp (-V / lip)
      const chevYs = [h * 0.76, h * 0.5, h * 0.24];
      for (let i = 0; i < chevYs.length; i++) {
        const cy = chevYs[i];
        ctx.fillStyle = i === 2 ? '#00f0ff' : '#ffd23f';
        ctx.strokeStyle = '#141824';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, cy - 42);
        ctx.lineTo(w * 0.8, cy + 8);
        ctx.lineTo(w * 0.68, cy + 28);
        ctx.lineTo(w * 0.5, cy - 6);
        ctx.lineTo(w * 0.32, cy + 28);
        ctx.lineTo(w * 0.2, cy + 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // High-contrast cyan launch lip bar at top edge
      ctx.fillStyle = '#00e5ff';
      ctx.fillRect(railW, 0, w - railW * 2, 20);
      ctx.fillStyle = '#141824';
      ctx.fillRect(railW, 20, w - railW * 2, 5);
    },
    { wrap: THREE.ClampToEdgeWrapping },
  );
}

/**
 * Glowing cyan/gold road approach chevrons painted ahead of each stunt ramp.
 */
export function createRampApproachChevronTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'ramp_approach_chevron_v2',
    256,
    512,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const ys = [h * 0.78, h * 0.5, h * 0.22];
      for (let i = 0; i < ys.length; i++) {
        const cy = ys[i];
        ctx.fillStyle = i === 2 ? 'rgba(0, 232, 255, 0.92)' : 'rgba(255, 210, 63, 0.88)';
        ctx.strokeStyle = 'rgba(20, 24, 36, 0.85)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, cy - 40);
        ctx.lineTo(w * 0.84, cy + 14);
        ctx.lineTo(w * 0.7, cy + 32);
        ctx.lineTo(w * 0.5, cy - 2);
        ctx.lineTo(w * 0.3, cy + 32);
        ctx.lineTo(w * 0.16, cy + 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    },
    { wrap: THREE.ClampToEdgeWrapping },
  );
}

/**
 * Selective night-lit window emissive mask matching createWindowFacadeTexture's exact layout.
 * Black walls + warm golden/cyan lit panes so ONLY windows glow at sunset & night!
 */
export function createNightWindowGlowMap(
  style: FacadeStyle = 'townhome',
  floors = 3,
): THREE.CanvasTexture {
  const key = `night_glow_${style}_${floors}`;
  return makeCanvasTexture(key, 256, 256, (ctx, w, h) => {
    const rand = seededRng(style.length * 911 + floors * 353);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    if (style === 'warehouse') {
      const cols = 4;
      const cw = w / cols;
      for (let c = 0; c < cols; c++) {
        if (rand() < 0.7) {
          ctx.fillStyle = '#ffd68a';
          ctx.fillRect(c * cw + 10, 24, cw - 20, 30);
        }
      }
      return;
    }

    const cols = style === 'modern' ? 4 : 3;
    const rows = Math.max(2, Math.min(5, floors));
    const marginX = 14;
    const usableW = w - marginX * 2;
    const cellW = usableW / cols;
    const topPad = 15;
    const groundFloorH = h * (style === 'shop' ? 0.31 : 0.25);
    const upperH = h - topPad - groundFloorH - 6;
    const upperRows = Math.max(1, rows - 1);
    const cellH = upperH / upperRows;

    const glowColors = ['#ffd98a', '#ffbe6b', '#9ae8ff', '#ffe8a8'];
    for (let r = 0; r < upperRows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rand() < 0.58) {
          const ww = cellW * (style === 'modern' ? 0.68 : 0.58);
          const wh = Math.min(cellH * 0.68, 46);
          const wx = marginX + c * cellW + (cellW - ww) * 0.5;
          const wy = topPad + r * cellH + (cellH - wh) * 0.5;
          ctx.fillStyle = glowColors[Math.floor(rand() * glowColors.length)];
          ctx.fillRect(wx, wy, ww, wh);
        }
      }
    }

    // Storefront ground window glows warmly at night!
    const gy = h - groundFloorH - 3;
    ctx.fillStyle = style === 'shop' ? '#ffdd94' : '#e6b872';
    ctx.fillRect(
      marginX + (style === 'shop' ? 0 : 3),
      gy + 6,
      usableW * (style === 'shop' ? 0.62 : 0.52),
      groundFloorH - (style === 'shop' ? 12 : 15),
    );
  });
}

/**
 * Soft radial light-pool texture for streetlamp ground pools & emissive beacons (zero PointLight cost!).
 */
export function createSoftGlowDiscTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'soft_glow_disc_v2',
    128,
    128,
    (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cx);
      grad.addColorStop(0, 'rgba(255, 245, 205, 0.95)');
      grad.addColorStop(0.35, 'rgba(255, 215, 130, 0.55)');
      grad.addColorStop(0.75, 'rgba(255, 185, 95, 0.14)');
      grad.addColorStop(1, 'rgba(255, 180, 90, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    { wrap: THREE.ClampToEdgeWrapping },
  );
}

/**
 * Rooftop helipad "H" decal texture for Downtown's Syndicate Tower.
 */
export function createHelipadTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'helipad_v2',
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#3b4354';
      ctx.fillRect(0, 0, w, h);

      // Outer yellow circle
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, w * 0.38, 0, Math.PI * 2);
      ctx.stroke();

      // Bold white "H"
      ctx.fillStyle = '#f5f7fa';
      ctx.fillRect(w * 0.32, h * 0.28, w * 0.1, h * 0.44);
      ctx.fillRect(w * 0.58, h * 0.28, w * 0.1, h * 0.44);
      ctx.fillRect(w * 0.32, h * 0.45, w * 0.36, h * 0.1);
    },
    { wrap: THREE.ClampToEdgeWrapping },
  );
}

