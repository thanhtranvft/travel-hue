import {
  BATTLE_SLOT_KEYS,
  BATTLE_SLOT_LABELS,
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
  "crimson-thrust": "🗡️",
  "sky-cleave": "⚔️",
  "jade-thrust": "🏹",
  "petal-leap": "🌸",
  "fang-pierce": "🦴",
  "fang-slam": "☄️",
  "claw-pierce": "🐾",
  "claw-dive": "⚡",
  "lotus-thrust": "✨",
  "lotus-leap": "🕊️",
  "horn-impale": "🐂",
  "bull-slam": "💥",
  "iron-impale": "🛡️",
  "titan-slam": "☄️",
  "brush-pierce": "🖋️",
  "ink-slam": "📜",
});

export function skillGlyphForFx(fxType) {
  if (typeof fxType === "string" && FX_GLYPHS[fxType]) {
    return FX_GLYPHS[fxType];
  }
  return "✨";
}

export function escapeSkillHtml(text) {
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

// 6-column x 3-row left-to-right branching layout for 12 class skills:
// Col 0: Passive (Lv.1) -> Col 1: Active1 / Active2 -> Col 2: Skill10 / Rage I / Skill15 ->
// Col 3: Skill20 / Skill30 -> Col 4: Skill40 / Skill35 / Skill50 -> Col 5: Rage II (Lv.60)
export const SKILL_TREE_NODES = Object.freeze([
  { slot: "passive", col: 0, row: 1, tierTag: "Bị động" },
  { slot: "active1", col: 1, row: 0, tierTag: "Cơ bản" },
  { slot: "active2", col: 1, row: 2, tierTag: "Phản kích" },
  { slot: "skill10", col: 2, row: 0, tierTag: "Lv.10" },
  { slot: "rage", col: 2, row: 1, tierTag: "Nộ I" },
  { slot: "skill15", col: 2, row: 2, tierTag: "Lv.15" },
  { slot: "skill20", col: 3, row: 0, tierTag: "Lv.20" },
  { slot: "skill30", col: 3, row: 2, tierTag: "Lv.30" },
  { slot: "skill40", col: 4, row: 0, tierTag: "Lv.40" },
  { slot: "skill35", col: 4, row: 1, tierTag: "Lv.35" },
  { slot: "skill50", col: 4, row: 2, tierTag: "Lv.50" },
  { slot: "rage2", col: 5, row: 1, tierTag: "Nộ II · 60" },
]);

export const SKILL_TREE_EDGES = Object.freeze([
  ["passive", "active1"],
  ["passive", "rage"],
  ["passive", "active2"],
  ["active1", "skill10"],
  ["active2", "skill15"],
  ["skill10", "skill20"],
  ["skill15", "skill30"],
  ["skill20", "skill40"],
  ["skill20", "skill35"],
  ["skill30", "skill35"],
  ["skill30", "skill50"],
  ["skill40", "rage2"],
  ["skill35", "rage2"],
  ["rage", "rage2"],
  ["skill50", "rage2"],
]);

const SLOT_TACTICAL_HINTS = Object.freeze({
  passive: "Gợi ý: Nội tại luôn tự động cộng thẳng vào chỉ số chiến đấu ngay khi ra trận, không cần gắn vào ô phím.",
  active1: "Gợi ý: Chiêu chủ lực hồi nhanh, giữ nhịp dồn sát thương mở giao tranh hoặc cấu rỉa quái.",
  active2: "Gợi ý: Tung phản kích quanh thân khi bị áp sát để vừa gây sát thương vừa tăng phòng thủ.",
  rage: "Gợi ý: Tích đủ 100% Nộ qua đòn đánh thường hoặc chiêu thức rồi kích hoạt để bùng nổ diện rộng.",
  skill10: "Gợi ý: Chiêu lướt đột kích giúp thu hẹp khoảng cách nhanh với quái đánh xa hoặc né góc hẹp.",
  skill15: "Gợi ý: Đòn đâm xuyên đường thẳng cực nhanh, xuyên một phần giáp và dứt điểm mục tiêu ở tuyến trước.",
  skill20: "Gợi ý: Giữ lại để bật khiên hộ thân hoặc giải hiệu ứng làm chậm / choáng giữa giao tranh.",
  skill30: "Gợi ý: Dùng để làm chậm và đẩy lùi vòng vây khi nhiều quái hoặc đối thủ cùng áp sát.",
  skill35: "Gợi ý: Bật nhảy lên không trung rồi bổ chém thẳng xuống đầu đối thủ, gây sát thương lớn và làm chậm.",
  skill40: "Gợi ý: Chiêu xuyên giáp mạnh mẽ, hiệu quả cao khi đối đầu Boss hoặc mục tiêu phòng thủ dày.",
  skill50: "Gợi ý: Hỗ trợ đồng đội đứng gần hồi máu hoặc tăng tốc độ khi đi săn nhóm và PvP tổ đội.",
  rage2: "Gợi ý: Tuyệt kỹ Nộ II mở ở Lv.60 — có thể thay thế Nộ I trong ô Nộ để nhận hiệu ứng khống chế và khiên.",
});

export function resolveUpgradeButtonCopy(
  entry,
  { busySkillId, avatarUnlocked, minLevel, hasToken, playerLevel },
) {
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
    label: `Nâng cấp · ${upgradeCheck.cost} Xu`,
    disabled: false,
  };
}

function renderVerticalRankPips(rank, unlocked, isNextReady) {
  // Visual stacks top-to-bottom where filled pips light from bottom upward like power bars
  return Array.from({ length: SKILL_MAX_RANK }, (_, idx) => {
    const rankNum = SKILL_MAX_RANK - idx;
    const filled = unlocked && rankNum <= rank;
    const readyHint = !filled && isNextReady && rankNum === rank + 1;
    return `<i class="stree-pip${filled ? " is-filled" : ""}${readyHint ? " is-next-ready" : ""}"></i>`;
  }).join("");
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

function buildConnectorPath(fromPos, toPos) {
  const x1 = fromPos.col * 200 + 100;
  const y1 = fromPos.row * 100 + 50;
  const x2 = toPos.col * 200 + 100;
  const y2 = toPos.row * 100 + 50;
  if (y1 === y2) {
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }
  const midX = Math.round((x1 + x2) / 2);
  return `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
}

export function renderSkillTreePanelHtml({
  scoped,
  selectedSkillId = null,
  selectedTargetSlot = "slot1",
  busySkillId = null,
  busyLoadout = false,
  hasToken = false,
  inCombat = false,
  minLevel = 1,
  getSkillDefinition,
  getSkillRankFromList,
} = {}) {
  const {
    avatarLabel,
    characterName,
    playerLevel,
    coins: scopedCoins,
    avatarUnlocked,
    archetype,
    accent,
    loadout,
    passive,
    activeAndRageSkills,
    skillList,
    account,
  } = scoped;

  const coins = Math.max(
    0,
    Math.floor(Number(Number.isFinite(scopedCoins) ? scopedCoins : account?.coins) || 0),
  );
  const allEntries = [passive, ...(activeAndRageSkills || [])].filter(Boolean);
  const bySlot = new Map(allEntries.map((entry) => [entry.def.slot, entry]));
  const posBySlot = new Map(SKILL_TREE_NODES.map((n) => [n.slot, n]));

  const selectedEntry = selectedSkillId
    ? allEntries.find((entry) => entry.def.id === selectedSkillId) || null
    : null;

  const displayTitle = characterName ? `${characterName} · ${avatarLabel}` : avatarLabel;

  // Compact Q/E/R/F battle slot bar
  const slotCardsHtml = BATTLE_SLOT_KEYS.map((slotKey) => {
    const keyLabel = BATTLE_SLOT_LABELS[slotKey];
    const skillId = loadout?.[slotKey] || null;
    const def = skillId ? getSkillDefinition?.(skillId) : null;
    const isSelected = selectedTargetSlot === slotKey;
    const isRage = def?.category === "rage";
    const rank = def && getSkillRankFromList ? getSkillRankFromList(skillList, def.id) : 0;
    return `
      <div class="stree-slot-chip${isSelected ? " is-selected" : ""}${isRage ? " is-rage" : ""}${!def ? " is-empty" : ""}">
        <button
          type="button"
          class="stree-slot-btn"
          data-select-slot="${escapeSkillHtml(slotKey)}"
          aria-pressed="${isSelected ? "true" : "false"}"
        >
          <kbd class="stree-slot-key">${escapeSkillHtml(keyLabel)}</kbd>
          <span class="stree-slot-glyph" aria-hidden="true">${def ? skillGlyphForFx(def.fxType) : "＋"}</span>
          <span class="stree-slot-text">
            <strong>${def ? escapeSkillHtml(def.shortLabel) : "Ô trống"}</strong>
            <small>${def ? `${isRage ? "Nộ · " : ""}Bậc ${rank}` : "Chọn ô"}</small>
          </span>
        </button>
        ${
          def
            ? `<button
                type="button"
                class="stree-slot-clear"
                data-unequip-slot="${escapeSkillHtml(slotKey)}"
                title="Gỡ khỏi ô [${escapeSkillHtml(keyLabel)}]"
                aria-label="Gỡ khỏi ô ${escapeSkillHtml(keyLabel)}"
                ${busyLoadout ? "disabled" : ""}
              >✕</button>`
            : ""
        }
      </div>
    `;
  }).join("");

  // SVG orthogonal connector wires
  const wiresSvgHtml = SKILL_TREE_EDGES.map(([fromSlot, toSlot]) => {
    const fromPos = posBySlot.get(fromSlot);
    const toPos = posBySlot.get(toSlot);
    const fromEntry = bySlot.get(fromSlot);
    const toEntry = bySlot.get(toSlot);
    if (!fromPos || !toPos) return "";
    const bothUnlocked = Boolean(fromEntry?.unlocked && toEntry?.unlocked);
    const leadsToSelected =
      selectedEntry &&
      (selectedEntry.def.slot === fromSlot || selectedEntry.def.slot === toSlot);
    const d = buildConnectorPath(fromPos, toPos);
    return `<path class="stree-wire${bothUnlocked ? " is-active" : ""}${leadsToSelected ? " is-highlight" : ""}" d="${d}" vector-effect="non-scaling-stroke" />`;
  }).join("");

  // Tree Nodes
  const nodesHtml = SKILL_TREE_NODES.map((node) => {
    const entry = bySlot.get(node.slot);
    if (!entry) return "";
    const { def, rank, unlocked, isMax, equippedSlot, upgradeCheck } = entry;
    const isSelected = selectedEntry?.def.id === def.id;
    const isPassive = def.category === "passive";
    const isRage = def.category === "rage";
    const canUpgradeNow = Boolean(hasToken && upgradeCheck.ok);

    let costLabel = "";
    let costTone = "muted";
    if (!unlocked) {
      costLabel = `Lv.${def.unlockLevel}`;
      costTone = "locked";
    } else if (isMax) {
      costLabel = "MAX";
      costTone = "max";
    } else if (upgradeCheck.cost != null) {
      costLabel = `${upgradeCheck.cost} Xu`;
      costTone = canUpgradeNow ? "ready" : "gated";
    }

    const equippedBadge = isPassive
      ? `<span class="stree-node-badge is-passive">Nội tại</span>`
      : equippedSlot
        ? `<span class="stree-node-badge is-equipped">${escapeSkillHtml(BATTLE_SLOT_LABELS[equippedSlot])}</span>`
        : isRage
          ? `<span class="stree-node-badge is-rage">Nộ</span>`
          : "";

    return `
      <div
        class="stree-cell"
        style="grid-column:${node.col + 1};grid-row:${node.row + 1};"
      >
        <button
          type="button"
          class="stree-node${isPassive ? " is-passive" : ""}${isRage ? " is-rage" : ""}${!unlocked ? " is-locked" : ""}${isSelected ? " is-selected" : ""}${canUpgradeNow ? " is-upgradeable" : ""}"
          data-select-skill-node="${escapeSkillHtml(def.id)}"
          aria-pressed="${isSelected ? "true" : "false"}"
          title="${escapeSkillHtml(`${def.name} (${def.roleLabel || node.tierTag})${def.martialFormName ? ` · Võ pháp: ${def.martialFormName}` : ""}`)}"
        >
          <span class="stree-node-frame">
            ${equippedBadge}
            <span class="stree-node-icon-box">
              <span class="stree-node-glyph" aria-hidden="true">${skillGlyphForFx(def.fxType)}</span>
              ${!unlocked ? `<span class="stree-node-lock" aria-hidden="true">🔒</span>` : ""}
            </span>
            <span class="stree-node-pips" aria-hidden="true">
              ${renderVerticalRankPips(rank, unlocked, canUpgradeNow)}
            </span>
          </span>
          <span class="stree-node-cost is-${costTone}">${escapeSkillHtml(costLabel)}</span>
          <span class="stree-node-title">${escapeSkillHtml(def.name)}</span>
        </button>
      </div>
    `;
  }).join("");

  // Click/Tap Hint + Upgrade Drawer
  let inspectorHtml = "";
  if (!selectedEntry) {
    inspectorHtml = `
      <div class="stree-bottom-prompt">
        <div class="stree-coins-pill">
          <span aria-hidden="true">🪙</span>
          <strong>${coins} Xu</strong>
        </div>
        <p class="stree-prompt-hint">👆 Nhấn hoặc chạm vào bất kỳ kỹ năng nào trên cây (<strong>Bị động</strong> hoặc <strong>Chủ động / Nộ</strong>) để xem gợi ý chi tiết, nâng cấp và trang bị.</p>
      </div>
    `;
  } else {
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
    } = selectedEntry;
    const isPassive = def.category === "passive";
    const isRage = def.category === "rage";
    const upg = resolveUpgradeButtonCopy(selectedEntry, {
      busySkillId,
      avatarUnlocked,
      minLevel,
      hasToken,
      playerLevel,
    });
    const targetKeyLabel = BATTLE_SLOT_LABELS[selectedTargetSlot] || "Q";
    const tacticalHint = SLOT_TACTICAL_HINTS[def.slot] || "";
    const martialFormText = def.martialFormName
      ? `Thế võ: ${def.martialFormName}${def.skillTier ? ` · Tầng ${def.skillTier}` : ""}`
      : "";

    let equipControlHtml = "";
    if (isPassive) {
      equipControlHtml = `<span class="stree-passive-note">Kỹ năng Bị động tự kích hoạt liên tục khi ra trận</span>`;
    } else if (!avatarUnlocked) {
      equipControlHtml = `<button type="button" class="stree-action-btn is-equip" disabled>Mở NV ở Lv.${minLevel}</button>`;
    } else if (!unlocked) {
      equipControlHtml = `<button type="button" class="stree-action-btn is-equip" disabled>Mở ở Lv.${def.unlockLevel}</button>`;
    } else if (equippedSlot) {
      equipControlHtml = `<button type="button" class="stree-action-btn is-unequip" data-unequip-slot="${escapeSkillHtml(equippedSlot)}" ${busyLoadout ? "disabled" : ""}>Bỏ khỏi ô [${escapeSkillHtml(BATTLE_SLOT_LABELS[equippedSlot])}]</button>`;
    } else {
      equipControlHtml = `<button type="button" class="stree-action-btn is-equip" data-equip-skill="${escapeSkillHtml(def.id)}" ${busyLoadout ? "disabled" : ""}>Trang bị ô [${escapeSkillHtml(targetKeyLabel)}]</button>`;
    }

    inspectorHtml = `
      <section class="stree-inspector" aria-label="Gợi ý và nâng cấp kỹ năng đã chọn">
        <div class="stree-inspector-head">
          <div class="stree-inspector-title-wrap">
            <span class="stree-inspector-glyph${isRage ? " is-rage" : isPassive ? " is-passive" : ""}" aria-hidden="true">${skillGlyphForFx(def.fxType)}</span>
            <div>
              <div class="stree-inspector-meta">
                <span class="stree-cat-label${isPassive ? " is-passive" : isRage ? " is-rage" : ""}">${isPassive ? "Bị động" : isRage ? "Tuyệt kỹ Nộ" : "Chủ động"}</span>
                <span>·</span>
                <span>${unlocked ? `Bậc ${rank}/${SKILL_MAX_RANK}` : `Mở ở Lv.${def.unlockLevel}`}</span>
                ${martialFormText ? `<span>· ${escapeSkillHtml(martialFormText)}</span>` : ""}
                ${equippedSlot ? `<span>· Đang lắp [${escapeSkillHtml(BATTLE_SLOT_LABELS[equippedSlot])}]</span>` : ""}
              </div>
              <h4>${escapeSkillHtml(def.name)}</h4>
            </div>
          </div>
          <button type="button" class="stree-inspector-close" data-close-skill-hint="1" aria-label="Thu gọn gợi ý kỹ năng">✕</button>
        </div>

        <p class="stree-inspector-desc">${escapeSkillHtml(def.description)}</p>
        ${tacticalHint ? `<p class="stree-inspector-tip">${escapeSkillHtml(tacticalHint)}</p>` : ""}

        <div class="stree-inspector-stats">
          <div><strong>${unlocked ? "Hiệu ứng hiện tại:" : "Xem trước Bậc 1:"}</strong> ${escapeSkillHtml(summary)}</div>
          ${
            !isMax && unlocked
              ? `<div class="stree-next-preview"><strong>Bậc ${nextRank} (cần Lv.${requiredLevel}):</strong> ${escapeSkillHtml(nextSummary)}</div>`
              : ""
          }
        </div>

        <div class="skill-rank-roadmap">${renderRankRoadmap(selectedEntry)}</div>

        <div class="stree-inspector-footer">
          <div class="stree-coins-pill">
            <span aria-hidden="true">🪙</span>
            <strong>${coins} Xu</strong>
          </div>
          <div class="stree-inspector-actions">
            ${equipControlHtml}
            <button
              type="button"
              class="stree-action-btn is-upgrade"
              data-upgrade-skill="${escapeSkillHtml(def.id)}"
              ${upg.disabled ? "disabled" : ""}
            >${escapeSkillHtml(upg.label)}</button>
          </div>
        </div>
      </section>
    `;
  }

  return `
    <div class="stree-shell" style="--skill-panel-accent:${escapeSkillHtml(accent)}">
      <div class="stree-header-card">
        <div class="stree-header-info">
          <span class="stree-class-chip">${escapeSkillHtml(archetype.badge)} · ${escapeSkillHtml(archetype.label)}</span>
          <h3>${escapeSkillHtml(displayTitle)} <small>Lv.${playerLevel}</small></h3>
          <p>${escapeSkillHtml(archetype.summary)}</p>
        </div>
        <div class="stree-scope-note">
          <strong>${avatarUnlocked ? "Cây kỹ năng riêng của nhân vật đang chơi" : `Mở khóa nhân vật ở Lv.${minLevel}`}</strong>
          <span>${inCombat ? "⚔️ Đang giao tranh · Vẫn đổi ô kỹ năng được" : "Chạm kỹ năng để xem gợi ý & nâng cấp"}</span>
        </div>
      </div>

      <div class="stree-loadout-bar" aria-label="Thanh kỹ năng chiến đấu Q E R F">
        <div class="stree-loadout-label">
          <span>Thanh Q·E·R·F</span>
          <small>Ô chọn: <strong>[${escapeSkillHtml(BATTLE_SLOT_LABELS[selectedTargetSlot] || "Q")}]</strong></small>
        </div>
        <div class="stree-loadout-slots">${slotCardsHtml}</div>
      </div>

      <div class="stree-board-scroll">
        <div class="stree-board" role="region" aria-label="Cây kỹ năng nhân vật">
          <svg class="stree-wires" viewBox="0 0 1200 300" preserveAspectRatio="none" aria-hidden="true">
            ${wiresSvgHtml}
          </svg>
          <div class="stree-grid">
            ${nodesHtml}
          </div>
        </div>
      </div>

      ${inspectorHtml}
    </div>
  `;
}
