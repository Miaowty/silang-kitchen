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
    dashDirX = 0,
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
  let rot = 0;
  let originY = 0.85;

  if (dashing) {
    sx = 1.16;
    sy = 0.88;
    rot = dashDirX * 0.14;
  } else if (actionPunchTimer > 0) {
    const p = actionPunchTimer / 0.16;
    sx = 1 + 0.18 * p;
    sy = 1 - 0.14 * p;
    rot = facing.x * 0.15 * p;
  } else if (moving) {
    const hop = Math.abs(Math.sin(walkTimer * 12));
    originY = 0.85 + hop * 0.09;
    sx = 1 + Math.sin(walkTimer * 24) * 0.04;
    sy = 1 - Math.sin(walkTimer * 24) * 0.04;
    rot = Math.sin(walkTimer * 12) * 0.055;
  } else if (talking) {
    // Expressive chat bob & tilt cadence while talking
    const chat = Math.sin(animTime * 9.5 + phase);
    originY = 0.85 + Math.max(0, chat) * 0.04;
    sx = 1 + chat * 0.035;
    sy = 1 - chat * 0.035;
    rot = Math.sin(animTime * 5.2 + phase) * 0.045;
  } else {
    const breath = Math.sin(animTime * 3.4 + phase);
    sx = 1 + breath * 0.028;
    sy = 1 - breath * 0.028;
  }

  sprite.setOrigin(0.5, originY);
  sprite.setDisplaySize(baseSize * sx, baseSize * sy);
  sprite.setRotation(rot);

  if (shadow) {
    shadow.setAlpha(1);
    shadow.setDisplaySize(24 * (1.06 - (originY - 0.85) * 1.6), 8);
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
  sprite.setDisplaySize(baseSize * sx, baseSize * sy);
  sprite.setRotation(0);

  if (shadow) {
    shadow.setAlpha(0.28);
    shadow.setDisplaySize(20, 6);
  }
}
