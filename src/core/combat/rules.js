const COMBAT = Object.freeze({ range: 2.6, arc: Math.PI / 2, comboWindowMs: 950, dodgeMs: 350, dodgeDistance: 3, hitMs: 240, trainingReplyMs: 1200 });
const footStance = (s) => ["idle", "walk", "run", "bike"].includes(s || "idle");
function inStrikeCone(a, b, range = COMBAT.range, arc=COMBAT.arc) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  const radius=Math.max(0,Math.min(1.6,Number(b.radius)||.35));
  return Number.isFinite(d) && d <= range+radius && Math.abs((b.y || 0) - (a.y || 0)) < 1.1 && (d < 0.01 || (dx * Math.sin(a.heading) + dz * Math.cos(a.heading)) / d >= Math.cos(arc / 2));
}
export function meleeReach(avatar,combo=1){return (avatar==='scholar'?12.5:avatar==='ao-dai-woman'?10.0:['cow','buffalo'].includes(avatar)?2.8:['cat','dog'].includes(avatar)?2.4:COMBAT.range)+(combo===3?(avatar==='scholar'?1.0:avatar==='ao-dai-woman'?0.8:.2):0);}
export function strikeContact(a,b){
  const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz)||1,r=Math.min(d,Math.max(.1,Math.min(1.6,b.radius||.35)));
  return {x:b.x-dx/d*r,y:(b.y||0)+(b.hitHeight||.85),z:b.z-dz/d*r};
}
function sweepMove(from, to, canStand) {
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const count = Math.max(1, Math.ceil(distance / 0.12));
  let result = { ...from };
  for (let i = 1; i <= count; i++) {
    const p = { x: from.x + (to.x - from.x) * i / count, z: from.z + (to.z - from.z) * i / count, y: from.y };
    if (![[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]].every(([x, z]) => canStand(p.x + x, p.z + z, p.y))) break;
    result = p;
  }
  return result;
}
export function resolveRangedAimTarget(origin, heading = 0, targets = [], range = 12.5, arcRad = (105 * Math.PI) / 180, canStand = null) {
  if (!origin || !Number.isFinite(origin.x) || !Number.isFinite(origin.z)) {
    return { target: null, heading, targetPoint: null };
  }
  const safeRange = Math.max(2.5, Number(range) || 12.5);
  const lockCos = Math.cos(Math.max(arcRad * 0.65, (72 * Math.PI) / 180));
  const fx = Math.sin(heading);
  const fz = Math.cos(heading);
  let best = null;
  let bestScore = Infinity;

  for (const t of targets || []) {
    if (!t || (t.alive === false) || (t.hp !== undefined && t.hp <= 0) || t.state === "dead") continue;
    if (!Number.isFinite(t.x) || !Number.isFinite(t.z)) continue;
    if (Math.abs((t.y || 0) - (origin.y || 0)) >= 1.35) continue;
    const dx = t.x - origin.x;
    const dz = t.z - origin.z;
    const d = Math.hypot(dx, dz);
    const radius = Math.max(0, Math.min(1.6, Number(t.radius) || 0.35));
    if (d > safeRange + radius) continue;
    const cosDelta = d < 0.05 ? 1 : (dx * fx + dz * fz) / d;
    if (cosDelta < lockCos) continue;
    if (typeof canStand === "function") {
      const stopMargin = Math.max(0.15, radius * 0.75);
      const maxCheck = Math.max(0, d - stopMargin);
      let blocked = false;
      if (maxCheck > 0.05) {
        const steps = Math.max(1, Math.ceil(maxCheck / 0.22));
        const y = Number(origin.y) || 0.25;
        for (let i = 1; i <= steps; i++) {
          const u = (i / steps) * (maxCheck / d);
          if (!canStand(origin.x + dx * u, origin.z + dz * u, y)) {
            blocked = true;
            break;
          }
        }
      }
      if (blocked) continue;
    }
    const score = (1 - cosDelta) * 8 + d * 0.35 - (t.isBoss ? 1.8 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = t;
    }
  }

  if (best) {
    const dx = best.x - origin.x;
    const dz = best.z - origin.z;
    const d = Math.hypot(dx, dz);
    const aimedHeading = d > 0.05 ? Math.atan2(dx, dz) : heading;
    return {
      target: best,
      heading: aimedHeading,
      targetPoint: strikeContact(origin, best),
    };
  }

  const fallbackDist = Math.max(3, Math.min(safeRange, 14.5));
  return {
    target: null,
    heading,
    targetPoint: {
      x: origin.x + fx * fallbackDist,
      y: (origin.y || 0.25) + 0.85,
      z: origin.z + fz * fallbackDist,
    },
  };
}
function combatPose(state, now) {
  if (!state || now >= state.endsAt) return null;
  return {
    kind: state.kind,
    combo: state.combo || 0,
    duration: state.endsAt - state.startedAt,
    progress: Math.max(0, Math.min(1, (now - state.startedAt) / (state.endsAt - state.startedAt))),
    id: state.id,
    isSkill: Boolean(state.isSkill || state.skillId),
    skillId: state.skillId || null,
    fxType: state.fxType || state.skillStats?.fxType || "",
    animStyle: state.animStyle || state.skillStats?.animStyle || "",
    martialStyle: state.martialStyle || state.skillStats?.martialStyle || "",
    martialFormName: state.martialFormName || state.skillStats?.martialFormName || "",
    skillTier: Number(state.skillTier || state.skillStats?.skillTier) || 1,
    arc: Number(state.arc || state.skillStats?.arc) || 90,
  };
}
class CombatState {
  constructor() {
    this.reset();
  }
  reset() {
    this.action = null;
    this.attackReadyAt = 0;
    this.dodgeReadyAt = 0;
    this.combo = 0;
    this.comboUntil = 0;
    this.invulnerableUntil = 0;
    this.lastSeq = 0;
  }
  cancel() {
    this.action = null;
    this.combo = 0;
    this.comboUntil = 0;
    this.invulnerableUntil = 0;
  }
  request(kind, seq, now, stats, pose, canStand, direction = pose.heading, distanceCap = COMBAT.dodgeDistance) {
    if (!Number.isSafeInteger(seq) || seq <= this.lastSeq || !["attack", "dodge"].includes(kind)) return null;
    this.lastSeq = seq;
    if (this.action && now < this.action.endsAt && (kind === "attack" || this.action.kind === "dodge")) return null;
    if (kind === "attack" && now < this.attackReadyAt) return null;
    if (kind === "dodge" && now < this.dodgeReadyAt) return null;
    if (!Number.isFinite(direction)) return null;
    const duration = kind === "dodge" ? COMBAT.dodgeMs : Math.max(280, stats.attackCooldownMs || 500);
    const action = { kind, id: seq,origin:{x:pose.x,y:pose.y,z:pose.z},startedAt: now, endsAt: now + duration, hitAt: now + duration * 0.35, hitDone: false, heading: pose.heading };
    if (kind === "attack") {
      this.combo = now <= this.comboUntil ? this.combo % 3 + 1 : 1;
      this.comboUntil = now + duration + COMBAT.comboWindowMs;
      action.combo = this.combo;
      this.attackReadyAt = now + duration;
      action.readyAt = this.attackReadyAt;
    } else {
      const distance = Number.isFinite(distanceCap) ? Math.max(0,Math.min(COMBAT.dodgeDistance,distanceCap)) : 0;
      action.from = { x: pose.x, y: pose.y, z: pose.z };
      action.to = sweepMove(action.from, { x: pose.x + Math.sin(direction) * distance, z: pose.z + Math.cos(direction) * distance }, canStand);
      if (Math.hypot(action.to.x - pose.x, action.to.z - pose.z) < 0.15) return null;
      this.dodgeReadyAt = now + Math.max(900, stats.dodgeCooldownMs || 1600);
      action.readyAt = this.dodgeReadyAt;
      this.invulnerableUntil = action.endsAt;
      this.combo = 0;
      this.comboUntil = 0;
    }
    this.action = action;
    return action;
  }
  tick(now, pose, onHit) {
    const a = this.action;
    if (!a) return;
    if (a.kind === "dodge") {
      const u = Math.max(0, Math.min(1, (now - a.startedAt) / (a.endsAt - a.startedAt)));
      pose.x = a.from.x + (a.to.x - a.from.x) * u;
      pose.z = a.from.z + (a.to.z - a.from.z) * u;
    } else if (!a.hitDone && now >= a.hitAt) {
      a.hitDone = true;
      onHit?.(a);
    }
    if (now >= a.endsAt) this.action = null;
  }
  beginSkill(id,now,pose,stats,skillId){
    if(this.action && now<this.action.endsAt)return null;
    const duration=Math.max(420,Math.min(1200,stats.castMs||600));
    const action={kind:'attack',combo:3,isSkill:true,id,origin:{x:pose.x,y:pose.y,z:pose.z},skillId,fxType:stats?.fxType||'',animStyle:stats?.animStyle||'',martialStyle:stats?.martialStyle||'',martialFormName:stats?.martialFormName||'',skillTier:Number(stats?.skillTier)||1,arc:Number(stats?.arc)||90,range:Number(stats?.range)||3,rangedCast:Boolean(stats?.rangedCast),selfAura:Boolean(stats?.selfAura),aoeRadius:Number(stats?.aoeRadius)||0,targetPoint:stats?.targetPoint||null,skillStats:stats,startedAt:now,endsAt:now+duration,hitAt:now+duration*.38,hitDone:false,heading:pose.heading,readyAt:now+duration};
    this.action=action;this.attackReadyAt=action.endsAt;this.comboUntil=0;this.combo=0;return action;
  }
}
export {
  COMBAT,
  CombatState,
  combatPose,
  footStance,
  inStrikeCone,
  sweepMove
};
