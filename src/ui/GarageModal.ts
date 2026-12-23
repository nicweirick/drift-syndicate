import {
  DEFAULT_CAR_UPGRADES,
  getDefaultCarCustomization,
  getEffectiveCarSpec,
} from '../data/cars';
import {
  DEFAULT_SETTINGS,
  NPC_LEADERBOARD_BENCHMARKS,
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
  type DriftStyle,
  type GameSettings,
  type OutcomeModalState,
  type SaveData,
  type SmokeStyle,
  type SpoilerStyle,
  type TimeOfDay,
  type UnderglowColor,
} from '../types';
import type { TouchSteeringMode } from './TouchControls';

export interface AvailableMissionItem {
  id: string;
  title: string;
  district: string;
  reward: number;
  type: string;
  completed: boolean;
}

export interface ModalCallbacks {
  onStartGame: () => void;
  onSelectCar: (carId: string) => void;
  onBuyCar: (carId: string) => void;
  onSelectColor: (carId: string, hex: string) => void;
  onBuyUpgrade: (carId: string, key: CarUpgradeKey) => void;
  onSelectSpoiler: (carId: string, style: SpoilerStyle) => void;
  onSelectUnderglow: (carId: string, color: UnderglowColor) => void;
  onSelectSmoke: (carId: string, style: SmokeStyle) => void;
  onStartMission: (missionId: string) => void;
  onCancelMission: () => void;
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
];

const CAMERA_OPTIONS: Array<{ value: CameraMode; label: string }> = [
  { value: 'isometric', label: 'ISOMETRIC' },
  { value: 'chase', label: 'FOLLOW-BEHIND' },
];

export class GarageModal {
  private readonly callbacks: ModalCallbacks;

  // Title overlay
  private readonly titleOverlay: HTMLDivElement;

  // 2-Tab Garage & Custom Shop modal
  private readonly garageBackdrop: HTMLDivElement;
  private readonly garageBankPill: HTMLSpanElement;
  private readonly garageTabCarsBtn: HTMLButtonElement;
  private readonly garageTabTuneBtn: HTMLButtonElement;
  private readonly garageGrid: HTMLDivElement;
  private readonly garageTuneWrap: HTMLDivElement;
  private garageTab: 'cars' | 'tune' = 'cars';
  private garageOpen = false;
  private lastGarageSig = '';
  private lastSaveRef: SaveData | null = null;
  private lastCarsRef: CarSpec[] = [];

  // 2-Tab Missions & Syndicate Records drawer
  private readonly missionsDrawer: HTMLDivElement;
  private readonly drawerTabJobsBtn: HTMLButtonElement;
  private readonly drawerTabRecordsBtn: HTMLButtonElement;
  private readonly missionsList: HTMLDivElement;
  private readonly recordsWrap: HTMLDivElement;
  private drawerTab: 'jobs' | 'records' = 'jobs';
  private missionsOpen = false;
  private lastMissionsSig = '';
  private lastRecordsSig = '';
  private lastMissionsRef: AvailableMissionItem[] = [];
  private lastActiveMissionId: string | undefined = undefined;

  // Settings / Pause modal
  private readonly pauseBackdrop: HTMLDivElement;
  private paused = false;
  private currentSettings: GameSettings = { ...DEFAULT_SETTINGS };
  private currentSteeringMode: TouchSteeringMode = 'stick';

  // Settings control refs
  private timeBtns: Array<{ btn: HTMLButtonElement; value: TimeOfDay }> = [];
  private cameraBtns: Array<{ btn: HTMLButtonElement; value: CameraMode }> = [];
  private driftStyleBtns: Array<{ btn: HTMLButtonElement; value: DriftStyle }> = [];
  private autoGasSlider!: HTMLInputElement;
  private autoGasValBadge!: HTMLSpanElement;
  private autoGasPresetBtns: Array<{ btn: HTMLButtonElement; value: number }> = [];
  private autoStartToggleBtn!: HTMLButtonElement;
  private steerStickBtn!: HTMLButtonElement;
  private steerButtonsBtn!: HTMLButtonElement;
  private sensitivitySlider!: HTMLInputElement;
  private sensitivityValBadge!: HTMLSpanElement;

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
    this.titleOverlay = this.buildTitleOverlay();
    parent.appendChild(this.titleOverlay);

    // 2. Garage & Custom Shop Modal
    const garage = this.buildGarageModal();
    this.garageBackdrop = garage.backdrop;
    this.garageBankPill = garage.bankPill;
    this.garageTabCarsBtn = garage.tabCarsBtn;
    this.garageTabTuneBtn = garage.tabTuneBtn;
    this.garageGrid = garage.grid;
    this.garageTuneWrap = garage.tuneWrap;
    parent.appendChild(this.garageBackdrop);

    // 3. Missions & Records Drawer
    const drawer = this.buildMissionsDrawer();
    this.missionsDrawer = drawer.drawer;
    this.drawerTabJobsBtn = drawer.tabJobsBtn;
    this.drawerTabRecordsBtn = drawer.tabRecordsBtn;
    this.missionsList = drawer.list;
    this.recordsWrap = drawer.recordsWrap;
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

    this.syncSettingsUI();
  }

  private buildTitleOverlay(): HTMLDivElement {
    const overlay = document.createElement('div');
    overlay.className = 'ds-title-overlay ds-hidden';

    const header = document.createElement('div');
    header.className = 'ds-title-header';

    const kicker = document.createElement('div');
    kicker.className = 'ds-title-kicker';
    kicker.textContent = 'SOLAR RIVIERA · THE PIAZZA JOB';

    const logo = document.createElement('div');
    logo.className = 'ds-title-logo';
    const w1 = document.createElement('span');
    w1.className = 'ds-title-word-1';
    w1.textContent = 'DRIFT';
    const w2 = document.createElement('span');
    w2.className = 'ds-title-word-2';
    w2.textContent = 'SYNDICATE';
    logo.append(w1, w2);

    const tagline = document.createElement('div');
    tagline.className = 'ds-title-tagline';
    tagline.textContent = 'PIAZZA TREVI · GRAND PRIX DRIFTING · COASTAL HEISTS';

    header.append(kicker, logo, tagline);

    const footer = document.createElement('div');
    footer.className = 'ds-title-footer';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'ds-play-btn';
    playBtn.textContent = 'DRIFT NOW!';
    playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playBtn.blur();
      this.callbacks.onStartGame();
    });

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

    footer.append(playBtn, desktopControls, touchControlsStrip);
    overlay.append(header, footer);
    return overlay;
  }

  private buildGarageModal(): {
    backdrop: HTMLDivElement;
    bankPill: HTMLSpanElement;
    tabCarsBtn: HTMLButtonElement;
    tabTuneBtn: HTMLButtonElement;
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

    header.append(titleWrap, tabs, closeBtn);

    const grid = document.createElement('div');
    grid.className = 'ds-garage-grid';

    const tuneWrap = document.createElement('div');
    tuneWrap.className = 'ds-tune-wrap ds-hidden';

    panel.append(header, grid, tuneWrap);
    backdrop.appendChild(panel);
    return { backdrop, bankPill, tabCarsBtn, tabTuneBtn, grid, tuneWrap };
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
    list: HTMLDivElement;
    recordsWrap: HTMLDivElement;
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

    tabs.append(tabJobsBtn, tabRecordsBtn);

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

    drawer.append(header, list, recordsWrap);
    return { drawer, tabJobsBtn, tabRecordsBtn, list, recordsWrap };
  }

  private setDrawerTab(tab: 'jobs' | 'records'): void {
    this.drawerTab = tab;
    this.drawerTabJobsBtn.classList.toggle('active', tab === 'jobs');
    this.drawerTabRecordsBtn.classList.toggle('active', tab === 'records');
    this.missionsList.classList.toggle('ds-hidden', tab !== 'jobs');
    this.recordsWrap.classList.toggle('ds-hidden', tab !== 'records');
    if (this.missionsOpen) {
      if (tab === 'jobs') {
        this.lastMissionsSig = '';
      } else {
        this.lastRecordsSig = '';
      }
      this.syncMissions(
        this.lastMissionsRef,
        this.lastActiveMissionId,
        this.lastSaveRef ?? undefined
      );
    }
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
    title.textContent = '⚙ SETTINGS & CONTROLS';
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

    // Drift Angle Style (Tight / Balanced / Loose)
    const driftRow = document.createElement('div');
    driftRow.className = 'ds-setting-inline';
    const driftCopy = document.createElement('div');
    driftCopy.className = 'ds-setting-inline-copy';
    const driftTitle = document.createElement('span');
    driftTitle.className = 'ds-setting-name';
    driftTitle.textContent = 'Drift Angle Style';
    const driftSub = document.createElement('span');
    driftSub.className = 'ds-setting-desc';
    driftSub.textContent = 'Tight grip vs wide smoky slides';
    driftCopy.append(driftTitle, driftSub);

    const driftSeg = document.createElement('div');
    driftSeg.className = 'ds-segmented';
    this.driftStyleBtns = [];
    for (const opt of DRIFT_STYLE_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ds-seg-btn';
      btn.textContent = opt.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        this.currentSettings = { ...this.currentSettings, driftStyle: opt.value };
        this.syncSettingsUI();
        this.callbacks.onUpdateSettings({ driftStyle: opt.value });
      });
      this.driftStyleBtns.push({ btn, value: opt.value });
      driftSeg.appendChild(btn);
    }
    driftRow.append(driftCopy, driftSeg);
    worldCard.appendChild(driftRow);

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

    // 6-Item Map Legend (including Ramp ▲ & Rival Racers!)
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
    resumeBtn.textContent = 'RESUME DRIVING';
    resumeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      resumeBtn.blur();
      this.callbacks.onResume();
    });

    actions.append(resetBtn, garageBtn, resumeBtn);
    body.append(worldCard, settingsCard, legendCard, grid, actions);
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

  // ==================== 2-TAB GARAGE & CUSTOM SHOP ====================

  public openGarage(save: SaveData, cars: CarSpec[]): void {
    this.garageOpen = true;
    this.lastSaveRef = save;
    this.lastCarsRef = cars;
    this.hideOutcomeModal();
    this.closeMissionsDrawer();
    this.setPaused(false);
    this.lastGarageSig = '';
    this.renderGarage(save, cars);
    this.garageBackdrop.classList.remove('ds-hidden');
  }

  public closeGarage(): void {
    this.garageOpen = false;
    this.garageBackdrop.classList.add('ds-hidden');
  }

  public isGarageOpen(): boolean {
    return this.garageOpen;
  }

  public syncGarage(save: SaveData, cars: CarSpec[]): void {
    this.lastSaveRef = save;
    this.lastCarsRef = cars;
    if (!this.garageOpen) return;
    this.renderGarage(save, cars);
  }

  private renderGarage(save: SaveData, cars: CarSpec[]): void {
    const unlockedCount = cars.filter(
      (c) => c.defaultUnlocked || save.unlockedCars.includes(c.id)
    ).length;

    const sig = [
      this.garageTab,
      Math.floor(save.cash),
      save.selectedCarId,
      save.unlockedCars.join(','),
      JSON.stringify(save.carColors),
      JSON.stringify(save.carUpgrades ?? {}),
      JSON.stringify(save.carCustom ?? {}),
      (save.unlockedSmokes ?? []).join(','),
      (save.unlockedSpoilers ?? []).join(','),
      (save.unlockedUnderglows ?? []).join(','),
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

    if (this.garageTab === 'cars') {
      this.renderCarsTab(save, cars);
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

  private renderCarsTab(save: SaveData, cars: CarSpec[]): void {
    this.garageGrid.innerHTML = '';
    const unlockedSet = new Set(save.unlockedCars);

    for (const car of cars) {
      const unlocked = unlockedSet.has(car.id) || car.defaultUnlocked;
      const equipped = save.selectedCarId === car.id;
      const canAfford = save.cash >= car.price;
      const activeColor = save.carColors[car.id] ?? car.defaultColor;
      const upg = save.carUpgrades?.[car.id] ?? DEFAULT_CAR_UPGRADES;
      const custom = save.carCustom?.[car.id] ?? getDefaultCarCustomization(car);
      const effective = getEffectiveCarSpec(car, upg, custom);
      const totalLvl = upg.engine + upg.driftKit + upg.nitro + upg.armor;
      const glowHex = UNDERGLOW_HEX[custom.underglow];

      const card = document.createElement('div');
      card.className = `ds-car-card${equipped ? ' equipped' : ''}${unlocked ? '' : ' locked'}`;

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
      classTag.textContent = car.bodyStyle.toUpperCase();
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
          this.setGarageTab('tune');
        });
        actionRow.append(actionBtn, tuneBtn);
      } else if (unlocked) {
        actionBtn.className = 'ds-car-action-btn state-equip';
        actionBtn.textContent = 'EQUIP';
        actionBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          actionBtn.blur();
          this.callbacks.onSelectCar(car.id);
        });
        actionRow.appendChild(actionBtn);
      } else if (canAfford) {
        actionBtn.className = 'ds-car-action-btn state-buy';
        actionBtn.textContent = `BUY $${car.price.toLocaleString()}`;
        actionBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          actionBtn.blur();
          this.callbacks.onBuyCar(car.id);
        });
        actionRow.appendChild(actionBtn);
      } else {
        actionBtn.className = 'ds-car-action-btn state-locked';
        actionBtn.textContent = `LOCKED · $${car.price.toLocaleString()}`;
        actionBtn.title = `Need $${(car.price - Math.floor(save.cash)).toLocaleString()} more`;
        actionBtn.disabled = true;
        actionRow.appendChild(actionBtn);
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
    carSub.textContent = `${car.bodyStyle.toUpperCase()} · Spoiler: ${custom.spoiler.toUpperCase()} · Smoke: ${custom.smokeStyle.toUpperCase()}`;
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
    glowLbl.textContent = 'NEON UNDERGLOW (GLOWS BRIGHTEST AT NIGHT!)';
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
      dot.style.background = hex ?? '#334155';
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

  // ==================== 2-TAB MISSIONS & SYNDICATE RECORDS DRAWER ====================

  public toggleMissionsDrawer(): boolean {
    if (this.missionsOpen) {
      this.closeMissionsDrawer();
    } else {
      this.missionsOpen = true;
      this.missionsDrawer.classList.remove('ds-hidden');
      this.lastMissionsSig = '';
      this.lastRecordsSig = '';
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
    save?: SaveData
  ): void {
    this.lastMissionsRef = missions;
    this.lastActiveMissionId = activeMissionId;
    if (save) {
      this.lastSaveRef = save;
    }

    if (!this.missionsOpen) return;

    const completedCount = missions.reduce((a, m) => a + (m.completed ? 1 : 0), 0);
    const jobsLabel = `JOBS (${completedCount}/${missions.length})`;
    if (this.drawerTabJobsBtn.textContent !== jobsLabel) {
      this.drawerTabJobsBtn.textContent = jobsLabel;
    }

    const activeSave = save ?? this.lastSaveRef;
    if (this.drawerTab === 'jobs') {
      this.renderJobsList(missions, activeMissionId, activeSave);
    } else if (activeSave) {
      this.renderRecordsTab(missions, activeSave);
    }
  }

  private renderJobsList(
    missions: AvailableMissionItem[],
    activeMissionId: string | undefined,
    save: SaveData | null
  ): void {
    const recSig = save ? JSON.stringify(save.missionRecords ?? {}) : '';
    const sig = `${activeMissionId ?? ''}|${missions.map((m) => `${m.id}:${m.completed ? 1 : 0}`).join(',')}|${recSig}`;
    if (sig === this.lastMissionsSig) return;
    this.lastMissionsSig = sig;

    this.missionsList.innerHTML = '';

    for (const m of missions) {
      const isActive = Boolean(activeMissionId && activeMissionId === m.id);
      const rec = save?.missionRecords?.[m.id];

      const row = document.createElement('div');
      row.className = `ds-job-row${isActive ? ' active-job' : ''}`;

      const info = document.createElement('div');
      info.className = 'ds-job-info';

      const tags = document.createElement('div');
      tags.className = 'ds-job-tags';

      const typePill = document.createElement('span');
      typePill.className = `ds-mission-type type-${m.type}`;
      typePill.textContent = m.type.toUpperCase();

      const dist = document.createElement('span');
      dist.className = 'ds-job-district';
      dist.textContent = m.district;

      tags.append(typePill, dist);

      if (m.completed) {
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
      if (rec?.bestScore != null) {
        const scoreFmt =
          m.type === 'drift' || m.type === 'touge'
            ? `$${rec.bestScore.toLocaleString()}`
            : m.type === 'stunt'
              ? `${rec.bestScore}m`
              : String(rec.bestScore);
        pbParts.push(scoreFmt);
      }
      reward.textContent =
        pbParts.length > 0
          ? `$${Math.floor(m.reward).toLocaleString()} · ${pbParts.join(' / ')}`
          : `REWARD $${Math.floor(m.reward).toLocaleString()}`;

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
      this.missionsList.appendChild(row);
    }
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
      ['ESCAPES', String(save.copsEvaded ?? 0)],
      ['SMASHED', String(save.propsSmashed ?? 0)],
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

    // 3. Per-Mission Personal Bests vs Syndicate Par Times
    const missionCard = document.createElement('div');
    missionCard.className = 'ds-lb-card';
    const mHead = document.createElement('div');
    mHead.className = 'ds-section-label';
    mHead.textContent = '⏱ MISSION RECORDS VS RIVALS';
    missionCard.appendChild(mHead);

    const mRows = document.createElement('div');
    mRows.className = 'ds-lb-rows';

    for (const m of missions) {
      const rec = save.missionRecords?.[m.id];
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

      const title = document.createElement('div');
      title.className = 'ds-lb-mission-title';
      title.textContent = m.title;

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
      r.append(title, meta);
      mRows.appendChild(r);
    }

    missionCard.appendChild(mRows);
    this.recordsWrap.appendChild(missionCard);
  }

  // ==================== SETTINGS / PAUSE MODAL ====================

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.closeMissionsDrawer();
      this.syncSettingsUI();
      this.pauseBackdrop.classList.remove('ds-hidden');
    } else {
      this.pauseBackdrop.classList.add('ds-hidden');
    }
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public dispose(): void {
    this.titleOverlay.remove();
    this.garageBackdrop.remove();
    this.missionsDrawer.remove();
    this.pauseBackdrop.remove();
    this.outcomeBackdrop.remove();
  }
}
