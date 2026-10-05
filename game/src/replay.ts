import {newRound,type Round} from './engine.js';
import {fireShot,RULES_VERSION,validAim} from './gameplay.js';
import {roomById,endlessRoom,validSeed} from './daily.js';
import type {Room} from './rooms.js';
import type {Aim} from './physics.js';
export interface WinRecord {roomId:string;rulesVersion:string;assisted:false;shots:Aim[];seed?:number;clockId?:string}
// The room a record claims, or nothing if it is not shaped like a rankable run.
export function recordRoom(value:unknown):Room|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const data=value as WinRecord,endless=data.roomId==='endless';
 if(data.clockId!==undefined&&(!/^[a-f0-9-]{36}$/.test(data.clockId)))return null;
 const keys=Object.keys(data).filter(k=>k!=='clockId').sort().join(',');
 if(keys!==(endless?'assisted,roomId,rulesVersion,seed,shots':'assisted,roomId,rulesVersion,shots'))return null;
 const room=endless?(validSeed(data.seed)?endlessRoom(data.seed):undefined):roomById(data.roomId);
 if(!room||data.rulesVersion!==RULES_VERSION||data.assisted!==false||!Array.isArray(data.shots)||!data.shots.length||data.shots.length>room.shots||!data.shots.every(validAim))return null;
 return room;
}
export function replayWin(value:unknown):{room:Room;state:Round;record:WinRecord}|null{
 const room=recordRoom(value);if(!room)return null;
 const data=value as WinRecord;let state=newRound(room);
 for(const aim of data.shots){const fired=fireShot(state,room,aim);if(!fired)return null;state=fired.state;}
 // A room must be won; an endless run must be over.
 if(room.endless?state.outcome==='playing':state.outcome!=='won')return null;
 return {room,state,record:{roomId:room.id,rulesVersion:RULES_VERSION,assisted:false,shots:data.shots.map(a=>({power:a.power})),...(data.clockId?{clockId:data.clockId}:{}),...(room.endless?{seed:room.endless.seed}:{})}};
}
