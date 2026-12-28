import test from 'node:test';
import assert from 'node:assert/strict';
import {server,finished,newMatch,checkpoint,restore,serve,flight,sample,rest,advance,remaining,queue,receiving,begin,trace,HALF,NET,CONTACT,END,R,modes,timing,preview} from '../dist/rally-engine.js';

const tap={power:.45,aim:0,spin:0};
function seeded(seed=743){
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
test('Rally · short upward swipes, pulls for power and a sideways backswing on phone and desktop',()=>{
 for(const [w,h] of [[320,568],[390,844],[812,375],[1440,900]]){
  const start=()=>begin(w/2,h*.76,w,h);
  const flick=(x,y)=>trace(start(),w/2+x,h*.76+y);
  assert.equal(flick(1,3).ready,false);
  const s=flick(0,-55);
  assert.ok(s.ready&&!s.pulled&&!s.spin&&!s.aim);
  assert.ok(flick(-42,-95).aim<-.3&&flick(42,-95).aim>.3);
  assert.ok(flick(0,104).power>flick(0,42).power);
  const g=start(),base=trace(g,g.x-58,g.y+90);
  assert.ok(base.spin<-.55&&base.ready);
  const hook=trace(g,g.x-2,g.y-15);
  assert.equal(hook.spin,base.spin);
  assert.equal(hook.power,base.power);
  assert.ok(hook.aim>.45&&hook.forward);
 }
});
test('Rally · every assisted serve bounces once on each side and crosses above the net',()=>{
 const random=seeded();
 for(let i=0;i<1500;i++){
  const side=i%2,s={power:random(),spin:random()*2-1,aim:random()*2-1};
  const f=flight(side,rest(side),s,true);
  assert.equal(f.fail,null);
  assert.equal(f.events.length,2);
  const [a,b]=f.events;
  assert.ok(a.z*b.z<0&&Math.abs(a.z)<END&&Math.abs(b.z)<END);
  assert.equal(side?1:-1,Math.sign(b.z));
  assert.ok(sample(f,a.t-a.z/f.segments[1].vz).y>NET+R);
  assert.ok(Math.abs(b.x)<HALF&&f.end.y>R);
  assert.ok(Math.abs(Math.abs(f.end.z)-CONTACT)<1e-7);
 }
});
test('Rally · full power shortens flight, sidespin bends the path and kicks on landing',()=>{
 const shot=(spin,power)=>flight(0,rest(0),{aim:0,spin,power});
 const a=shot(1,.7),b=shot(-1,.7);
 assert.ok(a.end.x>b.end.x+.34);
 assert.ok(a.segments[0].ax>0&&b.segments[0].ax<0);
 assert.ok(a.segments[1].vx>a.segments[0].vx);
 assert.ok(shot(0,1).duration<shot(0,.2).duration-.17);
 assert.equal(flight(0,rest(0),{aim:1,spin:1,power:1}).fail,'out');
});
test('Rally · response can be prepared early and corrected, a silent player loses exactly one point',()=>{
 const g=newMatch(),events=[],next=dt=>advance(g,dt,()=>.55,name=>events.push(name));
 serve(g,tap);next(.42);
 assert.ok(!queue(g,tap));next(remaining(g)-.11);
 assert.ok(queue(g,tap));next(.12);
 assert.ok(receiving(g));
 assert.ok(queue(g,{...tap,aim:-.67}));next(remaining(g));
 assert.equal(g.plan.stroke.aim,-.67);
 assert.equal(g.pending,null);
 next(10);assert.deepEqual(g.score,[0,1]);assert.equal(g.phase,'ready');
 assert.deepEqual(events,['bat','bounce','bounce','rival','bounce','bat','bounce','rival','bounce','error']);
 next(10);assert.deepEqual(g.score,[0,1]);
});
test('Rally · serves alternate at two then one, a two-point margin wins, saved points resume',()=>{
 const scores=[[0,0],[1,0],[2,0],[2,1],[2,2],[6,6],[7,6],[7,7],[7,8]];
 assert.deepEqual(scores.map(server),[0,0,1,1,0,0,1,0,1]);
 assert.ok(!finished([8,7])&&finished([9,7])&&finished([3,7]));
 const g=newMatch();g.score=[5,6];serve(g,tap);advance(g,8,()=>.5);
 assert.equal(g.phase,'over');assert.deepEqual(g.score,[5,7]);
 const saved=restore(checkpoint(g));assert.equal(saved.winner,1);
 assert.deepEqual(restore({mode:0,score:[-1,8]}).score,[0,0]);
});
test('Rally · one long step and multiple refresh rates agree on contacts, handover and scores',()=>{
 function play(interval){
  const g=newMatch(),random=seeded(),events=[];
  serve(g,tap);
  for(let i=0;i<Math.ceil(6/interval);i++)advance(g,interval,random,name=>events.push(name));
  return [events,checkpoint(g),g.phase];
 }
 for(const step of [1/120,1/60,1/30,.1])assert.deepEqual(play(step),play(6));
});
test('Rally · 240 complete matches with realistic variation, usable response windows and on-screen returns',()=>{
 for(let level=0;level<3;level++){
  const random=seeded(721+level);
  let fast=3,slow=0,maxX=0,exchanges=0,wins=0;
  for(let k=0;k<80;k++){
   const g=newMatch(level);
   const play=()=>({aim:(random()-.5)*1.91,power:.3+random()*.68,spin:random()*1.5-.75});
   while(g.phase!=='over'){
    assert.ok(serve(g,play()));advance(g,.42,random);
    let n=0;
    while(g.phase==='flight'){
     assert.ok(n++<200);
     if(receiving(g)){
      exchanges++;
      const duration=remaining(g);
      maxX=Math.max(maxX,Math.abs(g.plan.end.x));
      fast=Math.min(fast,duration);slow=Math.max(slow,duration);
      if(.3+random()*.97<duration)queue(g,play());
     }
     advance(g,remaining(g),random);
    }
    if(g.phase==='point')advance(g,1.24,random);
   }
   assert.ok(finished(g.score));
   if(g.winner===0)wins++;
  }
  assert.ok(exchanges>300);
  assert.ok(maxX<.71,'incoming strike beyond bat range '+maxX);
  if(!level)assert.ok(fast>1.3&&slow<2.1);
  if(level===2)assert.ok(wins<40&&fast>.49);
 }
});

function receivingServe(level,random=()=>.56){
 const g=newMatch(level);
 g.score=[0,2];g.ball=rest(1);
 assert.ok(serve(g));advance(g,.42,random);assert.ok(receiving(g));
 return g;
}
test('Rally · timed levels have one release, progressively shorter windows and accurate net and out predictions',()=>{
 let previous=Infinity;
 for(let level=1;level<modes.length;level++){
  const g=receivingServe(level);
  const t=timing(g),duration=remaining(g);
  assert.ok(t.early&&t.start<t.bounce&&t.bounce<1);
  const span=(1-t.start)*duration;
  assert.ok(span>.2&&span<previous);previous=span;
  assert.ok(queue(g,tap));
  const early=preview(g,g.pending);
  assert.equal(early.fail,'net');
  advance(g,duration*t.bounce);
  assert.equal(timing(g).early,false);
  assert.equal(queue(g,tap),false);
  assert.deepEqual(preview(g,g.pending),early);
  advance(g,remaining(g));
  assert.deepEqual(g.plan,early);
  assert.ok(g.plan.end.y<NET+R&&Math.abs(g.plan.end.z)<1e-9);
  const sound=[];advance(g,remaining(g),()=>.56,name=>sound.push(name));
  assert.equal(g.reason,'net');assert.deepEqual(g.score,[0,3]);
  assert.deepEqual(sound,['net','error']);assert.equal(g.best,1);
  for(const [stroke,fault] of [[{power:.36},'net'],[{power:1},'long'],[{aim:1,power:.74,spin:1},'out'],[{},null]]){
   for(const serving of [true,false]){
    const game=serving?newMatch(level):receivingServe(level);
    if(!serving)advance(game,game.plan.landing.t/game.rate);
    const shot={...tap,...stroke},guide=preview(game,shot);
    assert.equal(guide.fail,fault);
    if(serving){serve(game,shot);advance(game,.42);}
    else{assert.ok(queue(game,shot));advance(game,remaining(game));}
    assert.deepEqual(game.plan,guide);
    if(!fault){assert.equal(guide.events.length,serving?2:1);continue;}
    if(fault==='long')assert.ok(guide.end.z< -END);
    if(fault==='out')assert.ok(Math.abs(guide.end.x)>HALF);
    advance(game,remaining(game));
    assert.equal(game.winner,1);assert.equal(game.reason,fault);
    assert.equal(game.best,serving?0:1);
   }
  }
 }
});
test('Rally · a timed straight return still has to counter a heavy hook in the indicated direction',()=>{
 for(const value of [.44,.56])for(const level of [2,3,4]){
  const rng=()=>value,g=receivingServe(level,rng);
  for(let i=0;i<2;i++){
   advance(g,g.plan.landing.t/g.rate,rng);assert.ok(queue(g,tap));
   advance(g,remaining(g),rng);
   assert.equal(queue(g,tap),false);
   advance(g,remaining(g),rng);
  }
  const hook=timing(g).hook;
  assert.equal(hook,Math.sign(value-.5));
  advance(g,g.plan.landing.t/g.rate,rng);
  assert.equal(preview(g,tap).fail,'out');
  const counter={...tap,aim:-hook*.67};
  assert.equal(preview(g,counter).fail,null);
  assert.ok(queue(g,counter));advance(g,remaining(g),rng);
  assert.equal(g.plan.fail,null);
 }
});
test('Rally · Fast saves from v25 survive, wins belong to one level and survive a reload exactly once',()=>{
 const g=restore({mode:2,record:21,best:8,score:[6,2]});
 assert.equal(g.mode,2);assert.equal(g.best,8);assert.deepEqual(g.score,[6,2]);
 assert.deepEqual(g.wins,[0,0,0,0,0]);
 serve(g,tap);advance(g,.42,()=>.56);
 advance(g,remaining(g),()=>.56);
 advance(g,g.plan.landing.t/g.rate,()=>.56);
 assert.ok(queue(g,tap));advance(g,remaining(g),()=>.56);
 advance(g,remaining(g),()=>0);advance(g,remaining(g));
 assert.equal(g.phase,'over');assert.equal(g.winner,0);
 const saved=restore(checkpoint(restore(checkpoint(g))));
 assert.deepEqual(saved.wins,[0,0,1,0,0]);
 assert.equal(saved.record,21);
 assert.deepEqual(restore({...checkpoint(g),wins:[null,-1,.1,'1',2]}).wins,[0,0,0,0,2]);
});
test('Rally · 12,000 varied timed shots have physically consistent bounds and reachable contacts',()=>{
 const random=seeded(9421);
 for(let i=0;i<12000;i++){
  const level=1+i%4,serve=i%8<4,origin=serve?rest(0):{x:random()*1.38-.69,y:.07+.31*random(),z:CONTACT};
  const f=flight(0,origin,{power:.30+.70*random(),aim:random()*2-1,spin:random()*2-1},serve,level);
  assert.ok(f.duration>0&&f.end.y>=R-1e-9);
  assert.ok(f.events.every(b=>b.t>0&&b.t<f.duration&&Math.abs(b.x)<=HALF&&Math.abs(b.z)<=END+1e-9));
  if(f.fail==='net')assert.ok(Math.abs(f.end.z)<1e-8&&f.end.y<=NET+R);
  if(!f.fail)assert.ok(Math.abs(f.end.z+CONTACT)<1e-8);
 }
});
test('Rally · repeated early flicks lose, timed corner play beats Fast, advanced matches finish and keep contact on screen',()=>{
 function matches(level,early){
  const random=seeded(9261+level);let wins=0,passes=0;
  for(let i=0;i<25;i++){
   const g=newMatch(level);let n=0;
   while(g.phase!=='over'){
    assert.ok(++n<80);
    serve(g,{...tap,power:.5});advance(g,.42,random);
    while(g.phase==='flight'){
     assert.ok(g.rally<120);
     if(receiving(g)){
      assert.ok(Math.abs(g.plan.end.x)<.71&&Math.abs(g.bot)<=1.12);
      const hook=timing(g).hook;
      const dir=hook?-hook:g.bot>0?-1:1;
      advance(g,early?.29:g.plan.landing.t/g.rate-.04,random);
      queue(g,early?tap:{power:.68,aim:dir*.64,spin:dir*.13});
     }
     advance(g,remaining(g),random);
    }
    if(g.reason==='passed')passes++;
    if(g.phase==='point')advance(g,1.23,random);
   }
   if(!g.winner)wins++;
  }
  return {wins,passes};
 }
 assert.equal(matches(2,true).wins,0);
 for(const level of [2,3,4]){
  const result=matches(level,false);
  assert.ok(result.wins>12&&result.passes>20);
 }
});
test('Rally · restoring directly to Pip’s serve starts with fresh footwork on all difficulties',()=>{
 for(const [level,mode] of modes.entries()){
  const saved={mode:level,score:[1,1],best:5,record:10};
  const g=restore(saved);
  assert.equal(server(g.score),1);
  assert.ok(serve(g));advance(g,.57,()=>.58);
  assert.ok(receiving(g));assert.equal(g.speed,mode.speed);assert.equal(g.bot,0);
  advance(g,g.plan.landing.t/g.rate-g.age);
  assert.ok(queue(g,{...tap,aim:.4}));advance(g,remaining(g));
  assert.ok(Number.isFinite(g.stretch)&&Number.isFinite(g.bot));
 }
});
