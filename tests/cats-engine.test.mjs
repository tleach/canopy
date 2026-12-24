import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {conflict,generate,solve} from '../dist/cats-engine.js';

// Independent oracle: enumerate column permutations that avoid diagonals,
// then check the territory labels after a complete placement.
function arrangements(size){
  const paths=[];
  function append(cols){
    if(cols.length===size){
      paths.push(cols.map((c,r)=>r*size+c));
      return;
    }
    for(let i=0;i<size;i++){
      if(cols.includes(i)||Math.abs(i-cols.at(-1))===1)continue;
      append([...cols,i]);
    }
  }
  append([]);
  return paths;
}
function verify(puzzle,paths){
  const {size:n,regions,solution}=puzzle;
  assert.equal(regions.length,n*n);
  for(let r=0;r<n;r++){
    const cells=regions.flatMap((v,i)=>v===r?[i]:[]);
    assert.ok(cells.length>=2);
    const visited=new Set([cells[0]]);
    for(const i of visited){
      for(const j of cells){
        const dist=Math.abs(i%n-j%n)+Math.abs(Math.floor(i/n)-Math.floor(j/n));
        if(dist===1)visited.add(j);
      }
    }
    assert.equal(visited.size,cells.length);
  }
  const exact=paths.filter(path=>{
    const seen=[];
    for(const i of path){
      if(seen.includes(regions[i]))return false;
      seen.push(regions[i]);
    }
    return true;
  });
  assert.deepEqual(exact,[solution]);
  assert.deepEqual(solve(puzzle),exact);
}

test('Cat puzzles · 400 seeded boards have connected territories and exactly one solution',()=>{
  for(let n=5;n<=8;n++){
    const paths=arrangements(n),seen=new Set();
    const start=performance.now();
    for(let i=1;i<=100;i++){
      const board=generate(n,i);
      verify(board,paths);
      seen.add(board.regions.join(''));
    }
    assert.ok(seen.size>=95);
    // Allow ample room for slow CI while catching runaway generation.
    assert.ok(performance.now()-start<20000);
  }
});
test('Cat puzzles · every fallback size and orientation has exactly one solution',async()=>{
  // Skip the normal attempts to exercise the rarely needed reserve boards.
  const source=readFileSync(new URL('../dist/cats-engine.js',import.meta.url),'utf8');
  const forced=source.replace('k<768','k<0');
  assert.notEqual(source,forced);
  const mod=await import('data:text/javascript;base64,'+Buffer.from(forced).toString('base64'));
  for(let n=5;n<=8;n++){
    const paths=arrangements(n),seen=new Set();
    for(let i=1;i<=100&&seen.size<8;i++){
      const board=mod.generate(n,i),pattern=board.regions.join('');
      if(!seen.has(pattern))verify(board,paths);
      seen.add(pattern);
    }
    assert.equal(seen.size,8);
  }
});
test('Cat puzzles · seed replays independently of other boards and rejects invalid input',()=>{
  for(const n of [5,6,7,8]){
    const first=generate(n,4294967300);
    generate(n,13);
    assert.deepEqual(generate(n,4294967300),first);
    assert.notDeepEqual(generate(n,4),first);
  }
  for(const n of [1,4,7.5,9,null,undefined])assert.throws(()=>generate(n,1),RangeError);
  for(const seed of [-1,0,1.5,Infinity,NaN,null])assert.throws(()=>generate(6,seed),RangeError);
});
test('Cat puzzles · row, column, region and corner checks agree with the placement rules',()=>{
  const puzzle={size:5,regions:Array.from({length:25},(_,i)=>Math.floor(i/5))};
  assert.equal(conflict(0,0,puzzle),false);
  assert.equal(conflict(0,4,puzzle),true);
  assert.equal(conflict(10,0,puzzle),true);
  assert.equal(conflict(0,6,puzzle),true);
  assert.equal(conflict(0,7,puzzle),false);
  assert.equal(conflict(4,5,puzzle),false);
  puzzle.regions[7]=0;
  assert.equal(conflict(0,7,puzzle),true);
});
test('Cat puzzles · solver distinguishes invalid, impossible and ambiguous maps and honours the cap',()=>{
  const board={size:5,regions:Array.from({length:25},(_,i)=>i%5)};
  assert.equal(solve(board,1).length,1);
  assert.equal(solve(board).length,2);
  assert.deepEqual(solve(board,Infinity),arrangements(5));
  assert.deepEqual(solve({size:5,regions:Array(25).fill(2)}),[]);
  assert.deepEqual(solve({size:5,regions:[0,1]}),[]);
  assert.deepEqual(solve({size:5,regions:Array(25).fill(-1)}),[]);
});
