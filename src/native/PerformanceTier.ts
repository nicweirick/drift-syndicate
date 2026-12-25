import {
  type DeviceViewportClass,
  type NativePlatform,
  getDeviceViewportClass,
  getNativePlatform,
  isNativeApp,
} from './CapacitorBridge';

export type QualityTierSetting = 'auto' | 'low' | 'medium' | 'high';
export type ResolvedQualityTier = 'low' | 'medium' | 'high';

export interface DeviceHardwareProfile {
  viewportClass: DeviceViewportClass;
  devicePixelRatio: number;
  hardwareConcurrency: number;
  deviceMemoryGb: number | null;
  gpuRenderer: string;
  isNative: boolean;
  platform: NativePlatform;
  isSoftwareRenderer: boolean;
}

export interface QualityPerfTarget {
  targetFps: 60;
  maxFrameMs: number;
  maxDrawCalls: number;
  maxTriangles: number;
  maxTextures: number;
}

export interface QualityBudget {
  tier: ResolvedQualityTier;
  label: string;
  /** Cap for renderer.setPixelRatio(Math.min(dpr, maxPixelRatio)). */
  maxPixelRatio: number;
  /** Whether WebGL antialiasing should be enabled at renderer creation. */
  antialias: boolean;
  /** Whether real-time directional sun shadows are enabled. */
  shadowsEnabled: boolean;
  /** Directional sun shadow map resolution (0 when disabled). */
  shadowMapSize: 0 | 512 | 1024 | 2048;
  /** Orthographic half-extent for directional shadow frustum around the car. */
  shadowHalfExtent: number;
  /** Whether cel-shaded rim lighting / secondary sunlit accent light is enabled. */
  rimLightEnabled: boolean;
  /** Cel rim-light shader intensity (0 = off on low, 0.35 = balanced, 0.55 = full upscale). */
  rimLightStrength: number;
  /** Whether decorative world props cast dynamic shadows (disabled on low/medium for 60fps mobile). */
  propCastShadow: boolean;
  /** Procedural world texture anisotropy cap (1 on low, 2 on medium, 4 on high). */
  textureAnisotropy: 1 | 2 | 4;
  /** Number of cel-shading toon gradient bands (3 = crisp mobile, 4 = balanced, 5 = rich upscale). */
  toonBands: 3 | 4 | 5;
  /** Density scale (0..1) for decorative world props, blossom canopies, and cobble layers. */
  propDensity: number;
  /** Procedural world canvas texture scale (0.5 = 256px, 0.75 = 384px, 1.0 = 512px). */
  textureScale: 0.5 | 0.75 | 1.0;
  /** Maximum floating blossom petals rendered around piazzas. */
  maxPetals: number;
  /** Maximum active ambient traffic vehicles. */
  maxTrafficVehicles: number;
  /** Maximum pooled tire smoke puffs. */
  maxSmokePuffs: number;
  /** Multiplier for scene fog far distance (tighter fog on low tier cuts overdraw). */
  fogDistanceScale: number;
  /** Frame-time, draw-call, triangle, and texture ceilings for 60fps compliance. */
  perfTarget: QualityPerfTarget;
}

export interface AdaptiveQualityStats {
  setting: QualityTierSetting;
  activeTier: ResolvedQualityTier;
  autoDetectedTier: ResolvedQualityTier;
  avgFps: number;
  avgFrameMs: number;
  p95FrameMs: number;
  downgraded: boolean;
  samples: number;
}

/** Structural renderer interface compatible with THREE.WebGLRenderer without importing Three.js. */
export interface QualityTargetRenderer {
  setPixelRatio(value: number): void;
  shadowMap: {
    enabled: boolean;
    needsUpdate: boolean;
  };
}

/** Structural directional light interface compatible with THREE.DirectionalLight. */
export interface QualityTargetSunLight {
  castShadow: boolean;
  shadow: {
    mapSize: {
      width: number;
      height: number;
      set(width: number, height: number): unknown;
    };
    map?: { dispose(): void } | null;
    camera: {
      left: number;
      right: number;
      top: number;
      bottom: number;
      updateProjectionMatrix(): void;
    };
  };
}

export const QUALITY_BUDGETS: Record<ResolvedQualityTier, QualityBudget> = {
  low: {
    tier: 'low',
    label: 'Low (Battery / 60fps)',
    maxPixelRatio: 1.0,
    antialias: false,
    shadowsEnabled: false,
    shadowMapSize: 0,
    shadowHalfExtent: 0,
    rimLightEnabled: false,
    rimLightStrength: 0,
    propCastShadow: false,
    textureAnisotropy: 1,
    toonBands: 3,
    propDensity: 0.55,
    textureScale: 0.5,
    maxPetals: 0,
    maxTrafficVehicles: 8,
    maxSmokePuffs: 64,
    fogDistanceScale: 0.78,
    perfTarget: {
      targetFps: 60,
      maxFrameMs: 16.67,
      maxDrawCalls: 95,
      maxTriangles: 65_000,
      maxTextures: 24,
    },
  },
  medium: {
    tier: 'medium',
    label: 'Medium (Balanced)',
    maxPixelRatio: 1.5,
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    shadowHalfExtent: 64,
    rimLightEnabled: true,
    rimLightStrength: 0.35,
    propCastShadow: false,
    textureAnisotropy: 2,
    toonBands: 4,
    propDensity: 0.8,
    textureScale: 0.75,
    maxPetals: 45,
    maxTrafficVehicles: 12,
    maxSmokePuffs: 112,
    fogDistanceScale: 0.92,
    perfTarget: {
      targetFps: 60,
      maxFrameMs: 16.67,
      maxDrawCalls: 145,
      maxTriangles: 120_000,
      maxTextures: 36,
    },
  },
  high: {
    tier: 'high',
    label: 'High (Riviera Upscale)',
    maxPixelRatio: 2.0,
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    shadowHalfExtent: 82,
    rimLightEnabled: true,
    rimLightStrength: 0.55,
    propCastShadow: true,
    textureAnisotropy: 4,
    toonBands: 5,
    propDensity: 1.0,
    textureScale: 1.0,
    maxPetals: 90,
    maxTrafficVehicles: 16,
    maxSmokePuffs: 160,
    fogDistanceScale: 1.0,
    perfTarget: {
      targetFps: 60,
      maxFrameMs: 16.67,
      maxDrawCalls: 220,
      maxTriangles: 220_000,
      maxTextures: 48,
    },
  },
};

const TIER_ORDER: readonly ResolvedQualityTier[] = ['low', 'medium', 'high'];

const SOFTWARE_GPU_RE =
  /swiftshader|llvmpipe|softpipe|basic render driver|mesa offscreen|subzero|virtualbox|vmware/i;
const LOW_MOBILE_GPU_RE =
  /adreno\s*\(tm\)\s*[345]\d\d|mali-(?:400|450|t[678]\d\d|g31|g51|g52|g57)\b|powervr\s+(?:ge8|rogue\s+ge8|sgx)|img8\d\d\d|tegra/i;
const MID_MOBILE_GPU_RE =
  /adreno\s*\(tm\)\s*(?:6\d\d|7[012]\d)|mali-(?:g68|g76|g77|g78|g610|g615)\b|powervr\s+(?:bxm|bxs|gm9)|xclipse\s*920/i;
const FLAGSHIP_MOBILE_GPU_RE =
  /adreno\s*\(tm\)\s*(?:7[3-9]\d|8\d\d)|immortalis-g(?:71[5-9]|72\d|9\d\d)|mali-g(?:715|720|925)\b|xclipse\s*9[3-9]\d|apple\s+m[1-9]/i;
const APPLE_MOBILE_GPU_RE = /apple\s+gpu|apple\s+a1[0-9]/i;
const APPLE_OLDER_A_SERIES_RE = /apple\s+a(?:9|10|11|12|13)\b/i;
const LOW_DESKTOP_GPU_RE = /intel.*(?:hd graphics [2345]\d\d\d|uhd graphics 600|gma)/i;

let cachedGpuRenderer: string | null = null;
let cachedAutoTier: ResolvedQualityTier | null = null;

/**
 * Safely reads the unmasked WebGL renderer string from an existing WebGL context
 * (preferred so no extra context is allocated) or a short-lived fallback probe.
 */
export function probeGpuRenderer(
  existingGl?: WebGLRenderingContext | WebGL2RenderingContext | null
): string {
  if (cachedGpuRenderer !== null && !existingGl) {
    return cachedGpuRenderer;
  }

  try {
    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = existingGl ?? null;
    let tempCanvas: HTMLCanvasElement | null = null;

    if (!gl && typeof document !== 'undefined') {
      tempCanvas = document.createElement('canvas');
      tempCanvas.width = 1;
      tempCanvas.height = 1;
      gl =
        (tempCanvas.getContext('webgl2', {
          failIfMajorPerformanceCaveat: false,
        }) as WebGL2RenderingContext | null) ||
        (tempCanvas.getContext('webgl', {
          failIfMajorPerformanceCaveat: false,
        }) as WebGLRenderingContext | null);
    }

    if (!gl) {
      cachedGpuRenderer = '';
      return '';
    }

    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const raw = debugInfo
      ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
    const result = typeof raw === 'string' ? raw : '';

    if (tempCanvas) {
      try {
        const loseCtx = gl.getExtension('WEBGL_lose_context');
        loseCtx?.loseContext();
      } catch {
        // Ignore cleanup failure.
      }
    }

    cachedGpuRenderer = result;
    return result;
  } catch {
    return '';
  }
}

/**
 * Collects the current runtime device hardware profile safely (browser & SSR safe).
 */
export function getDeviceHardwareProfile(
  existingGl?: WebGLRenderingContext | WebGL2RenderingContext | null
): DeviceHardwareProfile {
  const viewportClass = getDeviceViewportClass();
  const isNative = isNativeApp();
  const platform = getNativePlatform();

  let devicePixelRatio = 1;
  let hardwareConcurrency = 4;
  let deviceMemoryGb: number | null = null;

  try {
    if (typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)) {
      devicePixelRatio = Math.max(1, window.devicePixelRatio);
    }
    if (typeof navigator !== 'undefined') {
      if (Number.isFinite(navigator.hardwareConcurrency) && navigator.hardwareConcurrency > 0) {
        hardwareConcurrency = navigator.hardwareConcurrency;
      }
      const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
      if (typeof mem === 'number' && Number.isFinite(mem) && mem > 0) {
        deviceMemoryGb = mem;
      }
    }
  } catch {
    // Use safe defaults.
  }

  const gpuRenderer = probeGpuRenderer(existingGl);
  const isSoftwareRenderer = SOFTWARE_GPU_RE.test(gpuRenderer);

  return {
    viewportClass,
    devicePixelRatio,
    hardwareConcurrency,
    deviceMemoryGb,
    gpuRenderer,
    isNative,
    platform,
    isSoftwareRenderer,
  };
}

export interface HardwareClassification {
  tier: ResolvedQualityTier;
  /**
   * False when the GPU string is masked/unknown (e.g. iOS Safari's generic "Apple GPU"
   * or an unrecognized Android GPU), so the AdaptiveQualityController may probe one tier
   * higher once if sustained 60fps headroom is observed.
   */
  confident: boolean;
}

/**
 * Pure heuristic classifying a hardware profile into 'low' | 'medium' | 'high'
 * (plus a confidence flag) targeting a sustained 60fps across iPhones, mid-range
 * Android phones, and foldables.
 */
export function classifyHardwareProfileDetailed(
  profile: DeviceHardwareProfile
): HardwareClassification {
  const {
    viewportClass,
    devicePixelRatio,
    hardwareConcurrency,
    deviceMemoryGb,
    gpuRenderer,
    isSoftwareRenderer,
  } = profile;

  const isMobileLike = viewportClass !== 'desktop';
  const isAppleMobile = APPLE_MOBILE_GPU_RE.test(gpuRenderer);

  // 1. Software / budget GPUs or severe memory/CPU constraints -> Low
  if (isSoftwareRenderer || LOW_MOBILE_GPU_RE.test(gpuRenderer)) {
    return { tier: 'low', confident: true };
  }
  if (deviceMemoryGb !== null && deviceMemoryGb <= 3) {
    return { tier: 'low', confident: true };
  }
  if (isMobileLike && hardwareConcurrency > 0 && hardwareConcurrency <= 4 && !isAppleMobile) {
    return { tier: 'low', confident: false };
  }

  // 2. Desktop GPUs
  if (!isMobileLike) {
    if (LOW_DESKTOP_GPU_RE.test(gpuRenderer)) {
      return { tier: 'medium', confident: true };
    }
    if (deviceMemoryGb !== null && deviceMemoryGb <= 4 && hardwareConcurrency <= 4) {
      return { tier: 'medium', confident: false };
    }
    return { tier: 'high', confident: true };
  }

  // 3. Explicit mid-range Android GPUs -> Medium
  if (MID_MOBILE_GPU_RE.test(gpuRenderer)) {
    return { tier: 'medium', confident: true };
  }

  // 4. Flagship mobile GPUs (Adreno 730+/8xx, Immortalis-G715+, Xclipse 930+, Apple M-series)
  if (FLAGSHIP_MOBILE_GPU_RE.test(gpuRenderer)) {
    if (deviceMemoryGb !== null && deviceMemoryGb <= 4) {
      return { tier: 'medium', confident: true };
    }
    // Foldables push ~2x viewport pixels; keep flagship foldables on High only if >= 8GB RAM.
    if (viewportClass === 'foldable-square' && deviceMemoryGb !== null && deviceMemoryGb < 8) {
      return { tier: 'medium', confident: false };
    }
    return { tier: 'high', confident: true };
  }

  // 5. Apple iPhone / iPad GPUs (Safari usually masks the exact chip as "Apple GPU")
  if (isAppleMobile) {
    if (APPLE_OLDER_A_SERIES_RE.test(gpuRenderer)) {
      return { tier: 'medium', confident: true };
    }
    // Modern iPhones (A14+/6+ cores, DPR >= 2) handle High (capped at DPR 2.0) smoothly at 60fps;
    // when core count is masked/low, start on Medium and let the adaptive probe try High.
    if (hardwareConcurrency >= 6 && devicePixelRatio >= 2 && viewportClass !== 'foldable-square') {
      return { tier: 'high', confident: false };
    }
    return { tier: 'medium', confident: false };
  }

  // 6. Foldables & unknown mobile devices default conservatively to Medium
  if (viewportClass === 'foldable-square') {
    return { tier: 'medium', confident: false };
  }
  if (deviceMemoryGb !== null && deviceMemoryGb >= 8 && hardwareConcurrency >= 8) {
    return { tier: 'high', confident: false };
  }
  return { tier: 'medium', confident: false };
}

/**
 * Pure heuristic classifying a hardware profile into 'low' | 'medium' | 'high'.
 */
export function classifyHardwareProfile(profile: DeviceHardwareProfile): ResolvedQualityTier {
  return classifyHardwareProfileDetailed(profile).tier;
}

let cachedAutoClassification: HardwareClassification | null = null;

/**
 * Auto-detects the recommended quality tier + confidence for the current device
 * (cached unless an explicit override profile or WebGL context is supplied).
 */
export function detectAutoQualityDetailed(
  overrideProfile?: Partial<DeviceHardwareProfile>,
  existingGl?: WebGLRenderingContext | WebGL2RenderingContext | null
): HardwareClassification {
  if (overrideProfile) {
    const base = getDeviceHardwareProfile(existingGl);
    const merged: DeviceHardwareProfile = {
      ...base,
      ...overrideProfile,
      isSoftwareRenderer:
        overrideProfile.isSoftwareRenderer ??
        SOFTWARE_GPU_RE.test(overrideProfile.gpuRenderer ?? base.gpuRenderer),
    };
    return classifyHardwareProfileDetailed(merged);
  }

  if (cachedAutoClassification !== null && !existingGl) {
    return cachedAutoClassification;
  }

  const result = classifyHardwareProfileDetailed(getDeviceHardwareProfile(existingGl));
  cachedAutoClassification = result;
  cachedAutoTier = result.tier;
  return result;
}

/**
 * Auto-detects the recommended quality tier for the current device (cached unless
 * an explicit override profile or WebGL context is supplied).
 */
export function detectAutoQualityTier(
  overrideProfile?: Partial<DeviceHardwareProfile>,
  existingGl?: WebGLRenderingContext | WebGL2RenderingContext | null
): ResolvedQualityTier {
  if (!overrideProfile && !existingGl && cachedAutoTier !== null) {
    return cachedAutoTier;
  }
  return detectAutoQualityDetailed(overrideProfile, existingGl).tier;
}

const QUALITY_SETTING_STORAGE_KEY = 'drift_syndicate_quality_v1';
const VALID_QUALITY_SETTINGS = new Set<QualityTierSetting>(['auto', 'low', 'medium', 'high']);

/**
 * Loads the persisted graphics quality setting (defaults to 'auto'). Stored under its own
 * localStorage key so it never collides with SaveData / GameSettings migrations.
 */
export function loadQualitySetting(): QualityTierSetting {
  try {
    if (typeof localStorage === 'undefined') {
      return 'auto';
    }
    const raw = localStorage.getItem(QUALITY_SETTING_STORAGE_KEY);
    return raw && VALID_QUALITY_SETTINGS.has(raw as QualityTierSetting)
      ? (raw as QualityTierSetting)
      : 'auto';
  } catch {
    return 'auto';
  }
}

/**
 * Persists the graphics quality setting ('auto' | 'low' | 'medium' | 'high').
 */
export function saveQualitySetting(setting: QualityTierSetting): void {
  try {
    if (typeof localStorage === 'undefined' || !VALID_QUALITY_SETTINGS.has(setting)) {
      return;
    }
    localStorage.setItem(QUALITY_SETTING_STORAGE_KEY, setting);
  } catch {
    // Ignore private-mode / quota errors.
  }
}

/**
 * Resolves a user setting ('auto' | 'low' | 'medium' | 'high') into a concrete tier.
 */
export function resolveQualityTier(
  setting: QualityTierSetting = 'auto',
  adaptiveCeiling?: ResolvedQualityTier,
  existingGl?: WebGLRenderingContext | WebGL2RenderingContext | null
): ResolvedQualityTier {
  if (setting === 'low' || setting === 'medium' || setting === 'high') {
    return setting;
  }
  const detected = detectAutoQualityTier(undefined, existingGl);
  if (!adaptiveCeiling) {
    return detected;
  }
  const detectedIdx = TIER_ORDER.indexOf(detected);
  const ceilingIdx = TIER_ORDER.indexOf(adaptiveCeiling);
  return TIER_ORDER[Math.min(detectedIdx, ceilingIdx)];
}

/**
 * Returns the full QualityBudget for a setting (or concrete tier).
 */
export function getQualityBudget(
  setting: QualityTierSetting = 'auto',
  adaptiveCeiling?: ResolvedQualityTier,
  existingGl?: WebGLRenderingContext | WebGL2RenderingContext | null
): QualityBudget {
  return QUALITY_BUDGETS[resolveQualityTier(setting, adaptiveCeiling, existingGl)];
}

/**
 * Applies a QualityBudget's DPR and shadow settings cleanly to a Three.js renderer + sun light.
 */
export function applyQualityBudgetToRenderer(
  renderer: QualityTargetRenderer,
  sunLight: QualityTargetSunLight | null,
  budget: QualityBudget
): void {
  try {
    const rawDpr =
      typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
        ? window.devicePixelRatio
        : 1;
    renderer.setPixelRatio(Math.min(Math.max(1, rawDpr), budget.maxPixelRatio));
    renderer.shadowMap.enabled = budget.shadowsEnabled;
    renderer.shadowMap.needsUpdate = true;

    if (sunLight) {
      sunLight.castShadow = budget.shadowsEnabled;
      if (budget.shadowsEnabled && budget.shadowMapSize > 0) {
        if (
          sunLight.shadow.mapSize.width !== budget.shadowMapSize ||
          sunLight.shadow.mapSize.height !== budget.shadowMapSize
        ) {
          sunLight.shadow.mapSize.set(budget.shadowMapSize, budget.shadowMapSize);
          if (sunLight.shadow.map) {
            sunLight.shadow.map.dispose();
            sunLight.shadow.map = null;
          }
        }
        const half = budget.shadowHalfExtent;
        sunLight.shadow.camera.left = -half;
        sunLight.shadow.camera.right = half;
        sunLight.shadow.camera.top = half;
        sunLight.shadow.camera.bottom = -half;
        sunLight.shadow.camera.updateProjectionMatrix();
      }
    }
  } catch {
    // Never crash render setup on restricted WebGL implementations.
  }
}

/**
 * Checks whether a live frame's Three.js `renderer.info` stays within the active tier's budget.
 */
export function evaluatePerfBudgetCompliance(
  budget: QualityBudget,
  metrics: { calls: number; triangles: number; textures: number; avgFps?: number }
): {
  withinBudget: boolean;
  violations: string[];
} {
  const violations: string[] = [];
  const t = budget.perfTarget;
  if (metrics.calls > t.maxDrawCalls) {
    violations.push(`drawCalls ${metrics.calls} > ${t.maxDrawCalls}`);
  }
  if (metrics.triangles > t.maxTriangles) {
    violations.push(`triangles ${metrics.triangles} > ${t.maxTriangles}`);
  }
  if (metrics.textures > t.maxTextures) {
    violations.push(`textures ${metrics.textures} > ${t.maxTextures}`);
  }
  if (typeof metrics.avgFps === 'number' && metrics.avgFps < 55) {
    violations.push(`avgFps ${metrics.avgFps.toFixed(1)} < 55`);
  }
  return { withinBudget: violations.length === 0, violations };
}

/**
 * Zero-allocation rolling frame-time controller for GameEngine's RAF loop.
 * - When `setting === 'auto'`, starts at `detectAutoQualityTier()` and steps down
 *   automatically if sustained frame times fall below ~47.6fps (avg > 21ms or p95 > 28ms),
 *   and can step back up once after 6s of locked >= 58fps headroom.
 * - When `setting` is manually pinned ('low' | 'medium' | 'high'), never overrides user choice.
 */
export class AdaptiveQualityController {
  private static readonly WINDOW_SIZE = 120;
  private static readonly WARMUP_FRAMES = 90;
  private static readonly DOWNGRADE_MIN_SAMPLES = 90;
  private static readonly UPGRADE_MIN_SAMPLES = 360;
  private static readonly DOWNGRADE_AVG_MS = 21.0; // ~47.6 fps
  private static readonly DOWNGRADE_P95_MS = 28.0; // ~35.7 fps 95th-pct spikes
  private static readonly UPGRADE_AVG_MS = 17.2; // ~58.1 fps sustained
  private static readonly UPGRADE_P95_MS = 20.0;
  private static readonly MAX_RECOVERIES = 1;

  private setting: QualityTierSetting;
  private readonly autoDetectedTier: ResolvedQualityTier;
  private readonly maxProbeTierIndex: number;
  private activeTier: ResolvedQualityTier;
  private readonly onTierChange?: (budget: QualityBudget) => void;

  private readonly ring = new Float64Array(AdaptiveQualityController.WINDOW_SIZE);
  private readonly sortScratch = new Float64Array(AdaptiveQualityController.WINDOW_SIZE);
  private ringCursor = 0;
  private ringCount = 0;
  private framesSinceChange = 0;
  private smoothFramesStreak = 0;
  private recoveriesUsed = 0;

  constructor(
    initialSetting: QualityTierSetting = 'auto',
    onTierChange?: (budget: QualityBudget) => void,
    overrideProfile?: Partial<DeviceHardwareProfile>,
    existingGl?: WebGLRenderingContext | WebGL2RenderingContext | null
  ) {
    this.setting = initialSetting;
    const detected = detectAutoQualityDetailed(overrideProfile, existingGl);
    this.autoDetectedTier = detected.tier;
    const detectedIdx = TIER_ORDER.indexOf(detected.tier);
    this.maxProbeTierIndex = detected.confident
      ? detectedIdx
      : Math.min(TIER_ORDER.length - 1, detectedIdx + 1);
    this.activeTier =
      initialSetting === 'auto' ? this.autoDetectedTier : initialSetting;
    this.onTierChange = onTierChange;
  }

  public getSetting(): QualityTierSetting {
    return this.setting;
  }

  public getBudget(): QualityBudget {
    return QUALITY_BUDGETS[this.activeTier];
  }

  public setSetting(nextSetting: QualityTierSetting): QualityBudget {
    const prevTier = this.activeTier;
    this.setting = nextSetting;
    this.activeTier =
      nextSetting === 'auto' ? this.autoDetectedTier : nextSetting;
    this.resetSamples();
    this.recoveriesUsed = 0;
    const budget = QUALITY_BUDGETS[this.activeTier];
    if (this.activeTier !== prevTier) {
      this.onTierChange?.(budget);
    }
    return budget;
  }

  /**
   * Records a single animation frame delta in milliseconds (ignoring background/pause spikes > 250ms).
   * Returns the new `QualityBudget` ONLY when an adaptive tier change occurs, otherwise `null`.
   */
  public recordFrame(frameMs: number): QualityBudget | null {
    if (!Number.isFinite(frameMs) || frameMs <= 0.5 || frameMs > 250) {
      return null;
    }

    this.ring[this.ringCursor] = frameMs;
    this.ringCursor = (this.ringCursor + 1) % AdaptiveQualityController.WINDOW_SIZE;
    if (this.ringCount < AdaptiveQualityController.WINDOW_SIZE) {
      this.ringCount++;
    }
    this.framesSinceChange++;

    if (this.setting !== 'auto') {
      return null;
    }

    // Track sustained smooth streak for optional recovery / unconfident probe
    if (frameMs <= AdaptiveQualityController.UPGRADE_P95_MS) {
      this.smoothFramesStreak++;
    } else {
      this.smoothFramesStreak = 0;
    }

    // Evaluate every 30 frames once warmup has elapsed
    if (
      this.framesSinceChange < AdaptiveQualityController.WARMUP_FRAMES ||
      this.framesSinceChange % 30 !== 0
    ) {
      return null;
    }

    const { avgMs, p95Ms } = this.computeMetrics();
    const activeIdx = TIER_ORDER.indexOf(this.activeTier);

    // Step down if sustained frame rate drops below target
    if (
      activeIdx > 0 &&
      this.ringCount >= AdaptiveQualityController.DOWNGRADE_MIN_SAMPLES &&
      (avgMs > AdaptiveQualityController.DOWNGRADE_AVG_MS ||
        p95Ms > AdaptiveQualityController.DOWNGRADE_P95_MS)
    ) {
      this.activeTier = TIER_ORDER[activeIdx - 1];
      this.resetSamples();
      const budget = QUALITY_BUDGETS[this.activeTier];
      this.onTierChange?.(budget);
      return budget;
    }

    // Step up (at most once) toward autoDetectedTier (or +1 when GPU is masked/unknown)
    // if sustained headroom returns
    if (
      activeIdx < this.maxProbeTierIndex &&
      this.recoveriesUsed < AdaptiveQualityController.MAX_RECOVERIES &&
      this.smoothFramesStreak >= AdaptiveQualityController.UPGRADE_MIN_SAMPLES &&
      avgMs <= AdaptiveQualityController.UPGRADE_AVG_MS &&
      p95Ms <= AdaptiveQualityController.UPGRADE_P95_MS
    ) {
      this.activeTier = TIER_ORDER[activeIdx + 1];
      this.recoveriesUsed++;
      this.resetSamples();
      const budget = QUALITY_BUDGETS[this.activeTier];
      this.onTierChange?.(budget);
      return budget;
    }

    return null;
  }

  public getStats(): AdaptiveQualityStats {
    const { avgMs, p95Ms } = this.computeMetrics();
    const avgFps = avgMs > 0 ? Math.min(120, Math.round((1000 / avgMs) * 10) / 10) : 60;
    return {
      setting: this.setting,
      activeTier: this.activeTier,
      autoDetectedTier: this.autoDetectedTier,
      avgFps,
      avgFrameMs: Math.round(avgMs * 100) / 100,
      p95FrameMs: Math.round(p95Ms * 100) / 100,
      downgraded:
        this.setting === 'auto' &&
        TIER_ORDER.indexOf(this.activeTier) < TIER_ORDER.indexOf(this.autoDetectedTier),
      samples: this.ringCount,
    };
  }

  private resetSamples(): void {
    this.ringCursor = 0;
    this.ringCount = 0;
    this.framesSinceChange = 0;
    this.smoothFramesStreak = 0;
  }

  private computeMetrics(): { avgMs: number; p95Ms: number } {
    const n = this.ringCount;
    if (n === 0) {
      return { avgMs: 16.67, p95Ms: 16.67 };
    }
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const v = this.ring[i];
      sum += v;
      this.sortScratch[i] = v;
    }
    const slice = this.sortScratch.subarray(0, n);
    slice.sort();
    const p95Index = Math.min(n - 1, Math.floor(n * 0.95));
    return {
      avgMs: sum / n,
      p95Ms: slice[p95Index],
    };
  }
}
