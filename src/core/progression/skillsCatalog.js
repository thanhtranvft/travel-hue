import { AVATAR_CATALOG, cleanAvatarId, DEFAULT_AVATAR_ID } from "../network/protocol.js";
import {
  asCombatSkill,
  buildExpandedClassSkillEntries,
  RANK_LEVEL_TABLES,
} from "./combatSkills.js";

export const SKILL_MIN_RANK = 1;
export const SKILL_MAX_RANK = 10;
export const SKILL_SLOTS = Object.freeze(["passive", "active1", "active2", "rage"]);
export const ACTIVE_SKILL_SLOTS = Object.freeze(["active1", "active2", "rage"]);
export const BATTLE_SLOT_KEYS = Object.freeze(["slot1", "slot2", "slot3", "slot4", "slot5"]);
export const BATTLE_SLOT_LABELS = Object.freeze({
  slot1: "Q",
  slot2: "E",
  slot3: "R",
  slot4: "F",
  slot5: "V",
});

export const SKILL_UPGRADE_COSTS = Object.freeze({
  core: Object.freeze({
    1: 80,
    2: 180,
    3: 320,
    4: 520,
    5: 800,
    6: 1200,
    7: 1750,
    8: 2500,
    9: 3500,
  }),
  mid: Object.freeze({
    1: 110,
    2: 240,
    3: 420,
    4: 680,
    5: 1050,
    6: 1580,
    7: 2300,
    8: 3300,
    9: 4600,
  }),
  high: Object.freeze({
    1: 145,
    2: 310,
    3: 540,
    4: 860,
    5: 1320,
    6: 1980,
    7: 2880,
    8: 4120,
    9: 5750,
  }),
  signature: Object.freeze({
    1: 165,
    2: 350,
    3: 600,
    4: 950,
    5: 1450,
    6: 2180,
    7: 3180,
    8: 4550,
    9: 6350,
  }),
});

export const UPGRADE_COSTS = SKILL_UPGRADE_COSTS.core;

export const RAGE_CONFIG = Object.freeze({
  max: 100,
  charmGains: Object.freeze({
    "10": 6,
    "20": 9,
    "30": 13,
    "100": 20,
  }),
  orbGains: Object.freeze({
    lotus: 6,
    lantern: 11,
    seal: 18,
  }),
  interactionGain: 12,
  activeCastGain: 8,
  partyBoxGain: 10,
  moveRatePerSec: 2.4,
  minMoveSpeed: 1.4,
});

export function clampSkillRank(rank) {
  const num = Math.floor(Number(rank) || SKILL_MIN_RANK);
  if (!Number.isFinite(num)) return SKILL_MIN_RANK;
  return Math.max(SKILL_MIN_RANK, Math.min(SKILL_MAX_RANK, num));
}

export function getSkillUpgradeTier(defOrId = null) {
  if (!defOrId) return "core";
  const def =
    typeof defOrId === "string" ? getSkillDefinition(defOrId) : defOrId;
  if (!def) return "core";
  if (def.slot === "passive" || def.slot === "rage" || def.slot === "rage2" || def.category === "rage") {
    return "signature";
  }
  const unlockLv = Number(def.unlockLevel) || 1;
  if (unlockLv >= 35) return "high";
  if (unlockLv >= 10) return "mid";
  return "core";
}

export function getSkillUpgradeCost(defOrId = null, currentRank = SKILL_MIN_RANK) {
  const rank = clampSkillRank(currentRank);
  if (rank >= SKILL_MAX_RANK) return null;
  const tier = getSkillUpgradeTier(defOrId);
  const table = SKILL_UPGRADE_COSTS[tier] || SKILL_UPGRADE_COSTS.core;
  return table[rank] ?? table[9] ?? 3500;
}

export function getNextUpgradeCost(currentRank = SKILL_MIN_RANK, defOrId = null) {
  return getSkillUpgradeCost(defOrId, currentRank);
}

export function getAvatarAccentColor(avatarId) {
  const cleaned = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
  const meta = AVATAR_CATALOG.find((a) => a.id === cleaned);
  return meta?.accent || "#f6d59b";
}

// Base Lv.1 IDs remain untouched to preserve all pre-Stage-9 account_skills rows.
const BASE_SKILL_ENTRIES = [
  { id: "boy-passive", avatarId: "boy", slot: "passive", keyLabel: "", fxType: "wind-stride" },
  { id: "boy-active1", avatarId: "boy", slot: "active1", keyLabel: "Q", fxType: "sprint-dash" },
  { id: "boy-active2", avatarId: "boy", slot: "active2", keyLabel: "E", fxType: "scarf-guard" },
  { id: "boy-rage", avatarId: "boy", slot: "rage", keyLabel: "R", fxType: "royal-crest" },

  { id: "girl-passive", avatarId: "girl", slot: "passive", keyLabel: "", fxType: "blossom-breeze" },
  { id: "girl-active1", avatarId: "girl", slot: "active1", keyLabel: "Q", fxType: "ribbon-evade" },
  { id: "girl-active2", avatarId: "girl", slot: "active2", keyLabel: "E", fxType: "petal-ring" },
  { id: "girl-rage", avatarId: "girl", slot: "rage", keyLabel: "R", fxType: "mai-blossom-storm" },

  { id: "dog-passive", avatarId: "dog", slot: "passive", keyLabel: "", fxType: "scent-trail" },
  { id: "dog-active1", avatarId: "dog", slot: "active1", keyLabel: "Q", fxType: "paw-dash" },
  { id: "dog-active2", avatarId: "dog", slot: "active2", keyLabel: "E", fxType: "sonic-bark" },
  { id: "dog-rage", avatarId: "dog", slot: "rage", keyLabel: "R", fxType: "golden-hound" },

  { id: "cat-passive", avatarId: "cat", slot: "passive", keyLabel: "", fxType: "feline-grace" },
  { id: "cat-active1", avatarId: "cat", slot: "active1", keyLabel: "Q", fxType: "cat-leap" },
  { id: "cat-active2", avatarId: "cat", slot: "active2", keyLabel: "E", fxType: "amber-reflex" },
  { id: "cat-rage", avatarId: "cat", slot: "rage", keyLabel: "R", fxType: "solar-cat" },

  { id: "aodai-passive", avatarId: "ao-dai-woman", slot: "passive", keyLabel: "", fxType: "silk-grace" },
  { id: "aodai-active1", avatarId: "ao-dai-woman", slot: "active1", keyLabel: "Q", fxType: "silk-glide" },
  { id: "aodai-active2", avatarId: "ao-dai-woman", slot: "active2", keyLabel: "E", fxType: "poem-shield" },
  { id: "aodai-rage", avatarId: "ao-dai-woman", slot: "rage", keyLabel: "R", fxType: "lotus-bloom" },

  { id: "cow-passive", avatarId: "cow", slot: "passive", keyLabel: "", fxType: "steady-hoof" },
  { id: "cow-active1", avatarId: "cow", slot: "active1", keyLabel: "Q", fxType: "horn-charge" },
  { id: "cow-active2", avatarId: "cow", slot: "active2", keyLabel: "E", fxType: "bronze-bell" },
  { id: "cow-rage", avatarId: "cow", slot: "rage", keyLabel: "R", fxType: "golden-bull" },

  { id: "buffalo-passive", avatarId: "buffalo", slot: "passive", keyLabel: "", fxType: "iron-hide" },
  { id: "buffalo-active1", avatarId: "buffalo", slot: "active1", keyLabel: "Q", fxType: "stampede-rush" },
  { id: "buffalo-active2", avatarId: "buffalo", slot: "active2", keyLabel: "E", fxType: "earth-stomp" },
  { id: "buffalo-rage", avatarId: "buffalo", slot: "rage", keyLabel: "R", fxType: "obsidian-titan" },

  { id: "scholar-passive", avatarId: "scholar", slot: "passive", keyLabel: "", fxType: "ink-wisdom" },
  { id: "scholar-active1", avatarId: "scholar", slot: "active1", keyLabel: "Q", fxType: "calligraphy-ink" },
  { id: "scholar-active2", avatarId: "scholar", slot: "active2", keyLabel: "E", fxType: "imperial-seal" },
  { id: "scholar-rage", avatarId: "scholar", slot: "rage", keyLabel: "R", fxType: "imperial-decree" },
];

const EXPANDED_SKILL_ENTRIES = buildExpandedClassSkillEntries();

const ALL_RAW_ENTRIES = [...BASE_SKILL_ENTRIES, ...EXPANDED_SKILL_ENTRIES];
ALL_RAW_ENTRIES.sort((a, b) => {
  if (a.avatarId !== b.avatarId) return 0;
  const order = {
    passive: 0,
    active1: 1,
    active2: 2,
    rage: 3,
    skill10: 4,
    skill15: 5,
    skill20: 6,
    skill30: 7,
    skill35: 8,
    skill40: 9,
    skill50: 10,
    rage2: 11,
  };
  return (order[a.slot] ?? 99) - (order[b.slot] ?? 99);
});

export const SKILL_DEFINITIONS = Object.freeze(
  ALL_RAW_ENTRIES.map((raw) => {
    const built = asCombatSkill(raw);
    return Object.freeze({
      ...built,
      upgradeCosts: UPGRADE_COSTS,
    });
  }),
);

const SKILLS_BY_ID = new Map(SKILL_DEFINITIONS.map((def) => [def.id, def]));
const SKILLS_BY_AVATAR = new Map();
for (const def of SKILL_DEFINITIONS) {
  let list = SKILLS_BY_AVATAR.get(def.avatarId);
  if (!list) {
    list = [];
    SKILLS_BY_AVATAR.set(def.avatarId, list);
  }
  list.push(def);
}

export function getSkillDefinition(skillId) {
  if (typeof skillId !== "string" || !skillId) return null;
  return SKILLS_BY_ID.get(skillId) || null;
}

export function getSkillsForAvatar(avatarId) {
  const cleaned = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
  return SKILLS_BY_AVATAR.get(cleaned) || SKILLS_BY_AVATAR.get(DEFAULT_AVATAR_ID) || [];
}

export function getSkillByAvatarAndSlot(avatarId, slotKey) {
  const list = getSkillsForAvatar(avatarId);
  return list.find((s) => s.slot === slotKey) || null;
}

export function getSkillRankFromList(skillsList, skillId) {
  if (!Array.isArray(skillsList) || !skillId) return SKILL_MIN_RANK;
  for (const item of skillsList) {
    if (!item || typeof item !== "object") continue;
    const id = item.skillId ?? item.skill_id;
    if (id === skillId) {
      return clampSkillRank(item.skillLevel ?? item.skill_level ?? SKILL_MIN_RANK);
    }
  }
  return SKILL_MIN_RANK;
}

export function getSkillUnlockLevel(defOrId) {
  const def = typeof defOrId === "string" ? getSkillDefinition(defOrId) : defOrId;
  return Math.max(1, Number(def?.unlockLevel) || 1);
}

export function getRequiredLevelForRank(defOrId, targetRank = SKILL_MIN_RANK) {
  const def = typeof defOrId === "string" ? getSkillDefinition(defOrId) : defOrId;
  if (!def) return 99;
  const safeRank = clampSkillRank(targetRank);
  const table =
    def.rankRequiredLevels ||
    RANK_LEVEL_TABLES[def.unlockLevel || 1] ||
    RANK_LEVEL_TABLES[1];
  return Math.max(1, Math.min(99, Number(table[safeRank - 1]) || 99));
}

export function isSkillUnlockedForCharacter(defOrId, characterLevel = 1, avatarUnlocked = true) {
  if (!avatarUnlocked) return false;
  const def = typeof defOrId === "string" ? getSkillDefinition(defOrId) : defOrId;
  if (!def) return false;
  const safeLevel = Math.max(1, Math.floor(Number(characterLevel) || 1));
  return safeLevel >= getSkillUnlockLevel(def);
}

export function canUpgradeSkill({
  def: defOrId,
  currentRank = SKILL_MIN_RANK,
  characterLevel = 1,
  avatarUnlocked = true,
  coins = 0,
} = {}) {
  const def = typeof defOrId === "string" ? getSkillDefinition(defOrId) : defOrId;
  if (!def) {
    return {
      ok: false,
      error: "UNKNOWN_SKILL",
      message: "Kỹ năng không tồn tại.",
    };
  }
  if (!avatarUnlocked) {
    return {
      ok: false,
      error: "AVATAR_LOCKED",
      message: "Cần mở khóa nhân vật này trước khi nâng cấp kỹ năng.",
      unlockLevel: def.unlockLevel,
      requiredLevel: def.unlockLevel,
    };
  }
  const safeLevel = Math.max(1, Math.floor(Number(characterLevel) || 1));
  if (safeLevel < def.unlockLevel) {
    return {
      ok: false,
      error: "SKILL_LOCKED",
      message: `Kỹ năng mở khóa ở Lv.${def.unlockLevel} (hiện tại Lv.${safeLevel}).`,
      unlockLevel: def.unlockLevel,
      requiredLevel: def.unlockLevel,
      characterLevel: safeLevel,
    };
  }
  const safeRank = clampSkillRank(currentRank);
  if (safeRank >= SKILL_MAX_RANK) {
    return {
      ok: false,
      error: "MAX_RANK",
      message: "Kỹ năng đã đạt bậc tối đa.",
      currentRank: safeRank,
    };
  }
  const nextRank = safeRank + 1;
  const requiredLevel = getRequiredLevelForRank(def, nextRank);
  if (safeLevel < requiredLevel) {
    return {
      ok: false,
      error: "LEVEL_LOCKED",
      message: `Cần ${def.avatarId} đạt Lv.${requiredLevel} để nâng bậc ${nextRank} (hiện tại Lv.${safeLevel}).`,
      currentRank: safeRank,
      nextRank,
      requiredLevel,
      characterLevel: safeLevel,
    };
  }
  const cost = getNextUpgradeCost(safeRank, def);
  const safeCoins = Math.max(0, Math.floor(Number(coins) || 0));
  if (safeCoins < cost) {
    return {
      ok: false,
      error: "INSUFFICIENT_COINS",
      message: `Thiếu ${cost - safeCoins} Xu để nâng bậc ${nextRank}.`,
      currentRank: safeRank,
      nextRank,
      cost,
      shortfall: cost - safeCoins,
      requiredLevel,
    };
  }
  return {
    ok: true,
    currentRank: safeRank,
    nextRank,
    cost,
    requiredLevel,
    characterLevel: safeLevel,
  };
}

export function getDefaultLoadoutForAvatar(avatarId) {
  const cleaned = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
  const active1 = getSkillByAvatarAndSlot(cleaned, "active1");
  const active2 = getSkillByAvatarAndSlot(cleaned, "active2");
  const rage1 = getSkillByAvatarAndSlot(cleaned, "rage");
  return {
    slot1: active1?.id || null,
    slot2: active2?.id || null,
    slot3: rage1?.id || null,
    slot4: null,
    slot5: null,
  };
}

export function sanitizeSkillLoadout(
  rawLoadout,
  { avatarId, characterLevel = 1, avatarUnlocked = true } = {},
) {
  const cleanedAvatarId = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
  if (!rawLoadout || typeof rawLoadout !== "object") {
    return avatarUnlocked
      ? getDefaultLoadoutForAvatar(cleanedAvatarId)
      : { slot1: null, slot2: null, slot3: null, slot4: null, slot5: null };
  }
  const safeLevel = Math.max(1, Math.floor(Number(characterLevel) || 1));
  const seen = new Set();
  let rageCount = 0;
  const out = {};
  for (const key of BATTLE_SLOT_KEYS) {
    const candidate = rawLoadout[key];
    if (typeof candidate !== "string" || !candidate.trim()) {
      out[key] = null;
      continue;
    }
    const def = getSkillDefinition(candidate.trim());
    if (
      !def ||
      !avatarUnlocked ||
      def.avatarId !== cleanedAvatarId ||
      def.category === "passive" ||
      safeLevel < def.unlockLevel ||
      seen.has(def.id) ||
      (def.category === "rage" && rageCount >= 1)
    ) {
      out[key] = null;
      continue;
    }
    seen.add(def.id);
    if (def.category === "rage") rageCount += 1;
    out[key] = def.id;
  }
  return out;
}

export function validateSkillLoadoutUpdate({
  loadout,
  avatarId,
  characterLevel = 1,
  avatarUnlocked = true,
} = {}) {
  const cleanedAvatarId = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
  if (!avatarUnlocked) {
    return {
      ok: false,
      error: "AVATAR_LOCKED",
      message: "Cần mở khóa nhân vật trước khi chỉnh bộ kỹ năng.",
    };
  }
  if (!loadout || typeof loadout !== "object" || Array.isArray(loadout)) {
    return {
      ok: false,
      error: "INVALID_LOADOUT",
      message: "Dữ liệu bộ kỹ năng không hợp lệ.",
    };
  }
  const safeLevel = Math.max(1, Math.floor(Number(characterLevel) || 1));
  const seen = new Set();
  let rageCount = 0;
  const normalized = {};

  for (const key of BATTLE_SLOT_KEYS) {
    const rawVal = loadout[key];
    if (rawVal == null || rawVal === "") {
      normalized[key] = null;
      continue;
    }
    if (typeof rawVal !== "string") {
      return {
        ok: false,
        error: "INVALID_SKILL_ID",
        slotKey: key,
        message: "Mã kỹ năng không hợp lệ.",
      };
    }
    const skillId = rawVal.trim();
    const def = getSkillDefinition(skillId);
    if (!def) {
      return {
        ok: false,
        error: "UNKNOWN_SKILL",
        slotKey: key,
        skillId,
        message: "Kỹ năng không tồn tại.",
      };
    }
    if (def.avatarId !== cleanedAvatarId) {
      return {
        ok: false,
        error: "WRONG_AVATAR",
        slotKey: key,
        skillId,
        message: "Không thể trang bị kỹ năng của nhân vật khác.",
      };
    }
    if (def.category === "passive") {
      return {
        ok: false,
        error: "PASSIVE_NOT_EQUIPPABLE",
        slotKey: key,
        skillId,
        message: "Nội tại luôn tự kích hoạt, không lắp vào ô chiến đấu.",
      };
    }
    if (safeLevel < def.unlockLevel) {
      return {
        ok: false,
        error: "SKILL_LOCKED",
        slotKey: key,
        skillId,
        requiredLevel: def.unlockLevel,
        message: `Cần Lv.${def.unlockLevel} để mở khóa ${def.name}.`,
      };
    }
    if (seen.has(def.id)) {
      return {
        ok: false,
        error: "DUPLICATE_SKILL",
        slotKey: key,
        skillId,
        message: "Không thể trang bị trùng một kỹ năng ở hai ô.",
      };
    }
    if (def.category === "rage") {
      if (rageCount >= 1) {
        return {
          ok: false,
          error: "MULTIPLE_RAGE_NOT_ALLOWED",
          slotKey: key,
          skillId,
          message: "Mỗi bộ kỹ năng chỉ được mang tối đa 1 tuyệt kỹ Nộ.",
        };
      }
      rageCount += 1;
    }
    seen.add(def.id);
    normalized[key] = def.id;
  }

  return { ok: true, loadout: normalized };
}

export function sanitizeAccountLoadouts(
  rawLoadouts,
  { characters = [], unlockedAvatars = [] } = {},
) {
  const charMap = new Map();
  if (Array.isArray(characters)) {
    for (const c of characters) {
      if (c && c.avatarId) {
        charMap.set(cleanAvatarId(c.avatarId), Math.max(1, Math.floor(Number(c.level) || 1)));
      }
    }
  }
  const unlockedSet = new Set(
    Array.isArray(unlockedAvatars) ? unlockedAvatars.map((id) => cleanAvatarId(id)) : [],
  );
  const source = rawLoadouts && typeof rawLoadouts === "object" ? rawLoadouts : {};
  const result = {};
  for (const avatarMeta of AVATAR_CATALOG) {
    const avatarId = avatarMeta.id;
    const isUnlocked =
      unlockedSet.size === 0 ? charMap.has(avatarId) || avatarId === "boy" : unlockedSet.has(avatarId);
    const charLevel = charMap.get(avatarId) || 1;
    const rawForAvatar = source[avatarId];
    if (rawForAvatar || isUnlocked) {
      result[avatarId] = sanitizeSkillLoadout(rawForAvatar, {
        avatarId,
        characterLevel: charLevel,
        avatarUnlocked: isUnlocked,
      });
    }
  }
  return result;
}

export function resolveSkillSlotAlias(slotInput) {
  if (typeof slotInput !== "string") return null;
  const trimmed = slotInput.trim();
  if (BATTLE_SLOT_KEYS.includes(trimmed)) return trimmed;
  if (trimmed === "active1") return "slot1";
  if (trimmed === "active2") return "slot2";
  if (trimmed === "rage") return "rage";
  return null;
}

export function resolveEquippedSkillId(
  loadout,
  avatarId,
  slotInput,
  { characterLevel = 1, avatarUnlocked = true } = {},
) {
  const cleanedAvatarId = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
  const sanitized = sanitizeSkillLoadout(loadout, {
    avatarId: cleanedAvatarId,
    characterLevel,
    avatarUnlocked,
  });
  const alias = resolveSkillSlotAlias(slotInput);
  if (!alias) return { slotKey: null, skillId: null, def: null };
  if (alias === "rage") {
    for (const key of BATTLE_SLOT_KEYS) {
      const id = sanitized[key];
      const def = getSkillDefinition(id);
      if (def?.category === "rage") {
        return { slotKey: key, skillId: id, def };
      }
    }
    return { slotKey: "slot3", skillId: null, def: null };
  }
  const skillId = sanitized[alias] || null;
  return {
    slotKey: alias,
    skillId,
    def: getSkillDefinition(skillId),
  };
}

export function getSkillLevelMilestonesForLevel(avatarId, prevLevel = 1, nextLevel = 1) {
  const prev = Math.max(1, Math.floor(Number(prevLevel) || 1));
  const next = Math.max(prev, Math.floor(Number(nextLevel) || prev));
  if (next <= prev) {
    return { newlyUnlockedSkills: [], newlyEligibleRanks: [] };
  }
  const list = getSkillsForAvatar(avatarId);
  const newlyUnlockedSkills = [];
  const newlyEligibleRanks = [];
  for (const def of list) {
    if (def.unlockLevel > prev && def.unlockLevel <= next) {
      newlyUnlockedSkills.push({
        skillId: def.id,
        name: def.name,
        unlockLevel: def.unlockLevel,
        category: def.category,
      });
    }
    for (let rank = 2; rank <= SKILL_MAX_RANK; rank++) {
      const reqLv = getRequiredLevelForRank(def, rank);
      if (reqLv > prev && reqLv <= next) {
        newlyEligibleRanks.push({
          skillId: def.id,
          name: def.name,
          rank,
          requiredLevel: reqLv,
        });
      }
    }
  }
  return { newlyUnlockedSkills, newlyEligibleRanks };
}

export function getSkillRankStats(defOrId, rank = SKILL_MIN_RANK, modeId = "free-roam") {
  const def = typeof defOrId === "string" ? getSkillDefinition(defOrId) : defOrId;
  if (!def || typeof def.buildStats !== "function") return null;
  const safeRank = clampSkillRank(rank);
  const raw = { ...def.buildStats(safeRank) };

  if (modeId === "tag-chase") {
    if (Number.isFinite(raw.shieldHits)) {
      raw.shieldHits = 1;
    }
    if (Number.isFinite(raw.dashMeters)) {
      raw.dashMeters = Math.min(6.2, raw.dashMeters);
    }
  }

  return raw;
}

export function computeEffectiveCooldownMs(baseCooldownMs, passiveStats = {}) {
  const base = Math.max(2000, Number(baseCooldownMs) || 9000);
  const pct = Math.max(0, Math.min(38, Number(passiveStats?.cooldownReducePct) || 0));
  return Math.max(2000, Math.round(base * (1 - pct / 100)));
}

export function formatSkillEffectSummary(def, rank = SKILL_MIN_RANK, modeId = "free-roam") {
  const stats = getSkillRankStats(def, rank, modeId);
  if (!stats) return "";
  const parts = [];
  if (stats.dashMeters) parts.push(`Lướt ${stats.dashMeters.toFixed(1)}m`);
  if (stats.damageMultiplier) {
    parts.push(`${Math.round(stats.damageMultiplier * 100)}% ATK sát thương`);
  }
  if (stats.range) {
    const arcLabel = stats.arc >= 360 ? "360°" : `${stats.arc || 90}°`;
    parts.push(`Tầm ${stats.range}m (${arcLabel})`);
  }
  if (stats.armorPiercePct) parts.push(`Xuyên ${Math.round(stats.armorPiercePct)}% giáp`);
  if (stats.atkPct) parts.push(`+${Math.round(stats.atkPct)}% công`);
  if (stats.defPct) parts.push(`+${Math.round(stats.defPct)}% giáp`);
  if (stats.hpPct) parts.push(`+${Math.round(stats.hpPct)}% HP tối đa`);
  if (stats.skillPowerPct) parts.push(`+${Math.round(stats.skillPowerPct)}% sức mạnh kỹ năng`);
  if (stats.critRatePct) parts.push(`+${Math.round(stats.critRatePct * 10) / 10}% chí mạng`);
  if (stats.critDmgPct) parts.push(`+${Math.round(stats.critDmgPct)}% sát thương chí mạng`);
  if (stats.shieldHits) parts.push(`Khiên ${stats.shieldHits} hit`);
  if (stats.healPct) parts.push(`Hồi ${Math.round(stats.healPct * 10) / 10}% HP`);
  if (stats.cleanseSelfAndAllies) parts.push("Giải khống chế bản thân & đồng đội");
  else if (stats.cleanseAll) parts.push("Giải toàn bộ khống chế");
  else if (stats.cleanseHalf) parts.push("Giảm 50% choáng/chậm");
  if (stats.stunImmune) parts.push("Miễn choáng");
  if (stats.slowImmune) parts.push("Miễn làm chậm");
  if (stats.enemySlowMs) parts.push(`Làm chậm ${(stats.enemySlowMs / 1000).toFixed(1)}s`);
  if (stats.knockback) parts.push(`Đẩy lùi ${stats.knockback.toFixed(1)}m`);
  if (stats.allySpeedPct) parts.push(`Đồng đội +${Math.round(stats.allySpeedPct)}% tốc`);
  if (stats.allyHealPct) parts.push(`Đồng đội hồi ${Math.round(stats.allyHealPct)}% HP`);
  if (stats.cooldownReducePct) parts.push(`-${Math.round(stats.cooldownReducePct)}% hồi chiêu`);
  if (stats.durationMs) parts.push(`Duy trì ${(stats.durationMs / 1000).toFixed(1)}s`);
  if (stats.cooldownMs) parts.push(`Hồi ${(stats.cooldownMs / 1000).toFixed(1)}s`);
  return parts.join(" · ");
}
