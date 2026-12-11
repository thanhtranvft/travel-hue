import { AVATAR_CATALOG, cleanAvatarId, DEFAULT_AVATAR_ID } from "../network/protocol.js";

const AVATAR_LABEL_MAP = Object.freeze(
  Object.fromEntries(AVATAR_CATALOG.map((a) => [a.id, a.label])),
);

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
    allowedAvatars: ["cat"],
    description: "Chiến mão hổ vằn chế tác riêng cho Chú mèo vàng, tăng công, tốc đánh và chí mạng.",
    skin: { style: "tiger-hood", baseStyle: "tiger-hood", tier: 1, primary: "#eb6e18", secondary: "#1a1718", accent: "#ffd24a", glow: "#ff922b" },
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
    allowedAvatars: ["dog"],
    description: "Vương miện bờm vàng thiết kế riêng cho Chú chó con, cộng công lực và chí mạng.",
    skin: { style: "lion-crown", baseStyle: "lion-crown", tier: 1, primary: "#f5b82e", secondary: "#91370e", accent: "#ff3b30", glow: "#ffe066" },
    modifiers: { flat: { hp: 230, atk: 16, def: 15, critDmg: 14 }, pct: { atkPct: 4, hpPct: 4 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 265,
  },
  {
    id: "gear-head-boy-crown",
    category: "equipment",
    slot: "head",
    name: "Mão Thủ Lĩnh Quốc Học",
    shortName: "Mão Quốc Học",
    icon: "🎖️",
    rarity: "legendary",
    minLevel: 15,
    allowedClasses: null,
    allowedAvatars: ["boy"],
    description: "Chiến mão tiên phong thiết kế riêng cho Học sinh nam, tăng sinh lực, giáp và uy lực.",
    skin: { style: "boy-captain-helm", primary: "#1d4ed8", secondary: "#f5c542", accent: "#ef4444", glow: "#60a5fa" },
    modifiers: { flat: { hp: 255, atk: 16, def: 18 }, pct: { hpPct: 6, atkPct: 4 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 315,
  },
  {
    id: "gear-head-girl-phoenix",
    category: "equipment",
    slot: "head",
    name: "Trâm Phượng Hoàng Mai",
    shortName: "Trâm Phượng",
    icon: "🌺",
    rarity: "legendary",
    minLevel: 15,
    allowedClasses: null,
    allowedAvatars: ["girl"],
    description: "Trâm cài phượng mai thiết kế riêng cho Học sinh nữ, khuếch đại kỹ năng và chí mạng.",
    skin: { style: "phoenix-hairpin", primary: "#ec4899", secondary: "#fbbf24", accent: "#fff1f2", glow: "#f472b6" },
    modifiers: { flat: { hp: 195, agi: 12, skillPowerPct: 14, critDmg: 18 }, pct: { atkPct: 4 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 315,
  },
  {
    id: "gear-head-aodai-lotus",
    category: "equipment",
    slot: "head",
    name: "Mấn Ngọc Bạch Liên",
    shortName: "Mấn Bạch Liên",
    icon: "🪷",
    rarity: "legendary",
    minLevel: 15,
    allowedClasses: null,
    allowedAvatars: ["ao-dai-woman"],
    description: "Mấn ngọc cung đình thiết kế riêng cho Nữ sinh áo dài, cân bằng sinh lực và hộ thân.",
    skin: { style: "lotus-coronet", primary: "#f8fafc", secondary: "#14b8a6", accent: "#fde047", glow: "#5eead4" },
    modifiers: { flat: { hp: 260, def: 18, agi: 8, skillPowerPct: 10 }, pct: { hpPct: 6 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 320,
  },
  {
    id: "gear-head-scholar-laureate",
    category: "equipment",
    slot: "head",
    name: "Mão Trạng Nguyên Kinh Đô",
    shortName: "Mão Trạng",
    icon: "🎓",
    rarity: "legendary",
    minLevel: 15,
    allowedClasses: null,
    allowedAvatars: ["scholar"],
    description: "Mão trạng nguyên cánh chuồn thiết kế riêng cho Thầy đồ, tăng mạnh kỹ năng và chí mạng.",
    skin: { style: "laureate-hat", primary: "#1e293b", secondary: "#f59e0b", accent: "#38bdf8", glow: "#38bdf8" },
    modifiers: { flat: { hp: 210, atk: 15, skillPowerPct: 16, critRate: 5 }, pct: { atkPct: 4 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 320,
  },
  {
    id: "gear-head-cat-mask",
    category: "equipment",
    slot: "head",
    name: "Mặt Nạ Linh Miêu Ảnh",
    shortName: "Nạ Linh Miêu",
    icon: "🐱",
    rarity: "legendary",
    minLevel: 15,
    allowedClasses: null,
    allowedAvatars: ["cat"],
    description: "Mặt nạ linh miêu thiết kế riêng cho Chú mèo vàng, bùng nổ tỉ lệ và sát thương chí mạng.",
    skin: { style: "lynx-shadow-mask", primary: "#f97316", secondary: "#1f2937", accent: "#fde047", glow: "#fb923c" },
    modifiers: { flat: { hp: 180, agi: 11, critRate: 7, critDmg: 22 }, pct: { atkPct: 4 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 320,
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
    allowedAvatars: ["buffalo"],
    description: "Báu vật thiết kế riêng cho Chú trâu đen, tăng cực mạnh HP và giáp hộ thể.",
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
    allowedAvatars: ["cat"],
    description: "Áo choàng vằn hổ thiết kế riêng cho Chú mèo vàng, tăng mạnh ATK & AGI.",
    skin: { style: "tiger-cloak", baseStyle: "tiger-cloak", tier: 1, primary: "#d95f18", secondary: "#1a1414", accent: "#ffd24a", glow: "#ff8c2b" },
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
    allowedAvatars: ["boy"],
    description: "Chiến giáp Hoàng Thành thiết kế riêng cho Học sinh nam, tăng vững chắc HP% và DEF%.",
    skin: { style: "guardian-armor", baseStyle: "guardian-armor", tier: 1, primary: "#4c566a", secondary: "#8f212b", accent: "#f0c14b", glow: "#ff6b4a" },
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
    allowedAvatars: ["boy"],
    description: "Chiến bào Hoàng Gia chế tác riêng cho Học sinh nam, công thủ toàn diện trên chiến trường.",
    skin: { style: "imperial-dragon", primary: "#b31c2c", secondary: "#f5c542", accent: "#fff6d1", glow: "#ffd447" },
    modifiers: { flat: { hp: 410, def: 32, atk: 14, skillPowerPct: 10 }, pct: { hpPct: 9, defPct: 7 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 365,
  },
  {
    id: "gear-armor-girl-starlight",
    category: "equipment",
    slot: "armor",
    name: "Vũ Y Hoa Mai Kinh Thành",
    shortName: "Vũ Y Hoa Mai",
    icon: "🌸",
    rarity: "legendary",
    minLevel: 17,
    allowedClasses: null,
    allowedAvatars: ["girl"],
    description: "Vũ y thêu hoa mai chế tác riêng cho Học sinh nữ, tăng tốc độ, kỹ năng và chí mạng.",
    skin: { style: "starlight-silk", primary: "#db2777", secondary: "#fdf2f8", accent: "#fde047", glow: "#f472b6" },
    modifiers: { flat: { hp: 310, def: 22, agi: 12, skillPowerPct: 16, critDmg: 16 }, pct: { hpPct: 6, agiPct: 5 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 365,
  },
  {
    id: "gear-armor-aodai-celestial",
    category: "equipment",
    slot: "armor",
    name: "Áo Dài Liên Đài Ngọc Bích",
    shortName: "Áo Dài Liên Đài",
    icon: "👘",
    rarity: "legendary",
    minLevel: 17,
    allowedClasses: null,
    allowedAvatars: ["ao-dai-woman"],
    description: "Áo dài tà ngọc bích chế tác riêng cho Nữ sinh áo dài, gia tăng sinh lực và sức mạnh chiêu thức.",
    skin: { style: "celestial-aodai", primary: "#0f766e", secondary: "#f8fafc", accent: "#fde047", glow: "#2dd4bf" },
    modifiers: { flat: { hp: 380, def: 26, agi: 10, skillPowerPct: 14 }, pct: { hpPct: 8, defPct: 6 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 365,
  },
  {
    id: "gear-armor-scholar-celestial",
    category: "equipment",
    slot: "armor",
    name: "Áo Bào Thiên Thư",
    shortName: "Bào Thiên Thư",
    icon: "📜",
    rarity: "legendary",
    minLevel: 16,
    allowedClasses: null,
    allowedAvatars: ["scholar"],
    description: "Trường bào cổ thư chế tác riêng cho Thầy đồ, cường hóa uy lực kỹ năng và công kích.",
    skin: { style: "celestial-scholar-robe", primary: "#1e3a5f", secondary: "#e2e8f0", accent: "#fbbf24", glow: "#38bdf8" },
    modifiers: { flat: { hp: 340, def: 22, atk: 16, skillPowerPct: 18, critRate: 4 }, pct: { hpPct: 7, atkPct: 5 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 355,
  },
  {
    id: "gear-armor-cow-molten",
    category: "equipment",
    slot: "armor",
    name: "Giáp Kim Ngưu Bất Khuất",
    shortName: "Giáp Kim Ngưu",
    icon: "🛡️",
    rarity: "legendary",
    minLevel: 17,
    allowedClasses: null,
    allowedAvatars: ["cow"],
    description: "Chiến giáp kim ngưu chế tác riêng cho Chú bò vàng, khuếch đại sinh lực, giáp và phản công.",
    skin: { style: "molten-bull-armor", primary: "#b45309", secondary: "#451a03", accent: "#fde047", glow: "#f59e0b" },
    modifiers: { flat: { hp: 440, def: 32, atk: 14 }, pct: { hpPct: 10, defPct: 7 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 365,
  },
  {
    id: "gear-armor-buffalo-bastion",
    category: "equipment",
    slot: "armor",
    name: "Huyền Vũ Thiết Trâu Giáp",
    shortName: "Giáp Huyền Vũ",
    icon: "🐃",
    rarity: "legendary",
    minLevel: 17,
    allowedClasses: null,
    allowedAvatars: ["buffalo"],
    description: "Pháo đài thiết giáp chế tác riêng cho Chú trâu đen, phòng tuyến kiên cố bậc nhất.",
    skin: { style: "bastion-buffalo-plate", primary: "#334155", secondary: "#0f172a", accent: "#38d9ff", glow: "#38d9ff" },
    modifiers: { flat: { hp: 460, def: 36, atk: 10 }, pct: { hpPct: 10, defPct: 9 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 375,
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
    id: "gear-weapon-nonla",
    category: "equipment",
    slot: "weapon",
    name: "Phi Nón Lá Huế",
    shortName: "Nón Lá",
    icon: "👒",
    rarity: "uncommon",
    minLevel: 3,
    allowedClasses: null,
    description: "Nón lá viền tre cân bằng khí động học, phóng tầm xa với tỉ lệ chí mạng cao.",
    skin: { style: "nonla-weapon", primary: "#e7ca88", secondary: "#8c5a2b", accent: "#f6cf6b" },
    modifiers: { flat: { atk: 9, agi: 5, critRate: 3 }, pct: {} },
    maxStack: 10,
    buyPrice: 125,
    sellPrice: 42,
  },
  {
    id: "gear-weapon-beercan",
    category: "equipment",
    slot: "weapon",
    name: "Pháo Lon Bia Cố Đô",
    shortName: "Lon Bia",
    icon: "🥫",
    rarity: "rare",
    minLevel: 7,
    allowedClasses: null,
    description: "Lon bia khí nén đặc sản sông Hương, ném nổ bọt ga gây bạo kích bất ngờ.",
    skin: { style: "beercan-weapon", primary: "#15803d", secondary: "#e2e8f0", accent: "#facc15", glow: "#fde047" },
    modifiers: { flat: { atk: 15, agi: 5, critRate: 4, critDmg: 10 }, pct: { atkPct: 3 } },
    maxStack: 10,
    buyPrice: 245,
    sellPrice: 82,
  },
  {
    id: "gear-weapon-inkstone",
    category: "equipment",
    slot: "weapon",
    name: "Nghiên Mực Cổ Đô",
    shortName: "Nghiên Mực",
    icon: "🖋️",
    rarity: "rare",
    minLevel: 8,
    allowedClasses: null,
    description: "Nghiên đá khắc long vân tụ linh khí mặc ngọc, cường hóa sát thương kỹ năng tầm xa.",
    skin: { style: "inkstone", primary: "#1e293b", secondary: "#0f172a", accent: "#38bdf8", glow: "#38bdf8" },
    modifiers: { flat: { atk: 17, skillPowerPct: 12, critRate: 3 }, pct: { atkPct: 4 } },
    maxStack: 10,
    buyPrice: 295,
    sellPrice: 98,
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
    id: "gear-weapon-bow",
    category: "equipment",
    slot: "weapon",
    name: "Cung Tre Xứ Huế",
    shortName: "Cung Tre",
    icon: "🏹",
    rarity: "rare",
    minLevel: 11,
    allowedClasses: null,
    description: "Trường cung tre dẻo dai lắp tiễn ngọc, tăng tốc độ, tỉ lệ chí mạng và sát thương chí mạng.",
    skin: { style: "bamboo-bow", primary: "#0f766e", secondary: "#78350f", accent: "#fde047", glow: "#2dd4bf" },
    modifiers: { flat: { atk: 21, agi: 8, critRate: 5.5, critDmg: 12 }, pct: { atkPct: 5 } },
    maxStack: 10,
    buyPrice: 380,
    sellPrice: 128,
  },
  {
    id: "gear-weapon-scholar-fan",
    category: "equipment",
    slot: "weapon",
    name: "Quạt Pháp Sư Cổ Tự",
    shortName: "Quạt Pháp Sư",
    icon: "🪭",
    rarity: "rare",
    minLevel: 13,
    allowedClasses: null,
    description: "Bạch phiến họa trận pháp, khuếch đại pháp lực và sóng gió tầm xa.",
    skin: { style: "scholar-fan", primary: "#1d4ed8", secondary: "#7c2d12", accent: "#fde047", glow: "#60a5fa" },
    modifiers: { flat: { atk: 24, skillPowerPct: 15, critRate: 4 }, pct: { atkPct: 5 } },
    maxStack: 10,
    buyPrice: 420,
    sellPrice: 142,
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
    allowedAvatars: ["cow"],
    description: "Vũ khí hạng nặng thiết kế riêng cho Chú bò vàng, tăng công phá và chí mạng.",
    skin: { style: "horn-halberd", baseStyle: "horn-halberd", tier: 1, primary: "#d49b38", secondary: "#3b2820", accent: "#ff6633", glow: "#ff9e2c" },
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
    allowedAvatars: ["boy"],
    description: "Thương mũi vàng tua đỏ thiết kế riêng cho Học sinh nam, tầm đánh và kỹ năng vượt trội.",
    skin: { style: "imperial-spear", baseStyle: "imperial-spear", tier: 1, primary: "#f2c14e", secondary: "#7c1c24", accent: "#fff3cc", glow: "#ffbe3b" },
    modifiers: { flat: { atk: 28, skillPowerPct: 12, critRate: 4 }, pct: { atkPct: 7 } },
    maxStack: 10,
    buyPrice: 600,
    sellPrice: 200,
  },
  {
    id: "gear-weapon-boy-dragon-spear",
    category: "equipment",
    slot: "weapon",
    name: "Thương Hào Khí Cố Đô",
    shortName: "Thương Cố Đô",
    icon: "🔱",
    rarity: "legendary",
    minLevel: 16,
    allowedClasses: null,
    allowedAvatars: ["boy"],
    description: "Long thương tiên phong chế tác riêng cho Học sinh nam, công thủ cân bằng và xuyên phá mạnh.",
    skin: { style: "dragon-halberd", primary: "#fbbf24", secondary: "#991b1b", accent: "#60a5fa", glow: "#fbbf24" },
    modifiers: { flat: { atk: 34, hp: 140, def: 12, critRate: 4 }, pct: { atkPct: 8 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 345,
  },
  {
    id: "gear-weapon-girl-phoenix-fans",
    category: "equipment",
    slot: "weapon",
    name: "Song Phiến Phượng Mai",
    shortName: "Song Phiến",
    icon: "🪶",
    rarity: "legendary",
    minLevel: 16,
    allowedClasses: null,
    allowedAvatars: ["girl"],
    description: "Song phiến vũ khúc chế tác riêng cho Học sinh nữ, phóng đại sát thương kỹ năng và bạo kích.",
    skin: { style: "phoenix-fan", primary: "#ec4899", secondary: "#9f1239", accent: "#fef08a", glow: "#f472b6" },
    modifiers: { flat: { atk: 30, agi: 10, skillPowerPct: 18, critDmg: 20 }, pct: { atkPct: 8 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 345,
  },
  {
    id: "gear-weapon-scholar-inkstone",
    category: "equipment",
    slot: "weapon",
    name: "Nghiên Mực Đế Đô",
    shortName: "Nghiên Đế Đô",
    icon: "🖋️",
    rarity: "epic",
    minLevel: 14,
    allowedClasses: null,
    allowedAvatars: ["scholar"],
    description: "Nghiên mặc ngọc cổ truyền chế tác riêng cho Thầy đồ, tung pháp ấn nghiên mực tầm xa cực mạnh.",
    skin: { style: "imperial-inkstone", baseStyle: "imperial-inkstone", tier: 1, primary: "#1e3a5f", secondary: "#0f172a", accent: "#38bdf8", glow: "#38bdf8" },
    modifiers: { flat: { atk: 29, skillPowerPct: 18, critRate: 5, critDmg: 10 }, pct: { atkPct: 7 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 225,
  },
  {
    id: "gear-weapon-aodai-nonla",
    category: "equipment",
    slot: "weapon",
    name: "Phi Nón Lá Ngọc Bích",
    shortName: "Phi Nón Ngọc",
    icon: "👒",
    rarity: "epic",
    minLevel: 12,
    allowedClasses: null,
    allowedAvatars: ["ao-dai-woman"],
    description: "Vũ khí nón lá bài thơ chế tác riêng cho Nữ sinh áo dài, xoáy bén ngọt và chí mạng chuẩn xác.",
    skin: { style: "gilded-nonla-weapon", baseStyle: "gilded-nonla-weapon", tier: 1, primary: "#0f766e", secondary: "#f8fafc", accent: "#fde047", glow: "#2dd4bf" },
    modifiers: { flat: { atk: 24, agi: 11, critRate: 7, critDmg: 15 }, pct: { atkPct: 6 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 205,
  },
  {
    id: "gear-weapon-scholar-divine-brush",
    category: "equipment",
    slot: "weapon",
    name: "Thần Bút Phán Quan",
    shortName: "Thần Bút",
    icon: "🖌️",
    rarity: "legendary",
    minLevel: 17,
    allowedClasses: null,
    allowedAvatars: ["scholar"],
    description: "Thần bút mặc ngọc chế tác riêng cho Thầy đồ, tung chiêu chuẩn xác với sát thương kỹ năng cực cao.",
    skin: { style: "divine-brush", primary: "#0284c7", secondary: "#1e293b", accent: "#fde047", glow: "#38bdf8" },
    modifiers: { flat: { atk: 34, skillPowerPct: 24, critRate: 6, critDmg: 14 }, pct: { atkPct: 9 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 360,
  },
  {
    id: "gear-weapon-dog-fangblade",
    category: "equipment",
    slot: "weapon",
    name: "Song Nha Truy Phong",
    shortName: "Song Nha",
    icon: "⚔️",
    rarity: "legendary",
    minLevel: 16,
    allowedClasses: null,
    allowedAvatars: ["dog"],
    description: "Song đoản đao gió lốc chế tác riêng cho Chú chó con, ra đòn dồn dập và linh hoạt.",
    skin: { style: "wind-fang-blade", primary: "#38bdf8", secondary: "#92400e", accent: "#fef08a", glow: "#38bdf8" },
    modifiers: { flat: { atk: 35, agi: 12, critRate: 6 }, pct: { atkPct: 9, agiPct: 4 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 345,
  },
  {
    id: "gear-weapon-cow-thunder-mace",
    category: "equipment",
    slot: "weapon",
    name: "Đại Chùy Lôi Ngưu",
    shortName: "Chùy Lôi Ngưu",
    icon: "🔨",
    rarity: "legendary",
    minLevel: 16,
    allowedClasses: null,
    allowedAvatars: ["cow"],
    description: "Trọng chùy sấm sét chế tác riêng cho Chú bò vàng, đập nát đội hình bằng sức mạnh áp đảo.",
    skin: { style: "thunder-cow-mace", primary: "#eab308", secondary: "#451a03", accent: "#38bdf8", glow: "#facc15" },
    modifiers: { flat: { atk: 36, hp: 160, def: 10, critDmg: 18 }, pct: { atkPct: 9 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 350,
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
    allowedAvatars: ["cat"],
    description: "Thần binh song thủ chế tác riêng cho Chú mèo vàng, bùng nổ chí mạng chớp nhoáng.",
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
    allowedAvatars: ["buffalo"],
    description: "Đại đao khắc cổ văn chế tác riêng cho Chú trâu đen, uy lực khuynh đảo chiến trường.",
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
    allowedAvatars: ["dog"],
    description: "Hài cánh vàng rực chế tác riêng cho Chú chó con, bứt tốc và chí mạng mạnh.",
    skin: { style: "lion-boots", primary: "#f5b82e", secondary: "#911e26", accent: "#fff3c4", glow: "#ffd447" },
    modifiers: { flat: { agi: 15, hp: 120, critRate: 6, critDmg: 14 }, pct: { agiPct: 6 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 310,
  },
  {
    id: "gear-boots-cat-phantom",
    category: "equipment",
    slot: "boots",
    name: "Hài Ảnh Miêu Vô Thanh",
    shortName: "Hài Ảnh Miêu",
    icon: "🐾",
    rarity: "legendary",
    minLevel: 17,
    allowedClasses: null,
    allowedAvatars: ["cat"],
    description: "Hài bộ pháp vô thanh chế tác riêng cho Chú mèo vàng, tối đa né tránh và đòn chí mạng.",
    skin: { style: "phantom-paws", primary: "#312e81", secondary: "#f97316", accent: "#f0abfc", glow: "#c084fc" },
    modifiers: { flat: { agi: 18, critRate: 7, critDmg: 22, hp: 90 }, pct: { agiPct: 7 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 345,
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
    allowedAvatars: ["cat"],
    description: "Ba linh tinh hổ phách chế tác riêng cho Chú mèo vàng, tăng chí mạng và nhanh nhẹn.",
    skin: { style: "tiger-charm", baseStyle: "tiger-charm", tier: 1, primary: "#fb923c", secondary: "#451a03", accent: "#fef08a", glow: "#ff7b1c" },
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
    allowedAvatars: ["scholar"],
    description: "Ấn tín cao cấp thiết kế riêng cho Thầy đồ, cộng đồng thời công lực, kỹ năng và chí mạng.",
    skin: { style: "imperial-seal", baseStyle: "imperial-seal", tier: 1, primary: "#38bdf8", secondary: "#0f766e", accent: "#bae6fd", glow: "#22d3ee" },
    modifiers: { flat: { atk: 14, skillPowerPct: 14, critRate: 4, critDmg: 16 }, pct: { atkPct: 5 } },
    maxStack: 10,
    buyPrice: 620,
    sellPrice: 205,
  },
  {
    id: "gear-acc-aodai-pearl",
    category: "equipment",
    slot: "accessory",
    name: "Liên Hoa Ngọc Ấn",
    shortName: "Liên Hoa Ấn",
    icon: "🪷",
    rarity: "legendary",
    minLevel: 16,
    allowedClasses: null,
    allowedAvatars: ["ao-dai-woman"],
    description: "Hào quang liên hoa chế tác riêng cho Nữ sinh áo dài, hồi phục nội lực và cường hóa chiêu.",
    skin: { style: "celestial-lotus-halo", primary: "#f472b6", secondary: "#0d9488", accent: "#fef08a", glow: "#5eead4" },
    modifiers: { flat: { hp: 200, def: 12, skillPowerPct: 16, critRate: 4 }, pct: { hpPct: 5 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 340,
  },
  {
    id: "gear-acc-dog-collar",
    category: "equipment",
    slot: "accessory",
    name: "Kim Hoàn Thiên Khuyển",
    shortName: "Kim Hoàn",
    icon: "💫",
    rarity: "legendary",
    minLevel: 15,
    allowedClasses: null,
    allowedAvatars: ["dog"],
    description: "Vòng kim hoàn chế tác riêng cho Chú chó con, tăng mạnh tốc độ đánh, công và chí mạng.",
    skin: { style: "celestial-collar", primary: "#f59e0b", secondary: "#dc2626", accent: "#38bdf8", glow: "#fbbf24" },
    modifiers: { flat: { atk: 18, agi: 14, critRate: 6, hp: 130 }, pct: { atkPct: 5, agiPct: 5 } },
    maxStack: 10,
    buyPrice: 0,
    sellPrice: 325,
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
    allowedAvatars: ["cow"],
    description: "Bảo vật tối thượng chế tác riêng cho Chú bò vàng, tăng HP, công, thủ và bạo kích.",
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

export const BOSS_LOOT_LEVEL_BRACKETS = Object.freeze([
  Object.freeze({ tier: 10, minLevel: 5, maxLevel: 15, rareLv: 10, epicLv: 12, legLv: 15 }),
  Object.freeze({ tier: 20, minLevel: 16, maxLevel: 25, rareLv: 19, epicLv: 20, legLv: 23 }),
  Object.freeze({ tier: 30, minLevel: 26, maxLevel: 35, rareLv: 28, epicLv: 30, legLv: 33 }),
  Object.freeze({ tier: 40, minLevel: 36, maxLevel: 45, rareLv: 38, epicLv: 40, legLv: 43 }),
  Object.freeze({ tier: 50, minLevel: 46, maxLevel: 55, rareLv: 48, epicLv: 50, legLv: 53 }),
  Object.freeze({ tier: 60, minLevel: 56, maxLevel: 65, rareLv: 58, epicLv: 60, legLv: 63 }),
  Object.freeze({ tier: 70, minLevel: 66, maxLevel: 75, rareLv: 68, epicLv: 70, legLv: 73 }),
  Object.freeze({ tier: 80, minLevel: 76, maxLevel: 85, rareLv: 78, epicLv: 80, legLv: 83 }),
  Object.freeze({ tier: 90, minLevel: 86, maxLevel: 94, rareLv: 88, epicLv: 90, legLv: 93 }),
  Object.freeze({ tier: 100, minLevel: 95, maxLevel: 99, rareLv: 95, epicLv: 97, legLv: 99 }),
]);

export function getBossLootLevelRange(bossLevel = 10) {
  const lv = Math.max(1, Math.min(100, Math.round(Number(bossLevel) || 10)));
  for (const bracket of BOSS_LOOT_LEVEL_BRACKETS) {
    if (lv <= bracket.maxLevel) {
      return bracket;
    }
  }
  return BOSS_LOOT_LEVEL_BRACKETS[BOSS_LOOT_LEVEL_BRACKETS.length - 1];
}

const TIER_TITLES = Object.freeze({
  10: Object.freeze({ rare: "Kinh Thành", epic: "Khởi Nguyên", leg: "Hoàng Thành" }),
  20: Object.freeze({ rare: "Trường Tiền", epic: "Lữ Hành", leg: "Hùng Anh" }),
  30: Object.freeze({ rare: "Đông Ba", epic: "Phong Vân", leg: "Vinh Quang" }),
  40: Object.freeze({ rare: "Sông Hương", epic: "Kiên Cường", leg: "Bá Chủ" }),
  50: Object.freeze({ rare: "Ngự Bình", epic: "Tinh Anh", leg: "Thiên Tướng" }),
  60: Object.freeze({ rare: "Quốc Tử", epic: "Hào Kiệt", leg: "Thánh Vệ" }),
  70: Object.freeze({ rare: "Cửu Đỉnh", epic: "Chấn Vũ", leg: "Chiến Thần" }),
  80: Object.freeze({ rare: "Thiên Mụ", epic: "Bất Diệt", leg: "Vô Song" }),
  90: Object.freeze({ rare: "Kinh Đô", epic: "Thái Cổ", leg: "Thần Thoại" }),
  100: Object.freeze({ rare: "Chí Tôn", epic: "Hỗn Mang", leg: "Cửu Thiên" }),
});

const TIER_GLOW_ACCENTS = Object.freeze({
  10: null,
  20: "#60a5fa",
  30: "#34d399",
  40: "#38bdf8",
  50: "#a855f7",
  60: "#f472b6",
  70: "#f59e0b",
  80: "#fb7185",
  90: "#facc15",
  100: "#fde047",
});

const RARE_TIER_TEMPLATES = Object.freeze({
  head: Object.freeze({
    baseStyle: "bronze-helm",
    icon: "🛡️",
    prefix: "Mũ Đồng",
    shortPrefix: "Mũ",
    desc: "Chiến mũ phổ thông dùng cho mọi nhân vật ở bậc cấp cao.",
    palette: { primary: "#b67e3c", secondary: "#6b4720", accent: "#f6cf6b" },
    baseFlat: { hp: 165, def: 15, atk: 8 },
    basePct: { hpPct: 4 },
  }),
  armor: Object.freeze({
    baseStyle: "buffalo-plate",
    icon: "🦺",
    prefix: "Giáp Vệ Binh",
    shortPrefix: "Giáp",
    desc: "Chiến giáp phổ thông bền bỉ, mọi nhân vật đều có thể trang bị.",
    palette: { primary: "#355c7d", secondary: "#6c5b7b", accent: "#f8b195" },
    baseFlat: { hp: 240, def: 20, skillPowerPct: 6 },
    basePct: { hpPct: 5, defPct: 3 },
  }),
  weapon: Object.freeze({
    baseStyle: "brass-mace",
    icon: "⚔️",
    prefix: "Vũ Khí Chiến",
    shortPrefix: "Binh",
    desc: "Binh khí chuẩn mực giúp gia tăng công lực cho mọi nhân vật.",
    palette: { primary: "#c78b2e", secondary: "#4f3222", accent: "#ffe074" },
    baseFlat: { atk: 24, hp: 90, critRate: 3, critDmg: 10 },
    basePct: { atkPct: 5 },
  }),
  boots: Object.freeze({
    baseStyle: "iron-greaves",
    icon: "🥾",
    prefix: "Ủng Hành Quân",
    shortPrefix: "Ủng",
    desc: "Giày giáp phổ thông tăng độ bám trụ và linh hoạt.",
    palette: { primary: "#5a6578", secondary: "#b8823c", accent: "#f2cb68" },
    baseFlat: { hp: 130, def: 12, agi: 8, critRate: 2 },
    basePct: { agiPct: 3 },
  }),
  accessory: Object.freeze({
    baseStyle: "lotus-pendant",
    icon: "🌸",
    prefix: "Ngọc Bội",
    shortPrefix: "Ngọc",
    desc: "Ngọc bội phổ thông tăng nội lực, kỹ năng và chí mạng.",
    palette: { primary: "#f472b6", secondary: "#10b981", accent: "#fce7f3" },
    baseFlat: { hp: 130, atk: 10, skillPowerPct: 8, critDmg: 12 },
    basePct: { hpPct: 3 },
  }),
});

const AVATAR_EQUIPMENT_THEMES = Object.freeze({
  boy: Object.freeze({
    label: "Học sinh nam",
    archetype: "vanguard",
    palette: { primary: "#1d4ed8", secondary: "#991b1b", accent: "#f5c542", glow: "#60a5fa" },
    slots: Object.freeze({
      head: { baseStyle: "boy-captain-helm", icon: "🎖️", epicName: "Mũ Tiên Phong", legName: "Mão Long Tướng" },
      armor: { baseStyle: "imperial-dragon", icon: "🐉", epicName: "Thiết Giáp Hổ Vệ", legName: "Long Bào Cố Đô" },
      weapon: { baseStyle: "dragon-halberd", icon: "🔱", epicName: "Thương Ngự Lâm", legName: "Long Thương Hào Khí" },
      boots: { baseStyle: "vanguard-greaves", icon: "🥾", epicName: "Ủng Tiên Phong", legName: "Chiến Ngoa Long Vũ" },
      accessory: { baseStyle: "dragon-banner-halo", icon: "🚩", epicName: "Huy Hiệu Quốc Học", legName: "Long Kỳ Hộ Mệnh" },
    }),
  }),
  girl: Object.freeze({
    label: "Học sinh nữ",
    archetype: "tactician",
    palette: { primary: "#db2777", secondary: "#9f1239", accent: "#fde047", glow: "#f472b6" },
    slots: Object.freeze({
      head: { baseStyle: "phoenix-hairpin", icon: "🌺", epicName: "Trâm Hoa Mai", legName: "Phượng Quan Hồng Ngọc" },
      armor: { baseStyle: "starlight-silk", icon: "🌸", epicName: "Lụa Vũ Hoa Mai", legName: "Vũ Y Phượng Hoàng" },
      weapon: { baseStyle: "phoenix-fan", icon: "🪶", epicName: "Phiến Mai Hồng", legName: "Song Phiến Phượng Vũ" },
      boots: { baseStyle: "blossom-slippers", icon: "🩰", epicName: "Hài Lụa Mai", legName: "Hài Phượng Đạp Hoa" },
      accessory: { baseStyle: "phoenix-plumage-halo", icon: "✨", epicName: "Vòng Ngọc Mai", legName: "Hào Quang Phượng Vĩ" },
    }),
  }),
  "ao-dai-woman": Object.freeze({
    label: "Nữ sinh áo dài",
    archetype: "archer",
    palette: { primary: "#0f766e", secondary: "#f8fafc", accent: "#fde047", glow: "#2dd4bf" },
    slots: Object.freeze({
      head: { baseStyle: "lotus-coronet", icon: "🪷", epicName: "Mấn Bích Liên", legName: "Mấn Ngọc Liên Đài" },
      armor: { baseStyle: "celestial-aodai", icon: "👘", epicName: "Áo Dài Thanh Ngọc", legName: "Áo Dài Liên Đài" },
      weapon: { baseStyle: "lotus-bow", icon: "🏹", epicName: "Cung Trúc Bạch Liên", legName: "Thần Cung Liên Đài" },
      boots: { baseStyle: "jade-lotus-heels", icon: "👠", epicName: "Guốc Ngọc Hương", legName: "Liên Bộ Hài Ngọc" },
      accessory: { baseStyle: "celestial-lotus-halo", icon: "💠", epicName: "Ngọc Bội Liên Tâm", legName: "Liên Hoa Ngọc Ấn" },
    }),
  }),
  scholar: Object.freeze({
    label: "Thầy đồ",
    archetype: "mage",
    palette: { primary: "#1e3a5f", secondary: "#f59e0b", accent: "#38bdf8", glow: "#38bdf8" },
    slots: Object.freeze({
      head: { baseStyle: "laureate-hat", icon: "🎓", epicName: "Mão Tiến Sĩ", legName: "Mão Trạng Nguyên" },
      armor: { baseStyle: "celestial-scholar-robe", icon: "📜", epicName: "Áo Bào Mặc Ngọc", legName: "Áo Bào Thiên Thư" },
      weapon: { baseStyle: "divine-brush", icon: "🖌️", epicName: "Ngọc Bút Văn Chương", legName: "Thần Bút Phán Quan" },
      boots: { baseStyle: "cloud-scroll-boots", icon: "👞", epicName: "Hài Đạp Mây", legName: "Hài Văn Võ Song Toàn" },
      accessory: { baseStyle: "imperial-seal", icon: "🏮", epicName: "Linh Ấn Kỳ Đài", legName: "Thiên Ấn Bát Quái" },
    }),
  }),
  dog: Object.freeze({
    label: "Chú chó con",
    archetype: "agile",
    palette: { primary: "#f59e0b", secondary: "#92400e", accent: "#38bdf8", glow: "#fbbf24" },
    slots: Object.freeze({
      head: { baseStyle: "lion-crown", icon: "🦁", epicName: "Miện Sư Tử Vàng", legName: "Kim Miện Thiên Khuyển" },
      armor: { baseStyle: "wind-scout-coat", icon: "🦺", epicName: "Giáp Khuyển Phong", legName: "Chiến Bào Lân Vũ" },
      weapon: { baseStyle: "wind-fang-blade", icon: "⚔️", epicName: "Đoản Nha Phong", legName: "Song Nha Truy Phong" },
      boots: { baseStyle: "lion-boots", icon: "⚡", epicName: "Hài Gió Lân", legName: "Hài Hoàng Kim Lân Vũ" },
      accessory: { baseStyle: "celestial-collar", icon: "💫", epicName: "Vòng Phong Linh", legName: "Kim Hoàn Thiên Khuyển" },
    }),
  }),
  cat: Object.freeze({
    label: "Chú mèo vàng",
    archetype: "agile",
    palette: { primary: "#f97316", secondary: "#1f2937", accent: "#f0abfc", glow: "#fb923c" },
    slots: Object.freeze({
      head: { baseStyle: "lynx-shadow-mask", icon: "🐱", epicName: "Mão Hổ Phách", legName: "Mặt Nạ Linh Miêu" },
      armor: { baseStyle: "tiger-cloak", icon: "🐅", epicName: "Choàng Hổ Vằn", legName: "Bào Ảnh Linh Miêu" },
      weapon: { baseStyle: "golden-claws", icon: "🐾", epicName: "Trảo Hổ Phách", legName: "Trảo Hoàng Kim" },
      boots: { baseStyle: "phantom-paws", icon: "⚡", epicName: "Hài Dạ Hành", legName: "Hài Ảnh Miêu Vô Thanh" },
      accessory: { baseStyle: "tiger-charm", icon: "🔥", epicName: "Linh Phù Nanh Hổ", legName: "Hổ Phách Huyễn Ấn" },
    }),
  }),
  cow: Object.freeze({
    label: "Chú bò vàng",
    archetype: "heavy",
    palette: { primary: "#b45309", secondary: "#451a03", accent: "#fde047", glow: "#f59e0b" },
    slots: Object.freeze({
      head: { baseStyle: "molten-bull-helm", icon: "🐂", epicName: "Mũ Sừng Lôi Ngưu", legName: "Vương Mũ Kim Ngưu" },
      armor: { baseStyle: "molten-bull-armor", icon: "🛡️", epicName: "Giáp Đồng Bò Chiến", legName: "Giáp Kim Ngưu Bất Khuất" },
      weapon: { baseStyle: "thunder-cow-mace", icon: "🔨", epicName: "Chùy Sừng Cuồng Nộ", legName: "Đại Chùy Lôi Ngưu" },
      boots: { baseStyle: "molten-hoof-greaves", icon: "🥾", epicName: "Ủng Thiết Đề", legName: "Ủng Chấn Địa Kim Ngưu" },
      accessory: { baseStyle: "ancient-tusk", icon: "⭕", epicName: "Vòng Ngưu Thần", legName: "Ngà Voi Hộ Mệnh" },
    }),
  }),
  buffalo: Object.freeze({
    label: "Chú trâu đen",
    archetype: "heavy",
    palette: { primary: "#334155", secondary: "#0f172a", accent: "#38d9ff", glow: "#38d9ff" },
    slots: Object.freeze({
      head: { baseStyle: "elephant-helm", icon: "👑", epicName: "Mũ Thiết Tượng", legName: "Mũ Chiến Tượng Cổ" },
      armor: { baseStyle: "bastion-buffalo-plate", icon: "🐃", epicName: "Giáp Huyền Thiết", legName: "Huyền Vũ Thiết Trâu Giáp" },
      weapon: { baseStyle: "tusk-blade", icon: "🗡️", epicName: "Đại Đao Huyền Thiết", legName: "Đại Đao Ngà Chiến" },
      boots: { baseStyle: "citadel-iron-boots", icon: "🥾", epicName: "Ủng Pháo Đài", legName: "Thiết Ngoa Bất Bại" },
      accessory: { baseStyle: "citadel-totem-ring", icon: "💠", epicName: "Ấn Huyền Vũ", legName: "Đồ Đằng Pháo Đài" },
    }),
  }),
});

function computeSlotStatTemplate(slot, archetype, mult, rarity) {
  const rBoost = rarity === "legendary" ? 1.28 : 1.0;
  const m = mult * rBoost;
  const flat = {};
  const pct = {};
  const isHeavy = archetype === "heavy";
  const isVanguard = archetype === "vanguard";
  const isAgile = archetype === "agile";
  const isTact = archetype === "tactician";
  const isMage = archetype === "mage";
  const isArcher = archetype === "archer";

  if (slot === "head") {
    flat.hp = Math.round((isHeavy ? 250 : isVanguard ? 235 : isMage ? 155 : isArcher ? 168 : 185) * m);
    flat.def = Math.round((isHeavy || isVanguard ? 18 : isMage ? 8 : isArcher ? 9 : 11) * m);
    if (isAgile || isTact || isArcher) {
      flat.agi = Math.round((isArcher ? 11 : 9) * Math.sqrt(m));
    }
    if (isAgile || isArcher) {
      flat.critRate = Math.min(20, Math.round(((isArcher ? 5 : 4) + Math.log2(m + 1) * 2.2) * 10) / 10);
    }
    if (isTact || isMage) {
      flat.skillPowerPct = Math.round((isMage ? 13 : 10) * Math.sqrt(m));
    }
    if (isHeavy || isVanguard || isMage) {
      flat.atk = Math.round((isMage ? 10 : 12) * m);
    }
    pct.hpPct = Math.min(18, Math.round((rarity === "legendary" ? 5 : 4) + m * (isMage || isArcher ? 1.1 : 1.4)));
  } else if (slot === "armor") {
    flat.hp = Math.round((isHeavy ? 410 : isVanguard ? 380 : isMage ? 255 : isArcher ? 275 : 300) * m);
    flat.def = Math.round((isHeavy || isVanguard ? 30 : isMage ? 14 : isArcher ? 16 : 20) * m);
    if (isAgile || isArcher) flat.agi = Math.round((isArcher ? 12 : 10) * Math.sqrt(m));
    if (isTact || isMage) flat.skillPowerPct = Math.round((isMage ? 16 : 12) * Math.sqrt(m));
    if (isHeavy || isVanguard) flat.atk = Math.round(12 * m);
    pct.hpPct = Math.min(22, Math.round((rarity === "legendary" ? 7 : 5) + m * (isMage || isArcher ? 1.4 : 1.8)));
    pct.defPct = Math.min(18, Math.round((rarity === "legendary" ? 6 : 4) + m * (isMage || isArcher ? 0.9 : 1.3)));
  } else if (slot === "weapon") {
    flat.atk = Math.round((isHeavy ? 34 : isMage ? 35 : isAgile ? 32 : isArcher ? 31 : 30) * m);
    if (isHeavy || isVanguard) flat.hp = Math.round(130 * m);
    if (isAgile) {
      flat.critRate = Math.min(20, Math.round((5 + Math.log2(m + 1) * 2.4) * 10) / 10);
      flat.critDmg = Math.round(16 * Math.sqrt(m));
    } else if (isArcher) {
      flat.critRate = Math.min(22, Math.round((6 + Math.log2(m + 1) * 2.5) * 10) / 10);
      flat.critDmg = Math.round(20 * Math.sqrt(m));
      flat.agi = Math.round(10 * Math.sqrt(m));
    } else if (isMage) {
      flat.skillPowerPct = Math.round(20 * Math.sqrt(m));
      flat.critDmg = Math.round(12 * Math.sqrt(m));
    } else if (isTact) {
      flat.skillPowerPct = Math.round(16 * Math.sqrt(m));
      flat.critDmg = Math.round(14 * Math.sqrt(m));
    } else {
      flat.critDmg = Math.round(12 * Math.sqrt(m));
    }
    pct.atkPct = Math.min(22, Math.round((rarity === "legendary" ? 7 : 5) + m * 1.6));
  } else if (slot === "boots") {
    flat.hp = Math.round((isHeavy ? 140 : isMage ? 85 : 100) * m);
    flat.agi = Math.round((isArcher ? 16 : isAgile ? 14 : isTact ? 11 : isMage ? 5 : 8) * Math.sqrt(m));
    flat.def = Math.round((isHeavy || isVanguard ? 14 : isMage ? 6 : isArcher ? 8 : 9) * m);
    if (isAgile || isArcher) {
      flat.critRate = Math.min(18, Math.round(((isArcher ? 5 : 4) + Math.log2(m + 1) * 2) * 10) / 10);
      flat.critDmg = Math.round((isArcher ? 16 : 14) * Math.sqrt(m));
    }
    if (isMage) {
      flat.skillPowerPct = Math.round(10 * Math.sqrt(m));
    }
    pct.agiPct = isMage
      ? Math.min(8, Math.round(2 + Math.sqrt(m)))
      : Math.min(16, Math.round((rarity === "legendary" ? 5 : 3) + Math.sqrt(m) * (isArcher ? 1.8 : 1.6)));
  } else {
    flat.hp = Math.round((isHeavy || isVanguard ? 190 : isMage ? 115 : 140) * m);
    flat.atk = Math.round((isMage ? 18 : 15) * m);
    if (isTact || isMage) flat.skillPowerPct = Math.round((isMage ? 18 : 14) * Math.sqrt(m));
    if (isAgile || isTact || isArcher) {
      flat.critRate = Math.min(18, Math.round(((isArcher ? 5.5 : 4) + Math.log2(m + 1) * 2) * 10) / 10);
    }
    flat.critDmg = Math.round((isArcher ? 18 : 15) * Math.sqrt(m));
    pct.atkPct = Math.min(16, Math.round((rarity === "legendary" ? 4 : 3) + m * 1.2));
    pct.hpPct = Math.min(14, Math.round((rarity === "legendary" ? 4 : 3) + m * (isMage ? 0.8 : 1.1)));
  }
  return { flat, pct };
}

function buildTieredItems() {
  const existing = RAW_ITEMS;
  const generated = [];

  // Track existing (avatar, slot, rarity, bracketTier) so we don't duplicate existing legacy IDs
  const hasCoverage = (avatarId, slot, rarity, bracket) =>
    existing.some((item) => {
      if (item.category !== "equipment" || item.slot !== slot || item.rarity !== rarity) {
        return false;
      }
      const lv = Number(item.minLevel) || 1;
      if (lv < bracket.minLevel || lv > bracket.maxLevel) return false;
      if (!avatarId) return !Array.isArray(item.allowedAvatars);
      return Array.isArray(item.allowedAvatars) && item.allowedAvatars.includes(avatarId);
    });

  for (let tierIdx = 0; tierIdx < BOSS_LOOT_LEVEL_BRACKETS.length; tierIdx++) {
    const bracket = BOSS_LOOT_LEVEL_BRACKETS[tierIdx];
    const { tier, rareLv, epicLv, legLv } = bracket;
    const titles = TIER_TITLES[tier];
    const mult = 1 + tierIdx * 0.65;
    const tierGlow = TIER_GLOW_ACCENTS[tier];

    // 1. Universal Rare gear for Tier 20..100
    if (tier >= 20) {
      for (const slot of GEAR_SLOTS) {
        if (hasCoverage(null, slot, "rare", bracket)) continue;
        const tpl = RARE_TIER_TEMPLATES[slot];
        const scale = 1 + tierIdx * 0.52;
        const flat = {};
        const pct = {};
        for (const [k, v] of Object.entries(tpl.baseFlat)) {
          flat[k] = k === "critRate" ? Math.min(15, Math.round(v * Math.sqrt(scale) * 10) / 10) : Math.round(v * (k === "agi" || k === "critDmg" || k === "skillPowerPct" ? Math.sqrt(scale) : scale));
        }
        for (const [k, v] of Object.entries(tpl.basePct)) {
          pct[k] = Math.min(18, Math.round(v + tierIdx * 1.2));
        }
        generated.push({
          id: `gear-${slot}-rare-t${tier}`,
          category: "equipment",
          slot,
          name: `${tpl.prefix} ${titles.rare}`,
          shortName: `${tpl.shortPrefix} ${titles.rare}`,
          icon: tpl.icon,
          rarity: "rare",
          minLevel: rareLv,
          allowedClasses: null,
          allowedAvatars: null,
          description: `${tpl.desc} (Bậc Lv.${tier})`,
          skin: {
            style: `${tpl.baseStyle}-r${tier}`,
            baseStyle: tpl.baseStyle,
            tier: tierIdx + 1,
            primary: tpl.palette.primary,
            secondary: tpl.palette.secondary,
            accent: tierGlow || tpl.palette.accent,
            ...(tierGlow ? { glow: tierGlow } : {}),
          },
          modifiers: { flat, pct },
          maxStack: 99,
          buyPrice: 0,
          sellPrice: 120 + tierIdx * 75,
        });
      }
    }

    // 2. Character-exclusive Epic & Legendary gear for all 8 avatars & all 5 slots
    for (const [avatarId, theme] of Object.entries(AVATAR_EQUIPMENT_THEMES)) {
      for (const slot of GEAR_SLOTS) {
        const slotSpec = theme.slots[slot];
        for (const rarity of ["epic", "legendary"]) {
          if (hasCoverage(avatarId, slot, rarity, bracket)) continue;
          const isLeg = rarity === "legendary";
          const baseName = isLeg ? slotSpec.legName : slotSpec.epicName;
          const titleWord = isLeg ? titles.leg : titles.epic;
          const lv = isLeg ? legLv : epicLv;
          const skinAccent = isLeg && tierGlow ? tierGlow : theme.palette.accent;
          generated.push({
            id: `gear-${slot}-${avatarId}-${isLeg ? "leg" : "epic"}-t${tier}`,
            category: "equipment",
            slot,
            name: `${baseName} · ${titleWord}`,
            shortName: `${baseName.split(" ").slice(0, 2).join(" ")} ${tier}`,
            icon: slotSpec.icon,
            rarity,
            minLevel: lv,
            allowedClasses: null,
            allowedAvatars: [avatarId],
            description: `Trang bị ${isLeg ? "Truyền thuyết" : "Sử thi"} bậc Lv.${tier} thiết kế riêng cho ${theme.label}.`,
            skin: {
              style: `${slotSpec.baseStyle}-${isLeg ? "l" : "e"}-t${tier}`,
              baseStyle: slotSpec.baseStyle,
              tier: tierIdx + 1,
              primary: isLeg ? theme.palette.primary : theme.palette.secondary,
              secondary: isLeg ? theme.palette.secondary : theme.palette.primary,
              accent: skinAccent,
              glow: tierGlow || theme.palette.glow,
            },
            modifiers: computeSlotStatTemplate(slot, theme.archetype, mult, rarity),
            maxStack: 99,
            buyPrice: 0,
            sellPrice: (isLeg ? 290 : 185) + tierIdx * (isLeg ? 120 : 85),
          });
        }
      }
    }
  }

  return [...existing, ...generated];
}

const ALL_RAW_ITEMS = buildTieredItems();

export const EQUIPMENT_SELL_PRICE_RATIO = 0.35;

export const ITEM_DEFINITIONS = Object.freeze(
  ALL_RAW_ITEMS.map((item) => {
    const buyPrice = Math.max(0, Math.floor(Number(item.buyPrice) || 0));
    const rawSell = Math.max(0, Math.floor(Number(item.sellPrice) || 0));
    let sellPrice = rawSell;
    if (item.category === "equipment" && rawSell > 0) {
      sellPrice = Math.max(2, Math.round(rawSell * EQUIPMENT_SELL_PRICE_RATIO));
      if (buyPrice > 0) {
        sellPrice = Math.min(sellPrice, Math.max(1, buyPrice - 1));
      }
    }
    return Object.freeze({
      ...item,
      maxStack:
        item.category === "equipment"
          ? Math.max(99, Math.floor(Number(item.maxStack) || 99))
          : Math.max(1, Math.floor(Number(item.maxStack) || 99)),
      buyPrice,
      sellPrice,
    });
  }),
);

export function findEquipmentForBossDrop({
  bossLevel = 10,
  avatarId = null,
  rarity = null,
  slot = null,
} = {}) {
  const range = getBossLootLevelRange(bossLevel);
  const cleanAv = avatarId ? cleanAvatarId(avatarId) : null;
  const rOrderFilter = rarity ? RARITY_META[rarity]?.order || 0 : 0;
  return ITEM_DEFINITIONS.filter((item) => {
    if (item.category !== "equipment") return false;
    const lv = Number(item.minLevel) || 1;
    if (lv < range.minLevel || lv > range.maxLevel) return false;
    if (slot && item.slot !== slot) return false;
    if (rarity && item.rarity !== rarity) return false;
    const rOrder = RARITY_META[item.rarity]?.order || 1;
    if (rOrder >= 4 || rOrderFilter >= 4) {
      if (!cleanAv) return false;
      const allowed = getAllowedAvatarsForItem(item);
      return Array.isArray(allowed) && allowed.includes(cleanAv);
    }
    return !getAllowedAvatarsForItem(item);
  });
}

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

export function isItemOwnedByAvatar(itemOrId, avatarId) {
  const def = typeof itemOrId === "string" ? getItemDefinition(itemOrId) : itemOrId;
  if (!def) return false;
  if (def.category !== "equipment") return true;
  const allowed = getAllowedAvatarsForItem(def);
  if (!Array.isArray(allowed) || allowed.length === 0) return true;
  const cleanAv = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
  return allowed.includes(cleanAv);
}

export function sanitizeAccountInventory(
  rawInventory = [],
  updatedAt = 0,
  { avatarId = null } = {},
) {
  const map = inventoryListToMap(rawInventory);
  if (avatarId) {
    const cleanAv = cleanAvatarId(avatarId);
    for (const itemId of Object.keys(map)) {
      if (!isItemOwnedByAvatar(itemId, cleanAv)) {
        delete map[itemId];
      }
    }
  }
  return inventoryMapToList(map, updatedAt);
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
        ? sanitizeAccountInventory(rawList, updatedAt, { avatarId: avId })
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
    const cleanFallback = sanitizeAccountInventory(fallbackInventory, updatedAt, {
      avatarId: fallbackId,
    });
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

export function getAllowedAvatarsForItem(itemOrId) {
  const def = typeof itemOrId === "string" ? getItemDefinition(itemOrId) : itemOrId;
  if (!def || def.category !== "equipment") return null;
  const rOrder = RARITY_META[def.rarity]?.order || 1;
  if (Array.isArray(def.allowedAvatars) && def.allowedAvatars.length > 0) {
    return def.allowedAvatars;
  }
  // Epic and above (order >= 4) must specify character ownership
  if (rOrder >= 4) {
    return [DEFAULT_AVATAR_ID];
  }
  return null;
}

export function getEquipmentRestrictionLabel(itemOrId) {
  const allowed = getAllowedAvatarsForItem(itemOrId);
  if (!allowed || allowed.length === 0) return "";
  const names = allowed.map((id) => AVATAR_LABEL_MAP[id] || id);
  return `Riêng ${names.join(", ")}`;
}

export function canCharacterEquipItem(
  itemOrId,
  { avatarId = null, characterLevel = 99, classId = null, unlocked = true } = {},
) {
  const def = typeof itemOrId === "string" ? getItemDefinition(itemOrId) : itemOrId;
  if (!def || def.category !== "equipment") {
    return {
      ok: false,
      allowed: false,
      reason: "INVALID_ITEM",
      shortReason: "Không hợp lệ",
      message: "Trang bị không tồn tại.",
      requiredAvatars: null,
      minLevel: 1,
    };
  }
  const minLevel = Math.max(1, Math.floor(Number(def.minLevel) || 1));
  const safeLv = Math.max(1, Math.floor(Number(characterLevel) || 1));
  const requiredAvatars = getAllowedAvatarsForItem(def);
  const cleanTarget = avatarId ? cleanAvatarId(avatarId) : null;

  if (requiredAvatars && cleanTarget && !requiredAvatars.includes(cleanTarget)) {
    const ownerNames = requiredAvatars.map((id) => AVATAR_LABEL_MAP[id] || id).join(", ");
    return {
      ok: false,
      allowed: false,
      reason: "AVATAR_MISMATCH",
      shortReason: `Riêng ${ownerNames}`,
      message: `${def.name} được thiết kế riêng cho ${ownerNames}.`,
      requiredAvatars,
      minLevel,
    };
  }
  if (Array.isArray(def.allowedClasses) && classId && !def.allowedClasses.includes(classId)) {
    return {
      ok: false,
      allowed: false,
      reason: "CLASS_MISMATCH",
      shortReason: "Sai lớp NV",
      message: `${def.name} không phù hợp với lớp nhân vật này.`,
      requiredAvatars,
      minLevel,
    };
  }
  if (!unlocked) {
    return {
      ok: false,
      allowed: false,
      reason: "AVATAR_LOCKED",
      shortReason: "Chưa mở khóa",
      message: "Cần mở khóa nhân vật trước khi mặc trang bị.",
      requiredAvatars,
      minLevel,
    };
  }
  if (safeLv < minLevel) {
    return {
      ok: false,
      allowed: false,
      reason: "LEVEL_LOCKED",
      shortReason: `Cần Lv.${minLevel}`,
      message: `Nhân vật cần đạt Lv.${minLevel} để mặc ${def.name}.`,
      requiredAvatars,
      minLevel,
    };
  }
  return {
    ok: true,
    allowed: true,
    reason: null,
    shortReason: "",
    message: "",
    requiredAvatars,
    minLevel,
  };
}

export function sanitizeCharacterGear(
  rawGear = null,
  { inventoryMap = null, characterLevel = 99, classId = null, avatarId = null } = {},
) {
  const out = emptyGearLoadout();
  if (!rawGear || typeof rawGear !== "object") return out;
  const invMap = inventoryMap ? inventoryListToMap(inventoryMap) : null;
  const safeLv = Math.max(1, Math.floor(Number(characterLevel) || 1));
  const cleanAvId = avatarId ? cleanAvatarId(avatarId) : null;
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
    const check = canCharacterEquipItem(def, {
      avatarId: cleanAvId,
      characterLevel: safeLv,
      classId,
      unlocked: true,
    });
    if (!check.ok) {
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

export const EQUIPMENT_ENHANCE_MAX_LEVEL = 10;
export const QUICK_SELL_MAX_EQUIPMENT_RARITY_ORDER = 4; // Sử thi (epic) trở về trước

export function clampEquipmentEnhanceLevel(level = 0) {
  const n = Math.floor(Number(level) || 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(EQUIPMENT_ENHANCE_MAX_LEVEL, n);
}

export function getEnhanceRequiredDuplicates(currentLevel = 0) {
  const safeLv = clampEquipmentEnhanceLevel(currentLevel);
  if (safeLv >= EQUIPMENT_ENHANCE_MAX_LEVEL) return 0;
  return safeLv + 1;
}

export function getEquipmentEnhanceStatMultiplier(enhanceLevel = 0) {
  const safeLv = clampEquipmentEnhanceLevel(enhanceLevel);
  return 1 + safeLv * 0.12;
}

export function getEnhancedEquipmentModifiers(itemOrId, enhanceLevel = 0) {
  const def = typeof itemOrId === "string" ? getItemDefinition(itemOrId) : itemOrId;
  const baseMods = def?.modifiers || def;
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
  if (!baseMods || typeof baseMods !== "object") {
    return { flat, pct };
  }
  const safeLv = clampEquipmentEnhanceLevel(enhanceLevel);
  const flatMult = getEquipmentEnhanceStatMultiplier(safeLv);
  const pctMult = 1 + safeLv * 0.08;
  const f = baseMods.flat || {};
  const p = baseMods.pct || {};

  const scaleIntFlat = (rawVal) => {
    const val = Math.max(0, Number(rawVal) || 0);
    if (val <= 0) return 0;
    if (safeLv === 0) return Math.round(val);
    return Math.max(Math.round(val) + safeLv, Math.round(val * flatMult));
  };

  flat.hp = scaleIntFlat(f.hp);
  flat.atk = scaleIntFlat(f.atk);
  flat.def = scaleIntFlat(f.def);
  flat.agi = scaleIntFlat(f.agi);
  flat.critRate =
    (Number(f.critRate) || 0) > 0
      ? Math.round((Number(f.critRate) || 0) * flatMult * 10) / 10
      : 0;
  flat.critDmg = scaleIntFlat(f.critDmg);
  flat.skillPowerPct = scaleIntFlat(f.skillPowerPct);

  const scalePct = (rawVal) => {
    const val = Math.max(0, Number(rawVal) || 0);
    if (val <= 0) return 0;
    if (safeLv === 0) return Math.round(val);
    return Math.max(
      Math.round(val) + Math.floor(safeLv / 2),
      Math.round(val * pctMult),
    );
  };

  pct.hpPct = scalePct(p.hpPct);
  pct.atkPct = scalePct(p.atkPct);
  pct.defPct = scalePct(p.defPct);
  pct.agiPct = scalePct(p.agiPct);
  return { flat, pct };
}

export function sanitizeCharacterGearEnhancements(
  raw = null,
  { inventoryMap = null } = {},
) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const invMap = inventoryMap ? inventoryListToMap(inventoryMap) : null;
  for (const [rawId, rawLv] of Object.entries(raw)) {
    const def = getItemDefinition(rawId);
    if (!def || def.category !== "equipment") continue;
    if (invMap && (invMap[def.id] || 0) <= 0) continue;
    const lv = clampEquipmentEnhanceLevel(rawLv);
    if (lv > 0) {
      out[def.id] = lv;
    }
  }
  return out;
}

export function sanitizeGearEnhancementsMap(
  rawMap = {},
  { characters = [], inventoryByAvatar = null } = {},
) {
  const result = {};
  const avatarIds = new Set([DEFAULT_AVATAR_ID]);
  if (Array.isArray(characters)) {
    for (const c of characters) {
      if (c?.avatarId) avatarIds.add(cleanAvatarId(c.avatarId));
    }
  }
  if (rawMap && typeof rawMap === "object" && !Array.isArray(rawMap)) {
    for (const avId of Object.keys(rawMap)) {
      if (avId) avatarIds.add(cleanAvatarId(avId));
    }
  }
  for (const avId of avatarIds) {
    const avInvMap =
      inventoryByAvatar && typeof inventoryByAvatar === "object"
        ? inventoryListToMap(inventoryByAvatar[avId] || [])
        : null;
    const clean = sanitizeCharacterGearEnhancements(rawMap?.[avId], {
      inventoryMap: avInvMap,
    });
    if (Object.keys(clean).length > 0) {
      result[avId] = clean;
    }
  }
  return result;
}

export function canEnhanceEquipment({
  itemId,
  inventoryMap = null,
  currentLevel = 0,
} = {}) {
  const def = getItemDefinition(itemId);
  if (!def || def.category !== "equipment") {
    return {
      ok: false,
      error: "INVALID_ITEM",
      message: "Trang bị không tồn tại.",
      currentLevel: 0,
      nextLevel: 0,
      maxLevel: EQUIPMENT_ENHANCE_MAX_LEVEL,
      requiredDuplicates: 0,
      ownedQty: 0,
      spareCopies: 0,
    };
  }
  const safeCur = clampEquipmentEnhanceLevel(currentLevel);
  const invMap = inventoryListToMap(inventoryMap || {});
  const ownedQty = invMap[def.id] || 0;
  const spareCopies = Math.max(0, ownedQty - 1);
  if (ownedQty <= 0) {
    return {
      ok: false,
      error: "NOT_OWNED",
      message: "Nhân vật chưa sở hữu trang bị này.",
      currentLevel: safeCur,
      nextLevel: safeCur,
      maxLevel: EQUIPMENT_ENHANCE_MAX_LEVEL,
      requiredDuplicates: 0,
      ownedQty: 0,
      spareCopies: 0,
    };
  }
  if (safeCur >= EQUIPMENT_ENHANCE_MAX_LEVEL) {
    return {
      ok: false,
      error: "MAX_ENHANCE_LEVEL",
      message: `${def.name} đã đạt cường hoá tối đa +${EQUIPMENT_ENHANCE_MAX_LEVEL}.`,
      currentLevel: safeCur,
      nextLevel: safeCur,
      maxLevel: EQUIPMENT_ENHANCE_MAX_LEVEL,
      requiredDuplicates: 0,
      ownedQty,
      spareCopies,
    };
  }
  const nextLevel = safeCur + 1;
  const requiredDuplicates = getEnhanceRequiredDuplicates(safeCur);
  if (spareCopies < requiredDuplicates) {
    return {
      ok: false,
      error: "INSUFFICIENT_DUPLICATES",
      message: `Cần ${requiredDuplicates} trang bị giống nhau để cường hoá +${nextLevel} (đang có ${spareCopies}/${requiredDuplicates} bản sao dư).`,
      currentLevel: safeCur,
      nextLevel,
      maxLevel: EQUIPMENT_ENHANCE_MAX_LEVEL,
      requiredDuplicates,
      ownedQty,
      spareCopies,
    };
  }
  return {
    ok: true,
    error: null,
    message: "",
    currentLevel: safeCur,
    nextLevel,
    maxLevel: EQUIPMENT_ENHANCE_MAX_LEVEL,
    requiredDuplicates,
    ownedQty,
    spareCopies,
    remainingQty: ownedQty - requiredDuplicates,
  };
}

export function isQuickSellableEquipment(
  itemOrId,
  { maxRarityOrder = QUICK_SELL_MAX_EQUIPMENT_RARITY_ORDER } = {},
) {
  const def = typeof itemOrId === "string" ? getItemDefinition(itemOrId) : itemOrId;
  if (!def || def.category !== "equipment" || def.sellPrice <= 0) return false;
  const rOrder = RARITY_META[def.rarity]?.order || 1;
  return rOrder <= maxRarityOrder;
}

export function computeQuickSellEquipmentPlan(
  inventoryMapOrList = {},
  {
    equippedGear = null,
    gearEnhancements = null,
    maxRarityOrder = QUICK_SELL_MAX_EQUIPMENT_RARITY_ORDER,
  } = {},
) {
  const invMap = inventoryListToMap(inventoryMapOrList);
  const soldItems = [];
  let gainedCoins = 0;
  let totalQty = 0;
  for (const [itemId, ownedQty] of Object.entries(invMap)) {
    const def = getItemDefinition(itemId);
    if (!def || ownedQty <= 0 || !isQuickSellableEquipment(def, { maxRarityOrder })) {
      continue;
    }
    const equippedCopies = countEquippedCopiesForAvatar(equippedGear, def.id);
    const enhanceLv = clampEquipmentEnhanceLevel(gearEnhancements?.[def.id] || 0);
    const protectedCopies = Math.max(equippedCopies, enhanceLv > 0 ? 1 : 0);
    const sellQty = Math.max(0, ownedQty - protectedCopies);
    if (sellQty <= 0) continue;
    const coins = def.sellPrice * sellQty;
    gainedCoins += coins;
    totalQty += sellQty;
    soldItems.push({
      itemId: def.id,
      name: def.name,
      rarity: def.rarity,
      qty: sellQty,
      coins,
    });
  }
  return {
    soldItems,
    gainedCoins,
    totalQty,
  };
}

export function aggregateEquipmentModifiers(
  equippedGear = null,
  gearEnhancements = null,
) {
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

  const enhancements =
    gearEnhancements && typeof gearEnhancements === "object" ? gearEnhancements : null;

  for (const itemOrId of slotsSource) {
    if (!itemOrId) continue;
    const def = typeof itemOrId === "string" ? getItemDefinition(itemOrId) : itemOrId;
    if (!def || def.category !== "equipment" || !def.modifiers) continue;
    const enhanceLv = enhancements ? clampEquipmentEnhanceLevel(enhancements[def.id] || 0) : 0;
    const scaled = enhanceLv > 0 ? getEnhancedEquipmentModifiers(def, enhanceLv) : def.modifiers;
    const f = scaled.flat || {};
    const p = scaled.pct || {};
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

export function formatEquipmentModifiers(itemOrModifiers, enhanceLevel = 0) {
  const safeLv = clampEquipmentEnhanceLevel(enhanceLevel);
  const mods = itemOrModifiers?.modifiers
    ? safeLv > 0
      ? getEnhancedEquipmentModifiers(itemOrModifiers, safeLv)
      : itemOrModifiers.modifiers
    : itemOrModifiers;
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

export function getWeaponEffectKind(itemOrId) {
  if (!itemOrId) return null;
  const def = typeof itemOrId === "string" ? getItemDefinition(itemOrId) : itemOrId;
  const styleKey =
    def?.skin?.baseStyle ||
    def?.skin?.style ||
    (typeof itemOrId === "string" ? itemOrId.trim() : "");
  switch (styleKey) {
    case "jade-brush":
    case "divine-brush":
    case "gear-weapon-brush":
    case "gear-weapon-scholar-divine-brush":
      return "brush";
    case "hue-fan":
    case "scholar-fan":
    case "phoenix-fan":
    case "gear-weapon-fan":
    case "gear-weapon-scholar-fan":
    case "gear-weapon-girl-phoenix-fans":
      return "fan";
    case "inkstone":
    case "imperial-inkstone":
    case "gear-weapon-inkstone":
    case "gear-weapon-scholar-inkstone":
      return "inkstone";
    case "nonla-weapon":
    case "gilded-nonla-weapon":
    case "gear-weapon-nonla":
    case "gear-weapon-aodai-nonla":
      return "nonla";
    case "beercan-weapon":
    case "gear-weapon-beercan":
      return "beercan";
    case "bamboo-bow":
    case "lotus-bow":
    case "celestial-silk-ribbon":
    case "gear-weapon-bow":
      return "bow";
    default:
      return null;
  }
}
