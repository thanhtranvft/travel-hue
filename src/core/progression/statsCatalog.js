import { AVATAR_CATALOG, cleanAvatarId, DEFAULT_AVATAR_ID } from "../network/protocol.js";
import { getSkillByAvatarAndSlot, getSkillRankFromList, getSkillRankStats } from "./skillsCatalog.js";
import { aggregateEquipmentModifiers } from "./itemsCatalog.js";
import { aggregateTalentModifiers, TALENT_UNLOCK_LEVEL } from "./talentsCatalog.js";

export const HP_RULES = Object.freeze({
  regenDelayMs: 4500,
  regenRatePerSecPct: 0.06,
  pveStunMs: 5000,
  pvpTimeoutMs: 120000,
});

export const PVP_WAGER_OPTIONS = Object.freeze([0, 20, 50, 100]);

export const PVP_RULES = Object.freeze({
  challengeRangeM: 12,
  respondRangeM: 15,
  arenaRadiusM: 17,
  inviteTimeoutMs: 15000,
  countdownMs: 3000,
  matchDurationMs: 90000,
  ringOutGraceMs: 5000,
  baseLevel: 20,
});

export const TRAFFIC_COLLISION_DAMAGE_PCT = Object.freeze({
  truck: 0.5,
  car: 0.5,
  scooter: 0.25,
  bicycle: 0.12,
  pedestrian: 0.05,
});

export function normalizeTrafficActorType(actorType) {
  switch (String(actorType || "").toLowerCase()) {
    case "truck":
      return "truck";
    case "car":
      return "car";
    case "scooter":
    case "motorbike":
    case "police":
      return "scooter";
    case "bicycle":
    case "bike":
      return "bicycle";
    case "player":
      return "player";
    default:
      return "pedestrian";
  }
}

export function getTrafficCollisionDamage(maxHp = 150, actorType = "pedestrian") {
  const safeType = normalizeTrafficActorType(actorType);
  if (safeType === "player") return 0;
  const pct =
    TRAFFIC_COLLISION_DAMAGE_PCT[safeType] ??
    TRAFFIC_COLLISION_DAMAGE_PCT.pedestrian;
  const safeMaxHp = Math.max(50, Math.round(Number(maxHp) || 150));
  return Math.max(1, Math.round(safeMaxHp * pct));
}

export const CLASS_ARCHETYPES = Object.freeze({
  heavy: Object.freeze({
    id: "heavy",
    label: "Đấu sĩ Hạng nặng",
    badge: "Sức mạnh",
    summary: "Máu tối đa và công vật lý cực cao, chịu đòn bằng lượng HP khổng lồ nhưng giáp và tốc độ xoay trở thấp.",
    avatars: Object.freeze(["buffalo", "cow"]),
  }),
  vanguard: Object.freeze({
    id: "vanguard",
    label: "Tiên phong Phòng thủ",
    badge: "Phòng thủ",
    summary: "Giáp và HP tăng vững vàng, tấn công và nhanh nhẹn cân đối — trụ giao tranh bền bỉ trước quái và Boss.",
    avatars: Object.freeze(["boy"]),
  }),
  agile: Object.freeze({
    id: "agile",
    label: "Sát thủ Chí mạng",
    badge: "Nhanh nhẹn",
    summary: "Nhanh nhẹn, tỉ lệ chí mạng và sát thương chí mạng vượt trội; đánh liên hoàn nhanh nhưng giáp mỏng, cần né chuẩn.",
    avatars: Object.freeze(["cat", "dog"]),
  }),
  tactician: Object.freeze({
    id: "tactician",
    label: "Chiến thuật Kỹ năng",
    badge: "Kỹ năng",
    summary: "Cân đối công thủ và bùng nổ sát thương kỹ năng, cường hóa khả năng khống chế và hỗ trợ đồng đội.",
    avatars: Object.freeze(["girl"]),
  }),
  mage: Object.freeze({
    id: "mage",
    label: "Pháp sư Cổ Tự",
    badge: "Pháp sư",
    summary: "Đánh xa với sức mạnh phép thuật và kỹ năng cực cao, hồi chiêu nhanh; bù lại máu, phòng thủ và nhanh nhẹn rất thấp.",
    avatars: Object.freeze(["scholar"]),
  }),
  archer: Object.freeze({
    id: "archer",
    label: "Cung thủ Cố Đô",
    badge: "Cung thủ",
    summary: "Đánh xa linh hoạt với sức mạnh vừa phải, máu và thủ thấp nhưng nhanh nhẹn cao cùng tỉ lệ và sát thương chí mạng vượt trội.",
    avatars: Object.freeze(["ao-dai-woman"]),
  }),
});

export const AVATAR_STAT_PROFILES = Object.freeze({
  buffalo: Object.freeze({
    classId: "heavy",
    base: Object.freeze({ hp: 220, atk: 27, def: 13, agi: 11, critRate: 5, critDmg: 150, skillPowerPct: 0 }),
    growth: Object.freeze({ hp: 33, atk: 5.2, def: 1.7, agi: 0.7, critRate: 0.22, critDmg: 1.4, skillPowerPct: 0.4 }),
  }),
  cow: Object.freeze({
    classId: "heavy",
    base: Object.freeze({ hp: 202, atk: 25, def: 15, agi: 12, critRate: 6, critDmg: 150, skillPowerPct: 0 }),
    growth: Object.freeze({ hp: 30, atk: 4.9, def: 2.0, agi: 0.8, critRate: 0.25, critDmg: 1.5, skillPowerPct: 0.4 }),
  }),
  boy: Object.freeze({
    classId: "vanguard",
    base: Object.freeze({ hp: 164, atk: 20, def: 22, agi: 16, critRate: 8, critDmg: 155, skillPowerPct: 3 }),
    growth: Object.freeze({ hp: 23, atk: 3.6, def: 4.1, agi: 1.4, critRate: 0.38, critDmg: 1.6, skillPowerPct: 0.7 }),
  }),
  "ao-dai-woman": Object.freeze({
    classId: "archer",
    base: Object.freeze({ hp: 126, atk: 19, def: 9, agi: 25, critRate: 17, critDmg: 172, skillPowerPct: 6 }),
    growth: Object.freeze({ hp: 17.0, atk: 3.55, def: 1.1, agi: 3.2, critRate: 0.7, critDmg: 2.1, skillPowerPct: 0.85 }),
  }),
  cat: Object.freeze({
    classId: "agile",
    base: Object.freeze({ hp: 130, atk: 21, def: 10, agi: 28, critRate: 18, critDmg: 170, skillPowerPct: 2 }),
    growth: Object.freeze({ hp: 16.5, atk: 3.9, def: 1.2, agi: 3.4, critRate: 0.72, critDmg: 2.05, skillPowerPct: 0.6 }),
  }),
  dog: Object.freeze({
    classId: "agile",
    base: Object.freeze({ hp: 140, atk: 20, def: 12, agi: 25, critRate: 15, critDmg: 165, skillPowerPct: 2 }),
    growth: Object.freeze({ hp: 18.0, atk: 3.8, def: 1.5, agi: 3.0, critRate: 0.62, critDmg: 1.9, skillPowerPct: 0.6 }),
  }),
  girl: Object.freeze({
    classId: "tactician",
    base: Object.freeze({ hp: 146, atk: 21, def: 15, agi: 20, critRate: 11, critDmg: 162, skillPowerPct: 12 }),
    growth: Object.freeze({ hp: 19.5, atk: 3.9, def: 2.3, agi: 2.0, critRate: 0.55, critDmg: 1.85, skillPowerPct: 1.45 }),
  }),
  scholar: Object.freeze({
    classId: "mage",
    base: Object.freeze({ hp: 114, atk: 28, def: 6, agi: 7, critRate: 7, critDmg: 148, skillPowerPct: 18 }),
    growth: Object.freeze({ hp: 15.8, atk: 5.1, def: 0.8, agi: 0.45, critRate: 0.25, critDmg: 1.55, skillPowerPct: 1.8 }),
  }),
});

export function getAvatarStatProfile(avatarId = DEFAULT_AVATAR_ID) {
  const cleaned = cleanAvatarId(avatarId);
  return AVATAR_STAT_PROFILES[cleaned] || AVATAR_STAT_PROFILES.boy;
}

export function getClassArchetypeForAvatar(avatarId = DEFAULT_AVATAR_ID) {
  const profile = getAvatarStatProfile(avatarId);
  return CLASS_ARCHETYPES[profile.classId] || CLASS_ARCHETYPES.vanguard;
}

export function computeDamageReductionRatio(def = 0) {
  const safeDef = Math.max(0, Number(def) || 0);
  return 100 / (100 + safeDef);
}

export function computeCharacterStats({
  avatarId = DEFAULT_AVATAR_ID,
  level = 1,
  skills = [],
  equippedGear = null,
  gearEnhancements = null,
  talents = null,
  activeBuffs = null,
} = {}) {
  const cleaned = cleanAvatarId(avatarId);
  const profile = getAvatarStatProfile(cleaned);
  const archetype = CLASS_ARCHETYPES[profile.classId] || CLASS_ARCHETYPES.vanguard;
  const safeLevel = Math.max(1, Math.min(99, Math.floor(Number(level) || 1)));
  const lvOffset = safeLevel - 1;

  // RPG encounters need room to react to critical hits, at low and high levels.
  // Preserve class HP differences while outpacing stacked late-game damage bonuses.
  let maxHp = 4 * (profile.base.hp + profile.growth.hp * lvOffset) + lvOffset ** 2;
  let atk = profile.base.atk + profile.growth.atk * lvOffset;
  let def = profile.base.def + profile.growth.def * lvOffset;
  let agi = profile.base.agi + profile.growth.agi * lvOffset;
  let critRate = profile.base.critRate + profile.growth.critRate * lvOffset;
  let critDmg = profile.base.critDmg + profile.growth.critDmg * lvOffset;
  let skillPowerPct = profile.base.skillPowerPct + profile.growth.skillPowerPct * lvOffset;

  // Apply subtle class-thematic bonuses from passive skill rank (keeps class hierarchy clear)
  const passiveDef = getSkillByAvatarAndSlot(cleaned, "passive");
  if (passiveDef) {
    const rank = getSkillRankFromList(skills, passiveDef.id);
    const passiveStats = getSkillRankStats(passiveDef, rank, "free-roam") || {};
    const rankSteps = Math.max(0, rank - 1);
    maxHp *= 1 + (passiveStats.hpPct || 0) / 100;
    atk *= 1 + (passiveStats.atkPct || 0) / 100;
    def *= 1 + (passiveStats.defPct || 0) / 100;
    critRate += passiveStats.critRatePct || 0;
    critDmg += passiveStats.critDmgPct || 0;
    skillPowerPct += passiveStats.skillPowerPct || 0;
    if (profile.classId === "heavy") {
      maxHp += rankSteps * 18;
      atk += rankSteps * 2;
    } else if (profile.classId === "vanguard") {
      def += rankSteps * 3;
      maxHp += rankSteps * 12;
    } else if (profile.classId === "agile") {
      agi += rankSteps * 2;
      critRate += rankSteps * 0.8;
    } else if (profile.classId === "tactician") {
      skillPowerPct += rankSteps * 3;
      critDmg += rankSteps * 3;
    } else if (profile.classId === "mage") {
      skillPowerPct += rankSteps * 4;
      atk += rankSteps * 3;
    } else if (profile.classId === "archer") {
      agi += rankSteps * 2;
      critRate += rankSteps * 0.8;
      critDmg += rankSteps * 5;
    }
    if (Number.isFinite(passiveStats.speedBonusPct)) {
      agi += Math.round(passiveStats.speedBonusPct * 0.15);
    }
  }

  // Group-summed equipment % bonuses first, then flat gear bonuses (per RPG_BALANCE_RULES.md)
  const gearBonus = aggregateEquipmentModifiers(equippedGear, gearEnhancements);
  maxHp = maxHp * (1 + (gearBonus.pct.hpPct || 0) / 100) + (gearBonus.flat.hp || 0);
  atk = atk * (1 + (gearBonus.pct.atkPct || 0) / 100) + (gearBonus.flat.atk || 0);
  def = def * (1 + (gearBonus.pct.defPct || 0) / 100) + (gearBonus.flat.def || 0);
  agi = agi * (1 + (gearBonus.pct.agiPct || 0) / 100) + (gearBonus.flat.agi || 0);
  critRate += gearBonus.flat.critRate || 0;
  critDmg += gearBonus.flat.critDmg || 0;
  skillPowerPct += gearBonus.flat.skillPowerPct || 0;

  // Passive Talent Tree (unlocks at Lv.10)
  const talentBonus = aggregateTalentModifiers(
    safeLevel >= TALENT_UNLOCK_LEVEL ? talents : null,
  );
  if (talentBonus.spentPoints > 0) {
    maxHp = maxHp * (1 + (talentBonus.hpPct || 0) / 100) + (talentBonus.flatHp || 0);
    atk = atk * (1 + (talentBonus.atkPct || 0) / 100) + (talentBonus.flatAtk || 0);
    def = def * (1 + (talentBonus.defPct || 0) / 100) + (talentBonus.flatDef || 0);
    agi += talentBonus.agi || 0;
    critRate += talentBonus.critRate || 0;
    critDmg += talentBonus.critDmg || 0;
    skillPowerPct += talentBonus.skillPowerPct || 0;
  }

  if (activeBuffs && typeof activeBuffs === "object") {
    if (Number.isFinite(activeBuffs.atkPct)) atk *= 1 + activeBuffs.atkPct / 100;
    if (Number.isFinite(activeBuffs.defPct)) def *= 1 + activeBuffs.defPct / 100;
    if (Number.isFinite(activeBuffs.agiPct)) agi *= 1 + activeBuffs.agiPct / 100;
    if (Number.isFinite(activeBuffs.critRatePct)) critRate += activeBuffs.critRatePct;
    if (Number.isFinite(activeBuffs.critDmgPct)) critDmg += activeBuffs.critDmgPct;
  }

  const finalMaxHp = Math.max(50, Math.round(maxHp));
  const finalAtk = Math.max(5, Math.round(atk));
  const finalDef = Math.max(0, Math.round(def));
  const finalAgi = Math.max(1, Math.round(agi));
  const finalCritRate = Math.max(1, Math.min(85, Math.round(critRate * 10) / 10));
  const finalCritDmg = Math.max(120, Math.min(400, Math.round(critDmg)));
  const finalSkillPowerPct = Math.max(0, Math.round(skillPowerPct * 10) / 10);

  const damageMultiplierVsAtk = computeDamageReductionRatio(finalDef);
  const damageReductionPct = Math.round((1 - damageMultiplierVsAtk) * 1000) / 10;
  const moveSpeedBonusPct = Math.round(Math.min(16, Math.max(0, (finalAgi - 10) * 0.22)) * 10) / 10;
  const attackCooldownMs = Math.round(Math.max(280, 560 - finalAgi * 3.8));
  const dodgeCooldownMs = Math.round(Math.max(900, 1850 - finalAgi * 11));

  const catalogMeta = AVATAR_CATALOG.find((a) => a.id === cleaned);
  return {
    avatarId: cleaned,
    avatarLabel: catalogMeta?.label || cleaned,
    classId: archetype.id,
    classLabel: archetype.label,
    classBadge: archetype.badge,
    classSummary: archetype.summary,
    level: safeLevel,
    maxHp: finalMaxHp,
    atk: finalAtk,
    def: finalDef,
    agi: finalAgi,
    critRate: finalCritRate,
    critDmg: finalCritDmg,
    skillPowerPct: finalSkillPowerPct,
    damageReductionPct,
    moveSpeedBonusPct,
    attackCooldownMs,
    dodgeCooldownMs,
    gearBonus,
    talentBonus,
  };
}

export function computePvpCharacterStats({
  avatarId = DEFAULT_AVATAR_ID,
  level = 1,
  skills = [],
  equippedGear = null,
  gearEnhancements = null,
  talents = null,
  activeBuffs = null,
} = {}) {
  const cleaned = cleanAvatarId(avatarId);
  const safeLevel = Math.max(1, Math.min(99, Math.floor(Number(level) || 1)));
  const baseline = computeCharacterStats({
    avatarId: cleaned,
    level: PVP_RULES.baseLevel,
    skills: [],
    equippedGear: null,
    gearEnhancements: null,
    talents: null,
    activeBuffs: null,
  });

  const levelRatio = Math.max(0, Math.min(1, (safeLevel - 1) / 98));
  const gearBonus = aggregateEquipmentModifiers(equippedGear, gearEnhancements);
  const rawGearPower =
    (gearBonus.pct.hpPct || 0) +
    (gearBonus.pct.atkPct || 0) +
    (gearBonus.pct.defPct || 0) +
    (gearBonus.pct.agiPct || 0) +
    (gearBonus.flat.atk || 0) * 0.5 +
    (gearBonus.flat.def || 0) * 0.5 +
    (gearBonus.flat.hp || 0) * 0.05;
  const gearRatio = Math.max(0, Math.min(1, rawGearPower / 140));

  const passiveDef = getSkillByAvatarAndSlot(cleaned, "passive");
  const passiveRank = passiveDef ? getSkillRankFromList(skills, passiveDef.id) : 1;
  const passiveSteps = Math.max(0, Math.min(4, passiveRank - 1));
  const passiveRatio = passiveSteps / 4;

  const rawTalentBonus = aggregateTalentModifiers(
    safeLevel >= TALENT_UNLOCK_LEVEL ? talents : null,
  );
  const talentRatio = Math.max(0, Math.min(1, (rawTalentBonus.spentPoints || 0) / 30));

  // Total edge from Lv.1 naked -> Lv.99 maxed stays bounded around ~8-9%
  const coreScale =
    1 +
    levelRatio * 0.035 +
    gearRatio * 0.025 +
    passiveRatio * 0.015 +
    talentRatio * 0.015;

  let maxHp = baseline.maxHp * coreScale;
  let atk = baseline.atk * coreScale;
  let def = baseline.def * coreScale;
  let agi =
    baseline.agi +
    levelRatio * 2 +
    gearRatio * 2 +
    passiveRatio * 2 +
    Math.min(4, (rawTalentBonus.agi || 0) * 0.15);

  let critRate =
    baseline.critRate +
    gearRatio * 1.5 +
    passiveRatio * 1.0 +
    Math.min(2.0, (rawTalentBonus.critRate || 0) * 0.15);
  let critDmg =
    baseline.critDmg +
    gearRatio * 4 +
    passiveRatio * 3 +
    Math.min(6, (rawTalentBonus.critDmg || 0) * 0.15);
  let skillPowerPct =
    baseline.skillPowerPct +
    gearRatio * 3 +
    passiveRatio * 3 +
    Math.min(4, (rawTalentBonus.skillPowerPct || 0) * 0.15);

  if (baseline.classId === "heavy") {
    maxHp *= 1 + passiveRatio * 0.01;
  } else if (baseline.classId === "vanguard") {
    def *= 1 + passiveRatio * 0.015;
  } else if (baseline.classId === "agile") {
    critRate += passiveRatio * 1.0;
  } else if (baseline.classId === "tactician") {
    skillPowerPct += passiveRatio * 2.0;
  } else if (baseline.classId === "mage") {
    skillPowerPct += passiveRatio * 2.5;
  } else if (baseline.classId === "archer") {
    critDmg += passiveRatio * 3;
  }

  if (activeBuffs && typeof activeBuffs === "object") {
    if (Number.isFinite(activeBuffs.atkPct)) atk *= 1 + Math.min(25, activeBuffs.atkPct) / 100;
    if (Number.isFinite(activeBuffs.defPct)) def *= 1 + Math.min(25, activeBuffs.defPct) / 100;
    if (Number.isFinite(activeBuffs.agiPct)) agi *= 1 + Math.min(20, activeBuffs.agiPct) / 100;
    if (Number.isFinite(activeBuffs.critRatePct)) critRate += Math.min(12, activeBuffs.critRatePct);
    if (Number.isFinite(activeBuffs.critDmgPct)) critDmg += Math.min(25, activeBuffs.critDmgPct);
  }

  const pvpTalentBonus = {
    spentPoints: rawTalentBonus.spentPoints || 0,
    hpPct: 0,
    flatHp: 0,
    atkPct: 0,
    flatAtk: 0,
    defPct: 0,
    flatDef: 0,
    agi: 0,
    critRate: 0,
    critDmg: 0,
    skillPowerPct: 0,
    armorPiercePct: Math.min(6, Math.round((rawTalentBonus.armorPiercePct || 0) * 0.15 * 10) / 10),
    damageReductionBonusPct: Math.min(6, Math.round((rawTalentBonus.damageReductionBonusPct || 0) * 0.15 * 10) / 10),
    skillResistPct: Math.min(6, Math.round((rawTalentBonus.skillResistPct || 0) * 0.15 * 10) / 10),
    tenacityPct: Math.min(12, Math.round((rawTalentBonus.tenacityPct || 0) * 0.25 * 10) / 10),
    healEfficiencyPct: Math.min(10, Math.round((rawTalentBonus.healEfficiencyPct || 0) * 0.2 * 10) / 10),
    regenPerSecBonusPct: Math.min(1, Math.round((rawTalentBonus.regenPerSecBonusPct || 0) * 0.2 * 10) / 10),
    bossDamagePct: 0,
    mobDamagePct: 0,
    bossResistPct: 0,
    pveTrafficGuardPct: 0,
  };

  const finalMaxHp = Math.max(50, Math.round(maxHp));
  const finalAtk = Math.max(5, Math.round(atk));
  const finalDef = Math.max(0, Math.round(def));
  const finalAgi = Math.max(1, Math.round(agi));
  const finalCritRate = Math.max(5, Math.min(40, Math.round(critRate * 10) / 10));
  const finalCritDmg = Math.max(145, Math.min(215, Math.round(critDmg)));
  const finalSkillPowerPct = Math.max(0, Math.min(65, Math.round(skillPowerPct * 10) / 10));

  const damageMultiplierVsAtk = computeDamageReductionRatio(finalDef);
  const damageReductionPct = Math.round((1 - damageMultiplierVsAtk) * 1000) / 10;
  const moveSpeedBonusPct = Math.round(Math.min(10, Math.max(0, (finalAgi - 10) * 0.15)) * 10) / 10;
  const attackCooldownMs = Math.round(Math.max(320, Math.min(520, 540 - finalAgi * 2.5)));
  const dodgeCooldownMs = Math.round(Math.max(1050, Math.min(1650, 1750 - finalAgi * 7.5)));

  return {
    ...baseline,
    level: safeLevel,
    pvpBaseLevel: PVP_RULES.baseLevel,
    isPvpBalanced: true,
    maxHp: finalMaxHp,
    atk: finalAtk,
    def: finalDef,
    agi: finalAgi,
    critRate: finalCritRate,
    critDmg: finalCritDmg,
    skillPowerPct: finalSkillPowerPct,
    damageReductionPct,
    moveSpeedBonusPct,
    attackCooldownMs,
    dodgeCooldownMs,
    gearBonus,
    talentBonus: pvpTalentBonus,
  };
}

export function calculateCombatDamage({
  attackerStats = null,
  defenderStats = null,
  rawDamage = null,
  rawMultiplier = 1,
  bonusFlat = 0,
  isSkill = false,
  skillPowerPct = 0,
  critRoll = Math.random(),
  allowCrit = true,
  isBossTarget = false,
  isMobTarget = false,
  isBossAttacker = false,
  isMonsterAttacker = false,
  isPvp = false,
} = {}) {
  const baseAtk = Number.isFinite(rawDamage)
    ? Math.max(0, Number(rawDamage))
    : Math.max(1, Number(attackerStats?.atk) || 12) * Math.max(0, Number(rawMultiplier) || 1) +
      Math.max(0, Number(bonusFlat) || 0);

  const rawSkillPower =
    Math.max(0, Number(attackerStats?.skillPowerPct) || 0) +
    Math.max(0, Number(skillPowerPct) || 0);
  const cappedSkillPower = isPvp ? Math.min(70, rawSkillPower) : rawSkillPower;
  const skillBoost = isSkill ? 1 + cappedSkillPower / 100 : 1;

  const atkTalent = attackerStats?.talentBonus || null;
  const defTalent = defenderStats?.talentBonus || null;

  let targetTypeMult = 1;
  if (!isPvp) {
    if (isBossTarget && (atkTalent?.bossDamagePct || 0) > 0) {
      targetTypeMult += atkTalent.bossDamagePct / 100;
    } else if (isMobTarget && (atkTalent?.mobDamagePct || 0) > 0) {
      targetTypeMult += atkTalent.mobDamagePct / 100;
    }
  }

  const effectiveRaw = baseAtk * skillBoost * targetTypeMult;
  const def = Math.max(0, Number(defenderStats?.def) || 0);
  const rawPierce = Math.max(0, Number(atkTalent?.armorPiercePct) || 0);
  const talentPiercePct = Math.min(isPvp ? 10 : 45, rawPierce);
  const piercedDef = Math.max(0, def * (1 - talentPiercePct / 100));
  const mitigation = computeDamageReductionRatio(piercedDef);

  let resistMult = 1;
  if (defTalent) {
    if ((defTalent.damageReductionBonusPct || 0) > 0) {
      resistMult *= 1 - Math.min(isPvp ? 10 : 35, defTalent.damageReductionBonusPct) / 100;
    }
    if (!isPvp && (isMonsterAttacker || isBossAttacker) && (defTalent.pveTrafficGuardPct || 0) > 0) {
      resistMult *= 1 - Math.min(30, defTalent.pveTrafficGuardPct) / 100;
    }
    if (isSkill && (defTalent.skillResistPct || 0) > 0) {
      resistMult *= 1 - Math.min(isPvp ? 10 : 40, defTalent.skillResistPct) / 100;
    }
    if (!isPvp && isBossAttacker && (defTalent.bossResistPct || 0) > 0) {
      resistMult *= 1 - Math.min(40, defTalent.bossResistPct) / 100;
    }
    resistMult = Math.max(isPvp ? 0.78 : 0.35, resistMult);
  }

  const critRate = allowCrit
    ? Math.max(0, Math.min(isPvp ? 45 : 95, Number(attackerStats?.critRate) || 0))
    : 0;
  const safeRoll = Number.isFinite(critRoll) ? Math.max(0, Math.min(0.999999, critRoll)) : Math.random();
  const isCrit = critRate > 0 && safeRoll * 100 < critRate;
  const rawCritMult = Math.max(1, (Number(attackerStats?.critDmg) || 150) / 100);
  const critMultiplier = isCrit
    ? (isPvp ? Math.min(2.2, rawCritMult) : rawCritMult)
    : 1;

  const finalDamage =
    effectiveRaw <= 0
      ? 0
      : Math.max(1, Math.round(effectiveRaw * mitigation * resistMult * critMultiplier));

  return {
    damage: finalDamage,
    rawDamage: Math.round(effectiveRaw * 10) / 10,
    def,
    mitigation: Math.round(mitigation * resistMult * 10000) / 10000,
    isCrit,
    critMultiplier,
  };
}
