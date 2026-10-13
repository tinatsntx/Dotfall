import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';
import {localDatabase} from '../scripts/local-d1.mjs';
import {RoundActivity,ACTIVITY_KEY} from '../dist/activity-client.js';
import {RULES_VERSION,fireShot} from '../dist/gameplay.js';
import {newRound} from '../dist/engine.js';
import {ROOMS} from '../dist/rooms.js';
import {endlessRoom,localDate} from '../dist/daily.js';
const routes=JSON.parse(await readFile(new URL('./room-routes.json',import.meta.url)));
const make=(roomId='drop',shot=routes.drop.aims[0],issued=Date.now())=>({action:'start',id:issued+'.'+randomUUID(),roomId,rulesVersion:RULES_VERSION,firstShot:shot});
async function call(DB,data,options={}){
 const {method='POST',email=null,origin='https://game.test',query=''}=options;
 const headers={Origin:origin,'Content-Type':'application/json',...(email?{'oai-authenticated-user-email':email}:{})};
 return worker.fetch(new Request('https://game.test/api/activity'+query,{method,headers,...(data===undefined?{}:{body:JSON.stringify(data)})}),{DB});
}
const counts=(DB,room='drop')=>call(DB,undefined,{method:'GET',query:'?room='+room+'&version='+RULES_VERSION}).then(r=>r.json());
const complete=(start,shots=routes.drop.aims)=>({action:'complete',id:start.id,shots});
test('guest and signed-in starts/completions count rounds only; no backfill from profiles or scores',async()=>{
 const DB=await localDatabase();try{
  await DB.prepare('INSERT INTO player_saves VALUES (?,?,?)').bind('test@sites.test','{}',1).run();
  assert.deepEqual(await counts(DB),{roomId:'drop',rulesVersion:RULES_VERSION,starts:0,completions:0,trackingSince:null});
  const a=make(),b=make();
  assert.equal((await call(DB,a)).status,200);assert.equal((await call(DB,b,{email:'player@sites.test'})).status,200);
  assert.equal((await call(DB,complete(a))).status,200);assert.equal((await call(DB,complete(b),{email:'another@sites.test'})).status,200);
  const result=await counts(DB);assert.equal(result.starts,2);assert.equal(result.completions,2);assert(result.trackingSince>0);
  const rows=(await DB.prepare('SELECT * FROM round_receipts').all()).results;assert.equal(rows.length,2);
  assert(!JSON.stringify(rows).includes('@'));assert(!JSON.stringify(rows).includes(a.id));assert(!JSON.stringify(result).includes('id_hash'));
  assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM room_scores').first()).n,0);
 }finally{DB.close();}
});
test('concurrent requests and post-reload retries increment once; mismatched reuse cannot move a round',async()=>{
 const DB=await localDatabase();try{
  const a=make();assert((await Promise.all(Array.from({length:8},()=>call(DB,a)))).every(r=>r.status===200));
  assert((await Promise.all(Array.from({length:8},()=>call(DB,complete(a))))).every(r=>r.status===200));
  await call(DB,a);await call(DB,complete(a));assert.equal((await counts(DB)).starts,1);assert.equal((await counts(DB)).completions,1);
  assert.equal((await call(DB,{...a,roomId:'bank'})).status,400);assert.equal((await call(DB,{...a,firstShot:{power:99}})).status,400);
  assert.equal((await counts(DB,'bank')).starts,0);
 }finally{DB.close();}
});
test('terminal losses and endless runs count; unfinished, extra or forged shots cannot complete',async()=>{
 const DB=await localDatabase();try{
  const a=make();await call(DB,a);
  for(const data of [complete(make()),complete(a,a.firstShot?[a.firstShot]:[]),{...complete(a),score:999},complete(a,[...routes.drop.aims,{power:1}]),complete(a,[{power:1000}])])assert.equal((await call(DB,data)).status,400);
  for(const room of [ROOMS[0],endlessRoom(42)]){
   let state=newRound(room);const shots=[];while(state.outcome==='playing'){shots.push({power:0});state=fireShot(state,room,{power:0}).state;}
   assert.equal(state.outcome,'lost');const b={...make(room.id,shots[0]),...(room.endless?{seed:42}:{})};
   assert.equal((await call(DB,b)).status,200);assert.equal((await call(DB,complete(b,shots))).status,200);
   assert.equal((await counts(DB,room.id)).completions,1);
  }
  assert.equal((await counts(DB)).starts,2);
 }finally{DB.close();}
});
test('separate room, daily, endless and rules boundaries; protected endpoints remain protected',async()=>{
 const DB=await localDatabase();try{
  for(const room of ['drop','bank','daily-'+localDate(),'endless']){const a={...make(room),...(room==='endless'?{seed:42}:{})};assert.equal((await call(DB,a)).status,200);assert.equal((await counts(DB,room)).starts,1);}
  for(const data of [{...make(),email:'victim@sites.test'},{...make(),rulesVersion:'old'},{...make(),roomId:'unknown'},{...make(),firstShot:{power:4,column:2}},make('endless'),{...make('endless'),seed:Infinity}])assert.equal((await call(DB,data)).status,400);
  assert.equal((await call(DB,make(),{origin:'https://evil.test'})).status,403);
  assert.equal((await call(DB,undefined,{method:'DELETE'})).status,405);
  assert.equal((await call(DB,undefined,{method:'GET',query:'?room=drop&version=old'})).status,400);
  for(const [path,method]of [['profile','GET'],['score','POST'],['my-score','DELETE']])assert.equal((await worker.fetch(new Request('https://game.test/api/'+path,{method,headers:{Origin:'https://game.test'}}),{DB})).status,401);
 }finally{DB.close();}
});
test('expired receipts cannot be counted again and cleanup never removes aggregate counts',async()=>{
 const DB=await localDatabase();try{
  const a=make('drop',routes.drop.aims[0],Date.now()-7*86400000+60000);await call(DB,a);await call(DB,complete(a));
  // Advance the real protocol timestamp without changing it on a retried event.
  const realNow=Date.now;Date.now=()=>realNow()+120000;
  try{assert.equal((await call(DB,a)).status,400);assert.equal((await call(DB,complete(a))).status,400);assert.equal((await call(DB,make())).status,200);}finally{Date.now=realNow;}
  assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM round_receipts').first()).n,1);
  const data=await counts(DB);assert.equal(data.starts,2);assert.equal(data.completions,1);
 }finally{DB.close();}
});
test('malformed/oversized requests and unavailable storage expose no pretend zero',async()=>{
 const DB=await localDatabase();try{
  for(const body of ['{broken',' '.repeat(20000)])assert.equal((await worker.fetch(new Request('https://game.test/api/activity',{method:'POST',headers:{Origin:'https://game.test','Content-Type':'application/json'},body}),{DB})).status,400);
  assert.equal((await call(undefined,undefined,{method:'GET',query:'?room=drop&version='+RULES_VERSION})).status,503);
  assert.equal((await counts(DB)).starts,0);
 }finally{DB.close();}
});
const memory=()=>{const m=new Map();return{get length(){return m.size;},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
test('client persists one event through lost responses/reload/sign-in and never invents completion',async()=>{
 const DB=await localDatabase(),storage=memory();try{
  let lose=true;const send=async d=>{const r=await call(DB,d);assert.equal(r.status,200);if(lose)throw Error('Lost response');};
  const client=new RoundActivity(storage,()=>{},send),event=client.start(ROOMS[0],routes.drop.aims[0]);await client.flush();
  assert.equal((await counts(DB)).starts,1);assert.equal((await counts(DB)).completions,0);
  client.complete(event,routes.drop.aims);await client.flush();lose=false;
  const reloaded=new RoundActivity(storage,()=>{},send);await reloaded.flush();await reloaded.flush();
  assert.equal((await counts(DB)).starts,1);assert.equal((await counts(DB)).completions,1);assert.equal(storage.length,0);
 }finally{DB.close();}
});
test('completion queued during start request is delivered without waiting for retry interval',async()=>{
 const DB=await localDatabase();try{
  let release;const gate=new Promise(r=>release=r);let first=true;
  const client=new RoundActivity(memory(),()=>{},async d=>{if(first){first=false;await gate;}assert.equal((await call(DB,d)).status,200);});
  const event=client.start(ROOMS[0],routes.drop.aims[0]);client.complete(event,routes.drop.aims);release();await client.flush();
  assert.equal((await counts(DB)).starts,1);assert.equal((await counts(DB)).completions,1);
 }finally{DB.close();}
});
test('client works without storage and ignores malformed local queues',async()=>{
 for(const storage of [null,{getItem(){return '{bad';},setItem(){throw Error('Disabled');}}]){
  const sent=[],client=new RoundActivity(storage,()=>{},async d=>{sent.push(d);});await client.flush();assert.equal(sent.length,0);
  client.start(ROOMS[0],{power:0});await client.flush();assert.equal(sent.length,1);
 }
});
test('two offline tabs keep separate pending rounds and a reload recovers both',async()=>{
 const DB=await localDatabase(),storage=memory();try{
  const offline=async()=>{throw Error('Offline');},a=new RoundActivity(storage,()=>{},offline),b=new RoundActivity(storage,()=>{},offline);
  a.start(ROOMS[0],routes.drop.aims[0]);b.start(ROOMS[0],routes.drop.aims[0]);await Promise.all([a.flush(),b.flush()]);assert.equal(storage.length,2);
  const restored=new RoundActivity(storage,()=>{},async d=>{assert.equal((await call(DB,d)).status,200);});await restored.flush();
  assert.equal((await counts(DB)).starts,2);assert.equal(storage.length,0);
 }finally{DB.close();}
});
test('an in-flight tab cannot erase another tab completion or unrelated round',async()=>{
 const DB=await localDatabase(),storage=memory();try{
  let release;const gate=new Promise(r=>release=r);let first=true;
  const a=new RoundActivity(storage,()=>{},async d=>{if(first){first=false;await gate;}assert.equal((await call(DB,d)).status,200);});
  const event=a.start(ROOMS[0],routes.drop.aims[0]),b=new RoundActivity(storage,()=>{},async()=>{throw Error('Offline');});
  b.complete(event,routes.drop.aims);b.start(ROOMS[0],routes.drop.aims[0]);await b.flush();release();await a.flush();
  assert.equal((await counts(DB)).starts,2);assert.equal((await counts(DB)).completions,1);assert.equal(storage.length,0);
 }finally{DB.close();}
});
