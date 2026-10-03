import {newRound,type Round} from './engine.js';
import {fireShot,RULES_VERSION,validAim} from './gameplay.js';
import {roomById,type Room} from './rooms.js';
import type {Aim} from './physics.js';
export interface WinRecord {roomId:string;rulesVersion:string;assisted:false;shots:Aim[]}
export function replayWin(value:unknown):{room:Room;state:Round;record:WinRecord}|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const data=value as WinRecord,room=roomById(data.roomId);
 if(Object.keys(data).sort().join(',')!=='assisted,roomId,rulesVersion,shots'||!room||data.rulesVersion!==RULES_VERSION||data.assisted!==false||!Array.isArray(data.shots)||!data.shots.length||data.shots.length>room.shots)return null;
 let state=newRound(room);
 for(const aim of data.shots){if(!validAim(aim))return null;const fired=fireShot(state,room,aim);if(!fired)return null;state=fired.state;}
 if(state.outcome!=='won')return null;
 return {room,state,record:{roomId:room.id,rulesVersion:RULES_VERSION,assisted:false,shots:data.shots.map(a=>({angle:a.angle,power:a.power}))}};
}
