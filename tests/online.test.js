import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { WebSocket } from "ws";
import { Room } from "../server/Room.js";
import { SqliteAccountStore } from "../server/progression/AccountStore.js";
import { BicycleMotion } from "../src/core/vehicle/BicycleMotion.js";
import {
  createGameServer,
  isAllowedOrigin,
} from "../server/index.js";
import {
  cleanPlayerName,
  PROTOCOL_VERSION,
} from "../src/core/network/protocol.js";
import {
  probeOnlineAvailability,
  resetOnlineProbeCache,
  resolveOnlineEndpoints,
} from "../src/core/network/endpoint.js";
import { OnlineClient } from "../src/core/network/OnlineClient.js";
import { OnlineSession } from "../src/core/network/OnlineSession.js";
import {
  HueOnlineRoomController,
  handleWorkerRequest,
} from "../worker/roomController.js";
const region = {
  path: [
    [0, 0],
    [0, 100],
  ],
  radius: 10,
  extensions: [],
};
const areas = new Map(
  ["a", "b"].map((id) => [id, { spawn: { x: 0, z: 0, heading: 0 }, region }]),
);
const join = (room, name = "Cún", extra = {}) => {
  const messages = [];
  const { accountData, ...msgExtra } = extra;
  const result = room.join(
    { version: PROTOCOL_VERSION, name, region: "a", ...msgExtra },
    (m) => messages.push(structuredClone(m)),
    accountData ? { accountData } : undefined,
  );
  return { ...result, messages };
};
const move = (p, seq, x, z, speed = 3) => ({
  seq,
  region: p.region,
  x,
  z,
  y: 0,
  heading: 0,
  lean: 0,
  speed,
});

test("name is plain bounded Unicode text; room counts reserved slots and expires them", () => {
  assert.equal(cleanPlayerName("  <Cún>\n con  "), "Cún con");
  assert.equal(Array.from(cleanPlayerName("😀".repeat(30))).length, 18);
  let now = 0;
  const room = new Room(areas, { now: () => now, reconnectMs: 15000 });
  const players = Array.from({ length: 10 }, () => join(room).player);
  assert.equal(new Set(players.map((p) => p.color)).size, 10);
  assert.equal(join(room).error, "FULL");
  room.disconnect(players[0]);
  assert.equal(join(room).error, "FULL");
  const resumed = join(room, "Cún nối lại", { token: players[0].token });
  assert.equal(resumed.player.id, players[0].id);
  assert.equal(room.players.size, 10);
  assert.equal(
    join(room, "duplicate", { token: players[0].token }).error,
    "SESSION",
  );
  room.disconnect(players[0]);
  now = 15001;
  room.expire();
  assert.equal(room.players.size, 9);
  assert.ok(join(room).player);
  room.disconnect(players[1], true);
  assert.equal(room.players.size, 9);

  // Region "b" allows up to 10 players independently even while region "a" has 9+ players
  const regionBPlayers = Array.from({ length: 10 }, (_, idx) =>
    join(room, `B-${idx}`, { region: "b" }).player,
  );
  assert.equal(regionBPlayers.filter(Boolean).length, 10);
  assert.equal(join(room, "B-overflow", { region: "b" }).error, "FULL");
  assert.equal(room.summary().regions.b, 10);
});
test("server rejects disabled areas, invalid poses and impossible movement", () => {
  let now = 0;
  const room = new Room(areas, { now: () => now });
  assert.equal(join(room, "Cún", { region: "disabled" }).error, "AREA");
  const { player: p, messages } = join(room);
  room.state(p, move(p, 0, 0, 500));
  assert.equal(p.z, 0);
  assert.equal(messages.at(-1).type, "correct");
  now = 100;
  room.state(p, move(p, 1, 0, 0.5));
  assert.equal(p.z, 0.5);
  room.state(p, move(p, 2, NaN, 1));
  assert.equal(p.z, 0.5);
  room.state(p, move(p, 3, 30, 0.5));
  assert.equal(p.x, 0);
  room.region(p, "disabled");
  assert.equal(p.region, "a");
  room.region(p, "b");
  assert.equal(p.region, "b");
  assert.equal(p.ready, false);
});
test("delayed and batched running updates keep position while teleport and speed limits remain enforced", () => {
  let now = 0;
  const room = new Room(areas, { now: () => now });
  const { player: p, messages } = join(room);
  now = 800;
  room.state(p, move(p, 1, 0, 4.4, 5.5));
  assert.equal(p.z, 4.4, "800ms delayed running must not reset to spawn");
  assert.equal(messages.filter(m => m.type === 'correct').length, 0);
  // Six state packets can arrive in the same server turn after a short stall.
  for (let i = 1; i <= 6; i++) room.state(p, move(p, i + 1, 0, 4.4 + i * 0.275, 5.5));
  assert.equal(p.z, 6.050000000000001);
  const accepted = p.z;
  room.state(p, move(p, 8, 0, 50, 5.5));
  assert.equal(p.z, accepted);assert.equal(messages.at(-1).type, 'correct');
  room.state(p, move(p, 9, 0, accepted + 0.1, 30));
  assert.equal(p.z, accepted, "excessive claimed speed stays rejected");
  now += 60_000;
  room.state(p, move(p, 10, 0, 80, 5.5));
  assert.equal(p.z, accepted, "idle time cannot accumulate unlimited movement credit");
});

test("one server collision stops both players, has cooldown, and never crosses regions", () => {
  let now = 0;
  const room = new Room(areas, { now: () => now });
  const a = join(room, "A"),
    b = join(room, "B");
  Object.assign(a.player, {
    x: 0,
    z: 0,
    ready: true,
    activeAt: 3000,
    immuneUntil: 0,
  });
  Object.assign(b.player, {
    x: 0,
    z: 1.3,
    speed: 3,
    ready: true,
    activeAt: 3000,
    immuneUntil: 0,
  });
  now = 3000;
  room.state(a.player, move(a.player, 0, 0, 0.5));
  const collision = a.messages.find((m) => m.type === "collision");
  assert.ok(collision);
  assert.equal(
    b.messages.find((m) => m.type === "collision").eventId,
    collision.eventId,
  );
  assert.equal(a.player.speed, 0);
  assert.equal(b.player.speed, 0);
  room.state(a.player, move(a.player, 1, 0, 0.6));
  assert.equal(a.player.z, 0);
  assert.equal(a.messages.filter((m) => m.type === "collision").length, 1);
  now = 7000;
  Object.assign(b.player, { region: "b", immuneUntil: 0, activeAt: now });
  room.state(a.player, move(a.player, 2, 0, 0.5));
  assert.equal(a.messages.filter((m) => m.type === "collision").length, 1);
});
test('background rider stays visible and collidable; only region loading hides it', () => {
  let now = 0;
  const room = new Room(areas, { now: () => now });
  const a = join(room, 'Trước'), b = join(room, 'Sau');
  Object.assign(a.player, { x: 0, z: 0, ready: true, activeAt: 0, immuneUntil: 0 });
  Object.assign(b.player, { x: 0, z: 1.3, speed: 3, ready: true, activeAt: 0, immuneUntil: 0 });
  room.pause(b.player, 'background');
  assert.equal(b.player.ready, true);
  assert.equal(b.player.speed, 0);
  assert.equal(room.publicPlayer(b.player).paused, true);
  now = 4000;
  room.state(a.player, move(a.player, 0, 0, .5));
  assert.ok(a.messages.some(m => m.type === 'collision'));
  assert.equal(b.player.ready, true);
  now = 8000;
  room.state(b.player, move(b.player, 0, 0, 1.3, 0));
  assert.equal(b.player.paused, false);
  assert.equal(b.player.ready, true);
  room.pause(b.player, 'region');
  assert.equal(b.player.ready, false);
});

function nextMessage(ws, type) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off("message", onMessage);
      reject(new Error(`Timeout ${type}`));
    }, 5000);
    function onMessage(data) {
      const m = JSON.parse(data);
      if (m.type === type) {
        clearTimeout(timer);
        ws.off("message", onMessage);
        resolve(m);
      }
    }
    ws.on("message", onMessage);
  });
}
test("real WebSocket: 10 joins, client 11 rejected, leaving frees slot, resume works", async () => {
  const app = await createGameServer();
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const url = `ws://127.0.0.1:${app.server.address().port}/online`,
    sockets = [];
  const connect = async (name, token) => {
    const ws = new WebSocket(url);
    sockets.push(ws);
    await once(ws, "open");
    const result = nextMessage(ws, "welcome");
    ws.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name,
        region: "quoc-hoc",
        token,
      }),
    );
    return { ws, welcome: await result };
  };
  try {
    const entries = [];
    for (let i = 0; i < 10; i++) entries.push(await connect(`Cún ${i}`));
    assert.equal(app.room.players.size, 10);
    const extra = new WebSocket(url);
    sockets.push(extra);
    await once(extra, "open");
    const rejected = nextMessage(extra, "error");
    extra.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "11",
        region: "quoc-hoc",
      }),
    );
    assert.equal((await rejected).code, "FULL");
    const first = entries[0];
    const closed = once(first.ws, "close");
    first.ws.close(1000);
    await closed;
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(app.room.players.size, 9);
    const replacement = await connect("Người mới");
    assert.ok(replacement.welcome.id);
    const second = entries[1];
    const lost = once(second.ws, "close");
    second.ws.terminate();
    await lost;
    await new Promise((r) => setTimeout(r, 30));
    const resumed = await connect("Cún nối lại", second.welcome.token);
    assert.equal(resumed.welcome.id, second.welcome.id);
    assert.equal(app.room.players.size, 10);
  } finally {
    for (const ws of sockets) ws.terminate();
    await app.close();
  }
});
test("WebSocket accepts proxied X-Forwarded-Host and configured allowedOrigins, rejects foreign origin", async () => {
  const app = await createGameServer();
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const url = `ws://127.0.0.1:${app.server.address().port}/online`;
  try {
    const proxied = new WebSocket(url, {
      headers: {
        host: "localhost:3000",
        origin: "https://preview.example.run.app",
        "x-forwarded-host": "preview.example.run.app",
      },
    });
    await once(proxied, "open");
    const welcome = nextMessage(proxied, "welcome");
    proxied.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "ProxyUser",
        region: "quoc-hoc",
      }),
    );
    assert.ok((await welcome).id);
    proxied.close(1000);

    const rejected = new WebSocket(url, {
      headers: {
        host: "localhost:3000",
        origin: "https://evil.example",
        "x-forwarded-host": "preview.example.run.app",
      },
    });
    const [err] = await once(rejected, "error");
    assert.ok(err);
  } finally {
    await app.close();
  }
});

test("token reconnect resets seq so reloaded player becomes ready and visible to other players", () => {
  let now = 1000;
  const room = new Room(areas, { now: () => now, reconnectMs: 15000 });
  const a = join(room, "Người chơi A");
  const b = join(room, "Người chơi B");

  now += 500;
  room.state(a.player, move(a.player, 50, 0, 1.5, 4));
  room.state(b.player, move(b.player, 1, 0, 4.0, 4));
  assert.equal(a.player.ready, true);
  assert.equal(a.player.seq, 50);

  room.disconnect(a.player);
  now += 1000;
  const resumed = join(room, "Người chơi A", { token: a.player.token });
  assert.equal(resumed.player.id, a.player.id);
  assert.equal(resumed.player.seq, -1);
  assert.equal(resumed.messages[0]?.type, "welcome");

  now += 100;
  room.state(resumed.player, move(resumed.player, 1, 0, 2.0, 4));
  assert.equal(resumed.player.ready, true);
  assert.equal(resumed.player.seq, 1);
  assert.equal(resumed.player.z, 2.0);

  room.snapshot();
  const bSnap = b.messages.filter((m) => m.type === "snapshot").at(-1);
  const aInSnap = bSnap.players.find((p) => p.id === a.player.id);
  assert.equal(aInSnap?.ready, true);
  assert.equal(aInSnap?.z, 2.0);
});

test("resolveOnlineEndpoints normalizes https/wss/same-origin URLs and runtime overrides cleanly", () => {
  const sameOrigin = resolveOnlineEndpoints({
    runtimeUrl: "",
    envUrl: "",
    configEndpoint: "",
    configPath: "/online",
    locationLike: {
      protocol: "https:",
      host: "travel-hue.thanhtran-470.workers.dev",
      origin: "https://travel-hue.thanhtran-470.workers.dev",
    },
  });
  assert.equal(
    sameOrigin.wsUrl,
    "wss://travel-hue.thanhtran-470.workers.dev/online",
  );
  assert.equal(
    sameOrigin.healthUrl,
    "https://travel-hue.thanhtran-470.workers.dev/health",
  );

  const httpsConfigured = resolveOnlineEndpoints({
    runtimeUrl: "",
    envUrl: "https://api.example.com/",
    configPath: "/online",
  });
  assert.equal(httpsConfigured.wsUrl, "wss://api.example.com/online");
  assert.equal(httpsConfigured.healthUrl, "https://api.example.com/health");

  const customPath = resolveOnlineEndpoints({
    runtimeUrl: "wss://game.example.org/ws",
    envUrl: "https://ignored.example.com",
    configPath: "/online",
  });
  assert.equal(customPath.wsUrl, "wss://game.example.org/ws");
  assert.equal(customPath.healthUrl, "https://game.example.org/health");

  const unsafe = resolveOnlineEndpoints({
    runtimeUrl: "javascript:alert(1)",
    configPath: "/online",
  });
  assert.equal(unsafe.wsUrl, "");
});

test("isAllowedOrigin accepts proxy headers, default ports, ALLOWED_ORIGINS env, and Cloudflare origin while rejecting unknown origins", () => {
  const baseConfig = {
    allowedOrigins: [
      "https://travel-hue.ai.studio",
      "https://travel-hue.thanhtran-470.workers.dev",
    ],
  };

  assert.equal(
    isAllowedOrigin(
      {
        headers: {
          host: "backend.internal:8080",
          forwarded: 'for=1.2.3.4;proto=https;host="hue-custom.example.com"',
          origin: "https://hue-custom.example.com",
        },
      },
      baseConfig,
      {},
    ),
    true,
  );

  assert.equal(
    isAllowedOrigin(
      {
        headers: {
          host: "hue.example.com:443",
          origin: "https://hue.example.com",
        },
      },
      baseConfig,
      {},
    ),
    true,
  );

  assert.equal(
    isAllowedOrigin(
      {
        headers: {
          host: "localhost:3000",
          origin: "https://travel-hue.thanhtran-470.workers.dev",
        },
      },
      baseConfig,
      {},
    ),
    true,
  );

  assert.equal(
    isAllowedOrigin(
      {
        headers: {
          host: "localhost:3000",
          origin: "https://staging.my-domain.workers.dev",
        },
      },
      baseConfig,
      { ALLOWED_ORIGINS: "https://*.workers.dev" },
    ),
    true,
  );

  assert.equal(
    isAllowedOrigin(
      {
        headers: {
          host: "localhost:3000",
          origin: "https://evil.example",
        },
      },
      baseConfig,
      { ALLOWED_ORIGINS: "https://*.workers.dev" },
    ),
    false,
  );
});

test("WebSocket trailing slash path and /health CORS headers work across allowed origins", async () => {
  const app = await createGameServer();
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const port = app.server.address().port;
  const baseHttp = `http://127.0.0.1:${port}`;
  const wsTrailing = `ws://127.0.0.1:${port}/online/`;
  try {
    const allowedHealth = await fetch(`${baseHttp}/health`, {
      headers: {
        origin: "https://travel-hue.thanhtran-470.workers.dev",
      },
    });
    assert.equal(allowedHealth.status, 200);
    assert.equal(
      allowedHealth.headers.get("access-control-allow-origin"),
      "https://travel-hue.thanhtran-470.workers.dev",
    );

    const foreignHealth = await fetch(`${baseHttp}/health`, {
      headers: { origin: "https://evil.example" },
    });
    assert.equal(foreignHealth.status, 200);
    assert.equal(foreignHealth.headers.get("access-control-allow-origin"), null);

    const ws = new WebSocket(wsTrailing, {
      headers: {
        origin: "https://travel-hue.thanhtran-470.workers.dev",
      },
    });
    await once(ws, "open");
    const welcome = nextMessage(ws, "welcome");
    ws.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "CFPlayer",
        region: "quoc-hoc",
      }),
    );
    assert.ok((await welcome).id);
    ws.close(1000);
  } finally {
    await app.close();
  }
});

test("probeOnlineAvailability detects static HTML SPA fallback vs real JSON online server", async () => {
  resetOnlineProbeCache();
  const staticProbe = await probeOnlineAvailability("https://travel-hue.thanhtran-470.workers.dev/health", {
    useCache: false,
    fetchImpl: async () =>
      new Response("<!doctype html><html></html>", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
  });
  assert.equal(staticProbe.available, false);
  assert.equal(staticProbe.summary, null);

  const liveProbe = await probeOnlineAvailability("https://travel-hue.example/health", {
    useCache: false,
    fetchImpl: async () =>
      new Response(JSON.stringify({ ok: true, players: 3 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  });
  assert.equal(liveProbe.available, true);
  assert.equal(liveProbe.summary.players, 3);
});

test("Cloudflare Worker + Durable Object controller serves /health JSON, routes assets, and syncs WebSocket players", async () => {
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

  const controller = new HueOnlineRoomController({
    env: {},
    WebSocketPairImpl: MockWebSocketPair,
    createWebSocketResponse: (client) => ({ status: 101, webSocket: client }),
  });

  const env = {
    HUE_ROOM: {
      idFromName: (name) => name,
      get: () => ({ fetch: (req) => controller.fetch(req) }),
    },
    ASSETS: {
      fetch: async (req) =>
        new Response(`asset:${new URL(req.url).pathname}`, { status: 200 }),
    },
  };

  try {
    // Static asset goes to ASSETS
    const assetRes = await handleWorkerRequest(
      new Request("https://travel-hue.thanhtran-470.workers.dev/assets/app.js"),
      env,
    );
    assert.equal(await assetRes.text(), "asset:/assets/app.js");

    // Foreign origin on /online gets 403
    const badWsRes = await handleWorkerRequest(
      new Request("https://travel-hue.thanhtran-470.workers.dev/online", {
        headers: {
          host: "travel-hue.thanhtran-470.workers.dev",
          origin: "https://evil.example",
          upgrade: "websocket",
        },
      }),
      env,
    );
    assert.equal(badWsRes.status, 403);

    // Valid same-host WebSocket upgrade succeeds and welcomes player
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
        name: "WorkerHue",
        region: "quoc-hoc",
      }),
    );
    assert.equal(received[0]?.type, "welcome");
    assert.equal(received[0]?.player?.name, "WorkerHue");

    // /health returns live JSON room summary
    const healthRes = await handleWorkerRequest(
      new Request("https://travel-hue.thanhtran-470.workers.dev/health"),
      env,
    );
    assert.equal(healthRes.status, 200);
    assert.equal(
      healthRes.headers.get("content-type"),
      "application/json",
    );
    const summary = await healthRes.json();
    assert.equal(summary.ok, true);
    assert.equal(summary.players, 1);
    assert.equal(summary.regions["quoc-hoc"], 1);

    clientWs.close(1000);
  } finally {
    controller.stopLoops();
  }
});

function createSqlAdapter(db) {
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

test("reconnect resumes last validated pose across expiry and SQLite restart, while freshSpawn and out-of-region coords use spawn", async () => {
  let now = 1000;
  const db = new DatabaseSync(":memory:");
  const store = new SqliteAccountStore(createSqlAdapter(db), {
    pepper: "online-pose-resume-pepper",
    now: () => now,
  });
  const created = await store.createGuestAccount({
    name: "Thư",
    selectedAvatar: "boy",
  });
  assert.ok(created.account?.id);

  // 1. Live room recentPoses survives both reconnectMs expiration and intentional reload
  const room1 = new Room(areas, { now: () => now, reconnectMs: 5000 });
  const initialJoin = join(room1, "Thư", {
    accountData: { account: created.account },
  });
  assert.equal(initialJoin.player.x, 0);
  assert.equal(initialJoin.player.z, 0);

  now += 500;
  room1.state(initialJoin.player, {
    ...move(initialJoin.player, 1, 1.25, 3.5, 4),
    heading: 0.75,
  });
  now += 500;
  room1.state(initialJoin.player, {
    ...move(initialJoin.player, 2, 1.25, 7.25, 4),
    heading: 0.75,
  });
  assert.equal(initialJoin.player.z, 7.25);

  const exported = room1.exportPlayerProfile(initialJoin.player);
  assert.equal(exported.lastPose?.z, 7.25);
  await store.saveProgressionBatch([exported]);

  // Simulate disconnect + expiration beyond reconnectMs
  room1.disconnect(initialJoin.player, false);
  now += 6000;
  room1.expire();
  assert.equal(room1.players.size, 0);

  const resumedFromRecent = join(room1, "Thư", {
    token: initialJoin.player.token,
    freshSpawn: false,
    accountData: { account: created.account },
  });
  assert.equal(resumedFromRecent.player.z, 7.25);
  assert.equal(resumedFromRecent.player.x, 1.25);
  assert.equal(resumedFromRecent.messages[0]?.reconnected, true);

  // Explicit freshSpawn ignores saved pose and goes back to area.spawn
  room1.disconnect(resumedFromRecent.player, true);
  const explicitFresh = join(room1, "Thư", {
    token: resumedFromRecent.player.token,
    freshSpawn: true,
    accountData: { account: created.account },
  });
  assert.equal(explicitFresh.player.x, 0);
  assert.equal(explicitFresh.player.z, 0);
  assert.equal(explicitFresh.messages[0]?.reconnected, false);

  // 2. Fresh Room instance (simulating server/DO restart) resumes persisted SQLite lastPose
  const reloadedAccount = await store.getBySessionToken({
    sessionToken: created.sessionToken,
  });
  assert.equal(reloadedAccount.account.lastPose?.z, 7.25);

  const room2 = new Room(areas, { now: () => now, reconnectMs: 5000 });
  const afterRestart = join(room2, "Thư", {
    freshSpawn: false,
    accountData: reloadedAccount,
  });
  assert.equal(afterRestart.player.x, 1.25);
  assert.equal(afterRestart.player.z, 7.25);
  assert.equal(afterRestart.messages[0]?.reconnected, true);

  // Invalid out-of-region persisted lastPose falls back safely to spawn
  const badRestart = join(room2, "Thư", {
    freshSpawn: false,
    accountData: {
      account: {
        ...reloadedAccount.account,
        id: "acc-invalid-pose",
        lastPose: { region: "a", gameMode: "free-roam", x: 999, y: 0, z: 999, heading: 0 },
      },
    },
  });
  assert.equal(badRestart.player.x, 0);
  assert.equal(badRestart.player.z, 0);
});

test("same-account stale socket is cleanly replaced without SESSION error while unauthenticated duplicate fails", () => {
  let now = 1000;
  const room = new Room(areas, { now: () => now });
  const kickedEvents = [];
  const p1Msgs = [];
  const res1 = room.join(
    { version: PROTOCOL_VERSION, name: "Huy", region: "a" },
    (m) => p1Msgs.push(m),
    {
      accountData: { account: { id: "acc-same-1", level: 2, exp: 10, coins: 0 } },
      kick: (code, reason, opts) => kickedEvents.push({ code, reason, opts }),
    },
  );
  assert.ok(res1.player);
  now += 400;
  room.state(res1.player, move(res1.player, 1, 0, 3.2, 4));

  // Reconnect with same token & same authenticated account while old socket still attached
  const p2Msgs = [];
  const res2 = room.join(
    { version: PROTOCOL_VERSION, name: "Huy", region: "a", token: res1.player.token },
    (m) => p2Msgs.push(m),
    {
      accountData: { account: { id: "acc-same-1", level: 2, exp: 10, coins: 0 } },
      kick: () => {},
    },
  );
  assert.equal(res2.error, undefined);
  assert.equal(res2.player.id, res1.player.id);
  assert.equal(res2.player.z, 3.2);
  assert.equal(res2.player.evicted, false);
  assert.equal(kickedEvents.length, 1);
  assert.equal(kickedEvents[0].code, 4009);
  assert.equal(kickedEvents[0].opts?.evict, false);
});

test("BicycleMotion step and stepFoot handle dt <= 0 without returning NaN", () => {
  const bike = new BicycleMotion("bike");
  const bikeStep = bike.step(0, 0, 0, true);
  assert.deepEqual(bikeStep, { dx: 0, dz: 0 });
  assert.equal(Number.isFinite(bike.speed), true);
  assert.equal(Number.isFinite(bike.heading), true);

  const foot = new BicycleMotion("foot");
  const footStep = foot.step(0, 0, 0, true);
  assert.deepEqual(footStep, { dx: 0, dz: 0 });
  assert.equal(Number.isFinite(foot.speed), true);
  assert.equal(Number.isFinite(foot.heading), true);
});
test("probeOnlineAvailability never poisons cache on warmup HTML/503 and /api/account/me flushes live EXP without waiting 90s", async () => {
  resetOnlineProbeCache();
  let calls = 0;
  const flakyFetch = async () => {
    calls++;
    if (calls === 1) {
      return new Response("<html><body>Warmup starting...</body></html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    }
    if (calls === 2) {
      return new Response("Starting", { status: 503 });
    }
    return new Response(JSON.stringify({ ok: true, players: 2 }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  const p1 = await probeOnlineAvailability("https://cache-recovery.example/health", {
    useCache: true,
    fetchImpl: flakyFetch,
  });
  assert.equal(p1.available, false);
  assert.equal(p1.transient, true);

  const p2 = await probeOnlineAvailability("https://cache-recovery.example/health", {
    useCache: true,
    fetchImpl: flakyFetch,
  });
  assert.equal(p2.available, false);
  assert.equal(p2.transient, true);

  const p3 = await probeOnlineAvailability("https://cache-recovery.example/health", {
    useCache: true,
    fetchImpl: flakyFetch,
  });
  assert.equal(p3.available, true);
  assert.equal(p3.summary.players, 2);

  // Verify live non-level-up EXP flushes cleanly when /api/account/me is called and on WS close
  const db = new DatabaseSync(":memory:");
  const sqlAdapter = {
    exec(query, ...params) {
      const trimmed = query.trim();
      if (params.length === 0 && trimmed.includes(";") && !/^(SELECT|WITH|PRAGMA)\b/i.test(trimmed)) {
        db.exec(trimmed);
        return [];
      }
      const stmt = db.prepare(trimmed);
      if (/^(SELECT|WITH|PRAGMA)\b/i.test(trimmed)) return stmt.all(...params);
      stmt.run(...params);
      return [];
    },
  };
  let now = 1000;
  const accountStore = new SqliteAccountStore(sqlAdapter, {
    pepper: "probe-flush-test",
    now: () => now,
  });
  const app = await createGameServer({ now: () => now, accountStore });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const { port } = app.server.address();
  const baseHttp = `http://127.0.0.1:${port}`;
  const baseWs = `ws://127.0.0.1:${port}/online`;

  try {
    const createRes = await fetch(`${baseHttp}/api/account/guest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "TestPersist", selectedAvatar: "boy" }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();

    const ws = new WebSocket(baseWs);
    await once(ws, "open");
    const welcomePromise = nextMessage(ws, "welcome");
    ws.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "TestPersist",
        region: "quoc-hoc",
        avatar: "boy",
        sessionToken: created.sessionToken,
      }),
    );
    const welcome = await welcomePromise;
    const player = app.room.players.get(welcome.id);
    assert.ok(player);

    // Grant EXP without triggering a level-up (+35 EXP, +12 coins)
    app.room.grantProgression(player, {
      exp: 35,
      coins: 12,
      source: "orb",
      label: "Ngọc Di Sản",
    });

    // Immediately call GET /api/account/me BEFORE 90s batch timer -> must return 35 EXP & 12 coins!
    const meRes = await fetch(`${baseHttp}/api/account/me`, {
      headers: { Authorization: `Bearer ${created.sessionToken}` },
    });
    assert.equal(meRes.status, 200);
    const meData = await meRes.json();
    assert.equal(meData.account.level, 1);
    assert.equal(meData.account.exp, 35);
    assert.equal(meData.account.coins, 12);

    // Grant another +75 EXP (triggers Lv.2 with 10 EXP) and immediately close WS
    app.room.grantProgression(player, {
      exp: 75,
      coins: 8,
      source: "monster",
      label: "Chó thả rông",
    });
    ws.close(1000);
    await once(ws, "close");

    // Verify restore from a second browser gives Lv.2, 10 EXP, 20 coins and kicks/invalidates old token cleanly
    const restoreRes = await fetch(`${baseHttp}/api/account/restore`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ restoreCode: created.restoreCode, force: true }),
    });
    assert.equal(restoreRes.status, 200);
    const restored = await restoreRes.json();
    assert.equal(restored.account.level, 2);
    assert.equal(restored.account.exp, 10);
    assert.equal(restored.account.coins, 20);

    const staleMeRes = await fetch(`${baseHttp}/api/account/me`, {
      headers: { Authorization: `Bearer ${created.sessionToken}` },
    });
    assert.equal(staleMeRes.status, 401);
  } finally {
    await app.close();
    db.close();
  }
});

test("isAllowedOrigin allows matching AI Studio ais-pre/ais-dev sibling while rejecting unrelated run.app origins", () => {
  const env = {
    APP_URL:
      "https://ais-dev-kxeaidwcnwdup6iyjnhp52-145972611485.asia-northeast1.run.app",
  };
  assert.equal(
    isAllowedOrigin(
      {
        headers: {
          host: "localhost:3000",
          origin:
            "https://ais-pre-kxeaidwcnwdup6iyjnhp52-145972611485.asia-northeast1.run.app",
        },
      },
      {},
      env,
    ),
    true,
  );
  assert.equal(
    isAllowedOrigin(
      {
        headers: {
          host: "localhost:3000",
          origin:
            "https://ais-pre-otherapp123-999999999999.asia-northeast1.run.app",
        },
      },
      {},
      env,
    ),
    false,
  );
});

test("OnlineClient emits UNAVAILABLE even with a saved token after retry exhaustion so solo movement is never locked", async () => {
  const prevWebSocket = globalThis.WebSocket;
  const prevFetch = globalThis.fetch;
  const prevLocation = globalThis.location;
  const prevDocument = globalThis.document;
  const prevAddEventListener = globalThis.addEventListener;
  const prevRemoveEventListener = globalThis.removeEventListener;

  class FailingWebSocket {
    static OPEN = 1;
    constructor() {
      this.readyState = 0;
      setTimeout(() => {
        this.readyState = 3;
        this.onclose?.({ code: 1006, reason: "" });
      }, 10);
    }
    send() {}
    close() {
      this.readyState = 3;
    }
  }

  globalThis.WebSocket = FailingWebSocket;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ ok: true, players: 0 }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  globalThis.location = {
    protocol: "https:",
    host: "ais-pre-test-123.asia-northeast1.run.app",
  };
  globalThis.document = {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};

  try {
    const client = new OnlineClient("Cún", "quoc-hoc", "boy", "saved-token-123");
    const unavailablePromise = new Promise((resolve) => {
      client.addEventListener("error", (ev) => {
        if (ev.detail?.code === "UNAVAILABLE") resolve(ev.detail);
      });
    });
    await client.connect();
    const err = await unavailablePromise;
    assert.equal(err.code, "UNAVAILABLE");
    assert.equal(client.status, "error");
    assert.equal(client.stopped, true);
  } finally {
    globalThis.WebSocket = prevWebSocket;
    globalThis.fetch = prevFetch;
    globalThis.location = prevLocation;
    globalThis.document = prevDocument;
    globalThis.addEventListener = prevAddEventListener;
    globalThis.removeEventListener = prevRemoveEventListener;
  }
});

test("OnlineSession unlocks awaitingRegion and switches to solo cleanly on error or fallbackToSolo", () => {
  const prevDocument = globalThis.document;
  const prevAddEventListener = globalThis.addEventListener;
  const prevRemoveEventListener = globalThis.removeEventListener;
  const prevConnect = OnlineClient.prototype.connect;

  globalThis.document = {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  OnlineClient.prototype.connect = function () {
    this.status = "connected";
    this.hasJoined = true;
  };

  try {
    const mockGame = {
      scene: { add() {} },
      world: { region: { id: "quoc-hoc" } },
      bike: { avatarId: "boy", motion: { speed: 0 } },
      input: { reset() {} },
      combat: { reset() {} },
      monsters: { onRegionChanged() {} },
      charms: { onRegionChanged() {} },
      expOrbs: { onRegionChanged() {} },
      session: { mode: "online" },
      onlinePending: true,
    };
    const panel = { status() {}, snapshot() {}, fallback() {}, remove() {} };
    const session = new OnlineSession(mockGame, "Tester", panel, []);
    mockGame.online = session;
    session.pauseRegion();
    assert.equal(session.canMove, false);

    session.client.emit("error", {
      type: "error",
      code: "FULL",
      message: "Khu vực này đã đủ 10 người.",
    });
    assert.equal(session.awaitingRegion, false);
    assert.equal(mockGame.online, null);
    assert.equal(mockGame.onlinePending, false);
    assert.equal(mockGame.session.mode, "explore");
  } finally {
    OnlineClient.prototype.connect = prevConnect;
    globalThis.document = prevDocument;
    globalThis.addEventListener = prevAddEventListener;
    globalThis.removeEventListener = prevRemoveEventListener;
  }
});

test("probeOnlineAvailability reports unavailable on offline, network error, and timeout instead of faking availability", async () => {
  resetOnlineProbeCache();
  const prevNavigator = globalThis.navigator;
  try {
    Object.defineProperty(globalThis, "navigator", {
      value: { onLine: false },
      configurable: true,
    });
    const offlineProbe = await probeOnlineAvailability(
      "https://offline.example/health",
      {
        useCache: false,
        fetchImpl: async () => {
          throw new Error("should not fetch when offline");
        },
      },
    );
    assert.equal(offlineProbe.available, false);
    assert.equal(offlineProbe.reason, "offline");
    assert.equal(offlineProbe.transient, false);

    Object.defineProperty(globalThis, "navigator", {
      value: { onLine: true },
      configurable: true,
    });
    const unreachableProbe = await probeOnlineAvailability(
      "https://unreachable.example/health",
      {
        useCache: false,
        fetchImpl: async () => {
          throw new TypeError("Failed to fetch");
        },
      },
    );
    assert.equal(unreachableProbe.available, false);
    assert.equal(unreachableProbe.reason, "unreachable");
    assert.equal(unreachableProbe.transient, true);

    const abortProbe = await probeOnlineAvailability(
      "https://timeout.example/health",
      {
        useCache: false,
        fetchImpl: async () => {
          const err = new Error("The operation was aborted");
          err.name = "AbortError";
          throw err;
        },
      },
    );
    assert.equal(abortProbe.available, false);
    assert.equal(abortProbe.reason, "timeout");
    assert.equal(abortProbe.transient, true);
  } finally {
    if (prevNavigator === undefined) {
      delete globalThis.navigator;
    } else {
      Object.defineProperty(globalThis, "navigator", {
        value: prevNavigator,
        configurable: true,
      });
    }
  }
});

test("OnlineClient handles stalled WebSocket handshake without onclose via fallback timer and emits UNAVAILABLE", async () => {
  const prevWebSocket = globalThis.WebSocket;
  const prevFetch = globalThis.fetch;
  const prevLocation = globalThis.location;
  const prevDocument = globalThis.document;
  const prevSetTimeout = globalThis.setTimeout;
  const prevAddEventListener = globalThis.addEventListener;
  const prevRemoveEventListener = globalThis.removeEventListener;

  let closeCalls = 0;
  class SilentStallWebSocket {
    static OPEN = 1;
    constructor() {
      this.readyState = 0;
    }
    send() {}
    close() {
      closeCalls++;
      // Intentionally do not fire onclose to verify fallbackCloseTimer
    }
  }

  globalThis.WebSocket = SilentStallWebSocket;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ ok: true, players: 0 }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  globalThis.location = {
    protocol: "https:",
    host: "ais-pre-stall-test.asia-northeast1.run.app",
  };
  globalThis.document = {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  // Compress long timers while keeping short ordering intact
  globalThis.setTimeout = (fn, ms, ...args) =>
    prevSetTimeout(fn, ms >= 1000 ? 15 : ms, ...args);

  try {
    const client = new OnlineClient("Cún", "quoc-hoc", "boy");
    const unavailablePromise = new Promise((resolve) => {
      client.addEventListener("error", (ev) => {
        if (ev.detail?.code === "UNAVAILABLE") resolve(ev.detail);
      });
    });
    await client.connect();
    const err = await unavailablePromise;
    assert.equal(err.code, "UNAVAILABLE");
    assert.equal(closeCalls, 1);
    assert.equal(client.status, "error");
    assert.equal(client.stopped, true);
  } finally {
    globalThis.setTimeout = prevSetTimeout;
    globalThis.WebSocket = prevWebSocket;
    globalThis.fetch = prevFetch;
    globalThis.location = prevLocation;
    globalThis.document = prevDocument;
    globalThis.addEventListener = prevAddEventListener;
    globalThis.removeEventListener = prevRemoveEventListener;
  }
});

test("OnlineSession falls back to solo and restores pose on pre-join fatal errors while preserving SESSION_REPLACED", () => {
  const prevDocument = globalThis.document;
  const prevAddEventListener = globalThis.addEventListener;
  const prevRemoveEventListener = globalThis.removeEventListener;
  const prevConnect = OnlineClient.prototype.connect;

  globalThis.document = {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  OnlineClient.prototype.connect = function () {
    this.status = "connecting";
    this.hasJoined = false;
  };

  try {
    let restoredPose = null;
    const mockGame = {
      scene: { add() {} },
      world: { region: { id: "quoc-hoc" } },
      bike: { avatarId: "boy", motion: { speed: 0 } },
      input: { reset() {} },
      combat: { reset() {} },
      monsters: { onRegionChanged() {} },
      charms: { onRegionChanged() {} },
      expOrbs: { onRegionChanged() {} },
      session: {
        mode: "online",
        restored: true,
        region: "quoc-hoc",
        pose: { x: 12, y: 0.5, z: -8, heading: 1.2 },
      },
      setPose(x, z, heading, y) {
        restoredPose = { x, z, heading, y };
      },
      onlinePending: true,
    };
    const panel = { status() {}, snapshot() {}, fallback() {}, remove() {} };

    // 1. Pre-join fatal error (e.g. SESSION/VERSION) must trigger solo fallback and restore saved pose
    const s1 = new OnlineSession(mockGame, "Tester", panel, []);
    mockGame.online = s1;
    s1.client.stopped = true;
    s1.client.status = "error";
    s1.client.emit("error", {
      type: "error",
      code: "VERSION",
      message: "Phiên bản trò chơi đã cập nhật.",
    });
    assert.equal(s1.disposed, true);
    assert.equal(mockGame.online, null);
    assert.equal(mockGame.onlinePending, false);
    assert.equal(mockGame.session.mode, "explore");
    assert.deepEqual(restoredPose, { x: 12, z: -8, heading: 1.2, y: 0.5 });

    // 2. SESSION_REPLACED must invoke onSessionReplaced instead of fallbackToSolo
    let replacedDetail = null;
    let fallbackCalled = false;
    mockGame.session.mode = "online";
    const s2 = new OnlineSession(
      mockGame,
      "Tester",
      {
        status() {},
        snapshot() {},
        fallback() {
          fallbackCalled = true;
        },
        remove() {},
      },
      [],
      {
        onSessionReplaced: (detail) => {
          replacedDetail = detail;
        },
      },
    );
    mockGame.online = s2;
    s2.client.emit("error", {
      type: "error",
      code: "SESSION_REPLACED",
      message: "Đăng nhập nơi khác",
    });
    assert.equal(s2.disposed, true);
    assert.equal(replacedDetail?.code, "SESSION_REPLACED");
    assert.equal(fallbackCalled, false);
    assert.equal(mockGame.session.mode, "online");
  } finally {
    OnlineClient.prototype.connect = prevConnect;
    globalThis.document = prevDocument;
    globalThis.addEventListener = prevAddEventListener;
    globalThis.removeEventListener = prevRemoveEventListener;
  }
});

