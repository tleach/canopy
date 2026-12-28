import test from 'node:test';
import assert from 'node:assert/strict';
import {W,L,R,rails,holes,pockets,nearestPocket,tableHit} from '../dist/snooker-table.js';

const half=W/2,end=L/2;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' ≈ '+b);
function bounce(x,z,dx,dz){
 const hit=tableHit(x,z,dx,dz);
 assert.ok(hit&&!hit.pocket);
 const {nx,nz,distance}=hit;
 close(Math.hypot(nx,nz),1);
 const v=dx*nx+dz*nz;
 assert.ok(v>0);
 return [x+dx*distance,z+dz*distance,dx-2*v*nx,dz-2*v*nz];
}

test('Snooker table · every rendered rail and rounded jaw agrees with swept-centre contact',()=>{
 assert.equal(rails.length,6);
 for(const points of rails){
  // Sample visible portions of each jaw on the playing side of the drop.
  for(const i of [8,10,15,17]){
   const a=points[i-1],p=points[i],b=points[i+1];
   const length=Math.hypot(b.x-a.x,b.z-a.z);
   const nx=(a.z-b.z)/length,nz=(b.x-a.x)/length;
   const x=p.x-(R+.03)*nx,z=p.z-(R+.03)*nz;
   const contact=tableHit(x,z,nx,nz,.031);
   assert.ok(contact&&!contact.pocket);
   close(contact.distance,.03);close(contact.nx,nx);close(contact.nz,nz);
   assert.equal(tableHit(x,z,nx,nz,.029),null);
  }
  const a=points[12],b=points[13],x=(a.x+b.x)/2,z=(a.z+b.z)/2;
  const nx=Math.sign(a.z-b.z),nz=Math.sign(b.x-a.x);
  const contact=tableHit(x-.2*nx,z-.2*nz,nx,nz);
  close(contact.distance,.2-R);close(contact.nx,nx);close(contact.nz,nz);
 }
});

test('Snooker table · centres reach the physical lip of each hole and can stop just short',()=>{
 assert.equal(holes.length,6);
 for(const {x,z} of pockets){
  const length=Math.hypot(x,z),dx=x/length,dz=z/length;
  const hit=tableHit(0,0,dx,dz);
  assert.ok(hit?.pocket);
  const cx=dx*hit.distance,cz=dz*hit.distance;
  const drop=nearestPocket(cx,cz);
  assert.equal(drop,nearestPocket(x,z));
  close(Math.hypot(cx-drop.x,cz-drop.z),drop.r);
  const sx=cx-.002*dx,sz=cz-.002*dz;
  assert.equal(tableHit(sx,sz,dx,dz,.0019),null,'no early capture');
  close(tableHit(sx,sz,dx,dz,.0021).distance,.002);
  assert.equal(tableHit(sx,sz,-dx,-dz,.1),null,'a hanging ball can be played away');
 }
});

test('Snooker table · the club cut is 92 mm at the corner fall and 90 mm between middle jaws',()=>{
 for(const {x,z} of pockets){
  close(2*nearestPocket(x,z).r,.092);
  const sx=Math.sign(x),sz=Math.sign(z);
  const jaws=rails.flatMap(r=>[r.slice(0,13),r.slice(-13)])
   .filter(edge=>edge.every(p=>Math.hypot(p.x-x,p.z-z)<.1));
  assert.equal(jaws.length,2);
  if(!z){
   for(const jaw of jaws)close(Math.min(...jaw.map(p=>Math.abs(p.z))),.045);
   continue;
  }
  // Measure the rendered arcs where the solver drops a ball on the bisector.
  const dx=sx*Math.SQRT1_2,dz=sz*Math.SQRT1_2;
  const hit=tableHit(x-.2*dx,z-.2*dz,dx,dz);
  assert.ok(hit.pocket);
  const depth=p=>(p.x-x)*dx+(p.z-z)*dz+.2-hit.distance;
  const across=p=>(p.x-x)*dz-(p.z-z)*dx;
  const cuts=jaws.map(jaw=>{
   const i=jaw.findIndex((p,i)=>i>0&&depth(p)*depth(jaw[i-1])<=0);
   assert.ok(i>0);
   const a=jaw[i-1],b=jaw[i],t=depth(a)/(depth(a)-depth(b));
   return across(a)+t*(across(b)-across(a));
  });
  assert.ok(Math.abs(Math.abs(cuts[0]-cuts[1])-.092)<.0002,'within 0.2 mm including mesh facets');
 }
});

test('Snooker table · clean entries extend on both sides of each pocket without removing the jaws',()=>{
 for(const {x,z} of pockets){
  const dx=z?Math.sign(x)*Math.SQRT1_2:Math.sign(x),dz=Math.sign(z)*Math.SQRT1_2;
  for(const sign of [-1,1]){
   const clean=off=>tableHit(x-.3*dx-sign*off*dz,z-.3*dz+sign*off*dx,dx,dz).pocket;
   assert.ok(clean(z ? .019 : .029));
   assert.ok(!clean(z ? .020 : .030));
  }
 }
});

test('Snooker table · near misses can rattle across the jaws or fall after a glance',()=>{
 for(const sx of [-1,1])for(const sz of [-1,1]){
  const rattle=bounce(sx*.5,sz*.038,sx,0);
  const second=tableHit(...rattle,.1);
  assert.ok(second&&!second.pocket&&second.nz*sz<0);
  const glance=bounce(sx*.5,sz*.035,sx,0);
  assert.ok(tableHit(...glance,.1)?.pocket);
  const n=Math.SQRT1_2;
  const corner=bounce(sx*(half-.16),sz*(end-.2),sx*n,sz*n);
  const other=tableHit(...corner,.07);
  assert.ok(other&&!other.pocket&&other.nz*sz>0);
 }
});

test('Snooker table · angle of entry matters and passing along a side rail cannot suck a ball in',()=>{
 for(const sign of [-1,1]){
  for(const [angle,drops] of [[45,true],[68,true],[70,false],[75,false]]){
   const t=angle*Math.PI/180,dx=sign*Math.cos(t),dz=Math.sin(t);
   const hit=tableHit(sign*half-.32*dx,-.32*dz,dx,dz);
   assert.equal(hit.pocket,drops);
  }
  assert.equal(tableHit(sign*(half-R),-.1,0,1,.2),null);
 }
});

test('Snooker table · sweeps have no seams or escapes and reflections do not re-hit at time zero',()=>{
 let seed=38127;
 const sample=()=>(seed=(1664525*seed+1013904223)>>>0)/4294967296;
 for(let i=0;i<2000;i++){
  const theta=sample()*2*Math.PI;
  let x=(sample()-.5)*(W-2*R),z=(sample()-.5)*(L-2*R);
  let dx=Math.sin(theta),dz=Math.cos(theta);
  for(let contact=0;contact<8;contact++){
   const h=tableHit(x,z,dx,dz);
   assert.ok(h&&h.distance>0);
   const before=h.distance-1e-7;
   assert.equal(tableHit(x,z,dx,dz,before),null);
   x+=h.distance*dx;z+=h.distance*dz;
   assert.ok(Math.abs(x)<half&&Math.abs(z)<end);
   if(h.pocket)break;
   const speed=h.nx*dx+h.nz*dz;
   assert.ok(speed>0);
   dx-=2*speed*h.nx;dz-=2*speed*h.nz;
   close(Math.hypot(dx,dz),1);
  }
 }
});
