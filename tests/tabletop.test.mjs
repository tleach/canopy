import test from 'node:test';
import assert from 'node:assert/strict';
import * as gems from '../dist/gems-engine.js';
import * as fern from '../dist/fern-engine.js';
import * as prism from '../dist/prism-engine.js';

let seed=26623;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

test('Prism · repeated gems only count once and exact matches take priority',()=>{
 assert.deepEqual(prism.grade([1,1,1,2],[1,1,2,2]),{exact:3,near:0});
 assert.deepEqual(prism.grade([1,2,3,4],[4,4,4,2]),{exact:0,near:2});
 assert.deepEqual(prism.grade([3,5,4,2],[5,4,2,3]),{exact:0,near:4});
 for(let i=0;i<200;i++){
  const a=prism.deal(false,0,random),b=prism.deal(true,0,random);
  assert.equal(new Set(a.code).size,4);
  assert.deepEqual(prism.grade(a.code,b.code),prism.grade(b.code,a.code));
 }
});
test('Prism · incomplete rows and submissions past the eighth guess do nothing',()=>{
 for(const win of [true,false]){
  const game=prism.deal(true,0,()=>0);
  assert.equal(prism.submit(game),false);
  for(let i=0;i<8;i++){
   game.draft=Array(4).fill(i===7&&win?0:1);
   assert.equal(prism.submit(game),true);
   assert.ok(prism.valid(game));
  }
  assert.equal(prism.outcome(game),win?'won':'lost');
  game.draft=game.code.slice();
  assert.equal(prism.submit(game),false);
  assert.equal(game.wins,Number(win));
 }
});
test('Fern Hunt · 360 themed grids can be completed in either direction',()=>{
 let diagonal=0,reverse=0;
 for(const n of fern.sizes)for(const theme of fern.names)for(let k=0;k<10;k++){
  const g=fern.generate(n,theme,random);
  assert.ok(fern.valid(g));
  assert.equal(new Set(g.words).size,n-2);
  assert.equal(g.grid.length,n*n);
  for(const [i,p] of g.paths.entries()){
   const a=p[0],b=p.at(-1),d=p[1]-p[0];
   if(n===8)assert.ok([1,n].includes(d));
   if(n===10)assert.ok([1,n,n-1,n+1].includes(d));
   diagonal+=Number(n===10&&![1,n].includes(d));reverse+=Number(n===12&&d<0);
   assert.equal(fern.locate(g,...(i%2?[a,b]:[b,a])),i);
   assert.equal(fern.locate(g,a,b),-1);
  }
  assert.ok(fern.valid(JSON.parse(JSON.stringify(g))));
  assert.ok(g.found.every(Boolean));
 }
 assert.ok(diagonal>100&&reverse>100);
});
test('Fern Hunt · bent paths, row wrap and damaged saves cannot earn words',()=>{
 for(const [a,b] of [[0,12],[8,11],[10,-1],[0,100]])assert.deepEqual(fern.segment(10,a,b),[]);
 const g=fern.generate(8);
 g.paths[0][1]=100;
 assert.ok(!fern.valid(g));
 assert.equal(fern.valid({}),false);
});
test('Gemsmith · all shapes fit in a corner without wrapping or overlapping',()=>{
 const g=gems.fresh();
 for(const [shape,s] of gems.shapes.entries()){
  const p={shape,colour:2},x=10-s.w,y=10-s.h;
  assert.equal(new Set(gems.footprint(p,x,y)).size,s.cells.length);
  assert.equal(gems.footprint(p,x+1,y),null);
  assert.equal(gems.footprint(p,x,y+1),null);
  assert.equal(gems.footprint(p,-1,0),null);
  g.rack=[p,null,null];
  const next=gems.place(g,0,x,y,random).game;
  assert.ok(gems.valid(next)&&next.rack.every(Boolean)&&!gems.stuck(next));
  assert.equal(gems.preview({...next,rack:g.rack},0,x,y),null);
  assert.equal(g.board.filter(Boolean).length,0);
 }
});
test('Gemsmith · simultaneous cross clears a shared gem once, consecutive lines earn extra',()=>{
 const g=gems.fresh(()=>0);
 for(let i=1;i<10;i++)g.board[i]=g.board[i*10]=1;
 g.streak=1;
 const preview=gems.preview(g,0,0,0);
 assert.equal(preview.count,2);assert.equal(preview.clear.length,19);
 const next=gems.place(g,0,0,0);
 assert.equal(next.gain,46);
 assert.equal(next.game.streak,2);
 assert.equal(next.game.lines,2);
 assert.ok(!next.game.board.some(Boolean));
 assert.equal(gems.place(next.game,1,0,0).game.streak,0);
});
test('Gemsmith · the tray ends only when no remaining shape fits',()=>{
 const g=gems.fresh();
 g.board=Array.from({length:100},(_,i)=>i%11===0?0:3);
 g.rack=[{shape:1,colour:3},null,null];assert.ok(gems.stuck(g));
 g.rack[2]={shape:0,colour:1};assert.equal(gems.stuck(g),false);
});
