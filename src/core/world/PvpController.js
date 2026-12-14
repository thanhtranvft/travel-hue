import { PVP_RULES } from "../progression/statsCatalog.js";
import { cleanStance } from "../network/protocol.js";
import { PvpArenaFX } from "./PvpArenaFX.js";
import { PvpUI } from "../../ui/PvpUI.js";

const BUSY_STANCES = new Set(["cafe", "snack", "fish", "ride", "boat", "cruise"]);

export class PvpController {
  constructor(game) {
    this.game = game;
    this.state = null;
    this.invite = null;
    this.nearbyCandidate = null;
    this._localCountdownEndsAt = 0;
    this._localMatchEndsAt = 0;
    this._localOutsideSince = 0;
    this.arenaFx = new PvpArenaFX(game.scene);

    this.ui = new PvpUI({
      onChallengeSubmit: (targetId, wagerCoins) => {
        if (!this.game?.online) return;
        this.game.online.sendPvpChallenge?.(targetId, wagerCoins);
      },
      onRespondInvite: (duelId, accept) => {
        this.ui.hideInvite();
        this.invite = null;
        this.game?.online?.sendPvpRespond?.(duelId, accept);
      },
      onForfeit: () => {
        const duelId = this.state?.duelId || null;
        if (!duelId) return;
        if (this.state?.phase === "pending_sent") {
          this.game?.online?.sendPvpRespond?.(duelId, false);
        } else {
          this.game?.online?.sendPvpForfeit?.(duelId);
        }
      },
      onModalOpen: () => {
        this.game?.input?.reset?.();
      },
    });
  }

  isInDuel() {
    return Boolean(
      this.state &&
        (this.state.phase === "countdown" || this.state.phase === "active"),
    );
  }

  isCountdownActive() {
    return Boolean(
      this.state &&
        this.state.phase === "countdown" &&
        Date.now() < (this._localCountdownEndsAt || 0),
    );
  }

  isModalOpen() {
    return Boolean(this.ui?.modal && !this.ui.modal.hidden);
  }

  getOpponentTarget() {
    if (!this.state || this.state.phase !== "active") return null;
    const oppId = this.state.opponent?.id;
    if (!oppId) return null;
    const entry = this.game?.online?.avatars?.entries?.get?.(oppId);
    const target = entry?.target;
    const bike = entry?.bike;
    const x = Number.isFinite(bike?.position?.x) ? bike.position.x : target?.x;
    const y = Number.isFinite(bike?.position?.y) ? bike.position.y : target?.y;
    const z = Number.isFinite(bike?.position?.z) ? bike.position.z : target?.z;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    return {
      id: oppId,
      x,
      y: Number.isFinite(y) ? y : 0.25,
      z,
      hp: Math.max(0, Number(target?.hp ?? this.state.opponent?.hp ?? 100)),
      radius: 0.45,
      hitHeight: 0.85,
      isPvpOpponent: true,
    };
  }

  _currentCoinsInfo() {
    const acct = this.game?.session?.account || null;
    const isGuest = !acct?.id;
    const coins = Math.max(0, Math.floor(Number(acct?.coins) || 0));
    return { coins, isGuest };
  }

  onCoinsUpdated(coins) {
    const { isGuest } = this._currentCoinsInfo();
    this.ui.setCoinsState(coins ?? 0, isGuest);
  }

  onServerInvite(detail) {
    if (!detail?.duelId) return;
    const timeoutMs = Number(detail.timeoutMs) || PVP_RULES.inviteTimeoutMs;
    this.invite = {
      ...detail,
      timeoutMs,
      localExpiresAt: Date.now() + timeoutMs,
    };
    const { coins, isGuest } = this._currentCoinsInfo();
    const canAfford =
      (detail.wagerCoins || 0) <= 0 || (!isGuest && coins >= detail.wagerCoins);
    this.ui.showInvite(this.invite, canAfford);
  }

  onServerState(detail) {
    if (!detail?.duelId) return;
    const now = Date.now();
    this.invite = null;
    this.ui.hideInvite();
    this.ui.closeChallengeModal();

    this.state = { ...detail };
    if (detail.phase === "countdown") {
      this._localCountdownEndsAt = now + Math.max(0, Number(detail.countdownMs) || 0);
      this._localMatchEndsAt = this._localCountdownEndsAt + PVP_RULES.matchDurationMs;
      this.game?.autoCombat?.setEnabled?.(false);
      this.game?.autoNavigate?.stop?.("pvp");
      if (this.game?.bike?.transportMode === "bike") {
        this.game.bike.setTransportMode?.("foot");
        this.game.syncMode?.();
      }
      this.game?.combat?.state?.reset?.();
      this.game?.skills?.resetSessionBuffs?.({ keepRage: false });
      this.game?.updateHud?.();
    } else if (detail.phase === "active") {
      this._localCountdownEndsAt = 0;
      this._localMatchEndsAt = now + Math.max(0, Number(detail.remainingMs) || 0);
      this.game?.autoCombat?.setEnabled?.(false);
    }

    if ((detail.myOutsideMs || 0) > 0) {
      if (!this._localOutsideSince) {
        this._localOutsideSince = now - detail.myOutsideMs;
      }
    } else {
      this._localOutsideSince = 0;
    }

    this.ui.renderDuelState(this.state);
  }

  onServerResult(detail) {
    if (!detail) return;
    if (this.invite && (!detail.duelId || detail.duelId === this.invite.duelId)) {
      this.invite = null;
      this.ui.hideInvite();
    }
    const wasActiveDuel =
      this.state && (!detail.duelId || detail.duelId === this.state.duelId);
    if (wasActiveDuel) {
      this.state = null;
      this._localCountdownEndsAt = 0;
      this._localMatchEndsAt = 0;
      this._localOutsideSince = 0;
      this.arenaFx.clear();
      this.ui.hideDuelHud();
      if (this.game?.bike) {
        this.game.bike.combatHitUntil = 0;
      }
      if (this.game) {
        this.game.stun = 0;
      }
      this.game?.combat?.state?.cancel?.();
      this.game?.updateHud?.();
    }
    this.ui.showResult(detail);
  }

  handleKeyAction() {
    if (
      this.game?.sessionActive === false ||
      this.isInDuel() ||
      this.state?.phase === "pending_sent" ||
      this.ui.isModalOpen()
    ) {
      return false;
    }
    if (!this.nearbyCandidate) return false;
    const { coins, isGuest } = this._currentCoinsInfo();
    this.ui.openChallengeModal(this.nearbyCandidate, coins, isGuest);
    return true;
  }

  handleEscape() {
    if (this.ui.isModalOpen()) {
      this.ui.closeChallengeModal();
      return true;
    }
    return false;
  }

  _scanNearbyCandidate() {
    const g = this.game;
    if (
      !g?.online ||
      g.sessionActive === false ||
      g.isLoadingRegion ||
      (g.gameMode?.modeId || "free-roam") !== "free-roam" ||
      this.isInDuel() ||
      this.state?.phase === "pending_sent" ||
      g.combatStats?.isKoActive?.()
    ) {
      return null;
    }
    const selfStance = cleanStance(g.bike?.stance, g.bike?.motion?.speed || 0);
    if (BUSY_STANCES.has(selfStance)) return null;

    const entries = g.online.avatars?.entries;
    if (!entries) return null;
    const pos = g.bike.position;
    const region = g.world?.region?.id;
    let best = null;
    let bestDist = PVP_RULES.challengeRangeM;

    for (const [id, entry] of entries.entries()) {
      const target = entry?.target;
      if (
        !target ||
        !target.connected ||
        !target.ready ||
        target.paused ||
        target.ko ||
        target.pvpDuelId ||
        target.region !== region ||
        (target.gameMode || "free-roam") !== "free-roam"
      ) {
        continue;
      }
      const oppStance = cleanStance(target.stance, target.speed || 0);
      if (BUSY_STANCES.has(oppStance)) continue;
      const d = Math.hypot((target.x || 0) - pos.x, (target.z || 0) - pos.z);
      if (d <= bestDist) {
        bestDist = d;
        best = {
          id,
          name: target.name || "Người chơi",
          avatar: target.avatar || "boy",
          level: target.level || 1,
          dist: d,
        };
      }
    }
    return best;
  }

  update(_dt, elapsed = performance.now() * 0.001) {
    const now = Date.now();
    if (this.invite) {
      const rem = Math.max(0, (this.invite.localExpiresAt || 0) - now);
      if (rem <= 0) {
        this.invite = null;
        this.ui.hideInvite();
      } else {
        this.ui.updateInviteProgress(rem, this.invite.timeoutMs);
      }
    }

    const candidate = this._scanNearbyCandidate();
    this.nearbyCandidate = candidate;
    if (!this.ui.isModalOpen()) {
      this.ui.setNearbyCandidate(candidate);
    }

    if (this.state && (this.state.phase === "countdown" || this.state.phase === "active")) {
      this.arenaFx.update(this.state.arena, this.game?.bike?.position, elapsed);

      const liveState = { ...this.state };
      if (liveState.phase === "countdown") {
        liveState.countdownMs = Math.max(0, (this._localCountdownEndsAt || 0) - now);
        liveState.countdownSec = Math.ceil(liveState.countdownMs / 1000);
        if (liveState.countdownMs <= 0) {
          liveState.phase = "active";
          this.state.phase = "active";
        }
      }
      if (liveState.phase === "active") {
        liveState.remainingMs = Math.max(0, (this._localMatchEndsAt || 0) - now);
        if (this.state.arena && this.game?.bike?.position) {
          const d = Math.hypot(
            this.game.bike.position.x - this.state.arena.centerX,
            this.game.bike.position.z - this.state.arena.centerZ,
          );
          if (d > (this.state.arena.radius || PVP_RULES.arenaRadiusM)) {
            if (!this._localOutsideSince) this._localOutsideSince = now;
            liveState.myOutsideMs = now - this._localOutsideSince;
            liveState.myRingOutRemainingMs = Math.max(
              0,
              PVP_RULES.ringOutGraceMs - liveState.myOutsideMs,
            );
          } else {
            this._localOutsideSince = 0;
            liveState.myOutsideMs = 0;
            liveState.myRingOutRemainingMs = PVP_RULES.ringOutGraceMs;
          }
        }
      }
      if (this.game?.combatStats) {
        liveState.me = {
          ...(liveState.me || {}),
          hp: this.game.combatStats.hp,
          maxHp: this.game.combatStats.maxHp,
        };
      }
      const oppEntry = this.game?.online?.avatars?.entries?.get?.(liveState.opponent?.id);
      if (oppEntry?.target && liveState.opponent) {
        liveState.opponent = {
          ...liveState.opponent,
          hp: oppEntry.target.hp ?? liveState.opponent.hp,
          maxHp: oppEntry.target.maxHp ?? liveState.opponent.maxHp,
        };
      }
      this.ui.renderDuelState(liveState);
    } else {
      this.arenaFx.clear();
    }
  }

  reset() {
    this.state = null;
    this.invite = null;
    this.nearbyCandidate = null;
    this._localCountdownEndsAt = 0;
    this._localMatchEndsAt = 0;
    this._localOutsideSince = 0;
    this.arenaFx.clear();
    this.ui.setNearbyCandidate(null);
    this.ui.closeChallengeModal();
    this.ui.hideInvite();
    this.ui.hideDuelHud();
  }
}
