import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { WebSocket } from "ws";
import { createGameServer } from "../server/index.js";
import { MemoryAccountStore, SqliteAccountStore } from "../server/progression/AccountStore.js";
import { HueOnlineRoomController } from "../worker/roomController.js";
import { createWorkerAreasMap } from "../worker/areasData.js";
import { PROTOCOL_VERSION } from "../src/core/network/protocol.js";
import {
  applyCharacterExpGain,
  AVATAR_MIN_LEVELS,
  AVATAR_UNLOCK_COINS,
  buildAccountCharacters,
  getMaxCharacterLevel,
  isAvatarUnlockedForAccount,
} from "../src/core/progression/progressionCatalog.js";
import {
  loadStoredAccount,
  saveStoredAccount,
  unlockAvatarWithCoins,
  updateCharacterSelection,
} from "../src/core/network/accountClient.js";
import { renderAvatarGrid } from "../src/ui/SessionUI.js";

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

class MockSocket extends EventTarget {
  constructor() {
    super();
    this.sent = [];
    this.accepted = false;
    this.closed = false;
    this.peer = null;
  }
  accept() {
    this.accepted = true;
  }
  send(data) {
    if (this.closed) return;
    const msg = String(data);
    this.sent.push(msg);
    if (this.peer && !this.peer.closed) {
      this.peer.dispatchEvent(new MessageEvent("message", { data: msg }));
    }
  }
  close(code = 1000, reason = "") {
    if (this.closed) return;
    this.closed = true;
    this.dispatchEvent(Object.assign(new Event("close"), { code, reason }));
    if (this.peer && !this.peer.closed) {
      this.peer.closed = true;
      this.peer.dispatchEvent(
        Object.assign(new Event("close"), { code, reason }),
      );
    }
  }
}

function MockWebSocketPair() {
  const client = new MockSocket();
  const server = new MockSocket();
  client.peer = server;
  server.peer = client;
  return [client, server];
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

async function waitFor(predicate, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = predicate();
    if (val) return val;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error("Timed out waiting for condition");
}

test("Stage 5 progressionCatalog handles raised milestones, early coin prices, migration builder, and per-character EXP", () => {
  assert.deepEqual(AVATAR_UNLOCK_COINS, {
    boy: 0,
    girl: 0,
    dog: 60,
    cat: 120,
    "ao-dai-woman": 180,
    cow: 280,
    buffalo: 380,
    scholar: 500,
  });
  assert.equal(AVATAR_MIN_LEVELS.boy, 1);
  assert.equal(AVATAR_MIN_LEVELS.girl, 1);
  assert.equal(AVATAR_MIN_LEVELS.dog, 3);
  assert.equal(AVATAR_MIN_LEVELS.cat, 5);
  assert.equal(AVATAR_MIN_LEVELS["ao-dai-woman"], 7);
  assert.equal(AVATAR_MIN_LEVELS.cow, 10);
  assert.equal(AVATAR_MIN_LEVELS.buffalo, 12);
  assert.equal(AVATAR_MIN_LEVELS.scholar, 15);

  // Migration keeps legacy Lv.5 / 42 EXP on selectedAvatar ('boy'), initializes others at Lv.1
  const migrated = buildAccountCharacters({
    selectedAvatar: "boy",
    legacyLevel: 5,
    legacyExp: 42,
    existing: null,
    isMigration: true,
  });
  assert.equal(migrated.length, 8);
  const boyChar = migrated.find((c) => c.avatarId === "boy");
  const girlChar = migrated.find((c) => c.avatarId === "girl");
  const catChar = migrated.find((c) => c.avatarId === "cat");
  const aoDaiChar = migrated.find((c) => c.avatarId === "ao-dai-woman");
  assert.deepEqual(
    {
      level: boyChar.level,
      exp: boyChar.exp,
      unlocked: boyChar.unlocked,
      unlockedVia: boyChar.unlockedVia,
    },
    { level: 5, exp: 42, unlocked: true, unlockedVia: "migration" },
  );
  assert.equal(girlChar.level, 1);
  assert.equal(girlChar.exp, 0);
  assert.equal(girlChar.unlocked, true);
  assert.equal(catChar.level, 1);
  assert.equal(catChar.unlocked, true); // Unlocked because max character level is 5
  assert.equal(aoDaiChar.unlocked, false);
  assert.equal(getMaxCharacterLevel(migrated), 5);

  // Gain EXP only on 'girl' from Lv.1 -> Lv.3 does not change 'boy' and does not re-announce already unlocked 'dog'
  const gainGirl = applyCharacterExpGain(
    { activeAvatarId: "girl", characters: migrated, coins: 100 },
    { expDelta: 300, coinsDelta: 20 },
  );
  assert.equal(gainGirl.activeAvatarId, "girl");
  assert.equal(gainGirl.level, 3);
  assert.equal(gainGirl.exp, 20);
  assert.equal(gainGirl.coins, 120);
  assert.equal(gainGirl.characters.find((c) => c.avatarId === "boy").level, 5);
  assert.equal(gainGirl.characters.find((c) => c.avatarId === "boy").exp, 42);
  assert.deepEqual(gainGirl.newlyUnlockedAvatars, []);
  assert.equal(isAvatarUnlockedForAccount("cat", { characters: gainGirl.characters }), true);
  assert.equal(isAvatarUnlockedForAccount("ao-dai-woman", { characters: gainGirl.characters }), false);
});

test("Stage 5 zero-data-loss SQLite migration and MemoryAccountStore keep legacy Lv/EXP/Xu on selectedAvatar", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    let now = 50_000;
    const store = new SqliteAccountStore(createDurableSqlAdapter(db), {
      pepper: "stage5-migration",
      now: () => now,
    });
    const created = await store.createGuestAccount({
      name: "Kinh Thành Old",
      selectedAvatar: "boy",
    });
    // Simulate legacy pre-Stage-5 DB row: remove account_characters rows and set legacy accounts.level=5, exp=42, coins=300
    db.prepare("DELETE FROM account_characters WHERE account_id = ?").run(
      created.account.id,
    );
    db.prepare(
      "UPDATE accounts SET level = 5, exp = 42, coins = 300, selected_avatar = 'boy' WHERE id = ?",
    ).run(created.account.id);

    // Cold restore triggers zero-data-loss migration
    const restored = await store.restoreByCode({
      restoreCode: created.restoreCode,
    });
    assert.equal(restored.account.level, 5);
    assert.equal(restored.account.exp, 42);
    assert.equal(restored.account.coins, 300);
    assert.equal(restored.characters.length, 8);
    assert.equal(
      restored.characters.find((c) => c.avatarId === "boy").level,
      5,
    );
    assert.equal(
      restored.characters.find((c) => c.avatarId === "boy").exp,
      42,
    );
    assert.equal(
      restored.characters.find((c) => c.avatarId === "boy").coins,
      300,
    );
    assert.equal(
      restored.characters.find((c) => c.avatarId === "boy").unlockedVia,
      "migration",
    );
    assert.equal(
      restored.characters.find((c) => c.avatarId === "girl").level,
      1,
    );
    assert.equal(
      restored.characters.find((c) => c.avatarId === "girl").exp,
      0,
    );
    assert.equal(
      restored.characters.find((c) => c.avatarId === "girl").coins,
      0,
    );
    assert.equal(
      restored.characters.find((c) => c.avatarId === "dog").unlocked,
      true,
    );
    assert.equal(
      restored.characters.find((c) => c.avatarId === "cat").unlocked,
      true,
    );
    assert.equal(
      restored.characters.find((c) => c.avatarId === "ao-dai-woman").unlocked,
      false,
    );

    // Switching selected avatar updates level/exp/coins to that character
    const switchedToGirl = await store.updateCharacter({
      sessionToken: restored.sessionToken,
      selectedAvatar: "girl",
    });
    assert.equal(switchedToGirl.account.selectedAvatar, "girl");
    assert.equal(switchedToGirl.account.level, 1);
    assert.equal(switchedToGirl.account.exp, 0);
    assert.equal(switchedToGirl.account.coins, 0);

    const switchedBackToBoy = await store.updateCharacter({
      sessionToken: restored.sessionToken,
      selectedAvatar: "boy",
    });
    assert.equal(switchedBackToBoy.account.selectedAvatar, "boy");
    assert.equal(switchedBackToBoy.account.level, 5);
    assert.equal(switchedBackToBoy.account.exp, 42);
    assert.equal(switchedBackToBoy.account.coins, 300);

    // Verify MemoryAccountStore behaves identically for migration & switching
    const memStore = new MemoryAccountStore({
      pepper: "stage5-mem",
      now: () => now,
    });
    const memCreated = await memStore.createGuestAccount({
      name: "Memory Old",
      selectedAvatar: "boy",
    });
    memStore.charactersByAccountId.delete(memCreated.account.id);
    const rec = memStore.accountsById.get(memCreated.account.id);
    rec.level = 5;
    rec.exp = 42;
    rec.coins = 300;
    const memFetched = await memStore.getBySessionToken({
      sessionToken: memCreated.sessionToken,
    });
    assert.equal(memFetched.account.level, 5);
    assert.equal(memFetched.account.coins, 300);
    assert.equal(
      memFetched.characters.find((c) => c.avatarId === "girl").level,
      1,
    );
    const memSwitched = await memStore.updateCharacter({
      sessionToken: memCreated.sessionToken,
      selectedAvatar: "girl",
    });
    assert.equal(memSwitched.account.level, 1);
    assert.equal(memSwitched.account.coins, 0);
    const memSwitchedBack = await memStore.updateCharacter({
      sessionToken: memCreated.sessionToken,
      selectedAvatar: "boy",
    });
    assert.equal(memSwitchedBack.account.coins, 300);
  } finally {
    db.close();
  }
});

test("Stage 5 early Xu unlock API, live Room character switching, per-character EXP, and skill upgrade compatibility", async () => {
  const db = new DatabaseSync(":memory:");
  let now = 200_000;
  const accountStore = new SqliteAccountStore(createDurableSqlAdapter(db), {
    pepper: "stage5-api-pepper",
    now: () => now,
  });
  const app = await createGameServer({
    now: () => now,
    accountStore,
  });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const { port } = app.server.address();
  const baseHttp = `http://127.0.0.1:${port}`;
  const baseWs = `ws://127.0.0.1:${port}/online`;

  let ws = null;
  try {
    // 1. Create guest account starting on 'boy' Lv.1
    const resCreate = await fetch(`${baseHttp}/api/account/guest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Cố Đô Ngự", selectedAvatar: "boy" }),
    });
    assert.equal(resCreate.status, 201);
    const created = await resCreate.json();
    const { sessionToken, restoreCode, account } = created;
    assert.equal(account.characters.length, 8);

    // Seed coins = 200 (enough for 'cat' at 120 Xu, not enough for 'cow' at 280 Xu)
    await accountStore.saveProgressionBatch([
      { id: account.id, coins: 200 },
    ]);

    // 2. Unlock endpoint validation tests
    const unauthRes = await fetch(`${baseHttp}/api/account/unlock-avatar`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ avatarId: "cat" }),
    });
    assert.equal(unauthRes.status, 401);

    const invalidRes = await fetch(`${baseHttp}/api/account/unlock-avatar`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ avatarId: "dragon" }),
    });
    assert.equal(invalidRes.status, 400);

    const alreadyRes = await fetch(`${baseHttp}/api/account/unlock-avatar`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ avatarId: "boy" }),
    });
    assert.equal(alreadyRes.status, 400);
    assert.equal((await alreadyRes.json()).error, "ALREADY_UNLOCKED");

    const poorRes = await fetch(`${baseHttp}/api/account/unlock-avatar`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ avatarId: "cow" }),
    });
    assert.equal(poorRes.status, 400);
    assert.equal((await poorRes.json()).error, "INSUFFICIENT_COINS");

    // 3. Connect WS online & play on 'boy' first
    ws = new WebSocket(baseWs);
    const msgs = [];
    ws.on("message", (buf) => msgs.push(JSON.parse(buf.toString())));
    await once(ws, "open");
    ws.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "Cố Đô Ngự",
        region: "quoc-hoc",
        avatar: "boy",
        sessionToken,
      }),
    );
    const welcome = await waitFor(() => msgs.find((m) => m.type === "welcome"));
    const player = app.room.players.get(welcome.id);
    assert.equal(player.accountCoins, 200);
    assert.equal(player.avatar, "boy");

    // Earn 150 EXP and 20 Xu on 'boy' -> boy becomes Lv.2 / 50 EXP, coins = 220, girl stays Lv.1 / 0 EXP
    app.room.grantProgression(player, {
      exp: 150,
      coins: 20,
      source: "orb",
      label: "Ngọc Di Sản",
    });
    const boyProg = await waitFor(() =>
      msgs.find((m) => m.type === "progression" && m.source === "orb"),
    );
    assert.equal(boyProg.newLevel, 2);
    assert.equal(boyProg.profile.exp, 50);
    assert.equal(boyProg.profile.coins, 220);
    assert.equal(
      boyProg.profile.characters.find((c) => c.avatarId === "girl").level,
      1,
    );

    // 4. While player is LIVE online, unlock 'cat' with Xu (120 Xu -> 100 Xu remaining)
    const unlockCatRes = await fetch(`${baseHttp}/api/account/unlock-avatar`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ avatarId: "cat" }),
    });
    assert.equal(unlockCatRes.status, 200);
    const unlockedCat = await unlockCatRes.json();
    assert.equal(unlockedCat.cost, 120);
    assert.equal(unlockedCat.account.coins, 100);
    assert.equal(unlockedCat.character.unlocked, true);
    assert.equal(unlockedCat.character.unlockedVia, "coins");
    assert.equal(player.accountCoins, 100);

    const liveUnlockProg = await waitFor(() =>
      msgs.find((m) => m.type === "progression" && m.source === "avatar_unlock"),
    );
    assert.equal(liveUnlockProg.profile.coins, 100);

    // 5. Switch avatar live in Room via state packet to 'cat' (Lv.1 / 0 EXP) and upgrade cat skill!
    now += 250;
    ws.send(
      JSON.stringify({
        type: "state",
        seq: 1,
        region: "quoc-hoc",
        x: welcome.player.x,
        y: 0.25,
        z: welcome.player.z,
        heading: 0,
        speed: 0,
        lean: 0,
        avatar: "cat",
        stance: "idle",
        jumpHeight: 0,
      }),
    );
    const switchProg = await waitFor(() =>
      msgs.find((m) => m.type === "progression" && m.source === "character_switch"),
    );
    assert.equal(player.avatar, "cat");
    assert.equal(switchProg.profile.level, 1);
    assert.equal(switchProg.profile.exp, 0);
    assert.equal(switchProg.profile.coins, 0);

    // Under Stage 9 rules, coin-unlocked 'cat' starts at Lv.1 and must reach cat Lv.10 to upgrade Rank 2
    const earlyCatRes = await fetch(`${baseHttp}/api/account/skills/upgrade`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ skillId: "cat-active1" }),
    });
    assert.equal(earlyCatRes.status, 400);
    assert.equal((await earlyCatRes.json()).error, "LEVEL_LOCKED");

    // Grant EXP + 100 Xu on 'cat' only (1000 EXP + 25 Xu × 4 = 4000 EXP, 100 Xu) so 'cat' reaches Lv.10 while 'boy' keeps 100 Xu
    for (let i = 0; i < 4; i++) {
      app.room.grantProgression(player, {
        exp: 1000,
        coins: 25,
        source: "orb",
        label: "Ngọc Di Sản",
      });
    }
    const catLv10Prog = await waitFor(() =>
      msgs.find((m) => m.type === "progression" && m.newLevel >= 10),
    );
    assert.ok(catLv10Prog.newLevel >= 10);
    assert.equal(catLv10Prog.profile.coins, 100);

    const upCatRes = await fetch(`${baseHttp}/api/account/skills/upgrade`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ skillId: "cat-active1" }),
    });
    assert.equal(upCatRes.status, 200);
    const upCatData = await upCatRes.json();
    assert.equal(upCatData.skill.skillLevel, 2);
    assert.ok(
      upCatData.characters.find((c) => c.avatarId === "cat").level >= 10,
    );
    assert.equal(
      upCatData.characters.find((c) => c.avatarId === "boy").level,
      2,
    );

    // Locked avatar skill ('scholar-active1') must still be rejected
    const lockedSkillRes = await fetch(`${baseHttp}/api/account/skills/upgrade`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ skillId: "scholar-active1" }),
    });
    assert.equal(lockedSkillRes.status, 400);
    assert.equal((await lockedSkillRes.json()).error, "AVATAR_LOCKED");

    // Verify cold restart persistence via SqliteAccountStore
    await app.flushDirtyProfiles?.();
    const freshStore = new SqliteAccountStore(createDurableSqlAdapter(db), {
      pepper: "stage5-api-pepper",
      now: () => now,
    });
    const afterRestart = await freshStore.restoreByCode({ restoreCode });
    assert.equal(
      afterRestart.characters.find((c) => c.avatarId === "boy").level,
      2,
    );
    assert.equal(
      afterRestart.characters.find((c) => c.avatarId === "boy").exp,
      50,
    );
    assert.equal(
      afterRestart.characters.find((c) => c.avatarId === "cat").unlocked,
      true,
    );
    assert.equal(
      afterRestart.characters.find((c) => c.avatarId === "cat").unlockedVia,
      "coins",
    );
    assert.equal(
      afterRestart.characters.find((c) => c.avatarId === "cat").level,
      catLv10Prog.newLevel,
    );
    assert.equal(
      afterRestart.characters.find((c) => c.avatarId === "boy").coins,
      100,
    );
    assert.equal(
      afterRestart.characters.find((c) => c.avatarId === "cat").coins,
      20,
    );
    assert.equal(
      afterRestart.characters.find((c) => c.avatarId === "girl").level,
      1,
    );
    assert.equal(afterRestart.account.coins, 20); // 'cat' 100 - 80 skill upgrade cost (Stage 11 balance)
  } finally {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.close();
      await once(ws, "close").catch(() => {});
    }
    await app.close();
    db.close();
  }
});

test("Stage 5 Worker HueOnlineRoomController handles POST /api/account/unlock-avatar with live room sync", async () => {
  const db = new DatabaseSync(":memory:");
  let now = 300_000;
  const controller = new HueOnlineRoomController({
    env: { RESTORE_PEPPER: "stage5-worker" },
    sql: createDurableSqlAdapter(db),
    now: () => now,
    WebSocketPairImpl: MockWebSocketPair,
    createWebSocketResponse: (client) => ({ status: 101, webSocket: client }),
    areas: createWorkerAreasMap(),
  });
  try {
    const created = await controller.accountStore.createGuestAccount({
      name: "Worker Huy",
      selectedAvatar: "boy",
    });
    await controller.accountStore.saveProgressionBatch([
      { id: created.account.id, coins: 90 },
    ]);

    const res = await controller.fetch(
      new Request("https://online.test/api/account/unlock-avatar", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          Authorization: `Bearer ${created.sessionToken}`,
        },
        body: JSON.stringify({ avatarId: "dog" }),
      }),
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.cost, 60);
    assert.equal(body.account.coins, 30);
    assert.equal(body.character.unlocked, true);
    assert.equal(body.character.unlockedVia, "coins");
  } finally {
    controller.stopLoops();
    db.close();
  }
});

test("Stage 5 client Lobby UI (renderAvatarGrid) and accountClient persistence sync per-character Level & unlock buttons", async () => {
  const chars = buildAccountCharacters({
    selectedAvatar: "boy",
    legacyLevel: 3,
    legacyExp: 80,
    legacyCoins: 150,
    isMigration: true,
  });

  // Enough Xu for 'cat' (120) when player has 150 Xu, not enough when player has 40 Xu
  const htmlRich = renderAvatarGrid("boy", {
    playerLevel: 3,
    characters: chars,
    coins: 150,
    hasSessionToken: true,
  });
  assert.match(htmlRich, /Lv\.3/);
  assert.match(htmlRich, /data-unlock-avatar="cat"[^>]*data-unlock-cost="120"/);
  assert.match(htmlRich, /Mở sớm · 120 Xu/);
  assert.doesNotMatch(htmlRich, /data-unlock-avatar="cat"[^>]*disabled/);
  assert.match(htmlRich, /data-unlock-avatar="scholar"[^>]*disabled/);

  const htmlPoor = renderAvatarGrid("boy", {
    playerLevel: 3,
    characters: chars,
    coins: 40,
    hasSessionToken: true,
  });
  assert.match(htmlPoor, /data-unlock-avatar="cat"[^>]*disabled/);

  // Storage round-trip & updateCharacterSelection + unlockAvatarWithCoins client call
  const storage = createMemoryStorage();
  saveStoredAccount(
    {
      sessionToken: "sess-token-1234567890abcdef",
      restoreCode: "23456-789AB",
      account: {
        id: "acc-ui-1",
        name: "Huế Learner",
        selectedAvatar: "boy",
        level: 3,
        exp: 80,
        coins: 150,
        characters: chars,
      },
      characters: chars,
    },
    storage,
  );

  const switched = await updateCharacterSelection({
    sessionToken: null,
    selectedAvatar: "girl",
    storage,
  });
  assert.equal(switched.account.selectedAvatar, "girl");
  assert.equal(switched.account.level, 1);
  assert.equal(switched.account.exp, 0);
  assert.equal(switched.account.coins, 0);

  const reloaded = loadStoredAccount(storage);
  assert.equal(reloaded.account.level, 1);
  assert.equal(reloaded.account.coins, 0);
  assert.equal(
    reloaded.characters.find((c) => c.avatarId === "boy").level,
    3,
  );
  assert.equal(
    reloaded.characters.find((c) => c.avatarId === "boy").coins,
    150,
  );

  const unlockedChars = chars.map((c) => {
    if (c.avatarId === "boy") return { ...c, coins: 30 };
    if (c.avatarId === "cat") return { ...c, unlocked: true, unlockedVia: "coins" };
    return c;
  });
  const mockFetch = async () =>
    new Response(
      JSON.stringify({
        ok: true,
        cost: 120,
        character: unlockedChars.find((c) => c.avatarId === "cat"),
        characters: unlockedChars,
        account: {
          id: "acc-ui-1",
          name: "Huế Learner",
          selectedAvatar: "boy",
          level: 3,
          exp: 80,
          coins: 30,
          characters: unlockedChars,
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );

  const unlockResult = await unlockAvatarWithCoins({
    avatarId: "cat",
    sessionToken: "sess-token-1234567890abcdef",
    fetchImpl: mockFetch,
    apiBaseUrl: "http://127.0.0.1:3000",
    storage,
  });
  assert.equal(unlockResult.ok, true);
  assert.equal(unlockResult.account.coins, 30);
  assert.equal(
    loadStoredAccount(storage).characters.find((c) => c.avatarId === "cat")
      .unlocked,
    true,
  );
});
