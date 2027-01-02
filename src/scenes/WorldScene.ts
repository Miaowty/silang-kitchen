import Phaser from 'phaser';
import { FARM_BUILDINGS } from '../data/buildings';
import { EQUIPS } from '../data/equips';
import { ITEMS } from '../data/items';
import {
  getAxeHitsRequired,
  getFishingBonus,
  getPickaxeHitsRequired,
  getWeaponDamage,
} from '../data/upgrades';
import { ZONES } from '../data/zones';
import {
  applyCharacterActionPose,
  applyCharacterSeatedPose,
  applyCharacterWalkPose,
  type CharacterActionKind,
  type FacingDir,
  type SeatFacing,
} from '../game/CharacterAnim';
import { getActiveChefActionSheetKey, getActiveChefSheetKey } from '../game/ChefCustomization';
import { GameBus } from '../game/GameBus';
import type { CropPlotState, ItemId, LivestockAnimal, ZoneDef, ZoneId } from '../types/game';

interface WorldDropEntity {
  itemId: ItemId;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  age: number;
  collected: boolean;
}

interface FishingState {
  phase: 'casting' | 'waiting' | 'bite' | 'reeling';
  timer: number;
  bobX: number;
  bobY: number;
  fishSpecies: 'fish_bangus' | 'fish_tilapia' | 'fish_sugpo';
  barPos: number; // 0..1 bottom..top
  barVel: number;
  barSize: number; // 0.18..0.38
  fishPos: number; // 0..1
  fishTarget: number;
  fishTimer: number;
  progress: number; // 0..1
  lineGfx: Phaser.GameObjects.Graphics;
  barGfx: Phaser.GameObjects.Graphics;
}

interface EnemyEntity {
  id: string;
  species: 'wild_boar' | 'jungle_fowl' | 'river_crab';
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  hpBar: Phaser.GameObjects.Rectangle;
  baseSize: number;
  phase: number;
  hp: number;
  maxHp: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  state: 'patrol' | 'alert' | 'telegraph' | 'charge' | 'cooldown';
  stateTimer: number;
  hitFlash: number;
  targetX: number;
  targetY: number;
  telegraphLine?: Phaser.GameObjects.Rectangle;
}

interface AnimalEntity {
  data: LivestockAnimal;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  badgeIcon: Phaser.GameObjects.Image;
  baseSize: number;
  phase: number;
  peckTimer: number;
  peckAnim: number;
  moveTimer: number;
  dirX: number;
  dirY: number;
}

interface PortalLabelEntry {
  text: Phaser.GameObjects.Text;
  x: number;
  y: number;
}

interface AmbientCritter {
  img: Phaser.GameObjects.Image;
  homeX: number;
  homeY: number;
  radiusX: number;
  radiusY: number;
  speed: number;
  phase: number;
  flapSpeed: number;
  isDragonfly: boolean;
}

interface AmbientMote {
  obj: Phaser.GameObjects.GameObject & { x: number; y: number; setAlpha: (a: number) => unknown };
  baseX: number;
  baseY: number;
  vx: number;
  vy: number;
  phase: number;
  kind: 'pollen' | 'firefly' | 'leaf' | 'glint' | 'current';
}

interface GlowHaloEntry {
  img: Phaser.GameObjects.Image;
  baseAlpha: number;
  baseSize: number;
  phase: number;
}

interface WaterRippleEntry {
  img: Phaser.GameObjects.Image;
  baseW: number;
  baseH: number;
  phase: number;
  speed: number;
}

interface WorldSeat {
  index: number;
  x: number;
  y: number;
  standY: number;
  facing: SeatFacing;
  label: string;
}

interface AnimatedNpc {
  landmarkId: string;
  sheetKey: string;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  talkBubble: Phaser.GameObjects.Image;
  talkTimer: number;
  baseX: number;
  baseY: number;
  baseW: number;
  baseH: number;
  phase: number;
  facing: FacingDir;
  walkTimer: number;
  stepDustTimer: number;
  greetCooldown: number;
  hopAnim: number;
  state: 'idle' | 'walking' | 'to_seat' | 'seated' | 'from_seat';
  stateTimer: number;
  targetX: number;
  targetY: number;
  waypoints: Array<{ x: number; y: number }>;
  patrolBounds: { minX: number; maxX: number; minY: number; maxY: number };
  benchSeatIndex?: number;
  benchRouteTo?: Array<{ x: number; y: number }>;
  benchRouteFrom?: Array<{ x: number; y: number }>;
  activeSeatIndex?: number;
}

interface SwayingProp {
  img: Phaser.GameObjects.Image;
  baseW: number;
  baseH: number;
  phase: number;
  amp: number;
}

interface NodeEntity {
  id: string;
  kind: 'forage' | 'scavenge' | 'tree' | 'banana_tree' | 'fruit_tree';
  itemId: ItemId;
  x: number;
  y: number;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  label: string;
  hitCount: number;
  maxHits: number;
  depleted: boolean;
  solidRect?: Phaser.Geom.Rectangle;
}

export class WorldScene extends Phaser.Scene {
  private zoneDef!: ZoneDef;
  private player!: Phaser.GameObjects.Image;
  private playerShadow!: Phaser.GameObjects.Image;
  private playerHeldItem!: Phaser.GameObjects.Image;
  private playerGlowAura?: Phaser.GameObjects.Image;
  private playerHatSprite?: Phaser.GameObjects.Image;
  private heldShowItemKey: string | null = null;
  private heldShowTimer = 0;
  private playerSheetKey = 'chef_sheet';
  private interactPointer!: Phaser.GameObjects.Image;
  private facing: FacingDir = { x: 0, y: 1 };
  private walkAnimTimer = 0;
  private animTime = 0;
  private stepDustTimer = 0;
  private actionPunchTimer = 0;
  private playerActionState: { kind: CharacterActionKind; timer: number; duration: number } | null = null;
  private hitStopTimer = 0;
  private chargeActive = false;
  private chargeTime = 0;
  private chargeLevel: 1 | 2 | 3 = 1;
  private pointerUseHeld = false;
  private holdSweepCooldown = 0;
  private staminaRegenAcc = 0;
  private anvilSparkTimer = 1.6;
  private fisherLineGfx?: Phaser.GameObjects.Graphics;
  private worldDrops: WorldDropEntity[] = [];
  private fishingState: FishingState | null = null;
  private dashGhostTimer = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDir = { x: 0, y: 1 };
  private attackCooldown = 0;
  private invulnTimer = 0;
  private ambientFxTimer = 0;
  private fishLeapTimer = 2.4;
  private cropTwinkleTimer = 0;
  private rainRippleTimer = 0;

  private solidRects: Phaser.Geom.Rectangle[] = [];
  private buildingSolids: Phaser.Geom.Rectangle[] = [];
  private placedBuildingObjs: Phaser.GameObjects.GameObject[] = [];
  private glowHalos: GlowHaloEntry[] = [];
  private waterRipples: WaterRippleEntry[] = [];
  private cloudShadows: Array<{ img: Phaser.GameObjects.Image; speedX: number; speedY: number }> = [];
  private overheadBirds: Array<{
    img: Phaser.GameObjects.Image;
    shadow: Phaser.GameObjects.Image;
    vx: number;
    vy: number;
    flapSpeed: number;
    phase: number;
  }> = [];
  private birdSpawnTimer = 3.5;
  private lilyPads: Array<{ img: Phaser.GameObjects.Image; baseY: number; phase: number }> = [];
  private steamEmitters: Array<{ x: number; y: number; depth: number; timer: number; interval: number }> = [];
  private portalLabels: PortalLabelEntry[] = [];
  private ambientCritters: AmbientCritter[] = [];
  private ambientMotes: AmbientMote[] = [];
  private lastBuildingCount = -1;
  private plotSprites = new Map<string, { soil: Phaser.GameObjects.Image; foliage: Phaser.GameObjects.Image; crop: Phaser.GameObjects.Image }>();
  private animalEntities: AnimalEntity[] = [];
  private animatedNpcs: AnimatedNpc[] = [];
  private worldSeats: WorldSeat[] = [];
  private seatOccupiedBy = new Map<number, 'player' | string>();
  private playerSeatedSeat: WorldSeat | null = null;
  private restRegenTimer = 0;
  private swayingProps: SwayingProp[] = [];
  private enemies: EnemyEntity[] = [];
  private nodes: NodeEntity[] = [];
  private tileCursor!: Phaser.GameObjects.Graphics;
  private rainGroup: Phaser.GameObjects.Image[] = [];
  private waterTiles: Array<{ img: Phaser.GameObjects.Image; frame: number }> = [];
  private waterAnimTimer = 0;
  private waterFrame = 0;
  private animatedWorldSprites: Array<{ img: Phaser.GameObjects.Image; prefix: string; frames: number; fps: number }> = [];
  private chimneyEmitters: Array<{ x: number; y: number; depth: number; timer: number }> = [];

  private buildModeActive = false;
  private buildCursorTx = 31;
  private buildCursorTy = 8;
  private buildOverlayGfx?: Phaser.GameObjects.Graphics;
  private buildGhostSprite?: Phaser.GameObjects.Image;
  private buildPanX = 0;
  private buildPanY = 0;
  private escKey?: Phaser.Input.Keyboard.Key;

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
    SPACE: Phaser.Input.Keyboard.Key;
    SHIFT: Phaser.Input.Keyboard.Key;
    Q: Phaser.Input.Keyboard.Key;
    ONE: Phaser.Input.Keyboard.Key;
    TWO: Phaser.Input.Keyboard.Key;
    THREE: Phaser.Input.Keyboard.Key;
    FOUR: Phaser.Input.Keyboard.Key;
    FIVE: Phaser.Input.Keyboard.Key;
    SIX: Phaser.Input.Keyboard.Key;
    SEVEN: Phaser.Input.Keyboard.Key;
  };

  private activePromptAction: (() => void) | null = null;
  private transitionLock = false;
  private unsubState?: () => void;
  private pendingSpawn?: { tx: number; ty: number };

  constructor() {
    super('WorldScene');
  }

  init(data?: { zone?: ZoneId; spawnTx?: number; spawnTy?: number }): void {
    const zId = data?.zone ?? GameBus.gsm.state.zone ?? 'farm';
    GameBus.gsm.state.zone = zId;
    this.zoneDef = ZONES[zId];
    this.pendingSpawn =
      data?.spawnTx !== undefined && data?.spawnTy !== undefined
        ? { tx: data.spawnTx, ty: data.spawnTy }
        : undefined;
    this.transitionLock = false;
  }

  create(): void {
    GameBus.activeSceneName = 'world';
    GameBus.onServiceHud?.(null);
    this.solidRects = [];
    this.buildingSolids = [];
    this.placedBuildingObjs = [];
    this.glowHalos = [];
    this.waterRipples = [];
    this.cloudShadows = [];
    this.overheadBirds = [];
    this.birdSpawnTimer = 3.2;
    this.lilyPads = [];
    this.steamEmitters = [];
    this.portalLabels = [];
    this.ambientCritters = [];
    this.ambientMotes = [];
    this.lastBuildingCount = -1;
    this.buildModeActive = false;
    this.buildOverlayGfx = undefined;
    this.buildGhostSprite = undefined;
    this.plotSprites.clear();
    this.animalEntities = [];
    this.animatedNpcs = [];
    this.worldSeats = [];
    this.seatOccupiedBy.clear();
    this.playerSeatedSeat = null;
    this.restRegenTimer = 0;
    this.swayingProps = [];
    this.enemies = [];
    this.nodes = [];
    this.rainGroup = [];
    this.waterTiles = [];
    this.animatedWorldSprites = [];
    this.chimneyEmitters = [];
    this.animTime = 0;
    this.actionPunchTimer = 0;
    this.playerActionState = null;
    this.hitStopTimer = 0;
    this.chargeActive = false;
    this.chargeTime = 0;
    this.chargeLevel = 1;
    this.pointerUseHeld = false;
    this.holdSweepCooldown = 0;
    this.staminaRegenAcc = 0;
    this.anvilSparkTimer = 1.6;
    this.fisherLineGfx = undefined;
    this.worldDrops = [];
    this.fishingState = null;
    this.playerGlowAura = undefined;
    this.playerHatSprite = undefined;
    this.stepDustTimer = 0;
    this.dashGhostTimer = 0;
    this.ambientFxTimer = 0.2;
    this.fishLeapTimer = 2.4;
    this.cropTwinkleTimer = 0.4;
    this.rainRippleTimer = 0.08;

    const isWilds = this.zoneDef.id === 'forest' || this.zoneDef.id === 'river';
    GameBus.audio.playBgm(isWilds ? 'wilds' : 'day');

    const worldW = this.zoneDef.cols * this.zoneDef.tileSize;
    const worldH = this.zoneDef.rows * this.zoneDef.tileSize;
    this.cameras.main.setBounds(0, 0, worldW, worldH);
    this.cameras.main.setZoom(2);
    this.cameras.main.fadeIn(180, 32, 18, 10);

    // 1. Render Base & Path Maps + Live Animated World Overlays
    this.buildTerrain();

    // 2. Render Farm Crop Plots
    if (this.zoneDef.id === 'farm') {
      this.buildFarmPlots();
    }

    // 3. Render Landmarks (buildings, well, notice board, NPCs)
    this.buildLandmarks();

    // 3a. Register Interactive Outdoor Benches
    this.buildWorldSeats();

    // 3b. Render Player-Built Farm Buildings (Stardew-style Buy & Build)
    if (this.zoneDef.id === 'farm') {
      this.buildPlacedBuildings();
    }

    // 4. Render Props with 2-layer grounded shadows (Contact AO + 40-deg directional cast shadow)
    const isAfternoon = GameBus.gsm.state.phase === 'afternoon';
    const castShiftX = isAfternoon ? 7 : 4;
    const castShiftY = isAfternoon ? 3 : 2;
    for (const p of this.zoneDef.props) {
      const x = p.tx * 16 + 8;
      const y = p.ty * 16 + 16;
      const isHouse = p.spriteKey.startsWith('house_');
      const isFlatGrass = p.spriteKey.startsWith('flora_grass');
      const isTallTree =
        p.spriteKey === 'flora_mango_tree' ||
        p.spriteKey.startsWith('nature_tree_') ||
        p.spriteKey === 'nature_bamboo';
      if (isHouse) {
        this.add
          .image(x, y + 3, 'fx_dirt_apron')
          .setDisplaySize(Math.round(p.w * 0.72), 20)
          .setAlpha(0.55)
          .setDepth(1);
        this.add
          .image(x + Math.round(castShiftX * 0.6), y + 1, 'fx_building_shadow')
          .setDisplaySize(Math.round(p.w * 0.94), 19)
          .setAlpha(0.84)
          .setDepth(Math.max(1, y - 3));
      } else if (
        p.solid ||
        p.spriteKey === 'decor_bench' ||
        p.spriteKey === 'decor_lamp' ||
        p.spriteKey === 'decor_fountain' ||
        p.spriteKey === 'decor_scarecrow' ||
        p.spriteKey === 'decor_banga' ||
        p.spriteKey === 'decor_marigold' ||
        p.spriteKey === 'decor_barrels' ||
        p.spriteKey === 'decor_sign' ||
        p.spriteKey === 'decor_fern_rock' ||
        (p.spriteKey.startsWith('flora_') && !isFlatGrass)
      ) {
        const shW =
          p.spriteKey === 'flora_bamboo_lantern' || p.spriteKey === 'decor_lamp'
            ? 14
            : isTallTree
              ? 36
              : Math.min(Math.round(p.w * 0.78), 38);
        const shH = isTallTree ? 10 : p.spriteKey === 'flora_bamboo_lantern' ? 6 : 8;
        if (isTallTree || p.spriteKey === 'decor_bench' || p.spriteKey === 'flora_bamboo_lantern') {
          this.add
            .image(x + castShiftX, y + castShiftY, 'fx_cast_shadow')
            .setDisplaySize(Math.round(shW * 1.18), Math.round(shH * 1.25))
            .setAlpha(0.75)
            .setDepth(Math.max(1, y - 3));
        }
        this.add
          .image(x, y - 1, 'fx_shadow')
          .setDisplaySize(shW, shH)
          .setAlpha(0.72)
          .setDepth(Math.max(1, y - 2));
      }
      const img = this.add.image(x, y, p.spriteKey).setOrigin(0.5, 1);
      img.setDisplaySize(p.w, p.h);
      img.setDepth(y + (p.depthOffset ?? 0));
      if (
        p.spriteKey === 'nature_palm' ||
        p.spriteKey === 'decor_banana' ||
        p.spriteKey === 'nature_bamboo' ||
        p.spriteKey === 'decor_reeds' ||
        p.spriteKey === 'decor_hibiscus' ||
        p.spriteKey.startsWith('flora_grass') ||
        p.spriteKey === 'flora_fern' ||
        p.spriteKey === 'flora_mango_tree' ||
        p.spriteKey === 'flora_bougainvillea' ||
        p.spriteKey === 'flora_hibiscus' ||
        p.spriteKey === 'flora_sampaguita' ||
        p.spriteKey === 'flora_daisy_marigold' ||
        p.spriteKey === 'flora_flower_bed'
      ) {
        this.swayingProps.push({
          img,
          baseW: p.w,
          baseH: p.h,
          phase: x * 0.04 + y * 0.02,
          amp:
            p.spriteKey === 'decor_reeds' || p.spriteKey.startsWith('flora_grass')
              ? 0.03
              : p.spriteKey === 'flora_mango_tree'
                ? 0.015
                : 0.022,
        });
      }
      if (p.spriteKey === 'flora_bamboo_lantern') {
        this.addWarmGlow(x + 3, y - p.h * 0.62, 46, y + 14, 0xffcc62, 0.26);
      } else if (p.spriteKey === 'decor_lamp') {
        this.addWarmGlow(x, y - p.h * 0.78, 56, y + 20, 0xffd275, 0.28);
      } else if (p.spriteKey === 'decor_fountain') {
        this.animatedWorldSprites.push({
          img,
          prefix: 'decor_fountain_',
          frames: 4,
          fps: 5.5,
        });
      }
      if (p.solid) {
        const halfW =
          p.spriteKey === 'decor_fountain'
            ? Math.round(p.w * 0.42)
            : p.spriteKey === 'flora_bamboo_lantern'
              ? 11
              : 10;
        const hitH = p.spriteKey === 'decor_fountain' ? 22 : 14;
        this.solidRects.push(new Phaser.Geom.Rectangle(x - halfW, y - hitH, halfW * 2, hitH));
      }
    }

    // 5. Render quiet proximity-fading exit chevrons
    this.buildPortalLabels();

    // 6. Farm Livestock
    if (this.zoneDef.id === 'farm') {
      this.buildAnimals();
    }

    // 7. Forage & Scavenging Nodes
    this.buildResourceNodes();

    // 8. Wilds Enemies
    this.buildEnemies();

    // 9. Tile Highlight Cursor & diegetic active target pointer
    this.tileCursor = this.add.graphics().setDepth(5);
    this.interactPointer = this.add
      .image(0, 0, 'fx_pointer')
      .setDisplaySize(10, 10)
      .setDepth(9700)
      .setVisible(false);

    // 10. Player Chef & Held Tool/Item Sprite
    this.playerSheetKey = getActiveChefSheetKey(this);
    const sp = this.pendingSpawn ?? this.zoneDef.defaultSpawn;
    const px = sp.tx * 16 + 8;
    const py = sp.ty * 16 + 10;
    this.playerShadow = this.add.image(px, py + 3, 'fx_shadow').setDisplaySize(24, 8).setDepth(py - 1);
    this.player = this.add.image(px, py, this.playerSheetKey, 0).setOrigin(0.5, 0.85).setDisplaySize(44, 44);
    this.player.setDepth(py);
    this.heldShowItemKey = null;
    this.heldShowTimer = 0;
    this.playerHeldItem = this.add
      .image(px + 9, py - 11, 'item_tool_hoe')
      .setOrigin(0.5, 0.5)
      .setDisplaySize(16, 16)
      .setDepth(py + 2);
    this.playerGlowAura = this.add
      .image(px, py - 14, 'fx_light_glow')
      .setDisplaySize(108, 108)
      .setTint(0xffcf6e)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.32)
      .setDepth(py - 2)
      .setVisible(GameBus.gsm.getDerivedGearStats().hasGlowAura);
    this.playerHatSprite = this.add
      .image(px, py - 24, 'fx_sparkle')
      .setOrigin(0.5, 1)
      .setDisplaySize(22, 16)
      .setDepth(py + 3)
      .setVisible(false);
    this.fisherLineGfx = this.add.graphics().setDepth(320);
    this.cameras.main.startFollow(this.player, false, 0.14, 0.14);

    // 11. Living-World Atmosphere & Day-Phase Lighting
    this.buildAtmosphere(worldW, worldH);

    // 11b. Weather Rain Overlay (sleek thin slanted water dashes)
    if (GameBus.gsm.state.weather === 'rainy') {
      for (let i = 0; i < 68; i++) {
        const drop = this.add
          .image(Phaser.Math.Between(0, worldW), Phaser.Math.Between(0, worldH), 'fx_rain_dash')
          .setDisplaySize(4, 11)
          .setAlpha(Phaser.Math.FloatBetween(0.38, 0.62))
          .setDepth(10000);
        this.rainGroup.push(drop);
      }
      this.add.rectangle(worldW / 2, worldH / 2, worldW, worldH, 0x204060, 0.1).setDepth(9999);
    }

    // 12. Input Setup
    const kb = this.input.keyboard!;
    this.escKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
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
      SPACE: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      SHIFT: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
      Q: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
      ONE: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
      TWO: kb.addKey(Phaser.Input.Keyboard.KeyCodes.TWO),
      THREE: kb.addKey(Phaser.Input.Keyboard.KeyCodes.THREE),
      FOUR: kb.addKey(Phaser.Input.Keyboard.KeyCodes.FOUR),
      FIVE: kb.addKey(Phaser.Input.Keyboard.KeyCodes.FIVE),
      SIX: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SIX),
      SEVEN: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SEVEN),
    };

    // Blueprint hover preview (desktop mouse)
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.buildModeActive || GameBus.modalOpen || !GameBus.pendingBuild) return;
      const def = FARM_BUILDINGS[GameBus.pendingBuild.kind];
      const nextTx = Phaser.Math.Clamp(
        Math.floor(pointer.worldX / 16 - def.tileW / 2),
        0,
        this.zoneDef.cols - def.tileW
      );
      const nextTy = Phaser.Math.Clamp(
        Math.floor(pointer.worldY / 16 - def.tileH / 2),
        0,
        this.zoneDef.rows - def.tileH
      );
      if (nextTx !== this.buildCursorTx || nextTy !== this.buildCursorTy) {
        this.buildCursorTx = nextTx;
        this.buildCursorTy = nextTy;
        this.updateBuildPreview();
      }
    });

    // Click on world to place blueprint OR use tool/weapon (only when not clicking UI modal)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (GameBus.modalOpen || this.transitionLock) return;
      if (this.buildModeActive && GameBus.pendingBuild) {
        if (pointer.rightButtonDown()) {
          this.cancelBuildPlacement();
          return;
        }
        const def = FARM_BUILDINGS[GameBus.pendingBuild.kind];
        this.buildCursorTx = Phaser.Math.Clamp(
          Math.floor(pointer.worldX / 16 - def.tileW / 2),
          0,
          this.zoneDef.cols - def.tileW
        );
        this.buildCursorTy = Phaser.Math.Clamp(
          Math.floor(pointer.worldY / 16 - def.tileH / 2),
          0,
          this.zoneDef.rows - def.tileH
        );
        this.updateBuildPreview();
        if (!pointer.wasTouch) {
          this.confirmBuildPlacement();
        }
        return;
      }
      if (pointer.rightButtonDown()) {
        this.tryInteract();
        return;
      }
      if (this.fishingState) {
        this.pointerUseHeld = true;
        if (this.fishingState.phase === 'bite') {
          this.fishingState.phase = 'reeling';
          this.fishingState.timer = 0;
          GameBus.audio.play('splash');
        }
        return;
      }
      // Face toward click position
      const dx = pointer.worldX - this.player.x;
      const dy = pointer.worldY - this.player.y;
      if (Math.hypot(dx, dy) > 8) {
        this.facing = Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
      }
      this.pointerUseHeld = true;
      this.onUsePressStart();
    });

    this.input.on('pointerup', () => {
      if (this.pointerUseHeld) {
        this.pointerUseHeld = false;
        if (this.chargeActive) {
          this.releaseChargedTool();
        }
      }
    });

    GameBus.onConfirmBuildRequested = () => this.confirmBuildPlacement();
    GameBus.onCancelBuildRequested = () => this.cancelBuildPlacement();

    // Re-sync Chef appearance, gear aura/hat, node hit requirements, farm plots & buildings
    this.unsubState = GameBus.gsm.subscribe(() => {
      const nextKey = getActiveChefSheetKey(this);
      if (nextKey !== this.playerSheetKey) {
        this.playerSheetKey = nextKey;
        this.player.setTexture(this.playerSheetKey);
      }
      const gStats = GameBus.gsm.getDerivedGearStats();
      this.playerGlowAura?.setVisible(gStats.hasGlowAura);
      const axeMax = getAxeHitsRequired(GameBus.gsm.state.upgrades.axe);
      const pickMax = getPickaxeHitsRequired(GameBus.gsm.state.upgrades.pickaxe);
      for (const n of this.nodes) {
        if (n.kind === 'tree') n.maxHits = axeMax;
        else if (n.kind === 'scavenge' && (n.itemId === 'iron_scrap' || n.itemId === 'river_ore')) {
          n.maxHits = pickMax;
        }
      }
      if (this.zoneDef.id === 'farm') {
        this.syncFarmPlots();
        if (this.lastBuildingCount !== GameBus.gsm.state.buildings.length) {
          this.buildPlacedBuildings();
          this.rebuildAnimals();
        } else if (this.animalEntities.length !== GameBus.gsm.state.animals.length) {
          this.rebuildAnimals();
        }
      }
    });
    this.events.once('shutdown', () => {
      this.unsubState?.();
      this.cancelFishing();
      this.fisherLineGfx?.destroy();
      for (const d of this.worldDrops) {
        d.sprite.destroy();
        d.shadow.destroy();
      }
      this.worldDrops = [];
      GameBus.onConfirmBuildRequested = undefined;
      GameBus.onCancelBuildRequested = undefined;
      if (this.buildModeActive) {
        GameBus.onBuildModeChanged?.(null);
      }
    });

    // Story intro trigger on first visit
    const stage = GameBus.gsm.state.storyStage;
    if (
      stage <= 3 &&
      !GameBus.gsm.state.seenStoryIntros.includes(stage) &&
      this.zoneDef.id === 'farm'
    ) {
      GameBus.gsm.state.seenStoryIntros.push(stage);
      GameBus.gsm.saveToStorage();
      this.time.delayedCall(280, () => {
        GameBus.onOpenModal?.('story_intro', stage);
      });
    }

    if (GameBus.pendingBuild && this.zoneDef.id === 'farm') {
      this.enterBuildMode();
    }

    GameBus.gsm.emit();
  }

  private buildTerrain(): void {
    const { cols, rows, tileSize } = this.zoneDef;
    const grid: string[][] = Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => this.zoneDef.baseTile)
    );

    for (const p of this.zoneDef.paths) {
      for (let y = p.y; y < Math.min(rows, p.y + p.h); y++) {
        for (let x = p.x; x < Math.min(cols, p.x + p.w); x++) {
          grid[y][x] = p.tile;
        }
      }
    }

    for (const s of this.zoneDef.solids) {
      if (s.tile) {
        for (let y = s.y; y < Math.min(rows, s.y + s.h); y++) {
          for (let x = s.x; x < Math.min(cols, s.x + s.w); x++) {
            grid[y][x] = s.tile;
          }
        }
      }
      this.solidRects.push(
        new Phaser.Geom.Rectangle(s.x * tileSize, s.y * tileSize, s.w * tileSize, s.h * tileSize)
      );
    }

    if (this.zoneDef.mapKey) {
      const worldW = cols * tileSize;
      const worldH = rows * tileSize;
      this.add.image(0, 0, this.zoneDef.mapKey).setOrigin(0, 0).setDisplaySize(worldW, worldH).setDepth(0);

      for (const ov of this.zoneDef.foregroundOverlays ?? []) {
        this.add.image(ov.x, ov.y, ov.key).setOrigin(0, 0).setDisplaySize(ov.w, ov.h).setDepth(ov.depth);
      }

      // Live animated painted-world overlays (exact pixel coordinates measured on 768x512 grids!)
      if (this.zoneDef.mapKey === 'map_plaza') {
        // 1. Live 4-frame Nano Banana Forge Fire nestled inside Panday Blacksmith hearth arch
        const fireImg = this.add
          .image(658, 154, 'fx_fire_0')
          .setOrigin(0.5, 1)
          .setDisplaySize(22, 20)
          .setDepth(162);
        this.animatedWorldSprites.push({
          img: fireImg,
          prefix: 'fx_fire_',
          frames: 4,
          fps: 9.5,
        });
        this.addWarmGlow(658, 146, 78, 180, 0xff8633, 0.34);
        this.chimneyEmitters.push({ x: 658, y: 34, depth: 820, timer: 0.3 });

        // 2. Four wrought-iron plaza streetlamps with BlendModes.ADD radial light pools
        this.addWarmGlow(248, 152, 58, 220, 0xffd275, 0.28);
        this.addWarmGlow(519, 152, 58, 220, 0xffd275, 0.28);
        this.addWarmGlow(248, 336, 58, 390, 0xffd275, 0.28);
        this.addWarmGlow(519, 336, 58, 390, 0xffd275, 0.28);

        // 3. Grand 3-Tier Stone Fountain animated ripples & water jet crest glint
        this.addWaterRipple(384, 224, 22, 9, 240, 0.0, 1.5);
        this.addWaterRipple(358, 268, 24, 10, 280, 1.2, 1.3);
        this.addWaterRipple(410, 268, 24, 10, 280, 2.6, 1.3);
        this.addWaterRipple(384, 282, 34, 13, 290, 4.0, 1.1);
        const crest = this.add.image(384, 204, 'fx_sparkle').setDisplaySize(6, 6).setTint(0xf2fdff).setDepth(245);
        this.ambientMotes.push({
          obj: crest,
          baseX: 384,
          baseY: 204,
          vx: 0,
          vy: 0,
          phase: 0.7,
          kind: 'glint',
        });

        // 4. Gentle rising steam from Panday's wooden water quenching barrel
        this.steamEmitters.push({ x: 618, y: 146, depth: 170, timer: 0.6, interval: 1.5 });
      } else if (this.zoneDef.mapKey === 'map_farm') {
        // Cozy Karinderya serving-window lanterns, fragrant cooking steam, chimney wisps & banga glint
        this.addWarmGlow(166, 152, 48, 190, 0xffcf6e, 0.26);
        this.addWarmGlow(218, 152, 48, 190, 0xffcf6e, 0.26);
        this.chimneyEmitters.push({ x: 298, y: 54, depth: 260, timer: 0.7 });
        this.steamEmitters.push({ x: 192, y: 158, depth: 195, timer: 0.4, interval: 1.2 });
        this.addWaterRipple(306, 180, 8, 3, 190, 0.4, 1.1);
      } else if (this.zoneDef.mapKey === 'map_barrio') {
        // Warm BlendModes.ADD window glows across all 4 Barrio Residences houses + 2 kitchen chimneys
        const phase = GameBus.gsm.state.phase;
        const winAlpha = phase === 'evening' ? 0.62 : phase === 'afternoon' ? 0.26 : 0.12;
        const winSpots = [
          { x: 214, y: 134, d: 185 },
          { x: 538, y: 128, d: 185 },
          { x: 584, y: 128, d: 185 },
          { x: 186, y: 386, d: 440 },
          { x: 542, y: 386, d: 440 },
          { x: 586, y: 386, d: 440 },
        ];
        for (const ws of winSpots) {
          const wg = this.add
            .image(ws.x, ws.y, 'fx_window_glow')
            .setDisplaySize(28, 20)
            .setTint(0xffcf72)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setAlpha(winAlpha)
            .setDepth(ws.d);
          this.glowHalos.push({
            img: wg,
            baseAlpha: winAlpha,
            baseSize: 24,
            phase: ws.x * 0.03 + ws.y * 0.02,
          });
        }
        this.chimneyEmitters.push(
          { x: 252, y: 74, depth: 650, timer: 0.5 },
          { x: 600, y: 326, depth: 650, timer: 1.1 }
        );
      } else if (this.zoneDef.mapKey === 'map_river') {
        // Pulsing concentric water ripples around the 4 submerged wooden pier pilings
        this.addWaterRipple(334, 412, 18, 8, 2.2, 0.0, 1.2);
        this.addWaterRipple(434, 412, 18, 8, 2.2, 1.6, 1.2);
        this.addWaterRipple(330, 474, 22, 9, 2.2, 0.8, 1.0);
        this.addWaterRipple(436, 474, 22, 9, 2.2, 2.4, 1.0);
        // 4 gently bobbing exact 2.00x floating lotus lily pads flanking the central pier
        const pads = [
          { x: 274, y: 394, p: 0.2 },
          { x: 296, y: 424, p: 1.7 },
          { x: 484, y: 398, p: 3.1 },
          { x: 504, y: 434, p: 4.5 },
        ];
        for (const pad of pads) {
          const img = this.add
            .image(pad.x, pad.y, 'fx_lily_pad')
            .setDisplaySize(12, 8)
            .setDepth(2.6);
          this.lilyPads.push({ img, baseY: pad.y, phase: pad.p });
        }
        this.addWaterRipple(284, 408, 20, 8, 2.1, 0.9, 0.9);
        this.addWaterRipple(492, 412, 20, 8, 2.1, 2.8, 0.9);
      }
      return;
    }

    const grassSheet = this.zoneDef.id === 'forest' ? 'tiles_grass_forest' : 'tiles_grass';
    const isGrass = (gx: number, gy: number) => {
      if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) return false;
      const t = grid[gy][gx];
      return t === 'grass' || t === 'grass_flower';
    };
    const isFence = (gx: number, gy: number) => {
      if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) return false;
      return grid[gy][gx] === 'fence';
    };

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const frame = (y % 4) * 4 + (x % 4);
        const kind = grid[y][x];
        const px = x * tileSize;
        const py = y * tileSize;

        if (kind === 'fence') {
          this.add.image(px, py, grassSheet, frame).setOrigin(0, 0).setDisplaySize(16, 16).setDepth(0);
          const vConn = isFence(x, y - 1) || isFence(x, y + 1);
          const hConn = isFence(x - 1, y) || isFence(x + 1, y);
          const useVert = vConn && !hConn;
          this.add
            .image(px, py, useVert ? 'fence_v' : 'fence_h')
            .setOrigin(0, 0)
            .setDisplaySize(16, 16)
            .setDepth(py + 12);
          continue;
        }

        let sheetKey = grassSheet;
        if (kind === 'dirt') sheetKey = 'tiles_dirt';
        else if (kind === 'soil_bed') sheetKey = 'tiles_soil_bed';
        else if (kind === 'stone') sheetKey = 'tiles_stone';
        else if (kind === 'sand') sheetKey = 'tiles_sand';
        else if (kind === 'water') sheetKey = 'tiles_water_0';

        const tile = this.add.image(px, py, sheetKey, frame).setOrigin(0, 0).setDisplaySize(16, 16).setDepth(0);
        if (kind === 'water') {
          this.waterTiles.push({ img: tile, frame });
          if (y > 0 && grid[y - 1][x] === 'sand') {
            this.add.image(px, py, 'edge_foam_n').setOrigin(0, 0).setDisplaySize(16, 16).setDepth(0.9);
          }
        }

        // Crisp sandstone curb edges where cobblestone plaza meets grass or dirt
        if (kind === 'stone') {
          const isStone = (gx: number, gy: number) =>
            gx >= 0 && gy >= 0 && gx < cols && gy < rows && grid[gy][gx] === 'stone';
          if (y > 0 && !isStone(x, y - 1)) {
            this.add.image(px, py, 'edge_stone_n').setOrigin(0, 0).setDisplaySize(16, 16).setDepth(0.85);
          }
          if (y < rows - 1 && !isStone(x, y + 1)) {
            this.add.image(px, py, 'edge_stone_s').setOrigin(0, 0).setDisplaySize(16, 16).setDepth(0.85);
          }
          if (x > 0 && !isStone(x - 1, y)) {
            this.add.image(px, py, 'edge_stone_w').setOrigin(0, 0).setDisplaySize(16, 16).setDepth(0.85);
          }
          if (x < cols - 1 && !isStone(x + 1, y)) {
            this.add.image(px, py, 'edge_stone_e').setOrigin(0, 0).setDisplaySize(16, 16).setDepth(0.85);
          }
        }

        // Crisp scalloped grass overhangs onto dirt, sand, and soil_bed paths
        if (kind === 'dirt' || kind === 'sand' || kind === 'soil_bed') {
          if (isGrass(x, y - 1)) {
            this.add.image(px, py, 'edge_grass_n').setOrigin(0, 0).setDisplaySize(16, 16).setDepth(0.8);
          }
          if (isGrass(x, y + 1)) {
            this.add.image(px, py, 'edge_grass_s').setOrigin(0, 0).setDisplaySize(16, 16).setDepth(0.8);
          }
          if (isGrass(x - 1, y)) {
            this.add.image(px, py, 'edge_grass_w').setOrigin(0, 0).setDisplaySize(16, 16).setDepth(0.8);
          }
          if (isGrass(x + 1, y)) {
            this.add.image(px, py, 'edge_grass_e').setOrigin(0, 0).setDisplaySize(16, 16).setDepth(0.8);
          }
        }
      }
    }
  }

  private buildFarmPlots(): void {
    for (const p of GameBus.gsm.state.plots) {
      const x = p.tx * 16;
      const y = p.ty * 16;
      const soil = this.add.image(x, y, 'tile_tilled').setOrigin(0, 0).setDisplaySize(16, 16).setDepth(1);
      const foliage = this.add.image(x + 8, y + 15, 'crop_sprout').setOrigin(0.5, 1).setDisplaySize(16, 14).setDepth(y + 6).setVisible(false);
      const crop = this.add.image(x + 8, y + 14, 'crop_seed').setOrigin(0.5, 1).setDepth(y + 8).setVisible(false);
      this.plotSprites.set(`${p.tx},${p.ty}`, { soil, foliage, crop });
    }
    this.syncFarmPlots();
  }

  private syncFarmPlots(): void {
    for (const p of GameBus.gsm.state.plots) {
      const pair = this.plotSprites.get(`${p.tx},${p.ty}`);
      if (!pair) continue;
      this.applyPlotVisual(p, pair);
    }
  }

  private applyPlotVisual(
    p: CropPlotState,
    pair: { soil: Phaser.GameObjects.Image; foliage: Phaser.GameObjects.Image; crop: Phaser.GameObjects.Image }
  ): void {
    if (!p.tilled) {
      pair.soil.setVisible(false);
      pair.foliage.setVisible(false);
      pair.crop.setVisible(false);
      return;
    }
    pair.soil.setVisible(true).setTexture(p.watered ? 'tile_watered' : 'tile_tilled').setDisplaySize(16, 16).setAlpha(1);
    if (!p.seedId || !p.cropId) {
      pair.foliage.setVisible(false);
      pair.crop.setVisible(false);
      return;
    }
    pair.crop.setVisible(true);
    pair.foliage.setVisible(false);
    if (p.ready) {
      const plantKey = `plant_${p.cropId}`;
      const tex = this.textures.exists(plantKey) ? plantKey : `item_${p.cropId}`;
      pair.crop.setTexture(tex);
      pair.crop.setDisplaySize(this.textures.exists(plantKey) ? 22 : 16, this.textures.exists(plantKey) ? 22 : 16);
      pair.crop.setPosition(p.tx * 16 + 8, p.ty * 16 + 16);
    } else if (p.growthDays >= 2) {
      const midKey = `plant_mid_${p.cropId}`;
      const tex = this.textures.exists(midKey) ? midKey : 'crop_sprout';
      pair.crop.setTexture(tex);
      pair.crop.setDisplaySize(this.textures.exists(midKey) ? 20 : 16, this.textures.exists(midKey) ? 20 : 16);
      pair.crop.setPosition(p.tx * 16 + 8, p.ty * 16 + 16);
    } else if (p.growthDays >= 1) {
      pair.crop.setTexture('crop_sprout');
      pair.crop.setDisplaySize(16, 16);
      pair.crop.setPosition(p.tx * 16 + 8, p.ty * 16 + 15);
    } else {
      pair.crop.setTexture('crop_seed');
      pair.crop.setDisplaySize(14, 14);
      pair.crop.setPosition(p.tx * 16 + 8, p.ty * 16 + 15);
    }
  }

  private buildLandmarks(): void {
    for (const lm of this.zoneDef.landmarks) {
      const x = lm.tx * 16 + 8;
      const y = lm.ty * 16 + 16;
      const dw = lm.displayW ?? 64;
      const dh = lm.displayH ?? 64;

      if (lm.spriteKey) {
        if (lm.solid) {
          this.add
            .image(x, y - 2, 'fx_shadow')
            .setDisplaySize(dw * 0.9, Math.min(18, dh * 0.24))
            .setDepth(Math.max(1, y - 4));
        }

        if (lm.spriteKey.startsWith('npc_')) {
          const sheetKey = `${lm.spriteKey}_sheet`;
          const shadow = this.add.image(x, y + 3, 'fx_shadow').setDisplaySize(24, 8).setDepth(y - 1);
          const sprite = this.add
            .image(x, y, sheetKey, 0)
            .setOrigin(0.5, 0.85)
            .setDisplaySize(dw, dh)
            .setDepth(y);
          const talkBubble = this.add
            .image(x, y - dh * 0.96, 'fx_talk_0')
            .setDisplaySize(18, 14)
            .setOrigin(0.5, 1)
            .setDepth(y + 60)
            .setVisible(false);

          let patrolBounds = { minX: x - 16, maxX: x + 16, minY: y - 4, maxY: y + 4 };
          let benchSeatIndex: number | undefined;
          let benchRouteTo: Array<{ x: number; y: number }> | undefined;
          let benchRouteFrom: Array<{ x: number; y: number }> | undefined;
          let initTimer = 2.5 + Math.random() * 2.0;

          if (this.zoneDef.id === 'farm' && lm.id === 'npc_grandma') {
            patrolBounds = { minX: 14.3 * 16, maxX: 17.6 * 16, minY: 15.2 * 16, maxY: 16.6 * 16 };
            benchSeatIndex = 0;
            benchRouteTo = [
              { x: 14.5 * 16, y: 16.4 * 16 },
              { x: 11.2 * 16, y: 16.4 * 16 },
            ];
            benchRouteFrom = [
              { x: 11.2 * 16, y: 16.4 * 16 },
              { x: 14.5 * 16, y: 16.4 * 16 },
            ];
            initTimer = 3.2;
          } else if (this.zoneDef.id === 'river' && lm.id === 'npc_fisherman') {
            patrolBounds = { minX: 21.0 * 16, maxX: 25.2 * 16, minY: 19.6 * 16, maxY: 22.8 * 16 };
            initTimer = 2.6;
          } else if (this.zoneDef.id === 'barrio') {
            if (lm.id === 'npc_child_boy') {
              patrolBounds = { minX: 19.5 * 16, maxX: 29.0 * 16, minY: 14.2 * 16, maxY: 20.4 * 16 };
              benchSeatIndex = 0;
              benchRouteTo = [{ x: 20.8 * 16, y: 13.5 * 16 }];
              benchRouteFrom = [{ x: 20.8 * 16, y: 14.2 * 16 }];
              initTimer = 0.8;
            } else if (lm.id === 'npc_child_girl') {
              patrolBounds = { minX: 20.0 * 16, maxX: 29.5 * 16, minY: 14.4 * 16, maxY: 20.6 * 16 };
              benchSeatIndex = 2;
              benchRouteTo = [{ x: 26.8 * 16, y: 13.5 * 16 }];
              benchRouteFrom = [{ x: 26.8 * 16, y: 14.2 * 16 }];
              initTimer = 0.9;
            } else if (lm.id === 'npc_student') {
              patrolBounds = { minX: 11.5 * 16, maxX: 19.0 * 16, minY: 14.8 * 16, maxY: 19.0 * 16 };
              benchSeatIndex = 1;
              benchRouteTo = [{ x: 22.2 * 16, y: 13.5 * 16 }];
              benchRouteFrom = [{ x: 22.2 * 16, y: 14.5 * 16 }];
              initTimer = 2.0;
            } else if (lm.id === 'npc_neighbor_woman') {
              patrolBounds = { minX: 31.0 * 16, maxX: 39.0 * 16, minY: 13.0 * 16, maxY: 17.5 * 16 };
              initTimer = 2.4;
            } else if (lm.id === 'npc_neighbor_man') {
              patrolBounds = { minX: 29.5 * 16, maxX: 38.5 * 16, minY: 18.0 * 16, maxY: 21.0 * 16 };
              benchSeatIndex = 3;
              benchRouteTo = [{ x: 28.2 * 16, y: 13.5 * 16 }];
              benchRouteFrom = [{ x: 28.2 * 16, y: 15.0 * 16 }];
              initTimer = 2.8;
            }
          } else if (this.zoneDef.id === 'plaza') {
            if (lm.id === 'npc_vendor') {
              patrolBounds = { minX: 8.5 * 16, maxX: 11.5 * 16, minY: 12.8 * 16, maxY: 13.5 * 16 };
              initTimer = 2.2;
            } else if (lm.id === 'npc_blacksmith') {
              patrolBounds = { minX: 35.0 * 16, maxX: 37.3 * 16, minY: 12.8 * 16, maxY: 13.5 * 16 };
              initTimer = 2.8;
            } else if (lm.id === 'npc_driver') {
              patrolBounds = { minX: 12.0 * 16, maxX: 15.6 * 16, minY: 16.2 * 16, maxY: 20.6 * 16 };
              initTimer = 2.4;
            } else if (lm.id === 'npc_critic') {
              patrolBounds = { minX: 16.8 * 16, maxX: 19.2 * 16, minY: 17.5 * 16, maxY: 22.8 * 16 };
              benchSeatIndex = 0;
              benchRouteTo = [
                { x: 14.0 * 16, y: 22.8 * 16 },
                { x: 14.0 * 16, y: 27.4 * 16 },
                { x: 17.4 * 16, y: 27.4 * 16 },
              ];
              benchRouteFrom = [
                { x: 17.4 * 16, y: 27.4 * 16 },
                { x: 14.0 * 16, y: 27.4 * 16 },
                { x: 14.0 * 16, y: 22.8 * 16 },
              ];
              initTimer = 4.5;
            } else if (lm.id === 'npc_mayor') {
              patrolBounds = { minX: 28.8 * 16, maxX: 31.2 * 16, minY: 17.5 * 16, maxY: 22.8 * 16 };
              benchSeatIndex = 2;
              benchRouteTo = [
                { x: 31.2 * 16, y: 22.8 * 16 },
                { x: 33.5 * 16, y: 26.8 * 16 },
                { x: 29.4 * 16, y: 27.4 * 16 },
              ];
              benchRouteFrom = [
                { x: 29.4 * 16, y: 27.4 * 16 },
                { x: 33.5 * 16, y: 26.8 * 16 },
                { x: 31.2 * 16, y: 22.8 * 16 },
              ];
              initTimer = 2.0;
            }
          }

          this.animatedNpcs.push({
            landmarkId: lm.id,
            sheetKey,
            sprite,
            shadow,
            talkBubble,
            talkTimer: 0,
            baseX: x,
            baseY: y,
            baseW: dw,
            baseH: dh,
            phase: x * 0.07 + y * 0.03,
            facing: { x: 0, y: 1 },
            walkTimer: 0,
            stepDustTimer: 0.2,
            greetCooldown: 0,
            hopAnim: 0,
            state: 'idle',
            stateTimer: initTimer,
            targetX: x,
            targetY: y,
            waypoints: [],
            patrolBounds,
            benchSeatIndex,
            benchRouteTo,
            benchRouteFrom,
          });
        } else {
          const isBuilding = lm.spriteKey.startsWith('building_');
          const sprite = this.add
            .image(x, y, lm.spriteKey)
            .setOrigin(0.5, isBuilding ? 1 : 0.88)
            .setDisplaySize(dw, dh);
          sprite.setDepth(y);

          if (lm.spriteKey === 'building_blacksmith') {
            // Live 4-frame flickering forge fire inside the brick hearth arch
            const fireX = x + dw * 0.19;
            const fireY = y - dh * 0.25;
            const fireImg = this.add
              .image(fireX, fireY, 'fx_fire_0')
              .setOrigin(0.5, 1)
              .setDisplaySize(18, 18)
              .setDepth(y + 2);
            this.animatedWorldSprites.push({
              img: fireImg,
              prefix: 'fx_fire_',
              frames: 4,
              fps: 9.5,
            });
            this.addWarmGlow(fireX, fireY - 6, 72, y + 18, 0xff7a2f, 0.34);
            this.chimneyEmitters.push({
              x: x + dw * 0.21,
              y: y - dh * 0.94,
              depth: y + 30,
              timer: 0.4,
            });
          } else if (lm.spriteKey === 'building_eatery') {
            // Warm glowing Karinderya serving-window lanterns & cozy cooking chimney smoke
            this.addWarmGlow(x - dw * 0.26, y - dh * 0.34, 46, y + 14, 0xffcc5c, 0.26);
            this.addWarmGlow(x - dw * 0.12, y - dh * 0.34, 46, y + 14, 0xffcc5c, 0.26);
            this.chimneyEmitters.push({
              x: x + dw * 0.3,
              y: y - dh * 0.94,
              depth: y + 30,
              timer: 0.6,
            });
          }
        }
      }

      if (lm.solid) {
        const bw = lm.spriteKey.startsWith('building_') ? Math.round(dw * 0.86) : Math.min(dw * 0.72, 76);
        const bh = lm.spriteKey.startsWith('building_') ? Math.round(dh * 0.44) : Math.min(dh * 0.36, 30);
        this.solidRects.push(new Phaser.Geom.Rectangle(x - bw / 2, y - bh, bw, bh));
      }
    }
  }

  private addWarmGlow(
    x: number,
    y: number,
    size: number,
    depth: number,
    tint = 0xffcf6e,
    baseAlpha = 0.26
  ): void {
    const img = this.add
      .image(x, y, 'fx_light_glow')
      .setDisplaySize(size, size)
      .setTint(tint)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(baseAlpha)
      .setDepth(depth);
    this.glowHalos.push({
      img,
      baseAlpha,
      baseSize: size,
      phase: x * 0.03 + y * 0.02,
    });
  }

  private addWaterRipple(
    x: number,
    y: number,
    w: number,
    h: number,
    depth: number,
    phase: number,
    speed: number
  ): void {
    const img = this.add
      .image(x, y, 'fx_water_ripple')
      .setDisplaySize(w, h)
      .setAlpha(0.55)
      .setDepth(depth);
    this.waterRipples.push({ img, baseW: w, baseH: h, phase, speed });
  }

  private buildWorldSeats(): void {
    this.worldSeats = [];
    this.seatOccupiedBy.clear();
    if (this.zoneDef.id === 'farm') {
      // Wooden bench right below Grandma's Eatery porch (pixel-verified from farm_bench_grid.png)
      this.solidRects.push(new Phaser.Geom.Rectangle(10.1 * 16, 14.7 * 16, 3.9 * 16, 0.9 * 16));
      this.worldSeats.push(
        {
          index: 0,
          x: 11.2 * 16,
          y: 15.35 * 16,
          standY: 16.4 * 16,
          facing: 'down',
          label: 'Sit on Porch Bench',
        },
        {
          index: 1,
          x: 13.0 * 16,
          y: 15.35 * 16,
          standY: 16.4 * 16,
          facing: 'down',
          label: 'Sit on Porch Bench',
        }
      );
    } else if (this.zoneDef.id === 'plaza') {
      // Left & Right wooden park benches flanking the Community Notice Board (solids already in zones.ts)
      this.worldSeats.push(
        {
          index: 0,
          x: 17.4 * 16,
          y: 26.55 * 16,
          standY: 27.4 * 16,
          facing: 'down',
          label: 'Sit on Plaza Bench',
        },
        {
          index: 1,
          x: 18.9 * 16,
          y: 26.55 * 16,
          standY: 27.4 * 16,
          facing: 'down',
          label: 'Sit on Plaza Bench',
        },
        {
          index: 2,
          x: 29.4 * 16,
          y: 26.55 * 16,
          standY: 27.4 * 16,
          facing: 'down',
          label: 'Sit on Plaza Bench',
        },
        {
          index: 3,
          x: 30.9 * 16,
          y: 26.55 * 16,
          standY: 27.4 * 16,
          facing: 'down',
          label: 'Sit on Plaza Bench',
        }
      );
    } else if (this.zoneDef.id === 'barrio') {
      // 2 Wooden Barrio Courtyard Benches flanking the central cobblestone circle
      this.worldSeats.push(
        {
          index: 0,
          x: 20.8 * 16,
          y: 12.6 * 16,
          standY: 13.6 * 16,
          facing: 'down',
          label: 'Sit on Barrio Bench',
        },
        {
          index: 1,
          x: 22.2 * 16,
          y: 12.6 * 16,
          standY: 13.6 * 16,
          facing: 'down',
          label: 'Sit on Barrio Bench',
        },
        {
          index: 2,
          x: 26.8 * 16,
          y: 12.6 * 16,
          standY: 13.6 * 16,
          facing: 'down',
          label: 'Sit on Barrio Bench',
        },
        {
          index: 3,
          x: 28.2 * 16,
          y: 12.6 * 16,
          standY: 13.6 * 16,
          facing: 'down',
          label: 'Sit on Barrio Bench',
        }
      );
    }
  }

  private buildPlacedBuildings(): void {
    for (const obj of this.placedBuildingObjs) {
      obj.destroy();
    }
    this.placedBuildingObjs = [];
    this.buildingSolids = [];
    if (this.zoneDef.id !== 'farm') return;

    const isAfternoon = GameBus.gsm.state.phase === 'afternoon';
    this.lastBuildingCount = GameBus.gsm.state.buildings.length;
    for (const b of GameBus.gsm.state.buildings) {
      const def = FARM_BUILDINGS[b.kind];
      const cx = (b.tx + def.tileW / 2) * 16;
      const by = (b.ty + def.tileH) * 16;

      const apron = this.add
        .image(cx, by + 4, 'fx_dirt_apron')
        .setDisplaySize(def.tileW * 16 + 10, b.kind === 'well' ? 18 : 26)
        .setDepth(1);
      const shadowKey = b.kind === 'well' ? 'fx_shadow' : 'fx_building_shadow';
      const shadow = this.add
        .image(cx + (isAfternoon ? 5 : 3), by - 1, shadowKey)
        .setDisplaySize(def.displayW * 0.92, b.kind === 'well' ? 12 : 18)
        .setAlpha(0.84)
        .setDepth(Math.max(2, by - 2));
      const sprite = this.add
        .image(cx, by, def.spriteKey)
        .setOrigin(0.5, 0.94)
        .setDisplaySize(def.displayW, def.displayH)
        .setDepth(by);

      this.placedBuildingObjs.push(apron, shadow, sprite);
      this.buildingSolids.push(
        new Phaser.Geom.Rectangle(b.tx * 16 + 4, b.ty * 16 + 4, def.tileW * 16 - 8, def.tileH * 16 - 6)
      );
    }
  }

  private enterBuildMode(): void {
    const pb = GameBus.pendingBuild;
    if (!pb || this.zoneDef.id !== 'farm') return;
    const def = FARM_BUILDINGS[pb.kind];

    // Pick first valid open meadow spot
    let startTx = 31;
    let startTy = 8;
    const meadow = this.zoneDef.buildableBounds?.[0];
    if (meadow) {
      let found = false;
      for (let ty = meadow.y + 1; ty <= meadow.y + meadow.h - def.tileH && !found; ty++) {
        for (let tx = meadow.x + 1; tx <= meadow.x + meadow.w - def.tileW && !found; tx++) {
          if (GameBus.gsm.canPlaceBuildingAt(pb.kind, tx, ty).ok) {
            startTx = tx;
            startTy = ty;
            found = true;
          }
        }
      }
    }

    this.buildCursorTx = startTx;
    this.buildCursorTy = startTy;
    this.buildModeActive = true;
    this.buildPanX = (startTx + def.tileW / 2) * 16;
    this.buildPanY = (startTy + def.tileH / 2) * 16;

    this.cameras.main.stopFollow();
    this.cameras.main.centerOn(this.buildPanX, this.buildPanY);

    this.buildOverlayGfx = this.add.graphics().setDepth(9000);
    this.buildGhostSprite = this.add
      .image((startTx + def.tileW / 2) * 16, (startTy + def.tileH) * 16, def.spriteKey)
      .setOrigin(0.5, 0.94)
      .setDisplaySize(def.displayW, def.displayH)
      .setAlpha(0.76)
      .setDepth(9001);

    this.updateBuildPreview();
  }

  private updateBuildPreview(): void {
    const pb = GameBus.pendingBuild;
    const gfx = this.buildOverlayGfx;
    const ghost = this.buildGhostSprite;
    if (!pb || !gfx || !ghost) return;

    const def = FARM_BUILDINGS[pb.kind];
    const check = GameBus.gsm.canPlaceBuildingAt(pb.kind, this.buildCursorTx, this.buildCursorTy);

    gfx.clear();
    // Subtle yellow outlines around buildable meadows
    for (const z of this.zoneDef.buildableBounds ?? []) {
      gfx.fillStyle(0xfff2a6, 0.12);
      gfx.fillRect(z.x * 16, z.y * 16, z.w * 16, z.h * 16);
      gfx.lineStyle(1, 0xffe89c, 0.55);
      gfx.strokeRect(z.x * 16 + 0.5, z.y * 16 + 0.5, z.w * 16 - 1, z.h * 16 - 1);
    }

    const bx = this.buildCursorTx * 16;
    const by = this.buildCursorTy * 16;
    const bw = def.tileW * 16;
    const bh = def.tileH * 16;
    const color = check.ok ? 0x3cd070 : 0xff5252;

    gfx.fillStyle(color, 0.3);
    gfx.fillRect(bx, by, bw, bh);
    gfx.lineStyle(1, color, 0.95);
    gfx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    // Individual footprint grid cells
    gfx.lineStyle(1, color, 0.45);
    for (let cx = 1; cx < def.tileW; cx++) {
      gfx.lineBetween(bx + cx * 16, by, bx + cx * 16, by + bh);
    }
    for (let cy = 1; cy < def.tileH; cy++) {
      gfx.lineBetween(bx, by + cy * 16, bx + bw, by + cy * 16);
    }

    ghost
      .setPosition(bx + bw / 2, by + bh)
      .setTint(check.ok ? 0xa8ffbe : 0xff9999);

    GameBus.onBuildModeChanged?.({
      kind: def.kind,
      name: def.name,
      valid: check.ok,
      reason: check.reason,
    });
  }

  private confirmBuildPlacement(): void {
    const pb = GameBus.pendingBuild;
    if (!pb || !this.buildModeActive) return;
    const def = FARM_BUILDINGS[pb.kind];
    const res = GameBus.gsm.constructBuilding(pb.kind, pb.mode, this.buildCursorTx, this.buildCursorTy);
    if (!res.ok) {
      GameBus.audio.play('error');
      GameBus.toast(res.message);
      this.updateBuildPreview();
      return;
    }

    GameBus.audio.play('fanfare');
    const cx = (this.buildCursorTx + def.tileW / 2) * 16;
    const by = (this.buildCursorTy + def.tileH) * 16;
    for (let i = -2; i <= 2; i++) {
      this.spawnDustPuff(cx + i * 16, by, 0xfff0c8);
    }
    this.spawnBurst(cx, by - 26, 0xffe066, 12, 34);
    this.cameras.main.shake(90, 0.0028);
    GameBus.toast(res.message);
    this.exitBuildMode();
    this.buildPlacedBuildings();
    this.rebuildAnimals();
  }

  private cancelBuildPlacement(): void {
    if (!this.buildModeActive) return;
    GameBus.audio.play('click');
    GameBus.toast('Cancelled building placement.');
    this.exitBuildMode();
  }

  private exitBuildMode(): void {
    GameBus.pendingBuild = null;
    this.buildModeActive = false;
    this.buildOverlayGfx?.destroy();
    this.buildOverlayGfx = undefined;
    this.buildGhostSprite?.destroy();
    this.buildGhostSprite = undefined;
    GameBus.onBuildModeChanged?.(null);
    this.cameras.main.startFollow(this.player, false, 0.14, 0.14);
  }

  private buildPortalLabels(): void {
    const worldW = this.zoneDef.cols * 16;
    const worldH = this.zoneDef.rows * 16;
    for (const pt of this.zoneDef.portals) {
      const cx = Phaser.Math.Clamp((pt.tx + pt.w / 2) * 16, 48, worldW - 52);
      const cy = Phaser.Math.Clamp((pt.ty + pt.h / 2) * 16, 18, worldH - 18);
      const label = pt.label.replace('To ', '› ');
      const t = this.add
        .text(cx, cy, label, {
          fontFamily: 'Pixelify Sans, sans-serif',
          fontSize: '9px',
          color: '#fff2cf',
          stroke: '#24140c',
          strokeThickness: 3,
          resolution: 2,
        })
        .setOrigin(0.5, 0.5)
        .setAlpha(0)
        .setDepth(9500);
      this.portalLabels.push({ text: t, x: cx, y: cy });
    }
  }

  private buildAtmosphere(worldW: number, worldH: number): void {
    // 1. Cohesive day-phase color grading + ADD-mode evening light boost
    const phase = GameBus.gsm.state.phase;
    const tintColor = phase === 'morning' ? 0xfff3cf : phase === 'afternoon' ? 0xffb85c : 0x24163d;
    const tintAlpha = phase === 'morning' ? 0 : phase === 'afternoon' ? 0.055 : 0.22;
    if (tintAlpha > 0) {
      this.add
        .rectangle(480, 270, 960, 540, tintColor, tintAlpha)
        .setScrollFactor(0)
        .setDepth(9600);
    }
    if (phase === 'evening') {
      for (const halo of this.glowHalos) {
        halo.baseAlpha = Math.min(0.88, halo.baseAlpha * 1.9);
        halo.baseSize = Math.round(halo.baseSize * 1.32);
        halo.img.setDisplaySize(halo.baseSize, halo.baseSize).setAlpha(halo.baseAlpha);
      }
    }

    // 2. Per-zone ambient living elements
    if (this.zoneDef.id === 'farm' || this.zoneDef.id === 'barrio') {
      // Drifting golden sunlit pollen motes
      for (let i = 0; i < 12; i++) {
        const mx = Phaser.Math.Between(64, worldW - 64);
        const my = Phaser.Math.Between(80, worldH - 80);
        const dot = this.add.rectangle(mx, my, 2, 2, 0xfff0b0, 0.5).setDepth(9200);
        this.ambientMotes.push({
          obj: dot,
          baseX: mx,
          baseY: my,
          vx: 0.5 + Math.random() * 0.6,
          vy: 0.4 + Math.random() * 0.5,
          phase: Math.random() * Math.PI * 2,
          kind: 'pollen',
        });
      }
      // 3 flapping pixel butterflies around flowers and yards
      const bfSpots =
        this.zoneDef.id === 'barrio'
          ? [
              { x: 19 * 16, y: 11 * 16, tint: 0xffd166 },
              { x: 29 * 16, y: 24 * 16, tint: 0xff9ec4 },
              { x: 11 * 16, y: 27 * 16, tint: 0xfff3d4 },
            ]
          : [
              { x: 18 * 16, y: 17 * 16, tint: 0xffd166 },
              { x: 34 * 16, y: 13 * 16, tint: 0xfff3d4 },
              { x: 12 * 16, y: 23 * 16, tint: 0xffb38a },
            ];
      for (const b of bfSpots) {
        const img = this.add
          .image(b.x, b.y, 'fx_butterfly_0')
          .setDisplaySize(8, 6)
          .setTint(b.tint)
          .setDepth(9300);
        this.ambientCritters.push({
          img,
          homeX: b.x,
          homeY: b.y,
          radiusX: Phaser.Math.Between(22, 42),
          radiusY: Phaser.Math.Between(14, 24),
          speed: 0.8 + Math.random() * 0.5,
          phase: Math.random() * Math.PI * 2,
          flapSpeed: 10 + Math.random() * 4,
          isDragonfly: false,
        });
      }
    } else if (this.zoneDef.id === 'plaza') {
      // Gentle drifting fiesta pollen
      for (let i = 0; i < 8; i++) {
        const mx = Phaser.Math.Between(80, worldW - 80);
        const my = Phaser.Math.Between(80, worldH - 80);
        const dot = this.add.rectangle(mx, my, 2, 2, 0xffe8a3, 0.45).setDepth(9200);
        this.ambientMotes.push({
          obj: dot,
          baseX: mx,
          baseY: my,
          vx: 0.55 + Math.random() * 0.4,
          vy: 0.35 + Math.random() * 0.3,
          phase: Math.random() * Math.PI * 2,
          kind: 'pollen',
        });
      }
    } else if (this.zoneDef.id === 'forest') {
      // forest_map already has rich hand-painted sunlit god-rays — layer drifting leaves & ADD fireflies
      for (let i = 0; i < 12; i++) {
        const lx = Phaser.Math.Between(90, worldW - 90);
        const ly = Phaser.Math.Between(80, worldH - 120);
        const leaf = this.add.image(lx, ly, 'fx_leaf').setDisplaySize(6, 4).setAlpha(0.75).setDepth(9100);
        this.ambientMotes.push({
          obj: leaf,
          baseX: lx,
          baseY: ly,
          vx: 0.65 + Math.random() * 0.45,
          vy: 0.5 + Math.random() * 0.4,
          phase: Math.random() * Math.PI * 2,
          kind: 'leaf',
        });
      }
      // Gently pulsing warm-gold fireflies with additive bloom
      for (let i = 0; i < 12; i++) {
        const fx = Phaser.Math.Between(100, worldW - 100);
        const fy = Phaser.Math.Between(120, worldH - 96);
        const sp = this.add
          .image(fx, fy, 'fx_sparkle')
          .setDisplaySize(5, 5)
          .setTint(0xffe88c)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.65)
          .setDepth(9300);
        this.ambientMotes.push({
          obj: sp,
          baseX: fx,
          baseY: fy,
          vx: 0.5 + Math.random() * 0.6,
          vy: 0.4 + Math.random() * 0.5,
          phase: Math.random() * Math.PI * 2,
          kind: 'firefly',
        });
      }
    } else if (this.zoneDef.id === 'river') {
      // Flowing translucent river current shimmer bars drifting gently west-to-east
      for (let i = 0; i < 18; i++) {
        const cx = Phaser.Math.Between(24, worldW - 24);
        const cy = Phaser.Math.Between(368, 502);
        const bar = this.add
          .rectangle(cx, cy, Phaser.Math.Between(10, 22), 2, 0xd8f8ff, 0.36)
          .setDepth(1.4);
        this.ambientMotes.push({
          obj: bar,
          baseX: cx,
          baseY: cy,
          vx: 7 + Math.random() * 6,
          vy: 0,
          phase: Math.random() * Math.PI * 2,
          kind: 'current',
        });
      }
      // Shimmering pixel water sun-glints across the turquoise river
      for (let i = 0; i < 14; i++) {
        let gx = Phaser.Math.Between(48, worldW - 48);
        if (gx > 324 && gx < 444) gx = gx < 384 ? gx - 96 : gx + 96;
        const gy = Phaser.Math.Between(372, 496);
        const g = this.add
          .rectangle(gx, gy, Phaser.Math.Between(3, 6), 2, 0xf2fdff, 0.58)
          .setDepth(1.5);
        this.ambientMotes.push({
          obj: g,
          baseX: gx,
          baseY: gy,
          vx: 0,
          vy: 0,
          phase: Math.random() * Math.PI * 2,
          kind: 'glint',
        });
      }
      // Subtle shoreline foam pulse glints on left & right of pier
      for (const sx of [96, 178, 256, 510, 594, 676]) {
        const g = this.add.rectangle(sx, 360, 12, 2, 0xffffff, 0.48).setDepth(1.5);
        this.ambientMotes.push({
          obj: g,
          baseX: sx,
          baseY: 360,
          vx: 0,
          vy: 0,
          phase: sx * 0.02,
          kind: 'glint',
        });
      }
      // 2 darting teal-amber dragonflies near reeds & dock
      const dfSpots = [
        { x: 14 * 16, y: 21 * 16, tint: 0x7ce6e0 },
        { x: 30 * 16, y: 21 * 16, tint: 0xffc86b },
      ];
      for (const d of dfSpots) {
        const img = this.add
          .image(d.x, d.y, 'fx_butterfly_0')
          .setDisplaySize(8, 5)
          .setTint(d.tint)
          .setDepth(9300);
        this.ambientCritters.push({
          img,
          homeX: d.x,
          homeY: d.y,
          radiusX: 44,
          radiusY: 16,
          speed: 1.9,
          phase: Math.random() * Math.PI * 2,
          flapSpeed: 18,
          isDragonfly: true,
        });
      }
    }

    // 3. Slow drifting soft cumulus cloud shadows on sunny outdoor zones
    if (this.zoneDef.id !== 'forest' && GameBus.gsm.state.weather !== 'rainy') {
      const specs = [
        { x: 110, y: 120, w: 230, h: 132, sx: 8.5, sy: -2.2 },
        { x: 420, y: 290, w: 268, h: 152, sx: 10.2, sy: -2.8 },
        { x: 680, y: 410, w: 224, h: 128, sx: 7.4, sy: -2.0 },
      ];
      for (const s of specs) {
        const img = this.add
          .image(s.x, s.y, 'fx_cloud_shadow')
          .setDisplaySize(s.w, s.h)
          .setAlpha(0.052)
          .setDepth(8400);
        this.cloudShadows.push({ img, speedX: s.sx, speedY: s.sy });
      }
    }
  }

  private spawnBurst(x: number, y: number, color: number, count: number, spread = 18): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const dist = Phaser.Math.Between(Math.round(spread * 0.5), spread);
      const px = this.add.rectangle(x, y, 2, 2, color, 1).setDepth(9800);
      this.tweens.add({
        targets: px,
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist - 5,
        alpha: 0,
        duration: Phaser.Math.Between(280, 460),
        onComplete: () => px.destroy(),
      });
    }
  }

  private rebuildAnimals(): void {
    for (const a of this.animalEntities) {
      a.sprite.destroy();
      a.shadow.destroy();
      a.badgeIcon.destroy();
    }
    this.animalEntities = [];
    this.buildAnimals();
  }

  private buildAnimals(): void {
    for (const data of GameBus.gsm.state.animals) {
      const sheetKey =
        data.species === 'chicken'
          ? 'chicken_sheet'
          : data.species === 'pig'
            ? 'pig_sheet'
            : 'goat_sheet';
      const size = data.species === 'chicken' ? 22 : data.species === 'pig' ? 38 : 34;
      const shW = data.species === 'chicken' ? 14 : 24;
      const shH = data.species === 'chicken' ? 5 : 8;
      const shadow = this.add.image(data.x, data.y + 3, 'fx_shadow').setDisplaySize(shW, shH);
      const sprite = this.add.image(data.x, data.y, sheetKey, 0).setOrigin(0.5, 0.85).setDisplaySize(size, size);
      const badgeIcon = this.add
        .image(data.x, data.y - size * 0.9, 'fx_feed_pip')
        .setDisplaySize(12, 12)
        .setOrigin(0.5, 1)
        .setVisible(false);
      this.animalEntities.push({
        data,
        sprite,
        shadow,
        badgeIcon,
        baseSize: size,
        phase: Math.random() * Math.PI * 2,
        peckTimer: Phaser.Math.Between(1800, 4200),
        peckAnim: 0,
        moveTimer: Phaser.Math.Between(1200, 3200),
        dirX: 0,
        dirY: 0,
      });
    }
  }

  private buildResourceNodes(): void {
    const isRainy = GameBus.gsm.state.weather === 'rainy';
    const treeHits = getAxeHitsRequired(GameBus.gsm.state.upgrades.axe);
    const oreHits = getPickaxeHitsRequired(GameBus.gsm.state.upgrades.pickaxe);

    const isAfternoon = GameBus.gsm.state.phase === 'afternoon';
    const castShiftX = isAfternoon ? 7 : 4;
    const castShiftY = isAfternoon ? 3 : 2;

    for (const sp of this.zoneDef.forageSpawns) {
      if (sp.rainOnly && !isRainy) continue;

      if (sp.kind === 'saba_banana') {
        const regrow = GameBus.gsm.state.bananaRegrowDays[sp.id] ?? 0;
        const depleted = regrow > 0;
        const x = sp.tx * 16 + 8;
        const y = sp.ty * 16 + 15;
        this.add.image(x + castShiftX, y + castShiftY, 'fx_cast_shadow').setDisplaySize(32, 11).setAlpha(0.7).setDepth(y - 3);
        const shadow = this.add.image(x, y + 1, 'fx_shadow').setDisplaySize(26, 8).setDepth(y - 2);
        const sprite = this.add
          .image(x, y, depleted ? 'nature_tree_banana_empty' : 'nature_tree_banana_fruiting')
          .setOrigin(0.5, 0.92)
          .setDisplaySize(54, 64)
          .setDepth(y);
        this.swayingProps.push({ img: sprite, baseW: 54, baseH: 64, phase: x * 0.05 + y * 0.03, amp: 0.018 });
        const solidRect = new Phaser.Geom.Rectangle(x - 7, y - 10, 14, 10);
        this.solidRects.push(solidRect);
        this.nodes.push({
          id: sp.id,
          kind: 'banana_tree',
          itemId: 'saba_banana',
          x,
          y,
          sprite,
          shadow,
          label: 'Harvest Saba Banana',
          hitCount: 0,
          maxHits: 1,
          depleted,
          solidRect,
        });
        continue;
      }

      if (sp.kind === 'tamarind' || sp.kind === 'coconut') {
        const regrowMap =
          sp.kind === 'tamarind' ? GameBus.gsm.state.tamarindRegrowDays : GameBus.gsm.state.coconutRegrowDays;
        const depleted = (regrowMap[sp.id] ?? 0) > 0;
        const x = sp.tx * 16 + 8;
        const y = sp.ty * 16 + 15;
        const isTamarind = sp.kind === 'tamarind';
        const dw = isTamarind ? 58 : 56;
        const dh = isTamarind ? 68 : 72;
        const tex = isTamarind
          ? depleted
            ? 'nature_tree_tamarind_empty'
            : 'nature_tree_tamarind_fruiting'
          : depleted
            ? 'nature_tree_coconut_empty'
            : 'nature_tree_coconut_fruiting';
        this.add.image(x + castShiftX, y + castShiftY, 'fx_cast_shadow').setDisplaySize(36, 12).setAlpha(0.72).setDepth(y - 3);
        const shadow = this.add.image(x, y + 1, 'fx_shadow').setDisplaySize(28, 9).setDepth(y - 2);
        const sprite = this.add
          .image(x, y, tex)
          .setOrigin(0.5, 0.92)
          .setDisplaySize(dw, dh)
          .setDepth(y);
        this.swayingProps.push({ img: sprite, baseW: dw, baseH: dh, phase: x * 0.05 + y * 0.03, amp: isTamarind ? 0.015 : 0.02 });
        const solidRect = new Phaser.Geom.Rectangle(x - 7, y - 10, 14, 10);
        this.solidRects.push(solidRect);
        this.nodes.push({
          id: sp.id,
          kind: 'fruit_tree',
          itemId: sp.kind,
          x,
          y,
          sprite,
          shadow,
          label: isTamarind ? 'Harvest Sampalok (Tamarind)' : 'Harvest Niyog (Coconut)',
          hitCount: 0,
          maxHits: 1,
          depleted,
          solidRect,
        });
        continue;
      }

      if (GameBus.gsm.state.foragedToday.includes(sp.id)) continue;
      const x = sp.tx * 16 + 8;
      const y = sp.ty * 16 + 12;
      const isKabute = sp.kind === 'kabute';
      const tex = isKabute ? 'nature_forage_kabute' : `item_${sp.kind}`;
      const dw = isKabute ? 24 : sp.kind === 'river_clam' ? 18 : 20;
      const dh = isKabute ? 20 : dw;
      const shW = isKabute ? 18 : sp.kind === 'river_clam' ? 14 : 15;
      const isClam = sp.kind === 'river_clam';
      const shadow = this.add.image(x, y + 1, 'fx_shadow').setDisplaySize(shW, 6).setDepth(y - 1);
      const sprite = this.add
        .image(x, isClam ? y + 4 : y, tex)
        .setOrigin(0.5, 0.88)
        .setDisplaySize(dw, dh)
        .setDepth(y);
      this.nodes.push({
        id: sp.id,
        kind: 'forage',
        itemId: sp.kind,
        x,
        y,
        sprite,
        shadow,
        label: isKabute ? (isRainy ? 'Forage Wild Kabute (2× Rain Bonus)' : 'Forage Wild Kabute') : `Forage ${ITEMS[sp.kind].name}`,
        hitCount: 0,
        maxHits: 1,
        depleted: false,
      });
    }

    for (const sp of this.zoneDef.scavengeSpawns) {
      if (sp.kind === 'hardwood') {
        const regrow = GameBus.gsm.state.treeRegrowDays[sp.id] ?? 0;
        const depleted = regrow > 0;
        const x = sp.tx * 16 + 8;
        const y = sp.ty * 16 + 15;
        if (!depleted) {
          this.add.image(x + castShiftX, y + castShiftY + 1, 'fx_cast_shadow').setDisplaySize(40, 13).setAlpha(0.74).setDepth(y - 3);
        }
        const shadow = this.add
          .image(x, y + 2, 'fx_shadow')
          .setDisplaySize(depleted ? 22 : 34, depleted ? 7 : 10)
          .setDepth(y - 2);
        const sprite = this.add
          .image(x, y, depleted ? 'nature_tree_stump' : 'nature_tree_narra')
          .setOrigin(0.5, 0.92)
          .setDisplaySize(depleted ? 30 : 56, depleted ? 26 : 68)
          .setDepth(y);
        let solidRect: Phaser.Geom.Rectangle | undefined;
        if (!depleted) {
          this.swayingProps.push({ img: sprite, baseW: 56, baseH: 68, phase: x * 0.04 + y * 0.02, amp: 0.015 });
          solidRect = new Phaser.Geom.Rectangle(x - 8, y - 12, 16, 12);
          this.solidRects.push(solidRect);
        }
        this.nodes.push({
          id: sp.id,
          kind: 'tree',
          itemId: 'hardwood',
          x,
          y,
          sprite,
          shadow,
          label: 'Chop Narra Tree',
          hitCount: 0,
          maxHits: treeHits,
          depleted,
          solidRect,
        });
        continue;
      }

      if (GameBus.gsm.state.scavengedToday.includes(sp.id)) continue;
      const x = sp.tx * 16 + 8;
      const y = sp.ty * 16 + 14;
      const tex = sp.kind === 'bamboo' ? 'nature_bamboo' : sp.kind === 'river_ore' ? 'nature_river_ore' : 'nature_ore';
      const dw = sp.kind === 'bamboo' ? 36 : sp.kind === 'river_ore' ? 36 : 34;
      const dh = sp.kind === 'bamboo' ? 46 : sp.kind === 'river_ore' ? 34 : 32;
      const shadow = this.add.image(x, y + 2, 'fx_shadow').setDisplaySize(26, 8).setDepth(y - 1);
      const sprite = this.add
        .image(x, y, tex)
        .setOrigin(0.5, 0.9)
        .setDisplaySize(dw, dh)
        .setDepth(y);
      this.nodes.push({
        id: sp.id,
        kind: 'scavenge',
        itemId: sp.kind,
        x,
        y,
        sprite,
        shadow,
        label: `Gather ${ITEMS[sp.kind].name}`,
        hitCount: 0,
        maxHits: sp.kind === 'iron_scrap' || sp.kind === 'river_ore' ? oreHits : 2,
        depleted: false,
      });
    }
  }

  private buildEnemies(): void {
    for (const sp of this.zoneDef.enemySpawns) {
      const x = sp.tx * 16 + 8;
      const y = sp.ty * 16 + 10;
      const maxHp = sp.species === 'wild_boar' ? 48 : sp.species === 'river_crab' ? 34 : 24;
      const size = sp.species === 'wild_boar' ? 46 : sp.species === 'jungle_fowl' ? 28 : 32;
      const shW = sp.species === 'wild_boar' ? 30 : sp.species === 'jungle_fowl' ? 16 : 22;
      const shH = sp.species === 'wild_boar' ? 9 : sp.species === 'jungle_fowl' ? 6 : 7;
      const sheetKey =
        sp.species === 'wild_boar'
          ? 'boar_sheet'
          : sp.species === 'jungle_fowl'
            ? 'fowl_sheet'
            : 'crab_sheet';
      const shadow = this.add.image(x, y + 3, 'fx_shadow').setDisplaySize(shW, shH);
      const sprite = this.add
        .image(x, y, sheetKey, 0)
        .setOrigin(0.5, 0.85)
        .setDisplaySize(size, size);
      const hpBar = this.add.rectangle(x, y - size * 0.72, 24, 3, 0xe35240).setOrigin(0.5, 0.5).setVisible(false);
      this.enemies.push({
        id: sp.id,
        species: sp.species,
        sprite,
        shadow,
        hpBar,
        baseSize: size,
        phase: Math.random() * Math.PI * 2,
        hp: maxHp,
        maxHp,
        homeX: x,
        homeY: y,
        vx: 0,
        vy: 0,
        state: 'patrol',
        stateTimer: Phaser.Math.Between(1000, 2200),
        hitFlash: 0,
        targetX: x,
        targetY: y,
      });
    }
  }

  update(_time: number, delta: number): void {
    const rawDt = Math.min(delta, 50) / 1000;
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
      return;
    }
    const dt = rawDt;
    this.animTime += dt;
    this.actionPunchTimer = Math.max(0, this.actionPunchTimer - dt);
    this.holdSweepCooldown = Math.max(0, this.holdSweepCooldown - dt);
    if (this.playerActionState) {
      this.playerActionState.timer += dt;
      if (this.playerActionState.timer >= this.playerActionState.duration) {
        this.playerActionState = null;
      }
    }

    // Sea-Pearl Ring passive stamina regeneration outdoors
    const regenRate = GameBus.gsm.getDerivedGearStats().staminaRegenPerSec;
    if (regenRate > 0 && GameBus.gsm.state.stamina < GameBus.gsm.state.maxStamina) {
      this.staminaRegenAcc += regenRate * dt;
      if (this.staminaRegenAcc >= 1) {
        const gain = Math.floor(this.staminaRegenAcc);
        this.staminaRegenAcc -= gain;
        GameBus.gsm.state.stamina = Math.min(
          GameBus.gsm.state.maxStamina,
          GameBus.gsm.state.stamina + gain
        );
        GameBus.gsm.emit();
      }
    }

    // Ambient Plaza Panday anvil sparks (638, 206)
    if (this.zoneDef.id === 'plaza') {
      this.anvilSparkTimer -= dt;
      if (this.anvilSparkTimer <= 0) {
        this.anvilSparkTimer = 1.8 + Math.random() * 1.4;
        this.playActionFx('fx_anvil_spark', 638, 206, 20, 20, 0xffd166);
      }
    }

    // Ambient Riverbank Mang Toto idle bobbing fishing line
    if (this.fisherLineGfx) {
      this.fisherLineGfx.clear();
      if (this.zoneDef.id === 'river') {
        const fisher = this.animatedNpcs.find((n) => n.landmarkId === 'npc_fisherman');
        if (fisher && fisher.state === 'idle' && fisher.sprite.y >= 380) {
          const rodTipX = fisher.sprite.x + 16;
          const rodTipY = fisher.sprite.y - 16;
          const bobX = Phaser.Math.Clamp(fisher.sprite.x + 34, 300, 466);
          const bobY = Math.max(404, fisher.sprite.y + 42) + Math.sin(this.animTime * 3.1) * 2;
          this.fisherLineGfx.lineStyle(1, 0xfff3dc, 0.72);
          this.fisherLineGfx.lineBetween(rodTipX, rodTipY, bobX, bobY);
          this.fisherLineGfx.fillStyle(0xe85545, 0.95);
          this.fisherLineGfx.fillRect(Math.round(bobX - 2), Math.round(bobY - 2), 4, 3);
          this.fisherLineGfx.fillStyle(0xffffff, 0.95);
          this.fisherLineGfx.fillRect(Math.round(bobX - 2), Math.round(bobY + 1), 4, 2);
        }
      }
    }

    this.updateWorldDrops(dt);

    // Animated water shimmer
    this.waterAnimTimer += delta;
    if (this.waterAnimTimer > 550 && this.waterTiles.length > 0) {
      this.waterAnimTimer = 0;
      this.waterFrame = 1 - this.waterFrame;
      const tex = this.waterFrame === 0 ? 'tiles_water_0' : 'tiles_water_1';
      for (const wt of this.waterTiles) wt.img.setTexture(tex, wt.frame).setDisplaySize(16, 16);
    }

    // Pixel-safe gentle tropical breeze breathing (zero runtime rotation = zero mixel shimmer!)
    for (let i = this.swayingProps.length - 1; i >= 0; i--) {
      const sp = this.swayingProps[i];
      if (!sp.img.active) {
        this.swayingProps.splice(i, 1);
        continue;
      }
      const wave = Math.sin(this.animTime * 1.7 + sp.phase);
      sp.img.setDisplaySize(
        Math.round(sp.baseW * (1 + wave * sp.amp * 0.7)),
        Math.round(sp.baseH * (1 - wave * sp.amp * 0.45))
      );
    }

    // Organic BlendModes.ADD warm lantern, window & forge hearth light-pool flicker
    for (let i = 0; i < this.glowHalos.length; i++) {
      const h = this.glowHalos[i];
      const pulse = Math.sin(this.animTime * 3.8 + h.phase);
      h.img.setAlpha(Math.max(0.06, h.baseAlpha + pulse * 0.045));
      const sz = Math.round(h.baseSize * (0.96 + pulse * 0.05));
      h.img.setDisplaySize(sz, sz);
    }

    // Pulsing concentric pixel water ripples (Plaza Fountain basins, Banga jar & River pier pilings)
    for (const r of this.waterRipples) {
      const cycle = ((this.animTime * r.speed + r.phase) % (Math.PI * 2)) / (Math.PI * 2);
      const scale = 0.65 + cycle * 0.65;
      r.img.setDisplaySize(Math.round(r.baseW * scale), Math.round(r.baseH * scale));
      r.img.setAlpha(Math.sin(cycle * Math.PI) * 0.68);
    }

    // Living-world butterflies & dragonflies
    for (const c of this.ambientCritters) {
      const ang = this.animTime * c.speed + c.phase;
      const nx = c.homeX + Math.cos(ang) * c.radiusX;
      const ny = c.homeY + Math.sin(ang * (c.isDragonfly ? 2 : 1.4)) * c.radiusY;
      c.img.setFlipX(nx < c.img.x);
      c.img.setPosition(nx, ny);
      c.img.setTexture(Math.floor(this.animTime * c.flapSpeed + c.phase) % 2 === 0 ? 'fx_butterfly_0' : 'fx_butterfly_1');
    }

    // Living-world pollen, fireflies, leaves, shimmering glints & flowing river current bars
    for (const m of this.ambientMotes) {
      if (m.kind === 'current') {
        const span = 736;
        const cx = 16 + (((m.baseX + this.animTime * m.vx) % span) + span) % span;
        m.obj.x = Math.round(cx);
        m.obj.y = m.baseY;
        // Fade cleanly behind the wooden pier deck (x: 332..436, y: 354..468)
        const behindDock = cx > 326 && cx < 442 && m.baseY > 352 && m.baseY < 470;
        const shimmer = 0.14 + (Math.sin(this.animTime * 2.2 + m.phase) + 1) * 0.16;
        m.obj.setAlpha(behindDock ? 0 : shimmer);
      } else if (m.kind === 'glint') {
        m.obj.setAlpha(0.16 + (Math.sin(this.animTime * 2.8 + m.phase) + 1) * 0.34);
      } else if (m.kind === 'firefly') {
        m.obj.x = m.baseX + Math.sin(this.animTime * m.vx + m.phase) * 14;
        m.obj.y = m.baseY + Math.cos(this.animTime * m.vy + m.phase) * 10;
        m.obj.setAlpha(0.18 + (Math.sin(this.animTime * 3.2 + m.phase) + 1) * 0.42);
      } else if (m.kind === 'leaf') {
        const drop = (this.animTime * 10 * m.vy + m.phase * 12) % 48;
        m.obj.x = m.baseX + Math.sin(this.animTime * 1.6 + m.phase) * 12;
        m.obj.y = m.baseY + drop;
        m.obj.setAlpha(drop > 38 ? (48 - drop) / 14 : 0.75);
      } else {
        m.obj.x = m.baseX + Math.sin(this.animTime * m.vx + m.phase) * 10;
        m.obj.y = m.baseY + Math.cos(this.animTime * m.vy + m.phase) * 7;
        m.obj.setAlpha(0.24 + (Math.sin(this.animTime * 2.4 + m.phase) + 1) * 0.25);
      }
    }

    // Drifting outdoor soft cloud shadows wrapping seamlessly across sunny zones
    for (const cs of this.cloudShadows) {
      cs.img.x += cs.speedX * dt;
      cs.img.y += cs.speedY * dt;
      if (cs.img.x > 768 + 160) cs.img.x = -160;
      if (cs.img.y < -100) cs.img.y = 512 + 100;
    }

    // Gently bobbing floating Riverbank lotus lily pads
    for (const lp of this.lilyPads) {
      lp.img.y = Math.round(lp.baseY + Math.sin(this.animTime * 2.1 + lp.phase) * 1.1);
    }

    // Soaring overhead Maya sparrows (Farm/Plaza/Barrio) & coastal terns (Riverbank)
    if (
      this.zoneDef.id !== 'forest' &&
      GameBus.gsm.state.weather !== 'rainy'
    ) {
      this.birdSpawnTimer -= dt;
      if (this.birdSpawnTimer <= 0 && this.overheadBirds.length < 3) {
        this.birdSpawnTimer = 7.0 + Math.random() * 5.0;
        const count = Math.random() < 0.45 ? 2 : 1;
        const startLeft = Math.random() < 0.5;
        const tint = this.zoneDef.id === 'river' ? 0xfafdff : 0x7c4e32;
        const baseY = Phaser.Math.Between(90, 390);
        for (let b = 0; b < count; b++) {
          const bx = startLeft ? -24 - b * 22 : 768 + 24 + b * 22;
          const by = baseY + b * 14;
          const vx = startLeft ? 54 + Math.random() * 16 : -(54 + Math.random() * 16);
          const vy = -10 + Math.random() * 20;
          const img = this.add
            .image(bx, by, 'fx_bird_0')
            .setDisplaySize(10, 6)
            .setTint(tint)
            .setFlipX(!startLeft)
            .setDepth(9350);
          const shadow = this.add
            .image(bx + 24, by + 32, 'fx_shadow')
            .setDisplaySize(10, 4)
            .setAlpha(0.25)
            .setDepth(2);
          this.overheadBirds.push({
            img,
            shadow,
            vx,
            vy,
            flapSpeed: 6.5 + Math.random() * 2.5,
            phase: Math.random() * Math.PI * 2,
          });
        }
      }
    }
    for (let i = this.overheadBirds.length - 1; i >= 0; i--) {
      const bird = this.overheadBirds[i];
      bird.img.x += bird.vx * dt;
      bird.img.y += bird.vy * dt;
      bird.shadow.setPosition(bird.img.x + 24, bird.img.y + 32);
      const frame = Math.floor(this.animTime * bird.flapSpeed + bird.phase) % 2;
      bird.img.setTexture(frame === 0 ? 'fx_bird_0' : 'fx_bird_1');
      if (bird.img.x < -80 || bird.img.x > 848 || bird.img.y < -80 || bird.img.y > 592) {
        bird.img.destroy();
        bird.shadow.destroy();
        this.overheadBirds.splice(i, 1);
      }
    }

    // Animated world overlays (Blacksmith 4-frame forge flames)
    for (const aw of this.animatedWorldSprites) {
      const f = Math.floor(this.animTime * aw.fps) % aw.frames;
      aw.img.setTexture(`${aw.prefix}${f}`);
    }

    // Cozy drifting pixel chimney smoke puffs (Eatery, Blacksmith & Barrio Residences)
    for (const em of this.chimneyEmitters) {
      em.timer -= dt;
      if (em.timer <= 0) {
        em.timer = 0.85 + Math.random() * 0.45;
        const puff = this.add
          .image(em.x + Phaser.Math.Between(-2, 2), em.y, Math.random() < 0.5 ? 'fx_smoke_0' : 'fx_smoke_1')
          .setDisplaySize(8, 7)
          .setAlpha(0.75)
          .setDepth(em.depth);
        this.tweens.add({
          targets: puff,
          x: puff.x + Phaser.Math.Between(6, 14),
          y: puff.y - Phaser.Math.Between(22, 34),
          displayWidth: 14,
          displayHeight: 12,
          alpha: 0,
          duration: 1850,
          ease: 'Sine.Out',
          onComplete: () => puff.destroy(),
        });
      }
    }

    // Fragrant kitchen window & blacksmith quenching-barrel steam wisps
    for (const sm of this.steamEmitters) {
      sm.timer -= dt;
      if (sm.timer <= 0) {
        sm.timer = sm.interval + Math.random() * 0.35;
        const wisp = this.add
          .image(sm.x + Phaser.Math.Between(-3, 3), sm.y, 'fx_steam')
          .setDisplaySize(7, 7)
          .setAlpha(0.56)
          .setDepth(sm.depth);
        this.tweens.add({
          targets: wisp,
          x: wisp.x + Phaser.Math.Between(-3, 4),
          y: wisp.y - Phaser.Math.Between(14, 22),
          displayWidth: 11,
          displayHeight: 11,
          alpha: 0,
          duration: 1350,
          ease: 'Sine.Out',
          onComplete: () => wisp.destroy(),
        });
      }
    }

    // Plaza grand fountain cascading droplets & blacksmith forge ember sparks
    this.ambientFxTimer -= dt;
    if (this.ambientFxTimer <= 0) {
      if (this.zoneDef.id === 'plaza') {
        this.ambientFxTimer = 0.22;
        // Grand 3-tier fountain sparkling water drops & top plume flecks
        const isTopPlume = Math.random() < 0.4;
        const fx = isTopPlume ? 384 + Phaser.Math.Between(-5, 5) : 384 + Phaser.Math.Between(-28, 28);
        const fy = isTopPlume ? 206 + Phaser.Math.Between(-3, 4) : 268 + Phaser.Math.Between(-10, 12);
        const drop = this.add.rectangle(fx, fy, 2, 2, 0xe4faff, 0.9).setDepth(fy + 30);
        this.tweens.add({
          targets: drop,
          y: fy - Phaser.Math.Between(5, 11),
          alpha: 0,
          duration: 380,
          onComplete: () => drop.destroy(),
        });
        // Blacksmith hearth rising ember spark (aligned to painted brick arch at x=658, y=148)
        if (Math.random() < 0.72) {
          const bx = 658 + Phaser.Math.Between(-6, 6);
          const by = 148;
          const ember = this.add
            .rectangle(bx, by, 2, 2, Math.random() < 0.5 ? 0xffcb5c : 0xff732b, 0.92)
            .setDepth(182);
          this.tweens.add({
            targets: ember,
            y: by - Phaser.Math.Between(12, 22),
            x: bx + Phaser.Math.Between(-4, 4),
            alpha: 0,
            duration: 620,
            onComplete: () => ember.destroy(),
          });
        }
      } else {
        this.ambientFxTimer = 1.0;
      }
    }

    // Occasional leaping silver river fish & splash ring on Riverbank!
    if (this.zoneDef.id === 'river') {
      this.fishLeapTimer -= dt;
      if (this.fishLeapTimer <= 0) {
        this.fishLeapTimer = 3.2 + Math.random() * 2.8;
        const leftSide = Math.random() < 0.5;
        const fx = leftSide ? Phaser.Math.Between(130, 275) : Phaser.Math.Between(495, 640);
        const fy = Phaser.Math.Between(408, 476);
        const dir = Math.random() < 0.5 ? 1 : -1;
        const fish = this.add.image(fx, fy, 'fx_fish').setFlipX(dir < 0).setDepth(3.5).setAlpha(0.95);
        this.tweens.add({
          targets: fish,
          x: fx + dir * 20,
          y: fy - 14,
          duration: 280,
          ease: 'Sine.Out',
          onComplete: () => {
            this.tweens.add({
              targets: fish,
              x: fx + dir * 36,
              y: fy + 2,
              alpha: 0,
              duration: 260,
              ease: 'Sine.In',
              onComplete: () => {
                fish.destroy();
                const splash = this.add
                  .image(fx + dir * 36, fy + 2, 'fx_water_ripple')
                  .setDisplaySize(10, 5)
                  .setAlpha(0.85)
                  .setDepth(3);
                this.tweens.add({
                  targets: splash,
                  displayWidth: 24,
                  displayHeight: 11,
                  alpha: 0,
                  duration: 520,
                  onComplete: () => splash.destroy(),
                });
              },
            });
          },
        });
      }
    }

    // Subtle sparkle twinkles on ready farm crops
    if (this.zoneDef.id === 'farm') {
      this.cropTwinkleTimer -= dt;
      if (this.cropTwinkleTimer <= 0) {
        this.cropTwinkleTimer = 0.72;
        const ready = GameBus.gsm.state.plots.filter((p) => p.ready);
        if (ready.length > 0) {
          const pick = ready[Math.floor(Math.random() * ready.length)];
          const sp = this.add
            .image(pick.tx * 16 + Phaser.Math.Between(4, 12), pick.ty * 16 + 4, 'fx_sparkle')
            .setDisplaySize(5, 5)
            .setDepth(pick.ty * 16 + 30);
          this.tweens.add({
            targets: sp,
            y: sp.y - 6,
            alpha: 0,
            duration: 560,
            onComplete: () => sp.destroy(),
          });
        }
      }
    }

    // Proximity-fade road exit chevrons so open roads stay uncluttered
    for (const pl of this.portalLabels) {
      const dist = Math.hypot(this.player.x - pl.x, this.player.y - pl.y);
      const targetAlpha = dist < 110 ? Math.min(0.95, (110 - dist) / 36) : 0;
      pl.text.setAlpha(targetAlpha);
    }

    // Sleek rain dashes & occasional subtle ground ripples
    const worldW = this.zoneDef.cols * this.zoneDef.tileSize;
    const worldH = this.zoneDef.rows * this.zoneDef.tileSize;
    if (this.rainGroup.length > 0) {
      for (const drop of this.rainGroup) {
        drop.x -= 28 * dt;
        drop.y += 220 * dt;
        if (drop.y > worldH || drop.x < 0) {
          drop.x = Phaser.Math.Between(0, worldW + 30);
          drop.y = Phaser.Math.Between(-24, 32);
        }
      }
      this.rainRippleTimer -= dt;
      if (this.rainRippleTimer <= 0) {
        this.rainRippleTimer = 0.085;
        const rx = this.cameras.main.scrollX + Phaser.Math.Between(0, Math.round(this.cameras.main.width / this.cameras.main.zoom));
        const ry = this.cameras.main.scrollY + Phaser.Math.Between(0, Math.round(this.cameras.main.height / this.cameras.main.zoom));
        const ripple = this.add
          .image(rx, ry, 'fx_rain_ripple')
          .setDisplaySize(5, 3)
          .setAlpha(0.5)
          .setDepth(Math.max(2, ry + 10));
        this.tweens.add({
          targets: ripple,
          displayWidth: 9,
          displayHeight: 4,
          alpha: 0,
          duration: 260,
          onComplete: () => ripple.destroy(),
        });
      }
    }

    if (GameBus.clearInputFlag) {
      GameBus.clearInputFlag = false;
      this.input.keyboard?.resetKeys();
    }

    if (GameBus.modalOpen || this.transitionLock) {
      GameBus.setPrompt(null);
      this.interactPointer.setVisible(false);
      return;
    }

    // Live Blueprint Placement Mode: pan camera freely, Esc cancels, E/Space confirms
    if (this.buildModeActive && GameBus.pendingBuild) {
      GameBus.setPrompt(null);
      if (this.escKey && Phaser.Input.Keyboard.JustDown(this.escKey)) {
        this.cancelBuildPlacement();
        return;
      }
      if (Phaser.Input.Keyboard.JustDown(this.keys.E) || Phaser.Input.Keyboard.JustDown(this.keys.SPACE)) {
        this.confirmBuildPlacement();
        return;
      }
      let px = GameBus.mobile.moveX;
      let py = GameBus.mobile.moveY;
      if (this.keys.A.isDown || this.keys.LEFT.isDown) px -= 1;
      if (this.keys.D.isDown || this.keys.RIGHT.isDown) px += 1;
      if (this.keys.W.isDown || this.keys.UP.isDown) py -= 1;
      if (this.keys.S.isDown || this.keys.DOWN.isDown) py += 1;
      const plen = Math.hypot(px, py);
      if (plen > 0.1) {
        px /= Math.max(1, plen);
        py /= Math.max(1, plen);
        this.buildPanX = Phaser.Math.Clamp(this.buildPanX + px * 210 * dt, 240, worldW - 240);
        this.buildPanY = Phaser.Math.Clamp(this.buildPanY + py * 210 * dt, 135, worldH - 135);
        this.cameras.main.centerOn(this.buildPanX, this.buildPanY);
      }
      return;
    }

    // Hotbar shortcuts (1-7 + Q next seed)
    if (Phaser.Input.Keyboard.JustDown(this.keys.ONE)) GameBus.gsm.setEquippedSlot('hoe');
    if (Phaser.Input.Keyboard.JustDown(this.keys.TWO)) GameBus.gsm.setEquippedSlot('watering_can');
    if (Phaser.Input.Keyboard.JustDown(this.keys.THREE)) GameBus.gsm.setEquippedSlot('axe');
    if (Phaser.Input.Keyboard.JustDown(this.keys.FOUR)) GameBus.gsm.setEquippedSlot('pickaxe');
    if (Phaser.Input.Keyboard.JustDown(this.keys.FIVE)) GameBus.gsm.setEquippedSlot('weapon');
    if (Phaser.Input.Keyboard.JustDown(this.keys.SIX)) GameBus.gsm.setEquippedSlot('fishing_rod');
    if (Phaser.Input.Keyboard.JustDown(this.keys.SEVEN)) GameBus.gsm.setEquippedSlot('seed');
    if (Phaser.Input.Keyboard.JustDown(this.keys.Q)) {
      const next = GameBus.gsm.cycleSeed();
      GameBus.toast(`Seed: ${ITEMS[next].name}`);
    }

    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    // Active Riverbank Fishing State Machine (locks walk movement while line is out)
    if (this.fishingState) {
      this.updateFishing(dt);
      this.updatePlayerVisual(false, dt);
      this.updateNpcs(dt);
      this.updateEnemies(dt);
      return;
    }

    // Movement input (Keyboard + Mobile virtual joystick)
    let mx = GameBus.mobile.moveX;
    let my = GameBus.mobile.moveY;
    if (this.keys.A.isDown || this.keys.LEFT.isDown) mx -= 1;
    if (this.keys.D.isDown || this.keys.RIGHT.isDown) mx += 1;
    if (this.keys.W.isDown || this.keys.UP.isDown) my -= 1;
    if (this.keys.S.isDown || this.keys.DOWN.isDown) my += 1;

    const len = Math.hypot(mx, my);
    const wantDash = Phaser.Input.Keyboard.JustDown(this.keys.SHIFT) || GameBus.mobile.dashPressed;
    const wantUse = Phaser.Input.Keyboard.JustDown(this.keys.SPACE) || GameBus.mobile.usePressed;
    const useHeld = this.keys.SPACE.isDown || this.pointerUseHeld || GameBus.mobile.useHeld;
    const wantInteract = Phaser.Input.Keyboard.JustDown(this.keys.E) || GameBus.mobile.interactPressed;

    // Seated resting state on outdoor benches (recovers +4 STA every 1.5s)
    if (this.playerSeatedSeat) {
      GameBus.mobile.dashPressed = false;
      GameBus.mobile.usePressed = false;
      GameBus.mobile.interactPressed = false;
      if (len > 0.1 || wantDash || wantUse || wantInteract) {
        this.standFromSeat();
      } else {
        const seat = this.playerSeatedSeat;
        this.player.setPosition(seat.x, seat.y).setDepth(seat.y + 6);
        this.playerShadow.setPosition(seat.x, seat.y + 4).setDepth(seat.y + 4);
        this.playerHeldItem.setVisible(false);
        applyCharacterSeatedPose({
          sprite: this.player,
          shadow: this.playerShadow,
          sheetKey: this.playerSheetKey,
          seatFacing: seat.facing,
          animTime: this.animTime,
          baseSize: 44,
        });
        this.restRegenTimer += dt;
        if (this.restRegenTimer >= 1.5) {
          this.restRegenTimer = 0;
          const st = GameBus.gsm.state;
          if (st.stamina < st.maxStamina) {
            st.stamina = Math.min(st.maxStamina, st.stamina + 4);
            GameBus.gsm.emit();
            this.spawnBurst(seat.x, seat.y - 18, 0xffe066, 5, 14);
            this.floatingText(seat.x, seat.y - 36, '+4 STA', '#ffe89c');
          }
        }
        this.updateNpcs(dt);
        this.updateAnimals(dt);
        this.updateEnemies(dt);
        this.updatePrompt();
        return;
      }
    }

    if (len > 0.1) {
      mx /= Math.max(1, len);
      my /= Math.max(1, len);
      if (Math.abs(mx) >= Math.abs(my)) {
        this.facing = { x: Math.sign(mx), y: 0 };
      } else {
        this.facing = { x: 0, y: Math.sign(my) };
      }
    }

    // Hold-to-Charge upgraded Hoe / Watering Can
    if (this.chargeActive) {
      if (useHeld) {
        this.chargeTime += dt;
        const maxTier =
          GameBus.gsm.state.equippedSlot === 'hoe'
            ? GameBus.gsm.state.upgrades.hoe
            : GameBus.gsm.state.upgrades.watering_can;
        const targetLvl: 1 | 2 | 3 =
          this.chargeTime >= 0.68 && maxTier >= 3
            ? 3
            : this.chargeTime >= 0.32 && maxTier >= 2
              ? 2
              : 1;
        if (targetLvl > this.chargeLevel) {
          this.chargeLevel = targetLvl;
          GameBus.audio.play('charge');
          this.spawnBurst(this.player.x, this.player.y - 16, 0xffe88c, 6, 16);
          this.floatingText(this.player.x, this.player.y - 38, `Charge Lv.${targetLvl}`, '#ffe89c');
        }
      } else {
        this.releaseChargedTool();
      }
    }

    // Dash
    GameBus.mobile.dashPressed = false;
    if (wantDash && this.dashCooldown <= 0 && !this.chargeActive && GameBus.gsm.spendStamina(4)) {
      this.dashTimer = 0.16;
      this.dashCooldown = 0.65;
      this.invulnTimer = Math.max(this.invulnTimer, 0.25);
      this.dashDir = len > 0.1 ? { x: mx, y: my } : { ...this.facing };
      GameBus.audio.play('dash');
      this.spawnDustPuff(this.player.x, this.player.y + 1, 0xfff0c8);
    }

    const speedBonus = GameBus.gsm.getDerivedGearStats().moveSpeedBonusPct;
    const baseSpeed = Math.round(98 * (1 + speedBonus / 100));
    const speedScale = this.chargeActive ? 0.35 : 1;
    const vx = this.dashTimer > 0 ? this.dashDir.x * 235 : mx * baseSpeed * speedScale;
    const vy = this.dashTimer > 0 ? this.dashDir.y * 235 : my * baseSpeed * speedScale;
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);

    this.moveWithCollisions(vx * dt, vy * dt);

    // Chef Sprite Orientation, Action Pose, Glow Aura, Walk Bounce, Dust & Dash Ghosts
    this.updatePlayerVisual(len > 0.1 || this.dashTimer > 0, dt);

    // Use Tool / Start Charge / Attack
    GameBus.mobile.usePressed = false;
    if (wantUse) {
      this.onUsePressStart();
    } else if (
      useHeld &&
      !this.chargeActive &&
      this.zoneDef.id === 'farm' &&
      this.holdSweepCooldown <= 0 &&
      GameBus.gsm.state.equippedSlot === 'seed'
    ) {
      const sweepPlot = this.getTargetFarmPlot();
      if (sweepPlot?.ready) {
        this.performHarvestPlot(sweepPlot);
        this.holdSweepCooldown = 0.18;
      } else if (sweepPlot && sweepPlot.tilled && !sweepPlot.seedId) {
        const seedId = GameBus.gsm.cycleToAvailableSeed();
        if (seedId) {
          const res = GameBus.gsm.plantSeed(sweepPlot.tx, sweepPlot.ty, seedId);
          if (res.ok) {
            this.triggerActionPose('plant', 0.18);
            GameBus.audio.play('till');
            this.spawnBurst(sweepPlot.tx * 16 + 8, sweepPlot.ty * 16 + 8, 0xa8e07c, 5, 10);
            this.holdSweepCooldown = 0.18;
          }
        }
      }
    }

    // Interact
    GameBus.mobile.interactPressed = false;
    if (wantInteract) {
      this.tryInteract();
    }

    // Update Tile Cursor (when on farm)
    this.updateTileCursor();

    // Update NPCs, Animals & Enemies
    this.updateNpcs(dt);
    this.updateAnimals(dt);
    this.updateEnemies(dt);

    // Check Zone Portals
    this.checkPortals();

    // Update Contextual Interaction Prompt
    this.updatePrompt();
  }

  private sitOnSeat(seat: WorldSeat): void {
    if (this.seatOccupiedBy.has(seat.index)) return;
    this.playerSeatedSeat = seat;
    this.seatOccupiedBy.set(seat.index, 'player');
    this.restRegenTimer = 0;
    this.dashTimer = 0;
    this.walkAnimTimer = 0;
    this.facing = { x: 0, y: 1 };
    this.player.setPosition(seat.x, seat.y).setDepth(seat.y + 6);
    this.playerShadow.setPosition(seat.x, seat.y + 4).setDepth(seat.y + 4);
    this.playerHeldItem.setVisible(false);
    applyCharacterSeatedPose({
      sprite: this.player,
      shadow: this.playerShadow,
      sheetKey: this.playerSheetKey,
      seatFacing: seat.facing,
      animTime: this.animTime,
      baseSize: 44,
    });
    GameBus.audio.play('click');
  }

  private standFromSeat(): void {
    const seat = this.playerSeatedSeat;
    if (!seat) return;
    if (this.seatOccupiedBy.get(seat.index) === 'player') {
      this.seatOccupiedBy.delete(seat.index);
    }
    this.playerSeatedSeat = null;
    this.restRegenTimer = 0;
    this.facing = { x: 0, y: 1 };
    this.player.setPosition(seat.x, seat.standY).setDepth(seat.standY);
    this.playerShadow.setPosition(seat.x, seat.standY + 3).setDepth(seat.standY - 1);
    applyCharacterWalkPose({
      sprite: this.player,
      shadow: this.playerShadow,
      sheetKey: this.playerSheetKey,
      facing: this.facing,
      moving: false,
      walkTimer: 0,
      animTime: this.animTime,
      baseSize: 44,
    });
    this.updatePlayerHeldItem(false, 0);
  }

  private moveWithCollisions(dx: number, dy: number): void {
    const half = 7;
    const blocked = (rect: Phaser.Geom.Rectangle) =>
      this.solidRects.some((r) => Phaser.Geom.Intersects.RectangleToRectangle(rect, r)) ||
      this.buildingSolids.some((r) => Phaser.Geom.Intersects.RectangleToRectangle(rect, r));

    const nx = Phaser.Math.Clamp(this.player.x + dx, 8, this.zoneDef.cols * 16 - 8);
    const boxX = new Phaser.Geom.Rectangle(nx - half, this.player.y - 6, half * 2, 10);
    if (!blocked(boxX)) {
      this.player.x = nx;
    }

    const ny = Phaser.Math.Clamp(this.player.y + dy, 8, this.zoneDef.rows * 16 - 8);
    const boxY = new Phaser.Geom.Rectangle(this.player.x - half, ny - 6, half * 2, 10);
    if (!blocked(boxY)) {
      this.player.y = ny;
    }

    this.playerShadow.setPosition(this.player.x, this.player.y + 3).setDepth(this.player.y - 1);
    this.player.setDepth(this.player.y);
  }

  private spawnDustPuff(x: number, y: number, color?: number): void {
    const surfaceColor =
      color ??
      (this.zoneDef.id === 'river' && y > 210
        ? 0xf4ddb0
        : this.zoneDef.id === 'forest'
          ? 0xc4bc8a
          : 0xe6cf9f);
    const sz = Phaser.Math.Between(2, 3);
    const puff = this.add.rectangle(Math.round(x), Math.round(y), sz, sz, surfaceColor, 0.72).setDepth(y - 2);
    this.tweens.add({
      targets: puff,
      y: Math.round(y - 4),
      alpha: 0,
      duration: 260,
      onComplete: () => puff.destroy(),
    });
    if (
      (this.zoneDef.id === 'farm' || this.zoneDef.id === 'barrio' || this.zoneDef.id === 'forest') &&
      Math.random() < 0.35
    ) {
      const fleckColor = Math.random() < 0.68 ? 0x78b836 : 0xffe066;
      const fleck = this.add
        .rectangle(Math.round(x), Math.round(y - 1), 2, 2, fleckColor, 0.85)
        .setDepth(y - 1);
      this.tweens.add({
        targets: fleck,
        x: Math.round(x + Phaser.Math.Between(-5, 5)),
        y: Math.round(y - 6),
        alpha: 0,
        duration: 280,
        onComplete: () => fleck.destroy(),
      });
    }
  }

  private spawnHeart(x: number, y: number): void {
    const heart = this.add
      .image(Math.round(x), Math.round(y), 'fx_heart')
      .setDisplaySize(9, 8)
      .setDepth(y + 90);
    this.tweens.add({
      targets: heart,
      y: Math.round(y - 16),
      alpha: 0,
      duration: 820,
      ease: 'Sine.Out',
      onComplete: () => heart.destroy(),
    });
  }

  private showPickedItem(itemId: ItemId): void {
    const texKey = `item_${itemId}`;
    if (!this.textures.exists(texKey)) return;
    this.heldShowItemKey = texKey;
    this.heldShowTimer = 1.1;
  }

  private getEquippedHeldTextureKey(): string {
    const st = GameBus.gsm.state;
    const slot = st.equippedSlot;
    if (slot === 'hoe') {
      return st.upgrades.hoe >= 3
        ? 'item_tool_hoe_steel'
        : st.upgrades.hoe === 2
          ? 'item_tool_hoe_iron'
          : 'item_tool_hoe';
    }
    if (slot === 'watering_can') {
      return st.upgrades.watering_can >= 3
        ? 'item_tool_water_steel'
        : st.upgrades.watering_can === 2
          ? 'item_tool_water_copper'
          : 'item_tool_water';
    }
    if (slot === 'axe') {
      return st.upgrades.axe >= 3
        ? 'item_tool_axe_steel'
        : st.upgrades.axe === 2
          ? 'item_tool_axe_iron'
          : 'item_tool_axe';
    }
    if (slot === 'pickaxe') {
      return st.upgrades.pickaxe >= 3
        ? 'item_tool_pickaxe_steel'
        : st.upgrades.pickaxe === 2
          ? 'item_tool_pickaxe_iron'
          : 'item_tool_pickaxe';
    }
    if (slot === 'weapon') {
      return st.upgrades.weapon >= 3
        ? 'item_weapon_cleaver'
        : st.upgrades.weapon === 2
          ? 'item_weapon_machete'
          : 'item_weapon_spear';
    }
    if (slot === 'fishing_rod') {
      return st.upgrades.fishing_rod >= 3
        ? 'item_tool_rod_steel'
        : st.upgrades.fishing_rod === 2
          ? 'item_tool_rod_iron'
          : 'item_tool_rod';
    }
    const seedKey = `item_${st.selectedSeed}`;
    return this.textures.exists(seedKey) ? seedKey : 'item_seed_garlic';
  }

  private updatePlayerHeldItem(moving: boolean, dt: number): void {
    if (!this.playerHeldItem) return;
    if (this.playerSeatedSeat) {
      this.playerHeldItem.setVisible(false);
      return;
    }

    if (this.heldShowTimer > 0) {
      this.heldShowTimer = Math.max(0, this.heldShowTimer - dt);
      if (this.heldShowTimer <= 0) this.heldShowItemKey = null;
    }

    // Proudly hold freshly harvested / foraged item overhead (Stardew style, zero rotation!)
    if (this.heldShowItemKey && this.heldShowTimer > 0) {
      const pop = this.heldShowTimer > 0.92 ? 1.18 : 1.0;
      const bob = Math.sin(this.animTime * 8) * 1.3;
      this.playerHeldItem
        .setTexture(this.heldShowItemKey)
        .setVisible(true)
        .setFlipX(false)
        .setRotation(0)
        .setDisplaySize(Math.round(17 * pop), Math.round(17 * pop))
        .setPosition(this.player.x, this.player.y - 36 + bob)
        .setDepth(this.player.y + 4);
      return;
    }

    const key = this.getEquippedHeldTextureKey();
    if (!this.textures.exists(key)) {
      this.playerHeldItem.setVisible(false);
      return;
    }

    const walkBob = moving ? Math.sin(this.walkAnimTimer * 16) * 1.4 : Math.sin(this.animTime * 3.5) * 0.5;
    const actionRatio = this.playerActionState
      ? Math.sin(Math.min(1, this.playerActionState.timer / this.playerActionState.duration) * Math.PI)
      : this.actionPunchTimer > 0
        ? Math.sin((this.actionPunchTimer / 0.16) * Math.PI)
        : 0;
    const chargeShake = this.chargeActive ? Math.sin(this.animTime * 36) * (this.chargeLevel >= 3 ? 1.5 : 0.8) : 0;
    const isSeed = GameBus.gsm.state.equippedSlot === 'seed';
    const sz = isSeed ? 13 : 16;

    let ox = 10;
    let oy = -11 + walkBob;
    let flipX = false;
    let depthOff = 2;

    if (this.facing.x < 0) {
      ox = -10 - actionRatio * 7 + chargeShake;
      oy = -11 + walkBob + actionRatio * 3;
      flipX = true;
      depthOff = 2;
    } else if (this.facing.x > 0) {
      ox = 10 + actionRatio * 7 + chargeShake;
      oy = -11 + walkBob + actionRatio * 3;
      flipX = false;
      depthOff = 2;
    } else if (this.facing.y < 0) {
      ox = 9 + chargeShake;
      oy = -14 + walkBob - actionRatio * 6;
      flipX = false;
      depthOff = -1;
    } else {
      ox = 9 + actionRatio * 2 + chargeShake;
      oy = -10 + walkBob + actionRatio * 6;
      flipX = false;
      depthOff = 2;
    }

    this.playerHeldItem
      .setTexture(key)
      .setVisible(true)
      .setFlipX(flipX)
      .setRotation(0)
      .setDisplaySize(sz, sz)
      .setPosition(Math.round(this.player.x + ox), Math.round(this.player.y + oy))
      .setDepth(this.player.y + depthOff);
  }

  private updatePlayerVisual(moving: boolean, dt: number): void {
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
      this.player.setAlpha(0.5);
    } else {
      this.player.setAlpha(1);
    }

    if (moving) {
      this.walkAnimTimer += dt;
      this.stepDustTimer -= dt;
      if (this.stepDustTimer <= 0) {
        this.stepDustTimer = 0.25;
        this.spawnDustPuff(this.player.x - this.facing.x * 4, this.player.y + 2);
      }
    } else {
      this.walkAnimTimer = 0;
      this.stepDustTimer = 0.08;
    }

    if (this.playerActionState) {
      const actionSheetKey = getActiveChefActionSheetKey(this);
      applyCharacterActionPose({
        sprite: this.player,
        shadow: this.playerShadow,
        sheetKey: this.playerSheetKey,
        actionSheetKey,
        action: this.playerActionState.kind,
        progress: Math.min(1, this.playerActionState.timer / this.playerActionState.duration),
        facing: this.facing,
        baseSize: 44,
      });
    } else {
      applyCharacterWalkPose({
        sprite: this.player,
        shadow: this.playerShadow,
        sheetKey: this.playerSheetKey,
        facing: this.facing,
        moving,
        walkTimer: this.walkAnimTimer,
        animTime: this.animTime,
        baseSize: 44,
        dashing: this.dashTimer > 0,
        dashDirX: this.dashDir.x,
        actionPunchTimer: this.actionPunchTimer,
      });
    }
    this.updatePlayerHeldItem(moving, dt);

    // Glow Ring aura tracking player
    if (this.playerGlowAura) {
      const hasGlow = GameBus.gsm.getDerivedGearStats().hasGlowAura;
      this.playerGlowAura.setVisible(hasGlow);
      if (hasGlow) {
        const pulse = Math.sin(this.animTime * 4) * 0.04;
        this.playerGlowAura
          .setPosition(this.player.x, this.player.y - 14)
          .setAlpha(0.32 + pulse)
          .setDepth(this.player.y - 2);
      }
    }

    // Optional wearable hat overlay (active only when dedicated hat PNG is loaded)
    if (this.playerHatSprite) {
      const hatId = GameBus.gsm.state.equippedGear?.hat;
      const wearKey = hatId ? EQUIPS[hatId]?.wearSpriteKey : undefined;
      if (wearKey && this.textures.exists(wearKey)) {
        const bob = moving ? Math.sin(this.walkAnimTimer * 12) * 1.5 : 0;
        this.playerHatSprite
          .setTexture(wearKey)
          .setFlipX(this.facing.x < 0)
          .setPosition(this.player.x, this.player.y - 24 - Math.abs(bob))
          .setDepth(this.player.y + 3)
          .setVisible(true);
      } else {
        this.playerHatSprite.setVisible(false);
      }
    }

    // Dash afterimage ghost trail
    if (this.dashTimer > 0) {
      this.dashGhostTimer -= dt;
      if (this.dashGhostTimer <= 0) {
        this.dashGhostTimer = 0.045;
        const ghost = this.add
          .image(this.player.x, this.player.y, this.playerSheetKey, this.player.frame.name)
          .setOrigin(0.5, this.player.originY)
          .setFlipX(this.player.flipX)
          .setDisplaySize(46, 42)
          .setTint(0xffe8a3)
          .setAlpha(0.45)
          .setDepth(this.player.y - 2);
        this.tweens.add({
          targets: ghost,
          alpha: 0,
          duration: 180,
          onComplete: () => ghost.destroy(),
        });
      }
    }
  }

  private moveNpcToward(npc: AnimatedNpc, tx: number, ty: number, speed: number, dt: number): boolean {
    const dx = tx - npc.sprite.x;
    const dy = ty - npc.sprite.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 2.2) {
      npc.sprite.setPosition(tx, ty);
      return true;
    }
    const step = Math.min(dist, speed * dt);
    const nx = npc.sprite.x + (dx / dist) * step;
    const ny = npc.sprite.y + (dy / dist) * step;
    npc.sprite.setPosition(nx, ny);
    if (Math.abs(dx) >= Math.abs(dy)) {
      npc.facing = { x: Math.sign(dx) || 1, y: 0 };
    } else {
      npc.facing = { x: 0, y: Math.sign(dy) || 1 };
    }
    npc.walkTimer += dt;
    npc.stepDustTimer -= dt;
    if (npc.stepDustTimer <= 0) {
      npc.stepDustTimer = 0.42;
      this.spawnDustPuff(nx - npc.facing.x * 3, ny + 2);
    }
    return false;
  }

  private faceNpcTowardPlayer(npc: AnimatedNpc): void {
    const dx = this.player.x - npc.sprite.x;
    const dy = this.player.y - npc.sprite.y;
    if (Math.abs(dx) >= Math.abs(dy)) {
      npc.facing = { x: Math.sign(dx) || 1, y: 0 };
    } else {
      npc.facing = { x: 0, y: Math.sign(dy) || 1 };
    }
  }

  private updateNpcs(dt: number): void {
    // Allow nearby patrolling NPCs to strike up a brief silent chat bubble with each other
    for (let i = 0; i < this.animatedNpcs.length; i++) {
      for (let j = i + 1; j < this.animatedNpcs.length; j++) {
        const a = this.animatedNpcs[i];
        const b = this.animatedNpcs[j];
        if (a.state === 'seated' || b.state === 'seated') continue;
        if (a.greetCooldown <= 0 && b.greetCooldown <= 0) {
          const dPair = Math.hypot(a.sprite.x - b.sprite.x, a.sprite.y - b.sprite.y);
          if (dPair < 54) {
            a.talkTimer = Math.max(a.talkTimer, 2.4);
            b.talkTimer = Math.max(b.talkTimer, 2.4);
            a.greetCooldown = 6.5;
            b.greetCooldown = 6.5;
          }
        }
      }
    }

    for (const npc of this.animatedNpcs) {
      npc.greetCooldown = Math.max(0, npc.greetCooldown - dt);
      npc.talkTimer = Math.max(0, npc.talkTimer - dt);
      const isTalking = npc.talkTimer > 0;
      const dist = Math.hypot(this.player.x - npc.sprite.x, this.player.y - npc.sprite.y);

      if (npc.state === 'seated' && npc.activeSeatIndex !== undefined) {
        const seat = this.worldSeats.find((s) => s.index === npc.activeSeatIndex);
        if (seat) {
          npc.sprite.setPosition(seat.x, seat.y).setDepth(seat.y + 6);
          npc.shadow.setPosition(seat.x, seat.y + 4).setDepth(seat.y + 4);
          applyCharacterSeatedPose({
            sprite: npc.sprite,
            shadow: npc.shadow,
            sheetKey: npc.sheetKey,
            seatFacing: seat.facing,
            animTime: this.animTime,
            phase: npc.phase,
            baseSize: npc.baseW,
            talking: isTalking,
          });
        }
        npc.stateTimer -= dt;
        if (npc.stateTimer <= 0) {
          if (this.seatOccupiedBy.get(npc.activeSeatIndex) === npc.landmarkId) {
            this.seatOccupiedBy.delete(npc.activeSeatIndex);
          }
          npc.activeSeatIndex = undefined;
          npc.state = 'from_seat';
          npc.waypoints = [...(npc.benchRouteFrom ?? [])];
          npc.walkTimer = 0;
        }
        this.syncNpcTalkBubble(npc, isTalking);
        continue;
      }

      if (npc.state === 'to_seat') {
        const seatIdx = npc.benchSeatIndex;
        const seat = seatIdx !== undefined ? this.worldSeats.find((s) => s.index === seatIdx) : undefined;
        if (!seat || (this.seatOccupiedBy.has(seat.index) && this.seatOccupiedBy.get(seat.index) !== npc.landmarkId)) {
          // Player took the seat — gracefully return to patrol area
          npc.waypoints = [...(npc.benchRouteFrom ?? [])];
          npc.state = npc.waypoints.length > 0 ? 'from_seat' : 'idle';
          npc.stateTimer = 3.0;
          this.syncNpcTalkBubble(npc, isTalking);
          continue;
        }
        const wp = npc.waypoints[0];
        if (wp) {
          const reached = this.moveNpcToward(npc, wp.x, wp.y, 40, dt);
          if (reached) npc.waypoints.shift();
          npc.sprite.setDepth(npc.sprite.y);
          npc.shadow.setPosition(npc.sprite.x, npc.sprite.y + 3).setDepth(npc.sprite.y - 1);
          applyCharacterWalkPose({
            sprite: npc.sprite,
            shadow: npc.shadow,
            sheetKey: npc.sheetKey,
            facing: npc.facing,
            moving: true,
            walkTimer: npc.walkTimer,
            animTime: this.animTime,
            phase: npc.phase,
            baseSize: npc.baseW,
            talking: isTalking,
          });
        } else {
          npc.activeSeatIndex = seat.index;
          this.seatOccupiedBy.set(seat.index, npc.landmarkId);
          npc.state = 'seated';
          npc.stateTimer = Phaser.Math.FloatBetween(6, 9);
          npc.walkTimer = 0;
        }
        this.syncNpcTalkBubble(npc, isTalking);
        continue;
      }

      if (npc.state === 'from_seat') {
        const wp = npc.waypoints[0];
        if (wp) {
          const reached = this.moveNpcToward(npc, wp.x, wp.y, 40, dt);
          if (reached) npc.waypoints.shift();
          npc.sprite.setDepth(npc.sprite.y);
          npc.shadow.setPosition(npc.sprite.x, npc.sprite.y + 3).setDepth(npc.sprite.y - 1);
          applyCharacterWalkPose({
            sprite: npc.sprite,
            shadow: npc.shadow,
            sheetKey: npc.sheetKey,
            facing: npc.facing,
            moving: true,
            walkTimer: npc.walkTimer,
            animTime: this.animTime,
            phase: npc.phase,
            baseSize: npc.baseW,
            talking: isTalking,
          });
        } else {
          npc.state = 'idle';
          npc.stateTimer = Phaser.Math.FloatBetween(3.5, 6.0);
          npc.walkTimer = 0;
        }
        this.syncNpcTalkBubble(npc, isTalking);
        continue;
      }

      // Pause patrol and turn to greet Chef whenever approached closely
      const playerClose = dist < 58;
      if (playerClose) {
        if (npc.greetCooldown <= 0) {
          npc.hopAnim = 0.28;
          npc.talkTimer = Math.max(npc.talkTimer, 2.6);
          npc.greetCooldown = 5.5;
        }
        this.faceNpcTowardPlayer(npc);
        npc.walkTimer = 0;
        applyCharacterWalkPose({
          sprite: npc.sprite,
          shadow: npc.shadow,
          sheetKey: npc.sheetKey,
          facing: npc.facing,
          moving: false,
          walkTimer: 0,
          animTime: this.animTime,
          phase: npc.phase,
          baseSize: npc.baseW,
          talking: npc.talkTimer > 0,
        });
      } else if (npc.state === 'walking') {
        const walkSpd = npc.landmarkId.startsWith('npc_child_') ? 52 : 34;
        const reached = this.moveNpcToward(npc, npc.targetX, npc.targetY, walkSpd, dt);
        applyCharacterWalkPose({
          sprite: npc.sprite,
          shadow: npc.shadow,
          sheetKey: npc.sheetKey,
          facing: npc.facing,
          moving: !reached,
          walkTimer: npc.walkTimer,
          animTime: this.animTime,
          phase: npc.phase,
          baseSize: npc.baseW,
          talking: isTalking,
        });
        if (reached) {
          npc.state = 'idle';
          npc.stateTimer = npc.landmarkId.startsWith('npc_child_')
            ? Phaser.Math.FloatBetween(0.7, 1.8)
            : Phaser.Math.FloatBetween(2.2, 4.4);
          npc.walkTimer = 0;
        }
      } else {
        npc.stateTimer -= dt;
        npc.walkTimer = 0;
        applyCharacterWalkPose({
          sprite: npc.sprite,
          shadow: npc.shadow,
          sheetKey: npc.sheetKey,
          facing: npc.facing,
          moving: false,
          walkTimer: 0,
          animTime: this.animTime,
          phase: npc.phase,
          baseSize: npc.baseW,
          talking: isTalking,
        });
        if (npc.stateTimer <= 0) {
          const canTryBench =
            npc.benchSeatIndex !== undefined &&
            npc.benchRouteTo &&
            !this.seatOccupiedBy.has(npc.benchSeatIndex) &&
            Math.random() < 0.5;
          if (canTryBench && npc.benchRouteTo) {
            npc.state = 'to_seat';
            npc.waypoints = [...npc.benchRouteTo];
            npc.walkTimer = 0;
          } else {
            npc.targetX = Phaser.Math.FloatBetween(npc.patrolBounds.minX, npc.patrolBounds.maxX);
            npc.targetY = Phaser.Math.FloatBetween(npc.patrolBounds.minY, npc.patrolBounds.maxY);
            npc.state = 'walking';
          }
        }
      }

      if (npc.hopAnim > 0) {
        npc.hopAnim = Math.max(0, npc.hopAnim - dt);
        const hop = Math.sin((npc.hopAnim / 0.28) * Math.PI) * 0.08;
        npc.sprite.setOrigin(0.5, 0.85 + hop);
      }
      npc.sprite.setDepth(npc.sprite.y);
      npc.shadow.setPosition(npc.sprite.x, npc.sprite.y + 3).setDepth(npc.sprite.y - 1);
      this.syncNpcTalkBubble(npc, npc.talkTimer > 0);
    }
  }

  private syncNpcTalkBubble(npc: AnimatedNpc, show: boolean): void {
    if (!show) {
      npc.talkBubble.setVisible(false);
      return;
    }
    const frame = Math.floor(this.animTime * 3.5 + npc.phase) % 3;
    const bob = Math.sin(this.animTime * 5 + npc.phase) * 1.4;
    npc.talkBubble
      .setTexture(`fx_talk_${frame}`)
      .setPosition(npc.sprite.x, npc.sprite.y - npc.baseH * 0.92 + bob)
      .setDepth(npc.sprite.y + 60)
      .setVisible(true);
  }

  private getTargetTile(): { tx: number; ty: number } {
    return {
      tx: Math.floor((this.player.x + this.facing.x * 16) / 16),
      ty: Math.floor((this.player.y + this.facing.y * 16) / 16),
    };
  }

  private triggerActionPose(kind: CharacterActionKind, duration = 0.24): void {
    this.playerActionState = { kind, timer: 0, duration };
    this.actionPunchTimer = Math.max(this.actionPunchTimer, Math.min(duration, 0.16));
  }

  private playActionFx(
    prefix: string,
    x: number,
    y: number,
    w: number,
    h: number,
    fallbackColor: number,
    flipX = false,
    flipY = false
  ): void {
    const firstKey = `${prefix}_0`;
    if (this.textures.exists(firstKey)) {
      const fx = this.add
        .image(Math.round(x), Math.round(y), firstKey)
        .setDisplaySize(w, h)
        .setFlipX(flipX)
        .setFlipY(flipY)
        .setDepth(Math.max(40, y + 40));
      let frame = 0;
      const timer = this.time.addEvent({
        delay: 62,
        repeat: 3,
        callback: () => {
          frame += 1;
          const nextKey = `${prefix}_${frame}`;
          if (frame < 4 && this.textures.exists(nextKey)) {
            fx.setTexture(nextKey);
          } else {
            fx.destroy();
            timer.remove(false);
          }
        },
      });
      return;
    }
    if (prefix === 'fx_slash' && this.textures.exists('fx_slash')) {
      const slash = this.add
        .image(Math.round(x), Math.round(y), 'fx_slash')
        .setDisplaySize(w, h)
        .setFlipX(flipX)
        .setFlipY(flipY)
        .setRotation(0)
        .setDepth(this.player.y + 40);
      this.tweens.add({
        targets: slash,
        alpha: 0,
        scaleX: slash.scaleX * 1.18,
        scaleY: slash.scaleY * 1.18,
        duration: 140,
        onComplete: () => slash.destroy(),
      });
      return;
    }
    this.spawnBurst(x, y, fallbackColor, 6, 15);
  }

  private spawnWorldDrop(itemId: ItemId, x: number, y: number): void {
    const texKey = `item_${itemId}`;
    if (!this.textures.exists(texKey)) return;
    const shadow = this.add
      .image(x, y + 2, 'fx_shadow')
      .setDisplaySize(12, 4)
      .setAlpha(0.55)
      .setDepth(y - 1);
    const sprite = this.add
      .image(x, y - 6, texKey)
      .setDisplaySize(14, 14)
      .setDepth(y + 18);
    const ang = Math.random() * Math.PI * 2;
    const spd = 28 + Math.random() * 26;
    this.worldDrops.push({
      itemId,
      sprite,
      shadow,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd * 0.65,
      z: 6,
      vz: 68 + Math.random() * 26,
      age: 0,
      collected: false,
    });
  }

  private updateWorldDrops(dt: number): void {
    if (this.worldDrops.length === 0) return;
    const magR = GameBus.gsm.getDerivedGearStats().magnetRadius;
    for (let i = this.worldDrops.length - 1; i >= 0; i--) {
      const d = this.worldDrops[i];
      if (d.collected) continue;
      d.age += dt;
      if (d.z > 0 || d.vz > 0) {
        d.sprite.x += d.vx * dt;
        d.sprite.y += d.vy * dt;
        d.z += d.vz * dt;
        d.vz -= 240 * dt;
        if (d.z <= 0) {
          d.z = 0;
          d.vz = Math.abs(d.vz) > 22 ? -d.vz * 0.42 : 0;
          d.vx *= 0.55;
          d.vy *= 0.55;
        }
      }
      const dx = this.player.x - d.sprite.x;
      const dy = this.player.y - 6 - d.sprite.y;
      const dist = Math.hypot(dx, dy);
      if (d.age > 0.35 && dist < magR) {
        const pull = 190 * (1 - Math.min(0.6, dist / Math.max(1, magR)) * 0.5);
        d.sprite.x += (dx / Math.max(1, dist)) * pull * dt;
        d.sprite.y += (dy / Math.max(1, dist)) * pull * dt;
      }
      const bob = d.z === 0 ? Math.sin(this.animTime * 6 + i) * 1.4 : 0;
      d.shadow.setPosition(d.sprite.x, d.sprite.y + d.z + 4).setDepth(d.sprite.y - 1);
      d.sprite.setPosition(d.sprite.x, d.sprite.y - d.z + bob).setDepth(d.sprite.y + 18);

      if ((d.age > 0.4 && dist < 14) || d.age > 3.2) {
        d.collected = true;
        this.spawnBurst(d.sprite.x, d.sprite.y, 0xffe88c, 4, 10);
        d.sprite.destroy();
        d.shadow.destroy();
        this.worldDrops.splice(i, 1);
      }
    }
  }

  private getTargetFarmPlot(): CropPlotState | undefined {
    if (this.zoneDef.id !== 'farm') return undefined;
    const { tx, ty } = this.getTargetTile();
    const front = GameBus.gsm.getPlot(tx, ty);
    const under = GameBus.gsm.getPlot(Math.floor(this.player.x / 16), Math.floor(this.player.y / 16));
    if (front?.ready) return front;
    if (under?.ready) return under;
    return front ?? under;
  }

  private performHarvestPlot(plot: CropPlotState): void {
    const res = GameBus.gsm.harvestPlot(plot.tx, plot.ty);
    if (!res.ok || !res.cropId) return;
    const qty = res.qty ?? 1;
    this.triggerActionPose('plant', 0.22);
    this.showPickedItem(res.cropId);
    for (let i = 0; i < qty; i++) {
      this.spawnWorldDrop(res.cropId, plot.tx * 16 + 8, plot.ty * 16 + 6);
    }
    GameBus.audio.play('harvest');
    this.spawnBurst(plot.tx * 16 + 8, plot.ty * 16 + 6, 0xffe484, 7, 16);
    GameBus.toast(res.message);
    this.floatingText(
      plot.tx * 16 + 8,
      plot.ty * 16,
      `+${qty} ${ITEMS[res.cropId].name}`,
      '#ffe89c'
    );
  }

  private isNearRefillWater(): boolean {
    if (this.zoneDef.id === 'plaza') {
      return (
        this.player.x >= 315 &&
        this.player.x <= 455 &&
        this.player.y >= 215 &&
        this.player.y <= 325
      );
    }
    if (this.zoneDef.id === 'river') {
      return this.player.y >= 324;
    }
    return false;
  }

  private canCastFishingRod(): boolean {
    if (this.zoneDef.id !== 'river') return false;
    const onPier =
      this.player.x >= 316 &&
      this.player.x <= 452 &&
      this.player.y >= 316 &&
      this.player.y <= 468;
    const onShore = this.player.y >= 324;
    return onPier || onShore;
  }

  private pickFishSpecies(): 'fish_bangus' | 'fish_tilapia' | 'fish_sugpo' {
    const bonus = getFishingBonus(GameBus.gsm.state.upgrades.fishing_rod);
    const r = Math.random();
    if (r < bonus.rareOdds) return 'fish_sugpo';
    if (r < bonus.rareOdds + 0.48) return 'fish_bangus';
    return 'fish_tilapia';
  }

  public startFishingDemo(): void {
    if (this.zoneDef.id !== 'river') return;
    GameBus.gsm.setEquippedSlot('fishing_rod');
    this.facing = { x: 0, y: 1 };
    if (this.player.y < 380) {
      this.player.setPosition(384, 424);
      this.playerShadow.setPosition(384, 427);
    }
    this.startFishing(true);
  }

  private startFishing(jumpToReel = false): void {
    if (this.fishingState) return;
    const bonus = getFishingBonus(GameBus.gsm.state.upgrades.fishing_rod);
    const ringBonus = GameBus.gsm.getDerivedGearStats().fishingBonusPct / 100;
    const bobX = Phaser.Math.Clamp(this.player.x + this.facing.x * 46, 80, 688);
    const bobY = Phaser.Math.Clamp(
      Math.max(410, this.player.y + (this.facing.y >= 0 ? 44 : 30)),
      392,
      490
    );
    const lineGfx = this.add.graphics().setDepth(9650);
    const barGfx = this.add.graphics().setDepth(9720);
    this.triggerActionPose('fish_cast', 0.32);
    GameBus.audio.play('cast');
    this.playActionFx('fx_fish_ripple', bobX, bobY, 26, 12, 0xb8f4ff);
    this.fishingState = {
      phase: jumpToReel ? 'reeling' : 'casting',
      timer: jumpToReel ? 0 : 0.3,
      bobX,
      bobY,
      fishSpecies: this.pickFishSpecies(),
      barPos: 0.35,
      barVel: 0,
      barSize: Math.min(0.42, 0.23 * (bonus.barSizeMult + ringBonus)),
      fishPos: 0.42,
      fishTarget: 0.68,
      fishTimer: 1.0,
      progress: jumpToReel ? 0.56 : 0.26,
      lineGfx,
      barGfx,
    };
    GameBus.setPrompt({ key: 'SPACE', text: jumpToReel ? 'Hold Space / Tap to reel!' : 'Waiting for bite...' });
  }

  private cancelFishing(): void {
    if (!this.fishingState) return;
    this.fishingState.lineGfx.destroy();
    this.fishingState.barGfx.destroy();
    this.fishingState = null;
  }

  private updateFishing(dt: number): void {
    const fs = this.fishingState;
    if (!fs) return;
    const useJust = Phaser.Input.Keyboard.JustDown(this.keys.SPACE) || GameBus.mobile.usePressed;
    const useHeld = this.keys.SPACE.isDown || this.pointerUseHeld || GameBus.mobile.useHeld;
    const cancel = this.escKey && Phaser.Input.Keyboard.JustDown(this.escKey);
    GameBus.mobile.usePressed = false;
    if (cancel) {
      this.cancelFishing();
      GameBus.toast('Reeled in early.');
      return;
    }

    const bonus = getFishingBonus(GameBus.gsm.state.upgrades.fishing_rod);
    const ringBonus = GameBus.gsm.getDerivedGearStats().fishingBonusPct / 100;
    const bobOffsetY = fs.phase === 'bite' ? Math.sin(this.animTime * 28) * 3.5 : Math.sin(this.animTime * 3.5) * 1.5;

    // Fishing line & bobber
    fs.lineGfx.clear();
    fs.lineGfx.lineStyle(1, 0xfff3dc, 0.9);
    fs.lineGfx.lineBetween(this.player.x + 10, this.player.y - 14, fs.bobX, fs.bobY + bobOffsetY);
    fs.lineGfx.fillStyle(fs.phase === 'bite' ? 0xffe066 : 0xe85545, 1);
    fs.lineGfx.fillRect(Math.round(fs.bobX - 3), Math.round(fs.bobY + bobOffsetY - 3), 6, 4);
    fs.lineGfx.fillStyle(0xffffff, 1);
    fs.lineGfx.fillRect(Math.round(fs.bobX - 3), Math.round(fs.bobY + bobOffsetY + 1), 6, 2);

    fs.barGfx.clear();

    if (fs.phase === 'casting') {
      fs.timer -= dt;
      if (fs.timer <= 0) {
        fs.phase = 'waiting';
        fs.timer = Math.max(1.0, (2.4 + Math.random() * 1.8) / (bonus.biteSpeedMult + ringBonus));
      }
      return;
    }

    if (fs.phase === 'waiting') {
      fs.timer -= dt;
      if (useJust) {
        this.cancelFishing();
        GameBus.toast('Line pulled in too early.');
        return;
      }
      if (fs.timer <= 0) {
        fs.phase = 'bite';
        fs.timer = 1.25;
        GameBus.audio.play('splash');
        this.playActionFx('fx_fish_ripple', fs.bobX, fs.bobY, 32, 14, 0xd8f8ff);
        this.floatingText(this.player.x, this.player.y - 42, '!', '#ffe066');
        GameBus.setPrompt({ key: 'SPACE', text: 'Hook it now!' });
      }
      return;
    }

    if (fs.phase === 'bite') {
      fs.timer -= dt;
      if (useJust || useHeld) {
        fs.phase = 'reeling';
        GameBus.audio.play('splash');
        GameBus.setPrompt({ key: 'SPACE', text: 'Hold Space / Tap to keep fish in bar!' });
        return;
      }
      if (fs.timer <= 0) {
        this.cancelFishing();
        GameBus.toast('The fish got away!');
      }
      return;
    }

    // Reeling Stardew vertical catch bar!
    this.triggerActionPose('fish_reel', 0.16);
    fs.fishTimer -= dt;
    if (fs.fishTimer <= 0) {
      fs.fishTimer = 0.7 + Math.random() * 0.9;
      fs.fishTarget = Phaser.Math.FloatBetween(0.08, 0.88);
    }
    const fishDiff = fs.fishTarget - fs.fishPos;
    fs.fishPos += Math.sign(fishDiff) * Math.min(Math.abs(fishDiff), 0.36 * dt);

    fs.barVel += (useHeld ? 1.85 : -1.45) * dt;
    fs.barVel = Phaser.Math.Clamp(fs.barVel, -1.1, 1.1);
    fs.barPos += fs.barVel * dt;
    if (fs.barPos < 0) {
      fs.barPos = 0;
      fs.barVel = 0;
    } else if (fs.barPos + fs.barSize > 1) {
      fs.barPos = 1 - fs.barSize;
      fs.barVel = 0;
    }

    const inside = fs.fishPos >= fs.barPos && fs.fishPos <= fs.barPos + fs.barSize;
    fs.progress = Phaser.Math.Clamp(fs.progress + (inside ? 0.36 : -0.18) * dt, 0, 1);

    // Draw carved-wood vertical catch gauge beside player, clear of prompt pill & hotbar
    const gx = Math.round(this.player.x + 28);
    const gy = Math.round(this.player.y - 96);
    const gw = 14;
    const gh = 68;
    fs.barGfx.fillStyle(0x24130b, 0.94);
    fs.barGfx.fillRect(gx - 2, gy - 2, gw + 10, gh + 4);
    fs.barGfx.fillStyle(0x215b6d, 0.95);
    fs.barGfx.fillRect(gx, gy, gw, gh);
    // Catch bar
    const barH = Math.round(fs.barSize * gh);
    const barY = Math.round(gy + gh - (fs.barPos + fs.barSize) * gh);
    fs.barGfx.fillStyle(inside ? 0x67d36c : 0xe3b84f, 0.92);
    fs.barGfx.fillRect(gx + 1, barY, gw - 2, barH);
    // Fish pip
    const fy = Math.round(gy + gh - fs.fishPos * gh);
    fs.barGfx.fillStyle(0xfff5d4, 1);
    fs.barGfx.fillRect(gx + 2, fy - 3, gw - 4, 6);
    fs.barGfx.fillStyle(0x24130b, 1);
    fs.barGfx.fillRect(gx + 4, fy - 1, 2, 2);
    // Side progress fill
    const pH = Math.round(fs.progress * gh);
    fs.barGfx.fillStyle(0x3a2013, 1);
    fs.barGfx.fillRect(gx + gw + 2, gy, 4, gh);
    fs.barGfx.fillStyle(inside ? 0x73e072 : 0xf4c452, 1);
    fs.barGfx.fillRect(gx + gw + 2, gy + gh - pH, 4, pH);

    if (fs.progress >= 1) {
      const species = fs.fishSpecies;
      const fx = fs.bobX;
      const fyW = fs.bobY;
      this.cancelFishing();
      const res = GameBus.gsm.recordFishCatch(species);
      this.showPickedItem(species);
      this.spawnWorldDrop(species, fx, fyW);
      GameBus.audio.play('fanfare');
      this.floatingText(this.player.x, this.player.y - 42, `+1 ${ITEMS[species].name}!`, '#ffe89c');
      GameBus.toast(res.message);
      const leap = this.add.image(fx, fyW, `item_${species}`).setDisplaySize(16, 16).setDepth(9600);
      this.tweens.add({
        targets: leap,
        x: this.player.x,
        y: this.player.y - 30,
        duration: 380,
        ease: 'Sine.Out',
        onComplete: () => leap.destroy(),
      });
    } else if (fs.progress <= 0) {
      this.cancelFishing();
      GameBus.audio.play('error');
      GameBus.toast('Line snapped — the fish slipped away.');
    }
  }

  private updateTileCursor(): void {
    this.tileCursor.clear();
    if (this.zoneDef.id !== 'farm') return;
    const slot = GameBus.gsm.state.equippedSlot;
    if (slot === 'weapon' || slot === 'axe' || slot === 'pickaxe' || slot === 'fishing_rod') return;
    const { tx, ty } = this.getTargetTile();
    let cells = [{ tx, ty }];
    if (slot === 'hoe') {
      cells = GameBus.gsm.getHoeArea(
        tx,
        ty,
        this.facing.x,
        this.facing.y,
        this.chargeActive ? this.chargeLevel : undefined
      );
    } else if (slot === 'watering_can') {
      cells = GameBus.gsm.getWaterArea(
        tx,
        ty,
        this.facing.x,
        this.facing.y,
        this.chargeActive ? this.chargeLevel : undefined
      );
    }

    const pulse = this.chargeActive ? 0.65 + Math.sin(this.animTime * 16) * 0.3 : 0.9;
    const color = this.chargeActive && this.chargeLevel >= 3 ? 0xffb347 : 0xffe066;
    this.tileCursor.lineStyle(2, color, pulse);
    for (const c of cells) {
      if (GameBus.gsm.getPlot(c.tx, c.ty)) {
        this.tileCursor.strokeRect(c.tx * 16 + 1, c.ty * 16 + 1, 14, 14);
      }
    }
  }

  private onUsePressStart(): void {
    const slot = GameBus.gsm.state.equippedSlot;
    if (this.zoneDef.id === 'farm') {
      const plot = this.getTargetFarmPlot();
      if (plot?.ready) {
        this.performHarvestPlot(plot);
        return;
      }
      if (
        (slot === 'hoe' && GameBus.gsm.state.upgrades.hoe >= 2) ||
        (slot === 'watering_can' && GameBus.gsm.state.upgrades.watering_can >= 2)
      ) {
        this.chargeActive = true;
        this.chargeTime = 0;
        this.chargeLevel = 1;
        return;
      }
    }
    this.useEquippedAction(1);
  }

  private releaseChargedTool(): void {
    if (!this.chargeActive) return;
    const lvl = this.chargeLevel;
    this.chargeActive = false;
    this.chargeTime = 0;
    this.chargeLevel = 1;
    this.useEquippedAction(lvl);
  }

  private useEquippedAction(chargeLevel?: 1 | 2 | 3): void {
    const slot = GameBus.gsm.state.equippedSlot;
    const { tx, ty } = this.getTargetTile();

    // Always allow harvesting a ready crop directly when pressing Use
    if (this.zoneDef.id === 'farm') {
      const plot = this.getTargetFarmPlot();
      if (plot?.ready) {
        this.performHarvestPlot(plot);
        return;
      }
    }

    if (slot === 'fishing_rod') {
      if (this.canCastFishingRod()) {
        this.startFishing(false);
      } else {
        GameBus.toast('Head to the Riverbank shoreline or pier to cast your rod.');
      }
      return;
    }

    if (slot === 'axe') {
      this.triggerActionPose('swing', 0.24);
      GameBus.audio.play('swing');
      this.playActionFx('fx_slash', this.player.x + this.facing.x * 20, this.player.y + this.facing.y * 16 - 10, 28, 28, 0xd4b88c, this.facing.x < 0);
      this.tryHitNearbyNode();
      return;
    }

    if (slot === 'pickaxe') {
      this.triggerActionPose('swing', 0.24);
      GameBus.audio.play('mine');
      this.playActionFx('fx_anvil_spark', this.player.x + this.facing.x * 20, this.player.y + this.facing.y * 16 - 10, 24, 24, 0xffe08a, this.facing.x < 0);
      this.tryHitNearbyNode();
      return;
    }

    if (slot === 'watering_can' && this.isNearRefillWater()) {
      GameBus.gsm.refillWateringCan();
      this.triggerActionPose('water', 0.26);
      GameBus.audio.play('water');
      this.playActionFx('fx_water_splash', this.player.x + this.facing.x * 16, this.player.y + this.facing.y * 12, 24, 24, 0x8ad8ff);
      GameBus.toast(`Watering can refilled (${GameBus.gsm.state.waterLevel}/${GameBus.gsm.state.maxWaterLevel})`);
      return;
    }

    if (slot === 'weapon' || this.zoneDef.id === 'forest' || this.zoneDef.id === 'river') {
      if (slot === 'weapon' || this.enemies.length > 0) {
        this.performSlash();
        if (slot === 'weapon') return;
      }
    }

    if (this.zoneDef.id === 'farm') {
      if (slot === 'hoe') {
        const res = GameBus.gsm.tillTiles(tx, ty, this.facing.x, this.facing.y, chargeLevel);
        this.triggerActionPose('swing', 0.22);
        if (res.ok) {
          GameBus.audio.play('till');
          this.playActionFx('fx_dirt_poof', tx * 16 + 8, ty * 16 + 8, 22, 22, 0x8f5b2e);
          this.floatingText(tx * 16 + 8, ty * 16, res.count > 1 ? `Tilled ${res.count}` : 'Tilled', '#f7d794');
        } else {
          if (!this.tryHitNearbyNode()) {
            GameBus.toast(res.message);
          }
        }
        return;
      }
      if (slot === 'watering_can') {
        const res = GameBus.gsm.waterTiles(tx, ty, this.facing.x, this.facing.y, chargeLevel);
        this.triggerActionPose('water', 0.24);
        if (res.ok) {
          GameBus.audio.play('water');
          this.playActionFx('fx_water_splash', tx * 16 + 8, ty * 16 + 8, 22, 22, 0x8ad8ff);
          this.floatingText(tx * 16 + 8, ty * 16, res.count > 1 ? `Watered ${res.count}` : 'Watered', '#9fe6ff');
        } else {
          GameBus.toast(res.message);
        }
        return;
      }
      if (slot === 'seed') {
        const avail = GameBus.gsm.cycleToAvailableSeed();
        if (!avail) {
          GameBus.toast('Out of seeds! Visit the Town Wet Market.');
          return;
        }
        const res = GameBus.gsm.plantSeed(tx, ty, avail);
        if (res.ok) {
          this.triggerActionPose('plant', 0.2);
          GameBus.audio.play('till');
          this.spawnBurst(tx * 16 + 8, ty * 16 + 8, 0xa8e07c, 5, 10);
          this.floatingText(tx * 16 + 8, ty * 16, res.message, '#b8f7a6');
        } else {
          GameBus.toast(res.message);
        }
        return;
      }
    }

    this.performSlash();
  }

  private performSlash(): void {
    if (this.attackCooldown > 0) return;
    this.attackCooldown = 0.28;
    this.triggerActionPose('swing', 0.22);
    GameBus.audio.play('swing');

    const reach = GameBus.gsm.state.upgrades.weapon >= 2 ? 28 : 24;
    const sx = this.player.x + this.facing.x * reach;
    const sy = this.player.y + this.facing.y * reach;

    this.playActionFx(
      'fx_slash',
      sx,
      sy - 10,
      GameBus.gsm.state.upgrades.weapon >= 2 ? 38 : 30,
      30,
      0xffe09c,
      this.facing.x < 0,
      this.facing.y < 0
    );

    // Hit enemies with weapon tier, Ember Ring bonus & 40ms crit hit-stop
    const gear = GameBus.gsm.getDerivedGearStats();
    const dmgBase = Math.round(
      getWeaponDamage(GameBus.gsm.state.upgrades.weapon) * (1 + gear.weaponDamageBonusPct / 100)
    );
    const critChance =
      (GameBus.gsm.state.upgrades.weapon >= 3 ? 0.35 : 0.08) +
      (gear.hasEmberCrit ? 0.15 : 0);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (Math.hypot(e.sprite.x - sx, e.sprite.y - sy) <= 32) {
        const isCrit = Math.random() < critChance;
        const dmg = isCrit ? Math.round(dmgBase * 1.5) : dmgBase;
        e.hp -= dmg;
        e.hitFlash = 0.16;
        const pushAngle = Math.atan2(e.sprite.y - this.player.y, e.sprite.x - this.player.x);
        e.vx = Math.cos(pushAngle) * 140;
        e.vy = Math.sin(pushAngle) * 140;
        GameBus.audio.play('hit');
        this.spawnBurst(
          e.sprite.x,
          e.sprite.y - 12,
          isCrit && gear.hasEmberCrit ? 0xff7b29 : isCrit ? 0xffe066 : 0xffdfc4,
          isCrit ? 10 : 6,
          isCrit ? 22 : 18
        );
        if (isCrit) this.hitStopTimer = 0.04;
        this.cameras.main.shake(75, isCrit ? 0.004 : 0.0028);
        this.floatingText(
          e.sprite.x,
          e.sprite.y - e.baseSize * 0.8,
          isCrit ? `Crit ${dmg}` : `-${dmg}`,
          isCrit && gear.hasEmberCrit ? '#ff944d' : isCrit ? '#ffe066' : '#ffffff'
        );
        e.hpBar.setVisible(true);
        e.hpBar.setDisplaySize(Math.max(0, (e.hp / e.maxHp) * 24), 3);

        if (e.hp <= 0) {
          const drops = GameBus.gsm.recordEnemyDefeat(e.species);
          const names = drops.map((d) => ITEMS[d].name).join(', ');
          for (const dropId of drops) {
            this.spawnWorldDrop(dropId, e.sprite.x, e.sprite.y - 6);
          }
          this.spawnBurst(e.sprite.x, e.sprite.y - 10, 0xffe89c, 9, 24);
          GameBus.toast(`Hunted ${e.species.replace('_', ' ')} — got ${names}`);
          this.floatingText(e.sprite.x, e.sprite.y - e.baseSize * 0.9, `+${names}`, '#ffe89c');
          e.sprite.destroy();
          e.shadow.destroy();
          e.hpBar.destroy();
          e.telegraphLine?.destroy();
          this.enemies.splice(i, 1);
          GameBus.audio.play('coin');
        }
      }
    }

    this.tryHitNearbyNode();
  }

  private tryHitNearbyNode(): boolean {
    const px = this.player.x + this.facing.x * 16;
    const py = this.player.y + this.facing.y * 16;
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const n = this.nodes[i];
      if (n.depleted) continue;
      if (Math.hypot(n.x - px, n.y - py) <= (n.kind === 'tree' || n.kind === 'banana_tree' || n.kind === 'fruit_tree' ? 36 : 28)) {
        if (n.kind === 'forage' || n.kind === 'banana_tree' || n.kind === 'fruit_tree') {
          this.collectNode(i);
          return true;
        }
        n.hitCount += 1;
        const isOre = n.itemId === 'iron_scrap' || n.itemId === 'river_ore';
        GameBus.audio.play(n.kind === 'tree' ? 'chop' : isOre ? 'mine' : 'hit');
        this.spawnBurst(
          n.x,
          n.y - (n.kind === 'tree' ? 20 : 8),
          n.kind === 'tree' ? 0x8dc262 : isOre ? 0xffe08a : 0xe8d0a0,
          n.kind === 'tree' ? 7 : 5,
          16
        );
        this.cameras.main.shake(65, n.kind === 'tree' ? 0.003 : 0.0022);
        this.tweens.add({
          targets: n.sprite,
          x: n.x + (n.kind === 'tree' ? 4 : 3),
          yoyo: true,
          duration: 60,
        });
        if (n.hitCount >= n.maxHits) {
          this.collectNode(i);
        } else {
          this.floatingText(
            n.x,
            n.y - (n.kind === 'tree' ? 46 : 18),
            n.kind === 'tree' ? `Chop ${n.hitCount}/${n.maxHits}` : `Hit ${n.hitCount}/${n.maxHits}`,
            '#ffe89c'
          );
        }
        return true;
      }
    }
    return false;
  }

  private collectNode(idx: number): void {
    const n = this.nodes[idx];
    if (!n || n.depleted) return;

    if (n.kind === 'tree') {
      const res = GameBus.gsm.chopHardwoodTree(n.id);
      if (!res.ok) {
        GameBus.toast(res.message);
        return;
      }
      n.depleted = true;
      if (n.solidRect) {
        const si = this.solidRects.indexOf(n.solidRect);
        if (si !== -1) this.solidRects.splice(si, 1);
      }
      // Remove old tree sprite from wind sway so topple tween runs cleanly
      const swIdx = this.swayingProps.findIndex((s) => s.img === n.sprite);
      if (swIdx !== -1) this.swayingProps.splice(swIdx, 1);

      const fallingTree = n.sprite;
      const stump = this.add
        .image(n.x, n.y, 'nature_tree_stump')
        .setOrigin(0.5, 0.92)
        .setDisplaySize(30, 26)
        .setDepth(n.y - 1);
      n.sprite = stump;
      n.shadow.setDisplaySize(22, 7);

      const fallDir = this.player.x <= n.x ? 1 : -1;
      fallingTree.setDepth(n.y + 40);
      this.tweens.add({
        targets: fallingTree,
        rotation: fallDir * 1.4,
        x: n.x + fallDir * 16,
        alpha: 0,
        duration: 420,
        ease: 'Quad.easeIn',
        onComplete: () => {
          fallingTree.destroy();
          this.spawnBurst(n.x + fallDir * 18, n.y - 6, 0xbfa37c, 9, 18);
        },
      });
      for (let d = 0; d < Math.min(3, res.qty); d++) {
        this.spawnWorldDrop('hardwood', n.x, n.y - 8);
      }
      GameBus.audio.play('harvest');
      this.spawnBurst(n.x, n.y - 18, 0xc7e892, 10, 20);
      GameBus.toast(res.message);
      this.floatingText(n.x, n.y - 42, `+${res.qty} Hardwood`, '#ffe89c');
      return;
    }

    if (n.kind === 'banana_tree') {
      const res = GameBus.gsm.harvestBananaTree(n.id);
      if (!res.ok) {
        GameBus.toast(res.message);
        return;
      }
      n.depleted = true;
      n.sprite.setTexture('nature_tree_banana_empty');
      this.tweens.add({
        targets: n.sprite,
        x: n.x + 3,
        yoyo: true,
        repeat: 1,
        duration: 60,
      });
      GameBus.audio.play('harvest');
      this.showPickedItem('saba_banana');
      this.spawnWorldDrop('saba_banana', n.x, n.y - 12);
      this.spawnBurst(n.x, n.y - 30, 0xffe066, 9, 18);
      GameBus.toast(res.message);
      this.floatingText(n.x, n.y - 48, `+${res.qty} Saba Banana`, '#ffe588');
      return;
    }

    if (n.kind === 'fruit_tree') {
      const kind = n.itemId === 'tamarind' ? 'tamarind' : 'coconut';
      const res = GameBus.gsm.harvestFruitTree(n.id, kind);
      if (!res.ok) {
        GameBus.toast(res.message);
        return;
      }
      n.depleted = true;
      n.sprite.setTexture(kind === 'tamarind' ? 'nature_tree_tamarind_empty' : 'nature_tree_coconut_empty');
      this.tweens.add({
        targets: n.sprite,
        x: n.x + 3,
        yoyo: true,
        repeat: 1,
        duration: 60,
      });
      GameBus.audio.play('harvest');
      this.showPickedItem(kind);
      this.spawnWorldDrop(kind, n.x, n.y - 12);
      this.spawnBurst(n.x, n.y - 32, kind === 'tamarind' ? 0xd99e46 : 0xeef5d8, 9, 18);
      GameBus.toast(res.message);
      this.floatingText(
        n.x,
        n.y - 50,
        kind === 'tamarind' ? `+${res.qty} Sampalok` : `+${res.qty} Coconut`,
        '#ffe588'
      );
      return;
    }

    if (n.kind === 'forage') {
      const isRainy = GameBus.gsm.state.weather === 'rainy';
      const qty = n.itemId === 'kabute' && isRainy ? 2 : 1;
      if (GameBus.gsm.collectForage(n.id, n.itemId, qty)) {
        GameBus.audio.play('harvest');
        this.showPickedItem(n.itemId);
        this.spawnWorldDrop(n.itemId, n.x, n.y - 6);
        this.spawnBurst(n.x, n.y - 6, 0xc7f0a8, 7, 16);
        const rainNote = n.itemId === 'kabute' && isRainy ? ' (Rain-fresh Kabute!)' : '';
        GameBus.toast(`Foraged ${qty}× ${ITEMS[n.itemId].name}${rainNote}`);
        this.floatingText(n.x, n.y - 16, `+${qty} ${ITEMS[n.itemId].name}`, '#b8f7a6');
      }
    } else {
      const before = GameBus.gsm.getItemCount(n.itemId);
      if (!GameBus.gsm.collectScavenge(n.id, n.itemId, 2)) {
        GameBus.toast('Too tired to gather materials.');
        return;
      }
      const gained = Math.max(2, GameBus.gsm.getItemCount(n.itemId) - before);
      GameBus.audio.play('harvest');
      this.showPickedItem(n.itemId);
      for (let d = 0; d < Math.min(3, gained); d++) {
        this.spawnWorldDrop(n.itemId, n.x, n.y - 6);
      }
      this.spawnBurst(n.x, n.y - 8, 0xffe09c, 8, 18);
      GameBus.toast(`Gathered ${gained}× ${ITEMS[n.itemId].name}`);
      this.floatingText(n.x, n.y - 16, `+${gained} ${ITEMS[n.itemId].name}`, '#ffe89c');
    }
    n.sprite.destroy();
    n.shadow.destroy();
    this.nodes.splice(idx, 1);
  }

  private updateAnimals(dt: number): void {
    const worldH = this.zoneDef.rows * 16;
    const worldW = this.zoneDef.cols * 16;

    for (const a of this.animalEntities) {
      const housingKind = a.data.species === 'chicken' ? 'coop' : 'barn';
      const home =
        GameBus.gsm.state.buildings.find((b) => b.id === a.data.homeBuildingId) ??
        GameBus.gsm.state.buildings.find((b) => b.kind === housingKind);
      const hDef = home ? FARM_BUILDINGS[home.kind] : null;
      const minX = home && hDef ? Math.max(48, (home.tx - 0.5) * 16 + 10) : 30 * 16;
      const maxX = home && hDef ? Math.min(worldW - 48, (home.tx + hDef.tileW + 0.5) * 16 - 10) : 36 * 16;
      const minY = home && hDef ? (home.ty + hDef.tileH) * 16 + 6 : 10 * 16;
      const maxY = home && hDef ? Math.min(worldH - 48, (home.ty + hDef.tileH + 3) * 16 - 6) : 13 * 16;

      a.moveTimer -= dt * 1000;
      if (a.moveTimer <= 0) {
        a.moveTimer = Phaser.Math.Between(1400, 3200);
        if (Math.random() < 0.45) {
          a.dirX = 0;
          a.dirY = 0;
        } else {
          const ang = Math.random() * Math.PI * 2;
          a.dirX = Math.cos(ang);
          a.dirY = Math.sin(ang);
        }
      }
      const nx = Phaser.Math.Clamp(a.data.x + a.dirX * 18 * dt, minX, maxX);
      const ny = Phaser.Math.Clamp(a.data.y + a.dirY * 18 * dt, minY, maxY);
      a.data.x = nx;
      a.data.y = ny;

      const moving = Math.hypot(a.dirX, a.dirY) > 0.1;
      let hopY = 0;
      let sx = 1;
      let sy = 1;
      let frame = 0;

      if (moving) {
        frame = Math.floor(this.animTime * 9 + a.phase * 2) % 5;
        const wave = Math.sin(this.animTime * 10 + a.phase);
        hopY = Math.abs(wave) * (a.data.species === 'chicken' ? 1.8 : 1.1);
        sx = 1 + Math.cos(this.animTime * 18 + a.phase) * 0.03;
        sy = 1 - Math.cos(this.animTime * 18 + a.phase) * 0.03;
      } else {
        const breath = Math.sin(this.animTime * 3.6 + a.phase);
        sx = 1 + breath * 0.028;
        sy = 1 - breath * 0.028;
        a.peckTimer -= dt * 1000;
        if (a.peckTimer <= 0) {
          a.peckTimer = Phaser.Math.Between(2400, 4800);
          a.peckAnim = 0.54;
        }
        if (a.peckAnim > 0) {
          a.peckAnim = Math.max(0, a.peckAnim - dt);
          const p = 1 - a.peckAnim / 0.54;
          frame = 6 + Math.min(2, Math.floor(p * 3));
        } else if (a.data.produceReady && Math.sin(this.animTime * 4.5 + a.phase) > 0.45) {
          frame = 9;
          hopY = 2.5;
        } else {
          const blink = (this.animTime + a.phase) % 3.4 > 3.22;
          frame = blink ? 5 : 0;
        }
      }

      a.sprite.setFrame(frame);
      a.sprite.setPosition(nx, ny - Math.round(hopY)).setDepth(ny);
      a.sprite.setDisplaySize(Math.round(a.baseSize * sx), Math.round(a.baseSize * sy));
      a.sprite.setRotation(0);
      if (Math.abs(a.dirX) > 0.1) a.sprite.setFlipX(a.dirX < 0);
      const shW = a.data.species === 'chicken' ? 14 : 24;
      const shH = a.data.species === 'chicken' ? 5 : 8;
      a.shadow.setPosition(nx, ny + 3).setDisplaySize(shW - hopY * 0.7, shH).setDepth(ny - 1);

      const playerDist = Math.hypot(this.player.x - nx, this.player.y - ny);
      let pipKey: string | null = null;
      let pipSize = 12;
      if (a.data.produceReady) {
        pipKey = a.data.species === 'chicken' ? 'item_egg' : 'item_milk';
      } else if (GameBus.gsm.canHarvestAnimalMeat(a.data)) {
        pipKey = 'fx_sparkle';
        pipSize = 9;
      } else if (!a.data.fedToday && playerDist < 130) {
        pipKey = 'fx_feed_pip';
        pipSize = 11;
      }

      if (pipKey) {
        const bob = Math.sin(this.animTime * 4.8 + a.phase) * 1.5;
        a.badgeIcon
          .setTexture(pipKey)
          .setDisplaySize(pipSize, pipSize)
          .setPosition(nx, ny - a.baseSize * 0.92 - hopY * 0.5 + bob)
          .setDepth(ny + 50)
          .setVisible(true);
      } else {
        a.badgeIcon.setVisible(false);
      }
    }
  }

  private updateEnemies(dt: number): void {
    const worldW = this.zoneDef.cols * 16;
    const worldH = this.zoneDef.rows * 16;
    const maxY = this.zoneDef.id === 'river' ? 21 * 16 - 6 : worldH - 40;

    for (const e of this.enemies) {
      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        e.sprite.setTint(0xff6b6b);
      } else {
        e.sprite.clearTint();
      }

      const dx = this.player.x - e.sprite.x;
      const dy = this.player.y - e.sprite.y;
      const dist = Math.hypot(dx, dy);
      e.stateTimer -= dt * 1000;

      if (e.state === 'patrol') {
        if (dist < 85 && e.species !== 'jungle_fowl') {
          e.state = 'telegraph';
          e.stateTimer = e.species === 'wild_boar' ? 650 : 450;
          e.targetX = this.player.x;
          e.targetY = this.player.y;
          e.vx = 0;
          e.vy = 0;
          if (e.species === 'wild_boar') {
            const ang = Math.atan2(dy, dx);
            e.telegraphLine = this.add
              .rectangle(e.sprite.x, e.sprite.y, 70, 6, 0xff4444, 0.55)
              .setOrigin(0, 0.5)
              .setRotation(ang)
              .setDepth(2);
          }
        } else if (dist < 70 && e.species === 'jungle_fowl') {
          // Fowl darts playfully away from chef
          const ang = Math.atan2(-dy, -dx);
          e.vx = Math.cos(ang) * 56;
          e.vy = Math.sin(ang) * 56;
        } else if (e.stateTimer <= 0) {
          e.stateTimer = Phaser.Math.Between(1200, 2400);
          const ang = Math.random() * Math.PI * 2;
          e.vx = Math.cos(ang) * 20;
          e.vy = Math.sin(ang) * 20;
        }
      } else if (e.state === 'telegraph') {
        if (e.stateTimer <= 0) {
          e.telegraphLine?.destroy();
          e.telegraphLine = undefined;
          const ang = Math.atan2(e.targetY - e.sprite.y, e.targetX - e.sprite.x);
          const spd = e.species === 'wild_boar' ? 148 : 88;
          e.vx = Math.cos(ang) * spd;
          e.vy = Math.sin(ang) * spd;
          e.state = 'charge';
          e.stateTimer = e.species === 'wild_boar' ? 480 : 380;
          this.spawnDustPuff(e.sprite.x, e.sprite.y + 2, 0xd4b88c);
        }
      } else if (e.state === 'charge') {
        if (e.stateTimer <= 0) {
          e.vx = 0;
          e.vy = 0;
          e.state = 'cooldown';
          e.stateTimer = 900;
        }
      } else if (e.state === 'cooldown') {
        e.vx *= 0.85;
        e.vy *= 0.85;
        if (e.stateTimer <= 0) e.state = 'patrol';
      }

      // Apply velocity with axis-separated solid collisions & River Crab pier clamping
      const baseMaxY = this.zoneDef.id === 'river' ? 20.8 * 16 : maxY;
      const hitAt = (tx: number, ty: number): boolean => {
        const rect = new Phaser.Geom.Rectangle(tx - 6, ty - 6, 12, 10);
        return (
          this.solidRects.some((r) => Phaser.Geom.Intersects.RectangleToRectangle(rect, r)) ||
          this.buildingSolids.some((r) => Phaser.Geom.Intersects.RectangleToRectangle(rect, r))
        );
      };
      let nx = Phaser.Math.Clamp(e.sprite.x + e.vx * dt, 24, worldW - 24);
      if (hitAt(nx, e.sprite.y)) {
        nx = e.sprite.x;
        if (e.state === 'charge') e.vx = -e.vx * 0.25;
        else e.vx *= -0.5;
      }
      const pierMaxY =
        this.zoneDef.id === 'river' && e.species === 'river_crab' && nx >= 19.5 * 16 && nx <= 28.5 * 16
          ? 20.0 * 16
          : baseMaxY;
      let ny = Phaser.Math.Clamp(e.sprite.y + e.vy * dt, 32, pierMaxY);
      if (hitAt(nx, ny)) {
        ny = e.sprite.y;
        if (e.state === 'charge') e.vy = -e.vy * 0.25;
        else e.vy *= -0.5;
      }
      const speed = Math.hypot(e.vx, e.vy);

      // 10-frame species sprite sheet animation (0..4 patrol/move, 5..7 telegraph, 8..9 charge)
      let frame = 0;
      let sx = 1;
      let sy = 1;
      let shakeX = 0;
      let originY = 0.85;

      if (e.state === 'telegraph') {
        frame = 5 + (Math.floor(this.animTime * 7 + e.phase) % 3);
        shakeX = Math.sin(this.animTime * 48) * 1.4;
        sx = 1.08;
        sy = 0.92;
      } else if (e.state === 'charge') {
        frame = 8 + (Math.floor(this.animTime * 11 + e.phase) % 2);
        sx = 1.08;
        sy = 0.93;
        originY = 0.85 + Math.abs(Math.sin(this.animTime * 18)) * 0.1;
      } else if (speed > 6) {
        if (e.species === 'jungle_fowl') {
          frame = Math.floor(this.animTime * 12 + e.phase) % 5;
          originY = 0.85 + Math.abs(Math.sin(this.animTime * 14 + e.phase)) * 0.14;
        } else if (e.species === 'river_crab') {
          frame = Math.floor(this.animTime * 10 + e.phase) % 5;
          originY = 0.85 + Math.abs(Math.sin(this.animTime * 12 + e.phase)) * 0.04;
        } else {
          frame = Math.floor(this.animTime * 9 + e.phase) % 5;
          originY = 0.85 + Math.abs(Math.sin(this.animTime * 10 + e.phase)) * 0.06;
        }
      } else {
        // Gentle idle breathing + occasional alert/scuttle frame 0..1 on crabs
        if (e.species === 'river_crab') {
          frame = Math.floor(this.animTime * 3.5 + e.phase) % 5;
        } else {
          const blink = (this.animTime + e.phase) % 3.2 > 3.0;
          frame = blink ? 5 : 0;
        }
        const b = Math.sin(this.animTime * 4 + e.phase);
        sx = 1 + b * 0.03;
        sy = 1 - b * 0.03;
      }

      e.sprite.setFrame(frame);
      e.sprite.setOrigin(0.5, originY);
      e.sprite.setPosition(nx + shakeX, ny).setDepth(ny);
      e.sprite.setDisplaySize(Math.round(e.baseSize * sx), Math.round(e.baseSize * sy));
      e.sprite.setRotation(0);
      if (Math.abs(e.vx) > 2 && e.species !== 'river_crab') e.sprite.setFlipX(e.vx < 0);
      e.shadow.setPosition(nx, ny + 3).setDepth(ny - 1);
      e.hpBar.setPosition(nx, ny - e.baseSize * 0.72).setDepth(ny + 20);

      // Friction for knockback in patrol
      if (e.state === 'patrol') {
        e.vx *= 0.96;
        e.vy *= 0.96;
      }

      // Contact damage to player
      if (dist < 18 && this.invulnTimer <= 0 && e.species !== 'jungle_fowl') {
        const dmg = e.species === 'wild_boar' ? 16 : 10;
        this.invulnTimer = 1.0;
        const hpBefore = GameBus.gsm.state.hp;
        const fainted = GameBus.gsm.damagePlayer(dmg);
        const actualDmg = Math.max(0, hpBefore - GameBus.gsm.state.hp);
        const pushScale = 1 - GameBus.gsm.getDerivedGearStats().knockbackResistPct / 100;
        if (pushScale > 0 && dist > 0.01) {
          this.moveWithCollisions((dx / dist) * 10 * pushScale, (dy / dist) * 10 * pushScale);
        }
        GameBus.audio.play('hit');
        this.cameras.main.shake(120, 0.005);
        this.floatingText(this.player.x, this.player.y - 38, `-${actualDmg} HP`, '#ff8a8a');
        if (fainted) {
          GameBus.toast('You fainted! Resting safely back at the Farmyard.');
          GameBus.gsm.state.hp = Math.round(GameBus.gsm.state.maxHp * 0.7);
          GameBus.gsm.state.stamina = Math.max(25, Math.round(GameBus.gsm.state.stamina * 0.7));
          this.warpTo('farm', 16, 16);
          return;
        }
      }
    }
  }

  private checkPortals(): void {
    const ptx = this.player.x / 16;
    const pty = this.player.y / 16;
    for (const pt of this.zoneDef.portals) {
      if (ptx >= pt.tx - 0.1 && ptx <= pt.tx + pt.w + 0.1 && pty >= pt.ty - 0.1 && pty <= pt.ty + pt.h + 0.1) {
        this.warpTo(pt.toZone, pt.spawnTx, pt.spawnTy);
        return;
      }
    }
  }

  private warpTo(zone: ZoneId, spawnTx: number, spawnTy: number): void {
    if (this.transitionLock) return;
    this.transitionLock = true;
    this.cameras.main.fadeOut(160, 32, 18, 10);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      GameBus.gsm.setZone(zone);
      this.scene.restart({ zone, spawnTx, spawnTy });
    });
  }

  private updatePrompt(): void {
    if (this.playerSeatedSeat) {
      this.interactPointer.setVisible(false);
      this.activePromptAction = () => this.standFromSeat();
      GameBus.setPrompt({ key: 'E', text: 'Stand up' });
      return;
    }

    let bestDist = 42;
    let promptText: string | null = null;
    let action: (() => void) | null = null;
    let pointerTarget: { x: number; y: number } | null = null;

    // 1. Check nearby ready crops
    if (this.zoneDef.id === 'farm') {
      const plot = this.getTargetFarmPlot();
      if (plot?.ready && plot.cropId) {
        promptText = `Harvest ${ITEMS[plot.cropId].name}`;
        pointerTarget = { x: plot.tx * 16 + 8, y: plot.ty * 16 - 4 };
        action = () => this.performHarvestPlot(plot);
        bestDist = 0;
      }
    }

    // 2. Check nearby livestock
    for (const a of this.animalEntities) {
      const d = Math.hypot(a.data.x - this.player.x, a.data.y - this.player.y);
      if (d < bestDist) {
        bestDist = d;
        promptText = `${a.data.name} (${a.data.species})`;
        pointerTarget = { x: a.data.x, y: a.data.y - a.baseSize - 4 };
        action = () => {
          this.spawnHeart(a.data.x, a.data.y - a.baseSize);
          GameBus.onOpenModal?.('animal', a.data.id);
        };
      }
    }

    // 3. Check nearby forage/scavenge/tree nodes
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (n.depleted) continue;
      const d = Math.hypot(n.x - this.player.x, n.y - this.player.y);
      const radius = n.kind === 'tree' || n.kind === 'banana_tree' || n.kind === 'fruit_tree' ? 48 : bestDist;
      if (d < radius && d < bestDist + 10) {
        bestDist = d;
        promptText = n.label;
        const pOff =
          n.kind === 'tree'
            ? 72
            : n.kind === 'fruit_tree'
              ? 70
              : n.kind === 'banana_tree'
                ? 66
                : n.kind === 'scavenge'
                  ? 38
                  : 24;
        pointerTarget = { x: n.x, y: n.y - pOff };
        action =
          n.kind === 'tree'
            ? () => {
                this.facing = Math.abs(n.x - this.player.x) > Math.abs(n.y - this.player.y)
                  ? { x: Math.sign(n.x - this.player.x) || 1, y: 0 }
                  : { x: 0, y: Math.sign(n.y - this.player.y) || -1 };
                this.tryHitNearbyNode();
              }
            : () => this.collectNode(i);
      }
    }

    // 4. Check landmarks (using live sprite position for moving/seated NPCs)
    for (const lm of this.zoneDef.landmarks) {
      const liveNpc = lm.spriteKey.startsWith('npc_')
        ? this.animatedNpcs.find((n) => n.landmarkId === lm.id)
        : undefined;
      const lx = liveNpc ? liveNpc.sprite.x : lm.tx * 16 + 8;
      const ly = liveNpc ? liveNpc.sprite.y : lm.ty * 16 + 16;
      const d = Math.hypot(lx - this.player.x, ly - this.player.y);
      const radius = lm.solid ? 58 : 40;
      if (d < radius && d < bestDist + 24) {
        bestDist = d;
        promptText = lm.label;
        pointerTarget = { x: lx, y: ly - (lm.spriteKey.startsWith('npc_') ? 44 : 28) };
        action = () => this.triggerLandmark(lm.interactType);
      }
    }

    // 5. Check player-placed Farm Buildings
    if (this.zoneDef.id === 'farm') {
      for (const b of GameBus.gsm.state.buildings) {
        const def = FARM_BUILDINGS[b.kind];
        const bx = (b.tx + def.tileW / 2) * 16;
        const by = (b.ty + def.tileH) * 16 + 4;
        const d = Math.hypot(bx - this.player.x, by - this.player.y);
        if (d < 48 && d < bestDist + 20) {
          bestDist = d;
          pointerTarget = { x: bx, y: by - def.displayH * 0.85 };
          promptText =
            b.kind === 'coop'
              ? 'Manage Chicken Coop'
              : b.kind === 'barn'
                ? 'Manage Pig & Goat Barn'
                : b.kind === 'well'
                  ? 'Refill Watering Can'
                  : 'Culinary Prep Shed (Bonuses)';
          action = () => this.triggerLandmark(b.kind);
        }
      }
    }

    // 6. Check unoccupied outdoor bench seats
    let seatBest = 36;
    let closestSeat: WorldSeat | null = null;
    for (const seat of this.worldSeats) {
      if (this.seatOccupiedBy.has(seat.index)) continue;
      const d = Math.hypot(seat.x - this.player.x, seat.y - this.player.y);
      if (d < seatBest && d < bestDist) {
        seatBest = d;
        closestSeat = seat;
      }
    }
    if (closestSeat) {
      promptText = closestSeat.label;
      pointerTarget = { x: closestSeat.x, y: closestSeat.y - 26 };
      action = () => this.sitOnSeat(closestSeat!);
    }

    // 7. Plaza Fountain / Riverbank shoreline water refill & Riverbank pier fishing
    if (!promptText) {
      const canRefill =
        this.isNearRefillWater() &&
        (GameBus.gsm.state.equippedSlot === 'watering_can' ||
          GameBus.gsm.state.waterLevel < GameBus.gsm.state.maxWaterLevel);
      if (canRefill) {
        promptText = 'Refill Watering Can';
        action = () => {
          GameBus.gsm.refillWateringCan();
          GameBus.audio.play('splash');
          this.triggerActionPose('water', 0.25);
          this.spawnBurst(this.player.x, this.player.y + 4, 0x99e0ff, 8, 16);
          GameBus.toast(
            `Watering can refilled (${GameBus.gsm.state.waterLevel}/${GameBus.gsm.state.maxWaterLevel})`
          );
        };
      } else if (this.canCastFishingRod()) {
        promptText = 'Cast Fishing Rod';
        action = () => {
          GameBus.gsm.setEquippedSlot('fishing_rod');
          this.startFishing(false);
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

    this.activePromptAction = action;
    GameBus.setPrompt(promptText ? { key: 'E', text: promptText } : null);
  }

  private tryInteract(): void {
    if (this.activePromptAction) {
      this.activePromptAction();
    } else {
      this.useEquippedAction();
    }
  }

  private triggerLandmark(type: string): void {
    GameBus.audio.play('click');
    const markTalk = (landmarkId: string) => {
      const npc = this.animatedNpcs.find((n) => n.landmarkId === landmarkId);
      if (npc) npc.talkTimer = Math.max(npc.talkTimer, 4.0);
    };
    switch (type) {
      case 'well':
        GameBus.gsm.refillWateringCan();
        GameBus.audio.play('water');
        GameBus.toast(`Watering can refilled (${GameBus.gsm.state.waterLevel}/${GameBus.gsm.state.maxWaterLevel})`);
        break;
      case 'eatery':
        GameBus.onOpenModal?.('menu_board');
        break;
      case 'coop':
      case 'barn':
        GameBus.onOpenModal?.('coop_overview');
        break;
      case 'prep_shed':
        GameBus.onOpenModal?.('prep_shed');
        break;
      case 'bed':
        GameBus.onOpenModal?.('confirm_sleep');
        break;
      case 'market':
        markTalk('npc_vendor');
        GameBus.onOpenModal?.('market');
        break;
      case 'blacksmith':
        markTalk('npc_blacksmith');
        GameBus.onOpenModal?.('blacksmith');
        break;
      case 'notice_board':
        GameBus.onOpenModal?.('notice_board');
        break;
      case 'npc_mayor':
        markTalk('npc_mayor');
        GameBus.onOpenModal?.('npc_dialogue', 'mayor');
        break;
      case 'npc_critic':
        markTalk('npc_critic');
        GameBus.onOpenModal?.('npc_dialogue', 'critic');
        break;
      case 'npc_grandma':
        markTalk('npc_grandma');
        GameBus.onOpenModal?.('npc_dialogue', 'grandma');
        break;
      case 'npc_driver':
        markTalk('npc_driver');
        GameBus.onOpenModal?.('npc_dialogue', 'driver');
        break;
      case 'npc_fisherman':
        markTalk('npc_fisherman');
        GameBus.onOpenModal?.('npc_dialogue', 'fisherman');
        break;
      case 'npc_child_boy':
        markTalk('npc_child_boy');
        GameBus.onOpenModal?.('npc_dialogue', 'child_boy');
        break;
      case 'npc_child_girl':
        markTalk('npc_child_girl');
        GameBus.onOpenModal?.('npc_dialogue', 'child_girl');
        break;
      case 'npc_student':
        markTalk('npc_student');
        GameBus.onOpenModal?.('npc_dialogue', 'student');
        break;
      case 'npc_neighbor_woman':
        markTalk('npc_neighbor_woman');
        GameBus.onOpenModal?.('npc_dialogue', 'neighbor_woman');
        break;
      case 'npc_neighbor_man':
        markTalk('npc_neighbor_man');
        GameBus.onOpenModal?.('npc_dialogue', 'neighbor_man');
        break;
    }
  }

  private floatingText(x: number, y: number, text: string, color: string): void {
    const t = this.add
      .text(x, y, text, {
        fontFamily: 'Pixelify Sans, sans-serif',
        fontSize: '10px',
        color,
        stroke: '#26140c',
        strokeThickness: 3,
        resolution: 2,
      })
      .setOrigin(0.5, 1)
      .setDepth(10001);
    this.tweens.add({
      targets: t,
      y: y - 20,
      alpha: 0,
      duration: 900,
      onComplete: () => t.destroy(),
    });
  }
}
