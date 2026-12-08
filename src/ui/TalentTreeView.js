import {
  aggregateTalentModifiers,
  BOSS_KILLS_PER_TALENT_POINT,
  canResetTalents,
  canUpgradeTalent,
  computeTalentPointSummary,
  formatTalentBonusSummaryLines,
  formatTalentRankEffectLines,
  getTalentBranch,
  getTalentDefinition,
  getTalentPrerequisiteStatus,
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
        <div>
          <strong>🔒 Cây Thiên Phú mở khóa từ Level ${TALENT_UNLOCK_LEVEL}</strong>
          <p>Bạn đang ở Lv.${summary.level}. Đạt Lv.${TALENT_UNLOCK_LEVEL} để nhận ngay <strong>5 điểm Thiên Phú đầu tiên</strong>; từ Lv.11+ nhận <strong>+2 điểm/cấp</strong>, mốc Lv.20/30/40… nhận <strong>+5 điểm</strong> và cứ mỗi <strong>${BOSS_KILLS_PER_TALENT_POINT} Boss</strong> hạ gục thưởng thêm <strong>+1 điểm</strong>.</p>
        </div>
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
        <div>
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
      avatarUnlocked,
    });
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
    } else if (canUpgradeNow) {
      badgeTone = "ready";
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
          title="${escapeHtml(`${node.name} (${branch?.name || ""}) · Bậc ${rank}/${maxRank} · ${node.shortEffect}`)}"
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

  let inspectorHtml = "";
  if (!selectedNode) {
    inspectorHtml = `
      <div class="stree-bottom-prompt ttree-bottom-prompt">
        <div class="ttree-points-pill">
          <span aria-hidden="true">🌟</span>
          <strong>${summary.availablePoints} điểm khả dụng</strong>
        </div>
        <p class="stree-prompt-hint">👆 Nhấn hoặc chạm vào bất kỳ mốc thiên phú nào trên 3 nhánh (<strong>Sức mạnh</strong>, <strong>Phòng thủ</strong>, <strong>Kháng &amp; Máu</strong>) để xem chi tiết hiệu ứng và cộng điểm.</p>
      </div>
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
      avatarUnlocked,
    });
    const currentLines =
      rank > 0 ? formatTalentRankEffectLines(selectedNode, rank) : [];
    const nextRank = Math.min(maxRank, rank + 1);
    const nextLines = !isMax ? formatTalentRankEffectLines(selectedNode, nextRank) : [];

    const reqChips = [
      {
        ok: summary.level >= selectedNode.reqLevel,
        text: `Cấp độ ≥ Lv.${selectedNode.reqLevel} (hiện Lv.${summary.level})`,
      },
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

    let btnLabel = `Cộng điểm (${rank} → ${nextRank}) · 1 Điểm`;
    let btnDisabled = false;
    if (busyTalentId === selectedNode.id) {
      btnLabel = "Đang cộng điểm…";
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
      btnLabel = upgradeCheck.message || "Chưa đủ điều kiện";
      btnDisabled = true;
    }

    inspectorHtml = `
      <section class="stree-inspector ttree-inspector" style="--branch-accent:${escapeHtml(branch?.accent || "#38bdf8")}" aria-label="Chi tiết thiên phú đang chọn">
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
          ${reqChips
            .map(
              (c) =>
                `<span class="ttree-req-chip ${c.ok ? "is-met" : "is-unmet"}">${c.ok ? "✓" : "✕"} ${escapeHtml(c.text)}</span>`,
            )
            .join("")}
        </div>

        <div class="stree-inspector-stats">
          <div>
            <strong>${rank > 0 ? `Hiệu ứng hiện tại (Bậc ${rank}):` : "Mỗi bậc cộng thêm:"}</strong>
            ${
              currentLines.length > 0
                ? escapeHtml(currentLines.join(" · "))
                : escapeHtml(selectedNode.shortEffect)
            }
          </div>
          ${
            !isMax
              ? `<div class="stree-next-preview"><strong>Bậc ${nextRank} (${rank === 0 ? "Mở mốc" : "Kế tiếp"}):</strong> ${escapeHtml(nextLines.join(" · "))}</div>`
              : ""
          }
        </div>

        <div class="stree-inspector-footer">
          <div class="ttree-points-pill">
            <span aria-hidden="true">🌟</span>
            <strong>Còn ${summary.availablePoints} điểm</strong>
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
      </section>
    `;
  }

  return `
    <div class="stree-shell ttree-shell">
      <div class="stree-header-card ttree-header-card">
        <div class="stree-header-info">
          <span class="stree-class-chip">Cây Thiên Phú Bị Động · Mở Lv.${TALENT_UNLOCK_LEVEL}</span>
          <h3>${escapeHtml(displayTitle)} <small>Lv.${summary.level}</small></h3>
          <p>Mỗi nhánh gồm 5 tầng, tối đa <strong>${TALENT_MAX_RANK} bậc/mốc</strong>. Các chỉ số cộng trực tiếp vào chiến đấu cho nhân vật đang chọn.</p>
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
          <span class="ttree-reset-sub">Tối đa ${TALENT_DAILY_RESET_LIMIT} lượt Reset/ngày · ${inCombat ? "⚠️ Đang giao tranh" : `Đã dùng ${summary.spentPoints} điểm`}</span>
        </div>
      </div>

      ${lockBannerHtml}

      <div class="ttree-metrics-bar">
        <div class="ttree-metric is-primary">
          <span>Điểm khả dụng</span>
          <strong>${summary.availablePoints} <small>/ ${summary.totalPoints} tổng</small></strong>
        </div>
        <div class="ttree-metric">
          <span>Điểm từ Cấp độ</span>
          <strong>+${summary.levelPoints} <small>(+5 mỗi Lv.10/20/30…)</small></strong>
        </div>
        <div class="ttree-metric">
          <span>Săn Boss (${summary.bossKills} hạ gục)</span>
          <strong>+${summary.bossPoints} <small>(còn ${remainingBossKills} Boss → +1)</small></strong>
        </div>
      </div>

      <div class="ttree-branch-legend">${branchLegendHtml}</div>

      <div class="ttree-bonus-strip">
        <strong>Tổng hiệu ứng Thiên Phú đang kích hoạt:</strong>
        <span>${
          bonusLines.length > 0
            ? escapeHtml(bonusLines.join(" · "))
            : "Chưa cộng điểm nào — hãy chọn một mốc đầu nhánh (Lv.10+) để khởi động."
        }</span>
      </div>

      <div class="stree-board-scroll ttree-board-scroll">
        <div class="stree-board ttree-board" role="region" aria-label="Cây Thiên Phú 3 nhánh bị động">
          <svg class="stree-wires ttree-wires" viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true">
            ${wiresSvgHtml}
          </svg>
          <div class="stree-grid ttree-grid">
            ${nodesHtml}
          </div>
        </div>
      </div>

      ${inspectorHtml}
    </div>
  `;
}
