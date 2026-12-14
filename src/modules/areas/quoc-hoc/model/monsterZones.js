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
    const gridStep=zone.property?4:5;
    for(const ring of rings){
      const box=polyBox(ring);
      if(!box)continue;
      for(let x=Math.ceil(box.minX/gridStep)*gridStep;x<=box.maxX;x+=gridStep) for(let z=Math.ceil(box.minZ/gridStep)*gridStep;z<=box.maxZ;z+=gridStep){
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
    const add=(p,kind,level,extra={})=>{
      const entry={id:`qh-${zone.id}-${spawns.length+1}`,kind,level,...p,y:options.groundAt?.(p.x,p.z)??0.25,heading:0,zoneTag:zone.id,zoneLabel:zone.label,canOccupy,habitatContains:contains,...extra};
      spawns.push(entry);
      return entry;
    };
    const bossCandidates=candidates.filter(c=>isSafe(area,c.x,c.z,{...options,isBoss:true}));
    let bMinX=Infinity,bMaxX=-Infinity,bMinZ=Infinity,bMaxZ=-Infinity;
    for(let i=0;i<bossCandidates.length;i++){
      const c=bossCandidates[i];
      if(c.x<bMinX)bMinX=c.x;
      if(c.x>bMaxX)bMaxX=c.x;
      if(c.z<bMinZ)bMinZ=c.z;
      if(c.z>bMaxZ)bMaxZ=c.z;
    }
    const nearbySpawns=spawns.filter(s=>s.x>=bMinX-24&&s.x<=bMaxX+24&&s.z>=bMinZ-24&&s.z<=bMaxZ+24);
    const placedBossesInZone=[];
    for(const boss of zone.bosses||[]){
      let anchor=boss.landmark?area.landmarks.find(l=>l.id===boss.landmark):null;
      if(boss.anchor==='flagpole'){
        const front=frontage(area,rings);
        if(front){
          const vx=front.p.x-front.hit.x,vz=front.p.z-front.hit.z,len=Math.hypot(vx,vz)||1;
          if(zone.property==='quoc-hoc-school'){
            const statue={x:585.9926923575766,z:-374.803926445244},d=distance(statue,front.p)||1;
            anchor={x:statue.x+(statue.x-front.p.x)/d*9.4,z:statue.z+(statue.z-front.p.z)/d*9.4};
          }else anchor={x:front.p.x+vx/len*144-vz/len,z:front.p.z+vz/len*144+vx/len};
        }
      }else if(boss.anchor==='interior'){
        const entry=frontage(area,rings)?.p||area.landmarks.find(l=>l.id==='hospital');
        anchor=bossCandidates.slice().sort((a,b)=>distance(b,entry)-distance(a,entry))[0];
      }
      let chosen=null;
      const bossMinSpacingSq=(minSp)=>minSp*minSp;
      if(anchor){
        for(const minSp of [14,10]){
          const mSq=bossMinSpacingSq(minSp);
          let bestAnchorDistSq=Infinity;
          for(let cIdx=0;cIdx<bossCandidates.length;cIdx++){
            const p=bossCandidates[cIdx];
            const adx=p.x-anchor.x,adz=p.z-anchor.z;
            const anchorDistSq=adx*adx+adz*adz;
            if(anchorDistSq>65*65||anchorDistSq>=bestAnchorDistSq)continue;
            let clearAll=true;
            for(let sIdx=0;sIdx<nearbySpawns.length;sIdx++){
              const s=nearbySpawns[sIdx];
              const sdx=p.x-s.x,sdz=p.z-s.z;
              if(sdx*sdx+sdz*sdz<=mSq){clearAll=false;break;}
            }
            if(clearAll){bestAnchorDistSq=anchorDistSq;chosen=p;}
          }
          if(chosen)break;
        }
      }
      if(!chosen){
        const spawnX=area.spawn?.x||0,spawnZ=area.spawn?.z||0;
        for(const minSp of [22,16,13,10]){
          const mSq=bossMinSpacingSq(minSp);
          let best=null;
          let bestScore=-Infinity;
          for(let cIdx=0;cIdx<bossCandidates.length;cIdx++){
            const c=bossCandidates[cIdx];
            const cx=c.x,cz=c.z;
            let nearestExisting=Infinity;
            let clearAll=true;
            for(let sIdx=0;sIdx<nearbySpawns.length;sIdx++){
              const s=nearbySpawns[sIdx];
              const dx=cx-s.x,dz=cz-s.z;
              const dSq=dx*dx+dz*dz;
              if(dSq<=mSq){clearAll=false;break;}
              if(dSq<nearestExisting && s.zoneTag===zone.id) nearestExisting=dSq;
            }
            if(!clearAll)continue;
            const score=placedBossesInZone.length?nearestExisting:-((cx-spawnX)**2+(cz-spawnZ)**2)*0.001;
            if(score>bestScore){bestScore=score;best=c;}
          }
          if(best){chosen=best;break;}
        }
      }
      if(chosen){
        const added=add(chosen,boss.kind,boss.level);
        placedBossesInZone.push(added);
        nearbySpawns.push(added);
      }
    }

    // Group small monsters into packs of ~10 around well-spaced pack anchors inside the habitat.
    const packSize=Math.max(5,Number(zone.packSize)||10);
    const totalSmall=Math.max(0,Number(zone.count)||0);
    const packTargets=[];
    let remaining=totalSmall;
    while(remaining>0){
      const size=Math.min(packSize,remaining);
      packTargets.push(size);
      remaining-=size;
    }
    const nearRadiusSq=zone.nearSpawn?zone.nearSpawn.radius*zone.nearSpawn.radius:0;
    const nearAnchorRadiusSq=zone.nearSpawn?Math.max(40,zone.nearSpawn.radius-30)**2:0;
    const nearPackQuota=zone.nearSpawn?Math.min(packTargets.length,Math.max(1,Math.round(zone.nearSpawn.count/packSize))):0;
    const packAnchors=[];
    const center=rings[0]&&polygonCenter(rings[0]);
    const localBosses=spawns.filter(s=>s.zoneTag===zone.id);
    const smallUsed=[];
    const anchorPool=candidates.filter(c=>localBosses.every(b=>distSq(c,b)>=10*10));
    for(let pIdx=0;pIdx<packTargets.length;pIdx++){
      const wantNear=Boolean(zone.nearSpawn && pIdx<nearPackQuota);
      let anchor=null;
      for(const minAnchorDist of [26,18,12,6]){
        const minASq=minAnchorDist*minAnchorDist;
        let best=null;
        let bestScore=-Infinity;
        for(let cIdx=0;cIdx<anchorPool.length;cIdx++){
          const c=anchorPool[cIdx];
          if(wantNear && distSq(c,area.spawn)>nearAnchorRadiusSq)continue;
          if(packAnchors.some(a=>distSq(c,a)<minASq))continue;
          let minSq=Infinity;
          for(let aIdx=0;aIdx<packAnchors.length;aIdx++){
            const dSq=distSq(c,packAnchors[aIdx]);
            if(dSq<minSq)minSq=dSq;
          }
          for(let bIdx=0;bIdx<localBosses.length;bIdx++){
            const dSq=distSq(c,localBosses[bIdx]);
            if(dSq<minSq)minSq=dSq;
          }
          const score=Number.isFinite(minSq)?minSq:(center?-distSq(c,center):0);
          if(score>bestScore){bestScore=score;best=c;}
        }
        if(best){anchor=best;break;}
      }
      if(!anchor)continue;
      packAnchors.push(anchor);
      const packId=`qh-${zone.id}-pack-${pIdx+1}`;
      const size=packTargets[pIdx];
      const basePackLevel=zone.minLevel+Math.round((pIdx/Math.max(1,packTargets.length-1))*(zone.maxLevel-zone.minLevel));
      const packKindBase=pIdx*3;
      const nearby=[];
      for(let cIdx=0;cIdx<candidates.length;cIdx++){
        const c=candidates[cIdx];
        const dx=c.x-anchor.x,dz=c.z-anchor.z;
        if(dx<-32||dx>32||dz<-32||dz>32)continue;
        const dSq=dx*dx+dz*dz;
        if(dSq>1024)continue;
        if(wantNear && distSq(c,area.spawn)>nearRadiusSq)continue;
        nearby.push({c,dSq});
      }
      nearby.sort((a,b)=>a.dSq-b.dSq);
      let placedInPack=0;
      const fillFromList=(list, allowOverlap=false)=>{
        const dists=allowOverlap?[3.2,2.2,1.5,0]:[3.2,2.2,1.5];
        for(const minSelfDist of dists){
          const minSelfSq=minSelfDist*minSelfDist;
          const minBossSq=(minSelfDist>=2.2?7:5)**2;
          for(let nIdx=0;nIdx<list.length && placedInPack<size;nIdx++){
            const p=list[nIdx].c;
            if(localBosses.some(b=>distSq(p,b)<minBossSq))continue;
            if(minSelfSq>0 && smallUsed.some(m=>distSq(p,m)<minSelfSq))continue;
            const levelSpread=((placedInPack%3)-1);
            let lvl=Math.max(zone.minLevel,Math.min(zone.maxLevel,basePackLevel+levelSpread));
            if(wantNear && zone.nearSpawn?.maxLevel) lvl=Math.min(lvl,zone.nearSpawn.maxLevel);
            const mob=add(p,kinds[(packKindBase+placedInPack)%kinds.length],lvl,{packId});
            smallUsed.push(mob);
            placedInPack++;
          }
          if(placedInPack>=size)break;
        }
      };
      fillFromList(nearby, false);
      if(placedInPack<size){
        const wider=[];
        for(let cIdx=0;cIdx<candidates.length;cIdx++){
          const c=candidates[cIdx];
          const dx=c.x-anchor.x,dz=c.z-anchor.z;
          const dSq=dx*dx+dz*dz;
          if(dSq>48*48)continue;
          if(wantNear && distSq(c,area.spawn)>nearRadiusSq)continue;
          wider.push({c,dSq});
        }
        wider.sort((a,b)=>a.dSq-b.dSq);
        fillFromList(wider, true);
      }
    }
  }
  if(canCacheDefault){
    defaultTemplateCache.set(area,{sig,spawns:spawns.map(s=>({...s}))});
  }
  return spawns;
}
