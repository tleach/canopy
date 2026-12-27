import test from 'node:test';
import assert from 'node:assert/strict';
import {W,GOAL,newMatch,start,advance,kick,checkpoint,restore} from '../dist/kickabout-engine.js';

const still={x:0,y:0},drive={x:0,y:-1,power:1};
const random=()=>.38;
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,`${actual} ≠ ${expected}`);

function openGoal(score,remaining){
 const g=newMatch(1,180);
 g.score=score.slice();g.remaining=remaining;
 g.players[0].x=W/2-GOAL/3;g.players[0].y=2;g.players[1].x=2;
 start(g);assert.ok(kick(g,drive));
 return g;
}

test('Kickabout · idle time before kick-off costs nothing, slow aiming still runs the clock at real speed',()=>{
 const g=newMatch();
 assert.equal(g.duration,180);
 advance(g,20,still,random);assert.equal(g.remaining,180);
 start(g);
 advance(g,.25,still,random,undefined,1);
 close(g.time,.25);close(g.remaining,179);
 advance(g,.1,still,random,undefined,.75);
 const saved=restore(JSON.parse(JSON.stringify(checkpoint(g))));
 assert.equal(saved.phase,'ready');assert.equal(saved.duration,180);
 close(saved.remaining,178.25);
 advance(saved,120,still,random);close(saved.remaining,178.25);
 start(saved);advance(saved,.25,still,random);close(saved.remaining,178);
});

test('Kickabout · both timed lengths play through three goals and stop at the whistle on all levels',()=>{
 for(const duration of [180,300])for(const level of [0,1,2]){
  const g=newMatch(level,duration),hz=[30,60,120][level];
  let goals=0;
  const emit=name=>{if(name==='goal')goals++;};
  start(g);
  for(let i=1;i<duration*hz;i++){
   advance(g,1/hz,still,random,emit);
   if(i%hz===0)close(g.remaining,duration-i/hz);
   if(i===duration*hz/2){
    const saved=restore(checkpoint(g));
    assert.equal(saved.level,level);assert.equal(saved.duration,duration);
    close(saved.remaining,duration/2);assert.deepEqual(saved.score,g.score);
   }
  }
  assert.ok(['play','goal'].includes(g.phase));
  assert.ok(goals>3);close(g.remaining,1/hz);
  advance(g,1/hz,still,random,emit);
  assert.equal(g.phase,'over');assert.equal(g.remaining,0);
  assert.equal(g.score[0]+g.score[1],goals);
  assert.equal(g.scorer,1);
  const final=checkpoint(g);
  assert.ok(!start(g)&&!kick(g,drive));
  advance(g,30,still,random,emit);assert.deepEqual(checkpoint(g),final);
  const restored=restore(final);
  assert.equal(restored.phase,'over');assert.equal(restored.scorer,1);
  assert.deepEqual(restored.score,g.score);assert.equal(restored.remaining,0);
 }
});

test('Kickabout · a fourth goal is saved during celebrations and the conceding side restarts automatically',()=>{
 const g=openGoal([3,3],100);
 advance(g,.1,still,random);
 assert.equal(g.phase,'goal');assert.deepEqual(g.score,[4,3]);close(g.remaining,99.9);
 const saved=restore(checkpoint(g));
 assert.deepEqual(saved.score,[4,3]);assert.equal(saved.phase,'ready');assert.equal(saved.owner,1);
 close(saved.remaining,99.9);
 advance(g,g.celebration+.02,still,random);
 assert.equal(g.phase,'play');assert.equal(g.owner,1);assert.deepEqual(g.score,[4,3]);
});

test('Kickabout · expiry during a celebration uses the score, including an equaliser or a consolation goal',()=>{
 for(const [prior,winner] of [[4,0],[5,null],[6,1]]){
  const g=openGoal([4,prior],.2);
  advance(g,.1,still,random);
  assert.equal(g.phase,'goal');assert.equal(g.scorer,0);
  advance(g,.25,still,random);
  assert.equal(g.phase,'over');assert.equal(g.remaining,0);
  assert.deepEqual(g.score,[5,prior]);assert.equal(g.scorer,winner);
  const restored=restore(checkpoint(g));
  assert.equal(restored.scorer,winner);assert.equal(restored.phase,'over');
  assert.deepEqual(restored.score,g.score);
 }
});

test('Kickabout · a frame crossing full time only simulates the part before the whistle',()=>{
 // This shot takes about 46 ms of physics time. At half speed, 60 ms of
 // real time is too short, but 140 ms is enough.
 for(const [left,scored] of [[.06,false],[.14,true]]){
  const g=openGoal([0,0],left),events=[];
  advance(g,.12,still,random,name=>events.push(name),.24);
  assert.equal(g.phase,'over');assert.equal(g.remaining,0);
  assert.deepEqual(g.score,[Number(scored),0]);
  assert.equal(g.scorer,scored?0:null);
  assert.equal(events.filter(e=>e==='goal').length,Number(scored));
  advance(g,1,still,random);assert.deepEqual(g.score,[Number(scored),0]);
 }
});

test('Kickabout · v27 scores retain first-to-three rules while a fresh start defaults to three minutes',()=>{
 const old={level:2,side:0,score:[2,1]};
 const g=restore(old);assert.equal(g.duration,0);assert.equal(g.level,2);
 assert.deepEqual(g.score,[2,1]);
 const classic=newMatch(2,0);
 assert.equal(restore(checkpoint(classic)).duration,0);
 g.players[0].x=W/2-GOAL/3;g.players[0].y=2;
 start(g);assert.ok(kick(g,drive));advance(g,2,still,random);
 assert.equal(g.phase,'over');assert.deepEqual(g.score,[3,1]);assert.equal(g.scorer,0);
 const saved=restore({...old,score:[2,3]});
 assert.equal(saved.phase,'over');assert.equal(saved.scorer,1);
 const fresh=restore({...old,score:[0,0]});
 assert.equal(fresh.duration,180);assert.equal(fresh.remaining,180);assert.equal(fresh.level,2);
});
