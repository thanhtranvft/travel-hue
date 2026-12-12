import { AVATAR_CATALOG, cleanAvatarId, DEFAULT_AVATAR_ID } from "../core/network/protocol.js";
import {
  buyShopItem,
  enhanceCharacterGear,
  equipCharacterGear,
  resetCharacterTalents,
  sellShopItem,
  updateAccountQuickSlots,
  updateCharacterSkillLoadout,
  upgradeCharacterSkill,
  upgradeCharacterTalent,
} from "../core/network/accountClient.js";
import {
  getAvatarMinLevel,
  getMaxCharacterLevel,
  isAvatarUnlockedForAccount,
} from "../core/progression/progressionCatalog.js";
import {
  computeCharacterStats,
  getClassArchetypeForAvatar,
} from "../core/progression/statsCatalog.js";
import {
  BATTLE_SLOT_KEYS,
  BATTLE_SLOT_LABELS,
  getSkillDefinition,
  getSkillRankFromList,
} from "../core/progression/skillsCatalog.js";
import {
  computeTalentPointSummary,
  formatTalentBonusSummaryLines,
  getTalentDefinition,
} from "../core/progression/talentsCatalog.js";
import {
  canCharacterEquipItem,
  canEnhanceEquipment,
  clampEquipmentEnhanceLevel,
  computeQuickSellEquipmentPlan,
  countEquippedCopiesForAvatar,
  DEFAULT_QUICK_SLOTS,
  EQUIPMENT_ENHANCE_MAX_LEVEL,
  formatEquipmentModifiers,
  GEAR_SLOT_LABELS,
  GEAR_SLOTS,
  getEquipmentRestrictionLabel,
  getItemDefinition,
  inventoryListToMap,
  isConsumableCharm,
  RARITY_META,
  sanitizeQuickSlots,
} from "../core/progression/itemsCatalog.js";
import {
  getNpcMerchant,
  getNpcStockItems,
  NPC_MERCHANTS,
} from "../core/progression/npcShopCatalog.js";
import { getScopedSkillPanelData } from "./SkillPanelUI.js";
import { renderSkillTreePanelHtml } from "./SkillTreeView.js";
import { renderTalentTreePanelHtml } from "./TalentTreeView.js";
import { renderEmptySlotSvg, renderItemIconSvg } from "./itemIconsSvg.js";

const TAB_DEFS = [
  { id: "gear", label: "🛡️ Trang bị & Chỉ số" },
  { id: "bag", label: "🎒 Balo & Phím 1–4" },
  { id: "skills", label: "✨ Kỹ năng" },
  { id: "talents", label: "🌟 Thiên phú" },
  { id: "shop", label: "🏪 Cửa hàng NPC" },
];

const BAG_FILTERS = [
  { id: "all", label: "Tất cả" },
  { id: "healing_charm", label: "💚 Bùa Hồi máu" },
  { id: "speed_charm", label: "⚡ Bùa Tốc độ" },
  { id: "equipment", label: "🛡️ Trang bị" },
  { id: "loot_material", label: "🦴 Chiến lợi phẩm" },
];

const GEAR_SLOT_FILTERS = [
  { id: "all", label: "Tất cả" },
  { id: "head", label: "👒 Nón" },
  { id: "armor", label: "🥋 Áo" },
  { id: "weapon", label: "⚔️ Vũ khí" },
  { id: "boots", label: "👟 Giày" },
  { id: "accessory", label: "🪷 Phụ kiện" },
];

const SHORT_SLOT_LABELS = {
  head: "Nón",
  armor: "Áo",
  weapon: "Vũ khí",
  boots: "Giày",
  accessory: "Phụ kiện",
};

const LEFT_DOLL_SLOTS = ["head", "weapon", "accessory"];
const RIGHT_DOLL_SLOTS = ["armor", "boots"];

const REGION_LABELS = {
  "quoc-hoc": "Quốc Học · Lê Lợi",
  "truong-tien": "Cầu Trường Tiền · Sông Hương",
  "nguyen-chi-dieu": "Ngã 6 Đống Đa · Nguyễn Chí Diểu",
  "quang-trung": "Quang Trung · Nguyễn Huệ",
};

function escapeHtml(text) {
  return String(text ?? "").replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

function rarityMeta(rarity) {
  return RARITY_META[rarity] || RARITY_META.common;
}

export function getCharacterRankLetter(level = 1) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  if (lv >= 40) return "SS";
  if (lv >= 25) return "S";
  if (lv >= 10) return "A";
  return "B";
}

export function computeCombatPower(stats = {}) {
  const maxHp = Math.max(0, Number(stats?.maxHp) || 0);
  const atk = Math.max(0, Number(stats?.atk) || 0);
  const def = Math.max(0, Number(stats?.def) || 0);
  const agi = Math.max(0, Number(stats?.agi) || 0);
  const critRate = Math.max(0, Number(stats?.critRate) || 0);
  const critDmg = Math.max(100, Number(stats?.critDmg) || 100);
  const skillPowerPct = Math.max(0, Number(stats?.skillPowerPct) || 0);
  return Math.max(
    0,
    Math.round(
      maxHp * 0.55 +
        atk * 5.2 +
        def * 4.4 +
        agi * 3.8 +
        critRate * 14 +
        (critDmg - 100) * 3.2 +
        skillPowerPct * 12,
    ),
  );
}

export function selectBestEquipmentPlan({
  avatarId = DEFAULT_AVATAR_ID,
  level = 1,
  skills = [],
  inventory = [],
  equippedGear = {},
  gearEnhancements = null,
} = {}) {
  const safeAvatar = cleanAvatarId(avatarId);
  const safeLevel = Math.max(1, Math.floor(Number(level) || 1));
  const archetype = getClassArchetypeForAvatar(safeAvatar);
  const invMap = inventoryListToMap(inventory);
  const currentGear = { ...(equippedGear || {}) };
  const changes = [];

  for (const slot of GEAR_SLOTS) {
    const currentItemId = currentGear[slot] || null;
    const candidates = Object.entries(invMap)
      .map(([id, qty]) => ({ def: getItemDefinition(id), qty }))
      .filter(
        ({ def, qty }) =>
          def &&
          def.category === "equipment" &&
          def.slot === slot &&
          qty > 0 &&
          canCharacterEquipItem(def, {
            avatarId: safeAvatar,
            characterLevel: safeLevel,
            classId: archetype.id,
            unlocked: true,
          }).ok,
      );

    if (candidates.length === 0) continue;

    let bestItemId = currentItemId;
    let bestScore = currentItemId
      ? computeCombatPower(
          computeCharacterStats({
            avatarId: safeAvatar,
            level: safeLevel,
            skills,
            equippedGear: currentGear,
            gearEnhancements,
          }),
        )
      : -1;
    let bestRarityOrder = currentItemId
      ? rarityMeta(getItemDefinition(currentItemId)?.rarity).order
      : -1;
    let bestDef = null;

    for (const { def } of candidates) {
      const candidateGear = { ...currentGear, [slot]: def.id };
      const score = computeCombatPower(
        computeCharacterStats({
          avatarId: safeAvatar,
          level: safeLevel,
          skills,
          equippedGear: candidateGear,
          gearEnhancements,
        }),
      );
      const rOrder = rarityMeta(def.rarity).order;
      if (
        score > bestScore ||
        (score === bestScore && rOrder > bestRarityOrder)
      ) {
        bestScore = score;
        bestRarityOrder = rOrder;
        bestItemId = def.id;
        bestDef = def;
      }
    }

    if (bestItemId && bestItemId !== currentItemId && bestDef) {
      currentGear[slot] = bestItemId;
      changes.push({
        slot,
        fromItemId: currentItemId,
        toItemId: bestItemId,
        def: bestDef,
      });
    }
  }

  return { changes, nextGear: currentGear };
}

function renderPortraitHeadSvg(id) {
  const icons = {
    scholar: `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M17 29V14Q32 0 47 14v15" fill="#191d25"/><path d="M18 15q14-9 28 0m-28 5q14-8 28 0" stroke="#55535c" fill="none" stroke-width="3"/><ellipse cx="32" cy="31" rx="15" ry="17" fill="#edc39e"/><path d="M20 29h10v7H20zm14 0h10v7H34z" fill="#15232d"/><path d="M30 31h4" stroke="#17191d" stroke-width="2"/><path d="M27 41q5 3 10 0" fill="none" stroke="#9c5c42" stroke-width="2"/><path d="M14 64V52q18-14 36 0v12" fill="#171b22"/><path d="M27 48v7h10v-7" fill="#393942"/></svg>`,
    "ao-dai-woman": `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M13 54V26Q14 7 32 7t19 19v28" fill="#201c20"/><ellipse cx="32" cy="29" rx="15" ry="18" fill="#ffe0c8"/><path d="M17 24Q21 8 34 11l14 13Q38 20 33 15q-7 9-16 9" fill="#201c20"/><path d="M21 29q4-3 8 0m6 0q4-3 8 0" stroke="#34232a" stroke-width="2" fill="none"/><path d="M27 39q5 4 10 0" stroke="#bf7174" stroke-width="2" fill="none"/><path d="M13 64V52l14-8v7h10v-7l14 8v12" fill="#fffaf0"/><path d="M33 51v13" stroke="#d8d7cf"/></svg>`,
    boy: `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="30" r="18" fill="#ffd9be"/><path d="M13 28c0-13 9-20 19-20s19 7 19 20c-3-7-9-11-19-11s-16 4-19 11z" fill="#3a2820"/><path d="M22 14l4-6 6 5 6-5 4 6z" fill="#3a2820"/><circle cx="25" cy="31" r="3.4" fill="#2a1a12"/><circle cx="39" cy="31" r="3.4" fill="#2a1a12"/><circle cx="24" cy="29.8" r="1.2" fill="#fff"/><circle cx="38" cy="29.8" r="1.2" fill="#fff"/><path d="M26 39q6 5 12 0" stroke="#c94c4c" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M18 48h28v10H18z" fill="#f8fafc"/><path d="M24 48l8 10 8-10z" fill="#dc2f2f"/></svg>`,
    girl: `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="14" cy="26" r="7" fill="#3b2318"/><circle cx="50" cy="26" r="7" fill="#3b2318"/><circle cx="15" cy="20" r="4" fill="#eb678e"/><circle cx="49" cy="20" r="4" fill="#eb678e"/><circle cx="32" cy="30" r="18" fill="#ffe0c8"/><path d="M14 28c1-13 9-20 18-20s17 7 18 20c-4-7-10-10-18-10s-14 3-18 10z" fill="#3b2318"/><circle cx="25" cy="31" r="3.4" fill="#2a1a12"/><circle cx="39" cy="31" r="3.4" fill="#2a1a12"/><circle cx="24" cy="29.8" r="1.2" fill="#fff"/><circle cx="38" cy="29.8" r="1.2" fill="#fff"/><path d="M27 39q5 4 10 0" stroke="#c94c4c" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M19 48h26v10H19z" fill="#f8fafc"/><path d="M24 48l8 9 8-9z" fill="#dc2f2f"/></svg>`,
    dog: `<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="14" cy="32" rx="6" ry="12" fill="#b97334" transform="rotate(14 14 32)"/><ellipse cx="50" cy="32" rx="6" ry="12" fill="#b97334" transform="rotate(-14 50 32)"/><circle cx="32" cy="32" r="18" fill="#f1b96b"/><ellipse cx="32" cy="39" rx="11" ry="8" fill="#fce5bd"/><circle cx="25" cy="28" r="3.2" fill="#241812"/><circle cx="39" cy="28" r="3.2" fill="#241812"/><circle cx="24" cy="27" r="1.1" fill="#fff"/><circle cx="38" cy="27" r="1.1" fill="#fff"/><ellipse cx="32" cy="35" rx="4" ry="2.8" fill="#282220"/><path d="M20 49h24v6H20z" fill="#d93636"/><circle cx="32" cy="54" r="3.5" fill="#ffd34e"/></svg>`,
    cat: `<svg viewBox="0 0 64 64" aria-hidden="true"><polygon points="14,24 18,7 29,18" fill="#f5942c"/><polygon points="50,24 46,7 35,18" fill="#f5942c"/><polygon points="17,22 19,11 26,18" fill="#f6a6b2"/><polygon points="47,22 45,11 38,18" fill="#f6a6b2"/><circle cx="32" cy="33" r="18" fill="#f7a53e"/><rect x="30.5" y="16" width="3" height="6" rx="1.5" fill="#c96f1e"/><circle cx="25" cy="31" r="3.3" fill="#2a4518"/><circle cx="39" cy="31" r="3.3" fill="#2a4518"/><circle cx="24" cy="29.8" r="1.1" fill="#fff"/><circle cx="38" cy="29.8" r="1.1" fill="#fff"/><ellipse cx="32" cy="37" rx="3.4" ry="2.5" fill="#f07c86"/><path d="M13 36l9 2M13 40l9-1M51 36l-9 2M51 40l-9-1" stroke="#8a511c" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    cow: `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M18 17c-2-6 1-10 5-7l3 5zM46 17c2-6-1-10-5-7l-3 5z" fill="#f4e6c8"/><ellipse cx="12" cy="27" rx="6" ry="3.5" fill="#9c5e2c" transform="rotate(-18 12 27)"/><ellipse cx="52" cy="27" rx="6" ry="3.5" fill="#9c5e2c" transform="rotate(18 52 27)"/><circle cx="32" cy="31" r="17" fill="#e6af5d"/><circle cx="24" cy="24" r="5" fill="#8a5228"/><ellipse cx="32" cy="39" rx="12" ry="7.5" fill="#fde9ca"/><circle cx="25" cy="28" r="3" fill="#241812"/><circle cx="39" cy="28" r="3" fill="#241812"/><circle cx="28" cy="38" r="1.8" fill="#eb9a9a"/><circle cx="36" cy="38" r="1.8" fill="#eb9a9a"/><circle cx="32" cy="54" r="4" fill="#ffd34e"/></svg>`,
    buffalo: `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M18 22C9 19 6 10 14 7c-2 5 2 9 7 10zM46 22c9-3 12-12 4-15 2 5-2 9-7 10z" fill="#262a31"/><ellipse cx="12" cy="28" rx="6" ry="3.2" fill="#3a404a" transform="rotate(-15 12 28)"/><ellipse cx="52" cy="28" rx="6" ry="3.2" fill="#3a404a" transform="rotate(15 52 28)"/><circle cx="32" cy="32" r="17" fill="#48505b"/><ellipse cx="32" cy="40" rx="11" ry="7" fill="#333942"/><circle cx="25" cy="29" r="3" fill="#17191d"/><circle cx="39" cy="29" r="3" fill="#17191d"/><circle cx="24" cy="28" r="1.1" fill="#fff"/><circle cx="38" cy="28" r="1.1" fill="#fff"/><circle cx="28" cy="39" r="1.8" fill="#1b1e24"/><circle cx="36" cy="39" r="1.8" fill="#1b1e24"/></svg>`,
  };
  return icons[id] || icons.boy;
}

function renderPaperDollHeadgearSvg(headDef) {
  const skin = headDef?.skin;
  if (!skin) return "";
  const styleKey = skin.baseStyle || skin.style;
  const p = escapeHtml(skin.primary || "#e7ca88");
  const s = escapeHtml(skin.secondary || "#b98a47");
  const a = escapeHtml(skin.accent || "#f6cf6b");
  switch (styleKey) {
    case "non-la":
      return `
        <path d="M22 25 L70 -2 L118 25 Q70 30 22 25 Z" fill="${p}" stroke="${s}" stroke-width="2.2"/>
        <path d="M46 25 Q70 34 94 25" fill="none" stroke="${a}" stroke-width="2.4"/>
      `;
    case "scholar-cap":
      return `
        <path d="M36 22 Q70 4 104 22 L100 30 Q70 25 40 30 Z" fill="${p}" stroke="${s}" stroke-width="2"/>
        <rect x="28" y="18" width="12" height="5" rx="2.5" fill="${a}"/>
        <rect x="100" y="18" width="12" height="5" rx="2.5" fill="${a}"/>
        <circle cx="70" cy="14" r="4" fill="${a}"/>
      `;
    case "bull-helm":
    case "molten-bull-helm":
      return `
        <path d="M40 24 Q70 4 100 24 L98 31 Q70 25 42 31 Z" fill="${p}" stroke="${s}" stroke-width="2.2"/>
        <path d="M44 19 Q26 12 31 -2 Q39 8 50 15 Z" fill="${a}" stroke="${s}" stroke-width="1.6"/>
        <path d="M96 19 Q114 12 109 -2 Q101 8 90 15 Z" fill="${a}" stroke="${s}" stroke-width="1.6"/>
        <circle cx="70" cy="19" r="4.5" fill="${s}"/>
      `;
    case "bronze-helm":
      return `
        <path d="M39 24 Q70 4 101 24 L99 31 Q70 26 41 31 Z" fill="${p}" stroke="${s}" stroke-width="2.2"/>
        <path d="M65 8 Q70 -2 75 8 L73 20 L67 20 Z" fill="${a}"/>
      `;
    case "tiger-hood":
      return `
        <path d="M37 26 Q70 3 103 26 L98 33 Q70 25 42 33 Z" fill="${p}" stroke="${s}" stroke-width="2.2"/>
        <polygon points="41,17 45,3 55,13" fill="${p}" stroke="${s}" stroke-width="1.6"/>
        <polygon points="99,17 95,3 85,13" fill="${p}" stroke="${s}" stroke-width="1.6"/>
        <path d="M56 14 L62 22 M70 10 L70 21 M84 14 L78 22" stroke="${s}" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="70" cy="24" r="3" fill="${a}"/>
      `;
    case "lion-crown":
      return `
        <polygon points="43,25 47,7 58,17 70,2 82,17 93,7 97,25" fill="${p}" stroke="${s}" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="70" cy="17" r="3.6" fill="${a}"/>
        <circle cx="54" cy="20" r="2.2" fill="${a}"/>
        <circle cx="86" cy="20" r="2.2" fill="${a}"/>
      `;
    case "boy-captain-helm":
      return `
        <path d="M39 24 Q70 5 101 24 L99 30 Q70 25 41 30 Z" fill="${p}" stroke="${s}" stroke-width="2.2"/>
        <path d="M66 9 L74 9 L72 20 L68 20 Z" fill="${a}"/>
        <circle cx="70" cy="21" r="3.4" fill="#60a5fa"/>
      `;
    case "phoenix-hairpin":
      return `
        <path d="M40 22 Q70 8 100 22" fill="none" stroke="${s}" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M40 16 Q52 10 58 20" fill="${p}" stroke="${a}" stroke-width="1.2"/>
        <path d="M100 16 Q88 10 82 20" fill="${p}" stroke="${a}" stroke-width="1.2"/>
        <circle cx="70" cy="14" r="4.5" fill="${p}" stroke="${s}" stroke-width="1.4"/>
      `;
    case "lotus-coronet":
      return `
        <path d="M37 25 Q70 7 103 25 L99 31 Q70 25 41 31 Z" fill="${p}" stroke="${s}" stroke-width="2.2"/>
        <path d="M70 4 L75 18 L70 23 L65 18 Z" fill="${s}" stroke="${a}" stroke-width="1.4"/>
        <circle cx="70" cy="22" r="3" fill="${a}"/>
      `;
    case "laureate-hat":
      return `
        <path d="M42 25 Q70 3 98 25 L96 31 Q70 26 44 31 Z" fill="${p}" stroke="${s}" stroke-width="2"/>
        <rect x="24" y="18" width="16" height="4.5" rx="2.2" fill="${s}"/>
        <rect x="100" y="18" width="16" height="4.5" rx="2.2" fill="${s}"/>
        <circle cx="70" cy="17" r="3.6" fill="${a}"/>
      `;
    case "lynx-shadow-mask":
      return `
        <path d="M38 25 Q70 5 102 25 L98 32 Q70 25 42 32 Z" fill="${s}" stroke="${a}" stroke-width="2"/>
        <polygon points="41,17 45,4 55,13" fill="${p}" stroke="${s}" stroke-width="1.5"/>
        <polygon points="99,17 95,4 85,13" fill="${p}" stroke="${s}" stroke-width="1.5"/>
        <line x1="50" y1="22" x2="62" y2="24" stroke="${a}" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="90" y1="22" x2="78" y2="24" stroke="${a}" stroke-width="2.2" stroke-linecap="round"/>
      `;
    case "elephant-helm":
      return `
        <path d="M38 25 Q70 2 102 25 L100 32 Q70 26 40 32 Z" fill="${p}" stroke="${s}" stroke-width="2.2"/>
        <path d="M62 8 L70 -2 L78 8 L73 21 L67 21 Z" fill="${s}"/>
        <path d="M43 26 Q32 22 33 10" fill="none" stroke="${a}" stroke-width="3.6" stroke-linecap="round"/>
        <path d="M97 26 Q108 22 107 10" fill="none" stroke="${a}" stroke-width="3.6" stroke-linecap="round"/>
      `;
    default:
      return `<path d="M40 24 Q70 6 100 24 Z" fill="${p}" stroke="${s}" stroke-width="2"/>`;
  }
}

function renderPaperDollWeaponSvg(weaponDef) {
  const skin = weaponDef?.skin;
  if (!skin) return "";
  const styleKey = skin.baseStyle || skin.style;
  const p = escapeHtml(skin.primary || "#d49b38");
  const s = escapeHtml(skin.secondary || "#3b2820");
  const a = escapeHtml(skin.accent || "#fff3cc");
  switch (styleKey) {
    case "bamboo-staff":
      return `
        <line x1="94" y1="126" x2="118" y2="38" stroke="${p}" stroke-width="5.5" stroke-linecap="round"/>
        <line x1="94" y1="126" x2="118" y2="38" stroke="${s}" stroke-width="1.4" stroke-dasharray="10 6"/>
        <ellipse cx="119" cy="40" rx="6" ry="3" transform="rotate(-25 119 40)" fill="${a}"/>
      `;
    case "hue-fan":
    case "scholar-fan":
      return `
        <path d="M94 106 L124 78 A24 24 0 0 0 92 64 Z" fill="${p}" stroke="${s}" stroke-width="2"/>
        <path d="M94 106 L112 73" stroke="${a}" stroke-width="1.8"/>
      `;
    case "nonla-weapon":
    case "gilded-nonla-weapon":
      return `
        <path d="M96 96 L116 74 L132 96 Q114 102 96 96 Z" fill="${p}" stroke="${s}" stroke-width="1.8"/>
        <circle cx="116" cy="75" r="2.8" fill="${a}"/>
      `;
    case "beercan-weapon":
      return `
        <rect x="103" y="84" width="14" height="24" rx="2.5" fill="${p}" stroke="${s}" stroke-width="1.8"/>
        <rect x="103" y="92" width="14" height="7" fill="${a}"/>
      `;
    case "inkstone":
    case "imperial-inkstone":
      return `
        <rect x="98" y="88" width="24" height="18" rx="4" fill="${p}" stroke="${a}" stroke-width="1.8"/>
        <ellipse cx="110" cy="97" rx="7" ry="4.5" fill="#020617" stroke="${a}" stroke-width="1.2"/>
      `;
    case "bamboo-bow":
    case "lotus-bow":
      return `
        <path d="M40 52 Q18 82 40 112" fill="none" stroke="${p}" stroke-width="4.2" stroke-linecap="round"/>
        <line x1="40" y1="52" x2="40" y2="112" stroke="${a}" stroke-width="1.4"/>
        <line x1="22" y1="84" x2="54" y2="78" stroke="${s}" stroke-width="2.4" stroke-linecap="round"/>
        <polygon points="18,85 26,80 26,89" fill="${a}"/>
      `;
    case "celestial-silk-ribbon":
      return `
        <path d="M94 108 Q126 84 114 54 Q134 74 122 104" fill="none" stroke="${p}" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M46 108 Q14 84 26 54 Q6 74 18 104" fill="none" stroke="${a}" stroke-width="4" stroke-linecap="round"/>
      `;
    case "jade-brush":
      return `
        <line x1="94" y1="122" x2="118" y2="48" stroke="${s}" stroke-width="4.5" stroke-linecap="round"/>
        <ellipse cx="120" cy="43" rx="5" ry="9" transform="rotate(18 120 43)" fill="${a}" stroke="${p}" stroke-width="1.5"/>
      `;
    case "brass-mace":
      return `
        <line x1="94" y1="118" x2="116" y2="56" stroke="${s}" stroke-width="4.8" stroke-linecap="round"/>
        <circle cx="117" cy="52" r="10.5" fill="${p}" stroke="${s}" stroke-width="2"/>
        <circle cx="117" cy="52" r="4.5" fill="${a}"/>
      `;
    case "horn-halberd":
      return `
        <line x1="95" y1="128" x2="117" y2="34" stroke="${s}" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M114 48 L128 32 Q122 52 112 58 Z" fill="${p}" stroke="${a}" stroke-width="1.6"/>
        <polygon points="117,26 122,42 112,40" fill="${a}"/>
      `;
    case "imperial-spear":
      return `
        <line x1="95" y1="130" x2="119" y2="32" stroke="${s}" stroke-width="4" stroke-linecap="round"/>
        <polygon points="122,20 125,40 113,37" fill="${p}" stroke="${a}" stroke-width="1.4"/>
        <path d="M114 43 Q125 49 119 59" fill="none" stroke="#dc2626" stroke-width="3.2" stroke-linecap="round"/>
      `;
    case "golden-claws":
      return `
        <path d="M94 108 L108 119 M97 104 L112 112 M92 112 L103 124" stroke="${p}" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M46 108 L32 119 M43 104 L28 112 M48 112 L37 124" stroke="${p}" stroke-width="3.4" stroke-linecap="round"/>
        <circle cx="94" cy="107" r="4.2" fill="${a}"/>
        <circle cx="46" cy="107" r="4.2" fill="${a}"/>
      `;
    case "dragon-halberd":
      return `
        <line x1="95" y1="130" x2="120" y2="30" stroke="${s}" stroke-width="4.2" stroke-linecap="round"/>
        <polygon points="122,19 125,38 113,35" fill="${p}" stroke="${a}" stroke-width="1.5"/>
        <path d="M115 41 L129 31 Q124 49 113 54 Z" fill="${a}" stroke="${p}" stroke-width="1.4"/>
      `;
    case "phoenix-fan":
      return `
        <path d="M94 106 L126 76 A26 26 0 0 0 92 61 Z" fill="${p}" stroke="${a}" stroke-width="2"/>
        <path d="M46 106 L14 76 A26 26 0 0 1 48 61 Z" fill="${p}" stroke="${a}" stroke-width="2"/>
      `;
    case "divine-brush":
      return `
        <line x1="94" y1="124" x2="119" y2="44" stroke="${s}" stroke-width="4.8" stroke-linecap="round"/>
        <ellipse cx="121" cy="39" rx="5.5" ry="10" transform="rotate(18 121 39)" fill="${p}" stroke="${a}" stroke-width="1.6"/>
      `;
    case "wind-fang-blade":
      return `
        <path d="M94 108 L119 86 L109 114 Z" fill="${p}" stroke="${a}" stroke-width="1.6"/>
        <path d="M46 108 L21 86 L31 114 Z" fill="${p}" stroke="${a}" stroke-width="1.6"/>
      `;
    case "thunder-cow-mace":
      return `
        <line x1="94" y1="120" x2="116" y2="54" stroke="${s}" stroke-width="5.2" stroke-linecap="round"/>
        <circle cx="117" cy="49" r="11.5" fill="${p}" stroke="${a}" stroke-width="2.2"/>
        <polygon points="118,41 113,50 118,50 115,58 123,48 118,48" fill="${a}"/>
      `;
    case "tusk-blade":
      return `
        <line x1="94" y1="120" x2="108" y2="86" stroke="${s}" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M107 88 Q128 60 122 28 Q111 54 102 82 Z" fill="${p}" stroke="${a}" stroke-width="1.8"/>
      `;
    default:
      return `<line x1="94" y1="120" x2="117" y2="44" stroke="${p}" stroke-width="4.5" stroke-linecap="round"/>`;
  }
}

function renderPaperDollAccessorySvg(accDef) {
  const skin = accDef?.skin;
  if (!skin) return "";
  const styleKey = skin.baseStyle || skin.style;
  const p = escapeHtml(skin.primary || "#f472b6");
  const s = escapeHtml(skin.secondary || "#10b981");
  const a = escapeHtml(skin.accent || "#fce7f3");
  switch (styleKey) {
    case "bronze-bell":
      return `
        <circle cx="70" cy="104" r="5.5" fill="${p}" stroke="${s}" stroke-width="1.6"/>
        <circle cx="70" cy="108" r="2" fill="${a}"/>
      `;
    case "lotus-pendant":
      return `
        <circle cx="24" cy="54" r="9" fill="${p}" opacity="0.22"/>
        <path d="M24 45 L29 55 L24 62 L19 55 Z" fill="${p}" stroke="${a}" stroke-width="1.4"/>
        <path d="M17 56 Q24 64 31 56" fill="none" stroke="${s}" stroke-width="2"/>
      `;
    case "dragon-banner-halo":
      return `
        <circle cx="24" cy="54" r="10.5" fill="none" stroke="${a}" stroke-width="2.2" stroke-dasharray="4 2"/>
        <polygon points="20,44 33,51 20,58" fill="${p}" stroke="${a}" stroke-width="1.4"/>
        <line x1="20" y1="42" x2="20" y2="66" stroke="${a}" stroke-width="2.2" stroke-linecap="round"/>
      `;
    case "phoenix-plumage-halo":
      return `
        <circle cx="24" cy="54" r="10.5" fill="none" stroke="${a}" stroke-width="2"/>
        <path d="M15 58 Q24 41 33 58" fill="${p}" stroke="${a}" stroke-width="1.4"/>
        <circle cx="24" cy="54" r="2.8" fill="${a}"/>
      `;
    case "celestial-lotus-halo":
      return `
        <circle cx="24" cy="54" r="10.5" fill="none" stroke="${s}" stroke-width="2"/>
        <path d="M24 43 L30 54 L24 63 L18 54 Z" fill="${p}" stroke="${a}" stroke-width="1.5"/>
        <circle cx="24" cy="54" r="3" fill="${a}"/>
      `;
    case "celestial-collar":
      return `
        <circle cx="24" cy="54" r="9.5" fill="none" stroke="${p}" stroke-width="3.2"/>
        <circle cx="24" cy="63" r="3.4" fill="${a}" stroke="${s}" stroke-width="1.2"/>
      `;
    case "bull-ring":
      return `
        <circle cx="23" cy="56" r="9.5" fill="none" stroke="${p}" stroke-width="3.6"/>
        <circle cx="23" cy="56" r="4.5" fill="none" stroke="${a}" stroke-width="1.5"/>
      `;
    case "tiger-charm":
      return `
        <circle cx="22" cy="50" r="4.5" fill="${p}" stroke="${a}" stroke-width="1.2"/>
        <circle cx="31" cy="61" r="3.8" fill="${a}"/>
        <circle cx="15" cy="62" r="3.4" fill="${p}"/>
      `;
    case "imperial-seal":
      return `
        <polygon points="24,43 34,54 24,65 14,54" fill="${p}" stroke="${a}" stroke-width="1.8"/>
        <circle cx="24" cy="54" r="3.5" fill="${s}"/>
      `;
    case "ancient-tusk":
      return `
        <circle cx="24" cy="55" r="10.5" fill="none" stroke="${s}" stroke-width="2" stroke-dasharray="4 3"/>
        <path d="M18 61 Q23 49 30 45" fill="none" stroke="${p}" stroke-width="3.8" stroke-linecap="round"/>
        <circle cx="24" cy="55" r="2.5" fill="${a}"/>
      `;
    case "citadel-totem-ring":
      return `
        <polygon points="24,42 34,48 34,60 24,66 14,60 14,48" fill="${s}" stroke="${a}" stroke-width="1.8"/>
        <polygon points="24,47 30,54 24,61 18,54" fill="${p}" stroke="${a}" stroke-width="1.3"/>
      `;
    default:
      return `<circle cx="24" cy="55" r="6" fill="${p}" stroke="${a}" stroke-width="1.6"/>`;
  }
}

function renderPaperDollFigureSvg(avatarId, equippedGear = null) {
  const outfits = {
    boy: { torso: "#f8fafc", trim: "#dc2f2f", pants: "#1f3a52", skin: "#ffd9be", boots: "#7c3f23" },
    girl: { torso: "#fff4f7", trim: "#eb678e", pants: "#2b3752", skin: "#ffe0c8", boots: "#934565" },
    "ao-dai-woman": { torso: "#fffaf0", trim: "#e7c683", pants: "#263b38", skin: "#ffe0c8", boots: "#8b6024" },
    scholar: { torso: "#1c222d", trim: "#d9b97c", pants: "#131720", skin: "#edc39e", boots: "#2f241d" },
    dog: { torso: "#f1b96b", trim: "#d93636", pants: "#d99d4f", skin: "#fce5bd", boots: "#7c4c24" },
    cat: { torso: "#f7a53e", trim: "#f07c86", pants: "#dc8924", skin: "#fce5bd", boots: "#9a4b1f" },
    cow: { torso: "#e6af5d", trim: "#ffd34e", pants: "#9c5e2c", skin: "#fde9ca", boots: "#4e3422" },
    buffalo: { torso: "#48505b", trim: "#f6d59b", pants: "#333942", skin: "#333942", boots: "#1f2329" },
  };
  const basePal = outfits[avatarId] || outfits.boy;
  const headDef = equippedGear?.head ? getItemDefinition(equippedGear.head) : null;
  const armorDef = equippedGear?.armor ? getItemDefinition(equippedGear.armor) : null;
  const weaponDef = equippedGear?.weapon ? getItemDefinition(equippedGear.weapon) : null;
  const bootsDef = equippedGear?.boots ? getItemDefinition(equippedGear.boots) : null;
  const accDef = equippedGear?.accessory ? getItemDefinition(equippedGear.accessory) : null;

  const torsoColor = armorDef?.skin?.primary || basePal.torso;
  const trimColor = armorDef?.skin?.accent || armorDef?.skin?.secondary || basePal.trim;
  const pauldronColor = armorDef?.skin?.secondary || trimColor;
  const armorStyle = armorDef?.skin?.baseStyle || armorDef?.skin?.style || "";
  const bootsColor = bootsDef?.skin?.primary || basePal.boots;
  const bootsAccent = bootsDef?.skin?.accent || bootsDef?.skin?.secondary || null;
  const bootsStyle = bootsDef?.skin?.baseStyle || bootsDef?.skin?.style || "";
  const hasCape = [
    "crimson-silk",
    "indigo-robe",
    "tiger-cloak",
    "guardian-armor",
    "imperial-dragon",
    "starlight-silk",
    "celestial-aodai",
    "celestial-scholar-robe",
    "wind-scout-coat",
    "molten-bull-armor",
    "bastion-buffalo-plate",
  ].includes(armorStyle);
  const isHeavyArmor = [
    "buffalo-plate",
    "tiger-cloak",
    "guardian-armor",
    "imperial-dragon",
    "wind-scout-coat",
    "molten-bull-armor",
    "bastion-buffalo-plate",
  ].includes(armorStyle);

  const headInner = renderPortraitHeadSvg(avatarId)
    .replace('<svg viewBox="0 0 64 64" aria-hidden="true">', "")
    .replace("</svg>", "");

  return `
    <svg class="inv-doll-svg" viewBox="0 0 140 168" aria-hidden="true">
      <ellipse cx="70" cy="154" rx="40" ry="8" fill="rgba(0,0,0,0.45)"/>
      <g transform="translate(0, 6)">
        ${
          hasCape
            ? `<path d="M44 68 L34 128 Q70 136 106 128 L96 68 Z" fill="${escapeHtml(armorDef?.skin?.secondary || torsoColor)}" opacity="0.88" stroke="${escapeHtml(trimColor)}" stroke-width="1.6"/>`
            : ""
        }

        <rect x="40" y="70" width="14" height="36" rx="7" fill="${escapeHtml(torsoColor)}" stroke="rgba(15,23,42,0.45)" stroke-width="2"/>
        <circle cx="47" cy="107" r="6" fill="${basePal.skin}"/>
        <rect x="86" y="70" width="14" height="36" rx="7" fill="${escapeHtml(torsoColor)}" stroke="rgba(15,23,42,0.45)" stroke-width="2"/>
        <circle cx="93" cy="107" r="6" fill="${basePal.skin}"/>

        ${
          isHeavyArmor
            ? `
          <ellipse cx="45" cy="72" rx="9" ry="6" fill="${escapeHtml(pauldronColor)}" stroke="${escapeHtml(trimColor)}" stroke-width="1.6"/>
          <ellipse cx="95" cy="72" rx="9" ry="6" fill="${escapeHtml(pauldronColor)}" stroke="${escapeHtml(trimColor)}" stroke-width="1.6"/>
        `
            : ""
        }

        <rect x="51" y="106" width="16" height="30" rx="6" fill="${basePal.pants}" stroke="rgba(15,23,42,0.45)" stroke-width="2"/>
        <rect x="73" y="106" width="16" height="30" rx="6" fill="${basePal.pants}" stroke="rgba(15,23,42,0.45)" stroke-width="2"/>
        <rect x="48" y="132" width="21" height="11" rx="5" fill="${escapeHtml(bootsColor)}" stroke="rgba(15,23,42,0.5)" stroke-width="2"/>
        <rect x="71" y="132" width="21" height="11" rx="5" fill="${escapeHtml(bootsColor)}" stroke="rgba(15,23,42,0.5)" stroke-width="2"/>
        ${
          bootsAccent
            ? `
          <rect x="50" y="133" width="17" height="3" rx="1.5" fill="${escapeHtml(bootsAccent)}"/>
          <rect x="73" y="133" width="17" height="3" rx="1.5" fill="${escapeHtml(bootsAccent)}"/>
        `
            : ""
        }
        ${
          ["wind-boots", "lion-boots", "vanguard-greaves", "cloud-scroll-boots"].includes(bootsStyle)
            ? `
          <path d="M48 134 L38 124 L42 137 Z" fill="${escapeHtml(bootsAccent || "#fff3c4")}" stroke="${escapeHtml(bootsColor)}" stroke-width="1.2"/>
          <path d="M92 134 L102 124 L98 137 Z" fill="${escapeHtml(bootsAccent || "#fff3c4")}" stroke="${escapeHtml(bootsColor)}" stroke-width="1.2"/>
        `
            : ["shadow-boots", "phantom-paws", "molten-hoof-greaves", "citadel-iron-boots"].includes(bootsStyle)
              ? `
          <polygon points="48,136 39,129 47,140" fill="${escapeHtml(bootsAccent || "#e879f9")}"/>
          <polygon points="92,136 101,129 93,140" fill="${escapeHtml(bootsAccent || "#e879f9")}"/>
        `
              : ["blossom-slippers", "jade-lotus-heels"].includes(bootsStyle)
                ? `
          <circle cx="48" cy="136" r="3" fill="${escapeHtml(bootsAccent || "#fde047")}"/>
          <circle cx="92" cy="136" r="3" fill="${escapeHtml(bootsAccent || "#fde047")}"/>
        `
                : ""
        }

        <path d="M47 68 Q70 62 93 68 L97 110 Q70 116 43 110 Z" fill="${escapeHtml(torsoColor)}" stroke="rgba(15,23,42,0.48)" stroke-width="2.2"/>
        <path d="M52 70 L70 90 L88 70" fill="none" stroke="${escapeHtml(trimColor)}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="46" y="99" width="48" height="7" rx="3" fill="${escapeHtml(trimColor)}" opacity="0.9"/>

        <g transform="translate(26, 2) scale(1.375)">
          ${headInner}
        </g>

        ${renderPaperDollHeadgearSvg(headDef)}
        ${renderPaperDollWeaponSvg(weaponDef)}
        ${renderPaperDollAccessorySvg(accDef)}
      </g>
    </svg>
  `;
}

export function initializeInventoryShopUI({
  getState,
  onAccountUpdate,
  onUseItem,
  onOpenStats,
} = {}) {
  if (typeof document === "undefined") {
    return { open() {}, close() {}, sync() {}, dispose() {} };
  }

  let modal = document.querySelector("#inventory-shop-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "inventory-shop-modal";
    modal.className = "inv-shop-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "inventory-shop-title");
    modal.hidden = true;
    modal.innerHTML = `
      <div class="inv-shop-dialog">
        <header class="inv-shop-header">
          <div>
            <span class="inv-shop-kicker">Hành trang · Kỹ năng · Giao dịch Huế</span>
            <h2 id="inventory-shop-title">Trang bị · Balo · Kỹ năng · Cửa hàng</h2>
          </div>
          <div class="inv-shop-header-right">
            <span class="inv-shop-coins" id="inventory-shop-coins">0 Xu</span>
            <button type="button" class="inv-shop-close" id="inventory-shop-close" aria-label="Đóng hành trang">✕</button>
          </div>
        </header>
        <div class="inv-shop-tabs" id="inventory-shop-tabs" role="tablist" aria-label="Chuyển mục hành trang"></div>
        <p class="inv-shop-status" id="inventory-shop-status" role="status"></p>
        <div class="inv-shop-body" id="inventory-shop-body"></div>
      </div>
    `;
    document.body.append(modal);
  }

  const dialogEl = modal.querySelector(".inv-shop-dialog");
  const coinsEl = modal.querySelector("#inventory-shop-coins");
  const tabsEl = modal.querySelector("#inventory-shop-tabs");
  const statusEl = modal.querySelector("#inventory-shop-status");
  const bodyEl = modal.querySelector("#inventory-shop-body");
  const closeBtn = modal.querySelector("#inventory-shop-close");

  let viewState = {
    avatarId: DEFAULT_AVATAR_ID,
    regionId: "quoc-hoc",
    account: null,
    skills: [],
    characters: [],
    loadouts: {},
    inventory: [],
    inventoryByAvatar: {},
    equippedGearByAvatar: {},
    gearEnhancementsByAvatar: {},
    quickSlotsByAvatar: {},
    bossKills: 0,
    talentsByAvatar: {},
    talentResetState: null,
    sessionToken: null,
    inCombat: false,
    nearNpc: null,
  };

  let activeTab = "gear";
  let gearSlotFilter = "all";
  let bagFilter = "all";
  let selectedQuickSlot = 0;
  let selectedNpcId = NPC_MERCHANTS[0].id;
  let shopSubTab = "buy";
  let selectedGearItemId = null;
  let selectedBagItemId = null;
  let selectedShopItem = null;
  let selectedSkillId = null;
  let selectedSkillSlot = "slot4";
  let selectedTalentId = null;
  let busy = false;
  let busySkillId = null;
  let busyLoadout = false;
  let busyTalentId = null;
  let busyTalentReset = false;
  let statusMessage = "";
  let statusTone = "info";
  let lastOpenedAt = 0;
  let lastRenderedKey = "";
  let lastRenderedTab = null;
  let disposed = false;

  const pullState = (override = {}) => {
    const ext = typeof getState === "function" ? getState() || {} : {};
    const account =
      override.account !== undefined
        ? override.account
        : ext.account || viewState.account;
    const skills = Array.isArray(override.skills)
      ? override.skills
      : Array.isArray(ext.skills)
        ? ext.skills
        : Array.isArray(account?.skills)
          ? account.skills
          : viewState.skills;
    const characters = Array.isArray(override.characters)
      ? override.characters
      : Array.isArray(ext.characters)
        ? ext.characters
        : Array.isArray(account?.characters)
          ? account.characters
          : viewState.characters;
    const loadouts =
      override.loadouts !== undefined
        ? override.loadouts
        : ext.loadouts || account?.loadouts || viewState.loadouts || {};
    const avatarId = cleanAvatarId(
      override.avatarId ||
        ext.avatarId ||
        account?.selectedAvatar ||
        viewState.avatarId ||
        DEFAULT_AVATAR_ID,
    );
    const inventoryByAvatar =
      override.inventoryByAvatar !== undefined
        ? override.inventoryByAvatar
        : ext.inventoryByAvatar ||
          account?.inventoryByAvatar ||
          viewState.inventoryByAvatar ||
          {};
    const inventory = Array.isArray(override.inventory)
      ? override.inventory
      : Array.isArray(inventoryByAvatar?.[avatarId])
        ? inventoryByAvatar[avatarId]
        : Array.isArray(ext.inventory)
          ? ext.inventory
          : Array.isArray(account?.inventory)
            ? account.inventory
            : viewState.inventory;
    const equippedGearByAvatar =
      override.equippedGearByAvatar !== undefined
        ? override.equippedGearByAvatar
        : ext.equippedGearByAvatar ||
          account?.equippedGearByAvatar ||
          viewState.equippedGearByAvatar ||
          {};
    const gearEnhancementsByAvatar =
      override.gearEnhancementsByAvatar !== undefined
        ? override.gearEnhancementsByAvatar
        : ext.gearEnhancementsByAvatar ||
          account?.gearEnhancementsByAvatar ||
          viewState.gearEnhancementsByAvatar ||
          {};
    const quickSlotsByAvatar =
      override.quickSlotsByAvatar !== undefined
        ? override.quickSlotsByAvatar
        : ext.quickSlotsByAvatar ||
          account?.quickSlotsByAvatar ||
          viewState.quickSlotsByAvatar ||
          {};
    const bossKills = Math.max(
      0,
      Math.floor(
        Number(
          override.bossKills ??
            ext.bossKills ??
            account?.bossKills ??
            viewState.bossKills,
        ) || 0,
      ),
    );
    const talentsByAvatar =
      override.talentsByAvatar !== undefined
        ? override.talentsByAvatar
        : ext.talentsByAvatar ||
          account?.talentsByAvatar ||
          viewState.talentsByAvatar ||
          {};
    const talentResetState =
      override.talentResetState !== undefined
        ? override.talentResetState
        : ext.talentResetState ||
          account?.talentResetState ||
          viewState.talentResetState ||
          null;
    const regionId = override.regionId || ext.regionId || viewState.regionId || "quoc-hoc";
    const sessionToken =
      override.sessionToken !== undefined
        ? override.sessionToken
        : ext.sessionToken ?? viewState.sessionToken;
    const inCombat =
      override.inCombat !== undefined
        ? Boolean(override.inCombat)
        : Boolean(ext.inCombat);
    const nearNpc =
      override.nearNpc !== undefined ? override.nearNpc : ext.nearNpc ?? null;

    viewState = {
      avatarId,
      regionId,
      account,
      skills: skills || [],
      characters: characters || [],
      loadouts: loadouts || {},
      inventory: inventory || [],
      inventoryByAvatar: inventoryByAvatar || {},
      equippedGearByAvatar,
      gearEnhancementsByAvatar,
      quickSlotsByAvatar,
      bossKills,
      talentsByAvatar,
      talentResetState,
      sessionToken,
      inCombat,
      nearNpc,
    };
    return ext;
  };

  const getActiveAvatarId = () =>
    cleanAvatarId(viewState.avatarId || viewState.account?.selectedAvatar || DEFAULT_AVATAR_ID);

  const resolveCharacterMeta = (avatarId) => {
    const cleanId = cleanAvatarId(avatarId);
    const chars = Array.isArray(viewState.characters) ? viewState.characters : [];
    const fallbackLevel = Math.max(1, Math.floor(Number(viewState.account?.level) || 1));
    const maxLevel = getMaxCharacterLevel(chars, fallbackLevel);
    const entry = chars.find((c) => cleanAvatarId(c?.avatarId) === cleanId) || null;
    const level = entry
      ? Math.max(1, Math.floor(Number(entry.level) || 1))
      : cleanId === cleanAvatarId(viewState.account?.selectedAvatar || cleanId)
        ? fallbackLevel
        : 1;
    const unlocked =
      chars.length > 0
        ? isAvatarUnlockedForAccount(cleanId, { characters: chars, level: maxLevel })
        : getAvatarMinLevel(cleanId) <= fallbackLevel;
    const selectedId = cleanAvatarId(viewState.account?.selectedAvatar || cleanId);
    const coins = Math.max(
      0,
      Math.floor(
        Number(
          entry && entry.coins !== undefined && entry.coins !== null
            ? entry.coins
            : cleanId === selectedId
              ? viewState.account?.coins
              : 0,
        ) || 0,
      ),
    );
    const avatarMeta = AVATAR_CATALOG.find((a) => a.id === cleanId) || AVATAR_CATALOG[0];
    const archetype = getClassArchetypeForAvatar(cleanId);
    return {
      avatarId: cleanId,
      label: avatarMeta?.label || cleanId,
      accent: avatarMeta?.accent || "#f6d59b",
      level,
      coins,
      minLevel: getAvatarMinLevel(cleanId),
      unlocked,
      classId: archetype.id,
      classBadge: archetype.badge,
      classLabel: archetype.label,
    };
  };

  const renderEnhancePanelHtml = (def, invMap, gearEnhancements) => {
    const enhLv = clampEquipmentEnhanceLevel(gearEnhancements?.[def.id] || 0);
    const isMax = enhLv >= EQUIPMENT_ENHANCE_MAX_LEVEL;
    const check = canEnhanceEquipment({
      itemId: def.id,
      inventoryMap: invMap,
      currentLevel: enhLv,
    });
    const nextModText = !isMax ? formatEquipmentModifiers(def, enhLv + 1) : "";
    return `
      <div class="inv-enhance-box">
        <div class="inv-enhance-head">
          <strong>⚒️ Cường hóa trang bị</strong>
          <span class="inv-enhance-level-pill${enhLv > 0 ? " is-active" : ""}">+${enhLv} / +${EQUIPMENT_ENHANCE_MAX_LEVEL}</span>
        </div>
        ${
          isMax
            ? `<p class="inv-enhance-max-note">✨ Trang bị đã đạt cấp cường hóa tối đa (+${EQUIPMENT_ENHANCE_MAX_LEVEL}).</p>`
            : `<div class="inv-enhance-preview">
                 <span>Khi lên <strong>+${enhLv + 1}</strong>: <em>${escapeHtml(nextModText)}</em></span>
                 <span>Nguyên liệu: Cần <strong>${check.requiredDuplicates}</strong> bản sao giống nhau · Đang dư <strong>${check.spareCopies}/${check.requiredDuplicates}</strong></span>
               </div>
               <button
                 type="button"
                 class="inv-btn is-enhance"
                 data-enhance-gear="${escapeHtml(def.id)}"
                 ${busy || !check.ok ? "disabled" : ""}
               >⚒️ Cường hóa +${enhLv + 1} (Cần ${check.requiredDuplicates} bản sao)</button>`
        }
      </div>
    `;
  };

  const renderPaperDollSlotHtml = (slot, equippedGear, gearEnhancements = null) => {
    const itemId = equippedGear?.[slot] || null;
    const def = itemId ? getItemDefinition(itemId) : null;
    const rMeta = def ? rarityMeta(def.rarity) : null;
    const enhLv = def ? clampEquipmentEnhanceLevel(gearEnhancements?.[def.id] || 0) : 0;
    const activeFilter = gearSlotFilter === slot;
    const slotTitle = GEAR_SLOT_LABELS[slot] || slot;
    const shortSlot = SHORT_SLOT_LABELS[slot] || slotTitle;
    const modText = def ? formatEquipmentModifiers(def, enhLv) : "Ô trống · Nhấn để lọc";

    return `
      <div class="inv-doll-slot-wrap${def ? " is-filled" : ""}${activeFilter ? " is-selected" : ""}" style="--rarity-color:${escapeHtml(rMeta?.color || "#64748b")}">
        <button
          type="button"
          class="inv-doll-slot"
          data-filter-gear-slot="${escapeHtml(slot)}"
          aria-pressed="${String(activeFilter)}"
          title="${escapeHtml(def ? `${slotTitle}: ${def.name}${enhLv > 0 ? ` +${enhLv}` : ""} (${modText})` : `${slotTitle}: Trống · Nhấn để lọc kho`)}"
        >
          <span class="inv-doll-slot-corner" aria-hidden="true">${def ? `Lv.${def.minLevel || 1}${enhLv > 0 ? ` · +${enhLv}` : ""}` : ""}</span>
          <span class="inv-doll-slot-icon" aria-hidden="true">${def ? renderItemIconSvg(def) : renderEmptySlotSvg(slot)}</span>
          <span class="inv-doll-slot-name">${escapeHtml(def ? def.shortName || def.name : shortSlot)}</span>
        </button>
        ${
          def
            ? `<button type="button" class="inv-doll-slot-unequip" data-unequip-gear="${escapeHtml(slot)}" title="Tháo ${escapeHtml(def.name)}" aria-label="Tháo ${escapeHtml(def.name)}" ${busy ? "disabled" : ""}>✕</button>`
            : ""
        }
      </div>
    `;
  };

  const renderGearTab = () => {
    const activeId = getActiveAvatarId();
    const charMeta = resolveCharacterMeta(activeId);
    const equippedGear = viewState.equippedGearByAvatar?.[charMeta.avatarId] || {};
    const gearEnhancements =
      viewState.gearEnhancementsByAvatar?.[charMeta.avatarId] || {};
    const activeTalents = viewState.talentsByAvatar?.[charMeta.avatarId] || null;
    const invMap = inventoryListToMap(viewState.inventory);

    const baseStats = computeCharacterStats({
      avatarId: charMeta.avatarId,
      level: charMeta.level,
      skills: viewState.skills,
      equippedGear: null,
      talents: activeTalents,
    });
    const fullStats = computeCharacterStats({
      avatarId: charMeta.avatarId,
      level: charMeta.level,
      skills: viewState.skills,
      equippedGear,
      gearEnhancements,
      talents: activeTalents,
    });

    const basePower = computeCombatPower(baseStats);
    const combatPower = computeCombatPower(fullStats);
    const powerDiff = Math.max(0, combatPower - basePower);
    const rankLetter = getCharacterRankLetter(charMeta.level);
    const talentLines =
      fullStats.talentBonus?.spentPoints > 0
        ? formatTalentBonusSummaryLines(fullStats.talentBonus)
        : [];

    const statDiff = (val, base) => {
      const diff = Math.round((val - base) * 10) / 10;
      if (diff <= 0) return "";
      return `<em>+${diff}</em>`;
    };

    const equippedCount = GEAR_SLOTS.filter((s) => Boolean(equippedGear?.[s])).length;
    const bestPlan = selectBestEquipmentPlan({
      avatarId: charMeta.avatarId,
      level: charMeta.level,
      skills: viewState.skills,
      inventory: viewState.inventory,
      equippedGear,
      gearEnhancements,
    });

    const ownedGearAll = Object.entries(invMap)
      .map(([id, qty]) => ({ def: getItemDefinition(id), qty }))
      .filter((entry) => entry.def && entry.def.category === "equipment" && entry.qty > 0);

    const filteredGear = ownedGearAll
      .filter(({ def }) => gearSlotFilter === "all" || def.slot === gearSlotFilter)
      .sort((a, b) => {
        const aEq = equippedGear?.[a.def.slot] === a.def.id ? 1 : 0;
        const bEq = equippedGear?.[b.def.slot] === b.def.id ? 1 : 0;
        if (aEq !== bEq) return bEq - aEq;
        const aOk = canCharacterEquipItem(a.def, {
          avatarId: charMeta.avatarId,
          characterLevel: charMeta.level,
          classId: charMeta.classId,
          unlocked: charMeta.unlocked,
        }).ok
          ? 1
          : 0;
        const bOk = canCharacterEquipItem(b.def, {
          avatarId: charMeta.avatarId,
          characterLevel: charMeta.level,
          classId: charMeta.classId,
          unlocked: charMeta.unlocked,
        }).ok
          ? 1
          : 0;
        if (aOk !== bOk) return bOk - aOk;
        return (
          rarityMeta(b.def.rarity).order - rarityMeta(a.def.rarity).order ||
          clampEquipmentEnhanceLevel(gearEnhancements?.[b.def.id] || 0) -
            clampEquipmentEnhanceLevel(gearEnhancements?.[a.def.id] || 0) ||
          (b.def.minLevel || 1) - (a.def.minLevel || 1)
        );
      });

    const slotFilterHtml = GEAR_SLOT_FILTERS.map((f) => {
      const pressed = gearSlotFilter === f.id;
      return `<button type="button" class="inv-chip-btn" data-gear-slot-filter="${escapeHtml(f.id)}" aria-pressed="${String(pressed)}">${escapeHtml(f.label)}</button>`;
    }).join("");

    const selectedGearEntry = selectedGearItemId
      ? filteredGear.find((entry) => entry.def.id === selectedGearItemId) || null
      : null;
    if (!selectedGearEntry) selectedGearItemId = null;

    const gearGridHtml =
      filteredGear.length === 0
        ? `<div class="inv-empty-state">${
            ownedGearAll.length === 0
              ? "Balo chưa có trang bị nào. Hãy ghé quầy NPC ở Tab Cửa hàng hoặc săn Boss để nhận trang bị!"
              : "Không có trang bị nào trong ô lọc này. Chọn “Tất cả” để xem toàn bộ kho trang bị."
          }</div>`
        : `<div class="inv-shop-gallery inv-gear-gallery">${filteredGear
            .map(({ def, qty }) => {
              const rMeta = rarityMeta(def.rarity);
              const enhLv = clampEquipmentEnhanceLevel(gearEnhancements?.[def.id] || 0);
              const isEquippedHere = equippedGear?.[def.slot] === def.id;
              const selected = selectedGearEntry?.def.id === def.id;
              const equipCheck = canCharacterEquipItem(def, {
                avatarId: charMeta.avatarId,
                characterLevel: charMeta.level,
                classId: charMeta.classId,
                unlocked: charMeta.unlocked,
              });
              const restrictionLabel = getEquipmentRestrictionLabel(def);
              const unequippable = !isEquippedHere && !equipCheck.ok;
              const mismatchClass =
                unequippable && equipCheck.reason === "AVATAR_MISMATCH" ? " is-wrong-avatar" : "";
              const badgeText = unequippable
                ? equipCheck.shortReason || restrictionLabel
                : restrictionLabel;
              return `
                <button
                  type="button"
                  class="inv-shop-tile inv-gear-tile${isEquippedHere ? " is-equipped-tile" : ""}${unequippable ? " is-unequippable" : ""}${mismatchClass}${selected ? " is-selected" : ""}"
                  style="--rarity-color:${escapeHtml(rMeta.color)}"
                  data-inspect-gear-item="${escapeHtml(def.id)}"
                  aria-pressed="${String(selected)}"
                  title="${escapeHtml(unequippable ? `${def.name} · ${equipCheck.message}` : `${def.name}${enhLv > 0 ? ` +${enhLv}` : ""}`)}"
                >
                  <span class="inv-shop-tile-top">
                    <span class="inv-shop-tile-price">Lv.${def.minLevel || 1}${enhLv > 0 ? ` <em class="inv-enhance-badge">+${enhLv}</em>` : ""}</span>
                    ${
                      isEquippedHere
                        ? `<span class="inv-shop-tile-owned is-equipped">Đang mặc${qty > 1 ? ` · ×${qty}` : ""}</span>`
                        : qty > 1
                          ? `<span class="inv-shop-tile-owned">×${qty}</span>`
                          : `<span class="inv-shop-tile-owned">${escapeHtml(SHORT_SLOT_LABELS[def.slot] || def.slot)}</span>`
                    }
                  </span>
                  <span class="inv-shop-tile-icon" aria-hidden="true">${renderItemIconSvg(def)}</span>
                  <strong class="inv-shop-tile-name">${escapeHtml(def.shortName || def.name)}</strong>
                  ${badgeText ? `<span class="inv-tile-restrict-badge${unequippable ? " is-locked" : ""}">${escapeHtml(badgeText)}</span>` : ""}
                </button>
              `;
            })
            .join("")}</div>`;

    let gearDetailHtml = "";
    if (selectedGearEntry) {
      const { def, qty } = selectedGearEntry;
      const rMeta = rarityMeta(def.rarity);
      const enhLv = clampEquipmentEnhanceLevel(gearEnhancements?.[def.id] || 0);
      const isEquippedHere = equippedGear?.[def.slot] === def.id;
      const equipCheck = canCharacterEquipItem(def, {
        avatarId: charMeta.avatarId,
        characterLevel: charMeta.level,
        classId: charMeta.classId,
        unlocked: charMeta.unlocked,
      });
      const restrictionLabel = getEquipmentRestrictionLabel(def);
      const modText = formatEquipmentModifiers(def, enhLv);
      let actionLabel = "Trang bị";
      let canEquip = true;
      if (isEquippedHere) {
        actionLabel = "Đang mặc ✓";
        canEquip = false;
      } else if (!equipCheck.ok) {
        actionLabel = equipCheck.shortReason || "Không thể mặc";
        canEquip = false;
      }
      gearDetailHtml = `
        <aside class="inv-shop-detail inv-gear-detail" style="--rarity-color:${escapeHtml(rMeta.color)}" aria-label="Chi tiết trang bị đang chọn">
          <div class="inv-shop-detail-head">
            <div class="inv-shop-detail-title">
              <span class="inv-shop-detail-icon" aria-hidden="true">${renderItemIconSvg(def)}</span>
              <div>
                <span class="inv-item-rarity">${escapeHtml(rMeta.label)} · ${escapeHtml(GEAR_SLOT_LABELS[def.slot] || def.slot)} · Yêu cầu Lv.${def.minLevel || 1}${restrictionLabel ? ` · ${escapeHtml(restrictionLabel)}` : ""}</span>
                <h4>${escapeHtml(def.name)}${enhLv > 0 ? ` <span class="inv-enhance-title-tag">+${enhLv}</span>` : ""}</h4>
              </div>
            </div>
            <button type="button" class="inv-shop-detail-close" data-close-gear-detail="1" aria-label="Đóng chi tiết trang bị">✕</button>
          </div>
          ${def.description ? `<p class="inv-shop-detail-desc">${escapeHtml(def.description)}</p>` : ""}
          ${modText ? `<div class="inv-item-mods">${escapeHtml(modText)}</div>` : ""}
          ${!isEquippedHere && !equipCheck.ok ? `<p class="inv-shop-detail-warn">🔒 ${escapeHtml(equipCheck.message)}</p>` : ""}
          <div class="inv-shop-detail-meta">
            <span>Đang có: <strong>×${qty}</strong>${isEquippedHere ? " (Đang mặc)" : ""}</span>
            <span>Giá bán: <strong>+${def.sellPrice} Xu</strong></span>
          </div>
          ${renderEnhancePanelHtml(def, invMap, gearEnhancements)}
          <div class="inv-shop-detail-actions">
            ${
              isEquippedHere
                ? `<button type="button" class="inv-btn is-danger" data-unequip-gear="${escapeHtml(def.slot)}" ${busy ? "disabled" : ""}>Tháo ra</button>`
                : `<button type="button" class="inv-btn" data-equip-gear="${escapeHtml(def.id)}" ${busy || !canEquip ? "disabled" : ""}>${escapeHtml(actionLabel)}</button>`
            }
          </div>
        </aside>
      `;
    } else if (filteredGear.length > 0) {
      gearDetailHtml = `<div class="inv-shop-tap-hint">👆 Nhấn hoặc chạm vào một trang bị ở trên để xem chi tiết, mặc hoặc cường hóa (+1 đến +10).</div>`;
    }

    return `
      <div class="inv-rpg-split">
        <section class="inv-paperdoll-pane" aria-label="Trang bị và chỉ số nhân vật đang chọn">
          <div class="inv-hero-card">
            <div class="inv-hero-portrait" style="--avatar-accent:${escapeHtml(charMeta.accent)}">
              <span class="inv-hero-portrait-svg">${renderPortraitHeadSvg(charMeta.avatarId)}</span>
              <span class="inv-hero-rank">${escapeHtml(rankLetter)}</span>
            </div>

            <div class="inv-hero-info">
              <div class="inv-hero-title-row">
                <div class="inv-hero-name-group">
                  <span class="inv-hero-class-badge">${escapeHtml(charMeta.classBadge)}</span>
                  <strong class="inv-hero-name">${escapeHtml(charMeta.label)}</strong>
                </div>
                <div class="inv-hero-level-wrap">
                  <span class="inv-hero-level">Lv.${charMeta.level}</span>
                  <button type="button" class="inv-detail-btn" data-open-char-stats="1" title="Xem chi tiết toàn bộ chỉ số RPG">Chi Tiết</button>
                </div>
              </div>

              <div class="inv-hero-stats-grid">
                <div class="inv-hero-stat"><span>HP</span><strong>${fullStats.maxHp}${statDiff(fullStats.maxHp, baseStats.maxHp)}</strong></div>
                <div class="inv-hero-stat"><span>Công</span><strong>${fullStats.atk}${statDiff(fullStats.atk, baseStats.atk)}</strong></div>
                <div class="inv-hero-stat"><span>Phòng</span><strong>${fullStats.def}${statDiff(fullStats.def, baseStats.def)}</strong></div>
                <div class="inv-hero-stat"><span>Tốc</span><strong>${fullStats.agi}${statDiff(fullStats.agi, baseStats.agi)}</strong></div>
              </div>

              <div class="inv-power-banner">
                <span class="inv-power-label">Lực Chiến</span>
                <strong class="inv-power-value">${combatPower}</strong>
                ${powerDiff > 0 ? `<em class="inv-power-diff">+${powerDiff} đồ</em>` : ""}
              </div>
              ${
                talentLines.length > 0
                  ? `<div class="inv-talent-bonus-note">🌟 Thiên phú (${fullStats.talentBonus.spentPoints} đ): ${escapeHtml(talentLines.slice(0, 4).join(" · "))}</div>`
                  : ""
              }
            </div>
          </div>

          <div class="inv-doll-stage">
            <div class="inv-doll-halo" aria-hidden="true"></div>
            <div class="inv-doll-grid">
              <div class="inv-doll-col is-left">
                ${LEFT_DOLL_SLOTS.map((slot) => renderPaperDollSlotHtml(slot, equippedGear, gearEnhancements)).join("")}
              </div>

              <div class="inv-doll-center">
                <div class="inv-doll-figure">${renderPaperDollFigureSvg(charMeta.avatarId, equippedGear)}</div>
                <div class="inv-doll-pedestal" aria-hidden="true"></div>
                <span class="inv-doll-caption">${
                  viewState.inCombat
                    ? `⚔️ Giao tranh · Vẫn đổi đồ được (${equippedCount}/${GEAR_SLOTS.length})`
                    : `${equippedCount}/${GEAR_SLOTS.length} ô đã mặc · ${charMeta.classLabel}`
                }</span>
              </div>

              <div class="inv-doll-col is-right">
                ${RIGHT_DOLL_SLOTS.map((slot) => renderPaperDollSlotHtml(slot, equippedGear, gearEnhancements)).join("")}
              </div>
            </div>

            <div class="inv-doll-actions">
              <button
                type="button"
                class="inv-doll-action-btn is-unequip"
                data-quick-unequip-all="1"
                ${busy || equippedCount === 0 ? "disabled" : ""}
              >Gỡ Nhanh</button>
              <button
                type="button"
                class="inv-doll-action-btn is-auto"
                data-quick-equip-best="1"
                ${busy || !charMeta.unlocked || bestPlan.changes.length === 0 ? "disabled" : ""}
              >Đổi T.Bị Nhanh${bestPlan.changes.length > 0 ? ` (${bestPlan.changes.length})` : ""}</button>
            </div>
          </div>
        </section>

        <section class="inv-gear-bag-pane" aria-label="Kho trang bị trong balo">
          <div class="inv-section-head">
            <h3>Kho Trang Bị Trong Balo (${ownedGearAll.length})</h3>
            <span class="inv-section-sub">Chạm vào biểu tượng để xem chi tiết &amp; cường hóa · <strong>${escapeHtml(charMeta.label)}</strong></span>
          </div>
          <div class="inv-filter-strip" role="group" aria-label="Lọc theo ô trang bị">${slotFilterHtml}</div>
          <div class="inv-gear-cards-scroll">
            ${gearGridHtml}
          </div>
          ${gearDetailHtml}
        </section>
      </div>
    `;
  };

  const renderBagTab = () => {
    const activeAvatar = getActiveAvatarId();
    const invMap = inventoryListToMap(viewState.inventory);
    const quickSlots = sanitizeQuickSlots(
      viewState.quickSlotsByAvatar?.[activeAvatar] || DEFAULT_QUICK_SLOTS,
    );

    const quickStripHtml = [0, 1, 2, 3]
      .map((idx) => {
        const itemId = quickSlots[idx];
        const def = itemId ? getItemDefinition(itemId) : null;
        const qty = def ? invMap[def.id] || 0 : 0;
        const selected = selectedQuickSlot === idx;
        return `
          <div class="inv-quick-card${selected ? " is-selected" : ""}">
            <button type="button" class="inv-quick-select" data-select-quick-slot="${idx}" aria-pressed="${String(selected)}">
              <span class="inv-quick-key">Phím [${idx + 1}]</span>
              <span class="inv-quick-main">
                <span class="inv-quick-icon">${def ? renderItemIconSvg(def) : "＋"}</span>
                <strong>${def ? escapeHtml(def.shortName || def.name) : "Ô trống"}</strong>
              </span>
              <span class="inv-quick-qty">${def ? `Số lượng: ×${qty}` : "Nhấn để chọn ô"}</span>
            </button>
            ${
              def
                ? `<button type="button" class="inv-quick-clear" data-clear-quick-slot="${idx}" title="Gỡ khỏi phím [${idx + 1}]" ${busy ? "disabled" : ""}>Gỡ</button>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    const filterHtml = BAG_FILTERS.map((f) => {
      const pressed = bagFilter === f.id;
      return `<button type="button" class="inv-chip-btn" data-bag-filter="${escapeHtml(f.id)}" aria-pressed="${String(pressed)}">${escapeHtml(f.label)}</button>`;
    }).join("");

    const allOwned = Object.entries(invMap)
      .map(([id, qty]) => ({ def: getItemDefinition(id), qty }))
      .filter((entry) => entry.def && entry.qty > 0)
      .filter((entry) => bagFilter === "all" || entry.def.category === bagFilter)
      .sort((a, b) => rarityMeta(b.def.rarity).order - rarityMeta(a.def.rarity).order);

    const selectedBagEntry = selectedBagItemId
      ? allOwned.find((entry) => entry.def.id === selectedBagItemId) || null
      : null;
    if (!selectedBagEntry) selectedBagItemId = null;

    const activeEquippedGear = viewState.equippedGearByAvatar?.[activeAvatar] || {};
    const gearEnhancements =
      viewState.gearEnhancementsByAvatar?.[activeAvatar] || {};
    const charMeta = resolveCharacterMeta(activeAvatar);

    const bagGridHtml =
      allOwned.length === 0
        ? `<div class="inv-empty-state">Không có vật phẩm nào trong mục này. Hãy nhặt bùa trên đường, tiêu diệt quái hoặc mua tại NPC!</div>`
        : `<div class="inv-shop-gallery inv-bag-gallery">${allOwned
            .map(({ def, qty }) => {
              const rMeta = rarityMeta(def.rarity);
              const slottedIdx = quickSlots.indexOf(def.id);
              const enhLv =
                def.category === "equipment"
                  ? clampEquipmentEnhanceLevel(gearEnhancements?.[def.id] || 0)
                  : 0;
              const equippedCopies =
                def.category === "equipment"
                  ? countEquippedCopiesForAvatar(activeEquippedGear, def.id)
                  : 0;
              const equipCheck =
                def.category === "equipment"
                  ? canCharacterEquipItem(def, {
                      avatarId: charMeta.avatarId,
                      characterLevel: charMeta.level,
                      classId: charMeta.classId,
                      unlocked: charMeta.unlocked,
                    })
                  : { ok: true };
              const restrictionLabel =
                def.category === "equipment" ? getEquipmentRestrictionLabel(def) : "";
              const unequippable =
                def.category === "equipment" && equippedCopies <= 0 && !equipCheck.ok;
              const mismatchClass =
                unequippable && equipCheck.reason === "AVATAR_MISMATCH" ? " is-wrong-avatar" : "";
              const badgeText = unequippable
                ? equipCheck.shortReason || restrictionLabel
                : restrictionLabel;
              const selected = selectedBagEntry?.def.id === def.id;
              const topLeftLabel =
                slottedIdx >= 0
                  ? `Phím [${slottedIdx + 1}]`
                  : equippedCopies > 0
                    ? `Đang mặc`
                    : def.category === "equipment"
                      ? `Lv.${def.minLevel || 1}`
                      : def.sellPrice > 0
                        ? `+${def.sellPrice} Xu`
                        : "Vật phẩm";
              return `
                <button
                  type="button"
                  class="inv-shop-tile inv-bag-tile${slottedIdx >= 0 || equippedCopies > 0 ? " is-equipped-tile" : ""}${unequippable ? " is-unequippable" : ""}${mismatchClass}${selected ? " is-selected" : ""}"
                  style="--rarity-color:${escapeHtml(rMeta.color)}"
                  data-inspect-bag-item="${escapeHtml(def.id)}"
                  aria-pressed="${String(selected)}"
                  title="${escapeHtml(unequippable ? `${def.name} · ${equipCheck.message}` : `${def.name}${enhLv > 0 ? ` +${enhLv}` : ""}`)}"
                >
                  <span class="inv-shop-tile-top">
                    <span class="inv-shop-tile-price">${escapeHtml(topLeftLabel)}${enhLv > 0 ? ` <em class="inv-enhance-badge">+${enhLv}</em>` : ""}</span>
                    <span class="inv-shop-tile-owned">×${qty}</span>
                  </span>
                  <span class="inv-shop-tile-icon" aria-hidden="true">${renderItemIconSvg(def)}</span>
                  <strong class="inv-shop-tile-name">${escapeHtml(def.shortName || def.name)}</strong>
                  ${badgeText ? `<span class="inv-tile-restrict-badge${unequippable ? " is-locked" : ""}">${escapeHtml(badgeText)}</span>` : ""}
                </button>
              `;
            })
            .join("")}</div>`;

    let bagDetailHtml = "";
    if (selectedBagEntry) {
      const { def, qty } = selectedBagEntry;
      const rMeta = rarityMeta(def.rarity);
      const isConsumable = isConsumableCharm(def);
      const slottedIdx = quickSlots.indexOf(def.id);
      const enhLv =
        def.category === "equipment"
          ? clampEquipmentEnhanceLevel(gearEnhancements?.[def.id] || 0)
          : 0;
      const modText =
        def.category === "equipment" ? formatEquipmentModifiers(def, enhLv) : "";
      const equippedCopies =
        def.category === "equipment"
          ? countEquippedCopiesForAvatar(activeEquippedGear, def.id)
          : 0;
      const equipCheck =
        def.category === "equipment"
          ? canCharacterEquipItem(def, {
              avatarId: charMeta.avatarId,
              characterLevel: charMeta.level,
              classId: charMeta.classId,
              unlocked: charMeta.unlocked,
            })
          : { ok: true };
      const restrictionLabel =
        def.category === "equipment" ? getEquipmentRestrictionLabel(def) : "";
      const cdText =
        def.cooldownMs && def.category === "healing_charm"
          ? ` · Hồi ${Math.round(def.cooldownMs / 1000)}s`
          : "";
      bagDetailHtml = `
        <aside class="inv-shop-detail inv-bag-detail" style="--rarity-color:${escapeHtml(rMeta.color)}" aria-label="Chi tiết vật phẩm trong balo">
          <div class="inv-shop-detail-head">
            <div class="inv-shop-detail-title">
              <span class="inv-shop-detail-icon" aria-hidden="true">${renderItemIconSvg(def)}</span>
              <div>
                <span class="inv-item-rarity">${escapeHtml(rMeta.label)}${restrictionLabel ? ` · ${escapeHtml(restrictionLabel)}` : ""}${slottedIdx >= 0 ? ` · Phím [${slottedIdx + 1}]` : ""}${equippedCopies > 0 ? ` · Đang mặc ${equippedCopies}` : ""}${escapeHtml(cdText)}</span>
                <h4>${escapeHtml(def.name)}${enhLv > 0 ? ` <span class="inv-enhance-title-tag">+${enhLv}</span>` : ""}</h4>
              </div>
            </div>
            <button type="button" class="inv-shop-detail-close" data-close-bag-detail="1" aria-label="Đóng chi tiết vật phẩm">✕</button>
          </div>
          ${def.description ? `<p class="inv-shop-detail-desc">${escapeHtml(def.description)}</p>` : ""}
          ${modText ? `<div class="inv-item-mods">${escapeHtml(modText)}</div>` : ""}
          ${def.category === "equipment" && !equipCheck.ok ? `<p class="inv-shop-detail-warn">🔒 ${escapeHtml(equipCheck.message)}</p>` : ""}
          <div class="inv-shop-detail-meta">
            <span>Số lượng: <strong>×${qty}</strong></span>
            <span>${def.sellPrice > 0 ? `Bán NPC: <strong>+${def.sellPrice} Xu</strong>` : "Không thể bán"}</span>
          </div>
          ${def.category === "equipment" ? renderEnhancePanelHtml(def, invMap, gearEnhancements) : ""}
          <div class="inv-shop-detail-actions">
            ${
              isConsumable
                ? `<button type="button" class="inv-btn is-secondary" data-bind-quick-item="${escapeHtml(def.id)}" ${busy ? "disabled" : ""}>Gắn ô [${selectedQuickSlot + 1}]</button>
                   <button type="button" class="inv-btn" data-use-bag-item="${escapeHtml(def.id)}" ${busy ? "disabled" : ""}>Dùng ngay</button>`
                : def.category === "equipment"
                  ? `<button type="button" class="inv-btn" data-equip-from-bag="${escapeHtml(def.id)}" ${busy || !equipCheck.ok ? "disabled" : ""}>${escapeHtml(equipCheck.ok ? "Trang bị" : equipCheck.shortReason || "Không thể mặc")}</button>
                     ${def.sellPrice > 0 ? `<button type="button" class="inv-btn is-gold" data-open-shop-tab="1">🏪 Bán (+${def.sellPrice} Xu)</button>` : ""}`
                  : `<button type="button" class="inv-btn is-gold" data-open-shop-tab="1">🏪 Bán tại Cửa hàng NPC (+${def.sellPrice} Xu)</button>`
            }
          </div>
        </aside>
      `;
    } else if (allOwned.length > 0) {
      bagDetailHtml = `<div class="inv-shop-tap-hint">👆 Nhấn hoặc chạm vào một vật phẩm ở trên để xem chi tiết, cường hóa hoặc gắn phím 1–4.</div>`;
    }

    return `
      <section class="inv-section-box">
        <div class="inv-section-head">
          <h3>Thanh Phím Nhanh 1–4 · Nhân vật hiện tại</h3>
          <span class="inv-section-sub">Chọn ô [1–4] rồi chạm vào Bùa ở dưới để gắn</span>
        </div>
        <div class="inv-quick-strip">${quickStripHtml}</div>
      </section>

      <div class="inv-filter-strip" role="group" aria-label="Lọc vật phẩm trong balo">${filterHtml}</div>

      <section class="inv-section-box">
        <div class="inv-section-head">
          <h3>Vật Phẩm Trong Balo (${allOwned.length})</h3>
          <span class="inv-section-sub">Chạm vào biểu tượng để xem chi tiết và thao tác</span>
        </div>
        ${bagGridHtml}
        ${bagDetailHtml}
      </section>
    `;
  };

  const renderSkillsTab = () => {
    const activeId = getActiveAvatarId();
    const scoped = getScopedSkillPanelData({
      avatarId: activeId,
      account: viewState.account,
      skills: viewState.skills,
      characters: viewState.characters,
      loadouts: viewState.loadouts,
    });
    if (!BATTLE_SLOT_KEYS.includes(selectedSkillSlot)) {
      selectedSkillSlot = "slot1";
    }
    if (
      selectedSkillId &&
      !scoped.defs.some((d) => d.id === selectedSkillId)
    ) {
      selectedSkillId = null;
    }
    return renderSkillTreePanelHtml({
      scoped,
      selectedSkillId,
      selectedTargetSlot: selectedSkillSlot,
      busySkillId,
      busyLoadout,
      hasToken: Boolean(viewState.sessionToken),
      inCombat: viewState.inCombat,
      minLevel: getAvatarMinLevel(scoped.activeAvatar),
      getSkillDefinition,
      getSkillRankFromList,
    });
  };

  const renderTalentsTab = () => {
    const activeId = getActiveAvatarId();
    const charMeta = resolveCharacterMeta(activeId);
    if (selectedTalentId && !getTalentDefinition(selectedTalentId)) {
      selectedTalentId = null;
    }
    return renderTalentTreePanelHtml({
      avatarLabel: charMeta.label,
      characterName: viewState.account?.name || "",
      playerLevel: charMeta.level,
      coins: resolveActiveCoins(charMeta.avatarId),
      bossKills: viewState.bossKills,
      allocations: viewState.talentsByAvatar?.[charMeta.avatarId] || {},
      resetState: viewState.talentResetState,
      selectedTalentId,
      busyTalentId,
      busyReset: busyTalentReset,
      inCombat: viewState.inCombat,
      avatarUnlocked: charMeta.unlocked,
      minLevel: charMeta.minLevel,
    });
  };

  const renderShopDetailPanel = (mode, def, { owned, equippedCopies, spareQty, charMeta, gearEnhancements = null }) => {
    if (!def) return "";
    const rMeta = rarityMeta(def.rarity);
    const enhLv =
      mode === "sell" && def.category === "equipment"
        ? clampEquipmentEnhanceLevel(gearEnhancements?.[def.id] || 0)
        : 0;
    const modText = def.category === "equipment" ? formatEquipmentModifiers(def, enhLv) : "";
    const canBuyBulk = isConsumableCharm(def) && owned + 5 <= def.maxStack;
    const reqText = def.minLevel ? `Yêu cầu Lv.${def.minLevel}+` : "Mọi cấp độ";
    const equipCheck =
      def.category === "equipment" && charMeta
        ? canCharacterEquipItem(def, {
            avatarId: charMeta.avatarId,
            characterLevel: charMeta.level,
            classId: charMeta.classId,
            unlocked: charMeta.unlocked,
          })
        : { ok: true };
    const restrictionLabel =
      def.category === "equipment" ? getEquipmentRestrictionLabel(def) : "";
    const cdText =
      def.cooldownMs && def.category === "healing_charm"
        ? `Hồi chiêu ${Math.round(def.cooldownMs / 1000)}s`
        : "";

    let actionsHtml = "";
    if (mode === "buy") {
      const blockedOtherAvatar =
        def.category === "equipment" &&
        !equipCheck.ok &&
        equipCheck.reason === "AVATAR_MISMATCH";
      actionsHtml = `
        <button type="button" class="inv-btn" data-buy-item="${escapeHtml(def.id)}" data-buy-qty="1" ${busy || blockedOtherAvatar ? "disabled" : ""}>${
          blockedOtherAvatar
            ? escapeHtml(equipCheck.shortReason || "Nhân vật khác")
            : `Mua ×1 (${def.buyPrice} Xu)`
        }</button>
        ${
          canBuyBulk && !blockedOtherAvatar
            ? `<button type="button" class="inv-btn is-secondary" data-buy-item="${escapeHtml(def.id)}" data-buy-qty="5" ${busy ? "disabled" : ""}>Mua ×5 (${def.buyPrice * 5} Xu)</button>`
            : ""
        }
      `;
    } else {
      actionsHtml = `
        <button
          type="button"
          class="inv-btn is-danger"
          data-sell-item="${escapeHtml(def.id)}"
          data-sell-qty="1"
          ${busy || spareQty < 1 ? "disabled" : ""}
        >${spareQty < 1 ? "Đang trang bị" : `Bán ×1 (+${def.sellPrice} Xu)`}</button>
        ${
          spareQty >= 2
            ? `<button
                type="button"
                class="inv-btn is-secondary"
                data-sell-item="${escapeHtml(def.id)}"
                data-sell-qty="${spareQty}"
                ${busy ? "disabled" : ""}
              >Bán hết ×${spareQty} (+${spareQty * def.sellPrice} Xu)</button>`
            : ""
        }
      `;
    }

    return `
      <aside class="inv-shop-detail" style="--rarity-color:${escapeHtml(rMeta.color)}" aria-label="Chi tiết vật phẩm đang chọn">
        <div class="inv-shop-detail-head">
          <div class="inv-shop-detail-title">
            <span class="inv-shop-detail-icon" aria-hidden="true">${renderItemIconSvg(def)}</span>
            <div>
              <span class="inv-item-rarity">${escapeHtml(rMeta.label)} · ${escapeHtml(reqText)}${restrictionLabel ? ` · ${escapeHtml(restrictionLabel)}` : ""}${cdText ? ` · ${escapeHtml(cdText)}` : ""}</span>
              <h4>${escapeHtml(def.name)}${enhLv > 0 ? ` <span class="inv-enhance-title-tag">+${enhLv}</span>` : ""}</h4>
            </div>
          </div>
          <button type="button" class="inv-shop-detail-close" data-close-shop-detail="1" aria-label="Đóng chi tiết vật phẩm">✕</button>
        </div>
        <p class="inv-shop-detail-desc">${escapeHtml(def.description)}</p>
        ${modText ? `<div class="inv-item-mods">${escapeHtml(modText)}</div>` : ""}
        ${def.category === "equipment" && !equipCheck.ok ? `<p class="inv-shop-detail-warn">🔒 ${escapeHtml(equipCheck.message)}</p>` : ""}
        <div class="inv-shop-detail-meta">
          <span>Đang có: <strong>${owned}</strong>${equippedCopies > 0 ? ` (đang mặc ${equippedCopies})` : ""}</span>
          ${mode === "buy" ? `<span>Giá mua: <strong>${def.buyPrice} Xu</strong></span>` : ""}
          <span>Bán lại: <strong>+${def.sellPrice} Xu</strong></span>
        </div>
        <div class="inv-shop-detail-actions">${actionsHtml}</div>
      </aside>
    `;
  };

  const renderShopTab = () => {
    const activeAvatarId = getActiveAvatarId();
    const charMeta = resolveCharacterMeta(activeAvatarId);
    const activeEquippedGear = viewState.equippedGearByAvatar?.[activeAvatarId] || {};
    const gearEnhancements =
      viewState.gearEnhancementsByAvatar?.[activeAvatarId] || {};
    const nearNpc = viewState.nearNpc || null;
    const selectedNpc = getNpcMerchant(selectedNpcId) || NPC_MERCHANTS[0];
    const isAtCounter = Boolean(nearNpc && nearNpc.id === selectedNpc.id);
    const invMap = inventoryListToMap(viewState.inventory);

    let totalLootCoins = 0;
    for (const [id, qty] of Object.entries(invMap)) {
      const def = getItemDefinition(id);
      if (def && def.category === "loot_material" && def.sellPrice > 0 && qty > 0) {
        totalLootCoins += def.sellPrice * qty;
      }
    }
    const quickSellGearPlan = computeQuickSellEquipmentPlan(invMap, {
      equippedGear: activeEquippedGear,
      gearEnhancements,
    });

    const npcStripHtml = NPC_MERCHANTS.map((npc) => {
      const selected = npc.id === selectedNpc.id;
      const nearby = nearNpc?.id === npc.id;
      const inRegion = npc.region === viewState.regionId;
      const areaLabel = REGION_LABELS[npc.region]?.split("·")[0]?.trim() || npc.region;
      const prefix = nearby ? "Tại quầy · " : inRegion ? "Khu này · " : "";
      return `<button type="button" class="inv-chip-btn${nearby ? " is-nearby" : ""}" data-select-npc="${escapeHtml(npc.id)}" aria-pressed="${String(selected)}">${escapeHtml(`${prefix}${npc.name} (${areaLabel})`)}</button>`;
    }).join("");

    const stockItems = getNpcStockItems(selectedNpc);
    const sellableEntries = Object.entries(invMap)
      .map(([id, qty]) => ({ def: getItemDefinition(id), qty }))
      .filter((entry) => entry.def && entry.def.sellPrice > 0 && entry.qty > 0)
      .sort((a, b) => {
        if (a.def.category === "loot_material" && b.def.category !== "loot_material") return -1;
        if (b.def.category === "loot_material" && a.def.category !== "loot_material") return 1;
        return rarityMeta(b.def.rarity).order - rarityMeta(a.def.rarity).order;
      });

    const activeMode = shopSubTab === "sell" ? "sell" : "buy";

    const selectedBuyDef =
      selectedShopItem?.kind === "buy"
        ? stockItems.find((d) => d.id === selectedShopItem.itemId) || null
        : null;
    const selectedSellEntry =
      selectedShopItem?.kind === "sell"
        ? sellableEntries.find((e) => e.def.id === selectedShopItem.itemId) || null
        : null;

    const catalogGridHtml =
      activeMode === "buy"
        ? stockItems
            .map((def) => {
              const rMeta = rarityMeta(def.rarity);
              const owned = invMap[def.id] || 0;
              const selected = selectedBuyDef?.id === def.id;
              const equipCheck =
                def.category === "equipment"
                  ? canCharacterEquipItem(def, {
                      avatarId: charMeta.avatarId,
                      characterLevel: charMeta.level,
                      classId: charMeta.classId,
                      unlocked: charMeta.unlocked,
                    })
                  : { ok: true };
              const unequippable = def.category === "equipment" && !equipCheck.ok;
              return `
                <button
                  type="button"
                  class="inv-shop-tile is-compact${unequippable ? " is-unequippable" : ""}${selected ? " is-selected" : ""}"
                  style="--rarity-color:${escapeHtml(rMeta.color)}"
                  data-inspect-shop-item="${escapeHtml(def.id)}"
                  data-inspect-shop-mode="buy"
                  aria-pressed="${String(selected)}"
                  title="${escapeHtml(unequippable ? `${def.name} · ${equipCheck.message}` : def.name)}"
                >
                  <span class="inv-shop-tile-top">
                    <span class="inv-shop-tile-price">${def.buyPrice} Xu</span>
                    ${owned > 0 ? `<span class="inv-shop-tile-owned">Có ${owned}</span>` : ""}
                  </span>
                  <span class="inv-shop-tile-icon" aria-hidden="true">${renderItemIconSvg(def)}</span>
                  <strong class="inv-shop-tile-name">${escapeHtml(def.name)}</strong>
                  ${unequippable ? `<span class="inv-tile-restrict-badge is-locked">${escapeHtml(equipCheck.shortReason)}</span>` : ""}
                </button>
              `;
            })
            .join("")
        : sellableEntries.length === 0
          ? `<div class="inv-empty-state">Balo hiện chưa có vật phẩm nào để bán.</div>`
          : sellableEntries
              .map(({ def, qty }) => {
                const rMeta = rarityMeta(def.rarity);
                const selected = selectedSellEntry?.def.id === def.id;
                const enhLv =
                  def.category === "equipment"
                    ? clampEquipmentEnhanceLevel(gearEnhancements?.[def.id] || 0)
                    : 0;
                const equipCheck =
                  def.category === "equipment"
                    ? canCharacterEquipItem(def, {
                        avatarId: charMeta.avatarId,
                        characterLevel: charMeta.level,
                        classId: charMeta.classId,
                        unlocked: charMeta.unlocked,
                      })
                    : { ok: true };
                const unequippable = def.category === "equipment" && !equipCheck.ok;
                return `
                  <button
                    type="button"
                    class="inv-shop-tile is-compact is-sell-tile${unequippable ? " is-unequippable" : ""}${selected ? " is-selected" : ""}"
                    style="--rarity-color:${escapeHtml(rMeta.color)}"
                    data-inspect-shop-item="${escapeHtml(def.id)}"
                    data-inspect-shop-mode="sell"
                    aria-pressed="${String(selected)}"
                    title="${escapeHtml(unequippable ? `${def.name} · ${equipCheck.message}` : `${def.name}${enhLv > 0 ? ` +${enhLv}` : ""}`)}"
                  >
                    <span class="inv-shop-tile-top">
                      <span class="inv-shop-tile-price">+${def.sellPrice} Xu${enhLv > 0 ? ` <em class="inv-enhance-badge">+${enhLv}</em>` : ""}</span>
                      <span class="inv-shop-tile-owned">×${qty}</span>
                    </span>
                    <span class="inv-shop-tile-icon" aria-hidden="true">${renderItemIconSvg(def)}</span>
                    <strong class="inv-shop-tile-name">${escapeHtml(def.name)}</strong>
                    ${unequippable ? `<span class="inv-tile-restrict-badge is-locked">${escapeHtml(equipCheck.shortReason)}</span>` : ""}
                  </button>
                `;
              })
              .join("");

    let sideDetailHtml = "";
    if (activeMode === "buy" && selectedBuyDef) {
      const equippedCopies = countEquippedCopiesForAvatar(
        activeEquippedGear,
        selectedBuyDef.id,
      );
      sideDetailHtml = renderShopDetailPanel("buy", selectedBuyDef, {
        owned: invMap[selectedBuyDef.id] || 0,
        equippedCopies,
        spareQty: Math.max(0, (invMap[selectedBuyDef.id] || 0) - equippedCopies),
        charMeta,
      });
    } else if (activeMode === "sell" && selectedSellEntry) {
      const equippedCopies = countEquippedCopiesForAvatar(
        activeEquippedGear,
        selectedSellEntry.def.id,
      );
      sideDetailHtml = renderShopDetailPanel("sell", selectedSellEntry.def, {
        owned: selectedSellEntry.qty,
        equippedCopies,
        spareQty: Math.max(0, selectedSellEntry.qty - equippedCopies),
        charMeta,
        gearEnhancements,
      });
    } else {
      const npcRegionText = REGION_LABELS[selectedNpc.region] || selectedNpc.region;
      sideDetailHtml = `
        <aside class="inv-shop-side-empty" aria-label="Hướng dẫn giao dịch">
          <h4>${activeMode === "buy" ? "Chọn vật phẩm để mua" : "Chọn đồ trong balo để bán"}</h4>
          <p class="inv-shop-side-quote">“${escapeHtml(selectedNpc.greeting)}”</p>
          <ul class="inv-shop-side-tips">
            <li>${
              activeMode === "buy"
                ? `Quầy đang có <strong>${stockItems.length}</strong> mặt hàng · Mua ×1 hoặc ×5 với bùa.`
                : `Đang có <strong>${sellableEntries.length}</strong> loại đồ bán được từ balo.`
            }</li>
            <li>Bán nhanh TB ≤ Sử thi luôn giữ lại đồ <strong>Huyền thoại</strong>, đồ đang mặc và 1 bản chính của đồ đã cường hóa.</li>
            <li>Vị trí quầy: <strong>${escapeHtml(npcRegionText)}</strong> — vẫn có thể giao dịch trực tiếp từ Balo.</li>
          </ul>
        </aside>
      `;
    }

    const proximityLabel = isAtCounter
      ? "Đang đứng tại quầy · Sẵn sàng giao dịch"
      : `Giao dịch từ xa · Quầy tại ${REGION_LABELS[selectedNpc.region] || selectedNpc.region}`;

    return `
      <div class="inv-shop-topbar">
        <div class="inv-shop-topbar-left">
          <div class="inv-npc-strip" role="group" aria-label="Danh sách cửa hàng NPC tại Huế">${npcStripHtml}</div>
          <p class="inv-shop-npc-line">
            <strong>🏪 ${escapeHtml(selectedNpc.name)} · ${escapeHtml(selectedNpc.shopTitle)}</strong>
            <span aria-hidden="true">·</span>
            <span class="inv-shop-npc-loc${isAtCounter ? " is-ready" : ""}">${escapeHtml(proximityLabel)}</span>
          </p>
        </div>
        <div class="inv-shop-quicksell-group">
          <button
            type="button"
            class="inv-btn is-gold inv-shop-quicksell"
            data-quick-sell-loot="1"
            ${busy || totalLootCoins <= 0 ? "disabled" : ""}
          >💰 Bán hết Chiến lợi phẩm (+${totalLootCoins} Xu)</button>
          <button
            type="button"
            class="inv-btn is-danger inv-shop-quicksell"
            data-quick-sell-gear-epic="1"
            ${busy || quickSellGearPlan.gainedCoins <= 0 ? "disabled" : ""}
            title="Bán nhanh mọi trang bị từ Sử thi trở về trước chưa mặc (giữ lại đồ Huyền thoại và 1 bản chính của đồ đã cường hóa)"
          >♻️ Bán nhanh TB ≤ Sử thi (+${quickSellGearPlan.gainedCoins} Xu)</button>
        </div>
      </div>

      <div class="inv-shop-split">
        <section class="inv-shop-catalog-pane" aria-label="Danh sách hàng hóa">
          <div class="inv-shop-subtabs" role="tablist" aria-label="Chế độ mua bán">
            <button
              type="button"
              class="inv-shop-subtab"
              role="tab"
              data-shop-subtab="buy"
              aria-selected="${String(activeMode === "buy")}"
            >🛒 Quầy Hàng (${stockItems.length})</button>
            <button
              type="button"
              class="inv-shop-subtab"
              role="tab"
              data-shop-subtab="sell"
              aria-selected="${String(activeMode === "sell")}"
            >💰 Bán Đồ Balo (${sellableEntries.length})</button>
          </div>
          <div class="inv-shop-gallery-scroll">
            <div class="inv-shop-gallery is-compact">${catalogGridHtml}</div>
          </div>
        </section>

        <div class="inv-shop-detail-pane">
          ${sideDetailHtml}
        </div>
      </div>
    `;
  };

  const SCROLLABLE_DESCENDANT_SELECTORS = [
    ".inv-gear-cards-scroll",
    ".inv-shop-gallery-scroll",
    ".inv-gear-bag-pane",
    ".inv-paperdoll-pane",
    ".stree-canvas-scroll",
    ".ttree-canvas-scroll",
  ];

  const resolveActiveCoins = (activeId) => {
    const charList =
      Array.isArray(viewState.characters) && viewState.characters.length > 0
        ? viewState.characters
        : Array.isArray(viewState.account?.characters)
          ? viewState.account.characters
          : [];
    const activeChar = charList.find((c) => c && cleanAvatarId(c.avatarId) === activeId) || null;
    return Math.max(
      0,
      Math.floor(Number(activeChar ? activeChar.coins : viewState.account?.coins) || 0),
    );
  };

  const getRenderSnapshotKey = () => {
    const activeId = getActiveAvatarId();
    const charMeta = resolveCharacterMeta(activeId);
    const coins = resolveActiveCoins(activeId);
    const invEntries = Object.entries(inventoryListToMap(viewState.inventory)).sort((a, b) =>
      a[0].localeCompare(b[0]),
    );
    const equipped = viewState.equippedGearByAvatar?.[activeId] || {};
    const enh = viewState.gearEnhancementsByAvatar?.[activeId] || {};
    const quickSlots = viewState.quickSlotsByAvatar?.[activeId] || null;
    const skillsList = (Array.isArray(viewState.skills) ? viewState.skills : [])
      .map((s) => `${s?.skillId || s?.skill_id || ""}:${s?.skillLevel || s?.skill_level || 1}`)
      .sort();
    const loadout = viewState.loadouts?.[activeId] || null;
    const talents = viewState.talentsByAvatar?.[activeId] || null;
    return JSON.stringify({
      activeTab,
      gearSlotFilter,
      bagFilter,
      selectedQuickSlot,
      selectedNpcId,
      shopSubTab,
      selectedGearItemId,
      selectedBagItemId,
      selectedShopItem,
      selectedSkillId,
      selectedSkillSlot,
      selectedTalentId,
      busy,
      busySkillId,
      busyLoadout,
      busyTalentId,
      busyTalentReset,
      statusMessage,
      statusTone,
      activeId,
      name: viewState.account?.name || "",
      level: charMeta.level,
      unlocked: charMeta.unlocked,
      coins,
      bossKills: viewState.bossKills,
      regionId: viewState.regionId,
      nearNpcId: viewState.nearNpc?.id || null,
      inCombat: Boolean(viewState.inCombat),
      hasToken: Boolean(viewState.sessionToken),
      invEntries,
      equipped,
      enh,
      quickSlots,
      skillsList,
      loadout,
      talents,
      talentReset: viewState.talentResetState || null,
    });
  };

  const render = () => {
    const activeId = getActiveAvatarId();
    const charMeta = resolveCharacterMeta(activeId);
    const coins = resolveActiveCoins(activeId);
    const talentSummary = computeTalentPointSummary({
      level: charMeta.level,
      bossKills: viewState.bossKills,
      allocations: viewState.talentsByAvatar?.[activeId] || {},
      resetState: viewState.talentResetState,
    });
    if (coinsEl) coinsEl.textContent = `${coins} Xu`;
    if (statusEl) {
      statusEl.textContent = statusMessage;
      statusEl.dataset.tone = statusTone;
    }
    if (tabsEl) {
      tabsEl.innerHTML = TAB_DEFS.map((t) => {
        const selected = t.id === activeTab;
        const label =
          t.id === "talents" && talentSummary.availablePoints > 0
            ? `${t.label} (${talentSummary.availablePoints})`
            : t.label;
        return `<button type="button" class="inv-shop-tab" role="tab" aria-selected="${String(selected)}" data-inv-tab="${escapeHtml(t.id)}">${escapeHtml(label)}</button>`;
      }).join("");
    }
    if (bodyEl) {
      const sameTab = lastRenderedTab === activeTab;
      const savedDialogScroll =
        sameTab && dialogEl
          ? { top: dialogEl.scrollTop || 0, left: dialogEl.scrollLeft || 0 }
          : null;
      const savedBodyScroll = sameTab
        ? { top: bodyEl.scrollTop || 0, left: bodyEl.scrollLeft || 0 }
        : null;
      const savedDescendantScrolls = sameTab
        ? SCROLLABLE_DESCENDANT_SELECTORS.map((selector) => {
            const el = bodyEl.querySelector?.(selector);
            return el ? [selector, el.scrollTop || 0, el.scrollLeft || 0] : null;
          }).filter(Boolean)
        : [];

      if (activeTab === "gear") bodyEl.innerHTML = renderGearTab();
      else if (activeTab === "bag") bodyEl.innerHTML = renderBagTab();
      else if (activeTab === "skills") bodyEl.innerHTML = renderSkillsTab();
      else if (activeTab === "talents") bodyEl.innerHTML = renderTalentsTab();
      else bodyEl.innerHTML = renderShopTab();

      if (sameTab) {
        for (const [selector, top, left] of savedDescendantScrolls) {
          const el = bodyEl.querySelector?.(selector);
          if (el) {
            el.scrollTop = top;
            el.scrollLeft = left;
          }
        }
        if (savedBodyScroll) {
          bodyEl.scrollTop = savedBodyScroll.top;
          bodyEl.scrollLeft = savedBodyScroll.left;
        }
        if (savedDialogScroll && dialogEl) {
          dialogEl.scrollTop = savedDialogScroll.top;
          dialogEl.scrollLeft = savedDialogScroll.left;
        }
      } else {
        bodyEl.scrollTop = 0;
        if (dialogEl) dialogEl.scrollTop = 0;
      }
    }
    lastRenderedTab = activeTab;
    lastRenderedKey = getRenderSnapshotKey();
  };

  const close = () => {
    if (!modal.hidden) modal.hidden = true;
    lastRenderedTab = null;
    lastRenderedKey = "";
  };

  const open = ({ tab = null, npcId = null, skillId = null, talentId = null } = {}) => {
    if (disposed) return;
    statusMessage = "";
    statusTone = "info";
    gearSlotFilter = "all";
    shopSubTab = "buy";
    selectedGearItemId = null;
    selectedBagItemId = null;
    selectedShopItem = null;
    selectedSkillId = skillId || null;
    selectedTalentId = talentId || null;
    lastRenderedTab = null;
    lastRenderedKey = "";
    const ext = pullState();
    ext?.onOpen?.();

    const scopedSkills = getScopedSkillPanelData({
      avatarId: getActiveAvatarId(),
      account: viewState.account,
      skills: viewState.skills,
      characters: viewState.characters,
      loadouts: viewState.loadouts,
    });
    const firstEmptySkillSlot = BATTLE_SLOT_KEYS.find((k) => !scopedSkills.loadout?.[k]);
    selectedSkillSlot = firstEmptySkillSlot || "slot1";

    if (tab && TAB_DEFS.some((t) => t.id === tab)) {
      activeTab = tab;
    } else if (npcId || viewState.nearNpc) {
      activeTab = "shop";
    } else {
      activeTab = "gear";
    }
    if (npcId && getNpcMerchant(npcId)) {
      selectedNpcId = npcId;
    } else if (viewState.nearNpc?.id) {
      selectedNpcId = viewState.nearNpc.id;
    } else {
      const regional = NPC_MERCHANTS.find((n) => n.region === viewState.regionId);
      if (regional) selectedNpcId = regional.id;
    }

    render();
    lastOpenedAt = Date.now();
    modal.hidden = false;
    closeBtn?.focus();
  };

  const sync = (next = {}) => {
    if (disposed) return;
    pullState(next);
    if (!modal.hidden && getRenderSnapshotKey() !== lastRenderedKey) {
      render();
    }
  };

  const notifyMutationSuccess = (res, msg) => {
    statusTone = "success";
    statusMessage = msg;
    const activeAv = getActiveAvatarId();
    if (res.account) viewState.account = res.account;
    if (res.inventoryByAvatar && typeof res.inventoryByAvatar === "object") {
      viewState.inventoryByAvatar = res.inventoryByAvatar;
    }
    if (Array.isArray(res.inventoryByAvatar?.[activeAv])) {
      viewState.inventory = res.inventoryByAvatar[activeAv];
    } else if (Array.isArray(res.inventory)) {
      viewState.inventory = res.inventory;
      viewState.inventoryByAvatar = {
        ...(viewState.inventoryByAvatar || {}),
        [activeAv]: res.inventory,
      };
    }
    if (res.equippedGearByAvatar) viewState.equippedGearByAvatar = res.equippedGearByAvatar;
    if (res.gearEnhancementsByAvatar) {
      viewState.gearEnhancementsByAvatar = res.gearEnhancementsByAvatar;
    }
    if (res.quickSlotsByAvatar) viewState.quickSlotsByAvatar = res.quickSlotsByAvatar;
    if (Array.isArray(res.skills)) viewState.skills = res.skills;
    if (res.loadouts) viewState.loadouts = res.loadouts;
    if (Array.isArray(res.characters)) viewState.characters = res.characters;
    if (res.bossKills !== undefined || res.account?.bossKills !== undefined) {
      viewState.bossKills = Math.max(
        0,
        Math.floor(Number(res.bossKills ?? res.account?.bossKills) || 0),
      );
    }
    if (res.talentsByAvatar || res.account?.talentsByAvatar) {
      viewState.talentsByAvatar = res.talentsByAvatar || res.account.talentsByAvatar;
    }
    if (res.talentResetState !== undefined || res.account?.talentResetState !== undefined) {
      viewState.talentResetState =
        res.talentResetState !== undefined
          ? res.talentResetState
          : res.account.talentResetState;
    }
    onAccountUpdate?.({
      account: res.account || viewState.account,
      inventory: viewState.inventory,
      inventoryByAvatar: res.inventoryByAvatar || viewState.inventoryByAvatar,
      equippedGearByAvatar: res.equippedGearByAvatar || viewState.equippedGearByAvatar,
      gearEnhancementsByAvatar:
        res.gearEnhancementsByAvatar || viewState.gearEnhancementsByAvatar,
      quickSlotsByAvatar: res.quickSlotsByAvatar || viewState.quickSlotsByAvatar,
      skills: res.skills || viewState.skills,
      loadouts: res.loadouts || viewState.loadouts,
      characters: res.characters || viewState.characters,
      bossKills: viewState.bossKills,
      talentsByAvatar: viewState.talentsByAvatar,
      talentResetState: viewState.talentResetState,
    });
  };

  const applySkillLoadoutMutation = async (nextLoadout, successMsg) => {
    pullState();
    const scoped = getScopedSkillPanelData({
      avatarId: getActiveAvatarId(),
      account: viewState.account,
      skills: viewState.skills,
      characters: viewState.characters,
      loadouts: viewState.loadouts,
    });
    busyLoadout = true;
    statusMessage = "";
    render();
    try {
      const res = await updateCharacterSkillLoadout({
        avatarId: scoped.activeAvatar,
        loadout: nextLoadout,
        characterLevel: scoped.playerLevel,
        avatarUnlocked: scoped.avatarUnlocked,
        sessionToken: viewState.sessionToken,
      });
      if (disposed) return;
      if (!res?.ok) {
        statusTone = "error";
        statusMessage = res?.message || "Chưa thể cập nhật bộ kỹ năng lúc này.";
      } else {
        notifyMutationSuccess(res, successMsg);
      }
    } finally {
      busyLoadout = false;
      if (!disposed) render();
    }
  };

  const onModalClick = async (event) => {
    if (event.target === modal) {
      close();
      return;
    }

    const tabBtn = event.target.closest?.("[data-inv-tab]");
    if (tabBtn) {
      activeTab = tabBtn.dataset.invTab || "gear";
      statusMessage = "";
      render();
      return;
    }

    const skillNodeBtn = event.target.closest?.("[data-select-skill-node]");
    if (skillNodeBtn) {
      const id = skillNodeBtn.dataset.selectSkillNode;
      selectedSkillId = selectedSkillId === id ? null : id;
      statusMessage = "";
      render();
      if (selectedSkillId) {
        bodyEl
          ?.querySelector?.(".stree-inspector")
          ?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      }
      return;
    }

    const closeSkillHintBtn = event.target.closest?.("[data-close-skill-hint]");
    if (closeSkillHintBtn) {
      selectedSkillId = null;
      render();
      return;
    }

    const talentNodeBtn = event.target.closest?.("[data-select-talent-node]");
    if (talentNodeBtn) {
      const id = talentNodeBtn.dataset.selectTalentNode;
      selectedTalentId = selectedTalentId === id ? null : id;
      statusMessage = "";
      render();
      if (selectedTalentId && typeof window !== "undefined" && window.innerWidth <= 880) {
        bodyEl
          ?.querySelector?.(".ttree-inspector")
          ?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      }
      return;
    }

    const closeTalentHintBtn = event.target.closest?.("[data-close-talent-hint]");
    if (closeTalentHintBtn) {
      selectedTalentId = null;
      render();
      return;
    }

    const selectSkillSlotBtn = event.target.closest?.("[data-select-slot]");
    if (selectSkillSlotBtn) {
      const slotKey = selectSkillSlotBtn.dataset.selectSlot;
      if (BATTLE_SLOT_KEYS.includes(slotKey)) {
        selectedSkillSlot = slotKey;
        statusMessage = "";
        render();
      }
      return;
    }

    const inspectGearBtn = event.target.closest?.("[data-inspect-gear-item]");
    if (inspectGearBtn) {
      const itemId = inspectGearBtn.dataset.inspectGearItem;
      selectedGearItemId = selectedGearItemId === itemId ? null : itemId;
      render();
      if (selectedGearItemId) {
        bodyEl
          ?.querySelector?.(".inv-gear-detail")
          ?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      }
      return;
    }

    const closeGearDetailBtn = event.target.closest?.("[data-close-gear-detail]");
    if (closeGearDetailBtn) {
      selectedGearItemId = null;
      render();
      return;
    }

    const inspectBagBtn = event.target.closest?.("[data-inspect-bag-item]");
    if (inspectBagBtn) {
      const itemId = inspectBagBtn.dataset.inspectBagItem;
      selectedBagItemId = selectedBagItemId === itemId ? null : itemId;
      render();
      if (selectedBagItemId) {
        bodyEl
          ?.querySelector?.(".inv-bag-detail")
          ?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      }
      return;
    }

    const closeBagDetailBtn = event.target.closest?.("[data-close-bag-detail]");
    if (closeBagDetailBtn) {
      selectedBagItemId = null;
      render();
      return;
    }

    const shopSubTabBtn = event.target.closest?.("[data-shop-subtab]");
    if (shopSubTabBtn) {
      const nextMode = shopSubTabBtn.dataset.shopSubtab === "sell" ? "sell" : "buy";
      if (shopSubTab !== nextMode) {
        shopSubTab = nextMode;
        if (selectedShopItem && selectedShopItem.kind !== shopSubTab) {
          selectedShopItem = null;
        }
        statusMessage = "";
        render();
      }
      return;
    }

    const inspectShopBtn = event.target.closest?.("[data-inspect-shop-item]");
    if (inspectShopBtn) {
      const itemId = inspectShopBtn.dataset.inspectShopItem;
      const kind = inspectShopBtn.dataset.inspectShopMode === "sell" ? "sell" : "buy";
      shopSubTab = kind;
      if (
        selectedShopItem &&
        selectedShopItem.itemId === itemId &&
        selectedShopItem.kind === kind
      ) {
        selectedShopItem = null;
      } else {
        selectedShopItem = { kind, itemId };
      }
      render();
      if (selectedShopItem && typeof window !== "undefined" && window.innerWidth <= 880) {
        bodyEl
          ?.querySelector?.(".inv-shop-detail")
          ?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      }
      return;
    }

    const closeShopDetailBtn = event.target.closest?.("[data-close-shop-detail]");
    if (closeShopDetailBtn) {
      selectedShopItem = null;
      render();
      return;
    }

    const detailBtn = event.target.closest?.("[data-open-char-stats]");
    if (detailBtn) {
      const activeId = getActiveAvatarId();
      close();
      onOpenStats?.(activeId);
      return;
    }

    const slotFilterChip = event.target.closest?.("[data-gear-slot-filter]");
    if (slotFilterChip) {
      gearSlotFilter = slotFilterChip.dataset.gearSlotFilter || "all";
      render();
      return;
    }

    const dollSlotBtn = event.target.closest?.("[data-filter-gear-slot]");
    if (dollSlotBtn) {
      const slot = dollSlotBtn.dataset.filterGearSlot || "all";
      gearSlotFilter = gearSlotFilter === slot ? "all" : slot;
      if (gearSlotFilter !== "all") {
        const activeAvatar = getActiveAvatarId();
        const eqId = viewState.equippedGearByAvatar?.[activeAvatar]?.[slot] || null;
        if (eqId) selectedGearItemId = eqId;
      }
      render();
      return;
    }

    const filterBtn = event.target.closest?.("[data-bag-filter]");
    if (filterBtn) {
      bagFilter = filterBtn.dataset.bagFilter || "all";
      render();
      return;
    }

    const selectQuickBtn = event.target.closest?.("[data-select-quick-slot]");
    if (selectQuickBtn) {
      const idx = Math.floor(Number(selectQuickBtn.dataset.selectQuickSlot));
      if (idx >= 0 && idx <= 3) {
        selectedQuickSlot = idx;
        render();
      }
      return;
    }

    const npcBtn = event.target.closest?.("[data-select-npc]");
    if (npcBtn) {
      const id = npcBtn.dataset.selectNpc;
      if (getNpcMerchant(id)) {
        selectedNpcId = id;
        selectedShopItem = null;
        statusMessage = "";
        render();
      }
      return;
    }

    const unequipSkillBtn = event.target.closest?.("[data-unequip-slot]");
    if (unequipSkillBtn && !unequipSkillBtn.disabled && !busyLoadout) {
      const slotKey = unequipSkillBtn.dataset.unequipSlot;
      const scoped = getScopedSkillPanelData({
        avatarId: getActiveAvatarId(),
        account: viewState.account,
        skills: viewState.skills,
        characters: viewState.characters,
        loadouts: viewState.loadouts,
      });
      const nextLoadout = { ...scoped.loadout, [slotKey]: null };
      selectedSkillSlot = slotKey;
      await applySkillLoadoutMutation(
        nextLoadout,
        `Đã gỡ kỹ năng khỏi ô [${BATTLE_SLOT_LABELS[slotKey]}].`,
      );
      return;
    }

    const equipSkillBtn = event.target.closest?.("[data-equip-skill]");
    if (equipSkillBtn && !equipSkillBtn.disabled && !busyLoadout) {
      const skillId = equipSkillBtn.dataset.equipSkill;
      const def = getSkillDefinition(skillId);
      if (!def) return;
      const scoped = getScopedSkillPanelData({
        avatarId: getActiveAvatarId(),
        account: viewState.account,
        skills: viewState.skills,
        characters: viewState.characters,
        loadouts: viewState.loadouts,
      });
      const targetSlot = BATTLE_SLOT_KEYS.includes(selectedSkillSlot)
        ? selectedSkillSlot
        : "slot1";
      const nextLoadout = { ...scoped.loadout };
      for (const k of BATTLE_SLOT_KEYS) {
        if (nextLoadout[k] === def.id) {
          nextLoadout[k] = null;
        } else if (def.category === "rage" && k !== targetSlot) {
          const existingDef = getSkillDefinition(nextLoadout[k]);
          if (existingDef?.category === "rage") {
            nextLoadout[k] = null;
          }
        }
      }
      nextLoadout[targetSlot] = def.id;
      const nextEmpty = BATTLE_SLOT_KEYS.find((k) => !nextLoadout[k]);
      await applySkillLoadoutMutation(
        nextLoadout,
        `Đã trang bị ${def.name} vào ô [${BATTLE_SLOT_LABELS[targetSlot]}].`,
      );
      if (nextEmpty) {
        selectedSkillSlot = nextEmpty;
        if (!modal.hidden) render();
      }
      return;
    }

    const upgradeSkillBtn = event.target.closest?.("[data-upgrade-skill]");
    if (upgradeSkillBtn && !upgradeSkillBtn.disabled && !busySkillId) {
      const skillId = upgradeSkillBtn.dataset.upgradeSkill;
      const charMeta = resolveCharacterMeta(getActiveAvatarId());
      busySkillId = skillId;
      statusMessage = "";
      render();
      try {
        const res = await upgradeCharacterSkill({
          skillId,
          avatarId: charMeta.avatarId,
          characterLevel: charMeta.level,
          avatarUnlocked: charMeta.unlocked,
          sessionToken: viewState.sessionToken,
        });
        if (disposed) return;
        if (!res?.ok) {
          statusTone = "error";
          statusMessage = res?.message || "Chưa thể nâng cấp kỹ năng lúc này.";
        } else {
          notifyMutationSuccess(res, `✨ Đã nâng cấp lên Bậc ${res.skill?.skillLevel || ""}!`);
        }
      } finally {
        busySkillId = null;
        if (!disposed) render();
      }
      return;
    }

    const upgradeTalentBtn = event.target.closest?.("[data-upgrade-talent]");
    if (upgradeTalentBtn && !upgradeTalentBtn.disabled && !busyTalentId && !busyTalentReset) {
      const talentId = upgradeTalentBtn.dataset.upgradeTalent;
      const charMeta = resolveCharacterMeta(getActiveAvatarId());
      const def = getTalentDefinition(talentId);
      busyTalentId = talentId;
      statusMessage = "";
      render();
      try {
        const res = await upgradeCharacterTalent({
          avatarId: charMeta.avatarId,
          talentId,
          characterLevel: charMeta.level,
          avatarUnlocked: charMeta.unlocked,
          sessionToken: viewState.sessionToken,
        });
        if (disposed) return;
        if (!res?.ok) {
          statusTone = "error";
          statusMessage = res?.message || "Chưa thể cộng điểm thiên phú lúc này.";
        } else {
          notifyMutationSuccess(
            res,
            `🌟 Đã nâng ${def?.name || "Thiên phú"} lên Bậc ${res.nextRank || 1}/10${res.costCoins ? ` (-${res.costCoins} Xu)` : ""}!`,
          );
        }
      } finally {
        busyTalentId = null;
        if (!disposed) render();
      }
      return;
    }

    const resetTalentsBtn = event.target.closest?.("[data-reset-talents]");
    if (resetTalentsBtn && !resetTalentsBtn.disabled && !busyTalentReset && !busyTalentId) {
      if (viewState.inCombat) {
        statusTone = "error";
        statusMessage = "Đang trong giao tranh · Hãy ra vùng an toàn để reset điểm thiên phú.";
        render();
        return;
      }
      const charMeta = resolveCharacterMeta(getActiveAvatarId());
      busyTalentReset = true;
      statusMessage = "";
      render();
      try {
        const res = await resetCharacterTalents({
          avatarId: charMeta.avatarId,
          characterLevel: charMeta.level,
          sessionToken: viewState.sessionToken,
        });
        if (disposed) return;
        if (!res?.ok) {
          statusTone = "error";
          statusMessage = res?.message || "Chưa thể đặt lại điểm thiên phú lúc này.";
        } else {
          const remaining = Math.max(
            0,
            Number(
              res.talentSummary?.resetsRemainingToday ??
                Math.max(0, 5 - (res.talentResetState?.count || 0)),
            ),
          );
          notifyMutationSuccess(
            res,
            `🔄 Đã hoàn trả ${res.refundedPoints || 0} điểm Thiên Phú (còn ${remaining}/5 lượt hôm nay).`,
          );
        }
      } finally {
        busyTalentReset = false;
        if (!disposed) render();
      }
      return;
    }

    if (busy) return;
    pullState();
    const activeAvatarId = getActiveAvatarId();

    // Quick unequip all slots for the active character
    const quickUnequipBtn = event.target.closest?.("[data-quick-unequip-all]");
    if (quickUnequipBtn && !quickUnequipBtn.disabled) {
      const equippedGear = viewState.equippedGearByAvatar?.[activeAvatarId] || {};
      const filledSlots = GEAR_SLOTS.filter((slot) => Boolean(equippedGear?.[slot]));
      if (filledSlots.length === 0) return;
      busy = true;
      render();
      let lastOkRes = null;
      let removedCount = 0;
      let errMsg = "";
      try {
        for (const slot of filledSlots) {
          const res = await equipCharacterGear({
            avatarId: activeAvatarId,
            slot,
            itemId: null,
            sessionToken: viewState.sessionToken,
          });
          if (!res?.ok) {
            errMsg = res?.message || "Không thể tháo trang bị lúc này.";
            break;
          }
          lastOkRes = res;
          removedCount += 1;
        }
        if (lastOkRes) {
          notifyMutationSuccess(
            lastOkRes,
            `Đã gỡ nhanh ${removedCount} trang bị của ${resolveCharacterMeta(activeAvatarId).label}.`,
          );
        } else if (errMsg) {
          statusTone = "error";
          statusMessage = errMsg;
        }
      } finally {
        busy = false;
        if (!disposed) render();
      }
      return;
    }

    // Quick equip best gear for the active character
    const quickEquipBtn = event.target.closest?.("[data-quick-equip-best]");
    if (quickEquipBtn && !quickEquipBtn.disabled) {
      const charMeta = resolveCharacterMeta(activeAvatarId);
      const equippedGear = viewState.equippedGearByAvatar?.[charMeta.avatarId] || {};
      const plan = selectBestEquipmentPlan({
        avatarId: charMeta.avatarId,
        level: charMeta.level,
        skills: viewState.skills,
        inventory: viewState.inventory,
        equippedGear,
        gearEnhancements:
          viewState.gearEnhancementsByAvatar?.[charMeta.avatarId] || {},
      });
      if (plan.changes.length === 0) {
        statusTone = "info";
        statusMessage = `${charMeta.label} đã mặc bộ trang bị mạnh nhất hiện có.`;
        render();
        return;
      }
      busy = true;
      render();
      let lastOkRes = null;
      let equippedCount = 0;
      let errMsg = "";
      try {
        for (const step of plan.changes) {
          const res = await equipCharacterGear({
            avatarId: charMeta.avatarId,
            slot: step.slot,
            itemId: step.toItemId,
            characterLevel: charMeta.level,
            sessionToken: viewState.sessionToken,
          });
          if (!res?.ok) {
            errMsg = res?.message || "Không thể đổi nhanh trang bị.";
            break;
          }
          lastOkRes = res;
          equippedCount += 1;
        }
        if (lastOkRes) {
          notifyMutationSuccess(
            lastOkRes,
            `✨ Đã đổi nhanh ${equippedCount} trang bị mạnh nhất cho ${charMeta.label}!`,
          );
        } else if (errMsg) {
          statusTone = "error";
          statusMessage = errMsg;
        }
      } finally {
        busy = false;
        if (!disposed) render();
      }
      return;
    }

    // Unequip single gear slot
    const unequipBtn = event.target.closest?.("[data-unequip-gear]");
    if (unequipBtn && !unequipBtn.disabled) {
      const slot = unequipBtn.dataset.unequipGear;
      busy = true;
      render();
      try {
        const res = await equipCharacterGear({
          avatarId: activeAvatarId,
          slot,
          itemId: null,
          sessionToken: viewState.sessionToken,
        });
        if (!res?.ok) {
          statusTone = "error";
          statusMessage = res?.message || "Không thể tháo trang bị lúc này.";
        } else {
          notifyMutationSuccess(res, `Đã tháo trang bị ô ${GEAR_SLOT_LABELS[slot] || slot}.`);
        }
      } finally {
        busy = false;
        if (!disposed) render();
      }
      return;
    }

    // Enhance equipment (+1 .. +10 using duplicate copies)
    const enhanceBtn = event.target.closest?.("[data-enhance-gear]");
    if (enhanceBtn && !enhanceBtn.disabled) {
      const itemId = enhanceBtn.dataset.enhanceGear;
      const def = getItemDefinition(itemId);
      if (!def || def.category !== "equipment") return;
      busy = true;
      render();
      try {
        const res = await enhanceCharacterGear({
          avatarId: activeAvatarId,
          itemId: def.id,
          sessionToken: viewState.sessionToken,
        });
        if (!res?.ok) {
          statusTone = "error";
          statusMessage = res?.message || "Không thể cường hóa trang bị lúc này.";
        } else {
          notifyMutationSuccess(
            res,
            `⚒️ Đã cường hóa ${def.shortName || def.name} lên +${res.enhanceLevel} (tiêu hao ${res.consumedDuplicates} bản sao)!`,
          );
        }
      } finally {
        busy = false;
        if (!disposed) render();
      }
      return;
    }

    // Equip gear for the active character only
    const equipBtn = event.target.closest?.("[data-equip-gear], [data-equip-from-bag]");
    if (equipBtn && !equipBtn.disabled) {
      const itemId = equipBtn.dataset.equipGear || equipBtn.dataset.equipFromBag;
      const def = getItemDefinition(itemId);
      if (!def || def.category !== "equipment") return;
      const charMeta = resolveCharacterMeta(activeAvatarId);
      busy = true;
      render();
      try {
        const res = await equipCharacterGear({
          avatarId: charMeta.avatarId,
          slot: def.slot,
          itemId: def.id,
          characterLevel: charMeta.level,
          sessionToken: viewState.sessionToken,
        });
        if (!res?.ok) {
          statusTone = "error";
          statusMessage = res?.message || "Không thể trang bị vật phẩm này.";
        } else {
          if (equipBtn.dataset.equipFromBag) activeTab = "gear";
          notifyMutationSuccess(res, `✨ Đã mặc ${def.name} cho ${charMeta.label}!`);
        }
      } finally {
        busy = false;
        if (!disposed) render();
      }
      return;
    }

    // Bind quick slot
    const bindBtn = event.target.closest?.("[data-bind-quick-item]");
    if (bindBtn && !bindBtn.disabled) {
      const itemId = bindBtn.dataset.bindQuickItem;
      const def = getItemDefinition(itemId);
      if (!def || !isConsumableCharm(def)) return;
      const current = sanitizeQuickSlots(
        viewState.quickSlotsByAvatar?.[activeAvatarId] || DEFAULT_QUICK_SLOTS,
      );
      const next = [...current];
      for (let i = 0; i < 4; i++) {
        if (next[i] === def.id) next[i] = null;
      }
      next[selectedQuickSlot] = def.id;
      busy = true;
      render();
      try {
        const res = await updateAccountQuickSlots({
          avatarId: activeAvatarId,
          slots: next,
          sessionToken: viewState.sessionToken,
        });
        if (!res?.ok) {
          statusTone = "error";
          statusMessage = res?.message || "Không thể gắn vào thanh phím nhanh.";
        } else {
          notifyMutationSuccess(res, `⚡ Đã gắn ${def.shortName || def.name} vào phím [${selectedQuickSlot + 1}].`);
          selectedQuickSlot = (selectedQuickSlot + 1) % 4;
        }
      } finally {
        busy = false;
        if (!disposed) render();
      }
      return;
    }

    // Clear quick slot
    const clearQuickBtn = event.target.closest?.("[data-clear-quick-slot]");
    if (clearQuickBtn && !clearQuickBtn.disabled) {
      const idx = Math.floor(Number(clearQuickBtn.dataset.clearQuickSlot));
      if (idx < 0 || idx > 3) return;
      const current = sanitizeQuickSlots(
        viewState.quickSlotsByAvatar?.[activeAvatarId] || DEFAULT_QUICK_SLOTS,
      );
      const next = [...current];
      next[idx] = null;
      if (next.every((x) => !x)) {
        statusTone = "error";
        statusMessage = "Cần giữ ít nhất 1 ô trên thanh dùng nhanh.";
        render();
        return;
      }
      busy = true;
      render();
      try {
        const res = await updateAccountQuickSlots({
          avatarId: activeAvatarId,
          slots: next,
          sessionToken: viewState.sessionToken,
        });
        if (!res?.ok) {
          statusTone = "error";
          statusMessage = res?.message || "Không thể gỡ phím nhanh.";
        } else {
          selectedQuickSlot = idx;
          notifyMutationSuccess(res, `Đã gỡ vật phẩm khỏi phím [${idx + 1}].`);
        }
      } finally {
        busy = false;
        if (!disposed) render();
      }
      return;
    }

    // Use consumable directly from bag
    const useBagBtn = event.target.closest?.("[data-use-bag-item]");
    if (useBagBtn && !useBagBtn.disabled) {
      const itemId = useBagBtn.dataset.useBagItem;
      const ok = Boolean(onUseItem?.(itemId));
      if (ok) {
        statusTone = "success";
        statusMessage = `Đã kích hoạt ${getItemDefinition(itemId)?.name || "bùa"}!`;
        pullState();
      } else {
        statusTone = "error";
        statusMessage = "Chưa thể dùng vật phẩm lúc này (đang hồi hoặc HP đã đầy).";
      }
      render();
      return;
    }

    const openShopShortcut = event.target.closest?.("[data-open-shop-tab]");
    if (openShopShortcut) {
      activeTab = "shop";
      shopSubTab = "sell";
      selectedShopItem = selectedBagItemId
        ? { kind: "sell", itemId: selectedBagItemId }
        : null;
      statusMessage = "";
      render();
      return;
    }

    // Buy item at NPC (available directly inside Backpack -> NPC Shop)
    const buyBtn = event.target.closest?.("[data-buy-item]");
    if (buyBtn && !buyBtn.disabled) {
      const itemId = buyBtn.dataset.buyItem;
      const qty = Math.max(1, Math.floor(Number(buyBtn.dataset.buyQty) || 1));
      busy = true;
      render();
      try {
        const res = await buyShopItem({
          npcId: selectedNpcId,
          itemId,
          qty,
          avatarId: activeAvatarId,
          sessionToken: viewState.sessionToken,
        });
        if (!res?.ok) {
          statusTone = "error";
          statusMessage = res?.message || "Chưa thể mua vật phẩm lúc này.";
        } else {
          const def = getItemDefinition(itemId);
          notifyMutationSuccess(
            res,
            `🛒 Đã mua ×${res.qty || qty} ${def?.shortName || def?.name || itemId} (-${res.cost || 0} Xu).`,
          );
        }
      } finally {
        busy = false;
        if (!disposed) render();
      }
      return;
    }

    // Quick sell all loot
    const quickSellBtn = event.target.closest?.("[data-quick-sell-loot]");
    if (quickSellBtn && !quickSellBtn.disabled) {
      busy = true;
      render();
      try {
        const res = await sellShopItem({
          npcId: selectedNpcId,
          mode: "quick-sell-loot",
          avatarId: activeAvatarId,
          sessionToken: viewState.sessionToken,
        });
        if (!res?.ok) {
          statusTone = "error";
          statusMessage = res?.message || "Không có chiến lợi phẩm nào để bán.";
        } else {
          notifyMutationSuccess(
            res,
            `💰 Đã bán hết chiến lợi phẩm, nhận +${res.gainedCoins || 0} Xu!`,
          );
        }
      } finally {
        busy = false;
        if (!disposed) render();
      }
      return;
    }

    // Quick sell all spare equipment <= Epic (rarity order <= 4)
    const quickSellGearBtn = event.target.closest?.("[data-quick-sell-gear-epic]");
    if (quickSellGearBtn && !quickSellGearBtn.disabled) {
      busy = true;
      render();
      try {
        const res = await sellShopItem({
          npcId: selectedNpcId,
          mode: "quick-sell-gear-epic",
          avatarId: activeAvatarId,
          sessionToken: viewState.sessionToken,
        });
        if (!res?.ok) {
          statusTone = "error";
          statusMessage =
            res?.message || "Không có trang bị từ Sử thi trở về trước nào để bán.";
        } else {
          const soldCount = Array.isArray(res.soldItems)
            ? res.soldItems.reduce((sum, item) => sum + (Number(item?.qty) || 0), 0)
            : 0;
          notifyMutationSuccess(
            res,
            `♻️ Đã bán nhanh ${soldCount} trang bị ≤ Sử thi, nhận +${res.gainedCoins || 0} Xu!`,
          );
        }
      } finally {
        busy = false;
        if (!disposed) render();
      }
      return;
    }

    // Sell individual item
    const sellBtn = event.target.closest?.("[data-sell-item]");
    if (sellBtn && !sellBtn.disabled) {
      const itemId = sellBtn.dataset.sellItem;
      const qty = Math.max(1, Math.floor(Number(sellBtn.dataset.sellQty) || 1));
      busy = true;
      render();
      try {
        const res = await sellShopItem({
          npcId: selectedNpcId,
          itemId,
          qty,
          mode: "single",
          avatarId: activeAvatarId,
          sessionToken: viewState.sessionToken,
        });
        if (!res?.ok) {
          statusTone = "error";
          statusMessage = res?.message || "Không thể bán vật phẩm lúc này.";
        } else {
          const def = getItemDefinition(itemId);
          notifyMutationSuccess(
            res,
            `💰 Đã bán ×${qty} ${def?.shortName || def?.name || itemId}, nhận +${res.gainedCoins || 0} Xu.`,
          );
        }
      } finally {
        busy = false;
        if (!disposed) render();
      }
    }
  };

  const onKeyDown = (event) => {
    if (modal.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (
      !event.defaultPrevented &&
      Date.now() - lastOpenedAt >= 60 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !event.repeat &&
      !event.target?.closest?.('input,select,textarea,[contenteditable="true"]') &&
      (event.code === "KeyP" || event.key?.toLowerCase() === "p")
    ) {
      event.preventDefault();
      close();
    }
  };

  closeBtn?.addEventListener("click", close);
  modal.addEventListener("click", onModalClick);
  if (typeof window !== "undefined") {
    window.addEventListener("keydown", onKeyDown);
  }

  return {
    open,
    close,
    sync,
    isOpen: () => !modal.hidden,
    dispose() {
      disposed = true;
      closeBtn?.removeEventListener("click", close);
      modal.removeEventListener("click", onModalClick);
      if (typeof window !== "undefined") {
        window.removeEventListener("keydown", onKeyDown);
      }
      modal.remove();
    },
  };
}
