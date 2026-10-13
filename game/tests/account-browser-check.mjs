import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile} from 'node:fs/promises';
import {launchBrowser,setup,begin,state,setAim,fire,ready} from './browser-helpers.mjs';
const routes=JSON.parse(await readFile(new URL('./room-routes.json',import.meta.url)));
const browser=await launchBrowser(),errors=[],checks=[];
try{
 const {page:p}=await setup(browser,{viewport:{width:375,height:812},gameRoom:'drop',reducedMotion:'reduce'},errors);
 await p.waitForFunction(()=>!document.querySelector('#board-note').textContent.startsWith('Loading scores'));
 assert.equal(await p.locator('#timer-left').textContent(),'2:00');assert(await p.locator('#hat-halo').isDisabled());assert(await p.locator('#cabinet-midnight').isDisabled());
 await p.waitForTimeout(350);assert.equal((await state(p)).timer.elapsedMs,0);
 let id; p.on('request',r=>{if(r.url().endsWith('/api/clock')&&r.postDataJSON()?.action==='start')id=r.postDataJSON().id;});
 await begin(p);await p.waitForFunction(()=>document.querySelector('#timer-left').getAttribute('aria-label').includes('Aiming'));
 await p.waitForTimeout(150);assert((await state(p)).timer.elapsedMs>0);
 for(const aim of routes.drop.aims){await setAim(p,aim);await fire(p);await ready(p);}
 assert.equal((await state(p)).outcome,'won');assert((await p.locator('#win-time').textContent()).includes('target 2:00'));
 await p.locator('#score-signin').click();await p.waitForFunction(()=>!document.querySelector('#board-note').textContent.startsWith('Loading scores')&&!document.querySelector('#remove-score').hidden);
 await p.waitForFunction(()=>document.querySelector('#history-list').textContent.includes('Drop Room'));
 assert(!(await p.locator('#hat-halo').isDisabled()));await p.locator('#hat-halo').click();await p.locator('#cabinet-midnight').click();
 await p.waitForFunction(()=>document.querySelector('#account-note').textContent.startsWith('Progress saved.'));
 const {page:q,context:second}=await setup(browser,{gameRoom:'drop',reducedMotion:'reduce'},errors);
 await second.addCookies([{name:'__dotfall_preview',value:'1',url:'http://127.0.0.1:4173/'}]);await q.reload();
 await q.waitForFunction(()=>document.querySelector('#account-note').textContent.startsWith('Progress saved.'));
 assert.equal(await q.locator('#hat-halo').getAttribute('aria-pressed'),'true');assert.equal(await q.locator('#arena').getAttribute('data-theme'),'midnight');
 assert((await q.locator('#history-list').textContent()).includes('Drop Room'));assert(!(await q.locator('#room-bank').isDisabled()));
 checks.push('guest clock starts on first pull','guest timed win survives sign-in and enters history','member cosmetics gated','cloud progress and wardrobe restore in a second browser');
 // Modify only the ignored loopback database to exercise overtime without a two-minute sleep.
 let clockId;q.on('request',r=>{if(r.url().endsWith('/api/clock')&&r.postDataJSON()?.action==='start')clockId=r.postDataJSON().id;});
 await begin(q);await q.waitForTimeout(250);assert(clockId);
 const sqlite=new DatabaseSync('.local/preview.sqlite');sqlite.prepare('UPDATE play_clocks SET elapsed_ms=120001 WHERE id=?').run(clockId);sqlite.close();
 for(const aim of routes.drop.aims){await setAim(q,aim);await fire(q);await ready(q);}
 assert.equal((await state(q)).outcome,'won');assert((await q.locator('#win-time').textContent()).includes('Over time'));
 assert.equal(await q.locator('.win-stars').getAttribute('aria-label'),'2 stars');
 await q.waitForFunction(()=>document.querySelector('#win-ranking').textContent.includes('not ranked'));
 assert((await q.locator('#history-list').textContent()).includes('personal result'));
 checks.push('overtime can finish, caps gold and stays out of ranking while entering private history');
 await q.locator('#signout').click();await q.waitForFunction(()=>document.querySelector('#signin').hidden===false);
 assert(await q.locator('#hat-halo').isDisabled());assert.equal(await q.locator('#personal-history').isVisible(),false);assert.notEqual(await q.locator('#arena').getAttribute('data-theme'),'midnight');
 checks.push('sign-out restores guest progress without leaking account history or member wardrobe');
 const {page:r}=await setup(browser,{gameRoom:'drop',reducedMotion:'reduce'},errors);await r.context().addCookies([{name:'__dotfall_preview',value:'1',url:'http://127.0.0.1:4173/'}]);
 await r.route('**/api/profile',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Cloud unavailable'})}));await r.reload();
 await r.waitForFunction(()=>document.querySelector('#account-note').textContent.includes('unavailable'));
 await begin(r);assert.equal((await state(r)).outcome,'playing');assert(await r.locator('#sync-progress').isVisible());
 await r.unroute('**/api/profile');await r.locator('#sync-progress').click();await r.waitForFunction(()=>document.querySelector('#account-note').textContent.startsWith('Progress saved.'));
 checks.push('cloud failure leaves play available and recovers on retry');
 assert.deepEqual(errors,[]);await p.screenshot({path:'artifacts/account-phone.png',fullPage:true});
 const report={checks,errors};await writeFile('artifacts/account-browser-report.json',JSON.stringify(report,null,2));console.log(report);
}finally{await browser.close();}
