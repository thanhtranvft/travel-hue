import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  fetchCurrentAccount,
  hasHigherLocalProgress,
  loadStoredAccount,
  mergeAccountSnapshots,
  saveStoredAccount,
  syncAccountProgress,
  upgradeCharacterSkill,
  upgradeCharacterTalent,
} from "../src/core/network/accountClient.js";
import { OnlineClient } from "../src/core/network/OnlineClient.js";
import {
  getSkillDefinition,
  getSkillRankFromList,
  getSkillsForAvatar,
  getSkillUpgradeCost,
} from "../src/core/progression/skillsCatalog.js";
import { getTalentRankCoinCost } from "../src/core/progression/talentsCatalog.js";
import { getScopedSkillPanelData } from "../src/ui/SkillPanelUI.js";
import { renderSkillTreePanelHtml } from "../src/ui/SkillTreeView.js";
import { renderTalentTreePanelHtml } from "../src/ui/TalentTreeView.js";
import {
  MemoryAccountStore,
  SqliteAccountStore,
} from "../server/progression/AccountStore.js";
import { handleAccountApiRequest } from "../server/progression/accountApi.js";
import { Room } from "../server/Room.js";

function createDurableSqlAdapter(db) {
  return {
    exec(query, ...params) {
      const trimmed = query.trim();
      if (
        params.length === 0 &&
        trimmed.includes(";") &&
        !/^(SELECT|WITH|PRAGMA)\b/i.test(trimmed)
      ) {
        db.exec(trimmed);
        return {
          toArray: () => [],
          one: () => null,
          [Symbol.iterator]: () => [][Symbol.iterator](),
        };
      }
      const stmt = db.prepare(trimmed);
      if (/^(SELECT|WITH|PRAGMA)\b/i.test(trimmed)) {
        const rows = stmt.all(...params);
        return {
          toArray: () => rows,
          one: () => rows[0] || null,
          [Symbol.iterator]: () => rows[Symbol.iterator](),
        };
      }
      stmt.run(...params);
      return {
        toArray: () => [],
        one: () => null,
        [Symbol.iterator]: () => [][Symbol.iterator](),
      };
    },
  };
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

function createApiFetchBridge(store, sessionHooks = {}) {
  return async (url, init = {}) => {
    const u = new URL(url, "http://127.0.0.1:3000");
    const method = (init.method || "GET").toUpperCase();
    const headers = {};
    for (const [k, v] of Object.entries(init.headers || {})) {
      headers[k.toLowerCase()] = v;
    }
    const res = await handleAccountApiRequest({
      method,
      pathname: u.pathname,
      headers,
      readJsonBody: async () => (init.body ? JSON.parse(init.body) : {}),
      store,
      sessionHooks,
    });
    return new Response(res.body, {
      status: res.status,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  };
}

test("SkillTreeView & TalentTreeView enable upgrades offline when character has sufficient Xu and level", () => {
  const account = {
    name: "Nghệ Sĩ Huế",
    level: 12,
    selectedAvatar: "boy",
    coins: 500,
    skills: [],
    characters: [{ avatarId: "boy", level: 12, exp: 0, coins: 500, unlocked: true }],
  };
  const scoped = getScopedSkillPanelData({
    avatarId: "boy",
    account,
    skills: account.skills,
    characters: account.characters,
  });
  const active1Id = getSkillsForAvatar("boy").find((s) => s.slot === "active1").id;
  const skillHtml = renderSkillTreePanelHtml({
    scoped,
    selectedSkillId: active1Id,
    selectedTargetSlot: "slot1",
    hasToken: false,
    getSkillDefinition,
    getSkillRankFromList,
  });
  assert.ok(skillHtml.includes(`data-upgrade-skill="${active1Id}"`));
  assert.equal(
    new RegExp(`<button[^>]*data-upgrade-skill="${active1Id}"[^>]*disabled`).test(skillHtml),
    false,
    "Offline player with enough Xu & level should have enabled skill upgrade button",
  );

  const talentHtml = renderTalentTreePanelHtml({
    avatarLabel: "Cậu Bé Huế",
    characterName: account.name,
    playerLevel: 12,
    coins: 500,
    bossKills: 0,
    allocations: {},
    selectedTalentId: "might-brawn",
    avatarUnlocked: true,
  });
  assert.ok(talentHtml.includes('data-upgrade-talent="might-brawn"'));
  assert.equal(
    /<button[^>]*data-upgrade-talent="might-brawn"[^>]*disabled/.test(talentHtml),
    false,
    "Talent upgrade button must be enabled when coins >= cost",
  );

  // Verify InventoryShopUI resolveCharacterMeta includes per-character coins wiring
  const invShopCode = fs.readFileSync(
    path.join(process.cwd(), "src/ui/InventoryShopUI.js"),
    "utf8",
  );
  assert.ok(invShopCode.includes("coins: resolveActiveCoins(charMeta.avatarId)"));
  assert.ok(invShopCode.includes("coins,") && invShopCode.includes("resolveCharacterMeta"));
});

test("Offline upgradeCharacterSkill & upgradeCharacterTalent deduct coins, persist progress, and mark pendingOfflineSync", async () => {
  const storage = createMemoryStorage();
  saveStoredAccount(
    {
      sessionToken: null,
      account: {
        name: "Du Khách Huế",
        level: 12,
        exp: 40,
        coins: 500,
        selectedAvatar: "boy",
        bossKills: 0,
      },
      characters: [
        {
          avatarId: "boy",
          level: 12,
          exp: 40,
          coins: 500,
          unlocked: true,
          unlockedVia: "starter",
        },
      ],
      skills: [],
      talentsByAvatar: {},
      bossKills: 0,
      pendingOfflineSync: true,
    },
    storage,
  );

  const skillCost = getSkillUpgradeCost("boy-active1", 1);
  const skillRes = await upgradeCharacterSkill({
    skillId: "boy-active1",
    avatarId: "boy",
    characterLevel: 12,
    avatarUnlocked: true,
    sessionToken: null,
    fetchImpl: null,
    storage,
  });
  assert.equal(skillRes.ok, true);
  assert.equal(skillRes.localOnly, true);
  assert.equal(skillRes.skill.skillLevel, 2);
  assert.equal(skillRes.cost, skillCost);
  assert.equal(skillRes.account.coins, 500 - skillCost);

  const talentCost = getTalentRankCoinCost("might-brawn", 1);
  const talentRes = await upgradeCharacterTalent({
    avatarId: "boy",
    talentId: "might-brawn",
    characterLevel: 12,
    avatarUnlocked: true,
    sessionToken: null,
    fetchImpl: null,
    storage,
  });
  assert.equal(talentRes.ok, true);
  assert.equal(talentRes.localOnly, true);
  assert.equal(talentRes.nextRank, 1);
  assert.equal(talentRes.coins, 500 - skillCost - talentCost);

  const stored = loadStoredAccount(storage);
  assert.equal(stored.pendingOfflineSync, true);
  assert.equal(stored.account.level, 12);
  assert.equal(stored.account.coins, 500 - skillCost - talentCost);
  assert.equal(getSkillRankFromList(stored.skills, "boy-active1"), 2);
  assert.equal(stored.talentsByAvatar.boy["might-brawn"], 1);
});

test("Stale server DB syncs via /api/account/sync before/on skill & talent upgrades and Room applies snapshot", async () => {
  for (const kind of ["memory", "sqlite"]) {
    const db = kind === "sqlite" ? new DatabaseSync(":memory:") : null;
    try {
      const store =
        kind === "sqlite"
          ? new SqliteAccountStore(createDurableSqlAdapter(db), { pepper: "sync-test-pepper" })
          : new MemoryAccountStore();
      const guest = await store.createGuestAccount({
        name: "Huế Chiến Binh",
        selectedAvatar: "boy",
      });
      const roomSyncCalls = [];
      const fetchImpl = createApiFetchBridge(store, {
        applyAccountSyncToRoom: (accountId, synced) => {
          roomSyncCalls.push({ accountId, synced });
        },
      });
      const storage = createMemoryStorage();
      saveStoredAccount(
        {
          sessionToken: guest.sessionToken,
          restoreCode: guest.restoreCode,
          account: {
            ...guest.account,
            level: 14,
            exp: 88,
            coins: 900,
            bossKills: 20,
          },
          characters: [
            {
              avatarId: "boy",
              level: 14,
              exp: 88,
              coins: 900,
              unlocked: true,
              unlockedVia: "starter",
            },
          ],
          bossKills: 20,
          // Even if pendingOfflineSync was false, 400 from stale Lv.1 server triggers sync + retry
          pendingOfflineSync: false,
        },
        storage,
      );

      const skillUp = await upgradeCharacterSkill({
        skillId: "boy-active1",
        avatarId: "boy",
        characterLevel: 14,
        avatarUnlocked: true,
        sessionToken: guest.sessionToken,
        fetchImpl,
        apiBaseUrl: "http://127.0.0.1:3000",
        storage,
      });
      assert.equal(skillUp.ok, true, `${kind}: skill upgrade should sync stale server and succeed`);
      assert.equal(skillUp.localOnly, false);
      assert.equal(skillUp.skill.skillLevel, 2);

      const talentUp = await upgradeCharacterTalent({
        avatarId: "boy",
        talentId: "might-brawn",
        characterLevel: 14,
        avatarUnlocked: true,
        sessionToken: guest.sessionToken,
        fetchImpl,
        apiBaseUrl: "http://127.0.0.1:3000",
        storage,
      });
      assert.equal(talentUp.ok, true, `${kind}: talent upgrade should succeed after sync`);
      assert.equal(talentUp.localOnly, false);
      assert.equal(talentUp.nextRank, 1);

      const afterStore = await store.getBySessionToken({ sessionToken: guest.sessionToken });
      assert.equal(afterStore.account.level, 14);
      assert.equal(afterStore.account.exp, 88);
      assert.equal(afterStore.bossKills, 20);
      assert.equal(getSkillRankFromList(afterStore.skills, "boy-active1"), 2);
      assert.equal(afterStore.talentsByAvatar.boy["might-brawn"], 1);
      assert.ok(roomSyncCalls.length >= 1);

      // Verify Room.applyAccountSync updates live room player without crashing
      const area = {
        region: { path: [[-30, 0], [30, 0]], radius: 40 },
        roads: [],
        riverRings: [],
      };
      const room = new Room(new Map([["quoc-hoc", area]]), {
        now: () => 50_000,
        combatTrainingEnabled: true,
      });
      const sent = [];
      const player = {
        id: "p-sync",
        name: "Huế Chiến Binh",
        avatar: "boy",
        accountId: guest.account.id,
        accountLevel: 1,
        accountExp: 0,
        accountCoins: 0,
        accountBossKills: 0,
        accountTalentsByAvatar: {},
        accountCharacters: [
          { avatarId: "boy", level: 1, exp: 0, coins: 0, unlocked: true, unlockedVia: "starter" },
        ],
        accountSkills: [],
        region: "quoc-hoc",
        gameMode: "free-roam",
        ready: true,
        stance: "idle",
        x: 0,
        y: 0.25,
        z: 0,
        heading: 0,
        speed: 0,
        send: (m) => sent.push(m),
      };
      room.syncPlayerCombatStats(player, { resetHp: true });
      const baseHp = player.maxHp;
      room.players.set(player.id, player);
      const syncedInRoom = room.applyAccountSync(guest.account.id, {
        account: afterStore.account,
        characters: afterStore.characters,
        skills: afterStore.skills,
        loadouts: afterStore.loadouts,
        inventoryByAvatar: afterStore.inventoryByAvatar,
        equippedGearByAvatar: afterStore.equippedGearByAvatar,
        gearEnhancementsByAvatar: afterStore.gearEnhancementsByAvatar,
        quickSlotsByAvatar: afterStore.quickSlotsByAvatar,
        bossKills: afterStore.bossKills,
        talentsByAvatar: afterStore.talentsByAvatar,
        talentResetState: afterStore.talentResetState,
      });
      assert.equal(syncedInRoom, true);
      assert.equal(player.accountLevel, 14);
      assert.ok(player.maxHp > baseHp);
      assert.ok(sent.some((m) => m.type === "progression"));
      assert.ok(sent.some((m) => m.type === "stats_sync"));
    } finally {
      db?.close();
    }
  }
});

test("fetchCurrentAccount & mergeAccountSnapshots preserve higher offline level/EXP/skills/talents instead of reverting", async () => {
  const store = new MemoryAccountStore();
  const guest = await store.createGuestAccount({
    name: "Không Mất Level",
    selectedAvatar: "boy",
  });
  const storage = createMemoryStorage();
  saveStoredAccount(
    {
      sessionToken: guest.sessionToken,
      restoreCode: guest.restoreCode,
      account: {
        ...guest.account,
        level: 9,
        exp: 75,
        coins: 420,
        bossKills: 5,
      },
      characters: [
        {
          avatarId: "boy",
          level: 9,
          exp: 75,
          coins: 420,
          unlocked: true,
          unlockedVia: "starter",
        },
      ],
      skills: [{ skillId: "boy-active1", skillLevel: 3, slot: "active1" }],
      talentsByAvatar: {},
      bossKills: 5,
      pendingOfflineSync: true,
    },
    storage,
  );

  // 1. Server returns Lv.1 on GET /api/account/me AND /api/account/sync fails (offline/502)
  const flakyFetch = async (url, init = {}) => {
    const u = new URL(url, "http://127.0.0.1:3000");
    if (u.pathname === "/api/account/sync") {
      return new Response("Bad Gateway", {
        status: 502,
        headers: { "content-type": "text/plain" },
      });
    }
    return createApiFetchBridge(store)(url, init);
  };

  const meOfflineSyncFail = await fetchCurrentAccount({
    sessionToken: guest.sessionToken,
    fetchImpl: flakyFetch,
    apiBaseUrl: "http://127.0.0.1:3000",
    storage,
  });
  assert.equal(meOfflineSyncFail.ok, true);
  assert.equal(meOfflineSyncFail.offlineFallback, true);
  assert.equal(meOfflineSyncFail.account.level, 9);
  assert.equal(meOfflineSyncFail.account.exp, 75);
  assert.equal(meOfflineSyncFail.account.coins, 420);
  assert.equal(loadStoredAccount(storage).pendingOfflineSync, true);

  // 2. When /api/account/sync recovers, fetchCurrentAccount syncs Lv.9 upward and clears pendingOfflineSync
  const meRecovered = await fetchCurrentAccount({
    sessionToken: guest.sessionToken,
    fetchImpl: createApiFetchBridge(store),
    apiBaseUrl: "http://127.0.0.1:3000",
    storage,
  });
  assert.equal(meRecovered.ok, true);
  assert.equal(meRecovered.syncedFromLocal, true);
  assert.equal(meRecovered.account.level, 9);
  assert.equal(meRecovered.account.exp, 75);
  assert.equal(meRecovered.account.coins, 420);
  assert.equal(loadStoredAccount(storage).pendingOfflineSync, false);

  const serverCheck = await store.getBySessionToken({ sessionToken: guest.sessionToken });
  assert.equal(serverCheck.account.level, 9);
  assert.equal(serverCheck.account.exp, 75);
  assert.equal(serverCheck.account.coins, 420);
  assert.equal(getSkillRankFromList(serverCheck.skills, "boy-active1"), 3);

  // 3. Different account ID is never merged into local
  assert.equal(
    hasHigherLocalProgress(
      { account: { id: "acc-a", level: 20, exp: 0 }, pendingOfflineSync: true },
      { account: { id: "acc-b", level: 1, exp: 0 } },
    ),
    false,
  );
  const diffMerged = mergeAccountSnapshots(
    { account: { id: "acc-a", name: "Old", level: 20, exp: 0 }, pendingOfflineSync: true },
    { account: { id: "acc-b", name: "New", level: 1, exp: 0, selectedAvatar: "boy" } },
  );
  assert.equal(diffMerged.account.id, "acc-b");
  assert.equal(diffMerged.account.level, 1);

  // Explicit syncAccountProgress smoke check when offline
  const offlineSync = await syncAccountProgress({
    sessionToken: guest.sessionToken,
    fetchImpl: null,
    storage,
  });
  assert.equal(offlineSync.ok, false);
  assert.equal(offlineSync.offline, true);
});

test("OnlineClient retries transient probe/socket disconnect when sessionToken is set and recovers welcome", async () => {
  const prevWebSocket = globalThis.WebSocket;
  const prevFetch = globalThis.fetch;
  const prevLocation = globalThis.location;
  const prevDocument = globalThis.document;
  const prevAddEventListener = globalThis.addEventListener;
  const prevRemoveEventListener = globalThis.removeEventListener;

  let probeCalls = 0;
  let wsAttempts = 0;
  class FlakyThenSuccessWebSocket {
    static OPEN = 1;
    constructor() {
      wsAttempts++;
      this.readyState = 0;
      setTimeout(() => {
        if (wsAttempts === 1) {
          this.readyState = 3;
          this.onclose?.({ code: 1006, reason: "" });
          return;
        }
        this.readyState = 1;
        this.onopen?.();
        setTimeout(() => {
          this.onmessage?.({
            data: JSON.stringify({
              type: "welcome",
              id: "p-1",
              token: "room-tok-1",
              reconnected: false,
              player: { id: "p-1", region: "quoc-hoc", x: 0, y: 0.25, z: 0, heading: 0 },
              profile: null,
            }),
          });
        }, 10);
      }, 10);
    }
    send() {}
    close() {
      this.readyState = 3;
    }
  }

  globalThis.WebSocket = FlakyThenSuccessWebSocket;
  globalThis.fetch = async () => {
    probeCalls++;
    if (probeCalls === 1) {
      return new Response("starting", {
        status: 503,
        headers: { "content-type": "text/plain" },
      });
    }
    return new Response(JSON.stringify({ ok: true, players: 1 }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  globalThis.location = {
    protocol: "https:",
    host: "ais-pre-retry-test.asia-northeast1.run.app",
  };
  globalThis.document = {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};

  try {
    const client = new OnlineClient("Huế", "quoc-hoc", "boy", null, "free-roam", {
      sessionToken: "valid-session-token-123456",
    });
    const welcomed = new Promise((resolve, reject) => {
      client.addEventListener("welcome", (ev) => resolve(ev.detail));
      client.addEventListener("error", (ev) => {
        if (ev.detail?.code === "UNAVAILABLE") reject(new Error("unexpected UNAVAILABLE"));
      });
    });
    await client.connect();
    const detail = await welcomed;
    assert.equal(detail.id, "p-1");
    assert.equal(client.status, "connected");
    assert.equal(probeCalls, 3);
    assert.equal(wsAttempts, 2);
    client.leave();
  } finally {
    globalThis.WebSocket = prevWebSocket;
    globalThis.fetch = prevFetch;
    globalThis.location = prevLocation;
    globalThis.document = prevDocument;
    globalThis.addEventListener = prevAddEventListener;
    globalThis.removeEventListener = prevRemoveEventListener;
  }
});
