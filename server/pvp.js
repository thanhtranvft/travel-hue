import { randomUUID } from "node:crypto";
import { cleanStance } from "../src/core/network/protocol.js";
import { PVP_RULES, PVP_WAGER_OPTIONS } from "../src/core/progression/statsCatalog.js";
import { PVP_HEAL_MAX_USES } from "../src/core/progression/itemsCatalog.js";
import { DEFAULT_GAME_MODE_ID } from "../src/modules/game-modes/serverRegistry.js";

const BUSY_STANCES = new Set(["cafe", "snack", "fish", "ride", "boat", "cruise"]);

function isValidWager(wagerCoins) {
  return Number.isInteger(wagerCoins) && PVP_WAGER_OPTIONS.includes(wagerCoins);
}

function sendPvpReject(room, player, duelId, reason, message) {
  if (!player?.send) return false;
  room.send(player, {
    type: "pvp_result",
    duelId: duelId || null,
    status: "rejected",
    reason,
    message,
    wagerCoins: 0,
    netCoins: 0,
    coinsAfter: Math.max(0, Math.floor(Number(player.accountCoins) || 0)),
  });
  return false;
}

function isPlayerEligible(room, p, now) {
  if (!p || p.evicted || !p.send || !p.ready || p.paused) {
    return { ok: false, reason: "UNAVAILABLE", message: "Người chơi hiện không sẵn sàng." };
  }
  if ((p.gameMode || DEFAULT_GAME_MODE_ID) !== "free-roam") {
    return { ok: false, reason: "INVALID_MODE", message: "Đấu PvP chỉ mở ở chế độ Tự do." };
  }
  if (p.pvpDuelId || p.inPvp) {
    return { ok: false, reason: "IN_DUEL", message: "Người chơi đang trong một trận PvP khác." };
  }
  if (now < (p.koUntil || 0)) {
    return { ok: false, reason: "KO", message: "Không thể PvP khi đang bị hạ gục." };
  }
  if (now < (p.stunnedUntil || 0)) {
    return { ok: false, reason: "STUNNED", message: "Không thể PvP khi đang bị choáng." };
  }
  const stance = cleanStance(p.stance, p.speed);
  if (BUSY_STANCES.has(stance)) {
    return { ok: false, reason: "BUSY_STANCE", message: "Hãy kết thúc hoạt động hoặc xuống thuyền trước khi PvP." };
  }
  return { ok: true };
}

export function hasPendingPvpInvite(room, playerId, now = room.now()) {
  if (!room?.pvpInvites || !playerId) return false;
  for (const invite of room.pvpInvites.values()) {
    if (now >= invite.expiresAt) continue;
    if (invite.challengerId === playerId || invite.targetId === playerId) {
      return true;
    }
  }
  return false;
}

export function getActivePvpOpponent(room, player, now = room.now()) {
  if (!room?.pvpDuels || !player?.pvpDuelId) return null;
  const duel = room.pvpDuels.get(player.pvpDuelId);
  if (!duel || duel.resolved) return null;
  if (duel.phase !== "active" || now < duel.countdownEndsAt) return null;
  const oppId = duel.p1Id === player.id ? duel.p2Id : duel.p2Id === player.id ? duel.p1Id : null;
  if (!oppId) return null;
  const opp = room.players.get(oppId);
  if (!opp || opp.evicted) return null;
  if (room.roomKeyForPlayer(opp) !== duel.roomKey) return null;
  return opp;
}

function buildPvpStatePayload(duel, viewer, opponent, now) {
  const viewerId = viewer.id;
  const oppOutsideSince = opponent ? duel.outsideSince?.[opponent.id] || 0 : 0;
  const viewerOutsideSince = duel.outsideSince?.[viewerId] || 0;
  const viewerOutsideMs = viewerOutsideSince ? Math.max(0, now - viewerOutsideSince) : 0;
  const oppOutsideMs = oppOutsideSince ? Math.max(0, now - oppOutsideSince) : 0;
  const countdownMs = Math.max(0, duel.countdownEndsAt - now);
  const remainingMs =
    duel.phase === "countdown"
      ? PVP_RULES.matchDurationMs
      : Math.max(0, duel.matchEndsAt - now);

  return {
    type: "pvp_state",
    duelId: duel.id,
    phase: duel.phase,
    wagerCoins: duel.wagerCoins,
    escrowTotal: duel.escrowTotal,
    balancedStats: true,
    arena: {
      centerX: duel.centerX,
      centerY: duel.centerY,
      centerZ: duel.centerZ,
      radius: duel.radius,
    },
    countdownMs,
    countdownSec: Math.ceil(countdownMs / 1000),
    remainingMs,
    ringOutGraceMs: PVP_RULES.ringOutGraceMs,
    myOutsideMs: viewerOutsideMs,
    myRingOutRemainingMs: viewerOutsideSince
      ? Math.max(0, PVP_RULES.ringOutGraceMs - viewerOutsideMs)
      : PVP_RULES.ringOutGraceMs,
    oppOutsideMs,
    oppRingOutRemainingMs: oppOutsideSince
      ? Math.max(0, PVP_RULES.ringOutGraceMs - oppOutsideMs)
      : PVP_RULES.ringOutGraceMs,
    me: {
      id: viewer.id,
      name: viewer.name,
      avatar: viewer.avatar,
      level: viewer.accountLevel || 1,
      hp: Math.max(0, Math.round(Number(viewer.hp) || 0)),
      maxHp: Math.max(50, Math.round(Number(viewer.maxHp) || 150)),
      pvpHealUses: Math.max(0, Math.floor(Number(viewer.pvpHealUses) || 0)),
      pvpHealMaxUses: PVP_HEAL_MAX_USES,
      coins: Math.max(0, Math.floor(Number(viewer.accountCoins) || 0)),
    },
    opponent: opponent
      ? {
          id: opponent.id,
          name: opponent.name,
          avatar: opponent.avatar,
          level: opponent.accountLevel || 1,
          hp: Math.max(0, Math.round(Number(opponent.hp) || 0)),
          maxHp: Math.max(50, Math.round(Number(opponent.maxHp) || 150)),
          pvpHealUses: Math.max(0, Math.floor(Number(opponent.pvpHealUses) || 0)),
          pvpHealMaxUses: PVP_HEAL_MAX_USES,
          connected: Boolean(opponent.send),
        }
      : null,
  };
}

function clearPlayerDuelCombatState(player) {
  if (!player) return;
  player.combatBuff = null;
  player.combatState?.reset?.();
  player.stunnedUntil = 0;
  player.slowedUntil = 0;
  player.skillShieldHits = 0;
  player.skillShieldUntil = 0;
  player.skillShieldSkillId = null;
  player.skillSlowImmuneUntil = 0;
  player.skillStunImmuneUntil = 0;
  player.skillActiveFxType = null;
  player.skillActiveFxUntil = 0;
  player.skillRageUntil = 0;
  player.skillRageFxType = null;
  player.rage = 0;
  player.skillCooldowns = { active1: 0, active2: 0 };
  player.skillCooldownsBySkill = {};
  player.quickItemCooldowns = {};
  player.koUntil = 0;
  player.koKind = null;
  player.lastCombatAt = 0;
  player.speed = 0;
  player.lean = 0;
  player.jumpHeight = 0;
  player.stance = "idle";
  player.boatIndex = -1;
}

function sendRageResetSync(room, p, now) {
  if (!p?.send) return;
  room.send(p, {
    type: "rage_sync",
    rage: 0,
    rageActiveRemainingMs: 0,
    cooldowns: room.buildClientCooldownSnapshot?.(p, now) || {
      active1Ms: 0,
      active2Ms: 0,
      bySlot: {},
      bySkill: {},
    },
    reason: "pvp_sync",
  });
}

function settleCoinsForPlayer(room, p, delta, reason, extra = {}) {
  if (!p || !delta) return;
  p.accountCoins = Math.max(0, Math.floor(Number(p.accountCoins) || 0) + delta);
  if (p.accountId) {
    room.syncActiveAvatarToCharacters(p);
    p.profileDirty = true;
    p.profileUpdatedAt = room.now();
    room.scheduleFlushProfile(p, true);
  }
  if (p.send) {
    room.sendInventorySync(p, reason, extra);
  }
}

export function resolveDuel(
  room,
  duel,
  { winnerId = null, loserId = null, reason = "ko", draw = false } = {},
) {
  if (!room || !duel || duel.resolved) return null;
  duel.resolved = true;
  room.pvpDuels?.delete(duel.id);

  const now = room.now();
  const p1 = room.players.get(duel.p1Id) || null;
  const p2 = room.players.get(duel.p2Id) || null;

  let winner = winnerId ? (p1?.id === winnerId ? p1 : p2?.id === winnerId ? p2 : null) : null;
  let loser = loserId ? (p1?.id === loserId ? p1 : p2?.id === loserId ? p2 : null) : null;
  if (winner && !loser) {
    loser = winner.id === duel.p1Id ? p2 : p1;
  }

  const isDraw = Boolean(draw || !winner);
  const wager = duel.wagerCoins || 0;
  const escrowTotal = duel.escrowTotal || 0;

  if (wager > 0 && duel.escrowLocked) {
    if (isDraw) {
      if (p1) settleCoinsForPlayer(room, p1, wager, "pvp_refund", { duelId: duel.id, wagerCoins: wager });
      if (p2) settleCoinsForPlayer(room, p2, wager, "pvp_refund", { duelId: duel.id, wagerCoins: wager });
    } else if (winner) {
      settleCoinsForPlayer(room, winner, escrowTotal, "pvp_reward", { duelId: duel.id, wagerCoins: wager, escrowTotal });
    }
  }

  const snapHp1 = p1 ? Math.max(0, Math.round(Number(p1.hp) || 0)) : 0;
  const snapMax1 = p1 ? Math.max(1, Math.round(Number(p1.maxHp) || 1)) : 1;
  const snapHp2 = p2 ? Math.max(0, Math.round(Number(p2.hp) || 0)) : 0;
  const snapMax2 = p2 ? Math.max(1, Math.round(Number(p2.maxHp) || 1)) : 1;

  for (const p of [p1, p2]) {
    if (!p) continue;
    p.pvpDuelId = null;
    p.inPvp = false;
    p.pvpHealUses = 0;
    p.pvpCountdownUntil = 0;
    p.koUntil = 0;
    p.koKind = null;
    p.stunnedUntil = 0;
    p.slowedUntil = 0;
    p.combatBuff = null;
    p.combatState?.reset?.();
    p.skillShieldHits = 0;
    p.skillShieldUntil = 0;
    p.skillActiveFxUntil = 0;
    p.lastCombatAt = 0;
    p.lastHpRegenAt = now;
    room.syncPlayerCombatStats(p, { fullHeal: true });
    if (p.send) {
      room.sendStatsSync(p, "pvp_end");
      sendRageResetSync(room, p, now);
    }
  }

  const winnerName = winner?.name || (winnerId === duel.p1Id ? duel.p1Name : duel.p2Name) || "";
  const loserName = loser?.name || (loserId === duel.p1Id ? duel.p1Name : duel.p2Name) || "";

  for (const [p, opp, myHp, myMax, oppHp, oppMax] of [
    [p1, p2, snapHp1, snapMax1, snapHp2, snapMax2],
    [p2, p1, snapHp2, snapMax2, snapHp1, snapMax1],
  ]) {
    if (!p?.send) continue;
    const status = isDraw ? "draw" : winner?.id === p.id ? "win" : "loss";
    const netCoins =
      wager <= 0
        ? 0
        : status === "win"
          ? wager
          : status === "draw"
            ? 0
            : -wager;
    room.send(p, {
      type: "pvp_result",
      duelId: duel.id,
      status,
      reason,
      wagerCoins: wager,
      escrowTotal,
      winnerId: isDraw ? null : winner?.id || winnerId || null,
      winnerName: isDraw ? "" : winnerName,
      loserId: isDraw ? null : loser?.id || loserId || null,
      loserName: isDraw ? "" : loserName,
      opponentId: opp?.id || (p.id === duel.p1Id ? duel.p2Id : duel.p1Id),
      opponentName: opp?.name || (p.id === duel.p1Id ? duel.p2Name : duel.p1Name),
      netCoins,
      coinsAfter: Math.max(0, Math.floor(Number(p.accountCoins) || 0)),
      myHpPct: Math.round((myHp / myMax) * 1000) / 10,
      oppHpPct: Math.round((oppHp / oppMax) * 1000) / 10,
    });
  }

  return {
    duelId: duel.id,
    isDraw,
    winnerId: isDraw ? null : winner?.id || winnerId || null,
    loserId: isDraw ? null : loser?.id || loserId || null,
    reason,
    wagerCoins: wager,
    escrowTotal,
  };
}

export function challengePvp(room, challenger, msg = {}) {
  const now = room.now();
  const cCheck = isPlayerEligible(room, challenger, now);
  if (!cCheck.ok) {
    return sendPvpReject(room, challenger, null, cCheck.reason, cCheck.message);
  }
  if (hasPendingPvpInvite(room, challenger.id, now)) {
    return sendPvpReject(
      room,
      challenger,
      null,
      "PENDING_INVITE",
      "Bạn đang có một lời mời PvP đang chờ xử lý.",
    );
  }

  const wagerCoins = Math.floor(Number(msg?.wagerCoins ?? 0));
  if (!isValidWager(wagerCoins)) {
    return sendPvpReject(
      room,
      challenger,
      null,
      "INVALID_WAGER",
      "Mức cược Xu không hợp lệ (chỉ hỗ trợ 0, 20, 50 hoặc 100 Xu).",
    );
  }

  const targetId = typeof msg?.targetId === "string" ? msg.targetId : "";
  const target = targetId ? room.players.get(targetId) : null;
  if (!target || target === challenger || target.evicted) {
    return sendPvpReject(room, challenger, null, "TARGET_NOT_FOUND", "Không tìm thấy đối thủ gần bạn.");
  }
  if (
    challenger.accountId &&
    target.accountId &&
    challenger.accountId === target.accountId
  ) {
    return sendPvpReject(room, challenger, null, "SAME_ACCOUNT", "Không thể tự thách đấu chính mình.");
  }
  if (room.roomKeyForPlayer(target) !== room.roomKeyForPlayer(challenger)) {
    return sendPvpReject(room, challenger, null, "DIFFERENT_AREA", "Đối thủ không ở cùng khu vực.");
  }
  const dist = Math.hypot((target.x || 0) - (challenger.x || 0), (target.z || 0) - (challenger.z || 0));
  if (dist > PVP_RULES.challengeRangeM) {
    return sendPvpReject(
      room,
      challenger,
      null,
      "TOO_FAR",
      `Hãy tiến lại gần đối thủ trong phạm vi ${PVP_RULES.challengeRangeM}m để thách đấu.`,
    );
  }

  const tCheck = isPlayerEligible(room, target, now);
  if (!tCheck.ok) {
    return sendPvpReject(room, challenger, null, tCheck.reason, "Đối thủ hiện chưa sẵn sàng đấu PvP.");
  }
  if (hasPendingPvpInvite(room, target.id, now)) {
    return sendPvpReject(room, challenger, null, "TARGET_BUSY", "Đối thủ đang nhận một lời mời PvP khác.");
  }

  if (wagerCoins > 0) {
    if (!challenger.accountId || !target.accountId) {
      return sendPvpReject(
        room,
        challenger,
        null,
        "GUEST_NO_WAGER",
        "Đặt cược Xu chỉ áp dụng khi cả hai người chơi đã đăng nhập tài khoản. Hãy chọn mức 0 Xu (Giao hữu).",
      );
    }
    const cCoins = Math.max(0, Math.floor(Number(challenger.accountCoins) || 0));
    const tCoins = Math.max(0, Math.floor(Number(target.accountCoins) || 0));
    if (cCoins < wagerCoins) {
      return sendPvpReject(
        room,
        challenger,
        null,
        "INSUFFICIENT_COINS",
        `Bạn cần ít nhất ${wagerCoins} Xu Di Sản để đặt cược.`,
      );
    }
    if (tCoins < wagerCoins) {
      return sendPvpReject(
        room,
        challenger,
        null,
        "TARGET_INSUFFICIENT_COINS",
        `${target.name} chưa đủ ${wagerCoins} Xu Di Sản cho mức cược này.`,
      );
    }
  }

  const duelId = randomUUID();
  const invite = {
    duelId,
    challengerId: challenger.id,
    challengerName: challenger.name,
    challengerAvatar: challenger.avatar,
    challengerLevel: challenger.accountLevel || 1,
    targetId: target.id,
    targetName: target.name,
    targetAvatar: target.avatar,
    targetLevel: target.accountLevel || 1,
    roomKey: room.roomKeyForPlayer(challenger),
    wagerCoins,
    createdAt: now,
    expiresAt: now + PVP_RULES.inviteTimeoutMs,
  };
  room.pvpInvites.set(duelId, invite);

  room.send(target, {
    type: "pvp_invite",
    duelId,
    challengerId: challenger.id,
    challengerName: challenger.name,
    challengerAvatar: challenger.avatar,
    challengerLevel: challenger.accountLevel || 1,
    wagerCoins,
    timeoutMs: PVP_RULES.inviteTimeoutMs,
    expiresAt: invite.expiresAt,
    balancedStats: true,
  });

  room.send(challenger, {
    type: "pvp_state",
    duelId,
    phase: "pending_sent",
    wagerCoins,
    expiresAt: invite.expiresAt,
    opponent: {
      id: target.id,
      name: target.name,
      avatar: target.avatar,
      level: target.accountLevel || 1,
    },
  });
  return duelId;
}

export function respondPvp(room, responder, msg = {}) {
  const now = room.now();
  const duelId = typeof msg?.duelId === "string" ? msg.duelId : "";
  const invite = duelId ? room.pvpInvites?.get(duelId) : null;
  if (!invite) {
    return sendPvpReject(room, responder, duelId, "INVITE_NOT_FOUND", "Lời mời PvP không còn tồn tại.");
  }

  if (now >= invite.expiresAt) {
    room.pvpInvites.delete(duelId);
    const c = room.players.get(invite.challengerId);
    const t = room.players.get(invite.targetId);
    for (const p of [c, t]) {
      if (p?.send) {
        room.send(p, {
          type: "pvp_result",
          duelId,
          status: "expired",
          reason: "invite_timeout",
          message: "Lời mời thách đấu PvP đã hết hạn.",
          wagerCoins: invite.wagerCoins,
          netCoins: 0,
        });
      }
    }
    return false;
  }

  const isChallenger = responder?.id === invite.challengerId;
  const isTarget = responder?.id === invite.targetId;
  if (!isChallenger && !isTarget) {
    return sendPvpReject(room, responder, duelId, "FORBIDDEN", "Bạn không thuộc lời mời PvP này.");
  }

  const challenger = room.players.get(invite.challengerId);
  const target = room.players.get(invite.targetId);

  if (!msg?.accept) {
    room.pvpInvites.delete(duelId);
    const status = isChallenger ? "cancelled" : "declined";
    const text = isChallenger
      ? `${invite.challengerName} đã hủy lời mời PvP.`
      : `${invite.targetName} đã từ chối lời mời PvP.`;
    for (const p of [challenger, target]) {
      if (p?.send) {
        room.send(p, {
          type: "pvp_result",
          duelId,
          status,
          reason: status,
          message: text,
          wagerCoins: invite.wagerCoins,
          netCoins: 0,
          coinsAfter: Math.max(0, Math.floor(Number(p.accountCoins) || 0)),
        });
      }
    }
    return false;
  }

  if (!isTarget) {
    return sendPvpReject(room, responder, duelId, "FORBIDDEN", "Chỉ đối thủ được mời mới có thể chấp nhận.");
  }

  const cCheck = isPlayerEligible(room, challenger, now);
  const tCheck = isPlayerEligible(room, target, now);
  if (!cCheck.ok || !tCheck.ok) {
    room.pvpInvites.delete(duelId);
    const reason = !cCheck.ok ? cCheck.reason : tCheck.reason;
    const message = "Một trong hai người chơi hiện không đủ điều kiện bắt đầu PvP.";
    for (const p of [challenger, target]) {
      sendPvpReject(room, p, duelId, reason, message);
    }
    return false;
  }

  const roomKey = room.roomKeyForPlayer(challenger);
  if (roomKey !== invite.roomKey || room.roomKeyForPlayer(target) !== roomKey) {
    room.pvpInvites.delete(duelId);
    for (const p of [challenger, target]) {
      sendPvpReject(room, p, duelId, "DIFFERENT_AREA", "Hai người chơi không còn ở cùng khu vực.");
    }
    return false;
  }

  const dist = Math.hypot((target.x || 0) - (challenger.x || 0), (target.z || 0) - (challenger.z || 0));
  if (dist > PVP_RULES.respondRangeM) {
    room.pvpInvites.delete(duelId);
    for (const p of [challenger, target]) {
      sendPvpReject(
        room,
        p,
        duelId,
        "TOO_FAR",
        `Khoảng cách quá xa (${Math.round(dist)}m). Hãy đứng gần nhau để bắt đầu.`,
      );
    }
    return false;
  }

  const wager = invite.wagerCoins || 0;
  if (wager > 0) {
    if (!challenger.accountId || !target.accountId) {
      room.pvpInvites.delete(duelId);
      for (const p of [challenger, target]) {
        sendPvpReject(room, p, duelId, "GUEST_NO_WAGER", "Không thể đặt cược Xu với tài khoản khách.");
      }
      return false;
    }
    const cCoins = Math.max(0, Math.floor(Number(challenger.accountCoins) || 0));
    const tCoins = Math.max(0, Math.floor(Number(target.accountCoins) || 0));
    if (cCoins < wager || tCoins < wager) {
      room.pvpInvites.delete(duelId);
      for (const p of [challenger, target]) {
        sendPvpReject(room, p, duelId, "INSUFFICIENT_COINS", "Số dư Xu Di Sản không đủ để khóa cược.");
      }
      return false;
    }
  }

  room.pvpInvites.delete(duelId);

  if (wager > 0) {
    settleCoinsForPlayer(room, challenger, -wager, "pvp_escrow", { duelId, wagerCoins: wager });
    settleCoinsForPlayer(room, target, -wager, "pvp_escrow", { duelId, wagerCoins: wager });
  }

  const area = room.areas.get(challenger.region);
  let centerX = ((challenger.x || 0) + (target.x || 0)) * 0.5;
  let centerZ = ((challenger.z || 0) + (target.z || 0)) * 0.5;
  if (area && !room.contains(area.region, centerX, centerZ)) {
    centerX = challenger.x || 0;
    centerZ = challenger.z || 0;
  }
  const centerY = Math.max(0, Math.min(4, ((challenger.y || 0.25) + (target.y || 0.25)) * 0.5));

  const countdownEndsAt = now + PVP_RULES.countdownMs;
  const matchEndsAt = countdownEndsAt + PVP_RULES.matchDurationMs;

  const duel = {
    id: duelId,
    roomKey,
    region: challenger.region,
    p1Id: challenger.id,
    p1Name: challenger.name,
    p2Id: target.id,
    p2Name: target.name,
    wagerCoins: wager,
    escrowTotal: wager * 2,
    escrowLocked: wager > 0,
    centerX,
    centerY,
    centerZ,
    radius: PVP_RULES.arenaRadiusM,
    phase: "countdown",
    startedAt: now,
    countdownEndsAt,
    matchEndsAt,
    outsideSince: {},
    disconnectedAt: {},
    lastStateSentAt: now,
    lastCountdownSec: Math.ceil(PVP_RULES.countdownMs / 1000),
    resolved: false,
  };
  room.pvpDuels.set(duelId, duel);

  for (const p of [challenger, target]) {
    clearPlayerDuelCombatState(p);
    p.pvpDuelId = duelId;
    p.inPvp = true;
    p.pvpHealUses = 0;
    p.pvpCountdownUntil = countdownEndsAt;
    room.syncPlayerCombatStats(p, { fullHeal: true });
    room.sendStatsSync(p, "pvp_start");
    sendRageResetSync(room, p, now);
    room.sendInventorySync(p, "pvp_start", { duelId, wagerCoins: wager });
  }

  room.send(challenger, buildPvpStatePayload(duel, challenger, target, now));
  room.send(target, buildPvpStatePayload(duel, target, challenger, now));
  room.snapshot();
  return duel;
}

export function forfeitPvp(room, player, msg = {}) {
  if (!room || !player) return false;
  const duelId = typeof msg?.duelId === "string" && msg.duelId ? msg.duelId : player.pvpDuelId;
  if (duelId && room.pvpInvites?.has(duelId)) {
    const invite = room.pvpInvites.get(duelId);
    if (invite.challengerId === player.id || invite.targetId === player.id) {
      return respondPvp(room, player, { duelId, accept: false });
    }
  }
  const activeId = player.pvpDuelId || duelId;
  const duel = activeId ? room.pvpDuels?.get(activeId) : null;
  if (!duel || duel.resolved) return false;
  if (duel.p1Id !== player.id && duel.p2Id !== player.id) return false;
  const oppId = duel.p1Id === player.id ? duel.p2Id : duel.p1Id;
  resolveDuel(room, duel, { winnerId: oppId, loserId: player.id, reason: "forfeit" });
  room.snapshot();
  return true;
}

export function onPvpPlayerDefeated(room, loser, winner) {
  if (!room || !loser?.pvpDuelId) return null;
  const duel = room.pvpDuels?.get(loser.pvpDuelId);
  if (!duel || duel.resolved) return null;
  const oppId = duel.p1Id === loser.id ? duel.p2Id : duel.p1Id;
  const winId = winner?.id === oppId ? winner.id : oppId;
  return resolveDuel(room, duel, { winnerId: winId, loserId: loser.id, reason: "ko" });
}

export function onPlayerLeavePvp(room, player, reason = "disconnect") {
  if (!room || !player) return;
  const now = room.now();

  if (room.pvpInvites?.size) {
    for (const [inviteId, invite] of [...room.pvpInvites.entries()]) {
      if (invite.challengerId !== player.id && invite.targetId !== player.id) continue;
      room.pvpInvites.delete(inviteId);
      const otherId = invite.challengerId === player.id ? invite.targetId : invite.challengerId;
      const other = room.players.get(otherId);
      if (other?.send) {
        room.send(other, {
          type: "pvp_result",
          duelId: inviteId,
          status: "cancelled",
          reason,
          message: `${player.name} đã rời khỏi trận đấu trước khi bắt đầu.`,
          wagerCoins: invite.wagerCoins,
          netCoins: 0,
          coinsAfter: Math.max(0, Math.floor(Number(other.accountCoins) || 0)),
        });
      }
    }
  }

  if (player.pvpDuelId && room.pvpDuels?.has(player.pvpDuelId)) {
    const duel = room.pvpDuels.get(player.pvpDuelId);
    if (duel && !duel.resolved) {
      const oppId = duel.p1Id === player.id ? duel.p2Id : duel.p1Id;
      resolveDuel(room, duel, { winnerId: oppId, loserId: player.id, reason });
    }
  } else if (player.pvpDuelId || player.inPvp) {
    player.pvpDuelId = null;
    player.inPvp = false;
    player.pvpCountdownUntil = 0;
    player.pvpHealUses = 0;
    room.syncPlayerCombatStats(player, { fullHeal: true });
    if (player.send) room.sendStatsSync(player, "pvp_cleanup");
  }
}

export function tickPvpDuels(room, now = room.now()) {
  if (!room) return;

  if (room.pvpInvites?.size) {
    for (const [duelId, invite] of [...room.pvpInvites.entries()]) {
      if (now < invite.expiresAt) continue;
      room.pvpInvites.delete(duelId);
      const c = room.players.get(invite.challengerId);
      const t = room.players.get(invite.targetId);
      for (const p of [c, t]) {
        if (p?.send) {
          room.send(p, {
            type: "pvp_result",
            duelId,
            status: "expired",
            reason: "invite_timeout",
            message: "Lời mời thách đấu PvP đã hết hạn.",
            wagerCoins: invite.wagerCoins,
            netCoins: 0,
            coinsAfter: Math.max(0, Math.floor(Number(p.accountCoins) || 0)),
          });
        }
      }
    }
  }

  if (!room.pvpDuels?.size) return;

  for (const duel of [...room.pvpDuels.values()]) {
    if (duel.resolved) continue;
    const p1 = room.players.get(duel.p1Id) || null;
    const p2 = room.players.get(duel.p2Id) || null;

    const p1Valid = p1 && !p1.evicted && room.roomKeyForPlayer(p1) === duel.roomKey;
    const p2Valid = p2 && !p2.evicted && room.roomKeyForPlayer(p2) === duel.roomKey;
    if (!p1Valid && !p2Valid) {
      resolveDuel(room, duel, { draw: true, reason: "both_left" });
      continue;
    }
    if (!p1Valid) {
      resolveDuel(room, duel, { winnerId: duel.p2Id, loserId: duel.p1Id, reason: "disconnect" });
      continue;
    }
    if (!p2Valid) {
      resolveDuel(room, duel, { winnerId: duel.p1Id, loserId: duel.p2Id, reason: "disconnect" });
      continue;
    }

    for (const p of [p1, p2]) {
      if (!p.send) {
        if (!duel.disconnectedAt[p.id]) duel.disconnectedAt[p.id] = now;
      } else {
        delete duel.disconnectedAt[p.id];
      }
    }
    const p1LostConn = duel.disconnectedAt[p1.id] && now - duel.disconnectedAt[p1.id] >= 3000;
    const p2LostConn = duel.disconnectedAt[p2.id] && now - duel.disconnectedAt[p2.id] >= 3000;
    if (p1LostConn && p2LostConn) {
      resolveDuel(room, duel, { draw: true, reason: "disconnect_draw" });
      continue;
    }
    if (p1LostConn) {
      resolveDuel(room, duel, { winnerId: p2.id, loserId: p1.id, reason: "disconnect" });
      continue;
    }
    if (p2LostConn) {
      resolveDuel(room, duel, { winnerId: p1.id, loserId: p2.id, reason: "disconnect" });
      continue;
    }

    let forceBroadcast = false;
    if (duel.phase === "countdown" && now >= duel.countdownEndsAt) {
      duel.phase = "active";
      p1.pvpCountdownUntil = 0;
      p2.pvpCountdownUntil = 0;
      forceBroadcast = true;
    }

    if (duel.phase === "countdown") {
      const sec = Math.ceil(Math.max(0, duel.countdownEndsAt - now) / 1000);
      if (sec !== duel.lastCountdownSec) {
        duel.lastCountdownSec = sec;
        forceBroadcast = true;
      }
    }

    if (duel.phase === "active") {
      for (const [p, opp] of [
        [p1, p2],
        [p2, p1],
      ]) {
        const dist = Math.hypot((p.x || 0) - duel.centerX, (p.z || 0) - duel.centerZ);
        if (dist > duel.radius) {
          if (!duel.outsideSince[p.id]) {
            duel.outsideSince[p.id] = now;
            forceBroadcast = true;
          } else if (now - duel.outsideSince[p.id] >= PVP_RULES.ringOutGraceMs) {
            resolveDuel(room, duel, { winnerId: opp.id, loserId: p.id, reason: "ring_out" });
            break;
          }
        } else if (duel.outsideSince[p.id]) {
          delete duel.outsideSince[p.id];
          forceBroadcast = true;
        }
      }
      if (duel.resolved) continue;

      if (now >= duel.matchEndsAt) {
        const ratio1 = (Number(p1.hp) || 0) / Math.max(1, Number(p1.maxHp) || 1);
        const ratio2 = (Number(p2.hp) || 0) / Math.max(1, Number(p2.maxHp) || 1);
        if (Math.abs(ratio1 - ratio2) > 0.0001) {
          const winner = ratio1 > ratio2 ? p1 : p2;
          const loser = winner === p1 ? p2 : p1;
          resolveDuel(room, duel, {
            winnerId: winner.id,
            loserId: loser.id,
            reason: "timeout_hp",
          });
        } else {
          resolveDuel(room, duel, { draw: true, reason: "timeout_draw" });
        }
        continue;
      }
    }

    if (forceBroadcast || now - (duel.lastStateSentAt || 0) >= 300) {
      duel.lastStateSentAt = now;
      if (p1.send) room.send(p1, buildPvpStatePayload(duel, p1, p2, now));
      if (p2.send) room.send(p2, buildPvpStatePayload(duel, p2, p1, now));
    }
  }
}
