import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {launchBrowser,setup,state,setAim,ready} from './browser-helpers.mjs';
import {ROOMS} from '../dist/rooms.js';
import {newRound} from '../dist/engine.js';
import {simulateShot} from '../dist/physics.js';
import {fireShot,RULES_VERSION} from '../dist/gameplay.js';
const routes=JSON.parse(await readFile(new URL('./room-routes.json',import.meta.url)));
const browser=await launchBrowser(),errors=[],checks=[];
try{
 const {page:p}=await setup(browser,{gameRoom:'drop',viewport:{width:375,height:812},isMobile:true,hasTouch:true,reducedMotion:'reduce'},errors);
 await p.waitForFunction(()=>document.querySelector('#board-note').textContent!=='Loading scores…');
 assert.equal((await state(p)).room.id,'drop');assert.equal(await p.locator('#room-bank').isDisabled(),true);
 assert.deepEqual(await p.evaluate(()=>[...window.tools.keys()].sort()),['launch_dotfall_shot','read_dotfall_round','restart_dotfall_round']);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.locator('#launch').tap();await p.waitForTimeout(200);
 const strip=await p.locator('#goal-strip').boundingBox(),stats=await p.locator('.stats').boundingBox();assert(strip.y>=stats.y&&strip.y+strip.height<=stats.y+stats.height+1);assert(strip.y+strip.height<812);
 assert.equal(await p.locator('.mini-goal').count(),2);assert.equal(await p.locator('#shot-trace path').count(),0);
 const launch=await p.locator('#launch').boundingBox();assert(launch.y+launch.height<=812);
 for(const [i,room]of ROOMS.entries()){
  assert.equal((await state(p)).room.id,room.id);let expected=newRound(room);
  for(const aim of routes[room.id].aims){expected=fireShot(expected,room,aim).state;await setAim(p,aim);await p.locator('#launch').tap();await ready(p);assert.equal((await state(p)).score,expected.score);}
  assert.equal((await state(p)).outcome,'won');assert.equal((await state(p)).assisted,false);assert.equal(await p.locator('#shot-trace path').count(),1);
  assert(await p.locator('#score-signin').isVisible());assert((await p.locator('#win-ranking').textContent()).includes('Site editors'));
  if(i<4){assert.equal(await p.locator('#room-'+ROOMS[i+1].id).isDisabled(),false);await p.locator('#next-room').tap();}
 }
 const progress=await p.evaluate(()=>JSON.parse(localStorage.getItem('dotfall.rooms.v1')));assert.equal(Object.keys(progress.stars).length,5);
 await p.screenshot({path:'artifacts/five-rooms-phone-win.png',fullPage:true});
 await p.reload();for(const room of ROOMS)assert.equal(await p.locator('#room-'+room.id).isDisabled(),false);
 checks.push('five real-aim room wins through touch controls','phone goals alongside stats','stars and unlocks survive reload','completed-shot trace and sign-in/privacy on win');
 // Save a fresh signed-out win, then follow the platform-shaped local sign-in.
 await p.locator('#launch').tap();for(const aim of routes.drop.aims){await setAim(p,aim);await p.locator('#launch').tap();await ready(p);}
 const pending=await p.evaluate(()=>JSON.parse(localStorage.getItem('dotfall.pending-win.v2')));assert.equal(pending.roomId,'drop');assert(!('score' in pending));
 const posts=[];p.on('request',r=>{if(r.url().endsWith('/api/score'))posts.push(r.postDataJSON());});
 await p.locator('#score-signin').tap();await p.waitForFunction(()=>document.querySelector('#leaderboard-body').textContent.includes('Preview P.'));
 assert.equal(await p.locator('#signout').isVisible(),true);assert.equal(await p.evaluate(()=>localStorage.getItem('dotfall.pending-win.v2')),null);
 assert(posts.every(r=>r.rulesVersion===RULES_VERSION&&r.assisted===false&&!('score' in r)&&!('email' in r)));
 await p.locator('#launch').tap();for(const aim of routes.drop.aims){await setAim(p,aim);await p.locator('#launch').tap();await ready(p);}
 await p.waitForFunction(()=>document.querySelector('#win-ranking').textContent.includes('#1 of 1'));assert(!(await p.locator('body').textContent()).includes('preview@'));
 await p.locator('#remove-score').tap();await p.waitForFunction(()=>document.querySelector('#board-note').textContent.includes('were removed'));assert.equal(await p.locator('#leaderboard-body tr').count(),0);
 await p.locator('#play-again').tap();await p.route('**/api/score',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Score storage unavailable. Please try again.'})}));
 for(const a of routes.drop.aims){await setAim(p,a);await p.locator('#launch').tap();await ready(p);}await p.locator('#retry-score').waitFor({state:'visible'});assert(await p.evaluate(()=>Boolean(localStorage.getItem('dotfall.pending-win.v2'))));
 await p.unroute('**/api/score');await p.locator('#retry-score').tap();await p.waitForFunction(()=>document.querySelector('#win-ranking').textContent.includes('#1 of 1'));assert.equal(await p.evaluate(()=>localStorage.getItem('dotfall.pending-win.v2')),null);
 await p.locator('#remove-score').tap();await p.waitForFunction(()=>document.querySelector('#board-note').textContent.includes('were removed'));
 checks.push('sign-in return saves replay once without sending score or identity','win panel shows server rank','remove-my-score clears current player');
 checks.push('failed score submission retains the win and retries successfully');
 // Every tool-fired round is assisted; finishing it with UI controls cannot rank.
 await p.locator('#play-again').tap();const before=posts.length;
 await p.evaluate(aim=>window.tools.get('launch_dotfall_shot').execute(aim),routes.drop.aims[0]);assert.equal((await state(p)).assisted,true);
 await setAim(p,routes.drop.aims[1]);await p.locator('#launch').tap();await ready(p);
 assert((await p.locator('#win-ranking').textContent()).includes('Played with ChatGPT — not ranked'));assert.equal(posts.length,before);assert.equal(await p.evaluate(()=>localStorage.getItem('dotfall.pending-win.v2')),null);
 await p.evaluate(()=>window.tools.get('restart_dotfall_round').execute({}));assert.equal((await state(p)).room.id,'drop');assert.equal((await state(p)).assisted,false);
 checks.push('tool-fired and mixed human/tool wins never submit','existing three modelContext tools retained and room-aware');
 // Normal-motion timing, single bumper, trace retention, and cancellation.
 const {page:d}=await setup(browser,{viewport:{width:1280,height:900}},errors);await d.locator('#launch').click();
 const r=newRound(ROOMS[2]);let aim,shot;
 outer:for(let angle=15;angle<=165;angle+=2)for(let power=0;power<=100;power+=5){const a={angle,power},s=simulateShot(r.board,a,ROOMS[2].bumpers),hits=s.collisions.filter(h=>h.target==='bumper');if(s.column!==null&&hits.length===1&&hits[0].t>.4){aim=a;shot=s;break outer;}}
 assert(aim);const hit=shot.collisions.find(h=>h.target==='bumper'),impactMs=hit.t/shot.impact.t*Math.max(380,shot.impact.t*650);
 await d.evaluate(()=>{window.impactLog=[];const native=Element.prototype.animate;Element.prototype.animate=function(...args){const animation=native.apply(this,args);if(this.classList.contains('flying'))window.flightStarted=performance.now();return animation;};new MutationObserver(records=>{for(const r of records)if(r.type==='attributes'&&r.attributeName==='data-hit')window.impactLog.push({bumper:r.target.className,t:performance.now()-window.flightStarted});}).observe(document.querySelector('#bumpers'),{subtree:true,attributes:true});});
 await setAim(d,aim);await d.locator('#launch').click();
 await d.waitForTimeout(Math.max(40,impactMs*.45));assert.equal(await d.locator('.bumper[data-hit]').count(),0);
 await ready(d);const hits=await d.evaluate(()=>window.impactLog);assert.equal(hits.length,1);assert(hits[0].bumper.includes('bumper-'+hit.bumper));const measured=hits[0].t;assert(Math.abs(measured-impactMs)<50);
 assert.equal(await d.locator('#shot-trace path').count(),1);const oldTrace=await d.locator('#shot-trace path').getAttribute('d');await d.locator('#angle').fill('100');assert.equal(await d.locator('#shot-trace path').getAttribute('d'),oldTrace);
 await d.locator('#launch').click();assert.equal(await d.locator('#shot-trace path').count(),0);await d.locator('#restart').click();await d.waitForTimeout(1800);assert.equal((await state(d)).score,0);assert.equal(await d.locator('.bumper[data-hit]').count(),0);
 await setAim(d,{angle:57,power:90});await d.locator('#launch').click();await ready(d);assert(!(await d.locator('#message').textContent()).includes('more power'));assert((await d.locator('#message').textContent()).includes('pull'));
 checks.push('only the struck bumper flashes at measured impact time','trace stays unchanged while aiming and clears at next launch','restart cancels impacts and flights','miss message suggests easing the pull');
 await d.screenshot({path:'artifacts/five-rooms-desktop.png',fullPage:true});
 // Storage and network denial leave the puzzle usable; pending score retries.
 const {page:offline}=await setup(browser,{gameRoom:'drop',reducedMotion:'reduce'},errors);
 await offline.route('**/api/**',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Leaderboard unavailable. You can still play.'})}));await offline.reload();
 await offline.locator('#launch').click();for(const a of routes.drop.aims){await setAim(offline,a);await offline.locator('#launch').click();await ready(offline);}assert.equal((await state(offline)).outcome,'won');assert(await offline.locator('#retry-score').isVisible());await offline.unroute('**/api/**');await offline.locator('#retry-score').click();await offline.locator('#score-signin').waitFor({state:'visible'});
 checks.push('leaderboard failure preserves play and a retryable win');assert.deepEqual(errors,[]);
 const report={checks,errors,impact:{expectedMs:impactMs,measuredMs:measured},rooms:progress.stars};await writeFile('artifacts/rooms-browser-report.json',JSON.stringify(report,null,2));console.log(report);
}finally{await browser.close();}
