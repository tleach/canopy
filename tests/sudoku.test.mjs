import test from 'node:test';
import assert from 'node:assert/strict';
import {generateSudoku,countSolutions} from '../dist/sudoku-engine.js';

function random(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
}
const groups=[];
for(let i=0;i<9;i++){
  const line=Array.from({length:9},(_,j)=>j);
  groups.push(line.map(j=>i*9+j),line.map(j=>j*9+i),
    line.map(j=>27*Math.floor(i/3)+3*(i%3)+9*Math.floor(j/3)+j%3));
}

test('Sudoku · solution counting caps at two and rejects inconsistent grids',()=>{
  const empty=Array(81).fill(0);
  assert.equal(countSolutions(empty),2);
  assert.ok(empty.every(n=>n===0));
  for(const other of [8,72,20]){
    const broken=empty.slice();
    broken[0]=broken[other]=2;
    assert.equal(countSolutions(broken),0);
  }
  const deadEnd=empty.slice();
  deadEnd.splice(0,8,1,2,3,4,5,6,7,8);
  deadEnd[17]=9;
  for(const board of [deadEnd,[],null,empty.concat(1),empty.map(()=>10)])assert.equal(countSolutions(board),0);
});

for(const [mode,min,max,coverage] of [['easy',40,44,3],['normal',32,35,2],['hard',26,28,1]]){
  test('Sudoku · '+mode+' grids are diverse, playable and uniquely solvable',()=>{
    const seen=new Set(),clueCounts=new Set();
    const before=performance.now();
    for(let i=0;i<64;i++){
      const {puzzle,solution}=generateSudoku(mode,random(i+1));
      assert.equal(puzzle.length,81);
      assert.equal(solution.length,81);
      for(const unit of groups){
        assert.equal(unit.map(i=>solution[i]).sort().join(''),'123456789');
        assert.ok(unit.filter(i=>puzzle[i]).length>=coverage);
      }
      assert.ok(puzzle.every((n,i)=>n===0||n===solution[i]));
      const clues=puzzle.filter(Boolean).length;
      assert.ok(clues>=min&&clues<=max,'clues '+clues);
      clueCounts.add(clues);
      const original=puzzle.join('');
      assert.equal(countSolutions(puzzle),1);
      assert.equal(puzzle.join(''),original);
      seen.add(original);
    }
    assert.ok(performance.now()-before<15000,'bounded generation and verification time');
    assert.equal(seen.size,64);
    assert.ok(clueCounts.size>=2);
    assert.deepEqual(generateSudoku(mode,random(31)),generateSudoku(mode,random(31)));
  });
}
