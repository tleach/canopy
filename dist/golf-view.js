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
 const a=samples[low],b=samples[high],t=clamp((time-a.t)/(b.t-a.t),0,1);
 return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t)};
}
export function cameraPose(camera,h,start,p,aim,putt,elapsed,travel){
 const wide=camera.aspect>1,dir=V(Math.sin(aim),0,-Math.cos(aim)),side=V(-dir.z,0,dir.x);
 const fov=wide?42:55,at=V(start.x,height(h,start.x,start.z),start.z);
 const shift=wide?.25:putt?-.18:-.71,back=wide?5.4:putt?4.55:Math.max(4.72,2.49/camera.aspect);
 const angle=putt?(wide?.441:.435):wide?.17:.116;
 const eye=at.clone().addScaledVector(dir,-back).addScaledVector(side,shift);
 eye.y+=putt?3.05:1.55;
 const level=eye.clone().addScaledVector(dir,8).addScaledVector(side,.29);
 level.y-=angle*8;
 // Keep the club in frame at contact, then ease into a trailing broadcast
 // camera. Slow putts keep the cup and the line of the putt in view.
 const t=smooth((elapsed-.24)/(putt?.62:1.13))*smooth(travel/(putt?2:11));
 const follow=V(p.x,p.y,p.z).addScaledVector(dir,putt?-2.65:-8.6);
 const altitude=p.y-height(h,p.x,p.z);
 follow.y=Math.max(p.y+(putt?2.45:3.1+altitude*.16),height(h,follow.x,follow.z)+2.5);
 camera.position.copy(eye).lerp(follow,t);
 level.lerp(V(p.x,p.y,p.z).addScaledVector(dir,putt?.55:1.25),putt?t:Math.max(t,smooth(elapsed/.223)));
 camera.fov=mix(fov,putt?42:46,t);
 camera.lookAt(level);camera.updateProjectionMatrix();camera.updateMatrixWorld();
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
 sky.colorSpace=T.SRGBColorSpace;
 const dome=mesh(scene,new T.SphereGeometry(1100,56,30),new T.MeshBasicMaterial({side:T.BackSide,map:sky,fog:false,depthWrite:false}));
 dome.rotation.y=1.48;
 scene.add(new T.HemisphereLight(0xfffaff,0xb6ce92,1.7));
 const sun=new T.DirectionalLight(0xffe6bc,2.1);sun.position.set(-40,60,-30);scene.add(sun);
 const golfer=makeGolfer(T);scene.add(golfer.root);
 const ball=mesh(scene,new T.SphereGeometry(R,24,16),new T.MeshStandardMaterial({color:0xffffff,roughness:.36,emissive:0x5c5a51}));
 const halo=mesh(scene,new T.RingGeometry(.049,.056,32),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.85,depthWrite:false}));
 function shadow(a,b,opacity){
  const m=mesh(scene,new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x14260f,transparent:true,opacity,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.scale.set(a,b,1);return m;
 }
 const stance=shadow(.32,.68,.26),contact=shadow(.047,.036,.66);
 const path=new T.BufferGeometry(),pts=new Float32Array(3*50);
 path.setAttribute('position',new T.BufferAttribute(pts,3));
 const line=new T.Line(path,new T.LineBasicMaterial({color:0xfff9c2,opacity:.92,transparent:true}));
 line.frustumCulled=false;scene.add(line);
 const aimLine=new T.InstancedMesh(new T.SphereGeometry(.014,6,6),new T.MeshBasicMaterial({color:0xfff3a5}),26);scene.add(aimLine);
 aimLine.frustumCulled=false;
 let course,landscape;
 function resize(w,h){
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2,Math.sqrt(1760000/(w*h))));
  renderer.setSize(w,h,false);camera.aspect=w/h;
 }
 function draw(h,start,setup,frame={}){
  if(course!==h){landscape?.dispose();landscape=makeLandscape(T,scene,h);course=h;}
  const {phase=0,time=0,play,power=1}=frame;
  const {aim,club}=setup,putt=club===putter;
  const ground=height(h,start.x,start.z);
  const p=play&&time>0?sampleAt(play.samples,time):{...start,y:ground+R};
  const travel=distance(start,p);
  cameraPose(camera,h,start,p,aim,putt,time,travel);
  dome.position.copy(camera.position);
  const dx=Math.sin(aim),dz=-Math.cos(aim);
  const fx=start.x+.93*dz,fz=start.z-.93*dx;
  const feet=height(h,fx,fz);
  golfer.root.position.set(start.x,ground,start.z);golfer.root.rotation.y=-aim;
  // Match a side slope without tilting the swing plane on flat tees.
  golfer.root.rotation.z=Math.atan2(ground-feet,.93);
  golfer.root.visible=stance.visible=travel<35;
  golfer.pose({phase,club:clubs[club].name,putt,power});
  stance.position.set(fx+.09,feet+.018,fz+.04);stance.rotation.z=aim;
  const d=V(p.x,p.y,p.z).distanceTo(camera.position);
  const size=play&&time>0?Math.max(1.05,d*.46):1.55;
  ball.position.set(p.x,p.y+.006,p.z);ball.scale.setScalar(size);
  const caught=play?.holed&&time>=play.duration;
  ball.visible=!caught;halo.visible=!caught&&!putt&&time>0;
  halo.position.copy(ball.position);halo.scale.setScalar(size*.88);halo.quaternion.copy(camera.quaternion);
  contact.position.set(p.x,height(h,p.x,p.z)+.01,p.z);contact.visible=!caught;
  landscape.flag.visible=lie(h,start.x,start.z)!=='green';
  line.visible=!!play&&time>0&&!putt&&time<play.duration;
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
    aimLine.setMatrixAt(aimLine.count++,new T.Matrix4().setPosition(x,height(h,x,z)+.023,z));
   }
   aimLine.instanceMatrix.needsUpdate=true;
  }
  renderer.render(scene,camera);
  const mark=putt?h.pin:setup.target;
  const m=V(mark.x,height(h,mark.x,mark.z)+(putt?.045:1.6),mark.z).project(camera);
  return {x:(1+m.x)*50,y:(1-m.y)*50,visible:m.z<1&&m.z>0&&Math.abs(m.x)<.8&&Math.abs(m.y)<.8};
 }
 return {resize,draw};
}
