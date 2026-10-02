import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newRound,findMatches,takeShot,toRows,removeAndFall,refill,outcome,RESERVES,INITIAL_ROWS} from '../dist/engine.js';
const empty=()=>Array.from({length:7},()=>[]);
test('initial board and exact two-wave opening',()=>{
  const start=newRound();assert.equal(findMatches(start.board).length,0);
  const t=takeShot(start,0);assert.deepEqual(t.frames.filter(f=>f.kind==='clear').map(f=>f.cells.length),[4,7]);
  assert.equal(t.state.score,180);assert.deepEqual(t.state.collected,{R:4,B:7,G:0,Y:0});
  assert.deepEqual(t.state.cursors,[2,2,2,1,1,0,0]);assert.equal(findMatches(t.state.board).length,0);
  assert.deepEqual(toRows(t.state.board),['.......','.......','.......','.......','RYRRBGY','YYGGYBG','GYGYBGY','YGYBGYG']);
  assert.deepEqual(toRows(start.board),INITIAL_ROWS);assert.equal(start.shots,0);
});
test('exact acceptance route, reserve cascades keep multiplier',()=>{
  let s=newRound();const scores=[180,300,340,340,340,340,340,580];
  [1,2,4,4,5,1,3,3].forEach((c,i)=>{const t=takeShot(s,c-1);s=t.state;assert.equal(s.score,scores[i]);assert.equal(s.outcome,i===7?'won':'playing');
    if(i===1) assert.deepEqual(t.frames.filter(f=>f.kind==='clear').map(f=>f.wave),[1,2]);
    if(i===7) assert.deepEqual(t.frames.filter(f=>f.kind==='clear').map(f=>f.wave),[1,2,3]);
  });
  assert.equal(s.shots,8);assert.deepEqual(s.collected,{R:8,B:11,G:8,Y:8});assert.deepEqual(s.cursors,[4,6,5,4,2,1,0]);
  assert.deepEqual(toRows(s.board),['.......','.......','.......','.......','Y.YRBRY','G.RGYGG','Y.GYBGY','YBYBGYG']);
});
for(const [name,cells] of [
  ['horizontal',[[0,0],[1,0],[2,0],[3,0]]],['vertical',[[0,0],[0,1],[0,2],[0,3]]],
  ['diagonal up',[[0,0],[1,1],[2,2],[3,3]]],['diagonal down',[[0,3],[1,2],[2,1],[3,0]]],
  ['long line',[[0,0],[1,0],[2,0],[3,0],[4,0]]]]) test(name,()=>{
    const b=empty();for(const [c,r] of cells){for(let k=0;k<r;k++) b[c][k]??=k%2?'G':'Y';b[c][r]='R';}
    assert.deepEqual(new Set(findMatches(b).map(x=>`${x.column}:${x.row}`)),new Set(cells.map(([c,r])=>`${c}:${r}`)));
});
test('crossing runs count overlaps once and blobs do not match',()=>{
  const b=empty();for(let c=0;c<4;c++)b[c]=['G','Y','B','R'];b[1]=['R','R','R','R'];
  assert.equal(findMatches(b).length,7);const blob=empty();blob[0]=['R','R'];blob[1]=['R','R'];assert.equal(findMatches(blob).length,0);
});
test('gravity preserves survivor order',()=>{const b=empty();b[2]=['R','G','B','Y','G'];assert.deepEqual(removeAndFall(b,[{column:2,row:1},{column:2,row:3}])[2],['R','B','G']);});
test('reserves are independent, append in order, finite, and refill batch finishes before scan',()=>{
  const b=empty(),cursor=Array(7).fill(0);refill(b,cursor);assert.deepEqual(b,RESERVES.map(s=>s.slice(0,4).split('')));assert.deepEqual(cursor,Array(7).fill(4));
  for(let c=0;c<7;c++)b[c]=[];refill(b,cursor);assert.deepEqual(b,RESERVES.map(s=>s.slice(4).split('')));assert.deepEqual(cursor,Array(7).fill(6));
  assert.deepEqual(refill(b,cursor),[]);
});
test('final-shot victory beats loss; full board and shot limit lose',()=>{
  let s=newRound();s.shots=16;assert.equal(outcome(s),'lost');s.collected={R:6,B:6,G:6,Y:6};assert.equal(outcome(s),'won');
  s=newRound();s.board=Array.from({length:7},()=>Array(8).fill('R'));assert.equal(outcome(s),'lost');
  s=newRound();s.shots=15;s.collected={R:2,B:6,G:6,Y:6};const t=takeShot(s,0);assert.equal(t.state.outcome,'won');assert.equal(t.state.shots,16);
});
test('invalid/full shots consume nothing, completed colors clear, restart restores all data',()=>{
  const s=newRound();s.board[0]=Array(8).fill('R');assert.equal(takeShot(s,0),null);assert.equal(takeShot(s,-1),null);assert.equal(s.shots,0);
  const t=newRound();t.collected.R=6;const played=takeShot(t,0).state;assert.equal(played.collected.R,10);
  assert.deepEqual(newRound(),{board:newRound().board,cursors:[0,0,0,0,0,0,0],shots:0,score:0,collected:{R:0,B:0,G:0,Y:0},outcome:'playing'});
});
