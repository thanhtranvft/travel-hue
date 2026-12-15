import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  createMonsterVisualRig,
  createBossAuraVisual,
  disposeBossAuraVisual,
} from "../src/core/world/MonsterVisuals.js";
import { getMonsterSpec } from "../src/core/combat/monstersCatalog.js";
import { MonsterWorldSim } from "../src/core/combat/monsterAI.js";
import { MonsterController } from "../src/core/world/MonsterController.js";
import { initializeBossDirectoryUI } from "../src/ui/BossDirectoryUI.js";
import { CombatController } from "../src/core/world/CombatController.js";
import { GeographicWorld } from "../src/core/world/GeographicWorld.js";
import {
  createMonsterOverheadBar,
  updateMonsterOverheadBar,
  disposeMonsterOverheadBar,
} from "../src/core/vehicle/OverheadHpBar.js";
import { AutoCombatController } from "../src/core/world/AutoCombatController.js";
import { Room } from "../server/Room.js";
import { GamePresenter } from "../src/app/GamePresenter.js";

test("MonsterVisuals disables shadow casting on monster/boss rigs and shares geometries safely", () => {
  const tigerA = createMonsterVisualRig(getMonsterSpec("boss-tiger"));
  const tigerB = createMonsterVisualRig(getMonsterSpec("boss-tiger"));
  const catA = createMonsterVisualRig(getMonsterSpec("wild-cat"));

  const geosA = new Set();
  const geosB = new Set();
  tigerA.actor.traverse((o) => {
    if (o.isMesh) {
      assert.equal(o.castShadow, false, "boss mesh must not cast dynamic shadows");
      assert.equal(o.receiveShadow, false, "boss mesh must not receive shadows");
      geosA.add(o.geometry);
    }
  });
  tigerB.actor.traverse((o) => {
    if (o.isMesh) geosB.add(o.geometry);
  });
  catA.actor.traverse((o) => {
    if (o.isMesh) {
      assert.equal(o.castShadow, false, "small mob mesh must not cast shadows");
      assert.equal(o.receiveShadow, false, "small mob mesh must not receive shadows");
    }
  });

  let sharedMatches = 0;
  for (const g of geosA) {
    if (geosB.has(g)) sharedMatches++;
  }
  assert.ok(sharedMatches >= 10, `expected shared geometries across boss rigs, got ${sharedMatches}`);

  const aura = createBossAuraVisual(getMonsterSpec("boss-tiger"));
  assert.ok(aura?.root);
  let auraDisposedShared = 0;
  aura.root.traverse((o) => {
    if (o.geometry?.userData?.shared) {
      const origDispose = o.geometry.dispose;
      o.geometry.dispose = () => {
        auraDisposedShared++;
        origDispose.call(o.geometry);
      };
    }
  });
  disposeBossAuraVisual(aura);
  assert.equal(auraDisposedShared, 0, "disposeBossAuraVisual must never dispose shared geometries");
});

test("MonsterWorldSim syncSoloEntries reuses data objects, counts boss summaries, and advances patrols smoothly", () => {
  let now = 500_000;
  const sim = new MonsterWorldSim(
    [
      { id: "b1", kind: "boss-cow", level: 10, x: 0, y: 0.25, z: 0 },
      { id: "b2", kind: "boss-tiger", level: 20, x: 20, y: 0.25, z: 0 },
      { id: "m1", kind: "wild-cat", level: 2, x: 4, y: 0.25, z: 4, packId: "p1" },
    ],
    { now },
  );

  assert.deepEqual(sim.getBossSummary(), { alive: 2, total: 2 });

  const entries = new Map();
  const createEntry = (mob) => ({ id: mob.id, isBoss: mob.isBoss, data: null });
  sim.syncSoloEntries(entries, createEntry, now);
  const firstDataRef = entries.get("b1").data;
  assert.equal(firstDataRef.alive, true);

  // Kill b2 and re-sync in-place
  sim.monsters[1].hp = 0;
  sim.monsters[1].state = "dead";
  sim.monsters[1].respawnAt = now + 180_000;
  now += 1000;
  sim.syncSoloEntries(entries, createEntry, now);
  assert.strictEqual(entries.get("b1").data, firstDataRef, "syncSoloEntries must reuse entry.data in place");
  assert.deepEqual(sim.getBossSummary(), { alive: 1, total: 2 });
  assert.equal(entries.get("b2").data.alive, false);
  assert.equal(entries.get("b2").data.respawnRemainingMs, 179_000);

  // Staggered off-combat patrol still moves m1 toward patrolTarget across 4 ticks
  const m1 = sim.monsters[2];
  m1.patrolTarget = { x: 10, z: 4 };
  m1.nextPatrolAt = now + 5000;
  const startX = m1.x;
  const localPlayer = [{ id: "p", x: 25, y: 0.25, z: 4, stance: "idle", hp: 100, ready: true }];
  for (let i = 0; i < 4; i++) {
    now += 100;
    sim.tick(now, 0.1, localPlayer);
  }
  assert.ok(m1.x > startX + 0.1, "staggered patrol must accumulate dt and move mob cleanly");
});

test("MonsterController caps visible simultaneous rigs, shares telegraph resources, and summarizes bosses in O(bosses)", () => {
  const spawns = [];
  for (let i = 0; i < 40; i++) {
    spawns.push({ id: `mob-${i}`, kind: "wild-cat", level: 2, x: i * 0.5, y: 0.25, z: 0, packId: "pack-1" });
  }
  for (let i = 0; i < 10; i++) {
    spawns.push({ id: `boss-${i}`, kind: "boss-cow", level: 10, x: i * 1.2, y: 0.25, z: 4 });
  }

  const fakeGame = {
    scene: new THREE.Scene(),
    online: true,
    sessionActive: true,
    isLoadingRegion: false,
    quality: { mobile: false },
    gameMode: { modeId: "free-roam" },
    world: { region: { id: "quoc-hoc" } },
    bike: { position: { x: 0, y: 0.25, z: 0 }, motion: { heading: 0 } },
  };
  const ctrl = new MonsterController(fakeGame);
  ctrl.lastRegionId = "quoc-hoc";
  ctrl.applyServerMonsters(
    spawns.map((s) => ({
      ...s,
      isBoss: s.kind.startsWith("boss-"),
      alive: true,
      hp: 1000,
      maxHp: 1000,
      state: "patrol",
      telegraph: s.id === "boss-0" || s.id === "boss-1"
        ? { id: "slam", shape: "circle", x: s.x, y: 0.25, z: s.z, radius: 4, progress: 0.5 }
        : null,
    })),
  );

  // Run enough frames for buildBudget to construct visible rigs
  for (let f = 0; f < 16; f++) {
    ctrl.update(0.016, f * 0.016);
  }

  let visibleMobs = 0;
  let visibleBosses = 0;
  for (const entry of ctrl.entries.values()) {
    if (entry.group?.visible) {
      if (entry.isBoss) visibleBosses++;
      else visibleMobs++;
    }
  }
  assert.ok(visibleMobs <= 24 && visibleMobs > 0, `expected <= 24 visible mobs, got ${visibleMobs}`);
  assert.ok(visibleBosses <= 6 && visibleBosses > 0, `expected <= 6 visible bosses, got ${visibleBosses}`);
  assert.deepEqual(ctrl.getBossHudSummary(), { alive: 10, total: 10 });

  const b0 = ctrl.entries.get("boss-0");
  const b1 = ctrl.entries.get("boss-1");
  assert.ok(b0.telegraphVis && b1.telegraphVis);
  assert.strictEqual(b0.telegraphVis.geometries[0], b1.telegraphVis.geometries[0], "telegraph circle geometry must be shared");
  assert.strictEqual(b0.telegraphVis.materials[0], b1.telegraphVis.materials[0], "telegraph material must be shared");

  ctrl.dispose();
});

test("BossDirectoryUI.syncHud uses lightweight getHudSummary without invoking heavy getState", () => {
  const prevDoc = globalThis.document;
  const registry = new Map();
  const makeEl = (tag) => ({
    tagName: tag.toUpperCase(),
    id: "",
    hidden: false,
    innerHTML: "",
    textContent: "",
    isConnected: true,
    children: [],
    setAttribute() {},
    append(n) {
      if (n.id) registry.set(`#${n.id}`, n);
    },
    remove() {},
    addEventListener() {},
    removeEventListener() {},
    querySelector(sel) {
      return this._sub?.[sel] || registry.get(sel) || null;
    },
    focus() {},
  });

  const leftHud = makeEl("div"); leftHud.id = "boss-left-hud";
  const openBtn = makeEl("button"); openBtn.id = "boss-directory-open-btn";
  const countEl = makeEl("span"); countEl.id = "boss-hud-count";
  const navBanner = makeEl("div"); navBanner.id = "boss-nav-banner";
  navBanner._sub = { "[data-boss-nav-name]": makeEl("span"), "[data-boss-nav-dist]": makeEl("span") };
  for (const [k, v] of [
    ["#boss-left-hud", leftHud],
    ["#boss-directory-open-btn", openBtn],
    ["#boss-hud-count", countEl],
    ["#boss-nav-banner", navBanner],
  ]) registry.set(k, v);

  globalThis.document = {
    body: { append() {} },
    createElement: (tag) => {
      const el = makeEl(tag);
      el._sub = {
        "[data-boss-body]": makeEl("div"),
        "[data-boss-alive-summary]": makeEl("span"),
        "[data-boss-close]": makeEl("button"),
      };
      return el;
    },
    querySelector: (sel) => registry.get(sel) || null,
    addEventListener() {},
    removeEventListener() {},
  };

  let getStateCalls = 0;
  let getHudCalls = 0;
  try {
    const ui = initializeBossDirectoryUI({
      getState: () => {
        getStateCalls++;
        return { bosses: [], navStatus: { active: false }, modeId: "free-roam" };
      },
      getHudSummary: () => {
        getHudCalls++;
        return {
          bossSummary: { alive: 42, total: 50 },
          navStatus: { active: false },
          modeId: "free-roam",
        };
      },
    });
    for (let i = 0; i < 20; i++) ui.syncHud();
    assert.equal(getHudCalls, 20);
    assert.equal(getStateCalls, 0, "syncHud must not invoke expensive getState when getHudSummary is provided");
    assert.equal(countEl.textContent, "42/50");
    ui.dispose();
  } finally {
    globalThis.document = prevDoc;
  }
});

test("CombatController.available caches modal element lookups instead of running querySelector every frame", () => {
  const prevDoc = globalThis.document;
  let querySelectorCalls = 0;
  let getByIdCalls = 0;
  const captureModal = { id: "capture-modal", hidden: true, isConnected: true };

  globalThis.document = {
    activeElement: null,
    querySelector() {
      querySelectorCalls++;
      return null;
    },
    getElementById(id) {
      getByIdCalls++;
      return id === "capture-modal" ? captureModal : null;
    },
  };

  try {
    const ctrl = new CombatController({
      scene: new THREE.Scene(),
      sessionActive: true,
      isLoadingRegion: false,
      onlinePending: false,
      contextLost: false,
      stun: 0,
      bike: { stance: "idle", motion: { jumpHeight: 0 } },
      combatStats: { isKoActive: () => false },
    });

    for (let i = 0; i < 60; i++) {
      assert.equal(ctrl.available(), true);
    }
    assert.equal(querySelectorCalls, 0, "available() must not invoke document.querySelector");
    assert.ok(getByIdCalls <= 9, `cached modal lookup should happen once for missing/found modals, got ${getByIdCalls}`);

    captureModal.hidden = false;
    assert.equal(ctrl.available(), false, "cached open modal must immediately block combat");
  } finally {
    globalThis.document = prevDoc;
  }
});

test("GeographicWorld._isInRiver caches river bounding boxes and matches polygon containment accurately", () => {
  const ring = [
    { x: -10, z: -5 },
    { x: 10, z: -5 },
    { x: 10, z: 5 },
    { x: -10, z: 5 },
  ];
  const world = Object.assign(Object.create(GeographicWorld.prototype), {
    riverRings: [ring],
  });
  assert.equal(world._isInRiver(0, 0), true);
  assert.equal(world._isInRiver(150, 150), false);
  assert.equal(world._riverBoxes.length, 1);
  assert.deepEqual(world._riverBoxes[0], { minX: -10, maxX: 10, minZ: -5, maxZ: 5 });

  // Verify AABB fast-rejection still finds points inside even if checked repeatedly
  assert.equal(world._isInRiver(-9, 4), true);
  assert.equal(world._isInRiver(-10.5, 0), false);
});

test("OverheadHpBar throttles rapid chip-damage redraws while updating immediately on telegraph or KO", () => {
  const prevDoc = globalThis.document;
  let drawOps = 0;
  globalThis.document = {
    createElement() {
      return {
        width: 0,
        height: 0,
        getContext: () => ({
          font: "",
          textAlign: "",
          textBaseline: "",
          fillStyle: "",
          strokeStyle: "",
          lineWidth: 1,
          lineJoin: "",
          measureText: () => ({ width: 50 }),
          clearRect() {},
          beginPath() {},
          roundRect() {},
          fill() {},
          stroke() {},
          fillRect() {},
          strokeText() {},
          fillText() {
            drawOps++;
          },
        }),
      };
    },
  };
  try {
    const bar = createMonsterOverheadBar({
      name: "Bò Tót Chúa",
      level: 10,
      hp: 1000,
      maxHp: 1000,
      isBoss: true,
    });
    const initialDraws = drawOps;
    assert.equal(updateMonsterOverheadBar(bar, { hp: 980, maxHp: 1000, telegraphing: false }), true);
    assert.ok(drawOps > initialDraws);

    const afterFirstHit = drawOps;
    // Rapid chip hit within 90ms must be throttled
    assert.equal(updateMonsterOverheadBar(bar, { hp: 960, maxHp: 1000, telegraphing: false }), false);
    assert.equal(drawOps, afterFirstHit);

    // Telegraph change must redraw immediately
    assert.equal(updateMonsterOverheadBar(bar, { hp: 950, maxHp: 1000, telegraphing: true }), true);
    assert.ok(drawOps > afterFirstHit);

    const beforeKo = drawOps;
    // KO (hp <= 0) must redraw immediately even inside 90ms window
    assert.equal(updateMonsterOverheadBar(bar, { hp: 0, maxHp: 1000, telegraphing: true }), true);
    assert.ok(drawOps > beforeKo);
    disposeMonsterOverheadBar(bar);
  } finally {
    globalThis.document = prevDoc;
  }
});

test("AutoCombatController avoids redundant 60Hz sweepMove pathClear calls when chasing without waypoints", () => {
  let canStandCalls = 0;
  const fakeGame = {
    bike: {
      transportMode: "foot",
      avatarId: "boy",
      position: { x: 0, y: 0.25, z: 0 },
      rotation: { y: 0 },
      motion: { heading: 0, speed: 0, jumpHeight: 0 },
    },
    world: { region: { id: "quoc-hoc" } },
    input: { throttle: 0, steer: 0, brake: false, touchVector: { active: false } },
    combatStats: { isKoActive: () => false, level: 10 },
    combat: {
      available: () => true,
      state: { action: null, attackReadyAt: 0 },
      canStand: () => {
        canStandCalls++;
        return true;
      },
      request: () => false,
    },
    monsters: {
      entries: new Map([
        [
          "m1",
          {
            data: {
              id: "m1",
              x: 0,
              y: 0.25,
              z: 20,
              hp: 500,
              maxHp: 500,
              alive: true,
              radius: 0.5,
            },
          },
        ],
      ]),
    },
    syncMode() {},
  };

  const auto = new AutoCombatController(fakeGame);
  auto.setEnabled(true);
  // First step scans and plans route (waypoints = [])
  auto.step(0.016, 1000);
  assert.equal(auto.targetId, "m1");
  assert.equal(auto.waypoints.length, 0);

  const afterPlanCalls = canStandCalls;
  for (let i = 1; i <= 20; i++) {
    auto.step(0.016, 1000 + i * 16);
  }
  const callsDuringChase = canStandCalls - afterPlanCalls;
  // Only steering feelers (~5 calls/step = 100 calls) should run, NOT 45m sweepMove (~50+ extra calls/step = 1000+)
  assert.ok(callsDuringChase <= 220, `expected <= 220 canStand calls during 20 chase steps, got ${callsDuringChase}`);
});

test("Room.applyDamageToPlayer keeps active player attack intact on non-KO chip hits and cancels on KO", () => {
  const room = new Room();
  const target = {
    id: "p1",
    name: "Tester",
    region: "quoc-hoc",
    stance: "foot",
    x: 0,
    y: 0.25,
    z: 0,
    heading: 0,
    hp: 200,
    maxHp: 200,
    rpgStats: { maxHp: 200, defense: 0, evadeChance: 0 },
    combatState: {
      action: { type: "attack", id: 55, endsAt: 999999 },
      comboUntil: 999999,
    },
    ws: { readyState: 1, send() {} },
  };
  room.players.set("p1", target);

  const chipRes = room.applyDamageToPlayer(target, {
    rawDamage: 20,
    kind: "pve",
    now: 5000,
    knockback: false,
  });
  assert.equal(chipRes.ko, false);
  assert.ok(target.combatState.action !== null, "non-KO PvE chip damage must not interrupt active player attack");

  const koRes = room.applyDamageToPlayer(target, {
    rawDamage: 500,
    kind: "pve",
    now: 5100,
    knockback: false,
  });
  assert.equal(koRes.ko, true);
  assert.equal(target.combatState.action, null, "KO must cancel active combat action");
});

test("GamePresenter.prewarmSceneShaders uses synchronous compile instead of compileAsync to avoid disposed-material isReady TypeError", () => {
  let compileCalls = 0;
  let compileAsyncCalls = 0;
  const fakeScene = new THREE.Scene();
  const fakeCam = new THREE.PerspectiveCamera();
  const fakeGame = Object.assign(Object.create(GamePresenter.prototype), {
    scene: fakeScene,
    camera: fakeCam,
    contextLost: false,
    renderer: {
      compile(s, c) {
        assert.equal(s, fakeScene);
        assert.equal(c, fakeCam);
        compileCalls++;
      },
      compileAsync() {
        compileAsyncCalls++;
        return Promise.resolve();
      },
    },
  });

  fakeGame.prewarmSceneShaders();
  assert.equal(compileCalls, 1);
  assert.equal(compileAsyncCalls, 0);

  fakeGame.contextLost = true;
  fakeGame.prewarmSceneShaders();
  assert.equal(compileCalls, 1, "must skip shader prewarm when WebGL context is lost");
});


