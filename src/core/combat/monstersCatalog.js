import { cleanAvatarId } from "../network/protocol.js";
import {
  findEquipmentForBossDrop,
  getBossLootLevelRange,
  getItemDefinition,
  RARITY_META,
} from "../progression/itemsCatalog.js";

export const MONSTER_RESPAWN_MS = 60_000;
export const BOSS_RESPAWN_MS = 180_000;
export const MONSTER_RECOVERY_DELAY_MS = 30_000;
export const BOSS_LEVEL_TIERS = Object.freeze([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
export const BOSS_ARCHETYPE_KINDS = Object.freeze([
  "boss-cow",
  "boss-tiger",
  "boss-buffalo",
  "boss-lion",
  "boss-elephant",
  "boss-crocodile",
  "boss-dinosaur",
  "boss-rhino",
  "boss-market-king",
  "boss-blacksmith",
  "boss-dong-ba",
  "boss-ngu-binh",
]);

export const MONSTER_SPECIES = Object.freeze({
  "wild-cat": Object.freeze({
    kind: "wild-cat",
    name: "Mèo hoang",
    avatarId: "cat",
    isBoss: false,
    level: 2,
    scale: 1.04,
    radius: 0.42,
    hitHeight: 0.72,
    headTopY: 1.18,
    maxHp: 170,
    atk: 46,
    def: 10,
    speed: 4.6,
    patrolSpeed: 1.5,
    aggroRange: 13.5,
    leashRange: 28,
    attackRange: 2.05,
    attackWindupMs: 420,
    attackCooldownMs: 1450,
    respawnMs: MONSTER_RESPAWN_MS,
    expReward: 28,
    coinReward: 4,
    rageGain: 10,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-cat-claw", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "heal-lotus-s", chance: 0.2, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-10", chance: 0.14, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-straw", chance: 0.04, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-cloth", chance: 0.04, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#ff9b42",
    attacks: Object.freeze([
      Object.freeze({
        id: "scratch",
        label: "Cào Vuốt",
        shape: "cone",
        windupMs: 400,
        range: 2.05,
        arcDeg: 115,
        multiplier: 1.0,
        telegraph: false,
      }),
      Object.freeze({
        id: "cat-pounce",
        label: "Vồ Mồi",
        shape: "line",
        windupMs: 560,
        range: 3.8,
        width: 1.45,
        multiplier: 1.24,
        telegraph: true,
      }),
    ]),
  }),
  "wild-dog": Object.freeze({
    kind: "wild-dog",
    name: "Chó thả rông",
    avatarId: "dog",
    isBoss: false,
    level: 4,
    scale: 1.14,
    radius: 0.48,
    hitHeight: 0.78,
    headTopY: 1.24,
    maxHp: 260,
    atk: 64,
    def: 15,
    speed: 4.9,
    patrolSpeed: 1.6,
    aggroRange: 15.5,
    leashRange: 30,
    attackRange: 2.2,
    attackWindupMs: 440,
    attackCooldownMs: 1550,
    respawnMs: MONSTER_RESPAWN_MS,
    expReward: 42,
    coinReward: 7,
    rageGain: 12,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-dog-fang", chance: 0.46, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "heal-lotus-s", chance: 0.24, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-10", chance: 0.12, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-20", chance: 0.05, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-bamboo", chance: 0.045, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-nonla", chance: 0.045, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-bell", chance: 0.045, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#ff7a3d",
    attacks: Object.freeze([
      Object.freeze({
        id: "bite",
        label: "Ngoạm Săn",
        shape: "cone",
        windupMs: 430,
        range: 2.2,
        arcDeg: 120,
        multiplier: 1.0,
        telegraph: false,
      }),
      Object.freeze({
        id: "dog-lunge",
        label: "Lao Táp",
        shape: "line",
        windupMs: 600,
        range: 4.2,
        width: 1.55,
        multiplier: 1.28,
        telegraph: true,
      }),
    ]),
  }),
  "black-cat": Object.freeze({
    kind: "black-cat",
    name: "Mèo đen",
    avatarId: "cat",
    isBoss: false,
    level: 3,
    scale: 1.08,
    radius: 0.43,
    hitHeight: 0.74,
    headTopY: 1.22,
    maxHp: 215,
    atk: 54,
    def: 12,
    speed: 5.05,
    patrolSpeed: 1.75,
    aggroRange: 14.5,
    leashRange: 29,
    attackRange: 2.15,
    attackWindupMs: 390,
    attackCooldownMs: 1380,
    respawnMs: MONSTER_RESPAWN_MS,
    expReward: 34,
    coinReward: 5,
    rageGain: 11,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-cat-claw", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "heal-lotus-s", chance: 0.2, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-10", chance: 0.14, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-cloth", chance: 0.045, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-bell", chance: 0.04, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#9c4dff",
    attacks: Object.freeze([
      Object.freeze({
        id: "shadow-claw",
        label: "Vuốt Bóng Đêm",
        shape: "cone",
        windupMs: 390,
        range: 2.15,
        arcDeg: 120,
        multiplier: 1.05,
        telegraph: false,
      }),
      Object.freeze({
        id: "night-pounce",
        label: "Phi Thân Ám Ảnh",
        shape: "line",
        windupMs: 520,
        range: 4.2,
        width: 1.5,
        multiplier: 1.28,
        telegraph: true,
      }),
    ]),
  }),
  "black-dog": Object.freeze({
    kind: "black-dog",
    name: "Chó đen",
    avatarId: "dog",
    isBoss: false,
    level: 5,
    scale: 1.18,
    radius: 0.5,
    hitHeight: 0.82,
    headTopY: 1.28,
    maxHp: 330,
    atk: 74,
    def: 18,
    speed: 5.15,
    patrolSpeed: 1.7,
    aggroRange: 16.0,
    leashRange: 31,
    attackRange: 2.3,
    attackWindupMs: 420,
    attackCooldownMs: 1500,
    respawnMs: MONSTER_RESPAWN_MS,
    expReward: 52,
    coinReward: 9,
    rageGain: 14,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-dog-fang", chance: 0.5, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "heal-lotus-s", chance: 0.24, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-20", chance: 0.15, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-scholar", chance: 0.05, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-fan", chance: 0.05, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#ff4757",
    attacks: Object.freeze([
      Object.freeze({
        id: "dark-bite",
        label: "Nanh Đen Cắn Xé",
        shape: "cone",
        windupMs: 420,
        range: 2.3,
        arcDeg: 122,
        multiplier: 1.05,
        telegraph: false,
      }),
      Object.freeze({
        id: "black-dash",
        label: "Đột Kích Màn Đêm",
        shape: "line",
        windupMs: 580,
        range: 4.4,
        width: 1.6,
        multiplier: 1.3,
        telegraph: true,
      }),
    ]),
  }),
  wolf: Object.freeze({
    kind: "wolf",
    name: "Chó sói",
    avatarId: "dog",
    isBoss: false,
    level: 7,
    scale: 1.32,
    radius: 0.56,
    hitHeight: 0.92,
    headTopY: 1.44,
    maxHp: 480,
    atk: 92,
    def: 22,
    speed: 5.45,
    patrolSpeed: 1.85,
    aggroRange: 17.5,
    leashRange: 33,
    attackRange: 2.45,
    attackWindupMs: 400,
    attackCooldownMs: 1420,
    respawnMs: MONSTER_RESPAWN_MS,
    expReward: 74,
    coinReward: 12,
    rageGain: 16,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-dog-fang", chance: 0.56, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "heal-lotus-s", chance: 0.2, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "heal-lotus-m", chance: 0.1, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-20", chance: 0.14, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-30", chance: 0.06, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-silk", chance: 0.055, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-indigo-robe", chance: 0.045, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-beercan", chance: 0.05, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-wind", chance: 0.055, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#53b8ff",
    attacks: Object.freeze([
      Object.freeze({
        id: "wolf-fang",
        label: "Răng Nanh Sói Hoang",
        shape: "cone",
        windupMs: 400,
        range: 2.45,
        arcDeg: 125,
        multiplier: 1.08,
        telegraph: false,
      }),
      Object.freeze({
        id: "wolf-hunt",
        label: "Sói Vồ Áp Sát",
        shape: "line",
        windupMs: 540,
        range: 4.9,
        width: 1.65,
        multiplier: 1.34,
        telegraph: true,
      }),
    ]),
  }),
  "young-buffalo": Object.freeze({
    kind: "young-buffalo",
    name: "Trâu",
    avatarId: "buffalo",
    isBoss: false,
    level: 9,
    scale: 1.42,
    radius: 0.68,
    hitHeight: 1.08,
    headTopY: 1.62,
    maxHp: 680,
    atk: 108,
    def: 30,
    speed: 4.5,
    patrolSpeed: 1.4,
    aggroRange: 15.5,
    leashRange: 32,
    attackRange: 2.55,
    attackWindupMs: 460,
    attackCooldownMs: 1680,
    respawnMs: MONSTER_RESPAWN_MS,
    expReward: 98,
    coinReward: 16,
    rageGain: 18,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-buffalo-horn", chance: 0.56, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "heal-lotus-m", chance: 0.25, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-30", chance: 0.16, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-inkstone", chance: 0.05, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-brush", chance: 0.055, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-bow", chance: 0.045, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-iron", chance: 0.05, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-lotus", chance: 0.055, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#e67e22",
    attacks: Object.freeze([
      Object.freeze({
        id: "horn-butt",
        label: "Húc Sừng Trâu Rừng",
        shape: "cone",
        windupMs: 460,
        range: 2.55,
        arcDeg: 125,
        multiplier: 1.08,
        telegraph: false,
      }),
      Object.freeze({
        id: "buffalo-rush",
        label: "Trâu Húc Lao",
        shape: "line",
        windupMs: 620,
        range: 4.8,
        width: 1.8,
        multiplier: 1.36,
        telegraph: true,
      }),
    ]),
  }),
  "boss-cow": Object.freeze({
    kind: "boss-cow",
    name: "Boss Bò Vàng Cuồng Nộ",
    avatarId: "cow",
    isBoss: true,
    level: 10,
    scale: 2.55,
    radius: 1.24,
    hitHeight: 1.85,
    headTopY: 3.05,
    maxHp: 6800,
    atk: 195,
    def: 42,
    speed: 4.9,
    patrolSpeed: 1.25,
    aggroRange: 21.0,
    leashRange: 40,
    attackRange: 3.6,
    attackCooldownMs: 1900,
    respawnMs: BOSS_RESPAWN_MS,
    expReward: 620,
    coinReward: 95,
    rageGain: 32,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-cow-emblem", chance: 1.0, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-lotus-m", chance: 0.85, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-royal-l", chance: 0.52, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-30", chance: 0.72, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.34, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-cow-horns", chance: 0.52, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-bronze", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-buffalo", chance: 0.36, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-cow-mace", chance: 0.48, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-iron", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-cow-ring", chance: 0.45, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-cow-thunder-mace", chance: 0.2, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-cow-molten", chance: 0.18, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#ffd24a",
    auraColor: "#ffb830",
    auraAccent: "#ff5a2a",
    attacks: Object.freeze([
      Object.freeze({
        id: "cleave",
        label: "Quật Sừng Cuồng Nộ",
        minLevel: 10,
        shape: "cone",
        windupMs: 1150,
        range: 4.3,
        arcDeg: 130,
        multiplier: 1.28,
      }),
      Object.freeze({
        id: "charge",
        label: "Húc Lao Thẳng",
        minLevel: 10,
        shape: "line",
        windupMs: 1200,
        range: 9.6,
        width: 2.6,
        multiplier: 1.65,
      }),
      Object.freeze({
        id: "slam",
        label: "Giậm Đất Chấn Địa",
        minLevel: 10,
        shape: "circle",
        windupMs: 1300,
        radius: 5.3,
        multiplier: 1.85,
      }),
      Object.freeze({
        id: "cow-horn-sweep",
        label: "Hoành Sừng Phá Trận",
        minLevel: 30,
        shape: "cone",
        windupMs: 1180,
        range: 5.1,
        arcDeg: 155,
        multiplier: 1.72,
      }),
      Object.freeze({
        id: "cow-stampede-line",
        label: "Ngưu Ma Đột Kích",
        minLevel: 50,
        shape: "line",
        windupMs: 1220,
        range: 11.4,
        width: 3.1,
        multiplier: 2.02,
      }),
      Object.freeze({
        id: "cow-quake-ring",
        label: "Cuồng Ngưu Liệt Địa",
        minLevel: 70,
        shape: "circle",
        windupMs: 1320,
        radius: 6.4,
        multiplier: 2.18,
      }),
      Object.freeze({
        id: "cow-heaven-tremor",
        label: "Kim Ngưu Nộ Phách Thiên",
        minLevel: 90,
        shape: "circle",
        windupMs: 1360,
        radius: 7.2,
        multiplier: 2.42,
      }),
    ]),
  }),
  "boss-tiger": Object.freeze({
    kind: "boss-tiger",
    name: "Boss Hổ Vằn Chúa Sơn Lâm",
    avatarId: "cat",
    isBoss: true,
    level: 12,
    scale: 2.52,
    radius: 1.18,
    hitHeight: 1.72,
    headTopY: 2.92,
    maxHp: 8200,
    atk: 245,
    def: 38,
    speed: 5.35,
    patrolSpeed: 1.4,
    aggroRange: 22.0,
    leashRange: 42,
    attackRange: 3.7,
    attackCooldownMs: 1800,
    respawnMs: BOSS_RESPAWN_MS,
    expReward: 780,
    coinReward: 120,
    rageGain: 36,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-tiger-pelt", chance: 1.0, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-lotus-m", chance: 0.86, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-royal-l", chance: 0.58, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-30", chance: 0.72, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.36, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-tiger-hood", chance: 0.5, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-tiger-cloak", chance: 0.48, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-shadow", chance: 0.45, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-tiger-fang", chance: 0.46, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-claw", chance: 0.3, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-cat-mask", chance: 0.25, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-cat-phantom", chance: 0.24, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#ff7b1c",
    auraColor: "#ff6b1a",
    auraAccent: "#ffe066",
    attacks: Object.freeze([
      Object.freeze({
        id: "tiger-claw",
        label: "Hổ Trảo Xé Gió",
        minLevel: 10,
        shape: "cone",
        windupMs: 1120,
        range: 4.4,
        arcDeg: 135,
        multiplier: 1.32,
      }),
      Object.freeze({
        id: "tiger-leap",
        label: "Mãnh Hổ Vồ Mồi",
        minLevel: 10,
        shape: "line",
        windupMs: 1180,
        range: 10.2,
        width: 2.5,
        multiplier: 1.72,
      }),
      Object.freeze({
        id: "tiger-roar",
        label: "Sơn Lâm Chấn Hống",
        minLevel: 10,
        shape: "circle",
        windupMs: 1280,
        radius: 5.5,
        multiplier: 1.88,
      }),
      Object.freeze({
        id: "tiger-cross-rend",
        label: "Song Trảo Thập Tự",
        minLevel: 30,
        shape: "cone",
        windupMs: 1150,
        range: 5.2,
        arcDeg: 155,
        multiplier: 1.75,
      }),
      Object.freeze({
        id: "tiger-gale-blitz",
        label: "Bạch Hổ Tật Phong",
        minLevel: 50,
        shape: "line",
        windupMs: 1200,
        range: 11.8,
        width: 2.9,
        multiplier: 2.04,
      }),
      Object.freeze({
        id: "tiger-whirlwind",
        label: "Cuồng Hổ Xoáy Bão",
        minLevel: 70,
        shape: "circle",
        windupMs: 1300,
        radius: 6.5,
        multiplier: 2.22,
      }),
      Object.freeze({
        id: "tiger-crimson-cataclysm",
        label: "Chúa Sơn Lâm Tuyệt Trảo",
        minLevel: 90,
        shape: "circle",
        windupMs: 1340,
        radius: 7.3,
        multiplier: 2.45,
      }),
    ]),
  }),
  "boss-buffalo": Object.freeze({
    kind: "boss-buffalo",
    name: "Boss Trâu Thủ Lĩnh Thiết Giáp",
    avatarId: "buffalo",
    isBoss: true,
    level: 14,
    scale: 2.75,
    radius: 1.35,
    hitHeight: 1.98,
    headTopY: 3.28,
    maxHp: 9600,
    atk: 235,
    def: 52,
    speed: 4.75,
    patrolSpeed: 1.2,
    aggroRange: 23.0,
    leashRange: 42,
    attackRange: 3.85,
    attackCooldownMs: 2000,
    respawnMs: BOSS_RESPAWN_MS,
    expReward: 860,
    coinReward: 140,
    rageGain: 38,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-iron-crest", chance: 1.0, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-royal-l", chance: 0.92, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "speed-30", chance: 0.76, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-guardian", chance: 0.5, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-imperial-spear", chance: 0.46, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-horn", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-iron", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-seal", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-elephant", chance: 0.3, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-buffalo-bastion", chance: 0.28, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#ff4838",
    auraColor: "#ff3b2f",
    auraAccent: "#ffaa33",
    attacks: Object.freeze([
      Object.freeze({
        id: "cleave",
        label: "Quật Sừng Thủ Lĩnh",
        minLevel: 10,
        shape: "cone",
        windupMs: 1150,
        range: 4.6,
        arcDeg: 140,
        multiplier: 1.32,
      }),
      Object.freeze({
        id: "charge",
        label: "Xung Kích Trâu Đồng",
        minLevel: 10,
        shape: "line",
        windupMs: 1250,
        range: 10.0,
        width: 2.8,
        multiplier: 1.72,
      }),
      Object.freeze({
        id: "slam",
        label: "Giậm Đất Cuồng Nộ",
        minLevel: 10,
        shape: "circle",
        windupMs: 1350,
        radius: 5.6,
        multiplier: 1.92,
      }),
      Object.freeze({
        id: "buffalo-iron-sweep",
        label: "Thiết Giáp Hoành Tảo",
        minLevel: 30,
        shape: "cone",
        windupMs: 1200,
        range: 5.4,
        arcDeg: 160,
        multiplier: 1.76,
      }),
      Object.freeze({
        id: "buffalo-battering-ram",
        label: "Thiết Trâu Phá Thành",
        minLevel: 50,
        shape: "line",
        windupMs: 1240,
        range: 11.6,
        width: 3.2,
        multiplier: 2.08,
      }),
      Object.freeze({
        id: "buffalo-tremor-wave",
        label: "Địa Liệt Chấn Ba",
        minLevel: 70,
        shape: "circle",
        windupMs: 1340,
        radius: 6.7,
        multiplier: 2.26,
      }),
      Object.freeze({
        id: "buffalo-bastion-apocalypse",
        label: "Thủ Lĩnh Hủy Diệt Trận",
        minLevel: 90,
        shape: "circle",
        windupMs: 1380,
        radius: 7.5,
        multiplier: 2.48,
      }),
    ]),
  }),
  "boss-lion": Object.freeze({
    kind: "boss-lion",
    name: "Boss Sư Tử Hoàng Kim",
    avatarId: "dog",
    isBoss: true,
    level: 16,
    scale: 2.68,
    radius: 1.28,
    hitHeight: 1.9,
    headTopY: 3.12,
    maxHp: 11500,
    atk: 268,
    def: 48,
    speed: 5.1,
    patrolSpeed: 1.3,
    aggroRange: 23.5,
    leashRange: 44,
    attackRange: 3.8,
    attackCooldownMs: 1850,
    respawnMs: BOSS_RESPAWN_MS,
    expReward: 1050,
    coinReward: 170,
    rageGain: 42,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-lion-mane", chance: 1.0, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-royal-l", chance: 0.95, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-elixir-xl", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.5, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-lion-crown", chance: 0.52, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-horn", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-seal", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-imperial-dragon", chance: 0.32, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-claw", chance: 0.32, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-golden-lion", chance: 0.4, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-dog-fangblade", chance: 0.28, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#ffbe2e",
    auraColor: "#ffd038",
    auraAccent: "#ff4500",
    attacks: Object.freeze([
      Object.freeze({
        id: "lion-fang",
        label: "Nanh Vàng Xé Xác",
        minLevel: 10,
        shape: "cone",
        windupMs: 1140,
        range: 4.6,
        arcDeg: 140,
        multiplier: 1.35,
      }),
      Object.freeze({
        id: "lion-pounce",
        label: "Sư Tử Vương Vồ",
        minLevel: 10,
        shape: "line",
        windupMs: 1220,
        range: 10.4,
        width: 2.7,
        multiplier: 1.76,
      }),
      Object.freeze({
        id: "lion-roar",
        label: "Hoàng Kim Sư Hống",
        minLevel: 10,
        shape: "circle",
        windupMs: 1320,
        radius: 5.8,
        multiplier: 1.95,
      }),
      Object.freeze({
        id: "lion-gold-cleave",
        label: "Kim Sư Liên Trảm",
        minLevel: 30,
        shape: "cone",
        windupMs: 1180,
        range: 5.3,
        arcDeg: 160,
        multiplier: 1.82,
      }),
      Object.freeze({
        id: "lion-sun-charge",
        label: "Nhật Quang Sư Vương",
        minLevel: 50,
        shape: "line",
        windupMs: 1220,
        range: 12.0,
        width: 3.0,
        multiplier: 2.1,
      }),
      Object.freeze({
        id: "lion-solar-burst",
        label: "Thái Dương Sư Nộ",
        minLevel: 70,
        shape: "circle",
        windupMs: 1320,
        radius: 6.7,
        multiplier: 2.28,
      }),
      Object.freeze({
        id: "lion-emperor-judgement",
        label: "Hoàng Kim Vương Quyền",
        minLevel: 90,
        shape: "circle",
        windupMs: 1360,
        radius: 7.5,
        multiplier: 2.52,
      }),
    ]),
  }),
  "boss-elephant": Object.freeze({
    kind: "boss-elephant",
    name: "Boss Voi Chiến Cổ Đại",
    avatarId: "buffalo",
    isBoss: true,
    level: 18,
    scale: 2.98,
    radius: 1.5,
    hitHeight: 2.25,
    headTopY: 3.58,
    maxHp: 14800,
    atk: 295,
    def: 65,
    speed: 4.35,
    patrolSpeed: 1.1,
    aggroRange: 24.0,
    leashRange: 45,
    attackRange: 4.1,
    attackCooldownMs: 2150,
    respawnMs: BOSS_RESPAWN_MS,
    expReward: 1380,
    coinReward: 215,
    rageGain: 48,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-ancient-tusk", chance: 1.0, minQty: 2, maxQty: 2 }),
      Object.freeze({ itemId: "heal-royal-l", chance: 1.0, minQty: 2, maxQty: 2 }),
      Object.freeze({ itemId: "heal-elixir-xl", chance: 0.52, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.64, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-elephant", chance: 0.45, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-tusk-blade", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-buffalo-bastion", chance: 0.34, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-cow-molten", chance: 0.28, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-tusk", chance: 0.44, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#38d9ff",
    auraColor: "#00c8ff",
    auraAccent: "#ffe259",
    attacks: Object.freeze([
      Object.freeze({
        id: "tusk-sweep",
        label: "Quật Ngà Chiến Tượng",
        minLevel: 10,
        shape: "cone",
        windupMs: 1180,
        range: 5.0,
        arcDeg: 145,
        multiplier: 1.38,
      }),
      Object.freeze({
        id: "stampede",
        label: "Chiến Tượng Giẫm Đạp",
        minLevel: 10,
        shape: "line",
        windupMs: 1280,
        range: 10.6,
        width: 3.1,
        multiplier: 1.8,
      }),
      Object.freeze({
        id: "earth-quake",
        label: "Địa Chấn Chiến Tượng",
        minLevel: 10,
        shape: "circle",
        windupMs: 1380,
        radius: 6.4,
        multiplier: 2.05,
      }),
      Object.freeze({
        id: "elephant-ivory-cleave",
        label: "Song Ngà Liệt Phong",
        minLevel: 30,
        shape: "cone",
        windupMs: 1220,
        range: 5.8,
        arcDeg: 165,
        multiplier: 1.88,
      }),
      Object.freeze({
        id: "elephant-colossus-rush",
        label: "Cự Tượng Băng Thành",
        minLevel: 50,
        shape: "line",
        windupMs: 1280,
        range: 12.2,
        width: 3.4,
        multiplier: 2.16,
      }),
      Object.freeze({
        id: "elephant-ancient-stomp",
        label: "Cổ Tượng Chấn Sơn Hà",
        minLevel: 70,
        shape: "circle",
        windupMs: 1360,
        radius: 7.1,
        multiplier: 2.36,
      }),
      Object.freeze({
        id: "elephant-imperial-wrath",
        label: "Thiên Tượng Diệt Thế",
        minLevel: 90,
        shape: "circle",
        windupMs: 1390,
        radius: 7.9,
        multiplier: 2.58,
      }),
    ]),
  }),
  "boss-crocodile": Object.freeze({
    kind: "boss-crocodile",
    name: "Boss Cá Sấu Sông Hương",
    avatarId: "dog",
    isBoss: true,
    level: 13,
    scale: 2.65,
    radius: 1.32,
    hitHeight: 1.68,
    headTopY: 2.55,
    maxHp: 8800,
    atk: 242,
    def: 46,
    speed: 5.05,
    patrolSpeed: 1.25,
    aggroRange: 22.5,
    leashRange: 42,
    attackRange: 3.85,
    attackCooldownMs: 1850,
    respawnMs: BOSS_RESPAWN_MS,
    expReward: 840,
    coinReward: 135,
    rageGain: 37,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-croc-scale", chance: 1.0, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-lotus-m", chance: 0.88, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-royal-l", chance: 0.56, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-30", chance: 0.72, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-buffalo", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-horn", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-wind", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-lotus", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-dog-collar", chance: 0.24, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-aodai-celestial", chance: 0.22, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#22c55e",
    auraColor: "#16a34a",
    auraAccent: "#a3e635",
    attacks: Object.freeze([
      Object.freeze({
        id: "croc-chomp",
        label: "Hàm Cá Sấu Nghiền Nát",
        minLevel: 10,
        shape: "cone",
        windupMs: 1120,
        range: 4.5,
        arcDeg: 130,
        multiplier: 1.34,
      }),
      Object.freeze({
        id: "croc-lunge",
        label: "Đớp Sóng Bến Sông",
        minLevel: 10,
        shape: "line",
        windupMs: 1200,
        range: 10.0,
        width: 2.6,
        multiplier: 1.72,
      }),
      Object.freeze({
        id: "croc-roll",
        label: "Xoáy Đuôi Tử Thần",
        minLevel: 10,
        shape: "circle",
        windupMs: 1300,
        radius: 5.5,
        multiplier: 1.9,
      }),
      Object.freeze({
        id: "croc-jaw-sweep",
        label: "Thủy Quái Hoành Hàm",
        minLevel: 30,
        shape: "cone",
        windupMs: 1160,
        range: 5.2,
        arcDeg: 155,
        multiplier: 1.76,
      }),
      Object.freeze({
        id: "croc-tidal-surge",
        label: "Sông Hương Cuồng Triều",
        minLevel: 50,
        shape: "line",
        windupMs: 1220,
        range: 11.6,
        width: 3.0,
        multiplier: 2.05,
      }),
      Object.freeze({
        id: "croc-death-maelstrom",
        label: "Xoáy Tử Thần Ngàn Cân",
        minLevel: 70,
        shape: "circle",
        windupMs: 1320,
        radius: 6.5,
        multiplier: 2.24,
      }),
      Object.freeze({
        id: "croc-abyssal-roll",
        label: "Long Vương Phá Lãng",
        minLevel: 90,
        shape: "circle",
        windupMs: 1350,
        radius: 7.4,
        multiplier: 2.46,
      }),
    ]),
  }),
  "boss-dinosaur": Object.freeze({
    kind: "boss-dinosaur",
    name: "Boss Khủng Long Bạo Chúa",
    avatarId: "cat",
    isBoss: true,
    level: 17,
    scale: 2.86,
    radius: 1.42,
    hitHeight: 2.15,
    headTopY: 3.45,
    maxHp: 13600,
    atk: 288,
    def: 58,
    speed: 4.95,
    patrolSpeed: 1.2,
    aggroRange: 24.0,
    leashRange: 44,
    attackRange: 4.0,
    attackCooldownMs: 1950,
    respawnMs: BOSS_RESPAWN_MS,
    expReward: 1280,
    coinReward: 205,
    rageGain: 45,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-dino-fang", chance: 1.0, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-royal-l", chance: 0.96, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-elixir-xl", chance: 0.48, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.58, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-tiger-hood", chance: 0.46, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-tiger-fang", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-tusk-blade", chance: 0.36, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-cow-thunder-mace", chance: 0.28, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-tusk", chance: 0.34, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-cat-mask", chance: 0.26, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-cat-phantom", chance: 0.26, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#ef4444",
    auraColor: "#dc2626",
    auraAccent: "#f59e0b",
    attacks: Object.freeze([
      Object.freeze({
        id: "rex-bite",
        label: "Bạo Chúa Ngoạm Săn",
        minLevel: 10,
        shape: "cone",
        windupMs: 1140,
        range: 4.8,
        arcDeg: 135,
        multiplier: 1.38,
      }),
      Object.freeze({
        id: "rex-charge",
        label: "Cuồng Long Đột Kích",
        minLevel: 10,
        shape: "line",
        windupMs: 1240,
        range: 10.6,
        width: 2.9,
        multiplier: 1.8,
      }),
      Object.freeze({
        id: "rex-stomp",
        label: "Bạo Chúa Chấn Địa",
        minLevel: 10,
        shape: "circle",
        windupMs: 1340,
        radius: 6.1,
        multiplier: 2.0,
      }),
      Object.freeze({
        id: "rex-tail-cleave",
        label: "Long Vĩ Quét Ngang",
        minLevel: 30,
        shape: "cone",
        windupMs: 1180,
        range: 5.6,
        arcDeg: 165,
        multiplier: 1.84,
      }),
      Object.freeze({
        id: "rex-meteor-rush",
        label: "Thiên Thạch Xung Phong",
        minLevel: 50,
        shape: "line",
        windupMs: 1260,
        range: 12.0,
        width: 3.3,
        multiplier: 2.14,
      }),
      Object.freeze({
        id: "rex-crimson-roar",
        label: "Huyết Long Chấn Hống",
        minLevel: 70,
        shape: "circle",
        windupMs: 1340,
        radius: 6.9,
        multiplier: 2.34,
      }),
      Object.freeze({
        id: "rex-extinction",
        label: "Kỷ Nguyên Diệt Vong",
        minLevel: 90,
        shape: "circle",
        windupMs: 1380,
        radius: 7.7,
        multiplier: 2.55,
      }),
    ]),
  }),
  "boss-rhino": Object.freeze({
    kind: "boss-rhino",
    name: "Boss Tê Giác Thiết Giáp",
    avatarId: "buffalo",
    isBoss: true,
    level: 15,
    scale: 2.78,
    radius: 1.38,
    hitHeight: 2.02,
    headTopY: 3.25,
    maxHp: 11200,
    atk: 252,
    def: 62,
    speed: 4.7,
    patrolSpeed: 1.15,
    aggroRange: 23.0,
    leashRange: 42,
    attackRange: 3.9,
    attackCooldownMs: 1980,
    respawnMs: BOSS_RESPAWN_MS,
    expReward: 980,
    coinReward: 155,
    rageGain: 40,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-rhino-horn", chance: 1.0, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-royal-l", chance: 0.92, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "speed-30", chance: 0.74, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-guardian", chance: 0.48, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-horn", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-iron", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-cow-ring", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-elephant", chance: 0.34, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-buffalo-bastion", chance: 0.28, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#38bdf8",
    auraColor: "#0284c7",
    auraAccent: "#e2e8f0",
    attacks: Object.freeze([
      Object.freeze({
        id: "rhino-gore",
        label: "Độc Giác Húc Phá",
        minLevel: 10,
        shape: "cone",
        windupMs: 1150,
        range: 4.6,
        arcDeg: 135,
        multiplier: 1.34,
      }),
      Object.freeze({
        id: "rhino-charge",
        label: "Thiết Giáp Xung Phong",
        minLevel: 10,
        shape: "line",
        windupMs: 1220,
        range: 10.4,
        width: 2.9,
        multiplier: 1.78,
      }),
      Object.freeze({
        id: "rhino-crash",
        label: "Sấm Rền Tê Giác",
        minLevel: 10,
        shape: "circle",
        windupMs: 1340,
        radius: 5.8,
        multiplier: 1.94,
      }),
      Object.freeze({
        id: "rhino-steel-sweep",
        label: "Giác Thiết Quét Trận",
        minLevel: 30,
        shape: "cone",
        windupMs: 1180,
        range: 5.4,
        arcDeg: 155,
        multiplier: 1.78,
      }),
      Object.freeze({
        id: "rhino-siege-drive",
        label: "Chiến Xa Thiết Giác",
        minLevel: 50,
        shape: "line",
        windupMs: 1240,
        range: 11.8,
        width: 3.2,
        multiplier: 2.08,
      }),
      Object.freeze({
        id: "rhino-thunder-stomp",
        label: "Thiết Tê Liệt Thạch",
        minLevel: 70,
        shape: "circle",
        windupMs: 1330,
        radius: 6.7,
        multiplier: 2.26,
      }),
      Object.freeze({
        id: "rhino-azure-impact",
        label: "Băng Lôi Phá Càn Khôn",
        minLevel: 90,
        shape: "circle",
        windupMs: 1370,
        radius: 7.4,
        multiplier: 2.48,
      }),
    ]),
  }),
  "boss-market-king": Object.freeze({
    kind: "boss-market-king",
    name: "Boss Trùm Xó Chợ",
    avatarId: "boy",
    isBoss: true,
    level: 11,
    scale: 2.28,
    radius: 1.08,
    hitHeight: 2.05,
    headTopY: 3.38,
    maxHp: 7400,
    atk: 215,
    def: 40,
    speed: 5.2,
    patrolSpeed: 1.35,
    aggroRange: 21.5,
    leashRange: 40,
    attackRange: 3.65,
    attackCooldownMs: 1820,
    respawnMs: BOSS_RESPAWN_MS,
    expReward: 710,
    coinReward: 135,
    rageGain: 34,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-market-ledger", chance: 1.0, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-lotus-m", chance: 0.88, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-royal-l", chance: 0.52, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-30", chance: 0.72, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-straw", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-buffalo", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-cow-mace", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-iron", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-bell", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-dog-collar", chance: 0.24, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-golden-lion", chance: 0.22, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#eab308",
    auraColor: "#ca8a04",
    auraAccent: "#34d399",
    attacks: Object.freeze([
      Object.freeze({
        id: "market-cleaver",
        label: "Phớ Chợ Chém Ngang",
        minLevel: 10,
        shape: "cone",
        windupMs: 1120,
        range: 4.3,
        arcDeg: 135,
        multiplier: 1.3,
      }),
      Object.freeze({
        id: "market-dash",
        label: "Đòi Nợ Áp Sát",
        minLevel: 10,
        shape: "line",
        windupMs: 1180,
        range: 9.8,
        width: 2.5,
        multiplier: 1.68,
      }),
      Object.freeze({
        id: "market-slam",
        label: "Nện Bàn Cân Xó Chợ",
        minLevel: 10,
        shape: "circle",
        windupMs: 1280,
        radius: 5.3,
        multiplier: 1.86,
      }),
      Object.freeze({
        id: "market-twin-slash",
        label: "Song Đao Trấn Chợ",
        minLevel: 30,
        shape: "cone",
        windupMs: 1150,
        range: 5.1,
        arcDeg: 155,
        multiplier: 1.72,
      }),
      Object.freeze({
        id: "market-blitz",
        label: "Xuyên Phố Truy Thu",
        minLevel: 50,
        shape: "line",
        windupMs: 1200,
        range: 11.4,
        width: 2.9,
        multiplier: 2.0,
      }),
      Object.freeze({
        id: "market-vortex",
        label: "Loạn Đả Ngã Tư Chợ",
        minLevel: 70,
        shape: "circle",
        windupMs: 1300,
        radius: 6.4,
        multiplier: 2.18,
      }),
      Object.freeze({
        id: "market-jackpot",
        label: "Đại Ca Thanh Toán Toàn Khu",
        minLevel: 90,
        shape: "circle",
        windupMs: 1340,
        radius: 7.2,
        multiplier: 2.4,
      }),
    ]),
  }),
  "boss-blacksmith": Object.freeze({
    kind: "boss-blacksmith",
    name: "Boss Trùm Lò Rèn",
    avatarId: "boy",
    isBoss: true,
    level: 14,
    scale: 2.42,
    radius: 1.22,
    hitHeight: 2.15,
    headTopY: 3.55,
    maxHp: 10200,
    atk: 262,
    def: 54,
    speed: 4.65,
    patrolSpeed: 1.2,
    aggroRange: 22.5,
    leashRange: 42,
    attackRange: 3.9,
    attackCooldownMs: 1960,
    respawnMs: BOSS_RESPAWN_MS,
    expReward: 920,
    coinReward: 150,
    rageGain: 39,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-forge-ember", chance: 1.0, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-royal-l", chance: 0.92, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "speed-30", chance: 0.74, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-bronze", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-guardian", chance: 0.46, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-cow-mace", chance: 0.46, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-iron", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-seal", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-boy-crown", chance: 0.26, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-boy-dragon-spear", chance: 0.24, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-cow-thunder-mace", chance: 0.22, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#f97316",
    auraColor: "#ea580c",
    auraAccent: "#fde047",
    attacks: Object.freeze([
      Object.freeze({
        id: "forge-hammer",
        label: "Búa Tạ Quét Lò",
        minLevel: 10,
        shape: "cone",
        windupMs: 1160,
        range: 4.6,
        arcDeg: 140,
        multiplier: 1.36,
      }),
      Object.freeze({
        id: "forge-rush",
        label: "Lửa Lò Xung Kích",
        minLevel: 10,
        shape: "line",
        windupMs: 1240,
        range: 10.0,
        width: 2.7,
        multiplier: 1.74,
      }),
      Object.freeze({
        id: "forge-quake",
        label: "Búa Nện Đe Chấn Động",
        minLevel: 10,
        shape: "circle",
        windupMs: 1340,
        radius: 5.9,
        multiplier: 1.96,
      }),
      Object.freeze({
        id: "forge-molten-arc",
        label: "Hồ Quang Quét Lò Bát Quái",
        minLevel: 30,
        shape: "cone",
        windupMs: 1180,
        range: 5.4,
        arcDeg: 160,
        multiplier: 1.8,
      }),
      Object.freeze({
        id: "forge-lava-charge",
        label: "Xung Kích Dung Nham",
        minLevel: 50,
        shape: "line",
        windupMs: 1250,
        range: 11.6,
        width: 3.0,
        multiplier: 2.08,
      }),
      Object.freeze({
        id: "forge-eruption",
        label: "Lò Rèn Bùng Nổ",
        minLevel: 70,
        shape: "circle",
        windupMs: 1340,
        radius: 6.8,
        multiplier: 2.28,
      }),
      Object.freeze({
        id: "forge-celestial-anvil",
        label: "Thiên Hỏa Búa Thần Luyện Ngục",
        minLevel: 90,
        shape: "circle",
        windupMs: 1370,
        radius: 7.5,
        multiplier: 2.5,
      }),
    ]),
  }),
  "boss-dong-ba": Object.freeze({
    kind: "boss-dong-ba",
    name: "Boss Chị Đại Đông Ba",
    avatarId: "girl",
    isBoss: true,
    level: 16,
    scale: 2.34,
    radius: 1.12,
    hitHeight: 2.08,
    headTopY: 3.45,
    maxHp: 11000,
    atk: 274,
    def: 46,
    speed: 5.45,
    patrolSpeed: 1.45,
    aggroRange: 23.5,
    leashRange: 44,
    attackRange: 3.8,
    attackCooldownMs: 1760,
    respawnMs: BOSS_RESPAWN_MS,
    expReward: 1080,
    coinReward: 185,
    rageGain: 42,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-dong-ba-hairpin", chance: 1.0, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-royal-l", chance: 0.94, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-elixir-xl", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.52, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-scholar", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-silk", chance: 0.48, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-fan", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-nonla", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-beercan", chance: 0.36, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-bow", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-shadow", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-lotus", chance: 0.46, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-girl-phoenix-fans", chance: 0.32, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-aodai-nonla", chance: 0.3, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-girl-phoenix", chance: 0.3, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-girl-starlight", chance: 0.28, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-aodai-lotus", chance: 0.28, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-aodai-pearl", chance: 0.26, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#ec4899",
    auraColor: "#db2777",
    auraAccent: "#fde047",
    attacks: Object.freeze([
      Object.freeze({
        id: "dongba-slash",
        label: "Song Đao Chị Đại",
        minLevel: 10,
        shape: "cone",
        windupMs: 1110,
        range: 4.5,
        arcDeg: 140,
        multiplier: 1.35,
      }),
      Object.freeze({
        id: "dongba-dash",
        label: "Lướt Bóng Chợ Đông Ba",
        minLevel: 10,
        shape: "line",
        windupMs: 1180,
        range: 10.5,
        width: 2.5,
        multiplier: 1.76,
      }),
      Object.freeze({
        id: "dongba-storm",
        label: "Phượng Hoàng Cuồng Vũ",
        minLevel: 10,
        shape: "circle",
        windupMs: 1280,
        radius: 5.7,
        multiplier: 1.94,
      }),
      Object.freeze({
        id: "dongba-crimson-fan",
        label: "Phiến Vũ Hoa Rơi",
        minLevel: 30,
        shape: "cone",
        windupMs: 1140,
        range: 5.3,
        arcDeg: 165,
        multiplier: 1.8,
      }),
      Object.freeze({
        id: "dongba-silk-step",
        label: "Bách Bộ Xuyên Tâm",
        minLevel: 50,
        shape: "line",
        windupMs: 1200,
        range: 12.0,
        width: 2.9,
        multiplier: 2.08,
      }),
      Object.freeze({
        id: "dongba-lotus-cyclone",
        label: "Hồng Liên Loạn Vũ",
        minLevel: 70,
        shape: "circle",
        windupMs: 1300,
        radius: 6.7,
        multiplier: 2.28,
      }),
      Object.freeze({
        id: "dongba-empress-dance",
        label: "Phượng Hoàng Tái Sinh Trận",
        minLevel: 90,
        shape: "circle",
        windupMs: 1340,
        radius: 7.4,
        multiplier: 2.48,
      }),
    ]),
  }),
  "boss-ngu-binh": Object.freeze({
    kind: "boss-ngu-binh",
    name: "Boss Anh Cả Ngự Bình",
    avatarId: "boy",
    isBoss: true,
    level: 18,
    scale: 2.46,
    radius: 1.2,
    hitHeight: 2.2,
    headTopY: 3.65,
    maxHp: 13800,
    atk: 292,
    def: 58,
    speed: 5.2,
    patrolSpeed: 1.35,
    aggroRange: 24.0,
    leashRange: 45,
    attackRange: 4.05,
    attackCooldownMs: 1880,
    respawnMs: BOSS_RESPAWN_MS,
    expReward: 1340,
    coinReward: 215,
    rageGain: 46,
    lootTable: Object.freeze([
      Object.freeze({ itemId: "loot-ngu-binh-badge", chance: 1.0, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-royal-l", chance: 1.0, minQty: 2, maxQty: 2 }),
      Object.freeze({ itemId: "heal-elixir-xl", chance: 0.5, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.62, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-bronze", chance: 0.44, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-indigo-robe", chance: 0.46, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-imperial-spear", chance: 0.48, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-inkstone", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-scholar-fan", chance: 0.4, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-seal", chance: 0.48, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-imperial-dragon", chance: 0.34, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-boy-dragon-spear", chance: 0.3, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-scholar-laureate", chance: 0.3, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-scholar-inkstone", chance: 0.32, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-scholar-divine-brush", chance: 0.3, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-scholar-celestial", chance: 0.28, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-aodai-celestial", chance: 0.24, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#10b981",
    auraColor: "#059669",
    auraAccent: "#fbbf24",
    attacks: Object.freeze([
      Object.freeze({
        id: "ngubinh-staff",
        label: "Trường Côn Ngự Bình",
        minLevel: 10,
        shape: "cone",
        windupMs: 1140,
        range: 4.9,
        arcDeg: 145,
        multiplier: 1.38,
      }),
      Object.freeze({
        id: "ngubinh-pierce",
        label: "Tùng Phong Phá Trận",
        minLevel: 10,
        shape: "line",
        windupMs: 1220,
        range: 10.8,
        width: 2.8,
        multiplier: 1.82,
      }),
      Object.freeze({
        id: "ngubinh-shatter",
        label: "Sơn Đỉnh Chấn Thiên",
        minLevel: 10,
        shape: "circle",
        windupMs: 1320,
        radius: 6.2,
        multiplier: 2.02,
      }),
      Object.freeze({
        id: "ngubinh-pine-sweep",
        label: "Bát Quái Trường Côn",
        minLevel: 30,
        shape: "cone",
        windupMs: 1180,
        range: 5.7,
        arcDeg: 165,
        multiplier: 1.86,
      }),
      Object.freeze({
        id: "ngubinh-dragon-thrust",
        label: "Thanh Long Xuất Hải",
        minLevel: 50,
        shape: "line",
        windupMs: 1240,
        range: 12.2,
        width: 3.1,
        multiplier: 2.14,
      }),
      Object.freeze({
        id: "ngubinh-jade-tempest",
        label: "Ngự Bình Bão Tùng Phong",
        minLevel: 70,
        shape: "circle",
        windupMs: 1330,
        radius: 6.9,
        multiplier: 2.34,
      }),
      Object.freeze({
        id: "ngubinh-imperial-heaven",
        label: "Hoàng Thành Trấn Sơn Hà",
        minLevel: 90,
        shape: "circle",
        windupMs: 1370,
        radius: 7.6,
        multiplier: 2.54,
      }),
    ]),
  }),
});

export function getMonsterSpec(kind) {
  return MONSTER_SPECIES[kind] || MONSTER_SPECIES["wild-cat"];
}

export function scaleMonsterStats(spec, level = null) {
  const baseLevel = Number(spec?.level) || 1;
  const targetLevel = Number.isFinite(level)
    ? Math.max(1, Math.min(100, Math.round(level)))
    : baseLevel;
  const delta = targetLevel - baseLevel;
  const fallbackRespawnMs = spec?.isBoss ? BOSS_RESPAWN_MS : MONSTER_RESPAWN_MS;
  if (delta === 0) {
    return {
      level: baseLevel,
      maxHp: spec.maxHp,
      atk: spec.atk,
      def: spec.def,
      expReward: spec.expReward,
      coinReward: spec.coinReward,
      rageGain: spec.rageGain,
      respawnMs: spec.respawnMs || fallbackRespawnMs,
    };
  }
  let hpMult;
  let atkMult;
  let rewardMult;
  let defDelta;
  if (spec.isBoss) {
    if (delta < 0) {
      hpMult = Math.max(0.68, 1 + delta * 0.04);
      atkMult = Math.max(0.75, 1 + delta * 0.025);
      rewardMult = Math.max(0.7, 1 + delta * 0.03);
    } else {
      const highTierBoost = delta > 8 ? Math.pow(delta - 8, 1.38) * 0.042 : 0;
      const atkBoost = delta > 15 ? Math.pow(delta - 15, 1.15) * 0.015 : 0;
      const tierFactor = Math.max(0, targetLevel - 10) / 10;
      hpMult = 1 + delta * 0.14 + highTierBoost;
      atkMult = 1 + delta * 0.072 + atkBoost;
      rewardMult = 1 + delta * 0.11 + tierFactor * 0.18;
    }
    defDelta = delta * 2.35;
  } else {
    hpMult = Math.max(0.75, 1 + delta * 0.14);
    atkMult = Math.max(0.8, 1 + delta * 0.085);
    rewardMult = Math.max(0.75, 1 + delta * 0.1);
    defDelta = delta * 1.8;
  }
  return {
    level: targetLevel,
    maxHp: Math.max(80, Math.round(spec.maxHp * hpMult)),
    atk: Math.max(20, Math.round(spec.atk * atkMult)),
    def: Math.max(5, Math.round(spec.def + defDelta)),
    expReward: Math.max(12, Math.round(spec.expReward * rewardMult)),
    coinReward: Math.max(3, Math.round(spec.coinReward * rewardMult)),
    rageGain: Math.max(8, Math.round((spec.rageGain || 10) + Math.max(0, delta * 0.4))),
    respawnMs: spec.respawnMs || fallbackRespawnMs,
  };
}

export function getBossAttacksForLevel(specOrKind, level = null) {
  const spec =
    typeof specOrKind === "string" ? getMonsterSpec(specOrKind) : specOrKind;
  const attacks = Array.isArray(spec?.attacks) ? spec.attacks : [];
  if (!spec?.isBoss || attacks.length === 0) return attacks;
  const safeLevel = Number.isFinite(level)
    ? Math.max(1, Math.min(100, Math.round(level)))
    : Math.max(1, Math.round(Number(spec.level) || 10));
  const unlocked = attacks.filter((atk) => (Number(atk?.minLevel) || 10) <= safeLevel);
  return unlocked.length >= 3 ? unlocked : attacks.slice(0, 3);
}

const BOSS_DEFAULT_LOOT_AVATAR = Object.freeze({
  "boss-cow": "cow",
  "boss-tiger": "cat",
  "boss-buffalo": "buffalo",
  "boss-lion": "dog",
  "boss-elephant": "buffalo",
  "boss-crocodile": "cat",
  "boss-dinosaur": "cow",
  "boss-rhino": "buffalo",
  "boss-market-king": "boy",
  "boss-blacksmith": "boy",
  "boss-dong-ba": "ao-dai-woman",
  "boss-ngu-binh": "scholar",
});

const BOSS_DROP_SLOT_FOCUS = Object.freeze({
  "boss-cow": { rare: ["head", "weapon"], epic: ["head", "weapon"], leg: ["accessory"] },
  "boss-tiger": { rare: ["armor", "boots"], epic: ["head", "armor"], leg: ["weapon", "accessory"] },
  "boss-buffalo": { rare: ["armor"], epic: ["armor", "boots"], leg: ["head", "weapon"] },
  "boss-lion": { rare: ["head"], epic: ["head", "accessory"], leg: ["boots", "armor"] },
  "boss-elephant": { rare: ["armor"], epic: ["armor", "weapon"], leg: ["head", "accessory"] },
  "boss-crocodile": { rare: ["boots"], epic: ["weapon", "boots"], leg: ["boots", "armor"] },
  "boss-dinosaur": { rare: ["weapon"], epic: ["armor", "weapon"], leg: ["weapon", "head"] },
  "boss-rhino": { rare: ["head"], epic: ["head", "boots"], leg: ["armor", "boots"] },
  "boss-market-king": { rare: ["accessory"], epic: ["head", "accessory"], leg: ["accessory", "armor"] },
  "boss-blacksmith": { rare: ["weapon"], epic: ["armor", "weapon"], leg: ["weapon", "boots"] },
  "boss-dong-ba": { rare: ["accessory", "weapon"], epic: ["head", "weapon"], leg: ["weapon", "armor"] },
  "boss-ngu-binh": { rare: ["boots"], epic: ["boots", "weapon"], leg: ["head", "weapon"] },
});

function pickBracketEquipItem({
  bossKind,
  bossLevel,
  avatarId,
  rarity,
  slot,
  usedIds,
}) {
  const candidates = findEquipmentForBossDrop({
    bossLevel,
    avatarId,
    rarity,
    slot,
  }).filter((item) => !usedIds.has(item.id));
  if (candidates.length === 0) return null;
  if (bossKind === "boss-cow" && rarity === "rare") {
    const preferred = candidates.find((c) => c.id.includes("cow"));
    if (preferred) return preferred;
  }
  return candidates[0];
}

export function getEffectiveMonsterLootTable(
  specOrKind,
  { level = null, avatarId = null } = {},
) {
  const spec =
    typeof specOrKind === "string" ? getMonsterSpec(specOrKind) : specOrKind;
  const table = Array.isArray(spec?.lootTable) ? spec.lootTable : [];
  if (table.length === 0) return [];
  const safeLevel = Number.isFinite(level)
    ? Math.max(1, Math.min(100, Math.round(level)))
    : Math.max(1, Math.round(Number(spec?.level) || 1));
  const dropMult =
    spec?.isBoss && safeLevel > 10
      ? 1 + Math.min(0.45, ((safeLevel - 10) / 90) * 0.45)
      : 1;

  if (!spec?.isBoss) {
    return table
      .filter((row) => row?.itemId)
      .map((row) => ({
        ...row,
        chance: Math.max(0, Math.min(1, Number(row.chance) || 0)),
        maxQty: Math.max(Number(row.minQty) || 1, Number(row.maxQty) || 1),
      }));
  }

  const range = getBossLootLevelRange(safeLevel);
  const targetAvatar = avatarId
    ? cleanAvatarId(avatarId)
    : BOSS_DEFAULT_LOOT_AVATAR[spec.kind] || "boy";
  const focus = BOSS_DROP_SLOT_FOCUS[spec.kind] || BOSS_DROP_SLOT_FOCUS["boss-cow"];
  const scaleChance = (base) =>
    base >= 1 ? 1 : Math.round(Math.min(0.95, base * dropMult) * 1000) / 1000;

  const resolved = [];
  const usedIds = new Set();

  // 1. Guaranteed Boss trophy / material from spec.lootTable
  for (const row of table) {
    const def = row?.itemId ? getItemDefinition(row.itemId) : null;
    if (!def || def.category !== "loot_material") continue;
    const baseChance = Math.max(0, Math.min(1, Number(row.chance) || 0));
    const bonusMaxQty =
      safeLevel >= 60 && baseChance >= 1
        ? (Number(row.maxQty) || 1) + 1
        : Number(row.maxQty) || 1;
    usedIds.add(def.id);
    resolved.push({
      itemId: def.id,
      chance: scaleChance(baseChance),
      minQty: Math.max(1, Number(row.minQty) || 1),
      maxQty: Math.max(Number(row.minQty) || 1, bonusMaxQty),
    });
  }

  // 2. Level-scaled consumables (healing + speed charms)
  const consumables =
    range.tier <= 10
      ? [
          { itemId: "heal-lotus-m", chance: 0.72, minQty: 1, maxQty: 2 },
          { itemId: "speed-20", chance: 0.65, minQty: 1, maxQty: 2 },
        ]
      : range.tier <= 30
        ? [
            { itemId: "heal-royal-l", chance: 0.72, minQty: 1, maxQty: 2 },
            { itemId: "speed-30", chance: 0.65, minQty: 1, maxQty: 2 },
          ]
        : range.tier <= 60
          ? [
              { itemId: "heal-royal-l", chance: 0.76, minQty: 1, maxQty: 2 },
              { itemId: "speed-100", chance: 0.58, minQty: 1, maxQty: 1 },
            ]
          : [
              { itemId: "heal-elixir-xl", chance: 0.72, minQty: 1, maxQty: 2 },
              { itemId: "speed-100", chance: 0.68, minQty: 1, maxQty: 2 },
            ];
  for (const row of consumables) {
    usedIds.add(row.itemId);
    resolved.push({
      itemId: row.itemId,
      chance: scaleChance(row.chance),
      minQty: row.minQty,
      maxQty: row.maxQty,
    });
  }

  // 3. Universal Rare gear matching Boss level bracket
  for (let i = 0; i < focus.rare.length; i++) {
    const item = pickBracketEquipItem({
      bossKind: spec.kind,
      bossLevel: safeLevel,
      avatarId: null,
      rarity: "rare",
      slot: focus.rare[i],
      usedIds,
    });
    if (item) {
      usedIds.add(item.id);
      resolved.push({
        itemId: item.id,
        chance: scaleChance(i === 0 ? 0.58 : 0.52),
        minQty: 1,
        maxQty: 1,
      });
    }
  }

  // 4. Character-exclusive Epic gear matching Boss level bracket & active character
  for (let i = 0; i < focus.epic.length; i++) {
    const item = pickBracketEquipItem({
      bossKind: spec.kind,
      bossLevel: safeLevel,
      avatarId: targetAvatar,
      rarity: "epic",
      slot: focus.epic[i],
      usedIds,
    });
    if (item && (RARITY_META[item.rarity]?.order || 1) >= 4) {
      usedIds.add(item.id);
      resolved.push({
        itemId: item.id,
        chance: scaleChance(i === 0 ? 0.5 : 0.44),
        minQty: 1,
        maxQty: 1,
      });
    }
  }

  // 5. Character-exclusive Legendary gear matching Boss level bracket & active character
  for (let i = 0; i < focus.leg.length; i++) {
    const item = pickBracketEquipItem({
      bossKind: spec.kind,
      bossLevel: safeLevel,
      avatarId: targetAvatar,
      rarity: "legendary",
      slot: focus.leg[i],
      usedIds,
    });
    if (item && (RARITY_META[item.rarity]?.order || 1) >= 4) {
      usedIds.add(item.id);
      resolved.push({
        itemId: item.id,
        chance: scaleChance(i === 0 ? 0.34 : 0.28),
        minQty: 1,
        maxQty: 1,
      });
    }
  }

  return resolved;
}

export function computeMonsterRewards(
  damageByPlayer,
  { expReward = 28, coinReward = 6, isBoss = false, fallbackPlayerId = null } = {},
) {
  const entries = [];
  let totalDamage = 0;
  if (damageByPlayer instanceof Map) {
    for (const [playerId, dmg] of damageByPlayer.entries()) {
      if (Number.isFinite(dmg) && dmg > 0) {
        entries.push({ playerId, damage: dmg });
        totalDamage += dmg;
      }
    }
  } else if (damageByPlayer && typeof damageByPlayer === "object") {
    for (const [playerId, dmg] of Object.entries(damageByPlayer)) {
      if (Number.isFinite(dmg) && dmg > 0) {
        entries.push({ playerId, damage: dmg });
        totalDamage += dmg;
      }
    }
  }

  if (entries.length === 0) {
    if (!fallbackPlayerId) return [];
    return [
      {
        playerId: fallbackPlayerId,
        share: 1,
        exp: Math.max(1, Math.round(expReward)),
        coins: Math.max(1, Math.round(coinReward)),
      },
    ];
  }

  if (entries.length === 1) {
    return [
      {
        playerId: entries[0].playerId,
        share: 1,
        exp: Math.max(1, Math.round(expReward)),
        coins: Math.max(1, Math.round(coinReward)),
      },
    ];
  }

  // Fair contribution sharing: 35% participation floor split evenly + 65% scaled by damage share.
  // For Bosses, every contributor receives meaningful EXP & Xu without starving support/tanks.
  const count = entries.length;
  const floorFactor = isBoss ? 0.4 : 0.25;
  const scaleFactor = 1 - floorFactor;
  return entries.map((entry) => {
    const dmgRatio = totalDamage > 0 ? entry.damage / totalDamage : 1 / count;
    const weight = Math.min(1, floorFactor / count + scaleFactor * dmgRatio);
    return {
      playerId: entry.playerId,
      share: Math.round(dmgRatio * 1000) / 1000,
      exp: Math.max(isBoss ? 25 : 5, Math.round(expReward * weight)),
      coins: Math.max(isBoss ? 6 : 1, Math.round(coinReward * weight)),
    };
  });
}

export function rollMonsterLoot(specOrKind, rng = Math.random, options = {}) {
  const table = getEffectiveMonsterLootTable(specOrKind, options);
  if (table.length === 0) return [];
  const nextRng = typeof rng === "function" ? rng : Math.random;
  const drops = new Map();
  for (const row of table) {
    if (!row?.itemId) continue;
    const chance = Math.max(0, Math.min(1, Number(row.chance) || 0));
    if (chance <= 0) continue;
    if (nextRng() >= chance) continue;
    const minQ = Math.max(1, Math.floor(Number(row.minQty) || 1));
    const maxQ = Math.max(minQ, Math.floor(Number(row.maxQty) || minQ));
    const qty =
      maxQ > minQ
        ? minQ + Math.floor(nextRng() * (maxQ - minQ + 1))
        : minQ;
    drops.set(row.itemId, (drops.get(row.itemId) || 0) + qty);
  }
  return [...drops.entries()].map(([itemId, qty]) => ({ itemId, qty }));
}

export function computeLevelGapExpMultiplier(
  playerLevel = 1,
  monsterLevel = 1,
  { isBoss = false } = {},
) {
  const safePlayerLv = Math.max(1, Math.floor(Number(playerLevel) || 1));
  const safeMobLv = Math.max(1, Math.floor(Number(monsterLevel) || 1));
  const gap = safePlayerLv - safeMobLv;
  if (gap <= 2) return 1;
  if (gap <= 4) return isBoss ? 0.9 : 0.82;
  if (gap <= 6) return isBoss ? 0.78 : 0.62;
  if (gap <= 9) return isBoss ? 0.64 : 0.42;
  if (gap <= 14) return isBoss ? 0.48 : 0.25;
  if (gap <= 22) return isBoss ? 0.36 : 0.16;
  return isBoss ? 0.25 : 0.1;
}

export function scaleMonsterExpByPlayerLevel(
  baseExp,
  playerLevel = 1,
  monsterLevel = 1,
  { isBoss = false } = {},
) {
  const raw = Math.max(1, Math.round(Number(baseExp) || 1));
  const mult = computeLevelGapExpMultiplier(playerLevel, monsterLevel, { isBoss });
  return Math.max(1, Math.round(raw * mult));
}


