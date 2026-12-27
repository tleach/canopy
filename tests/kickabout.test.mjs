import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from '../dist/three.module.min.js';
import {followCamera} from '../dist/kickabout-pitch.js';
import {layout} from '../dist/kickabout-view.js';
import {W,H,GOAL,BR,PR,newMatch,start,advance,kick,checkpoint,restore} from '../dist/kickabout-engine.js';

const mid=W/2,still={x:0,y:0},drive={x:0,y:-1,power:1},rng=()=>.38;
const seeded=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function setup(level,x,y){
 const g=newMatch(level);
 Object.assign(g.players[0],{x,y});
 Object.assign(g.players[1],{x:1,y:H-5,stun:4});
 start(g);
 return g;
}

test('Kickabout · both runners have room to build a move on the larger pitch',()=>{
 assert.deepEqual([W,H,GOAL,PR,BR],[23,34,8.2,.76,.38]);
 const g=newMatch(),[player,pip]=g.players;
 assert.equal(player.x,mid);assert.equal(pip.x,mid);
 assert.ok(player.y-pip.y>=10&&player.y>H/2&&pip.y<H/2);
 assert.ok(g.keepers.every(k=>k.x===mid));
 assert.equal(kick(g,drive),false);
 advance(g,10,still,rng);assert.equal(g.time,0);
 start(g);
 assert.ok(!kick(g,{...drive,power:0}));assert.equal(g.owner,0);
 assert.ok(kick(g,drive));assert.ok(!kick(g,drive));
 advance(g,.36,still,rng);assert.equal(g.owner,1);
});

test('Kickabout · real contact wins possession, interrupts a shot and gives room for the next kick',()=>{
 const g=newMatch(),events=[],emit=(name,i)=>events.push([name,i]);
 g.owner=1;g.windup=.2;g.ai.target=mid;g.ai.power=.8;
 g.players[1].y=g.players[0].y-2*PR-.05;
 start(g);
 advance(g,.08,drive,rng,emit);
 assert.equal(g.owner,0);assert.ok(g.shield>0&&g.players[1].stun>0);
 assert.equal(g.windup,0);
 advance(g,.41,drive,rng,emit);
 assert.equal(g.owner,0);assert.deepEqual(events,[['tackle',0]]);
 assert.ok(kick(g,{x:-1,y:-1,power:.85},emit));
 assert.ok(g.ball.vx<0&&g.ball.vy<0);
});

test('Kickabout · both keepers parry central shots into live play, with one save per contact',()=>{
 for(const level of [0,1,2])for(const side of [0,1]){
  const dir=side?-1:1;
  const g=setup(level,mid,side?5:H-5);
  const saves=[];
  assert.ok(kick(g,{x:0,y:dir,power:1}));
  advance(g,.18,still,rng,(event,i)=>saves.push([event,i]));
  assert.deepEqual(saves,[['save',side]]);
  assert.ok(g.ball.vy*dir<0&&Math.abs(g.ball.vx)>1);
  assert.equal(g.owner,null);assert.equal(g.lastTouch,side);
  assert.deepEqual(g.score,[0,0]);assert.equal(g.phase,'play');
  assert.equal(restore(checkpoint(g)).owner,side);
  assert.ok(g.keepers[side].save>0);
  advance(g,.6,still,rng);
  assert.equal(g.keepers[side].save,0);
 }
});

test('Kickabout · a dribble into the gloves is cleared and a rebound cannot get stranded in the goalmouth',()=>{
 const g=setup(2,mid,5);
 let saves=0;
 advance(g,.75,drive,rng,event=>{if(event==='save')saves++;});
 assert.equal(saves,1);assert.deepEqual(g.score,[0,0]);assert.ok(g.ball.y>4);
 for(const side of [0,1])for(const offset of [-3.45,3.45]){
  const loose=setup(1,mid,15);loose.owner=null;
  Object.assign(loose.ball,{x:mid+offset,y:side?.24:H-.24});
  let swept;
  advance(loose,1.4,still,rng,(event,i)=>{if(event==='save')swept=i;});
  assert.equal(swept,side);
 }
});

test('Kickabout · with Pip out of the way, hard far-corner shots outperform central shots and stronger keepers save more',()=>{
 function shoot(level,offset,y,target,power){
  const g=setup(level,mid+offset,y);
  advance(g,.75,still,rng);
  assert.ok(kick(g,{x:target-offset,y:-y,power}));
  let outcome;
  advance(g,1,still,rng,event=>{outcome??=event;});
  return outcome;
 }
 const rates=[];
 for(const level of [0,1,2]){
  let center=0,far=0,slow=0,fast=0,n=0;
  for(const x of [-5,-2,2,5])for(const d of [5,7,10,13,16])for(const target of [2,2.5,3])for(const power of [.55,.74,.92,1]){
   const scored=shoot(level,x,d,-Math.sign(x)*target,power)==='goal';
   n++;if(scored)far++;
   if(scored&&power===1)fast++;
   if(scored&&power===.55)slow++;
   if(shoot(level,x,d,target-2.5,power)==='goal')center++;
  }
  assert.ok(center/n<.1&&far/n>.2&&far/n<.85);
  assert.ok(fast>slow);rates.push(far);
 }
 assert.ok(rates[0]>rates[1]&&rates[1]>rates[2]);
});

test('Kickabout · both match lengths play through three goals and stop at the whistle on all levels',()=>{
 for(const duration of [180,300])for(const level of [0,1,2]){
  const g=newMatch(level,duration),hz=[30,60,120][level];
  let goals=0;
  const emit=name=>{if(name==='goal')goals++;};
  start(g);
  for(let i=1;i<duration*hz;i++)advance(g,1/hz,still,rng,emit);
  assert.ok(['play','goal'].includes(g.phase));
  assert.ok(goals>3);assert.ok(Math.abs(g.remaining-1/hz)<1e-6);
  advance(g,1/hz,still,rng,emit);
  assert.equal(g.phase,'over');assert.equal(g.remaining,0);
  assert.equal(g.score[0]+g.score[1],goals);assert.equal(g.scorer,1);
  const final=checkpoint(g);
  assert.ok(!start(g)&&!kick(g,drive));
  advance(g,30,still,rng,emit);assert.deepEqual(checkpoint(g),final);
  const restored=restore(final);
  assert.equal(restored.phase,'over');assert.equal(restored.scorer,1);
  assert.deepEqual(restored.score,g.score);assert.equal(restored.remaining,0);
 }
});

test('Kickabout · elapsed time cuts a slow-motion shot off at full time, and ties stay level',()=>{
 for(const [left,scored] of [[.06,false],[.14,true]]){
  const g=setup(1,mid-2.65,2);g.remaining=left;
  assert.ok(kick(g,drive));
  advance(g,.12,still,rng,undefined,.24);
  assert.equal(g.phase,'over');assert.equal(g.remaining,0);
  assert.deepEqual(g.score,[Number(scored),0]);
  assert.equal(g.scorer,scored?0:null);
  advance(g,1,still,rng);assert.deepEqual(g.score,[Number(scored),0]);
 }
});

test('Kickabout · legacy first-to-three games keep their format and finish under varied play',()=>{
 const old={level:2,side:0,score:[2,1]};
 assert.equal(restore(old).duration,0);
 assert.equal(restore({...old,score:[0,0]}).duration,180);
 for(let i=0;i<60;i++){
  const g=newMatch(i%3,0),random=seeded(99+i);let move=still;
  for(let n=0;n<1200&&g.phase!=='over';n++){
   if(g.phase==='ready')start(g);
   if(n%7===0)move={x:random()*2-1,y:random()*2-1};
   if(g.owner===0&&g.held>.4&&random()<.33)kick(g,{x:random()*2-1,y:random()*2-1,power:random()});
   advance(g,.1,move,random);
   for(const body of [...g.players,...g.keepers,g.ball]){
    assert.ok(body.x>=0&&body.x<=W&&body.y>=0&&body.y<=H);
    assert.ok(Number.isFinite(body.vx)&&Number.isFinite(body.vy));
   }
  }
  assert.equal(g.phase,'over');assert.equal(g.score[g.scorer],3);
 }
});

test('Kickabout · overhead controls and goals align with portrait and rotated landscape layouts',()=>{
 for(const [w,h,top,bottom,side,wide] of [[320,568,93,94,0,false],[390,844,150,151,0,false],[844,390,56,20,165,true],[1280,800,64,31,185,true]]){
  const map=layout(w,h,top,bottom,side,wide);
  const a=map.screen(mid,H/2),b=map.screen(mid,0);
  assert.ok(wide?b.x>a.x&&a.y===b.y:b.y<a.y&&a.x===b.x);
  for(const [x,y] of [[0,0],[0,H],[W,0],[W,H],[mid,-1.6],[mid,H+1.6],[PR,5],[W-PR,H-5]]){
   const p=map.screen(x,y);
   assert.ok(p.x>=side&&p.x<=w-side&&p.y>=top&&p.y<=h-bottom);
   const shift=map.vector(x-mid,y-H/2),world=map.world(shift.x,shift.y);
   assert.ok(Math.hypot(p.x-a.x-shift.x*map.u,p.y-a.y-shift.y*map.u)<1e-8);
   assert.ok(world.x===x-mid&&world.y===y-H/2);
  }
 }
});

const screens=[[320,568],[390,844],[430,932],[844,390],[1440,810]];
const projected=(c,x,y,z)=>new Vector3(x,y,z).project(c);
function check(c,g){
 const p=g.players[0],b=g.ball;
 const points=[projected(c,p.x,1.3,p.y),projected(c,b.x,BR,b.y)];
 for(const side of [-1,1])for(const y of [0,2.6])points.push(projected(c,mid+side*GOAL/2,y,0));
 for(const point of points){
  assert.ok(Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))<=1,
   'Outside follow view at aspect '+c.aspect+' with '+point.toArray());
 }
 assert.ok(c.position.y<4.5&&c.position.z<=H+20);
}
test('Kickabout · low shoulder view keeps both posts, striker and ball in frame across the pitch',()=>{
 for(const [w,h] of screens){
  const c=new PerspectiveCamera(69,w/h,.08,170),g=newMatch();
  followCamera(c,g,0,true);check(c,g);
  const a=projected(c,mid,1.3,g.players[0].y),b=projected(c,mid,BR,g.ball.y);
  assert.ok(Math.abs(a.x-b.x)*w/2>10);
  for(const x of [PR,5,mid,W-4,W-PR])for(const y of [PR,5,H/2,H-PR]){
   Object.assign(g.players[0],{x,y});
   for(const bx of [BR,mid,W-BR])for(const by of [BR,H/2,H-BR]){
    Object.assign(g.ball,{x:bx,y:by});
    followCamera(c,g,0,true);check(c,g);
   }
  }
 }
});

test('Kickabout · rapid reversals, saves and automatic kick-offs stay in frame',()=>{
 for(const [w,h] of screens){
  const c=new PerspectiveCamera(69,w/h,.08,170),g=newMatch(1);
  const random=seeded(127);
  followCamera(c,g,0,true);start(g);
  let move=still;
  for(let n=0;n<3600;n++){
   if(n%7===0){
    move={x:random()*2-1,y:random()*2-1};
    if(g.owner===0&&g.held>.4&&random()<.28)kick(g,{x:random()*2-1,y:random()*2-1,power:.66+random()*.34});
   }
   const before=g.phase,rotation=c.quaternion.clone();
   advance(g,1/60,move,random);followCamera(c,g,1/60);check(c,g);
   if(before==='play')assert.ok(c.quaternion.angleTo(rotation)<.072);
  }
  assert.ok(g.score[1]>0);
 }
});
