import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkerAreasMap} from '../worker/areasData.js';
import {buildRegionMonsterSpawns,isSafeMonsterPoint} from '../src/core/combat/monsterSpawns.js';
import {MonsterWorldSim} from '../src/core/combat/monsterAI.js';
import {getMonsterSpec} from '../src/core/combat/monstersCatalog.js';
import config from '../src/modules/areas/quoc-hoc/model/monster-zones.json' with {type:'json'};
import parcels from '../src/data/world/enclosures/quoc-hoc.json' with {type:'json'};
import {inside,project} from '../src/core/shared/geography/geometry.js';
import {carriagewayClearance} from '../src/core/world/streetPlacement.js';

const area=createWorkerAreasMap().get('quoc-hoc');
const spawns=buildRegionMonsterSpawns(area);
test('Quốc tế – Tràng Tiền: exact habitat populations, 10-monster packs and 50 bosses',()=>{
  assert.equal(spawns.length,320);
  const packCounts=new Map();
  for(const zone of config.zones){
    const list=spawns.filter(s=>s.zoneTag===zone.id);
    const smalls=list.filter(s=>!getMonsterSpec(s.kind).isBoss);
    const bosses=list.filter(s=>getMonsterSpec(s.kind).isBoss);
    assert.equal(smalls.length,zone.count,zone.id);
    for(const s of smalls){
      assert.ok(s.packId,`${zone.id}: small monster must belong to a pack`);
      packCounts.set(s.packId,(packCounts.get(s.packId)||0)+1);
    }
    if(zone.nearSpawn){
      const nearby=smalls.filter(s=>Math.hypot(s.x-area.spawn.x,s.z-area.spawn.z)<=zone.nearSpawn.radius&&s.level<=zone.nearSpawn.maxLevel);
      assert.ok(nearby.length>=zone.nearSpawn.count,'starter riverside park has dense low-level monsters');
    }
    assert.deepEqual(bosses.map(s=>s.level),(zone.bosses||[]).map(b=>b.level),zone.id);
    for(const s of smalls) assert.ok(s.level>=zone.minLevel&&s.level<=zone.maxLevel,zone.id);
    if(zone.property){
      const rings=parcels.properties.find(p=>p.id===zone.property).rings.map(r=>r.map(project));
      for(const s of list)assert.ok(rings.some(r=>inside(s,r)),`${zone.id}: actual parcel`);
    }
    for(const s of list){
      assert.ok(s.canOccupy(s.x,s.z));
      assert.ok(isSafeMonsterPoint(area,s.x,s.z,{isBoss:getMonsterSpec(s.kind).isBoss}));
      assert.ok(carriagewayClearance(s,area.roads)>=3);
    }
  }
  assert.equal(packCounts.size,27);
  for(const [packId,count] of packCounts.entries()){
    assert.equal(count,10,`${packId} should contain 10 monsters`);
  }
  for(const [kind,id] of [['boss-cow','ben-trang-cafe'],['boss-tiger','fountain-park'],['boss-buffalo','wooden-walk']]){
    const boss=spawns.find(s=>s.kind===kind&&s.zoneTag==='park-riverside'&&s.level===10),lm=area.landmarks.find(l=>l.id===id);
    assert.ok(Math.hypot(boss.x-lm.x,boss.z-lm.z)<30,id);
  }
});

test('Quốc tế – Tràng Tiền: patrol, chase and lunge cannot enter roads or leave campus',()=>{
  const sim=new MonsterWorldSim(spawns,{now:0,rng:()=>0.7});
  const canStand=(x,z)=>isSafeMonsterPoint(area,x,z,{spawnClearance:0,edgeClearance:0,buildingClearance:0.55,barrierClearance:0.45,riverClearance:1,roadClearance:0.75});
  for(let step=1;step<=160;step++){
    const now=step*250;
    const players=sim.monsters.map((m,i)=>({id:`p${i}`,x:m.homeX+12*Math.sin(step/7),z:m.homeZ+12*Math.cos(step/7),y:0.25,hp:10000,stance:'foot',ready:true}));
    sim.tick(now,0.25,players,{canStand});
    for(const m of sim.monsters)assert.ok(m.canOccupy(m.x,m.z),`${m.id} escaped at ${now}`);
  }
  const mob=sim.monsters.find(m=>m.zoneTag==='school-quoc-hoc');
  const road=area.roads.find(r=>r.tags?.name==='Lê Lợi');
  const target={id:'road-player',...road.points[0],hp:10000,stance:'foot',ready:true};
  mob.targetId=target.id;
  assert.equal(sim._selectChaseTarget(mob,getMonsterSpec(mob.kind),[target],new Map([[target.id,target]])),null);
  mob.attackSpec={id:'test-charge',shape:'line',range:500};mob.heading=0;
  sim._resolveAttack(mob,[],50000,{canStand});
  assert.ok(mob.canOccupy(mob.x,mob.z),'charge stays in school');
});
