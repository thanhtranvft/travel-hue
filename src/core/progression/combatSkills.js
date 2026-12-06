const grow=(base,step,rank)=>base+step*(rank-1);
const descriptions={
  boy:['Ý Chí Quốc Học','Liên Quyền Tiên Phong','Thế Thủ Hộ Thân','Hào Khí Quốc Học'],
  girl:['Tâm Pháp Hoa Mai','Vũ Điệu Cánh Mai','Vòng Hoa Hộ Thể','Bão Hoa Cố Đô'],
  dog:['Bản Năng Săn Mồi','Liên Trảo Truy Kích','Tiếng Gầm Uy Hiếp','Cuồng Nha'],
  cat:['Vuốt Sắc','Tam Trảo Chớp Nhoáng','Phản Xạ Linh Miêu','Ảnh Trảo Liên Hoàn'],
  'ao-dai-woman':['Tâm Sen Kiên Định','Liên Chưởng Lụa Trắng','Liên Hoa Hộ Thân','Bạch Liên Khai Nở'],
  cow:['Sức Mạnh Bò Vàng','Song Giác Xung Kích','Thế Thủ Đồng Chung','Kim Ngưu Chấn Địa'],
  buffalo:['Da Sắt','Húc Sừng Phá Trận','Giậm Đất','Uy Lực Trâu Đồng'],
  scholar:['Tâm Pháp Thầy Đồ','Côn Pháp Điểm Huyệt','Bát Quái Hộ Thể','Thiên Bút Phá Trận'],
};
const passives={
  boy:r=>({atkPct:grow(6,2,r),defPct:grow(10,3,r)}),
  girl:r=>({skillPowerPct:grow(8,3,r),critDmgPct:grow(10,3,r)}),
  dog:r=>({atkPct:grow(8,2,r),critRatePct:grow(3,1,r)}),
  cat:r=>({critRatePct:grow(5,1.5,r),critDmgPct:grow(12,3,r)}),
  'ao-dai-woman':r=>({defPct:grow(12,3,r),skillPowerPct:grow(5,2,r)}),
  cow:r=>({hpPct:grow(8,2,r),atkPct:grow(8,2,r)}),
  buffalo:r=>({hpPct:grow(12,3,r),defPct:grow(6,2,r)}),
  scholar:r=>({skillPowerPct:grow(12,3,r),cooldownReducePct:grow(5,2,r)}),
};
export function combatSkillStats(avatar,slot,rank){
  if(slot==='passive')return passives[avatar](rank);
  const heavy=['cow','buffalo'].includes(avatar),agile=['cat','dog'].includes(avatar);
  const caster=['girl','scholar'].includes(avatar);
  if(slot==='active1')return {combatSkill:true,cooldownMs:Math.max(5500,8500-(rank-1)*450),castMs:550,
    damageMultiplier:grow(1.6,.1,rank),range:caster?4.8:heavy?3.2:2.8,arc:caster?100:90,
    armorPiercePct:avatar==='scholar'?grow(15,5,rank):heavy?grow(10,3,rank):0};
  if(slot==='active2')return {combatSkill:true,cooldownMs:Math.max(9000,13000-(rank-1)*600),castMs:600,durationMs:4000,
    damageMultiplier:grow(1.1,.12,rank),range:3.1,arc:360,
    defPct:grow(heavy?45:30,5,rank),critRatePct:agile?grow(8,2,rank):0,
    healPct:avatar==='ao-dai-woman'?grow(6,1,rank):0,
    armorPiercePct:avatar==='buffalo'?grow(15,4,rank):0};
  return {combatSkill:true,castMs:800,durationMs:6000,damageMultiplier:grow(1.8,.1,rank),range:caster?5.5:4.2,arc:360,
    atkPct:grow(heavy?25:18,3,rank),defPct:grow(20,3,rank),
    critRatePct:agile?grow(12,2,rank):0,armorPiercePct:caster?grow(20,4,rank):grow(10,3,rank),
    healPct:avatar==='ao-dai-woman'?grow(10,1.5,rank):0};
}
export function asCombatSkill(def){
  const slotIndex={passive:0,active1:1,active2:2,rage:3}[def.slot];
  const name=descriptions[def.avatarId][slotIndex];
  const description=def.slot==='passive'?'Nội tại chiến đấu tăng chỉ số theo bản sắc nhân vật, luôn có hiệu lực khi ra trận.'
    :def.slot==='active1'?'Tung đòn về phía trước, gây sát thương theo ATK và sức mạnh kỹ năng; mục tiêu phải trong tầm và không bị tường che.'
    :def.slot==='active2'?'Phản kích các mục tiêu xung quanh và củng cố phòng thủ trong thời gian ngắn.'
    :'Tiêu hao 100% Nộ để tung tuyệt kỹ diện rộng và tăng sức chiến đấu tạm thời.';
  return {...def,name,shortLabel:name.split(' ').slice(0,2).join(' '),description,buildStats:rank=>combatSkillStats(def.avatarId,def.slot,rank)};
}

export function effectiveCombatStats(base,buff,now=Date.now()){
  if(!buff || now>=buff.endsAt)return base;
  const active=(buff.effects||[buff]).filter(b=>now<b.endsAt);
  const strongest=key=>Math.max(0,...active.map(b=>b[key]||0));
  return {...base,atk:Math.round(base.atk*(1+strongest('atkPct')/100)),def:Math.round(base.def*(1+strongest('defPct')/100)),
    critRate:Math.min(85,base.critRate+strongest('critRatePct'))};
}
export function mergeCombatBuff(current,stats,now){
  const effects=(current?.effects||[]).filter(b=>now<b.endsAt);
  if(stats.durationMs>0 && (stats.atkPct||stats.defPct||stats.critRatePct))effects.push({atkPct:stats.atkPct||0,defPct:stats.defPct||0,critRatePct:stats.critRatePct||0,endsAt:now+stats.durationMs});
  return effects.length?{endsAt:Math.max(...effects.map(b=>b.endsAt)),effects:effects.slice(-4)}:null;
}
