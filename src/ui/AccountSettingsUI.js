import {
  AVATAR_CATALOG,
  cleanAvatarId,
  cleanPlayerName,
} from "../core/network/protocol.js";
import {
  loadStoredAccount,
  rotateCharacterRestoreCode,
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

function formatIntervalLabel(seconds) {
  const sec = Math.max(15, Math.round(Number(seconds) || 90));
  if (sec % 60 === 0) {
    return `${sec / 60} phút`;
  }
  return `${sec} giây`;
}

export function renderAccountSettingsContent({
  name = "Khách Huế",
  avatarId = "",
  account = null,
  restoreCode = "",
  sessionToken = null,
  codeRevealed = false,
  saveIntervalSeconds = 90,
  statusText = "",
} = {}) {
  const safeName = cleanPlayerName(account?.name || name) || "Khách Huế";
  const safeAvatarId = cleanAvatarId(account?.selectedAvatar || avatarId);
  const avatarLabel =
    AVATAR_CATALOG.find((item) => item.id === safeAvatarId)?.label || "Chibi Huế";
  const level = Math.max(1, Math.floor(Number(account?.level) || 1));
  const exp = Math.max(0, Math.floor(Number(account?.exp) || 0));
  const nextExp = Math.max(1, Math.floor(Number(account?.nextLevelExp) || 100));
  const expPct = Math.min(100, Math.round((exp / nextExp) * 100));
  const hasCode = Boolean(restoreCode);
  const hasToken = Boolean(sessionToken);

  let codeDisplay = "Chế độ cục bộ · Chưa có mã đám mây";
  let codeMuted = true;
  if (hasCode) {
    codeDisplay = codeRevealed ? restoreCode : "•••••-•••••";
    codeMuted = false;
  } else if (hasToken) {
    codeDisplay = "Đã kết nối máy chủ · Chưa lưu mã trên máy này";
    codeMuted = true;
  }

  return `
    <div class="settings-card">
      <span class="settings-section-label">Hồ sơ nhân vật</span>
      <div class="settings-char-head">
        <strong class="settings-char-name" id="settings-char-name">${escapeHtml(safeName)}</strong>
        <span class="settings-char-avatar" id="settings-char-avatar">${escapeHtml(avatarLabel)}</span>
      </div>
      <div class="settings-char-level" id="settings-char-level">Lv.${level} · ${exp}/${nextExp} EXP</div>
      <div class="settings-exp-track" aria-hidden="true"><i style="width:${expPct}%"></i></div>
      <p class="settings-note">Tiến trình nhân vật tự động lưu lên máy chủ định kỳ mỗi ${escapeHtml(formatIntervalLabel(saveIntervalSeconds))} khi kết nối Online.</p>
    </div>

    <div class="settings-card">
      <span class="settings-section-label">Mã khôi phục nhân vật (10 ký tự)</span>
      <div class="settings-code-box">
        <code class="settings-code-value${codeMuted ? " is-muted" : ""}" id="settings-restore-code-display">${escapeHtml(codeDisplay)}</code>
      </div>
      <div class="settings-code-actions">
        <button type="button" id="settings-toggle-code-btn" class="settings-btn" ${hasCode ? "" : "hidden"}>${codeRevealed ? "Ẩn mã" : "Hiện mã"}</button>
        <button type="button" id="settings-copy-code-btn" class="settings-btn is-primary" ${hasCode ? "" : "hidden"}>Sao chép mã</button>
        <button type="button" id="settings-rotate-code-btn" class="settings-btn" ${hasToken ? "" : "hidden"}>${hasCode ? "Đổi mã mới" : "Tạo mã mới"}</button>
      </div>
      <p class="settings-note">Giữ bí mật mã này và dùng ở màn hình đăng nhập khi chuyển thiết bị hoặc đăng nhập lại.</p>
      <p class="settings-status" id="settings-restore-status" role="status">${escapeHtml(statusText)}</p>
    </div>
  `;
}

export function initializeAccountSettingsUI({
  accountApi = {},
  getState = () => ({}),
  onAccountUpdate = () => {},
  saveIntervalSeconds = 90,
} = {}) {
  const utilityButtons = document.querySelector(".utility-buttons");
  if (!utilityButtons) return null;

  const rotateFn =
    accountApi.rotateCharacterRestoreCode || rotateCharacterRestoreCode;
  const loadStoredFn = accountApi.loadStoredAccount || loadStoredAccount;

  document.querySelector("#game-settings-toggle")?.remove();
  document.querySelector("#game-settings-modal")?.remove();

  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.id = "game-settings-toggle";
  toggleBtn.textContent = "⚙";
  toggleBtn.title = "Cài đặt nhân vật & mã khôi phục";
  toggleBtn.setAttribute(
    "aria-label",
    "Mở cài đặt nhân vật và mã khôi phục",
  );
  toggleBtn.setAttribute("aria-haspopup", "dialog");
  toggleBtn.setAttribute("aria-expanded", "false");

  const landscapeBtn = utilityButtons.querySelector("#landscape-toggle");
  if (landscapeBtn) {
    landscapeBtn.before(toggleBtn);
  } else {
    utilityButtons.append(toggleBtn);
  }

  const modal = document.createElement("section");
  modal.id = "game-settings-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "game-settings-title");
  modal.hidden = true;
  modal.innerHTML = `
    <div class="settings-dialog">
      <div class="settings-header">
        <h2 id="game-settings-title">Cài đặt nhân vật</h2>
        <button type="button" class="settings-close" id="settings-close-btn" aria-label="Đóng cài đặt">✕</button>
      </div>
      <div id="settings-modal-body"></div>
    </div>
  `;
  document.body.append(modal);

  const bodyEl = modal.querySelector("#settings-modal-body");
  const closeBtn = modal.querySelector("#settings-close-btn");

  let codeRevealed = false;
  let statusText = "";
  let busy = false;
  let snapshot = {};

  const resolveSnapshot = () => {
    const provided = getState() || {};
    const stored = loadStoredFn() || {};
    return {
      name: provided.name || snapshot.name || stored.account?.name || "Khách Huế",
      avatarId:
        provided.avatarId ||
        snapshot.avatarId ||
        stored.account?.selectedAvatar ||
        "",
      account: provided.account || snapshot.account || stored.account || null,
      sessionToken:
        provided.sessionToken ??
        snapshot.sessionToken ??
        stored.sessionToken ??
        null,
      restoreCode:
        provided.restoreCode ??
        snapshot.restoreCode ??
        stored.restoreCode ??
        "",
      onOpen: provided.onOpen || snapshot.onOpen,
    };
  };

  const render = () => {
    const current = resolveSnapshot();
    bodyEl.innerHTML = renderAccountSettingsContent({
      name: current.name,
      avatarId: current.avatarId,
      account: current.account,
      restoreCode: current.restoreCode,
      sessionToken: current.sessionToken,
      codeRevealed,
      saveIntervalSeconds,
      statusText,
    });

    const toggleCodeBtn = bodyEl.querySelector("#settings-toggle-code-btn");
    const copyCodeBtn = bodyEl.querySelector("#settings-copy-code-btn");
    const rotateCodeBtn = bodyEl.querySelector("#settings-rotate-code-btn");
    if (rotateCodeBtn) rotateCodeBtn.disabled = busy || !current.sessionToken;

    toggleCodeBtn?.addEventListener("click", () => {
      codeRevealed = !codeRevealed;
      render();
    });

    copyCodeBtn?.addEventListener("click", async () => {
      if (!current.restoreCode) return;
      try {
        await navigator.clipboard?.writeText?.(current.restoreCode);
        statusText = "Đã sao chép mã khôi phục!";
      } catch {
        codeRevealed = true;
        statusText = "Hãy sao chép trực tiếp mã đang hiển thị ở trên.";
      }
      render();
    });

    rotateCodeBtn?.addEventListener("click", async () => {
      if (busy || !current.sessionToken) return;
      busy = true;
      statusText = "Đang cấp mã khôi phục mới…";
      render();
      try {
        const res = await rotateFn({ sessionToken: current.sessionToken });
        if (!res?.ok) {
          statusText = res?.message || "Không thể đổi mã lúc này.";
          return;
        }
        snapshot = {
          ...current,
          account: res.account || current.account,
          restoreCode: res.restoreCode || "",
        };
        codeRevealed = true;
        statusText = "Đã cấp mã mới (mã cũ đã hủy). Hãy lưu lại ở nơi an toàn.";
        onAccountUpdate({
          account: res.account || current.account,
          restoreCode: res.restoreCode || "",
          sessionToken: current.sessionToken,
        });
      } finally {
        busy = false;
        render();
      }
    });
  };

  const open = () => {
    codeRevealed = false;
    statusText = "";
    const current = resolveSnapshot();
    current.onOpen?.();
    render();
    modal.hidden = false;
    toggleBtn.setAttribute("aria-expanded", "true");
    closeBtn.focus({ preventScroll: true });
  };

  const close = () => {
    if (modal.hidden) return;
    modal.hidden = true;
    codeRevealed = false;
    statusText = "";
    toggleBtn.setAttribute("aria-expanded", "false");
    toggleBtn.focus({ preventScroll: true });
  };

  const sync = (next = {}) => {
    snapshot = {
      ...snapshot,
      ...next,
    };
    if (!modal.hidden) {
      render();
    }
  };

  toggleBtn.addEventListener("click", () => {
    if (modal.hidden) open();
    else close();
  });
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
    dispose: () => {
      toggleBtn.remove();
      modal.remove();
    },
  };
}
