// Ball flight uses SI units (+Y up, -Z down the course). The ball is
// independent of the frame rate and runs to rest before playback begins.
import {height,inside,lie} from './golf-course.js';
export const R=.02135;
const G=9.81,DT=1/120;
// Air density × cross section / (2 × mass). Spin below is surface speed
// in m/s, with topspin positive along the direction of travel.
const AIR=1.225*Math.PI*R*R/(2*.04593);
const rpm=[2450,3150,3800,4350,5100,5650,6250,6800,7460,8240,9400,9900,0];
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const position=(h,x,z)=>({x,y:height(h,x,z)+R,z});
const fairway={roll:2.15,elastic:.45,sink:.039,grip:.53};
const turf={
 // Rolling resistance (m/s²), low-speed restitution, turf deformation
 // and tangential grip. Tuned estimates for a dry woodland course.
 tee:fairway,fairway,
 green:{roll:.77,elastic:.40,sink:.052,grip:.65},
 rough:{roll:4.6,elastic:.25,sink:.084,grip:.44},
 bunker:{roll:6.5,elastic:.095,sink:.25,grip:.35}
};
// Invert dv/dt = -a - k v² to set the putter range on a flat green.
const runDrag=.008;
const puttSpeed2=d=>turf.green.roll*Math.expm1(2*runDrag*d)/runDrag;
export const clubs=[
 ['Driver','D',73,12,222],['3 Wood','3W',66,14.5,202],['5 Wood','5W',62,16,190],
 ['4 Iron','4I',58,18.5,179],['5 Iron','5I',54,20,166],['6 Iron','6I',51,22,156],
 ['7 Iron','7I',48,24,146],['8 Iron','8I',45,27,136],['9 Iron','9I',42,29,125],
 ['Pitching Wedge','PW',39,31,113],['Sand Wedge','SW',34,36,92],['Lob Wedge','LW',28.5,41,69],
 ['Putter','P',Math.sqrt(puttSpeed2(28)),0,28]
].map(([name,short,speed,loft,carry])=>({name,short,speed,loft,carry}));
const putter=clubs.length-1;
export function slope(h,x,z){
 const d=.12;
 return {x:(height(h,x+d,z)-height(h,x-d,z))/(2*d),
         z:(height(h,x,z+d)-height(h,x,z-d))/(2*d)};
}
function impact(index,surface){
 if(surface==='rough')return index>=9?.945:index>=6?.91:.84;
 if(surface==='bunker')return index===10?.83:index>=9?.75:index>=6?.67:.47;
 if(surface==='fairway'&&index===0)return .89;
 return 1;
}
// Speed-dependent drag, lift from backspin, and spin-axis tilt on a
// shaped shot, all relative to the surrounding air. Spin decays in flight.
function accelerate(v,wind,spin,turn){
 const x=v.x-wind.x,z=v.z-wind.z,y=v.y,speed=Math.hypot(x,y,z);
 const drag=AIR*speed*(.22+.03/(1+Math.exp((speed-36)/7)));
 const forward=Math.hypot(x,z)||.001;
 const ratio=spin/(spin+speed*.14||1);
 const lift=AIR*speed*(.096+.074*ratio)*Math.min(1,spin/3.5);
 return {x:-drag*x-lift*(x*y/forward+turn*z),
         y:-G-drag*y+lift*forward*Math.sqrt(1-turn*turn),
         z:-drag*z-lift*(z*y/forward-turn*x)};
}
// Locate the instant the ball meets this patch of terrain, including on
// steep banks. Resume the next arc at the actual contact time, not one
// timestep inside the floor. The interval ends on its first downward root.
function fly(h,p,v,wind,spin,turn){
 const a=accelerate(v,wind,spin,turn);
 const gap=t=>p.y+(v.y+.5*a.y*t)*t-R-height(h,
  p.x+(v.x+.5*a.x*t)*t,p.z+(v.z+.5*a.z*t)*t);
 const contact=gap(DT)<=0;
 let dt=DT;
 if(contact){
  let lo=0;
  for(let n=0;n<16;n++){
   const mid=.5*(lo+dt);
   if(gap(mid)>0)lo=mid;else dt=mid;
  }
 }
 p.x+=(v.x+.5*a.x*dt)*dt;p.z+=(v.z+.5*a.z*dt)*dt;
 p.y=contact?height(h,p.x,p.z)+R:p.y+(v.y+.5*a.y*dt)*dt;
 v.x+=a.x*dt;v.y+=a.y*dt;v.z+=a.z*dt;
 return {dt,contact};
}
// Resolve the impulse in the local tangent plane. Backspin resists
// forward motion. A wedge can check sharply while a flatter drive skips.
function bounce(h,p,v,spin,ground){
 const {elastic,sink,grip}=turf[ground];
 const grade=slope(h,p.x,p.z);
 const ny=1/Math.hypot(grade.x,1,grade.z),nx=-grade.x*ny,nz=-grade.z*ny;
 const into=Math.max(0,-(v.x*nx+v.y*ny+v.z*nz));
 // Firm ground rebounds more than rough or sand. Faster normal impacts
 // make a deeper pitch mark, absorbing more energy in both directions.
 const incidence=into/(Math.hypot(v.x,v.y,v.z)||1);
 const e=elastic/(1+.056*into+.68*incidence*incidence);
 const escape=e*into;
 const compress=1/(1+sink*into*(.78+.62*incidence));
 const tx=(v.x+nx*into)*compress,tz=(v.z+nz*into)*compress;
 const sx=tx-spin.x,sz=tz-spin.z;
 // A solid sphere has I=2mr²/5, so a no-slip impulse removes 2/7 of
 // the slip from translation and 5/7 from rotation, capped by friction.
 const friction=Math.min(2/7,grip*(into+escape)/(Math.hypot(sx,sz)||1));
 const jx=sx*friction,jz=sz*friction;
 spin.x+=2.5*jx;spin.z+=2.5*jz;
 v.x=tx-jx;v.z=tz-jz;
 // Below a centimetre of rebound let the grass absorb the last hop.
 if(escape<.44){
  v.x+=2/7*(spin.x-v.x);v.z+=2/7*(spin.z-v.z);v.y=0;
  return true;
 }
 v.y=grade.x*v.x+grade.z*v.z+ny*escape;
 v.x+=nx*escape;v.z+=nz*escape;
 return false;
}
function rollStep(h,p,v){
 const ground=lie(h,p.x,p.z),drag=turf[ground].roll;
 const grade=slope(h,p.x,p.z),length=Math.hypot(grade.x,grade.z);
 // Rolling sphere acceleration down the slope. A bank may accelerate
 // the ball downhill. At rest the turf provides extra static resistance.
 const accel=G*5/7/(1+length*length);
 const x=v.x-accel*grade.x*DT,z=v.z-accel*grade.z*DT;
 const speed=Math.hypot(x,z);
 const next=Math.max(0,speed-(drag+runDrag*speed*speed)*DT);
 const factor=next/(speed||1);
 p.x+=.5*(v.x+x*factor)*DT;p.z+=.5*(v.z+z*factor)*DT;
 v.x=x*factor;v.z=z*factor;
 p.y=height(h,p.x,p.z)+R;
}
function launch(index,power,aim,surface){
 const club=clubs[index],speed=club.speed*power*impact(index,surface);
 const angle=club.loft*Math.PI/180;
 const forward=Math.cos(angle)*speed;
 return {x:Math.sin(aim)*forward,y:Math.sin(angle)*speed,z:-Math.cos(aim)*forward};
}
function stopOn(h,p,from,water){
 if(!water)return position(h,from.x,from.z);
 // Use the nearest safe drop back along the stroke, with space to play out.
 const length=distance(from,p);
 for(let d=Math.min(length,2);d<length;d+=.65){
  const x=p.x+(from.x-p.x)*d/length,z=p.z+(from.z-p.z)*d/length;
  if(inside(h,x,z)&&h.water.every(w=>((x-w.x)/w.rx)**2+((z-w.z)/w.rz)**2>1.17))
   return position(h,x,z);
 }
 return position(h,from.x,from.z);
}
function cup(p,prev,pin,speed){
 // Closest point on this step avoids skipping the cup between frames.
 // A fast or off-centre putt rims out instead of snapping to the pin.
 const x=p.x-prev.x,z=p.z-prev.z;
 const t=clamp(((pin.x-prev.x)*x+(pin.z-prev.z)*z)/(x*x+z*z||1),0,1);
 const r=Math.hypot(prev.x+t*x-pin.x,prev.z+t*z-pin.z);
 return r<.064&&speed<2.1*Math.sqrt(1-(r/.064)**2);
}
export function shot(h,ball,{club=0,aim=0,power=1,shape=0}={}){
 const index=Number.isInteger(club)&&clubs[club]?club:0;
 const surface=lie(h,ball.x,ball.z),putt=index===putter;
 const energy=clamp(power,0,1.07);
 const v=launch(index,energy,aim,surface);
 const p=position(h,ball.x,ball.z),samples=[];
 const turn=clamp(shape,-1,1)*.32;
 const rotation=rpm[index]*R*Math.PI/30*energy*impact(index,surface);
 const spin={x:-Math.sin(aim)*rotation,z:Math.cos(aim)*rotation};
 let roll=putt,bounces=0,carry=0,penalty=0,hazard=null,hitTree=false,holed=false,t=0;
 const sample=phase=>samples.push({...p,t,phase});
 sample(roll?'roll':'flight');
 // Cache nearby trunks and canopies once, outside the integration loop.
 const trees=h.trees.filter(tree=>distance(tree,p)<clubs[index].carry*1.35+30)
  .map(tree=>({...tree,base:height(h,tree.x,tree.z)}));
 for(let step=1;step<=20/DT;step++){
  const prev={...p};
  let contact=false;
  if(roll){
   t+=DT;
   rollStep(h,p,v);
  }else{
   const arc=fly(h,p,v,h.wind,bounces||hitTree?0:rotation*Math.exp(-t*.05),turn);
   t+=arc.dt;contact=arc.contact;
   if(!hitTree&&!contact){
    for(const tree of trees){
     if(Math.abs(tree.x-p.x)>tree.r||Math.abs(tree.z-p.z)>tree.r)continue;
     const dy=(p.y-tree.base)/tree.h,d=distance(tree,p);
     const trunk=d<tree.h*.018+R&&dy<.74&&dy>0;
     if(!trunk&&((dy-.72)/.28)**2+(d/tree.r)**2>1)continue;
     hitTree=true;
     const f=trunk?-.18:.25;
     v.x*=f;v.z*=f;v.y=-Math.abs(v.y)*.45;
     spin.x*=.2;spin.z*=.2;
     break;
    }
   }
  }
  if(roll||contact){
   const ground=lie(h,p.x,p.z);
   if(contact&&!bounces)carry=distance(p,ball);
   if(ground==='water'||ground==='out'){
    penalty=1;hazard=ground;
    sample(roll?'roll':'bounce');
    break;
   }
   if(contact){
    if(!bounces){
     const decay=Math.exp(-.05*t);
     spin.x*=decay;spin.z*=decay;
    }
    roll=bounce(h,p,v,spin,ground);
    bounces++;
   }
   const speed=Math.hypot(v.x,v.z);
   if(roll&&ground==='green'&&cup(p,contact?p:prev,h.pin,speed)){
    holed=true;Object.assign(p,position(h,h.pin.x,h.pin.z));sample('roll');break;
   }
   if(roll&&speed<.02){sample(contact?'bounce':'roll');break;}
  }
  if(contact||step%3===0)sample(contact?'bounce':roll?'roll':'flight');
 }
 if(samples.at(-1).t<t)sample(roll?'roll':'flight');
 const next=penalty?stopOn(h,p,ball,hazard==='water'):{...p};
 return {samples,duration:t,end:p,next,lie:lie(h,next.x,next.z),penalty,holed,
         distance:distance(ball,p),carry,hitTree,hazard};
}
// Play to the next bend until the flag is within range. Skip a waypoint
// once we are within a short pitch of it, including after a dropped ball.
function waypoint(h,p){
 const ground=lie(h,p.x,p.z);
 const reach=ground==='bunker'?95:ground==='rough'?172:ground==='tee'?245:219;
 if(distance(p,h.pin)<reach*.98)return h.pin;
 const next=h.path.slice(1).find(q=>q.z<p.z-38)||h.pin;
 const dist=distance(p,next);
 if(dist<=reach)return next;
 const point=t=>({x:p.x+(next.x-p.x)*t/dist,z:p.z+(next.z-p.z)*t/dist});
 for(let d=reach;d>=reach*.5;d-=6){
  const q=point(d);
  if(lie(h,q.x,q.z)==='fairway')return q;
 }
 return point(reach*.85);
}
export function plan(h,p){
 const target=waypoint(h,p),dx=target.x-p.x,dz=target.z-p.z;
 const aim=Math.atan2(dx,-dz),surface=lie(h,p.x,p.z),d=distance(p,target);
 const rise=height(h,target.x,target.z)-height(h,p.x,p.z);
 if(surface==='green'){
  const speed=Math.sqrt(Math.max(.003,puttSpeed2(d)+2*G*5/7*rise+.48));
  return {club:putter,aim,power:clamp(speed/clubs[putter].speed,.055,1.04),shape:0,target};
 }
 const wind=(h.wind.x*dx+h.wind.z*dz)/(d||1);
 const wanted=Math.max(1,d+rise*1.15-wind*Math.min(2,d/84));
 const max=surface==='bunker'?10:11,min=surface==='tee'?0:surface==='bunker'?6:1;
 let club=max;
 const range=i=>(clubs[i].carry+[28,22,18,16,13,11,9,8,6,5,3,2][i])*impact(i,surface)**1.55;
 while(club>min&&range(club)<wanted)club--;
 const power=clamp((wanted/range(club))**.595,.09,1.04);
 return {club,aim,power,shape:0,target};
}
