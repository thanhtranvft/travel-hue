import test from "node:test";
import assert from "node:assert/strict";
import { CombatState, inStrikeCone, sweepMove, combatPose } from "../src/core/combat/rules.js";
import { computeCharacterStats } from "../src/core/progression/statsCatalog.js";
import { AVATAR_IDS } from "../src/core/network/protocol.js";
import { TouringBike } from "../src/core/vehicle/TouringBike.js";
import { Room } from "../server/Room.js";
import { tickCombat } from "../server/combat.js";
import { CombatController } from '../src/core/world/CombatController.js';
const stats = computeCharacterStats({ avatarId: "boy", level: 10 });
test('dodge joystick direction matches camera-relative movement; keyboard left/right remain consistent',()=>{
  const game={cameraYaw:.5,bike:{motion:{heading:1}},input:{touchVector:{active:true,angle:.3},drag:{yaw:.2},keys:new Set()}};
  assert.ok(Math.abs(CombatController.prototype.direction.call({game})-.4)<1e-9);
  game.input.touchVector.active=false;game.input.keys.add('a');
  assert.equal(CombatController.prototype.direction.call({game}),1+Math.PI/2);
  game.input.keys.clear();game.input.keys.add('d');
  assert.equal(CombatController.prototype.direction.call({game}),1-Math.PI/2);
});
test('canceling on pause or region change does not erase cooldowns or replay protection',()=>{
  const state=new CombatState(),pose={x:0,y:.25,z:0,heading:0};
  state.request('dodge',1,1000,stats,pose,()=>true);const ready=state.dodgeReadyAt;
  state.cancel();assert.equal(state.invulnerableUntil,0);assert.equal(state.dodgeReadyAt,ready);
  assert.equal(state.request('dodge',2,1100,stats,pose,()=>true),null);
  assert.equal(state.request('attack',1,1100,stats,pose,()=>true),null);
});
test('client obstacle cap can shorten a dodge but never extend the server distance',()=>{
  for(const [cap,expected] of [[.5,.5],[999,3]]){
    const s=new CombatState(),p={x:0,y:.25,z:0,heading:0};
    const a=s.request('dodge',1,1000,stats,p,()=>true,0,cap);
    assert.ok(Math.abs(a.to.z-expected)<1e-9);
  }
});
test("combo has 3 ordered hits, no hit before windup and one hit per action; cooldown rejects spam/replay", () => {
  const s = new CombatState(), p = { x: 0, y: 0.25, z: 0, heading: 0 };
  let now = 1e3, hits = [];
  for (let combo = 1; combo <= 4; combo++) {
    const a = s.request("attack", combo * 10, now, stats, p, () => true);
    assert.equal(a.combo, (combo - 1) % 3 + 1);
    assert.equal(s.request("attack", combo * 10 + 1, now + 1, stats, p, () => true), null);
    s.tick(a.hitAt - 1, p, (a2) => hits.push(a2));
    assert.equal(hits.length, combo - 1);
    s.tick(a.hitAt, p, (a2) => hits.push(a2));
    s.tick(a.endsAt, p, (a2) => hits.push(a2));
    assert.equal(hits.length, combo);
    assert.equal(s.request("attack", combo * 10, now + 1, stats, p, () => true), null);
    now = a.endsAt + 1;
  }
  now += 2e3;
  assert.equal(s.request("attack", 100, now, stats, p, () => true).combo, 1);
});
test("dodge interrupts pending attack, has bounded movement and 350ms invulnerability; no repeat dodge or attack while dodging", () => {
  const s = new CombatState(), p = { x: 0, y: 0.25, z: 0, heading: 0 };
  s.request("attack", 1, 1e3, stats, p, () => true);
  const a = s.request("dodge", 2, 1050, stats, p, (x, z) => z < 1.4);
  assert.ok(a.to.z < 1.2);
  assert.equal(s.invulnerableUntil, 1400);
  assert.equal(s.request("attack", 3, 1100, stats, p, () => true), null);
  assert.equal(s.request("dodge", 4, 1100, stats, p, () => true), null);
  let hits = 0;
  s.tick(1400, p, () => hits++);
  assert.equal(hits, 0);
  assert.equal(p.z, a.to.z);
  assert.equal(s.request("dodge", 5, 1401, stats, p, () => true), null);
});
test("strike cone excludes behind, out of range and another bridge level; swept radius stops at thin blockers", () => {
  const p = { x: 0, y: 0.25, z: 0, heading: 0 };
  assert.ok(inStrikeCone(p, { x: 0, y: 0.25, z: 1 }));
  for (const target of [{ x: 0, z: -1 }, { x: 2, z: 1 }, { x: 0, y: 3, z: 1 }]) assert.equal(inStrikeCone(p, target), false);
  const end = sweepMove(p, { x: 3, z: 0 }, (x) => x < 0.8);
  assert.ok(end.x < 0.6);
});
test("all eight rigs show combat poses and return to neutral without retained rotations", () => {
  for (const avatar of AVATAR_IDS) {
    const b = new TouringBike({ avatar, mode: "foot" });
    for (const kind of ["attack", "dodge", "hit", "ko"]) for (const combo of [1, 2, 3]) {
      b.combatPose = { kind, combo, progress: 0.5 };
      b.update(0.02, 0, 0, false, { poseOnly: true, stance: "idle" });
      assert.ok(Number.isFinite(b.rig.character.bodyPivot.rotation.x));
    }
    b.combatPose = null;
    b.update(0.02, 0, 0, false, { poseOnly: true, stance: "idle" });
    assert.ok(Math.abs(b.rig.character.bodyPivot.rotation.y) < 1e-3, avatar);
    assert.ok(b.rig.character.bodyPivot.position.y > 0.3, avatar);
  }
});
function fixture(training = true) {
  let now = 1e4;
  const messages = [];
  const area = { region: { path: [[-20, 0], [20, 0]], radius: 30 }, roads: [], riverRings: [] };
  const room = new Room(/* @__PURE__ */ new Map([["quoc-hoc", area]]), { now: () => now, combatTrainingEnabled: training });
  const p = { id: "p", name: "Test", avatar: "boy", region: "quoc-hoc", gameMode: "free-roam", ready: true, stance: "idle", x: 0, y: 0.25, z: 0, heading: 0, speed: 0, send: (m) => messages.push(m), rpgStats: stats, hp: stats.maxHp, maxHp: stats.maxHp };
  room.players.set(p.id, p);
  return { room, p, messages, setNow: (t) => {
    now = t;
  }, now: () => now };
}
test("server rejects public training when disabled and never damages other players/NPCs", () => {
  const { room, p, messages } = fixture(false);
  room.combatAction(p, { action: "training" });
  assert.equal(p.combatDummy, void 0);
  room.combatAction(p, { action: "attack", seq: 1 });
  assert.ok(messages.some((m) => m.type === "combat_action"));
  tickCombat(room, 11e3);
  assert.equal(p.hp, p.maxHp);
});
test("server training receives timed hits; dodge damage boundaries are authoritative and snapshot has action pose", () => {
  const { room, p, setNow, messages } = fixture();
  room.combatAction(p, { action: "training" });
  assert.ok(p.combatDummy);
  room.combatAction(p, { action: "attack", seq: 1 });
  const a = p.combatState.action;
  setNow(a.hitAt);
  tickCombat(room, a.hitAt);
  const hp = p.combatDummy.hp;
  assert.ok(hp < p.combatDummy.maxHp);
  tickCombat(room, a.hitAt + 1);
  assert.equal(p.combatDummy.hp, hp);
  setNow(a.endsAt + 1);
  tickCombat(room, a.endsAt + 1);
  room.combatAction(p, { action: "dodge", seq: 2 });
  const d = p.combatState.action;
  assert.equal(room.publicPlayer(p).combat.kind, "dodge");
  setNow(d.endsAt - 1);
  assert.equal(room.applyDamageToPlayer(p, { rawDamage: 20 }).reason, "DODGE");
  setNow(d.endsAt);
  assert.ok(room.applyDamageToPlayer(p, { rawDamage: 20 }).damage > 0);
  assert.ok(messages.some((m) => m.type === "combat_evade"));
});
test("server blocks actions in activities/KO/pause and cannot cross an OSM building", () => {
  const { room, p } = fixture();
  for (const stance of ["fish", "cruise", "boat", "cafe", "snack", "ride"]) {
    p.stance = stance;
    room.combatAction(p, { action: "attack", seq: 1 });
    assert.equal(p.combatState, void 0);
  }
  p.stance = "idle";
  p.paused = true;
  room.combatAction(p, { action: "attack", seq: 2 });
  assert.equal(p.combatState, void 0);
  p.paused = false;
  p.koUntil = 11e3;
  room.combatAction(p, { action: "dodge", seq: 3 });
  assert.equal(p.combatState, void 0);
  p.koUntil = 0;
  room.areas.get("quoc-hoc").combatBuildings = [[{ x: -1, z: 1 }, { x: 1, z: 1 }, { x: 1, z: 2 }, { x: -1, z: 2 }]];
  room.combatAction(p, { action: "dodge", seq: 4 });
  assert.ok(p.combatState.action.to.z < 0.9);
});
