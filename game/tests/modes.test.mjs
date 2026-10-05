import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {newRound,takeShot,findMatches,fromRows,streamColor,queuedPiece,waitingPiece,HEIGHT} from '../dist/engine.js';
import {simulateShot,pullBands} from '../dist/physics.js';
import {fireShot,ringPass,ringPulls,RING_BONUS,RULES_VERSION} from '../dist/gameplay.js';
import {ROOMS,bumpersAt,ringAt,earnedStars} from '../dist/rooms.js';
import {DAILY} from '../dist/daily-table.js';
import {seededRoom,dailyRoom,endlessRoom,dayNumber,localDate,roomById,validSeed,DAILY_SHOTS} from '../dist/daily.js';
import {replayWin} from '../dist/replay.js';
import {emptyProgress,readProgress,saveWin,lifetimeStars,liveStreak} from '../dist/progress.js';
import {HATS,CABINETS,dotling,wearHat} from '../dist/dotling.js';
import {resultText} from '../dist/share.js';
const dailyRoutes=JSON.parse(await readFile(new URL('./daily-routes.json',import.meta.url)));
const byId=id=>ROOMS.find(room=>room.id===id);
const play=(room,powers)=>{let state=newRound(room);for(const power of powers)state=fireShot(state,room,{power}).state;return state;};

test('every daily room in the table is legal, has a clean win at par, and a reachable three-star score',()=>{
 assert(DAILY.length>=60);assert.equal(dailyRoutes.length,DAILY.length);
 for(const [i,entry] of DAILY.entries()){
  const room={...seededRoom(entry.seed),id:'daily',name:'Daily',stars:{shotsLeft:Math.max(1,DAILY_SHOTS-entry.par-2),score:entry.gold}},route=dailyRoutes[i];
  assert.equal(route.seed,entry.seed);assert.equal(room.board.length,8);assert.equal(room.queue.length,room.shots);assert.equal(findMatches(newRound(room).board).length,0);
  let state=newRound(room);
  for(const power of route.clean){const shot=simulateShot(state.board,{power},bumpersAt(room,state.shots));assert(!shot.collisions.some(c=>c.target==='bumper'));assert(!ringPass(shot,ringAt(room,state.shots)));state=fireShot(state,room,{power}).state;}
  assert.equal(state.outcome,'won');assert.equal(state.shots,entry.par);assert(earnedStars(room,state)>=2);
  const gold=play(room,route.gold);assert.equal(gold.outcome,'won');assert.equal(earnedStars(room,gold),3);
 }
});
test('the daily room follows the calendar: same day same room, next day a new one, bad dates none',()=>{
 const a=dailyRoom('2026-10-05'),again=dailyRoom('2026-10-05'),b=dailyRoom('2026-10-06');
 assert.deepEqual(a,again);assert.equal(a.id,'daily-2026-10-05');assert.notDeepEqual({...a,id:''},{...b,id:''});assert.deepEqual(roomById('daily-2026-10-05'),a);
 for(const bad of ['2026-13-01','2026-02-30','20261005','daily','',null])assert.equal(dailyRoom(String(bad)),undefined);
 assert.equal(dayNumber('2026-10-06')-dayNumber('2026-10-05'),1);assert.match(localDate(new Date(2026,0,9)),/^2026-01-09$/);
 assert.equal(roomById('rebound'),ROOMS[2]);assert.equal(roomById('endless'),undefined);assert.equal(roomById(7),undefined);
});
test('an endless run draws a repeatable stream, is never won, and ends when a stack reaches the top',()=>{
 const room=endlessRoom(1234),same=endlessRoom(1234),other=endlessRoom(1235);
 assert.deepEqual(room,same);assert.notDeepEqual(room.board,other.board);assert.equal(findMatches(newRound(room).board).length,0);
 assert.equal(queuedPiece(room,5),streamColor(1234,7,5));assert.equal(waitingPiece(room,2,9),streamColor(1234,2,9));
 const tally={R:0,B:0,G:0,Y:0};for(let i=0;i<4000;i++)tally[streamColor(99,7,i)]++;for(const n of Object.values(tally))assert(n>850&&n<1150);
 let state=newRound(room),shots=[];
 while(state.outcome==='playing'){assert(shots.length<room.shots);shots.push({power:0});state=fireShot(state,room,{power:0}).state;}
 assert.equal(state.outcome,'lost');assert(state.board.some(c=>c.length>=HEIGHT));
 const record={roomId:'endless',rulesVersion:RULES_VERSION,assisted:false,seed:1234,shots};
 const replay=replayWin(record);assert(replay);assert.deepEqual(replay.state,state);assert.equal(replay.record.seed,1234);
 for(const bad of [{...record,shots:shots.slice(0,-1)},{...record,seed:-1},{...record,seed:1.5},{...record,seed:undefined},{roomId:'endless',rulesVersion:RULES_VERSION,assisted:false,shots},{...record,roomId:'drop'}])assert.equal(replayWin(bad),null);
 assert(validSeed(0));assert(!validSeed(2**31));
});
test('a locked dot unlocks on its first match and clears on its second',()=>{
 const rules={board:['.......','.......','.......','.......','.......','.......','.......','RrR....'],queue:'RRRRRR',leftovers:['','','','','','',''],goals:{R:8},shots:6};
 const first=takeShot(newRound(rules),3,rules);
 assert.deepEqual(first.state.board[1],['R']);assert.deepEqual(first.state.board.map(c=>c.length),[0,1,0,0,0,0,0]);assert.equal(first.state.collected.R,3);assert.equal(first.state.score,40);
 const clear=first.frames.find(f=>f.kind==='clear');assert.equal(clear.cells.length,3);assert.deepEqual(clear.unlocked,[{column:1,row:0}]);
 let state=first.state;for(const column of [0,2,3])state=takeShot(state,column,rules).state;
 assert.equal(state.collected.R,7);assert.deepEqual(state.board.map(c=>c.length),[0,0,0,0,0,0,0]);
 assert.equal(byId('locked').board.join('').replace(/[^rbgy]/g,'').length,3);
});
test('the lit ring pays once per shot, and the gauge marks exactly the pulls that thread it',()=>{
 const room=byId('rebound'),start=newRound(room),pulls=ringPulls(start,room);
 assert(pulls.length>=3&&pulls.length<=8);
 for(let power=0;power<=100;power++){
  const fired=fireShot(start,room,{power}),plain=takeShot(start,fired.shot.column,room,fired.shot.collisions.some(c=>c.target==='bumper'));
  assert.equal(Boolean(fired.ring),pulls.includes(power));assert.equal(fired.state.score-plain.state.score,fired.ring?RING_BONUS:0);assert.deepEqual(fired.state.board,plain.state.board);
 }
 assert.deepEqual(ringPulls(newRound(byId('drop')),byId('drop')),[]);
 assert.notDeepEqual(ringAt(room,0),ringAt(room,1));assert.deepEqual(ringAt(room,0),ringAt(room,room.rings.length));
 for(const r of ROOMS)for(let shot=0;shot<6;shot++){const ring=ringAt(r,shot);if(ring)for(const b of bumpersAt(r,shot))assert(Math.hypot(ring.x-b.x,ring.y-b.y)>b.r+.46);}
});
test('the shifting room moves its bumper between shots, and the gauge moves with it',()=>{
 const room=byId('shift'),board=newRound(room).board;
 assert.notDeepEqual(bumpersAt(room,0),bumpersAt(room,1));assert.deepEqual(bumpersAt(room,0),bumpersAt(room,2));
 assert.notDeepEqual(pullBands(board,bumpersAt(room,0)),pullBands(board,bumpersAt(room,1)));
 assert.deepEqual(bumpersAt(byId('bank'),0),bumpersAt(byId('bank'),1));
});
test('daily wins build a streak, endless keeps its best, and lifetime stars add up',()=>{
 let saved;const storage={getItem(){return saved??null;},setItem(_,v){saved=v;}},p=emptyProgress();
 const win=date=>{const room=dailyRoom(date),route=dailyRoutes[dayNumber(date)%DAILY.length].clean;return [room,play(room,route)];};
 for(const [date,streak] of [['2026-10-05',1],['2026-10-05',1],['2026-10-06',2],['2026-10-07',3],['2026-10-09',1]]){const [room,state]=win(date);assert.equal(state.outcome,'won');assert(saveWin(storage,p,room,state));assert.equal(p.streak.count,streak);assert.equal(p.streak.last,date);}
 assert.equal(p.streak.best,3);assert.equal(liveStreak(p,'2026-10-09'),1);assert.equal(liveStreak(p,'2026-10-10'),1);assert.equal(liveStreak(p,'2026-10-11'),0);
 const [,lost]=[null,newRound(dailyRoom('2026-10-12'))];saveWin(storage,p,dailyRoom('2026-10-12'),lost);assert.equal(p.daily['2026-10-12'],undefined);
 const run=endlessRoom(7);let state=newRound(run);saveWin(storage,p,run,state);assert.equal(p.endless,0);
 while(state.outcome==='playing')state=fireShot(state,run,{power:40}).state;saveWin(storage,p,run,state);assert.equal(p.endless,state.score);saveWin(storage,p,run,{...state,score:0});assert.equal(p.endless,state.score);
 p.stars.drop=3;assert.equal(lifetimeStars(p),3+Object.values(p.daily).reduce((a,b)=>a+b,0));
 const back=readProgress(storage);assert.deepEqual(back.daily,p.daily);assert.deepEqual(back.streak,p.streak);assert.equal(back.endless,p.endless);
 assert.deepEqual(readProgress({getItem(){return JSON.stringify({daily:{'not-a-date':3,'2026-10-05':9},streak:{last:'x',count:5},endless:-4,wear:{hat:7}});}}),emptyProgress());
});
test('rewards start free and cost more stars each, hats draw on the cast, and results read cleanly',()=>{
 for(const list of [HATS.filter(r=>!r.accountOnly),CABINETS.filter(r=>!r.accountOnly)]){assert.equal(list[0].stars,0);for(let i=1;i<list.length;i++)assert(list[i].stars>list[i-1].stars);}
 const bare=dotling('R');wearHat('crown');const crowned=dotling('R');wearHat('nonsense');assert.equal(dotling('R'),bare);assert(crowned.length>bare.length);
 assert.equal(resultText({title:'The Daily Room · 2026-10-05',detail:'6 shots left',stars:2,score:640,marks:'●◎✦'},'https://example.test'),'DOTFALL · The Daily Room · 2026-10-05\n★★☆ 640 points · 6 shots left\n●◎✦\nhttps://example.test');
 assert.equal(resultText({title:'The Endless Room',detail:'31 shots',stars:0,score:900,marks:''},''),'DOTFALL · The Endless Room\n900 points · 31 shots');
});
