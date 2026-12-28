import test from 'node:test';
import assert from 'node:assert/strict';
import {levelCount,puzzle,valid,blank,pickup,step,assign,paired,solved,hint,adjacent} from '../dist/tide-engine.js';

test('112 distinct boards can be finished in both directions, including after saving mid-route',()=>{
  const keys = new Set();
  assert.equal(levelCount,112);
  for (let level=0;level<levelCount;level++) {
    const game = puzzle(level);
    assert.equal(game.size,level<32?4+Math.floor(level/8):8+Math.floor((level-32)/16));
    assert.deepEqual(puzzle(level),game);
    assert.ok(valid(game,game.routes), 'valid solution for '+level);
    assert.deepEqual(game.routes.flat().sort((a,b)=>a-b),Array.from({length:game.size**2},(_,i)=>i));
    assert.equal(Object.keys(game.ends).length,2*game.routes.length);
    assert.equal(Object.keys(game.pearls).length>0,level>=4);
    keys.add(JSON.stringify(game.ends));
    for (const reverse of [false,true]) {
      let paths = blank(game);
      assert.ok(valid(game,paths));
      assert.ok(!solved(game,paths));
      game.routes.forEach((route,id)=>{
        const path = reverse ? [...route].reverse() : route;
        const solution = hint(game,paths);
        assert.equal(solution.id,id);
        assert.deepEqual(solution.path,route);
        let held = pickup(game,paths,path[0]);
        for (const cell of path.slice(1)) {
          held = step(game,paths,held,cell);
          assert.ok(held);
          paths = JSON.parse(JSON.stringify(assign(paths,held)));
          assert.ok(valid(game,paths));
          if (cell!==path.at(-1)) held = pickup(game,paths,cell);
        }
        assert.ok(paired(game,paths[id]));
      });
      assert.ok(solved(game,paths));
      assert.equal(hint(game,paths),null);
    }
  }
  assert.equal(keys.size,levelCount);
});
test('diagonal, wrapping, crossing, self-crossing and wrong endpoints are rejected',()=>{
  const g=puzzle(0);
  assert.ok(!adjacent(g.size,3,4));
  const held=pickup(g,blank(g),4);
  assert.equal(step(g,blank(g),held,0),null);
  assert.equal(step(g,blank(g),held,9),null);
  assert.equal(step(g,blank(g),held,3),null);
  const paths=blank(g);
  paths[1]=[0,1,5];
  assert.equal(step(g,paths,held,5),null);
  assert.ok(valid(g,paths));
  assert.ok(!valid(g,[[4,5],...paths.slice(1)]));
  assert.ok(!valid(g,[[4,8,12,8],...paths.slice(1)]));
  assert.ok(!valid(g,[[4,5,6],...paths.slice(1)]));
  assert.ok(!valid(g,[[],[0,1,5,6,2],[],[]]));
});
test('a trail can be picked up, retraced and undone without mutating earlier state',()=>{
  const g=puzzle(0);
  const old=assign(blank(g),{id:0,path:g.routes[0]});
  const held=pickup(g,old,12);
  assert.deepEqual(held.path,[4,8,12]);
  const shorter=step(g,old,held,8);
  assert.deepEqual(shorter.path,[4,8]);
  assert.deepEqual(assign(old,shorter)[0],[4,8]);
  assert.deepEqual(old[0],[4,8,12,13]);
  assert.deepEqual(assign(old,pickup(g,old,4)),blank(g));
});
test('only the correct creature can visit a pearl, and completion requires every square',()=>{
  const g=puzzle(4);
  assert.equal(g.pearls[10],2);
  assert.equal(step(g,blank(g),pickup(g,blank(g),11),10),null);
  const other=puzzle(1);
  const paths=[[12,13,14,15,11,7,3,2,1],[10,6,5],[9,8,4,0]];
  assert.ok(valid(other,paths));
  assert.ok(solved(other,paths));
  // Shorter trial board: both pairs complete with blank squares left.
  const testPuzzle={size:3,ends:{0:0,2:0,6:1,8:1},pearls:{},routes:[[0,1,2],[6,7,8]]};
  assert.ok(!solved(testPuzzle, testPuzzle.routes));
});
