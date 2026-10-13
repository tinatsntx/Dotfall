import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {launchBrowser,setup,state,setAim,fire,ready,begin} from './browser-helpers.mjs';
const routes=JSON.parse(await readFile(new URL('./room-routes.json',import.meta.url))),browser=await launchBrowser(),checks=[],errors=[];
try{
 const {page:p,context}=await setup(browser,{gameRoom:'drop',viewport:{width:375,height:812},reducedMotion:'reduce'},errors);
 const actions=[],events=[];p.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/clock'))actions.push(r.postDataJSON().action);if(r.method()==='POST'&&r.url().endsWith('/api/activity'))events.push(r.postDataJSON());});
 const stats=()=>p.evaluate(async()=>{const r=await fetch('/api/activity?room=drop&version=5-timed');return r.json();});
 await p.waitForFunction(()=>!document.querySelector('#activity-summary').textContent.startsWith('Loading'));const initial=await stats();
 await p.locator('#open-leaderboard').click();assert(await p.locator('#leaderboard-dialog').isVisible());
 assert.match(await p.locator('#scores-timer-note').textContent(),/first pull/);assert.equal((await state(p)).timer.started,false);assert.equal(events.length,0);
 await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>document.activeElement.id),'open-leaderboard');
 await begin(p);await setAim(p,routes.drop.aims[0]);assert.equal((await state(p)).timer.started,true);assert.equal(events.length,0);
 const before=(await state(p)).timer.elapsedMs;await p.locator('#open-leaderboard').click();await p.waitForTimeout(1100);
 assert.match(await p.locator('#scores-timer-note').textContent(),/continues while you browse/);assert((await state(p)).timer.elapsedMs>=before+1000);
 await p.keyboard.press('ArrowDown');assert.equal((await state(p)).shotsUsed,0);
 const blocked=await p.evaluate(async()=>{try{await window.tools.get('launch_dotfall_shot').execute({power:50});return false;}catch{return true;}});assert(blocked);
 assert(!actions.includes('pause'));assert(!actions.includes('resume'));await p.locator('#close-leaderboard').click();
 await p.locator('#board').focus();await fire(p);await ready(p);await p.waitForFunction(()=>document.querySelector('#activity-summary').textContent.includes('started'));
 assert.equal((await stats()).starts,initial.starts+1);assert.equal((await stats()).completions,initial.completions);
 await setAim(p,routes.drop.aims[1]);await fire(p);await ready(p);assert.equal((await state(p)).outcome,'won');assert.equal((await state(p)).score,80);
 await p.waitForFunction(async n=>(await (await fetch('/api/activity?room=drop&version=5-timed')).json()).completions===n,initial.completions+1);
 await p.reload();await p.waitForTimeout(300);assert.equal((await stats()).starts,initial.starts+1);assert.equal((await stats()).completions,initial.completions+1);
 await context.addCookies([{name:'__dotfall_preview',value:'1',url:'http://127.0.0.1:4173/'}]);await p.reload();await p.waitForFunction(()=>document.querySelector('#signin').hidden);assert.equal((await stats()).starts,initial.starts+1);
 checks.push('score view before play produces no clock/activity','browsing retains elapsed aiming time and blocks hidden shots','Escape restores trigger focus','guest launch/win counted once and reload/sign-in add no rounds');
 await p.route('**/api/leaderboard?**',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({top:[{rank:1,name:'Example A.',score:320,shotsLeft:8},{rank:2,name:'Example B.',score:160,shotsLeft:6},{rank:3,name:'Example C.',score:80,shotsLeft:4}],personal:null,total:3})}));
 for(const width of [320,375,1280]){
  await p.setViewportSize({width,height:width===1280?900:812});await p.locator('#open-leaderboard').click();await p.waitForFunction(()=>document.querySelectorAll('#leaderboard-body tr').length===3);
  assert.equal(await p.locator('#top-three li').count(),3);assert.equal(await p.locator('#top-three li strong').first().textContent(),'320');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const dialog=await p.locator('#leaderboard-dialog').boundingBox();assert(dialog.x>=0&&dialog.x+dialog.width<=width);assert(dialog.height<=812||width===1280);
  await p.screenshot({path:`artifacts/community-scores-${width}.png`});await p.locator('#close-leaderboard').click();
  const button=await p.locator('#open-leaderboard').boundingBox(),score=await p.locator('#score').boundingBox();assert(Math.abs(button.y-score.y)<45);assert(button.height>=44);
  const compact=await p.locator('.community-strip').boundingBox(),tray=await p.locator('#tray').boundingBox();assert(compact.y>=tray.y+tray.height-1&&compact.y<=tray.y+tray.height+20);
  await p.screenshot({path:`artifacts/community-board-${width}.png`,fullPage:true});
 }
 checks.push('top three adjacent to board; prominent 44px score button','320/375/1280px: dialog and page have no horizontal overflow');
 await p.locator('#mode-endless').click();await p.locator('#open-leaderboard').click();assert.match(await p.locator('#leaderboard-room').textContent(),/Endless/);assert.equal(await p.locator('#leaderboard-left').textContent(),'Shots');assert.match(await p.locator('#scores-timer-note').textContent(),/no time limit/);await p.locator('#close-leaderboard').click();
 await p.locator('#mode-daily').click();await p.locator('#open-leaderboard').click();assert.match(await p.locator('#leaderboard-room').textContent(),/\d{4}-\d{2}-\d{2}/);await p.locator('#close-leaderboard').click();
 await p.unroute('**/api/leaderboard?**');await p.route('**/api/leaderboard?**',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Scores unavailable.'})}));await p.route('**/api/activity?**',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));
 await p.locator('#open-leaderboard').click();await p.waitForFunction(()=>document.querySelector('#top-three-note').textContent==='Scores unavailable.');assert.equal(await p.locator('#top-three li').count(),0);await p.waitForFunction(()=>document.querySelector('#activity-summary').textContent.includes('unavailable'));assert(!/0 rounds/.test(await p.locator('#activity-summary').textContent()));
 checks.push('daily/endless labels and shot semantics follow selected mode','failures clear stale scores and do not fabricate zero activity');assert.deepEqual(errors,[]);
 await writeFile('artifacts/community-browser-report.json',JSON.stringify({checks,errors,screenshotData:'Top-three screenshots use explicit synthetic Example names, not production counts.'},null,2));console.log({checks,errors});
}finally{await browser.close();}
