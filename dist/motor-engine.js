// Motor Racers. Metres along the centre line, metres to the right, seconds.
// The fixed clock runs independently of the camera, refresh rate and touch UI.
import {tracks,HALF,curve} from './motor-tracks.js';

const DT=1/60, EDGE=HALF-.45, LIMIT=HALF+1.25;
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const approach=(x,goal,step)=>x+clamp(goal-x,-step,step);
const valid=(x,lo,hi)=>Number.isFinite(x)&&x>=lo&&x<=hi;
const int=(x,lo,hi)=>Number.isInteger(x)&&valid(x,lo,hi);
const riders=['pip','ted','winston','clover'];
const items=['pulse','star','slick'];
const timers=['boost','cooldown','stun','shield','pulse','bump','delay','wait','recover'];
const wrap=(x,len)=>x-Math.round(x/len)*len;
const cycle=(x,len)=>((x%len)+len)%len;
const maxSpeed=gear=>21+3*gear;
function random(s){
 s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;
 return s.seed/4294967296;
}
function bike(id,i){
 return {id,d:[-10,-5,-2,-2][i],x:[0,0,-3.2,3.2][i],speed:0,vx:0,lean:0,
  boost:0,cooldown:0,shield:0,pulse:0,stun:0,recover:0,item:null,bump:0,delay:0,wait:0,
  offroad:false,finish:null};
}
function boxes(track){
 const rows=[[0,-4,4],[-2.5,2.5],[-4,0],[4,0],[-3.7,3.7],[0,4,-4],[2.4,-2.4]];
 const count=5+track,len=tracks[track].length;
 return rows.slice(0,count).flatMap((row,j)=>row.map(x=>({d:(j+.64)*len/count,x,cooldown:0})));
}

export function create(settings={},seed=Math.random()*4294967296){
 const rider=riders.slice(0,3).includes(settings.rider)?settings.rider:'pip';
 const track=int(settings.track,0,tracks.length-1)?settings.track:0;
 const gear=int(settings.gear,1,6)?settings.gear:2;
 const laps=int(settings.laps,3,7)?settings.laps:3;
 const s={version:1,rider,track,gear,laps,seed:seed>>>0,phase:'countdown',countdown:3,
  time:0,carry:0,pendingBoost:false,pendingUse:false,
  bikes:[],pickups:boxes(track),slicks:[]};
 const ids=riders.filter(id=>id!==rider);
 for(let i=2;i>0;i--){
  const j=Math.floor(random(s)*(i+1));
  [ids[i],ids[j]]=[ids[j],ids[i]];
 }
 s.bikes=[rider,...ids].map(bike);
 for(const b of s.bikes.slice(1))b.delay=1.2+random(s)*2.8;
 s.bikes[1].delay=random(s)*.55;
 return s;
}

// Interpolate all finishes in a tick before awarding places, including a
// near tie on a low refresh-rate phone. Coasting never changes a result.
export function position(s,index=0){
 const me=s.bikes[index];
 return 1+s.bikes.reduce((ahead,b,i)=>{
  if(b===me)return ahead;
  const delta=me.finish!==null||b.finish!==null
   ? (me.finish??Infinity)-(b.finish??Infinity) : b.d-me.d;
  return ahead+Number(delta>0||(delta===0&&i<index));
 },0);
}
function hit(s,i,source,events){
 const b=s.bikes[i];
 if(b.shield){
  events.push({type:'block',i,source});
 }else if(!b.recover){
  b.speed*=.80-.02*s.gear;
  b.stun=.32+.024*s.gear;
  b.recover=2.15-.18*s.gear;
  b.boost=0;
  events.push({type:'hit',i,source});
 }
}
function useItem(s,i,events){
 const b=s.bikes[i],type=b.item,len=tracks[s.track].length;
 if(!type||b.stun)return;
 b.item=null;
 events.push({type,i});
 if(type==='star')b.shield=6;
 if(type==='slick')s.slicks.push({owner:i,d:cycle(b.d-2.2,len),x:b.x,life:10});
 if(type==='pulse'){
  b.pulse=.55;
  s.bikes.forEach((other,j)=>{
   if(j!==i&&other.finish===null&&Math.hypot(wrap(other.d-b.d,len),other.x-b.x)<=20)hit(s,j,i,events);
  });
 }
}
function boost(s,i,events){
 const b=s.bikes[i];
 if(b.cooldown||b.stun)return;
 b.boost=2;
 b.cooldown=12;
 b.speed+=maxSpeed(s.gear)*.22;
 events.push({type:'boost',i});
}

// Bots take an inside line on bends, look for free pickups and choose a side
// when they catch a slower rider. They accelerate, slide and collide like us.
function bot(s,i,bend,events){
 const b=s.bikes[i],len=tracks[s.track].length,skill=(s.gear-1)/5;
 const lane=[0,.1,-2.6,2.6][i];
 const wave=Math.sin(b.d*.046+i*4);
 const lead=curve(s.track,b.d+6+b.speed*.3);
 let target=lane*.64+clamp(lead*63,-2.3,2.3)+wave*(1.8-1.3*skill);
 let nearest=15+skill*14;
 if(!b.item){
  for(const box of s.pickups){
   const gap=wrap(box.d-b.d,len);
   const cost=gap+.9*Math.abs(box.x-b.x);
   if(!box.cooldown&&gap>0&&cost<nearest&&Math.abs(box.x-lane)<(2.2+skill*2)){
    nearest=cost;target=box.x;
   }
  }
 }
 let pulse=false,trap=false;
 for(const other of s.bikes){
  if(other===b||other.finish!==null)continue;
  const gap=wrap(other.d-b.d,len);
  if(gap>2-10*skill&&gap<8+9*skill)pulse=true;
  if(gap<-3&&gap>-30)trap=true;
  if(gap>=0&&gap<10&&Math.abs(other.x-target)<1.85&&b.speed>other.speed-.75){
   const side=other.x>3.3?-1:other.x< -3.3?1:b.x<other.x?-1:1;
   target=other.x+side*2.25;
  }
 }
 if(skill>.35)for(const oil of s.slicks){
  const gap=wrap(oil.d-b.d,len);
  if(oil.owner!==i&&gap>0&&gap<16&&Math.abs(oil.x-target)<2)
   target=oil.x+(oil.x>0?-2.6:2.6);
 }
 if(b.item&&!b.wait&&!b.stun&&(b.item==='star'||(b.item==='pulse'?pulse:trap))){
  useItem(s,i,events);
 }
 if(!b.delay&&!b.cooldown&&!b.stun&&Math.abs(b.x)<5&&Math.abs(lead)<.035){
  boost(s,i,events);
  b.delay=12+(1-skill)*(1+random(s)*6)+random(s)*.9;
 }
 return clamp((target-b.x)*(.23+.11*skill)+bend*(.58+.38*skill),-1,1);
}

function drive(s,i,input,events){
 const b=s.bikes[i],vmax=maxSpeed(s.gear),len=tracks[s.track].length;
 if(b.finish!==null){
  b.d+=b.speed*DT;
  b.speed=Math.max(0,b.speed-16*DT);
  b.lean*=.9;
  return;
 }
 const k=curve(s.track,b.d),skill=(s.gear-1)/5;
 // Centrifugal drift increases with speed. Even the sharpest turn leaves
 // some steering in reserve. A lift of the throttle tightens the line.
 const rate=b.speed/vmax;
 const bend=clamp(k*(10+10*skill)*rate,-.78,.78);
 let steer=input.steer;
 if(i)steer=bot(s,i,bend,events);
 const gas=(i||input.gas||b.boost)&&!b.stun;
 if(b.stun)steer=0;
 // Trailing riders take more risks. The effect is gradual, modest, and
 // fades on the final straight so a good boost can decide a close race.
 const gap=s.bikes[0].d-b.d;
 const pull=clamp((-gap-4)/45,0,1)*(.075-.048*skill);
 const push=clamp((gap-6)/36,0,1)*(.22-.112*skill)*clamp((len*s.laps-b.d)/110,0,1)-pull;
 const pace=i ? (.855+.127*skill-[0,0,.017,.033][i]+push+.018*Math.sin(.65*s.time+3*i)) : 1;
 const corner=1-Math.min(.10,Math.abs(k)*1.6);
 const shoulder=clamp((Math.abs(b.x)-EDGE)/(LIMIT-EDGE),0,1);
 const top=vmax*pace*corner*(b.boost?1.38:1)*(shoulder>0?.86-.36*shoulder:1);
 const accel=b.boost?32:12+vmax*.22;
 b.speed=approach(b.speed,gas?top:0,(gas&&b.speed<top?accel:shoulder>0?26:16)*DT);
 const grip=Math.min(1,b.speed/5);
 const lateral=(7+b.speed*.145)*grip;
 const target=(steer-bend-.34*shoulder*Math.sign(b.x))*lateral;
 b.vx+=(target-b.vx)*(1-Math.exp(-DT*9));
 b.x=clamp(b.x+b.vx*DT,-LIMIT,LIMIT);
 if(Math.abs(b.x)===LIMIT&&b.vx*b.x>0)b.vx=0;
 b.lean+=(clamp(steer*.76*grip+bend*.6,-1,1)-b.lean)*.15;
 if(!b.offroad&&Math.abs(b.x)>EDGE){
  b.offroad=true;
  events.push({type:'offroad',i});
 }else if(Math.abs(b.x)<EDGE-.2)b.offroad=false;
 // Shorten the inside line and charge a little speed for weaving.
 const advance=b.speed*DT*(1+clamp(k*b.x*.62,-.085,.085)-.045*steer*steer);
 const old=b.d;
 b.d+=advance;
 if(b.d>=len*s.laps){
  b.finish=s.time-(b.d-len*s.laps)/advance*DT;
  b.boost=b.pulse=b.stun=b.shield=0;
 }else if(!i&&old>=0&&Math.floor(b.d/len)>Math.floor(old/len)){
  events.push({type:'lap',lap:1+Math.floor(b.d/len)});
 }
}

function contacts(s,events){
 const len=tracks[s.track].length;
 for(let i=0;i<s.bikes.length;i++){
  const b=s.bikes[i];
  if(b.finish!==null)continue;
  for(let j=i+1;j<s.bikes.length;j++){
   const other=s.bikes[j],gap=wrap(other.d-b.d,len),dx=other.x-b.x;
   if(other.finish!==null||Math.abs(gap)>2.1||Math.abs(dx)>1.34)continue;
   const overlap=1.34*Math.sqrt(1-(gap/2.1)**2)-Math.abs(dx);
   if(overlap<=0)continue;
   const sign=dx<0?-1:1;
   b.x=clamp(b.x-sign*overlap*.5,-LIMIT,LIMIT);
   other.x=clamp(other.x+sign*overlap*.5,-LIMIT,LIMIT);
   if(!b.bump&&!other.bump){
    b.vx-=2*sign;other.vx+=2*sign;
    b.bump=other.bump=.48;
    events.push({type:'bump',i,j});
   }
  }
  for(const oil of s.slicks){
   if(oil.owner===i||!oil.life||Math.abs(wrap(oil.d-b.d,len))>1.45||Math.abs(oil.x-b.x)>1.34)continue;
   oil.life=0;
   hit(s,i,oil.owner,events);
  }
  if(!b.item)for(const box of s.pickups){
   if(box.cooldown||Math.abs(b.x-box.x)>1.3||Math.abs(wrap(box.d-b.d,len))>1.2)continue;
   box.cooldown=2.4;
   b.item=items[Math.floor(3*random(s))];
   if(i)b.wait=.65+(6-s.gear)*.25+random(s)*1.2;
   events.push({type:'pickup',i,item:b.item});
   break;
  }
 }
}

function tick(s,input,events){
 if(s.phase==='countdown'){
  const before=Math.ceil(s.countdown);
  s.countdown=Math.max(0,Math.round(s.countdown*60-1)/60);
  if(!s.countdown){
   s.phase='race';
   events.push({type:'go'});
  }else if(Math.ceil(s.countdown)<before)events.push({type:'count',n:before-1});
  return;
 }
 s.time+=DT;
 for(const p of s.pickups)if(p.cooldown)p.cooldown=Math.max(0,p.cooldown-DT-1e-12);
 for(let j=s.slicks.length-1;j>=0;j--)if((s.slicks[j].life-=DT)<=0)s.slicks.splice(j,1);
 for(const [i,b] of s.bikes.entries()){
  for(const key of timers)if(b[key]){
   b[key]=b[key]<=DT+1e-10?0:b[key]-DT;
   if(!i&&key==='cooldown'&&!b[key])events.push({type:'recharged',i});
  }
 }
 if(s.pendingUse)useItem(s,0,events);
 if(s.pendingBoost)boost(s,0,events);
 s.pendingBoost=s.pendingUse=false;
 const crossed=[];
 for(let i=0;i<s.bikes.length;i++){
  const b=s.bikes[i],racing=b.finish===null;
  drive(s,i,input,events);
  if(racing&&b.finish!==null)crossed.push(i);
 }
 contacts(s,events);
 if(crossed.length){
  crossed.sort((a,b)=>s.bikes[a].finish-s.bikes[b].finish);
  for(const i of crossed)events.push({type:'cross',i,rank:position(s,i)});
  if(s.bikes[0].finish!==null){
   s.phase='finish';
   s.time=s.bikes[0].finish;
   s.carry=0;
   events.push({type:'finish',rank:position(s)});
  }
 }
}

export function step(s,seconds,input={}){
 const events=[];
 if(s.phase==='finish'||!Number.isFinite(seconds)||seconds<=0)return events;
 if(s.phase==='race'){
  if(input.use)s.pendingUse=true;
  if(input.boost)s.pendingBoost=true;
 }
 const controls={gas:!!input.gas,steer:Number.isFinite(input.steer)?clamp(input.steer,-1,1):0};
 s.carry+=Math.min(seconds,4);
 while(s.carry+1e-10>=DT&&s.phase!=='finish'){
  s.carry-=DT;
  tick(s,controls,events);
 }
 if(s.carry<1e-10)s.carry=0;
 return events;
}

// Only restore recognised fields; never trust saved array lengths, vectors,
// IDs or arbitrary object properties. Timers are race time, not wall time.
export function restore(p){
 if(!p||p.version!==1||!int(p.seed,0,4294967295)||!int(p.gear,1,6)||
    !int(p.track,0,tracks.length-1)||!int(p.laps,3,7)||!riders.slice(0,3).includes(p.rider)||
    !['countdown','race','finish'].includes(p.phase)||!valid(p.countdown,0,3)||
    !valid(p.time,0,86400)||!valid(p.carry,0,DT)||typeof p.pendingBoost!=='boolean'||
    typeof p.pendingUse!=='boolean'||(p.phase==='countdown')!==(p.countdown>0)||
    (p.phase==='countdown'&&p.time!==0)||
    !Array.isArray(p.bikes)||p.bikes.length!==4||p.bikes[0]?.id!==p.rider||
    !Array.isArray(p.pickups)||!Array.isArray(p.slicks)||p.slicks.length>100)return null;
 const s=create(p,p.seed),len=tracks[p.track].length;
 if(p.pickups.length!==s.pickups.length)return null;
 for(const field of ['seed','phase','countdown','time','carry','pendingBoost','pendingUse'])s[field]=p[field];
 const ids=new Set();
 for(let i=0;i<4;i++){
  const b=p.bikes[i];
  if(!b||!riders.includes(b.id)||ids.has(b.id)||!valid(b.d,-10,s.laps*len+130)||
     !valid(b.x,-LIMIT,LIMIT)||!valid(b.speed,0,70)||!valid(b.vx,-40,40)||
     !valid(b.lean,-1,1)||typeof b.offroad!=='boolean'||(b.item!==null&&!items.includes(b.item))||
     (b.finish!==null&&!valid(b.finish,0,s.time+DT))||(b.finish!==null)!==(b.d>=s.laps*len)||
     !valid(b.boost,0,2)||!valid(b.cooldown,0,12)||!valid(b.shield,0,6)||
     !valid(b.pulse,0,.55)||!valid(b.stun,0,.48)||!valid(b.bump,0,.48)||
     !valid(b.recover,0,2.15)||!valid(b.delay,0,28)||!valid(b.wait,0,4))return null;
  ids.add(b.id);
  for(const key of Object.keys(s.bikes[i]))s.bikes[i][key]=b[key];
 }
 if((s.phase==='finish')!==(s.bikes[0].finish!==null))return null;
 for(let i=0;i<p.pickups.length;i++){
  const box=p.pickups[i];
  if(!valid(box?.cooldown,0,2.4))return null;
  s.pickups[i].cooldown=box.cooldown;
 }
 for(const oil of p.slicks){
  if(!oil||!int(oil.owner,0,3)||!valid(oil.d,0,len)||!valid(oil.x,-LIMIT,LIMIT)||!valid(oil.life,0,10))return null;
  const {owner,x,d,life}=oil;
  s.slicks.push({owner,d,x,life});
 }
 return s;
}
