import test from 'node:test';
import assert from 'node:assert/strict';
import {newRound,takeShot} from '../dist/engine.js';
import {ROOMS} from '../dist/rooms.js';
import {simulateShot} from '../dist/physics.js';
import {fireShot} from '../dist/gameplay.js';
test('a bumper starts at ×2, continues at ×3, and never changes collections',()=>{
 const base=takeShot(newRound(),0),bank=takeShot(newRound(),0,ROOMS[2],true);
 assert.deepEqual(bank.frames.filter(f=>f.kind==='clear').map(f=>f.wave),[2,3]);assert.equal(bank.state.score,290);
 assert.deepEqual(bank.state.board,base.state.board);assert.deepEqual(bank.state.collected,base.state.collected);
});
test('physical gameplay applies the bumper bonus; rails alone never earn it',()=>{
 const room=ROOMS[2],r=newRound(room);let bank,rail;
 for(let angle=15;angle<=165;angle+=2)for(let power=0;power<=100;power+=5){const aim={angle,power},shot=simulateShot(r.board,aim,room.bumpers);if(shot.column!==0)continue;const hit=shot.collisions.some(c=>c.target==='bumper');if(hit)bank??=aim;else if(shot.rebounds)rail??=aim;}
 assert(bank);assert(rail);assert.equal(fireShot(r,room,bank).state.score,290);assert.equal(fireShot(r,room,rail).state.score,180);
});
test('collision records are chronological, exact, and identify their bumper',()=>{
 const r=newRound(),shot=simulateShot(r.board,{angle:35,power:100});
 assert.equal(shot.collisions.length,shot.rebounds);assert(shot.collisions.some(c=>c.target==='bumper'));
 for(const [i,hit] of shot.collisions.entries()){assert(hit.t>0&&hit.t<=shot.impact.t);if(i)assert(hit.t>=shot.collisions[i-1].t);if(hit.target==='bumper')assert([0,1].includes(hit.bumper));}
 const drop=simulateShot(newRound(ROOMS[0]).board,{angle:90,power:0},ROOMS[0].bumpers);assert(!drop.collisions.some(c=>c.target==='bumper'));
});
