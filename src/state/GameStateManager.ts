import { FARM_BUILDINGS } from '../data/buildings';
import { computeDerivedGearStats, EQUIPS } from '../data/equips';
import { ITEMS } from '../data/items';
import { OPTIONAL_QUESTS, STORY_STAGES } from '../data/quests';
import { RECIPES, RECIPE_ORDER } from '../data/recipes';
import {
  getMaxWaterCapacity,
  getNextUpgradeForTrack,
  getStoveBonus,
} from '../data/upgrades';
import { ZONES } from '../data/zones';
import type {
  AnimalSpecies,
  ChefAppearance,
  CropPlotState,
  DerivedGearStats,
  EquipId,
  EquippedGearState,
  FarmBuildingKind,
  ItemId,
  LivestockAnimal,
  NightlyLedger,
  PlacedBuilding,
  RecipeId,
  SaveState,
  ServiceDishRecord,
  ToolSlot,
  UpgradeTrack,
  ZoneId,
} from '../types/game';

const STORAGE_KEY = 'silang_kitchen_save_v1';
const SAVE_VERSION = 1;
const BASE_MAX_STAMINA = 100;
const BASE_MAX_HP = 100;

export type StateListener = (state: SaveState) => void;

const ANIMAL_NAMES: Record<AnimalSpecies, string[]> = {
  chicken: ['Putti', 'Kukuruk', 'Sisiw', 'Pipi', 'Bituin', 'Tala'],
  pig: ['Tababy', 'Chicharon', 'Babi', 'Porky', 'Rosita', 'Oinkie'],
  goat: ['Bebe', 'Kambing', 'Cloud', 'Gatas', 'Milo', 'Suka'],
};

export function createInitialPlots(): CropPlotState[] {
  const bounds = ZONES.farm.farmBounds!;
  const plots: CropPlotState[] = [];
  for (let dy = 0; dy < bounds.h; dy++) {
    for (let dx = 0; dx < bounds.w; dx++) {
      const tx = bounds.x + dx;
      const ty = bounds.y + dy;
      // Pre-till 4 starter spots with 2 sprouting garlic crops so farm looks alive on Day 1!
      const isSprout = dy === 0 && (dx === 0 || dx === 1);
      const isTilled = dy === 0 && dx < 4;
      plots.push({
        tx,
        ty,
        tilled: isTilled,
        watered: isSprout,
        seedId: isSprout ? 'seed_garlic' : null,
        cropId: isSprout ? 'garlic' : null,
        growthDays: isSprout ? 1 : 0,
        ready: isSprout, // Ready to harvest right away for gratifying Day 1 tutorial!
      });
    }
  }
  return plots;
}

export function createInitialState(): SaveState {
  const quests: SaveState['quests'] = {};
  for (const q of OPTIONAL_QUESTS) {
    quests[q.id] = { id: q.id, status: 'available', progress: 0 };
  }

  return {
    version: SAVE_VERSION,
    day: 1,
    phase: 'morning',
    weather: 'sunny',
    zone: 'farm',
    pesos: 220,
    reputation: 0,
    reputationLevel: 1,
    stamina: 100,
    maxStamina: 100,
    hp: 100,
    maxHp: 100,
    waterLevel: 12,
    maxWaterLevel: 12,
    equippedSlot: 'hoe',
    selectedSeed: 'seed_garlic',
    upgrades: {
      hoe: 1,
      watering_can: 1,
      axe: 1,
      pickaxe: 1,
      weapon: 1,
      fishing_rod: 1,
      stove: 1,
      eatery_coop: 1,
    },
    inventory: {
      seed_garlic: 4,
      seed_water_spinach: 4,
      seed_chili: 2,
      garlic: 3,
      chicken_meat: 3,
      soy_sauce: 3,
      vinegar: 3,
      animal_feed: 5,
      iron_scrap: 2,
      hardwood: 3,
      bamboo: 4,
    },
    plots: createInitialPlots(),
    animals: [],
    storyStage: 1,
    seenStoryIntros: [],
    unlockedRecipes: ['chicken_adobo', 'turon', 'ginataang_kabute'],
    masteredRecipes: [],
    activeMenu: ['chicken_adobo'],
    quests,
    stats: {
      totalServed: 0,
      totalEarned: 0,
      totalHunted: 0,
      boarsHunted: 0,
      fowlHunted: 0,
      crabsHunted: 0,
      criticServedTwoStar: false,
      mayorFiestaServed: false,
      fiestaSatisfactionReached: false,
      bestFiestaSatisfaction: 0,
      hasUpgradedAnything: false,
      totalHarvested: 0,
    },
    settings: {
      muted: false,
      forceMobileControls: false,
      autoCookMastered: true,
    },
    chefAppearance: {
      name: 'Chef',
      style: 'classic',
      apron: 'default',
      skin: 'warm',
    },
    lastLedger: null,
    foragedToday: [],
    scavengedToday: [],
    treeRegrowDays: {},
    bananaRegrowDays: {},
    tamarindRegrowDays: {},
    coconutRegrowDays: {},
    dailyBoardSeed: 1,
    animalCounter: 0,
    hasGoldenSkillet: false,
    buildings: [],
    buildingCounter: 0,
    ownedEquips: ['hat_toque', 'boots_tsinelas'],
    equippedGear: {
      hat: 'hat_toque',
      boots: 'boots_tsinelas',
      ring1: null,
      ring2: null,
    },
  };
}

export class GameStateManager {
  public state: SaveState;
  private listeners: Set<StateListener> = new Set();
  private useStorage: boolean;

  constructor(initialState?: SaveState, useStorage = true) {
    this.useStorage = useStorage;
    this.state = initialState ? structuredClone(initialState) : createInitialState();
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public emit(): void {
    for (const fn of this.listeners) {
      fn(this.state);
    }
  }

  public resetNewGame(): void {
    this.state = createInitialState();
    this.saveToStorage();
    this.emit();
  }

  public hasSavedGame(): boolean {
    if (!this.useStorage || typeof window === 'undefined') return false;
    try {
      return Boolean(window.localStorage.getItem(STORAGE_KEY));
    } catch {
      return false;
    }
  }

  public saveToStorage(): boolean {
    if (!this.useStorage || typeof window === 'undefined') return false;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      return true;
    } catch {
      return false;
    }
  }

  public loadFromStorage(): boolean {
    if (!this.useStorage || typeof window === 'undefined') return false;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      return this.importSaveJson(raw);
    } catch {
      return false;
    }
  }

  public exportSaveJson(): string {
    return JSON.stringify(this.state, null, 2);
  }

  public importSaveJson(raw: string): boolean {
    try {
      const parsed = JSON.parse(raw) as SaveState;
      if (!parsed || typeof parsed.day !== 'number' || typeof parsed.inventory !== 'object') {
        return false;
      }
      const base = createInitialState();
      const fb = ZONES.farm.farmBounds!;
      const validPlots =
        Array.isArray(parsed.plots) &&
        parsed.plots.length > 0 &&
        parsed.plots.every(
          (p) => p.tx >= fb.x && p.tx < fb.x + fb.w && p.ty >= fb.y && p.ty < fb.y + fb.h
        );
      const unlocked = Array.isArray(parsed.unlockedRecipes)
        ? [...parsed.unlockedRecipes]
        : [...base.unlockedRecipes];
      if (!unlocked.includes('turon')) unlocked.push('turon');
      if (!unlocked.includes('ginataang_kabute')) unlocked.push('ginataang_kabute');
      this.state = {
        ...base,
        ...parsed,
        chefAppearance: parsed.chefAppearance
          ? { ...base.chefAppearance, ...parsed.chefAppearance }
          : { ...base.chefAppearance },
        plots: validPlots ? parsed.plots : createInitialPlots(),
        buildings: Array.isArray(parsed.buildings) ? parsed.buildings : [],
        buildingCounter: typeof parsed.buildingCounter === 'number' ? parsed.buildingCounter : 0,
        unlockedRecipes: RECIPE_ORDER.filter((id) => unlocked.includes(id)),
        masteredRecipes: Array.isArray(parsed.masteredRecipes) ? parsed.masteredRecipes : [],
        treeRegrowDays:
          parsed.treeRegrowDays && typeof parsed.treeRegrowDays === 'object'
            ? { ...parsed.treeRegrowDays }
            : {},
        bananaRegrowDays:
          parsed.bananaRegrowDays && typeof parsed.bananaRegrowDays === 'object'
            ? { ...parsed.bananaRegrowDays }
            : {},
        tamarindRegrowDays:
          parsed.tamarindRegrowDays && typeof parsed.tamarindRegrowDays === 'object'
            ? { ...parsed.tamarindRegrowDays }
            : {},
        coconutRegrowDays:
          parsed.coconutRegrowDays && typeof parsed.coconutRegrowDays === 'object'
            ? { ...parsed.coconutRegrowDays }
            : {},
        upgrades: { ...base.upgrades, ...(parsed.upgrades ?? {}) },
        stats: { ...base.stats, ...(parsed.stats ?? {}) },
        settings: { ...base.settings, ...(parsed.settings ?? {}) },
        quests: { ...base.quests, ...(parsed.quests ?? {}) },
        ownedEquips: Array.from(
          new Set([
            ...base.ownedEquips,
            ...(Array.isArray(parsed.ownedEquips)
              ? parsed.ownedEquips.filter((id): id is EquipId => Boolean(EQUIPS[id as EquipId]))
              : []),
          ])
        ),
        equippedGear: parsed.equippedGear
          ? { ...base.equippedGear, ...parsed.equippedGear }
          : { ...base.equippedGear },
      };
      this.syncDerivedVitals(false);
      this.emit();
      return true;
    } catch {
      return false;
    }
  }

  // --- Inventory & Resources ---
  public getItemCount(itemId: ItemId): number {
    return this.state.inventory[itemId] ?? 0;
  }

  public addItem(itemId: ItemId, qty = 1): void {
    if (qty <= 0) return;
    this.state.inventory[itemId] = this.getItemCount(itemId) + qty;
    this.syncDeliveryQuestProgress();
    this.emit();
  }

  public removeItem(itemId: ItemId, qty = 1): boolean {
    const have = this.getItemCount(itemId);
    if (qty <= 0) return true;
    if (have < qty) return false;
    const next = have - qty;
    if (next <= 0) {
      delete this.state.inventory[itemId];
    } else {
      this.state.inventory[itemId] = next;
    }
    this.syncDeliveryQuestProgress();
    this.emit();
    return true;
  }

  public addPesos(amount: number): void {
    this.state.pesos = Math.max(0, this.state.pesos + Math.round(amount));
    if (amount > 0) {
      this.state.stats.totalEarned += Math.round(amount);
    }
    this.emit();
  }

  public spendStamina(cost: number): boolean {
    let effective = cost;
    if (this.state.weather === 'sunny' && cost > 0) {
      const savePct = this.getDerivedGearStats().sunnyStaminaSavePct;
      if (savePct > 0) {
        effective = Math.max(1, Math.round(cost * (1 - savePct / 100)));
      }
    }
    if (this.state.stamina < effective) return false;
    this.state.stamina = Math.max(0, this.state.stamina - effective);
    this.emit();
    return true;
  }

  public damagePlayer(amount: number): boolean {
    const def = this.getDerivedGearStats().defense;
    const mitigated = def > 0 ? Math.max(1, amount - Math.round(def * 0.75)) : amount;
    this.state.hp = Math.max(0, this.state.hp - mitigated);
    this.emit();
    return this.state.hp <= 0;
  }

  public getDerivedGearStats(): DerivedGearStats {
    return computeDerivedGearStats(this.state.equippedGear);
  }

  public syncDerivedVitals(healDelta = false): void {
    const stats = this.getDerivedGearStats();
    const prevMaxSta = this.state.maxStamina;
    const prevMaxHp = this.state.maxHp;
    const nextMaxSta = BASE_MAX_STAMINA + stats.maxStaminaBonus;
    const nextMaxHp = BASE_MAX_HP + stats.maxHpBonus;
    this.state.maxStamina = nextMaxSta;
    this.state.maxHp = nextMaxHp;
    if (healDelta && nextMaxSta > prevMaxSta) {
      this.state.stamina += nextMaxSta - prevMaxSta;
    }
    if (healDelta && nextMaxHp > prevMaxHp) {
      this.state.hp += nextMaxHp - prevMaxHp;
    }
    this.state.stamina = Math.min(this.state.stamina, this.state.maxStamina);
    this.state.hp = Math.min(this.state.hp, this.state.maxHp);
  }

  public canAffordEquip(
    equipId: EquipId,
    mode: 'forge' | 'buyout'
  ): { ok: boolean; reason?: string } {
    const def = EQUIPS[equipId];
    if (!def) return { ok: false, reason: 'Unknown gear.' };
    if (this.state.ownedEquips.includes(equipId)) {
      return { ok: false, reason: 'Already owned!' };
    }
    if (mode === 'buyout') {
      if (this.state.pesos < def.buyoutCost) {
        return { ok: false, reason: `Need ₱${def.buyoutCost}.` };
      }
      return { ok: true };
    }
    if (this.state.pesos < def.forgeCost.pesos) {
      return { ok: false, reason: `Need ₱${def.forgeCost.pesos} forging fee.` };
    }
    for (const [matId, needed] of Object.entries(def.forgeCost.materials) as Array<[ItemId, number]>) {
      if (this.getItemCount(matId) < needed) {
        return { ok: false, reason: `Missing ${ITEMS[matId].name}.` };
      }
    }
    return { ok: true };
  }

  public purchaseEquip(
    equipId: EquipId,
    mode: 'forge' | 'buyout'
  ): { ok: boolean; message: string } {
    const def = EQUIPS[equipId];
    const check = this.canAffordEquip(equipId, mode);
    if (!check.ok) return { ok: false, message: check.reason ?? 'Cannot afford gear.' };

    if (mode === 'buyout') {
      this.state.pesos -= def.buyoutCost;
    } else {
      this.state.pesos -= def.forgeCost.pesos;
      for (const [matId, needed] of Object.entries(def.forgeCost.materials) as Array<[ItemId, number]>) {
        this.removeItem(matId, needed);
      }
    }

    this.state.ownedEquips.push(equipId);
    this.state.stats.hasUpgradedAnything = true;

    // Auto-equip only into an empty slot so existing loadouts are respected
    let autoNote = 'Equip it in Chef Gear.';
    if (def.slot === 'ring') {
      if (!this.state.equippedGear.ring1) {
        this.state.equippedGear.ring1 = equipId;
        autoNote = 'Equipped in Ring 1!';
      } else if (!this.state.equippedGear.ring2) {
        this.state.equippedGear.ring2 = equipId;
        autoNote = 'Equipped in Ring 2!';
      }
    }
    this.syncDerivedVitals(true);
    this.evaluateStoryProgress();
    this.saveToStorage();
    this.emit();
    const verb = mode === 'forge' ? 'Forged' : 'Bought';
    return { ok: true, message: `${verb} ${def.name}! ${autoNote}` };
  }

  public equipGear(
    equipId: EquipId,
    targetSlot?: keyof EquippedGearState
  ): { ok: boolean; message: string } {
    const def = EQUIPS[equipId];
    if (!def) return { ok: false, message: 'Unknown gear.' };
    if (!this.state.ownedEquips.includes(equipId)) {
      return { ok: false, message: 'Forge or buy this item at the Blacksmith first.' };
    }

    if (def.slot === 'hat') {
      this.state.equippedGear.hat = equipId;
    } else if (def.slot === 'boots') {
      this.state.equippedGear.boots = equipId;
    } else {
      const slot: 'ring1' | 'ring2' =
        targetSlot === 'ring1' || targetSlot === 'ring2'
          ? targetSlot
          : this.state.equippedGear.ring1 === equipId
            ? 'ring1'
            : this.state.equippedGear.ring2 === equipId
              ? 'ring2'
              : !this.state.equippedGear.ring1
                ? 'ring1'
                : !this.state.equippedGear.ring2
                  ? 'ring2'
                  : 'ring1';
      const other: 'ring1' | 'ring2' = slot === 'ring1' ? 'ring2' : 'ring1';
      if (this.state.equippedGear[other] === equipId) {
        this.state.equippedGear[other] = this.state.equippedGear[slot];
      }
      this.state.equippedGear[slot] = equipId;
    }

    this.syncDerivedVitals(true);
    this.saveToStorage();
    this.emit();
    return { ok: true, message: `Equipped ${def.name}.` };
  }

  public unequipGear(slot: keyof EquippedGearState): void {
    this.state.equippedGear[slot] = null;
    this.syncDerivedVitals(false);
    this.saveToStorage();
    this.emit();
  }

  public addReputation(amount: number): boolean {
    this.state.reputation += amount;
    const prevLevel = this.state.reputationLevel;
    // Lv.1 -> 0..59, Lv.2 -> 60..149, Lv.3 -> 150..279, Lv.4 -> 280+
    if (this.state.reputation >= 280) this.state.reputationLevel = 4;
    else if (this.state.reputation >= 150) this.state.reputationLevel = 3;
    else if (this.state.reputation >= 60) this.state.reputationLevel = 2;
    else this.state.reputationLevel = 1;

    // Unlock Sizzling Sisig at Reputation Lv. 2
    let unlockedNew = false;
    if (this.state.reputationLevel >= 2 && !this.state.unlockedRecipes.includes('sizzling_sisig')) {
      this.state.unlockedRecipes.push('sizzling_sisig');
      if (!this.state.activeMenu.includes('sizzling_sisig')) {
        this.state.activeMenu.push('sizzling_sisig');
      }
      unlockedNew = true;
    }

    this.emit();
    return this.state.reputationLevel > prevLevel || unlockedNew;
  }

  public setZone(zone: ZoneId): void {
    this.state.zone = zone;
    this.emit();
  }

  public setEquippedSlot(slot: ToolSlot): void {
    this.state.equippedSlot = slot;
    this.emit();
  }

  public cycleSeed(): ItemId {
    const ownedSeeds = (Object.keys(this.state.inventory) as ItemId[]).filter(
      (id) => ITEMS[id]?.category === 'seed' && this.getItemCount(id) > 0
    );
    if (ownedSeeds.length === 0) return this.state.selectedSeed;
    const idx = ownedSeeds.indexOf(this.state.selectedSeed);
    this.state.selectedSeed = ownedSeeds[(idx + 1) % ownedSeeds.length];
    this.state.equippedSlot = 'seed';
    this.emit();
    return this.state.selectedSeed;
  }

  public cycleToAvailableSeed(): ItemId | null {
    if (ITEMS[this.state.selectedSeed]?.category === 'seed' && this.getItemCount(this.state.selectedSeed) > 0) {
      return this.state.selectedSeed;
    }
    const ownedSeeds = (Object.keys(this.state.inventory) as ItemId[]).filter(
      (id) => ITEMS[id]?.category === 'seed' && this.getItemCount(id) > 0
    );
    if (ownedSeeds.length === 0) return null;
    this.state.selectedSeed = ownedSeeds[0];
    this.emit();
    return this.state.selectedSeed;
  }

  // --- Farming ---
  public getPlot(tx: number, ty: number): CropPlotState | undefined {
    return this.state.plots.find((p) => p.tx === tx && p.ty === ty);
  }

  public getHoeStaminaCost(): number {
    const tier = this.state.upgrades.hoe;
    return tier === 1 ? 5 : tier === 2 ? 4 : 3;
  }

  public getHoeArea(
    tx: number,
    ty: number,
    dirX: number,
    dirY: number,
    chargeLevel?: 1 | 2 | 3
  ): Array<{ tx: number; ty: number }> {
    const tier = this.state.upgrades.hoe;
    const effective = chargeLevel !== undefined ? Math.min(tier, chargeLevel) : tier;
    const cells: Array<{ tx: number; ty: number }> = [{ tx, ty }];
    const stepX = Math.abs(dirX) >= Math.abs(dirY) ? Math.sign(dirX || 1) : 0;
    const stepY = Math.abs(dirY) > Math.abs(dirX) ? Math.sign(dirY) : 0;
    const extraCount =
      chargeLevel !== undefined
        ? effective === 1
          ? 0
          : effective === 2
            ? 2
            : 4
        : tier === 1
          ? 0
          : tier === 2
            ? 1
            : 2;
    for (let i = 1; i <= extraCount; i++) {
      cells.push({ tx: tx + stepX * i, ty: ty + stepY * i });
    }
    return cells;
  }

  public getWaterArea(
    tx: number,
    ty: number,
    dirX: number,
    dirY: number,
    chargeLevel?: 1 | 2 | 3
  ): Array<{ tx: number; ty: number }> {
    const tier = this.state.upgrades.watering_can;
    const effective = chargeLevel !== undefined ? Math.min(tier, chargeLevel) : tier;
    if (effective === 1) return [{ tx, ty }];
    if (effective === 2) {
      const horiz = Math.abs(dirX) >= Math.abs(dirY);
      return horiz
        ? [{ tx: tx - 1, ty }, { tx, ty }, { tx: tx + 1, ty }]
        : [{ tx, ty: ty - 1 }, { tx, ty }, { tx, ty: ty + 1 }];
    }
    const cells: Array<{ tx: number; ty: number }> = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        cells.push({ tx: tx + dx, ty: ty + dy });
      }
    }
    return cells;
  }

  public tillTiles(
    tx: number,
    ty: number,
    dirX = 1,
    dirY = 0,
    chargeLevel?: 1 | 2 | 3
  ): { ok: boolean; count: number; message: string } {
    const targets = this.getHoeArea(tx, ty, dirX, dirY, chargeLevel)
      .map((c) => this.getPlot(c.tx, c.ty))
      .filter((p): p is CropPlotState => Boolean(p && !p.tilled && !p.seedId));
    if (targets.length === 0) return { ok: false, count: 0, message: 'No untilled farm soil there.' };

    const cost = this.getHoeStaminaCost() + (chargeLevel === 3 ? 2 : chargeLevel === 2 ? 1 : 0);
    if (!this.spendStamina(cost)) return { ok: false, count: 0, message: 'Too tired! Sleep or eat at home.' };

    for (const p of targets) {
      p.tilled = true;
      p.watered = this.state.weather === 'rainy';
    }
    this.emit();
    return { ok: true, count: targets.length, message: `Tilled ${targets.length} tile(s).` };
  }

  public plantSeed(tx: number, ty: number, seedId?: ItemId): { ok: boolean; message: string } {
    const plot = this.getPlot(tx, ty);
    if (!plot) return { ok: false, message: 'Plant inside the farm patch.' };
    if (!plot.tilled) return { ok: false, message: 'Till the soil with the Hoe first.' };
    if (plot.seedId) return { ok: false, message: 'A crop is already planted here.' };

    const id = seedId ?? this.state.selectedSeed;
    const def = ITEMS[id];
    if (!def || def.category !== 'seed' || !def.cropId) {
      return { ok: false, message: 'Select a valid seed packet.' };
    }
    if (!this.removeItem(id, 1)) {
      return { ok: false, message: `Out of ${def.name}. Visit the Wet Market!` };
    }

    plot.seedId = id;
    plot.cropId = def.cropId;
    plot.growthDays = 0;
    plot.ready = false;
    if (this.state.weather === 'rainy') {
      plot.watered = true;
    }
    this.emit();
    return { ok: true, message: `Planted ${ITEMS[def.cropId].name}.` };
  }

  public waterTiles(
    tx: number,
    ty: number,
    dirX = 1,
    dirY = 0,
    chargeLevel?: 1 | 2 | 3
  ): { ok: boolean; count: number; message: string } {
    const targets = this.getWaterArea(tx, ty, dirX, dirY, chargeLevel)
      .map((c) => this.getPlot(c.tx, c.ty))
      .filter((p): p is CropPlotState => Boolean(p && p.tilled && !p.watered));
    if (targets.length === 0) return { ok: false, count: 0, message: 'No dry tilled soil in range.' };
    if (this.state.waterLevel <= 0) return { ok: false, count: 0, message: 'Watering can empty! Refill at the Farm Well.' };

    const cost = 3 + (chargeLevel === 3 ? 2 : chargeLevel === 2 ? 1 : 0);
    if (!this.spendStamina(cost)) return { ok: false, count: 0, message: 'Too tired to water.' };

    let wateredCount = 0;
    for (const p of targets) {
      if (this.state.waterLevel <= 0) break;
      p.watered = true;
      this.state.waterLevel -= 1;
      wateredCount += 1;
    }
    this.emit();
    return { ok: true, count: wateredCount, message: `Watered ${wateredCount} tile(s).` };
  }

  public refillWateringCan(): void {
    this.state.maxWaterLevel = getMaxWaterCapacity(this.state.upgrades.watering_can);
    this.state.waterLevel = this.state.maxWaterLevel;
    this.emit();
  }

  public harvestPlot(tx: number, ty: number): { ok: boolean; cropId?: ItemId; qty?: number; message: string } {
    const plot = this.getPlot(tx, ty);
    if (!plot || !plot.ready || !plot.cropId || !plot.seedId) {
      return { ok: false, message: 'Nothing ready to harvest.' };
    }
    const cropId = plot.cropId;
    const seedDef = ITEMS[plot.seedId];
    const bonusChance = this.getDerivedGearStats().bonusHarvestChance;
    const qty = bonusChance > 0 && Math.random() < bonusChance ? 2 : 1;
    this.addItem(cropId, qty);
    this.state.stats.totalHarvested += qty;

    if (seedDef?.regrowDays && seedDef.growDays) {
      // Calamansi regrows every 2 days!
      plot.ready = false;
      plot.growthDays = Math.max(0, seedDef.growDays - seedDef.regrowDays);
      plot.watered = this.state.weather === 'rainy';
    } else {
      plot.seedId = null;
      plot.cropId = null;
      plot.growthDays = 0;
      plot.ready = false;
      plot.watered = false;
    }
    this.emit();
    return {
      ok: true,
      cropId,
      qty,
      message: qty > 1 ? `Harvested ${qty}× ${ITEMS[cropId].name}! (Bonus)` : `Harvested ${ITEMS[cropId].name}!`,
    };
  }

  // --- Farm Building Construction (Stardew-style Buy & Build) ---
  public getBuildingCount(kind: FarmBuildingKind): number {
    return this.state.buildings.filter((b) => b.kind === kind).length;
  }

  public hasPrepShed(): boolean {
    return this.getBuildingCount('prep_shed') > 0;
  }

  public canAffordBuilding(
    kind: FarmBuildingKind,
    mode: 'build' | 'buyout'
  ): { ok: boolean; reason?: string } {
    const def = FARM_BUILDINGS[kind];
    if (this.getBuildingCount(kind) >= def.maxCount) {
      return { ok: false, reason: `Maximum ${def.name} count reached (${def.maxCount}).` };
    }
    if (mode === 'buyout') {
      if (this.state.pesos < def.buyoutCost) {
        return { ok: false, reason: `Need ₱${def.buyoutCost}.` };
      }
      return { ok: true };
    }
    if (this.state.pesos < def.buildCost.pesos) {
      return { ok: false, reason: `Need ₱${def.buildCost.pesos} construction fee.` };
    }
    for (const [matId, needed] of Object.entries(def.buildCost.materials) as Array<[ItemId, number]>) {
      if (this.getItemCount(matId) < needed) {
        return { ok: false, reason: `Missing ${ITEMS[matId].name} (${this.getItemCount(matId)}/${needed}).` };
      }
    }
    return { ok: true };
  }

  public canPlaceBuildingAt(
    kind: FarmBuildingKind,
    tx: number,
    ty: number
  ): { ok: boolean; reason?: string } {
    const def = FARM_BUILDINGS[kind];
    const x1 = tx + def.tileW;
    const y1 = ty + def.tileH;

    // Must fit completely inside at least one designated buildable meadow rectangle
    const buildZones = ZONES.farm.buildableBounds ?? [];
    const insideMeadow = buildZones.some(
      (z) => tx >= z.x && ty >= z.y && x1 <= z.x + z.w && y1 <= z.y + z.h
    );
    if (!insideMeadow) {
      return { ok: false, reason: 'Place inside the open grassy meadow.' };
    }

    const overlaps = (ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number) =>
      ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

    // Reject overlap with garden plot
    const fb = ZONES.farm.farmBounds;
    if (fb && overlaps(tx, ty, def.tileW, def.tileH, fb.x, fb.y, fb.w, fb.h)) {
      return { ok: false, reason: 'Cannot build over your crop garden.' };
    }

    // Reject overlap with any base map solid
    for (const s of ZONES.farm.solids) {
      if (overlaps(tx, ty, def.tileW, def.tileH, s.x, s.y, s.w, s.h)) {
        return { ok: false, reason: 'Blocked by existing structure or trees.' };
      }
    }

    // Reject overlap with existing placed buildings (with 1-tile breathing margin)
    for (const b of this.state.buildings) {
      const bdef = FARM_BUILDINGS[b.kind];
      if (overlaps(tx, ty, def.tileW, def.tileH, b.tx - 1, b.ty - 1, bdef.tileW + 2, bdef.tileH + 2)) {
        return { ok: false, reason: 'Leave 1 tile of space around other buildings.' };
      }
    }

    return { ok: true };
  }

  public constructBuilding(
    kind: FarmBuildingKind,
    mode: 'build' | 'buyout',
    tx: number,
    ty: number
  ): { ok: boolean; message: string; building?: PlacedBuilding } {
    const def = FARM_BUILDINGS[kind];
    const afford = this.canAffordBuilding(kind, mode);
    if (!afford.ok) return { ok: false, message: afford.reason ?? 'Cannot afford building.' };
    const place = this.canPlaceBuildingAt(kind, tx, ty);
    if (!place.ok) return { ok: false, message: place.reason ?? 'Cannot place here.' };

    if (mode === 'buyout') {
      this.state.pesos -= def.buyoutCost;
    } else {
      this.state.pesos -= def.buildCost.pesos;
      for (const [matId, needed] of Object.entries(def.buildCost.materials) as Array<[ItemId, number]>) {
        this.removeItem(matId, needed);
      }
    }

    this.state.buildingCounter += 1;
    const building: PlacedBuilding = {
      id: `bldg_${this.state.buildingCounter}`,
      kind,
      tx,
      ty,
    };
    this.state.buildings.push(building);
    this.state.stats.hasUpgradedAnything = true;
    this.evaluateStoryProgress();
    this.saveToStorage();
    this.emit();
    return { ok: true, message: `Built ${def.name}!`, building };
  }

  // --- Livestock Ranching (Produce + Meat, gated by placed Coop / Barn) ---
  public getSpeciesCapacity(species: AnimalSpecies): number {
    if (species === 'chicken') {
      const coops = this.getBuildingCount('coop');
      return coops > 0 ? coops * 4 + (this.state.upgrades.eatery_coop - 1) * 2 : 0;
    }
    const barns = this.getBuildingCount('barn');
    return barns > 0 ? barns * 4 + (this.state.upgrades.eatery_coop - 1) * 2 : 0;
  }

  public getSpeciesCount(species: AnimalSpecies): number {
    if (species === 'chicken') {
      return this.state.animals.filter((a) => a.species === 'chicken').length;
    }
    return this.state.animals.filter((a) => a.species === 'pig' || a.species === 'goat').length;
  }

  public getMaxAnimals(): number {
    return this.getSpeciesCapacity('chicken') + this.getSpeciesCapacity('pig');
  }

  public buyAnimal(species: AnimalSpecies, price: number): { ok: boolean; message: string; animal?: LivestockAnimal } {
    const cap = this.getSpeciesCapacity(species);
    if (cap === 0) {
      return {
        ok: false,
        message:
          species === 'chicken'
            ? 'Build a Chicken Coop at the Town Blacksmith first!'
            : 'Build a Pig & Goat Barn at the Town Blacksmith first!',
      };
    }
    if (this.getSpeciesCount(species) >= cap) {
      return {
        ok: false,
        message:
          species === 'chicken'
            ? 'Chicken Coop is full! Build another Coop or upgrade Dining & Coop.'
            : 'Pig & Goat Barn is full! Build another Barn or upgrade Dining & Coop.',
      };
    }
    if (this.state.pesos < price) {
      return { ok: false, message: 'Not enough Pesos.' };
    }

    const housingKind: FarmBuildingKind = species === 'chicken' ? 'coop' : 'barn';
    const homes = this.state.buildings.filter((b) => b.kind === housingKind);
    const home = homes[this.getSpeciesCount(species) % homes.length];
    const hDef = FARM_BUILDINGS[housingKind];

    this.state.pesos -= price;
    this.state.animalCounter += 1;
    const pool = ANIMAL_NAMES[species];
    const name = pool[(this.state.animalCounter - 1) % pool.length];
    const offsetX = ((this.state.animalCounter % 3) - 1) * 18;
    const animal: LivestockAnimal = {
      id: `animal_${this.state.animalCounter}`,
      species,
      name,
      ageDays: 0,
      fedToday: false,
      produceReady: false,
      happiness: 75,
      homeBuildingId: home?.id,
      x: home ? (home.tx + hDef.tileW / 2) * 16 + offsetX : 34 * 16,
      y: home ? (home.ty + hDef.tileH + 1) * 16 : 12 * 16,
    };
    this.state.animals.push(animal);
    this.emit();
    return { ok: true, message: `${name} the ${species} joined your farm!`, animal };
  }

  public feedAnimal(animalId: string): { ok: boolean; message: string } {
    const animal = this.state.animals.find((a) => a.id === animalId);
    if (!animal) return { ok: false, message: 'Animal not found.' };
    if (animal.fedToday) return { ok: false, message: `${animal.name} is already fed today.` };
    if (!this.removeItem('animal_feed', 1)) {
      return { ok: false, message: 'No Animal Feed left! Buy some at the Wet Market.' };
    }
    animal.fedToday = true;
    animal.happiness = Math.min(100, animal.happiness + 12);
    this.emit();
    return { ok: true, message: `Fed ${animal.name}! Happy and healthy.` };
  }

  public collectAnimalProduce(animalId: string): { ok: boolean; message: string } {
    const animal = this.state.animals.find((a) => a.id === animalId);
    if (!animal) return { ok: false, message: 'Animal not found.' };
    if (!animal.produceReady) return { ok: false, message: `${animal.name} has no produce ready yet.` };

    if (animal.species === 'chicken') {
      this.addItem('egg', 1);
      animal.produceReady = false;
      this.emit();
      return { ok: true, message: `Collected Fresh Egg from ${animal.name}!` };
    }
    if (animal.species === 'goat') {
      this.addItem('milk', 1);
      animal.produceReady = false;
      this.emit();
      return { ok: true, message: `Collected Fresh Milk from ${animal.name}!` };
    }
    return { ok: false, message: 'Pigs are raised for farm-fresh Pork & Pork Belly.' };
  }

  public canHarvestAnimalMeat(animal: LivestockAnimal): boolean {
    if (animal.species === 'chicken') return animal.ageDays >= 2;
    if (animal.species === 'pig') return animal.ageDays >= 3;
    return false;
  }

  public harvestAnimalMeat(animalId: string): { ok: boolean; message: string } {
    const idx = this.state.animals.findIndex((a) => a.id === animalId);
    if (idx === -1) return { ok: false, message: 'Animal not found.' };
    const animal = this.state.animals[idx];
    if (!this.canHarvestAnimalMeat(animal)) {
      const need = animal.species === 'pig' ? 3 : 2;
      return {
        ok: false,
        message: `${animal.name} needs to mature (${animal.ageDays}/${need} days fed).`,
      };
    }

    this.state.animals.splice(idx, 1);
    if (animal.species === 'chicken') {
      this.addItem('chicken_meat', 2);
      this.emit();
      return { ok: true, message: `Harvested 2× Chicken Meat from ${animal.name}.` };
    }
    this.addItem('pork', 2);
    this.addItem('pork_belly', 1);
    this.emit();
    return { ok: true, message: `Harvested 2× Pork + 1× Pork Belly from ${animal.name}!` };
  }

  // --- Wet Market ---
  public buyItem(itemId: ItemId, qty = 1): { ok: boolean; message: string } {
    const def = ITEMS[itemId];
    if (!def || def.buyPrice <= 0) return { ok: false, message: 'Not for sale.' };
    const total = def.buyPrice * qty;
    if (this.state.pesos < total) return { ok: false, message: `Need ₱${total}.` };
    this.state.pesos -= total;
    this.addItem(itemId, qty);
    return { ok: true, message: `Bought ${qty}× ${def.name} for ₱${total}.` };
  }

  public sellItem(itemId: ItemId, qty = 1): { ok: boolean; message: string } {
    const def = ITEMS[itemId];
    if (!def) return { ok: false, message: 'Invalid item.' };
    if (!this.removeItem(itemId, qty)) return { ok: false, message: 'Not enough in bag.' };
    const total = def.sellPrice * qty;
    this.addPesos(total);
    return { ok: true, message: `Sold ${qty}× ${def.name} for ₱${total}.` };
  }

  // --- Town Blacksmith Dual-Pricing ---
  public canAffordUpgrade(
    track: UpgradeTrack,
    mode: 'forge' | 'buyout'
  ): { ok: boolean; reason?: string } {
    const step = getNextUpgradeForTrack(track, this.state.upgrades[track]);
    if (!step) return { ok: false, reason: 'Already at max tier.' };
    if (mode === 'buyout') {
      if (this.state.pesos < step.buyoutCost) {
        return { ok: false, reason: `Need ₱${step.buyoutCost}.` };
      }
      return { ok: true };
    }
    if (this.state.pesos < step.forgeCost.pesos) {
      return { ok: false, reason: `Need ₱${step.forgeCost.pesos} forging fee.` };
    }
    for (const [matId, needed] of Object.entries(step.forgeCost.materials) as Array<[ItemId, number]>) {
      if (this.getItemCount(matId) < needed) {
        return { ok: false, reason: `Missing ${ITEMS[matId].name}.` };
      }
    }
    return { ok: true };
  }

  public purchaseUpgrade(
    track: UpgradeTrack,
    mode: 'forge' | 'buyout'
  ): { ok: boolean; message: string } {
    const step = getNextUpgradeForTrack(track, this.state.upgrades[track]);
    if (!step) return { ok: false, message: 'Already maxed out!' };

    const check = this.canAffordUpgrade(track, mode);
    if (!check.ok) return { ok: false, message: check.reason ?? 'Cannot afford upgrade.' };

    if (mode === 'buyout') {
      this.state.pesos -= step.buyoutCost;
    } else {
      this.state.pesos -= step.forgeCost.pesos;
      for (const [matId, needed] of Object.entries(step.forgeCost.materials) as Array<[ItemId, number]>) {
        this.removeItem(matId, needed);
      }
    }

    this.state.upgrades[track] = step.targetTier;
    this.state.stats.hasUpgradedAnything = true;

    if (track === 'watering_can') {
      this.state.maxWaterLevel = getMaxWaterCapacity(step.targetTier);
      this.state.waterLevel = this.state.maxWaterLevel;
    }
    this.evaluateStoryProgress();
    this.emit();
    const verb = mode === 'forge' ? 'Forged' : 'Bought';
    return { ok: true, message: `${verb} ${step.name}! ${step.benefit}` };
  }

  // --- Hunting / Foraging / Scavenging ---
  public recordEnemyDefeat(species: 'wild_boar' | 'jungle_fowl' | 'river_crab'): ItemId[] {
    const drops: ItemId[] = [];
    const bonusCleaver = this.state.upgrades.weapon >= 3 ? 1 : 0;

    if (species === 'wild_boar') {
      this.state.stats.boarsHunted += 1;
      drops.push('pork');
      if (Math.random() < 0.65 || bonusCleaver) drops.push('pork_belly');
      if (bonusCleaver) drops.push('pork');
    } else if (species === 'jungle_fowl') {
      this.state.stats.fowlHunted += 1;
      drops.push('chicken_meat');
      if (bonusCleaver) drops.push('chicken_meat');
    } else {
      this.state.stats.crabsHunted += 1;
      drops.push('crab_meat', 'crab_shell');
    }
    this.state.stats.totalHunted += 1;
    for (const d of drops) this.addItem(d, 1);

    // Update hunt quests
    for (const q of OPTIONAL_QUESTS) {
      if (q.kind !== 'hunt' || q.targetId !== species) continue;
      const qs = this.state.quests[q.id];
      if (qs && qs.status === 'active') {
        qs.progress = Math.min(q.targetCount, qs.progress + 1);
        if (qs.progress >= q.targetCount) qs.status = 'completed';
      }
    }
    this.emit();
    return drops;
  }

  public recordFishCatch(species: 'fish_bangus' | 'fish_tilapia' | 'fish_sugpo'): {
    ok: boolean;
    itemId: ItemId;
    message: string;
  } {
    this.addItem(species, 1);
    this.emit();
    return {
      ok: true,
      itemId: species,
      message: `Reeled in ${ITEMS[species].name}!`,
    };
  }

  public collectForage(spawnId: string, itemId: ItemId, qty = 1): boolean {
    if (this.state.foragedToday.includes(spawnId)) return false;
    this.state.foragedToday.push(spawnId);
    const bonusChance = this.getDerivedGearStats().bonusHarvestChance;
    const totalQty = qty + (bonusChance > 0 && Math.random() < bonusChance ? 1 : 0);
    this.addItem(itemId, totalQty);
    this.emit();
    return true;
  }

  public collectScavenge(spawnId: string, itemId: ItemId, qty = 2): boolean {
    if (this.state.scavengedToday.includes(spawnId)) return false;
    if (!this.spendStamina(6)) return false;
    this.state.scavengedToday.push(spawnId);
    const isOre = itemId === 'iron_scrap' || itemId === 'river_ore';
    const bonus = isOre ? this.state.upgrades.pickaxe - 1 : 0;
    this.addItem(itemId, qty + bonus);
    this.emit();
    return true;
  }

  public chopHardwoodTree(spawnId: string): { ok: boolean; qty: number; message: string } {
    if ((this.state.treeRegrowDays[spawnId] ?? 0) > 0) {
      return { ok: false, qty: 0, message: 'Tree stump is still regrowing.' };
    }
    if (!this.spendStamina(6)) {
      return { ok: false, qty: 0, message: 'Too tired to chop trees.' };
    }
    this.state.treeRegrowDays[spawnId] = 2;
    const qty = 3 + (this.state.upgrades.axe - 1);
    this.addItem('hardwood', qty);
    this.emit();
    return { ok: true, qty, message: `Chopped Narra tree! +${qty} Hardwood (regrows in 2 days).` };
  }

  public harvestBananaTree(spawnId: string): { ok: boolean; qty: number; message: string } {
    if ((this.state.bananaRegrowDays[spawnId] ?? 0) > 0) {
      return { ok: false, qty: 0, message: 'Bananas are still growing back.' };
    }
    this.state.bananaRegrowDays[spawnId] = 2;
    this.addItem('saba_banana', 2);
    this.emit();
    return { ok: true, qty: 2, message: 'Harvested 2× Saba Banana!' };
  }

  public harvestFruitTree(
    spawnId: string,
    kind: 'tamarind' | 'coconut'
  ): { ok: boolean; qty: number; message: string } {
    const map = kind === 'tamarind' ? this.state.tamarindRegrowDays : this.state.coconutRegrowDays;
    if ((map[spawnId] ?? 0) > 0) {
      return {
        ok: false,
        qty: 0,
        message: kind === 'tamarind' ? 'Sampalok pods are still regrowing.' : 'Coconuts are still regrowing.',
      };
    }
    map[spawnId] = 2;
    this.addItem(kind, 2);
    this.emit();
    return {
      ok: true,
      qty: 2,
      message: kind === 'tamarind' ? 'Harvested 2× Sampalok (Tamarind)!' : 'Harvested 2× Niyog (Coconut)!',
    };
  }

  public setChefAppearance(patch: Partial<ChefAppearance>): void {
    this.state.chefAppearance = {
      ...this.state.chefAppearance,
      ...patch,
      name: (patch.name ?? this.state.chefAppearance.name).trim().slice(0, 18) || 'Chef',
    };
    this.saveToStorage();
    this.emit();
  }

  public isRecipeMastered(recipeId: RecipeId): boolean {
    return this.state.masteredRecipes.includes(recipeId);
  }

  public recordRecipeMastered(recipeId: RecipeId): boolean {
    if (this.state.masteredRecipes.includes(recipeId)) return false;
    this.state.masteredRecipes.push(recipeId);
    this.saveToStorage();
    this.emit();
    return true;
  }

  public canAutoCook(recipeId: RecipeId): boolean {
    return Boolean(this.state.settings.autoCookMastered) && this.isRecipeMastered(recipeId);
  }

  /**
   * Auto-Cooking mastered dishes ALWAYS awards 2★ (Satisfactory Grade, 1.35×).
   * Players must cook manually at the stove to earn 3★ (Perfect Grade, 1.75×).
   */
  public getAutoCookStars(): 2 {
    return 2;
  }

  public setAutoCookMastered(enabled: boolean): void {
    this.state.settings.autoCookMastered = enabled;
    this.saveToStorage();
    this.emit();
  }

  // --- Cooking & Evening Service ---
  public getMaxServings(recipeId: RecipeId): number {
    const recipe = RECIPES[recipeId];
    let min = Infinity;
    for (const [itemId, needed] of Object.entries(recipe.ingredients) as Array<[ItemId, number]>) {
      const possible = Math.floor(this.getItemCount(itemId) / needed);
      if (possible < min) min = possible;
    }
    return Number.isFinite(min) ? min : 0;
  }

  public canCookDish(recipeId: RecipeId): boolean {
    return this.state.unlockedRecipes.includes(recipeId) && this.getMaxServings(recipeId) > 0;
  }

  public toggleMenuDish(recipeId: RecipeId): boolean {
    if (!this.state.unlockedRecipes.includes(recipeId)) return false;
    const idx = this.state.activeMenu.indexOf(recipeId);
    if (idx >= 0) {
      this.state.activeMenu.splice(idx, 1);
      this.emit();
      return false;
    }
    if (this.getMaxServings(recipeId) <= 0) return false;
    this.state.activeMenu.push(recipeId);
    this.emit();
    return true;
  }

  public consumeDishIngredients(recipeId: RecipeId): boolean {
    if (!this.canCookDish(recipeId)) return false;
    const recipe = RECIPES[recipeId];
    for (const [itemId, needed] of Object.entries(recipe.ingredients) as Array<[ItemId, number]>) {
      this.removeItem(itemId, needed);
    }
    return true;
  }

  public calculateDishPayout(
    recipeId: RecipeId,
    stars: 1 | 2 | 3
  ): { base: number; tip: number; total: number; rep: number } {
    const recipe = RECIPES[recipeId];
    const effectiveBase = this.hasPrepShed()
      ? Math.round(recipe.basePrice * 1.15)
      : recipe.basePrice;
    const mult = stars === 3 ? 1.75 : stars === 2 ? 1.35 : 1.0;
    const baseTotal = Math.round(effectiveBase * mult);
    const rawTip = Math.max(0, baseTotal - effectiveBase);
    const tipBonusPct = this.getDerivedGearStats().tipBonusPct;
    const tip = tipBonusPct > 0 ? Math.round(rawTip * (1 + tipBonusPct / 100)) : rawTip;
    const total = effectiveBase + tip;
    const rep = Math.round(recipe.repReward * (stars === 3 ? 1.5 : stars === 2 ? 1.2 : 1.0));
    return { base: effectiveBase, tip, total, rep };
  }

  public recordDishServed(
    recipeId: RecipeId,
    stars: 1 | 2 | 3,
    customerName: string
  ): ServiceDishRecord {
    const pay = this.calculateDishPayout(recipeId, stars);
    this.addPesos(pay.total);
    this.addReputation(pay.rep);
    this.state.stats.totalServed += 1;

    if (customerName === 'Food Critic' && stars >= 2 && this.state.storyStage === 2) {
      this.state.stats.criticServedTwoStar = true;
    }
    if (
      customerName === 'Town Mayor' &&
      this.state.storyStage === 3 &&
      (recipeId === 'halo_halo' || recipeId === 'lechon_kawali') &&
      stars >= 2
    ) {
      this.state.stats.mayorFiestaServed = true;
    }

    // Optional serve quests
    for (const q of OPTIONAL_QUESTS) {
      if (q.kind !== 'serve_dish' || q.targetId !== recipeId) continue;
      const qs = this.state.quests[q.id];
      if (qs && qs.status === 'active') {
        qs.progress = Math.min(q.targetCount, qs.progress + 1);
        if (qs.progress >= q.targetCount) qs.status = 'completed';
      }
    }

    this.emit();
    return { recipeId, stars, payout: pay.base, tip: pay.tip, customerName };
  }

  public completeEveningService(
    served: ServiceDishRecord[],
    guestsLost: number,
    menuSize: number
  ): NightlyLedger {
    const totalGuests = served.length + guestsLost;
    const satisfactionPct = totalGuests === 0 ? 0 : Math.round((served.length / totalGuests) * 100);
    const totalRevenue = served.reduce((sum, r) => sum + r.payout, 0);
    const totalTips = served.reduce((sum, r) => sum + r.tip, 0);
    const repGained = served.reduce(
      (sum, r) => sum + this.calculateDishPayout(r.recipeId, r.stars).rep,
      0
    );

    if (this.state.storyStage === 3 && menuSize >= 3 && satisfactionPct >= 80) {
      this.state.stats.fiestaSatisfactionReached = true;
      this.state.stats.bestFiestaSatisfaction = Math.max(
        this.state.stats.bestFiestaSatisfaction,
        satisfactionPct
      );
    }

    const storyEvents = this.evaluateStoryProgress();

    const ledger: NightlyLedger = {
      day: this.state.day,
      dishesServed: served,
      guestsLost,
      totalRevenue,
      totalTips,
      repGained,
      satisfactionPct,
      storyEvents,
    };
    this.state.lastLedger = ledger;
    this.state.phase = 'evening';
    this.saveToStorage();
    this.emit();
    return ledger;
  }

  public getStoveBonus() {
    return getStoveBonus(this.state.upgrades.stove);
  }

  public getEffectiveStoveBonus() {
    const base = getStoveBonus(this.state.upgrades.stove);
    const shedBonus = this.hasPrepShed() ? 0.1 : 0;
    const crownBonus = this.getDerivedGearStats().sweetSpotBonusPct / 100;
    return {
      sweetSpotMult: Number((base.sweetSpotMult + shedBonus + crownBonus).toFixed(2)),
      extraSeconds: base.extraSeconds,
    };
  }

  // --- Story Progression & Optional Quests ---
  public getActiveStoryObjective(): string {
    if (this.state.storyStage === 4) {
      return 'Act 1 Complete! Enjoy endless cooking, ranching, and Fiesta nights.';
    }
    return STORY_STAGES[this.state.storyStage].shortObjective;
  }

  public evaluateStoryProgress(): string[] {
    const events: string[] = [];

    // Stage 1 -> 2: served >= 3 dishes and earned >= 250 total
    if (
      this.state.storyStage === 1 &&
      this.state.stats.totalServed >= 3 &&
      this.state.stats.totalEarned >= 250
    ) {
      this.state.storyStage = 2;
      for (const r of ['pork_sinigang', 'sinigang_bangus', 'lumpiang_shanghai', 'inihaw_liempo'] as RecipeId[]) {
        if (!this.state.unlockedRecipes.includes(r)) {
          this.state.unlockedRecipes.push(r);
        }
      }
      events.push(STORY_STAGES[1].unlockText);
    }

    // Stage 2 -> 3: upgraded something + Rep Lv.2 + Food Critic 2★+
    if (
      this.state.storyStage === 2 &&
      this.state.stats.hasUpgradedAnything &&
      this.state.reputationLevel >= 2 &&
      this.state.stats.criticServedTwoStar
    ) {
      this.state.storyStage = 3;
      for (const r of ['halo_halo', 'lechon_kawali'] as RecipeId[]) {
        if (!this.state.unlockedRecipes.includes(r)) {
          this.state.unlockedRecipes.push(r);
        }
      }
      events.push(STORY_STAGES[2].unlockText);
    }

    // Stage 3 -> 4 (Act 1 Complete!): Mayor Fiesta dish + 80% satisfaction
    if (
      this.state.storyStage === 3 &&
      this.state.stats.mayorFiestaServed &&
      this.state.stats.fiestaSatisfactionReached
    ) {
      this.state.storyStage = 4;
      this.state.hasGoldenSkillet = true;
      events.push(STORY_STAGES[3].unlockText);
    }

    // Keep unlocked recipes sorted cleanly
    this.state.unlockedRecipes = RECIPE_ORDER.filter((id) =>
      this.state.unlockedRecipes.includes(id)
    );
    return events;
  }

  public acceptQuest(questId: string): boolean {
    const qs = this.state.quests[questId];
    if (!qs || (qs.status !== 'available' && qs.status !== 'claimed')) return false;
    qs.status = 'active';
    qs.progress = 0;
    this.syncDeliveryQuestProgress();
    this.emit();
    return true;
  }

  public syncDeliveryQuestProgress(): void {
    for (const q of OPTIONAL_QUESTS) {
      if (q.kind !== 'deliver_item') continue;
      const qs = this.state.quests[q.id];
      if (!qs || (qs.status !== 'active' && qs.status !== 'completed')) continue;
      const have = this.getItemCount(q.targetId as ItemId);
      qs.progress = Math.min(q.targetCount, have);
      qs.status = have >= q.targetCount ? 'completed' : 'active';
    }
  }

  public turnInQuest(questId: string): { ok: boolean; message: string } {
    const def = OPTIONAL_QUESTS.find((q) => q.id === questId);
    const qs = this.state.quests[questId];
    if (!def || !qs || qs.status !== 'completed') {
      return { ok: false, message: 'Quest not ready to claim yet.' };
    }

    if (def.kind === 'deliver_item') {
      if (!this.removeItem(def.targetId as ItemId, def.targetCount)) {
        return { ok: false, message: 'Missing required items.' };
      }
    }

    this.addPesos(def.rewardPesos);
    this.addReputation(10);
    for (const [itemId, qty] of Object.entries(def.rewardItems) as Array<[ItemId, number]>) {
      this.addItem(itemId, qty);
    }

    qs.status = def.repeatable ? 'available' : 'claimed';
    qs.progress = 0;
    this.emit();
    return { ok: true, message: `Completed "${def.title}"! +₱${def.rewardPesos}` };
  }

  // --- Sleep & New Day Tick ---
  public advanceToNextDay(forceWeather?: 'sunny' | 'rainy'): void {
    this.state.day += 1;
    this.state.phase = 'morning';
    this.state.zone = 'farm';
    this.state.stamina = this.state.maxStamina;
    this.state.hp = this.state.maxHp;
    this.state.weather = forceWeather ?? (Math.random() < 0.25 ? 'rainy' : 'sunny');
    this.state.foragedToday = [];
    this.state.scavengedToday = [];
    this.state.dailyBoardSeed += 1;

    // Regrow chopped hardwood trees and fruiting banana/tamarind/coconut trees over 2 days
    for (const key of Object.keys(this.state.treeRegrowDays)) {
      const next = this.state.treeRegrowDays[key] - 1;
      if (next <= 0) delete this.state.treeRegrowDays[key];
      else this.state.treeRegrowDays[key] = next;
    }
    for (const key of Object.keys(this.state.bananaRegrowDays)) {
      const next = this.state.bananaRegrowDays[key] - 1;
      if (next <= 0) delete this.state.bananaRegrowDays[key];
      else this.state.bananaRegrowDays[key] = next;
    }
    for (const key of Object.keys(this.state.tamarindRegrowDays)) {
      const next = this.state.tamarindRegrowDays[key] - 1;
      if (next <= 0) delete this.state.tamarindRegrowDays[key];
      else this.state.tamarindRegrowDays[key] = next;
    }
    for (const key of Object.keys(this.state.coconutRegrowDays)) {
      const next = this.state.coconutRegrowDays[key] - 1;
      if (next <= 0) delete this.state.coconutRegrowDays[key];
      else this.state.coconutRegrowDays[key] = next;
    }

    // Grow watered crops
    for (const plot of this.state.plots) {
      if (plot.seedId && !plot.ready) {
        if (plot.watered) {
          plot.growthDays += 1;
          const seedDef = ITEMS[plot.seedId];
          if (seedDef?.growDays && plot.growthDays >= seedDef.growDays) {
            plot.ready = true;
          }
        }
        plot.watered = this.state.weather === 'rainy';
      } else if (plot.tilled) {
        plot.watered = this.state.weather === 'rainy';
      }
    }

    // Age & produce reset for livestock
    for (const animal of this.state.animals) {
      if (animal.fedToday) {
        animal.ageDays += 1;
        if (animal.species === 'chicken' || animal.species === 'goat') {
          animal.produceReady = true;
        }
        animal.happiness = Math.min(100, animal.happiness + 5);
      } else {
        animal.happiness = Math.max(20, animal.happiness - 10);
      }
      animal.fedToday = false;
    }

    this.saveToStorage();
    this.emit();
  }

  public setMuted(muted: boolean): void {
    this.state.settings.muted = muted;
    this.saveToStorage();
    this.emit();
  }

  public setForceMobileControls(force: boolean): void {
    this.state.settings.forceMobileControls = force;
    this.saveToStorage();
    this.emit();
  }
}
