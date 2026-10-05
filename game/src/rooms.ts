import {CLASSIC_RULES,RESERVES,type RoomRules,type Round} from './engine.js';
import {BUMPERS,type Bumper} from './physics.js';

export interface Ring {x:number;y:number}
export interface Room extends RoomRules {
 id:string; name:string; bumpers:readonly Bumper[];
 // Alternate bumper layouts, taken in turn, one per shot.
 shift?:readonly (readonly Bumper[])[];
 // The lit skill-shot ring steps through these, one per shot.
 rings:readonly Ring[];
 stars:{shotsLeft:number;score:number};
}
export const bumpersAt=(room:Room,shot:number):readonly Bumper[]=>room.shift?room.shift[shot%room.shift.length]:room.bumpers;
export const ringAt=(room:Room,shot:number):Ring|null=>room.rings.length?room.rings[shot%room.rings.length]:null;
// Each ring sits on the clean flight of one stretch of pulls, clear of every bumper.
export const RINGS:readonly Ring[]=[{x:5.57,y:-.65},{x:4.67,y:-1.49},{x:3.99,y:-1.73}];
export const CORNER:readonly Bumper[]=[{x:1.5,y:-1,r:.4}];
const MID:Bumper={x:4.6,y:-1.2,r:.3};
// Bumper layouts with rings that stay clear of them; daily and endless rooms pick from these.
export const LAYOUTS:readonly {bumpers:readonly Bumper[];rings:readonly Ring[]}[]=[
 {bumpers:CORNER,rings:RINGS},{bumpers:BUMPERS,rings:RINGS},
 {bumpers:[...BUMPERS,MID],rings:[{x:5.57,y:-.65},{x:4.41,y:-2.37},{x:5.9,y:-2}]}
];
// Bumpers sit where only the strongest pulls reach them, so every gentler pull
// stays a clean drop. Later rooms each add one idea: a mid-field bumper, locked
// dots that need two matches, and a bumper that moves between shots.
// In rooms 4 and 5 a clean win plus one bumper cascade reaches three stars.
export const ROOMS:readonly Room[]=[
 {id:'drop',name:'The Drop Room',board:['.......','.......','.......','.......','.......','......B','......B','RRR...B'],queue:'RBGYRBGRYB',leftovers:['','','','','','',''],goals:{R:4,B:4},shots:10,bumpers:[],rings:[],stars:{shotsLeft:6,score:80}},
 {id:'bank',name:'The Bank Room',board:['.......','.......','.......','.BBB...','.RRRBGY','GYBGYBG','YBGYBGY','BGYBGYR'],queue:'RYGBGYRBRYGB',leftovers:RESERVES,goals:{R:5,B:5,G:5},shots:12,bumpers:CORNER,rings:RINGS,stars:{shotsLeft:4,score:500}},
 {id:'rebound',name:'The Rebound Room',...CLASSIC_RULES,bumpers:BUMPERS,rings:RINGS,stars:{shotsLeft:6,score:580}},
 {id:'tight',name:'The Tight Room',board:['.......','.G...R.','.Y...Y.','.B.B.GB','.RRRBGY','GYBGYBG','YBGYBGY','BGYBGYG'],queue:'RYGBGYRBRYGBGY',leftovers:RESERVES,goals:{R:6,B:6,G:6,Y:6},shots:14,bumpers:CORNER,rings:RINGS,stars:{shotsLeft:4,score:700}},
 {id:'pinball',name:'The Pinball Room',board:['.......','.......','.......','...BBB.','YGBRRR.','GBYGBYG','YGBYGBY','GYGBYGB'],queue:'RYGBGYRBRYGGBY',leftovers:[...RESERVES].reverse(),goals:{R:6,B:6,G:6,Y:6},shots:14,...LAYOUTS[2],stars:{shotsLeft:4,score:560}},
 {id:'locked',name:'The Locked Room',board:['.......','.......','.......','...bBB.','YGBRrR.','GBYGBYG','YGbYGBY','GYGBYGB'],queue:'RBYGGYRBRYGGBYRB',leftovers:[...RESERVES].reverse(),goals:{R:6,B:6,G:6,Y:6},shots:16,bumpers:CORNER,rings:RINGS,stars:{shotsLeft:3,score:800}},
 {id:'shift',name:'The Shifting Room',board:['.......','.......','.......','..YY...','.GRRBGY','GYBGYBG','YBGYBGY','BGYBGYG'],queue:'YRGBGYRBRYGGBY',leftovers:RESERVES,goals:{R:6,B:6,G:6,Y:6},shots:14,bumpers:CORNER,shift:[CORNER,[MID]],rings:[RINGS[0],RINGS[2]],stars:{shotsLeft:3,score:1100}}
];
export function earnedStars(room:Room,round:Round):number {
 if(round.outcome!=='won')return 0;
 return round.score>=room.stars.score?3:room.shots-round.shots>=room.stars.shotsLeft?2:1;
}
