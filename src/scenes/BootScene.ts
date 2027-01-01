import Phaser from 'phaser';
import {
  generateSeamlessTilesAndProps,
  preloadGeneratedAssets,
} from '../assets/PixelArtGenerator';
import { populateUiIconCache } from '../assets/UiIconCache';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload(): void {
    preloadGeneratedAssets(this);
  }

  create(): void {
    generateSeamlessTilesAndProps(this);
    populateUiIconCache(this);
    this.scene.start('TitleScene');
  }
}
