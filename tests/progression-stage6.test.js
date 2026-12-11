import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { WebSocket } from "ws";
import * as THREE from "three";
import { createGameServer } from "../server/index.js";
import { SqliteAccountStore } from "../server/progression/AccountStore.js";
import { AVATAR_CATALOG, PROTOCOL_VERSION } from "../src/core/network/protocol.js";
import {
  calculateCombatDamage,
  CLASS_ARCHETYPES,
  computeCharacterStats,
  computeDamageReductionRatio,
  HP_RULES,
} from "../src/core/progression/statsCatalog.js";
import { CombatStatsController } from "../src/core/world/CombatStatsController.js";
import { updateOverheadHpBar, disposeOverheadHpBar } from "../src/core/vehicle/OverheadHpBar.js";
import {
  renderHudPlayerProfile,
  renderLobbyCharacterCard,
} from "../src/ui/SessionUI.js";
import { renderStatsDetailHtml } from "../src/ui/StatsPanelUI.js";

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

async function waitFor(predicate, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = predicate();
    if (val) return val;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error("Timed out waiting for condition");
}

test("Stage 6 computeCharacterStats differentiates 6 archetypes & Lv.10 growth curves", () => {
  assert.deepEqual(Object.keys(CLASS_ARCHETYPES).sort(), [
    "agile",
    "archer",
    "heavy",
    "mage",
    "tactician",
    "vanguard",
  ]);

  const lv10Stats = Object.fromEntries(
    AVATAR_CATALOG.map((av) => [
      av.id,
      computeCharacterStats({ avatarId: av.id, level: 10 }),
    ]),
  );

  // Check Buffalo vs Boy at Lv.10: Buffalo has higher HP & ATK, lower DEF & AGI
  assert.ok(
    lv10Stats.buffalo.maxHp > lv10Stats.boy.maxHp,
    `expected buffalo HP (${lv10Stats.buffalo.maxHp}) > boy HP (${lv10Stats.boy.maxHp})`,
  );
  assert.ok(
    lv10Stats.buffalo.atk > lv10Stats.boy.atk,
    `expected buffalo ATK (${lv10Stats.buffalo.atk}) > boy ATK (${lv10Stats.boy.atk})`,
  );
  assert.ok(
    lv10Stats.buffalo.def < lv10Stats.boy.def,
    `expected buffalo DEF (${lv10Stats.buffalo.def}) < boy DEF (${lv10Stats.boy.def})`,
  );
  assert.ok(
    lv10Stats.buffalo.agi < lv10Stats.boy.agi,
    `expected buffalo AGI (${lv10Stats.buffalo.agi}) < boy AGI (${lv10Stats.boy.agi})`,
  );

  // Check Cat at Lv.10: highest CRIT_RATE & AGI across all 8 characters, lower DEF than frontliners
  for (const av of AVATAR_CATALOG) {
    if (av.id === "cat") continue;
    assert.ok(
      lv10Stats.cat.critRate > lv10Stats[av.id].critRate,
      `expected cat CRIT_RATE (${lv10Stats.cat.critRate}) > ${av.id} (${lv10Stats[av.id].critRate})`,
    );
    assert.ok(
      lv10Stats.cat.agi > lv10Stats[av.id].agi,
      `expected cat AGI (${lv10Stats.cat.agi}) > ${av.id} (${lv10Stats[av.id].agi})`,
    );
  }
  assert.ok(lv10Stats.cat.def < lv10Stats.boy.def);
  assert.ok(lv10Stats.cat.def < lv10Stats.girl.def);

  // Mage ('scholar') holds the lowest HP/DEF/AGI & highest skillPowerPct; Archer ('ao-dai-woman') holds highest CRIT DMG
  assert.ok(lv10Stats.scholar.skillPowerPct > lv10Stats.girl.skillPowerPct);
  assert.ok(lv10Stats.scholar.skillPowerPct > lv10Stats.buffalo.skillPowerPct);
  assert.ok(lv10Stats.girl.skillPowerPct > lv10Stats.boy.skillPowerPct);
  for (const av of AVATAR_CATALOG) {
    if (av.id !== "scholar") {
      assert.ok(lv10Stats.scholar.maxHp < lv10Stats[av.id].maxHp);
      assert.ok(lv10Stats.scholar.def < lv10Stats[av.id].def);
      assert.ok(lv10Stats.scholar.agi < lv10Stats[av.id].agi);
    }
    if (av.id !== "ao-dai-woman") {
      assert.ok(lv10Stats["ao-dai-woman"].critDmg > lv10Stats[av.id].critDmg);
    }
  }

  // Passive skill rank enhances archetype stat
  const boyPassiveR5 = computeCharacterStats({
    avatarId: "boy",
    level: 10,
    skills: [{ skillId: "boy-passive", skillLevel: 5 }],
  });
  assert.ok(boyPassiveR5.def > lv10Stats.boy.def);
  assert.ok(boyPassiveR5.maxHp > lv10Stats.boy.maxHp);
});

test("Stage 6 calculateCombatDamage applies 100/(100+DEF) mitigation and CRIT_DMG multiplier", () => {
  assert.equal(computeDamageReductionRatio(100), 0.5);

  const attacker = computeCharacterStats({ avatarId: "buffalo", level: 10 }); // atk=78, critRate=7.3, critDmg=168
  const lowDefTarget = computeCharacterStats({ avatarId: "cat", level: 10 }); // def=17
  const highDefTarget = computeCharacterStats({ avatarId: "boy", level: 10 }); // def=58

  const nonCritLowDef = calculateCombatDamage({
    attackerStats: attacker,
    defenderStats: lowDefTarget,
    critRoll: 0.99,
  });
  const nonCritHighDef = calculateCombatDamage({
    attackerStats: attacker,
    defenderStats: highDefTarget,
    critRoll: 0.99,
  });
  assert.equal(nonCritLowDef.isCrit, false);
  assert.equal(
    nonCritLowDef.damage,
    Math.round(attacker.atk * (100 / (100 + lowDefTarget.def))),
  );
  assert.ok(nonCritLowDef.damage > nonCritHighDef.damage);

  const critHit = calculateCombatDamage({
    attackerStats: attacker,
    defenderStats: highDefTarget,
    critRoll: 0, // guaranteed crit since critRate > 0
  });
  assert.equal(critHit.isCrit, true);
  assert.equal(critHit.critMultiplier, attacker.critDmg / 100);
  assert.equal(
    critHit.damage,
    Math.round(
      attacker.atk * (100 / (100 + highDefTarget.def)) * (attacker.critDmg / 100),
    ),
  );

  // Skill power bonus boosts rawDamage when isSkill is true
  const skillHit = calculateCombatDamage({
    attackerStats: { atk: 40, critRate: 0, critDmg: 150, skillPowerPct: 25 },
    defenderStats: { def: 100 },
    isSkill: true,
    critRoll: 0.99,
  });
  // effectiveRaw = 40 * 1.25 = 50, mitigation = 0.5 => 25
  assert.equal(skillHit.damage, 25);
});

test("Stage 6 Room syncs stats_sync, enforces KO stun lock, heals out of combat, and auto-respawns PvE KO at 100% HP with zero penalty", async () => {
  const db = new DatabaseSync(":memory:");
  let now = 400_000;
  const accountStore = new SqliteAccountStore(createDurableSqlAdapter(db), {
    pepper: "stage6-room-pepper",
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
    const resCreate = await fetch(`${baseHttp}/api/account/guest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Chiến Binh Huế", selectedAvatar: "boy" }),
    });
    assert.equal(resCreate.status, 201);
    const { sessionToken, account } = await resCreate.json();

    // Seed Lv.5 & 150 Xu on account so we verify zero EXP/Xu loss on KO
    await accountStore.saveProgressionBatch([
      {
        id: account.id,
        level: 5,
        exp: 65,
        coins: 150,
        selectedAvatar: "boy",
        characters: [
          {
            avatarId: "boy",
            level: 5,
            exp: 65,
            unlocked: true,
            unlockedVia: "default",
          },
          {
            avatarId: "cat",
            level: 1,
            exp: 0,
            unlocked: true,
            unlockedVia: "level",
          },
        ],
      },
    ]);

    ws = new WebSocket(baseWs);
    const msgs = [];
    ws.on("message", (buf) => msgs.push(JSON.parse(buf.toString())));
    await once(ws, "open");
    ws.send(
      JSON.stringify({
        type: "join",
        version: PROTOCOL_VERSION,
        name: "Chiến Binh Huế",
        region: "quoc-hoc",
        avatar: "boy",
        sessionToken,
      }),
    );

    const welcome = await waitFor(() => msgs.find((m) => m.type === "welcome"));
    const joinSync = await waitFor(() =>
      msgs.find((m) => m.type === "stats_sync" && m.reason === "join"),
    );
    const expectedBoyLv5 = computeCharacterStats({ avatarId: "boy", level: 5 });
    assert.equal(welcome.profile.hp, expectedBoyLv5.maxHp);
    assert.equal(welcome.profile.maxHp, expectedBoyLv5.maxHp);
    assert.equal(joinSync.hp, expectedBoyLv5.maxHp);
    assert.equal(joinSync.stats.def, expectedBoyLv5.def);

    const player = app.room.players.get(welcome.id);
    const initialX = player.x;
    const initialZ = player.z;

    // 1. Apply partial non-lethal damage
    const hit1 = app.room.applyDamageToPlayer(player, {
      rawDamage: 100,
      allowCrit: false,
      attackerName: "Mèo hoang",
      kind: "pve",
    });
    assert.equal(hit1.ko, false);
    assert.ok(hit1.damage > 0 && hit1.hp < hit1.maxHp);
    const hitMsg1 = await waitFor(() =>
      msgs.find((m) => m.type === "combat_hit" && m.hp === hit1.hp),
    );
    assert.equal(hitMsg1.targetId, player.id);

    // 2. While in combat (< regenDelayMs), HP does NOT regenerate
    now += HP_RULES.regenDelayMs - 500;
    app.room.tickCombatHealth(now);
    assert.equal(player.hp, hit1.hp);

    // 3. After regenDelayMs + 2s out of combat, HP regenerates smoothly
    now += 2500;
    app.room.tickCombatHealth(now);
    assert.ok(player.hp > hit1.hp, `expected regenerated hp (${player.hp}) > ${hit1.hp}`);
    const regenSync = await waitFor(() =>
      msgs.find((m) => m.type === "stats_sync" && m.reason === "regen"),
    );
    assert.equal(regenSync.hp, player.hp);

    // 4. Apply lethal damage -> triggers 5s PvE KO & blocks movement/skills
    const lethal = app.room.applyDamageToPlayer(player, {
      rawDamage: 5000,
      allowCrit: false,
      attackerName: "Trâu Thủ Lĩnh",
      kind: "pve",
    });
    assert.equal(lethal.ko, true);
    assert.equal(player.hp, 0);
    assert.equal(player.koKind, "pve");
    assert.equal(player.koUntil, now + HP_RULES.pveStunMs);

    const koHitMsg = await waitFor(() =>
      msgs.find((m) => m.type === "combat_hit" && m.ko === true),
    );
    assert.equal(koHitMsg.hp, 0);

    // Attempt movement and skill use during KO -> blocked
    now += 500;
    app.room.state(player, {
      seq: 10,
      region: "quoc-hoc",
      x: initialX + 5,
      y: 0.25,
      z: initialZ + 5,
      heading: 0,
      speed: 4,
      lean: 0,
      avatar: "boy",
      stance: "run",
      jumpHeight: 0,
    });
    assert.equal(player.x, initialX);
    assert.equal(player.z, initialZ);

    const skillBlocked = app.room.useSkill(player, { slotKey: "active1" });
    assert.equal(skillBlocked, false);

    // 5. Advance clock past 5s pveStunMs -> auto-respawn at 100% HP, zero EXP/Xu loss
    now += HP_RULES.pveStunMs;
    app.room.tickCombatHealth(now);
    assert.equal(player.hp, expectedBoyLv5.maxHp);
    assert.equal(player.koUntil, 0);
    assert.equal(player.accountLevel, 5);
    assert.equal(player.accountExp, 65);
    assert.equal(player.accountCoins, 150);

    const respawnRelocate = await waitFor(() =>
      msgs.find((m) => m.type === "relocate" && m.reason === "pve_respawn"),
    );
    assert.equal(respawnRelocate.player.hp, expectedBoyLv5.maxHp);
    assert.equal(respawnRelocate.player.ko, false);
    const respawnSync = await waitFor(() =>
      msgs.find((m) => m.type === "stats_sync" && m.reason === "respawn"),
    );
    assert.equal(respawnSync.hp, expectedBoyLv5.maxHp);

    // 6. Live switch avatar to 'cat' (Lv.1) updates player RPG stats & maxHp
    now += 300;
    app.room.state(player, {
      seq: 11,
      region: "quoc-hoc",
      x: player.x,
      y: 0.25,
      z: player.z,
      heading: 0,
      speed: 0,
      lean: 0,
      avatar: "cat",
      stance: "idle",
      jumpHeight: 0,
    });
    const catStats = computeCharacterStats({ avatarId: "cat", level: 1 });
    assert.equal(player.avatar, "cat");
    assert.equal(player.maxHp, catStats.maxHp);
    assert.equal(player.rpgStats.critRate, catStats.critRate);
  } finally {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.close();
      await once(ws, "close").catch(() => {});
    }
    await app.close();
    db.close();
  }
});

test("Stage 6 CombatStatsController handles solo damage, regen, 5s KO respawn, and tag-chase move-speed parity", () => {
  let now = 10_000;
  let posed = null;
  const mockGame = {
    online: null,
    bike: {
      avatarId: "cat",
      position: { x: 25, z: 30 },
      motion: { speed: 5, heading: 0 },
    },
    district: {
      spawn: { x: 10, z: 12, heading: 1.2 },
    },
    gameMode: { modeId: "free-roam" },
    setPose(x, z, heading) {
      posed = { x, z, heading };
    },
  };

  const ctrl = new CombatStatsController(mockGame, { now: () => now });
  ctrl.syncProfile({ level: 10, selectedAvatar: "cat" });

  // Free-roam applies AGI speed bonus (> 1); tag-chase locks move speed multiplier to 1
  assert.ok(ctrl.getMoveSpeedMultiplier() > 1);
  mockGame.gameMode.modeId = "tag-chase";
  assert.equal(ctrl.getMoveSpeedMultiplier(), 1);
  mockGame.gameMode.modeId = "free-roam";

  // Solo damage & out-of-combat regen
  const dmg = ctrl.applyDamage({ rawDamage: 60, allowCrit: false });
  assert.equal(dmg.ko, false);
  const injuredHp = ctrl.hp;
  assert.ok(injuredHp < ctrl.maxHp);

  now += HP_RULES.regenDelayMs + 2000;
  ctrl.update(0.05, 5);
  assert.ok(ctrl.hp > injuredHp);

  // Lethal hit -> 5s KO, then auto respawn locally to nearest safe spot with 100% HP
  const lethal = ctrl.applyDamage({ rawDamage: 9999, allowCrit: false });
  assert.equal(lethal.ko, true);
  assert.equal(ctrl.isKoActive(now), true);
  assert.equal(mockGame.bike.motion.speed, 0);

  now += HP_RULES.pveStunMs + 10;
  ctrl.update(0.05, 10);
  assert.equal(ctrl.isKoActive(now), false);
  assert.equal(ctrl.hp, ctrl.maxHp);
  assert.deepEqual(posed, { x: 10, z: 12, heading: 1.2 });
});

test("Stage 6 OverheadHpBar displays always by default and supports hideWhenFull option", () => {
  const prevDocument = globalThis.document;
  const mockCtx = {
    clearRect() {},
    beginPath() {},
    roundRect() {},
    fill() {},
    stroke() {},
    fillRect() {},
    fillText() {},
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
    const bike = new THREE.Group();
    bike.rider = new THREE.Group();
    bike.add(bike.rider);
    bike.headTopY = 1.5;

    // Default: always displays above character head even at 100% HP
    assert.equal(updateOverheadHpBar(bike, { hp: 200, maxHp: 200 }), true);
    assert.equal(bike.hpBar.sprite.visible, true);

    // hideWhenFull: hides at 100% HP
    assert.equal(updateOverheadHpBar(bike, { hp: 200, maxHp: 200, hideWhenFull: true }), false);
    assert.equal(bike.hpBar.sprite.visible, false);

    // Injured -> attaches & shows
    assert.equal(updateOverheadHpBar(bike, { hp: 120, maxHp: 200, hideWhenFull: true }), true);
    assert.equal(bike.hpBar.sprite.visible, true);

    // Healed back to 100% with hideWhenFull -> hides; default -> stays visible
    assert.equal(updateOverheadHpBar(bike, { hp: 200, maxHp: 200, hideWhenFull: true }), false);
    assert.equal(bike.hpBar.sprite.visible, false);
    assert.equal(updateOverheadHpBar(bike, { hp: 200, maxHp: 200 }), true);
    assert.equal(bike.hpBar.sprite.visible, true);

    // KO at 0 HP -> shows
    assert.equal(updateOverheadHpBar(bike, { hp: 0, maxHp: 200, ko: true }), true);
    assert.equal(bike.hpBar.sprite.visible, true);

    disposeOverheadHpBar(bike);
    assert.equal(bike.hpBar, null);
  } finally {
    globalThis.document = prevDocument;
  }
});

test("Stage 6 HUD HP bar, Lobby character card, and 6-stat detail modal HTML render accurately", () => {
  const hudHtml = renderHudPlayerProfile({
    name: "Thảo Huế",
    avatarId: "buffalo",
    level: 10,
    exp: 50,
    nextLevelExp: 280,
    coins: 420,
    hp: 310,
    maxHp: 526,
    ko: false,
  });
  assert.match(hudHtml, /id="current-user-hp-fill"/);
  assert.match(hudHtml, /310\/526 HP/);

  const hudKoHtml = renderHudPlayerProfile({
    name: "Thảo Huế",
    avatarId: "buffalo",
    level: 10,
    hp: 0,
    maxHp: 526,
    ko: true,
  });
  assert.match(hudKoHtml, /player-hud-badge is-ko/);
  assert.match(hudKoHtml, />CHOÁNG</);

  const lobbyCardHtml = renderLobbyCharacterCard({
    avatarId: "cat",
    level: 10,
  });
  assert.match(lobbyCardHtml, /id="lobby-stats-btn"/);
  assert.match(lobbyCardHtml, /Sát thủ Chí mạng/);
  assert.match(lobbyCardHtml, /Sức mạnh<\/span><strong[^>]*>56<\/strong>/);
  assert.match(lobbyCardHtml, /Tỉ lệ CM<\/span><strong[^>]*>29\.5%<\/strong>/);

  const detailHtml = renderStatsDetailHtml({
    avatarId: "scholar",
    level: 10,
    hp: 250,
    maxHp: 1106,
  });
  assert.match(detailHtml, /HP · Máu tối đa/);
  assert.match(detailHtml, /ATK · Công vật lý/);
  assert.match(detailHtml, /DEF · Phòng thủ/);
  assert.match(detailHtml, /AGI · Nhanh nhẹn/);
  assert.match(detailHtml, /CRIT RATE · Tỉ lệ CM/);
  assert.match(detailHtml, /CRIT DMG · ST Chí mạng/);
  assert.match(detailHtml, /100 \/ \(100 \+ 13\)/);
});
