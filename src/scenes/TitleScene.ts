import Phaser from 'phaser';
import { GameBus } from '../game/GameBus';

interface GlowEntry {
  img: Phaser.GameObjects.Image;
  baseAlpha: number;
  baseSize: number;
  phase: number;
}

interface RippleEntry {
  img: Phaser.GameObjects.Image;
  baseW: number;
  baseH: number;
  phase: number;
  speed: number;
}

interface SkyBird {
  img: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  flapSpeed: number;
  phase: number;
}

export class TitleScene extends Phaser.Scene {
  private animTime = 0;
  private steamTimer = 0.35;
  private birdTimer = 1.6;
  private glows: GlowEntry[] = [];
  private ripples: RippleEntry[] = [];
  private birds: SkyBird[] = [];

  constructor() {
    super('TitleScene');
  }

  create(): void {
    GameBus.activeSceneName = 'title';
    GameBus.setPrompt(null);
    GameBus.onServiceHud?.(null);
    GameBus.audio.playBgm('none');

    this.animTime = 0;
    this.steamTimer = 0.35;
    this.birdTimer = 1.6;
    this.glows = [];
    this.ripples = [];
    this.birds = [];

    const { width, height } = this.scale;
    const bg = this.add.image(width / 2, height / 2, 'title_bg');
    const coverScale = Math.max(width / bg.width, height / bg.height);
    bg.setScale(coverScale);

    // Coordinate helper mapping 960x540 painting coords onto cover-scaled screen space
    const mapPt = (px: number, py: number) => ({
      x: width / 2 + (px - bg.width / 2) * coverScale,
      y: height / 2 + (py - bg.height / 2) * coverScale,
    });

    // 1. Warm horizon sunset bloom (BlendModes.ADD, breathing gently over the bay sun)
    const sunPt = mapPt(641, 156);
    const sunGlow = this.add
      .image(sunPt.x, sunPt.y, 'fx_light_glow')
      .setDisplaySize(260 * coverScale, 260 * coverScale)
      .setTint(0xffcc70)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.14);
    this.glows.push({ img: sunGlow, baseAlpha: 0.14, baseSize: 260 * coverScale, phase: 0.2 });

    // 2. Ten flickering Karinderya paper lanterns (side eaves + front eaves)
    const lanternPts: Array<[number, number]> = [
      // Side eaves
      [178, 266],
      [198, 272],
      [220, 276],
      // Front eaves
      [344, 270],
      [370, 269],
      [394, 266],
      [418, 262],
      [442, 256],
      [464, 248],
      [488, 240],
    ];
    lanternPts.forEach(([lx, ly], idx) => {
      const pt = mapPt(lx, ly);
      const glow = this.add
        .image(pt.x, pt.y, 'fx_light_glow')
        .setDisplaySize(44 * coverScale, 44 * coverScale)
        .setTint(0xffc862)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.32);
      this.glows.push({
        img: glow,
        baseAlpha: 0.32,
        baseSize: 44 * coverScale,
        phase: idx * 0.85,
      });
    });

    // 3. Pulsing concentric bay ripples under both bangka outriggers & wooden dock
    const ripplePts: Array<[number, number, number, number, number]> = [
      [606, 232, 34, 10, 0.0],
      [748, 214, 28, 9, 1.4],
      [682, 258, 24, 8, 2.5],
      [728, 252, 22, 7, 3.8],
    ];
    for (const [rx, ry, rw, rh, ph] of ripplePts) {
      const pt = mapPt(rx, ry);
      const r = this.add
        .image(pt.x, pt.y, 'fx_water_ripple')
        .setDisplaySize(rw * coverScale, rh * coverScale)
        .setAlpha(0.45);
      this.ripples.push({
        img: r,
        baseW: rw * coverScale,
        baseH: rh * coverScale,
        phase: ph,
        speed: 1.05,
      });
    }

    // 4. Twelve twinkling golden sun-path pixel water glints across the bay
    for (let i = 0; i < 12; i++) {
      const gx = width * (0.56 + Math.random() * 0.2);
      const gy = height * (0.3 + Math.random() * 0.16);
      const glint = this.add.rectangle(
        Math.round(gx),
        Math.round(gy),
        Phaser.Math.Between(3, 7),
        2,
        0xfff2c2,
        0.25
      );
      this.tweens.add({
        targets: glint,
        alpha: { from: 0.1, to: 0.78 },
        scaleX: { from: 0.75, to: 1.35 },
        duration: Phaser.Math.Between(1200, 2600),
        delay: Phaser.Math.Between(0, 1200),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // 5. Crisp 2x2 pixel warm sunset motes drifting upward
    for (let i = 0; i < 20; i++) {
      const mote = this.add.rectangle(
        Phaser.Math.Between(24, width - 24),
        Phaser.Math.Between(24, height - 24),
        2,
        2,
        i % 3 === 0 ? 0xfff5c2 : 0xffd27a,
        0.52
      );
      this.tweens.add({
        targets: mote,
        y: mote.y - Phaser.Math.Between(26, 68),
        x: mote.x + Phaser.Math.Between(-20, 20),
        alpha: { from: 0.12, to: 0.82 },
        duration: Phaser.Math.Between(2600, 5200),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Store steam spawn points on scene instance via closure? Keep method helper on class:
    this.steamPoints = [
      mapPt(204, 298),
      mapPt(342, 314),
      mapPt(396, 306),
      mapPt(444, 298),
    ];
  }

  private steamPoints: Array<{ x: number; y: number }> = [];

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    this.animTime += dt;
    const { width, height } = this.scale;

    // Organic lantern & sunset bloom flicker
    for (let i = 0; i < this.glows.length; i++) {
      const g = this.glows[i];
      if (i === 0) {
        g.img.setAlpha(g.baseAlpha + Math.sin(this.animTime * 1.1) * 0.03);
      } else {
        const wave = Math.sin(this.animTime * 3.8 + g.phase) * 0.08 + Math.sin(this.animTime * 7.1 + g.phase * 1.7) * 0.03;
        g.img.setAlpha(Phaser.Math.Clamp(g.baseAlpha + wave, 0.2, 0.48));
        const sz = Math.round(g.baseSize * (0.95 + wave * 0.45));
        g.img.setDisplaySize(sz, sz);
      }
    }

    // Concentric boat & pier ripples
    for (const r of this.ripples) {
      const cycle = ((this.animTime * r.speed + r.phase) % (Math.PI * 2)) / (Math.PI * 2);
      const sc = 0.65 + cycle * 0.65;
      r.img.setDisplaySize(Math.round(r.baseW * sc), Math.round(r.baseH * sc));
      r.img.setAlpha(Math.sin(cycle * Math.PI) * 0.56);
    }

    // Rising Karinderya pot & ulam counter steam wisps
    this.steamTimer -= dt;
    if (this.steamTimer <= 0 && this.steamPoints.length > 0) {
      this.steamTimer = 0.65;
      const pt = this.steamPoints[Math.floor(Math.random() * this.steamPoints.length)];
      const wisp = this.add
        .image(pt.x + Phaser.Math.Between(-3, 3), pt.y, 'fx_steam')
        .setDisplaySize(10, 10)
        .setAlpha(0.55);
      this.tweens.add({
        targets: wisp,
        x: wisp.x + Phaser.Math.Between(-5, 6),
        y: pt.y - Phaser.Math.Between(24, 38),
        displayWidth: 18,
        displayHeight: 18,
        alpha: 0,
        duration: 1650,
        ease: 'Sine.Out',
        onComplete: () => wisp.destroy(),
      });
    }

    // Peaceful gliding sunset sky birds
    this.birdTimer -= dt;
    if (this.birdTimer <= 0 && this.birds.length < 3) {
      this.birdTimer = 5.0 + Math.random() * 3.0;
      const count = Math.random() < 0.48 ? 2 : 1;
      const fromLeft = Math.random() < 0.5;
      const baseY = height * (0.1 + Math.random() * 0.18);
      for (let i = 0; i < count; i++) {
        const bx = fromLeft ? -24 - i * 26 : width + 24 + i * 26;
        const by = baseY + i * 12;
        const vx = fromLeft ? 44 + Math.random() * 14 : -(44 + Math.random() * 14);
        const vy = -5 + Math.random() * 10;
        const img = this.add
          .image(bx, by, 'fx_bird_0')
          .setDisplaySize(12, 7)
          .setTint(0x5c3422)
          .setFlipX(!fromLeft)
          .setAlpha(0.85);
        this.birds.push({
          img,
          vx,
          vy,
          flapSpeed: 5.5 + Math.random() * 2.0,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }
    for (let i = this.birds.length - 1; i >= 0; i--) {
      const b = this.birds[i];
      b.img.x += b.vx * dt;
      b.img.y += b.vy * dt;
      const f = Math.floor(this.animTime * b.flapSpeed + b.phase) % 2;
      b.img.setTexture(f === 0 ? 'fx_bird_0' : 'fx_bird_1');
      if (b.img.x < -70 || b.img.x > width + 70) {
        b.img.destroy();
        this.birds.splice(i, 1);
      }
    }
  }
}
