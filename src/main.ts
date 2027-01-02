import Phaser from 'phaser';
import { CloudSaveService } from './cloud/CloudSaveService';
import { RECIPES } from './data/recipes';
import { GameBus } from './game/GameBus';
import { preloadMinigameSprites } from './minigames/MinigameSprites';
import { BootScene } from './scenes/BootScene';
import { ServiceScene } from './scenes/ServiceScene';
import { TitleScene } from './scenes/TitleScene';
import { WorldScene } from './scenes/WorldScene';
import './styles/main.css';
import type { RecipeId, ZoneId } from './types/game';
import { HudController } from './ui/HudController';
import { ModalManager } from './ui/ModalManager';

void preloadMinigameSprites();
CloudSaveService.init();

const hud = new HudController();
const modals = new ModalManager();

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-root',
  width: 960,
  height: 540,
  backgroundColor: '#2c1b12',
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, TitleScene, WorldScene, ServiceScene],
};

const game = new Phaser.Game(config);

const titleOverlay = document.getElementById('title-overlay')!;
const continueBtn = document.getElementById('btn-continue-game') as HTMLButtonElement;
const cloudBtn = document.getElementById('btn-cloud-sync') as HTMLButtonElement | null;
if (GameBus.gsm.hasSavedGame()) {
  continueBtn.hidden = false;
}

const enterWorld = () => {
  titleOverlay.hidden = true;
  GameBus.activeSceneName = 'world';
  hud.setMode('world');
  game.scene.stop('TitleScene');
  game.scene.stop('ServiceScene');
  game.scene.start('WorldScene', { zone: GameBus.gsm.state.zone });
};

const enterService = () => {
  titleOverlay.hidden = true;
  GameBus.activeSceneName = 'service';
  hud.setMode('service');
  game.scene.stop('WorldScene');
  game.scene.start('ServiceScene');
};

GameBus.onEnterWorldRequested = enterWorld;
GameBus.onStartServiceRequested = enterService;
GameBus.onStartBuildPlacementRequested = (kind, mode) => {
  GameBus.pendingBuild = { kind, mode };
  GameBus.gsm.setZone('farm');
  enterWorld();
};
GameBus.onSleepAdvanceRequested = () => {
  GameBus.gsm.advanceToNextDay();
  void CloudSaveService.syncIfSignedIn();
  GameBus.audio.play('harvest');
  GameBus.toast(`Good morning! Day ${GameBus.gsm.state.day} (${GameBus.gsm.state.weather === 'rainy' ? 'Rainy — crops auto-watered!' : 'Sunny'})`);
  enterWorld();
};

document.getElementById('btn-new-game')!.addEventListener('click', () => {
  GameBus.audio.unlock();
  GameBus.audio.play('click');
  GameBus.pendingBuild = null;
  GameBus.onBuildModeChanged?.(null);
  GameBus.gsm.resetNewGame();
  modals.open('chef_creator', {
    mode: 'new_game',
    onConfirm: () => enterWorld(),
  });
});

continueBtn.addEventListener('click', () => {
  GameBus.audio.unlock();
  GameBus.audio.play('click');
  if (GameBus.gsm.loadFromStorage()) {
    GameBus.pendingBuild = null;
    GameBus.onBuildModeChanged?.(null);
    GameBus.audio.setMuted(GameBus.gsm.state.settings.muted);
    enterWorld();
  }
});

cloudBtn?.addEventListener('click', () => {
  GameBus.audio.unlock();
  GameBus.audio.play('click');
  modals.open('cloud_sync');
});

document.getElementById('btn-title-help')!.addEventListener('click', () => {
  GameBus.audio.unlock();
  modals.open('help');
});

// Expose minimal debug handle for automated browser checks
(window as unknown as { __SILANG__: unknown }).__SILANG__ = {
  getState: () => GameBus.gsm.state,
  openModal: (m: string, p?: unknown) => modals.open(m, p),
  openCreator: () => modals.open('chef_creator', { mode: 'edit' }),
  warpZone: (zone: ZoneId) => {
    GameBus.gsm.setZone(zone);
    GameBus.activeSceneName = 'world';
    hud.setMode('world');
    game.scene.stop('ServiceScene');
    game.scene.start('WorldScene', { zone });
  },
  startService: () => enterService(),
  toggleMobileHud: (on: boolean) => {
    GameBus.gsm.setForceMobileControls(on);
    hud.syncTouchVisibility();
  },
  addPesos: (n: number) => GameBus.gsm.addPesos(n),
  startBuildPlacement: (kind: 'coop' | 'barn' | 'well' | 'prep_shed', mode: 'build' | 'buyout' = 'buyout') => {
    GameBus.onStartBuildPlacementRequested?.(kind, mode);
  },
  constructBuilding: (kind: 'coop' | 'barn' | 'well' | 'prep_shed', mode: 'build' | 'buyout', tx: number, ty: number) =>
    GameBus.gsm.constructBuilding(kind, mode, tx, ty),
  buyAnimal: (species: 'chicken' | 'pig' | 'goat', price: number) =>
    GameBus.gsm.buyAnimal(species, price),
  launchMinigame: (recipeId: RecipeId) => {
    modals.open('minigame', { recipeId, onComplete: () => undefined });
  },
  setWeather: (weather: 'sunny' | 'rainy') => {
    GameBus.gsm.state.weather = weather;
    GameBus.gsm.emit();
    enterWorld();
  },
  masterRecipe: (recipeId: RecipeId) => GameBus.gsm.recordRecipeMastered(recipeId),
  equipGear: (equipId: Parameters<typeof GameBus.gsm.equipGear>[0], slot?: 'hat' | 'boots' | 'ring1' | 'ring2') =>
    GameBus.gsm.equipGear(equipId, slot),
  purchaseEquip: (equipId: Parameters<typeof GameBus.gsm.purchaseEquip>[0], mode: 'forge' | 'buyout' = 'buyout') =>
    GameBus.gsm.purchaseEquip(equipId, mode),
  catchFish: (species: 'fish_bangus' | 'fish_tilapia' | 'fish_sugpo' = 'fish_bangus') =>
    GameBus.gsm.recordFishCatch(species),
  openBagTab: (tab: 'items' | 'recipes' | 'equips' | 'story' = 'equips') =>
    modals.open('bag_recipes', tab),
  openBlacksmithTab: (tab: 'upgrades' | 'equips' | 'buildings' = 'equips') =>
    modals.open('blacksmith', tab),
  setSlot: (slot: Parameters<typeof GameBus.gsm.setEquippedSlot>[0]) =>
    GameBus.gsm.setEquippedSlot(slot),
  startFishingDemo: () => {
    const ws = game.scene.getScene('WorldScene') as WorldScene | undefined;
    ws?.startFishingDemo?.();
  },
};

if (import.meta.env.DEV) {
  const qs = new URLSearchParams(window.location.search);
  const w = qs.get('weather');
  const z = qs.get('zone');
  const mg = qs.get('mg');
  const master = qs.get('master');
  if (w === 'rainy' || w === 'sunny') {
    GameBus.gsm.state.weather = w;
  }
  if (master && master in RECIPES) {
    GameBus.gsm.recordRecipeMastered(master as RecipeId);
  }
  if (z || mg || master) {
    const waitBoot = window.setInterval(() => {
      if (!game.scene.isActive('TitleScene')) return;
      window.clearInterval(waitBoot);
      if (z === 'farm' || z === 'plaza' || z === 'barrio' || z === 'forest' || z === 'river') {
        GameBus.gsm.setZone(z);
      }
      enterWorld();
      if (mg && mg in RECIPES) {
        window.setTimeout(() => modals.open('minigame', { recipeId: mg as RecipeId, onComplete: () => undefined }), 350);
      }
    }, 100);
  }
}
