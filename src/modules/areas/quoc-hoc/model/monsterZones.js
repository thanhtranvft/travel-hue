import config from './monster-zones.json' with { type: 'json' };
import parcels from '../../../../data/world/enclosures/quoc-hoc.json' with { type: 'json' };
import {anySegmentWithin, insideBoxed, nearestPoint, polyBox, polyHits, project} from '../../../../core/shared/geography/geometry.js';
import {polygonCenter} from '../../../../core/shared/geography/siteAnchors.js';
import {isFootway, roadWidth} from '../../../../core/world/roadProfile.js';
import {carriagewayWithin} from '../../../../core/world/streetPlacement.js';

const kinds=['wild-cat','black-cat','wild-dog','black-dog','wolf','young-buffalo'];
const campuses=new Map(parcels.properties.filter(p=>p.managedExternally).map(p=>[p.id,p.rings.map(r=>r.map(project))]));
const allCampusRings=[...campuses.values()].flat();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const distSq=(a,b)=>{const dx=a.x-b.x,dz=a.z-b.z;return dx*dx+dz*dz;};
const defaultTemplateCache=new WeakMap();
const CELL=32;
function buildRoadBuckets(roads){
  const buckets=new Map();
  let stamp=0;
  const dedup=[];
  for(let i=0;i<roads.length;i++){
    const road=roads[i];
    if(isFootway(road)||!Array.isArray(road.points)||road.points.length<2)continue;
    const box=polyBox(road.points);
    if(!box)continue;
    const reach=roadWidth(road)/2+3;
    const entry={points:road.points,reach,minX:box.minX-reach,maxX:box.maxX+reach,minZ:box.minZ-reach,maxZ:box.maxZ+reach,stamp:0};
    const gx0=Math.floor(entry.minX/CELL),gx1=Math.floor(entry.maxX/CELL);
    const gz0=Math.floor(entry.minZ/CELL),gz1=Math.floor(entry.maxZ/CELL);
    for(let gx=gx0;gx<=gx1;gx++) for(let gz=gz0;gz<=gz1;gz++){
      const key=gx*65536+gz;
      let list=buckets.get(key);
      if(!list){list=[];buckets.set(key,list);}
      list.push(entry);
    }
  }
  return (pt)=>{
    const list=buckets.get(Math.floor(pt.x/CELL)*65536+Math.floor(pt.z/CELL));
    if(!list)return false;
    stamp++;
    dedup.length=0;
    for(let i=0;i<list.length;i++){
      const r=list[i];
      if(r.stamp===stamp)continue;
      r.stamp=stamp;
      if(pt.x<r.minX||pt.x>r.maxX||pt.z<r.minZ||pt.z>r.maxZ)continue;
      if(anySegmentWithin(pt,r.points,r.reach))return true;
    }
    return false;
  };
}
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
export function buildQuocHocMonsterSpawns(area,options={},isSafe){
  const canCacheDefault=!options?.groundAt
    && !options?.extraCanPlace
    && typeof options?.roadClearance!=='number'
    && typeof options?.riverClearance!=='number'
    && typeof options?.buildingClearance!=='number'
    && typeof options?.barrierClearance!=='number'
    && typeof options?.spawnClearance!=='number'
    && typeof options?.edgeClearance!=='number'
    && isSafe?.name==='isSafeMonsterPoint';
  const sig=canCacheDefault
    ? `${area.roads?.length||0}:${area.riverRings?.length||0}:${area.combatBuildings?.length||0}:${area.combatParks?.length||0}:${area.spawn?.x||0},${area.spawn?.z||0}`
    : null;
  if(canCacheDefault){
    const hit=defaultTemplateCache.get(area);
    if(hit && hit.sig===sig) return hit.spawns.map(s=>({...s}));
  }

  const spawns=[];
  const riverRings=area.riverRings||[];
  const exclCircles=config.sceneExclusions.circles||[];
  const exclPolygons=config.sceneExclusions.polygons||[];
  const cachedRiverside=riversideRings(area);
  const canFastSkip=typeof options?.roadClearance!=='number'&&typeof options?.riverClearance!=='number';
  const safeOpts=canFastSkip?{...options,_skipRoadClearance:true,_skipRiverClearance:true}:options;
  const hitsRoad3=buildRoadBuckets(area.roads||[]);
  for(const zone of config.zones){
    const rings=zone.property?campuses.get(zone.property)||[]:cachedRiverside;
    const contains=(x,z)=>{
      const pt={x,z};
      if(!rings.some(r=>insideBoxed(pt,r)))return false;
      return Boolean(zone.property || !allCampusRings.some(r=>insideBoxed(pt,r)));
    };
    // Keep the per-frame habitat check light; world/server canStand handles solids.
    const canOccupy=(x,z)=>{
      const pt={x,z};
      return contains(x,z)
        && !exclCircles.some(c=>distSq(pt,c)<c.radius*c.radius)
        && !exclPolygons.some(r=>polyHits(pt,r,2.6))
        && !hitsRoad3(pt)
        && !riverRings.some(r=>polyHits(pt,r,2));
    };
    const candidates=[];
    const seen=new Set();
    for(const ring of rings){
      const box=polyBox(ring);
      if(!box)continue;
      for(let x=Math.ceil(box.minX/5)*5;x<=box.maxX;x+=5) for(let z=Math.ceil(box.minZ/5)*5;z<=box.maxZ;z+=5){
        const key=x*131072+z;
        if(seen.has(key))continue;
        seen.add(key);
        const pt={x,z};
        if(!insideBoxed(pt,ring))continue;
        if(!zone.property && allCampusRings.some(r=>insideBoxed(pt,r)))continue;
        if(exclCircles.some(c=>distSq(pt,c)<c.radius*c.radius))continue;
        if(exclPolygons.some(r=>polyHits(pt,r,2.6)))continue;
        if(hitsRoad3(pt))continue;
        if(riverRings.some(r=>polyHits(pt,r,2)))continue;
        if(isSafe(area,x,z,safeOpts)) candidates.push({x,z});
      }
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
      const p=candidates.filter(p=>distSq(p,anchor)<=65*65&&spawns.every(s=>distSq(p,s)>14*14)&&isSafe(area,p.x,p.z,{...options,isBoss:true})).sort((a,b)=>distSq(a,anchor)-distSq(b,anchor))[0];
      if(p)add(p,boss.kind,boss.level);
    }
    // Farthest-point sampling distributes packs across the whole habitat.
    // Track nearest squared distances and prune depleted candidates with swap-and-pop.
    const local=spawns.filter(s=>s.zoneTag===zone.id),center=rings[0]&&polygonCenter(rings[0]);
    const active=[];
    for(let cIdx=0;cIdx<candidates.length;cIdx++){
      const p=candidates[cIdx];
      let clearanceSq=Infinity;
      for(let sIdx=0;sIdx<spawns.length;sIdx++){
        const dSq=distSq(p,spawns[sIdx]);
        if(dSq<clearanceSq)clearanceSq=dSq;
      }
      if(clearanceSq<=169)continue;
      let scoreSq;
      if(local.length){
        scoreSq=Infinity;
        for(let lIdx=0;lIdx<local.length;lIdx++){
          const dSq=distSq(p,local[lIdx]);
          if(dSq<scoreSq)scoreSq=dSq;
        }
      }else{
        scoreSq=-distSq(p,center);
      }
      active.push({p,clearanceSq,scoreSq});
    }
    const nearRadiusSq=zone.nearSpawn?zone.nearSpawn.radius*zone.nearSpawn.radius:0;
    for(let i=0;i<zone.count;i++){
      const nearSpawn=zone.nearSpawn && i<zone.nearSpawn.count;
      let best=null;
      for(let cIdx=0;cIdx<active.length;cIdx++){
        const candidate=active[cIdx];
        if(nearSpawn&&distSq(candidate.p,area.spawn)>nearRadiusSq)continue;
        if(!best||candidate.scoreSq>best.scoreSq)best=candidate;
      }
      const p=best?.p;
      if(!p)break;
      const level=zone.minLevel+Math.round(i*(zone.maxLevel-zone.minLevel)/Math.max(1,zone.count-1));
      add(p,kinds[i%kinds.length],nearSpawn?Math.min(level,zone.nearSpawn.maxLevel):level);
      const isFirstLocal=!local.length&&i===0;
      for(let cIdx=active.length-1;cIdx>=0;cIdx--){
        const candidate=active[cIdx];
        const dSq=distSq(candidate.p,p);
        if(dSq<=169){
          active[cIdx]=active[active.length-1];
          active.pop();
          continue;
        }
        if(dSq<candidate.clearanceSq)candidate.clearanceSq=dSq;
        if(isFirstLocal||dSq<candidate.scoreSq)candidate.scoreSq=dSq;
      }
    }
  }
  if(canCacheDefault){
    defaultTemplateCache.set(area,{sig,spawns:spawns.map(s=>({...s}))});
  }
  return spawns;
}
