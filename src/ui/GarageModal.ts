import {
  PAINT_SWATCHES,
  type CarSpec,
  type GameSettings,
  type OutcomeModalState,
  type SaveData,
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
  onStartMission: (missionId: string) => void;
  onCancelMission: () => void;
  onResetCar: () => void;
  onResume: () => void;
  onCloseGarage: () => void;
  onOpenGarageFromPause: () => void;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onSetSteeringMode: (mode: TouchSteeringMode) => void;
  onRetryMission: () => void;
  onDismissOutcome: () => void;
  onRestartAtPlaza: () => void;
}

const SWATCH_NAMES: Record<string, string> = {
  '#f5f7fa': 'Pearl White',
  '#ff6b9d': 'Sakura Pink',
  '#00d9ff': 'Cyber Cyan',
  '#ffd23f': 'Taxi Yellow',
  '#e63946': 'Crimson Red',
  '#7ae582': 'Acid Lime',
  '#8338ec': 'Outrun Purple',
  '#232733': 'Midnight Carbon',
};

const AUTO_GAS_PRESETS: Array<{ label: string; value: number }> = [
  { label: 'Chill 50%', value: 0.5 },
  { label: 'Cruise 62%', value: 0.62 },
  { label: 'Fast 80%', value: 0.8 },
  { label: 'Max 100%', value: 1.0 },
];

export class GarageModal {
  private readonly callbacks: ModalCallbacks;

  // Title overlay
  private readonly titleOverlay: HTMLDivElement;

  // Garage modal
  private readonly garageBackdrop: HTMLDivElement;
  private readonly garageBankPill: HTMLSpanElement;
  private readonly garageGrid: HTMLDivElement;
  private garageOpen = false;
  private lastGarageSig = '';

  // Missions quick-select drawer
  private readonly missionsDrawer: HTMLDivElement;
  private readonly missionsList: HTMLDivElement;
  private missionsOpen = false;
  private lastMissionsSig = '';

  // Settings / Pause modal
  private readonly pauseBackdrop: HTMLDivElement;
  private paused = false;
  private currentSettings: GameSettings = {
    autoGasSpeed: 0.62,
    autoStartMissions: true,
    steeringSensitivity: 1.0,
  };
  private currentSteeringMode: TouchSteeringMode = 'stick';

  // Settings control refs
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

    // 2. Garage & Unlocks Modal
    const garage = this.buildGarageModal();
    this.garageBackdrop = garage.backdrop;
    this.garageBankPill = garage.bankPill;
    this.garageGrid = garage.grid;
    parent.appendChild(this.garageBackdrop);

    // 3. Missions Quick-Select Drawer
    const drawer = this.buildMissionsDrawer();
    this.missionsDrawer = drawer.drawer;
    this.missionsList = drawer.list;
    parent.appendChild(this.missionsDrawer);

    // 4. Settings / Pause Modal
    this.pauseBackdrop = this.buildPauseModal();
    parent.appendChild(this.pauseBackdrop);

    // 5. Outcome (Mission Failed / Busted) Modal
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
    kicker.textContent = 'CHERRY BLOSSOM CIRCUIT · OPEN WORLD';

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
    tagline.textContent = 'BURN RUBBER · DODGE THE HEAT · OWN THE STREETS';

    header.append(kicker, logo, tagline);

    const footer = document.createElement('div');
    footer.className = 'ds-title-footer';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'ds-play-btn';
    playBtn.textContent = 'HIT THE STREETS';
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
      ['Q / E', 'Radio'],
      ['F', 'Missions'],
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
      ['AUTO-GAS', 'On'],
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
    grid: HTMLDivElement;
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
    header.className = 'ds-modal-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'ds-modal-title-wrap';
    const title = document.createElement('h2');
    title.className = 'ds-modal-title';
    title.textContent = 'SYNDICATE GARAGE';
    const bankPill = document.createElement('span');
    bankPill.className = 'ds-bank-pill';
    bankPill.textContent = 'BANK $0';
    titleWrap.append(title, bankPill);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ds-modal-close';
    closeBtn.textContent = 'BACK TO STREETS [G]';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeBtn.blur();
      this.closeGarage();
      this.callbacks.onCloseGarage();
    });

    header.append(titleWrap, closeBtn);

    const grid = document.createElement('div');
    grid.className = 'ds-garage-grid';

    panel.append(header, grid);
    backdrop.appendChild(panel);
    return { backdrop, bankPill, grid };
  }

  private buildMissionsDrawer(): {
    drawer: HTMLDivElement;
    list: HTMLDivElement;
  } {
    const drawer = document.createElement('div');
    drawer.className = 'ds-missions-drawer ds-hidden';

    const header = document.createElement('div');
    header.className = 'ds-drawer-header';

    const title = document.createElement('div');
    title.className = 'ds-drawer-title';
    title.textContent = 'STREET JOBS DISPATCH';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ds-modal-close';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeBtn.blur();
      this.closeMissionsDrawer();
    });

    header.append(title, closeBtn);

    const list = document.createElement('div');
    list.className = 'ds-drawer-list';

    drawer.append(header, list);
    return { drawer, list };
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

    // ==================== CONTROLS & SETTINGS SECTION ====================
    const settingsCard = document.createElement('div');
    settingsCard.className = 'ds-settings-section';

    const settingsHeading = document.createElement('div');
    settingsHeading.className = 'ds-section-label';
    settingsHeading.textContent = 'DRIVING & MOBILE SETTINGS';
    settingsCard.appendChild(settingsHeading);

    // 1. Auto-Gas Speed Slider + Quick Presets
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

    // 2. Auto-Start Missions Toggle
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

    // 3. Touch Steering Mode Segmented Switch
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

    // 4. Steering Sensitivity Slider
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

    // 5. Map Legend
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

    // Keyboard Controls Reference (shown on desktop or compact below)
    const grid = document.createElement('div');
    grid.className = 'ds-keybind-grid ds-desktop-only';
    const keybinds: Array<[string, string]> = [
      ['W A S D / ↑↓←→', 'Drive & Steer'],
      ['SPACE', 'Handbrake Drift'],
      ['SHIFT', 'Nitro Boost'],
      ['Q / E', 'Radio Station'],
      ['F', 'Start Nearby Job'],
      ['G', 'Garage & Paint'],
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
    body.append(settingsCard, legendCard, grid, actions);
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

  // ==================== GARAGE ====================

  public openGarage(save: SaveData, cars: CarSpec[]): void {
    this.garageOpen = true;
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
    if (!this.garageOpen) return;
    this.renderGarage(save, cars);
  }

  private renderGarage(save: SaveData, cars: CarSpec[]): void {
    const sig = `${Math.floor(save.cash)}|${save.selectedCarId}|${save.unlockedCars.join(',')}|${JSON.stringify(save.carColors)}|${cars.length}`;
    if (sig === this.lastGarageSig) return;
    this.lastGarageSig = sig;

    this.garageBankPill.textContent = `BANK $${Math.floor(save.cash).toLocaleString()}`;
    this.garageGrid.innerHTML = '';

    const unlockedSet = new Set(save.unlockedCars);

    for (const car of cars) {
      const unlocked = unlockedSet.has(car.id) || car.defaultUnlocked;
      const equipped = save.selectedCarId === car.id;
      const canAfford = save.cash >= car.price;
      const activeColor = save.carColors[car.id] ?? car.defaultColor;

      const card = document.createElement('div');
      card.className = `ds-car-card${equipped ? ' equipped' : ''}${unlocked ? '' : ' locked'}`;

      const banner = document.createElement('div');
      banner.className = 'ds-car-banner';
      const preview = document.createElement('div');
      preview.className = 'ds-car-swatch-preview';
      preview.style.background = activeColor;
      const tags = document.createElement('div');
      tags.className = 'ds-car-tags';
      const classTag = document.createElement('span');
      classTag.className = 'ds-car-class-tag';
      classTag.textContent = car.bodyStyle.toUpperCase();
      const smokeTag = document.createElement('span');
      smokeTag.className = `ds-car-smoke-tag smoke-${car.tuning.smokeStyle}`;
      smokeTag.textContent = `${car.tuning.smokeStyle} smoke`;
      tags.append(classTag, smokeTag);
      banner.append(preview, tags);

      const nameEl = document.createElement('div');
      nameEl.className = 'ds-car-name';
      nameEl.textContent = car.name;

      const subEl = document.createElement('div');
      subEl.className = 'ds-car-sub';
      subEl.textContent = car.subtitle;

      const statList = document.createElement('div');
      statList.className = 'ds-stat-list';
      const statRows: Array<[string, number, string]> = [
        ['SPEED', car.stats.speed, 'stat-speed'],
        ['DRIFT', car.stats.drift, 'stat-drift'],
        ['HANDLING', car.stats.handling, 'stat-handling'],
        ['ARMOR', car.stats.armor, 'stat-armor'],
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
        statList.appendChild(row);
      }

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

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      if (equipped) {
        actionBtn.className = 'ds-car-action-btn state-equipped';
        actionBtn.textContent = '✓ EQUIPPED';
        actionBtn.disabled = true;
      } else if (unlocked) {
        actionBtn.className = 'ds-car-action-btn state-equip';
        actionBtn.textContent = 'EQUIP';
        actionBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          actionBtn.blur();
          this.callbacks.onSelectCar(car.id);
        });
      } else if (canAfford) {
        actionBtn.className = 'ds-car-action-btn state-buy';
        actionBtn.textContent = `BUY $${car.price.toLocaleString()}`;
        actionBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          actionBtn.blur();
          this.callbacks.onBuyCar(car.id);
        });
      } else {
        actionBtn.className = 'ds-car-action-btn state-locked';
        actionBtn.textContent = `LOCKED · $${car.price.toLocaleString()}`;
        actionBtn.title = `Need $${(car.price - Math.floor(save.cash)).toLocaleString()} more`;
        actionBtn.disabled = true;
      }

      card.append(banner, nameEl, subEl, statList, swatchesRow, actionBtn);
      this.garageGrid.appendChild(card);
    }
  }

  // ==================== MISSIONS QUICK-SELECT DRAWER ====================

  public toggleMissionsDrawer(): boolean {
    if (this.missionsOpen) {
      this.closeMissionsDrawer();
    } else {
      this.missionsOpen = true;
      this.missionsDrawer.classList.remove('ds-hidden');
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
    activeMissionId: string | undefined
  ): void {
    if (!this.missionsOpen) return;

    const sig = `${activeMissionId ?? ''}|${missions.map((m) => `${m.id}:${m.completed ? 1 : 0}`).join(',')}`;
    if (sig === this.lastMissionsSig) return;
    this.lastMissionsSig = sig;

    this.missionsList.innerHTML = '';

    for (const m of missions) {
      const isActive = Boolean(activeMissionId && activeMissionId === m.id);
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
      reward.textContent = `REWARD $${Math.floor(m.reward).toLocaleString()}`;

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
