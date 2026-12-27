// Kickabout. Metres, seconds and a fixed clock shared by the human and Pip.
// The player attacks y=0. Only a ball released from a foot can cross a goal.
export const W=18,H=26,GOAL=6.4,PR=.76,BR=.38;
const MID=W/2, LEFT=MID-GOAL/2, RIGHT=MID+GOAL/2, POST=.14;
const STEP=1/120, BODY=2*PR, TOUCH=PR+BR, DRAG=8;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const noop=()=>{};
const levels=[
 {speed:5.25,think:.255,lead:.02,prepare:.38,error:1.75,range:10.4,evade:.62},
 {speed:6.15,think:.19,lead:.12,prepare:.31,error:1.17,range:11.9,evade:.81},
 {speed:7.02,think:.13,lead:.20,prepare:.24,error:.75,range:14.1,evade:.96}
];
function runner(x,y,dy){return {x,y,vx:0,vy:0,dx:0,dy,stun:0};}
function dribble(g){
 const p=g.players[g.owner],b=g.ball;
 const pace=Math.hypot(p.vx,p.vy);
 const reach=TOUCH-.04+Math.min(1,pace/5)*(.08+.08*Math.sin(16*g.time));
 b.x=clamp(p.x+reach*p.dx,BR,W-BR);
 b.y=clamp(p.y+reach*p.dy,BR,H-BR);
 b.vx=p.vx;b.vy=p.vy;
}
function reset(g,side){
 g.phase='ready';g.owner=side;g.scorer=null;
 const points=g.score[0]+g.score[1],wing=points%2?1:-1;
 const offset=points>0?[-2.5,2.1,-1.7,2.75][(points-1)%4]:0;
 g.players=[runner(MID+(side?0:offset),side?H-7.5:H-10,-1),runner(MID+(side?wing*2.9:offset*.58),side?10:7.5,1)];
 g.ball={x:0,y:0,vx:0,vy:0};
 g.windup=0;g.shield=0;g.held=0;g.loose=0;g.lastTouch=side;
 g.ai={think:0,x:0,y:0,lane:0,target:MID,attempts:0};
 dribble(g);
 return g;
}
export const durations=[180,300,0]; // Zero keeps the original first-to-three rules.
export function newMatch(level=0,duration=180){
 if(!durations.includes(duration))duration=180;
 return reset({level:Number.isInteger(level)&&levels[level]?level:0,score:[0,0],time:0,remainder:0,duration,remaining:duration},0);
}
export function start(g){
 if(g.phase!=='ready')return false;
 g.phase='play';return true;
}
function finish(g){
 const [you,pip]=g.score;
 g.phase='over';g.scorer=you===pip?null:you>pip?0:1;
 g.owner=null;g.windup=g.celebration=g.remainder=0;
 g.ball.vx=g.ball.vy=0;
 for(const p of g.players)p.vx=p.vy=0;
}
// Save a restart, never a partial swing. A refresh during a celebration
// restores the credited goal once, with the conceding side in possession.
export function checkpoint(g){
 const side=g.phase==='goal'?1-g.scorer:(g.owner??g.lastTouch);
 return {level:g.level,score:g.score.slice(),side,duration:g.duration,remaining:g.remaining};
}
export function restore(data){
 const fresh=()=>newMatch(data?.level);
 if(!Array.isArray(data?.score)||data.score.length!==2||!data.score.every(s=>Number.isInteger(s)&&s>=0&&s<=999))return fresh();
 // Keep a v27 match already on the scoreboard under its original rules.
 const duration=data.duration===undefined&&data.score.some(Boolean)?0:data.duration;
 if(!durations.includes(duration))return fresh();
 if(duration){
  if(!Number.isFinite(data.remaining)||data.remaining<0||data.remaining>duration)return fresh();
 }else if(Math.max(...data.score)>3||Math.min(...data.score)>=3)return fresh();
 const g=newMatch(data.level,duration);
 if(duration)g.remaining=data.remaining;
 g.score=data.score.slice();
 reset(g,data.side===1?1:0);
 if(duration?g.remaining===0:g.score.includes(3))finish(g);
 return g;
}

function take(g,side,event,emit){
 g.owner=g.lastTouch=side;g.held=0;g.windup=0;
 g.ai.think=0;g.ai.lane=0;
 // Catching a fast drive gives a defender enough time to turn away
 // from a charging striker. A glancing deflection stays a loose ball.
 g.shield=event==='tackle'?(side?.59:.84):event==='block'?(side?.42+.10*g.level:.64):.36;
 dribble(g);
 emit(event,side);
}
function shoot(g,side,dx,dy,power,emit){
 const p=g.players[side],b=g.ball;
 const len=Math.hypot(dx,dy);
 const speed=4+25*clamp(power,0,1)**1.15;
 p.dx=dx/len;p.dy=dy/len;
 // Start within the kicking player's radius. Even a close-range shot
 // must test the posts and the defender before crossing the line.
 b.x=p.x+p.dx*.69;b.y=p.y+p.dy*.69;
 b.vx=p.dx*speed;b.vy=p.dy*speed;
 g.lastTouch=side;g.owner=null;g.windup=0;g.loose=0;
 g.shield=0;g.held=0;
 emit('kick',side);
}
export function kick(g,aim,emit=noop){
 if(g.phase!=='play'||g.owner!==0||!aim||
    ![aim.x,aim.y,aim.power].every(Number.isFinite)||aim.power<=0||
    Math.hypot(aim.x,aim.y)<1e-6)return false;
 shoot(g,0,aim.x,aim.y,aim.power,emit);
 return true;
}
function goal(g,side,emit){
 g.scorer=side;g.score[side]++;
 g.phase='goal';g.celebration=1.45;
 g.ball.vx=g.ball.vy=0;
 g.ball.y=side?H:0;
 for(const p of g.players)p.vx=p.vy=0;
 emit('goal',side);
}
function rebound(b,nx,ny,d,limit,elasticity){
 b.x+=nx*(limit-d);b.y+=ny*(limit-d);
 const vn=b.vx*nx+b.vy*ny;
 if(vn>=0)return false;
 b.vx-=(1+elasticity)*vn*nx;
 b.vy-=(1+elasticity)*vn*ny;
 return true;
}
function looseBall(g,emit){
 const b=g.ball;
 g.loose+=STEP;
 // Maximum displacement per step is .242 m, less than one ball radius.
 const v=Math.hypot(b.vx,b.vy);
 if(v>0){
  const next=Math.max(0,v-DRAG*STEP);
  const delta=(v+next)*.5*Math.min(STEP,v/DRAG)/v;
  b.x+=b.vx*delta;b.y+=b.vy*delta;
  b.vx*=next/v;b.vy*=next/v;
 }
 const y=b.y<H/2?0:H,x=b.x<MID?LEFT:RIGHT;
 const d=Math.hypot(b.x-x,b.y-y);
 if(d<BR+POST&&d>0){
  if(rebound(b,(b.x-x)/d,(b.y-y)/d,d,BR+POST,.87))emit('post',g.lastTouch);
 }
 if(b.x>LEFT&&b.x<RIGHT){
  if(b.y<=0||b.y>=H){goal(g,b.y<=0?0:1,emit);return;}
 }else if(b.y<BR||b.y>H-BR){
  if(rebound(b,0,b.y<H/2?1:-1,Math.min(b.y,H-b.y),BR,.73))emit('wall',g.lastTouch);
 }
 if(b.x<BR||b.x>W-BR){
  if(rebound(b,b.x<MID?1:-1,0,Math.min(b.x,W-b.x),BR,.73))emit('wall',g.lastTouch);
 }
 // Test the opponent first. A central stop traps the ball. A fast
 // glancing blow can ricochet into open space or even into the net.
 for(const side of [1-g.lastTouch,g.lastTouch]){
  const p=g.players[side];
  if(p.stun>0||side===g.lastTouch&&g.loose<.16)continue;
  const r=distance(p,b);
  if(r>TOUCH)continue;
  const nx=(b.x-p.x)/(r||1),ny=(b.y-p.y)/(r||1);
  const inward=-(nx*b.vx+ny*b.vy);
  if(inward>0&&v>12&&inward<v*.68){
   rebound(b,nx,ny,r,TOUCH+.01,.60);
   b.x=clamp(b.x,BR,W-BR);b.y=clamp(b.y,0,H);
   g.lastTouch=side;g.loose=0;emit('block',side);
   return;
  }
  take(g,side,inward>7?'block':'take',emit);
  return;
 }
}

function steer(a,p,x,y){
 const d=Math.max(.65,Math.hypot(x-p.x,y-p.y));
 a.x=(x-p.x)/d;a.y=(y-p.y)/d;
}
function shotSpace(p,h,x){
 const dx=x-p.x,dy=H-p.y;
 const t=clamp(((h.x-p.x)*dx+(h.y-p.y)*dy)/(dx*dx+dy*dy),0,1);
 return Math.hypot(h.x-p.x-t*dx,h.y-p.y-t*dy);
}
function decide(g,random){
 const m=levels[g.level],a=g.ai,[h,p]=g.players;
 a.think=m.think*(.87+.26*random());
 if(g.owner===null){
  // Read the moving ball, without advance knowledge of its next bounce.
  const b=g.ball;
  const t=clamp(distance(p,b)/(Math.hypot(b.vx,b.vy)+m.speed),.035,.45);
  steer(a,p,clamp(b.x+t*b.vx,PR,W-PR),clamp(b.y+t*b.vy,PR,H-PR));
 }else if(g.owner===0){
  const x=h.x+h.vx*m.lead,y=h.y+h.vy*m.lead;
  const cover=clamp((distance(h,p)-2.5)/6,0,1);
  // Cut across a run when goal-side, otherwise chase at full speed.
  const t=p.y<y?cover*(.18+.08*g.level):0;
  steer(a,p,x+(MID-x)*t,y*(1-t));
 }else{
  if(!a.lane)a.lane=Math.abs(p.x-MID)>1?Math.sign(p.x-MID):random()<.5?-1:1;
  const d=distance(h,p),ahead=h.y-p.y,space=H-p.y;
  // Look for either corner. Commit to one before striking, which gives
  // a moving defender a chance to block a real shot.
  const left=shotSpace(p,h,MID-2.15),right=shotSpace(p,h,MID+2.15);
  const rush=space<12.5+g.level*1.7&&d<3.1+g.level*.88&&ahead>0;
  if(g.held>.16&&Math.abs(p.x-MID)<space*.8+1.6&&
     (space<m.range&&(Math.max(left,right)>TOUCH+.1||d<2.8)||rush||space<3||g.held>4.8)){
   const sign=Math.abs(left-right)<.22?a.lane:left>right?-1:1;
   // After hitting a post, Pip plays subsequent attempts a little safer.
   const safety=Math.min(1,a.attempts++*.17);
   a.target=MID+sign*(2.15-safety*.41)+(random()*2-1)*m.error*(1-safety*.56);
   a.power=.65+g.level*.09+random()*.14;
   g.windup=m.prepare*(rush?.8:1);
   a.x=rush?a.lane*m.evade:0;a.y=rush?-.14:0;
   return;
  }
  // Draw the defender then cut away from their momentum. Keep a lane
  // long enough to make this readable instead of zig-zagging each tick.
  const close=space>3&&ahead>-.7&&ahead<7&&d<7.5;
  if(close&&Math.abs(h.x+h.vx*m.lead-p.x)>.55)a.lane=h.x+h.vx*m.lead>p.x?-1:1;
  if(p.x<2.3||p.x>W-2.3)a.lane=p.x<MID?1:-1;
  const offset=close?m.evade*4.9:space>m.range?1.8:0;
  const target=close?p.x+a.lane*offset:MID+a.lane*offset;
  steer(a,p,clamp(target,1.3,W-1.3),Math.min(H-PR,p.y+(close?2.75:5)));
 }
}
function run(p,x,y,speed){
 if(p.stun>0){p.stun=Math.max(0,p.stun-STEP);x=y=0;}
 const factor=speed/Math.max(1,Math.hypot(x,y));
 const dx=x*factor-p.vx,dy=y*factor-p.vy;
 const force=Math.min(1,STEP*42/(Math.hypot(dx,dy)||1));
 p.vx+=dx*force;p.vy+=dy*force;
 const v=Math.hypot(p.vx,p.vy);
 if(v>.25){p.dx=p.vx/v;p.dy=p.vy/v;}
 p.x=clamp(p.x+p.vx*STEP,PR,W-PR);
 p.y=clamp(p.y+p.vy*STEP,PR,H-PR);
}
function contest(g,emit){
 const [p,q]=g.players,d=distance(p,q);
 if(d>BODY)return;
 const nx=d?(q.x-p.x)/d:0,ny=d?(q.y-p.y)/d:-1;
 // Separate runners along their contact normal, including at a rail.
 const push=(BODY-d)/2;
 p.x=clamp(p.x-nx*push,PR,W-PR);p.y=clamp(p.y-ny*push,PR,H-PR);
 q.x=clamp(q.x+nx*push,PR,W-PR);q.y=clamp(q.y+ny*push,PR,H-PR);
 if(g.owner===null||g.shield>0)return;
 const side=1-g.owner;
 const defender=g.players[side],carrier=g.players[g.owner];
 if(defender.stun>0)return;
 const sign=side?1:-1;
 // The tackler needs to move into contact. Standing in front of a
 // dribbler still blocks them, but cannot take the ball for free.
 if((defender.vx*nx+defender.vy*ny)*sign>-.45)return;
 carrier.stun=.30;carrier.vx=-sign*nx*3.6;carrier.vy=-sign*ny*3.6;
 defender.vx*=.38;defender.vy*=.38;
 take(g,side,'tackle',emit);
}
function step(g,move,random,emit){
 g.time+=STEP;
 if(g.phase==='goal'){
  g.celebration-=STEP;
  if(g.celebration<=1e-9){
   if(!g.duration&&g.score[g.scorer]===3)finish(g);
   else{
    reset(g,1-g.scorer);
    if(g.duration)start(g);
   }
  }
  return;
 }
 g.shield=Math.max(0,g.shield-STEP);
 if(g.owner!==null)g.held+=STEP;
 if(g.windup>0){
  g.windup=Math.max(0,g.windup-STEP);
  const pip=g.players[1],x=g.ai.target-pip.x,y=H-pip.y;
  const d=Math.hypot(x,y);
  pip.dx=x/d;pip.dy=y/d;
  if(!g.windup)shoot(g,1,x,y,g.ai.power,emit);
 }else if((g.ai.think-=STEP)<=0)decide(g,random);
 run(g.players[0],move.x,move.y,g.owner===0?6.6:7.45);
 run(g.players[1],g.ai.x,g.ai.y,levels[g.level].speed*(g.owner===1?.88:1));
 contest(g,emit);
 if(g.owner===null)looseBall(g,emit);
 else dribble(g);
}
export function advance(g,dt,move,random=Math.random,emit=noop,elapsed=dt){
 if(g.phase==='ready'||g.phase==='over'||!(dt>0&&Number.isFinite(dt)&&elapsed>0&&Number.isFinite(elapsed)))return;
 // Aiming and difficulty only scale the physics. Simulate up to the
 // whistle, even on a slow frame, before comparing the final scores.
 if(g.duration){
  dt*=Math.min(1,g.remaining/elapsed);
  g.remaining=Math.max(0,g.remaining-elapsed);
  if(g.remaining<1e-8)g.remaining=0;
 }
 const control=Number.isFinite(move?.x)&&Number.isFinite(move?.y)?move:{x:0,y:0};
 g.remainder+=dt;
 while(g.remainder+1e-10>=STEP){
  g.remainder-=STEP;
  step(g,control,random,emit);
  if(g.phase==='ready'||g.phase==='over'){g.remainder=0;break;}
 }
 if(g.duration&&!g.remaining)finish(g);
}
