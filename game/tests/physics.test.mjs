import test from 'node:test';
import assert from 'node:assert/strict';
import {newRound,takeShot,missShot,fromRows} from '../dist/engine.js';
import {simulateShot,pullPower,pullBands,compression,LANE,BUMPERS} from '../dist/physics.js';
import {ROOMS} from '../dist/rooms.js';
// A generic test search can find a landing. The product has no destination picker.
function powerFor(board,column){for(let power=0;power<=100;power++){const shot=simulateShot(board,{power});if(shot.column===column)return{power};}throw new Error(`Unreachable column ${column+1}`);}
const empty=()=>fromRows(Array(8).fill('.......'));
test('more pull sends the dot farther left, one wide band per column',()=>{
 const columns=Array.from({length:66},(_,power)=>simulateShot(empty(),{power},[]).column);
 for(let p=1;p<columns.length;p++)assert(columns[p]<=columns[p-1]);
 assert.equal(columns[0],6);assert.equal(columns.at(-1),0);
 for(let c=0;c<7;c++)assert(columns.filter(x=>x===c).length>=6,`column ${c+1} band`);
 assert.equal(pullPower(-5,40),0);assert.equal(pullPower(10,40),0);assert.equal(pullPower(70,40),50);assert.equal(pullPower(1000,40),100);
 assert.equal(compression(0),0);assert.equal(compression(100),LANE.travel);
});
test('rail and bumper rebounds change the trajectory, and repeated input is deterministic',()=>{const b=newRound().board,before=structuredClone(b),aim={power:100},shot=simulateShot(b,aim);assert(shot.rebounds>=1);assert(shot.collisions.some(c=>c.target==='bumper'));assert.notEqual(shot.column,simulateShot(b,aim,[]).column);assert.deepEqual(simulateShot(b,aim),shot);assert(shot.path.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));assert(shot.path.at(-1).t<=15);assert.deepEqual(b,before);});
test('the flight ends in the cell where the dot rests, in the column it was over',()=>{
 for(const room of ROOMS){const board=newRound(room).board;for(let power=0;power<=100;power++){
  const shot=simulateShot(board,{power},room.bumpers);assert.equal(shot.reason,'landed');
  assert.equal(Math.floor(shot.path.at(-2).x),shot.column);
  assert.deepEqual({x:shot.impact.x,y:shot.impact.y},{x:shot.column+.5,y:8-board[shot.column].length-.5});
  assert.equal(shot.path.at(-1),shot.impact);for(const [i,p] of shot.path.entries())if(i)assert(p.t>shot.path[i-1].t);
 }}
});
test('a taller neighbor is a wall: a dot that meets its side drops into the gap',()=>{
 const flat=newRound().board,tall=newRound().board;tall[1].push('G','Y');assert.equal(tall[1].length,7);
 assert.equal(simulateShot(flat,{power:66},[]).column,1);assert.equal(simulateShot(tall,{power:66},[]).column,2);
});
test('a spent shot uses exactly one shot without modifying the board or reserves, and no pull times out',()=>{
 const r=newRound(),after=missShot(r);assert.equal(after.shots,1);assert.deepEqual(after.board,r.board);assert.deepEqual(after.cursors,r.cursors);assert.equal(r.shots,0);let loss=r;for(let i=0;i<16;i++)loss=missShot(loss);assert.equal(loss.outcome,'lost');assert.equal(missShot(loss),null);
 for(const room of ROOMS)for(const board of [newRound(room).board,empty(),fromRows(Array(8).fill('RBRBRBR').map((row,i)=>i<2?'.......':row))])for(let power=0;power<=100;power+=.25)assert.notEqual(simulateShot(board,{power},room.bumpers).reason,'missed');
});
test('the gauge bands cover every pull, name each column, and match the real landing',()=>{
 for(const room of ROOMS){const board=newRound(room).board,bands=pullBands(board,room.bumpers);
  assert.equal(bands[0].from,0);assert.equal(bands.at(-1).to,100);for(const [i,b] of bands.entries())if(i)assert.equal(b.from,bands[i-1].to+1);
  for(const b of bands)for(let power=b.from;power<=b.to;power++){const shot=simulateShot(board,{power},room.bumpers),hit=shot.collisions.some(c=>c.target==='bumper');assert.equal(hit,b.bumper);if(!hit)assert.equal(shot.column,b.column);}
  assert.equal(bands.some(b=>b.bumper),room.bumpers.length>0);
 }
 const clean=pullBands(newRound().board).filter(b=>!b.bumper);assert.deepEqual([...new Set(clean.map(b=>b.column))].sort(),[0,1,2,3,4,5,6]);assert(clean.every(b=>b.to-b.from>=4));
 const tall=newRound().board;while(tall[6].length<8)tall[6].push('R');assert(pullBands(tall,[]).some(b=>b.column===null&&!b.bumper));
});
test('full-stack contact cannot silently append a dot',()=>{const b=Array.from({length:7},()=>Array(8).fill('R'));const shot=simulateShot(b,{power:0});assert.equal(shot.column,null);assert.equal(shot.reason,'full');});
test('every column in the winning fixture is reachable through real power input',()=>{let round=newRound();for(const column of [0,1,3,3,4,0,2,2]){const aim=powerFor(round.board,column),shot=simulateShot(round.board,aim);round=takeShot(round,shot.column).state;}assert.equal(round.outcome,'won');assert.equal(round.score,580);assert.equal(round.shots,8);assert.equal(BUMPERS.length,2);});
