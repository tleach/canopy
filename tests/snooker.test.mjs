import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFrame,validFrame,shoot,step,predict,legalTarget,placeCue,W,L,R,BAULK,D,pockets
} from '../dist/snooker-engine.js';

function finish(state){
  step(state,30);
  assert.ok(!state.rolling);
  assert.ok(validFrame(state));
  return state.lastShot;
}

// Arrange a short, straight shot into the left centre pocket. No scoring
// shortcuts: the balls have to collide and drop through the actual mouth.
function pot(state,id,extra){
  Object.assign(state.balls[0],{x:-.64,z:0});
  Object.assign(state.balls[id],{x:-.76,z:0,alive:true});
  if(extra)Object.assign(state.balls[extra],{x:.79,z:0,vx:1,alive:true});
  assert.equal(predict(state,-1,0).ball.id,id);
  assert.equal(shoot(state,-1,0,.68),true);
  const shot=finish(state);
  assert.equal(shot.first,id);
  assert.ok(shot.potted.includes(id));
  return shot;
}

test('standard baulk spots and six pockets, legal placement in the D only',()=>{
  const s=createFrame();
  assert.ok(validFrame(s));
  assert.equal(pockets.length,6);
  assert.equal(s.balls.length,13);
  assert.equal(s.balls[1].x,D);
  assert.equal(s.balls[2].x,-D);
  assert.equal(s.balls[3].z,BAULK);
  assert.equal(s.balls[4].z,0);
  assert.equal(s.balls[5].z,-L/4);
  assert.ok(!placeCue(s,0,BAULK));
  assert.ok(!placeCue(s,.1,BAULK-.03));
  assert.ok(!placeCue(s,0,BAULK+D+.001));
  assert.ok(!placeCue(s,NaN,BAULK));
  assert.ok(placeCue(s,0,BAULK+D));
  assert.ok(!shoot(s,0,0,3));
  assert.ok(!shoot(s,0,-1,0));
  assert.ok(shoot(s,1,0,1));
  assert.ok(!shoot(s,1,0,2));
  assert.ok(!placeCue(s,.1,BAULK+.1));
  assert.ok(!validFrame({...s,shot:null}));
  assert.ok(!validFrame({...s,scores:[0,Infinity]}));
});

test('ghost contact prediction matches a variety of full-power cuts, including a graze',()=>{
  for(const reds of [6,15])for(const dx of [-.155,-.15,-.08,-.06,-.045,.04]){
    const s=createFrame(reds,2);
    const ghost=predict(s,dx,-2.21);
    if(ghost.ball)assert.ok(Math.abs(Math.hypot(ghost.x-ghost.ball.x,ghost.z-ghost.ball.z)-R*2)<1e-10);
    shoot(s,dx,-2.21,5.5);
    const shot=finish(s);
    if(ghost.ball)assert.equal(shot.first,ghost.ball.id);
    for(const a of s.balls){
      if(!a.alive)continue;
      assert.ok(Math.abs(a.x)<=W/2-R+1e-8&&Math.abs(a.z)<=L/2-R+1e-8);
      for(const b of s.balls){
        if(b!==a&&b.alive)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>R*2-.00001);
      }
    }
  }
});

test('same outcome from a saved moving frame at different render frame rates',()=>{
  const s=createFrame(15,2);
  shoot(s,-.08,-2.21,4.35);
  step(s,.62);
  assert.ok(s.rolling);
  const copy=JSON.parse(JSON.stringify(s));
  assert.ok(validFrame(copy));
  for(let n=0;s.rolling&&n<1200;n++)step(s,1/60);
  for(let n=0;copy.rolling&&n<1200;n++)step(copy,1/24);
  assert.ok(!copy.rolling&&!s.rolling);
  assert.deepEqual(copy,s);
});

test('cushion rebound, loss of speed and handover after no contact',()=>{
  const s=createFrame(6,2);
  const white=s.balls[0];
  Object.assign(white,{x:W/2-.05,z:.6});
  assert.equal(predict(s,1,0).x,W/2-R);
  shoot(s,1,0,.7);
  step(s,.08);
  assert.ok(white.vx<0&&white.vx>-.7);
  const shot=finish(s);
  assert.equal(shot.penalty,4);
  assert.equal(s.player,1);
  assert.deepEqual(s.scores,[0,4]);
  assert.ok(!s.inHand);
});

test('a scratch through each pocket awards a foul, restores white and grants ball in hand',()=>{
  for(const {x,z} of pockets){
    const s=createFrame(6,2);
    const dx=Math.sign(x),dz=Math.sign(z);
    Object.assign(s.balls[0],{x:x-dx*.12,z:z-dz*.12});
    shoot(s,dx,dz,1);
    const shot=finish(s);
    assert.deepEqual(shot.potted,[0]);
    assert.equal(shot.penalty,4);
    assert.equal(s.player,1);
    assert.ok(s.inHand&&s.balls[0].alive);
    assert.ok(placeCue(s,0,BAULK+.14));
  }
});

for(const reds of [6,15]){
  test('complete '+reds+'-red clearance scores the maximum break and finishes on black',()=>{
    const s=createFrame(reds,2);
    for(let i=7;i<s.balls.length;i++){
      assert.ok(legalTarget(s,s.balls[i]));
      assert.equal(pot(s,i).points,1);
      assert.equal(s.target,'colour');
      assert.ok(legalTarget(s,s.balls[6]));
      assert.ok(!legalTarget(s,s.balls[i]));
      assert.equal(pot(s,6).points,7);
      assert.equal(s.balls[6].alive,true);
    }
    for(let i=1;i<=6;i++){
      assert.equal(s.target,s.balls[i].colour);
      assert.ok(legalTarget(s,s.balls[i]));
      assert.equal(pot(s,i).points,i+1);
      assert.ok(!s.balls[i].alive);
    }
    assert.ok(s.over);
    assert.deepEqual(s.scores,[reds===6?75:147,0]);
    assert.equal(s.breakScore,s.scores[0]);
    assert.equal(s.bestBreak,s.scores[0]);
    assert.ok(!shoot(s,1,0,1));
  });
}

test('multiple reds count, fouls use the highest value and colours return in spot order',()=>{
  const s=createFrame(6,2);
  assert.equal(pot(s,7,8).points,2);
  const foul=pot(s,4,6);
  assert.equal(foul.penalty,7);
  assert.equal(foul.points,0);
  assert.equal(s.balls[6].alive,true);
  assert.equal(s.balls[4].alive,true);
  assert.equal(s.player,1);
  assert.equal(s.target,'red');
  assert.equal(s.bestBreak,2);
  assert.equal(s.breakScore,0);
  assert.deepEqual(s.scores,[2,7]);
  const wrong=pot(s,5,9);
  assert.equal(wrong.penalty,6);
  assert.equal(s.balls[9].alive,false);
  assert.deepEqual(s.scores,[8,7]);
});

test('a covered colour spot sends the ball to the highest available spot',()=>{
  const s=createFrame();
  pot(s,7);
  const blackZ=s.balls[6].z,pinkZ=s.balls[5].z;
  Object.assign(s.balls[8],{x:0,z:blackZ});
  Object.assign(s.balls[5],{x:.55,z:-.55});
  pot(s,6);
  assert.equal(s.balls[6].z,pinkZ);
  assert.equal(s.balls[6].x,0);
});

test('a legal safety ends the break and a solo foul is tracked separately',()=>{
  const s=createFrame(6,2);
  pot(s,7);
  Object.assign(s.balls[0],{x:-.64,z:0});
  Object.assign(s.balls[6],{x:-.76,z:0});
  shoot(s,-1,0,.227);
  const shot=finish(s);
  assert.equal(shot.first,6);
  assert.equal(shot.penalty,0);
  assert.equal(s.player,1);
  assert.equal(s.target,'red');
  assert.equal(s.breakScore,0);
  const solo=createFrame();
  pot(solo,6);
  assert.equal(solo.player,0);
  assert.deepEqual(solo.scores,[0,7]);
});

test('a tied finish respots black for a decider, with seven-point fouls',()=>{
  const s=createFrame(6,2);
  s.balls.forEach(b=>b.alive=b.colour==='white'||b.colour==='black');
  s.target='black';
  s.scores=[20,27];
  pot(s,6);
  assert.equal(s.player,1);
  assert.ok(!s.over&&s.inHand&&s.balls[6].alive);
  shoot(s,1,0,.3);
  assert.equal(finish(s).penalty,7);
  assert.ok(s.over);
  assert.deepEqual(s.scores,[34,27]);
});
