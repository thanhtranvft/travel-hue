import {chromium} from 'playwright';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
const server=await createServer({server:{port:5192,strictPort:true}});await server.listen();
const browser=await chromium.launch({headless:true,executablePath:'C:/Users/Admin/AppData/Local/ms-playwright/chromium-1200/chrome-win64/chrome.exe'});
try{
 const page=await browser.newPage({viewport:{width:1366,height:768}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/src/main.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text())+'\nwindow.__testGame=game;'});});
 await page.goto('http://localhost:5192/',{waitUntil:'networkidle'});
 await page.locator('#entry-create-name').fill('Tự đánh kiểm thử');await page.locator('#entry-create-form button[type=submit]').click();await page.locator('.lobby-cta').last().click();
 await page.locator('#scene-loading').waitFor({state:'hidden',timeout:60000});await page.waitForFunction(()=>window.__testGame?.online?.combatReady);
 const setup=await page.evaluate(()=>{
   const g=window.__testGame;
   g.online.dispose();g.online=null;g.onlinePending=false;g.sessionActive=true;
   g.combat.reset();g.bike.setTransportMode('foot');g.monsters._initSoloSim();
   const mob=g.monsters.sim.monsters.find(m=>m.level===1&&!m.isBoss);
   if(!mob)throw Error('No level 1 monster');
   let start;
   for(let i=0;i<16;i++){
     const a=i*Math.PI/8,p={x:mob.x+Math.sin(a)*5,z:mob.z+Math.cos(a)*5,y:mob.y};
     if(mob.canOccupy(p.x,p.z)&&Array.from({length:21},(_,j)=>({x:p.x+(mob.x-p.x)*j/20,z:p.z+(mob.z-p.z)*j/20})).every(v=>g.combat.canStand(v.x,v.z,p.y))){start=p;break;}
   }
   if(!start)throw Error('No clear approach');
   g.bike.position.set(start.x,start.y,start.z);g.bike.motion.heading=0;
   g.combatStats.hp=g.combatStats.maxHp=100000;
   g.__autoTest={mobId:mob.id,initialHp:mob.hp,melee:0,skills:0,start};
   const request=g.combat.request.bind(g.combat);g.combat.request=(kind)=>{const ok=request(kind);if(ok&&kind==='attack')g.__autoTest.melee++;return ok;};
   const useSkill=g.skills.useSkill.bind(g.skills);g.skills.useSkill=slot=>{const ok=useSkill(slot);if(ok)g.__autoTest.skills++;return ok;};
   return {mobId:mob.id,ready:g.skills.getAutoCombatSkills().length};
 });
 await page.locator('#auto-combat-toggle').click();
 await page.waitForFunction(()=>window.__testGame.__autoTest.skills>0,{timeout:15000});
 await page.waitForFunction(()=>window.__testGame.__autoTest.melee>0,{timeout:15000});
 const damage=await page.waitForFunction(()=>{const g=window.__testGame,t=g.__autoTest,m=g.monsters.sim.monsters.find(m=>m.id===t.mobId);return m.hp<t.initialHp?{hp:m.hp}:false;},null,{timeout:15000});
 const result=await page.evaluate(()=>{
   const g=window.__testGame,t=g.__autoTest,m=g.monsters.sim.monsters.find(m=>m.id===t.mobId);
   return {...t,hp:m.hp,moved:Math.hypot(g.bike.position.x-t.start.x,g.bike.position.z-t.start.z),enabled:g.autoCombat.enabled};
 });
 result.hitHp=(await damage.jsonValue()).hp;
 assert.ok(result.hitHp<result.initialHp,'real monster takes damage');
 await page.keyboard.down('w');await page.waitForTimeout(150);await page.keyboard.up('w');
 assert.equal(await page.locator('#auto-combat-toggle').getAttribute('aria-pressed'),'false');
 const layouts=[];
 for(const size of [{width:844,height:390},{width:390,height:844}]){
   await page.setViewportSize(size);
   const layout=await page.locator('#auto-combat-toggle').evaluate(el=>{const r=el.getBoundingClientRect(),prev=el.previousElementSibling;return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,capture:prev.id,width:r.width,clipped:el.scrollWidth>el.clientWidth};});
   assert.equal(layout.capture,'capture-menu-toggle');assert.ok(layout.x>=0&&layout.right<=size.width&&layout.y>=0&&layout.bottom<=size.height,'mobile button fits');
   assert.equal(layout.clipped,false,'ON/OFF label fully visible');layouts.push(layout);
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify({setup,result,layouts,errors}));
}finally{await browser.close();await server.close();}
