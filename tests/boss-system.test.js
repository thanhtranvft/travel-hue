import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createWorkerAreasMap } from "../worker/areasData.js";
import { buildRegionMonsterSpawns } from "../src/core/combat/monsterSpawns.js";
import {
  BOSS_ARCHETYPE_KINDS,
  BOSS_LEVEL_TIERS,
  BOSS_RESPAWN_MS,
  getMonsterSpec,
  scaleMonsterStats,
} from "../src/core/combat/monstersCatalog.js";
import { MonsterWorldSim } from "../src/core/combat/monsterAI.js";
import { MonsterController } from "../src/core/world/MonsterController.js";
import { AutoNavigateController } from "../src/core/world/AutoNavigateController.js";
import { BicycleMotion } from "../src/core/vehicle/BicycleMotion.js";
import {
  formatCountdownMmSs,
  initializeBossDirectoryUI,
  renderBossHudIconSvg,
  renderBossIconSvg,
} from "../src/ui/BossDirectoryUI.js";

test("All 4 maps spawn 50 bosses (5 species at each tier Lv.10..100) and scale stats cleanly", () => {
  const areas = createWorkerAreasMap();
  assert.deepEqual(BOSS_LEVEL_TIERS, [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  assert.equal(BOSS_ARCHETYPE_KINDS.length, 12);
  assert.equal(BOSS_RESPAWN_MS, 180_000);

  for (const [id, area] of areas.entries()) {
    const spawns = buildRegionMonsterSpawns(area);
    const bosses = spawns.filter((s) => getMonsterSpec(s.kind).isBoss);
    assert.equal(bosses.length, 50, `${id}: expected 50 bosses`);

    const mapKinds = new Set(bosses.map((b) => b.kind));
    for (const expectedKind of BOSS_ARCHETYPE_KINDS) {
      assert.ok(mapKinds.has(expectedKind), `${id}: map missing boss species ${expectedKind}`);
    }

    for (const tier of BOSS_LEVEL_TIERS) {
      const tierBosses = bosses.filter((b) => b.level === tier);
      assert.equal(tierBosses.length, 5, `${id}: tier Lv.${tier} must have 5 bosses`);
      const kinds = new Set(tierBosses.map((b) => b.kind));
      assert.equal(kinds.size, 5, `${id}: tier Lv.${tier} must have 5 distinct boss species`);
    }
  }

  for (const kind of BOSS_ARCHETYPE_KINDS) {
    const spec = getMonsterSpec(kind);
    assert.equal(spec.respawnMs, 180_000);
    const lv10 = scaleMonsterStats(spec, 10);
    const lv100 = scaleMonsterStats(spec, 100);
    assert.ok(lv100.maxHp > lv10.maxHp * 3);
    assert.ok(lv100.atk > lv10.atk * 2);
    assert.ok(lv100.def > lv10.def * 2);
    assert.ok(lv100.expReward > lv10.expReward * 2);
  }
});

test("Small monsters group into packs of ~10 with packId and rally packmates on combat", () => {
  const areas = createWorkerAreasMap();
  for (const [id, area] of areas.entries()) {
    const spawns = buildRegionMonsterSpawns(area);
    const smalls = spawns.filter((s) => !getMonsterSpec(s.kind).isBoss);
    const byPack = new Map();
    for (const s of smalls) {
      assert.ok(s.packId, `${id}: small monster ${s.id} must have packId`);
      const arr = byPack.get(s.packId) || [];
      arr.push(s);
      byPack.set(s.packId, arr);
    }
    assert.ok(byPack.size >= 3, `${id}: expected at least 3 monster packs`);
    for (const [packId, members] of byPack.entries()) {
      assert.equal(members.length, 10, `${id}/${packId}: expected pack size 10`);
      const cx = members.reduce((sum, m) => sum + m.x, 0) / members.length;
      const cz = members.reduce((sum, m) => sum + m.z, 0) / members.length;
      for (const m of members) {
        assert.ok(Math.hypot(m.x - cx, m.z - cz) <= 36, `${id}/${packId}: packmate too far from pack center`);
      }
    }
  }

  // Verify _alertPack alerts packmates sharing the same packId up to 18m while ignoring different packId beyond 12m
  const sim = new MonsterWorldSim([
    { id: "m1", kind: "wild-cat", level: 2, x: 0, y: 0.25, z: 0, packId: "pack-a" },
    { id: "m2", kind: "wild-cat", level: 2, x: 15, y: 0.25, z: 0, packId: "pack-a" },
    { id: "m3", kind: "wild-cat", level: 2, x: 0, y: 0.25, z: 15, packId: "pack-b" },
  ], { now: 1000 });
  const m1 = sim.monsters[0];
  const m2 = sim.monsters[1];
  const m3 = sim.monsters[2];
  sim._alertPack(m1, "player-1", 2000);
  assert.equal(m2.targetId, "player-1");
  assert.equal(m2.state, "chase");
  assert.equal(m3.targetId, null, "Different packId beyond 12m should not be alerted");
});

test("Boss 3-minute respawn countdown and MonsterController directory sync (solo & online)", () => {
  let now = 1_000_000;
  const sim = new MonsterWorldSim([
    { id: "b10", kind: "boss-cow", level: 10, x: 20, y: 0.25, z: 10, zoneTag: "park", zoneLabel: "Công viên" },
    { id: "b50", kind: "boss-tiger", level: 50, x: 40, y: 0.25, z: 20, zoneTag: "school", zoneLabel: "Quốc Học" },
    { id: "s1", kind: "wild-cat", level: 3, x: 5, y: 0.25, z: 5, packId: "p1" },
  ], { now });

  const b10 = sim.monsters[0];
  b10.hp = 10;
  sim.applyPlayerAttack(
    { id: "slayer", avatar: "boy", x: b10.x, y: 0.25, z: b10.z + 1.5, heading: Math.PI },
    { combo: 1, heading: Math.PI },
    { atk: 500, critRate: 0, critDmg: 150 },
    null,
    now,
  );
  assert.equal(b10.state, "dead");
  assert.equal(b10.respawnAt, now + BOSS_RESPAWN_MS);

  const listAt90s = sim.publicList(now + 90_000);
  const b10Snap90 = listAt90s.find((m) => m.id === "b10");
  assert.equal(b10Snap90.alive, false);
  assert.equal(b10Snap90.respawnMs, 180_000);
  assert.equal(b10Snap90.respawnRemainingMs, 90_000);
  assert.equal(b10Snap90.homeX, 20);
  assert.equal(b10Snap90.homeZ, 10);

  // Still dead at 179s, revives at 180s
  sim.tick(now + 179_000, 0.1, []);
  assert.equal(b10.state, "dead");
  sim.tick(now + 180_000, 0.1, []);
  assert.equal(b10.state, "patrol");
  assert.equal(b10.hp, b10.maxHp);

  // MonsterController directory & online server defeat sync
  const ctrl = new MonsterController({
    scene: new THREE.Scene(),
    bike: { position: { x: 0, y: 0.25, z: 0 } },
  });
  ctrl._syncEntries(sim.publicList(now + 180_000));
  const dir = ctrl.getBossDirectory({ x: 0, z: 0 });
  assert.equal(dir.length, 2, "Directory must only include Bosses");
  assert.equal(dir[0].id, "b10");
  assert.equal(dir[0].level, 10);
  assert.equal(dir[0].alive, true);
  assert.equal(dir[1].id, "b50");
  assert.equal(dir[1].level, 50);

  ctrl.onServerMonsterDefeated({
    monsterId: "b50",
    isBoss: true,
    x: 40,
    y: 0.25,
    z: 20,
    respawnMs: BOSS_RESPAWN_MS,
    respawnRemainingMs: 180_000,
  });
  const deadBoss = ctrl.getBossById("b50", { x: 0, z: 0 });
  assert.equal(deadBoss.alive, false);
  assert.ok(deadBoss.respawnRemainingMs > 170_000 && deadBoss.respawnRemainingMs <= 180_000);

  // Partial update revives b50 cleanly
  ctrl._syncEntries(
    [{ id: "b50", kind: "boss-tiger", isBoss: true, alive: true, hp: 5000, maxHp: 5000, state: "patrol", respawnRemainingMs: 0 }],
    { partial: true },
  );
  const revivedBoss = ctrl.getBossById("b50", { x: 0, z: 0 });
  assert.equal(revivedBoss.alive, true);
  assert.equal(revivedBoss.respawnRemainingMs, 0);
  ctrl.dispose();
});

test("AutoNavigateController routes around wall barriers, cancels on manual input, and stops on arrival", () => {
  // Blocking wall at x in [12, 16], z in [-50, 20] — forcing path to detour around z > 20
  const canRide = (x, z) => !(x >= 12 && x <= 16 && z >= -50 && z <= 20);
  const fakeGame = {
    sessionActive: true,
    isLoadingRegion: false,
    auto: false,
    autoCombat: { enabled: false, setEnabled() {} },
    world: {
      region: {
        id: "test-region",
        path: [[0, 0], [35, 0]],
        radius: 80,
        bounds: { minX: -30, maxX: 60, minZ: -30, maxZ: 60 },
      },
      bounds: { minX: -30, maxX: 60, minZ: -30, maxZ: 60 },
      groundAt: () => 0.25,
      canRide,
    },
    bike: {
      position: { x: 0, y: 0.25, z: 0 },
      rotation: { y: 0 },
      motion: { heading: 0, speed: 0 },
      transportMode: "foot",
    },
    input: { touchVector: { active: false }, throttle: 0, steer: 0, brake: 0 },
    monsters: {
      getBossById(id) {
        if (id !== "boss-wall") return null;
        return {
          id: "boss-wall",
          kind: "boss-cow",
          name: "Boss Bò",
          level: 10,
          alive: true,
          radius: 1.3,
          x: 32,
          y: 0.25,
          z: 0,
          homeX: 32,
          homeZ: 0,
        };
      },
    },
    syncMode() {},
  };

  const events = [];
  const nav = new AutoNavigateController(fakeGame);
  nav.onStatusChange((status, reason) => events.push({ active: status.active, reason }));

  assert.equal(nav.startToBoss("boss-wall"), true);
  assert.equal(nav.active, true);
  // Path must detour around the wall (must contain a waypoint past z > 20)
  assert.ok(nav.waypoints.length >= 2, "Must generate multi-segment detour around wall");
  assert.ok(nav.waypoints.some((wp) => wp.z > 19), "Detour waypoints must go around wall end (z > 19)");

  const cmd = nav.step(0.016, Date.now());
  assert.ok(cmd && cmd.throttle > 0);

  // Manual movement cancels navigation immediately
  fakeGame.input.throttle = 1;
  assert.equal(nav.step(0.016, Date.now() + 20), null);
  assert.equal(nav.active, false);
  assert.equal(events.at(-1).reason, "manual");

  // Restart and arrive near Boss -> stops cleanly with 'arrived'
  fakeGame.input.throttle = 0;
  assert.equal(nav.startToBoss("boss-wall"), true);
  fakeGame.bike.position.x = 30.2;
  fakeGame.bike.position.z = 0.5;
  const stopCmd = nav.step(0.016, Date.now() + 40);
  assert.equal(nav.active, false);
  assert.equal(stopCmd?.brake, true);
  assert.equal(events.at(-1).reason, "arrived");
});

test("BossDirectoryUI formats countdowns, renders SVG icons, opens detail & triggers auto-navigate", () => {
  assert.equal(formatCountdownMmSs(180_000), "03:00");
  assert.equal(formatCountdownMmSs(65_200), "01:06");
  assert.equal(formatCountdownMmSs(0), "00:00");
  assert.ok(renderBossHudIconSvg().includes("<svg"));
  const renderedBossIcons = new Set(
    BOSS_ARCHETYPE_KINDS.map((kind) => renderBossIconSvg(kind, 80)),
  );
  assert.equal(renderedBossIcons.size, BOSS_ARCHETYPE_KINDS.length, "Every Boss archetype must have a distinct SVG icon");
  assert.ok(renderBossIconSvg("boss-lion", 80).includes("<svg"));

  // Lightweight DOM harness for BossDirectoryUI
  const prevDoc = globalThis.document;
  const registry = new Map();
  const makeEl = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      id: "",
      className: "",
      hidden: false,
      innerHTML: "",
      textContent: "",
      scrollTop: 0,
      children: [],
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      append(...nodes) {
        for (const n of nodes) {
          this.children.push(n);
          if (n.id) registry.set(`#${n.id}`, n);
        }
      },
      remove() {
        if (this.id) registry.delete(`#${this.id}`);
      },
      addEventListener(type, fn) {
        const list = listeners.get(type) || [];
        list.push(fn);
        listeners.set(type, list);
      },
      removeEventListener(type, fn) {
        const list = listeners.get(type) || [];
        listeners.set(type, list.filter((f) => f !== fn));
      },
      dispatch(type, eventObj = {}) {
        for (const fn of listeners.get(type) || []) {
          fn({ target: this, preventDefault() {}, ...eventObj });
        }
      },
      querySelector(sel) {
        return el._sub?.[sel] || registry.get(sel) || null;
      },
      focus() {},
    };
    return el;
  };

  const docListeners = new Map();
  const leftHud = makeEl("div");
  leftHud.id = "boss-left-hud";
  const openBtn = makeEl("button");
  openBtn.id = "boss-directory-open-btn";
  const hudCount = makeEl("span");
  hudCount.id = "boss-hud-count";
  const navBanner = makeEl("div");
  navBanner.id = "boss-nav-banner";
  const navName = makeEl("span");
  const navDist = makeEl("span");
  navBanner._sub = { "[data-boss-nav-name]": navName, "[data-boss-nav-dist]": navDist };
  for (const [sel, node] of [
    ["#boss-left-hud", leftHud],
    ["#boss-directory-open-btn", openBtn],
    ["#boss-hud-count", hudCount],
    ["#boss-nav-banner", navBanner],
  ]) {
    registry.set(sel, node);
  }

  let createdModal = null;
  let summaryEl = null;
  let bodyEl = null;
  let closeBtn = null;
  globalThis.document = {
    body: {
      append(node) {
        createdModal = node;
        if (node.id) registry.set(`#${node.id}`, node);
      },
    },
    createElement(tag) {
      const el = makeEl(tag);
      summaryEl = makeEl("span");
      bodyEl = makeEl("div");
      closeBtn = makeEl("button");
      el._sub = {
        "[data-boss-body]": bodyEl,
        "[data-boss-alive-summary]": summaryEl,
        "[data-boss-close]": closeBtn,
      };
      return el;
    },
    querySelector(sel) {
      return registry.get(sel) || null;
    },
    addEventListener(type, fn) {
      const list = docListeners.get(type) || [];
      list.push(fn);
      docListeners.set(type, list);
    },
    removeEventListener(type, fn) {
      const list = docListeners.get(type) || [];
      docListeners.set(type, list.filter((f) => f !== fn));
    },
  };

  try {
    const sampleBosses = [
      {
        id: "boss-1",
        kind: "boss-cow",
        name: "Boss Bò Vàng",
        level: 10,
        hp: 6800,
        maxHp: 6800,
        atk: 42,
        def: 20,
        expReward: 500,
        coinReward: 120,
        lootTable: [{ itemId: "gear-head-cow-horns", chance: 0.45 }],
        alive: true,
        x: 310,
        z: -410,
        zoneLabel: "Công viên bờ sông",
        distance: 45,
        respawnMs: 180_000,
        respawnRemainingMs: 0,
      },
      {
        id: "boss-2",
        kind: "boss-elephant",
        name: "Boss Voi Chiến",
        level: 100,
        hp: 0,
        maxHp: 90000,
        atk: 320,
        def: 150,
        expReward: 4200,
        coinReward: 950,
        lootTable: [],
        alive: false,
        x: 820,
        z: -710,
        zoneLabel: "Bệnh viện TW",
        distance: 320,
        respawnMs: 180_000,
        respawnRemainingMs: 125_000,
      },
    ];
    let navTarget = null;
    let navState = { active: false, targetBoss: null, distance: 0 };

    const ui = initializeBossDirectoryUI({
      getState: () => ({
        bosses: sampleBosses,
        navStatus: navState,
        regionTitle: "Quốc tế – Tràng Tiền",
        modeId: "free-roam",
      }),
      onNavigateToBoss: (boss) => {
        navTarget = boss;
        navState = { active: true, targetBoss: boss, distance: boss.distance };
        return true;
      },
      onStopNavigate: () => {
        navState = { active: false, targetBoss: null, distance: 0 };
      },
    });

    ui.syncHud();
    assert.equal(leftHud.hidden, false);
    assert.equal(hudCount.textContent, "1/2");
    assert.equal(navBanner.hidden, true);

    ui.open();
    assert.equal(ui.isOpen(), true);
    assert.equal(summaryEl.textContent, "Đang tồn tại: 1 / 2");
    assert.ok(bodyEl.innerHTML.includes("Boss Bò Vàng"));
    assert.ok(bodyEl.innerHTML.includes("Lv.10"));
    assert.ok(bodyEl.innerHTML.includes("Đang tồn tại"));
    assert.ok(bodyEl.innerHTML.includes("Lv.100"));
    assert.ok(bodyEl.innerHTML.includes("02:05"));

    // Click Boss 1 card -> switches to detail view
    bodyEl.dispatch("click", {
      target: {
        closest: (sel) => (sel === "[data-boss-id]" ? { getAttribute: () => "boss-1" } : null),
      },
    });
    assert.ok(bodyEl.innerHTML.includes("Tự động đến Boss"));
    assert.ok(bodyEl.innerHTML.includes("Vật phẩm có thể rơi"));

    // Click Tự động đến Boss -> triggers callback, closes modal, shows nav banner
    bodyEl.dispatch("click", {
      target: {
        closest: (sel) => (sel === "[data-boss-start-nav]" ? { getAttribute: () => "boss-1" } : null),
      },
    });
    assert.equal(navTarget?.id, "boss-1");
    assert.equal(ui.isOpen(), false);
    assert.equal(navBanner.hidden, false);
    assert.ok(navName.textContent.includes("Boss Bò Vàng"));
    assert.equal(navDist.textContent, "45 m");

    ui.dispose();
  } finally {
    globalThis.document = prevDoc;
  }
});

test("AutoNavigateController clears thin walls, 45-deg barriers, unwalkable goal edges, and transient stun in both foot and bike modes", () => {
  const simulateRun = ({ mode, canRide, start, goal, injectStunAtStep = -1 }) => {
    const motion = new BicycleMotion(mode);
    const game = {
      sessionActive: true,
      isLoadingRegion: false,
      auto: false,
      stun: 0,
      autoCombat: { enabled: false, setEnabled() {} },
      world: {
        region: {
          id: "sim-region",
          path: [[0, 0], [50, 0]],
          radius: 120,
          bounds: { minX: -20, maxX: 80, minZ: -50, maxZ: 50 },
        },
        bounds: { minX: -20, maxX: 80, minZ: -50, maxZ: 50 },
        groundAt: () => 0.25,
        canRide,
      },
      bike: {
        position: { x: start.x, y: 0.25, z: start.z },
        rotation: { y: 0 },
        motion,
        transportMode: mode,
      },
      input: { touchVector: { active: false }, throttle: 0, steer: 0, brake: 0 },
      monsters: {
        getBossById: () => ({
          id: "boss-sim",
          kind: "boss-crocodile",
          name: "Boss Cá Sấu",
          level: 20,
          alive: true,
          radius: 1.4,
          x: goal.x,
          y: 0.25,
          z: goal.z,
          homeX: goal.x,
          homeZ: goal.z,
        }),
      },
      syncMode() {},
    };

    const events = [];
    const nav = new AutoNavigateController(game);
    nav.onStatusChange((_, reason) => events.push(reason));
    assert.equal(nav.startToBoss("boss-sim"), true);

    let now = 1_000_000;
    const dt = 0.05;
    for (let step = 0; step < 900; step++) {
      if (step === injectStunAtStep) {
        game.stun = 0.5;
      }
      if (game.stun > 0) {
        game.stun = Math.max(0, game.stun - dt);
      }
      const cmd = nav.step(dt, now);
      if (!nav.active) break;
      const disp = motion.step(
        dt,
        cmd?.throttle || 0,
        cmd?.steer || 0,
        Boolean(cmd?.brake),
        Boolean(cmd?.sprint),
        1,
      );
      const nx = game.bike.position.x + disp.dx;
      const nz = game.bike.position.z + disp.dz;
      if (canRide(nx, nz)) {
        game.bike.position.x = nx;
        game.bike.position.z = nz;
      } else if (canRide(nx, game.bike.position.z)) {
        game.bike.position.x = nx;
        motion.speed *= 0.92;
      } else if (canRide(game.bike.position.x, nz)) {
        game.bike.position.z = nz;
        motion.speed *= 0.92;
      } else {
        motion.speed = 0;
      }
      now += Math.round(dt * 1000);
    }

    return { active: nav.active, lastReason: events.at(-1), pos: game.bike.position };
  };

  // Scenario 1: Thin 0.9m campus wall + circular tree trunks + 45-degree fence (foot & bike)
  const thinAndDiagonalCanRide = (x, z) => {
    // 0.9m wall across x in [10.0, 10.9], z in [-14, 14]
    if (x >= 10.0 && x <= 10.9 && z >= -14 && z <= 14) return false;
    // 45-deg rotated barrier near (24, 0)
    if (Math.abs((x - 24) + z) < 1.0 && Math.abs((x - 24) - z) < 11) return false;
    // Tree trunk in front of start
    if (Math.hypot(x - 4.5, z - 0.1) < 1.1) return false;
    return true;
  };

  const footRes = simulateRun({
    mode: "foot",
    canRide: thinAndDiagonalCanRide,
    start: { x: 0, z: 0 },
    goal: { x: 38, z: 0 },
    injectStunAtStep: 35,
  });
  assert.equal(footRes.lastReason, "arrived", `Foot nav should arrive around thin/45-deg walls, got ${footRes.lastReason}`);

  const bikeRes = simulateRun({
    mode: "bike",
    canRide: thinAndDiagonalCanRide,
    start: { x: 0, z: 0 },
    goal: { x: 38, z: 0 },
  });
  assert.equal(bikeRes.lastReason, "arrived", `Bike nav should arrive around thin/45-deg walls, got ${bikeRes.lastReason}`);

  // Scenario 2: Boss center sits right inside an unwalkable planter circle (radius 2.2m)
  const planterCanRide = (x, z) => Math.hypot(x - 26, z - 0) > 2.2;
  const snapRes = simulateRun({
    mode: "foot",
    canRide: planterCanRide,
    start: { x: 0, z: 0 },
    goal: { x: 26, z: 0 },
  });
  assert.equal(snapRes.lastReason, "arrived", "Nav must snap goal to walkable perimeter around Boss");
});

test("Bosses unlock more skills and higher drop rates at higher levels, with level-bracketed and character-exclusive drops", async () => {
  const {
    getBossAttacksForLevel,
    getEffectiveMonsterLootTable,
    rollMonsterLoot,
  } = await import("../src/core/combat/monstersCatalog.js");
  const {
    BOSS_LOOT_LEVEL_BRACKETS,
    RARITY_META,
    getAllowedAvatarsForItem,
    getBossLootLevelRange,
    getItemDefinition,
  } = await import("../src/core/progression/itemsCatalog.js");
  const { AVATAR_IDS, PROTOCOL_VERSION } = await import("../src/core/network/protocol.js");
  const { Room } = await import("../server/Room.js");

  for (const kind of BOSS_ARCHETYPE_KINDS) {
    const spec = getMonsterSpec(kind);
    const lv10Skills = getBossAttacksForLevel(spec, 10);
    const lv30Skills = getBossAttacksForLevel(spec, 30);
    const lv50Skills = getBossAttacksForLevel(spec, 50);
    const lv70Skills = getBossAttacksForLevel(spec, 70);
    const lv90Skills = getBossAttacksForLevel(spec, 90);

    assert.equal(lv10Skills.length, 3, `${kind} Lv.10 should unlock 3 skills`);
    assert.equal(lv30Skills.length, 4, `${kind} Lv.30 should unlock 4 skills`);
    assert.equal(lv50Skills.length, 5, `${kind} Lv.50 should unlock 5 skills`);
    assert.equal(lv70Skills.length, 6, `${kind} Lv.70 should unlock 6 skills`);
    assert.equal(lv90Skills.length, 7, `${kind} Lv.90 should unlock 7 skills`);

    const loot10 = getEffectiveMonsterLootTable(spec, { level: 10, avatarId: "boy" });
    const loot100 = getEffectiveMonsterLootTable(spec, { level: 100, avatarId: "boy" });
    assert.ok(loot10.length >= 6 && loot100.length >= 6);
    assert.equal(loot10[0].itemId, loot100[0].itemId, "Boss trophy stays consistent across tiers");
    assert.equal(loot10[0].chance, 1);
    assert.equal(loot100[0].chance, 1);
    assert.ok(loot100[0].maxQty >= loot10[0].maxQty);

    const avgChance10 = loot10.slice(1).reduce((s, r) => s + r.chance, 0) / Math.max(1, loot10.length - 1);
    const avgChance100 = loot100.slice(1).reduce((s, r) => s + r.chance, 0) / Math.max(1, loot100.length - 1);
    assert.ok(avgChance100 > avgChance10, `${kind} average non-trophy drop chance should rise at Lv.100`);

    // Every boss tier bracket drops equipment strictly within that boss level bracket
    for (const bracket of BOSS_LOOT_LEVEL_BRACKETS) {
      const range = getBossLootLevelRange(bracket.tier);
      for (const avatarId of AVATAR_IDS) {
        const table = getEffectiveMonsterLootTable(spec, { level: bracket.tier, avatarId });
        const equipRows = table.filter((r) => getItemDefinition(r.itemId)?.category === "equipment");
        assert.ok(equipRows.length >= 5, `${kind} Lv.${bracket.tier} (${avatarId}) should offer >= 5 gear drops`);

        for (const row of equipRows) {
          const def = getItemDefinition(row.itemId);
          assert.ok(
            def.minLevel >= range.minLevel && def.minLevel <= range.maxLevel,
            `${kind} Lv.${bracket.tier} dropped out-of-bracket ${def.id} (Lv.${def.minLevel}, expected ${range.minLevel}..${range.maxLevel})`,
          );
          const rOrder = RARITY_META[def.rarity]?.order || 1;
          if (rOrder >= 4) {
            const allowed = getAllowedAvatarsForItem(def);
            assert.deepEqual(
              allowed,
              [avatarId],
              `${kind} Lv.${bracket.tier} for ${avatarId} must never drop Epic+ gear for another avatar (${def.id} -> ${allowed})`,
            );
          } else {
            assert.equal(getAllowedAvatarsForItem(def), null);
          }
        }

        // Deterministic roll never emits wrong-avatar Epic+ gear
        const rolled = rollMonsterLoot(spec, () => 0, { level: bracket.tier, avatarId });
        const rolledEpicPlus = rolled.filter((d) => {
          const def = getItemDefinition(d.itemId);
          return def?.category === "equipment" && (RARITY_META[def.rarity]?.order || 1) >= 4;
        });
        assert.ok(rolledEpicPlus.length >= 2, `Should roll Epic+ gear for ${avatarId} at ${kind} Lv.${bracket.tier}`);
        for (const drop of rolledEpicPlus) {
          assert.deepEqual(getAllowedAvatarsForItem(drop.itemId), [avatarId]);
        }
      }
    }
  }

  // Multiplayer Room grants per-contributor avatar-matched Epic+ loot at Lv.20 bracket
  const region = { path: [[0, 0], [0, 100]], radius: 10, extensions: [] };
  const areas = new Map([["quoc-hoc", { spawn: { x: 0, z: 0, heading: 0 }, region }]]);
  const room = new Room(areas, { now: () => 5000 });
  const msgsA = [];
  const msgsB = [];
  const pA = room.join({ version: PROTOCOL_VERSION, name: "Hổ Miêu", avatar: "cat", region: "quoc-hoc" }, (m) => msgsA.push(m));
  const pB = room.join({ version: PROTOCOL_VERSION, name: "Nữ Sinh", avatar: "girl", region: "quoc-hoc" }, (m) => msgsB.push(m));
  pA.player.accountId = "acc-cat";
  pB.player.accountId = "acc-girl";

  const origRandom = Math.random;
  Math.random = () => 0;
  try {
    const boss20 = { id: "boss-20", kind: "boss-cow", name: "Boss Bò Vàng", level: 20, isBoss: true, x: 5, z: 5 };
    room.grantMonsterLoot(pA.player, boss20);
    room.grantMonsterLoot(pB.player, boss20);
  } finally {
    Math.random = origRandom;
  }

  const lootMsgA = msgsA.find((m) => m.type === "loot_drop");
  const lootMsgB = msgsB.find((m) => m.type === "loot_drop");
  assert.ok(lootMsgA && lootMsgB, "Both contributors should receive loot_drop events");
  for (const [msg, avId] of [[lootMsgA, "cat"], [lootMsgB, "girl"]]) {
    const equipDrops = (msg.drops || []).filter((d) => getItemDefinition(d.itemId)?.category === "equipment");
    assert.ok(equipDrops.length >= 4);
    for (const d of equipDrops) {
      const def = getItemDefinition(d.itemId);
      assert.ok(def.minLevel >= 16 && def.minLevel <= 25, `Lv.20 boss must drop Lv.16..25 gear, got ${def.minLevel}`);
      if ((RARITY_META[def.rarity]?.order || 1) >= 4) {
        assert.deepEqual(getAllowedAvatarsForItem(def), [avId]);
      }
    }
  }

  // MonsterWorldSim exposes level-scaled skillCount and unlocked skills in public snapshot
  const sim = new MonsterWorldSim([
    { id: "boss-low", kind: "boss-cow", level: 10, x: 0, y: 0.25, z: 0 },
    { id: "boss-high", kind: "boss-cow", level: 90, x: 30, y: 0.25, z: 0 },
  ], { now: 1000 });
  const pubList = sim.publicList(1000);
  const lowSnap = pubList.find((m) => m.id === "boss-low");
  const highSnap = pubList.find((m) => m.id === "boss-high");
  assert.equal(lowSnap.skillCount, 3);
  assert.equal(highSnap.skillCount, 7);
  assert.ok(highSnap.maxHp > lowSnap.maxHp * 3);
  assert.ok(highSnap.atk > lowSnap.atk * 2);

  // BossDirectoryUI renders skill counts, skill cards, and character-exclusive drop tags
  const prevDoc = globalThis.document;
  const registry = new Map();
  const makeEl = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      id: "",
      className: "",
      hidden: false,
      innerHTML: "",
      textContent: "",
      scrollTop: 0,
      children: [],
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      append(...nodes) {
        for (const n of nodes) {
          this.children.push(n);
          if (n.id) registry.set(`#${n.id}`, n);
        }
      },
      remove() {},
      addEventListener(type, fn) {
        const list = listeners.get(type) || [];
        list.push(fn);
        listeners.set(type, list);
      },
      removeEventListener() {},
      dispatch(type, eventObj = {}) {
        for (const fn of listeners.get(type) || []) {
          fn({ target: this, preventDefault() {}, ...eventObj });
        }
      },
      querySelector(sel) {
        return el._sub?.[sel] || registry.get(sel) || null;
      },
      focus() {},
    };
    return el;
  };
  let bodyEl = null;
  let summaryEl = null;
  const leftHud = makeEl("div"); leftHud.id = "boss-left-hud";
  const openBtn = makeEl("button"); openBtn.id = "boss-directory-open-btn";
  const hudCount = makeEl("span"); hudCount.id = "boss-hud-count";
  const navBanner = makeEl("div"); navBanner.id = "boss-nav-banner";
  navBanner._sub = { "[data-boss-nav-name]": makeEl("span"), "[data-boss-nav-dist]": makeEl("span") };
  for (const [k, v] of [
    ["#boss-left-hud", leftHud],
    ["#boss-directory-open-btn", openBtn],
    ["#boss-hud-count", hudCount],
    ["#boss-nav-banner", navBanner],
  ]) registry.set(k, v);

  globalThis.document = {
    body: { append(node) { if (node.id) registry.set(`#${node.id}`, node); } },
    createElement(tag) {
      const el = makeEl(tag);
      summaryEl = makeEl("span");
      bodyEl = makeEl("div");
      el._sub = { "[data-boss-body]": bodyEl, "[data-boss-alive-summary]": summaryEl, "[data-boss-close]": makeEl("button") };
      return el;
    },
    querySelector(sel) { return registry.get(sel) || null; },
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    const ui = initializeBossDirectoryUI({
      getState: () => ({
        bosses: [
          {
            id: "boss-90",
            kind: "boss-tiger",
            name: "Boss Hổ Vằn",
            level: 90,
            hp: 40000,
            maxHp: 40000,
            atk: 700,
            def: 120,
            expReward: 2500,
            coinReward: 500,
            lootTable: getEffectiveMonsterLootTable("boss-tiger", { level: 90 }),
            skills: getBossAttacksForLevel("boss-tiger", 90),
            alive: true,
            x: 100,
            z: 100,
            zoneLabel: "Quốc Học",
            distance: 50,
            respawnMs: 180_000,
            respawnRemainingMs: 0,
          },
        ],
        navStatus: { active: false },
        regionTitle: "Quốc Học",
        modeId: "free-roam",
      }),
    });
    ui.open();
    assert.ok(bodyEl.innerHTML.includes("7 KN"));
    bodyEl.dispatch("click", {
      target: { closest: (sel) => (sel === "[data-boss-id]" ? { getAttribute: () => "boss-90" } : null) },
    });
    assert.ok(bodyEl.innerHTML.includes("7 kỹ năng"));
    assert.ok(bodyEl.innerHTML.includes("7 chiêu thức"));
    assert.ok(bodyEl.innerHTML.includes("Chúa Sơn Lâm Tuyệt Trảo"));
    assert.ok(bodyEl.innerHTML.includes("Riêng Chú mèo vàng"));
    ui.dispose();
  } finally {
    globalThis.document = prevDoc;
  }
});


