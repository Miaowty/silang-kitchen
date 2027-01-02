/**
 * Drop-in art manifest for v20 Gemini Nano Banana assets.
 *
 * Flip `V20_BANANA_ASSETS_READY` to `true` once the 12 sheets from
 * `v20_gemini_banana_prompts.md` are sliced into `public/assets/`.
 * While `false`, every new tool, fish, dish, and wearable icon maps to an
 * existing Nano Banana PNG already shipped in `public/assets/` (zero 404s,
 * zero procedural coder-art placeholders).
 */
export const V20_BANANA_ASSETS_READY = false;

export const V20_STANDIN_PATHS = {
  // Upgraded tools (Axe, Pickaxe, Fishing Rod)
  tool_axe: './assets/items/weapon_machete.png',
  tool_axe_iron: './assets/items/weapon_cleaver.png',
  tool_axe_steel: './assets/items/weapon_cleaver.png',
  tool_pickaxe: './assets/items/tool_hoe.png',
  tool_pickaxe_iron: './assets/items/tool_hoe_iron.png',
  tool_pickaxe_steel: './assets/items/tool_hoe_steel.png',
  tool_rod: './assets/items/weapon_spear.png',
  tool_rod_iron: './assets/items/weapon_spear.png',
  tool_rod_steel: './assets/items/weapon_spear.png',

  // Riverbank fish & dish
  fish_bangus: './assets/items/crab_meat.png',
  fish_tilapia: './assets/items/river_clam.png',
  fish_sugpo: './assets/items/crab_shell.png',
  sinigang_bangus: './assets/dishes/pork_sinigang.png',

  // Wearables (4 Hats, 3 Boots, 5 Rings)
  hat_toque: './assets/portraits/chef.png',
  hat_salakot: './assets/items/bamboo.png',
  hat_bandana: './assets/portraits/chef_bandana.png',
  hat_fiesta_crown: './assets/items/golden_skillet.png',
  boots_tsinelas: './assets/items/hardwood.png',
  boots_leather: './assets/items/iron_scrap.png',
  boots_panday: './assets/items/river_ore.png',
  ring_glow: './assets/items/calamansi.png',
  ring_magnet: './assets/items/iron_scrap.png',
  ring_ember: './assets/items/chili_pepper.png',
  ring_harvest: './assets/items/sweet_yam.png',
  ring_pearl: './assets/items/river_clam.png',
} as const;

export const V20_FINAL_PATHS: Record<keyof typeof V20_STANDIN_PATHS, string> = {
  tool_axe: './assets/items/tool_axe.png',
  tool_axe_iron: './assets/items/tool_axe_iron.png',
  tool_axe_steel: './assets/items/tool_axe_steel.png',
  tool_pickaxe: './assets/items/tool_pickaxe.png',
  tool_pickaxe_iron: './assets/items/tool_pickaxe_iron.png',
  tool_pickaxe_steel: './assets/items/tool_pickaxe_steel.png',
  tool_rod: './assets/items/tool_rod.png',
  tool_rod_iron: './assets/items/tool_rod_iron.png',
  tool_rod_steel: './assets/items/tool_rod_steel.png',
  fish_bangus: './assets/items/fish_bangus.png',
  fish_tilapia: './assets/items/fish_tilapia.png',
  fish_sugpo: './assets/items/fish_sugpo.png',
  sinigang_bangus: './assets/dishes/sinigang_bangus.png',
  hat_toque: './assets/equips/hat_toque.png',
  hat_salakot: './assets/equips/hat_salakot.png',
  hat_bandana: './assets/equips/hat_bandana.png',
  hat_fiesta_crown: './assets/equips/hat_fiesta_crown.png',
  boots_tsinelas: './assets/equips/boots_tsinelas.png',
  boots_leather: './assets/equips/boots_leather.png',
  boots_panday: './assets/equips/boots_panday.png',
  ring_glow: './assets/equips/ring_glow.png',
  ring_magnet: './assets/equips/ring_magnet.png',
  ring_ember: './assets/equips/ring_ember.png',
  ring_harvest: './assets/equips/ring_harvest.png',
  ring_pearl: './assets/equips/ring_pearl.png',
};

export const V20_ICON_PATHS: Record<keyof typeof V20_STANDIN_PATHS, string> =
  V20_BANANA_ASSETS_READY ? V20_FINAL_PATHS : V20_STANDIN_PATHS;

export const V20_OPTIONAL_OVERLAY_PATHS = {
  wearHatSalakot: './assets/equips/wear_hat_salakot.png',
  wearHatBandana: './assets/equips/wear_hat_bandana.png',
  wearHatFiestaCrown: './assets/equips/wear_hat_fiesta_crown.png',
  chefClassicAction: './assets/sprites/chef_classic_action_sheet.png',
  chefFemaleAction: './assets/sprites/chef_female_action_sheet.png',
  chefBandanaAction: './assets/sprites/chef_bandana_action_sheet.png',
  chefCurlyAction: './assets/sprites/chef_curly_action_sheet.png',
} as const;

export const V20_OPTIONAL_FX_SHEETS: ReadonlyArray<{
  prefix: string;
  count: number;
  dir: string;
}> = [
  { prefix: 'fx_slash', count: 4, dir: './assets/fx' },
  { prefix: 'fx_water_splash', count: 4, dir: './assets/fx' },
  { prefix: 'fx_dirt_poof', count: 4, dir: './assets/fx' },
  { prefix: 'fx_anvil_spark', count: 4, dir: './assets/fx' },
  { prefix: 'fx_fish_ripple', count: 4, dir: './assets/fx' },
];
