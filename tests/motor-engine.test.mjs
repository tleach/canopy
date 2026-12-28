import test from 'node:test';
import assert from 'node:assert/strict';
import {create,step,position,restore} from '../dist/motor-engine.js';
import {tracks,curve,point,HALF} from '../dist/motor-tracks.js';

const save=s=>JSON.parse(JSON.stringify(s));
const green=(settings={},seed=327)=>{
 const s=create(settings,seed);
 step(s,3);
 return s;
};
const gas={gas:true};
const dt=1/60;
const playerEvent=(events,type)=>events.find(e=>e.type===type&&e.i===0);

test('Motor Racers · track map, curvature and side offsets agree at the start seam',()=>{
 assert.equal(tracks.length,3);
 for(const [i,t] of tracks.entries()){
  assert.deepEqual(point(i,0),point(i,t.length));
  assert.deepEqual(point(i,-3.5,2),point(i,t.length-3.5,2));
  let turn=0;
  for(let d=0;d<t.length;d++){
   const a=point(i,d),b=point(i,d,HALF),c=point(i,d+1);
   assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-HALF)<.001);
   assert.ok(Math.abs(Math.hypot(a.x-c.x,a.z-c.z)-1)<.01);
   assert.ok(Math.abs(curve(i,d))*HALF<1);
   turn+=curve(i,d);
  }
  assert.ok(Math.abs(turn-2*Math.PI)<.01);
 }
});

test('Motor Racers · choose any rider, gear and race length on one shared grid',()=>{
 for(const rider of ['pip','ted','winston'])for(let gear=1;gear<=6;gear++)for(let laps=3;laps<=7;laps++){
  const s=create({rider,gear,laps},4);
  assert.deepEqual([s.bikes[0].id,s.gear,s.laps],[rider,gear,laps]);
  assert.deepEqual(s.bikes.map(b=>b.id).sort(),['clover','pip','ted','winston']);
  assert.equal(position(s),4);
  const grid=save(s.bikes);
  assert.deepEqual(step(s,3,{gas:true,boost:true,steer:1,use:true}),[{type:'count',n:2},{type:'count',n:1},{type:'go'}]);
  assert.deepEqual(s.bikes,grid);
  assert.equal(s.time,0);
  step(s,dt);
  assert.equal(s.bikes[0].speed,0);
  assert.ok(s.bikes.slice(1).every(b=>b.speed>0));
 }
 assert.deepEqual(create({rider:'clover',gear:7,laps:2,track:100},43),create({},43));
});

test('Motor Racers · throttle, steering, drift, shoulder limits and lift-off braking',()=>{
 const left=green(),right=green(),centre=green();
 step(left,1.2,{...gas,steer:-1});
 step(right,1.2,{...gas,steer:1});
 step(centre,1.2,gas);
 const [l,r,c]=[left,right,centre].map(s=>s.bikes[0]);
 assert.ok(l.x<0&&l.lean<0&&r.x>0&&r.lean>0);
 assert.ok(l.offroad&&r.offroad&&!c.offroad);
 step(left,.45,{...gas,steer:-1});
 step(centre,.45,gas);
 assert.ok(l.x>=-HALF-1.25&&l.speed<c.speed);
 step(left,.5,{...gas,steer:1});
 assert.ok(l.x>-HALF&&!l.offroad);
 step(centre,2);
 assert.equal(c.speed,0);
 const s=green();
 step(s,4,gas);assert.ok(playerEvent(step(s,2,gas),'offroad'));
 assert.ok(s.bikes[0].x<0);
});

test('Motor Racers · boost works on a single tap, including between 120Hz frames, and recharges',()=>{
 const s=green(),b=s.bikes[0];
 assert.deepEqual(step(s,dt/2,{boost:true}),[]);
 const e=step(s,dt/2);
 assert.ok(playerEvent(e,'boost'));
 assert.ok(b.speed>0&&b.boost>0&&b.cooldown>11);
 assert.equal(playerEvent(step(s,1,{boost:true}),'boost'),undefined);
 assert.ok(b.speed>27);
 step(s,1.1);
 assert.equal(b.boost,0);
 assert.ok(b.cooldown>9);
 step(s,4);step(s,4);
 assert.equal(playerEvent(step(s,1.8,{boost:true}),'boost'),undefined);
 assert.ok(playerEvent(step(s,.2),'recharged'));
 assert.equal(b.cooldown,0);
 assert.ok(playerEvent(step(s,dt,{boost:true}),'boost'));
});

test('Motor Racers · pickups occupy one slot, reappear and cannot reroll across a reload',()=>{
 const s=green(),b=s.bikes[0],box=s.pickups[0];
 b.d=box.d;b.x=box.x;
 const e=step(s,dt);
 assert.ok(['pulse','slick','star'].includes(b.item));
 assert.equal(playerEvent(e,'pickup').item,b.item);
 assert.ok(box.cooldown>0);
 const after=restore(save(s));
 assert.deepEqual(after,s);
 b.d+=12;
 step(s,2.5);
 assert.equal(box.cooldown,0);
 assert.equal(b.item,after.bikes[0].item);
});

test('Motor Racers · pulse respects distance and lap seams, shield blocks hits, oil hits only rivals',()=>{
 const s=green(),[me,a,b,c]=s.bikes;
 me.item='pulse';me.d=2;
 a.d=tracks[0].length-3;a.speed=20;
 b.d=10;b.shield=1;
 c.d=28;
 const e=step(s,dt,{use:true});
 assert.ok(playerEvent(e,'pulse'));
 assert.deepEqual(e.filter(e=>e.type==='hit').map(e=>e.i),[1]);
 assert.deepEqual(e.filter(e=>e.type==='block').map(e=>e.i),[2]);
 assert.equal(me.item,null);
 assert.ok(a.speed<16&&a.stun>0);
 assert.equal(c.stun,0);
 me.item='star';
 step(s,dt,{use:true});
 assert.equal(me.shield,6);
 me.item='slick';
 a.d=me.d-2.2;a.x=me.x;a.stun=0;a.recover=0;
 assert.ok(step(s,dt,{use:true}).some(e=>e.type==='hit'&&e.i===1&&e.source===0));
 assert.equal(s.slicks[0].life,0);
 step(s,dt);
 assert.equal(s.slicks.length,0);
 s.slicks.push({owner:0,d:me.d,x:me.x,life:1});
 me.shield=0;
 step(s,dt);
 assert.equal(me.stun,0);
 assert.ok(s.slicks[0].life>0);
});

test('Motor Racers · nearby bikes bump apart without an immediate second hit',()=>{
 const s=green(),[a,b]=s.bikes;
 b.d=a.d+.4;
 const e=step(s,dt,gas);
 assert.ok(playerEvent(e,'bump'));
 assert.ok(Math.abs(b.x-a.x)>1.2);
 assert.equal(playerEvent(step(s,.2,gas),'bump'),undefined);
});

test('Motor Racers · count only completed laps, handle a photo finish and freeze the result',()=>{
 const s=green({track:2,laps:7}),len=tracks[s.track].length;
 const [a,b,c,d]=s.bikes;
 s.time=24;
 a.speed=30;a.d=len-.01;
 assert.deepEqual(step(s,dt,gas).filter(e=>e.type==='lap'),[{type:'lap',lap:2}]);
 c.d=len*7-.1;c.speed=31;
 step(s,dt,gas);
 assert.equal(s.phase,'race');
 assert.equal(position(s),2);
 a.d=len*7-.3;b.d=len*7-.1;d.d=len*7-.35;
 for(const bike of s.bikes)bike.speed=31;
 const e=step(s,.5,gas);
 assert.equal(s.phase,'finish');
 assert.deepEqual(e.filter(e=>e.type==='cross').map(e=>e.i),[1,0,3]);
 assert.equal(position(s),3);
 assert.deepEqual(e.at(-1),{type:'finish',rank:3});
 assert.ok(c.finish<b.finish&&b.finish<a.finish&&a.finish<d.finish);
 const before=save(s);
 assert.deepEqual(step(s,4,{boost:true,use:true}),[]);
 assert.deepEqual(restore(before),s);
});

test('Motor Racers · no change of outcome at 30, 60 or 120 frames per second or across a saved race',()=>{
 function race(hz){
  let s=create({rider:'winston',gear:4,track:1},928);
  const events=[];
  for(let i=0;i<hz*25;i++){
   if(i===hz*12)s=restore(save(s));
   const second=Math.floor(i/hz);
   events.push(...step(s,1/hz,{gas:true,steer:(second%3-1)*.4,boost:i===hz*4,use:i%hz===0}));
  }
  return {s,events};
 }
 const reference=race(60);
 assert.deepEqual(race(30),reference);
 assert.deepEqual(race(120),reference);
 assert.ok(reference.events.some(e=>e.type==='boost'&&e.i>0));
 assert.ok(reference.events.some(e=>e.type==='pickup'&&e.i>0));
});

test('Motor Racers · corrupt saves rejected before they reach the camera or HUD',()=>{
 const s=green();
 for(const change of [
  x=>x.bikes.splice(2,1),x=>x.bikes[0].speed=NaN,x=>x.bikes[1].x=Infinity,
  x=>x.bikes[1].id=x.bikes[2].id,x=>x.bikes[3].item='rocket',x=>x.slicks.push(null),
  x=>x.track=-1,x=>x.time=-3,x=>x.phase='finish',x=>x.pickups[1].cooldown=-1
 ]){
  const p=save(s);change(p);
  assert.equal(restore(p),null);
 }
 const extra=save(s);extra.extra=1;extra.bikes[2].another='value';
 assert.deepEqual(restore(extra),s);
});

test('Motor Racers · steering matters, casual controls can win and difficult rivals compete for the lead',()=>{
 function race(track,gear,laps,steer){
  const s=green({rider:'ted',track,gear,laps},9712);
  const events=[];
  for(let frame=0;frame<1000&&s.phase==='race';frame++){
   const b=s.bikes[0];
   const turn=steer&&Math.abs(b.x)>3?-Math.sign(b.x):0;
   events.push(...step(s,.3,{gas:true,steer:turn,boost:!b.cooldown&&s.time>8,use:!!b.item}));
  }
  assert.equal(s.phase,'finish');
  assert.deepEqual(events.filter(e=>e.type==='lap').map(e=>e.lap),Array.from({length:laps-1},(_,j)=>j+2));
  assert.equal(events.filter(e=>e.type==='finish').length,1);
  assert.equal(s.time,s.bikes[0].finish);
  assert.ok(s.bikes.slice(1).every(b=>b.d>tracks[track].length));
  assert.deepEqual(restore(save(s)),s);
  return position(s);
 }
 assert.equal(race(0,1,3,true),1);
 assert.equal(race(0,1,3,false),4);
 assert.equal(race(1,2,7,true),1);
 assert.ok(race(2,6,3,true)>1);
});
