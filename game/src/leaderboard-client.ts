import {RULES_VERSION,validAim} from './gameplay.js';
import {roomById} from './rooms.js';
import type {WinRecord} from './replay.js';
import type {LeaderboardEntry,PersonalBest} from './database.js';
export const PENDING_KEY='dotfall.pending-win.v2';
export interface Session {signedIn:boolean;displayName:string|null;rulesVersion:string}
export interface BoardResponse {top:LeaderboardEntry[];personal:PersonalBest|null;total:number;newBest?:boolean}
async function leaderboardRequest<T>(path:string,options:RequestInit={}):Promise<T>{
 const response=await fetch(path,{credentials:'same-origin',cache:'no-store',...options});
 const data=await response.json();if(!response.ok)throw Error(typeof data.error==='string'?data.error:'Leaderboard unavailable. Please try again.');return data as T;
}
export const getSession=()=>leaderboardRequest<Session>('/api/session');
export const getBoard=(roomId:string)=>leaderboardRequest<BoardResponse>(`/api/leaderboard?room=${encodeURIComponent(roomId)}&version=${encodeURIComponent(RULES_VERSION)}`);
export const submitWin=(record:WinRecord)=>leaderboardRequest<BoardResponse>('/api/score',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(record)});
export const deleteMyScores=()=>leaderboardRequest<{removed:boolean}>('/api/my-score',{method:'DELETE'});
export function rememberWin(storage:Pick<Storage,'setItem'>,record:WinRecord){try{storage.setItem(PENDING_KEY,JSON.stringify(record));return true;}catch{return false;}}
export function pendingWin(storage:Pick<Storage,'getItem'>):WinRecord|null{
 try{const data=JSON.parse(storage.getItem(PENDING_KEY)??'null') as WinRecord|null,room=roomById(data?.roomId);
  if(!data||!room||data.rulesVersion!==RULES_VERSION||data.assisted!==false||!Array.isArray(data.shots)||!data.shots.length||data.shots.length>room.shots||!data.shots.every(validAim))return null;
  return data;
 }catch{return null;}
}
export function forgetWin(storage:Pick<Storage,'removeItem'>){try{storage.removeItem(PENDING_KEY);}catch{}}
