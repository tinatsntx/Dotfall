import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {webkit} from 'playwright';
import {launchBrowser,setup,state} from './browser-helpers.mjs';
const checks=[],errors=[],capabilities=[];
for(const engine of ['Chrome','WebKit']){
 const browser=engine==='Chrome'?await launchBrowser():await webkit.launch({headless:true});
 const phone={viewport:{width:375,height:812},isMobile:true,hasTouch:true,gameRoom:'drop'};
 const playing=p=>p.waitForFunction(()=>window.tools.get('read_dotfall_round').execute({}).audio.playing);
 const oneGraph=async p=>assert.deepEqual(await p.evaluate(()=>({contexts:window.audioCount,sources:window.mediaSourceCount})),{contexts:1,sources:1});
 try{
  // Native engine first touch, without a header toggle or extra user gesture.
  const {page:first}=await setup(browser,phone,errors);
  const webAudio=await first.evaluate(()=>typeof AudioContext==='function');capabilities.push({engine,webAudio});
  assert.equal((await state(first)).audio.contexts,0);
  await first.locator('#launcher').tap({position:{x:12,y:12}});await playing(first);
  const at=(await state(first)).audio.currentTime;await first.waitForTimeout(300);
  assert((await state(first)).audio.currentTime>at+.1);if(webAudio)await oneGraph(first);else assert.equal((await state(first)).audio.state,'media-only');
  assert.match(await first.locator('#sound-start').textContent(),/Pause music/);
  assert(await first.locator('#enable-audio').isHidden());
  assert(await first.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  checks.push(`${engine}: first phone touch starts advancing music${webAudio?' and shared effect context':' (media-only fallback)'}`);await first.close();

  const {page:denied}=await setup(browser,phone,errors);
  await denied.addInitScript(()=>{window.allowAudio=false;const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){return window.allowAudio?play.call(this):Promise.reject(new DOMException('Simulated gesture denial','NotAllowedError'));};});
  await denied.reload();await denied.locator('#launcher').tap({position:{x:12,y:12}});
  await denied.locator('#enable-audio').waitFor({state:'visible'});assert.equal((await state(denied)).audio.playing,false);
  assert.equal(await denied.locator('#sound-start').getAttribute('aria-pressed'),'false');
  await denied.evaluate(()=>window.allowAudio=true);await denied.locator('#sound-start').tap();await playing(denied);
  await denied.locator('#sound-start').tap();await denied.waitForFunction(()=>document.querySelector('#music-track').paused);
  await denied.locator('#launcher').tap({position:{x:12,y:12}});await denied.waitForTimeout(400);
  assert.equal((await state(denied)).audio.music,false);assert(await denied.locator('#music-track').evaluate(a=>a.paused));
  checks.push(`${engine}: denied playback displays recovery; single tap enables sound; later gestures preserve mute`);await denied.close();
  // Playwright's Windows WebKit build lacks Web Audio. Context regression fixtures
  // require native Web Audio and run in Chrome; no iPhone/WebKit effects claim.
  if(!webAudio)continue;

  // Model an iOS press-down request that stays suspended until touch release.
  const {page:release}=await setup(browser,phone,errors);
  await release.addInitScript(()=>{
   window.releaseSeen=false;window.resumeEvents=[];
   for(const type of ['touchend','pointerup','click','keydown'])document.addEventListener(type,e=>{if(e.isTrusted)window.releaseSeen=true;},true);
   const Native=window.AudioContext;
   window.AudioContext=class extends Native{
    get state(){return window.releaseSeen?super.state:'suspended';}
    get currentTime(){return window.releaseSeen?super.currentTime:0;}
    resume(){window.resumeEvents.push(window.releaseSeen?'release':'press-down');return window.releaseSeen?super.resume():Promise.resolve();}
   };
  });
  await release.reload();await release.locator('#launcher').tap({position:{x:12,y:12}});await playing(release);
  const events=await release.evaluate(()=>window.resumeEvents);
  assert(events.includes('press-down'));assert(events.includes('release'));await oneGraph(release);
  assert.equal((await state(release)).audio.music,true);
  checks.push(`${engine}: suspended press-down recovers on the same first touch release`);await release.close();

  // A successful play promise/playing event and 'running' state alone are insufficient.
  // Also model a resume promise that never settles: the UI still offers recovery.
  const {page:stalled}=await setup(browser,phone,errors);
  await stalled.addInitScript(()=>{
   window.freezeClock=true;window.resumeCalls=0;
   const Native=window.AudioContext;
   window.AudioContext=class extends Native{
    get currentTime(){return window.freezeClock?0:super.currentTime;}
    resume(){window.resumeCalls++;if(window.freezeClock){void super.resume();return new Promise(()=>{});}return super.resume();}
   };
  });
  await stalled.reload();await stalled.locator('#launcher').tap({position:{x:12,y:12}});
  await stalled.locator('#enable-audio').waitFor({state:'visible'});
  assert.equal((await state(stalled)).audio.playing,false);
  assert.equal(await stalled.locator('#sound-start').getAttribute('aria-pressed'),'false');
  assert.match(await stalled.locator('#sound-start').textContent(),/Enable sound/);
  await stalled.evaluate(()=>window.freezeClock=false);
  await stalled.locator('#sound-start').tap();await playing(stalled);await oneGraph(stalled);
  assert.equal((await state(stalled)).audio.music,true);
  assert(await stalled.locator('#enable-audio').isHidden());
  checks.push(`${engine}: frozen context clock and pending resume cannot falsely show playback; one tap recovers`);
  // Recovery on future gestures must keep a deliberate music mute.
  await stalled.locator('#sound-start').tap();await stalled.waitForFunction(()=>document.querySelector('#music-track').paused);
  await stalled.locator('#launcher').tap({position:{x:12,y:12}});await stalled.waitForTimeout(400);
  assert.equal((await state(stalled)).audio.music,false);assert.equal((await state(stalled)).audio.effects,true);
  assert(await stalled.locator('#music-track').evaluate(a=>a.paused));await oneGraph(stalled);
  checks.push(`${engine}: gesture retries preserve music mute and independent effects`);await stalled.close();
 }finally{await browser.close();}
}
assert.deepEqual(errors,[]);
const report={result:'passed',capabilities,checks,errors,physicalIPhoneTested:false,limitation:'Windows WebKit tests HTML media fallback; Web Audio suspension fixtures run in Chrome. Physical iPhone audio remains unverified.'};
await writeFile('artifacts/audio-startup-report.json',JSON.stringify(report,null,2));console.log(report);
