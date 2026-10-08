import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {webkit} from 'playwright';
import {launchBrowser,setup,state,setAim,fire,ready} from './browser-helpers.mjs';
const routes=JSON.parse(await readFile(new URL('./room-routes.json',import.meta.url))),checks=[],errors=[];
for(const engine of ['Chrome','WebKit']){
 const browser=engine==='Chrome'?await launchBrowser():await webkit.launch({headless:true});
 try{
  for(const width of [320,375]){
   const {page:p}=await setup(browser,{gameRoom:'drop',viewport:{width,height:812},isMobile:true,hasTouch:true,reducedMotion:'reduce'},errors);
   const initial=await state(p);assert.equal(await p.locator('#first-room-tips').isVisible(),true);
   assert.equal(initial.timer.started,false);assert.equal(initial.shotsUsed,0);
   const card=await p.locator('#first-room-tips').boundingBox(),board=await p.locator('#board').boundingBox(),launcher=await p.locator('#launcher').boundingBox(),tray=await p.locator('#tray').boundingBox();
   assert(card.y+card.height<=board.y);assert(launcher.y+launcher.height<=812);assert(tray.y+tray.height<=812);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   // Browsing tips cannot fire, start the clock, change score, or mark assistance.
   await p.locator('#tip-next').tap();assert.match(await p.locator('#tip-title').textContent(),/Match four/);
   assert.equal(await p.locator('#tip-match i').count(),4);assert(await p.locator('#board-frame').evaluate(e=>e.classList.contains('teach-match')));
   await p.locator('#tip-next').tap();assert.match(await p.locator('#tip-copy').textContent(),/4 red \+ 4 blue.*10 shots.*Score alone/);
   assert(await p.locator('#goal-strip').evaluate(e=>e.classList.contains('teach-goals')));
   assert.deepEqual((await state(p)).board,initial.board);assert.equal((await state(p)).timer.started,false);assert.equal((await state(p)).assisted,false);
   await p.locator('#tip-next').tap();assert(await p.locator('#first-room-tips').isHidden());assert(await p.locator('#replay-tips').isVisible());
   await p.reload();assert(await p.locator('#first-room-tips').isHidden());
   await p.locator('#replay-tips').tap();assert.match(await p.locator('#tip-title').textContent(),/Pull & release/);
   // Actual human keyboard shots advance lessons and preserve the authored win.
   await setAim(p,routes.drop.aims[0]);assert.match(await p.locator('#tip-copy').textContent(),/Let go to shoot/);
   await fire(p);await ready(p);assert.match(await p.locator('#tip-title').textContent(),/Match four/);
   await setAim(p,routes.drop.aims[1]);await fire(p);await ready(p);
   const win=await state(p);assert.equal(win.outcome,'won');assert.equal(win.score,80);assert.equal(win.shotsUsed,2);assert.equal(win.assisted,false);
   assert.match(await p.locator('#tip-copy').textContent(),/cleared both color goals/);
   await p.locator('#play-again').tap();assert.match(await p.locator('#tip-title').textContent(),/Pull & release/);
   await p.locator('#tip-skip').tap();assert(await p.locator('#launcher').evaluate(e=>!e.classList.contains('teach-pull')));
   assert(await p.locator('#board-frame').evaluate(e=>!e.classList.contains('teach-match')));
   // No teaching UI or guides in later rooms and non-room modes.
   await p.locator('#room-bank').tap();assert(await p.locator('#first-room-tips').isHidden());assert(await p.locator('#replay-tips').isHidden());assert.equal(await p.locator('.band-label,.gauge-mark,.band-ring').count(),0);
   for(const mode of ['daily','endless']){await p.locator('#mode-'+mode).tap();assert(await p.locator('#first-room-tips').isHidden());assert(await p.locator('#replay-tips').isHidden());assert.equal(await p.locator('.band-label,.gauge-mark,.band-ring').count(),0);}
   await p.locator('#mode-rooms').tap();await p.locator('#room-drop').tap();assert(await p.locator('#replay-tips').isVisible());assert(await p.locator('.band-label').count()>0);
   await p.locator('#replay-tips').tap();
   if(engine==='Chrome'&&width===375)await p.screenshot({path:'artifacts/intro-tips-phone.png',fullPage:true});
   await p.evaluate(()=>document.documentElement.style.fontSize='200%');
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   const enlarged=await p.locator('#first-room-tips').boundingBox(),enlargedBoard=await p.locator('#board').boundingBox();assert(enlarged.y+enlarged.height<=enlargedBoard.y);
   checks.push(`${engine} ${width}px: tips before first pull, manual/shot progression, unchanged two-shot win, skip/replay/reload, later-room/mode exclusion, 200% text`);
   await p.close();
  }
 }finally{await browser.close();}
}
assert.deepEqual(errors,[]);const report={result:'passed',checks,errors,physicalPhoneTested:false};await writeFile('artifacts/onboarding-browser-report.json',JSON.stringify(report,null,2));console.log(report);
