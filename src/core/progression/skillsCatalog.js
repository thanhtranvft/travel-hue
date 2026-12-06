import { AVATAR_CATALOG, cleanAvatarId, DEFAULT_AVATAR_ID } from "../network/protocol.js";
import {asCombatSkill} from './combatSkills.js';

export const SKILL_MIN_RANK = 1;
export const SKILL_MAX_RANK = 5;
export const SKILL_SLOTS = Object.freeze(["passive", "active1", "active2", "rage"]);
export const ACTIVE_SKILL_SLOTS = Object.freeze(["active1", "active2", "rage"]);

export const UPGRADE_COSTS = Object.freeze({
  1: 30,
  2: 65,
  3: 115,
  4: 185,
});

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

export function getNextUpgradeCost(currentRank = SKILL_MIN_RANK) {
  const rank = clampSkillRank(currentRank);
  if (rank >= SKILL_MAX_RANK) return null;
  return UPGRADE_COSTS[rank] ?? 185;
}

export function getAvatarAccentColor(avatarId) {
  const cleaned = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
  const meta = AVATAR_CATALOG.find((a) => a.id === cleaned);
  return meta?.accent || "#f6d59b";
}


// Stable IDs preserve purchased ranks; combat behavior lives in combatSkills.js.
export const SKILL_DEFINITIONS = Object.freeze([
  {
    "id": "boy-passive",
    "avatarId": "boy",
    "slot": "passive",
    "keyLabel": "",
    "fxType": "wind-stride"
  },
  {
    "id": "boy-active1",
    "avatarId": "boy",
    "slot": "active1",
    "keyLabel": "Q",
    "fxType": "sprint-dash"
  },
  {
    "id": "boy-active2",
    "avatarId": "boy",
    "slot": "active2",
    "keyLabel": "E",
    "fxType": "scarf-guard"
  },
  {
    "id": "boy-rage",
    "avatarId": "boy",
    "slot": "rage",
    "keyLabel": "R",
    "fxType": "royal-crest"
  },
  {
    "id": "girl-passive",
    "avatarId": "girl",
    "slot": "passive",
    "keyLabel": "",
    "fxType": "blossom-breeze"
  },
  {
    "id": "girl-active1",
    "avatarId": "girl",
    "slot": "active1",
    "keyLabel": "Q",
    "fxType": "ribbon-evade"
  },
  {
    "id": "girl-active2",
    "avatarId": "girl",
    "slot": "active2",
    "keyLabel": "E",
    "fxType": "petal-ring"
  },
  {
    "id": "girl-rage",
    "avatarId": "girl",
    "slot": "rage",
    "keyLabel": "R",
    "fxType": "mai-blossom-storm"
  },
  {
    "id": "dog-passive",
    "avatarId": "dog",
    "slot": "passive",
    "keyLabel": "",
    "fxType": "scent-trail"
  },
  {
    "id": "dog-active1",
    "avatarId": "dog",
    "slot": "active1",
    "keyLabel": "Q",
    "fxType": "paw-dash"
  },
  {
    "id": "dog-active2",
    "avatarId": "dog",
    "slot": "active2",
    "keyLabel": "E",
    "fxType": "sonic-bark"
  },
  {
    "id": "dog-rage",
    "avatarId": "dog",
    "slot": "rage",
    "keyLabel": "R",
    "fxType": "golden-hound"
  },
  {
    "id": "cat-passive",
    "avatarId": "cat",
    "slot": "passive",
    "keyLabel": "",
    "fxType": "feline-grace"
  },
  {
    "id": "cat-active1",
    "avatarId": "cat",
    "slot": "active1",
    "keyLabel": "Q",
    "fxType": "cat-leap"
  },
  {
    "id": "cat-active2",
    "avatarId": "cat",
    "slot": "active2",
    "keyLabel": "E",
    "fxType": "amber-reflex"
  },
  {
    "id": "cat-rage",
    "avatarId": "cat",
    "slot": "rage",
    "keyLabel": "R",
    "fxType": "solar-cat"
  },
  {
    "id": "aodai-passive",
    "avatarId": "ao-dai-woman",
    "slot": "passive",
    "keyLabel": "",
    "fxType": "silk-grace"
  },
  {
    "id": "aodai-active1",
    "avatarId": "ao-dai-woman",
    "slot": "active1",
    "keyLabel": "Q",
    "fxType": "silk-glide"
  },
  {
    "id": "aodai-active2",
    "avatarId": "ao-dai-woman",
    "slot": "active2",
    "keyLabel": "E",
    "fxType": "poem-shield"
  },
  {
    "id": "aodai-rage",
    "avatarId": "ao-dai-woman",
    "slot": "rage",
    "keyLabel": "R",
    "fxType": "lotus-bloom"
  },
  {
    "id": "cow-passive",
    "avatarId": "cow",
    "slot": "passive",
    "keyLabel": "",
    "fxType": "steady-hoof"
  },
  {
    "id": "cow-active1",
    "avatarId": "cow",
    "slot": "active1",
    "keyLabel": "Q",
    "fxType": "horn-charge"
  },
  {
    "id": "cow-active2",
    "avatarId": "cow",
    "slot": "active2",
    "keyLabel": "E",
    "fxType": "bronze-bell"
  },
  {
    "id": "cow-rage",
    "avatarId": "cow",
    "slot": "rage",
    "keyLabel": "R",
    "fxType": "golden-bull"
  },
  {
    "id": "buffalo-passive",
    "avatarId": "buffalo",
    "slot": "passive",
    "keyLabel": "",
    "fxType": "iron-hide"
  },
  {
    "id": "buffalo-active1",
    "avatarId": "buffalo",
    "slot": "active1",
    "keyLabel": "Q",
    "fxType": "stampede-rush"
  },
  {
    "id": "buffalo-active2",
    "avatarId": "buffalo",
    "slot": "active2",
    "keyLabel": "E",
    "fxType": "earth-stomp"
  },
  {
    "id": "buffalo-rage",
    "avatarId": "buffalo",
    "slot": "rage",
    "keyLabel": "R",
    "fxType": "obsidian-titan"
  },
  {
    "id": "scholar-passive",
    "avatarId": "scholar",
    "slot": "passive",
    "keyLabel": "",
    "fxType": "ink-wisdom"
  },
  {
    "id": "scholar-active1",
    "avatarId": "scholar",
    "slot": "active1",
    "keyLabel": "Q",
    "fxType": "calligraphy-ink"
  },
  {
    "id": "scholar-active2",
    "avatarId": "scholar",
    "slot": "active2",
    "keyLabel": "E",
    "fxType": "imperial-seal"
  },
  {
    "id": "scholar-rage",
    "avatarId": "scholar",
    "slot": "rage",
    "keyLabel": "R",
    "fxType": "imperial-decree"
  }
].map(asCombatSkill));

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

export function getSkillRankStats(defOrId, rank = SKILL_MIN_RANK, modeId = "free-roam") {
  const def = typeof defOrId === "string" ? getSkillDefinition(defOrId) : defOrId;
  if (!def || typeof def.buildStats !== "function") return null;
  const safeRank = clampSkillRank(rank);
  const raw = { ...def.buildStats(safeRank) };

  if (modeId === "tag-chase") {
    if (Number.isFinite(raw.speedPct)) {
      raw.speedPct = Math.min(26, raw.speedPct);
    }
    if (Number.isFinite(raw.speedBonusPct)) {
      raw.speedBonusPct = Math.min(9, raw.speedBonusPct);
    }
    if (Number.isFinite(raw.pickupBonus)) {
      raw.pickupBonus = Math.min(2.4, raw.pickupBonus);
    }
    if (Number.isFinite(raw.magnetRadius)) {
      raw.magnetRadius = Math.min(3.0, raw.magnetRadius);
    }
    if (Number.isFinite(raw.autoCollectRadius)) {
      raw.autoCollectRadius = Math.min(3.5, raw.autoCollectRadius);
    }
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
  const base = Math.max(2500, Number(baseCooldownMs) || 9000);
  const pct = Math.max(0, Math.min(28, Number(passiveStats?.cooldownReducePct) || 0));
  return Math.max(2500, Math.round(base * (1 - pct / 100)));
}

export function formatSkillEffectSummary(def, rank = SKILL_MIN_RANK, modeId = "free-roam") {
  const stats = getSkillRankStats(def, rank, modeId);
  if (!stats) return "";
  const parts = [];
  if(stats.damageMultiplier)parts.push(`${Math.round(stats.damageMultiplier*100)}% ATK sát thương`);
  if(stats.range)parts.push(`Tầm ${stats.range}m`);
  if(stats.armorPiercePct)parts.push(`Xuyên ${stats.armorPiercePct}% giáp`);
  if(stats.atkPct)parts.push(`+${stats.atkPct}% công`);
  if(stats.defPct)parts.push(`+${stats.defPct}% giáp`);
  if(stats.hpPct)parts.push(`+${stats.hpPct}% HP tối đa`);
  if(stats.skillPowerPct)parts.push(`+${stats.skillPowerPct}% sức mạnh kỹ năng`);
  if(stats.critRatePct)parts.push(`+${stats.critRatePct}% chí mạng`);
  if(stats.critDmgPct)parts.push(`+${stats.critDmgPct}% sát thương chí mạng`);
  if(stats.healPct)parts.push(`Hồi ${stats.healPct}% HP`);
  if (stats.speedPct) parts.push(`+${Math.round(stats.speedPct)}% tốc`);
  if (stats.speedBonusPct) parts.push(`+${Math.round(stats.speedBonusPct)}% tốc bền`);
  if (stats.dashMeters) parts.push(`Lướt ${stats.dashMeters.toFixed(1)}m`);
  if (stats.shieldHits) parts.push(`Khiên ${stats.shieldHits} hit`);
  if (stats.cleanseAll || stats.cleanseSelfAndAllies) parts.push("Giải toàn bộ khống chế");
  else if (stats.cleanseHalf) parts.push("Giảm 50% choáng/chậm");
  if (stats.trafficImmune) parts.push("Kháng va xe");
  if (stats.stunImmune) parts.push("Miễn choáng");
  if (stats.pickupBonus || stats.magnetRadius) {
    const val = (stats.pickupBonus || 0) + (stats.magnetRadius || 0);
    parts.push(`+${val.toFixed(1)}m tầm hút`);
  }
  if (stats.allySpeedPct) parts.push(`Đồng đội +${Math.round(stats.allySpeedPct)}% tốc`);
  if (stats.enemySlowMs) parts.push(`Làm chậm ${(stats.enemySlowMs / 1000).toFixed(1)}s`);
  if (stats.expBonusPct) parts.push(`+${Math.round(stats.expBonusPct)}% EXP`);
  if (stats.coinBonusPct || stats.landmarkCoinPct) {
    parts.push(`+${Math.round(stats.coinBonusPct || stats.landmarkCoinPct)}% Xu`);
  }
  if (stats.charmBonusPct) parts.push(`+${Math.round(stats.charmBonusPct)}% hạn bùa`);
  if (stats.cooldownReducePct) parts.push(`-${Math.round(stats.cooldownReducePct)}% hồi chiêu`);
  if (stats.moveRagePct) parts.push(`+${Math.round(stats.moveRagePct)}% tích Nộ`);
  if (stats.durationMs) parts.push(`Duy trì ${(stats.durationMs / 1000).toFixed(1)}s`);
  if (stats.cooldownMs) parts.push(`Hồi ${(stats.cooldownMs / 1000).toFixed(1)}s`);
  return parts.join(" · ");
}
