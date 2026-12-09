import { cleanAvatarId, DEFAULT_AVATAR_ID } from "../network/protocol.js";

export const ITEM_CATEGORIES = Object.freeze([
  "healing_charm",
  "speed_charm",
  "equipment",
  "loot_material",
]);

export const GEAR_SLOTS = Object.freeze([
  "head",
  "armor",
  "weapon",
  "boots",
  "accessory",
]);

export const GEAR_SLOT_LABELS = Object.freeze({
  head: "Nón / Mũ",
  armor: "Áo / Giáp",
  weapon: "Vũ khí",
  boots: "Giày / Bàn đạp",
  accessory: "Phụ kiện",
});

export const GEAR_SLOT_ICONS = Object.freeze({
  head: "👒",
  armor: "🥋",
  weapon: "⚔️",
  boots: "👟",
  accessory: "🌸",
});

export const RARITY_META = Object.freeze({
  common: Object.freeze({ id: "common", label: "Thường", color: "#cbd5e1", order: 1 }),
  uncommon: Object.freeze({ id: "uncommon", label: "Tốt", color: "#4ade80", order: 2 }),
  rare: Object.freeze({ id: "rare", label: "Hiếm", color: "#60a5fa", order: 3 }),
  epic: Object.freeze({ id: "epic", label: "Sử thi", color: "#c084fc", order: 4 }),
  legendary: Object.freeze({ id: "legendary", label: "Truyền thuyết", color: "#fbbf24", order: 5 }),
});

export const DEFAULT_QUICK_SLOTS = Object.freeze([
  "heal-lotus-s",
  "speed-10",
  "speed-20",
  "speed-30",
]);

export const PVP_HEAL_MAX_USES = 2;
export const PVP_HEAL_EFFICIENCY = 0.65;

const RAW_ITEMS = [
  // 1. Healing Charms
  {
    id: "heal-lotus-s",
    category: "healing_charm",
    name: "Trà Sen Hồi Sinh",
    shortName: "Trà Sen",
    icon: "🍵",
    rarity: "common",
    description: "Hồi 22% HP tối đa (tối thiểu 150 HP).",
    healPct: 22,
    healMin: 150,
    cleanseSlow: false,
    rageGain: 0,
    cooldownMs: 10000,
    maxStack: 99,
    buyPrice: 16,
    sellPrice: 5,
  },
  {
    id: "heal-lotus-m",
    category: "healing_charm",
    name: "Bùa Sen Ngọc Huế",
    shortName: "Sen Ngọc",
    icon: "🌸",
    rarity: "rare",
    description: "Hồi 40% HP tối đa (tối thiểu 350 HP).",
    healPct: 40,
    healMin: 350,
    cleanseSlow: false,
    rageGain: 0,
    cooldownMs: 12000,
    maxStack: 99,
    buyPrice: 38,
    sellPrice: 12,
  },
  {
    id: "heal-royal-l",
    category: "healing_charm",
    name: "Ngự Dược Thái Y Viện",
    shortName: "Ngự Dược",
    icon: "🧪",
    rarity: "epic",
    description: "Hồi 65% HP tối đa (tối thiểu 700 HP) và hóa giải làm chậm.",
    healPct: 65,
    healMin: 700,
    cleanseSlow: true,
    rageGain: 0,
    cooldownMs: 15000,
    maxStack: 99,
    buyPrice: 85,
    sellPrice: 28,
  },
  {
    id: "heal-elixir-xl",
    category: "healing_charm",
    name: "Linh Đan Cố Đô",
    shortName: "Linh Đan",
    icon: "🏺",
    rarity: "legendary",
    description: "Hồi 100% HP tối đa, giải làm chậm và cộng thêm +15 Nộ.",
    healPct: 100,
    healMin: 1200,
    cleanseSlow: true,
    rageGain: 15,
    cooldownMs: 20000,
    maxStack: 50,
    buyPrice: 180,
    sellPrice: 60,
  },

  // 2. Speed Charms (unified from speedCharms.js)
  {
    id: "speed-10",
    category: "speed_charm",
    legacyTier: "10",
    name: "Bùa Gió Nhẹ (+10%)",
    shortName: "+10% Tốc",
    icon: "🍃",
    rarity: "common",
    description: "Tăng +10% tốc độ di chuyển trong 6.0 giây và hồi nhẹ Nộ.",
    boostPercent: 10,
    multiplier: 1.1,
    durationMs: 6000,
    cooldownMs: 1000,
    maxStack: 99,
    buyPrice: 14,
    sellPrice: 4,
  },
  {
    id: "speed-20",
    category: "speed_charm",
    legacyTier: "20",
    name: "Bùa Lướt Gió (+20%)",
    shortName: "+20% Tốc",
    icon: "💨",
    rarity: "uncommon",
    description: "Tăng +20% tốc độ di chuyển trong 6.0 giây.",
    boostPercent: 20,
    multiplier: 1.2,
    durationMs: 6000,
    cooldownMs: 1000,
    maxStack: 99,
    buyPrice: 30,
    sellPrice: 10,
  },
  {
    id: "speed-30",
    category: "speed_charm",
    legacyTier: "30",
    name: "Bùa Tia Chớp (+30%)",
    shortName: "+30% Tốc",
    icon: "⚡",
    rarity: "rare",
    description: "Tăng +30% tốc độ di chuyển trong 6.0 giây.",
    boostPercent: 30,
    multiplier: 1.3,
    durationMs: 6000,
    cooldownMs: 1000,
    maxStack: 99,
    buyPrice: 65,
    sellPrice: 20,
  },
  {
    id: "speed-100",
    category: "speed_charm",
    legacyTier: "100",
    name: "Bùa Siêu Tốc (+100%)",
    shortName: "+100% Tốc",
    icon: "🌪️",
    rarity: "epic",
    description: "Tăng +100% tốc độ di chuyển trong 5.5 giây.",
    boostPercent: 100,
    multiplier: 2.0,
    durationMs: 5500,
    cooldownMs: 1000,
    maxStack: 99,
    buyPrice: 150,
    sellPrice: 50,
  },

  // 3. Equipment (5 RPG Slots: head, armor, weapon, boots, accessory)
  // 3A. Headgear
  {
    id: "gear-head-straw",
    category: "equipment",
    slot: "head",
    name: "Nón Lá Thường",
    shortName: "Nón Lá",
    icon: "👒",
    rarity: "common",
    minLevel: 1,
    allowedClasses: null,
    description: "Nón lá xứ Huế nhẹ nhàng, tăng phòng thủ và sinh lực nền.",
    skin: { style: "non-la", primary: "#e7ca88", secondary: "#b98a47", accent: "#c93b4b" },
    modifiers: { flat: { hp: 40, def: 4 }, pct: {} },
    maxStack: 10,
    buyPrice: 55,
    sellPrice: 18,
  },
  {
    id: "gear-head-scholar",
    category: "equipment",
    slot: "head",
    name: "Mão Thư Sinh",
    shortName: "Mão Thư Sinh",
    icon: "🎓",
    rarity: "uncommon",
    minLevel: 5,
    allowedClasses: null,
    description: "Mão tri thức giúp tăng HP, phòng thủ và sức mạnh kỹ năng.",
    skin: { style: "scholar-cap", primary: "#1f305e", secondary: "#395694", accent: "#f0c654" },
    modifiers: { flat: { hp: 85, def: 8, skillPowerPct: 5 }, pct: {} },
    maxStack: 10,
    buyPrice: 155,
    sellPrice: 50,
  },
  {
    id: "gear-head-cow-horns",
    category: "equipment",
    slot: "head",
    name: "Mũ Sừng Bò Vàng",
    shortName: "Mũ Sừng Bò",
    icon: "🐂",
    rarity: "rare",
    minLevel: 9,
    allowedClasses: null,
    description: "Chiến mũ rơi từ Boss Bò Vàng Cuồng Nộ với cặp sừng đồng uy mãnh.",
    skin: { style: "bull-helm", primary: "#9c5221", secondary: "#e6a832", accent: "#fff3d6" },
    modifiers: { flat: { hp: 145, atk: 9, def: 13 }, pct: { hpPct: 3 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 125,
  },
  {
    id: "gear-head-bronze",
    category: "equipment",
    slot: "head",
    name: "Mũ Đồng Bảo Hộ",
    shortName: "Mũ Đồng",
    icon: "🛡️",
    rarity: "rare",
    minLevel: 10,
    allowedClasses: null,
    description: "Mũ đúc đồng dày dặn, tăng mạnh giáp và % HP tối đa.",
    skin: { style: "bronze-helm", primary: "#b67e3c", secondary: "#6b4720", accent: "#f6cf6b" },
    modifiers: { flat: { hp: 160, def: 16 }, pct: { hpPct: 4 } },
    maxStack: 10,
    buyPrice: 330,
    sellPrice: 110,
  },
  {
    id: "gear-head-tiger-hood",
    category: "equipment",
    slot: "head",
    name: "Mão Hổ Vằn Sơn Lâm",
    shortName: "Mão Hổ Vằn",
    icon: "🐯",
    rarity: "epic",
    minLevel: 12,
    allowedClasses: null,
    description: "Ngoại trang chiến binh rơi từ Boss Hổ Vằn, tăng công, tốc đánh và chí mạng.",
    skin: { style: "tiger-hood", primary: "#eb6e18", secondary: "#1a1718", accent: "#ffd24a", glow: "#ff922b" },
    modifiers: { flat: { hp: 175, atk: 14, agi: 6, critRate: 4 }, pct: { atkPct: 3 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 195,
  },
  {
    id: "gear-head-lion-crown",
    category: "equipment",
    slot: "head",
    name: "Vương Miện Sư Tử Hoàng Kim",
    shortName: "Miện Sư Tử",
    icon: "🦁",
    rarity: "epic",
    minLevel: 15,
    allowedClasses: null,
    description: "Vương miện bờm vàng rơi từ Boss Sư Tử Hoàng Kim, cộng công lực và chí mạng.",
    skin: { style: "lion-crown", primary: "#f5b82e", secondary: "#91370e", accent: "#ff3b30", glow: "#ffe066" },
    modifiers: { flat: { hp: 230, atk: 16, def: 15, critDmg: 14 }, pct: { atkPct: 4, hpPct: 4 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 265,
  },
  {
    id: "gear-head-elephant",
    category: "equipment",
    slot: "head",
    name: "Mũ Chiến Tượng Cổ",
    shortName: "Mũ Chiến Tượng",
    icon: "👑",
    rarity: "legendary",
    minLevel: 15,
    allowedClasses: null,
    description: "Báu vật rơi từ Boss Voi Chiến & Thủ Lĩnh, tăng cực mạnh HP và giáp.",
    skin: { style: "elephant-helm", primary: "#8e1e26", secondary: "#f5c242", accent: "#fff6db", glow: "#38d9ff" },
    modifiers: { flat: { hp: 280, def: 24, atk: 8 }, pct: { hpPct: 6, defPct: 5 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 290,
  },

  // 3B. Armor & Robes
  {
    id: "gear-armor-cloth",
    category: "equipment",
    slot: "armor",
    name: "Áo Vải Di Sản",
    shortName: "Áo Vải",
    icon: "👕",
    rarity: "common",
    minLevel: 1,
    allowedClasses: null,
    description: "Trang phục dạo phố thoải mái, cộng thêm HP và giáp cơ bản.",
    skin: { style: "cloth-tunic", primary: "#3f7f72", secondary: "#ebd8b0", accent: "#d9913b" },
    modifiers: { flat: { hp: 60, def: 5 }, pct: {} },
    maxStack: 10,
    buyPrice: 65,
    sellPrice: 22,
  },
  {
    id: "gear-armor-silk",
    category: "equipment",
    slot: "armor",
    name: "Áo Dài Lụa Đỏ",
    shortName: "Áo Lụa Đỏ",
    icon: "👘",
    rarity: "uncommon",
    minLevel: 6,
    allowedClasses: null,
    description: "Tà lụa thêu tinh xảo vừa bảo hộ vừa hỗ trợ xoay trở nhanh nhẹn.",
    skin: { style: "crimson-silk", primary: "#b8293d", secondary: "#f4cf6e", accent: "#fff5e1" },
    modifiers: { flat: { hp: 130, def: 11, agi: 3 }, pct: {} },
    maxStack: 10,
    buyPrice: 180,
    sellPrice: 60,
  },
  {
    id: "gear-armor-indigo-robe",
    category: "equipment",
    slot: "armor",
    name: "Bào Lam Kinh Thành",
    shortName: "Bào Lam Huế",
    icon: "🧥",
    rarity: "rare",
    minLevel: 8,
    allowedClasses: null,
    description: "Áo bào lam thêu chỉ bạc Cố Đô giúp tăng uy lực kỹ năng và sinh lực.",
    skin: { style: "indigo-robe", primary: "#27477a", secondary: "#dce8f7", accent: "#69dbff" },
    modifiers: { flat: { hp: 175, def: 14, skillPowerPct: 8 }, pct: { hpPct: 3 } },
    maxStack: 10,
    buyPrice: 280,
    sellPrice: 92,
  },
  {
    id: "gear-armor-buffalo",
    category: "equipment",
    slot: "armor",
    name: "Giáp Da Trâu Rừng",
    shortName: "Giáp Trâu Rừng",
    icon: "🦺",
    rarity: "rare",
    minLevel: 11,
    allowedClasses: null,
    description: "Lớp giáp thuộc da bền chắc chịu đòn trước quái và Boss.",
    skin: { style: "buffalo-plate", primary: "#4c392d", secondary: "#8d6b4e", accent: "#d9b36c" },
    modifiers: { flat: { hp: 230, def: 20 }, pct: { hpPct: 5 } },
    maxStack: 10,
    buyPrice: 360,
    sellPrice: 120,
  },
  {
    id: "gear-armor-tiger-cloak",
    category: "equipment",
    slot: "armor",
    name: "Áo Choàng Vằn Hổ",
    shortName: "Choàng Hổ Vằn",
    icon: "🐅",
    rarity: "epic",
    minLevel: 12,
    allowedClasses: null,
    description: "Áo choàng chiến lợi phẩm từ Boss Hổ Vằn, vừa ngầu vừa tăng ATK & AGI.",
    skin: { style: "tiger-cloak", primary: "#d95f18", secondary: "#1a1414", accent: "#ffd24a", glow: "#ff8c2b" },
    modifiers: { flat: { hp: 245, def: 18, atk: 14, agi: 5 }, pct: { atkPct: 4, hpPct: 4 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 205,
  },
  {
    id: "gear-armor-guardian",
    category: "equipment",
    slot: "armor",
    name: "Thiết Giáp Thủ Lĩnh",
    shortName: "Thiết Giáp",
    icon: "🛡️",
    rarity: "epic",
    minLevel: 15,
    allowedClasses: null,
    description: "Chiến giáp Hoàng Thành tăng vững chắc cả HP% và DEF%.",
    skin: { style: "guardian-armor", primary: "#4c566a", secondary: "#8f212b", accent: "#f0c14b", glow: "#ff6b4a" },
    modifiers: { flat: { hp: 340, def: 28 }, pct: { hpPct: 8, defPct: 6 } },
    maxStack: 10,
    buyPrice: 640,
    sellPrice: 210,
  },
  {
    id: "gear-armor-imperial-dragon",
    category: "equipment",
    slot: "armor",
    name: "Long Bào Cố Đô",
    shortName: "Long Bào",
    icon: "🐉",
    rarity: "legendary",
    minLevel: 17,
    allowedClasses: null,
    description: "Chiến bào Hoàng Gia cực hiếm từ Boss Sư Tử & Voi Chiến Cổ Đại.",
    skin: { style: "imperial-dragon", primary: "#b31c2c", secondary: "#f5c542", accent: "#fff6d1", glow: "#ffd447" },
    modifiers: { flat: { hp: 410, def: 32, atk: 14, skillPowerPct: 10 }, pct: { hpPct: 9, defPct: 7 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 365,
  },

  // 3C. Weapons
  {
    id: "gear-weapon-bamboo",
    category: "equipment",
    slot: "weapon",
    name: "Nhành Trúc Khởi Đầu",
    shortName: "Nhành Trúc",
    icon: "🎋",
    rarity: "common",
    minLevel: 1,
    allowedClasses: null,
    description: "Vũ khí tập luyện nhẹ tay, cộng thêm công vật lý và chí mạng.",
    skin: { style: "bamboo-staff", primary: "#5ea844", secondary: "#3b6e28", accent: "#9ae36b" },
    modifiers: { flat: { atk: 5, critRate: 1.5 }, pct: {} },
    maxStack: 10,
    buyPrice: 70,
    sellPrice: 24,
  },
  {
    id: "gear-weapon-fan",
    category: "equipment",
    slot: "weapon",
    name: "Quạt Giấy Trường Tiền",
    shortName: "Quạt Trường Tiền",
    icon: "🌀",
    rarity: "uncommon",
    minLevel: 5,
    allowedClasses: null,
    description: "Quạt xếp tinh tế tăng ATK, độ linh hoạt và uy lực kỹ năng.",
    skin: { style: "hue-fan", primary: "#d93d54", secondary: "#6b3e26", accent: "#ffd770" },
    modifiers: { flat: { atk: 11, agi: 4, skillPowerPct: 5 }, pct: {} },
    maxStack: 10,
    buyPrice: 175,
    sellPrice: 58,
  },
  {
    id: "gear-weapon-brush",
    category: "equipment",
    slot: "weapon",
    name: "Bút Lông Nghiên Ngọc",
    shortName: "Bút Nghiên Ngọc",
    icon: "🖌️",
    rarity: "rare",
    minLevel: 9,
    allowedClasses: null,
    description: "Pháp bảo văn võ song toàn tăng ATK%, tỷ lệ chí mạng và kỹ năng.",
    skin: { style: "jade-brush", primary: "#2c8c7c", secondary: "#3b2316", accent: "#6bf2e0", glow: "#45e6d2" },
    modifiers: { flat: { atk: 18, critRate: 4, skillPowerPct: 10 }, pct: { atkPct: 4 } },
    maxStack: 10,
    buyPrice: 320,
    sellPrice: 105,
  },
  {
    id: "gear-weapon-cow-mace",
    category: "equipment",
    slot: "weapon",
    name: "Chùy Đồng Bò Điên",
    shortName: "Chùy Bò Điên",
    icon: "🔨",
    rarity: "rare",
    minLevel: 10,
    allowedClasses: null,
    description: "Chùy chiến nặng nề rơi từ Boss Bò Vàng Cuồng Nộ, đập nát phòng tuyến địch.",
    skin: { style: "brass-mace", primary: "#c78b2e", secondary: "#4f3222", accent: "#ffe074", glow: "#ff9b26" },
    modifiers: { flat: { atk: 22, hp: 90, critDmg: 10 }, pct: { atkPct: 5 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 145,
  },
  {
    id: "gear-weapon-horn",
    category: "equipment",
    slot: "weapon",
    name: "Sừng Đồng Cuồng Nộ",
    shortName: "Sừng Cuồng Nộ",
    icon: "🔱",
    rarity: "epic",
    minLevel: 12,
    allowedClasses: null,
    description: "Vũ khí hạng nặng mang sức công phá và sát thương chí mạng cao.",
    skin: { style: "horn-halberd", primary: "#d49b38", secondary: "#3b2820", accent: "#ff6633", glow: "#ff9e2c" },
    modifiers: { flat: { atk: 26, critDmg: 14 }, pct: { atkPct: 7 } },
    maxStack: 10,
    buyPrice: 560,
    sellPrice: 185,
  },
  {
    id: "gear-weapon-imperial-spear",
    category: "equipment",
    slot: "weapon",
    name: "Trường Thương Ngự Lâm",
    shortName: "Thương Ngự Lâm",
    icon: "🗡️",
    rarity: "epic",
    minLevel: 14,
    allowedClasses: null,
    description: "Thương mũi vàng tua đỏ của đội quân Hoàng Thành, tầm đánh và kỹ năng vượt trội.",
    skin: { style: "imperial-spear", primary: "#f2c14e", secondary: "#7c1c24", accent: "#fff3cc", glow: "#ffbe3b" },
    modifiers: { flat: { atk: 28, skillPowerPct: 12, critRate: 4 }, pct: { atkPct: 7 } },
    maxStack: 10,
    buyPrice: 600,
    sellPrice: 200,
  },
  {
    id: "gear-weapon-claw",
    category: "equipment",
    slot: "weapon",
    name: "Trảo Hoàng Kim",
    shortName: "Trảo Hoàng Kim",
    icon: "⚔️",
    rarity: "legendary",
    minLevel: 16,
    allowedClasses: null,
    description: "Thần binh song thủ rơi từ Boss Chúa Sơn Lâm & Sư Tử Hoàng Kim.",
    skin: { style: "golden-claws", primary: "#ffd447", secondary: "#2d1b12", accent: "#ff5c28", glow: "#ffcf33" },
    modifiers: { flat: { atk: 34, critRate: 7, critDmg: 22 }, pct: { atkPct: 9 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 340,
  },
  {
    id: "gear-weapon-tusk-blade",
    category: "equipment",
    slot: "weapon",
    name: "Đại Đao Ngà Chiến",
    shortName: "Đại Đao Ngà",
    icon: "🗡️",
    rarity: "legendary",
    minLevel: 18,
    allowedClasses: null,
    description: "Đại đao khắc cổ văn rơi từ Boss Voi Chiến Cổ Đại, uy lực khuynh đảo chiến trường.",
    skin: { style: "tusk-blade", primary: "#fff3d6", secondary: "#2b4d6e", accent: "#38d9ff", glow: "#38d9ff" },
    modifiers: { flat: { atk: 38, hp: 140, critDmg: 24, skillPowerPct: 10 }, pct: { atkPct: 10 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 380,
  },

  // 3D. Boots & Greaves
  {
    id: "gear-boots-cloth",
    category: "equipment",
    slot: "boots",
    name: "Giày Vải Dạo Phố",
    shortName: "Giày Vải",
    icon: "👟",
    rarity: "common",
    minLevel: 1,
    allowedClasses: null,
    description: "Giày vải êm chân tăng nhẹ nhanh nhẹn và máu tối đa.",
    skin: { style: "cloth-shoes", primary: "#3b82f6", secondary: "#f8fafc", accent: "#93c5fd" },
    modifiers: { flat: { agi: 3, hp: 25 }, pct: {} },
    maxStack: 10,
    buyPrice: 55,
    sellPrice: 18,
  },
  {
    id: "gear-boots-wind",
    category: "equipment",
    slot: "boots",
    name: "Giày Gió Sông Hương",
    shortName: "Giày Gió",
    icon: "🥾",
    rarity: "uncommon",
    minLevel: 6,
    allowedClasses: null,
    description: "Bước chân nhẹ như gió tăng nhanh nhẹn, né và tỉ lệ chí mạng.",
    skin: { style: "wind-boots", primary: "#14b8a6", secondary: "#f8fafc", accent: "#67e8f9", glow: "#5eead4" },
    modifiers: { flat: { agi: 7, critRate: 2.5, hp: 60 }, pct: {} },
    maxStack: 10,
    buyPrice: 165,
    sellPrice: 55,
  },
  {
    id: "gear-boots-iron",
    category: "equipment",
    slot: "boots",
    name: "Ủng Thiết Giáp",
    shortName: "Ủng Thiết Giáp",
    icon: "🥾",
    rarity: "rare",
    minLevel: 10,
    allowedClasses: null,
    description: "Ủng bọc đồng thép cứng cáp bảo vệ đôi chân và tăng khả năng bám trụ.",
    skin: { style: "iron-greaves", primary: "#5a6578", secondary: "#b8823c", accent: "#f2cb68" },
    modifiers: { flat: { hp: 115, def: 12, agi: 5 }, pct: { defPct: 3 } },
    maxStack: 10,
    buyPrice: 295,
    sellPrice: 98,
  },
  {
    id: "gear-boots-shadow",
    category: "equipment",
    slot: "boots",
    name: "Hài Lướt Bóng Đêm",
    shortName: "Hài Bóng Đêm",
    icon: "⚡",
    rarity: "rare",
    minLevel: 12,
    allowedClasses: null,
    description: "Tăng vượt trội AGI, tỉ lệ chí mạng và sát thương chí mạng.",
    skin: { style: "shadow-boots", primary: "#221d38", secondary: "#7c3aed", accent: "#e879f9", glow: "#a855f7" },
    modifiers: { flat: { agi: 12, critRate: 5, critDmg: 10 }, pct: { agiPct: 4 } },
    maxStack: 10,
    buyPrice: 350,
    sellPrice: 115,
  },
  {
    id: "gear-boots-golden-lion",
    category: "equipment",
    slot: "boots",
    name: "Hài Hoàng Kim Lân Vũ",
    shortName: "Hài Lân Vũ",
    icon: "⚡",
    rarity: "legendary",
    minLevel: 16,
    allowedClasses: null,
    description: "Hài cánh vàng rực rơi từ Boss Sư Tử & Voi Chiến, bứt tốc và chí mạng mạnh.",
    skin: { style: "lion-boots", primary: "#f5b82e", secondary: "#911e26", accent: "#fff3c4", glow: "#ffd447" },
    modifiers: { flat: { agi: 15, hp: 120, critRate: 6, critDmg: 14 }, pct: { agiPct: 6 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 310,
  },

  // 3E. Accessories & Halos
  {
    id: "gear-acc-bell",
    category: "equipment",
    slot: "accessory",
    name: "Chuông Đồng May Mắn",
    shortName: "Chuông Đồng",
    icon: "🔔",
    rarity: "common",
    minLevel: 3,
    allowedClasses: null,
    description: "Phụ kiện cổ truyền tăng nhẹ chí mạng và sức mạnh kỹ năng.",
    skin: { style: "bronze-bell", primary: "#e0aa3e", secondary: "#b91c1c", accent: "#fff0b3" },
    modifiers: { flat: { critRate: 2, critDmg: 8, skillPowerPct: 4 }, pct: {} },
    maxStack: 10,
    buyPrice: 85,
    sellPrice: 28,
  },
  {
    id: "gear-acc-lotus",
    category: "equipment",
    slot: "accessory",
    name: "Ngọc Bội Hoa Sen",
    shortName: "Ngọc Hoa Sen",
    icon: "🌸",
    rarity: "rare",
    minLevel: 8,
    allowedClasses: null,
    description: "Ngọc bội tinh khiết giúp tăng sinh lực, kỹ năng và chí mạng.",
    skin: { style: "lotus-pendant", primary: "#f472b6", secondary: "#10b981", accent: "#fce7f3", glow: "#f472b6" },
    modifiers: { flat: { hp: 110, skillPowerPct: 8, critDmg: 12 }, pct: { hpPct: 3 } },
    maxStack: 10,
    buyPrice: 300,
    sellPrice: 100,
  },
  {
    id: "gear-acc-cow-ring",
    category: "equipment",
    slot: "accessory",
    name: "Khuyên Vàng Bò Chiến",
    shortName: "Khuyên Bò Chiến",
    icon: "⭕",
    rarity: "rare",
    minLevel: 10,
    allowedClasses: null,
    description: "Vòng hào quang đồng vàng rơi từ Boss Bò Vàng, gia tăng thể lực và công kích.",
    skin: { style: "bull-ring", primary: "#f59e0b", secondary: "#78350f", accent: "#fef08a", glow: "#fbbf24" },
    modifiers: { flat: { hp: 135, atk: 10, def: 8 }, pct: { hpPct: 4 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 135,
  },
  {
    id: "gear-acc-tiger-fang",
    category: "equipment",
    slot: "accessory",
    name: "Linh Phù Nanh Hổ",
    shortName: "Linh Phù Hổ",
    icon: "🔥",
    rarity: "epic",
    minLevel: 12,
    allowedClasses: null,
    description: "Ba linh tinh hổ phách xoay quanh thân rơi từ Boss Hổ Vằn Sơn Lâm.",
    skin: { style: "tiger-charm", primary: "#fb923c", secondary: "#451a03", accent: "#fef08a", glow: "#ff7b1c" },
    modifiers: { flat: { atk: 14, critRate: 5, critDmg: 16, agi: 4 }, pct: { atkPct: 4 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 205,
  },
  {
    id: "gear-acc-seal",
    category: "equipment",
    slot: "accessory",
    name: "Linh Ấn Kỳ Đài",
    shortName: "Linh Ấn",
    icon: "💠",
    rarity: "epic",
    minLevel: 14,
    allowedClasses: null,
    description: "Ấn tín cao cấp cộng đồng thời công lực, kỹ năng và chí mạng.",
    skin: { style: "imperial-seal", primary: "#38bdf8", secondary: "#0f766e", accent: "#bae6fd", glow: "#22d3ee" },
    modifiers: { flat: { atk: 14, skillPowerPct: 14, critRate: 4, critDmg: 16 }, pct: { atkPct: 5 } },
    maxStack: 10,
    buyPrice: 620,
    sellPrice: 205,
  },
  {
    id: "gear-acc-tusk",
    category: "equipment",
    slot: "accessory",
    name: "Ngà Voi Hộ Mệnh",
    shortName: "Ngà Hộ Mệnh",
    icon: "🐘",
    rarity: "legendary",
    minLevel: 18,
    allowedClasses: null,
    description: "Bảo vật tối thượng rơi từ Boss Voi Chiến Cổ Đại.",
    skin: { style: "ancient-tusk", primary: "#fff6db", secondary: "#0ea5e9", accent: "#fbbf24", glow: "#38d9ff" },
    modifiers: { flat: { hp: 260, atk: 18, def: 16, critDmg: 20 }, pct: { hpPct: 6, atkPct: 5 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 360,
  },

  // 4. Loot Materials (sold to NPC merchants for Xu)
  {
    id: "loot-cat-claw",
    category: "loot_material",
    name: "Vuốt Mèo Hoang",
    shortName: "Vuốt Mèo",
    icon: "🐾",
    rarity: "common",
    description: "Chiến lợi phẩm từ Mèo hoang / Mèo đen. Bán cho NPC để nhận Xu.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 8,
  },
  {
    id: "loot-dog-fang",
    category: "loot_material",
    name: "Nanh Chó Rừng",
    shortName: "Nanh Rừng",
    icon: "🦴",
    rarity: "uncommon",
    description: "Chiến lợi phẩm từ đàn chó hoang và Chó sói. Bán cho NPC đổi Xu.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 14,
  },
  {
    id: "loot-buffalo-horn",
    category: "loot_material",
    name: "Sừng Trâu Đồng",
    shortName: "Sừng Trâu",
    icon: "🥐",
    rarity: "rare",
    description: "Chiến lợi phẩm từ Trâu đồng. Giá thu mua cao tại các tiệm NPC.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 24,
  },
  {
    id: "loot-cow-emblem",
    category: "loot_material",
    name: "Chuông Vàng Bò Điên",
    shortName: "Chuông Bò",
    icon: "🔔",
    rarity: "rare",
    description: "Chiến lợi phẩm Boss Bò Vàng Cuồng Nộ.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 55,
  },
  {
    id: "loot-tiger-pelt",
    category: "loot_material",
    name: "Vằn Hổ Sơn Lâm",
    shortName: "Vằn Hổ",
    icon: "🐅",
    rarity: "epic",
    description: "Chiến lợi phẩm Boss Hổ Vằn Chúa Sơn Lâm.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 70,
  },
  {
    id: "loot-iron-crest",
    category: "loot_material",
    name: "Giáp Sừng Thiết Trâu",
    shortName: "Giáp Thiết Trâu",
    icon: "🛡️",
    rarity: "epic",
    description: "Chiến lợi phẩm Boss Trâu Thủ Lĩnh Thiết Giáp.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 85,
  },
  {
    id: "loot-lion-mane",
    category: "loot_material",
    name: "Bờm Sư Tử Hoàng Kim",
    shortName: "Bờm Sư Tử",
    icon: "🦁",
    rarity: "legendary",
    description: "Chiến lợi phẩm Boss Sư Tử Hoàng Kim.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 105,
  },
  {
    id: "loot-ancient-tusk",
    category: "loot_material",
    name: "Mảnh Ngà Chiến Tượng",
    shortName: "Ngà Chiến Tượng",
    icon: "🐘",
    rarity: "legendary",
    description: "Chiến lợi phẩm tối thượng từ Boss Voi Chiến Cổ Đại.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 135,
  },
  {
    id: "loot-croc-scale",
    category: "loot_material",
    name: "Vảy Cá Sấu Sông Hương",
    shortName: "Vảy Cá Sấu",
    icon: "🐊",
    rarity: "rare",
    description: "Lớp giáp vảy cứng bóng từ Boss Cá Sấu Sông Hương.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 68,
  },
  {
    id: "loot-dino-fang",
    category: "loot_material",
    name: "Răng Khủng Long Bạo Chúa",
    shortName: "Răng Khủng Long",
    icon: "🦖",
    rarity: "legendary",
    description: "Chiếc nanh khổng lồ sắc lẹm rơi từ Boss Khủng Long Bạo Chúa.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 128,
  },
  {
    id: "loot-rhino-horn",
    category: "loot_material",
    name: "Sừng Tê Giác Thiết Giáp",
    shortName: "Sừng Tê Giác",
    icon: "🦏",
    rarity: "epic",
    description: "Chiến lợi phẩm cứng như thép từ Boss Tê Giác Thiết Giáp.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 92,
  },
  {
    id: "loot-market-ledger",
    category: "loot_material",
    name: "Sổ Cái Xó Chợ",
    shortName: "Sổ Xó Chợ",
    icon: "📒",
    rarity: "rare",
    description: "Cuốn sổ thu thuế bí mật của Boss Trùm Xó Chợ.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 65,
  },
  {
    id: "loot-forge-ember",
    category: "loot_material",
    name: "Than Hồng Lò Rèn",
    shortName: "Than Lò Rèn",
    icon: "🔥",
    rarity: "epic",
    description: "Khối than rèn rực lửa từ Boss Trùm Lò Rèn.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 88,
  },
  {
    id: "loot-dong-ba-hairpin",
    category: "loot_material",
    name: "Trâm Vàng Đông Ba",
    shortName: "Trâm Đông Ba",
    icon: "👑",
    rarity: "legendary",
    description: "Tín vật quyền uy của Boss Chị Đại Đông Ba.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 102,
  },
  {
    id: "loot-ngu-binh-badge",
    category: "loot_material",
    name: "Lệnh Bài Ngự Bình",
    shortName: "Lệnh Ngự Bình",
    icon: "🪪",
    rarity: "legendary",
    description: "Lệnh bài thông hành sơn lâm của Boss Anh Cả Ngự Bình.",
    maxStack: 99,
    buyPrice: 0,
    sellPrice: 118,
  },
];

export const ITEM_DEFINITIONS = Object.freeze(
  RAW_ITEMS.map((item) => Object.freeze({
    ...item,
    maxStack: Math.max(1, Math.floor(Number(item.maxStack) || 99)),
    buyPrice: Math.max(0, Math.floor(Number(item.buyPrice) || 0)),
    sellPrice: Math.max(0, Math.floor(Number(item.sellPrice) || 0)),
  })),
);

export const ITEM_BY_ID = Object.freeze(
  Object.fromEntries(ITEM_DEFINITIONS.map((item) => [item.id, item])),
);

export const LEGACY_TIER_TO_ITEM_ID = Object.freeze({
  "10": "speed-10",
  "20": "speed-20",
  "30": "speed-30",
  "100": "speed-100",
});

export const ITEM_ID_TO_LEGACY_TIER = Object.freeze({
  "speed-10": "10",
  "speed-20": "20",
  "speed-30": "30",
  "speed-100": "100",
});

export function getItemDefinition(itemId) {
  if (typeof itemId !== "string") return null;
  return ITEM_BY_ID[itemId.trim()] || null;
}

export function listItemsByCategory(category) {
  return ITEM_DEFINITIONS.filter((item) => item.category === category);
}

export function isConsumableCharm(itemOrId) {
  const def = typeof itemOrId === "string" ? getItemDefinition(itemOrId) : itemOrId;
  return Boolean(def && (def.category === "healing_charm" || def.category === "speed_charm"));
}

export function speedItemIdForTier(tier) {
  const key = String(tier ?? "").trim();
  return LEGACY_TIER_TO_ITEM_ID[key] || null;
}

export function tierForSpeedItemId(itemId) {
  if (typeof itemId !== "string") return null;
  return ITEM_ID_TO_LEGACY_TIER[itemId.trim()] || null;
}

export function inventoryListToMap(inventoryList = []) {
  const map = {};
  if (Array.isArray(inventoryList)) {
    for (const row of inventoryList) {
      if (!row || typeof row !== "object") continue;
      const def = getItemDefinition(row.itemId);
      if (!def) continue;
      const qty = Math.max(0, Math.min(def.maxStack, Math.floor(Number(row.qty) || 0)));
      if (qty > 0) {
        map[def.id] = qty;
      }
    }
  } else if (inventoryList && typeof inventoryList === "object") {
    for (const [rawId, rawQty] of Object.entries(inventoryList)) {
      const def = getItemDefinition(rawId);
      if (!def) continue;
      const qty = Math.max(0, Math.min(def.maxStack, Math.floor(Number(rawQty) || 0)));
      if (qty > 0) {
        map[def.id] = qty;
      }
    }
  }
  return map;
}

export function inventoryMapToList(inventoryMap = {}, updatedAt = 0) {
  const map = inventoryListToMap(inventoryMap);
  return Object.entries(map).map(([itemId, qty]) => ({
    itemId,
    qty,
    unlocked: qty > 0,
    updatedAt: Math.max(0, Math.floor(Number(updatedAt) || 0)),
  }));
}

export function sanitizeAccountInventory(rawInventory = [], updatedAt = 0) {
  return inventoryMapToList(inventoryListToMap(rawInventory), updatedAt);
}

export function sanitizeInventoryByAvatar(
  rawMap = {},
  optsOrFallbackAvatarId = {},
  maybeFallbackInventory = null,
) {
  let options = {};
  if (typeof optsOrFallbackAvatarId === "string") {
    options = {
      fallbackAvatarId: optsOrFallbackAvatarId,
      fallbackInventory: Array.isArray(maybeFallbackInventory) ||
        (maybeFallbackInventory && typeof maybeFallbackInventory === "object")
        ? maybeFallbackInventory
        : [],
    };
  } else if (optsOrFallbackAvatarId && typeof optsOrFallbackAvatarId === "object") {
    options = optsOrFallbackAvatarId;
  }
  const {
    characters = [],
    fallbackInventory = null,
    fallbackAvatarId = DEFAULT_AVATAR_ID,
    updatedAt = 0,
  } = options;
  const fallbackId = cleanAvatarId(fallbackAvatarId || DEFAULT_AVATAR_ID);
  const avatarIds = new Set([fallbackId]);
  if (Array.isArray(characters)) {
    for (const c of characters) {
      if (c?.avatarId) avatarIds.add(cleanAvatarId(c.avatarId));
    }
  }
  if (rawMap && typeof rawMap === "object" && !Array.isArray(rawMap)) {
    for (const key of Object.keys(rawMap)) {
      if (key) avatarIds.add(cleanAvatarId(key));
    }
  }
  const result = {};
  let hasAnyNonEmpty = false;
  for (const avId of avatarIds) {
    const rawList =
      rawMap && typeof rawMap === "object" && !Array.isArray(rawMap) ? rawMap[avId] : null;
    const cleaned =
      Array.isArray(rawList) || (rawList && typeof rawList === "object")
        ? sanitizeAccountInventory(rawList, updatedAt)
        : [];
    if (cleaned.length > 0) hasAnyNonEmpty = true;
    result[avId] = cleaned;
  }
  const hasExplicitFallbackEntry = Boolean(
    rawMap &&
      typeof rawMap === "object" &&
      !Array.isArray(rawMap) &&
      (Array.isArray(rawMap[fallbackId]) ||
        (rawMap[fallbackId] && typeof rawMap[fallbackId] === "object")),
  );
  if (
    !hasAnyNonEmpty &&
    !hasExplicitFallbackEntry &&
    (Array.isArray(fallbackInventory) ||
      (fallbackInventory && typeof fallbackInventory === "object"))
  ) {
    const cleanFallback = sanitizeAccountInventory(fallbackInventory, updatedAt);
    if (cleanFallback.length > 0) {
      result[fallbackId] = cleanFallback;
    }
  }
  return result;
}

export function deriveLegacyCharmInventory(accountInventory = []) {
  const map = inventoryListToMap(accountInventory);
  return {
    10: Math.min(99, map["speed-10"] || 0),
    20: Math.min(99, map["speed-20"] || 0),
    30: Math.min(99, map["speed-30"] || 0),
    100: Math.min(99, map["speed-100"] || 0),
  };
}

export function migrateLegacyCharmInventory(legacyCharmMap = null, existingInventory = []) {
  const map = inventoryListToMap(existingInventory);
  if (legacyCharmMap && typeof legacyCharmMap === "object") {
    for (const [tier, itemId] of Object.entries(LEGACY_TIER_TO_ITEM_ID)) {
      const legacyQty = Math.max(0, Math.floor(Number(legacyCharmMap[tier]) || 0));
      if (legacyQty > 0) {
        const def = getItemDefinition(itemId);
        const merged = Math.max(map[itemId] || 0, legacyQty);
        map[itemId] = Math.min(def?.maxStack || 99, merged);
      }
    }
  }
  return inventoryMapToList(map);
}

export function emptyGearLoadout() {
  return {
    head: null,
    armor: null,
    weapon: null,
    boots: null,
    accessory: null,
  };
}

export function sanitizeCharacterGear(
  rawGear = null,
  { inventoryMap = null, characterLevel = 99, classId = null } = {},
) {
  const out = emptyGearLoadout();
  if (!rawGear || typeof rawGear !== "object") return out;
  const invMap = inventoryMap ? inventoryListToMap(inventoryMap) : null;
  const safeLv = Math.max(1, Math.floor(Number(characterLevel) || 1));
  for (const slot of GEAR_SLOTS) {
    const rawId = rawGear[slot];
    if (typeof rawId !== "string" || !rawId.trim()) {
      out[slot] = null;
      continue;
    }
    const def = getItemDefinition(rawId);
    if (!def || def.category !== "equipment" || def.slot !== slot) {
      out[slot] = null;
      continue;
    }
    if (invMap && (invMap[def.id] || 0) <= 0) {
      out[slot] = null;
      continue;
    }
    if ((def.minLevel || 1) > safeLv) {
      out[slot] = null;
      continue;
    }
    if (Array.isArray(def.allowedClasses) && classId && !def.allowedClasses.includes(classId)) {
      out[slot] = null;
      continue;
    }
    out[slot] = def.id;
  }
  return out;
}

export function countEquippedCopiesForAvatar(equippedGear = null, itemId) {
  if (!equippedGear || typeof equippedGear !== "object" || !itemId) {
    return 0;
  }
  let count = 0;
  for (const slot of GEAR_SLOTS) {
    if (equippedGear[slot] === itemId) count += 1;
  }
  return count;
}

export function countEquippedCopies(equippedGearByAvatar = {}, itemId) {
  if (!equippedGearByAvatar || typeof equippedGearByAvatar !== "object" || !itemId) {
    return 0;
  }
  let count = 0;
  for (const gear of Object.values(equippedGearByAvatar)) {
    count += countEquippedCopiesForAvatar(gear, itemId);
  }
  return count;
}

export function sanitizeQuickSlots(rawSlots = null) {
  const base = [...DEFAULT_QUICK_SLOTS];
  if (!Array.isArray(rawSlots) || rawSlots.length === 0) {
    return base;
  }
  const out = [null, null, null, null];
  const seen = new Set();
  for (let i = 0; i < 4; i++) {
    const raw = rawSlots[i];
    if (raw === null || raw === "") {
      out[i] = null;
      continue;
    }
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim();
    const mapped = LEGACY_TIER_TO_ITEM_ID[trimmed] || trimmed;
    const def = getItemDefinition(mapped);
    if (def && isConsumableCharm(def) && !seen.has(def.id)) {
      out[i] = def.id;
      seen.add(def.id);
    }
  }
  if (out.every((id) => id === null)) {
    return base;
  }
  return out;
}

export function sanitizeAccountQuickSlotsMap(rawMap = {}, characters = []) {
  const result = {};
  const avatarIds = new Set(
    Array.isArray(characters) && characters.length > 0
      ? characters.map((c) => cleanAvatarId(c?.avatarId || DEFAULT_AVATAR_ID))
      : [DEFAULT_AVATAR_ID],
  );
  if (rawMap && typeof rawMap === "object") {
    for (const avId of Object.keys(rawMap)) {
      avatarIds.add(cleanAvatarId(avId));
    }
  }
  for (const avId of avatarIds) {
    result[avId] = sanitizeQuickSlots(rawMap?.[avId]);
  }
  return result;
}

export function aggregateEquipmentModifiers(equippedGear = null) {
  const flat = {
    hp: 0,
    atk: 0,
    def: 0,
    agi: 0,
    critRate: 0,
    critDmg: 0,
    skillPowerPct: 0,
  };
  const pct = {
    hpPct: 0,
    atkPct: 0,
    defPct: 0,
    agiPct: 0,
  };
  if (!equippedGear || typeof equippedGear !== "object") {
    return { flat, pct };
  }
  const slotsSource = Array.isArray(equippedGear)
    ? equippedGear
    : GEAR_SLOTS.map((slot) => equippedGear[slot]);

  for (const itemOrId of slotsSource) {
    if (!itemOrId) continue;
    const def = typeof itemOrId === "string" ? getItemDefinition(itemOrId) : itemOrId;
    if (!def || def.category !== "equipment" || !def.modifiers) continue;
    const f = def.modifiers.flat || {};
    const p = def.modifiers.pct || {};
    flat.hp += Number(f.hp) || 0;
    flat.atk += Number(f.atk) || 0;
    flat.def += Number(f.def) || 0;
    flat.agi += Number(f.agi) || 0;
    flat.critRate += Number(f.critRate) || 0;
    flat.critDmg += Number(f.critDmg) || 0;
    flat.skillPowerPct += Number(f.skillPowerPct) || 0;
    pct.hpPct += Number(p.hpPct) || 0;
    pct.atkPct += Number(p.atkPct) || 0;
    pct.defPct += Number(p.defPct) || 0;
    pct.agiPct += Number(p.agiPct) || 0;
  }
  return { flat, pct };
}

export function formatEquipmentModifiers(itemOrModifiers) {
  const mods = itemOrModifiers?.modifiers || itemOrModifiers;
  if (!mods) return "";
  const f = mods.flat || {};
  const p = mods.pct || {};
  const parts = [];
  if (f.hp) parts.push(`+${f.hp} HP`);
  if (p.hpPct) parts.push(`+${p.hpPct}% HP`);
  if (f.atk) parts.push(`+${f.atk} ATK`);
  if (p.atkPct) parts.push(`+${p.atkPct}% ATK`);
  if (f.def) parts.push(`+${f.def} DEF`);
  if (p.defPct) parts.push(`+${p.defPct}% DEF`);
  if (f.agi) parts.push(`+${f.agi} AGI`);
  if (p.agiPct) parts.push(`+${p.agiPct}% AGI`);
  if (f.critRate) parts.push(`+${f.critRate}% Tỉ lệ CM`);
  if (f.critDmg) parts.push(`+${f.critDmg}% ST CM`);
  if (f.skillPowerPct) parts.push(`+${f.skillPowerPct}% Sức mạnh KN`);
  return parts.join(" · ");
}
