import { resolveUiIcon } from '../assets/UiIconCache';
import { ITEMS } from '../data/items';
import { UPGRADE_TRACK_META } from '../data/upgrades';
import { ZONES } from '../data/zones';
import { GameBus } from '../game/GameBus';

export class HudController {
  private topHud = document.getElementById('hud-top')!;
  private objEl = document.getElementById('hud-objective')!;
  private objText = document.getElementById('hud-objective-text')!;
  private hotbar = document.getElementById('hud-hotbar')!;
  private serviceHud = document.getElementById('hud-service')!;
  private buildBanner = document.getElementById('hud-build-banner')!;
  private buildTitle = document.getElementById('build-banner-title')!;
  private buildHint = document.getElementById('build-banner-hint')!;
  private buildConfirmBtn = document.getElementById('btn-confirm-build') as HTMLButtonElement;
  private promptEl = document.getElementById('hud-prompt')!;
  private promptKey = document.getElementById('hud-prompt-key')!;
  private promptText = document.getElementById('hud-prompt-text')!;
  private toastRegion = document.getElementById('toast-region')!;
  private touchControls = document.getElementById('touch-controls')!;
  private inBuildMode = false;

  constructor() {
    this.bindButtons();
    this.bindJoystick();
    GameBus.gsm.subscribe(() => this.refresh());
    GameBus.onToast = (msg) => this.showToast(msg);
    GameBus.onPrompt = (p) => this.showPrompt(p);
    GameBus.onServiceHud = (data) => this.updateServiceBanner(data);
    GameBus.onBuildModeChanged = (status) => this.updateBuildBanner(status);
    window.addEventListener('resize', () => this.syncTouchVisibility());
  }

  public setMode(mode: 'title' | 'world' | 'service'): void {
    const inGame = mode !== 'title';
    this.topHud.hidden = !inGame;
    this.objEl.hidden = mode !== 'world' || this.inBuildMode;
    this.hotbar.hidden = mode !== 'world' || this.inBuildMode;
    this.serviceHud.hidden = mode !== 'service';
    if (mode !== 'world') {
      this.inBuildMode = false;
      this.buildBanner.hidden = true;
    }
    this.syncTouchVisibility(inGame);
    this.refresh();
  }

  public syncTouchVisibility(inGame?: boolean): void {
    const active = inGame ?? GameBus.activeSceneName !== 'title';
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 900;
    const show = active && (isCoarse || GameBus.gsm.state.settings.forceMobileControls);
    this.touchControls.hidden = !show;
  }

  public refresh(): void {
    const s = GameBus.gsm.state;
    const isRain = s.weather === 'rainy';
    const sunEl = document.getElementById('hud-weather-sun');
    const rainEl = document.getElementById('hud-weather-rain');
    if (sunEl && rainEl) {
      sunEl.toggleAttribute('hidden', isRain);
      rainEl.toggleAttribute('hidden', !isRain);
    }

    document.getElementById('hud-day-text')!.textContent =
      `Day ${s.day} · ${s.phase[0].toUpperCase()}${s.phase.slice(1)}`;
    document.getElementById('hud-zone')!.textContent =
      GameBus.activeSceneName === 'service' ? "Grandma's Eatery" : ZONES[s.zone].name;
    document.getElementById('hud-pesos')!.textContent = `₱${s.pesos}`;
    document.getElementById('hud-rep')!.textContent = `Rep ${s.reputationLevel}`;

    const staPct = Math.round((s.stamina / s.maxStamina) * 100);
    const hpPct = Math.round((s.hp / s.maxHp) * 100);
    const plaqueEl = document.querySelector('.hud-plaque') as HTMLElement | null;
    if (plaqueEl) plaqueEl.dataset.phase = s.phase;
    const staFill = document.getElementById('hud-stamina-fill') as HTMLElement;
    staFill.style.width = `${staPct}%`;
    staFill.closest('.meter')?.classList.toggle('is-low', staPct < 25);
    document.getElementById('hud-stamina-val')!.textContent = `${s.stamina}`;
    const hpFill = document.getElementById('hud-hp-fill') as HTMLElement;
    hpFill.style.width = `${hpPct}%`;
    hpFill.closest('.meter')?.classList.toggle('is-low', hpPct < 25);
    document.getElementById('hud-hp-val')!.textContent = `${s.hp}`;

    this.objText.textContent = GameBus.gsm.getActiveStoryObjective();

    const sfxOn = document.getElementById('hud-sfx-on');
    const sfxOff = document.getElementById('hud-sfx-off');
    const muteLbl = document.getElementById('hud-mute-label');
    if (sfxOn && sfxOff) {
      sfxOn.toggleAttribute('hidden', s.settings.muted);
      sfxOff.toggleAttribute('hidden', !s.settings.muted);
    }
    if (muteLbl) {
      muteLbl.textContent = s.settings.muted ? 'Muted' : 'SFX';
    }

    // Hotbar active slot, aria-pressed state, cached icons & labels
    for (const btn of this.hotbar.querySelectorAll<HTMLButtonElement>('[data-slot]')) {
      const active = btn.dataset.slot === s.equippedSlot;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    const hoeImg = document.getElementById('slot-hoe-img') as HTMLImageElement | null;
    if (hoeImg) hoeImg.src = resolveUiIcon(UPGRADE_TRACK_META.hoe.icon[s.upgrades.hoe]);
    const waterImg = document.getElementById('slot-water-img') as HTMLImageElement | null;
    if (waterImg) waterImg.src = resolveUiIcon(UPGRADE_TRACK_META.watering_can.icon[s.upgrades.watering_can]);
    document.getElementById('slot-water-label')!.textContent = `Can ${s.waterLevel}/${s.maxWaterLevel}`;

    const axeImg = document.getElementById('slot-axe-img') as HTMLImageElement | null;
    if (axeImg) axeImg.src = resolveUiIcon(UPGRADE_TRACK_META.axe.icon[s.upgrades.axe]);
    const axeLbl = document.getElementById('slot-axe-label');
    if (axeLbl) axeLbl.textContent = s.upgrades.axe === 1 ? 'Axe' : s.upgrades.axe === 2 ? 'Iron Axe' : 'Steel Axe';

    const pickImg = document.getElementById('slot-pickaxe-img') as HTMLImageElement | null;
    if (pickImg) pickImg.src = resolveUiIcon(UPGRADE_TRACK_META.pickaxe.icon[s.upgrades.pickaxe]);
    const pickLbl = document.getElementById('slot-pickaxe-label');
    if (pickLbl) pickLbl.textContent = s.upgrades.pickaxe === 1 ? 'Pick' : s.upgrades.pickaxe === 2 ? 'Iron Pick' : 'Steel Pick';

    const wTier = s.upgrades.weapon;
    (document.getElementById('slot-weapon-img') as HTMLImageElement).src =
      resolveUiIcon(UPGRADE_TRACK_META.weapon.icon[wTier]);
    document.getElementById('slot-weapon-label')!.textContent =
      wTier === 1 ? 'Spear' : wTier === 2 ? 'Machete' : 'Cleaver';

    const rodImg = document.getElementById('slot-rod-img') as HTMLImageElement | null;
    if (rodImg) rodImg.src = resolveUiIcon(UPGRADE_TRACK_META.fishing_rod.icon[s.upgrades.fishing_rod]);
    const rodLbl = document.getElementById('slot-rod-label');
    if (rodLbl) rodLbl.textContent = s.upgrades.fishing_rod === 1 ? 'Rod' : s.upgrades.fishing_rod === 2 ? 'Fiberglass' : 'Bay Rod';

    const seedDef = ITEMS[s.selectedSeed];
    const seedCount = GameBus.gsm.getItemCount(s.selectedSeed);
    (document.getElementById('slot-seed-img') as HTMLImageElement).src = resolveUiIcon(seedDef.icon);
    document.getElementById('slot-seed-label')!.textContent =
      `${seedDef.name.replace(' Seeds', '').replace(' Sapling', '')} (${seedCount})`;

    this.syncTouchVisibility();
  }

  private updateBuildBanner(status: { name: string; valid: boolean; reason?: string } | null): void {
    this.inBuildMode = Boolean(status);
    if (!status) {
      this.buildBanner.hidden = true;
      if (GameBus.activeSceneName === 'world') {
        this.hotbar.hidden = false;
        this.objEl.hidden = false;
      }
      return;
    }
    this.buildBanner.hidden = false;
    this.buildBanner.classList.toggle('is-invalid', !status.valid);
    this.buildTitle.textContent = `Place ${status.name}`;
    this.buildHint.textContent = status.valid
      ? 'Click or tap open meadow · WASD to pan'
      : status.reason ?? 'Move to open green meadow to place';
    this.buildConfirmBtn.disabled = !status.valid;
    this.hotbar.hidden = true;
    this.objEl.hidden = true;
    this.promptEl.hidden = true;
  }

  private bindButtons(): void {
    document.getElementById('btn-confirm-build')!.addEventListener('click', () => {
      GameBus.onConfirmBuildRequested?.();
    });
    document.getElementById('btn-cancel-build')!.addEventListener('click', () => {
      GameBus.onCancelBuildRequested?.();
    });
    document.getElementById('btn-hud-bag')!.addEventListener('click', () => {
      GameBus.audio.play('click');
      GameBus.onOpenModal?.('bag_recipes');
    });
    document.getElementById('btn-hud-quests')!.addEventListener('click', () => {
      GameBus.audio.play('click');
      GameBus.onOpenModal?.('notice_board');
    });
    document.getElementById('btn-hud-mute')!.addEventListener('click', () => {
      const next = !GameBus.gsm.state.settings.muted;
      GameBus.gsm.setMuted(next);
      GameBus.audio.setMuted(next);
      this.refresh();
    });
    document.getElementById('btn-hud-settings')!.addEventListener('click', () => {
      GameBus.audio.play('click');
      GameBus.onOpenModal?.('settings');
    });
    document.getElementById('btn-autocook-service')?.addEventListener('click', () => {
      GameBus.onAutoCookRequested?.();
    });
    document.getElementById('btn-close-service')!.addEventListener('click', () => {
      GameBus.onCloseServiceRequested?.();
    });

    document.getElementById('slot-hoe')!.addEventListener('click', () => GameBus.gsm.setEquippedSlot('hoe'));
    document.getElementById('slot-water')!.addEventListener('click', () => GameBus.gsm.setEquippedSlot('watering_can'));
    document.getElementById('slot-axe')?.addEventListener('click', () => GameBus.gsm.setEquippedSlot('axe'));
    document.getElementById('slot-pickaxe')?.addEventListener('click', () => GameBus.gsm.setEquippedSlot('pickaxe'));
    document.getElementById('slot-weapon')!.addEventListener('click', () => GameBus.gsm.setEquippedSlot('weapon'));
    document.getElementById('slot-rod')?.addEventListener('click', () => GameBus.gsm.setEquippedSlot('fishing_rod'));
    document.getElementById('slot-seed')!.addEventListener('click', () => GameBus.gsm.setEquippedSlot('seed'));
    document.getElementById('slot-cycle-seed')!.addEventListener('click', () => {
      const next = GameBus.gsm.cycleSeed();
      this.showToast(`Selected ${ITEMS[next].name}`);
    });

    // Progressive enhancement roving-tabindex fallback when focusgroup is unsupported
    if (!('focusGroup' in HTMLElement.prototype)) {
      const btns = Array.from(this.hotbar.querySelectorAll<HTMLButtonElement>('button'));
      btns.forEach((b, i) => {
        b.tabIndex = i === 0 ? 0 : -1;
      });
      this.hotbar.addEventListener('keydown', (e) => {
        const idx = btns.indexOf(document.activeElement as HTMLButtonElement);
        if (idx === -1) return;
        let next = -1;
        if (e.key === 'ArrowRight') next = (idx + 1) % btns.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + btns.length) % btns.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = btns.length - 1;
        if (next === -1) return;
        e.preventDefault();
        btns[idx].tabIndex = -1;
        btns[next].tabIndex = 0;
        btns[next].focus();
      });
    }

    document.getElementById('dismiss-rotate-hint')!.addEventListener('click', () => {
      document.getElementById('rotate-hint')!.classList.add('is-dismissed');
    });

    const useEl = document.getElementById('touch-use')!;
    useEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      GameBus.audio.unlock();
      GameBus.mobile.usePressed = true;
      GameBus.mobile.useHeld = true;
    });
    const releaseUse = () => {
      GameBus.mobile.useHeld = false;
    };
    useEl.addEventListener('pointerup', releaseUse);
    useEl.addEventListener('pointercancel', releaseUse);
    useEl.addEventListener('pointerleave', releaseUse);

    const bindPulse = (id: string, field: 'interactPressed' | 'dashPressed') => {
      const el = document.getElementById(id)!;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        GameBus.audio.unlock();
        GameBus.mobile[field] = true;
      });
    };
    bindPulse('touch-interact', 'interactPressed');
    bindPulse('touch-dash', 'dashPressed');
  }

  private bindJoystick(): void {
    const zone = document.getElementById('joystick-zone')!;
    const knob = document.getElementById('joystick-knob')!;
    let activeId: number | null = null;
    let originX = 0;
    let originY = 0;
    const maxDist = 30;

    const reset = () => {
      activeId = null;
      GameBus.mobile.moveX = 0;
      GameBus.mobile.moveY = 0;
      knob.style.transform = 'translate(0px, 0px)';
    };

    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      GameBus.audio.unlock();
      activeId = e.pointerId;
      const rect = zone.getBoundingClientRect();
      originX = rect.left + rect.width / 2;
      originY = rect.top + rect.height / 2;
      zone.setPointerCapture(e.pointerId);
    });

    zone.addEventListener('pointermove', (e) => {
      if (activeId !== e.pointerId) return;
      const dx = e.clientX - originX;
      const dy = e.clientY - originY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxDist, dist);
      const ang = Math.atan2(dy, dx);
      const ox = Math.cos(ang) * clamped;
      const oy = Math.sin(ang) * clamped;
      knob.style.transform = `translate(${ox}px, ${oy}px)`;
      GameBus.mobile.moveX = clamped > 4 ? Math.cos(ang) * (clamped / maxDist) : 0;
      GameBus.mobile.moveY = clamped > 4 ? Math.sin(ang) * (clamped / maxDist) : 0;
    });

    zone.addEventListener('pointerup', reset);
    zone.addEventListener('pointercancel', reset);
  }

  private showPrompt(prompt: { key: string; text: string } | null): void {
    if (!prompt || GameBus.modalOpen) {
      this.promptEl.hidden = true;
      return;
    }
    this.promptEl.hidden = false;
    this.promptKey.textContent = prompt.key;
    this.promptText.textContent = prompt.text;
  }

  private updateServiceBanner(
    data: { guestsServed: number; guestsTotal: number; holding: string; canAutoCook?: boolean } | null
  ): void {
    if (!data) {
      this.serviceHud.hidden = true;
      return;
    }
    this.serviceHud.hidden = false;
    document.getElementById('hud-service-guests')!.textContent =
      `${data.guestsServed} / ${data.guestsTotal} served`;
    document.getElementById('hud-service-holding')!.textContent = data.holding;
    const autoBtn = document.getElementById('btn-autocook-service') as HTMLButtonElement | null;
    if (autoBtn) autoBtn.hidden = !data.canAutoCook;
  }

  private showToast(message: string): void {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = message;
    this.toastRegion.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }
}
