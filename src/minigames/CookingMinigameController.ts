import { RECIPES } from '../data/recipes';
import { UPGRADE_TRACK_META } from '../data/upgrades';
import { GameBus } from '../game/GameBus';
import type { MinigameResult, RecipeId } from '../types/game';
import { getMgSprite, preloadMinigameSprites, type MinigameSpriteKey } from './MinigameSprites';
import stationMetricsData from './stationMetrics.json';

type NormRect = [number, number, number, number];

interface StationRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface FloatingFx {
  key: MinigameSpriteKey;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  scale: number;
  rotation?: number;
}

interface FloatingStamp {
  kind: 'perfect' | 'great' | 'good' | 'miss';
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

interface ParticleDot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

const LOGICAL_W = 640;
const LOGICAL_H = 360;

type StationKey =
  | 'station_palayok'
  | 'station_counter'
  | 'station_kawali'
  | 'station_kaskasan'
  | 'station_kaldero';

const METRICS = stationMetricsData as unknown as Record<
  StationKey,
  { w: number; h: number } & Record<string, NormRect>
>;

export class CookingMinigameController {
  private dialog: HTMLDialogElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private dishImg: HTMLImageElement;
  private titleEl: HTMLElement;
  private stoveBadge: HTMLElement;
  private qualityPctEl: HTMLElement;
  private starsLiveEl: HTMLElement;
  private timerEl: HTMLElement;
  private statusEl: HTMLElement;
  private hintPopEl: HTMLElement;
  private helpBtn: HTMLButtonElement;
  private escBtn: HTMLButtonElement;
  private touchBarEl: HTMLElement;
  private resultOverlay: HTMLElement;
  private resultStarsEl: HTMLElement;
  private resultTitleEl: HTMLElement;
  private resultPctEl: HTMLElement;
  private resultBadgeEl: HTMLElement;
  private resultDoneBtn: HTMLButtonElement;

  private rafId: number | null = null;
  private cleanupFns: Array<() => void> = [];
  private finished = false;
  private activeRecipeId: RecipeId = 'chicken_adobo';
  private activeProgress = 0;
  private activeAccuracy = 0.7;
  private onComplete?: (result: MinigameResult) => void;

  private fxList: FloatingFx[] = [];
  private stamps: FloatingStamp[] = [];
  private dots: ParticleDot[] = [];
  private shakeTimer = 0;
  private shakeMag = 0;
  private animTime = 0;
  private combo = 0;
  private hitStopTimer = 0;
  private ambientTimer = 0;
  private frameFrozen = false;
  private emitAmbient = false;

  constructor() {
    this.dialog = document.getElementById('dialog-minigame') as HTMLDialogElement;
    this.canvas = document.getElementById('mg-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.dishImg = document.getElementById('mg-dish-img') as HTMLImageElement;
    this.titleEl = document.getElementById('mg-title')!;
    this.stoveBadge = document.getElementById('mg-stove-badge')!;
    this.qualityPctEl = document.getElementById('mg-quality-pct')!;
    this.starsLiveEl = document.getElementById('mg-stars-live')!;
    this.timerEl = document.getElementById('mg-timer')!;
    this.statusEl = document.getElementById('mg-status')!;
    this.hintPopEl = document.getElementById('mg-hint-pop')!;
    this.helpBtn = document.getElementById('mg-btn-help') as HTMLButtonElement;
    this.escBtn = document.getElementById('mg-btn-esc') as HTMLButtonElement;
    this.touchBarEl = document.getElementById('mg-touch-bar')!;
    this.resultOverlay = document.getElementById('mg-result-overlay')!;
    this.resultStarsEl = document.getElementById('mg-result-stars')!;
    this.resultTitleEl = document.getElementById('mg-result-title')!;
    this.resultPctEl = document.getElementById('mg-result-pct')!;
    this.resultBadgeEl = document.getElementById('mg-result-badge')!;
    this.resultDoneBtn = document.getElementById('mg-result-done') as HTMLButtonElement;

    this.helpBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.hintPopEl.hidden = !this.hintPopEl.hidden;
    });
    this.escBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.finished) {
        // Clean early finish proportional to progress, minimum 1 star
        const earlyAcc = Math.max(0.28, this.activeAccuracy * Math.min(1, 0.35 + this.activeProgress * 0.65));
        this.finish(earlyAcc);
      }
    });
  }

  public launch(recipeId: RecipeId, onComplete: (result: MinigameResult) => void): void {
    this.teardown();
    this.finished = false;
    this.activeRecipeId = recipeId;
    this.activeProgress = 0;
    this.activeAccuracy = 0.72;
    this.onComplete = onComplete;
    this.fxList = [];
    this.stamps = [];
    this.dots = [];
    this.shakeTimer = 0;
    this.shakeMag = 0;
    this.animTime = 0;
    this.combo = 0;
    this.hitStopTimer = 0;
    this.ambientTimer = 0;
    this.frameFrozen = false;
    this.emitAmbient = false;

    const recipe = RECIPES[recipeId];
    const stoveTier = GameBus.gsm.state.upgrades.stove;
    const bonus = GameBus.gsm.getEffectiveStoveBonus();

    this.dishImg.src = recipe.icon;
    this.titleEl.textContent = recipe.name;
    this.stoveBadge.textContent = GameBus.gsm.hasPrepShed()
      ? `${UPGRADE_TRACK_META.stove.tierNames[stoveTier]} + Prep Shed`
      : UPGRADE_TRACK_META.stove.tierNames[stoveTier];
    this.resultOverlay.hidden = true;
    this.hintPopEl.hidden = true;
    this.touchBarEl.innerHTML = '';
    this.touchBarEl.hidden = true;
    this.updateLiveHud(0.75);

    this.canvas.width = LOGICAL_W;
    this.canvas.height = LOGICAL_H;
    this.ctx.imageSmoothingEnabled = false;

    GameBus.setPrompt(null);
    GameBus.setModalOpen(true);
    if (!this.dialog.open) {
      this.dialog.showModal();
    }

    const startGame = () => {
      if (this.finished) return;
      switch (recipe.minigame) {
        case 'simmer':
          this.runAdoboSimmer(recipeId, bonus.sweetSpotMult, bonus.extraSeconds);
          break;
        case 'drop':
          this.runSinigangDrop(recipeId, bonus.sweetSpotMult, bonus.extraSeconds);
          break;
        case 'chop_sizzle':
          this.runSisigChopSizzle(bonus.sweetSpotMult, bonus.extraSeconds);
          break;
        case 'stack':
          this.runHaloHaloStack(bonus.sweetSpotMult, bonus.extraSeconds);
          break;
        case 'flip':
          this.runLechonFlip(recipeId, bonus.sweetSpotMult, bonus.extraSeconds);
          break;
        case 'roll_fry':
          this.runRollFry(recipeId, bonus.sweetSpotMult, bonus.extraSeconds);
          break;
      }
    };

    const onEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && !this.finished) {
        e.preventDefault();
        const earlyAcc = Math.max(0.28, this.activeAccuracy * Math.min(1, 0.35 + this.activeProgress * 0.65));
        this.finish(earlyAcc);
      }
    };
    window.addEventListener('keydown', onEsc);
    this.addCleanup(() => window.removeEventListener('keydown', onEsc));

    void preloadMinigameSprites().then(startGame);
  }

  private addCleanup(fn: () => void): void {
    this.cleanupFns.push(fn);
  }

  private teardown(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    for (const fn of this.cleanupFns) fn();
    this.cleanupFns = [];
  }

  private isCompactTouch(): boolean {
    return (
      GameBus.gsm.state.settings.forceMobileControls ||
      window.matchMedia('(pointer: coarse)').matches ||
      window.innerWidth <= 900
    );
  }

  private updateLiveHud(estAccuracy: number): void {
    const clamped = Math.max(0, Math.min(1, estAccuracy));
    this.activeAccuracy = clamped;
    const stars = clamped >= 0.78 ? 3 : clamped >= 0.45 ? 2 : 1;
    this.qualityPctEl.textContent = `${Math.round(clamped * 100)}%`;
    this.starsLiveEl.textContent = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
    this.starsLiveEl.setAttribute('aria-label', `Projected ${stars} out of 3 stars`);
  }

  private setHint(text: string): void {
    this.hintPopEl.textContent = text;
  }

  private canvasPoint(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * LOGICAL_W,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * LOGICAL_H,
    };
  }

  private beginFrame(dt: number): void {
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      this.frameFrozen = true;
    } else {
      this.frameFrozen = false;
      this.animTime += dt;
      this.ambientTimer -= dt;
      if (this.ambientTimer <= 0) {
        this.ambientTimer = 0.42;
        this.emitAmbient = true;
      } else {
        this.emitAmbient = false;
      }
    }

    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    this.ctx.imageSmoothingEnabled = false;

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const ox = Math.round((Math.random() - 0.5) * 2 * this.shakeMag);
      const oy = Math.round((Math.random() - 0.5) * 2 * this.shakeMag);
      this.ctx.translate(ox, oy);
    }

    // Warm overhead radial spotlight illuminating the cooking station
    const spot = this.ctx.createRadialGradient(320, 175, 24, 320, 175, 310);
    spot.addColorStop(0, 'rgba(255, 240, 190, 0.16)');
    spot.addColorStop(0.65, 'rgba(255, 214, 128, 0.04)');
    spot.addColorStop(1, 'rgba(32, 16, 6, 0.24)');
    this.ctx.fillStyle = spot;
    this.ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Subtle Chef RPG warm vignette floor band grounding the station
    const floorGrad = this.ctx.createLinearGradient(0, 265, 0, LOGICAL_H);
    floorGrad.addColorStop(0, 'rgba(60, 32, 12, 0)');
    floorGrad.addColorStop(1, 'rgba(43, 24, 16, 0.36)');
    this.ctx.fillStyle = floorGrad;
    this.ctx.fillRect(0, 265, LOGICAL_W, LOGICAL_H - 265);
  }

  private endFrameFx(dt: number): void {
    const stepDt = this.frameFrozen ? 0 : dt;
    const ctx = this.ctx;
    for (let i = this.dots.length - 1; i >= 0; i--) {
      const p = this.dots[i];
      p.life -= stepDt;
      if (p.life <= 0) {
        this.dots.splice(i, 1);
        continue;
      }
      p.x += p.vx * stepDt;
      p.y += p.vy * stepDt;
      p.vy += 45 * stepDt;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      ctx.restore();
    }

    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const fx = this.fxList[i];
      fx.life -= stepDt;
      if (fx.life <= 0) {
        this.fxList.splice(i, 1);
        continue;
      }
      fx.x += fx.vx * stepDt;
      fx.y += fx.vy * stepDt;
      const ratio = fx.life / fx.maxLife;
      const im = getMgSprite(fx.key);
      if (im) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, ratio * 1.45);
        ctx.translate(Math.round(fx.x), Math.round(fx.y));
        if (fx.rotation) ctx.rotate(fx.rotation);
        const w = Math.round(im.naturalWidth * fx.scale);
        const h = Math.round(im.naturalHeight * fx.scale);
        ctx.drawImage(im, Math.round(-w / 2), Math.round(-h / 2), w, h);
        ctx.restore();
      }
    }

    for (let i = this.stamps.length - 1; i >= 0; i--) {
      const st = this.stamps[i];
      st.life -= dt;
      if (st.life <= 0) {
        this.stamps.splice(i, 1);
        continue;
      }
      const p = 1 - st.life / st.maxLife;
      const popScale = p < 0.16 ? 0.55 + (p / 0.16) * 0.55 : 1.04 - Math.min(0.1, (p - 0.16) * 0.12);
      const yOff = p * 22;
      const key: MinigameSpriteKey =
        st.kind === 'perfect'
          ? 'stamp_perfect'
          : st.kind === 'great'
            ? 'stamp_great'
            : st.kind === 'good'
              ? 'stamp_good'
              : 'stamp_miss';
      const im = getMgSprite(key);
      if (im) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (st.life / st.maxLife) * 2.2);
        const w = Math.round(im.naturalWidth * 0.85 * popScale);
        const h = Math.round(im.naturalHeight * 0.85 * popScale);
        ctx.drawImage(im, Math.round(st.x - w / 2), Math.round(st.y - yOff - h / 2), w, h);
        ctx.restore();
      }
    }
  }

  private drawSprite(
    key: MinigameSpriteKey,
    cx: number,
    cy: number,
    w?: number,
    h?: number,
    opts?: { rot?: number; alpha?: number; flipX?: boolean; anchorX?: number; anchorY?: number }
  ): void {
    const im = getMgSprite(key);
    if (!im) return;
    const dw = Math.round(w ?? im.naturalWidth);
    const dh = Math.round(h ?? im.naturalHeight);
    const ax = opts?.anchorX ?? 0.5;
    const ay = opts?.anchorY ?? 0.5;
    const ctx = this.ctx;
    ctx.save();
    if (opts?.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    ctx.translate(Math.round(cx), Math.round(cy));
    if (opts?.rot) ctx.rotate(opts.rot);
    if (opts?.flipX) ctx.scale(-1, 1);
    ctx.drawImage(im, Math.round(-dw * ax), Math.round(-dh * ay), dw, dh);
    ctx.restore();
  }

  private drawStation(key: StationKey, cx: number, bottomY: number, scale: number): StationRect {
    const m = METRICS[key];
    const w = Math.round(m.w * scale);
    const h = Math.round(m.h * scale);
    const x = Math.round(cx - w / 2);
    const y = Math.round(bottomY - h);
    this.drawSoftShadow(cx, bottomY - 4, w * 0.44, 14, 0.28);
    if (this.emitAmbient) {
      this.emitAmbient = false;
      if (key === 'station_kaskasan') {
        for (let i = 0; i < 3; i++) {
          this.dots.push({
            x: cx + (Math.random() - 0.5) * w * 0.6,
            y: y + h * (0.2 + Math.random() * 0.35),
            vx: (Math.random() - 0.5) * 18,
            vy: -14 - Math.random() * 18,
            size: Math.random() < 0.5 ? 2 : 3,
            color: i % 2 === 0 ? '#e2f7ff' : '#ffffff',
            life: 0.75 + Math.random() * 0.4,
            maxLife: 1.15,
          });
        }
      } else if (key === 'station_palayok' || key === 'station_kaldero' || key === 'station_kawali') {
        this.spawnFx(
          'fx_steam',
          cx + (Math.random() - 0.5) * w * 0.32,
          y + h * 0.24,
          0.95,
          (Math.random() - 0.5) * 12,
          -26,
          0.44
        );
        this.dots.push({
          x: cx + (Math.random() - 0.5) * w * 0.28,
          y: y + h * 0.32,
          vx: (Math.random() - 0.5) * 14,
          vy: -22 - Math.random() * 20,
          size: 2,
          color: key === 'station_kawali' ? '#ffdd7a' : '#fff6de',
          life: 0.5 + Math.random() * 0.25,
          maxLife: 0.75,
        });
      }
    }
    const im = getMgSprite(key);
    if (im) {
      this.ctx.drawImage(im, x, y, w, h);
    }
    return { x, y, w, h };
  }

  private stationZone(key: StationKey, rect: StationRect, zoneName: string): StationRect {
    const z = METRICS[key][zoneName];
    return {
      x: rect.x + z[0] * rect.w,
      y: rect.y + z[1] * rect.h,
      w: (z[2] - z[0]) * rect.w,
      h: (z[3] - z[1]) * rect.h,
    };
  }

  private drawFlame(cx: number, bottomY: number, w: number, h: number, intensity = 1): void {
    const idx = Math.floor(this.animTime * 9) % 3;
    const key: MinigameSpriteKey = idx === 0 ? 'flame_1' : idx === 1 ? 'flame_2' : 'flame_3';
    const pulse = 0.92 + Math.sin(this.animTime * 15) * 0.08;
    const comboBoost = Math.min(0.45, this.combo * 0.09);
    const glowR = Math.max(w, h) * (0.95 + intensity * 0.35 + comboBoost) * pulse;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bloom = ctx.createRadialGradient(cx, bottomY - h * 0.38, 4, cx, bottomY - h * 0.38, glowR);
    bloom.addColorStop(0, `rgba(255, 198, 92, ${Math.min(0.48, 0.26 + intensity * 0.14 + comboBoost * 0.2)})`);
    bloom.addColorStop(0.55, `rgba(255, 118, 36, ${Math.min(0.28, 0.12 + intensity * 0.08)})`);
    bloom.addColorStop(1, 'rgba(255, 80, 16, 0)');
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.arc(cx, bottomY - h * 0.38, glowR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    this.drawSprite(key, cx, bottomY, w * (0.85 + intensity * 0.25), h * pulse * (0.75 + intensity * 0.35), {
      anchorX: 0.5,
      anchorY: 1,
      alpha: 0.95,
    });
  }

  private drawProgressBar(x: number, y: number, w: number, h: number, pct: number): void {
    const ctx = this.ctx;
    const p = Math.max(0, Math.min(1, pct));
    const fillW = Math.round(w * p);
    ctx.save();
    ctx.fillStyle = '#2b1810';
    ctx.fillRect(Math.round(x - 2), Math.round(y - 2), Math.round(w + 4), Math.round(h + 4));
    ctx.fillStyle = 'rgba(72, 42, 22, 0.92)';
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    if (p > 0) {
      const grad = ctx.createLinearGradient(x, y, x + w, y);
      grad.addColorStop(0, '#c87f24');
      grad.addColorStop(0.55, '#f2bd48');
      grad.addColorStop(1, '#fff0a3');
      ctx.fillStyle = grad;
      ctx.fillRect(Math.round(x), Math.round(y), fillW, Math.round(h));
      // Animated golden sheen sweep when on a cooking combo streak
      if (this.combo >= 2 && fillW > 10) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(Math.round(x), Math.round(y), fillW, Math.round(h));
        ctx.clip();
        const sweep = ((this.animTime * 120) % (fillW + 44)) - 22;
        const sheen = ctx.createLinearGradient(x + sweep - 18, y, x + sweep + 18, y);
        sheen.addColorStop(0, 'rgba(255, 252, 224, 0)');
        sheen.addColorStop(0.5, 'rgba(255, 252, 224, 0.52)');
        sheen.addColorStop(1, 'rgba(255, 252, 224, 0)');
        ctx.fillStyle = sheen;
        ctx.fillRect(Math.round(x), Math.round(y), fillW, Math.round(h));
        ctx.restore();
      }
    }
    ctx.strokeStyle = this.combo >= 2 ? '#fff0a8' : '#f5d17a';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(Math.round(x - 1), Math.round(y - 1), Math.round(w + 2), Math.round(h + 2));
    ctx.restore();
  }

  private drawSoftShadow(cx: number, cy: number, rx: number, ry: number, alpha = 0.28): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = `rgba(32, 16, 6, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private spawnFx(key: MinigameSpriteKey, x: number, y: number, life: number, vx = 0, vy = -18, scale = 0.65, rotation = 0): void {
    this.fxList.push({ key, x, y, vx, vy, life, maxLife: life, scale, rotation });
  }

  private spawnStamp(kind: 'perfect' | 'great' | 'good' | 'miss', x: number, y: number): void {
    const cx = Math.max(72, Math.min(568, x));
    const cy = Math.max(76, Math.min(304, y));
    this.stamps.push({ kind, x: cx, y: cy, life: 0.72, maxLife: 0.72 });

    if (kind === 'perfect' || kind === 'great') {
      this.combo += 1;
      if (kind === 'perfect') {
        this.hitStopTimer = 0.042;
      }
      if (this.combo >= 2) {
        this.spawnFx('fx_sizzle_sparks', cx + 12, cy - 8, 0.42, 18, -32, 0.56);
        this.spawnFx('fx_sizzle_sparks', cx - 12, cy - 6, 0.38, -18, -28, 0.48);
      }
    } else if (kind === 'miss') {
      this.combo = 0;
    }
  }

  private spawnDots(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 24 + Math.random() * 68;
      this.dots.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        size: Math.random() < 0.5 ? 3 : 2,
        color,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }

  private shake(mag = 3.5, dur = 0.12): void {
    this.shakeMag = mag;
    this.shakeTimer = dur;
  }

  private addTouchButton(label: string, onDown: () => void, onUp?: () => void): HTMLButtonElement {
    this.touchBarEl.hidden = false;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mg-pad-btn';
    btn.textContent = label;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onDown();
    });
    if (onUp) {
      btn.addEventListener('pointerup', (e) => {
        e.preventDefault();
        onUp();
      });
      btn.addEventListener('pointerleave', () => onUp());
      btn.addEventListener('pointercancel', () => onUp());
    }
    this.touchBarEl.appendChild(btn);
    return btn;
  }

  private finish(accuracy: number): void {
    if (this.finished) return;
    this.finished = true;
    this.teardown();

    const scoreBonusPct = GameBus.gsm.getDerivedGearStats().cookScoreBonusPct;
    const clamped = Math.max(0, Math.min(1, accuracy * (1 + scoreBonusPct / 100)));
    const stars: 1 | 2 | 3 = clamped >= 0.78 ? 3 : clamped >= 0.45 ? 2 : 1;
    const feedbackLabel =
      stars === 3 ? "Chef's special" : stars === 2 ? 'Delicious plate' : 'Passable plate';

    let newlyMastered = false;
    if (stars === 3) {
      newlyMastered = GameBus.gsm.recordRecipeMastered(this.activeRecipeId);
    }

    this.updateLiveHud(clamped);
    this.timerEl.textContent = 'Done';
    this.statusEl.textContent = `${feedbackLabel} (${Math.round(clamped * 100)}%)`;
    this.touchBarEl.hidden = true;
    this.hintPopEl.hidden = true;

    GameBus.audio.play(stars >= 2 ? 'fanfare' : 'ding');

    // Star-pop result overlay using Nano Banana pixel stars + bell
    this.resultStarsEl.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const s = document.createElement('img');
      s.src = i < stars ? './assets/minigame/ui_star_gold.png' : './assets/minigame/ui_star_empty.png';
      s.alt = i < stars ? 'Gold star' : 'Empty star';
      this.resultStarsEl.appendChild(s);
    }
    const bell = document.createElement('img');
    bell.src = './assets/minigame/ui_bell.png';
    bell.alt = '';
    bell.style.width = '36px';
    bell.style.height = '36px';
    bell.style.marginLeft = '6px';
    this.resultStarsEl.appendChild(bell);

    this.resultTitleEl.textContent = feedbackLabel;
    this.resultPctEl.textContent = `${Math.round(clamped * 100)}% Quality`;
    this.resultBadgeEl.hidden = !newlyMastered;
    this.resultOverlay.hidden = false;

    const closeOut = () => {
      this.resultOverlay.hidden = true;
      if (this.dialog.open) this.dialog.close();
      GameBus.setModalOpen(false);
      const cb = this.onComplete;
      this.onComplete = undefined;
      cb?.({ stars, accuracy: clamped, feedbackLabel });
    };

    const onDoneClick = () => closeOut();
    this.resultDoneBtn.addEventListener('click', onDoneClick, { once: true });
    this.addCleanup(() => this.resultDoneBtn.removeEventListener('click', onDoneClick));

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        window.removeEventListener('keydown', onKey);
        closeOut();
      }
    };
    window.addEventListener('keydown', onKey);
    this.addCleanup(() => window.removeEventListener('keydown', onKey));
    this.resultDoneBtn.focus();
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 1. CHICKEN ADOBO — Clay Palayok Circular Orbit Simmer (Chef RPG Stove!)
  // ──────────────────────────────────────────────────────────────────────────
  private runAdoboSimmer(recipeId: RecipeId, sweetMult: number, extraSec: number): void {
    const isGinataang = recipeId === 'ginataang_kabute';
    this.setHint(
      isGinataang
        ? 'Press Space or tap when the glowing orb crosses a golden ring to fold the coconut milk.'
        : 'Press Space or tap when the glowing orb crosses a golden ring target.'
    );
    this.statusEl.textContent = isGinataang
      ? 'Simmer creamy Ginataang Kabute'
      : 'Braise the Adobo — hit golden orbit rings';

    const cx = 320;
    const cy = 166;
    const orbitR = 112;
    const totalHits = 7;
    const duration = 9.5 + extraSec;
    const hitWindow = 0.28 * Math.min(1.45, sweetMult);

    let timeLeft = duration;
    let angle = -Math.PI / 2;
    let speed = 2.05 / Math.sqrt(Math.max(1, sweetMult));
    let targets = [-0.55, 2.3];
    let hits = 0;
    let attempts = 0;
    let scoreSum = 0;
    let tossY = 0;
    let tossVy = 0;
    let steamClock = 0.4;
    let flameBoost = 0.35;

    const relocateTarget = (idx: number) => {
      const other = targets[1 - idx];
      let next = angle + 1.15 + Math.random() * 1.4;
      for (let attempt = 0; attempt < 8; attempt++) {
        const dOther = Math.abs(Math.atan2(Math.sin(next - other), Math.cos(next - other)));
        const dOrb = Math.abs(Math.atan2(Math.sin(next - angle), Math.cos(next - angle)));
        if (dOther >= 1.4 && dOrb >= 1.1) break;
        next += 0.55;
      }
      targets[idx] = next;
    };

    const triggerHit = () => {
      if (this.finished) return;
      attempts += 1;
      let bestDist = Infinity;
      let bestIdx = 0;
      for (let i = 0; i < targets.length; i++) {
        let diff = Math.abs(Math.atan2(Math.sin(angle - targets[i]), Math.cos(angle - targets[i])));
        if (diff < bestDist) {
          bestDist = diff;
          bestIdx = i;
        }
      }

      const tx = cx + Math.cos(angle) * orbitR;
      const ty = cy + Math.sin(angle) * orbitR;

      if (bestDist <= hitWindow * 0.48) {
        hits += 1;
        scoreSum += 1.0;
        flameBoost = 1.0;
        tossVy = -110;
        this.spawnStamp('perfect', tx, ty - 16);
        this.spawnFx('fx_steam', cx, 118, 0.75, 0, -28, 0.72);
        this.spawnDots(cx, 134, isGinataang ? '#f7f2dc' : '#ffd966', 10);
        if (isGinataang) this.spawnDots(cx, 130, '#6db85a', 4);
        this.shake(3.0, 0.09);
        GameBus.audio.play('sizzle');
        relocateTarget(bestIdx);
        this.statusEl.textContent = `PERFECT simmer · ${hits}/${totalHits}`;
      } else if (bestDist <= hitWindow) {
        hits += 1;
        scoreSum += 0.84;
        flameBoost = 0.8;
        tossVy = -80;
        this.spawnStamp('great', tx, ty - 16);
        this.spawnFx('fx_steam', cx + 10, 122, 0.65, 6, -24, 0.62);
        this.spawnDots(cx, 134, isGinataang ? '#efe6c8' : '#f4bc5c', 7);
        GameBus.audio.play('harvest');
        relocateTarget(bestIdx);
        this.statusEl.textContent = `GREAT stir · ${hits}/${totalHits}`;
      } else if (bestDist <= hitWindow * 1.55) {
        hits += 1;
        scoreSum += 0.56;
        flameBoost = 0.55;
        tossVy = -50;
        this.spawnStamp('good', tx, ty - 16);
        GameBus.audio.play('water');
        this.statusEl.textContent = `GOOD simmer · ${hits}/${totalHits}`;
      } else {
        scoreSum += 0.1;
        this.spawnStamp('miss', tx, ty - 16);
        this.shake(2.2, 0.07);
        GameBus.audio.play('error');
        this.statusEl.textContent = 'Missed the golden ring';
      }

      speed = Math.min(3.1, (2.05 + hits * 0.14) / Math.sqrt(Math.max(1, sweetMult)));
      this.activeProgress = hits / totalHits;
      this.updateLiveHud(scoreSum / Math.max(1, Math.max(hits, attempts * 0.8)));

      if (hits >= totalHits) {
        this.finish(scoreSum / Math.max(totalHits, attempts * 0.85));
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        triggerHit();
      }
    };
    const onPtr = (e: PointerEvent) => {
      e.preventDefault();
      triggerHit();
    };
    window.addEventListener('keydown', onKey);
    this.canvas.addEventListener('pointerdown', onPtr);
    if (this.isCompactTouch()) {
      this.addTouchButton('Stir (Space)', triggerHit);
    }
    this.addCleanup(() => {
      window.removeEventListener('keydown', onKey);
      this.canvas.removeEventListener('pointerdown', onPtr);
    });

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      timeLeft -= dt;
      flameBoost = Math.max(0.32, flameBoost - dt * 0.9);
      angle += speed * dt;
      this.timerEl.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;

      // Toss physics
      tossY += tossVy * dt;
      tossVy += 320 * dt;
      if (tossY > 0) {
        tossY = 0;
        tossVy = 0;
      }

      steamClock -= dt;
      if (steamClock <= 0) {
        steamClock = 0.55;
        this.spawnFx('fx_steam', cx + (Math.random() - 0.5) * 60, 114, 1.0, (Math.random() - 0.5) * 10, -24, 0.55);
      }

      this.beginFrame(dt);

      const st = this.drawStation('station_palayok', cx, 314, 0.72);
      const firebox = this.stationZone('station_palayok', st, 'firebox');
      const broth = this.stationZone('station_palayok', st, 'broth');
      this.drawFlame(firebox.x + firebox.w / 2, firebox.y + firebox.h + 4, firebox.w * 0.95, 42, flameBoost);

      // Rich simmering broth surface (creamy coconut gata for Ginataang Kabute, soy-vinegar for Adobo)
      const ctx = this.ctx;
      const cookedRatio = hits / totalHits;
      ctx.save();
      ctx.fillStyle = isGinataang
        ? cookedRatio >= 0.5
          ? '#efe6c8'
          : '#f8f3e3'
        : cookedRatio >= 0.5
          ? '#5c2d14'
          : '#7b4322';
      ctx.globalAlpha = isGinataang ? 0.78 : 0.52;
      ctx.beginPath();
      ctx.ellipse(
        broth.x + broth.w / 2,
        broth.y + broth.h / 2 + 2,
        broth.w * 0.44,
        broth.h * 0.42,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();

      if (isGinataang) {
        // Cream & chili/herb flecks simmering in coconut gata
        ctx.save();
        for (let i = 0; i < 6; i++) {
          const ang = this.animTime * 1.1 + i * 1.05;
          const fx = broth.x + broth.w / 2 + Math.cos(ang) * broth.w * 0.24;
          const fy = broth.y + broth.h / 2 + Math.sin(ang * 1.3) * broth.h * 0.18 + tossY * 0.22;
          ctx.fillStyle = i % 3 === 0 ? '#5c9e46' : i % 3 === 1 ? '#d9483b' : '#b58d58';
          ctx.fillRect(Math.round(fx - 3), Math.round(fy - 2), 6, 4);
        }
        ctx.restore();
      } else {
        // Raw -> caramelized adobo chunks + crispy garlic tossing above broth
        const potSprite: MinigameSpriteKey = cookedRatio >= 0.55 ? 'ing_adobo_cooked' : 'ing_adobo_raw';
        this.drawSprite(potSprite, broth.x + broth.w / 2, broth.y + broth.h * 0.5 + tossY * 0.45, 92, 54);
        if (tossY < -4) {
          this.drawSprite('food_adobo_piece', broth.x + broth.w * 0.32, broth.y + broth.h * 0.35 + tossY, 36, 30, {
            rot: Math.sin(this.animTime * 16) * 0.4,
          });
          this.drawSprite('ing_crispy_garlic', broth.x + broth.w * 0.68, broth.y + broth.h * 0.25 + tossY * 1.1, 28, 22, {
            rot: -Math.sin(this.animTime * 14) * 0.5,
          });
        }
      }

      // Signature Chef RPG circular orbit ring + hollow brass targets + glowing orb
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 226, 138, 0.72)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, orbitR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(43, 24, 16, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, orbitR + 3, 0, Math.PI * 2);
      ctx.stroke();

      for (const ta of targets) {
        const tx = cx + Math.cos(ta) * orbitR;
        const ty = cy + Math.sin(ta) * orbitR;
        const dist = Math.abs(Math.atan2(Math.sin(angle - ta), Math.cos(angle - ta)));
        const hot = dist <= hitWindow;
        ctx.fillStyle = hot ? 'rgba(255, 228, 110, 0.42)' : 'rgba(43, 24, 16, 0.32)';
        ctx.beginPath();
        ctx.arc(tx, ty, hot ? 18 : 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = hot ? '#fff6b8' : '#f4cb68';
        ctx.lineWidth = hot ? 4 : 3;
        ctx.stroke();
      }

      const ox = cx + Math.cos(angle) * orbitR;
      const oy = cy + Math.sin(angle) * orbitR;
      ctx.fillStyle = '#fff3b8';
      ctx.strokeStyle = '#2b1810';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ox, oy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Bottom horizontal gold progress bar
      this.drawProgressBar(190, 328, 260, 12, hits / totalHits);
      this.endFrameFx(dt);

      if (timeLeft <= 0) {
        this.finish(scoreSum / totalHits);
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 2. PORK SINIGANG / SINIGANG NA BANGUS — Kaldero Ingredient Splash + Curved Simmer Balance Arc
  // ──────────────────────────────────────────────────────────────────────────
  private runSinigangDrop(recipeId: RecipeId, sweetMult: number, extraSec: number): void {
    const isBangus = recipeId === 'sinigang_bangus';
    this.setHint(
      isBangus
        ? 'Drop 4 swinging Bangus Sinigang ingredients into the sour broth, then hold to balance heat inside the golden band.'
        : 'Drop 4 swinging ingredients into the broth (Space/Tap), then hold to keep heat inside the golden band.'
    );
    const items: Array<{ key: MinigameSpriteKey; label: string }> = isBangus
      ? [
          { key: 'ing_pork_cubes', label: 'Bangus' },
          { key: 'ing_tamarind', label: 'Tamarind' },
          { key: 'ing_kangkong', label: 'Kangkong' },
          { key: 'ing_chili_tomato', label: 'Red Onion' },
        ]
      : [
          { key: 'ing_pork_cubes', label: 'Pork' },
          { key: 'ing_tamarind', label: 'Tamarind' },
          { key: 'ing_kangkong', label: 'Kangkong' },
          { key: 'ing_chili_tomato', label: 'Chili & Tomato' },
        ];
    const cx = 300;
    const potBottom = 316;
    let phase: 'drop' | 'simmer' = 'drop';
    let idx = 0;
    let swing = 0;
    let dropped: Array<{ key: MinigameSpriteKey; ox: number; oy: number }> = [];
    let dropScore = 0;

    // Simmer arc state
    let simmerTime = 4.6 + extraSec * 0.5;
    let simmerElapsed = 0;
    let heat = 0.35; // 0..1
    let targetCenter = 0.56;
    const targetHalf = Math.min(0.24, 0.14 * sweetMult);
    let inBandTime = 0;
    let holding = false;
    let totalTime = 11.5 + extraSec;

    const doDrop = () => {
      if (this.finished || phase !== 'drop') return;
      const item = items[idx];
      const swingX = Math.sin(swing) * 115;
      const absD = Math.abs(swingX);
      const dropX = cx + swingX;
      this.spawnFx('fx_broth_splash', dropX, 160, 0.48, 0, -14, 0.85);
      this.spawnDots(dropX, 164, '#f8e6bd', 8);
      if (absD <= 28 * sweetMult) {
        dropScore += 1.0;
        this.spawnStamp('perfect', dropX, 128);
        GameBus.audio.play('harvest');
        this.statusEl.textContent = `PERFECT drop — ${item.label}`;
      } else if (absD <= 58 * sweetMult) {
        dropScore += 0.78;
        this.spawnStamp('great', dropX, 128);
        GameBus.audio.play('water');
        this.statusEl.textContent = `GREAT splash — ${item.label}`;
      } else {
        dropScore += 0.45;
        this.spawnStamp('good', dropX, 128);
        GameBus.audio.play('error');
        this.statusEl.textContent = `Off-center — ${item.label}`;
      }
      dropped.push({ key: item.key, ox: (Math.random() - 0.5) * 60, oy: (Math.random() - 0.5) * 12 });
      idx += 1;
      this.activeProgress = (idx / items.length) * 0.5;
      this.updateLiveHud(dropScore / Math.max(1, idx));

      if (idx >= items.length) {
        phase = 'simmer';
        this.statusEl.textContent = 'Hold Space or tap to balance the tamarind simmer!';
        this.touchBarEl.innerHTML = '';
        if (this.isCompactTouch()) {
          this.addTouchButton('Hold Heat', () => (holding = true), () => (holding = false));
        }
      }
    };

    const kd = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (phase === 'drop') doDrop();
        else holding = true;
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.code === 'Space') holding = false;
    };
    const pd = (e: PointerEvent) => {
      e.preventDefault();
      if (phase === 'drop') doDrop();
      else holding = true;
    };
    const pu = () => {
      holding = false;
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('pointerup', pu);
    this.canvas.addEventListener('pointerdown', pd);
    if (this.isCompactTouch()) {
      this.addTouchButton('Drop Ingredient', doDrop);
    }
    this.addCleanup(() => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('pointerup', pu);
      this.canvas.removeEventListener('pointerdown', pd);
    });

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      totalTime -= dt;
      swing += dt * (2.35 + idx * 0.25);

      if (phase === 'simmer') {
        simmerElapsed += dt;
        targetCenter = 0.52 + Math.sin(simmerElapsed * 1.15) * 0.22;
        heat += (holding ? 0.86 : -0.64) * dt;
        heat = Math.max(0.02, Math.min(0.98, heat));
        const inBand = Math.abs(heat - targetCenter) <= targetHalf;
        if (inBand) inBandTime += dt;
        if (Math.random() < dt * 2.5) {
          this.spawnFx('fx_steam', cx + (Math.random() - 0.5) * 70, 128, 0.9, 0, -24, 0.55);
        }
        const simRatio = inBandTime / Math.max(0.4, simmerElapsed);
        this.activeProgress = 0.5 + Math.min(1, simmerElapsed / simmerTime) * 0.5;
        this.updateLiveHud((dropScore / 4) * 0.55 + simRatio * 0.45);
        this.timerEl.textContent = `${Math.max(0, simmerTime - simmerElapsed).toFixed(1)}s`;
        if (simmerElapsed >= simmerTime) {
          this.finish((dropScore / 4) * 0.55 + (inBandTime / simmerTime) * 0.45);
          return;
        }
      } else {
        this.timerEl.textContent = `${Math.max(0, totalTime).toFixed(1)}s`;
      }

      this.beginFrame(dt);
      const st = this.drawStation('station_kaldero', cx, potBottom, 0.7);
      const firebox = this.stationZone('station_kaldero', st, 'firebox');
      const broth = this.stationZone('station_kaldero', st, 'broth');
      this.drawFlame(firebox.x + firebox.w / 2, firebox.y + firebox.h + 4, firebox.w * 0.9, 38, holding ? 1.0 : 0.45);

      // Bobbing dropped ingredients in sour tamarind broth
      for (let i = 0; i < dropped.length; i++) {
        const d = dropped[i];
        const bob = Math.sin(this.animTime * 4 + i * 1.3) * 2.5;
        this.drawSprite(d.key, broth.x + broth.w / 2 + d.ox, broth.y + broth.h * 0.48 + d.oy + bob, 38, 30);
      }

      // Stirring ladle
      const stirAng = phase === 'simmer' ? Math.sin(this.animTime * 4.5) * 0.25 : Math.sin(this.animTime * 1.5) * 0.08;
      this.drawSprite('tool_ladle', broth.x + broth.w * 0.72, broth.y + broth.h * 0.32, 68, 68, {
        rot: stirAng - 0.15,
        anchorX: 0.2,
        anchorY: 0.85,
      });

      const ctx = this.ctx;
      if (phase === 'drop' && idx < items.length) {
        // Dashed swing guide above kaldero
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = 'rgba(255, 232, 160, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 125, 80);
        ctx.lineTo(cx + 125, 80);
        ctx.stroke();
        ctx.setLineDash([]);
        // Bullseye drop marker in broth
        ctx.strokeStyle = '#ffe588';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(broth.x + broth.w / 2, broth.y + broth.h * 0.5, 34 * sweetMult, 12, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        const sx = cx + Math.sin(swing) * 115;
        this.drawSprite(items[idx].key, sx, 80, 56, 48);
      } else if (phase === 'simmer') {
        // Chef RPG right-side curved simmer balance gauge
        const arcR = 132;
        const a0 = -0.78;
        const a1 = 0.78;
        const tStart = a0 + (a1 - a0) * Math.max(0, 1 - (targetCenter + targetHalf));
        const tEnd = a0 + (a1 - a0) * Math.min(1, 1 - (targetCenter - targetHalf));
        const hAng = a0 + (a1 - a0) * (1 - heat);

        ctx.save();
        ctx.strokeStyle = 'rgba(43, 24, 16, 0.62)';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, 198, arcR, a0, a1);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 230, 140, 0.36)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(cx, 198, arcR, a0, a1);
        ctx.stroke();

        // Golden target band
        ctx.strokeStyle = '#f8cb56';
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.arc(cx, 198, arcR, tStart, tEnd);
        ctx.stroke();

        // Indicator triangle arrow
        const ax = cx + Math.cos(hAng) * (arcR - 14);
        const ay = 198 + Math.sin(hAng) * (arcR - 14);
        ctx.translate(ax, ay);
        ctx.rotate(hAng);
        ctx.fillStyle = Math.abs(heat - targetCenter) <= targetHalf ? '#fff5ad' : '#ff7b3e';
        ctx.strokeStyle = '#2b1810';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-6, -7);
        ctx.lineTo(-6, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      this.drawProgressBar(170, 330, 260, 12, this.activeProgress);
      this.endFrameFx(dt);

      if (totalTime <= 0) {
        this.finish((dropScore / 4) * 0.6 + (inBandTime / Math.max(1, simmerTime)) * 0.4);
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 3. SIZZLING SISIG — 4-Lane A/W/D/S Rhythm Chop on Cooking Counter!
  // ──────────────────────────────────────────────────────────────────────────
  private runSisigChopSizzle(sweetMult: number, extraSec: number): void {
    this.setHint('Hit A / W / D / S (or Arrow keys / tap lanes) as golden arrows cross the cutting board.');
    const lanes: Array<{ key: string; code: string[]; arrow: MinigameSpriteKey; label: string; x: number }> = [
      { key: 'A', code: ['KeyA', 'ArrowLeft'], arrow: 'arrow_left', label: '←', x: 245 },
      { key: 'W', code: ['KeyW', 'ArrowUp'], arrow: 'arrow_up', label: '↑', x: 295 },
      { key: 'D', code: ['KeyD', 'ArrowRight'], arrow: 'arrow_right', label: '→', x: 345 },
      { key: 'S', code: ['KeyS', 'ArrowDown'], arrow: 'arrow_down', label: '↓', x: 395 },
    ];
    const startY = 66;
    const targetY = 204;
    const fallSpeed = 135;
    const totalNotes = 12;
    const hitTol = 28 * Math.min(1.4, sweetMult);

    interface Note {
      lane: number;
      y: number;
      done: boolean;
    }
    const notes: Note[] = [];
    let spawned = 0;
    let spawnClock = 0.25;
    let hits = 0;
    let resolved = 0;
    let scoreSum = 0;
    let cleaverSwing = 0;
    let cleaverX = 320;
    let timeLeft = 11.5 + extraSec;

    const hitLane = (laneIdx: number) => {
      if (this.finished) return;
      const lane = lanes[laneIdx];
      cleaverSwing = 1.0;
      cleaverX = lane.x;
      this.spawnFx('fx_slash_arc', lane.x, targetY - 6, 0.2, 0, 0, 0.65);

      let bestNote: Note | null = null;
      let bestDist = Infinity;
      for (const n of notes) {
        if (n.done || n.lane !== laneIdx) continue;
        const d = Math.abs(n.y - targetY);
        if (d < bestDist) {
          bestDist = d;
          bestNote = n;
        }
      }

      if (bestNote && bestDist <= hitTol) {
        bestNote.done = true;
        resolved += 1;
        hits += 1;
        if (bestDist <= hitTol * 0.45) {
          scoreSum += 1.0;
          this.spawnStamp('perfect', lane.x, targetY - 22);
          this.spawnDots(lane.x, targetY, '#ffe072', 8);
          this.shake(2.6, 0.07);
          this.statusEl.textContent = `PERFECT chop · ${hits}/${totalNotes}`;
        } else {
          scoreSum += 0.8;
          this.spawnStamp('great', lane.x, targetY - 22);
          this.spawnDots(lane.x, targetY, '#f3b75c', 5);
          this.statusEl.textContent = `GREAT chop · ${hits}/${totalNotes}`;
        }
        GameBus.audio.play('chop');
        this.spawnFx('fx_sizzle_sparks', lane.x, targetY + 4, 0.35, (Math.random() - 0.5) * 30, -25, 0.52);
      } else {
        this.spawnStamp('miss', lane.x, targetY - 22);
        GameBus.audio.play('error');
        this.statusEl.textContent = 'Wait for the arrow on the line';
      }
      this.activeProgress = resolved / totalNotes;
      this.updateLiveHud(scoreSum / Math.max(1, resolved));
    };

    const kd = (e: KeyboardEvent) => {
      const idx = lanes.findIndex((l) => l.code.includes(e.code));
      if (idx !== -1) {
        e.preventDefault();
        hitLane(idx);
      }
    };
    const pd = (e: PointerEvent) => {
      e.preventDefault();
      const pt = this.canvasPoint(e);
      let best = 0;
      let bd = Infinity;
      lanes.forEach((l, i) => {
        const d = Math.abs(pt.x - l.x);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      hitLane(best);
    };
    window.addEventListener('keydown', kd);
    this.canvas.addEventListener('pointerdown', pd);
    if (this.isCompactTouch()) {
      lanes.forEach((l, i) => this.addTouchButton(`${l.key} ${l.label}`, () => hitLane(i)));
    }
    this.addCleanup(() => {
      window.removeEventListener('keydown', kd);
      this.canvas.removeEventListener('pointerdown', pd);
    });

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      timeLeft -= dt;
      cleaverSwing = Math.max(0, cleaverSwing - dt * 5.2);
      this.timerEl.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;

      spawnClock -= dt;
      if (spawnClock <= 0 && spawned < totalNotes) {
        spawned += 1;
        spawnClock = 0.68;
        const recent = notes.filter((n) => !n.done && n.y < startY + 75).map((n) => n.lane);
        let pickLane = Math.floor(Math.random() * 4);
        for (let attempt = 0; attempt < 6 && recent.includes(pickLane); attempt++) {
          pickLane = (pickLane + 1) % 4;
        }
        notes.push({ lane: pickLane, y: startY, done: false });
      }

      for (const n of notes) {
        if (n.done) continue;
        n.y += fallSpeed * dt;
        if (n.y > targetY + hitTol + 24) {
          n.done = true;
          resolved += 1;
          this.spawnStamp('miss', lanes[n.lane].x, targetY - 12);
          GameBus.audio.play('error');
          this.activeProgress = resolved / totalNotes;
          this.updateLiveHud(scoreSum / Math.max(1, resolved));
        }
      }

      this.beginFrame(dt);
      const st = this.drawStation('station_counter', 320, 356, 0.98);
      const board = this.stationZone('station_counter', st, 'board');
      const drawer = this.stationZone('station_counter', st, 'drawer');

      // Progressive sisig transformation right on the wooden butcher board
      const progress = hits / totalNotes;
      const foodKey: MinigameSpriteKey =
        progress >= 0.85
          ? 'ing_sisig_skillet'
          : progress >= 0.55
            ? 'food_sisig_pile'
            : progress >= 0.25
              ? 'ing_sisig_sliced'
              : 'ing_sisig_whole';
      this.drawSprite(foodKey, board.x + board.w / 2, board.y + board.h * 0.56, 124, 62);
      if (progress >= 0.72) {
        this.drawSprite('ing_calamansi_egg', board.x + board.w * 0.82, board.y + board.h * 0.36, 42, 34);
      }

      // 4 Chef RPG translucent rhythm lanes + A/W/D/S keycaps + hollow arrow outlines
      const ctx = this.ctx;
      for (let i = 0; i < lanes.length; i++) {
        const l = lanes[i];
        ctx.save();
        ctx.fillStyle = 'rgba(255, 232, 165, 0.14)';
        ctx.fillRect(l.x - 19, startY - 10, 38, targetY - startY + 26);
        ctx.strokeStyle = 'rgba(255, 218, 120, 0.36)';
        ctx.lineWidth = 1;
        ctx.strokeRect(l.x - 19, startY - 10, 38, targetY - startY + 26);

        // Keycap box at top
        ctx.fillStyle = 'rgba(43, 24, 16, 0.86)';
        ctx.strokeStyle = '#f5d17a';
        ctx.lineWidth = 1.5;
        ctx.fillRect(l.x - 13, 38, 26, 20);
        ctx.strokeRect(l.x - 13, 38, 26, 20);
        ctx.fillStyle = '#fff3cf';
        ctx.font = 'bold 12px "Pixelify Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(l.key, l.x, 48);

        // Target hollow circle on cutting board
        ctx.strokeStyle = 'rgba(255, 240, 175, 0.9)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(l.x, targetY, 15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        this.drawSprite(l.arrow, l.x, targetY, 22, 22, { alpha: 0.3 });
      }

      // Falling yellow pixel arrows
      for (const n of notes) {
        if (n.done) continue;
        const l = lanes[n.lane];
        this.drawSprite(l.arrow, l.x, n.y, 28, 28);
      }

      // Swinging cleaver
      this.drawSprite('tool_cleaver', cleaverX + 26, targetY - 26 + cleaverSwing * 28, 72, 60, {
        rot: -0.55 + cleaverSwing * 1.15,
        anchorX: 0.78,
        anchorY: 0.78,
      });

      // Signature gold progress bar across the counter's front drawer
      this.drawProgressBar(drawer.x + 12, drawer.y + drawer.h / 2 - 5, drawer.w - 24, 10, resolved / totalNotes);
      this.endFrameFx(dt);

      if (resolved >= totalNotes || timeLeft <= 0) {
        this.finish(scoreSum / totalNotes);
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 4. HALO-HALO — Ice Shaver Kaskasan Lever Pour (Chef RPG Barista!)
  // ──────────────────────────────────────────────────────────────────────────
  private runHaloHaloStack(sweetMult: number, extraSec: number): void {
    this.setHint('Hold Space or tap & hold to pull the lever and fill each layer up to the dashed golden line.');
    const layers: Array<{
      name: string;
      stream: MinigameSpriteKey;
      layer: MinigameSpriteKey;
      target: number; // 0.25..1.0 glass height
      color: string;
    }> = [
      { name: 'Sweet Beans & Arnibal', stream: 'hh_stream_arnibal', layer: 'hh_layer_beans', target: 0.25, color: '#9c4c24' },
      { name: 'Macapuno & Ube Halaya', stream: 'hh_stream_ube', layer: 'hh_layer_ube', target: 0.5, color: '#9d5bc4' },
      { name: 'Shaved Ice', stream: 'hh_stream_ice', layer: 'hh_layer_ice', target: 0.78, color: '#d7f1fb' },
      { name: 'Evaporated Milk', stream: 'hh_stream_milk', layer: 'hh_peak_milk', target: 0.96, color: '#fff7de' },
    ];
    let stage = 0;
    let fill = 0; // 0..1
    let pouring = false;
    let layerScores: number[] = [];
    let leverRot = 0;
    let finishPhase = false;
    let finishTimer = 0;
    let timeLeft = 12.5 + extraSec;

    const startPour = () => {
      if (this.finished || finishPhase) return;
      pouring = true;
    };
    const endPour = () => {
      if (this.finished || finishPhase || !pouring) return;
      pouring = false;
      const cur = layers[stage];
      const err = Math.abs(fill - cur.target);
      const tol = 0.085 * sweetMult;
      if (err <= tol * 0.65) {
        layerScores.push(1.0);
        this.spawnStamp('perfect', 320, 148);
        this.spawnDots(320, 195, '#ffe788', 9);
        GameBus.audio.play('harvest');
        this.statusEl.textContent = `PERFECT ${cur.name}!`;
      } else if (err <= tol * 1.45) {
        layerScores.push(0.8);
        this.spawnStamp('great', 320, 148);
        GameBus.audio.play('water');
        this.statusEl.textContent = `GREAT ${cur.name}`;
      } else {
        layerScores.push(Math.max(0.32, 0.72 - err * 1.6));
        this.spawnStamp(err < 0.2 ? 'good' : 'miss', 320, 148);
        GameBus.audio.play('error');
        this.statusEl.textContent = fill < cur.target ? 'Slightly short' : 'Overflowed layer';
      }
      stage += 1;
      fill = cur.target;
      this.activeProgress = stage / layers.length;
      const avg = layerScores.reduce((a, b) => a + b, 0) / Math.max(1, layerScores.length);
      this.updateLiveHud(avg);

      if (stage >= layers.length) {
        finishPhase = true;
        finishTimer = 0.95;
        GameBus.audio.play('fanfare');
        this.spawnDots(320, 165, '#ffe682', 14);
        this.statusEl.textContent = 'Crowning with Leche Flan & Ube!';
      }
    };

    const kd = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        startPour();
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.code === 'Space') endPour();
    };
    const pd = (e: PointerEvent) => {
      e.preventDefault();
      startPour();
    };
    const pu = () => endPour();
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('pointerup', pu);
    this.canvas.addEventListener('pointerdown', pd);
    if (this.isCompactTouch()) {
      this.addTouchButton('Hold Lever', startPour, endPour);
    }
    this.addCleanup(() => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('pointerup', pu);
      this.canvas.removeEventListener('pointerdown', pd);
    });

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      timeLeft -= dt;

      if (pouring && !finishPhase) {
        fill = Math.min(1.06, fill + 0.36 * dt);
        leverRot = Math.min(0.65, leverRot + dt * 4.2);
      } else {
        leverRot = Math.max(0, leverRot - dt * 4.6);
      }

      if (finishPhase) {
        finishTimer -= dt;
        if (finishTimer <= 0) {
          const avg = layerScores.reduce((a, b) => a + b, 0) / layers.length;
          this.finish(avg);
          return;
        }
      } else {
        this.timerEl.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;
      }

      this.beginFrame(dt);
      // Flanking condiment bowls & pitchers on counter wings
      this.drawSoftShadow(130, 316, 46, 10, 0.25);
      this.drawSoftShadow(510, 316, 46, 10, 0.25);
      this.drawSprite('hh_bowl_ube', 102, 294, 58, 48);
      this.drawSprite('hh_bowl_coco', 162, 304, 58, 46);
      this.drawSprite('hh_pitcher_milk', 478, 294, 54, 58);
      this.drawSprite('hh_scoop_ice', 538, 304, 56, 46);

      // Ice shaver station centered
      const st = this.drawStation('station_kaskasan', 320, 340, 0.88);
      const glass = this.stationZone('station_kaskasan', st, 'glass');
      const spout = this.stationZone('station_kaskasan', st, 'spout');
      const hinge = this.stationZone('station_kaskasan', st, 'hinge');

      // Clipped layers inside tall glass bbox
      const ctx = this.ctx;
      ctx.save();
      ctx.beginPath();
      ctx.rect(glass.x + 2, glass.y - 6, glass.w - 4, glass.h + 8);
      ctx.clip();
      const fillTop = glass.y + glass.h * (1 - Math.min(1, fill));
      const drawnStages = finishPhase ? 4 : stage + (pouring ? 1 : 0);
      for (let i = 0; i < drawnStages; i++) {
        const lay = layers[i];
        const prevT = i === 0 ? 0 : layers[i - 1].target;
        const maxT = i < stage || finishPhase ? lay.target : fill;
        const hFrac = Math.max(0, maxT - prevT);
        if (hFrac <= 0) continue;
        const ly0 = glass.y + glass.h * (1 - maxT);
        const lh = glass.h * hFrac + 2;
        if (i === 1) {
          this.drawSprite('hh_layer_coco', glass.x + glass.w / 2, ly0 + lh * 0.72, glass.w, lh * 0.55);
          this.drawSprite('hh_layer_ube', glass.x + glass.w / 2, ly0 + lh * 0.34, glass.w, lh * 0.55);
        } else {
          this.drawSprite(lay.layer, glass.x + glass.w / 2, ly0 + lh / 2, glass.w + 4, lh + 4);
        }
      }
      ctx.restore();

      // Active pouring stream from spout down to current liquid surface
      if (pouring && !finishPhase && stage < layers.length) {
        const streamKey = layers[stage].stream;
        const streamTop = spout.y + spout.h * 0.7;
        const streamH = Math.max(12, fillTop - streamTop + 6);
        this.drawSprite(streamKey, spout.x + spout.w / 2, streamTop + streamH / 2, 16, streamH);
      }

      // Topping crown on completion
      if (finishPhase) {
        const drop = Math.max(0, (finishTimer - 0.55) * 90);
        this.drawSprite('hh_ube_scoop', glass.x + glass.w * 0.44, glass.y - 10 - drop, 32, 26);
        this.drawSprite('hh_leche_flan', glass.x + glass.w * 0.62, glass.y - 14 - drop * 1.1, 30, 22);
        this.drawSprite('hh_pinipig_cherry', glass.x + glass.w * 0.5, glass.y - 26 - drop * 1.3, 24, 24);
      }

      // Chef RPG horizontal dashed golden level lines flanking glass
      if (!finishPhase && stage < layers.length) {
        const tgtY = glass.y + glass.h * (1 - layers[stage].target);
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = '#fff0a4';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(glass.x - 56, tgtY);
        ctx.lineTo(glass.x - 2, tgtY);
        ctx.moveTo(glass.x + glass.w + 2, tgtY);
        ctx.lineTo(glass.x + glass.w + 46, tgtY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#fff3cf';
        ctx.font = 'bold 11px "Pixelify Sans", sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = '#2b1810';
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.strokeText(layers[stage].name, glass.x - 62, tgtY);
        ctx.fillText(layers[stage].name, glass.x - 62, tgtY);
        ctx.restore();
      }

      // Hinged lever hand pivoted at hinge coordinate
      this.drawSprite('tool_lever_hand', hinge.x + hinge.w * 0.25, hinge.y + hinge.h * 0.48, 84, 70, {
        rot: leverRot,
        anchorX: 0.14,
        anchorY: 0.55,
      });

      this.drawProgressBar(190, 342, 260, 10, this.activeProgress);
      this.endFrameFx(dt);

      if (timeLeft <= 0 && !finishPhase) {
        while (layerScores.length < layers.length) layerScores.push(0.25);
        this.finish(layerScores.reduce((a, b) => a + b, 0) / layers.length);
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 5. LECHON KAWALI / INIHAW NA LIEMPO — 3 Pork-Belly Slabs Multi-Flip heat gauges
  // ──────────────────────────────────────────────────────────────────────────
  private runLechonFlip(recipeId: RecipeId, sweetMult: number, extraSec: number): void {
    const isLiempo = recipeId === 'inihaw_liempo';
    this.setHint(
      isLiempo
        ? 'Tap a Liempo slab (or press 1 / 2 / 3 / Space) when its grill gauge enters the golden flip bracket.'
        : 'Tap a slab (or press 1 / 2 / 3 / Space) when its heat meter enters the golden flip bracket.'
    );
    const cx = 300;
    const potBottom = 326;
    const potScale = 0.72;
    const km = METRICS.station_kawali;
    const kawaliRect: StationRect = {
      x: Math.round(cx - Math.round(km.w * potScale) / 2),
      y: Math.round(potBottom - Math.round(km.h * potScale)),
      w: Math.round(km.w * potScale),
      h: Math.round(km.h * potScale),
    };
    const oilRect = this.stationZone('station_kawali', kawaliRect, 'oil');
    const slabs = [
      { ox: -0.24, oy: 0.08, heat: 0.12, rate: 0.31, flips: 0, toss: 0, score: 0 },
      { ox: 0.02, oy: -0.1, heat: 0.34, rate: 0.35, flips: 0, toss: 0, score: 0 },
      { ox: 0.25, oy: 0.1, heat: 0.04, rate: 0.29, flips: 0, toss: 0, score: 0 },
    ];
    const slabCoords = (s: { ox: number; oy: number }) => ({
      sx: oilRect.x + oilRect.w * (0.5 + s.ox * 1.25),
      sy: oilRect.y + oilRect.h * (0.52 + s.oy * 1.15),
    });
    const goldLow = Math.max(0.46, 0.58 - (sweetMult - 1) * 0.14);
    const goldHigh = Math.min(0.92, 0.84 + (sweetMult - 1) * 0.1);
    const needFlips = 2;
    let totalDone = 0;
    let timeLeft = 9.0 + extraSec;

    const flipSlab = (idx: number) => {
      if (this.finished) return;
      const s = slabs[idx];
      if (!s || s.flips >= needFlips) return;
      s.toss = 1.0;
      const { sx, sy } = slabCoords(s);
      if (s.heat >= goldLow && s.heat <= goldHigh) {
        s.score += 1.0;
        this.spawnStamp('perfect', sx, sy - 34);
        this.spawnFx('fx_sizzle_sparks', sx, sy - 10, 0.42, 0, -24, 0.72);
        this.spawnDots(sx, sy, '#ffe275', 9);
        this.shake(2.8, 0.08);
        GameBus.audio.play('sizzle');
        this.statusEl.textContent = `Crackling flip on slab ${idx + 1}!`;
      } else if (s.heat >= goldLow - 0.18 && s.heat <= 0.96) {
        s.score += 0.74;
        this.spawnStamp('great', sx, sy - 34);
        GameBus.audio.play('chop');
        this.statusEl.textContent = `Nice flip on slab ${idx + 1}`;
      } else {
        s.score += 0.35;
        this.spawnStamp(s.heat > goldHigh ? 'miss' : 'good', sx, sy - 34);
        GameBus.audio.play('error');
        this.statusEl.textContent = s.heat > goldHigh ? 'Careful — scorching!' : 'Flipped early';
      }
      s.flips += 1;
      s.heat = 0.08;
      totalDone = slabs.reduce((acc, sl) => acc + sl.flips, 0);
      const totalScore = slabs.reduce((acc, sl) => acc + sl.score, 0);
      this.activeProgress = totalDone / (slabs.length * needFlips);
      this.updateLiveHud(totalScore / Math.max(1, totalDone));
      if (totalDone >= slabs.length * needFlips) {
        this.finish(totalScore / (slabs.length * needFlips));
      }
    };

    const flipHottest = () => {
      let best = -1;
      let bh = -1;
      slabs.forEach((s, i) => {
        if (s.flips < needFlips && s.heat > bh) {
          bh = s.heat;
          best = i;
        }
      });
      if (best >= 0) flipSlab(best);
    };

    const kd = (e: KeyboardEvent) => {
      if (e.code === 'Digit1') flipSlab(0);
      else if (e.code === 'Digit2') flipSlab(1);
      else if (e.code === 'Digit3') flipSlab(2);
      else if (e.code === 'Space') {
        e.preventDefault();
        flipHottest();
      }
    };
    const pd = (e: PointerEvent) => {
      e.preventDefault();
      const pt = this.canvasPoint(e);
      let best = 0;
      let bd = Infinity;
      slabs.forEach((s, i) => {
        if (s.flips >= needFlips) return;
        const { sx, sy } = slabCoords(s);
        const d = Math.hypot(pt.x - sx, pt.y - sy);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      flipSlab(best);
    };
    window.addEventListener('keydown', kd);
    this.canvas.addEventListener('pointerdown', pd);
    if (this.isCompactTouch()) {
      [0, 1, 2].forEach((i) => this.addTouchButton(`Flip ${i + 1}`, () => flipSlab(i)));
    }
    this.addCleanup(() => {
      window.removeEventListener('keydown', kd);
      this.canvas.removeEventListener('pointerdown', pd);
    });

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      timeLeft -= dt;
      this.timerEl.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;

      for (const s of slabs) {
        if (s.flips < needFlips) {
          s.heat = Math.min(1, s.heat + s.rate * dt);
        }
        s.toss = Math.max(0, s.toss - dt * 3.8);
      }

      this.beginFrame(dt);
      // Dipping saucer prop beside the kawali
      this.drawSoftShadow(516, 266, 36, 9, 0.25);
      this.drawSprite('ing_suka_dip', 516, 250, 62, 50);

      const st = this.drawStation('station_kawali', cx, potBottom, potScale);
      const firebox = this.stationZone('station_kawali', st, 'firebox');
      this.drawFlame(firebox.x + firebox.w / 2, firebox.y + firebox.h + 10, firebox.w * 1.1, 46, 0.85);

      const ctx = this.ctx;
      // 3 Pork belly slabs + individual vertical heat gauges
      slabs.forEach((s, i) => {
        const { sx, sy } = slabCoords(s);
        const tossY = Math.sin(s.toss * Math.PI) * 32;
        const key: MinigameSpriteKey =
          s.flips >= needFlips
            ? 'food_lechon_crispy'
            : s.flips === 1
              ? 'food_pork_searing'
              : 'food_pork_raw';
        this.drawSprite(key, sx, sy - tossY, 64, 48, { rot: s.toss * Math.PI });

        // Heat bar beside slab
        if (s.flips < needFlips) {
          const bx = sx - 28;
          const by = sy - 58;
          ctx.save();
          ctx.fillStyle = '#2b1810';
          ctx.fillRect(bx, by, 10, 44);
          // Golden flip zone
          const zy0 = by + 44 * (1 - goldHigh);
          const zh = 44 * (goldHigh - goldLow);
          ctx.fillStyle = '#f8d264';
          ctx.fillRect(bx + 1, zy0, 8, zh);
          // Current heat needle
          const hy = by + 44 * (1 - s.heat);
          ctx.fillStyle = s.heat >= goldLow && s.heat <= goldHigh ? '#fff9c4' : '#ff6b3d';
          ctx.fillRect(bx - 2, hy - 2, 14, 4);
          ctx.fillStyle = '#fff3cf';
          ctx.font = 'bold 10px "Pixelify Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.strokeStyle = '#2b1810';
          ctx.lineWidth = 3;
          ctx.lineJoin = 'round';
          ctx.strokeText(String(i + 1), bx + 5, by - 5);
          ctx.fillText(String(i + 1), bx + 5, by - 5);
          ctx.restore();
        }
      });

      this.drawProgressBar(170, 336, 260, 11, totalDone / (slabs.length * needFlips));
      this.endFrameFx(dt);

      if (timeLeft <= 0) {
        const totalScore = slabs.reduce((acc, sl) => acc + sl.score, 0);
        this.finish(totalScore / (slabs.length * needFlips));
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 6. LUMPIANG SHANGHAI & CRISPY TURON — Prep Roll -> Oil Skimmer Dodge Fry!
  // ──────────────────────────────────────────────────────────────────────────
  private runRollFry(recipeId: RecipeId, sweetMult: number, extraSec: number): void {
    const isTuron = recipeId === 'turon';
    const flatSprite: MinigameSpriteKey = isTuron ? 'ing_turon_flat' : 'ing_lumpia_flat';
    this.setHint(
      `Tap or press Space 3× to tightly roll the ${isTuron ? 'Turon' : 'Lumpia'}, then steer the brass skimmer away from oil pops!`
    );
    let phase: 'roll' | 'fry' = 'roll';
    let rolls = 0;
    let rollPop = 0;
    let swipeX: number | null = null;
    let swipeAcc = 0;

    // Fry phase skimmer dodge
    let fryElapsed = 0;
    const fryDur = 5.5 + extraSec * 0.6;
    let skX = 320;
    let skY = 178;
    let keysDown = new Set<string>();
    let splashes: Array<{
      x: number;
      y: number;
      r: number;
      life: number;
      maxLife: number;
      kind: MinigameSpriteKey;
      evaluated: boolean;
    }> = [];
    let spawnClock = 0.6;
    let dodges = 0;
    let hitsTaken = 0;
    let timeLeft = 11.5 + extraSec;

    const advanceRoll = () => {
      if (this.finished || phase !== 'roll') return;
      rolls += 1;
      rollPop = 1.0;
      GameBus.audio.play('chop');
      this.spawnStamp(rolls === 3 ? 'perfect' : 'great', 320, 165);
      this.spawnDots(320, 210, '#ffe394', 7);
      this.activeProgress = (rolls / 3) * 0.4;
      this.statusEl.textContent = `Rolled ${rolls} / 3`;
      if (rolls >= 3) {
        phase = 'fry';
        this.statusEl.textContent = 'Move the brass skimmer to dodge hot oil splatters!';
        GameBus.audio.play('sizzle');
        this.touchBarEl.innerHTML = '';
        if (this.isCompactTouch()) {
          this.addTouchButton('←', () => (skX = Math.max(210, skX - 36)));
          this.addTouchButton('→', () => (skX = Math.min(430, skX + 36)));
        }
      }
    };

    const kd = (e: KeyboardEvent) => {
      keysDown.add(e.code);
      if (e.code === 'Space' && phase === 'roll') {
        e.preventDefault();
        advanceRoll();
      }
    };
    const ku = (e: KeyboardEvent) => keysDown.delete(e.code);
    const pd = (e: PointerEvent) => {
      e.preventDefault();
      if (phase === 'roll') {
        swipeX = e.clientX;
        swipeAcc = 0;
        advanceRoll();
      } else {
        const pt = this.canvasPoint(e);
        skX = Math.max(205, Math.min(435, pt.x));
        skY = Math.max(132, Math.min(204, pt.y));
      }
    };
    const pm = (e: PointerEvent) => {
      if (phase === 'roll' && swipeX !== null && e.buttons > 0) {
        swipeAcc += Math.abs(e.clientX - swipeX);
        swipeX = e.clientX;
        if (swipeAcc > 48) {
          swipeAcc = 0;
          advanceRoll();
        }
      } else if (phase === 'fry') {
        const pt = this.canvasPoint(e);
        skX = Math.max(205, Math.min(435, pt.x));
        skY = Math.max(132, Math.min(204, pt.y));
      }
    };
    const pu = () => (swipeX = null);

    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    this.canvas.addEventListener('pointerdown', pd);
    this.canvas.addEventListener('pointermove', pm);
    window.addEventListener('pointerup', pu);
    if (this.isCompactTouch()) {
      this.addTouchButton('Roll (Space)', advanceRoll);
    }
    this.addCleanup(() => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      this.canvas.removeEventListener('pointerdown', pd);
      this.canvas.removeEventListener('pointermove', pm);
      window.removeEventListener('pointerup', pu);
    });

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      timeLeft -= dt;
      rollPop = Math.max(0, rollPop - dt * 5);

      this.beginFrame(dt);
      if (phase === 'roll') {
        this.timerEl.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;
        const st = this.drawStation('station_counter', 320, 356, 0.98);
        const board = this.stationZone('station_counter', st, 'board');
        const drawer = this.stationZone('station_counter', st, 'drawer');
        const spr: MinigameSpriteKey =
          rolls === 0 ? flatSprite : rolls === 1 ? 'ing_lumpia_folded' : 'food_lumpia_raw';
        const scl = 1 + Math.sin(rollPop * Math.PI) * 0.14;
        this.drawSprite(spr, board.x + board.w / 2, board.y + board.h * 0.54, 128 * scl, 70 * scl);
        this.drawProgressBar(drawer.x + 12, drawer.y + drawer.h / 2 - 5, drawer.w - 24, 10, rolls / 3);
      } else {
        fryElapsed += dt;
        const leftRatio = Math.max(0, fryDur - fryElapsed);
        this.timerEl.textContent = `${leftRatio.toFixed(1)}s`;
        this.activeProgress = 0.4 + Math.min(1, fryElapsed / fryDur) * 0.6;

        const moveSpd = 185 * Math.min(1.3, sweetMult);
        if (keysDown.has('ArrowLeft') || keysDown.has('KeyA')) skX -= moveSpd * dt;
        if (keysDown.has('ArrowRight') || keysDown.has('KeyD')) skX += moveSpd * dt;
        if (keysDown.has('ArrowUp') || keysDown.has('KeyW')) skY -= moveSpd * 0.7 * dt;
        if (keysDown.has('ArrowDown') || keysDown.has('KeyS')) skY += moveSpd * 0.7 * dt;
        skX = Math.max(205, Math.min(435, skX));
        skY = Math.max(132, Math.min(204, skY));

        const st = this.drawStation('station_kawali', 320, 326, 0.74);
        const firebox = this.stationZone('station_kawali', st, 'firebox');
        const oil = this.stationZone('station_kawali', st, 'oil');
        this.drawFlame(firebox.x + firebox.w / 2, firebox.y + firebox.h + 10, firebox.w * 1.1, 44, 0.9);

        spawnClock -= dt;
        if (spawnClock <= 0 && fryElapsed < fryDur - 0.5) {
          spawnClock = Math.max(0.52, 0.85 - (fryElapsed / fryDur) * 0.25);
          splashes.push({
            x: oil.x + 28 + Math.random() * (oil.w - 56),
            y: oil.y + 20 + Math.random() * (oil.h - 38),
            r: 22,
            life: 1.05,
            maxLife: 1.05,
            kind: Math.random() < 0.5 ? 'ing_oil_froth' : 'fx_oil_splash',
            evaluated: false,
          });
        }

        const ctx = this.ctx;
        for (let i = splashes.length - 1; i >= 0; i--) {
          const sp = splashes[i];
          sp.life -= dt;
          const prog = 1 - sp.life / sp.maxLife;
          if (prog < 0.65) {
            // Warning ring before splatter bursts
            ctx.save();
            ctx.strokeStyle = `rgba(255, 198, 92, ${0.4 + prog * 0.6})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 12 + prog * 18, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
            this.drawSprite('ing_oil_froth', sp.x, sp.y, 26, 20, { alpha: 0.72 });
          } else {
            this.drawSprite(sp.kind, sp.x, sp.y, 44, 40);
            if (prog >= 0.7 && !sp.evaluated) {
              sp.evaluated = true;
              if (Math.hypot(skX - sp.x, skY - sp.y) < 30) {
                hitsTaken += 1;
                this.spawnStamp('miss', skX, skY - 26);
                this.shake(3.0, 0.1);
                GameBus.audio.play('error');
              } else {
                dodges += 1;
                this.spawnDots(sp.x, sp.y, '#ffe89c', 4);
              }
            }
          }
          if (sp.life <= 0) {
            splashes.splice(i, 1);
          }
        }

        // Brass skimmer carrying 2 rolls browning from raw to golden fried
        const fried = fryElapsed / fryDur >= 0.48;
        const rollKey: MinigameSpriteKey = fried ? 'food_lumpia_fried' : 'food_lumpia_raw';
        this.drawSprite('tool_skimmer', skX, skY, 82, 76);
        this.drawSprite(rollKey, skX - 8, skY - 8, 42, 22, { rot: -0.25 });
        this.drawSprite(rollKey, skX + 8, skY + 2, 42, 22, { rot: 0.18 });

        const acc = Math.max(0.32, Math.min(1, 0.98 - hitsTaken * 0.18 + Math.min(0.08, dodges * 0.015)));
        this.updateLiveHud(acc);
        this.drawProgressBar(190, 336, 260, 11, fryElapsed / fryDur);

        if (fryElapsed >= fryDur) {
          this.finish(acc);
          return;
        }
      }

      this.endFrameFx(dt);
      if (timeLeft <= 0 && phase === 'roll') {
        this.finish(0.32);
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
