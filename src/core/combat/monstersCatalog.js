export const MONSTER_RESPAWN_MS = 60_000;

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
    coinReward: 6,
    rageGain: 10,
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
    coinReward: 10,
    rageGain: 12,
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
  "boss-cow": Object.freeze({
    kind: "boss-cow",
    name: "Bò Vàng Khổng Lồ",
    avatarId: "cow",
    isBoss: true,
    level: 8,
    scale: 2.35,
    radius: 1.18,
    hitHeight: 1.68,
    headTopY: 2.75,
    maxHp: 1800,
    atk: 112,
    def: 24,
    speed: 4.8,
    patrolSpeed: 1.25,
    aggroRange: 20.0,
    leashRange: 38,
    attackRange: 3.5,
    attackCooldownMs: 1950,
    respawnMs: MONSTER_RESPAWN_MS,
    expReward: 260,
    coinReward: 65,
    rageGain: 28,
    ringColor: "#ffd24a",
    attacks: Object.freeze([
      Object.freeze({
        id: "cleave",
        label: "Quật Sừng",
        shape: "cone",
        windupMs: 1150,
        range: 4.1,
        arcDeg: 125,
        multiplier: 1.25,
      }),
      Object.freeze({
        id: "charge",
        label: "Húc Lao Thẳng",
        shape: "line",
        windupMs: 1200,
        range: 9.2,
        width: 2.5,
        multiplier: 1.65,
      }),
      Object.freeze({
        id: "slam",
        label: "Giậm Đất Chấn Địa",
        shape: "circle",
        windupMs: 1300,
        radius: 5.0,
        multiplier: 1.85,
      }),
    ]),
  }),
  "boss-buffalo": Object.freeze({
    kind: "boss-buffalo",
    name: "Trâu Thủ Lĩnh",
    avatarId: "buffalo",
    isBoss: true,
    level: 10,
    scale: 2.55,
    radius: 1.28,
    hitHeight: 1.82,
    headTopY: 3.05,
    maxHp: 2400,
    atk: 130,
    def: 28,
    speed: 4.6,
    patrolSpeed: 1.15,
    aggroRange: 22.0,
    leashRange: 40,
    attackRange: 3.7,
    attackCooldownMs: 2100,
    respawnMs: MONSTER_RESPAWN_MS,
    expReward: 340,
    coinReward: 85,
    rageGain: 35,
    ringColor: "#ff5a43",
    attacks: Object.freeze([
      Object.freeze({
        id: "cleave",
        label: "Quật Sừng Thủ Lĩnh",
        shape: "cone",
        windupMs: 1150,
        range: 4.3,
        arcDeg: 135,
        multiplier: 1.3,
      }),
      Object.freeze({
        id: "charge",
        label: "Xung Kích Trâu Đồng",
        shape: "line",
        windupMs: 1250,
        range: 9.6,
        width: 2.7,
        multiplier: 1.7,
      }),
      Object.freeze({
        id: "slam",
        label: "Giậm Đất Cuồng Nộ",
        shape: "circle",
        windupMs: 1350,
        radius: 5.4,
        multiplier: 1.9,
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
    ? Math.max(1, Math.min(30, Math.round(level)))
    : baseLevel;
  const delta = targetLevel - baseLevel;
  if (delta === 0) {
    return {
      level: baseLevel,
      maxHp: spec.maxHp,
      atk: spec.atk,
      def: spec.def,
      expReward: spec.expReward,
      coinReward: spec.coinReward,
      rageGain: spec.rageGain,
      respawnMs: spec.respawnMs || MONSTER_RESPAWN_MS,
    };
  }
  const hpMult = spec.isBoss
    ? Math.max(0.75, 1 + delta * 0.12)
    : Math.max(0.75, 1 + delta * 0.14);
  const atkMult = spec.isBoss
    ? Math.max(0.8, 1 + delta * 0.06)
    : Math.max(0.8, 1 + delta * 0.085);
  const rewardMult = Math.max(0.75, 1 + delta * 0.1);
  return {
    level: targetLevel,
    maxHp: Math.max(80, Math.round(spec.maxHp * hpMult)),
    atk: Math.max(20, Math.round(spec.atk * atkMult)),
    def: Math.max(5, Math.round(spec.def + delta * (spec.isBoss ? 1.6 : 1.8))),
    expReward: Math.max(12, Math.round(spec.expReward * rewardMult)),
    coinReward: Math.max(3, Math.round(spec.coinReward * rewardMult)),
    rageGain: Math.max(8, Math.round((spec.rageGain || 10) + Math.max(0, delta * 0.4))),
    respawnMs: spec.respawnMs || MONSTER_RESPAWN_MS,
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
