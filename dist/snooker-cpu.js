// Plan against copies of the live table. Only the final aim, pull, spin and
// (when allowed) position in the D go back to the player controls.
import {legalTarget,placeCue,predict,cueSpeed,shoot,step} from './snooker-engine.js';
import {W,L,R,BAULK,pockets,tableHit} from './snooker-table.js';

export const opponents=[
 {id:'pip',name:'Pip',rank:'Rookie',style:'Goes for the easy pots.',error:.0038,pace:9,tries:1},
 {id:'ash',name:'Ash',rank:'Club',style:'Takes on longer cuts.',error:.0019,pace:5,tries:3},
 {id:'ivy',name:'Ivy',rank:'Expert',style:'Uses spin to set up the next pot.',error:.00085,pace:3,tries:7},
 {id:'rowan',name:'Rowan',rank:'Master',style:'Builds breaks and plays tight safeties.',error:.00036,pace:1,tries:14}
];
const diameter=2*R;
const copy=f=>({...f,scores:[...f.scores],balls:f.balls.map(b=>({...b}))});
const points={red:1,yellow:2,green:3,brown:4,blue:5,pink:6,black:7};
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const angle=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
const dx=Math.sin,dz=a=>-Math.cos(a);
const centred={x:0,y:0};
const speedTable=Array.from({length:101},(_,p)=>cueSpeed(p));
function powerFor(speed,spin){
 const required=speed*speedTable[100]/cueSpeed(100,spin);
 const index=speedTable.findIndex(v=>v>=required);
 return index<0?88:clamp(index,18,88);
}

// Aim slightly inside the cushion intersection, through the gap between
// the curved jaws. Check the actual pocket lip and the full object-ball path.
function destinations(frame,ball){
 const paths=[];
 for(const p of pockets){
  const inset=p.z ? .021 : .002;
  const goal={x:p.x-Math.sign(p.x)*inset,z:p.z-Math.sign(p.z)*inset};
  const line=angle(ball,goal),x=dx(line),z=dz(line);
  const lip=tableHit(ball.x,ball.z,x,z);
  if(!lip?.pocket||lip.distance>distance(ball,p)+.05)continue;
  const blocked=frame.balls.some(b=>{
   if(!b.alive||!b.id||b===ball)return false;
   const u=b.x-ball.x,v=b.z-ball.z,t=u*x+v*z;
   return t>0&&t<lip.distance+diameter&&Math.abs(u*z-v*x)<diameter;
  });
  if(!blocked)paths.push({line,run:lip.distance});
 }
 return paths;
}
function contact(cue,ball,line){
 return Math.atan2(ball.x-cue.x-diameter*dx(line),cue.z-ball.z+diameter*dz(line));
}
function pots(frame,targets){
 const attempts=[],cue=frame.balls[0];
 for(const ball of targets){
  const reach=distance(ball,cue);
  for(const {line,run} of destinations(frame,ball)){
   const aim=contact(cue,ball,line),fullness=Math.cos(aim-line);
   if(fullness<.19||predict(frame,dx(aim),dz(aim)).ball!==ball)continue;
   const ease=fullness**1.4/(.35+run*(.55+reach)+.45*reach);
   attempts.push({ball,line,aim,reach,run,fullness,ease});
  }
 }
 return attempts;
}

// Estimate a comfortable potting pace from the cloth's rolling loss and
// sliding-to-rolling transition. Correct cut throw using the first segment
// of the struck ball's path, measured by the same solver as the shot guide.
function potAttempt(frame,path,level,variant){
 const {ball,line,reach,run,fullness}=path;
 const spin={x:0,y:[0,.54,-.48,0][variant]};
 const pace=Math.sqrt(.25*reach+(.25*run+.19)/(.67*fullness)**2)/.68;
 const power=powerFor(pace*[1,1,1.22,1.38][variant],spin);
 let aim=path.aim;
 if(level>0){
  const trial=copy(frame);
  shoot(trial,dx(aim),dz(aim),cueSpeed(power,spin),spin);
  const struck=trial.balls[ball.id];
  for(let i=0;i<80&&trial.rolling&&!trial.shot.first;i++)step(trial,.05);
  if(trial.shot?.first===ball.id&&struck.alive&&distance(struck,ball)>.00001){
   const thrown=angle(ball,struck)-line;
   const correction=clamp(Math.atan2(Math.sin(thrown),Math.cos(thrown)),-.05,.05);
   aim=contact(frame.balls[0],ball,line-correction*(level===1 ? .7 : 1));
  }
 }
 return {aim,power,spin,reach};
}

function safeties(frame,targets,random){
 const cue=frame.balls[0],shots=[];
 for(const ball of targets){
  const reach=distance(cue,ball),line=angle(cue,ball);
  const edge=Math.asin(Math.min(1,diameter/reach));
  for(const fraction of [0,.62,-.62,.91,-.91,.37,-.37,.98,-.98]){
   const aim=line+fraction*edge;
   if(predict(frame,dx(aim),dz(aim)).ball!==ball)continue;
   const power=powerFor(Math.sqrt(.25*reach+.28+random()*.85)/.68,centred);
   shots.push({aim,power,spin:centred,reach,priority:reach+Math.abs(fraction)*.32+random()*.45});
  }
 }
 return shots.sort((a,b)=>a.priority-b.priority);
}

// When snookered, reflect a legal ball across each cushion. Sample around
// the mirror line since a rolling ball does not make an ideal reflection.
function escapes(frame,targets){
 const cue=frame.balls[0],shots=[];
 for(const b of targets){
  for(const sign of [-1,1])for(const axis of ['x','z']){
   const mirror={x:b.x,z:b.z};
   mirror[axis]=sign*((axis==='x'?W:L)-diameter)-b[axis];
   const aim=angle(cue,mirror),reach=distance(cue,mirror);
   if(predict(frame,dx(aim),dz(aim)).ball)continue;
   const wall=tableHit(cue.x,cue.z,dx(aim),dz(aim));
   if(wall?.pocket||Math.abs(axis==='x'?wall?.nx:wall?.nz)<.999)continue;
   shots.push({aim,power:powerFor(1.3+.38*reach,centred),spin:centred,reach});
  }
 }
 shots.sort((a,b)=>a.reach-b.reach);
 const tries=[];
 for(const offset of [0,.025,-.025,.055,-.055,.09,-.09,.115,-.115,.17,-.17]){
  for(const s of shots.slice(0,4))tries.push({...s,aim:s.aim+offset});
 }
 return tries;
}

function simulate(frame,shot,level){
 const sim=copy(frame);
 shoot(sim,dx(shot.aim),dz(shot.aim),cueSpeed(shot.power,shot.spin),shot.spin);
 step(sim,30);
 if(sim.rolling)return -100;
 const {points:won,penalty,first}=sim.lastShot;
 if(penalty)return -20-penalty+(legalTarget(frame,frame.balls[first])?1:0);
 if(sim.over)return 100;
 const targets=sim.balls.filter(b=>legalTarget(sim,b));
 const next=level<2?0:pots(sim,targets).reduce((best,p)=>Math.max(best,
   Math.min(1,p.ease)*(.6+points[p.ball.colour]*.1)),0);
 if(won)return 10+won+next*(level===3?4:2);
 const nearest=Math.min(...targets.map(t=>distance(sim.balls[0],t)));
 return nearest*.35-next*(level===3?5:1);
}

function execute(shot,skill,random){
 // Apply execution error after planning. No re-tries or mid-shot corrections.
 const jitter=()=>random()-random();
 const aim=shot.aim+jitter()*skill.error*(1+1/Math.max(.24,shot.reach));
 const power=clamp(Math.round(shot.power+skill.pace*jitter()),10,100);
 return {aim,power,spin:shot.spin,placement:shot.placement};
}

// Yield between trials so a phone can paint the table and service input.
// The count of candidates, never the device speed, decides playing strength.
export function* planTurn(frame,level,random=Math.random){
 if(frame.rolling||frame.over)return null;
 const skill=opponents[level],targets=frame.balls.filter(b=>legalTarget(frame,b));
 if(!skill||!targets.length)return null;
 const work=copy(frame),cue=work.balls[0],start={x:cue.x,z:cue.z};
 const balls=targets.map(b=>work.balls[b.id]);
 const positions=[start];
 if(frame.inHand&&level>0){
  for(const x of [-.21,0,.21,-.105,.105])positions.push({x,z:BAULK+(x===0 ? .243 : .11)});
 }
 const routes=[],safe=[];
 for(const pos of positions){
  if(frame.inHand&&!placeCue(work,pos.x,pos.z))continue;
  const placement=pos===start?undefined:pos;
  for(const p of pots(work,balls)){
   const weight=1+points[p.ball.colour]*level*.07;
   routes.push({...p,placement,priority:p.ease*weight});
  }
  for(const p of safeties(work,balls,random))safe.push({...p,placement});
 }
 routes.sort((a,b)=>b.priority-a.priority);
 safe.sort((a,b)=>a.priority-b.priority);
 const setCue=({placement=start})=>{if(work.inHand)placeCue(work,placement.x,placement.z);};
 let best=null,score=-Infinity;
 function consider(shot,bonus=0){
  const result=simulate(work,shot,level)+bonus;
  if(result>score){best=shot;score=result;}
 }
 const perPass=Math.min(routes.length,[1,3,4,5][level]);
 const variants=level<2?1:level===2?2:4;
 for(let i=0;i<Math.min(skill.tries,perPass*variants);i++){
  const route=routes[i%perPass];
  setCue(route);
  const shot={...potAttempt(work,route,level,Math.floor(i/perPass)),placement:route.placement};
  if(level===0)return execute(shot,skill,random);
  consider(shot,Math.min(1,route.ease)*.8);
  yield;
  if(score>=100||level===1&&score>=10)break;
 }
 if(score<10){
  const cushion=!safe.length;
  setCue({});
  const options=cushion?escapes(work,balls):safe;
  for(const shot of options.slice(0,cushion?[5,12,24,44][level]:skill.tries)){
   setCue(shot);
   consider(shot);
   yield;
   if(cushion&&score>=0)break;
  }
 }
 // A legal ball may be completely surrounded. Still play the turn.
 return execute(best||{aim:angle(start,targets[0]),power:48,spin:centred,reach:1},skill,random);
}

export function planShot(frame,level,random){
 const turn=planTurn(frame,level,random);
 let result;
 do result=turn.next();while(!result.done);
 return result.value;
}
