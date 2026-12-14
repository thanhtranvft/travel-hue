import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { WebSocket } from "ws";
import { createGameServer } from "../server/index.js";
import { PROTOCOL_VERSION } from "../src/core/network/protocol.js";
import {
  RestoreRateLimiter,
  SAFE_RESTORE_ALPHABET,
  formatRestoreCode,
  generateRestoreCode,
  normalizeRestoreCode,
} from "../server/progression/restoreCode.js";
import {
  MemoryAccountStore,
  SqliteAccountStore,
} from "../server/progression/AccountStore.js";
import {
  HueOnlineRoomController,
  handleWorkerRequest,
} from "../worker/roomController.js";

function createDurableSqlAdapter(db) {
  return {
    exec(query, ...params) {
      const trimmed = query.trim();
      if (params.length === 0 && trimmed.includes(";") && !/^(SELECT|WITH|PRAGMA)\b/i.test(trimmed)) {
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

test("restoreCode uses 10 unambiguous characters, normalizes formatting, and rate limits brute force", () => {
  const allowed = new Set(SAFE_RESTORE_ALPHABET);
  for (let i = 0; i < 40; i++) {
    const code = generateRestoreCode();
    assert.equal(code.length, 10);
    for (const ch of code) {
      assert.equal(allowed.has(ch), true);
      assert.equal("0O1IL".includes(ch), false);
    }
    const formatted = formatRestoreCode(code);
    assert.match(formatted, /^[2-9A-HJ-KM-NP-Z]{5}-[2-9A-HJ-KM-NP-Z]{5}$/);
    assert.equal(normalizeRestoreCode(` ${formatted.toLowerCase()} `), code);
  }

  assert.equal(normalizeRestoreCode("0O1IL-23456"), "");
  assert.equal(normalizeRestoreCode("SHORT"), "");

  let now = 1000;
  const limiter = new RestoreRateLimiter({
    maxFailures: 5,
    windowMs: 60_000,
    now: () => now,
  });

  for (let i = 0; i < 5; i++) {
    assert.equal(limiter.check("1.2.3.4").allowed, true);
    limiter.recordFailure("1.2.3.4");
  }
  const blocked = limiter.check("1.2.3.4");
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterMs > 0);

  now += 61_000;
  assert.equal(limiter.check("1.2.3.4").allowed, true);

  limiter.recordFailure("5.6.7.8");
  limiter.clear("5.6.7.8");
  assert.equal(limiter.buckets.has("5.6.7.8"), false);
});

test("MemoryAccountStore and SqliteAccountStore persist hashed credentials and restore across DB reloads", async () => {
  const db = new DatabaseSync(":memory:");
  const sql = createDurableSqlAdapter(db);
  const storeA = new SqliteAccountStore(sql, { pepper: "test-pepper" });
  const memStore = new MemoryAccountStore({ pepper: "test-pepper" });

  for (const store of [memStore, storeA]) {
    const created = await store.createGuestAccount({ name: "Cún Huế" });
    assert.equal(created.account.name, "Cún Huế");
    assert.equal(created.account.level, 1);
    assert.equal(created.account.exp, 0);
    assert.equal(created.account.nextLevelExp, 100);
    assert.match(created.restoreCode, /^[2-9A-HJ-KM-NP-Z]{5}-[2-9A-HJ-KM-NP-Z]{5}$/);

    const savedCount = await store.saveProgressionBatch([
      {
        id: created.account.id,
        level: 4,
        exp: 245,
        coins: 520,
        selectedAvatar: "girl",
        equipped: { trail: "hoa-mai", quickSlots: ["non-la-sprint"] },
        visitedLandmarks: ["quoc-hoc", "truong-tien"],
      },
    ]);
    assert.equal(savedCount, 1);

    const me = await store.getBySessionToken({ sessionToken: created.sessionToken });
    assert.equal(me.account.level, 4);
    assert.equal(me.account.exp, 245);
    assert.equal(me.account.coins, 520);
    assert.equal(me.account.selectedAvatar, "girl");
    assert.deepEqual(me.account.visitedLandmarks, ["quoc-hoc", "truong-tien"]);
  }

  // Verify raw codes/tokens are never stored in SQLite
  const createdSql = await storeA.createGuestAccount({ name: "Bảo Ngọc" });
  const rawRow = db
    .prepare("SELECT * FROM accounts WHERE id = ?")
    .get(createdSql.account.id);
  assert.notEqual(rawRow.restore_lookup, normalizeRestoreCode(createdSql.restoreCode));
  assert.equal(rawRow.restore_lookup.length, 64);
  assert.notEqual(rawRow.session_token_hash, createdSql.sessionToken);
  assert.equal(rawRow.session_token_hash.length, 64);

  await storeA.saveProgressionBatch([
    {
      id: createdSql.account.id,
      level: 3,
      exp: 90,
      coins: 150,
    },
  ]);

  // Simulate Durable Object cold restart with new SqliteAccountStore on same DB
  const storeB = new SqliteAccountStore(createDurableSqlAdapter(db), {
    pepper: "test-pepper",
  });
  const restored = await storeB.restoreByCode({
    restoreCode: createdSql.restoreCode.toLowerCase(),
  });
  assert.equal(restored.error, undefined);
  assert.equal(restored.account.id, createdSql.account.id);
  assert.equal(restored.account.name, "Bảo Ngọc");
  assert.equal(restored.account.level, 3);
  assert.equal(restored.account.exp, 90);
  assert.equal(restored.account.coins, 150);
  assert.notEqual(restored.sessionToken, createdSql.sessionToken);

  // Old session token is invalidated on restore
  assert.equal(
    await storeB.getBySessionToken({ sessionToken: createdSql.sessionToken }),
    null,
  );
  assert.ok(
    await storeB.getBySessionToken({ sessionToken: restored.sessionToken }),
  );

  // Rotate restore code invalidates old code
  const rotated = await storeB.rotateRestoreCode({
    sessionToken: restored.sessionToken,
  });
  assert.ok(rotated?.restoreCode);
  assert.notEqual(rotated.restoreCode, createdSql.restoreCode);
  const oldCodeRes = await storeB.restoreByCode({
    restoreCode: createdSql.restoreCode,
  });
  assert.equal(oldCodeRes.error, "NOT_FOUND");
  const newCodeRes = await storeB.restoreByCode({
    restoreCode: rotated.restoreCode,
  });
  assert.equal(newCodeRes.account.id, createdSql.account.id);

  db.close();
});

test("Worker /api/account/* enforces origin & rate limit, attaches WS profile, and flushes dirty state to SQLite", async () => {
  const db = new DatabaseSync(":memory:");
  let now = 10_000;
  const controller = new HueOnlineRoomController({
    env: { RESTORE_PEPPER: "worker-pepper" },
    sql: createDurableSqlAdapter(db),
    now: () => now,
    WebSocketPairImpl: MockWebSocketPair,
    createWebSocketResponse: (client) => ({ status: 101, webSocket: client }),
  });

  const env = {
    RESTORE_PEPPER: "worker-pepper",
    HUE_ROOM: {
      idFromName: (name) => name,
      get: () => ({ fetch: (req) => controller.fetch(req) }),
    },
  };

  try {
    // 1. Foreign origin rejected with 403
    const evilRes = await handleWorkerRequest(
      new Request("https://travel-hue.thanhtran-470.workers.dev/api/account/guest", {
        method: "POST",
        headers: {
          host: "travel-hue.thanhtran-470.workers.dev",
          origin: "https://evil.example",
          "content-type": "application/json",
        },
        body: JSON.stringify({ name: "Hacker" }),
      }),
      env,
    );
    assert.equal(evilRes.status, 403);
    assert.equal(evilRes.headers.get("access-control-allow-origin"), null);

    // 2. Same-origin guest creation returns 201 + 10-char code + sessionToken
    const guestRes = await handleWorkerRequest(
      new Request("https://travel-hue.thanhtran-470.workers.dev/api/account/guest", {
        method: "POST",
        headers: {
          host: "travel-hue.thanhtran-470.workers.dev",
          origin: "https://travel-hue.thanhtran-470.workers.dev",
          "content-type": "application/json",
        },
        body: JSON.stringify({ name: "Trường Tiền" }),
      }),
      env,
    );
    assert.equal(guestRes.status, 201);
    const guestJson = await guestRes.json();
    assert.equal(guestJson.ok, true);
    assert.equal(guestJson.account.name, "Trường Tiền");
    assert.ok(guestJson.sessionToken);
    assert.ok(guestJson.restoreCode);

    // 3. /api/account/me with Bearer succeeds; missing bearer gets 401
    const unauthRes = await handleWorkerRequest(
      new Request("https://travel-hue.thanhtran-470.workers.dev/api/account/me"),
      env,
    );
    assert.equal(unauthRes.status, 401);

    const meRes = await handleWorkerRequest(
      new Request("https://travel-hue.thanhtran-470.workers.dev/api/account/me", {
        headers: {
          authorization: `Bearer ${guestJson.sessionToken}`,
        },
      }),
      env,
    );
    assert.equal(meRes.status, 200);
    const meJson = await meRes.json();
    assert.equal(meJson.account.id, guestJson.account.id);

    // 4. WebSocket join with sessionToken receives profile + level in welcome
    const wsRes = await handleWorkerRequest(
      new Request("https://travel-hue.thanhtran-470.workers.dev/online", {
        headers: {
          host: "travel-hue.thanhtran-470.workers.dev",
          origin: "https://travel-hue.thanhtran-470.workers.dev",
          upgrade: "websocket",
        },
      }),
      env,
    );
    assert.equal(wsRes.status, 101);
    const clientWs = wsRes.webSocket;
    const received = [];
    clientWs.addEventListener("message", (e) => {
      received.push(JSON.parse(e.data));
    });
    clientWs.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "Trường Tiền",
        region: "quoc-hoc",
        sessionToken: guestJson.sessionToken,
      }),
    );

    // Poll until async getBySessionToken + welcome finishes
    const welcomeDeadline = Date.now() + 3000;
    let welcome = null;
    while (true) {
      welcome = received.find((m) => m.type === "welcome");
      if (welcome || Date.now() >= welcomeDeadline) break;
      await new Promise((r) => setTimeout(r, 10));
    }
    welcome ||= received.find((m) => m.type === "welcome");
    assert.ok(welcome, `expected welcome message, got: ${JSON.stringify(received)}`);
    assert.equal(welcome.profile?.id, guestJson.account.id);
    assert.equal(welcome.profile?.level, 1);
    assert.equal(welcome.player?.level, 1);

    // Simulate in-room progression dirtiness and close -> immediate flush to SQLite
    const player = controller.room.players.get(welcome.id);
    player.accountLevel = 5;
    player.accountExp = 77;
    player.accountCoins = 410;
    player.profileDirty = true;
    clientWs.close(1000);
    await new Promise((r) => setTimeout(r, 30));

    // Verify new controller on same SQLite DB restores updated progression
    const controller2 = new HueOnlineRoomController({
      env: { RESTORE_PEPPER: "worker-pepper" },
      sql: createDurableSqlAdapter(db),
      now: () => now,
      WebSocketPairImpl: MockWebSocketPair,
      createWebSocketResponse: (client) => ({ status: 101, webSocket: client }),
    });
    const env2 = {
      RESTORE_PEPPER: "worker-pepper",
      HUE_ROOM: {
        idFromName: (name) => name,
        get: () => ({ fetch: (req) => controller2.fetch(req) }),
      },
    };
    try {
      const restoreRes = await handleWorkerRequest(
        new Request("https://travel-hue.thanhtran-470.workers.dev/api/account/restore", {
          method: "POST",
          headers: {
            "cf-connecting-ip": "203.0.113.10",
            "content-type": "application/json",
          },
          body: JSON.stringify({ restoreCode: guestJson.restoreCode }),
        }),
        env2,
      );
      assert.equal(restoreRes.status, 200);
      const restoreJson = await restoreRes.json();
      assert.equal(restoreJson.account.level, 5);
      assert.equal(restoreJson.account.exp, 77);
      assert.equal(restoreJson.account.coins, 410);

      // 5. Rate-limit restore after 5 wrong attempts from same IP
      for (let i = 0; i < 5; i++) {
        const failRes = await handleWorkerRequest(
          new Request("https://travel-hue.thanhtran-470.workers.dev/api/account/restore", {
            method: "POST",
            headers: {
              "cf-connecting-ip": "198.51.100.77",
              "content-type": "application/json",
            },
            body: JSON.stringify({ restoreCode: "23456-789AB" }),
          }),
          env2,
        );
        assert.equal(failRes.status, 404);
      }
      const rateLimitedRes = await handleWorkerRequest(
        new Request("https://travel-hue.thanhtran-470.workers.dev/api/account/restore", {
          method: "POST",
          headers: {
            "cf-connecting-ip": "198.51.100.77",
            "content-type": "application/json",
          },
          body: JSON.stringify({ restoreCode: "23456-789AB" }),
        }),
        env2,
      );
      assert.equal(rateLimitedRes.status, 429);
    } finally {
      controller2.stopLoops();
    }
  } finally {
    controller.stopLoops();
    db.close();
  }
});

test("Node createGameServer exposes /api/account/* routes and attaches account profile over WebSocket", async () => {
  let now = 5000;
  const app = await createGameServer({ now: () => now });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const origin = baseUrl;

  try {
    const guestRes = await fetch(`${baseUrl}/api/account/guest`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ name: "NodeHue" }),
    });
    assert.equal(guestRes.status, 201);
    const guest = await guestRes.json();
    assert.equal(guest.account.name, "NodeHue");

    const rotateRes = await fetch(`${baseUrl}/api/account/rotate-code`, {
      method: "POST",
      headers: {
        origin,
        authorization: `Bearer ${guest.sessionToken}`,
      },
    });
    assert.equal(rotateRes.status, 200);
    const rotated = await rotateRes.json();
    assert.notEqual(rotated.restoreCode, guest.restoreCode);

    const ws = new WebSocket(`ws://127.0.0.1:${port}/online`, { origin });
    await once(ws, "open");
    const inbox = [];
    ws.on("message", (raw) => inbox.push(JSON.parse(raw.toString())));
    ws.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "NodeHue",
        region: "quoc-hoc",
        sessionToken: guest.sessionToken,
      }),
    );

    const welcome = await new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error("timeout")), 2000);
      const check = () => {
        const hit = inbox.find((m) => m.type === "welcome");
        if (hit) {
          clearTimeout(deadline);
          resolve(hit);
        } else {
          setTimeout(check, 10);
        }
      };
      check();
    });

    assert.equal(welcome.profile?.id, guest.account.id);
    assert.equal(welcome.profile?.level, 1);

    const p = app.room.players.get(welcome.id);
    p.accountCoins = 99;
    ws.close(1000);
    await once(ws, "close");
    await new Promise((r) => setTimeout(r, 20));

    const stored = await app.accountStore.getBySessionToken({
      sessionToken: guest.sessionToken,
    });
    assert.equal(stored.account.coins, 99);
  } finally {
    await app.close();
  }
});

test("Node /api/account/restore requires confirmation when character is online, flushes progress, kicks old WS, and enforces single active session", async () => {
  const app = await createGameServer();
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const origin = baseUrl;

  try {
    // 1. Browser A creates account and joins WebSocket room
    const guestRes = await fetch(`${baseUrl}/api/account/guest`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ name: "Thanh", selectedAvatar: "boy" }),
    });
    const guest = await guestRes.json();

    const wsA = new WebSocket(`ws://127.0.0.1:${port}/online`, { origin });
    await once(wsA, "open");
    const inboxA = [];
    let closedA = null;
    wsA.on("message", (raw) => inboxA.push(JSON.parse(raw.toString())));
    wsA.on("close", (code, reason) => {
      closedA = { code, reason: reason.toString() };
    });

    wsA.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "Thanh",
        region: "quoc-hoc",
        sessionToken: guest.sessionToken,
      }),
    );

    const welcomeA = await new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error("wsA welcome timeout")), 2000);
      const poll = () => {
        const msg = inboxA.find((m) => m.type === "welcome");
        if (msg) {
          clearTimeout(deadline);
          resolve(msg);
        } else {
          setTimeout(poll, 10);
        }
      };
      poll();
    });
    assert.equal(app.room.isAccountOnline(guest.account.id), true);

    // Browser A earns dirty in-memory progression that hasn't flushed to DB yet
    const playerA = app.room.players.get(welcomeA.id);
    playerA.accountLevel = 3;
    playerA.accountExp = 120;
    playerA.accountCoins = 77;
    playerA.visitedLandmarks = ["quoc-hoc", "bia-quoc-hoc"];
    playerA.profileDirty = true;

    // 2. Browser B tries to restore WITHOUT force -> gets requiresConfirm without kicking Browser A
    const checkRes = await fetch(`${baseUrl}/api/account/restore`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ restoreCode: guest.restoreCode }),
    });
    assert.equal(checkRes.status, 200);
    const checkJson = await checkRes.json();
    assert.equal(checkJson.ok, true);
    assert.equal(checkJson.requiresConfirm, true);
    assert.equal(checkJson.accountOnline, true);
    assert.equal(checkJson.sessionToken, undefined);
    assert.equal(checkJson.account.name, "Thanh");
    assert.equal(app.room.isAccountOnline(guest.account.id), true);
    assert.equal(closedA, null);

    // Token A must still be valid before user confirms
    const meAStillValid = await fetch(`${baseUrl}/api/account/me`, {
      headers: { origin, authorization: `Bearer ${guest.sessionToken}` },
    });
    assert.equal(meAStillValid.status, 200);

    // 3. Browser B confirms (force: true) -> flushes A to DB, kicks WS A with SESSION_REPLACED, returns A's latest stats
    const forceRes = await fetch(`${baseUrl}/api/account/restore`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ restoreCode: guest.restoreCode, force: true }),
    });
    assert.equal(forceRes.status, 200);
    const forceJson = await forceRes.json();
    assert.equal(forceJson.ok, true);
    assert.equal(forceJson.requiresConfirm, undefined);
    assert.ok(forceJson.sessionToken);
    assert.notEqual(forceJson.sessionToken, guest.sessionToken);
    assert.equal(forceJson.account.level, 3);
    assert.equal(forceJson.account.exp, 120);
    assert.equal(forceJson.account.coins, 77);
    assert.deepEqual(forceJson.account.visitedLandmarks, [
      "quoc-hoc",
      "bia-quoc-hoc",
    ]);

    // Wait briefly for close frame on WS A
    await new Promise((r) => setTimeout(r, 30));
    const errA = inboxA.find((m) => m.type === "error");
    assert.equal(errA?.code, "SESSION_REPLACED");
    assert.equal(closedA?.code, 4009);
    assert.equal(app.room.players.size, 0);

    // 4. Browser B joins WS -> only 1 Thanh exists in room
    const wsB = new WebSocket(`ws://127.0.0.1:${port}/online`, { origin });
    await once(wsB, "open");
    const inboxB = [];
    wsB.on("message", (raw) => inboxB.push(JSON.parse(raw.toString())));
    wsB.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "Thanh",
        region: "quoc-hoc",
        sessionToken: forceJson.sessionToken,
      }),
    );

    const welcomeB = await new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error("wsB welcome timeout")), 2000);
      const poll = () => {
        const msg = inboxB.find((m) => m.type === "welcome");
        if (msg) {
          clearTimeout(deadline);
          resolve(msg);
        } else {
          setTimeout(poll, 10);
        }
      };
      poll();
    });
    assert.equal(welcomeB.profile?.coins, 77);
    assert.equal(welcomeB.profile?.level, 3);
    assert.equal(app.room.players.size, 1);

    // 5. Same-token second tab (wsC) joining room evicts wsB so only 1 avatar stays in room
    const inboxC = [];
    let closedB = null;
    wsB.on("close", (code) => {
      closedB = code;
    });
    const wsC = new WebSocket(`ws://127.0.0.1:${port}/online`, { origin });
    await once(wsC, "open");
    wsC.on("message", (raw) => inboxC.push(JSON.parse(raw.toString())));
    wsC.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "Thanh",
        region: "quoc-hoc",
        sessionToken: forceJson.sessionToken,
      }),
    );

    const welcomeC = await new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error("wsC welcome timeout")), 2000);
      const poll = () => {
        const msg = inboxC.find((m) => m.type === "welcome");
        if (msg) {
          clearTimeout(deadline);
          resolve(msg);
        } else {
          setTimeout(poll, 10);
        }
      };
      poll();
    });
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(welcomeC.id);
    assert.equal(inboxB.find((m) => m.type === "error")?.code, "SESSION_REPLACED");
    assert.equal(closedB, 4009);
    assert.equal(app.room.players.size, 1);
    assert.equal(app.room.players.has(welcomeC.id), true);

    wsC.close(1000);
    await once(wsC, "close");
  } finally {
    await app.close();
  }
});

test("Node server detects disconnected grace-period session, confirms restore, and rejects stale WS reconnect with 4009", async () => {
  let now = 20_000;
  const app = await createGameServer({ now: () => now, reconnectMs: 15_000 });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const origin = baseUrl;

  try {
    const guestRes = await fetch(`${baseUrl}/api/account/guest`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ name: "Thanh", selectedAvatar: "boy" }),
    });
    const guest = await guestRes.json();

    const wsA = new WebSocket(`ws://127.0.0.1:${port}/online`, { origin });
    await once(wsA, "open");
    const inboxA = [];
    wsA.on("message", (raw) => inboxA.push(JSON.parse(raw.toString())));
    wsA.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "Thanh",
        region: "quoc-hoc",
        sessionToken: guest.sessionToken,
      }),
    );

    const welcomeA = await new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error("wsA welcome timeout")), 2000);
      const poll = () => {
        const msg = inboxA.find((m) => m.type === "welcome");
        if (msg) {
          clearTimeout(deadline);
          resolve(msg);
        } else {
          setTimeout(poll, 10);
        }
      };
      poll();
    });

    // Drop wsA abruptly (1006), putting player into reconnect grace period
    wsA.terminate();
    await once(wsA, "close");
    assert.equal(app.room.isAccountOnline(guest.account.id), true);

    // Restoring in Browser B without force must prompt for confirmation
    const checkRes = await fetch(`${baseUrl}/api/account/restore`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ restoreCode: guest.restoreCode }),
    });
    assert.equal(checkRes.status, 200);
    const checkJson = await checkRes.json();
    assert.equal(checkJson.requiresConfirm, true);
    assert.equal(checkJson.accountOnline, true);

    // Confirming restore evicts the grace-period slot and invalidates old sessionToken
    const forceRes = await fetch(`${baseUrl}/api/account/restore`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ restoreCode: guest.restoreCode, force: true }),
    });
    assert.equal(forceRes.status, 200);
    const forceJson = await forceRes.json();
    assert.ok(forceJson.sessionToken);
    assert.equal(app.room.players.size, 0);

    // Old Browser A reconnects with its stale sessionToken + room token -> must be rejected with 4009
    const wsAReconnect = new WebSocket(`ws://127.0.0.1:${port}/online`, { origin });
    await once(wsAReconnect, "open");
    const inboxReconnect = [];
    let closedReconnect = null;
    wsAReconnect.on("message", (raw) => inboxReconnect.push(JSON.parse(raw.toString())));
    const reconnectClosePromise = once(wsAReconnect, "close").then(([code, reason]) => {
      closedReconnect = { code, reason: reason.toString() };
    });

    wsAReconnect.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "Thanh",
        region: "quoc-hoc",
        token: welcomeA.token,
        sessionToken: guest.sessionToken,
      }),
    );

    await reconnectClosePromise;
    assert.equal(closedReconnect?.code, 4009);
    assert.equal(
      inboxReconnect.find((m) => m.type === "error")?.code,
      "SESSION_REPLACED",
    );
    assert.equal(app.room.players.size, 0);

    // Browser B joins cleanly -> exactly 1 character in the room
    const wsB = new WebSocket(`ws://127.0.0.1:${port}/online`, { origin });
    await once(wsB, "open");
    const inboxB = [];
    wsB.on("message", (raw) => inboxB.push(JSON.parse(raw.toString())));
    wsB.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "Thanh",
        region: "quoc-hoc",
        sessionToken: forceJson.sessionToken,
      }),
    );

    const welcomeB = await new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error("wsB welcome timeout")), 2000);
      const poll = () => {
        const msg = inboxB.find((m) => m.type === "welcome");
        if (msg) {
          clearTimeout(deadline);
          resolve(msg);
        } else {
          setTimeout(poll, 10);
        }
      };
      poll();
    });
    assert.equal(welcomeB.profile?.id, guest.account.id);
    assert.equal(app.room.players.size, 1);

    wsB.close(1000);
    await once(wsB, "close");
  } finally {
    await app.close();
  }
});

test("Worker HueOnlineRoomController rejects invalidated sessionToken join with SESSION_REPLACED / 4009", async () => {
  const db = new DatabaseSync(":memory:");
  let now = 50_000;
  const controller = new HueOnlineRoomController({
    env: { RESTORE_PEPPER: "worker-pepper" },
    sql: createDurableSqlAdapter(db),
    now: () => now,
    WebSocketPairImpl: MockWebSocketPair,
    createWebSocketResponse: (client) => ({ status: 101, webSocket: client }),
  });

  const env = {
    RESTORE_PEPPER: "worker-pepper",
    HUE_ROOM: {
      idFromName: (name) => name,
      get: () => ({ fetch: (req) => controller.fetch(req) }),
    },
  };

  try {
    const guestRes = await handleWorkerRequest(
      new Request("https://travel-hue.thanhtran-470.workers.dev/api/account/guest", {
        method: "POST",
        headers: {
          host: "travel-hue.thanhtran-470.workers.dev",
          origin: "https://travel-hue.thanhtran-470.workers.dev",
          "content-type": "application/json",
        },
        body: JSON.stringify({ name: "Thanh", selectedAvatar: "boy" }),
      }),
      env,
    );
    const guest = await guestRes.json();

    const wsARes = await handleWorkerRequest(
      new Request("https://travel-hue.thanhtran-470.workers.dev/online", {
        headers: {
          host: "travel-hue.thanhtran-470.workers.dev",
          origin: "https://travel-hue.thanhtran-470.workers.dev",
          upgrade: "websocket",
        },
      }),
      env,
    );
    const wsA = wsARes.webSocket;
    const inboxA = [];
    let closedA = null;
    wsA.addEventListener("message", (e) => inboxA.push(JSON.parse(e.data)));
    wsA.addEventListener("close", (e) => {
      closedA = e.code;
    });
    wsA.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "Thanh",
        region: "quoc-hoc",
        sessionToken: guest.sessionToken,
      }),
    );

    const welcomeA = await new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error("worker wsA welcome timeout")), 2000);
      const poll = () => {
        const msg = inboxA.find((m) => m.type === "welcome");
        if (msg) {
          clearTimeout(deadline);
          resolve(msg);
        } else {
          setTimeout(poll, 10);
        }
      };
      poll();
    });

    // Browser B restores with force: true
    const confirmRes = await handleWorkerRequest(
      new Request("https://travel-hue.thanhtran-470.workers.dev/api/account/restore", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ restoreCode: guest.restoreCode }),
      }),
      env,
    );
    const confirmJson = await confirmRes.json();
    assert.equal(confirmJson.requiresConfirm, true);

    const restoreRes = await handleWorkerRequest(
      new Request("https://travel-hue.thanhtran-470.workers.dev/api/account/restore", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ restoreCode: guest.restoreCode, force: true }),
      }),
      env,
    );
    assert.equal(restoreRes.status, 200);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(closedA, 4009);
    assert.equal(controller.room.players.size, 0);

    // Old client attempts reconnect with old sessionToken -> rejected with 4009
    const wsOldRes = await handleWorkerRequest(
      new Request("https://travel-hue.thanhtran-470.workers.dev/online", {
        headers: {
          host: "travel-hue.thanhtran-470.workers.dev",
          origin: "https://travel-hue.thanhtran-470.workers.dev",
          upgrade: "websocket",
        },
      }),
      env,
    );
    const wsOld = wsOldRes.webSocket;
    const inboxOld = [];
    let closedOld = null;
    wsOld.addEventListener("message", (e) => inboxOld.push(JSON.parse(e.data)));
    wsOld.addEventListener("close", (e) => {
      closedOld = e.code;
    });
    wsOld.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "Thanh",
        region: "quoc-hoc",
        token: welcomeA.token,
        sessionToken: guest.sessionToken,
      }),
    );

    const deadline = Date.now() + 2000;
    while (closedOld === null && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 10));
    }
    assert.equal(closedOld, 4009);
    assert.equal(inboxOld.find((m) => m.type === "error")?.code, "SESSION_REPLACED");
    assert.equal(controller.room.players.size, 0);
  } finally {
    controller.stopLoops();
    db.close();
  }
});


