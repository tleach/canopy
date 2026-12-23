import * as T from './three.module.min.js';
import {W,L,R,BAULK,D,pockets,legalTarget,predict} from './snooker-engine.js';
const half=W/2, end=L/2;
const colours={white:0xfff8e9,black:0x090c13,blue:0x0865e3,pink:0xff92ae,yellow:0xffca09,red:0xd7081d,green:0x04883d,brown:0x873822};
const V=(x,y,z)=>new T.Vector3(x,y,z);

// Fit the actual projected corners inside the viewport, including the rails.
// Aim and placement both use the same camera as the renderer.
export function tableCamera(){
 const camera=new T.PerspectiveCamera(36,1,.018,100);
 function update(width,height,frame,opts){
  camera.aspect=width/height;
  const {yaw,pitch,zoom}=opts;
  const direction=V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
  const right=V(Math.cos(yaw),0,-Math.sin(yaw)),up=direction.clone().cross(right);
  const t=Math.tan(camera.fov*Math.PI/360);
  let fit=0,shiftX=0,shiftY=0;
  const corners=[];
  for(const x of [-half-.13,half+.13])for(const z of [-end-.13,end+.13])for(const y of [0,.055]){
   const corner=V(x,y,z);
   const u=corner.dot(right)/(camera.aspect*t),v=corner.dot(up)/t,depth=corner.dot(direction);
   corners.push({u,v,depth});
   fit=Math.max(fit,depth+Math.max(Math.abs(u),Math.abs(v))/.963);
  }
  // Centre the projected rails instead of the felt's midpoint. This leaves
  // room for the near cushion without wasting space above the far one.
  if(!opts.focus){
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
  }
  const cue=frame.balls[0];
  const target=V(0,0,0);
  if(opts.focus){
   target.set(opts.focus.x,0,opts.focus.z);
  }else if(zoom>1){
   target.set(cue.x,0,cue.z).multiplyScalar(Math.min(.85,1-1/zoom));
  }
  camera.position.copy(direction).multiplyScalar(fit/zoom).add(target);
  camera.up.copy(up);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8]+=shiftX/zoom;
  camera.projectionMatrix.elements[9]+=shiftY/zoom;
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
 for(const sx of [-1,1])for(const z of [-1.52,0,1.52]){
  mesh(new T.CylinderGeometry(.085,.055,.69,16),walnut,sx*.79,-.455,z);
  mesh(new T.CylinderGeometry(.07,.07,.07,16),gold,sx*.79,-.76,z);
 }
 box(walnut,0,-.109,0,W+.16,.173,L+.16);
 box(gold,0,-.11,0,W+.17,.008,L+.17);
 plane(new T.MeshBasicMaterial({map:surface(1024,2048,baize)}),0,0,0,W,L);

 // A rail consists of a bevelled cushion with cut jaws, a wooden cap,
 // brass stringing and a row of ivory sight marks.
 function rail(cx,cz,rotation,len){
  const axis=V(Math.cos(rotation),0,-Math.sin(rotation));
  const outward=V(Math.sin(rotation),0,Math.cos(rotation));
  const at=(along,offset)=>V(cx,0,cz).addScaledVector(axis,along).addScaledVector(outward,offset);
  function strip(mat,width,offset,y,h,length=len){
   const p=at(0,offset);
   box(mat,p.x,y,p.z,length,h,width).rotation.y=rotation;
  }
  strip(wood,.086,.073,.005,.075);
  strip(gold,.004,.046,.043,.003);
  strip(leather,.009,.114,.037,.012);
  strip(trim,.024,.024,.016,.034,len-.01);
  const s=new T.Shape(),u=len/2;
  s.moveTo(-u+.019,0);s.lineTo(u-.019,0);s.lineTo(u,-.033);s.lineTo(-u,-.033);s.closePath();
  const cushion=mesh(new T.ExtrudeGeometry(s,{depth:.027,bevelThickness:.003,bevelSize:.003,bevelSegments:2}),rubber,cx,.004,cz);
  cushion.rotation.order='YXZ';cushion.rotation.y=rotation;cushion.rotation.x=-Math.PI/2;
  for(const f of [-.25,0,.25]){
   const p=at(f*len,.078);disc(gold,p.x,.044,p.z,.0065);
  }
 }
 for(const sign of [-1,1]){
  rail(0,sign*end,sign===1?0:Math.PI,W-.13);
  for(const z of [-end/2,end/2])rail(sign*half,z,sign*Math.PI/2,end-.13);
 }
 for(const {x,z} of pockets){
  const r=z ? .068 : .058;
  box(leather,x+Math.sign(x)*.06,.009,z+Math.sign(z)*.028,.116,.068,z ? .17 : .14);
  if(z)box(leather,x,.01,z+Math.sign(z)*.083,.165,.066,.067);
  disc(black,x,.003,z,r);
  const trimRing=mesh(new T.TorusGeometry(r+.005,.006,8,36,Math.PI),gold,x,.031,z);
  trimRing.rotation.order='YXZ';trimRing.rotation.y=Math.atan2(-x/half,-Math.sign(z));trimRing.rotation.x=-Math.PI/2;
  disc(black,x,.021,z,r*.92);
  for(const side of [-1,1]){
   const zz=z?z-Math.sign(z)*.048:side*.05;
   if(!z||side===1)disc(gold,x+Math.sign(x)*.093,.044,zz,.005);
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
 const balls=[],shadows=[];
 function addBall(b){
  balls.push(mesh(sphere,materials[b.colour],b.x,R,b.z));
  const blob=plane(shade,b.x,.001,b.z,R*3.4,R*3.4);
  shadows.push(blob);
 }
 // Tapered ash shaft, pale ferrule and chalked leather tip.
 const cue=new T.Group();scene.add(cue);
 function part(mat,a,b,r1,r2){
  const obj=mesh(new T.CylinderGeometry(r2,r1,b-a,16),mat,0,0,(a+b)/2,cue);
  obj.rotation.x=Math.PI/2;
 }
 part(phong(0x589ac1),0,.005,.0046,.0048);
 part(phong(0xffe6bc),.005,.025,.0048,.005);
 part(phong(0xe4b975),.025,.93,.005,.011);
 part(walnut,.93,1.415,.011,.014);
 part(gold,.945,.966,.0118,.0118);part(gold,1.39,1.402,.0144,.0144);
 const guide=new T.Group();scene.add(guide);
 const white=0xe6fff6,warning=0xff805d;
 function segment(colour,dash){
  const geometry=new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]);
  const material=new T.LineDashedMaterial({color:colour,dashSize:dash,gapSize:dash*.43,transparent:true,opacity:.95});
  const l=new T.Line(geometry,material);
  l.frustumCulled=false;guide.add(l);
  return {line:l,set(a,b){
   const pos=geometry.attributes.position;
   pos.setXYZ(0,a.x,a.y,a.z);pos.setXYZ(1,b.x,b.y,b.z);pos.needsUpdate=true;
   const length=a.distanceTo(b);
   if(!geometry.attributes.lineDistance)geometry.setAttribute('lineDistance',new T.Float32BufferAttribute([0,length],1));
   else{geometry.attributes.lineDistance.setX(1,length);geometry.attributes.lineDistance.needsUpdate=true;}
  }};
 }
 const path=segment(white,.03),deflection=segment(0xffde90,.024);
 const ghost=mesh(new T.RingGeometry(R*.84,R,32),new T.MeshBasicMaterial({color:white,side:T.DoubleSide}),0,.003,0,guide);
 ghost.rotation.x=-Math.PI/2;
 function update(frame,opts){
  while(balls.length<frame.balls.length)addBall(frame.balls[balls.length]);
  balls.forEach((o,i)=>{
   const b=frame.balls[i];
   o.visible=shadows[i].visible=!!b?.alive;
   if(!o.visible)return;
   o.position.set(b.x,R,b.z);
   shadows[i].position.set(b.x+.003,.001,b.z+.003);
  });
  const a=frame.balls[0];
  baulkArea.visible=opts.placing;
  guide.visible=!opts.placing&&!opts.hideCue&&!frame.rolling&&!frame.over&&a.alive;
  cue.visible=guide.visible;
  if(guide.visible){
   const dx=Math.sin(opts.angle),dz=-Math.cos(opts.angle);
   const p=predict(frame,dx,dz),b=p.ball;
   const colour=!b||legalTarget(frame,b)?white:warning;
   path.line.material.color.setHex(colour);ghost.material.color.setHex(colour);
   path.set(V(a.x,R,a.z),V(p.x,R,p.z));
   ghost.position.set(p.x,.002,p.z);
   deflection.line.visible=!!b;
   if(b){
    const from=V(b.x,R,b.z),dir=V(b.x-p.x,0,b.z-p.z).normalize();
    const length=Math.min(.52,dir.x?(Math.sign(dir.x)*half-b.x)/dir.x:10,dir.z?(Math.sign(dir.z)*end-b.z)/dir.z:10);
    deflection.set(from,from.clone().addScaledVector(dir,length));
   }
   const back=R+.004+opts.pull*.22;
   cue.position.set(a.x-dx*back,R+.004,a.z-dz*back);
   cue.rotation.order='YXZ';cue.rotation.y=-opts.angle;cue.rotation.x=-.055;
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
  const p=V(x,y,z).applyMatrix4(camera.matrixWorldInverse);
  p.z=Math.min(-.06,p.z);
  p.applyMatrix4(camera.projectionMatrix);
  return {x:(1+p.x)*w/2,y:(1-p.y)*h/2};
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
    ctx.beginPath();
    for(const [i,p] of points.entries())i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=weight;ctx.stroke();}
  }
  function disk(x,y,r,fill,edge){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(edge){ctx.strokeStyle=edge;ctx.lineWidth=1.3;ctx.stroke();}
  }
  const arc=(x,z,r,length=2*Math.PI)=>Array.from({length:33},(_,i)=>
    point(x+r*Math.cos(i*length/32),z+r*Math.sin(i*length/32)));
  const rim=(d,y=0)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>point(i*(X+d),j*(Z+d),y));
  const centre=point(0,0),radius=Math.max(1,...rim(0).map(p=>Math.hypot(p.x-centre.x,p.y-centre.y)));
  function light(a,b){
    const g=ctx.createRadialGradient(centre.x,centre.y,0,centre.x,centre.y,radius);
    g.addColorStop(0,a);g.addColorStop(1,b);return g;
  }
  ctx.fillStyle=light('#38413b','#0e1716');ctx.fillRect(0,0,width,height);
  const wood=ctx.createLinearGradient(0,0,width,height);
  ['#361c15','#985936','#4b2319','#834125','#2d140d'].forEach((colour,i)=>wood.addColorStop(i/4,colour));
  const edge=rim(.13,.027),base=rim(.13,-.11);
  ctx.shadowBlur=18;ctx.shadowColor='#000b';path(base,'#1b100d');ctx.shadowBlur=0;
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    path([edge[i],edge[j],base[j],base[i]],i%2?'#3b1b10':'#532b1b','#21150e');
  }
  path(edge,wood,'#c68653');
  path(rim(.113,.027),wood,'#cc996655');
  path(rim(.055,.027),'#084535','#e7ba75');
  path(rim(.039,.02),'#116647','#286f4c');
  path(rim(0),light('#219360','#086140'),'#073e30',2);
  const chalk='#fffee68c';
  path([point(-X,BAULK),point(X,BAULK)],null,chalk);
  path(arc(0,BAULK,D,Math.PI),opts.placing?'#fff39b35':null,opts.placing?'#ffeb9a':chalk,opts.placing?2:1);
  for(const z of [0,-L/4,-Z+.324]){
    const p=point(0,z);disk(p.x,p.y,1.3,chalk);
  }
  for(const {x,z} of pockets){
    path(arc(x,z,.087),'#77543b','#e6bb7c');
    path(arc(x,z,.076),'#261811','#402921');
    path(arc(x,z,.067),'#060c0a','#0d0f09');
  }
  // Estimate the apparent sphere radius along the screen's horizontal axis.
  const sphere=(x,z)=>{
    const p=point(x,z,R);
    const r=Math.hypot(point(x+R,z,R).x-p.x,point(x,z+R,R).x-p.x);
    return {x:p.x,y:p.y,r:Math.max(1.6,r)};
  };
  const balls=frame.balls.filter(b=>b.alive).map(b=>({...sphere(b.x,b.z),b})).sort((a,b)=>a.y-b.y);
  for(const {b} of balls)path(arc(b.x+.006,b.z+.003,R*1.14),'#00120f62');
  const cue=frame.balls[0],dx=Math.sin(opts.angle),dz=-Math.cos(opts.angle);
  const aiming=cue.alive&&!opts.hideCue&&!frame.rolling&&!frame.over&&!opts.placing;
  if(aiming){
    const hit=predict(frame,dx,dz),ghost=sphere(hit.x,hit.z);
    const ink=!hit.ball||legalTarget(frame,hit.ball)?'#fffbe9dc':'#ff9679';
    ctx.setLineDash([6,4]);
    path([point(cue.x,cue.z,R),ghost],null,ink,1.35);
    if(hit.ball){
      const b=hit.ball,ux=(b.x-hit.x)/(2*R),uz=(b.z-hit.z)/(2*R);
      const t=Math.min(.48,(X-R-Math.sign(ux)*b.x)/(Math.abs(ux)||1e-8),(Z-R-Math.sign(uz)*b.z)/(Math.abs(uz)||1e-8));
      path([point(b.x,b.z,R),point(b.x+ux*t,b.z+uz*t,R)],null,'#ffde90',1.6);
    }
    ctx.setLineDash([]);
    disk(ghost.x,ghost.y,ghost.r,'#fff3',ink);
  }
  const palette={white:'#fffbeb',black:'#22252b',red:'#f41b34',blue:'#148bff',green:'#26ce64',pink:'#ff84ac',yellow:'#ffd62a',brown:'#ab5426'};
  for(const {x,y,r,b} of balls){
    const glow=ctx.createRadialGradient(x-.32*r,y-.38*r,.03*r,x,y,r);
    glow.addColorStop(0,b.colour==='white'?'#fff':'#fff9e6');
    glow.addColorStop(.21,palette[b.colour]);
    glow.addColorStop(.57,palette[b.colour]);
    glow.addColorStop(1,b.colour==='white'?'#a89774':'#0a080b');
    disk(x,y,r,glow);
    disk(x-.32*r,y-.38*r,.135*r,'#ffffffcd');
    if(opts.placing&&b===cue)disk(x,y,r+3,null,'#ffec9f');
  }
  if(aiming){
    const pull=R+.015+.00055*opts.power+.15*(opts.pull||0);
    const shaft=(d,w)=>point(cue.x-dx*(pull+d)-dz*w,cue.z-dz*(pull+d)+dx*w,R+d*.062);
    const band=(start,end,w1,w2,fill)=>path([shaft(start,w1),shaft(start,-w1),shaft(end,-w2),shaft(end,w2)],fill);
    band(0,1.39,.006,.017,'#382216');
    band(.012,.98,.006,.014,'#dfad66');
    band(.01,.96,.002,.006,'#f9d793');
    band(.006,.026,.006,.006,'#fff4d9');
    band(0,.006,.006,.006,'#68abc2');
    band(1.04,1.058,.015,.015,'#e1bd7b');
  }
  ctx.restore();
}
