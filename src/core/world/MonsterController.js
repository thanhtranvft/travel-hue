import * as THREE from "three";
import { animateChibiActor } from "../vehicle/ChibiCharacters.js";
import {
  createBossAuraVisual,
  createMonsterVisualRig,
  disposeBossAuraVisual,
  updateBossAuraVisual,
} from "./MonsterVisuals.js";
import { applyCombatPose, clearCombatPose } from "../vehicle/CombatPose.js";
import {
  createMonsterOverheadBar,
  disposeMonsterOverheadBar,
  updateMonsterOverheadBar,
} from "../vehicle/OverheadHpBar.js";
import { disposeOldScene, markSharedResource } from "../shared/resources/sceneResources.js";
import { wrapAngle } from "../vehicle/BicycleMotion.js";
import {
  getFeatures,
  getRoads,
  getRiver,
  getPointsOf,
} from "../shared/geography/activeGeography.js";
import { buildRegionMonsterSpawns } from "../combat/monsterSpawns.js";
import {
  BOSS_ARCHETYPE_KINDS,
  BOSS_RESPAWN_MS,
  getBossAttacksForLevel,
  getEffectiveMonsterLootTable,
  getMonsterSpec,
  MONSTER_RESPAWN_MS,
  rollMonsterLoot,
  scaleMonsterExpByPlayerLevel,
  scaleMonsterStats,
} from "../combat/monstersCatalog.js";
import { RARITY_META } from "../progression/itemsCatalog.js";
import { MonsterWorldSim } from "../combat/monsterAI.js";
import { COMBAT, sweepMove } from "../combat/rules.js";
import { proximityGain, sourcePan } from "../audio/spatial.js";
import { carriagewayClearance } from "../world/streetPlacement.js";
import { isFootway, roadWidth } from "../world/roadProfile.js";

const DESKTOP_MOB_VISIBLE_RADIUS_SQ = 58 * 58;
const DESKTOP_BOSS_VISIBLE_RADIUS_SQ = 92 * 92;
const MOBILE_MOB_VISIBLE_RADIUS_SQ = 54 * 54;
const MOBILE_BOSS_VISIBLE_RADIUS_SQ = 76 * 76;
const IMMEDIATE_BUILD_RADIUS_SQ = 20 * 20;
const MAX_VISIBLE_MOBS_DESKTOP = 24;
const MAX_VISIBLE_BOSSES_DESKTOP = 6;
const MAX_VISIBLE_MOBS_MOBILE = 14;
const MAX_VISIBLE_BOSSES_MOBILE = 4;
const BOSS_HUD_RANGE = 56;
const ROAD_GRID_CELL = 64;

const SHARED_BOSS_RING_GEO = markSharedResource(
  (() => {
    const geo = new THREE.RingGeometry(1.22, 1.55, 28);
    geo.rotateX(-Math.PI / 2);
    return geo;
  })(),
);
const SHARED_MOB_RING_GEO = markSharedResource(
  (() => {
    const geo = new THREE.RingGeometry(0.42, 0.54, 18);
    geo.rotateX(-Math.PI / 2);
    return geo;
  })(),
);

const SHARED_TELEGRAPH_FILL_MAT = markSharedResource(
  new THREE.MeshBasicMaterial({
    color: "#ff3329",
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
);
const SHARED_TELEGRAPH_BORDER_MAT = markSharedResource(
  new THREE.MeshBasicMaterial({
    color: "#ff6b52",
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
);
const SHARED_TELEGRAPH_CHARGE_MAT = markSharedResource(
  new THREE.MeshBasicMaterial({
    color: "#ff2a1f",
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
);

const SHARED_TELEGRAPH_CIRCLE_GEO = markSharedResource(new THREE.CircleGeometry(1, 24));
const SHARED_TELEGRAPH_RING_GEO = markSharedResource(new THREE.RingGeometry(0.93, 1.0, 24));
const SHARED_TELEGRAPH_LINE_GEO = markSharedResource(
  (() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, 0.5);
    return g;
  })(),
);
const SHARED_TELEGRAPH_CONE_ARC = (130 * Math.PI) / 180;
const SHARED_TELEGRAPH_CONE_GEO = markSharedResource(
  (() => {
    const g = new THREE.RingGeometry(0.15, 1, 20, 1, -SHARED_TELEGRAPH_CONE_ARC / 2, SHARED_TELEGRAPH_CONE_ARC);
    g.rotateX(-Math.PI / 2);
    g.rotateY(-Math.PI / 2);
    return g;
  })(),
);
const SHARED_TELEGRAPH_CONE_EDGE_GEO = markSharedResource(
  (() => {
    const g = new THREE.RingGeometry(0.92, 1, 20, 1, -SHARED_TELEGRAPH_CONE_ARC / 2, SHARED_TELEGRAPH_CONE_ARC);
    g.rotateX(-Math.PI / 2);
    g.rotateY(-Math.PI / 2);
    return g;
  })(),
);

function createTelegraphVisuals() {
  const root = new THREE.Group();
  root.visible = false;

  // Circle AoE
  const circleGroup = new THREE.Group();
  const circleOuter = new THREE.Mesh(SHARED_TELEGRAPH_CIRCLE_GEO, SHARED_TELEGRAPH_FILL_MAT);
  circleOuter.rotation.x = -Math.PI / 2;
  const circleRing = new THREE.Mesh(SHARED_TELEGRAPH_RING_GEO, SHARED_TELEGRAPH_BORDER_MAT);
  circleRing.rotation.x = -Math.PI / 2;
  circleRing.position.y = 0.01;
  const circleInner = new THREE.Mesh(SHARED_TELEGRAPH_CIRCLE_GEO, SHARED_TELEGRAPH_CHARGE_MAT);
  circleInner.rotation.x = -Math.PI / 2;
  circleInner.position.y = 0.015;
  circleGroup.add(circleOuter, circleRing, circleInner);

  // Line charge lane
  const lineGroup = new THREE.Group();
  const lineOuter = new THREE.Mesh(SHARED_TELEGRAPH_LINE_GEO, SHARED_TELEGRAPH_FILL_MAT);
  const lineFill = new THREE.Mesh(SHARED_TELEGRAPH_LINE_GEO, SHARED_TELEGRAPH_CHARGE_MAT);
  lineFill.position.y = 0.015;
  const lineBorderL = new THREE.Mesh(SHARED_TELEGRAPH_LINE_GEO, SHARED_TELEGRAPH_BORDER_MAT);
  const lineBorderR = new THREE.Mesh(SHARED_TELEGRAPH_LINE_GEO, SHARED_TELEGRAPH_BORDER_MAT);
  lineBorderL.position.y = 0.02;
  lineBorderR.position.y = 0.02;
  lineGroup.add(lineOuter, lineFill, lineBorderL, lineBorderR);

  // Cone cleave
  const coneGroup = new THREE.Group();
  const coneOuter = new THREE.Mesh(SHARED_TELEGRAPH_CONE_GEO, SHARED_TELEGRAPH_FILL_MAT);
  const coneInner = new THREE.Mesh(SHARED_TELEGRAPH_CONE_GEO, SHARED_TELEGRAPH_CHARGE_MAT);
  coneInner.position.y = 0.015;
  const coneEdge = new THREE.Mesh(SHARED_TELEGRAPH_CONE_EDGE_GEO, SHARED_TELEGRAPH_BORDER_MAT);
  coneEdge.position.y = 0.02;
  coneGroup.add(coneOuter, coneInner, coneEdge);

  root.add(circleGroup, lineGroup, coneGroup);
  return {
    root,
    circleGroup,
    circleInner,
    lineGroup,
    lineOuter,
    lineFill,
    lineBorderL,
    lineBorderR,
    coneGroup,
    coneInner,
    materials: [SHARED_TELEGRAPH_FILL_MAT, SHARED_TELEGRAPH_BORDER_MAT, SHARED_TELEGRAPH_CHARGE_MAT],
    geometries: [
      SHARED_TELEGRAPH_CIRCLE_GEO,
      SHARED_TELEGRAPH_RING_GEO,
      SHARED_TELEGRAPH_LINE_GEO,
      SHARED_TELEGRAPH_CONE_GEO,
      SHARED_TELEGRAPH_CONE_EDGE_GEO,
    ],
  };
}

function updateTelegraphVisuals(vis, telegraph) {
  if (!vis || !telegraph) {
    if (vis) vis.root.visible = false;
    return;
  }
  const p = Math.max(0.05, Math.min(1, Number(telegraph.progress) || 0));
  vis.root.visible = true;
  vis.root.position.set(telegraph.x, (telegraph.y || 0.25) + 0.07, telegraph.z);
  vis.circleGroup.visible = telegraph.shape === "circle";
  vis.lineGroup.visible = telegraph.shape === "line";
  vis.coneGroup.visible = telegraph.shape === "cone";

  if (telegraph.shape === "circle") {
    const r = Math.max(1, telegraph.radius || 4.8);
    vis.circleGroup.scale.set(r, 1, r);
    vis.circleInner.scale.set(p, p, 1);
  } else if (telegraph.shape === "line") {
    const w = Math.max(1, telegraph.width || 2.4);
    const len = Math.max(2, telegraph.range || 8.5);
    vis.lineGroup.rotation.y = telegraph.heading || 0;
    vis.lineOuter.scale.set(w, 1, len);
    vis.lineFill.scale.set(w, 1, Math.max(0.15, len * p));
    vis.lineBorderL.position.x = -w * 0.48;
    vis.lineBorderL.scale.set(0.12, 1, len);
    vis.lineBorderR.position.x = w * 0.48;
    vis.lineBorderR.scale.set(0.12, 1, len);
  } else if (telegraph.shape === "cone") {
    const r = Math.max(1.5, telegraph.range || 3.9);
    vis.coneGroup.rotation.y = telegraph.heading || 0;
    vis.coneGroup.scale.set(r, 1, r);
    vis.coneInner.scale.set(p, 1, p);
  }
}

export class MonsterController {
  constructor(game) {
    this.game = game;
    this.root = new THREE.Group();
    this.root.name = "pve-monsters";
    game?.scene?.add(this.root);

    this.entries = new Map();
    this.serverMonsters = [];
    this.sim = null;
    this.lastRegionId = null;
    this.lastBossDamagedAt = 0;
    this.lastBossId = null;
    this.bossHudEl = null;
    this._bossHudRefs = null;
    this.lootToastEl = null;
    this.lootToastUntil = 0;
    this._targetVec = new THREE.Vector3();
    this._prevServerTelegraphs = new Set();
    this._frameTick = 0;
    this._roadGridSource = null;
    this._roadGrid = null;
    this._cachedRoads = null;
    this._minimapCache = [];
    this._minimapCacheAt = 0;
    this._visibleMobCandidates = [];
    this._visibleBossCandidates = [];
  }

  attachScene(scene) {
    this.root.removeFromParent();
    scene?.add(this.root);
  }

  _ensureBossHudEl() {
    if (this.bossHudEl && this.bossHudEl.isConnected !== false) return this.bossHudEl;
    if (typeof document === "undefined") return null;
    const host =
      document.querySelector("#hud-top-center") ||
      document.querySelector("#app");
    if (!host) return null;
    let el = document.querySelector("#boss-hud-bar");
    if (!el) {
      el = document.createElement("aside");
      el.id = "boss-hud-bar";
      el.className = "boss-hud-bar";
      el.hidden = true;
      el.innerHTML = `
        <div class="boss-hud-head">
          <strong class="boss-hud-name" data-boss-name></strong>
          <span class="boss-hud-dist" data-boss-dist></span>
        </div>
        <div class="boss-hud-track">
          <div class="boss-hud-fill" data-boss-fill></div>
          <span class="boss-hud-hp" data-boss-hp></span>
        </div>
        <div class="boss-hud-warn" data-boss-warn hidden></div>
      `;
      host.prepend(el);
    }
    this.bossHudEl = el;
    this._bossHudRefs = {
      nameEl: el.querySelector("[data-boss-name]"),
      distEl: el.querySelector("[data-boss-dist]"),
      fillEl: el.querySelector("[data-boss-fill]"),
      hpEl: el.querySelector("[data-boss-hp]"),
      warnEl: el.querySelector("[data-boss-warn]"),
    };
    return el;
  }

  _ensureLootToastEl() {
    if (this.lootToastEl || typeof document === "undefined") return this.lootToastEl;
    const host =
      document.querySelector("#hud-top-center") ||
      document.querySelector("#app");
    if (!host) return null;
    let el = document.querySelector("#loot-toast");
    if (!el) {
      el = document.createElement("aside");
      el.id = "loot-toast";
      el.className = "loot-toast";
      el.hidden = true;
      el.setAttribute("role", "status");
      host.append(el);
    }
    this.lootToastEl = el;
    return el;
  }

  _showLootToast({ monsterName = "Quái vật", isBoss = false, drops = [] } = {}) {
    if (!Array.isArray(drops) || drops.length === 0) return;
    const el = this._ensureLootToastEl();
    if (el) {
      const topRarity = drops.reduce((best, item) => {
        const order = RARITY_META[item.rarity]?.order || 1;
        return order > best.order ? { id: item.rarity, order } : best;
      }, { id: "common", order: 1 });
      el.dataset.rarity = topRarity.id;
      const summary = drops
        .map((d) => `+${d.qty || 1} ${d.name || d.shortName || d.itemId}`)
        .join(" · ");
      el.textContent = `${isBoss ? "👑 Chiến lợi phẩm Boss" : "🎁 Nhặt vật phẩm"} (${monsterName}): ${summary}`;
      el.hidden = false;
      this.lootToastUntil = Date.now() + (isBoss ? 4600 : 3400);
    }
    this.game?.audio?.playCharmPickup?.(isBoss ? 100 : 20);
  }

  _buildLocalAreaDescriptor() {
    const world = this.game?.world;
    if (!world?.region) return null;
    const features = getFeatures();
    const roads = getRoads();
    const riverRings = world.riverRings || getRiver() || [];
    const combatBuildings = (world.buildingPolygons || []).map((b) => b.points);
    const combatParks = features
      .filter((f) => f.tags?.leisure === "park" && f.geometry?.length > 2)
      .map(getPointsOf);
    const landmarks = [...(world.landmarks?.values?.() || [])].map((lm) => ({
      id: lm.id,
      title: lm.title,
      x: lm.position?.x,
      z: lm.position?.z,
      radius: lm.radius || 120,
    }));
    const district = this.game.district || world.region;
    return {
      id: world.region.id,
      region: world.region,
      spawn: district.spawn || world.region.spawn || { x: 0, z: 0 },
      spawnSlots: district.spawnSlots || world.region.spawnSlots || [],
      roads,
      riverRings,
      combatBuildings,
      combatBarriers: [],
      combatParks,
      landmarks,
    };
  }

  onRegionChanged() {
    this.clearVisuals();
    this.serverMonsters = [];
    this.sim = null;
    this._cachedRoads = null;
    this._minimapCache = [];
    this._minimapCacheAt = 0;
    this.lastRegionId = this.game?.world?.region?.id || null;
    if (!this.game?.online) {
      this._initSoloSim();
    }
    this._updateBossHud([]);
  }

  _initSoloSim() {
    const modeId = this.game?.gameMode?.modeId || "free-roam";
    if (modeId !== "free-roam") return;
    const areaDesc = this._buildLocalAreaDescriptor();
    if (!areaDesc) return;
    const world = this.game.world;
    const spawns = buildRegionMonsterSpawns(areaDesc, {
      groundAt: (x, z) => {
        const y = world.groundAt(x, z, 0.25);
        return Number.isFinite(y) ? y : 0.25;
      },
      extraCanPlace: (x, z, y) => world.canRide(x, z, y),
    });
    this.sim = new MonsterWorldSim(spawns, { now: Date.now() });
    this._syncEntries(this.sim.publicList(Date.now()));
  }

  _nearbyNonFootwayRoads(x, z, roads) {
    if (!Array.isArray(roads) || roads.length === 0) return null;
    if (this._roadGridSource !== roads) {
      this._roadGridSource = roads;
      const grid = new Map();
      for (let i = 0; i < roads.length; i++) {
        const road = roads[i];
        if (!road?.points?.length || isFootway(road)) continue;
        const pad = roadWidth(road) * 0.5 + 2;
        let minX = Infinity,
          maxX = -Infinity,
          minZ = Infinity,
          maxZ = -Infinity;
        for (let k = 0; k < road.points.length; k++) {
          const p = road.points[k];
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.z < minZ) minZ = p.z;
          if (p.z > maxZ) maxZ = p.z;
        }
        const gx0 = Math.floor((minX - pad) / ROAD_GRID_CELL);
        const gx1 = Math.floor((maxX + pad) / ROAD_GRID_CELL);
        const gz0 = Math.floor((minZ - pad) / ROAD_GRID_CELL);
        const gz1 = Math.floor((maxZ + pad) / ROAD_GRID_CELL);
        for (let gx = gx0; gx <= gx1; gx++) {
          for (let gz = gz0; gz <= gz1; gz++) {
            const key = `${gx},${gz}`;
            let cell = grid.get(key);
            if (!cell) {
              cell = [];
              grid.set(key, cell);
            }
            cell.push(road);
          }
        }
      }
      this._roadGrid = grid;
    }
    return this._roadGrid.get(`${Math.floor(x / ROAD_GRID_CELL)},${Math.floor(z / ROAD_GRID_CELL)}`) || null;
  }

  _canMonsterStandSolo(x, z, y) {
    const world = this.game?.world;
    if (!world) return false;
    const gy = world.groundAt(x, z, y);
    if (!Number.isFinite(gy) || gy > 1.05 || Math.abs(gy - y) > 0.65) return false;
    if (!world.canRide(x, z, gy)) return false;
    const roads = this._cachedRoads || (this._cachedRoads = getRoads());
    const nearbyRoads = this._nearbyNonFootwayRoads(x, z, roads);
    if (nearbyRoads && nearbyRoads.length > 0 && carriagewayClearance({ x, z }, nearbyRoads) < 0.75) {
      return false;
    }
    return true;
  }

  applyServerMonsters(list = [], { partial = false } = {}) {
    if (!Array.isArray(list)) return;
    this._syncEntries(list, { partial });
    if (partial) {
      this.serverMonsters = [...this.entries.values()].map((e) => e.data);
    } else {
      this.serverMonsters = list;
    }
  }

  onServerMonsterHit(msg) {
    if (!msg) return;
    const entry = this.entries.get(msg.monsterId);
    if (entry) {
      entry.localHitUntil = Date.now() + COMBAT.hitMs;
      entry.targetHp = msg.hp;
      if (msg.isBoss) {
        this.lastBossId = msg.monsterId;
        this.lastBossDamagedAt = Date.now();
      }
    }
    const g = this.game;
    if (msg.contact) {
      const attackerBike =
        msg.attackerId === g?.online?.client?.id
          ? g?.bike
          : g?.online?.avatars?.entries?.get(msg.attackerId)?.bike;
      const weaponId =
        msg.weaponId ||
        (msg.attackerId === g?.online?.client?.id
          ? g?.inventoryShop?.getEquippedGear?.()?.weapon || g?.bike?.getEquippedGear?.()?.weapon
          : attackerBike?.getEquippedGear?.()?.weapon) ||
        null;
      g?.combat?.fx?.impact?.(msg.contact, Boolean(msg.isCrit), msg.combo || 1, {
        weaponId,
        isSkill: Boolean(msg.isSkill),
      });
    }
    if (msg.attackerId === g?.online?.client?.id) {
      g?.audio?.playMeleeHit?.(Boolean(msg.isCrit), msg.combo || 1);
    }
    g?.combat?.fx?.show?.(
      `${msg.isCrit ? "CHÍ MẠNG! " : ""}-${msg.damage}`,
      { x: msg.x, y: (msg.y || 0.25) + (msg.isBoss ? 1.0 : 0.2), z: msg.z },
      msg.isCrit ? "#ffbe55" : "#ffe39c",
    );
  }

  onServerMonsterDefeated(msg) {
    if (!msg) return;
    const entry = this.entries.get(msg.monsterId);
    if (entry) {
      const rem = Number.isFinite(Number(msg.respawnRemainingMs))
        ? Math.max(0, Number(msg.respawnRemainingMs))
        : (Number(msg.respawnMs) || (msg.isBoss ? BOSS_RESPAWN_MS : MONSTER_RESPAWN_MS));
      entry.respawnUntil = rem > 0 ? Date.now() + rem : 0;
      if (entry.data) {
        entry.data = {
          ...entry.data,
          alive: false,
          hp: 0,
          state: "dead",
          respawnRemainingMs: rem,
        };
      }
      entry.prevAlive = false;
    }
    const g = this.game;
    g?.combat?.fx?.impact?.(
      { x: msg.x, y: (msg.y || 0.25) + 0.8, z: msg.z },
      true,
      3,
    );
    const selfId = g?.online?.client?.id;
    const myReward = Array.isArray(msg.rewards)
      ? msg.rewards.find((r) => r.playerId === selfId)
      : null;
    if (myReward) {
      g?.combat?.fx?.show?.(
        `+${myReward.exp} EXP · +${myReward.coins} Xu`,
        { x: msg.x, y: (msg.y || 0.25) + 1.2, z: msg.z },
        "#7cffb2",
      );
    }
  }

  onServerLootDrop(msg) {
    if (!msg || !Array.isArray(msg.drops) || msg.drops.length === 0) return;
    this._showLootToast({
      monsterName: msg.monsterName || "Quái vật",
      isBoss: Boolean(msg.isBoss),
      drops: msg.drops,
    });
    const first = msg.drops[0];
    if (first && Number.isFinite(msg.x) && Number.isFinite(msg.z)) {
      this.game?.combat?.fx?.show?.(
        `🎁 +${first.qty || 1} ${first.shortName || first.name}`,
        { x: msg.x, y: (msg.y || 0.25) + 1.5, z: msg.z },
        RARITY_META[first.rarity]?.color || "#ffd56a",
      );
    }
  }

  applyPlayerAttack(attackerPose, action, attackerStats, buff, now, canStand) {
    if (!this.sim || this.game?.online) return [];
    const g = this.game;
    const attacker = {
      id: "local",
      avatar: g.bike.avatarId,
      x: attackerPose.x,
      y: attackerPose.y,
      z: attackerPose.z,
      heading: attackerPose.heading,
    };
    return this.sim.applyPlayerAttack(
      attacker,
      action,
      attackerStats,
      buff,
      now,
      canStand,
      {
        onHit: (mob, hitInfo) => {
          if (mob.isBoss) {
            this.lastBossId = mob.id;
            this.lastBossDamagedAt = now;
          }
          g.combatStats.lastCombatAt = now;
          const weaponId =
            g?.inventoryShop?.getEquippedGear?.()?.weapon ||
            g?.bike?.getEquippedGear?.()?.weapon ||
            g?.bike?.rig?.equippedGear?.weapon ||
            null;
          g.combat?.fx?.impact?.(hitInfo.contact, hitInfo.isCrit, action.combo || 1, {
            weaponId,
            isSkill: Boolean(action.skillId || action.isSkill),
          });
          g.audio?.playMeleeHit?.(hitInfo.isCrit, action.combo || 1);
          g.skills?._addLocalRage?.(action.skillId ? 5 : 8, now);
          g.combat?.fx?.show?.(
            `${hitInfo.isCrit ? "CHÍ MẠNG! " : ""}-${hitInfo.damage}`,
            { x: mob.x, y: mob.y + (mob.isBoss ? 0.9 : 0.2), z: mob.z },
            hitInfo.isCrit ? "#ffbe55" : "#ffe39c",
          );
        },
        onDefeated: (mob, rewards) => {
          const spec = getMonsterSpec(mob.kind);
          const reward = rewards[0] || {
            exp: mob.expReward ?? spec.expReward,
            coins: mob.coinReward ?? spec.coinReward,
          };
          const scaledExp = scaleMonsterExpByPlayerLevel(
            reward.exp,
            g.combatStats?.level || 1,
            mob.level || spec.level || 1,
            { isBoss: Boolean(mob.isBoss) },
          );
          g.handleLocalProgressionGain?.({
            exp: scaledExp,
            coins: reward.coins,
            source: mob.isBoss ? "boss" : "monster",
            label: mob.name,
            bossKillCounted: Boolean(mob.isBoss),
          });
          const rageGain = mob.rageGain ?? spec.rageGain ?? 10;
          g.skills?._addLocalRage?.(
            mob.isBoss ? rageGain : Math.round(rageGain * 0.5),
            now,
          );
          g.combat?.fx?.show?.(
            `+${scaledExp} EXP · +${reward.coins} Xu`,
            { x: mob.x, y: mob.y + 1.1, z: mob.z },
            "#7cffb2",
          );
          const drops = rollMonsterLoot(spec, Math.random, {
            level: mob.level,
            avatarId: g.bike?.avatarId,
          });
          if (drops.length > 0) {
            g.handleLocalLootDrop?.(mob, drops);
            this._showLootToast({
              monsterName: mob.name,
              isBoss: Boolean(mob.isBoss),
              drops,
            });
          }
        },
      },
    );
  }

  _createEntry(mob) {
    const spec = getMonsterSpec(mob.kind);
    return {
      id: mob.id,
      kind: mob.kind,
      isBoss: spec.isBoss,
      spec,
      visualsReady: false,
      group: null,
      rig: null,
      groundRing: null,
      ringMat: null,
      ringGeo: null,
      bossAura: null,
      overheadBar: null,
      telegraphVis: null,
      walkPhase: 0,
      idleTime: Math.random() * 6,
      attackPhase: 0,
      localHitUntil: 0,
      prevAlive: Boolean(mob.alive),
      prevAggroAt: mob.lastAggro?.at || 0,
      prevWindupAt: mob.lastWindup?.at || 0,
      prevSkillAt: mob.lastSkill?.at || 0,
      respawnUntil: 0,
      data: mob,
      fresh: true,
    };
  }

  _ensureEntryVisuals(entry) {
    if (!entry || entry.visualsReady) return;
    const { spec, data: mob } = entry;
    const group = new THREE.Group();
    group.name = `monster-${mob.id}`;
    const rig = createMonsterVisualRig(spec);
    group.add(rig.actor);

    const bossAura = createBossAuraVisual(spec);
    if (bossAura?.root) {
      group.add(bossAura.root);
    }

    const ringGeo = spec.isBoss ? SHARED_BOSS_RING_GEO : SHARED_MOB_RING_GEO;
    const ringMat = new THREE.MeshBasicMaterial({
      color: spec.ringColor || "#ff8b42",
      transparent: true,
      opacity: spec.isBoss ? 0.78 : 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const groundRing = new THREE.Mesh(ringGeo, ringMat);
    groundRing.position.y = 0.04;
    group.add(groundRing);

    const overheadBar = createMonsterOverheadBar({
      name: spec.name,
      level: mob.level || spec.level,
      hp: mob.hp,
      maxHp: mob.maxHp,
      isBoss: spec.isBoss,
    });
    if (overheadBar?.sprite) {
      overheadBar.sprite.position.set(
        0,
        spec.headTopY + (spec.isBoss ? 0.52 : 0.28),
        0,
      );
      group.add(overheadBar.sprite);
    }

    group.position.set(mob.x, mob.y || 0.25, mob.z);
    group.rotation.y = mob.heading || 0;
    this.root.add(group);

    entry.group = group;
    entry.rig = rig;
    entry.groundRing = groundRing;
    entry.ringMat = ringMat;
    entry.ringGeo = ringGeo;
    entry.bossAura = bossAura;
    entry.overheadBar = overheadBar;
    entry.telegraphVis = null;
    entry.visualsReady = true;
  }

  _syncEntries(list = [], { partial = false } = {}) {
    const liveIds = partial ? null : new Set();
    const now = Date.now();
    for (const mob of list) {
      if (liveIds) liveIds.add(mob.id);
      let entry = this.entries.get(mob.id);
      if (!entry) {
        entry = this._createEntry(mob);
        this.entries.set(mob.id, entry);
      }
      const nextData = partial && entry.data ? { ...entry.data, ...mob } : mob;
      entry.data = nextData;
      const rem = Number(nextData.respawnRemainingMs);
      if (nextData.alive || (nextData.hp > 0 && nextData.state !== "dead")) {
        entry.respawnUntil = 0;
      } else if (Number.isFinite(rem) && rem > 0) {
        entry.respawnUntil = now + rem;
      } else if (!entry.respawnUntil) {
        entry.respawnUntil = now + (nextData.respawnMs || (entry.isBoss ? BOSS_RESPAWN_MS : MONSTER_RESPAWN_MS));
      }
    }
    if (liveIds) {
      for (const [id, entry] of this.entries.entries()) {
        if (!liveIds.has(id)) {
          this._disposeEntry(entry);
          this.entries.delete(id);
        }
      }
    }
  }

  _formatBossEntry(entry, playerPos = null, now = Date.now()) {
    const m = entry?.data;
    if (!entry || !m || !entry.isBoss) return null;
    const spec = entry.spec || getMonsterSpec(m.kind);
    const scaled = scaleMonsterStats(spec, m.level || spec.level);
    const alive = Boolean(m.alive && m.hp > 0 && m.state !== "dead");
    const respawnMs = Number(m.respawnMs) || spec.respawnMs || BOSS_RESPAWN_MS;
    const respawnRemainingMs = alive
      ? 0
      : Math.max(
          0,
          entry.respawnUntil > 0
            ? entry.respawnUntil - now
            : (Number(m.respawnRemainingMs) || 0),
        );
    const x = Number.isFinite(m.x) ? m.x : (Number(m.homeX) || 0);
    const z = Number.isFinite(m.z) ? m.z : (Number(m.homeZ) || 0);
    const homeX = Number.isFinite(m.homeX) ? m.homeX : x;
    const homeZ = Number.isFinite(m.homeZ) ? m.homeZ : z;
    const distance =
      playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)
        ? Math.hypot(x - playerPos.x, z - playerPos.z)
        : null;
    const bossLevel = m.level || scaled.level;
    const skills = getBossAttacksForLevel(spec, bossLevel);
    const effectiveLoot = getEffectiveMonsterLootTable(spec, {
      level: bossLevel,
      avatarId: this.game?.bike?.avatarId || null,
    });
    return {
      id: entry.id,
      kind: m.kind,
      name: m.name || spec.name,
      avatarId: m.avatarId || spec.avatarId,
      level: bossLevel,
      radius: m.radius || spec.radius || 1.25,
      hp: alive ? Math.max(0, Number(m.hp) || 0) : 0,
      maxHp: Math.max(1, Number(m.maxHp) || scaled.maxHp),
      atk: Number(m.atk) || scaled.atk,
      def: Number(m.def) || scaled.def,
      expReward: Number(m.expReward) || scaled.expReward,
      coinReward: Number(m.coinReward) || scaled.coinReward,
      skills,
      skillCount: skills.length,
      lootTable: effectiveLoot.length > 0 ? effectiveLoot : (spec.lootTable || []),
      alive,
      enraged: Boolean(m.enraged),
      x,
      y: Number.isFinite(m.y) ? m.y : 0.25,
      z,
      homeX,
      homeZ,
      zoneTag: m.zoneTag || null,
      zoneLabel: m.zoneLabel || null,
      distance,
      respawnMs,
      respawnRemainingMs,
    };
  }

  getBossDirectory(playerPos = null) {
    const pos = playerPos || this.game?.bike?.position || null;
    const now = Date.now();
    const out = [];
    for (const entry of this.entries.values()) {
      if (!entry.isBoss) continue;
      const formatted = this._formatBossEntry(entry, pos, now);
      if (formatted) out.push(formatted);
    }
    const kindOrder = new Map(BOSS_ARCHETYPE_KINDS.map((k, idx) => [k, idx]));
    out.sort((a, b) => {
      if (a.level !== b.level) return a.level - b.level;
      const ka = kindOrder.get(a.kind) ?? 99;
      const kb = kindOrder.get(b.kind) ?? 99;
      if (ka !== kb) return ka - kb;
      return String(a.id).localeCompare(String(b.id));
    });
    return out;
  }

  getBossById(bossId, playerPos = null) {
    if (!bossId) return null;
    const entry = this.entries.get(bossId);
    if (!entry || !entry.isBoss) return null;
    return this._formatBossEntry(entry, playerPos || this.game?.bike?.position || null, Date.now());
  }

  getBossHudSummary() {
    if (this.sim && !this.game?.online) {
      return this.sim.getBossSummary();
    }
    let alive = 0;
    let total = 0;
    for (const entry of this.entries.values()) {
      if (!entry.isBoss) continue;
      total++;
      const m = entry.data;
      if (m && m.alive && m.hp > 0 && m.state !== "dead") alive++;
    }
    return { alive, total };
  }

  _disposeEntry(entry) {
    if (!entry) return;
    disposeMonsterOverheadBar(entry.overheadBar);
    disposeBossAuraVisual(entry.bossAura);
    entry.ringMat?.dispose?.();
    if (entry.telegraphVis) {
      entry.telegraphVis.root?.removeFromParent?.();
      for (const g of entry.telegraphVis.geometries || []) {
        if (!g?.userData?.shared) g?.dispose?.();
      }
      for (const m of entry.telegraphVis.materials || []) {
        if (!m?.userData?.shared) m?.dispose?.();
      }
    }
    if (entry.group) {
      entry.group.removeFromParent?.();
      disposeOldScene(entry.group, new THREE.Group());
      entry.group = null;
    }
    entry.visualsReady = false;
  }

  clearVisuals() {
    for (const entry of this.entries.values()) {
      this._disposeEntry(entry);
    }
    this.entries.clear();
    this._prevServerTelegraphs.clear();
    this._visibleMobCandidates.length = 0;
    this._visibleBossCandidates.length = 0;
    this._minimapCache = [];
    this._minimapCacheAt = 0;
  }

  _playMonsterAudio(mob, skillId, phase) {
    const g = this.game;
    const p = g?.bike?.position;
    if (!p || !mob || !g?.audio?.playMonsterSkill) return;
    const dist = Math.hypot(mob.x - p.x, mob.z - p.z);
    if (dist > 38) return;
    const heading = g.cameraYaw ?? g.bike?.motion?.heading ?? 0;
    const gainScale = proximityGain(dist, 38) * (mob.isBoss ? 1.05 : 0.82);
    const pan = sourcePan(mob.x - p.x, mob.z - p.z, heading);
    if (gainScale > 0.025) {
      g.audio.playMonsterSkill({
        kind: mob.kind,
        skillId: skillId || "melee",
        phase,
        pan,
        gainScale,
      });
    }
  }

  _updateBossHud(monsters = null) {
    const el = this._ensureBossHudEl();
    if (!el) return;
    if (Array.isArray(monsters) && monsters.length === 0) {
      if (!el.hidden) el.hidden = true;
      return;
    }
    const playerPos = this.game?.bike?.position;
    if (
      !playerPos ||
      this.game?.sessionActive === false ||
      this.game?.isLoadingRegion ||
      (this.game?.gameMode?.modeId || "free-roam") !== "free-roam"
    ) {
      if (!el.hidden) el.hidden = true;
      return;
    }
    const now = Date.now();
    let bestBoss = null;
    let bestDistSq = Infinity;
    const rangeSq = BOSS_HUD_RANGE * BOSS_HUD_RANGE;
    const foughtSq = 72 * 72;
    if (Array.isArray(monsters)) {
      for (let i = 0; i < monsters.length; i++) {
        const m = monsters[i];
        if (!m.isBoss || !m.alive || m.hp <= 0) continue;
        const dx = m.x - playerPos.x;
        const dz = m.z - playerPos.z;
        const dSq = dx * dx + dz * dz;
        const recentlyFought =
          m.id === this.lastBossId && now - this.lastBossDamagedAt < 6500 && dSq < foughtSq;
        if (dSq <= rangeSq || recentlyFought) {
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestBoss = m;
          }
        }
      }
    } else {
      for (const entry of this.entries.values()) {
        if (!entry.isBoss) continue;
        const m = entry.data;
        if (!m || !m.alive || m.hp <= 0) continue;
        const dx = m.x - playerPos.x;
        const dz = m.z - playerPos.z;
        const dSq = dx * dx + dz * dz;
        const recentlyFought =
          m.id === this.lastBossId && now - this.lastBossDamagedAt < 6500 && dSq < foughtSq;
        if (dSq <= rangeSq || recentlyFought) {
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestBoss = m;
          }
        }
      }
    }

    if (!bestBoss) {
      if (!el.hidden) el.hidden = true;
      return;
    }

    if (el.hidden) el.hidden = false;
    const bestDist = Math.sqrt(bestDistSq);
    const ratio = Math.max(0, Math.min(1, bestBoss.hp / Math.max(1, bestBoss.maxHp)));
    const { nameEl, distEl, fillEl, hpEl, warnEl } = this._bossHudRefs || {};

    if (nameEl) {
      const nextName = `👑 ${bestBoss.name} · Lv.${bestBoss.level}${bestBoss.enraged ? " · Cuồng nộ" : ""}`;
      if (nameEl.textContent !== nextName) nameEl.textContent = nextName;
    }
    if (distEl) {
      const nextDist = `${Math.round(bestDist)} m`;
      if (distEl.textContent !== nextDist) distEl.textContent = nextDist;
    }
    if (fillEl) {
      const nextW = `${(ratio * 100).toFixed(1)}%`;
      if (fillEl.style.width !== nextW) fillEl.style.width = nextW;
    }
    if (hpEl) {
      const nextHp = `${bestBoss.hp} / ${bestBoss.maxHp}`;
      if (hpEl.textContent !== nextHp) hpEl.textContent = nextHp;
    }
    if (warnEl) {
      if (bestBoss.telegraph) {
        if (warnEl.hidden) warnEl.hidden = false;
        const nextWarn = `⚠ ${bestBoss.telegraph.label || "Đòn mạnh"} — Shift để né!`;
        if (warnEl.textContent !== nextWarn) warnEl.textContent = nextWarn;
      } else if (!warnEl.hidden) {
        warnEl.hidden = true;
      }
    }
  }

  getMinimapEntities() {
    const now = Date.now();
    if (this._minimapCache && now - this._minimapCacheAt < 250) {
      return this._minimapCache;
    }
    const out = [];
    for (const entry of this.entries.values()) {
      const m = entry.data;
      if (!m?.alive) continue;
      out.push({
        x: m.x,
        z: m.z,
        isBoss: Boolean(m.isBoss),
        name: m.name,
      });
    }
    this._minimapCache = out;
    this._minimapCacheAt = now;
    return out;
  }

  update(dt, elapsed) {
    const g = this.game;
    if (!g || g.sessionActive === false || g.isLoadingRegion) {
      this._updateBossHud([]);
      return;
    }
    const regionId = g.world?.region?.id || null;
    if (regionId && regionId !== this.lastRegionId) {
      this.onRegionChanged();
    }

    const now = Date.now();
    if (!g.online) {
      const modeId = g.gameMode?.modeId || "free-roam";
      if (modeId !== "free-roam") {
        if (this.entries.size > 0) this.clearVisuals();
        this._updateBossHud([]);
        return;
      }
      if (!this.sim) this._initSoloSim();
      if (this.sim) {
        const bike = g.bike;
        const playerProxy = {
          id: "local",
          x: bike.position.x,
          y: bike.position.y,
          z: bike.position.z,
          heading: bike.motion.heading,
          stance: bike.stance,
          hp: g.combatStats?.hp ?? 100,
          koUntil: g.combatStats?.koUntil ?? 0,
          ready: true,
          paused: false,
        };
        const busy = [g.riverActivities, g.cafeLounge, g.snackStalls, g.youthRides, g.binoculars].some(
          (a) => a?.isActive?.(),
        );
        this.sim.tick(now, dt, busy ? [] : [playerProxy], {
          canStand: (x, z, y) => this._canMonsterStandSolo(x, z, y),
          groundAt: (x, z, y) => g.world.groundAt(x, z, y),
          onHitPlayer: (_player, mob, atkSpec) => {
            const hit = g.combatStats?.applyDamage?.({
              attackerStats: { atk: mob.atk, critRate: 0, critDmg: 150 },
              rawMultiplier: atkSpec?.multiplier || 1,
              allowCrit: false,
              kind: "pve",
              isBossAttacker: Boolean(mob.isBoss),
              isMonsterAttacker: true,
            });
            if (hit && !hit.ignored) {
              bike.combatHitUntil = now + COMBAT.hitMs;
              const push = sweepMove(
                bike.position,
                {
                  x: bike.position.x - Math.sin(bike.motion.heading) * 0.22,
                  z: bike.position.z - Math.cos(bike.motion.heading) * 0.22,
                },
                (x, z, y) => g.combat?.canStand?.(x, z, y) ?? true,
              );
              bike.position.x = push.x;
              bike.position.z = push.z;
              g.combat?.fx?.impact?.(
                { x: bike.position.x, y: bike.position.y + 0.85, z: bike.position.z },
                false,
                1,
              );
              g.combat?.fx?.show?.(`-${hit.damage}`, bike.position, "#ffb5a0");
              g.audio?.playMeleeHit?.(false, 1);
            }
          },
        });
        this.sim.syncSoloEntries(this.entries, (m) => this._createEntry(m), now);
      }
    }

    const playerPos = g.bike?.position;
    const isMobile = Boolean(g.quality?.mobile);
    const mobVisSq = isMobile ? MOBILE_MOB_VISIBLE_RADIUS_SQ : DESKTOP_MOB_VISIBLE_RADIUS_SQ;
    const bossVisSq = isMobile ? MOBILE_BOSS_VISIBLE_RADIUS_SQ : DESKTOP_BOSS_VISIBLE_RADIUS_SQ;
    const maxMobs = isMobile ? MAX_VISIBLE_MOBS_MOBILE : MAX_VISIBLE_MOBS_DESKTOP;
    const maxBosses = isMobile ? MAX_VISIBLE_BOSSES_MOBILE : MAX_VISIBLE_BOSSES_DESKTOP;
    const barVisSq = isMobile ? 20 * 20 : 26 * 26;
    const animLodSq = isMobile ? 18 * 18 : 24 * 24;
    const buildBudget = isMobile ? 4 : 4;
    let builtThisFrame = 0;
    this._frameTick++;
    const alpha = 1 - Math.exp(-16 * Math.max(0.001, dt));

    const mobCandidates = this._visibleMobCandidates;
    const bossCandidates = this._visibleBossCandidates;
    mobCandidates.length = 0;
    bossCandidates.length = 0;

    for (const entry of this.entries.values()) {
      const m = entry.data;
      const aliveNow = Boolean(m && m.alive && m.hp > 0);
      if (!entry.fresh) {
        if (entry.prevAlive && !aliveNow && m) {
          this._playMonsterAudio(m, "defeat", "defeat");
        } else if (aliveNow && m) {
          const aggroAt = m.lastAggro?.at || 0;
          if (aggroAt && aggroAt !== entry.prevAggroAt) {
            entry.prevAggroAt = aggroAt;
            this._playMonsterAudio(m, "aggro", "windup");
            if (
              playerPos &&
              (m.x - playerPos.x) ** 2 + (m.z - playerPos.z) ** 2 <= 24 * 24
            ) {
              g?.combat?.fx?.show?.(
                m.isBoss ? "⚠ Boss phát hiện!" : "!",
                { x: m.x, y: (m.y || 0.25) + (m.isBoss ? 2.1 : 1.0), z: m.z },
                m.isBoss ? "#ff7052" : "#ffd06b",
              );
            }
          }
          const windupAt = m.lastWindup?.at || 0;
          if (windupAt && windupAt !== entry.prevWindupAt) {
            entry.prevWindupAt = windupAt;
            this._playMonsterAudio(m, m.lastWindup.id, "windup");
          }
          const skillAt = m.lastSkill?.at || 0;
          if (skillAt && skillAt !== entry.prevSkillAt) {
            entry.prevSkillAt = skillAt;
            this._playMonsterAudio(m, m.lastSkill.id, "impact");
            if (
              playerPos &&
              (m.x - playerPos.x) ** 2 + (m.z - playerPos.z) ** 2 <= 36 * 36
            ) {
              g?.combat?.fx?.punch?.(
                { x: m.x, y: m.y || 0.25, z: m.z },
                m.lastSkill.heading ?? m.heading ?? 0,
                m.isBoss ? 3.8 : 2.1,
                {
                  combo: m.isBoss ? 3 : 1,
                  avatarId: m.avatarId,
                  isSkill:
                    Boolean(m.isBoss) ||
                    [
                      "cat-pounce",
                      "dog-lunge",
                      "night-pounce",
                      "black-dash",
                      "wolf-hunt",
                      "buffalo-rush",
                    ].includes(m.lastSkill.id),
                },
              );
            }
          }
        }
      }
      const wasDead = !entry.prevAlive;
      entry.prevAlive = aliveNow;

      if (!aliveNow) {
        if (entry.group) entry.group.visible = false;
        if (entry.telegraphVis) entry.telegraphVis.root.visible = false;
        entry.fresh = false;
        continue;
      }
      if (wasDead && aliveNow) {
        entry.fresh = true;
        entry.localHitUntil = 0;
        entry.attackPhase = 0;
      }

      const distSq = playerPos
        ? (m.x - playerPos.x) ** 2 + (m.z - playerPos.z) ** 2
        : 0;
      const maxVisSq = entry.isBoss ? bossVisSq : mobVisSq;
      if (playerPos && distSq > maxVisSq) {
        if (entry.group) entry.group.visible = false;
        if (entry.telegraphVis) entry.telegraphVis.root.visible = false;
        continue;
      }

      entry._visDistSq = distSq;
      entry._visScore = distSq - (m.telegraph || m.hp < m.maxHp ? 10000 : 0);
      if (entry.isBoss) bossCandidates.push(entry);
      else mobCandidates.push(entry);
    }

    const capCandidates = (list, cap) => {
      if (list.length <= cap) return;
      list.sort((a, b) => a._visScore - b._visScore);
      for (let i = cap; i < list.length; i++) {
        const hiddenEntry = list[i];
        if (hiddenEntry.group) hiddenEntry.group.visible = false;
        if (hiddenEntry.telegraphVis) hiddenEntry.telegraphVis.root.visible = false;
      }
      list.length = cap;
    };

    capCandidates(bossCandidates, maxBosses);
    capCandidates(mobCandidates, maxMobs);

    let entryIndex = 0;
    const processVisibleBucket = (list) => {
      for (let i = 0; i < list.length; i++) {
        entryIndex++;
        const entry = list[i];
        const m = entry.data;
        const distSq = entry._visDistSq || 0;

        if (!entry.visualsReady) {
          const mustBuildNow =
            !playerPos ||
            Boolean(m.telegraph) ||
            distSq <= IMMEDIATE_BUILD_RADIUS_SQ;
          if (!mustBuildNow && builtThisFrame >= buildBudget) {
            continue;
          }
          this._ensureEntryVisuals(entry);
          builtThisFrame++;
        }
        entry.group.visible = true;

        const posDx = entry.group.position.x - m.x;
        const posDz = entry.group.position.z - m.z;
        if (entry.fresh || posDx * posDx + posDz * posDz > 36) {
          entry.group.position.set(m.x, m.y || 0.25, m.z);
          entry.group.rotation.y = m.heading || 0;
          entry.fresh = false;
        } else if (g.online) {
          this._targetVec.set(m.x, m.y || 0.25, m.z);
          entry.group.position.lerp(this._targetVec, alpha);
          entry.group.rotation.y += wrapAngle((m.heading || 0) - entry.group.rotation.y) * alpha;
        } else {
          entry.group.position.set(m.x, m.y || 0.25, m.z);
          entry.group.rotation.y = m.heading || 0;
        }

        entry.idleTime += dt;
        if (m.stance === "walk" || m.stance === "run") {
          entry.walkPhase += Math.max(1.2, m.speed || 1.5) * dt * 2.4;
        }
        if (m.attacking) {
          entry.attackPhase = Math.min(1, entry.attackPhase + dt * 3.2);
        } else {
          entry.attackPhase = 0;
        }

        const isHit = Boolean(m.hit) || now < (entry.localHitUntil || 0);
        const isUrgentPose = entry.isBoss || isHit || Boolean(m.attacking) || Boolean(m.telegraph);
        const animateThisFrame =
          isUrgentPose ||
          distSq <= animLodSq ||
          (this._frameTick + entryIndex) % 3 === 0;

        if (animateThisFrame) {
          clearCombatPose(entry.rig);
          animateChibiActor(entry.rig, {
            stance: m.stance || "idle",
            speed: m.speed || 0,
            phase: entry.walkPhase,
            idleTime: entry.idleTime,
          });

          if (isHit) {
            applyCombatPose(entry.rig, {
              kind: "hit",
              progress: 0.45,
            });
          } else if (m.attacking) {
            applyCombatPose(entry.rig, {
              kind: "attack",
              combo: entry.isBoss ? 3 : 1,
              progress: entry.attackPhase,
            });
          } else if (m.telegraph) {
            applyCombatPose(entry.rig, {
              kind: "attack",
              combo: 1,
              progress: Math.min(0.32, (m.telegraph.progress || 0) * 0.35),
            });
          }

          if (entry.groundRing && entry.ringMat) {
            const pulse = entry.isBoss
              ? 1 + Math.sin(elapsed * 4.5) * 0.08
              : 1 + Math.sin(elapsed * 3) * 0.04;
            entry.groundRing.scale.setScalar(pulse);
            entry.ringMat.opacity = m.telegraph ? 0.92 : entry.isBoss ? 0.72 : 0.52;
          }
        }

        if (
          entry.bossAura &&
          (distSq <= 36 * 36 || Boolean(m.telegraph) || (this._frameTick + entryIndex) % 3 === 0)
        ) {
          updateBossAuraVisual(entry.bossAura, elapsed, {
            telegraphing: Boolean(m.telegraph),
          });
        }

        if (entry.overheadBar?.sprite) {
          const showBar =
            entry.isBoss ||
            Boolean(m.telegraph) ||
            m.hp < m.maxHp ||
            distSq <= barVisSq;
          entry.overheadBar.sprite.visible = showBar;
          if (showBar) {
            updateMonsterOverheadBar(entry.overheadBar, {
              hp: m.hp,
              maxHp: m.maxHp,
              telegraphing: Boolean(m.telegraph),
            });
          }
        }

        if (m.telegraph) {
          if (!entry.telegraphVis) {
            entry.telegraphVis = createTelegraphVisuals();
            if (entry.telegraphVis?.root) {
              this.root.add(entry.telegraphVis.root);
            }
          }
          updateTelegraphVisuals(entry.telegraphVis, m.telegraph);
        } else if (entry.telegraphVis && entry.telegraphVis.root.visible) {
          entry.telegraphVis.root.visible = false;
        }
      }
    };

    processVisibleBucket(bossCandidates);
    processVisibleBucket(mobCandidates);

    this._updateBossHud();
    if (this.lootToastEl && !this.lootToastEl.hidden && now >= this.lootToastUntil) {
      this.lootToastEl.hidden = true;
    }
  }

  dispose() {
    this.clearVisuals();
    this.root.removeFromParent();
    this.bossHudEl?.remove?.();
    this.bossHudEl = null;
    this.lootToastEl?.remove?.();
    this.lootToastEl = null;
  }
}
