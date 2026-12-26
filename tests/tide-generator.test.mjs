import test from 'node:test';
import assert from 'node:assert/strict';
import {generateTide} from '../dist/tide-generator.js';
import {adjacent,assign,blank,hint,pickup,solved,step,valid} from '../dist/tide-engine.js';

const modes=['easy','normal','hard','grid8','grid9','grid10','grid11','grid12'];

// Ignore colour swaps, reflections and rotations when measuring variety.
function layout({size:n,routes}) {
  const versions=[];
  for (let turn=0;turn<4;turn++) {
    for (const flip of [true,false]) {
      function transform(cell) {
        let x=cell%n, y=Math.floor(cell/n);
        for (let i=0;i<turn;i++) [x,y]=[n-y-1,x];
        return y*n+(flip ? n-x-1 : x);
      }
      versions.push(routes.map(r=>[transform(r[0]),transform(r.at(-1))].sort().join(',')).sort().join(';'));
    }
  }
  return versions.sort()[0];
}

test('Tideways creates varied, full, shortcut-free solutions for each requested size',()=>{
  modes.forEach((mode,i)=>{
    const seen=new Set();
    let previous, bends=0;
    for (let round=1;round<=300;round++) {
      const game=generateTide(14207,round,mode);
      const {routes,size,ends,pearls}=game;
      assert.equal(size,5+i);
      assert.ok(routes.length>=4 && routes.length<=(size<8?6:10));
      assert.equal(Object.keys(ends).length,routes.length*2);
      assert.ok(valid(game,routes) && solved(game,routes));
      for (const row of routes) {
        assert.ok(row.length>=3);
        for (let a=0;a<row.length;a++) {
          if (a>=2 && row[a]-row[a-1]!==row[a-1]-row[a-2]) bends++;
          for (let b=a+2;b<row.length;b++) assert.ok(!adjacent(size,row[a],row[b]));
        }
      }
      const count=Object.keys(pearls).length;
      assert.ok(count>=1 && count<=(size<8?3:5));
      assert.notEqual(count,previous);
      previous=count;
      for (const [pos,id] of Object.entries(pearls)) {
        assert.ok(routes[id].includes(+pos));
        assert.equal(ends[pos],undefined);
      }
      seen.add(layout(game));
    }
    assert.ok(seen.size>225,mode+' only generated '+seen.size+' distinct sets of endpoints');
    assert.ok(bends>300*5);
  });
});

test('mixed rounds visit all sizes and reproduce the same game after a restart',()=>{
  for (const seed of [0,1,0xdeadbeef,0xffffffff]) {
    for (const first of [1,25,2**32+1]) {
      const sizes=[];
      for (let round=first;round<first+8;round++) {
        const board=generateTide(seed,round);
        assert.deepEqual(board,generateTide(seed,round,'mixed'));
        assert.notDeepEqual(board,generateTide(seed,round,modes[board.size-5]));
        sizes.push(board.size);
      }
      assert.deepEqual(sizes.sort((a,b)=>a-b),[5,6,7,8,9,10,11,12]);
    }
  }
});

test('generated routes can be drawn from either end and hints resume from a saved trail',()=>{
  for (let round=1;round<=60;round++) {
    const game=generateTide(round*117,round);
    for (const backwards of [false,true]) {
      let paths=blank(game);
      game.routes.forEach((route,id)=>{
        const line=backwards ? [...route].reverse() : route;
        let held=pickup(game,paths,line[0]);
        for (const cell of line.slice(1)) {
          held=step(game,paths,held,cell);
          assert.ok(held);
          paths=assign(paths,held);
          if (cell===line[1]) {
            paths=JSON.parse(JSON.stringify(paths));
            assert.deepEqual(hint(game,paths),{id,path:line});
            held=pickup(game,paths,cell);
          }
        }
      });
      assert.ok(solved(game,paths) && valid(game,paths));
      assert.equal(hint(game,paths),null);
    }
  }
});
