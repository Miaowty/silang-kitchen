import type Phaser from 'phaser';

const pathToKey = new Map<string, string>();
const dataUriCache = new Map<string, string>();

export function registerUiTexturePath(url: string, key: string): void {
  pathToKey.set(url, key);
}

/**
 * Memoizes loaded Phaser textures as data:image/png;base64 URIs so dynamically
 * opened <dialog> modals and HUD slots never trigger burst requests or show
 * broken <img> placeholders inside sandboxed/offline contexts.
 */
export function populateUiIconCache(scene: Phaser.Scene): void {
  for (const [url, key] of pathToKey.entries()) {
    if (dataUriCache.has(url)) continue;
    if (!scene.textures.exists(key)) continue;
    const texture = scene.textures.get(key);
    const source = texture.getSourceImage() as
      | HTMLImageElement
      | HTMLCanvasElement
      | ImageBitmap
      | undefined;
    if (!source) continue;

    const w =
      source instanceof HTMLImageElement
        ? source.naturalWidth || source.width
        : source.width;
    const h =
      source instanceof HTMLImageElement
        ? source.naturalHeight || source.height
        : source.height;
    if (!w || !h) continue;

    try {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(source as CanvasImageSource, 0, 0);
      dataUriCache.set(url, canvas.toDataURL('image/png'));
    } catch {
      // Leave fallback url untouched if canvas export is unavailable
    }
  }
}

export function resolveUiIcon(url: string): string {
  return dataUriCache.get(url) ?? url;
}

export function hasUiIconCached(url: string): boolean {
  return dataUriCache.has(url);
}
