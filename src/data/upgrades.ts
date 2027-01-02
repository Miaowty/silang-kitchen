import { V20_ICON_PATHS } from '../assets/v20ArtPaths';
import type { UpgradeStepDef, UpgradeTrack } from '../types/game';

export const UPGRADE_TRACK_META: Record<
  UpgradeTrack,
  { label: string; tierNames: Record<1 | 2 | 3, string>; icon: Record<1 | 2 | 3, string> }
> = {
  hoe: {
    label: 'Farming Hoe',
    tierNames: { 1: 'Rusty Hoe', 2: 'Iron Hoe', 3: 'Steel Hoe' },
    icon: {
      1: './assets/items/tool_hoe.png',
      2: './assets/items/tool_hoe_iron.png',
      3: './assets/items/tool_hoe_steel.png',
    },
  },
  watering_can: {
    label: 'Watering Can',
    tierNames: { 1: 'Tin Can', 2: 'Copper Can', 3: 'Steel Can' },
    icon: {
      1: './assets/items/tool_water.png',
      2: './assets/items/tool_water_copper.png',
      3: './assets/items/tool_water_steel.png',
    },
  },
  axe: {
    label: 'Woodcutter Axe',
    tierNames: { 1: 'Bamboo Hatchet', 2: 'Iron Palakol', 3: 'Steel Palakol' },
    icon: {
      1: V20_ICON_PATHS.tool_axe,
      2: V20_ICON_PATHS.tool_axe_iron,
      3: V20_ICON_PATHS.tool_axe_steel,
    },
  },
  pickaxe: {
    label: 'Ore Pickaxe',
    tierNames: { 1: 'Rusty Pickaxe', 2: 'Iron Pickaxe', 3: 'Steel Pickaxe' },
    icon: {
      1: V20_ICON_PATHS.tool_pickaxe,
      2: V20_ICON_PATHS.tool_pickaxe_iron,
      3: V20_ICON_PATHS.tool_pickaxe_steel,
    },
  },
  weapon: {
    label: 'Hunting Weapon',
    tierNames: { 1: 'Bamboo Spear', 2: 'Iron Machete', 3: 'Master Cleaver' },
    icon: {
      1: './assets/items/weapon_spear.png',
      2: './assets/items/weapon_machete.png',
      3: './assets/items/weapon_cleaver.png',
    },
  },
  fishing_rod: {
    label: 'Fishing Rod',
    tierNames: { 1: 'Bamboo Rod', 2: 'Fiberglass Rod', 3: 'Bay Master Rod' },
    icon: {
      1: V20_ICON_PATHS.tool_rod,
      2: V20_ICON_PATHS.tool_rod_iron,
      3: V20_ICON_PATHS.tool_rod_steel,
    },
  },
  stove: {
    label: 'Kitchen Stove',
    tierNames: { 1: 'Clay Stove', 2: 'Brick Hearth', 3: 'Fiesta Range' },
    icon: {
      1: './assets/nature/stove_clay.png',
      2: './assets/nature/stove_brick.png',
      3: './assets/nature/stove_fiesta.png',
    },
  },
  eatery_coop: {
    label: 'Dining & Coop',
    tierNames: { 1: '2 Tables / 2 Animals', 2: '3 Tables / 4 Animals', 3: '4 Tables / 6 Animals' },
    icon: {
      1: './assets/buildings/coop.png',
      2: './assets/buildings/coop.png',
      3: './assets/buildings/eatery.png',
    },
  },
};

export const UPGRADE_STEPS: UpgradeStepDef[] = [
  // Hoe
  {
    track: 'hoe',
    targetTier: 2,
    name: 'Iron Hoe',
    benefit: 'Tills up to 1×3 (Hold to Charge) and uses 20% less stamina.',
    icon: './assets/items/tool_hoe_iron.png',
    forgeCost: { pesos: 120, materials: { iron_scrap: 3, hardwood: 2 } },
    buyoutCost: 340,
  },
  {
    track: 'hoe',
    targetTier: 3,
    name: 'Steel Hoe',
    benefit: 'Tills up to 1×5 (Hold to Charge) and uses 40% less stamina.',
    icon: './assets/items/tool_hoe_steel.png',
    forgeCost: { pesos: 260, materials: { river_ore: 4, hardwood: 3 } },
    buyoutCost: 680,
  },
  // Watering Can
  {
    track: 'watering_can',
    targetTier: 2,
    name: 'Copper Can',
    benefit: 'Waters up to 1×3 (Hold to Charge) and holds 24 water.',
    icon: './assets/items/tool_water_copper.png',
    forgeCost: { pesos: 130, materials: { iron_scrap: 3, bamboo: 2 } },
    buyoutCost: 360,
  },
  {
    track: 'watering_can',
    targetTier: 3,
    name: 'Steel Can',
    benefit: 'Waters up to a 3×3 square (Hold to Charge) and holds 40 water.',
    icon: './assets/items/tool_water_steel.png',
    forgeCost: { pesos: 280, materials: { river_ore: 4, bamboo: 3 } },
    buyoutCost: 720,
  },
  // Axe
  {
    track: 'axe',
    targetTier: 2,
    name: 'Iron Palakol',
    benefit: 'Fells Narra trees in 2 chops with +1 bonus Hardwood.',
    icon: V20_ICON_PATHS.tool_axe_iron,
    forgeCost: { pesos: 125, materials: { iron_scrap: 3, hardwood: 2 } },
    buyoutCost: 320,
  },
  {
    track: 'axe',
    targetTier: 3,
    name: 'Steel Palakol',
    benefit: 'Fells Narra trees in 1 chop with +2 bonus Hardwood.',
    icon: V20_ICON_PATHS.tool_axe_steel,
    forgeCost: { pesos: 255, materials: { river_ore: 4, hardwood: 3 } },
    buyoutCost: 640,
  },
  // Pickaxe
  {
    track: 'pickaxe',
    targetTier: 2,
    name: 'Iron Pickaxe',
    benefit: 'Cracks ore nodes in 2 strikes with +1 bonus ore.',
    icon: V20_ICON_PATHS.tool_pickaxe_iron,
    forgeCost: { pesos: 135, materials: { iron_scrap: 3, bamboo: 2 } },
    buyoutCost: 350,
  },
  {
    track: 'pickaxe',
    targetTier: 3,
    name: 'Steel Pickaxe',
    benefit: 'Cracks ore nodes in 1 strike with +2 bonus ore.',
    icon: V20_ICON_PATHS.tool_pickaxe_steel,
    forgeCost: { pesos: 270, materials: { river_ore: 4, hardwood: 2 } },
    buyoutCost: 690,
  },
  // Weapon
  {
    track: 'weapon',
    targetTier: 2,
    name: 'Iron Machete',
    benefit: 'Deals 22 damage with a wide sweeping slash.',
    icon: './assets/items/weapon_machete.png',
    forgeCost: { pesos: 160, materials: { iron_scrap: 4, hardwood: 2 } },
    buyoutCost: 420,
  },
  {
    track: 'weapon',
    targetTier: 3,
    name: 'Master Cleaver',
    benefit: 'Deals 36 damage with critical hits and bonus meat drops.',
    icon: './assets/items/weapon_cleaver.png',
    forgeCost: { pesos: 340, materials: { river_ore: 5, hardwood: 3 } },
    buyoutCost: 850,
  },
  // Fishing Rod
  {
    track: 'fishing_rod',
    targetTier: 2,
    name: 'Fiberglass Rod',
    benefit: 'Faster bites (+25%) and wider reel bar (+20%).',
    icon: V20_ICON_PATHS.tool_rod_iron,
    forgeCost: { pesos: 145, materials: { bamboo: 4, iron_scrap: 2 } },
    buyoutCost: 360,
  },
  {
    track: 'fishing_rod',
    targetTier: 3,
    name: 'Bay Master Rod',
    benefit: 'Rapid bites (+45%), +38% reel bar & better Sugpo odds.',
    icon: V20_ICON_PATHS.tool_rod_steel,
    forgeCost: { pesos: 295, materials: { bamboo: 4, river_ore: 3 } },
    buyoutCost: 740,
  },
  // Stove
  {
    track: 'stove',
    targetTier: 2,
    name: 'Brick Hearth',
    benefit: 'Widens cooking minigame sweet-spots by +20%.',
    icon: './assets/nature/stove_brick.png',
    forgeCost: { pesos: 200, materials: { hardwood: 4, iron_scrap: 3 } },
    buyoutCost: 520,
  },
  {
    track: 'stove',
    targetTier: 3,
    name: 'Fiesta Range',
    benefit: '+35% sweet-spot width and +1.5s extra timer in every minigame.',
    icon: './assets/nature/stove_fiesta.png',
    forgeCost: { pesos: 420, materials: { river_ore: 5, hardwood: 4 } },
    buyoutCost: 1050,
  },
  // Dining & Coop
  {
    track: 'eatery_coop',
    targetTier: 2,
    name: 'Expanded Eatery & Coop',
    benefit: 'Unlocks 3 dining tables and room for 4 farm animals.',
    icon: './assets/buildings/coop.png',
    forgeCost: { pesos: 180, materials: { hardwood: 4, bamboo: 4 } },
    buyoutCost: 480,
  },
  {
    track: 'eatery_coop',
    targetTier: 3,
    name: 'Fiesta Hall & Ranch',
    benefit: 'Unlocks 4 dining tables and room for 6 farm animals.',
    icon: './assets/buildings/eatery.png',
    forgeCost: { pesos: 360, materials: { hardwood: 6, bamboo: 5 } },
    buyoutCost: 920,
  },
];

export function getNextUpgradeForTrack(
  track: UpgradeTrack,
  currentTier: 1 | 2 | 3
): UpgradeStepDef | null {
  if (currentTier >= 3) return null;
  const target = (currentTier + 1) as 2 | 3;
  return UPGRADE_STEPS.find((s) => s.track === track && s.targetTier === target) ?? null;
}

export function getMaxAnimals(tier: 1 | 2 | 3): number {
  return tier === 1 ? 2 : tier === 2 ? 4 : 6;
}

export function getMaxTables(tier: 1 | 2 | 3): number {
  return tier === 1 ? 2 : tier === 2 ? 3 : 4;
}

export function getMaxWaterCapacity(tier: 1 | 2 | 3): number {
  return tier === 1 ? 12 : tier === 2 ? 24 : 40;
}

export function getWeaponDamage(tier: 1 | 2 | 3): number {
  return tier === 1 ? 12 : tier === 2 ? 22 : 36;
}

export function getAxeHitsRequired(tier: 1 | 2 | 3): number {
  return tier === 1 ? 3 : tier === 2 ? 2 : 1;
}

export function getPickaxeHitsRequired(tier: 1 | 2 | 3): number {
  return tier === 1 ? 3 : tier === 2 ? 2 : 1;
}

export function getFishingBonus(tier: 1 | 2 | 3): {
  biteSpeedMult: number;
  barSizeMult: number;
  rareOdds: number;
} {
  if (tier === 1) return { biteSpeedMult: 1.0, barSizeMult: 1.0, rareOdds: 0.14 };
  if (tier === 2) return { biteSpeedMult: 1.25, barSizeMult: 1.2, rareOdds: 0.24 };
  return { biteSpeedMult: 1.45, barSizeMult: 1.38, rareOdds: 0.36 };
}

export function getStoveBonus(tier: 1 | 2 | 3): { sweetSpotMult: number; extraSeconds: number } {
  if (tier === 1) return { sweetSpotMult: 1.0, extraSeconds: 0 };
  if (tier === 2) return { sweetSpotMult: 1.2, extraSeconds: 0.6 };
  return { sweetSpotMult: 1.35, extraSeconds: 1.5 };
}
