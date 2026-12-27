// Distances in metres, time in seconds. See README for the data and assumptions.
import {W,L,R,BAULK,D,tableHit,holes} from './snooker-table.js';
export {W,L,R,BAULK,D,pockets} from './snooker-table.js';
const halfW=W/2,halfL=L/2,railZ=halfL-R;
const diameter=2*R,diameter2=diameter**2;
const baseStrike=5.5,maxStrike=7.2;
// A glancing cushion can convert spin to speed. Bound the total energy of a
// full strike, including the rotational term Iω² where I = 2/5 mR².
const maxSpeed=maxStrike*Math.sqrt(1+.4*1.65**2);
const maxSpin=maxSpeed/Math.sqrt(.4);
const colours=['yellow','green','brown','blue','pink','black'];
const value={white:0,red:1,yellow:2,green:3,brown:4,blue:5,pink:6,black:7};
const spots={
  yellow:[D,BAULK],green:[-D,BAULK],brown:[0,BAULK],
  blue:[0,0],pink:[0,-L/4],black:[0,-halfL+.324]
};
const defaultCue=[.135,BAULK+.13];

export function createFrame(reds=6,players=1){
  const balls=[];
  const add=(colour,x,z)=>balls.push({id:balls.length,colour,x,z,vx:0,vz:0,alive:true});
  add('white',...defaultCue);
  for(const name of colours)add(name,...spots[name]);
  const pitch=diameter+.000015;
  for(let row=0;balls.length<7+(reds===15?15:6);row++){
    for(let i=0;i<=row;i++){
      add('red',(i-row/2)*pitch,spots.pink[1]-diameter-.003-row*pitch*Math.sqrt(.75));
    }
  }
  return {
    reds:balls.length-7,players:players===2?2:1,balls,
    target:'red',scores:[0,0],player:0,breakScore:0,bestBreak:0,
    rolling:false,inHand:true,over:false,shot:null,lastShot:null,carry:0,
    message:'Break off on a red'
  };
}

function onTable(b){
 if(Math.abs(b.x)<=halfW+1e-8&&Math.abs(b.z)<=halfL+1e-8)return true;
 // At the extreme edge of a corner jaw the circular lip can be a fraction
 // of a millimetre beyond the cushion line. Retain the actual drop position.
 return Math.abs(b.x)<=halfW+.001&&Math.abs(b.z)<=halfL+.001&&
   holes.some(h=>Math.abs(Math.hypot(b.x-h.x,b.z-h.z)-h.r)<.001);
}

export function validFrame(state){
  if(!state||![6,15].includes(state.reds)||![1,2].includes(state.players)||
     ![0,1].includes(state.player)||state.player>=state.players||
     !['red','colour',...colours].includes(state.target)||
     !Array.isArray(state.balls)||state.balls.length!==state.reds+7||
     !Array.isArray(state.scores)||state.scores.length!==2||
     ![state.breakScore,state.bestBreak,...state.scores].every(n=>Number.isSafeInteger(n)&&n>=0)||
     ![state.over,state.inHand,state.rolling].every(b=>typeof b==='boolean')||
     !Number.isFinite(state.carry)||state.carry< -1e-8||state.carry>tick||
     typeof state.message!=='string'||(state.rolling&&(state.over||state.inHand)))return false;
  const idOk=i=>Number.isInteger(i)&&i>=0&&i<state.balls.length;
  if(state.rolling&&(!state.shot||!Array.isArray(state.shot.potted)||
     !state.shot.potted.every(idOk)||!(state.shot.first===null||idOk(state.shot.first))))return false;
  // Earlier saved shots have neither angular motion nor recorded rebounds.
  const spin=state.shot?.spin,rails=state.shot?.cushions;
  const angular=q=>q&&[q.x,q.z,q.side].every(n=>Number.isFinite(n)&&Math.abs(n)<=maxSpin);
  if(spin!==undefined&&!angular(spin))return false;
  const {spins,drops}=state.shot||{};
  if(spins!==undefined&&(!Array.isArray(spins)||spins.length!==state.balls.length||
     !spins.every((q,i)=>i===0?q===null:angular(q))))return false;
  if(drops!==undefined&&(!drops||typeof drops!=='object'||Array.isArray(drops)||
    !Object.entries(drops).every(([i,d])=>idOk(+i)&&d&&!state.balls[i]?.alive&&
      [d.x,d.z,d.dx,d.dz,d.speed,d.time].every(Number.isFinite)&&d.time>=0&&d.time<=dropTime)))return false;
  if(rails!==undefined&&(!Array.isArray(rails)||!rails.every(idOk)||new Set(rails).size!==rails.length))return false;
  return state.balls.every((b,i)=>b&&b.id===i&&typeof b.alive==='boolean'&&
    b.colour===(i===0?'white':colours[i-1]||'red')&&
    [b.x,b.z,b.vx,b.vz].every(Number.isFinite)&&onTable(b)&&
    Math.hypot(b.vx,b.vz)<=maxSpeed&&(state.rolling||(!b.vx&&!b.vz)));
}

export function legalTarget(state,ball){
  if(!ball?.alive||state.over||ball.colour==='white')return false;
  return state.target==='colour'?colours.includes(ball.colour):ball.colour===state.target;
}

function free(state,ball,x,z){
  return !state.balls.some(b=>b!==ball&&b.alive&&(b.x-x)**2+(b.z-z)**2<diameter2-1e-12);
}

function place(ball,x,z){
  Object.assign(ball,{x,z,vx:0,vz:0,alive:true});
  return true;
}

export function placeCue(state,x,z){
  if(!state.inHand||state.rolling||state.over||!Number.isFinite(x)||!Number.isFinite(z)||
     z<BAULK||x*x+(z-BAULK)**2>D*D+1e-12||!free(state,state.balls[0],x,z))return false;
  return place(state.balls[0],x,z);
}

function cueInHand(state){
  state.inHand=true;
  if(placeCue(state,...defaultCue))return;
  // A dense set of candidate positions covers even an unusually busy D.
  for(let i=0;i<=20;i++)for(let j=-20;j<=20;j++){
    if(placeCue(state,j*D/20,BAULK+i*D/20))return;
  }
}

function respot(state,ball){
  const [x,z]=spots[ball.colour];
  ball.alive=false;
  if(free(state,ball,x,z))return place(ball,x,z);
  for(let i=colours.length-1;i>=0;i--){
    const point=spots[colours[i]];
    if(free(state,ball,...point))return place(ball,...point);
  }
  // With every spot occupied, find the nearest free place along the
  // longitudinal line, searching towards the black cushion first.
  for(const step of [-.0005,.0005]){
    for(let pos=z+step;Math.abs(pos)<=railZ;pos+=step){
      if(free(state,ball,x,pos))return place(ball,x,pos);
    }
  }
}

// Retain the soft-shot curve through 60% pull. The quadratic term starts
// with zero slope there and adds 1.7 m/s at full pull, before spin losses.
export function cueSpeed(power,spin){
 const k=Math.min(1,Math.max(0,power/100));
 const firm=Math.max(0,(k-.6)/.4);
 const centre=.055+(baseStrike-.055)*(.4*k+.6*k**1.8)+(maxStrike-baseStrike)*firm**2;
 const offset2=.48**2*Math.min(1,(spin?.x||0)**2+(spin?.y||0)**2);
 return centre/(1+2.5*offset2/(1+.1406/.51));
}

// The butt must clear the cushion. Use the same inclination as the renderer.
export function cueSlope(cue,dx,dz,spin={x:0,y:0}){
 const behind=Math.min(dx?(halfW+Math.sign(dx)*cue.x)/Math.abs(dx):Infinity,
                       dz?(halfL+Math.sign(dz)*cue.z)/Math.abs(dz):Infinity);
 const depth=R*Math.sqrt(1-.48**2*Math.min(1,spin.x**2+spin.y**2));
 return Math.min(.35,Math.max(.049,(.051-R-spin.y*R*.48)/Math.max(.002,behind+.03-depth)));
}

// Geometric centre-line probe for target selection and the faint extension
// of an underpowered shot. The visible preview is simulated below.
export function predict(state,dx,dz){
 const cue=state.balls[0],length=Math.hypot(dx,dz);
 if(!length||!Number.isFinite(length))return {x:cue.x,z:cue.z,ball:null};
 dx/=length;dz/=length;
 let distance=tableHit(cue.x,cue.z,dx,dz)?.distance??0;
 let ball=null;
 for(const b of state.balls){
  if(!b.alive||b===cue)continue;
  const x=b.x-cue.x,z=b.z-cue.z;
  const ahead=dx*x+dz*z,side=dz*x-dx*z;
  if(ahead<=0||side*side>=diameter2)continue;
  const hit=Math.max(0,ahead-Math.sqrt(diameter2-side*side));
  if(hit<distance){distance=hit;ball=b;}
 }
 return {x:cue.x+dx*distance,z:cue.z+dz*distance,ball};
}

// Angular state q=(x,z,side)=R*(-ωz,ωx,ωy). Zero bottom slip means
// (q.x,q.z) == (vx,vz). All balls carry spin, including struck reds.
const rollingSpin=b=>({x:b.vx,z:b.vz,side:0});
const objectSpins=balls=>balls.map(b=>b.id?rollingSpin(b):null);
export function shoot(state,dx,dz,speed,spin={x:0,y:0}){
 const cue=state.balls[0],len=Math.hypot(dx,dz);
 if(state.over||state.rolling||!cue.alive||!len||!Number.isFinite(len)||
    !Number.isFinite(speed)||speed<=0||!Number.isFinite(spin?.x)||!Number.isFinite(spin?.y))return false;
 dx/=len;dz/=len;
 const norm=Math.max(1,Math.hypot(spin.x,spin.y)),x=spin.x/norm,y=spin.y/norm;
 const side=.48*x,high=.48*y,depth=Math.sqrt(1-side*side-high*high);
 const slope=cueSlope(cue,dx,dz,{x,y});
 // Shepard's lateral squirt approximation. A right-hand contact initially
 // sends the white left. Downward cue inclination adds a curving component
 // during the slide. Ball / effective shaft end mass ratio assumed to be 50.
 const squirt=2.5*side*Math.sqrt(1-side*side)/(51+2.5*side*side);
 const v=Math.min(speed,maxStrike)/Math.sqrt(1+squirt*squirt);
 cue.vx=(dx+squirt*dz)*v;cue.vz=(dz-squirt*dx)*v;
 // Angular impulse about the ball centre, I = 2/5 m R².
 const forward=2.5*v*(high-depth*slope),across=2.5*v*(side*slope-high*squirt);
 state.shot={first:null,potted:[],cushions:[],drops:{},spins:objectSpins(state.balls),
  spin:{x:dx*forward-dz*across,z:dz*forward+dx*across,side:2.5*v*(side-depth*squirt)}};
 state.rolling=true;state.inHand=false;state.carry=0;state.message='';
 return true;
}

function resolve(state){
  const {balls,shot,target,player}=state;
  const first=balls[shot.first],pots=shot.potted.map(id=>balls[id]);
  const scratch=pots.includes(balls[0]);
  const redsLeft=balls.some(b=>b.alive&&b.colour==='red');
  const clearing=colours.includes(target);
  // In casual play the first colour touched serves as the nomination.
  const on=target==='colour'?first?.colour:target;
  const wrongFirst=!first||(target==='colour'?!colours.includes(first.colour):first.colour!==target);
  const wrongPot=pots.some(b=>b.colour!==on);
  const foul=wrongFirst||wrongPot||scratch;
  const penalty=foul?Math.max(4,value[on]||0,value[first?.colour]||0,...pots.map(b=>value[b.colour])):0;
  const points=foul?0:pots.reduce((n,b)=>n+value[b.colour],0);
  delete shot.spin;delete shot.spins;delete shot.drops;
  state.lastShot={...shot,points,penalty,player};
  if(foul)state.lastShot.fault=scratch?'scratch':!first?'miss':wrongFirst?'first':'pot';
  state.shot=null;state.rolling=false;state.carry=0;

  // Reds stay down on fouls. Colours come back until the ordered clearance,
  // and a foul never removes a colour from that sequence.
  if(!clearing||foul){
    const returning=pots.filter(b=>colours.includes(b.colour));
    returning.sort((a,b)=>value[b.colour]-value[a.colour]);
    for(const ball of returning)respot(state,ball);
  }
  if(points){
    state.scores[player]+=points;
    state.breakScore+=points;
    state.bestBreak=Math.max(state.bestBreak,state.breakScore);
    state.message='+'+points+' · '+(pots.length>1?pots.length+' reds':on);
  }else{
    state.scores[1-player]+=penalty;
    state.breakScore=0;
    state.player=(player+1)%state.players;
    const reason=scratch?'Cue ball potted':!first?'No contact':wrongFirst?'Wrong ball first':'Wrong ball potted';
    state.message=foul?reason+' · '+penalty+' foul points':'No pot';
  }
  if(target==='black'&&(points||foul)){
    if(state.players===2&&state.scores[0]===state.scores[1]){
      respot(state,balls.find(b=>b.colour==='black'));
      state.player=1-player;state.breakScore=0;
      cueInHand(state);state.message='Tie · re-spotted black';
      return;
    }
    state.over=true;
    return;
  }
  if(clearing){
    if(points)state.target=colours[colours.indexOf(target)+1];
  }else{
    state.target=target==='red'&&points?'colour':redsLeft?'red':'yellow';
  }
  if(scratch)cueInHand(state);
}

// Mathavan et al. (2009, 2014). In pure rolling ALL balls decelerate
// at about 0.125 m/s². Sliding friction acts at the contact patch.
const tick=1/240,slide=.21*9.81,rolling=.125,spinDown=22*R,dropTime=.18;
const moving=({b,q})=>b.alive&&(b.vx||b.vz||q.x||q.z);
function bodies(state){
 const {shot,balls}=state;
 // Shots saved by earlier versions had no object-ball angular velocities.
 shot.spin??=rollingSpin(balls[0]);
 shot.spins??=objectSpins(balls);
 shot.drops??={};shot.cushions??=[];
 return balls.filter(b=>b.alive).map(b=>({b,q:b.id?shot.spins[b.id]:shot.spin,
  dx:0,dz:0,vx:0,vz:0,qx:0,qz:0}));
}

// Integrate free flight exactly, including the instant sliding turns to
// rolling and the instant the centre stops. Cache the proposed displacement
// separately so an earlier contact can shorten the step for every ball.
function flight(a,dt){
 const b=a.b,q=a.q;
 let vx=b.vx,vz=b.vz,qx=q.x,qz=q.z,dx=0,dz=0;
 const sx=qx-vx,sz=qz-vz;
 if(sx||sz){
  const slip=Math.sqrt(sx*sx+sz*sz),transition=slip/(3.5*slide);
  const sliding=Math.min(dt,transition),f=slide*sliding/slip;
  const jx=f*sx,jz=f*sz;
  dx=(vx+.5*jx)*sliding;dz=(vz+.5*jz)*sliding;
  vx+=jx;vz+=jz;
  if(sliding===transition){qx=vx;qz=vz;}
  else{qx-=2.5*jx;qz-=2.5*jz;}
  dt-=sliding;
 }
 if(dt>0){
  const speed=Math.sqrt(vx*vx+vz*vz);
  if(speed>0){
   const t=Math.min(dt,speed/rolling),loss=rolling*t/speed;
   dx+=vx*t*(1-.5*loss);dz+=vz*t*(1-.5*loss);
   if(speed<=rolling*dt)vx=vz=0;
   else{vx*=1-loss;vz*=1-loss;}
   qx=vx;qz=vz;
  }
 }
 a.dx=dx;a.dz=dz;a.vx=vx;a.vz=vz;a.qx=qx;a.qz=qz;
}

// Time of impact along the swept relative displacement. Rationalise the
// smaller quadratic root to retain precision on a tightly packed break.
function pairTime(a,b){
 const x=b.b.x-a.b.x,z=b.b.z-a.b.z,dx=a.dx-b.dx,dz=a.dz-b.dz;
 if(Math.abs(x)>diameter+Math.abs(dx)||Math.abs(z)>diameter+Math.abs(dz))return Infinity;
 const approach=x*dx+z*dz;
 if(approach<=1e-18)return Infinity;
 const gap=x*x+z*z-diameter2;
 // When nearly touching balls are pushed together by the cloth, their
 // average velocity can close the gap even though they are still separating
 // right now. Resolve that sustained contact at the end of the substep
 // instead of repeatedly applying zero impulse at its beginning. At 240 Hz
 // the maximum extra closing distance here is under 0.08 mm.
 const speed=(a.b.vx-b.b.vx)*x+(a.b.vz-b.b.vz)*z;
 if(speed<diameter*slide*tick){
  return (x-dx)**2+(z-dz)**2<diameter2 ? 1 : Infinity;
 }
 if(gap<=0)return 0;
 const disc=approach*approach-(dx*dx+dz*dz)*gap;
 return disc>0?gap/(approach+Math.sqrt(disc)):Infinity;
}

const ballRestitution=.93,ballFriction=.05;
function pairImpulse(contact){
 const {a,b}=contact;
 const x=b.b.x-a.b.x,z=b.b.z-a.b.z,d=Math.sqrt(x*x+z*z);
 if(!d)return;
 const nx=contact.nx=x/d,nz=contact.nz=z/d;
 const vx=a.b.vx-b.b.vx,vz=a.b.vz-b.b.vz;
 const approach=vx*nx+vz*nz;
 contact.base=contact.impulse=Math.max(0,approach)*(1+ballRestitution)*.5;
 // Both vertical spin at the point of contact and relative sideways slip
 // consume the friction budget. This produces cut throw and spin transfer.
 contact.horizontal=vz*nx-vx*nz-a.q.side-b.q.side;
 contact.vertical=(a.q.x+b.q.x)*nx+(a.q.z+b.q.z)*nz;
 const push=Math.max(0,diameter-d)*.5+1e-10;
 a.b.x-=nx*push;a.b.z-=nz*push;b.b.x+=nx*push;b.b.z+=nz*push;
}
function exchange(state,contacts,sound){
 for(const c of contacts)pairImpulse(c);
 // Coupled normal impulses for simultaneous impacts (e.g. a split hit).
 // A sequential solver would give more speed to the first red in the array.
 if(contacts.length>1){
  for(let k=0;k<12;k++){
   for(const c of contacts){
    let cross=0;
    for(const d of contacts){
     if(c===d)continue;
     const sign=c.a===d.a||c.b===d.b?1:c.a===d.b||c.b===d.a?-1:0;
     if(sign)cross+=sign*d.impulse*(c.nx*d.nx+c.nz*d.nz);
    }
    c.next=Math.max(0,c.base-cross*.5);
   }
   for(const c of contacts)c.impulse=c.next;
  }
 }
 for(const {a,b,nx,nz,impulse:j,horizontal,vertical} of contacts){
  if(!(j>0))continue;
  const slip=Math.sqrt(horizontal*horizontal+vertical*vertical);
  const k=slip?Math.min(1/7,ballFriction*j/slip):0;
  const t=-k*horizontal,h=-k*vertical;
  const x=nx*j+nz*t,z=nz*j-nx*t;
  a.b.vx-=x;a.b.vz-=z;b.b.vx+=x;b.b.vz+=z;
  for(const q of [a.q,b.q]){
   q.side+=2.5*t;q.x+=2.5*h*nx;q.z+=2.5*h*nz;
  }
  if(state.shot.first===null&&(!a.b.id||!b.b.id))state.shot.first=a.b.id||b.b.id;
  if(j>.08)sound?.('ball',j);
 }
}

const height=(.036-R)/R,face=Math.sqrt(1-height**2);
function railImpact(state,{a,wall},sound){
 const {b,q}=a,{nx,nz}=wall;
 const normal=b.vx*nx+b.vz*nz;
 // A minute inward separation avoids resolving the same surface twice.
 const correction=(wall.depth||0)+1e-9;
 b.x-=nx*correction;b.z-=nz*correction;
 if(normal<=0)return;
 // Elevated cushion nose, Han-style normal and bounded tangential impulse.
 // A rigid nose overestimates restitution in hard impacts above 2.5 m/s.
 const excess=Math.max(0,normal-2.5);
 const e=Math.max(.68,.98-.018*excess**2);
 const j=(1+e)*face*normal;
 const vertical=height*normal+q.x*nx+q.z*nz;
 const horizontal=face*q.side-(b.vz*nx-b.vx*nz)-height*(q.z*nx-q.x*nz);
 const slip=Math.sqrt(vertical*vertical+horizontal*horizontal);
 const k=slip?Math.min(2/7,.14*j/slip):0;
 const g=k*vertical,t=k*horizontal,n=face*j+height*g;
 b.vx-=nx*n+nz*t;b.vz-=nz*n-nx*t;
 q.x-=2.5*(nx*g+nz*height*t);
 q.z-=2.5*(nz*g-nx*height*t);
 q.side-=2.5*face*t;
 if(!state.shot.cushions.includes(b.id))state.shot.cushions.push(b.id);
 if(normal>.08)sound?.('rail',normal);
}

function drop(state,a,sound){
 const {b,q}=a,speed=Math.hypot(b.vx,b.vz);
 state.shot.drops[b.id]={x:b.x,z:b.z,dx:b.vx/(speed||1),dz:b.vz/(speed||1),speed,time:0};
 state.shot.potted.push(b.id);
 b.alive=false;b.vx=b.vz=q.x=q.z=q.side=0;
 if(speed>.08)sound?.('pocket',speed);
}

function advance(state,all,sound,onContact){
 let dt=tick;
 const hits=[];
 // Sweep every pair and cushion first, then resolve in time order. Recompute
 // the remaining fraction after every impact, including ricochets off jaws.
 for(let iteration=0;dt>1e-11&&iteration<48;iteration++){
  for(const a of all){
   if(moving(a))flight(a,dt);
   else a.dx=a.dz=0;
  }
  let fraction=1;
  hits.length=0;
  for(let i=0;i<all.length;i++){
   const a=all[i];
   if(!a.dx&&!a.dz)continue;
   const length=Math.sqrt(a.dx*a.dx+a.dz*a.dz);
   const wall=tableHit(a.b.x,a.b.z,a.dx/length,a.dz/length,length);
   if(wall){
    let t=wall.distance/length;
    if(!wall.pocket&&a.b.vx*wall.nx+a.b.vz*wall.nz<slide*tick){
     wall.depth=(1-t)*(a.dx*wall.nx+a.dz*wall.nz);
     t=1;
    }
    if(t<fraction-1e-9)hits.length=0;
    if(t<=fraction+1e-9){fraction=Math.min(fraction,t);hits.push({a,wall});}
   }
   for(let j=0;j<all.length;j++){
    const b=all[j];
    if(!b.b.alive||i===j||(j<i&&(b.dx||b.dz)))continue;
    const t=pairTime(a,b);
    if(t>fraction+1e-9)continue;
    if(t<fraction-1e-9)hits.length=0;
    fraction=Math.min(fraction,t);hits.push({a,b});
   }
  }
  // Reserve progress for pathological piles of simultaneous contacts.
  // Never discard the remainder of a tick after a long chain of events.
  if(iteration>=40)fraction=Math.max(fraction,1/(48-iteration));
  const elapsed=dt*fraction;
  for(const a of all){
   const {b,q}=a;
   if(!b.alive)continue;
   q.side-=Math.sign(q.side)*Math.min(Math.abs(q.side),spinDown*elapsed);
   if(!moving(a))continue;
   b.x+=a.dx*fraction;b.z+=a.dz*fraction;
   if(fraction<1)flight(a,elapsed);
   b.vx=a.vx;b.vz=a.vz;q.x=a.qx;q.z=a.qz;
  }
  if(!hits.length)break;
  dt-=elapsed;
  const pairs=[];
  for(const c of hits){
   onContact?.(c.a.b,c.b?.b,c.wall);
   if(c.b)pairs.push(c);
   else if(c.wall.pocket)drop(state,c.a,sound);
   else railImpact(state,c,sound);
  }
  if(pairs.length)exchange(state,pairs,sound);
 }
}

export function step(state,dtSeconds,sound){
 if(!state.rolling||!Number.isFinite(dtSeconds)||dtSeconds<=0)return;
 if(typeof sound!=='function')sound=undefined;
 state.carry+=Math.min(dtSeconds,30);
 const all=bodies(state),drops=state.shot.drops;
 while(state.rolling&&state.carry+1e-12>=tick){
  state.carry-=tick;
  for(const id in drops){
   drops[id].time+=tick;
   if(drops[id].time>=dropTime)delete drops[id];
  }
  advance(state,all,sound);
  if(!all.some(moving)&&!Object.keys(drops).length)resolve(state);
 }
}

// Use the actual shot solver even for off-centre strokes, where squirt
// and swerve can change the first contact. The blur is a visual indication
// of sensitivity to a small aiming error, never a random change to physics.
function point(b){return {x:b.x,z:b.z};}
function addPoint(path,b,spacing=0){
 const last=path.at(-1);
 if(path.length<12&&(!last||Math.hypot(last.x-b.x,last.z-b.z)>spacing))path.push(point(b));
}
export function guides(frame,dx,dz,speed,spin){
 const hit=predict(frame,dx,dz);
 const p={...hit,entryPath:[],cuePath:[],objectPath:[],uncertainty:0,reachable:false,stop:null};
 const sim={balls:frame.balls.map(b=>({...b}))},cue=sim.balls[0];
 if(frame.rolling||frame.over||!shoot(sim,dx,dz,speed,spin))return p;
 const all=bodies(sim);
 let target=null,trackCue=true,trackObject=false;
 const side=spin?.x||0;
 addPoint(p.entryPath,cue);
 function contact(a,b,wall){
  if(!p.reachable){
   const object=a===cue?b:a;
   p.reachable=true;p.x=cue.x;p.z=cue.z;
   p.ball=object?frame.balls[object.id]:null;
   addPoint(p.entryPath,cue);
   if(wall?.pocket){trackCue=false;return;}
   addPoint(p.cuePath,cue);
   if(object){
    target=object;trackObject=true;
    addPoint(p.objectPath,object);
    const v=Math.hypot(cue.vx,cue.vz);
    const cosine=Math.max(0,Math.min(1,((object.x-cue.x)*cue.vx+(object.z-cue.z)*cue.vz)/(diameter*(v||1))));
    p.uncertainty=.014+.17*(1-cosine)**1.35;
   }
   return;
  }
  if(trackCue&&(a===cue||b===cue)){addPoint(p.cuePath,cue);trackCue=false;}
  if(trackObject&&(a===target||b===target)){addPoint(p.objectPath,target);trackObject=false;}
 }
 for(let i=0;i<10/tick&&(trackCue||trackObject);i++){
  advance(sim,all,undefined,contact);
  if(!p.reachable){
   if(!moving(all[0])){
    p.stop=point(cue);addPoint(p.entryPath,cue);break;
   }
   if(side&&p.entryPath.length<11)addPoint(p.entryPath,cue,.025*1.52**(p.entryPath.length-1));
   continue;
  }
  if(trackCue){
   const end=!moving(all[0]);
   addPoint(p.cuePath,cue,end?0:.04);
   trackCue=!end&&p.cuePath.length<12;
  }
  if(trackObject){
   const end=!target.vx&&!target.vz;
   addPoint(p.objectPath,target,end?0:.055);
   trackObject=!end&&p.objectPath.length<12;
  }
 }
 return p;
}
