import {
  DEFAULT_CAR_UPGRADES,
  getDefaultCarCustomization,
  getEffectiveCarSpec,
} from '../data/cars';
import {
  getMissionDifficulty,
  getMissionMedalsConfig,
  getNextStoryMission,
  STORY_CHAPTERS,
} from '../data/chapters';
import {
  DEFAULT_STAGE_ID,
  getStageSelectCards,
  STAGE_2_MEDALS,
  STAGES,
  type StageId,
} from '../data/stages';
import {
  DEFAULT_SETTINGS,
  NPC_LEADERBOARD_BENCHMARKS,
  RIVIERA_POSTCARDS,
  type NpcBenchmarkEntry,
} from '../storage';
import {
  PAINT_SWATCHES,
  SMOKE_PRICES,
  SPOILER_PRICES,
  UNDERGLOW_HEX,
  UNDERGLOW_PRICES,
  UPGRADE_PRICES,
  type CameraMode,
  type CarSpec,
  type CarUpgradeKey,
  type DailyPostcardState,
  type DistrictId,
  type DriftStyle,
  type GameSettings,
  type MedalTier,
  type OutcomeModalState,
  type SaveData,
  type SmokeStyle,
  type SpoilerStyle,
  type TestDriveState,
  type TimeOfDay,
  type UnderglowColor,
} from '../types';
import { ShowroomPreview } from '../vehicles/ShowroomPreview';
import {
  formatTestDriveCooldown,
  getTestDriveCooldownRemainingMs,
  getTestDriveCooldownSignature,
} from '../vehicles/TestDriveCooldown';
import {
  GUIDE_CARDS,
  GUIDE_TABS,
  type GuideCategoryId,
} from './GuideData';
import type { TouchSteeringMode } from './TouchControls';

function formatBodyStyle(style: string): string {
  if (style === 'mini_sc') return 'MINI S/C';
  return style.replace(/_/g, ' ').toUpperCase();
}

export interface AvailableMissionItem {
  id: string;
  title: string;
  district: string;
  reward: number;
  type: string;
  completed: boolean;
}

export type DrawerTab = 'jobs' | 'records' | 'daily';

export interface ModalCallbacks {
  onStartGame: () => void;
  onContinueStory: () => void;
  onSelectCar: (carId: string) => void;
  onBuyCar: (carId: string) => void;
  onStartTestDrive: (carId: string) => void;
  onSelectColor: (carId: string, hex: string) => void;
  onBuyUpgrade: (carId: string, key: CarUpgradeKey) => void;
  onSelectSpoiler: (carId: string, style: SpoilerStyle) => void;
  onSelectUnderglow: (carId: string, color: UnderglowColor) => void;
  onSelectSmoke: (carId: string, style: SmokeStyle) => void;
  onStartMission: (missionId: string) => void;
  onCancelMission: () => void;
  onRestartMission: () => void;
  onQuitToMap: () => void;
  onSelectStage: (stageId: StageId) => void;
  onToggleTitleMusic?: () => { playing: boolean; muted: boolean } | boolean | void;
  onResetCar: () => void;
  onResume: () => void;
  onCloseGarage: () => void;
  onCloseMissionsDrawer: () => void;
  onOpenGarageFromPause: () => void;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onSetSteeringMode: (mode: TouchSteeringMode) => void;
  onRetryMission: () => void;
  onDismissOutcome: () => void;
  onRestartAtPlaza: () => void;
}

const SWATCH_NAMES: Record<string, string> = {
  '#2463a8': 'Riviera Cobalt',
  '#f5ecd9': 'Racing Cream',
  '#c84b31': 'Terracotta Red',
  '#3caea3': 'Mediterranean Mint',
  '#f2c14e': 'Lemon Zest',
  '#5c4033': 'Espresso Bronze',
  '#c94c7c': 'Bougainvillea Rose',
  '#1d2d44': 'Midnight Navy',
};

const AUTO_GAS_PRESETS: Array<{ label: string; value: number }> = [
  { label: 'Chill 50%', value: 0.5 },
  { label: 'Cruise 62%', value: 0.62 },
  { label: 'Fast 80%', value: 0.8 },
  { label: 'Max 100%', value: 1.0 },
];

const UPGRADE_META: Array<{
  key: CarUpgradeKey;
  label: string;
  desc: string;
}> = [
  { key: 'engine', label: 'ENGINE', desc: '+7% Top Speed & Accel / lv' },
  { key: 'driftKit', label: 'DRIFT KIT', desc: '+10% Drift Boost & Score / lv' },
  { key: 'nitro', label: 'NITRO TANK', desc: '+10% Power & +15 Tank / lv' },
  { key: 'armor', label: 'ARMOR CAGE', desc: '+12% Mass & Crash Resist / lv' },
];

const SPOILER_OPTIONS: Array<{ style: SpoilerStyle; label: string }> = [
  { style: 'stock', label: 'Stock' },
  { style: 'ducktail', label: 'Ducktail' },
  { style: 'gt', label: 'GT Wing' },
  { style: 'twin', label: 'Twin-Deck' },
];

const UNDERGLOW_OPTIONS: Array<{ color: UnderglowColor; label: string }> = [
  { color: 'none', label: 'Off' },
  { color: 'cyan', label: 'Cyan' },
  { color: 'pink', label: 'Pink' },
  { color: 'lime', label: 'Lime' },
  { color: 'gold', label: 'Gold' },
  { color: 'violet', label: 'Violet' },
  { color: 'crimson', label: 'Crimson' },
];

const SMOKE_OPTIONS: Array<{
  style: SmokeStyle;
  label: string;
  swatch: string;
}> = [
  { style: 'classic', label: 'Riviera Cream', swatch: 'linear-gradient(135deg, #f6e9cc, #dec292)' },
  {
    style: 'iridescent',
    label: 'Iridescent',
    swatch: 'linear-gradient(135deg, #ffd1dc, #c4b5fd, #67e8f9)',
  },
  { style: 'sakura', label: 'Sakura', swatch: 'linear-gradient(135deg, #ff85b3, #ffb8d2)' },
  { style: 'cyber', label: 'Cyber', swatch: 'linear-gradient(135deg, #00e5ff, #3b82f6)' },
  { style: 'inferno', label: 'Inferno', swatch: 'linear-gradient(135deg, #ff3b30, #ff9f1c)' },
  { style: 'golden', label: 'Golden', swatch: 'linear-gradient(135deg, #ffd23f, #ff8c00)' },
];

const TIME_OPTIONS: Array<{ value: TimeOfDay; label: string }> = [
  { value: 'day', label: '☀ DAY' },
  { value: 'sunset', label: '🌇 SUNSET' },
  { value: 'night', label: '🌙 NIGHT' },
  { value: 'auto', label: '🔄 AUTO' },
];

const DRIFT_STYLE_OPTIONS: Array<{ value: DriftStyle; label: string }> = [
  { value: 'tight', label: 'TIGHT' },
  { value: 'balanced', label: 'BALANCED' },
  { value: 'loose', label: 'LOOSE' },
  { value: 'pro', label: 'PRO 1.5×' },
];

const CAMERA_OPTIONS: Array<{ value: CameraMode; label: string }> = [
  { value: 'isometric', label: 'ISOMETRIC' },
  { value: 'chase', label: 'FOLLOW-BEHIND' },
];

const DISTRICT_DISPLAY: Record<DistrictId, { label: string; emblem: string }> = {
  sakura: { label: 'ROME', emblem: '🏛' },
  downtown: { label: 'FLORENCE', emblem: '⛪' },
  coastal: { label: 'AMALFI COAST', emblem: '🍋' },
  docks: { label: 'LAKE COMO', emblem: '⛵' },
};

const MEDAL_DISPLAY: Record<
  Exclude<MedalTier, 'none'>,
  { label: string; cls: string }
> = {
  bronze: { label: '🥉 BRONZE', cls: 'medal-bronze' },
  silver: { label: '🥈 SILVER', cls: 'medal-silver' },
  gold: { label: '🥇 GOLD', cls: 'medal-gold' },
  ace: { label: '★ ACE', cls: 'medal-ace' },
};

export class GarageModal {
  private readonly callbacks: ModalCallbacks;

  // Title overlay
  private readonly titleOverlay: HTMLDivElement;
  private readonly titleContinueBtn: HTMLButtonElement;

  // 2-Tab Garage & 3D Spinning Showroom modal
  private readonly garageBackdrop: HTMLDivElement;
  private readonly garageBankPill: HTMLSpanElement;
  private readonly garageTabCarsBtn: HTMLButtonElement;
  private readonly garageTabTuneBtn: HTMLButtonElement;
  private readonly showroomCanvasHost: HTMLDivElement;
  private readonly showroomCarNameEl: HTMLSpanElement;
  private readonly showroomNightBtn: HTMLButtonElement;
  private readonly garageGrid: HTMLDivElement;
  private readonly garageTuneWrap: HTMLDivElement;
  private showroom: ShowroomPreview | null = null;
  private showroomNight = false;
  private previewCarId: string | null = null;
  private garageTab: 'cars' | 'tune' = 'cars';
  private garageOpen = false;
  private lastGarageSig = '';
  private lastSaveRef: SaveData | null = null;
  private lastCarsRef: CarSpec[] = [];
  private lastTestDriveRef: TestDriveState | undefined = undefined;
  private readonly onWindowResizeBound: () => void;

  // 3-Tab Missions, Records & Daily Postcard drawer
  private readonly missionsDrawer: HTMLDivElement;
  private readonly drawerTabJobsBtn: HTMLButtonElement;
  private readonly drawerTabRecordsBtn: HTMLButtonElement;
  private readonly drawerTabDailyBtn: HTMLButtonElement;
  private readonly missionsList: HTMLDivElement;
  private readonly recordsWrap: HTMLDivElement;
  private readonly dailyWrap: HTMLDivElement;
  private drawerTab: DrawerTab = 'jobs';
  private missionsOpen = false;
  private lastMissionsSig = '';
  private lastRecordsSig = '';
  private lastDailySig = '';
  private lastMissionsRef: AvailableMissionItem[] = [];
  private lastActiveMissionId: string | undefined = undefined;
  private lastDailyRef: DailyPostcardState | undefined = undefined;

  // Settings / Pause modal
  private readonly pauseBackdrop: HTMLDivElement;
  private paused = false;
  private currentSettings: GameSettings = { ...DEFAULT_SETTINGS };
  private currentSteeringMode: TouchSteeringMode = 'stick';

  // Settings control refs
  private timeBtns: Array<{ btn: HTMLButtonElement; value: TimeOfDay }> = [];
  private cameraBtns: Array<{ btn: HTMLButtonElement; value: CameraMode }> = [];
  private driftStyleBtns: Array<{ btn: HTMLButtonElement; value: DriftStyle }> = [];
  private driftStyleDescEl!: HTMLSpanElement;
  private autoGasSlider!: HTMLInputElement;
  private autoGasValBadge!: HTMLSpanElement;
  private autoGasPresetBtns: Array<{ btn: HTMLButtonElement; value: number }> = [];
  private autoStartToggleBtn!: HTMLButtonElement;
  private steerStickBtn!: HTMLButtonElement;
  private steerButtonsBtn!: HTMLButtonElement;
  private sensitivitySlider!: HTMLInputElement;
  private sensitivityValBadge!: HTMLSpanElement;
  private pauseMissionBox!: HTMLDivElement;
  private pauseMissionNameEl!: HTMLSpanElement;
  private pauseConfirmRow!: HTMLDivElement;
  private pauseMissionBtnsRow!: HTMLDivElement;
  private activeMissionForPause = false;
  private activeMissionTitleForPause = '';

  // Missions Log modal (accessible from Title, Pause, Garage)
  private readonly missionsLogBackdrop: HTMLDivElement;
  private readonly missionsLogCountPill: HTMLSpanElement;
  private readonly missionsLogBody: HTMLDivElement;
  private titleStageBtn!: HTMLButtonElement;
  private titleMusicBtn!: HTMLButtonElement;
  private activeStageId: StageId = DEFAULT_STAGE_ID;
  private missionsLogOpen = false;
  private lastLogSig = '';

  // Rules & Mechanics Guide modal (accessible from Title, Pause)
  private readonly guideBackdrop: HTMLDivElement;
  private readonly guideSearchInput: HTMLInputElement;
  private readonly guideTabBtns: Array<{ btn: HTMLButtonElement; id: 'all' | GuideCategoryId }> = [];
  private readonly guideList: HTMLDivElement;
  private guideOpen = false;
  private guideCategory: 'all' | GuideCategoryId = 'all';

  // Mission Failed / Busted Outcome modal
  private readonly outcomeBackdrop: HTMLDivElement;
  private readonly outcomePanel: HTMLDivElement;
  private readonly outcomeKindBadge: HTMLDivElement;
  private readonly outcomeTitleEl: HTMLHeadingElement;
  private readonly outcomeMissionTag: HTMLDivElement;
  private readonly outcomeSubtitleEl: HTMLParagraphElement;
  private readonly outcomeActionsEl: HTMLDivElement;
  private outcomeOpen = false;

  constructor(parent: HTMLElement, callbacks: ModalCallbacks) {
    this.callbacks = callbacks;

    // 1. Title Overlay
    const title = this.buildTitleOverlay();
    this.titleOverlay = title.overlay;
    this.titleContinueBtn = title.continueBtn;
    parent.appendChild(this.titleOverlay);

    // 2. Garage & 3D Spinning Showroom Modal
    const garage = this.buildGarageModal();
    this.garageBackdrop = garage.backdrop;
    this.garageBankPill = garage.bankPill;
    this.garageTabCarsBtn = garage.tabCarsBtn;
    this.garageTabTuneBtn = garage.tabTuneBtn;
    this.showroomCanvasHost = garage.showroomCanvasHost;
    this.showroomCarNameEl = garage.showroomCarNameEl;
    this.showroomNightBtn = garage.showroomNightBtn;
    this.garageGrid = garage.grid;
    this.garageTuneWrap = garage.tuneWrap;
    parent.appendChild(this.garageBackdrop);

    // 3. 3-Tab Jobs / Records / Daily Drawer
    const drawer = this.buildMissionsDrawer();
    this.missionsDrawer = drawer.drawer;
    this.drawerTabJobsBtn = drawer.tabJobsBtn;
    this.drawerTabRecordsBtn = drawer.tabRecordsBtn;
    this.drawerTabDailyBtn = drawer.tabDailyBtn;
    this.missionsList = drawer.list;
    this.recordsWrap = drawer.recordsWrap;
    this.dailyWrap = drawer.dailyWrap;
    parent.appendChild(this.missionsDrawer);

    // 4. Settings / Pause Modal
    this.pauseBackdrop = this.buildPauseModal();
    parent.appendChild(this.pauseBackdrop);

    // 5. Outcome Modal
    const outcome = this.buildOutcomeModal();
    this.outcomeBackdrop = outcome.backdrop;
    this.outcomePanel = outcome.panel;
    this.outcomeKindBadge = outcome.kindBadge;
    this.outcomeTitleEl = outcome.titleEl;
    this.outcomeMissionTag = outcome.missionTag;
    this.outcomeSubtitleEl = outcome.subtitleEl;
    this.outcomeActionsEl = outcome.actionsEl;
    parent.appendChild(this.outcomeBackdrop);

    // 6. Missions Log Modal
    const mLog = this.buildMissionsLogModal();
    this.missionsLogBackdrop = mLog.backdrop;
    this.missionsLogCountPill = mLog.countPill;
    this.missionsLogBody = mLog.body;
    parent.appendChild(this.missionsLogBackdrop);

    // 7. Rules & Mechanics Guide Modal
    const guide = this.buildGuideModal();
    this.guideBackdrop = guide.backdrop;
    this.guideSearchInput = guide.searchInput;
    this.guideList = guide.list;
    parent.appendChild(this.guideBackdrop);

    this.onWindowResizeBound = () => {
      if (this.garageOpen && this.showroom) {
        this.showroom.resize();
      }
    };
    window.addEventListener('resize', this.onWindowResizeBound);

    this.syncSettingsUI();
  }

  private buildTitleOverlay(): {
    overlay: HTMLDivElement;
    continueBtn: HTMLButtonElement;
  } {
    const overlay = document.createElement('div');
    overlay.className = 'ds-title-overlay ds-hidden';

    const header = document.createElement('div');
    header.className = 'ds-title-header';

    const kicker = document.createElement('div');
    kicker.className = 'ds-title-kicker';
    kicker.textContent = 'THE PIAZZA JOB · GRAND PRIX DRIFTING';

    const logo = document.createElement('div');
    logo.className = 'ds-title-logo';
    const w1 = document.createElement('span');
    w1.className = 'ds-title-word-1';
    w1.textContent = 'DRIFT';
    const w2 = document.createElement('span');
    w2.className = 'ds-title-word-2';
    w2.textContent = 'SYNDICATE';
    const w3 = document.createElement('span');
    w3.className = 'ds-title-word-3';
    w3.textContent = 'SOLAR RIVIERA';
    logo.append(w1, w2, w3);

    const tagline = document.createElement('div');
    tagline.className = 'ds-title-tagline';
    tagline.textContent = 'PIAZZA TREVI · COASTAL HEISTS · OPEN WORLD';

    header.append(kicker, logo, tagline);

    const footer = document.createElement('div');
    footer.className = 'ds-title-footer';

    const ctaRow = document.createElement('div');
    ctaRow.className = 'ds-title-cta-row';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'ds-play-btn';
    playBtn.textContent = 'DRIFT NOW!';
    playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playBtn.blur();
      this.callbacks.onStartGame();
    });

    const continueBtn = document.createElement('button');
    continueBtn.type = 'button';
    continueBtn.className = 'ds-continue-btn';
    continueBtn.textContent = 'START CH. I · TREVI SHOWDOWN';
    continueBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      continueBtn.blur();
      this.callbacks.onContinueStory();
    });

    ctaRow.append(playBtn, continueBtn);

    const linksRow = document.createElement('div');
    linksRow.className = 'ds-title-links-row';

    this.titleStageBtn = document.createElement('button');
    this.titleStageBtn.type = 'button';
    this.titleStageBtn.className = 'ds-title-link-btn ds-stage-chip';
    this.titleStageBtn.textContent = '🗺 STAGE I · SOLAR RIVIERA';
    this.titleStageBtn.title = 'Open Stage Select & Missions Log';
    this.titleStageBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.titleStageBtn.blur();
      this.openMissionsLog();
    });

    const titleLogBtn = document.createElement('button');
    titleLogBtn.type = 'button';
    titleLogBtn.className = 'ds-title-link-btn';
    titleLogBtn.textContent = '📋 MISSIONS LOG';
    titleLogBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      titleLogBtn.blur();
      this.openMissionsLog();
    });

    const titleGuideBtn = document.createElement('button');
    titleGuideBtn.type = 'button';
    titleGuideBtn.className = 'ds-title-link-btn';
    titleGuideBtn.textContent = '📖 RULES & GUIDE';
    titleGuideBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      titleGuideBtn.blur();
      this.openGuide();
    });

    this.titleMusicBtn = document.createElement('button');
    this.titleMusicBtn.type = 'button';
    this.titleMusicBtn.className = 'ds-title-link-btn ds-title-music-btn';
    this.titleMusicBtn.textContent = '♪ MUSIC';
    this.titleMusicBtn.title = 'Play or Mute Title Screen Music';
    this.titleMusicBtn.setAttribute('aria-label', 'Toggle Title Screen Music');
    this.titleMusicBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.titleMusicBtn.blur();
      const res = this.callbacks.onToggleTitleMusic?.();
      if (typeof res === 'boolean') {
        this.setTitleMusicState(res, !res);
      } else if (res && typeof res === 'object') {
        this.setTitleMusicState(res.playing, res.muted);
      }
    });

    linksRow.append(
      this.titleStageBtn,
      titleLogBtn,
      titleGuideBtn,
      this.titleMusicBtn
    );

    const desktopControls = document.createElement('div');
    desktopControls.className = 'ds-controls-strip ds-desktop-only';
    const desktopItems: Array<[string, string]> = [
      ['WASD', 'Drive'],
      ['SPACE', 'Drift'],
      ['SHIFT', 'Nitro'],
      ['C', 'Camera'],
      ['Q / E', 'Radio'],
      ['G', 'Garage'],
    ];
    for (const [key, label] of desktopItems) {
      const item = document.createElement('span');
      item.className = 'ds-ctrl-item';
      const cap = document.createElement('span');
      cap.className = 'ds-keycap';
      cap.textContent = key;
      const txt = document.createElement('span');
      txt.textContent = label;
      item.append(cap, txt);
      desktopControls.appendChild(item);
    }

    const touchControlsStrip = document.createElement('div');
    touchControlsStrip.className = 'ds-controls-strip ds-touch-only';
    const touchItems: Array<[string, string]> = [
      ['LEFT STICK', 'Steer Any Way'],
      ['DRIFT', 'Slide'],
      ['NOS', 'Nitro'],
      ['CAM', 'Iso / Chase'],
      ['★ RINGS', 'Drive-In Jobs'],
    ];
    for (const [key, label] of touchItems) {
      const item = document.createElement('span');
      item.className = 'ds-ctrl-item';
      const cap = document.createElement('span');
      cap.className = 'ds-keycap';
      cap.textContent = key;
      const txt = document.createElement('span');
      txt.textContent = label;
      item.append(cap, txt);
      touchControlsStrip.appendChild(item);
    }

    footer.append(ctaRow, linksRow, desktopControls, touchControlsStrip);
    overlay.append(header, footer);
    return { overlay, continueBtn };
  }

  public syncTitleStory(
    save: SaveData | null,
    nextStory?: { id: string; title: string; chapterLabel: string } | null
  ): void {
    const hasCompleted = Boolean(save && save.completedMissions.length > 0);
    if (nextStory) {
      const prefix = hasCompleted ? 'CONTINUE' : 'START';
      const label = `${prefix}: ${nextStory.chapterLabel} · ${nextStory.title}`;
      if (this.titleContinueBtn.textContent !== label) {
        this.titleContinueBtn.textContent = label;
      }
      return;
    }

    if (save) {
      const next = getNextStoryMission(save.completedMissions);
      if (next) {
        const prefix = hasCompleted ? 'CONTINUE' : 'START';
        const label = `${prefix} CH. ${next.chapter.roman} · ${next.chapter.title.toUpperCase()}`;
        if (this.titleContinueBtn.textContent !== label) {
          this.titleContinueBtn.textContent = label;
        }
      }
    }
  }

  public setTitleMusicState(playing: boolean, muted: boolean): void {
    if (!this.titleMusicBtn) return;
    if (muted) {
      this.titleMusicBtn.textContent = '♪ OFF';
      this.titleMusicBtn.classList.remove('music-on');
      this.titleMusicBtn.classList.add('music-off');
    } else if (playing) {
      this.titleMusicBtn.textContent = '♪ ON';
      this.titleMusicBtn.classList.add('music-on');
      this.titleMusicBtn.classList.remove('music-off');
    } else {
      this.titleMusicBtn.textContent = '♪ MUSIC';
      this.titleMusicBtn.classList.remove('music-on', 'music-off');
    }
  }

  private buildGarageModal(): {
    backdrop: HTMLDivElement;
    bankPill: HTMLSpanElement;
    tabCarsBtn: HTMLButtonElement;
    tabTuneBtn: HTMLButtonElement;
    showroomCanvasHost: HTMLDivElement;
    showroomCarNameEl: HTMLSpanElement;
    showroomNightBtn: HTMLButtonElement;
    grid: HTMLDivElement;
    tuneWrap: HTMLDivElement;
  } {
    const backdrop = document.createElement('div');
    backdrop.className = 'ds-modal-backdrop ds-hidden';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        this.closeGarage();
        this.callbacks.onCloseGarage();
      }
    });

    const panel = document.createElement('div');
    panel.className = 'ds-garage-panel';

    const header = document.createElement('div');
    header.className = 'ds-modal-header ds-garage-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'ds-modal-title-wrap';
    const title = document.createElement('h2');
    title.className = 'ds-modal-title';
    title.textContent = 'SYNDICATE GARAGE';
    const bankPill = document.createElement('span');
    bankPill.className = 'ds-bank-pill';
    bankPill.textContent = 'BANK $0';
    titleWrap.append(title, bankPill);

    // 2-Tab Garage Switcher: CARS | TUNE & STYLE
    const tabs = document.createElement('div');
    tabs.className = 'ds-garage-tabs';

    const tabCarsBtn = document.createElement('button');
    tabCarsBtn.type = 'button';
    tabCarsBtn.className = 'ds-tab-btn active';
    tabCarsBtn.textContent = 'CARS (2/10)';
    tabCarsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      tabCarsBtn.blur();
      this.setGarageTab('cars');
    });

    const tabTuneBtn = document.createElement('button');
    tabTuneBtn.type = 'button';
    tabTuneBtn.className = 'ds-tab-btn';
    tabTuneBtn.textContent = 'TUNE & STYLE';
    tabTuneBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      tabTuneBtn.blur();
      this.setGarageTab('tune');
    });

    tabs.append(tabCarsBtn, tabTuneBtn);

    const headerRight = document.createElement('div');
    headerRight.className = 'ds-garage-header-right';

    const logBtn = document.createElement('button');
    logBtn.type = 'button';
    logBtn.className = 'ds-modal-close ds-garage-log-btn';
    logBtn.textContent = '📋 LOG';
    logBtn.title = 'Open Missions Log';
    logBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      logBtn.blur();
      this.openMissionsLog();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ds-modal-close';
    closeBtn.innerHTML = 'BACK<span class="ds-desktop-inline"> [G]</span>';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeBtn.blur();
      this.closeGarage();
      this.callbacks.onCloseGarage();
    });

    headerRight.append(logBtn, closeBtn);
    header.append(titleWrap, tabs, headerRight);

    // Live 3D Spinning Showroom Stage (shared across CARS & TUNE tabs)
    const showroomStage = document.createElement('div');
    showroomStage.className = 'ds-showroom-stage';

    const showroomCanvasHost = document.createElement('div');
    showroomCanvasHost.className = 'ds-showroom-canvas-wrap';

    const showroomOverlay = document.createElement('div');
    showroomOverlay.className = 'ds-showroom-overlay';

    const showroomLeft = document.createElement('div');
    showroomLeft.className = 'ds-showroom-info';
    const showroomCarNameEl = document.createElement('span');
    showroomCarNameEl.className = 'ds-showroom-car-name';
    showroomCarNameEl.textContent = 'Kitsune S15';
    const showroomHint = document.createElement('span');
    showroomHint.className = 'ds-showroom-hint';
    showroomHint.textContent = '↔ DRAG TO SPIN';
    showroomLeft.append(showroomCarNameEl, showroomHint);

    const showroomNightBtn = document.createElement('button');
    showroomNightBtn.type = 'button';
    showroomNightBtn.className = 'ds-showroom-light-btn';
    showroomNightBtn.textContent = '🌙 NIGHT';
    showroomNightBtn.title = 'Preview car & Neon Underglow at Night';
    showroomNightBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      showroomNightBtn.blur();
      this.showroomNight = !this.showroomNight;
      this.syncShowroomLightingBtn();
      this.showroom?.setNightPreview(this.showroomNight);
    });

    showroomOverlay.append(showroomLeft, showroomNightBtn);
    showroomStage.append(showroomCanvasHost, showroomOverlay);

    const grid = document.createElement('div');
    grid.className = 'ds-garage-grid';

    const tuneWrap = document.createElement('div');
    tuneWrap.className = 'ds-tune-wrap ds-hidden';

    panel.append(header, showroomStage, grid, tuneWrap);
    backdrop.appendChild(panel);
    return {
      backdrop,
      bankPill,
      tabCarsBtn,
      tabTuneBtn,
      showroomCanvasHost,
      showroomCarNameEl,
      showroomNightBtn,
      grid,
      tuneWrap,
    };
  }

  private syncShowroomLightingBtn(): void {
    this.showroomNightBtn.textContent = this.showroomNight ? '☀ DAY' : '🌙 NIGHT';
    this.showroomNightBtn.classList.toggle('night-on', this.showroomNight);
  }

  private ensureShowroom(): ShowroomPreview | null {
    if (!this.showroom) {
      try {
        this.showroom = new ShowroomPreview(this.showroomCanvasHost);
        this.showroom.setNightPreview(this.showroomNight);
      } catch {
        this.showroom = null;
      }
    }
    return this.showroom;
  }

  private syncShowroomCar(save: SaveData, cars: CarSpec[]): void {
    const targetId =
      this.garageTab === 'tune'
        ? save.selectedCarId
        : this.previewCarId ?? save.selectedCarId;
    const car = cars.find((c) => c.id === targetId) ?? cars[0];
    if (!car) return;

    const colorHex = save.carColors[car.id] ?? car.defaultColor;
    const custom = save.carCustom?.[car.id] ?? getDefaultCarCustomization(car);
    this.showroomCarNameEl.textContent = `${car.name} · ${formatBodyStyle(car.bodyStyle)}`;

    const sr = this.ensureShowroom();
    if (sr) {
      sr.setCar(car, colorHex, custom);
    }
  }

  private setGarageTab(tab: 'cars' | 'tune'): void {
    this.garageTab = tab;
    this.garageTabCarsBtn.className =
      tab === 'cars' ? 'ds-tab-btn active' : 'ds-tab-btn';
    this.garageTabTuneBtn.className =
      tab === 'tune' ? 'ds-tab-btn active' : 'ds-tab-btn';
    this.garageTabCarsBtn.setAttribute('aria-pressed', tab === 'cars' ? 'true' : 'false');
    this.garageTabTuneBtn.setAttribute('aria-pressed', tab === 'tune' ? 'true' : 'false');
    this.garageGrid.classList.toggle('ds-hidden', tab !== 'cars');
    this.garageTuneWrap.classList.toggle('ds-hidden', tab !== 'tune');
    this.lastGarageSig = '';
    if (this.garageOpen && this.lastSaveRef && this.lastCarsRef.length > 0) {
      this.renderGarage(this.lastSaveRef, this.lastCarsRef);
    }
    if (tab === 'tune') {
      this.garageTuneWrap.scrollTop = 0;
    }
  }

  private buildMissionsDrawer(): {
    drawer: HTMLDivElement;
    tabJobsBtn: HTMLButtonElement;
    tabRecordsBtn: HTMLButtonElement;
    tabDailyBtn: HTMLButtonElement;
    list: HTMLDivElement;
    recordsWrap: HTMLDivElement;
    dailyWrap: HTMLDivElement;
  } {
    const drawer = document.createElement('div');
    drawer.className = 'ds-missions-drawer ds-hidden';

    const header = document.createElement('div');
    header.className = 'ds-drawer-header';

    const tabs = document.createElement('div');
    tabs.className = 'ds-drawer-tabs';

    const tabJobsBtn = document.createElement('button');
    tabJobsBtn.type = 'button';
    tabJobsBtn.className = 'ds-drawer-tab active';
    tabJobsBtn.textContent = 'JOBS';
    tabJobsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      tabJobsBtn.blur();
      this.setDrawerTab('jobs');
    });

    const tabRecordsBtn = document.createElement('button');
    tabRecordsBtn.type = 'button';
    tabRecordsBtn.className = 'ds-drawer-tab';
    tabRecordsBtn.textContent = '🏆 RECORDS';
    tabRecordsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      tabRecordsBtn.blur();
      this.setDrawerTab('records');
    });

    const tabDailyBtn = document.createElement('button');
    tabDailyBtn.type = 'button';
    tabDailyBtn.className = 'ds-drawer-tab';
    tabDailyBtn.textContent = '☀ DAILY';
    tabDailyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      tabDailyBtn.blur();
      this.setDrawerTab('daily');
    });

    tabs.append(tabJobsBtn, tabRecordsBtn, tabDailyBtn);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ds-modal-close';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeBtn.blur();
      this.closeMissionsDrawer();
      this.callbacks.onCloseMissionsDrawer();
    });

    header.append(tabs, closeBtn);

    const list = document.createElement('div');
    list.className = 'ds-drawer-list';

    const recordsWrap = document.createElement('div');
    recordsWrap.className = 'ds-records-wrap ds-hidden';

    const dailyWrap = document.createElement('div');
    dailyWrap.className = 'ds-daily-wrap ds-hidden';

    drawer.append(header, list, recordsWrap, dailyWrap);
    return {
      drawer,
      tabJobsBtn,
      tabRecordsBtn,
      tabDailyBtn,
      list,
      recordsWrap,
      dailyWrap,
    };
  }

  public setDrawerTab(tab: DrawerTab): void {
    this.drawerTab = tab;
    this.drawerTabJobsBtn.classList.toggle('active', tab === 'jobs');
    this.drawerTabRecordsBtn.classList.toggle('active', tab === 'records');
    this.drawerTabDailyBtn.classList.toggle('active', tab === 'daily');
    this.missionsList.classList.toggle('ds-hidden', tab !== 'jobs');
    this.recordsWrap.classList.toggle('ds-hidden', tab !== 'records');
    this.dailyWrap.classList.toggle('ds-hidden', tab !== 'daily');
    if (this.missionsOpen) {
      if (tab === 'jobs') this.lastMissionsSig = '';
      else if (tab === 'records') this.lastRecordsSig = '';
      else this.lastDailySig = '';
      this.syncMissions(
        this.lastMissionsRef,
        this.lastActiveMissionId,
        this.lastSaveRef ?? undefined,
        this.lastDailyRef
      );
    }
  }

  public getDrawerTab(): DrawerTab {
    return this.drawerTab;
  }

  private buildPauseModal(): HTMLDivElement {
    const backdrop = document.createElement('div');
    backdrop.className = 'ds-modal-backdrop ds-hidden';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        this.callbacks.onResume();
      }
    });

    const panel = document.createElement('div');
    panel.className = 'ds-pause-panel';

    const header = document.createElement('div');
    header.className = 'ds-modal-header';
    const title = document.createElement('h2');
    title.className = 'ds-modal-title';
    title.textContent = '⏸ PAUSED · SETTINGS';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ds-modal-close';
    closeBtn.textContent = 'RESUME';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeBtn.blur();
      this.callbacks.onResume();
    });
    header.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'ds-pause-body';

    // ==================== WORLD & CAMERA SETTINGS ====================
    const worldCard = document.createElement('div');
    worldCard.className = 'ds-settings-section';
    const worldHeading = document.createElement('div');
    worldHeading.className = 'ds-section-label';
    worldHeading.textContent = 'WORLD, CAMERA & HANDLING';
    worldCard.appendChild(worldHeading);

    // Time of Day (Day / Sunset / Night / Auto)
    const timeBlock = document.createElement('div');
    timeBlock.className = 'ds-setting-block';
    const timeLabel = document.createElement('span');
    timeLabel.className = 'ds-setting-name';
    timeLabel.textContent = 'Time of Day';
    const timeRow = document.createElement('div');
    timeRow.className = 'ds-preset-row';
    this.timeBtns = [];
    for (const opt of TIME_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ds-preset-pill';
      btn.textContent = opt.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        this.currentSettings = { ...this.currentSettings, timeOfDay: opt.value };
        this.syncSettingsUI();
        this.callbacks.onUpdateSettings({ timeOfDay: opt.value });
      });
      this.timeBtns.push({ btn, value: opt.value });
      timeRow.appendChild(btn);
    }
    timeBlock.append(timeLabel, timeRow);
    worldCard.appendChild(timeBlock);

    // Camera View (Isometric / Follow-Behind)
    const camRow = document.createElement('div');
    camRow.className = 'ds-setting-inline';
    const camCopy = document.createElement('div');
    camCopy.className = 'ds-setting-inline-copy';
    const camTitle = document.createElement('span');
    camTitle.className = 'ds-setting-name';
    camTitle.textContent = 'Camera View';
    const camSub = document.createElement('span');
    camSub.className = 'ds-setting-desc';
    camSub.innerHTML =
      'Switch anytime with CAM button<span class="ds-desktop-inline"> or C key</span>';
    camCopy.append(camTitle, camSub);

    const camSeg = document.createElement('div');
    camSeg.className = 'ds-segmented';
    this.cameraBtns = [];
    for (const opt of CAMERA_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ds-seg-btn';
      btn.textContent = opt.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        this.currentSettings = { ...this.currentSettings, cameraMode: opt.value };
        this.syncSettingsUI();
        this.callbacks.onUpdateSettings({ cameraMode: opt.value });
      });
      this.cameraBtns.push({ btn, value: opt.value });
      camSeg.appendChild(btn);
    }
    camRow.append(camCopy, camSeg);
    worldCard.appendChild(camRow);

    // Drift Angle Style (Tight / Balanced / Loose / PRO 1.5x)
    const driftBlock = document.createElement('div');
    driftBlock.className = 'ds-setting-block ds-setting-block-sep';
    const driftHead = document.createElement('div');
    driftHead.className = 'ds-setting-inline-copy';
    const driftTitle = document.createElement('span');
    driftTitle.className = 'ds-setting-name';
    driftTitle.textContent = 'Drift Angle Style';
    this.driftStyleDescEl = document.createElement('span');
    this.driftStyleDescEl.className = 'ds-setting-desc';
    this.driftStyleDescEl.textContent = 'Reduced assist in PRO 1.5× · +50% drift cash';
    driftHead.append(driftTitle, this.driftStyleDescEl);

    const driftGrid = document.createElement('div');
    driftGrid.className = 'ds-preset-row';
    this.driftStyleBtns = [];
    for (const opt of DRIFT_STYLE_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ds-preset-pill${opt.value === 'pro' ? ' ds-pill-pro' : ''}`;
      btn.textContent = opt.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        this.currentSettings = { ...this.currentSettings, driftStyle: opt.value };
        this.syncSettingsUI();
        this.callbacks.onUpdateSettings({ driftStyle: opt.value });
      });
      this.driftStyleBtns.push({ btn, value: opt.value });
      driftGrid.appendChild(btn);
    }
    driftBlock.append(driftHead, driftGrid);
    worldCard.appendChild(driftBlock);

    // ==================== DRIVING & MOBILE SETTINGS ====================
    const settingsCard = document.createElement('div');
    settingsCard.className = 'ds-settings-section';

    const settingsHeading = document.createElement('div');
    settingsHeading.className = 'ds-section-label';
    settingsHeading.textContent = 'DRIVING & MOBILE CONTROLS';
    settingsCard.appendChild(settingsHeading);

    // Auto-Gas Speed Slider + Quick Presets
    const speedBlock = document.createElement('div');
    speedBlock.className = 'ds-setting-block';

    const speedHead = document.createElement('div');
    speedHead.className = 'ds-setting-row-head';
    const speedLabel = document.createElement('span');
    speedLabel.className = 'ds-setting-name';
    speedLabel.textContent = 'Auto-Gas Cruise Speed';
    this.autoGasValBadge = document.createElement('span');
    this.autoGasValBadge.className = 'ds-setting-val-pill';
    this.autoGasValBadge.textContent = '62%';
    speedHead.append(speedLabel, this.autoGasValBadge);

    this.autoGasSlider = document.createElement('input');
    this.autoGasSlider.type = 'range';
    this.autoGasSlider.className = 'ds-range-slider';
    this.autoGasSlider.min = '35';
    this.autoGasSlider.max = '100';
    this.autoGasSlider.step = '5';
    this.autoGasSlider.value = '62';
    this.autoGasSlider.setAttribute('aria-label', 'Auto-Gas Cruise Speed');
    this.autoGasSlider.addEventListener('input', () => {
      const pct = Number(this.autoGasSlider.value);
      const val = Math.round(pct) / 100;
      this.currentSettings = { ...this.currentSettings, autoGasSpeed: val };
      this.syncSettingsUI();
      this.callbacks.onUpdateSettings({ autoGasSpeed: val });
    });

    const presetsRow = document.createElement('div');
    presetsRow.className = 'ds-preset-row';
    this.autoGasPresetBtns = [];
    for (const preset of AUTO_GAS_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ds-preset-pill';
      btn.textContent = preset.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        this.currentSettings = {
          ...this.currentSettings,
          autoGasSpeed: preset.value,
        };
        this.syncSettingsUI();
        this.callbacks.onUpdateSettings({ autoGasSpeed: preset.value });
      });
      this.autoGasPresetBtns.push({ btn, value: preset.value });
      presetsRow.appendChild(btn);
    }

    speedBlock.append(speedHead, this.autoGasSlider, presetsRow);
    settingsCard.appendChild(speedBlock);

    // Auto-Start Missions Toggle
    const autoStartRow = document.createElement('div');
    autoStartRow.className = 'ds-setting-inline';
    const autoStartText = document.createElement('div');
    autoStartText.className = 'ds-setting-inline-copy';
    const autoStartTitle = document.createElement('span');
    autoStartTitle.className = 'ds-setting-name';
    autoStartTitle.textContent = 'Auto-Start Missions';
    const autoStartSub = document.createElement('span');
    autoStartSub.className = 'ds-setting-desc';
    autoStartSub.textContent = 'Drive through glowing street ★ rings to start immediately';
    autoStartText.append(autoStartTitle, autoStartSub);

    this.autoStartToggleBtn = document.createElement('button');
    this.autoStartToggleBtn.type = 'button';
    this.autoStartToggleBtn.className = 'ds-toggle-pill on';
    this.autoStartToggleBtn.textContent = 'ON';
    this.autoStartToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.autoStartToggleBtn.blur();
      const next = !this.currentSettings.autoStartMissions;
      this.currentSettings = {
        ...this.currentSettings,
        autoStartMissions: next,
      };
      this.syncSettingsUI();
      this.callbacks.onUpdateSettings({ autoStartMissions: next });
    });

    autoStartRow.append(autoStartText, this.autoStartToggleBtn);
    settingsCard.appendChild(autoStartRow);

    // Touch Steering Mode
    const steerModeRow = document.createElement('div');
    steerModeRow.className = 'ds-setting-inline';
    const steerModeText = document.createElement('div');
    steerModeText.className = 'ds-setting-inline-copy';
    const steerModeTitle = document.createElement('span');
    steerModeTitle.className = 'ds-setting-name';
    steerModeTitle.textContent = 'Touch Steering Mode';
    const steerModeSub = document.createElement('span');
    steerModeSub.className = 'ds-setting-desc';
    steerModeSub.textContent = 'Point where to go with Stick, or steer L/R';
    steerModeText.append(steerModeTitle, steerModeSub);

    const steerSeg = document.createElement('div');
    steerSeg.className = 'ds-segmented';
    this.steerStickBtn = document.createElement('button');
    this.steerStickBtn.type = 'button';
    this.steerStickBtn.className = 'ds-seg-btn active';
    this.steerStickBtn.textContent = '360° Stick';
    this.steerStickBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.steerStickBtn.blur();
      this.currentSteeringMode = 'stick';
      this.syncSettingsUI();
      this.callbacks.onSetSteeringMode('stick');
    });

    this.steerButtonsBtn = document.createElement('button');
    this.steerButtonsBtn.type = 'button';
    this.steerButtonsBtn.className = 'ds-seg-btn';
    this.steerButtonsBtn.textContent = 'L-R Buttons';
    this.steerButtonsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.steerButtonsBtn.blur();
      this.currentSteeringMode = 'buttons';
      this.syncSettingsUI();
      this.callbacks.onSetSteeringMode('buttons');
    });

    steerSeg.append(this.steerStickBtn, this.steerButtonsBtn);
    steerModeRow.append(steerModeText, steerSeg);
    settingsCard.appendChild(steerModeRow);

    // Steering Sensitivity Slider
    const sensBlock = document.createElement('div');
    sensBlock.className = 'ds-setting-block';
    const sensHead = document.createElement('div');
    sensHead.className = 'ds-setting-row-head';
    const sensLabel = document.createElement('span');
    sensLabel.className = 'ds-setting-name';
    sensLabel.textContent = 'Steering Sensitivity';
    this.sensitivityValBadge = document.createElement('span');
    this.sensitivityValBadge.className = 'ds-setting-val-pill';
    this.sensitivityValBadge.textContent = '100%';
    sensHead.append(sensLabel, this.sensitivityValBadge);

    this.sensitivitySlider = document.createElement('input');
    this.sensitivitySlider.type = 'range';
    this.sensitivitySlider.className = 'ds-range-slider';
    this.sensitivitySlider.min = '60';
    this.sensitivitySlider.max = '140';
    this.sensitivitySlider.step = '5';
    this.sensitivitySlider.value = '100';
    this.sensitivitySlider.setAttribute('aria-label', 'Steering Sensitivity');
    this.sensitivitySlider.addEventListener('input', () => {
      const pct = Number(this.sensitivitySlider.value);
      const val = Math.round(pct) / 100;
      this.currentSettings = {
        ...this.currentSettings,
        steeringSensitivity: val,
      };
      this.syncSettingsUI();
      this.callbacks.onUpdateSettings({ steeringSensitivity: val });
    });

    sensBlock.append(sensHead, this.sensitivitySlider);
    settingsCard.appendChild(sensBlock);

    // 7-Item Map Legend
    const legendCard = document.createElement('div');
    legendCard.className = 'ds-legend-section';
    const legendTitle = document.createElement('div');
    legendTitle.className = 'ds-section-label';
    legendTitle.textContent = 'MINIMAP LEGEND';
    const legendGrid = document.createElement('div');
    legendGrid.className = 'ds-legend-grid';

    const legendItems: Array<{ iconCls: string; iconText: string; label: string }> = [
      { iconCls: 'leg-star', iconText: '★', label: 'Mission Start' },
      { iconCls: 'leg-checkpoint', iconText: '', label: 'Active Checkpoint' },
      { iconCls: 'leg-drift', iconText: '', label: 'Drift Zone (1.5x)' },
      { iconCls: 'leg-police', iconText: '', label: 'Police Pursuit' },
      { iconCls: 'leg-ramp', iconText: '▲', label: 'Stunt Jump Ramp' },
      { iconCls: 'leg-rival', iconText: '➤', label: 'Rival Racer' },
      { iconCls: 'leg-safehouse', iconText: '⌂', label: 'Safehouse (Heist)' },
    ];
    for (const item of legendItems) {
      const row = document.createElement('div');
      row.className = 'ds-legend-item';
      const icon = document.createElement('span');
      icon.className = `ds-legend-icon ${item.iconCls}`;
      icon.textContent = item.iconText;
      const lbl = document.createElement('span');
      lbl.textContent = item.label;
      row.append(icon, lbl);
      legendGrid.appendChild(row);
    }
    legendCard.append(legendTitle, legendGrid);

    // Desktop Keyboard Reference
    const grid = document.createElement('div');
    grid.className = 'ds-keybind-grid ds-desktop-only';
    const keybinds: Array<[string, string]> = [
      ['W A S D / ↑↓←→', 'Drive & Steer'],
      ['SPACE', 'Handbrake Drift'],
      ['SHIFT', 'Nitro Boost'],
      ['C', 'Toggle Camera'],
      ['Q / E', 'Radio Station'],
      ['G', 'Garage & Tuning'],
      ['R', 'Reset Car'],
      ['M', 'Mute Audio'],
    ];

    for (const [k, desc] of keybinds) {
      const row = document.createElement('div');
      row.className = 'ds-keybind-item';
      const label = document.createElement('span');
      label.textContent = desc;
      const cap = document.createElement('span');
      cap.className = 'ds-keycap';
      cap.textContent = k;
      row.append(label, cap);
      grid.appendChild(row);
    }

    // Active Mission Quick Controls (Restart w/ Confirm + Quit to Map)
    this.pauseMissionBox = document.createElement('div');
    this.pauseMissionBox.className = 'ds-pause-mission-box ds-hidden';

    const pmHead = document.createElement('div');
    pmHead.className = 'ds-pause-mission-head';
    const pmTag = document.createElement('span');
    pmTag.className = 'ds-section-label';
    pmTag.textContent = 'ACTIVE MISSION';
    this.pauseMissionNameEl = document.createElement('span');
    this.pauseMissionNameEl.className = 'ds-pause-mission-name';
    pmHead.append(pmTag, this.pauseMissionNameEl);

    this.pauseMissionBtnsRow = document.createElement('div');
    this.pauseMissionBtnsRow.className = 'ds-pause-mission-btns';

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'ds-btn-warn';
    restartBtn.textContent = '↻ RESTART MISSION';
    restartBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      restartBtn.blur();
      this.pauseMissionBtnsRow.classList.add('ds-hidden');
      this.pauseConfirmRow.classList.remove('ds-hidden');
    });

    const quitToMapBtn = document.createElement('button');
    quitToMapBtn.type = 'button';
    quitToMapBtn.className = 'ds-btn-secondary';
    quitToMapBtn.textContent = 'QUIT TO MAP';
    quitToMapBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      quitToMapBtn.blur();
      this.setPaused(false);
      this.callbacks.onQuitToMap();
    });

    this.pauseMissionBtnsRow.append(restartBtn, quitToMapBtn);

    // Inline confirmation bar (no ugly browser confirm() popup)
    this.pauseConfirmRow = document.createElement('div');
    this.pauseConfirmRow.className = 'ds-pause-confirm-row ds-hidden';
    const confirmTxt = document.createElement('span');
    confirmTxt.className = 'ds-pause-confirm-text';
    confirmTxt.textContent = 'Restart mission from the beginning?';
    const confirmBtns = document.createElement('div');
    confirmBtns.className = 'ds-pause-confirm-btns';

    const confirmYesBtn = document.createElement('button');
    confirmYesBtn.type = 'button';
    confirmYesBtn.className = 'ds-btn-danger';
    confirmYesBtn.textContent = 'YES, RESTART';
    confirmYesBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      confirmYesBtn.blur();
      this.pauseConfirmRow.classList.add('ds-hidden');
      this.pauseMissionBtnsRow.classList.remove('ds-hidden');
      this.setPaused(false);
      this.callbacks.onRestartMission();
    });

    const confirmNoBtn = document.createElement('button');
    confirmNoBtn.type = 'button';
    confirmNoBtn.className = 'ds-btn-secondary';
    confirmNoBtn.textContent = 'CANCEL';
    confirmNoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      confirmNoBtn.blur();
      this.pauseConfirmRow.classList.add('ds-hidden');
      this.pauseMissionBtnsRow.classList.remove('ds-hidden');
    });

    confirmBtns.append(confirmNoBtn, confirmYesBtn);
    this.pauseConfirmRow.append(confirmTxt, confirmBtns);

    this.pauseMissionBox.append(
      pmHead,
      this.pauseMissionBtnsRow,
      this.pauseConfirmRow
    );

    // Quick-open row for Missions Log & Rules Guide
    const infoLinks = document.createElement('div');
    infoLinks.className = 'ds-pause-links';

    const logLinkBtn = document.createElement('button');
    logLinkBtn.type = 'button';
    logLinkBtn.className = 'ds-btn-secondary';
    logLinkBtn.textContent = '📋 MISSIONS LOG';
    logLinkBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      logLinkBtn.blur();
      this.openMissionsLog();
    });

    const guideLinkBtn = document.createElement('button');
    guideLinkBtn.type = 'button';
    guideLinkBtn.className = 'ds-btn-secondary';
    guideLinkBtn.textContent = '📖 RULES & GUIDE';
    guideLinkBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      guideLinkBtn.blur();
      this.openGuide();
    });

    infoLinks.append(logLinkBtn, guideLinkBtn);

    const actions = document.createElement('div');
    actions.className = 'ds-pause-actions';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'ds-btn-secondary';
    resetBtn.textContent = 'RESET CAR';
    resetBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      resetBtn.blur();
      this.callbacks.onResetCar();
      this.callbacks.onResume();
    });

    const garageBtn = document.createElement('button');
    garageBtn.type = 'button';
    garageBtn.className = 'ds-btn-secondary';
    garageBtn.textContent = 'GARAGE';
    garageBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      garageBtn.blur();
      this.setPaused(false);
      this.callbacks.onOpenGarageFromPause();
    });

    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'ds-btn-primary';
    resumeBtn.textContent = 'RESUME';
    resumeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      resumeBtn.blur();
      this.callbacks.onResume();
    });

    actions.append(resetBtn, garageBtn, resumeBtn);
    body.append(
      this.pauseMissionBox,
      infoLinks,
      worldCard,
      settingsCard,
      legendCard,
      grid,
      actions
    );
    panel.append(header, body);
    backdrop.appendChild(panel);
    return backdrop;
  }

  private buildOutcomeModal(): {
    backdrop: HTMLDivElement;
    panel: HTMLDivElement;
    kindBadge: HTMLDivElement;
    titleEl: HTMLHeadingElement;
    missionTag: HTMLDivElement;
    subtitleEl: HTMLParagraphElement;
    actionsEl: HTMLDivElement;
  } {
    const backdrop = document.createElement('div');
    backdrop.className = 'ds-modal-backdrop ds-outcome-backdrop ds-hidden';

    const panel = document.createElement('div');
    panel.className = 'ds-outcome-panel';

    const kindBadge = document.createElement('div');
    kindBadge.className = 'ds-outcome-badge';
    kindBadge.textContent = 'JOB FAILED';

    const titleEl = document.createElement('h2');
    titleEl.className = 'ds-outcome-title';
    titleEl.textContent = 'MISSION FAILED';

    const missionTag = document.createElement('div');
    missionTag.className = 'ds-outcome-mission ds-hidden';

    const subtitleEl = document.createElement('p');
    subtitleEl.className = 'ds-outcome-subtitle';

    const actionsEl = document.createElement('div');
    actionsEl.className = 'ds-outcome-actions';

    panel.append(kindBadge, titleEl, missionTag, subtitleEl, actionsEl);
    backdrop.appendChild(panel);

    return {
      backdrop,
      panel,
      kindBadge,
      titleEl,
      missionTag,
      subtitleEl,
      actionsEl,
    };
  }

  private syncSettingsUI(): void {
    for (const item of this.timeBtns) {
      item.btn.classList.toggle('active', item.value === this.currentSettings.timeOfDay);
    }
    for (const item of this.cameraBtns) {
      item.btn.classList.toggle('active', item.value === this.currentSettings.cameraMode);
    }
    for (const item of this.driftStyleBtns) {
      item.btn.classList.toggle('active', item.value === this.currentSettings.driftStyle);
    }
    if (this.driftStyleDescEl) {
      this.driftStyleDescEl.textContent =
        this.currentSettings.driftStyle === 'pro'
          ? 'PRO active: reduced assist · countersteer for +50% drift cash!'
          : 'Reduced assist in PRO 1.5× · +50% drift cash';
    }

    const speedPct = Math.round(this.currentSettings.autoGasSpeed * 100);
    if (document.activeElement !== this.autoGasSlider) {
      this.autoGasSlider.value = String(speedPct);
    }
    this.autoGasValBadge.textContent = `${speedPct}%`;

    for (const item of this.autoGasPresetBtns) {
      const isMatch = Math.abs(this.currentSettings.autoGasSpeed - item.value) < 0.025;
      item.btn.classList.toggle('active', isMatch);
    }

    const autoStart = this.currentSettings.autoStartMissions;
    this.autoStartToggleBtn.classList.toggle('on', autoStart);
    this.autoStartToggleBtn.textContent = autoStart ? 'ON' : 'OFF';
    this.autoStartToggleBtn.setAttribute('aria-pressed', autoStart ? 'true' : 'false');

    const isStick = this.currentSteeringMode === 'stick';
    this.steerStickBtn.classList.toggle('active', isStick);
    this.steerButtonsBtn.classList.toggle('active', !isStick);

    const sensPct = Math.round(this.currentSettings.steeringSensitivity * 100);
    if (document.activeElement !== this.sensitivitySlider) {
      this.sensitivitySlider.value = String(sensPct);
    }
    this.sensitivityValBadge.textContent = `${sensPct}%`;
  }

  public syncSettings(
    settings: GameSettings,
    steeringMode: TouchSteeringMode
  ): void {
    const changed =
      Math.abs(this.currentSettings.autoGasSpeed - settings.autoGasSpeed) > 0.001 ||
      this.currentSettings.autoStartMissions !== settings.autoStartMissions ||
      Math.abs(
        this.currentSettings.steeringSensitivity - settings.steeringSensitivity
      ) > 0.001 ||
      this.currentSettings.timeOfDay !== settings.timeOfDay ||
      this.currentSettings.driftStyle !== settings.driftStyle ||
      this.currentSettings.cameraMode !== settings.cameraMode ||
      this.currentSteeringMode !== steeringMode;

    if (!changed) return;
    this.currentSettings = { ...settings };
    this.currentSteeringMode = steeringMode;
    this.syncSettingsUI();
  }

  // ==================== OUTCOME MODAL (MISSION FAILED / BUSTED) ====================

  public showOutcomeModal(outcome: OutcomeModalState): void {
    this.outcomeOpen = true;
    this.closeGarage();
    this.closeMissionsDrawer();
    this.setPaused(false);

    const isBusted = outcome.kind === 'busted';
    this.outcomePanel.classList.toggle('kind-busted', isBusted);
    this.outcomePanel.classList.toggle('kind-failed', !isBusted);

    this.outcomeKindBadge.textContent = isBusted
      ? 'POLICE INTERCEPT'
      : 'STREET JOB FAILED';
    this.outcomeTitleEl.textContent = outcome.title;
    this.outcomeSubtitleEl.textContent = outcome.subtitle;

    if (outcome.missionTitle) {
      this.outcomeMissionTag.textContent = outcome.missionTitle;
      this.outcomeMissionTag.classList.remove('ds-hidden');
    } else {
      this.outcomeMissionTag.classList.add('ds-hidden');
    }

    this.outcomeActionsEl.innerHTML = '';

    if (outcome.canRetryMission) {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'ds-outcome-btn ds-outcome-btn-retry';
      retryBtn.textContent = 'RETRY MISSION';
      retryBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        retryBtn.blur();
        this.hideOutcomeModal();
        this.callbacks.onRetryMission();
      });

      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'ds-outcome-btn ds-outcome-btn-secondary';
      backBtn.textContent = 'BACK TO STREETS';
      backBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        backBtn.blur();
        this.hideOutcomeModal();
        this.callbacks.onDismissOutcome();
      });

      this.outcomeActionsEl.append(retryBtn, backBtn);
    } else {
      const roadBtn = document.createElement('button');
      roadBtn.type = 'button';
      roadBtn.className = 'ds-outcome-btn ds-outcome-btn-cyan';
      roadBtn.textContent = 'BACK ON THE ROAD';
      roadBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        roadBtn.blur();
        this.hideOutcomeModal();
        this.callbacks.onDismissOutcome();
      });

      const plazaBtn = document.createElement('button');
      plazaBtn.type = 'button';
      plazaBtn.className = 'ds-outcome-btn ds-outcome-btn-secondary';
      plazaBtn.textContent = 'RESPAWN AT PLAZA';
      plazaBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        plazaBtn.blur();
        this.hideOutcomeModal();
        this.callbacks.onRestartAtPlaza();
      });

      this.outcomeActionsEl.append(roadBtn, plazaBtn);
    }

    this.outcomeBackdrop.classList.remove('ds-hidden');
  }

  public hideOutcomeModal(): void {
    this.outcomeOpen = false;
    this.outcomeBackdrop.classList.add('ds-hidden');
  }

  public isOutcomeModalOpen(): boolean {
    return this.outcomeOpen;
  }

  // ==================== TITLE SCREEN ====================

  public showTitleScreen(): void {
    this.hideOutcomeModal();
    this.titleOverlay.classList.remove('ds-hidden');
  }

  public hideTitleScreen(): void {
    this.titleOverlay.classList.add('ds-hidden');
  }

  // ==================== 2-TAB GARAGE + 3D SPINNING SHOWROOM ====================

  public openGarage(
    save: SaveData,
    cars: CarSpec[],
    focusCarId?: string,
    testDrive?: TestDriveState
  ): void {
    this.garageOpen = true;
    this.lastSaveRef = save;
    this.lastCarsRef = cars;
    this.lastTestDriveRef = testDrive;
    this.previewCarId = focusCarId ?? save.selectedCarId;
    if (focusCarId) {
      this.garageTab = 'cars';
    }
    this.hideOutcomeModal();
    this.closeMissionsDrawer();
    this.setPaused(false);
    this.lastGarageSig = '';
    this.garageBackdrop.classList.remove('ds-hidden');
    this.renderGarage(save, cars, testDrive);

    const sr = this.ensureShowroom();
    if (sr) {
      sr.resize();
      sr.setActive(true);
    }
  }

  public closeGarage(): void {
    this.garageOpen = false;
    this.garageBackdrop.classList.add('ds-hidden');
    this.showroom?.setActive(false);
  }

  public isGarageOpen(): boolean {
    return this.garageOpen;
  }

  public syncGarage(
    save: SaveData,
    cars: CarSpec[],
    testDrive?: TestDriveState
  ): void {
    this.lastSaveRef = save;
    this.lastCarsRef = cars;
    this.lastTestDriveRef = testDrive;
    if (!this.garageOpen) return;
    this.renderGarage(save, cars, testDrive);
  }

  private renderGarage(
    save: SaveData,
    cars: CarSpec[],
    testDrive?: TestDriveState
  ): void {
    const td = testDrive ?? this.lastTestDriveRef;
    const unlockedCount = cars.filter(
      (c) => c.defaultUnlocked || save.unlockedCars.includes(c.id)
    ).length;

    const sig = [
      this.garageTab,
      this.previewCarId ?? '',
      Math.floor(save.cash),
      save.selectedCarId,
      save.unlockedCars.join(','),
      JSON.stringify(save.carColors),
      JSON.stringify(save.carUpgrades ?? {}),
      JSON.stringify(save.carCustom ?? {}),
      (save.unlockedSmokes ?? []).join(','),
      (save.unlockedSpoilers ?? []).join(','),
      (save.unlockedUnderglows ?? []).join(','),
      td?.active ? `${td.carId}:${Math.ceil(td.timeRemaining)}` : 'no-td',
      (td?.usedThisSession ?? []).join(','),
      getTestDriveCooldownSignature(td?.cooldowns),
      cars.length,
    ].join('|');

    if (sig === this.lastGarageSig) return;
    this.lastGarageSig = sig;

    this.garageBankPill.textContent = `BANK $${Math.floor(save.cash).toLocaleString()}`;
    this.garageTabCarsBtn.textContent = `CARS (${unlockedCount}/${cars.length})`;
    this.garageTabCarsBtn.className =
      this.garageTab === 'cars' ? 'ds-tab-btn active' : 'ds-tab-btn';
    this.garageTabTuneBtn.className =
      this.garageTab === 'tune' ? 'ds-tab-btn active' : 'ds-tab-btn';
    this.garageTabCarsBtn.setAttribute(
      'aria-pressed',
      this.garageTab === 'cars' ? 'true' : 'false'
    );
    this.garageTabTuneBtn.setAttribute(
      'aria-pressed',
      this.garageTab === 'tune' ? 'true' : 'false'
    );
    this.garageGrid.classList.toggle('ds-hidden', this.garageTab !== 'cars');
    this.garageTuneWrap.classList.toggle('ds-hidden', this.garageTab !== 'tune');

    this.syncShowroomCar(save, cars);

    if (this.garageTab === 'cars') {
      this.renderCarsTab(save, cars, td);
    } else {
      this.renderTuneTab(save, cars);
    }
  }

  private renderStatBars(container: HTMLElement, stats: CarSpec['stats']): void {
    const statRows: Array<[string, number, string]> = [
      ['SPEED', stats.speed, 'stat-speed'],
      ['DRIFT', stats.drift, 'stat-drift'],
      ['HANDLING', stats.handling, 'stat-handling'],
      ['ARMOR', stats.armor, 'stat-armor'],
    ];
    for (const [label, val, cls] of statRows) {
      const row = document.createElement('div');
      row.className = 'ds-stat-row';
      const lbl = document.createElement('span');
      lbl.textContent = label;
      const track = document.createElement('div');
      track.className = 'ds-stat-track';
      const fill = document.createElement('div');
      fill.className = `ds-stat-fill ${cls}`;
      fill.style.width = `${Math.max(0, Math.min(100, val))}%`;
      track.appendChild(fill);
      const num = document.createElement('span');
      num.className = 'ds-stat-val';
      num.textContent = String(Math.round(val));
      row.append(lbl, track, num);
      container.appendChild(row);
    }
  }

  private renderCarsTab(
    save: SaveData,
    cars: CarSpec[],
    testDrive?: TestDriveState
  ): void {
    this.garageGrid.innerHTML = '';
    const unlockedSet = new Set(save.unlockedCars);
    const usedSet = new Set(testDrive?.usedThisSession ?? []);

    for (const car of cars) {
      const unlocked = unlockedSet.has(car.id) || car.defaultUnlocked;
      const equipped = save.selectedCarId === car.id;
      const previewing = (this.previewCarId ?? save.selectedCarId) === car.id;
      const canAfford = save.cash >= car.price;
      const activeColor = save.carColors[car.id] ?? car.defaultColor;
      const upg = save.carUpgrades?.[car.id] ?? DEFAULT_CAR_UPGRADES;
      const custom = save.carCustom?.[car.id] ?? getDefaultCarCustomization(car);
      const effective = getEffectiveCarSpec(car, upg, custom);
      const totalLvl = upg.engine + upg.driftKit + upg.nitro + upg.armor;
      const glowHex = UNDERGLOW_HEX[custom.underglow];

      const card = document.createElement('div');
      card.className = `ds-car-card${equipped ? ' equipped' : ''}${previewing ? ' previewing' : ''}${unlocked ? '' : ' locked'}`;
      card.addEventListener('click', () => {
        if (this.previewCarId !== car.id) {
          this.previewCarId = car.id;
          this.lastGarageSig = '';
          this.renderGarage(save, cars, testDrive);
        }
      });

      const banner = document.createElement('div');
      banner.className = 'ds-car-banner';
      const preview = document.createElement('div');
      preview.className = 'ds-car-swatch-preview';
      preview.style.background = activeColor;
      if (glowHex) {
        preview.style.boxShadow = `0 2px 0 #4a3525, 0 5px 14px ${glowHex}`;
      }

      const tags = document.createElement('div');
      tags.className = 'ds-car-tags';
      const topTags = document.createElement('div');
      topTags.className = 'ds-car-tags-row';
      const classTag = document.createElement('span');
      classTag.className = 'ds-car-class-tag';
      classTag.textContent = formatBodyStyle(car.bodyStyle);
      topTags.appendChild(classTag);
      if (totalLvl > 0) {
        const tuneBadge = document.createElement('span');
        tuneBadge.className = 'ds-car-tune-tag';
        tuneBadge.textContent = `TUNE +${totalLvl}`;
        topTags.appendChild(tuneBadge);
      }

      const smokeTag = document.createElement('span');
      smokeTag.className = `ds-car-smoke-tag smoke-${effective.tuning.smokeStyle}`;
      smokeTag.textContent = `${effective.tuning.smokeStyle} smoke`;
      tags.append(topTags, smokeTag);
      banner.append(preview, tags);

      const nameEl = document.createElement('div');
      nameEl.className = 'ds-car-name';
      nameEl.textContent = car.name;

      const subEl = document.createElement('div');
      subEl.className = 'ds-car-sub';
      subEl.textContent = car.subtitle;

      const statList = document.createElement('div');
      statList.className = 'ds-stat-list';
      this.renderStatBars(statList, effective.stats);

      const swatchesRow = document.createElement('div');
      swatchesRow.className = 'ds-swatches-row';
      for (const hex of PAINT_SWATCHES) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = `ds-swatch-btn${activeColor.toLowerCase() === hex.toLowerCase() ? ' active' : ''}`;
        sw.style.backgroundColor = hex;
        sw.title = unlocked
          ? `Paint: ${SWATCH_NAMES[hex] ?? hex}`
          : 'Unlock car to paint';
        sw.disabled = !unlocked;
        sw.addEventListener('click', (e) => {
          e.stopPropagation();
          sw.blur();
          this.previewCarId = car.id;
          this.callbacks.onSelectColor(car.id, hex);
        });
        swatchesRow.appendChild(sw);
      }

      const actionRow = document.createElement('div');
      actionRow.className = 'ds-car-action-row';

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      if (equipped) {
        actionBtn.className = 'ds-car-action-btn state-equipped';
        actionBtn.textContent = '✓ EQUIPPED';
        actionBtn.disabled = true;

        const tuneBtn = document.createElement('button');
        tuneBtn.type = 'button';
        tuneBtn.className = 'ds-car-tune-shortcut';
        tuneBtn.textContent = 'TUNE →';
        tuneBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          tuneBtn.blur();
          this.previewCarId = car.id;
          this.setGarageTab('tune');
        });
        actionRow.append(actionBtn, tuneBtn);
      } else if (unlocked) {
        actionBtn.className = 'ds-car-action-btn state-equip';
        actionBtn.textContent = 'EQUIP';
        actionBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          actionBtn.blur();
          this.previewCarId = car.id;
          this.callbacks.onSelectCar(car.id);
        });
        actionRow.appendChild(actionBtn);
      } else {
        if (canAfford) {
          actionBtn.className = 'ds-car-action-btn state-buy';
          actionBtn.textContent = `BUY $${car.price.toLocaleString()}`;
          actionBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            actionBtn.blur();
            this.previewCarId = car.id;
            this.callbacks.onBuyCar(car.id);
          });
        } else {
          actionBtn.className = 'ds-car-action-btn state-locked';
          actionBtn.textContent = `$${car.price.toLocaleString()}`;
          actionBtn.title = `Need $${(car.price - Math.floor(save.cash)).toLocaleString()} more`;
          actionBtn.disabled = true;
        }

        // Free 60s Test Drive button on every locked car!
        const testBtn = document.createElement('button');
        testBtn.type = 'button';
        const isDrivingThis = Boolean(testDrive?.active && testDrive.carId === car.id);
        const cooldownMs = getTestDriveCooldownRemainingMs(
          car.id,
          testDrive?.cooldowns
        );
        const alreadyUsed = cooldownMs > 0 || usedSet.has(car.id);

        if (isDrivingThis) {
          testBtn.className = 'ds-car-test-btn active';
          testBtn.textContent = `${Math.ceil(testDrive?.timeRemaining ?? 0)}s`;
          testBtn.disabled = true;
        } else if (cooldownMs > 0) {
          testBtn.className = 'ds-car-test-btn used';
          testBtn.textContent = formatTestDriveCooldown(cooldownMs);
          testBtn.title = '60-minute cooldown per car after a test drive';
          testBtn.disabled = true;
        } else if (alreadyUsed) {
          testBtn.className = 'ds-car-test-btn used';
          testBtn.textContent = 'Test again in 60m';
          testBtn.disabled = true;
        } else {
          testBtn.className = 'ds-car-test-btn';
          testBtn.textContent = 'TEST 60s';
          testBtn.title = 'Free 60-second street test drive (60m cooldown per car)';
          testBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            testBtn.blur();
            this.closeGarage();
            this.callbacks.onStartTestDrive(car.id);
          });
        }

        actionRow.append(actionBtn, testBtn);
      }

      card.append(banner, nameEl, subEl, statList, swatchesRow, actionRow);
      this.garageGrid.appendChild(card);
    }
  }

  private renderTuneTab(save: SaveData, cars: CarSpec[]): void {
    this.garageTuneWrap.innerHTML = '';

    const car = cars.find((c) => c.id === save.selectedCarId) ?? cars[0];
    if (!car) return;

    const upg = save.carUpgrades?.[car.id] ?? { ...DEFAULT_CAR_UPGRADES };
    const custom = save.carCustom?.[car.id] ?? getDefaultCarCustomization(car);
    const activeColor = save.carColors[car.id] ?? car.defaultColor;
    const effective = getEffectiveCarSpec(car, upg, custom);
    const ownedSpoilers = new Set<SpoilerStyle>(save.unlockedSpoilers ?? ['stock']);
    const ownedUnderglows = new Set<UnderglowColor>(save.unlockedUnderglows ?? ['none']);
    const ownedSmokes = new Set<SmokeStyle>(save.unlockedSmokes ?? ['classic', 'iridescent']);
    ownedSmokes.add(car.tuning.smokeStyle);

    // Top Active Car Summary Header
    const summary = document.createElement('div');
    summary.className = 'ds-tune-summary';

    const sumLeft = document.createElement('div');
    sumLeft.className = 'ds-tune-car-id';
    const preview = document.createElement('div');
    preview.className = 'ds-car-swatch-preview ds-tune-preview';
    preview.style.background = activeColor;
    const glowHex = UNDERGLOW_HEX[custom.underglow];
    if (glowHex) {
      preview.style.boxShadow = `0 2px 0 #4a3525, 0 6px 18px ${glowHex}`;
    }

    const carText = document.createElement('div');
    carText.className = 'ds-tune-car-meta';
    const carTitle = document.createElement('div');
    carTitle.className = 'ds-car-name';
    carTitle.textContent = car.name;
    const carSub = document.createElement('div');
    carSub.className = 'ds-setting-desc';
    carSub.textContent = `${formatBodyStyle(car.bodyStyle)} · Spoiler: ${custom.spoiler.toUpperCase()} · Smoke: ${custom.smokeStyle.toUpperCase()}`;
    carText.append(carTitle, carSub);
    sumLeft.append(preview, carText);

    const statList = document.createElement('div');
    statList.className = 'ds-stat-list ds-tune-stats';
    this.renderStatBars(statList, effective.stats);

    summary.append(sumLeft, statList);
    this.garageTuneWrap.appendChild(summary);

    // 2-Column Body: Performance Upgrades + Visual Mods
    const cols = document.createElement('div');
    cols.className = 'ds-tune-columns';

    // Column 1: Performance Upgrades (Lv 0-3)
    const perfCol = document.createElement('div');
    perfCol.className = 'ds-tune-section';
    const perfTitle = document.createElement('div');
    perfTitle.className = 'ds-section-label';
    perfTitle.textContent = 'PERFORMANCE UPGRADES (LV 0–3)';
    perfCol.appendChild(perfTitle);

    for (const meta of UPGRADE_META) {
      const lvl = Math.max(0, Math.min(3, Math.floor(upg[meta.key] ?? 0)));
      const maxed = lvl >= 3;
      const nextPrice = maxed ? 0 : UPGRADE_PRICES[lvl] ?? 1800;
      const canAfford = !maxed && save.cash >= nextPrice;

      const row = document.createElement('div');
      row.className = 'ds-upgrade-row';

      const info = document.createElement('div');
      info.className = 'ds-upgrade-info';
      const head = document.createElement('div');
      head.className = 'ds-upgrade-head';
      const name = document.createElement('span');
      name.className = 'ds-setting-name';
      name.textContent = meta.label;
      const lvlLbl = document.createElement('span');
      lvlLbl.className = 'ds-upgrade-lvl';
      lvlLbl.textContent = `LV ${lvl}/3`;
      head.append(name, lvlLbl);

      const desc = document.createElement('span');
      desc.className = 'ds-setting-desc';
      desc.textContent = meta.desc;

      const pips = document.createElement('div');
      pips.className = 'ds-upgrade-pips';
      for (let i = 0; i < 3; i++) {
        const pip = document.createElement('span');
        pip.className = `ds-upgrade-pip${i < lvl ? ' lit' : ''}`;
        pips.appendChild(pip);
      }

      info.append(head, desc, pips);

      const btn = document.createElement('button');
      btn.type = 'button';
      if (maxed) {
        btn.className = 'ds-upgrade-btn maxed';
        btn.textContent = '✓ MAXED';
        btn.disabled = true;
      } else if (canAfford) {
        btn.className = 'ds-upgrade-btn buy';
        btn.textContent = `UPGRADE $${nextPrice.toLocaleString()}`;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          btn.blur();
          this.callbacks.onBuyUpgrade(car.id, meta.key);
        });
      } else {
        btn.className = 'ds-upgrade-btn locked';
        btn.textContent = `$${nextPrice.toLocaleString()}`;
        btn.title = `Need $${(nextPrice - Math.floor(save.cash)).toLocaleString()} more`;
        btn.disabled = true;
      }

      row.append(info, btn);
      perfCol.appendChild(row);
    }

    // Column 2: Visual Mods (Paint, Underglow, Spoiler, Tire Smoke)
    const styleCol = document.createElement('div');
    styleCol.className = 'ds-tune-section';
    const styleTitle = document.createElement('div');
    styleTitle.className = 'ds-section-label';
    styleTitle.textContent = 'VISUAL MODS & FINISH';
    styleCol.appendChild(styleTitle);

    // Paint Color Swatches
    const paintGroup = document.createElement('div');
    paintGroup.className = 'ds-mod-group';
    const paintLbl = document.createElement('div');
    paintLbl.className = 'ds-mod-label';
    paintLbl.textContent = 'PAINT COLOR (FREE)';
    const paintRow = document.createElement('div');
    paintRow.className = 'ds-swatches-row ds-tune-swatches';
    for (const hex of PAINT_SWATCHES) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `ds-swatch-btn${activeColor.toLowerCase() === hex.toLowerCase() ? ' active' : ''}`;
      sw.style.backgroundColor = hex;
      sw.title = SWATCH_NAMES[hex] ?? hex;
      sw.addEventListener('click', (e) => {
        e.stopPropagation();
        sw.blur();
        this.callbacks.onSelectColor(car.id, hex);
      });
      paintRow.appendChild(sw);
    }
    paintGroup.append(paintLbl, paintRow);
    styleCol.appendChild(paintGroup);

    // Neon Underglow
    const glowGroup = document.createElement('div');
    glowGroup.className = 'ds-mod-group';
    const glowLbl = document.createElement('div');
    glowLbl.className = 'ds-mod-label';
    glowLbl.textContent = 'NEON UNDERGLOW (TOGGLE 🌙 NIGHT ABOVE TO PREVIEW!)';
    const glowGrid = document.createElement('div');
    glowGrid.className = 'ds-mod-grid';
    for (const opt of UNDERGLOW_OPTIONS) {
      const owned = ownedUnderglows.has(opt.color) || UNDERGLOW_PRICES[opt.color] === 0;
      const active = custom.underglow === opt.color;
      const price = UNDERGLOW_PRICES[opt.color];
      const canBuy = owned || save.cash >= price;
      const hex = UNDERGLOW_HEX[opt.color];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ds-mod-chip${active ? ' active' : ''}${!canBuy ? ' locked' : ''}`;
      btn.disabled = !canBuy;

      const dot = document.createElement('span');
      dot.className = 'ds-mod-dot';
      dot.style.background = hex ?? '#7a5e44';
      if (hex) dot.style.boxShadow = `0 0 8px ${hex}`;

      const txt = document.createElement('span');
      txt.textContent = active
        ? opt.label
        : owned
          ? opt.label
          : `${opt.label} $${price}`;
      btn.append(dot, txt);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        this.callbacks.onSelectUnderglow(car.id, opt.color);
      });
      glowGrid.appendChild(btn);
    }
    glowGroup.append(glowLbl, glowGrid);
    styleCol.appendChild(glowGroup);

    // Rear Spoiler
    const spoilerGroup = document.createElement('div');
    spoilerGroup.className = 'ds-mod-group';
    const spoilerLbl = document.createElement('div');
    spoilerLbl.className = 'ds-mod-label';
    spoilerLbl.textContent = 'REAR SPOILER';
    const spoilerGrid = document.createElement('div');
    spoilerGrid.className = 'ds-mod-grid';
    for (const opt of SPOILER_OPTIONS) {
      const owned = ownedSpoilers.has(opt.style) || SPOILER_PRICES[opt.style] === 0;
      const active = custom.spoiler === opt.style;
      const price = SPOILER_PRICES[opt.style];
      const canBuy = owned || save.cash >= price;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ds-mod-chip${active ? ' active' : ''}${!canBuy ? ' locked' : ''}`;
      btn.disabled = !canBuy;
      btn.textContent = active
        ? `✓ ${opt.label}`
        : owned
          ? opt.label
          : `${opt.label} $${price}`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        this.callbacks.onSelectSpoiler(car.id, opt.style);
      });
      spoilerGrid.appendChild(btn);
    }
    spoilerGroup.append(spoilerLbl, spoilerGrid);
    styleCol.appendChild(spoilerGroup);

    // Tire Smoke
    const smokeGroup = document.createElement('div');
    smokeGroup.className = 'ds-mod-group';
    const smokeLbl = document.createElement('div');
    smokeLbl.className = 'ds-mod-label';
    smokeLbl.textContent = 'TIRE SMOKE PALETTE';
    const smokeGrid = document.createElement('div');
    smokeGrid.className = 'ds-mod-grid';
    for (const opt of SMOKE_OPTIONS) {
      const owned = ownedSmokes.has(opt.style) || SMOKE_PRICES[opt.style] === 0;
      const active = custom.smokeStyle === opt.style;
      const price = SMOKE_PRICES[opt.style];
      const canBuy = owned || save.cash >= price;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ds-mod-chip${active ? ' active' : ''}${!canBuy ? ' locked' : ''}`;
      btn.disabled = !canBuy;

      const dot = document.createElement('span');
      dot.className = 'ds-mod-dot';
      dot.style.background = opt.swatch;

      const txt = document.createElement('span');
      txt.textContent = active
        ? opt.label
        : owned
          ? opt.label
          : `${opt.label} $${price}`;
      btn.append(dot, txt);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        this.callbacks.onSelectSmoke(car.id, opt.style);
      });
      smokeGrid.appendChild(btn);
    }
    smokeGroup.append(smokeLbl, smokeGrid);
    styleCol.appendChild(smokeGroup);

    cols.append(perfCol, styleCol);
    this.garageTuneWrap.appendChild(cols);
  }

  // ==================== 3-TAB DRAWER: JOBS (4 CHAPTERS) / RECORDS / DAILY ====================

  public openDrawerTab(tab: DrawerTab): void {
    this.missionsOpen = true;
    this.missionsDrawer.classList.remove('ds-hidden');
    this.setDrawerTab(tab);
  }

  public toggleMissionsDrawer(preferredTab: DrawerTab = 'jobs'): boolean {
    if (this.missionsOpen && this.drawerTab === preferredTab) {
      this.closeMissionsDrawer();
    } else {
      this.openDrawerTab(preferredTab);
    }
    return this.missionsOpen;
  }

  public closeMissionsDrawer(): void {
    this.missionsOpen = false;
    this.missionsDrawer.classList.add('ds-hidden');
  }

  public isMissionsDrawerOpen(): boolean {
    return this.missionsOpen;
  }

  public syncMissions(
    missions: AvailableMissionItem[],
    activeMissionId: string | undefined,
    save?: SaveData,
    dailyPostcard?: DailyPostcardState
  ): void {
    this.lastMissionsRef = missions;
    this.lastActiveMissionId = activeMissionId;
    if (save) this.lastSaveRef = save;
    if (dailyPostcard) this.lastDailyRef = dailyPostcard;

    if (this.missionsLogOpen) {
      this.renderMissionsLog();
    }

    if (!this.missionsOpen) return;

    const completedCount = missions.reduce((a, m) => a + (m.completed ? 1 : 0), 0);
    const jobsLabel = `JOBS (${completedCount}/${missions.length})`;
    if (this.drawerTabJobsBtn.textContent !== jobsLabel) {
      this.drawerTabJobsBtn.textContent = jobsLabel;
    }

    const activeSave = save ?? this.lastSaveRef;
    const dp = dailyPostcard ?? activeSave?.dailyPostcard ?? this.lastDailyRef;
    if (dp) {
      const dDone = dp.goals.reduce((a, g) => a + (g.completed ? 1 : 0), 0);
      const dailyLabel = dp.bonusClaimed ? '☀ ✓' : `☀ ${dDone}/${dp.goals.length}`;
      if (this.drawerTabDailyBtn.textContent !== dailyLabel) {
        this.drawerTabDailyBtn.textContent = dailyLabel;
      }
    }

    if (this.drawerTab === 'jobs') {
      this.renderJobsList(missions, activeMissionId, activeSave);
    } else if (this.drawerTab === 'records' && activeSave) {
      this.renderRecordsTab(missions, activeSave);
    } else if (this.drawerTab === 'daily' && dp) {
      this.renderDailyTab(dp);
    }
  }

  private renderJobsList(
    missions: AvailableMissionItem[],
    activeMissionId: string | undefined,
    save: SaveData | null
  ): void {
    const recSig = save
      ? `${JSON.stringify(save.missionRecords ?? {})}|${(save.claimedChapters ?? []).join(',')}`
      : '';
    const sig = `${activeMissionId ?? ''}|${missions.map((m) => `${m.id}:${m.completed ? 1 : 0}`).join(',')}|${recSig}`;
    if (sig === this.lastMissionsSig) return;
    this.lastMissionsSig = sig;

    this.missionsList.innerHTML = '';
    const byId = new Map(missions.map((m) => [m.id, m]));
    const claimedSet = new Set(save?.claimedChapters ?? []);
    const renderedIds = new Set<string>();

    const appendJobRow = (m: AvailableMissionItem, container: HTMLElement) => {
      renderedIds.add(m.id);
      const isActive = Boolean(activeMissionId && activeMissionId === m.id);
      const rec = save?.missionRecords?.[m.id];
      const diff = getMissionDifficulty(m.id);
      const medal = rec?.medal && rec.medal !== 'none' ? MEDAL_DISPLAY[rec.medal] : null;
      const medalCfg = getMissionMedalsConfig(m.id);

      const row = document.createElement('div');
      row.className = `ds-job-row${isActive ? ' active-job' : ''}`;

      const info = document.createElement('div');
      info.className = 'ds-job-info';

      const tags = document.createElement('div');
      tags.className = 'ds-job-tags';

      const typePill = document.createElement('span');
      typePill.className = `ds-mission-type type-${m.type}`;
      typePill.textContent = m.type.toUpperCase();

      const diffStars = document.createElement('span');
      diffStars.className = `ds-job-diff diff-${diff}`;
      diffStars.textContent = '★'.repeat(diff);
      diffStars.title = diff === 1 ? 'Easy' : diff === 2 ? 'Medium' : 'Hard';

      tags.append(typePill, diffStars);

      if (medal) {
        const medPill = document.createElement('span');
        medPill.className = `ds-medal-pill ${medal.cls}`;
        medPill.textContent = medal.label;
        tags.appendChild(medPill);
      } else if (m.completed) {
        const done = document.createElement('span');
        done.className = 'ds-job-done';
        done.textContent = '✓ DONE';
        tags.appendChild(done);
      }

      const name = document.createElement('div');
      name.className = 'ds-job-name';
      name.textContent = m.title;

      const reward = document.createElement('div');
      reward.className = 'ds-job-reward';
      const pbParts: string[] = [];
      if (rec?.bestTimeSec != null) pbParts.push(`PB ${rec.bestTimeSec.toFixed(1)}s`);
      if (!medal || rec?.medal !== 'ace') {
        const target =
          rec?.medal === 'gold'
            ? `Ace ≤${medalCfg.ace}s`
            : `Gold ≤${medalCfg.gold}s`;
        pbParts.push(target);
      }
      reward.textContent = `$${Math.floor(m.reward).toLocaleString()} · ${pbParts.join(' · ')}`;

      info.append(tags, name, reward);

      const btn = document.createElement('button');
      btn.type = 'button';
      if (isActive) {
        btn.className = 'ds-job-btn cancel';
        btn.textContent = 'ABORT';
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          btn.blur();
          this.callbacks.onCancelMission();
        });
      } else {
        btn.className = 'ds-job-btn';
        btn.textContent = m.completed ? 'REPLAY' : 'START';
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          btn.blur();
          this.closeMissionsDrawer();
          this.callbacks.onStartMission(m.id);
        });
      }

      row.append(info, btn);
      container.appendChild(row);
    };

    // Group all 10 missions cleanly under the 4 Italian Job Story Chapters
    for (const ch of STORY_CHAPTERS) {
      const chMissions = ch.missionIds
        .map((id) => byId.get(id))
        .filter((x): x is AvailableMissionItem => Boolean(x));
      if (chMissions.length === 0) continue;

      const doneInCh = chMissions.filter((m) => m.completed).length;
      const chClaimed = claimedSet.has(ch.id) || doneInCh === chMissions.length;

      const chBlock = document.createElement('div');
      chBlock.className = 'ds-chapter-group';

      const chHead = document.createElement('div');
      chHead.className = `ds-chapter-head${chClaimed ? ' cleared' : ''}`;

      const chLeft = document.createElement('div');
      chLeft.className = 'ds-chapter-left';
      const chTitle = document.createElement('div');
      chTitle.className = 'ds-chapter-title';
      chTitle.textContent = `CH. ${ch.roman} · ${ch.title}`;
      const chSub = document.createElement('div');
      chSub.className = 'ds-chapter-sub';
      chSub.textContent = `${ch.fixer} · ${doneInCh}/${chMissions.length} jobs`;
      chLeft.append(chTitle, chSub);

      const chBonus = document.createElement('span');
      chBonus.className = `ds-chapter-bonus${chClaimed ? ' claimed' : ''}`;
      chBonus.textContent = chClaimed
        ? '✓ CLEARED'
        : `+$${ch.reward.toLocaleString()}`;

      chHead.append(chLeft, chBonus);
      chBlock.appendChild(chHead);

      for (const m of chMissions) {
        appendJobRow(m, chBlock);
      }
      this.missionsList.appendChild(chBlock);
    }

    // Fallback for any non-chapter missions
    for (const m of missions) {
      if (!renderedIds.has(m.id)) {
        appendJobRow(m, this.missionsList);
      }
    }
  }

  private renderDailyTab(dp: DailyPostcardState): void {
    const sig = JSON.stringify(dp);
    if (sig === this.lastDailySig) return;
    this.lastDailySig = sig;

    this.dailyWrap.innerHTML = '';

    const dist = DISTRICT_DISPLAY[dp.postcardDistrict] ?? DISTRICT_DISPLAY.sakura;
    const completedGoals = dp.goals.filter((g) => g.completed).length;

    // 1. Today's Vintage Solar Riviera Postcard
    const card = document.createElement('div');
    card.className = `ds-postcard-card${dp.bonusClaimed ? ' stamped' : ''}`;

    const stripe = document.createElement('div');
    stripe.className = 'ds-postcard-airmail';

    const top = document.createElement('div');
    top.className = 'ds-postcard-top';

    const left = document.createElement('div');
    left.className = 'ds-postcard-title-wrap';
    const distTag = document.createElement('div');
    distTag.className = 'ds-postcard-district';
    distTag.textContent = `${dist.emblem} ${dist.label}`;
    const pTitle = document.createElement('div');
    pTitle.className = 'ds-postcard-title';
    pTitle.textContent = dp.postcardTitle;
    left.append(distTag, pTitle);

    const streakStamp = document.createElement('div');
    streakStamp.className = 'ds-streak-stamp';
    const streakDay = document.createElement('div');
    streakDay.className = 'ds-streak-num';
    streakDay.textContent = `DAY ${Math.max(1, dp.streak)} ☀`;
    const streakLbl = document.createElement('div');
    streakLbl.className = 'ds-streak-lbl';
    streakLbl.textContent = 'STREAK';
    streakStamp.append(streakDay, streakLbl);

    top.append(left, streakStamp);

    // 3 Bite-Sized Daily Goals
    const goalsList = document.createElement('div');
    goalsList.className = 'ds-daily-goals';

    for (const goal of dp.goals) {
      const gRow = document.createElement('div');
      gRow.className = `ds-daily-goal${goal.completed ? ' done' : ''}`;

      const gHead = document.createElement('div');
      gHead.className = 'ds-daily-goal-head';
      const gTitle = document.createElement('span');
      gTitle.className = 'ds-daily-goal-title';
      gTitle.textContent = goal.title;
      const gReward = document.createElement('span');
      gReward.className = `ds-daily-goal-reward${goal.completed ? ' done' : ''}`;
      gReward.textContent = goal.completed
        ? '✓ STAMPED'
        : `+$${goal.reward.toLocaleString()}`;
      gHead.append(gTitle, gReward);

      const gBarRow = document.createElement('div');
      gBarRow.className = 'ds-daily-bar-row';
      const track = document.createElement('div');
      track.className = 'ds-daily-track';
      const fill = document.createElement('div');
      fill.className = 'ds-daily-fill';
      const pct = Math.max(
        0,
        Math.min(100, (goal.progress / Math.max(1, goal.target)) * 100)
      );
      fill.style.width = `${pct.toFixed(0)}%`;
      track.appendChild(fill);

      const progTxt = document.createElement('span');
      progTxt.className = 'ds-daily-prog-num';
      const valPrefix = goal.kind === 'drift_cash' ? '$' : '';
      progTxt.textContent = `${valPrefix}${Math.min(goal.target, Math.floor(goal.progress))}/${valPrefix}${goal.target}`;
      gBarRow.append(track, progTxt);

      gRow.append(gHead, gBarRow);
      goalsList.appendChild(gRow);
    }

    // Aperitivo Bonus Stamp Footer
    const bonusRow = document.createElement('div');
    bonusRow.className = `ds-aperitivo-bar${dp.bonusClaimed ? ' claimed' : ''}`;
    bonusRow.textContent = dp.bonusClaimed
      ? `✓ POSTCARD STAMPED · +$${dp.bonusReward.toLocaleString()} APERITIVO BONUS EARNED!`
      : `CLEAR ALL 3 GOALS (${completedGoals}/${dp.goals.length}) → +$${dp.bonusReward.toLocaleString()} APERITIVO BONUS`;

    card.append(stripe, top, goalsList, bonusRow);
    this.dailyWrap.appendChild(card);

    // 2. Collectible Stamped Postcards Gallery
    const collected = new Set(dp.collectedPostcards ?? []);
    const galleryCard = document.createElement('div');
    galleryCard.className = 'ds-lb-card';

    const gHeader = document.createElement('div');
    gHeader.className = 'ds-setting-row-head';
    const gHeading = document.createElement('span');
    gHeading.className = 'ds-section-label';
    gHeading.textContent = 'POSTCARD COLLECTION';
    const gCount = document.createElement('span');
    gCount.className = 'ds-setting-val-pill';
    gCount.textContent = `${collected.size}/${RIVIERA_POSTCARDS.length}`;
    gHeader.append(gHeading, gCount);

    const galleryGrid = document.createElement('div');
    galleryGrid.className = 'ds-postcard-gallery';

    for (const tpl of RIVIERA_POSTCARDS) {
      const isOwned = collected.has(tpl.id);
      const dMeta = DISTRICT_DISPLAY[tpl.district] ?? DISTRICT_DISPLAY.sakura;
      const tile = document.createElement('div');
      tile.className = `ds-postcard-tile${isOwned ? ' owned' : ''}`;
      const ico = document.createElement('span');
      ico.className = 'ds-postcard-tile-ico';
      ico.textContent = dMeta.emblem;
      const name = document.createElement('span');
      name.className = 'ds-postcard-tile-name';
      name.textContent = tpl.title;
      const badge = document.createElement('span');
      badge.className = 'ds-postcard-tile-state';
      badge.textContent = isOwned ? '✓ STAMPED' : dMeta.label;
      tile.append(ico, name, badge);
      galleryGrid.appendChild(tile);
    }

    galleryCard.append(gHeader, galleryGrid);
    this.dailyWrap.appendChild(galleryCard);
  }

  private buildRankedBoard(
    title: string,
    npcEntries: NpcBenchmarkEntry[],
    playerVal: number,
    formatValue: (v: number) => string
  ): HTMLDivElement {
    const card = document.createElement('div');
    card.className = 'ds-lb-card';

    const head = document.createElement('div');
    head.className = 'ds-section-label';
    head.textContent = title;
    card.appendChild(head);

    const rows = [
      ...npcEntries.map((e) => ({ ...e, isPlayer: false })),
      { name: 'YOU', tag: 'Street Driver', value: playerVal, isPlayer: true },
    ].sort((a, b) => b.value - a.value);

    const list = document.createElement('div');
    list.className = 'ds-lb-rows';

    rows.forEach((entry, idx) => {
      const r = document.createElement('div');
      r.className = `ds-lb-row${entry.isPlayer ? ' is-you' : ''}`;

      const rank = document.createElement('span');
      rank.className = `ds-lb-rank rank-${idx + 1}`;
      rank.textContent = `#${idx + 1}`;

      const who = document.createElement('span');
      who.className = 'ds-lb-name';
      who.textContent = entry.isPlayer ? '★ YOU' : entry.name;

      const val = document.createElement('span');
      val.className = 'ds-lb-val';
      val.textContent = formatValue(entry.value);

      r.append(rank, who, val);
      list.appendChild(r);
    });

    card.appendChild(list);
    return card;
  }

  private renderRecordsTab(
    missions: AvailableMissionItem[],
    save: SaveData
  ): void {
    const sig = [
      save.bestDrift,
      save.longestJumpMeters,
      save.totalEarned,
      save.racesWon,
      save.copsEvaded,
      save.propsSmashed,
      save.totalTakedowns ?? 0,
      save.totalWallTaps ?? 0,
      save.skyRingsCleared ?? 0,
      JSON.stringify(save.missionRecords ?? {}),
      missions.length,
    ].join('|');

    if (sig === this.lastRecordsSig) return;
    this.lastRecordsSig = sig;

    this.recordsWrap.innerHTML = '';

    // 1. Career Stats Strip
    const statsStrip = document.createElement('div');
    statsStrip.className = 'ds-career-strip';
    const statCards: Array<[string, string]> = [
      ['BEST DRIFT', `$${Math.floor(save.bestDrift).toLocaleString()}`],
      ['BEST JUMP', `${Math.round(save.longestJumpMeters ?? 0)}m`],
      ['RACES WON', String(save.racesWon ?? 0)],
      ['TAKEDOWNS', String(save.totalTakedowns ?? 0)],
      ['WALL TAPS', String(save.totalWallTaps ?? 0)],
      ['SKY RINGS', String(save.skyRingsCleared ?? 0)],
    ];
    for (const [label, value] of statCards) {
      const tile = document.createElement('div');
      tile.className = 'ds-career-tile';
      const v = document.createElement('div');
      v.className = 'ds-career-val';
      v.textContent = value;
      const l = document.createElement('div');
      l.className = 'ds-career-lbl';
      l.textContent = label;
      tile.append(v, l);
      statsStrip.appendChild(tile);
    }
    this.recordsWrap.appendChild(statsStrip);

    // 2. Ranked Leaderboards against Syndicate Rivals
    this.recordsWrap.appendChild(
      this.buildRankedBoard(
        '🏆 BEST SINGLE DRIFT',
        NPC_LEADERBOARD_BENCHMARKS.bestDrift,
        Math.floor(save.bestDrift),
        (v) => `$${Math.floor(v).toLocaleString()}`
      )
    );

    this.recordsWrap.appendChild(
      this.buildRankedBoard(
        '🚀 LONGEST RAMP JUMP',
        NPC_LEADERBOARD_BENCHMARKS.longestJump,
        Math.round(save.longestJumpMeters ?? 0),
        (v) => `${Math.round(v)}m`
      )
    );

    this.recordsWrap.appendChild(
      this.buildRankedBoard(
        '💰 CAREER EARNINGS',
        NPC_LEADERBOARD_BENCHMARKS.totalEarned,
        Math.floor(save.totalEarned),
        (v) => `$${Math.floor(v).toLocaleString()}`
      )
    );

    // 3. Per-Mission Personal Bests + Medals vs Syndicate Par Times
    const missionCard = document.createElement('div');
    missionCard.className = 'ds-lb-card';
    const mHead = document.createElement('div');
    mHead.className = 'ds-section-label';
    mHead.textContent = '⏱ MISSION RECORDS & MEDALS';
    missionCard.appendChild(mHead);

    const mRows = document.createElement('div');
    mRows.className = 'ds-lb-rows';

    for (const m of missions) {
      const rec = save.missionRecords?.[m.id];
      const medal = rec?.medal && rec.medal !== 'none' ? MEDAL_DISPLAY[rec.medal] : null;
      const benchmarks = NPC_LEADERBOARD_BENCHMARKS.missions[m.id] ?? [];
      const topRival = benchmarks.reduce<typeof benchmarks[number] | null>(
        (best, cur) => {
          if (!best) return cur;
          if (cur.bestTimeSec != null && best.bestTimeSec != null) {
            return cur.bestTimeSec < best.bestTimeSec ? cur : best;
          }
          return best;
        },
        null
      );

      const r = document.createElement('div');
      r.className = `ds-lb-mission-row${rec ? ' beaten' : ''}`;

      const titleRow = document.createElement('div');
      titleRow.className = 'ds-lb-mission-head';
      const title = document.createElement('div');
      title.className = 'ds-lb-mission-title';
      title.textContent = m.title;
      titleRow.appendChild(title);
      if (medal) {
        const med = document.createElement('span');
        med.className = `ds-medal-pill ${medal.cls}`;
        med.textContent = medal.label;
        titleRow.appendChild(med);
      }

      const meta = document.createElement('div');
      meta.className = 'ds-lb-mission-meta';

      const youSpan = document.createElement('span');
      youSpan.className = 'ds-lb-you-pb';
      if (rec?.bestTimeSec != null) {
        youSpan.textContent = `YOU ${rec.bestTimeSec.toFixed(1)}s`;
      } else if (rec?.bestScore != null) {
        youSpan.textContent = `YOU ${rec.bestScore}`;
      } else {
        youSpan.textContent = 'YOU —';
      }

      const rivalSpan = document.createElement('span');
      rivalSpan.className = 'ds-lb-rival-pb';
      if (topRival?.bestTimeSec != null) {
        rivalSpan.textContent = `${topRival.name} ${topRival.bestTimeSec.toFixed(1)}s`;
      } else if (topRival?.bestScore != null) {
        rivalSpan.textContent = `${topRival.name} ${topRival.bestScore}`;
      } else {
        rivalSpan.textContent = '';
      }

      meta.append(youSpan, rivalSpan);
      r.append(titleRow, meta);
      mRows.appendChild(r);
    }

    missionCard.appendChild(mRows);
    this.recordsWrap.appendChild(missionCard);
  }

  // ==================== ACTIVE MISSION SYNC FOR PAUSE ====================

  public setActiveMissionState(active: boolean, title?: string): void {
    this.activeMissionForPause = active;
    this.activeMissionTitleForPause = title?.trim() || 'Active Job';
    if (this.pauseMissionBox) {
      this.pauseMissionBox.classList.toggle('ds-hidden', !active);
      this.pauseMissionNameEl.textContent = this.activeMissionTitleForPause;
      if (!active) {
        this.pauseConfirmRow.classList.add('ds-hidden');
        this.pauseMissionBtnsRow.classList.remove('ds-hidden');
      }
    }
  }

  // ==================== MISSIONS LOG MODAL (TITLE / PAUSE / GARAGE) ====================

  private buildMissionsLogModal(): {
    backdrop: HTMLDivElement;
    countPill: HTMLSpanElement;
    body: HTMLDivElement;
  } {
    const backdrop = document.createElement('div');
    backdrop.className = 'ds-modal-backdrop ds-overlay-modal-backdrop ds-hidden';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        this.closeMissionsLog();
      }
    });

    const panel = document.createElement('div');
    panel.className = 'ds-log-panel';

    const header = document.createElement('div');
    header.className = 'ds-modal-header';
    const titleWrap = document.createElement('div');
    titleWrap.className = 'ds-modal-title-wrap';
    const title = document.createElement('h2');
    title.className = 'ds-modal-title';
    title.textContent = '📋 MISSIONS LOG';
    const countPill = document.createElement('span');
    countPill.className = 'ds-bank-pill';
    countPill.textContent = '0/10';
    titleWrap.append(title, countPill);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ds-modal-close';
    closeBtn.textContent = 'BACK';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeBtn.blur();
      this.closeMissionsLog();
    });

    header.append(titleWrap, closeBtn);

    const body = document.createElement('div');
    body.className = 'ds-log-body';

    panel.append(header, body);
    backdrop.appendChild(panel);
    return { backdrop, countPill, body };
  }

  public setActiveStageId(stageId: StageId): void {
    if (this.activeStageId === stageId) return;
    this.activeStageId = stageId;
    const def = STAGES.find((s) => s.id === stageId) ?? STAGES[0];
    if (this.titleStageBtn) {
      this.titleStageBtn.textContent = `🗺 STAGE ${def.roman} · ${def.title.toUpperCase()}`;
    }
    this.lastLogSig = '';
    this.lastMissionsSig = '';
    if (this.missionsLogOpen) {
      this.renderMissionsLog();
    }
  }

  public getActiveStageId(): StageId {
    return this.activeStageId;
  }

  public openMissionsLog(): void {
    this.missionsLogOpen = true;
    this.closeGuide();
    this.lastLogSig = '';
    this.renderMissionsLog();
    this.missionsLogBackdrop.classList.remove('ds-hidden');
  }

  public closeMissionsLog(): void {
    this.missionsLogOpen = false;
    this.missionsLogBackdrop.classList.add('ds-hidden');
  }

  public isMissionsLogOpen(): boolean {
    return this.missionsLogOpen;
  }

  private renderMissionsLog(): void {
    const missions = this.lastMissionsRef;
    const save = this.lastSaveRef;
    const completedList = save?.completedMissions ?? [];
    const recSig = save
      ? `${JSON.stringify(save.missionRecords ?? {})}|${completedList.join(',')}|${(save.claimedChapters ?? []).join(',')}`
      : '';
    const sig = `${this.activeStageId}|${this.lastActiveMissionId ?? ''}|${missions.map((m) => `${m.id}:${m.completed ? 1 : 0}`).join(',')}|${recSig}`;
    if (sig === this.lastLogSig) return;
    this.lastLogSig = sig;

    const activeStage = STAGES.find((s) => s.id === this.activeStageId) ?? STAGES[0];
    const completedSet = new Set(completedList);
    const claimedSet = new Set(save?.claimedChapters ?? []);
    const doneTotal = activeStage.missionIds.filter((id) => {
      if (completedSet.has(id)) return true;
      return missions.some((m) => m.id === id && m.completed);
    }).length;
    const totalCount = activeStage.missionIds.length || 10;
    this.missionsLogCountPill.textContent = `${doneTotal}/${totalCount}`;

    if (this.titleStageBtn) {
      this.titleStageBtn.textContent = `🗺 STAGE ${activeStage.roman} · ${activeStage.title.toUpperCase()}`;
    }

    this.missionsLogBody.innerHTML = '';

    // 1. Stages 1–4 Selector Grid
    const stageSectionLabel = document.createElement('div');
    stageSectionLabel.className = 'ds-section-label';
    stageSectionLabel.textContent = 'SELECT STAGE (1–4)';
    this.missionsLogBody.appendChild(stageSectionLabel);

    const stageGrid = document.createElement('div');
    stageGrid.className = 'ds-stage-select-grid';
    const stageCards = getStageSelectCards(completedList, this.activeStageId);

    for (const sc of stageCards) {
      const card = document.createElement('div');
      const stateCls = sc.comingSoon
        ? 'coming-soon'
        : sc.active
        ? 'active'
        : sc.unlocked
        ? 'unlocked'
        : 'locked';
      card.className = `ds-stage-card ${stateCls}`;

      const top = document.createElement('div');
      top.className = 'ds-stage-card-top';
      const roman = document.createElement('span');
      roman.className = 'ds-stage-roman';
      roman.textContent = `STAGE ${sc.stage.roman}`;
      const status = document.createElement('span');
      status.className = `ds-stage-status ${stateCls}`;
      status.textContent = sc.comingSoon
        ? 'COMING SOON'
        : sc.active
        ? 'ACTIVE'
        : sc.unlocked
        ? `${sc.completed}/${sc.total}`
        : `LOCKED`;
      top.append(roman, status);

      const titleEl = document.createElement('div');
      titleEl.className = 'ds-stage-card-title';
      titleEl.textContent = sc.stage.title;

      const subEl = document.createElement('div');
      subEl.className = 'ds-stage-card-sub';
      subEl.textContent = sc.comingSoon
        ? sc.stage.regionLabel
        : !sc.unlocked
        ? sc.stage.unlockRequirement
        : sc.stage.regionLabel;

      card.append(top, titleEl, subEl);

      if (!sc.comingSoon && sc.unlocked && !sc.active) {
        const switchBtn = document.createElement('button');
        switchBtn.type = 'button';
        switchBtn.className = 'ds-stage-switch-btn';
        switchBtn.textContent = `SWITCH TO STAGE ${sc.stage.number}`;
        switchBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          switchBtn.blur();
          this.setActiveStageId(sc.stage.id);
          this.callbacks.onSelectStage(sc.stage.id);
        });
        card.appendChild(switchBtn);
      } else if (sc.active) {
        const activeTag = document.createElement('div');
        activeTag.className = 'ds-stage-active-tag';
        activeTag.textContent = `● PLAYING (${sc.completed}/${sc.total})`;
        card.appendChild(activeTag);
      }

      stageGrid.appendChild(card);
    }

    this.missionsLogBody.appendChild(stageGrid);

    // 2. Active Stage Overall Progress Bar
    const summary = document.createElement('div');
    summary.className = 'ds-log-summary';
    const sumText = document.createElement('div');
    sumText.className = 'ds-log-summary-text';
    sumText.textContent =
      doneTotal >= totalCount
        ? `ALL ${totalCount} STAGE ${activeStage.number} JOBS CLEARED! CHASE ★ ACE MEDALS!`
        : `STAGE ${activeStage.number} (${activeStage.title.toUpperCase()}): ${doneTotal} / ${totalCount} COMPLETED`;
    const sumTrack = document.createElement('div');
    sumTrack.className = 'ds-daily-track';
    const sumFill = document.createElement('div');
    sumFill.className = 'ds-daily-fill';
    sumFill.style.width = `${Math.min(100, Math.round((doneTotal / totalCount) * 100))}%`;
    sumTrack.appendChild(sumFill);
    summary.append(sumText, sumTrack);
    this.missionsLogBody.appendChild(summary);

    const byId = new Map(missions.map((m) => [m.id, m]));
    const rendered = new Set<string>();
    const activeChapters = activeStage.chapters.length > 0 ? activeStage.chapters : STORY_CHAPTERS;

    for (const ch of activeChapters) {
      const chMissions = ch.missionIds
        .map((id) => byId.get(id))
        .filter((x): x is AvailableMissionItem => Boolean(x));

      const chDone = ch.missionIds.filter((id) => {
        const item = byId.get(id);
        return Boolean(item?.completed || completedSet.has(id));
      }).length;
      const chCleared = claimedSet.has(ch.id) || chDone === ch.missionIds.length;

      const block = document.createElement('div');
      block.className = 'ds-log-chapter';

      const chHead = document.createElement('div');
      chHead.className = `ds-chapter-head${chCleared ? ' cleared' : ''}`;
      const chLeft = document.createElement('div');
      chLeft.className = 'ds-chapter-left';
      const chTitle = document.createElement('div');
      chTitle.className = 'ds-chapter-title';
      chTitle.textContent = `CH. ${ch.roman} · ${ch.title}`;
      const chSub = document.createElement('div');
      chSub.className = 'ds-chapter-sub';
      chSub.textContent = `${ch.fixer} · ${chDone}/${ch.missionIds.length} · ${ch.subtitle}`;
      chLeft.append(chTitle, chSub);

      const chBonus = document.createElement('span');
      chBonus.className = `ds-chapter-bonus${chCleared ? ' claimed' : ''}`;
      chBonus.textContent = chCleared ? '✓ CLEARED' : `+$${ch.reward.toLocaleString()}`;
      chHead.append(chLeft, chBonus);
      block.appendChild(chHead);

      for (const m of chMissions) {
        rendered.add(m.id);
        const isDone = m.completed || completedSet.has(m.id);
        const isActive = Boolean(this.lastActiveMissionId && this.lastActiveMissionId === m.id);
        const rec = save?.missionRecords?.[m.id];
        const diff = getMissionDifficulty(m.id);
        const medal = rec?.medal && rec.medal !== 'none' ? MEDAL_DISPLAY[rec.medal] : null;
        const medalCfg = STAGE_2_MEDALS[m.id] ?? getMissionMedalsConfig(m.id);

        const row = document.createElement('div');
        row.className = `ds-log-row${isDone ? ' done' : ''}${isActive ? ' active-job' : ''}`;

        const statusIco = document.createElement('div');
        statusIco.className = `ds-log-status${isDone ? ' done' : ''}`;
        statusIco.textContent = isDone ? '✔' : '★';

        const info = document.createElement('div');
        info.className = 'ds-job-info';

        const tags = document.createElement('div');
        tags.className = 'ds-job-tags';
        const typePill = document.createElement('span');
        typePill.className = `ds-mission-type type-${m.type}`;
        typePill.textContent = m.type.toUpperCase();
        const diffStars = document.createElement('span');
        diffStars.className = `ds-job-diff diff-${diff}`;
        diffStars.textContent = '★'.repeat(diff);
        tags.append(typePill, diffStars);
        if (medal) {
          const medPill = document.createElement('span');
          medPill.className = `ds-medal-pill ${medal.cls}`;
          medPill.textContent = medal.label;
          tags.appendChild(medPill);
        }

        const nameEl = document.createElement('div');
        nameEl.className = 'ds-job-name';
        nameEl.textContent = m.title;

        const metaEl = document.createElement('div');
        metaEl.className = 'ds-log-meta';
        if (isDone) {
          const parts = [`📍 ${m.district}`];
          if (rec?.bestTimeSec != null) parts.push(`Best ${rec.bestTimeSec.toFixed(1)}s`);
          if (rec?.bestScore != null) parts.push(`Score ${rec.bestScore}`);
          parts.push(medal?.label === '★ ACE' ? 'Max Medal!' : `Ace ≤${medalCfg.ace}s`);
          metaEl.textContent = parts.join(' · ');
        } else {
          metaEl.textContent = `📍 ${m.district} · Open — drive to ★ or tap START · Gold ≤${medalCfg.gold}s`;
        }

        info.append(tags, nameEl, metaEl);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `ds-job-btn${isActive ? ' cancel' : ''}`;
        btn.textContent = isActive ? 'ACTIVE' : isDone ? 'REPLAY' : 'START';
        btn.disabled = isActive;
        if (!isActive) {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            btn.blur();
            this.closeMissionsLog();
            this.setPaused(false);
            this.closeGarage();
            this.closeMissionsDrawer();
            this.callbacks.onStartMission(m.id);
          });
        }

        row.append(statusIco, info, btn);
        block.appendChild(row);
      }

      if (chMissions.length === 0) {
        const placeholder = document.createElement('div');
        placeholder.className = 'ds-log-meta';
        placeholder.textContent = `Chapter ${ch.roman} · ${ch.missionIds.length} jobs available in free roam.`;
        block.appendChild(placeholder);
      }

      this.missionsLogBody.appendChild(block);
    }

    // Any extra missions not mapped to chapters
    for (const m of missions) {
      if (rendered.has(m.id)) continue;
      const isDone = m.completed || completedSet.has(m.id);
      const row = document.createElement('div');
      row.className = `ds-log-row${isDone ? ' done' : ''}`;
      const info = document.createElement('div');
      info.className = 'ds-job-info';
      const nameEl = document.createElement('div');
      nameEl.className = 'ds-job-name';
      nameEl.textContent = m.title;
      const metaEl = document.createElement('div');
      metaEl.className = 'ds-log-meta';
      metaEl.textContent = `📍 ${m.district} · $${Math.floor(m.reward).toLocaleString()}`;
      info.append(nameEl, metaEl);
      row.appendChild(info);
      this.missionsLogBody.appendChild(row);
    }
  }

  // ==================== RULES & MECHANICS GUIDE MODAL ====================

  private buildGuideModal(): {
    backdrop: HTMLDivElement;
    searchInput: HTMLInputElement;
    list: HTMLDivElement;
  } {
    const backdrop = document.createElement('div');
    backdrop.className = 'ds-modal-backdrop ds-overlay-modal-backdrop ds-hidden';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        this.closeGuide();
      }
    });

    const panel = document.createElement('div');
    panel.className = 'ds-guide-panel';

    const header = document.createElement('div');
    header.className = 'ds-modal-header';
    const titleWrap = document.createElement('div');
    titleWrap.className = 'ds-modal-title-wrap';
    const title = document.createElement('h2');
    title.className = 'ds-modal-title';
    title.textContent = '📖 RULES & GUIDE';
    titleWrap.append(title);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ds-modal-close';
    closeBtn.textContent = 'BACK';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeBtn.blur();
      this.closeGuide();
    });
    header.append(titleWrap, closeBtn);

    const controls = document.createElement('div');
    controls.className = 'ds-guide-controls';

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'ds-guide-search';
    searchInput.placeholder = 'Search controls, drifting, polizia, medals...';
    searchInput.setAttribute('aria-label', 'Search Rules and Mechanics Guide');
    searchInput.addEventListener('input', () => {
      this.renderGuideCards();
    });

    const tabsRow = document.createElement('div');
    tabsRow.className = 'ds-guide-tabs';
    this.guideTabBtns.length = 0;
    for (const tab of GUIDE_TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ds-guide-tab${tab.id === this.guideCategory ? ' active' : ''}`;
      btn.textContent = tab.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        this.guideCategory = tab.id;
        for (const item of this.guideTabBtns) {
          item.btn.classList.toggle('active', item.id === tab.id);
        }
        this.renderGuideCards();
      });
      this.guideTabBtns.push({ btn, id: tab.id });
      tabsRow.appendChild(btn);
    }

    controls.append(searchInput, tabsRow);

    const list = document.createElement('div');
    list.className = 'ds-guide-list';

    panel.append(header, controls, list);
    backdrop.appendChild(panel);
    return { backdrop, searchInput, list };
  }

  public openGuide(initialCategory: 'all' | GuideCategoryId = 'all'): void {
    this.guideOpen = true;
    this.closeMissionsLog();
    this.guideCategory = initialCategory;
    for (const item of this.guideTabBtns) {
      item.btn.classList.toggle('active', item.id === initialCategory);
    }
    this.renderGuideCards();
    this.guideBackdrop.classList.remove('ds-hidden');
  }

  public closeGuide(): void {
    this.guideOpen = false;
    this.guideBackdrop.classList.add('ds-hidden');
  }

  public isGuideOpen(): boolean {
    return this.guideOpen;
  }

  private renderGuideCards(): void {
    const query = this.guideSearchInput.value.trim().toLowerCase();
    this.guideList.innerHTML = '';

    const filtered = GUIDE_CARDS.filter((card) => {
      if (this.guideCategory !== 'all' && card.category !== this.guideCategory) {
        return false;
      }
      if (!query) return true;
      const haystack = `${card.title} ${card.badge ?? ''} ${card.keywords} ${card.bullets.join(' ')}`.toLowerCase();
      return haystack.includes(query);
    });

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'ds-guide-empty';
      empty.textContent = `No guide entries match "${this.guideSearchInput.value.trim()}".`;
      this.guideList.appendChild(empty);
      return;
    }

    for (const card of filtered) {
      const el = document.createElement('div');
      el.className = 'ds-guide-card';

      const head = document.createElement('div');
      head.className = 'ds-guide-card-head';
      const title = document.createElement('div');
      title.className = 'ds-guide-card-title';
      title.textContent = card.title;
      head.appendChild(title);
      if (card.badge) {
        const b = document.createElement('span');
        b.className = 'ds-guide-badge';
        b.textContent = card.badge;
        head.appendChild(b);
      }

      const ul = document.createElement('ul');
      ul.className = 'ds-guide-bullets';
      for (const line of card.bullets) {
        const li = document.createElement('li');
        li.textContent = line;
        ul.appendChild(li);
      }

      el.append(head, ul);
      this.guideList.appendChild(el);
    }
  }

  // ==================== SETTINGS / PAUSE MODAL ====================

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.closeMissionsDrawer();
      this.syncSettingsUI();
      this.pauseConfirmRow.classList.add('ds-hidden');
      this.pauseMissionBtnsRow.classList.remove('ds-hidden');
      this.pauseMissionBox.classList.toggle('ds-hidden', !this.activeMissionForPause);
      this.pauseMissionNameEl.textContent = this.activeMissionTitleForPause;
      this.pauseBackdrop.classList.remove('ds-hidden');
    } else {
      this.pauseConfirmRow.classList.add('ds-hidden');
      this.pauseMissionBtnsRow.classList.remove('ds-hidden');
      this.pauseBackdrop.classList.add('ds-hidden');
    }
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public dispose(): void {
    window.removeEventListener('resize', this.onWindowResizeBound);
    this.showroom?.dispose();
    this.showroom = null;
    this.titleOverlay.remove();
    this.garageBackdrop.remove();
    this.missionsDrawer.remove();
    this.pauseBackdrop.remove();
    this.missionsLogBackdrop.remove();
    this.guideBackdrop.remove();
    this.outcomeBackdrop.remove();
  }
}
