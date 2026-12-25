import type {
  CameraMode,
  CarSpec,
  DistrictId,
  HudSnapshot,
  SaveData,
} from '../types';
import { MinimapRenderer } from './MinimapRenderer';

export interface HudCallbacks {
  onPrevRadio: () => void;
  onNextRadio: () => void;
  onToggleMute: () => void;
  onStartMission: (missionId: string) => void;
  onCancelMission: () => void;
  onOpenGarage: () => void;
  onToggleMissions: () => void;
  onOpenDaily: () => void;
  onBuyTestDriveCar: (carId: string) => void;
  onToggleCameraMode: () => void;
  onToggleHelp: () => void;
}

function formatOrdinal(pos: number): string {
  const n = Math.max(1, Math.floor(pos));
  if (n % 100 >= 11 && n % 100 <= 13) return `${n}TH`;
  if (n % 10 === 1) return `${n}ST`;
  if (n % 10 === 2) return `${n}ND`;
  if (n % 10 === 3) return `${n}RD`;
  return `${n}TH`;
}

const RING_RADIUS = 10;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const SVG_NS = 'http://www.w3.org/2000/svg';

const DISTRICT_COLORS: Record<DistrictId, string> = {
  downtown: '#c65d3b',
  sakura: '#e09f24',
  coastal: '#2ea3b2',
  docks: '#2463a8',
};

const SPEAKER_UNMUTED_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`;
const SPEAKER_MUTED_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`;

export class HudController {
  public readonly hudLayer: HTMLDivElement;
  public readonly bannerLayer: HTMLDivElement;

  private readonly callbacks: HudCallbacks;
  private readonly minimap: MinimapRenderer;

  // Top-left refs
  private readonly minimapLegend: HTMLDivElement;
  private readonly districtDot: HTMLSpanElement;
  private readonly districtText: HTMLSpanElement;
  private readonly wantedWrap: HTMLDivElement;
  private readonly wantedRow: HTMLDivElement;
  private readonly wantedStars: HTMLSpanElement[] = [];
  private readonly wantedStatus: HTMLSpanElement;
  private readonly wantedMeterFill: HTMLDivElement;
  private readonly bustedBar: HTMLDivElement;
  private readonly bustedPct: HTMLSpanElement;
  private readonly bustedFill: HTMLDivElement;

  // Top-center refs
  private readonly missionCard: HTMLDivElement;
  private readonly missionTypeEl: HTMLSpanElement;
  private readonly missionBadgesRow: HTMLDivElement;
  private readonly missionPosEl: HTMLSpanElement;
  private readonly missionStageEl: HTMLSpanElement;
  private readonly missionSplitEl: HTMLSpanElement;
  private readonly missionTitleEl: HTMLSpanElement;
  private readonly missionSubtitleEl: HTMLDivElement;
  private readonly missionRewardEl: HTMLSpanElement;
  private readonly missionProgressTextEl: HTMLSpanElement;
  private readonly missionTimerEl: HTMLSpanElement;
  private readonly missionProgressFill: HTMLDivElement;
  private readonly testDriveBar: HTMLDivElement;
  private readonly testDriveLabel: HTMLSpanElement;
  private readonly testDriveBuyBtn: HTMLButtonElement;
  private testDriveCarId: string | null = null;
  private readonly nearbyPromptBtn: HTMLButtonElement;
  private readonly nearbyPromptKey: HTMLSpanElement;
  private readonly nearbyPromptText: HTMLSpanElement;
  private nearbyMissionId: string | null = null;
  private readonly buffMagnetEl: HTMLDivElement;
  private readonly buffMagnetTime: HTMLSpanElement;
  private readonly buffShieldEl: HTMLDivElement;
  private readonly buffShieldTime: HTMLSpanElement;
  private readonly buffDoubleEl: HTMLDivElement;
  private readonly buffDoubleTime: HTMLSpanElement;

  // Top-right refs
  private readonly radioAccent: HTMLDivElement;
  private readonly radioGenre: HTMLSpanElement;
  private readonly radioName: HTMLSpanElement;
  private readonly eqBars: HTMLDivElement[] = [];
  private readonly radioMuteBtn: HTMLButtonElement;
  private readonly garageNotifyDot: HTMLSpanElement;
  private readonly missionsToggleBtn: HTMLButtonElement;
  private readonly missionsCountBadge: HTMLSpanElement;
  private readonly dailyBtn: HTMLButtonElement;
  private readonly dailyBadge: HTMLSpanElement;
  private readonly camToggleBtn: HTMLButtonElement;
  private readonly camModeLabel: HTMLSpanElement;

  // Bottom-left cash refs
  private readonly cashValueEl: HTMLDivElement;
  private readonly cashBankEl: HTMLSpanElement;
  private readonly cashBestEl: HTMLSpanElement;
  private lastSessionCash = -1;
  private lastBankCash = -1;
  private lastBestDrift = -1;
  private cashPopTimer: number | null = null;

  // Bottom-right speed & rings refs
  private readonly multBracketEl: HTMLDivElement;
  private readonly ringSvgs: SVGSVGElement[] = [];
  private readonly ringFgs: SVGCircleElement[] = [];
  private readonly speedNumEl: HTMLSpanElement;
  private readonly nitroRowEl: HTMLDivElement;
  private readonly nitroFillEl: HTMLDivElement;
  private lastSpeedText = '';
  private lastMultText = '';
  private lastMuted: boolean | null = null;
  private lastStationId = '';
  private lastDistrict: DistrictId | null = null;

  // Banners & fixer toast
  private readonly fixerToast: HTMLDivElement;
  private readonly fixerAvatar: HTMLDivElement;
  private readonly fixerSpeaker: HTMLDivElement;
  private readonly fixerText: HTMLDivElement;
  private fixerTimer: number | null = null;

  private readonly centerBanner: HTMLDivElement;
  private readonly centerBannerTitle: HTMLDivElement;
  private readonly centerBannerSub: HTMLDivElement;
  private bannerTimer: number | null = null;

  constructor(parent: HTMLElement, callbacks: HudCallbacks) {
    this.callbacks = callbacks;
    this.minimap = new MinimapRenderer();

    this.hudLayer = document.createElement('div');
    this.hudLayer.className = 'ds-hud-layer';

    // ==================== TOP-LEFT ====================
    const topLeft = document.createElement('div');
    topLeft.className = 'ds-top-left';

    const mapFrame = document.createElement('div');
    mapFrame.className = 'ds-minimap-frame';
    mapFrame.appendChild(this.minimap.canvas);
    const northBadge = document.createElement('div');
    northBadge.className = 'ds-minimap-north';
    northBadge.textContent = 'N';
    mapFrame.appendChild(northBadge);

    this.minimapLegend = document.createElement('div');
    this.minimapLegend.className = 'ds-minimap-legend';
    this.minimapLegend.textContent = '★ = JOBS';
    mapFrame.appendChild(this.minimapLegend);

    topLeft.appendChild(mapFrame);

    const topLeftMeta = document.createElement('div');
    topLeftMeta.className = 'ds-top-left-meta';

    const districtPill = document.createElement('div');
    districtPill.className = 'ds-district-pill';
    this.districtDot = document.createElement('span');
    this.districtDot.className = 'ds-district-dot';
    this.districtText = document.createElement('span');
    this.districtText.textContent = 'PIAZZA TREVI';
    districtPill.append(this.districtDot, this.districtText);
    topLeftMeta.appendChild(districtPill);

    // Wanted Stars + Heat / Evade / Busted
    this.wantedWrap = document.createElement('div');
    this.wantedWrap.className = 'ds-wanted-wrap ds-wanted-idle';

    this.wantedRow = document.createElement('div');
    this.wantedRow.className = 'ds-wanted-row';

    const starsBox = document.createElement('div');
    starsBox.className = 'ds-wanted-stars';
    for (let i = 0; i < 4; i++) {
      const star = document.createElement('span');
      star.className = 'ds-star';
      star.textContent = '★';
      this.wantedStars.push(star);
      starsBox.appendChild(star);
    }

    this.wantedStatus = document.createElement('span');
    this.wantedStatus.className = 'ds-wanted-status';
    this.wantedStatus.textContent = 'HEAT';
    this.wantedRow.append(starsBox, this.wantedStatus);

    const wantedMeter = document.createElement('div');
    wantedMeter.className = 'ds-wanted-meter';
    this.wantedMeterFill = document.createElement('div');
    this.wantedMeterFill.className = 'ds-wanted-meter-fill';
    wantedMeter.appendChild(this.wantedMeterFill);

    this.bustedBar = document.createElement('div');
    this.bustedBar.className = 'ds-busted-bar ds-hidden';
    const bustedLabel = document.createElement('div');
    bustedLabel.className = 'ds-busted-label';
    const bustedTxt = document.createElement('span');
    bustedTxt.textContent = 'BUSTED RISK';
    this.bustedPct = document.createElement('span');
    this.bustedPct.textContent = '0%';
    bustedLabel.append(bustedTxt, this.bustedPct);

    const bustedTrack = document.createElement('div');
    bustedTrack.className = 'ds-busted-track';
    this.bustedFill = document.createElement('div');
    this.bustedFill.className = 'ds-busted-fill';
    bustedTrack.appendChild(this.bustedFill);
    this.bustedBar.append(bustedLabel, bustedTrack);

    this.wantedWrap.append(this.wantedRow, wantedMeter, this.bustedBar);
    topLeftMeta.appendChild(this.wantedWrap);
    topLeft.appendChild(topLeftMeta);

    // ==================== TOP-CENTER ====================
    const topCenter = document.createElement('div');
    topCenter.className = 'ds-top-center';

    // Active Mission Card
    this.missionCard = document.createElement('div');
    this.missionCard.className = 'ds-mission-card ds-hidden';

    const mHead = document.createElement('div');
    mHead.className = 'ds-mission-head';
    this.missionTypeEl = document.createElement('span');
    this.missionTypeEl.className = 'ds-mission-type';
    this.missionTitleEl = document.createElement('span');
    this.missionTitleEl.className = 'ds-mission-title';
    this.missionRewardEl = document.createElement('span');
    this.missionRewardEl.className = 'ds-mission-reward';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'ds-mission-cancel';
    cancelBtn.title = 'Cancel Mission';
    cancelBtn.textContent = '×';
    cancelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      cancelBtn.blur();
      this.callbacks.onCancelMission();
    });
    mHead.append(
      this.missionTypeEl,
      this.missionTitleEl,
      this.missionRewardEl,
      cancelBtn
    );

    this.missionBadgesRow = document.createElement('div');
    this.missionBadgesRow.className = 'ds-mission-badges ds-hidden';
    this.missionPosEl = document.createElement('span');
    this.missionPosEl.className = 'ds-mission-pos ds-hidden';
    this.missionStageEl = document.createElement('span');
    this.missionStageEl.className = 'ds-mission-stage ds-hidden';
    this.missionSplitEl = document.createElement('span');
    this.missionSplitEl.className = 'ds-mission-split ds-hidden';
    this.missionBadgesRow.append(
      this.missionPosEl,
      this.missionStageEl,
      this.missionSplitEl
    );

    this.missionSubtitleEl = document.createElement('div');
    this.missionSubtitleEl.className = 'ds-mission-subtitle ds-hidden';

    const mMeta = document.createElement('div');
    mMeta.className = 'ds-mission-meta';
    this.missionProgressTextEl = document.createElement('span');
    this.missionTimerEl = document.createElement('span');
    this.missionTimerEl.className = 'ds-mission-timer';
    mMeta.append(this.missionProgressTextEl, this.missionTimerEl);

    const mTrack = document.createElement('div');
    mTrack.className = 'ds-mission-progress-track';
    this.missionProgressFill = document.createElement('div');
    this.missionProgressFill.className = 'ds-mission-progress-fill';
    mTrack.appendChild(this.missionProgressFill);

    this.missionCard.append(
      mHead,
      this.missionBadgesRow,
      this.missionSubtitleEl,
      mMeta,
      mTrack
    );

    // Active 60s Free Test Drive Pill
    this.testDriveBar = document.createElement('div');
    this.testDriveBar.className = 'ds-testdrive-bar ds-hidden';
    const tdBadge = document.createElement('span');
    tdBadge.className = 'ds-testdrive-badge';
    tdBadge.textContent = 'TEST DRIVE';
    this.testDriveLabel = document.createElement('span');
    this.testDriveLabel.className = 'ds-testdrive-label';
    this.testDriveBuyBtn = document.createElement('button');
    this.testDriveBuyBtn.type = 'button';
    this.testDriveBuyBtn.className = 'ds-testdrive-buy';
    this.testDriveBuyBtn.textContent = 'BUY NOW';
    this.testDriveBuyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.testDriveBuyBtn.blur();
      if (this.testDriveCarId) {
        this.callbacks.onBuyTestDriveCar(this.testDriveCarId);
      }
    });
    this.testDriveBar.append(tdBadge, this.testDriveLabel, this.testDriveBuyBtn);

    // Nearby Mission Prompt
    this.nearbyPromptBtn = document.createElement('button');
    this.nearbyPromptBtn.type = 'button';
    this.nearbyPromptBtn.className = 'ds-nearby-prompt ds-hidden';
    this.nearbyPromptKey = document.createElement('span');
    this.nearbyPromptKey.className = 'ds-nearby-prompt-key';
    this.nearbyPromptKey.textContent = 'F';
    this.nearbyPromptText = document.createElement('span');
    this.nearbyPromptBtn.append(this.nearbyPromptKey, this.nearbyPromptText);
    this.nearbyPromptBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.nearbyPromptBtn.blur();
      if (this.nearbyMissionId) {
        this.callbacks.onStartMission(this.nearbyMissionId);
      }
    });

    // Active Power-Up Pills
    const buffsRow = document.createElement('div');
    buffsRow.className = 'ds-buffs-row';

    const makeBuffPill = (
      cls: string,
      label: string
    ): { pill: HTMLDivElement; time: HTMLSpanElement } => {
      const pill = document.createElement('div');
      pill.className = `ds-buff-pill ${cls} ds-hidden`;
      const nameEl = document.createElement('span');
      nameEl.textContent = label;
      const time = document.createElement('span');
      time.textContent = '0.0s';
      pill.append(nameEl, time);
      return { pill, time };
    };

    const mag = makeBuffPill('buff-magnet', 'MAGNET');
    this.buffMagnetEl = mag.pill;
    this.buffMagnetTime = mag.time;

    const shd = makeBuffPill('buff-shield', 'SHIELD');
    this.buffShieldEl = shd.pill;
    this.buffShieldTime = shd.time;

    const dbl = makeBuffPill('buff-double', '2X CASH');
    this.buffDoubleEl = dbl.pill;
    this.buffDoubleTime = dbl.time;

    // Fixer Dispatch Toast (mounted in topCenter flow so it never overlaps mission card)
    this.fixerToast = document.createElement('div');
    this.fixerToast.className = 'ds-fixer-toast';
    this.fixerAvatar = document.createElement('div');
    this.fixerAvatar.className = 'ds-fixer-avatar';
    this.fixerAvatar.textContent = 'FX';
    const fixerBody = document.createElement('div');
    fixerBody.className = 'ds-fixer-body';
    this.fixerSpeaker = document.createElement('div');
    this.fixerSpeaker.className = 'ds-fixer-speaker';
    this.fixerText = document.createElement('div');
    this.fixerText.className = 'ds-fixer-text';
    fixerBody.append(this.fixerSpeaker, this.fixerText);
    this.fixerToast.append(this.fixerAvatar, fixerBody);

    buffsRow.append(this.buffMagnetEl, this.buffShieldEl, this.buffDoubleEl);
    topCenter.append(
      this.missionCard,
      this.testDriveBar,
      this.nearbyPromptBtn,
      buffsRow,
      this.fixerToast
    );

    // ==================== TOP-RIGHT ====================
    const topRight = document.createElement('div');
    topRight.className = 'ds-top-right';

    // In-Car Vintage Radio Dial Widget
    const radioWidget = document.createElement('div');
    radioWidget.className = 'ds-radio-widget';

    this.radioAccent = document.createElement('div');
    this.radioAccent.className = 'ds-radio-dial-dot';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'ds-radio-nav-btn';
    prevBtn.title = 'Previous Station (Q)';
    prevBtn.textContent = '‹';
    prevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      prevBtn.blur();
      this.callbacks.onPrevRadio();
    });

    const radioInfo = document.createElement('div');
    radioInfo.className = 'ds-radio-info';

    this.radioName = document.createElement('span');
    this.radioName.className = 'ds-radio-name';
    this.radioName.textContent = 'RIVIERA 94.6';

    this.radioGenre = document.createElement('span');
    this.radioGenre.className = 'ds-radio-genre';
    this.radioGenre.textContent = 'SUNSET OUTRUN';

    radioInfo.append(this.radioName, this.radioGenre);

    const eqWrap = document.createElement('div');
    eqWrap.className = 'ds-radio-eq';
    for (let i = 0; i < 5; i++) {
      const bar = document.createElement('div');
      bar.className = 'ds-eq-bar';
      this.eqBars.push(bar);
      eqWrap.appendChild(bar);
    }

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'ds-radio-nav-btn';
    nextBtn.title = 'Next Station (E)';
    nextBtn.textContent = '›';
    nextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      nextBtn.blur();
      this.callbacks.onNextRadio();
    });

    this.radioMuteBtn = document.createElement('button');
    this.radioMuteBtn.type = 'button';
    this.radioMuteBtn.className = 'ds-radio-mute-btn';
    this.radioMuteBtn.title = 'Mute / Unmute Audio (M)';
    this.radioMuteBtn.innerHTML = SPEAKER_UNMUTED_SVG;
    this.radioMuteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.radioMuteBtn.blur();
      this.callbacks.onToggleMute();
    });

    radioWidget.append(
      this.radioAccent,
      prevBtn,
      radioInfo,
      eqWrap,
      nextBtn,
      this.radioMuteBtn
    );

    // Action Buttons Row (GARAGE, MISSIONS, HELP)
    const actionsRow = document.createElement('div');
    actionsRow.className = 'ds-hud-actions';

    const garageBtn = document.createElement('button');
    garageBtn.type = 'button';
    garageBtn.className = 'ds-hud-btn';
    garageBtn.title = 'Open Syndicate Garage (G)';
    const gTxt = document.createElement('span');
    gTxt.textContent = 'GARAGE';
    const gKey = document.createElement('span');
    gKey.className = 'ds-hud-btn-key ds-hide-compact ds-desktop-inline';
    gKey.textContent = 'G';
    this.garageNotifyDot = document.createElement('span');
    this.garageNotifyDot.className = 'ds-notify-dot ds-hidden';
    garageBtn.append(gTxt, gKey, this.garageNotifyDot);
    garageBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      garageBtn.blur();
      this.callbacks.onOpenGarage();
    });

    this.missionsToggleBtn = document.createElement('button');
    this.missionsToggleBtn.type = 'button';
    this.missionsToggleBtn.className = 'ds-hud-btn';
    this.missionsToggleBtn.title = 'Street Jobs & Syndicate Records';
    const mTxtLong = document.createElement('span');
    mTxtLong.className = 'ds-label-long';
    mTxtLong.textContent = 'JOBS';
    const mTxtShort = document.createElement('span');
    mTxtShort.className = 'ds-label-short';
    mTxtShort.textContent = '🏆';
    this.missionsCountBadge = document.createElement('span');
    this.missionsCountBadge.className = 'ds-hud-btn-key ds-hide-360';
    this.missionsCountBadge.textContent = '0/0';
    this.missionsToggleBtn.append(mTxtLong, mTxtShort, this.missionsCountBadge);
    this.missionsToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.missionsToggleBtn.blur();
      this.callbacks.onToggleMissions();
    });

    this.dailyBtn = document.createElement('button');
    this.dailyBtn.type = 'button';
    this.dailyBtn.className = 'ds-hud-btn ds-hud-btn-daily';
    this.dailyBtn.title = 'Daily Riviera Postcard & Streak';
    this.dailyBtn.setAttribute('aria-label', 'Daily Riviera Postcard');
    const dailySun = document.createElement('span');
    dailySun.textContent = '☀';
    this.dailyBadge = document.createElement('span');
    this.dailyBadge.className = 'ds-hud-btn-key ds-daily-pill';
    this.dailyBadge.textContent = '0/3';
    this.dailyBtn.append(dailySun, this.dailyBadge);
    this.dailyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.dailyBtn.blur();
      this.callbacks.onOpenDaily();
    });

    this.camToggleBtn = document.createElement('button');
    this.camToggleBtn.type = 'button';
    this.camToggleBtn.className = 'ds-hud-btn ds-hud-btn-cam';
    this.camToggleBtn.title = 'Toggle Camera View: Isometric / Follow-Behind (C)';
    this.camToggleBtn.setAttribute('aria-label', 'Toggle Camera Mode');
    const camPrefix = document.createElement('span');
    camPrefix.className = 'ds-hide-compact';
    camPrefix.textContent = 'CAM';
    this.camModeLabel = document.createElement('span');
    this.camModeLabel.className = 'ds-hud-btn-key ds-cam-pill';
    this.camModeLabel.textContent = 'ISO';
    this.camToggleBtn.append(camPrefix, this.camModeLabel);
    this.camToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.camToggleBtn.blur();
      this.callbacks.onToggleCameraMode();
    });

    const helpBtn = document.createElement('button');
    helpBtn.type = 'button';
    helpBtn.className = 'ds-hud-btn ds-hud-btn-icon ds-hud-btn-pause ds-hud-btn-settings';
    helpBtn.title = 'Pause & Settings (Esc / P)';
    helpBtn.setAttribute('aria-label', 'Pause Game');
    helpBtn.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="2.5" width="3.8" height="11" rx="1.2"></rect><rect x="9.2" y="2.5" width="3.8" height="11" rx="1.2"></rect></svg>';
    helpBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      helpBtn.blur();
      this.callbacks.onToggleHelp();
    });

    actionsRow.append(
      garageBtn,
      this.missionsToggleBtn,
      this.dailyBtn,
      this.camToggleBtn,
      helpBtn
    );
    topRight.append(radioWidget, actionsRow);

    // ==================== BOTTOM-LEFT (Exact Screenshot Cash Block) ====================
    const cashBlock = document.createElement('div');
    cashBlock.className = 'ds-cash-block';

    const cashLabel = document.createElement('div');
    cashLabel.className = 'ds-cash-label';
    cashLabel.textContent = 'RIVIERA EARNED';

    this.cashValueEl = document.createElement('div');
    this.cashValueEl.className = 'ds-cash-value';
    this.cashValueEl.textContent = '$0';

    const cashSub = document.createElement('div');
    cashSub.className = 'ds-cash-sub';
    const bankLabel = document.createTextNode('bank ');
    this.cashBankEl = document.createElement('span');
    this.cashBankEl.className = 'ds-cash-bank-hl';
    this.cashBankEl.textContent = '$0';
    const sepTxt = document.createTextNode(' · best ');
    this.cashBestEl = document.createElement('span');
    this.cashBestEl.textContent = '$0';
    cashSub.append(bankLabel, this.cashBankEl, sepTxt, this.cashBestEl);

    cashBlock.append(cashLabel, this.cashValueEl, cashSub);

    // ==================== BOTTOM-RIGHT (Solar Riviera Speed + 4 Gold Rings + NOS) ====================
    const speedBlock = document.createElement('div');
    speedBlock.className = 'ds-speed-block';

    const driftRow = document.createElement('div');
    driftRow.className = 'ds-drift-row';

    this.multBracketEl = document.createElement('div');
    this.multBracketEl.className = 'ds-mult-bracket';
    this.multBracketEl.textContent = '[ 1x ]';

    const ringsGroup = document.createElement('div');
    ringsGroup.className = 'ds-rings-group';

    for (let i = 0; i < 4; i++) {
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'ds-ring-svg');
      svg.setAttribute('viewBox', '0 0 28 28');

      const bgOutline = document.createElementNS(SVG_NS, 'circle');
      bgOutline.setAttribute('class', 'ds-ring-bg-outline');
      bgOutline.setAttribute('cx', '14');
      bgOutline.setAttribute('cy', '14');
      bgOutline.setAttribute('r', String(RING_RADIUS));

      const bgCircle = document.createElementNS(SVG_NS, 'circle');
      bgCircle.setAttribute('class', 'ds-ring-bg');
      bgCircle.setAttribute('cx', '14');
      bgCircle.setAttribute('cy', '14');
      bgCircle.setAttribute('r', String(RING_RADIUS));

      const fgCircle = document.createElementNS(SVG_NS, 'circle');
      fgCircle.setAttribute('class', 'ds-ring-fg');
      fgCircle.setAttribute('cx', '14');
      fgCircle.setAttribute('cy', '14');
      fgCircle.setAttribute('r', String(RING_RADIUS));
      fgCircle.setAttribute('stroke-dasharray', RING_CIRCUMFERENCE.toFixed(2));
      fgCircle.setAttribute('stroke-dashoffset', RING_CIRCUMFERENCE.toFixed(2));

      svg.append(bgOutline, bgCircle, fgCircle);
      this.ringSvgs.push(svg);
      this.ringFgs.push(fgCircle);
      ringsGroup.appendChild(svg);
    }

    driftRow.append(this.multBracketEl, ringsGroup);

    const speedRow = document.createElement('div');
    speedRow.className = 'ds-speed-row';
    this.speedNumEl = document.createElement('span');
    this.speedNumEl.className = 'ds-speed-num';
    this.speedNumEl.textContent = '0';
    const speedUnit = document.createElement('span');
    speedUnit.className = 'ds-speed-unit';
    speedUnit.textContent = 'KM/H';
    speedRow.append(this.speedNumEl, speedUnit);

    this.nitroRowEl = document.createElement('div');
    this.nitroRowEl.className = 'ds-nitro-row';
    const nitroLabel = document.createElement('span');
    nitroLabel.className = 'ds-nitro-label';
    nitroLabel.textContent = 'NOS';
    const nitroTrack = document.createElement('div');
    nitroTrack.className = 'ds-nitro-track';
    this.nitroFillEl = document.createElement('div');
    this.nitroFillEl.className = 'ds-nitro-fill';
    nitroTrack.appendChild(this.nitroFillEl);
    this.nitroRowEl.append(nitroLabel, nitroTrack);

    speedBlock.append(driftRow, speedRow, this.nitroRowEl);

    const topBar = document.createElement('div');
    topBar.className = 'ds-top-bar';
    topBar.append(topLeft, topCenter, topRight);

    this.hudLayer.append(topBar, cashBlock, speedBlock);
    parent.appendChild(this.hudLayer);

    // ==================== CENTER BANNERS ====================
    this.bannerLayer = document.createElement('div');
    this.bannerLayer.className = 'ds-banner-layer';

    this.centerBanner = document.createElement('div');
    this.centerBanner.className = 'ds-center-banner';
    this.centerBannerTitle = document.createElement('div');
    this.centerBannerTitle.className = 'ds-center-banner-title';
    this.centerBannerSub = document.createElement('div');
    this.centerBannerSub.className = 'ds-center-banner-sub';
    this.centerBanner.append(this.centerBannerTitle, this.centerBannerSub);

    this.bannerLayer.append(this.centerBanner);
    parent.appendChild(this.bannerLayer);
  }

  public setVisible(visible: boolean): void {
    this.hudLayer.classList.toggle('ds-hud-hidden', !visible);
  }

  public setTouchMode(isTouch: boolean): void {
    this.nearbyPromptKey.textContent = isTouch ? 'TAP' : 'F';
  }

  public setMissionsButtonActive(active: boolean): void {
    this.missionsToggleBtn.classList.toggle('active', active);
  }

  public setDailyButtonActive(active: boolean): void {
    this.dailyBtn.classList.toggle('active', active);
  }

  public setCameraMode(mode: CameraMode): void {
    const isChase = mode === 'chase';
    this.camModeLabel.textContent = isChase ? 'CHASE' : 'ISO';
    this.camToggleBtn.classList.toggle('chase-active', isChase);
  }

  public showBanner(
    title: string,
    subtitle: string,
    color: string,
    durationSec = 3.0
  ): void {
    if (this.bannerTimer !== null) {
      window.clearTimeout(this.bannerTimer);
      this.bannerTimer = null;
    }

    this.centerBannerTitle.textContent = title;
    this.centerBannerTitle.style.color = color || '#f5c249';
    this.centerBannerSub.textContent = subtitle;
    this.centerBannerSub.style.display = subtitle ? 'block' : 'none';

    this.centerBanner.classList.remove('visible');
    void this.centerBanner.offsetWidth;
    this.centerBanner.classList.add('visible');

    this.bannerTimer = window.setTimeout(() => {
      this.centerBanner.classList.remove('visible');
      this.bannerTimer = null;
    }, Math.max(400, durationSec * 1000));
  }

  public hideFixerToast(): void {
    if (this.fixerTimer !== null) {
      window.clearTimeout(this.fixerTimer);
      this.fixerTimer = null;
    }
    this.fixerToast.classList.remove('visible');
  }

  public showFixerToast(
    speaker: string,
    text: string,
    durationSec = 4.5
  ): void {
    this.hideFixerToast();

    const cleanSpeaker = speaker.trim() || 'FIXER';
    const initials = cleanSpeaker
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .join('');
    this.fixerAvatar.textContent = initials || 'FX';
    this.fixerSpeaker.textContent = cleanSpeaker;
    this.fixerText.textContent = text;
    this.fixerToast.classList.add('visible');

    this.fixerTimer = window.setTimeout(() => {
      this.fixerToast.classList.remove('visible');
      this.fixerTimer = null;
    }, Math.max(800, durationSec * 1000));
  }

  public update(
    snapshot: HudSnapshot,
    missionsTotal: number,
    missionsCompleted: number,
    save: SaveData,
    cars: CarSpec[]
  ): void {
    const now = performance.now();

    // 1. Minimap
    const missionActive = Boolean(snapshot.mission.active);
    this.minimap.render(
      snapshot.minimap,
      now,
      missionActive,
      snapshot.mission.type
    );
    this.minimapLegend.classList.toggle('ds-hidden', missionActive);

    // 2. District Badge
    if (snapshot.district !== this.lastDistrict) {
      this.lastDistrict = snapshot.district;
      this.districtDot.style.background =
        DISTRICT_COLORS[snapshot.district] ?? '#ff6b9d';
    }
    if (this.districtText.textContent !== snapshot.districtLabel) {
      this.districtText.textContent = snapshot.districtLabel;
    }

    // 3. Wanted Stars & Police Status
    this.updatePolice(snapshot);

    // 4. Mission Card / Nearby Prompt & Buffs
    this.updateMissionAndBuffs(snapshot);

    // 5. Radio Widget & Garage Notification Dot
    this.updateRadioAndButtons(
      snapshot,
      missionsTotal,
      missionsCompleted,
      save,
      cars
    );

    // 6. Bottom-Left Cash Readout
    this.updateCash(snapshot);

    // 7. Bottom-Right Speed, 4 Drift Rings & Nitro Bar
    this.updateSpeedAndRings(snapshot);
  }

  private updatePolice(snapshot: HudSnapshot): void {
    const p = snapshot.police;
    const showWanted =
      p.wantedStars > 0 || p.heatProgress > 0.12 || p.bustedProgress > 0.02;

    this.wantedWrap.classList.toggle('ds-wanted-idle', !showWanted);
    if (!showWanted) {
      this.bustedBar.classList.add('ds-hidden');
      return;
    }

    this.wantedRow.classList.toggle('evading', p.evading && p.wantedStars > 0);
    for (let i = 0; i < 4; i++) {
      this.wantedStars[i].classList.toggle('active', i < p.wantedStars);
    }

    if (p.wantedStars === 0) {
      this.wantedStatus.textContent = 'HEAT';
      this.wantedMeterFill.classList.remove('evade');
      this.wantedMeterFill.style.width = `${Math.round(Math.max(0, Math.min(1, p.heatProgress)) * 100)}%`;
    } else if (p.evading) {
      const rem = Math.max(0, (1 - p.evadeProgress) * 6.5);
      this.wantedStatus.textContent = `ESCAPE ${rem.toFixed(1)}s`;
      this.wantedMeterFill.classList.add('evade');
      this.wantedMeterFill.style.width = `${Math.round(Math.max(0, Math.min(1, p.evadeProgress)) * 100)}%`;
    } else {
      this.wantedStatus.textContent =
        p.activeCops > 0 ? `OUTRUN >65m` : 'WANTED';
      this.wantedMeterFill.classList.remove('evade');
      this.wantedMeterFill.style.width = `${Math.round(Math.max(0, Math.min(1, p.heatProgress)) * 100)}%`;
    }

    if (p.bustedProgress > 0.02) {
      const pct = Math.min(100, Math.round(p.bustedProgress * 100));
      this.bustedBar.classList.remove('ds-hidden');
      this.bustedPct.textContent = `${pct}%`;
      this.bustedFill.style.width = `${pct}%`;
    } else {
      this.bustedBar.classList.add('ds-hidden');
    }
  }

  private updateMissionAndBuffs(snapshot: HudSnapshot): void {
    const m = snapshot.mission;

    if (m.active) {
      this.missionCard.classList.remove('ds-hidden');
      this.nearbyPromptBtn.classList.add('ds-hidden');

      const typeKey = m.type ?? 'drift';
      this.missionTypeEl.textContent = typeKey.toUpperCase();
      this.missionTypeEl.className = `ds-mission-type type-${typeKey}`;

      // Live Race Position pill (e.g. POS 1ST / 4)
      let hasBadges = false;
      if (
        m.racePosition != null &&
        m.raceTotal != null &&
        m.raceTotal > 1
      ) {
        hasBadges = true;
        const pos = Math.max(1, Math.floor(m.racePosition));
        const posText = `POS ${formatOrdinal(pos)} / ${m.raceTotal}`;
        if (this.missionPosEl.textContent !== posText) {
          this.missionPosEl.textContent = posText;
        }
        const rankCls =
          pos === 1 ? 'pos-1' : pos === 2 ? 'pos-2' : pos === 3 ? 'pos-3' : 'pos-low';
        this.missionPosEl.className = `ds-mission-pos ${rankCls}`;
      } else {
        this.missionPosEl.className = 'ds-mission-pos ds-hidden';
      }

      // Live Chain Stage pill (e.g. STAGE 2/3)
      const stageStr = m.stageText?.trim() ?? '';
      if (stageStr) {
        hasBadges = true;
        if (this.missionStageEl.textContent !== stageStr) {
          this.missionStageEl.textContent = stageStr;
        }
        this.missionStageEl.classList.remove('ds-hidden');
      } else {
        this.missionStageEl.classList.add('ds-hidden');
      }

      // Live Ghost Split Delta pill (-0.42s emerald / +0.31s coral)
      if (m.splitDeltaSec != null && Number.isFinite(m.splitDeltaSec)) {
        hasBadges = true;
        const ahead = m.splitDeltaSec <= 0;
        const sign = ahead ? '-' : '+';
        const splitText = `${sign}${Math.abs(m.splitDeltaSec).toFixed(2)}s`;
        if (this.missionSplitEl.textContent !== splitText) {
          this.missionSplitEl.textContent = splitText;
        }
        this.missionSplitEl.className = `ds-mission-split ${ahead ? 'ahead' : 'behind'}`;
      } else {
        this.missionSplitEl.className = 'ds-mission-split ds-hidden';
      }

      this.missionBadgesRow.classList.toggle('ds-hidden', !hasBadges);

      this.missionTitleEl.textContent = m.title ?? 'ACTIVE JOB';
      this.missionRewardEl.textContent =
        m.reward != null ? `+$${Math.floor(m.reward).toLocaleString()}` : '';

      const subtitle = m.subtitle?.trim() ?? '';
      if (subtitle && subtitle !== m.progressText) {
        if (this.missionSubtitleEl.textContent !== subtitle) {
          this.missionSubtitleEl.textContent = subtitle;
        }
        this.missionSubtitleEl.classList.remove('ds-hidden');
      } else {
        this.missionSubtitleEl.classList.add('ds-hidden');
      }

      this.missionProgressTextEl.textContent =
        m.progressText ?? m.subtitle ?? 'In progress';

      if (m.timeRemaining != null && Number.isFinite(m.timeRemaining)) {
        const secs = Math.max(0, m.timeRemaining);
        this.missionTimerEl.textContent = `${secs.toFixed(1)}s`;
        this.missionTimerEl.classList.toggle('urgent', secs <= 10);
        this.missionTimerEl.style.display = 'inline-block';
      } else {
        this.missionTimerEl.style.display = 'none';
      }

      const ratio = Math.max(0, Math.min(1, m.progressRatio ?? 0));
      this.missionProgressFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    } else {
      this.missionCard.classList.add('ds-hidden');

      const beacon = m.nearestBeacon ?? null;
      const nearBeacon = beacon && beacon.dist < 36 ? beacon : null;
      if (snapshot.nearbyMissionPrompt || nearBeacon) {
        this.nearbyMissionId = nearBeacon?.id ?? beacon?.id ?? null;
        let label = snapshot.nearbyMissionPrompt;
        if (label) {
          label = label
            .replace(/^PRESS\s*\[?F\]?\s*[-—:]?\s*/i, '')
            .replace(/^TAP\s*[-—:]?\s*/i, '');
        } else if (nearBeacon) {
          label = `${nearBeacon.title.toUpperCase()} ($${Math.floor(nearBeacon.reward).toLocaleString()})`;
        }
        this.nearbyPromptText.textContent = label ?? '';
        this.nearbyPromptBtn.classList.remove('ds-hidden');
      } else {
        this.nearbyMissionId = null;
        this.nearbyPromptBtn.classList.add('ds-hidden');
      }
    }

    // Active 60s Free Test Drive Pill
    const td = snapshot.testDrive;
    if (td && td.active && td.carId) {
      this.testDriveCarId = td.carId;
      const secs = Math.max(0, Math.ceil(td.timeRemaining));
      const label = `${td.carName ?? td.carId} · ${secs}s`;
      if (this.testDriveLabel.textContent !== label) {
        this.testDriveLabel.textContent = label;
      }
      this.testDriveBar.classList.remove('ds-hidden');
    } else {
      this.testDriveCarId = null;
      this.testDriveBar.classList.add('ds-hidden');
    }

    // Power-Up Buffs
    const buffs = snapshot.buffs;
    const updateBuff = (
      el: HTMLDivElement,
      timeEl: HTMLSpanElement,
      sec: number
    ) => {
      if (sec > 0.05) {
        el.classList.remove('ds-hidden');
        timeEl.textContent = `${sec.toFixed(1)}s`;
      } else {
        el.classList.add('ds-hidden');
      }
    };

    updateBuff(this.buffMagnetEl, this.buffMagnetTime, buffs.magnet);
    updateBuff(this.buffShieldEl, this.buffShieldTime, buffs.shield);
    updateBuff(this.buffDoubleEl, this.buffDoubleTime, buffs.doubleCash);
  }

  private updateRadioAndButtons(
    snapshot: HudSnapshot,
    missionsTotal: number,
    missionsCompleted: number,
    save: SaveData,
    cars: CarSpec[]
  ): void {
    const r = snapshot.radio;
    if (r.stationId !== this.lastStationId) {
      this.lastStationId = r.stationId;
      this.radioAccent.style.background = r.accentColor || '#e09f24';
      const cleanName = (r.name || 'RADIO OFF').replace(/\s+FM$/i, '');
      this.radioName.textContent = cleanName;
      this.radioGenre.textContent = r.genre || 'ENGINE ONLY';
      for (const bar of this.eqBars) {
        bar.style.background = r.accentColor || '#e09f24';
      }
    }

    if (r.muted !== this.lastMuted) {
      this.lastMuted = r.muted;
      this.radioMuteBtn.classList.toggle('muted', r.muted);
      this.radioMuteBtn.innerHTML = r.muted
        ? SPEAKER_MUTED_SVG
        : SPEAKER_UNMUTED_SVG;
    }

    const eqSilent = r.muted || r.stationId === 'off';
    for (let i = 0; i < this.eqBars.length; i++) {
      const level = eqSilent
        ? 0.12
        : Math.max(0.14, Math.min(1, r.eqBands[i] ?? 0.2));
      this.eqBars[i].style.transform = `scaleY(${level.toFixed(2)})`;
    }

    // Garage notification dot: show if player can afford any locked car
    const unlocked = new Set(save.unlockedCars);
    const canBuyCar = cars.some(
      (car) => !unlocked.has(car.id) && save.cash >= car.price && car.price > 0
    );
    this.garageNotifyDot.classList.toggle('ds-hidden', !canBuyCar);

    const countText = `${missionsCompleted}/${missionsTotal}`;
    if (this.missionsCountBadge.textContent !== countText) {
      this.missionsCountBadge.textContent = countText;
    }

    // Daily Postcard progress pill
    const dp = snapshot.dailyPostcard ?? save.dailyPostcard;
    if (dp && Array.isArray(dp.goals)) {
      const done = dp.goals.reduce((a, g) => a + (g.completed ? 1 : 0), 0);
      const total = dp.goals.length || 3;
      const badgeTxt = dp.bonusClaimed ? '✓' : `${done}/${total}`;
      if (this.dailyBadge.textContent !== badgeTxt) {
        this.dailyBadge.textContent = badgeTxt;
      }
      this.dailyBtn.classList.toggle('daily-complete', Boolean(dp.bonusClaimed));
    }
  }

  private updateCash(snapshot: HudSnapshot): void {
    const sessionCash = Math.max(0, Math.floor(snapshot.sessionCash));
    const bankCash = Math.max(0, Math.floor(snapshot.cash));
    const bestDrift = Math.max(0, Math.floor(snapshot.bestDrift));

    if (sessionCash !== this.lastSessionCash) {
      const jumped = this.lastSessionCash >= 0 && sessionCash > this.lastSessionCash;
      this.lastSessionCash = sessionCash;
      this.cashValueEl.textContent = `$${sessionCash.toLocaleString()}`;
      if (jumped) {
        this.cashValueEl.classList.remove('pop');
        void this.cashValueEl.offsetWidth;
        this.cashValueEl.classList.add('pop');
        if (this.cashPopTimer !== null) {
          window.clearTimeout(this.cashPopTimer);
        }
        this.cashPopTimer = window.setTimeout(() => {
          this.cashValueEl.classList.remove('pop');
          this.cashPopTimer = null;
        }, 260);
      }
    }

    if (bankCash !== this.lastBankCash) {
      this.lastBankCash = bankCash;
      this.cashBankEl.textContent = `$${bankCash.toLocaleString()}`;
    }

    if (bestDrift !== this.lastBestDrift) {
      this.lastBestDrift = bestDrift;
      this.cashBestEl.textContent = `$${bestDrift.toLocaleString()}`;
    }
  }

  private updateSpeedAndRings(snapshot: HudSnapshot): void {
    const v = snapshot.vehicle;
    const mult = Math.max(1, Math.min(5, Math.round(v.driftMultiplier)));
    const multStr = `[ ${mult}x ]`;
    if (multStr !== this.lastMultText) {
      this.lastMultText = multStr;
      this.multBracketEl.textContent = multStr;
      this.multBracketEl.classList.toggle('hot', mult >= 4);
    }

    // 4 circular SVG progress rings filling clockwise from 1x -> 5x
    // Supports driftRingProgress in [0..4] (standard) and gracefully handles max mult 5x
    const progressTotal =
      mult >= 5 ? 4 : Math.max(0, Math.min(4, v.driftRingProgress));
    for (let i = 0; i < 4; i++) {
      const fill = Math.max(0, Math.min(1, progressTotal - i));
      const offset = RING_CIRCUMFERENCE * (1 - fill);
      this.ringFgs[i].setAttribute('stroke-dashoffset', offset.toFixed(2));
      this.ringFgs[i].style.opacity = fill > 0.005 ? '1' : '0';
      this.ringSvgs[i].classList.toggle('full', fill >= 0.99);
      this.ringSvgs[i].classList.toggle('max-hot', mult >= 5);
    }

    const speedStr = String(Math.max(0, Math.round(Math.abs(v.speedKmh))));
    if (speedStr !== this.lastSpeedText) {
      this.lastSpeedText = speedStr;
      this.speedNumEl.textContent = speedStr;
    }

    const nitroRatio = Math.max(
      0,
      Math.min(1, v.nitro / Math.max(1, v.maxNitro))
    );
    this.nitroFillEl.style.transform = `scaleX(${nitroRatio.toFixed(3)})`;
    this.nitroRowEl.classList.toggle('boosting', Boolean(v.isBoosting));
  }

  public dispose(): void {
    if (this.bannerTimer !== null) window.clearTimeout(this.bannerTimer);
    if (this.fixerTimer !== null) window.clearTimeout(this.fixerTimer);
    if (this.cashPopTimer !== null) window.clearTimeout(this.cashPopTimer);
    this.hudLayer.remove();
    this.bannerLayer.remove();
  }
}
