import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {MonsterWorldSim} from '../src/core/combat/monsterAI.js';
import {MONSTER_RECOVERY_DELAY_MS,MONSTER_RESPAWN_MS} from '../src/core/combat/monstersCatalog.js';
import {CombatState} from '../src/core/combat/rules.js';
import {disposeOldScene} from '../src/core/shared/resources/sceneResources.js';
import {MonsterController} from '../src/core/world/MonsterController.js';

const stats={atk:80,def:0,critRate:0,critDmg:150};
const attacker=(id='p1')=>({id,x:0,y:0.25,z:-2,heading:0,avatar:'boy',stance:'idle',hp:1000,ready:true});
function setup(kind='boss-cow'){
  const sim=new MonsterWorldSim([{id:'mob',kind,x:0,y:0.25,z:0}],{now:0,rng:()=>0.5});
  return {sim,mob:sim.monsters[0]};
}
function hit(sim,now,p=attacker(),action={kind:'attack',combo:1,heading:0}){
  return sim.applyPlayerAttack(p,action,stats,null,now,()=>true);
}

test('Shift dodge and return home preserve almost-defeated Boss HP and damage credit',()=>{
  const {sim,mob}=setup();
  mob.hp=100;
  assert.equal(hit(sim,1000).length,1);
  const hp=mob.hp,credit=mob.damageByPlayer.get('p1');
  assert.ok(hp>0&&hp<mob.maxHp*0.1);
  const p=attacker(),combat=new CombatState();
  const dodge=combat.request('dodge',1,1100,stats,p,()=>true,Math.PI);
  assert.ok(dodge);
  sim.tick(1100,0.05,[{...p,stance:'dodge',x:dodge.to.x,z:dodge.to.z}],{canStand:()=>true});
  sim.tick(1200,0.05,[],{canStand:()=>true});
  assert.equal(mob.state,'patrol');assert.equal(mob.hp,hp);
  assert.equal(mob.damageByPlayer.get('p1'),credit);
  sim.tick(1000+MONSTER_RECOVERY_DELAY_MS-1,0.05,[],{canStand:()=>true});
  assert.equal(mob.hp,hp,'no recovery at 29.999s');
  sim.tick(1000+MONSTER_RECOVERY_DELAY_MS,0.05,[],{canStand:()=>true});
  assert.equal(mob.hp,mob.maxHp);assert.equal(mob.damageByPlayer.size,0);
});

test('A hit from another player or a skill restarts the shared 30-second timer',()=>{
  const {sim,mob}=setup('boss-tiger');
  hit(sim,0);
  assert.equal(mob.lastDamagedAt,0,'timestamp zero is valid');
  const skill={kind:'attack',heading:0,skillStats:{range:4,arc:120,damageMultiplier:1.5}};
  assert.equal(hit(sim,29_000,attacker('p2'),skill).length,1);
  const hp=mob.hp;
  sim.tick(30_000,0.05,[],{canStand:()=>true});assert.equal(mob.hp,hp);
  assert.ok(mob.damageByPlayer.has('p1')&&mob.damageByPlayer.has('p2'));
  sim.tick(58_999,0.05,[],{canStand:()=>true});assert.equal(mob.hp,hp);
  sim.tick(59_000,0.05,[],{canStand:()=>true});assert.equal(mob.hp,mob.maxHp);
});

test('Misses, blocked strikes and duplicate hits do not postpone small-monster recovery',()=>{
  const {sim,mob}=setup('wild-cat');
  const action={kind:'attack',combo:1,heading:0};
  hit(sim,1000,attacker(),action);
  assert.equal(hit(sim,20_000,attacker(),action).length,0,'duplicate action cannot reset timer');
  assert.equal(hit(sim,25_000,{...attacker(),z:-20}).length,0,'out of range');
  assert.equal(sim.applyPlayerAttack(attacker(),{kind:'attack',heading:0},stats,null,29_000,()=>false).length,0,'wall blocks strike');
  assert.equal(mob.lastDamagedAt,1000);
  sim.tick(30_999,0.05,[],{canStand:()=>true});assert.ok(mob.hp<mob.maxHp);
  sim.tick(31_000,0.05,[],{canStand:()=>true});assert.equal(mob.hp,mob.maxHp);
});

test('Recovery cannot resurrect dead monsters before their normal respawn',()=>{
  const {sim,mob}=setup('wild-cat');
  sim.applyPlayerAttack(attacker(),{kind:'attack',heading:0},{...stats,atk:100000},null,1000,()=>true);
  assert.equal(mob.state,'dead');
  sim.tick(1000+MONSTER_RECOVERY_DELAY_MS,0.05,[],{canStand:()=>true});
  assert.equal(mob.state,'dead');assert.equal(mob.hp,0);
  sim.tick(1000+MONSTER_RESPAWN_MS,0.05,[],{canStand:()=>true});
  assert.equal(mob.hp,mob.maxHp);assert.equal(mob.lastDamagedAt,null);
});

test('disposeOldScene and MonsterController.onRegionChanged handle unbuilt monster entries safely',()=>{
  assert.equal(disposeOldScene(null,new THREE.Group()),0);
  assert.equal(disposeOldScene(new THREE.Group(),null),0);
  const ctrl=new MonsterController({online:true,world:{region:{id:'quoc-hoc'}}});
  ctrl.applyServerMonsters([{id:'m1',kind:'wild-cat',x:0,y:0.25,z:0,hp:100,maxHp:100,alive:true}]);
  assert.equal(ctrl.entries.size,1);
  assert.equal(ctrl.entries.get('m1').group,null);
  assert.doesNotThrow(()=>ctrl.onRegionChanged());
  assert.equal(ctrl.entries.size,0);
});
