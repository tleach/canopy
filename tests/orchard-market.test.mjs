import assert from 'node:assert/strict';
import test from 'node:test';
import {fresh,stageFor,move,restore,rating,complete,context,goalText,design} from '../dist/orchard-trail.js';
import {options,hint} from '../dist/orchard-engine.js';

test('Market Day goals follow each level and both bonus stars are optional',()=>{
 for(const [level,target] of [[5,1100],[10,1200],[35,1400],[60,1700],[105,1700]]){
  const d=design(level);
  assert.equal(d.market,true);
  assert.equal(d.target,target);
  assert.equal(d.moves,10);
  assert.equal(d.skill,'chain');
  assert.equal(goalText(d),'Play all 10 moves to advance');
  for(const skill of [false,true])for(const extra of [false,true]){
   const g={turns:9,score:target-(extra?0:1),skill};
   assert.equal(complete(g,d),false);
   g.turns++;
   assert.equal(complete(g,d),true);
   assert.equal(rating(g,d),1+Number(skill)+Number(extra));
  }
 }
 for(const d of [design(9),design(10,20260609),design(10,0,true)]){
  assert.equal(d.market,false);
  assert.doesNotMatch(goalText(d),/moves to advance/);
 }
});

test('Both game modes preserve progress and finish a Market Day in ten successful swaps',()=>{
 for(const relaxed of [false,true])for(const level of [5,10,20,50,100,115]){
  let g=fresh(level);
  const d=stageFor(g),start=options(g.board,context(g,d)).find(w=>w.activated.length>=2);
  assert.ok(start);
  assert.ok(move(g,d,start.from,start.to,relaxed));
  assert.ok(g.skill);
  for(let turn=1;turn<d.moves;turn++){
   const snapshot=JSON.parse(JSON.stringify(g));
   g=restore(snapshot);
   assert.equal(complete(g,d),false);
   assert.equal(g.left,d.moves-turn);
   assert.ok(g.skill);
   assert.ok(move(g,d,...hint(g.board,context(g,d)),relaxed));
  }
  assert.equal(g.left,0);
  assert.equal(complete(g,d),true);
  assert.equal(rating(g,d),2+Number(g.score>=d.target));
  assert.equal(move(g,d,0,1,relaxed),null);
 }
});
