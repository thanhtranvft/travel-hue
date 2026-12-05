import { AVATAR_CATALOG, cleanAvatarId, DEFAULT_AVATAR_ID } from "../core/network/protocol.js";
import {
  formatSkillRankSummary,
  getCharacterSkillKit,
  getNextUpgradeCost,
  getSkillDefinition,
  getSkillRankFromList,
  SKILL_MAX_RANK,
} from "../core/progression/skillsCatalog.js";
import { isAvatarUnlockedForLevel } from "../core/progression/progressionCatalog.js";
import {
  loadStoredAccount,
  saveStoredAccount,
  upgradeCharacterSkill,
} from "../core/network/accountClient.js";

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

const SLOT_BADGES = {
  passive: "Bị động",
  active1: "Chủ động 1 · [Q]",
  active2: "Chủ động 2 · [E]",
  rage: "Nộ · [R]",
};

export function skillGlyphForFx(fxType) {
  const map = {
    "crimson-dash": "💨",
    "wind-lunge": "⚡",
    "drum-blaze": "🥁",
    "petal-hop": "🌸",
    "cheer-wave": "✨",
    "phoenix-petals": "🌺",
    "scent-beacon": "🧭",
    "puppy-pounce": "🐾",
    "golden-whirlwind": "🌪️",
    "velvet-step": "🐾",
    "wall-reflex": "⚡",
    "amber-gaze": "👁️",
    "conical-breeze": "🍃",
    "silk-ward": "🎀",
    "lotus-symphony": "🪷",
    "golden-bell": "🔔",
    "bronze-stride": "🔆",
    "daisy-avenue": "🌼",
    "horn-charge": "🐃",
    "horn-shield": "🛡️",
    "bronze-shockwave": "💥",
    "ink-ward": "🖌️",
    "calligraphy-seal": "📜",
    "imperial-seal": "🔱",
  };
  return map[fxType] || "✨";
}

function applyLocalExploreUpgrade(account, existingSkills, skillId) {
  const def = getSkillDefinition(skillId);
  if (!def) return { ok: false, message: "Kỹ năng không hợp lệ." };
  const level = Math.max(1, Number(account?.level) || 1);
  if (!isAvatarUnlockedForLevel(def.avatarId, level)) {
    return { ok: false, message: "Hãy mở khóa nhân vật này trước khi nâng cấp kỹ năng." };
  }
  const sourceSkills = Array.isArray(existingSkills)
    ? existingSkills
    : Array.isArray(account?.skills)
      ? account.skills
      : [];
  const currentSkills = [...sourceSkills];
  const currentRank = getSkillRankFromList(currentSkills, skillId);
  if (currentRank >= SKILL_MAX_RANK) {
    return { ok: false, message: "Kỹ năng đã đạt Bậc tối đa (5/5)." };
  }
  const cost = getNextUpgradeCost(currentRank);
  const currentCoins = Math.max(0, Math.floor(Number(account?.coins) || 0));
  if (!Number.isFinite(cost) || currentCoins < cost) {
    return { ok: false, message: `Chưa đủ ${cost || 0} Xu Di sản để nâng cấp.` };
  }
  const nextRank = currentRank + 1;
  const idx = currentSkills.findIndex((item) => item?.skillId === skillId);
  if (idx >= 0) {
    currentSkills[idx] = { ...currentSkills[idx], skillLevel: nextRank, slot: def.slot };
  } else {
    currentSkills.push({ skillId, skillLevel: nextRank, slot: def.slot });
  }
  const nextAccount = {
    ...(account || {}),
    coins: currentCoins - cost,
    skills: currentSkills,
  };
  saveStoredAccount({ account: nextAccount, skills: currentSkills });
  return {
    ok: true,
    account: nextAccount,
    skill: { skillId, skillLevel: nextRank, slot: def.slot },
    skills: currentSkills,
    cost,
    spentCoins: cost,
    skillLevel: nextRank,
  };
}

export function initializeSkillPanelUI({
  getState = () => ({}),
  onAccountUpdate = () => {},
  upgradeApi = null,
} = {}) {
  if (typeof document === "undefined") return null;

  document.querySelector("#skill-panel-modal")?.remove();

  const modal = document.createElement("section");
  modal.id = "skill-panel-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "skill-panel-title");
  modal.hidden = true;
  modal.innerHTML = `
    <div class="skill-panel-dialog">
      <div class="skill-panel-header">
        <div class="skill-panel-title-wrap">
          <small>Sổ tay kỹ năng · Dạo phố &amp; Đuổi Bắt</small>
          <h2 id="skill-panel-title">Kỹ năng &amp; Nâng cấp</h2>
        </div>
        <div class="skill-panel-header-right">
          <span class="skill-coins-pill" id="skill-panel-coins">0 Xu</span>
          <button type="button" class="skill-panel-close" id="skill-panel-close-btn" aria-label="Đóng bảng kỹ năng">✕</button>
        </div>
      </div>
      <div class="skill-avatar-tabs" id="skill-avatar-tabs" role="tablist" aria-label="Chọn nhân vật xem kỹ năng"></div>
      <div class="skill-kit-banner" id="skill-kit-banner"></div>
      <p class="skill-status-line" id="skill-panel-status" role="status"></p>
      <div class="skill-cards-grid" id="skill-cards-grid"></div>
    </div>
  `;
  document.body.append(modal);

  const coinsEl = modal.querySelector("#skill-panel-coins");
  const tabsEl = modal.querySelector("#skill-avatar-tabs");
  const bannerEl = modal.querySelector("#skill-kit-banner");
  const statusEl = modal.querySelector("#skill-panel-status");
  const cardsEl = modal.querySelector("#skill-cards-grid");
  const closeBtn = modal.querySelector("#skill-panel-close-btn");

  let selectedAvatarId = DEFAULT_AVATAR_ID;
  let busySkillId = null;
  let statusMessage = "";
  let statusIsError = false;
  let snapshot = {};

  const resolveState = () => {
    const provided = getState() || {};
    const stored = loadStoredAccount() || {};
    const account = provided.account || snapshot.account || stored.account || null;
    const skills = Array.isArray(provided.skills)
      ? provided.skills
      : Array.isArray(provided.account?.skills)
        ? provided.account.skills
        : Array.isArray(snapshot.skills)
          ? snapshot.skills
          : Array.isArray(snapshot.account?.skills)
            ? snapshot.account.skills
            : Array.isArray(stored.skills)
              ? stored.skills
              : [];
    return {
      avatarId: cleanAvatarId(
        provided.avatarId || snapshot.avatarId || account?.selectedAvatar || DEFAULT_AVATAR_ID,
      ),
      account,
      skills,
      sessionToken:
        provided.sessionToken ?? snapshot.sessionToken ?? stored.sessionToken ?? null,
      onOpen: provided.onOpen || snapshot.onOpen,
    };
  };

  const render = () => {
    const current = resolveState();
    const account = current.account;
    const playerLevel = Math.max(1, Math.floor(Number(account?.level) || 1));
    const coins = Math.max(0, Math.floor(Number(account?.coins) || 0));
    const skillsList = Array.isArray(current.skills) ? current.skills : [];

    coinsEl.textContent = `${coins} Xu`;
    statusEl.textContent = statusMessage;
    statusEl.classList.toggle("is-error", statusIsError);

    tabsEl.replaceChildren();
    for (const meta of AVATAR_CATALOG) {
      const unlocked = isAvatarUnlockedForLevel(meta.id, playerLevel);
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = `skill-avatar-tab${meta.id === selectedAvatarId ? " is-active" : ""}${unlocked ? "" : " is-locked"}`;
      tab.dataset.skillAvatar = meta.id;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(meta.id === selectedAvatarId));
      tab.textContent = unlocked ? meta.label : `🔒 ${meta.label}`;
      tab.addEventListener("click", () => {
        selectedAvatarId = meta.id;
        statusMessage = "";
        statusIsError = false;
        render();
      });
      tabsEl.append(tab);
    }

    const avatarMeta = AVATAR_CATALOG.find((a) => a.id === selectedAvatarId);
    const kit = getCharacterSkillKit(selectedAvatarId);
    const unlocked = isAvatarUnlockedForLevel(selectedAvatarId, playerLevel);
    bannerEl.innerHTML = `
      <div><strong>${escapeHtml(avatarMeta?.label || selectedAvatarId)}</strong> · Tuyến: <span>${escapeHtml(kit.archetype)}</span></div>
      <div>${unlocked ? (selectedAvatarId === current.avatarId ? "Đang sử dụng" : "Đã mở khóa") : "Chưa mở khóa nhân vật"}</div>
    `;

    cardsEl.innerHTML = kit.skills
      .map((skill) => {
        const rank = getSkillRankFromList(skillsList, skill.id);
        const nextCost = getNextUpgradeCost(rank);
        const freeText = formatSkillRankSummary(skill, rank, "free-roam");
        const chaseText = formatSkillRankSummary(skill, rank, "tag-chase");
        const isMax = rank >= SKILL_MAX_RANK || nextCost == null;
        const canAfford = !isMax && coins >= nextCost;
        const disabled = !unlocked || isMax || !canAfford || busySkillId === skill.id;

        const pips = Array.from({ length: SKILL_MAX_RANK }, (_, idx) => {
          const filled = idx < rank;
          return `<span class="skill-rank-pip${filled ? " is-filled" : ""}" aria-hidden="true"></span>`;
        }).join("");

        const nextLabel = isMax
          ? "Đã đạt bậc tối đa"
          : `Bậc ${rank + 1}: ${formatSkillRankSummary(skill, rank + 1, "free-roam")}`;

        let btnLabel = `Nâng cấp (${nextCost} Xu)`;
        if (busySkillId === skill.id) btnLabel = "Đang nâng…";
        else if (!unlocked) btnLabel = "Chưa mở khóa";
        else if (isMax) btnLabel = "Tối đa (5/5)";
        else if (!canAfford) btnLabel = `Cần ${nextCost} Xu`;

        return `
          <article class="skill-card${skill.slotKey === "rage" ? " is-rage" : ""}">
            <div class="skill-card-head">
              <div>
                <span class="skill-slot-badge">${skillGlyphForFx(skill.fxType)} ${escapeHtml(SLOT_BADGES[skill.slotKey] || skill.slotKey)}</span>
                <h3>${escapeHtml(skill.name)}</h3>
              </div>
              <div class="skill-rank-pips" aria-label="Bậc ${rank} trên ${SKILL_MAX_RANK}">
                ${pips}
                <span>Bậc ${rank}/${SKILL_MAX_RANK}</span>
              </div>
            </div>
            <p class="skill-card-summary">${escapeHtml(skill.summary)}</p>
            <div class="skill-mode-branches">
              <div class="skill-mode-line"><strong>Dạo phố:</strong>${escapeHtml(freeText)}</div>
              <div class="skill-mode-line"><strong>Đuổi Bắt:</strong>${escapeHtml(chaseText)}</div>
            </div>
            <div class="skill-card-foot">
              <span class="skill-next-preview">${escapeHtml(nextLabel)}</span>
              <button type="button" class="skill-upgrade-btn" data-upgrade-skill="${escapeHtml(skill.id)}" ${disabled ? "disabled" : ""}>${escapeHtml(btnLabel)}</button>
            </div>
          </article>
        `;
      })
      .join("");

    cardsEl.querySelectorAll("[data-upgrade-skill]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const skillId = btn.dataset.upgradeSkill;
        if (!skillId || busySkillId) return;
        const latest = resolveState();
        busySkillId = skillId;
        statusMessage = "Đang nâng cấp kỹ năng…";
        statusIsError = false;
        render();

        try {
          let res;
          if (latest.sessionToken) {
            const fn = upgradeApi || upgradeCharacterSkill;
            res = await fn({
              sessionToken: latest.sessionToken,
              skillId,
            });
          } else {
            res = applyLocalExploreUpgrade(latest.account, latest.skills, skillId);
          }

          if (!res?.ok) {
            statusMessage = res?.message || "Không thể nâng cấp kỹ năng lúc này.";
            statusIsError = true;
            return;
          }

          const nextSkills = Array.isArray(res.skills)
            ? res.skills
            : Array.isArray(res.account?.skills)
              ? res.account.skills
              : latest.skills;
          const newRank = res.skillLevel ?? res.skill?.skillLevel ?? "";
          const spentCoins = res.spentCoins ?? res.cost ?? 0;
          const updatedAccount = res.account
            ? { ...res.account, skills: nextSkills }
            : latest.account;
          snapshot = { ...snapshot, account: updatedAccount, skills: nextSkills };
          statusMessage = `Đã nâng cấp lên Bậc ${newRank}! (-${spentCoins} Xu)`;
          statusIsError = false;
          onAccountUpdate({
            account: updatedAccount,
            skills: nextSkills,
            skillId,
            skillLevel: newRank,
          });
        } finally {
          busySkillId = null;
          render();
        }
      });
    });
  };

  const open = (preferredAvatarId = null) => {
    const current = resolveState();
    current.onOpen?.();
    selectedAvatarId = cleanAvatarId(preferredAvatarId || current.avatarId);
    statusMessage = "";
    statusIsError = false;
    render();
    modal.hidden = false;
    closeBtn.focus({ preventScroll: true });
  };

  const close = () => {
    if (modal.hidden) return;
    modal.hidden = true;
  };

  const sync = (next = {}) => {
    snapshot = { ...snapshot, ...next };
    if (!modal.hidden) render();
  };

  closeBtn.addEventListener("click", close);
  modal.addEventListener("click", (event) => {
    if (event.target === modal) close();
  });
  addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.hidden) {
      event.preventDefault();
      close();
    }
  });

  return {
    open,
    close,
    sync,
    isOpen: () => !modal.hidden,
    dispose: () => modal.remove(),
  };
}
