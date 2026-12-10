const COMBAT = Object.freeze({ range: 2.6, arc: Math.PI / 2, comboWindowMs: 950, dodgeMs: 350, dodgeDistance: 3, hitMs: 240, trainingReplyMs: 1200 });
const footStance = (s) => ["idle", "walk", "run", "bike"].includes(s || "idle");
function inStrikeCone(a, b, range = COMBAT.range, arc=COMBAT.arc) {
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  const radius=Math.max(0,Math.min(1.6,Number(b.radius)||.35));
  return Number.isFinite(d) && d <= range+radius && Math.abs((b.y || 0) - (a.y || 0)) < 1.1 && (d < 0.01 || (dx * Math.sin(a.heading) + dz * Math.cos(a.heading)) / d >= Math.cos(arc / 2));
}
export function meleeReach(avatar,combo=1){return (avatar==='scholar'?7.0:avatar==='ao-dai-woman'?6.8:['cow','buffalo'].includes(avatar)?2.8:['cat','dog'].includes(avatar)?2.4:COMBAT.range)+(combo===3?(avatar==='scholar'||avatar==='ao-dai-woman'?.5:.2):0);}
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
    const action={kind:'attack',combo:3,isSkill:true,id,origin:{x:pose.x,y:pose.y,z:pose.z},skillId,fxType:stats?.fxType||'',animStyle:stats?.animStyle||'',martialStyle:stats?.martialStyle||'',martialFormName:stats?.martialFormName||'',skillTier:Number(stats?.skillTier)||1,arc:Number(stats?.arc)||90,range:Number(stats?.range)||3,skillStats:stats,startedAt:now,endsAt:now+duration,hitAt:now+duration*.38,hitDone:false,heading:pose.heading,readyAt:now+duration};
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
