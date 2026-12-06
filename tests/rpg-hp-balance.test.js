import test from 'node:test';
import assert from 'node:assert/strict';
import {AVATAR_STAT_PROFILES,computeCharacterStats,calculateCombatDamage} from '../src/core/progression/statsCatalog.js';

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
