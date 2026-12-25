import * as THREE from 'three';

export const INK_COLOR = 0x4a3525; // Warm Riviera espresso accent (zero harsh black!)

let cachedGradientMap: THREE.DataTexture | null = null;
const lineMaterialCache = new Map<string, THREE.LineBasicMaterial>();
const outlineMaterialCache = new Map<number, THREE.MeshBasicMaterial>();
const textureCache = new Map<string, THREE.CanvasTexture>();

// Global O(1) shared cel-shaded Fresnel rim-light uniforms (updated cleanly by quality tier & lighting!)
const sharedRimUniforms = {
  uRimStrength: { value: 0.22 },
  uRimColor: { value: new THREE.Color('#fff3d4') },
};

let currentAnisotropy = 4;

export function setWorldRimStrength(strength: number): void {
  sharedRimUniforms.uRimStrength.value = Math.max(0, Math.min(0.6, strength));
}

export function setWorldRimColor(color: THREE.ColorRepresentation): void {
  sharedRimUniforms.uRimColor.value.set(color);
}

export function setWorldTextureAnisotropy(anisotropy: number): void {
  const clamped = Math.max(1, Math.min(8, Math.round(anisotropy)));
  if (clamped === currentAnisotropy) return;
  currentAnisotropy = clamped;
  for (const tex of textureCache.values()) {
    tex.anisotropy = clamped;
    tex.needsUpdate = true;
  }
}

/**
 * Upscaled 5-band warm sunlit cel-shading gradient ramp!
 * Smooth soft-stepped bands give rich painterly gouache / Solar Riviera cel depth
 * without harsh muddy shadow bands or black comic borders.
 */
export function getToonGradientMap(): THREE.DataTexture {
  if (cachedGradientMap) return cachedGradientMap;
  // 16-texel soft-stepped 5-band cel ramp for crisp sunlit cel planes with velvety transitions
  const ramp = [
    144, 146, 150,
    176, 178, 182,
    206, 208, 212,
    232, 236, 238,
    252, 255, 255, 255,
  ];
  const data = new Uint8Array(ramp.length * 4);
  for (let i = 0; i < ramp.length; i++) {
    const v = ramp[i];
    data[i * 4] = v;
    data[i * 4 + 1] = Math.round(v * 0.99);
    data[i * 4 + 2] = Math.round(v * 0.97);
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, ramp.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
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
  /** Disable Fresnel rim light on flat ground planes/roads where rim glow isn't needed */
  noRim?: boolean;
}

/**
 * Upscaled Solar Riviera cel-shaded material:
 * 5-band warm sunlit MeshToonMaterial + lightweight Fresnel sunlit rim lighting
 * (zero harsh black comic outlines, blazing fast mobile GPU shader!).
 */
export function createToonMaterial(
  color: THREE.ColorRepresentation,
  opts: ToonMaterialOptions = {},
): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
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

  if (!opts.noRim) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uRimStrength = sharedRimUniforms.uRimStrength;
      shader.uniforms.uRimColor = sharedRimUniforms.uRimColor;
      shader.fragmentShader =
        `uniform float uRimStrength;\nuniform vec3 uRimColor;\n` +
        shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          `
          vec3 rimN = normalize(vNormal);
          vec3 rimV = normalize(vViewPosition);
          float rimDot = 1.0 - max(dot(rimN, rimV), 0.0);
          float rimBand = smoothstep(0.58, 0.88, rimDot) * uRimStrength;
          gl_FragColor.rgb += uRimColor * rimBand;
          #include <dithering_fragment>
          `,
        );
    };
    mat.customProgramCacheKey = () => 'riviera_cel_rim_v2';
  }

  return mat;
}

/**
 * Satin-glossy painted Riviera coachwork / marble / Riva mahogany material.
 */
export function createGlossyRivieraMaterial(
  color: THREE.ColorRepresentation,
  opts: {
    roughness?: number;
    metalness?: number;
    map?: THREE.Texture | null;
    emissive?: THREE.ColorRepresentation;
    emissiveIntensity?: number;
  } = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.3,
    metalness: opts.metalness ?? 0.2,
    map: opts.map ?? null,
    emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
}

export function getInkLineMaterial(
  color: number = INK_COLOR,
  opacity = 0.16,
): THREE.LineBasicMaterial {
  const key = `${color}_${opacity.toFixed(2)}`;
  let mat = lineMaterialCache.get(key);
  if (!mat) {
    mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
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
      transparent: true,
      opacity: 0,
    });
    outlineMaterialCache.set(color, mat);
  }
  return mat;
}

/**
 * Zero harsh black comic wireframes — kept as clean invisible no-op for API compatibility.
 */
export function addInkEdges(
  _mesh: THREE.Mesh,
  _thresholdAngle = 22,
  _color: number = INK_COLOR,
  _opacity = 0,
): THREE.LineSegments {
  const dummy = new THREE.LineSegments();
  dummy.visible = false;
  return dummy;
}

/**
 * Zero dark inverted-hull comic outlines — kept as clean invisible no-op for API compatibility.
 */
export function addInvertedOutline(
  _mesh: THREE.Mesh,
  _scale: number | [number, number, number] = 1.0,
  _color: number = INK_COLOR,
): THREE.Mesh {
  const dummy = new THREE.Mesh();
  dummy.visible = false;
  return dummy;
}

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
  tex.anisotropy = currentAnisotropy;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/**
 * Sun-bleached warm taupe-gray Italian asphalt (#8b8278) with golden dust & subtle patina.
 */
export function createAsphaltTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('riviera_asphalt_v4', 512, 512, (ctx, w, h) => {
    const rand = seededRng(104729);
    ctx.fillStyle = '#8b8278';
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 48; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 26 + rand() * 76;
      const shade = rand() > 0.5 ? 'rgba(115, 104, 93, 0.16)' : 'rgba(178, 164, 144, 0.15)';
      const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, shade);
      grad.addColorStop(1, 'rgba(139, 130, 120, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      if (x + r > w) ctx.fillRect(x - w - r, y - r, r * 2, r * 2);
      if (y + r > h) ctx.fillRect(x - r, y - h - r, r * 2, r * 2);
    }

    ctx.strokeStyle = 'rgba(78, 69, 60, 0.11)';
    ctx.lineWidth = 11;
    for (let i = 0; i < 7; i++) {
      const x = 40 + rand() * (w - 80);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + (rand() - 0.5) * 18, h * 0.35, x + (rand() - 0.5) * 18, h * 0.7, x, h);
      ctx.stroke();
    }

    for (let i = 0; i < 4200; i++) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.fillStyle = rand() > 0.48 ? 'rgba(244, 230, 206, 0.13)' : 'rgba(68, 58, 48, 0.11)';
      ctx.fillRect(x, y, 1.8, 1.8);
    }
  });
}

/**
 * Upscaled Italian Roman "Sampietrini" fan-arched cobblestone piazza texture!
 * Warm sunlit basalt-taupe & travertine cobblestone setts for all 5 Piazzas & Ponte Vecchio!
 */
export function createCobblestoneTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('roman_cobbles_v4', 512, 512, (ctx, w, h) => {
    const rand = seededRng(314159);
    // Warm sunlit limestone sand mortar bed
    ctx.fillStyle = '#c8b69b';
    ctx.fillRect(0, 0, w, h);

    // Classic Roman interlocking fan/row cobble courses
    const rows = 16;
    const cols = 12;
    const rh = h / rows;
    const cw = w / cols;

    for (let r = 0; r < rows; r++) {
      const archWave = Math.sin((r / rows) * Math.PI * 2) * 5;
      const offX = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const px = c * cw + offX;
        const py = r * rh + Math.sin(((c + 0.5) / cols) * Math.PI * 4) * 3.5;
        const delta = Math.floor((rand() - 0.5) * 28);
        const warmTint = rand() > 0.65 ? 10 : 0;
        const cr = Math.min(218, Math.max(122, 162 + delta + warmTint));
        const cg = Math.min(206, Math.max(114, 151 + delta + Math.round(warmTint * 0.8)));
        const cb = Math.min(188, Math.max(102, 138 + Math.round(delta * 0.85)));

        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        ctx.beginPath();
        ctx.roundRect(px + 2.5, py + 2.2 + archWave * 0.12, cw - 5, rh - 4.4, 5);
        ctx.fill();

        // Sunlit top bevel highlight on each cobble sett
        ctx.fillStyle = 'rgba(255, 248, 232, 0.24)';
        ctx.fillRect(px + 5, py + 3.5 + archWave * 0.12, cw - 10, 3);
      }
    }

    // Fine warm Roman travertine dust grain
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 246, 226, 0.14)' : 'rgba(92, 74, 56, 0.12)';
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }
  });
}

/**
 * Sunlit Mediterranean sandstone / travertine flagstone sidewalks & café plazas (#e6d3b1).
 */
export function createSidewalkTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('riviera_sidewalk_v4', 512, 512, (ctx, w, h) => {
    const rand = seededRng(20391);
    const rows = 8;
    const cols = 6;
    const rowH = h / rows;
    const colW = w / cols;

    ctx.fillStyle = '#e7d5b4';
    ctx.fillRect(0, 0, w, h);

    for (let r = 0; r < rows; r++) {
      const offsetX = r % 2 === 1 ? colW * 0.5 : 0;
      for (let c = -1; c <= cols; c++) {
        const px = c * colW + offsetX;
        const py = r * rowH;
        const delta = Math.floor((rand() - 0.5) * 18);
        const cr = Math.min(248, Math.max(206, 234 + delta));
        const cg = Math.min(234, Math.max(186, 214 + delta));
        const cb = Math.min(204, Math.max(150, 180 + Math.floor(delta * 0.85)));
        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        ctx.fillRect(px + 2, py + 2, colW - 4, rowH - 4);

        ctx.strokeStyle = 'rgba(255, 249, 235, 0.38)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px + 3, py + 3, colW - 6, rowH - 6);

        ctx.strokeStyle = 'rgba(150, 122, 92, 0.52)';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(px + 1, py + 1, colW - 2, rowH - 2);
      }
    }

    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 250, 238, 0.12)' : 'rgba(135, 108, 78, 0.1)';
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }
  });
}

/**
 * Warm Peach-Terracotta & Cream Grand Prix Piazza apex curb texture (#f2a37e / #faf2e3).
 */
export function createRedWhiteCurbTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('riviera_peach_curb_v4', 512, 128, (ctx, w, h) => {
    const rand = seededRng(8842);
    const segs = 8;
    const sw = w / segs;
    for (let i = 0; i < segs; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#f0a27c' : '#faf2e3';
      ctx.fillRect(i * sw, 0, sw, h);
      ctx.fillStyle = 'rgba(116, 82, 58, 0.22)';
      ctx.fillRect(i * sw, 0, 2.5, h);
    }
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = 'rgba(94, 70, 52, 0.1)';
      ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 5, 2);
    }
  });
}

/**
 * Warm Peach Piazza Drift Zone paint strip (~#FFC8A2) with sunlit cream pinstripes
 * and gentle worn tire scuffs — matches the Wave 2 user preference!
 */
export function createDriftPaintTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('riviera_peach_drift_v4', 512, 128, (ctx, w, h) => {
    const rand = seededRng(55109);
    ctx.clearRect(0, 0, w, h);

    // Rich sunlit Warm Peach (#FFC8A2) racing strip
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#f0ae86');
    grad.addColorStop(0.22, '#ffc39b');
    grad.addColorStop(0.5, '#ffd0af');
    grad.addColorStop(0.78, '#ffc39b');
    grad.addColorStop(1, '#edaa80');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 6, w, h - 12);

    // Crisp sunlit ivory pinstripes framing the peach drift ring
    ctx.fillStyle = 'rgba(255, 248, 236, 0.65)';
    ctx.fillRect(0, 9, w, 4);
    ctx.fillRect(0, h - 13, w, 4);

    // Painterly weathered tire wear scuffs revealing cobbles/asphalt beneath
    ctx.globalCompositeOperation = 'destination-out';
    for (let x = 0; x < w; x += 7) {
      ctx.beginPath();
      ctx.arc(x, 4, rand() * 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, h - 4, rand() * 8, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 28; i++) {
      const cx = rand() * w;
      const cy = 18 + rand() * (h - 36);
      const blobs = 2 + Math.floor(rand() * 3);
      for (let b = 0; b < blobs; b++) {
        ctx.beginPath();
        ctx.ellipse(
          cx + (rand() - 0.5) * 24,
          cy + (rand() - 0.5) * 12,
          3 + rand() * 9,
          2 + rand() * 4.5,
          (rand() - 0.5) * 0.7,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  });
}

/**
 * Sparkling Mediterranean turquoise mosaic fountain pool tiles.
 */
export function createTealTileTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('riviera_fountain_tile_v4', 512, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#2ea3b2');
    grad.addColorStop(0.45, '#46beca');
    grad.addColorStop(0.85, '#64d4db');
    grad.addColorStop(1, '#36aebc');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(247, 238, 220, 0.34)';
    ctx.lineWidth = 2.5;
    for (let r = 0; r <= 5; r++) {
      const y = (r / 5) * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(30, 108, 122, 0.25)';
    ctx.lineWidth = 1.8;
    for (let c = 0; c <= 16; c++) {
      const x = (c / 16) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(255, 250, 235, 0.26)';
    ctx.fillRect(0, h * 0.28, w, 12);
  });
}

/**
 * Terracotta Mediterranean barrel-tile roof texture (#c65d3b / #b84f2f / #d6714b).
 */
export function createTerracottaRoofTexture(baseHex = '#c65d3b'): THREE.CanvasTexture {
  return makeCanvasTexture(`terracotta_roof_${baseHex}`, 256, 256, (ctx, w, h) => {
    const rand = seededRng(baseHex.charCodeAt(1) * 199 + 77);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    const cols = 12;
    const rows = 8;
    const cw = w / cols;
    const rh = h / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw;
        const y = r * rh;
        const shift = (rand() - 0.5) * 26;
        const g = ctx.createLinearGradient(x, y, x + cw, y);
        g.addColorStop(0, `rgba(110, 42, 22, ${0.26 + Math.max(0, -shift) * 0.004})`);
        g.addColorStop(0.45, `rgba(248, 174, 126, ${0.25 + Math.max(0, shift) * 0.004})`);
        g.addColorStop(1, 'rgba(95, 36, 18, 0.34)');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, cw, rh);

        ctx.fillStyle = 'rgba(92, 34, 18, 0.36)';
        ctx.fillRect(x, y + rh - 3.5, cw, 3.5);
        ctx.fillStyle = 'rgba(255, 214, 175, 0.22)';
        ctx.fillRect(x + 2, y + 1, cw - 4, 2);
      }
    }
  });
}

/**
 * Florentine polychrome white Carrara marble + dark Prato green-sage geometric inlay
 * for Florence Duomo & Giotto's Campanile!
 */
export function createDuomoMarbleTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('florence_duomo_marble_v4', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f8f2e6';
    ctx.fillRect(0, 0, w, h);

    // Classic horizontal dark Prato green-sage marble bands
    ctx.fillStyle = '#3f5a4c';
    for (let y = 16; y < h; y += 44) {
      ctx.fillRect(0, y, w, 7);
    }

    // Geometric green & pale-rose Florentine marble panel frames
    ctx.strokeStyle = '#3f5a4c';
    ctx.lineWidth = 4;
    for (let x = 14; x < w; x += 64) {
      for (let y = 28; y < h - 18; y += 44) {
        ctx.strokeRect(x, y, 42, 26);
        ctx.fillStyle = 'rgba(214, 146, 134, 0.35)';
        ctx.fillRect(x + 6, y + 6, 30, 14);
      }
    }
  });
}

/**
 * Vibrant yellow-and-turquoise glazed Mediterranean majolica dome tiles for Amalfi Coast!
 */
export function createAmalfiTileDomeTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('amalfi_majolica_v4', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f5cc4c';
    ctx.fillRect(0, 0, w, h);
    const step = 32;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const alt = ((x / step) + (y / step)) % 2 === 0;
        ctx.fillStyle = alt ? '#2ea3b2' : '#f5c842';
        ctx.beginPath();
        ctx.moveTo(x + step * 0.5, y + 2);
        ctx.lineTo(x + step - 2, y + step * 0.5);
        ctx.lineTo(x + step * 0.5, y + step - 2);
        ctx.lineTo(x + 2, y + step * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f8f1e2';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  });
}

/**
 * Sunlit Mediterranean sandstone cut-stone seawall & retaining wall texture.
 */
export function createSeawallTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('riviera_seawall_v4', 512, 256, (ctx, w, h) => {
    const rand = seededRng(4812);
    ctx.fillStyle = '#d8c29d';
    ctx.fillRect(0, 0, w, h);

    const rows = 6;
    const cols = 8;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 1 ? cw * 0.5 : 0;
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off;
        const y = r * rh;
        const d = Math.floor((rand() - 0.5) * 20);
        ctx.fillStyle = `rgb(${216 + d},${194 + d},${158 + Math.floor(d * 0.8)})`;
        ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
        ctx.strokeStyle = 'rgba(128, 102, 72, 0.45)';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x + 1, y + 1, cw - 2, rh - 2);
      }
    }
    ctx.fillStyle = '#efe2c8';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillStyle = 'rgba(116, 88, 60, 0.35)';
    ctx.fillRect(0, 16, w, 5);
  });
}

/**
 * Warm sun-kissed Mediterranean olive-meadow grass texture (#86aa59).
 */
export function createGrassTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('riviera_grass_v4', 512, 512, (ctx, w, h) => {
    const rand = seededRng(77123);
    ctx.fillStyle = '#85a958';
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 88; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = 16 + rand() * 38;
      const ry = 12 + rand() * 26;
      ctx.fillStyle = rand() > 0.48 ? 'rgba(170, 200, 108, 0.42)' : 'rgba(102, 138, 66, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 160; i++) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.fillStyle = rand() > 0.7 ? 'rgba(255, 202, 218, 0.52)' : 'rgba(248, 220, 118, 0.45)';
      ctx.beginPath();
      ctx.arc(x, y, 2 + rand() * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/**
 * Warm Mediterranean golden-cream cove beach sand (#f0dbb0).
 */
export function createSandTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('riviera_sand_v4', 512, 512, (ctx, w, h) => {
    const rand = seededRng(91827);
    ctx.fillStyle = '#f0dbb0';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(218, 186, 132, 0.45)';
    ctx.lineWidth = 5;
    for (let y = 16; y < h; y += 36) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 32) {
        const wy = y + Math.sin((x / w) * Math.PI * 4 + y * 0.1) * 5;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 251, 238, 0.25)' : 'rgba(188, 152, 102, 0.16)';
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }
  });
}

/**
 * Sparkling Mediterranean turquoise Amalfi sea (#2ea3b2 -> #52c4cc).
 */
export function createOceanTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('riviera_ocean_v4', 512, 512, (ctx, w, h) => {
    const rand = seededRng(3319);
    const baseGrad = ctx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0, '#2ea3b2');
    baseGrad.addColorStop(0.5, '#42b8c4');
    baseGrad.addColorStop(1, '#31a9b8');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 32; i++) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(112, 220, 224, 0.34)' : 'rgba(30, 128, 150, 0.3)';
      ctx.beginPath();
      ctx.ellipse(x, y, 42 + rand() * 58, 12 + rand() * 16, (rand() - 0.5) * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(244, 252, 250, 0.72)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 36; i++) {
      const x = rand() * (w - 60);
      const y = rand() * h;
      const len = 22 + rand() * 44;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len * 0.5, y - 5, x + len, y);
      ctx.stroke();
    }
  });
}

/**
 * Deep sparkling Alpine-Cobalt & Turquoise Lake Como & Arno River water texture!
 */
export function createLakeWaterTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('lake_como_water_v4', 512, 512, (ctx, w, h) => {
    const rand = seededRng(5419);
    const baseGrad = ctx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0, '#1e789c');
    baseGrad.addColorStop(0.5, '#2d93b0');
    baseGrad.addColorStop(1, '#2283a4');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 34; i++) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(118, 210, 228, 0.28)' : 'rgba(18, 86, 120, 0.32)';
      ctx.beginPath();
      ctx.ellipse(x, y, 36 + rand() * 54, 10 + rand() * 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(232, 248, 255, 0.58)';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    for (let i = 0; i < 38; i++) {
      const x = rand() * (w - 50);
      const y = rand() * h;
      const len = 18 + rand() * 34;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len * 0.5, y - 3.5, x + len, y);
      ctx.stroke();
    }
  });
}

/**
 * Warm Lake Como sunlit stone lakeside promenade paving.
 */
export function createConcreteTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('lake_promenade_v4', 512, 512, (ctx, w, h) => {
    const rand = seededRng(6623);
    ctx.fillStyle = '#ddd0b7';
    ctx.fillRect(0, 0, w, h);

    const slabs = 6;
    const step = w / slabs;
    for (let x = 0; x < slabs; x++) {
      for (let y = 0; y < slabs; y++) {
        const d = Math.floor((rand() - 0.5) * 16);
        ctx.fillStyle = `rgb(${220 + d},${206 + d},${182 + d})`;
        ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      }
    }

    ctx.strokeStyle = 'rgba(132, 112, 88, 0.38)';
    ctx.lineWidth = 2.5;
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
 * Espresso-and-cream / terracotta-and-cream striped Mediterranean café awning texture!
 */
export function createAwningTexture(stripeHex: string): THREE.CanvasTexture {
  return makeCanvasTexture(`riviera_awning_${stripeHex}`, 256, 256, (ctx, w, h) => {
    const stripes = 8;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? stripeHex : '#f7eedc';
      ctx.fillRect(i * sw, 0, sw, h);
      ctx.fillStyle = 'rgba(74, 53, 37, 0.14)';
      ctx.fillRect(i * sw, 0, 2, h);
    }
    ctx.fillStyle = 'rgba(74, 53, 37, 0.35)';
    ctx.fillRect(0, h - 10, w, 4);
  });
}

export type FacadeStyle = 'townhome' | 'shop' | 'modern' | 'warehouse';

/**
 * Sunlit Italian stucco palazzo & villa facade with louvered shutters, arched doors & trims.
 */
export function createWindowFacadeTexture(
  wallHex: string,
  style: FacadeStyle = 'townhome',
  floors = 3,
): THREE.CanvasTexture {
  const key = `riviera_facade_${wallHex}_${style}_${floors}`;
  return makeCanvasTexture(key, 512, 512, (ctx, w, h) => {
    const seed = wallHex.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 11) + floors * 131;
    const rand = seededRng(seed);

    ctx.fillStyle = wallHex;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 24; i++) {
      const px = rand() * w;
      const py = rand() * h;
      const pr = 28 + rand() * 68;
      const grad = ctx.createRadialGradient(px, py, 2, px, py, pr);
      grad.addColorStop(0, rand() > 0.5 ? 'rgba(255, 248, 232, 0.12)' : 'rgba(155, 112, 74, 0.09)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    }

    ctx.fillStyle = 'rgba(138, 108, 78, 0.22)';
    ctx.fillRect(0, h - 26, w, 26);
    ctx.fillStyle = 'rgba(247, 238, 220, 0.45)';
    ctx.fillRect(0, h - 28, w, 4);

    ctx.fillStyle = '#f5ecd9';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillStyle = 'rgba(110, 78, 52, 0.28)';
    ctx.fillRect(0, 16, w, 5);

    const shutterColors = ['#5d7a64', '#4a6f8a', '#7c6248', '#5c7c73'];
    const shutterHex = shutterColors[seed % shutterColors.length];

    if (style === 'warehouse') {
      // Lakeside Italian Villa Boathouse / Loggia facade
      ctx.strokeStyle = 'rgba(125, 96, 68, 0.16)';
      ctx.lineWidth = 2;
      for (let y = 36; y < h - 30; y += 36) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      const cols = 4;
      const cw = w / cols;
      for (let c = 0; c < cols; c++) {
        drawRivieraWindow(ctx, c * cw + 24, 52, cw - 48, 56, '#436478', shutterHex, true);
      }
      const dw = w * 0.44;
      const dh = h * 0.42;
      const dx = (w - dw) * 0.5;
      const dy = h - dh - 4;
      ctx.fillStyle = '#6f4c34';
      ctx.fillRect(dx, dy, dw, dh);
      ctx.strokeStyle = '#efe2c8';
      ctx.lineWidth = 8;
      ctx.strokeRect(dx - 4, dy - 4, dw + 8, dh + 4);
      ctx.strokeStyle = 'rgba(58, 39, 24, 0.45)';
      ctx.lineWidth = 3;
      for (let x = dx + 20; x < dx + dw; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x, dy);
        ctx.lineTo(x, dy + dh);
        ctx.stroke();
      }
      return;
    }

    const cols = style === 'modern' ? 4 : 3;
    const rows = Math.max(2, Math.min(5, floors));
    const marginX = 34;
    const usableW = w - marginX * 2;
    const cellW = usableW / cols;
    const topPad = 34;
    const groundFloorH = h * (style === 'shop' ? 0.32 : 0.27);
    const upperH = h - topPad - groundFloorH - 14;
    const upperRows = Math.max(1, rows - 1);
    const cellH = upperH / upperRows;

    for (let r = 0; r < upperRows; r++) {
      for (let c = 0; c < cols; c++) {
        const ww = cellW * (style === 'modern' ? 0.54 : 0.44);
        const wh = Math.min(cellH * 0.66, 86);
        const wx = marginX + c * cellW + (cellW - ww) * 0.5;
        const wy = topPad + r * cellH + (cellH - wh) * 0.5;
        const litWarm = rand() < 0.18;
        drawRivieraWindow(ctx, wx, wy, ww, wh, litWarm ? '#e8c47a' : '#4a687c', shutterHex, true);
      }
    }

    const gy = h - groundFloorH - 4;
    if (style === 'shop') {
      drawRivieraWindow(ctx, marginX + 6, gy + 14, usableW * 0.56, groundFloorH - 28, '#415d70', shutterHex, false);
      drawArchedTimberDoor(ctx, marginX + usableW * 0.68, gy + 12, usableW * 0.26, groundFloorH - 12);
    } else {
      drawRivieraWindow(ctx, marginX + 12, gy + 16, usableW * 0.44, groundFloorH - 32, '#436073', shutterHex, true);
      drawArchedTimberDoor(ctx, marginX + usableW * 0.64, gy + 12, usableW * 0.26, groundFloorH - 12);
    }
  });
}

function drawArchedTimberDoor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const r = w * 0.5;
  ctx.fillStyle = '#f5ecd9';
  ctx.beginPath();
  ctx.arc(x + r, y + r, r + 7, Math.PI, 0);
  ctx.lineTo(x + w + 7, y + h);
  ctx.lineTo(x - 7, y + h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#734b30';
  ctx.beginPath();
  ctx.arc(x + r, y + r, r, Math.PI, 0);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#4a3120';
  ctx.lineWidth = 3;
  ctx.strokeRect(x + 10, y + r + 8, w - 20, h - r - 16);
}

function drawRivieraWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  glassHex: string,
  shutterHex: string,
  withShutters: boolean,
): void {
  if (withShutters) {
    const sw = Math.max(14, w * 0.34);
    for (const sx of [x - sw - 4, x + w + 4]) {
      ctx.fillStyle = shutterHex;
      ctx.fillRect(sx, y - 2, sw, h + 4);
      ctx.strokeStyle = 'rgba(54, 42, 30, 0.38)';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx, y - 2, sw, h + 4);
      ctx.strokeStyle = 'rgba(42, 34, 26, 0.25)';
      ctx.lineWidth = 1.5;
      for (let ly = y + 8; ly < y + h - 4; ly += 9) {
        ctx.beginPath();
        ctx.moveTo(sx + 3, ly);
        ctx.lineTo(sx + sw - 3, ly);
        ctx.stroke();
      }
    }
  }

  ctx.fillStyle = '#f5ecd9';
  ctx.fillRect(x - 5, y - 5, w + 10, h + 10);
  ctx.fillStyle = '#c86848';
  ctx.fillRect(x - 8, y + h + 4, w + 16, 7);

  ctx.fillStyle = glassHex;
  ctx.fillRect(x, y, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 246, 224, 0.22)';
  ctx.beginPath();
  ctx.moveTo(x - 6, y + h * 0.65);
  ctx.lineTo(x + w * 0.55, y - 6);
  ctx.lineTo(x + w * 0.8, y - 6);
  ctx.lineTo(x + w * 0.16, y + h + 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#f2e8d4';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.5);
  ctx.lineTo(x + w, y + h * 0.5);
  ctx.moveTo(x + w * 0.5, y);
  ctx.lineTo(x + w * 0.5, y + h);
  ctx.stroke();
}

export function createContainerTexture(baseHex: string, code = 'LC-04'): THREE.CanvasTexture {
  return makeCanvasTexture(`riviera_container_${baseHex}_${code}`, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    for (let x = 10; x < w - 10; x += 14) {
      ctx.fillStyle = 'rgba(255, 248, 232, 0.16)';
      ctx.fillRect(x, 14, 5, h - 28);
      ctx.fillStyle = 'rgba(72, 48, 32, 0.16)';
      ctx.fillRect(x + 5, 14, 4, h - 28);
    }
    ctx.strokeStyle = 'rgba(82, 56, 38, 0.35)';
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = 'rgba(250, 243, 226, 0.86)';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(code, 26, 56);
    ctx.fillRect(26, 66, 72, 4);
  });
}

export function createRoadArrowTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'riviera_road_arrow_v4',
    256,
    512,
    (ctx, w, h) => {
      const rand = seededRng(4112);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#f4ebd9';

      ctx.fillRect(w * 0.42, h * 0.34, w * 0.16, h * 0.56);
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.08);
      ctx.lineTo(w * 0.84, h * 0.4);
      ctx.lineTo(w * 0.16, h * 0.4);
      ctx.closePath();
      ctx.fill();

      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 60; i++) {
        ctx.beginPath();
        ctx.ellipse(
          w * 0.2 + rand() * w * 0.6,
          h * 0.1 + rand() * h * 0.8,
          2 + rand() * 7,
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

export function createCrateTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('riviera_crate_v4', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#cfa063';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#946838';
    ctx.lineWidth = 2.5;
    for (let y = 24; y < h; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#dfb272';
    ctx.beginPath();
    ctx.moveTo(10, 22);
    ctx.lineTo(22, 10);
    ctx.lineTo(w - 10, h - 22);
    ctx.lineTo(w - 22, h - 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#b88649';
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.strokeStyle = 'rgba(74, 53, 37, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  });
}

export function createHayBaleTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('riviera_hay_bale_v4', 256, 128, (ctx, w, h) => {
    const rand = seededRng(54321);
    ctx.fillStyle = '#dfb85f';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 10 + rand() * 24;
      ctx.strokeStyle =
        rand() > 0.5 ? 'rgba(248, 225, 146, 0.65)' : 'rgba(176, 134, 56, 0.52)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y + (rand() - 0.5) * 7);
      ctx.stroke();
    }
    ctx.fillStyle = '#6f4e32';
    ctx.fillRect(w * 0.24, 0, 7, h);
    ctx.fillRect(w * 0.72, 0, 7, h);
    ctx.fillStyle = 'rgba(247, 232, 195, 0.35)';
    ctx.fillRect(w * 0.24 + 2, 0, 2, h);
    ctx.fillRect(w * 0.72 + 2, 0, 2, h);
  });
}

export function createHazardStripeTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('riviera_gp_stripe_v4', 256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#ffc8a2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#5a3d2b';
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

export function createJumpRampDeckTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'riviera_ramp_deck_v4',
    256,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#5e534a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(247, 238, 220, 0.08)';
      for (let y = 0; y < h; y += 22) {
        ctx.fillRect(28, y, w - 56, 8);
      }

      const railW = 30;
      const stripeH = 38;
      for (const rx of [0, w - railW]) {
        for (let y = 0, idx = 0; y < h; y += stripeH, idx++) {
          ctx.fillStyle = idx % 2 === 0 ? '#f0a27c' : '#faf2e3';
          ctx.fillRect(rx, y, railW, stripeH);
        }
        ctx.strokeStyle = 'rgba(74, 53, 37, 0.45)';
        ctx.lineWidth = 3;
        ctx.strokeRect(rx, 0, railW, h);
      }

      const chevYs = [h * 0.76, h * 0.5, h * 0.24];
      for (let i = 0; i < chevYs.length; i++) {
        const cy = chevYs[i];
        ctx.fillStyle = i === 2 ? '#52c4cc' : '#f5c249';
        ctx.strokeStyle = '#4a3525';
        ctx.lineWidth = 4;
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

      ctx.fillStyle = '#f5c249';
      ctx.fillRect(railW, 0, w - railW * 2, 20);
      ctx.fillStyle = '#4a3525';
      ctx.fillRect(railW, 20, w - railW * 2, 4);
    },
    { wrap: THREE.ClampToEdgeWrapping },
  );
}

export function createRampApproachChevronTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'riviera_approach_chevron_v4',
    256,
    512,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const ys = [h * 0.78, h * 0.5, h * 0.22];
      for (let i = 0; i < ys.length; i++) {
        const cy = ys[i];
        ctx.fillStyle = i === 2 ? 'rgba(82, 196, 204, 0.92)' : 'rgba(255, 200, 162, 0.94)';
        ctx.strokeStyle = 'rgba(74, 53, 37, 0.6)';
        ctx.lineWidth = 5;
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

export function createNightWindowGlowMap(
  style: FacadeStyle = 'townhome',
  floors = 3,
): THREE.CanvasTexture {
  const key = `riviera_night_glow_${style}_${floors}`;
  return makeCanvasTexture(key, 256, 256, (ctx, w, h) => {
    const rand = seededRng(style.length * 911 + floors * 353);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    if (style === 'warehouse') {
      const cols = 4;
      const cw = w / cols;
      for (let c = 0; c < cols; c++) {
        if (rand() < 0.7) {
          ctx.fillStyle = '#ffda8e';
          ctx.fillRect(c * cw + 12, 26, cw - 24, 28);
        }
      }
      return;
    }

    const cols = style === 'modern' ? 4 : 3;
    const rows = Math.max(2, Math.min(5, floors));
    const marginX = 17;
    const usableW = w - marginX * 2;
    const cellW = usableW / cols;
    const topPad = 17;
    const groundFloorH = h * (style === 'shop' ? 0.32 : 0.27);
    const upperH = h - topPad - groundFloorH - 7;
    const upperRows = Math.max(1, rows - 1);
    const cellH = upperH / upperRows;

    const glowColors = ['#ffdc92', '#ffc770', '#ffe9b2', '#ffb868'];
    for (let r = 0; r < upperRows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rand() < 0.62) {
          const ww = cellW * (style === 'modern' ? 0.54 : 0.44);
          const wh = Math.min(cellH * 0.66, 43);
          const wx = marginX + c * cellW + (cellW - ww) * 0.5;
          const wy = topPad + r * cellH + (cellH - wh) * 0.5;
          ctx.fillStyle = glowColors[Math.floor(rand() * glowColors.length)];
          ctx.fillRect(wx, wy, ww, wh);
        }
      }
    }

    const gy = h - groundFloorH - 2;
    ctx.fillStyle = style === 'shop' ? '#ffdf96' : '#e8bd74';
    ctx.fillRect(
      marginX + (style === 'shop' ? 3 : 6),
      gy + 7,
      usableW * (style === 'shop' ? 0.56 : 0.44),
      groundFloorH - 15,
    );
  });
}

export function createSoftGlowDiscTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'riviera_glow_disc_v4',
    128,
    128,
    (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cx);
      grad.addColorStop(0, 'rgba(255, 240, 195, 0.95)');
      grad.addColorStop(0.35, 'rgba(255, 210, 125, 0.55)');
      grad.addColorStop(0.75, 'rgba(245, 178, 92, 0.14)');
      grad.addColorStop(1, 'rgba(245, 175, 90, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    { wrap: THREE.ClampToEdgeWrapping },
  );
}

export function createClockfaceTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'riviera_clockface_v4',
    256,
    256,
    (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const r = w * 0.44;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#fbf4e2';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e0a028';
      ctx.lineWidth = 14;
      ctx.stroke();
      ctx.strokeStyle = '#4a3525';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const inner = i % 3 === 0 ? r * 0.68 : r * 0.77;
        ctx.lineWidth = i % 3 === 0 ? 7 : 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a) * (r * 0.9), cy + Math.sin(a) * (r * 0.9));
        ctx.stroke();
      }
      ctx.strokeStyle = '#3a2718';
      ctx.lineCap = 'round';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx - r * 0.42, cy - r * 0.24);
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + r * 0.54, cy - r * 0.32);
      ctx.stroke();
      ctx.fillStyle = '#e0a028';
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
    },
    { wrap: THREE.ClampToEdgeWrapping },
  );
}

export function createHelipadTexture(): THREE.CanvasTexture {
  return createClockfaceTexture();
}

export function createTravertineFacadeTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('trevi_travertine_v4', 512, 512, (ctx, w, h) => {
    const rand = seededRng(7919);
    ctx.fillStyle = '#f3e7cf';
    ctx.fillRect(0, 0, w, h);
    const rows = 10;
    const cols = 6;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 1 ? cw * 0.5 : 0;
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off;
        const y = r * rh;
        const d = Math.floor((rand() - 0.5) * 14);
        ctx.fillStyle = `rgb(${242 + d},${229 + d},${205 + Math.floor(d * 0.8)})`;
        ctx.fillRect(x + 1.5, y + 1.5, cw - 3, rh - 3);
        ctx.strokeStyle = 'rgba(156, 130, 98, 0.28)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x + 1, y + 1, cw - 2, rh - 2);
      }
    }
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 252, 242, 0.2)' : 'rgba(165, 138, 102, 0.14)';
      ctx.fillRect(rand() * w, rand() * h, 6 + rand() * 14, 1.5);
    }
  });
}

export function createTreviWaterTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('trevi_pool_water_v4', 512, 512, (ctx, w, h) => {
    const rand = seededRng(1733);
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 24, w * 0.5, h * 0.5, w * 0.55);
    grad.addColorStop(0, '#6ce6ec');
    grad.addColorStop(0.45, '#3ec7d1');
    grad.addColorStop(1, '#26a8b5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 64; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = 16 + rand() * 44;
      const ry = 10 + rand() * 24;
      ctx.strokeStyle = 'rgba(225, 254, 255, 0.34)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 10 + rand() * 22, 3 + rand() * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function createWaterfallTexture(): THREE.CanvasTexture {
  return makeCanvasTexture('trevi_waterfall_v4', 128, 256, (ctx, w, h) => {
    const rand = seededRng(9907);
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(92, 224, 230, 0.72)');
    grad.addColorStop(0.5, 'rgba(205, 250, 252, 0.92)');
    grad.addColorStop(1, 'rgba(92, 224, 230, 0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 52; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const sw = 2 + rand() * 6;
      const sh = 24 + rand() * 64;
      ctx.fillStyle = rand() > 0.35 ? 'rgba(255, 255, 255, 0.78)' : 'rgba(66, 206, 218, 0.55)';
      ctx.fillRect(x, y, sw, sh);
      if (y + sh > h) ctx.fillRect(x, y - h, sw, sh);
    }
  });
}

export function createTreviInscriptionTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'trevi_tablet_v4',
    512,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#efe1c6';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c9b18a';
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.strokeStyle = '#d9a434';
      ctx.lineWidth = 3;
      ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.fillStyle = '#5c422c';
      ctx.font = 'bold 46px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FONTANA DI TREVI', w * 0.5, h * 0.52);
    },
    { wrap: THREE.ClampToEdgeWrapping },
  );
}
