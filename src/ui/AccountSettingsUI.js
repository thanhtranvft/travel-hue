import {
  AVATAR_CATALOG,
  cleanAvatarId,
  cleanPlayerName,
} from "../core/network/protocol.js";
import {
  loadStoredAccount,
  rotateCharacterRestoreCode,
} from "../core/network/accountClient.js";
import { getLevelTitle } from "../core/progression/progressionCatalog.js";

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
  showSwitchCharacter = true,
  showSkillsButton = false,
} = {}) {
  const safeName = cleanPlayerName(account?.name || name) || "Khách Huế";
  const safeAvatarId = cleanAvatarId(account?.selectedAvatar || avatarId);
  const avatarLabel =
    AVATAR_CATALOG.find((item) => item.id === safeAvatarId)?.label || "Chibi Huế";
  const activeChar = Array.isArray(account?.characters)
    ? account.characters.find((c) => c && cleanAvatarId(c.avatarId) === safeAvatarId) || null
    : null;
  const level = Math.max(1, Math.floor(Number(activeChar?.level ?? account?.level) || 1));
  const exp = Math.max(0, Math.floor(Number(activeChar?.exp ?? account?.exp) || 0));
  const nextExp = Math.max(1, Math.floor(Number(activeChar?.nextLevelExp ?? account?.nextLevelExp) || 100));
  const coins = Math.max(0, Math.floor(Number(activeChar?.coins ?? account?.coins) || 0));
  const rankTitle = activeChar?.title || account?.title || getLevelTitle(level);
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
      <div class="settings-char-rank">${escapeHtml(rankTitle)}</div>
      <div class="settings-char-level" id="settings-char-level">Lv.${level} · ${exp}/${nextExp} EXP · ${coins} Xu</div>
      <div class="settings-exp-track" aria-hidden="true"><i style="width:${expPct}%"></i></div>
      <p class="settings-note">Tiến trình nhân vật tự động lưu lên máy chủ định kỳ mỗi ${escapeHtml(formatIntervalLabel(saveIntervalSeconds))} khi kết nối Online.</p>
      ${
        showSkillsButton
          ? `<button type="button" id="settings-skills-btn" class="settings-btn is-skills">✨ Kỹ năng &amp; Nâng cấp</button>`
          : ""
      }
      ${
        showSwitchCharacter
          ? `<button type="button" id="settings-switch-character-btn" class="settings-btn is-switch">Đổi / Khôi phục nhân vật</button>`
          : ""
      }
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

export function renderAudioSettingsCard({
  musicEnabled = true,
  volumePercent = 45,
  tracks = [],
  activeTrackId = "",
  soundLocationText = "Giai điệu bên sông Hương",
} = {}) {
  const safeVol = Math.max(0, Math.min(100, Math.round(Number(volumePercent) || 0)));
  const options = tracks
    .map((track) => {
      const id = String(track?.id || "");
      const title = String(track?.title || id);
      return `<option value="${escapeHtml(id)}"${id === activeTrackId ? " selected" : ""}>${escapeHtml(title)}</option>`;
    })
    .join("");

  return `
    <div class="settings-section-head">
      <span class="settings-section-label">Âm thanh &amp; Nhạc nền</span>
      <button type="button" id="settings-audio-toggle" class="settings-audio-toggle" aria-pressed="${String(Boolean(musicEnabled))}">${musicEnabled ? "♫ Nhạc nền: Bật" : "♪̸ Nhạc nền: Tắt"}</button>
    </div>
    <label class="settings-audio-field">
      <span>Chọn nhạc nền Huế</span>
      <select id="music-track" aria-label="Chọn nhạc nền Huế" ${tracks.length === 0 ? "disabled" : ""}>${options}</select>
    </label>
    <label class="settings-audio-field">
      <span class="settings-audio-field-head">
        <span>Âm lượng game</span>
        <span id="settings-volume-pct">${safeVol}%</span>
      </span>
      <input id="audio-volume" type="range" min="0" max="100" value="${safeVol}" aria-label="Âm lượng game">
    </label>
    <span id="sound-location" class="settings-sound-location">${escapeHtml(soundLocationText)}</span>
    <span id="audio-status" role="status"></span>
  `;
}

export function initializeAccountSettingsUI({
  audio = null,
  accountApi = {},
  getState = () => ({}),
  onAccountUpdate = () => {},
  onSwitchCharacter = null,
  onOpenSkills = null,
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
  toggleBtn.title = "Cài đặt nhân vật, âm thanh & mã khôi phục";
  toggleBtn.setAttribute(
    "aria-label",
    "Mở cài đặt nhân vật, âm thanh và mã khôi phục",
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
        <h2 id="game-settings-title">Cài đặt</h2>
        <button type="button" class="settings-close" id="settings-close-btn" aria-label="Đóng cài đặt">✕</button>
      </div>
      <div id="settings-audio-section" class="settings-card"></div>
      <div id="settings-account-body"></div>
    </div>
  `;
  document.body.append(modal);

  const audioSectionEl = modal.querySelector("#settings-audio-section");
  const bodyEl = modal.querySelector("#settings-account-body");
  const closeBtn = modal.querySelector("#settings-close-btn");

  const initialVolPct = Number.isFinite(audio?.masterVolume)
    ? Math.round(audio.masterVolume * 100)
    : 45;

  if (audio) {
    try {
      const savedTrack = localStorage.getItem("hue-music-track");
      if (savedTrack) audio.setTrack(savedTrack);
    } catch {}
    audioSectionEl.innerHTML = renderAudioSettingsCard({
      musicEnabled: Boolean(audio.musicEnabled),
      volumePercent: initialVolPct,
      tracks: audio.tracks || [],
      activeTrackId: audio.track?.id || "",
    });
  } else {
    audioSectionEl.hidden = true;
  }

  const audioToggleBtn = audioSectionEl.querySelector("#settings-audio-toggle");
  const tracksSelect = audioSectionEl.querySelector("#music-track");
  const volumeInput = audioSectionEl.querySelector("#audio-volume");
  const volumePctEl = audioSectionEl.querySelector("#settings-volume-pct");
  const audioStatusEl = audioSectionEl.querySelector("#audio-status");

  const syncAudioControls = () => {
    if (!audio || !audioToggleBtn) return;
    const on = Boolean(audio.musicEnabled);
    audioToggleBtn.setAttribute("aria-pressed", String(on));
    audioToggleBtn.textContent = on ? "♫ Nhạc nền: Bật" : "♪̸ Nhạc nền: Tắt";
    if (tracksSelect && audio.track?.id && tracksSelect.value !== audio.track.id) {
      tracksSelect.value = audio.track.id;
    }
    if (volumeInput && Number.isFinite(audio.masterVolume)) {
      const pct = Math.round(audio.masterVolume * 100);
      if (Number(volumeInput.value) !== pct) volumeInput.value = String(pct);
      if (volumePctEl) volumePctEl.textContent = `${pct}%`;
    }
  };

  if (audio) {
    tracksSelect?.addEventListener("change", () => {
      audio.setTrack(tracksSelect.value);
      try {
        localStorage.setItem("hue-music-track", tracksSelect.value);
      } catch {}
    });

    audioToggleBtn?.addEventListener("click", async () => {
      audioToggleBtn.disabled = true;
      const nextMusicEnabled = !audio.musicEnabled;
      try {
        if (audio.enabled && audio.ctx?.state !== "running") {
          await audio.setEnabled(true);
        }
        audio.setMusicEnabled(nextMusicEnabled);
        if (audioStatusEl) audioStatusEl.textContent = "";
      } catch {
        if (audioStatusEl) {
          audioStatusEl.textContent =
            "Chưa phát được nhạc nền. Hãy chạm vào nút Nhạc nền để thử lại.";
        }
      } finally {
        audioToggleBtn.disabled = false;
        syncAudioControls();
      }
    });

    volumeInput?.addEventListener("input", () => {
      const pct = Math.max(0, Math.min(100, Number(volumeInput.value) || 0));
      if (volumePctEl) volumePctEl.textContent = `${Math.round(pct)}%`;
      audio.setVolume(pct / 100);
      if (audio.enabled && audio.ctx?.state !== "running") {
        void audio.tryUnlock();
      }
    });

    const prevStateChange = audio.onStateChange;
    audio.onStateChange = () => {
      prevStateChange?.();
      syncAudioControls();
    };
    audio.onStatus = (text) => {
      if (audioStatusEl) audioStatusEl.textContent = text;
    };
    syncAudioControls();
  }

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
      showSwitchCharacter: typeof onSwitchCharacter === "function",
      showSkillsButton: typeof onOpenSkills === "function",
    });

    const toggleCodeBtn = bodyEl.querySelector("#settings-toggle-code-btn");
    const copyCodeBtn = bodyEl.querySelector("#settings-copy-code-btn");
    const rotateCodeBtn = bodyEl.querySelector("#settings-rotate-code-btn");
    const switchCharBtn = bodyEl.querySelector("#settings-switch-character-btn");
    const skillsBtn = bodyEl.querySelector("#settings-skills-btn");
    if (rotateCodeBtn) rotateCodeBtn.disabled = busy || !current.sessionToken;

    skillsBtn?.addEventListener("click", () => {
      close();
      void onOpenSkills?.();
    });

    switchCharBtn?.addEventListener("click", () => {
      close();
      void onSwitchCharacter?.();
    });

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
    syncAudioControls();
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
      syncAudioControls();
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
