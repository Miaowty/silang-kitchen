export type ZoneId = 'farm' | 'plaza' | 'barrio' | 'forest' | 'river';

export type ItemCategory =
  | 'seed'
  | 'crop'
  | 'meat'
  | 'produce'
  | 'pantry'
  | 'forage'
  | 'material';

export type ItemId =
  // Seeds
  | 'seed_garlic'
  | 'seed_water_spinach'
  | 'seed_onion'
  | 'seed_chili'
  | 'seed_sweet_yam'
  | 'seed_calamansi'
  // Crops
  | 'garlic'
  | 'water_spinach'
  | 'onion'
  | 'chili_pepper'
  | 'sweet_yam'
  | 'calamansi'
  // Livestock & Hunting Meat / Produce
  | 'chicken_meat'
  | 'pork'
  | 'pork_belly'
  | 'egg'
  | 'milk'
  | 'crab_meat'
  | 'animal_feed'
  // Pantry Staples
  | 'soy_sauce'
  | 'vinegar'
  | 'cooking_oil'
  | 'lumpia_wrapper'
  | 'shaved_ice'
  // Forage & Scavenging Materials
  | 'tamarind'
  | 'coconut'
  | 'river_clam'
  | 'bamboo'
  | 'hardwood'
  | 'iron_scrap'
  | 'river_ore'
  | 'crab_shell'
  | 'saba_banana'
  | 'kabute'
  // Riverbank Catch
  | 'fish_bangus'
  | 'fish_tilapia'
  | 'fish_sugpo';

export interface ItemDef {
  id: ItemId;
  name: string;
  category: ItemCategory;
  buyPrice: number; // 0 means not sold in Wet Market
  sellPrice: number;
  icon: string; // path relative to ./assets/
  description: string;
  cropId?: ItemId; // for seeds -> resulting crop
  growDays?: number; // for seeds
  regrowDays?: number; // e.g., calamansi bush
}

export type RecipeId =
  | 'chicken_adobo'
  | 'pork_sinigang'
  | 'sinigang_bangus'
  | 'lumpiang_shanghai'
  | 'turon'
  | 'ginataang_kabute'
  | 'inihaw_liempo'
  | 'sizzling_sisig'
  | 'halo_halo'
  | 'lechon_kawali';

export type MinigameType =
  | 'simmer'
  | 'drop'
  | 'roll_fry'
  | 'chop_sizzle'
  | 'stack'
  | 'flip';

export interface RecipeDef {
  id: RecipeId;
  name: string;
  description: string;
  basePrice: number;
  repReward: number;
  ingredients: Partial<Record<ItemId, number>>;
  minigame: MinigameType;
  icon: string;
  unlockStage: number; // 0 = start, 1 = after Stage 1, 2 = after Stage 2
  unlockRepLevel?: number;
}

export type UpgradeTrack =
  | 'hoe'
  | 'watering_can'
  | 'axe'
  | 'pickaxe'
  | 'weapon'
  | 'fishing_rod'
  | 'stove'
  | 'eatery_coop';

export interface UpgradeCostOption {
  pesos: number;
  materials: Partial<Record<ItemId, number>>;
}

export interface UpgradeStepDef {
  track: UpgradeTrack;
  targetTier: 2 | 3;
  name: string;
  benefit: string;
  icon: string;
  forgeCost: UpgradeCostOption; // discounted labor fee + materials
  buyoutCost: number; // full peso buyout, zero materials
}

export type ToolSlot =
  | 'hoe'
  | 'watering_can'
  | 'axe'
  | 'pickaxe'
  | 'weapon'
  | 'fishing_rod'
  | 'seed';

export type EquipSlotKind = 'hat' | 'boots' | 'ring';

export type EquipId =
  | 'hat_toque'
  | 'hat_salakot'
  | 'hat_bandana'
  | 'hat_fiesta_crown'
  | 'boots_tsinelas'
  | 'boots_leather'
  | 'boots_panday'
  | 'ring_glow'
  | 'ring_magnet'
  | 'ring_ember'
  | 'ring_harvest'
  | 'ring_pearl';

export interface EquipDef {
  id: EquipId;
  name: string;
  slot: EquipSlotKind;
  benefit: string;
  description: string;
  icon: string;
  wearSpriteKey?: string;
  starter?: boolean;
  forgeCost: UpgradeCostOption;
  buyoutCost: number;
  stats: {
    defense?: number;
    knockbackResistPct?: number;
    moveSpeedBonusPct?: number;
    maxStaminaBonus?: number;
    maxHpBonus?: number;
    sunnyStaminaSavePct?: number;
    cookScoreBonusPct?: number;
    sweetSpotBonusPct?: number;
    tipBonusPct?: number;
    weaponDamageBonusPct?: number;
    fishingBonusPct?: number;
    staminaRegenPerSec?: number;
    magnetRadius?: number;
    bonusHarvestChance?: number;
    hasGlowAura?: boolean;
    hasEmberCrit?: boolean;
  };
}

export interface EquippedGearState {
  hat: EquipId | null;
  boots: EquipId | null;
  ring1: EquipId | null;
  ring2: EquipId | null;
}

export interface DerivedGearStats {
  defense: number;
  knockbackResistPct: number;
  moveSpeedBonusPct: number;
  maxStaminaBonus: number;
  maxHpBonus: number;
  sunnyStaminaSavePct: number;
  cookScoreBonusPct: number;
  sweetSpotBonusPct: number;
  tipBonusPct: number;
  weaponDamageBonusPct: number;
  fishingBonusPct: number;
  staminaRegenPerSec: number;
  magnetRadius: number;
  bonusHarvestChance: number;
  hasGlowAura: boolean;
  hasEmberCrit: boolean;
}

export type AnimalSpecies = 'chicken' | 'pig' | 'goat';

export type FarmBuildingKind = 'coop' | 'barn' | 'well' | 'prep_shed';

export interface FarmBuildingDef {
  kind: FarmBuildingKind;
  name: string;
  description: string;
  spriteKey: string;
  icon: string;
  tileW: number;
  tileH: number;
  displayW: number;
  displayH: number;
  maxCount: number;
  buildCost: UpgradeCostOption; // discounted fee + materials
  buyoutCost: number; // full peso buyout
}

export interface PlacedBuilding {
  id: string;
  kind: FarmBuildingKind;
  tx: number;
  ty: number;
}

export interface LivestockAnimal {
  id: string;
  species: AnimalSpecies;
  name: string;
  ageDays: number;
  fedToday: boolean;
  produceReady: boolean;
  happiness: number; // 0..100
  x: number;
  y: number;
  homeBuildingId?: string;
}

export interface CropPlotState {
  tx: number;
  ty: number;
  tilled: boolean;
  watered: boolean;
  seedId: ItemId | null;
  cropId: ItemId | null;
  growthDays: number;
  ready: boolean;
}

export type QuestKind = 'gather' | 'hunt' | 'serve_dish' | 'deliver_item';

export interface QuestDef {
  id: string;
  title: string;
  giver: string;
  portrait: string;
  description: string;
  kind: QuestKind;
  targetId: ItemId | RecipeId | 'wild_boar' | 'jungle_fowl' | 'river_crab';
  targetCount: number;
  rewardPesos: number;
  rewardItems: Partial<Record<ItemId, number>>;
  repeatable: boolean;
}

export interface QuestProgressState {
  id: string;
  status: 'available' | 'active' | 'completed' | 'claimed';
  progress: number;
}

export interface StoryDialogueLine {
  speaker: string;
  portrait: string;
  text: string;
}

export interface StoryStageDef {
  stage: 1 | 2 | 3;
  title: string;
  shortObjective: string;
  introDialogue: StoryDialogueLine[];
  completeDialogue: StoryDialogueLine[];
  unlockText: string;
}

export interface ServiceDishRecord {
  recipeId: RecipeId;
  stars: 1 | 2 | 3;
  payout: number;
  tip: number;
  customerName: string;
}

export interface NightlyLedger {
  day: number;
  dishesServed: ServiceDishRecord[];
  guestsLost: number;
  totalRevenue: number;
  totalTips: number;
  repGained: number;
  satisfactionPct: number;
  storyEvents: string[];
}

export type WeatherKind = 'sunny' | 'rainy';

export type DayPhase = 'morning' | 'afternoon' | 'evening';

export interface MinigameResult {
  stars: 1 | 2 | 3;
  accuracy: number; // 0..1
  feedbackLabel: string;
}

export interface GameSettings {
  muted: boolean;
  forceMobileControls: boolean;
  autoCookMastered: boolean;
}

export interface StatsCounters {
  totalServed: number;
  totalEarned: number;
  totalHunted: number;
  boarsHunted: number;
  fowlHunted: number;
  crabsHunted: number;
  criticServedTwoStar: boolean;
  mayorFiestaServed: boolean;
  fiestaSatisfactionReached: boolean;
  bestFiestaSatisfaction: number;
  hasUpgradedAnything: boolean;
  totalHarvested: number;
}

export type ChefStyleId = 'classic' | 'female' | 'bandana' | 'curly';
export type ChefApronPalette = 'default' | 'crimson' | 'navy' | 'sage' | 'gold';
export type ChefSkinTone = 'warm' | 'light' | 'tan' | 'deep';

export interface ChefAppearance {
  name: string;
  style: ChefStyleId;
  apron: ChefApronPalette;
  skin: ChefSkinTone;
}

export interface SaveState {
  version: number;
  day: number;
  phase: DayPhase;
  weather: WeatherKind;
  zone: ZoneId;
  pesos: number;
  reputation: number;
  reputationLevel: number;
  stamina: number;
  maxStamina: number;
  hp: number;
  maxHp: number;
  waterLevel: number;
  maxWaterLevel: number;
  equippedSlot: ToolSlot;
  selectedSeed: ItemId;
  upgrades: Record<UpgradeTrack, 1 | 2 | 3>;
  inventory: Partial<Record<ItemId, number>>;
  plots: CropPlotState[];
  animals: LivestockAnimal[];
  storyStage: 1 | 2 | 3 | 4; // 4 = Act 1 Complete (Endless)
  seenStoryIntros: number[];
  unlockedRecipes: RecipeId[];
  masteredRecipes: RecipeId[];
  activeMenu: RecipeId[];
  quests: Record<string, QuestProgressState>;
  stats: StatsCounters;
  settings: GameSettings;
  chefAppearance: ChefAppearance;
  lastLedger: NightlyLedger | null;
  foragedToday: string[];
  scavengedToday: string[];
  treeRegrowDays: Record<string, number>;
  bananaRegrowDays: Record<string, number>;
  tamarindRegrowDays: Record<string, number>;
  coconutRegrowDays: Record<string, number>;
  dailyBoardSeed: number;
  animalCounter: number;
  hasGoldenSkillet: boolean;
  buildings: PlacedBuilding[];
  buildingCounter: number;
  ownedEquips: EquipId[];
  equippedGear: EquippedGearState;
}

export type TileKind =
  | 'grass'
  | 'grass_flower'
  | 'dirt'
  | 'soil_bed'
  | 'water'
  | 'stone'
  | 'wood'
  | 'sand'
  | 'bridge'
  | 'fence';

export interface ZonePortal {
  tx: number;
  ty: number;
  w: number;
  h: number;
  toZone: ZoneId;
  spawnTx: number;
  spawnTy: number;
  label: string;
}

export interface ZoneLandmark {
  id: string;
  tx: number;
  ty: number;
  spriteKey: string;
  interactType:
    | 'eatery'
    | 'coop'
    | 'barn'
    | 'prep_shed'
    | 'well'
    | 'bed'
    | 'market'
    | 'blacksmith'
    | 'notice_board'
    | 'npc_mayor'
    | 'npc_critic'
    | 'npc_grandma'
    | 'npc_driver'
    | 'npc_fisherman'
    | 'npc_child_boy'
    | 'npc_child_girl'
    | 'npc_student'
    | 'npc_neighbor_woman'
    | 'npc_neighbor_man'
    | 'sign';
  label: string;
  solid?: boolean;
  displayW?: number;
  displayH?: number;
}

export interface SpawnPoint {
  id: string;
  tx: number;
  ty: number;
  kind:
    | 'tamarind'
    | 'coconut'
    | 'river_clam'
    | 'bamboo'
    | 'hardwood'
    | 'iron_scrap'
    | 'river_ore'
    | 'saba_banana'
    | 'kabute';
  rainOnly?: boolean;
}

export interface EnemySpawn {
  id: string;
  tx: number;
  ty: number;
  species: 'wild_boar' | 'jungle_fowl' | 'river_crab';
}

export interface ZoneDef {
  id: ZoneId;
  name: string;
  cols: number;
  rows: number;
  tileSize: number;
  defaultSpawn: { tx: number; ty: number };
  baseTile: TileKind;
  mapKey?: string;
  buildableBounds?: Array<{ x: number; y: number; w: number; h: number }>;
  foregroundOverlays?: Array<{ key: string; x: number; y: number; w: number; h: number; depth: number }>;
  paths: Array<{ x: number; y: number; w: number; h: number; tile: TileKind }>;
  solids: Array<{ x: number; y: number; w: number; h: number; tile?: TileKind }>;
  farmBounds?: { x: number; y: number; w: number; h: number };
  coopBounds?: { x: number; y: number; w: number; h: number };
  portals: ZonePortal[];
  landmarks: ZoneLandmark[];
  props: Array<{ tx: number; ty: number; spriteKey: string; solid: boolean; w: number; h: number; depthOffset?: number }>;
  forageSpawns: SpawnPoint[];
  scavengeSpawns: SpawnPoint[];
  enemySpawns: EnemySpawn[];
}

export interface InteractionTarget {
  type:
    | 'landmark'
    | 'animal'
    | 'forage'
    | 'scavenge'
    | 'customer'
    | 'stove'
    | 'closing_bell';
  id: string;
  label: string;
  x: number;
  y: number;
}
