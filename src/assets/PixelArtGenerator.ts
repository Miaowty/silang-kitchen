import Phaser from 'phaser';
import { registerUiTexturePath } from './UiIconCache';
import {
  V20_BANANA_ASSETS_READY,
  V20_ICON_PATHS,
  V20_OPTIONAL_FX_SHEETS,
  V20_OPTIONAL_OVERLAY_PATHS,
} from './v20ArtPaths';

export function preloadGeneratedAssets(scene: Phaser.Scene): void {
  // Seamless 128x128 Gemini terrain patches -> 4x4 grid of 32x32 macro-tiles
  const sheets: Array<[string, string]> = [
    ['tiles_grass', './assets/tiles/grass_patch.png'],
    ['tiles_grass_forest', './assets/tiles/grass_forest_patch.png'],
    ['tiles_dirt', './assets/tiles/dirt_patch.png'],
    ['tiles_soil_bed', './assets/tiles/soil_bed_patch.png'],
    ['tiles_stone', './assets/tiles/stone_patch.png'],
    ['tiles_sand', './assets/tiles/sand_patch.png'],
    ['tiles_water_0', './assets/tiles/water_patch_0.png'],
    ['tiles_water_1', './assets/tiles/water_patch_1.png'],
    ['tiles_wood', './assets/tiles/wood_patch.png'],
  ];
  for (const [key, url] of sheets) {
    scene.load.spritesheet(key, url, { frameWidth: 32, frameHeight: 32 });
  }
  scene.load.spritesheet('chef_sheet', './assets/sprites/chef_sheet.png', {
    frameWidth: 88,
    frameHeight: 88,
  });
  scene.load.spritesheet('chicken_sheet', './assets/sprites/chicken_sheet.png', {
    frameWidth: 44,
    frameHeight: 44,
  });
  scene.load.spritesheet('pig_sheet', './assets/sprites/pig_sheet.png', {
    frameWidth: 76,
    frameHeight: 76,
  });
  scene.load.spritesheet('goat_sheet', './assets/sprites/goat_sheet.png', {
    frameWidth: 68,
    frameHeight: 68,
  });
  scene.load.spritesheet('wilds_sheet', './assets/sprites/wilds_sheet.png', {
    frameWidth: 92,
    frameHeight: 92,
  });
  scene.load.spritesheet('boar_sheet', './assets/sprites/boar_sheet.png', {
    frameWidth: 92,
    frameHeight: 92,
  });
  scene.load.spritesheet('fowl_sheet', './assets/sprites/fowl_sheet.png', {
    frameWidth: 64,
    frameHeight: 64,
  });
  scene.load.spritesheet('crab_sheet', './assets/sprites/crab_sheet.png', {
    frameWidth: 68,
    frameHeight: 68,
  });
  for (const styleId of ['female', 'bandana', 'curly']) {
    scene.load.spritesheet(
      `chef_${styleId}_sheet`,
      `./assets/sprites/chef_${styleId}_sheet.png`,
      { frameWidth: 88, frameHeight: 88 }
    );
  }
  for (const npcId of [
    'vendor',
    'blacksmith',
    'mayor',
    'critic',
    'woman',
    'man',
    'grandma',
    'driver',
    'fisherman',
    'child_boy',
    'child_girl',
    'student',
  ]) {
    scene.load.spritesheet(
      `npc_${npcId}_sheet`,
      `./assets/sprites/npc_${npcId}_sheet.png`,
      { frameWidth: 88, frameHeight: 88 }
    );
  }

  const images: Array<[string, string]> = [
    ['title_bg', './assets/title_bg.png'],
    // v18 Hybrid Rich Painted Foundations + Warm-Graded Barrio + Interior Karinderya
    ['map_farm', './assets/maps/farm_map.png'],
    ['map_plaza', './assets/maps/plaza_map.png'],
    ['map_barrio', './assets/maps/barrio_map.png'],
    ['map_forest', './assets/maps/forest_map.png'],
    ['map_river', './assets/maps/river_map.png'],
    ['map_interior', './assets/maps/interior_map.png'],
    ['plaza_arch_fg', './assets/maps/plaza_arch_fg.png'],
    ['farm_canopy_fg', './assets/maps/farm_canopy_fg.png'],
    ['forest_canopy_fg', './assets/maps/forest_canopy_fg.png'],
    ['river_canopy_fg', './assets/maps/river_canopy_fg.png'],
    // Nano Banana Crop Stages & Combat/Weather FX
    ['crop_seed', './assets/fx/crop_seed.png'],
    ['crop_sprout', './assets/fx/crop_sprout.png'],
    ['fx_slash', './assets/fx/fx_slash.png'],
    ['fx_drop', './assets/fx/fx_drop.png'],
    // 6 Ripe & 6 Mid-Growth Ground Crop Plants (v13 4-stage progression!)
    ['plant_garlic', './assets/crops/plant_garlic.png'],
    ['plant_water_spinach', './assets/crops/plant_water_spinach.png'],
    ['plant_onion', './assets/crops/plant_onion.png'],
    ['plant_chili_pepper', './assets/crops/plant_chili_pepper.png'],
    ['plant_sweet_yam', './assets/crops/plant_sweet_yam.png'],
    ['plant_calamansi', './assets/crops/plant_calamansi.png'],
    ['plant_mid_garlic', './assets/crops/plant_mid_garlic.png'],
    ['plant_mid_water_spinach', './assets/crops/plant_mid_water_spinach.png'],
    ['plant_mid_onion', './assets/crops/plant_mid_onion.png'],
    ['plant_mid_chili_pepper', './assets/crops/plant_mid_chili_pepper.png'],
    ['plant_mid_sweet_yam', './assets/crops/plant_mid_sweet_yam.png'],
    ['plant_mid_calamansi', './assets/crops/plant_mid_calamansi.png'],
    // Terrain Overlays & Connected Bamboo Fences
    ['tile_tilled', './assets/tiles/tilled.png'],
    ['tile_watered', './assets/tiles/watered.png'],
    ['fence_h', './assets/tiles/fence_h.png'],
    ['fence_v', './assets/tiles/fence_v.png'],
    ['edge_grass_n', './assets/tiles/edge_grass_n.png'],
    ['edge_grass_s', './assets/tiles/edge_grass_s.png'],
    ['edge_grass_e', './assets/tiles/edge_grass_e.png'],
    ['edge_grass_w', './assets/tiles/edge_grass_w.png'],
    ['edge_stone_n', './assets/tiles/edge_stone_n.png'],
    ['edge_stone_s', './assets/tiles/edge_stone_s.png'],
    ['edge_stone_e', './assets/tiles/edge_stone_e.png'],
    ['edge_stone_w', './assets/tiles/edge_stone_w.png'],
    ['edge_foam_n', './assets/tiles/edge_foam_n.png'],
    // Chef
    ['chef_down_0', './assets/sprites/chef_down_0.png'],
    ['chef_down_1', './assets/sprites/chef_down_1.png'],
    ['chef_up', './assets/sprites/chef_up.png'],
    ['chef_right', './assets/sprites/chef_right.png'],
    // Animals & Wilds (fallbacks & UI icons)
    ['animal_chicken', './assets/sprites/chicken.png'],
    ['animal_pig', './assets/sprites/pig.png'],
    ['animal_goat', './assets/sprites/goat.png'],
    ['enemy_wild_boar', './assets/sprites/wild_boar.png'],
    ['enemy_jungle_fowl', './assets/sprites/jungle_fowl.png'],
    ['enemy_river_crab', './assets/sprites/river_crab.png'],
    // NPCs
    ['npc_vendor', './assets/sprites/npc_vendor.png'],
    ['npc_blacksmith', './assets/sprites/npc_blacksmith.png'],
    ['npc_mayor', './assets/sprites/npc_mayor.png'],
    ['npc_critic', './assets/sprites/npc_critic.png'],
    ['npc_woman', './assets/sprites/npc_woman.png'],
    ['npc_man', './assets/sprites/npc_man.png'],
    ['npc_grandma', './assets/sprites/npc_grandma.png'],
    ['npc_driver', './assets/sprites/npc_driver.png'],
    ['npc_fisherman', './assets/sprites/npc_fisherman.png'],
    ['npc_child_boy', './assets/sprites/npc_child_boy.png'],
    ['npc_child_girl', './assets/sprites/npc_child_girl.png'],
    ['npc_student', './assets/sprites/npc_student.png'],
    // Portraits (preloaded for zero-broken-image data URI caching in UI dialogs)
    ['portrait_chef', './assets/portraits/chef.png'],
    ['portrait_chef_female', './assets/portraits/chef_female.png'],
    ['portrait_chef_bandana', './assets/portraits/chef_bandana.png'],
    ['portrait_chef_curly', './assets/portraits/chef_curly.png'],
    ['portrait_grandma', './assets/portraits/grandma.png'],
    ['portrait_vendor', './assets/portraits/vendor.png'],
    ['portrait_blacksmith', './assets/portraits/blacksmith.png'],
    ['portrait_mayor', './assets/portraits/mayor.png'],
    ['portrait_critic', './assets/portraits/critic.png'],
    ['portrait_driver', './assets/portraits/driver.png'],
    ['portrait_fisherman', './assets/portraits/fisherman.png'],
    ['portrait_student', './assets/portraits/student.png'],
    ['portrait_child_boy', './assets/portraits/child_boy.png'],
    ['portrait_child_girl', './assets/portraits/child_girl.png'],
    ['portrait_barrio_auntie', './assets/portraits/barrio_auntie.png'],
    // Front-Facing Orthographic Buildings & Barrio Residential Houses
    ['building_eatery', './assets/buildings/eatery.png'],
    ['building_coop', './assets/buildings/coop.png'],
    ['building_barn', './assets/buildings/barn.png'],
    ['building_prep_shed', './assets/buildings/prep_shed.png'],
    ['building_market', './assets/buildings/market.png'],
    ['building_blacksmith', './assets/buildings/blacksmith.png'],
    ['house_bahay_kubo', './assets/buildings/house_bahay_kubo.png'],
    ['house_mint', './assets/buildings/house_mint.png'],
    ['house_sarisari', './assets/buildings/house_sarisari.png'],
    ['house_bungalow', './assets/buildings/house_bungalow.png'],
    // Nature, Trees, Crisp Flora & Gemini World Props
    ['flora_mango_tree', './assets/nature/flora_mango_tree.png'],
    ['flora_bougainvillea', './assets/nature/flora_bougainvillea.png'],
    ['flora_hibiscus', './assets/nature/flora_hibiscus.png'],
    ['flora_sampaguita', './assets/nature/flora_sampaguita.png'],
    ['flora_fern', './assets/nature/flora_fern.png'],
    ['flora_grass_emerald', './assets/nature/flora_grass_emerald.png'],
    ['flora_grass_wildflower', './assets/nature/flora_grass_wildflower.png'],
    ['flora_daisy_marigold', './assets/nature/flora_daisy_marigold.png'],
    ['flora_mossy_boulder', './assets/nature/flora_mossy_boulder.png'],
    ['flora_flower_bed', './assets/nature/flora_flower_bed.png'],
    ['flora_vine_fence', './assets/nature/flora_vine_fence.png'],
    ['flora_bamboo_lantern', './assets/nature/flora_bamboo_lantern.png'],
    ['nature_palm', './assets/nature/palm_tree.png'],
    ['nature_tamarind', './assets/nature/tamarind_tree.png'],
    ['nature_bamboo', './assets/nature/bamboo_clump.png'],
    ['nature_ore', './assets/nature/iron_ore.png'],
    ['nature_river_ore', './assets/nature/river_ore_node.png'],
    ['nature_well', './assets/nature/farm_well.png'],
    ['nature_board', './assets/nature/notice_board.png'],
    ['prop_stove', './assets/nature/stove_clay.png'],
    ['prop_stove_brick', './assets/nature/stove_brick.png'],
    ['prop_stove_fiesta', './assets/nature/stove_fiesta.png'],
    ['prop_bed', './assets/nature/prop_bed.png'],
    ['prop_table', './assets/nature/prop_table.png'],
    ['prop_hardwood', './assets/nature/prop_hardwood.png'],
    ['nature_tree_narra', './assets/nature/tree_narra.png'],
    ['nature_tree_stump', './assets/nature/tree_stump.png'],
    ['nature_tree_banana_fruiting', './assets/nature/tree_banana_fruiting.png'],
    ['nature_tree_banana_empty', './assets/nature/tree_banana_empty.png'],
    ['nature_tree_tamarind_fruiting', './assets/nature/tree_tamarind_fruiting.png'],
    ['nature_tree_tamarind_empty', './assets/nature/tree_tamarind_empty.png'],
    ['nature_tree_coconut_fruiting', './assets/nature/tree_coconut_fruiting.png'],
    ['nature_tree_coconut_empty', './assets/nature/tree_coconut_empty.png'],
    ['nature_forage_kabute', './assets/nature/forage_kabute.png'],
    // Outdoor & Restaurant Decor (18 pieces)
    ['decor_banana', './assets/decor/banana_plant.png'],
    ['decor_hibiscus', './assets/decor/hibiscus_bush.png'],
    ['decor_hedge', './assets/decor/garden_hedge.png'],
    ['decor_scarecrow', './assets/decor/scarecrow.png'],
    ['decor_banga', './assets/decor/banga_jar.png'],
    ['decor_sign', './assets/decor/trail_sign.png'],
    ['decor_lamp', './assets/decor/lamp_post.png'],
    ['decor_bench', './assets/decor/plaza_bench.png'],
    ['decor_fiesta_arch', './assets/decor/fiesta_arch.png'],
    ['decor_fountain', './assets/decor/plaza_fountain.png'],
    ['decor_fountain_0', './assets/decor/plaza_fountain_0.png'],
    ['decor_fountain_1', './assets/decor/plaza_fountain_1.png'],
    ['decor_fountain_2', './assets/decor/plaza_fountain_2.png'],
    ['decor_fountain_3', './assets/decor/plaza_fountain_3.png'],
    ['fx_fire_0', './assets/fx/forge_fire_0.png'],
    ['fx_fire_1', './assets/fx/forge_fire_1.png'],
    ['fx_fire_2', './assets/fx/forge_fire_2.png'],
    ['fx_fire_3', './assets/fx/forge_fire_3.png'],
    ['fx_smoke_0', './assets/fx/smoke_0.png'],
    ['fx_smoke_1', './assets/fx/smoke_1.png'],
    ['decor_barrels', './assets/decor/market_barrels.png'],
    ['decor_marigold', './assets/decor/marigold_pot.png'],
    ['decor_fern_rock', './assets/decor/fern_rock.png'],
    ['decor_stump', './assets/decor/tree_stump.png'],
    ['decor_dock', './assets/decor/river_dock.png'],
    ['decor_reeds', './assets/decor/reeds_lilies.png'],
    ['decor_counter', './assets/decor/serving_counter.png'],
    ['decor_stool', './assets/decor/dining_stool.png'],
    // Karinderya Interior Decor (6 pieces)
    ['decor_wall_panel', './assets/decor/wall_panel.png'],
    ['decor_turo_display', './assets/decor/turo_display.png'],
    ['decor_spice_rack', './assets/decor/spice_rack.png'],
    ['decor_chalkboard', './assets/decor/chalkboard.png'],
    ['decor_banig_rug', './assets/decor/banig_rug.png'],
    ['decor_indoor_plant', './assets/decor/indoor_plant.png'],
    // Dishes
    ['dish_chicken_adobo', './assets/dishes/chicken_adobo.png'],
    ['dish_pork_sinigang', './assets/dishes/pork_sinigang.png'],
    ['dish_lumpiang_shanghai', './assets/dishes/lumpiang_shanghai.png'],
    ['dish_turon', './assets/dishes/turon.png'],
    ['dish_ginataang_kabute', './assets/dishes/ginataang_kabute.png'],
    ['dish_inihaw_liempo', './assets/dishes/inihaw_liempo.png'],
    ['dish_sizzling_sisig', './assets/dishes/sizzling_sisig.png'],
    ['dish_halo_halo', './assets/dishes/halo_halo.png'],
    ['dish_lechon_kawali', './assets/dishes/lechon_kawali.png'],
    // World Pickup & Modal Items (complete set)
    ['item_seed_garlic', './assets/items/seed_garlic.png'],
    ['item_seed_water_spinach', './assets/items/seed_water_spinach.png'],
    ['item_seed_onion', './assets/items/seed_onion.png'],
    ['item_seed_chili', './assets/items/seed_chili.png'],
    ['item_seed_sweet_yam', './assets/items/seed_sweet_yam.png'],
    ['item_seed_calamansi', './assets/items/seed_calamansi.png'],
    ['item_tamarind', './assets/items/tamarind.png'],
    ['item_coconut', './assets/items/coconut.png'],
    ['item_river_clam', './assets/items/river_clam.png'],
    ['item_saba_banana', './assets/items/saba_banana.png'],
    ['item_kabute', './assets/items/kabute.png'],
    ['item_bamboo', './assets/items/bamboo.png'],
    ['item_hardwood', './assets/items/hardwood.png'],
    ['item_iron_scrap', './assets/items/iron_scrap.png'],
    ['item_river_ore', './assets/items/river_ore.png'],
    ['item_egg', './assets/items/egg.png'],
    ['item_milk', './assets/items/milk.png'],
    ['item_garlic', './assets/items/garlic.png'],
    ['item_water_spinach', './assets/items/water_spinach.png'],
    ['item_onion', './assets/items/onion.png'],
    ['item_chili_pepper', './assets/items/chili_pepper.png'],
    ['item_sweet_yam', './assets/items/sweet_yam.png'],
    ['item_calamansi', './assets/items/calamansi.png'],
    ['item_chicken_meat', './assets/items/chicken_meat.png'],
    ['item_pork', './assets/items/pork.png'],
    ['item_pork_belly', './assets/items/pork_belly.png'],
    ['item_pork_skewer', './assets/items/pork_skewer.png'],
    ['item_golden_skillet', './assets/items/golden_skillet.png'],
    ['item_crab_meat', './assets/items/crab_meat.png'],
    ['item_crab_shell', './assets/items/crab_shell.png'],
    ['item_animal_feed', './assets/items/animal_feed.png'],
    ['item_soy_sauce', './assets/items/soy_sauce.png'],
    ['item_vinegar', './assets/items/vinegar.png'],
    ['item_cooking_oil', './assets/items/cooking_oil.png'],
    ['item_lumpia_wrapper', './assets/items/lumpia_wrapper.png'],
    ['item_shaved_ice', './assets/items/shaved_ice.png'],
    ['item_tool_hoe', './assets/items/tool_hoe.png'],
    ['item_tool_hoe_iron', './assets/items/tool_hoe_iron.png'],
    ['item_tool_hoe_steel', './assets/items/tool_hoe_steel.png'],
    ['item_tool_water', './assets/items/tool_water.png'],
    ['item_tool_water_copper', './assets/items/tool_water_copper.png'],
    ['item_tool_water_steel', './assets/items/tool_water_steel.png'],
    ['item_weapon_spear', './assets/items/weapon_spear.png'],
    ['item_weapon_machete', './assets/items/weapon_machete.png'],
    ['item_weapon_cleaver', './assets/items/weapon_cleaver.png'],
    // v20 drop-in tool, fish, dish & wearable keys (zero-404 stand-ins until V20_BANANA_ASSETS_READY)
    ['item_tool_axe', V20_ICON_PATHS.tool_axe],
    ['item_tool_axe_iron', V20_ICON_PATHS.tool_axe_iron],
    ['item_tool_axe_steel', V20_ICON_PATHS.tool_axe_steel],
    ['item_tool_pickaxe', V20_ICON_PATHS.tool_pickaxe],
    ['item_tool_pickaxe_iron', V20_ICON_PATHS.tool_pickaxe_iron],
    ['item_tool_pickaxe_steel', V20_ICON_PATHS.tool_pickaxe_steel],
    ['item_tool_rod', V20_ICON_PATHS.tool_rod],
    ['item_tool_rod_iron', V20_ICON_PATHS.tool_rod_iron],
    ['item_tool_rod_steel', V20_ICON_PATHS.tool_rod_steel],
    ['item_fish_bangus', V20_ICON_PATHS.fish_bangus],
    ['item_fish_tilapia', V20_ICON_PATHS.fish_tilapia],
    ['item_fish_sugpo', V20_ICON_PATHS.fish_sugpo],
    ['dish_sinigang_bangus', V20_ICON_PATHS.sinigang_bangus],
    ['equip_hat_toque', V20_ICON_PATHS.hat_toque],
    ['equip_hat_salakot', V20_ICON_PATHS.hat_salakot],
    ['equip_hat_bandana', V20_ICON_PATHS.hat_bandana],
    ['equip_hat_fiesta_crown', V20_ICON_PATHS.hat_fiesta_crown],
    ['equip_boots_tsinelas', V20_ICON_PATHS.boots_tsinelas],
    ['equip_boots_leather', V20_ICON_PATHS.boots_leather],
    ['equip_boots_panday', V20_ICON_PATHS.boots_panday],
    ['equip_ring_glow', V20_ICON_PATHS.ring_glow],
    ['equip_ring_magnet', V20_ICON_PATHS.ring_magnet],
    ['equip_ring_ember', V20_ICON_PATHS.ring_ember],
    ['equip_ring_harvest', V20_ICON_PATHS.ring_harvest],
    ['equip_ring_pearl', V20_ICON_PATHS.ring_pearl],
  ];

  for (const [key, url] of images) {
    scene.load.image(key, url);
    if (
      key.startsWith('portrait_') ||
      key.startsWith('dish_') ||
      key.startsWith('item_') ||
      key.startsWith('equip_') ||
      key.startsWith('building_') ||
      key.startsWith('animal_') ||
      key === 'nature_well' ||
      key === 'nature_river_ore' ||
      key.startsWith('prop_stove')
    ) {
      if (V20_BANANA_ASSETS_READY || !key.startsWith('equip_')) {
        registerUiTexturePath(url, key);
      }
    }
  }

  // Conditionally load dedicated v20 Gemini Nano Banana action sheets, hat overlays, & 4f FX once dropped in
  if (V20_BANANA_ASSETS_READY) {
    scene.load.spritesheet('chef_classic_action_sheet', V20_OPTIONAL_OVERLAY_PATHS.chefClassicAction, {
      frameWidth: 88,
      frameHeight: 88,
    });
    scene.load.spritesheet('chef_female_action_sheet', V20_OPTIONAL_OVERLAY_PATHS.chefFemaleAction, {
      frameWidth: 88,
      frameHeight: 88,
    });
    scene.load.spritesheet('chef_bandana_action_sheet', V20_OPTIONAL_OVERLAY_PATHS.chefBandanaAction, {
      frameWidth: 88,
      frameHeight: 88,
    });
    scene.load.spritesheet('chef_curly_action_sheet', V20_OPTIONAL_OVERLAY_PATHS.chefCurlyAction, {
      frameWidth: 88,
      frameHeight: 88,
    });
    scene.load.image('wear_hat_salakot', V20_OPTIONAL_OVERLAY_PATHS.wearHatSalakot);
    scene.load.image('wear_hat_bandana', V20_OPTIONAL_OVERLAY_PATHS.wearHatBandana);
    scene.load.image('wear_hat_fiesta_crown', V20_OPTIONAL_OVERLAY_PATHS.wearHatFiestaCrown);
    for (const sheet of V20_OPTIONAL_FX_SHEETS) {
      for (let i = 0; i < sheet.count; i++) {
        scene.load.image(`${sheet.prefix}_${i}`, `${sheet.dir}/${sheet.prefix}_${i}.png`);
      }
    }
  }
}

export function generateSeamlessTilesAndProps(scene: Phaser.Scene): void {
  const makeFx = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    if (scene.textures.exists(key)) return;
    const canvas = scene.textures.createCanvas(key, w, h);
    if (!canvas) return;
    draw(canvas.getContext());
    canvas.refresh();
  };

  // Layer 1: Warm olive-umber Contact AO shadow ellipse (never muddy gray!)
  makeFx('fx_shadow', 32, 12, (c) => {
    const grad = c.createRadialGradient(16, 6, 3, 16, 6, 15);
    grad.addColorStop(0, 'rgba(34, 30, 14, 0.42)');
    grad.addColorStop(0.68, 'rgba(38, 34, 15, 0.24)');
    grad.addColorStop(1, 'rgba(38, 34, 15, 0)');
    c.fillStyle = grad;
    c.beginPath();
    c.ellipse(16, 6, 15, 5.2, 0, 0, Math.PI * 2);
    c.fill();
  });

  // Layer 2: Soft 40-deg directional ground cast shadow (upper-left sun -> lower-right shadow)
  makeFx('fx_cast_shadow', 48, 18, (c) => {
    const grad = c.createRadialGradient(24, 9, 4, 24, 9, 23);
    grad.addColorStop(0, 'rgba(40, 44, 18, 0.28)');
    grad.addColorStop(0.65, 'rgba(42, 46, 18, 0.14)');
    grad.addColorStop(1, 'rgba(42, 46, 18, 0)');
    c.fillStyle = grad;
    c.beginPath();
    c.ellipse(24, 9, 22, 8, 0, 0, Math.PI * 2);
    c.fill();
  });

  // Tight rounded-rect foundation shadow for orthographic houses & farm buildings
  makeFx('fx_building_shadow', 96, 22, (c) => {
    const drawPill = (x: number, y: number, w: number, h: number, r: number, color: string) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(x + r, y);
      c.lineTo(x + w - r, y);
      c.quadraticCurveTo(x + w, y, x + w, y + r);
      c.lineTo(x + w, y + h - r);
      c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      c.lineTo(x + r, y + h);
      c.quadraticCurveTo(x, y + h, x, y + h - r);
      c.lineTo(x, y + r);
      c.quadraticCurveTo(x, y, x + r, y);
      c.closePath();
      c.fill();
    };
    drawPill(4, 5, 90, 15, 7, 'rgba(38, 42, 16, 0.18)');
    drawPill(5, 3, 86, 12, 5, 'rgba(34, 30, 14, 0.30)');
    drawPill(8, 2, 80, 7, 3, 'rgba(30, 22, 10, 0.36)');
  });

  // Soft warm earthy dirt apron to ground Barrio houses & placed farm buildings into grass
  makeFx('fx_dirt_apron', 96, 36, (c) => {
    const grad = c.createRadialGradient(48, 18, 12, 48, 18, 46);
    grad.addColorStop(0, 'rgba(172, 124, 68, 0.44)');
    grad.addColorStop(0.65, 'rgba(160, 112, 56, 0.22)');
    grad.addColorStop(1, 'rgba(160, 112, 56, 0)');
    c.fillStyle = grad;
    c.beginPath();
    c.ellipse(48, 18, 46, 16, 0, 0, Math.PI * 2);
    c.fill();
  });

  // Feathered radial warm light pool for BlendModes.ADD on lamps, windows, forge hearth & fireflies
  makeFx('fx_light_glow', 64, 64, (c) => {
    const grad = c.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, 'rgba(255, 240, 190, 0.85)');
    grad.addColorStop(0.32, 'rgba(255, 198, 96, 0.46)');
    grad.addColorStop(0.68, 'rgba(255, 152, 58, 0.14)');
    grad.addColorStop(1, 'rgba(255, 132, 40, 0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 64, 64);
  });

  // Crisp 1px pixel-art concentric water ripple ring (Plaza Fountain basins, pier pilings & fish)
  makeFx('fx_water_ripple', 18, 8, (c) => {
    c.fillStyle = 'rgba(232, 252, 255, 0.82)';
    c.fillRect(4, 0, 10, 1);
    c.fillRect(2, 1, 2, 1);
    c.fillRect(14, 1, 2, 1);
    c.fillRect(1, 2, 1, 4);
    c.fillRect(16, 2, 1, 4);
    c.fillRect(2, 6, 2, 1);
    c.fillRect(14, 6, 2, 1);
    c.fillRect(4, 7, 10, 1);
  });

  // 8x4 silver-teal leaping river fish silhouette
  makeFx('fx_fish', 8, 4, (c) => {
    c.fillStyle = '#d4f6ff';
    c.fillRect(2, 1, 4, 2);
    c.fillStyle = '#ffffff';
    c.fillRect(3, 1, 2, 1);
    c.fillStyle = '#6fb8cc';
    c.fillRect(0, 0, 2, 1);
    c.fillRect(0, 3, 2, 1);
    c.fillRect(1, 1, 1, 2);
    c.fillRect(6, 1, 2, 2);
  });

  // 10x10 golden downward pixel chevron for diegetic interactable targeting
  makeFx('fx_pointer', 10, 10, (c) => {
    const rows = [
      '..........',
      '.########.',
      '#GGGGGGGG#',
      '#GYYYYYYG#',
      '.#GYYYYG#.',
      '..#GYYG#..',
      '...#GG#...',
      '....##....',
      '..........',
      '..........',
    ];
    const pal: Record<string, string> = {
      '#': '#2b1810',
      G: '#d89b2b',
      Y: '#fff0a8',
    };
    rows.forEach((r, y) => {
      [...r].forEach((ch, x) => {
        if (pal[ch]) {
          c.fillStyle = pal[ch];
          c.fillRect(x, y, 1, 1);
        }
      });
    });
  });

  // 6x6 warm ivory-gold pixel sparkle
  makeFx('fx_sparkle', 6, 6, (c) => {
    c.fillStyle = '#fff5cc';
    c.fillRect(2, 0, 2, 6);
    c.fillRect(0, 2, 6, 2);
    c.fillStyle = '#ffffff';
    c.fillRect(2, 2, 2, 2);
  });

  // 8x6 2-frame flapping pixel butterfly (wings open / wings angled)
  makeFx('fx_butterfly_0', 8, 6, (c) => {
    c.fillStyle = '#fff0b8';
    c.fillRect(0, 0, 3, 3);
    c.fillRect(5, 0, 3, 3);
    c.fillStyle = '#f5be4f';
    c.fillRect(1, 3, 2, 2);
    c.fillRect(5, 3, 2, 2);
    c.fillStyle = '#7c4d2e';
    c.fillRect(3, 1, 2, 3);
  });
  makeFx('fx_butterfly_1', 8, 6, (c) => {
    c.fillStyle = '#fff0b8';
    c.fillRect(1, 0, 2, 3);
    c.fillRect(5, 0, 2, 3);
    c.fillStyle = '#f5be4f';
    c.fillRect(2, 3, 1, 1);
    c.fillRect(5, 3, 1, 1);
    c.fillStyle = '#7c4d2e';
    c.fillRect(3, 2, 2, 2);
  });

  // 6x4 warm forest leaf silhouette
  makeFx('fx_leaf', 6, 4, (c) => {
    c.fillStyle = '#74a846';
    c.fillRect(1, 0, 4, 2);
    c.fillRect(0, 1, 5, 2);
    c.fillStyle = '#a4c960';
    c.fillRect(2, 1, 2, 1);
    c.fillStyle = '#4e752c';
    c.fillRect(4, 2, 2, 1);
  });

  // 8x8 translucent pixel steam puff
  makeFx('fx_steam', 8, 8, (c) => {
    c.fillStyle = 'rgba(255, 248, 232, 0.55)';
    c.fillRect(2, 1, 4, 5);
    c.fillRect(1, 2, 6, 3);
    c.fillStyle = 'rgba(255, 255, 255, 0.72)';
    c.fillRect(3, 2, 2, 2);
  });

  // 10x10 warm wheat/grain icon (quiet diegetic hungry indicator)
  makeFx('fx_feed_pip', 10, 10, (c) => {
    const rows = [
      '...####...',
      '..#YYYY#..',
      '.#Y#YY#Y#.',
      '.#YY##YY#.',
      '..#GGGG#..',
      '..#YGGY#..',
      '..#GGGG#..',
      '...#GG#...',
      '....##....',
      '..........',
    ];
    const pal: Record<string, string> = {
      '#': '#2b1810',
      Y: '#ffe07a',
      G: '#c98e29',
    };
    rows.forEach((r, y) => {
      [...r].forEach((ch, x) => {
        if (pal[ch]) {
          c.fillStyle = pal[ch];
          c.fillRect(x, y, 1, 1);
        }
      });
    });
  });

  // 18x14 warm parchment NPC talking speech bubbles with cycling '.' / '..' / '...' dots
  for (let frame = 0; frame < 3; frame++) {
    makeFx(`fx_talk_${frame}`, 18, 14, (c) => {
      // Rounded warm-umber border
      c.fillStyle = '#2b1810';
      c.fillRect(2, 0, 14, 10);
      c.fillRect(1, 1, 16, 8);
      c.fillRect(0, 2, 18, 6);
      // Small downward pointer tail
      c.fillRect(6, 10, 4, 1);
      c.fillRect(7, 11, 2, 1);
      c.fillRect(7, 12, 1, 1);

      // Warm parchment fill
      c.fillStyle = '#fff5df';
      c.fillRect(2, 1, 14, 8);
      c.fillRect(1, 2, 16, 6);
      c.fillRect(7, 9, 2, 1);
      c.fillRect(7, 10, 1, 1);

      // Soft bottom bevel shading
      c.fillStyle = '#ead8b8';
      c.fillRect(2, 8, 14, 1);
      c.fillRect(7, 9, 2, 1);

      // Cycling speech dots
      const dotX = [4, 8, 12];
      for (let d = 0; d < 3; d++) {
        c.fillStyle = d <= frame ? '#5c371f' : '#dcc6a1';
        c.fillRect(dotX[d], 4, 2, 2);
      }
    });
  }

  // 4x10 sleek 1px slanted translucent rain dash (top-right -> bottom-left)
  makeFx('fx_rain_dash', 4, 10, (c) => {
    c.fillStyle = 'rgba(205, 232, 255, 0.35)';
    c.fillRect(3, 0, 1, 2);
    c.fillStyle = 'rgba(220, 240, 255, 0.72)';
    c.fillRect(2, 2, 1, 3);
    c.fillStyle = 'rgba(182, 222, 255, 0.85)';
    c.fillRect(1, 5, 1, 3);
    c.fillStyle = 'rgba(255, 255, 255, 0.92)';
    c.fillRect(0, 8, 1, 2);
  });

  // 6x3 delicate horizontal ground rain ripple ring
  makeFx('fx_rain_ripple', 6, 3, (c) => {
    c.fillStyle = 'rgba(218, 242, 255, 0.65)';
    c.fillRect(1, 0, 4, 1);
    c.fillRect(0, 1, 1, 1);
    c.fillRect(5, 1, 1, 1);
    c.fillRect(1, 2, 4, 1);
  });

  // Soft multi-lobe cumulus cloud shadow for drifting outdoor cloud cover
  makeFx('fx_cloud_shadow', 96, 56, (c) => {
    const lobes = [
      [34, 30, 26, 17],
      [54, 26, 28, 19],
      [66, 32, 22, 15],
      [44, 34, 30, 16],
    ];
    for (const [cx, cy, rx, ry] of lobes) {
      const grad = c.createRadialGradient(cx, cy, 4, cx, cy, rx);
      grad.addColorStop(0, 'rgba(22, 30, 20, 0.24)');
      grad.addColorStop(0.65, 'rgba(22, 30, 20, 0.14)');
      grad.addColorStop(1, 'rgba(22, 30, 20, 0)');
      c.fillStyle = grad;
      c.beginPath();
      c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      c.fill();
    }
  });

  // 10x6 2-frame flapping pixel bird (neutral cream/brown-edge silhouette, tint for Maya sparrow or coastal tern)
  makeFx('fx_bird_0', 10, 6, (c) => {
    c.fillStyle = '#3b2113';
    c.fillRect(0, 1, 2, 1);
    c.fillRect(8, 1, 2, 1);
    c.fillStyle = '#e8dcc8';
    c.fillRect(1, 2, 3, 1);
    c.fillRect(6, 2, 3, 1);
    c.fillRect(3, 3, 4, 1);
    c.fillStyle = '#ffffff';
    c.fillRect(4, 3, 2, 1);
    c.fillStyle = '#3b2113';
    c.fillRect(4, 4, 2, 1);
  });
  makeFx('fx_bird_1', 10, 6, (c) => {
    c.fillStyle = '#3b2113';
    c.fillRect(0, 4, 2, 1);
    c.fillRect(8, 4, 2, 1);
    c.fillStyle = '#e8dcc8';
    c.fillRect(1, 3, 3, 1);
    c.fillRect(6, 3, 3, 1);
    c.fillRect(3, 2, 4, 1);
    c.fillStyle = '#ffffff';
    c.fillRect(4, 2, 2, 1);
    c.fillStyle = '#3b2113';
    c.fillRect(4, 3, 2, 1);
  });

  // Downward-flaring warm trapezoidal lantern light cone for BlendModes.ADD interior beams
  makeFx('fx_light_cone', 48, 72, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, 72);
    grad.addColorStop(0, 'rgba(255, 224, 140, 0.56)');
    grad.addColorStop(0.55, 'rgba(255, 204, 108, 0.22)');
    grad.addColorStop(1, 'rgba(255, 186, 84, 0)');
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(18, 0);
    c.lineTo(30, 0);
    c.lineTo(48, 72);
    c.lineTo(0, 72);
    c.closePath();
    c.fill();
  });

  // 9x8 crisp pixel-art heart (petted/fed livestock & delighted Karinderya guests)
  makeFx('fx_heart', 9, 8, (c) => {
    const rows = [
      '.##...##.',
      '#RR#.#RR#',
      '#WWR#RRR#',
      '#WRRRRRR#',
      '.#RRRRR#.',
      '..#RRR#..',
      '...#R#...',
      '....#....',
    ];
    const pal: Record<string, string> = {
      '#': '#2b1810',
      R: '#ee5b5b',
      W: '#ffb8b8',
    };
    rows.forEach((r, y) => {
      [...r].forEach((ch, x) => {
        if (pal[ch]) {
          c.fillStyle = pal[ch];
          c.fillRect(x, y, 1, 1);
        }
      });
    });
  });

  // 24x16 exact 2.00x floating lotus lily pad (world display 12x8)
  makeFx('fx_lily_pad', 24, 16, (c) => {
    const drawPx = (x: number, y: number, w: number, h: number, col: string) => {
      c.fillStyle = col;
      c.fillRect(x * 2, y * 2, w * 2, h * 2);
    };
    // Subtle dark submerged rim
    drawPx(2, 1, 8, 1, '#24593e');
    drawPx(1, 2, 10, 4, '#24593e');
    drawPx(2, 6, 8, 1, '#24593e');
    // Outer deep green pad
    drawPx(2, 2, 8, 4, '#2e6e48');
    drawPx(3, 1, 6, 6, '#2e6e48');
    // Sunlit inner pad body
    drawPx(3, 2, 6, 3, '#5ea153');
    drawPx(2, 3, 7, 2, '#5ea153');
    drawPx(4, 2, 3, 1, '#84c966');
    // Classic V-notch cutout showing turquoise river water
    drawPx(8, 3, 3, 1, '#3aaec0');
    drawPx(9, 2, 2, 1, '#2f8ea4');
    // Tiny 3px pink lotus blossom
    drawPx(3, 2, 2, 1, '#f598b6');
    drawPx(4, 1, 1, 1, '#ffd6e4');
    drawPx(4, 2, 1, 1, '#ffe88a');
  });

  // 28x20 feathered warm golden rectangular window glow for BlendModes.ADD Barrio houses
  makeFx('fx_window_glow', 28, 20, (c) => {
    const grad = c.createRadialGradient(14, 10, 2, 14, 10, 14);
    grad.addColorStop(0, 'rgba(255, 224, 132, 0.88)');
    grad.addColorStop(0.55, 'rgba(255, 198, 92, 0.45)');
    grad.addColorStop(1, 'rgba(255, 174, 68, 0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 28, 20);
  });
}
