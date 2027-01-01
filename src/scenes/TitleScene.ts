import Phaser from 'phaser';
import { GameBus } from '../game/GameBus';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('TitleScene');
  }

  create(): void {
    GameBus.activeSceneName = 'title';
    GameBus.setPrompt(null);
    GameBus.onServiceHud?.(null);
    GameBus.audio.playBgm('none');

    const { width, height } = this.scale;
    const bg = this.add.image(width / 2, height / 2, 'title_bg');
    const scaleX = width / bg.width;
    const scaleY = height / bg.height;
    bg.setScale(Math.max(scaleX, scaleY));

    // Gentle living parallax breathing drift across the coastal sunset painting
    this.tweens.add({
      targets: bg,
      scaleX: bg.scaleX * 1.028,
      scaleY: bg.scaleY * 1.028,
      duration: 8200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Crisp 2x2 pixel warm sunset motes drifting upward
    for (let i = 0; i < 22; i++) {
      const mote = this.add.rectangle(
        Phaser.Math.Between(24, width - 24),
        Phaser.Math.Between(24, height - 24),
        2,
        2,
        i % 3 === 0 ? 0xfff5c2 : 0xffd27a,
        0.55
      );
      this.tweens.add({
        targets: mote,
        y: mote.y - Phaser.Math.Between(28, 74),
        x: mote.x + Phaser.Math.Between(-22, 22),
        alpha: { from: 0.12, to: 0.85 },
        duration: Phaser.Math.Between(2600, 5200),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Subtle twinkling pixel glints across the ocean bay horizon
    for (let i = 0; i < 8; i++) {
      const glint = this.add.rectangle(
        Phaser.Math.Between(Math.round(width * 0.45), Math.round(width * 0.82)),
        Phaser.Math.Between(Math.round(height * 0.36), Math.round(height * 0.54)),
        Phaser.Math.Between(3, 7),
        2,
        0xfff2c2,
        0.2
      );
      this.tweens.add({
        targets: glint,
        alpha: { from: 0.08, to: 0.72 },
        scaleX: { from: 0.7, to: 1.35 },
        duration: Phaser.Math.Between(1400, 2800),
        delay: Phaser.Math.Between(0, 1200),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }
}
