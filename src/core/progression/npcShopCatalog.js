import { getItemDefinition } from "./itemsCatalog.js";

export const NPC_MERCHANTS = Object.freeze([
  Object.freeze({
    id: "npc-quoc-hoc",
    name: "Bà Tư",
    shopTitle: "Quán Di Sản Quốc Học",
    signLine1: "TIỆM BÀ TƯ · QUỐC HỌC",
    signLine2: "BÙA & TRANG BỊ · [G]",
    greeting: "Chào bạn hiền! Ghé sạp mua bùa đi đường hay bán chiến lợi phẩm nào?",
    region: "quoc-hoc",
    x: 364.3,
    y: 0.25,
    z: -314.6,
    yaw: -2.42,
    shirt: "#1f7a6d",
    apron: "#f3c778",
    hat: "non-la",
    accent: "#2e9d8f",
    canopyA: "#1f7a6d",
    canopyB: "#f9f1df",
    buysAll: true,
    stockIds: Object.freeze([
      "heal-lotus-s",
      "heal-lotus-m",
      "speed-10",
      "speed-20",
      "speed-30",
      "gear-head-straw",
      "gear-head-scholar",
      "gear-armor-cloth",
      "gear-armor-silk",
      "gear-weapon-bamboo",
      "gear-weapon-fan",
      "gear-boots-cloth",
      "gear-acc-bell",
    ]),
  }),
  Object.freeze({
    id: "npc-truong-tien",
    name: "Ông Bảy",
    shopTitle: "Tiệm Rèn Tràng Tiền",
    signLine1: "TIỆM RÈN ÔNG BẢY",
    signLine2: "GIÁP & VŨ KHÍ · [G]",
    greeting: "Đồ chiến lợi phẩm Boss hay trang bị thép rèn, cứ mang lại đây ông Bảy cân hết!",
    region: "truong-tien",
    x: 1300.1,
    y: 0.25,
    z: -1232.1,
    yaw: 2.32,
    shirt: "#2d4c7a",
    apron: "#d99242",
    hat: "cap",
    accent: "#3a7bd5",
    canopyA: "#2d4c7a",
    canopyB: "#fff4de",
    buysAll: true,
    stockIds: Object.freeze([
      "heal-lotus-m",
      "heal-royal-l",
      "heal-elixir-xl",
      "speed-30",
      "speed-100",
      "gear-head-bronze",
      "gear-armor-buffalo",
      "gear-armor-guardian",
      "gear-weapon-brush",
      "gear-weapon-horn",
      "gear-weapon-imperial-spear",
      "gear-boots-iron",
      "gear-boots-shadow",
      "gear-acc-seal",
    ]),
  }),
  Object.freeze({
    id: "npc-dong-da",
    name: "Cô Ba",
    shopTitle: "Tạp Hóa Ngã 6",
    signLine1: "TẠP HÓA CÔ BA · NGÃ 6",
    signLine2: "BÙA TỐC & HÀI · [G]",
    greeting: "Tiệm Cô Ba đủ cả 4 loại bùa tốc độ, bùa hồi máu và đồ nhẹ cho người chơi hệ nhanh nhẹn!",
    region: "nguyen-chi-dieu",
    x: 1466.8,
    y: 0.25,
    z: -398.6,
    yaw: -2.35,
    shirt: "#b64d4d",
    apron: "#f7dfb6",
    hat: "non-la",
    accent: "#d65a4f",
    canopyA: "#c6504b",
    canopyB: "#fff7e8",
    buysAll: true,
    stockIds: Object.freeze([
      "heal-lotus-s",
      "heal-lotus-m",
      "heal-royal-l",
      "speed-10",
      "speed-20",
      "speed-30",
      "speed-100",
      "gear-head-scholar",
      "gear-armor-silk",
      "gear-armor-indigo-robe",
      "gear-weapon-fan",
      "gear-weapon-brush",
      "gear-boots-wind",
      "gear-boots-shadow",
      "gear-acc-bell",
      "gear-acc-lotus",
    ]),
  }),
  Object.freeze({
    id: "npc-quang-trung",
    name: "Lão Sư",
    shopTitle: "Dược Đường Nguyễn Huệ",
    signLine1: "DƯỢC ĐƯỜNG LÃO SƯ",
    signLine2: "NGỰ DƯỢC & NGỌC BỘI · [G]",
    greeting: "Linh dược Cố Đô và ngọc bội hộ thân đều có đủ. Đừng quên đem bùa khi săn Boss!",
    region: "quang-trung",
    x: 1670.5,
    y: 0.25,
    z: -237.4,
    yaw: -1.59,
    shirt: "#5b4894",
    apron: "#e7c979",
    hat: "non-la",
    accent: "#7259b8",
    canopyA: "#5b4894",
    canopyB: "#f9f4ff",
    buysAll: true,
    stockIds: Object.freeze([
      "heal-lotus-s",
      "heal-lotus-m",
      "heal-royal-l",
      "heal-elixir-xl",
      "speed-20",
      "speed-30",
      "gear-head-bronze",
      "gear-armor-indigo-robe",
      "gear-armor-buffalo",
      "gear-armor-guardian",
      "gear-weapon-horn",
      "gear-weapon-imperial-spear",
      "gear-boots-wind",
      "gear-boots-iron",
      "gear-acc-lotus",
      "gear-acc-seal",
    ]),
  }),
]);

export const NPC_MERCHANT_BY_ID = Object.freeze(
  Object.fromEntries(NPC_MERCHANTS.map((npc) => [npc.id, npc])),
);

export function getNpcMerchant(npcId) {
  if (typeof npcId !== "string") return null;
  return NPC_MERCHANT_BY_ID[npcId.trim()] || null;
}

export function getNpcMerchantsForRegion(regionId) {
  return NPC_MERCHANTS.filter((npc) => npc.region === regionId);
}

export function getNpcStockItems(npcOrId) {
  const npc = typeof npcOrId === "string" ? getNpcMerchant(npcOrId) : npcOrId;
  if (!npc) return [];
  return npc.stockIds.map((id) => getItemDefinition(id)).filter(Boolean);
}

export function canNpcSellItem(npcOrId, itemId) {
  const npc = typeof npcOrId === "string" ? getNpcMerchant(npcOrId) : npcOrId;
  if (!npc || typeof itemId !== "string") return false;
  return npc.stockIds.includes(itemId.trim());
}
