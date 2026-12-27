import * as T from './three.module.min.js';
import {height,lie} from './golf-course.js';
import {clubs,R} from './golf-engine.js';
import {clamp,distance,putter} from './golf-round.js';
import {makeLandscape} from './golf-landscape.js';
import {makeGolfer} from './golf-player.js';

const V=(...a)=>new T.Vector3(...a);
const smooth=t=>clamp(t,0,1)**2*(3-2*clamp(t,0,1));
const mix=(a,b,t)=>a+(b-a)*t;
export function sampleAt(samples,time){
 let low=0,high=samples.length-1;
 while(high-low>1){
  const mid=(low+high)>>1;
  if(samples[mid].t>time)high=mid;else low=mid;
 }
 const a=samples[low],b=samples[high],t=b.t>a.t?clamp((time-a.t)/(b.t-a.t),0,1):0;
 return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t)};
}
export function cameraPose(camera,h,start,p,aim,putt,elapsed,travel){
 const aspect=camera.aspect,wide=aspect>1;
 const dir=V(Math.sin(aim),0,-Math.cos(aim));
 // Keep the eye on the actual aim line. Narrow screens need more room
 // behind the ball to show the swing without a sideways camera offset.
 const fov=wide?42:55,back=wide?5.25:Math.max(4.65,(putt?2.85:3.34)/aspect);
 const eye=V(start.x,height(h,start.x,start.z),start.z).addScaledVector(dir,-back);
 const rise=putt?2.98:1.55+.18*(back-5);
 eye.y+=rise;
 const tilt=Math.atan2(rise,back)-Math.atan((wide?.30:.34)*Math.tan(fov*Math.PI/360));
 const t=smooth((elapsed-.24)/(putt?.92:1.36))*smooth(travel/(putt?2.6:13));
 const ground=height(h,p.x,p.z),altitude=Math.max(0,p.y-ground-R);
 // Follow the long arc but leave the camera steady for the bounces.
 const lift=Math.max(0,altitude-1.15)**2/(altitude+1);
 const trail=putt?2.6:5.75+5.25*smooth(lift/8);
 const follow=V(p.x,ground+(putt?2.15:1.46+lift*1.17),p.z).addScaledVector(dir,-trail);
 follow.y=Math.max(follow.y,height(h,follow.x,follow.z)+1.15);
 camera.position.copy(eye).lerp(follow,t);
 const level=V(p.x,ground+(putt?.05:.38+lift),p.z).addScaledVector(dir,putt?.55:1.2);
 const depth=level.clone().sub(camera.position).dot(dir);
 const look=camera.position.clone().addScaledVector(dir,Math.max(1,depth));
 look.y-=depth*Math.tan(tilt);
 look.y=mix(look.y,level.y,putt?t:smooth(elapsed/.4));
 camera.fov=mix(fov,putt?42:45,t);
 camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
// The simulation uses a regulation ball. At distance the drawn sphere
// is a little larger for legibility. Its bottom must stay on the mesh.
export function ballPlacement(h,surface,p,d){
 const {x,z}=p,base=surface(x,z);
 const lift=Math.max(0,p.y-height(h,x,z)-R);
 const radius=Math.max(R,d*.0055);
 const sx=(surface(x+radius,z)-surface(x-radius,z))/(2*radius);
 const sz=(surface(x,z+radius)-surface(x,z-radius))/(2*radius);
 const y=base+lift+radius*Math.hypot(1,sx,sz);
 return {y,radius,lift,base,sx,sz};
}
function mesh(scene,geo,mat){
 const m=new T.Mesh(geo,mat);scene.add(m);return m;
}
export function makeView(canvas,invalidate){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.04,1700);
 scene.background=new T.Color(0xade0ff);
 scene.fog=new T.FogExp2(0xc0e1f3,.00165);
 const sky=new T.TextureLoader().load('./golf-sky.webp',()=>invalidate());
 sky.colorSpace=T.SRGBColorSpace;scene.userData.sky=sky;
 const dome=mesh(scene,new T.SphereGeometry(1100,56,30),new T.MeshBasicMaterial({side:T.BackSide,map:sky,fog:false,depthWrite:false}));
 dome.rotation.y=1.48;
 const uv=dome.geometry.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setY(i,clamp(.5+(uv.getY(i)-.5)*1.5,.1,.9));
 scene.add(new T.HemisphereLight(0xfffaff,0xb6ce92,1.7));
 const sun=new T.DirectionalLight(0xffe6bc,2.1);sun.position.set(-40,60,-30);scene.add(sun);
 const golfer=makeGolfer(T);scene.add(golfer.root);
 const ball=mesh(scene,new T.SphereGeometry(R,24,16),new T.MeshStandardMaterial({color:0xffffff,roughness:.36,emissive:0x5c5a51}));
 const plane=(n,geometry,opacity)=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=n;
  const map=new T.CanvasTexture(canvas);
  const object=mesh(scene,geometry,new T.MeshBasicMaterial({map,color:0x102223,transparent:true,opacity,depthWrite:false}));
  return {object,c:canvas.getContext('2d')};
 };
 const {object:contact,c:ink}=plane(64,new T.PlaneGeometry(1,1),.74);
 const gradient=ink.createRadialGradient(32,32,1,32,32,32);
 gradient.addColorStop(0,'#000');gradient.addColorStop(.52,'#000b');gradient.addColorStop(1,'#0000');
 ink.fillStyle=gradient;ink.fillRect(0,0,64,64);
 const {object:stance,c}=plane(192,new T.PlaneGeometry(5,5,12,12).rotateX(-Math.PI/2),.48);
 c.setTransform(38.4,0,0,38.4,96,96);c.lineCap='round';
 // Project the golfer's moving joints onto a small patch of turf in
 // the direction of the sunlight. Only redraw when the stance changes.
 let shadowKey='';
 function projectStance(surface,start,aim,phase,club,power){
  const key=[start.x,start.z,aim,phase,club,power].join('/');
  if(key===shadowKey)return;
  shadowKey=key;
  const points=stance.geometry.attributes.position;
  stance.position.set(start.x,0,start.z);
  for(let i=0;i<points.count;i++){
   points.setY(i,surface(start.x+points.getX(i),start.z+points.getZ(i))+.004);
  }
  points.needsUpdate=true;stance.geometry.computeBoundingSphere();
  c.clearRect(-2.5,-2.5,5,5);golfer.root.updateMatrixWorld(true);
  golfer.root.traverse(part=>{
   if(!part.isGroup)return;
   function flat(x,y,z=0){
    const p=V(x,y,z).applyMatrix4(part.matrixWorld),dy=p.y-surface(p.x,p.z);
    return [p.x-start.x+dy*2/3,p.z-start.z+dy/2];
   }
   function stroke(width,a=[0,0],b=[0,-1]){
    c.lineWidth=width;c.beginPath();c.moveTo(...flat(...a));c.lineTo(...flat(...b));c.stroke();
   }
   switch(part.name){
    case 'Thigh':stroke(.18);break;
    case 'Shin':stroke(.138);break;
    case 'Upper arm':stroke(.108);break;
    case 'Forearm':stroke(.088);break;
    case 'Shaft':stroke(.024);break;
    case 'Spikes':stroke(.116,[-.06,0],[.16,0]);break;
    case 'Head':stroke(.20,[0,-.074],[.088,.064]);break;
    case 'Polo':stroke(.33,[0,-.055],[0,.395]);stroke(.18,[0,.45,-.168],[0,.45,.168]);break;
    case 'Clubhead':stroke(.065,[-.04,0],[.04,0]);break;
   }
  });
  stance.material.map.needsUpdate=true;
 }
 const path=new T.BufferGeometry(),pts=new Float32Array(3*50);
 path.setAttribute('position',new T.BufferAttribute(pts,3));
 const line=new T.Line(path,new T.LineBasicMaterial({color:0xfff9c2,opacity:.65,transparent:true}));
 line.frustumCulled=false;scene.add(line);
 const aimLine=new T.InstancedMesh(new T.SphereGeometry(.014,6,6),new T.MeshBasicMaterial({color:0xfff3a5}),26);scene.add(aimLine);
 aimLine.frustumCulled=false;
 let course,landscape;
 function resize(w,h){
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2,Math.sqrt(1760000/(w*h))));
  renderer.setSize(w,h,false);camera.aspect=w/h;
 }
 function draw(h,start,setup,frame={}){
  if(course!==h){landscape?.dispose();landscape=makeLandscape(T,scene,h);course=h;shadowKey='';}
  const {phase=0,time=0,play,power=1}=frame;
  const {aim,club}=setup,putt=club===putter;
  const surface=landscape.terrainHeight,ground=surface(start.x,start.z);
  const p=play&&time>0?sampleAt(play.samples,time):{...start,y:height(h,start.x,start.z)+R};
  const travel=distance(start,p);
  cameraPose(camera,h,start,p,aim,putt,time,travel);
  dome.position.copy(camera.position);
  const dx=Math.sin(aim),dz=-Math.cos(aim);
  const fx=start.x+.93*dz,fz=start.z-.93*dx;
  const feet=surface(fx,fz);
  golfer.root.position.set(start.x,ground,start.z);
  // Match a side slope without tilting the swing plane on flat tees.
  golfer.root.rotation.set(0,-aim,Math.atan2(ground-feet,.93),'YXZ');
  golfer.root.visible=stance.visible=travel<35;
  golfer.pose({phase,club:clubs[club].name,putt,power});
  if(stance.visible)projectStance(surface,start,aim,phase,club,power);
  const d=V(p.x,p.y,p.z).distanceTo(camera.position);
  const {y,radius,lift,base,sx,sz}=ballPlacement(h,surface,p,d);
  ball.position.set(p.x,y,p.z);ball.scale.setScalar(radius/R);
  const caught=play?.holed&&time>=play.duration;
  ball.visible=!caught;contact.visible=!caught&&lift<6;
  if(contact.visible){
   const width=radius*(3.25+Math.min(3,lift*1.4)),offset=Math.min(.46,lift+radius);
   contact.quaternion.setFromUnitVectors(V(0,0,1),V(-sx,1,-sz).normalize());
   contact.scale.set(width*1.2,width,1);
   contact.position.set(p.x+offset*2/3,base+.002+offset*(sx*2/3+sz/2),p.z+offset/2);
   contact.material.opacity=.74/(1+lift*1.65);
  }
  landscape.flag.visible=lie(h,start.x,start.z)!=='green';
  line.visible=!!play&&lift>.35&&time>0&&!putt&&time<play.duration;
  if(line.visible){
   for(let i=0;i<50;i++){
    const q=sampleAt(play.samples,Math.max(0,time-(49-i)*.012));
    pts.set([q.x,q.y+.013,q.z],3*i);
   }
   path.attributes.position.needsUpdate=true;
  }
  aimLine.visible=!play;
  if(!play){
   aimLine.count=0;
   const limit=distance(start,setup.target);
   for(let i=1;i<=26;i++){
    const r=putt?i*.11:i*.26;
    if(r>limit)break;
    const x=start.x+r*dx,z=start.z+r*dz;
    aimLine.setMatrixAt(aimLine.count++,new T.Matrix4().setPosition(x,surface(x,z)+.023,z));
   }
   aimLine.instanceMatrix.needsUpdate=true;
  }
  renderer.render(scene,camera);
  const mark=putt?h.pin:setup.target;
  const m=V(mark.x,surface(mark.x,mark.z)+(putt?.045:1.6),mark.z).project(camera);
  return {x:(1+m.x)*50,y:(1-m.y)*50,visible:m.z<1&&m.z>0&&Math.abs(m.x)<.8&&Math.abs(m.y)<.8};
 }
 return {resize,draw};
}
