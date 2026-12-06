import config from './monster-zones.json' with { type: 'json' };
import parcels from '../../../../data/world/enclosures/quoc-hoc.json' with { type: 'json' };
import {inside, nearestPoint, project} from '../../../../core/shared/geography/geometry.js';
import {polygonCenter} from '../../../../core/shared/geography/siteAnchors.js';
import {roadWidth} from '../../../../core/world/roadProfile.js';
import {carriagewayClearance} from '../../../../core/world/streetPlacement.js';

const kinds=['wild-cat','black-cat','wild-dog','black-dog','wolf','young-buffalo'];
const campuses=new Map(parcels.properties.filter(p=>p.managedExternally).map(p=>[p.id,p.rings.map(r=>r.map(project))]));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function frontage(area,rings){
  const roads=area.roads.filter(r=>r.tags?.name==='Lê Lợi');
  return rings.flatMap(r=>r.slice(1).map((b,i)=>({x:(r[i].x+b.x)/2,z:(r[i].z+b.z)/2})))
    .map(p=>({p,hit:roads.map(r=>nearestPoint(p,r.points)).sort((a,b)=>a.distance-b.distance)[0]}))
    .filter(e=>e.hit).sort((a,b)=>a.hit.distance-b.hit.distance)[0];
}
function riversideRings(area){
  const rings=[...(area.combatParks||[])];
  for(const road of area.roads.filter(r=>r.tags?.name==='Lê Lợi')) for(let i=1;i<road.points.length;i++){
    const a=road.points[i-1],b=road.points[i],len=distance(a,b); if(len<1)continue;
    const mid={x:(a.x+b.x)/2,z:(a.z+b.z)/2};
    const bank=(area.riverRings||[]).map(r=>nearestPoint(mid,r)).sort((a,b)=>a.distance-b.distance)[0]; if(!bank)continue;
    let nx=-(b.z-a.z)/len,nz=(b.x-a.x)/len;
    if(nx*(bank.x-mid.x)+nz*(bank.z-mid.z)<0){nx=-nx;nz=-nz;}
    const near=roadWidth(road)/2+4,far=Math.min(145,bank.distance+6); if(far<=near)continue;
    rings.push([{x:a.x+nx*near,z:a.z+nz*near},{x:b.x+nx*near,z:b.z+nz*near},{x:b.x+nx*far,z:b.z+nz*far},{x:a.x+nx*far,z:a.z+nz*far}]);
  }
  return rings;
}

// Shared by solo/server. A zone never falls back to another campus or roadside.
export function buildQuocHocMonsterSpawns(area,options,isSafe){
  const spawns=[];
  for(const zone of config.zones){
    const rings=zone.property?campuses.get(zone.property)||[]:riversideRings(area);
    const contains=(x,z)=>rings.some(r=>inside({x,z},r)) && Boolean(zone.property || ![...campuses.values()].flat().some(r=>inside({x,z},r)));
    // Keep the per-frame habitat check light; world/server canStand handles solids.
    const canOccupy=(x,z)=>contains(x,z)&&carriagewayClearance({x,z},area.roads)>=3
      && !config.sceneExclusions.circles.some(c=>distance({x,z},c)<c.radius)
      && !config.sceneExclusions.polygons.some(r=>inside({x,z},r)||nearestPoint({x,z},r).distance<2.6)
      && !(area.riverRings||[]).some(r=>inside({x,z},r)||nearestPoint({x,z},r).distance<2);
    const candidates=[];
    for(const ring of rings){
      const xs=ring.map(p=>p.x),zs=ring.map(p=>p.z);
      for(let x=Math.ceil(Math.min(...xs)/5)*5;x<=Math.max(...xs);x+=5) for(let z=Math.ceil(Math.min(...zs)/5)*5;z<=Math.max(...zs);z+=5)
        if(canOccupy(x,z)&&isSafe(area,x,z,options)) candidates.push({x,z});
    }
    const add=(p,kind,level)=>spawns.push({id:`qh-${zone.id}-${spawns.length+1}`,kind,level,...p,y:options.groundAt?.(p.x,p.z)??0.25,heading:0,zoneTag:zone.id,zoneLabel:zone.label,canOccupy,habitatContains:contains});
    for(const boss of zone.bosses||[]){
      let anchor=area.landmarks.find(l=>l.id===boss.landmark);
      if(boss.anchor==='flagpole'){
        const front=frontage(area,rings);
        if(front){
          const vx=front.p.x-front.hit.x,vz=front.p.z-front.hit.z,len=Math.hypot(vx,vz)||1;
          if(zone.property==='quoc-hoc-school'){
            const statue={x:585.9926923575766,z:-374.803926445244},d=distance(statue,front.p)||1;
            anchor={x:statue.x+(statue.x-front.p.x)/d*9.4,z:statue.z+(statue.z-front.p.z)/d*9.4};
          }else anchor={x:front.p.x+vx/len*144-vz/len,z:front.p.z+vz/len*144+vx/len};
        }
      }
      if(boss.anchor==='interior'){
        const entry=frontage(area,rings)?.p||area.landmarks.find(l=>l.id==='hospital');
        anchor=candidates.slice().sort((a,b)=>distance(b,entry)-distance(a,entry))[0];
      }
      if(!anchor)continue;
      const p=candidates.filter(p=>distance(p,anchor)<=65&&spawns.every(s=>distance(p,s)>14)&&isSafe(area,p.x,p.z,{...options,isBoss:true})).sort((a,b)=>distance(a,anchor)-distance(b,anchor))[0];
      if(p)add(p,boss.kind,boss.level);
    }
    // Farthest-point sampling distributes packs across the whole habitat.
    // Cache nearest distances instead of sorting and measuring every pair again
    // for each spawn; the denser map should not block room joins for seconds.
    const local=spawns.filter(s=>s.zoneTag===zone.id),center=rings[0]&&polygonCenter(rings[0]);
    const ranked=candidates.map(p=>({p,
      clearance:Math.min(...spawns.map(s=>distance(p,s))),
      score:local.length?Math.min(...local.map(s=>distance(p,s))):-distance(p,center)
    }));
    for(let i=0;i<zone.count;i++){
      const nearSpawn=zone.nearSpawn && i<zone.nearSpawn.count;
      let best=null;
      for(const candidate of ranked){
        if(candidate.clearance<=13 || (nearSpawn&&distance(candidate.p,area.spawn)>zone.nearSpawn.radius))continue;
        if(!best||candidate.score>best.score)best=candidate;
      }
      const p=best?.p;
      if(!p)break;
      const level=zone.minLevel+Math.round(i*(zone.maxLevel-zone.minLevel)/Math.max(1,zone.count-1));
      add(p,kinds[i%kinds.length],nearSpawn?Math.min(level,zone.nearSpawn.maxLevel):level);
      for(const candidate of ranked){
        const d=distance(candidate.p,p);
        candidate.clearance=Math.min(candidate.clearance,d);
        candidate.score=!local.length&&i===0?d:Math.min(candidate.score,d);
      }
    }
  }
  return spawns;
}
