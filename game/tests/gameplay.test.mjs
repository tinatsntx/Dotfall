import test from 'node:test';
import assert from 'node:assert/strict';
import {newRound,takeShot} from '../dist/engine.js';
import {ROOMS} from '../dist/rooms.js';
import {simulateShot} from '../dist/physics.js';
import {fireShot,validAim} from '../dist/gameplay.js';
test('a bumper starts at ×2, continues at ×3, and never changes collections',()=>{
 const base=takeShot(newRound(),0),bank=takeShot(newRound(),0,ROOMS[2],true);
 assert.deepEqual(bank.frames.filter(f=>f.kind==='clear').map(f=>f.wave),[2,3]);assert.equal(bank.state.score,290);
 assert.deepEqual(bank.state.board,base.state.board);assert.deepEqual(bank.state.collected,base.state.collected);
});
test('physical gameplay applies the bumper bonus; rails alone never earn it',()=>{
 const room=ROOMS[1],r=newRound(room);let bank,rail;
 for(let power=0;power<=100;power++){const aim={power},shot=simulateShot(r.board,aim,room.bumpers);if(shot.column!==0)continue;const hit=shot.collisions.some(c=>c.target==='bumper');if(hit)bank??=aim;else if(shot.rebounds)rail??=aim;}
 assert(bank);assert(rail);const plain=takeShot(r,0,room).state.score,doubled=takeShot(r,0,room,true).state.score;assert(doubled>plain);
 assert.equal(fireShot(r,room,bank).state.score,doubled);assert.equal(fireShot(r,room,rail).state.score,plain);
});
test('collision records are chronological, exact, and identify their bumper',()=>{
 const r=newRound(),shot=simulateShot(r.board,{power:100});
 assert.equal(shot.collisions.length,shot.rebounds);assert(shot.collisions.some(c=>c.target==='bumper'));
 for(const [i,hit] of shot.collisions.entries()){assert(hit.t>0&&hit.t<=shot.impact.t);if(i)assert(hit.t>=shot.collisions[i-1].t);if(hit.target==='bumper')assert([0,1].includes(hit.bumper));}
 const drop=simulateShot(newRound(ROOMS[0]).board,{power:100},ROOMS[0].bumpers);assert(drop.rebounds>0);assert(!drop.collisions.some(c=>c.target==='bumper'));
});
test('a shot is its power and nothing else',()=>{
 for(const good of [{power:0},{power:45.5},{power:100}])assert(validAim(good));
 for(const bad of [{power:-1},{power:101},{power:NaN},{power:'50'},{angle:78,power:45},{},null,[50]])assert(!validAim(bad));
});
