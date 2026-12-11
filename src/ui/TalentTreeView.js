import {
  aggregateTalentModifiers,
  BOSS_KILLS_PER_TALENT_POINT,
  canResetTalents,
  canUpgradeTalent,
  computeTalentPointSummary,
  formatTalentBonusSummaryLines,
  formatTalentRankEffectLines,
  getRequiredLevelForTalentRank,
  getTalentBranch,
  getTalentDefinition,
  getTalentPrerequisiteStatus,
  getTalentRankCoinCost,
  getTalentRankCost,
  getTalentRankLevelSchedule,
  TALENT_BRANCHES,
  TALENT_DAILY_RESET_LIMIT,
  TALENT_EDGES,
  TALENT_MAX_RANK,
  TALENT_NODES,
  TALENT_UNLOCK_LEVEL,
} from "../core/progression/talentsCatalog.js";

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

function buildTalentConnectorPath(fromNode, toNode) {
  const x1 = fromNode.col * 200 + 100;
  const y1 = fromNode.row * 100 + 50;
  const x2 = toNode.col * 200 + 100;
  const y2 = toNode.row * 100 + 50;
  return `M ${x1} ${y1} L ${x2} ${y2}`;
}

export function renderTalentTreePanelHtml({
  avatarLabel = "Nhân vật",
  characterName = "",
  playerLevel = 1,
  coins = 0,
  bossKills = 0,
  allocations = {},
  resetState = null,
  selectedTalentId = null,
  busyTalentId = null,
  busyReset = false,
  inCombat = false,
  avatarUnlocked = true,
  minLevel = 1,
} = {}) {
  const safeCoins = Math.max(0, Math.floor(Number(coins) || 0));
  const summary = computeTalentPointSummary({
    level: playerLevel,
    bossKills,
    allocations,
    resetState,
  });
  const mods = aggregateTalentModifiers(summary.allocations);
  const bonusLines = formatTalentBonusSummaryLines(mods);
  const resetCheck = canResetTalents({
    allocations: summary.allocations,
    level: summary.level,
    resetState,
  });
  const canResetNow = Boolean(
    summary.unlocked &&
      avatarUnlocked &&
      !inCombat &&
      !busyReset &&
      !busyTalentId &&
      resetCheck.ok,
  );

  const selectedNode = selectedTalentId ? getTalentDefinition(selectedTalentId) : null;
  const displayTitle = characterName ? `${characterName} · ${avatarLabel}` : avatarLabel;
  const remainingBossKills = Math.max(0, summary.nextBossMilestone - summary.bossKills);

  const lockBannerHtml = !summary.unlocked
    ? `
      <div class="ttree-lock-banner" role="note">
        <strong>🔒 Mở khóa từ Lv.${TALENT_UNLOCK_LEVEL}:</strong>
        <span>Đạt Lv.${TALENT_UNLOCK_LEVEL} nhận ngay <strong>5 điểm</strong> · Lv.11+ nhận <strong>+2đ/cấp</strong> (+5đ mỗi Lv.20/30/40…) · Mỗi <strong>${BOSS_KILLS_PER_TALENT_POINT} Boss</strong> thưởng <strong>+1đ</strong>.</span>
      </div>
    `
    : "";

  const wiresSvgHtml = TALENT_EDGES.map((edge) => {
    const fromNode = getTalentDefinition(edge.from);
    const toNode = getTalentDefinition(edge.to);
    if (!fromNode || !toNode) return "";
    const fromRank = summary.allocations[fromNode.id] || 0;
    const toPrereq = getTalentPrerequisiteStatus({
      talentId: toNode.id,
      allocations: summary.allocations,
      level: summary.level,
    });
    const isActive = summary.unlocked && fromRank > 0 && toPrereq.unlocked;
    const isHighlight =
      selectedNode && (selectedNode.id === fromNode.id || selectedNode.id === toNode.id);
    const branch = getTalentBranch(edge.branch);
    const d = buildTalentConnectorPath(fromNode, toNode);
    return `<path class="ttree-wire${isActive ? " is-active" : ""}${isHighlight ? " is-highlight" : ""}" style="--branch-accent:${escapeHtml(branch?.accent || "#38bdf8")}" d="${d}" vector-effect="non-scaling-stroke" />`;
  }).join("");

  const branchLegendHtml = TALENT_BRANCHES.map((b) => {
    const pts = summary.branchPoints[b.id] || 0;
    return `
      <div class="ttree-branch-pill" style="--branch-accent:${escapeHtml(b.accent)}">
        <span class="ttree-branch-dot" aria-hidden="true">${b.icon}</span>
        <div class="ttree-branch-copy">
          <strong>${escapeHtml(b.name)} <em>(${pts} đ)</em></strong>
          <small>${escapeHtml(b.subtitle)}</small>
        </div>
      </div>
    `;
  }).join("");

  const nodesHtml = TALENT_NODES.map((node) => {
    const branch = getTalentBranch(node.branch);
    const rank = summary.allocations[node.id] || 0;
    const maxRank = node.maxRank || TALENT_MAX_RANK;
    const prereq = getTalentPrerequisiteStatus({
      talentId: node.id,
      allocations: summary.allocations,
      level: summary.level,
    });
    const upgradeCheck = canUpgradeTalent({
      talentId: node.id,
      allocations: summary.allocations,
      level: summary.level,
      bossKills: summary.bossKills,
      coins: safeCoins,
      avatarUnlocked,
    });
    const nextReqLv =
      rank < maxRank ? getRequiredLevelForTalentRank(node, rank + 1) : 99;
    const nextCostPts = rank < maxRank ? getTalentRankCost(rank + 1) : 0;
    const nextCostCoins = rank < maxRank ? getTalentRankCoinCost(node, rank + 1) : 0;
    const isUnlocked = summary.unlocked && avatarUnlocked && prereq.unlocked;
    const isMax = rank >= maxRank;
    const isSelected = selectedNode?.id === node.id;
    const canUpgradeNow = Boolean(upgradeCheck.ok && !busyTalentId && !busyReset);
    const pct = Math.max(0, Math.min(100, Math.round((rank / maxRank) * 100)));

    let badgeText = `${rank}/${maxRank}`;
    let badgeTone = rank > 0 ? "active" : "idle";
    if (!summary.unlocked || !prereq.levelOk) {
      badgeText = `Lv.${node.reqLevel}`;
      badgeTone = "locked";
    } else if (!prereq.unlocked) {
      badgeText = "Chưa mở";
      badgeTone = "locked";
    } else if (isMax) {
      badgeText = "MAX 10/10";
      badgeTone = "max";
    } else if (summary.level < nextReqLv) {
      badgeText = `${rank}/${maxRank} · Lv.${nextReqLv}`;
      badgeTone = rank > 0 ? "gated" : "locked";
    } else if (canUpgradeNow) {
      badgeText = `${rank}/${maxRank} · ${nextCostPts}đ·${nextCostCoins}Xu`;
      badgeTone = "ready";
    } else if (upgradeCheck.error === "INSUFFICIENT_COINS") {
      badgeText = `${rank}/${maxRank} · ${nextCostCoins}Xu`;
      badgeTone = "gated";
    }

    return `
      <div
        class="ttree-cell"
        style="grid-column:${node.col + 1};grid-row:${node.row + 1};--branch-accent:${escapeHtml(branch?.accent || "#38bdf8")}"
      >
        <button
          type="button"
          class="ttree-node${!isUnlocked ? " is-locked" : ""}${rank > 0 ? " is-invested" : ""}${isMax ? " is-max" : ""}${isSelected ? " is-selected" : ""}${canUpgradeNow ? " is-upgradeable" : ""}"
          data-select-talent-node="${escapeHtml(node.id)}"
          aria-pressed="${isSelected ? "true" : "false"}"
          title="${escapeHtml(`${node.name} (${branch?.name || ""}) · Bậc ${rank}/${maxRank}${!isMax ? ` · Bậc ${rank + 1} cần Lv.${nextReqLv} (${nextCostPts}đ · ${nextCostCoins} Xu)` : ""} · ${node.shortEffect}`)}"
        >
          <span class="ttree-node-frame">
            <span class="ttree-node-tier">${escapeHtml(branch?.icon || "✦")} B${node.tier}</span>
            <span class="ttree-node-icon-box">
              <span class="ttree-node-glyph" aria-hidden="true">${escapeHtml(node.icon)}</span>
              ${!isUnlocked ? `<span class="ttree-node-lock" aria-hidden="true">🔒</span>` : ""}
            </span>
            <span class="ttree-rank-track" aria-hidden="true"><i style="width:${pct}%"></i></span>
          </span>
          <span class="ttree-node-cost is-${badgeTone}">${escapeHtml(badgeText)}</span>
          <span class="ttree-node-title">${escapeHtml(node.name)}</span>
        </button>
      </div>
    `;
  }).join("");

  let sidePaneHtml = "";
  if (!selectedNode) {
    const starterIds = ["might-brawn", "def-iron", "vit-blood"];
    const starterButtonsHtml = starterIds
      .map((id) => {
        const n = getTalentDefinition(id);
        const b = n ? getTalentBranch(n.branch) : null;
        if (!n) return "";
        const rank = summary.allocations[n.id] || 0;
        const maxRank = n.maxRank || TALENT_MAX_RANK;
        return `
          <button
            type="button"
            class="ttree-quick-node-btn"
            style="--branch-accent:${escapeHtml(b?.accent || "#38bdf8")}"
            data-select-talent-node="${escapeHtml(n.id)}"
          >
            <span class="ttree-quick-node-icon" aria-hidden="true">${escapeHtml(n.icon)}</span>
            <span class="ttree-quick-node-text">
              <strong>${escapeHtml(n.name)} · ${escapeHtml(b?.shortName || "")}</strong>
              <small>${escapeHtml(n.shortEffect)}</small>
            </span>
            <span class="ttree-quick-node-rank">${rank}/${maxRank}</span>
          </button>
        `;
      })
      .join("");

    sidePaneHtml = `
      <aside class="ttree-side-card ttree-overview-card" aria-label="Tổng quan và chọn nhanh thiên phú">
        <div class="ttree-side-head">
          <div>
            <span class="ttree-side-kicker">Chi tiết &amp; Nâng bậc</span>
            <h4>Chọn mốc Thiên Phú</h4>
          </div>
          <strong class="ttree-side-pts">${summary.availablePoints} điểm · 🪙 ${safeCoins} Xu</strong>
        </div>
        <p class="ttree-overview-copy">
          Nhấn trực tiếp vào bất kỳ mốc nào trên cây bên trái để xem lộ trình cấp độ 10 bậc và nâng cấp. Mỗi bậc cao hơn yêu cầu cấp nhân vật cao hơn để cân bằng tiến trình Lv.10–99.
        </p>
        <div class="ttree-quick-picks">
          <span class="ttree-quick-label">Mốc khởi đầu 3 nhánh:</span>
          ${starterButtonsHtml}
        </div>
        <div class="ttree-side-rules">
          <span>• Mốc Lv.10/20/30… nhận <strong>+5 điểm</strong> · Cấp thường nhận <strong>+2 điểm</strong></span>
          <span>• Mỗi <strong>${BOSS_KILLS_PER_TALENT_POINT} Boss</strong> hạ gục thưởng thêm <strong>+1 điểm</strong></span>
          <span>• Nâng bậc cần cả <strong>Điểm Thiên Phú &amp; Xu</strong> (Reset chỉ hoàn Điểm, không hoàn Xu)</span>
        </div>
      </aside>
    `;
  } else {
    const branch = getTalentBranch(selectedNode.branch);
    const rank = summary.allocations[selectedNode.id] || 0;
    const maxRank = selectedNode.maxRank || TALENT_MAX_RANK;
    const isMax = rank >= maxRank;
    const prereq = getTalentPrerequisiteStatus({
      talentId: selectedNode.id,
      allocations: summary.allocations,
      level: summary.level,
    });
    const upgradeCheck = canUpgradeTalent({
      talentId: selectedNode.id,
      allocations: summary.allocations,
      level: summary.level,
      bossKills: summary.bossKills,
      coins: safeCoins,
      avatarUnlocked,
    });
    const currentLines =
      rank > 0 ? formatTalentRankEffectLines(selectedNode, rank) : [];
    const nextRank = Math.min(maxRank, rank + 1);
    const nextLines = !isMax ? formatTalentRankEffectLines(selectedNode, nextRank) : [];
    const nextRankReqLevel = getRequiredLevelForTalentRank(selectedNode, nextRank);
    const rankSchedule = getTalentRankLevelSchedule(selectedNode);
    const nextCostPts = !isMax ? getTalentRankCost(nextRank) : 0;
    const nextCostCoins = !isMax ? getTalentRankCoinCost(selectedNode, nextRank) : 0;

    const reqRows = [
      {
        ok: summary.level >= (isMax ? rankSchedule[maxRank - 1] : nextRankReqLevel),
        text: isMax
          ? `Đã đạt tối đa Bậc ${maxRank}/${maxRank} (Lv.${rankSchedule[maxRank - 1]})`
          : `Cấp độ Bậc ${nextRank}: ≥ Lv.${nextRankReqLevel} (hiện Lv.${summary.level})`,
      },
      ...(!isMax
        ? [
            {
              ok: summary.availablePoints >= nextCostPts && safeCoins >= nextCostCoins,
              text: `Chi phí: ${nextCostPts}đ + ${nextCostCoins} Xu (hiện có ${safeCoins} Xu)`,
            },
          ]
        : []),
      ...(prereq.prereqNode
        ? [
            {
              ok: prereq.prereqOk,
              text: `${prereq.prereqNode.name} ≥ Bậc ${selectedNode.prereqRank} (${prereq.prereqCurrentRank}/${selectedNode.prereqRank})`,
            },
          ]
        : []),
      ...(selectedNode.reqBranchPoints > 0
        ? [
            {
              ok: prereq.branchOk,
              text: `Điểm nhánh ${branch?.shortName || ""}: ${prereq.branchSpent}/${selectedNode.reqBranchPoints}`,
            },
          ]
        : []),
    ];

    const roadmapHtml = rankSchedule
      .slice(0, maxRank)
      .map((reqLv, idx) => {
        const rNum = idx + 1;
        const rCost = getTalentRankCost(rNum);
        const rCoinCost = getTalentRankCoinCost(selectedNode, rNum);
        const done = rank >= rNum;
        const isNext = !isMax && rNum === nextRank;
        const lvMet = summary.level >= reqLv;
        const cls = done
          ? "is-done"
          : isNext && lvMet && prereq.prereqOk && prereq.branchOk
            ? "is-ready"
            : isNext
              ? "is-next"
              : "";
        return `<span class="ttree-rank-step ${cls}" title="Bậc ${rNum}: yêu cầu Lv.${reqLv} · ${rCost} điểm · ${rCoinCost} Xu">${done ? "✓ " : ""}B${rNum} · Lv.${reqLv} (${rCost}đ · ${rCoinCost} Xu)</span>`;
      })
      .join("");

    let btnLabel = `Nâng bậc (${rank} → ${nextRank}) · ${nextCostPts}đ · ${nextCostCoins} Xu`;
    let btnDisabled = false;
    if (busyTalentId === selectedNode.id) {
      btnLabel = "Đang nâng bậc…";
      btnDisabled = true;
    } else if (!avatarUnlocked) {
      btnLabel = `Mở nhân vật ở Lv.${minLevel}`;
      btnDisabled = true;
    } else if (!summary.unlocked) {
      btnLabel = `Mở ở Lv.${TALENT_UNLOCK_LEVEL}`;
      btnDisabled = true;
    } else if (isMax) {
      btnLabel = `Đã đạt tối đa (${maxRank}/${maxRank})`;
      btnDisabled = true;
    } else if (!upgradeCheck.ok) {
      btnLabel =
        upgradeCheck.error === "LEVEL_LOCKED"
          ? `Cần Lv.${upgradeCheck.requiredLevel} cho Bậc ${nextRank}`
          : upgradeCheck.error === "NO_TALENT_POINTS"
            ? `Thiếu điểm (cần ${nextCostPts}đ)`
            : upgradeCheck.error === "INSUFFICIENT_COINS"
              ? `Thiếu ${upgradeCheck.shortfallCoins} Xu (cần ${nextCostCoins} Xu)`
              : upgradeCheck.message || "Chưa đủ điều kiện";
      btnDisabled = true;
    }

    sidePaneHtml = `
      <aside class="stree-inspector ttree-inspector ttree-side-card" style="--branch-accent:${escapeHtml(branch?.accent || "#38bdf8")}" aria-label="Chi tiết thiên phú đang chọn">
        <div class="stree-inspector-head">
          <div class="stree-inspector-title-wrap">
            <span class="stree-inspector-glyph ttree-inspector-glyph" aria-hidden="true">${escapeHtml(selectedNode.icon)}</span>
            <div>
              <div class="stree-inspector-meta">
                <span class="ttree-branch-tag">${escapeHtml(branch?.icon || "")} ${escapeHtml(branch?.name || "")}</span>
                <span>·</span>
                <span>Tầng ${selectedNode.tier}</span>
                <span>·</span>
                <span>Bậc ${rank}/${maxRank}</span>
              </div>
              <h4>${escapeHtml(selectedNode.name)}</h4>
            </div>
          </div>
          <button type="button" class="stree-inspector-close" data-close-talent-hint="1" aria-label="Đóng chi tiết thiên phú">✕</button>
        </div>

        <p class="stree-inspector-desc">${escapeHtml(selectedNode.description)}</p>

        <div class="ttree-req-row">
          ${reqRows
            .map(
              (c) =>
                `<span class="ttree-req-chip ${c.ok ? "is-met" : "is-unmet"}">${c.ok ? "✓" : "✕"} ${escapeHtml(c.text)}</span>`,
            )
            .join("")}
        </div>

        <div class="stree-inspector-stats">
          <div>
            <strong>${rank > 0 ? `Hiện tại (Bậc ${rank}):` : "Mỗi bậc tăng:"}</strong>
            ${
              currentLines.length > 0
                ? escapeHtml(currentLines.join(" · "))
                : escapeHtml(selectedNode.shortEffect)
            }
          </div>
          ${
            !isMax
              ? `<div class="stree-next-preview"><strong>Bậc ${nextRank} (Lv.${nextRankReqLevel}+):</strong> ${escapeHtml(nextLines.join(" · "))}</div>`
              : ""
          }
        </div>

        <div class="ttree-roadmap-wrap">
          <span class="ttree-roadmap-label">Yêu cầu cấp độ từng bậc (Bậc 1–${maxRank}):</span>
          <div class="ttree-rank-roadmap">${roadmapHtml}</div>
        </div>

        <div class="stree-inspector-footer">
          <div class="ttree-points-inline">
            Còn <strong>${summary.availablePoints} điểm</strong> · <strong>🪙 ${safeCoins} Xu</strong>
          </div>
          <div class="stree-inspector-actions">
            <button
              type="button"
              class="stree-action-btn is-upgrade"
              data-upgrade-talent="${escapeHtml(selectedNode.id)}"
              ${btnDisabled ? "disabled" : ""}
            >${escapeHtml(btnLabel)}</button>
          </div>
        </div>
      </aside>
    `;
  }

  return `
    <div class="stree-shell ttree-shell">
      <div class="ttree-topbar">
        <div class="ttree-topbar-left">
          <div class="ttree-topbar-title">
            <h3>${escapeHtml(displayTitle)} <small>Lv.${summary.level}</small></h3>
            <span class="ttree-topbar-sub">Thiên phú bị động · Điểm khả dụng: <strong>${summary.availablePoints}/${summary.totalPoints}</strong> · 🪙 <strong>${safeCoins} Xu</strong> · Cấp +${summary.levelPoints} · Săn Boss (${summary.bossKills} hạ gục, còn ${remainingBossKills} → +1đ)</span>
          </div>
        </div>
        <div class="ttree-header-actions">
          <button
            type="button"
            class="ttree-reset-btn"
            data-reset-talents="1"
            ${canResetNow ? "" : "disabled"}
            title="${escapeHtml(
              inCombat
                ? "Không thể đặt lại điểm khi đang giao tranh"
                : summary.resetsRemainingToday <= 0
                  ? `Đã hết ${TALENT_DAILY_RESET_LIMIT}/${TALENT_DAILY_RESET_LIMIT} lượt Reset hôm nay`
                  : "Hoàn lại toàn bộ điểm đã cộng trong cây này",
            )}"
          >${busyReset ? "Đang đặt lại…" : `🔄 Reset Điểm (${summary.resetsRemainingToday}/${summary.dailyResetLimit} hôm nay)`}</button>
          <span class="ttree-reset-sub">${inCombat ? "⚠️ Đang giao tranh" : `Đã dùng ${summary.spentPoints} đ · Tối đa ${TALENT_DAILY_RESET_LIMIT} lần/ngày`}</span>
        </div>
      </div>

      ${lockBannerHtml}

      <div class="ttree-workspace">
        <div class="ttree-board-pane">
          <div class="ttree-branch-legend">${branchLegendHtml}</div>

          <div class="stree-board-scroll ttree-board-scroll">
            <div class="stree-board ttree-board" role="region" aria-label="Cây Thiên Phú 3 nhánh bị động">
              <svg class="stree-wires ttree-wires" viewBox="0 0 2000 300" preserveAspectRatio="none" aria-hidden="true">
                ${wiresSvgHtml}
              </svg>
              <div class="stree-grid ttree-grid">
                ${nodesHtml}
              </div>
            </div>
          </div>

          <div class="ttree-bonus-strip">
            <strong>Hiệu ứng đang kích hoạt:</strong>
            <span>${
              bonusLines.length > 0
                ? escapeHtml(bonusLines.join(" · "))
                : "Chưa cộng điểm nào — chọn mốc đầu nhánh để khởi động."
            }</span>
          </div>
        </div>

        <div class="ttree-side-pane">
          ${sidePaneHtml}
        </div>
      </div>
    </div>
  `;
}
