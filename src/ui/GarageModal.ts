import { PAINT_SWATCHES, type CarSpec, type SaveData } from '../types';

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

  // Pause / Controls modal
  private readonly pauseBackdrop: HTMLDivElement;
  private paused = false;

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

    // 4. Pause / Controls Modal
    this.pauseBackdrop = this.buildPauseModal();
    parent.appendChild(this.pauseBackdrop);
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
      ['◀ ▶', 'Slide Steer'],
      ['DRIFT', 'Handbrake'],
      ['NOS', 'Nitro'],
      ['AUTO-GAS', 'On by Default'],
      ['TAP', 'Jobs & Radio'],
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
    title.textContent = 'PAUSED · STREET GUIDE';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ds-modal-close';
    closeBtn.textContent = 'RESUME [ESC]';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeBtn.blur();
      this.callbacks.onResume();
    });
    header.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'ds-pause-body';

    const grid = document.createElement('div');
    grid.className = 'ds-keybind-grid';
    const keybinds: Array<[string, string]> = [
      ['W A S D / ↑↓←→', 'Drive & Steer'],
      ['SPACE', 'Handbrake Drift'],
      ['SHIFT', 'Nitro Boost'],
      ['Q / E', 'Radio Station'],
      ['F', 'Start Nearby Job'],
      ['G', 'Garage & Paint'],
      ['R', 'Reset / Unstuck Car'],
      ['M', 'Mute Audio'],
      ['ESC / P', 'Pause / Help'],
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

    const tips = document.createElement('div');
    tips.className = 'ds-tips-box';
    tips.innerHTML =
      '<strong>PRO TIPS:</strong> Slide across pink <strong>Drift Zones</strong> for 1.5x faster cash & rings. Link drifts within 1.6s to climb up to <strong>5x</strong>! Smashing props earns quick cash & builds police heat—outrun the cops to cash in a <strong>Clean Getaway</strong> bonus.';

    const actions = document.createElement('div');
    actions.className = 'ds-pause-actions';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'ds-btn-secondary';
    resetBtn.textContent = 'RESET CAR [R]';
    resetBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      resetBtn.blur();
      this.callbacks.onResetCar();
      this.callbacks.onResume();
    });

    const garageBtn = document.createElement('button');
    garageBtn.type = 'button';
    garageBtn.className = 'ds-btn-secondary';
    garageBtn.textContent = 'GARAGE [G]';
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
    body.append(grid, tips, actions);
    panel.append(header, body);
    backdrop.appendChild(panel);
    return backdrop;
  }

  // ==================== TITLE SCREEN ====================

  public showTitleScreen(): void {
    this.titleOverlay.classList.remove('ds-hidden');
  }

  public hideTitleScreen(): void {
    this.titleOverlay.classList.add('ds-hidden');
  }

  // ==================== GARAGE ====================

  public openGarage(save: SaveData, cars: CarSpec[]): void {
    this.garageOpen = true;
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

      // Banner with stylized car color preview + class & smoke tags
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

      // Name & Subtitle
      const nameEl = document.createElement('div');
      nameEl.className = 'ds-car-name';
      nameEl.textContent = car.name;

      const subEl = document.createElement('div');
      subEl.className = 'ds-car-sub';
      subEl.textContent = car.subtitle;

      // 4 Stat Bars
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

      // 8 Paint Swatches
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

      // Action Button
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

  // ==================== PAUSE / CONTROLS MODAL ====================

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.closeMissionsDrawer();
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
  }
}
