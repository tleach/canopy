import test from 'node:test';
import assert from 'node:assert/strict';
import {createFrame,shoot,step,L,R} from '../dist/snooker-engine.js';

// Mathavan, Jackson & Parkin, Am. J. Phys. 77 (2009), pp. 790–793
// https://doi.org/10.1119/1.3157159
// and Sports Engineering (2014), §3, Tables 1 & 2
// https://doi.org/10.1007/s12283-014-0158-y
// SI units except angles (degrees). The two papers report the same five cuts.
const dt=1/240;
const speed=b=>Math.hypot(b.vx,b.vz);
const mean=values=>values.reduce((sum,v)=>sum+v,0)/values.length;
function near(actual,expected,tolerance,what){
  assert.ok(Math.abs(actual-expected)<=tolerance,
    what+' measured '+expected+', simulated '+actual+' (tolerance '+tolerance+')');
}

// Start just before impact, bypassing the human choice of cue speed and tip
// height. Matching the horizontal rolling velocity to the initial translation
// gives pure roll with zero side, the initial condition used in the papers.
function launch(v,z,rolling=true){
  const frame=createFrame();
  for(const ball of frame.balls)ball.alive=ball.id===0;
  const white=frame.balls[0];
  Object.assign(white,{x:0,z});
  assert.ok(shoot(frame,0,-1,v));
  if(rolling)Object.assign(frame.shot.spin,{x:0,z:-v,side:0});
  return frame;
}

test('Snooker measurements · rolling and sliding deceleration match high-speed video ranges',()=>{
  const roll=launch(.6,1);
  step(roll,2);
  near((.6-speed(roll.balls[0]))/2,.125,.00101,'rolling deceleration (m/s²)');
  step(roll,3);
  assert.equal(roll.rolling,false);
  // Stopping distance v²/(2a) using the measured range 0.124–0.126 m/s².
  near(1-roll.balls[0].z,1.44,.012,'roll distance (m)');
  const slide=launch(1.5,1,false);
  step(slide,.1);
  near((1.5-speed(slide.balls[0]))/.1,2.075,.32501,'sliding deceleration (m/s²)');
});

test('Snooker measurements · sidespin decay on snooker cloth',()=>{
  const frame=launch(.6,1);
  // 2014, Eq. 21 and accompanying text report 22 rad/s² for snooker balls.
  // Allow 1 rad/s² for the estimate, equivalent to 0.02625 m/s² at the rim.
  frame.shot.spin.side=40*R;
  step(frame,1);
  near(40-frame.shot.spin.side/R,22,1,'sidespin deceleration (rad/s²)');
  step(frame,1);
  near(frame.shot.spin.side,0,1e-8,'remaining sidespin at the rim (m/s)');
});

test('Snooker measurements · perpendicular rolling rebounds against the measured linear fit',t=>{
  // 2009, Fig. 9. The 31 nearly square, low-side impacts gave a linear
  // speed ratio of 0.818 over 0.28–3.5 m/s. These are sample speeds over
  // the measured interval, not transcribed data points from the scatterplot.
  const ratios=[];
  for(const incoming of [.28,.5,1,1.5,2,2.5,3,3.5]){
    // Sample just after the bounce to minimise the later loss from sliding.
    const frame=launch(incoming,-L/2+R+incoming*dt*.95);
    step(frame,dt);
    const white=frame.balls[0];
    assert.ok(white.vz>0&&Math.abs(white.vx)<1e-9);
    const ratio=white.vz/incoming;
    ratios.push(ratio);
    near(ratio,.818,.05,'rebound ratio at '+incoming+' m/s');
  }
  t.diagnostic('mean rebound ratio '+mean(ratios).toFixed(4)+' against the linear fit 0.818');
});

// The measured speeds are at the end of sliding, not immediately after
// impact. Detect the start of rolling separately for each ball using the
// acceleration of its centre, as in Fig. 13. Do not query solver internals.
function cut(v,angle){
  const frame=launch(v,.0001);
  const red=frame.balls[7],white=frame.balls[0],theta=angle*Math.PI/180;
  Object.assign(red,{alive:true,x:2*R*Math.sin(theta),z:-2*R*Math.cos(theta)});
  function sample(ball,prev){
    const acceleration=Math.hypot(ball.vx-prev.vx,ball.vz-prev.vz)/dt;
    if(Math.abs(acceleration-.125)>.002)return;
    return {speed:speed(ball),bearing:Math.atan2(ball.vx,-ball.vz)*180/Math.PI};
  }
  let cueExit,redExit;
  for(let i=0;i<120&&(!cueExit||!redExit);i++){
    const a={...white},b={...red};
    step(frame,dt);
    if(i===0)assert.equal(frame.shot.first,red.id);
    cueExit??=sample(white,a);
    redExit??=sample(red,b);
  }
  assert.ok(cueExit&&redExit,'both balls should reach pure roll in free space');
  return [cueExit.speed,redExit.speed,-cueExit.bearing,redExit.bearing];
}

test('Snooker measurements · speeds and exit angles of five filmed rolling cut shots',t=>{
  // Measured columns only. Initial sidespin could not be measured in the
  // experiment and was assumed zero in the authors’ comparison.
  // Input speed, cut, white speed, red speed, white angle, red angle.
  const cuts=[
    [1.539,33.83,.816,.836,35.96,33.83],
    [1.032,26.36,.520,.629,33.20,26.36],
    [1.364,40.52,.925,.700,30.50,40.51],
    [1.731,46.50,1.275,.787,27.97,46.50],
    [.942,18.05,.365,.581,29.86,18.05]
  ];
  // These are model acceptance thresholds, not measurement uncertainties.
  // Allow the substantial individual scatter (even the 2014 model misses
  // the first white speed by about 11%) but also constrain average errors.
  const metrics=['white speed (m/s)','red speed (m/s)','white angle (°)','red angle (°)'];
  const errors=metrics.map(()=>[]);
  for(const [v,angle,...observed] of cuts){
    const simulated=cut(v,angle);
    const limits=[.13*observed[0],.07*observed[1],4.5,2.7];
    simulated.forEach((value,i)=>{
      near(value,observed[i],limits[i],angle+'° cut, '+metrics[i]);
      errors[i].push(Math.abs(value-observed[i]));
    });
  }
  errors.forEach((values,i)=>{
    t.diagnostic(metrics[i]+' mean absolute error '+mean(values).toFixed(4));
    assert.ok(mean(values)<=(i<2 ? .04 : 2),metrics[i]+' errors too large');
  });
});
