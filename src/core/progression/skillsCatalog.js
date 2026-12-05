import { AVATAR_CATALOG, cleanAvatarId, DEFAULT_AVATAR_ID } from "../network/protocol.js";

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

function scaleByRank(base, step, rank) {
  return base + step * (clampSkillRank(rank) - 1);
}

export const SKILL_DEFINITIONS = Object.freeze([
  // 1. boy — Học sinh nam
  {
    id: "boy-passive",
    avatarId: "boy",
    slot: "passive",
    keyLabel: "",
    name: "Nhịp Đều Bền Bỉ",
    shortLabel: "Bền bỉ",
    fxType: "wind-stride",
    description:
      "Duy trì di chuyển liên tục giúp tăng tốc độ chạy và tích Nộ nhanh hơn.",
    buildStats: (rank) => ({
      sustainedDelayMs: Math.max(1600, 2600 - (rank - 1) * 200),
      speedBonusPct: scaleByRank(5, 2, rank),
      moveRagePct: scaleByRank(10, 5, rank),
    }),
  },
  {
    id: "boy-active1",
    avatarId: "boy",
    slot: "active1",
    keyLabel: "Q",
    name: "Bứt Tốc Sân Trường",
    shortLabel: "Bứt tốc",
    fxType: "sprint-dash",
    description:
      "Lướt nhanh về phía trước và tăng mạnh tốc độ di chuyển trong thời gian ngắn.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(7500, 10500 - (rank - 1) * 600),
      durationMs: scaleByRank(2600, 350, rank),
      speedPct: scaleByRank(18, 3, rank),
      dashMeters: scaleByRank(4.5, 0.8, rank),
    }),
  },
  {
    id: "boy-active2",
    avatarId: "boy",
    slot: "active2",
    keyLabel: "E",
    name: "Khăn Quàng Hộ Thân",
    shortLabel: "Hộ thân",
    fxType: "scarf-guard",
    description:
      "Tạo lá chắn chặn va chạm hoặc đòn bắt và tăng tốc phản công khi đỡ trúng.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(10500, 14000 - (rank - 1) * 700),
      durationMs: scaleByRank(3500, 450, rank),
      shieldHits: rank >= 4 ? 2 : 1,
      counterSpeedPct: scaleByRank(14, 2, rank),
      counterDurationMs: 1800,
      slowImmune: true,
    }),
  },
  {
    id: "boy-rage",
    avatarId: "boy",
    slot: "rage",
    keyLabel: "R",
    name: "Tinh Thần Quốc Học",
    shortLabel: "Quốc Học",
    fxType: "royal-crest",
    description:
      "Bùng nổ Nộ: giải trừ làm chậm, tăng tốc cho bản thân và đồng đội xung quanh.",
    buildStats: (rank) => ({
      durationMs: scaleByRank(6000, 600, rank),
      speedPct: scaleByRank(22, 3, rank),
      cleanseHalf: true,
      stunImmuneMs: scaleByRank(1800, 300, rank),
      allyRadius: scaleByRank(12, 1.5, rank),
      allySpeedPct: scaleByRank(12, 2, rank),
      allyRageGain: 12,
      expBonusPct: scaleByRank(15, 5, rank),
    }),
  },

  // 2. girl — Học sinh nữ
  {
    id: "girl-passive",
    avatarId: "girl",
    slot: "passive",
    keyLabel: "",
    name: "Bước Nhẹ Gió Mai",
    shortLabel: "Gió mai",
    fxType: "blossom-breeze",
    description:
      "Kéo dài hiệu lực bùa tăng tốc và giảm nhẹ thời gian hồi chiêu kỹ năng.",
    buildStats: (rank) => ({
      charmBonusPct: scaleByRank(12, 5, rank),
      cooldownReducePct: scaleByRank(5, 3, rank),
    }),
  },
  {
    id: "girl-active1",
    avatarId: "girl",
    slot: "active1",
    keyLabel: "Q",
    name: "Nơ Lụa Lướt Gió",
    shortLabel: "Lướt gió",
    fxType: "ribbon-evade",
    description:
      "Lách né linh hoạt sang hướng rẽ hoặc phía trước, kháng làm chậm tạm thời.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(7000, 9800 - (rank - 1) * 550),
      durationMs: scaleByRank(2400, 300, rank),
      speedPct: scaleByRank(16, 3, rank),
      dashMeters: scaleByRank(4.2, 0.7, rank),
      lateralEvade: true,
      slowImmune: true,
    }),
  },
  {
    id: "girl-active2",
    avatarId: "girl",
    slot: "active2",
    keyLabel: "E",
    name: "Hương Hoa Sông Hương",
    shortLabel: "Hương hoa",
    fxType: "petal-ring",
    description:
      "Mở vùng hào quang hoa mai tăng tốc đồng minh, giảm hồi chiêu và làm chậm đối thủ.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(11000, 14500 - (rank - 1) * 700),
      durationMs: scaleByRank(4000, 400, rank),
      zoneRadius: scaleByRank(10, 1.4, rank),
      zoneDurationMs: scaleByRank(3500, 400, rank),
      allySpeedPct: scaleByRank(14, 2.5, rank),
      allyCooldownTrimMs: scaleByRank(900, 250, rank),
      enemySlowMs: scaleByRank(1200, 250, rank),
    }),
  },
  {
    id: "girl-rage",
    avatarId: "girl",
    slot: "rage",
    keyLabel: "R",
    name: "Vũ Điệu Hoa Mai Huế",
    shortLabel: "Hoa Mai",
    fxType: "mai-blossom-storm",
    description:
      "Bùng nổ Nộ: thanh tẩy choáng/chậm cho mình và đồng đội, hút ngọc & bùa từ xa.",
    buildStats: (rank) => ({
      durationMs: scaleByRank(6200, 600, rank),
      speedPct: scaleByRank(20, 3, rank),
      cleanseSelfAndAllies: true,
      allyRadius: scaleByRank(14, 1.5, rank),
      allySpeedPct: scaleByRank(16, 2, rank),
      magnetRadius: scaleByRank(4.0, 0.8, rank),
      expBonusPct: scaleByRank(18, 5, rank),
    }),
  },

  // 3. dog — Chú chó con
  {
    id: "dog-passive",
    avatarId: "dog",
    slot: "passive",
    keyLabel: "",
    name: "Khứu Giác Thính Nhạy",
    shortLabel: "Thính nhạy",
    fxType: "scent-trail",
    description:
      "Tăng tầm hút Bùa Tốc Độ / Ngọc Di Sản và rút ngắn hồi nhảy đi bộ.",
    buildStats: (rank) => ({
      pickupBonus: scaleByRank(1.4, 0.45, rank),
      jumpCooldownMult: Math.max(0.68, 0.9 - (rank - 1) * 0.05),
      turnGripBonus: true,
    }),
  },
  {
    id: "dog-active1",
    avatarId: "dog",
    slot: "active1",
    keyLabel: "Q",
    name: "Vọt Chân Siêu Tốc",
    shortLabel: "Vọt chân",
    fxType: "paw-dash",
    description:
      "Phóng vọt lên phía trước kèm cú tăng tốc dũng mãnh và mở rộng tầm nhặt.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(6800, 9500 - (rank - 1) * 550),
      durationMs: scaleByRank(2500, 320, rank),
      speedPct: scaleByRank(19, 3, rank),
      dashMeters: scaleByRank(5.0, 0.85, rank),
      pickupBonus: scaleByRank(1.5, 0.35, rank),
    }),
  },
  {
    id: "dog-active2",
    avatarId: "dog",
    slot: "active2",
    keyLabel: "E",
    name: "Tiếng Sủa Vang Phố",
    shortLabel: "Sủa vang",
    fxType: "sonic-bark",
    description:
      "Phát sóng âm đẩy lùi, làm chậm đối thủ gần và kích lệ đồng minh quanh mình.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(10000, 13200 - (rank - 1) * 650),
      durationMs: scaleByRank(3000, 350, rank),
      sonicRadius: scaleByRank(8.5, 1.2, rank),
      pushRadius: scaleByRank(8.5, 1.2, rank),
      enemySlowMs: scaleByRank(1400, 280, rank),
      allyRadius: scaleByRank(10, 1, rank),
      allyRageGain: scaleByRank(8, 2, rank),
    }),
  },
  {
    id: "dog-rage",
    avatarId: "dog",
    slot: "rage",
    keyLabel: "R",
    name: "Cún Thần Hộ Mệnh",
    shortLabel: "Hộ mệnh",
    fxType: "golden-hound",
    description:
      "Bùng nổ Nộ: miễn nhiễm choáng/chậm, tự động gom vật phẩm ở khoảng cách xa.",
    buildStats: (rank) => ({
      durationMs: scaleByRank(6200, 600, rank),
      speedPct: scaleByRank(24, 3, rank),
      stunImmune: true,
      slowImmune: true,
      magnetRadius: scaleByRank(4.5, 0.9, rank),
      autoCollectRadius: scaleByRank(5.5, 0.8, rank),
      orbRewardPct: scaleByRank(15, 5, rank),
    }),
  },

  // 4. cat — Chú mèo vàng
  {
    id: "cat-passive",
    avatarId: "cat",
    slot: "passive",
    keyLabel: "",
    name: "Thân Pháp Mềm Dẻo",
    shortLabel: "Thân pháp",
    fxType: "feline-grace",
    description:
      "Vào cua bám đường chắc hơn, giảm hồi nhảy và giảm thời gian choáng khi va chạm.",
    buildStats: (rank) => ({
      turnGripBonus: true,
      jumpCooldownMult: Math.max(0.65, 0.88 - (rank - 1) * 0.05),
      stunDurationMult: Math.max(0.55, 0.85 - (rank - 1) * 0.07),
      moveRagePct: scaleByRank(8, 3, rank),
    }),
  },
  {
    id: "cat-active1",
    avatarId: "cat",
    slot: "active1",
    keyLabel: "Q",
    name: "Bước Nhảy Mèo Mướp",
    shortLabel: "Nhảy vọt",
    fxType: "cat-leap",
    description:
      "Lướt né nhanh qua các khúc cua hẹp, tăng tốc tức thì trong vài giây.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(6500, 9200 - (rank - 1) * 550),
      durationMs: scaleByRank(2300, 300, rank),
      speedPct: scaleByRank(20, 3, rank),
      dashMeters: scaleByRank(4.8, 0.8, rank),
      lateralEvade: true,
    }),
  },
  {
    id: "cat-active2",
    avatarId: "cat",
    slot: "active2",
    keyLabel: "E",
    name: "Móng Vuốt Thoát Hiểm",
    shortLabel: "Thoát hiểm",
    fxType: "amber-reflex",
    description:
      "Giải nửa thời gian choáng/chậm, bật khiên phản xạ né đòn và tăng tốc.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(9800, 12800 - (rank - 1) * 600),
      durationMs: scaleByRank(3200, 400, rank),
      cleanseHalf: true,
      shieldHits: 1,
      counterSpeedPct: scaleByRank(18, 3, rank),
      counterDurationMs: 2000,
    }),
  },
  {
    id: "cat-rage",
    avatarId: "cat",
    slot: "rage",
    keyLabel: "R",
    name: "Mèo Vàng Siêu Phàm",
    shortLabel: "Siêu phàm",
    fxType: "solar-cat",
    description:
      "Bùng nổ Nộ: tốc độ tối đa, thanh tẩy hoàn toàn bất lợi và kháng va chạm giao thông.",
    buildStats: (rank) => ({
      durationMs: scaleByRank(6000, 550, rank),
      speedPct: scaleByRank(26, 3.5, rank),
      cleanseAll: true,
      trafficImmune: true,
      slowImmune: true,
      expBonusPct: scaleByRank(15, 5, rank),
    }),
  },

  // 5. ao-dai-woman — Nữ sinh áo dài
  {
    id: "aodai-passive",
    avatarId: "ao-dai-woman",
    slot: "passive",
    keyLabel: "",
    name: "Duyên Dáng Cố Đô",
    shortLabel: "Duyên dáng",
    fxType: "silk-grace",
    description:
      "Tăng thêm EXP và Xu khi ghé thăm địa danh văn hóa và dạo sông Hương.",
    buildStats: (rank) => ({
      expBonusPct: scaleByRank(10, 4, rank),
      landmarkCoinPct: scaleByRank(15, 6, rank),
      charmBonusPct: scaleByRank(8, 3, rank),
    }),
  },
  {
    id: "aodai-active1",
    avatarId: "ao-dai-woman",
    slot: "active1",
    keyLabel: "Q",
    name: "Tà Áo Tung Bay",
    shortLabel: "Áo bay",
    fxType: "silk-glide",
    description:
      "Lướt nhẹ thanh thoát và giải nửa thời gian làm chậm hoặc choáng.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(7600, 10600 - (rank - 1) * 600),
      durationMs: scaleByRank(2800, 350, rank),
      speedPct: scaleByRank(16, 3, rank),
      cleanseHalf: true,
      slowImmune: true,
    }),
  },
  {
    id: "aodai-active2",
    avatarId: "ao-dai-woman",
    slot: "active2",
    keyLabel: "E",
    name: "Nón Bài Thơ Che Chở",
    shortLabel: "Nón thơ",
    fxType: "poem-shield",
    description:
      "Bật lá chắn nón lá và lan tỏa vệt hoa cúc tăng tốc cho bạn đồng hành.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(10800, 14200 - (rank - 1) * 700),
      durationMs: scaleByRank(3800, 400, rank),
      shieldHits: rank >= 5 ? 2 : 1,
      daisyTrailRadius: scaleByRank(10, 1.2, rank),
      allySpeedPct: scaleByRank(13, 2.5, rank),
      counterSpeedPct: scaleByRank(15, 2.5, rank),
      counterDurationMs: 1800,
    }),
  },
  {
    id: "aodai-rage",
    avatarId: "ao-dai-woman",
    slot: "rage",
    keyLabel: "R",
    name: "Sen Vàng Hương Giang",
    shortLabel: "Sen vàng",
    fxType: "lotus-bloom",
    description:
      "Bùng nổ Nộ: giải trừ mọi bất lợi cho đồng đội, nhân thưởng Ngọc Di Sản & Nộ.",
    buildStats: (rank) => ({
      durationMs: scaleByRank(6500, 600, rank),
      speedPct: scaleByRank(20, 3, rank),
      cleanseSelfAndAllies: true,
      allyRadius: scaleByRank(14, 1.5, rank),
      allySpeedPct: scaleByRank(15, 2, rank),
      allyRageGain: scaleByRank(10, 2, rank),
      orbRewardPct: scaleByRank(25, 6, rank),
      coinBonusPct: scaleByRank(15, 5, rank),
    }),
  },

  // 6. cow — Chú bò vàng
  {
    id: "cow-passive",
    avatarId: "cow",
    slot: "passive",
    keyLabel: "",
    name: "Bước Chân Vững Chãi",
    shortLabel: "Vững chãi",
    fxType: "steady-hoof",
    description:
      "Giảm sâu thời gian choáng khi va chạm và tăng lượng EXP nhận được.",
    buildStats: (rank) => ({
      stunDurationMult: Math.max(0.45, 0.8 - (rank - 1) * 0.08),
      expBonusPct: scaleByRank(8, 3, rank),
      pedestrianBumpImmune: rank >= 3,
    }),
  },
  {
    id: "cow-active1",
    avatarId: "cow",
    slot: "active1",
    keyLabel: "Q",
    name: "Húc Lao Phong Ba",
    shortLabel: "Húc lao",
    fxType: "horn-charge",
    description:
      "Lao mạnh về phía trước, húc văng đối thủ cản đường và miễn choáng giao thông.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(8000, 11000 - (rank - 1) * 650),
      durationMs: scaleByRank(2600, 350, rank),
      speedPct: scaleByRank(18, 3, rank),
      dashMeters: scaleByRank(4.6, 0.75, rank),
      pushRadius: scaleByRank(6.5, 0.8, rank),
      enemySlowMs: scaleByRank(1100, 250, rank),
      trafficImmune: true,
    }),
  },
  {
    id: "cow-active2",
    avatarId: "cow",
    slot: "active2",
    keyLabel: "E",
    name: "Tiếng Chuông Bền Sức",
    shortLabel: "Chuông cổ",
    fxType: "bronze-bell",
    description:
      "Rung chuông tạo lá chắn cứng cáp, miễn nhiễm choáng và hồi Nộ cho đồng đội.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(11000, 14500 - (rank - 1) * 700),
      durationMs: scaleByRank(4200, 450, rank),
      shieldHits: rank >= 3 ? 2 : 1,
      stunImmune: true,
      allyRadius: scaleByRank(10, 1.2, rank),
      allyRageGain: scaleByRank(10, 2.5, rank),
    }),
  },
  {
    id: "cow-rage",
    avatarId: "cow",
    slot: "rage",
    keyLabel: "R",
    name: "Kim Ngưu Trấn Thành",
    shortLabel: "Kim Ngưu",
    fxType: "golden-bull",
    description:
      "Bùng nổ Nộ: tạo sóng xung kích hất tung đối thủ và càn lướt không thể cản phá.",
    buildStats: (rank) => ({
      durationMs: scaleByRank(6500, 600, rank),
      speedPct: scaleByRank(22, 3, rank),
      cleanseAll: true,
      stunImmune: true,
      slowImmune: true,
      trafficImmune: true,
      shockwaveRadius: scaleByRank(9.5, 1.2, rank),
      enemySlowMs: scaleByRank(1600, 300, rank),
      coinBonusPct: scaleByRank(15, 5, rank),
    }),
  },

  // 7. buffalo — Chú trâu đen
  {
    id: "buffalo-passive",
    avatarId: "buffalo",
    slot: "passive",
    keyLabel: "",
    name: "Da Đồng Mình Sắt",
    shortLabel: "Mình sắt",
    fxType: "iron-hide",
    description:
      "Miễn va chạm nhẹ với người đi bộ và tích Nộ nhanh khi di chuyển đường dài.",
    buildStats: (rank) => ({
      pedestrianBumpImmune: true,
      stunDurationMult: Math.max(0.4, 0.78 - (rank - 1) * 0.09),
      moveRagePct: scaleByRank(12, 5, rank),
    }),
  },
  {
    id: "buffalo-active1",
    avatarId: "buffalo",
    slot: "active1",
    keyLabel: "Q",
    name: "Trâu Rừng Xung Phong",
    shortLabel: "Xung phong",
    fxType: "stampede-rush",
    description:
      "Bứt tốc mạnh mẽ và miễn nhiễm mọi choáng giao thông trong lúc xung phong.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(8200, 11400 - (rank - 1) * 650),
      durationMs: scaleByRank(3000, 400, rank),
      speedPct: scaleByRank(20, 3, rank),
      dashMeters: scaleByRank(4.4, 0.75, rank),
      trafficImmune: true,
      stunImmune: true,
    }),
  },
  {
    id: "buffalo-active2",
    avatarId: "buffalo",
    slot: "active2",
    keyLabel: "E",
    name: "Giậm Đất Chấn Động",
    shortLabel: "Chấn động",
    fxType: "earth-stomp",
    description:
      "Tạo địa chấn làm chậm và đẩy lùi đối thủ xung quanh, kèm lá chắn hộ thể.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(11500, 15000 - (rank - 1) * 750),
      durationMs: scaleByRank(3500, 400, rank),
      shockwaveRadius: scaleByRank(9.0, 1.3, rank),
      enemySlowMs: scaleByRank(1500, 300, rank),
      shieldHits: rank >= 4 ? 2 : 1,
      counterSpeedPct: scaleByRank(12, 2.5, rank),
      counterDurationMs: 1800,
    }),
  },
  {
    id: "buffalo-rage",
    avatarId: "buffalo",
    slot: "rage",
    keyLabel: "R",
    name: "Huyền Vũ Phá Trận",
    shortLabel: "Phá trận",
    fxType: "obsidian-titan",
    description:
      "Bùng nổ Nộ: hóa thân bất khuất, giải trừ mọi khống chế và tạo xung chấn lớn.",
    buildStats: (rank) => ({
      durationMs: scaleByRank(6800, 650, rank),
      speedPct: scaleByRank(22, 3, rank),
      cleanseAll: true,
      stunImmune: true,
      slowImmune: true,
      trafficImmune: true,
      shieldHits: 2,
      shockwaveRadius: scaleByRank(11, 1.5, rank),
      enemySlowMs: scaleByRank(1800, 300, rank),
      expBonusPct: scaleByRank(15, 5, rank),
    }),
  },

  // 8. scholar — Thầy đồ
  {
    id: "scholar-passive",
    avatarId: "scholar",
    slot: "passive",
    keyLabel: "",
    name: "Minh Triết Cố Đô",
    shortLabel: "Minh triết",
    fxType: "ink-wisdom",
    description:
      "Giảm mạnh hồi chiêu kỹ năng, tăng lượng EXP và Xu nhận được từ mọi hoạt động.",
    buildStats: (rank) => ({
      cooldownReducePct: scaleByRank(8, 3.5, rank),
      expBonusPct: scaleByRank(12, 4, rank),
      landmarkCoinPct: scaleByRank(12, 5, rank),
    }),
  },
  {
    id: "scholar-active1",
    avatarId: "scholar",
    slot: "active1",
    keyLabel: "Q",
    name: "Bút Lông Điểm Tốc",
    shortLabel: "Điểm tốc",
    fxType: "calligraphy-ink",
    description:
      "Vung bút mực tăng tốc bản thân, thu hút ngọc quanh người và nhận thêm Xu dạo phố.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(7800, 10800 - (rank - 1) * 600),
      durationMs: scaleByRank(3000, 350, rank),
      speedPct: scaleByRank(16, 3, rank),
      pickupBonus: scaleByRank(2.0, 0.5, rank),
      bonusCoinOnCast: scaleByRank(4, 2, rank),
    }),
  },
  {
    id: "scholar-active2",
    avatarId: "scholar",
    slot: "active2",
    keyLabel: "E",
    name: "Trận Đồ Bát Quái",
    shortLabel: "Bát quái",
    fxType: "imperial-seal",
    description:
      "Trải ấn trận hỗ trợ: giải bất lợi, rút ngắn hồi chiêu đồng đội và làm chậm kẻ đuổi.",
    buildStats: (rank) => ({
      cooldownMs: Math.max(11200, 14800 - (rank - 1) * 700),
      durationMs: scaleByRank(4200, 450, rank),
      zoneRadius: scaleByRank(11, 1.5, rank),
      zoneDurationMs: scaleByRank(3800, 450, rank),
      allySpeedPct: scaleByRank(14, 2.5, rank),
      allyCooldownTrimMs: scaleByRank(1200, 300, rank),
      enemySlowMs: scaleByRank(1400, 300, rank),
      cleanseHalf: true,
    }),
  },
  {
    id: "scholar-rage",
    avatarId: "scholar",
    slot: "rage",
    keyLabel: "R",
    name: "Kim Bảng Đề Danh",
    shortLabel: "Kim Bảng",
    fxType: "imperial-decree",
    description:
      "Bùng nổ Nộ: thanh tẩy toàn đội, gom ngọc diện rộng và tăng vọt EXP + Xu thưởng.",
    buildStats: (rank) => ({
      durationMs: scaleByRank(6800, 650, rank),
      speedPct: scaleByRank(21, 3, rank),
      cleanseSelfAndAllies: true,
      allyRadius: scaleByRank(15, 1.6, rank),
      allySpeedPct: scaleByRank(16, 2, rank),
      allyCooldownTrimMs: scaleByRank(1500, 350, rank),
      magnetRadius: scaleByRank(4.5, 0.8, rank),
      autoCollectRadius: scaleByRank(6.0, 0.8, rank),
      expBonusPct: scaleByRank(25, 6, rank),
      coinBonusPct: scaleByRank(25, 6, rank),
      orbRewardPct: scaleByRank(20, 6, rank),
    }),
  },
]);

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
