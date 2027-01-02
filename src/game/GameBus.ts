import { SoundManager } from '../audio/SoundManager';
import { GameStateManager } from '../state/GameStateManager';
import type { FarmBuildingKind } from '../types/game';

export interface MobileInputState {
  moveX: number;
  moveY: number;
  usePressed: boolean;
  useHeld: boolean;
  interactPressed: boolean;
  dashPressed: boolean;
}

export interface BuildModeStatus {
  kind: FarmBuildingKind;
  name: string;
  valid: boolean;
  reason?: string;
}

class GameBusImpl {
  public readonly gsm = new GameStateManager();
  public readonly audio = new SoundManager();
  public modalOpen = false;
  public activeSceneName: 'title' | 'world' | 'service' = 'title';
  public pendingBuild: { kind: FarmBuildingKind; mode: 'build' | 'buyout' } | null = null;
  public onOpenModal?: (modal: string, payload?: unknown) => void;
  public onToast?: (message: string) => void;
  public onPrompt?: (prompt: { key: string; text: string } | null) => void;
  public onServiceHud?: (
    data: { guestsServed: number; guestsTotal: number; holding: string; canAutoCook?: boolean } | null
  ) => void;
  public onCloseServiceRequested?: () => void;
  public onAutoCookRequested?: () => void;
  public onWorldResetRequested?: () => void;
  public onStartServiceRequested?: () => void;
  public onEnterWorldRequested?: () => void;
  public onSleepAdvanceRequested?: () => void;
  public onStartBuildPlacementRequested?: (kind: FarmBuildingKind, mode: 'build' | 'buyout') => void;
  public onBuildModeChanged?: (status: BuildModeStatus | null) => void;
  public onConfirmBuildRequested?: () => void;
  public onCancelBuildRequested?: () => void;
  public clearInputFlag = false;

  public mobile: MobileInputState = {
    moveX: 0,
    moveY: 0,
    usePressed: false,
    useHeld: false,
    interactPressed: false,
    dashPressed: false,
  };

  public toast(message: string): void {
    this.onToast?.(message);
  }

  public setPrompt(prompt: { key: string; text: string } | null): void {
    this.onPrompt?.(prompt);
  }

  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open) {
      this.clearInputFlag = true;
      this.mobile.moveX = 0;
      this.mobile.moveY = 0;
      this.mobile.usePressed = false;
      this.mobile.useHeld = false;
      this.mobile.interactPressed = false;
      this.mobile.dashPressed = false;
    }
  }
}

export const GameBus = new GameBusImpl();
