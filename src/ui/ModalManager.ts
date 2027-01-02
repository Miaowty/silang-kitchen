import { resolveUiIcon } from '../assets/UiIconCache';
import { CloudSaveService } from '../cloud/CloudSaveService';
import { FARM_BUILDINGS, FARM_BUILDING_ORDER } from '../data/buildings';
import { EQUIPS, EQUIP_ORDER } from '../data/equips';
import { ITEMS, LIVESTOCK_SHOP, MARKET_STOCK } from '../data/items';
import { OPTIONAL_QUESTS, STORY_STAGES } from '../data/quests';
import { RECIPES, RECIPE_ORDER } from '../data/recipes';
import {
  UPGRADE_TRACK_META,
  getNextUpgradeForTrack,
} from '../data/upgrades';
import {
  APRON_PALETTES,
  CHEF_STYLES,
  SKIN_TONES,
  getActiveChefPortrait,
} from '../game/ChefCustomization';
import { GameBus } from '../game/GameBus';
import { CookingMinigameController } from '../minigames/CookingMinigameController';
import type {
  ChefAppearance,
  EquipId,
  EquippedGearState,
  ItemId,
  MinigameResult,
  NightlyLedger,
  UpgradeTrack,
} from '../types/game';

export class ModalManager {
  private dialog: HTMLDialogElement;
  private portraitEl: HTMLImageElement;
  private titleEl: HTMLElement;
  private subtitleEl: HTMLElement;
  private bodyEl: HTMLElement;
  private footerEl: HTMLElement;
  private closeBtn: HTMLButtonElement;
  private minigame: CookingMinigameController;
  private marketTab: 'seeds' | 'pantry' | 'meat_produce' | 'livestock' | 'sell' = 'seeds';
  private blacksmithTab: 'upgrades' | 'equips' | 'buildings' = 'upgrades';
  private bagTab: 'items' | 'recipes' | 'equips' | 'story' = 'recipes';

  constructor() {
    this.dialog = document.getElementById('dialog-modal') as HTMLDialogElement;
    this.portraitEl = document.getElementById('modal-portrait') as HTMLImageElement;
    this.titleEl = document.getElementById('modal-title')!;
    this.subtitleEl = document.getElementById('modal-subtitle')!;
    this.bodyEl = document.getElementById('modal-body')!;
    this.footerEl = document.getElementById('modal-footer')!;
    this.closeBtn = document.getElementById('modal-close') as HTMLButtonElement;
    this.minigame = new CookingMinigameController();

    this.closeBtn.addEventListener('click', () => this.close());
    this.dialog.addEventListener('close', () => {
      this.dialog.returnValue = '';
      if (!document.getElementById('dialog-minigame')?.hasAttribute('open')) {
        GameBus.setModalOpen(false);
      }
    });

    // Progressive enhancement fallback for closedby="any"
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent, el: HTMLDialogElement) => {
        const r = el.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      this.dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, this.dialog);
      });
      this.dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, this.dialog) && this.dialog.getAttribute('closedby') === 'any') {
          this.dialog.close();
        }
      });
    }

    GameBus.onOpenModal = (name, payload) => this.open(name, payload);
  }

  public close(): void {
    if (this.dialog.open) this.dialog.close();
    GameBus.setModalOpen(false);
  }

  public open(name: string, payload?: unknown): void {
    if (name === 'minigame') {
      const p = payload as { recipeId: keyof typeof RECIPES; onComplete: (r: MinigameResult) => void };
      this.minigame.launch(p.recipeId, p.onComplete);
      return;
    }

    this.bodyEl.innerHTML = '';
    this.footerEl.innerHTML = '';
    this.footerEl.hidden = true;
    this.portraitEl.hidden = true;
    this.subtitleEl.hidden = true;
    this.dialog.setAttribute('closedby', 'any');

    switch (name) {
      case 'market':
        this.renderMarket();
        break;
      case 'blacksmith':
        if (payload === 'upgrades' || payload === 'equips' || payload === 'buildings') {
          this.blacksmithTab = payload;
        }
        this.renderBlacksmith();
        break;
      case 'notice_board':
        this.renderNoticeBoard();
        break;
      case 'menu_board':
        this.renderMenuBoard();
        break;
      case 'bag_recipes':
        if (payload === 'items' || payload === 'recipes' || payload === 'equips' || payload === 'story') {
          this.bagTab = payload;
        }
        this.renderBagAndRecipes();
        break;
      case 'animal':
        this.renderAnimalCare(String(payload));
        break;
      case 'coop_overview':
        this.renderCoopOverview();
        break;
      case 'prep_shed':
        this.renderPrepShedInfo();
        break;
      case 'confirm_sleep':
        this.renderConfirmSleep();
        break;
      case 'nightly_ledger':
        this.renderNightlyLedger(payload as NightlyLedger);
        break;
      case 'story_intro':
        this.renderStoryDialogue(payload as 1 | 2 | 3);
        break;
      case 'npc_dialogue':
        this.renderNpcDialogue(String(payload));
        break;
      case 'chef_creator':
        this.renderChefCreator(
          payload as { mode: 'new_game' | 'edit'; onConfirm?: () => void } | undefined
        );
        break;
      case 'cloud_sync':
        this.renderCloudSync();
        break;
      case 'settings':
        this.renderSettings();
        break;
      case 'help':
        this.renderHelp();
        break;
      default:
        return;
    }

    GameBus.setModalOpen(true);
    if (!this.dialog.open) {
      this.dialog.showModal();
    }
  }

  private buildTabRow<T extends string>(
    ariaLabel: string,
    tabs: Array<[T, string]>,
    activeId: T,
    onSelect: (id: T) => void
  ): HTMLDivElement {
    const tabRow = document.createElement('div');
    tabRow.className = 'tab-row';
    tabRow.setAttribute('role', 'tablist');
    tabRow.setAttribute('aria-label', ariaLabel);

    const btns: HTMLButtonElement[] = [];
    for (const [id, label] of tabs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab-btn';
      b.setAttribute('role', 'tab');
      const selected = id === activeId;
      b.setAttribute('aria-selected', selected ? 'true' : 'false');
      b.tabIndex = selected ? 0 : -1;
      b.textContent = label;
      b.addEventListener('click', () => {
        GameBus.audio.play('click');
        onSelect(id);
      });
      b.addEventListener('keydown', (e) => {
        const idx = btns.indexOf(b);
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          const next = btns[(idx + 1) % btns.length];
          next.focus();
          next.click();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          const prev = btns[(idx - 1 + btns.length) % btns.length];
          prev.focus();
          prev.click();
        }
      });
      btns.push(b);
      tabRow.appendChild(b);
    }
    return tabRow;
  }

  private setHeader(title: string, subtitle?: string, portrait?: string): void {
    this.titleEl.textContent = title;
    if (subtitle) {
      this.subtitleEl.textContent = subtitle;
      this.subtitleEl.hidden = false;
    }
    if (portrait) {
      this.portraitEl.src = resolveUiIcon(portrait);
      this.portraitEl.hidden = false;
    }
  }

  private formatMatChecks(materials: Partial<Record<ItemId, number>>): string {
    return (Object.entries(materials) as Array<[ItemId, number]>)
      .map(([id, needed]) => {
        const have = GameBus.gsm.getItemCount(id);
        const cls = have >= needed ? 'ok' : 'missing';
        return `<span class="mat-check ${cls}">${ITEMS[id].name} ${have}/${needed}</span>`;
      })
      .join('<span class="meta-sep" aria-hidden="true">·</span>');
  }

  // --- Wet Market ---
  private renderMarket(): void {
    this.bodyEl.innerHTML = '';
    this.setHeader(
      'Town Wet Market',
      `Purse: ₱${GameBus.gsm.state.pesos} · Seeds, pantry staples, meats and livestock`,
      './assets/portraits/vendor.png'
    );

    const tabs: Array<[typeof this.marketTab, string]> = [
      ['seeds', 'Seeds'],
      ['pantry', 'Pantry & Feed'],
      ['meat_produce', 'Meat & Produce'],
      ['livestock', 'Livestock'],
      ['sell', 'Sell Bag'],
    ];

    this.bodyEl.appendChild(
      this.buildTabRow('Market sections', tabs, this.marketTab, (id) => {
        this.marketTab = id;
        this.renderMarket();
      })
    );

    const list = document.createElement('div');
    list.className = 'ledger-list';

    if (this.marketTab === 'livestock') {
      const coopCap = GameBus.gsm.getSpeciesCapacity('chicken');
      const coopCount = GameBus.gsm.getSpeciesCount('chicken');
      const barnCap = GameBus.gsm.getSpeciesCapacity('pig');
      const barnCount = GameBus.gsm.getSpeciesCount('pig');
      const capNote = document.createElement('p');
      capNote.className = 'ledger-lead';
      capNote.textContent = `Chicken Coop ${coopCount}/${coopCap} · Pig & Goat Barn ${barnCount}/${barnCap}`;
      this.bodyEl.appendChild(capNote);

      if (coopCap === 0 || barnCap === 0) {
        const hint = document.createElement('p');
        hint.className = 'ledger-note';
        hint.textContent =
          'Visit the Blacksmith & Carpenter under Construct Farm Buildings to place a Chicken Coop or Pig & Goat Barn on your farm meadow.';
        this.bodyEl.appendChild(hint);
      }

      for (const ls of LIVESTOCK_SHOP) {
        const spCap = GameBus.gsm.getSpeciesCapacity(ls.species);
        const spCount = GameBus.gsm.getSpeciesCount(ls.species);
        const needsHouse = spCap === 0;
        const canBuy = !needsHouse && spCount < spCap && GameBus.gsm.state.pesos >= ls.price;
        const row = document.createElement('div');
        row.className = `ledger-row ${needsHouse ? 'is-locked' : ''}`;
        row.innerHTML = `
          <img class="item-thumb" src="${resolveUiIcon(ls.icon)}" alt="" />
          <div class="item-meta">
            <div class="item-name">${ls.name}</div>
            <div class="item-desc">${ls.produceText}</div>
          </div>
          <div class="row-actions">
            <span class="price-fig">₱${ls.price}</span>
            <button type="button" class="btn-primary btn-compact" ${canBuy ? '' : 'disabled'}>
              ${needsHouse ? (ls.species === 'chicken' ? 'Needs Coop' : 'Needs Barn') : spCount >= spCap ? 'Full' : 'Buy'}
            </button>
          </div>
        `;
        row.querySelector('button')!.addEventListener('click', () => {
          const res = GameBus.gsm.buyAnimal(ls.species, ls.price);
          GameBus.audio.play(res.ok ? 'coin' : 'error');
          GameBus.toast(res.message);
          this.renderMarket();
        });
        list.appendChild(row);
      }
    } else if (this.marketTab === 'sell') {
      const owned = (Object.keys(GameBus.gsm.state.inventory) as ItemId[]).filter(
        (id) => GameBus.gsm.getItemCount(id) > 0 && ITEMS[id]?.sellPrice > 0
      );
      if (owned.length === 0) {
        list.innerHTML = '<p class="ledger-note">Your bag is empty.</p>';
      }
      for (const id of owned) {
        const item = ITEMS[id];
        const qty = GameBus.gsm.getItemCount(id);
        const row = document.createElement('div');
        row.className = 'ledger-row';
        row.innerHTML = `
          <img class="item-thumb" src="${resolveUiIcon(item.icon)}" alt="" />
          <div class="item-meta">
            <div class="item-name">${item.name} <span class="meta-inline">×${qty}</span></div>
            <div class="item-desc">${item.description}</div>
          </div>
          <div class="row-actions">
            <span class="price-fig ok">₱${item.sellPrice} each</span>
            <button type="button" class="btn-secondary btn-compact">Sell 1</button>
          </div>
        `;
        row.querySelector('button')!.addEventListener('click', () => {
          const res = GameBus.gsm.sellItem(id, 1);
          GameBus.audio.play(res.ok ? 'coin' : 'error');
          GameBus.toast(res.message);
          this.renderMarket();
        });
        list.appendChild(row);
      }
    } else {
      for (const id of MARKET_STOCK[this.marketTab]) {
        const item = ITEMS[id];
        const have = GameBus.gsm.getItemCount(id);
        const canBuy = GameBus.gsm.state.pesos >= item.buyPrice;
        const row = document.createElement('div');
        row.className = 'ledger-row';
        row.innerHTML = `
          <img class="item-thumb" src="${resolveUiIcon(item.icon)}" alt="" />
          <div class="item-meta">
            <div class="item-name">${item.name} <span class="meta-inline">In bag: ${have}</span></div>
            <div class="item-desc">${item.description}</div>
          </div>
          <div class="row-actions">
            <span class="price-fig">₱${item.buyPrice}</span>
            <button type="button" class="btn-primary btn-compact btn-buy-1" ${canBuy ? '' : 'disabled'}>Buy 1</button>
            <button type="button" class="btn-secondary btn-compact btn-buy-3" ${GameBus.gsm.state.pesos >= item.buyPrice * 3 ? '' : 'disabled'}>×3</button>
          </div>
        `;
        row.querySelector('.btn-buy-1')!.addEventListener('click', () => {
          const res = GameBus.gsm.buyItem(id, 1);
          GameBus.audio.play(res.ok ? 'coin' : 'error');
          GameBus.toast(res.message);
          this.renderMarket();
        });
        row.querySelector('.btn-buy-3')!.addEventListener('click', () => {
          const res = GameBus.gsm.buyItem(id, 3);
          GameBus.audio.play(res.ok ? 'coin' : 'error');
          GameBus.toast(res.message);
          this.renderMarket();
        });
        list.appendChild(row);
      }
    }

    this.bodyEl.appendChild(list);
  }

  // --- Town Blacksmith & Carpenter (Flat 2-Column Ledger) ---
  private renderBlacksmith(): void {
    this.bodyEl.innerHTML = '';
    this.setHeader(
      'Blacksmith & Carpenter',
      `Purse: ₱${GameBus.gsm.state.pesos} · Bring materials for discounts, or buy outright`,
      './assets/portraits/blacksmith.png'
    );

    this.bodyEl.appendChild(
      this.buildTabRow(
        'Forge sections',
        [
          ['upgrades', 'Tool & Kitchen Upgrades'],
          ['equips', 'Forge Gear & Rings'],
          ['buildings', 'Construct Farm Buildings'],
        ],
        this.blacksmithTab,
        (id) => {
          this.blacksmithTab = id;
          this.renderBlacksmith();
        }
      )
    );

    const list = document.createElement('div');
    list.className = 'ledger-list';

    if (this.blacksmithTab === 'equips') {
      const intro = document.createElement('p');
      intro.className = 'ledger-note';
      intro.textContent =
        'Forge hats, boots, and rings using wilds ore, shells, and crops for a discount — or buy outright. Equip owned gear anytime in Bag → Chef Gear.';
      this.bodyEl.appendChild(intro);

      const s = GameBus.gsm.state;
      for (const id of EQUIP_ORDER) {
        const def = EQUIPS[id];
        if (def.starter) continue;
        const owned = s.ownedEquips.includes(id);
        const equipped =
          s.equippedGear.hat === id ||
          s.equippedGear.boots === id ||
          s.equippedGear.ring1 === id ||
          s.equippedGear.ring2 === id;
        const canForge = GameBus.gsm.canAffordEquip(id, 'forge');
        const canBuy = GameBus.gsm.canAffordEquip(id, 'buyout');
        const slotLbl = def.slot === 'hat' ? 'Hat' : def.slot === 'boots' ? 'Boots' : 'Ring';

        const entry = document.createElement('div');
        entry.className = `forge-entry ${equipped ? 'is-highlight' : ''}`;
        entry.innerHTML = `
          <div class="forge-entry-head">
            <img class="item-thumb" src="${resolveUiIcon(def.icon)}" alt="" />
            <div class="item-meta">
              <div class="item-name">${def.name} <span class="meta-inline">${slotLbl} · ${def.benefit}</span></div>
              <div class="item-desc">${def.description}</div>
            </div>
            ${
              owned
                ? `<button type="button" class="${equipped ? 'btn-ghost' : 'btn-success'} btn-compact btn-equip-now" ${equipped ? 'disabled' : ''}>${equipped ? 'Equipped' : 'Equip'}</button>`
                : ''
            }
          </div>
          ${
            owned
              ? ''
              : `<div class="forge-options">
                  <div class="forge-col">
                    <div class="forge-col-meta">
                      <span class="forge-col-label">With materials</span>
                      <div class="forge-col-cost">
                        <span class="price-fig">₱${def.forgeCost.pesos}</span>
                        <span class="meta-sep" aria-hidden="true">·</span>
                        ${this.formatMatChecks(def.forgeCost.materials)}
                      </div>
                    </div>
                    <button type="button" class="btn-success btn-compact btn-forge-eq" ${canForge.ok ? '' : 'disabled'}>
                      Forge
                    </button>
                  </div>
                  <div class="forge-col">
                    <div class="forge-col-meta">
                      <span class="forge-col-label">Buy outright</span>
                      <div class="forge-col-cost">
                        <span class="price-fig">₱${def.buyoutCost}</span>
                        <span class="meta-sep" aria-hidden="true">·</span>
                        <span class="meta-inline">Instant delivery</span>
                      </div>
                    </div>
                    <button type="button" class="btn-secondary btn-compact btn-buy-eq" ${canBuy.ok ? '' : 'disabled'}>
                      Buy
                    </button>
                  </div>
                </div>`
          }
        `;

        if (owned && !equipped) {
          entry.querySelector('.btn-equip-now')!.addEventListener('click', () => {
            const res = GameBus.gsm.equipGear(id);
            GameBus.audio.play(res.ok ? 'equip' : 'error');
            GameBus.toast(res.message);
            this.renderBlacksmith();
          });
        } else if (!owned) {
          entry.querySelector('.btn-forge-eq')!.addEventListener('click', () => {
            const res = GameBus.gsm.purchaseEquip(id, 'forge');
            GameBus.audio.play(res.ok ? 'fanfare' : 'error');
            GameBus.toast(res.message);
            this.renderBlacksmith();
          });
          entry.querySelector('.btn-buy-eq')!.addEventListener('click', () => {
            const res = GameBus.gsm.purchaseEquip(id, 'buyout');
            GameBus.audio.play(res.ok ? 'fanfare' : 'error');
            GameBus.toast(res.message);
            this.renderBlacksmith();
          });
        }
        list.appendChild(entry);
      }

      this.bodyEl.appendChild(list);
      return;
    }

    if (this.blacksmithTab === 'buildings') {
      const intro = document.createElement('p');
      intro.className = 'ledger-note';
      intro.textContent =
        'Choose a building to place on your Farmyard meadow. Bring Bamboo, Hardwood and Iron Scrap for a discounted labor fee, or pay full price outright.';
      this.bodyEl.appendChild(intro);

      for (const kind of FARM_BUILDING_ORDER) {
        const def = FARM_BUILDINGS[kind];
        const owned = GameBus.gsm.getBuildingCount(kind);
        const maxed = owned >= def.maxCount;
        const canBuild = GameBus.gsm.canAffordBuilding(kind, 'build');
        const canBuy = GameBus.gsm.canAffordBuilding(kind, 'buyout');

        const entry = document.createElement('div');
        entry.className = 'forge-entry';
        entry.innerHTML = `
          <div class="forge-entry-head">
            <img class="item-thumb" src="${resolveUiIcon(def.icon)}" alt="" />
            <div class="item-meta">
              <div class="item-name">${def.name} <span class="meta-inline">Built ${owned}/${def.maxCount} · ${def.tileW}×${def.tileH} tiles</span></div>
              <div class="item-desc">${def.description}</div>
            </div>
            ${maxed ? '<span class="mat-check ok">Complete</span>' : ''}
          </div>
          ${
            maxed
              ? ''
              : `<div class="forge-options">
                  <div class="forge-col">
                    <div class="forge-col-meta">
                      <span class="forge-col-label">With materials</span>
                      <div class="forge-col-cost">
                        <span class="price-fig">₱${def.buildCost.pesos}</span>
                        <span class="meta-sep" aria-hidden="true">·</span>
                        ${this.formatMatChecks(def.buildCost.materials)}
                      </div>
                    </div>
                    <button type="button" class="btn-success btn-compact btn-build-mat" ${canBuild.ok ? '' : 'disabled'}>
                      Build on Farm
                    </button>
                  </div>
                  <div class="forge-col">
                    <div class="forge-col-meta">
                      <span class="forge-col-label">Buy outright</span>
                      <div class="forge-col-cost">
                        <span class="price-fig">₱${def.buyoutCost}</span>
                        <span class="meta-sep" aria-hidden="true">·</span>
                        <span class="meta-inline">Instant blueprint</span>
                      </div>
                    </div>
                    <button type="button" class="btn-secondary btn-compact btn-build-buy" ${canBuy.ok ? '' : 'disabled'}>
                      Buy & Place
                    </button>
                  </div>
                </div>`
          }
        `;

        if (!maxed) {
          entry.querySelector('.btn-build-mat')!.addEventListener('click', () => {
            this.close();
            GameBus.audio.play('click');
            GameBus.onStartBuildPlacementRequested?.(kind, 'build');
          });
          entry.querySelector('.btn-build-buy')!.addEventListener('click', () => {
            this.close();
            GameBus.audio.play('click');
            GameBus.onStartBuildPlacementRequested?.(kind, 'buyout');
          });
        }
        list.appendChild(entry);
      }

      this.bodyEl.appendChild(list);
      return;
    }

    const intro = document.createElement('p');
    intro.className = 'ledger-note';
    intro.textContent =
      'Gather Bamboo, Hardwood, Iron Scrap and River Ore in the wilds to forge upgrades cheaper, or pay full price outright.';
    this.bodyEl.appendChild(intro);

    const tracks: UpgradeTrack[] = [
      'hoe',
      'watering_can',
      'axe',
      'pickaxe',
      'weapon',
      'fishing_rod',
      'stove',
      'eatery_coop',
    ];
    for (const track of tracks) {
      const curTier = GameBus.gsm.state.upgrades[track];
      const meta = UPGRADE_TRACK_META[track];
      const step = getNextUpgradeForTrack(track, curTier);
      const entry = document.createElement('div');
      entry.className = 'forge-entry';

      if (!step) {
        entry.innerHTML = `
          <div class="forge-entry-head">
            <img class="item-thumb" src="${resolveUiIcon(meta.icon[curTier])}" alt="" />
            <div class="item-meta">
              <div class="item-name">${meta.label} — ${meta.tierNames[curTier]}</div>
              <div class="item-desc">Masterwork Tier 3 complete.</div>
            </div>
            <span class="mat-check ok">Maxed</span>
          </div>
        `;
        list.appendChild(entry);
        continue;
      }

      const canForge = GameBus.gsm.canAffordUpgrade(track, 'forge');
      const canBuy = GameBus.gsm.canAffordUpgrade(track, 'buyout');

      entry.innerHTML = `
        <div class="forge-entry-head">
          <img class="item-thumb" src="${resolveUiIcon(step.icon)}" alt="" />
          <div class="item-meta">
            <div class="item-name">${meta.label}: ${meta.tierNames[curTier]} → ${step.name}</div>
            <div class="item-desc">${step.benefit}</div>
          </div>
        </div>
        <div class="forge-options">
          <div class="forge-col">
            <div class="forge-col-meta">
              <span class="forge-col-label">With materials</span>
              <div class="forge-col-cost">
                <span class="price-fig">₱${step.forgeCost.pesos}</span>
                <span class="meta-sep" aria-hidden="true">·</span>
                ${this.formatMatChecks(step.forgeCost.materials)}
              </div>
            </div>
            <button type="button" class="btn-success btn-compact btn-forge" ${canForge.ok ? '' : 'disabled'}>
              Forge
            </button>
          </div>
          <div class="forge-col">
            <div class="forge-col-meta">
              <span class="forge-col-label">Buy outright</span>
              <div class="forge-col-cost">
                <span class="price-fig">₱${step.buyoutCost}</span>
                <span class="meta-sep" aria-hidden="true">·</span>
                <span class="meta-inline">Instant delivery</span>
              </div>
            </div>
            <button type="button" class="btn-secondary btn-compact btn-buyout" ${canBuy.ok ? '' : 'disabled'}>
              Buy
            </button>
          </div>
        </div>
      `;

      entry.querySelector('.btn-forge')!.addEventListener('click', () => {
        const res = GameBus.gsm.purchaseUpgrade(track, 'forge');
        GameBus.audio.play(res.ok ? 'fanfare' : 'error');
        GameBus.toast(res.message);
        this.renderBlacksmith();
      });
      entry.querySelector('.btn-buyout')!.addEventListener('click', () => {
        const res = GameBus.gsm.purchaseUpgrade(track, 'buyout');
        GameBus.audio.play(res.ok ? 'fanfare' : 'error');
        GameBus.toast(res.message);
        this.renderBlacksmith();
      });
      list.appendChild(entry);
    }

    this.bodyEl.appendChild(list);
  }

  // --- Town Notice Board ---
  private renderNoticeBoard(): void {
    this.setHeader(
      'Notice Board & Story',
      'Optional villager commissions and your current story stage',
      './assets/portraits/mayor.png'
    );

    const storyBox = document.createElement('div');
    storyBox.className = 'story-summary';
    const stageNum = GameBus.gsm.state.storyStage;
    const stageTitle =
      stageNum === 4 ? 'Act 1 complete — Golden Skillet awarded' : STORY_STAGES[stageNum].title;
    storyBox.innerHTML = `
      <div class="item-name">Main story: ${stageTitle}</div>
      <div class="item-desc">${GameBus.gsm.getActiveStoryObjective()}</div>
      <div class="summary-stats">
        <span>Dishes served <strong>${GameBus.gsm.state.stats.totalServed}</strong></span>
        <span class="meta-sep" aria-hidden="true">·</span>
        <span>Earned <strong>₱${GameBus.gsm.state.stats.totalEarned}</strong></span>
        <span class="meta-sep" aria-hidden="true">·</span>
        <span>Reputation <strong>Lv.${GameBus.gsm.state.reputationLevel} (${GameBus.gsm.state.reputation} pts)</strong></span>
      </div>
    `;
    this.bodyEl.appendChild(storyBox);

    const list = document.createElement('div');
    list.className = 'ledger-list';

    for (const q of OPTIONAL_QUESTS) {
      const st = GameBus.gsm.state.quests[q.id];
      const rewardItems = (Object.entries(q.rewardItems) as Array<[ItemId, number]>)
        .map(([id, n]) => `${n}× ${ITEMS[id].name}`)
        .join(', ');
      const rewardLine = rewardItems ? `₱${q.rewardPesos} · ${rewardItems}` : `₱${q.rewardPesos}`;

      const row = document.createElement('div');
      row.className = `ledger-row ${st.status === 'completed' ? 'is-highlight' : ''}`;
      row.innerHTML = `
        <img class="item-thumb" src="${resolveUiIcon(q.portrait)}" alt="" />
        <div class="item-meta">
          <div class="item-name">${q.title} <span class="meta-inline">${
            st.status === 'available'
              ? 'Optional'
              : st.status === 'active'
                ? `${st.progress}/${q.targetCount}`
                : st.status === 'completed'
                  ? 'Ready to claim'
                  : 'Claimed'
          }</span></div>
          <div class="item-desc">${q.description}</div>
          <div class="meta-inline reward-line">Reward: ${rewardLine}</div>
        </div>
        <div class="row-actions">
          <button type="button" class="${st.status === 'completed' ? 'btn-success' : 'btn-primary'} btn-compact" ${st.status === 'active' || st.status === 'claimed' ? 'disabled' : ''}>
            ${st.status === 'completed' ? 'Claim' : st.status === 'active' ? 'Active' : st.status === 'claimed' ? 'Done' : 'Accept'}
          </button>
        </div>
      `;
      row.querySelector('button')!.addEventListener('click', () => {
        if (st.status === 'completed') {
          const res = GameBus.gsm.turnInQuest(q.id);
          GameBus.audio.play(res.ok ? 'fanfare' : 'error');
          GameBus.toast(res.message);
        } else {
          GameBus.gsm.acceptQuest(q.id);
          GameBus.audio.play('click');
          GameBus.toast(`Accepted "${q.title}"`);
        }
        this.renderNoticeBoard();
      });
      list.appendChild(row);
    }

    this.bodyEl.appendChild(list);
  }

  // --- Daily Menu Board ---
  private renderMenuBoard(): void {
    this.bodyEl.innerHTML = '';
    this.footerEl.innerHTML = '';
    this.setHeader(
      'Daily Menu Board',
      'Choose which unlocked Filipino dishes to serve tonight',
      getActiveChefPortrait(GameBus.gsm.state.chefAppearance)
    );

    const masteredCount = GameBus.gsm.state.masteredRecipes.length;
    const autoOn = Boolean(GameBus.gsm.state.settings.autoCookMastered);
    const autoBar = document.createElement('div');
    autoBar.className = 'autocook-bar';
    autoBar.innerHTML = `
      <span>
        <strong>Auto-Cook mastered dishes (2★)</strong>
        <span class="meta-inline">${masteredCount > 0 ? ` · ${masteredCount} mastered · cook manually for 3★` : ' · Earn 3★ once on a dish to unlock'}</span>
      </span>
      <button id="menu-autocook-toggle" type="button" class="${autoOn ? 'btn-success' : 'btn-ghost'} btn-compact">${autoOn ? 'On' : 'Off'}</button>
    `;
    autoBar.querySelector('#menu-autocook-toggle')!.addEventListener('click', () => {
      GameBus.gsm.setAutoCookMastered(!autoOn);
      GameBus.audio.play('click');
      this.renderMenuBoard();
    });
    this.bodyEl.appendChild(autoBar);

    const list = document.createElement('div');
    list.className = 'ledger-list';

    for (const id of RECIPE_ORDER) {
      const r = RECIPES[id];
      const unlocked = GameBus.gsm.state.unlockedRecipes.includes(id);
      const mastered = GameBus.gsm.isRecipeMastered(id);
      const servings = GameBus.gsm.getMaxServings(id);
      const selected = GameBus.gsm.state.activeMenu.includes(id) && servings > 0;
      if (GameBus.gsm.state.activeMenu.includes(id) && servings === 0) {
        GameBus.gsm.toggleMenuDish(id);
      }

      const row = document.createElement('div');
      row.className = `ledger-row ${!unlocked ? 'is-locked' : selected ? 'is-highlight' : ''}`;
      row.innerHTML = `
        <img class="item-thumb" src="${resolveUiIcon(r.icon)}" alt="" />
        <div class="item-meta">
          <div class="item-name">${r.name}${mastered ? '<span class="mastered-tag">★ Mastered</span>' : ''} <span class="price-fig">₱${r.basePrice}</span></div>
          <div class="item-desc">${unlocked ? r.description : 'Locked — advance the story or reputation to unlock.'}</div>
          <div class="forge-col-cost">${this.formatMatChecks(r.ingredients)} <span class="meta-sep" aria-hidden="true">·</span> <span class="mat-check ${servings > 0 ? 'ok' : 'missing'}">${servings} ready</span></div>
        </div>
        <div class="row-actions">
          <button type="button" class="${selected ? 'btn-success' : 'btn-ghost'} btn-compact" ${!unlocked || servings === 0 ? 'disabled' : ''}>
            ${!unlocked ? 'Locked' : selected ? 'On menu' : 'Add'}
          </button>
        </div>
      `;
      row.querySelector('button')!.addEventListener('click', () => {
        GameBus.gsm.toggleMenuDish(id);
        GameBus.audio.play('click');
        this.renderMenuBoard();
      });
      list.appendChild(row);
    }

    this.bodyEl.appendChild(list);

    const activeCount = GameBus.gsm.state.activeMenu.filter(
      (id) => GameBus.gsm.getMaxServings(id) > 0
    ).length;

    if (GameBus.gsm.state.storyStage === 3 && activeCount < 3) {
      const tip = document.createElement('p');
      tip.className = 'ledger-note';
      tip.style.marginTop = '0.6rem';
      tip.textContent =
        'Fiesta note: add at least 3 dishes (including Halo-Halo or Lechon Kawali) to advance Stage 3.';
      this.bodyEl.appendChild(tip);
    }

    this.footerEl.hidden = false;
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'btn-primary';
    openBtn.textContent =
      activeCount > 0 ? `Open doors (${activeCount} dish${activeCount > 1 ? 'es' : ''})` : 'Need 1 ready dish';
    openBtn.disabled = activeCount === 0;
    openBtn.addEventListener('click', () => {
      this.close();
      GameBus.audio.play('ding');
      GameBus.onStartServiceRequested?.();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn-ghost';
    closeBtn.textContent = 'Close';
    closeBtn.addEventListener('click', () => this.close());
    this.footerEl.append(closeBtn, openBtn);
  }

  // --- Livestock Care & Meat Harvest ---
  private renderAnimalCare(animalId: string): void {
    const animal = GameBus.gsm.state.animals.find((a) => a.id === animalId);
    if (!animal) {
      this.close();
      return;
    }
    const icon = `./assets/sprites/${animal.species}.png`;
    const needAge = animal.species === 'pig' ? 3 : 2;
    this.setHeader(
      `${animal.name} (${animal.species[0].toUpperCase()}${animal.species.slice(1)})`,
      `Age ${animal.ageDays}d · Happiness ${animal.happiness}% · Feed in bag: ${GameBus.gsm.getItemCount('animal_feed')}`,
      icon
    );

    const desc =
      animal.species === 'chicken'
        ? 'Lays Fresh Eggs every morning when fed. Can be harvested for 2× Chicken Meat once age 2 or older.'
        : animal.species === 'goat'
          ? 'Produces creamy Fresh Milk every morning when fed, used for Halo-Halo.'
          : 'Raised for farm-fresh Pork and Pork Belly. Ready to harvest once age 3 or older.';

    const wrap = document.createElement('div');
    wrap.className = 'modal-stack';
    wrap.innerHTML = `<p class="dialogue-text">${desc}</p>`;

    const actions = document.createElement('div');
    actions.className = 'action-strip';

    const feedBtn = document.createElement('button');
    feedBtn.type = 'button';
    feedBtn.className = 'btn-success';
    feedBtn.textContent = animal.fedToday ? 'Fed today' : 'Feed (1× Animal Feed)';
    feedBtn.disabled = animal.fedToday || GameBus.gsm.getItemCount('animal_feed') <= 0;
    feedBtn.addEventListener('click', () => {
      const res = GameBus.gsm.feedAnimal(animal.id);
      GameBus.audio.play(res.ok ? 'harvest' : 'error');
      GameBus.toast(res.message);
      this.renderAnimalCare(animal.id);
    });
    actions.appendChild(feedBtn);

    if (animal.species === 'chicken' || animal.species === 'goat') {
      const prodBtn = document.createElement('button');
      prodBtn.type = 'button';
      prodBtn.className = 'btn-secondary';
      prodBtn.textContent = animal.produceReady
        ? `Collect ${animal.species === 'chicken' ? 'Fresh Egg' : 'Fresh Milk'}`
        : 'No produce ready';
      prodBtn.disabled = !animal.produceReady;
      prodBtn.addEventListener('click', () => {
        const res = GameBus.gsm.collectAnimalProduce(animal.id);
        GameBus.audio.play(res.ok ? 'harvest' : 'error');
        GameBus.toast(res.message);
        this.renderAnimalCare(animal.id);
      });
      actions.appendChild(prodBtn);
    }

    if (animal.species === 'chicken' || animal.species === 'pig') {
      const canHarvest = GameBus.gsm.canHarvestAnimalMeat(animal);
      const meatBtn = document.createElement('button');
      meatBtn.type = 'button';
      meatBtn.className = 'btn-danger';
      meatBtn.textContent = canHarvest
        ? animal.species === 'pig'
          ? 'Harvest (2× Pork, 1× Belly)'
          : 'Harvest (2× Chicken)'
        : `Mature at age ${needAge} (${animal.ageDays}/${needAge})`;
      meatBtn.disabled = !canHarvest;
      meatBtn.addEventListener('click', () => {
        const res = GameBus.gsm.harvestAnimalMeat(animal.id);
        GameBus.audio.play(res.ok ? 'harvest' : 'error');
        GameBus.toast(res.message);
        this.close();
      });
      actions.appendChild(meatBtn);
    }

    wrap.appendChild(actions);
    this.bodyEl.appendChild(wrap);
  }

  private renderCoopOverview(): void {
    this.setHeader(
      'Coop & Livestock Pen',
      `${GameBus.gsm.state.animals.length}/${GameBus.gsm.getMaxAnimals()} animals · Feed in bag: ${GameBus.gsm.getItemCount('animal_feed')}`,
      './assets/sprites/chicken.png'
    );
    if (GameBus.gsm.state.animals.length === 0) {
      this.bodyEl.innerHTML =
        '<p class="dialogue-text">No animals housed yet. Visit the Town Wet Market (Livestock tab) to bring home Chickens, Piglets or Goats.</p>';
      return;
    }
    const list = document.createElement('div');
    list.className = 'ledger-list';
    for (const a of GameBus.gsm.state.animals) {
      const row = document.createElement('div');
      row.className = 'ledger-row';
      row.innerHTML = `
        <img class="item-thumb" src="${resolveUiIcon(`./assets/sprites/${a.species}.png`)}" alt="" />
        <div class="item-meta">
          <div class="item-name">${a.name} <span class="meta-inline">${a.species}</span></div>
          <div class="item-desc">Age ${a.ageDays}d · ${a.fedToday ? 'Fed' : 'Hungry'}${a.produceReady ? ' · Produce ready' : ''}</div>
        </div>
        <div class="row-actions">
          <button type="button" class="btn-primary btn-compact">Care</button>
        </div>
      `;
      row.querySelector('button')!.addEventListener('click', () => this.renderAnimalCare(a.id));
      list.appendChild(row);
    }
    this.bodyEl.appendChild(list);
  }

  private renderPrepShedInfo(): void {
    this.setHeader(
      'Culinary Prep Shed',
      'Active farmyard smokehouse and prep bonuses',
      './assets/buildings/prep_shed.png'
    );
    this.bodyEl.innerHTML = `
      <div class="modal-stack">
        <p class="dialogue-text">Your Culinary Prep Shed keeps sauces steeped, meats smoky and mise en place ready before the evening rush.</p>
        <div class="ledger-stats">
          <div class="stat-tile"><div class="stat-val">+15%</div><div class="stat-lbl">Dish payout bonus</div></div>
          <div class="stat-tile"><div class="stat-val">+10%</div><div class="stat-lbl">Cooking sweet-spot</div></div>
        </div>
        <p class="ledger-note">Bonuses apply automatically during Evening Service and stack with Blacksmith stove upgrades.</p>
      </div>
    `;
  }

  // --- Bag, Recipe Book & Story Progress ---
  private renderBagAndRecipes(): void {
    this.bodyEl.innerHTML = '';
    this.setHeader(
      'Chef Bag & Recipes',
      `Purse: ₱${GameBus.gsm.state.pesos} · Day ${GameBus.gsm.state.day}`,
      getActiveChefPortrait(GameBus.gsm.state.chefAppearance)
    );
    this.bodyEl.appendChild(
      this.buildTabRow(
        'Bag sections',
        [
          ['recipes', `Menu (${RECIPE_ORDER.length} dishes)`],
          ['equips', 'Chef Gear'],
          ['items', 'Ingredients & Materials'],
          ['story', 'Story & Trophy'],
        ],
        this.bagTab,
        (id) => {
          this.bagTab = id;
          this.renderBagAndRecipes();
        }
      )
    );

    if (this.bagTab === 'equips') {
      const s = GameBus.gsm.state;
      const stats = GameBus.gsm.getDerivedGearStats();
      const wrap = document.createElement('div');
      wrap.className = 'gear-layout';

      const slotDefs: Array<{ key: keyof EquippedGearState; label: string }> = [
        { key: 'hat', label: 'Hat' },
        { key: 'boots', label: 'Boots' },
        { key: 'ring1', label: 'Ring 1' },
        { key: 'ring2', label: 'Ring 2' },
      ];

      const paperDoll = document.createElement('div');
      paperDoll.className = 'gear-paper-doll';
      const portraitCol = document.createElement('div');
      portraitCol.className = 'gear-portrait-card';
      portraitCol.innerHTML = `
        <img class="gear-portrait-img" src="${resolveUiIcon(getActiveChefPortrait(s.chefAppearance))}" alt="${s.chefAppearance.name}" />
        <div class="gear-chef-name">${s.chefAppearance.name}</div>
      `;
      paperDoll.appendChild(portraitCol);

      const slotsGrid = document.createElement('div');
      slotsGrid.className = 'gear-slots';
      for (const sd of slotDefs) {
        const eqId = s.equippedGear[sd.key];
        const eq = eqId ? EQUIPS[eqId] : null;
        const card = document.createElement('div');
        card.className = `gear-slot-card ${eq ? 'is-filled' : ''}`;
        card.innerHTML = `
          <div class="gear-slot-lbl">${sd.label}</div>
          ${
            eq
              ? `<div class="gear-slot-body">
                  <img class="item-thumb" src="${resolveUiIcon(eq.icon)}" alt="" />
                  <div class="item-meta">
                    <div class="item-name">${eq.name}</div>
                    <div class="item-desc">${eq.benefit}</div>
                  </div>
                  <button type="button" class="btn-ghost btn-compact btn-unequip">Remove</button>
                </div>`
              : `<div class="gear-slot-empty">Empty slot</div>`
          }
        `;
        if (eq) {
          card.querySelector('.btn-unequip')!.addEventListener('click', () => {
            GameBus.gsm.unequipGear(sd.key);
            GameBus.audio.play('click');
            this.renderBagAndRecipes();
          });
        }
        slotsGrid.appendChild(card);
      }
      paperDoll.appendChild(slotsGrid);
      wrap.appendChild(paperDoll);

      const statEntries: Array<[string, string]> = [
        ['DEF', `${stats.defense}`],
        ['Speed', `+${stats.moveSpeedBonusPct}%`],
        ['Max STA', `${s.maxStamina}`],
        ['Max HP', `${s.maxHp}`],
        ['Tips', `+${stats.tipBonusPct}%`],
        ['Sweet-Spot', `+${stats.sweetSpotBonusPct}%`],
        ['Magnet', `${stats.magnetRadius}px`],
        ['Harvest', `${Math.round(stats.bonusHarvestChance * 100)}%`],
        ['Crit', stats.hasEmberCrit ? `+${stats.weaponDamageBonusPct}% Ember` : `+${stats.weaponDamageBonusPct}%`],
        ['Fishing', `+${stats.fishingBonusPct}%`],
        ['Regen', stats.staminaRegenPerSec > 0 ? `${stats.staminaRegenPerSec}/s` : '0'],
        ['Score', `+${stats.cookScoreBonusPct}%`],
      ];
      const statsGrid = document.createElement('div');
      statsGrid.className = 'gear-stats';
      statsGrid.innerHTML = statEntries
        .map(
          ([lbl, val]) =>
            `<div class="stat-tile gear-stat-tile"><div class="stat-val">${val}</div><div class="stat-lbl">${lbl}</div></div>`
        )
        .join('');
      wrap.appendChild(statsGrid);

      const wardTitle = document.createElement('div');
      wardTitle.className = 'creator-label';
      wardTitle.textContent = `Owned Wardrobe (${s.ownedEquips.length}/${EQUIP_ORDER.length})`;
      wrap.appendChild(wardTitle);

      const wardList = document.createElement('div');
      wardList.className = 'ledger-list';
      for (const id of s.ownedEquips as EquipId[]) {
        const def = EQUIPS[id];
        if (!def) continue;
        const equipped =
          s.equippedGear.hat === id ||
          s.equippedGear.boots === id ||
          s.equippedGear.ring1 === id ||
          s.equippedGear.ring2 === id;
        const slotLbl = def.slot === 'hat' ? 'Hat' : def.slot === 'boots' ? 'Boots' : 'Ring';
        const row = document.createElement('div');
        row.className = `ledger-row ${equipped ? 'is-highlight' : ''}`;
        row.innerHTML = `
          <img class="item-thumb" src="${resolveUiIcon(def.icon)}" alt="" />
          <div class="item-meta">
            <div class="item-name">${def.name} <span class="meta-inline">${slotLbl} · ${def.benefit}</span></div>
            <div class="item-desc">${def.description}</div>
          </div>
          <button type="button" class="${equipped ? 'btn-ghost' : 'btn-success'} btn-compact btn-equip-wardrobe" ${equipped ? 'disabled' : ''}>
            ${equipped ? 'Equipped' : 'Equip'}
          </button>
        `;
        if (!equipped) {
          row.querySelector('.btn-equip-wardrobe')!.addEventListener('click', () => {
            const res = GameBus.gsm.equipGear(id);
            GameBus.audio.play(res.ok ? 'equip' : 'error');
            GameBus.toast(res.message);
            this.renderBagAndRecipes();
          });
        }
        wardList.appendChild(row);
      }
      wrap.appendChild(wardList);

      this.bodyEl.appendChild(wrap);
    } else if (this.bagTab === 'recipes') {
      const list = document.createElement('div');
      list.className = 'ledger-list';
      for (const id of RECIPE_ORDER) {
        const r = RECIPES[id];
        const unlocked = GameBus.gsm.state.unlockedRecipes.includes(id);
        const mastered = GameBus.gsm.isRecipeMastered(id);
        const row = document.createElement('div');
        row.className = `ledger-row ${unlocked ? '' : 'is-locked'}`;
        row.innerHTML = `
          <img class="item-thumb" src="${resolveUiIcon(r.icon)}" alt="" />
          <div class="item-meta">
            <div class="item-name">${r.name}${mastered ? '<span class="mastered-tag">★ Mastered</span>' : ''} <span class="price-fig">₱${r.basePrice}</span></div>
            <div class="item-desc">${unlocked ? r.description : 'Locked — progress the story or reputation.'}</div>
            <div class="forge-col-cost">${this.formatMatChecks(r.ingredients)}</div>
          </div>
        `;
        list.appendChild(row);
      }
      this.bodyEl.appendChild(list);
    } else if (this.bagTab === 'items') {
      const owned = (Object.keys(GameBus.gsm.state.inventory) as ItemId[]).filter(
        (id) => GameBus.gsm.getItemCount(id) > 0
      );
      const list = document.createElement('div');
      list.className = 'ledger-list';
      for (const id of owned) {
        const item = ITEMS[id];
        const row = document.createElement('div');
        row.className = 'ledger-row';
        row.innerHTML = `
          <img class="item-thumb" src="${resolveUiIcon(item.icon)}" alt="" />
          <div class="item-meta">
            <div class="item-name">${item.name}</div>
            <div class="item-desc">${item.description}</div>
          </div>
          <span class="price-fig">×${GameBus.gsm.getItemCount(id)}</span>
        `;
        list.appendChild(row);
      }
      this.bodyEl.appendChild(list);
    } else {
      const s = GameBus.gsm.state;
      const skilletBadge = s.hasGoldenSkillet
        ? `<img class="stat-trophy-img" src="${resolveUiIcon('./assets/items/golden_skillet.png')}" alt="" />Awarded`
        : 'In progress';
      const box = document.createElement('div');
      box.className = 'modal-stack';
      box.innerHTML = `
        <div class="story-summary">
          <div class="item-name">Current objective</div>
          <p class="item-desc">${GameBus.gsm.getActiveStoryObjective()}</p>
        </div>
        <div class="ledger-stats">
          <div class="stat-tile"><div class="stat-val">${s.stats.totalServed}</div><div class="stat-lbl">Dishes served</div></div>
          <div class="stat-tile"><div class="stat-val">₱${s.stats.totalEarned}</div><div class="stat-lbl">Total earned</div></div>
          <div class="stat-tile"><div class="stat-val">${s.stats.totalHunted}</div><div class="stat-lbl">Wilds hunted</div></div>
          <div class="stat-tile"><div class="stat-val">${skilletBadge}</div><div class="stat-lbl">Golden Skillet</div></div>
        </div>
      `;
      this.bodyEl.appendChild(box);
    }
  }

  // --- Sleep & Nightly Ledger ---
  private renderConfirmSleep(): void {
    this.setHeader(
      'Sleep until morning?',
      `Day ${GameBus.gsm.state.day} → Day ${GameBus.gsm.state.day + 1}`,
      './assets/portraits/grandma.png'
    );
    this.bodyEl.innerHTML =
      '<p class="dialogue-text">Watered crops grow overnight, fed chickens and goats yield Eggs and Milk, livestock age by a day, and progress saves automatically.</p>';
    this.footerEl.hidden = false;
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn-ghost';
    cancel.textContent = 'Not yet';
    cancel.addEventListener('click', () => this.close());
    const sleep = document.createElement('button');
    sleep.type = 'button';
    sleep.className = 'btn-primary';
    sleep.textContent = 'Sleep & save';
    sleep.autofocus = true;
    sleep.addEventListener('click', () => {
      this.close();
      GameBus.onSleepAdvanceRequested?.();
    });
    this.footerEl.append(cancel, sleep);
  }

  private renderNightlyLedger(ledger: NightlyLedger): void {
    this.dialog.setAttribute('closedby', 'none');
    this.setHeader(
      `Nightly Ledger — Day ${ledger.day}`,
      `Guest satisfaction ${ledger.satisfactionPct}%`,
      './assets/portraits/grandma.png'
    );

    const rows = ledger.dishesServed
      .map(
        (d) =>
          `<div class="settings-row"><span><strong>${RECIPES[d.recipeId].name}</strong> for ${d.customerName} <span class="meta-inline">${'★'.repeat(d.stars)}${'☆'.repeat(3 - d.stars)}</span></span><span class="price-fig">+₱${d.payout + d.tip}</span></div>`
      )
      .join('');

    const unlocks = ledger.storyEvents
      .map((ev) => `<div class="story-event-line">★ ${ev}</div>`)
      .join('');

    this.bodyEl.innerHTML = `
      <div class="ledger-stats">
        <div class="stat-tile"><div class="stat-val">${ledger.dishesServed.length}</div><div class="stat-lbl">Dishes served</div></div>
        <div class="stat-tile"><div class="stat-val">₱${ledger.totalRevenue + ledger.totalTips}</div><div class="stat-lbl">Total revenue</div></div>
        <div class="stat-tile"><div class="stat-val">₱${ledger.totalTips}</div><div class="stat-lbl">Star tips</div></div>
        <div class="stat-tile"><div class="stat-val">+${ledger.repGained}</div><div class="stat-lbl">Reputation</div></div>
      </div>
      ${unlocks ? `<div class="story-events">${unlocks}</div>` : ''}
      <div>${rows || '<p class="ledger-note">No dishes served tonight.</p>'}</div>
    `;

    this.footerEl.hidden = false;
    const nextDay = document.createElement('button');
    nextDay.type = 'button';
    nextDay.className = 'btn-primary';
    nextDay.textContent = `Start Day ${ledger.day + 1}`;
    nextDay.autofocus = true;
    nextDay.addEventListener('click', () => {
      this.close();
      GameBus.onSleepAdvanceRequested?.();
    });
    this.footerEl.appendChild(nextDay);
  }

  private renderStoryDialogue(stage: 1 | 2 | 3): void {
    const def = STORY_STAGES[stage];
    let idx = 0;
    const renderLine = () => {
      const line = def.introDialogue[idx];
      this.setHeader(line.speaker, `Stage ${stage}: ${def.title}`, line.portrait);
      this.bodyEl.innerHTML = `<p class="dialogue-text">${line.text}</p>`;
      this.footerEl.hidden = false;
      this.footerEl.innerHTML = '';
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'btn-primary';
      nextBtn.textContent = idx < def.introDialogue.length - 1 ? 'Next' : 'Start cooking';
      nextBtn.autofocus = true;
      nextBtn.addEventListener('click', () => {
        idx += 1;
        if (idx >= def.introDialogue.length) {
          this.close();
        } else {
          renderLine();
        }
      });
      this.footerEl.appendChild(nextBtn);
    };
    renderLine();
  }

  private renderNpcDialogue(who: string): void {
    if (who === 'mayor') {
      this.setHeader('Town Mayor', 'Silang Bay Hall', './assets/portraits/mayor.png');
      this.bodyEl.innerHTML = `<p class="dialogue-text">${GameBus.gsm.getActiveStoryObjective()} Keep supporting our farmers, forge and neighbors so Silang Bay thrives.</p>`;
    } else if (who === 'grandma') {
      this.setHeader('Lola Rosa', 'Eatery Porch', './assets/portraits/grandma.png');
      this.bodyEl.innerHTML =
        '<p class="dialogue-text">Keep the palayok warm, apo! When it rains, wild Kabute mushrooms sprout near the farm and forest — fold them into creamy Ginataang Kabute with fresh coconut milk.</p>';
    } else if (who === 'driver') {
      this.setHeader('Mang Bert (Jeepney Driver)', 'Silang Bay Route', './assets/portraits/driver.png');
      this.bodyEl.innerHTML =
        '<p class="dialogue-text">Long shift from Tagaytay to the plaza! Nothing beats smoky Inihaw na Liempo or sizzling Sisig after parking the jeepney. Save me a stool tonight!</p>';
    } else if (who === 'fisherman') {
      this.setHeader('Mang Toto (Fisherman)', 'Silang Riverbank', './assets/portraits/fisherman.png');
      this.bodyEl.innerHTML =
        '<p class="dialogue-text">Watch out for snapping River Crabs along the sandy bank! Their meat sweetens every broth, and the sparkling river boulders hide ore for the Blacksmith.</p>';
    } else if (who === 'child_boy') {
      this.setHeader('Jun-Jun', 'Barrio Kid', './assets/portraits/child_boy.png');
      this.bodyEl.innerHTML =
        '<p class="dialogue-text">Ate/Kuya Chef! Maya and I were playing patintero in the courtyard! Can you cook Crispy Turon tonight? The caramelized saba banana is my favorite merienda!</p>';
    } else if (who === 'child_girl') {
      this.setHeader('Maya', 'Barrio Kid', './assets/portraits/child_girl.png');
      this.bodyEl.innerHTML =
        '<p class="dialogue-text">Hehe, Jun-Jun can never catch me! When we smell Chicken Adobo and Halo-Halo coming from Lola’s karinderya, we race all the way past the plaza!</p>';
    } else if (who === 'student') {
      this.setHeader('Ate Bea', 'Barrio Student', './assets/portraits/student.png');
      this.bodyEl.innerHTML =
        '<p class="dialogue-text">I walk home from school through the Town Plaza every afternoon. Studying is way easier with a warm bowl of Pork Sinigang or creamy Ginataang Kabute!</p>';
    } else if (who === 'neighbor_woman') {
      this.setHeader('Aling Nena', 'Barrio Neighbor', './assets/portraits/barrio_auntie.png');
      this.bodyEl.innerHTML =
        '<p class="dialogue-text">Magandang araw, Chef! Welcome to the Barrio Residences! We planted fresh gumamela and bougainvillea around every yard — drop by our benches anytime to rest.</p>';
    } else if (who === 'neighbor_man') {
      this.setHeader('Mang Cardo', 'Barrio Neighbor', './assets/portraits/mayor.png');
      this.bodyEl.innerHTML =
        '<p class="dialogue-text">Good to see Lola’s kitchen bustling again! Everybody on this street talks about your cooking — bring out Lechon Kawali for the Grand Barrio Fiesta!</p>';
    } else {
      this.setHeader('Food Critic', 'Visiting reviewer', './assets/portraits/critic.png');
      this.bodyEl.innerHTML =
        '<p class="dialogue-text">I appreciate honest Filipino comfort food cooked with steady heat. Upgrade your stove at the Blacksmith for smoother simmering, then serve me during Evening Service.</p>';
    }
  }

  private renderCloudSync(): void {
    const cs = CloudSaveService.getState();
    this.setHeader(
      'Cloud Save & Sync',
      cs.user
        ? `Signed in as ${cs.user.displayName || cs.user.email || 'Chef'}`
        : 'Sync your kitchen progress between phone and desktop',
      getActiveChefPortrait(GameBus.gsm.state.chefAppearance)
    );

    const summaryHtml = cs.cloudSummary
      ? `<p class="ledger-note">Latest cloud save: <strong>${cs.cloudSummary.chefName}</strong> · Day ${cs.cloudSummary.day} · ₱${cs.cloudSummary.pesos}</p>`
      : cs.user
        ? '<p class="ledger-note">No cloud save stored yet. Tap <strong>Save to Cloud</strong> to back up your current game.</p>'
        : '<p class="ledger-note">Sign in with your Google Account to save or load your progress across devices. You can also keep playing anytime without signing in.</p>';

    const statusHtml = cs.lastMessage
      ? `<p class="item-desc" role="status">${cs.lastMessage}</p>`
      : '';

    const fallbackHtml = cs.popupFallbackUrl
      ? `<p class="ledger-note"><a class="btn-secondary btn-compact" href="${cs.popupFallbackUrl}" target="_blank" rel="noopener noreferrer">Open in Browser to Sign In</a></p>`
      : '';

    this.bodyEl.innerHTML = `
      <div class="modal-stack">
        ${summaryHtml}
        ${statusHtml}
        ${fallbackHtml}
        <div class="action-strip">
          ${
            cs.user
              ? `
                <button id="cloud-save-now" type="button" class="btn-primary" ${cs.busy ? 'disabled' : ''}>Save to Cloud</button>
                <button id="cloud-load-now" type="button" class="btn-secondary" ${cs.busy ? 'disabled' : ''}>Load Cloud Save</button>
                <button id="cloud-sign-out" type="button" class="btn-ghost" ${cs.busy ? 'disabled' : ''}>Sign Out</button>
              `
              : `
                <button id="cloud-signin-save" type="button" class="btn-primary" ${cs.busy ? 'disabled' : ''}>Sign in with Google &amp; Save</button>
                <button id="cloud-signin-load" type="button" class="btn-secondary" ${cs.busy ? 'disabled' : ''}>Sign in &amp; Load Save</button>
              `
          }
        </div>
      </div>
    `;

    this.bodyEl.querySelector('#cloud-save-now')?.addEventListener('click', async () => {
      GameBus.audio.play('click');
      await CloudSaveService.saveCurrentGameToCloud();
      if (this.dialog.open) this.renderCloudSync();
    });
    this.bodyEl.querySelector('#cloud-load-now')?.addEventListener('click', async () => {
      GameBus.audio.play('click');
      const ok = await CloudSaveService.loadCloudSave();
      if (ok) {
        this.close();
        GameBus.onEnterWorldRequested?.();
      } else if (this.dialog.open) {
        this.renderCloudSync();
      }
    });
    this.bodyEl.querySelector('#cloud-sign-out')?.addEventListener('click', async () => {
      GameBus.audio.play('click');
      await CloudSaveService.signOut();
      if (this.dialog.open) this.renderCloudSync();
    });
    this.bodyEl.querySelector('#cloud-signin-save')?.addEventListener('click', async () => {
      GameBus.audio.play('click');
      await CloudSaveService.saveCurrentGameToCloud();
      if (this.dialog.open) this.renderCloudSync();
    });
    this.bodyEl.querySelector('#cloud-signin-load')?.addEventListener('click', async () => {
      GameBus.audio.play('click');
      const ok = await CloudSaveService.loadCloudSave();
      if (ok) {
        this.close();
        GameBus.onEnterWorldRequested?.();
      } else if (this.dialog.open) {
        this.renderCloudSync();
      }
    });
  }

  private renderChefCreator(opts?: { mode: 'new_game' | 'edit'; onConfirm?: () => void }): void {
    const mode = opts?.mode ?? 'edit';
    const draft: ChefAppearance = { ...GameBus.gsm.state.chefAppearance };
    if (mode === 'new_game') {
      this.dialog.setAttribute('closedby', 'none');
    }

    const redraw = () => {
      this.setHeader(
        mode === 'new_game' ? 'Customize Your Chef' : 'Chef Wardrobe',
        mode === 'new_game'
          ? 'Pick your look before opening Lola’s karinderya'
          : 'Switch your look anytime — updates live in the world',
        getActiveChefPortrait(draft)
      );

      const styleCards = CHEF_STYLES.map(
        (st) => `
          <button type="button" class="style-card ${draft.style === st.id ? 'is-selected' : ''}" data-style="${st.id}">
            <img src="${resolveUiIcon(st.portrait)}" alt="${st.label}" />
            <span>${st.label}</span>
          </button>
        `
      ).join('');

      const apronSwatches = APRON_PALETTES.map(
        (ap) => `
          <button type="button" class="swatch-btn ${draft.apron === ap.id ? 'is-selected' : ''}" data-apron="${ap.id}">
            <span class="swatch-dot" style="background:${ap.swatch}"></span>
            <span>${ap.label}</span>
          </button>
        `
      ).join('');

      const skinSwatches = SKIN_TONES.map(
        (sk) => `
          <button type="button" class="swatch-btn ${draft.skin === sk.id ? 'is-selected' : ''}" data-skin="${sk.id}">
            <span class="swatch-dot" style="background:${sk.swatch}"></span>
            <span>${sk.label}</span>
          </button>
        `
      ).join('');

      this.bodyEl.innerHTML = `
        <div class="chef-creator">
          <div class="creator-field">
            <label class="creator-label" for="creator-name-input">Chef Name</label>
            <input id="creator-name-input" class="creator-input" type="text" maxlength="18" value="${draft.name.replace(/"/g, '&quot;')}" placeholder="Chef" />
          </div>
          <div class="creator-field">
            <span class="creator-label">Chef Style</span>
            <div class="style-grid">${styleCards}</div>
          </div>
          <div class="creator-field">
            <span class="creator-label">Apron & Accent Color</span>
            <div class="swatch-row">${apronSwatches}</div>
          </div>
          <div class="creator-field">
            <span class="creator-label">Skin Tone</span>
            <div class="swatch-row">${skinSwatches}</div>
          </div>
        </div>
      `;

      const nameInput = this.bodyEl.querySelector('#creator-name-input') as HTMLInputElement;
      nameInput.addEventListener('input', () => {
        draft.name = nameInput.value;
      });
      this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-style]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draft.style = btn.dataset.style as ChefAppearance['style'];
          GameBus.audio.play('click');
          redraw();
        });
      });
      this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-apron]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draft.apron = btn.dataset.apron as ChefAppearance['apron'];
          GameBus.audio.play('click');
          redraw();
        });
      });
      this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-skin]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draft.skin = btn.dataset.skin as ChefAppearance['skin'];
          GameBus.audio.play('click');
          redraw();
        });
      });

      this.footerEl.hidden = false;
      this.footerEl.innerHTML = '';
      if (mode === 'edit') {
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn-ghost';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', () => this.close());
        this.footerEl.appendChild(cancelBtn);
      }
      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'btn-primary';
      confirmBtn.textContent = mode === 'new_game' ? 'Start Cooking!' : 'Save Look';
      confirmBtn.addEventListener('click', () => {
        GameBus.gsm.setChefAppearance({
          name: draft.name,
          style: draft.style,
          apron: draft.apron,
          skin: draft.skin,
        });
        GameBus.audio.play('ding');
        this.close();
        if (opts?.onConfirm) {
          opts.onConfirm();
        } else {
          GameBus.toast(`Chef look saved — ${GameBus.gsm.state.chefAppearance.name}!`);
        }
      });
      this.footerEl.appendChild(confirmBtn);
    };

    redraw();
  }

  private renderSettings(): void {
    this.setHeader(
      'Menu & Save Data',
      `Silang Kitchen · ${GameBus.gsm.state.chefAppearance.name} · Day ${GameBus.gsm.state.day}`,
      getActiveChefPortrait(GameBus.gsm.state.chefAppearance)
    );
    const s = GameBus.gsm.state.settings;
    const cs = CloudSaveService.getState();
    this.bodyEl.innerHTML = `
      <div class="settings-row">
        <span><strong>Chef appearance</strong><br/><span class="item-desc">Change hairstyle, apron color, skin tone, or name.</span></span>
        <button id="set-customize" type="button" class="btn-secondary btn-compact">Customize Chef</button>
      </div>
      <div class="settings-row">
        <span><strong>Cloud Save</strong><br/><span class="item-desc">${cs.user ? `Signed in as ${cs.user.displayName || cs.user.email || 'Chef'}` : 'Sign in with Google to sync your save across phone and desktop.'}</span></span>
        <button id="set-cloud" type="button" class="btn-primary btn-compact">${cs.user ? 'Manage Sync' : 'Sign in with Google'}</button>
      </div>
      <div class="settings-row">
        <span><strong>Sound & music</strong></span>
        <button id="set-mute" type="button" class="btn-secondary btn-compact">${s.muted ? 'Enable audio' : 'Mute audio'}</button>
      </div>
      <div class="settings-row">
        <span><strong>On-screen touch controls</strong><br/><span class="item-desc">Auto-enabled on phones; toggle on desktop to preview mobile layout.</span></span>
        <button id="set-mobile" type="button" class="btn-secondary btn-compact">${s.forceMobileControls ? 'Hide touch pad' : 'Show touch pad'}</button>
      </div>
      <div class="settings-row">
        <span><strong>Auto-Cook mastered dishes</strong><br/><span class="item-desc">Dishes you've earned 3★ on can Auto-Cook (<kbd>F</kbd> or button) at 2★ Satisfactory — cook manually for 3★ Perfect.</span></span>
        <button id="set-autocook" type="button" class="btn-secondary btn-compact">${s.autoCookMastered ? 'Turn off' : 'Turn on'}</button>
      </div>
      <div class="settings-row">
        <span><strong>Save progress</strong></span>
        <div class="action-strip">
          <button id="set-save" type="button" class="btn-success btn-compact">Save now</button>
          <button id="set-export" type="button" class="btn-ghost btn-compact">Export JSON</button>
          <button id="set-import" type="button" class="btn-ghost btn-compact">Import JSON</button>
        </div>
      </div>
      <div class="settings-row">
        <span><strong>Reset game</strong></span>
        <button id="set-reset" type="button" class="btn-danger btn-compact">New fresh save</button>
      </div>
      <p class="ledger-note controls-line">
        Move with <kbd>WASD</kbd> or arrows · Tool or attack <kbd>Space</kbd> / Click (hold to charge) · Interact <kbd>E</kbd> · Dash <kbd>Shift</kbd> · Hotbar <kbd>1–7</kbd> · Seed <kbd>Q</kbd> · Auto-Cook <kbd>F</kbd>
      </p>
    `;
    this.bodyEl.querySelector('#set-customize')!.addEventListener('click', () => {
      GameBus.audio.play('click');
      this.renderChefCreator({ mode: 'edit' });
    });
    this.bodyEl.querySelector('#set-cloud')!.addEventListener('click', () => {
      GameBus.audio.play('click');
      this.renderCloudSync();
    });
    this.bodyEl.querySelector('#set-mute')!.addEventListener('click', () => {
      GameBus.gsm.setMuted(!s.muted);
      GameBus.audio.setMuted(!s.muted);
      this.renderSettings();
    });
    this.bodyEl.querySelector('#set-mobile')!.addEventListener('click', () => {
      GameBus.gsm.setForceMobileControls(!s.forceMobileControls);
      this.renderSettings();
    });
    this.bodyEl.querySelector('#set-autocook')!.addEventListener('click', () => {
      GameBus.gsm.setAutoCookMastered(!s.autoCookMastered);
      GameBus.audio.play('click');
      this.renderSettings();
    });
    this.bodyEl.querySelector('#set-save')!.addEventListener('click', () => {
      GameBus.gsm.saveToStorage();
      void CloudSaveService.syncIfSignedIn();
      GameBus.toast('Progress saved');
    });
    this.bodyEl.querySelector('#set-export')!.addEventListener('click', () => {
      const blob = new Blob([GameBus.gsm.exportSaveJson()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `silang-kitchen-day${GameBus.gsm.state.day}.json`;
      a.click();
      URL.revokeObjectURL(url);
      GameBus.toast('Exported save JSON');
    });
    this.bodyEl.querySelector('#set-import')!.addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (!file) return;
        const ok = GameBus.gsm.importSaveJson(await file.text());
        if (ok) {
          GameBus.toast('Save loaded');
          this.close();
          GameBus.onEnterWorldRequested?.();
        } else {
          GameBus.toast('Invalid save file');
        }
      });
      input.click();
    });
    this.bodyEl.querySelector('#set-reset')!.addEventListener('click', () => {
      GameBus.gsm.resetNewGame();
      GameBus.toast('Started a fresh game');
      this.close();
      GameBus.onEnterWorldRequested?.();
    });
  }

  private renderHelp(): void {
    this.setHeader('How to Play', 'Silang Kitchen — Cozy Filipino Chef RPG', './assets/portraits/grandma.png');
    this.bodyEl.innerHTML = `
      <div class="modal-stack">
        <p class="dialogue-text"><strong>Morning & Afternoon:</strong> Till, plant and water Filipino crops (hold <kbd>Space</kbd> / Use with upgraded Hoe or Can to charge larger areas), then tend Chickens (eggs and meat), Pigs (pork and belly) and Goats (milk). Visit the <strong>Town Plaza</strong> to shop at the Wet Market, read Notice Board quests, or visit the <strong>Blacksmith & Carpenter</strong> to upgrade tools (including Axe, Pickaxe & Fishing Rod) and forge Chef Gear (Hats, Boots & Rings). Equip owned gear in <strong>Bag → Chef Gear</strong>.</p>
        <p class="dialogue-text"><strong>Wilds & Fishing:</strong> Head north to the <strong>Forest Wilds</strong> (wild boars, jungle fowl, tamarind trees, iron scrap, hardwood) or south to the <strong>Riverbank</strong> (river crabs, coconut trees, clams, bamboo, river ore). Stand on the Riverbank pier with the <strong>Fishing Rod</strong> (slot <kbd>6</kbd>) and press <kbd>E</kbd> or <kbd>Space</kbd> to reel in Bangus, Tilapia, and Sugpo. Press <kbd>Shift</kbd> to dash.</p>
        <p class="dialogue-text"><strong>Evening Service:</strong> Interact with Grandma's Eatery door to set your daily menu board. Cook each dish manually on the stove for up to <strong>3★ Perfect</strong> quality, or press <kbd>F</kbd> / <strong>Auto-Cook (2★)</strong> on mastered dishes for quick <strong>2★ Satisfactory</strong> plates.</p>
      </div>
    `;
  }
}
