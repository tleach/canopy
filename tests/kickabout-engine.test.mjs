import test from 'node:test';
import assert from 'node:assert/strict';
import {W,H,PR,BR,GOAL,newMatch,checkpoint,restore,start,advance,kick} from '../dist/kickabout-engine.js';
const still={x:0,y:0},up={x:0,y:-1},drive={...up,power:1};
const rng=()=>.36;
const seeded=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function clearLane(duration=180){
 const g=newMatch(0,duration);
 g.players[1].x=2;
 start(g);
 return g;
}
test('Kickabout · ready waits for play, joystick has equal speed diagonally, runners stay inside rails',()=>{
 const g=newMatch(),d=newMatch();
 assert.equal(g.owner,0);assert.equal(g.phase,'ready');
 advance(g,10,up);assert.equal(g.time,0);
 assert.equal(kick(g,drive),false);
 assert.equal(start(g),true);assert.equal(start(g),false);start(d);
 advance(g,.45,up,rng);advance(d,.45,{x:1,y:-1},rng);
 const speed=p=>Math.hypot(p.vx,p.vy);
 assert.ok(Math.abs(speed(g.players[0])-speed(d.players[0]))<1e-6);
 assert.ok(d.players[0].x>W/2&&d.ball.x>d.players[0].x);
 advance(d,3,{x:1,y:1},rng);
 assert.ok(d.players[0].x<=W-PR&&d.players[0].y<=H-PR);
 assert.ok(d.ball.x<=W-BR&&d.ball.y<=H-BR);
});
test('Kickabout · contact tackle wins possession once, interrupts a shot and gives room for the next kick',()=>{
 const g=newMatch(),events=[],emit=(name,i)=>events.push([name,i]);
 g.owner=1;g.windup=.2;g.ai.target=W/2;g.ai.power=.8;
 g.players[1].y=g.players[0].y-2*PR-.05;
 start(g);
 advance(g,.08,up,rng,emit);
 assert.equal(g.owner,0);assert.ok(g.shield>0&&g.players[1].stun>0);
 assert.equal(g.windup,0);
 advance(g,.41,up,rng,emit);
 assert.equal(g.owner,0);assert.deepEqual(events,[['tackle',0]]);
 assert.equal(kick(g,{x:-1,y:-1,power:.85},emit),true);
 assert.equal(kick(g,drive,emit),false);
 assert.equal(g.owner,null);assert.deepEqual(events.at(-1),['kick',0]);
});
test('Kickabout · kick power is monotonic, direction is normalised and an invalid drag cannot consume the ball',()=>{
 const g=clearLane();
 for(const aim of [null,{...drive,power:0},{...drive,y:0},{...drive,x:NaN},{...drive,power:Infinity}]){
  assert.equal(kick(g,aim),false);assert.equal(g.owner,0);
 }
 const speeds=[.1,.33,.7,1].map(power=>{
  const m=clearLane();assert.ok(kick(m,{x:3,y:-4,power}));
  assert.ok(Math.abs(m.ball.vx/m.ball.vy+.75)<1e-8);
  return Math.hypot(m.ball.vx,m.ball.vy);
 });
 assert.ok(speeds.every((v,i)=>!i||v>speeds[i-1]));
 kick(g,{...drive,power:.3});
 const before=g.ball.vy;advance(g,.1,still,rng);
 assert.ok(g.ball.vy>before&&g.ball.vy<0);
});
test('Kickabout · fast kick down the middle is blockable, goalpost and sideboard shots rebound',()=>{
 const g=newMatch(),events=[],emit=(...args)=>events.push(args);
 start(g);kick(g,drive,emit);advance(g,.3,still,rng,emit);
 assert.equal(g.owner,1);assert.ok(events.some(([e,i])=>e==='block'&&i===1));
 const post=clearLane();
 post.players[0].x=W/2-GOAL/2;post.players[0].y=5;
 kick(post,drive);advance(post,.16,still,rng,emit);
 assert.ok(post.ball.vy>0);assert.ok(events.some(([e])=>e==='post'));
 assert.deepEqual(post.score,[0,0]);
 const wall=clearLane();
 kick(wall,{x:1,y:0,power:1});
 advance(wall,.31,still,rng,emit);
 assert.ok(wall.ball.vx>0&&wall.ball.x<W-BR);
 advance(wall,.1,still,rng,emit);
 assert.ok(wall.ball.vx<0);assert.ok(events.some(([e])=>e==='wall'));
});
test('Kickabout · scoring, conceding kick-off, own goal, third goal, and reload during celebration',()=>{
 const g=clearLane(0),events=[],emit=(...args)=>events.push(args);
 g.players[0].x=W/2-2.25;g.players[0].y=5;
 kick(g,drive);advance(g,.65,still,rng,emit);
 assert.equal(g.phase,'goal');assert.deepEqual(g.score,[1,0]);assert.equal(g.scorer,0);
 assert.equal(kick(g,drive),false);
 const restored=restore(checkpoint(g));assert.equal(restored.owner,1);assert.equal(restored.phase,'ready');
 advance(g,2,still,rng,emit);assert.deepEqual(checkpoint(g),checkpoint(restored));
 assert.deepEqual(events,[['goal',0]]);
 const own=clearLane(0);own.players[0].x=W/2+2.25;own.players[0].y=H-5;
 kick(own,{...drive,y:1});advance(own,3,still,rng);
 assert.deepEqual(own.score,[0,1]);assert.equal(own.owner,0);
 const last=clearLane(0);last.score=[2,2];last.players[0].x=W/2-2.25;last.players[0].y=5;
 kick(last,drive);advance(last,1,still,rng);
 assert.equal(restore(checkpoint(last)).phase,'over');
 advance(last,3,still,rng);assert.equal(last.phase,'over');assert.equal(last.scorer,0);
 assert.equal(start(last),false);assert.deepEqual(last.score,[3,2]);
 assert.deepEqual(restore({level:42,score:[-1,4]}),newMatch());
});
test('Kickabout · fixed physics clock reproduces the same attack at different display rates',()=>{
 function run(hz){
  const g=newMatch(1),random=seeded(88),events=[];
  start(g);
  for(let i=0;i<4*hz;i++)advance(g,1/hz,still,random,(...e)=>events.push(e));
  return [g.phase,g.time,g.score,g.owner,g.players,g.keepers,g.ball,events];
 }
 const reference=run(60);
 for(const hz of [1,24,30,90,120,144])assert.deepEqual(run(hz),reference);
});
test('Kickabout · all levels pressure an idle player, wind up and finish matches',()=>{
 for(let level=0;level<3;level++){
  const g=newMatch(level,0),random=seeded(485+level);let windup=false,shots=0,steals=0;
  for(let i=0;i<900&&g.phase!=='over';i++){
   if(g.phase==='ready')start(g);
   advance(g,.1,still,random,(e,i)=>{if(e==='kick'&&i===1)shots++;if(e==='tackle'&&i===1)steals++;});
   if(g.windup>0)windup=true;
  }
  assert.deepEqual(g.score,[0,3]);assert.equal(g.phase,'over');
  assert.ok(shots>=3&&steals>=3&&windup);
 }
});
test('Kickabout · varied moves and shots finish 60 seeded matches within the pitch',()=>{
 for(let i=0;i<60;i++){
  const g=newMatch(i%3,0),random=seeded(99+i);let move=still;
  for(let n=0;n<1200&&g.phase!=='over';n++){
   if(g.phase==='ready')start(g);
   if(n%7===0)move={x:random()*2-1,y:random()*2-1};
   if(g.owner===0&&g.held>.4&&random()<.33)kick(g,{x:random()*2-1,y:random()*2-1,power:random()});
   advance(g,.1,move,random);
   for(const body of [...g.players,g.ball]){
    assert.ok(body.x>=0&&body.x<=W&&body.y>=0&&body.y<=H);
    assert.ok(Number.isFinite(body.vx)&&Number.isFinite(body.vy));
   }
  }
  assert.equal(g.phase,'over');assert.equal(g.score[g.scorer],3);
 }
});
