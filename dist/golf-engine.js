// Ball flight uses SI units (+Y up, -Z down the course). The ball is
// independent of the frame rate and runs to rest before playback begins.
import {height,inside,lie} from './golf-course.js';
export const R=.02135;
const G=9.81,DT=1/120;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const position=(h,x,z)=>({x,y:height(h,x,z)+R,z});
const turf={
 // Resistance (m/s²), first bounce restitution and horizontal retention.
 tee:[2.15,.29,.51],fairway:[2.15,.29,.51],green:[.77,.22,.38],
 rough:[4.6,.15,.29],bunker:[6.5,.075,.14]
};
export const clubs=[
 ['Driver','D',73,12,222],['3 Wood','3W',66,14.5,202],['5 Wood','5W',62,16,190],
 ['4 Iron','4I',58,18.5,179],['5 Iron','5I',54,20,166],['6 Iron','6I',51,22,156],
 ['7 Iron','7I',48,24,146],['8 Iron','8I',45,27,136],['9 Iron','9I',42,29,125],
 ['Pitching Wedge','PW',39,31,113],['Sand Wedge','SW',34,36,92],['Lob Wedge','LW',28.5,41,69],
 ['Putter','P',Math.sqrt(2*28*turf.green[0]),0,28]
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
// Backspin generates lift around an axis perpendicular to the shot.
// Tilting the spin axis for a fade or draw trades some lift for curve.
function accelerate(v,wind,spin,turn){
 const x=v.x-wind.x,z=v.z-wind.z,y=v.y,speed=Math.hypot(x,y,z);
 const drag=.0043*speed,forward=Math.hypot(x,z)||.001;
 const lift=spin*speed;
 return {x:-drag*x-lift*(x*y/forward+turn*z),
         y:-G-drag*y+lift*forward*(1-.5*turn*turn),
         z:-drag*z-lift*(z*y/forward-turn*x)};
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
 const spin=.00261+.00004*index;
 let roll=putt,bounces=0,carry=0,penalty=0,hazard=null,hitTree=false,holed=false,t=0;
 const sample=phase=>samples.push({...p,t,phase});
 sample(roll?'roll':'flight');
 // Cache nearby trunks and canopies once, outside the integration loop.
 const trees=h.trees.filter(tree=>distance(tree,p)<clubs[index].carry*1.35+30)
  .map(tree=>({...tree,base:height(h,tree.x,tree.z)}));
 for(let step=1;step<=20/DT;step++){
  t=step*DT;
  const prev={...p};
  let bounce=false;
  if(roll){
   const resistance=turf[lie(h,p.x,p.z)]?.[0]??4;
   const grade=slope(h,p.x,p.z);
   const length=Math.hypot(grade.x,grade.z);
   const scale=Math.min(G*5/7,resistance*.86/(length||.001));
   // Gravity parallel to the slope and rolling resistance. Grass holds
   // the ball still once it loses its momentum, even on a steep bank.
   const before=Math.hypot(v.x,v.z);
   v.x-=grade.x*scale*DT;v.z-=grade.z*scale*DT;
   const speed=Math.hypot(v.x,v.z),next=Math.max(0,speed-resistance*DT);
   v.x*=next/(speed||1);v.z*=next/(speed||1);
   const delta=next>0?(before+next)*.5*DT/next:0;
   p.x+=v.x*delta;p.z+=v.z*delta;
   p.y=height(h,p.x,p.z)+R;
  }else{
   const a=accelerate(v,h.wind,bounces?0:spin*Math.exp(-t*.05),turn);
   for(const axis of ['x','y','z']){
    p[axis]+=(v[axis]+.5*a[axis]*DT)*DT;
    v[axis]+=a[axis]*DT;
   }
  }
  if(!hitTree&&!roll){
   for(const tree of trees){
    if(Math.abs(tree.x-p.x)>tree.r||Math.abs(tree.z-p.z)>tree.r)continue;
    const dy=(p.y-tree.base)/tree.h;
    const d=distance(tree,p);
    const trunk=d<tree.h*.018+R&&dy<.74&&dy>0;
    if(!trunk&&((dy-.72)/.28)**2+(d/tree.r)**2>1)continue;
    hitTree=true;
    const f=trunk?-.18:.25;
    v.x*=f;v.z*=f;v.y=-Math.abs(v.y)*.45;
    break;
   }
  }
  const floor=height(h,p.x,p.z)+R;
  if(p.y<=floor){
   p.y=floor;
   const ground=lie(h,p.x,p.z);
   if(!roll&&!bounces)carry=distance(p,ball);
   if(ground==='water'||ground==='out'){
    penalty=1;hazard=ground;
    sample(roll?'roll':'bounce');
    break;
   }
   if(!roll){
    const [,rest,retain]=turf[ground];
    const grade=slope(h,p.x,p.z);
    const normal=grade.x*v.x+grade.z*v.z-v.y;
    const skip=Math.max(0,normal)*rest;
    const steep=clamp(clubs[index].loft/42,0,1);
    // Wedges check quickly. A flatter drive skips and runs on firm turf.
    const forward=bounces?(ground==='green'?.55:.72):retain*(1.15-.89*steep);
    v.x=v.x*forward-grade.x*skip;v.z=v.z*forward-grade.z*skip;
    v.y=skip+grade.x*v.x+grade.z*v.z;
    bounces++;bounce=true;
    if(skip<1||bounces>=3){roll=true;v.y=0;}
   }
   const speed=Math.hypot(v.x,v.z);
   if(roll&&ground==='green'&&cup(p,prev,h.pin,speed)){
    holed=true;Object.assign(p,position(h,h.pin.x,h.pin.z));sample('roll');break;
   }
   if(roll&&speed<.025){sample('roll');break;}
  }
  if(bounce||step%3===0)sample(bounce?'bounce':roll?'roll':'flight');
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
  const speed=Math.sqrt(Math.max(.003,2*turf.green[0]*d+2*G*5/7*rise+.48));
  return {club:putter,aim,power:clamp(speed/clubs[putter].speed,.055,1.04),shape:0,target};
 }
 const wind=(h.wind.x*dx+h.wind.z*dz)/(d||1);
 const wanted=Math.max(1,d+rise*1.15-wind*Math.min(2,d/84));
 const max=surface==='bunker'?10:11,min=surface==='tee'?0:surface==='bunker'?6:1;
 let club=max;
 const range=i=>(clubs[i].carry+[22,18,14,12,11,10,9,8,7,5,4,3][i])*impact(i,surface)**1.55;
 while(club>min&&range(club)<wanted)club--;
 const power=clamp((wanted/range(club))**.595,.09,1.04);
 return {club,aim,power,shape:0,target};
}
