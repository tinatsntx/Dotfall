import {HEIGHT,WIDTH,type Board} from './engine.js';
// Cell coordinates keep power behavior identical on phones and desktops: the
// board spans x 0–7 and y 0–8, y grows downward, and the field sits above it.
// A plunger lane runs up the right side and over an arch; power alone decides
// how fast the dot leaves the arch, and so how far left it travels.
export interface Aim {power:number}
export interface FlightPoint {x:number;y:number;t:number}
export interface Bumper {x:number;y:number;r:number}
export interface Collision extends FlightPoint {target:'bumper'|'rail'|'ceiling';bumper?:number}
export interface PhysicalShot {column:number|null;path:FlightPoint[];reason:'landed'|'missed'|'full';impact:FlightPoint;rebounds:number;collisions:Collision[]}
export const LANE={x:7.8,rest:3.8,travel:3,top:-2.1};
export const FIELD={left:.3,right:6.7,ceiling:-3.4};
export const EXIT={x:6.7,y:-3.4};
export const BUMPERS=[{x:1.7,y:-.9,r:.36},{x:3,y:-2.2,r:.28}] as const;
const BALL=.36,SIDE=.3;
const clamp=(power:number)=>Math.max(0,Math.min(100,power));
export const exitSpeed=(power:number)=>.1+clamp(power)*.058;
// How far the plunger cap sits below its rest position for a given power.
export const compression=(power:number)=>LANE.travel*clamp(power)/100;
// The plunger follows the pull one to one after a short deadzone. A pull maps
// to whole percents so a shot can be repeated exactly.
export function pullPower(dy:number,cell:number):number{
 return Math.round(clamp((dy-cell*.25)/(cell*LANE.travel)*100));
}
export interface PullBand {from:number;to:number;column:number|null;bumper:boolean}
// Whole-percent pulls grouped by where they land on this board: the gauge beside
// the plunger. Bumper pulls form one zone, since their landing changes too fast to label.
export function pullBands(board:Board,bumpers:readonly Bumper[]=BUMPERS):PullBand[]{
 const bands:PullBand[]=[];
 for(let power=0;power<=100;power++){
  const shot=simulateShot(board,{power},bumpers),bumper=shot.collisions.some(hit=>hit.target==='bumper'),last=bands[bands.length-1];
  if(last&&last.bumper===bumper&&(bumper||last.column===shot.column))last.to=power;else bands.push({from:power,to:power,column:bumper?null:shot.column,bumper});
 }
 return bands;
}
export function simulateShot(board:Board,aim:Aim,bumpers:readonly Bumper[]=BUMPERS):PhysicalShot{
 const power=clamp(aim.power),speed=exitSpeed(power),lane=18+power*.06,gravity=6.8,dt=1/120;
 let x=LANE.x,y=LANE.rest+compression(power),t=0;
 const path:FlightPoint[]=[{x,y,t}],collisions:Collision[]=[];let rebounds=0,bumps=0;
 // The lane and arch are a guide rail: they only carry the dot to the exit.
 for(const rise=y-LANE.top,steps=Math.ceil(rise/.3);path.length<=steps;){y-=rise/steps;t+=rise/steps/lane;path.push({x,y,t});}
 const rx=LANE.x-EXIT.x,ry=LANE.top-EXIT.y,arc=Math.PI/2*Math.hypot(rx,ry)/Math.SQRT2;
 for(let i=1;i<=16;i++){const turn=i/16*Math.PI/2;x=EXIT.x+rx*Math.cos(turn);y=LANE.top-ry*Math.sin(turn);t+=arc/16/(lane+(Math.max(speed,1.4)-lane)*(i-.5)/16);path.push({x,y,t});}
 x=EXIT.x;y=EXIT.y;let vx=-speed,vy=0;
 const rest=(column:number)=>HEIGHT-board[column].length-.5;
 for(let step=1;step<=1800;step++){
  x+=vx*dt;y+=vy*dt+gravity*dt*dt*.5;vy+=gravity*dt;t+=dt;
  if(y<FIELD.ceiling){y=FIELD.ceiling;vy=Math.abs(vy)*.78;rebounds++;collisions.push({x,y,t,target:'ceiling'});}
  if(x<FIELD.left&&vx<0){x=FIELD.left;vx=Math.abs(vx)*.85;rebounds++;collisions.push({x,y,t,target:'rail'});}
  else if(x>FIELD.right&&vx>0){x=FIELD.right;vx=-Math.abs(vx)*.85;rebounds++;collisions.push({x,y,t,target:'rail'});}
  for(const [bumper,b] of bumpers.entries()){const dx=x-b.x,dy=y-b.y,d=Math.hypot(dx,dy),r=b.r+BALL;if(d<r&&d>.001){const nx=dx/d,ny=dy/d,into=vx*nx+vy*ny;if(into<0){
   // Full bounce for the first few hits, then the bumpers go soft so a rally always ends.
   const bounce=1+.78*Math.max(.25,1-Math.max(0,bumps++-3)*.2);vx-=bounce*into*nx;vy-=bounce*into*ny;x=b.x+nx*(r+.001);y=b.y+ny*(r+.001);rebounds++;collisions.push({x,y,t,target:'bumper',bumper});}}}
  // The dot belongs to the column it is over. A taller neighbor is a wall, so
  // a dot that meets the side of a stack drops into the gap beside it.
  const column=Math.max(0,Math.min(WIDTH-1,Math.floor(x)));
  if(column>0&&y>rest(column-1)&&x-column<SIDE&&vx<0){x=column+SIDE;vx=-vx*.35;}
  else if(column<WIDTH-1&&y>rest(column+1)&&column+1-x<SIDE&&vx>0){x=column+1-SIDE;vx=-vx*.35;}
  const p={x,y,t};path.push(p);
  if(vy>0&&y>=rest(column)){
   if(board[column].length>=HEIGHT)return{column:null,path,reason:'full',impact:p,rebounds,collisions};
   // Settle into the cell so the flight ends exactly where the dot rests.
   const impact={x:column+.5,y:rest(column),t:t+.04};path.push(impact);
   return{column,path,reason:'landed',impact,rebounds,collisions};
  }
 }
 return{column:null,path,reason:'missed',impact:path[path.length-1],rebounds,collisions};
}
