import { cleanAvatarId, DEFAULT_AVATAR_ID } from "../network/protocol.js";

export const TALENT_UNLOCK_LEVEL = 10;
export const TALENT_MAX_RANK = 10;
export const TALENT_DAILY_RESET_LIMIT = 5;
export const BOSS_KILLS_PER_TALENT_POINT = 20;

// Strictly increasing level requirements per rank (Bậc 1..10) for each tier (Tầng 1..5).
// Balanced across Lv.10..99 so each rank requires a higher character level than the previous rank.
export const TALENT_RANK_LEVEL_TABLES = Object.freeze({
  1: Object.freeze([10, 11, 12, 14, 16, 19, 22, 25, 29, 33]),
  2: Object.freeze([14, 16, 18, 20, 23, 26, 30, 34, 38, 43]),
  3: Object.freeze([22, 25, 28, 31, 35, 39, 43, 48, 53, 58]),
  4: Object.freeze([32, 35, 38, 41, 45, 49, 54, 59, 64, 70]),
  5: Object.freeze([46, 50, 54, 58, 63, 68, 73, 78, 84, 90]),
});

export const TALENT_BRANCHES = Object.freeze([
  Object.freeze({
    id: "might",
    row: 0,
    name: "Sức mạnh",
    shortName: "Sức mạnh",
    icon: "⚔",
    accent: "#f97316",
    subtitle: "Công kích, Chí mạng, Xuyên giáp & Sát thương Boss",
  }),
  Object.freeze({
    id: "defense",
    row: 1,
    name: "Phòng thủ",
    shortName: "Phòng thủ",
    icon: "🛡",
    accent: "#38bdf8",
    subtitle: "Giáp, Giảm sát thương, Kháng khống chế & Hộ thân",
  }),
  Object.freeze({
    id: "vitality",
    row: 2,
    name: "Kháng & Máu",
    shortName: "Kháng & Máu",
    icon: "❤",
    accent: "#22c55e",
    subtitle: "Sinh lực tối đa, Kháng chiêu/Boss & Hồi phục",
  }),
]);

export const TALENT_NODES = Object.freeze([
  // ── Branch 0: Sức mạnh (Might) ──────────────────────────────────────────────
  Object.freeze({
    id: "might-brawn",
    branch: "might",
    row: 0,
    col: 0,
    tier: 1,
    icon: "💪",
    name: "Cường Lực",
    reqLevel: 10,
    rankLevels: TALENT_RANK_LEVEL_TABLES[1],
    prereqNodeId: null,
    prereqRank: 0,
    reqBranchPoints: 0,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ atkPct: 1.5 }),
    shortEffect: "+1.5% Công / bậc",
    description: "Cường hóa sức đánh cơ bản và sát thương cộng thêm theo tỉ lệ phần trăm.",
  }),
  Object.freeze({
    id: "might-precision",
    branch: "might",
    row: 0,
    col: 1,
    tier: 2,
    icon: "🎯",
    name: "Chuẩn Xác",
    reqLevel: 14,
    rankLevels: TALENT_RANK_LEVEL_TABLES[2],
    prereqNodeId: "might-brawn",
    prereqRank: 3,
    reqBranchPoints: 3,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ critRate: 1, critDmg: 2 }),
    shortEffect: "+1% Chí mạng · +2% ST CM / bậc",
    description: "Tăng tỉ lệ tung đòn chí mạng và khuếch đại sát thương khi nổ chí mạng.",
  }),
  Object.freeze({
    id: "might-skill",
    branch: "might",
    row: 0,
    col: 2,
    tier: 3,
    icon: "⚡",
    name: "Kỹ Chiến",
    reqLevel: 22,
    rankLevels: TALENT_RANK_LEVEL_TABLES[3],
    prereqNodeId: "might-precision",
    prereqRank: 4,
    reqBranchPoints: 8,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ skillPowerPct: 2.5, armorPiercePct: 1.5 }),
    shortEffect: "+2.5% ST Kỹ năng · +1.5% Xuyên giáp / bậc",
    description: "Tăng uy lực kỹ năng chủ động và xuyên qua phòng ngự của mục tiêu.",
  }),
  Object.freeze({
    id: "might-slayer",
    branch: "might",
    row: 0,
    col: 3,
    tier: 4,
    icon: "👑",
    name: "Săn Boss",
    reqLevel: 32,
    rankLevels: TALENT_RANK_LEVEL_TABLES[4],
    prereqNodeId: "might-skill",
    prereqRank: 4,
    reqBranchPoints: 15,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ bossDamagePct: 2.5, mobDamagePct: 1.2 }),
    shortEffect: "+2.5% ST Boss · +1.2% ST Quái / bậc",
    description: "Gia tăng sát thương gây ra lên Boss tinh anh và quái vật trên đường phố.",
  }),
  Object.freeze({
    id: "might-apex",
    branch: "might",
    row: 0,
    col: 4,
    tier: 5,
    icon: "🔥",
    name: "Bá Khí",
    reqLevel: 46,
    rankLevels: TALENT_RANK_LEVEL_TABLES[5],
    prereqNodeId: "might-slayer",
    prereqRank: 5,
    reqBranchPoints: 24,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ atkPct: 1.2, critDmg: 2, armorPiercePct: 1.5 }),
    shortEffect: "+1.2% Công · +2% ST CM · +1.5% Xuyên giáp / bậc",
    description: "Đỉnh cao nhánh Sức mạnh: phá vỡ phòng tuyến cứng nhất bằng đòn chí mạng uy lực.",
  }),

  // ── Branch 1: Phòng thủ (Defense) ───────────────────────────────────────────
  Object.freeze({
    id: "def-iron",
    branch: "defense",
    row: 1,
    col: 0,
    tier: 1,
    icon: "🛡",
    name: "Thiết Giáp",
    reqLevel: 10,
    rankLevels: TALENT_RANK_LEVEL_TABLES[1],
    prereqNodeId: null,
    prereqRank: 0,
    reqBranchPoints: 0,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ defPct: 2 }),
    shortEffect: "+2% Thủ / bậc",
    description: "Gia cố giáp tổng thể giúp giảm lượng sát thương vật lý phải nhận.",
  }),
  Object.freeze({
    id: "def-guard",
    branch: "defense",
    row: 1,
    col: 1,
    tier: 2,
    icon: "🔰",
    name: "Hộ Thân",
    reqLevel: 14,
    rankLevels: TALENT_RANK_LEVEL_TABLES[2],
    prereqNodeId: "def-iron",
    prereqRank: 3,
    reqBranchPoints: 3,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ damageReductionBonusPct: 1.2 }),
    shortEffect: "+1.2% Giảm sát thương / bậc",
    description: "Giảm trực tiếp sát thương nhận vào sau khi tính giáp (tối đa hợp cộng an toàn).",
  }),
  Object.freeze({
    id: "def-poise",
    branch: "defense",
    row: 1,
    col: 2,
    tier: 3,
    icon: "🧭",
    name: "Kiên Định",
    reqLevel: 22,
    rankLevels: TALENT_RANK_LEVEL_TABLES[3],
    prereqNodeId: "def-guard",
    prereqRank: 4,
    reqBranchPoints: 8,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ tenacityPct: 3, agi: 1.5 }),
    shortEffect: "+3% Kháng khống chế · +1.5 Nhanh nhẹn / bậc",
    description: "Rút ngắn thời gian choáng và làm chậm, đồng thời cải thiện độ linh hoạt xoay trở.",
  }),
  Object.freeze({
    id: "def-thorns",
    branch: "defense",
    row: 1,
    col: 3,
    tier: 4,
    icon: "🪨",
    name: "Bất Hoại",
    reqLevel: 32,
    rankLevels: TALENT_RANK_LEVEL_TABLES[4],
    prereqNodeId: "def-poise",
    prereqRank: 4,
    reqBranchPoints: 15,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ defPct: 1.5, pveTrafficGuardPct: 1.5 }),
    shortEffect: "+1.5% Thủ · +1.5% Giảm ST Quái & Xe / bậc",
    description: "Tăng độ lì trước đòn đánh từ quái vật và giảm tổn thất khi va chạm giao thông.",
  }),
  Object.freeze({
    id: "def-bastion",
    branch: "defense",
    row: 1,
    col: 4,
    tier: 5,
    icon: "🏰",
    name: "Thành Lũy",
    reqLevel: 46,
    rankLevels: TALENT_RANK_LEVEL_TABLES[5],
    prereqNodeId: "def-thorns",
    prereqRank: 5,
    reqBranchPoints: 24,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ damageReductionBonusPct: 1, hpPct: 1.5, flatDef: 2 }),
    shortEffect: "+1% Giảm ST · +1.5% HP · +2 Thủ gốc / bậc",
    description: "Đỉnh cao nhánh Phòng thủ: dựng pháo đài kiên cố đứng vững giữa vòng vây.",
  }),

  // ── Branch 2: Kháng & Máu (Resistance & Vitality) ───────────────────────────
  Object.freeze({
    id: "vit-blood",
    branch: "vitality",
    row: 2,
    col: 0,
    tier: 1,
    icon: "❤",
    name: "Sinh Huyết",
    reqLevel: 10,
    rankLevels: TALENT_RANK_LEVEL_TABLES[1],
    prereqNodeId: null,
    prereqRank: 0,
    reqBranchPoints: 0,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ hpPct: 2 }),
    shortEffect: "+2% Máu tối đa / bậc",
    description: "Mở rộng bể sinh lực tối đa theo tỉ lệ phần trăm để trụ giao tranh dài hơi.",
  }),
  Object.freeze({
    id: "vit-ward",
    branch: "vitality",
    row: 2,
    col: 1,
    tier: 2,
    icon: "🧿",
    name: "Kháng Chiêu",
    reqLevel: 14,
    rankLevels: TALENT_RANK_LEVEL_TABLES[2],
    prereqNodeId: "vit-blood",
    prereqRank: 3,
    reqBranchPoints: 3,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ skillResistPct: 1.8 }),
    shortEffect: "+1.8% Kháng sát thương chiêu / bậc",
    description: "Giảm sát thương phải chịu từ các đòn kỹ năng và tuyệt chiêu của đối thủ.",
  }),
  Object.freeze({
    id: "vit-regen",
    branch: "vitality",
    row: 2,
    col: 2,
    tier: 3,
    icon: "🌿",
    name: "Hồi Sinh",
    reqLevel: 22,
    rankLevels: TALENT_RANK_LEVEL_TABLES[3],
    prereqNodeId: "vit-ward",
    prereqRank: 4,
    reqBranchPoints: 8,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ regenPerSecBonusPct: 0.4, healEfficiencyPct: 2.5 }),
    shortEffect: "+0.4%/s Hồi HP · +2.5% Hiệu quả hồi / bậc",
    description: "Tăng tốc độ hồi máu ngoài giao tranh và tăng lượng hồi từ Bùa Hồi Máu/kỹ năng.",
  }),
  Object.freeze({
    id: "vit-bossward",
    branch: "vitality",
    row: 2,
    col: 3,
    tier: 4,
    icon: "⛩",
    name: "Kháng Boss",
    reqLevel: 32,
    rankLevels: TALENT_RANK_LEVEL_TABLES[4],
    prereqNodeId: "vit-regen",
    prereqRank: 4,
    reqBranchPoints: 15,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ bossResistPct: 2, hpPct: 1.2 }),
    shortEffect: "+2% Kháng đòn Boss · +1.2% Máu tối đa / bậc",
    description: "Chuyên hóa khả năng chống chịu trước những cú đánh cực mạnh của Boss khu vực.",
  }),
  Object.freeze({
    id: "vit-immortal",
    branch: "vitality",
    row: 2,
    col: 4,
    tier: 5,
    icon: "✨",
    name: "Bất Tử",
    reqLevel: 46,
    rankLevels: TALENT_RANK_LEVEL_TABLES[5],
    prereqNodeId: "vit-bossward",
    prereqRank: 5,
    reqBranchPoints: 24,
    maxRank: TALENT_MAX_RANK,
    perRank: Object.freeze({ hpPct: 1.5, skillResistPct: 1, bossResistPct: 1, healEfficiencyPct: 2 }),
    shortEffect: "+1.5% HP · +1% Kháng chiêu & Boss · +2% Hồi máu / bậc",
    description: "Đỉnh cao nhánh Kháng & Máu: sinh lực dồi dào kết hợp kháng toàn diện.",
  }),
]);

export const TALENT_EDGES = Object.freeze(
  TALENT_NODES.filter((n) => n.prereqNodeId).map((n) =>
    Object.freeze({ from: n.prereqNodeId, to: n.id, branch: n.branch }),
  ),
);

const TALENT_BY_ID = new Map(TALENT_NODES.map((n) => [n.id, n]));
const BRANCH_BY_ID = new Map(TALENT_BRANCHES.map((b) => [b.id, b]));

export function getTalentDefinition(talentId) {
  return typeof talentId === "string" ? TALENT_BY_ID.get(talentId) || null : null;
}

export function getTalentBranch(branchId) {
  return typeof branchId === "string" ? BRANCH_BY_ID.get(branchId) || null : null;
}

export function getTalentRankLevelSchedule(nodeOrId) {
  const node =
    typeof nodeOrId === "string" ? getTalentDefinition(nodeOrId) : nodeOrId;
  if (!node) return TALENT_RANK_LEVEL_TABLES[1];
  if (Array.isArray(node.rankLevels) && node.rankLevels.length >= TALENT_MAX_RANK) {
    return node.rankLevels;
  }
  return TALENT_RANK_LEVEL_TABLES[node.tier] || TALENT_RANK_LEVEL_TABLES[1];
}

export function getRequiredLevelForTalentRank(nodeOrId, targetRank = 1) {
  const node =
    typeof nodeOrId === "string" ? getTalentDefinition(nodeOrId) : nodeOrId;
  const maxRank = node?.maxRank || TALENT_MAX_RANK;
  const clampedRank = Math.max(1, Math.min(maxRank, Math.floor(Number(targetRank) || 1)));
  const schedule = getTalentRankLevelSchedule(node);
  return Math.max(TALENT_UNLOCK_LEVEL, Math.min(99, Number(schedule[clampedRank - 1]) || node?.reqLevel || TALENT_UNLOCK_LEVEL));
}

export function getTalentDayKey(now = Date.now()) {
  const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
  return new Date(ts).toISOString().slice(0, 10);
}

export function computeTalentPointsFromLevel(level = 1) {
  const safeLevel = Math.max(1, Math.min(99, Math.floor(Number(level) || 1)));
  if (safeLevel < TALENT_UNLOCK_LEVEL) return 0;
  let total = 0;
  for (let lv = TALENT_UNLOCK_LEVEL; lv <= safeLevel; lv++) {
    total += lv % 10 === 0 ? 5 : 2;
  }
  return total;
}

export function computeTalentPointsFromBossKills(bossKills = 0) {
  const safeKills = Math.max(0, Math.floor(Number(bossKills) || 0));
  return Math.floor(safeKills / BOSS_KILLS_PER_TALENT_POINT);
}

export function computeTotalEarnedTalentPoints({ level = 1, bossKills = 0 } = {}) {
  const safeLevel = Math.max(1, Math.min(99, Math.floor(Number(level) || 1)));
  if (safeLevel < TALENT_UNLOCK_LEVEL) return 0;
  return (
    computeTalentPointsFromLevel(safeLevel) +
    computeTalentPointsFromBossKills(bossKills)
  );
}

export function getBossKillProgress(bossKills = 0) {
  const safeKills = Math.max(0, Math.floor(Number(bossKills) || 0));
  const bossPoints = computeTalentPointsFromBossKills(safeKills);
  const nextMilestoneKills = (bossPoints + 1) * BOSS_KILLS_PER_TALENT_POINT;
  const remaining = Math.max(0, nextMilestoneKills - safeKills);
  return {
    bossKills: safeKills,
    bossPoints,
    nextMilestoneKills,
    remainingKills: remaining,
    stepKills: BOSS_KILLS_PER_TALENT_POINT,
  };
}

export function sanitizeTalentAllocations(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const node of TALENT_NODES) {
    const val = Math.floor(Number(raw[node.id]) || 0);
    if (val > 0) {
      out[node.id] = Math.min(node.maxRank || TALENT_MAX_RANK, val);
    }
  }
  return out;
}

export function sanitizeTalentsByAvatar(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [key, val] of Object.entries(raw)) {
    const avId = cleanAvatarId(key || DEFAULT_AVATAR_ID);
    const cleaned = sanitizeTalentAllocations(val);
    if (Object.keys(cleaned).length > 0) {
      out[avId] = cleaned;
    }
  }
  return out;
}

export function sanitizeTalentResetState(raw, now = Date.now()) {
  const today = getTalentDayKey(now);
  if (!raw || typeof raw !== "object" || raw.day !== today) {
    return { day: today, count: 0 };
  }
  const count = Math.max(
    0,
    Math.min(TALENT_DAILY_RESET_LIMIT, Math.floor(Number(raw.count) || 0)),
  );
  return { day: today, count };
}

export function computeBranchSpentPoints(allocations = {}) {
  const counts = { might: 0, defense: 0, vitality: 0 };
  const clean = sanitizeTalentAllocations(allocations);
  for (const node of TALENT_NODES) {
    counts[node.branch] += clean[node.id] || 0;
  }
  return counts;
}

export function computeTotalSpentTalentPoints(allocations = {}) {
  const clean = sanitizeTalentAllocations(allocations);
  let total = 0;
  for (const val of Object.values(clean)) {
    total += val;
  }
  return total;
}

export function computeTalentPointSummary({
  level = 1,
  bossKills = 0,
  allocations = {},
  resetState = null,
  now = Date.now(),
} = {}) {
  const safeLevel = Math.max(1, Math.min(99, Math.floor(Number(level) || 1)));
  const unlocked = safeLevel >= TALENT_UNLOCK_LEVEL;
  const cleanAllocations = sanitizeTalentAllocations(allocations);
  const branchPoints = computeBranchSpentPoints(cleanAllocations);
  const spentPoints = branchPoints.might + branchPoints.defense + branchPoints.vitality;
  const levelPoints = computeTalentPointsFromLevel(safeLevel);
  const bossProgress = getBossKillProgress(bossKills);
  const bossPoints = unlocked ? bossProgress.bossPoints : 0;
  const totalPoints = unlocked ? levelPoints + bossPoints : 0;
  const availablePoints = Math.max(0, totalPoints - spentPoints);
  const cleanReset = sanitizeTalentResetState(resetState, now);

  return {
    unlocked,
    unlockLevel: TALENT_UNLOCK_LEVEL,
    level: safeLevel,
    levelPoints,
    bossPoints,
    bossKills: bossProgress.bossKills,
    nextBossMilestone: bossProgress.nextMilestoneKills,
    totalPoints,
    spentPoints,
    availablePoints,
    branchPoints,
    resetsUsedToday: cleanReset.count,
    resetsRemainingToday: Math.max(0, TALENT_DAILY_RESET_LIMIT - cleanReset.count),
    dailyResetLimit: TALENT_DAILY_RESET_LIMIT,
    resetDay: cleanReset.day,
    allocations: cleanAllocations,
  };
}

export function getTalentPrerequisiteStatus({
  talentId,
  allocations = {},
  level = 1,
} = {}) {
  const node = getTalentDefinition(talentId);
  if (!node) {
    return {
      exists: false,
      unlocked: false,
      levelOk: false,
      prereqOk: false,
      branchOk: false,
      reasons: ["Thiên phú không tồn tại."],
    };
  }
  const safeLevel = Math.max(1, Math.floor(Number(level) || 1));
  const clean = sanitizeTalentAllocations(allocations);
  const branchCounts = computeBranchSpentPoints(clean);
  const prereqNode = node.prereqNodeId ? getTalentDefinition(node.prereqNodeId) : null;
  const prereqCurrentRank = prereqNode ? clean[prereqNode.id] || 0 : 0;
  const branchSpent = branchCounts[node.branch] || 0;

  const levelOk = safeLevel >= (node.reqLevel || TALENT_UNLOCK_LEVEL);
  const prereqOk = !prereqNode || prereqCurrentRank >= (node.prereqRank || 0);
  const branchOk = branchSpent >= (node.reqBranchPoints || 0);
  const reasons = [];
  if (!levelOk) {
    reasons.push(`Cần nhân vật đạt Lv.${node.reqLevel}`);
  }
  if (!prereqOk && prereqNode) {
    reasons.push(`Cần "${prereqNode.name}" đạt bậc ${node.prereqRank}/${prereqNode.maxRank}`);
  }
  if (!branchOk && node.reqBranchPoints > 0) {
    const branchMeta = getTalentBranch(node.branch);
    reasons.push(
      `Cần đã dùng ${node.reqBranchPoints} điểm nhánh ${branchMeta?.shortName || node.branch} (${branchSpent}/${node.reqBranchPoints})`,
    );
  }
  return {
    exists: true,
    unlocked: levelOk && prereqOk && branchOk,
    levelOk,
    prereqOk,
    branchOk,
    prereqNode,
    prereqCurrentRank,
    branchSpent,
    reasons,
  };
}

export function canUpgradeTalent({
  talentId,
  allocations = {},
  level = 1,
  bossKills = 0,
  avatarUnlocked = true,
} = {}) {
  const node = getTalentDefinition(talentId);
  if (!node) {
    return { ok: false, error: "INVALID_TALENT", message: "Mã thiên phú không hợp lệ." };
  }
  if (!avatarUnlocked) {
    return {
      ok: false,
      error: "AVATAR_LOCKED",
      message: "Nhân vật này chưa được mở khóa.",
    };
  }
  const summary = computeTalentPointSummary({ level, bossKills, allocations });
  if (!summary.unlocked) {
    return {
      ok: false,
      error: "TALENT_LOCKED_LEVEL",
      requiredLevel: TALENT_UNLOCK_LEVEL,
      message: `Cây Thiên Phú mở khóa từ Level ${TALENT_UNLOCK_LEVEL}.`,
    };
  }
  const currentRank = summary.allocations[node.id] || 0;
  const maxRank = node.maxRank || TALENT_MAX_RANK;
  if (currentRank >= maxRank) {
    return {
      ok: false,
      error: "MAX_RANK",
      currentRank,
      maxRank,
      message: `"${node.name}" đã đạt bậc tối đa (${maxRank}/${maxRank}).`,
    };
  }
  const nextRank = currentRank + 1;
  const requiredLevel = getRequiredLevelForTalentRank(node, nextRank);
  const prereq = getTalentPrerequisiteStatus({
    talentId: node.id,
    allocations: summary.allocations,
    level: summary.level,
  });
  if (!prereq.prereqOk || !prereq.branchOk) {
    return {
      ok: false,
      error: "PREREQ_NOT_MET",
      requiredLevel,
      reasons: prereq.reasons,
      message: prereq.reasons[0] || "Chưa đủ điều kiện mở mốc thiên phú này.",
    };
  }
  if (summary.level < requiredLevel) {
    return {
      ok: false,
      error: "LEVEL_LOCKED",
      requiredLevel,
      currentRank,
      nextRank,
      maxRank,
      message: `Cần đạt Lv.${requiredLevel} để nâng "${node.name}" lên Bậc ${nextRank}/${maxRank}.`,
    };
  }
  if (summary.availablePoints < 1) {
    return {
      ok: false,
      error: "NO_TALENT_POINTS",
      requiredLevel,
      availablePoints: summary.availablePoints,
      message: "Bạn chưa đủ điểm thiên phú. Hãy lên cấp hoặc hạ gục thêm Boss!",
    };
  }
  return {
    ok: true,
    node,
    currentRank,
    nextRank,
    maxRank,
    requiredLevel,
    costPoints: 1,
    availablePointsAfter: summary.availablePoints - 1,
  };
}

export function canResetTalents({
  allocations = {},
  level = 1,
  resetState = null,
  now = Date.now(),
} = {}) {
  const safeLevel = Math.max(1, Math.floor(Number(level) || 1));
  if (safeLevel < TALENT_UNLOCK_LEVEL) {
    return {
      ok: false,
      error: "TALENT_LOCKED_LEVEL",
      message: `Cây Thiên Phú mở khóa từ Level ${TALENT_UNLOCK_LEVEL}.`,
    };
  }
  const clean = sanitizeTalentAllocations(allocations);
  const spent = computeTotalSpentTalentPoints(clean);
  if (spent <= 0) {
    return {
      ok: false,
      error: "NOTHING_TO_RESET",
      message: "Chưa có điểm thiên phú nào được cộng để đặt lại.",
    };
  }
  const cleanReset = sanitizeTalentResetState(resetState, now);
  if (cleanReset.count >= TALENT_DAILY_RESET_LIMIT) {
    return {
      ok: false,
      error: "RESET_LIMIT_REACHED",
      resetsUsedToday: cleanReset.count,
      dailyResetLimit: TALENT_DAILY_RESET_LIMIT,
      message: `Bạn đã dùng hết ${TALENT_DAILY_RESET_LIMIT}/${TALENT_DAILY_RESET_LIMIT} lượt Reset Thiên Phú trong ngày hôm nay.`,
    };
  }
  return {
    ok: true,
    refundedPoints: spent,
    nextResetState: {
      day: cleanReset.day,
      count: cleanReset.count + 1,
    },
    resetsUsedToday: cleanReset.count + 1,
    resetsRemainingToday: Math.max(0, TALENT_DAILY_RESET_LIMIT - (cleanReset.count + 1)),
  };
}

export function aggregateTalentModifiers(allocations = {}) {
  const clean = sanitizeTalentAllocations(allocations);
  const mods = {
    hpPct: 0,
    atkPct: 0,
    defPct: 0,
    flatDef: 0,
    agi: 0,
    critRate: 0,
    critDmg: 0,
    skillPowerPct: 0,
    armorPiercePct: 0,
    bossDamagePct: 0,
    mobDamagePct: 0,
    damageReductionBonusPct: 0,
    pveTrafficGuardPct: 0,
    tenacityPct: 0,
    skillResistPct: 0,
    bossResistPct: 0,
    regenPerSecBonusPct: 0,
    healEfficiencyPct: 0,
    spentPoints: 0,
  };

  for (const node of TALENT_NODES) {
    const rank = clean[node.id] || 0;
    if (rank <= 0) continue;
    mods.spentPoints += rank;
    for (const [k, per] of Object.entries(node.perRank || {})) {
      if (k in mods && Number.isFinite(per)) {
        mods[k] += per * rank;
      }
    }
  }

  for (const key of Object.keys(mods)) {
    mods[key] = Math.round(mods[key] * 100) / 100;
  }

  // Safe caps to keep RPG PvE & PvP balanced at high rank combinations
  mods.armorPiercePct = Math.min(45, mods.armorPiercePct);
  mods.damageReductionBonusPct = Math.min(35, mods.damageReductionBonusPct);
  mods.skillResistPct = Math.min(40, mods.skillResistPct);
  mods.bossResistPct = Math.min(40, mods.bossResistPct);
  mods.pveTrafficGuardPct = Math.min(30, mods.pveTrafficGuardPct);
  mods.tenacityPct = Math.min(45, mods.tenacityPct);
  mods.regenPerSecBonusPct = Math.min(6, mods.regenPerSecBonusPct);
  mods.healEfficiencyPct = Math.min(60, mods.healEfficiencyPct);

  return mods;
}

export function formatTalentRankEffectLines(node, rank = 1) {
  if (!node || rank <= 0) return [];
  const lines = [];
  const p = node.perRank || {};
  const fmt = (val) => {
    const rounded = Math.round(val * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
  };
  if (p.atkPct) lines.push(`+${fmt(p.atkPct * rank)}% Công`);
  if (p.defPct) lines.push(`+${fmt(p.defPct * rank)}% Thủ`);
  if (p.flatDef) lines.push(`+${fmt(p.flatDef * rank)} Thủ gốc`);
  if (p.hpPct) lines.push(`+${fmt(p.hpPct * rank)}% Máu tối đa`);
  if (p.agi) lines.push(`+${fmt(p.agi * rank)} Nhanh nhẹn`);
  if (p.critRate) lines.push(`+${fmt(p.critRate * rank)}% Tỉ lệ chí mạng`);
  if (p.critDmg) lines.push(`+${fmt(p.critDmg * rank)}% ST Chí mạng`);
  if (p.skillPowerPct) lines.push(`+${fmt(p.skillPowerPct * rank)}% Sát thương kỹ năng`);
  if (p.armorPiercePct) lines.push(`+${fmt(p.armorPiercePct * rank)}% Xuyên giáp`);
  if (p.bossDamagePct) lines.push(`+${fmt(p.bossDamagePct * rank)}% Sát thương Boss`);
  if (p.mobDamagePct) lines.push(`+${fmt(p.mobDamagePct * rank)}% Sát thương Quái`);
  if (p.damageReductionBonusPct)
    lines.push(`+${fmt(p.damageReductionBonusPct * rank)}% Giảm sát thương nhận vào`);
  if (p.tenacityPct) lines.push(`+${fmt(p.tenacityPct * rank)}% Kháng choáng & làm chậm`);
  if (p.pveTrafficGuardPct)
    lines.push(`+${fmt(p.pveTrafficGuardPct * rank)}% Giảm ST Quái & Xe cộ`);
  if (p.skillResistPct) lines.push(`+${fmt(p.skillResistPct * rank)}% Kháng chiêu`);
  if (p.bossResistPct) lines.push(`+${fmt(p.bossResistPct * rank)}% Kháng đòn Boss`);
  if (p.regenPerSecBonusPct)
    lines.push(`+${fmt(p.regenPerSecBonusPct * rank)}%/giây Hồi HP ngoài giao tranh`);
  if (p.healEfficiencyPct)
    lines.push(`+${fmt(p.healEfficiencyPct * rank)}% Hiệu quả hồi máu`);
  return lines;
}

export function formatTalentBonusSummaryLines(mods = null) {
  if (!mods || !mods.spentPoints) return [];
  const lines = [];
  const fmt = (val) => {
    const r = Math.round(val * 10) / 10;
    return Number.isInteger(r) ? `${r}` : r.toFixed(1);
  };
  if (mods.atkPct > 0) lines.push(`+${fmt(mods.atkPct)}% Công`);
  if (mods.defPct > 0) lines.push(`+${fmt(mods.defPct)}% Thủ`);
  if (mods.flatDef > 0) lines.push(`+${fmt(mods.flatDef)} Thủ gốc`);
  if (mods.hpPct > 0) lines.push(`+${fmt(mods.hpPct)}% Máu`);
  if (mods.agi > 0) lines.push(`+${fmt(mods.agi)} AGI`);
  if (mods.critRate > 0) lines.push(`+${fmt(mods.critRate)}% CM`);
  if (mods.critDmg > 0) lines.push(`+${fmt(mods.critDmg)}% ST CM`);
  if (mods.skillPowerPct > 0) lines.push(`+${fmt(mods.skillPowerPct)}% ST Chiêu`);
  if (mods.armorPiercePct > 0) lines.push(`+${fmt(mods.armorPiercePct)}% Xuyên giáp`);
  if (mods.bossDamagePct > 0) lines.push(`+${fmt(mods.bossDamagePct)}% ST Boss`);
  if (mods.mobDamagePct > 0) lines.push(`+${fmt(mods.mobDamagePct)}% ST Quái`);
  if (mods.damageReductionBonusPct > 0)
    lines.push(`+${fmt(mods.damageReductionBonusPct)}% Giảm ST`);
  if (mods.pveTrafficGuardPct > 0)
    lines.push(`+${fmt(mods.pveTrafficGuardPct)}% Chống PvE/Xe`);
  if (mods.tenacityPct > 0) lines.push(`+${fmt(mods.tenacityPct)}% Kháng CC`);
  if (mods.skillResistPct > 0) lines.push(`+${fmt(mods.skillResistPct)}% Kháng chiêu`);
  if (mods.bossResistPct > 0) lines.push(`+${fmt(mods.bossResistPct)}% Kháng Boss`);
  if (mods.regenPerSecBonusPct > 0)
    lines.push(`+${fmt(mods.regenPerSecBonusPct)}%/s Hồi HP`);
  if (mods.healEfficiencyPct > 0)
    lines.push(`+${fmt(mods.healEfficiencyPct)}% Hiệu quả hồi`);
  return lines;
}

export function getTalentMilestonesOnGain({
  prevLevel = 1,
  newLevel = 1,
  prevBossKills = 0,
  newBossKills = 0,
} = {}) {
  const safePrevLv = Math.max(1, Math.floor(Number(prevLevel) || 1));
  const safeNewLv = Math.max(safePrevLv, Math.floor(Number(newLevel) || safePrevLv));
  const safePrevKills = Math.max(0, Math.floor(Number(prevBossKills) || 0));
  const safeNewKills = Math.max(safePrevKills, Math.floor(Number(newBossKills) || safePrevKills));

  const justUnlockedLv10 =
    safePrevLv < TALENT_UNLOCK_LEVEL && safeNewLv >= TALENT_UNLOCK_LEVEL;
  const prevLvPts = computeTalentPointsFromLevel(safePrevLv);
  const newLvPts = computeTalentPointsFromLevel(safeNewLv);
  const gainedLevelPoints = Math.max(0, newLvPts - prevLvPts);

  const prevBossPts = computeTalentPointsFromBossKills(safePrevKills);
  const newBossPts = computeTalentPointsFromBossKills(safeNewKills);
  const gainedBossPoints =
    safeNewLv >= TALENT_UNLOCK_LEVEL ? Math.max(0, newBossPts - prevBossPts) : 0;

  const totalGainedPoints = gainedLevelPoints + gainedBossPoints;
  const reachedBossMilestone = newBossPts > prevBossPts ? newBossPts * BOSS_KILLS_PER_TALENT_POINT : 0;

  return {
    justUnlockedLv10,
    unlocked: safeNewLv >= TALENT_UNLOCK_LEVEL,
    gainedLevelPoints,
    gainedBossPoints,
    totalGainedPoints,
    newLevel: safeNewLv,
    prevBossKills: safePrevKills,
    newBossKills: safeNewKills,
    reachedBossMilestone,
  };
}
