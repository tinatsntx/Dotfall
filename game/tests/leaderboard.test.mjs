import test from 'node:test';
import {ticket} from './tickets.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker,{displayName} from '../dist/server.js';
import builtWorker from '../dist/server/index.js';
import {replayWin} from '../dist/replay.js';
import {RULES_VERSION,fireShot} from '../dist/gameplay.js';
import {newRound} from '../dist/engine.js';
import {ROOMS} from '../dist/rooms.js';
import {readBoard,saveBest} from '../dist/database.js';
import {localDatabase} from '../scripts/local-d1.mjs';
import {DAILY} from '../dist/daily-table.js';
import {dailyRoom,endlessRoom,dayNumber} from '../dist/daily.js';
const dailyRoutes=JSON.parse(await readFile(new URL('./daily-routes.json',import.meta.url)));
const routes=JSON.parse(await readFile(new URL('./room-routes.json',import.meta.url)));
const record=(room='drop')=>({roomId:room,rulesVersion:RULES_VERSION,assisted:false,shots:routes[room].aims});
function request(path,method='GET',payload,email='one@sites.test',origin='https://game.test'){
 const headers={'Content-Type':'application/json',Origin:origin};if(email){headers['oai-authenticated-user-email']=email;headers['oai-authenticated-user-full-name']='Tina Example';}
 return new Request('https://game.test'+path,{method,headers,...(payload!==undefined?{body:JSON.stringify(payload)}:{})});
}
test('server replay agrees with physical gameplay in all five rooms, including bank scoring',()=>{
 for(const room of ROOMS){let state=newRound(room);for(const aim of routes[room.id].aims)state=fireShot(state,room,aim).state;
  const replay=replayWin(record(room.id));assert(replay);assert.deepEqual(replay.state,state);assert.equal(state.outcome,'won');
 }
});
test('replay rejects losses, fabricated scores, forged bonus/columns, old rules, extra shots and assistance',()=>{
 const r=record();for(const bad of [{...r,assisted:true},{...r,assisted:undefined},{...r,score:999999},{...r,roomId:'other'},{...r,rulesVersion:'old'},{...r,shots:[]},{...r,shots:r.shots.slice(0,1)},{...r,shots:[...r.shots,r.shots[0]]},{...r,shots:Array(17).fill(r.shots[0])},{...r,shots:[{power:Infinity}]},{...r,shots:[{power:-1}]},{...r,shots:[{column:0,banked:true}]},{...r,shots:[{power:0,bumperHit:true}]},{...r,shots:[{angle:90,power:0}]}])assert.equal(replayWin(bad),null);
});
test('name comes only from the header, handles encoded Unicode, and never falls back to email',()=>{
 assert.equal(displayName(new Headers({'oai-authenticated-user-full-name':'Tina Example Person'})),'Tina P.');
 assert.equal(displayName(new Headers({'oai-authenticated-user-full-name':encodeURIComponent('Zoë García'),'oai-authenticated-user-full-name-encoding':'percent-encoded-utf-8'})),'Zoë G.');
 for(const value of ['', 'one@sites.test','<script>alert(1)</script>','%invalid'])assert.equal(displayName(new Headers({'oai-authenticated-user-full-name':value,'oai-authenticated-user-email':'one@sites.test'})),'Signed-in player');
});
test('bundled Worker saves only a signed-in verified win and exposes no email or shot record',async()=>{
 const DB=await localDatabase();try{
  for(const [email,origin,payload,status] of [[null,'https://game.test',record(),401],['one@sites.test','https://evil.test',record(),403],['one@sites.test','https://game.test',{...record(),assisted:true},422],['one@sites.test','https://game.test',{...record(),email:'victim@sites.test'},422]]){
   assert.equal((await builtWorker.fetch(request('/api/score','POST',payload,email,origin),{DB})).status,status);
  }
  assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM room_scores').first()).n,0);
  const timed=await ticket(DB,record());const response=await builtWorker.fetch(request('/api/score','POST',timed),{DB});assert.equal(response.status,200);
  const data=await response.json();assert.equal(data.newBest,true);assert.equal(data.personal.rank,1);assert.equal(data.personal.bestScore,80);assert.equal(data.top[0].name,'Tina E.');
  const serialized=JSON.stringify(data);assert(!serialized.includes('@'));assert(!serialized.includes('shot_record'));
  const repeat=await (await builtWorker.fetch(request('/api/score','POST',timed),{DB})).json();assert.equal(repeat.newBest,false);
  assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM room_scores').first()).n,1);
  const publicBoard=await (await worker.fetch(request('/api/leaderboard?room=drop&version='+RULES_VERSION,'GET',undefined,null),{DB})).json();assert.equal(publicBoard.personal,null);assert.equal(publicBoard.top.length,1);
 }finally{DB.close();}
});
test('daily and endless runs rank on their own boards; a closed daily and an unfinished run do not',async()=>{
 const DB=await localDatabase();try{
  const stamp=offset=>new Date(Date.now()+offset*864e5).toISOString().slice(0,10),daily=date=>({roomId:'daily-'+date,rulesVersion:RULES_VERSION,assisted:false,shots:dailyRoutes[dayNumber(date)%DAILY.length].clean.map(power=>({power}))});
  const today=await builtWorker.fetch(request('/api/score','POST',await ticket(DB,daily(stamp(0)))),{DB});assert.equal(today.status,200);assert.equal((await today.json()).personal.rank,1);
  assert.equal((await builtWorker.fetch(request('/api/score','POST',await ticket(DB,daily(stamp(1)))),{DB})).status,200);
  assert.equal((await builtWorker.fetch(request('/api/score','POST',daily(stamp(-5))),{DB})).status,422);
  assert.equal((await builtWorker.fetch(request('/api/leaderboard?room=daily-'+stamp(0)+'&version='+RULES_VERSION),{DB})).status,200);
  assert.equal((await builtWorker.fetch(request('/api/leaderboard?room=daily-2026-99-99&version='+RULES_VERSION),{DB})).status,400);
  const room=endlessRoom(42);let state=newRound(room);const shots=[];while(state.outcome==='playing'){shots.push({power:0});state=fireShot(state,room,{power:0}).state;}
  const run={roomId:'endless',rulesVersion:RULES_VERSION,assisted:false,seed:42,shots};
  assert.equal((await builtWorker.fetch(request('/api/score','POST',{...run,shots:shots.slice(0,-1)}),{DB})).status,422);
  const saved=await (await builtWorker.fetch(request('/api/score','POST',run),{DB})).json();assert.equal(saved.personal.bestScore,state.score);assert.equal(saved.top[0].shotsLeft,state.shots);
  const board=await (await builtWorker.fetch(request('/api/leaderboard?room=endless&version='+RULES_VERSION,'GET',undefined,null),{DB})).json();assert.equal(board.top.length,1);
  assert.deepEqual(JSON.parse((await DB.prepare("SELECT shot_record FROM room_scores WHERE room_id='endless'").first()).shot_record).seed,42);
  assert(dailyRoom(stamp(0)));
 }finally{DB.close();}
});
test('one best per player, room and version; ties use shots left and first achievement; top ten and full rank agree',async()=>{
 const DB=await localDatabase();try{
  const r=record();assert(await saveBest(DB,'one@sites.test','One P.',r,100,5));
  assert(!await saveBest(DB,'one@sites.test','One P.',r,99,9));assert(!await saveBest(DB,'one@sites.test','One P.',r,100,4));assert(await saveBest(DB,'one@sites.test','One P.',r,100,6));
  assert(await saveBest(DB,'one@sites.test','One P.',{...r,roomId:'bank'},999,9));assert(await saveBest(DB,'one@sites.test','One P.',{...r,rulesVersion:'legacy'},1000,9));
  for(let i=0;i<12;i++){await saveBest(DB,`player${i}@sites.test`,`Player ${String.fromCharCode(65+i)}.`,r,i<2?110:90,5);await DB.prepare('UPDATE room_scores SET achieved_at=? WHERE email=?').bind(100+i,`player${i}@sites.test`).run();}
  const board=await readBoard(DB,'drop',RULES_VERSION,'player11@sites.test');assert.equal(board.top.length,10);assert.equal(board.total,13);assert.equal(board.personal.rank,13);assert.equal(board.top[0].name,'Player A.');assert.equal(board.top[1].name,'Player B.');assert.equal(board.top[2].score,100);
  await saveBest(DB,'player11@sites.test','Player L.',r,110,6);assert.equal((await readBoard(DB,'drop',RULES_VERSION,'player11@sites.test')).personal.rank,1);
 }finally{DB.close();}
});
test('remove-my-score deletes only the header player, across rooms and versions',async()=>{
 const DB=await localDatabase();try{
  for(const email of ['one@sites.test','two@sites.test'])for(const id of ['drop','bank'])await saveBest(DB,email,'Player P.',{...record(),roomId:id},80,8);
  assert.equal((await worker.fetch(request('/api/my-score','DELETE',undefined,null),{DB})).status,401);
  const removed=await worker.fetch(request('/api/my-score','DELETE'),{DB});assert.deepEqual(await removed.json(),{removed:true});
  const rows=(await DB.prepare('SELECT email FROM room_scores').all()).results;assert.equal(rows.length,2);assert(rows.every(row=>row.email==='two@sites.test'));
 }finally{DB.close();}
});
test('bad JSON, oversized data, methods and unavailable bindings fail without writes',async()=>{
 const DB=await localDatabase();try{
  const base=request('/api/score','POST',record());assert.equal((await worker.fetch(new Request(base,{body:'{bad'}),{DB})).status,400);
  assert.equal((await worker.fetch(new Request(request('/api/score','POST',record()),{body:' '.repeat(20000)}),{DB})).status,400);
  assert.equal((await worker.fetch(request('/api/score'),{DB})).status,405);
  assert.equal((await worker.fetch(request('/api/leaderboard?room=drop&version=old'),{DB})).status,400);
  assert.equal((await worker.fetch(request('/api/score','POST',record()),{})).status,503);
  const session=await worker.fetch(request('/api/session'),{});assert.equal(session.headers.get('cache-control'),'private, no-store');assert(!JSON.stringify(await session.json()).includes('@'));
  assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM room_scores').first()).n,0);
 }finally{DB.close();}
});
