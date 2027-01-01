export const MINIGAME_SPRITE_KEYS = [
  // 5 close-up Chef RPG stations
  'station_palayok',
  'station_counter',
  'station_kawali',
  'station_kaskasan',
  'station_kaldero',
  // Flames, utensils & core food states
  'flame_1',
  'flame_2',
  'flame_3',
  'fx_oil_splash',
  'tool_cleaver',
  'tool_ladle',
  'tool_skimmer',
  'tool_lever_hand',
  'food_adobo_piece',
  'food_lumpia_raw',
  'food_lumpia_fried',
  'food_pork_raw',
  'food_pork_searing',
  'food_lechon_crispy',
  'food_sisig_pile',
  'food_ube_flan',
  // Ingredients & transformation stages
  'ing_sisig_whole',
  'ing_sisig_sliced',
  'ing_sisig_skillet',
  'ing_calamansi_egg',
  'ing_pork_cubes',
  'ing_tamarind',
  'ing_kangkong',
  'ing_chili_tomato',
  'ing_lumpia_flat',
  'ing_lumpia_folded',
  'ing_turon_flat',
  'ing_oil_froth',
  'ing_adobo_raw',
  'ing_adobo_cooked',
  'ing_crispy_garlic',
  'ing_suka_dip',
  // Halo-Halo streams, glass layers, toppings & bowls
  'hh_stream_ice',
  'hh_stream_milk',
  'hh_stream_ube',
  'hh_stream_arnibal',
  'hh_layer_beans',
  'hh_layer_coco',
  'hh_layer_ube',
  'hh_layer_ice',
  'hh_peak_milk',
  'hh_leche_flan',
  'hh_ube_scoop',
  'hh_pinipig_cherry',
  'hh_bowl_ube',
  'hh_bowl_coco',
  'hh_pitcher_milk',
  'hh_scoop_ice',
  // Pixel arrows, FX, hit stamps & HUD ornaments
  'arrow_left',
  'arrow_up',
  'arrow_right',
  'arrow_down',
  'fx_steam',
  'fx_slash_arc',
  'fx_broth_splash',
  'fx_sizzle_sparks',
  'stamp_perfect',
  'stamp_great',
  'stamp_good',
  'stamp_miss',
  'ui_star_gold',
  'ui_star_empty',
  'ui_bell',
  'ui_corner_bracket',
] as const;

export type MinigameSpriteKey = (typeof MINIGAME_SPRITE_KEYS)[number];

const spriteMap: Partial<Record<MinigameSpriteKey, HTMLImageElement>> = {};
let loadPromise: Promise<void> | null = null;

export function preloadMinigameSprites(): Promise<void> {
  if (loadPromise) return loadPromise;
  loadPromise = Promise.all(
    MINIGAME_SPRITE_KEYS.map(
      (key) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.decoding = 'async';
          img.onload = () => {
            spriteMap[key] = img;
            resolve();
          };
          img.onerror = () => resolve();
          img.src = `./assets/minigame/${key}.png`;
        })
    )
  ).then(() => undefined);
  return loadPromise;
}

export function getMgSprite(key: MinigameSpriteKey): HTMLImageElement | undefined {
  const im = spriteMap[key];
  return im && im.complete && im.naturalWidth > 0 ? im : undefined;
}
