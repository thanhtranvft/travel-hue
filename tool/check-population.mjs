import {createWorkerAreasMap} from '../worker/areasData.js';
import {buildRegionMonsterSpawns} from '../src/core/combat/monsterSpawns.js';
import {getMonsterSpec} from '../src/core/combat/monstersCatalog.js';
const spawns=buildRegionMonsterSpawns(createWorkerAreasMap().get('quoc-hoc'));
console.log(JSON.stringify({total:spawns.length,counts:Object.fromEntries([...new Set(spawns.map(s=>s.zoneTag))].map(id=>[id,spawns.filter(s=>s.zoneTag===id&&!getMonsterSpec(s.kind).isBoss).length]))}));
