import test from "node:test";
import assert from "node:assert/strict";
import onlineConfig from "../src/data/online-config.json" with { type: "json" };
import { createGameServer } from "../server/index.js";
import { getProgressionSaveIntervalMs } from "../server/progression/AccountStore.js";
import { Room } from "../server/Room.js";
import { PROTOCOL_VERSION } from "../src/core/network/protocol.js";
import { resolveAccountApiBaseUrl } from "../src/core/network/endpoint.js";
import {
  createCharacterAccount,
  fetchCurrentAccount,
  formatClientRestoreCode,
  loadStoredAccount,
  normalizeClientRestoreCode,
  restoreCharacterAccount,
  rotateCharacterRestoreCode,
  updateCharacterSelection,
} from "../src/core/network/accountClient.js";
import {
  AVATAR_INTRODUCTIONS,
  formatRestoreOnlineConfirmText,
  getAvatarIntroduction,
  renderAvatarGrid,
  renderCharacterSpotlight,
  renderHudPlayerProfile,
  renderLobbyCharacterCard,
  resolveInitialLobbyStep,
} from "../src/ui/SessionUI.js";
import {
  renderAccountSettingsContent,
  renderAudioSettingsCard,
} from "../src/ui/AccountSettingsUI.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("online-config.json configures 1-2 minute progression database save interval", () => {
  assert.equal(onlineConfig.progressionEnabled, true);
  assert.ok(
    onlineConfig.progressionSaveIntervalSeconds >= 60 &&
      onlineConfig.progressionSaveIntervalSeconds <= 120,
    "progressionSaveIntervalSeconds should be between 60 and 120 seconds",
  );
  assert.equal(
    getProgressionSaveIntervalMs(onlineConfig),
    onlineConfig.progressionSaveIntervalSeconds * 1000,
  );
  assert.equal(getProgressionSaveIntervalMs({}), 90_000);
  assert.equal(getProgressionSaveIntervalMs({ progressionSaveIntervalSeconds: 5 }), 15_000);
});

test("resolveAccountApiBaseUrl and client restore code validation handle cross-origin and invalid input", () => {
  assert.equal(
    resolveAccountApiBaseUrl({
      envUrl: "wss://travel-hue.thanhtran-470.workers.dev/online",
      configPath: "/online",
      locationLike: { protocol: "https:", host: "example.pages.dev" },
    }),
    "https://travel-hue.thanhtran-470.workers.dev",
  );
  assert.equal(
    resolveAccountApiBaseUrl({
      configPath: "/online",
      locationLike: { protocol: "http:", host: "localhost:3000" },
    }),
    "http://localhost:3000",
  );
  assert.equal(resolveAccountApiBaseUrl({ locationLike: null }), "");

  assert.equal(normalizeClientRestoreCode("7k4p9-m2x8q"), "7K4P9M2X8Q");
  assert.equal(formatClientRestoreCode("7k4p9 m2x8q"), "7K4P9-M2X8Q");
  assert.equal(normalizeClientRestoreCode("0O1IL-23456"), "");
});

test("resolveInitialLobbyStep, unlocked roster, and character introductions support the 3-step home flow", () => {
  assert.equal(resolveInitialLobbyStep({ savedName: "", storedAccount: null }), "entry");
  assert.equal(
    resolveInitialLobbyStep({ savedName: "Bảo", storedAccount: null }),
    "character",
  );
  assert.equal(
    resolveInitialLobbyStep({
      savedName: "",
      storedAccount: { account: { name: "Huế" } },
    }),
    "character",
  );
  assert.equal(
    resolveInitialLobbyStep({
      savedName: "Bảo",
      storedAccount: { account: { name: "Bảo" } },
      initialStep: "map",
    }),
    "map",
  );
  assert.equal(
    resolveInitialLobbyStep({
      savedName: "Bảo",
      storedAccount: { account: { name: "Bảo" } },
      initialStep: "character",
    }),
    "character",
  );
  assert.equal(
    resolveInitialLobbyStep({
      savedName: "Bảo",
      storedAccount: { account: { name: "Bảo" } },
      forceStep1: true,
      initialStep: "map",
    }),
    "entry",
  );

  // All 8 characters are unlocked from Lv.1 by default
  const defaultGridHtml = renderAvatarGrid("scholar", { playerLevel: 1 });
  assert.doesNotMatch(defaultGridHtml, /\bdisabled\b/);
  assert.match(defaultGridHtml, /data-avatar="scholar"[^>]*aria-checked="true"/);
  assert.match(defaultGridHtml, /data-avatar="ao-dai-woman"/);
  assert.match(defaultGridHtml, /data-avatar="buffalo"/);

  // Character introductions & spotlight card cover all 8 characters
  assert.equal(Object.keys(AVATAR_INTRODUCTIONS).length, 8);
  const scholarIntro = getAvatarIntroduction("scholar");
  assert.match(scholarIntro.combatRange, /Pháp sư/);
  assert.match(scholarIntro.weapons, /Bút lông.*Quạt.*Nghiên mực/);
  const scholarSpotlightHtml = renderCharacterSpotlight({
    avatarId: "scholar",
    accountName: "Minh Huế",
    level: 1,
    exp: 0,
    nextLevelExp: 100,
    coins: 0,
  });
  assert.match(scholarSpotlightHtml, /Thầy đồ/);
  assert.match(scholarSpotlightHtml, /Bút lông · Quạt · Nghiên mực/);
  assert.match(scholarSpotlightHtml, /Thiên Bút Lạc Ấn/);
  assert.match(scholarSpotlightHtml, /Sinh lực/);

  const aoDaiSpotlightHtml = renderCharacterSpotlight({
    avatarId: "ao-dai-woman",
    accountName: "Lan",
    level: 3,
    exp: 40,
    nextLevelExp: 260,
    coins: 55,
  });
  assert.match(aoDaiSpotlightHtml, /Nữ sinh áo dài/);
  assert.match(aoDaiSpotlightHtml, /Nón lá · Lon bia · Bắn cung/);
  assert.match(aoDaiSpotlightHtml, /Cung thủ/);

  const lobbyCardHtml = renderLobbyCharacterCard({
    name: "Minh Huế",
    level: 4,
    exp: 65,
    nextLevelExp: 340,
  });
  assert.match(lobbyCardHtml, /id="switch-character-btn"/);
  assert.match(lobbyCardHtml, /Lv\.4 · .*65\/340/);
  assert.match(lobbyCardHtml, /Cài đặt/);
  assert.doesNotMatch(
    lobbyCardHtml,
    /char-restore-code-display|toggle-restore-code-btn|copy-restore-code-btn|rotate-restore-code-btn/,
  );

  const maskedSettingsHtml = renderAccountSettingsContent({
    account: {
      name: "Minh <Hue>",
      level: 4,
      exp: 65,
      nextLevelExp: 340,
      selectedAvatar: "scholar",
    },
    restoreCode: "7K4P9-M2X8Q",
    sessionToken: "tok_1234567890abcdef",
    codeRevealed: false,
    saveIntervalSeconds: 90,
    statusText: "Đã lưu <ok>",
  });
  assert.doesNotMatch(maskedSettingsHtml, /7K4P9-M2X8Q/);
  assert.match(maskedSettingsHtml, /•••••-•••••/);
  assert.match(maskedSettingsHtml, /Minh Hue/);
  assert.match(maskedSettingsHtml, /Đã lưu &lt;ok&gt;/);
  assert.match(maskedSettingsHtml, /Hiện mã/);
  assert.match(maskedSettingsHtml, /Sao chép mã/);
  assert.match(maskedSettingsHtml, /Đổi mã mới/);
  assert.match(maskedSettingsHtml, /90 giây/);

  const revealedSettingsHtml = renderAccountSettingsContent({
    account: { name: "Minh Huế", level: 4, exp: 65, nextLevelExp: 340 },
    restoreCode: "7K4P9-M2X8Q",
    sessionToken: "tok_1234567890abcdef",
    codeRevealed: true,
    saveIntervalSeconds: 90,
  });
  assert.match(revealedSettingsHtml, /7K4P9-M2X8Q/);
  assert.match(revealedSettingsHtml, /Ẩn mã/);

  const offlineSettingsHtml = renderAccountSettingsContent({
    account: { name: "Khách", level: 1, exp: 0, nextLevelExp: 100 },
    restoreCode: "",
    sessionToken: null,
  });
  assert.match(offlineSettingsHtml, /Chế độ cục bộ/);
  assert.match(offlineSettingsHtml, /id="settings-toggle-code-btn"[^>]*hidden/);
  assert.match(offlineSettingsHtml, /id="settings-rotate-code-btn"[^>]*hidden/);

  const hudBadgeHtml = renderHudPlayerProfile({
    name: "Thanh <Hue>",
    avatarId: "ao-dai-woman",
    level: 7,
    exp: 170,
    nextLevelExp: 580,
  });
  assert.match(hudBadgeHtml, /class="player-hud-badge"/);
  assert.match(hudBadgeHtml, /class="player-avatar-circle"[^>]*>.*<svg/s);
  assert.match(hudBadgeHtml, /id="current-user-level">Lv\.7<\/span>/);
  assert.match(hudBadgeHtml, /id="current-user-name">Thanh Hue<\/strong>/);
  assert.match(hudBadgeHtml, /role="progressbar"/);
  assert.match(hudBadgeHtml, /class="player-xp-fill"[^>]*style="width:29%"/);

  const zeroXpHudHtml = renderHudPlayerProfile({
    name: "Thanh",
    avatarId: "boy",
    level: 1,
    exp: 0,
    nextLevelExp: 100,
  });
  assert.match(zeroXpHudHtml, /id="current-user-level">Lv\.1<\/span>/);
  assert.match(zeroXpHudHtml, /style="width:0%"/);

  assert.match(maskedSettingsHtml, /id="settings-switch-character-btn"/);

  const audioCardHtml = renderAudioSettingsCard({
    musicEnabled: false,
    volumePercent: 62,
    tracks: [
      { id: "song-huong", title: "Chiều bên sông Hương" },
      { id: "hue-thuong", title: "Huế Thương <MP3>" },
    ],
    activeTrackId: "hue-thuong",
    soundLocationText: "☕ Quán Cà phê <Huế>",
  });
  assert.match(audioCardHtml, /id="settings-audio-toggle"[^>]*aria-pressed="false"/);
  assert.match(audioCardHtml, /id="music-track"/);
  assert.match(audioCardHtml, /value="hue-thuong" selected/);
  assert.match(audioCardHtml, /Huế Thương &lt;MP3&gt;/);
  assert.match(audioCardHtml, /id="audio-volume"[^>]*value="62"/);
  assert.match(audioCardHtml, /id="sound-location"[^>]*>☕ Quán Cà phê &lt;Huế&gt;<\/span>/);
  assert.match(audioCardHtml, /id="audio-status"/);
});

test("accountClient creates, switches avatar, restores character with 10-char code, and falls back gracefully offline", async () => {
  const storage = createMemoryStorage();
  const app = await createGameServer();
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const { port } = app.server.address();
  const apiBaseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Create character with chosen avatar
    const created = await createCharacterAccount({
      name: "Minh Huế",
      selectedAvatar: "ao-dai-woman",
      apiBaseUrl,
      storage,
    });
    assert.equal(created.ok, true);
    assert.equal(created.localOnly, false);
    assert.equal(created.account.name, "Minh Huế");
    assert.equal(created.account.selectedAvatar, "ao-dai-woman");
    assert.ok(created.restoreCode);

    const cached = loadStoredAccount(storage);
    assert.equal(cached.restoreCode, created.restoreCode);
    assert.equal(cached.sessionToken, created.sessionToken);

    // 2. Switch avatar via /api/account/character
    const updated = await updateCharacterSelection({
      sessionToken: created.sessionToken,
      selectedAvatar: "scholar",
      apiBaseUrl,
      storage,
    });
    assert.equal(updated.ok, true);
    assert.equal(updated.account.selectedAvatar, "scholar");

    // 3. Simulate another device restoring the character via 10-char restore code
    const otherDeviceStorage = createMemoryStorage();
    const restored = await restoreCharacterAccount({
      restoreCode: created.restoreCode,
      apiBaseUrl,
      storage: otherDeviceStorage,
    });
    assert.equal(restored.ok, true);
    assert.equal(restored.account.name, "Minh Huế");
    assert.equal(restored.account.selectedAvatar, "scholar");

    // 4. Old device token is now 401 unauthorized on /api/account/me
    const oldMe = await fetchCurrentAccount({
      sessionToken: created.sessionToken,
      apiBaseUrl,
      storage,
    });
    assert.equal(oldMe.ok, false);
    assert.equal(oldMe.unauthorized, true);

    // 5. New device rotates code cleanly
    const rotated = await rotateCharacterRestoreCode({
      sessionToken: restored.sessionToken,
      apiBaseUrl,
      storage: otherDeviceStorage,
    });
    assert.equal(rotated.ok, true);
    assert.notEqual(rotated.restoreCode, created.restoreCode);

    // 6. Room marks profileDirty when player joins with a new avatar on an account
    const room = new Room(
      new Map([
        [
          "quoc-hoc",
          {
            spawn: { x: 0, z: 0, heading: 0 },
            region: {
              path: [
                [0, 0],
                [0, 50],
              ],
              radius: 10,
              extensions: [],
            },
          },
        ],
      ]),
    );
    const joined = room.join(
      {
        version: PROTOCOL_VERSION,
        name: "Minh Huế",
        region: "quoc-hoc",
        avatar: "girl",
      },
      () => {},
      { accountData: { account: rotated.account, inventory: [], skills: [] } },
    );
    assert.equal(joined.player.profileDirty, true);
    assert.equal(joined.player.avatar, "girl");
  } finally {
    await app.close();
  }

  // 7. Static HTML fallback on guest creation never blocks player from entering
  const offlineStorage = createMemoryStorage();
  const staticCreated = await createCharacterAccount({
    name: "Khách Tĩnh",
    selectedAvatar: "cat",
    apiBaseUrl: "http://127.0.0.1:9",
    fetchImpl: async () =>
      new Response("<!doctype html><html></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      }),
    storage: offlineStorage,
  });
  assert.equal(staticCreated.ok, true);
  assert.equal(staticCreated.localOnly, true);
  assert.equal(staticCreated.account.name, "Khách Tĩnh");
  assert.equal(staticCreated.account.selectedAvatar, "cat");

  // 8. Client restoreCharacterAccount returns requiresConfirm cleanly without touching storage, then succeeds with force: true
  const confirmStorage = createMemoryStorage();
  const seenBodies = [];
  const confirmFetch = async (_url, init) => {
    const parsed = JSON.parse(init.body);
    seenBodies.push(parsed);
    if (!parsed.force) {
      return new Response(
        JSON.stringify({
          ok: true,
          requiresConfirm: true,
          accountOnline: true,
          message: "Nhân vật Thanh (Lv.3) đang online.",
          account: { name: "Thanh", level: 3, coins: 77, selectedAvatar: "boy" },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({
        ok: true,
        sessionToken: "tok_confirmed_1234567890",
        account: {
          id: "acc-1",
          name: "Thanh",
          level: 3,
          exp: 120,
          nextLevelExp: 260,
          coins: 77,
          selectedAvatar: "boy",
        },
        inventory: [],
        skills: [],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  const promptRes = await restoreCharacterAccount({
    restoreCode: "7K4P9-M2X8Q",
    apiBaseUrl: "http://127.0.0.1:3000",
    fetchImpl: confirmFetch,
    storage: confirmStorage,
  });
  assert.equal(promptRes.ok, false);
  assert.equal(promptRes.requiresConfirm, true);
  assert.equal(promptRes.accountOnline, true);
  assert.equal(loadStoredAccount(confirmStorage), null);

  const forcedRes = await restoreCharacterAccount({
    restoreCode: "7K4P9-M2X8Q",
    force: true,
    apiBaseUrl: "http://127.0.0.1:3000",
    fetchImpl: confirmFetch,
    storage: confirmStorage,
  });
  assert.equal(forcedRes.ok, true);
  assert.equal(forcedRes.sessionToken, "tok_confirmed_1234567890");
  assert.equal(loadStoredAccount(confirmStorage)?.account?.coins, 77);
  assert.equal(seenBodies[0].force, undefined);
  assert.equal(seenBodies[1].force, true);

  const confirmCopy = formatRestoreOnlineConfirmText({ name: "Thanh", level: 3 });
  assert.match(confirmCopy, /Thanh \(Lv\.3\).*đang online.*đăng xuất/i);
});
