import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {launchBrowser,setup,state,setAim,fire,begin,ready} from './browser-helpers.mjs';
import {ROOMS} from '../dist/rooms.js';
import {DAILY} from '../dist/daily-table.js';
import {dayNumber,endlessRoom} from '../dist/daily.js';
import {newRound} from '../dist/engine.js';
import {simulateShot} from '../dist/physics.js';
import {fireShot,RULES_VERSION} from '../dist/gameplay.js';
const routes=JSON.parse(await readFile(new URL('./room-routes.json',import.meta.url)));
const dailyRoutes=JSON.parse(await readFile(new URL('./daily-routes.json',import.meta.url)));
const browser=await launchBrowser(),errors=[],checks=[];
async function checkGuide(page,expected){assert.equal(await page.locator('#field-rails .band-label').count()>0,expected);assert.equal(await page.locator('#field-rails .gauge-mark').count(),expected?1:0);if(!expected)assert.equal(await page.locator('#field-rails .band, #field-rails .band-ring').count(),0);assert.equal(await page.locator('#field-rails .knob').count(),1);}
try{
 const {page:p}=await setup(browser,{gameRoom:'drop',viewport:{width:375,height:812},isMobile:true,hasTouch:true,reducedMotion:'reduce'},errors);
 await p.waitForFunction(()=>!document.querySelector('#board-note').textContent.startsWith('Loading scores'));
 assert.equal((await state(p)).room.id,'drop');assert.equal(await p.locator('#room-bank').isDisabled(),true);
 assert.deepEqual(await p.evaluate(()=>[...window.tools.keys()].sort()),['launch_dotfall_shot','read_dotfall_round','restart_dotfall_round']);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await begin(p);await p.waitForTimeout(200);
 const strip=await p.locator('#goal-strip').boundingBox(),stats=await p.locator('.stats').boundingBox();assert(strip.y>=stats.y&&strip.y+strip.height<=stats.y+stats.height+1);assert(strip.y+strip.height<812);
 assert.equal(await p.locator('.mini-goal').count(),2);assert.equal(await p.locator('#shot-trace,#launch,#strength').count(),0);
 const launch=await p.locator('#launcher').boundingBox();assert(launch.y+launch.height<=812);
 for(const [i,room]of ROOMS.entries()){
  assert.equal((await state(p)).room.id,room.id);await checkGuide(p,i===0);let expected=newRound(room);
  for(const aim of routes[room.id].aims){expected=fireShot(expected,room,aim).state;await setAim(p,aim);await fire(p);await ready(p);assert.equal((await state(p)).score,expected.score);await checkGuide(p,i===0);}
  assert.equal((await state(p)).outcome,'won');assert.equal((await state(p)).assisted,false);assert.equal(await p.locator('#shot-trace').count(),0);
  assert(await p.locator('#score-signin').isVisible());assert((await p.locator('#win-ranking').textContent()).includes('Site editors'));
  if(i<ROOMS.length-1){assert.equal(await p.locator('#room-'+ROOMS[i+1].id).isDisabled(),false);await p.locator('#next-room').tap();}else assert.equal(await p.locator('#next-room').count(),0);
 }
 const progress=await p.evaluate(()=>JSON.parse(localStorage.getItem('dotfall.rooms.v1')));assert.equal(Object.keys(progress.stars).length,ROOMS.length);
 await p.screenshot({path:'artifacts/five-rooms-phone-win.png',fullPage:true});
 await p.reload();for(const room of ROOMS)assert.equal(await p.locator('#room-'+room.id).isDisabled(),false);
 await checkGuide(p,true);await p.locator('#restart').tap();await checkGuide(p,true);await p.screenshot({path:'artifacts/intro-plunger-guides-phone.png',fullPage:true});
 checks.push('column pull guides only in the introductory room, through shots, restart, reload and replay');
 // The locked room shows its three locked dots and the lit ring; the first room has neither.
 assert.equal(await p.locator('.piece.locked').count(),0);assert.equal(await p.locator('#field-rails .ring').count(),0);await p.locator('#room-locked').tap();assert.equal(await p.locator('.piece.locked .lock').count(),3);assert.equal(await p.locator('#field-rails .ring').count(),1);await p.locator('#room-shift').tap();const corner=await p.locator('.bumper').first().boundingBox();await setAim(p,{power:20});await fire(p);await ready(p);const moved=await p.locator('.bumper').first().boundingBox();assert(Math.abs(moved.x-corner.x)>30);await p.locator('#room-drop').tap();
 checks.push('seven rooms with locked dots, a lit ring, and a bumper that moves between shots');
 checks.push('seven real-power room wins through the plunger','phone goals alongside stats','stars and unlocks survive reload','no trace lines; sign-in/privacy on win');
 // Save a fresh signed-out win, then follow the platform-shaped local sign-in.
 await begin(p);for(const aim of routes.drop.aims){await setAim(p,aim);await fire(p);await ready(p);}
 const pending=await p.evaluate(()=>JSON.parse(localStorage.getItem('dotfall.pending-win.v2')));assert.equal(pending.roomId,'drop');assert(!('score' in pending));
 const posts=[];p.on('request',r=>{if(r.url().endsWith('/api/score'))posts.push(r.postDataJSON());});
 await p.locator('#score-signin').tap();await p.waitForFunction(()=>document.querySelector('#leaderboard-body').textContent.includes('Preview P.'));
 assert.equal(await p.locator('#signout').isVisible(),true);assert.equal(await p.evaluate(()=>localStorage.getItem('dotfall.pending-win.v2')),null);
 assert(posts.every(r=>r.rulesVersion===RULES_VERSION&&r.assisted===false&&!('score' in r)&&!('email' in r)));
 await begin(p);for(const aim of routes.drop.aims){await setAim(p,aim);await fire(p);await ready(p);}
 await p.waitForFunction(()=>document.querySelector('#win-ranking').textContent.includes('#1 of 1'));assert(!(await p.locator('body').textContent()).includes('preview@'));
 await p.locator('#open-leaderboard').tap();await p.locator('#remove-score').tap();await p.waitForFunction(()=>document.querySelector('#board-note').textContent.includes('were removed'));assert.equal(await p.locator('#leaderboard-body tr').count(),0);await p.locator('#close-leaderboard').tap();
 await p.locator('#play-again').tap();await p.route('**/api/score',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Score storage unavailable. Please try again.'})}));
 for(const a of routes.drop.aims){await setAim(p,a);await fire(p);await ready(p);}await p.locator('#retry-score').waitFor({state:'visible'});assert(await p.evaluate(()=>Boolean(localStorage.getItem('dotfall.pending-win.v2'))));
 await p.unroute('**/api/score');await p.locator('#retry-score').tap();await p.waitForFunction(()=>document.querySelector('#win-ranking').textContent.includes('#1 of 1'));assert.equal(await p.evaluate(()=>localStorage.getItem('dotfall.pending-win.v2')),null);
 await p.locator('#open-leaderboard').tap();await p.locator('#remove-score').tap();await p.waitForFunction(()=>document.querySelector('#board-note').textContent.includes('were removed'));await p.locator('#close-leaderboard').tap();
 checks.push('sign-in return saves replay once without sending score or identity','win panel shows server rank','remove-my-score clears current player');
 checks.push('failed score submission retains the win and retries successfully');
 // Every tool-fired round is assisted; finishing it with UI controls cannot rank.
 await p.locator('#play-again').tap();const before=posts.length;
 await p.evaluate(aim=>window.tools.get('launch_dotfall_shot').execute(aim),routes.drop.aims[0]);assert.equal((await state(p)).assisted,true);
 await setAim(p,routes.drop.aims[1]);await fire(p);await ready(p);
 assert((await p.locator('#win-ranking').textContent()).includes('Played with ChatGPT — not ranked'));assert.equal(posts.length,before);assert.equal(await p.evaluate(()=>localStorage.getItem('dotfall.pending-win.v2')),null);
 await p.evaluate(()=>window.tools.get('restart_dotfall_round').execute({}));assert.equal((await state(p)).room.id,'drop');assert.equal((await state(p)).assisted,false);
 checks.push('tool-fired and mixed human/tool wins never submit','existing three modelContext tools retained and room-aware');
 // Normal-motion timing, single bumper, trace retention, and cancellation.
 const {page:d}=await setup(browser,{viewport:{width:1280,height:900}},errors);await begin(d);
 const r=newRound(ROOMS[2]);let aim,shot;
 for(let power=0;power<=100&&!aim;power++){const a={power},s=simulateShot(r.board,a,ROOMS[2].bumpers),hits=s.collisions.filter(h=>h.target==='bumper');if(s.column!==null&&hits.length===1&&hits[0].t>.4){aim=a;shot=s;}}
 assert(aim);const hit=shot.collisions.find(h=>h.target==='bumper'),impactMs=hit.t/shot.impact.t*Math.max(380,shot.impact.t*650);
 await d.evaluate(()=>{window.impactLog=[];const native=Element.prototype.animate;Element.prototype.animate=function(...args){const animation=native.apply(this,args);if(this.classList.contains('flying'))window.flightStarted=performance.now();return animation;};new MutationObserver(records=>{for(const r of records)if(r.type==='attributes'&&r.attributeName==='data-hit')window.impactLog.push({bumper:r.target.className,t:performance.now()-window.flightStarted});}).observe(document.querySelector('#bumpers'),{subtree:true,attributes:true});});
 await setAim(d,aim);await fire(d);
 await d.waitForTimeout(Math.max(40,impactMs*.45));assert.equal(await d.locator('.bumper[data-hit]').count(),0);
 await ready(d);const hits=await d.evaluate(()=>window.impactLog);assert.equal(hits.length,1);assert(hits[0].bumper.includes('bumper-'+hit.bumper));const measured=hits[0].t;assert(Math.abs(measured-impactMs)<50);
 assert.equal(await d.locator('#shot-trace').count(),0);assert.equal(await d.locator('#power-label').textContent(),aim.power+'%');
 await fire(d);await d.locator('#restart').click();await d.waitForTimeout(1800);assert.equal((await state(d)).score,0);assert.equal(await d.locator('.bumper[data-hit]').count(),0);
 await setAim(d,{power:30});await fire(d);await ready(d);assert((await d.locator('#message').textContent()).includes('30%'));assert((await d.locator('#message').textContent()).includes('column'));assert.equal(await d.locator('#waiting .plush-dot').count(),7);
 checks.push('only the struck bumper flashes at measured impact time','no trajectory lines; last pull shown on the cabinet','restart cancels impacts and flights','landing message reports the power used','waiting dots shown under every column');
 await d.screenshot({path:'artifacts/five-rooms-desktop.png',fullPage:true});
 // Daily room, streak, share card, wardrobe, and an endless run.
 const {page:m}=await setup(browser,{gameRoom:'drop',viewport:{width:375,height:812},isMobile:true,hasTouch:true,reducedMotion:'reduce'},errors);
 const today=await m.evaluate(()=>{const n=new Date();return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`;});
 await m.locator('#mode-daily').tap();assert.equal((await state(m)).room.id,'daily-'+today);assert.equal((await state(m)).mode,'daily');assert((await m.locator('#mode-note').textContent()).includes('Not cleared yet'));
 await checkGuide(m,false);
 for(const power of dailyRoutes[dayNumber(today)%DAILY.length].clean){await setAim(m,{power});await fire(m);await ready(m);}
 let run=await state(m);assert.equal(run.outcome,'won');assert.equal(run.streak,1);assert((await m.locator('#mode-note').textContent()).includes('Streak 1 day'));assert((await m.locator('#end-panel').textContent()).includes('streak 1 day'));assert(await m.locator('#score-signin').isVisible());
 await m.locator('#share-result').tap();await m.locator('#share-text').waitFor({state:'visible'});const shared=await m.locator('#share-text').textContent();assert(shared.includes('The Daily Room · '+today));assert(/[●◎✦]/.test(shared));assert((await m.locator('#share-box img').getAttribute('src')).startsWith('data:image/png'));
 checks.push('daily room for the local date, streak, and a share card with text');
 // Lifetime stars unlock rewards; wearing them redraws the cast and survives reload.
 // Different daily boards can award two or three stars on their clean route.
 assert.equal(await m.locator('#hat-party').isDisabled(),run.lifetimeStars<3);
 await m.evaluate(()=>{const saved=JSON.parse(localStorage.getItem('dotfall.rooms.v1'));saved.stars={drop:3};localStorage.setItem('dotfall.rooms.v1',JSON.stringify(saved));});await m.reload();
 assert((await m.locator('#wardrobe-note').textContent()).includes(`${run.lifetimeStars+3} lifetime stars`));assert.equal(await m.locator('#hat-top').isDisabled(),true);assert.equal(await m.locator('#board .plush-dot path').count(),0);
 await m.locator('#hat-party').tap();assert(await m.locator('#board .plush-dot path').count()>0);await m.locator('#cabinet-mint').tap();assert.equal(await m.locator('#arena').getAttribute('data-theme'),'mint');
 await m.reload();assert.equal(await m.locator('#hat-party').getAttribute('aria-pressed'),'true');assert.equal(await m.locator('#arena').getAttribute('data-theme'),'mint');assert(await m.locator('#board .plush-dot path').count()>0);
 assert((await m.locator('#mode-daily').textContent()).includes('1'));
 checks.push('lifetime stars unlock a hat and a cabinet color that persist');
 // Endless: a seeded run that ends when a stack tops out, matching a replay of the same pulls.
 await m.locator('#mode-endless').tap();run=await state(m);assert.equal(run.mode,'endless');assert(Number.isInteger(run.room.seed));const seed=run.room.seed;let expected=newRound(endlessRoom(seed)),pulls=0;
 await checkGuide(m,false);
 while((await state(m)).outcome==='playing'){assert(pulls++<80);const power=pulls%3?0:35;expected=fireShot(expected,endlessRoom(seed),{power}).state;await setAim(m,{power});await fire(m);await ready(m);}
 run=await state(m);assert.equal(expected.outcome,'lost');assert.equal(run.score,expected.score);assert.equal(run.shotsUsed,expected.shots);assert.equal(run.endlessBest,expected.score);
 assert(/Run over|New best run/.test(await m.locator('#end-panel').textContent()));assert.equal(await m.locator('#play-again').textContent(),'New run');assert(await m.locator('#score-signin').isVisible());assert.equal(await m.locator('#next-room').count(),0);
 const kept=JSON.parse(await m.evaluate(()=>localStorage.getItem('dotfall.pending-win.v2')));assert.equal(kept.roomId,'endless');assert.equal(kept.seed,seed);
 await m.locator('#play-again').tap();assert.notEqual((await state(m)).room.seed,seed);assert.equal((await state(m)).shotsUsed,0);await m.locator('#mode-rooms').tap();assert.equal((await state(m)).room.id,'drop');
 await checkGuide(m,true);checks.push('Daily and Endless omit pull guides; returning to the first room restores them');
 checks.push('endless run ends at the top, keeps its best, and matches a replay of its seed');
 // Storage and network denial leave the puzzle usable; pending score retries.
 const {page:offline}=await setup(browser,{gameRoom:'drop',reducedMotion:'reduce'},errors);
 await offline.route('**/api/**',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Leaderboard unavailable. You can still play.'})}));await offline.reload();
 await begin(offline);for(const a of routes.drop.aims){await setAim(offline,a);await fire(offline);await ready(offline);}assert.equal((await state(offline)).outcome,'won');assert(await offline.locator('#retry-score').isVisible());await offline.unroute('**/api/**');await offline.locator('#retry-score').click();await offline.locator('#score-signin').waitFor({state:'visible'});
 checks.push('leaderboard failure preserves play and a retryable win');assert.deepEqual(errors,[]);
 const report={checks,errors,impact:{expectedMs:impactMs,measuredMs:measured},rooms:progress.stars};await writeFile('artifacts/rooms-browser-report.json',JSON.stringify(report,null,2));console.log(report);
}finally{await browser.close();}
