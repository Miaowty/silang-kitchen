import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FARM_BUILDINGS } from '../src/data/buildings';
import { ITEMS } from '../src/data/items';
import { getStoveBonus } from '../src/data/upgrades';
import { ZONES, ZONE_ORDER } from '../src/data/zones';
import { GameStateManager, createInitialState } from '../src/state/GameStateManager';

describe('Silang Kitchen — GameStateManager & World Integrity', () => {
  it('handles full farming lifecycle including rain auto-watering and calamansi regrowth', () => {
    const gsm = new GameStateManager(createInitialState(), false);
    // Tiles (6..9, 20) are pre-tilled; (10, 20) and (11, 20) are untilled farm tiles
    expect(gsm.tillTiles(10, 20).ok).toBe(true);
    expect(gsm.getPlot(10, 20)?.tilled).toBe(true);

    // Plant garlic seed
    expect(gsm.plantSeed(10, 20, 'seed_garlic').ok).toBe(true);
    expect(gsm.waterTiles(10, 20).ok).toBe(true);
    expect(gsm.getPlot(10, 20)?.watered).toBe(true);

    // Next day (rainy) -> garlic matures and auto-waters tilled plots
    gsm.advanceToNextDay('rainy');
    expect(gsm.getPlot(10, 20)?.ready).toBe(true);
    const beforeGarlic = gsm.getItemCount('garlic');
    expect(gsm.harvestPlot(10, 20).ok).toBe(true);
    expect(gsm.getItemCount('garlic')).toBe(beforeGarlic + 1);

    // Calamansi regrows every 2 days after initial 3-day growth
    gsm.addItem('seed_calamansi', 1);
    gsm.tillTiles(11, 20);
    gsm.plantSeed(11, 20, 'seed_calamansi');
    gsm.advanceToNextDay('rainy');
    gsm.advanceToNextDay('rainy');
    gsm.advanceToNextDay('rainy');
    expect(gsm.getPlot(11, 20)?.ready).toBe(true);
    gsm.harvestPlot(11, 20);
    expect(gsm.getPlot(11, 20)?.seedId).toBe('seed_calamansi');
    expect(gsm.getPlot(11, 20)?.ready).toBe(false);
    expect(gsm.getPlot(11, 20)?.growthDays).toBe(1);
    gsm.advanceToNextDay('rainy');
    gsm.advanceToNextDay('rainy');
    expect(gsm.getPlot(11, 20)?.ready).toBe(true);
  });

  it('gates livestock by placed Coop/Barn and supports eggs, milk, chicken meat, pork & belly', () => {
    const gsm = new GameStateManager(createInitialState(), false);
    // Day 1 starts with open meadow — zero housing, zero animals
    expect(gsm.state.animals.length).toBe(0);
    expect(gsm.getSpeciesCapacity('chicken')).toBe(0);
    expect(gsm.getSpeciesCapacity('pig')).toBe(0);
    expect(gsm.buyAnimal('chicken', 80).ok).toBe(false);
    expect(gsm.buyAnimal('pig', 160).ok).toBe(false);

    // Build Chicken Coop on starter materials (₱120, 4 bamboo, 3 hardwood) — exact Day 1 stock!
    const coopRes = gsm.constructBuilding('coop', 'build', 30, 6);
    expect(coopRes.ok).toBe(true);
    expect(gsm.getSpeciesCapacity('chicken')).toBe(4);
    expect(gsm.getSpeciesCapacity('pig')).toBe(0);

    // Still cannot buy pig without Barn
    gsm.addPesos(1000);
    expect(gsm.buyAnimal('pig', 160).ok).toBe(false);

    // Buy Barn via buyout on meadow with breathing margin from Coop (30..35 -> start at 36)
    expect(gsm.constructBuilding('barn', 'buyout', 36, 6).ok).toBe(true);
    expect(gsm.getSpeciesCapacity('pig')).toBe(4);
    expect(gsm.getMaxAnimals()).toBe(8);

    // Buy chicken, pig, and goat — each records homeBuildingId
    gsm.addItem('animal_feed', 20);
    const chickenRes = gsm.buyAnimal('chicken', 80);
    const pigRes = gsm.buyAnimal('pig', 160);
    const goatRes = gsm.buyAnimal('goat', 190);
    expect(chickenRes.ok).toBe(true);
    expect(pigRes.ok).toBe(true);
    expect(goatRes.ok).toBe(true);
    expect(chickenRes.animal!.homeBuildingId).toBe(coopRes.building!.id);

    // Cannot harvest young pig yet
    expect(gsm.harvestAnimalMeat(pigRes.animal!.id).ok).toBe(false);

    // Feed and age 3 days
    for (let d = 0; d < 3; d++) {
      for (const a of gsm.state.animals) gsm.feedAnimal(a.id);
      gsm.advanceToNextDay('sunny');
    }

    // Collect egg & milk
    expect(gsm.collectAnimalProduce(chickenRes.animal!.id).ok).toBe(true);
    expect(gsm.getItemCount('egg')).toBeGreaterThanOrEqual(1);
    expect(gsm.collectAnimalProduce(goatRes.animal!.id).ok).toBe(true);
    expect(gsm.getItemCount('milk')).toBeGreaterThanOrEqual(1);

    // Harvest mature pig for 2x pork + 1x pork belly
    const prevPork = gsm.getItemCount('pork');
    const prevBelly = gsm.getItemCount('pork_belly');
    expect(gsm.harvestAnimalMeat(pigRes.animal!.id).ok).toBe(true);
    expect(gsm.getItemCount('pork')).toBe(prevPork + 2);
    expect(gsm.getItemCount('pork_belly')).toBe(prevBelly + 1);

    // Harvest mature chicken for 2x chicken meat
    const prevChicken = gsm.getItemCount('chicken_meat');
    expect(gsm.harvestAnimalMeat(chickenRes.animal!.id).ok).toBe(true);
    expect(gsm.getItemCount('chicken_meat')).toBe(prevChicken + 2);
  });

  it('enforces Town Blacksmith dual pricing: discounted Forge with materials vs full Buyout', () => {
    const gsm = new GameStateManager(createInitialState(), false);
    // Starter has 2 iron_scrap, 3 hardwood, ₱220; Iron Hoe forge needs 3 iron_scrap, 2 hardwood, ₱120
    expect(gsm.purchaseUpgrade('hoe', 'forge').ok).toBe(false);

    gsm.addItem('iron_scrap', 1); // total 3
    expect(gsm.purchaseUpgrade('hoe', 'forge').ok).toBe(true);
    expect(gsm.state.upgrades.hoe).toBe(2);
    expect(gsm.state.pesos).toBe(100);
    expect(gsm.getItemCount('iron_scrap')).toBe(0);
    expect(gsm.getItemCount('hardwood')).toBe(1);

    // Buy Outright for Copper Watering Can (₱360, zero materials)
    gsm.addPesos(400);
    expect(gsm.purchaseUpgrade('watering_can', 'buyout').ok).toBe(true);
    expect(gsm.state.upgrades.watering_can).toBe(2);
    expect(gsm.state.maxWaterLevel).toBe(24);
    expect(gsm.state.waterLevel).toBe(24);
  });

  it('validates Farm Building placement rules (meadow bounds, garden, solids, 1-tile margin, maxCount)', () => {
    const gsm = new GameStateManager(createInitialState(), false);
    gsm.addPesos(2000);

    // Reject building on Eatery / outside meadow / inside crop garden
    expect(gsm.canPlaceBuildingAt('coop', 8, 8).ok).toBe(false);
    expect(gsm.canPlaceBuildingAt('coop', 8, 22).ok).toBe(false);
    expect(gsm.canPlaceBuildingAt('well', 41, 18).ok).toBe(false); // signpost solid

    // Valid placement in upper-right meadow
    expect(gsm.constructBuilding('coop', 'buyout', 30, 6).ok).toBe(true);
    // Reject overlapping footprint OR touching without 1-tile breathing margin (coop 30..35, 6..9)
    expect(gsm.canPlaceBuildingAt('well', 35, 6).ok).toBe(false);
    // Allow 1-tile gap away (x=36)
    expect(gsm.canPlaceBuildingAt('well', 36, 6).ok).toBe(true);

    // Enforce maxCount for prep_shed (1)
    expect(gsm.constructBuilding('prep_shed', 'buyout', 30, 12).ok).toBe(true);
    expect(gsm.canAffordBuilding('prep_shed', 'buyout').ok).toBe(false);
  });

  it('applies Culinary Prep Shed +15% payout boost and +0.10 sweet-spot bonus', () => {
    const gsm = new GameStateManager(createInitialState(), false);
    const basePayout = gsm.calculateDishPayout('chicken_adobo', 2);
    const baseSweet = gsm.getEffectiveStoveBonus().sweetSpotMult;

    gsm.addPesos(1000);
    expect(gsm.constructBuilding('prep_shed', 'buyout', 30, 6).ok).toBe(true);
    expect(gsm.hasPrepShed()).toBe(true);

    const boostedPayout = gsm.calculateDishPayout('chicken_adobo', 2);
    expect(boostedPayout.total).toBeGreaterThan(basePayout.total);
    expect(boostedPayout.base).toBe(Math.round(basePayout.base * 1.15));
    expect(gsm.getEffectiveStoveBonus().sweetSpotMult).toBeCloseTo(baseSweet + 0.1, 5);
  });

  it('calculates cooking payouts, stove bonuses, and advances Story Stages 1 -> 2 -> 3 -> 4', () => {
    const gsm = new GameStateManager(createInitialState(), false);
    expect(getStoveBonus(1).sweetSpotMult).toBe(1.0);
    expect(getStoveBonus(2).sweetSpotMult).toBe(1.2);
    expect(getStoveBonus(3).extraSeconds).toBe(1.5);

    const p1 = gsm.calculateDishPayout('chicken_adobo', 1);
    const p3 = gsm.calculateDishPayout('chicken_adobo', 3);
    expect(p3.total).toBeGreaterThan(p1.total);
    expect(p3.tip).toBeGreaterThan(0);

    // Stage 1 -> 2
    const s1 = gsm.recordDishServed('chicken_adobo', 2, 'Neighbor');
    const s2 = gsm.recordDishServed('chicken_adobo', 2, 'Regular');
    const s3 = gsm.recordDishServed('chicken_adobo', 3, 'Neighbor');
    const l1 = gsm.completeEveningService([s1, s2, s3], 0, 1);
    expect(l1.storyEvents.length).toBe(1);
    expect(gsm.state.storyStage).toBe(2);
    expect(gsm.state.unlockedRecipes).toContain('pork_sinigang');
    expect(gsm.state.unlockedRecipes).toContain('lumpiang_shanghai');
    expect(gsm.state.reputationLevel).toBe(2);
    expect(gsm.state.unlockedRecipes).toContain('sizzling_sisig');

    // Stage 2 -> 3
    gsm.addPesos(500);
    gsm.purchaseUpgrade('weapon', 'buyout');
    const sc = gsm.recordDishServed('pork_sinigang', 3, 'Food Critic');
    gsm.completeEveningService([sc], 0, 2);
    expect(gsm.state.storyStage).toBe(3);
    expect(gsm.state.unlockedRecipes).toContain('halo_halo');
    expect(gsm.state.unlockedRecipes).toContain('lechon_kawali');

    // Stage 3 -> 4
    const m1 = gsm.recordDishServed('lechon_kawali', 2, 'Town Mayor');
    const m2 = gsm.recordDishServed('halo_halo', 3, 'Neighbor');
    const m3 = gsm.recordDishServed('chicken_adobo', 2, 'Regular');
    gsm.completeEveningService([m1, m2, m3], 0, 3);
    expect(gsm.state.storyStage).toBe(4);
    expect(gsm.state.hasGoldenSkillet).toBe(true);
  });

  it('tracks optional Notice Board quests and claims rewards', () => {
    const gsm = new GameStateManager(createInitialState(), false);
    expect(gsm.acceptQuest('q_boar_hunter')).toBe(true);
    gsm.recordEnemyDefeat('wild_boar');
    expect(gsm.state.quests.q_boar_hunter.status).toBe('active');
    gsm.recordEnemyDefeat('wild_boar');
    expect(gsm.state.quests.q_boar_hunter.status).toBe('completed');

    const prevPesos = gsm.state.pesos;
    const res = gsm.turnInQuest('q_boar_hunter');
    expect(res.ok).toBe(true);
    expect(gsm.state.pesos).toBe(prevPesos + 135);
    expect(gsm.state.quests.q_boar_hunter.status).toBe('available');
  });

  it('round-trips SaveState JSON with buildings[] and migrates legacy v1 saves cleanly', () => {
    const gsm = new GameStateManager(createInitialState(), false);
    gsm.addPesos(321);
    gsm.addItem('sweet_yam', 5);
    expect(gsm.constructBuilding('well', 'buyout', 32, 8).ok).toBe(true);
    const json = gsm.exportSaveJson();

    const gsm2 = new GameStateManager(undefined, false);
    expect(gsm2.importSaveJson(json)).toBe(true);
    expect(gsm2.state.pesos).toBe(391); // 220 + 321 - 150
    expect(gsm2.state.buildings.length).toBe(1);
    expect(gsm2.state.buildings[0].kind).toBe('well');
    expect(gsm2.getItemCount('sweet_yam')).toBe(5);
    expect(ITEMS.sweet_yam.name).toBe('Sweet Yam');

    // Legacy v1 save missing buildings/buildingCounter and having old out-of-bounds plots
    const legacy = JSON.parse(json) as Record<string, unknown>;
    delete legacy.buildings;
    delete legacy.buildingCounter;
    legacy.plots = [{ tx: 2, ty: 2, tilled: true, watered: false, seedId: null, cropId: null, growthDays: 0, ready: false }];
    const gsm3 = new GameStateManager(undefined, false);
    expect(gsm3.importSaveJson(JSON.stringify(legacy))).toBe(true);
    expect(gsm3.state.buildings).toEqual([]);
    expect(gsm3.state.buildingCounter).toBe(0);
    expect(gsm3.state.plots.length).toBe(98); // migrated cleanly to new 14x7 garden!
  });

  it('verifies ZoneDef geometry, portals, spawns, and unobstructed nodes across all 4 zones', () => {
    const insideRect = (x: number, y: number, r: { x: number; y: number; w: number; h: number }) =>
      x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

    for (const zId of ZONE_ORDER) {
      const z = ZONES[zId];
      expect(z.cols).toBe(48);
      expect(z.rows).toBe(32);

      // Default spawn unobstructed & in bounds
      expect(z.defaultSpawn.tx).toBeGreaterThanOrEqual(0);
      expect(z.defaultSpawn.tx).toBeLessThan(z.cols);
      expect(z.defaultSpawn.ty).toBeGreaterThanOrEqual(0);
      expect(z.defaultSpawn.ty).toBeLessThan(z.rows);
      for (const s of z.solids) {
        expect(insideRect(z.defaultSpawn.tx, z.defaultSpawn.ty, s), `${zId} spawn inside solid`).toBe(false);
      }

      // Every portal leads to a valid zone with unobstructed spawn coords
      for (const pt of z.portals) {
        const dest = ZONES[pt.toZone];
        expect(dest).toBeDefined();
        expect(pt.spawnTx).toBeGreaterThanOrEqual(0);
        expect(pt.spawnTx).toBeLessThan(dest.cols);
        expect(pt.spawnTy).toBeGreaterThanOrEqual(0);
        expect(pt.spawnTy).toBeLessThan(dest.rows);
        for (const s of dest.solids) {
          expect(
            insideRect(pt.spawnTx, pt.spawnTy, s),
            `${zId}->${pt.toZone} portal spawn (${pt.spawnTx},${pt.spawnTy}) inside solid`
          ).toBe(false);
        }
      }

      // Every forage, scavenge, and enemy spawn is unobstructed
      const allSpawns = [...z.forageSpawns, ...z.scavengeSpawns, ...z.enemySpawns];
      for (const sp of allSpawns) {
        expect(sp.tx).toBeGreaterThanOrEqual(0);
        expect(sp.tx).toBeLessThan(z.cols);
        expect(sp.ty).toBeGreaterThanOrEqual(0);
        expect(sp.ty).toBeLessThan(z.rows);
        for (const s of z.solids) {
          expect(
            insideRect(sp.tx, sp.ty, s),
            `${zId} spawn ${sp.id} (${sp.tx},${sp.ty}) inside solid`
          ).toBe(false);
        }
      }
    }
  });

  it('handles watering can empty/refill cycle and player faint threshold', () => {
    const gsm = new GameStateManager(createInitialState(), false);
    gsm.state.waterLevel = 0;
    gsm.tillTiles(10, 20);
    expect(gsm.waterTiles(10, 20).ok).toBe(false);

    gsm.refillWateringCan();
    expect(gsm.state.waterLevel).toBe(gsm.state.maxWaterLevel);
    expect(gsm.waterTiles(10, 20).ok).toBe(true);
    expect(gsm.state.waterLevel).toBe(gsm.state.maxWaterLevel - 1);

    expect(gsm.damagePlayer(50)).toBe(false);
    expect(gsm.state.hp).toBe(50);
    expect(gsm.damagePlayer(80)).toBe(true);
    expect(gsm.state.hp).toBe(0);
  });

  it('supports v12 3-star recipe mastery, auto-cook toggle, and legacy save migration', () => {
    const gsm = new GameStateManager(createInitialState(), false);
    expect(gsm.state.unlockedRecipes).toContain('turon');
    expect(gsm.isRecipeMastered('chicken_adobo')).toBe(false);
    expect(gsm.canAutoCook('chicken_adobo')).toBe(false);

    // First 3-star mastery unlocks Auto-Cook when setting is on
    expect(gsm.recordRecipeMastered('chicken_adobo')).toBe(true);
    expect(gsm.recordRecipeMastered('chicken_adobo')).toBe(false); // already mastered
    expect(gsm.isRecipeMastered('chicken_adobo')).toBe(true);
    expect(gsm.canAutoCook('chicken_adobo')).toBe(true);

    // Toggling off pauses auto-cook without removing mastery
    gsm.setAutoCookMastered(false);
    expect(gsm.canAutoCook('chicken_adobo')).toBe(false);
    expect(gsm.isRecipeMastered('chicken_adobo')).toBe(true);
    gsm.setAutoCookMastered(true);
    expect(gsm.canAutoCook('chicken_adobo')).toBe(true);

    // Legacy save migration adds masteredRecipes, regrow maps, autoCookMastered, and turon
    const legacy = JSON.parse(gsm.exportSaveJson()) as Record<string, unknown>;
    delete legacy.masteredRecipes;
    delete legacy.treeRegrowDays;
    delete legacy.bananaRegrowDays;
    legacy.unlockedRecipes = ['chicken_adobo'];
    const settings = (legacy.settings ?? {}) as Record<string, unknown>;
    delete settings.autoCookMastered;
    legacy.settings = settings;

    const gsm2 = new GameStateManager(undefined, false);
    expect(gsm2.importSaveJson(JSON.stringify(legacy))).toBe(true);
    expect(gsm2.state.masteredRecipes).toEqual([]);
    expect(gsm2.state.treeRegrowDays).toEqual({});
    expect(gsm2.state.bananaRegrowDays).toEqual({});
    expect(gsm2.state.settings.autoCookMastered).toBe(true);
    expect(gsm2.state.unlockedRecipes).toContain('turon');
  });

  it('handles choppable Narra hardwood trees, fruiting Saba Banana regrowth, kabute foraging, and Crispy Turon payouts', () => {
    const gsm = new GameStateManager(createInitialState(), false);
    const prevWood = gsm.getItemCount('hardwood');
    const chopRes = gsm.chopHardwoodTree('farm_wood_2');
    expect(chopRes.ok).toBe(true);
    expect(chopRes.qty).toBe(3);
    expect(gsm.getItemCount('hardwood')).toBe(prevWood + 3);
    expect(gsm.state.treeRegrowDays['farm_wood_2']).toBe(2);

    // Regrows after 2 mornings
    gsm.advanceToNextDay('sunny');
    expect(gsm.state.treeRegrowDays['farm_wood_2']).toBe(1);
    gsm.advanceToNextDay('rainy');
    expect(gsm.state.treeRegrowDays['farm_wood_2'] ?? 0).toBe(0);

    // Harvest Saba Banana tree -> regrows in 2 mornings
    const prevBan = gsm.getItemCount('saba_banana');
    const banRes = gsm.harvestBananaTree('farm_ban_1');
    expect(banRes.ok).toBe(true);
    expect(banRes.qty).toBe(2);
    expect(gsm.getItemCount('saba_banana')).toBe(prevBan + 2);
    expect(gsm.state.bananaRegrowDays['farm_ban_1']).toBe(2);
    gsm.advanceToNextDay('sunny');
    gsm.advanceToNextDay('sunny');
    expect(gsm.state.bananaRegrowDays['farm_ban_1'] ?? 0).toBe(0);

    // Kabute rainy bonus foraging + Turon cooking/payout
    expect(gsm.collectForage('f_kab_rain_1', 'kabute', 2)).toBe(true);
    expect(gsm.getItemCount('kabute')).toBe(2);
    gsm.addItem('lumpia_wrapper', 1);
    gsm.addItem('cooking_oil', 1);
    expect(gsm.canCookDish('turon')).toBe(true);
    const turonPay = gsm.calculateDishPayout('turon', 3);
    expect(turonPay.total).toBeGreaterThan(105);
  });

  it('supports v13 ChefAppearance, legacy migration, tamarind/coconut trees, Ginataang Kabute, Inihaw na Liempo, and new NPC landmarks', () => {
    const gsm = new GameStateManager(createInitialState(), false);
    expect(gsm.state.chefAppearance.style).toBe('classic');
    expect(gsm.state.unlockedRecipes).toContain('ginataang_kabute');
    expect(gsm.state.unlockedRecipes).not.toContain('inihaw_liempo');

    // Customize Chef appearance & clamp overly long names
    gsm.setChefAppearance({
      name: '  Chef Bayani Super Long Name  ',
      style: 'curly',
      apron: 'crimson',
      skin: 'tan',
    });
    expect(gsm.state.chefAppearance.name.length).toBeLessThanOrEqual(18);
    expect(gsm.state.chefAppearance.style).toBe('curly');
    expect(gsm.state.chefAppearance.apron).toBe('crimson');
    expect(gsm.state.chefAppearance.skin).toBe('tan');

    // Legacy save migration restores ginataang_kabute, chefAppearance, and fruit tree maps
    const legacy = JSON.parse(gsm.exportSaveJson()) as Record<string, unknown>;
    delete legacy.chefAppearance;
    delete legacy.tamarindRegrowDays;
    delete legacy.coconutRegrowDays;
    legacy.unlockedRecipes = ['chicken_adobo'];
    const gsmMigrated = new GameStateManager(undefined, false);
    expect(gsmMigrated.importSaveJson(JSON.stringify(legacy))).toBe(true);
    expect(gsmMigrated.state.chefAppearance.style).toBe('classic');
    expect(gsmMigrated.state.tamarindRegrowDays).toEqual({});
    expect(gsmMigrated.state.coconutRegrowDays).toEqual({});
    expect(gsmMigrated.state.unlockedRecipes).toContain('ginataang_kabute');

    // Fruit trees (tamarind & coconut) yield 2x, lock while regrowing, and regrow in 2 days
    const tamPrev = gsm.getItemCount('tamarind');
    const tamRes = gsm.harvestFruitTree('f_tam_1', 'tamarind');
    expect(tamRes.ok).toBe(true);
    expect(tamRes.qty).toBe(2);
    expect(gsm.getItemCount('tamarind')).toBe(tamPrev + 2);
    expect(gsm.harvestFruitTree('f_tam_1', 'tamarind').ok).toBe(false);

    const cocoPrev = gsm.getItemCount('coconut');
    const cocoRes = gsm.harvestFruitTree('r_coco_1', 'coconut');
    expect(cocoRes.ok).toBe(true);
    expect(cocoRes.qty).toBe(2);
    expect(gsm.getItemCount('coconut')).toBe(cocoPrev + 2);
    expect(gsm.harvestFruitTree('r_coco_1', 'coconut').ok).toBe(false);

    gsm.advanceToNextDay('sunny');
    expect(gsm.state.tamarindRegrowDays['f_tam_1']).toBe(1);
    expect(gsm.state.coconutRegrowDays['r_coco_1']).toBe(1);
    gsm.advanceToNextDay('sunny');
    expect(gsm.state.tamarindRegrowDays['f_tam_1'] ?? 0).toBe(0);
    expect(gsm.state.coconutRegrowDays['r_coco_1'] ?? 0).toBe(0);

    // Ginataang Kabute cookable & Stage 2 unlocks Inihaw na Liempo
    gsm.addItem('kabute', 2);
    gsm.addItem('coconut', 1);
    gsm.addItem('chili_pepper', 1);
    gsm.addItem('garlic', 1);
    expect(gsm.canCookDish('ginataang_kabute')).toBe(true);
    expect(gsm.calculateDishPayout('ginataang_kabute', 3).total).toBeGreaterThan(135);

    const s1 = gsm.recordDishServed('chicken_adobo', 2, 'Neighbor');
    const s2 = gsm.recordDishServed('chicken_adobo', 2, 'Regular');
    const s3 = gsm.recordDishServed('chicken_adobo', 3, 'Driver');
    gsm.completeEveningService([s1, s2, s3], 0, 1);
    expect(gsm.state.storyStage).toBe(2);
    expect(gsm.state.unlockedRecipes).toContain('inihaw_liempo');
    expect(gsm.calculateDishPayout('inihaw_liempo', 3).total).toBeGreaterThan(155);

    // Verify new NPC landmarks are inside bounds and unobstructed by solids
    const insideRect = (x: number, y: number, r: { x: number; y: number; w: number; h: number }) =>
      x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
    const checks: Array<[keyof typeof ZONES, string]> = [
      ['farm', 'npc_grandma'],
      ['plaza', 'npc_driver'],
      ['river', 'npc_fisherman'],
      ['barrio', 'npc_child_boy'],
      ['barrio', 'npc_child_girl'],
      ['barrio', 'npc_student'],
      ['barrio', 'npc_neighbor_woman'],
      ['barrio', 'npc_neighbor_man'],
    ];
    for (const [zoneId, lmId] of checks) {
      const z = ZONES[zoneId];
      const lm = z.landmarks.find((l) => l.id === lmId);
      expect(lm, `${zoneId} missing ${lmId}`).toBeDefined();
      for (const s of z.solids) {
        expect(insideRect(lm!.tx, lm!.ty, s), `${zoneId} ${lmId} inside solid`).toBe(false);
      }
    }

    // Verify Barrio Residences has 4 house sprites & connects bidirectionally with Town Plaza
    expect(ZONES.barrio.props.filter((p) => p.spriteKey.startsWith('house_')).length).toBe(4);
    expect(ZONES.plaza.portals.some((p) => p.toZone === 'barrio')).toBe(true);
    expect(ZONES.barrio.portals.some((p) => p.toZone === 'plaza')).toBe(true);
  });

  it('wires all 5 v18 hybrid painted foundations, plaza arch overhang, Barrio houses, and exact 2.00x pixel-parity sprites', () => {
    for (const zoneId of ZONE_ORDER) {
      const z = ZONES[zoneId];
      expect(z.mapKey, `${zoneId} should reference its painted foundation map`).toBeDefined();
    }

    // Walk-under foreground overhang cutouts across Farm, Plaza, Forest, and Riverbank
    const fgChecks: Array<[keyof typeof ZONES, string]> = [
      ['farm', 'farm_canopy_fg'],
      ['plaza', 'plaza_arch_fg'],
      ['forest', 'forest_canopy_fg'],
      ['river', 'river_canopy_fg'],
    ];
    for (const [zoneId, key] of fgChecks) {
      expect(
        ZONES[zoneId].foregroundOverlays?.some((ov) => ov.key === key),
        `${zoneId} should define foreground overlay ${key}`
      ).toBe(true);
      const abs = path.resolve(process.cwd(), 'public/assets/maps', `${key}.png`);
      expect(fs.existsSync(abs), `${abs} should exist`).toBe(true);
    }
    // Barrio Residences 4 houses & 2 un-squashed benches
    expect(ZONES.barrio.props.filter((p) => p.spriteKey.startsWith('house_')).length).toBe(4);
    expect(ZONES.barrio.props.filter((p) => p.spriteKey === 'decor_bench').length).toBe(2);

    // Helper: read PNG width & height directly from IHDR chunk (bytes 16..24)
    const readPngSize = (relAssetPath: string): { w: number; h: number } => {
      const abs = path.resolve(process.cwd(), 'public/assets', relAssetPath);
      const buf = fs.readFileSync(abs);
      return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
    };

    // 1. All buildable Farm buildings match exact 2.00x displayW/displayH
    for (const def of Object.values(FARM_BUILDINGS)) {
      const rel = def.icon.replace(/^\.\/assets\//, '');
      const png = readPngSize(rel);
      expect(png.w, `${def.kind} width must be exact 2x`).toBe(def.displayW * 2);
      expect(png.h, `${def.kind} height must be exact 2x`).toBe(def.displayH * 2);
    }

    // 2. All placed world props in zones.ts match exact 2.00x texture pixel dimensions
    const keyToRel: Record<string, string> = {
      house_bahay_kubo: 'buildings/house_bahay_kubo.png',
      house_mint: 'buildings/house_mint.png',
      house_sarisari: 'buildings/house_sarisari.png',
      house_bungalow: 'buildings/house_bungalow.png',
      decor_bench: 'decor/plaza_bench.png',
      flora_mango_tree: 'nature/flora_mango_tree.png',
      flora_bougainvillea: 'nature/flora_bougainvillea.png',
      flora_hibiscus: 'nature/flora_hibiscus.png',
      flora_sampaguita: 'nature/flora_sampaguita.png',
      flora_fern: 'nature/flora_fern.png',
      flora_grass_emerald: 'nature/flora_grass_emerald.png',
      flora_grass_wildflower: 'nature/flora_grass_wildflower.png',
      flora_daisy_marigold: 'nature/flora_daisy_marigold.png',
      flora_mossy_boulder: 'nature/flora_mossy_boulder.png',
      flora_flower_bed: 'nature/flora_flower_bed.png',
      flora_bamboo_lantern: 'nature/flora_bamboo_lantern.png',
    };
    for (const zoneId of ZONE_ORDER) {
      for (const prop of ZONES[zoneId].props) {
        const rel = keyToRel[prop.spriteKey];
        expect(rel, `Unmapped prop spriteKey ${prop.spriteKey}`).toBeDefined();
        const png = readPngSize(rel);
        expect(png.w, `${zoneId} ${prop.spriteKey} width must be exact 2x`).toBe(prop.w * 2);
        expect(png.h, `${zoneId} ${prop.spriteKey} height must be exact 2x`).toBe(prop.h * 2);
      }
    }

    // 3. All harvestable trees & scavenge nodes match exact 2.00x WorldScene display sizes
    const resourceChecks: Array<[string, number, number]> = [
      ['nature/tree_banana_fruiting.png', 54, 64],
      ['nature/tree_banana_empty.png', 54, 64],
      ['nature/tree_tamarind_fruiting.png', 58, 68],
      ['nature/tree_tamarind_empty.png', 58, 68],
      ['nature/tree_coconut_fruiting.png', 56, 72],
      ['nature/tree_coconut_empty.png', 56, 72],
      ['nature/tree_narra.png', 56, 68],
      ['nature/tree_stump.png', 30, 26],
      ['nature/forage_kabute.png', 24, 20],
      ['nature/bamboo_clump.png', 36, 46],
      ['nature/iron_ore.png', 34, 32],
      ['nature/river_ore_node.png', 36, 34],
    ];
    for (const [rel, dw, dh] of resourceChecks) {
      const png = readPngSize(rel);
      expect(png.w, `${rel} width must be exact 2x`).toBe(dw * 2);
      expect(png.h, `${rel} height must be exact 2x`).toBe(dh * 2);
    }
  });
});
