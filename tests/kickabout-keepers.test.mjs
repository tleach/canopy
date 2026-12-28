import test from 'node:test';
import assert from 'node:assert/strict';
import {W,H,GOAL,newMatch,start,advance,kick,checkpoint,restore} from '../dist/kickabout-engine.js';

const mid=W/2,still={x:0,y:0},rng=()=>.38;
function setup(level,x,y){
 const g=newMatch(level);
 Object.assign(g.players[0],{x,y});
 Object.assign(g.players[1],{x:1,y:21,stun:4});
 start(g);
 return g;
}
function shoot(level,offset,y,target,power){
 const g=setup(level,mid+offset,y);
 // Let the keeper take up a position. Pip is already beaten.
 advance(g,.75,still,rng);
 assert.ok(kick(g,{x:target-offset,y:-y,power}));
 let outcome;
 advance(g,1,still,rng,event=>{outcome??=event;});
 return outcome;
}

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
 advance(g,.75,{x:0,y:-1},rng,event=>{if(event==='save')saves++;});
 assert.equal(saves,1);assert.deepEqual(g.score,[0,0]);assert.ok(g.ball.y>4);
 for(const side of [0,1])for(const offset of [-2.5,2.5]){
  const loose=setup(1,mid,15);loose.owner=null;
  Object.assign(loose.ball,{x:mid+offset,y:side?.24:H-.24});
  let swept;
  advance(loose,1.4,still,rng,(event,i)=>{if(event==='save')swept=i;});
  assert.equal(swept,side);
 }
});

test('Kickabout · a keeper commits after the kick, with limited acceleration and reach',()=>{
 for(const level of [0,1,2]){
  const g=setup(level,mid,13),k=g.keepers[1];
  advance(g,.5,still,rng);
  assert.equal(k.x,mid);assert.equal(k.dive,0);
  kick(g,{x:2.4,y:-13,power:1});
  advance(g,.1,still,rng);
  assert.equal(k.x,mid);assert.equal(k.dive,0);
  let extended=false,stopped=false;
  for(let i=0;i<60;i++){
   const prev=k.x,velocity=k.vx;
   advance(g,1/120,still,rng,e=>{if(e==='save')stopped=true;});
   assert.ok(Math.abs(k.x-prev)*120<=[5.5,6.3,7.25][level]+1e-9);
   assert.ok(Math.abs(k.vx-velocity)*120<=[29,35,42][level]+1e-9);
   assert.ok(Math.abs(k.x-mid)<GOAL/2);
   assert.ok(Math.abs(k.dive)<=1);
   if(k.dive>.2)extended=true;
  }
  assert.ok(extended&&stopped);
 }
});

test('Kickabout · with Pip out of the way, hard far-corner shots outperform central shots and stronger keepers save more',()=>{
 const rates=[];
 for(const level of [0,1,2]){
  let center=0,far=0,slow=0,fast=0,n=0;
  for(const x of [-4,-2,2,4])for(const d of [4,6,8,10,12])for(const target of [1.5,2,2.5])for(const power of [.55,.74,.92,1]){
   const scored=shoot(level,x,d,-Math.sign(x)*target,power)==='goal';
   n++;if(scored)far++;
   if(scored&&power===1)fast++;
   if(scored&&power===.55)slow++;
   if(shoot(level,x,d,target-2,power)==='goal')center++;
  }
  assert.ok(center/n<.1&&far/n>.2&&far/n<.85);
  assert.ok(fast>slow);rates.push(far);
 }
 assert.ok(rates[0]>rates[1]&&rates[1]>rates[2]);
});
