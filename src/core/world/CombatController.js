import * as THREE from "three";
import { CombatState, combatPose, footStance, inStrikeCone, sweepMove, COMBAT,meleeReach,strikeContact } from "../combat/rules.js";
import {effectiveCombatStats,mergeCombatBuff} from '../progression/combatSkills.js';
import { calculateCombatDamage } from "../progression/statsCatalog.js";
import { CombatFx } from "./CombatFx.js";
import { bindMultiTouchAction } from "../input/TouchControls.js";
class CombatController {
  attachScene(scene) {
    this.reset();
    scene.add(this.fx.root);
  }
  constructor(game) {
    this.game = game;
    this.state = new CombatState();
    this.seq = Date.now();
    this.previousShift = false;
    this.fx = new CombatFx(game.scene);
    this.trainingEnabled = Boolean(import.meta.env?.DEV && new URLSearchParams(location.search).get("combatTraining") === "1");
    for (const [id, kind] of [["touch-attack", "attack"], ["touch-dodge", "dodge"]]) {
      const button = document.getElementById(id);
      if (button) bindMultiTouchAction(button, () => this.request(kind));
    }
    if (this.trainingEnabled) {
      this.trainingButton = document.createElement("button");
      this.trainingButton.className = "combat-training-button";
      this.trainingButton.textContent = "Bia t\u1EADp (T)";
      this.trainingButton.addEventListener("click", () => this.training());
      document.getElementById("app").append(this.trainingButton);
      addEventListener("keydown", (e) => {
        if (e.code === "KeyT" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && this.available()) this.training();
      });
    }
    addEventListener("blur", () => this.reset());
  }
  available() {
    const g = this.game;
    return g.sessionActive !== false && !g.isLoadingRegion && !g.onlinePending && !g.contextLost && (!g.online || g.online.canMove && g.online.combatReady) && !g.stun && !g.combatStats?.isKoActive() && footStance(g.bike.stance) && ![g.riverActivities, g.cafeLounge, g.snackStalls, g.youthRides].some((a) => a?.isActive?.()) && !document.activeElement?.closest?.('input,select,textarea,[contenteditable="true"]') && !document.querySelector("#capture-modal:not([hidden]),#skill-panel-modal:not([hidden]),#stats-panel-modal:not([hidden]),#game-settings-modal:not([hidden]),#session-entry:not([hidden])");
  }
  reset() {
    this.state.cancel();
    this.game.bike.combatPose = null;
    this.game.input.combat?.reset();
    this.dummy = null;
    this.dummyMesh?.removeFromParent();
    this.fx.clear();
  }
  canStand(x, z, y) {
    const w = this.game.world;
    const gy = w.groundAt(x, z, y);
    return Number.isFinite(gy) && Math.abs(gy - y) < 0.65 && w.canRide(x, z, gy);
  }
  direction() {
    const g = this.game, i = g.input, h = g.bike.motion.heading;
    if (i.touchVector.active) return (Number.isFinite(g.cameraYaw) ? g.cameraYaw : h) + (i.drag.yaw || 0) - i.touchVector.angle;
    const x = Number(i.keys.has("a") || i.keys.has("arrowleft")) - Number(i.keys.has("d") || i.keys.has("arrowright"));
    const z = Number(i.keys.has("w") || i.keys.has("arrowup")) - Number(i.keys.has("s") || i.keys.has("arrowdown"));
    return x || z ? h + Math.atan2(x, z) : h;
  }
  request(kind) {
    if (!this.available() || this.game.bike.motion.jumpHeight > 0.03) return false;
    const now=Date.now();
    if(kind==='attack'&&now<this.state.attackReadyAt || kind==='dodge'&&now<this.state.dodgeReadyAt)return false;
    if(this.state.action && now<this.state.action.endsAt && (kind==='attack'||this.state.action.kind==='dodge'))return false;
    const g = this.game, seq = ++this.seq;
    g.auto = false;
    const direction = this.direction();
    if (g.online) {
      const p=g.bike.position;
      const localEnd=sweepMove(p,{x:p.x+Math.sin(direction)*COMBAT.dodgeDistance,z:p.z+Math.cos(direction)*COMBAT.dodgeDistance},(x,z,y)=>this.canStand(x,z,y));
      const distanceCap=Math.hypot(localEnd.x-p.x,localEnd.z-p.z);
      g.online.client.send({ type: "combat", action: kind, seq, direction, distanceCap });
      return true;
    }
    const p = { ...g.bike.position, heading: g.bike.motion.heading };
    const a = this.state.request(kind, seq, Date.now(), g.combatStats.stats, p, (x, z, y) => this.canStand(x, z, y), direction);
    if (!a) return false;
    if(kind==='attack')this.fx.punch(p,a.heading,meleeReach(g.bike.avatarId,a.combo));
    g.bike.setTransportMode("foot");
    g.bike.motion.resetJump();
    return true;
  }
  receive(message) {
    const g = this.game;
    if (message.type === "combat_action") {
      if(message.action.kind==='attack'&&message.action.origin)this.fx.punch(message.action.origin,message.action.heading,message.action.skillStats?.range||meleeReach(message.avatarId,message.action.combo));
      if (message.playerId === g.online?.client.id) {
        const a = message.action, offset = Date.now() - message.time;
        this.state.action = { ...a, startedAt: a.startedAt + offset, endsAt: a.endsAt + offset, hitAt: a.hitAt + offset, hitDone: true };
        if(a.kind==='attack')this.state.attackReadyAt=a.readyAt+offset;
        else this.state.dodgeReadyAt=a.readyAt+offset;
        g.bike.setTransportMode("foot");
        g.bike.motion.resetJump();
        g.auto = false;
      }
      if (message.action.kind === "dodge") {
        const p = message.action.from;
        this.fx.show("N\xC9", p, "#9fe9ef");
      }
    } else if (message.type === "combat_training") {
      this.setDummy(message.dummy);
      if(message.hit)this.fx.impact(message.hit.contact||message.hit,message.hit.isCrit);
      if (message.hit) this.fx.show(`${message.hit.isCrit ? "CH\xCD M\u1EA0NG! " : ""}-${message.hit.damage}`, message.hit);
    } else if(message.type==='combat_contact'){
      if(message.playerId!==g.online?.client.id)this.fx.impact(message.contact,message.isCrit);
    } else if (message.type === "combat_hit") {
      const entry = g.online?.avatars?.entries?.get(message.targetId), self = message.targetId === g.online?.client.id;
      const bike = self ? g.bike : entry?.bike;
      if (bike) {
        bike.combatHitUntil = Date.now() + COMBAT.hitMs;
        this.fx.show(`${message.isCrit ? "CH\xCD M\u1EA0NG! " : ""}-${message.damage}`, bike.position, "#ffb5a0");
      }
      if (self) {
        this.state.action = null;
        this.state.comboUntil = 0;
        if (Number.isFinite(message.x) && Number.isFinite(message.z) && this.canStand(message.x, message.z, g.bike.position.y)) g.bike.position.set(message.x, g.bike.position.y, message.z);
      }
    } else if (message.type === "combat_evade") this.fx.show("N\xC9!", message, "#9fe9ef");
  }
  beginSkill(stats,skillId){
    if(!this.available())return false;
    const g=this.game,now=Date.now(),p={...g.bike.position,heading:g.bike.motion.heading};
    const action=this.state.beginSkill(++this.seq,now,p,stats,skillId);if(!action)return false;
    this.buff=mergeCombatBuff(this.buff,stats,now);
    if(stats.healPct>0)g.combatStats.hp=Math.min(g.combatStats.maxHp,g.combatStats.hp+Math.round(g.combatStats.maxHp*stats.healPct/100));
    g.auto=false;g.bike.setTransportMode('foot');this.fx.punch(p,p.heading,stats.range);return true;
  }
  training() {
    if (!this.trainingEnabled || !this.available()) return;
    const g = this.game;
    if (g.online) {
      g.online.client.send({ type: "combat", action: "training" });
      return;
    }
    const p = g.bike.position, h = g.bike.motion.heading;
    const point = sweepMove(p, { x: p.x + Math.sin(h) * 1.25, z: p.z + Math.cos(h) * 1.25 }, (x, z, y) => this.canStand(x, z, y));
    if (Math.hypot(point.x - p.x, point.z - p.z) < 1) return;
    this.setDummy({ ...point, hp: g.combatStats.maxHp, maxHp: g.combatStats.maxHp });
  }
  setDummy(dummy) {
    this.dummy = dummy;
    if (!dummy) {
      this.dummyMesh?.removeFromParent();
      return;
    }
    if (!this.dummyMesh) {
      const root = new THREE.Group();
      root.name = "combat-training-dummy";
      const wood = new THREE.MeshStandardMaterial({ color: "#a27744" }), straw = new THREE.MeshStandardMaterial({ color: "#d8bc7a" });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.65, 12), straw);
      body.position.y = 0.85;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8), straw);
      head.position.y = 1.38;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8), wood);
      post.position.y = 0.65;
      root.add(body, head, post);
      this.dummyMesh = root;
    }
    this.game.scene.add(this.dummyMesh);
    this.dummyMesh.position.set(dummy.x, dummy.y, dummy.z);
    if (dummy.replyAt) this.fx.show("Bia t\u1EADp ph\u1EA3n \u0111\xF2n\u2026", dummy, "#ffc56b");
  }
  step(dt) {
    const g = this.game, now = Date.now(), shift = g.input.sprint && g.input.keys.has("shift");
    if (g.input.combat?.consumeAttack()) this.request("attack");
    if (shift && !this.previousShift) this.request("dodge");
    this.previousShift = shift;
    if (!this.available()) {
      this.state.action = null;
      g.bike.combatPose = g.combatStats?.isKoActive() ? { kind: "ko", progress: 0 } : null;
      return false;
    }
    const a = this.state.action;
    if (a?.kind === "dodge" && !g.online && this.lastKind !== "dodge") this.fx.show("N\xC9", g.bike.position, "#9fe9ef");
    this.lastKind = a?.kind;
    this.state.tick(now, g.bike.position, (action) => {
      const d = this.dummy;
      const skill=action.skillStats;
      if (!d || g.online || !inStrikeCone({ ...g.bike.position, heading: action.heading }, d,skill?.range||meleeReach(g.bike.avatarId,action.combo),skill?(skill.arc||90)*Math.PI/180:COMBAT.arc)) return;
      const end = sweepMove(g.bike.position, d, (x, z, y) => this.canStand(x, z, y));
      if (Math.hypot(end.x - d.x, end.z - d.z) > 0.15) return;
      const hit = calculateCombatDamage({ attackerStats: effectiveCombatStats(g.combatStats.stats,this.buff,now), defenderStats: { def: (d.def||0)*(1-(skill?.armorPiercePct||0)/100) }, rawMultiplier: skill?.damageMultiplier||(action.combo === 3 ? 1.2 : 1),isSkill:Boolean(skill) });
      d.hp = Math.max(0, d.hp - hit.damage);
      d.replyAt ||= now + COMBAT.trainingReplyMs;
      g.combatStats.lastCombatAt = now;
      this.fx.impact(strikeContact(g.bike.position,d),hit.isCrit);
      g.skills?._addLocalRage?.(8,now);
      this.fx.show(`${hit.isCrit ? "CH\xCD M\u1EA0NG! " : ""}-${hit.damage}`, d);
      this.fx.show("Bia t\u1EADp ph\u1EA3n \u0111\xF2n\u2026", d, "#ffc56b");
    });
    if (a?.kind === "dodge") g.bike.position.y = g.world.groundAt(g.bike.position.x, g.bike.position.z, g.bike.position.y);
    if (!g.online && this.dummy?.replyAt && now >= this.dummy.replyAt) {
      this.dummy.replyAt = 0;
      if (Math.hypot(g.bike.position.x - this.dummy.x, g.bike.position.z - this.dummy.z) < 4) {
        if (now < this.state.invulnerableUntil) this.fx.show("N\xC9!", g.bike.position, "#9fe9ef");
        else {
          const hit = g.combatStats.applyDamage({ rawDamage: g.combatStats.maxHp * 0.06, allowCrit: false });
          if (hit) {
            g.bike.combatHitUntil = now + COMBAT.hitMs;
            this.state.action = null;
            this.state.comboUntil = 0;
            const p = g.bike.position, h = g.bike.motion.heading, end = sweepMove(p, { x: p.x - Math.sin(h) * 0.18, z: p.z - Math.cos(h) * 0.18 }, (x, z, y) => this.canStand(x, z, y));
            p.x = end.x;
            p.z = end.z;
            this.fx.show(`-${hit.damage}`, g.bike.position, "#ffb5a0");
          }
        }
      }
      if (this.dummy.hp <= 0) this.dummy.hp = this.dummy.maxHp;
    }
    g.bike.combatPose = now < (g.bike.combatHitUntil || 0) ? { kind: "hit", progress: 1 - (g.bike.combatHitUntil - now) / COMBAT.hitMs } : combatPose(this.state.action, now);
    if (this.state.action) {
      g.bike.motion.speed = 0;
      g.bike.update(dt, 0, 0, false, { poseOnly: true, stance: "idle" });
      return true;
    }
    return false;
  }
  update(dt) {
    this.fx.update(dt, this.game.bike.position);
    if (this.state.action?.kind === "dodge" && Date.now() > (this.trailAt || 0)) {
      this.trailAt = Date.now() + 70;
      this.fx.show("", this.game.bike.position, "#8dcfcb");
    }
    for (const id of ["touch-attack", "touch-dodge"]) {
      const b = document.getElementById(id);
      if (b) b.hidden = !this.available();
    }
  }
}
export {
  CombatController
};
