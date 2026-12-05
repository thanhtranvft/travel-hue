import { cleanAvatarId, DEFAULT_AVATAR_ID } from "../network/protocol.js";

export const SKILL_MIN_RANK = 1;
export const SKILL_MAX_RANK = 5;

export const SKILL_UPGRADE_COSTS = Object.freeze({
  2: 40,
  3: 90,
  4: 160,
  5: 250,
});

export const SKILL_SLOTS = Object.freeze([
  "passive",
  "active1",
  "active2",
  "rage",
]);

export const ACTIVE_SKILL_SLOTS = Object.freeze([
  "active1",
  "active2",
  "rage",
]);

export const SKILL_SLOT_INDEX = Object.freeze({
  passive: 0,
  active1: 1,
  active2: 2,
  rage: 3,
});

export const SKILL_SLOT_KEYS = Object.freeze({
  passive: "",
  active1: "Q",
  active2: "E",
  rage: "R",
});

export const RAGE_CONFIG = Object.freeze({
  max: 100,
  moveRatePerSec: 1.2,
  minMoveSpeed: 2.5,
  activeCastGain: 10,
  interactionGain: 18,
  orbGains: Object.freeze({
    lotus: 6,
    lantern: 12,
    seal: 22,
  }),
  charmGains: Object.freeze({
    10: 6,
    20: 12,
    30: 12,
    100: 22,
  }),
  partyBoxGain: 22,
});

function buildRanks(freeRoamSpec, tagChaseSpec) {
  const ranks = [];
  for (let i = 0; i < SKILL_MAX_RANK; i++) {
    const pick = (spec) => {
      const out = {};
      for (const [k, v] of Object.entries(spec || {})) {
        out[k] = Array.isArray(v) ? v[Math.min(i, v.length - 1)] : v;
      }
      return Object.freeze(out);
    };
    ranks.push(
      Object.freeze({
        rank: i + 1,
        freeRoam: pick(freeRoamSpec),
        tagChase: pick(tagChaseSpec),
      }),
    );
  }
  return Object.freeze(ranks);
}

const RAW_CHARACTER_SKILL_KITS = {
  boy: {
    avatarId: "boy",
    archetype: "Xung kích & Bứt tốc",
    accentColor: "#e64f48",
    secondaryColor: "#ffd26b",
    skills: [
      {
        id: "boy:passive",
        slotKey: "passive",
        slot: 0,
        keyLabel: "",
        name: "Bước Chân Khăn Quàng",
        shortLabel: "Bứt đà",
        fxType: "ember-stride",
        summary:
          "Chạy hoặc đạp liên tục >2.5s giúp tăng tốc độ và tích Nộ từ quãng đường nhanh hơn.",
        ranks: buildRanks(
          {
            speedBonusPct: [6, 7.5, 9, 10.5, 12],
            moveRagePct: [15, 19, 22, 26, 30],
            sustainedDelayMs: 2500,
          },
          {
            speedBonusPct: [4, 5, 6, 7, 8],
            moveRagePct: [12, 15, 18, 21, 25],
            sustainedDelayMs: 2500,
          },
        ),
      },
      {
        id: "boy:active1",
        slotKey: "active1",
        slot: 1,
        keyLabel: "Q",
        name: "Nước Rút Sân Trường",
        shortLabel: "Nước rút",
        fxType: "crimson-dash",
        summary:
          "Bứt tốc mạnh và tạo đà tức thì ngay cả khi đang đứng yên.",
        ranks: buildRanks(
          {
            cooldownMs: [14000, 13000, 12000, 11000, 10000],
            durationMs: [3200, 3500, 3800, 4100, 4400],
            speedPct: [24, 26, 28, 30, 32],
            instantKickSpeed: 6.2,
          },
          {
            cooldownMs: [15000, 14000, 13000, 12000, 11500],
            durationMs: [2800, 3000, 3200, 3400, 3600],
            speedPct: [15, 16, 17, 18, 19],
            instantKickSpeed: 5.8,
          },
        ),
      },
      {
        id: "boy:active2",
        slotKey: "active2",
        slot: 2,
        keyLabel: "E",
        name: "Lướt Gió Ba Lô",
        shortLabel: "Lướt gió",
        fxType: "wind-lunge",
        summary:
          "Vọt nhanh về phía trước và giảm một nửa thời gian làm chậm hoặc choáng đang có.",
        ranks: buildRanks(
          {
            cooldownMs: [18000, 17000, 16000, 15000, 14000],
            durationMs: 700,
            dashMeters: [5.5, 6.0, 6.5, 7.0, 7.5],
            cleanseHalf: true,
          },
          {
            cooldownMs: [18000, 17000, 16000, 15000, 14500],
            durationMs: 700,
            dashMeters: [4.2, 4.5, 4.8, 5.1, 5.4],
            cleanseHalf: true,
          },
        ),
      },
      {
        id: "boy:rage",
        slotKey: "rage",
        slot: 3,
        keyLabel: "R",
        name: "Nhịp Trống Đội Viên",
        shortLabel: "Trống đội",
        fxType: "drum-blaze",
        summary:
          "Tỏa hào quang đỏ-vàng: tăng tốc mạnh, tự hút Ngọc/Bùa và truyền tốc cho đồng đội gần bên.",
        ranks: buildRanks(
          {
            durationMs: [6000, 6600, 7200, 7900, 8500],
            speedPct: [28, 28.5, 29.5, 30.5, 32],
            magnetRadius: [6.0, 6.3, 6.6, 6.8, 7.0],
            allyRadius: 8,
            allySpeedPct: [13, 14, 15, 16, 17],
          },
          {
            durationMs: [5000, 5400, 5800, 6200, 6600],
            speedPct: [18, 19, 20, 21, 22],
            magnetRadius: 0,
            allyRadius: 8,
            allySpeedPct: [10, 11, 12, 13, 14],
          },
        ),
      },
    ],
  },
  girl: {
    avatarId: "girl",
    archetype: "Nhịp điệu & Hỗ trợ",
    accentColor: "#f06e9c",
    secondaryColor: "#ffd6e6",
    skills: [
      {
        id: "girl:passive",
        slotKey: "passive",
        slot: 0,
        keyLabel: "",
        name: "Nhịp Nhảy Sân Trường",
        shortLabel: "Nhịp nhảy",
        fxType: "ribbon-hop",
        summary:
          "Giảm hồi chiêu nhảy khi đi bộ và mỗi cú nhảy mượt cộng thêm Nộ.",
        ranks: buildRanks(
          {
            jumpCooldownPct: [15, 19, 22, 26, 30],
            jumpRage: [4, 4.5, 5, 5.5, 6],
          },
          {
            jumpCooldownPct: [12, 15, 18, 21, 24],
            jumpRage: [3, 3.5, 4, 4.5, 5],
          },
        ),
      },
      {
        id: "girl:active1",
        slotKey: "active1",
        slot: 1,
        keyLabel: "Q",
        name: "Bật Nhảy Dây Thừng",
        shortLabel: "Nhảy dây",
        fxType: "petal-hop",
        summary:
          "Bật nhảy theo luồng gió đẩy tiến, tăng tốc độ và mở rộng tầm nhặt Ngọc.",
        ranks: buildRanks(
          {
            cooldownMs: [13000, 12100, 11200, 10300, 9500],
            durationMs: [3500, 3700, 3900, 4100, 4300],
            speedPct: [20, 22, 24, 26, 28],
            pickupBonus: 2.0,
            leapImpulse: true,
          },
          {
            cooldownMs: [14500, 13600, 12700, 11800, 11000],
            durationMs: [3000, 3200, 3400, 3600, 3800],
            speedPct: [14, 15, 16, 17, 18],
            pickupBonus: 0.8,
            leapImpulse: true,
          },
        ),
      },
      {
        id: "girl:active2",
        slotKey: "active2",
        slot: 2,
        keyLabel: "E",
        name: "Nơ Hồng Cổ Vũ",
        shortLabel: "Cổ vũ",
        fxType: "cheer-wave",
        summary:
          "Tỏa sóng cổ vũ tăng tốc cho bản thân và bạn gần bên, đồng thời tặng Nộ cho bạn.",
        ranks: buildRanks(
          {
            cooldownMs: [18000, 17000, 16000, 15000, 14000],
            durationMs: 4000,
            speedPct: [14, 15.5, 17, 18.5, 20],
            allyRadius: [8, 8.8, 9.5, 10.2, 11],
            allySpeedPct: [14, 15.5, 17, 18.5, 20],
            allyRageGain: 10,
          },
          {
            cooldownMs: [18000, 17000, 16000, 15000, 14500],
            durationMs: 3600,
            speedPct: [12, 13, 14, 15, 16],
            allyRadius: [8, 8.5, 9, 9.5, 10],
            allySpeedPct: [12, 13, 14, 15, 16],
            allyRageGain: 5,
          },
        ),
      },
      {
        id: "girl:rage",
        slotKey: "rage",
        slot: 3,
        keyLabel: "R",
        name: "Vũ Điệu Hoa Phượng",
        shortLabel: "Hoa phượng",
        fxType: "phoenix-petals",
        summary:
          "Mưa cánh phượng: tăng tốc, nhận 1 lớp khiên chặn va chạm và thưởng thêm EXP/Xu từ Ngọc.",
        ranks: buildRanks(
          {
            durationMs: [6000, 6500, 7000, 7500, 8000],
            speedPct: [25, 26, 27, 28, 29],
            shieldHits: 1,
            orbRewardPct: [20, 24, 28, 32, 36],
          },
          {
            durationMs: [5000, 5400, 5800, 6200, 6600],
            speedPct: [18, 19, 20, 21, 22],
            shieldHits: 1,
            orbRewardPct: 15,
          },
        ),
      },
    ],
  },
  dog: {
    avatarId: "dog",
    archetype: "Thợ săn Ngọc & Đánh hơi",
    accentColor: "#f3a84f",
    secondaryColor: "#ffe8a6",
    skills: [
      {
        id: "dog:passive",
        slotKey: "passive",
        slot: 0,
        keyLabel: "",
        name: "Khứu Giác Siêu Thính",
        shortLabel: "Đánh hơi",
        fxType: "scent-sense",
        summary:
          "Tăng mạnh bán kính nhặt Ngọc & Bùa và làm sáng Ngọc hiếm ở gần.",
        ranks: buildRanks(
          {
            pickupBonus: [1.2, 1.6, 2.0, 2.4, 2.8],
            highlightRare: true,
          },
          {
            pickupBonus: [0.5, 0.7, 0.9, 1.1, 1.3],
            highlightRare: true,
          },
        ),
      },
      {
        id: "dog:active1",
        slotKey: "active1",
        slot: 1,
        keyLabel: "Q",
        name: "Đánh Hơi Báu Vật",
        shortLabel: "Tìm báu vật",
        fxType: "scent-beacon",
        summary:
          "Hiện tia dẫn hướng tới Ngọc hiếm, Bùa hoặc Hộp Quà gần nhất kèm tăng tốc chạy.",
        ranks: buildRanks(
          {
            cooldownMs: [15000, 14000, 13000, 12000, 11000],
            durationMs: [7000, 7800, 8500, 9200, 10000],
            speedPct: [15, 17, 19, 20.5, 22],
            beaconMode: "loot",
          },
          {
            cooldownMs: [15000, 14000, 13000, 12200, 11500],
            durationMs: [6000, 6500, 7000, 7500, 8000],
            speedPct: [12, 13.5, 15, 16, 17],
            beaconMode: "loot",
          },
        ),
      },
      {
        id: "dog:active2",
        slotKey: "active2",
        slot: 2,
        keyLabel: "E",
        name: "Cú Vồ Tinh Nghịch",
        shortLabel: "Cú vồ",
        fxType: "puppy-pounce",
        summary:
          "Lao ngắn về phía trước và gom toàn bộ Ngọc/Bùa trong tầm.",
        ranks: buildRanks(
          {
            cooldownMs: [16000, 15000, 14000, 13000, 12000],
            durationMs: 700,
            dashMeters: 3.6,
            autoCollectRadius: [4.5, 4.9, 5.3, 5.7, 6.0],
          },
          {
            cooldownMs: [16500, 15500, 14500, 13800, 13000],
            durationMs: 700,
            dashMeters: 3.2,
            autoCollectRadius: [2.8, 3.0, 3.2, 3.4, 3.6],
          },
        ),
      },
      {
        id: "dog:rage",
        slotKey: "rage",
        slot: 3,
        keyLabel: "R",
        name: "Cơn Lốc Cún Con",
        shortLabel: "Cơn lốc",
        fxType: "golden-whirlwind",
        summary:
          "Lốc xoáy vàng tăng tốc, nhân đôi tầm nhặt Ngọc và nhận thêm +50% EXP & Xu từ Ngọc.",
        ranks: buildRanks(
          {
            durationMs: [6000, 6500, 7000, 7500, 8000],
            speedPct: [26, 27, 28, 29, 30],
            magnetRadius: [6.5, 6.8, 7.0, 7.3, 7.5],
            orbRewardPct: [50, 55, 60, 65, 70],
          },
          {
            durationMs: [5000, 5400, 5800, 6200, 6600],
            speedPct: [18, 19, 20, 21, 22],
            magnetRadius: 0,
            pickupBonus: 1.5,
            orbRewardPct: 25,
          },
        ),
      },
    ],
  },
  cat: {
    avatarId: "cat",
    archetype: "Linh hoạt & Né tránh",
    accentColor: "#ff9b3d",
    secondaryColor: "#ffe2aa",
    skills: [
      {
        id: "cat:passive",
        slotKey: "passive",
        slot: 0,
        keyLabel: "",
        name: "Mèo Mướp Nhanh Nhẹn",
        shortLabel: "Nhanh nhẹn",
        fxType: "cat-agility",
        summary:
          "Giảm mạnh thời gian choáng khi va chạm và kéo dài thời lượng Bùa tốc độ.",
        ranks: buildRanks(
          {
            stunReducePct: [30, 36, 42, 48, 55],
            charmBonusPct: [10, 12.5, 15, 17.5, 20],
          },
          {
            stunReducePct: [20, 24, 28, 32, 36],
            charmBonusPct: [8, 10, 12, 14, 16],
          },
        ),
      },
      {
        id: "cat:active1",
        slotKey: "active1",
        slot: 1,
        keyLabel: "Q",
        name: "Bước Chân Mèo Nhẹ",
        shortLabel: "Lướt êm",
        fxType: "velvet-step",
        summary:
          "Lướt êm tăng tốc độ và giữ ổn định khi vào cua gấp.",
        ranks: buildRanks(
          {
            cooldownMs: [14000, 13000, 12000, 11000, 10000],
            durationMs: [3500, 3900, 4200, 4600, 5000],
            speedPct: [18, 20, 22, 24, 26],
            turnGripBonus: true,
          },
          {
            cooldownMs: [14500, 13600, 12700, 11800, 11000],
            durationMs: [3000, 3300, 3600, 3900, 4200],
            speedPct: [14, 15, 16, 17, 18],
            turnGripBonus: true,
          },
        ),
      },
      {
        id: "cat:active2",
        slotKey: "active2",
        slot: 2,
        keyLabel: "E",
        name: "Phản Xạ Bật Tường",
        shortLabel: "Bật né",
        fxType: "wall-reflex",
        summary:
          "Lách né nhanh theo hướng đang lái kèm trạng thái miễn nhiễm choáng va quẹt ngắn.",
        ranks: buildRanks(
          {
            cooldownMs: [17000, 16000, 15000, 14000, 13000],
            durationMs: [1500, 1700, 1900, 2050, 2200],
            dashMeters: 3.4,
            lateralEvade: true,
            stunImmuneMs: [1500, 1700, 1900, 2050, 2200],
          },
          {
            cooldownMs: [17500, 16500, 15500, 14800, 14000],
            durationMs: [1200, 1350, 1500, 1650, 1800],
            dashMeters: 3.0,
            lateralEvade: true,
            stunImmuneMs: [1200, 1350, 1500, 1650, 1800],
          },
        ),
      },
      {
        id: "cat:rage",
        slotKey: "rage",
        slot: 3,
        keyLabel: "R",
        name: "Ánh Mắt Hổ Phách",
        shortLabel: "Hổ phách",
        fxType: "amber-gaze",
        summary:
          "Phát sáng cam rực: tăng tốc mạnh, miễn nhiễm choáng giao thông và đánh dấu Ngọc Ấn / đối thủ trong 30m.",
        ranks: buildRanks(
          {
            durationMs: [6000, 6500, 7000, 7500, 8000],
            speedPct: [28, 28.5, 29, 29.5, 30],
            trafficImmune: true,
            revealRadius: 30,
          },
          {
            durationMs: [5000, 5400, 5800, 6200, 6600],
            speedPct: [19, 19.5, 20, 21, 22],
            trafficImmune: true,
            revealRadius: 30,
          },
        ),
      },
    ],
  },
  "ao-dai-woman": {
    avatarId: "ao-dai-woman",
    archetype: "Gió Sông Hương & Che chở",
    accentColor: "#9ee5d2",
    secondaryColor: "#fff4d9",
    skills: [
      {
        id: "ao-dai-woman:passive",
        slotKey: "passive",
        slot: 0,
        keyLabel: "",
        name: "Duyên Dáng Cố Đô",
        shortLabel: "Duyên cố đô",
        fxType: "grace-lotus",
        summary:
          "Kéo dài thời lượng bùa/buff và tăng thêm Xu Di Sản khi ghé địa danh & hoạt động ven sông.",
        ranks: buildRanks(
          {
            charmBonusPct: [15, 20, 25, 30, 35],
            landmarkCoinPct: [10, 14, 18, 21, 25],
          },
          {
            charmBonusPct: [10, 13, 16, 19, 22],
            landmarkCoinPct: [10, 12, 14, 16, 20],
          },
        ),
      },
      {
        id: "ao-dai-woman:active1",
        slotKey: "active1",
        slot: 1,
        keyLabel: "Q",
        name: "Gió Nón Lá",
        shortLabel: "Gió nón",
        fxType: "conical-breeze",
        summary:
          "Thổi luồng gió mát tăng tốc cho bản thân và bạn đồng hành trong bán kính.",
        ranks: buildRanks(
          {
            cooldownMs: [16000, 15000, 14000, 13000, 12000],
            durationMs: [4000, 4400, 4800, 5100, 5500],
            speedPct: [16, 18, 20, 22, 24],
            allyRadius: [8, 8.8, 9.5, 10.2, 11],
            allySpeedPct: [14, 16, 18, 20, 22],
          },
          {
            cooldownMs: [16500, 15500, 14500, 13800, 13000],
            durationMs: [3400, 3700, 4000, 4300, 4500],
            speedPct: [13, 14, 15, 16, 17],
            allyRadius: [8, 8.5, 9, 9.5, 10],
            allySpeedPct: [12, 13, 14, 15, 16],
          },
        ),
      },
      {
        id: "ao-dai-woman:active2",
        slotKey: "active2",
        slot: 2,
        keyLabel: "E",
        name: "Tà Áo Che Nắng",
        shortLabel: "Áo che",
        fxType: "silk-ward",
        summary:
          "Tạo vòng nón lá bảo hộ: chặn 1 lần va chạm hoặc giảm mạnh hiệu ứng làm chậm.",
        ranks: buildRanks(
          {
            cooldownMs: [19000, 18000, 17000, 16000, 15000],
            durationMs: [4000, 4500, 5000, 5500, 6000],
            shieldHits: 1,
            slowResistPct: 60,
          },
          {
            cooldownMs: [20000, 19000, 18000, 17000, 16000],
            durationMs: [3500, 3800, 4100, 4400, 4700],
            shieldHits: 1,
            slowResistPct: 60,
          },
        ),
      },
      {
        id: "ao-dai-woman:rage",
        slotKey: "rage",
        slot: 3,
        keyLabel: "R",
        name: "Khúc Ca Tràng Tiền",
        shortLabel: "Hoa sen",
        fxType: "lotus-symphony",
        summary:
          "Sóng hoa sen 12m: tăng tốc, giải ngay choáng/chậm cho mình & bạn, cộng thêm Xu nhận được.",
        ranks: buildRanks(
          {
            durationMs: [6000, 6500, 7000, 7500, 8000],
            speedPct: [24, 25, 26, 27, 28],
            cleanseSelfAndAllies: true,
            zoneRadius: 12,
            coinBonusPct: [20, 24, 28, 32, 35],
          },
          {
            durationMs: [5000, 5400, 5800, 6200, 6600],
            speedPct: [17, 18, 19, 20, 21],
            cleanseSelfAndAllies: true,
            zoneRadius: 10,
            coinBonusPct: 15,
          },
        ),
      },
    ],
  },
  cow: {
    avatarId: "cow",
    archetype: "Bền bỉ & Chống đẩy lùi",
    accentColor: "#f6c95e",
    secondaryColor: "#fff1c2",
    skills: [
      {
        id: "cow:passive",
        slotKey: "passive",
        slot: 0,
        keyLabel: "",
        name: "Sức Bền Đồng Cỏ",
        shortLabel: "Sức bền",
        fxType: "meadow-stamina",
        summary:
          "Tích Nộ từ quãng đường nhanh hơn và giảm lực hất văng khi va quẹt.",
        ranks: buildRanks(
          {
            moveRagePct: [20, 25, 30, 35, 40],
            knockbackReducePct: [35, 41, 47, 54, 60],
          },
          {
            moveRagePct: [15, 19, 23, 27, 32],
            knockbackReducePct: [25, 30, 35, 40, 45],
          },
        ),
      },
      {
        id: "cow:active1",
        slotKey: "active1",
        slot: 1,
        keyLabel: "Q",
        name: "Tiếng Chuông Ngân Vang",
        shortLabel: "Chuông vàng",
        fxType: "golden-bell",
        summary:
          "Rung chuông giải choáng/chậm tức thì cho bản thân và tăng tốc độ di chuyển.",
        ranks: buildRanks(
          {
            cooldownMs: [15000, 14100, 13200, 12300, 11500],
            durationMs: [3500, 3800, 4100, 4500, 4800],
            speedPct: [18, 20, 22, 23.5, 25],
            cleanseAll: true,
            sonicRadius: [7, 7.8, 8.5, 9.2, 10],
          },
          {
            cooldownMs: [15500, 14600, 13700, 12800, 12000],
            durationMs: [3200, 3400, 3600, 3800, 4000],
            speedPct: [14, 15, 16, 17, 18],
            cleanseAll: true,
            sonicRadius: [6, 6.5, 7, 7.5, 8],
          },
        ),
      },
      {
        id: "cow:active2",
        slotKey: "active2",
        slot: 2,
        keyLabel: "E",
        name: "Vững Bước Tiến Lên",
        shortLabel: "Giáp đồng",
        fxType: "bronze-stride",
        summary:
          "Khoác giáp đồng giúp miễn nhiễm làm chậm và giữ đà qua các va chạm nhẹ.",
        ranks: buildRanks(
          {
            cooldownMs: [18000, 17000, 16000, 15000, 14000],
            durationMs: [4000, 4500, 5000, 5500, 6000],
            slowImmune: true,
            lightImpactImmune: true,
          },
          {
            cooldownMs: [18500, 17500, 16500, 15500, 14500],
            durationMs: [3500, 3900, 4300, 4700, 5000],
            slowImmune: true,
            lightImpactImmune: true,
          },
        ),
      },
      {
        id: "cow:rage",
        slotKey: "rage",
        slot: 3,
        keyLabel: "R",
        name: "Đại Lộ Vàng Rực",
        shortLabel: "Đại lộ vàng",
        fxType: "daisy-avenue",
        summary:
          "Hào quang nắng vàng: tăng tốc bền bỉ, hút Ngọc và mở vệt hoa cúc tăng tốc cho bạn đi sau.",
        ranks: buildRanks(
          {
            durationMs: [6500, 7100, 7700, 8300, 9000],
            speedPct: [24, 25, 26, 27, 28],
            magnetRadius: 5.5,
            daisyTrailRadius: 7,
            allySpeedPct: [12, 13, 14, 15, 16],
          },
          {
            durationMs: [5500, 5900, 6300, 6700, 7200],
            speedPct: [18, 18.5, 19, 20, 21],
            magnetRadius: 0,
            daisyTrailRadius: 7,
            allySpeedPct: [10, 11, 12, 13, 14],
          },
        ),
      },
    ],
  },
  buffalo: {
    avatarId: "buffalo",
    archetype: "Tiên phong & Phá cản",
    accentColor: "#57b7e8",
    secondaryColor: "#d6a45e",
    skills: [
      {
        id: "buffalo:passive",
        slotKey: "passive",
        slot: 0,
        keyLabel: "",
        name: "Thân Trâu Vững Chãi",
        shortLabel: "Vững chãi",
        fxType: "iron-hide",
        summary:
          "Miễn nhiễm choáng khi chạm nhẹ người đi bộ và giảm sâu thời gian choáng từ xe lớn.",
        ranks: buildRanks(
          {
            pedestrianBumpImmune: true,
            stunReducePct: [40, 46, 52, 58, 65],
          },
          {
            pedestrianBumpImmune: true,
            stunReducePct: [28, 33, 38, 43, 48],
          },
        ),
      },
      {
        id: "buffalo:active1",
        slotKey: "active1",
        slot: 1,
        keyLabel: "Q",
        name: "Húc Gió Mở Đường",
        shortLabel: "Mở đường",
        fxType: "horn-charge",
        summary:
          "Xung kích tăng tốc mạnh và hất nhẹ vật cản hoặc làm chậm đối thủ sát bên.",
        ranks: buildRanks(
          {
            cooldownMs: [16000, 15000, 14000, 13000, 12000],
            durationMs: [3000, 3300, 3600, 3900, 4200],
            speedPct: [22, 24, 26, 28, 30],
            pushRadius: 2.5,
          },
          {
            cooldownMs: [16500, 15500, 14500, 13700, 13000],
            durationMs: [2800, 3000, 3200, 3400, 3600],
            speedPct: [15, 16, 17, 18, 19],
            pushRadius: 2.5,
            enemySlowMs: 1200,
          },
        ),
      },
      {
        id: "buffalo:active2",
        slotKey: "active2",
        slot: 2,
        keyLabel: "E",
        name: "Kiên Cường Bất Khuất",
        shortLabel: "Khiên sừng",
        fxType: "horn-shield",
        summary:
          "Khiên sừng trâu chặn đứng 1 lần choáng va chạm và chuyển hóa thành bứt tốc 2s.",
        ranks: buildRanks(
          {
            cooldownMs: [20000, 18800, 17500, 16200, 15000],
            durationMs: [4000, 4500, 5000, 5500, 6000],
            shieldHits: 1,
            counterSpeedPct: 15,
            counterDurationMs: 2000,
          },
          {
            cooldownMs: [20000, 19000, 18000, 17000, 16000],
            durationMs: [3500, 3900, 4300, 4700, 5000],
            shieldHits: 1,
            counterSpeedPct: 15,
            counterDurationMs: 1800,
          },
        ),
      },
      {
        id: "buffalo:rage",
        slotKey: "rage",
        slot: 3,
        keyLabel: "R",
        name: "Trâu Đồng Xung Trận",
        shortLabel: "Xung trận",
        fxType: "bronze-shockwave",
        summary:
          "Khí thế lam-đồng: tăng tốc, miễn nhiễm mọi choáng/chậm và tung sóng xung kích 5m.",
        ranks: buildRanks(
          {
            durationMs: [6000, 6500, 7000, 7500, 8000],
            speedPct: [26, 27, 28, 29, 30],
            stunImmune: true,
            slowImmune: true,
            shockwaveRadius: 5,
            bonusCoinOnCast: 12,
          },
          {
            durationMs: [5000, 5400, 5800, 6200, 6600],
            speedPct: [18, 19, 20, 21, 22],
            stunImmune: true,
            slowImmune: true,
            shockwaveRadius: 5,
            enemySlowMs: 2200,
          },
        ),
      },
    ],
  },
  scholar: {
    avatarId: "scholar",
    archetype: "Định tâm & Tri thức",
    accentColor: "#f2c66d",
    secondaryColor: "#7dd3be",
    skills: [
      {
        id: "scholar:passive",
        slotKey: "passive",
        slot: 0,
        keyLabel: "",
        name: "Tâm Tĩnh Như Nước",
        shortLabel: "Tĩnh tâm",
        fxType: "calm-ink",
        summary:
          "Tăng EXP Di sản nhận được từ mọi nguồn và rút ngắn hồi chiêu Skill Chủ động.",
        ranks: buildRanks(
          {
            expBonusPct: [15, 19, 22, 26, 30],
            cooldownReducePct: [8, 10.5, 13, 15.5, 18],
          },
          {
            expBonusPct: [12, 15, 18, 21, 25],
            cooldownReducePct: [6, 8, 10, 12, 14],
          },
        ),
      },
      {
        id: "scholar:active1",
        slotKey: "active1",
        slot: 1,
        keyLabel: "Q",
        name: "Định Tâm An Thần",
        shortLabel: "Vòng mực",
        fxType: "ink-ward",
        summary:
          "Vòng mực bảo hộ chặn 1 lần va chạm giao thông và duy trì tốc độ ổn định.",
        ranks: buildRanks(
          {
            cooldownMs: [18000, 16800, 15500, 14200, 13000],
            durationMs: [4500, 5000, 5500, 6000, 6500],
            speedPct: [14, 16, 18, 20, 22],
            shieldHits: 1,
          },
          {
            cooldownMs: [18500, 17400, 16200, 15000, 14000],
            durationMs: [3800, 4200, 4600, 5000, 5400],
            speedPct: [12, 13, 14, 15, 16],
            shieldHits: 1,
          },
        ),
      },
      {
        id: "scholar:active2",
        slotKey: "active2",
        slot: 2,
        keyLabel: "E",
        name: "Thư Pháp Chỉ Lộ",
        shortLabel: "Ấn ký",
        fxType: "calligraphy-seal",
        summary:
          "Đặt ấn ký thư pháp trên đường trong 8s: tăng tốc cho mình & đồng đội, hoặc làm chậm đối thủ.",
        ranks: buildRanks(
          {
            cooldownMs: [18000, 17000, 16000, 15000, 14000],
            durationMs: 8000,
            zoneDurationMs: 8000,
            zoneRadius: 6,
            speedPct: [15, 16.5, 18, 19.5, 21],
            allySpeedPct: [15, 16.5, 18, 19.5, 21],
            enemySlowPct: 0,
          },
          {
            cooldownMs: [18500, 17500, 16500, 15500, 14500],
            durationMs: 7000,
            zoneDurationMs: 7000,
            zoneRadius: 5.5,
            speedPct: [12, 13, 14, 15, 16],
            allySpeedPct: [12, 13, 14, 15, 16],
            enemySlowPct: 20,
            enemySlowMs: 2600,
          },
        ),
      },
      {
        id: "scholar:rage",
        slotKey: "rage",
        slot: 3,
        keyLabel: "R",
        name: "Văn Miếu Khai Ấn",
        shortLabel: "Khai ấn",
        fxType: "imperial-seal",
        summary:
          "Ấn vàng-mực 9m: tăng tốc, cộng thêm EXP & Xu Di sản và rút ngắn 3s hồi chiêu cho bạn.",
        ranks: buildRanks(
          {
            durationMs: [6500, 7100, 7700, 8300, 9000],
            speedPct: [25, 26, 27, 28, 29],
            zoneRadius: 9,
            expBonusPct: [35, 38, 41, 44, 48],
            coinBonusPct: [35, 38, 41, 44, 48],
            allyCooldownTrimMs: 3000,
          },
          {
            durationMs: [5500, 5900, 6300, 6700, 7200],
            speedPct: [18, 19, 20, 21, 22],
            zoneRadius: 8,
            expBonusPct: 20,
            coinBonusPct: 20,
            allyCooldownTrimMs: 2500,
          },
        ),
      },
    ],
  },
};

export const CHARACTER_SKILL_KITS = Object.freeze(RAW_CHARACTER_SKILL_KITS);

export const SKILL_BY_ID = new Map();
for (const kit of Object.values(CHARACTER_SKILL_KITS)) {
  for (const skill of kit.skills) {
    SKILL_BY_ID.set(skill.id, {
      ...skill,
      avatarId: kit.avatarId,
      accentColor: kit.accentColor,
      secondaryColor: kit.secondaryColor,
      archetype: kit.archetype,
    });
  }
}

export function getCharacterSkillKit(avatarId = DEFAULT_AVATAR_ID) {
  const clean = cleanAvatarId(avatarId);
  return CHARACTER_SKILL_KITS[clean] || CHARACTER_SKILL_KITS[DEFAULT_AVATAR_ID];
}

export function getCharacterSkills(avatarId = DEFAULT_AVATAR_ID) {
  return getCharacterSkillKit(avatarId).skills;
}

export function getSkillDefinition(skillId) {
  if (typeof skillId !== "string") return null;
  return SKILL_BY_ID.get(skillId) || null;
}

export function getSkillByAvatarAndSlot(avatarId, slotKey) {
  const kit = getCharacterSkillKit(avatarId);
  return kit.skills.find((s) => s.slotKey === slotKey) || null;
}

export function isValidSkillId(skillId) {
  return typeof skillId === "string" && SKILL_BY_ID.has(skillId);
}

export function clampSkillRank(rank) {
  const num = Math.floor(Number(rank) || SKILL_MIN_RANK);
  return Math.max(SKILL_MIN_RANK, Math.min(SKILL_MAX_RANK, num));
}

export function getSkillRankFromList(skillsList = [], skillId) {
  if (!Array.isArray(skillsList) || !skillId) return SKILL_MIN_RANK;
  const entry = skillsList.find(
    (item) => item && (item.skillId === skillId || item.skill_id === skillId),
  );
  return entry ? clampSkillRank(entry.skillLevel ?? entry.skill_level) : SKILL_MIN_RANK;
}

export function getSkillRankStats(skillOrId, rank = 1, modeId = "free-roam") {
  const def =
    typeof skillOrId === "string" ? getSkillDefinition(skillOrId) : skillOrId;
  if (!def || !Array.isArray(def.ranks)) return null;
  const clamped = clampSkillRank(rank);
  const rankEntry = def.ranks[clamped - 1] || def.ranks[0];
  const branch = modeId === "tag-chase" ? "tagChase" : "freeRoam";
  return {
    rank: clamped,
    mode: modeId === "tag-chase" ? "tag-chase" : "free-roam",
    ...(rankEntry[branch] || rankEntry.freeRoam),
  };
}

export function getNextUpgradeCost(currentRank = 1) {
  const clamped = clampSkillRank(currentRank);
  if (clamped >= SKILL_MAX_RANK) return null;
  return SKILL_UPGRADE_COSTS[clamped + 1] ?? null;
}

export function computeEffectiveCooldownMs(baseCooldownMs, passiveStats = null) {
  const base = Math.max(0, Number(baseCooldownMs) || 0);
  const pct = Math.max(0, Math.min(40, Number(passiveStats?.cooldownReducePct) || 0));
  return Math.round(base * (1 - pct / 100));
}

export function formatSkillRankSummary(skill, rank = 1, modeId = "free-roam") {
  const stats = getSkillRankStats(skill, rank, modeId);
  if (!stats) return "";
  const parts = [];
  if (stats.speedPct) parts.push(`+${stats.speedPct}% tốc`);
  if (stats.speedBonusPct) parts.push(`+${stats.speedBonusPct}% tốc chạy đà`);
  if (stats.dashMeters) parts.push(`Lướt ${stats.dashMeters}m`);
  if (stats.pickupBonus) parts.push(`+${stats.pickupBonus}m tầm nhặt`);
  if (stats.magnetRadius) parts.push(`Hút ${stats.magnetRadius}m`);
  if (stats.autoCollectRadius) parts.push(`Gom ${stats.autoCollectRadius}m`);
  if (stats.shieldHits) parts.push(`Chặn ${stats.shieldHits} va chạm`);
  if (stats.trafficImmune || stats.stunImmune) parts.push("Miễn choáng");
  if (stats.slowImmune) parts.push("Kháng làm chậm");
  if (stats.cleanseAll || stats.cleanseSelfAndAllies) parts.push("Giải choáng/chậm");
  if (stats.cleanseHalf) parts.push("Giảm 50% choáng/chậm");
  if (stats.stunReducePct) parts.push(`-${stats.stunReducePct}% thời gian choáng`);
  if (stats.knockbackReducePct) parts.push(`-${stats.knockbackReducePct}% đẩy lùi`);
  if (stats.charmBonusPct) parts.push(`+${stats.charmBonusPct}% thời lượng bùa`);
  if (stats.jumpCooldownPct) parts.push(`-${stats.jumpCooldownPct}% CD nhảy`);
  if (stats.jumpRage) parts.push(`+${stats.jumpRage} Nộ/nhảy`);
  if (stats.moveRagePct) parts.push(`+${stats.moveRagePct}% Nộ di chuyển`);
  if (stats.expBonusPct) parts.push(`+${stats.expBonusPct}% EXP`);
  if (stats.orbRewardPct) parts.push(`+${stats.orbRewardPct}% thưởng Ngọc`);
  if (stats.coinBonusPct) parts.push(`+${stats.coinBonusPct}% Xu`);
  if (stats.landmarkCoinPct) parts.push(`+${stats.landmarkCoinPct}% Xu địa danh/sông`);
  if (stats.cooldownReducePct) parts.push(`-${stats.cooldownReducePct}% hồi chiêu`);
  if (stats.allySpeedPct && stats.allyRadius) {
    parts.push(`Đồng đội ${stats.allyRadius}m: +${stats.allySpeedPct}% tốc`);
  }
  if (stats.allyRageGain) parts.push(`+${stats.allyRageGain} Nộ bạn`);
  if (stats.enemySlowPct) parts.push(`Làm chậm đối thủ ${stats.enemySlowPct}%`);
  if (stats.revealRadius) parts.push(`Đánh dấu ${stats.revealRadius}m`);
  if (stats.durationMs && skill.slotKey !== "active2" && !stats.dashMeters) {
    parts.push(`${(stats.durationMs / 1000).toFixed(1).replace(/\.0$/, "")}s`);
  } else if (stats.zoneDurationMs) {
    parts.push(`Ấn ${(stats.zoneDurationMs / 1000).toFixed(0)}s`);
  }
  if (stats.cooldownMs) {
    parts.push(`CD ${(stats.cooldownMs / 1000).toFixed(1).replace(/\.0$/, "")}s`);
  }
  return parts.join(" · ");
}
