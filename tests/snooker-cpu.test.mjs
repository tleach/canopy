import test from 'node:test';
import assert from 'node:assert/strict';
import {opponents,planShot,planTurn} from '../dist/snooker-cpu.js';
import {createFrame,cueSpeed,placeCue,shoot,step,validFrame,legalTarget,predict,L} from '../dist/snooker-engine.js';

function play(frame,level,random=()=>.5){
 const before=structuredClone(frame);
 const s=planShot(frame,level,random);
 assert.deepEqual(frame,before,'planning leaves the table intact');
 assert.ok(s&&Number.isFinite(s.aim)&&Number.isInteger(s.power)&&s.power>=1&&s.power<=100);
 assert.ok(Math.hypot(s.spin.x,s.spin.y)<=1);
 if(s.placement)assert.ok(placeCue(frame,s.placement.x,s.placement.z));
 assert.ok(shoot(frame,Math.sin(s.aim),-Math.cos(s.aim),cueSpeed(s.power,s.spin),s.spin));
 assert.equal(planShot(frame,level),null);
 step(frame,30);
 assert.ok(!frame.rolling&&validFrame(frame));
 return frame.lastShot;
}

test('Rivals · every level produces a legal stroke on both sizes and can pot and continue',()=>{
 assert.equal(new Set(opponents.map(o=>o.id)).size,4);
 for(const level of opponents.keys()){
  for(const reds of [6,15]){
   const f=createFrame(reds,2);
   f.player=1;
   const hit=play(f,level);
   assert.ok(hit.first>=7&&!hit.penalty);
  }
  const f=createFrame(6,2);
  f.inHand=false;f.player=1;
  for(const b of f.balls)b.alive=b.id===0||b.id===7;
  Object.assign(f.balls[0],{x:.18,z:0});
  Object.assign(f.balls[7],{x:.54,z:0});
  assert.equal(play(f,level).points,1);
  assert.equal(f.player,1);
  assert.equal(f.target,'colour');
  assert.deepEqual(f.scores,[0,1]);
 }
});

test('Rivals · Rowan finds a cushion escape when the blue blocks the only red',()=>{
 const f=createFrame(6,2);
 f.inHand=false;f.player=1;
 f.balls.slice(8).forEach(b=>b.alive=false);
 Object.assign(f.balls[0],{x:-.1,z:.63});
 Object.assign(f.balls[7],{x:.15,z:-.945});
 assert.equal(predict(f,.25,-1.575).ball.colour,'blue');
 const shot=play(f,3);
 assert.equal(shot.first,7);
 assert.equal(shot.penalty,0);
 assert.ok(shot.cushions.includes(0));
});

test('Rivals · bounded turn search can be paused between candidates and finds legal D placements',()=>{
 const f=createFrame(15,2);
 f.player=1;
 const before=structuredClone(f);
 const job=planTurn(f,3,()=>.5);
 assert.equal(job.next().done,false);
 let n=1,result;
 do{result=job.next();assert.ok(++n<65)}while(!result.done);
 assert.deepEqual(f,before);
 assert.deepEqual(result.value,planShot(f,3,()=>.5));
 const p=result.value.placement;
 assert.ok(p&&placeCue(f,p.x,p.z));
 f.over=true;
 assert.equal(planShot(f,3),null);
});

test('Rivals · a corner pot just beyond the cushion line can be saved and restored',()=>{
 const f=createFrame(15,2);
 Object.assign(f.balls[13],{alive:false,x:-.8605077698146567,z:-1.784519148438586});
 assert.ok(validFrame(JSON.parse(JSON.stringify(f))));
 f.balls[13].x=0;
 assert.ok(!validFrame(f));
 f.balls[13].z=-L;
 assert.ok(!validFrame(f));
});

test('Rivals · seeded visits across an identical series of positions increase in scoring strength',()=>{
 const totals=opponents.map((_,level)=>{
  let points=0;
  for(let trial=0;trial<14;trial++){
   let seed=9421+trial*3209;
   const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   const f=createFrame(6,2);
   f.player=1;f.inHand=false;f.target='yellow';
   f.balls.slice(7).forEach(b=>b.alive=false);
   Object.assign(f.balls[0],{x:.48-.03*(trial%4),z:.67+.03*(trial%7)});
   for(let i=0;i<6&&f.player===1&&!f.over;i++)points+=play(f,level,rand).points;
  }
  return points;
 });
 assert.ok(totals.every((v,i)=>!i||v>totals[i-1]),'total points by level '+totals.join(', '));
});
