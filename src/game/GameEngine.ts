import * as THREE from 'three';
import {
  ActiveBuffs,
  BoxCollider,
  CameraMode,
  CarCustomization,
  CarSpec,
  CarUpgradeKey,
  CarUpgrades,
  DailyGoalKind,
  DailyPostcardState,
  DriftStyle,
  FloatingPopupData,
  GameSettings,
  HudSnapshot,
  InputState,
  JumpRamp,
  MedalTier,
  MissionHudState,
  MissionRecord,
  PoliceHudState,
  ROUNDABOUT_CENTER,
  RadioState,
  SMOKE_PRICES,
  SPOILER_PRICES,
  SaveData,
  SmokeStyle,
  SpeechBubbleData,
  SpoilerStyle,
  TestDriveState,
  TimeOfDay,
  TrafficObstacle,
  UNDERGLOW_PRICES,
  UPGRADE_PRICES,
  UnderglowColor,
  VehicleState,
} from '../types';
import {
  CARS,
  DEFAULT_CAR_UPGRADES,
  getCarById,
  getDefaultCarCustomization,
  getEffectiveCarSpec,
  getEffectiveMaxNitro,
} from '../data/cars';
import {
  computeMedalTier,
  getChapterForMission,
  getNextStoryMission,
  maxMedalTier,
} from '../data/chapters';
import { STAGES, StageId, didJustUnlockStage2 } from '../data/stages';
import {
  buildDailyPostcardState,
  loadSave,
  loadSettings,
  sanitizeSettings,
  saveProgress,
  saveSettings,
} from '../storage';
import { WorldSystem } from '../world';
import {
  CarPhysics,
  ChaseCamera,
  DriftVFX,
  PlayerCarHandle,
  PoliceCarHandle,
  buildPlayerCar,
  buildPoliceCar,
  clearTestDriveCooldown,
  isTestDriveOnCooldown,
  loadTestDriveCooldowns,
  recordTestDriveCooldown,
} from '../vehicles';
import {
  CollectiblesManager,
  MissionCompleteMeta,
  MissionDefinition,
  MissionManager,
  MissionPoint,
  PoliceManager,
} from '../missions';
import { AudioManager, AudioStatus } from '../audio';
import { TouchSteeringMode, UICallbacks, UISystem } from '../ui';
import {
  DeviceViewportClass,
  HapticKind,
  NativePlatform,
  getDeviceViewportClass,
  getNativePlatform,
  initNativeShell,
  isNativeApp,
  triggerHaptic as nativeTriggerHaptic,
} from '../native/CapacitorBridge';
import {
  AdaptiveQualityController,
  applyQualityBudgetToRenderer,
  loadQualitySetting,
} from '../native/PerformanceTier';

const MAX_DT = 0.05;
const MAX_POPUPS = 24;
const SHADOW_HALF_EXTENT = 68;
const TEST_DRIVE_DURATION_SEC = 60;

interface DriftDebugApi {
  getState: () => {
    mode: 'title' | 'playing';
    paused: boolean;
    garageOpen: boolean;
    missionsOpen: boolean;
    outcomeModalOpen: boolean;
    isMobile: boolean;
    isNativeApp: boolean;
    nativePlatform: NativePlatform;
    deviceViewportClass: DeviceViewportClass;
    touchControlsVisible: boolean;
    touchSteeringMode: TouchSteeringMode;
    cameraMode: CameraMode;
    darkness: number;
    timePhase: string;
    storyTimeMode: boolean;
    settings: GameSettings;
    fps: number;
    cash: number;
    sessionCash: number;
    bestDrift: number;
    longestJumpMeters: number;
    totalJumps: number;
    racesWon: number;
    copsEvaded: number;
    propsSmashed: number;
    totalTakedowns: number;
    totalWallTaps: number;
    totalTransitions: number;
    skyRingsCleared: number;
    claimedChapters: number[];
    dailyPostcard: DailyPostcardState;
    testDrive: TestDriveState;
    stageId: StageId;
    district: string;
    districtLabel: string;
    activeCarId: string;
    activeCarName: string;
    activeCarUpgrades: CarUpgrades;
    activeCarCustom: CarCustomization;
    unlockedCars: string[];
    completedMissions: string[];
    missionRecords: Record<string, MissionRecord>;
    vehicle: VehicleState;
    mission: MissionHudState;
    minimapActiveTarget: { x: number; z: number; label?: string } | null;
    minimapZoneRing: { x: number; z: number; radius: number; color: string } | null;
    minimapSafehouse: { x: number; z: number; unlocked: boolean } | null;
    police: PoliceHudState;
    radio: RadioState;
    audioStatus: AudioStatus;
    buffs: ActiveBuffs;
    speechBubbleCount: number;
    popupCount: number;
    colliderCount: number;
    trafficCount: number;
    rampCount: number;
    rivalCount: number;
    inDriftZone: boolean;
    onRoad: boolean;
    rendererInfo: {
      calls: number;
      triangles: number;
      geometries: number;
      textures: number;
    };
  };
  startGame: () => void;
  startMission: (id: string) => boolean;
  setStage: (stageId: StageId) => boolean;
  restartMission: () => boolean;
  quitToMap: () => void;
  getMissions: () => Array<{ id: string; title: string; type: string; reward: number }>;
  getRamps: () => JumpRamp[];
  setTouchControlsVisible: (visible: boolean) => void;
  getTouchSteeringMode: () => TouchSteeringMode;
  setTouchSteeringMode: (mode: TouchSteeringMode) => void;
  getSettings: () => GameSettings;
  updateSettings: (partial: Partial<GameSettings>) => GameSettings;
  setCameraMode: (mode: CameraMode) => void;
  setTimeOfDay: (mode: TimeOfDay) => void;
  setStoryTimeMode: (enabled: boolean) => void;
  setDriftStyle: (style: DriftStyle) => void;
  grantCash: (amount: number) => number;
  clearHeat: () => void;
  startTestDrive: (carId: string) => boolean;
  endTestDrive: () => void;
  advanceDailyGoal: (kind: DailyGoalKind, amount: number) => DailyPostcardState;
  triggerBackButton: () => boolean;
  teleportToRamp: (index?: number) => boolean;
  triggerTestFail: () => void;
  triggerTestBusted: () => void;
}

declare global {
  interface Window {
    __DRIFT_GAME__?: DriftDebugApi;
  }
}

function parseHexNumber(hex: string, fallback = 0xffffff): number {
  const cleaned = hex.replace('#', '');
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseFixerQuote(rawQuote: string): { speaker: string; text: string } {
  const idx = rawQuote.indexOf(':');
  if (idx > 0 && idx < 24) {
    const speaker = rawQuote.slice(0, idx).trim();
    const text = rawQuote.slice(idx + 1).trim();
    if (speaker.length > 0 && text.length > 0) {
      return { speaker, text };
    }
  }
  return { speaker: 'DISPATCH', text: rawQuote };
}

function formatMedalLabel(medal: MedalTier): string {
  switch (medal) {
    case 'ace':
      return '★ ACE MEDAL';
    case 'gold':
      return '🥇 GOLD MEDAL';
    case 'silver':
      return '🥈 SILVER MEDAL';
    case 'bronze':
      return '🥉 BRONZE MEDAL';
    default:
      return '';
  }
}

function createIdleVehicleSnapshot(src: VehicleState): VehicleState {
  return {
    ...src,
    vx: 0,
    vz: 0,
    vy: 0,
    angularVel: 0,
    speed: 0,
    speedKmh: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    isDrifting: false,
    isBoosting: false,
    driftAngleDeg: 0,
  };
}

const ZERO_POLICE_HUD: PoliceHudState = {
  wantedStars: 0,
  heatProgress: 0,
  evading: false,
  evadeProgress: 0,
  bustedProgress: 0,
  activeCops: 0,
  closestCopDist: 999,
};

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly ambientFill: THREE.AmbientLight;

  private readonly world: WorldSystem;
  private colliders: BoxCollider[];
  private jumpRamps: JumpRamp[];
  private stageId: StageId = 'stage-1';
  private readonly chaseCamera: ChaseCamera;
  private readonly driftVfx: DriftVFX;
  private readonly audio: AudioManager;
  private readonly collectibles: CollectiblesManager;
  private readonly police: PoliceManager;
  private readonly policeHandles: PoliceCarHandle[] = [];
  private readonly missions: MissionManager;
  private readonly ui: UISystem;

  private save: SaveData;
  private settings: GameSettings;
  private baseSpec: CarSpec;
  private activeSpec: CarSpec;
  private carPhysics: CarPhysics;
  private playerCar: PlayerCarHandle;

  private mode: 'title' | 'playing' = 'title';
  private readonly isMobile: boolean;
  private mutedForBackground = false;
  private sessionCash = 0;
  private lastDistrictId = '';
  private lastMissionId: string | null = null;
  private suppressNextFailBanner = false;
  private lastDarkness = 0;
  private lastTimePhase = 'DAY';
  private storyTimeMode = true;
  private readonly nightSkyGroup = new THREE.Group();
  private readonly starMat = new THREE.PointsMaterial({
    color: 0xfff8e7,
    size: 2.4,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  private readonly moonMat = new THREE.MeshBasicMaterial({
    color: 0xfff3cf,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  private readonly duskSkyColor = new THREE.Color('#2d335c');
  private readonly duskFogColor = new THREE.Color('#4a3c63');
  private readonly duskSunColor = new THREE.Color('#f08a6c');
  private readonly duskHemiSky = new THREE.Color('#6b6da3');
  private readonly duskHemiGround = new THREE.Color('#3b324e');

  private readonly qualityController: AdaptiveQualityController;

  private testDrive: TestDriveState = {
    active: false,
    carId: null,
    carName: null,
    timeRemaining: 0,
    usedThisSession: [],
    cooldowns: loadTestDriveCooldowns(),
  };
  private preTestDriveCarId: string | null = null;

  private readonly input: InputState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    nitro: false,
  };
  private readonly mergedInput: InputState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    nitro: false,
    steerAxis: undefined,
    targetHeading: null,
    stickMagnitude: 0,
    throttleScale: 1.0,
  };
  private readonly camDirScratch = new THREE.Vector3();
  private readonly combinedTraffic: TrafficObstacle[] = [];
  private interactPressed = false;
  private wasUiBlocking = true;

  private popups: FloatingPopupData[] = [];
  private popupSeq = 0;
  private lastSpeechBubbles: SpeechBubbleData[] = [];
  private lastPoliceHud: PoliceHudState = { ...ZERO_POLICE_HUD };
  private lastMissionHud: MissionHudState = { active: false };
  private lastBuffs: ActiveBuffs = { magnet: 0, shield: 0, doubleCash: 0 };
  private lastMinimapCops: Array<{ x: number; z: number; heading: number }> = [];
  private lastMinimapCollectibles: Array<{
    x: number;
    z: number;
    kind: 'cash' | 'powerup';
    color: string;
  }> = [];

  private width = 1280;
  private height = 720;
  private rafId: number | null = null;
  private orientationResizeTimer: number | null = null;
  private lastTimestamp = 0;
  private smoothedFps = 60;
  private disposed = false;

  private readonly handleResizeBound: () => void;
  private readonly handleOrientationChangeBound: () => void;
  private readonly handleVisibilityChangeBound: () => void;
  private readonly handleKeyDownBound: (e: KeyboardEvent) => void;
  private readonly handleKeyUpBound: (e: KeyboardEvent) => void;
  private readonly handleBlurBound: () => void;
  private readonly handleGestureUnlockBound: () => void;

  constructor(container: HTMLElement) {
    this.container = container;
    this.isMobile =
      isNativeApp() ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches) ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);

    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    this.width = Math.max(
      1,
      Math.round(container.clientWidth || vv?.width || window.innerWidth)
    );
    this.height = Math.max(
      1,
      Math.round(container.clientHeight || vv?.height || window.innerHeight)
    );

    // 1. Renderer — crisp sunlit Riviera colors, soft shadows, mobile-tuned DPR cap
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    const maxDpr = this.isMobile ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(this.width, this.height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'game-canvas';
    this.container.appendChild(this.renderer.domElement);

    // 2. Scene & Stylized Dynamic Lighting (Solar Riviera Day / Sunset / Night / Auto)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#89cce0');
    this.scene.fog = new THREE.Fog('#c8e4ea', 260, 520);

    this.hemiLight = new THREE.HemisphereLight(0xf6f0dc, 0xc9a97e, 1.05);
    this.scene.add(this.hemiLight);

    this.ambientFill = new THREE.AmbientLight(0xf5e8cf, 0.18);
    this.scene.add(this.ambientFill);

    const shadowRes = this.isMobile ? 1024 : 2048;
    this.sunLight = new THREE.DirectionalLight(0xfff3d6, 1.65);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.left = -SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.right = SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.top = SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.bottom = -SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 280;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Lightweight procedural stars + moon for Dusk & Night sky
    this.buildNightSky();
    this.scene.add(this.nightSkyGroup);

    // 3. Load Save, Daily Postcard, Settings & Build World
    this.save = loadSave();
    this.save.dailyPostcard = buildDailyPostcardState(this.save.dailyPostcard);
    this.settings = loadSettings();
    this.baseSpec = getCarById(this.save.selectedCarId);
    this.activeSpec = getEffectiveCarSpec(
      this.baseSpec,
      this.getActiveUpgrades(this.baseSpec.id),
      this.getActiveCustom(this.baseSpec.id)
    );

    this.world = new WorldSystem(this.scene);
    this.world.setTimeOfDay(this.settings.timeOfDay);
    this.qualityController = new AdaptiveQualityController(
      loadQualitySetting(),
      (budget) => {
        applyQualityBudgetToRenderer(this.renderer, this.sunLight, budget);
        this.world.setQualityTier(budget.tier);
      },
      undefined,
      this.renderer.getContext()
    );
    const initialBudget = this.qualityController.getBudget();
    applyQualityBudgetToRenderer(this.renderer, this.sunLight, initialBudget);
    this.world.setQualityTier(initialBudget.tier);
    this.colliders = this.world.getColliders();
    this.jumpRamps = this.world.getJumpRamps();
    const spawn = this.world.getSpawnPoint();

    // 4. Build Player Vehicle, Physics, VFX & Camera
    this.carPhysics = new CarPhysics(this.activeSpec, spawn.x, spawn.z, spawn.heading);
    this.carPhysics.setSpec(
      this.activeSpec,
      getEffectiveMaxNitro(this.getActiveUpgrades(this.baseSpec.id))
    );
    this.driftVfx = new DriftVFX(this.scene);
    this.playerCar = this.spawnPlayerCarMesh(this.baseSpec);
    this.playerCar.updateVisuals(this.carPhysics.getState(), 0.016);

    this.chaseCamera = new ChaseCamera(this.width / this.height);
    this.chaseCamera.setMode(this.settings.cameraMode);
    this.chaseCamera.snapTo(spawn.x, spawn.z, spawn.heading);

    // 5. Audio, Collectibles, Police & Missions (with Ghost Replays, Rivals & Stunt Ramps)
    this.audio = new AudioManager();
    this.collectibles = new CollectiblesManager(this.scene, this.colliders);
    this.police = new PoliceManager(this.scene, () => {
      const handle = buildPoliceCar();
      handle.setNightMode(this.lastDarkness);
      this.policeHandles.push(handle);
      return handle;
    });

    this.missions = new MissionManager(
      this.scene,
      {
        onMissionStart: (mission) => this.handleMissionStart(mission),
        onMissionComplete: (mission, reward, timeRemaining, meta) =>
          this.handleMissionComplete(mission, reward, timeRemaining, meta),
        onMissionFail: (mission, reason, wasCancelled) =>
          this.handleMissionFail(mission, reason, wasCancelled),
        onCheckpointHit: (mission, index, total, point) =>
          this.handleCheckpointHit(mission, index, total, point),
        onRequestHeat: (stars, amount) => {
          this.police.setMinStars(stars);
          if (amount && amount > 0) {
            this.police.addHeat(0, amount);
          }
        },
        onStageAdvance: (mission, stage, total, label) =>
          this.handleStageAdvance(mission, stage, total, label),
        onStuntCleared: (mission, cleared, target, meters, rampName) =>
          this.handleStuntCleared(mission, cleared, target, meters, rampName),
        onRaceCountdown: (count, go) => this.handleRaceCountdown(count, go),
      },
      this.colliders,
      (spec, colorOverride, custom) => buildPlayerCar(spec, colorOverride, custom)
    );
    this.missions.setRamps(this.jumpRamps);

    // Sync initial Day/Sunset/Night lighting immediately before first render
    this.syncLighting(0, ROUNDABOUT_CENTER.x, ROUNDABOUT_CENTER.z);

    // 6. Arcade HUD, Floating Overlay, Minimap, Title, Garage Showroom, Daily Postcards & Modals
    const uiCallbacks: UICallbacks = {
      onStartGame: () => this.startGame(),
      onContinueStory: () => this.continueStoryMode(),
      onSelectCar: (carId) => this.selectCar(carId),
      onBuyCar: (carId) => this.buyCar(carId),
      onStartTestDrive: (carId) => {
        this.startTestDrive(carId);
      },
      onSelectColor: (carId, hex) => this.selectCarColor(carId, hex),
      onBuyUpgrade: (carId, key) => this.buyUpgrade(carId, key),
      onSelectSpoiler: (carId, style) => this.selectSpoiler(carId, style),
      onSelectUnderglow: (carId, color) => this.selectUnderglow(carId, color),
      onSelectSmoke: (carId, style) => this.selectSmoke(carId, style),
      onToggleCameraMode: () => this.toggleCameraMode(),
      onPrevRadio: () => {
        this.audio.unlock();
        this.audio.prevStation();
      },
      onNextRadio: () => {
        this.audio.unlock();
        this.audio.nextStation();
      },
      onToggleMute: () => {
        this.audio.unlock();
        this.audio.toggleMute();
      },
      onToggleTitleMusic: () => this.audio.toggleTitleMusic(),
      onStartMission: (missionId) => this.startMissionFromUI(missionId),
      onSelectStage: (stageId) => {
        this.setStage(stageId);
      },
      onRestartMission: () => {
        this.restartMission();
      },
      onQuitToMap: () => this.quitToMap(),
      onCancelMission: () => {
        this.audio.playUiClick();
        this.missions.cancelMission();
        this.lastMissionHud = this.missions.getHudState();
      },
      onResetCar: () => this.resetCarToNearestRoad(),
      onResume: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        if (this.ui.isGarageOpen()) {
          this.ui.closeGarage();
        }
        if (this.ui.isMissionsOpen()) {
          this.ui.closeMissionsDrawer();
        }
        if (this.ui.isPaused()) {
          this.ui.setPaused(false);
        }
        this.resetInput();
      },
      onUpdateSettings: (partial) => {
        this.updateSettings(partial);
      },
      onRetryMission: () => this.retryLastMission(),
      onDismissOutcome: () => this.dismissOutcome(),
      onRestartAtPlaza: () => this.restartAtPlaza(),
    };
    this.ui = new UISystem(this.container, uiCallbacks);
    this.ui.setSettings(this.settings);
    this.ui.showTitleScreen();
    this.audio.tryAutoStartTitleMusic();

    // 7. Native Capacitor Shell (iOS/Android status bar, appStateChange & Android backButton)
    void initNativeShell(
      (isActive) => {
        this.handleAppActiveChange(isActive);
      },
      () => this.handleHardwareBackButton()
    );

    this.handleResizeBound = () => this.onResize();
    this.handleOrientationChangeBound = () => this.onOrientationChange();
    this.handleVisibilityChangeBound = () => this.onVisibilityChange();
    this.handleKeyDownBound = (e) => this.onKeyDown(e);
    this.handleKeyUpBound = (e) => this.onKeyUp(e);
    this.handleBlurBound = () => this.resetInput();
    this.handleGestureUnlockBound = () => {
      this.audio.unlock();
    };

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('orientationchange', this.handleOrientationChangeBound);
    window.visualViewport?.addEventListener('resize', this.handleResizeBound);
    document.addEventListener('visibilitychange', this.handleVisibilityChangeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('blur', this.handleBlurBound);
    window.addEventListener('touchstart', this.handleGestureUnlockBound, {
      capture: true,
      passive: true,
    });
    window.addEventListener('touchend', this.handleGestureUnlockBound, {
      capture: true,
      passive: true,
    });
    window.addEventListener('pointerdown', this.handleGestureUnlockBound, {
      capture: true,
      passive: true,
    });
    window.addEventListener('click', this.handleGestureUnlockBound, {
      capture: true,
      passive: true,
    });

    this.installDebugHook();
    this.lastDistrictId = this.world.getDistrictAt(spawn.x, spawn.z).id;
    this.lastMinimapCollectibles = this.collectibles.getMinimapMarkers();
  }

  public start(): void {
    if (this.rafId !== null || this.disposed) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      if (document.hidden) {
        this.lastTimestamp = now;
        this.rafId = window.requestAnimationFrame(tick);
        return;
      }

      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(Number.isFinite(rawDt) ? rawDt : 0.016, 0.0001), MAX_DT);

      if (rawDt > 0.001 && rawDt < 0.5) {
        this.smoothedFps = this.smoothedFps * 0.92 + (1 / rawDt) * 0.08;
      }

      this.update(dt);
      this.qualityController.recordFrame(rawDt * 1000);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.orientationResizeTimer !== null) {
      window.clearTimeout(this.orientationResizeTimer);
      this.orientationResizeTimer = null;
    }

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('orientationchange', this.handleOrientationChangeBound);
    window.visualViewport?.removeEventListener('resize', this.handleResizeBound);
    document.removeEventListener('visibilitychange', this.handleVisibilityChangeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('blur', this.handleBlurBound);
    window.removeEventListener('touchstart', this.handleGestureUnlockBound, { capture: true });
    window.removeEventListener('touchend', this.handleGestureUnlockBound, { capture: true });
    window.removeEventListener('pointerdown', this.handleGestureUnlockBound, { capture: true });
    window.removeEventListener('click', this.handleGestureUnlockBound, { capture: true });

    if (window.__DRIFT_GAME__) {
      delete window.__DRIFT_GAME__;
    }

    this.scene.remove(this.playerCar.group);
    this.playerCar.dispose();
    this.driftVfx.dispose();
    this.collectibles.dispose();
    this.police.dispose();
    this.missions.dispose();
    this.audio.dispose();
    this.ui.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ---------------------------------------------------------------------------
  // Lifecycle, Test Drive, Garage Upgrades, Visual Mods & Settings
  // ---------------------------------------------------------------------------

  private startGame(): void {
    if (this.mode === 'playing') return;
    this.mode = 'playing';
    this.audio.unlock();
    this.audio.crossfadeToRadio('synthwave');
    this.audio.playUiClick();
    this.ui.hideTitleScreen();
    this.resetInput();

    const v = this.carPhysics.getState();
    this.chaseCamera.setMode(this.settings.cameraMode);
    this.chaseCamera.snapTo(v.x, v.z, v.heading);
    this.syncLighting(0, v.x, v.z);

    const driftTip =
      'Welcome to Piazza Trevi! Pull an Italian Job drift around the fountain or hit any gold ★ heist!';
    this.ui.showFixerToast('SORA', driftTip, 5.5);
  }

  private continueStoryMode(): void {
    if (this.mode !== 'playing') {
      this.startGame();
    }
    const next = getNextStoryMission(this.save.completedMissions);
    if (next) {
      this.startMissionFromUI(next.id);
    }
  }

  private getActiveUpgrades(carId = this.baseSpec.id): CarUpgrades {
    const existing = this.save.carUpgrades[carId];
    if (existing) return existing;
    return { ...DEFAULT_CAR_UPGRADES };
  }

  private getActiveCustom(carId = this.baseSpec.id): CarCustomization {
    const existing = this.save.carCustom[carId];
    if (existing) return existing;
    return getDefaultCarCustomization(getCarById(carId));
  }

  private refreshActiveSpec(): void {
    const upg = this.getActiveUpgrades(this.baseSpec.id);
    const custom = this.getActiveCustom(this.baseSpec.id);
    this.activeSpec = getEffectiveCarSpec(this.baseSpec, upg, custom);
    this.carPhysics.setSpec(this.activeSpec, getEffectiveMaxNitro(upg));
  }

  private spawnPlayerCarMesh(baseSpec: CarSpec): PlayerCarHandle {
    const paintHex = this.save.carColors[baseSpec.id] ?? baseSpec.defaultColor;
    const custom = this.getActiveCustom(baseSpec.id);
    const handle = buildPlayerCar(baseSpec, paintHex, custom);
    handle.setNightMode(this.lastDarkness);
    this.scene.add(handle.group);
    const wheelOffsets = handle.getRearWheelOffsets();
    this.driftVfx.setRearWheelOffsets(wheelOffsets.trackHalf, wheelOffsets.rearZ);
    return handle;
  }

  private swapPlayerCar(spec: CarSpec): void {
    this.baseSpec = spec;
    this.refreshActiveSpec();

    this.scene.remove(this.playerCar.group);
    this.playerCar.dispose();
    this.playerCar = this.spawnPlayerCarMesh(spec);
    this.playerCar.updateVisuals(this.carPhysics.getState(), 0.016);
  }

  private clearActiveTestDriveState(): void {
    this.testDrive = {
      ...this.testDrive,
      active: false,
      carId: null,
      carName: null,
      timeRemaining: 0,
    };
    this.preTestDriveCarId = null;
  }

  private startTestDrive(carId: string): boolean {
    const spec = getCarById(carId);
    if (this.save.unlockedCars.includes(spec.id)) return false;
    if (isTestDriveOnCooldown(spec.id, this.testDrive.cooldowns)) return false;

    if (!this.testDrive.active) {
      this.preTestDriveCarId = this.save.selectedCarId;
    }

    const nextCooldowns = recordTestDriveCooldown(spec.id);
    this.testDrive = {
      active: true,
      carId: spec.id,
      carName: spec.name,
      timeRemaining: TEST_DRIVE_DURATION_SEC,
      usedThisSession: [...this.testDrive.usedThisSession, spec.id],
      cooldowns: nextCooldowns,
    };

    if (this.ui.isGarageOpen()) {
      this.ui.closeGarage();
    }
    if (this.ui.isPaused()) {
      this.ui.setPaused(false);
    }
    if (this.ui.isMissionsOpen()) {
      this.ui.closeMissionsDrawer();
    }

    this.swapPlayerCar(spec);
    this.resetInput();
    this.audio.unlock();
    this.audio.playMissionStart();
    this.triggerHaptic('medium');

    const v = this.carPhysics.getState();
    this.driftVfx.spawnBurst(v.x, 1.5, v.z, 0x38c6d4, 18);
    this.ui.showBanner(
      `TEST DRIVE · ${spec.name.toUpperCase()}`,
      '60 SECONDS FREE — TAKE IT FOR A SPIN!',
      '#38c6d4',
      2.6
    );
    return true;
  }

  private endTestDrive(showBanner = true): void {
    if (!this.testDrive.active) return;
    const endedCarId = this.testDrive.carId;
    const endedCarName = this.testDrive.carName ?? 'Car';
    const restoreId = this.preTestDriveCarId ?? this.save.selectedCarId;
    if (endedCarId) {
      this.testDrive = {
        ...this.testDrive,
        cooldowns: recordTestDriveCooldown(endedCarId),
      };
    }
    this.clearActiveTestDriveState();

    const restoreSpec = getCarById(restoreId);
    this.swapPlayerCar(restoreSpec);
    this.audio.playUiClick();

    if (showBanner) {
      this.ui.showBanner(
        'TEST DRIVE COMPLETE',
        `LIKED ${endedCarName.toUpperCase()}? VISIT GARAGE TO OWN IT!`,
        '#f5c249',
        2.8
      );
    }
  }

  private selectCar(carId: string): void {
    if (!this.save.unlockedCars.includes(carId)) return;
    if (this.testDrive.active) {
      this.clearActiveTestDriveState();
    }
    const spec = getCarById(carId);
    this.save.selectedCarId = spec.id;
    saveProgress(this.save);
    this.swapPlayerCar(spec);
    this.audio.unlock();
    this.audio.playUiClick();

    const v = this.carPhysics.getState();
    this.driftVfx.spawnBurst(v.x, 1.3, v.z, 0x38c6d4, 14);
  }

  private buyCar(carId: string): void {
    const spec = getCarById(carId);
    if (this.save.unlockedCars.includes(spec.id)) {
      this.selectCar(spec.id);
      return;
    }
    if (this.save.cash < spec.price) {
      this.audio.playUiClick();
      return;
    }

    if (this.testDrive.active) {
      this.clearActiveTestDriveState();
    }
    this.testDrive = {
      ...this.testDrive,
      cooldowns: clearTestDriveCooldown(spec.id),
    };

    this.save.cash -= spec.price;
    this.save.unlockedCars = [...this.save.unlockedCars, spec.id];
    if (!this.save.unlockedSmokes.includes(spec.tuning.smokeStyle)) {
      this.save.unlockedSmokes = [...this.save.unlockedSmokes, spec.tuning.smokeStyle];
    }
    this.save.selectedCarId = spec.id;
    saveProgress(this.save);

    this.swapPlayerCar(spec);
    this.audio.unlock();
    this.audio.playUpgrade();
    this.triggerHaptic('success');

    const v = this.carPhysics.getState();
    this.driftVfx.spawnBurst(v.x, 1.6, v.z, 0xf5c249, 22);
    this.spawnPopup(`UNLOCKED ${spec.name.toUpperCase()}!`, v.x, 2.8, v.z, '#f5c249', 1.25);
  }

  private selectCarColor(carId: string, hex: string): void {
    this.save.carColors = {
      ...this.save.carColors,
      [carId]: hex,
    };
    saveProgress(this.save);

    if (carId === this.baseSpec.id) {
      this.playerCar.setColor(hex);
    }
    this.audio.unlock();
    this.audio.playUiClick();
  }

  private buyUpgrade(carId: string, key: CarUpgradeKey): void {
    if (!this.save.unlockedCars.includes(carId)) return;
    const current: CarUpgrades = {
      ...DEFAULT_CAR_UPGRADES,
      ...(this.save.carUpgrades[carId] ?? {}),
    };
    const level = current[key];
    if (level >= 3) return;

    const price = UPGRADE_PRICES[level] ?? 1800;
    if (this.save.cash < price) {
      this.audio.playUiClick();
      return;
    }

    this.save.cash -= price;
    const nextUpgrades: CarUpgrades = {
      ...current,
      [key]: level + 1,
    };
    this.save.carUpgrades = {
      ...this.save.carUpgrades,
      [carId]: nextUpgrades,
    };
    saveProgress(this.save);

    if (carId === this.baseSpec.id) {
      this.refreshActiveSpec();
    }

    this.audio.unlock();
    this.audio.playUpgrade();
    this.triggerHaptic('success');

    const v = this.carPhysics.getState();
    this.driftVfx.spawnBurst(v.x, 1.4, v.z, 0x38c6d4, 16);
    const labelMap: Record<CarUpgradeKey, string> = {
      engine: 'ENGINE',
      driftKit: 'DRIFT KIT',
      nitro: 'NITRO',
      armor: 'ARMOR',
    };
    this.spawnPopup(
      `${labelMap[key]} LV.${level + 1}!`,
      v.x,
      2.6,
      v.z,
      '#38c6d4',
      1.15
    );
  }

  private selectSpoiler(carId: string, style: SpoilerStyle): void {
    if (!this.save.unlockedCars.includes(carId)) return;
    let purchased = false;
    if (!this.save.unlockedSpoilers.includes(style)) {
      const price = SPOILER_PRICES[style] ?? 0;
      if (this.save.cash < price) {
        this.audio.playUiClick();
        return;
      }
      this.save.cash -= price;
      this.save.unlockedSpoilers = [...this.save.unlockedSpoilers, style];
      purchased = true;
    }

    const prev = this.getActiveCustom(carId);
    this.save.carCustom = {
      ...this.save.carCustom,
      [carId]: { ...prev, spoiler: style },
    };
    saveProgress(this.save);

    if (carId === this.baseSpec.id) {
      this.playerCar.setSpoiler(style);
    }

    this.audio.unlock();
    if (purchased) {
      this.audio.playUpgrade();
      this.triggerHaptic('success');
    } else {
      this.audio.playUiClick();
    }
  }

  private selectUnderglow(carId: string, color: UnderglowColor): void {
    if (!this.save.unlockedCars.includes(carId)) return;
    let purchased = false;
    if (!this.save.unlockedUnderglows.includes(color)) {
      const price = UNDERGLOW_PRICES[color] ?? 0;
      if (this.save.cash < price) {
        this.audio.playUiClick();
        return;
      }
      this.save.cash -= price;
      this.save.unlockedUnderglows = [...this.save.unlockedUnderglows, color];
      purchased = true;
    }

    const prev = this.getActiveCustom(carId);
    this.save.carCustom = {
      ...this.save.carCustom,
      [carId]: { ...prev, underglow: color },
    };
    saveProgress(this.save);

    if (carId === this.baseSpec.id) {
      this.playerCar.setUnderglow(color);
    }

    this.audio.unlock();
    if (purchased) {
      this.audio.playUpgrade();
      this.triggerHaptic('success');
    } else {
      this.audio.playUiClick();
    }
  }

  private selectSmoke(carId: string, style: SmokeStyle): void {
    if (!this.save.unlockedCars.includes(carId)) return;
    let purchased = false;
    if (!this.save.unlockedSmokes.includes(style)) {
      const price = SMOKE_PRICES[style] ?? 0;
      if (this.save.cash < price) {
        this.audio.playUiClick();
        return;
      }
      this.save.cash -= price;
      this.save.unlockedSmokes = [...this.save.unlockedSmokes, style];
      purchased = true;
    }

    const prev = this.getActiveCustom(carId);
    this.save.carCustom = {
      ...this.save.carCustom,
      [carId]: { ...prev, smokeStyle: style },
    };
    saveProgress(this.save);

    if (carId === this.baseSpec.id) {
      this.refreshActiveSpec();
    }

    this.audio.unlock();
    if (purchased) {
      this.audio.playUpgrade();
      this.triggerHaptic('success');
    } else {
      this.audio.playUiClick();
    }
  }

  private toggleCameraMode(): void {
    const next: CameraMode =
      this.settings.cameraMode === 'isometric' ? 'chase' : 'isometric';
    this.updateSettings({ cameraMode: next });
    this.audio.unlock();
    this.audio.playUiClick();
    const v = this.carPhysics.getState();
    this.spawnPopup(
      next === 'chase' ? 'CHASE CAM' : 'ISOMETRIC CAM',
      v.x,
      2.3,
      v.z,
      '#38c6d4',
      1.0
    );
  }

  private startMissionFromUI(missionId: string): void {
    this.audio.unlock();
    this.audio.playUiClick();

    if (this.ui.isGarageOpen()) {
      this.ui.closeGarage();
    }
    if (this.ui.isMissionsOpen()) {
      this.ui.closeMissionsDrawer();
    }
    if (this.ui.isPaused()) {
      this.ui.setPaused(false);
    }
    if (this.ui.isOutcomeModalOpen()) {
      this.ui.hideOutcomeModal();
    }

    // Clear stale police heat so races, drifts & stunts never inherit leftover wanted stars
    this.police.clearHeat();
    this.lastPoliceHud = this.police.getHudState();
    this.lastMinimapCops = [];
    this.resetInput();

    const targetMission = this.missions.getAllMissions().find((m) => m.id === missionId);
    if (targetMission) {
      const v = this.carPhysics.getState();
      const dist = Math.hypot(
        v.x - targetMission.startPoint.x,
        v.z - targetMission.startPoint.z
      );

      // Warp cleanly to start line for races or distant jobs launched from drawer
      if (dist > 45 || targetMission.type === 'race') {
        const startX = targetMission.startPoint.x;
        const startZ = targetMission.startPoint.z;
        let heading = this.world.getNearestRoadPoint(startX, startZ).heading;
        const firstTarget =
          targetMission.checkpoints?.[0] ?? targetMission.safehousePoint ?? null;
        if (firstTarget) {
          heading = Math.atan2(firstTarget.x - startX, firstTarget.z - startZ);
        }
        this.carPhysics.reset(startX, startZ, heading);
        this.driftVfx.reset();
        this.playerCar.updateVisuals(this.carPhysics.getState(), 0.016);
        this.chaseCamera.snapTo(startX, startZ, heading);
        this.syncLighting(0, startX, startZ);
      }
    }

    this.missions.startMissionById(missionId);
    this.lastMissionHud = this.missions.getHudState();
    this.lastPoliceHud = this.police.getHudState();
  }

  private resetCarToNearestRoad(): void {
    const v = this.carPhysics.getState();
    const safe = this.world.getNearestRoadPoint(v.x, v.z);
    this.carPhysics.reset(safe.x, safe.z, safe.heading);
    this.driftVfx.reset();
    this.playerCar.updateVisuals(this.carPhysics.getState(), 0.016);
    this.chaseCamera.snapTo(safe.x, safe.z, safe.heading);
    this.syncLighting(0, safe.x, safe.z);
    this.resetInput();

    if (this.ui.isPaused()) {
      this.ui.setPaused(false);
    }

    this.audio.unlock();
    this.audio.playUiClick();
    this.spawnPopup('CAR RESET', safe.x, 2.2, safe.z, '#38c6d4', 1.05);
  }

  private updateSettings(partial: Partial<GameSettings>): GameSettings {
    const prevCamera = this.settings.cameraMode;
    const prevTod = this.settings.timeOfDay;
    this.settings = sanitizeSettings({
      ...this.settings,
      ...partial,
    });
    saveSettings(this.settings);
    this.ui.setSettings(this.settings);

    if (this.settings.cameraMode !== prevCamera) {
      this.chaseCamera.setMode(this.settings.cameraMode);
    }
    if (this.settings.timeOfDay !== prevTod) {
      this.storyTimeMode = false;
      this.world.setTimeOfDay(this.settings.timeOfDay);
    }

    return { ...this.settings };
  }

  public restartMission(): boolean {
    const active = this.missions.getActiveMission();
    const targetId = active?.id ?? this.lastMissionId;
    if (!targetId) return false;

    this.audio.unlock();
    this.audio.playUiClick();
    this.ui.hideOutcomeModal();
    if (this.ui.isPaused()) {
      this.ui.setPaused(false);
    }
    if (this.ui.isGarageOpen()) {
      this.ui.closeGarage();
    }
    if (this.ui.isMissionsOpen()) {
      this.ui.closeMissionsDrawer();
    }

    this.suppressNextFailBanner = true;
    if (active) {
      this.missions.cancelMission();
    }
    this.suppressNextFailBanner = false;

    this.police.clearHeat();
    this.lastPoliceHud = this.police.getHudState();
    this.lastMinimapCops = [];
    this.resetInput();

    const targetMission = this.missions.getAllMissions().find((m) => m.id === targetId);
    if (!targetMission) return false;

    const startX = targetMission.startPoint.x;
    const startZ = targetMission.startPoint.z;
    let heading = this.world.getNearestRoadPoint(startX, startZ).heading;
    const firstTarget =
      targetMission.checkpoints?.[0] ?? targetMission.safehousePoint ?? null;
    if (firstTarget) {
      heading = Math.atan2(firstTarget.x - startX, firstTarget.z - startZ);
    }

    this.carPhysics.reset(startX, startZ, heading);
    this.driftVfx.reset();
    this.playerCar.updateVisuals(this.carPhysics.getState(), 0.016);
    this.chaseCamera.snapTo(startX, startZ, heading);
    this.syncLighting(0, startX, startZ);

    this.missions.startMissionById(targetMission.id);
    this.lastMissionId = targetMission.id;
    this.lastMissionHud = this.missions.getHudState();
    this.lastPoliceHud = this.police.getHudState();
    this.spawnPopup('MISSION RESTARTED', startX, 2.5, startZ, '#f5c249', 1.15);
    return true;
  }

  public quitToMap(): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.ui.hideOutcomeModal();
    if (this.ui.isPaused()) {
      this.ui.setPaused(false);
    }
    if (this.ui.isGarageOpen()) {
      this.ui.closeGarage();
    }
    if (this.ui.isMissionsOpen()) {
      this.ui.closeMissionsDrawer();
    }

    this.suppressNextFailBanner = true;
    this.missions.cancelMission();
    this.suppressNextFailBanner = false;

    this.police.clearHeat();
    this.lastPoliceHud = this.police.getHudState();
    this.lastMinimapCops = [];
    this.lastMissionHud = this.missions.getHudState();
    this.resetInput();

    const v = this.carPhysics.getState();
    this.spawnPopup('FREE ROAM', v.x, 2.4, v.z, '#38c6d4', 1.1);
  }

  public setStage(stageId: StageId): boolean {
    if (stageId !== 'stage-1' && stageId !== 'stage-2') {
      return false;
    }

    this.stageId = stageId;
    this.audio.unlock();
    this.audio.playUiClick();

    this.ui.hideOutcomeModal();
    if (this.ui.isPaused()) this.ui.setPaused(false);
    if (this.ui.isGarageOpen()) this.ui.closeGarage();
    if (this.ui.isMissionsOpen()) this.ui.closeMissionsDrawer();
    if (this.ui.isMissionsLogOpen()) this.ui.closeMissionsLog();
    if (this.ui.isGuideOpen()) this.ui.closeGuide();

    this.suppressNextFailBanner = true;
    this.missions.cancelMission();
    this.suppressNextFailBanner = false;

    this.world.setStage(stageId);
    this.colliders = this.world.getColliders();
    this.jumpRamps = this.world.getJumpRamps();

    this.missions.setStage(stageId, this.colliders, this.jumpRamps);
    this.collectibles.resetForStage(this.colliders);
    this.police.setStage(stageId);
    this.ui.setActiveStageId(stageId);

    const spawn = this.world.getSpawnPoint();
    this.carPhysics.reset(spawn.x, spawn.z, spawn.heading);
    this.driftVfx.reset();
    this.playerCar.updateVisuals(this.carPhysics.getState(), 0.016);
    this.chaseCamera.snapTo(spawn.x, spawn.z, spawn.heading);
    this.syncLighting(0, spawn.x, spawn.z);

    this.lastMissionId = null;
    this.lastMissionHud = this.missions.getHudState();
    this.lastPoliceHud = this.police.getHudState();
    this.lastMinimapCops = [];
    this.lastMinimapCollectibles = this.collectibles.getMinimapMarkers();
    this.lastDistrictId = this.world.getDistrictAt(spawn.x, spawn.z).id;
    this.resetInput();

    const meta = STAGES.find((s) => s.id === stageId);
    if (meta) {
      this.ui.showBanner(
        `STAGE ${meta.number} · ${meta.title.toUpperCase()}`,
        meta.subtitle.toUpperCase(),
        '#f5c249',
        3.2
      );
    }
    return true;
  }

  private retryLastMission(): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.ui.hideOutcomeModal();
    if (this.ui.isPaused()) {
      this.ui.setPaused(false);
    }
    if (this.ui.isGarageOpen()) {
      this.ui.closeGarage();
    }
    if (this.ui.isMissionsOpen()) {
      this.ui.closeMissionsDrawer();
    }

    this.police.clearHeat();
    this.lastPoliceHud = this.police.getHudState();
    this.lastMinimapCops = [];
    this.resetInput();

    const missionId = this.lastMissionId ?? 'sakura-drift';
    const targetMission = this.missions.getAllMissions().find((m) => m.id === missionId);
    if (targetMission) {
      const startX = targetMission.startPoint.x;
      const startZ = targetMission.startPoint.z;
      let heading = this.world.getNearestRoadPoint(startX, startZ).heading;
      const firstTarget =
        targetMission.checkpoints?.[0] ?? targetMission.safehousePoint ?? null;
      if (firstTarget) {
        heading = Math.atan2(firstTarget.x - startX, firstTarget.z - startZ);
      }
      this.carPhysics.reset(startX, startZ, heading);
      this.driftVfx.reset();
      this.playerCar.updateVisuals(this.carPhysics.getState(), 0.016);
      this.chaseCamera.snapTo(startX, startZ, heading);
      this.syncLighting(0, startX, startZ);
      this.missions.startMissionById(targetMission.id);
      this.lastMissionHud = this.missions.getHudState();
      this.lastPoliceHud = this.police.getHudState();
    }
  }

  private dismissOutcome(): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.ui.hideOutcomeModal();
    this.resetInput();
  }

  private restartAtPlaza(): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.ui.hideOutcomeModal();
    if (this.ui.isPaused()) {
      this.ui.setPaused(false);
    }
    if (this.ui.isGarageOpen()) {
      this.ui.closeGarage();
    }
    if (this.ui.isMissionsOpen()) {
      this.ui.closeMissionsDrawer();
    }

    this.police.clearHeat();
    this.lastPoliceHud = this.police.getHudState();
    this.lastMinimapCops = [];

    const spawn = this.world.getSpawnPoint();
    this.carPhysics.reset(spawn.x, spawn.z, spawn.heading);
    this.driftVfx.reset();
    this.playerCar.updateVisuals(this.carPhysics.getState(), 0.016);
    this.chaseCamera.snapTo(spawn.x, spawn.z, spawn.heading);
    this.syncLighting(0, spawn.x, spawn.z);
    this.resetInput();
    this.spawnPopup('PIAZZA TREVI', spawn.x, 2.4, spawn.z, '#f5c249', 1.1);
  }

  // ---------------------------------------------------------------------------
  // Daily Riviera Postcards Progress & Stamp Engine
  // ---------------------------------------------------------------------------

  private advanceDailyGoal(kind: DailyGoalKind, amount: number): DailyPostcardState {
    if (amount <= 0) return this.save.dailyPostcard;
    const daily = buildDailyPostcardState(this.save.dailyPostcard);
    this.save.dailyPostcard = daily;

    let changed = false;
    const v = this.carPhysics.getState();

    for (let i = 0; i < daily.goals.length; i++) {
      const g = daily.goals[i];
      if (g.kind !== kind || g.completed) continue;
      const nextProg = Math.min(g.target, g.progress + Math.round(amount));
      if (nextProg !== g.progress) {
        g.progress = nextProg;
        changed = true;
      }
      if (g.progress >= g.target) {
        g.completed = true;
        changed = true;
        this.addCash(g.reward);
        this.audio.playPostcardStamp();
        this.triggerHaptic('success');
        this.spawnPopup(
          `☀ DAILY GOAL +$${g.reward}!`,
          v.x,
          3.0,
          v.z,
          '#f5c249',
          1.25
        );
      }
    }

    if (
      !daily.bonusClaimed &&
      daily.goals.length === 3 &&
      daily.goals.every((g) => g.completed)
    ) {
      daily.bonusClaimed = true;
      if (!daily.collectedPostcards.includes(daily.postcardId)) {
        daily.collectedPostcards = [...daily.collectedPostcards, daily.postcardId];
      }
      changed = true;
      this.addCash(daily.bonusReward);
      this.audio.playPostcardStamp();
      this.triggerHaptic('success');
      this.driftVfx.spawnBurst(v.x, 1.8, v.z, 0xf5c249, 28);
      this.ui.showBanner(
        'POSTCARD STAMPED!',
        `${daily.postcardTitle.toUpperCase()} · +$${daily.bonusReward.toLocaleString()} APERITIVO BONUS`,
        '#f5c249',
        3.8
      );
    }

    if (changed) {
      saveProgress(this.save);
    }

    return daily;
  }

  // ---------------------------------------------------------------------------
  // Mission Event Handlers
  // ---------------------------------------------------------------------------

  private handleMissionStart(mission: MissionDefinition): void {
    this.lastMissionId = mission.id;
    if (this.ui.isOutcomeModalOpen()) {
      this.ui.hideOutcomeModal();
    }
    this.audio.playMissionStart();
    const { speaker, text } = parseFixerQuote(mission.fixerQuote);
    this.ui.showFixerToast(speaker, text, 5.2);
  }

  private handleMissionComplete(
    mission: MissionDefinition,
    reward: number,
    _timeRemaining: number,
    meta?: MissionCompleteMeta
  ): void {
    const cashMult = this.collectibles.getCashMultiplier();
    const v = this.carPhysics.getState();

    // Credit & clear any live unbanked drift combo on drift/touge/chain mission finish
    if (
      (mission.type === 'drift' || mission.type === 'touge' || mission.type === 'chain') &&
      v.driftCash >= 5
    ) {
      const pendingBank = Math.round(v.driftCash * v.driftMultiplier * cashMult);
      this.addCash(pendingBank);
      if (pendingBank > this.save.bestDrift) {
        this.save.bestDrift = pendingBank;
      }
      this.advanceDailyGoal('drift_cash', pendingBank);
      v.driftCash = 0;
      v.driftMultiplier = 1;
      v.driftRingProgress = 0;
      v.driftDuration = 0;
      v.driftComboTimer = 0;
      this.spawnPopup(
        `BANKED +$${pendingBank.toLocaleString()}!`,
        v.x,
        2.3,
        v.z,
        '#38c6d4',
        1.15
      );
    }

    const finalReward = Math.round(reward * cashMult);
    this.addCash(finalReward);

    const prevCompletedIds = [...this.save.completedMissions];
    const prevCompletedCount = prevCompletedIds.length;
    if (!this.save.completedMissions.includes(mission.id)) {
      this.save.completedMissions = [...this.save.completedMissions, mission.id];
    }
    const unlockedStage2 = didJustUnlockStage2(
      prevCompletedIds,
      this.save.completedMissions
    );
    if (unlockedStage2) {
      this.audio.playPostcardStamp();
      this.ui.showBanner(
        'STAGE 2 UNLOCKED!',
        'DOLOMITES & VENICE — OPEN MISSIONS LOG TO SWITCH!',
        '#f5c249',
        4.4
      );
    }
    const nextCompletedCount = this.save.completedMissions.length;
    if (this.storyTimeMode && nextCompletedCount > prevCompletedCount) {
      if (nextCompletedCount === 3) {
        this.spawnPopup('GOLDEN HOUR UNLOCKED!', v.x, 3.8, v.z, '#f5c249', 1.25);
      } else if (nextCompletedCount === 6) {
        this.spawnPopup('DUSK UNLOCKED!', v.x, 3.8, v.z, '#d9534f', 1.25);
      } else if (nextCompletedCount === 9) {
        this.spawnPopup('MIDNIGHT RIVIERA UNLOCKED!', v.x, 3.8, v.z, '#38c6d4', 1.25);
      }
    }

    if (mission.type === 'race' && (meta?.racePosition === 1 || meta?.racePosition == null)) {
      this.save.racesWon += 1;
    }

    // Update persistent Leaderboard mission records & medal tier
    const earnedMedal =
      meta?.medal ?? computeMedalTier(mission.id, meta?.elapsedSec, meta?.scoreMetric);
    const prevRec: MissionRecord = this.save.missionRecords[mission.id] ?? { completions: 0 };
    const nextRec: MissionRecord = {
      ...prevRec,
      completions: prevRec.completions + 1,
      medal: maxMedalTier(prevRec.medal, earnedMedal),
    };
    if (meta?.elapsedSec && meta.elapsedSec > 0) {
      const rounded = Number(meta.elapsedSec.toFixed(2));
      if (nextRec.bestTimeSec == null || rounded < nextRec.bestTimeSec) {
        nextRec.bestTimeSec = rounded;
      }
    }
    if (meta?.scoreMetric && meta.scoreMetric > 0) {
      const roundedScore = Math.round(meta.scoreMetric);
      if (nextRec.bestScore == null || roundedScore > nextRec.bestScore) {
        nextRec.bestScore = roundedScore;
      }
    }
    this.save.missionRecords = {
      ...this.save.missionRecords,
      [mission.id]: nextRec,
    };

    // Check 4-Chapter Italian Job Story Arc completion bonus
    let chapterClearedBonus: { roman: string; title: string; reward: number } | null = null;
    const chapter = getChapterForMission(mission.id);
    if (chapter && !this.save.claimedChapters.includes(chapter.id)) {
      const allCleared = chapter.missionIds.every((id) =>
        this.save.completedMissions.includes(id)
      );
      if (allCleared) {
        this.save.claimedChapters = [...this.save.claimedChapters, chapter.id];
        this.addCash(chapter.reward);
        chapterClearedBonus = {
          roman: chapter.roman,
          title: chapter.title,
          reward: chapter.reward,
        };
      }
    }

    saveProgress(this.save);
    this.advanceDailyGoal('complete_mission', 1);

    this.audio.playMissionComplete();
    if (chapterClearedBonus) {
      this.audio.playPostcardStamp();
    }
    this.triggerHaptic('success');
    this.driftVfx.spawnBurst(v.x, 1.8, v.z, 0xf5c249, 26);

    const medalStr = formatMedalLabel(earnedMedal);
    this.spawnPopup(
      medalStr ? `${medalStr} · +$${finalReward.toLocaleString()}` : `+$${finalReward.toLocaleString()}`,
      v.x,
      3.1,
      v.z,
      '#f5c249',
      1.35
    );

    if (mission.winQuote) {
      const { speaker, text } = parseFixerQuote(mission.winQuote);
      this.ui.showFixerToast(speaker, text, 4.4);
    }

    if (chapterClearedBonus) {
      this.ui.showBanner(
        `CHAPTER ${chapterClearedBonus.roman} CLEARED!`,
        `${chapterClearedBonus.title.toUpperCase()} · +$${chapterClearedBonus.reward.toLocaleString()} BONUS`,
        '#f5c249',
        4.0
      );
    } else {
      const posNote =
        mission.type === 'race' && meta?.racePosition
          ? ` (${meta.racePosition}${meta.racePosition === 1 ? 'ST' : meta.racePosition === 2 ? 'ND' : 'RD'})`
          : '';
      const ghostNote = meta?.savedNewGhost ? ' · NEW PB GHOST' : '';
      this.ui.showBanner(
        mission.type === 'race' && meta?.racePosition === 1
          ? '1ST PLACE VICTORY!'
          : 'MISSION COMPLETE!',
        `${mission.title.toUpperCase()}${posNote} · ${medalStr} · +$${finalReward.toLocaleString()}${ghostNote}`,
        '#f5c249',
        3.6
      );
    }
  }

  private handleMissionFail(
    mission: MissionDefinition,
    reason: string,
    wasCancelled?: boolean
  ): void {
    if (this.suppressNextFailBanner) return;
    if (wasCancelled || reason.toLowerCase().includes('cancel')) return;

    this.lastMissionId = mission.id;
    this.audio.playBusted();
    this.triggerHaptic('warning');
    this.resetInput();

    const banter = mission.failQuote ? ` — ${mission.failQuote}` : '';
    this.ui.showOutcomeModal({
      kind: 'failed',
      title: 'MISSION FAILED',
      subtitle: `${reason || 'Time ran out before finishing the job.'}${banter}`,
      canRetryMission: true,
      missionTitle: mission.title,
    });
  }

  private handleCheckpointHit(
    _mission: MissionDefinition,
    index: number,
    total: number,
    point: MissionPoint
  ): void {
    this.audio.playCash(true);
    this.driftVfx.spawnBurst(point.x, 1.5, point.z, 0xf5c249, 16);
    this.spawnPopup(
      `CHECKPOINT ${index + 1}/${total}`,
      point.x,
      2.6,
      point.z,
      '#f5c249',
      1.15
    );
  }

  private handleStageAdvance(
    _mission: MissionDefinition,
    stage: number,
    total: number,
    label: string
  ): void {
    this.audio.playMissionStart();
    this.triggerHaptic('medium');
    this.ui.showBanner(`STAGE ${stage}/${total}`, label.toUpperCase(), '#2463a8', 2.4);
  }

  private handleStuntCleared(
    _mission: MissionDefinition,
    cleared: number,
    target: number,
    meters: number,
    _rampName?: string
  ): void {
    this.audio.playCash(true);
    this.triggerHaptic('success');
    const v = this.carPhysics.getState();
    this.spawnPopup(
      `STUNT ${cleared}/${target} (${Math.round(meters)}m)!`,
      v.x,
      3.1,
      v.z,
      '#f5c249',
      1.3
    );
  }

  private handleRaceCountdown(count: number, go: boolean): void {
    this.audio.playCountdown(go);
    this.triggerHaptic(go ? 'medium' : 'light');
    this.ui.showBanner(
      go ? 'GO!' : String(count),
      go ? 'FLOOR IT!' : 'ENGINES READY...',
      go ? '#4f9a6d' : '#f5c249',
      go ? 0.95 : 0.78
    );
  }

  // ---------------------------------------------------------------------------
  // Main Simulation & Render Loop
  // ---------------------------------------------------------------------------

  private update(dt: number): void {
    const isUiBlocking =
      this.mode !== 'playing' ||
      this.ui.isPaused() ||
      this.ui.isGarageOpen() ||
      this.ui.isMissionsOpen() ||
      this.ui.isOutcomeModalOpen();

    if (isUiBlocking && !this.wasUiBlocking) {
      this.resetInput();
    }
    this.wasUiBlocking = isUiBlocking;

    if (this.mode === 'title') {
      this.updateTitleMode(dt);
      this.renderer.render(this.scene, this.chaseCamera.camera);
      return;
    }

    if (isUiBlocking) {
      // Keep lighting, radio & visuals alive while paused / browsing Garage / Jobs / Settings
      const v = this.carPhysics.getState();
      this.syncLighting(dt, v.x, v.z);
      const idleVehicle = createIdleVehicleSnapshot(v);
      this.audio.update(dt, idleVehicle, ZERO_POLICE_HUD, this.activeSpec.tuning.enginePitch,
        this.activeSpec.tuning.supercharged
      );
      this.pushHudSnapshot();
      this.renderer.render(this.scene, this.chaseCamera.camera);
      return;
    }

    // 0. Free 60s Test Drive Countdown
    if (this.testDrive.active) {
      this.testDrive.timeRemaining = Math.max(0, this.testDrive.timeRemaining - dt);
      if (this.testDrive.timeRemaining <= 0) {
        this.endTestDrive(true);
      }
    }

    // 1. Physics Step (merge keyboard + mobile touch inputs, traffic, rivals & jump ramps)
    const prevState = this.carPhysics.getState();
    const inDriftZone = this.world.isInDriftZone(prevState.x, prevState.z);
    const shieldActive = this.collectibles.isShieldActive();
    const upg = this.getActiveUpgrades(this.baseSpec.id);

    const touchInput = this.ui.getTouchInput();
    const stick = this.ui.getStickVector();
    const kbSteerPressed = this.input.left || this.input.right;

    this.mergedInput.throttle = this.input.throttle || touchInput.throttle;
    this.mergedInput.brake = this.input.brake || touchInput.brake;
    this.mergedInput.left = this.input.left || touchInput.left;
    this.mergedInput.right = this.input.right || touchInput.right;
    this.mergedInput.handbrake = this.input.handbrake || touchInput.handbrake;
    this.mergedInput.nitro = this.input.nitro || touchInput.nitro;

    const isAutoGasOnly =
      this.ui.isAutoGasDriving() && !this.input.throttle && !this.mergedInput.nitro;
    this.mergedInput.throttleScale = isAutoGasOnly ? this.settings.autoGasSpeed : 1.0;

    if (kbSteerPressed) {
      this.mergedInput.targetHeading = null;
      this.mergedInput.stickMagnitude = 0;
      this.mergedInput.steerAxis =
        (this.input.left ? 1 : 0) - (this.input.right ? 1 : 0);
    } else if (stick.magnitude > 0.14) {
      // Project active camera direction onto XZ ground plane (works in BOTH Isometric & Chase!)
      this.chaseCamera.camera.getWorldDirection(this.camDirScratch);
      const upLen = Math.hypot(this.camDirScratch.x, this.camDirScratch.z);
      const upX = upLen > 1e-5 ? this.camDirScratch.x / upLen : -Math.SQRT1_2;
      const upZ = upLen > 1e-5 ? this.camDirScratch.z / upLen : -Math.SQRT1_2;
      const rightX = -upZ;
      const rightZ = upX;

      const worldX = rightX * stick.x - upX * stick.y;
      const worldZ = rightZ * stick.x - upZ * stick.y;
      this.mergedInput.targetHeading = Math.atan2(worldX, worldZ);
      this.mergedInput.stickMagnitude = stick.magnitude;
      this.mergedInput.steerAxis = undefined;
    } else {
      this.mergedInput.targetHeading = null;
      this.mergedInput.stickMagnitude = 0;
      this.mergedInput.steerAxis = touchInput.steerAxis;
    }

    // Merge street traffic + active rival racers into reusable obstacle array
    this.combinedTraffic.length = 0;
    const worldTraffic = this.world.getTrafficObstacles();
    for (let i = 0; i < worldTraffic.length; i++) {
      this.combinedTraffic.push(worldTraffic[i]);
    }
    const rivalObstacles = this.missions.getRivalObstacles();
    for (let i = 0; i < rivalObstacles.length; i++) {
      this.combinedTraffic.push(rivalObstacles[i]);
    }

    const phys = this.carPhysics.update(this.mergedInput, dt, this.colliders, {
      inDriftZone,
      shieldActive,
      steeringSensitivity: this.settings.steeringSensitivity,
      driftStyle: this.settings.driftStyle,
      jumpRamps: this.jumpRamps,
      traffic: this.combinedTraffic,
      maxNitro: getEffectiveMaxNitro(upg),
      armorLevel: upg.armor,
    });
    const vState = phys.state;

    // 2. Player Mesh, VFX, Skill Combos, Sky Stunt Rings, Jumps & Collisions
    this.playerCar.updateVisuals(vState, dt);
    this.driftVfx.update(vState, this.activeSpec.tuning.smokeStyle, dt);

    if (phys.multiplierUp >= 3) {
      const burstCol =
        phys.multiplierUp >= 5 ? 0xf5c249 : phys.multiplierUp >= 4 ? 0xd9534f : 0x38c6d4;
      this.driftVfx.spawnBurst(vState.x, vState.y + 1.1, vState.z, burstCol, 10);
    }

    // Skill Combos: TRANSITION & WALL TAP
    if (phys.skillCombo) {
      const combo = phys.skillCombo;
      const mult = this.collectibles.getCashMultiplier();
      const bonus = Math.round(combo.cash * mult);
      if (combo.kind === 'transition') {
        this.save.totalTransitions += 1;
      } else if (combo.kind === 'wallTap') {
        this.save.totalWallTaps += 1;
      }
      this.addCash(bonus);
      if (combo.kind === 'wallTap') {
        this.advanceDailyGoal('wall_tap', 1);
      }
      this.audio.playSkillCombo();
      this.triggerHaptic('medium');
      this.driftVfx.spawnBurst(combo.x, 1.2, combo.z, 0xf5c249, 14);
      const label =
        mult > 1
          ? `${combo.kind === 'wallTap' ? '2X WALL TAP!' : '2X TRANSITION!'} +$${bonus}`
          : combo.label;
      this.spawnPopup(label, combo.x, 2.75, combo.z, '#f5c249', 1.22);
    }

    // Floating Golden Sky Stunt Rings
    const skyRes = this.world.checkSkyRings(vState.x, vState.y, vState.z, vState.isAirborne);
    if (skyRes.ringsHit > 0) {
      const skyCash = Math.round(skyRes.cash * this.collectibles.getCashMultiplier());
      this.save.skyRingsCleared += skyRes.ringsHit;
      this.addCash(skyCash);
      this.advanceDailyGoal('sky_rings', skyRes.ringsHit);
      this.audio.playSkillCombo();
      this.triggerHaptic(skyRes.jackpot ? 'success' : 'medium');
      for (const p of skyRes.hitPositions) {
        this.driftVfx.spawnBurst(p.x, p.y, p.z, 0xf5c249, skyRes.jackpot ? 24 : 14);
      }
      if (skyRes.jackpot) {
        this.ui.showBanner(
          'SKY JACKPOT!',
          `ALL 3 SKY RINGS CLEARED · +$${skyCash.toLocaleString()}`,
          '#f5c249',
          2.6
        );
        this.spawnPopup(
          `SKY JACKPOT! +$${skyCash.toLocaleString()}`,
          vState.x,
          vState.y + 2.9,
          vState.z,
          '#f5c249',
          1.36
        );
      } else {
        this.spawnPopup(
          `SKY RING! +$${skyCash.toLocaleString()}`,
          vState.x,
          vState.y + 2.4,
          vState.z,
          '#f5c249',
          1.18
        );
      }
    }

    // Stunt Ramp Launch
    if (phys.jumpLaunched) {
      this.audio.playJumpLaunch();
      this.triggerHaptic('light');
      this.driftVfx.spawnBurst(vState.x, vState.y + 0.5, vState.z, 0x38c6d4, 12);
      this.spawnPopup('BIG AIR!', vState.x, vState.y + 2.4, vState.z, '#38c6d4', 1.15);
    }

    // Stunt Ramp Landing
    let jumpLandedEvent: { rampId: string | null; meters: number } | null = null;
    if (phys.jumpLandedMeters > 0) {
      jumpLandedEvent = {
        rampId: phys.jumpLandedRampId ?? null,
        meters: phys.jumpLandedMeters,
      };
      const metersRounded = Math.round(phys.jumpLandedMeters);
      const isBig = metersRounded >= 18;
      this.audio.playJumpLand(isBig);
      this.triggerHaptic(isBig ? 'medium' : 'light');
      this.chaseCamera.addShake(Math.min(0.6, metersRounded * 0.015));

      this.save.totalJumps += 1;
      if (phys.jumpLandedMeters > this.save.longestJumpMeters) {
        this.save.longestJumpMeters = Number(phys.jumpLandedMeters.toFixed(1));
      }

      if (metersRounded >= 8) {
        const jumpCash = Math.round(
          metersRounded * 5 * this.collectibles.getCashMultiplier()
        );
        this.addCash(jumpCash);
        this.advanceDailyGoal('jump_ramp', 1);
        this.driftVfx.spawnBurst(
          vState.x,
          1.1,
          vState.z,
          isBig ? 0xf5c249 : 0x38c6d4,
          isBig ? 18 : 11
        );
        this.spawnPopup(
          `${metersRounded}m JUMP! +$${jumpCash.toLocaleString()}`,
          vState.x,
          2.6,
          vState.z,
          isBig ? '#f5c249' : '#38c6d4',
          isBig ? 1.28 : 1.1
        );
      } else {
        saveProgress(this.save);
      }
    }

    // Traffic & Rival Bumps
    if (phys.trafficHit) {
      const hit = phys.trafficHit;
      if (hit.id.startsWith('rival:')) {
        this.missions.notifyRivalHit(hit.id, hit.pushX, hit.pushZ);
      } else {
        this.world.notifyTrafficHit(hit.id, hit.pushX, hit.pushZ);
        this.audio.playHorn();
        if (hit.intensity > 0.45) {
          this.police.addHeat(0, 0.25);
        }
      }
      this.audio.playCrash(Math.max(0.28, hit.intensity));
      this.chaseCamera.addShake(Math.max(0.25, hit.intensity * 0.75));
      if (hit.intensity > 0.4) {
        this.triggerHaptic('heavy');
      }
      this.driftVfx.spawnCollisionSparks(
        vState.x,
        1.0,
        vState.z,
        hit.pushX,
        hit.pushZ,
        Math.max(0.35, hit.intensity)
      );
    }

    // Wall collisions
    if (phys.collisionIntensity > 0.12) {
      this.audio.playCrash(phys.collisionIntensity);
      this.chaseCamera.addShake(phys.collisionIntensity * 0.85);
      if (phys.collisionIntensity > 0.45) {
        this.triggerHaptic('heavy');
      }
      if (phys.collisionPoint && phys.collisionNormal) {
        this.driftVfx.spawnCollisionSparks(
          phys.collisionPoint.x,
          0.9,
          phys.collisionPoint.z,
          phys.collisionNormal.x,
          phys.collisionNormal.z,
          phys.collisionIntensity
        );
      }
    }

    if (phys.driftCancelled && phys.cancelledCash >= 25) {
      this.spawnPopup('DRIFT LOST!', vState.x, 2.6, vState.z, '#d9534f', 1.05);
    }

    // Drift banking
    let bankedDriftCash = 0;
    if (phys.bankedCash > 0) {
      const mult = this.collectibles.getCashMultiplier();
      bankedDriftCash = Math.round(phys.bankedCash * mult);
      this.addCash(bankedDriftCash);

      if (bankedDriftCash > this.save.bestDrift) {
        this.save.bestDrift = bankedDriftCash;
        saveProgress(this.save);
      }
      this.advanceDailyGoal('drift_cash', bankedDriftCash);

      this.audio.playDriftBank(phys.bankedMultiplier);
      this.triggerHaptic(phys.bankedMultiplier >= 4 ? 'medium' : 'light');
      const bankBurstHex =
        mult > 1 || phys.bankedMultiplier >= 5
          ? 0xf5c249
          : phys.bankedMultiplier >= 4
            ? 0xd9534f
            : 0x38c6d4;
      this.driftVfx.spawnBurst(vState.x, 1.35, vState.z, bankBurstHex, 14);

      const popupColor =
        mult > 1 || phys.bankedMultiplier >= 4 ? '#f5c249' : '#38c6d4';
      const label =
        mult > 1
          ? `2X BANKED +$${bankedDriftCash.toLocaleString()}!`
          : `BANKED +$${bankedDriftCash.toLocaleString()}!`;
      this.spawnPopup(label, vState.x, 2.7, vState.z, popupColor, 1.25);
    }

    // 3. World Props, Street Traffic, Pedestrians & Ambient Life
    const worldRes = this.world.update(dt, {
      x: vState.x,
      z: vState.z,
      vx: vState.vx,
      vz: vState.vz,
      speed: vState.speed,
      isDrifting: vState.isDrifting,
      driftAngleDeg: vState.driftAngleDeg,
    });
    this.lastSpeechBubbles = worldRes.speechBubbles;

    if (worldRes.smashedCount > 0) {
      this.save.propsSmashed += worldRes.smashedCount;
      const smashEarned = Math.round(
        worldRes.smashCash * this.collectibles.getCashMultiplier()
      );
      if (smashEarned > 0) {
        this.addCash(smashEarned);
      } else {
        saveProgress(this.save);
      }
      this.advanceDailyGoal('smash_props', worldRes.smashedCount);
      this.audio.playSmash();
      this.triggerHaptic('light');
      this.chaseCamera.addShake(Math.min(0.45, 0.16 * worldRes.smashedCount));
      this.police.addHeat(0, 0.2 * worldRes.smashedCount);

      for (const pos of worldRes.smashPositions) {
        this.driftVfx.spawnBurst(pos.x, 0.85, pos.z, 0xe09f24, 9);
      }
      const firstPos = worldRes.smashPositions[0] ?? { x: vState.x, z: vState.z };
      this.spawnPopup(`+$${smashEarned}`, firstPos.x, 1.9, firstPos.z, '#f5c249', 0.95);
    }

    // 4. Collectibles & Power-Ups
    const collRes = this.collectibles.update(dt, vState.x, vState.z);
    this.lastBuffs = collRes.buffs;
    this.lastMinimapCollectibles = collRes.minimapMarkers;

    if (collRes.cashCollected > 0) {
      this.addCash(collRes.cashCollected);
      this.audio.playCash(collRes.cashCollected >= 150);
      if (collRes.cashPickupCount > 0) {
        this.advanceDailyGoal('collect_bullion', collRes.cashPickupCount);
      }
      for (const pos of collRes.cashPickupPositions) {
        this.driftVfx.spawnBurst(pos.x, 1.2, pos.z, 0xf5c249, 10);
      }
    }

    if (collRes.nitroAdded > 0) {
      this.carPhysics.addNitro(collRes.nitroAdded);
    }

    if (collRes.heatClearedStars > 0) {
      this.police.reduceHeat(collRes.heatClearedStars);
    }

    for (const pu of collRes.powerUpsCollected) {
      this.audio.playPowerUp(pu.type);
      this.triggerHaptic('light');
      this.driftVfx.spawnBurst(pu.x, 1.4, pu.z, parseHexNumber(pu.color, 0x38c6d4), 16);
    }

    if (collRes.popups.length > 0) {
      for (const p of collRes.popups) {
        this.pushPopup(p);
      }
    }

    // 5. Police AI, Chases, Takedowns, Evasion & Busts
    const policeRes = this.police.update(
      dt,
      {
        x: vState.x,
        z: vState.z,
        vx: vState.vx,
        vz: vState.vz,
        heading: vState.heading,
        speed: vState.speed,
        speedKmh: vState.speedKmh,
        isBoosting: vState.isBoosting,
        mass: this.activeSpec.tuning.mass,
      },
      this.colliders
    );
    this.lastPoliceHud = policeRes.hud;
    this.lastMinimapCops = policeRes.cops;

    if (policeRes.takedowns && policeRes.takedowns.length > 0) {
      for (const td of policeRes.takedowns) {
        const bonus = Math.round(250 * this.collectibles.getCashMultiplier());
        this.save.totalTakedowns += 1;
        this.addCash(bonus);
        this.audio.playSkillCombo();
        this.triggerHaptic('heavy');
        this.chaseCamera.addShake(0.65);
        this.driftVfx.spawnBurst(td.x, 1.3, td.z, 0xd9534f, 22);
        this.spawnPopup(
          `POLIZIA TAKEDOWN! +$${bonus.toLocaleString()}`,
          td.x,
          2.9,
          td.z,
          '#f5c249',
          1.3
        );
      }
    }

    if (policeRes.copBumpIntensity > 0) {
      this.carPhysics.applyImpulse(policeRes.playerPushX, policeRes.playerPushZ);
      this.audio.playCrash(Math.max(0.35, policeRes.copBumpIntensity));
      this.chaseCamera.addShake(Math.max(0.38, policeRes.copBumpIntensity * 0.9));
      if (policeRes.copBumpIntensity > 0.35) {
        this.triggerHaptic('heavy');
      }
      if (policeRes.bumpPoint) {
        this.driftVfx.spawnCollisionSparks(
          policeRes.bumpPoint.x,
          1.0,
          policeRes.bumpPoint.z,
          policeRes.playerPushX,
          policeRes.playerPushZ,
          policeRes.copBumpIntensity
        );
      }
    }

    if (policeRes.escaped && policeRes.escapeBonus > 0) {
      this.save.copsEvaded += 1;
      const bonus = Math.round(
        policeRes.escapeBonus * this.collectibles.getCashMultiplier()
      );
      this.addCash(bonus);
      this.audio.playMissionComplete();
      this.triggerHaptic('success');
      this.driftVfx.spawnBurst(vState.x, 1.6, vState.z, 0x4f9a6d, 20);
      this.spawnPopup(`+$${bonus.toLocaleString()}`, vState.x, 2.8, vState.z, '#4f9a6d', 1.3);
      this.ui.showBanner(
        'CLEAN GETAWAY!',
        `ESCAPED ${policeRes.escapedStars}★ HEAT · +$${bonus.toLocaleString()}`,
        '#4f9a6d',
        3.2
      );
    }

    // 6. Missions Update (runs before bust clears heat so active mission fails cleanly)
    const interact = this.interactPressed;
    this.interactPressed = false;
    const activeBeforeBust = policeRes.busted ? this.missions.getActiveMission() : null;

    if (policeRes.busted) {
      this.suppressNextFailBanner = true;
    }

    const liveDriftPending =
      vState.driftCash > 0
        ? Math.round(
            vState.driftCash *
              vState.driftMultiplier *
              this.collectibles.getCashMultiplier()
          )
        : 0;

    this.lastMissionHud = this.missions.update(dt, {
      playerX: vState.x,
      playerZ: vState.z,
      playerVx: vState.vx,
      playerVz: vState.vz,
      playerHeading: vState.heading,
      playerSpeedKmh: vState.speedKmh,
      wantedStars: policeRes.hud.wantedStars,
      interactPressed: interact,
      autoStartOnDriveThrough: this.settings.autoStartMissions,
      bankedDriftCash,
      liveDriftPending,
      smashedCount: worldRes.smashedCount,
      jumpLanded: jumpLandedEvent,
      busted: policeRes.busted,
      completedIds: this.save.completedMissions,
    });

    this.suppressNextFailBanner = false;

    if (policeRes.busted) {
      this.handleBusted(vState.x, vState.z, activeBeforeBust);
    }

    // 7. Camera, Day/Sunset/Night Lighting, Audio, Popups & HUD
    const finalState = this.carPhysics.getState();
    this.chaseCamera.update(finalState, dt);
    this.syncLighting(dt, finalState.x, finalState.z);
    this.audio.update(dt, finalState, this.lastPoliceHud, this.activeSpec.tuning.enginePitch,
        this.activeSpec.tuning.supercharged
      );
    this.updatePopups(dt);

    const district = this.world.getDistrictAt(finalState.x, finalState.z);
    if (district.id !== this.lastDistrictId) {
      this.lastDistrictId = district.id;
    }

    this.pushHudSnapshot();
    this.renderer.render(this.scene, this.chaseCamera.camera);
  }

  private updateTitleMode(dt: number): void {
    const v = this.carPhysics.getState();
    this.world.update(dt, {
      x: v.x,
      z: v.z,
      vx: 0,
      vz: 0,
      speed: 0,
      isDrifting: false,
      driftAngleDeg: 0,
    });
    this.collectibles.update(dt, 99999, 99999);
    this.chaseCamera.updateTitleOrbit(dt, ROUNDABOUT_CENTER.x, ROUNDABOUT_CENTER.z);
    this.syncLighting(dt, ROUNDABOUT_CENTER.x, ROUNDABOUT_CENTER.z);

    const idleVehicle = createIdleVehicleSnapshot(v);
    this.audio.update(dt, idleVehicle, ZERO_POLICE_HUD, this.activeSpec.tuning.enginePitch,
        this.activeSpec.tuning.supercharged
      );
    const audioStatus = this.audio.getAudioStatus();
    this.ui.setTitleMusicState(audioStatus.titleMusicPlaying, audioStatus.muted);
    this.pushHudSnapshot();
  }

  private handleBusted(
    x: number,
    z: number,
    failedMission: MissionDefinition | null = null
  ): void {
    const bail = Math.min(150, this.save.cash);
    if (bail > 0) {
      this.save.cash = Math.max(0, this.save.cash - bail);
      saveProgress(this.save);
    }

    if (failedMission) {
      this.lastMissionId = failedMission.id;
    }

    this.audio.playBusted();
    this.triggerHaptic('warning');
    this.police.clearHeat();
    this.lastPoliceHud = this.police.getHudState();
    this.lastMinimapCops = [];

    const safe = this.world.getNearestRoadPoint(x, z);
    this.carPhysics.reset(safe.x, safe.z, safe.heading);
    this.driftVfx.reset();
    this.playerCar.updateVisuals(this.carPhysics.getState(), 0.016);
    this.chaseCamera.snapTo(safe.x, safe.z, safe.heading);
    this.syncLighting(0, safe.x, safe.z);
    this.resetInput();

    const bailText =
      bail > 0
        ? `Paid $${bail} bail · Wanted heat cleared`
        : 'Released with a warning · Wanted heat cleared';
    const banter = failedMission?.bustedQuote ? ` — ${failedMission.bustedQuote}` : '';

    this.ui.showOutcomeModal({
      kind: 'busted',
      title: 'BUSTED!',
      subtitle: failedMission
        ? `${failedMission.title} failed · ${bailText}${banter}`
        : bailText,
      canRetryMission: Boolean(failedMission),
      missionTitle: failedMission?.title,
    });
  }

  // ---------------------------------------------------------------------------
  // HUD Snapshot, Popups & Lighting Helpers
  // ---------------------------------------------------------------------------

  private buildNightSky(): void {
    const starCount = 180;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      // Deterministic pseudo-random stars on upper dome far above city
      const seedA = Math.sin(i * 12.9898) * 43758.5453;
      const seedB = Math.sin(i * 78.233) * 19341.1234;
      const u = seedA - Math.floor(seedA);
      const w = seedB - Math.floor(seedB);
      const theta = u * Math.PI * 2;
      const radius = 140 + w * 240;
      positions[i * 3] = Math.cos(theta) * radius;
      positions[i * 3 + 1] = 115 + ((i * 17) % 65);
      positions[i * 3 + 2] = Math.sin(theta) * radius;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const stars = new THREE.Points(starGeo, this.starMat);
    stars.frustumCulled = false;
    this.nightSkyGroup.add(stars);

    const moonGeo = new THREE.SphereGeometry(9.5, 16, 12);
    const moon = new THREE.Mesh(moonGeo, this.moonMat);
    moon.position.set(-145, 138, -120);
    moon.frustumCulled = false;
    this.nightSkyGroup.add(moon);
    this.nightSkyGroup.visible = false;
  }

  private resolveStoryTimePhase(): {
    mode: TimeOfDay;
    duskBlend: number;
    label: string;
  } {
    const count = this.save.completedMissions.length;
    if (count <= 2) return { mode: 'day', duskBlend: 0, label: 'DAY' };
    if (count <= 5) return { mode: 'sunset', duskBlend: 0, label: 'GOLDEN HOUR' };
    if (count <= 8) return { mode: 'sunset', duskBlend: 0.6, label: 'DUSK' };
    return { mode: 'night', duskBlend: 0, label: 'NIGHT' };
  }

  private syncLighting(dt: number, focusX: number, focusZ: number): void {
    const snap = 2.0;
    const sx = Math.round(focusX / snap) * snap;
    const sz = Math.round(focusZ / snap) * snap;
    this.sunLight.target.position.set(sx, 0, sz);
    this.sunLight.target.updateMatrixWorld();

    const story = this.storyTimeMode ? this.resolveStoryTimePhase() : null;
    const effectiveMode: TimeOfDay = story ? story.mode : this.settings.timeOfDay;

    const lightRes = this.world.updateLighting(
      dt,
      effectiveMode,
      this.sunLight,
      this.hemiLight,
      this.scene
    );

    let effectiveDarkness = lightRes.darkness;
    let effectiveLabel = story ? story.label : lightRes.phaseLabel;

    if (story && story.duskBlend > 0) {
      const k = story.duskBlend;
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.lerp(this.duskSkyColor, k);
      }
      if (this.scene.fog instanceof THREE.Fog || this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.lerp(this.duskFogColor, k);
      }
      this.sunLight.color.lerp(this.duskSunColor, k);
      this.sunLight.intensity *= 1 - k * 0.35;
      this.hemiLight.color.lerp(this.duskHemiSky, k);
      this.hemiLight.groundColor.lerp(this.duskHemiGround, k);
      effectiveDarkness = Math.min(1, lightRes.darkness + k * 0.42);
      effectiveLabel = 'DUSK';
    }

    this.lastDarkness = effectiveDarkness;
    this.lastTimePhase = effectiveLabel;
    this.ambientFill.intensity = 0.16 - effectiveDarkness * 0.1;

    // Fade stars & moon smoothly during Dusk (0.65+) and Full Night
    const skyOpacity =
      effectiveDarkness > 0.62 ? Math.min(1, (effectiveDarkness - 0.62) / 0.35) : 0;
    this.nightSkyGroup.visible = skyOpacity > 0.01;
    if (this.nightSkyGroup.visible) {
      this.nightSkyGroup.position.set(focusX, 0, focusZ);
      this.starMat.opacity = skyOpacity * 0.9;
      this.moonMat.opacity = skyOpacity * 0.95;
    }

    this.playerCar.setNightMode(effectiveDarkness);
    this.driftVfx.setNightMode(effectiveDarkness);
    this.missions.setNightMode(effectiveDarkness);
    for (let i = 0; i < this.policeHandles.length; i++) {
      this.policeHandles[i].setNightMode(effectiveDarkness);
    }
  }

  private pushHudSnapshot(): void {
    const vState = this.carPhysics.getState();
    const district = this.world.getDistrictAt(vState.x, vState.z);
    const minimapStatic = this.world.getMinimapStaticData();
    const beacons = this.missions.getMinimapBeacons(this.save.completedMissions);
    const activeTarget = this.missions.getActiveTarget();
    const zoneRing = this.missions.getActiveZoneRing();
    const safehouse = this.missions.getMinimapSafehouse();
    const rivals = this.missions.getMinimapRivals();
    const ramps = this.world.getMinimapRamps();
    const traffic = this.world.getMinimapTraffic();
    const radioState = this.audio.getRadioState();

    const nearBeacon = !this.lastMissionHud.active
      ? this.missions.getPromptBeacon()
      : null;

    const nearbyMissionPrompt = nearBeacon
      ? this.ui.isTouchControlsVisible()
        ? `${nearBeacon.title.toUpperCase()} ($${nearBeacon.reward.toLocaleString()})`
        : `PRESS [F] — ${nearBeacon.title.toUpperCase()} ($${nearBeacon.reward.toLocaleString()})`
      : null;

    const nextStory = getNextStoryMission(this.save.completedMissions);
    const nextStoryDef = nextStory
      ? this.missions.getAllMissions().find((m) => m.id === nextStory.id)
      : null;
    const nextStoryMission =
      nextStory && nextStoryDef
        ? {
            id: nextStory.id,
            title: nextStoryDef.title,
            chapterLabel: `CH. ${nextStory.chapter.roman}`,
          }
        : null;

    const snapshot: HudSnapshot = {
      vehicle: vState,
      cash: this.save.cash,
      sessionCash: this.sessionCash,
      bestDrift: this.save.bestDrift,
      district: district.id,
      districtLabel: district.label,
      mission: this.lastMissionHud,
      police: this.lastPoliceHud,
      radio: radioState,
      buffs: this.lastBuffs,
      activeCarName: this.baseSpec.name,
      minimap: {
        roads: minimapStatic.roads,
        roundabouts: minimapStatic.roundabouts,
        waterZones: minimapStatic.waterZones,
        player: {
          x: vState.x,
          z: vState.z,
          heading: vState.heading,
        },
        beacons,
        activeTarget,
        zoneRing,
        safehouse,
        cops: this.lastMinimapCops,
        rivals,
        ramps,
        traffic,
        collectibles: this.lastMinimapCollectibles,
      },
      speechBubbles: this.lastSpeechBubbles,
      popups: this.popups,
      nearbyMissionPrompt,
      testDrive: {
        ...this.testDrive,
        usedThisSession: [...this.testDrive.usedThisSession],
        cooldowns: { ...(this.testDrive.cooldowns ?? {}) },
      },
      dailyPostcard: this.save.dailyPostcard,
      nextStoryMission,
    };

    const availableMissions = this.missions.getMissionListForUI(
      this.save.completedMissions
    );

    this.ui.update(
      snapshot,
      this.chaseCamera.camera,
      this.width,
      this.height,
      availableMissions,
      this.save,
      CARS,
      this.settings
    );
  }

  private addCash(amount: number): void {
    const clean = Math.floor(amount);
    if (clean <= 0) return;
    this.save.cash += clean;
    this.save.totalEarned += clean;
    this.sessionCash += clean;
    saveProgress(this.save);
  }

  private spawnPopup(
    text: string,
    x: number,
    y: number,
    z: number,
    color: string,
    scale = 1
  ): void {
    this.pushPopup({
      id: `pop-${++this.popupSeq}`,
      text,
      x,
      y,
      z,
      color,
      scale,
      age: 0,
      duration: 1.45,
    });
  }

  private pushPopup(popup: FloatingPopupData): void {
    this.popups.push(popup);
    if (this.popups.length > MAX_POPUPS) {
      this.popups.splice(0, this.popups.length - MAX_POPUPS);
    }
  }

  private updatePopups(dt: number): void {
    let writeIdx = 0;
    for (let i = 0; i < this.popups.length; i++) {
      const p = this.popups[i];
      p.age += dt;
      if (p.age < p.duration) {
        this.popups[writeIdx++] = p;
      }
    }
    this.popups.length = writeIdx;
  }

  // ---------------------------------------------------------------------------
  // Input, Window & Native App Lifecycle Events
  // ---------------------------------------------------------------------------

  private resetInput(): void {
    this.input.throttle = false;
    this.input.brake = false;
    this.input.left = false;
    this.input.right = false;
    this.input.handbrake = false;
    this.input.nitro = false;
    this.interactPressed = false;
    this.ui.resetTouchInputs();
  }

  private handleHardwareBackButton(): boolean {
    if (this.ui.isMissionsLogOpen()) {
      this.ui.closeMissionsLog();
      this.audio.playUiClick();
      this.resetInput();
      return true;
    }
    if (this.ui.isGuideOpen()) {
      this.ui.closeGuide();
      this.audio.playUiClick();
      this.resetInput();
      return true;
    }
    if (this.mode === 'title') {
      return false;
    }
    if (this.ui.isOutcomeModalOpen()) {
      this.dismissOutcome();
      return true;
    }
    if (this.ui.isGarageOpen()) {
      this.ui.closeGarage();
      this.audio.playUiClick();
      this.resetInput();
      return true;
    }
    if (this.ui.isMissionsOpen()) {
      this.ui.closeMissionsDrawer();
      this.audio.playUiClick();
      this.resetInput();
      return true;
    }
    if (this.ui.isPaused()) {
      this.ui.setPaused(false);
      this.audio.playUiClick();
      this.resetInput();
      return true;
    }
    this.ui.setPaused(true);
    this.audio.playUiClick();
    this.resetInput();
    return true;
  }

  private onKeyDown(e: KeyboardEvent): void {
    const code = e.code;

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (this.mode === 'title') {
      if (!e.repeat && (code === 'Enter' || code === 'Space')) {
        this.startGame();
      } else if (!e.repeat && code === 'KeyM') {
        this.audio.unlock();
        this.audio.toggleMute();
      }
      return;
    }

    this.audio.unlock();

    if (!e.repeat) {
      if (this.ui.isOutcomeModalOpen()) {
        if (code === 'Escape') {
          this.dismissOutcome();
        } else if (code === 'KeyM') {
          this.audio.toggleMute();
        }
        return;
      }

      if (code === 'Escape' || code === 'KeyP') {
        if (this.ui.isGarageOpen()) {
          this.ui.closeGarage();
          this.audio.playUiClick();
          this.resetInput();
        } else if (this.ui.isMissionsOpen()) {
          this.ui.closeMissionsDrawer();
          this.audio.playUiClick();
          this.resetInput();
        } else {
          const nextPaused = !this.ui.isPaused();
          this.ui.setPaused(nextPaused);
          this.audio.playUiClick();
          if (nextPaused) this.resetInput();
        }
        return;
      }

      if (code === 'KeyG') {
        if (this.ui.isGarageOpen()) {
          this.ui.closeGarage();
          this.audio.playUiClick();
        } else {
          if (this.ui.isPaused()) {
            this.ui.setPaused(false);
          }
          if (this.ui.isMissionsOpen()) {
            this.ui.closeMissionsDrawer();
          }
          this.resetInput();
          this.ui.openGarage(this.save, CARS);
          this.audio.playUiClick();
        }
        return;
      }

      if (code === 'KeyC') {
        this.toggleCameraMode();
        return;
      }

      if (code === 'KeyM') {
        this.audio.toggleMute();
        return;
      }

      if (code === 'KeyQ') {
        this.audio.prevStation();
        return;
      }

      if (code === 'KeyE') {
        this.audio.nextStation();
        return;
      }

      if (!this.ui.isPaused() && !this.ui.isGarageOpen() && !this.ui.isMissionsOpen()) {
        if (code === 'KeyF') {
          this.interactPressed = true;
          return;
        }
        if (code === 'KeyR') {
          this.resetCarToNearestRoad();
          return;
        }
      }
    }

    if (
      this.ui.isPaused() ||
      this.ui.isGarageOpen() ||
      this.ui.isMissionsOpen() ||
      this.ui.isOutcomeModalOpen()
    ) {
      return;
    }

    switch (code) {
      case 'KeyW':
      case 'ArrowUp':
        this.input.throttle = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.input.brake = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.input.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.input.right = true;
        break;
      case 'Space':
        this.input.handbrake = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.input.nitro = true;
        break;
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.input.throttle = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.input.brake = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.input.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.input.right = false;
        break;
      case 'Space':
        this.input.handbrake = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.input.nitro = false;
        break;
    }
  }

  private onResize(): void {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const rawW = this.container.clientWidth || vv?.width || window.innerWidth;
    const rawH = this.container.clientHeight || vv?.height || window.innerHeight;
    this.width = Math.max(1, Math.round(rawW));
    this.height = Math.max(1, Math.round(rawH));

    const maxDpr = this.isMobile ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(this.width, this.height);
    this.chaseCamera.resize(this.width, this.height);
  }

  private onOrientationChange(): void {
    this.onResize();
    if (this.orientationResizeTimer !== null) {
      window.clearTimeout(this.orientationResizeTimer);
    }
    this.orientationResizeTimer = window.setTimeout(() => {
      this.orientationResizeTimer = null;
      if (!this.disposed) {
        this.onResize();
      }
    }, 140);
  }

  private onVisibilityChange(): void {
    this.handleAppActiveChange(!document.hidden);
  }

  private handleAppActiveChange(isActive: boolean): void {
    if (!isActive) {
      this.resetInput();
      if (!this.audio.isMuted()) {
        this.audio.toggleMute();
        this.mutedForBackground = true;
      }
      return;
    }

    this.lastTimestamp = performance.now();
    if (this.mutedForBackground) {
      this.mutedForBackground = false;
      if (this.audio.isMuted()) {
        this.audio.toggleMute();
      }
    }
    this.audio.unlock();
    this.onResize();
  }

  private triggerHaptic(kind: HapticKind): void {
    nativeTriggerHaptic(kind);
  }

  // ---------------------------------------------------------------------------
  // QA / Debug Hook
  // ---------------------------------------------------------------------------

  private installDebugHook(): void {
    window.__DRIFT_GAME__ = {
      getState: () => {
        const v = this.carPhysics.getState();
        const district = this.world.getDistrictAt(v.x, v.z);
        return {
          mode: this.mode,
          paused: this.ui.isPaused(),
          garageOpen: this.ui.isGarageOpen(),
          missionsOpen: this.ui.isMissionsOpen(),
          outcomeModalOpen: this.ui.isOutcomeModalOpen(),
          isMobile: this.isMobile,
          isNativeApp: isNativeApp(),
          nativePlatform: getNativePlatform(),
          deviceViewportClass: getDeviceViewportClass(),
          touchControlsVisible: this.ui.isTouchControlsVisible(),
          touchSteeringMode: this.ui.getSteeringMode(),
          cameraMode: this.chaseCamera.getMode(),
          darkness: Number(this.lastDarkness.toFixed(3)),
          timePhase: this.lastTimePhase,
          storyTimeMode: this.storyTimeMode,
          settings: { ...this.settings },
          fps: Math.round(this.smoothedFps),
          cash: this.save.cash,
          sessionCash: this.sessionCash,
          bestDrift: this.save.bestDrift,
          longestJumpMeters: this.save.longestJumpMeters,
          totalJumps: this.save.totalJumps,
          racesWon: this.save.racesWon,
          copsEvaded: this.save.copsEvaded,
          propsSmashed: this.save.propsSmashed,
          totalTakedowns: this.save.totalTakedowns,
          totalWallTaps: this.save.totalWallTaps,
          totalTransitions: this.save.totalTransitions,
          skyRingsCleared: this.save.skyRingsCleared,
          claimedChapters: [...this.save.claimedChapters],
          dailyPostcard: {
            ...this.save.dailyPostcard,
            goals: this.save.dailyPostcard.goals.map((g) => ({ ...g })),
            collectedPostcards: [...this.save.dailyPostcard.collectedPostcards],
          },
          testDrive: {
            ...this.testDrive,
            usedThisSession: [...this.testDrive.usedThisSession],
            cooldowns: { ...(this.testDrive.cooldowns ?? {}) },
          },
          stageId: this.stageId,
          district: district.id,
          districtLabel: district.label,
          activeCarId: this.baseSpec.id,
          activeCarName: this.baseSpec.name,
          activeCarUpgrades: { ...this.getActiveUpgrades(this.baseSpec.id) },
          activeCarCustom: { ...this.getActiveCustom(this.baseSpec.id) },
          unlockedCars: [...this.save.unlockedCars],
          completedMissions: [...this.save.completedMissions],
          missionRecords: { ...this.save.missionRecords },
          vehicle: { ...v },
          mission: { ...this.lastMissionHud },
          minimapActiveTarget: this.missions.getActiveTarget(),
          minimapZoneRing: this.missions.getActiveZoneRing(),
          minimapSafehouse: this.missions.getMinimapSafehouse(),
          police: { ...this.lastPoliceHud },
          radio: this.audio.getRadioState(),
          audioStatus: this.audio.getAudioStatus(),
          buffs: { ...this.lastBuffs },
          speechBubbleCount: this.lastSpeechBubbles.length,
          popupCount: this.popups.length,
          colliderCount: this.colliders.length,
          trafficCount: this.world.getTrafficObstacles().length,
          rampCount: this.jumpRamps.length,
          rivalCount: this.missions.getMinimapRivals().length,
          inDriftZone: this.world.isInDriftZone(v.x, v.z),
          onRoad: this.world.isOnRoad(v.x, v.z),
          rendererInfo: {
            calls: this.renderer.info.render.calls,
            triangles: this.renderer.info.render.triangles,
            geometries: this.renderer.info.memory.geometries,
            textures: this.renderer.info.memory.textures,
          },
        };
      },
      startGame: () => this.startGame(),
      startMission: (id: string) => {
        if (this.mode !== 'playing') {
          this.startGame();
        }
        this.startMissionFromUI(id);
        return this.missions.isActive();
      },
      setStage: (stageId: StageId) => this.setStage(stageId),
      restartMission: () => this.restartMission(),
      quitToMap: () => this.quitToMap(),
      getMissions: () =>
        this.missions.getAllMissions().map((m) => ({
          id: m.id,
          title: m.title,
          type: m.type,
          reward: m.reward,
        })),
      getRamps: () => this.jumpRamps.map((r) => ({ ...r })),
      setTouchControlsVisible: (visible: boolean) => {
        this.ui.setTouchControlsVisible(visible);
      },
      getTouchSteeringMode: () => this.ui.getSteeringMode(),
      setTouchSteeringMode: (mode: TouchSteeringMode) => {
        this.ui.setSteeringMode(mode);
      },
      getSettings: () => ({ ...this.settings }),
      updateSettings: (partial: Partial<GameSettings>) => this.updateSettings(partial),
      setCameraMode: (mode: CameraMode) => {
        this.updateSettings({ cameraMode: mode });
      },
      setTimeOfDay: (mode: TimeOfDay) => {
        this.storyTimeMode = false;
        this.updateSettings({ timeOfDay: mode });
      },
      setStoryTimeMode: (enabled: boolean) => {
        this.storyTimeMode = enabled;
      },
      setDriftStyle: (style: DriftStyle) => {
        this.updateSettings({ driftStyle: style });
      },
      grantCash: (amount: number) => {
        if (Number.isFinite(amount) && amount > 0) {
          this.addCash(amount);
        }
        return this.save.cash;
      },
      clearHeat: () => {
        this.police.clearHeat();
        this.lastPoliceHud = this.police.getHudState();
        this.lastMinimapCops = [];
      },
      startTestDrive: (carId: string) => {
        if (this.mode !== 'playing') {
          this.startGame();
        }
        return this.startTestDrive(carId);
      },
      endTestDrive: () => this.endTestDrive(false),
      advanceDailyGoal: (kind: DailyGoalKind, amount: number) =>
        this.advanceDailyGoal(kind, amount),
      triggerBackButton: () => this.handleHardwareBackButton(),
      teleportToRamp: (index = 0) => {
        if (this.mode !== 'playing') {
          this.startGame();
        }
        const ramp = this.jumpRamps[index] ?? this.jumpRamps[0];
        if (!ramp) return false;
        const fwdX = Math.sin(ramp.heading);
        const fwdZ = Math.cos(ramp.heading);
        const startX = ramp.x - fwdX * 16;
        const startZ = ramp.z - fwdZ * 16;
        this.carPhysics.reset(startX, startZ, ramp.heading);
        const v = this.carPhysics.getState();
        const launchSpeed = Math.max(ramp.minSpeed + 18, 40);
        v.vx = fwdX * launchSpeed;
        v.vz = fwdZ * launchSpeed;
        v.speed = launchSpeed;
        v.forwardSpeed = launchSpeed;
        v.speedKmh = Math.round(launchSpeed * 2.15);
        this.driftVfx.reset();
        this.playerCar.updateVisuals(v, 0.016);
        this.chaseCamera.snapTo(startX, startZ, ramp.heading);
        this.syncLighting(0, startX, startZ);
        return true;
      },
      triggerTestFail: () => {
        if (this.mode !== 'playing') {
          this.startGame();
        }
        let mission = this.missions.getActiveMission();
        if (!mission) {
          this.missions.startMissionById('sakura-drift');
          mission = this.missions.getActiveMission();
        }
        if (mission) {
          this.lastMissionId = mission.id;
          this.suppressNextFailBanner = true;
          this.missions.cancelMission();
          this.suppressNextFailBanner = false;
          this.lastMissionHud = this.missions.getHudState();
          this.handleMissionFail(mission, 'Time ran out!', false);
        }
      },
      triggerTestBusted: () => {
        if (this.mode !== 'playing') {
          this.startGame();
        }
        const activeBeforeBust = this.missions.getActiveMission();
        if (activeBeforeBust) {
          this.suppressNextFailBanner = true;
          this.missions.notifyBusted();
          this.suppressNextFailBanner = false;
          this.lastMissionHud = this.missions.getHudState();
        }
        const v = this.carPhysics.getState();
        this.handleBusted(v.x, v.z, activeBeforeBust);
      },
    };
  }
}
