import * as T from './three.module.min.js';
import {W,H,GOAL,BR} from './kickabout-engine.js';
import {makeActor} from './kickabout-models.js';
import {makePark} from './kickabout-park.js';
const shoulder=W*.27;
const clamp=T.MathUtils.clamp;
const V=(...a)=>new T.Vector3(...a);
const plain=color=>new T.MeshBasicMaterial({color});
function mesh(parent,geo,mat,x=0,y=0,z=0){
 const m=new T.Mesh(geo,mat);parent.add(m);m.position.set(x,y,z);return m;
}
function texture(w,h,paint){
 const e=document.createElement('canvas');e.width=w;e.height=h;
 paint(e.getContext('2d'),w,h);
 const t=new T.CanvasTexture(e);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
function grass(c,w,h){
 let seed=35217;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 c.scale(w/W,h/H);
 for(let i=0;i<16;i++){
  c.fillStyle=i%2?'#68ac3e':'#55a338';c.fillRect(0,i*H/16,W,H/16+.02);
 }
 const sun=c.createRadialGradient(W*.78,H*.31,1,W*.78,H*.31,W);
 sun.addColorStop(0,'#ffec663b');sun.addColorStop(1,'#064e4271');c.fillStyle=sun;c.fillRect(0,0,W,H);
 c.strokeStyle='#ffffe7';c.lineWidth=.117;c.strokeRect(.06,.06,W-.12,H-.12);
 const arc=(x,y,r,a=0,b=Math.PI*2)=>{c.beginPath();c.arc(x,y,r,a,b);c.stroke();};
 c.fillStyle='#fffee8';c.fillRect(0,H/2-.05,W,.1);arc(W/2,H/2,W*.169);
 for(let i=0;i<2;i++){
  const box=GOAL*.92,small=GOAL*.622;
  c.strokeRect(W/2-box,.05,2*box,H*.164);c.strokeRect(W/2-small,.05,2*small,H*.075);
  arc(W/2,H*.121,.095);arc(W/2,H*.121,H*.081,.59,Math.PI-.59);
  arc(0,.04,.84,0,Math.PI/2);arc(W,.04,.84,Math.PI/2,Math.PI);
  c.translate(W,H);c.rotate(Math.PI);
 }
 for(let i=0;i<68000;i++){
  c.fillStyle=i%2?'#effd883d':'#164b291f';c.fillRect(rand()*W,rand()*H,.013+rand()*.028,.014+rand()*.06);
 }
}
function makeField(scene){
 const mat=new T.MeshBasicMaterial({map:texture(W*56,H*56,grass)});
 mesh(scene,new T.PlaneGeometry(W,H),mat,W/2,0,H/2).rotation.x=-Math.PI/2;
 mesh(scene,new T.PlaneGeometry(155,155),new T.MeshLambertMaterial({color:0x669640}),W/2,-.045,H/2).rotation.x=-Math.PI/2;
 const white=plain(0xfffcf4),wood=new T.MeshLambertMaterial({color:0x9b5434});
 const netTex=texture(256,256,(c,w,h)=>{
  c.strokeStyle='#ffffffb8';c.lineWidth=2.8;
  for(let i=0;i<256;i+=32)for(let j=0;j<256;j+=32)c.strokeRect(i,j,32,32);
 });
 netTex.wrapS=T.RepeatWrapping;netTex.repeat.x=3;
 const net=new T.MeshBasicMaterial({map:netTex,side:T.DoubleSide,transparent:true,depthWrite:false});
 const home=new T.Group();
 for(let side=0;side<2;side++){
  const group=side?home:new T.Group();scene.add(group);group.position.set(W/2,0,side?H:0);
  if(side)group.rotation.y=Math.PI;
  const col=plain(side?0x3394ff:0xf03029);
  for(const s of [-1,1]){
   const x=s*GOAL/2;
   mesh(group,new T.CylinderGeometry(.112,.112,2.62,12),white,x,1.31,0);
   mesh(group,new T.BoxGeometry(.09,2.42,1.58),net,x,1.21,-.79);
   mesh(group,new T.BoxGeometry(.105,2.57,.105),col,x,1.28,-1.55);
   mesh(group,new T.BoxGeometry((W-GOAL)/2,.39,.21),wood,s*(W+GOAL)/4,.17,-.14);
   mesh(group,new T.BoxGeometry((W-GOAL)/2,.08,.23),col,s*(W+GOAL)/4,.39,-.14);
  }
  mesh(group,new T.CylinderGeometry(.105,.105,GOAL+.2,12),white,0,2.57,0).rotation.z=Math.PI/2;
  mesh(group,new T.BoxGeometry(GOAL,.08,1.61),net,0,2.48,-.78);
  mesh(group,new T.PlaneGeometry(GOAL,2.54),net,0,1.26,-1.54);
  mesh(group,new T.BoxGeometry(GOAL,.17,.12),col,0,2.53,-1.54);
  mesh(scene,new T.BoxGeometry(.22,.38,H),wood,side?W+.14:-.14,.17,H/2);
  mesh(scene,new T.BoxGeometry(.24,.055,H),white,side?W+.14:-.14,.37,H/2);
 }
 return home;
}
// White hexagonal panels meet twelve pentagons at the icosahedron vertices.
function makeBall(){
 const v=new T.IcosahedronGeometry(1,0).attributes.position,pts=[];
 for(let i=0;i<v.count;i++){
  const p=V().fromBufferAttribute(v,i);
  if(!pts.some(q=>q.distanceTo(p)<.001))pts.push(p);
 }
 const ball=new T.Group();
 // Project pentagonal patches onto the same spherical surface as the
 // white panels. Layered flat discs can disappear inside a spinning ball.
 const material=new T.MeshStandardMaterial({color:0xfffdf7});
 mesh(ball,new T.SphereGeometry(BR,32,24),material);
 const faces=[];
 for(const p of pts){
  const neighbours=pts.filter(q=>p.dot(q)>.4&&p!==q);
  const east=V().crossVectors(p,V(0,1,0)).normalize(),north=V().crossVectors(p,east);
  const angle=q=>Math.atan2(q.dot(north),q.dot(east));
  neighbours.sort((a,b)=>angle(a)-angle(b));
  const edges=neighbours.map(q=>p.clone().lerp(q,1/3).normalize());
  for(let i=0;i<5;i++){
   const a=edges[i],b=edges[(i+1)%5];
   const point=(u,v)=>p.clone().multiplyScalar(1-u-v).addScaledVector(a,u).addScaledVector(b,v).normalize().multiplyScalar(BR+.003).toArray();
   for(let j=0;j<4;j++)for(let k=0;k<4-j;k++){
    const u=j/4,v=k/4;
    faces.push(...point(u,v),...point(u+.25,v),...point(u,v+.25));
    if(j+k<3)faces.push(...point(u+.25,v),...point(u+.25,v+.25),...point(u,v+.25));
   }
  }
 }
 const patches=new T.BufferGeometry();
 patches.setAttribute('position',new T.Float32BufferAttribute(faces,3));patches.computeVertexNormals();
 mesh(ball,patches,new T.MeshStandardMaterial({color:0x142035}));
 return ball;
}
// Use a low sideline-free view. Give ground as the ball gets away, so a
// tackle or a rebound behind the bear can still be followed on a phone.
export function followCamera(camera,g,dt,reset=false){
 const p=g.players[0],b=g.ball,aspect=camera.aspect;
 const wide=aspect>1;
 // The scoring animation ends in a fresh kick-off at another location.
 reset ||= camera.userData.phase==='goal'&&g.phase==='play';
 camera.userData.phase=g.phase;
 const t=reset?1:1-Math.exp(-dt*12);
 // Over the bear’s shoulder, easing through centre as the play changes
 // flanks. Turn towards midfield gradually, never flip at a sideline.
 const span=Math.abs(p.x-b.x);
 const turn=-.386*Math.tanh((p.x-shoulder)/(W*.19))*clamp((W*.72-span)/(W*.5),0,1);
 const prev=camera.userData.turn??turn;
 const yaw=camera.userData.turn=reset?turn:prev+(turn-prev)*(1-Math.exp(-dt*5));
 const base=wide?9.8:8.65,back=Math.max(p.y,b.y)+base;
 const fov=wide?54:72+clamp(2.6*(span-6),0,26);
 const slope=wide?.28:.21,tilt=Math.atan(slope/Math.hypot(1,yaw));
 const width=Math.min(.99,aspect*Math.tan(fov*Math.PI/360)*Math.cos(tilt));
 // Intersect left and right frustum rays for the player, ball and posts.
 // Retreat along the ground, keeping the camera near eye level.
 const left=(yaw-width)/(1+yaw*width),right=(yaw+width)/(1-yaw*width);
 function interval(z,body,ball,post){
  return [Math.max(p.x+body-(z-p.y)*right,b.x+ball-(z-b.y)*right,W/2+GOAL/2+post-z*right),
          Math.min(p.x-body-(z-p.y)*left,b.x-ball-(z-b.y)*left,W/2-GOAL/2-post-z*left)];
 }
 const [min,max]=interval(back,1.55,1.8,.6);
 const extra=Math.max(0,(min-max)/(right-left));
 const desired=p.x-yaw*(base+extra+6)+(b.x-p.x)*.39;
 const target=V(clamp(desired,min-extra*right,max-extra*left),wide?4.43:3.96,back+extra);
 camera.position.lerp(target,t);
 camera.position.z=Math.max(camera.position.z,Math.max(p.y,b.y)+base*.75);
 // A ricochet can outrun the camera easing. Constrain the lag, too.
 const [lo,hi]=interval(camera.position.z,.68,.55,.12);
 const guard=Math.max(0,(lo-hi)/(right-left));
 camera.position.z=Math.min(H+20,camera.position.z+guard);
 camera.position.x=clamp(camera.position.x,lo-guard*right,hi-guard*left);
 const look=camera.position.clone().add(V(yaw*10,-10*slope,-10));
 if(camera.position.z===H+20){
  // Keep the park's boundary trees behind the lens on a full-width pass.
  const bearing=q=>Math.abs(Math.atan2(q.x-camera.position.x,camera.position.z-q.y)-Math.atan(yaw));
  const edge=Math.max(bearing(p),bearing(b))+.035;
  camera.fov=Math.max(fov,2*Math.atan(Math.tan(edge)/aspect)*180/Math.PI);
 }else camera.fov=fov;
 camera.lookAt(look);camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
export function pitchScene(){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(69,1,.08,170);
 scene.fog=new T.FogExp2(0xffefd7,.012);
 scene.add(new T.HemisphereLight(0xfffaff,0xb6ce92,1.7));
 const sun=new T.DirectionalLight(0xffe6bc,2.1);sun.position.set(14,20,5);scene.add(sun);
 const sky=texture(32,512,(c,w,h)=>{
  const grad=c.createLinearGradient(0,0,0,h);
  grad.addColorStop(0,'#2786d3');grad.addColorStop(.24,'#78cffa');grad.addColorStop(.4,'#ffedcd');grad.addColorStop(1,'#d9f6ff');
  c.fillStyle=grad;c.fillRect(0,0,w,h);
 });
 scene.background=sky;
 makePark(T,scene);
 const home=makeField(scene),ball=makeBall();scene.add(ball);
 const actors=[0,1,0,1].map((s,i)=>makeActor(T,s,i>1));
 actors.forEach((a,i)=>{if(i<2)a.root.scale.set(.92,.96,.92);scene.add(a.root);});
 const shade=new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:texture(64,64,c=>{
  const g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#0c2e18c0');g.addColorStop(.66,'#10261369');g.addColorStop(1,'#0b2b1d00');
  c.fillStyle=g;c.fillRect(0,0,64,64);
 })});
 const shadows=Array.from({length:5},(_,i)=>{
  const d=i===4?1.12:i<2?2.36:2.6,m=mesh(scene,new T.PlaneGeometry(d,d*.69),shade);m.rotation.x=-Math.PI/2;return m;
 });
 const dots=new T.InstancedMesh(new T.SphereGeometry(1,8,6),plain(0xffed63),90);dots.frustumCulled=false;scene.add(dots);
 const ghost=mesh(scene,new T.RingGeometry(.39,.46,28),new T.MeshBasicMaterial({color:0xffe76e,transparent:true,opacity:.84,depthTest:false,depthWrite:false}));
 ghost.renderOrder=10;
 return {scene,camera,actors,ball,shadows,dots,home,ghost};
}
export function makePitch(canvas,radar){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
 const {scene,camera,actors,ball,shadows,dots,home,ghost}=pitchScene();
 const rc=radar.getContext('2d');
 let v,fresh=true,steps=[0,0],foot=[-1,-1],stance=0;
 function screen(x,z,y=0){
  const p=V(x,y,z).project(camera);
  return {x:(1+p.x)*v.w/2,y:(1-p.y)*v.h/2};
 }
 function resize(map,dpr){
  v=map;camera.aspect=v.w/v.h;fresh=true;
  renderer.setPixelRatio(Math.min(2,dpr||1,Math.sqrt(1760000/(v.w*v.h))));
  renderer.setSize(v.w,v.h,false);
 }
 function reset(){fresh=true;steps=[0,0];foot=[-1,-1];stance=0;}
 function effect(g,name,i,clock){if(name==='kick')foot[i]=clock;}
 function draw(g,aim,clock,dt,reduce){
  followCamera(camera,g,dt,fresh||g.phase==='ready');fresh=false;
  const b=g.ball;
  // Carry the ball to the side of the near boot, so the character's
  // shoulders don't block the view of a forward dribble.
  const p0=g.players[0];
  const side=Math.tanh((shoulder-p0.x)*1.6);
  const offset=g.owner===0?side*.64*clamp((p0.y-b.y)*1.4,0,1)*clamp(1.3-Math.abs(b.x-p0.x),0,1):0;
  stance+=(offset-stance)*(g.phase==='ready'?1:1-Math.exp(-dt*17));
  home.visible=camera.position.z<H-2;
  // The near net is between the lens and play when defending. Show its
  // position on the radar and the field markings instead of obscuring play.
  for(const [i,p] of [...g.players,...g.keepers].entries()){
   const actor=actors[i],s=i%2,d=!i&&aim?.power?aim:{x:p.dx,y:p.dy},speed=Math.hypot(p.vx,p.vy);
   const target=Math.atan2(d.x,d.y),old=actor.root.rotation.y;
   actor.root.rotation.y=old+Math.atan2(Math.sin(target-old),Math.cos(target-old))*(dt&&g.phase==='play'&&!aim?Math.min(1,dt*19):1);
   const mood=g.scorer===null?'idle':g.scorer===s?'win':'lose';
   const jump=mood==='win'&&!reduce?Math.abs(Math.sin(clock*9))*.55:0;
   actor.root.position.set(p.x+(i?0:stance),jump,p.y);
   if(i<2)steps[i]+=speed*dt*2.7;
   const dive=(p.dive||0)*(s?1:-1);
   actor.pose({step:steps[i]||0,run:reduce?0:Math.min(1,speed/5),kick:i<2?Math.max(0,1-(clock-foot[i])/.25):0,stun:p.stun*3,
    mood,dive,save:(p.save||0)/.32});
   shadows[i].position.set(actor.root.position.x-.22,.014,p.y-.10);
  }
  ball.position.set(b.x,BR,b.y);
  if(!reduce)ball.rotateOnWorldAxis(V(b.vy,0,-b.vx).normalize(),Math.hypot(b.vx,b.vy)*dt/BR);
  shadows[4].position.set(b.x,.018,b.y);
  ghost.position.copy(ball.position);ghost.quaternion.copy(camera.quaternion);
  dots.count=0;
  if(aim?.power){
   const p=g.players[0],len=(4+25*aim.power**1.15)**2/16+.69;
   for(let r=1.42;r<=len&&dots.count<90;r+=.48){
    const x=p.x+aim.x*r,z=p.y+aim.y*r;
    if(x<0||x>W||z<0||z>H)break;
    const size=r<4?.117:.077;
    dots.setMatrixAt(dots.count++,new T.Matrix4().makeScale(size,size,size).setPosition(x,.26,z));
   }
   dots.instanceMatrix.needsUpdate=true;
  }
  renderer.render(scene,camera);
  rc.clearRect(0,0,96,132);
  rc.lineWidth=1.6;rc.strokeStyle='#ffffffae';rc.strokeRect(5,5,86,122);
  rc.strokeRect(5,66,86,.1);
  for(const [i,p] of [...g.players,...g.keepers,b].entries()){
   rc.beginPath();rc.arc(5+86*p.x/W,5+122*p.y/H,i===4?4.6:i>=2?4:6,0,Math.PI*2);
   rc.fillStyle=i===4?'#ffe768':i%2?'#ff5445':'#3aaaff';rc.fill();rc.stroke();
  }
 }
 return {resize,reset,draw,effect,screen};
}
