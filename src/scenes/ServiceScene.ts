import Phaser from 'phaser';
import { RECIPES } from '../data/recipes';
import { getMaxTables } from '../data/upgrades';
import {
  applyCharacterSeatedPose,
  applyCharacterWalkPose,
  type FacingDir,
  type SeatFacing,
} from '../game/CharacterAnim';
import { getActiveChefSheetKey } from '../game/ChefCustomization';
import { GameBus } from '../game/GameBus';
import type { MinigameResult, RecipeId, ServiceDishRecord } from '../types/game';

interface Waypoint {
  x: number;
  y: number;
}

interface SeatSlot {
  index: number;
  tableIndex: number;
  isInner: boolean;
  seatX: number;
  seatY: number;
  standX: number;
  standY: number;
  seatFacing: SeatFacing;
  dishX: number;
  dishY: number;
  waypointsIn: Waypoint[];
  occupiedBy: CustomerEntity | 'player' | null;
}

interface CustomerEntity {
  id: number;
  name: string;
  sheetKey: string;
  isStoryVip: boolean;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  bubbleGfx: Phaser.GameObjects.Graphics;
  dishIcon: Phaser.GameObjects.Image;
  tableDish?: Phaser.GameObjects.Image;
  tableDishShadow?: Phaser.GameObjects.Image;
  patienceBg: Phaser.GameObjects.Rectangle;
  patienceFill: Phaser.GameObjects.Rectangle;
  tagText: Phaser.GameObjects.Text;
  seat: SeatSlot;
  recipeId: RecipeId;
  state: 'walking_in' | 'waiting_order' | 'ordered' | 'eating' | 'leaving';
  waypoints: Waypoint[];
  facing: FacingDir;
  walkTimer: number;
  eatTimer: number;
  sparkleTimer: number;
  patience: number;
  maxPatience: number;
}

export class ServiceScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Image;
  private playerShadow!: Phaser.GameObjects.Image;
  private playerSheetKey = 'chef_sheet';
  private carriedDishIcon!: Phaser.GameObjects.Image;
  private interactPointer!: Phaser.GameObjects.Image;
  private facing: FacingDir = { x: 0, y: 1 };
  private walkAnimTimer = 0;
  private stepDustTimer = 0;
  private animTime = 0;
  private steamTimer = 0;
  private emberTimer = 0;
  private lanternGlows: Array<{ img: Phaser.GameObjects.Image; baseAlpha: number; baseSize: number; phase: number }> = [];
  private fireSprites: Array<{ img: Phaser.GameObjects.Image; fps: number }> = [];
  private dustMotes: Array<{ obj: Phaser.GameObjects.Rectangle; baseY: number; phase: number; speed: number }> = [];

  private seats: SeatSlot[] = [];
  private tableSolids: Phaser.Geom.Rectangle[] = [];
  private playerSeatedSeat: SeatSlot | null = null;
  private customers: CustomerEntity[] = [];
  private servedRecords: ServiceDishRecord[] = [];
  private guestsLost = 0;
  private totalWaveCount = 4;
  private spawnedCount = 0;
  private spawnTimer = 0;
  private customerSeq = 0;
  private menuSnapshot: RecipeId[] = [];

  private pendingOrder: { customer: CustomerEntity; recipeId: RecipeId } | null = null;
  private holdingPlate: { customer: CustomerEntity; recipeId: RecipeId; stars: 1 | 2 | 3 } | null = null;
  private cookingActive = false;
  private closingDone = false;

  private stovePos = { x: 256, y: 120 };
  private bellPos = { x: 368, y: 112 };
  private doorPos = { x: 240, y: 252 };

  private keys!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
    UP: Phaser.Input.Keyboard.Key;
    DOWN: Phaser.Input.Keyboard.Key;
    LEFT: Phaser.Input.Keyboard.Key;
    RIGHT: Phaser.Input.Keyboard.Key;
    E: Phaser.Input.Keyboard.Key;
    F: Phaser.Input.Keyboard.Key;
    SPACE: Phaser.Input.Keyboard.Key;
  };
  private activeAction: (() => void) | null = null;

  constructor() {
    super('ServiceScene');
  }

  create(): void {
    GameBus.activeSceneName = 'service';
    GameBus.audio.playBgm('kitchen');
    this.cameras.main.fadeIn(200, 32, 18, 10);
    this.cameras.main.setBounds(0, 0, 480, 270);
    this.cameras.main.setZoom(2);
    this.cameras.main.centerOn(240, 135);

    this.seats = [];
    this.tableSolids = [];
    this.playerSeatedSeat = null;
    this.customers = [];
    this.servedRecords = [];
    this.dustMotes = [];
    this.guestsLost = 0;
    this.spawnedCount = 0;
    this.pendingOrder = null;
    this.holdingPlate = null;
    this.cookingActive = false;
    this.closingDone = false;
    this.steamTimer = 0.2;
    this.emberTimer = 0.2;
    this.stepDustTimer = 0;
    this.fireSprites = [];
    this.lanternGlows = [];
    this.menuSnapshot = [...GameBus.gsm.state.activeMenu];
    this.totalWaveCount = GameBus.gsm.state.storyStage >= 3 ? 5 : 4;
    this.spawnTimer = 600;

    GameBus.onCloseServiceRequested = () => this.finishService();
    GameBus.onAutoCookRequested = () => this.startAutoCook();
    this.events.once('shutdown', () => {
      GameBus.onCloseServiceRequested = undefined;
      GameBus.onAutoCookRequested = undefined;
    });

    // Unified Painted Karinderya Interior (960x540 rendered at zoom = 2)
    this.add.image(0, 0, 'map_interior').setOrigin(0, 0).setDisplaySize(480, 270).setDepth(0);

    // Solid tabletop colliders so the Chef walks neatly around the 4 tables
    this.tableSolids = [
      new Phaser.Geom.Rectangle(114, 152, 46, 26),
      new Phaser.Geom.Rectangle(318, 152, 46, 26),
      new Phaser.Geom.Rectangle(114, 200, 46, 26),
      new Phaser.Geom.Rectangle(318, 200, 46, 26),
    ];

    // Warm animated additive hanging lamp halos, downward light cones, fairy lights & clay-stove hearth
    this.animTime = 0;
    const hangingLamps = [
      { x: 132, y: 50 },
      { x: 170, y: 44 },
      { x: 310, y: 44 },
      { x: 348, y: 50 },
    ];
    for (let i = 0; i < hangingLamps.length; i++) {
      const lp = hangingLamps[i];
      this.add
        .image(lp.x, lp.y + 38, 'fx_light_cone')
        .setDisplaySize(54, 84)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.09)
        .setDepth(295);
      const glow = this.add
        .image(lp.x, lp.y, 'fx_light_glow')
        .setDisplaySize(62, 62)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.34)
        .setDepth(299);
      this.lanternGlows.push({ img: glow, baseAlpha: 0.34, baseSize: 62, phase: i * 1.35 });
    }

    const fairyBulbs = [
      { x: 36, y: 24 }, { x: 62, y: 27 }, { x: 86, y: 29 }, { x: 112, y: 30 },
      { x: 148, y: 28 }, { x: 186, y: 26 }, { x: 294, y: 26 }, { x: 330, y: 28 },
      { x: 366, y: 30 }, { x: 392, y: 29 }, { x: 418, y: 27 }, { x: 442, y: 24 },
    ];
    for (let i = 0; i < fairyBulbs.length; i++) {
      const fb = fairyBulbs[i];
      const glow = this.add
        .image(fb.x, fb.y, 'fx_light_glow')
        .setDisplaySize(20, 20)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.24)
        .setDepth(298);
      this.lanternGlows.push({ img: glow, baseAlpha: 0.24, baseSize: 20, phase: i * 0.72 + 0.4 });
    }

    // Clay stove hearth additive glow
    const hearthGlow = this.add
      .image(263, 122, 'fx_light_glow')
      .setDisplaySize(76, 76)
      .setTint(0xff7d32)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.42)
      .setDepth(299);
    this.lanternGlows.push({ img: hearthGlow, baseAlpha: 0.42, baseSize: 76, phase: 2.1 });

    // Live 4-frame animated clay stove flames
    const mainFire = this.add
      .image(263, 130, 'fx_fire_0')
      .setOrigin(0.5, 1)
      .setDisplaySize(18, 15)
      .setDepth(126);
    const simmerFire = this.add
      .image(236, 104, 'fx_fire_0')
      .setOrigin(0.5, 1)
      .setDisplaySize(12, 8)
      .setDepth(104);
    this.fireSprites.push({ img: mainFire, fps: 9.5 }, { img: simmerFire, fps: 8 });

    // Warm cozy dust motes near lanterns (2x2 pixel specks)
    for (let i = 0; i < 12; i++) {
      const mx = Phaser.Math.Between(60, 420);
      const my = Phaser.Math.Between(42, 160);
      const rect = this.add.rectangle(mx, my, 2, 2, 0xffeeb0, 0.35).setDepth(298);
      this.dustMotes.push({
        obj: rect,
        baseY: my,
        phase: Math.random() * Math.PI * 2,
        speed: 0.9 + Math.random() * 0.8,
      });
    }

    this.add.rectangle(240, 135, 480, 270, 0x3b1f0f, 0.05).setDepth(300);

    // Diegetic golden chevron pointer
    this.interactPointer = this.add
      .image(240, 100, 'fx_pointer')
      .setDisplaySize(10, 10)
      .setDepth(600)
      .setVisible(false);

    // Pixel-verified 8 stool seats across the 4 painted tables (2 stools per unlocked table)
    const maxTables = getMaxTables(GameBus.gsm.state.upgrades.eatery_coop);
    const allSeats: SeatSlot[] = [
      // Table 0 (Top-Left)
      {
        index: 0, tableIndex: 0, isInner: true,
        seatX: 174, seatY: 176, standX: 192, standY: 184, seatFacing: 'left',
        dishX: 150, dishY: 164,
        waypointsIn: [{ x: 240, y: 188 }, { x: 188, y: 188 }],
        occupiedBy: null,
      },
      {
        index: 1, tableIndex: 0, isInner: false,
        seatX: 100, seatY: 176, standX: 84, standY: 184, seatFacing: 'right',
        dishX: 124, dishY: 164,
        waypointsIn: [{ x: 240, y: 146 }, { x: 96, y: 146 }],
        occupiedBy: null,
      },
      // Table 1 (Top-Right)
      {
        index: 2, tableIndex: 1, isInner: true,
        seatX: 305, seatY: 176, standX: 288, standY: 184, seatFacing: 'right',
        dishX: 329, dishY: 164,
        waypointsIn: [{ x: 240, y: 188 }, { x: 292, y: 188 }],
        occupiedBy: null,
      },
      {
        index: 3, tableIndex: 1, isInner: false,
        seatX: 379, seatY: 176, standX: 396, standY: 184, seatFacing: 'left',
        dishX: 355, dishY: 164,
        waypointsIn: [{ x: 240, y: 146 }, { x: 384, y: 146 }],
        occupiedBy: null,
      },
      // Table 2 (Bottom-Left)
      {
        index: 4, tableIndex: 2, isInner: true,
        seatX: 174, seatY: 224, standX: 192, standY: 230, seatFacing: 'left',
        dishX: 150, dishY: 211,
        waypointsIn: [{ x: 240, y: 234 }, { x: 188, y: 234 }],
        occupiedBy: null,
      },
      {
        index: 5, tableIndex: 2, isInner: false,
        seatX: 100, seatY: 224, standX: 84, standY: 230, seatFacing: 'right',
        dishX: 124, dishY: 211,
        waypointsIn: [{ x: 240, y: 190 }, { x: 96, y: 190 }],
        occupiedBy: null,
      },
      // Table 3 (Bottom-Right)
      {
        index: 6, tableIndex: 3, isInner: true,
        seatX: 305, seatY: 224, standX: 288, standY: 230, seatFacing: 'right',
        dishX: 329, dishY: 211,
        waypointsIn: [{ x: 240, y: 234 }, { x: 292, y: 234 }],
        occupiedBy: null,
      },
      {
        index: 7, tableIndex: 3, isInner: false,
        seatX: 379, seatY: 224, standX: 396, standY: 230, seatFacing: 'left',
        dishX: 355, dishY: 211,
        waypointsIn: [{ x: 240, y: 190 }, { x: 384, y: 190 }],
        occupiedBy: null,
      },
    ];
    this.seats = allSeats.filter((s) => s.tableIndex < maxTables);

    // Player Chef
    this.playerSheetKey = getActiveChefSheetKey(this);
    this.playerShadow = this.add.image(240, 165, 'fx_shadow').setDisplaySize(24, 8);
    this.player = this.add.image(240, 162, this.playerSheetKey, 0).setOrigin(0.5, 0.85).setDisplaySize(44, 44);
    this.carriedDishIcon = this.add.image(240, 122, 'dish_chicken_adobo').setDisplaySize(22, 22).setVisible(false).setDepth(500);

    const kb = this.input.keyboard!;
    this.keys = {
      W: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      A: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      S: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      D: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      UP: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      DOWN: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      LEFT: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      RIGHT: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      E: kb.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      F: kb.addKey(Phaser.Input.Keyboard.KeyCodes.F),
      SPACE: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
    };

    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (GameBus.modalOpen || this.cookingActive || this.closingDone) return;
      if (Math.hypot(ptr.worldX - this.player.x, ptr.worldY - this.player.y) < 90) {
        this.tryInteract();
      }
    });

    this.updateServiceHud();
  }

  private spawnSteamWisp(x: number, y: number): void {
    const wisp = this.add
      .image(x + Phaser.Math.Between(-5, 5), y, 'fx_steam')
      .setDisplaySize(8, 8)
      .setAlpha(0.52)
      .setDepth(210);
    this.tweens.add({
      targets: wisp,
      y: y - Phaser.Math.Between(16, 26),
      x: wisp.x + Phaser.Math.Between(-4, 4),
      scaleX: 1.5,
      scaleY: 1.5,
      alpha: 0,
      duration: Phaser.Math.Between(1200, 1750),
      ease: 'Sine.easeOut',
      onComplete: () => wisp.destroy(),
    });
  }

  private spawnEmber(x: number, y: number): void {
    const spark = this.add
      .rectangle(x + Phaser.Math.Between(-6, 6), y, 2, 2, Math.random() < 0.5 ? 0xffb84d : 0xff6f2f, 0.9)
      .setDepth(215);
    this.tweens.add({
      targets: spark,
      y: y - Phaser.Math.Between(8, 16),
      x: spark.x + Phaser.Math.Between(-4, 4),
      alpha: 0,
      duration: Phaser.Math.Between(500, 850),
      onComplete: () => spark.destroy(),
    });
  }

  private spawnBurst(x: number, y: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const dist = Phaser.Math.Between(10, 24);
      const px = this.add.rectangle(x, y, 2, 2, color, 1).setDepth(900);
      this.tweens.add({
        targets: px,
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist - 6,
        alpha: 0,
        duration: 420,
        onComplete: () => px.destroy(),
      });
    }
  }

  private drawSpeechCloud(gfx: Phaser.GameObjects.Graphics, isVip: boolean): void {
    gfx.clear();
    const border = isVip ? 0xc98a22 : 0x3b2214;
    // 2px warm drop shadow
    gfx.fillStyle(0x211109, 0.38);
    gfx.fillRect(-13, -11, 28, 25);
    gfx.fillRect(-12, -12, 26, 27);
    // Stepped pixel border
    gfx.fillStyle(border, 1);
    gfx.fillRect(-14, -12, 28, 23);
    gfx.fillRect(-13, -13, 26, 25);
    // Inner parchment face
    gfx.fillStyle(0xf6ebd6, 0.99);
    gfx.fillRect(-12, -11, 24, 21);
    // Subtle inner shade strip at bottom
    gfx.fillStyle(0xe8d5b3, 1);
    gfx.fillRect(-12, 8, 24, 2);
    // VIP golden corner rivets
    if (isVip) {
      gfx.fillStyle(0xffe17d, 1);
      gfx.fillRect(-11, -10, 2, 2);
      gfx.fillRect(9, -10, 2, 2);
      gfx.fillRect(-11, 7, 2, 2);
      gfx.fillRect(9, 7, 2, 2);
    }
    // Stepped pixel tail pointer
    gfx.fillStyle(border, 1);
    gfx.fillRect(-4, 12, 8, 2);
    gfx.fillRect(-2, 14, 4, 2);
    gfx.fillRect(-1, 16, 2, 1);
    gfx.fillStyle(0xe8d5b3, 1);
    gfx.fillRect(-2, 11, 4, 2);
    gfx.fillRect(-1, 13, 2, 2);
  }

  private standPlayerUp(): void {
    if (!this.playerSeatedSeat) return;
    const seat = this.playerSeatedSeat;
    if (seat.occupiedBy === 'player') seat.occupiedBy = null;
    this.player.setPosition(seat.standX, seat.standY);
    this.playerSeatedSeat = null;
    this.facing = { x: 0, y: 1 };
    GameBus.audio.play('click');
  }

  private movePlayerWithCollisions(dx: number, dy: number): void {
    const half = 6;
    const blocked = (rect: Phaser.Geom.Rectangle) =>
      this.tableSolids.some((r) => Phaser.Geom.Intersects.RectangleToRectangle(rect, r));

    const nx = Phaser.Math.Clamp(this.player.x + dx, 40, 440);
    if (!blocked(new Phaser.Geom.Rectangle(nx - half, this.player.y - 6, half * 2, 10))) {
      this.player.x = nx;
    }
    const ny = Phaser.Math.Clamp(this.player.y + dy, 140, 244);
    if (!blocked(new Phaser.Geom.Rectangle(this.player.x - half, ny - 6, half * 2, 10))) {
      this.player.y = ny;
    }
  }

  private findOpenSeat(): SeatSlot | undefined {
    const open = this.seats.filter((s) => !s.occupiedBy);
    // Prefer inner aisle stools first so early guests sit prominently along the center aisle
    return open.find((s) => s.isInner) ?? open[0];
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    this.animTime += dt;
    if (this.closingDone) return;

    for (let i = 0; i < this.lanternGlows.length; i++) {
      const lg = this.lanternGlows[i];
      const flicker = Math.sin(this.animTime * 4.2 + lg.phase) * 0.22 + Math.sin(this.animTime * 9.7 + lg.phase * 1.7) * 0.08;
      lg.img.setAlpha(Math.max(0.08, lg.baseAlpha + flicker * lg.baseAlpha));
      const sz = Math.round(lg.baseSize * (1 + flicker * 0.06));
      lg.img.setDisplaySize(sz, sz);
    }
    for (let i = 0; i < this.fireSprites.length; i++) {
      const fs = this.fireSprites[i];
      const frameIdx = Math.floor(this.animTime * fs.fps + i * 2) % 4;
      fs.img.setTexture(`fx_fire_${frameIdx}`);
    }
    for (const m of this.dustMotes) {
      m.obj.y = m.baseY + Math.sin(this.animTime * m.speed + m.phase) * 5;
      m.obj.setAlpha(0.2 + (Math.sin(this.animTime * m.speed * 1.3 + m.phase) + 1) * 0.22);
    }

    this.steamTimer -= dt;
    if (this.steamTimer <= 0) {
      this.steamTimer = 0.44;
      const emitters = [
        { x: 122, y: 95 },
        { x: 152, y: 95 },
        { x: 182, y: 95 },
        { x: 263, y: 84 },
      ];
      const pick = emitters[Math.floor(Math.random() * emitters.length)];
      this.spawnSteamWisp(pick.x, pick.y);
    }
    this.emberTimer -= dt;
    if (this.emberTimer <= 0) {
      this.emberTimer = 0.32;
      this.spawnEmber(263, 122);
    }

    if (GameBus.clearInputFlag) {
      GameBus.clearInputFlag = false;
      this.input.keyboard?.resetKeys();
    }

    if (GameBus.modalOpen || this.cookingActive) {
      GameBus.setPrompt(null);
      this.interactPointer.setVisible(false);
      return;
    }

    // Spawn customers into unoccupied stools (preferring inner aisle seats first)
    if (this.spawnedCount < this.totalWaveCount) {
      this.spawnTimer -= delta;
      const openSeat = this.findOpenSeat();
      if (this.spawnTimer <= 0 && openSeat) {
        this.spawnCustomer(openSeat);
        this.spawnTimer = 2600;
      }
    }

    // Player input
    let mx = GameBus.mobile.moveX;
    let my = GameBus.mobile.moveY;
    if (this.keys.A.isDown || this.keys.LEFT.isDown) mx -= 1;
    if (this.keys.D.isDown || this.keys.RIGHT.isDown) mx += 1;
    if (this.keys.W.isDown || this.keys.UP.isDown) my -= 1;
    if (this.keys.S.isDown || this.keys.DOWN.isDown) my += 1;
    const len = Math.hypot(mx, my);
    const moving = len > 0.1;

    if (this.playerSeatedSeat && moving) {
      this.standPlayerUp();
    }

    if (this.playerSeatedSeat) {
      const seat = this.playerSeatedSeat;
      this.player.setPosition(seat.seatX, seat.seatY).setDepth(seat.seatY);
      this.playerShadow.setPosition(seat.seatX, seat.seatY + 3).setDepth(seat.seatY - 1);
      applyCharacterSeatedPose({
        sprite: this.player,
        shadow: this.playerShadow,
        sheetKey: this.playerSheetKey,
        seatFacing: seat.seatFacing,
        animTime: this.animTime,
      });
    } else {
      if (moving) {
        mx /= Math.max(1, len);
        my /= Math.max(1, len);
        this.facing = Math.abs(mx) >= Math.abs(my) ? { x: Math.sign(mx), y: 0 } : { x: 0, y: Math.sign(my) };
        this.walkAnimTimer += dt;
        this.stepDustTimer -= dt;
        if (this.stepDustTimer <= 0) {
          this.stepDustTimer = 0.24;
          const puff = this.add
            .rectangle(this.player.x + Phaser.Math.Between(-3, 3), this.player.y + 1, 2, 2, 0xd9b382, 0.45)
            .setDepth(this.player.y - 2);
          this.tweens.add({
            targets: puff,
            x: puff.x + Phaser.Math.Between(-4, 4),
            y: puff.y - Phaser.Math.Between(3, 6),
            alpha: 0,
            duration: 360,
            onComplete: () => puff.destroy(),
          });
        }
      } else {
        this.walkAnimTimer = 0;
        this.stepDustTimer = 0.08;
      }

      this.movePlayerWithCollisions(mx * 116 * dt, my * 116 * dt);
      this.playerShadow.setPosition(this.player.x, this.player.y + 3).setDepth(this.player.y - 1);
      this.player.setDepth(this.player.y);

      applyCharacterWalkPose({
        sprite: this.player,
        shadow: this.playerShadow,
        sheetKey: this.playerSheetKey,
        facing: this.facing,
        moving,
        walkTimer: this.walkAnimTimer,
        animTime: this.animTime,
      });
    }

    if (this.holdingPlate) {
      const plateBob = Math.sin(this.animTime * 8) * 1.5;
      this.carriedDishIcon
        .setTexture(`dish_${this.holdingPlate.recipeId}`)
        .setPosition(this.player.x, this.player.y - 40 + plateBob)
        .setVisible(true);
    } else {
      this.carriedDishIcon.setVisible(false);
    }

    // Update Customers (full 4-dir walk -> seated side-profile -> eating dish on table -> walk out!)
    for (let i = this.customers.length - 1; i >= 0; i--) {
      const c = this.customers[i];
      if (c.state === 'walking_in') {
        const nextPt = c.waypoints[0] ?? { x: c.seat.seatX, y: c.seat.seatY };
        const dx = nextPt.x - c.sprite.x;
        const dy = nextPt.y - c.sprite.y;
        const d = Math.hypot(dx, dy);
        if (d < 4) {
          if (c.waypoints.length > 0) {
            c.waypoints.shift();
          } else {
            c.sprite.setPosition(c.seat.seatX, c.seat.seatY);
            c.state = 'waiting_order';
            c.bubbleGfx.setVisible(true);
            c.dishIcon.setVisible(true);
            c.patienceBg.setVisible(true);
            c.patienceFill.setVisible(true);
          }
        } else {
          const step = 64 * dt;
          c.sprite.x += (dx / d) * Math.min(d, step);
          c.sprite.y += (dy / d) * Math.min(d, step);
          c.facing = Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
          c.walkTimer += dt;
        }
        applyCharacterWalkPose({
          sprite: c.sprite,
          shadow: c.shadow,
          sheetKey: c.sheetKey,
          facing: c.facing,
          moving: true,
          walkTimer: c.walkTimer,
          animTime: this.animTime,
          phase: c.id,
        });
      } else if (c.state === 'waiting_order' || c.state === 'ordered') {
        c.patience -= (c.isStoryVip ? 1.7 : 2.3) * dt;
        const ratio = Math.max(0, c.patience / c.maxPatience);
        c.patienceFill.setDisplaySize(24 * ratio, 3);
        c.patienceFill.setFillStyle(ratio > 0.45 ? 0x5ea352 : ratio > 0.2 ? 0xdba02e : 0xc94a3d);

        applyCharacterSeatedPose({
          sprite: c.sprite,
          shadow: c.shadow,
          sheetKey: c.sheetKey,
          seatFacing: c.seat.seatFacing,
          animTime: this.animTime,
          phase: c.id,
          eating: false,
        });

        if (c.patience <= 0) {
          this.guestsLost += 1;
          GameBus.toast(`${c.name} left waiting.`);
          if (this.pendingOrder?.customer === c) this.pendingOrder = null;
          if (this.holdingPlate?.customer === c) this.holdingPlate = null;
          this.beginCustomerLeave(c);
        }
      } else if (c.state === 'eating') {
        c.eatTimer -= dt;
        c.sparkleTimer -= dt;
        if (c.sparkleTimer <= 0) {
          c.sparkleTimer = 0.55;
          if (Math.random() < 0.45) {
            this.spawnSteamWisp(c.seat.dishX, c.seat.dishY - 8);
          } else {
            const sp = this.add
              .image(c.seat.dishX + Phaser.Math.Between(-5, 5), c.seat.dishY - 8, 'fx_sparkle')
              .setDisplaySize(6, 6)
              .setTint(0xffe58c)
              .setDepth(c.seat.dishY + 20);
            this.tweens.add({ targets: sp, y: sp.y - 10, alpha: 0, duration: 540, onComplete: () => sp.destroy() });
          }
        }

        applyCharacterSeatedPose({
          sprite: c.sprite,
          shadow: c.shadow,
          sheetKey: c.sheetKey,
          seatFacing: c.seat.seatFacing,
          animTime: this.animTime,
          phase: c.id,
          eating: true,
        });

        if (c.eatTimer <= 0) {
          c.tableDishShadow?.destroy();
          c.tableDishShadow = undefined;
          c.tableDish?.destroy();
          c.tableDish = undefined;
          this.beginCustomerLeave(c);
        }
      } else if (c.state === 'leaving') {
        const nextPt = c.waypoints[0] ?? { x: this.doorPos.x, y: this.doorPos.y + 12 };
        const dx = nextPt.x - c.sprite.x;
        const dy = nextPt.y - c.sprite.y;
        const d = Math.hypot(dx, dy);
        if (d < 5) {
          if (c.waypoints.length > 0) {
            c.waypoints.shift();
          } else {
            c.tableDishShadow?.destroy();
            c.tableDish?.destroy();
            c.sprite.destroy();
            c.shadow.destroy();
            c.bubbleGfx.destroy();
            c.dishIcon.destroy();
            c.patienceBg.destroy();
            c.patienceFill.destroy();
            c.tagText.destroy();
            this.customers.splice(i, 1);
            continue;
          }
        } else {
          const step = 72 * dt;
          c.sprite.x += (dx / d) * Math.min(d, step);
          c.sprite.y += (dy / d) * Math.min(d, step);
          c.facing = Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
          c.walkTimer += dt;
        }
        applyCharacterWalkPose({
          sprite: c.sprite,
          shadow: c.shadow,
          sheetKey: c.sheetKey,
          facing: c.facing,
          moving: true,
          walkTimer: c.walkTimer,
          animTime: this.animTime,
          phase: c.id,
        });
      }

      const bob = Math.sin(this.animTime * 3.5 + c.id) * 1.2;
      c.sprite.setDepth(c.sprite.y);
      c.shadow.setPosition(c.sprite.x, c.sprite.y + 3).setDepth(c.sprite.y - 1);
      c.bubbleGfx.setPosition(c.sprite.x, c.sprite.y - 57 + bob).setDepth(c.sprite.y + 40);
      c.dishIcon.setPosition(c.sprite.x, c.sprite.y - 58 + bob).setDepth(c.sprite.y + 41);
      c.patienceBg.setPosition(c.sprite.x, c.sprite.y - 38).setDepth(c.sprite.y + 40);
      c.patienceFill.setPosition(c.sprite.x - 12, c.sprite.y - 38).setDepth(c.sprite.y + 41);
      c.tagText.setPosition(c.sprite.x, c.sprite.y - 75 + bob).setDepth(c.sprite.y + 42);
    }

    if (this.spawnedCount >= this.totalWaveCount && this.customers.length === 0) {
      this.finishService();
      return;
    }

    this.updatePrompt();

    const wantAct =
      Phaser.Input.Keyboard.JustDown(this.keys.E) ||
      Phaser.Input.Keyboard.JustDown(this.keys.SPACE) ||
      GameBus.mobile.interactPressed ||
      GameBus.mobile.usePressed;
    GameBus.mobile.interactPressed = false;
    GameBus.mobile.usePressed = false;
    if (wantAct) this.tryInteract();
    if (Phaser.Input.Keyboard.JustDown(this.keys.F)) {
      this.startAutoCook();
    }
  }

  private beginCustomerLeave(c: CustomerEntity): void {
    c.state = 'leaving';
    if (c.seat.occupiedBy === c) c.seat.occupiedBy = null;
    c.waypoints = [...c.seat.waypointsIn].reverse();
    c.bubbleGfx.setVisible(false);
    c.dishIcon.setVisible(false);
    c.patienceBg.setVisible(false);
    c.patienceFill.setVisible(false);
    c.tagText.setVisible(false);
  }

  private spawnCustomer(seat: SeatSlot): void {
    this.customerSeq += 1;
    this.spawnedCount += 1;

    const cookable = this.menuSnapshot.filter((id) => GameBus.gsm.canCookDish(id));
    if (cookable.length === 0) {
      if (this.customers.length === 0) {
        GameBus.toast('All ingredients sold out for tonight — closing service.');
        this.finishService();
      }
      return;
    }

    const guestRotation = [
      { name: 'Hungry Neighbor', sheetKey: 'npc_man_sheet' },
      { name: 'Town Regular', sheetKey: 'npc_woman_sheet' },
      { name: 'Jeepney Driver', sheetKey: 'npc_driver_sheet' },
      { name: 'Coastal Fisherman', sheetKey: 'npc_fisherman_sheet' },
      { name: 'Barrio Student', sheetKey: 'npc_student_sheet' },
    ];
    const pickedGuest = guestRotation[(this.customerSeq - 1) % guestRotation.length];
    let name = pickedGuest.name;
    let sheetKey = pickedGuest.sheetKey;
    let isStoryVip = false;
    let recipeId = cookable[Math.floor(Math.random() * cookable.length)];

    if (GameBus.gsm.state.storyStage === 2 && this.spawnedCount === 2 && !GameBus.gsm.state.stats.criticServedTwoStar) {
      name = 'Food Critic';
      sheetKey = 'npc_critic_sheet';
      isStoryVip = true;
    } else if (GameBus.gsm.state.storyStage === 3 && this.spawnedCount === 2 && !GameBus.gsm.state.stats.mayorFiestaServed) {
      name = 'Town Mayor';
      sheetKey = 'npc_mayor_sheet';
      isStoryVip = true;
      const vipPick = cookable.find((id) => id === 'halo_halo' || id === 'lechon_kawali');
      if (vipPick) recipeId = vipPick;
    }

    const sx = this.doorPos.x;
    const sy = this.doorPos.y;
    const shadow = this.add.image(sx, sy + 3, 'fx_shadow').setDisplaySize(24, 8);
    const sprite = this.add.image(sx, sy, sheetKey, 4).setOrigin(0.5, 0.85).setDisplaySize(44, 44);
    const bubbleGfx = this.add.graphics().setVisible(false);
    this.drawSpeechCloud(bubbleGfx, isStoryVip);
    const dishIcon = this.add.image(sx, sy - 58, `dish_${recipeId}`).setDisplaySize(19, 19).setVisible(false);
    const patienceBg = this.add.rectangle(sx, sy - 38, 26, 5, 0x26150c).setStrokeStyle(1, 0x5c3720).setVisible(false);
    const patienceFill = this.add.rectangle(sx - 12, sy - 38, 24, 3, 0x5ea352).setOrigin(0, 0.5).setVisible(false);
    const tagText = this.add
      .text(sx, sy - 75, isStoryVip ? `★ ${name}` : '', {
        fontFamily: 'Pixelify Sans, sans-serif',
        fontSize: '8px',
        color: '#ffe89c',
        stroke: '#26140c',
        strokeThickness: 3,
        resolution: 2,
      })
      .setOrigin(0.5, 1)
      .setVisible(isStoryVip);

    const cust: CustomerEntity = {
      id: this.customerSeq,
      name,
      sheetKey,
      isStoryVip,
      sprite,
      shadow,
      bubbleGfx,
      dishIcon,
      patienceBg,
      patienceFill,
      tagText,
      seat,
      recipeId,
      state: 'walking_in',
      waypoints: [...seat.waypointsIn],
      facing: { x: 0, y: -1 },
      walkTimer: 0,
      eatTimer: 0,
      sparkleTimer: 0,
      patience: 100,
      maxPatience: 100,
    };
    seat.occupiedBy = cust;
    this.customers.push(cust);
    GameBus.audio.play('ding');
    this.updateServiceHud();
  }

  private updatePrompt(): void {
    let promptText: string | null = null;
    let action: (() => void) | null = null;
    let pointerTarget: { x: number; y: number } | null = null;

    if (this.playerSeatedSeat) {
      this.interactPointer.setVisible(false);
      this.activeAction = () => this.standPlayerUp();
      GameBus.setPrompt({ key: 'E', text: 'Stand up' });
      return;
    }

    if (this.holdingPlate) {
      const target = this.holdingPlate.customer;
      pointerTarget = { x: target.sprite.x, y: target.sprite.y - 78 };
      if (Math.hypot(this.player.x - target.sprite.x, this.player.y - target.sprite.y) < 58) {
        promptText = `Serve ${RECIPES[this.holdingPlate.recipeId].name} (${this.holdingPlate.stars}★)`;
        action = () => this.deliverPlate(target);
      }
    }

    if (!action && this.pendingOrder && !this.holdingPlate) {
      pointerTarget = { x: this.stovePos.x + 8, y: this.stovePos.y - 30 };
      if (Math.hypot(this.player.x - this.stovePos.x, this.player.y - (this.stovePos.y + 34)) < 60) {
        const rid = this.pendingOrder.recipeId;
        promptText = GameBus.gsm.canAutoCook(rid)
          ? `Cook ${RECIPES[rid].name} (3★) · [F] Auto-Cook (2★)`
          : `Cook ${RECIPES[rid].name}`;
        action = () => this.startCookingMinigame();
      }
    }

    if (!action && !this.pendingOrder && !this.holdingPlate) {
      for (const c of this.customers) {
        if (c.state === 'waiting_order' && Math.hypot(this.player.x - c.sprite.x, this.player.y - c.sprite.y) < 58) {
          promptText = `Take order: ${RECIPES[c.recipeId].name}`;
          pointerTarget = { x: c.sprite.x, y: c.sprite.y - 78 };
          action = () => {
            c.state = 'ordered';
            this.pendingOrder = { customer: c, recipeId: c.recipeId };
            GameBus.audio.play('click');
            GameBus.toast(`Order taken — cook at the stove (E for 3★, or F to Auto-Cook 2★ if mastered).`);
            this.updateServiceHud();
          };
          break;
        }
      }
    }

    if (!action && Math.hypot(this.player.x - this.bellPos.x, this.player.y - (this.bellPos.y + 34)) < 52) {
      promptText = 'Ring bell and close eatery';
      pointerTarget = { x: this.bellPos.x + 6, y: this.bellPos.y - 16 };
      action = () => this.finishService();
    }

    // Optional stool sitting when hands are empty and near an open wooden stool
    if (!action && !this.pendingOrder && !this.holdingPlate) {
      let bestSeat: SeatSlot | null = null;
      let bestD = 30;
      for (const s of this.seats) {
        if (s.occupiedBy) continue;
        const d = Math.hypot(this.player.x - s.seatX, this.player.y - s.seatY);
        if (d < bestD) {
          bestD = d;
          bestSeat = s;
        }
      }
      if (bestSeat) {
        const chosen = bestSeat;
        promptText = 'Sit on stool';
        pointerTarget = { x: chosen.seatX, y: chosen.seatY - 16 };
        action = () => {
          chosen.occupiedBy = 'player';
          this.playerSeatedSeat = chosen;
          GameBus.audio.play('click');
        };
      }
    }

    if (pointerTarget) {
      this.interactPointer
        .setPosition(pointerTarget.x, pointerTarget.y + Math.sin(this.animTime * 6) * 2.5)
        .setVisible(true);
    } else {
      this.interactPointer.setVisible(false);
    }

    this.activeAction = action;
    GameBus.setPrompt(promptText ? { key: 'E', text: promptText } : null);
  }

  private tryInteract(): void {
    this.activeAction?.();
  }

  private startAutoCook(): void {
    if (this.cookingActive || this.closingDone || !this.pendingOrder || this.holdingPlate) return;
    const { customer, recipeId } = this.pendingOrder;
    if (!GameBus.gsm.canAutoCook(recipeId)) {
      GameBus.toast('Master this dish at 3★ manually first to unlock Auto-Cook (2★).');
      return;
    }
    if (!GameBus.gsm.canCookDish(recipeId)) {
      GameBus.toast(`Out of ingredients for ${RECIPES[recipeId].name}.`);
      this.pendingOrder = null;
      this.updateServiceHud();
      return;
    }

    const autoStars = GameBus.gsm.getAutoCookStars();
    GameBus.gsm.consumeDishIngredients(recipeId);
    this.cookingActive = true;
    GameBus.audio.play('sizzle');
    this.spawnSteamWisp(this.stovePos.x, this.stovePos.y - 18);
    this.spawnSteamWisp(this.stovePos.x + 12, this.stovePos.y - 14);
    this.spawnBurst(this.stovePos.x + 6, this.stovePos.y - 14, 0xf2c96d, 8);
    const label = this.add
      .text(this.stovePos.x + 6, this.stovePos.y - 34, `Auto-Cooking ${autoStars}★...`, {
        fontFamily: 'Pixelify Sans, sans-serif',
        fontSize: '9px',
        color: '#ffe588',
        stroke: '#26140c',
        strokeThickness: 3,
        resolution: 2,
      })
      .setOrigin(0.5, 1)
      .setDepth(1000);
    this.tweens.add({ targets: label, y: label.y - 16, alpha: 0, duration: 900, onComplete: () => label.destroy() });

    this.time.delayedCall(900, () => {
      if (this.closingDone) return;
      this.cookingActive = false;
      this.pendingOrder = null;
      this.holdingPlate = { customer, recipeId, stars: autoStars };
      GameBus.audio.play('ding');
      GameBus.toast(`Auto-cooked ${RECIPES[recipeId].name} (${autoStars}★ Satisfactory) — cook manually for 3★!`);
      this.updateServiceHud();
    });
  }

  private startCookingMinigame(): void {
    if (!this.pendingOrder || this.cookingActive) return;
    const { customer, recipeId } = this.pendingOrder;
    if (!GameBus.gsm.canCookDish(recipeId)) {
      GameBus.toast(`Out of ingredients for ${RECIPES[recipeId].name}.`);
      this.pendingOrder = null;
      this.updateServiceHud();
      return;
    }

    GameBus.gsm.consumeDishIngredients(recipeId);
    this.cookingActive = true;
    GameBus.audio.play('sizzle');

    GameBus.onOpenModal?.('minigame', {
      recipeId,
      onComplete: (result: MinigameResult) => {
        this.cookingActive = false;
        this.pendingOrder = null;
        this.holdingPlate = { customer, recipeId, stars: result.stars };
        GameBus.audio.play('ding');
        GameBus.toast(`${RECIPES[recipeId].name} (${result.stars}★) ready to serve.`);
        this.updateServiceHud();
      },
    });
  }

  private deliverPlate(customer: CustomerEntity): void {
    if (!this.holdingPlate) return;
    const { recipeId, stars } = this.holdingPlate;
    this.holdingPlate = null;
    const record = GameBus.gsm.recordDishServed(recipeId, stars, customer.name);
    this.servedRecords.push(record);

    // Place the freshly cooked dish directly on the painted wooden tabletop with contact shadow!
    customer.tableDishShadow?.destroy();
    customer.tableDish?.destroy();
    customer.tableDishShadow = this.add
      .image(customer.seat.dishX, customer.seat.dishY + 6, 'fx_shadow')
      .setDisplaySize(18, 6)
      .setAlpha(0.48)
      .setDepth(customer.seat.dishY + 23);
    customer.tableDish = this.add
      .image(customer.seat.dishX, customer.seat.dishY, `dish_${recipeId}`)
      .setDisplaySize(18, 18)
      .setDepth(customer.seat.dishY + 25);

    // Customer enjoys their meal seated using animated eating pose (frames 14<->15) for 2.2s
    customer.state = 'eating';
    customer.eatTimer = 2.2;
    customer.sparkleTimer = 0.25;
    customer.bubbleGfx.setVisible(false);
    customer.dishIcon.setVisible(false);
    customer.patienceBg.setVisible(false);
    customer.patienceFill.setVisible(false);
    customer.tagText.setVisible(false);

    if (stars >= 2) {
      const heart = this.add
        .image(customer.sprite.x + Phaser.Math.Between(-4, 4), customer.sprite.y - 34, 'fx_heart')
        .setDisplaySize(9, 8)
        .setDepth(910);
      this.tweens.add({
        targets: heart,
        y: heart.y - 20,
        alpha: 0,
        duration: 1050,
        ease: 'Sine.easeOut',
        onComplete: () => heart.destroy(),
      });
    }

    GameBus.audio.play('coin');
    this.spawnBurst(customer.seat.dishX, customer.seat.dishY - 4, stars === 3 ? 0xffe066 : 0xf4c47a, stars === 3 ? 12 : 6);
    const txt = this.add
      .text(customer.sprite.x, customer.sprite.y - 44, `+₱${record.payout + record.tip} ${'★'.repeat(stars)}`, {
        fontFamily: 'Pixelify Sans, sans-serif',
        fontSize: '10px',
        color: '#ffe066',
        stroke: '#26140c',
        strokeThickness: 3,
        resolution: 2,
      })
      .setOrigin(0.5, 1)
      .setDepth(1000);
    this.tweens.add({ targets: txt, y: txt.y - 26, alpha: 0, duration: 1100, onComplete: () => txt.destroy() });
    this.updateServiceHud();
  }

  private updateServiceHud(): void {
    const canAutoCook = Boolean(
      this.pendingOrder &&
        !this.holdingPlate &&
        !this.cookingActive &&
        GameBus.gsm.canAutoCook(this.pendingOrder.recipeId)
    );
    const holding = this.holdingPlate
      ? `${RECIPES[this.holdingPlate.recipeId].name} (${this.holdingPlate.stars}★)`
      : this.pendingOrder
        ? `Ticket: ${RECIPES[this.pendingOrder.recipeId].name}`
        : 'Empty';
    GameBus.onServiceHud?.({
      guestsServed: this.servedRecords.length,
      guestsTotal: this.totalWaveCount,
      holding,
      canAutoCook,
    });
  }

  private finishService(): void {
    if (this.closingDone) return;
    this.closingDone = true;
    GameBus.onCloseServiceRequested = undefined;
    GameBus.onAutoCookRequested = undefined;
    GameBus.onServiceHud?.(null);
    GameBus.setPrompt(null);
    const ledger = GameBus.gsm.completeEveningService(
      this.servedRecords,
      this.guestsLost,
      this.menuSnapshot.length
    );
    GameBus.audio.play('fanfare');
    GameBus.onOpenModal?.('nightly_ledger', ledger);
  }
}
