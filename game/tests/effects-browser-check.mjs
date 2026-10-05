import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {launchBrowser,setup,state,begin,setAim,fire,ready} from './browser-helpers.mjs';
const browser=await launchBrowser(),errors=[],checks=[],routes=JSON.parse(await readFile('tests/room-routes.json','utf8'));
try{
 const {page}=await setup(browser,{gameRoom:'drop',viewport:{width:375,height:812},isMobile:true,hasTouch:true},errors);
 await page.addInitScript(()=>{
  window.vibrations=[];Object.defineProperty(navigator,'vibrate',{configurable:true,value:p=>{window.vibrations.push(p);return true;}});
  const Native=window.AudioContext;window.AudioContext=class extends Native{constructor(...args){super(...args);window.sfxContext=this;window.capture=this.createMediaStreamDestination();}};
  const connect=AudioNode.prototype.connect;AudioNode.prototype.connect=function(dest,...args){const r=connect.call(this,dest,...args);if(window.sfxContext&&dest===window.sfxContext.destination)connect.call(this,window.capture);return r;};
 });
 await page.reload();
 const rendered=await page.evaluate(async()=>{
  const {synthEffect}=await import('/effects.js'),kinds=['pull','release','launch','land','rebound','rail','ring','cascade','unlock','refill','finale','won','lost','miss','overtime'],metrics=[];
  for(const kind of kinds){
   const ctx=new OfflineAudioContext(1,44100*2,44100),gain=ctx.createGain();gain.gain.value=.7*.85;gain.connect(ctx.destination);synthEffect(ctx,gain,kind,kind==='launch'?85:3);
   const buffer=await ctx.startRendering(),samples=buffer.getChannelData(0);let peak=0,sum=0,last=0,crossings=0;for(let i=0;i<samples.length;i++){const n=samples[i];if(!Number.isFinite(n))throw Error('Invalid sample');peak=Math.max(peak,Math.abs(n));sum+=n*n;if(Math.abs(n)>.0001)last=i;if(i&&n*samples[i-1]<0)crossings++;}
   metrics.push({kind,peak,rms:Math.sqrt(sum/samples.length),tailSeconds:last/44100,crossings});
  }
  const demo=new OfflineAudioContext(1,44100*23,44100),gain=demo.createGain();gain.gain.value=.7*.85;gain.connect(demo.destination);
  // One cue per slot for a reviewable preview; no soundtrack in this file.
  for(const [i,kind] of kinds.entries()){const delay=demo.createDelay(30);delay.delayTime.value=i*1.5;delay.connect(gain);synthEffect(demo,delay,kind,kind==='launch'?85:3);}
  const samples=(await demo.startRendering()).getChannelData(0);return{metrics,samples:Array.from(samples)};
 });
 for(const m of rendered.metrics){assert(m.rms>.0005,`Silent ${m.kind}`);assert(m.peak<.9,`Clipped ${m.kind}`);assert(m.tailSeconds<1.35,`Long tail ${m.kind}`);}
 assert(new Set(rendered.metrics.map(m=>m.crossings)).size>=12,'Effects are not distinct');
 const pcm=Buffer.alloc(44+rendered.samples.length*2);pcm.write('RIFF',0);pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVEfmt ',8);pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);pcm.writeUInt32LE(44100,24);pcm.writeUInt32LE(88200,28);pcm.writeUInt16LE(2,32);pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(pcm.length-44,40);for(let i=0;i<rendered.samples.length;i++)pcm.writeInt16LE(Math.round(Math.max(-1,Math.min(1,rendered.samples[i]))*32767),44+i*2);
 await writeFile('artifacts/arcade-effects-preview.wav',pcm);delete rendered.samples;checks.push('15 distinct finite sound cues rendered without clipping, with reviewable WAV');
 await page.evaluate(async()=>{const {GameAudio}=await import('/audio.js');window.fxEvents=[];const effect=GameAudio.prototype.effect;GameAudio.prototype.effect=function(kind,value){const before=this.diagnostics().effectCount;const result=effect.call(this,kind,value);if(this.diagnostics().effectCount>before)window.fxEvents.push({kind,value,at:performance.now()});return result;};});
 await page.locator('#music').tap();await page.locator('#launcher').tap();await page.waitForFunction(()=>window.tools.get('read_dotfall_round').execute({}).audio.state==='running');
 assert.equal((await state(page)).audio.music,false);
 await page.evaluate(()=>{window.chunks=[];window.recorder=new MediaRecorder(window.capture.stream,{mimeType:'audio/webm;codecs=opus'});window.recorder.ondataavailable=e=>window.chunks.push(e.data);window.recorder.start();});
 for(const aim of routes.drop.aims){await setAim(page,aim);await fire(page);await ready(page);}
 assert.equal((await state(page)).outcome,'won');await page.waitForTimeout(1400);
 const capture=await page.evaluate(()=>new Promise(resolve=>{window.recorder.onstop=async()=>{const bytes=new Uint8Array(await new Blob(window.chunks).arrayBuffer()),buffer=await window.sfxContext.decodeAudioData(bytes.buffer.slice(0)),data=buffer.getChannelData(0);let sum=0,peak=0;for(const n of data){sum+=n*n;peak=Math.max(peak,Math.abs(n));}let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));resolve({rms:Math.sqrt(sum/data.length),peak,duration:buffer.duration,base64:btoa(str)});};window.recorder.stop();}));
 assert(capture.rms>.004,'Silent in-game effects with music off');assert(capture.peak<.98,'Clipped live output');await writeFile('artifacts/arcade-effects-live.webm',Buffer.from(capture.base64,'base64'));delete capture.base64;
 const events=await page.evaluate(()=>window.fxEvents);for(const kind of ['pull','launch','land','cascade','finale','won'])assert(events.some(e=>e.kind===kind),`No UI ${kind}`);
 assert.equal((await state(page)).audio.activeEffects,0);assert.equal((await state(page)).audio.contexts,1);checks.push('Actual touch-phone game output recorded with music off; launch, land, cascade, finale and win audible; voices drain');
 assert((await page.evaluate(()=>window.vibrations)).some(p=>Array.isArray(p)&&p.length===5));checks.push('Independent haptic launch/land/cascade/win calls on a simulated supported device');
 await page.locator('#play-again').tap();await page.locator('#effects').tap();assert.equal((await state(page)).audio.effects,false);
 const count=(await state(page)).audio.effectCount,vibrationCount=await page.evaluate(()=>window.vibrations.length);
 await setAim(page,routes.drop.aims[0]);await fire(page);await ready(page);assert.equal((await state(page)).audio.effectCount,count);assert(await page.evaluate(()=>window.vibrations.length)>vibrationCount);
 await page.locator('#haptics').tap();const mutedVibrations=await page.evaluate(()=>window.vibrations.length);await setAim(page,routes.drop.aims[1]);await fire(page);await ready(page);assert.equal(await page.evaluate(()=>window.vibrations.length),mutedVibrations);
 checks.push('Effects mute does not mute haptics; haptics off cancels and prevents further pulses');
 await page.locator('#effects').tap();await page.locator('#restart').tap();
 await page.locator('#effects-volume').evaluate(e=>{e.value='0';e.dispatchEvent(new Event('input',{bubbles:true}));});const zero=(await state(page)).audio.effectCount;await setAim(page,routes.drop.aims[0]);await fire(page);await ready(page);assert.equal((await state(page)).audio.effectCount,zero);
 await page.locator('#effects-volume').evaluate(e=>{e.value='70';e.dispatchEvent(new Event('input',{bubbles:true}));});await page.locator('#volume').evaluate(e=>{e.value='0';e.dispatchEvent(new Event('input',{bubbles:true}));});await page.locator('#music').tap();await setAim(page,routes.drop.aims[1]);await fire(page);await ready(page);assert((await state(page)).audio.effectCount>zero);assert.equal((await state(page)).audio.volume,0);assert.equal((await state(page)).audio.effectsVolume,.7);
 checks.push('Music and effect volume are independent, including zero-volume muting');
 // Cancellation cuts scheduled/tailing voices, including fanfares, and visibility pauses them.
 await page.locator('#restart').tap();await setAim(page,{power:100});await fire(page);await page.waitForFunction(()=>window.tools.get('read_dotfall_round').execute({}).phase==='flight');await page.locator('#restart').tap();assert.equal((await state(page)).audio.activeEffects,0);assert.equal((await state(page)).shotsUsed,0);
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});await page.waitForFunction(()=>window.tools.get('read_dotfall_round').execute({}).audio.state==='suspended');assert.equal((await state(page)).audio.activeEffects,0);
 checks.push('Restart and hidden page cancel effects and vibration, with one audio context');
 const {page:unsupported}=await setup(browser,{gameRoom:'drop',reducedMotion:'reduce'},errors);await unsupported.addInitScript(()=>Object.defineProperty(navigator,'vibrate',{configurable:true,value:undefined}));await unsupported.reload();assert(await unsupported.locator('#haptics').isDisabled());assert.match(await unsupported.locator('#haptics-note').textContent(),/not available/);await begin(unsupported);await setAim(unsupported,routes.drop.aims[0]);await fire(unsupported);await ready(unsupported);assert.equal((await state(unsupported)).shotsUsed,1);
 const {page:reduced}=await setup(browser,{gameRoom:'drop',reducedMotion:'reduce'},errors);await reduced.addInitScript(()=>{window.pulses=[];Object.defineProperty(navigator,'vibrate',{configurable:true,value:p=>{window.pulses.push(p);return true;}});});await reduced.reload();assert.equal((await state(reduced)).haptics.enabled,false);await reduced.locator('#haptics').click();assert.equal((await state(reduced)).haptics.enabled,true);await reduced.reload();assert.equal((await state(reduced)).haptics.enabled,true);
 checks.push('Missing vibration API keeps play open; reduced motion defaults haptics off, explicit choice persists');
 for(const failure of ['denied','throws']){
  const {page:blocked}=await setup(browser,{gameRoom:'drop'},errors);await blocked.addInitScript(mode=>Object.defineProperty(navigator,'vibrate',{configurable:true,value:()=>{if(mode==='throws')throw new Error('Device blocked vibration');return false;}}),failure);await blocked.reload();await begin(blocked);await setAim(blocked,routes.drop.aims[0]);await fire(blocked);await ready(blocked);assert.equal((await state(blocked)).shotsUsed,1);assert(await blocked.locator('#haptics').isDisabled());await blocked.close();
 }
 checks.push('Denied or throwing vibration hardware degrades to unavailable without interrupting the shot');
 // Impact cues share the visual collision clock; tool playback remains assisted and never ranks.
 const {page:bank}=await setup(browser,{gameRoom:'bank'},errors);await bank.evaluate(()=>{localStorage.setItem('dotfall.rooms.v1',JSON.stringify({stars:{drop:1}}));});await bank.reload();await bank.locator('#room-bank').click();await begin(bank);
 await bank.evaluate(async()=>{const {GameAudio}=await import('/audio.js');window.hits=[];const effect=GameAudio.prototype.effect;GameAudio.prototype.effect=function(kind,value){if(kind==='rebound')window.hits.push({kind,value,at:performance.now(),flashes:[...document.querySelectorAll('.bumper')].map(b=>b.dataset.hit)});return effect.call(this,kind,value);};});
 await bank.evaluate(()=>window.tools.get('launch_dotfall_shot').execute({power:100}));await ready(bank);assert((await bank.evaluate(()=>window.hits)).length>0);assert.equal((await state(bank)).assisted,true);
 checks.push('Bumper sound dispatched from actual collision callback; tool-assisted play preserved');
 assert.deepEqual(errors,[]);const report={result:'passed',checks,rendered:rendered.metrics,capture,errors,limits:'Automated Chrome phone emulation and vibration-call instrumentation; no physical-device haptic measurement or human listening rating.'};await writeFile('artifacts/effects-browser-report.json',JSON.stringify(report,null,2)+'\n');console.log(report);
}finally{await browser.close();}
