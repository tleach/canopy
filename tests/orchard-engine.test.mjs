import test from 'node:test';
import assert from 'node:assert/strict';
import {createBoard,validBoard,stable,play,hint,reshuffle,options} from '../dist/orchard-engine.js';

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
function makesMatch(board,a,b){
  const kinds=board.map(tile=>tile%6);
  [kinds[a],kinds[b]]=[kinds[b],kinds[a]];
  if(ids.some(i=>i%7<6&&i<42&&[i,i+1,i+7,i+8].every(j=>kinds[j]===kinds[i])))return true;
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
    ...[-1,36,37,null,undefined,NaN,1.3,'2'].map(n=>[n,...board.slice(1)])]){
    assert.equal(validBoard(bad),false);
    assert.equal(hint(bad),null);
    assert.equal(play(bad,17,24,noDraw),null);
  }
  assert.ok(play(board,17,24,random(9)));
});

test('Orchard Rush · three, four, crossed runs and five create the correct harvest',()=>{
  for(const [indices,type,removed,points] of [
    [[23,25,17],0,3,30],
    [[22,23,25,17],1,3,80],
    [[23,25,17,31,38],3,4,120],
    [[22,23,25,26,17],4,4,150]
  ]){
    const sample=Object.freeze(pattern(indices));
    for(const vertical of [false,true]){
      const board=vertical?ids.map(i=>sample[transpose(i)]):sample;
      const {waves:[w]}=play(board,vertical?23:17,24,random(6));
      assert.equal(w.score,points);
      assert.equal(w.cleared.length,removed);
      assert.ok(w.cleared.every(i=>w.before[i]===2));
      assert.deepEqual(w.created,type?[24]:[]);
      if(type)assert.equal(w.after[w.sources.indexOf(24)],2+6*(vertical&&type===1?2:type));
    }
  }
});

test('Orchard Rush · powers never allow a swap, a hint or a playable board without a match',()=>{
  const noDraw=()=>assert.fail('Illegal moves cannot consume randomness');
  for(let a=0;a<=5;a++)for(let b=0;b<=5;b++){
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
  assert.ok(makesMatch(same,...hint(same)));
});

test('Orchard Rush · powers trigger in chains once per tile and clip at the edges',()=>{
  const board=cornerMatch();
  board[0]+=6; // Ends up at 1, clearing row zero.
  board[1]+=12; // Ends up at 0, clearing column zero.
  board[6]+=18; // A burst caught in a beam expands to a 5×5 square, clipped to the corner.
  const wave=play(board,0,1,random(7)).waves[0];
  const expected=ids.filter(i=>i<7||i%7===0||i<21&&i%7>=4);
  assert.deepEqual(wave.cleared.sort((a,b)=>a-b),expected);
  assert.equal(wave.score,expected.length*10+3*30+50);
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
  assert.equal(first.score,600);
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
  const values={three:0,four:50,bend:80,five:110,bee:30};
  const shape=depth?0:w.shapes.reduce((a,k)=>a+values[k],w.shapes.length>1?50:0);
  assert.equal(w.bonus,shape+(bonuses>=2?50:0));
  assert.equal(w.score,gone.size*10*Math.min(5,depth+1)+30*bonuses+w.bonus);
  assert.equal(w.activated.length,bonuses);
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
      assert.ok(w.after[i]>=6&&w.after[i]<36);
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
      assert.ok(makesMatch(board,a,b));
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

test('Orchard Rush · squares create bees, a two-way match earns its own skill bonus, and hints respect goals',()=>{
  const b=pattern([9,17,23,24]);b[18]=0;b[16]=4;
  const w=play(b,9,16,random(2)).waves[0];
  assert.deepEqual(w.runs,[[16,17,23,24]]);
  assert.deepEqual(w.shapes,['bee']);
  assert.equal(w.createdTiles[16],32);
  assert.equal(w.score,60);
  assert.equal(play(b,9,16,random(2),{legacy:true}),null);
  assert.ok(stable(w.before,{legacy:true}));
  assert.ok(!stable(w.before));
  assert.ok(validBoard(reshuffle(w.before,random(2))));
  const two=plain();two[22]=two[23]=two[31]=1;two[32]=two[33]=two[24]=0;
  const d=play(two,24,31,random(8)).waves[0];
  assert.deepEqual(d.shapes,['three','three']);
  assert.ok(d.double);
  assert.equal(d.score,110);
  two[24]+=6;two[31]+=6;
  const cross=(a,b)=>play(two,a,b,random(8)).waves[0];
  assert.deepEqual(cross(24,31).cleared,cross(31,24).cleared);
  assert.equal(cross(24,31).bonus,100);
  const bee=cornerMatch();
  bee[1]+=30;
  const ctx={weight:i=>i===37?50:0};
  const picks=options(bee,ctx);
  const chosen=picks.find(p=>p.from===0&&p.to===1);
  assert.deepEqual(chosen.targets,[37]);
  const swap=hint(bee,ctx);
  assert.ok(play(bee,...swap,random(2),ctx).waves[0].cleared.includes(37));
});

test('Orchard Rush · special pair effects are distinct and independent of swipe direction',()=>{
  for(const [a,b,label] of [[1,1,'Cross clear'],[1,3,'Wide cross'],[3,3,'Big burst'],
    [4,2,'Wild lines'],[4,3,'Wild bursts'],[4,4,'Wild sweep'],[4,5,'Wild bees'],
    [5,5,'Bee swarm'],[5,2,'Flying line'],[5,3,'Flying burst']]){
    const board=cornerMatch();board[0]+=a*6;board[1]+=b*6;
    const ctx={weight:i=>i===24?99:0};
    const w=play(board,0,1,random(5),ctx).waves[0];
    assert.equal(w.combo,label);
    assert.equal(w.bonus,50);
    assert.deepEqual(w.cleared,play(board,1,0,random(5),ctx).waves[0].cleared);
    assert.equal(new Set(w.cleared).size,w.cleared.length);
    assert.deepEqual(new Set(w.activated),new Set([0,1]));
    if(a===1)assert.deepEqual(new Set(w.cleared),new Set(ids.filter(i=>i%7<(b===1?1:2)||Math.floor(i/7)<(b===1?1:2))));
    if(a===3)assert.deepEqual(new Set(w.cleared),new Set(ids.filter(i=>i%7<3&&i<21)));
    if(a===4&&b===2)for(const i of ids.filter(i=>w.before[i]%6===1))assert.ok(ids.filter(j=>j%7===i%7).every(k=>w.cleared.includes(k)));
    if(a===4&&b===3)for(const i of ids.filter(i=>w.before[i]%6===1))assert.ok(ids.filter(j=>Math.abs(i%7-j%7)<=1&&Math.abs(Math.floor(i/7)-Math.floor(j/7))<=1).every(k=>w.cleared.includes(k)));
    if(a===4&&b===4)assert.equal(w.cleared.length,49);
    if(b===5)assert.equal(new Set(w.targets).size,a===4?w.before.filter(v=>v%6===1).length:3);
    if(a===5&&b===2)assert.ok(ids.filter(i=>i%7===3).every(i=>w.cleared.includes(i)));
    if(a===5&&b===3){
      const [centre]=w.targets;
      assert.ok(w.cleared.includes(24));
      assert.ok([-8,-7,-6,-1,0,1,6,7,8].every(d=>w.cleared.includes(centre+d)));
    }
  }
});

test('Orchard Rush · baskets and holes cannot match or explode, and baskets can move only with a match',()=>{
  const b=cornerMatch();
  const ctx={holes:[6,12,13],baskets:[1,2,3]};
  for(const h of ctx.holes)b[h]=-1;
  for(const i of ctx.baskets)b[i]=36;
  b[0]=1;b[7]=2;b[14]=2;b[8]=1;b[15]=1;b[22]=0;
  assert.ok(validBoard(b,ctx));
  assert.equal(play(b,0,1,random(5),ctx).waves[0].before[0],36);
  assert.equal(play(b,1,2,random(5),ctx),null);
  assert.equal(play(b,5,6,random(5),ctx),null);
  assert.equal(play(b,6,13,random(5),ctx),null);
  assert.equal(stable(b),false);
  const cleared=[],dropped=[];
  const ctx2={...ctx,onClear:w=>{cleared.push(w);w.score+=17;},onDrop:i=>dropped.push(i)};
  const board=cornerMatch();
  for(const h of ctx2.holes)board[h]=-1;
  for(const i of [9,10,11])board[i]=36;
  board[0]+=24;board[1]+=24;
  const result=play(board,1,0,random(1),ctx2);
  assert.equal(cleared.length,result.waves.length);
  assert.deepEqual(dropped,[44,45,46]);
  assert.deepEqual(cleared[0].delivered,dropped);
  assert.equal(cleared[0].score,43*10+30*2+50+17);
  assert.ok(!result.board.includes(36)&&validBoard(result.board,ctx2));
  assert.ok(ctx.holes.every(i=>result.board[i]===-1));
  assert.equal(result.counts.reduce((a,b)=>a+b),cleared.reduce((n,w)=>n+w.cleared.length,0));
});

test('Orchard Rush · vines, portals and belts route tiles with unique animation sources',()=>{
  const b=pattern([23,25,17]);
  const vines=new Set([16,23]);
  const lane=Array.from({length:7},(_,x)=>ids.filter(i=>i%7===x));
  [lane[3][2],lane[4][2]]=[lane[4][2],lane[3][2]];
  const ctx={lanes:lane,conveyor:[[28,29,30,31,32,33,34]],locked:i=>vines.has(i),onClear:w=>{
    for(const i of w.cleared)vines.delete(i);
  }};
  assert.equal(play(b,16,17,random(9),ctx),null);
  const w=play(b,17,24,random(5),ctx).waves[0];
  assert.equal(w.sources[16],16);
  assert.equal(w.sources[23],9);
  assert.equal(w.sources[24],18);
  assert.equal(w.sources[25],17);
  assert.equal(w.sources[28],34);
  assert.equal(w.sources[34],33);
  assert.equal(new Set(w.sources).size,49);
  assert.ok(!vines.has(23));
});

test('Orchard Rush · tutorials and terrain survive deterministic shuffles and play',()=>{
  const ctx={holes:[0,6,42,48],baskets:[3,4],locked:i=>i===8||i===20,
    preset:{29:12,30:22},conveyor:[[21,22,23,24,25,26,27]]};
  for(let seed=1;seed<=40;seed++){
    const rng=random(seed);
    let board=createBoard(rng,ctx);
    assert.equal(board[29],12);
    assert.equal(board[30],22);
    const shuffled=reshuffle(board,rng,ctx);
    assert.ok(validBoard(shuffled,ctx));
    for(const i of [8,20,...ctx.baskets,...ctx.holes])assert.equal(shuffled[i],board[i]);
    for(let i=0;i<10;i++){
      const move=hint(board,ctx);
      assert.ok(move);
      board=play(board,...move,rng,ctx).board;
      assert.ok(validBoard(board,ctx));
    }
  }
  assert.equal(createBoard(random(6),{preset:{0:0,1:0,2:0}}),null);
});

test('Orchard Rush · a hint can deliver the last basket without spending fruit, moves or randomness',()=>{
  const board=cornerMatch(),exits=[];
  board[38]=36;board[36]=board[37]=board[45]=0;board[1]+=6;
  Object.freeze(board);
  const ctx={baskets:[38],onDrop:i=>exits.push(i),onClear:w=>assert.ok(w.score)};
  // The other swap fires a line clearer, but leaves the last basket behind.
  const best=hint(board,ctx);
  assert.deepEqual(best,[38,45]);
  assert.deepEqual(hint(board,ctx),best);
  assert.deepEqual(exits,[]);
  const result=play(board,...best,random(91),ctx);
  assert.deepEqual(exits,[45]);
  assert.deepEqual(result.waves[0].delivered,[45]);
  assert.ok(!result.board.includes(36));
});
