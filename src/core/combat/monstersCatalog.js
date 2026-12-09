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
      Object.freeze({ itemId: "gear-weapon-brush", chance: 0.055, minQty: 1, maxQty: 1 }),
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
      Object.freeze({ itemId: "heal-lotus-m", chance: 0.8, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-royal-l", chance: 0.4, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-30", chance: 0.65, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.25, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-cow-horns", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-bronze", chance: 0.28, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-buffalo", chance: 0.26, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-cow-mace", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-iron", chance: 0.28, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-cow-ring", chance: 0.35, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#ffd24a",
    auraColor: "#ffb830",
    auraAccent: "#ff5a2a",
    attacks: Object.freeze([
      Object.freeze({
        id: "cleave",
        label: "Quật Sừng Cuồng Nộ",
        shape: "cone",
        windupMs: 1150,
        range: 4.3,
        arcDeg: 130,
        multiplier: 1.28,
      }),
      Object.freeze({
        id: "charge",
        label: "Húc Lao Thẳng",
        shape: "line",
        windupMs: 1200,
        range: 9.6,
        width: 2.6,
        multiplier: 1.65,
      }),
      Object.freeze({
        id: "slam",
        label: "Giậm Đất Chấn Địa",
        shape: "circle",
        windupMs: 1300,
        radius: 5.3,
        multiplier: 1.85,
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
      Object.freeze({ itemId: "heal-lotus-m", chance: 0.82, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "heal-royal-l", chance: 0.5, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-30", chance: 0.65, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.28, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-tiger-hood", chance: 0.4, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-tiger-cloak", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-claw", chance: 0.24, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-shadow", chance: 0.35, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-tiger-fang", chance: 0.36, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#ff7b1c",
    auraColor: "#ff6b1a",
    auraAccent: "#ffe066",
    attacks: Object.freeze([
      Object.freeze({
        id: "tiger-claw",
        label: "Hổ Trảo Xé Gió",
        shape: "cone",
        windupMs: 1120,
        range: 4.4,
        arcDeg: 135,
        multiplier: 1.32,
      }),
      Object.freeze({
        id: "tiger-leap",
        label: "Mãnh Hổ Vồ Mồi",
        shape: "line",
        windupMs: 1180,
        range: 10.2,
        width: 2.5,
        multiplier: 1.72,
      }),
      Object.freeze({
        id: "tiger-roar",
        label: "Sơn Lâm Chấn Hống",
        shape: "circle",
        windupMs: 1280,
        radius: 5.5,
        multiplier: 1.88,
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
      Object.freeze({ itemId: "heal-royal-l", chance: 0.9, minQty: 1, maxQty: 2 }),
      Object.freeze({ itemId: "speed-30", chance: 0.7, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.35, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-elephant", chance: 0.24, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-guardian", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-imperial-spear", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-horn", chance: 0.32, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-iron", chance: 0.35, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-seal", chance: 0.28, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#ff4838",
    auraColor: "#ff3b2f",
    auraAccent: "#ffaa33",
    attacks: Object.freeze([
      Object.freeze({
        id: "cleave",
        label: "Quật Sừng Thủ Lĩnh",
        shape: "cone",
        windupMs: 1150,
        range: 4.6,
        arcDeg: 140,
        multiplier: 1.32,
      }),
      Object.freeze({
        id: "charge",
        label: "Xung Kích Trâu Đồng",
        shape: "line",
        windupMs: 1250,
        range: 10.0,
        width: 2.8,
        multiplier: 1.72,
      }),
      Object.freeze({
        id: "slam",
        label: "Giậm Đất Cuồng Nộ",
        shape: "circle",
        windupMs: 1350,
        radius: 5.6,
        multiplier: 1.92,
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
      Object.freeze({ itemId: "heal-elixir-xl", chance: 0.3, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-lion-crown", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-imperial-dragon", chance: 0.3, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-claw", chance: 0.34, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-horn", chance: 0.28, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-golden-lion", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-seal", chance: 0.34, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#ffbe2e",
    auraColor: "#ffd038",
    auraAccent: "#ff4500",
    attacks: Object.freeze([
      Object.freeze({
        id: "lion-fang",
        label: "Nanh Vàng Xé Xác",
        shape: "cone",
        windupMs: 1140,
        range: 4.6,
        arcDeg: 140,
        multiplier: 1.35,
      }),
      Object.freeze({
        id: "lion-pounce",
        label: "Sư Tử Vương Vồ",
        shape: "line",
        windupMs: 1220,
        range: 10.4,
        width: 2.7,
        multiplier: 1.76,
      }),
      Object.freeze({
        id: "lion-roar",
        label: "Hoàng Kim Sư Hống",
        shape: "circle",
        windupMs: 1320,
        radius: 5.8,
        multiplier: 1.95,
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
      Object.freeze({ itemId: "heal-elixir-xl", chance: 0.42, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "speed-100", chance: 0.55, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-head-elephant", chance: 0.45, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-armor-imperial-dragon", chance: 0.38, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-weapon-tusk-blade", chance: 0.36, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-boots-golden-lion", chance: 0.35, minQty: 1, maxQty: 1 }),
      Object.freeze({ itemId: "gear-acc-tusk", chance: 0.44, minQty: 1, maxQty: 1 }),
    ]),
    ringColor: "#38d9ff",
    auraColor: "#00c8ff",
    auraAccent: "#ffe259",
    attacks: Object.freeze([
      Object.freeze({
        id: "tusk-sweep",
        label: "Quật Ngà Chiến Tượng",
        shape: "cone",
        windupMs: 1180,
        range: 5.0,
        arcDeg: 145,
        multiplier: 1.38,
      }),
      Object.freeze({
        id: "stampede",
        label: "Chiến Tượng Giẫm Đạp",
        shape: "line",
        windupMs: 1280,
        range: 10.6,
        width: 3.1,
        multiplier: 1.8,
      }),
      Object.freeze({
        id: "earth-quake",
        label: "Địa Chấn Chiến Tượng",
        shape: "circle",
        windupMs: 1380,
        radius: 6.4,
        multiplier: 2.05,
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
      const highTierBoost = delta > 12 ? Math.pow(delta - 12, 1.32) * 0.035 : 0;
      hpMult = 1 + delta * 0.12 + highTierBoost;
      atkMult = 1 + delta * 0.055;
      rewardMult = 1 + delta * 0.085;
    }
    defDelta = delta * 1.85;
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

export function rollMonsterLoot(specOrKind, rng = Math.random) {
  const spec =
    typeof specOrKind === "string" ? getMonsterSpec(specOrKind) : specOrKind;
  const table = Array.isArray(spec?.lootTable) ? spec.lootTable : [];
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


