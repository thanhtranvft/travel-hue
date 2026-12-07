import { meleeReach, sweepMove } from '../combat/rules.js';

export const AUTO_COMBAT = Object.freeze({ searchRadius: 20, leashRadius: 26, scanMs: 300, requestMs: 450 });
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const stopped = () => ({ throttle: 0, steer: 0, brake: true, sprint: false });

// Uses the same movement, attack and skill APIs as manual play. No damage is
// applied here: online combat remains authoritative on the server.
export class AutoCombatController {
  constructor(game) {
    this.game = game;
    this.enabled = false;
    this.targetId = null;
    this.nextScanAt = 0;
    this.nextRequestAt = 0;
    this.progressTarget = null;
    this.progressPosition = null;
    this.blockedUntil = new Map();
    this.onBlur = () => this.setEnabled(false);
    globalThis.addEventListener?.('blur', this.onBlur);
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
    this.button.title = `Tự đánh [I]: ${stateText} — Tìm quái trong 20 m, đánh thường và dùng kỹ năng đang trang bị. Di chuyển để tắt.`;
    this.button.innerHTML = `<span class="auto-combat-icon" aria-hidden="true">⚔</span><span class="auto-combat-badge">${badgeText}</span><span class="auto-combat-label">Tự đánh [I]: ${stateText}</span>`;
  }

  setEnabled(value) {
    const g = this.game;
    this.enabled = Boolean(value && g.bike.transportMode === 'foot' && g.combat.available());
    this.targetId = null;
    this.nextScanAt = 0;
    this.nextRequestAt = 0;
    this.blockedUntil.clear();
    this.progressTarget = null;
    this.progressPosition = null;
    this.anchor = { ...g.bike.position };
    this.regionId = g.world?.region?.id;
    this.avatarId = g.bike.avatarId;
    if (this.enabled) g.auto = false;
    // Cancel inertia from an automatic approach immediately on toggle-off.
    g.bike.motion.speed = 0;
    this.syncButton();
    return this.enabled;
  }

  toggle() { return this.setEnabled(!this.enabled); }

  manualMovement() {
    const i = this.game.input;
    return Boolean(i.touchVector?.active || i.throttle || i.steer || i.brake || i.keys?.has('shift') || i.keys?.has(' '));
  }

  monsters() {
    return [...(this.game.monsters?.entries?.values() || [])].map(e => e.data).filter(Boolean);
  }

  eligible(mob, now) {
    const p = this.game.bike.position;
    return mob.alive && mob.hp > 0 && Number.isFinite(mob.x) && Number.isFinite(mob.z)
      && Math.abs((mob.y ?? p.y) - p.y) < 1
      && distance(p, mob) <= AUTO_COMBAT.searchRadius
      && distance(this.anchor, mob) <= AUTO_COMBAT.leashRadius
      && now >= (this.blockedUntil.get(mob.id) || 0);
  }

  pathClear(mob) {
    const g = this.game, p = g.bike.position;
    const end = sweepMove(p, mob, (x, z, y) => g.combat.canStand(x, z, y));
    return distance(end, mob) < 0.2;
  }

  step(dt, now = Date.now()) {
    if (!this.enabled) return null;
    const g = this.game, p = g.bike.position;
    if (this.manualMovement() || g.sessionActive === false || g.isLoadingRegion
      || g.world?.region?.id !== this.regionId || g.bike.avatarId !== this.avatarId
      || g.bike.transportMode !== 'foot' || g.combatStats?.isKoActive?.()
      || [g.riverActivities, g.cafeLounge, g.snackStalls, g.youthRides].some(a => a?.isActive?.())) {
      this.setEnabled(false);
      return null;
    }
    if (!g.combat.available() || (g.bike.motion.jumpHeight || 0) > 0.03) return stopped();
    if (distance(p, this.anchor) > AUTO_COMBAT.leashRadius) {
      this.setEnabled(false);
      return stopped();
    }
    const mobs = this.monsters();
    let target = mobs.find(m => m.id === this.targetId && this.eligible(m, now));
    if (!target && this.targetId) this.nextScanAt = 0;
    if (now >= this.nextScanAt) {
      this.nextScanAt = now + AUTO_COMBAT.scanMs;
      for (const [id, until] of this.blockedUntil) if (now >= until) this.blockedUntil.delete(id);
      const candidates = mobs.filter(m => this.eligible(m, now)).sort((a, b) => distance(p, a) - distance(p, b));
      target = (target && this.pathClear(target) ? target : null)
        || candidates.slice(0, 6).find(m => this.pathClear(m));
      this.targetId = target?.id || null;
    }
    if (!target) return stopped();
    if (g.combat.state.action || now < this.nextRequestAt) return stopped();

    const heading = Math.atan2(target.x - p.x, target.z - p.z);
    g.bike.motion.heading = heading;
    g.bike.rotation.y = heading;
    const gap = distance(p, target) - Math.max(0, Math.min(1.6, target.radius || 0.35));
    const skill = g.skills?.getAutoCombatSkills?.().find(s => gap <= (s.stats.range || meleeReach(g.bike.avatarId)) - 0.15);
    if (skill && g.skills.useSkill(skill.slotKey)) {
      this.nextRequestAt = now + AUTO_COMBAT.requestMs;
      return stopped();
    }
    if (gap <= meleeReach(g.bike.avatarId) - 0.25) {
      if (now >= g.combat.state.attackReadyAt && g.combat.request('attack')) this.nextRequestAt = now + AUTO_COMBAT.requestMs;
      return stopped();
    }

    // Normal GamePresenter physics performs actual movement and collision checks.
    // Drop unreachable targets rather than pushing into a wall indefinitely.
    if (this.progressTarget !== target.id || distance(p, this.progressPosition || p) > 0.5) {
      this.progressTarget = target.id;
      this.progressPosition = { ...p };
      this.progressAt = now;
    } else if (now - this.progressAt > 1800) {
      this.blockedUntil.set(target.id, now + 4000);
      this.targetId = null;
      return stopped();
    }
    return { throttle: 0.55, steer: 0, brake: false, sprint: false };
  }

  dispose() {
    this.setEnabled(false);
    globalThis.removeEventListener?.('blur', this.onBlur);
    this.button = null;
  }
}
