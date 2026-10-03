import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ROOMS,earnedStars} from '../dist/rooms.js';
import {newRound,takeShot,findMatches,CLASSIC_RULES} from '../dist/engine.js';
import {simulateShot,BUMPERS,ORIGIN} from '../dist/physics.js';
import {readProgress,saveWin,unlocked,PROGRESS_KEY} from '../dist/progress.js';
import {fireShot} from '../dist/gameplay.js';
const routes=JSON.parse(await readFile(new URL('./room-routes.json',import.meta.url)));
for(const room of ROOMS)test(`${room.name} has a legal authored board and a real-aim win`,()=>{
 assert.equal(room.board.length,8);assert(room.board.every(row=>row.length===7&&/^[RBGY.]+$/.test(row)));
 assert.equal(room.queue.length,room.shots);assert.equal(room.leftovers.length,7);assert.equal(findMatches(newRound(room).board).length,0);
 let s=newRound(room);for(const [i,aim] of routes[room.id].aims.entries()){
  const shot=simulateShot(s.board,aim,room.bumpers);assert.equal(shot.column,routes[room.id].columns[i]);
  s=takeShot(s,shot.column,room).state;
 }assert.equal(s.outcome,'won');assert.equal(s.score,routes[room.id].score);assert.equal(s.shots,routes[room.id].shots);
 assert(earnedStars(room,s)>0);
});
test('room 3 retains every original fixture setting and the fixed sling',()=>{
 const r=ROOMS[2];for(const k of ['board','queue','leftovers','goals','shots'])assert.deepEqual(r[k],CLASSIC_RULES[k]);
 assert.deepEqual(r.bumpers,BUMPERS);assert.deepEqual(ORIGIN,{x:.65,y:-1.1});assert.deepEqual(newRound(r),newRound());
});
test('the last room three-star target is attainable through real bank shots',()=>{
 const room=ROOMS[4];let state=newRound(room);
 for(const aim of [{angle:17,power:70},{angle:15,power:70},{angle:15,power:80},{angle:15,power:80},{angle:15,power:40},{angle:15,power:70},{angle:15,power:60},{angle:15,power:60}])state=fireShot(state,room,aim).state;
 assert.equal(state.outcome,'won');assert.equal(earnedStars(room,state),3);assert(state.score>=room.stars.score);
});
test('only a win unlocks the next room; progress survives reload and bad storage',()=>{
 let saved;const storage={getItem(){return saved??null;},setItem(k,v){assert.equal(k,PROGRESS_KEY);saved=v;}};
 const p=readProgress(storage);assert(unlocked(p,0));assert(!unlocked(p,1));
 saveWin(storage,p,ROOMS[0],newRound(ROOMS[0]));assert(!unlocked(p,1));
 let s=newRound(ROOMS[0]);for(const c of [0,0])s=takeShot(s,c,ROOMS[0]).state;
 assert(saveWin(storage,p,ROOMS[0],s));assert(unlocked(readProgress(storage),1));assert(!unlocked(p,2));
 assert.deepEqual(readProgress({getItem(){return '{bad';}}),{stars:{},best:{}});
 assert.equal(saveWin({setItem(){throw Error();}},p,ROOMS[0],s),false);
});
