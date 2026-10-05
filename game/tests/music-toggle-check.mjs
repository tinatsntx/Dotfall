import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {launchBrowser,setup,state,begin} from './browser-helpers.mjs';
const browser=await launchBrowser(),errors=[],checks=[];
try{
 for(const touch of [false,true]){
  const {page:p}=await setup(browser,touch?{viewport:{width:375,height:812},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:900}},errors);
  const button=p.locator('#sound-start'),activate=async locator=>touch?locator.tap():locator.click();
  const playing=()=>p.waitForFunction(()=>window.tools.get('read_dotfall_round').execute({}).audio.playing);
  const paused=()=>p.waitForFunction(()=>document.querySelector('#music-track').paused&&!window.tools.get('read_dotfall_round').execute({}).audio.playing);
  assert.equal(await button.getAttribute('aria-pressed'),'false');assert.match(await button.textContent(),/Play music/);
  // Header starts music before the round, then genuinely pauses/resumes the media.
  await activate(button);await playing();assert.equal((await state(p)).started,false);assert.equal((await state(p)).shotsUsed,0);
  for(let cycle=0;cycle<3;cycle++){
   assert.match(await button.textContent(),/Pause music/);assert.equal(await button.getAttribute('aria-pressed'),'true');
   await activate(button);await paused();const at=await p.locator('#music-track').evaluate(a=>a.currentTime);await p.waitForTimeout(220);assert(Math.abs(await p.locator('#music-track').evaluate(a=>a.currentTime)-at)<.03);
   assert.match(await button.textContent(),/Play music/);assert.equal(await button.getAttribute('aria-pressed'),'false');assert.equal(await p.locator('#music').getAttribute('aria-pressed'),'false');assert.equal((await state(p)).audio.effects,true);
   await activate(button);await playing();const resume=await p.locator('#music-track').evaluate(a=>a.currentTime);await p.waitForTimeout(220);assert(await p.locator('#music-track').evaluate(a=>a.currentTime)>resume+.12);assert.equal(await p.locator('#music').getAttribute('aria-pressed'),'true');
  }
  // Both controls share the preference; the original bottom control still works.
  await activate(p.locator('#music'));await paused();assert.match(await button.textContent(),/Play music/);await activate(button);await playing();await activate(button);await paused();await activate(p.locator('#music'));await playing();assert.match(await button.textContent(),/Pause music/);
  // Paused music remains paused when Play starts gameplay and when Restart resets it.
  await activate(button);await paused();await activate(p.locator('#launcher'));assert.equal((await state(p)).started,true);assert.equal((await state(p)).audio.music,false);await activate(p.locator('#restart'));assert.equal((await state(p)).audio.music,false);
  // Fast intent changes must not leave a false playback-error prompt or extra source.
  await button.evaluate(b=>{b.click();b.click();});await paused();await p.waitForTimeout(100);assert(await p.locator('#enable-audio').isHidden());
  await activate(button);await playing();assert.deepEqual(await p.evaluate(()=>({contexts:window.audioCount,sources:window.mediaSourceCount})),{contexts:1,sources:1});assert.equal((await state(p)).shotsUsed,0);
  checks.push(`${touch?'Touch phone':'Desktop mouse'}: repeated header stop/start, actual media time, bottom-control sync, restart, rapid toggle, one context/source`);
  await p.close();
 }
 const {page:standalone}=await setup(browser,{},errors);const html=await readFile('artifacts/Dotfall-review.html','utf8');await standalone.route('http://127.0.0.1:4173/standalone.html',r=>r.fulfill({status:200,contentType:'text/html',body:html}));await standalone.goto('http://127.0.0.1:4173/standalone.html');await standalone.locator('#sound-start').click();await standalone.waitForFunction(()=>!document.querySelector('#music-track').paused);await standalone.locator('#sound-start').click();await standalone.waitForFunction(()=>document.querySelector('#music-track').paused);assert.equal(await standalone.title(),'DOTFALL');checks.push('Self-contained HTML: top toggle and DOTFALL browser title');
 const {page:denied}=await setup(browser,{},errors);await denied.addInitScript(()=>{const play=HTMLMediaElement.prototype.play;window.allowAudio=false;HTMLMediaElement.prototype.play=function(){if(!window.allowAudio)return Promise.reject(new DOMException('Simulated media denial','NotAllowedError'));return play.call(this);};});await denied.reload();await denied.locator('#sound-start').click();await denied.locator('#enable-audio').waitFor({state:'visible'});await denied.evaluate(()=>window.allowAudio=true);await denied.locator('#enable-audio').click();await denied.waitForFunction(()=>window.tools.get('read_dotfall_round').execute({}).audio.playing);await denied.locator('#sound-start').click();await denied.waitForFunction(()=>document.querySelector('#music-track').paused);checks.push('Browser media denial: retry recovers and top button still stops playback');
 assert.deepEqual(errors,[]);const report={result:'passed',checks,errors};await writeFile('artifacts/music-toggle-report.json',JSON.stringify(report,null,2));console.log(report);
}finally{await browser.close();}
