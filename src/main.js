import "./styles.css";
import "./mobile.css";
import "./touch-layout.css";
import "./ui/session.css";
import "./modules/game-modes/tag-chase/tag-chase.css";
import "./core/world/river-activities.css";
import "./core/world/cafe-lounge.css";
import "./core/world/snack-stalls.css";
import "./core/world/youth-rides.css";
import "./core/world/binoculars.css";
import "./ui/capture-share.css";
import "./ui/account-settings.css";
import "./ui/skill-panel.css";
import "./ui/stats-panel.css";
import "./ui/inventory-shop.css";
import "./ui/boss-directory.css";
import "./ui/pvp.css";
import onlineConfig from "./data/online-config.json" with { type: "json" };
import {
  chooseSession,
  clearSavedPlayerName,
  createSessionPanel,
  getSavedAvatar,
  renderHudPlayerProfile,
  saveAvatar,
  showSessionReplacedNotice,
} from "./ui/SessionUI.js";
import { cleanAvatarId } from "./core/network/protocol.js";
import {
  clearStoredAccount,
  createCharacterAccount,
  fetchCurrentAccount,
  hasHigherLocalProgress,
  loadStoredAccount,
  mergeAccountSnapshots,
  saveStoredAccount,
  syncAccountProgress,
} from "./core/network/accountClient.js";
import {
  applyCharacterExpGain,
  getFirstUnlockedAvatarForAccount,
  getLevelTitle,
  isAvatarUnlockedForAccount,
} from "./core/progression/progressionCatalog.js";
import { getSkillLevelMilestonesForLevel } from "./core/progression/skillsCatalog.js";
import {
  getTalentMilestonesOnGain,
  sanitizeTalentResetState,
  sanitizeTalentsByAvatar,
} from "./core/progression/talentsCatalog.js";
import {
  getItemDefinition,
  inventoryListToMap,
  inventoryMapToList,
  sanitizeAccountInventory,
  sanitizeInventoryByAvatar,
} from "./core/progression/itemsCatalog.js";
import {
  cleanMode,
  clearActiveSession,
  loadActiveSession,
  markSessionInactive,
  saveActiveSession,
} from "./core/network/sessionPersistence.js";
import {
  cleanGameModeId,
  DEFAULT_GAME_MODE_ID,
} from "./modules/game-modes/registry.js";
import { setRiderIdentity } from "./core/vehicle/RiderIdentity.js";
import { CityAudio } from "./core/audio/CityAudio.js";
import { GamePresenter as Game } from "./app/GamePresenter.js";
import { geoDistricts as districts } from "./modules/areas/AreaModel.js";
import {
  initializeMobileUI,
  initializeLandscapeMode,
  isMobileViewport,
} from "./ui/MobileUI.js";
import { initializeCaptureShareUI } from "./ui/CaptureShareUI.js";
import { initializeAccountSettingsUI } from "./ui/AccountSettingsUI.js";
import { initializeSkillPanelUI } from "./ui/SkillPanelUI.js";
import { initializeStatsPanelUI } from "./ui/StatsPanelUI.js";
import { initializeInventoryShopUI } from "./ui/InventoryShopUI.js";
import { initializeBossDirectoryUI, renderBossHudIconSvg } from "./ui/BossDirectoryUI.js";
import { bindMultiTouchAction } from "./core/input/TouchControls.js";
import { loadGeography } from "./modules/areas/AreaModel.js";
import { areaIsEnabled, defaultArea } from "./app/catalog.js";

document.querySelector("#app").innerHTML = `
  <canvas id="game" tabindex="-1"></canvas>
  <div id="speed-vignette" aria-hidden="true"></div>
  <div id="scene-loading" role="status"><div class="loading-box"><span data-loading-text>Đang chuẩn bị hành trình bên sông Hương…</span><span class="loading-track"><i class="loading-fill" data-loading-bar></i></span><small class="loading-pct" data-loading-pct>6%</small><div class="loading-actions" data-loading-actions hidden></div></div></div><div id="asset-notice" role="status" hidden>Một số cảnh vật chưa tải được. Đang dùng mô hình dự phòng.</div>
  <div class="hud">
    <div class="topbar">
      <div class="topbar-left">
        <div class="brand"><div class="brand-area-head"><small>Huế · City Tour</small><h1 id="brand-area-title">${defaultArea?.title || "Huế · City Tour"}</h1><div class="map-note">Tọa độ OSM · kiến trúc ước lượng</div></div><div class="brand-account" id="brand-account" hidden><div class="brand-user-meta" id="brand-user-meta">${renderHudPlayerProfile()}</div><div class="brand-actions"><button id="stats-panel-open-btn" type="button" title="Xem 6 chỉ số RPG nhân vật">📊 Chỉ số</button><button id="inventory-shop-open-btn" type="button" title="Mở Balo, Trang bị &amp; Phím tắt 1–4 [P]" aria-label="Mở Balo và Cửa hàng [P]"><span class="hud-btn-icon" aria-hidden="true">🎒</span><span class="hud-btn-label">Balo [P]</span></button><button id="hud-character-btn" class="hud-nav-icon-btn" type="button" title="Về trang chọn nhân vật" aria-label="Về trang chọn nhân vật"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16.8 5.2l1.2 1.2 2.2-2.2"/></svg><span class="hud-btn-label">Chọn nhân vật</span></button><button id="hud-map-btn" class="hud-nav-icon-btn" type="button" title="Về trang chọn map khu vực" aria-label="Về trang chọn map khu vực"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 6.5 9 4 15 6.5 21 4 21 17.5 15 20 9 17.5 3 20"/><line x1="9" y1="4" x2="9" y2="17.5"/><line x1="15" y1="6.5" x2="15" y2="20"/></svg><span class="hud-btn-label">Chọn map khu vực</span></button></div></div></div>
        <div class="boss-left-hud" id="boss-left-hud" hidden>
          <button id="boss-directory-open-btn" class="boss-hud-btn" type="button" title="Danh sách Boss quái &amp; tự động dẫn đường" aria-label="Mở danh sách Boss quái">
            <span class="boss-hud-icon-wrap" aria-hidden="true">${renderBossHudIconSvg()}</span>
            <span class="boss-hud-text">
              <strong class="boss-hud-title">BOSS</strong>
              <span class="boss-hud-count" id="boss-hud-count">0/0</span>
            </span>
          </button>
        </div>
      </div>
      <div id="hud-top-center" class="hud-top-center">
        <aside id="boss-nav-banner" class="boss-nav-banner" role="status" hidden>
          <span class="boss-nav-name" data-boss-nav-name>🧭 Đang đến Boss…</span>
          <span class="boss-nav-dist" data-boss-nav-dist>0 m</span>
          <button type="button" class="boss-nav-stop" data-boss-nav-stop>✕ Dừng</button>
        </aside>
        <aside id="boost-banner" role="status" hidden><span class="boost-label">⚡ +10% TỐC ĐỘ</span><i class="boost-track"><b class="boost-fill"></b></i></aside>
        <aside id="charm-toast" role="status" hidden>✨ Vật phẩm bùa tăng tốc vừa làm mới ngẫu nhiên trên bản đồ!</aside>
        <aside id="collision-toast" role="alert" hidden><strong>⚠ Va chạm giao thông!</strong><p id="collision-message"></p><span>Space để phanh · Quan sát và đi bên phải</span></aside>
        <article class="card" id="landmark-card"><span>Di sản bên đường</span><h2></h2><p></p></article>
      </div>
      <div class="topbar-right">
        <div class="topbar-controls-row">
          <div class="utility-buttons"><button id="landscape-toggle" type="button" aria-pressed="false" title="Chơi ngang">↔</button></div>
          <div class="tour-toolbar"><button id="map-toggle" type="button" title="Hiện / Ẩn bản đồ khu vực [M]" aria-label="Hiện hoặc ẩn bản đồ khu vực [M]" aria-pressed="false" aria-expanded="false" aria-controls="map-panel"><span class="hud-btn-icon" aria-hidden="true">🗺</span><span class="hud-btn-label">Bản đồ</span></button><button id="reset" title="Về đầu khu vực [Backspace]" aria-label="Về đầu khu vực [Backspace]"><span class="hud-btn-icon" aria-hidden="true">↺</span><span class="hud-btn-label">Về đầu</span></button></div>
        </div>
        <div class="utility-toolbar"></div>
      </div>
    </div>
    <div class="hud-spacer" aria-hidden="true"></div>
    <div class="skill-bar" id="skill-bar" role="group" aria-label="Kỹ năng nhân vật">
      <aside id="skill-feedback-pill" class="skill-feedback-pill" role="status" hidden></aside>
      <div class="skill-hud-row">
        <div class="skill-arc-group">
          <button type="button" class="skill-slot" data-skill-slot="slot1" title="Ô kỹ năng 1 [Q]"><svg class="skill-ring" viewBox="0 0 44 44" aria-hidden="true"><circle class="skill-ring-track" cx="22" cy="22" r="20"/><circle class="skill-ring-arc" cx="22" cy="22" r="20"/></svg><span class="skill-icon" aria-hidden="true">✨</span><span class="skill-short">Kỹ năng 1</span><span class="skill-cd-overlay" hidden></span><span class="skill-rage-pct" hidden>0%</span><kbd class="skill-key">Q</kbd></button>
          <button type="button" class="skill-slot" data-skill-slot="slot2" title="Ô kỹ năng 2 [E]"><svg class="skill-ring" viewBox="0 0 44 44" aria-hidden="true"><circle class="skill-ring-track" cx="22" cy="22" r="20"/><circle class="skill-ring-arc" cx="22" cy="22" r="20"/></svg><span class="skill-icon" aria-hidden="true">⚡</span><span class="skill-short">Kỹ năng 2</span><span class="skill-cd-overlay" hidden></span><span class="skill-rage-pct" hidden>0%</span><kbd class="skill-key">E</kbd></button>
          <button type="button" class="skill-slot" data-skill-slot="slot3" title="Ô kỹ năng 3 [R]"><svg class="skill-ring" viewBox="0 0 44 44" aria-hidden="true"><circle class="skill-ring-track" cx="22" cy="22" r="20"/><circle class="skill-ring-arc" cx="22" cy="22" r="20"/></svg><span class="skill-icon" aria-hidden="true">🔥</span><span class="skill-short">Nộ</span><span class="skill-cd-overlay" hidden></span><span class="skill-rage-pct">0%</span><kbd class="skill-key">R</kbd></button>
          <button type="button" class="skill-slot is-empty" data-skill-slot="slot4" title="Ô kỹ năng 4 [F] · Trống"><svg class="skill-ring" viewBox="0 0 44 44" aria-hidden="true"><circle class="skill-ring-track" cx="22" cy="22" r="20"/><circle class="skill-ring-arc" cx="22" cy="22" r="20"/></svg><span class="skill-icon" aria-hidden="true">＋</span><span class="skill-short">Trống</span><span class="skill-cd-overlay" hidden></span><span class="skill-rage-pct" hidden>0%</span><kbd class="skill-key">F</kbd></button>
          <button type="button" class="skill-slot is-empty" data-skill-slot="slot5" title="Ô kỹ năng 5 [V] · Trống"><svg class="skill-ring" viewBox="0 0 44 44" aria-hidden="true"><circle class="skill-ring-track" cx="22" cy="22" r="20"/><circle class="skill-ring-arc" cx="22" cy="22" r="20"/></svg><span class="skill-icon" aria-hidden="true">＋</span><span class="skill-short">Trống</span><span class="skill-cd-overlay" hidden></span><span class="skill-rage-pct" hidden>0%</span><kbd class="skill-key">V</kbd></button>
        </div>
      </div>
    </div>
    <div class="bottom">
      <section class="map-panel" id="map-panel" hidden><div class="map-panel-head"><button id="expand-map" title="Mở rộng / Thu nhỏ bản đồ">BẢN ĐỒ KHU VỰC ↗</button><button id="close-map" type="button" title="Ẩn bản đồ [M]" aria-label="Ẩn bản đồ">✕</button></div><div class="map-info-line"><span class="map-city-kicker">Huế · City Tour</span> · <span class="map-area-title" id="map-area-title">Khoa Quốc tế → Tràng Tiền</span></div><canvas id="minimap" width="480" height="340" aria-label="Bản đồ khu vực và tọa độ di chuyển"></canvas><div class="map-coords" id="map-coords">16.45898°N · 107.58096°E</div><div class="map-local-coords" id="map-local-coords">X: 313 m · Z: -283 m</div><a id="open-osm" href="https://www.openstreetmap.org/" target="_blank" rel="noopener noreferrer">Đối chiếu OSM ↗</a></section>
      <div class="touch-controls"><div class="thumbstick" id="move-stick" role="group" aria-label="Cần lái bên trái: kéo nhẹ để đi bộ, kéo hết mức để chạy, hoặc rẽ"><span class="stick-arrows" aria-hidden="true">＋</span><span id="stick-thumb" aria-hidden="true"></span><span class="touch-caption">ĐI / RẼ</span></div><button id="touch-attack" class="touch-combat-action touch-attack" type="button" aria-label="Đánh thường">⚔<small>ĐÁNH</small></button><button id="touch-dodge" class="touch-combat-action touch-dodge" type="button" aria-label="Lướt né">↝<small>NÉ</small></button><button id="touch-jump" class="touch-jump-action" type="button" aria-label="Nhảy bật cao và tăng tốc khi đi bộ">↟<small>NHẢY</small></button></div>
      <aside id="quick-feedback-pill" class="quick-feedback-pill" role="status" hidden></aside>
      <div class="charm-bar" id="charm-bar" role="group" aria-label="Thanh dùng nhanh bùa hồi máu và tốc độ 1–4">
        <button type="button" class="charm-slot" data-quick-slot="0" data-item-id="heal-lotus-s" data-category="healing_charm" disabled aria-disabled="true" title="Trà Sen Hồi Sinh [1]"><svg class="charm-ring" viewBox="0 0 44 44" aria-hidden="true"><circle class="charm-track" cx="22" cy="22" r="20"/><circle class="charm-arc" cx="22" cy="22" r="20"/></svg><span class="charm-icon" aria-hidden="true">🍵</span><span class="charm-pct">+22% HP</span><span class="charm-cd" hidden></span><span class="charm-count">0</span><kbd class="charm-key">1</kbd></button>
        <button type="button" class="charm-slot" data-quick-slot="1" data-item-id="speed-10" data-category="speed_charm" data-tier="10" disabled aria-disabled="true" title="Bùa Gió Nhẹ (+10%) [2]"><svg class="charm-ring" viewBox="0 0 44 44" aria-hidden="true"><circle class="charm-track" cx="22" cy="22" r="20"/><circle class="charm-arc" cx="22" cy="22" r="20"/></svg><span class="charm-icon" aria-hidden="true">🍃</span><span class="charm-pct">+10%</span><span class="charm-cd" hidden></span><span class="charm-count">0</span><kbd class="charm-key">2</kbd></button>
        <button type="button" class="charm-slot" data-quick-slot="2" data-item-id="speed-20" data-category="speed_charm" data-tier="20" disabled aria-disabled="true" title="Bùa Lướt Gió (+20%) [3]"><svg class="charm-ring" viewBox="0 0 44 44" aria-hidden="true"><circle class="charm-track" cx="22" cy="22" r="20"/><circle class="charm-arc" cx="22" cy="22" r="20"/></svg><span class="charm-icon" aria-hidden="true">💨</span><span class="charm-pct">+20%</span><span class="charm-cd" hidden></span><span class="charm-count">0</span><kbd class="charm-key">3</kbd></button>
        <button type="button" class="charm-slot" data-quick-slot="3" data-item-id="speed-30" data-category="speed_charm" data-tier="30" disabled aria-disabled="true" title="Bùa Tia Chớp (+30%) [4]"><svg class="charm-ring" viewBox="0 0 44 44" aria-hidden="true"><circle class="charm-track" cx="22" cy="22" r="20"/><circle class="charm-arc" cx="22" cy="22" r="20"/></svg><span class="charm-icon" aria-hidden="true">⚡</span><span class="charm-pct">+30%</span><span class="charm-cd" hidden></span><span class="charm-count">0</span><kbd class="charm-key">4</kbd></button>
      </div>
      <div class="ride-panel"><div class="status"><strong id="destination">Quốc Học · Lê Lợi</strong><div id="distance">Đang đứng · Vẫy tay</div><div class="progress"><i id="progress"></i></div></div><div class="speed"><strong id="speed">0</strong><span>KM/H</span></div><div class="guide"><b>WASD</b> đi/lái · <b>Space</b> nhảy / phanh · <b>Chuột phải/J</b> đánh · <b>Shift</b> né / chạy · <b>Q·E·R·F·V</b> skill · <b>1-4</b> bùa · <b>P</b> balo · <b>I</b> tự đánh · <b>G</b> NPC · <b>M</b> bản đồ</div></div>
    </div>
  </div>
  <aside id="orientation-hint" role="status" hidden><p id="orientation-message"></p><button id="dismiss-orientation">Đã hiểu</button></aside><a class="map-attribution" target="_blank" rel="noopener noreferrer">© Thanh Tran</a>`;

const audio = new CityAudio();
const landscape = initializeLandscapeMode();
let autoLandscapeDone = false;
const primeAudio = async ({ notifyOnBlock = false } = {}) => {
  const ok = await audio.tryUnlock();
  if (!ok && notifyOnBlock && audio.enabled) {
    audio.onStatus("Chạm màn hình hoặc phím bất kỳ để bật tiếng.");
  }
  return ok;
};
const onAudioGesture = () => {
  if (!audio.enabled || audio.ctx?.state === "running") return;
  void audio.tryUnlock();
};
for (const evt of ["pointerdown", "touchstart", "mousedown", "keydown", "click"]) {
  window.addEventListener(evt, onAudioGesture, { capture: true, passive: true });
}
void primeAudio();
const onStart = () => {
  void primeAudio({ notifyOnBlock: true });
  if (!autoLandscapeDone && isMobileViewport()) {
    autoLandscapeDone = true;
    void landscape.enter({ showHintOnFailure: true });
  }
};

const sceneLoadingEl = document.querySelector("#scene-loading");
const setSceneLoading = (text, progress) => {
  if (!sceneLoadingEl) return;
  const label = sceneLoadingEl.querySelector("[data-loading-text]");
  if (label && text) label.textContent = text;
  const bar = sceneLoadingEl.querySelector("[data-loading-bar]");
  if (bar && Number.isFinite(progress)) {
    bar.style.width = `${Math.max(4, Math.min(100, progress))}%`;
  }
  const pct = sceneLoadingEl.querySelector("[data-loading-pct]");
  if (pct && Number.isFinite(progress)) {
    pct.textContent = `${Math.round(Math.max(0, Math.min(100, progress)))}%`;
  }
};

const prefetchedRegions = new Set();
let glbPrefetched = false;
const prefetchRegionAssets = (regionId) => {
  if (!regionId) return;
  const run = () => {
    if (!prefetchedRegions.has(regionId)) {
      prefetchedRegions.add(regionId);
      void loadGeography(regionId).catch(() => {
        prefetchedRegions.delete(regionId);
      });
    }
    void import("./core/network/OnlineSession.js").catch(() => {});
    if (!glbPrefetched && !navigator.connection?.saveData) {
      glbPrefetched = true;
      void import("./core/shared/resources/sceneResources.js")
        .then(({ loadSharedModel }) => {
          void loadSharedModel(
            new URL("./assets/models/trees_v4.glb", import.meta.url).href,
          ).catch(() => {});
        })
        .catch(() => {});
    }
  };
  if (typeof requestIdleCallback === "function") {
    requestIdleCallback(run, { timeout: 1200 });
  } else {
    setTimeout(run, 180);
  }
};

const savedSession = loadActiveSession();
const resolveAreaId = (candidate) =>
  candidate && areaIsEnabled(candidate) ? candidate : defaultArea?.id;

let initialSession = null;
let startupError = null;
if (defaultArea) {
  if (savedSession?.active && savedSession.name) {
    const region = resolveAreaId(savedSession.region);
    const gameMode = cleanGameModeId(
      savedSession.gameMode || savedSession.activity || DEFAULT_GAME_MODE_ID,
      region,
    );
    initialSession = {
      ...savedSession,
      mode: cleanMode(savedSession.mode),
      region,
      gameMode,
      activity: gameMode,
      restored: true,
    };
  } else {
    const initRegion = resolveAreaId(savedSession?.region);
    const initGameMode = cleanGameModeId(
      savedSession?.gameMode || savedSession?.activity || DEFAULT_GAME_MODE_ID,
      initRegion,
    );
    prefetchRegionAssets(initRegion);
    const chosen = await chooseSession("", onStart, {
      areas: districts,
      initialRegion: initRegion,
      initialMode: cleanMode(savedSession?.mode || "online"),
      initialTransport: savedSession?.transportMode || "foot",
      initialGameMode: initGameMode,
      initialActivity: initGameMode,
      initialAvatar: savedSession?.avatar || getSavedAvatar(),
      onRegionSelect: prefetchRegionAssets,
    });
    const region = resolveAreaId(chosen.region);
    const gameMode = cleanGameModeId(
      chosen.gameMode || chosen.activity || DEFAULT_GAME_MODE_ID,
      region,
    );
    initialSession = {
      ...chosen,
      mode: cleanMode(chosen.mode),
      region,
      gameMode,
      activity: gameMode,
      onlineToken: null,
      pose: null,
      restored: false,
    };
    saveActiveSession({
      active: true,
      name: initialSession.name,
      mode: initialSession.mode,
      gameMode: initialSession.gameMode,
      activity: initialSession.gameMode,
      avatar: initialSession.avatar,
      region: initialSession.region,
      transportMode: initialSession.transportMode,
      onlineToken: null,
      pose: null,
    });
  }
  const loadRegionWithRecovery = async (regionId) => {
    try {
      await loadGeography(regionId);
      return regionId;
    } catch (firstErr) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      try {
        await loadGeography(regionId);
        return regionId;
      } catch (retryErr) {
        if (defaultArea?.id && regionId !== defaultArea.id) {
          await loadGeography(defaultArea.id);
          return defaultArea.id;
        }
        throw retryErr || firstErr;
      }
    }
  };
  try {
    setSceneLoading("Đang tải dữ liệu bản đồ Huế…", 8);
    const loadedRegion = await loadRegionWithRecovery(
      initialSession.region || defaultArea.id,
    );
    if (loadedRegion && loadedRegion !== initialSession.region) {
      const fallbackGameMode = cleanGameModeId(
        initialSession.gameMode || initialSession.activity || DEFAULT_GAME_MODE_ID,
        loadedRegion,
      );
      initialSession = {
        ...initialSession,
        region: loadedRegion,
        gameMode: fallbackGameMode,
        activity: fallbackGameMode,
        pose: null,
      };
      saveActiveSession({
        region: loadedRegion,
        gameMode: fallbackGameMode,
        activity: fallbackGameMode,
        pose: null,
      });
    }
  } catch (err) {
    startupError = err;
    console.error("Failed to load region geography:", err);
  }
}

let createdGame = null;
if (defaultArea && !startupError) {
  try {
    createdGame = await Game.create(document.querySelector("#game"), {
      audio,
      onProgress: setSceneLoading,
    });
  } catch (err) {
    startupError = err;
    console.error("Failed to initialize game scene:", err);
  }
}
export const game = createdGame;
if (game) {
  let session = initialSession;
  let activePanel = null;
  let accountSettings = null;
  let skillPanel = null;
  let statsPanel = null;
  let inventoryShop = null;
  let bossDirectory = null;
  const userAccountEl = document.querySelector("#brand-account");
  const userMetaEl = document.querySelector("#brand-user-meta");
  const syncAccountHud = (
    profile,
    {
      name,
      avatarId,
      statsOnly = false,
      statsDetail = null,
      inventoryOnly = false,
      levelUp = false,
    } = {},
  ) => {
    if (Array.isArray(profile?.visitedLandmarks) && game.visitedLandmarks) {
      for (const lmId of profile.visitedLandmarks) {
        game.visitedLandmarks.add(lmId);
      }
    }
    const storedSnapshot = loadStoredAccount();
    const resolvedAvatar = cleanAvatarId(
      profile?.selectedAvatar ||
        avatarId ||
        game.bike?.avatarId ||
        session?.avatar ||
        getSavedAvatar(),
    );
    const resolvedSkills = Array.isArray(profile?.skills)
      ? profile.skills
      : Array.isArray(storedSnapshot?.skills)
        ? storedSnapshot.skills
        : null;
    const resolvedCharacters = Array.isArray(profile?.characters)
      ? profile.characters
      : Array.isArray(storedSnapshot?.characters)
        ? storedSnapshot.characters
        : [];
    const resolvedLoadouts =
      profile?.loadouts && typeof profile.loadouts === "object"
        ? profile.loadouts
        : storedSnapshot?.loadouts || null;
    const resolvedInventoryByAvatar = sanitizeInventoryByAvatar(
      profile?.inventoryByAvatar || storedSnapshot?.inventoryByAvatar || {},
      {
        characters: resolvedCharacters,
        fallbackInventory: Array.isArray(profile?.inventory)
          ? profile.inventory
          : Array.isArray(storedSnapshot?.inventory)
            ? storedSnapshot.inventory
            : [],
        fallbackAvatarId: resolvedAvatar,
      },
    );
    const resolvedInventory = Array.isArray(profile?.inventory)
      ? sanitizeAccountInventory(profile.inventory, 0, { avatarId: resolvedAvatar })
      : resolvedInventoryByAvatar[resolvedAvatar] || [];
    const resolvedGearByAvatar =
      profile?.equippedGearByAvatar && typeof profile.equippedGearByAvatar === "object"
        ? profile.equippedGearByAvatar
        : storedSnapshot?.equippedGearByAvatar || {};
    const resolvedEnhancementsByAvatar =
      profile?.gearEnhancementsByAvatar &&
      typeof profile.gearEnhancementsByAvatar === "object"
        ? profile.gearEnhancementsByAvatar
        : storedSnapshot?.gearEnhancementsByAvatar || {};
    const resolvedQuickSlotsByAvatar =
      profile?.quickSlotsByAvatar && typeof profile.quickSlotsByAvatar === "object"
        ? profile.quickSlotsByAvatar
        : storedSnapshot?.quickSlotsByAvatar || {};
    if (Array.isArray(resolvedSkills)) {
      game.skills?.syncAccountSkills?.(resolvedSkills);
    }
    if (resolvedLoadouts || resolvedCharacters.length > 0) {
      game.skills?.syncAccountLoadouts?.(resolvedLoadouts, resolvedCharacters);
    }
    if (!statsOnly && !inventoryOnly) {
      game.combatStats?.syncProfile?.(
        profile
          ? { ...profile, ...(levelUp ? { levelUp: true } : {}) }
          : session?.account || null,
      );
      game.charms?.applyInventorySync?.({
        avatarId: resolvedAvatar,
        inventory: resolvedInventory,
        inventoryByAvatar: resolvedInventoryByAvatar,
        quickSlotsByAvatar: resolvedQuickSlotsByAvatar,
      });
    } else if (inventoryOnly) {
      game.combatStats?.syncGear?.(
        resolvedGearByAvatar,
        resolvedEnhancementsByAvatar,
      );
    }
    const hpSummary = game.combatStats?.getHudSummary?.();
    skillPanel?.sync?.({
      avatarId: resolvedAvatar,
      account: profile || session?.account || null,
      skills: resolvedSkills || undefined,
      characters: resolvedCharacters,
      loadouts: resolvedLoadouts || undefined,
      sessionToken: session?.sessionToken || storedSnapshot?.sessionToken || null,
    });
    statsPanel?.sync?.({
      avatarId: resolvedAvatar,
      account: profile || session?.account || null,
      skills: resolvedSkills || undefined,
      equippedGearByAvatar: resolvedGearByAvatar,
      gearEnhancementsByAvatar: resolvedEnhancementsByAvatar,
      hp: statsDetail?.hp ?? hpSummary?.hp,
      maxHp: statsDetail?.maxHp ?? hpSummary?.maxHp,
    });
    inventoryShop?.sync?.({
      avatarId: resolvedAvatar,
      regionId: game.world?.region?.id || session?.region || "quoc-hoc",
      account: profile || session?.account || null,
      skills: resolvedSkills || undefined,
      characters: resolvedCharacters,
      loadouts: resolvedLoadouts || undefined,
      inventory: resolvedInventory,
      inventoryByAvatar: resolvedInventoryByAvatar,
      equippedGearByAvatar: resolvedGearByAvatar,
      gearEnhancementsByAvatar: resolvedEnhancementsByAvatar,
      quickSlotsByAvatar: resolvedQuickSlotsByAvatar,
      bossKills: Number.isFinite(Number(profile?.bossKills ?? session?.account?.bossKills ?? storedSnapshot?.bossKills))
        ? Math.max(0, Math.floor(Number(profile?.bossKills ?? session?.account?.bossKills ?? storedSnapshot?.bossKills)))
        : 0,
      talentsByAvatar: profile?.talentsByAvatar || session?.account?.talentsByAvatar || storedSnapshot?.talentsByAvatar || undefined,
      talentResetState: profile?.talentResetState || session?.account?.talentResetState || storedSnapshot?.talentResetState || undefined,
      sessionToken: session?.sessionToken || storedSnapshot?.sessionToken || null,
      nearNpc: game.npcMerchants?.getNearbyNpc?.() || null,
    });
    if (statsOnly) {
      game.view?.updateCombatHpHud?.(game);
      return;
    }
    if (!userMetaEl) return;
    userMetaEl.innerHTML = renderHudPlayerProfile({
      name: profile?.name || name || session?.name || "Khách Huế",
      avatarId: resolvedAvatar,
      level: profile?.level || 1,
      exp: profile?.exp || 0,
      nextLevelExp: profile?.nextLevelExp || 100,
      coins: profile?.coins || 0,
      title: profile?.title || getLevelTitle(profile?.level || 1),
      hp: profile?.hp ?? hpSummary?.hp,
      maxHp: profile?.maxHp ?? hpSummary?.maxHp,
      ko: Boolean((profile?.koUntil || 0) > Date.now() || hpSummary?.ko),
    });
  };

  const isOnlineConnected = () =>
    Boolean(
      game.online &&
        !game.online.disposed &&
        game.online.client?.status === "connected",
    );

  game.onLocalProgression = ({
    exp = 0,
    coins = 0,
    source = "activity",
    label = "",
    landmarkId = null,
    bossKillCounted = false,
  } = {}) => {
    if (isOnlineConnected()) return;
    const stored = loadStoredAccount();
    const base = session?.account || stored?.account || {
      name: session?.name || "Khách Huế",
      level: 1,
      exp: 0,
      coins: 0,
      visitedLandmarks: [],
      selectedAvatar: game.bike?.avatarId || session?.avatar || getSavedAvatar(),
    };
    const activeAvatarId = cleanAvatarId(
      game.bike?.avatarId || base.selectedAvatar || session?.avatar || getSavedAvatar(),
    );
    const gainedExp = Math.max(0, Math.floor(Number(exp) || 0));
    const gainedCoins = Math.max(0, Math.floor(Number(coins) || 0));
    const charList = Array.isArray(base.characters) && base.characters.length > 0
      ? base.characters
      : stored?.characters;
    const activeChar = Array.isArray(charList)
      ? charList.find((c) => c.avatarId === activeAvatarId) || null
      : null;
    const activeBaseCoins = activeChar
      ? Math.max(0, Math.floor(Number(activeChar.coins) || 0))
      : Math.max(0, Math.floor(Number(base.coins) || 0));
    const result = applyCharacterExpGain(
      {
        characters: charList,
        activeAvatarId,
        coins: activeBaseCoins,
        legacyCoins: Math.max(0, Math.floor(Number(base.coins) || 0)),
        fallbackLevel: base.level || 1,
        fallbackExp: base.exp || 0,
      },
      {
        expDelta: gainedExp,
        coinsDelta: gainedCoins,
      },
    );
    const prevBossKills = Math.max(
      0,
      Math.floor(Number(base.bossKills ?? stored?.bossKills) || 0),
    );
    const nextBossKills = bossKillCounted ? prevBossKills + 1 : prevBossKills;
    const resolvedTalentsByAvatar = sanitizeTalentsByAvatar(
      base.talentsByAvatar || stored?.talentsByAvatar || {},
    );
    const resolvedTalentResetState = sanitizeTalentResetState(
      base.talentResetState || stored?.talentResetState || null,
      Date.now(),
    );
    const visited = new Set([
      ...(Array.isArray(base.visitedLandmarks) ? base.visitedLandmarks : []),
      ...(landmarkId ? [landmarkId] : []),
    ]);
    const resolvedSkills = Array.isArray(base.skills)
      ? base.skills
      : Array.isArray(stored?.skills)
        ? stored.skills
        : [];
    const resolvedLoadouts =
      base.loadouts || stored?.loadouts || {};
    const resolvedInventoryByAvatar = sanitizeInventoryByAvatar(
      base.inventoryByAvatar || stored?.inventoryByAvatar || game.charms?.inventoryByAvatar || {},
      {
        characters: result.characters,
        fallbackInventory: Array.isArray(base.inventory)
          ? base.inventory
          : Array.isArray(stored?.inventory)
            ? stored.inventory
            : game.charms?.accountInventory || [],
        fallbackAvatarId: activeAvatarId,
      },
    );
    const resolvedInventory = resolvedInventoryByAvatar[activeAvatarId] || [];
    const resolvedGearByAvatar =
      base.equippedGearByAvatar || stored?.equippedGearByAvatar || {};
    const resolvedEnhancementsByAvatar =
      base.gearEnhancementsByAvatar || stored?.gearEnhancementsByAvatar || {};
    const resolvedQuickSlotsByAvatar =
      base.quickSlotsByAvatar || stored?.quickSlotsByAvatar || game.charms?.quickSlotsByAvatar || {};
    const nextProfile = {
      ...base,
      name: base.name || session?.name || "Khách Huế",
      level: result.level,
      exp: result.exp,
      nextLevelExp: result.nextLevelExp,
      coins: result.coins,
      title: result.title,
      visitedLandmarks: [...visited],
      skills: resolvedSkills,
      characters: result.characters,
      loadouts: resolvedLoadouts,
      inventory: resolvedInventory,
      inventoryByAvatar: resolvedInventoryByAvatar,
      equippedGearByAvatar: resolvedGearByAvatar,
      gearEnhancementsByAvatar: resolvedEnhancementsByAvatar,
      quickSlotsByAvatar: resolvedQuickSlotsByAvatar,
      bossKills: nextBossKills,
      talentsByAvatar: resolvedTalentsByAvatar,
      talentResetState: resolvedTalentResetState,
      selectedAvatar: activeAvatarId,
    };
    const milestones = result.levelUp
      ? getSkillLevelMilestonesForLevel(
          activeAvatarId,
          result.previousLevel,
          result.level,
        )
      : { newlyUnlockedSkills: [], newlyEligibleRanks: [] };
    const talentMilestone = getTalentMilestonesOnGain({
      prevLevel: result.previousLevel,
      newLevel: result.level,
      prevBossKills,
      newBossKills: nextBossKills,
    });
    if (session) session.account = nextProfile;
    saveStoredAccount({
      account: nextProfile,
      skills: resolvedSkills,
      characters: result.characters,
      loadouts: resolvedLoadouts,
      inventory: resolvedInventory,
      inventoryByAvatar: resolvedInventoryByAvatar,
      equippedGearByAvatar: resolvedGearByAvatar,
      gearEnhancementsByAvatar: resolvedEnhancementsByAvatar,
      quickSlotsByAvatar: resolvedQuickSlotsByAvatar,
      bossKills: nextBossKills,
      talentsByAvatar: resolvedTalentsByAvatar,
      talentResetState: resolvedTalentResetState,
      pendingOfflineSync: true,
    });
    syncAccountHud(nextProfile, {
      name: session?.name,
      avatarId: activeAvatarId,
      levelUp: result.levelUp,
    });
    if (result.levelUp) {
      game.view?.updateCombatHpHud?.(game);
    }
    accountSettings?.sync?.({
      name: session?.name || nextProfile.name,
      avatarId: nextProfile.selectedAvatar,
      account: nextProfile,
    });
    game.handleProgressionEvent?.({
      source,
      label,
      landmarkId,
      gainedExp,
      gainedCoins,
      levelUp: result.levelUp,
      previousLevel: result.previousLevel,
      newLevel: result.level,
      title: result.title,
      newlyUnlockedAvatars: result.newlyUnlockedAvatars,
      newlyUnlockedSkills: milestones.newlyUnlockedSkills,
      newlyEligibleSkillRanks: milestones.newlyEligibleRanks,
      talentMilestone,
      profile: nextProfile,
    });
  };

  game.getActiveCharacterSummary = () => {
    const stored = loadStoredAccount();
    const base = session?.account || stored?.account || null;
    const activeAvatarId = cleanAvatarId(
      game.bike?.avatarId || base?.selectedAvatar || session?.avatar || getSavedAvatar(),
    );
    const charList = Array.isArray(base?.characters) && base.characters.length > 0
      ? base.characters
      : stored?.characters;
    const activeChar = Array.isArray(charList)
      ? charList.find((c) => c.avatarId === activeAvatarId) || null
      : null;
    return {
      avatarId: activeAvatarId,
      level: Math.max(1, Math.floor(Number(activeChar?.level ?? base?.level) || 1)),
      coins: Math.max(0, Math.floor(Number(activeChar?.coins ?? base?.coins) || 0)),
    };
  };

  game.onLocalSpendCoins = ({
    amount = 0,
    source = "spend",
    label = "",
  } = {}) => {
    const cost = Math.max(0, Math.floor(Number(amount) || 0));
    const stored = loadStoredAccount();
    const base = session?.account || stored?.account || {
      name: session?.name || "Khách Huế",
      level: 1,
      exp: 0,
      coins: 0,
      visitedLandmarks: [],
      selectedAvatar: game.bike?.avatarId || session?.avatar || getSavedAvatar(),
    };
    const activeAvatarId = cleanAvatarId(
      game.bike?.avatarId || base.selectedAvatar || session?.avatar || getSavedAvatar(),
    );
    const charList = Array.isArray(base.characters) && base.characters.length > 0
      ? base.characters
      : stored?.characters;
    const activeChar = Array.isArray(charList)
      ? charList.find((c) => c.avatarId === activeAvatarId) || null
      : null;
    const currentCoins = activeChar
      ? Math.max(0, Math.floor(Number(activeChar.coins) || 0))
      : Math.max(0, Math.floor(Number(base.coins) || 0));
    if (currentCoins < cost) {
      return { ok: false, coins: currentCoins, required: cost };
    }
    const nextCoins = currentCoins - cost;
    if (isOnlineConnected()) {
      if (session?.account) {
        const nextChars = Array.isArray(session.account.characters)
          ? session.account.characters.map((c) =>
              c.avatarId === activeAvatarId ? { ...c, coins: nextCoins } : c,
            )
          : session.account.characters;
        session.account = {
          ...session.account,
          coins: nextCoins,
          ...(nextChars ? { characters: nextChars } : {}),
        };
        syncAccountHud(session.account, {
          name: session?.name,
          avatarId: activeAvatarId,
          inventoryOnly: true,
        });
      }
      return { ok: true, coins: nextCoins, spent: cost };
    }

    const nextChars = buildAccountCharacters({
      selectedAvatar: activeAvatarId,
      legacyLevel: base.level || 1,
      legacyExp: base.exp || 0,
      legacyCoins: nextCoins,
      existing: Array.isArray(charList)
        ? charList.map((c) =>
            c.avatarId === activeAvatarId ? { ...c, coins: nextCoins } : c,
          )
        : null,
      isMigration: !Array.isArray(charList) || charList.length === 0,
    });
    const nextProfile = {
      ...base,
      coins: nextCoins,
      characters: nextChars,
      selectedAvatar: activeAvatarId,
    };
    if (session) session.account = nextProfile;
    saveStoredAccount({
      account: nextProfile,
      characters: nextChars,
      pendingOfflineSync: true,
    });
    syncAccountHud(nextProfile, {
      name: session?.name,
      avatarId: activeAvatarId,
      inventoryOnly: true,
    });
    accountSettings?.sync?.({
      name: session?.name || nextProfile.name,
      avatarId: nextProfile.selectedAvatar,
      account: nextProfile,
    });
    if (source && label && game.expNotice) {
      game.expNotice.textContent = `${label}: -${cost} Xu`;
      game.expNotice.hidden = false;
      game.expNoticeUntil = (game.elapsed || 0) + 3.2;
    }
    return { ok: true, coins: nextCoins, spent: cost };
  };

  game.onLocalInventoryChanged = ({
    avatarId,
    inventory,
    inventoryByAvatar,
    quickSlotsByAvatar,
  } = {}) => {
    if (isOnlineConnected()) return;
    const stored = loadStoredAccount();
    const activeAv = cleanAvatarId(
      avatarId || game.bike?.avatarId || session?.avatar || getSavedAvatar(),
    );
    const base = session?.account || stored?.account || {
      name: session?.name || "Khách Huế",
      level: 1,
      exp: 0,
      coins: 0,
      selectedAvatar: activeAv,
    };
    const nextInvByAvatar = sanitizeInventoryByAvatar(
      inventoryByAvatar || base.inventoryByAvatar || stored?.inventoryByAvatar || {},
      {
        characters: base.characters || stored?.characters || [],
        fallbackInventory: base.inventory || stored?.inventory || [],
        fallbackAvatarId: cleanAvatarId(base.selectedAvatar || activeAv),
      },
    );
    if (Array.isArray(inventory)) {
      nextInvByAvatar[activeAv] = inventory;
    }
    const nextInv = nextInvByAvatar[activeAv] || [];
    const nextQuick =
      quickSlotsByAvatar ||
      base.quickSlotsByAvatar ||
      stored?.quickSlotsByAvatar ||
      {};
    const nextAccount = {
      ...base,
      inventory: nextInv,
      inventoryByAvatar: nextInvByAvatar,
      quickSlotsByAvatar: nextQuick,
    };
    if (session) session.account = nextAccount;
    const saved = saveStoredAccount({
      account: nextAccount,
      inventory: nextInv,
      inventoryByAvatar: nextInvByAvatar,
      quickSlotsByAvatar: nextQuick,
      pendingOfflineSync: true,
    });
    inventoryShop?.sync?.({
      avatarId: activeAv,
      account: saved.account || nextAccount,
      inventory: saved.inventoryByAvatar?.[activeAv] || saved.inventory,
      inventoryByAvatar: saved.inventoryByAvatar,
      quickSlotsByAvatar: saved.quickSlotsByAvatar,
    });
  };

  game.onLocalLootDrop = (_mob, drops) => {
    if (isOnlineConnected() || !Array.isArray(drops) || drops.length === 0) return;
    const stored = loadStoredAccount();
    const activeAv = cleanAvatarId(
      game.bike?.avatarId || session?.avatar || getSavedAvatar(),
    );
    const base = session?.account || stored?.account || {
      name: session?.name || "Khách Huế",
      level: 1,
      exp: 0,
      coins: 0,
      selectedAvatar: activeAv,
    };
    const nextInvByAvatar = sanitizeInventoryByAvatar(
      base.inventoryByAvatar || stored?.inventoryByAvatar || game.charms?.inventoryByAvatar || {},
      {
        characters: base.characters || stored?.characters || [],
        fallbackInventory: base.inventory || stored?.inventory || game.charms?.accountInventory || [],
        fallbackAvatarId: cleanAvatarId(base.selectedAvatar || activeAv),
      },
    );
    const invMap = inventoryListToMap(nextInvByAvatar[activeAv] || []);
    for (const drop of drops) {
      const def = getItemDefinition(drop?.itemId);
      const qty = Math.max(1, Math.floor(Number(drop?.qty) || 1));
      if (!def) continue;
      invMap[def.id] = Math.min(def.maxStack, (invMap[def.id] || 0) + qty);
    }
    const now = Date.now();
    const nextInv = inventoryMapToList(invMap, now);
    nextInvByAvatar[activeAv] = nextInv;
    const nextAccount = { ...base, inventory: nextInv, inventoryByAvatar: nextInvByAvatar };
    if (session) session.account = nextAccount;
    const saved = saveStoredAccount({
      account: nextAccount,
      inventory: nextInv,
      inventoryByAvatar: nextInvByAvatar,
      pendingOfflineSync: true,
    });
    game.charms?.applyInventorySync?.({
      avatarId: activeAv,
      inventory: saved.inventoryByAvatar?.[activeAv] || nextInv,
      inventoryByAvatar: saved.inventoryByAvatar,
    });
    syncAccountHud(saved.account || nextAccount, {
      name: session?.name,
      avatarId: activeAv,
      inventoryOnly: true,
    });
  };

  let lastSnapshotSignature = "";
  let lastSnapshotAt = 0;
  const persistGameSnapshot = (force = false) => {
    if (!game.sessionActive || !session) return;
    const now = Date.now();
    const isExplore = session.mode === "explore";
    const region = game.world?.region?.id || session.region;
    const gameMode = cleanGameModeId(
      session.gameMode || game.gameMode?.modeId || DEFAULT_GAME_MODE_ID,
      region,
    );
    const px = Math.round((game.bike.position.x || 0) * 4);
    const py = Math.round((game.bike.position.y || 0) * 4);
    const pz = Math.round((game.bike.position.z || 0) * 4);
    const ph = Math.round((game.bike.motion.heading || 0) * 20);
    const boostExp = game.charms?.activeBoost?.expiresAt || 0;
    const sig = `${session.name}|${session.mode}|${gameMode}|${game.bike.avatarId}|${region}|${game.bike.transportMode}|${px},${py},${pz},${ph}|${boostExp}`;
    if (!force && sig === lastSnapshotSignature && now - lastSnapshotAt < 5000) {
      return;
    }
    lastSnapshotSignature = sig;
    lastSnapshotAt = now;
    const charmState = isExplore ? game.charms?.exportState?.() : null;
    saveActiveSession({
      active: true,
      name: session.name,
      mode: session.mode,
      gameMode,
      activity: gameMode,
      avatar: game.bike.avatarId,
      region,
      transportMode: game.bike.transportMode,
      pose: {
        x: game.bike.position.x,
        y: game.bike.position.y,
        z: game.bike.position.z,
        heading: game.bike.motion.heading,
      },
      ...(charmState
        ? {
            inventory: charmState.inventory,
            accountInventory: charmState.accountInventory,
            inventoryByAvatar: charmState.inventoryByAvatar,
            quickSlotsByAvatar: charmState.quickSlotsByAvatar,
            activeBoost: charmState.activeBoost,
          }
        : {}),
    });
  };

  const openSessionPicker = async (
    previousName,
    {
      cleared = false,
      forceStep1 = false,
      allowCancel = false,
      initialStep = "",
    } = {},
  ) => {
    const previousSnapshot = session
      ? {
          ...session,
          avatar: game.bike?.avatarId || session.avatar,
          transportMode: game.bike?.transportMode || session.transportMode,
          region: game.world?.region?.id || session.region,
          pose: game.bike?.position
            ? {
                x: game.bike.position.x,
                y: game.bike.position.y,
                z: game.bike.position.z,
                heading: game.bike.motion.heading,
              }
            : session.pose,
          ...(session.mode === "explore"
            ? {
                inventory: game.charms?.exportState?.()?.inventory,
                activeBoost: game.charms?.exportState?.()?.activeBoost,
              }
            : {}),
        }
      : null;

    const tearDownCurrentSession = () => {
      game.riverActivities?.reset?.();
      game.cafeLounge?.reset?.();
      game.snackStalls?.reset?.();
      game.youthRides?.reset?.();
      game.binoculars?.reset?.();
      game.online?.dispose();
      game.online = null;
      game.onlinePending = false;
      game.gameMode?.dispose?.();
      activePanel?.remove();
      activePanel = null;
    };

    if (!cleared) {
      persistGameSnapshot();
      if (!allowCancel) markSessionInactive();
    } else {
      clearActiveSession();
    }
    accountSettings?.close?.();
    skillPanel?.close?.();
    statsPanel?.close?.();
    inventoryShop?.close?.();
    bossDirectory?.close?.();
    game.autoNavigate?.stop?.("menu");
    game.sessionActive = false;
    game.input.reset();
    game.bike.motion.speed = 0;
    if (allowCancel) {
      if (activePanel) activePanel.hidden = true;
      if (game.online && !game.online.disposed) {
        game.online.client?.send?.({ type: "pause", reason: "menu" });
      }
    } else {
      tearDownCurrentSession();
    }
    document.querySelector(".hud").inert = true;
    const currentRegion = game.world?.region?.id || defaultArea?.id;
    const currentGameMode = cleanGameModeId(
      session?.gameMode || game.gameMode?.modeId || DEFAULT_GAME_MODE_ID,
      currentRegion,
    );
    const selected = await chooseSession(previousName, primeAudio, {
      areas: districts,
      initialRegion: currentRegion,
      initialMode: cleanMode(session?.mode || "online"),
      initialTransport: game.bike?.transportMode || "foot",
      initialGameMode: currentGameMode,
      initialActivity: currentGameMode,
      initialAvatar: game.bike?.avatarId || getSavedAvatar(),
      forceStep1,
      initialStep,
      allowCancel,
      previousAccount: session?.account || null,
      onRegionSelect: prefetchRegionAssets,
    });
    document.querySelector(".hud").inert = false;
    if (selected?.cancelled && previousSnapshot) {
      if (previousSnapshot.avatar) saveAvatar(previousSnapshot.avatar);
      const canResumeInPlace =
        Boolean(session) &&
        Boolean(activePanel) &&
        (previousSnapshot.mode !== "online" ||
          session.mode === "explore" ||
          (Boolean(game.online) && !game.online.disposed) ||
          game.onlinePending);
      if (canResumeInPlace) {
        if (activePanel) activePanel.hidden = false;
        game.input.reset();
        game.sessionActive = true;
        game.updateHud();
        persistGameSnapshot();
      } else if (session) {
        await activateSession({
          ...previousSnapshot,
          restored: true,
        });
        persistGameSnapshot();
      }
      return;
    }
    if (allowCancel) {
      if (!cleared) markSessionInactive();
      tearDownCurrentSession();
    }
    const targetRegion = resolveAreaId(selected.region);
    const nextGameMode = cleanGameModeId(
      selected.gameMode || selected.activity || DEFAULT_GAME_MODE_ID,
      targetRegion,
    );
    const nextSession = {
      ...selected,
      mode: cleanMode(selected.mode),
      region: targetRegion,
      gameMode: nextGameMode,
      activity: nextGameMode,
      onlineToken: null,
      pose: null,
      restored: false,
    };
    saveActiveSession({
      active: true,
      name: nextSession.name,
      mode: nextSession.mode,
      gameMode: nextSession.gameMode,
      activity: nextSession.gameMode,
      avatar: nextSession.avatar,
      region: nextSession.region,
      transportMode: nextSession.transportMode,
      onlineToken: null,
      pose: null,
    });
    if (targetRegion && targetRegion !== game.world?.region?.id) {
      await game.changeRegion(targetRegion);
    }
    await activateSession(nextSession);
    persistGameSnapshot();
  };

  const handleSessionReplaced = (detail = null) => {
    if (game.online) {
      game.online.dispose?.({ keepPanel: false });
      game.online = null;
    }
    game.onlinePending = false;
    game.onlineResetRequested = false;
    game.sessionActive = false;
    game.input?.reset?.();
    if (game.bike?.motion) game.bike.motion.speed = 0;
    game.riverActivities?.reset?.();
    game.cafeLounge?.reset?.();
    game.snackStalls?.reset?.();
    game.youthRides?.reset?.();
    game.binoculars?.reset?.();
    game.gameMode?.dispose?.();
    accountSettings?.close?.();
    skillPanel?.close?.();
    statsPanel?.close?.();
    inventoryShop?.close?.();
    bossDirectory?.close?.();
    game.autoNavigate?.stop?.("replaced");
    activePanel?.remove?.();
    activePanel = null;
    session = null;
    game.session = null;
    clearActiveSession();
    clearStoredAccount();
    clearSavedPlayerName();
    const hudEl = document.querySelector(".hud");
    if (hudEl) hudEl.inert = true;
    showSessionReplacedNotice(
      detail?.message ||
        "Nhân vật này vừa được đăng nhập ở trình duyệt hoặc thiết bị khác. Tiến trình mới nhất đã được lưu và phiên hiện tại đã đăng xuất.",
      () => {
        void openSessionPicker("", {
          cleared: true,
          forceStep1: true,
          allowCancel: false,
        });
      },
    );
  };

  const activateSession = async (next) => {
    const activeRegion = next.region || game.world?.region?.id;
    const activeGameMode = cleanGameModeId(
      next.gameMode || next.activity || DEFAULT_GAME_MODE_ID,
      activeRegion,
    );
    session = {
      ...next,
      gameMode: activeGameMode,
      activity: activeGameMode,
    };
    game.session = session;
    game.riverActivities?.reset?.();
    game.cafeLounge?.reset?.();
    game.snackStalls?.reset?.();
    game.youthRides?.reset?.();
    game.binoculars?.reset?.();
    if (!session.restored && activeRegion && activeRegion === game.world?.region?.id) {
      game.travelTo(activeRegion);
    }
    const storedAccount = loadStoredAccount();
    const mergedInitialStored =
      next.account &&
      storedAccount?.account &&
      hasHigherLocalProgress(storedAccount, { account: next.account })
        ? mergeAccountSnapshots(storedAccount, { account: next.account })
        : null;
    const activeAccount =
      mergedInitialStored?.account || next.account || storedAccount?.account || null;
    if (activeAccount && session) {
      session.account = activeAccount;
    }
    const activeAccountToken =
      next.sessionToken || storedAccount?.sessionToken || null;
    const activeChars = activeAccount?.characters || storedAccount?.characters || [];
    let avatarId = cleanAvatarId(session.avatar || getSavedAvatar());
    if (
      activeAccount &&
      !isAvatarUnlockedForAccount(avatarId, {
        characters: activeChars,
        level: activeAccount.level || 1,
      })
    ) {
      avatarId = getFirstUnlockedAvatarForAccount({
        characters: activeChars,
        level: activeAccount.level || 1,
      });
      saveAvatar(avatarId);
    }
    session.avatar = avatarId;
    game.visitedLandmarks = new Set(
      Array.isArray(activeAccount?.visitedLandmarks)
        ? activeAccount.visitedLandmarks
        : [],
    );
    game.pendingLandmarks?.clear?.();
    game.setAvatar(avatarId);
    game.bike.setTransportMode(session.transportMode || "foot");
    game.gameMode?.activate?.(activeGameMode, activeRegion);
    game.skills?.syncAccountSkills?.(
      Array.isArray(activeAccount?.skills)
        ? activeAccount.skills
        : storedAccount?.skills || [],
    );
    game.skills?.syncAccountLoadouts?.(
      activeAccount?.loadouts || storedAccount?.loadouts || {},
      activeChars,
    );
    if (!session.restored) {
      game.combatStats?.recomputeStats?.({ resetHp: true });
    }
    game.syncMode();
    syncAccountHud(activeAccount, { name: session.name, avatarId });
    accountSettings?.sync?.({
      name: session.name,
      avatarId,
      account: activeAccount,
      sessionToken: activeAccountToken,
      restoreCode: next.restoreCode ?? storedAccount?.restoreCode ?? "",
    });
    userAccountEl.hidden = false;
    setRiderIdentity(game.bike, session.name, null, false);
    game.combatStats?._syncOverhead?.();
    const panel = createSessionPanel(session, () =>
      openSessionPicker(session.name),
    );
    activePanel = panel;
    if (session.mode === "online") {
      game.onlinePending = true;
      void (async () => {
        try {
          let resolvedToken = activeAccountToken;
          let resolvedAccount = activeAccount;
          const shouldCheckStoredAccount =
            Boolean(resolvedToken) && (Boolean(session.restored) || !resolvedAccount);
          if (shouldCheckStoredAccount) {
            const check = await fetchCurrentAccount({
              sessionToken: resolvedToken,
              timeoutMs: 4500,
            });
            if (game.session !== session) return;
            if (check?.ok && check.account) {
              resolvedAccount = check.account;
              session.account = check.account;
              if (Array.isArray(check.skills)) {
                game.skills?.syncAccountSkills?.(check.skills);
              }
              if (check.loadouts || check.characters) {
                game.skills?.syncAccountLoadouts?.(
                  check.loadouts || check.account?.loadouts,
                  check.characters || check.account?.characters,
                );
              }
              game.combatStats?.syncProfile?.(check.account);
              syncAccountHud(check.account, { name: session.name, avatarId });
              accountSettings?.sync?.({
                name: session.name,
                avatarId: check.account.selectedAvatar || avatarId,
                account: check.account,
                sessionToken: resolvedToken,
              });
            } else if (check?.unauthorized) {
              game.onlinePending = false;
              handleSessionReplaced({
                message:
                  check.message ||
                  "Nhân vật này vừa được đăng nhập ở trình duyệt hoặc thiết bị khác. Tiến trình mới nhất đã được lưu và phiên hiện tại đã đăng xuất.",
              });
              return;
            }
          } else if (!resolvedToken && resolvedAccount?.id) {
            game.onlinePending = false;
            handleSessionReplaced({
              message:
                "Phiên nhân vật đã hết hạn hoặc đã được khôi phục ở trình duyệt khác. Vui lòng đăng nhập lại.",
            });
            return;
          } else if (!resolvedToken && !resolvedAccount?.id && session.name) {
            const priorLocal = loadStoredAccount();
            const created = await createCharacterAccount({
              name: session.name,
              selectedAvatar: avatarId,
              timeoutMs: 4500,
              maxAttempts: 2,
            });
            if (game.session !== session) return;
            if (created?.ok && created.sessionToken) {
              resolvedToken = created.sessionToken;
              session.sessionToken = created.sessionToken;
              session.restoreCode = created.restoreCode || "";
              if (hasHigherLocalProgress(priorLocal, created)) {
                const mergedGuest = mergeAccountSnapshots(priorLocal, created);
                const mergedSaved = saveStoredAccount({
                  sessionToken: created.sessionToken,
                  restoreCode: created.restoreCode || "",
                  account: mergedGuest.account,
                  skills: mergedGuest.skills,
                  characters: mergedGuest.characters,
                  loadouts: mergedGuest.loadouts,
                  inventory: mergedGuest.inventory,
                  inventoryByAvatar: mergedGuest.inventoryByAvatar,
                  equippedGearByAvatar: mergedGuest.equippedGearByAvatar,
                  gearEnhancementsByAvatar: mergedGuest.gearEnhancementsByAvatar,
                  quickSlotsByAvatar: mergedGuest.quickSlotsByAvatar,
                  bossKills: mergedGuest.bossKills,
                  talentsByAvatar: mergedGuest.talentsByAvatar,
                  talentResetState: mergedGuest.talentResetState,
                  pendingOfflineSync: true,
                });
                resolvedAccount = mergedSaved.account;
                session.account = mergedSaved.account;
              } else {
                resolvedAccount = created.account;
                session.account = created.account;
              }
              syncAccountHud(resolvedAccount, { name: session.name, avatarId });
              accountSettings?.sync?.({
                name: session.name,
                avatarId: resolvedAccount?.selectedAvatar || avatarId,
                account: resolvedAccount,
                sessionToken: resolvedToken,
                restoreCode: created.restoreCode || "",
              });
            }
          }

          if (resolvedToken && loadStoredAccount()?.pendingOfflineSync) {
            const syncedUp = await syncAccountProgress({
              sessionToken: resolvedToken,
              timeoutMs: 4500,
            });
            if (game.session !== session) return;
            if (syncedUp?.ok && syncedUp.account) {
              resolvedAccount = syncedUp.account;
              session.account = syncedUp.account;
              if (Array.isArray(syncedUp.skills)) {
                game.skills?.syncAccountSkills?.(syncedUp.skills);
              }
              if (syncedUp.loadouts || syncedUp.characters) {
                game.skills?.syncAccountLoadouts?.(
                  syncedUp.loadouts || syncedUp.account?.loadouts,
                  syncedUp.characters || syncedUp.account?.characters,
                );
              }
              game.combatStats?.syncProfile?.(syncedUp.account);
              syncAccountHud(syncedUp.account, { name: session.name, avatarId });
              accountSettings?.sync?.({
                name: session.name,
                avatarId: syncedUp.account.selectedAvatar || avatarId,
                account: syncedUp.account,
                sessionToken: resolvedToken,
              });
            } else if (syncedUp?.unauthorized) {
              game.onlinePending = false;
              handleSessionReplaced({
                message:
                  syncedUp.message ||
                  "Nhân vật này vừa được đăng nhập ở trình duyệt hoặc thiết bị khác. Tiến trình mới nhất đã được lưu và phiên hiện tại đã đăng xuất.",
              });
              return;
            }
          }

          const { OnlineSession } = await import("./core/network/OnlineSession.js");
          if (game.session !== session || session.mode !== "online") return;
          let autoLinkAttempted = false;
          let backgroundSyncQueued = false;
          const onlineSession = new OnlineSession(
            game,
            session.name,
            panel,
            districts,
            {
              token: session.onlineToken || null,
              sessionToken: resolvedToken,
              gameMode: activeGameMode,
              freshSpawn: !session.restored,
              onToken: (tok) => {
                session.onlineToken = tok;
                saveActiveSession({ onlineToken: tok });
              },
              onProfile: (profile, meta = {}) => {
                if (meta?.statsOnly) {
                  syncAccountHud(profile || session.account, {
                    name: session.name,
                    avatarId: profile?.selectedAvatar || avatarId,
                    statsOnly: true,
                    statsDetail: meta?.statsDetail || null,
                  });
                  return;
                }
                const currentStored = loadStoredAccount();
                let effectiveProfile = profile;
                let markPending = false;
                if (
                  !meta?.inventoryOnly &&
                  profile &&
                  hasHigherLocalProgress(currentStored, { account: profile })
                ) {
                  const merged = mergeAccountSnapshots(currentStored, {
                    account: profile,
                  });
                  effectiveProfile = merged.account;
                  markPending = Boolean(merged.pendingOfflineSync);
                }
                session.account = effectiveProfile;
                saveStoredAccount({
                  account: effectiveProfile,
                  ...(Array.isArray(effectiveProfile?.skills)
                    ? { skills: effectiveProfile.skills }
                    : {}),
                  ...(effectiveProfile?.loadouts
                    ? { loadouts: effectiveProfile.loadouts }
                    : {}),
                  ...(Array.isArray(effectiveProfile?.characters)
                    ? { characters: effectiveProfile.characters }
                    : {}),
                  ...(Array.isArray(effectiveProfile?.inventory)
                    ? { inventory: effectiveProfile.inventory }
                    : {}),
                  ...(effectiveProfile?.inventoryByAvatar
                    ? { inventoryByAvatar: effectiveProfile.inventoryByAvatar }
                    : {}),
                  ...(effectiveProfile?.equippedGearByAvatar
                    ? { equippedGearByAvatar: effectiveProfile.equippedGearByAvatar }
                    : {}),
                  ...(effectiveProfile?.gearEnhancementsByAvatar
                    ? {
                        gearEnhancementsByAvatar:
                          effectiveProfile.gearEnhancementsByAvatar,
                      }
                    : {}),
                  ...(effectiveProfile?.quickSlotsByAvatar
                    ? { quickSlotsByAvatar: effectiveProfile.quickSlotsByAvatar }
                    : {}),
                  ...(Number.isFinite(Number(effectiveProfile?.bossKills))
                    ? { bossKills: Number(effectiveProfile.bossKills) }
                    : {}),
                  ...(effectiveProfile?.talentsByAvatar
                    ? { talentsByAvatar: effectiveProfile.talentsByAvatar }
                    : {}),
                  ...(effectiveProfile?.talentResetState
                    ? { talentResetState: effectiveProfile.talentResetState }
                    : {}),
                  ...(!meta?.inventoryOnly ? { pendingOfflineSync: markPending } : {}),
                });
                if (markPending && !backgroundSyncQueued) {
                  const tok = session?.sessionToken || resolvedToken || currentStored?.sessionToken;
                  if (tok) {
                    backgroundSyncQueued = true;
                    void syncAccountProgress({
                      sessionToken: tok,
                      timeoutMs: 4500,
                    }).finally(() => {
                      backgroundSyncQueued = false;
                    });
                  }
                }
                syncAccountHud(effectiveProfile, {
                  name: session.name,
                  avatarId: effectiveProfile?.selectedAvatar || avatarId,
                  inventoryOnly: Boolean(meta?.inventoryOnly),
                });
                accountSettings?.sync?.({
                  name: session.name,
                  avatarId: effectiveProfile?.selectedAvatar || avatarId,
                  account: effectiveProfile,
                });
              },
              onMissingProfile: async () => {
                if (
                  !autoLinkAttempted &&
                  !resolvedToken &&
                  !session.sessionToken &&
                  session.name
                ) {
                  autoLinkAttempted = true;
                  const priorLocal = loadStoredAccount();
                  const linked = await createCharacterAccount({
                    name: session.name,
                    selectedAvatar: game.bike?.avatarId || avatarId,
                    timeoutMs: 4500,
                    maxAttempts: 2,
                  });
                  if (game.session !== session || game.online !== onlineSession) return;
                  if (linked?.ok && linked.sessionToken) {
                    let nextLinkedAccount = linked.account;
                    if (hasHigherLocalProgress(priorLocal, linked)) {
                      const merged = mergeAccountSnapshots(priorLocal, linked);
                      const mergedSaved = saveStoredAccount({
                        sessionToken: linked.sessionToken,
                        restoreCode: linked.restoreCode || "",
                        account: merged.account,
                        skills: merged.skills,
                        characters: merged.characters,
                        loadouts: merged.loadouts,
                        inventory: merged.inventory,
                        inventoryByAvatar: merged.inventoryByAvatar,
                        equippedGearByAvatar: merged.equippedGearByAvatar,
                        gearEnhancementsByAvatar: merged.gearEnhancementsByAvatar,
                        quickSlotsByAvatar: merged.quickSlotsByAvatar,
                        bossKills: merged.bossKills,
                        talentsByAvatar: merged.talentsByAvatar,
                        talentResetState: merged.talentResetState,
                        pendingOfflineSync: true,
                      });
                      nextLinkedAccount = mergedSaved.account;
                      const synced = await syncAccountProgress({
                        sessionToken: linked.sessionToken,
                        timeoutMs: 4500,
                      });
                      if (synced?.ok && synced.account) {
                        nextLinkedAccount = synced.account;
                      }
                    }
                    session.sessionToken = linked.sessionToken;
                    session.restoreCode = linked.restoreCode || "";
                    session.account = nextLinkedAccount;
                    onlineSession.dispose({ keepPanel: false });
                    if (game.online === onlineSession) game.online = null;
                    await activateSession({
                      ...session,
                      sessionToken: linked.sessionToken,
                      restoreCode: linked.restoreCode || "",
                      account: nextLinkedAccount,
                      onlineToken: null,
                      restored: true,
                    });
                    return;
                  }
                }
                if (game.expNotice) {
                  game.expNotice.textContent =
                    "⚠ Chưa liên kết hồ sơ đám mây để cộng EXP · Mở Cài đặt (⚙) hoặc Về Trang chủ tạo/khôi phục nhân vật.";
                  game.expNotice.hidden = false;
                  game.expNoticeUntil = (game.elapsed || 0) + 6;
                }
              },
              onSessionReplaced: (detail) => {
                if (game.online === onlineSession) {
                  game.online = null;
                }
                handleSessionReplaced(detail);
              },
            },
          );
          if (
            !onlineSession.disposed &&
            game.session === session &&
            session.mode === "online"
          ) {
            game.online = onlineSession;
          } else {
            if (!onlineSession.disposed) {
              onlineSession.dispose?.({ keepPanel: false });
            }
            if (game.online === onlineSession) {
              game.online = null;
            }
          }
        } catch {
          if (game.online) game.online = null;
          if (game.session === session) {
            session.mode = "explore";
            game.charms?.onRegionChanged?.();
            game.expOrbs?.onRegionChanged?.();
            game.monsters?.onRegionChanged?.();
            game.input?.reset?.();
            panel?.fallback?.(
              "Không thể khởi tạo kết nối Online · Đang chơi chế độ Một mình.",
            );
          }
        } finally {
          if (game.session === session) {
            game.onlinePending = false;
          }
        }
      })();
    } else {
      game.onlinePending = false;
      game.charms?.onRegionChanged?.();
      game.expOrbs?.onRegionChanged?.();
      if (session.restored) {
        game.charms?.restoreState?.({
          inventory: session.inventory,
          accountInventory: session.accountInventory || activeAccount?.inventory,
          inventoryByAvatar:
            session.inventoryByAvatar ||
            activeAccount?.inventoryByAvatar ||
            storedAccount?.inventoryByAvatar,
          quickSlotsByAvatar:
            session.quickSlotsByAvatar || activeAccount?.quickSlotsByAvatar,
          activeBoost: session.activeBoost,
        });
        if (session.pose && session.region === game.world?.region?.id) {
          game.setPose(
            session.pose.x,
            session.pose.z,
            session.pose.heading,
            session.pose.y,
          );
        }
      }
    }
    game.input.reset();
    game.sessionActive = true;
    game.updateHud();
    const gameCanvas = document.querySelector("#game");
    if (gameCanvas && !document.querySelector("#session-entry:not([hidden])")) {
      gameCanvas.focus?.({ preventScroll: true });
    }
  };

  document.querySelector("#hud-character-btn")?.addEventListener("click", async () => {
    await openSessionPicker(session.name, {
      allowCancel: true,
      initialStep: "character",
    });
  });

  document.querySelector("#hud-map-btn")?.addEventListener("click", async () => {
    await openSessionPicker(session.name, {
      allowCancel: true,
      initialStep: "map",
    });
  });

  await activateSession(initialSession);
  persistGameSnapshot(true);
  game.start();

  setInterval(() => persistGameSnapshot(false), 1000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) persistGameSnapshot(true);
  });
  addEventListener("pagehide", () => persistGameSnapshot(true));

  document.querySelector("#reset").addEventListener("click", () => {
    game.reset();
    persistGameSnapshot(true);
  });
  const mapPanelEl = document.querySelector("#map-panel");
  const mapToggleBtn = document.querySelector("#map-toggle");
  const setMapOpen = (open) => {
    mapPanelEl.hidden = !open;
    mapToggleBtn.setAttribute("aria-pressed", String(open));
    mapToggleBtn.setAttribute("aria-expanded", String(open));
    mapToggleBtn.classList.toggle("active", open);
    if (open) game.drawMap();
  };
  mapToggleBtn.addEventListener("click", () => setMapOpen(mapPanelEl.hidden));
  document
    .querySelector("#close-map")
    .addEventListener("click", () => setMapOpen(false));
  document
    .querySelector("#expand-map")
    .addEventListener("click", () => mapPanelEl.classList.toggle("expanded"));
  document.querySelectorAll("#charm-bar [data-quick-slot]").forEach((btn) => {
    bindMultiTouchAction(btn, () => {
      if (game.useQuickSlot(Number(btn.dataset.quickSlot))) persistGameSnapshot();
    });
  });
  document.querySelectorAll("#skill-bar [data-skill-slot]").forEach((btn) => {
    bindMultiTouchAction(btn, () => {
      game.useSkill(btn.dataset.skillSlot);
    });
  });
  skillPanel = initializeSkillPanelUI({
    getState: () => {
      const stored = loadStoredAccount();
      const activeAcct = session?.account || stored?.account || null;
      const inCombat = Boolean(
        game.pvp?.isInDuel?.() ||
          game.combat?.state?.action ||
          game.combatStats?.isKoActive?.() ||
          (game.stun || 0) > 0 ||
          ((game.combatStats?.lastCombatAt || 0) > 0 &&
            Date.now() - game.combatStats.lastCombatAt < 6000),
      );
      return {
        avatarId: game.bike?.avatarId || session?.avatar || getSavedAvatar(),
        account: activeAcct,
        skills: activeAcct?.skills || stored?.skills || [],
        characters: activeAcct?.characters || stored?.characters || [],
        loadouts: activeAcct?.loadouts || stored?.loadouts || {},
        sessionToken: session?.sessionToken || stored?.sessionToken || null,
        inCombat,
        onOpen: () => game?.input?.reset?.(),
      };
    },
    onAccountUpdate: ({ account, skills, loadouts, characters }) => {
      if (account || loadouts) {
        const stored = loadStoredAccount();
        const base = account || session?.account || stored?.account || {
          name: session?.name || "Khách Huế",
          level: 1,
          exp: 0,
          coins: 0,
          selectedAvatar: game.bike?.avatarId || session?.avatar || getSavedAvatar(),
        };
        const nextSkills = Array.isArray(skills)
          ? skills
          : Array.isArray(base.skills)
            ? base.skills
            : session?.account?.skills || stored?.skills || [];
        const nextChars = Array.isArray(characters)
          ? characters
          : Array.isArray(base.characters)
            ? base.characters
            : session?.account?.characters || stored?.characters || [];
        const nextLoadouts =
          loadouts || base.loadouts || session?.account?.loadouts || stored?.loadouts || {};
        const merged = {
          ...base,
          skills: nextSkills,
          ...(nextChars.length > 0 ? { characters: nextChars } : {}),
          loadouts: nextLoadouts,
        };
        if (session) session.account = merged;
        game.skills?.syncAccountSkills?.(nextSkills);
        game.skills?.syncAccountLoadouts?.(nextLoadouts, nextChars);
        game.combatStats?.syncProfile?.(merged);
        syncAccountHud(merged, { name: session?.name });
        game.updateHud?.();
        accountSettings?.sync?.({
          name: session?.name || merged.name,
          avatarId: merged.selectedAvatar || game.bike?.avatarId,
          account: merged,
        });
      }
    },
  });
  statsPanel = initializeStatsPanelUI({
    getState: () => {
      const stored = loadStoredAccount();
      const hpSummary = game.combatStats?.getHudSummary?.();
      return {
        avatarId: game.bike?.avatarId || session?.avatar || getSavedAvatar(),
        account: session?.account || stored?.account || null,
        skills: session?.account?.skills || stored?.skills || [],
        equippedGearByAvatar:
          session?.account?.equippedGearByAvatar || stored?.equippedGearByAvatar || {},
        gearEnhancementsByAvatar:
          session?.account?.gearEnhancementsByAvatar ||
          stored?.gearEnhancementsByAvatar ||
          {},
        hp: hpSummary?.hp ?? null,
        maxHp: hpSummary?.maxHp ?? null,
        onOpen: () => game?.input?.reset?.(),
      };
    },
  });
  inventoryShop = initializeInventoryShopUI({
    getState: () => {
      const stored = loadStoredAccount();
      const activeAcct = session?.account || stored?.account || null;
      const inCombat = Boolean(
        game.pvp?.isInDuel?.() ||
          game.combat?.state?.action ||
          game.combatStats?.isKoActive?.() ||
          (game.stun || 0) > 0 ||
          ((game.combatStats?.lastCombatAt || 0) > 0 &&
            Date.now() - game.combatStats.lastCombatAt < 6000),
      );
      const activeAv = cleanAvatarId(
        game.bike?.avatarId || session?.avatar || getSavedAvatar(),
      );
      const resolvedInvByAvatar = sanitizeInventoryByAvatar(
        activeAcct?.inventoryByAvatar || stored?.inventoryByAvatar || game.charms?.inventoryByAvatar || {},
        {
          characters: activeAcct?.characters || stored?.characters || [],
          fallbackInventory: activeAcct?.inventory || stored?.inventory || game.charms?.accountInventory || [],
          fallbackAvatarId: cleanAvatarId(activeAcct?.selectedAvatar || activeAv),
        },
      );
      return {
        avatarId: activeAv,
        regionId: game.world?.region?.id || session?.region || "quoc-hoc",
        account: activeAcct,
        skills: activeAcct?.skills || stored?.skills || [],
        characters: activeAcct?.characters || stored?.characters || [],
        loadouts: activeAcct?.loadouts || stored?.loadouts || {},
        inventory: resolvedInvByAvatar[activeAv] || [],
        inventoryByAvatar: resolvedInvByAvatar,
        equippedGearByAvatar:
          activeAcct?.equippedGearByAvatar || stored?.equippedGearByAvatar || {},
        gearEnhancementsByAvatar:
          activeAcct?.gearEnhancementsByAvatar ||
          stored?.gearEnhancementsByAvatar ||
          {},
        quickSlotsByAvatar:
          activeAcct?.quickSlotsByAvatar ||
          stored?.quickSlotsByAvatar ||
          game.charms?.quickSlotsByAvatar ||
          {},
        bossKills: Number.isFinite(Number(activeAcct?.bossKills ?? stored?.bossKills))
          ? Math.max(0, Math.floor(Number(activeAcct?.bossKills ?? stored?.bossKills)))
          : 0,
        talentsByAvatar: activeAcct?.talentsByAvatar || stored?.talentsByAvatar || {},
        talentResetState: activeAcct?.talentResetState || stored?.talentResetState || undefined,
        sessionToken: session?.sessionToken || stored?.sessionToken || null,
        inCombat,
        nearNpc: game.npcMerchants?.getNearbyNpc?.() || null,
        onOpen: () => game?.input?.reset?.(),
      };
    },
    onAccountUpdate: ({
      account,
      inventory,
      inventoryByAvatar,
      equippedGearByAvatar,
      gearEnhancementsByAvatar,
      quickSlotsByAvatar,
      skills,
      loadouts,
      characters,
      bossKills,
      talentsByAvatar,
      talentResetState,
    }) => {
      const stored = loadStoredAccount();
      const activeAv = cleanAvatarId(
        game.bike?.avatarId || session?.avatar || getSavedAvatar(),
      );
      const base = account || session?.account || stored?.account || {
        name: session?.name || "Khách Huế",
        level: 1,
        exp: 0,
        coins: 0,
        selectedAvatar: activeAv,
      };
      const nextInventoryByAvatar = sanitizeInventoryByAvatar(
        inventoryByAvatar || base.inventoryByAvatar || stored?.inventoryByAvatar || {},
        {
          characters: Array.isArray(characters) ? characters : base.characters || stored?.characters || [],
          fallbackInventory: Array.isArray(inventory)
            ? inventory
            : base.inventory || stored?.inventory || [],
          fallbackAvatarId: cleanAvatarId(base.selectedAvatar || activeAv),
        },
      );
      const nextInventory = Array.isArray(inventory)
        ? inventory
        : nextInventoryByAvatar[cleanAvatarId(base.selectedAvatar || activeAv)] || [];
      const nextGear =
        equippedGearByAvatar || base.equippedGearByAvatar || stored?.equippedGearByAvatar || {};
      const nextGearEnhancements =
        gearEnhancementsByAvatar ||
        base.gearEnhancementsByAvatar ||
        stored?.gearEnhancementsByAvatar ||
        {};
      const nextQuick =
        quickSlotsByAvatar || base.quickSlotsByAvatar || stored?.quickSlotsByAvatar || {};
      const nextSkills = Array.isArray(skills)
        ? skills
        : Array.isArray(base.skills)
          ? base.skills
          : session?.account?.skills || stored?.skills || [];
      const nextLoadouts =
        loadouts || base.loadouts || session?.account?.loadouts || stored?.loadouts || {};
      const nextChars = Array.isArray(characters)
        ? characters
        : base.characters || stored?.characters || [];
      const nextBossKills = Number.isFinite(
        Number(bossKills ?? base.bossKills ?? session?.account?.bossKills ?? stored?.bossKills),
      )
        ? Math.max(
            0,
            Math.floor(
              Number(bossKills ?? base.bossKills ?? session?.account?.bossKills ?? stored?.bossKills),
            ),
          )
        : 0;
      const nextTalentsByAvatar = sanitizeTalentsByAvatar(
        talentsByAvatar || base.talentsByAvatar || session?.account?.talentsByAvatar || stored?.talentsByAvatar || {},
      );
      const nextTalentResetState = sanitizeTalentResetState(
        talentResetState || base.talentResetState || session?.account?.talentResetState || stored?.talentResetState || null,
      );
      const merged = {
        ...base,
        inventory: nextInventory,
        inventoryByAvatar: nextInventoryByAvatar,
        equippedGearByAvatar: nextGear,
        gearEnhancementsByAvatar: nextGearEnhancements,
        quickSlotsByAvatar: nextQuick,
        skills: nextSkills,
        loadouts: nextLoadouts,
        bossKills: nextBossKills,
        talentsByAvatar: nextTalentsByAvatar,
        talentResetState: nextTalentResetState,
        ...(nextChars.length > 0 ? { characters: nextChars } : {}),
      };
      if (session) session.account = merged;
      const skillsOrLoadoutsChanged = Boolean(skills || loadouts);
      const progressionChanged = Boolean(
        skills ||
          loadouts ||
          talentsByAvatar ||
          talentResetState ||
          Number.isFinite(Number(bossKills)),
      );
      game.charms?.applyInventorySync?.({
        avatarId: activeAv,
        inventory: nextInventoryByAvatar[activeAv] || nextInventory,
        inventoryByAvatar: nextInventoryByAvatar,
        quickSlotsByAvatar: nextQuick,
      });
      if (progressionChanged) {
        if (skillsOrLoadoutsChanged) {
          game.skills?.syncAccountSkills?.(nextSkills);
          game.skills?.syncAccountLoadouts?.(nextLoadouts, nextChars);
        }
        game.combatStats?.syncProfile?.(merged);
      } else {
        game.combatStats?.syncGear?.(nextGear, nextGearEnhancements);
      }
      syncAccountHud(merged, {
        name: session?.name,
        avatarId: activeAv,
        inventoryOnly: !progressionChanged,
      });
      game.updateHud?.();
      accountSettings?.sync?.({
        name: session?.name || merged.name,
        avatarId: merged.selectedAvatar || game.bike?.avatarId,
        account: merged,
      });
    },
    onUseItem: (itemId) => {
      const ok = game.useQuickItem(itemId);
      if (ok) persistGameSnapshot();
      return ok;
    },
    onOpenStats: (avatarId) => {
      statsPanel?.open(avatarId || game.bike?.avatarId || session?.avatar);
    },
  });
  game.onOpenInventoryShop = (opts) => inventoryShop?.open(opts);
  const openCurrentAvatarStats = () => {
    statsPanel?.open(game.bike?.avatarId || session?.avatar);
  };
  document
    .querySelector("#stats-panel-open-btn")
    ?.addEventListener("click", openCurrentAvatarStats);
  userMetaEl?.addEventListener("click", openCurrentAvatarStats);
  userMetaEl?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openCurrentAvatarStats();
    }
  });
  document
    .querySelector("#inventory-shop-open-btn")
    ?.addEventListener("click", () => {
      inventoryShop?.open();
    });
  bossDirectory = initializeBossDirectoryUI({
    getState: () => ({
      bosses: game.monsters?.getBossDirectory?.() || [],
      navStatus: game.autoNavigate?.getStatus?.() || { active: false, targetBoss: null, distance: 0 },
      regionTitle: game.district?.title || game.world?.region?.title || "Khu vực hiện tại",
      modeId: game.gameMode?.modeId || "free-roam",
      onOpen: () => game?.input?.reset?.(),
    }),
    getHudSummary: () => ({
      bossSummary: game.monsters?.getBossHudSummary?.() || { alive: 0, total: 0 },
      navStatus: game.autoNavigate?.getStatus?.() || { active: false, targetBoss: null, distance: 0 },
      modeId: game.gameMode?.modeId || "free-roam",
    }),
    onNavigateToBoss: (boss) => game.navigateToBoss(boss),
    onStopNavigate: () => game.autoNavigate?.stop?.("cancelled"),
  });
  document
    .querySelector("#boss-directory-open-btn")
    ?.addEventListener("click", () => {
      bossDirectory?.open();
    });
  document
    .querySelector("[data-boss-nav-stop]")
    ?.addEventListener("click", () => {
      game.autoNavigate?.stop?.("cancelled");
      bossDirectory?.syncHud?.();
    });
  game.onBossHudSync = () => bossDirectory?.syncHud?.();
  game.autoNavigate?.onStatusChange?.(() => bossDirectory?.syncHud?.());
  bossDirectory?.syncHud?.();
  initializeMobileUI();
  initializeCaptureShareUI(game, game.audio);
  accountSettings = initializeAccountSettingsUI({
    audio: game.audio,
    saveIntervalSeconds: onlineConfig.progressionSaveIntervalSeconds || 90,
    getState: () => {
      const stored = loadStoredAccount();
      return {
        name: session?.name || stored?.account?.name || "Khách Huế",
        avatarId: game.bike?.avatarId || session?.avatar || getSavedAvatar(),
        account: session?.account || stored?.account || null,
        sessionToken: session?.sessionToken || stored?.sessionToken || null,
        restoreCode: session?.restoreCode ?? stored?.restoreCode ?? "",
        onOpen: () => game?.input?.reset?.(),
      };
    },
    onOpenSkills: () => {
      inventoryShop?.open({ tab: "skills" });
    },
    onSwitchCharacter: () =>
      openSessionPicker(session?.name || "", {
        forceStep1: true,
        allowCancel: true,
      }),
    onAccountUpdate: ({ account, restoreCode }) => {
      if (session) {
        if (account) session.account = account;
        if (typeof restoreCode === "string") session.restoreCode = restoreCode;
      }
      if (account) syncAccountHud(account, { name: session?.name });
    },
  });
  if (game.audio?.enabled && game.audio?.ctx?.state !== "running") {
    void primeAudio({ notifyOnBlock: Boolean(initialSession?.restored) });
  }
} else if (startupError) {
  if (initialSession?.restored) {
    markSessionInactive();
  }
  const errorMessage =
    startupError?.code === "WEBGL_UNAVAILABLE"
      ? "Thiết bị hoặc trình duyệt tạm chưa khởi tạo được đồ họa 3D. Vui lòng thử tải lại trang."
      : "Không thể tải dữ liệu khu vực. Vui lòng tải lại trang hoặc chọn lại khu vực.";
  setSceneLoading(errorMessage, 100);
  document
    .querySelectorAll(".hud button")
    .forEach((button) => (button.disabled = true));
  const actionsEl = sceneLoadingEl?.querySelector("[data-loading-actions]");
  if (actionsEl) {
    actionsEl.innerHTML =
      '<button type="button" class="loading-retry-btn" data-loading-retry>Tải lại trang</button>' +
      '<button type="button" class="loading-home-btn" data-loading-home>Chọn lại khu vực</button>';
    actionsEl.hidden = false;
    actionsEl
      .querySelector("[data-loading-retry]")
      ?.addEventListener("click", () => {
        window.location.reload();
      });
    actionsEl
      .querySelector("[data-loading-home]")
      ?.addEventListener("click", () => {
        clearActiveSession();
        window.location.reload();
      });
  }
} else {
  setSceneLoading("Hiện chưa có khu vực tham quan được mở.", 100);
  document
    .querySelectorAll(".hud button")
    .forEach((button) => (button.disabled = true));
}

if (
  import.meta?.env?.PROD &&
  typeof navigator !== "undefined" &&
  "serviceWorker" in navigator
) {
  addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
