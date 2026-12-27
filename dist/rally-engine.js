// Metres and seconds. The ball follows analytic flight segments. Slow play
// changes the clock, never the geometry or the height of the bounce.
export const HALF=.7625, END=1.37, NET=.1525, CONTACT=1.43, R=.023;
// Lead is the number of seconds before the near bounce that the swing opens.
// The player can still hit from the bounce up to bat contact.
export const modes=[
 {name:'Easy',inbound:.40,outbound:.64,speed:1.37,react:.19,reach:.22,error:.175,lead:Infinity},
 {name:'Club',inbound:.54,outbound:.78,speed:1.62,react:.14,reach:.21,error:.108,lead:.50,low:.37,high:.98,width:.70},
 {name:'Fast',inbound:.68,outbound:.88,speed:2.07,react:.115,reach:.22,error:.071,lead:.345,low:.39,high:.925,width:.80,hook:.135,spin:.05,recovery:.39,set:.68},
 {name:'Pro',inbound:.77,outbound:.94,speed:2.38,react:.093,reach:.22,error:.043,lead:.19,low:.405,high:.88,width:.85,hook:.24,spin:.14,recovery:.65,set:.74},
 {name:'Ace',inbound:.85,outbound:1,speed:2.72,react:.075,reach:.23,error:.028,lead:.139,low:.42,high:.84,width:.90,hook:.36,spin:.21,recovery:.86,set:.79}
];
const gravity=9.81,bounce=.87,friction=.94,wing=1.12;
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
// Find the speed that would just graze the net on the downward arc.
// Slower shots drop into the mesh. Drives above the power band travel
// past the baseline before they reach table height.
function drive(mode,serve,origin,t1,t2,vy,p,early){
 const rise=serve?(gravity*t1-vy)*bounce:vy;
 const drop=serve?NET:NET+R-origin.y;
 const crossing=(rise+Math.sqrt(Math.max(0,rise*rise-2*gravity*drop)))/gravity;
 const toNet=CONTACT/(serve?t1+friction*crossing:crossing);
 const travel=serve?t1+friction*t2:t1;
 const baseline=(CONTACT+END)/travel;
 const normal=(CONTACT+.73+.35*p)/travel;
 // Keep a mishit above the surface until it reaches the mesh. A playable
 // serve needs enough forward speed to reach Pip before a third bounce.
 if(early||p<mode.low)return (toNet+CONTACT/travel)*.5;
 if(p<.49){
  const short=(CONTACT+.57)/travel;
  return short+(normal-short)*(p-mode.low)/(.49-mode.low);
 }
 const scale=(p-.49)/(mode.high-.49);
 return Math.min((CONTACT+END+.30)/travel,normal+(baseline-normal)*scale**4);
}
export function flight(side,origin,stroke,serve=false,level=0){
 const dir=side?1:-1,p=clamp(stroke.power,0,1),spin=clamp(stroke.spin,-1,1);
 const mode=modes[level],manual=level>0&&!side;
 const width=manual?mode.width+.15*(p-.52):.51+.16*p;
 const lateral=stroke.aim*width+spin*(manual?.165:serve?.085:.115)+(stroke.drift||0);
 // Keep even a heavy sidespin miss visible just outside the sideline.
 const landX=clamp(lateral,-wing,wing);
 const t1=serve?.17:.55-.17*p;
 const vy=(R-origin.y)/t1+gravity*t1/2;
 const t2=2*(gravity*t1-vy)*bounce/gravity;
 const speed=manual?drive(mode,serve,origin,t1,t2,vy,p,stroke.early):
  serve?3.49+.94*p:(CONTACT+.69+.35*p)/t1;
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
  if(Math.abs(pos.z)>END+1e-9||pos.z*half<=0||Math.abs(pos.x)>HALF){
   fail=Math.abs(pos.z)>END+1e-9?'long':'out';break;
  }
  events.push({...pos,t:s.end});
  s={...pos,ax,vx:s.vx+ax*dt+spin*.19,vy:(gravity*dt-s.vy)*bounce,vz:s.vz*friction,start:s.end};
 }
 const duration=segments.at(-1).end;
 const f={side,serve,stroke:{...stroke},segments,events,landing,fail,duration};
 f.end=sample(f,duration);
 if(fail==='net')f.landing={...f.end,t:duration};
 return f;
}
export function newMatch(mode=0,record=0,wins=[]){
 return {mode,record,wins:modes.map((_,i)=>Number.isSafeInteger(wins?.[i])&&wins[i]>=0?wins[i]:0),score:[0,0],best:0,rally:0,phase:'ready',time:0,age:0,ball:rest(0),
  plan:null,pending:null,stroke:null,bot:0,player:-.12,winner:null,reason:'',hits:[-10,-10],lastBounce:null};
}
export const checkpoint=g=>({mode:g.mode,record:g.record,wins:g.wins.slice(),best:g.best,score:g.score.slice()});
export function restore(data){
 if(!data||!Number.isInteger(data.mode)||!modes[data.mode]||!Array.isArray(data.score)||data.score.length!==2||
    ![data.best,data.record,...data.score].every(x=>Number.isSafeInteger(x)&&x>=0&&x<1000000)||
    data.best>data.record)return newMatch();
 const g=newMatch(data.mode,data.record,data.wins);
 g.score=data.score.slice();g.best=data.best;g.ball=rest(server(g.score));
 if(finished(g.score)){g.phase='over';g.winner=g.score[0]>g.score[1]?0:1;}
 return g;
}
function travel(a,b,amount){return a+clamp(b-a,-amount,amount);}
function computer(g,random,serve){
 const level=g.mode,mode=modes[level];
 if(level<2){
  const aim=(random()*2-1)*(.56+.095*level);
  return {aim,spin:(random()*2-1)*(.28+.17*level),power:level===1?.29+random()*(serve?.38:.49):.30+random()*(serve?.21:.31)};
 }
 // When given time on the same line, Pip can load up a hooking shot.
 // Attacking the open side forces a softer defensive reply instead.
 const set=!serve&&g.stretch<mode.set;
 const hook=set&&(g.repeat>=2||random()<mode.hook);
 const direction=random()<.5?-1:1;
 const spin=hook?direction:(random()*2-1)*(.24+.11*level);
 const aim=(random()<.6&&Math.abs(g.player)>.22?-Math.sign(g.player):direction)*(.21+random()*.57);
 const slow=!serve&&!hook&&(g.stretch>.82||random()<.19);
 const power=serve?.38+random()*.36:hook?.59+random()*.14:slow?.23+random()*.22:
  .47+.045*level+random()*.24+(set?.05:0);
 return {aim,spin,power,hook};
}
function launch(g,side,stroke,serve,random,emit){
 g.phase='flight';g.age=0;g.rally++;
 g.hits[side]=g.time;
 g.plan=flight(side,g.ball,stroke,serve,g.mode);
 // Keep fair returns reachable by the tracking bat, even after a
 // cross-court attack. Deliberate computer errors still fly wide.
 if(side&&!g.plan.fail&&Math.abs(g.plan.end.x)>.68){
  const corrected={...stroke,aim:stroke.aim-(g.plan.end.x-clamp(g.plan.end.x,-.67,.67))/.78};
  g.plan=flight(side,g.ball,corrected,serve);
 }
 const mode=modes[g.mode];
 g.rate=side?mode.inbound:mode.outbound;
 if(side&&g.mode>0&&!serve)g.rate*=1+Math.min(.21,g.rally*.015);
 if(stroke.hook)g.rate*=.91;
 if(!side){
  g.pending=null;
  g.player=g.ball.x;
  const distance=Math.abs(g.bot-g.plan.end.x);
  g.challenge=distance*.46+Math.abs(stroke.spin)*.29+stroke.power*.26;
  g.reaction=mode.react+Math.abs(stroke.spin)*Math.max(.025,.09-g.mode*.025)+random()*.055;
  // Track placement within the current point, never between matches.
  const x=g.plan.landing?.x||0;
  // Pip recovers towards a likely target when a pattern emerges.
  const predictable=Math.abs(x)<.27||Math.abs(x-g.lastX)<.24;
  const switched=g.lastX*x<-.09;
  g.switches=switched?g.switches+1:0;
  g.repeat=predictable?g.repeat+1:0;
  g.lastX=x;
  g.cover=g.mode>=3&&g.switches>=2?-Math.sign(x)*.47:
    g.mode>=2&&g.repeat>=1?x*.63:0;
  // Long exchanges take their toll on lateral movement. A well-placed
  // drive into space can put the ball beyond Pip’s reach.
  const fatigue=g.mode<2?0:clamp((g.rally-6)/24,0,.67);
  g.speed=mode.speed*(1-fatigue);
  const reach=g.speed*Math.max(0,g.plan.duration/g.rate-g.reaction)+mode.reach;
  g.stretch=distance/reach;
 }
 emit(side?'rival':'bat',Math.round(stroke.power*6));
}
export function serve(g,stroke){
 if(g.phase!=='ready'||!server(g.score)&&!stroke)return false;
 const side=server(g.score);
 g.phase='toss';g.rally=0;g.age=0;g.winner=null;g.reason='';
 g.stroke=side?null:{...stroke};
 g.speed=modes[g.mode].speed;g.stretch=0;
 g.lastBounce=null;g.repeat=0;g.lastX=0;g.switches=0;g.cover=0;
 return true;
}
export function receiving(g){
 return g.phase==='flight'&&!!g.plan.side&&!g.plan.fail;
}
export function canQueue(g){
 if(receiving(g))return !g.mode||!g.pending;
 return !g.mode&&g.phase==='flight'&&!g.plan.side&&!g.plan.fail&&remaining(g)<.18;
}
export function remaining(g){
 if(g.phase!=='flight')return 0;
 return Math.max(0,g.plan.duration/g.rate-g.age);
}
// Shared clock and shot calculation for input, the timing meter and both
// renderers. A released stroke keeps the timing and spin it had on release.
export function timing(g){
 if(!receiving(g))return null;
 const duration=g.plan.duration/g.rate;
 const bounceAt=g.plan.landing.t/g.rate;
 const open=Math.max(0,bounceAt-modes[g.mode].lead);
 return {start:open/duration,bounce:bounceAt/duration,progress:g.age/duration,
  early:g.age<open,hook:g.plan.stroke.hook?Math.sign(g.plan.stroke.spin):0};
}
function prepare(g,stroke){
 if(!g.mode||!receiving(g))return {...stroke};
 const {early,hook}=timing(g);
 // A heavy hook carries a neutral return just beyond the sideline.
 const drift=hook?hook*(HALF+.12):g.plan.stroke.spin*(modes[g.mode].spin||0);
 return {...stroke,early,drift,hooked:!!hook};
}
export function preview(g,stroke){
 if(!stroke)return null;
 const serve=g.phase==='ready'&&!server(g.score);
 if(!serve&&!receiving(g))return null;
 const shot=stroke===g.pending?stroke:prepare(g,stroke);
 return flight(0,serve?rest(0):g.plan.end,shot,serve,g.mode);
}
export function queue(g,stroke){
 if(!canQueue(g)||!stroke)return false;
 g.pending=prepare(g,stroke);return true;
}
function point(g,winner,reason,emit){
 g.score[winner]++;
 // Count paddle contacts, including the serve, but exclude a faulting shot.
 const length=g.rally-Number(!!g.plan.fail);
 g.best=Math.max(g.best,length);g.record=Math.max(g.record,g.best);
 g.phase=finished(g.score)?'over':'point';
 if(!winner&&g.phase==='over')g.wins[g.mode]++;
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
   const recovery=mode.recovery??.44;
   g.bot=travel(g.bot,g.cover,recovery*step*g.speed/mode.speed);
   g.player=travel(g.player,f.end.x,2.8*step);
  }else{
   const elapsed=Math.max(0,g.age-Math.max(before,g.reaction));
   g.bot=travel(g.bot,clamp(f.end.x,-wing,wing),g.speed*elapsed);
   g.player=travel(g.player,0,.59*step);
  }
  if(!done)continue;
  if(f.fail){if(f.fail==='net')emit('net',0);point(g,1-f.side,f.fail,emit);continue;}
  if(!f.side){
   const reach=mode.reach+Number(f.serve)*.19;
   if(Math.abs(g.ball.x)>wing||Math.abs(g.bot-g.ball.x)>reach){point(g,0,'passed',emit);continue;}
   g.bot=g.ball.x;
   const shot=computer(g,random,false);
   // A stretched opponent can mistime the return. Play the actual wide
   // shot so that a fault is visible. Opening exchanges are protected.
   const risk=g.mode<2?.32+g.challenge*1.48+Math.min(2.4,g.rally*.068):
    .24+g.stretch**2*2.5+Math.abs(f.stroke.spin)*.55+Math.max(0,f.stroke.power-.55)+Math.max(0,g.rally-18)*.19;
   if(g.rally>1&&random()<mode.error*risk){
    shot.aim=shot.aim<0?-1.86:1.86;
    shot.hook=false;
   }
   launch(g,1,shot,false,random,emit);
  }else if(g.pending){
   launch(g,0,g.pending,false,random,emit);
  }else point(g,1,'missed',emit);
 }
}
