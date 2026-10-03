import {takeShot,missShot,type Round} from './engine.js';
import {simulateShot,type Aim} from './physics.js';
import type {Room} from './rooms.js';
export const RULES_VERSION='2-bumper-start';
// Human pulls can point in any direction; tool controls keep their narrower range.
export function validAim(value:unknown):value is Aim{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const a=value as Aim;
 return Object.keys(a).length===2&&Number.isFinite(a.angle)&&a.angle>=-180&&a.angle<=180&&Number.isFinite(a.power)&&a.power>=0&&a.power<=100;
}
export function fireShot(round:Round,room:Room,aim:Aim){
 if(!validAim(aim)||round.outcome!=='playing')return null;
 const shot=simulateShot(round.board,aim,room.bumpers);
 const banked=shot.collisions.some(hit=>hit.target==='bumper');
 const turn=shot.column===null?null:takeShot(round,shot.column,room,banked);
 const state=turn?.state??missShot(round,room);
 return state?{shot,turn,state}:null;
}
