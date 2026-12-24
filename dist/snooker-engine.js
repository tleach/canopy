// Planar mechanics in metres and seconds. Positive z points towards baulk.
export const W=1.778,L=3.569,R=.02625,BAULK=L/2-.737,D=.292;
const halfW=W/2,halfL=L/2,railX=halfW-R,railZ=halfL-R;
const diameter=2*R,diameter2=diameter**2;
const maxStrike=5.5,tipGain=1.2;
// A glancing cushion can convert spin to speed. Bound the total energy of a
// full strike, including the rotational term Iω² where I = 2/5 mR².
const maxSpeed=maxStrike*Math.sqrt(1+.4*tipGain**2);
const colours=['yellow','green','brown','blue','pink','black'];
const value={white:0,red:1,yellow:2,green:3,brown:4,blue:5,pink:6,black:7};
const spots={
  yellow:[D,BAULK],green:[-D,BAULK],brown:[0,BAULK],
  blue:[0,0],pink:[0,-L/4],black:[0,-halfL+.324]
};
export const pockets=[-halfL,0,halfL].flatMap(z=>[-halfW,halfW].map(x=>({x,z})));
const defaultCue=[.135,BAULK+.13];

export function createFrame(reds=6,players=1){
  const balls=[];
  const add=(colour,x,z)=>balls.push({id:balls.length,colour,x,z,vx:0,vz:0,alive:true});
  add('white',...defaultCue);
  for(const name of colours)add(name,...spots[name]);
  const pitch=diameter+.0002;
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
  if(spin!==undefined&&(!spin||![spin.x,spin.z,spin.side].every(n=>Number.isFinite(n)&&Math.abs(n)<=8)))return false;
  if(rails!==undefined&&(!Array.isArray(rails)||!rails.every(idOk)||new Set(rails).size!==rails.length))return false;
  return state.balls.every((b,i)=>b&&b.id===i&&typeof b.alive==='boolean'&&
    b.colour===(i===0?'white':colours[i-1]||'red')&&
    [b.x,b.z,b.vx,b.vz].every(Number.isFinite)&&Math.abs(b.x)<=halfW&&Math.abs(b.z)<=halfL&&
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

function contactDistance(origin,dx,dz,b){
  const x=b.x-origin.x,z=b.z-origin.z;
  const ahead=dx*x+dz*z,side=dz*x-dx*z;
  if(ahead<=0||side*side>diameter2)return Infinity;
  return Math.max(0,ahead-Math.sqrt(diameter2-side*side));
}

// Straight-line aiming aid, with the cue centre one diameter from the
// contacted ball. The prediction deliberately stops at the first cushion.
export function predict(state,dx,dz){
  const cue=state.balls[0],length=Math.hypot(dx,dz);
  if(!length||!Number.isFinite(length))return {x:cue.x,z:cue.z,ball:null};
  dx/=length;dz/=length;
  let t=Math.min(
    dx?(Math.sign(dx)*railX-cue.x)/dx:Infinity,
    dz?(Math.sign(dz)*railZ-cue.z)/dz:Infinity
  );
  let ball=null;
  for(const b of state.balls){
    if(!b.alive||b===cue)continue;
    const hit=contactDistance(cue,dx,dz,b);
    if(hit<t){t=hit;ball=b;}
  }
  return {x:cue.x+dx*t,z:cue.z+dz*t,ball};
}

export function shoot(state,dx,dz,speed,spin={x:0,y:0}){
  const cue=state.balls[0],len=Math.hypot(dx,dz);
  if(state.over||state.rolling||!cue.alive||!len||!Number.isFinite(len)||!Number.isFinite(speed)||speed<=0)return false;
  const v=Math.max(.2,Math.min(maxStrike,speed));
  if(!Number.isFinite(spin?.x)||!Number.isFinite(spin?.y))return false;
  cue.vx=dx/len*v;cue.vz=dz/len*v;
  // Cue tip offset is limited to 48% of the radius. The moment of inertia
  // of a solid sphere gives Rω = 5/2 × offset × speed. Store its horizontal
  // rotation as the velocity that would give pure rolling (metres/second).
  const gain=tipGain/Math.max(1,Math.hypot(spin.x,spin.y));
  state.shot={first:null,potted:[],cushions:[],spin:{
    x:cue.vx*(spin.y*gain),z:cue.vz*(spin.y*gain),side:v*(spin.x*gain)
  }};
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
  delete shot.spin;
  state.lastShot={...shot,points,penalty,player};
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

// Integrate in fixed increments, limiting travel per tick to less than
// half a ball diameter even for a maximum-power break.
const tick=1/480;
// The cloth pulls a sliding white towards rolling. An impulse alters its
// rotation 5/2 times as fast as its linear speed. After contact the remaining
// rotation can accelerate it forwards (follow), backwards (draw) or around a cut.
function cloth(b,spin){
  const dx=spin.x-b.vx,dz=spin.z-b.vz;
  const slip=Math.sqrt(dx*dx+dz*dz);
  const fraction=slip?Math.min(1/3.5,1.45*tick/slip):0;
  b.vx+=dx*fraction;b.vz+=dz*fraction;
  spin.x-=2.5*dx*fraction;spin.z-=2.5*dz*fraction;
  spin.side-=Math.sign(spin.side)*Math.min(Math.abs(spin.side),.52*tick);
  const rolling=slip<=3.5*1.45*tick;
  const speed=Math.sqrt(b.vx*b.vx+b.vz*b.vz);
  const next=speed-tick*((rolling ? .18 : 0)+.25*speed+.105*speed**2);
  if(rolling&&next<.012){b.vx=b.vz=spin.x=spin.z=0;return;}
  const drag=speed?next/speed:1;
  b.vx*=drag;b.vz*=drag;
  spin.x*=drag;spin.z*=drag;
}

// Cushion tangent points right as viewed along the outward normal (nx,nz).
// Side changes the exit angle even on a square hit. Bound friction by the
// normal impulse so a glancing blow cannot impart a large sideways kick.
function rebound(state,b,nx,nz,sound){
  const normal=b.vx*nx+b.vz*nz;
  if(normal<=0)return false;
  const tangent=b.vz*nx-b.vx*nz;
  const spin=b.id===0&&state.shot.spin;
  let friction=-.016*tangent;
  if(spin){
    const limit=.28*normal;
    friction=Math.max(-limit,Math.min(limit,(spin.side-tangent)/3.5));
    spin.side-=2.5*friction;
    const into=spin.x*nx+spin.z*nz;
    spin.x-=1.25*into*nx;spin.z-=1.25*into*nz;
  }
  b.vx-=1.79*normal*nx+friction*nz;
  b.vz-=1.79*normal*nz-friction*nx;
  const cushions=state.shot.cushions??=[];
  if(!cushions.includes(b.id))cushions.push(b.id);
  if(normal>.08)sound?.('rail',normal);
  return true;
}

function advance(state,b,sound){
  b.x+=tick*b.vx;b.z+=tick*b.vz;
  const edge=halfW-Math.abs(b.x),end=halfL-Math.abs(b.z);
  // Corner mouths are wider along their diagonal than the middle pockets.
  if(edge<.07&&(edge**2+end**2<=.065**2||edge**2+b.z**2<=.055**2)){
    const speed=Math.hypot(b.vx,b.vz);
    b.alive=false;b.vx=0;b.vz=0;
    state.shot.potted.push(b.id);
    if(speed>.08)sound?.('pocket',speed);
    return true;
  }
  let bounced=false;
  if(Math.abs(b.x)>railX){
    bounced=rebound(state,b,Math.sign(b.x),0,sound);
    b.x=Math.sign(b.x)*railX;
  }
  if(Math.abs(b.z)>railZ){
    bounced=rebound(state,b,0,Math.sign(b.z),sound)||bounced;
    b.z=Math.sign(b.z)*railZ;
  }
  if(b.id===0&&state.shot.spin){
    cloth(b,state.shot.spin);
    return bounced;
  }
  const speed=Math.hypot(b.vx,b.vz);
  // Rolling resistance plus speed-dependent loss from cloth drag.
  const next=speed-tick*(.205+.25*speed+.105*speed**2);
  if(next<.012){b.vx=0;b.vz=0;}
  else{b.vx*=next/speed;b.vz*=next/speed;}
  return bounced;
}

function collide(state,a,b,sound){
  const dx=b.x-a.x,dz=b.z-a.z,d2=dx*dx+dz*dz;
  // Relative travel is bounded by the initial kinetic energy of the pair.
  if(d2>diameter2+2*(maxSpeed*tick)**2||!d2)return;
  const vx=a.vx-b.vx,vz=a.vz-b.vz;
  const dot=dx*vx+dz*vz,speed2=vx*vx+vz*vz;
  // Recover the contact point within the tick. Aiming should still match
  // the ghost ball on a thin cut, even at break speed.
  const crossing=dot*dot+speed2*(diameter2-d2);
  let back=speed2>0&&crossing>0?(Math.sqrt(crossing)-dot)/speed2:0;
  if(d2>=diameter2&&(back<=0||back>tick))return;
  if(back>tick)back=dot>0?tick:0;
  const cx=dx+vx*back,cz=dz+vz*back;
  const distance=Math.sqrt(cx*cx+cz*cz),nx=cx/distance,nz=cz/distance;
  // Equal masses, nearly elastic along the normal. Preserve tangential motion.
  const impulse=.99*Math.max(0,vx*nx+vz*nz);
  // Advance the outgoing pair for the remaining fraction of this tick.
  // Correct any residual overlap from a multi-ball collision symmetrically.
  const correction=impulse*back+Math.max(0,diameter-distance)/2;
  a.x-=nx*correction;a.z-=nz*correction;
  b.x+=nx*correction;b.z+=nz*correction;
  if(!impulse)return;
  if(a.id===0&&state.shot.first===null)state.shot.first=b.id;
  a.vx-=nx*impulse;a.vz-=nz*impulse;
  b.vx+=nx*impulse;b.vz+=nz*impulse;
  // Slight throw from friction at the ball-to-ball contact patch.
  const spin=a.id===0&&state.shot.spin;
  if(spin){
    const limit=.035*impulse;
    const friction=Math.max(-limit,Math.min(limit,(spin.side-(vz*nx-vx*nz))/7));
    a.vx-=nz*friction;a.vz+=nx*friction;
    b.vx+=nz*friction;b.vz-=nx*friction;
    spin.side-=2.5*friction;
  }
  if(impulse>.08)sound?.('ball',impulse);
}

// During draw the white may have zero linear velocity for an instant.
function moving(state,b){
  return b.vx||b.vz||(b.id===0&&(state.shot.spin?.x||state.shot.spin?.z));
}

export function step(state,dtSeconds,sound){
  if(!state.rolling||!Number.isFinite(dtSeconds)||dtSeconds<=0)return;
  if(typeof sound!=='function')sound=undefined;
  state.carry+=Math.min(dtSeconds,30);
  const balls=state.balls;
  while(state.rolling&&state.carry+1e-12>=tick){
    state.carry-=tick;
    for(const b of balls)if(b.alive&&moving(state,b))advance(state,b,sound);
    let inMotion=false;
    for(let i=0;i<balls.length;i++){
      const a=balls[i];
      if(!a.alive)continue;
      for(let j=i+1;j<balls.length;j++){
        const b=balls[j];
        if(b.alive)collide(state,a,b,sound);
      }
      if(moving(state,a))inMotion=true;
    }
    if(!inMotion)resolve(state);
  }
}

// Trace only the two moving balls. Use the same sliding, spin and cushion
// response as live play and clip each short guide at the next obstacle.
function trace(frame,sim,ball,start,spacing){
  const points=[{x:start.x,z:start.z}];
  for(let i=0;i<3/tick&&points.length<12&&moving(sim,ball);i++){
    const end=advance(sim,ball)||!moving(sim,ball);
    const from=points.at(-1),dx=ball.x-from.x,dz=ball.z-from.z;
    const distance=Math.sqrt(dx*dx+dz*dz);
    if(!end&&distance<spacing)continue;
    if(distance<1e-6)break;
    let limit=distance;
    for(const b of frame.balls){
      if(!b.alive||b.id===0||b.id===sim.shot.first)continue;
      limit=Math.min(limit,contactDistance(from,dx/distance,dz/distance,b));
    }
    if(limit<1e-6)break;
    points.push({x:from.x+dx*limit/distance,z:from.z+dz*limit/distance});
    if(end||limit<distance)break;
  }
  return points.length>1?points:[];
}

export function guides(frame,dx,dz,speed,spin){
  const hit=predict(frame,dx,dz);
  const paths={...hit,cuePath:[],objectPath:[],reachable:false,stop:null};
  const cue={...frame.balls[0]},object=hit.ball&&{...hit.ball},sim={balls:[cue]};
  if(frame.rolling||frame.over||!shoot(sim,dx,dz,speed,spin))return paths;
  // No need to simulate the rest of the table up to the first impact.
  for(let i=0;i<8/tick;i++){
    const rail=advance(sim,cue);
    if(!cue.alive){paths.reachable=!object;return paths;}
    if(object)collide(sim,cue,object);
    if(sim.shot.first!==null||rail){
      if(object&&sim.shot.first===null)break;
      paths.reachable=true;
      paths.cuePath=trace(frame,sim,cue,hit,.04);
      if(object)paths.objectPath=trace(frame,sim,object,hit.ball,.055);
      return paths;
    }
    if(!moving(sim,cue))break;
  }
  paths.stop={x:cue.x,z:cue.z};
  return paths;
}
