import type Phaser from 'phaser';

export interface FacingDir {
  x: number;
  y: number;
}

export type SeatFacing = 'down' | 'left' | 'right';

export interface WalkPoseOptions {
  sprite: Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Image;
  sheetKey: string;
  facing: FacingDir;
  moving: boolean;
  walkTimer: number;
  animTime: number;
  phase?: number;
  baseSize?: number;
  dashing?: boolean;
  dashDirX?: number;
  actionPunchTimer?: number;
  talking?: boolean;
}

export interface SeatedPoseOptions {
  sprite: Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Image;
  sheetKey: string;
  seatFacing: SeatFacing;
  animTime: number;
  phase?: number;
  baseSize?: number;
  eating?: boolean;
  talking?: boolean;
}

/**
 * Shared 4-direction walk + idle animation driver used identically by the Chef
 * and every NPC (Down: 0..3, Up: 4..7, Right/Left: 8..11).
 */
export function applyCharacterWalkPose(opts: WalkPoseOptions): void {
  const {
    sprite,
    shadow,
    sheetKey,
    facing,
    moving,
    walkTimer,
    animTime,
    phase = 0,
    baseSize = 44,
    dashing = false,
    actionPunchTimer = 0,
    talking = false,
  } = opts;

  const stepIdx = moving ? Math.floor(walkTimer * 8) % 4 : 0;
  if (facing.y < 0 && Math.abs(facing.y) >= Math.abs(facing.x)) {
    sprite.setTexture(sheetKey, 4 + stepIdx).setFlipX(false);
  } else if (Math.abs(facing.x) > 0 && Math.abs(facing.x) >= Math.abs(facing.y)) {
    sprite.setTexture(sheetKey, 8 + stepIdx).setFlipX(facing.x < 0);
  } else {
    sprite.setTexture(sheetKey, stepIdx).setFlipX(false);
  }

  let sx = 1;
  let sy = 1;
  let originY = 0.85;

  if (dashing) {
    sx = 1.15;
    sy = 0.88;
  } else if (actionPunchTimer > 0) {
    const p = actionPunchTimer / 0.16;
    sx = 1 + 0.16 * p;
    sy = 1 - 0.12 * p;
    originY = 0.85 + 0.04 * p;
  } else if (moving) {
    const hop = Math.abs(Math.sin(walkTimer * 12));
    originY = 0.85 + hop * 0.09;
    sx = 1 + Math.sin(walkTimer * 24) * 0.04;
    sy = 1 - Math.sin(walkTimer * 24) * 0.04;
  } else if (talking) {
    // Expressive chat bob & squash-stretch cadence while talking (zero pixel rotation!)
    const chat = Math.sin(animTime * 9.5 + phase);
    originY = 0.85 + Math.max(0, chat) * 0.045;
    sx = 1 + chat * 0.035;
    sy = 1 - chat * 0.035;
  } else {
    const breath = Math.sin(animTime * 3.4 + phase);
    sx = 1 + breath * 0.025;
    sy = 1 - breath * 0.025;
  }

  sprite.setOrigin(0.5, originY);
  sprite.setDisplaySize(Math.round(baseSize * sx), Math.round(baseSize * sy));
  sprite.setRotation(0);

  if (shadow) {
    shadow.setAlpha(1);
    shadow.setDisplaySize(Math.round(24 * (1.06 - (originY - 0.85) * 1.6)), 8);
  }
}

/**
 * Shared seated pose driver for benches and dining stools (Row 3):
 * - Down (bench): frame 12 calm, gently nodding/smiling to 13 every ~3.6s (or faster when talking).
 * - Right/Left (stool): frame 14 resting, alternating 14<->15 when eating or chatting.
 */
export function applyCharacterSeatedPose(opts: SeatedPoseOptions): void {
  const {
    sprite,
    shadow,
    sheetKey,
    seatFacing,
    animTime,
    phase = 0,
    baseSize = 44,
    eating = false,
    talking = false,
  } = opts;

  let frame = 12;
  let flipX = false;
  let joyBob = 0;

  if (seatFacing === 'down') {
    const nod = talking
      ? Math.floor(animTime * 3.6 + phase) % 2 === 1
      : (animTime + phase) % 3.6 > 2.85;
    frame = nod ? 13 : 12;
    if (talking && nod) joyBob = 0.03;
  } else {
    flipX = seatFacing === 'left';
    if (eating) {
      const chew = Math.floor(animTime * 3.2 + phase) % 2;
      frame = chew === 0 ? 14 : 15;
      joyBob = chew === 1 ? 0.03 : 0;
    } else if (talking) {
      const speak = Math.floor(animTime * 3.8 + phase) % 2;
      frame = speak === 0 ? 14 : 15;
      joyBob = speak === 1 ? 0.02 : 0;
    } else {
      frame = 14;
    }
  }

  const breath = Math.sin(animTime * (talking ? 7.5 : 2.8) + phase);
  const sx = 1 + breath * (talking ? 0.03 : 0.02);
  const sy = 1 - breath * (talking ? 0.03 : 0.02);

  sprite.setTexture(sheetKey, frame).setFlipX(flipX);
  sprite.setOrigin(0.5, 0.85 + joyBob);
  sprite.setDisplaySize(Math.round(baseSize * sx), Math.round(baseSize * sy));
  sprite.setRotation(0);

  if (shadow) {
    shadow.setAlpha(0.28);
    shadow.setDisplaySize(20, 6);
  }
}

export type CharacterActionKind =
  | 'swing'
  | 'water'
  | 'plant'
  | 'fish_cast'
  | 'fish_reel';

export interface CharacterActionPoseOptions {
  sprite: Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Image;
  sheetKey: string;
  actionSheetKey?: string | null;
  action: CharacterActionKind;
  progress: number; // 0..1
  facing: FacingDir;
  baseSize?: number;
}

/**
 * Plays a crisp directional tool/interaction pose (zero pixel rotation).
 * Uses the dedicated 4x4 Gemini Nano Banana action sheet when loaded; otherwise
 * drives a snappy directional lunge/kneel squash-stretch on the base sheet.
 */
export function applyCharacterActionPose(opts: CharacterActionPoseOptions): void {
  const {
    sprite,
    shadow,
    sheetKey,
    actionSheetKey = null,
    action,
    progress,
    facing,
    baseSize = 44,
  } = opts;
  const p = Math.max(0, Math.min(1, progress));
  const row =
    facing.y < 0 && Math.abs(facing.y) >= Math.abs(facing.x)
      ? 1
      : Math.abs(facing.x) > 0 && Math.abs(facing.x) >= Math.abs(facing.y)
        ? 2
        : 0;
  const flipX = row === 2 && facing.x < 0;

  let sx = 1;
  let sy = 1;
  let originY = 0.85;
  let offsetX = 0;

  if (actionSheetKey) {
    const col = Math.min(3, Math.floor(p * 4));
    const actionRow = action === 'fish_cast' || action === 'fish_reel' ? 3 : row;
    sprite.setTexture(actionSheetKey, actionRow * 4 + col).setFlipX(flipX);
  } else {
    const frame = row * 4 + (action === 'swing' ? (p > 0.35 ? 2 : 1) : 1);
    sprite.setTexture(sheetKey, frame).setFlipX(flipX);
  }

  const impulse = Math.sin(p * Math.PI);
  if (action === 'swing') {
    sx = 1 + 0.14 * impulse;
    sy = 1 - 0.1 * impulse;
    originY = 0.85 + 0.04 * impulse;
    offsetX = row === 2 ? Math.sign(facing.x) * Math.round(3 * impulse) : 0;
  } else if (action === 'water') {
    sx = 1 + 0.06 * impulse;
    sy = 1 - 0.07 * impulse;
    originY = 0.83;
  } else if (action === 'plant') {
    sx = 1 + 0.1 * impulse;
    sy = 1 - 0.16 * impulse;
    originY = 0.8;
  } else if (action === 'fish_cast') {
    sx = 1 + 0.08 * impulse;
    sy = 1 + 0.06 * impulse;
    originY = 0.88;
  } else if (action === 'fish_reel') {
    const tug = Math.sin(p * Math.PI * 3);
    sx = 1 + 0.06 * tug;
    sy = 1 - 0.06 * tug;
    originY = 0.84;
  }

  sprite.setOrigin(0.5, originY);
  sprite.setDisplaySize(Math.round(baseSize * sx), Math.round(baseSize * sy));
  sprite.setRotation(0);
  if (offsetX !== 0) {
    sprite.x += offsetX;
  }

  if (shadow) {
    shadow.setAlpha(1);
    shadow.setDisplaySize(Math.round(24 * sx), 8);
  }
}
