import { AVATAR_CATALOG, cleanAvatarId, DEFAULT_AVATAR_ID } from "../core/network/protocol.js";
import { upgradeCharacterSkill } from "../core/network/accountClient.js";
import {
  getAvatarMinLevel,
  isAvatarUnlockedForAccount,
} from "../core/progression/progressionCatalog.js";
import { getClassArchetypeForAvatar } from "../core/progression/statsCatalog.js";
import {
  formatSkillEffectSummary,
  getAvatarAccentColor,
  getNextUpgradeCost,
  getSkillRankFromList,
  getSkillsForAvatar,
  SKILL_MAX_RANK,
} from "../core/progression/skillsCatalog.js";

const FX_GLYPHS = Object.freeze({
  "wind-stride": "💨",
  "sprint-dash": "⚡",
  "scarf-guard": "🛡️",
  "royal-crest": "👑",
  "blossom-breeze": "🌸",
  "ribbon-evade": "🎀",
  "petal-ring": "🌼",
  "mai-blossom-storm": "🌺",
  "scent-trail": "🐾",
  "paw-dash": "💨",
  "sonic-bark": "🔊",
  "golden-hound": "🌟",
  "feline-grace": "🐱",
  "cat-leap": "⚡",
  "amber-reflex": "🛡️",
  "solar-cat": "🔥",
  "silk-grace": "🎋",
  "silk-glide": "🕊️",
  "poem-shield": "👒",
  "lotus-bloom": "🪷",
  "steady-hoof": "🐂",
  "horn-charge": "💥",
  "bronze-bell": "🔔",
  "golden-bull": "⚡",
  "iron-hide": "🐃",
  "stampede-rush": "🌪️",
  "earth-stomp": "🌋",
  "obsidian-titan": "👑",
  "ink-wisdom": "📜",
  "calligraphy-ink": "🖌️",
  "imperial-seal": "🔱",
  "imperial-decree": "🏮",
});

const SLOT_LABELS = Object.freeze({
  passive: "Bị động",
  active1: "Chủ động [Q]",
  active2: "Chủ động [E]",
  rage: "Tuyệt kỹ Nộ [R]",
});

export function skillGlyphForFx(fxType) {
  if (typeof fxType === "string" && FX_GLYPHS[fxType]) {
    return FX_GLYPHS[fxType];
  }
  return "✨";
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

export function getScopedSkillPanelData({
  avatarId = DEFAULT_AVATAR_ID,
  account = null,
  skills = [],
} = {}) {
  const activeAvatar = cleanAvatarId(
    avatarId || account?.selectedAvatar || DEFAULT_AVATAR_ID,
  );
  const avatarMeta =
    AVATAR_CATALOG.find((a) => a.id === activeAvatar) || AVATAR_CATALOG[0];
  const archetype = getClassArchetypeForAvatar(activeAvatar);
  const accent = getAvatarAccentColor(activeAvatar);
  const playerLevel = Math.max(1, Math.floor(Number(account?.level) || 1));
  const skillList = Array.isArray(skills)
    ? skills
    : Array.isArray(account?.skills)
      ? account.skills
      : [];
  const defs = getSkillsForAvatar(activeAvatar);
  return {
    activeAvatar,
    avatarLabel: avatarMeta?.label || activeAvatar,
    characterName: typeof account?.name === "string" ? account.name.trim() : "",
    playerLevel,
    archetype,
    accent,
    skillList,
    defs,
  };
}

export function initializeSkillPanelUI({ getState, onAccountUpdate } = {}) {
  if (typeof document === "undefined") {
    return { open() {}, close() {}, sync() {}, dispose() {} };
  }

  let modal = document.querySelector("#skill-panel-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "skill-panel-modal";
    modal.className = "skill-panel-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "skill-panel-title");
    modal.hidden = true;
    modal.innerHTML = `
      <div class="skill-panel-dialog">
        <header class="skill-panel-header">
          <div>
            <span class="skill-panel-kicker">Bộ kỹ năng lớp nhân vật</span>
            <h2 id="skill-panel-title">Kỹ năng &amp; Nâng cấp</h2>
          </div>
          <div class="skill-panel-header-right">
            <span class="skill-panel-coins" id="skill-panel-coins">0 Xu</span>
            <button type="button" class="skill-panel-close" id="skill-panel-close" aria-label="Đóng bảng kỹ năng">✕</button>
          </div>
        </header>
        <div class="skill-class-banner" id="skill-class-banner"></div>
        <p class="skill-panel-status" id="skill-panel-status" role="status"></p>
        <div class="skill-cards-list" id="skill-cards-list"></div>
      </div>
    `;
    document.body.append(modal);
  }

  const classBannerEl = modal.querySelector("#skill-class-banner");
  const coinsEl = modal.querySelector("#skill-panel-coins");
  const statusEl = modal.querySelector("#skill-panel-status");
  const listEl = modal.querySelector("#skill-cards-list");
  const closeBtn = modal.querySelector("#skill-panel-close");

  let viewState = {
    avatarId: DEFAULT_AVATAR_ID,
    account: null,
    skills: [],
    sessionToken: null,
  };
  let busySkillId = null;
  let statusMessage = "";
  let statusTone = "info";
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
    const sessionToken =
      override.sessionToken !== undefined
        ? override.sessionToken
        : ext.sessionToken ?? viewState.sessionToken;
    const avatarId = cleanAvatarId(
      override.avatarId || ext.avatarId || account?.selectedAvatar || viewState.avatarId || DEFAULT_AVATAR_ID,
    );
    viewState = { avatarId, account, skills: skills || [], sessionToken };
    return ext;
  };

  const render = () => {
    const account = viewState.account || {};
    const scoped = getScopedSkillPanelData({
      avatarId: viewState.avatarId,
      account,
      skills: viewState.skills,
    });
    const {
      activeAvatar,
      avatarLabel,
      characterName,
      playerLevel,
      archetype,
      accent,
      defs,
    } = scoped;
    const characters = Array.isArray(account.characters) ? account.characters : [];
    const coins = Math.max(0, Math.floor(Number(account.coins) || 0));
    const hasToken = Boolean(viewState.sessionToken);
    const avatarUnlocked = isAvatarUnlockedForAccount(activeAvatar, {
      characters,
      level: playerLevel,
    });
    const minLevel = getAvatarMinLevel(activeAvatar);

    modal.style.setProperty("--skill-panel-accent", accent);
    if (coinsEl) {
      coinsEl.textContent = `${coins} Xu`;
    }
    if (statusEl) {
      statusEl.textContent = statusMessage;
      statusEl.dataset.tone = statusTone;
    }

    if (classBannerEl) {
      const displayTitle = characterName
        ? `${characterName} · ${avatarLabel}`
        : avatarLabel;
      classBannerEl.innerHTML = `
        <div class="skill-class-banner-top">
          <div>
            <span class="skill-class-badge">${escapeHtml(archetype.badge)} · ${escapeHtml(archetype.label)}</span>
            <h3 class="skill-class-name">${escapeHtml(displayTitle)} <small>Lv.${playerLevel}</small></h3>
          </div>
          <span class="skill-class-lock-pill">${avatarUnlocked ? "Đang sử dụng" : `Mở khóa Lv.${minLevel}`}</span>
        </div>
        <p class="skill-class-summary">${escapeHtml(archetype.summary)}</p>
      `;
    }

    if (listEl) {
      listEl.innerHTML = defs
        .map((def) => {
          const rank = getSkillRankFromList(viewState.skills, def.id);
          const isMax = rank >= SKILL_MAX_RANK;
          const cost = getNextUpgradeCost(rank);
          const curSummary = formatSkillEffectSummary(def, rank, "free-roam");
          const nextSummary = !isMax
            ? formatSkillEffectSummary(def, rank + 1, "free-roam")
            : "";

          let btnLabel = isMax ? "Đã đạt Bậc tối đa" : `Nâng lên Bậc ${rank + 1} · ${cost} Xu`;
          let disabled = false;
          if (busySkillId === def.id) {
            btnLabel = "Đang nâng cấp…";
            disabled = true;
          } else if (isMax) {
            disabled = true;
          } else if (!avatarUnlocked) {
            btnLabel = `Mở khóa ở Lv.${minLevel}`;
            disabled = true;
          } else if (!hasToken) {
            btnLabel = "Cần kết nối Online để nâng bằng Xu";
            disabled = true;
          } else if (coins < (cost || 0)) {
            btnLabel = `Thiếu Xu (${cost} Xu)`;
            disabled = true;
          }

          const pips = Array.from({ length: SKILL_MAX_RANK }, (_, i) => {
            const filled = i + 1 <= rank;
            return `<i class="skill-rank-pip${filled ? " is-filled" : ""}"></i>`;
          }).join("");

          return `
            <article class="skill-card" data-skill-slot="${escapeHtml(def.slot)}">
              <div class="skill-card-head">
                <div class="skill-card-title-wrap">
                  <span class="skill-card-glyph" aria-hidden="true">${skillGlyphForFx(def.fxType)}</span>
                  <div>
                    <div class="skill-card-badges">
                      <span class="skill-slot-badge">${escapeHtml(SLOT_LABELS[def.slot] || def.slot)}</span>
                      <span class="skill-rank-badge">Bậc ${rank}/${SKILL_MAX_RANK}</span>
                    </div>
                    <h3>${escapeHtml(def.name)}</h3>
                  </div>
                </div>
                <div class="skill-rank-pips" aria-hidden="true">${pips}</div>
              </div>
              <p class="skill-card-desc">${escapeHtml(def.description)}</p>
              <div class="skill-card-stats">
                <div><strong>Hiện tại:</strong> ${escapeHtml(curSummary)}</div>
                ${
                  !isMax
                    ? `<div class="skill-next-stats"><strong>Bậc ${rank + 1}:</strong> ${escapeHtml(nextSummary)}</div>`
                    : ""
                }
              </div>
              <div class="skill-card-actions">
                <button
                  type="button"
                  class="skill-upgrade-btn"
                  data-upgrade-skill="${escapeHtml(def.id)}"
                  ${disabled ? "disabled" : ""}
                >${escapeHtml(btnLabel)}</button>
              </div>
            </article>
          `;
        })
        .join("");
    }
  };

  const close = () => {
    modal.hidden = true;
  };

  const open = (avatarId = null) => {
    statusMessage = "";
    statusTone = "info";
    const ext = pullState(avatarId ? { avatarId } : {});
    ext?.onOpen?.();
    render();
    modal.hidden = false;
    closeBtn?.focus();
  };

  const sync = (nextState = {}) => {
    pullState(nextState);
    if (!modal.hidden) {
      render();
    }
  };

  const onModalClick = async (event) => {
    if (event.target === modal) {
      close();
      return;
    }
    const upgradeBtn = event.target.closest?.("[data-upgrade-skill]");
    if (upgradeBtn && !upgradeBtn.disabled && !busySkillId) {
      const skillId = upgradeBtn.dataset.upgradeSkill;
      busySkillId = skillId;
      statusMessage = "";
      render();
      try {
        const res = await upgradeCharacterSkill({
          skillId,
          sessionToken: viewState.sessionToken,
        });
        if (disposed) return;
        if (!res?.ok) {
          statusTone = "error";
          statusMessage = res?.message || "Chưa thể nâng cấp kỹ năng lúc này.";
        } else {
          statusTone = "success";
          statusMessage = `✨ Đã nâng cấp lên Bậc ${res.skill?.skillLevel || ""}!`;
          viewState.account = res.account;
          viewState.skills = res.skills || viewState.skills;
          onAccountUpdate?.({
            account: res.account,
            skills: res.skills,
            skill: res.skill,
          });
        }
      } finally {
        busySkillId = null;
        if (!disposed) render();
      }
    }
  };

  const onKeyDown = (event) => {
    if (event.key === "Escape" && !modal.hidden) {
      event.preventDefault();
      close();
    }
  };

  closeBtn?.addEventListener("click", close);
  modal.addEventListener("click", onModalClick);
  window.addEventListener("keydown", onKeyDown);

  const dispose = () => {
    disposed = true;
    closeBtn?.removeEventListener("click", close);
    modal.removeEventListener("click", onModalClick);
    window.removeEventListener("keydown", onKeyDown);
    modal.remove();
  };

  return { open, close, sync, dispose };
}
