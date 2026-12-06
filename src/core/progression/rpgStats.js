import { cleanAvatarId, DEFAULT_AVATAR_ID } from "../network/protocol.js";

export const DODGE_IFRAMES_MS = 380;
export const DODGE_DASH_METERS = 3.8;
export const PVE_RESPAWN_MS = 5000;
export const OUT_OF_COMBAT_REGEN_DELAY_MS = 4500;
export const OUT_OF_COMBAT_REGEN_PCT_PER_SEC = 0.08;

export const ARCHETYPE_DEFINITIONS = Object.freeze({
  strength: Object.freeze({
    id: "strength",
    label: "Sức mạnh · Đấu sĩ",
    summary: "Máu & Tấn công tăng cực mạnh, Phòng thủ & Nhanh nhẹn thấp.",
    accent: "#e85d3f",
  }),
  defense: Object.freeze({
    id: "defense",
    label: "Phòng thủ · Cân bằng",
    summary: "Phòng thủ & Máu vững vàng, Tấn công & Nhanh nhẹn ổn định.",
    accent: "#2d74d6",
  }),
  agility: Object.freeze({
    id: "agility",
    label: "Nhanh nhẹn · Chí mạng",
    summary: "Tỉ lệ chí mạng & Tấn công cao, ra đòn nhanh, Phòng thủ mỏng.",
    accent: "#f59e0b",
  }),
  tactical: Object.freeze({
    id: "tactical",
    label: "Chiến thuật · Kỹ năng",
    summary: "Uy lực kỹ năng & Sát thương chí mạng cao, linh hoạt khống chế.",
    accent: "#a855f7",
  }),
});

export const CHARACTER_STAT_PROFILES = Object.freeze({
  buffalo: Object.freeze({
    avatarId: "buffalo",
    archetype: "strength",
    attackRange: 2.8,
    attackArcCos: 0.25,
    base: { maxHp: 220, atk: 24, def: 6, agi: 8, critRate: 5, critDmg: 145 },
    growth: { maxHp: 34, atk: 5.5, def: 1.2, agi: 0.6, critRate: 0.3, critDmg: 2.0 },
  }),
  cow: Object.freeze({
    avatarId: "cow",
    archetype: "strength",
    attackRange: 2.65,
    attackArcCos: 0.25,
    base: { maxHp: 205, atk: 21, def: 8, agi: 9, critRate: 6, critDmg: 145 },
    growth: { maxHp: 30, atk: 4.8, def: 1.6, agi: 0.8, critRate: 0.4, critDmg: 2.0 },
  }),
  boy: Object.freeze({
    avatarId: "boy",
    archetype: "defense",
    attackRange: 2.4,
    attackArcCos: 0.3,
    base: { maxHp: 170, atk: 16, def: 14, agi: 14, critRate: 8, critDmg: 150 },
    growth: { maxHp: 22, atk: 3.4, def: 3.2, agi: 1.8, critRate: 0.5, critDmg: 2.5 },
  }),
  "ao-dai-woman": Object.freeze({
    avatarId: "ao-dai-woman",
    archetype: "defense",
    attackRange: 2.45,
    attackArcCos: 0.25,
    base: { maxHp: 165, atk: 15, def: 16, agi: 15, critRate: 9, critDmg: 155 },
    growth: { maxHp: 21, atk: 3.2, def: 3.6, agi: 2.0, critRate: 0.6, critDmg: 3.0 },
  }),
  cat: Object.freeze({
    avatarId: "cat",
    archetype: "agility",
    attackRange: 2.3,
    attackArcCos: 0.35,
    base: { maxHp: 135, atk: 19, def: 6, agi: 22, critRate: 18, critDmg: 170 },
    growth: { maxHp: 15, atk: 4.5, def: 1.0, agi: 3.6, critRate: 1.4, critDmg: 4.5 },
  }),
  dog: Object.freeze({
    avatarId: "dog",
    archetype: "agility",
    attackRange: 2.35,
    attackArcCos: 0.35,
    base: { maxHp: 145, atk: 18, def: 7, agi: 20, critRate: 15, critDmg: 165 },
    growth: { maxHp: 17, atk: 4.2, def: 1.2, agi: 3.2, critRate: 1.2, critDmg: 4.0 },
  }),
  girl: Object.freeze({
    avatarId: "girl",
    archetype: "tactical",
    attackRange: 2.45,
    attackArcCos: 0.28,
    base: { maxHp: 155, atk: 17, def: 11, agi: 17, critRate: 12, critDmg: 160 },
    growth: { maxHp: 19, atk: 3.8, def: 2.2, agi: 2.5, critRate: 0.9, critDmg: 3.5 },
  }),
  scholar: Object.freeze({
    avatarId: "scholar",
    archetype: "tactical",
    attackRange: 2.6,
    attackArcCos: 0.22,
    base: { maxHp: 160, atk: 20, def: 12, agi: 14, critRate: 13, critDmg: 168 },
    growth: { maxHp: 20, atk: 4.4, def: 2.4, agi: 1.9, critRate: 1.0, critDmg: 4.2 },
  }),
});

export function getCharacterStatProfile(avatarId = DEFAULT_AVATAR_ID) {
  const id = cleanAvatarId(avatarId);
  return CHARACTER_STAT_PROFILES[id] || CHARACTER_STAT_PROFILES[DEFAULT_AVATAR_ID];
}

export function getArchetypeMeta(avatarId = DEFAULT_AVATAR_ID) {
  const profile = getCharacterStatProfile(avatarId);
  return ARCHETYPE_DEFINITIONS[profile.archetype] || ARCHETYPE_DEFINITIONS.defense;
}

export function computeCharacterStats(
  avatarId = DEFAULT_AVATAR_ID,
  level = 1,
  { passiveStats = null, buffs = null } = {},
) {
  const profile = getCharacterStatProfile(avatarId);
  const lvl = Math.max(1, Math.floor(Number(level) || 1));
  const steps = lvl - 1;
  const { base, growth } = profile;

  let maxHp = Math.round(base.maxHp + growth.maxHp * steps);
  let atk = Math.round(base.atk + growth.atk * steps);
  let def = Math.round(base.def + growth.def * steps);
  let agi = Math.round(base.agi + growth.agi * steps);
  let critRate = Math.min(75, Math.round((base.critRate + growth.critRate * steps) * 10) / 10);
  let critDmg = Math.min(350, Math.round(base.critDmg + growth.critDmg * steps));

  if (passiveStats && typeof passiveStats === "object") {
    if (passiveStats.hpBonusPct) {
      maxHp = Math.round(maxHp * (1 + Number(passiveStats.hpBonusPct) / 100));
    }
    if (passiveStats.atkBonusPct) {
      atk = Math.round(atk * (1 + Number(passiveStats.atkBonusPct) / 100));
    }
    if (passiveStats.defBonusPct) {
      def = Math.round(def * (1 + Number(passiveStats.defBonusPct) / 100));
    }
    if (passiveStats.agiBonusPct) {
      agi = Math.round(agi * (1 + Number(passiveStats.agiBonusPct) / 100));
    }
    if (passiveStats.critRateBonus) {
      critRate = Math.min(80, Math.round((critRate + Number(passiveStats.critRateBonus)) * 10) / 10);
    }
    if (passiveStats.critDmgBonus) {
      critDmg = Math.min(380, Math.round(critDmg + Number(passiveStats.critDmgBonus)));
    }
  }

  if (buffs && typeof buffs === "object") {
    if (buffs.atkBonusPct) atk = Math.round(atk * (1 + Number(buffs.atkBonusPct) / 100));
    if (buffs.defBonusPct) def = Math.round(def * (1 + Number(buffs.defBonusPct) / 100));
    if (buffs.critRateBonus) {
      critRate = Math.min(85, Math.round((critRate + Number(buffs.critRateBonus)) * 10) / 10);
    }
    if (buffs.critDmgBonus) {
      critDmg = Math.min(400, Math.round(critDmg + Number(buffs.critDmgBonus)));
    }
  }

  // Higher AGI yields faster attack cadence and shorter dodge cooldown
  const attackCooldownMs = Math.max(280, Math.round(620 - agi * 5.2));
  const dodgeCooldownMs = Math.max(1200, Math.round(2800 - agi * 22));
  const moveSpeedBonusPct = Math.min(18, Math.round(agi * 0.28 * 10) / 10);

  return {
    avatarId: profile.avatarId,
    archetype: profile.archetype,
    archetypeLabel: getArchetypeMeta(profile.avatarId).label,
    level: lvl,
    maxHp,
    atk,
    def,
    agi,
    critRate,
    critDmg,
    attackRange: profile.attackRange,
    attackArcCos: profile.attackArcCos,
    attackCooldownMs,
    dodgeCooldownMs,
    moveSpeedBonusPct,
  };
}

export function computeCombatDamage({
  attackerStats,
  defenderStats,
  skillMult = 1,
  flatBonus = 0,
  comboStep = 1,
  rng = Math.random,
} = {}) {
  const atk = Math.max(1, Number(attackerStats?.atk) || 15);
  const def = Math.max(0, Number(defenderStats?.def) || 5);
  const critRate = Math.max(0, Math.min(95, Number(attackerStats?.critRate) || 5));
  const critDmg = Math.max(110, Number(attackerStats?.critDmg) || 150);

  const comboScale = comboStep === 3 ? 1.28 : comboStep === 2 ? 1.08 : 1.0;
  const rawBase = (atk * Math.max(0.2, Number(skillMult) || 1) * comboScale) + Math.max(0, Number(flatBonus) || 0);
  const mitigation = 100 / (100 + def * 1.15);
  const variance = 0.94 + Math.max(0, Math.min(1, rng())) * 0.12;
  const isCrit = rng() * 100 < critRate;
  const critScalar = isCrit ? critDmg / 100 : 1;

  const damage = Math.max(1, Math.round(rawBase * mitigation * variance * critScalar));
  return {
    damage,
    isCrit,
  };
}
