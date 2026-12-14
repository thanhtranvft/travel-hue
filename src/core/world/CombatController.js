import * as THREE from "three";
import {
  CombatState,
  combatPose,
  footStance,
  inStrikeCone,
  sweepMove,
  COMBAT,
  meleeReach,
  resolveRangedAimTarget,
  strikeContact,
} from "../combat/rules.js";
import { effectiveCombatStats, mergeCombatBuff } from "../progression/combatSkills.js";
import { calculateCombatDamage } from "../progression/statsCatalog.js";
import { CombatFx } from "./CombatFx.js";
import { bindMultiTouchAction } from "../input/TouchControls.js";
import { proximityGain, sourcePan } from "../audio/spatial.js";

const BLOCKING_MODAL_IDS = [
  "capture-modal",
  "skill-panel-modal",
  "stats-panel-modal",
  "inventory-shop-modal",
  "boss-directory-modal",
  "game-settings-modal",
  "session-entry",
];

function equippedWeaponId(game) {
  return (
    game?.inventoryShop?.getEquippedGear?.()?.weapon ||
    game?.bike?.getEquippedGear?.()?.weapon ||
    game?.bike?.rig?.equippedGear?.weapon ||
    null
  );
}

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
    this.bufferedAttackUntil = 0;
    this.fx = new CombatFx(game.scene);
    this._modalEls = new Map();
    this._modalMissAt = new Map();
    this._touchBtns = new Map();
    this.trainingEnabled = Boolean(
      import.meta.env?.DEV &&
        new URLSearchParams(location.search).get("combatTraining") === "1",
    );
    if (typeof document !== "undefined") {
      for (const [id, kind] of [
        ["touch-attack", "attack"],
        ["touch-dodge", "dodge"],
      ]) {
        const button = document.getElementById?.(id) || null;
        if (button) {
          this._touchBtns.set(id, button);
          bindMultiTouchAction(button, () => this.request(kind));
        }
      }
    }
    if (this.trainingEnabled) {
      this.trainingButton = document.createElement("button");
      this.trainingButton.className = "combat-training-button";
      this.trainingButton.textContent = "Bia tập (T)";
      this.trainingButton.addEventListener("click", () => this.training());
      document.getElementById("app").append(this.trainingButton);
      addEventListener("keydown", (e) => {
        if (
          e.code === "KeyT" &&
          !e.repeat &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.altKey &&
          this.available()
        ) {
          this.training();
        }
      });
    }
    if (typeof addEventListener === "function") {
      addEventListener("blur", () => this.reset());
    }
  }

  _isTextInputFocused() {
    if (typeof document === "undefined") return false;
    const active = document.activeElement;
    if (!active) return false;
    const tag = active.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return true;
    return Boolean(
      active.isContentEditable ||
        active.closest?.('input,select,textarea,[contenteditable="true"]'),
    );
  }

  _hasBlockingModalOpen() {
    if (typeof document === "undefined") return false;
    const now = Date.now();
    for (let i = 0; i < BLOCKING_MODAL_IDS.length; i++) {
      const id = BLOCKING_MODAL_IDS[i];
      let el = this._modalEls.get(id);
      if (!el || el.isConnected === false) {
        if (el && el.isConnected === false) this._modalEls.delete(id);
        const missAt = this._modalMissAt.get(id) || 0;
        if (now - missAt < 500) continue;
        el = document.getElementById?.(id) || null;
        if (el) {
          this._modalEls.set(id, el);
          this._modalMissAt.delete(id);
        } else {
          this._modalMissAt.set(id, now);
        }
      }
      if (el && !el.hidden) return true;
    }
    return false;
  }

  available(allowWhileStunned = false) {
    const g = this.game;
    return (
      g.sessionActive !== false &&
      !g.isLoadingRegion &&
      !g.onlinePending &&
      !g.contextLost &&
      (!g.online || (g.online.canMove && g.online.combatReady)) &&
      (allowWhileStunned || !g.stun) &&
      !g.combatStats?.isKoActive() &&
      !g.pvp?.isCountdownActive?.() &&
      !g.pvp?.isModalOpen?.() &&
      footStance(g.bike.stance) &&
      ![g.riverActivities, g.cafeLounge, g.snackStalls, g.youthRides, g.binoculars].some((a) =>
        a?.isActive?.(),
      ) &&
      !this._isTextInputFocused() &&
      !this._hasBlockingModalOpen()
    );
  }

  reset() {
    this.state.cancel();
    this.bufferedAttackUntil = 0;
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
    const g = this.game;
    const i = g.input;
    const h = g.bike.motion.heading;
    if (i.touchVector.active) {
      return (
        (Number.isFinite(g.cameraYaw) ? g.cameraYaw : h) +
        (i.drag.yaw || 0) -
        i.touchVector.angle
      );
    }
    const x =
      Number(i.keys.has("a") || i.keys.has("arrowleft")) -
      Number(i.keys.has("d") || i.keys.has("arrowright"));
    const z =
      Number(i.keys.has("w") || i.keys.has("arrowup")) -
      Number(i.keys.has("s") || i.keys.has("arrowdown"));
    return x || z ? h + Math.atan2(x, z) : h;
  }

  _resolveAttackTarget(origin, heading, range, arcRad = COMBAT.arc) {
    const g = this.game;
    const targets = [];
    const pvpOpp = g.pvp?.getOpponentTarget?.();
    if (pvpOpp && (pvpOpp.hp || 0) > 0) {
      targets.push(pvpOpp);
    }
    if (g.monsters?.entries) {
      for (const entry of g.monsters.entries.values()) {
        const mob = entry?.data || entry?.mob;
        if (mob && mob.alive !== false && (mob.hp || 0) > 0) {
          targets.push(mob);
        }
      }
    }
    if (this.dummy && (this.dummy.hp || 0) > 0) {
      targets.push(this.dummy);
    }
    return resolveRangedAimTarget(
      origin,
      heading,
      targets,
      range,
      arcRad,
      (x, z, y) => this.canStand(x, z, y),
    );
  }

  request(kind) {
    if (kind === "dodge" && this.game.autoCombat?.enabled) {
      return false;
    }
    if (!this.available() || this.game.bike.motion.jumpHeight > 0.03) {
      return false;
    }
    const now = Date.now();
    if (
      (kind === "attack" && now < this.state.attackReadyAt) ||
      (kind === "dodge" && now < this.state.dodgeReadyAt) ||
      (this.state.action &&
        now < this.state.action.endsAt &&
        (kind === "attack" || this.state.action.kind === "dodge"))
    ) {
      if (kind === "attack") {
        const waitMs = Math.max(
          this.state.attackReadyAt - now,
          this.state.action ? this.state.action.endsAt - now : 0,
        );
        if (waitMs > 0 && waitMs <= 280) {
          this.bufferedAttackUntil = Math.max(this.bufferedAttackUntil, now + 280);
        }
      }
      return false;
    }

    const g = this.game;
    const seq = ++this.seq;
    this.bufferedAttackUntil = 0;
    g.auto = false;
    g.autoNavigate?.stop?.("combat");
    const direction = this.direction();

    if (kind === "attack" && g.input.touchVector?.active && Number.isFinite(direction)) {
      g.bike.motion.heading = direction;
      g.bike.rotation.y = direction;
    }

    const isRangedAvatar = ["scholar", "ao-dai-woman"].includes(g.bike.avatarId);
    const nextCombo =
      this.state.combo && now < this.state.comboUntil ? (this.state.combo % 3) + 1 : 1;
    const basicRange = meleeReach(g.bike.avatarId, nextCombo);
    const rangedAim =
      kind === "attack" && isRangedAvatar
        ? this._resolveAttackTarget(g.bike.position, direction, basicRange, COMBAT.arc)
        : null;
    const attackDirection =
      rangedAim?.target && Number.isFinite(rangedAim.heading) ? rangedAim.heading : direction;
    if (rangedAim?.target) {
      g.bike.motion.heading = attackDirection;
      g.bike.rotation.y = attackDirection;
    }
    const attackTargetPoint = rangedAim?.targetPoint || null;

    if (g.online) {
      const p = g.bike.position;
      const localEnd = sweepMove(
        p,
        {
          x: p.x + Math.sin(attackDirection) * COMBAT.dodgeDistance,
          z: p.z + Math.cos(attackDirection) * COMBAT.dodgeDistance,
        },
        (x, z, y) => this.canStand(x, z, y),
      );
      const distanceCap = Math.hypot(localEnd.x - p.x, localEnd.z - p.z);
      g.online.client.send({
        type: "combat",
        action: kind,
        seq,
        direction: attackDirection,
        distanceCap,
        ...(attackTargetPoint ? { targetPoint: attackTargetPoint } : {}),
      });
      return true;
    }

    const p = { ...g.bike.position, heading: attackDirection };
    const a = this.state.request(
      kind,
      seq,
      now,
      g.combatStats.stats,
      p,
      (x, z, y) => this.canStand(x, z, y),
      attackDirection,
    );
    if (!a) return false;
    if (kind === "attack") {
      if (isRangedAvatar) a.rangedCast = true;
      if (attackTargetPoint) a.targetPoint = attackTargetPoint;
      this.fx.punch(p, a.heading, meleeReach(g.bike.avatarId, a.combo), {
        combo: a.combo,
        avatarId: g.bike.avatarId,
        weaponId: equippedWeaponId(g),
        rangedCast: isRangedAvatar,
        targetPoint: attackTargetPoint,
      });
      g.audio?.playMeleeSwing?.(a.combo, g.bike.avatarId);
    }
    const modeChanged = g.bike.transportMode !== "foot";
    g.bike.setTransportMode("foot");
    g.bike.motion.resetJump();
    if (modeChanged) g.syncMode?.();
    return true;
  }

  receive(message) {
    const g = this.game;
    if (message.type === "combat_action") {
      if (message.action.kind === "attack" && message.action.origin) {
        const combo = message.action.combo || 1;
        const avatarId = message.avatarId || g.bike.avatarId;
        const actorWeaponId =
          message.weaponId ||
          message.action.weaponId ||
          (message.playerId === g.online?.client?.id
            ? equippedWeaponId(g)
            : g.online?.avatars?.entries?.get(message.playerId)?.bike?.getEquippedGear?.()?.weapon || null);
        this.fx.punch(
          message.action.origin,
          message.action.heading,
          message.action.range || message.action.skillStats?.range || meleeReach(avatarId, combo),
          {
            combo,
            avatarId,
            weaponId: actorWeaponId,
            isSkill: Boolean(message.action.skillId || message.action.isSkill),
            skillId: message.action.skillId,
            arc: message.action.arc ?? message.action.skillStats?.arc,
            fxType: message.action.fxType,
            animStyle: message.action.animStyle ?? message.action.skillStats?.animStyle,
            martialStyle: message.action.martialStyle ?? message.action.skillStats?.martialStyle,
            skillTier: message.action.skillTier ?? message.action.skillStats?.skillTier,
            rangedCast: Boolean(message.action.rangedCast ?? message.action.skillStats?.rangedCast),
            selfAura: Boolean(message.action.selfAura ?? message.action.skillStats?.selfAura),
            targetPoint: message.action.targetPoint || null,
          },
        );
        if (!message.action.skillId) {
          if (message.playerId === g.online?.client.id) {
            g.audio?.playMeleeSwing?.(combo, avatarId);
          } else {
            const p = g.bike?.position;
            const o = message.action.origin;
            if (p && o) {
              const dist = Math.hypot(o.x - p.x, o.z - p.z);
              if (dist <= 36) {
                const heading = g.cameraYaw ?? g.bike.motion?.heading ?? 0;
                const gainScale = proximityGain(dist, 36) * 0.85;
                const pan = sourcePan(o.x - p.x, o.z - p.z, heading);
                if (gainScale > 0.03) {
                  g.audio?.playMeleeSwing?.(combo, avatarId, { pan, gainScale });
                }
              }
            }
          }
        }
      }
      if (message.playerId === g.online?.client.id) {
        const a = message.action;
        const offset = Date.now() - message.time;
        this.state.action = {
          ...a,
          startedAt: a.startedAt + offset,
          endsAt: a.endsAt + offset,
          hitAt: a.hitAt + offset,
          hitDone: true,
        };
        if (a.kind === "attack") this.state.attackReadyAt = a.readyAt + offset;
        else this.state.dodgeReadyAt = a.readyAt + offset;
        const modeChanged = g.bike.transportMode !== "foot";
        g.bike.setTransportMode("foot");
        g.bike.motion.resetJump();
        g.auto = false;
        if (modeChanged) g.syncMode?.();
      }
      if (message.action.kind === "dodge") {
        const p = message.action.from;
        this.fx.show("NÉ", p, "#9fe9ef");
      }
    } else if (message.type === "combat_training") {
      this.setDummy(message.dummy);
      if (message.hit) {
        const combo = message.hit.combo || this.state.action?.combo || 1;
        this.fx.impact(
          message.hit.contact || message.hit,
          message.hit.isCrit,
          combo,
          {
            weaponId: message.hit.weaponId || equippedWeaponId(g),
            isSkill: Boolean(message.hit.isSkill),
          },
        );
        g.audio?.playMeleeHit?.(Boolean(message.hit.isCrit), combo);
        const suffix = message.hit.slowedMs > 0 ? " · Chậm" : "";
        this.fx.show(
          `${message.hit.isCrit ? "CHÍ MẠNG! " : ""}-${message.hit.damage}${suffix}`,
          message.hit,
        );
      }
    } else if (message.type === "combat_contact") {
      if (message.playerId !== g.online?.client.id) {
        const remoteWeaponId =
          message.weaponId ||
          g.online?.avatars?.entries?.get(message.playerId)?.bike?.getEquippedGear?.()?.weapon ||
          null;
        this.fx.impact(message.contact, message.isCrit, message.combo || 1, {
          weaponId: remoteWeaponId,
          isSkill: Boolean(message.isSkill),
        });
      }
    } else if (message.type === "combat_hit") {
      const entry = g.online?.avatars?.entries?.get(message.targetId);
      const self = message.targetId === g.online?.client.id;
      const bike = self ? g.bike : entry?.bike;
      if (bike) {
        bike.combatHitUntil = Date.now() + COMBAT.hitMs;
        const attackerBike =
          message.attackerId === g.online?.client?.id
            ? g.bike
            : g.online?.avatars?.entries?.get(message.attackerId)?.bike;
        this.fx.impact(
          {
            x: bike.position.x,
            y: (bike.position.y || 0) + 0.85,
            z: bike.position.z,
          },
          Boolean(message.isCrit),
          1,
          {
            weaponId: message.weaponId || attackerBike?.getEquippedGear?.()?.weapon || null,
            isSkill: Boolean(message.isSkill),
          },
        );
        const slowLabel = message.slowedMs > 0 ? " · Làm chậm" : "";
        this.fx.show(
          `${message.isCrit ? "CHÍ MẠNG! " : ""}-${message.damage}${slowLabel}`,
          bike.position,
          "#ffb5a0",
        );
        if (
          message.kind !== "traffic" &&
          (self || message.attackerId === g.online?.client.id)
        ) {
          g.audio?.playMeleeHit?.(Boolean(message.isCrit), 1);
        }
      }
      if (self) {
        if (
          message.ko ||
          (Number(message.stunnedUntil) || 0) > Date.now()
        ) {
          this.state.action = null;
          this.state.comboUntil = 0;
          this.bufferedAttackUntil = 0;
        }
        if (
          Number.isFinite(message.x) &&
          Number.isFinite(message.z) &&
          this.canStand(message.x, message.z, g.bike.position.y)
        ) {
          g.bike.position.set(message.x, g.bike.position.y, message.z);
        }
      }
    } else if (message.type === "combat_evade") {
      this.fx.show("NÉ!", message, "#9fe9ef");
    }
  }

  beginSkill(stats, skillId) {
    if (!this.available()) return false;
    const g = this.game;
    const now = Date.now();
    const p = { ...g.bike.position, heading: g.bike.motion.heading };
    const action = this.state.beginSkill(++this.seq, now, p, stats, skillId);
    if (!action) return false;
    this.bufferedAttackUntil = 0;
    this.buff = mergeCombatBuff(this.buff, stats, now);
    if (stats.healPct > 0) {
      g.combatStats.hp = Math.min(
        g.combatStats.maxHp,
        g.combatStats.hp + Math.round((g.combatStats.maxHp * stats.healPct) / 100),
      );
    }
    g.auto = false;
    const modeChanged = g.bike.transportMode !== "foot";
    g.bike.setTransportMode("foot");
    if (modeChanged) g.syncMode?.();
    this.fx.punch(p, p.heading, stats.range, {
      combo: 3,
      avatarId: g.bike.avatarId,
      weaponId: equippedWeaponId(g),
      isSkill: true,
      skillId,
      arc: stats.arc,
      fxType: stats.fxType,
      animStyle: stats.animStyle,
      martialStyle: stats.martialStyle,
      skillTier: stats.skillTier,
      rangedCast: Boolean(stats.rangedCast),
      selfAura: Boolean(stats.selfAura),
      targetPoint: stats.targetPoint || null,
    });
    return true;
  }

  training() {
    if (!this.trainingEnabled || !this.available()) return;
    const g = this.game;
    if (g.online) {
      g.online.client.send({ type: "combat", action: "training" });
      return;
    }
    const p = g.bike.position;
    const h = g.bike.motion.heading;
    const point = sweepMove(
      p,
      { x: p.x + Math.sin(h) * 1.25, z: p.z + Math.cos(h) * 1.25 },
      (x, z, y) => this.canStand(x, z, y),
    );
    if (Math.hypot(point.x - p.x, point.z - p.z) < 1) return;
    this.setDummy({
      ...point,
      hp: g.combatStats.maxHp,
      maxHp: g.combatStats.maxHp,
    });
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
      const wood = new THREE.MeshStandardMaterial({ color: "#a27744" });
      const straw = new THREE.MeshStandardMaterial({ color: "#d8bc7a" });
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.65, 12),
        straw,
      );
      body.position.y = 0.85;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.19, 12, 8),
        straw,
      );
      head.position.y = 1.38;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8),
        wood,
      );
      post.position.y = 0.65;
      root.add(body, head, post);
      this.dummyMesh = root;
    }
    this.game.scene.add(this.dummyMesh);
    this.dummyMesh.position.set(dummy.x, dummy.y, dummy.z);
    if (dummy.replyAt) {
      this.fx.show("Bia tập phản đòn…", dummy, "#ffc56b");
    }
  }

  step(dt) {
    const g = this.game;
    const now = Date.now();
    const shift = g.input.sprint && g.input.keys.has("shift");
    if (g.input.combat?.consumeAttack()) {
      this.request("attack");
    } else if (
      this.bufferedAttackUntil > now &&
      now >= this.state.attackReadyAt &&
      (!this.state.action || now >= this.state.action.endsAt)
    ) {
      this.request("attack");
    }
    if (shift && !this.previousShift && !g.autoCombat?.enabled) this.request("dodge");
    this.previousShift = shift;

    if (!this.available()) {
      this.state.action = null;
      this.bufferedAttackUntil = 0;
      g.bike.combatPose = g.combatStats?.isKoActive()
        ? { kind: "ko", progress: 0 }
        : null;
      return false;
    }

    const a = this.state.action;
    if (a?.kind === "dodge" && !g.online && this.lastKind !== "dodge") {
      this.fx.show("NÉ", g.bike.position, "#9fe9ef");
    }
    this.lastKind = a?.kind;

    this.state.tick(now, g.bike.position, (action) => {
      if (g.online) return;
      const skill = action.skillStats;
      const isSkillAction = Boolean(skill || action.skillId || action.isSkill);
      const d = this.dummy;
      let dummyHit = false;
      if (
        d &&
        inStrikeCone(
          { ...g.bike.position, heading: action.heading },
          d,
          skill?.range || meleeReach(g.bike.avatarId, action.combo),
          skill ? ((skill.arc || 90) * Math.PI) / 180 : COMBAT.arc,
        )
      ) {
        const end = sweepMove(g.bike.position, d, (x, z, y) =>
          this.canStand(x, z, y),
        );
        if (Math.hypot(end.x - d.x, end.z - d.z) <= 0.15) {
          dummyHit = true;
          const hit = calculateCombatDamage({
            attackerStats: effectiveCombatStats(
              g.combatStats.stats,
              this.buff,
              now,
            ),
            defenderStats: {
              def: (d.def || 0) * (1 - (skill?.armorPiercePct || 0) / 100),
            },
            rawMultiplier:
              skill?.damageMultiplier || (action.combo === 3 ? 1.2 : 1),
            isSkill: Boolean(skill),
          });
          d.hp = Math.max(0, d.hp - hit.damage);
          if (skill?.knockback > 0) {
            const dx = d.x - g.bike.position.x;
            const dz = d.z - g.bike.position.z;
            const dist = Math.hypot(dx, dz) || 1;
            const moved = sweepMove(
              d,
              {
                x: d.x + (dx / dist) * skill.knockback,
                z: d.z + (dz / dist) * skill.knockback,
              },
              (x, z, y) => this.canStand(x, z, y),
            );
            d.x = moved.x;
            d.z = moved.z;
            this.dummyMesh?.position.set(d.x, d.y, d.z);
          }
          d.replyAt ||= now + COMBAT.trainingReplyMs;
          g.combatStats.lastCombatAt = now;
          this.fx.impact(strikeContact(g.bike.position, d), hit.isCrit, action.combo, {
            weaponId: equippedWeaponId(g),
            isSkill: Boolean(skill),
          });
          g.audio?.playMeleeHit?.(hit.isCrit, action.combo);
          g.skills?._addLocalRage?.(8, now);
          const slowTag = skill?.enemySlowMs > 0 ? " · Chậm" : "";
          this.fx.show(
            `${hit.isCrit ? "CHÍ MẠNG! " : ""}-${hit.damage}${slowTag}`,
            d,
          );
          this.fx.show("Bia tập phản đòn…", d, "#ffc56b");
        }
      }
      if (isSkillAction || !dummyHit) {
        g.monsters?.applyPlayerAttack?.(
          { ...g.bike.position, heading: action.heading },
          action,
          g.combatStats.stats,
          this.buff,
          now,
          (x, z, y) => this.canStand(x, z, y),
        );
      }
    });

    if (this.state.action) {
      const gy = g.world.groundAt(
        g.bike.position.x,
        g.bike.position.z,
        g.bike.position.y,
      );
      if (Number.isFinite(gy)) g.bike.position.y = gy;
    }

    if (!g.online && this.dummy?.replyAt && now >= this.dummy.replyAt) {
      this.dummy.replyAt = 0;
      if (
        Math.hypot(
          g.bike.position.x - this.dummy.x,
          g.bike.position.z - this.dummy.z,
        ) < 4
      ) {
        if (now < this.state.invulnerableUntil) {
          this.fx.show("NÉ!", g.bike.position, "#9fe9ef");
        } else {
          const hit = g.combatStats.applyDamage({
            rawDamage: g.combatStats.maxHp * 0.06,
            allowCrit: false,
          });
          if (hit) {
            g.bike.combatHitUntil = now + COMBAT.hitMs;
            this.state.action = null;
            this.state.comboUntil = 0;
            this.bufferedAttackUntil = 0;
            const p = g.bike.position;
            const h = g.bike.motion.heading;
            const end = sweepMove(
              p,
              { x: p.x - Math.sin(h) * 0.18, z: p.z - Math.cos(h) * 0.18 },
              (x, z, y) => this.canStand(x, z, y),
            );
            p.x = end.x;
            p.z = end.z;
            this.fx.show(`-${hit.damage}`, g.bike.position, "#ffb5a0");
          }
        }
      }
      if (this.dummy.hp <= 0) this.dummy.hp = this.dummy.maxHp;
    }

    g.bike.combatPose =
      now < (g.bike.combatHitUntil || 0)
        ? {
            kind: "hit",
            progress: 1 - (g.bike.combatHitUntil - now) / COMBAT.hitMs,
          }
        : combatPose(this.state.action, now);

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
    const isAvail = this.available();
    const autoEnabled = Boolean(this.game.autoCombat?.enabled);
    for (const id of ["touch-attack", "touch-dodge"]) {
      let b = this._touchBtns.get(id);
      if ((!b || b.isConnected === false) && typeof document !== "undefined") {
        b = document.getElementById?.(id) || null;
        if (b) this._touchBtns.set(id, b);
      }
      if (b) {
        const nextHidden = !isAvail || (id === "touch-dodge" && autoEnabled);
        if (b.hidden !== nextHidden) b.hidden = nextHidden;
      }
    }
  }
}

export { CombatController };
