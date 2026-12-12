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
import { RANK_LEVEL_TABLES } from "../core/progression/combatSkills.js";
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
import {
  renderSkillTreePanelHtml,
  skillGlyphForFx,
} from "./SkillTreeView.js";

export { skillGlyphForFx };

function resolveScopedCharacterState(activeAvatar, account, characters) {
  const charList =
    Array.isArray(characters) && characters.length > 0
      ? characters
      : Array.isArray(account?.characters) && account.characters.length > 0
        ? account.characters
        : [];
  const selected = cleanAvatarId(account?.selectedAvatar || activeAvatar);
  if (charList.length > 0) {
    const matched =
      charList.find((c) => c && cleanAvatarId(c.avatarId) === activeAvatar) || null;
    const level = matched ? Math.max(1, Math.floor(Number(matched.level) || 1)) : 1;
    const coins = matched
      ? Math.max(0, Math.floor(Number(matched.coins) || 0))
      : activeAvatar === selected
        ? Math.max(0, Math.floor(Number(account?.coins) || 0))
        : 0;
    const avatarUnlocked = isAvatarUnlockedForAccount(activeAvatar, {
      characters: charList,
      level,
    });
    return { charList, level, coins, avatarUnlocked };
  }
  const level =
    activeAvatar === selected
      ? Math.max(1, Math.floor(Number(account?.level) || 1))
      : 1;
  const coins =
    activeAvatar === selected
      ? Math.max(0, Math.floor(Number(account?.coins) || 0))
      : 0;
  const avatarUnlocked = activeAvatar === selected || activeAvatar === "boy";
  return { charList, level, coins, avatarUnlocked };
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
    rankRequiredLevels: def.rankRequiredLevels || RANK_LEVEL_TABLES[1],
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
  const { level: playerLevel, coins, avatarUnlocked } = resolveScopedCharacterState(
    activeAvatar,
    account,
    characters,
  );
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
    coins,
    avatarUnlocked,
    archetype,
    accent,
    skillList,
    defs,
    loadout,
    passive,
    activeAndRageSkills,
    account,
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
            <span class="skill-panel-kicker">Cây kỹ năng nhân vật đang chơi</span>
            <h2 id="skill-panel-title">Cây Kỹ Năng · Bị động &amp; Chủ động</h2>
          </div>
          <div class="skill-panel-header-right">
            <span class="skill-panel-coins" id="skill-panel-coins">0 Xu</span>
            <button type="button" class="skill-panel-close" id="skill-panel-close" aria-label="Đóng bảng kỹ năng">✕</button>
          </div>
        </header>
        <p class="skill-panel-status" id="skill-panel-status" role="status"></p>
        <div id="skill-tree-host"></div>
      </div>
    `;
    document.body.append(modal);
  }

  const coinsEl = modal.querySelector("#skill-panel-coins");
  const statusEl = modal.querySelector("#skill-panel-status");
  const treeHostEl = modal.querySelector("#skill-tree-host");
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
  let selectedSkillId = null;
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
    const coins = Math.max(0, Math.floor(Number(scoped.coins) || 0));
    const hasToken = Boolean(viewState.sessionToken);
    const minLevel = getAvatarMinLevel(scoped.activeAvatar);
    selectedTargetSlot = ensureValidTargetSlot(scoped.loadout);

    if (
      selectedSkillId &&
      !scoped.defs.some((d) => d.id === selectedSkillId)
    ) {
      selectedSkillId = null;
    }

    modal.style.setProperty("--skill-panel-accent", scoped.accent);
    if (coinsEl) {
      coinsEl.textContent = `${coins} Xu`;
    }
    if (statusEl) {
      statusEl.textContent = statusMessage;
      statusEl.dataset.tone = statusTone;
    }
    if (treeHostEl) {
      treeHostEl.innerHTML = renderSkillTreePanelHtml({
        scoped,
        selectedSkillId,
        selectedTargetSlot,
        busySkillId,
        busyLoadout,
        hasToken,
        inCombat: viewState.inCombat,
        minLevel,
        getSkillDefinition,
        getSkillRankFromList,
      });
    }
  };

  const close = () => {
    modal.hidden = true;
  };

  const open = (avatarId = null) => {
    statusMessage = "";
    statusTone = "info";
    selectedSkillId = null;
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

    const nodeBtn = event.target.closest?.("[data-select-skill-node]");
    if (nodeBtn) {
      const skillId = nodeBtn.dataset.selectSkillNode;
      selectedSkillId = selectedSkillId === skillId ? null : skillId;
      statusMessage = "";
      render();
      if (selectedSkillId) {
        treeHostEl
          ?.querySelector?.(".stree-inspector")
          ?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      }
      return;
    }

    const closeHintBtn = event.target.closest?.("[data-close-skill-hint]");
    if (closeHintBtn) {
      selectedSkillId = null;
      render();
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
      const scoped = getScopedSkillPanelData({
        avatarId: viewState.avatarId,
        account: viewState.account,
        skills: viewState.skills,
        characters: viewState.characters,
        loadouts: viewState.loadouts,
      });
      busySkillId = skillId;
      statusMessage = "";
      render();
      try {
        const res = await upgradeCharacterSkill({
          skillId,
          avatarId: scoped.activeAvatar,
          characterLevel: scoped.playerLevel,
          avatarUnlocked: scoped.avatarUnlocked,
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
