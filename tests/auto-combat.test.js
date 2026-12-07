import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {AutoCombatController} from '../src/core/world/AutoCombatController.js';

function setup(mobs=[]){
  const calls=[];
  const g={bike:{position:{x:0,y:0.25,z:0},motion:{heading:0,speed:0,jumpHeight:0},rotation:{y:0},avatarId:'boy',transportMode:'foot'},
    input:{keys:new Set(),touchVector:{active:false},throttle:0,steer:0,brake:false},world:{region:{id:'quoc-hoc'}},
    combatStats:{isKoActive:()=>false},
    combat:{available:()=>true,canStand:()=>true,state:{action:null,attackReadyAt:0},request:kind=>(calls.push(kind),true)},
    monsters:{entries:new Map(mobs.map(m=>[m.id,{data:{alive:true,hp:100,y:0.25,radius:0.35,...m}}]))},
    skills:{getAutoCombatSkills:()=>[],useSkill:key=>(calls.push(key),true)}};
  const auto=new AutoCombatController(g);auto.setEnabled(true);return {g,auto,calls};
}
test('auto combat selects nearest live monster, faces it and uses standard melee API',()=>{
  const {g,auto,calls}=setup([{id:'dead',x:0,z:1,hp:0},{id:'near',x:2,z:0},{id:'far',x:4,z:0}]);
  const input=auto.step(.016,1000);
  assert.equal(auto.targetId,'near');assert.equal(g.bike.motion.heading,Math.PI/2);
  assert.deepEqual(calls,['attack']);assert.equal(input.throttle,0);
  auto.step(.016,1050);assert.equal(calls.length,1,'no network request flood');
});
test('auto combat approaches using normal movement and stays enabled at leash bounds',()=>{
  const {g,auto}=setup([{id:'local',x:10,z:0},{id:'outside',x:21,z:0}]);
  assert.ok(auto.step(.016,1000).throttle>0);assert.equal(g.bike.position.x,0,'does not teleport');
  g.monsters.entries.delete('local');assert.equal(auto.step(.016,1400).throttle,0);assert.equal(auto.targetId,null);
  g.bike.position.x=27;
  const leashed = auto.step(.016,1800);
  assert.equal(leashed.throttle, 0);
  assert.equal(auto.enabled, true, 'leash boundary pauses target chase without turning off auto-combat');
});
test('auto combat skips walls and different floors, stops scanning repeatedly while idle',()=>{
  const {g,auto,calls}=setup([{id:'wall',x:4,z:0},{id:'floor',x:0,z:2,y:4}]);
  g.combat.canStand=(x)=>x<2;
  assert.equal(auto.step(.016,1000).throttle,0);assert.equal(auto.targetId,null);assert.deepEqual(calls,[]);
  let scans=0;auto.monsters=()=>{scans++;return [];};
  auto.step(.016,1100);auto.step(.016,1150);assert.equal(scans,2);
  assert.equal(auto.nextScanAt,1300,'LOS scan remains throttled');
});
test('auto combat uses only ready equipped combat skills within range then falls back to melee',()=>{
  const {g,auto,calls}=setup([{id:'mob',x:0,z:2}]);
  g.skills.getAutoCombatSkills=()=>[{slotKey:'slot2',stats:{range:4}}];
  auto.step(.016,1000);assert.deepEqual(calls,['slot2']);
  g.skills.getAutoCombatSkills=()=>[];auto.step(.016,1500);assert.deepEqual(calls,['slot2','attack']);
  g.combat.state.action={kind:'attack'};auto.step(.016,2000);assert.equal(calls.length,2);
});
test('manual movement pauses auto approach cleanly without disabling auto combat',()=>{
  for(const manual of [g=>g.input.throttle=1,g=>g.input.touchVector.active=true]){
    const {g,auto,calls}=setup([{id:'mob',x:0,z:2}]);manual(g);
    assert.equal(auto.step(.016,1000),null);
    assert.equal(auto.enabled,true,'manual movement must not auto-disable auto-combat');
    assert.deepEqual(calls,[]);
  }
});
test('KO, activity, region change, bicycle, and modal unavailability never disable auto combat; only explicit toggle turns it off',()=>{
  for(const change of [g=>g.combatStats.isKoActive=()=>true,g=>g.riverActivities={isActive:()=>true},g=>g.bike.transportMode='bike']){
    const {g,auto,calls}=setup([{id:'mob',x:0,z:2}]);change(g);auto.step(.016,1000);
    assert.equal(auto.enabled,true,'auto-combat stays enabled until user clicks Off');
    assert.deepEqual(calls,[]);
  }
  const regionSetup = setup([{id:'mob',x:0,z:2}]);
  regionSetup.g.world.region.id = 'other';
  regionSetup.g.bike.avatarId = 'cat';
  regionSetup.auto.step(.016, 1000);
  assert.equal(regionSetup.auto.enabled, true);
  assert.equal(regionSetup.auto.regionId, 'other');
  assert.equal(regionSetup.auto.avatarId, 'cat');

  const {g,auto,calls}=setup([{id:'mob',x:0,z:2}]);g.combat.available=()=>false;
  assert.equal(auto.step(.016,1000).throttle,0);assert.equal(auto.enabled,true);assert.deepEqual(calls,[]);
  assert.equal(auto.toggle(),false);
  assert.equal(auto.enabled,false);
});
test('auto combat blocks dodge and jump while enabled',()=>{
  const combatCode = fs.readFileSync(path.join(process.cwd(), 'src/core/world/CombatController.js'), 'utf8');
  const presenterCode = fs.readFileSync(path.join(process.cwd(), 'src/app/GamePresenter.js'), 'utf8');
  const viewCode = fs.readFileSync(path.join(process.cwd(), 'src/app/GameView.js'), 'utf8');
  assert.equal(combatCode.includes('this.game.autoCombat?.setEnabled(false)'), false, 'CombatController.reset must not disable auto-combat');
  assert.ok(combatCode.includes('kind === "dodge" && this.game.autoCombat?.enabled'));
  assert.ok(combatCode.includes('!g.autoCombat?.enabled'));
  assert.ok(presenterCode.includes('this.autoCombat?.enabled'));
  assert.ok(viewCode.includes('game.autoCombat?.enabled'));
});
