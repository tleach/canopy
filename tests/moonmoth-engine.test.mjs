import {test} from 'node:test';
import assert from 'node:assert/strict';
import {W,H,DIR,create,step,steer,restore,position,next,lightTime} from '../dist/moonmoth-engine.js';

const saved=s=>JSON.parse(JSON.stringify(s));

test('Moonmoth · each generated garden is connected and loops before any gates open',()=>{
 const designs=new Set();
 for(let i=0;i<180;i++){
  const s=create(71201*i,1+i%14);
  assert.ok(restore(saved(s)));
  designs.add(s.open.join(''));
  assert.equal(s.open.length,W*H);
  assert.equal(s.food.filter(f=>f===2).length,4);
  assert.equal(s.gates.length,4);
  const visited=new Set([s.moth.at]);
  for(const at of visited){
   const exits=DIR.map(d=>at+d).filter(i=>s.open[i]);
   assert.ok(exits.length>=2);
   for(const i of exits)visited.add(i);
  }
  assert.equal(visited.size,s.left+1);
  for(const {lamp,gate} of s.gates){
   assert.equal(s.food[lamp],2);
   assert.equal(s.open[gate],0);
   assert.ok((s.open[gate+1]&&s.open[gate-1])||(s.open[gate+W]&&s.open[gate-W]));
  }
 }
 assert.equal(designs.size,180);
});

test('Moonmoth · turns can be queued and direction reverses while between cells',()=>{
 const s=create(472),origin=s.moth.at;
 assert.deepEqual(step(s,1),[]);
 assert.ok(steer(s,1));step(s,.1);
 const loc=position(s.moth);
 steer(s,3);
 assert.deepEqual(position(s.moth),loc);
 step(s,.1);
 assert.equal(s.moth.at,origin);
 assert.equal(s.score,0);
 const t=create(472);
 steer(t,1);step(t,.1);steer(t,0);
 const events=step(t,.42);
 assert.ok(events.some(e=>e.type==='collect'));
 assert.equal(t.moth.dir,0);
 assert.equal(t.queue,-1);
 assert.ok(t.score>=20);
});
test('Moonmoth · lanterns unlock a passage, protect the moth and send caught bats to sleep',()=>{
 const s=create(80);
 const {gate,lamp}=s.gates[0],d=DIR.findIndex(offset=>s.open[lamp-offset]);
 s.moth.at=lamp-DIR[d];
 s.bats[0].at=lamp;
 s.bats[0].sleep=.22;
 steer(s,d);
 s.grace=0;
 const events=step(s,.25);
 assert.deepEqual(events.map(e=>e.type),['light','catch']);
 assert.equal(s.lives,3);
 assert.equal(s.score,150);
 assert.equal(s.open[gate],1);
 assert.equal(s.food[lamp],0);
 assert.ok(s.bats[0].sleep>s.power);
 assert.ok(s.power<=lightTime(1));
 assert.deepEqual(restore(saved(s)),s);
 for(let i=0;i<9;i++)step(s,1);
 assert.equal(s.power,0);
 assert.equal(s.open[gate],1);
});
test('Moonmoth · damage costs one life, keeps pollen and stops play until the next swipe',()=>{
 const s=create(104);
 steer(s,1);step(s,.25);
 const {score,left}=s;
 for(let life=2;life>=0;life--){
  steer(s,0);s.grace=0;s.bats[0]={...s.moth,sleep:0};
  assert.equal(step(s,.1).at(-1)?.type,'lose');
  assert.equal(s.lives,life);assert.equal(s.score,score);assert.equal(s.left,left);
  assert.equal(s.phase,life?'ready':'over');
  assert.deepEqual(step(s,.4),[]);
  assert.ok(restore(saved(s)));
 }
 assert.equal(steer(s,0),false);
});
test('Moonmoth · clearing the final pollen awards the garden once and continues the run',()=>{
 const s=create(310);s.food.fill(0);s.left=1;s.lives=1;
 for(const {gate} of s.gates)s.open[gate]=1;
 const original=s.open.slice();
 s.food[s.moth.at+1]=1;
 steer(s,1);
 assert.deepEqual(step(s,.24).map(e=>e.type),['collect','win']);
 assert.equal(s.phase,'clear');
 assert.deepEqual(step(s,1),[]);
 assert.equal(s.score,260);
 assert.ok(next(s));assert.equal(next(s),false);
 assert.equal(s.stage,2);assert.equal(s.score,260);assert.equal(s.lives,2);
 assert.notDeepEqual(s.open,original);
 assert.equal(s.phase,'ready');
});
test('Moonmoth · saved turns, the bat search and timers resume at a fixed rate',()=>{
 const a=create(345,8);
 steer(a,2);step(a,.21);steer(a,3);
 const b=restore(saved(a));
 for(let i=0;i<60;i++)step(a,1/30);
 for(let i=0;i<240;i++)step(b,1/120);
 assert.deepEqual(saved(a),saved(b));
 assert.equal(restore({...b,score:-1}),null);
 assert.equal(restore({...b,bats:[{}]}),null);
 assert.equal(restore({...b,moth:{...b.moth,at:0}}),null);
 assert.equal(restore({...b,open:Array(W*H).fill(1)}),null);
 assert.equal(restore({...b,food:b.food.slice(2)}),null);
 assert.equal(restore({...b,phase:'over'}),null);
});
