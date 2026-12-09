import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { WebSocket } from "ws";
import * as THREE from "three";
import { createWorkerAreasMap } from "../worker/areasData.js";
import {
  buildRegionMonsterSpawns,
  isSafeMonsterPoint,
} from "../src/core/combat/monsterSpawns.js";
import {
  BOSS_RESPAWN_MS,
  computeLevelGapExpMultiplier,
  computeMonsterRewards,
  getMonsterSpec,
  MONSTER_RESPAWN_MS,
  scaleMonsterExpByPlayerLevel,
  scaleMonsterStats,
} from "../src/core/combat/monstersCatalog.js";
import { CityAudio } from "../src/core/audio/CityAudio.js";
import { MonsterWorldSim } from "../src/core/combat/monsterAI.js";
import { CombatState, combatPose } from "../src/core/combat/rules.js";
import { computeCharacterStats } from "../src/core/progression/statsCatalog.js";
import { PROTOCOL_VERSION } from "../src/core/network/protocol.js";
import { PLAYER_ACTOR_SCALE, TouringBike } from "../src/core/vehicle/TouringBike.js";
import { applyCombatPose } from "../src/core/vehicle/CombatPose.js";
import {
  createBossAuraVisual,
  createMonsterVisualRig,
  disposeBossAuraVisual,
  updateBossAuraVisual,
} from "../src/core/world/MonsterVisuals.js";
import { setRiderIdentity } from "../src/core/vehicle/RiderIdentity.js";
import {
  createMonsterOverheadBar,
  disposeMonsterOverheadBar,
  updateMonsterOverheadBar,
  updateOverheadHpBar,
} from "../src/core/vehicle/OverheadHpBar.js";
import { createGameServer } from "../server/index.js";
import { SqliteAccountStore } from "../server/progression/AccountStore.js";
import { ensureRoomMonsters, tickCombat, tickRoomMonsters, combatPath } from "../server/combat.js";
import { CombatStatsController } from "../src/core/world/CombatStatsController.js";
import { roomKeyFor } from "../src/modules/game-modes/registry.js";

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
        return { toArray: () => [], one: () => null, [Symbol.iterator]: () => [][Symbol.iterator]() };
      }
      const stmt = db.prepare(trimmed);
      if (/^(SELECT|WITH|PRAGMA)\b/i.test(trimmed)) {
        const rows = stmt.all(...params);
        return { toArray: () => rows, one: () => rows[0] || null, [Symbol.iterator]: () => rows[Symbol.iterator]() };
      }
      stmt.run(...params);
      return { toArray: () => [], one: () => null, [Symbol.iterator]: () => [][Symbol.iterator]() };
    },
  };
}

async function waitFor(predicate, timeoutMs = 2500) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const v = predicate();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error("Timed out waiting for condition");
}

test("Stage 8 monster & boss spawns across all 4 enabled maps avoid buildings, river, and car lanes", () => {
  const areas = createWorkerAreasMap();
  assert.deepEqual(
    [...areas.keys()].sort(),
    ["nguyen-chi-dieu", "quang-trung", "quoc-hoc", "truong-tien"],
  );

  const seenKinds = new Set();
  for (const [id, area] of areas.entries()) {
    const spawns = buildRegionMonsterSpawns(area);
    const bosses = spawns.filter((s) => s.kind.startsWith("boss-"));
    const smalls = spawns.filter((s) => !s.kind.startsWith("boss-"));
    for (const s of spawns) seenKinds.add(s.kind);

    assert.equal(bosses.length, 50, `${id} should spawn 50 bosses (5 per tier Lv.10..100), got ${bosses.length}`);
    assert.equal(
      smalls.length,
      id === 'quoc-hoc' ? 270 : 30,
      `${id} should spawn ${id === 'quoc-hoc' ? '270' : '30'} small monsters in packs of 10, got ${smalls.length}`,
    );
    assert.ok(
      smalls.some((s) => s.level >= 1 && s.level <= 10),
      `${id} should have Lv.1-10 small monster groups`,
    );
    assert.ok(
      smalls.some((s) => s.level >= 10 && s.level <= 20),
      `${id} should have Lv.10-20 small monster groups`,
    );
    const zones = new Set(spawns.map((s) => s.zoneTag).filter(Boolean));
    assert.ok(zones.size >= 4, `${id} should spread packs across multiple landmark & scattered zones`);

    for (const sp of spawns) {
      const isBoss = sp.kind.startsWith("boss-");
      assert.equal(
        isSafeMonsterPoint(area, sp.x, sp.z, {
          isBoss,
          roadClearance: 2.1,
          buildingClearance: 1.7,
        }),
        true,
        `${id} spawn ${sp.id} (${sp.x}, ${sp.z}) must be safe`,
      );
    }
  }

  for (const expectedKind of [
    "wild-cat",
    "black-cat",
    "wild-dog",
    "black-dog",
    "wolf",
    "young-buffalo",
    "boss-cow",
    "boss-tiger",
    "boss-buffalo",
    "boss-lion",
    "boss-elephant",
    "boss-crocodile",
    "boss-dinosaur",
    "boss-rhino",
    "boss-market-king",
    "boss-blacksmith",
    "boss-dong-ba",
    "boss-ngu-binh",
  ]) {
    assert.ok(seenKinds.has(expectedKind), `Expected monster/boss species '${expectedKind}' across maps`);
  }

  // Verify enriched Hai Ba Trung & Church zone densities
  const qhSpawns = buildRegionMonsterSpawns(areas.get("quoc-hoc"));
  const hbtLm = areas.get("quoc-hoc").landmarks.find((l) => l.id === "hai-ba-trung");
  const hbtMobs = qhSpawns.filter((s) => s.zoneTag === "school-hai-ba-trung");
  assert.ok(hbtMobs.length >= 6, `expected >= 6 monsters at Hai Ba Trung, got ${hbtMobs.length}`);
  assert.ok(
    hbtMobs.every((s) => s.habitatContains(s.x,s.z)),
    "all Hai Ba Trung monsters must stay inside the actual campus boundary",
  );

  const qtSpawns = buildRegionMonsterSpawns(areas.get("quang-trung"));
  const churchLm = areas.get("quang-trung").landmarks.find((l) => l.id === "nha-tho-dong-chua-cuu-the");
  const churchMobs = qtSpawns.filter((s) => s.zoneTag === "church-cuu-the");
  assert.ok(churchMobs.length >= 8, `expected >= 8 monsters/Boss at Church, got ${churchMobs.length}`);
  assert.ok(
    churchMobs.every((s) => Math.hypot(s.x - churchLm.x, s.z - churchLm.z) <= 80),
    "all Church monsters must spawn inside Church grounds",
  );

  // Level scaling & 60s respawn contract
  assert.equal(MONSTER_RESPAWN_MS, 60_000);
  const catBase = getMonsterSpec("wild-cat");
  assert.equal(catBase.respawnMs, 60_000);
  const scaledLv10 = scaleMonsterStats(catBase, 10);
  assert.ok(scaledLv10.maxHp > catBase.maxHp && scaledLv10.atk > catBase.atk);
  assert.ok(scaledLv10.expReward > catBase.expReward);
});

test("Stage 8 Boss telegraph lasts 1.1-1.4s and Shift dodge i-frames prevent damage", async () => {
  const db = new DatabaseSync(":memory:");
  let now = 500_000;
  const accountStore = new SqliteAccountStore(createDurableSqlAdapter(db), {
    pepper: "stage8-telegraph-pepper",
    now: () => now,
  });
  const app = await createGameServer({ now: () => now, accountStore });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const { port } = app.server.address();
  const baseHttp = `http://127.0.0.1:${port}`;
  const baseWs = `ws://127.0.0.1:${port}/online`;

  let ws = null;
  try {
    const res = await fetch(`${baseHttp}/api/account/guest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Né Boss", selectedAvatar: "boy" }),
    });
    const { sessionToken } = await res.json();

    ws = new WebSocket(baseWs);
    const msgs = [];
    ws.on("message", (b) => msgs.push(JSON.parse(b.toString())));
    await once(ws, "open");
    ws.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "Né Boss",
        region: "quoc-hoc",
        avatar: "boy",
        sessionToken,
      }),
    );

    const welcome = await waitFor(() => msgs.find((m) => m.type === "welcome"));
    const player = app.room.players.get(welcome.id);
    const roomKey = roomKeyFor("quoc-hoc", "free-roam");
    const sim = ensureRoomMonsters(app.room, roomKey, "quoc-hoc", "free-roam");
    assert.ok(sim);

    const boss = sim.monsters.find((m) => m.isBoss);
    assert.ok(boss);

    // Move player next to Boss on safe flat ground and mark ready
    player.ready = true;
    player.x = boss.x;
    player.z = boss.z + 2.5;
    player.y = boss.y;
    player.heading = Math.PI;
    player.immuneUntil = 0;

    // Tick monster AI -> Boss detects player & enters telegraph windup
    now += 100;
    tickRoomMonsters(app.room, now);
    now += 100;
    tickRoomMonsters(app.room, now);

    assert.equal(boss.state, "windup");
    assert.ok(boss.telegraph, "Boss must emit telegraph before dealing heavy hit");
    const telegraphDuration = boss.telegraph.hitAt - boss.telegraph.startedAt;
    assert.ok(
      telegraphDuration >= 1100 && telegraphDuration <= 1450,
      `expected telegraph duration 1100-1450ms, got ${telegraphDuration}`,
    );

    // Trigger Shift dodge right before boss hitAt so player has active i-frames
    const dodgeAt = boss.telegraph.hitAt - 120;
    now = dodgeAt;
    player.combatState = new CombatState();
    const dodgeAction = player.combatState.request(
      "dodge",
      1,
      now,
      player.rpgStats,
      player,
      () => true,
      Math.PI / 2,
      2.5,
    );
    assert.ok(dodgeAction);
    assert.ok(player.combatState.invulnerableUntil >= boss.telegraph.hitAt);

    // Advance to hitAt -> Boss swings, player evades via i-frames with 0 damage!
    const hpBefore = player.hp;
    now = boss.telegraph.hitAt + 5;
    tickRoomMonsters(app.room, now);
    assert.equal(player.hp, hpBefore);
    const evadeMsg = await waitFor(() => msgs.find((m) => m.type === "combat_evade"));
    assert.equal(evadeMsg.playerId, player.id);

    // Next Boss attack WITHOUT dodge deals real damage
    now += 3000;
    player.x = boss.x;
    player.z = boss.z + 2.2;
    player.combatState.invulnerableUntil = 0;
    tickRoomMonsters(app.room, now);
    now += 100;
    tickRoomMonsters(app.room, now);
    assert.equal(boss.state, "windup");
    assert.ok(boss.telegraph);
    now = boss.telegraph.hitAt + 5;
    tickRoomMonsters(app.room, now);
    assert.ok(player.hp < hpBefore, "Undodged boss hit must reduce player HP");
  } finally {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.close();
      await once(ws, "close").catch(() => {});
    }
    await app.close();
    db.close();
  }
});

test("Stage 8 fair Boss reward sharing, single-hit per action, wall occlusion, and respawn", async () => {
  const db = new DatabaseSync(":memory:");
  let now = 600_000;
  const accountStore = new SqliteAccountStore(createDurableSqlAdapter(db), {
    pepper: "stage8-rewards-pepper",
    now: () => now,
  });
  const app = await createGameServer({ now: () => now, accountStore });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const { port } = app.server.address();
  const baseHttp = `http://127.0.0.1:${port}`;
  const baseWs = `ws://127.0.0.1:${port}/online`;

  const sockets = [];
  const joinPlayer = async (name, avatar) => {
    const res = await fetch(`${baseHttp}/api/account/guest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, selectedAvatar: avatar }),
    });
    const { sessionToken } = await res.json();
    const ws = new WebSocket(baseWs);
    const msgs = [];
    ws.on("message", (b) => msgs.push(JSON.parse(b.toString())));
    await once(ws, "open");
    sockets.push(ws);
    ws.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name,
        region: "truong-tien",
        avatar,
        sessionToken,
      }),
    );
    const welcome = await waitFor(() => msgs.find((m) => m.type === "welcome"));
    return { ws, msgs, player: app.room.players.get(welcome.id) };
  };

  try {
    const p1 = await joinPlayer("Chiến Sĩ 1", "buffalo");
    const p2 = await joinPlayer("Chiến Sĩ 2", "cat");

    const roomKey = roomKeyFor("truong-tien", "free-roam");
    const sim = ensureRoomMonsters(app.room, roomKey, "truong-tien", "free-roam");
    assert.ok(sim);

    // tag-chase room must NOT have monsters
    const tagKey = roomKeyFor("quoc-hoc", "tag-chase");
    assert.equal(ensureRoomMonsters(app.room, tagKey, "quoc-hoc", "tag-chase"), null);

    const boss = sim.monsters.find((m) => m.isBoss);
    assert.ok(boss);

    // Put both players in front of Boss
    for (const entry of [p1, p2]) {
      entry.player.ready = true;
      entry.player.x = boss.x;
      entry.player.z = boss.z + 2.4;
      entry.player.y = boss.y;
      entry.player.heading = Math.PI;
    }

    // Wall occlusion test: verify a building between attacker & mob blocks strike
    const simWall = new MonsterWorldSim([
      { id: "wall-mob", kind: "wild-cat", x: 0, y: 0.25, z: 2.0 },
    ]);
    const blockedHits = simWall.applyPlayerAttack(
      { id: "p", avatar: "boy", x: 0, y: 0.25, z: 0, heading: 0 },
      { combo: 1, heading: 0 },
      computeCharacterStats({ avatarId: "boy", level: 1 }),
      null,
      now,
      (x, z) => z < 1.0,
    );
    assert.equal(blockedHits.length, 0);

    // P1 hits Boss once per action (no duplicate hits if ticked twice)
    p1.player.combatState = new CombatState();
    const act1 = p1.player.combatState.request(
      "attack",
      1,
      now,
      p1.player.rpgStats,
      p1.player,
      () => true,
      Math.PI,
    );
    now = act1.hitAt;
    tickCombat(app.room, now);
    const hpAfter1 = boss.hp;
    assert.ok(hpAfter1 < boss.maxHp);
    tickCombat(app.room, now + 5);
    assert.equal(boss.hp, hpAfter1, "Same attack action must not hit Boss twice");

    // Set Boss HP low, then P2 lands finishing blow -> BOTH P1 & P2 get EXP & Xu!
    boss.hp = 10;
    p2.player.combatState = new CombatState();
    const act2 = p2.player.combatState.request(
      "attack",
      1,
      now,
      p2.player.rpgStats,
      p2.player,
      () => true,
      Math.PI,
    );
    now = act2.hitAt;
    tickCombat(app.room, now);
    assert.equal(boss.state, "dead");
    assert.equal(boss.hp, 0);

    const p1Prog = await waitFor(() =>
      p1.msgs.find((m) => m.type === "progression" && m.source === "boss"),
    );
    const p2Prog = await waitFor(() =>
      p2.msgs.find((m) => m.type === "progression" && m.source === "boss"),
    );
    assert.ok(p1Prog.gainedExp > 0 && p1Prog.gainedCoins > 0);
    assert.ok(p2Prog.gainedExp > 0 && p2Prog.gainedCoins > 0);

    // Still dead at 179s, then respawns at home with 100% HP at 180s (3 minutes)
    const spec = getMonsterSpec(boss.kind);
    assert.equal(spec.respawnMs, BOSS_RESPAWN_MS);
    assert.equal(BOSS_RESPAWN_MS, 180_000);
    now += 179_000;
    tickRoomMonsters(app.room, now);
    assert.equal(boss.state, "dead");
    now += 1_200;
    tickRoomMonsters(app.room, now);
    assert.equal(boss.state, "patrol");
    assert.equal(boss.hp, boss.maxHp);
  } finally {
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.close();
        await once(ws, "close").catch(() => {});
      }
    }
    await app.close();
    db.close();
  }
});

test("Stage 8 characters, small monsters, and Bosses all display Name and HP overhead", () => {
  const prevDocument = globalThis.document;
  const drawnTexts = [];
  const mockCtx = {
    clearRect() {},
    beginPath() {},
    roundRect() {},
    fill() {},
    stroke() {},
    fillRect() {},
    measureText(str) {
      return { width: String(str || "").length * 14 };
    },
    strokeText() {},
    fillText(txt) {
      drawnTexts.push(String(txt));
    },
  };
  globalThis.document = {
    createElement(tag) {
      if (tag !== "canvas") return {};
      return {
        width: 0,
        height: 0,
        getContext() {
          return mockCtx;
        },
      };
    },
  };

  try {
    // 1. Character (local & remote) always has overhead Name + HP bar at 100% HP
    const bike = new TouringBike({ avatar: "boy", mode: "foot" });
    setRiderIdentity(bike, "Cún Huế", "#247bba", true);
    assert.ok(bike.identityTag, "Character must have overhead Name tag");
    assert.equal(bike.identityTag.visible, true);

    const hpShown = updateOverheadHpBar(bike, { hp: 600, maxHp: 600 });
    assert.equal(hpShown, true);
    assert.equal(bike.hpBar.sprite.visible, true);
    assert.ok(drawnTexts.includes("Cún Huế"));
    assert.ok(drawnTexts.includes("600/600"));

    // 2. Small monster overhead bar displays Name + Level + HP
    drawnTexts.length = 0;
    const mobBar = createMonsterOverheadBar({
      name: "Mèo hoang",
      level: 2,
      hp: 170,
      maxHp: 170,
      isBoss: false,
    });
    assert.ok(mobBar?.sprite);
    assert.ok(drawnTexts.includes("Mèo hoang · Lv.2"));
    assert.ok(drawnTexts.includes("170/170"));
    updateMonsterOverheadBar(mobBar, { hp: 90, maxHp: 170 });
    assert.ok(drawnTexts.includes("90/170"));
    disposeMonsterOverheadBar(mobBar);

    // 3. Boss overhead bar displays Boss Name + Level + HP
    drawnTexts.length = 0;
    const bossBar = createMonsterOverheadBar({
      name: "Trâu Thủ Lĩnh",
      level: 10,
      hp: 2400,
      maxHp: 2400,
      isBoss: true,
    });
    assert.ok(bossBar?.sprite);
    assert.ok(drawnTexts.includes("👑 Trâu Thủ Lĩnh · Lv.10"));
    assert.ok(drawnTexts.includes("2400/2400"));
    disposeMonsterOverheadBar(bossBar);
  } finally {
    globalThis.document = prevDocument;
  }

  // Reward split helper sanity check
  const shares = computeMonsterRewards(
    new Map([
      ["p1", 1200],
      ["p2", 600],
    ]),
    { expReward: 260, coinReward: 65, isBoss: true },
  );
  assert.equal(shares.length, 2);
  assert.ok(shares[0].exp > shares[1].exp);
  assert.ok(shares[1].exp >= 25);
});

test("Stage 8 small monster deals balanced 5-12% HP per hit and leashes back home when target leaves", () => {
  let now = 10_000;
  const sim = new MonsterWorldSim(
    [{ id: "cat-1", kind: "wild-cat", x: 0, y: 0.25, z: 0 }],
    { now },
  );
  const mob = sim.monsters[0];
  const boyLv1 = computeCharacterStats({ avatarId: "boy", level: 1 });
  const player = {
    id: "p1",
    x: 0,
    y: 0.25,
    z: 1.5,
    heading: Math.PI,
    stance: "idle",
    hp: boyLv1.maxHp,
    koUntil: 0,
    ready: true,
    paused: false,
  };

  let hits = 0;
  let lastDmg = 0;
  sim.tick(now, 0.05, [player], {
    canStand: () => true,
    onHitPlayer: (_p, _m, atkSpec) => {
      hits++;
      lastDmg = Math.round(mob.atk * (atkSpec.multiplier || 1) * (100 / (100 + boyLv1.def)));
    },
  });
  assert.equal(mob.state, "windup");
  now += 500;
  sim.tick(now, 0.05, [player], {
    canStand: () => true,
    onHitPlayer: (_p, _m, atkSpec) => {
      hits++;
      lastDmg = Math.round(mob.atk * (atkSpec.multiplier || 1) * (100 / (100 + boyLv1.def)));
    },
  });
  assert.equal(hits, 1);
  const hpPct = lastDmg / boyLv1.maxHp;
  assert.ok(
    hpPct >= 0.05 && hpPct <= 0.12,
    `expected small monster hit to be 5-12% of Lv.1 HP (${boyLv1.maxHp}), got ${lastDmg} (${(hpPct * 100).toFixed(1)}%)`,
  );

  // Returning home preserves HP until 30 seconds after the last damaging hit.
  mob.hp = 50;
  mob.lastDamagedAt = now;
  mob.x = 12;
  player.x = 40;
  now += 300;
  sim.tick(now, 0.2, [player], { canStand: () => true });
  assert.equal(mob.state, "chase");
  now += 300;
  sim.tick(now, 0.2, [player], { canStand: () => true });
  assert.equal(mob.state, "leash");
  for (let i = 0; i < 30; i++) {
    now += 200;
    sim.tick(now, 0.2, [player], { canStand: () => true });
    if (mob.state === "patrol") break;
  }
  assert.equal(mob.state, "patrol");
  assert.equal(mob.hp, 50);
  now = mob.lastDamagedAt + 30_000;
  sim.tick(now, 0.2, [player], { canStand: () => true });
  assert.equal(mob.hp, mob.maxHp);
});

test("Stage 8 small monsters execute pounce/lunge skills, respawn in 60s, and CityAudio synthesizes effort & skill FX", () => {
  let now = 20_000;
  const sim = new MonsterWorldSim(
    [{ id: "dog-1", kind: "wild-dog", level: 8, x: 0, y: 0.25, z: 0 }],
    { now },
  );
  const dog = sim.monsters[0];
  assert.equal(dog.level, 8);
  assert.ok(dog.maxHp > getMonsterSpec("wild-dog").maxHp);
  // Cycle attackIndex to trigger dog-lunge (telegraphed skill)
  dog.attackIndex = 1;

  const player = {
    id: "p1",
    avatar: "boy",
    x: 0,
    y: 0.25,
    z: 2.8,
    heading: Math.PI,
    stance: "idle",
    hp: 800,
    koUntil: 0,
    ready: true,
    paused: false,
  };

  let skillHits = 0;
  sim.tick(now, 0.05, [player], {
    canStand: () => true,
    onHitPlayer: () => {
      skillHits++;
    },
  });
  assert.equal(dog.state, "windup");
  assert.equal(dog.lastWindup?.id, "dog-lunge");
  assert.equal(dog.telegraph?.shape, "line");

  now = dog.telegraph.hitAt + 5;
  sim.tick(now, 0.05, [player], {
    canStand: () => true,
    onHitPlayer: () => {
      skillHits++;
    },
  });
  assert.equal(skillHits, 1);
  assert.equal(dog.lastSkill?.id, "dog-lunge");
  assert.ok(dog.z > 0.5, "dog-lunge must dash toward player");

  // Defeat small monster -> verify 60s respawn timer
  dog.hp = 5;
  sim.applyPlayerAttack(
    { id: "p1", avatar: "boy", x: dog.x, y: dog.y, z: dog.z + 1.2, heading: Math.PI },
    { combo: 1, heading: Math.PI },
    computeCharacterStats({ avatarId: "boy", level: 10 }),
    null,
    now,
  );
  assert.equal(dog.state, "dead");
  sim.tick(now + 59_000, 0.05, []);
  assert.equal(dog.state, "dead");
  sim.tick(now + 60_050, 0.05, []);
  assert.equal(dog.state, "patrol");
  assert.equal(dog.hp, dog.maxHp);

  // CityAudio effort + skill + monster sound smoke test with mock WebAudio context
  const audio = new CityAudio();
  const noopParam = {
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  };
  const mockNode = () => ({
    type: "sine",
    Q: { ...noopParam },
    frequency: { ...noopParam },
    gain: { ...noopParam },
    pan: { ...noopParam },
    detune: { ...noopParam },
    buffer: null,
    onended: null,
    connect() {
      return this;
    },
    disconnect() {},
    start() {},
    stop() {},
  });
  audio.enabled = true;
  audio.master = mockNode();
  audio.ctx = {
    state: "running",
    currentTime: 10,
    sampleRate: 44100,
    createOscillator: mockNode,
    createGain: mockNode,
    createBiquadFilter: mockNode,
    createBufferSource: mockNode,
    createStereoPanner: mockNode,
  };
  audio.noiseBuffer = { length: 44100 };

  for (const av of ["boy", "girl", "ao-dai-woman", "scholar", "dog", "cat", "cow", "buffalo"]) {
    audio.playMeleeSwing(1, av);
    audio.playMeleeSwing(3, av, { pan: -0.4, gainScale: 0.7 });
    audio.playSkillCast("active1", "sprint-dash", av);
  }
  for (const fx of [
    "sonic-bark",
    "golden-hound",
    "amber-reflex",
    "solar-cat",
    "mai-blossom-storm",
    "royal-crest",
    "bronze-bell",
    "earth-stomp",
    "imperial-seal",
    "shield",
  ]) {
    audio.playSkillCast("rage", fx, "boy", { pan: 0.3, gainScale: 0.8 });
  }
  for (const kind of [
    "wild-cat",
    "black-cat",
    "wild-dog",
    "black-dog",
    "wolf",
    "young-buffalo",
    "boss-cow",
    "boss-tiger",
    "boss-buffalo",
    "boss-lion",
    "boss-elephant",
    "boss-crocodile",
    "boss-dinosaur",
    "boss-rhino",
    "boss-market-king",
    "boss-blacksmith",
    "boss-dong-ba",
    "boss-ngu-binh",
  ]) {
    audio.playMonsterSkill({ kind, skillId: "cat-pounce", phase: "windup", pan: 0.2, gainScale: 0.9 });
    audio.playMonsterSkill({ kind, skillId: "earth-quake", phase: "impact", pan: -0.2, gainScale: 0.9 });
    audio.playMonsterSkill({ kind, skillId: "defeat", phase: "defeat", pan: 0, gainScale: 1 });
  }
});

test("Stage 8 smart proactive AI: long-range aggro, pack alert, obstacle detour, Boss flanking counter & enrage", () => {
  let now = 30_000;
  const sim = new MonsterWorldSim(
    [
      { id: "dog-scout", kind: "wild-dog", x: 0, y: 0.25, z: 0 },
      { id: "cat-ally", kind: "wild-cat", x: 0, y: 0.25, z: -8 },
      { id: "boss-smart", kind: "boss-cow", x: 60, y: 0.25, z: 0, heading: 0 },
    ],
    { now },
  );
  const [scout, ally, boss] = sim.monsters;

  // Player approaches at 12.5m (proactively detected!)
  const player = {
    id: "p1",
    x: 0,
    y: 0.25,
    z: 12.5,
    heading: Math.PI,
    stance: "walk",
    hp: 1000,
    koUntil: 0,
    ready: true,
    paused: false,
  };
  sim.tick(now, 0.1, [player], { canStand: () => true });
  assert.equal(scout.state, "chase", "Scout must proactively chase player at 12.5m");
  assert.ok(scout.lastAggro, "Scout emits aggro lock-on");
  assert.equal(ally.state, "chase", "Packmate within 12m must join chase via pack alert");
  assert.equal(ally.targetId, "p1");

  // Obstacle-sliding detour: thin barrier between scout (x=0,z=0.5) and player (x=0,z=6)
  scout.x = 0;
  scout.z = 0.5;
  player.z = 6;
  const wallBetween = (x, z) => !(Math.abs(x) < 1.2 && z >= 1.2 && z <= 2.2);
  const startZ = scout.z;
  for (let i = 0; i < 8; i++) {
    now += 100;
    sim.tick(now, 0.1, [player], { canStand: wallBetween });
  }
  assert.ok(
    Math.hypot(scout.x, scout.z - startZ) > 0.6,
    `Monster should steer around narrow obstacle instead of freezing, got (${scout.x.toFixed(2)}, ${scout.z.toFixed(2)})`,
  );

  // Boss smart counter: player behind Boss (angleDiff ~ PI) -> Boss selects 360° Slam instead of whiffing front Cleave!
  const behindPlayer = {
    id: "p2",
    x: 60,
    y: 0.25,
    z: -3.0,
    heading: 0,
    stance: "idle",
    hp: 1000,
    koUntil: 0,
    ready: true,
    paused: false,
  };
  boss.heading = 0;
  boss.hp = Math.floor(boss.maxHp * 0.4); // below 45% -> Enraged
  boss.attackIndex = 0; // Normally index 0 is cleave, but player is behind!
  sim.tick(now, 0.1, [behindPlayer], { canStand: () => true });
  assert.equal(boss.state, "windup");
  assert.equal(boss.telegraph?.id, "slam", "Boss must counter flanking player with 360° Slam");
  const snap = sim.publicList(now).find((m) => m.id === "boss-smart");
  assert.equal(snap?.enraged, true);
});

test("Stage 8 post-respawn combat: KO player respawns on combatPath-safe ground and hits both live & respawned monsters", async () => {
  const db = new DatabaseSync(":memory:");
  let now = 800_000;
  const accountStore = new SqliteAccountStore(createDurableSqlAdapter(db), {
    pepper: "stage8-respawn-combat-pepper",
    now: () => now,
  });
  const app = await createGameServer({ now: () => now, accountStore });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const { port } = app.server.address();
  const baseHttp = `http://127.0.0.1:${port}`;
  const baseWs = `ws://127.0.0.1:${port}/online`;

  let ws = null;
  try {
    const res = await fetch(`${baseHttp}/api/account/guest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Hồi Sinh Chiến", selectedAvatar: "boy" }),
    });
    const { sessionToken } = await res.json();

    ws = new WebSocket(baseWs);
    const msgs = [];
    ws.on("message", (b) => msgs.push(JSON.parse(b.toString())));
    await once(ws, "open");
    ws.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "Hồi Sinh Chiến",
        region: "quoc-hoc",
        avatar: "boy",
        sessionToken,
      }),
    );

    const welcome = await waitFor(() => msgs.find((m) => m.type === "welcome"));
    const player = app.room.players.get(welcome.id);
    const roomKey = roomKeyFor("quoc-hoc", "free-roam");
    const sim = ensureRoomMonsters(app.room, roomKey, "quoc-hoc", "free-roam");
    const hbtMob = sim.monsters.find((m) => m.zoneTag === "school-hai-ba-trung" && !m.isBoss);
    assert.ok(hbtMob);

    // KO player right next to Hai Ba Trung (whose raw landmark point sits inside building!)
    player.ready = true;
    player.x = hbtMob.x;
    player.z = hbtMob.z + 1.8;
    player.y = hbtMob.y;
    app.room.applyDamageToPlayer(player, {
      rawDamage: player.maxHp + 500,
      allowCrit: false,
      attackerName: hbtMob.name,
      kind: "pve",
    });
    assert.ok(player.koUntil > now);

    // Advance past KO duration -> server respawns player safely
    now = player.koUntil + 50;
    app.room.tickCombatHealth(now);
    const relocateMsg = await waitFor(() =>
      msgs.find((m) => m.type === "relocate" && m.reason === "pve_respawn"),
    );
    const pathFn = combatPath(app.room, player);
    assert.equal(
      pathFn(player.x, player.z, player.y),
      true,
      `Respawned spot (${player.x}, ${player.y}, ${player.z}) must be combatPath-safe (never inside building)`,
    );
    assert.ok(relocateMsg.player.y > 0, "Respawn y must match terrain ground height");

    // Client clock skew test: koRemainingMs=0 must clear KO even if client clock lagged
    const skewedStats = new CombatStatsController(
      { bike: { avatarId: "boy", position: { x: 0, z: 0 } }, stun: 0 },
      { now: () => 1000 },
    );
    skewedStats.koUntil = 999999;
    skewedStats.applyServerStatsSync({ hp: 600, maxHp: 600, koUntil: 805000, koRemainingMs: 0 });
    assert.equal(skewedStats.isKoActive(1000), false);

    // Walk back next to monster after respawn and attack -> MUST hit & deal damage!
    player.x = hbtMob.x;
    player.z = hbtMob.z + 1.6;
    player.y = hbtMob.y;
    player.heading = Math.PI;
    player.stance = "idle";
    player.immuneUntil = 0;

    ws.send(
      JSON.stringify({
        type: "combat",
        action: "attack",
        seq: 101,
        direction: Math.PI,
      }),
    );
    const actMsg = await waitFor(() =>
      msgs.find((m) => m.type === "combat_action" && m.action?.id === 101),
    );
    const hpBefore = hbtMob.hp;
    now = Math.max(now, actMsg.action.hitAt) + 5;
    tickCombat(app.room, now);
    assert.ok(hbtMob.hp < hpBefore, "Player must hit and damage monster after player respawn");

    // Defeat monster, wait 60s for monster respawn, then attack respawned monster -> MUST hit!
    now = Math.max(now, actMsg.action.endsAt) + 50;
    hbtMob.hp = 5;
    ws.send(
      JSON.stringify({
        type: "combat",
        action: "attack",
        seq: 102,
        direction: Math.PI,
      }),
    );
    const killAct = await waitFor(() =>
      msgs.find((m) => m.type === "combat_action" && m.action?.id === 102),
    );
    now = Math.max(now, killAct.action.hitAt) + 5;
    tickCombat(app.room, now);
    assert.equal(hbtMob.state, "dead");

    now += 60_200;
    tickRoomMonsters(app.room, now);
    assert.equal(hbtMob.state, "patrol");
    assert.equal(hbtMob.hp, hbtMob.maxHp);

    player.x = hbtMob.x;
    player.z = hbtMob.z + 1.5;
    player.y = hbtMob.y;
    ws.send(
      JSON.stringify({
        type: "combat",
        action: "attack",
        seq: 103,
        direction: Math.PI,
      }),
    );
    const postMobRespawnAct = await waitFor(() =>
      msgs.find((m) => m.type === "combat_action" && m.action?.id === 103),
    );
    now = Math.max(now, postMobRespawnAct.action.hitAt) + 5;
    tickCombat(app.room, now);
    assert.ok(
      hbtMob.hp < hbtMob.maxHp,
      "Player must hit and damage monster after 60s monster respawn",
    );
  } finally {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.close();
      await once(ws, "close").catch(() => {});
    }
    await app.close();
    db.close();
  }
});

test("Stage 8 compact player scale, active skill attack poses, new small & Boss species with aura & high stats", () => {
  assert.equal(PLAYER_ACTOR_SCALE, 0.84);
  const bike = new TouringBike("boy");
  assert.ok(Math.abs(bike.rig.actor.scale.x - 0.84) < 1e-6, "Player rig must use sleek 0.84 scale");
  assert.ok(bike.rig.actor.scale.x < getMonsterSpec("wild-cat").scale, "Player scale should match small monster cleanly");

  // Active skill combatPose triggers 360° whirlwind & directional lunge poses
  const cs = new CombatState();
  const t = 50_000;
  const skillAct = cs.beginSkill(
    "sk-whirl",
    t,
    { x: 0, z: 0, heading: 0, stance: "idle" },
    { range: 4.5, arc: 360, castMs: 600, fxType: "earth-stomp" },
    "imperial-seal",
  );
  const whirlPose = combatPose(skillAct, t + 150);
  assert.equal(whirlPose?.kind, "attack");
  assert.equal(whirlPose?.isSkill, true);
  assert.equal(whirlPose?.arc, 360);
  assert.equal(whirlPose?.fxType, "earth-stomp");
  applyCombatPose(bike.rig, whirlPose);
  assert.ok(bike.rig.character.bodyPivot.rotation.y > 0.5, "360° skill should rotate bodyPivot in whirlwind sweep");
  assert.ok(bike.rig.character.bodyPivot.position.z > 0, "Skill attack should lunge forward");

  const smallKinds = ["wild-cat", "black-cat", "wild-dog", "black-dog", "wolf", "young-buffalo"];
  const bossKinds = [
    "boss-cow",
    "boss-tiger",
    "boss-buffalo",
    "boss-lion",
    "boss-elephant",
    "boss-crocodile",
    "boss-dinosaur",
    "boss-rhino",
    "boss-market-king",
    "boss-blacksmith",
    "boss-dong-ba",
    "boss-ngu-binh",
  ];
  const maxSmallHp = Math.max(...smallKinds.map((k) => getMonsterSpec(k).maxHp));
  const maxSmallAtk = Math.max(...smallKinds.map((k) => getMonsterSpec(k).atk));

  for (const kind of smallKinds) {
    const spec = getMonsterSpec(kind);
    const rig = createMonsterVisualRig(spec);
    assert.ok(rig?.actor, `${kind} should build visual rig`);
  }

  for (const kind of bossKinds) {
    const spec = getMonsterSpec(kind);
    assert.equal(spec.isBoss, true);
    assert.ok(spec.maxHp >= 6800 && spec.maxHp >= maxSmallHp * 10, `${kind} HP (${spec.maxHp}) must far exceed small mobs`);
    assert.ok(spec.atk >= 195 && spec.atk > maxSmallAtk * 1.7, `${kind} ATK (${spec.atk}) must far exceed small mobs`);
    const rig = createMonsterVisualRig(spec);
    assert.ok(rig?.actor && Math.abs(rig.actor.scale.x - spec.scale) < 1e-6);
    if (rig.character.kind === "human") {
      const bp = rig.character.torsoPivot?.getObjectByName("chibi-backpack");
      assert.equal(bp?.visible, false, `${kind} human boss must hide school backpack`);
    }
    const aura = createBossAuraVisual(spec);
    assert.ok(aura?.root && aura?.haloRing && aura?.outerRing, `${kind} must have glowing Boss aura & halo`);
    updateBossAuraVisual(aura, 1.5, { telegraphing: true });
    assert.ok(aura.spokeGroup.rotation.y > 0);
    disposeBossAuraVisual(aura);
  }
});

test("Stage 8 monster EXP diminishes at higher player level gaps and thrust/jump-slam poses animate distinct stances", () => {
  assert.equal(computeLevelGapExpMultiplier(4, 2, { isBoss: false }), 1);
  assert.ok(computeLevelGapExpMultiplier(10, 2, { isBoss: false }) < 0.5);
  assert.ok(computeLevelGapExpMultiplier(30, 2, { isBoss: false }) <= 0.15);
  assert.ok(
    computeLevelGapExpMultiplier(30, 5, { isBoss: true }) >
      computeLevelGapExpMultiplier(30, 5, { isBoss: false }),
  );
  const fullExp = scaleMonsterExpByPlayerLevel(100, 3, 2, { isBoss: false });
  const lowGapExp = scaleMonsterExpByPlayerLevel(100, 12, 2, { isBoss: false });
  const highGapExp = scaleMonsterExpByPlayerLevel(100, 30, 2, { isBoss: false });
  assert.equal(fullExp, 100);
  assert.ok(lowGapExp < fullExp && highGapExp <= lowGapExp && highGapExp >= 1);

  const bike = new TouringBike("boy");
  const cs = new CombatState();
  const t = 80_000;
  const thrustAct = cs.beginSkill(
    "sk-thrust",
    t,
    { x: 0, z: 0, heading: 0, stance: "idle" },
    { range: 3.5, arc: 85, castMs: 520, fxType: "crimson-thrust", animStyle: "thrust" },
    "boy-skill-15",
  );
  const thrustPose = combatPose(thrustAct, t + 180);
  assert.equal(thrustPose?.animStyle, "thrust");
  applyCombatPose(bike.rig, thrustPose);
  assert.ok(bike.rig.character.bodyPivot.position.z > 0.2, "Thrust should lunge forward");

  const cs2 = new CombatState();
  const slamAct = cs2.beginSkill(
    "sk-slam",
    t,
    { x: 0, z: 0, heading: 0, stance: "idle" },
    { range: 4.0, arc: 150, castMs: 680, fxType: "sky-cleave", animStyle: "jump-slam" },
    "boy-skill-35",
  );
  const apexPose = combatPose(slamAct, t + 210);
  assert.equal(apexPose?.animStyle, "jump-slam");
  applyCombatPose(bike.rig, apexPose);
  assert.ok(bike.rig.character.bodyPivot.position.y > 0.85, "Jump-slam apex should leap visibly upward");
});
