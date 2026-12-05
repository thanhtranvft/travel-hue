import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { AVATAR_CATALOG, PROTOCOL_VERSION } from "../src/core/network/protocol.js";
import {
  SKILL_MAX_RANK,
  SKILL_UPGRADE_COSTS,
  RAGE_CONFIG,
  computeEffectiveCooldownMs,
  formatSkillRankSummary,
  getCharacterSkillKit,
  getNextUpgradeCost,
  getSkillDefinition,
  getSkillRankFromList,
  getSkillRankStats,
} from "../src/core/progression/skillsCatalog.js";
import {
  MemoryAccountStore,
  SqliteAccountStore,
} from "../server/progression/AccountStore.js";
import { createGameServer } from "../server/index.js";
import { Room } from "../server/Room.js";
import { SkillController } from "../src/core/world/SkillController.js";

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

function makeTestAreas() {
  return new Map([
    [
      "quoc-hoc",
      {
        spawn: { x: 0, z: 0, heading: 0 },
        spawnSlots: [
          { x: 0, z: 0, heading: 0 },
          { x: 3, z: 0, heading: 0 },
          { x: 6, z: 0, heading: 0 },
        ],
        region: {
          path: [
            [-60, 0],
            [60, 0],
          ],
          radius: 40,
          extensions: [],
        },
        landmarks: [
          {
            id: "quoc-hoc-gate",
            title: "Cổng Quốc Học",
            x: 10,
            z: 0,
            radius: 15,
            exp: 40,
            coins: 12,
          },
        ],
      },
    ],
  ]);
}

function makeRecorder(inbox) {
  return (payload) => {
    inbox.push(typeof payload === "string" ? JSON.parse(payload) : payload);
  };
}

test("skillsCatalog defines complete 4-skill × 5-rank kits for all 8 avatars across Free-Roam and Tag-Chase", () => {
  assert.deepEqual(SKILL_UPGRADE_COSTS, { 2: 40, 3: 90, 4: 160, 5: 250 });
  assert.equal(AVATAR_CATALOG.length, 8);

  for (const avatar of AVATAR_CATALOG) {
    const kit = getCharacterSkillKit(avatar.id);
    assert.ok(kit, `Missing kit for ${avatar.id}`);
    assert.equal(kit.avatarId, avatar.id);
    assert.equal(kit.skills.length, 4);
    assert.deepEqual(
      kit.skills.map((s) => s.slotKey),
      ["passive", "active1", "active2", "rage"],
    );

    for (const skill of kit.skills) {
      assert.equal(getSkillDefinition(skill.id)?.id, skill.id);
      assert.equal(skill.ranks.length, SKILL_MAX_RANK);
      for (let rank = 1; rank <= SKILL_MAX_RANK; rank++) {
        const fr = getSkillRankStats(skill, rank, "free-roam");
        const tc = getSkillRankStats(skill, rank, "tag-chase");
        assert.ok(fr && typeof fr === "object");
        assert.ok(tc && typeof tc === "object");
        assert.ok(formatSkillRankSummary(skill, rank, "free-roam").length > 3);
        assert.ok(formatSkillRankSummary(skill, rank, "tag-chase").length > 3);
      }
      if (skill.slotKey === "active1" || skill.slotKey === "active2") {
        const cdFree1 = getSkillRankStats(skill, 1, "free-roam").cooldownMs;
        const cdFree5 = getSkillRankStats(skill, 5, "free-roam").cooldownMs;
        const cdChase1 = getSkillRankStats(skill, 1, "tag-chase").cooldownMs;
        assert.ok(cdFree1 >= 4000);
        assert.ok(cdFree5 <= cdFree1);
        assert.ok(cdChase1 >= cdFree1);
      }
    }
  }

  assert.equal(getNextUpgradeCost(1), 40);
  assert.equal(getNextUpgradeCost(4), 250);
  assert.equal(getNextUpgradeCost(5), null);
  assert.equal(getSkillRankFromList([], "boy:active1"), 1);
  assert.equal(
    getSkillRankFromList([{ skillId: "boy:active1", skillLevel: 4 }], "boy:active1"),
    4,
  );
  assert.equal(computeEffectiveCooldownMs(10000, { cooldownReducePct: 20 }), 8000);
});

test("AccountStore.upgradeSkill persists Ranks 1..5 in Memory and SQLite stores and enforces Coins & avatar locks", async () => {
  const mem = new MemoryAccountStore();
  const created = await mem.createGuestAccount({ name: "Nam", selectedAvatar: "boy" });
  const tok = created.sessionToken;

  // Insufficient coins at start (0 < 40)
  const poor = await mem.upgradeSkill({ sessionToken: tok, skillId: "boy:active1" });
  assert.equal(poor.error, "INSUFFICIENT_COINS");

  // Locked avatar skill rejected at Lv.1
  await mem.saveProgressionBatch([{ id: created.account.id, coins: 600, level: 1 }]);
  const locked = await mem.upgradeSkill({
    sessionToken: tok,
    skillId: "scholar:active1",
  });
  assert.equal(locked.error, "AVATAR_LOCKED");

  // Upgrade boy:active1 from Rank 1 -> Rank 5 (40 + 90 + 160 + 250 = 540 Xu)
  for (let expectedRank = 2; expectedRank <= 5; expectedRank++) {
    const up = await mem.upgradeSkill({ sessionToken: tok, skillId: "boy:active1" });
    assert.equal(up.error, undefined);
    assert.equal(up.skill.skillLevel, expectedRank);
    assert.equal(up.cost, SKILL_UPGRADE_COSTS[expectedRank]);
  }
  assert.equal((await mem.getBySessionToken({ sessionToken: tok })).account.coins, 60);

  const maxed = await mem.upgradeSkill({ sessionToken: tok, skillId: "boy:active1" });
  assert.equal(maxed.error, "MAX_RANK");

  // SQLite persistence check across store re-instantiation
  const db = new DatabaseSync(":memory:");
  try {
    const sq1 = new SqliteAccountStore(createDurableSqlAdapter(db));
    const c1 = await sq1.createGuestAccount({ name: "Lan", selectedAvatar: "girl" });
    await sq1.saveProgressionBatch([{ id: c1.account.id, coins: 150, level: 1 }]);
    const upSq = await sq1.upgradeSkill({
      sessionToken: c1.sessionToken,
      skillId: "girl:passive",
    });
    assert.equal(upSq.skill.skillLevel, 2);
    assert.equal(upSq.account.coins, 110);

    const sq2 = new SqliteAccountStore(createDurableSqlAdapter(db));
    const loaded = await sq2.getBySessionToken({ sessionToken: c1.sessionToken });
    assert.equal(loaded.account.coins, 110);
    assert.equal(
      getSkillRankFromList(loaded.skills, "girl:passive"),
      2,
    );
  } finally {
    db.close();
  }
});

test("POST /api/account/skills/upgrade validates auth, updates DB coins/skills, and notifies API response", async () => {
  const app = await createGameServer();
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Unauthorized without Bearer token
    const noAuth = await fetch(`${baseUrl}/api/account/skills/upgrade`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ skillId: "boy:active1" }),
    });
    assert.equal(noAuth.status, 401);

    const createdRes = await fetch(`${baseUrl}/api/account/guest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Tú", selectedAvatar: "boy" }),
    });
    const created = await createdRes.json();
    assert.equal(createdRes.status, 201);

    // Grant Xu directly through the store backing the HTTP server
    await app.accountStore.saveProgressionBatch([
      { id: created.account.id, coins: 100 },
    ]);

    const upRes = await fetch(`${baseUrl}/api/account/skills/upgrade`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${created.sessionToken}`,
      },
      body: JSON.stringify({ skillId: "boy:rage" }),
    });
    const upBody = await upRes.json();
    assert.equal(upRes.status, 200);
    assert.equal(upBody.ok, true);
    assert.equal(upBody.skill.skillLevel, 2);
    assert.equal(upBody.cost, 40);
    assert.equal(upBody.account.coins, 60);
    assert.equal(getSkillRankFromList(upBody.skills, "boy:rage"), 2);

    const meRes = await fetch(`${baseUrl}/api/account/me`, {
      headers: { authorization: `Bearer ${created.sessionToken}` },
    });
    const meBody = await meRes.json();
    assert.equal(meBody.account.coins, 60);
    assert.equal(getSkillRankFromList(meBody.skills, "boy:rage"), 2);
  } finally {
    await app.close();
  }
});

test("Room skill engine handles Rage accrual/locking, cooldowns, dash clamping, charm passive scaling, and Tag-Chase shield absorb", () => {
  let now = 10_000;
  const room = new Room(makeTestAreas(), { now: () => now });
  const p1Msgs = [];
  const p2Msgs = [];

  const { player: p1 } = room.join(
    {
      version: PROTOCOL_VERSION,
      name: "Cậu Bé",
      region: "quoc-hoc",
      avatar: "boy",
      gameMode: "free-roam",
    },
    makeRecorder(p1Msgs),
  );
  const { player: p2 } = room.join(
    {
      version: PROTOCOL_VERSION,
      name: "Mèo Vàng",
      region: "quoc-hoc",
      avatar: "cat",
      gameMode: "free-roam",
    },
    makeRecorder(p2Msgs),
  );

  // Rage insufficient -> rejected
  assert.equal(room.useSkill(p1, "rage"), false);
  const noRageAck = p1Msgs.findLast((m) => m.type === "skill_ack");
  assert.equal(noRageAck.rejected, true);
  assert.equal(noRageAck.reason, "NO_RAGE");

  // Cast active2 -> dashes forward + grants +10 Rage + puts active2 on cooldown
  const oldX = p1.x;
  assert.equal(room.useSkill(p1, "active2", { heading: Math.PI / 2 }), true);
  const castAck = p1Msgs.findLast((m) => m.type === "skill_ack");
  assert.equal(castAck.rejected, false);
  assert.equal(castAck.skillId, "boy:active2");
  assert.equal(castAck.rage, RAGE_CONFIG.activeCastGain);
  assert.ok(p1.x > oldX);

  const fxBroadcast = p2Msgs.findLast((m) => m.type === "skill_fx");
  assert.equal(fxBroadcast.skillId, "boy:active2");
  assert.equal(fxBroadcast.casterId, p1.id);

  // Immediate recast rejected by cooldown
  assert.equal(room.useSkill(p1, "active2"), false);
  assert.equal(p1Msgs.findLast((m) => m.type === "skill_ack").reason, "COOLDOWN");

  // Fill Rage to 100 and trigger boy:rage
  room.addRage(p1, 100, "landmark", { now, forceSync: true });
  assert.equal(p1.rage, 100);
  assert.equal(room.useSkill(p1, "rage"), true);
  assert.equal(p1.rage, 0);
  assert.equal(room.isRageActive(p1, now), true);

  // Rage stays 0 while Rage state is active
  room.addRage(p1, 25, "orb", { now });
  assert.equal(p1.rage, 0);

  // Boy sustained stride passive turns active after sustainedMoveMs >= 2500
  p1.sustainedMoveMs = 2600;
  assert.ok(room.skillSpeedMultiplierFor(p1, now) > 1.0);

  // Ao Dai Woman passive extends charm boost duration on Room.useCharm
  const aodaiMsgs = [];
  const { player: aodai } = room.join(
    {
      version: PROTOCOL_VERSION,
      name: "Nữ Áo Dài",
      region: "quoc-hoc",
      avatar: "ao-dai-woman",
      gameMode: "free-roam",
    },
    makeRecorder(aodaiMsgs),
  );
  aodai.inventory["10"] = 1;
  room.useCharm(aodai, "10");
  const boostAck = aodaiMsgs.findLast((m) => m.type === "boost_ack");
  assert.ok(boostAck && boostAck.rejected === false);
  // Base 10% charm is 5000ms; +15% passive at Rank 1 => 5750ms
  assert.ok(boostAck.remainingMs >= 5600);

  // Cat lateral evade active2 clamps inside map and moves sideways
  const catStartZ = p2.z;
  assert.equal(room.useSkill(p2, "active2", { heading: 0, steerDir: 1 }), true);
  assert.notEqual(p2.z, catStartZ);

  // Tag-Chase mode: skill shield blocks tagger hit
  const tcRoom = new Room(makeTestAreas(), { now: () => now });
  const pAMsgs = [];
  const pBMsgs = [];
  const { player: pA } = tcRoom.join(
    {
      version: PROTOCOL_VERSION,
      name: "Player A",
      region: "quoc-hoc",
      avatar: "boy",
      gameMode: "tag-chase",
    },
    makeRecorder(pAMsgs),
  );
  const { player: pB } = tcRoom.join(
    {
      version: PROTOCOL_VERSION,
      name: "Player B",
      region: "quoc-hoc",
      avatar: "buffalo",
      gameMode: "tag-chase",
    },
    makeRecorder(pBMsgs),
  );

  const tcState = tcRoom.ensureModeState(tcRoom.roomKeyForPlayer(pA), "tag-chase");
  // Step tick() from waiting -> countdown -> playing -> chase stage
  tcState.tick(tcRoom, null, now);
  now += 5000;
  tcState.tick(tcRoom, null, now);
  now += 150000;
  tcState.tick(tcRoom, null, now);

  const hunter = pA.tagStats?.role === "hunter" ? pA : pB;
  const runner = hunter === pA ? pB : pA;
  const runnerMsgs = runner === pA ? pAMsgs : pBMsgs;
  hunter.x = 5;
  hunter.z = 0;
  runner.x = 6.2;
  runner.z = 0;
  hunter.stunnedUntil = 0;
  runner.skillShieldHits = 0;
  runner.skillShieldUntil = 0;

  // Give runner buffalo:active2 shield and trigger collision against hunter
  runner.avatar = "buffalo";
  assert.equal(tcRoom.useSkill(runner, "active2"), true);
  assert.ok((runner.skillShieldHits || 0) >= 1);

  tcState.onCollision(hunter, runner, tcRoom, now, { x: hunter.x, z: hunter.z });
  const shieldBanner = runnerMsgs.findLast(
    (m) => m.type === "mode_event" && m.event === "shield_block",
  );
  assert.ok(shieldBanner && shieldBanner.role === "defender");
  assert.equal(runner.skillShieldHits, 0);
  assert.equal(runner.tagStats.role, "runner");
  assert.ok(runner.rage > RAGE_CONFIG.activeCastGain);
});

test("Client SkillController handles offline cooldowns, Rage, shield absorb, reward multipliers, and HUD summary", () => {
  const bikePos = { x: 0, z: 0, y: 0 };
  let speed = 5;
  const mockGame = {
    online: null,
    sessionActive: true,
    stun: 0,
    collisionCooldown: 0,
    district: { id: "quoc-hoc" },
    gameMode: { modeId: "free-roam" },
    audio: { playSkillCast() {}, playRageReady() {}, playSkillBlocked() {}, playShieldBlock() {} },
    bike: {
      avatarId: "dog",
      position: bikePos,
      motion: { heading: 0, get speed() { return speed; }, set speed(v) { speed = v; } },
      stance: "run",
    },
    expOrbs: {
      orbs: [
        { x: 8, y: 1, z: 4, tier: "lotus" },
        { x: 18, y: 1, z: 0, tier: "seal" },
      ],
    },
    charms: { charms: [] },
    applyRelocate() {},
  };

  const skills = new SkillController(mockGame);
  skills.syncAccountSkills([{ skillId: "dog:active1", skillLevel: 3 }]);
  assert.equal(skills.getSkillRank("dog:active1"), 3);

  // Cast active1 (beacon) and verify beacon targets highest priority rare orb
  const castOk = skills.useSkill("active1");
  assert.equal(castOk, true);
  assert.equal(skills.getBeaconTarget()?.tier, "seal");
  assert.ok(skills.rage >= RAGE_CONFIG.activeCastGain);

  // Recast immediately is blocked by cooldown
  assert.equal(skills.useSkill("active1"), false);

  // Switch to buffalo and cast active2 shield offline -> absorbs traffic hit
  mockGame.bike.avatarId = "buffalo";
  assert.equal(skills.useSkill("active2"), true);
  assert.equal(skills.tryConsumeShield({ pause: 0 }), true);
  assert.equal(skills.tryConsumeShield({ pause: 0 }), false);

  // Switch to scholar -> Rage fills to 100 -> cast activates Rage and boosts EXP & Coin multipliers
  mockGame.bike.avatarId = "scholar";
  skills.addRage(100, "landmark");
  assert.equal(skills.rage, 100);
  const preHud = skills.getHudSummary();
  assert.equal(preHud.rageReady, true);

  assert.equal(skills.useSkill("rage"), true);
  const activeHud = skills.getHudSummary();
  assert.equal(activeHud.rageActive, true);
  assert.equal(activeHud.rageValue, 0);
  const mults = skills.getRewardBonusMultipliers("orb");
  assert.ok(mults.expMult >= 1.3);
  assert.ok(mults.coinMult >= 1.3);

  skills.dispose();
});
