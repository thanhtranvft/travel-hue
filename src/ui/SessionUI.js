import {
  AVATAR_CATALOG,
  cleanAvatarId,
  cleanPlayerName,
  DEFAULT_AVATAR_ID,
} from "../core/network/protocol.js";
import {
  cleanMode,
  cleanTransport,
  isExploreModeEnabled,
} from "../core/network/sessionPersistence.js";
import {
  cleanGameModeId,
  DEFAULT_GAME_MODE_ID,
  getGameMode,
  getModesForRegion,
  regionSupportsSpecialModes,
  roomKeyFor,
} from "../modules/game-modes/registry.js";
import { enabledAreas } from "../app/catalog.js";
import config from "../data/online-config.json" with { type: "json" };
import {
  probeOnlineAvailability,
  resolveOnlineEndpoints,
} from "../core/network/endpoint.js";
import {
  clearStoredAccount,
  createCharacterAccount,
  fetchCurrentAccount,
  loadStoredAccount,
  normalizeClientRestoreCode,
  restoreCharacterAccount,
  saveStoredAccount,
  unlockAvatarWithCoins,
  updateCharacterSelection,
} from "../core/network/accountClient.js";
import {
  AVATAR_MIN_LEVELS,
  AVATAR_UNLOCK_COINS,
  buildAccountCharacters,
  expRequiredForLevel,
  getFirstUnlockedAvatarForAccount,
  getLevelTitle,
  getMaxCharacterLevel,
  isAvatarUnlockedForAccount,
  isAvatarUnlockedForLevel,
} from "../core/progression/progressionCatalog.js";
import { computeCharacterStats } from "../core/progression/statsCatalog.js";
import { initializeSkillPanelUI } from "./SkillPanelUI.js";
import { initializeStatsPanelUI } from "./StatsPanelUI.js";

export const PLAYER_NAME_STORAGE_KEY = "hue-player-name";
export const PLAYER_AVATAR_STORAGE_KEY = "hue-player-avatar";

export function getSavedPlayerName(storage = globalThis.localStorage) {
  try {
    return cleanPlayerName(storage?.getItem(PLAYER_NAME_STORAGE_KEY) || "");
  } catch {
    return "";
  }
}

export function savePlayerName(name, storage = globalThis.localStorage) {
  const cleaned = cleanPlayerName(name);
  if (!cleaned) return "";
  try {
    storage?.setItem(PLAYER_NAME_STORAGE_KEY, cleaned);
  } catch {}
  return cleaned;
}

export function clearSavedPlayerName(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(PLAYER_NAME_STORAGE_KEY);
  } catch {}
}

export function getSavedAvatar(storage = globalThis.localStorage) {
  try {
    return cleanAvatarId(
      storage?.getItem(PLAYER_AVATAR_STORAGE_KEY) || DEFAULT_AVATAR_ID,
    );
  } catch {
    return DEFAULT_AVATAR_ID;
  }
}

export function saveAvatar(avatarId, storage = globalThis.localStorage) {
  const cleaned = cleanAvatarId(avatarId);
  try {
    storage?.setItem(PLAYER_AVATAR_STORAGE_KEY, cleaned);
  } catch {}
  return cleaned;
}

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

function safeAssetUrl(relativePath) {
  try {
    return new URL(relativePath, import.meta.url).href;
  } catch {
    return "";
  }
}

export function chibiBadgeSvg(id) {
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

export function renderHudPlayerProfile({
  name = "Khách Huế",
  avatarId = DEFAULT_AVATAR_ID,
  level = 1,
  exp = 0,
  nextLevelExp = 100,
  coins = 0,
  title = "",
  hp = null,
  maxHp = null,
  ko = false,
} = {}) {
  const safeName = cleanPlayerName(name) || "Khách Huế";
  const safeAvatar = cleanAvatarId(avatarId);
  const avatarEntry = AVATAR_CATALOG.find((a) => a.id === safeAvatar);
  const accent = avatarEntry?.accent || "#f6d59b";
  const lvl = Math.max(1, Math.floor(Number(level) || 1));
  const curExp = Math.max(0, Math.floor(Number(exp) || 0));
  const nextExp = Math.max(1, Math.floor(Number(nextLevelExp) || 100));
  const curCoins = Math.max(0, Math.floor(Number(coins) || 0));
  const rankTitle = title || getLevelTitle(lvl);
  const computed = computeCharacterStats({ avatarId: safeAvatar, level: lvl });
  const safeMaxHp = Number.isFinite(maxHp) ? Math.max(50, Math.round(maxHp)) : computed.maxHp;
  const safeHp = Number.isFinite(hp)
    ? Math.max(0, Math.min(safeMaxHp, Math.round(hp)))
    : safeMaxHp;
  const hpPct = Math.max(0, Math.min(100, Math.round((safeHp / Math.max(1, safeMaxHp)) * 100)));
  const rawPct = Math.min(100, Math.round((curExp / nextExp) * 100));
  const fillPct = curExp > 0 ? Math.max(6, rawPct) : 0;
  return `<div class="player-hud-badge${ko ? " is-ko" : ""}" id="player-hud-badge" role="button" tabindex="0" aria-label="${escapeHtml(`${safeName} Lv.${lvl} · Chạm để xem chỉ số nhân vật`)}" title="${escapeHtml(`${safeName} · Lv.${lvl} ${rankTitle} · ${safeHp}/${safeMaxHp} HP · ${curExp}/${nextExp} EXP · ${curCoins} Xu · Chạm để xem chỉ số`)}">
    <div class="player-avatar-wrap" style="--player-accent:${escapeHtml(accent)}">
      <span class="player-avatar-circle" id="current-user-avatar" aria-hidden="true">${chibiBadgeSvg(safeAvatar)}</span>
      <span class="player-level-badge" id="current-user-level">Lv.${lvl}</span>
    </div>
    <div class="player-hud-info">
      <div class="player-name-row">
        <strong id="current-user-name">${escapeHtml(safeName)}</strong>
        <span class="player-coins-chip" id="current-user-coins">${curCoins} Xu</span>
      </div>
      <div class="player-hp-row">
        <div class="player-hp-track" role="progressbar" aria-label="Máu nhân vật" aria-valuemin="0" aria-valuemax="${safeMaxHp}" aria-valuenow="${safeHp}">
          <i class="player-hp-fill" id="current-user-hp-fill" style="width:${hpPct}%"></i>
        </div>
        <span class="player-hp-text" id="current-user-hp-text">${ko ? "CHOÁNG" : `${safeHp}/${safeMaxHp} HP`}</span>
      </div>
      <div class="player-xp-track" role="progressbar" aria-label="Kinh nghiệm cấp ${lvl}" aria-valuemin="0" aria-valuemax="${nextExp}" aria-valuenow="${curExp}">
        <i class="player-xp-fill" id="current-user-xp-fill" style="width:${fillPct}%"></i>
      </div>
      <span class="player-xp-text" id="current-user-exp-text">${curExp}/${nextExp} EXP</span>
    </div>
  </div>`;
}

function areaArtwork(area) {
  const color = area.color || "#e7bd77";
  const photos = {
    "quoc-hoc": safeAssetUrl("../assets/bia-quoc-hoc-hue.webp"),
    "truong-tien": safeAssetUrl("../assets/cau-truong-tien.webp"),
  };
  const svgs = {
    "quoc-hoc": `<svg viewBox="0 0 120 76" aria-hidden="true"><defs><linearGradient id="qhSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e4d55"/><stop offset="1" stop-color="#19332d"/></linearGradient></defs><rect width="120" height="76" fill="url(#qhSky)"/><path d="M0 58h120v18H0z" fill="#233f37"/><path d="M22 58V34l18-10 18 10v24z" fill="#9e3d39"/><path d="M35 58V43h10v15z" fill="#5e2320"/><path d="M68 58V39h30v19z" fill="#d9b97c"/><path d="M64 39l19-11 19 11z" fill="#8b332d"/><circle cx="96" cy="18" r="6" fill="#f7cb74" opacity=".85"/></svg>`,
    "south-bank": `<svg viewBox="0 0 120 76" aria-hidden="true"><defs><linearGradient id="sbSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#214c54"/><stop offset="1" stop-color="#163a35"/></linearGradient></defs><rect width="120" height="76" fill="url(#sbSky)"/><path d="M0 44c26-5 54 6 82 1 16-3 28-4 38-2v33H0z" fill="#1e5c6b"/><path d="M0 54h120v9H0z" fill="#b77d48"/><path d="M10 54v-5M28 54v-5M46 54v-5M64 54v-5M82 54v-5M100 54v-5" stroke="#edd29b" stroke-width="2"/><path d="M0 49h120" stroke="#f0d7a3" stroke-width="2"/><circle cx="90" cy="20" r="7" fill="#ffd47f" opacity=".82"/></svg>`,
    "truong-tien": `<svg viewBox="0 0 120 76" aria-hidden="true"><defs><linearGradient id="ttSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a435a"/><stop offset="1" stop-color="#19333a"/></linearGradient></defs><rect width="120" height="76" fill="url(#ttSky)"/><path d="M0 50h120v26H0z" fill="#1d4f63"/><path d="M0 47h120" stroke="#e8edf2" stroke-width="3"/><path d="M6 47q18-24 36 0q18-24 36 0q18-24 36 0" fill="none" stroke="#dbe5ee" stroke-width="2.6"/><circle cx="24" cy="19" r="6" fill="#ffcf77" opacity=".8"/></svg>`,
    "nguyen-chi-dieu": `<svg viewBox="0 0 120 76" aria-hidden="true"><defs><linearGradient id="ncdSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#483b54"/><stop offset="1" stop-color="#1f3534"/></linearGradient></defs><rect width="120" height="76" fill="url(#ncdSky)"/><path d="M0 58h120v18H0z" fill="#2c3e3a"/><rect x="14" y="34" width="28" height="24" rx="2" fill="#e0b27c"/><rect x="48" y="25" width="26" height="33" rx="2" fill="#5d7f8b"/><rect x="80" y="18" width="24" height="40" rx="2" fill="#3a6073"/><path d="M84 25h16M84 32h16M84 39h16M84 46h16" stroke="#a6d6e8" stroke-width="2"/></svg>`,
    "quang-trung": `<svg viewBox="0 0 120 76" aria-hidden="true"><defs><linearGradient id="qtSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c485a"/><stop offset="1" stop-color="#1a3432"/></linearGradient></defs><rect width="120" height="76" fill="url(#qtSky)"/><path d="M0 58h120v18H0z" fill="#283d38"/><rect x="12" y="38" width="38" height="20" fill="#e4c37b"/><path d="M10 38l21-9 21 9z" fill="#9c4236"/><path d="M74 58V32l12-18 12 18v26z" fill="#c9bfa9"/><path d="M86 10v8M82 14h8" stroke="#ffe19e" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  };
  const photo = photos[area.id] || "";
  return `<span class="map-card-thumb" style="--area-accent:${escapeHtml(color)}">${svgs[area.id] || svgs["quoc-hoc"]}${
    photo
      ? `<img src="${escapeHtml(photo)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`
      : ""
  }</span>`;
}

async function defaultFetchLobbySummary() {
  if (typeof fetch !== "function") return null;
  const { healthUrl } = resolveOnlineEndpoints({
    envUrl: import.meta.env?.VITE_ONLINE_URL,
    configEndpoint: config.endpoint,
    configPath: config.path,
  });
  const probe = await probeOnlineAvailability(healthUrl || "/health", {
    useCache: false,
    timeoutMs: 2500,
  });
  if (probe.summary) return probe.summary;
  if (probe.available === false && !probe.transient) return { offlineStatic: true };
  return null;
}

export const AVATAR_INTRODUCTIONS = Object.freeze({
  boy: Object.freeze({
    combatRange: "Cận chiến",
    weapons: "Nhành Trúc · Trường Thương · Khiên Hộ Thân",
    tagline: "Tiên phong giữ tuyến đầu bền bỉ với giáp dày và thế thủ vững chãi.",
    intro:
      "Cậu học trò Quốc Học mang khăn quàng đỏ nổi bật với khả năng trụ giao tranh trước quái vật và Boss. Lối đánh chắc tay, tăng giáp theo cấp và có kỹ năng dựng khiên bảo vệ bản thân lẫn đồng đội.",
    strengths: "Giáp và HP vững, phản kích tốt, dễ làm quen",
    weaknesses: "Tốc độ ra chiêu và tỉ lệ chí mạng ở mức trung bình",
    highlights: Object.freeze(["Liên Quyền Tiên Phong", "Thế Thủ Hộ Thân", "Hào Khí Quốc Học"]),
  }),
  girl: Object.freeze({
    combatRange: "Cận chiến · Kỹ thuật",
    weapons: "Quạt Giấy · Song Phiến Phượng Mai · Trâm Ngọc",
    tagline: "Chiến thuật gia cân bằng công thủ, bùng nổ sát thương kỹ năng và hỗ trợ.",
    intro:
      "Cô bạn năng động với dải lụa và cánh hoa mai kết hợp linh hoạt giữa né tránh, khống chế diện rộng và khuếch đại sức mạnh kỹ năng. Phù hợp với người chơi thích combo chiêu thức liên hoàn.",
    strengths: "Sức mạnh kỹ năng cao, công thủ cân đối, đa dụng",
    weaknesses: "Máu và giáp không chuyên sâu bằng tuyến đầu thuần chịu đòn",
    highlights: Object.freeze(["Vũ Điệu Cánh Mai", "Vòng Hoa Hộ Thể", "Bão Hoa Cố Đô"]),
  }),
  dog: Object.freeze({
    combatRange: "Cận chiến · Áp sát",
    weapons: "Nanh Vuốt · Song Trảo Truy Kích",
    tagline: "Sát thủ nhanh nhẹn truy kích liên hoàn, tỉ lệ né và chí mạng cao.",
    intro:
      "Chú cún vàng nhanh nhẹn luôn dẫn đầu trong những pha áp sát và truy đuổi mục tiêu. Tốc độ di chuyển, hồi chiêu lướt né và sát thương đòn liên hoàn giúp tối ưu lối đánh cơ động.",
    strengths: "Nhanh nhẹn cao, đánh nhanh, cơ động áp sát tốt",
    weaknesses: "Phòng thủ mỏng, dễ hao máu khi đứng yên chịu đòn",
    highlights: Object.freeze(["Liên Trảo Truy Kích", "Tiếng Gầm Uy Hiếp", "Cuồng Nha"]),
  }),
  cat: Object.freeze({
    combatRange: "Cận chiến · Bạo kích",
    weapons: "Vuốt Vàng · Ảnh Trảo",
    tagline: "Sát thủ chí mạng hàng đầu, dồn sát thương bùng nổ trong nháy mắt.",
    intro:
      "Chú mèo mướp cam với phản xạ thần tốc sở hữu tỉ lệ và sát thương chí mạng thuộc nhóm cao nhất Cố Đô. Cần di chuyển lách đòn khéo léo vì lượng máu và giáp tương đối mỏng.",
    strengths: "Tỉ lệ chí mạng và nhanh nhẹn cực cao, dứt điểm nhanh",
    weaknesses: "HP và phòng thủ thấp, đòi hỏi né chiêu Boss chuẩn",
    highlights: Object.freeze(["Tam Trảo Chớp Nhoáng", "Phản Xạ Linh Miêu", "Nguyệt Ảnh Không Trảm"]),
  }),
  "ao-dai-woman": Object.freeze({
    combatRange: "Đánh xa · Cung thủ",
    weapons: "Nón lá · Lon bia · Bắn cung",
    tagline: "Cung thủ Cố Đô cơ động tầm xa, nhanh nhẹn cao và chí mạng vượt trội.",
    intro:
      "Nữ sinh áo dài trắng kết hợp Nón lá, Lon bia và Cung tre tung ra những phát bắn tầm xa chuẩn xác. Tốc độ, độ nhanh nhẹn, tỉ lệ chí mạng và sát thương chí mạng vượt trội; bù lại sức mạnh nền vừa phải, máu và thủ thấp.",
    strengths: "Đánh xa linh hoạt, nhanh nhẹn, tỉ lệ & ST chí mạng cao",
    weaknesses: "Sức mạnh nền vừa phải, máu và phòng thủ thấp",
    highlights: Object.freeze(["Liên Xạ Xuyên Phong", "Mưa Tên Bạch Liên", "Cửu Phẩm Thần Tiễn"]),
  }),
  cow: Object.freeze({
    combatRange: "Cận chiến · Chống chịu",
    weapons: "Chùy Đồng · Sừng Đồng Cuồng Nộ",
    tagline: "Đấu sĩ hạng nặng vừa chịu đòn bền bỉ vừa húc đẩy phá đội hình.",
    intro:
      "Chú bò vàng chuông cổ mang nguồn sinh lực dồi dào cùng lớp giáp đồng chắc chắn. Sở hữu các đòn húc càn lướt và làm choáng giúp mở giao tranh an toàn trước Boss mạnh.",
    strengths: "Máu lớn, giáp khá, húc đẩy và khống chế ổn định",
    weaknesses: "Nhanh nhẹn và tầm đánh ngắn, xoay trở chậm",
    highlights: Object.freeze(["Song Giác Xung Kích", "Thế Thủ Đồng Chung", "Kim Ngưu Chấn Địa"]),
  }),
  buffalo: Object.freeze({
    combatRange: "Cận chiến · Thuần lực",
    weapons: "Đại Đao · Thiết Giác",
    tagline: "Pháo đài sinh lực cao nhất đội hình với đòn vật lý uy lực.",
    intro:
      "Chú trâu đồng Việt Nam đại diện cho sức mạnh thuần túy và sức bền vô song. Có lượng HP cơ bản và tấn công cận chiến rất cao để solo Boss lâu dài, đổi lại tốc độ và tỉ lệ chí mạng thấp.",
    strengths: "HP tối đa cao nhất, sát thương vật lý mạnh mẽ",
    weaknesses: "Rất chậm chạp, thời gian hồi né dài, dễ trúng đòn diện rộng",
    highlights: Object.freeze(["Húc Sừng Phá Trận", "Giậm Đất", "Huyền Vũ Trâu Đồng"]),
  }),
  scholar: Object.freeze({
    combatRange: "Đánh xa · Pháp sư",
    weapons: "Bút lông · Quạt · Nghiên mực",
    tagline: "Pháp sư Cổ Tự đánh xa uy lực nhất, kỹ năng mạnh và hồi chiêu nhanh.",
    intro:
      "Bậc túc nho xứ Huế thi triển mặc pháp tầm xa bằng Bút lông, Quạt và Nghiên mực, phóng chiêu thẳng tới đích với hiệu ứng theo vũ khí. Sức mạnh và kỹ năng cực cao cùng hồi chiêu nhanh, nhưng máu, phòng thủ và nhanh nhẹn rất thấp.",
    strengths: "Tầm đánh xa, công & kỹ năng cực cao, hồi chiêu nhanh",
    weaknesses: "Máu, phòng thủ và nhanh nhẹn rất thấp, ngại bị áp sát",
    highlights: Object.freeze(["Linh Bút Phi Họa", "Huyền Phiến Hộ Trận", "Thiên Bút Lạc Ấn"]),
  }),
});

export function getAvatarIntroduction(avatarId = DEFAULT_AVATAR_ID) {
  const cleaned = cleanAvatarId(avatarId);
  return AVATAR_INTRODUCTIONS[cleaned] || AVATAR_INTRODUCTIONS.boy;
}

export function renderAvatarGrid(
  selectedId = DEFAULT_AVATAR_ID,
  {
    playerLevel = 1,
    characters = null,
    coins = 0,
    hasSessionToken = false,
    allowLocalUnlock = false,
    avatarMinLevels = AVATAR_MIN_LEVELS,
    avatarUnlockCoins = AVATAR_UNLOCK_COINS,
  } = {},
) {
  const active = cleanAvatarId(selectedId);
  const currentLvl = Math.max(1, Math.floor(Number(playerLevel) || 1));
  const currentCoins = Math.max(0, Math.floor(Number(coins) || 0));
  const charList = Array.isArray(characters) && characters.length > 0 ? characters : null;
  const maxCharLvl = charList ? getMaxCharacterLevel(charList, currentLvl) : currentLvl;

  return `<div class="avatar-grid" role="radiogroup" aria-label="Chọn nhân vật Chibi">${AVATAR_CATALOG.map(
    (a) => {
      const minLvl = Math.max(1, Math.floor(Number(avatarMinLevels?.[a.id]) || 1));
      const unlockCost = Math.max(0, Math.floor(Number(avatarUnlockCoins?.[a.id]) || 0));
      const charEntry = charList?.find((c) => c.avatarId === a.id) || null;
      const unlocked = charList
        ? Boolean(charEntry?.unlocked) || maxCharLvl >= minLvl
        : minLvl <= currentLvl;
      const locked = !unlocked;
      const charLvl = charEntry
        ? Math.max(1, Math.floor(Number(charEntry.level) || 1))
        : a.id === active
          ? currentLvl
          : 1;
      const charCoins = charEntry
        ? Math.max(0, Math.floor(Number(charEntry.coins) || 0))
        : a.id === active
          ? currentCoins
          : 0;
      const stats = computeCharacterStats({ avatarId: a.id, level: charLvl });
      const introMeta = getAvatarIntroduction(a.id);
      const isSelected = !locked && a.id === active;
      const subtitle = locked
        ? unlockCost > 0
          ? `Mở khóa ở Lv.${minLvl} · hoặc ${unlockCost} Xu`
          : `Mở khóa ở Lv.${minLvl}`
        : `${stats.classLabel} · ${introMeta.combatRange}${charList ? ` · ${charCoins} Xu` : ""}`;
      const canUnlockCoins =
        locked &&
        unlockCost > 0 &&
        currentCoins >= unlockCost &&
        (hasSessionToken || allowLocalUnlock);
      const unlockLabel =
        locked && unlockCost > 0
          ? canUnlockCoins
            ? `Mở sớm · ${unlockCost} Xu`
            : currentCoins < unlockCost
              ? `Mở sớm ${unlockCost} Xu`
              : `Cần Online · ${unlockCost} Xu`
          : "";
      return `<div class="avatar-slot${locked ? " is-locked" : ""}">
        <button type="button" class="avatar-card${locked ? " is-locked" : ""}" data-avatar="${a.id}" data-min-level="${minLvl}" role="radio" aria-checked="${String(isSelected)}" ${locked ? 'disabled aria-disabled="true"' : ""} style="--avatar-accent:${a.accent}">
          <span class="avatar-level-tag${locked ? " is-locked" : ""}">Lv.${charLvl}</span>
          <span class="avatar-icon">${chibiBadgeSvg(a.id)}</span>
          <span class="avatar-meta"><strong>${escapeHtml(a.label)}</strong><small>${escapeHtml(subtitle)}</small></span>
        </button>
        ${
          locked && unlockCost > 0
            ? `<button type="button" class="avatar-unlock-btn" data-unlock-avatar="${a.id}" data-unlock-cost="${unlockCost}" ${canUnlockCoins ? "" : 'disabled aria-disabled="true"'}>${escapeHtml(unlockLabel)}</button>`
            : ""
        }
      </div>`;
    },
  ).join("")}</div>`;
}

export function renderGameModePicker(
  regionId,
  selectedGameMode = DEFAULT_GAME_MODE_ID,
  roomCounts = {},
  maxPerRegion = 10,
) {
  const activeMode = cleanGameModeId(selectedGameMode, regionId);
  const modes = getModesForRegion(regionId, { includeUpcoming: true });
  const cards = modes
    .map((m) => {
      const rKey = roomKeyFor(regionId, m.id);
      const count = Number(roomCounts[rKey] || 0);
      const isUpcoming = Boolean(m.upcoming && !m.enabled);
      const isSelected = !isUpcoming && m.id === activeMode;
      const badgeText = isUpcoming
        ? "Sắp mở"
        : count >= maxPerRegion
          ? `Đầy ${count}/${maxPerRegion}`
          : `${count}/${maxPerRegion} người`;
      const badgeClass = isUpcoming
        ? "mode-occupancy is-soon"
        : "mode-occupancy";
      return `<button type="button" class="activity-card${isUpcoming ? " is-upcoming" : ""}" data-game-mode="${escapeHtml(m.id)}" role="radio" aria-checked="${String(isSelected)}" ${isUpcoming ? 'disabled aria-disabled="true"' : ""}>
        <span class="mode-card-head">
          <strong>${escapeHtml(m.title)}</strong>
          <span class="${badgeClass}" data-mode-occupancy="${escapeHtml(rKey)}">${badgeText}</span>
        </span>
        <span>${escapeHtml(m.description)}</span>
      </button>`;
    })
    .join("");
  const regionNote = regionSupportsSpecialModes(regionId)
    ? `<p class="mode-region-note">Map trọng điểm (01 &amp; 05) có tối đa 1–2 phòng chế độ đặc biệt · Bùa tốc độ bật mặc định trong mọi phòng.</p>`
    : `<p class="mode-region-note">Chế độ đặc biệt chỉ mở ở Map 01 &amp; Map 05 · Mọi chế độ đều có sẵn bùa tốc độ trên đường.</p>`;
  return `${cards}${regionNote}`;
}

export function renderGameModeRules(modeId) {
  const mode = getGameMode(modeId);
  const instructions = mode.lobbyInstructions?.length
    ? mode.lobbyInstructions
    : mode.instructions?.length
      ? mode.instructions
      : [
          "Tự do khám phá khu vực đã chọn, gặp gỡ người chơi, nghe âm thanh đường phố và tìm hiểu các địa danh Huế.",
          "WASD hoặc phím mũi tên để di chuyển; kéo chuột để xoay camera. Trên điện thoại dùng cần điều khiển bên trái và kéo vùng nhìn bên phải.",
          "Nhặt bùa tăng tốc trên đường, dùng phím 1–4 hoặc chạm biểu tượng. Đi chậm gần người đi bộ và xe cộ; mở Bản đồ để xem vị trí.",
        ];
  const expRule =
    "Tăng EXP & lên cấp: nhặt Ngọc Di Sản trên đường (Sen +10, Đèn Lồng +25, Ấn Triện +60 EXP), thăm địa danh mới (+40 EXP), câu cá / đi thuyền sông Hương, chơi ở Trung tâm Thanh Thiếu Nhi hoặc hoàn thành ván Đuổi Bắt (điểm 'đ' trên Bảng điểm là điểm ván chơi, sẽ đổi thành EXP cuối ván).";
  return `<h2 id="lobby-rules-heading">Luật chơi <span>· ${escapeHtml(mode.shortTitle)}</span></h2><ol class="lobby-rules-list">${[...instructions, expRule].map((text) => `<li>${escapeHtml(text)}</li>`).join("")}</ol>`;
}

export function resolveInitialLobbyStep({
  savedName = "",
  storedAccount = null,
  forceStep1 = false,
  initialStep = "",
} = {}) {
  if (forceStep1) return "entry";
  const hasIdentity = Boolean(storedAccount?.account?.name || savedName);
  if (!hasIdentity) return "entry";
  if (
    initialStep === "entry" ||
    initialStep === "character" ||
    initialStep === "map"
  ) {
    return initialStep;
  }
  return "character";
}

export function renderLobbyCharacterStatsStrip(stats) {
  if (!stats) return "";
  return `<div class="char-stat-cell is-hp"><span class="char-stat-k">Sinh lực</span><strong class="char-stat-v">${stats.maxHp}</strong></div>
    <div class="char-stat-cell is-atk"><span class="char-stat-k">Sức mạnh</span><strong class="char-stat-v">${stats.atk}</strong></div>
    <div class="char-stat-cell is-def"><span class="char-stat-k">Phòng thủ</span><strong class="char-stat-v">${stats.def}</strong></div>
    <div class="char-stat-cell is-agi"><span class="char-stat-k">Nhanh nhẹn</span><strong class="char-stat-v">${stats.agi}</strong></div>
    <div class="char-stat-cell is-crit"><span class="char-stat-k">Tỉ lệ CM</span><strong class="char-stat-v">${stats.critRate}%</strong></div>
    <div class="char-stat-cell is-cdmg"><span class="char-stat-k">ST Chí mạng</span><strong class="char-stat-v">${stats.critDmg}%</strong></div>`;
}

export function renderCharacterSpotlight({
  avatarId = DEFAULT_AVATAR_ID,
  accountName = "Khách Huế",
  level = 1,
  exp = 0,
  nextLevelExp = 100,
  coins = 0,
  title = "",
  skills = [],
} = {}) {
  const safeAvatar = cleanAvatarId(avatarId);
  const meta = AVATAR_CATALOG.find((a) => a.id === safeAvatar) || AVATAR_CATALOG[0];
  const intro = getAvatarIntroduction(safeAvatar);
  const lvl = Math.max(1, Math.floor(Number(level) || 1));
  const curExp = Math.max(0, Math.floor(Number(exp) || 0));
  const nextExp = Math.max(1, Math.floor(Number(nextLevelExp) || 100));
  const curCoins = Math.max(0, Math.floor(Number(coins) || 0));
  const rankTitle = title || getLevelTitle(lvl);
  const stats = computeCharacterStats({
    avatarId: safeAvatar,
    level: lvl,
    skills: Array.isArray(skills) ? skills : [],
  });

  return `<div class="spotlight-card" style="--avatar-accent:${escapeHtml(meta?.accent || "#e7bd77")}">
    <div class="spotlight-head">
      <div class="spotlight-portrait">${chibiBadgeSvg(safeAvatar)}</div>
      <div class="spotlight-title-col">
        <span class="spotlight-archetype">${escapeHtml(stats.classLabel)} · ${escapeHtml(intro.combatRange)}</span>
        <h3 class="spotlight-name">${escapeHtml(meta?.label || safeAvatar)}</h3>
        <p class="spotlight-account-meta">${escapeHtml(cleanPlayerName(accountName) || "Khách Huế")} · Lv.<span class="tabular-nums">${lvl}</span> ${escapeHtml(rankTitle)} · <span class="tabular-nums">${curExp}/${nextExp}</span> EXP · <span class="tabular-nums">${curCoins}</span> Xu</p>
      </div>
    </div>

    <p class="spotlight-tagline">${escapeHtml(intro.tagline)}</p>
    <p class="spotlight-intro">${escapeHtml(intro.intro)}</p>

    <dl class="spotlight-specs">
      <div class="spotlight-spec-row">
        <dt>Vũ khí chính</dt>
        <dd>${escapeHtml(intro.weapons)}</dd>
      </div>
      <div class="spotlight-spec-row">
        <dt>Thế mạnh</dt>
        <dd class="is-pro">${escapeHtml(intro.strengths)}</dd>
      </div>
      <div class="spotlight-spec-row">
        <dt>Điểm yếu</dt>
        <dd class="is-con">${escapeHtml(intro.weaknesses)}</dd>
      </div>
      <div class="spotlight-spec-row">
        <dt>Kỹ năng tiêu biểu</dt>
        <dd>${escapeHtml(intro.highlights.join(" · "))}</dd>
      </div>
    </dl>

    <div class="spotlight-stats-grid" aria-label="6 chỉ số RPG cơ bản">${renderLobbyCharacterStatsStrip(stats)}</div>
  </div>`;
}

export function renderLobbyCharacterCard({
  name = "Khách Huế",
  avatarId = DEFAULT_AVATAR_ID,
  level = 1,
  exp = 0,
  nextLevelExp = 100,
  coins = 0,
  title = "",
  notice = "",
  skills = [],
} = {}) {
  const safeName = cleanPlayerName(name) || "Khách Huế";
  const safeAvatar = cleanAvatarId(avatarId);
  const avatarEntry = AVATAR_CATALOG.find((a) => a.id === safeAvatar);
  const lvl = Math.max(1, Math.floor(Number(level) || 1));
  const curExp = Math.max(0, Math.floor(Number(exp) || 0));
  const nextExp = Math.max(1, Math.floor(Number(nextLevelExp) || 100));
  const curCoins = Math.max(0, Math.floor(Number(coins) || 0));
  const rankTitle = title || getLevelTitle(lvl);
  const expPct = Math.min(100, Math.round((curExp / nextExp) * 100));
  const stats = computeCharacterStats({
    avatarId: safeAvatar,
    level: lvl,
    skills: Array.isArray(skills) ? skills : [],
  });
  return `<div class="lobby-character-card" aria-label="Thông tin nhân vật">
    <div class="char-summary-row">
      <div class="char-identity-meta">
        <strong id="lobby-char-name">${escapeHtml(safeName)}</strong>
        <span class="char-level-line" id="lobby-char-level">Lv.${lvl} · ${escapeHtml(rankTitle)} · <span class="tabular-nums">${curExp}/${nextExp}</span> EXP · <span class="tabular-nums">${curCoins}</span> Xu</span>
        <span class="char-class-line" id="lobby-char-class">${escapeHtml(avatarEntry?.label || safeAvatar)} · ${escapeHtml(stats.classBadge)} · ${escapeHtml(stats.classLabel)}</span>
      </div>
      <div class="char-top-actions">
        <button type="button" id="lobby-stats-btn" class="identity-edit-btn lobby-stats-btn">📊 Chỉ số</button>
        <button type="button" id="switch-character-btn" class="identity-edit-btn">Đổi tài khoản</button>
      </div>
    </div>
    <div class="char-stats-strip" id="lobby-char-stats-strip" aria-label="6 chỉ số RPG cơ bản">${renderLobbyCharacterStatsStrip(stats)}</div>
    <div class="char-exp-track" aria-hidden="true"><i id="lobby-char-exp-bar" style="width:${expPct}%"></i></div>
    <p class="char-settings-tip">Mã khôi phục 10 ký tự nằm trong <strong>Cài đặt (⚙)</strong> sau khi vào game.</p>
    <span class="char-restore-status" id="lobby-char-notice" role="status">${escapeHtml(notice)}</span>
  </div>`;
}

export function formatRestoreOnlineConfirmText(account = null) {
  const safeName = cleanPlayerName(account?.name || "");
  const lvl = Math.max(1, Math.floor(Number(account?.level) || 1));
  const who = safeName ? `Nhân vật ${safeName} (Lv.${lvl})` : "Nhân vật này";
  return `${who} đang online ở trình duyệt hoặc thiết bị khác. Nếu tiếp tục đăng nhập, phiên cũ sẽ được lưu tiến trình và tự động đăng xuất. Bạn vẫn muốn đăng nhập?`;
}

export function showSessionReplacedNotice(
  message = "Nhân vật này vừa đăng nhập ở trình duyệt hoặc thiết bị khác. Tiến trình đã được lưu và phiên hiện tại đã đăng xuất.",
  onAcknowledge = () => {},
) {
  document.querySelector("#session-replaced-modal")?.remove();
  const modal = document.createElement("section");
  modal.id = "session-replaced-modal";
  modal.className = "session-overlay";
  modal.setAttribute("role", "alertdialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "session-replaced-title");
  modal.innerHTML = `<div class="session-replaced-dialog">
    <small class="lobby-kicker">Đồng bộ tài khoản</small>
    <h2 id="session-replaced-title">Nhân vật đã đăng nhập ở nơi khác</h2>
    <p class="session-replaced-text">${escapeHtml(message)}</p>
    <button type="button" id="session-replaced-confirm-btn" class="lobby-cta">Về màn hình đăng nhập</button>
  </div>`;
  document.body.append(modal);
  const btn = modal.querySelector("#session-replaced-confirm-btn");
  btn?.focus();
  btn?.addEventListener("click", () => {
    modal.remove();
    onAcknowledge();
  });
}

export function chooseSession(
  previousName = "",
  onStart = () => {},
  options = {},
) {
  const areas =
    Array.isArray(options.areas) && options.areas.length
      ? options.areas
      : enabledAreas;
  const exploreAllowed = isExploreModeEnabled();
  const maxPerRegion = config.maxPlayersPerRegion || 10;

  const accountApi = {
    loadStoredAccount: options.accountApi?.loadStoredAccount || loadStoredAccount,
    saveStoredAccount: options.accountApi?.saveStoredAccount || saveStoredAccount,
    clearStoredAccount: options.accountApi?.clearStoredAccount || clearStoredAccount,
    createCharacterAccount:
      options.accountApi?.createCharacterAccount || createCharacterAccount,
    restoreCharacterAccount:
      options.accountApi?.restoreCharacterAccount || restoreCharacterAccount,
    fetchCurrentAccount:
      options.accountApi?.fetchCurrentAccount || fetchCurrentAccount,
    updateCharacterSelection:
      options.accountApi?.updateCharacterSelection || updateCharacterSelection,
    unlockAvatarWithCoins:
      options.accountApi?.unlockAvatarWithCoins || unlockAvatarWithCoins,
  };

  const allowCancel = Boolean(options.allowCancel);
  const initialStored =
    options.forceStep1 && !allowCancel
      ? null
      : accountApi.loadStoredAccount();
  let activeAccount =
    initialStored?.account || options.previousAccount || null;
  let activeSessionToken = initialStored?.sessionToken || null;
  let activeRestoreCode = initialStored?.restoreCode || "";
  let activeCharacters =
    (Array.isArray(activeAccount?.characters) && activeAccount.characters.length > 0
      ? activeAccount.characters
      : initialStored?.characters) ||
    [];

  const savedName =
    cleanPlayerName(previousName) ||
    activeAccount?.name ||
    getSavedPlayerName();
  const canReturnExisting = Boolean(allowCancel || savedName || activeAccount?.name);

  let currentStep = resolveInitialLobbyStep({
    savedName,
    storedAccount: initialStored,
    forceStep1: Boolean(options.forceStep1),
    initialStep: options.initialStep || "",
  });
  let entryTab = options.initialEntryTab === "restore" ? "restore" : "create";
  let avatarExplicitlyChanged = false;

  const initialAccountLvl = Math.max(1, Number(activeAccount?.level) || 1);
  let selectedAvatar = cleanAvatarId(
    options.initialAvatar || activeAccount?.selectedAvatar || getSavedAvatar(),
  );
  if (
    !isAvatarUnlockedForAccount(selectedAvatar, {
      characters: activeCharacters,
      level: initialAccountLvl,
    })
  ) {
    selectedAvatar = getFirstUnlockedAvatarForAccount({
      characters: activeCharacters,
      level: initialAccountLvl,
    });
  }
  const initialSelectedChar = activeCharacters.find(
    (c) => c.avatarId === selectedAvatar,
  );
  if (activeAccount && initialSelectedChar) {
    activeAccount = {
      ...activeAccount,
      selectedAvatar,
      level: initialSelectedChar.level,
      exp: initialSelectedChar.exp,
      nextLevelExp: initialSelectedChar.nextLevelExp,
      coins: Math.max(0, Math.floor(Number(initialSelectedChar.coins) || 0)),
      title: initialSelectedChar.title,
      characters: activeCharacters,
    };
  }
  let selectedRegion =
    areas.find((a) => a.id === options.initialRegion)?.id ||
    areas[0]?.id ||
    "quoc-hoc";
  let selectedMode = cleanMode(options.initialMode || "online");
  let selectedGameMode = "free-roam";
  let selectedTransport = "foot";
  const regionCounts = {};
  const roomCounts = {};

  const fetchSummary =
    typeof options.fetchLobbySummary === "function"
      ? options.fetchLobbySummary
      : defaultFetchLobbySummary;

  const parentEl = options.mountEl || document.querySelector("#app");

  return new Promise((resolve) => {
    const overlay = document.createElement("section");
    overlay.className = "session-overlay";
    overlay.id = "session-entry";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute(
      "aria-label",
      "Trang chủ · Đăng nhập, chọn nhân vật và chọn khu vực dạo phố Huế",
    );

    const displayName = activeAccount?.name || savedName || "Khách Huế";
    const initialLvl = Math.max(1, Number(activeAccount?.level) || 1);
    const initialExp = Math.max(0, Number(activeAccount?.exp) || 0);
    const initialNextExp = Math.max(1, Number(activeAccount?.nextLevelExp) || 100);
    const initialCoins = Math.max(0, Number(activeAccount?.coins) || 0);
    const initialSkills = activeAccount?.skills || initialStored?.skills || [];
    const selectedAvatarMeta =
      AVATAR_CATALOG.find((a) => a.id === selectedAvatar) || AVATAR_CATALOG[0];

    overlay.innerHTML = `<div class="session-form lobby-shell" data-lobby-root>
      <nav class="lobby-stepper" id="lobby-stepper" aria-label="Các bước bắt đầu">
        <div class="lobby-stepper-track">
          <button type="button" class="lobby-step-pill" data-step-nav="entry" aria-current="${currentStep === "entry" ? "step" : "false"}">
            <span class="step-num">01</span>
            <span class="step-label">Đăng nhập</span>
          </button>
          <span class="step-sep" aria-hidden="true">→</span>
          <button type="button" class="lobby-step-pill" data-step-nav="character" aria-current="${currentStep === "character" ? "step" : "false"}" ${canReturnExisting ? "" : 'disabled aria-disabled="true"'}>
            <span class="step-num">02</span>
            <span class="step-label">Chọn nhân vật</span>
          </button>
          <span class="step-sep" aria-hidden="true">→</span>
          <button type="button" class="lobby-step-pill" data-step-nav="map" aria-current="${currentStep === "map" ? "step" : "false"}" ${canReturnExisting ? "" : 'disabled aria-disabled="true"'}>
            <span class="step-num">03</span>
            <span class="step-label">Chọn map khu vực</span>
          </button>
        </div>
        ${
          allowCancel
            ? `<button type="button" id="lobby-close-btn" class="entry-close-btn lobby-close-btn" title="Đóng và quay lại game" aria-label="Đóng và quay lại game">✕</button>`
            : ""
        }
      </nav>

      <section class="lobby-step-entry" data-lobby-step="entry" ${currentStep === "entry" ? "" : "hidden"}>
        <header class="entry-header">
          <div class="entry-header-top">
            <div>
              <small class="lobby-kicker">Huế Heritage · Bước 1 / 3 · Đăng nhập</small>
              <h1>Chibi dạo phố Huế</h1>
            </div>
            ${
              canReturnExisting && !allowCancel
                ? `<button type="button" id="entry-close-btn" class="entry-close-btn" title="Quay lại chọn nhân vật" aria-label="Quay lại chọn nhân vật">✕</button>`
                : ""
            }
          </div>
          <p class="lobby-lead">Tạo tài khoản nhân vật để lưu tiến trình, hoặc nhập mã khôi phục 10 ký tự đã có để tiếp tục.</p>
        </header>

        <div class="entry-tabs" role="tablist" aria-label="Chọn cách vào nhân vật">
          <button type="button" class="entry-tab-btn" data-entry-tab="create" role="tab" aria-selected="${String(entryTab === "create")}">Tạo tài khoản mới</button>
          <button type="button" class="entry-tab-btn" data-entry-tab="restore" role="tab" aria-selected="${String(entryTab === "restore")}">Khôi phục bằng mã 10 ký tự</button>
        </div>

        <form id="entry-create-form" class="entry-panel" data-entry-panel="create" novalidate ${entryTab === "create" ? "" : "hidden"}>
          <div class="entry-field">
            <label for="entry-create-name">Tên người chơi</label>
            <input id="entry-create-name" name="characterName" maxlength="36" autocomplete="nickname" placeholder="Nhập tên hiển thị (1–18 ký tự)" value="${escapeHtml(options.forceStep1 ? "" : savedName)}" required>
            <p class="entry-helper">Sau khi vào game, mở <strong>Cài đặt (⚙)</strong> để xem, sao chép hoặc đổi mã khôi phục 10 ký tự.</p>
          </div>
          <p class="entry-step-error" id="entry-create-error" role="alert"></p>
          <div class="entry-actions">
            <button type="submit" id="entry-create-submit" class="lobby-cta">Đăng nhập &amp; Chọn nhân vật →</button>
            ${
              canReturnExisting
                ? `<button type="button" id="entry-back-lobby-btn" class="identity-edit-btn">${allowCancel ? `Đóng · Giữ ${escapeHtml(displayName)}` : `Tiếp tục với ${escapeHtml(displayName)}`}</button>`
                : ""
            }
          </div>
        </form>

        <form id="entry-restore-form" class="entry-panel" data-entry-panel="restore" novalidate ${entryTab === "restore" ? "" : "hidden"}>
          <div class="entry-field">
            <label for="entry-restore-code">Mã khôi phục tài khoản (10 ký tự)</label>
            <input id="entry-restore-code" name="restoreCode" class="entry-code-input" maxlength="16" autocomplete="off" spellcheck="false" autocapitalize="characters" placeholder="Ví dụ: 7K4P9-M2X8Q" required>
            <p class="entry-helper">Nhập 10 chữ/số của tài khoản (không dùng 0, O, 1, I, L; có thể bỏ dấu gạch nối).</p>
          </div>
          <p class="entry-step-error" id="entry-restore-error" role="alert"></p>
          <div id="entry-restore-confirm" class="entry-confirm-box" role="alertdialog" aria-labelledby="entry-restore-confirm-title" hidden>
            <strong id="entry-restore-confirm-title" class="entry-confirm-title">Tài khoản này đang online</strong>
            <p id="entry-restore-confirm-message" class="entry-confirm-message"></p>
            <div class="entry-confirm-actions">
              <button type="button" id="entry-restore-confirm-btn" class="lobby-cta">Vẫn đăng nhập &amp; đăng xuất phiên cũ</button>
              <button type="button" id="entry-restore-cancel-btn" class="identity-edit-btn">Hủy</button>
            </div>
          </div>
          <div class="entry-actions" id="entry-restore-actions">
            <button type="submit" id="entry-restore-submit" class="lobby-cta">Khôi phục &amp; Chọn nhân vật →</button>
            ${
              canReturnExisting
                ? `<button type="button" id="entry-restore-back-btn" class="identity-edit-btn">${allowCancel ? `Đóng · Giữ ${escapeHtml(displayName)}` : "Quay lại"}</button>`
                : ""
            }
          </div>
        </form>
      </section>

      <form id="lobby-launch-form" class="lobby-step-main" novalidate ${currentStep === "entry" ? "hidden" : ""}>
        <section class="lobby-step-character" data-lobby-step="character" ${currentStep === "character" ? "" : "hidden"}>
          <header class="lobby-header">
            <div class="lobby-title-group">
              <small class="lobby-kicker">Huế Heritage · Bước 2 / 3 · Chọn nhân vật</small>
              <h1>Chọn nhân vật đồng hành</h1>
              <p class="lobby-lead">Tất cả 8 nhân vật đều đã mở khóa. Chạm từng nhân vật để xem giới thiệu chức nghiệp, vũ khí và chỉ số riêng.</p>
            </div>
            <div class="lobby-header-right">
              ${renderLobbyCharacterCard({
                name: displayName,
                avatarId: selectedAvatar,
                level: initialLvl,
                exp: initialExp,
                nextLevelExp: initialNextExp,
                coins: initialCoins,
                title: activeAccount?.title || getLevelTitle(initialLvl),
                skills: initialSkills,
              })}
            </div>
          </header>

          <div class="lobby-char-stage">
            <section class="lobby-section lobby-char-roster" aria-labelledby="lobby-avatar-heading">
              <div class="lobby-section-head">
                <h2 id="lobby-avatar-heading">Danh sách 8 nhân vật (Đã mở khóa)</h2>
                <span class="lobby-hint">Cấp độ, Xu, kỹ năng &amp; balo tách riêng theo nhân vật</span>
              </div>
              <div id="lobby-avatar-grid-wrap">${renderAvatarGrid(selectedAvatar, {
                playerLevel: initialLvl,
                characters: activeCharacters,
                coins: initialCoins,
                hasSessionToken: Boolean(activeSessionToken),
                allowLocalUnlock: Boolean(activeAccount && !activeAccount.id),
              })}</div>
            </section>

            <aside class="lobby-char-spotlight-col" aria-label="Giới thiệu nhân vật đang chọn">
              <div class="lobby-section-head">
                <h2>Giới thiệu nhân vật</h2>
                <button type="button" id="lobby-skills-btn" class="lobby-skills-btn">✨ Kỹ năng &amp; Nâng cấp</button>
              </div>
              <div id="lobby-character-spotlight">${renderCharacterSpotlight({
                avatarId: selectedAvatar,
                accountName: displayName,
                level: initialLvl,
                exp: initialExp,
                nextLevelExp: initialNextExp,
                coins: initialCoins,
                title: activeAccount?.title || getLevelTitle(initialLvl),
                skills: initialSkills,
              })}</div>
              <div class="char-stage-footer">
                <button type="button" id="character-back-entry-btn" class="identity-edit-btn">← Đổi tài khoản</button>
                <button type="button" id="character-next-map-btn" class="lobby-cta">Tiếp tục chọn map khu vực →</button>
              </div>
            </aside>
          </div>
        </section>

        <section class="lobby-step-map" data-lobby-step="map" ${currentStep === "map" ? "" : "hidden"}>
          <header class="lobby-header">
            <div class="lobby-title-group">
              <small class="lobby-kicker">Huế Heritage · Bước 3 / 3 · Chọn khu vực</small>
              <h1>Chọn map khu vực bắt đầu</h1>
              <p class="lobby-lead">Chọn tuyến đường di sản tại Huế để khởi hành cùng nhân vật bạn đã chọn · Tối đa ${maxPerRegion} người / khu.</p>
            </div>
            <div class="lobby-selected-char-bar" id="map-selected-char-bar">
              <span class="selected-char-icon" id="map-selected-char-icon">${chibiBadgeSvg(selectedAvatar)}</span>
              <div class="selected-char-info">
                <strong id="map-selected-char-label">${escapeHtml(selectedAvatarMeta?.label || selectedAvatar)}</strong>
                <span id="map-selected-char-meta">${escapeHtml(displayName)} · Lv.${initialLvl} · ${initialCoins} Xu</span>
              </div>
              <button type="button" id="map-back-character-btn" class="identity-edit-btn">← Đổi nhân vật</button>
            </div>
          </header>

          <div class="lobby-map-stage">
            <section class="lobby-section" aria-labelledby="lobby-maps-heading">
              <div class="lobby-section-head">
                <h2 id="lobby-maps-heading">Bản đồ khu vực Huế</h2>
                <span class="lobby-hint" data-room-occupancy>Tối đa ${maxPerRegion} người / khu</span>
              </div>
              <div class="map-picker-grid" role="radiogroup" aria-label="Chọn khu vực">
                ${areas
                  .map(
                    (area, idx) => `<button type="button" class="map-card" data-region="${escapeHtml(area.id)}" role="radio" aria-checked="${String(area.id === selectedRegion)}" style="--area-accent:${escapeHtml(area.color || "#e7bd77")}">
                    ${areaArtwork(area)}
                    <span class="map-card-body">
                      <span class="map-card-top">
                        <span class="map-card-index">0${idx + 1}</span>
                        <strong>${escapeHtml(area.title)}</strong>
                      </span>
                      <em class="map-card-sub">${escapeHtml(area.subtitle || "")}</em>
                      <span class="map-card-meta" data-region-count="${escapeHtml(area.id)}">0/${maxPerRegion} người · Sẵn sàng</span>
                    </span>
                  </button>`,
                  )
                  .join("")}
              </div>
            </section>

            <aside class="lobby-aside">
              <div class="lobby-launch">
                <div class="lobby-launch-head">
                  <span class="lobby-kicker">Sẵn sàng khởi hành</span>
                  <span class="lobby-hint" data-selected-map-occupancy>0/${maxPerRegion} người</span>
                </div>
                <p class="lobby-selection-summary" id="lobby-selection-summary"></p>
                <p id="entry-error" role="alert"></p>
                <button type="submit" id="lobby-launch-submit" class="lobby-cta">Vào Map Online</button>
                <p class="session-note">Mã khôi phục tài khoản được giữ riêng trong Cài đặt (⚙) khi vào game · Tự do khám phá · Xuất phát đi bộ.</p>
              </div>
            </aside>
          </div>
          <section id="game-mode-rules" class="lobby-rules-footer" aria-labelledby="lobby-rules-heading"></section>
        </section>
      </form>
    </div>`;

    parentEl.append(overlay);

    const stepNavBtns = [...overlay.querySelectorAll("[data-step-nav]")];
    const stepEntryEl = overlay.querySelector('[data-lobby-step="entry"]');
    const stepCharacterEl = overlay.querySelector('[data-lobby-step="character"]');
    const stepMapEl = overlay.querySelector('[data-lobby-step="map"]');
    const entryTabBtns = [...overlay.querySelectorAll("[data-entry-tab]")];
    const entryCreateForm = overlay.querySelector("#entry-create-form");
    const entryRestoreForm = overlay.querySelector("#entry-restore-form");
    const createNameInput = overlay.querySelector("#entry-create-name");
    const restoreCodeInput = overlay.querySelector("#entry-restore-code");
    const createErrorEl = overlay.querySelector("#entry-create-error");
    const restoreErrorEl = overlay.querySelector("#entry-restore-error");
    const restoreConfirmBox = overlay.querySelector("#entry-restore-confirm");
    const restoreConfirmMsg = overlay.querySelector("#entry-restore-confirm-message");
    const restoreConfirmBtn = overlay.querySelector("#entry-restore-confirm-btn");
    const restoreCancelBtn = overlay.querySelector("#entry-restore-cancel-btn");
    const restoreActionsEl = overlay.querySelector("#entry-restore-actions");
    const createSubmitBtn = overlay.querySelector("#entry-create-submit");
    const restoreSubmitBtn = overlay.querySelector("#entry-restore-submit");
    const entryCloseBtn = overlay.querySelector("#entry-close-btn");
    const backLobbyBtn = overlay.querySelector("#entry-back-lobby-btn");
    const restoreBackBtn = overlay.querySelector("#entry-restore-back-btn");

    const launchForm = overlay.querySelector("#lobby-launch-form");
    const lobbyCloseBtn = overlay.querySelector("#lobby-close-btn");
    const charNameEl = overlay.querySelector("#lobby-char-name");
    const charLevelEl = overlay.querySelector("#lobby-char-level");
    const charClassEl = overlay.querySelector("#lobby-char-class");
    const charStatsStripEl = overlay.querySelector("#lobby-char-stats-strip");
    const charExpBarEl = overlay.querySelector("#lobby-char-exp-bar");
    const charNoticeEl = overlay.querySelector("#lobby-char-notice");
    const switchCharacterBtn = overlay.querySelector("#switch-character-btn");
    const lobbyStatsBtn = overlay.querySelector("#lobby-stats-btn");
    const lobbySkillsBtn = overlay.querySelector("#lobby-skills-btn");
    const spotlightWrap = overlay.querySelector("#lobby-character-spotlight");
    const characterNextMapBtn = overlay.querySelector("#character-next-map-btn");
    const characterBackEntryBtn = overlay.querySelector("#character-back-entry-btn");
    const mapBackCharacterBtn = overlay.querySelector("#map-back-character-btn");
    const mapSelectedCharIcon = overlay.querySelector("#map-selected-char-icon");
    const mapSelectedCharLabel = overlay.querySelector("#map-selected-char-label");
    const mapSelectedCharMeta = overlay.querySelector("#map-selected-char-meta");

    const avatarGridWrap = overlay.querySelector("#lobby-avatar-grid-wrap");
    const errorEl = overlay.querySelector("#entry-error");
    const summaryEl = overlay.querySelector("#lobby-selection-summary");
    const regionButtons = [...overlay.querySelectorAll("[data-region]")];
    const modeButtons = [...overlay.querySelectorAll("[data-mode]")];
    const transportButtons = [...overlay.querySelectorAll("[data-transport]")];
    const gameModePickerEl = overlay.querySelector("#game-mode-picker");
    let currentLimit = maxPerRegion;
    let pendingConfirmCode = "";
    let localSkillPanel = null;
    let localStatsPanel = null;

    const clearRestoreConfirm = () => {
      pendingConfirmCode = "";
      if (restoreConfirmBox) restoreConfirmBox.hidden = true;
      if (restoreConfirmMsg) restoreConfirmMsg.textContent = "";
      if (restoreActionsEl) restoreActionsEl.hidden = false;
    };

    const getCurrentCharacterName = () =>
      cleanPlayerName(activeAccount?.name || savedName || "");

    const setEntryTab = (tab) => {
      entryTab = tab === "restore" ? "restore" : "create";
      entryTabBtns.forEach((btn) =>
        btn.setAttribute("aria-selected", String(btn.dataset.entryTab === entryTab)),
      );
      entryCreateForm.hidden = entryTab !== "create";
      entryRestoreForm.hidden = entryTab !== "restore";
      createErrorEl.textContent = "";
      restoreErrorEl.textContent = "";
      clearRestoreConfirm();
      if (entryTab === "create") createNameInput?.focus();
      else restoreCodeInput?.focus();
    };

    const syncStepNav = () => {
      const hasName = Boolean(getCurrentCharacterName());
      stepNavBtns.forEach((btn) => {
        const navStep = btn.dataset.stepNav;
        const isActive = navStep === currentStep;
        const canVisit = navStep === "entry" || hasName;
        btn.setAttribute("aria-current", isActive ? "step" : "false");
        btn.disabled = !canVisit;
        btn.setAttribute("aria-disabled", String(!canVisit));
      });
    };

    const setStep = (step) => {
      if (step === "entry") {
        currentStep = "entry";
      } else if (step === "map") {
        currentStep = "map";
      } else {
        currentStep = "character";
      }
      stepEntryEl.hidden = currentStep !== "entry";
      launchForm.hidden = currentStep === "entry";
      stepCharacterEl.hidden = currentStep !== "character";
      stepMapEl.hidden = currentStep !== "map";
      syncStepNav();
      if (currentStep === "entry") {
        setEntryTab(entryTab);
      } else if (currentStep === "character") {
        characterNextMapBtn?.focus();
      } else {
        overlay.querySelector("#lobby-launch-submit")?.focus();
      }
    };

    const syncCharacterCard = () => {
      const name = getCurrentCharacterName() || "Khách Huế";
      const lvl = Math.max(1, Number(activeAccount?.level) || 1);
      const exp = Math.max(0, Number(activeAccount?.exp) || 0);
      const nextExp = Math.max(1, Number(activeAccount?.nextLevelExp) || 100);
      const coins = Math.max(0, Math.floor(Number(activeAccount?.coins) || 0));
      const rankTitle = activeAccount?.title || getLevelTitle(lvl);
      const pct = Math.min(100, Math.round((exp / nextExp) * 100));
      const skills = activeAccount?.skills || initialStored?.skills || [];
      const stats = computeCharacterStats({
        avatarId: selectedAvatar,
        level: lvl,
        skills,
      });
      const avatarMeta =
        AVATAR_CATALOG.find((a) => a.id === selectedAvatar) || AVATAR_CATALOG[0];

      if (charNameEl) charNameEl.textContent = name;
      if (charLevelEl) {
        charLevelEl.textContent = `Lv.${lvl} · ${rankTitle} · ${exp}/${nextExp} EXP · ${coins} Xu`;
      }
      if (charClassEl) {
        charClassEl.textContent = `${avatarMeta?.label || selectedAvatar} · ${stats.classBadge} · ${stats.classLabel}`;
      }
      if (charStatsStripEl) {
        charStatsStripEl.innerHTML = renderLobbyCharacterStatsStrip(stats);
      }
      if (charExpBarEl) {
        charExpBarEl.style.width = `${pct}%`;
      }
      if (spotlightWrap) {
        spotlightWrap.innerHTML = renderCharacterSpotlight({
          avatarId: selectedAvatar,
          accountName: name,
          level: lvl,
          exp,
          nextLevelExp: nextExp,
          coins,
          title: rankTitle,
          skills,
        });
      }
      if (mapSelectedCharIcon) {
        mapSelectedCharIcon.innerHTML = chibiBadgeSvg(selectedAvatar);
      }
      if (mapSelectedCharLabel) {
        mapSelectedCharLabel.textContent = avatarMeta?.label || selectedAvatar;
      }
      if (mapSelectedCharMeta) {
        mapSelectedCharMeta.textContent = `${name} · Lv.${lvl} ${stats.classLabel} · ${coins} Xu`;
      }
      syncStepNav();
    };

    const refreshAvatarGrid = () => {
      if (!avatarGridWrap) return;
      avatarGridWrap.innerHTML = renderAvatarGrid(selectedAvatar, {
        playerLevel: Math.max(1, Number(activeAccount?.level) || 1),
        characters: activeCharacters,
        coins: Math.max(0, Math.floor(Number(activeAccount?.coins) || 0)),
        hasSessionToken: Boolean(activeSessionToken),
        allowLocalUnlock: Boolean(activeAccount && !activeAccount.id),
      });
      bindAvatarButtons();
    };

    const syncSelectedCharToAccount = (avatarId) => {
      const cleaned = cleanAvatarId(avatarId);
      if (!activeAccount) return;
      const charEntry = activeCharacters?.find((c) => c.avatarId === cleaned) || null;
      activeAccount = {
        ...activeAccount,
        selectedAvatar: cleaned,
        ...(charEntry
          ? {
              level: charEntry.level,
              exp: charEntry.exp,
              nextLevelExp: charEntry.nextLevelExp,
              coins: Math.max(0, Math.floor(Number(charEntry.coins) || 0)),
              title: charEntry.title,
            }
          : {}),
        ...(activeCharacters?.length ? { characters: activeCharacters } : {}),
      };
    };

    let unlockBusy = false;
    const bindAvatarButtons = () => {
      overlay.querySelectorAll("[data-avatar]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (btn.disabled) return;
          avatarExplicitlyChanged = true;
          selectedAvatar = cleanAvatarId(btn.dataset.avatar);
          if (!allowCancel) {
            saveAvatar(selectedAvatar);
            void accountApi.updateCharacterSelection({
              sessionToken: activeSessionToken,
              selectedAvatar,
            });
          }
          syncSelectedCharToAccount(selectedAvatar);
          refreshAvatarGrid();
          syncRadios();
        });
      });

      overlay.querySelectorAll("[data-unlock-avatar]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (btn.disabled || unlockBusy) return;
          const targetId = cleanAvatarId(btn.dataset.unlockAvatar);
          const targetLabel =
            AVATAR_CATALOG.find((a) => a.id === targetId)?.label || targetId;
          const cost = Number(btn.dataset.unlockCost) || 0;
          unlockBusy = true;
          btn.disabled = true;
          btn.textContent = "Đang mở…";
          try {
            if (!activeSessionToken && activeAccount && !activeAccount.id) {
              const payingAvatarId = cleanAvatarId(selectedAvatar);
              const baseChars = buildAccountCharacters({
                selectedAvatar: payingAvatarId,
                legacyLevel: activeAccount.level || 1,
                legacyExp: activeAccount.exp || 0,
                legacyCoins: activeAccount.coins || 0,
                existing: activeCharacters?.length ? activeCharacters : null,
                isMigration: !activeCharacters?.length,
              });
              const payingChar = baseChars.find((c) => c.avatarId === payingAvatarId);
              const curCoins = payingChar
                ? Math.max(0, Math.floor(Number(payingChar.coins) || 0))
                : Math.max(0, Math.floor(Number(activeAccount.coins) || 0));
              if (curCoins < cost) {
                if (errorEl) {
                  errorEl.textContent = `Cần ${cost} Xu để mở khóa ${targetLabel}.`;
                }
                return;
              }
              activeCharacters = baseChars.map((c) => {
                let next = c;
                if (c.avatarId === payingAvatarId) {
                  next = { ...next, coins: Math.max(0, curCoins - cost) };
                }
                if (c.avatarId === targetId) {
                  next = { ...next, unlocked: true, unlockedVia: "coins" };
                }
                return next;
              });
              selectedAvatar = targetId;
              saveAvatar(selectedAvatar);
              activeAccount = {
                ...activeAccount,
                selectedAvatar,
                characters: activeCharacters,
              };
              syncSelectedCharToAccount(selectedAvatar);
              accountApi.saveStoredAccount?.({
                account: activeAccount,
                characters: activeCharacters,
                pendingOfflineSync: true,
              });
              if (charNoticeEl) {
                charNoticeEl.textContent = `✨ Đã mở khóa sớm ${targetLabel} (${cost} Xu)!`;
              }
              refreshAvatarGrid();
              syncRadios();
              return;
            }

            const res = await accountApi.unlockAvatarWithCoins({
              avatarId: targetId,
              sessionToken: activeSessionToken,
            });
            if (!res?.ok || !res.account) {
              if (errorEl) {
                errorEl.textContent =
                  res?.message || "Không thể mở khóa nhân vật lúc này.";
              }
              refreshAvatarGrid();
              return;
            }
            if (errorEl) errorEl.textContent = "";
            activeCharacters =
              res.characters || res.account.characters || activeCharacters;
            activeAccount = res.account;
            avatarExplicitlyChanged = true;
            selectedAvatar = targetId;
            saveAvatar(selectedAvatar);
            syncSelectedCharToAccount(selectedAvatar);
            void accountApi.updateCharacterSelection({
              sessionToken: activeSessionToken,
              selectedAvatar,
            });
            if (charNoticeEl) {
              charNoticeEl.textContent = `✨ Đã mở khóa sớm ${targetLabel} (${res.cost ?? cost} Xu)!`;
            }
            refreshAvatarGrid();
            syncRadios();
          } finally {
            unlockBusy = false;
          }
        });
      });
    };

    const bindGameModeButtons = () => {
      overlay.querySelectorAll("[data-game-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (btn.disabled) return;
          selectedGameMode = cleanGameModeId(
            btn.dataset.gameMode,
            selectedRegion,
          );
          errorEl.textContent = "";
          syncRadios();
        });
      });
    };

    const refreshModePicker = () => {
      selectedGameMode = "free-roam";
      if (gameModePickerEl) {
        gameModePickerEl.innerHTML = renderGameModePicker(
          selectedRegion,
          selectedGameMode,
          roomCounts,
          currentLimit,
        );
        bindGameModeButtons();
      }
    };

    const syncRadios = () => {
      selectedGameMode = cleanGameModeId(selectedGameMode, selectedRegion);
      const rulesEl = overlay.querySelector("#game-mode-rules");
      if (rulesEl && rulesEl.dataset.mode !== selectedGameMode) {
        rulesEl.innerHTML = renderGameModeRules(selectedGameMode);
        rulesEl.dataset.mode = selectedGameMode;
      }
      overlay.querySelectorAll("[data-avatar]").forEach((btn) =>
        btn.setAttribute(
          "aria-checked",
          String(!btn.disabled && btn.dataset.avatar === selectedAvatar),
        ),
      );
      regionButtons.forEach((btn) =>
        btn.setAttribute(
          "aria-checked",
          String(btn.dataset.region === selectedRegion),
        ),
      );
      modeButtons.forEach((btn) =>
        btn.setAttribute(
          "aria-checked",
          String(btn.dataset.mode === selectedMode),
        ),
      );
      overlay.querySelectorAll("[data-game-mode]").forEach((btn) =>
        btn.setAttribute(
          "aria-checked",
          String(!btn.disabled && btn.dataset.gameMode === selectedGameMode),
        ),
      );
      transportButtons.forEach((btn) =>
        btn.setAttribute(
          "aria-checked",
          String(btn.dataset.transport === selectedTransport),
        ),
      );
      const areaTitle =
        areas.find((a) => a.id === selectedRegion)?.title || selectedRegion;
      const avatarTitle =
        AVATAR_CATALOG.find((a) => a.id === selectedAvatar)?.label ||
        selectedAvatar;
      const transportLabel =
        selectedTransport === "bike" ? "Xe đạp" : "Đi bộ";
      const modeTitle = getGameMode(selectedGameMode).shortTitle;
      const activeRoomKey = roomKeyFor(selectedRegion, selectedGameMode);
      const countInRoom = Number(
        roomCounts[activeRoomKey] ?? regionCounts[selectedRegion] ?? 0,
      );
      overlay
        .querySelectorAll("[data-selected-map-occupancy]")
        .forEach((el) => {
          el.textContent =
            countInRoom >= currentLimit
              ? `Đầy ${countInRoom}/${currentLimit}`
              : `${countInRoom}/${currentLimit} người`;
        });
      summaryEl.textContent = `${areaTitle} · ${modeTitle} · ${avatarTitle} · ${transportLabel}${
        exploreAllowed
          ? ` · ${selectedMode === "explore" ? "Chơi đơn" : "Online"}`
          : " · Online"
      }`;
      syncCharacterCard();
    };

    bindAvatarButtons();
    bindGameModeButtons();
    syncRadios();

    entryTabBtns.forEach((btn) =>
      btn.addEventListener("click", () => setEntryTab(btn.dataset.entryTab)),
    );

    restoreCodeInput?.addEventListener("input", () => {
      const raw = restoreCodeInput.value.toUpperCase().replace(/[^2-9A-HJ-KM-NP-Z-]/g, "");
      if (raw !== restoreCodeInput.value) restoreCodeInput.value = raw;
      restoreErrorEl.textContent = "";
      clearRestoreConfirm();
    });

    const cancelLobby = () => {
      if (allowCancel && !entryAccountSwitched) {
        disposed = true;
        localSkillPanel?.dispose?.();
        localSkillPanel = null;
        localStatsPanel?.dispose?.();
        localStatsPanel = null;
        window.removeEventListener("keydown", onOverlayKeyDown);
        overlay.remove();
        const canvasEl = document.querySelector("#game");
        if (canvasEl) {
          if (canvasEl.getAttribute?.("tabindex") === null) {
            canvasEl.setAttribute("tabindex", "-1");
          }
          canvasEl.focus?.({ preventScroll: true });
        }
        window.focus?.();
        resolve({ cancelled: true });
      }
    };

    const cancelEntry = () => {
      if (allowCancel && !entryAccountSwitched && options.forceStep1) {
        cancelLobby();
        return;
      }
      if (getCurrentCharacterName()) {
        setStep("character");
      }
    };

    const onOverlayKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (
        document.querySelector(
          "#skill-panel-modal:not([hidden]), #stats-panel-modal:not([hidden])",
        )
      ) {
        return;
      }
      if (currentStep === "entry" && canReturnExisting) {
        event.preventDefault();
        cancelEntry();
      } else if (
        (currentStep === "character" || currentStep === "map") &&
        allowCancel &&
        !entryAccountSwitched
      ) {
        event.preventDefault();
        cancelLobby();
      }
    };
    window.addEventListener("keydown", onOverlayKeyDown);

    stepNavBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        const target = btn.dataset.stepNav;
        if (target === "entry") {
          setEntryTab("restore");
          setStep("entry");
        } else if (target === "character" || target === "map") {
          if (!getCurrentCharacterName()) return;
          setStep(target);
        }
      });
    });

    entryCloseBtn?.addEventListener("click", cancelEntry);
    backLobbyBtn?.addEventListener("click", cancelEntry);
    restoreBackBtn?.addEventListener("click", cancelEntry);
    lobbyCloseBtn?.addEventListener("click", cancelLobby);
    characterNextMapBtn?.addEventListener("click", () => {
      errorEl.textContent = "";
      setStep("map");
    });
    characterBackEntryBtn?.addEventListener("click", () => {
      if (charNoticeEl) charNoticeEl.textContent = "";
      setEntryTab("restore");
      setStep("entry");
    });
    mapBackCharacterBtn?.addEventListener("click", () => {
      errorEl.textContent = "";
      setStep("character");
    });

    lobbyStatsBtn?.addEventListener("click", () => {
      if (!localStatsPanel) {
        localStatsPanel = initializeStatsPanelUI({
          getState: () => ({
            avatarId: selectedAvatar,
            account: activeAccount,
            skills: activeAccount?.skills || initialStored?.skills || [],
          }),
        });
      }
      localStatsPanel?.open(selectedAvatar);
    });

    lobbySkillsBtn?.addEventListener("click", () => {
      const handleUpdated = (res) => {
        if (res?.account) {
          activeAccount = res.account;
          if (Array.isArray(res.account.characters)) {
            activeCharacters = res.account.characters;
          }
          syncSelectedCharToAccount(selectedAvatar);
          refreshAvatarGrid();
          syncRadios();
        }
      };
      if (typeof options.onOpenSkills === "function") {
        options.onOpenSkills({
          avatarId: selectedAvatar,
          account: activeAccount,
          sessionToken: activeSessionToken,
          onAccountUpdate: handleUpdated,
        });
        return;
      }
      if (!localSkillPanel) {
        localSkillPanel = initializeSkillPanelUI({
          getState: () => ({
            avatarId: selectedAvatar,
            account: activeAccount,
            sessionToken: activeSessionToken,
          }),
          onAccountUpdate: handleUpdated,
        });
      }
      localSkillPanel?.open(selectedAvatar);
    });

    switchCharacterBtn?.addEventListener("click", () => {
      if (charNoticeEl) charNoticeEl.textContent = "";
      setEntryTab("restore");
      setStep("entry");
    });

    let entryBusy = false;
    let entryAccountSwitched = false;
    entryCreateForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (entryBusy) return;
      const cleanName = cleanPlayerName(createNameInput?.value || "");
      if (!cleanName) {
        createErrorEl.textContent = "Hãy nhập tên nhân vật từ 1 đến 18 ký tự.";
        createNameInput?.focus();
        return;
      }
      entryBusy = true;
      createSubmitBtn.disabled = true;
      createSubmitBtn.textContent = "Đang tạo tài khoản…";
      createErrorEl.textContent = "";
      try {
        if (!isAvatarUnlockedForLevel(selectedAvatar, 1)) {
          selectedAvatar = getFirstUnlockedAvatarForLevel(1);
        }
        const res = await accountApi.createCharacterAccount({
          name: cleanName,
          selectedAvatar,
        });
        if (!res.ok) {
          createErrorEl.textContent =
            res.message || "Không thể tạo tài khoản. Vui lòng thử lại.";
          return;
        }
        activeAccount = res.account;
        activeSessionToken = res.sessionToken || null;
        activeRestoreCode = res.restoreCode || "";
        activeCharacters = res.characters || res.account?.characters || [];
        entryAccountSwitched = true;
        if (lobbyCloseBtn) lobbyCloseBtn.hidden = true;
        savePlayerName(res.account.name);
        saveAvatar(res.account.selectedAvatar || selectedAvatar);
        if (charNoticeEl) {
          charNoticeEl.textContent = activeRestoreCode
            ? "Tài khoản mới đã sẵn sàng · Xem mã khôi phục trong Cài đặt (⚙) sau khi vào game."
            : "";
        }
        refreshAvatarGrid();
        syncRadios();
        setStep("character");
      } finally {
        entryBusy = false;
        createSubmitBtn.disabled = false;
        createSubmitBtn.textContent = "Đăng nhập & Chọn nhân vật →";
      }
    });

    const runRestore = async (normalizedCode, force = false) => {
      if (entryBusy) return;
      entryBusy = true;
      restoreSubmitBtn.disabled = true;
      restoreSubmitBtn.textContent = "Đang khôi phục…";
      if (restoreConfirmBtn) {
        restoreConfirmBtn.disabled = true;
        restoreConfirmBtn.textContent = "Đang đăng nhập…";
      }
      if (restoreCancelBtn) restoreCancelBtn.disabled = true;
      restoreErrorEl.textContent = "";
      try {
        const res = await accountApi.restoreCharacterAccount({
          restoreCode: normalizedCode,
          force,
        });
        if (res.requiresConfirm) {
          pendingConfirmCode = normalizedCode;
          if (restoreConfirmMsg) {
            restoreConfirmMsg.textContent = formatRestoreOnlineConfirmText(
              res.account,
            );
          }
          if (restoreConfirmBox) restoreConfirmBox.hidden = false;
          if (restoreActionsEl) restoreActionsEl.hidden = true;
          restoreConfirmBtn?.focus();
          return;
        }
        if (!res.ok) {
          clearRestoreConfirm();
          restoreErrorEl.textContent =
            res.message || "Không tìm thấy tài khoản khớp với mã này.";
          return;
        }
        clearRestoreConfirm();
        activeAccount = res.account;
        activeSessionToken = res.sessionToken || null;
        activeRestoreCode = res.restoreCode || "";
        activeCharacters = res.characters || res.account?.characters || [];
        entryAccountSwitched = true;
        if (lobbyCloseBtn) lobbyCloseBtn.hidden = true;
        selectedAvatar = cleanAvatarId(res.account.selectedAvatar);
        if (
          !isAvatarUnlockedForAccount(selectedAvatar, {
            characters: activeCharacters,
            level: res.account.level || 1,
          })
        ) {
          selectedAvatar = getFirstUnlockedAvatarForAccount({
            characters: activeCharacters,
            level: res.account.level || 1,
          });
        }
        syncSelectedCharToAccount(selectedAvatar);
        avatarExplicitlyChanged = false;
        savePlayerName(res.account.name);
        saveAvatar(selectedAvatar);
        refreshAvatarGrid();
        if (charNoticeEl) {
          charNoticeEl.textContent = `Đã khôi phục ${res.account.name} (Lv.${activeAccount.level}).`;
        }
        syncRadios();
        setStep("character");
      } finally {
        entryBusy = false;
        restoreSubmitBtn.disabled = false;
        restoreSubmitBtn.textContent = "Khôi phục & Chọn nhân vật →";
        if (restoreConfirmBtn) {
          restoreConfirmBtn.disabled = false;
          restoreConfirmBtn.textContent = "Vẫn đăng nhập & đăng xuất phiên cũ";
        }
        if (restoreCancelBtn) restoreCancelBtn.disabled = false;
      }
    };

    entryRestoreForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (entryBusy) return;
      const normalized = normalizeClientRestoreCode(restoreCodeInput?.value || "");
      if (!normalized) {
        restoreErrorEl.textContent =
          "Mã khôi phục nhân vật phải gồm đúng 10 ký tự hợp lệ (không dùng 0, O, 1, I, L).";
        restoreCodeInput?.focus();
        return;
      }
      await runRestore(normalized, false);
    });

    restoreConfirmBtn?.addEventListener("click", () => {
      if (!pendingConfirmCode || entryBusy) return;
      void runRestore(pendingConfirmCode, true);
    });

    restoreCancelBtn?.addEventListener("click", () => {
      if (entryBusy) return;
      clearRestoreConfirm();
      restoreCodeInput?.focus();
    });

    regionButtons.forEach((btn) =>
      btn.addEventListener("click", () => {
        selectedRegion = btn.dataset.region;
        errorEl.textContent = "";
        refreshModePicker();
        syncRadios();
        options.onRegionSelect?.(selectedRegion);
      }),
    );

    modeButtons.forEach((btn) =>
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        selectedMode = cleanMode(btn.dataset.mode);
        syncRadios();
      }),
    );

    transportButtons.forEach((btn) =>
      btn.addEventListener("click", () => {
        selectedTransport = cleanTransport(btn.dataset.transport);
        syncRadios();
      }),
    );

    let disposed = false;

    const invalidateLobbySession = (noticeMessage) => {
      activeAccount = null;
      activeSessionToken = null;
      activeRestoreCode = "";
      entryAccountSwitched = true;
      accountApi.clearStoredAccount();
      clearSavedPlayerName();
      if (entryCloseBtn) entryCloseBtn.hidden = true;
      if (backLobbyBtn) backLobbyBtn.hidden = true;
      if (restoreBackBtn) restoreBackBtn.hidden = true;
      if (lobbyCloseBtn) lobbyCloseBtn.hidden = true;
      setEntryTab("restore");
      setStep("entry");
      if (restoreErrorEl) {
        restoreErrorEl.textContent =
          noticeMessage ||
          "Phiên nhân vật đã hết hạn hoặc đã khôi phục ở máy khác. Hãy nhập mã khôi phục hoặc tạo nhân vật mới.";
      }
    };

    if (activeSessionToken) {
      void accountApi
        .fetchCurrentAccount({ sessionToken: activeSessionToken })
        .then((res) => {
          if (disposed || !overlay.isConnected) return;
          if (res?.ok && res.account) {
            activeCharacters = res.characters || res.account.characters || activeCharacters;
            activeAccount = {
              ...res.account,
              ...(Array.isArray(res.skills) ? { skills: res.skills } : {}),
              ...(res.loadouts ? { loadouts: res.loadouts } : {}),
              ...(Array.isArray(res.inventory) ? { inventory: res.inventory } : {}),
              ...(res.inventoryByAvatar ? { inventoryByAvatar: res.inventoryByAvatar } : {}),
              ...(res.equippedGearByAvatar ? { equippedGearByAvatar: res.equippedGearByAvatar } : {}),
              ...(res.gearEnhancementsByAvatar ? { gearEnhancementsByAvatar: res.gearEnhancementsByAvatar } : {}),
              ...(res.quickSlotsByAvatar ? { quickSlotsByAvatar: res.quickSlotsByAvatar } : {}),
              ...(Number.isFinite(Number(res.bossKills)) ? { bossKills: Number(res.bossKills) } : {}),
              ...(res.talentsByAvatar ? { talentsByAvatar: res.talentsByAvatar } : {}),
              ...(res.talentResetState ? { talentResetState: res.talentResetState } : {}),
              ...(Array.isArray(activeCharacters) && activeCharacters.length > 0
                ? { characters: activeCharacters }
                : {}),
            };
            if (!avatarExplicitlyChanged && res.account.selectedAvatar) {
              selectedAvatar = cleanAvatarId(res.account.selectedAvatar);
              saveAvatar(selectedAvatar);
            }
            if (
              !isAvatarUnlockedForAccount(selectedAvatar, {
                characters: activeCharacters,
                level: res.account.level || 1,
              })
            ) {
              selectedAvatar = getFirstUnlockedAvatarForAccount({
                characters: activeCharacters,
                level: res.account.level || 1,
              });
              saveAvatar(selectedAvatar);
            }
            syncSelectedCharToAccount(selectedAvatar);
            refreshAvatarGrid();
            syncRadios();
          } else if (res?.unauthorized) {
            invalidateLobbySession(
              res.message ||
                "Phiên nhân vật đã hết hạn hoặc đã khôi phục ở máy khác. Hãy nhập mã khôi phục hoặc tạo nhân vật mới.",
            );
          }
        });
    }

    void Promise.resolve(fetchSummary()).then((summary) => {
      if (disposed || !summary || !overlay.isConnected) return;
      if (summary.offlineStatic) {
        const occEl = overlay.querySelector("[data-room-occupancy]");
        if (occEl) occEl.textContent = "Chơi đơn · Máy chủ tĩnh";
        const ctaBtn = launchForm.querySelector(".lobby-cta");
        if (ctaBtn) ctaBtn.textContent = "Vào Map";
        return;
      }
      currentLimit = Number.isFinite(summary.limit)
        ? summary.limit
        : maxPerRegion;
      const occEl = overlay.querySelector("[data-room-occupancy]");
      if (occEl && Number.isFinite(summary.players)) {
        occEl.textContent = `${summary.players} người đang online`;
      }
      if (summary.rooms && typeof summary.rooms === "object") {
        for (const [k, v] of Object.entries(summary.rooms)) {
          roomCounts[k] = Number(v || 0);
        }
      }
      if (summary.regions && typeof summary.regions === "object") {
        for (const area of areas) {
          const count = Number(summary.regions[area.id] || 0);
          regionCounts[area.id] = count;
          if (!(area.id in roomCounts)) roomCounts[area.id] = count;
          const countEl = overlay.querySelector(
            `[data-region-count="${area.id}"]`,
          );
          if (countEl) {
            if (!regionSupportsSpecialModes(area.id) && count >= currentLimit) {
              countEl.textContent = `Đầy ${count}/${currentLimit} người`;
              countEl.classList.add("is-full");
              countEl.classList.remove("is-active");
            } else {
              countEl.textContent =
                count > 0
                  ? `${count} người đang ở khu này`
                  : `0/${currentLimit} người · Sẵn sàng`;
              countEl.classList.toggle("is-active", count > 0);
              countEl.classList.toggle(
                "is-full",
                !regionSupportsSpecialModes(area.id) && count >= currentLimit,
              );
            }
          }
        }
      }
      refreshModePicker();
      syncRadios();
    });

    launchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const mode = exploreAllowed ? cleanMode(selectedMode) : "online";
      if (mode === "online" && activeAccount?.id && !activeSessionToken) {
        invalidateLobbySession(
          "Phiên nhân vật đã hết hạn hoặc đã khôi phục ở máy khác. Hãy nhập mã khôi phục hoặc tạo nhân vật mới.",
        );
        return;
      }
      const name = getCurrentCharacterName();
      if (!name) {
        setEntryTab("create");
        setStep("entry");
        createErrorEl.textContent = "Hãy tạo hoặc khôi phục nhân vật trước khi vào bản đồ.";
        return;
      }
      const gameMode = "free-roam";
      const activeRoomKey = roomKeyFor(selectedRegion, gameMode);
      if (
        mode === "online" &&
        Number(roomCounts[activeRoomKey] || 0) >= currentLimit
      ) {
        errorEl.textContent =
          "Phòng chơi này đã đủ 10 người. Hãy chọn khu vực hoặc chế độ khác.";
        return;
      }
      disposed = true;
      localSkillPanel?.dispose?.();
      localSkillPanel = null;
      localStatsPanel?.dispose?.();
      localStatsPanel = null;
      window.removeEventListener("keydown", onOverlayKeyDown);
      savePlayerName(name);
      saveAvatar(selectedAvatar);
      if (activeSessionToken) {
        void accountApi.updateCharacterSelection({
          sessionToken: activeSessionToken,
          selectedAvatar,
        });
      }
      onStart();
      overlay.remove();
      const canvasEl = document.querySelector("#game");
      if (canvasEl) {
        if (canvasEl.getAttribute?.("tabindex") === null) {
          canvasEl.setAttribute("tabindex", "-1");
        }
        canvasEl.focus?.({ preventScroll: true });
      }
      window.focus?.();
      resolve({
        name,
        mode,
        gameMode,
        avatar: selectedAvatar,
        region: selectedRegion,
        transportMode: "foot",
        activity: gameMode,
        account: activeAccount,
        sessionToken: activeSessionToken,
        restoreCode: activeRestoreCode,
      });
    });

    if (currentStep === "entry") {
      if (entryTab === "create") createNameInput?.focus();
      else restoreCodeInput?.focus();
    } else if (currentStep === "character") {
      characterNextMapBtn?.focus();
    } else {
      overlay.querySelector("#lobby-launch-submit")?.focus();
    }
  });
}

export function createSessionPanel(session) {
  document.querySelector("#session-panel")?.remove();
  const panel = document.createElement("section");
  panel.id = "session-panel";
  panel.innerHTML =
    '<details><summary></summary><ul></ul></details><span class="connection-status" role="status"></span>';
  const summary = panel.querySelector("summary"),
    list = panel.querySelector("ul"),
    status = panel.querySelector(".connection-status");
  const modeTitle = getGameMode(
    session.gameMode || session.activity || DEFAULT_GAME_MODE_ID,
  ).shortTitle;
  summary.textContent =
    session.mode === "online"
      ? `${modeTitle} · Đang kết nối…`
      : `${session.name} · Khám phá`;
  document.querySelector(".utility-toolbar").append(panel);
  return {
    status(text) {
      status.textContent = text;
    },
    snapshot(message, selfId, areas) {
      const limit = Number.isFinite(message.limit) ? message.limit : 10;
      const label = getGameMode(
        message.gameMode || session.gameMode || DEFAULT_GAME_MODE_ID,
      ).shortTitle;
      summary.textContent = `${label} · ${message.players.filter((p) => p.connected).length}/${limit} người`;
      list.replaceChildren(
        ...message.players.map((p) => {
          const li = document.createElement("li");
          const lvlLabel = Number.isFinite(p.level) && p.level > 0 ? `Lv.${p.level} ` : "";
          li.textContent = `${lvlLabel}${p.name}${p.id === selfId ? " (bạn)" : ""} · ${areas.find((a) => a.id === p.region)?.title || p.region}${p.connected ? "" : " · Mất kết nối"}`;
          return li;
        }),
      );
    },
    fallback(text) {
      summary.textContent = `${session.name} · Chơi đơn`;
      list.replaceChildren();
      status.textContent = text || "Đang chơi chế độ Một mình.";
    },
    remove() {
      panel.remove();
    },
  };
}
