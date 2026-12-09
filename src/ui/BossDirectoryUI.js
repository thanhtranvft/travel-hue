import { BOSS_LEVEL_TIERS, BOSS_RESPAWN_MS } from "../core/combat/monstersCatalog.js";
import { getItemDefinition, RARITY_META } from "../core/progression/itemsCatalog.js";
import { renderItemIconSvg } from "./itemIconsSvg.js";

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function formatCountdownMmSs(ms) {
  const totalSec = Math.max(0, Math.ceil(Number(ms || 0) / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatNumber(n) {
  return Math.max(0, Math.round(Number(n) || 0)).toLocaleString("vi-VN");
}

function getTierPalette(level = 10) {
  const lv = Number(level) || 10;
  if (lv >= 90) return { ring: "#ff5c4d", glow: "rgba(255,92,77,0.34)", bg: "#381216", label: "Huyền Thoại" };
  if (lv >= 70) return { ring: "#c084fc", glow: "rgba(192,132,252,0.32)", bg: "#27143a", label: "Sử Thi" };
  if (lv >= 50) return { ring: "#38bdf8", glow: "rgba(56,189,248,0.3)", bg: "#10283d", label: "Tinh Anh" };
  if (lv >= 30) return { ring: "#34d399", glow: "rgba(52,211,153,0.28)", bg: "#113328", label: "Cao Cấp" };
  return { ring: "#f59e0b", glow: "rgba(245,158,11,0.28)", bg: "#33220f", label: "Cơ Bản" };
}

export function renderBossHudIconSvg() {
  return `
    <svg class="boss-hud-svg" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <circle cx="18" cy="18" r="16" fill="#2b1214" stroke="#f6c45b" stroke-width="2"/>
      <path d="M9 14c-2-3-1-7 2-9-1 4 2 6 5 7l2-4 2 4c3-1 6-3 5-7 3 2 4 6 2 9l-2 9c-1 4-4 6-7 6s-6-2-7-6l-2-9z" fill="#b93829" stroke="#ffd885" stroke-width="1.6" stroke-linejoin="round"/>
      <circle cx="14.2" cy="18.2" r="1.9" fill="#ffe785"/>
      <circle cx="21.8" cy="18.2" r="1.9" fill="#ffe785"/>
      <path d="M14.5 23.5h7" stroke="#ffd885" stroke-width="1.8" stroke-linecap="round"/>
    </svg>
  `;
}

export function renderBossIconSvg(kind, level = 10, className = "boss-portrait-svg") {
  const pal = getTierPalette(level);
  let body = "";
  switch (kind) {
    case "boss-cow":
      body = `
        <path d="M14 28C5 20 6 10 13 6c-1 6 3 11 9 14zM50 28c9-8 8-18 1-22 1 6-3 11-9 14z" fill="#fef3c7" stroke="#d97706" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M17 30c0-11 7-17 15-17s15 6 15 17l-3 15c-1 5-6 8-12 8s-11-3-12-8l-3-15z" fill="#c77d2b" stroke="#fde68a" stroke-width="2"/>
        <ellipse cx="32" cy="43" rx="11" ry="7.5" fill="#f3c68f" stroke="#92400e" stroke-width="1.8"/>
        <circle cx="25" cy="29" r="3" fill="#fff"/><circle cx="25" cy="29" r="1.5" fill="#dc2626"/>
        <circle cx="39" cy="29" r="3" fill="#fff"/><circle cx="39" cy="29" r="1.5" fill="#dc2626"/>
        <circle cx="28" cy="43" r="1.8" fill="#78350f"/><circle cx="36" cy="43" r="1.8" fill="#78350f"/>
        <circle cx="32" cy="51.5" r="4.2" fill="none" stroke="#fbbf24" stroke-width="2.6"/>
      `;
      break;
    case "boss-tiger":
      body = `
        <polygon points="12,24 14,9 26,17" fill="#ea580c" stroke="#fed7aa" stroke-width="1.8" stroke-linejoin="round"/>
        <polygon points="52,24 50,9 38,17" fill="#ea580c" stroke="#fed7aa" stroke-width="1.8" stroke-linejoin="round"/>
        <ellipse cx="32" cy="34" rx="19" ry="18" fill="#f97316" stroke="#fde68a" stroke-width="2"/>
        <path d="M26 19l6 6 6-6M32 17v11M16 32h7M41 32h7M18 39l5-2M46 39l-5-2" stroke="#1c1917" stroke-width="2.8" stroke-linecap="round"/>
        <ellipse cx="32" cy="42" rx="9" ry="6.5" fill="#fff7ed"/>
        <polygon points="32,37 36,41 28,41" fill="#9a3412"/>
        <circle cx="24" cy="30" r="2.8" fill="#fef08a"/><circle cx="24" cy="30" r="1.3" fill="#1c1917"/>
        <circle cx="40" cy="30" r="2.8" fill="#fef08a"/><circle cx="40" cy="30" r="1.3" fill="#1c1917"/>
        <polygon points="27,45 29,50 31,45" fill="#fff"/><polygon points="33,45 35,50 37,45" fill="#fff"/>
      `;
      break;
    case "boss-buffalo":
      body = `
        <path d="M16 27C4 25 4 11 12 8c0 8 5 11 10 12zM48 27c12-2 12-16 4-19 0 8-5 11-10 12z" fill="#d6d3d1" stroke="#44403c" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M17 29c0-11 7-16 15-16s15 5 15 16l-3 17c-1 5-6 7-12 7s-11-2-12-7l-3-17z" fill="#334155" stroke="#94a3b8" stroke-width="2"/>
        <path d="M21 20h22v6H21z" fill="#64748b" opacity="0.7"/>
        <ellipse cx="32" cy="44" rx="10" ry="6.5" fill="#1e293b" stroke="#cbd5e1" stroke-width="1.6"/>
        <circle cx="25" cy="30" r="2.7" fill="#ef4444"/><circle cx="39" cy="30" r="2.7" fill="#ef4444"/>
        <circle cx="28.5" cy="44" r="1.7" fill="#94a3b8"/><circle cx="35.5" cy="44" r="1.7" fill="#94a3b8"/>
      `;
      break;
    case "boss-lion":
      body = `
        <path d="M32 6l6 6 8-2 2 8 7 5-3 8 4 7-7 5-2 8-8-2-7 5-7-5-8 2-2-8-7-5 4-7-3-8 7-5 2-8 8 2z" fill="#b45309" stroke="#fbbf24" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="32" cy="33" r="14.5" fill="#f59e0b" stroke="#fef3c7" stroke-width="1.8"/>
        <ellipse cx="32" cy="39" rx="7.5" ry="5.5" fill="#fef3c7"/>
        <polygon points="32,34 35.5,38 28.5,38" fill="#78350f"/>
        <circle cx="26" cy="29.5" r="2.6" fill="#fff"/><circle cx="26" cy="29.5" r="1.3" fill="#991b1b"/>
        <circle cx="38" cy="29.5" r="2.6" fill="#fff"/><circle cx="38" cy="29.5" r="1.3" fill="#991b1b"/>
        <path d="M27 16l5-4 5 4-2 4h-6z" fill="#fde047"/>
      `;
      break;
    case "boss-elephant":
    default:
      body = `
        <path d="M16 22C7 22 6 36 12 43c4 3 8 1 9-4zM48 22c9 0 10 14 4 21-4 3-8 1-9-4z" fill="#64748b" stroke="#cbd5e1" stroke-width="2"/>
        <circle cx="32" cy="30" r="15" fill="#475569" stroke="#e2e8f0" stroke-width="2"/>
        <path d="M24 14l4 5 4-6 4 6 4-5v7H24z" fill="#f59e0b" stroke="#fef08a" stroke-width="1.4"/>
        <path d="M28 33c0 9-2 15 3 20 3 2 6 1 6-2 0-3-3-3-3-7 0-4 2-7 2-11" fill="#64748b" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M22 36c-4 6-3 12 2 14-2-4-1-8 2-11zM42 36c4 6 3 12-2 14 2-4 1-8-2-11z" fill="#fffbeb" stroke="#d97706" stroke-width="1.6"/>
        <circle cx="25" cy="27.5" r="2.5" fill="#fde047"/><circle cx="39" cy="27.5" r="2.5" fill="#fde047"/>
      `;
      break;
  }
  return `
    <svg class="${escapeHtml(className)}" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="29" fill="${pal.bg}" stroke="${pal.ring}" stroke-width="2.4"/>
      <circle cx="32" cy="32" r="25" fill="none" stroke="${pal.ring}" stroke-opacity="0.35" stroke-width="1.2" stroke-dasharray="4 3"/>
      ${body}
    </svg>
  `;
}

export function initializeBossDirectoryUI({
  getState,
  onNavigateToBoss,
  onStopNavigate,
} = {}) {
  if (typeof document === "undefined") {
    return {
      open: () => {},
      close: () => {},
      refresh: () => {},
      syncHud: () => {},
      isOpen: () => false,
      dispose: () => {},
    };
  }

  let modal = document.querySelector("#boss-directory-modal");
  if (!modal) {
    modal = document.createElement("aside");
    modal.id = "boss-directory-modal";
    modal.className = "boss-directory-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "boss-dir-title");
    modal.hidden = true;
    modal.innerHTML = `
      <div class="boss-dir-dialog">
        <header class="boss-dir-header">
          <div class="boss-dir-head-copy">
            <span class="boss-dir-kicker">Săn Boss khu vực · Hồi sinh 3 phút</span>
            <h2 id="boss-dir-title">Danh sách Boss Quái</h2>
          </div>
          <div class="boss-dir-head-meta">
            <span class="boss-dir-alive-summary" data-boss-alive-summary>Đang tồn tại: 0 / 0</span>
            <button type="button" class="boss-dir-close" data-boss-close aria-label="Đóng danh sách Boss">✕</button>
          </div>
        </header>
        <div class="boss-dir-body" data-boss-body></div>
      </div>
    `;
    document.body.append(modal);
  }

  const bodyEl = modal.querySelector("[data-boss-body]");
  const summaryEl = modal.querySelector("[data-boss-alive-summary]");
  const closeBtn = modal.querySelector("[data-boss-close]");

  let selectedLevelFilter = "all";
  let aliveOnly = false;
  let selectedBossId = null;
  let tickTimer = null;

  const isOpen = () => Boolean(modal && !modal.hidden);

  const getData = () => {
    const state = getState?.() || {};
    const bosses = Array.isArray(state.bosses) ? state.bosses : [];
    const navStatus = state.navStatus || { active: false, targetBoss: null, distance: 0 };
    const regionTitle = state.regionTitle || "Khu vực hiện tại";
    const modeId = state.modeId || "free-roam";
    return { bosses, navStatus, regionTitle, modeId, onOpen: state.onOpen };
  };

  const renderDetailView = (boss, { navStatus, regionTitle }) => {
    const pal = getTierPalette(boss.level);
    const hpPct = boss.alive
      ? Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100))
      : 0;
    const isNavigatingHere = Boolean(navStatus?.active && navStatus?.targetBoss?.id === boss.id);
    const distText = Number.isFinite(boss.distance) ? `${Math.round(boss.distance)} m` : "—";
    const respawnMin = Math.round((boss.respawnMs || BOSS_RESPAWN_MS) / 60000);
    const drops = Array.isArray(boss.lootTable) ? boss.lootTable : [];

    const lootMarkup = drops.length
      ? drops
          .map((drop) => {
            const def = getItemDefinition(drop.itemId);
            const rarity = RARITY_META[def?.rarity || "common"] || RARITY_META.common;
            const pct = Math.round((Number(drop.chance) || 0) * 100);
            return `
              <div class="boss-loot-item" style="--loot-color:${escapeHtml(rarity.color || "#d4e6dd")}">
                <span class="boss-loot-icon">${renderItemIconSvg(drop.itemId, "boss-loot-svg")}</span>
                <div class="boss-loot-copy">
                  <strong>${escapeHtml(def?.name || drop.itemId)}</strong>
                  <span>${escapeHtml(rarity.label || "Phổ thông")} · ${pct}%</span>
                </div>
              </div>
            `;
          })
          .join("")
      : `<p class="boss-dir-empty-note">Boss này chưa có dữ liệu vật phẩm rơi.</p>`;

    return `
      <div class="boss-detail-view">
        <div class="boss-detail-navrow">
          <button type="button" class="boss-back-btn" data-boss-back>← Quay lại danh sách</button>
          <span class="boss-detail-region">${escapeHtml(boss.zoneLabel || regionTitle)}</span>
        </div>

        <div class="boss-detail-hero">
          <div class="boss-detail-portrait" style="--tier-glow:${escapeHtml(pal.glow)}">
            ${renderBossIconSvg(boss.kind, boss.level, "boss-detail-svg")}
          </div>
          <div class="boss-detail-summary">
            <div class="boss-detail-meta">
              <span>Lv.${boss.level}</span>
              <span aria-hidden="true">·</span>
              <span>Hạng ${escapeHtml(pal.label)}</span>
              <span aria-hidden="true">·</span>
              <span class="tabular-nums">Cách ${escapeHtml(distText)}</span>
            </div>
            <h3>${escapeHtml(boss.name)}</h3>
            ${
              boss.alive
                ? `
                  <div class="boss-detail-status is-alive">Đang tồn tại trên bản đồ</div>
                  <div class="boss-detail-hp-track">
                    <div class="boss-detail-hp-fill" style="width:${hpPct.toFixed(1)}%"></div>
                    <span>HP ${formatNumber(boss.hp)} / ${formatNumber(boss.maxHp)}</span>
                  </div>
                `
                : `
                  <div class="boss-detail-status is-dead">
                    ⏳ Đang chờ hồi sinh · còn <strong class="tabular-nums">${formatCountdownMmSs(boss.respawnRemainingMs)}</strong>
                  </div>
                `
            }
          </div>
        </div>

        <div class="boss-detail-stats">
          <div class="boss-stat-cell">
            <span>Sức đánh</span>
            <strong class="tabular-nums">${formatNumber(boss.atk)}</strong>
          </div>
          <div class="boss-stat-cell">
            <span>Phòng thủ</span>
            <strong class="tabular-nums">${formatNumber(boss.def)}</strong>
          </div>
          <div class="boss-stat-cell">
            <span>EXP thưởng</span>
            <strong class="tabular-nums">+${formatNumber(boss.expReward)}</strong>
          </div>
          <div class="boss-stat-cell">
            <span>Xu thưởng</span>
            <strong class="tabular-nums">+${formatNumber(boss.coinReward)}</strong>
          </div>
          <div class="boss-stat-cell">
            <span>Chu kỳ hồi sinh</span>
            <strong class="tabular-nums">${respawnMin} phút</strong>
          </div>
        </div>

        <div class="boss-detail-loot-section">
          <div class="boss-detail-section-title">Vật phẩm có thể rơi</div>
          <div class="boss-detail-loot-grid">
            ${lootMarkup}
          </div>
        </div>

        <div class="boss-detail-actions">
          <div class="boss-detail-coords tabular-nums">
            Tọa độ: X ${Math.round(boss.x)} m · Z ${Math.round(boss.z)} m
          </div>
          ${
            isNavigatingHere
              ? `<button type="button" class="boss-nav-cta is-stop" data-boss-stop-nav>✕ Dừng dẫn đường tới Boss</button>`
              : `<button type="button" class="boss-nav-cta" data-boss-start-nav="${escapeHtml(boss.id)}">🧭 Tự động đến Boss</button>`
          }
        </div>
      </div>
    `;
  };

  const renderListView = (bosses, { navStatus }) => {
    const countsByTier = new Map();
    for (const tier of BOSS_LEVEL_TIERS) countsByTier.set(tier, 0);
    for (const b of bosses) {
      if (b.alive && countsByTier.has(b.level)) {
        countsByTier.set(b.level, (countsByTier.get(b.level) || 0) + 1);
      }
    }

    const filtered = bosses.filter((b) => {
      if (selectedLevelFilter !== "all" && b.level !== Number(selectedLevelFilter)) {
        return false;
      }
      if (aliveOnly && !b.alive) return false;
      return true;
    });

    const filterBtns = [
      `<button type="button" class="boss-filter-btn ${selectedLevelFilter === "all" ? "is-active" : ""}" data-boss-level="all">Tất cả (${bosses.length})</button>`,
      ...BOSS_LEVEL_TIERS.map((tier) => {
        const active = String(selectedLevelFilter) === String(tier) ? "is-active" : "";
        const aliveInTier = countsByTier.get(tier) || 0;
        return `<button type="button" class="boss-filter-btn ${active}" data-boss-level="${tier}">Lv.${tier} <span class="tabular-nums">(${aliveInTier}/5)</span></button>`;
      }),
    ].join("");

    const cardsMarkup = filtered.length
      ? filtered
          .map((boss) => {
            const isNavTarget = Boolean(navStatus?.active && navStatus?.targetBoss?.id === boss.id);
            const distText = Number.isFinite(boss.distance) ? `${Math.round(boss.distance)} m` : "";
            const statusText = boss.alive
              ? "Đang tồn tại"
              : `⏳ ${formatCountdownMmSs(boss.respawnRemainingMs)}`;
            return `
              <button type="button" class="boss-card ${boss.alive ? "is-alive" : "is-dead"} ${isNavTarget ? "is-navigating" : ""}" data-boss-id="${escapeHtml(boss.id)}">
                <span class="boss-card-level tabular-nums">Lv.${boss.level}</span>
                <span class="boss-card-icon-wrap">
                  ${renderBossIconSvg(boss.kind, boss.level, "boss-card-svg")}
                </span>
                <strong class="boss-card-name">${escapeHtml(boss.name)}</strong>
                <span class="boss-card-meta tabular-nums">
                  ${escapeHtml(boss.zoneLabel || "Khu vực Huế")}${distText ? ` · ${distText}` : ""}
                </span>
                <span class="boss-card-status ${boss.alive ? "is-alive" : "is-dead"} tabular-nums">
                  ${escapeHtml(statusText)}
                </span>
              </button>
            `;
          })
          .join("")
      : `<div class="boss-dir-empty">Không có Boss phù hợp với bộ lọc hiện tại.</div>`;

    return `
      <div class="boss-dir-toolbar">
        <div class="boss-dir-filters" role="tablist" aria-label="Lọc theo cấp độ Boss">
          ${filterBtns}
        </div>
        <button type="button" class="boss-alive-toggle ${aliveOnly ? "is-active" : ""}" data-boss-alive-only aria-pressed="${aliveOnly ? "true" : "false"}">
          ${aliveOnly ? "✓ Chỉ Boss sống" : "Hiện tất cả"}
        </button>
      </div>
      <div class="boss-card-grid" data-boss-grid>
        ${cardsMarkup}
      </div>
    `;
  };

  const render = () => {
    const data = getData();
    const { bosses } = data;
    const aliveCount = bosses.filter((b) => b.alive).length;
    if (summaryEl) {
      summaryEl.textContent = `Đang tồn tại: ${aliveCount} / ${bosses.length}`;
    }
    if (!bodyEl) return;

    const detailBoss = selectedBossId ? bosses.find((b) => b.id === selectedBossId) : null;
    if (detailBoss) {
      bodyEl.innerHTML = renderDetailView(detailBoss, data);
    } else {
      selectedBossId = null;
      bodyEl.innerHTML = renderListView(bosses, data);
    }
  };

  const syncHud = () => {
    const { bosses, navStatus, modeId } = getData();
    const leftHudEl = document.querySelector("#boss-left-hud");
    const openBtn = document.querySelector("#boss-directory-open-btn");
    const countEl = document.querySelector("#boss-hud-count");
    const navBanner = document.querySelector("#boss-nav-banner");
    const inFreeRoam = (modeId || "free-roam") === "free-roam";

    if (leftHudEl) {
      leftHudEl.hidden = !inFreeRoam;
    }
    if (openBtn && countEl) {
      const aliveCount = bosses.filter((b) => b.alive).length;
      const total = bosses.length;
      const nextCount = total > 0 ? `${aliveCount}/${total}` : "BOSS";
      if (countEl.textContent !== nextCount) countEl.textContent = nextCount;
    }
    if (navBanner) {
      if (navStatus?.active && navStatus.targetBoss && inFreeRoam) {
        if (navBanner.hidden) navBanner.hidden = false;
        const nameEl = navBanner.querySelector("[data-boss-nav-name]");
        const distEl = navBanner.querySelector("[data-boss-nav-dist]");
        const target = navStatus.targetBoss;
        const nextName = `🧭 Đang đến: ${target.name} · Lv.${target.level}`;
        const nextDist = `${Math.max(0, Math.round(navStatus.distance || 0))} m`;
        if (nameEl && nameEl.textContent !== nextName) nameEl.textContent = nextName;
        if (distEl && distEl.textContent !== nextDist) distEl.textContent = nextDist;
      } else if (!navBanner.hidden) {
        navBanner.hidden = true;
      }
    }
  };

  const stopTimer = () => {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  };

  const startTimer = () => {
    stopTimer();
    tickTimer = setInterval(() => {
      if (!isOpen()) {
        stopTimer();
        return;
      }
      render();
    }, 500);
  };

  const open = ({ bossId = null } = {}) => {
    const { onOpen } = getData();
    onOpen?.();
    selectedBossId = bossId || null;
    render();
    modal.hidden = false;
    startTimer();
    closeBtn?.focus?.();
  };

  const close = () => {
    modal.hidden = true;
    stopTimer();
  };

  const onBodyClick = (event) => {
    const target = event.target;
    if (!target || typeof target.closest !== "function") return;
    const bossCard = target.closest("[data-boss-id]");
    if (bossCard) {
      selectedBossId = bossCard.getAttribute("data-boss-id");
      render();
      if (bodyEl) bodyEl.scrollTop = 0;
      return;
    }
    if (target.closest("[data-boss-back]")) {
      selectedBossId = null;
      render();
      return;
    }
    const levelBtn = target.closest("[data-boss-level]");
    if (levelBtn) {
      selectedLevelFilter = levelBtn.getAttribute("data-boss-level") || "all";
      render();
      return;
    }
    if (target.closest("[data-boss-alive-only]")) {
      aliveOnly = !aliveOnly;
      render();
      return;
    }
    const navBtn = target.closest("[data-boss-start-nav]");
    if (navBtn) {
      const id = navBtn.getAttribute("data-boss-start-nav");
      const { bosses } = getData();
      const boss = bosses.find((b) => b.id === id);
      if (boss && onNavigateToBoss?.(boss)) {
        close();
        syncHud();
      }
      return;
    }
    if (target.closest("[data-boss-stop-nav]")) {
      onStopNavigate?.();
      render();
      syncHud();
    }
  };

  const onModalClick = (event) => {
    if (event.target === modal) {
      close();
    }
  };

  const onKeyDown = (event) => {
    if (event.key === "Escape" && isOpen()) {
      event.preventDefault();
      close();
    }
  };

  closeBtn?.addEventListener("click", close);
  bodyEl?.addEventListener("click", onBodyClick);
  modal.addEventListener("click", onModalClick);
  document.addEventListener("keydown", onKeyDown);

  return {
    open,
    close,
    refresh: () => {
      if (isOpen()) render();
      syncHud();
    },
    syncHud,
    isOpen,
    dispose: () => {
      stopTimer();
      closeBtn?.removeEventListener("click", close);
      bodyEl?.removeEventListener("click", onBodyClick);
      modal.removeEventListener("click", onModalClick);
      document.removeEventListener("keydown", onKeyDown);
      modal.remove();
    },
  };
}
