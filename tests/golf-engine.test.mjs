import test from 'node:test';
import assert from 'node:assert/strict';
import {holes,lie,height,inside,nearest,width} from '../dist/golf-course.js';
import {R,clubs,plan,shot,slope} from '../dist/golf-engine.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const seeded=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function checkResult(h,s){
 assert.ok(s.samples.length>1);
 assert.equal(s.samples[0].t,0);
 assert.equal(s.samples.at(-1).t,s.duration);
 assert.ok(s.duration<20);
 assert.ok(s.samples.every(({x,y,z,t},i)=>Number.isFinite(x+y+z+t)&&(!i||t>s.samples[i-1].t)));
 for(const p of s.samples){
  const clearance=p.y-height(h,p.x,p.z)-R;
  assert.ok(clearance>=-1e-8);
  if(p.phase!=='flight')assert.ok(Math.abs(clearance)<1e-8);
 }
 assert.equal(distance(s.samples.at(-1),s.end),0);
 assert.equal(s.penalty,s.hazard?1:0);
 assert.ok(inside(h,s.next.x,s.next.z));
 assert.equal(lie(h,s.next.x,s.next.z),s.lie);
 assert.ok(!['out','water'].includes(s.lie));
 assert.equal(s.next.y,height(h,s.next.x,s.next.z)+R);
}
test('Rowan Vale · two nine-hole loops of par 36, offset pins with playable greens, sloping fairways and distinct hazards',()=>{
 assert.equal(holes.length,18);
 for(const nine of [holes.slice(0,9),holes.slice(9)])assert.equal(nine.reduce((p,h)=>p+h.par,0),36);
 assert.equal(new Set(holes.map(h=>h.name)).size,18);
 assert.deepEqual([3,4,5].map(par=>holes.filter(h=>h.par===par).length),[4,10,4]);
 for(const [index,h] of holes.entries()){
  assert.equal(h.number,index+1);
  assert.equal(lie(h,0,0),'tee');
  assert.equal(lie(h,h.pin.x,h.pin.z),'green');
  assert.equal(height(h,h.pin.x,h.pin.z),h.pin.y);
  assert.equal(height(h,0,0),h.tee.y);
  assert.equal(lie(h,h.bounds.minX-5,h.pin.z),'out');
  assert.ok(h.path.every(p=>nearest(h,p.x,p.z)<1e-6));
  assert.ok(width(h,h.pin.x,h.pin.z)>0);
  assert.ok(h.bunkers.length>=2&&h.trees.length>25);
  for(const b of h.bunkers)assert.equal(lie(h,b.x,b.z),'bunker');
  for(const w of h.water)assert.equal(height(h,w.x,w.z),w.y);
  const tilt=slope(h,h.pin.x,h.pin.z);
  assert.ok(Math.hypot(tilt.x,tilt.z)<.03);
 }
});

test('Rowan Vale · faster swings carry further, curve reverses, crosswind affects the flight and wedges land softer',()=>{
 const h={...holes[0],trees:[],wind:{x:0,z:0}};
 const drive=options=>shot(h,h.tee,{club:0,...options});
 const straight=drive({}),left=drive({shape:-1}),right=drive({shape:1});
 assert.ok(straight.carry>205&&straight.carry<240);
 assert.ok(straight.distance>straight.carry+12);
 assert.ok(straight.samples.some(p=>p.phase==='bounce')&&straight.samples.at(-1).phase==='roll');
 assert.ok(left.end.x<straight.end.x-10&&right.end.x>straight.end.x+10);
 const wind=shot({...h,wind:{x:4,z:0}},h.tee,{club:0});
 assert.ok(wind.end.x>straight.end.x+5);
 const carries=[.12,.4,.7,1,1.07].map(power=>drive({power}).carry);
 assert.ok(carries.every((v,i)=>!i||v>carries[i-1]));
 const wedge=drive({club:11});
 assert.ok(wedge.carry<80&&wedge.distance-wedge.carry<7);
 assert.deepEqual(straight,drive({}));
});

test('Rowan Vale · exact turf contact, progressively smaller skips, then a slowing roll',()=>{
 const h={...holes[0],trees:[],wind:{x:0,z:0},bunkers:[],halfWidth:40};
 const drive=shot(h,h.tee,{club:0});
 checkResult(h,drive);
 const b=drive.samples.filter(p=>p.phase==='bounce');
 assert.ok(b.length>=3&&b.length<7);
 assert.ok(Math.abs(b[0].t*120-Math.round(b[0].t*120))>1e-3);
 assert.equal(distance(h.tee,b[0]),drive.carry);
 let priorHeight=Infinity,priorLength=Infinity;
 for(let i=1;i<b.length;i++){
  const arc=drive.samples.filter(s=>s.t>b[i-1].t&&s.t<b[i].t);
  const apex=Math.max(...arc.map(p=>p.y-height(h,p.x,p.z)-R));
  const length=distance(b[i-1],b[i]);
  assert.ok(apex>.005&&apex<priorHeight&&length<priorLength);
  priorHeight=apex;priorLength=length;
 }
 const roll=drive.samples.filter(p=>p.phase==='roll');
 const speed=i=>distance(roll[i],roll[i+1])/(roll[i+1].t-roll[i].t);
 assert.ok(speed(0)>speed(Math.floor(roll.length/2))&&speed(roll.length-2)<.1);
 const rough={...h,halfWidth:-1};
 const sand={...h,bunkers:[{x:b[0].x,z:b[0].z,rx:25,rz:25}]};
 const run=course=>{const s=shot(course,h.tee,{club:0});return s.distance-s.carry;};
 assert.ok(run(h)>run(rough)&&run(rough)>run(sand)&&run(sand)<2);
});

test('Rowan Vale · equally struck putts run farther down a slope and break towards the low side',()=>{
 const h=holes[0];
 const towards=(offset,aim)=>shot(h,{x:h.pin.x,z:h.pin.z+offset},{club:12,power:.4,aim});
 const down=towards(7,0),up=towards(-7,Math.PI);
 assert.ok(down.distance>up.distance+.3&&down.duration>up.duration);
 assert.ok(down.end.x<h.pin.x&&up.end.x>h.pin.x);
});

test('Rowan Vale · a wet shot drops on the bank, out of bounds replays, trees deflect and sand costs distance',()=>{
 const h=holes[0],ford=holes[2];
 const wet=shot(ford,ford.tee,{club:9,power:.95});
 checkResult(ford,wet);assert.equal(wet.hazard,'water');
 assert.ok(wet.next.z>wet.end.z&&wet.next.z<0);
 const ob=shot(h,h.tee,{club:0,aim:Math.PI/2});
 checkResult(h,ob);assert.equal(ob.hazard,'out');assert.equal(distance(ob.next,h.tee),0);
 const tree=shot({...h,trees:[{x:0,z:-28,r:4,h:10}]},h.tee,{club:0});
 assert.ok(tree.hitTree&&tree.distance<80);
 const trap=h.bunkers[0],config={club:6,aim:0};
 const sand=shot(h,trap,config),grass=shot({...h,bunkers:[]},trap,config);
 assert.ok(sand.carry<grass.carry*.8);
});

test('Rowan Vale · putts read the slope, pace matters and short tap-ins are possible on every green',()=>{
 for(const h of holes){
  for(const offset of [.08,.32,.7]){
   const p={x:h.pin.x+offset,z:h.pin.z};
   const cfg=plan(h,p);
   assert.equal(clubs[cfg.club].short,'P');
   const made=shot(h,p,cfg);
   assert.ok(made.holed);assert.equal(distance(made.end,h.pin),0);
   assert.equal(made.carry,0);
   assert.ok(!shot(h,p,{...cfg,power:.65}).holed);
  }
 }
 const h=holes[1],p={x:h.pin.x,z:h.pin.z+6},cfg=plan(h,p);
 const miss=shot(h,p,cfg);
 assert.ok(Math.abs(miss.next.x-p.x)>.12);
 assert.ok(!miss.holed);
});

test('Rowan Vale · complete all 18 using the caddie and again with varying speed, aim and spin',()=>{
 const random=seeded(610);
 for(const err of [0,.5,1]){
  let strokes=0;
  for(const h of holes){
   let p=h.tee,complete=false;
   for(let i=0;i<14;i++){
    const cfg=plan(h,p);
    assert.ok(clubs[cfg.club]&&Number.isFinite(cfg.aim+cfg.power)&&cfg.power>0&&cfg.power<=1.07);
    const s=shot(h,p,{...cfg,power:cfg.power*(1+err*(random()-.5)*.2),
      aim:cfg.aim+err*(random()-.5)*.12,shape:err*(random()-.5)*.65});
    checkResult(h,s);
    strokes+=1+s.penalty;
    if(s.holed){complete=true;break;}
    p=s.next;
   }
   assert.ok(complete,h.name+' could not be finished');
  }
  assert.ok(strokes>54&&strokes<125);
 }
});
