import { AVATAR_CATALOG, cleanAvatarId, DEFAULT_AVATAR_ID } from "../core/network/protocol.js";
import {
  updateCharacterSkillLoadout,
  upgradeCharacterSkill,
} from "../core/network/accountClient.js";
import {
  getAvatarMinLevel,
  isAvatarUnlockedForAccount,
} from "../core/progression/progressionCatalog.js";
import { getClassArchetypeForAvatar } from "../core/progression/statsCatalog.js";
import {
  BATTLE_SLOT_KEYS,
  BATTLE_SLOT_LABELS,
  canUpgradeSkill,
  formatSkillEffectSummary,
  getAvatarAccentColor,
  getRequiredLevelForRank,
  getSkillDefinition,
  getSkillRankFromList,
  getSkillsForAvatar,
  isSkillUnlockedForCharacter,
  sanitizeSkillLoadout,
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

function resolveScopedCharacterState(activeAvatar, account, characters) {
  const charList =
    Array.isArray(characters) && characters.length > 0
      ? characters
      : Array.isArray(account?.characters) && account.characters.length > 0
        ? account.characters
        : [];
  if (charList.length > 0) {
    const matched =
      charList.find((c) => c && cleanAvatarId(c.avatarId) === activeAvatar) || null;
    const level = matched ? Math.max(1, Math.floor(Number(matched.level) || 1)) : 1;
    const avatarUnlocked = isAvatarUnlockedForAccount(activeAvatar, {
      characters: charList,
      level,
    });
    return { charList, level, avatarUnlocked };
  }
  const selected = cleanAvatarId(account?.selectedAvatar || activeAvatar);
  const level =
    activeAvatar === selected
      ? Math.max(1, Math.floor(Number(account?.level) || 1))
      : 1;
  const avatarUnlocked = activeAvatar === selected || activeAvatar === "boy";
  return { charList, level, avatarUnlocked };
}

function buildSkillViewEntry(def, {
  skillList,
  characterLevel,
  avatarUnlocked,
  coins,
  loadout,
}) {
  const rank = getSkillRankFromList(skillList, def.id);
  const unlocked = isSkillUnlockedForCharacter(def, characterLevel, avatarUnlocked);
  const isMax = rank >= SKILL_MAX_RANK;
  const nextRank = isMax ? null : rank + 1;
  const requiredLevel = nextRank ? getRequiredLevelForRank(def, nextRank) : null;
  const upgradeCheck = canUpgradeSkill({
    def,
    currentRank: rank,
    characterLevel,
    avatarUnlocked,
    coins,
  });
  let equippedSlot = null;
  if (loadout) {
    for (const slotKey of BATTLE_SLOT_KEYS) {
      if (loadout[slotKey] === def.id) {
        equippedSlot = slotKey;
        break;
      }
    }
  }
  const summary = formatSkillEffectSummary(def, rank, "free-roam");
  const nextSummary = !isMax
    ? formatSkillEffectSummary(def, rank + 1, "free-roam")
    : "";

  return {
    def,
    rank,
    unlocked,
    isMax,
    nextRank,
    requiredLevel,
    upgradeCheck,
    equippedSlot,
    summary,
    nextSummary,
    rankRequiredLevels: def.rankRequiredLevels || [1, 10, 20, 30, 40],
  };
}

export function getScopedSkillPanelData({
  avatarId = DEFAULT_AVATAR_ID,
  account = null,
  skills = [],
  characters = null,
  loadouts = null,
} = {}) {
  const activeAvatar = cleanAvatarId(
    avatarId || account?.selectedAvatar || DEFAULT_AVATAR_ID,
  );
  const avatarMeta =
    AVATAR_CATALOG.find((a) => a.id === activeAvatar) || AVATAR_CATALOG[0];
  const archetype = getClassArchetypeForAvatar(activeAvatar);
  const accent = getAvatarAccentColor(activeAvatar);
  const { level: playerLevel, avatarUnlocked } = resolveScopedCharacterState(
    activeAvatar,
    account,
    characters,
  );
  const coins = Math.max(0, Math.floor(Number(account?.coins) || 0));
  const skillList = Array.isArray(skills)
    ? skills
    : Array.isArray(account?.skills)
      ? account.skills
      : [];
  const rawLoadout =
    loadouts?.[activeAvatar] || account?.loadouts?.[activeAvatar] || null;
  const loadout = sanitizeSkillLoadout(rawLoadout, {
    avatarId: activeAvatar,
    characterLevel: playerLevel,
    avatarUnlocked,
  });
  const defs = getSkillsForAvatar(activeAvatar);
  const entries = defs.map((def) =>
    buildSkillViewEntry(def, {
      skillList,
      characterLevel: playerLevel,
      avatarUnlocked,
      coins,
      loadout,
    }),
  );
  const passive = entries.find((e) => e.def.category === "passive") || null;
  const activeAndRageSkills = entries
    .filter((e) => e.def.category !== "passive")
    .sort((a, b) => a.def.unlockLevel - b.def.unlockLevel);

  return {
    activeAvatar,
    avatarLabel: avatarMeta?.label || activeAvatar,
    characterName: typeof account?.name === "string" ? account.name.trim() : "",
    playerLevel,
    avatarUnlocked,
    archetype,
    accent,
    skillList,
    defs,
    loadout,
    passive,
    activeAndRageSkills,
  };
}

function resolveUpgradeButtonCopy(entry, { busySkillId, avatarUnlocked, minLevel, hasToken, playerLevel }) {
  const { def, isMax, nextRank, upgradeCheck } = entry;
  if (busySkillId === def.id) {
    return { label: "Đang nâng cấp…", disabled: true };
  }
  if (isMax) {
    return { label: "Đã đạt Bậc tối đa", disabled: true };
  }
  if (!avatarUnlocked) {
    return { label: `Mở nhân vật ở Lv.${minLevel}`, disabled: true };
  }
  if (upgradeCheck.error === "SKILL_LOCKED") {
    return {
      label: `Mở ở Lv.${def.unlockLevel} (Hiện Lv.${playerLevel})`,
      disabled: true,
    };
  }
  if (upgradeCheck.error === "LEVEL_LOCKED") {
    return {
      label: `Bậc ${nextRank} cần Lv.${upgradeCheck.requiredLevel} (Hiện Lv.${playerLevel})`,
      disabled: true,
    };
  }
  if (!hasToken) {
    return { label: "Cần kết nối Online để nâng bằng Xu", disabled: true };
  }
  if (upgradeCheck.error === "INSUFFICIENT_COINS") {
    return {
      label: `Thiếu ${upgradeCheck.shortfall} Xu (${upgradeCheck.cost} Xu)`,
      disabled: true,
    };
  }
  if (!upgradeCheck.ok) {
    return { label: upgradeCheck.message || "Chưa thể nâng cấp", disabled: true };
  }
  return {
    label: `Nâng lên Bậc ${nextRank} · ${upgradeCheck.cost} Xu`,
    disabled: false,
  };
}

function renderRankRoadmap(entry) {
  return entry.rankRequiredLevels
    .map((reqLv, idx) => {
      const rankNum = idx + 1;
      let cls = "is-locked";
      if (!entry.unlocked && rankNum === 1) {
        cls = "is-locked";
      } else if (rankNum <= entry.rank) {
        cls = "is-done";
      } else if (rankNum === entry.nextRank && entry.upgradeCheck.ok) {
        cls = "is-ready";
      } else if (rankNum === entry.nextRank) {
        cls = "is-next";
      }
      return `<span class="skill-roadmap-chip ${cls}">B${rankNum}: Lv.${reqLv}</span>`;
    })
    .join("");
}

function renderRankPips(rank, unlocked) {
  return Array.from({ length: SKILL_MAX_RANK }, (_, i) => {
    const filled = unlocked && i + 1 <= rank;
    return `<i class="skill-rank-pip${filled ? " is-filled" : ""}"></i>`;
  }).join("");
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
            <h2 id="skill-panel-title">Kỹ năng · Cấp bậc &amp; Trang bị Q/E/R/F</h2>
          </div>
          <div class="skill-panel-header-right">
            <span class="skill-panel-coins" id="skill-panel-coins">0 Xu</span>
            <button type="button" class="skill-panel-close" id="skill-panel-close" aria-label="Đóng bảng kỹ năng">✕</button>
          </div>
        </header>
        <div class="skill-class-banner" id="skill-class-banner"></div>
        <p class="skill-panel-status" id="skill-panel-status" role="status"></p>
        <div id="skill-passive-section"></div>
        <div id="skill-loadout-section"></div>
        <div class="skill-warehouse-header">
          <h3>Kho chiêu thức lớp nhân vật</h3>
          <span>Tự chọn tối đa 4 chiêu vào phím Q · E · R · F (tối đa 1 Tuyệt kỹ Nộ)</span>
        </div>
        <div class="skill-cards-list" id="skill-cards-list"></div>
      </div>
    `;
    document.body.append(modal);
  }

  const classBannerEl = modal.querySelector("#skill-class-banner");
  const coinsEl = modal.querySelector("#skill-panel-coins");
  const statusEl = modal.querySelector("#skill-panel-status");
  const passiveEl = modal.querySelector("#skill-passive-section");
  const loadoutEl = modal.querySelector("#skill-loadout-section");
  const listEl = modal.querySelector("#skill-cards-list");
  const closeBtn = modal.querySelector("#skill-panel-close");

  let viewState = {
    avatarId: DEFAULT_AVATAR_ID,
    account: null,
    skills: [],
    characters: [],
    loadouts: {},
    sessionToken: null,
    inCombat: false,
  };
  let selectedTargetSlot = "slot4";
  let busySkillId = null;
  let busyLoadout = false;
  let statusMessage = "";
  let statusTone = "info";
  let disposed = false;

  const pullState = (override = {}) => {
    const ext = typeof getState === "function" ? getState() || {} : {};
    const account =
      override.account !== undefined ? override.account : ext.account || viewState.account;
    const skills = Array.isArray(override.skills)
      ? override.skills
      : Array.isArray(ext.skills)
        ? ext.skills
        : Array.isArray(account?.skills)
          ? account.skills
          : viewState.skills;
    const characters = Array.isArray(override.characters)
      ? override.characters
      : Array.isArray(ext.characters)
        ? ext.characters
        : Array.isArray(account?.characters)
          ? account.characters
          : viewState.characters;
    const loadouts =
      override.loadouts !== undefined
        ? override.loadouts
        : ext.loadouts || account?.loadouts || viewState.loadouts;
    const sessionToken =
      override.sessionToken !== undefined
        ? override.sessionToken
        : ext.sessionToken ?? viewState.sessionToken;
    const avatarId = cleanAvatarId(
      override.avatarId ||
        ext.avatarId ||
        account?.selectedAvatar ||
        viewState.avatarId ||
        DEFAULT_AVATAR_ID,
    );
    const inCombat =
      override.inCombat !== undefined ? Boolean(override.inCombat) : Boolean(ext.inCombat);
    viewState = {
      avatarId,
      account,
      skills: skills || [],
      characters: characters || [],
      loadouts: loadouts || {},
      sessionToken,
      inCombat,
    };
    return ext;
  };

  const ensureValidTargetSlot = (loadout) => {
    if (!BATTLE_SLOT_KEYS.includes(selectedTargetSlot)) {
      selectedTargetSlot = "slot1";
    }
    const firstEmpty = BATTLE_SLOT_KEYS.find((k) => !loadout?.[k]);
    if (firstEmpty && !loadout?.[selectedTargetSlot]) {
      return selectedTargetSlot;
    }
    return selectedTargetSlot;
  };

  const render = () => {
    const account = viewState.account || {};
    const scoped = getScopedSkillPanelData({
      avatarId: viewState.avatarId,
      account,
      skills: viewState.skills,
      characters: viewState.characters,
      loadouts: viewState.loadouts,
    });
    const {
      activeAvatar,
      avatarLabel,
      characterName,
      playerLevel,
      avatarUnlocked,
      archetype,
      accent,
      loadout,
      passive,
      activeAndRageSkills,
    } = scoped;
    const coins = Math.max(0, Math.floor(Number(account.coins) || 0));
    const hasToken = Boolean(viewState.sessionToken);
    const minLevel = getAvatarMinLevel(activeAvatar);
    selectedTargetSlot = ensureValidTargetSlot(loadout);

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
            <h3 class="skill-class-name">${escapeHtml(displayTitle)} <small>Lv.${playerLevel} (riêng lớp này)</small></h3>
          </div>
          <span class="skill-class-lock-pill">${avatarUnlocked ? "Đang sử dụng" : `Mở khóa Lv.${minLevel}`}</span>
        </div>
        <p class="skill-class-summary">${escapeHtml(archetype.summary)}</p>
      `;
    }

    if (passiveEl) {
      if (!passive) {
        passiveEl.innerHTML = "";
      } else {
        const upg = resolveUpgradeButtonCopy(passive, {
          busySkillId,
          avatarUnlocked,
          minLevel,
          hasToken,
          playerLevel,
        });
        passiveEl.innerHTML = `
          <section class="skill-passive-section" aria-label="Kỹ năng nội tại">
            <article class="skill-card skill-card-passive" data-skill-slot="passive">
              <div class="skill-card-head">
                <div class="skill-card-title-wrap">
                  <span class="skill-card-glyph" aria-hidden="true">${skillGlyphForFx(passive.def.fxType)}</span>
                  <div>
                    <div class="skill-card-badges">
                      <span class="skill-slot-badge">Nội tại · Luôn tự kích hoạt</span>
                      <span class="skill-rank-badge">Bậc ${passive.rank}/${SKILL_MAX_RANK}</span>
                    </div>
                    <h3>${escapeHtml(passive.def.name)}</h3>
                  </div>
                </div>
                <div class="skill-rank-pips" aria-hidden="true">${renderRankPips(passive.rank, passive.unlocked)}</div>
              </div>
              <p class="skill-card-desc">${escapeHtml(passive.def.description)}</p>
              <div class="skill-rank-roadmap">${renderRankRoadmap(passive)}</div>
              <div class="skill-card-stats">
                <div><strong>Hiện tại:</strong> ${escapeHtml(passive.summary)}</div>
                ${
                  !passive.isMax
                    ? `<div class="skill-next-stats"><strong>Bậc ${passive.nextRank} (Lv.${passive.requiredLevel}):</strong> ${escapeHtml(passive.nextSummary)}</div>`
                    : ""
                }
              </div>
              <div class="skill-card-actions">
                <button
                  type="button"
                  class="skill-upgrade-btn"
                  data-upgrade-skill="${escapeHtml(passive.def.id)}"
                  ${upg.disabled ? "disabled" : ""}
                >${escapeHtml(upg.label)}</button>
              </div>
            </article>
          </section>
        `;
      }
    }

    if (loadoutEl) {
      const slotCards = BATTLE_SLOT_KEYS.map((slotKey) => {
        const keyLabel = BATTLE_SLOT_LABELS[slotKey];
        const skillId = loadout?.[slotKey] || null;
        const def = skillId ? getSkillDefinition(skillId) : null;
        const isSelected = selectedTargetSlot === slotKey;
        const isRage = def?.category === "rage";
        const rank = def ? getSkillRankFromList(viewState.skills, def.id) : 0;
        return `
          <div class="skill-loadout-slot${isSelected ? " is-selected" : ""}${isRage ? " is-rage" : ""}${!def ? " is-empty" : ""}">
            <button
              type="button"
              class="skill-loadout-select"
              data-select-slot="${escapeHtml(slotKey)}"
              aria-pressed="${isSelected ? "true" : "false"}"
            >
              <span class="skill-loadout-key">[${escapeHtml(keyLabel)}]</span>
              <span class="skill-loadout-main">
                <span class="skill-loadout-glyph">${def ? skillGlyphForFx(def.fxType) : "＋"}</span>
                <span class="skill-loadout-text">
                  <strong>${def ? escapeHtml(def.shortLabel) : "Ô trống"}</strong>
                  <small>${
                    def
                      ? `${isRage ? "NỘ · " : ""}Bậc ${rank}`
                      : isSelected
                        ? "Chọn chiêu bên dưới để lắp"
                        : "Nhấn để chọn ô"
                  }</small>
                </span>
              </span>
            </button>
            ${
              def
                ? `<button
                    type="button"
                    class="skill-slot-clear"
                    data-unequip-slot="${escapeHtml(slotKey)}"
                    title="Gỡ khỏi ô [${escapeHtml(keyLabel)}]"
                    ${busyLoadout ? "disabled" : ""}
                  >Bỏ</button>`
                : ""
            }
          </div>
        `;
      }).join("");

      loadoutEl.innerHTML = `
        <section class="skill-loadout-section" aria-label="Ô chiến đấu Q E R F">
          <div class="skill-loadout-head">
            <span>Thanh chiến đấu hiện tại · Đang chọn ô <strong>[${escapeHtml(BATTLE_SLOT_LABELS[selectedTargetSlot])}]</strong></span>
            <span>${viewState.inCombat ? "⚠️ Đang giao tranh: tạm khóa đổi ô" : "Nhấn ô bất kỳ rồi chọn chiêu bên dưới"}</span>
          </div>
          <div class="skill-loadout-grid">${slotCards}</div>
        </section>
      `;
    }

    if (listEl) {
      const targetKeyLabel = BATTLE_SLOT_LABELS[selectedTargetSlot] || "Q";
      listEl.innerHTML = activeAndRageSkills
        .map((entry) => {
          const {
            def,
            rank,
            unlocked,
            isMax,
            nextRank,
            requiredLevel,
            equippedSlot,
            summary,
            nextSummary,
          } = entry;
          const isRage = def.category === "rage";
          const upg = resolveUpgradeButtonCopy(entry, {
            busySkillId,
            avatarUnlocked,
            minLevel,
            hasToken,
            playerLevel,
          });

          let equipBtnHtml = "";
          if (!avatarUnlocked) {
            equipBtnHtml = `<button type="button" class="skill-equip-btn" disabled>Mở nhân vật Lv.${minLevel}</button>`;
          } else if (!unlocked) {
            equipBtnHtml = `<button type="button" class="skill-equip-btn" disabled>Mở ở Lv.${def.unlockLevel}</button>`;
          } else if (equippedSlot) {
            equipBtnHtml = `<button type="button" class="skill-equip-btn is-equipped" data-unequip-slot="${escapeHtml(equippedSlot)}" ${busyLoadout ? "disabled" : ""}>Bỏ khỏi ô [${escapeHtml(BATTLE_SLOT_LABELS[equippedSlot])}]</button>`;
          } else {
            equipBtnHtml = `<button type="button" class="skill-equip-btn" data-equip-skill="${escapeHtml(def.id)}" ${busyLoadout ? "disabled" : ""}>Trang bị vào [${escapeHtml(targetKeyLabel)}]</button>`;
          }

          return `
            <article class="skill-card${!unlocked ? " is-locked" : ""}${isRage ? " is-rage-card" : ""}" data-skill-slot="${escapeHtml(def.slot)}">
              <div class="skill-card-head">
                <div class="skill-card-title-wrap">
                  <span class="skill-card-glyph" aria-hidden="true">${skillGlyphForFx(def.fxType)}</span>
                  <div>
                    <div class="skill-card-badges">
                      <span class="skill-slot-badge${isRage ? " is-rage" : ""}">${isRage ? "Tuyệt kỹ Nộ" : "Chủ động"}</span>
                      <span class="skill-unlock-badge${unlocked ? " is-open" : ""}">${unlocked ? "Đã mở khóa" : `Mở ở Lv.${def.unlockLevel}`}</span>
                      ${
                        equippedSlot
                          ? `<span class="skill-equipped-badge">Đang lắp [${escapeHtml(BATTLE_SLOT_LABELS[equippedSlot])}]</span>`
                          : ""
                      }
                      <span class="skill-rank-badge">${unlocked ? `Bậc ${rank}/${SKILL_MAX_RANK}` : "Chưa mở"}</span>
                    </div>
                    <h3>${escapeHtml(def.name)}</h3>
                  </div>
                </div>
                <div class="skill-rank-pips" aria-hidden="true">${renderRankPips(rank, unlocked)}</div>
              </div>
              <p class="skill-card-desc">${escapeHtml(def.description)}</p>
              <div class="skill-rank-roadmap">${renderRankRoadmap(entry)}</div>
              <div class="skill-card-stats">
                <div><strong>${unlocked ? "Hiện tại:" : "Bậc 1 (preview):"}</strong> ${escapeHtml(summary)}</div>
                ${
                  !isMax && unlocked
                    ? `<div class="skill-next-stats"><strong>Bậc ${nextRank} (Lv.${requiredLevel}):</strong> ${escapeHtml(nextSummary)}</div>`
                    : ""
                }
              </div>
              <div class="skill-card-actions">
                <button
                  type="button"
                  class="skill-upgrade-btn"
                  data-upgrade-skill="${escapeHtml(def.id)}"
                  ${upg.disabled ? "disabled" : ""}
                >${escapeHtml(upg.label)}</button>
                ${equipBtnHtml}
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
    const scoped = getScopedSkillPanelData({
      avatarId: viewState.avatarId,
      account: viewState.account,
      skills: viewState.skills,
      characters: viewState.characters,
      loadouts: viewState.loadouts,
    });
    const firstEmpty = BATTLE_SLOT_KEYS.find((k) => !scoped.loadout?.[k]);
    selectedTargetSlot = firstEmpty || "slot1";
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

  const applyLoadoutMutation = async (nextLoadout, successMsg) => {
    pullState();
    if (viewState.inCombat) {
      statusTone = "error";
      statusMessage = "Đang trong giao tranh · Hãy ra vùng an toàn để đổi ô kỹ năng.";
      render();
      return;
    }
    const scoped = getScopedSkillPanelData({
      avatarId: viewState.avatarId,
      account: viewState.account,
      skills: viewState.skills,
      characters: viewState.characters,
      loadouts: viewState.loadouts,
    });
    busyLoadout = true;
    statusMessage = "";
    render();
    try {
      const res = await updateCharacterSkillLoadout({
        avatarId: scoped.activeAvatar,
        loadout: nextLoadout,
        characterLevel: scoped.playerLevel,
        avatarUnlocked: scoped.avatarUnlocked,
        sessionToken: viewState.sessionToken,
      });
      if (disposed) return;
      if (!res?.ok) {
        statusTone = "error";
        statusMessage = res?.message || "Chưa thể cập nhật bộ kỹ năng lúc này.";
      } else {
        statusTone = "success";
        statusMessage = successMsg;
        if (res.account) viewState.account = res.account;
        if (res.loadouts) viewState.loadouts = res.loadouts;
        if (Array.isArray(res.characters)) viewState.characters = res.characters;
        onAccountUpdate?.({
          account: res.account || viewState.account,
          skills: viewState.skills,
          loadouts: res.loadouts || viewState.loadouts,
          characters: res.characters || viewState.characters,
        });
      }
    } finally {
      busyLoadout = false;
      if (!disposed) render();
    }
  };

  const onModalClick = async (event) => {
    if (event.target === modal) {
      close();
      return;
    }

    const selectSlotBtn = event.target.closest?.("[data-select-slot]");
    if (selectSlotBtn) {
      const slotKey = selectSlotBtn.dataset.selectSlot;
      if (BATTLE_SLOT_KEYS.includes(slotKey)) {
        selectedTargetSlot = slotKey;
        statusMessage = "";
        render();
      }
      return;
    }

    const unequipBtn = event.target.closest?.("[data-unequip-slot]");
    if (unequipBtn && !unequipBtn.disabled && !busyLoadout) {
      const slotKey = unequipBtn.dataset.unequipSlot;
      const scoped = getScopedSkillPanelData({
        avatarId: viewState.avatarId,
        account: viewState.account,
        skills: viewState.skills,
        characters: viewState.characters,
        loadouts: viewState.loadouts,
      });
      const nextLoadout = { ...scoped.loadout, [slotKey]: null };
      selectedTargetSlot = slotKey;
      await applyLoadoutMutation(
        nextLoadout,
        `Đã gỡ kỹ năng khỏi ô [${BATTLE_SLOT_LABELS[slotKey]}].`,
      );
      return;
    }

    const equipBtn = event.target.closest?.("[data-equip-skill]");
    if (equipBtn && !equipBtn.disabled && !busyLoadout) {
      const skillId = equipBtn.dataset.equipSkill;
      const def = getSkillDefinition(skillId);
      if (!def) return;
      const scoped = getScopedSkillPanelData({
        avatarId: viewState.avatarId,
        account: viewState.account,
        skills: viewState.skills,
        characters: viewState.characters,
        loadouts: viewState.loadouts,
      });
      const targetSlot = BATTLE_SLOT_KEYS.includes(selectedTargetSlot)
        ? selectedTargetSlot
        : "slot1";
      const nextLoadout = { ...scoped.loadout };
      for (const k of BATTLE_SLOT_KEYS) {
        if (nextLoadout[k] === def.id) {
          nextLoadout[k] = null;
        } else if (def.category === "rage" && k !== targetSlot) {
          const existingDef = getSkillDefinition(nextLoadout[k]);
          if (existingDef?.category === "rage") {
            nextLoadout[k] = null;
          }
        }
      }
      nextLoadout[targetSlot] = def.id;
      const nextEmpty = BATTLE_SLOT_KEYS.find((k) => !nextLoadout[k]);
      await applyLoadoutMutation(
        nextLoadout,
        `Đã trang bị ${def.name} vào ô [${BATTLE_SLOT_LABELS[targetSlot]}].`,
      );
      if (nextEmpty) {
        selectedTargetSlot = nextEmpty;
        if (!modal.hidden) render();
      }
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
          if (Array.isArray(res.characters)) viewState.characters = res.characters;
          if (res.loadouts) viewState.loadouts = res.loadouts;
          onAccountUpdate?.({
            account: res.account,
            skills: res.skills,
            skill: res.skill,
            characters: res.characters || viewState.characters,
            loadouts: res.loadouts || viewState.loadouts,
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
