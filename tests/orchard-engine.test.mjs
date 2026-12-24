import test from 'node:test';
import assert from 'node:assert/strict';
import {createBoard,validBoard,play,hint,reshuffle} from '../dist/orchard-engine.js';

const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const ids=Array.from({length:49},(_,i)=>i);
const plain=()=>ids.map(i=>(i%7+2*Math.floor(i/7))%6);
const transpose=i=>Math.floor(i/7)+7*(i%7);
function pattern(cells){
  const board=plain();
  for(const i of cells)board[i]=2;
  return board;
}
function cornerMatch(){
  const board=plain();
  board[7]=board[14]=1; // 0 ↔ 1 makes a line at 0, 7 and 14.
  return board;
}

// Check the swapped fruit in each direction without relying on the engine.
function makesLine(board,a,b){
  const kinds=board.map(tile=>tile%6);
  [kinds[a],kinds[b]]=[kinds[b],kinds[a]];
  return [a,b].some(i=>[ids.filter(j=>j%7===i%7),ids.filter(j=>Math.floor(i/7)===Math.floor(j/7))]
    .some(line=>line.some((_,k)=>{
      const triple=line.slice(k,k+3);
      return triple.length===3&&triple.includes(i)&&triple.every(j=>kinds[j]===kinds[i]);
    })));
}

test('Orchard Rush · starts stable, with at least one valid swap on each board',()=>{
  const keys=new Set();
  for(let seed=0;seed<200;seed++){
    const board=createBoard(random(seed));
    assert.deepEqual(board,createBoard(random(seed)));
    keys.add(board.join(''));
    assert.ok(validBoard(board));
    assert.ok(board.every(n=>n>=0&&n<=5));
    for(let i=0;i<49;i++){
      if(i%7<5)assert.ok(board[i]!==board[i+1]||board[i]!==board[i+2]);
      if(i<35)assert.ok(board[i]!==board[i+7]||board[i]!==board[i+14]);
    }
    assert.ok(play(board,...hint(board),random(seed)));
  }
  assert.equal(keys.size,200);
});

test('Orchard Rush · invalid moves and broken saves are rejected without drawing fruit',()=>{
  const board=Object.freeze(pattern([23,25,17]));
  const noDraw=()=>assert.fail('Illegal moves cannot consume randomness');
  for(const [a,b] of [[0,0],[0,1],[9,17],[17,25],[17,31],[-1,0],[17.5,24],[48,49],[null,1],['17',24]]){
    assert.equal(play(board,a,b,noDraw),null);
  }
  const wrap=plain();wrap[6]+=24;
  assert.equal(play(wrap,6,7,noDraw),null);
  for(const bad of [null,{},[],Array(49),Array(49).fill(3),plain(),board.slice(1),[...board,2],
    ...[-1,30,null,undefined,NaN,1.3,'2'].map(n=>[n,...board.slice(1)])]){
    assert.equal(validBoard(bad),false);
    assert.equal(hint(bad),null);
    assert.equal(play(bad,17,24,noDraw),null);
  }
  assert.ok(play(board,17,24,random(9)));
});

test('Orchard Rush · three, four, crossed runs and five create the correct harvest',()=>{
  for(const [indices,type,removed] of [
    [[23,25,17],0,3],
    [[22,23,25,17],1,3],
    [[23,25,17,31,38],3,4],
    [[22,23,25,26,17],4,4]
  ]){
    const sample=Object.freeze(pattern(indices));
    for(const vertical of [false,true]){
      const board=vertical?ids.map(i=>sample[transpose(i)]):sample;
      const {waves:[w]}=play(board,vertical?23:17,24,random(6));
      assert.equal(w.score,removed*10);
      assert.equal(w.cleared.length,removed);
      assert.ok(w.cleared.every(i=>w.before[i]===2));
      assert.deepEqual(w.created,type?[24]:[]);
      if(type)assert.equal(w.after[w.sources.indexOf(24)],2+6*(vertical&&type===1?2:type));
    }
  }
});

test('Orchard Rush · powers never allow a swap, a hint or a playable board without a line',()=>{
  const noDraw=()=>assert.fail('Illegal moves cannot consume randomness');
  for(let a=0;a<=4;a++)for(let b=0;b<=4;b++){
    const board=plain();
    board[0]+=6*a;board[1]+=6*b;
    Object.freeze(board);
    assert.equal(validBoard(board),false);
    assert.equal(hint(board),null);
    assert.equal(play(board,0,1,noDraw),null);
    assert.equal(play(board,1,0,noDraw),null);
  }
  const same=cornerMatch();
  same[7]+=24;same[14]+=18;
  assert.equal(play(same,7,14,noDraw),null);
  assert.ok(makesLine(same,...hint(same)));
});

test('Orchard Rush · powers trigger in chains once per tile and clip at the edges',()=>{
  const board=cornerMatch();
  board[0]+=6; // Ends up at 1, clearing row zero.
  board[1]+=12; // Ends up at 0, clearing column zero.
  board[6]+=18; // Burst in the top-right reaches 12 and 13 as well.
  const wave=play(board,0,1,random(7)).waves[0];
  const expected=ids.filter(i=>i<7||i%7===0||i===12||i===13);
  assert.deepEqual(wave.cleared.sort((a,b)=>a-b),expected);
  assert.equal(wave.score,expected.length*10+3*30);
  const match=pattern([23,25,17]);
  match[23]+=12;
  const clear=play(match,17,24,random(8)).waves[0];
  assert.deepEqual(new Set(clear.cleared),new Set(ids.filter(i=>i%7===2||i===24||i===25)));
});

test('Orchard Rush · a wild harvests the selected kind, two wilds sweep the board',()=>{
  const board=cornerMatch();
  board[0]+=24;
  const targets=ids.filter(i=>i===0||board[i]===board[1]);
  for(const [a,b] of [[0,1],[1,0]]){
    const w=play(board,a,b,random(5)).waves[0];
    assert.deepEqual(new Set(w.cleared),new Set(targets));
    assert.equal(w.score,targets.length*10+30);
  }
  board[1]+=24;
  const first=play(board,0,1,random(5)).waves[0];
  assert.equal(first.cleared.length,49);
  assert.ok(first.sources.every(n=>n<0));
  assert.equal(first.score,550);
});

function checkWave(w,depth,counts){
  const gone=new Set(w.cleared);
  assert.equal(w.cleared.length,gone.size);
  assert.equal(new Set(w.sources).size,49);
  let bonuses=0;
  for(const i of gone){
    counts[w.before[i]%6]++;
    if(w.before[i]>=6)bonuses++;
  }
  assert.equal(w.score,gone.size*10*Math.min(5,depth+1)+30*bonuses);
  for(let x=0;x<7;x++){
    const column=ids.filter(i=>i%7===x);
    const kept=column.filter(i=>!gone.has(i));
    const spawns=Array.from({length:7-kept.length},(_,i)=>x-7*(7-kept.length-i));
    assert.deepEqual(column.map(i=>w.sources[i]),[...spawns,...kept]);
  }
  for(const i of ids){
    const src=w.sources[i];
    if(src<0)assert.ok(w.after[i]<6);
    else if(w.created.includes(src)){
      assert.equal(w.before[src]%6,w.after[i]%6);
      assert.ok(w.after[i]>=6&&w.after[i]<30);
    }else assert.equal(w.after[i],w.before[src]);
  }
}

test('Orchard Rush · 1,000 moves keep stable boards, correct falls, scores and counts',()=>{
  const rng=random(12345678);
  let cascades=0,repairs=0;
  for(let n=0;n<20;n++){
    let board=createBoard(rng);
    for(let turn=0;turn<50;turn++){
      Object.freeze(board);
      const [a,b]=hint(board);
      assert.ok(makesLine(board,a,b));
      const result=play(board,a,b,rng);
      const {waves,counts,score,reshuffled}=result;
      const expected=Array(6).fill(0);
      if(waves.length>1)cascades++;
      if(reshuffled)repairs++;
      let before=board.slice();
      [before[a],before[b]]=[before[b],before[a]];
      for(const [depth,w] of waves.entries()){
        assert.deepEqual(w.before,before);
        checkWave(w,depth,expected);
        before=w.after;
      }
      assert.equal(score,waves.reduce((n,w)=>n+w.score,0));
      assert.deepEqual(counts,expected);
      if(!reshuffled)assert.deepEqual(before,result.board);
      board=JSON.parse(JSON.stringify(result.board));
      assert.ok(validBoard(board));
    }
  }
  assert.ok(cascades>100);
  assert.ok(repairs>0);
});

test('Orchard Rush · constant or invalid random numbers cannot trap an endless cascade',()=>{
  for(const v of [0,.5,.9999,-1,1,NaN,Infinity]){
    let calls=0;
    const rng=()=>{assert.ok(++calls<3000);return v;};
    const board=createBoard(rng);
    const result=play(board,...hint(board),rng);
    assert.ok(result.waves.length<=16);
    assert.ok(result.reshuffled);
    assert.ok(validBoard(result.board));
  }
});

test('Orchard Rush · shuffling changes the board and keeps every earned power, even on fallback',()=>{
  const powers=b=>b.map(tile=>Math.floor(tile/6)).sort();
  const identity=()=>.999999;
  for(let seed=0;seed<150;seed++){
    // The first pass forces every Fisher-Yates swap to be an identity,
    // followed by exactly the same fresh board. Fruit labels must change.
    const rng=seed===0?identity:random(seed);
    const board=Object.freeze(createBoard(rng).map((tile,i)=>tile+6*(i%5)));
    const shuffled=reshuffle(board,rng);
    assert.ok(validBoard(board)&&validBoard(shuffled));
    assert.notDeepEqual(shuffled,board);
    assert.deepEqual(powers(shuffled),powers(board));
  }
  assert.ok(validBoard(reshuffle(plain())));
  assert.equal(reshuffle(null),null);
  assert.equal(reshuffle([12,1,2]),null);
});
