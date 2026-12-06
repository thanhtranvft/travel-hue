import {chromium} from 'playwright';
import {createServer} from 'vite';
import {createWorkerAreasMap} from '../../worker/areasData.js';
import {buildRegionMonsterSpawns} from '../../src/core/combat/monsterSpawns.js';
import assert from 'node:assert/strict';
const spawns=buildRegionMonsterSpawns(createWorkerAreasMap().get('quoc-hoc')).map(({id,kind,x,z,zoneTag,level})=>({id,kind,x,z,zoneTag,level}));
const server=await createServer({server:{port:5191,strictPort:true}});await server.listen();
const browser=await chromium.launch({headless:true,executablePath:'C:/Users/Admin/AppData/Local/ms-playwright/chromium-1200/chrome-win64/chrome.exe'});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/src/main.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text())+'\nwindow.__testGame=game;'});});
 await page.goto('http://localhost:5191/',{waitUntil:'networkidle'});
 await page.locator('#entry-create-name').fill('Kiểm tra vùng quái');await page.locator('#entry-create-form button[type=submit]').click();await page.locator('.lobby-cta').last().click();
 await page.locator('#scene-loading').waitFor({state:'hidden',timeout:60000});await page.waitForFunction(()=>window.__testGame?.world?.region);
 const result=await page.evaluate(spawns=>{
   const g=window.__testGame,w=g.world;
   return {region:w.region.id,hospitalObstacles:[[[455.5,133.5],[500.5,133.5],[500.5,156.5],[455.5,156.5]],[[435.5,109.8],[448.2,109.8],[448.2,117],[435.5,117]]].map(r=>r.map(([x,z])=>w.hueHospital.toWorld(x,z))),blocked:spawns.filter(s=>!w.canRide(s.x,s.z,w.groundAt(s.x,s.z,0.25))),bosses:spawns.filter(s=>s.kind.startsWith('boss')).map(s=>({...s,y:w.groundAt(s.x,s.z,0.25)}))};
 },spawns);
 console.log(JSON.stringify(result),errors);
 assert.equal(result.region,'quoc-hoc');assert.deepEqual(result.blocked,[]);assert.deepEqual(errors,[]);
}finally{await browser.close();await server.close();}
