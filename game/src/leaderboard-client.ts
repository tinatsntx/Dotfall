import type {Profile} from './account.js';
import {RULES_VERSION} from './gameplay.js';
import {recordRoom,type WinRecord} from './replay.js';
import type {LeaderboardEntry,PersonalBest} from './database.js';
export const PENDING_KEY='dotfall.pending-win.v2';
export interface Session {signedIn:boolean;displayName:string|null;rulesVersion:string;accountKey?:string}
export interface BoardResponse {top:LeaderboardEntry[];personal:PersonalBest|null;total:number;newBest?:boolean;ranked?:boolean;profile?:Profile}
async function leaderboardRequest<T>(path:string,options:RequestInit={}):Promise<T>{
 const response=await fetch(path,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(5000),...options});
 const data=await response.json();if(!response.ok)throw Error(typeof data.error==='string'?data.error:'Leaderboard unavailable. Please try again.');return data as T;
}
export const getSession=()=>leaderboardRequest<Session>('/api/session');
export const getBoard=(roomId:string)=>leaderboardRequest<BoardResponse>(`/api/leaderboard?room=${encodeURIComponent(roomId)}&version=${encodeURIComponent(RULES_VERSION)}`);
export const submitWin=(record:WinRecord)=>leaderboardRequest<BoardResponse>('/api/score',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(record)});
export const deleteMyScores=()=>leaderboardRequest<{removed:boolean}>('/api/my-score',{method:'DELETE'});
export function rememberWin(storage:Pick<Storage,'setItem'>,record:WinRecord){try{storage.setItem(PENDING_KEY,JSON.stringify(record));return true;}catch{return false;}}
export function pendingWin(storage:Pick<Storage,'getItem'>):WinRecord|null{
 try{const data=JSON.parse(storage.getItem(PENDING_KEY)??'null') as WinRecord|null;
  return recordRoom(data)?data:null;
 }catch{return null;}
}
export function forgetWin(storage:Pick<Storage,'removeItem'>){try{storage.removeItem(PENDING_KEY);}catch{}}

export const getProfile=()=>leaderboardRequest<Profile>('/api/profile');
export const putProfile=(progress:Profile['progress'])=>leaderboardRequest<Profile>('/api/profile',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(progress)});
export interface ClockResponse {id:string;elapsedMs:number;valid:boolean;finished:boolean}
export const clockRequest=(data:object)=>leaderboardRequest<ClockResponse>('/api/clock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
