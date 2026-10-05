import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';
import {localDatabase} from '../scripts/local-d1.mjs';
import {AimClock,timeTarget,withinTime} from '../dist/timer.js';
import {ROOMS} from '../dist/rooms.js';
import {DAILY} from '../dist/daily-table.js';
import {dailyRoom,dayNumber} from '../dist/daily.js';
import {mergeProgress,cleanProgress} from '../dist/account.js';
import {emptyProgress,saveWin} from '../dist/progress.js';
import {RULES_VERSION} from '../dist/gameplay.js';
import {replayWin} from '../dist/replay.js';
import {ticket} from './tickets.mjs';
const routes=JSON.parse(await readFile(new URL('./room-routes.json',import.meta.url)));
const record=()=>({roomId:'drop',rulesVersion:RULES_VERSION,assisted:false,shots:routes.drop.aims});
async function call(DB,path,method='GET',data,email='one@sites.test',origin='https://game.test'){
 const headers={Origin:origin,'Content-Type':'application/json'};if(email)headers['oai-authenticated-user-email']=email;
 return worker.fetch(new Request('https://game.test'+path,{method,headers,...(data===undefined?{}:{body:JSON.stringify(data)})}),{DB});
}
test('clock counts aiming only, survives pause/resume, and resets',()=>{
 let now=0;const clock=new AimClock(()=>now);assert.equal(clock.elapsed(),0);now=1000;assert.equal(clock.elapsed(),0);
 clock.start();now=3000;clock.pause();assert.equal(clock.elapsed(),2000);now=100000;assert.equal(clock.elapsed(),2000);
 clock.start();now+=1000;clock.pause();assert.equal(clock.elapsed(),3000);clock.reset();assert.equal(clock.elapsed(),0);
});
test('room targets decrease, daily targets use shared par, endless stays open',()=>{
 assert.deepEqual(ROOMS.map(timeTarget),[120000,120000,100000,100000,80000,80000,80000]);
 const date='2026-10-05',room=dailyRoom(date);assert.equal(timeTarget(room),DAILY[dayNumber(date)%DAILY.length].par*10000);
 assert(withinTime(ROOMS[0],120000));assert(!withinTime(ROOMS[0],120001));
});
test('an overtime win keeps progression and caps three stars at two',()=>{
 const state=replayWin(record()).state,p=emptyProgress();saveWin({setItem(){}},p,ROOMS[0],state,false);
 assert.equal(p.stars.drop,2);assert.equal(p.best.drop,80);
});
test('cloud merge retains best progress on both devices and derives daily streaks',()=>{
 const a=emptyProgress(),b=emptyProgress();a.stars.drop=3;b.stars.bank=2;b.stars.drop=1;a.daily['2026-10-04']=2;b.daily['2026-10-05']=3;
 b.streak={last:'2026-10-05',count:999,best:999};const merged=mergeProgress(a,b);assert.deepEqual(merged.stars,{drop:3,bank:2});assert.equal(merged.streak.count,2);assert.equal(merged.streak.best,2);
 assert.equal(cleanProgress({...a,wear:{hat:'script',cabinet:'malicious'}}).wear.hat,'none');
});
test('profile is authenticated, email scoped, private, and never changes leaderboard scores',async()=>{
 const DB=await localDatabase();try{
  assert.equal((await call(DB,'/api/profile','GET',undefined,null)).status,401);
  assert.equal((await call(DB,'/api/profile','PUT',emptyProgress(),'one@sites.test','https://evil.test')).status,403);
  const p=emptyProgress();p.stars.drop=3;p.wear.hat='halo';const first=await call(DB,'/api/profile','PUT',p);assert.equal(first.status,200);
  const other=await (await call(DB,'/api/profile','GET',undefined,'two@sites.test')).json();assert.deepEqual(other.progress.stars,{});assert.deepEqual(other.history,[]);
  const mine=await (await call(DB,'/api/profile')).json();assert.equal(mine.progress.stars.drop,3);assert.equal(mine.progress.wear.hat,'halo');assert(!JSON.stringify(mine).includes('@'));
  assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM room_scores').first()).n,0);
  const two=emptyProgress();two.stars.bank=2;await call(DB,'/api/profile','PUT',two);assert.deepEqual((await (await call(DB,'/api/profile')).json()).progress.stars,{drop:3,bank:2});
 }finally{DB.close();}
});
test('cloud saves merge concurrent devices without losing earned room stars',async()=>{
 const DB=await localDatabase();try{const a=emptyProgress(),b=emptyProgress();a.stars.drop=3;b.stars.bank=2;
 const responses=await Promise.all([call(DB,'/api/profile','PUT',a),call(DB,'/api/profile','PUT',b)]);assert(responses.every(r=>r.status===200));
 assert.deepEqual((await (await call(DB,'/api/profile')).json()).progress.stars,{drop:3,bank:2});}finally{DB.close();}
});
test('only a server-clocked matching win ranks; retry history is idempotent',async()=>{
 const DB=await localDatabase();try{
  const unclocked=await (await call(DB,'/api/score','POST',record())).json();assert.equal(unclocked.ranked,false);assert.equal(unclocked.personal,null);
  const timed=await ticket(DB,record());const saved=await (await call(DB,'/api/score','POST',timed)).json();assert.equal(saved.ranked,true);assert.equal(saved.personal.rank,1);
  const count=saved.profile.history.length;const retry=await (await call(DB,'/api/score','POST',timed)).json();assert.equal(retry.profile.history.length,count);assert.equal(retry.newBest,false);
  assert(!JSON.stringify(retry.profile).includes('@'));assert(!JSON.stringify(retry.profile).includes('shots":['));
  const stolen=await (await call(DB,'/api/score','POST',timed,'two@sites.test')).json();assert.equal(stolen.ranked,false);assert.equal(stolen.personal,null);
 }finally{DB.close();}
});
test('server overtime prevents ranking but keeps the completed run in private history',async()=>{
 const DB=await localDatabase();try{
  const timed=await ticket(DB,record());await DB.prepare('UPDATE play_clocks SET elapsed_ms=120001 WHERE id=?').bind(timed.clockId).run();
  const data=await (await call(DB,'/api/score','POST',timed)).json();assert.equal(data.ranked,false);assert.equal(data.personal,null);assert.equal(data.profile.history[0].stars,2);assert.equal(data.profile.history[0].elapsedMs,120001);
  assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM room_scores').first()).n,0);
 }finally{DB.close();}
});
test('anonymous timed win can be claimed after sign-in only once',async()=>{
 const DB=await localDatabase();try{const timed=await ticket(DB,record(),null);
 assert.equal((await (await call(DB,'/api/score','POST',timed)).json()).ranked,true);
 assert.equal((await (await call(DB,'/api/score','POST',timed,'two@sites.test')).json()).ranked,false);
 }finally{DB.close();}
});
test('clock rejects cross-origin calls, skipped shots, forged pauses, and long animation exclusions',async()=>{
 const DB=await localDatabase();try{const id=randomUUID();
 assert.equal((await call(DB,'/api/clock','POST',{action:'start',id,roomId:'drop'},null,'https://evil.test')).status,403);
 assert.equal((await call(DB,'/api/clock','POST',{action:'start',id,roomId:'drop'},null)).status,200);
 assert.equal((await call(DB,'/api/clock','POST',{action:'pause',id,power:0,sequence:2},null)).status,400);
 assert.equal((await call(DB,'/api/clock','POST',{action:'pause',id,power:0,sequence:1,elapsed:0},null)).status,400);
 assert.equal((await call(DB,'/api/clock','POST',{action:'pause',id,power:record().shots[0].power,sequence:1},null)).status,200);
 await DB.prepare('UPDATE play_clocks SET resume_by=? WHERE id=?').bind(Date.now()-1,id).run();
 const resumed=await (await call(DB,'/api/clock','POST',{action:'resume',id,sequence:1},null)).json();assert.equal(resumed.valid,false);
 }finally{DB.close();}
});
