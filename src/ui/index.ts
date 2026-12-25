import * as THREE from 'three';
import type { StageId } from '../data/stages';
import { DEFAULT_SETTINGS } from '../storage';
import type {
  CarSpec,
  CarUpgradeKey,
  GameSettings,
  HudSnapshot,
  InputState,
  OutcomeModalState,
  SaveData,
  SmokeStyle,
  SpoilerStyle,
  TestDriveState,
  UnderglowColor,
} from '../types';
import { FloatingOverlay } from './FloatingOverlay';
import { GarageModal, type AvailableMissionItem } from './GarageModal';
import { HudController } from './HudController';
import {
  TouchControls,
  type StickVector,
  type TouchSteeringMode,
} from './TouchControls';
import './styles.css';

export interface UICallbacks {
  onStartGame: () => void;
  onContinueStory?: () => void;
  onSelectCar: (carId: string) => void;
  onBuyCar: (carId: string) => void;
  onStartTestDrive?: (carId: string) => void;
  onSelectColor: (carId: string, hex: string) => void;
  onBuyUpgrade?: (carId: string, key: CarUpgradeKey) => void;
  onSelectSpoiler?: (carId: string, style: SpoilerStyle) => void;
  onSelectUnderglow?: (carId: string, color: UnderglowColor) => void;
  onSelectSmoke?: (carId: string, style: SmokeStyle) => void;
  onPrevRadio: () => void;
  onNextRadio: () => void;
  onToggleMute: () => void;
  onToggleCameraMode?: () => void;
  onStartMission: (missionId: string) => void;
  onCancelMission: () => void;
  onRestartMission?: () => void;
  onQuitToMap?: () => void;
  onSelectStage?: (stageId: StageId) => void;
  onToggleTitleMusic?: () => { playing: boolean; muted: boolean } | boolean | void;
  onResetCar: () => void;
  onResume: () => void;
  onUpdateSettings?: (partial: Partial<GameSettings>) => void;
  onRetryMission?: () => void;
  onDismissOutcome?: () => void;
  onRestartAtPlaza?: () => void;
}

const EMPTY_TOUCH_INPUT: InputState = {
  throttle: false,
  brake: false,
  left: false,
  right: false,
  handbrake: false,
  nitro: false,
};

export class UISystem {
  private readonly root: HTMLDivElement;
  private readonly floating: FloatingOverlay;
  private readonly hud: HudController;
  private readonly touchControls: TouchControls;
  private readonly modals: GarageModal;

  private lastSave: SaveData | null = null;
  private lastCars: CarSpec[] = [];
  private lastTestDrive: TestDriveState | undefined = undefined;
  private lastSettings: GameSettings = { ...DEFAULT_SETTINGS };
  private titleVisible = false;

  constructor(container: HTMLElement, callbacks: UICallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'ds-ui-root';
    container.appendChild(this.root);

    this.floating = new FloatingOverlay(this.root);

    this.hud = new HudController(this.root, {
      onPrevRadio: callbacks.onPrevRadio,
      onNextRadio: callbacks.onNextRadio,
      onToggleMute: callbacks.onToggleMute,
      onStartMission: callbacks.onStartMission,
      onCancelMission: callbacks.onCancelMission,
      onOpenGarage: () => {
        if (this.lastSave && this.lastCars.length > 0) {
          this.openGarage(this.lastSave, this.lastCars);
        }
      },
      onToggleMissions: () => {
        const isOpen = this.modals.toggleMissionsDrawer('jobs');
        this.syncDrawerButtons();
        if (isOpen) {
          this.hud.hideFixerToast();
          this.touchControls.resetInputs();
        }
        this.syncTouchState();
      },
      onOpenDaily: () => {
        const isOpen = this.modals.toggleMissionsDrawer('daily');
        this.syncDrawerButtons();
        if (isOpen) {
          this.hud.hideFixerToast();
          this.touchControls.resetInputs();
        }
        this.syncTouchState();
      },
      onBuyTestDriveCar: (carId) => {
        if (this.lastSave && this.lastCars.length > 0) {
          this.openGarage(this.lastSave, this.lastCars, carId);
        }
      },
      onToggleCameraMode: () => {
        if (callbacks.onToggleCameraMode) {
          callbacks.onToggleCameraMode();
        } else {
          const next =
            this.lastSettings.cameraMode === 'isometric'
              ? 'chase'
              : 'isometric';
          this.lastSettings = { ...this.lastSettings, cameraMode: next };
          this.hud.setCameraMode(next);
          this.modals.syncSettings(
            this.lastSettings,
            this.touchControls.getSteeringMode()
          );
          callbacks.onUpdateSettings?.({ cameraMode: next });
        }
      },
      onToggleHelp: () => {
        if (this.modals.isPaused()) {
          this.setPaused(false);
          callbacks.onResume();
        } else {
          this.setPaused(true);
        }
      },
    });

    this.touchControls = new TouchControls(this.root, (actuallyVisible) => {
      this.root.classList.toggle('ds-touch-active', actuallyVisible);
    });

    this.modals = new GarageModal(this.root, {
      onStartGame: callbacks.onStartGame,
      onContinueStory: () => {
        if (callbacks.onContinueStory) {
          callbacks.onContinueStory();
        } else {
          callbacks.onStartGame();
        }
      },
      onSelectCar: callbacks.onSelectCar,
      onBuyCar: callbacks.onBuyCar,
      onStartTestDrive: (carId) => {
        this.syncTouchState();
        callbacks.onStartTestDrive?.(carId);
      },
      onSelectColor: callbacks.onSelectColor,
      onBuyUpgrade: (carId, key) => {
        callbacks.onBuyUpgrade?.(carId, key);
      },
      onSelectSpoiler: (carId, style) => {
        callbacks.onSelectSpoiler?.(carId, style);
      },
      onSelectUnderglow: (carId, color) => {
        callbacks.onSelectUnderglow?.(carId, color);
      },
      onSelectSmoke: (carId, style) => {
        callbacks.onSelectSmoke?.(carId, style);
      },
      onStartMission: (missionId) => {
        if (this.titleVisible) {
          this.hideTitleScreen();
        }
        this.syncDrawerButtons();
        this.syncTouchState();
        callbacks.onStartMission(missionId);
      },
      onCancelMission: callbacks.onCancelMission,
      onRestartMission: () => {
        this.syncTouchState();
        if (callbacks.onRestartMission) {
          callbacks.onRestartMission();
        } else if (callbacks.onRetryMission) {
          callbacks.onRetryMission();
        } else {
          callbacks.onResume();
        }
      },
      onQuitToMap: () => {
        this.syncTouchState();
        if (callbacks.onQuitToMap) {
          callbacks.onQuitToMap();
        } else {
          callbacks.onCancelMission();
          callbacks.onResume();
        }
      },
      onSelectStage: (stageId) => {
        this.modals.closeMissionsLog();
        this.modals.setPaused(false);
        this.syncTouchState();
        callbacks.onSelectStage?.(stageId);
      },
      onToggleTitleMusic: callbacks.onToggleTitleMusic,
      onResetCar: callbacks.onResetCar,
      onResume: () => {
        this.setPaused(false);
        callbacks.onResume();
      },
      onCloseGarage: () => {
        this.syncTouchState();
        callbacks.onResume();
      },
      onCloseMissionsDrawer: () => {
        this.syncDrawerButtons();
        this.syncTouchState();
      },
      onOpenGarageFromPause: () => {
        if (this.lastSave && this.lastCars.length > 0) {
          this.openGarage(this.lastSave, this.lastCars);
        }
      },
      onUpdateSettings: (partial) => {
        this.lastSettings = { ...this.lastSettings, ...partial };
        this.hud.setCameraMode(this.lastSettings.cameraMode);
        callbacks.onUpdateSettings?.(partial);
      },
      onSetSteeringMode: (mode) => {
        this.setSteeringMode(mode);
      },
      onRetryMission: () => {
        this.syncTouchState();
        callbacks.onRetryMission?.();
      },
      onDismissOutcome: () => {
        this.syncTouchState();
        if (callbacks.onDismissOutcome) {
          callbacks.onDismissOutcome();
        } else {
          callbacks.onResume();
        }
      },
      onRestartAtPlaza: () => {
        this.syncTouchState();
        if (callbacks.onRestartAtPlaza) {
          callbacks.onRestartAtPlaza();
        } else {
          callbacks.onResetCar();
          callbacks.onResume();
        }
      },
    });

    this.hud.setCameraMode(this.lastSettings.cameraMode);
    this.syncTouchState();
  }

  private syncDrawerButtons(): void {
    const open = this.modals.isMissionsDrawerOpen();
    const tab = this.modals.getDrawerTab();
    this.hud.setMissionsButtonActive(open && tab !== 'daily');
    this.hud.setDailyButtonActive(open && tab === 'daily');
  }

  private isTouchBlocked(): boolean {
    return (
      this.titleVisible ||
      this.modals.isGarageOpen() ||
      this.modals.isPaused() ||
      this.modals.isMissionsDrawerOpen() ||
      this.modals.isMissionsLogOpen() ||
      this.modals.isGuideOpen() ||
      this.modals.isOutcomeModalOpen()
    );
  }

  private syncTouchState(): void {
    const enabled = this.touchControls.isEnabled();
    this.root.classList.toggle('ds-touch-enabled', enabled);
    this.hud.setTouchMode(enabled);
    this.touchControls.setSuppressed(this.isTouchBlocked());
  }

  public getTouchInput(): InputState {
    if (this.isTouchBlocked()) {
      return { ...EMPTY_TOUCH_INPUT };
    }
    return this.touchControls.getInput();
  }

  public resetTouchInputs(): void {
    this.touchControls.resetInputs();
  }

  public isAutoGasDriving(): boolean {
    if (this.isTouchBlocked()) return false;
    return this.touchControls.isAutoGasDriving();
  }

  public getStickVector(): StickVector {
    if (this.isTouchBlocked()) {
      return { x: 0, y: 0, magnitude: 0 };
    }
    return this.touchControls.getStickVector();
  }

  public getSteeringMode(): TouchSteeringMode {
    return this.touchControls.getSteeringMode();
  }

  public setSteeringMode(mode: TouchSteeringMode): void {
    this.touchControls.setSteeringMode(mode);
    this.modals.syncSettings(this.lastSettings, mode);
  }

  public setSettings(settings: GameSettings): void {
    this.lastSettings = { ...settings };
    this.hud.setCameraMode(this.lastSettings.cameraMode);
    this.modals.syncSettings(
      this.lastSettings,
      this.touchControls.getSteeringMode()
    );
  }

  public setTouchControlsVisible(visible: boolean): void {
    this.touchControls.setVisible(visible);
    this.syncTouchState();
  }

  public isTouchControlsVisible(): boolean {
    return this.touchControls.isVisible();
  }

  public update(
    snapshot: HudSnapshot,
    camera: THREE.Camera,
    width: number,
    height: number,
    availableMissions: AvailableMissionItem[],
    save: SaveData,
    cars: CarSpec[],
    settings?: GameSettings
  ): void {
    this.lastSave = save;
    this.lastCars = cars;
    this.lastTestDrive = snapshot.testDrive;
    if (settings) {
      this.lastSettings = { ...settings };
      this.hud.setCameraMode(this.lastSettings.cameraMode);
    }
    this.syncTouchState();

    this.modals.syncTitleStory(save, snapshot.nextStoryMission);
    this.modals.setActiveMissionState(
      Boolean(snapshot.mission.active),
      snapshot.mission.title
    );
    this.modals.syncMissions(
      availableMissions,
      snapshot.mission.active ? snapshot.mission.id : undefined,
      save,
      snapshot.dailyPostcard ?? save.dailyPostcard
    );

    if (!this.titleVisible) {
      this.floating.update(
        snapshot,
        camera,
        width,
        height,
        this.touchControls.isVisible()
      );
      const completedCount = availableMissions.reduce(
        (acc, m) => acc + (m.completed ? 1 : 0),
        0
      );
      this.hud.update(
        snapshot,
        availableMissions.length,
        completedCount,
        save,
        cars
      );
      this.modals.syncGarage(save, cars, snapshot.testDrive);
      this.modals.syncSettings(
        this.lastSettings,
        this.touchControls.getSteeringMode()
      );
      this.syncDrawerButtons();
    }
  }

  public showTitleScreen(): void {
    this.titleVisible = true;
    this.floating.setVisible(false);
    this.hud.setVisible(false);
    this.hud.hideFixerToast();
    this.modals.closeGarage();
    this.modals.closeMissionsDrawer();
    this.modals.closeMissionsLog();
    this.modals.closeGuide();
    this.modals.setPaused(false);
    this.modals.hideOutcomeModal();
    this.modals.showTitleScreen();
    this.syncTouchState();
  }

  public hideTitleScreen(): void {
    this.titleVisible = false;
    this.modals.hideTitleScreen();
    this.floating.setVisible(true);
    this.hud.setVisible(true);
    this.syncTouchState();
  }

  public openGarage(save: SaveData, cars: CarSpec[], focusCarId?: string): void {
    this.lastSave = save;
    this.lastCars = cars;
    this.hud.setMissionsButtonActive(false);
    this.hud.setDailyButtonActive(false);
    this.hud.hideFixerToast();
    this.touchControls.resetInputs();
    this.modals.openGarage(save, cars, focusCarId, this.lastTestDrive);
    this.syncTouchState();
  }

  public closeGarage(): void {
    this.modals.closeGarage();
    this.syncTouchState();
  }

  public isGarageOpen(): boolean {
    return this.modals.isGarageOpen();
  }

  public isMissionsOpen(): boolean {
    return this.modals.isMissionsDrawerOpen();
  }

  public openMissionsLog(): void {
    this.touchControls.resetInputs();
    this.modals.openMissionsLog();
    this.syncTouchState();
  }

  public closeMissionsLog(): void {
    this.modals.closeMissionsLog();
    this.syncTouchState();
  }

  public isMissionsLogOpen(): boolean {
    return this.modals.isMissionsLogOpen();
  }

  public openGuide(): void {
    this.touchControls.resetInputs();
    this.modals.openGuide();
    this.syncTouchState();
  }

  public closeGuide(): void {
    this.modals.closeGuide();
    this.syncTouchState();
  }

  public isGuideOpen(): boolean {
    return this.modals.isGuideOpen();
  }

  public setActiveStageId(stageId: StageId): void {
    this.modals.setActiveStageId(stageId);
  }

  public getActiveStageId(): StageId {
    return this.modals.getActiveStageId();
  }

  public setTitleMusicState(playing: boolean, muted: boolean): void {
    this.modals.setTitleMusicState(playing, muted);
  }

  public closeMissionsDrawer(): void {
    this.modals.closeMissionsDrawer();
    this.syncDrawerButtons();
    this.syncTouchState();
  }

  public setPaused(paused: boolean): void {
    this.hud.setMissionsButtonActive(false);
    this.hud.setDailyButtonActive(false);
    if (paused) {
      this.hud.hideFixerToast();
      this.touchControls.resetInputs();
    }
    this.modals.setPaused(paused);
    this.syncTouchState();
  }

  public isPaused(): boolean {
    return this.modals.isPaused();
  }

  public showOutcomeModal(outcome: OutcomeModalState): void {
    this.hud.setMissionsButtonActive(false);
    this.hud.setDailyButtonActive(false);
    this.hud.hideFixerToast();
    this.touchControls.resetInputs();
    this.modals.showOutcomeModal(outcome);
    this.syncTouchState();
  }

  public hideOutcomeModal(): void {
    this.modals.hideOutcomeModal();
    this.syncTouchState();
  }

  public isOutcomeModalOpen(): boolean {
    return this.modals.isOutcomeModalOpen();
  }

  public showBanner(
    title: string,
    subtitle: string,
    color: string,
    durationSec?: number
  ): void {
    this.hud.showBanner(title, subtitle, color, durationSec);
  }

  public showFixerToast(
    speaker: string,
    text: string,
    durationSec?: number
  ): void {
    this.hud.showFixerToast(speaker, text, durationSec);
  }

  public dispose(): void {
    this.touchControls.dispose();
    this.floating.dispose();
    this.hud.dispose();
    this.modals.dispose();
    this.root.remove();
  }
}

export { FloatingOverlay } from './FloatingOverlay';
export {
  GarageModal,
  type AvailableMissionItem,
  type DrawerTab,
} from './GarageModal';
export { HudController } from './HudController';
export { MinimapRenderer } from './MinimapRenderer';
export {
  TouchControls,
  type StickVector,
  type TouchSteeringMode,
} from './TouchControls';
