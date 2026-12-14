import { meleeReach, sweepMove } from '../combat/rules.js';
import { wrapAngle } from '../vehicle/BicycleMotion.js';

export const AUTO_COMBAT = Object.freeze({
  searchRadius: 90,
  roamRadius: 360,
  leashRadius: 420,
  scanMs: 300,
  requestMs: 450,
  repathMs: 900,
});
const FEELER_OFFSETS = [0.38, -0.38, 0.76, -0.76, 1.15, -1.15, 1.55, -1.55];
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const stopped = () => ({ throttle: 0, steer: 0, brake: true, sprint: false });

// Uses the same movement, attack and skill APIs as manual play. No damage is
// applied here: online combat remains authoritative on the server.
// Auto-combat stays enabled until explicitly toggled off by the player; dodge
// and jump are disabled while auto-combat is active.
export class AutoCombatController {
  constructor(game) {
    this.game = game;
    this.enabled = false;
    this.targetId = null;
    this.nextScanAt = 0;
    this.nextRequestAt = 0;
    this.progressTarget = null;
    this.progressPosition = null;
    this.progressAt = 0;
    this.blockedUntil = new Map();
    this.waypoints = [];
    this.waypointIndex = 0;
    this.lastPlanAt = 0;
    this.lastPlanTargetPos = null;
    this._detourTriedForTarget = false;
    this._avoidBiasSign = 1;
  }

  bindButton(button) {
    this.button = button;
    this.syncButton();
  }

  syncButton() {
    if (!this.button) return;
    const pressed = Boolean(this.enabled);
    const stateText = pressed ? 'BẬT' : 'TẮT';
    const badgeText = pressed ? 'ON' : 'OFF';
    this.button.setAttribute('aria-pressed', String(pressed));
    this.button.dataset.state = pressed ? 'on' : 'off';
    this.button.setAttribute('aria-label', `Tự đánh [I]: ${stateText}`);
    this.button.title = pressed
      ? `Tự đánh [I]: BẬT — Tự động tìm quái phạm vi rộng (tới ${AUTO_COMBAT.roamRadius} m), vòng tránh vật cản, đánh thường và dùng kỹ năng. Chỉ tắt khi bấm nút Off hoặc phím [I].`
      : 'Tự đánh [I]: TẮT — Bấm để bật tự động tìm và đánh quái (không dùng né và nhảy khi đang bật).';
    this.button.innerHTML = `<span class="auto-combat-icon" aria-hidden="true">⚔</span><span class="auto-combat-badge">${badgeText}</span><span class="auto-combat-label">Tự đánh [I]: ${stateText}</span>`;
  }

  _resetRoute() {
    this.waypoints = [];
    this.waypointIndex = 0;
    this.lastPlanAt = 0;
    this.lastPlanTargetPos = null;
    this._detourTriedForTarget = false;
  }

  setEnabled(value) {
    const g = this.game;
    const nextEnabled = Boolean(value);
    if (nextEnabled) {
      this.enabled = Boolean(
        g.bike.transportMode === 'foot' &&
        !g.pvp?.isInDuel?.() &&
        g.combat.available(),
      );
    } else {
      this.enabled = false;
    }
    this.targetId = null;
    this.nextScanAt = 0;
    this.nextRequestAt = 0;
    this.blockedUntil.clear();
    this.progressTarget = null;
    this.progressPosition = null;
    this.progressAt = 0;
    this._avoidBiasSign = 1;
    this._resetRoute();
    this.anchor = { ...g.bike.position };
    this.regionId = g.world?.region?.id;
    this.avatarId = g.bike.avatarId;
    if (this.enabled) g.auto = false;
    // Cancel inertia from an automatic approach immediately on toggle-off.
    g.bike.motion.speed = 0;
    this.syncButton();
    g.syncMode?.();
    if (typeof document !== 'undefined') {
      const dodgeBtn = document.getElementById('touch-dodge');
      if (dodgeBtn) {
        dodgeBtn.hidden = !g.combat?.available?.() || this.enabled;
      }
    }
    return this.enabled;
  }

  toggle() { return this.setEnabled(!this.enabled); }

  manualMovement() {
    const i = this.game.input;
    return Boolean(i.touchVector?.active || i.throttle || i.steer || i.brake);
  }

  monsters() {
    const out = (this._mobsCache ??= []);
    out.length = 0;
    const entries = this.game.monsters?.entries;
    if (!entries) return out;
    for (const entry of entries.values()) {
      if (entry?.data) out.push(entry.data);
    }
    return out;
  }

  eligible(mob, now, maxRadius = AUTO_COMBAT.roamRadius) {
    const p = this.game.bike.position;
    return mob.alive && mob.hp > 0 && Number.isFinite(mob.x) && Number.isFinite(mob.z)
      && Math.abs((mob.y ?? p.y) - p.y) < 1.35
      && distance(p, mob) <= maxRadius
      && (!this.anchor || distance(this.anchor, mob) <= AUTO_COMBAT.leashRadius)
      && now >= (this.blockedUntil.get(mob.id) || 0);
  }

  _canStandPoint(x, z, refY = null) {
    const g = this.game;
    const y = Number.isFinite(refY) ? refY : g.bike.position.y;
    return Boolean(g.combat.canStand(x, z, y));
  }

  pathClear(mob) {
    const g = this.game, p = g.bike.position;
    const end = sweepMove(p, mob, (x, z, y) => g.combat.canStand(x, z, y));
    return distance(end, mob) < 0.25;
  }

  _hasDirectLine(ax, az, bx, bz, refY = null, stepLen = 0.9) {
    const d = Math.hypot(bx - ax, bz - az);
    if (d <= 0.35) return true;
    const steps = Math.max(1, Math.ceil(d / stepLen));
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      const x = ax + (bx - ax) * u;
      const z = az + (bz - az) * u;
      if (!this._canStandPoint(x, z, refY)) return false;
    }
    return true;
  }

  _hasCombatLOS(target) {
    const g = this.game, p = g.bike.position;
    const end = sweepMove(p, target, (x, z, y) => g.combat.canStand(x, z, y));
    const tol = Math.max(0.25, Math.min(0.65, target.radius || 0.35));
    return distance(end, target) <= tol;
  }

  _findLocalBypassRoute(p, mob) {
    const refY = mob.y ?? p.y;
    if (!this._canStandPoint(mob.x, mob.z, refY)) return null;
    const baseHeading = Math.atan2(mob.x - p.x, mob.z - p.z);
    const totalDist = distance(p, mob);
    const angles = [0.55, -0.55, 1.05, -1.05, 1.55, -1.55];
    const dists = [3.5, 6.5];
    for (const r of dists) {
      for (const off of angles) {
        const h = wrapAngle(baseHeading + off);
        const wp = { x: p.x + Math.sin(h) * r, z: p.z + Math.cos(h) * r, y: p.y };
        if (!this._canStandPoint(wp.x, wp.z, p.y)) continue;
        const firstEnd = sweepMove(p, wp, (x, z, y) => this.game.combat.canStand(x, z, y));
        if (distance(firstEnd, wp) >= 0.25) continue;
        const secondEnd = sweepMove(wp, mob, (x, z, y) => this.game.combat.canStand(x, z, y));
        if (distance(secondEnd, mob) < 0.25 || distance(wp, mob) < totalDist - 0.5) {
          return [{ x: wp.x, z: wp.z }, { x: mob.x, z: mob.z }];
        }
      }
    }
    return null;
  }

  _planRouteTo(mob, options = null) {
    const g = this.game, p = g.bike.position;
    const dist = distance(p, mob);
    if (!options?.forceDetour) {
      if (dist <= 10) {
        if (this.pathClear(mob)) return [];
      } else if (this._hasDirectLine(p.x, p.z, mob.x, mob.z, p.y, 0.85)) {
        return [];
      }
    }

    if (typeof g.autoNavigate?.computeWaypoints === 'function') {
      const wps = g.autoNavigate.computeWaypoints(p.x, p.z, mob.x, mob.z, options);
      if (!Array.isArray(wps) || wps.length === 0) return null;
      const last = wps[wps.length - 1];
      const reachLimit = Math.max(4.5, meleeReach(g.bike.avatarId) + 0.5);
      if (distance(last, mob) > reachLimit) return null;
      if (!this._canStandPoint(last.x, last.z, mob.y ?? p.y)) return null;
      // Reject unwalkable raw single-waypoint fallback returned when no grid exists.
      if (wps.length === 1 && !this._hasDirectLine(p.x, p.z, wps[0].x, wps[0].z, p.y, 0.75)) {
        return null;
      }
      if (!this._canStandPoint(wps[0].x, wps[0].z, p.y)) return null;
      return wps;
    }

    return this._findLocalBypassRoute(p, mob);
  }

  _scoreTarget(mob, p, playerLevel) {
    const d = distance(p, mob);
    let score = d;
    if (d < 18 && mob.maxHp > 0 && mob.hp < mob.maxHp) {
      score -= Math.min(6, (1 - mob.hp / mob.maxHp) * 8);
    }
    if (Number.isFinite(playerLevel) && mob.isBoss && Number.isFinite(mob.level) && mob.level > playerLevel + 15 && d > 14) {
      score += 260;
    }
    return score;
  }

  _findBestTarget(mobs, now) {
    const g = this.game, p = g.bike.position;
    const playerLevel = g.combatStats?.level;
    const near = [];
    const far = [];
    for (let i = 0; i < mobs.length; i++) {
      const m = mobs[i];
      if (!this.eligible(m, now, AUTO_COMBAT.roamRadius)) continue;
      if (distance(p, m) <= AUTO_COMBAT.searchRadius) near.push(m);
      else far.push(m);
    }

    const sortByScore = (list) => list.sort((a, b) => this._scoreTarget(a, p, playerLevel) - this._scoreTarget(b, p, playerLevel));
    sortByScore(near);
    sortByScore(far);

    for (const pool of [near, far]) {
      const limit = Math.min(pool.length, 12);
      for (let i = 0; i < limit; i++) {
        const mob = pool[i];
        const route = this._planRouteTo(mob);
        if (route !== null) {
          return { target: mob, route };
        }
      }
    }
    return null;
  }

  _probeRayClearance(px, pz, heading, maxDist, refY) {
    const steps = 5;
    const stepLen = maxDist / steps;
    let clearDist = 0;
    for (let i = 1; i <= steps; i++) {
      const d = i * stepLen;
      const cx = px + Math.sin(heading) * d;
      const cz = pz + Math.cos(heading) * d;
      if (!this._canStandPoint(cx, cz, refY)) break;
      clearDist = d;
    }
    return clearDist;
  }

  _pickSteerHeading(p, desiredHeading, moveTargetDist) {
    const probeDist = Math.max(1.4, Math.min(3.2, moveTargetDist));
    const directClear = this._probeRayClearance(p.x, p.z, desiredHeading, probeDist, p.y);
    if (directClear >= probeDist - 0.15) {
      return desiredHeading;
    }

    let bestHeading = desiredHeading;
    let bestScore = -Infinity;
    let chosenSide = 0;
    for (let i = 0; i < FEELER_OFFSETS.length; i++) {
      const off = FEELER_OFFSETS[i];
      const candH = wrapAngle(desiredHeading + off);
      const clearDist = this._probeRayClearance(p.x, p.z, candH, 3.6, p.y);
      if (clearDist < 0.75) continue;
      const side = Math.sign(off);
      const biasBonus = side === this._avoidBiasSign ? 0.5 : 0;
      const score = clearDist * 2.1 - Math.abs(off) * 1.25 + biasBonus;
      if (score > bestScore) {
        bestScore = score;
        bestHeading = candH;
        chosenSide = side;
      }
    }
    if (chosenSide !== 0) this._avoidBiasSign = chosenSide;
    return bestHeading;
  }

  _moveInputToward(moveTarget, distToMob) {
    const g = this.game, p = g.bike.position;
    const curHeading = g.bike.motion.heading || 0;
    const desiredHeading = Math.atan2(moveTarget.x - p.x, moveTarget.z - p.z);
    const moveDist = distance(p, moveTarget);
    const steerHeading = this._pickSteerHeading(p, desiredHeading, moveDist);
    const delta = wrapAngle(steerHeading - curHeading);
    const absDelta = Math.abs(delta);
    const steer = absDelta < 0.04 ? 0 : Math.max(-1, Math.min(1, delta / 0.42));
    const throttle = absDelta > 1.5 ? 0.45 : absDelta > 0.85 ? 0.75 : 0.95;
    const sprint = distToMob > 6.5 && absDelta < 0.75;
    return { throttle, steer, brake: false, sprint };
  }

  step(dt, now = Date.now()) {
    if (!this.enabled) return null;
    const g = this.game, p = g.bike.position;
    if (g.world?.region?.id !== this.regionId || g.bike.avatarId !== this.avatarId) {
      this.regionId = g.world?.region?.id;
      this.avatarId = g.bike.avatarId;
      this.anchor = { ...p };
      this.targetId = null;
      this.progressTarget = null;
      this._resetRoute();
      this.blockedUntil.clear();
    }
    if (g.sessionActive === false || g.isLoadingRegion || g.bike.transportMode !== 'foot'
      || [g.riverActivities, g.cafeLounge, g.snackStalls, g.youthRides, g.binoculars].some(a => a?.isActive?.())) {
      this.anchor = { ...p };
      this.targetId = null;
      this._resetRoute();
      return null;
    }
    if (this.manualMovement()) {
      this.anchor = { ...p };
      this.targetId = null;
      this.progressTarget = null;
      this._resetRoute();
      return null;
    }
    if (g.combatStats?.isKoActive?.() || !g.combat.available() || (g.bike.motion.jumpHeight || 0) > 0.03) {
      return stopped();
    }
    if (distance(p, this.anchor) > AUTO_COMBAT.leashRadius) {
      this.targetId = null;
      this._resetRoute();
      return stopped();
    }

    const mobs = this.monsters();
    let target = mobs.find(m => m.id === this.targetId && this.eligible(m, now, AUTO_COMBAT.roamRadius));
    if (!target && this.targetId) {
      this.anchor = { ...p };
      this.targetId = null;
      this._resetRoute();
      this.nextScanAt = 0;
    }

    if (now >= this.nextScanAt) {
      for (const [id, until] of this.blockedUntil) if (now >= until) this.blockedUntil.delete(id);

      const curDist = target ? distance(p, target) : Infinity;
      if (!target) {
        this.nextScanAt = now + AUTO_COMBAT.scanMs;
        const best = this._findBestTarget(mobs, now);
        if (best) {
          target = best.target;
          this.targetId = target.id;
          this.waypoints = best.route;
          this.waypointIndex = 0;
          this.lastPlanAt = now;
          this.lastPlanTargetPos = { x: target.x, z: target.z };
          this._detourTriedForTarget = false;
          this.anchor = { ...p };
        } else {
          this.targetId = null;
          this._resetRoute();
        }
      } else if (curDist > 12) {
        this.nextScanAt = now + AUTO_COMBAT.repathMs;
        const best = this._findBestTarget(mobs, now);
        if (best && best.target.id !== target.id) {
          const bestDist = distance(p, best.target);
          if (bestDist <= 18 && bestDist < curDist - 12) {
            target = best.target;
            this.targetId = target.id;
            this.waypoints = best.route;
            this.waypointIndex = 0;
            this.lastPlanAt = now;
            this.lastPlanTargetPos = { x: target.x, z: target.z };
            this._detourTriedForTarget = false;
          }
        }
      } else {
        this.nextScanAt = now + AUTO_COMBAT.repathMs;
      }
    }

    if (!target) return stopped();
    if (g.combat.state.action || now < this.nextRequestAt) {
      this.progressAt = now;
      return stopped();
    }

    const targetDist = distance(p, target);
    const gap = targetDist - Math.max(0, Math.min(1.6, target.radius || 0.35));
    const basicReach = meleeReach(g.bike.avatarId);
    const readySkill = g.skills?.getAutoCombatSkills?.().find(s => gap <= (s.stats.range || basicReach) - 0.15);
    const inAttackRange = Boolean(readySkill) || gap <= basicReach - 0.25;
    const hasLOS = inAttackRange && this._hasCombatLOS(target);

    if (hasLOS) {
      this.progressAt = now;
      const heading = Math.atan2(target.x - p.x, target.z - p.z);
      g.bike.motion.heading = heading;
      g.bike.rotation.y = heading;
      if (readySkill && g.skills.useSkill(readySkill.slotKey)) {
        this.nextRequestAt = now + AUTO_COMBAT.requestMs;
        return stopped();
      }
      if (gap <= basicReach - 0.25) {
        if (now >= g.combat.state.attackReadyAt && g.combat.request('attack')) {
          this.nextRequestAt = now + AUTO_COMBAT.requestMs;
        }
        return stopped();
      }
    }

    // Update or clear waypoints while navigating toward target.
    if (
      this.waypoints.length > 0 &&
      targetDist <= 45 &&
      now - (this._lastPathClearAt || 0) >= 180
    ) {
      this._lastPathClearAt = now;
      if (this.pathClear(target)) {
        this.waypoints = [];
        this.waypointIndex = 0;
      }
    }
    if (this.waypoints.length > 0 || now - this.lastPlanAt >= AUTO_COMBAT.repathMs) {
      if (now - this.lastPlanAt >= AUTO_COMBAT.repathMs) {
        const targetMoved = !this.lastPlanTargetPos || distance(target, this.lastPlanTargetPos) > 4.5;
        const lineBlocked = !this.waypoints.length && targetDist > 4 && !this._hasDirectLine(p.x, p.z, target.x, target.z, p.y, 1.1);
        if (targetMoved || lineBlocked) {
          const nextRoute = this._planRouteTo(target);
          if (nextRoute === null) {
            this.blockedUntil.set(target.id, now + 4000);
            this.targetId = null;
            this._resetRoute();
            return stopped();
          }
          this.waypoints = nextRoute;
          this.waypointIndex = 0;
          this.lastPlanAt = now;
          this.lastPlanTargetPos = { x: target.x, z: target.z };
        }
      }
    }

    while (this.waypointIndex < this.waypoints.length - 1 && distance(p, this.waypoints[this.waypointIndex]) <= 1.8) {
      this.waypointIndex++;
    }
    const moveTarget = this.waypoints.length ? (this.waypoints[this.waypointIndex] || target) : target;

    // Normal GamePresenter physics performs actual movement and collision checks.
    // Re-route once on stall, then drop unreachable targets rather than pushing into a wall indefinitely.
    if (this.progressTarget !== target.id || distance(p, this.progressPosition || p) > 0.5) {
      this.progressTarget = target.id;
      this.progressPosition = { ...p };
      this.progressAt = now;
    } else if (now - this.progressAt > 1800) {
      if (!this._detourTriedForTarget && typeof g.autoNavigate?.computeWaypoints === 'function') {
        this._detourTriedForTarget = true;
        const detour = this._planRouteTo(target, { forceDetour: true });
        if (detour && detour.length > 0) {
          this.waypoints = detour;
          this.waypointIndex = 0;
          this.lastPlanAt = now;
          this.progressAt = now;
          return this._moveInputToward(this.waypoints[0], targetDist);
        }
      }
      this.blockedUntil.set(target.id, now + 5000);
      this.targetId = null;
      this._resetRoute();
      return stopped();
    }

    return this._moveInputToward(moveTarget, targetDist);
  }

  dispose() {
    this.setEnabled(false);
    this.button = null;
  }
}

