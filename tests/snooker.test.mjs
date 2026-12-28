import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFrame,validFrame,shoot,step,predict,guides,legalTarget,placeCue,cueSpeed,W,L,R,BAULK,D,pockets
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

test('club pullback preserves gentle shots and accelerates smoothly to a 7.2 m/s centre strike',()=>{
  const original=k=>.055+(5.5-.055)*(.4*k+.6*k**1.8);
  for(let p=1;p<=60;p++)assert.equal(cueSpeed(p),original(p/100));
  for(let p=1;p<100;p++)assert.ok(cueSpeed(p)<cueSpeed(p+1));
  assert.ok(Math.abs(cueSpeed(60.01)+cueSpeed(59.99)-2*cueSpeed(60))<1e-6);
  assert.ok(cueSpeed(90)>5.5);
  assert.ok(cueSpeed(100)-cueSpeed(90)>cueSpeed(90)-cueSpeed(80));
  assert.equal(cueSpeed(100),7.2);
  assert.equal(cueSpeed(110),7.2);
  assert.ok(cueSpeed(100,{x:1,y:0})<cueSpeed(100));
  const s=createFrame();
  shoot(s,0,-1,100);
  assert.equal(s.balls[0].vz,-7.2);
  assert.ok(validFrame(s));
});

test('ghost contact prediction matches a variety of full-power cuts, including a graze',()=>{
  for(const reds of [6,15])for(const dx of [-.155,-.15,-.08,-.06,-.045,.04]){
    const s=createFrame(reds,2);
    const ghost=predict(s,dx,-2.21);
    if(ghost.ball)assert.ok(Math.abs(Math.hypot(ghost.x-ghost.ball.x,ghost.z-ghost.ball.z)-R*2)<1e-10);
    shoot(s,dx,-2.21,cueSpeed(100));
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

function practice(){
  const s=createFrame();
  for(const ball of s.balls)ball.alive=ball.id===0||ball.id===7;
  Object.assign(s.balls[0],{x:0,z:.6});
  Object.assign(s.balls[7],{x:0,z:.25});
  return s;
}

test('white follows, draws or stuns after impact according to spin remaining at contact',()=>{
  for(const y of [-1,-.25,0,1]){
    const s=practice(),spin={x:0,y},before=structuredClone(s);
    const guide=guides(s,0,-1,2.4,spin);
    assert.deepEqual(s,before,'preview must leave the table untouched');
    assert.ok(guide.reachable);
    assert.equal(guide.stop,null);
    assert.equal(guide.ball,s.balls[7]);
    assert.deepEqual(guide.cuePath[0],{x:guide.x,z:guide.z});
    assert.deepEqual(guide.objectPath[0],{x:0,z:.25});
    assert.ok(guide.objectPath.at(-1).z<-.1);
    shoot(s,0,-1,2.4,spin);
    step(s,.95);
    assert.equal(s.shot.first,7);
    for(const z of [s.balls[0].z,guide.cuePath.at(-1).z]){
      if(y===-1)assert.ok(z>guide.z+.25,'draws back');
      if(y===-.25)assert.ok(Math.abs(z-guide.z)<.002,'stuns the white');
      if(y===0)assert.ok(z<guide.z&&z>guide.z-.12,'starts rolling over the cloth');
      if(y===1)assert.ok(z<guide.z-.25,'follows the red');
    }
    finish(s);
  }
});

test('sidespin decays, reverses direction off a rail and throws a struck ball',()=>{
  for(const x of [-1,0,1]){
    const s=practice(),spin={x,y:0};
    const white=s.balls[0];
    Object.assign(white,{x:.58,z:.6});
    const guide=guides(s,1,0,1.8,spin);
    assert.ok(!guide.ball&&guide.reachable);
    assert.equal(guide.objectPath.length,0);
    assert.equal(guide.cuePath[0].x,W/2-R);
    const sounds=[];
    shoot(s,1,0,1.8,spin);
    const initial=Math.abs(s.shot.spin.side);
    step(s,.1);
    if(x)assert.ok((white.z-.6)*x<0,'initial deflection opposite the offset tip');
    else assert.equal(white.z,.6);
    if(x)assert.ok(Math.abs(s.shot.spin.side)<initial);
    step(s,.3,(type,speed)=>sounds.push({type,speed}));
    assert.ok(white.vx<0);
    assert.equal(sounds.length,1);
    assert.equal(sounds[0].type,'rail');
    assert.ok(sounds[0].speed>.08);
    for(const z of [white.z,guide.cuePath.at(-1).z]){
      if(x)assert.ok((z-.6)*x>.06);
      else assert.equal(z,.6);
    }
    assert.deepEqual(finish(s).cushions,[0]);
    const front=practice();
    const cut=guides(front,0,-1,2.5,spin);
    shoot(front,0,-1,2.5,spin);
    step(front,.3);
    // Measure throw relative to the actual normal at contact. Squirt has
    // shifted the impact point even though the cue is aligned centre-on.
    for(const pos of [front.balls[7],cut.objectPath.at(-1)]){
      const offset=pos.x*(cut.z-.25)-(pos.z-.25)*cut.x;
      if(x)assert.ok(offset*x<0,'opposite throw on red');
      else assert.equal(offset,0);
    }
  }
});

test('guide ends at a weak shot’s actual stop and clips at the next ball or pocket',()=>{
  const s=practice();
  const weak=guides(s,0,-1,.25);
  assert.ok(!weak.reachable&&weak.stop);
  assert.deepEqual(weak.cuePath,[]);
  assert.deepEqual(weak.objectPath,[]);
  assert.ok(weak.stop.z>weak.z);
  const stopped=structuredClone(s);
  shoot(stopped,0,-1,.25);finish(stopped);
  assert.deepEqual(weak.stop,{x:stopped.balls[0].x,z:stopped.balls[0].z});
  Object.assign(s.balls[8],{alive:true,x:0,z:0});
  assert.ok(Math.abs(guides(s,0,-1,3).objectPath.at(-1).z-2*R)<1e-8);
  Object.assign(s.balls[0],{x:.64,z:0});
  Object.assign(s.balls[7],{x:.76,z:0});
  const pocket=guides(s,1,0,.68);
  assert.ok(pocket.objectPath.at(-1).x<W/2);
  const sounds=[];
  shoot(s,1,0,.68);
  step(s,30,(type,speed)=>{assert.ok(speed>.08);sounds.push(type);});
  assert.deepEqual(sounds,['ball','pocket']);
  assert.deepEqual(s.lastShot.cushions,[]);
  assert.deepEqual(s.lastShot.potted,[7]);
});

test('rolling saves retain angular velocity, support older shots and reject broken spin',()=>{
  const s=practice();
  assert.ok(!shoot(s,0,-1,3,{x:NaN,y:0}));
  assert.ok(shoot(s,0,-1,3,{x:.6,y:-.8}));
  step(s,.06);
  const copy=JSON.parse(JSON.stringify(s)),old=structuredClone(copy),invalid=structuredClone(copy);
  assert.ok(validFrame(copy));
  invalid.shot.spin.z=Infinity;
  assert.ok(!validFrame(invalid));
  invalid.shot.spin.z=0;
  invalid.shot.cushions=[999];
  assert.ok(!validFrame(invalid));
  delete old.shot.spin;delete old.shot.cushions;
  assert.ok(validFrame(old));
  finish(old);
  for(let n=0;s.rolling&&n<1200;n++)step(s,1/60);
  finish(copy);
  assert.deepEqual(s,copy);
  assert.ok(validFrame(s));
});

test('running side off a glancing cushion can add speed without invalidating the save',()=>{
  const s=practice();
  Object.assign(s.balls[0],{x:W/2-R-.001,z:.6});
  shoot(s,.25,.968,cueSpeed(100),{x:1,y:0});
  step(s,.01);
  const {vx,vz}=s.balls[0];
  assert.ok(Math.hypot(vx,vz)>cueSpeed(100));
  assert.ok(validFrame(s));
  assert.deepEqual(s.shot.cushions,[0]);
  finish(s);
});

test('pocket shelf, two-jaw rattle and rolling drop use the same physical opening',()=>{
  function side(z,v){
    const s=practice();
    s.balls[7].alive=false;
    Object.assign(s.balls[0],{x:W/2-(z ? .14 : .04),z});
    const preview=guides(s,1,0,v);
    shoot(s,1,0,v);
    return {s,preview};
  }
  const slow=side(0,.1);
  finish(slow.s);
  const lip=slow.s.balls[0];
  assert.ok(lip.x>W/2-R&&lip.x<slow.preview.x);
  assert.equal(lip.x,slow.preview.stop.x);
  assert.ok(!slow.s.inHand);
  const glance=side(.034,1.3);
  const events=[];
  step(glance.s,.35,kind=>events.push(kind));
  assert.deepEqual(events,['rail','pocket']);
  assert.deepEqual(finish(glance.s).potted,[0]);
  const rattle=side(.038,1.3);
  const sounds=[];
  step(rattle.s,.35,(kind)=>sounds.push(kind));
  assert.deepEqual(sounds,['rail','rail']);
  assert.ok(rattle.s.balls[0].vx<0);
  assert.deepEqual(finish(rattle.s).potted,[]);
  const drop=side(0,1.2);
  step(drop.s,.06);
  assert.ok(drop.s.rolling&&!drop.s.balls[0].alive&&validFrame(drop.s));
  assert.equal(drop.s.shot.drops[0].x,drop.preview.x);
  const copy=JSON.parse(JSON.stringify(drop.s));
  assert.deepEqual(finish(drop.s).potted,[0]);
  finish(copy);
  assert.deepEqual(copy,drop.s);
  assert.ok(drop.s.balls[0].alive&&drop.s.inHand);
});

test('first contact is chosen by arrival time regardless of which red has the lower ID',()=>{
  const results=[];
  for(const id of [7,8]){
    const s=practice();
    Object.assign(s.balls[id],{alive:true,x:.048,z:.4});
    Object.assign(s.balls[15-id],{alive:true,x:-.048,z:.398});
    const g=guides(s,0,-1,5.5);
    assert.equal(g.ball.id,id);
    shoot(s,0,-1,5.5);
    step(s,.07);
    assert.equal(s.shot.first,id);
    results.push({...s.balls[0]});
  }
  assert.deepEqual(results[0],results[1]);
});

test('all balls retain rotation after a cut and the solver adds no energy through a break',()=>{
  const s=createFrame(15);
  shoot(s,-.08,-2.21,5.4,{x:.18,y:.4});
  let previous=Infinity,objectSpin=false,checks=0;
  while(s.rolling&&checks++<3000){
    const energy=s.balls.reduce((sum,b)=>{
      const q=b.id?s.shot.spins[b.id]:s.shot.spin;
      if(b.id&&Math.hypot(q.x,q.z)>.03)objectSpin=true;
      return sum+b.vx**2+b.vz**2+.4*(q.x**2+q.z**2+q.side**2);
    },0);
    assert.ok(energy<=previous+1e-8,'energy increased by '+(energy-previous));
    previous=energy;
    step(s,1/240);
  }
  assert.ok(objectSpin&&validFrame(s)&&!s.rolling);
});
