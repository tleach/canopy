import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  create,restore,aim,drop,step,usePower,WIDTH,HEIGHT,AIM_Y,RADII,NAMES
} from '../dist/barnstack-engine.js';

const save = s=>JSON.parse(JSON.stringify(s));
function pile(tiers){
  const s = create(123);
  let y=HEIGHT;
  s.sleeping=false;
  s.bodies=tiers.map((tier,i)=>{
    const r=RADII[tier];
    y-=2*r;
    return {...s.bodies[i],tier,x:WIDTH/2,y:y+r};
  });
  return s;
}

test('Barnstack · a varied, stable opening with a reachable first match and a real next piece',()=>{
  const starts=new Set();
  for(let seed=1;seed<70;seed++){
    const s=create(seed*5249);
    const before=save(s);
    starts.add(s.bodies.map(b=>b.tier).join());
    assert.equal(s.bodies.length,5);
    assert.deepEqual(step(s,2),[]);
    assert.deepEqual(s,before);
    const mate=s.bodies.find(b=>b.tier===s.current);
    const next=s.next;
    assert.ok(drop(s,mate.x));
    assert.equal(s.current,next);
    assert.equal(s.turns,1);
    assert.equal(s.bodies.at(-1).y,AIM_Y);
    assert.equal(drop(s,mate.x),false);
    assert.equal(s.turns,1);
    assert.deepEqual(step(s,.3),[]);
    assert.equal(s.danger,0);
    const event=step(s,1).find(e=>e.type==='merge');
    assert.equal(event.tier,mate.tier+1);
    assert.equal(s.score,event.points);
    assert.equal(s.best,s.score);
    assert.equal(s.cooldown,0);
  }
  assert.ok(starts.size>20);
});

test('Barnstack · edge clamping, floor contact, rebound and idle sleep',()=>{
  const s=pile([]);
  const r=RADII[s.current];
  assert.equal(aim(s,-100),r);
  assert.equal(aim(s,999),WIDTH-r);
  assert.equal(drop(s,NaN),false);
  assert.ok(drop(s));
  assert.equal(s.bodies[0].x,WIDTH-r);
  const hits=step(s,1.08);
  assert.deepEqual(hits.map(e=>e.type),['land']);
  assert.ok(s.bodies[0].vy<0);
  assert.deepEqual(step(s,1.2),[]);
  assert.equal(s.bodies[0].y,HEIGHT-r);
  assert.equal(s.sleeping,true);
  assert.equal(s.score,0);
});

test('Barnstack · grazing contact rolls and turns unequal neighbours instead of merging',()=>{
  const s=pile([5]);
  s.current=2;
  drop(s,185);
  const falling=s.bodies[1];
  step(s,1.25);
  assert.equal(s.bodies.length,2);
  assert.ok(falling.x>210);
  assert.ok(Math.abs(falling.angle)>.1);
  assert.equal(s.score,0);
});

test('Barnstack · triangular merge scores, Farmer count and final pair clearing',()=>{
  assert.equal(NAMES.length,11);
  for(const [tier,points] of [3,6,10,15,21,28,36,45,55,66,78].entries()){
    const s=pile([tier,tier]);
    const [e]=step(s,.1);
    assert.equal(e.type,'merge');
    assert.equal(e.points,points);
    assert.equal(s.score,points);
    assert.equal(s.farmers,tier===9?1:0);
    assert.equal(s.bodies.length,tier===10?0:1);
    if(tier===10) assert.equal(e.finale,true);
    else assert.equal(s.bodies[0].tier,tier+1);
  }
});

test('Barnstack · chains honour the first touch, including a save between reactions',()=>{
  const s=pile([0,0,1]);
  Object.assign(s.bodies[2],{x:185,y:354});
  assert.deepEqual(step(s,.1).map(e=>e.points),[3]);
  const resumed=restore(save(s));
  assert.deepEqual(resumed,s);
  const chain=step(s,1);
  assert.deepEqual(chain.map(e=>e.points),[6]);
  assert.deepEqual(step(resumed,1),chain);
  assert.deepEqual(resumed,s);
  assert.equal(s.score,9);
  assert.equal(s.bodies.length,1);
  assert.equal(s.bodies[0].tier,2);
  const three=pile([0,0,0]);
  step(three,1);
  assert.equal(three.score,3);
  assert.deepEqual(three.bodies.map(b=>b.tier).sort(),[0,1]);
});

test('Barnstack · power charges, valid targets, one-shot use and follow-on merges',()=>{
  const s=create(71);
  assert.equal(usePower(s,'sweep'),false);
  assert.equal(usePower(s,'star',1),false);
  s.sweep=1;
  assert.ok(usePower(s,'sweep'));
  assert.equal(s.sweep,0);
  assert.deepEqual(s.bodies.map(b=>b.tier).sort(),[2,3,4]);
  s.sweep=1;
  assert.equal(usePower(s,'sweep'),false);
  assert.equal(s.sweep,1);
  const p=pile([8,9]);
  p.star=1;
  assert.equal(usePower(p,'star',999),false);
  assert.ok(usePower(p,'star',1));
  assert.equal(p.star,0);
  assert.equal(usePower(p,'star',1),false);
  assert.equal(p.score,55);
  assert.deepEqual(step(p,.4).map(e=>e.points),[66]);
  assert.equal(p.farmers,1);
  assert.ok(p.star>0 && p.star<p.sweep);
  p.star=1;
  assert.equal(usePower(p,'star',p.bodies[0].id),false);
  assert.equal(p.star,1);
  const charged=pile([9,9]);
  charged.star=.99;
  charged.sweep=.99;
  step(charged,.5);
  assert.equal(charged.star,1);
  assert.equal(charged.sweep,1);
});

test('Barnstack · a two-second warning permits a rescue, then locks the round exactly once',()=>{
  const rescue=pile([7,8,9,0,1]);
  step(rescue,1.5);
  assert.ok(rescue.danger>.7 && rescue.danger<.8);
  const loss=restore(save(rescue));
  rescue.sweep=1;
  assert.ok(usePower(rescue,'sweep'));
  step(rescue,1);
  assert.equal(rescue.danger,0);
  assert.equal(rescue.over,false);
  assert.deepEqual(step(loss,.5),[{type:'over'}]);
  assert.equal(loss.over,true);
  assert.deepEqual(step(loss,2),[]);
  assert.equal(drop(loss,180),false);
  assert.equal(usePower(loss,'star',1),false);
  assert.deepEqual(restore(save(loss)),loss);
});

test('Barnstack · fixed steps and in-flight saves give identical outcomes at 30 and 120 fps',()=>{
  const s=create(164), t=create(164);
  for(const x of [70,200,15,301,110,110,312,17,216,54]){
    assert.ok(drop(s,x));
    assert.ok(drop(t,x));
    const a=[],b=[];
    for(let i=0;i<42;i++)a.push(...step(s,1/30));
    for(let i=0;i<168;i++){
      if(i===41) Object.assign(t,restore(save(t)));
      b.push(...step(t,1/120));
    }
    assert.deepEqual(a,b);
    assert.deepEqual(s,t);
  }
});

test('Barnstack · rejects unsafe or inconsistent saves without trusting extra fields',()=>{
  const s=create(15);
  assert.deepEqual(restore({...s,other:'omit'}),s);
  for(const patch of [null,{}, {bodies:null},{current:5},{next:2.5},{score:-1},{seed:2**32},
    {star:1.1},{danger:1},{over:true},{bodies:[s.bodies[0],s.bodies[0]]}]){
    assert.equal(restore(patch && Object.keys(patch).length ? {...s,...patch} : patch),null);
  }
  for(const patch of [{tier:11},{vx:Infinity},{x:-1},{angle:NaN},{spin:1e6},{pair:10},{landed:false}]){
    assert.equal(restore({...s,bodies:[{...s.bodies[0],...patch}]}),null);
  }
});
