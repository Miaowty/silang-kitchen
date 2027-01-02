import { V20_ICON_PATHS } from '../assets/v20ArtPaths';
import type {
  DerivedGearStats,
  EquipDef,
  EquipId,
  EquippedGearState,
} from '../types/game';

export const EQUIPS: Record<EquipId, EquipDef> = {
  // --- Hats (4) ---
  hat_toque: {
    id: 'hat_toque',
    name: 'Classic Toque',
    slot: 'hat',
    benefit: '+5% Cooking Score',
    description: 'Grandma’s crisp pleated toque keeps your rhythm steady over the kaldero.',
    icon: V20_ICON_PATHS.hat_toque,
    starter: true,
    forgeCost: { pesos: 0, materials: {} },
    buyoutCost: 0,
    stats: { cookScoreBonusPct: 5 },
  },
  hat_salakot: {
    id: 'hat_salakot',
    name: 'Woven Salakot',
    slot: 'hat',
    benefit: '-12% Sunny Stamina Drain',
    description: 'Wide bamboo-leaf shade hat built for long sunny farm mornings in Cavite.',
    icon: V20_ICON_PATHS.hat_salakot,
    wearSpriteKey: 'wear_hat_salakot',
    forgeCost: { pesos: 95, materials: { bamboo: 3 } },
    buyoutCost: 240,
    stats: { sunnyStaminaSavePct: 12 },
  },
  hat_bandana: {
    id: 'hat_bandana',
    name: 'Red Kusina Bandana',
    slot: 'hat',
    benefit: '+10% Move Speed · +15 Max STA',
    description: 'Snug crimson bandana worn by street-food masters during fiesta rush.',
    icon: V20_ICON_PATHS.hat_bandana,
    wearSpriteKey: 'wear_hat_bandana',
    forgeCost: { pesos: 140, materials: { hardwood: 2, chili_pepper: 2 } },
    buyoutCost: 340,
    stats: { moveSpeedBonusPct: 10, maxStaminaBonus: 15 },
  },
  hat_fiesta_crown: {
    id: 'hat_fiesta_crown',
    name: 'Fiesta Laurel Crown',
    slot: 'hat',
    benefit: '+20% Dish Tips · +10% Sweet-Spot',
    description: 'Golden-trimmed Silang festival crown revered by townsfolk and critics alike.',
    icon: V20_ICON_PATHS.hat_fiesta_crown,
    wearSpriteKey: 'wear_hat_fiesta_crown',
    forgeCost: { pesos: 380, materials: { river_ore: 3, crab_shell: 2 } },
    buyoutCost: 920,
    stats: { tipBonusPct: 20, sweetSpotBonusPct: 10 },
  },

  // --- Boots (3) ---
  boots_tsinelas: {
    id: 'boots_tsinelas',
    name: 'Rubber Tsinelas',
    slot: 'boots',
    benefit: '+4% Move Speed',
    description: 'Light everyday slippers great around the veranda and herb beds.',
    icon: V20_ICON_PATHS.boots_tsinelas,
    starter: true,
    forgeCost: { pesos: 0, materials: {} },
    buyoutCost: 0,
    stats: { moveSpeedBonusPct: 4 },
  },
  boots_leather: {
    id: 'boots_leather',
    name: 'Leather Work Boots',
    slot: 'boots',
    benefit: '+4 DEF · +25% Knockback Resist · +20 HP',
    description: 'Stitched leather boots that shrug off wild boar charges and river rocks.',
    icon: V20_ICON_PATHS.boots_leather,
    forgeCost: { pesos: 130, materials: { hardwood: 3, iron_scrap: 2 } },
    buyoutCost: 320,
    stats: { defense: 4, knockbackResistPct: 25, maxHpBonus: 20 },
  },
  boots_panday: {
    id: 'boots_panday',
    name: 'Panday Iron Greaves',
    slot: 'boots',
    benefit: '+8 DEF · +50% Knockback Resist · +35 HP',
    description: 'Master-forged boots tempered at Mang Panday’s hearth for deep wilds hunts.',
    icon: V20_ICON_PATHS.boots_panday,
    forgeCost: { pesos: 310, materials: { river_ore: 4, crab_shell: 2 } },
    buyoutCost: 760,
    stats: { defense: 8, knockbackResistPct: 50, maxHpBonus: 35 },
  },

  // --- Rings (5) ---
  ring_glow: {
    id: 'ring_glow',
    name: 'Lampara Glow Ring',
    slot: 'ring',
    benefit: 'Warm Lantern Aura',
    description: 'Casts a soft golden glow around your chef during rainy afternoons and evening service.',
    icon: V20_ICON_PATHS.ring_glow,
    forgeCost: { pesos: 110, materials: { iron_scrap: 2, river_ore: 1 } },
    buyoutCost: 270,
    stats: { hasGlowAura: true },
  },
  ring_magnet: {
    id: 'ring_magnet',
    name: 'Batobalani Magnet Ring',
    slot: 'ring',
    benefit: 'Wide Drop Pickup (112px)',
    description: 'Pulls felled meat, ore, hardwood, and forage bundles straight into your woven bayong.',
    icon: V20_ICON_PATHS.ring_magnet,
    forgeCost: { pesos: 145, materials: { iron_scrap: 3, crab_shell: 2 } },
    buyoutCost: 350,
    stats: { magnetRadius: 112 },
  },
  ring_ember: {
    id: 'ring_ember',
    name: 'Sili Ember Ring',
    slot: 'ring',
    benefit: '+20% Weapon DMG · Ember Crits',
    description: 'Ignites your weapon with spicy ember sparks for heavy critical strikes.',
    icon: V20_ICON_PATHS.ring_ember,
    forgeCost: { pesos: 190, materials: { river_ore: 2, chili_pepper: 3 } },
    buyoutCost: 460,
    stats: { weaponDamageBonusPct: 20, hasEmberCrit: true },
  },
  ring_harvest: {
    id: 'ring_harvest',
    name: 'Bountiful Harvest Ring',
    slot: 'ring',
    benefit: '25% Bonus Crop/Forage Yield',
    description: 'Blessed brass band that often yields an extra bulb, pod, or mushroom on harvest.',
    icon: V20_ICON_PATHS.ring_harvest,
    forgeCost: { pesos: 175, materials: { sweet_yam: 2, calamansi: 2, iron_scrap: 2 } },
    buyoutCost: 420,
    stats: { bonusHarvestChance: 0.25 },
  },
  ring_pearl: {
    id: 'ring_pearl',
    name: 'Sea-Pearl Ring',
    slot: 'ring',
    benefit: 'Passive STA Regen · +15% Fishing',
    description: 'Iridescent bay pearl that slowly restores stamina and calms tug-of-war catches.',
    icon: V20_ICON_PATHS.ring_pearl,
    forgeCost: { pesos: 280, materials: { river_ore: 3, river_clam: 2 } },
    buyoutCost: 680,
    stats: { staminaRegenPerSec: 1.5, fishingBonusPct: 15 },
  },
};

export const EQUIP_ORDER: EquipId[] = [
  'hat_toque',
  'hat_salakot',
  'hat_bandana',
  'hat_fiesta_crown',
  'boots_tsinelas',
  'boots_leather',
  'boots_panday',
  'ring_glow',
  'ring_magnet',
  'ring_ember',
  'ring_harvest',
  'ring_pearl',
];

export const BASE_MAGNET_RADIUS = 34;

export function computeDerivedGearStats(equipped: EquippedGearState): DerivedGearStats {
  const result: DerivedGearStats = {
    defense: 0,
    knockbackResistPct: 0,
    moveSpeedBonusPct: 0,
    maxStaminaBonus: 0,
    maxHpBonus: 0,
    sunnyStaminaSavePct: 0,
    cookScoreBonusPct: 0,
    sweetSpotBonusPct: 0,
    tipBonusPct: 0,
    weaponDamageBonusPct: 0,
    fishingBonusPct: 0,
    staminaRegenPerSec: 0,
    magnetRadius: BASE_MAGNET_RADIUS,
    bonusHarvestChance: 0,
    hasGlowAura: false,
    hasEmberCrit: false,
  };

  const ids = [equipped.hat, equipped.boots, equipped.ring1, equipped.ring2].filter(
    (id): id is EquipId => Boolean(id && EQUIPS[id])
  );
  const seen = new Set<EquipId>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const s = EQUIPS[id].stats;
    result.defense += s.defense ?? 0;
    result.knockbackResistPct = Math.min(80, result.knockbackResistPct + (s.knockbackResistPct ?? 0));
    result.moveSpeedBonusPct += s.moveSpeedBonusPct ?? 0;
    result.maxStaminaBonus += s.maxStaminaBonus ?? 0;
    result.maxHpBonus += s.maxHpBonus ?? 0;
    result.sunnyStaminaSavePct = Math.min(40, result.sunnyStaminaSavePct + (s.sunnyStaminaSavePct ?? 0));
    result.cookScoreBonusPct += s.cookScoreBonusPct ?? 0;
    result.sweetSpotBonusPct += s.sweetSpotBonusPct ?? 0;
    result.tipBonusPct += s.tipBonusPct ?? 0;
    result.weaponDamageBonusPct += s.weaponDamageBonusPct ?? 0;
    result.fishingBonusPct += s.fishingBonusPct ?? 0;
    result.staminaRegenPerSec += s.staminaRegenPerSec ?? 0;
    if (s.magnetRadius && s.magnetRadius > result.magnetRadius) {
      result.magnetRadius = s.magnetRadius;
    }
    result.bonusHarvestChance = Math.min(0.75, result.bonusHarvestChance + (s.bonusHarvestChance ?? 0));
    if (s.hasGlowAura) result.hasGlowAura = true;
    if (s.hasEmberCrit) result.hasEmberCrit = true;
  }
  return result;
}
