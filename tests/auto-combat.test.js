import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {AUTO_COMBAT, AutoCombatController} from '../src/core/world/AutoCombatController.js';

function setup(mobs=[], extra={}){
  const calls=[];
  const g={bike:{position:{x:0,y:0.25,z:0},motion:{heading:0,speed:0,jumpHeight:0},rotation:{y:0},avatarId:'boy',transportMode:'foot'},
    input:{keys:new Set(),touchVector:{active:false},throttle:0,steer:0,brake:false},world:{region:{id:'quoc-hoc'}},
    combatStats:{level:10,isKoActive:()=>false},
    combat:{available:()=>true,canStand:()=>true,state:{action:null,attackReadyAt:0},request:kind=>(calls.push(kind),true)},
    monsters:{entries:new Map(mobs.map(m=>[m.id,{data:{alive:true,hp:100,y:0.25,radius:0.35,...m}}]))},
    skills:{getAutoCombatSkills:()=>[],useSkill:key=>(calls.push(key),true)},
    ...extra};
  const auto=new AutoCombatController(g);auto.setEnabled(true);return {g,auto,calls};
}
test('auto combat selects nearest live monster, faces it and uses standard melee API',()=>{
  const {g,auto,calls}=setup([{id:'dead',x:0,z:1,hp:0},{id:'near',x:2,z:0},{id:'far',x:4,z:0}]);
  const input=auto.step(.016,1000);
  assert.equal(auto.targetId,'near');assert.equal(g.bike.motion.heading,Math.PI/2);
  assert.deepEqual(calls,['attack']);assert.equal(input.throttle,0);
  auto.step(.016,1050);assert.equal(calls.length,1,'no network request flood');
});
test('auto combat hunts across wide radius using normal movement and stays enabled at leash bounds',()=>{
  const {g,auto}=setup([{id:'local',x:10,z:0},{id:'mid',x:45,z:0},{id:'far',x:220,z:0},{id:'beyond',x:AUTO_COMBAT.roamRadius+40,z:0}]);
  const turnStep=auto.step(.016,1000);
  assert.ok(turnStep.throttle>0);assert.ok(turnStep.steer>0,'turns smoothly toward off-axis target');
  assert.equal(g.bike.position.x,0,'does not teleport');assert.equal(auto.targetId,'local');
  g.bike.motion.heading=Math.PI/2;
  const sprintStep=auto.step(.016,1100);
  assert.equal(sprintStep.sprint,true,'sprints when aligned toward distant target');
  g.monsters.entries.delete('local');
  const step2=auto.step(.016,1400);
  assert.equal(auto.targetId,'mid','automatically expands scan to find mid-range monster');
  assert.ok(step2.throttle>0);assert.equal(step2.sprint,true);
  g.monsters.entries.delete('mid');
  const step3=auto.step(.016,1800);
  assert.equal(auto.targetId,'far','automatically roams up to roamRadius to find distant monster');
  assert.equal(step3.sprint,true);
  g.monsters.entries.delete('far');
  assert.equal(auto.step(.016,2200).throttle,0);assert.equal(auto.targetId,null);
  g.bike.position.x=AUTO_COMBAT.leashRadius+10;
  const leashed = auto.step(.016,2600);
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
test('auto combat routes around obstacles via waypoints and feeler steering',()=>{
  // Obstacle block spans x in [-2, 2], z in [4, 7]; target is at (0, 14) behind the obstacle.
  const canStand=(x,z)=>!(Math.abs(x)<=2 && z>=4 && z<=7);
  const {g,auto}=setup([{id:'behind-tree',x:0,z:14}],{
    combat:{available:()=>true,canStand,state:{action:null,attackReadyAt:0},request:()=>true},
    autoNavigate:{computeWaypoints:(sx,sz,gx,gz)=>[{x:4,z:5.5},{x:gx,z:gz}]},
  });
  const input=auto.step(.016,1000);
  assert.equal(auto.targetId,'behind-tree');
  assert.ok(input.throttle>0,'navigates around obstacle instead of dropping target');
  assert.ok(input.steer>0,'steers toward detour waypoint');
});
test('ranged auto combat moves around cover for clear LOS instead of firing into wall',()=>{
  const canStand=(x,z)=>!(Math.abs(x)<=2 && z>=3 && z<=5);
  const {auto,calls}=setup([{id:'masked',x:0,z:9}],{
    combat:{available:()=>true,canStand,state:{action:null,attackReadyAt:0},request:kind=>(calls.push(kind),true)},
    autoNavigate:{computeWaypoints:(sx,sz,gx,gz)=>[{x:4,z:4},{x:gx,z:gz}]},
  });
  auto.game.bike.avatarId='scholar';
  auto.game.skills.getAutoCombatSkills=()=>[{slotKey:'slot1',stats:{range:14}}];
  const moveInput=auto.step(.016,1000);
  assert.deepEqual(calls,[],'does not shoot through solid obstacle');
  assert.ok(moveInput.throttle>0,'repositions around obstacle to gain line of sight');
});
test('auto combat avoids chasing over-leveled distant boss when normal monster is available',()=>{
  const {auto}=setup([
    {id:'boss-60',x:0,z:25,isBoss:true,level:60},
    {id:'normal-10',x:0,z:45,isBoss:false,level:10},
  ]);
  auto.step(.016,1000);
  assert.equal(auto.targetId,'normal-10');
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
