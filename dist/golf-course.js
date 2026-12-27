// Rowan Vale, an original 18-hole woodland course. All distances in metres.
// The layout below lists [east, down-course] for readability. Convert to
// world coordinates (+X right, -Z forward) once at construction.
const layouts=[
 // name, par, route, green radii, half fairway width, climb, wind,
 // bunkers and ponds [east, down-course, east radius, north radius].
 ['The Avenue',4, [[-7,192],[18,342]], [14,15],21,4, [1,-1],
  [[18,213,8,14],[-30,181,9,13],[1,338,6,9],[31,328,6,5]],[]],
 ['Kingfisher',4, [[30,200],[129,338]], [13,17],19,-6, [-2,1],
  [[5,195,10,16],[54,234,7,10],[112,329,6,8],[143,349,7,8]],[[92,216,28,40]]],
 ['The Ford',3, [[-9,143]], [14,14],15,-4, [-3,-1],
  [[-24,134,6,7],[7,150,6,10]], [[-8,99,48,20]]],
 ['Long Hollow',5, [[-70,198],[-116,361],[-82,484]], [13,19],20,10, [2,-2],
  [[-40,188,11,19],[-100,208,8,12],[-91,354,11,19],[-137,366,11,15],[-97,472,7,10],[-68,496,6,9]],[]],
 ['Quarry Bend',4, [[23,218],[-91,361]], [14,13],18,-7, [3,0],
  [[39,227,8,12],[-6,227,10,16],[-100,346,10,6],[-74,366,6,9]], [[-56,214,31,44]]],
 ['The Weir',4, [[-10,187],[-36,311]], [12,16],17,3, [-1,3],
  [[-32,164,9,11],[11,195,9,13],[-50,304,6,11],[-20,318,7,8]], [[-12,239,56,17]]],
 ['Foxglove',3, [[13,181]], [13,18],16,8, [3,-3],
  [[-3,169,7,10],[26,163,10,8],[27,194,6,9]],[]],
 ['Twin Pines',5, [[69,187],[57,341],[162,478]], [13,15],20,1, [1,3],
  [[44,185,10,15],[90,200,7,16],[31,319,11,16],[89,344,12,16],[142,475,7,12],[176,465,9,10]], [[8,244,27,42],[142,410,29,30]]],
 ['The Terrace',4, [[-31,216],[-116,349]], [15,13],18,12, [-4,0],
  [[-12,220,8,19],[-50,218,10,13],[-125,336,11,6],[-99,349,6,12]], [[-92,160,29,47]]],
 ['Beech Walk',4, [[-48,191],[13,328]], [13,12],18,-12, [3,1],
  [[-65,200,8,16],[-27,214,11,8],[-1,319,7,8],[26,340,8,7]], [[32,271,23,36]]],
 ['Otter Pool',3, [[-28,164]], [14,12],13,-3, [4,2],
  [[-41,177,7,9],[-11,160,6,9]], [[-29,116,43,27],[-67,160,18,29]]],
 ['Switchback',5, [[-30,207],[-131,342],[-96,466]], [12,15],17,9, [-3,-2],
  [[-48,190,10,15],[-11,224,10,15],[-148,338,12,18],[-105,339,7,15],[-110,457,5,8],[-84,480,9,9]], [[-72,392,28,33]]],
 ['The Ridge',4, [[16,228],[3,407]], [13,16],17,13, [-2,-4],
  [[-7,203,8,13],[25,247,11,9],[44,232,10,22],[-13,400,7,11],[16,393,8,6]],[]],
 ['Birch Elbow',4, [[76,158],[49,277]], [13,14],17,-7, [-4,1],
  [[96,163,7,17],[53,178,9,14],[34,280,6,9],[62,265,9,7]], [[2,184,34,72],[84,232,16,24]]],
 ['High Meadow',3, [[18,202]], [14,18],15,2, [2,-4],
  [[-1,202,9,13],[32,187,9,10],[30,218,10,5]], [[-21,134,20,45]]],
 ['Osprey Reach',5, [[-66,216],[8,371],[8,521]], [12,17],18,-11, [4,1],
  [[-90,219,10,19],[-45,226,9,11],[30,374,12,14],[-9,505,6,11],[20,538,10,7]], [[-18,314,54,18],[-35,398,21,45],[57,473,25,48]]],
 ['The Narrows',4, [[-44,202],[-12,370]], [12,14],16,4, [-2,4],
  [[-22,216,7,16],[-65,239,8,13],[-25,382,7,7],[4,372,5,9]], [[-81,190,23,48],[17,300,32,49]]],
 ['Home Water',4, [[49,215],[126,373]], [14,15],18,-4, [-4,2],
  [[30,201,9,18],[63,244,9,15],[142,378,8,12],[109,365,7,8]], [[102,182,29,47],[114,322,55,28],[169,355,19,30]]]
];
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const ellipse=([x,d,rx,rz])=>({x,z:-d,rx,rz});
const radius=(e,x,z)=>((x-e.x)/e.rx)**2+((z-e.z)/e.rz)**2;
export function nearest(h,x,z){
 let min=Infinity;
 for(const s of h.segments){
  const u=x-s.x,v=z-s.z;
  const t=clamp(s.dx*u+s.dz*v,0,s.len);
  min=Math.min(min,(u-s.dx*t)**2+(v-s.dz*t)**2);
 }
 return Math.sqrt(min);
}
export function width(h,x,z){
 const w=h.halfWidth+2.2*Math.sin(.049*z+h.number)+1.4*Math.cos(x*.12-z*.032);
 return w*smooth((-z-24)/36)*(h.par===3?.65:1);
}
export function inside(h,x,z){
 const b=h.bounds;
 return x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ&&nearest(h,x,z)<=h.border;
}
export function lie(h,x,z){
 if(!inside(h,x,z))return 'out';
 if(radius(h.box,x,z)<=1)return 'tee';
 if(radius(h.green,x,z)<=1)return 'green';
 for(const pond of h.water)if(radius(pond,x,z)<=1)return 'water';
 for(const trap of h.bunkers)if(radius(trap,x,z)<=1)return 'bunker';
 const w=width(h,x,z);
 return w>0&&nearest(h,x,z)<=w?'fairway':'rough';
}
function ground(h,x,z){
 const i=h.number;
 return z/h.pin.z*h.climb+1.4*Math.sin(z*.023+i)*Math.cos(.041*x+i)+.74*Math.cos(.035*z-.027*x+i*.4);
}
export function height(h,x,z){
 let y=ground(h,x,z);
 const tee=radius(h.box,x,z);
 if(tee<4)y+=(h.tee.y-y)*smooth(2-Math.sqrt(tee));
 for(const pond of h.water){
  const r=radius(pond,x,z);
  if(r<1)return pond.y;
  if(r<2.25){
   const t=(Math.sqrt(r)-1)*2;
   y=pond.y+smooth(t)*(y-pond.y)+.52*Math.sin(Math.PI*t);
  }
 }
 for(const trap of h.bunkers){
  const r=radius(trap,x,z);
  if(r<1.6)y-=.67*smooth(1.34-r);
 }
 const r=radius(h.green,x,z);
 if(r<2.25){
  const u=x-h.pin.x,v=z-h.pin.z;
  const level=h.pin.y+u*h.green.sx+v*h.green.sz+.075*Math.sin(.26*u)*Math.sin(.21*v);
  y+=(level-y)*smooth((1.5-Math.sqrt(r))*2);
 }
 return y;
}
function make([name,par,route,radii,halfWidth,climb,[wx,wz],sand,lakes],i){
 const tee={x:0,z:0},path=[tee,...route.map(([x,d])=>({x,z:-d}))];
 const segments=path.slice(1).map((b,j)=>{
  const {x,z}=path[j],len=Math.hypot(b.x-x,b.z-z);
  return {x,z,len,dx:(b.x-x)/len,dz:(b.z-z)/len};
 });
 const length=Math.round(segments.reduce((n,s)=>n+s.len,0));
 const pin=path.at(-1),border=56;
 const green={x:pin.x+2.7*Math.sin(i*2),z:pin.z+2.5*Math.cos(i*1.6),rx:radii[0],rz:radii[1],
              sx:.014*Math.sin(1.37*i+.22),sz:.012*Math.cos(2.1*i+.9)};
 const bounds={minX:Math.min(...path.map(p=>p.x))-border,maxX:Math.max(...path.map(p=>p.x))+border,minZ:pin.z-38,maxZ:24};
 const h={number:i+1,name,par,path,segments,length,tee,pin,green,border,bounds,halfWidth,climb,
          box:{x:0,z:0,rx:7,rz:6},wind:{x:wx,z:wz},bunkers:sand.map(ellipse),water:lakes.map(ellipse),trees:[]};
 tee.y=ground(h,0,0)+.16;
 pin.y=ground(h,pin.x,pin.z);
 // Leave a collar of grass between a green and its surrounding traps.
 for(const b of h.bunkers){
  const u=b.x-green.x,v=b.z-green.z;
  const gap=Math.hypot(u/(green.rx+b.rx),v/(green.rz+b.rz));
  if(gap<1.09){
   b.x=green.x+u*1.09/gap;
   b.z=green.z+v*1.09/gap;
  }
 }
 for(const pond of h.water)pond.y=ground(h,pond.x,pond.z)-1.4;
 // Plant tree groups off the playing line. Leave room around tee and green.
 let seed=381+73*i;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let d=20;d<-pin.z+24;d+=3.4){
  const z=-d,seg=segments.find(s=>s.z+s.dz*s.len<=z)||segments.at(-1);
  const x=seg.x+clamp((z-seg.z)/seg.dz,0,seg.len)*seg.dx;
  for(const sign of [-1,1]){
   const tx=x+sign*(halfWidth+8+rand()*30),tz=z+rand()*9;
   if(nearest(h,tx,tz)<halfWidth+8||lie(h,tx,tz)!=='rough'||h.water.some(w=>radius(w,tx,tz)<1.33))continue;
   if(h.trees.some(t=>(t.x-tx)**2+(t.z-tz)**2<43))continue;
   h.trees.push({x:tx,z:tz,r:2.1+rand()*2.2,h:7+rand()*9});
  }
 }
 return h;
}
export const holes=layouts.map(make);
