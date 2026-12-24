import test from 'node:test';
import assert from 'node:assert/strict';
import {drills,drillFrame,passed} from '../dist/snooker-drills.js';
import {R,cueSpeed,shoot,step,validFrame} from '../dist/snooker-engine.js';

// Aim corrections use units of 0.00075 radians from a full hit on the nearest
// red. Draw distance and cue contact together determine the launch speed.
function play(index,power,correction,spin=0){
  const frame=drillFrame(index),cue=frame.balls[0],red=frame.balls[7];
  const aim=Math.atan2(red.x-cue.x,cue.z-red.z)+correction*.00075;
  const contact={x:0,y:spin};
  assert.ok(shoot(frame,Math.sin(aim),-Math.cos(aim),cueSpeed(power,contact),contact));
  assert.equal(passed(index,frame),false);
  step(frame,30);
  assert.ok(validFrame(frame)&&!frame.rolling);
  return frame;
}

test('Snooker drills · all setups are playable, repeatable and fixed in place',()=>{
  assert.equal(new Set(drills.map(d=>d.title)).size,drills.length);
  for(const [index,drill] of drills.entries()){
    const frame=drillFrame(index);
    assert.ok(validFrame(frame)&&!frame.inHand);
    assert.equal(frame.message,drill.goal);
    assert.equal(passed(index,frame),false);
    for(const a of frame.balls)for(const b of frame.balls){
      if(a.id<b.id&&a.alive&&b.alive)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>2*R);
    }
    const miss=play(index,1,0);
    assert.equal(passed(index,miss),false);
    assert.deepEqual(drillFrame(index),frame);
  }
});

test('Snooker drills · every challenge has a winning shot with some leeway on aim and power',()=>{
  const examples=[[30,0],[40,-61],[35,51],[40,0,.8],[56,0,-.8],[60,10]];
  assert.equal(examples.length,drills.length);
  for(const [index,[power,fine,spin]] of examples.entries()){
    for(let dp=-2;dp<=2;dp++)for(let df=-2;df<=2;df++){
      const frame=play(index,power+dp,fine+df,spin);
      assert.equal(passed(index,JSON.parse(JSON.stringify(frame))),true,drills[index].title);
    }
  }
});

test('Snooker drills · scratch, wrong pocket, wrong red, poor position and direct pots miss their goals',()=>{
  const scratch=play(0,90,0,1);
  assert.deepEqual(scratch.lastShot.potted,[7,0]);
  assert.equal(passed(0,scratch),false);
  const middle=play(0,25,0);
  assert.ok(passed(0,middle));
  assert.equal(passed(1,middle),false);
  assert.equal(passed(2,middle),false);
  for(const i of [3,4]){
    const centre=play(i,45,0);
    assert.equal(centre.lastShot.points,1);
    assert.equal(passed(i,centre),false);
  }
  const corner=play(1,40,-61);
  assert.ok(corner.lastShot.cushions.includes(0));
  assert.equal(passed(5,corner),false,'a rebound by the white is not a double');
});
