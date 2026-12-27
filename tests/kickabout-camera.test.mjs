import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from '../dist/three.module.min.js';
import {followCamera} from '../dist/kickabout-pitch.js';
import {W,H,GOAL,BR,PR,newMatch,start,advance,kick} from '../dist/kickabout-engine.js';

const screens=[[320,568],[390,844],[430,932],[844,390],[1440,810]];
const projected=(c,x,y,z)=>new Vector3(x,y,z).project(c);
function check(c,g){
 const p=g.players[0],b=g.ball;
 const points=[projected(c,p.x,1.3,p.y),projected(c,b.x,BR,b.y)];
 for(const side of [-1,1])for(const y of [0,2.6])points.push(projected(c,W/2+side*GOAL/2,y,0));
 for(const point of points){
  assert.ok(Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))<=1,
   'Outside follow view at aspect '+c.aspect+' with '+point.toArray());
 }
 assert.ok(c.position.y<4.5&&c.position.z<=43);
}

test('Kickabout · low shoulder view keeps both posts, striker and ball in frame on the flanks and deep in defence',()=>{
 for(const [w,h] of screens){
  const c=new PerspectiveCamera(69,w/h,.08,170),g=newMatch();
  followCamera(c,g,0,true);check(c,g);
  const a=projected(c,9,1.3,16),b=projected(c,9,BR,g.ball.y);
  assert.ok(Math.abs(a.x-b.x)*w/2>10);
  for(const x of [PR,5,9,15.9,16.1,W-PR])for(const y of [PR,5,13,H-PR]){
   Object.assign(g.players[0],{x,y});
   for(const bx of [BR,9,W-BR])for(const by of [BR,13,H-BR]){
    Object.assign(g.ball,{x:bx,y:by});
    followCamera(c,g,0,true);check(c,g);
   }
  }
 }
});

test('Kickabout · rapid reversals, saves and automatic kick-offs stay in frame',()=>{
 for(const [w,h] of screens){
  const c=new PerspectiveCamera(69,w/h,.08,170),g=newMatch(1);
  let seed=127;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  followCamera(c,g,0,true);start(g);
  let move={x:0,y:0};
  for(let n=0;n<3600;n++){
   if(n%7===0){
    move={x:rng()*2-1,y:rng()*2-1};
    if(g.owner===0&&g.held>.4&&rng()<.28)kick(g,{x:rng()*2-1,y:rng()*2-1,power:.66+rng()*.34});
   }
   const before=g.phase,rotation=c.quaternion.clone();
   advance(g,1/60,move,rng);followCamera(c,g,1/60);check(c,g);
   if(before==='play')assert.ok(c.quaternion.angleTo(rotation)<.072);
  }
  assert.ok(g.score[1]>0);
 }
});
