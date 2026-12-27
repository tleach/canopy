// Metres and seconds. The ball follows analytic flight segments. Slow play
// changes the clock, never the geometry or the height of the bounce.
export const HALF=.7625, END=1.37, NET=.1525, CONTACT=1.43, R=.023;
export const modes=[
 {name:'Easy',inbound:.40,outbound:.64,speed:1.37,react:.19,reach:.22,error:.175},
 {name:'Club',inbound:.55,outbound:.76,speed:1.83,react:.13,reach:.24,error:.112},
 {name:'Fast',inbound:.72,outbound:.88,speed:2.32,react:.095,reach:.255,error:.074}
];
const gravity=9.81,bounce=.87,friction=.94;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const signed=(v,dead)=>Math.sign(v)*clamp((Math.abs(v)-dead)/(1-dead),0,1);
export function begin(x,y,w,h){
 // Keep a full backswing possible with one thumb on a short display.
 const unit=clamp(Math.min(w*.275,h*.175),52,116);
 return {x,y,low:y,pivot:x,unit,dx:0,dy:0,up:0};
}
export function trace(g,x,y){
 if(y>g.low){g.low=y;g.pivot=x;}
 g.dx=x-g.pivot;g.dy=g.low-g.y;g.up=g.low-y;
 return readStroke(g);
}
export function readStroke(g){
 const {dy,dx,up,pivot,x,unit}=g,draw=dy/unit;
 const pulled=draw>=.16;
 const forward=up>=Math.max(15,unit*.21);
 const ratio=forward?dx/Math.max(up,unit*.48):0;
 const aim=signed(ratio/.87,.07);
 const spin=pulled?signed((pivot-x)/(.78*unit),.105):0;
 const power=pulled?clamp(.19+.81*draw,0,1):clamp(.31+.18*up/unit,.36,.73);
 return {aim,spin,power,ready:forward||draw>=.31,forward,pulled};
}

export function server([a,b]){
 return Math.min(a,b)>=6?(a+b)%2:Math.floor((a+b)/2)%2;
}
export function finished([a,b]){return Math.max(a,b)>=7&&Math.abs(a-b)>=2;}
export const rest=side=>({x:side?.12:-.12,y:.29,z:side?-CONTACT:CONTACT});

function evaluate(s,t){
 return {x:s.x+t*(s.vx+.5*s.ax*t),y:s.y+t*(s.vy-.5*gravity*t),z:s.z+t*s.vz};
}
export function sample(f,t){
 const segment=f.segments.find(s=>t<=s.end)||f.segments.at(-1);
 return evaluate(segment,Math.max(0,t-segment.start));
}
// Pick a shot line from the aim. Side spin curves the flight, then takes
// a kick off the rubberised surface. A serve touches each half in turn.
export function flight(side,origin,stroke,serve=false){
 const dir=side?1:-1,p=clamp(stroke.power,0,1),spin=clamp(stroke.spin,-1,1);
 const landX=stroke.aim*(.51+.16*p)+spin*(serve?.085:.115);
 const speed=serve?3.49+.94*p:(CONTACT+.69+.35*p)/(.55-.17*p);
 const t1=serve?.17:.55-.17*p;
 const vy=(R-origin.y)/t1+gravity*t1/2;
 const t2=2*(gravity*t1-vy)*bounce/gravity;
 const targetT=t1+(serve?t2:0);
 const ax=1.85*spin;
 // Solve the initial lateral velocity, accounting for the first bounce
 // on a serve. The curved path and the target marker use the same solution.
 const vx=(landX-origin.x-.5*ax*targetT**2-(serve?spin*.19*t2:0))/targetT;
 const segments=[],events=[];
 let s={...origin,vx,vy,vz:dir*speed,ax,start:0};
 let fail=null,landing=null;
 for(let i=0;i<=(serve?2:1);i++){
  const last=i===(serve?2:1);
  const dt=last?(dir*CONTACT-s.z)/s.vz:i===0?t1:t2;
  const net=-s.z/s.vz;
  if(net>=0&&net<dt&&evaluate(s,net).y<NET+R){
   s.end=s.start+net;segments.push(s);fail='net';break;
  }
  s.end=s.start+dt;segments.push(s);
  if(last)break;
  const pos=evaluate(s,dt);
  pos.y=R;
  const half=serve&&i===0?-dir:dir;
  if(i===(serve?1:0))landing={...pos,t:s.end};
  if(Math.abs(pos.z)>END||pos.z*half<=0||Math.abs(pos.x)>HALF){
   fail='out';break;
  }
  events.push({...pos,t:s.end});
  s={...pos,ax,vx:s.vx+ax*dt+spin*.19,vy:(gravity*dt-s.vy)*bounce,vz:s.vz*friction,start:s.end};
 }
 const duration=segments.at(-1).end;
 const f={side,serve,stroke:{...stroke},segments,events,landing,fail,duration};
 f.end=sample(f,duration);
 return f;
}
export function newMatch(mode=0,record=0){
 return {mode,record,score:[0,0],best:0,rally:0,phase:'ready',time:0,age:0,ball:rest(0),
  plan:null,pending:null,stroke:null,bot:0,player:-.12,winner:null,reason:'',hits:[-10,-10],lastBounce:null};
}
export const checkpoint=g=>({mode:g.mode,record:g.record,best:g.best,score:g.score.slice()});
export function restore(data){
 if(!data||![0,1,2].includes(data.mode)||!Array.isArray(data.score)||data.score.length!==2||
    ![data.best,data.record,...data.score].every(x=>Number.isSafeInteger(x)&&x>=0&&x<1000000)||
    data.best>data.record)return newMatch();
 const g=newMatch(data.mode,data.record);
 g.score=data.score.slice();g.best=data.best;g.ball=rest(server(g.score));
 if(finished(g.score)){g.phase='over';g.winner=g.score[0]>g.score[1]?0:1;}
 return g;
}
function travel(a,b,amount){return a+clamp(b-a,-amount,amount);}
function computer(g,random,serve){
 const level=g.mode;
 const aim=(random()*2-1)*(.56+.095*level);
 return {aim,spin:(random()*2-1)*(.28+.17*level),power:.30+.10*level+random()*(serve?.21:.31)};
}
function launch(g,side,stroke,serve,random,emit){
 g.phase='flight';g.age=0;g.rally++;
 g.hits[side]=g.time;
 g.plan=flight(side,g.ball,stroke,serve);
 // Keep fair returns reachable by the tracking bat, even after a
 // cross-court attack. Deliberate computer errors still fly wide.
 if(side&&!g.plan.fail&&Math.abs(g.plan.end.x)>.68){
  const corrected={...stroke,aim:stroke.aim-(g.plan.end.x-clamp(g.plan.end.x,-.67,.67))/.78};
  g.plan=flight(side,g.ball,corrected,serve);
 }
 const mode=modes[g.mode];
 g.rate=side?mode.inbound:mode.outbound;
 if(side&&g.mode>0&&!serve)g.rate*=1+Math.min(.26,g.rally*.016);
 if(!side)g.pending=null;
 if(!side){
  g.player=g.ball.x;
  const distance=Math.abs(g.bot-g.plan.end.x);
  g.challenge=distance*.46+Math.abs(stroke.spin)*.29+stroke.power*.26;
  g.reaction=mode.react+Math.abs(stroke.spin)*(.09-g.mode*.025)+random()*.055;
 }
 emit(side?'rival':'bat',Math.round(stroke.power*6));
}
export function serve(g,stroke){
 if(g.phase!=='ready'||!server(g.score)&&!stroke)return false;
 const side=server(g.score);
 g.phase='toss';g.rally=0;g.age=0;g.winner=null;g.reason='';
 g.stroke=side?null:{...stroke};
 g.lastBounce=null;
 return true;
}
export function receiving(g){
 return g.phase==='flight'&&!!g.plan.side&&!g.plan.fail;
}
export function canQueue(g){
 return receiving(g)||g.phase==='flight'&&!g.plan.side&&!g.plan.fail&&remaining(g)<.18;
}
export function remaining(g){
 if(g.phase!=='flight')return 0;
 return Math.max(0,g.plan.duration/g.rate-g.age);
}
export function queue(g,stroke){
 if(!canQueue(g)||!stroke)return false;
 g.pending={...stroke};return true;
}
function point(g,winner,reason,emit){
 g.score[winner]++;
 // Count paddle contacts, including the serve, but exclude a faulting shot.
 const length=g.rally-(reason==='out'||reason==='net'?1:0);
 g.best=Math.max(g.best,length);g.record=Math.max(g.record,g.best);
 g.phase=finished(g.score)?'over':'point';
 g.reason=reason;g.winner=winner;g.age=0;g.pending=null;
 emit(winner?'error':g.phase==='over'?'win':'point');
}
export function advance(g,dt,random=Math.random,emit=()=>{}){
 if(!(dt>0&&Number.isFinite(dt)))return;
 const mode=modes[g.mode];
 // Split at exact contacts, so a slow frame cannot skip a bounce or
 // give the computer extra travel. There is no accumulated Euler error.
 while(dt>1e-9){
  if(g.phase==='ready'||g.phase==='over'){g.time+=dt;return;}
  const duration=g.phase==='flight'?g.plan.duration/g.rate:g.phase==='toss'?.42:1.22;
  const step=Math.min(dt,Math.max(0,duration-g.age));
  const before=g.age;
  g.time+=step;g.age+=step;dt-=step;
  const done=g.age>=duration-1e-9;
  if(g.phase==='point'){
   if(done){
    g.phase='ready';g.age=0;g.bot=0;g.player=-.12;
    g.plan=g.stroke=null;g.ball=rest(server(g.score));
   }
   continue;
  }
  if(g.phase==='toss'){
   const side=server(g.score),u=g.age/duration;
   g.ball={...rest(side),y:.29+.74*u*(1-u)};
   if(done)launch(g,side,side?computer(g,random,true):g.stroke,true,random,emit);
   continue;
  }
  const f=g.plan,t=Math.min(f.duration,g.age*g.rate);
  for(const b of f.events)if(b.t>before*g.rate+1e-9&&b.t<=t+1e-9){
   g.lastBounce={...b,at:g.time-(t-b.t)/g.rate};emit('bounce',Math.round(f.stroke.power*6));
  }
  g.ball=sample(f,t);
  if(f.side){
   g.bot=travel(g.bot,0,.44*step);
   g.player=travel(g.player,f.end.x,2.8*step);
  }else{
   const elapsed=Math.max(0,g.age-Math.max(before,g.reaction));
   g.bot=travel(g.bot,f.end.x,mode.speed*elapsed);
   g.player=travel(g.player,0,.59*step);
  }
  if(!done)continue;
  if(f.fail){if(f.fail==='net')emit('net',0);point(g,1-f.side,f.fail,emit);continue;}
  if(!f.side){
   const reach=mode.reach+Number(f.serve)*.19;
   if(Math.abs(g.bot-g.ball.x)>reach){point(g,0,'passed',emit);continue;}
   g.bot=g.ball.x;
   const shot=computer(g,random,false);
   // A stretched opponent can mistime the return. Play the actual wide
   // shot so that a fault is visible. Opening exchanges are protected.
   if(g.rally>1&&random()<mode.error*(.32+g.challenge*1.48+Math.min(2.4,g.rally*.068))){
    shot.aim=shot.aim<0?-1.73:1.73;
   }
   launch(g,1,shot,false,random,emit);
  }else if(g.pending){
   launch(g,0,g.pending,false,random,emit);
  }else point(g,1,'missed',emit);
 }
}
