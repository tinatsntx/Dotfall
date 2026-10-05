import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ROOMS,earnedStars,bumpersAt,ringAt} from '../dist/rooms.js';
import {newRound,takeShot,findMatches,CLASSIC_RULES} from '../dist/engine.js';
import {simulateShot,BUMPERS,LANE} from '../dist/physics.js';
import {readProgress,saveWin,unlocked,emptyProgress,PROGRESS_KEY} from '../dist/progress.js';
import {fireShot,ringPass} from '../dist/gameplay.js';
const routes=JSON.parse(await readFile(new URL('./room-routes.json',import.meta.url)));
for(const room of ROOMS)test(`${room.name} has a legal authored board, a real-power win, and attainable stars`,()=>{
 assert.equal(room.board.length,8);assert(room.board.every(row=>row.length===7&&/^[RBGYrbgy.]+$/.test(row)));
 assert.equal(room.queue.length,room.shots);assert.equal(room.leftovers.length,7);assert.equal(findMatches(newRound(room).board).length,0);
 let s=newRound(room);for(const [i,aim] of routes[room.id].aims.entries()){
  const shot=simulateShot(s.board,aim,bumpersAt(room,s.shots));assert.equal(shot.column,routes[room.id].columns[i]);
  assert(!shot.collisions.some(c=>c.target==='bumper'));assert(!ringPass(shot,ringAt(room,s.shots)));s=fireShot(s,room,aim).state;
 }assert.equal(s.outcome,'won');assert.equal(s.score,routes[room.id].score);assert.equal(s.shots,routes[room.id].shots);
 assert(earnedStars(room,s)>=2||room.stars.score<=s.score);assert(room.shots-s.shots>=room.stars.shotsLeft);
 let best=newRound(room);for(const aim of routes[room.id].best.aims)best=fireShot(best,room,aim).state;
 assert.equal(best.outcome,'won');assert.equal(best.score,routes[room.id].best.score);assert.equal(earnedStars(room,best),3);
});
test('room 3 retains every original fixture setting and the shared plunger lane',()=>{
 const r=ROOMS[2];for(const k of ['board','queue','leftovers','goals','shots'])assert.deepEqual(r[k],CLASSIC_RULES[k]);
 assert.deepEqual(r.bumpers,BUMPERS);assert.deepEqual(LANE,{x:7.8,rest:3.8,travel:3,top:-2.1});assert.deepEqual(newRound(r),newRound());
});
test('rooms 3, 4 and 5 are different puzzles with different winning routes',()=>{
 const key=id=>JSON.stringify(routes[id].aims);assert.notEqual(key('rebound'),key('tight'));assert.notEqual(key('rebound'),key('pinball'));assert.notEqual(key('tight'),key('pinball'));
 assert.notDeepEqual(ROOMS[3].board,ROOMS[2].board);assert.equal(ROOMS[4].bumpers.length,3);
 assert.equal(ROOMS.length,7);assert.deepEqual(ROOMS.map(r=>r.id),['drop','bank','rebound','tight','pinball','locked','shift']);assert.equal(new Set(ROOMS.map(r=>key(r.id))).size,7);
 assert(ROOMS[5].board.some(row=>/[rbgy]/.test(row)));assert.equal(ROOMS[6].shift.length,2);assert.equal(ROOMS[0].rings.length,0);
});
test('in rooms 4 and 5 a clean win with one bumper cascade earns three stars',()=>{
 for(const [index,powers] of [[3,[60,40,44,66,92,59,3,25,25]],[4,[4,36,24,64,25,15,3,4,4,5,15]]]){
  const room=ROOMS[index];let state=newRound(room),bumped=0;
  for(const power of powers){const fired=fireShot(state,room,{power});if(fired.shot.collisions.some(c=>c.target==='bumper'))bumped++;state=fired.state;}
  assert.equal(bumped,1);assert.equal(state.outcome,'won');assert.equal(earnedStars(room,state),3);
  let clean=newRound(room);for(const aim of routes[room.id].aims)clean=fireShot(clean,room,aim).state;assert.equal(earnedStars(room,clean),2);
 }
});
test('only a win unlocks the next room; progress survives reload and bad storage',()=>{
 let saved;const storage={getItem(){return saved??null;},setItem(k,v){assert.equal(k,PROGRESS_KEY);saved=v;}};
 const p=readProgress(storage);assert(unlocked(p,0));assert(!unlocked(p,1));
 saveWin(storage,p,ROOMS[0],newRound(ROOMS[0]));assert(!unlocked(p,1));
 let s=newRound(ROOMS[0]);for(const c of routes.drop.columns)s=takeShot(s,c,ROOMS[0]).state;
 assert(saveWin(storage,p,ROOMS[0],s));assert(unlocked(readProgress(storage),1));assert(!unlocked(p,2));
 assert.deepEqual(readProgress({getItem(){return '{bad';}}),emptyProgress());assert.deepEqual(emptyProgress().stars,{});
 assert.equal(saveWin({setItem(){throw Error();}},p,ROOMS[0],s),false);
});
