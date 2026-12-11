import test from 'node:test';
import assert from 'node:assert/strict';
import {Room} from '../server/Room.js';
import {tickCombat} from '../server/combat.js';
import {SKILL_DEFINITIONS,getSkillRankStats,getSkillByAvatarAndSlot} from '../src/core/progression/skillsCatalog.js';
import {computeCharacterStats,calculateCombatDamage,AVATAR_STAT_PROFILES} from '../src/core/progression/statsCatalog.js';
import {inStrikeCone,meleeReach,strikeContact} from '../src/core/combat/rules.js';
import {effectiveCombatStats,mergeCombatBuff} from '../src/core/progression/combatSkills.js';

import { MonsterWorldSim } from '../src/core/combat/monsterAI.js';

test('all 96 skills are combat oriented and no longer grant charm/pickup/currency bonuses',()=>{
  assert.equal(SKILL_DEFINITIONS.length,96);
  for(const def of SKILL_DEFINITIONS)for(const rank of [1,5,10]){
    const s=getSkillRankStats(def,rank);
    for(const key of ['speedPct','pickupBonus','magnetRadius','autoCollectRadius','coinBonusPct','expBonusPct','charmBonusPct','bonusCoinOnCast'])assert.equal(s[key],undefined,def.id+' '+key);
    if(def.slot!=='passive'){assert.equal(s.combatSkill,true);assert.ok(s.damageMultiplier>0);assert.ok(s.range>0);}
  }
  const thrusts=SKILL_DEFINITIONS.filter((d)=>d.slot==='skill15');
  const slams=SKILL_DEFINITIONS.filter((d)=>d.slot==='skill35');
  assert.equal(thrusts.length,8);
  assert.equal(slams.length,8);
  assert.ok(thrusts.every((d)=>getSkillRankStats(d,1).animStyle==='thrust'));
  assert.ok(slams.every((d)=>getSkillRankStats(d,1).animStyle==='jump-slam'));
});
test('passives are active at rank 1 and ranks improve combat stats without granting pickup perks',()=>{
  const boy=computeCharacterStats({avatarId:'boy'});assert.ok(boy.atk>AVATAR_STAT_PROFILES.boy.base.atk);assert.ok(boy.def>AVATAR_STAT_PROFILES.boy.base.def);
  const cat=computeCharacterStats({avatarId:'cat'});assert.ok(cat.critRate>AVATAR_STAT_PROFILES.cat.base.critRate);
  const scholar=computeCharacterStats({avatarId:'scholar'});assert.ok(scholar.skillPowerPct>AVATAR_STAT_PROFILES.scholar.base.skillPowerPct);
});
test('melee reaches the target surface in front and contact point is on the torso instead of ground/target centre',()=>{
  const a={x:0,y:.2,z:0,heading:0},b={x:0,y:.2,z:2.8,radius:.35};
  assert.ok(inStrikeCone(a,b,meleeReach('boy')));
  assert.equal(inStrikeCone(a,{...b,z:3.2},meleeReach('boy')),false);
  assert.equal(inStrikeCone(a,{...b,z:-2},meleeReach('boy')),false);
  assert.ok(meleeReach('scholar')>meleeReach('boy'));
  const contact=strikeContact(a,b);assert.ok(Math.abs(contact.z-2.45)<1e-9);assert.equal(contact.y,1.05);
});
function fixture(avatar='boy'){
  let now=10000;const messages=[];
  const area={region:{path:[[-20,0],[20,0]],radius:30},roads:[],riverRings:[]};
  const room=new Room(new Map([['quoc-hoc',area]]),{now:()=>now,combatTrainingEnabled:true});
  const stats=computeCharacterStats({avatarId:avatar,level:10});
  const p={id:'p',name:'Test',avatar,region:'quoc-hoc',gameMode:'free-roam',ready:true,stance:'idle',x:0,y:.25,z:0,heading:0,speed:0,send:m=>messages.push(m),rpgStats:stats,hp:stats.maxHp,maxHp:stats.maxHp,accountSkills:[],rage:100};
  p.combatDummy={x:0,y:.25,z:2.8,hp:1000,maxHp:1000,region:p.region};room.players.set(p.id,p);
  return {room,p,messages,setNow:t=>now=t};
}
test('server skill Q deals real timed damage, respects cooldown and emits a contact point without awarding currency',()=>{
  const {room,p,messages,setNow}=fixture();
  assert.equal(room.useSkill(p,'active1'),true);
  const a=p.combatState.action;assert.ok(a.skillStats.damageMultiplier>1);
  tickCombat(room,a.hitAt-1);assert.equal(p.combatDummy.hp,1000);
  setNow(a.hitAt);tickCombat(room,a.hitAt);assert.ok(p.combatDummy.hp<1000);
  assert.ok(messages.some(m=>m.type==='combat_contact'&&m.contact.y>p.y));
  const ready=p.skillCooldowns.active1;
  assert.equal(room.useSkill(p,'active1'),false);assert.equal(p.skillCooldowns.active1,ready);
  assert.equal(p.accountCoins,undefined);
  setNow(a.endsAt+1);tickCombat(room,a.endsAt+1);assert.equal(room.useSkill(p,'active1'),false);
});
test('defensive skill E reduces incoming combat damage temporarily and expires; rage is spent only on valid cast',()=>{
  const {room,p,setNow}=fixture();
  assert.ok(room.useSkill(p,'active2'));const buff=p.combatBuff;
  assert.ok(effectiveCombatStats(p.rpgStats,buff,10001).def>p.rpgStats.def);
  assert.equal(effectiveCombatStats(p.rpgStats,buff,buff.endsAt).def,p.rpgStats.def);
  assert.equal(room.useSkill(p,'rage'),false);assert.ok(p.rage>=100);
  const end=p.combatState.action.endsAt+1;setNow(end);tickCombat(room,end);
  assert.ok(room.useSkill(p,'rage'));assert.equal(p.rage,0);
});
test('casting Q does not erase defense; simultaneous buffs use strongest value and expire independently',()=>{
  const base=computeCharacterStats({avatarId:'boy'});
  let buff=mergeCombatBuff(null,{defPct:30,durationMs:4000},1000);
  buff=mergeCombatBuff(buff,{damageMultiplier:1.7},1200);
  assert.ok(effectiveCombatStats(base,buff,1201).def>base.def);
  buff=mergeCombatBuff(buff,{defPct:20,atkPct:18,durationMs:6000},1300);
  assert.equal(effectiveCombatStats(base,buff,2000).def,Math.round(base.def*1.3));
  assert.equal(effectiveCombatStats(base,buff,5100).def,Math.round(base.def*1.2));
  assert.equal(effectiveCombatStats(base,buff,7300).def,base.def);
});
test('white ao dai healing restores real HP without exceeding max HP',()=>{
  const {room,p}=fixture('ao-dai-woman');p.hp=p.maxHp-5;
  assert.ok(room.useSkill(p,'active2'));assert.equal(p.hp,p.maxHp);
});
test('rank 10 skills plus rage attack buff cannot one-shot a full-HP same-level class at benchmark levels',()=>{
  const activeSlots=['active1','active2','rage','skill10','skill15','skill20','skill30','skill35','skill40','skill50','rage2'];
  for(const level of [1,10,30,60,99])for(const avatarId of Object.keys(AVATAR_STAT_PROFILES)){
    const base=computeCharacterStats({avatarId,level,skills:[{skillId:getSkillByAvatarAndSlot(avatarId,'passive').id,skillLevel:10}]});
    const rage=getSkillRankStats(getSkillByAvatarAndSlot(avatarId,'rage'),10);
    const attackerStats=effectiveCombatStats(base,mergeCombatBuff(null,rage,1000),1001);
    for(const targetId of Object.keys(AVATAR_STAT_PROFILES))for(const slot of activeSlots){
      const defender=computeCharacterStats({avatarId:targetId,level,skills:[{skillId:getSkillByAvatarAndSlot(targetId,'passive').id,skillLevel:10}]});
      const skill=getSkillRankStats(getSkillByAvatarAndSlot(avatarId,slot),10);
      const hit=calculateCombatDamage({attackerStats,defenderStats:{...defender,def:defender.def*(1-(skill.armorPiercePct||0)/100)},rawMultiplier:skill.damageMultiplier,isSkill:true,critRoll:0});
      assert.ok(hit.damage<defender.maxHp,`${avatarId}/${slot} R10 Lv${level}: ${hit.damage} vs ${targetId} ${defender.maxHp}HP`);
    }
  }
});

test('higher-tier skills scale longer cooldowns and include martial-arts styles in tree view & 3D poses', async () => {
  const { AVATAR_IDS } = await import('../src/core/network/protocol.js');
  const { getScopedSkillPanelData } = await import('../src/ui/SkillPanelUI.js');
  const { renderSkillTreePanelHtml } = await import('../src/ui/SkillTreeView.js');
  const { TouringBike } = await import('../src/core/vehicle/TouringBike.js');
  const { applyCombatPose, clearCombatPose } = await import('../src/core/vehicle/CombatPose.js');

  const orderedSlots = ['active1', 'active2', 'skill10', 'skill15', 'skill20', 'skill30', 'skill35', 'skill40', 'skill50', 'rage', 'rage2'];
  const cooldownTierSlots = ['active1', 'active2', 'skill10', 'skill15', 'skill20', 'skill30', 'skill35', 'skill40', 'skill50'];
  for (const avatarId of AVATAR_IDS) {
    for (let rank = 1; rank <= 10; rank++) {
      let prevCd = 0;
      for (const slot of cooldownTierSlots) {
        const rs = getSkillRankStats(getSkillByAvatarAndSlot(avatarId, slot), rank);
        assert.ok(rs.cooldownMs > prevCd, `${avatarId} ${slot} R${rank} cooldown (${rs.cooldownMs}) must exceed previous tier (${prevCd})`);
        prevCd = rs.cooldownMs;
      }
    }

    for (const slot of orderedSlots) {
      const def = getSkillByAvatarAndSlot(avatarId, slot);
      assert.ok(def.martialStyle && typeof def.martialStyle === 'string', `${def.id} missing martialStyle`);
      assert.ok(def.martialFormName && typeof def.martialFormName === 'string', `${def.id} missing martialFormName`);
      assert.ok(Number(def.skillTier) >= 1, `${def.id} missing skillTier`);
      for (let rank = 1; rank <= 10; rank++) {
        const rs = getSkillRankStats(def, rank);
        assert.ok(rs.damageMultiplier > 0, `${def.id} R${rank} damageMultiplier valid`);
      }
    }
  }

  // SkillTreeView inspector displays Thế võ & Tầng for selected skill
  const scoped = getScopedSkillPanelData({
    avatarId: 'boy',
    account: { level: 60, coins: 900 },
    characters: [{ avatarId: 'boy', level: 60, unlocked: true }],
  });
  const html = renderSkillTreePanelHtml({
    scoped,
    selectedSkillId: 'boy-skill-35',
    getSkillDefinition: (id) => SKILL_DEFINITIONS.find((s) => s.id === id) || null,
    getSkillRankFromList: () => 1,
  });
  assert.ok(html.includes('Thế võ:'), 'SkillTreeView should display martial form label');
  assert.ok(html.includes('Tầng '), 'SkillTreeView should display skill tier');

  // CombatPose animates martial styles cleanly on both human and animal rigs
  for (const avatarId of ['boy', 'girl', 'scholar', 'tiger', 'cow'].map((id) => (id === 'tiger' ? 'cat' : id))) {
    const bike = new TouringBike({ avatar: avatarId, mode: 'foot' });
    for (const styleCase of [
      { animStyle: 'thrust', martialStyle: 'spear-thrust', skillTier: 3 },
      { animStyle: 'jump-slam', martialStyle: 'dragon-descent', skillTier: 5 },
      { animStyle: 'spin', martialStyle: 'supreme-ultimate', skillTier: 6, arc: 360 },
      { animStyle: 'slash', martialStyle: 'crane-fan', skillTier: 2 },
    ]) {
      applyCombatPose(bike.rig, { kind: 'attack', isSkill: true, progress: 0.45, ...styleCase });
      assert.ok(Number.isFinite(bike.rig.character.bodyPivot.position.y));
      assert.ok(Number.isFinite(bike.rig.character.bodyPivot.rotation.y));
      clearCombatPose(bike.rig);
    }
  }
});

test('basic attacks of all 8 characters hit strictly 1 target while AoE skills still hit multiple targets', () => {
  const alwaysStand = () => true;
  for (const avatarId of Object.keys(AVATAR_STAT_PROFILES)) {
    const sim = new MonsterWorldSim([], { now: 1000 });
    sim.monsters = [
      {
        id: `${avatarId}-mob-1`,
        kind: 'wild-dog',
        name: 'Chó Hoang 1',
        level: 10,
        x: 0.1,
        y: 0.25,
        z: 1.6,
        radius: 0.45,
        hp: 2000,
        maxHp: 2000,
        def: 10,
        alive: true,
        damageByPlayer: new Map(),
      },
      {
        id: `${avatarId}-mob-2`,
        kind: 'wild-dog',
        name: 'Chó Hoang 2',
        level: 10,
        x: -0.15,
        y: 0.25,
        z: 1.9,
        radius: 0.45,
        hp: 2000,
        maxHp: 2000,
        def: 10,
        alive: true,
        damageByPlayer: new Map(),
      },
      {
        id: `${avatarId}-mob-3`,
        kind: 'wild-dog',
        name: 'Chó Hoang 3',
        level: 10,
        x: 0.2,
        y: 0.25,
        z: 2.1,
        radius: 0.45,
        hp: 2000,
        maxHp: 2000,
        def: 10,
        alive: true,
        damageByPlayer: new Map(),
      },
    ];
    const stats = computeCharacterStats({ avatarId, level: 20 });
    const player = { id: `p-${avatarId}`, avatar: avatarId, x: 0, y: 0.25, z: 0, heading: 0 };

    // Basic attack hits strictly 1 monster across multiple frames
    const basicAction = {
      kind: 'attack',
      combo: 1,
      heading: 0,
      hitIds: new Set(),
      rangedCast: avatarId === 'scholar' || avatarId === 'ao-dai-woman',
      targetPoint: { x: 0.1, y: 0.25, z: 1.6 },
    };
    const basicHits = [];
    sim.applyPlayerAttack(player, basicAction, stats, null, 1100, alwaysStand, {
      onHit: (mob) => basicHits.push(mob.id),
    });
    // Calling applyPlayerAttack a second time in the same swing must still deal 0 extra hits
    sim.applyPlayerAttack(player, basicAction, stats, null, 1140, alwaysStand, {
      onHit: (mob) => basicHits.push(mob.id),
    });
    assert.equal(basicHits.length, 1, `${avatarId} basic attack must hit strictly 1 monster`);
    const damagedAfterBasic = sim.monsters.filter((m) => m.hp < m.maxHp);
    assert.equal(damagedAfterBasic.length, 1, `${avatarId} basic attack damaged only 1 mob`);

    // AoE rage skill hits multiple monsters
    const rageStats = getSkillRankStats(getSkillByAvatarAndSlot(avatarId, 'rage'), 1);
    const skillAction = {
      kind: 'attack',
      isSkill: true,
      skillId: `${avatarId}-rage`,
      heading: 0,
      hitIds: new Set(),
      skillStats: rageStats,
      rangedCast: Boolean(rageStats.rangedCast),
      targetPoint: { x: 0, y: 0.25, z: 1.85 },
    };
    const skillHits = [];
    sim.applyPlayerAttack(player, skillAction, stats, null, 2100, alwaysStand, {
      onHit: (mob) => skillHits.push(mob.id),
    });
    assert.ok(skillHits.length >= 2, `${avatarId} rage AoE skill should hit multiple targets (got ${skillHits.length})`);
  }

  // Server Room basic attack hitting training dummy must NOT also hit an adjacent monster
  const { room, p, setNow } = fixture('boy');
  const sim = new MonsterWorldSim([], { now: 10000 });
  const nearMob = {
    id: 'near-mob',
    kind: 'wild-dog',
    name: 'Chó Hoang',
    level: 5,
    x: 0,
    y: 0.25,
    z: 1.8,
    radius: 0.45,
    hp: 1000,
    maxHp: 1000,
    def: 5,
    alive: true,
    damageByPlayer: new Map(),
  };
  sim.monsters = [nearMob];
  room.roomMonsters.set(room.roomKeyForPlayer(p), sim);
  room.combatAction(p, { type: 'combat', action: 'attack', seq: 1, direction: 0 });
  const atk = p.combatState.action;
  setNow(atk.hitAt);
  tickCombat(room, atk.hitAt);
  assert.ok(p.combatDummy.hp < 1000, 'Dummy took basic attack hit');
  assert.equal(nearMob.hp, 1000, 'Monster must not take second hit when basic attack already hit dummy');
});


