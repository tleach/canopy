// Clockwise circuits, scaled in metres and resampled at equal travel distances.
// The renderer, map and cornering physics all use the same centre line.
const courses=[
 ['Clover Farm',580,[[-97,16],[-97,-39],[-65,-72],[-13,-68],[41,-86],[91,-62],[105,-20],[81,19],[55,63],[8,83],[-60,87],[-96,63]]],
 ['Pine Hollow',680,[[-94,24],[-96,-18],[-124,-65],[-100,-98],[-50,-92],[-8,-40],[24,-45],[62,-95],[112,-93],[135,-61],[119,-11],[66,21],[63,62],[31,95],[-20,98],[-82,73]]],
 ['Sunset Bay',790,[[-120,8],[-122,-40],[-84,-80],[-52,-123],[0,-121],[32,-77],[6,-28],[36,-7],[93,-45],[135,-31],[145,18],[108,44],[53,53],[25,107],[-20,120],[-59,69],[-101,65]]]
];
const wrap=(v,n)=>((v%n)+n)%n;
const delta=a=>Math.atan2(Math.sin(a),Math.cos(a));
function circuit([name,length,nodes]){
 const raw=[];
 let total=0;
 for(let i=0;i<=nodes.length*80;i++){
  const k=Math.floor(i/80), t=i/80-k;
  const [a,b,c,d]=[-1,0,1,2].map(j=>nodes[wrap(k+j,nodes.length)]);
  const calc=h=>b[h]+.5*t*(c[h]-a[h]+t*(2*a[h]-5*b[h]+4*c[h]-d[h]+t*(3*(b[h]-c[h])+d[h]-a[h])));
  const x=calc(0),z=calc(1);
  if(i)total+=Math.hypot(x-raw[i-1].x,z-raw[i-1].z);
  raw.push({x,z,d:total});
 }
 let j=1;
 const steps=length*2;
 const line=Array.from({length:steps},(_,i)=>{
  const at=i/steps*total;
  while(raw[j].d<at)j++;
  const a=raw[j-1],b=raw[j],f=(at-a.d)/(b.d-a.d);
  return {x:(a.x+(b.x-a.x)*f)*length/total,z:(a.z+(b.z-a.z)*f)*length/total};
 });
 const get=i=>line[wrap(i,steps)];
 line.forEach((p,i)=>{
  const a=get(i-3),b=get(i+3);
  p.yaw=Math.atan2(a.x-b.x,a.z-b.z);
 });
 line.forEach((p,i)=>{p.curve=delta(get(i-7).yaw-get(i+7).yaw)/7;});
 return {name,length,line};
}
export const HALF=7;
export const tracks=courses.map(circuit);
export function curve(track,d){
 const {line}=tracks[track],j=wrap(d*2,line.length),i=Math.floor(j);
 const a=line[i],b=line[(i+1)%line.length];
 return a.curve+(b.curve-a.curve)*(j-i);
}
export function point(track,d,x=0){
 const {line}=tracks[track],j=wrap(d*2,line.length),i=Math.floor(j);
 const a=line[i],b=line[(i+1)%line.length],f=j-i;
 const yaw=a.yaw+delta(b.yaw-a.yaw)*f;
 return {x:a.x+(b.x-a.x)*f+Math.cos(yaw)*x,y:0,z:a.z+(b.z-a.z)*f-Math.sin(yaw)*x,yaw};
}
