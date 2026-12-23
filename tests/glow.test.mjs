import test from 'node:test';
import assert from 'node:assert/strict';
import {newBoard,extend,isLoop,clearIds,play,validBoard,hint} from '../dist/glow-engine.js';

function random(seed) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
const unlinked = ()=>Array.from({length:36},(_,i)=>i%5);
const uniform = ()=>Array(36).fill(0);
const square = [0,1,7,6,0];
const withTail = [0,1,2,8,7,1];

test('the first moon is always on an accessible loop with a playable hint',()=>{
  const keys=new Set();
  for (let seed=0;seed<150;seed++) {
    const board=newBoard(random(seed));
    const {cells,moon}=board;
    keys.add(cells.join(''));
    assert.deepEqual(board,newBoard(random(seed)));
    assert.ok(validBoard(board));
    const possible=[moon,moon-1,moon-6,moon-7].some(i=>
      i>=0 && i<30 && i%6!==5 && play(board,square.map(j=>i+j))?.caught);
    assert.ok(possible);
    const path=hint(cells);
    assert.ok(isLoop(path));
    assert.ok(play(board,path)?.loop);
  }
  assert.equal(keys.size,150);
});

test('chains do not cross rows, skip, travel diagonally, or change colours',()=>{
  const cells=uniform();
  cells[6]=3;
  const path=Object.freeze([0,1,2,3,4,5]);
  for (const id of [-1,0,4.5,5,6,10,12,36,'11',null,NaN]) assert.equal(extend(cells,path,id),path);
  assert.deepEqual(extend(cells,path,4),[0,1,2,3,4]);
  assert.deepEqual(extend(cells,path,11),[...path,11]);
  assert.deepEqual(extend(cells,[0],6),[0]);
  assert.deepEqual(extend(cells,[],0),[0]);
  assert.deepEqual(clearIds(cells,path),path);
});

test('a loop can start halfway through a chain and can be reopened by backtracking',()=>{
  const cells=uniform();
  const loop=withTail.reduce((path,i)=>extend(cells,path,i),[]);
  assert.deepEqual(loop,withTail);
  assert.ok(isLoop(loop));
  assert.equal(extend(cells,loop,0),loop);
  assert.equal(extend(cells,loop,2),loop);
  const reopened=extend(cells,loop,7);
  assert.deepEqual(reopened,withTail.slice(0,-1));
  assert.ok(!isLoop(reopened));
  assert.deepEqual(extend(cells,reopened,13),[0,1,2,8,7,13]);
});

test('a loop clears disconnected flies of that colour and scores every fifth moon',()=>{
  const cells=unlinked();
  for (const i of withTail) cells[i]=0;
  const board={cells,moon:35};
  const ids=cells.flatMap((c,i)=>c===0?[i]:[]);
  for (const moons of [0,1,3,4,5,9,10,14]) {
    const result=play(board,withTail,moons,random(24));
    assert.ok(result.caught && result.loop);
    assert.deepEqual(result.cleared,ids);
    assert.equal(result.points,ids.length+5+((moons+1)%5===0?15:0));
    assert.notEqual(result.board.moon,board.moon);
  }
  const ordinary=play({cells,moon:0},[0,1],4,random(24));
  assert.equal(ordinary.points,22);
  assert.ok(!ordinary.loop && ordinary.caught);
  const missed=play(board,[0,1],4,random(24));
  assert.equal(missed.points,2);
  assert.ok(!missed.loop && !missed.caught);
});

function checkFall(before,result) {
  const {board,cleared,sources,caught}=result;
  assert.ok(validBoard(board));
  assert.equal(sources.length,36);
  assert.equal(new Set(sources).size,36);
  if (!caught) assert.equal(sources[board.moon],before.moon);
  else assert.notEqual(board.moon,before.moon);
  for (let x=0;x<6;x++) {
    const original=Array.from({length:6},(_,r)=>r*6+x);
    const kept=original.filter(i=>!cleared.includes(i));
    const added=Array.from({length:6-kept.length},(_,i)=>x-6*(6-kept.length-i));
    assert.deepEqual(original.map(i=>sources[i]),[...added,...kept]);
    for (const source of kept) assert.equal(board.cells[sources.indexOf(source)],before.cells[source]);
  }
}

test('gravity preserves column order, including the halo, and supports full-board clears',()=>{
  const board={cells:unlinked(),moon:12};
  const path=[18,24,30,31,25];
  for (const i of path) board.cells[i]=1;
  const before=structuredClone(board);
  const result=play(board,path,0,random(1337));
  assert.deepEqual(board,before);
  checkFall(board,result);
  assert.equal(result.board.moon,30);
  const full={cells:uniform(),moon:17};
  const clear=play(full,square,0,()=>0);
  assert.equal(clear.points,41);
  assert.ok(clear.sources.every(n=>n<0));
  checkFall(full,clear);
});

test('a dead refill is repaired while the current moon and all survivors stay put',()=>{
  const cells=unlinked();
  cells[1]=0;
  const board={cells,moon:14};
  const values=[0,.2];
  const result=play(board,[0,1],0,()=>values.shift());
  assert.equal(result.reshuffled,true);
  checkFall(board,result);
  assert.equal(result.board.moon,14);
  assert.deepEqual(hint(result.board.cells),[0,1]);
});

test('invalid saved boards, fabricated chains and malformed scores are rejected',()=>{
  const board={cells:uniform(),moon:0};
  const malformed=[null,undefined,{},false,[],Array(36),Array(36).fill(-1),Array(36).fill(5),Array(36).fill('1'),Array(37).fill(0),{length:36}];
  for (const cells of malformed) {
    assert.equal(validBoard({cells,moon:0}),false);
    assert.equal(play({cells,moon:0},[0,1]),null);
    assert.deepEqual(hint(cells),[]);
  }
  for (const bad of [null,undefined,false,{},[],{cells:unlinked(),moon:0},...[-1,36,3.8,NaN,null,'0'].map(moon=>({cells:board.cells,moon}))]) {
    assert.equal(validBoard(bad),false);
    assert.equal(play(bad,[0,1]),null);
  }
  for (const path of [undefined,{},null,'01',Array(37),Array(38),[],[0],[0,7],[5,6],[1,1],[0,1,0],[0,1,2,1],[0,-1],[0,1.3],[0,'1'],[...square,1]]) {
    assert.equal(play(board,path),null);
    assert.deepEqual(clearIds(board.cells,path),[]);
    assert.equal(isLoop(path),false);
  }
  const other=uniform();
  other[7]=3;
  assert.equal(play({cells:other,moon:0},square),null);
  for (const moons of [-1,Infinity,NaN,.3,'4',{},null]) assert.equal(play(board,square,moons),null);
});

test('2,000 consecutive hinted moves stay playable and preserve the score and gravity rules',()=>{
  const rng=random(2027);
  let board=newBoard(rng), moons=0, loops=0;
  for (let turn=0;turn<2000;turn++) {
    const path=hint(board.cells);
    assert.deepEqual(path.reduce((p,i)=>extend(board.cells,p,i),[]),path);
    const result=play(board,path,moons,rng);
    checkFall(board,result);
    if (result.loop) loops++;
    if (result.caught) moons++;
    assert.equal(result.points,result.cleared.length+(result.caught ? 5+(moons%5===0 ? 15 : 0) : 0));
    board=result.board;
  }
  assert.ok(loops>0 && moons>=5);
});
