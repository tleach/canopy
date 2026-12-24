import * as T from './three.module.min.js';
import {W,L,R,BAULK,D,rails,holes,nearestPocket} from './snooker-table.js';
import {legalTarget,guides,cueSpeed,cueSlope} from './snooker-engine.js';
const half=W/2, end=L/2;
const colours={white:0xfff8e9,black:0x090c13,blue:0x0865e3,pink:0xff92ae,yellow:0xffca09,red:0xd7081d,green:0x04883d,brown:0x873822};
const V=(x,y,z)=>new T.Vector3(x,y,z);
const lerp=(a,b,t)=>a+(b-a)*t;
const axis=(yaw,pitch)=>V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
const rightOf=yaw=>V(Math.cos(yaw),0,-Math.sin(yaw));
const tangent=Math.tan(Math.PI/10);
const shotGuide=(frame,opts)=>guides(frame,Math.sin(opts.angle),-Math.cos(opts.angle),cueSpeed(opts.previewPower??opts.power,opts.spin),opts.spin);

// Keep the first few pixels readable, then spread the gold prediction in
// world space. A finer cut produces a wider, softer fan for the same travel.
const beamWidth=6;
const spread=(origin,p,angle)=>Math.hypot(p.x-origin.x,p.z-origin.z)*Math.tan(angle);
const feather=t=>Math.max(0,Math.exp(-4.5*t*t)-.011);
function softBeam(ctx,w,h){
 const across=ctx.createLinearGradient(0,0,0,h);
 for(let i=0;i<=32;i++)across.addColorStop(i/32,'rgba(255,255,255,'+feather(i/16-1)+')');
 ctx.fillStyle=across;ctx.fillRect(0,0,w,h);
 const length=ctx.createLinearGradient(0,0,w,0);
 length.addColorStop(0,'#fff');length.addColorStop(.5,'#fffc');length.addColorStop(1,'#fff0');
 ctx.globalCompositeOperation='destination-in';
 ctx.fillStyle=length;ctx.fillRect(0,0,w,h);
}

// Each rail meets the pocket iron at a squared timber joint. The rubber continues
// past that joint, using the same circular nose profile as the collision solver.
const railWidth=.118,joint=.1;
const lip=Math.max(...rails.flat().map(p=>Math.max(Math.abs(p.x)-half,Math.abs(p.z)-end)));
const arcPoints=(x,z,r,a,b,n=24)=>Array.from({length:n+1},(_,i)=>{
 const t=lerp(a,b,i/n);
 return {x:x+r*Math.cos(t),z:z+r*Math.sin(t)};
});
const cushions=rails.map(nose=>{
 const a=nose[0],b=nose.at(-1),across=Math.abs(b.x-a.x)>Math.abs(b.z-a.z);
 const tx=across?Math.sign(b.x-a.x):0,tz=across?0:Math.sign(b.z-a.z);
 const nx=-tz,nz=tx,x=nx*half,z=nz*end+Math.sign(a.z+b.z)*Math.abs(tz)*end/2;
 const pos=(along,offset)=>({x:x+tx*along+nx*offset,z:z+tz*along+nz*offset});
 const depthPoint=p=>pos((p.x-x)*tx+(p.z-z)*tz,lip);
 const outline=[...nose,depthPoint(b),depthPoint(a)].filter((p,i,all)=>{
  const q=all[(i+1)%all.length];
  return Math.hypot(q.x-p.x,q.z-p.z)>1e-8;
 });
 return {outline,pos,rotation:Math.atan2(nx,nz),len:(tx?W:end)-2*joint};
});

// Work in the local coordinates of one corner or one middle. Both renderers
// use the same leather, stitching and recessed openings.
const irons=holes.map(hole=>{
 const corner=!!hole.z,sx=Math.sign(hole.x),sz=Math.sign(hole.z)||1;
 const at=(u,v)=>({x:sx*(half+u),z:sz*((corner?end:0)+v)});
 const centre=Math.abs(hole.x)-half;
 function curve(inset){
  const r=hole.r+inset,angle=Math.acos((lip-centre)/r);
  return arcPoints(centre,corner?centre:0,r,-angle,corner?Math.PI/2+angle:angle,36)
    .map(p=>at(p.x,p.z));
 }
 const bend=.024;
 const outside=corner?arcPoints(bend,bend,railWidth-bend,Math.PI/2,0):[];
 const mirror=(u,v)=>corner?at(v,u):at(u,-v);
 const outline=[at(lip,-joint),...curve(.002),mirror(lip,-joint),mirror(railWidth,-joint),
  ...outside.map(p=>at(p.x,p.z)),at(railWidth,-joint)];
 return {hole,outline,seam:curve(.009),studs:[at(.078,-.084),mirror(.078,-.084)]};
});

function sinkingBall(drop){
 const {x,z,dx,dz,time,speed=0}=drop,hole=nearestPocket(x,z);
 // Gravity carries the ball below the bed. The lip supports a slow roller
 // until its centre has moved far enough inwards to clear the edge.
 const fall=4.905*time*time,depth=Math.min(R,fall);
 const roll=Math.sqrt(depth*(2*R-depth));
 const travel=Math.min(hole.r,speed*time);
 const u=x+dx*travel-hole.x,v=z+dz*travel-hole.z;
 const scale=Math.min(1-time/.18,(hole.r-roll)/(Math.hypot(u,v)||1));
 return {x:hole.x+u*scale,z:hole.z+v*scale,y:R-fall,hole};
}

// Fit the actual projected corners inside the viewport, including the rails.
function tablePose(aspect,cue,{yaw,pitch,zoom=1,gutter}){
 const usable=gutter?Math.max(.25,1-gutter.left-gutter.right):1;
 aspect*=usable;
 const back=axis(yaw,pitch),right=rightOf(yaw),up=back.clone().cross(right);
 let fit=0,shiftX=0,shiftY=0;
 const corners=[];
 for(const x of [-half-.13,half+.13])for(const z of [-end-.13,end+.13])for(const y of [0,.055]){
  const corner=V(x,y,z);
  const u=corner.dot(right)/(aspect*tangent),v=corner.dot(up)/tangent,depth=corner.dot(back);
  corners.push({u,v,depth});
  fit=Math.max(fit,depth+Math.max(Math.abs(u),Math.abs(v))/.963);
 }
 // Centre the projected rails instead of the felt's midpoint. This leaves
 // room for the near cushion without wasting space above the far one.
 let lo=Math.max(...corners.map(p=>p.depth))+.01;
 for(let iteration=0;iteration<12;iteration++){
  const d=(lo+fit)/2;
  let left=Infinity,top=-Infinity,bottom=Infinity,rightEdge=-Infinity;
  for(const p of corners){
   const u=p.u/(d-p.depth),v=p.v/(d-p.depth);
   left=Math.min(left,u);rightEdge=Math.max(rightEdge,u);
   top=Math.max(top,v);bottom=Math.min(bottom,v);
  }
  if(Math.max(rightEdge-left,top-bottom)>1.926)lo=d;
  else{fit=d;shiftX=(left+rightEdge)/2;shiftY=(top+bottom)/2;}
 }
 const target=V(cue.x,0,cue.z).multiplyScalar(Math.min(.85,1-1/zoom));
 return {yaw,pitch,target,dist:fit/zoom,lens:tangent,
  shiftX:usable*shiftX/zoom+(gutter?gutter.right-gutter.left:0),shiftY:shiftY/zoom};
}

// Match the lens to the requested ball size. The off-axis perspective
// keeps the ball low in the frame and gives long shots room up-table.
function cuePose(aspect,cue,opts){
 const {yaw,zoom}=opts,dx=Math.sin(yaw),dz=Math.cos(yaw);
 const rail=Math.max(.01,Math.min(dx?(Math.sign(dx)*half-cue.x)/dx:Infinity,dz?(Math.sign(dz)*end-cue.z)/dz:Infinity));
 const narrow=Math.max(0,Math.min(1,1.5-aspect));
 const high=Math.max(0,Math.min(1,(opts.pitch-.32)/.58));
 // Raise the eye and the butt of the cue when playing away from a rail.
 const clearance=Math.min(.35,.038/(rail+.006))+.11+Math.max(0,.15-.75*rail);
 const pitch=Math.max(Math.atan(clearance),Math.atan2(.021,rail+.002),opts.pitch+(.075+.055*narrow)*(1-high));
 const size=(.08+.012*narrow)*Math.min(1.7,zoom)*(1-.32*high);
 const lens=Math.max(tangent+.052*narrow,(Math.sin(pitch)/1.30-R/(4*size))/Math.cos(pitch));
 const dist=R/(size*lens);
 return {yaw,pitch,rail,target:V(cue.x,R,cue.z),lens,dist,shiftX:0,shiftY:.44};
}

function shaftPose(aspect,cue,opts){
 const {spin={x:0,y:0},angle,pull=0}=opts;
 const {rail,pitch,lens,dist}=cuePose(aspect,cue,{...opts,yaw:-angle});
 const side=spin.x*R*.48,height=spin.y*R*.48;
 const contact=Math.sqrt(R*R-side*side-height*height);
 const slope=cueSlope(cue,Math.sin(angle),-Math.cos(angle),spin);
 // Keep the tip on screen through the whole backswing at high magnification.
 const limit=.39*dist*lens/(Math.sin(pitch)+.39*lens*Math.cos(pitch));
 const gap=.005+pull*(opts.focus?Math.min(.22,Math.max(.04,limit-contact-.005)):.22);
 const back=axis(-angle,0),right=rightOf(-angle);
 const spot=V(cue.x,R+height,cue.z).addScaledVector(right,side).addScaledVector(back,contact);
 const tip=spot.clone().addScaledVector(back,gap);
 tip.y+=gap*slope;
 return {tip,slope,back,right,spot,rail};
}

// Aim and placement both use the same camera as the renderer.
export function tableCamera(){
 const camera=new T.PerspectiveCamera(36,1,.018,100);
 function update(width,height,frame,opts){
  const cue=frame.balls[0],aspect=camera.aspect=width/height;
  const pose=opts.focus?cuePose(aspect,opts.origin||cue,opts):tablePose(aspect,cue,opts);
  if(opts.focus&&opts.overview>0){
   const t=Math.min(1,opts.overview),table=tablePose(aspect,cue,opts.table);
   const delta=table.yaw-pose.yaw;
   pose.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*t;
   pose.target.lerp(table.target,t);
   pose.dist*=Math.pow(table.dist/pose.dist,t);
   for(const name of ['pitch','lens','shiftX','shiftY'])pose[name]=lerp(pose[name],table[name],t);
  }
  const {yaw,pitch,dist,target,lens,shiftX,shiftY}=pose;
  const back=axis(yaw,pitch);
  camera.position.copy(target).addScaledVector(back,dist);
  camera.fov=Math.atan(lens)*360/Math.PI;
  camera.up.copy(back).cross(rightOf(yaw));
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8]+=shiftX;
  camera.projectionMatrix.elements[9]+=shiftY;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld();
 }
 const plane=new T.Plane(V(0,1,0),-R),ray=new T.Raycaster();
 function point(u,v){
  ray.setFromCamera({x:2*u-1,y:1-2*v},camera);
  return ray.ray.intersectPlane(plane,new T.Vector3());
 }
 return {camera,update,point};
}

function surface(width,height,paint){
 const c=document.createElement('canvas');
 c.width=width;c.height=height;
 paint(c.getContext('2d'),width,height);
 const map=new T.CanvasTexture(c);
 map.colorSpace=T.SRGBColorSpace;
 map.anisotropy=4;
 return map;
}
function baize(ctx,w,h){
 const light=ctx.createRadialGradient(w*.49,h*.46,w*.1,w*.5,h*.5,h*.63);
 light.addColorStop(0,'#2ca974');light.addColorStop(.7,'#19845e');light.addColorStop(1,'#0e644c');
 ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
 const pixels=ctx.getImageData(0,0,w,h),a=pixels.data;
 for(let i=0;i<a.length;i+=4){
  const n=Math.floor(Math.random()*14)-7;
  a[i]+=n;a[i+1]+=n;a[i+2]+=n;
 }
 ctx.putImageData(pixels,0,0);
 ctx.save();ctx.scale(w/W,h/L);ctx.translate(half,end);
 ctx.lineWidth=.004;ctx.strokeStyle='#e3f7debd';ctx.fillStyle='#ecfff0a8';
 ctx.beginPath();ctx.moveTo(-half,BAULK);ctx.lineTo(half,BAULK);
 ctx.moveTo(D,BAULK);ctx.arc(0,BAULK,D,0,Math.PI);ctx.stroke();
 for(const [x,z] of [[0,0],[0,-L/4],[0,-end+.324],[-D,BAULK],[0,BAULK],[D,BAULK]]){
  ctx.beginPath();ctx.arc(x,z,.005,0,Math.PI*2);ctx.fill();
 }
 ctx.restore();
 for(let i=0;i<24;i++){
  ctx.strokeStyle='rgba(0,16,6,'+(.079*(1-i/24))+')';ctx.lineWidth=2;ctx.strokeRect(i,i,w-2*i,h-2*i);
 }
}
function timber(ctx,w,h){
 ctx.fillStyle='#703627';ctx.fillRect(0,0,w,h);
 for(let i=0;i<h*2;i++){
  const y=Math.random()*h;
  ctx.lineWidth=.4+Math.random()*1.5;
  ctx.strokeStyle=Math.random()<.48?'#ffd59116':'#20071028';
  ctx.beginPath();ctx.moveTo(0,y);ctx.bezierCurveTo(.36*w,y+7,.64*w,y-6,w,y);ctx.stroke();
 }
}
function room(ctx,w,h){
 ctx.fillStyle='#162621';ctx.fillRect(0,0,w,h);
 ctx.translate(w/2,h/2);
 ctx.rotate(Math.PI/4);
 const d=42;
 ctx.strokeStyle='#ae9a6118';ctx.lineWidth=2;
 for(let i=-w;i<=w;i+=d){
  ctx.beginPath();ctx.moveTo(i,-h);ctx.lineTo(i,h);ctx.moveTo(-w,i);ctx.lineTo(w,i);ctx.stroke();
  for(let j=-h;j<=h;j+=d){
   ctx.fillStyle='#dbc18519';ctx.fillRect(i-3,j-3,6,6);
  }
 }
}
// Wrap a softly lit timber panel around the hall. A single unlit mesh
// keeps the down-the-cue background inexpensive even on a phone.
function panelling(ctx,w,h){
 const wash=ctx.createLinearGradient(0,0,0,h);
 for(const [p,c] of [[0,'#061315'],[.46,'#102623'],[.72,'#22423c'],[1,'#0b1413']])wash.addColorStop(p,c);
 ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
 for(let i=0;i<5;i++){
  const x=18+100*i;
  ctx.strokeStyle='#071614';ctx.lineWidth=7;ctx.strokeRect(x,104,76,254);
  ctx.strokeStyle='#9e8d5850';ctx.lineWidth=2;ctx.strokeRect(x+4,108,68,246);
 }
 for(const [y,height,colour] of [[357,160,'#281e1b'],[357,5,'#c29a5a'],[363,4,'#0d0e0e'],[370,5,'#64452c'],[488,24,'#0c0b09']]){
  ctx.fillStyle=colour;ctx.fillRect(0,y,w,height);
 }
 ctx.strokeStyle='#563a29';ctx.lineWidth=3;
 for(let i=0;i<5;i++)ctx.strokeRect(17+100*i,386,78,89);
 const glow=ctx.createRadialGradient(w/2,251,8,w/2,251,224);
 glow.addColorStop(0,'#ffecb6d4');glow.addColorStop(.21,'#ffab445c');glow.addColorStop(1,'#ffb84c00');
 ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 ctx.fillStyle='#372719';ctx.fillRect(240,198,32,104);
 ctx.fillStyle='#cca266';ctx.fillRect(243,201,26,98);
 ctx.fillStyle='#fff5d4';ctx.fillRect(246,208,20,84);
}
function shadow(ctx,w,h){
 const g=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
 g.addColorStop(0,'#000000ed');g.addColorStop(.42,'#000000a6');g.addColorStop(.72,'#00000025');g.addColorStop(1,'#00000000');
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
}

function buildScene(renderer,camera){
 const scene=new T.Scene();
 scene.background=new T.Color(0x101915);
 scene.fog=new T.FogExp2(0x08130f,.019);
 const light=new T.HemisphereLight(0xfff7e8,0xbbd8cc,1.9);
 scene.add(light);
 for(const [x,z,intensity] of [[-2,-1,1.13],[3,2,.77]]){
  const source=new T.DirectionalLight(0xfff7eb,intensity);
  source.position.set(x,5,z);scene.add(source);
 }
 const phong=(color,extras={})=>new T.MeshPhongMaterial({color,...extras});
 const mesh=(geometry,material,x,y,z,parent=scene)=>{
  const o=new T.Mesh(geometry,material);o.position.set(x,y,z);parent.add(o);return o;
 };
 const unitBox=new T.BoxGeometry();
 function box(mat,x,y,z,w,h,d){
  const o=mesh(unitBox,mat,x,y,z);
  o.scale.set(w,h,d);return o;
 }
 function plane(mat,x,y,z,w,d){
  const o=mesh(new T.PlaneGeometry(w,d),mat,x,y,z);
  o.rotation.x=-Math.PI/2;return o;
 }
 function disc(mat,x,y,z,r){
  const o=mesh(new T.CircleGeometry(r,48),mat,x,y,z);
  o.rotation.x=-Math.PI/2;return o;
 }
 const wood=phong(0xffffff,{map:surface(512,96,timber),shininess:44});
 const walnut=phong(0x411f1b),leather=phong(0x342119),gold=phong(0xc4934f,{specular:0xf8dfb2,shininess:55});
 const trim=phong(0x033d2a),rubber=phong(0x11764e),black=new T.MeshBasicMaterial({color:0x050809});
 const shadowMap=surface(128,128,shadow);
 const shade=new T.MeshBasicMaterial({map:shadowMap,transparent:true,opacity:.83,depthWrite:false});
 const floor=surface(512,512,room);
 floor.wrapS=floor.wrapT=T.RepeatWrapping;floor.repeat.set(28,28);
 plane(new T.MeshBasicMaterial({map:floor}),0,-.8,0,60,60);
 plane(shade,0,-.795,0,5,8);
 const wall=surface(512,512,panelling);
 wall.wrapS=T.RepeatWrapping;wall.repeat.x=10;
 mesh(new T.CylinderGeometry(5.6,5.6,3.8,60,1,true),
  new T.MeshBasicMaterial({map:wall,side:T.BackSide}),0,1.1,0);
 for(const sx of [-1,1])for(const z of [-1.52,0,1.52]){
  mesh(new T.CylinderGeometry(.085,.055,.69,16),walnut,sx*.79,-.455,z);
  mesh(new T.CylinderGeometry(.07,.07,.07,16),gold,sx*.79,-.76,z);
 }
 // Form an actual opening through the bed and cabinet, so the equator
 // of a falling ball is occluded by the far lip at an oblique angle.
 function shape(outline){
  return new T.Shape(outline.map(p=>new T.Vector2(p.x,-p.z)));
 }
 function solid(profile,mat,bottom,top){
  const geom=new T.ExtrudeGeometry(profile,{depth:top-bottom,curveSegments:32,bevelEnabled:false});
  const obj=mesh(geom,mat,0,bottom,0);
  obj.rotation.x=-Math.PI/2;
  return obj;
 }
 const bed=shape([[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>({x:i*(half+.08),z:j*(end+.08)})));
 for(const {x,z,r} of holes){
  const cut=new T.Path();
  cut.absarc(x,-z,r,0,Math.PI*2,false);
  bed.holes.push(cut);
 }
 solid(bed,walnut,-.195,-.002);
 for(const sign of [-1,1]){
  box(gold,0,-.11,sign*(end+.08),W+.164,.008,.004);
  box(gold,sign*(half+.08),-.11,0,.004,.008,L+.164);
 }
 const cloth=new T.ShapeGeometry(bed,32);
 const {position,uv}=cloth.attributes;
 for(let i=0;i<position.count;i++)uv.setXY(i,.5+position.getX(i)/W,.5+position.getY(i)/L);
 mesh(cloth,new T.MeshBasicMaterial({map:surface(1024,2048,baize)}),0,0,0).rotation.x=-Math.PI/2;
 const liner=surface(16,128,(ctx,w,h)=>{
  const wash=ctx.createLinearGradient(0,0,0,h);
  for(const [p,c] of [[0,'#1a543e'],[.04,'#0c3528'],[.19,'#110f0d'],[.65,'#040505'],[1,'#010203']])wash.addColorStop(p,c);
  ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
 });
 const well=new T.MeshBasicMaterial({map:liner,side:T.BackSide});
 const thread=new T.LineDashedMaterial({color:0xab825b,dashSize:.003,gapSize:.002});
 for(const {hole,outline,seam,studs} of irons){
  const {x,z,r}=hole;
  // A dark taper and a deep base sit entirely below the cloth.
  mesh(new T.CylinderGeometry(r,r-.009,.16,64,1,true),well,x,-.08,z);
  disc(black,x,-.16,z,r);
  solid(shape(outline),leather,-.033,.043);
  const stitch=new T.Line(new T.BufferGeometry().setFromPoints(seam.map(p=>V(p.x,.0433,p.z))),thread);
  stitch.computeLineDistances();scene.add(stitch);
  for(const stud of studs){
   disc(walnut,stud.x,.0432,stud.z,.0058);
   disc(gold,stud.x,.0435,stud.z,.0044);
  }
 }
 for(const {outline,pos,rotation,len} of cushions){
  function strip(mat,from,to,y,h){
   const p=pos(0,(from+to)/2);
   box(mat,p.x,y,p.z,len,h,to-from).rotation.y=rotation;
  }
  strip(wood,lip,railWidth,.005,.075);
  strip(gold,.046,.048,.0429,.001);
  strip(walnut,.111,railWidth,.0429,.001);
  // Fixed nose height, continuous curved ends and the felt wrapped behind
  // both jaws. Keep all profile samples exactly on the collision boundary.
  const pad=solid(shape(outline),rubber,.0002,.034);
  pad.name='Cushion';
  strip(trim,lip-.003,lip,.035,.002);
  for(const f of [-.25,0,.25]){
   const p=pos(f*len,.078);disc(gold,p.x,.043,p.z,.005);
  }
 }
 const baulkArea=mesh(new T.CircleGeometry(D,48,Math.PI,Math.PI),
  new T.MeshBasicMaterial({color:0xffe190,opacity:.36,transparent:true,depthWrite:false}),0,.0007,BAULK);
 baulkArea.rotation.x=-Math.PI/2;
 const lamps=surface(256,128,(ctx,w,h)=>{
  ctx.fillStyle='#080909';ctx.fillRect(0,0,w,h);
  for(let i=0;i<4;i++){
   ctx.fillStyle='#fffef6';ctx.fillRect(24+64*i,22,24,7);
   ctx.fillStyle='#ffeca1';ctx.fillRect(26+64*i,31,20,2);
  }
 });
 lamps.mapping=T.EquirectangularReflectionMapping;
 const sphere=new T.SphereGeometry(R,32,24);
 const materials=Object.fromEntries(Object.entries(colours).map(([name,value])=>[name,phong(value,{specular:0x777777,shininess:115,envMap:lamps,reflectivity:.56,combine:T.AddOperation})]));
 const balls=[],shadows=[],falling=[];
 function addBall(b){
  balls.push(mesh(sphere,materials[b.colour],b.x,R,b.z));
  const blob=plane(shade,b.x,.001,b.z,R*3.4,R*3.4);
  shadows.push(blob);
 }
 // Tapered ash shaft, pale ferrule and chalked leather tip.
 const cue=new T.Group();cue.renderOrder=5;scene.add(cue);
 function part(mat,a,b,r1,r2){
  const obj=mesh(new T.CylinderGeometry(r2,r1,b-a,16),mat.clone(),0,0,(a+b)/2,cue);
  obj.rotation.x=Math.PI/2;
 }
 part(phong(0x589ac1),0,.005,.0046,.0048);
 part(phong(0xffe6bc),.005,.025,.0048,.005);
 part(phong(0xe4b975),.025,.93,.005,.011);
 part(walnut,.93,1.415,.011,.014);
 part(gold,.945,.966,.0118,.0118);part(gold,1.39,1.402,.0144,.0144);
 const guide=new T.Group();scene.add(guide);
 const white=0xfffbea,warning=0xff805d;
 // WebGL lines are a single hardware pixel on iPhones. Use camera-facing
 // ribbons for the shot paths, keeping their thickness legible at distance.
 const stripe=surface(32,2,ctx=>{ctx.fillStyle='white';ctx.fillRect(0,0,21,2);});
 stripe.wrapS=T.RepeatWrapping;
 const cameraAxis=V(0,0,0);
 function trail(color,width,texture=stripe){
  const geom=new T.BufferGeometry(),indices=[];
  const xyz=new T.BufferAttribute(new Float32Array(24*3),3);
  const uv=new T.BufferAttribute(new Float32Array(24*2),2);
  geom.setAttribute('position',xyz);geom.setAttribute('uv',uv);
  for(let i=0;i<22;i+=2)indices.push(i,i+1,i+2,i+1,i+3,i+2);
  geom.setIndex(indices);
  const mat=new T.MeshBasicMaterial({map:texture,color,transparent:true,opacity:.95,depthWrite:false,side:T.DoubleSide});
  const ribbon=mesh(geom,mat,0,0,0,guide);ribbon.frustumCulled=false;
  const soft=texture!==stripe;
  if(soft)ribbon.name='Object prediction';
  return (points,height,ink=color,angle=0)=>{
   ribbon.visible=points.length>1;
   if(!ribbon.visible)return;
   mat.color.setHex(ink);
   const length=points.length;
   const span=Math.hypot(points[0].x-points.at(-1).x,points[0].z-points.at(-1).z)||1;
   let pixels=0,previous;
   for(let i=0;i<length;i++){
    const a=points[Math.max(0,i-1)],b=points[Math.min(length-1,i+1)];
    const p=V(points[i].x,R,points[i].z),sight=camera.position.clone().sub(p);
    const depth=sight.dot(cameraAxis);
    const offset=V(b.x-a.x,0,b.z-a.z).cross(sight).normalize()
     .multiplyScalar(width*depth/(camera.projectionMatrix.elements[5]*height)+spread(points[0],p,angle));
    const s=p.clone().project(camera);
    if(i)pixels+=Math.hypot((s.x-previous.x)*camera.aspect,s.y-previous.y)*height/2;
    previous=s;
    xyz.setXYZ(i*2,p.x-offset.x,p.y-offset.y,p.z-offset.z);
    xyz.setXYZ(i*2+1,p.x+offset.x,p.y+offset.y,p.z+offset.z);
    const u=soft?Math.hypot(p.x-points[0].x,p.z-points[0].z)/span:pixels/12;
    uv.setXY(i*2,u,0);uv.setXY(i*2+1,u,1);
   }
   xyz.needsUpdate=uv.needsUpdate=true;
   geom.setDrawRange(0,6*(length-1));
  };
 }
 const aimPath=trail(white,1.9),cuePath=trail(0x92e4ff,1.9);
 const objectPath=trail(0xffdf7f,beamWidth,surface(64,128,softBeam));
 const beyond=new T.Line(new T.BufferGeometry().setFromPoints([V(0,0,0),V(0,0,0)]),
  new T.LineBasicMaterial({color:white,transparent:true,opacity:.5,depthWrite:false}));
 beyond.frustumCulled=false;guide.add(beyond);
 const ghost=mesh(new T.RingGeometry(R*.84,R,48),
  new T.MeshBasicMaterial({color:white,side:T.DoubleSide,transparent:true,depthWrite:false}),0,R,0,guide);
 const marker=mesh(new T.CircleGeometry(.0042,24),
  new T.MeshBasicMaterial({color:0xb42328,transparent:true,depthWrite:false,depthTest:false}),0,R,0,guide);
 marker.renderOrder=10;
 function update(frame,opts){
  while(balls.length<frame.balls.length)addBall(frame.balls[balls.length]);
  balls.forEach((o,i)=>{
   const b=frame.balls[i];
   const drop=frame.shot?.drops?.[i];
   o.visible=!!(b?.alive||drop);
   shadows[i].visible=!!b?.alive;
   if(!o.visible)return;
   if(drop){
    const p=sinkingBall(drop);
    o.position.set(p.x,p.y,p.z);
    const light=Math.max(0,1-(drop.time/.145)**2);
    const original=materials[b.colour];
    falling[i]??=original.clone();
    o.material=falling[i];
    o.material.color.copy(original.color).multiplyScalar(light);
    o.material.specular.copy(original.specular).multiplyScalar(light);
    o.material.reflectivity=original.reflectivity*light;
   }else{
    o.material=materials[b.colour];
    o.position.set(b.x,R,b.z);
   }
   shadows[i].position.set(b.x+.003,.001,b.z+.003);
  });
  const a=frame.balls[0];
  baulkArea.visible=opts.placing;
  guide.visible=!opts.placing&&!opts.hideCue&&!frame.rolling&&!frame.over&&a.alive;
  cue.visible=guide.visible;
  if(guide.visible){
   const p=shotGuide(frame,opts),ink=!p.ball||legalTarget(frame,p.ball)?white:warning;
   const height=renderer.domElement?.clientHeight||480;
   camera.getWorldDirection(cameraAxis).negate();
   aimPath(p.entryPath||[a,p.stop||p],height,ink);
   objectPath(p.objectPath,height,undefined,p.uncertainty);cuePath(p.cuePath,height);
   beyond.visible=!!p.stop;
   if(p.stop){
    const pos=beyond.geometry.attributes.position;
    pos.setXYZ(0,p.stop.x,R,p.stop.z);pos.setXYZ(1,p.x,R,p.z);
    pos.needsUpdate=true;
   }
   ghost.position.set(p.x,R,p.z);ghost.quaternion.copy(camera.quaternion);
   ghost.material.color.setHex(ink);ghost.material.opacity=p.stop ? .45 : .92;
   const {tip,slope,spot,rail}=shaftPose(camera.aspect,a,opts);
   marker.visible=!!(opts.focus&&(opts.spin?.x||opts.spin?.y));
   marker.position.copy(spot);marker.quaternion.copy(camera.quaternion);
   // Keep the stick visible above the near cushion for a tight rail shot.
   for(const part of cue.children)part.material.depthTest=!opts.focus||rail>.16;
   cue.position.copy(tip);
   cue.rotation.order='YXZ';cue.rotation.y=-opts.angle;cue.rotation.x=-Math.atan(slope);
  }
  renderer.render(scene,camera);
 }
 return update;
}

export function createView(canvas){
 const {camera,update,point}=tableCamera();
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
 const renderer=gl?new T.WebGLRenderer({canvas,context:gl,alpha:false,antialias:true}):null;
 const render3d=renderer?buildScene(renderer,camera):null;
 const ctx=renderer?null:canvas.getContext('2d');
 let w=0,h=0;
 function project(x,y,z){
  const p=V(x,y,z).applyMatrix4(camera.matrixWorldInverse),depth=-p.z;
  const m=camera.projectionMatrix.elements;
  // Retain homogeneous screen coordinates for clipping polygons that
  // cross behind the eye, common when looking along the cue.
  const u=(p.x*m[0]+depth*(1-m[8]))*w/2;
  const v=(depth*(1+m[9])-p.y*m[5])*h/2;
  const d=Math.max(camera.near,depth);
  return {x:u/d,y:v/d,depth,u,v,radius:R*m[5]*h/(2*d)};
 }
 function render(frame,opts){
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if(!width||!height)return;
  if(w!==width||h!==height){
   w=width;h=height;
   const dpr=Math.min(window.devicePixelRatio||1,2,Math.sqrt(2350000/(w*h)));
   if(renderer){renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);}
   else{canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);}
  }
  update(w,h,frame,opts);
  if(renderer)render3d(frame,opts);
  else flatView(ctx,frame,opts,project,w,h);
 }
 return {render,point,gpu:!!renderer};
}
// The same camera projection, aim and physics work on a 2D canvas when
// the browser declines to allocate a WebGL context.
function flatView(ctx,frame,opts,project,width,height){
  ctx.save();
  ctx.lineJoin=ctx.lineCap='round';
  const X=W/2,Z=L/2,point=(x,z,y=0)=>project(x,y,z);
  function path(points,fill,stroke,weight=1){
    const near=.018;
    ctx.beginPath();
    let prev=fill?points.at(-1):null;
    for(const p of points){
      let visible=prev&&prev.depth>=near;
      if(prev&&visible!==(p.depth>=near)){
        const t=(near-prev.depth)/(p.depth-prev.depth);
        const x=lerp(prev.u,p.u,t)/near,y=lerp(prev.v,p.v,t)/near;
        if(fill||visible)ctx.lineTo(x,y);else ctx.moveTo(x,y);
        visible=true;
      }
      if(p.depth>=near){
        if(fill||visible)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);
      }
      prev=p;
    }
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=weight;ctx.stroke();}
  }
  function disk(x,y,r,fill,edge){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(edge){ctx.strokeStyle=edge;ctx.lineWidth=1.3;ctx.stroke();}
  }
  const projectPath=(points,y=0)=>points.map(p=>point(p.x,p.z,y));
  const arc=(x,z,r,length=2*Math.PI,y=0)=>projectPath(arcPoints(x,z,r,0,length,32),y);
  const rim=(d,y=0)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>point(i*(X+d),j*(Z+d),y));
  const centre=opts.focus?{x:width/2,y:height*.6}:point(0,0);
  const radius=opts.focus?Math.max(width,height):Math.max(1,...rim(0).map(p=>Math.hypot(p.x-centre.x,p.y-centre.y)));
  function light(a,b){
    const g=ctx.createRadialGradient(centre.x,centre.y,0,centre.x,centre.y,radius);
    g.addColorStop(0,a);g.addColorStop(1,b);return g;
  }
  ctx.fillStyle=light('#38413b','#0e1716');ctx.fillRect(0,0,width,height);
  const wood=ctx.createLinearGradient(0,0,width,height);
  ['#361c15','#985936','#4b2319','#834125','#2d140d'].forEach((colour,i)=>wood.addColorStop(i/4,colour));
  const edge=rim(.08,.001),base=rim(.08,-.13);
  ctx.shadowBlur=18;ctx.shadowColor='#000b';path(base,'#1b100d');ctx.shadowBlur=0;
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    path([edge[i],edge[j],base[j],base[i]],i%2?'#3b1b10':'#532b1b','#21150e');
  }
  path(edge,light('#219360','#086140'));
  for(const {hole,outline,seam,studs} of irons){
    const {x,z,r}=hole;
    const opening=arc(x,z,r);
    path(opening,'#070909','#0b382c',1.5);
    ctx.save();ctx.clip();
    path(arc(x,z,r*.95,Math.PI*2,-.01),'#020304');
    ctx.restore();
    path(projectPath(outline,.043),'#392419','#28140e',.7);
    path(projectPath(seam,.0433),null,'#b5865c',.7);
    for(const stud of studs)path(arc(stud.x,stud.z,.0044,Math.PI*2,.0435),'#d7ad64');
  }
  for(const {outline,pos,len} of cushions){
    const side=len/2;
    const plank=[pos(-side,lip),pos(side,lip),pos(side,railWidth),pos(-side,railWidth)];
    path(projectPath(plank,.0425),wood,'#471c0b',.8);
    path(projectPath([pos(-side,.047),pos(side,.047)],.043),null,'#ca9459',.8);
    for(const f of [-.25,0,.25]){
      const p=pos(f*len,.078);path(arc(p.x,p.z,.005,Math.PI*2,.043),'#d7ad64');
    }
    const upper=projectPath(outline,.034),lower=projectPath(outline);
    for(let i=1;i<upper.length;i++)path([lower[i-1],lower[i],upper[i],upper[i-1]],'#085137');
    path(upper,'#106948','#0a563a',.6);
  }
  const chalk='#fffee68c';
  path([point(-X,BAULK),point(X,BAULK)],null,chalk);
  path(arc(0,BAULK,D,Math.PI),opts.placing?'#fff39b35':null,opts.placing?'#ffeb9a':chalk,opts.placing?2:1);
  for(const z of [0,-L/4,-Z+.324]){
    const p=point(0,z);if(p.depth>0)disk(p.x,p.y,1.3,chalk);
  }
  const sphere=(x,z,y=R)=>{
    const p=point(x,z,y);
    return {...p,r:Math.max(1.6,p.radius)};
  };
  // Nested translucent silhouettes reproduce the feathered texture on
  // Canvas. No centre stroke is drawn through the uncertainty band.
  function prediction(points,angle){
    if(points.length<2)return;
    const path2D=projectPath(points,R);
    const a=path2D[0],b=path2D.at(-1),length=Math.hypot(b.x-a.x,b.y-a.y);
    if(length<.1||a.depth<.018)return;
    const normalX=(a.y-b.y)/length,normalY=(b.x-a.x)/length;
    const widths=points.map((p,i)=>beamWidth/2+spread(points[0],p,angle)*path2D[i].radius/R);
    const side=f=>path2D.map((p,i)=>({
      ...p,x:p.x+normalX*f*widths[i],y:p.y+normalY*f*widths[i]
    }));
    const fade=ctx.createLinearGradient(a.x,a.y,b.x,b.y);
    fade.addColorStop(0,'#ffdf7f');fade.addColorStop(.42,'#ffdf7f8a');fade.addColorStop(1,'#ffdf7f00');
    ctx.save();
    for(let i=12;i>0;i--){
      const prev=feather(i/12),next=feather((i-1)/12);
      ctx.globalAlpha=(next-prev)/(1.08-prev);
      path([...side(i/12),...side(-i/12).reverse()],fade);
    }
    ctx.restore();
  }
  const balls=frame.balls.filter(b=>b.alive||frame.shot?.drops?.[b.id]).map(b=>{
    const drop=frame.shot?.drops?.[b.id];
    if(!drop)return {...sphere(b.x,b.z),b};
    const p=sinkingBall(drop);
    return {...sphere(p.x,p.z,p.y),b,fall:p};
  })
    .filter(p=>p.depth>0&&p.x>=-p.r&&p.y>=-p.r&&p.x<=width+p.r&&p.y<=height+p.r)
    .sort((a,b)=>a.y-b.y);
  for(const {b} of balls)if(b.alive)path(arc(b.x+.006,b.z+.003,R*1.14),'#00120f62');
  const cue=frame.balls[0];
  const aiming=cue.alive&&!opts.hideCue&&!frame.rolling&&!frame.over&&!opts.placing;
  if(aiming){
    const hit=shotGuide(frame,opts),ghost=sphere(hit.x,hit.z);
    const ink=!hit.ball||legalTarget(frame,hit.ball)?'#fffbe9f2':'#ff9679';
    const line=(pathPoints,color)=>path(pathPoints.map(p=>point(p.x,p.z,R)),null,color,1.9);
    ctx.setLineDash([8,4]);
    line(hit.entryPath||[cue,hit.stop||hit],ink);
    line(hit.cuePath,'#92e4ff');
    ctx.setLineDash([]);
    prediction(hit.objectPath,hit.uncertainty);
    if(hit.stop)path([point(hit.stop.x,hit.stop.z,R),ghost],null,'#ffffff80');
    disk(ghost.x,ghost.y,ghost.r,'#fff3',ink);
  }
  const palette={white:'#fffbeb',black:'#22252b',red:'#f41b34',blue:'#148bff',green:'#26ce64',pink:'#ff84ac',yellow:'#ffd62a',brown:'#ab5426'};
  for(const {x,y,r,b,fall} of balls){
    if(fall){
      ctx.save();
      if(fall.y<0){
        const {x,z,r}=fall.hole;
        path(arc(x,z,r),'#040607');ctx.clip();
        ctx.globalAlpha=Math.max(0,1+fall.y/(2*R));
      }
    }
    const glow=ctx.createRadialGradient(x-.32*r,y-.38*r,.03*r,x,y,r);
    glow.addColorStop(0,b.colour==='white'?'#fff':'#fff9e6');
    glow.addColorStop(.21,palette[b.colour]);
    glow.addColorStop(.57,palette[b.colour]);
    glow.addColorStop(1,b.colour==='white'?'#a89774':'#0a080b');
    disk(x,y,r,glow);
    disk(x-.32*r,y-.38*r,.135*r,'#ffffffcd');
    if(fall)ctx.restore();
    if(opts.placing&&b===cue)disk(x,y,r+3,null,'#ffec9f');
  }
  if(aiming){
    const {tip,back,right,slope,spot}=shaftPose(width/height,cue,opts);
    const shaft=(d,w)=>point(tip.x+d*back.x+w*right.x,tip.z+d*back.z+w*right.z,tip.y+d*slope);
    const band=(start,end,w1,w2,fill)=>path([shaft(start,w1),shaft(start,-w1),shaft(end,-w2),shaft(end,w2)],fill);
    band(0,1.39,.006,.017,'#382216');
    band(.012,.98,.006,.014,'#dfad66');
    band(.01,.96,.002,.006,'#f9d793');
    band(.006,.026,.006,.006,'#fff4d9');
    band(0,.006,.006,.006,'#68abc2');
    band(1.04,1.058,.015,.015,'#e1bd7b');
    if(opts.focus&&(opts.spin?.x||opts.spin?.y)){
      const p=project(spot.x,spot.y,spot.z);disk(p.x,p.y,p.radius*.16,'#b42328');
    }
  }
  ctx.restore();
}
