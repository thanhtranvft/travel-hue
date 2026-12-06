import {chromium} from 'playwright';
import {createServer} from 'vite';
const server=await createServer({server:{port:5194,strictPort:true}});await server.listen();
const browser=await chromium.launch({headless:true,executablePath:'C:/Users/Admin/AppData/Local/ms-playwright/chromium-1200/chrome-win64/chrome.exe'});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/src/main.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text())+'\nwindow.__testGame=game;'});});
 await page.goto('http://localhost:5194/',{waitUntil:'networkidle'});await page.locator('#entry-create-name').fill('Kiểm tra vị trí');await page.locator('#entry-create-form button[type=submit]').click();await page.locator('.lobby-cta').last().click();
 await page.locator('#scene-loading').waitFor({state:'hidden',timeout:60000});await page.waitForFunction(()=>window.__testGame?.online?.combatReady);
 await page.evaluate(()=>{
  const g=window.__testGame;g.__positionTrace=[];
  const apply=g.online.applyPose.bind(g.online);g.online.applyPose=(p,snap)=>{g.__positionTrace.push({type:'applyPose',from:{...g.bike.position},to:p,snap,stack:new Error().stack.split('\n').slice(1,4)});return apply(p,snap);};
  for(const key of ['reset','travelTo','setPose']){const fn=g[key].bind(g);g[key]=(...args)=>{g.__positionTrace.push({type:key,args,stack:new Error().stack});return fn(...args);};}
 });
 await page.keyboard.down('w');await page.waitForTimeout(8000);await page.keyboard.up('w');
 await page.keyboard.press('Shift');await page.waitForTimeout(600);await page.keyboard.press('j');await page.waitForTimeout(900);
 await page.locator('#auto-combat-toggle').click();await page.waitForTimeout(6000);
 console.log(JSON.stringify(await page.evaluate(()=>{const g=window.__testGame;return {p:{...g.bike.position},hp:g.combatStats.hp,trace:g.__positionTrace,status:g.online?.client.status,ready:g.online?.combatReady};})),errors);
}finally{await browser.close();await server.close();}
