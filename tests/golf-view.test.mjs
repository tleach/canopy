import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/three.module.min.js';
import {holes,height} from '../dist/golf-course.js';
import {R,plan,shot} from '../dist/golf-engine.js';
import {ballPlacement,cameraPose,sampleAt} from '../dist/golf-view.js';

test('Pinewater centres the ball and chosen bearing through all 18 tees and greens',()=>{
 const camera=new T.PerspectiveCamera(54,1,.04,1700);
 for(const h of holes)for(const putt of [false,true])for(const aspect of [320/700,390/844,1,1.3,844/390]){
  camera.aspect=aspect;
  const start=putt?{x:h.pin.x-2,z:h.pin.z+3}:h.tee;
  for(const offset of [-1.4,-.52,0,.62,1.45]){
   const aim=plan(h,start).aim+offset;
   for(const travel of [0,.5,1.1,2.4,6,14]){
    const x=start.x+travel*Math.sin(aim),z=start.z-travel*Math.cos(aim);
    const p={x,y:height(h,x,z)+R,z};
    cameraPose(camera,h,start,p,aim,putt,travel*.23,travel);
    const ball=new T.Vector3(x,p.y,z).project(camera);
    assert.ok(Math.abs(ball.x)<1e-7);
    assert.ok(Math.abs(ball.y)<.95&&ball.z>0&&ball.z<1);
    const forward=camera.getWorldDirection(new T.Vector3());
    assert.ok(Math.abs(forward.x*Math.cos(aim)+forward.z*Math.sin(aim))<1e-7);
   }
  }
 }
});

test('The visible ball stays on the rendered surface, even on a steep slope at distance',()=>{
 const surface=(x,z)=>.4*x-.17*z+.12;
 for(const h of holes){
  const {x,z}=h.tee;
  for(const d of [1,6,17,85])for(const lift of [0,.5,4]){
   const y=height(h,x,z)+R+lift;
   const q=ballPlacement(h,surface,{x,y,z},d);
   assert.ok(q.radius>=R);
   assert.ok(Math.abs(q.y-surface(x,z)-q.radius*Math.hypot(1,.4,.17)-lift)<1e-7);
  }
  const play=shot(h,h.tee,plan(h,h.tee));
  for(const s of play.samples.filter(p=>p.phase==='bounce')){
   const p=sampleAt(play.samples,s.t);
   assert.ok(ballPlacement(h,height.bind(null,h),p,12).lift<.001);
  }
 }
 const still={x:1,y:2,z:3,t:0};
 assert.deepEqual(sampleAt([still],0),{x:1,y:2,z:3});
});
