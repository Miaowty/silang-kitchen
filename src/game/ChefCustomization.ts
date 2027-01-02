import Phaser from 'phaser';
import type { ChefAppearance, ChefApronPalette, ChefSkinTone, ChefStyleId } from '../types/game';
import { GameBus } from './GameBus';

export interface ChefStyleDef {
  id: ChefStyleId;
  label: string;
  sheetKey: string;
  portrait: string;
}

export const CHEF_STYLES: ChefStyleDef[] = [
  { id: 'classic', label: 'Classic Toque', sheetKey: 'chef_sheet', portrait: './assets/portraits/chef.png' },
  { id: 'female', label: 'Ponytail Toque', sheetKey: 'chef_female_sheet', portrait: './assets/portraits/chef_female.png' },
  { id: 'bandana', label: 'Street Bandana', sheetKey: 'chef_bandana_sheet', portrait: './assets/portraits/chef_bandana.png' },
  { id: 'curly', label: 'Curly Beret', sheetKey: 'chef_curly_sheet', portrait: './assets/portraits/chef_curly.png' },
];

export const APRON_PALETTES: Array<{ id: ChefApronPalette; label: string; swatch: string; target?: [number, number, number] }> = [
  { id: 'default', label: 'Classic', swatch: '#b98b5b' },
  { id: 'crimson', label: 'Crimson', swatch: '#a83c34', target: [168, 60, 52] },
  { id: 'navy', label: 'Indigo', swatch: '#35507d', target: [53, 80, 125] },
  { id: 'sage', label: 'Sage', swatch: '#4f7f56', target: [79, 127, 86] },
  { id: 'gold', label: 'Fiesta Gold', swatch: '#c9932e', target: [201, 147, 46] },
];

export const SKIN_TONES: Array<{ id: ChefSkinTone; label: string; swatch: string; mul: [number, number, number] }> = [
  { id: 'warm', label: 'Warm', swatch: '#c98856', mul: [1, 1, 1] },
  { id: 'light', label: 'Fair', swatch: '#e7b98f', mul: [1.14, 1.13, 1.14] },
  { id: 'tan', label: 'Morena', swatch: '#b27245', mul: [0.91, 0.87, 0.82] },
  { id: 'deep', label: 'Deep', swatch: '#84502e', mul: [0.74, 0.68, 0.62] },
];

export function getChefStyleDef(style: ChefStyleId): ChefStyleDef {
  return CHEF_STYLES.find((s) => s.id === style) ?? CHEF_STYLES[0];
}

export function getActiveChefPortrait(appearance?: ChefAppearance): string {
  return getChefStyleDef(appearance?.style ?? 'classic').portrait;
}

const CUSTOM_KEY = 'chef_custom_sheet';
let lastSignature = '';

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

/**
 * Returns the active Phaser spritesheet key for the player Chef.
 * Uses the raw Nano Banana base sheet when default apron/skin are chosen,
 * or synthesizes a pixel-crisp 4x4 (16-frame @ 88x88) recolored sheet otherwise.
 */
export function buildCustomChefTexture(scene: Phaser.Scene, appearance: ChefAppearance): string {
  const styleDef = getChefStyleDef(appearance.style);
  const baseKey = styleDef.sheetKey;
  if (!scene.textures.exists(baseKey)) return 'chef_sheet';

  if (appearance.apron === 'default' && appearance.skin === 'warm') {
    lastSignature = '';
    return baseKey;
  }

  const sig = `${appearance.style}|${appearance.apron}|${appearance.skin}`;
  if (sig === lastSignature && scene.textures.exists(CUSTOM_KEY)) {
    return CUSTOM_KEY;
  }

  const baseTex = scene.textures.get(baseKey);
  const sourceImg = baseTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const w = 352;
  const h = 352;

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sourceImg, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const skinSpec = SKIN_TONES.find((t) => t.id === appearance.skin) ?? SKIN_TONES[0];
  const apronSpec = APRON_PALETTES.find((t) => t.id === appearance.apron);
  const targetApron = apronSpec?.target;

  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 100) continue;
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    // Never touch dark warm-umber outlines or crisp whites (chef coat / toque / eyes)
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < 58 || (r > 218 && g > 212 && b > 198)) continue;

    // 1. Subtle skin warmth adjustment (only inside face/hand warm peach-brown range)
    const isSkin =
      r >= 130 &&
      r > g + 22 &&
      g > b + 16 &&
      g >= 80 &&
      g <= 198 &&
      b >= 45 &&
      b <= 155;
    if (isSkin && appearance.skin !== 'warm') {
      r = clampByte(r * skinSpec.mul[0]);
      g = clampByte(g * skinSpec.mul[1]);
      b = clampByte(b * skinSpec.mul[2]);
    } else if (targetApron) {
      // 2. Shift apron / neckerchief / accent hues cleanly while keeping pixel shading luminance
      let isAccent = false;
      if (appearance.style === 'classic' || appearance.style === 'female') {
        // Warm tan apron / terracotta scarf (lower saturation brown-gold or reddish cloth)
        isAccent = (r > 130 && r - b > 38 && r - g > 26 && g < 165) || (r > 135 && g > 105 && b < 115 && !isSkin);
      } else if (appearance.style === 'bandana') {
        // Indigo waist apron (blue-dominant) or crimson bandana
        isAccent = (b > r + 10 && b > g + 4) || (r > g + 42 && r > b + 35);
      } else if (appearance.style === 'curly') {
        // Sage shirt (green-dominant) or cream apron pocket
        isAccent = g >= r - 2 && g >= b + 10 && lum > 78 && lum < 210;
      }
      if (isAccent) {
        const shade = lum / 145;
        r = clampByte(targetApron[0] * shade);
        g = clampByte(targetApron[1] * shade);
        b = clampByte(targetApron[2] * shade);
      }
    }

    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }

  ctx.putImageData(imgData, 0, 0);

  if (scene.textures.exists(CUSTOM_KEY)) {
    scene.textures.remove(CUSTOM_KEY);
  }
  const canvasTex = scene.textures.createCanvas(CUSTOM_KEY, w, h);
  if (canvasTex) {
    canvasTex.getContext().drawImage(off, 0, 0);
    canvasTex.refresh();
    for (let idx = 0; idx < 16; idx++) {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      canvasTex.add(idx, 0, col * 88, row * 88, 88, 88);
    }
    lastSignature = sig;
    return CUSTOM_KEY;
  }
  return baseKey;
}

export function getActiveChefSheetKey(scene: Phaser.Scene): string {
  const ap: ChefAppearance = GameBus.gsm.state.chefAppearance ?? {
    name: 'Chef',
    style: 'classic',
    apron: 'default',
    skin: 'warm',
  };
  return buildCustomChefTexture(scene, ap);
}

/**
 * Returns the uploaded 4x4 action spritesheet key for the active Chef style,
 * or `null` when v20 action sheets have not been dropped into `public/assets/` yet.
 */
export function getActiveChefActionSheetKey(scene: Phaser.Scene): string | null {
  const ap: ChefAppearance = GameBus.gsm.state.chefAppearance ?? {
    name: 'Chef',
    style: 'classic',
    apron: 'default',
    skin: 'warm',
  };
  const key = `chef_${ap.style}_action_sheet`;
  return scene.textures.exists(key) ? key : null;
}
