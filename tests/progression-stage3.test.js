import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { WebSocket } from "ws";
import * as THREE from "three";
import { createGameServer } from "../server/index.js";
import { Room } from "../server/Room.js";
import { SqliteAccountStore } from "../server/progression/AccountStore.js";
import { HueOnlineRoomController } from "../worker/roomController.js";
import { createWorkerAreasMap } from "../worker/areasData.js";
import { PROTOCOL_VERSION } from "../src/core/network/protocol.js";
import {
  applyExpGain,
  AVATAR_MIN_LEVELS,
  expRequiredForLevel,
  getFirstUnlockedAvatarForLevel,
  getLevelTitle,
  getUnlockedAvatarsInLevelRange,
  isAvatarUnlockedForLevel,
} from "../src/core/progression/progressionCatalog.js";
import {
  generateRegionExpOrbs,
  ORB_TIERS,
} from "../src/core/world/expOrbs.js";
import {
  ExpOrbController,
  ExpOrbWorldView,
} from "../src/core/world/ExpOrbController.js";
import { createTagChaseRoomState } from "../src/modules/game-modes/tag-chase/serverRoomState.js";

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

async function waitFor(predicate, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = predicate();
    if (val) return val;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error("Timed out waiting for condition");
}

async function stepWsAlong(
  ws,
  player,
  {
    region,
    fromX,
    fromZ,
    toX,
    toZ,
    avatar = "boy",
    startSeq = 1,
    advanceClock,
  },
) {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(dist / 1.5));
  let seq = startSeq;
  for (let i = 1; i <= steps; i++) {
    advanceClock(200);
    const t = i / steps;
    const curSeq = seq++;
    ws.send(
      JSON.stringify({
        type: "state",
        seq: curSeq,
        region,
        x: fromX + dx * t,
        y: 0.25,
        z: fromZ + dz * t,
        heading: 0,
        speed: 4,
        lean: 0,
        avatar,
        stance: "run",
        jumpHeight: 0,
      }),
    );
    await waitFor(() => (player?.seq ?? -1) >= curSeq);
  }
  return seq;
}

test("progressionCatalog computes EXP curve, multi-level-ups, rank titles, and Lv.1-8 avatar unlocks", () => {
  assert.equal(expRequiredForLevel(1), 100);
  assert.equal(expRequiredForLevel(2), 180);
  assert.equal(expRequiredForLevel(3), 260);

  assert.equal(AVATAR_MIN_LEVELS.boy, 1);
  assert.equal(AVATAR_MIN_LEVELS.girl, 1);
  assert.equal(AVATAR_MIN_LEVELS.dog, 2);
  assert.equal(AVATAR_MIN_LEVELS.cat, 3);
  assert.equal(AVATAR_MIN_LEVELS["ao-dai-woman"], 5);
  assert.equal(AVATAR_MIN_LEVELS.cow, 6);
  assert.equal(AVATAR_MIN_LEVELS.buffalo, 7);
  assert.equal(AVATAR_MIN_LEVELS.scholar, 8);

  const gain = applyExpGain(
    { level: 1, exp: 50, coins: 10 },
    { expDelta: 300, coinsDelta: 25 },
  );
  // 50 + 300 = 350 -> -100 (Lv.2) = 250 -> -180 (Lv.3) = 70 EXP left
  assert.equal(gain.previousLevel, 1);
  assert.equal(gain.level, 3);
  assert.equal(gain.exp, 70);
  assert.equal(gain.nextLevelExp, 260);
  assert.equal(gain.coins, 35);
  assert.equal(gain.levelUp, true);
  assert.equal(gain.title, getLevelTitle(3));
  assert.deepEqual(
    gain.newlyUnlockedAvatars.map((a) => a.id),
    ["dog", "cat"],
  );

  assert.equal(isAvatarUnlockedForLevel("boy", 1), true);
  assert.equal(isAvatarUnlockedForLevel("dog", 1), false);
  assert.equal(isAvatarUnlockedForLevel("dog", 2), true);
  assert.equal(isAvatarUnlockedForLevel("scholar", 7), false);
  assert.equal(isAvatarUnlockedForLevel("scholar", 8), true);
  assert.equal(getFirstUnlockedAvatarForLevel(1), "boy");
  assert.equal(
    getUnlockedAvatarsInLevelRange(1, 8).map((a) => a.id).join(","),
    "dog,cat,cow,buffalo,scholar,ao-dai-woman",
  );
});

test("generateRegionExpOrbs and ExpOrbController spawn valid Heritage Orbs and use 2 InstancedMeshes cleanly", () => {
  const areasMap = createWorkerAreasMap();
  const qhArea = areasMap.get("quoc-hoc");
  const ttArea = areasMap.get("truong-tien");

  const qhOrbs = generateRegionExpOrbs(qhArea.region, {
    idPrefix: "qh-test",
    extraRoads: qhArea.roads,
  });
  const ttOrbs = generateRegionExpOrbs(ttArea.region, {
    idPrefix: "tt-test",
    extraRoads: ttArea.roads,
  });

  assert.ok(qhOrbs.length >= 25, `expected >=25 orbs in quoc-hoc, got ${qhOrbs.length}`);
  assert.ok(ttOrbs.length >= 12, `expected >=12 orbs in truong-tien, got ${ttOrbs.length}`);
  assert.ok(qhOrbs.length > ttOrbs.length);

  const ids = new Set();
  for (const orb of [...qhOrbs, ...ttOrbs]) {
    assert.ok(!ids.has(orb.id));
    ids.add(orb.id);
    assert.ok(Object.hasOwn(ORB_TIERS, orb.tier));
    assert.ok(Number.isFinite(orb.x) && Number.isFinite(orb.z) && Number.isFinite(orb.y));
    assert.ok(orb.exp > 0 && orb.coins > 0);
  }

  const scene = new THREE.Scene();
  const view = new ExpOrbWorldView(scene);
  try {
    const instancedCount = view.root.children.filter((c) => c.isInstancedMesh).length;
    assert.equal(instancedCount, 2);
    view.sync(qhOrbs);
    assert.equal(view.coreMesh.count, qhOrbs.length);
    assert.equal(view.ringMesh.count, qhOrbs.length);
    view.spawnPickupBurst(qhOrbs[0].x, qhOrbs[0].y, qhOrbs[0].z, qhOrbs[0].tier);
    view.update(0.016, 1.0, { x: qhOrbs[0].x, y: qhOrbs[0].y, z: qhOrbs[0].z });
  } finally {
    view.dispose();
  }

  const localGains = [];
  const fakeGame = {
    scene: new THREE.Scene(),
    sessionActive: true,
    bike: { position: new THREE.Vector3(qhOrbs[0].x, qhOrbs[0].y, qhOrbs[0].z) },
    world: {
      region: qhArea.region,
      renderRoads: qhArea.roads,
      canRide: () => true,
      groundAt: () => 0.25,
    },
    audio: { playOrbPickup() {} },
    handleLocalProgressionGain(payload) {
      localGains.push(payload);
    },
  };
  const controller = new ExpOrbController(fakeGame);
  try {
    controller.orbs = [{ ...qhOrbs[0] }, { ...qhOrbs[1], x: qhOrbs[0].x + 50, z: qhOrbs[0].z + 50 }];
    controller.worldView.sync(controller.orbs);
    controller.collectNearby();
    assert.equal(controller.orbs.length, 1);
    assert.equal(localGains.length, 1);
    assert.equal(localGains[0].exp, ORB_TIERS[qhOrbs[0].tier].exp);
  } finally {
    controller.dispose();
  }
});

test("Server progression enforces anti-cheat checks, level-up avatar unlocks, and immediate SQLite persistence across cold restarts", async () => {
  const db = new DatabaseSync(":memory:");
  let now = 100_000;
  const accountStore = new SqliteAccountStore(createDurableSqlAdapter(db), {
    pepper: "stage3-pepper",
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
    // 1. Create authenticated Lv.1 character account
    const guestRes = await fetch(`${baseHttp}/api/account/guest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Cố Đô Runner", selectedAvatar: "boy" }),
    });
    assert.equal(guestRes.status, 201);
    const created = await guestRes.json();
    assert.equal(created.account.level, 1);
    const { sessionToken, restoreCode } = created;

    // 2. Connect WS attempting locked avatar 'scholar' at Lv.1 -> clamped by Room.join
    ws = new WebSocket(baseWs);
    const received = [];
    ws.on("message", (buf) => {
      received.push(JSON.parse(buf.toString()));
    });
    await once(ws, "open");
    ws.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "Cố Đô Runner",
        region: "quoc-hoc",
        avatar: "scholar",
        sessionToken,
      }),
    );

    const welcome = await waitFor(() => received.find((m) => m.type === "welcome"));
    const orbMsg = await waitFor(() => received.find((m) => m.type === "exp_orbs"));
    assert.equal(welcome.player.avatar, "boy");
    assert.ok(Array.isArray(orbMsg.orbs) && orbMsg.orbs.length >= 20);

    // 3. Pick nearest orb outside 5.5m (close enough to reach in < 25 state packets so real WS rate limit stays happy)
    const internalPlayer = app.room.players.get(welcome.id);
    const orbsByDist = orbMsg.orbs
      .map((o) => ({ o, d: Math.hypot(o.x - welcome.player.x, o.z - welcome.player.z) }))
      .filter(({ d }) => d > 6 && d < 32)
      .sort((a, b) => a.d - b.d);
    const targetOrb = (orbsByDist[0] || { o: orbMsg.orbs[0] }).o;
    const farDist = Math.hypot(targetOrb.x - welcome.player.x, targetOrb.z - welcome.player.z);
    if (farDist > 5.5) {
      ws.send(JSON.stringify({ type: "pickup_orb", orbId: targetOrb.id }));
      await new Promise((r) => setTimeout(r, 40));
      assert.equal(
        received.filter((m) => m.type === "orb_pickup_ack").length,
        0,
      );
    }

    // 4. Move to orb AND attempt locked 'scholar' avatar in state -> still clamped while Lv.1
    await stepWsAlong(ws, internalPlayer, {
      region: "quoc-hoc",
      fromX: welcome.player.x,
      fromZ: welcome.player.z,
      toX: targetOrb.x,
      toZ: targetOrb.z,
      avatar: "scholar",
      startSeq: 1,
      advanceClock: (ms) => {
        now += ms;
      },
    });
    assert.ok(Math.hypot(internalPlayer.x - targetOrb.x, internalPlayer.z - targetOrb.z) < 2);
    assert.equal(internalPlayer.avatar, "boy");

    // 5. Pickup orb inside 5.5m -> succeeds once, rejects duplicate
    ws.send(JSON.stringify({ type: "pickup_orb", orbId: targetOrb.id }));
    const ack = await waitFor(() => received.find((m) => m.type === "orb_pickup_ack"));
    assert.equal(ack.picked.id, targetOrb.id);
    const orbProg = await waitFor(() =>
      received.find((m) => m.type === "progression" && m.source === "orb"),
    );
    assert.equal(orbProg.gainedExp, targetOrb.exp);
    assert.equal(orbProg.gainedCoins, targetOrb.coins);

    const progCountAfterOrb = received.filter((m) => m.type === "progression").length;
    ws.send(JSON.stringify({ type: "pickup_orb", orbId: targetOrb.id }));
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(
      received.filter((m) => m.type === "progression").length,
      progCountAfterOrb,
    );

    // 6-9. Full cross-map Landmark, Youth Center, River Fishing, and Level-Up immediate SQLite flush across cold restart
    const area = app.room.areas.get("quoc-hoc");
    const workerAreas = createWorkerAreasMap();
    const controllerA = new HueOnlineRoomController({
      env: { RESTORE_PEPPER: "stage3-pepper" },
      sql: createDurableSqlAdapter(db),
      now: () => now,
      WebSocketPairImpl: MockWebSocketPair,
      createWebSocketResponse: (client) => ({ status: 101, webSocket: client }),
      areas: workerAreas,
    });
    try {
      const storeFromController = controllerA.accountStore;
      const lvlAcc = await storeFromController.createGuestAccount({
        name: "Tài khoản Stage3",
      });
      // Seed at Lv.1 with 70 EXP so landmark visit (+40) triggers Lv.2 (10 EXP left, unlocks 'dog')
      await storeFromController.saveProgressionBatch([
        { id: lvlAcc.account.id, level: 1, exp: 70, coins: 0, visitedLandmarks: [] },
      ]);
      const [clientWs, serverWs] = MockWebSocketPair();
      controllerA.attachSocket(serverWs);
      const wMsgs = [];
      clientWs.addEventListener("message", (e) => wMsgs.push(JSON.parse(e.data)));
      clientWs.send(
        JSON.stringify({
          type: "join",
          version: PROTOCOL_VERSION,
          name: "Tài khoản Stage3",
          region: "quoc-hoc",
          sessionToken: lvlAcc.sessionToken,
        }),
      );
      const wWelcome = await waitFor(() => wMsgs.find((m) => m.type === "welcome"));
      const wPlayer = controllerA.room.players.get(wWelcome.id);
      const wArea = workerAreas.get("quoc-hoc");
      const lm =
        wArea.landmarks.find((l) => l.id === "quoc-hoc-school") || wArea.landmarks[0];

      // Anti-cheat: far landmark visit rejected
      const farLm = wArea.landmarks.find(
        (l) => Math.hypot(wPlayer.x - l.x, wPlayer.z - l.z) > (l.radius || 120) + 20,
      );
      if (farLm) {
        clientWs.send(JSON.stringify({ type: "visit_landmark", landmarkId: farLm.id }));
        await new Promise((r) => setTimeout(r, 20));
        assert.equal(
          wMsgs.some((m) => m.type === "progression" && m.landmarkId === farLm.id),
          false,
        );
      }

      // Walk to landmark via state packets & claim landmark reward (triggers Level-Up + immediate SQLite flush)
      let wSeq = await stepWsAlong(clientWs, wPlayer, {
        region: "quoc-hoc",
        fromX: wPlayer.x,
        fromZ: wPlayer.z,
        toX: lm.x,
        toZ: lm.z,
        startSeq: 1,
        advanceClock: (ms) => {
          now += ms;
        },
      });
      clientWs.send(JSON.stringify({ type: "visit_landmark", landmarkId: lm.id }));
      const lvlMsg = await waitFor(() =>
        wMsgs.find((m) => m.type === "progression" && m.source === "landmark"),
      );
      assert.equal(lvlMsg.gainedExp, 40);
      assert.equal(lvlMsg.gainedCoins, 10);
      assert.equal(lvlMsg.levelUp, true);
      assert.equal(lvlMsg.newLevel, 2);
      assert.deepEqual(lvlMsg.newlyUnlockedAvatars.map((a) => a.id), ["dog"]);

      // Duplicate landmark rejected
      const countAfterLm = wMsgs.filter((m) => m.type === "progression").length;
      clientWs.send(JSON.stringify({ type: "visit_landmark", landmarkId: lm.id }));
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(wMsgs.filter((m) => m.type === "progression").length, countAfterLm);

      // Verify Youth Center anti-cheat (far reject -> walk -> grant -> 15s cooldown reject)
      const yc = wArea.youthCenter || { x: 449, z: -311 };
      if (Math.hypot(wPlayer.x - yc.x, wPlayer.z - yc.z) > 145) {
        clientWs.send(JSON.stringify({ type: "youth_reward", rideId: "ferris-wheel" }));
        await new Promise((r) => setTimeout(r, 20));
        assert.equal(wMsgs.filter((m) => m.type === "progression").length, countAfterLm);
      }
      wSeq = await stepWsAlong(clientWs, wPlayer, {
        region: "quoc-hoc",
        fromX: wPlayer.x,
        fromZ: wPlayer.z,
        toX: yc.x,
        toZ: yc.z,
        startSeq: wSeq,
        advanceClock: (ms) => {
          now += ms;
        },
      });
      now += 20_000;
      clientWs.send(JSON.stringify({ type: "youth_reward", rideId: "ferris-wheel" }));
      const youthProg = await waitFor(() =>
        wMsgs.find((m) => m.type === "progression" && m.source === "youth_ride"),
      );
      assert.equal(youthProg.gainedExp, 15);
      assert.equal(youthProg.gainedCoins, 5);

      const countAfterYouth = wMsgs.filter((m) => m.type === "progression").length;
      clientWs.send(JSON.stringify({ type: "youth_reward", rideId: "ferris-wheel" }));
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(wMsgs.filter((m) => m.type === "progression").length, countAfterYouth);

      // River fish reward near Bia Quốc Học (480.44, -498.06)
      await stepWsAlong(clientWs, wPlayer, {
        region: "quoc-hoc",
        fromX: wPlayer.x,
        fromZ: wPlayer.z,
        toX: 480.44,
        toZ: -498.06,
        startSeq: wSeq,
        advanceClock: (ms) => {
          now += ms;
        },
      });
      now += 5000;
      clientWs.send(
        JSON.stringify({
          type: "mode_action",
          action: "river_reward",
          kind: "fish_catch",
          speciesId: "ca-koi",
        }),
      );
      const fishProg = await waitFor(() =>
        wMsgs.find((m) => m.type === "progression" && m.source === "river_fish"),
      );
      assert.ok(fishProg.gainedExp >= 40 && fishProg.gainedCoins >= 10);

      // Force dirty profile flush (remember landmark level-up already triggered immediate flush)
      await controllerA.flushDirtyProfiles(wPlayer);

      // Simulate cold restart with fresh Durable Object SQLite instance without waiting 90s batch timer
      const freshController = new HueOnlineRoomController({
        env: { RESTORE_PEPPER: "stage3-pepper" },
        sql: createDurableSqlAdapter(db),
        now: () => now,
        WebSocketPairImpl: MockWebSocketPair,
        createWebSocketResponse: (client) => ({ status: 101, webSocket: client }),
        areas: workerAreas,
      });
      try {
        const restored = await freshController.accountStore.restoreByCode({
          restoreCode: lvlAcc.restoreCode,
        });
        assert.equal(restored.account.level, 2);
        assert.ok(restored.account.coins >= 25);
        assert.ok(restored.account.visitedLandmarks.includes(lm.id));
      } finally {
        freshController.stopLoops();
      }
      clientWs.close(1000);
    } finally {
      controllerA.stopLoops();
    }

    // Also verify tag-chase round finish awards progression via room.grantProgression
    const tcGranted = [];
    const p1 = {
      id: "p1",
      name: "Người 1",
      region: "quoc-hoc",
      gameMode: "tag-chase",
      accountId: "acc1",
      x: 313,
      z: -283,
      tagStats: {
        role: "runner",
        visited: new Set(),
        coopContributions: 0,
        visitOrigin: { x: 313, z: -283 },
        score: 80,
        tags: 2,
        closeCalls: 0,
        closeCallCombo: 0,
        lastCloseCallAt: 0,
        charmsUsed: 0,
        partyUsed: 0,
        shieldBlocks: 0,
        survivalCarryMs: 0,
        closeCallWatch: new Map(),
      },
      send() {},
    };
    const p2 = {
      id: "p2",
      name: "Người 2",
      region: "quoc-hoc",
      gameMode: "tag-chase",
      accountId: "acc2",
      x: 315,
      z: -285,
      tagStats: {
        role: "hunter",
        visited: new Set(),
        coopContributions: 0,
        visitOrigin: { x: 315, z: -285 },
        score: 40,
        tags: 0,
        closeCalls: 0,
        closeCallCombo: 0,
        lastCloseCallAt: 0,
        charmsUsed: 0,
        partyUsed: 0,
        shieldBlocks: 0,
        survivalCarryMs: 0,
        closeCallWatch: new Map(),
      },
      send() {},
    };
    let tcClock = 50_000;
    p1.ready = true;
    p2.ready = true;
    const mockRoom = {
      now: () => tcClock,
      send() {},
      publishToRoom() {},
      roomPlayers: () => [p1, p2],
      createRoadSampler: () => ({
        areaRoads: [],
        area,
        canPlace: () => true,
        groundAt: () => 0.25,
      }),
      sampleRoadPoints: () => [{ x: 313, y: 0.25, z: -283 }],
      areas: new Map([["quoc-hoc", area]]),
      grantProgression(p, payload) {
        tcGranted.push({ playerId: p.id, ...payload });
      },
    };
    const tcState = createTagChaseRoomState(mockRoom, "quoc-hoc::tag-chase");
    tcState.tick(mockRoom, [p1, p2], tcClock); // waiting -> countdown
    tcClock += 4_100;
    tcState.tick(mockRoom, [p1, p2], tcClock); // countdown -> playing
    p1.tagStats.score = 80;
    p1.tagStats.tags = 2;
    p2.tagStats.score = 40;
    tcClock += 300_100;
    tcState.tick(mockRoom, [p1, p2], tcClock); // playing -> intermission (finishRound)
    assert.equal(tcGranted.length, 2);
    assert.ok(tcGranted[0].exp >= 50 && tcGranted[0].coins >= 15);
    assert.ok(tcGranted[1].exp >= 30 && tcGranted[1].coins >= 10);

    assert.ok(restoreCode);
  } finally {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.close();
      await once(ws, "close").catch(() => {});
    }
    await app.close();
    db.close();
  }
});
