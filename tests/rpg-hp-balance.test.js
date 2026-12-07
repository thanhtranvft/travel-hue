import test from 'node:test';
import assert from 'node:assert/strict';
import {AVATAR_STAT_PROFILES,computeCharacterStats,calculateCombatDamage} from '../src/core/progression/statsCatalog.js';
import {CombatStatsController} from '../src/core/world/CombatStatsController.js';
import {Room} from '../server/Room.js';
import {createWorkerAreasMap} from '../worker/areasData.js';

test('every class survives two same-level critical skill hits across the level curve',()=>{
  for(const level of [1,10,30,60,99]){
    for(const avatarId of Object.keys(AVATAR_STAT_PROFILES)){
      const defenderStats=computeCharacterStats({avatarId,level});
      for(const attackerId of Object.keys(AVATAR_STAT_PROFILES)){
        const attackerStats=computeCharacterStats({avatarId:attackerId,level});
        const hit=calculateCombatDamage({attackerStats,defenderStats,isSkill:true,rawMultiplier:2,critRoll:0});
        assert.ok(defenderStats.maxHp>hit.damage*2,`${avatarId} Lv${level} vs ${attackerId}: ${hit.damage}/${defenderStats.maxHp}`);
      }
      assert.ok(computeCharacterStats({avatarId,level:Math.min(99,level+1)}).maxHp>=defenderStats.maxHp);
    }
  }
});

test('character restores 100% HP on level up both locally and in server Room',()=>{
  const fakeGame={bike:{avatarId:'boy',position:{x:0,y:0,z:0},motion:{speed:0}}};
  const stats=new CombatStatsController(fakeGame,{now:()=>5000});
  stats.syncProfile({level:1});
  stats.hp=12;
  stats.koUntil=9000;
  stats.syncProfile({level:2});
  assert.equal(stats.hp,stats.maxHp);
  assert.equal(stats.koUntil,0);

  const areas=createWorkerAreasMap();
  const room=new Room(areas,{now:()=>10000});
  const sent=[];
  const p={
    id:'p1',
    accountId:'acc-1',
    name:'Tester',
    avatar:'boy',
    region:'quoc-hoc',
    gameMode:'tour',
    x:0,y:0.25,z:0,
    accountLevel:1,
    accountExp:0,
    accountCoins:0,
    accountCharacters:[{avatarId:'boy',level:1,exp:0,coins:0,unlocked:true}],
    accountSkills:[],
    accountGearByAvatar:{},
    send(msg){sent.push(msg);},
  };
  room.syncPlayerCombatStats(p,{resetHp:true});
  p.hp=15;
  p.koUntil=14000;
  const res=room.grantProgression(p,{exp:150,coins:10,source:'monster'});
  assert.equal(res.levelUp,true);
  assert.equal(p.hp,p.maxHp);
  assert.equal(p.koUntil,0);
  const syncMsg=sent.findLast((m)=>m.type==='stats_sync');
  assert.ok(syncMsg && syncMsg.hp===syncMsg.maxHp);
});
