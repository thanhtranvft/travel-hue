import { PVP_WAGER_OPTIONS } from "../core/progression/statsCatalog.js";

function formatDurationMs(ms) {
  const safe = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const REASON_LABELS = Object.freeze({
  ko: "Hạ gục đối thủ",
  forfeit: "Đầu hàng",
  ring_out: "Ra khỏi sàn đấu quá 5 giây",
  timeout_hp: "Hết giờ · So tỉ lệ máu",
  timeout_draw: "Hết giờ · Hòa tỉ lệ máu",
  disconnect: "Đối phương rời trận",
  disconnect_draw: "Cả hai mất kết nối",
  region_leave: "Rời khỏi khu vực",
  evict: "Đăng nhập nơi khác",
  both_left: "Rời khỏi sàn đấu",
});

export class PvpUI {
  constructor({
    onChallengeSubmit,
    onRespondInvite,
    onForfeit,
    onModalOpen,
  } = {}) {
    this.onChallengeSubmit = onChallengeSubmit;
    this.onRespondInvite = onRespondInvite;
    this.onForfeit = onForfeit;
    this.onModalOpen = onModalOpen;

    this.selectedWager = 0;
    this.activeCandidate = null;
    this.activeInvite = null;
    this.lastCoins = 0;
    this.lastIsGuest = true;
    this._resultHideTimer = null;

    this._buildDom();
  }

  _buildDom() {
    if (typeof document === "undefined") return;
    const app = document.getElementById("app") || document.body;
    const hudTopCenter = document.getElementById("hud-top-center");
    const toastHost = document.getElementById("toast-host") || app;

    this.promptBtn = document.createElement("button");
    this.promptBtn.id = "pvp-nearby-prompt";
    this.promptBtn.type = "button";
    this.promptBtn.hidden = true;
    this.promptBtn.addEventListener("click", () => {
      if (this.activeCandidate) {
        this.openChallengeModal(this.activeCandidate, this.lastCoins, this.lastIsGuest);
      }
    });
    app.append(this.promptBtn);

    this.duelHud = document.createElement("section");
    this.duelHud.id = "pvp-duel-hud";
    this.duelHud.className = "pvp-duel-hud";
    this.duelHud.hidden = true;
    this.duelHud.setAttribute("aria-label", "Trạng thái đấu PvP");

    const metaRow = document.createElement("div");
    metaRow.className = "pvp-duel-meta";
    this.duelMetaLeft = document.createElement("span");
    this.duelMetaLeft.className = "pvp-duel-meta-left";
    this.duelTimerEl = document.createElement("span");
    this.duelTimerEl.className = "pvp-duel-timer";
    metaRow.append(this.duelMetaLeft, this.duelTimerEl);

    const fightersRow = document.createElement("div");
    fightersRow.className = "pvp-duel-fighters";

    const meCol = document.createElement("div");
    meCol.className = "pvp-fighter is-me";
    const meHead = document.createElement("div");
    meHead.className = "pvp-fighter-head";
    this.meNameEl = document.createElement("span");
    this.meNameEl.className = "pvp-fighter-name";
    this.meLvEl = document.createElement("span");
    this.meLvEl.className = "pvp-fighter-lv";
    meHead.append(this.meNameEl, this.meLvEl);
    const meTrack = document.createElement("div");
    meTrack.className = "pvp-hp-track";
    this.meHpFill = document.createElement("div");
    this.meHpFill.className = "pvp-hp-fill";
    this.meHpText = document.createElement("span");
    this.meHpText.className = "pvp-hp-text";
    meTrack.append(this.meHpFill, this.meHpText);
    meCol.append(meHead, meTrack);

    const vsEl = document.createElement("span");
    vsEl.className = "pvp-vs-sep";
    vsEl.textContent = "VS";

    const oppCol = document.createElement("div");
    oppCol.className = "pvp-fighter is-opp";
    const oppHead = document.createElement("div");
    oppHead.className = "pvp-fighter-head";
    this.oppNameEl = document.createElement("span");
    this.oppNameEl.className = "pvp-fighter-name";
    this.oppLvEl = document.createElement("span");
    this.oppLvEl.className = "pvp-fighter-lv";
    oppHead.append(this.oppNameEl, this.oppLvEl);
    const oppTrack = document.createElement("div");
    oppTrack.className = "pvp-hp-track";
    this.oppHpFill = document.createElement("div");
    this.oppHpFill.className = "pvp-hp-fill";
    this.oppHpText = document.createElement("span");
    this.oppHpText.className = "pvp-hp-text";
    oppTrack.append(this.oppHpFill, this.oppHpText);
    oppCol.append(oppHead, oppTrack);

    fightersRow.append(meCol, vsEl, oppCol);

    const footRow = document.createElement("div");
    footRow.className = "pvp-duel-foot";
    this.duelSubEl = document.createElement("span");
    this.duelSubEl.className = "pvp-duel-sub";
    this.forfeitBtn = document.createElement("button");
    this.forfeitBtn.type = "button";
    this.forfeitBtn.className = "pvp-forfeit-btn";
    this.forfeitBtn.textContent = "Đầu hàng";
    this.forfeitBtn.addEventListener("click", () => {
      this.onForfeit?.();
    });
    footRow.append(this.duelSubEl, this.forfeitBtn);

    this.duelCountdownEl = document.createElement("div");
    this.duelCountdownEl.className = "pvp-countdown-banner";
    this.duelCountdownEl.hidden = true;

    this.duelAlertEl = document.createElement("div");
    this.duelAlertEl.className = "pvp-duel-alert";
    this.duelAlertEl.hidden = true;

    this.duelHud.append(metaRow, fightersRow, footRow, this.duelCountdownEl, this.duelAlertEl);
    if (hudTopCenter) hudTopCenter.prepend(this.duelHud);
    else app.append(this.duelHud);

    this.inviteToast = document.createElement("aside");
    this.inviteToast.id = "pvp-invite-toast";
    this.inviteToast.hidden = true;
    this.inviteToast.setAttribute("role", "status");
    this.inviteTitleEl = document.createElement("h3");
    this.inviteTitleEl.className = "pvp-toast-title";
    this.inviteMetaEl = document.createElement("div");
    this.inviteMetaEl.className = "pvp-toast-meta";
    const invTrack = document.createElement("div");
    invTrack.className = "pvp-invite-track";
    this.inviteFillEl = document.createElement("div");
    this.inviteFillEl.className = "pvp-invite-fill";
    invTrack.append(this.inviteFillEl);
    const invActions = document.createElement("div");
    invActions.className = "pvp-toast-actions";
    this.inviteDeclineBtn = document.createElement("button");
    this.inviteDeclineBtn.type = "button";
    this.inviteDeclineBtn.className = "pvp-btn pvp-btn-danger";
    this.inviteDeclineBtn.textContent = "Từ chối";
    this.inviteDeclineBtn.addEventListener("click", () => {
      if (this.activeInvite) this.onRespondInvite?.(this.activeInvite.duelId, false);
    });
    this.inviteAcceptBtn = document.createElement("button");
    this.inviteAcceptBtn.type = "button";
    this.inviteAcceptBtn.className = "pvp-btn pvp-btn-primary";
    this.inviteAcceptBtn.textContent = "Chấp nhận";
    this.inviteAcceptBtn.addEventListener("click", () => {
      if (this.activeInvite) this.onRespondInvite?.(this.activeInvite.duelId, true);
    });
    invActions.append(this.inviteDeclineBtn, this.inviteAcceptBtn);
    this.inviteToast.append(this.inviteTitleEl, this.inviteMetaEl, invTrack, invActions);

    this.resultToast = document.createElement("aside");
    this.resultToast.id = "pvp-result-toast";
    this.resultToast.hidden = true;
    this.resultToast.setAttribute("role", "status");
    this.resultTitleEl = document.createElement("h3");
    this.resultTitleEl.className = "pvp-toast-title";
    this.resultMetaEl = document.createElement("div");
    this.resultMetaEl.className = "pvp-toast-meta";
    const resActions = document.createElement("div");
    resActions.className = "pvp-toast-actions";
    resActions.style.marginTop = "8px";
    const resCloseBtn = document.createElement("button");
    resCloseBtn.type = "button";
    resCloseBtn.className = "pvp-btn";
    resCloseBtn.textContent = "Đóng";
    resCloseBtn.addEventListener("click", () => this.hideResult());
    resActions.append(resCloseBtn);
    this.resultToast.append(this.resultTitleEl, this.resultMetaEl, resActions);

    toastHost.append(this.inviteToast, this.resultToast);

    this.modal = document.createElement("div");
    this.modal.id = "pvp-challenge-modal";
    this.modal.hidden = true;
    this.modal.setAttribute("role", "dialog");
    this.modal.setAttribute("aria-modal", "true");
    this.modal.setAttribute("aria-labelledby", "pvp-modal-title");
    this.modal.addEventListener("click", (e) => {
      if (e.target === this.modal) this.closeChallengeModal();
    });

    const card = document.createElement("div");
    card.className = "pvp-modal-card";
    const mHead = document.createElement("div");
    mHead.className = "pvp-modal-head";
    const mTitle = document.createElement("h2");
    mTitle.id = "pvp-modal-title";
    mTitle.textContent = "Thách đấu PvP 1v1";
    const mClose = document.createElement("button");
    mClose.type = "button";
    mClose.className = "pvp-modal-close";
    mClose.setAttribute("aria-label", "Đóng");
    mClose.textContent = "✕";
    mClose.addEventListener("click", () => this.closeChallengeModal());
    mHead.append(mTitle, mClose);

    this.modalOppEl = document.createElement("div");
    this.modalOppEl.className = "pvp-modal-opp";

    const balNote = document.createElement("div");
    balNote.className = "pvp-balance-note";
    balNote.textContent =
      "Chỉ số được tự động cân bằng quanh Lv.20 trong trận PvP (tối đa +8% từ cấp, đồ & thiên phú). Thắng bại phụ thuộc vào né đòn [Shift], giữ khoảng cách và phối hợp kỹ năng.";

    const wagerHead = document.createElement("div");
    wagerHead.className = "pvp-wager-label";
    const wLabel = document.createElement("span");
    wLabel.textContent = "Chọn mức cược Xu Di Sản";
    this.modalCoinsEl = document.createElement("strong");
    wagerHead.append(wLabel, this.modalCoinsEl);

    this.wagerButtons = [];
    const wGrid = document.createElement("div");
    wGrid.className = "pvp-wager-grid";
    for (const tier of PVP_WAGER_OPTIONS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pvp-wager-btn";
      btn.dataset.wager = String(tier);
      btn.textContent = tier === 0 ? "0 Xu · Giao hữu" : `${tier} Xu`;
      btn.addEventListener("click", () => {
        this.selectedWager = tier;
        this._syncModalWagerButtons();
      });
      wGrid.append(btn);
      this.wagerButtons.push(btn);
    }

    this.modalErrorEl = document.createElement("p");
    this.modalErrorEl.className = "pvp-modal-error";
    this.modalErrorEl.hidden = true;

    const mActions = document.createElement("div");
    mActions.className = "pvp-modal-actions";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "pvp-btn";
    cancelBtn.textContent = "Hủy";
    cancelBtn.addEventListener("click", () => this.closeChallengeModal());
    this.submitBtn = document.createElement("button");
    this.submitBtn.type = "button";
    this.submitBtn.className = "pvp-btn pvp-btn-primary";
    this.submitBtn.textContent = "Gửi lời mời";
    this.submitBtn.addEventListener("click", () => {
      if (!this.activeCandidate) return;
      const candidate = this.activeCandidate;
      const wager = this.selectedWager;
      this.closeChallengeModal();
      this.onChallengeSubmit?.(candidate.id, wager);
    });
    mActions.append(cancelBtn, this.submitBtn);

    card.append(mHead, this.modalOppEl, balNote, wagerHead, wGrid, this.modalErrorEl, mActions);
    this.modal.append(card);
    app.append(this.modal);
  }

  setCoinsState(coins = 0, isGuest = true) {
    this.lastCoins = Math.max(0, Math.floor(Number(coins) || 0));
    this.lastIsGuest = Boolean(isGuest);
    if (this.modal && !this.modal.hidden) {
      this._syncModalWagerButtons();
    }
  }

  setNearbyCandidate(candidate) {
    this.activeCandidate = candidate || null;
    if (!this.promptBtn) return;
    if (!candidate) {
      this.promptBtn.hidden = true;
      return;
    }
    const lvLabel = candidate.level ? `Lv.${candidate.level}` : "";
    this.promptBtn.textContent = `⚔ Thách đấu PvP · ${candidate.name}${lvLabel ? ` (${lvLabel})` : ""} [G]`;
    this.promptBtn.hidden = false;
  }

  isModalOpen() {
    return Boolean(this.modal && !this.modal.hidden);
  }

  openChallengeModal(candidate, coins = this.lastCoins, isGuest = this.lastIsGuest) {
    if (!this.modal || !candidate) return;
    this.activeCandidate = candidate;
    this.lastCoins = Math.max(0, Math.floor(Number(coins) || 0));
    this.lastIsGuest = Boolean(isGuest);
    if (this.lastIsGuest || this.lastCoins < this.selectedWager) {
      this.selectedWager = 0;
    }
    this.modalOppEl.textContent = `Đối thủ: ${candidate.name}${candidate.level ? ` · Lv.${candidate.level}` : ""} (cách ${Math.max(1, Math.round(candidate.dist || 0))}m)`;
    this._syncModalWagerButtons();
    this.modal.hidden = false;
    this.onModalOpen?.();
  }

  _syncModalWagerButtons() {
    if (!this.modal) return;
    this.modalCoinsEl.textContent = this.lastIsGuest
      ? "Chế độ Khách (chỉ Giao hữu)"
      : `Số dư: ${this.lastCoins} Xu`;
    let errorMsg = "";
    if (this.lastIsGuest) {
      errorMsg = "Tài khoản khách chỉ đấu Giao hữu 0 Xu. Đăng nhập để đặt cược Xu Di Sản.";
      this.selectedWager = 0;
    }
    for (const btn of this.wagerButtons) {
      const wager = Number(btn.dataset.wager) || 0;
      const disabled = wager > 0 && (this.lastIsGuest || this.lastCoins < wager);
      btn.disabled = disabled;
      btn.setAttribute("aria-pressed", String(this.selectedWager === wager));
    }
    if (!errorMsg && this.selectedWager > 0 && this.lastCoins < this.selectedWager) {
      errorMsg = `Bạn cần thêm ${this.selectedWager - this.lastCoins} Xu để chọn mức cược này.`;
    }
    this.modalErrorEl.textContent = errorMsg;
    this.modalErrorEl.hidden = !errorMsg;
    this.submitBtn.disabled = !this.activeCandidate || (this.selectedWager > 0 && (this.lastIsGuest || this.lastCoins < this.selectedWager));
  }

  closeChallengeModal() {
    if (this.modal) this.modal.hidden = true;
  }

  showInvite(invite, canAfford = true) {
    this.activeInvite = invite || null;
    if (!this.inviteToast || !invite) return;
    const wagerText =
      invite.wagerCoins > 0 ? `Cược ${invite.wagerCoins} Xu Di Sản` : "Giao hữu 0 Xu";
    this.inviteTitleEl.textContent = `⚔ Lời mời đấu PvP từ ${invite.challengerName}`;
    this.inviteMetaEl.textContent = `Lv.${invite.challengerLevel || 1} · ${wagerText} · Chỉ số cân bằng`;
    this.inviteAcceptBtn.disabled = !canAfford;
    this.inviteAcceptBtn.textContent = canAfford ? "Chấp nhận" : "Không đủ Xu";
    this.inviteFillEl.style.width = "100%";
    this.inviteToast.hidden = false;
  }

  updateInviteProgress(remainingMs, totalMs = 15000) {
    if (!this.inviteFillEl || !this.activeInvite) return;
    const pct = Math.max(0, Math.min(100, (remainingMs / Math.max(1000, totalMs)) * 100));
    this.inviteFillEl.style.width = `${pct.toFixed(1)}%`;
  }

  hideInvite() {
    this.activeInvite = null;
    if (this.inviteToast) this.inviteToast.hidden = true;
  }

  renderDuelState(state) {
    if (!this.duelHud || !state) return;
    if (state.phase === "pending_sent") {
      this.duelMetaLeft.textContent = "Đang chờ đối thủ trả lời…";
      this.duelTimerEl.textContent = state.wagerCoins > 0 ? `${state.wagerCoins} Xu` : "Giao hữu";
      this.meNameEl.textContent = "Lời mời đã gửi";
      this.meLvEl.textContent = "";
      this.meHpFill.style.width = "100%";
      this.meHpText.textContent = "Đang chờ";
      this.oppNameEl.textContent = state.opponent?.name || "Đối thủ";
      this.oppLvEl.textContent = state.opponent?.level ? `Lv.${state.opponent.level}` : "";
      this.oppHpFill.style.width = "100%";
      this.oppHpText.textContent = "Chờ xác nhận";
      this.duelSubEl.textContent = "Chỉ số cân bằng · Tối đa 15s";
      this.forfeitBtn.textContent = "Hủy mời";
      this.duelCountdownEl.hidden = true;
      this.duelAlertEl.hidden = true;
      this.duelHud.hidden = false;
      return;
    }

    const me = state.me || {};
    const opp = state.opponent || {};
    const wagerLabel = state.wagerCoins > 0 ? `Cược ${state.wagerCoins} Xu` : "Giao hữu";
    this.duelMetaLeft.textContent = `PvP · Chỉ số cân bằng · ${wagerLabel}`;
    this.duelTimerEl.textContent =
      state.phase === "countdown" ? "01:30" : formatDurationMs(state.remainingMs);

    const meMax = Math.max(1, Number(me.maxHp) || 100);
    const meHp = Math.max(0, Math.min(meMax, Number(me.hp) || 0));
    this.meNameEl.textContent = me.name || "Bạn";
    this.meLvEl.textContent = `Lv.${me.level || 1}`;
    this.meHpFill.style.width = `${Math.round((meHp / meMax) * 100)}%`;
    this.meHpText.textContent = `${meHp}/${meMax}`;

    const oppMax = Math.max(1, Number(opp.maxHp) || 100);
    const oppHp = Math.max(0, Math.min(oppMax, Number(opp.hp) || 0));
    this.oppNameEl.textContent = opp.name || "Đối thủ";
    this.oppLvEl.textContent = `Lv.${opp.level || 1}`;
    this.oppHpFill.style.width = `${Math.round((oppHp / oppMax) * 100)}%`;
    this.oppHpText.textContent = `${oppHp}/${oppMax}`;

    this.duelSubEl.textContent = `Bùa máu: ${me.pvpHealUses || 0}/${me.pvpHealMaxUses || 2} · Phạm vi 17m`;
    this.forfeitBtn.textContent = "Đầu hàng";

    if (state.phase === "countdown") {
      const sec = Math.max(1, Math.ceil((state.countdownMs || 0) / 1000));
      this.duelCountdownEl.textContent = `Chuẩn bị giao đấu… ${sec}`;
      this.duelCountdownEl.hidden = false;
    } else {
      this.duelCountdownEl.hidden = true;
    }

    if (state.phase === "active" && (state.myOutsideMs || 0) > 0) {
      const secLeft = Math.max(0.1, (state.myRingOutRemainingMs || 0) / 1000).toFixed(1);
      this.duelAlertEl.textContent = `Bạn đang ra ngoài vòng đấu! Quay lại trong ${secLeft}s`;
      this.duelAlertEl.hidden = false;
    } else {
      this.duelAlertEl.hidden = true;
    }

    this.duelHud.hidden = false;
  }

  hideDuelHud() {
    if (this.duelHud) this.duelHud.hidden = true;
  }

  showResult(result) {
    if (!this.resultToast || !result) return;
    clearTimeout(this._resultHideTimer);
    const status = result.status || "info";
    this.resultToast.dataset.status = status;

    let title = "Thông báo PvP";
    let meta = result.message || "";
    const reasonText = REASON_LABELS[result.reason] || "";
    if (status === "win") {
      title = "🏆 CHIẾN THẮNG PVP!";
      const coinMsg =
        result.wagerCoins > 0 ? `+${result.wagerCoins} Xu Di Sản (nhận ${result.escrowTotal} Xu)` : "Giao hữu";
      meta = `${reasonText ? `${reasonText} · ` : ""}${coinMsg}`;
    } else if (status === "loss") {
      title = "Thất bại PvP";
      const coinMsg = result.wagerCoins > 0 ? `-${result.wagerCoins} Xu Di Sản` : "Giao hữu";
      meta = `${reasonText ? `${reasonText} · ` : ""}${coinMsg}`;
    } else if (status === "draw") {
      title = "Trận đấu Hòa";
      const coinMsg = result.wagerCoins > 0 ? `Hoàn lại ${result.wagerCoins} Xu` : "Giao hữu";
      meta = `${reasonText ? `${reasonText} · ` : ""}${coinMsg}`;
    }

    this.resultTitleEl.textContent = title;
    this.resultMetaEl.textContent = meta;
    this.resultToast.hidden = false;
    this._resultHideTimer = setTimeout(() => this.hideResult(), 6500);
  }

  hideResult() {
    clearTimeout(this._resultHideTimer);
    if (this.resultToast) this.resultToast.hidden = true;
  }

  dispose() {
    clearTimeout(this._resultHideTimer);
    this.promptBtn?.remove();
    this.duelHud?.remove();
    this.inviteToast?.remove();
    this.resultToast?.remove();
    this.modal?.remove();
  }
}
