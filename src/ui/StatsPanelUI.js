import { cleanAvatarId, DEFAULT_AVATAR_ID } from "../core/network/protocol.js";
import {
  getLevelTitle,
} from "../core/progression/progressionCatalog.js";
import {
  computeCharacterStats,
  HP_RULES,
} from "../core/progression/statsCatalog.js";
import { formatEquipmentModifiers } from "../core/progression/itemsCatalog.js";
import { formatTalentBonusSummaryLines } from "../core/progression/talentsCatalog.js";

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

export function renderStatsDetailHtml({
  avatarId = DEFAULT_AVATAR_ID,
  level = 1,
  skills = [],
  equippedGear = null,
  gearEnhancements = null,
  talents = null,
  hp = null,
  maxHp = null,
  previewLevel = null,
} = {}) {
  const safeAvatar = cleanAvatarId(avatarId);
  const actualLevel = Math.max(1, Math.floor(Number(level) || 1));
  const shownLevel = previewLevel
    ? Math.max(1, Math.min(99, Math.floor(Number(previewLevel) || actualLevel)))
    : actualLevel;
  const isPreview = Boolean(previewLevel && shownLevel !== actualLevel);

  const stats = computeCharacterStats({
    avatarId: safeAvatar,
    level: shownLevel,
    skills: Array.isArray(skills) ? skills : [],
    equippedGear,
    gearEnhancements,
    talents,
  });
  const gearSummaryText = formatEquipmentModifiers(stats.gearBonus);
  const talentSummaryLines = formatTalentBonusSummaryLines(stats.talentBonus);

  const effectiveMaxHp = !isPreview && Number.isFinite(maxHp) ? Math.max(50, Math.round(maxHp)) : stats.maxHp;
  const effectiveHp =
    !isPreview && Number.isFinite(hp)
      ? Math.max(0, Math.min(effectiveMaxHp, Math.round(hp)))
      : effectiveMaxHp;
  const hpDisplay = isPreview ? `${stats.maxHp}` : `${effectiveHp} / ${effectiveMaxHp}`;
  const hpPct = Math.max(0, Math.min(100, Math.round((effectiveHp / Math.max(1, effectiveMaxHp)) * 100)));
  const regenPerSec = Math.max(1, Math.round(effectiveMaxHp * HP_RULES.regenRatePerSecPct));
  const rankTitle = getLevelTitle(shownLevel);

  return `
    <div class="stats-class-banner" data-class-id="${escapeHtml(stats.classId)}">
      <div class="stats-class-head">
        <div>
          <span class="stats-class-badge">${escapeHtml(stats.classBadge)} · ${escapeHtml(stats.classLabel)}</span>
          <h3>${escapeHtml(stats.avatarLabel)} · Lv.${shownLevel} <small>(${escapeHtml(rankTitle)})</small>${isPreview ? ' <em class="stats-preview-tag">Xem trước</em>' : ""}</h3>
        </div>
        <div class="stats-hp-chip">❤️ ${escapeHtml(hpDisplay)} HP</div>
      </div>
      <div class="stats-hp-bar-track" aria-hidden="true"><i style="width:${isPreview ? 100 : hpPct}%"></i></div>
      <p class="stats-class-summary">${escapeHtml(stats.classSummary)}</p>
      ${
        gearSummaryText
          ? `<div class="stats-gear-bonus-line">🛡️ Cộng thêm từ Trang bị: <strong>${escapeHtml(gearSummaryText)}</strong></div>`
          : ""
      }
      ${
        talentSummaryLines.length > 0
          ? `<div class="stats-talent-bonus-line">🌟 Cộng thêm từ Thiên phú: <strong>${escapeHtml(talentSummaryLines.join(" · "))}</strong></div>`
          : ""
      }
    </div>

    <div class="stats-six-grid">
      <div class="stat-tile is-hp">
        <span class="stat-label">HP · Máu tối đa</span>
        <strong class="stat-value">${stats.maxHp}</strong>
        <small class="stat-sub">Hồi ${regenPerSec} HP/s sau ${(HP_RULES.regenDelayMs / 1000).toFixed(1)}s ngoài giao tranh</small>
      </div>
      <div class="stat-tile is-atk">
        <span class="stat-label">ATK · Công vật lý</span>
        <strong class="stat-value">${stats.atk}</strong>
        <small class="stat-sub">Sát thương cơ bản đòn đánh &amp; kỹ năng</small>
      </div>
      <div class="stat-tile is-def">
        <span class="stat-label">DEF · Phòng thủ</span>
        <strong class="stat-value">${stats.def}</strong>
        <small class="stat-sub">Giảm ${stats.damageReductionPct}% sát thương nhận vào</small>
      </div>
      <div class="stat-tile is-agi">
        <span class="stat-label">AGI · Nhanh nhẹn</span>
        <strong class="stat-value">${stats.agi}</strong>
        <small class="stat-sub">+${stats.moveSpeedBonusPct}% tốc độ dạo phố · Đánh/né nhanh</small>
      </div>
      <div class="stat-tile is-crit">
        <span class="stat-label">CRIT RATE · Tỉ lệ CM</span>
        <strong class="stat-value">${stats.critRate}%</strong>
        <small class="stat-sub">Xác suất kích hoạt đòn đánh chí mạng</small>
      </div>
      <div class="stat-tile is-cdmg">
        <span class="stat-label">CRIT DMG · ST Chí mạng</span>
        <strong class="stat-value">${stats.critDmg}%</strong>
        <small class="stat-sub">Hệ số nhân sát thương khi chí mạng</small>
      </div>
    </div>

    <div class="stats-derived-box">
      <div class="stats-derived-item">
        <span>Cường hóa kỹ năng</span>
        <strong>+${stats.skillPowerPct}%</strong>
      </div>
      <div class="stats-derived-item">
        <span>Chu kỳ đánh thường</span>
        <strong>${stats.attackCooldownMs} ms</strong>
      </div>
      <div class="stats-derived-item">
        <span>Hồi chiêu né tránh</span>
        <strong>${stats.dodgeCooldownMs} ms</strong>
      </div>
      <div class="stats-derived-item">
        <span>Công thức giáp</span>
        <strong>100 / (100 + ${stats.def})</strong>
      </div>
    </div>
  `;
}

export function initializeStatsPanelUI({ getState } = {}) {
  if (typeof document === "undefined") {
    return { open() {}, close() {}, sync() {}, dispose() {} };
  }

  let modal = document.querySelector("#stats-panel-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "stats-panel-modal";
    modal.className = "stats-panel-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "stats-panel-title");
    modal.hidden = true;
    modal.innerHTML = `
      <div class="stats-panel-dialog">
        <header class="stats-panel-header">
          <div>
            <span class="stats-panel-kicker">Hệ thống RPG · 6 Chỉ số chiến đấu</span>
            <h2 id="stats-panel-title">Chỉ số Nhân vật</h2>
          </div>
          <button type="button" class="stats-panel-close" id="stats-panel-close" aria-label="Đóng bảng chỉ số">✕</button>
        </header>
        <div class="stats-toolbar">
          <div class="stats-active-note" id="stats-active-note"></div>
          <div class="stats-level-preview" role="group" aria-label="Xem chỉ số theo cấp">
            <button type="button" class="stats-lvl-btn" data-preview-level="current" aria-pressed="true">Hiện tại</button>
            <button type="button" class="stats-lvl-btn" data-preview-level="10" aria-pressed="false">Lv.10</button>
            <button type="button" class="stats-lvl-btn" data-preview-level="20" aria-pressed="false">Lv.20</button>
          </div>
        </div>
        <div class="stats-detail-body" id="stats-detail-body"></div>
      </div>
    `;
    document.body.append(modal);
  }

  const activeNoteEl = modal.querySelector("#stats-active-note");
  const bodyEl = modal.querySelector("#stats-detail-body");
  const closeBtn = modal.querySelector("#stats-panel-close");
  const levelBtns = [...modal.querySelectorAll("[data-preview-level]")];

  let viewState = {
    avatarId: DEFAULT_AVATAR_ID,
    account: null,
    skills: [],
    equippedGearByAvatar: {},
    gearEnhancementsByAvatar: {},
    talentsByAvatar: {},
    hp: null,
    maxHp: null,
  };
  let previewLevel = null;
  let disposed = false;

  const pullState = (override = {}) => {
    const ext = typeof getState === "function" ? getState() || {} : {};
    const account = override.account !== undefined ? override.account : ext.account || viewState.account;
    const skills = Array.isArray(override.skills)
      ? override.skills
      : Array.isArray(account?.skills)
        ? account.skills
        : Array.isArray(ext.skills)
          ? ext.skills
          : viewState.skills;
    const equippedGearByAvatar =
      override.equippedGearByAvatar !== undefined
        ? override.equippedGearByAvatar
        : ext.equippedGearByAvatar || account?.equippedGearByAvatar || viewState.equippedGearByAvatar || {};
    const gearEnhancementsByAvatar =
      override.gearEnhancementsByAvatar !== undefined
        ? override.gearEnhancementsByAvatar
        : ext.gearEnhancementsByAvatar ||
          account?.gearEnhancementsByAvatar ||
          viewState.gearEnhancementsByAvatar ||
          {};
    const talentsByAvatar =
      override.talentsByAvatar !== undefined
        ? override.talentsByAvatar
        : ext.talentsByAvatar || account?.talentsByAvatar || viewState.talentsByAvatar || {};
    const avatarId = cleanAvatarId(
      override.avatarId || ext.avatarId || account?.selectedAvatar || viewState.avatarId || DEFAULT_AVATAR_ID,
    );
    const hp = Number.isFinite(override.hp)
      ? override.hp
      : Number.isFinite(ext.hp)
        ? ext.hp
        : Number.isFinite(account?.hp)
          ? account.hp
          : null;
    const maxHp = Number.isFinite(override.maxHp)
      ? override.maxHp
      : Number.isFinite(ext.maxHp)
        ? ext.maxHp
        : Number.isFinite(account?.maxHp)
          ? account.maxHp
          : null;
    viewState = {
      avatarId,
      account,
      skills: skills || [],
      equippedGearByAvatar,
      gearEnhancementsByAvatar,
      talentsByAvatar,
      hp,
      maxHp,
    };
    return ext;
  };

  const render = () => {
    const account = viewState.account || {};
    const characters = Array.isArray(account.characters) ? account.characters : [];
    const fallbackLevel = Math.max(1, Math.floor(Number(account.level) || 1));
    const activeAvatar = cleanAvatarId(viewState.avatarId);
    const activeChar = characters.find((c) => cleanAvatarId(c?.avatarId) === activeAvatar);
    const charLevel = activeChar
      ? Math.max(1, Math.floor(Number(activeChar.level) || 1))
      : activeAvatar === cleanAvatarId(account.selectedAvatar || activeAvatar)
        ? fallbackLevel
        : 1;

    const activeGear = viewState.equippedGearByAvatar?.[activeAvatar] || null;
    const activeGearEnhancements =
      viewState.gearEnhancementsByAvatar?.[activeAvatar] || null;
    const activeTalents = viewState.talentsByAvatar?.[activeAvatar] || null;
    const activeStats = computeCharacterStats({
      avatarId: activeAvatar,
      level: charLevel,
      skills: viewState.skills,
      equippedGear: activeGear,
      gearEnhancements: activeGearEnhancements,
      talents: activeTalents,
    });

    if (activeNoteEl) {
      activeNoteEl.innerHTML = `<span class="stats-active-pill">Nhân vật đang dùng: <strong>${escapeHtml(activeStats.avatarLabel)}</strong> · Lv.${charLevel}</span>`;
    }

    levelBtns.forEach((btn) => {
      const target = btn.dataset.previewLevel;
      const active =
        (target === "current" && !previewLevel) ||
        (previewLevel && Number(target) === previewLevel);
      btn.setAttribute("aria-pressed", String(Boolean(active)));
    });

    if (bodyEl) {
      bodyEl.innerHTML = renderStatsDetailHtml({
        avatarId: activeAvatar,
        level: charLevel,
        skills: viewState.skills,
        equippedGear: activeGear,
        gearEnhancements: activeGearEnhancements,
        talents: activeTalents,
        hp: viewState.hp,
        maxHp: viewState.maxHp,
        previewLevel,
      });
    }
  };

  levelBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.previewLevel;
      previewLevel = val === "current" ? null : Math.max(1, Math.floor(Number(val) || 10));
      render();
    });
  });

  const close = () => {
    if (!modal.hidden) modal.hidden = true;
  };

  const open = (avatarIdOverride = null) => {
    if (disposed) return;
    const ext = pullState(avatarIdOverride ? { avatarId: avatarIdOverride } : {});
    ext?.onOpen?.();
    previewLevel = null;
    render();
    modal.hidden = false;
    closeBtn?.focus();
  };

  const sync = (next = {}) => {
    if (disposed) return;
    pullState(next);
    if (!modal.hidden) {
      render();
    }
  };

  const onBackdropClick = (event) => {
    if (event.target === modal) close();
  };

  const onKeyDown = (event) => {
    if (event.key === "Escape" && !modal.hidden) {
      event.preventDefault();
      close();
    }
  };

  closeBtn?.addEventListener("click", close);
  modal.addEventListener("click", onBackdropClick);
  window.addEventListener("keydown", onKeyDown);

  return {
    open,
    close,
    sync,
    dispose() {
      disposed = true;
      closeBtn?.removeEventListener("click", close);
      modal.removeEventListener("click", onBackdropClick);
      window.removeEventListener("keydown", onKeyDown);
      modal.remove();
    },
  };
}
