import type {Database} from './database.js';
import {cleanProgress,mergeProgress,type Profile,type HistoryEntry} from './account.js';
import {emptyProgress,saveWin} from './progress.js';
import {earnedStars,type Room} from './rooms.js';
import type {Round} from './engine.js';
import type {WinRecord} from './replay.js';
export async function accountKey(email:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(email)))).map(b=>b.toString(16).padStart(2,'0')).join('');}
export async function readProfile(db:Database,email:string):Promise<Profile>{
 const row=await db.prepare('SELECT data FROM player_saves WHERE email=?').bind(email).first<{data:string}>();
 const history=await db.prepare('SELECT room_id AS roomId,rules_version AS rulesVersion,score,stars,shots,ended_at AS endedAt,elapsed_ms AS elapsedMs,ranked FROM player_history WHERE email=? ORDER BY ended_at DESC,rowid DESC LIMIT 50').bind(email).all<HistoryEntry>();
 return {progress:row?cleanProgress(JSON.parse(row.data)):emptyProgress(),history:history.results.map(h=>({...h,ranked:Boolean(h.ranked)}))};
}
export async function saveProfile(db:Database,email:string,input:unknown):Promise<Profile>{
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid cloud save.');
 const incoming=cleanProgress(input);
 for(let attempt=0;attempt<5;attempt++){
  const row=await db.prepare('SELECT data,revision FROM player_saves WHERE email=?').bind(email).first<{data:string;revision:number}>();
  const data=JSON.stringify(mergeProgress(row?cleanProgress(JSON.parse(row.data)):emptyProgress(),incoming));
  const result=row?await db.prepare('UPDATE player_saves SET data=?,revision=revision+1 WHERE email=? AND revision=?').bind(data,email,row.revision).run():await db.prepare('INSERT INTO player_saves (email,data,revision) VALUES (?,?,1) ON CONFLICT(email) DO NOTHING').bind(email,data).run();
  if(result.meta?.changes===1)return readProfile(db,email);
 }
 throw Error('Cloud save changed on another device. Please retry.');
}
export async function saveHistory(db:Database,email:string,room:Room,state:Round,record:WinRecord,elapsed:number|null,ranked:boolean){
 const id=await accountKey(JSON.stringify(record)),stars=room.endless?0:Math.min(earnedStars(room,state),ranked?3:2);
 await db.prepare('INSERT INTO player_history (email,run_id,room_id,rules_version,score,stars,shots,ended_at,elapsed_ms,ranked) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(email,run_id) DO NOTHING').bind(email,id,room.id,record.rulesVersion,state.score,stars,state.shots,Date.now(),elapsed??-1,Number(ranked)).run();
 const p=(await readProfile(db,email)).progress;saveWin({setItem(){}},p,room,state,ranked);await saveProfile(db,email,p);
}
