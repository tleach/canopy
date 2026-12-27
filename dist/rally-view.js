import * as T from './three.module.min.js';
import {makePip} from './rally-pip.js';
import {HALF,END,NET,CONTACT,R,rest,server,remaining,sample,preview,timing} from './rally-engine.js';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const mix=(a,b,u)=>a+(b-a)*u;
const ease=t=>t*t*(3-2*t);
const colour=n=>new T.MeshBasicMaterial({color:n});
const lit=(color,shine=20)=>new T.MeshPhongMaterial({color,shininess:shine,specular:0x252536});
function mesh(root,geometry,material,x=0,y=0,z=0){
 const obj=new T.Mesh(geometry,material);
 obj.position.set(x,y,z);root.add(obj);return obj;
}
function box(root,material,x,y,z,w,h,d){
 return mesh(root,new T.BoxGeometry(w,h,d),material,x,y,z);
}
function flat(root,material,x,y,z,w,d){
 const m=mesh(root,new T.PlaneGeometry(w,d),material,x,y,z);
 m.rotation.x=-Math.PI/2;return m;
}
function texture(w,h,paint){
 const el=document.createElement('canvas');el.width=w;el.height=h;
 paint(el.getContext('2d'),w,h);
 const map=new T.CanvasTexture(el);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
 return map;
}
function fadeTexture(){
 return texture(64,64,ctx=>{
  const fill=ctx.createRadialGradient(32,32,1,32,32,32);
  fill.addColorStop(0,'#fff');fill.addColorStop(.55,'#ffffff84');fill.addColorStop(1,'#ffffff00');
  ctx.fillStyle=fill;ctx.fillRect(0,0,64,64);
 });
}
function paintTable(c,w,h){
 const base=c.createLinearGradient(0,0,w*.45,h);
 for(const [v,rgb] of [[0,'#23999f'],[.34,'#158495'],[.6,'#0b778b'],[1,'#07546d']])base.addColorStop(v,rgb);
 c.fillStyle=base;c.fillRect(0,0,w,h);
 const light=c.createRadialGradient(w*.74,0,0,w*.74,0,w*.9);
 light.addColorStop(0,'#ffdeb24a');light.addColorStop(1,'#ffdfa000');
 c.fillStyle=light;c.fillRect(0,0,w,h);
 c.fillStyle='#f0ffef';c.fillRect(0,0,w,10);c.fillRect(0,h-10,w,10);
 c.fillRect(0,0,6,h);c.fillRect(w-6,0,6,h);
 c.fillStyle='#e9f6e5ba';c.fillRect(w/2-1.6,0,3.2,h);
 // Net shadow falls towards the near end.
 const shadow=c.createLinearGradient(0,h*.5,0,h*.565);
 shadow.addColorStop(0,'#03244194');shadow.addColorStop(.88,'#042d453e');shadow.addColorStop(1,'#09263c00');
 c.fillStyle=shadow;c.fillRect(0,h*.5,w,h*.065);
 c.save();c.translate(w*.5,h*.825);c.rotate(-.075);
 c.fillStyle='#deffe622';c.font='italic 800 47px sans-serif';c.textAlign='center';c.fillText('RALLY',0,0);c.restore();
}
function paintDeck(c,w,h){
 const base=c.createLinearGradient(0,0,0,h);
 base.addColorStop(0,'#c6774b');base.addColorStop(.42,'#884336');base.addColorStop(1,'#38283c');
 c.fillStyle=base;c.fillRect(0,0,w,h);
 let seed=95;
 const random=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296);
 for(let i=0;i<32;i++){
  const y=i*32;
  c.fillStyle='rgba(31,9,34,'+(random()*.15)+')';c.fillRect(0,y,w,32);
  c.fillStyle='#371b2b99';c.fillRect(0,y,w,2);
  c.fillStyle='#ffeab445';c.fillRect(0,y+2,w,1);
  for(let j=0;j<135;j++){
   c.fillStyle=j%2?'#ffe5a118':'#1b203633';
   c.fillRect(random()*w,y+random()*32,random()*90,random()*1.3);
  }
 }
 const shade=c.createRadialGradient(w*.5,h*.52,0,w*.5,h*.52,w*.22);
 shade.addColorStop(0,'#120f27da');shade.addColorStop(.68,'#24162eab');shade.addColorStop(1,'#20122a00');
 c.fillStyle=shade;c.fillRect(0,0,w,h);
}
function bat(scene,near){
 const group=new T.Group();scene.add(group);
 const face=new T.CylinderGeometry(.139,.139,.023,48).rotateX(Math.PI/2).scale(.94,1.08,1);
 const rubber=lit(near?0xe63833:0x24234f,11);
 const wood=lit(0xf2bd78);
 const grip=lit(0x253756);
 mesh(group,face,wood);
 for(const s of [-1,1]){
  const disk=new T.CylinderGeometry(.137,.137,.008,48).rotateX(Math.PI/2).scale(.94,1.08,1);
  mesh(group,disk,rubber,0,0,s*.014);
 }
 const handle=mesh(group,new T.CylinderGeometry(.026,.034,.197,8),wood,0,-.221,0);
 handle.scale.z=.79;
 box(group,grip,0,-.224,.02,.039,.182,.012);
 box(group,wood,0,-.224,.027,.01,.179,.003);
 box(group,lit(0x102239),0,-.31,0,.062,.017,.052);
 if(!near){
  const paw=mesh(group,new T.SphereGeometry(.069,16,10),lit(0x371421),0,-.233,-.012);
  paw.scale.set(1.08,1.11,.83);
 }
 return group;
}

// Fit the near edge and Pip's ears simultaneously. Projection offsets keep
// the net steady as the layout changes without stretching the geometry.
export function fitCamera(camera,w,h,top=0,bottom=0){
 const tall=h>w*1.08;
 const height=clamp((h-top-bottom)/w,0,1.7);
 camera.position.set(0,tall?mix(2.55,3.86,ease(clamp((height-.8)/.9,0,1))):1.95,tall?4.06:3.85);
 camera.aspect=w/h;camera.fov=45;camera.lookAt(0,.04,0);
 camera.updateProjectionMatrix();camera.updateMatrixWorld();
 const project=(x,y,z)=>V(x,y,z).project(camera);
 const low=project(HALF,0,END),high=project(0,.85,-1.72);
 const widthScale=(tall?.925:.535)/low.x;
 const heightScale=1.91*(h-top-bottom)/h/(high.y-low.y);
 const scale=Math.min(widthScale,heightScale);
 camera.fov=2*Math.atan(Math.tan(Math.PI/8)/scale)*180/Math.PI;
 camera.updateProjectionMatrix();
 const centre=(top+h-bottom)*.5;
 const targetY=1-2*centre/h;
 camera.projectionMatrix.elements[9]=scale*(low.y+high.y)*.5-targetY;
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
 return camera;
}
function projected(camera,w,h,p){
 const q=V(p.x,p.y,p.z).project(camera);
 return {x:(q.x+1)*w/2,y:(1-q.y)*h/2};
}
function moveBall(g){
 const a=g.age;
 if(g.phase==='point'&&g.plan){
  const b=sample(g.plan,g.plan.duration+Math.min(.45,a*.43));
  if(g.reason==='net'){b.x=g.ball.x;b.z=g.ball.z;b.y=Math.max(R,g.ball.y-a*.7);}
  return b;
 }
 return g.ball;
}
function figures(g,drag,time,reduce){
 const waiting=g.phase==='ready'||g.phase==='toss',side=server(g.score);
 const ended=g.phase==='point'||g.phase==='over';
 const moving=g.phase==='flight';
 const charge=drag||g.pending;
 const ball=moveBall(g);
 const until=moving?remaining(g):Infinity;
 const poses=[0,1].map(i=>{
  const near=i===0,sign=near?1:-1;
  const elapsed=g.time-g.hits[i];
  const swing=elapsed>=0&&elapsed<.36?Math.sin(Math.PI*elapsed/.36):0;
  const receive=moving&&g.plan.side!==i&&!g.plan.fail;
  const ready=waiting&&i===side;
  const t=ready?g.phase==='toss'?ease(clamp((g.age-.2)/.22,0,1)):0:
   receive?ease(clamp(1-until/.36,0,1)):Math.max(0,1-elapsed/.26);
  const draw=near&&charge&&(!waiting||!side)?charge.power:0;
  const spin=near&&charge?charge.spin:0;
  const aim=near&&charge?charge.aim:0;
  const x=near?g.player:g.bot;
  const reach=near&&receive?g.plan.end.x:near&&elapsed<.26&&g.plan?g.plan.segments[0].x:x;
  const offset=near?.19*(1-2*ease(clamp((x-.14)/.34,0,1))):.065;
  const at=ready?rest(i):receive?g.plan.end:g.plan?.segments[0];
  const resting=near?.18:.22;
  return {
   x:mix(x+offset+spin*.083,ready?at.x:reach,t)+swing*(near?-.115:.09),
   y:mix(resting+(reduce?0:.012*Math.sin(time*3+i)),at?.y??resting,t)+swing*.075,
   z:sign*(CONTACT+.05+(near?.065:.025)*(1-t)+draw*.085*(1-t)-swing*.16),
   pitch:near?-.30-.20*(1-t)-draw*.15:.17,
   yaw:aim*.46+spin*.38-(near?.22:-.2)*(1-t),
   roll:near?.56-.28*spin-swing*.78:-.21+swing*.55,swing
  };
 });
 const target=preview(g,charge);
 const pipX=clamp(g.bot-.18,-.98,.83);
 const mood=ended?(g.winner===1?'won':'lost'):'idle';
 // Use the same release cue on the ball and the gauge so the player
 // can keep watching the table. The text cue also works without colour.
 const live=g.mode>0&&!g.pending&&timing(g)?.early===false;
 return {poses,pipX,mood,target,ball,live,hide:ended&&(g.phase==='over'||g.age>.62)};
}
function build(scene){
 const sun=new T.DirectionalLight(0xffe7cb,1.8);
 sun.position.set(3,5,4);
 const rim=new T.DirectionalLight(0xffb96d,2.7);rim.position.set(2,3,-5);
 scene.add(new T.HemisphereLight(0xfff6f3,0xb4c3fc,1.7),sun,rim);
 const dark=lit(0x142344),brass=lit(0xf8b359),white=colour(0xffefc5);
 flat(scene,new T.MeshBasicMaterial({map:texture(1024,1024,paintDeck)}),0,-.76,.65,15,6.2);
 // Low timber rail and copper trim at the lake edge.
 for(const y of [-.4,-.16])box(scene,dark,0,y,-2.35,14,.045,.055);
 box(scene,brass,0,-.12,-2.35,14,.04,.08);
 for(const s of [-1,1])for(let k=0;k<4;k++){
  box(scene,dark,s*(1+k*1.37),-.46,-2.35,.061,.72,.061);
 }
 const legs=lit(0x1b3048);
 for(const i of [-1,1])for(const j of [-1,1]){
  box(scene,legs,i*.59,-.41,j*1.16,.069,.73,.069);
  box(scene,brass,i*.59,-.672,j*1.16,.073,.027,.073);
 }
 box(scene,dark,0,-.054,0,HALF*2,.104,END*2);
 box(scene,brass,0,-.026,0,HALF*2+.007,.012,END*2+.006);
 flat(scene,new T.MeshBasicMaterial({map:texture(512,1024,paintTable)}),0,0,0,HALF*2,END*2);
 const netMap=texture(800,80,(c,w,h)=>{
  c.fillStyle='#10253c66';c.fillRect(0,0,w,h);c.fillStyle='#071a32cf';
  for(let x=0;x<w;x+=11)c.fillRect(x,0,2,w);
  for(let y=0;y<h;y+=11)c.fillRect(0,y,w,2);
 });
 mesh(scene,new T.PlaneGeometry(1.64,NET),new T.MeshBasicMaterial({map:netMap,transparent:true,depthWrite:false}),0,NET/2,0);
 box(scene,white,0,NET,0,1.68,.016,.013);
 for(const s of [-1,1]){
  box(scene,dark,s*.822,.034,0,.037,.266,.048);
  box(scene,brass,s*.822,NET,0,.044,.027,.055);
  box(scene,legs,s*.78,-.065,0,.095,.045,.065);
 }
 const pip=makePip();scene.add(pip.root);
 const bats=[bat(scene,true),bat(scene,false)];
 const ball=mesh(scene,new T.SphereGeometry(.036,24,16),new T.MeshPhongMaterial({color:0xfffbde,emissive:0x8a591c,shininess:23}));
 const aura=fadeTexture();
 const halo=new T.Sprite(new T.SpriteMaterial({map:aura,color:0xffc355,transparent:true,opacity:.67,depthWrite:false}));
 halo.scale.set(.157,.157,1);scene.add(halo);
 const shadow=flat(scene,new T.MeshBasicMaterial({color:0x001738,map:aura,transparent:true,depthWrite:false}),0,.003,0,.134,.114);
 const trail=Array.from({length:6},(_,i)=>{
  const m=mesh(scene,new T.SphereGeometry(.029-i*.0038,10,6),new T.MeshBasicMaterial({color:0xffcf67,transparent:true,opacity:(6-i)*.085,depthWrite:false}));
  return m;
 });
 const ring=(r,c)=>mesh(scene,new T.RingGeometry(r*.8,r,36).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:c,transparent:true,depthWrite:false}));
 const splash=ring(.09,0xffebac),landing=ring(.091,0xffde64),aim=ring(.102,0xabffbb);
 const dots=Array.from({length:12},()=>mesh(scene,new T.SphereGeometry(.012,8,6),colour(0xa5ffcb)));
 return {pip,bats,ball,shadow,halo,trail,splash,landing,aim,dots};
}
function setPose(objects,g,state,time,reduce){
 const {ball,shadow,halo,trail,pip,bats,splash,landing,aim,dots}=objects;
 const {ball:p,hide,poses,pipX,mood,target}=state;
 const moving=g.phase==='flight';
 pip.root.position.set(pipX,0,-1.76);
 pip.pose({time:reduce?0:time,lookX:clamp((p.x-pipX)*1.5,-1,1),lookY:clamp((p.y-.25)*2,-1,1),swing:poses[1].swing,mood});
 poses.forEach((u,i)=>{
  bats[i].position.set(u.x,u.y,u.z);
  bats[i].rotation.set(u.pitch,u.yaw,u.roll,'YXZ');
 });
 ball.visible=halo.visible=!hide;
 ball.position.set(p.x,p.y+.012,p.z);halo.position.copy(ball.position);
 const far=clamp((CONTACT-p.z)/(2*CONTACT),0,1);
 ball.scale.setScalar(1+far*.38);
 halo.material.color.setHex(state.live?0x43ffab:0xffc355);
 halo.scale.setScalar(state.live?.235:.157);
 shadow.visible=!hide&&Math.abs(p.z)<END&&Math.abs(p.x)<HALF;
 shadow.position.set(p.x,.004,p.z);shadow.material.opacity=clamp(.94-1.5*p.y,.26,.93);
 const f=g.plan;
 for(const [i,m] of trail.entries()){
  const t=moving?g.age*g.rate-.014*(i+1):0;
  m.visible=!reduce&&t>0;
  if(m.visible){const q=sample(f,t);m.position.set(q.x,q.y+.012,q.z);}
 }
 const b=g.lastBounce,age=b?g.time-b.at:1;
 splash.visible=age<.28&&!reduce;
 if(splash.visible){splash.position.set(b.x,.006,b.z);splash.scale.setScalar(.25+age*5);splash.material.opacity=1-age/.28;}
 landing.visible=!!(moving&&f.side&&f.landing&&f.landing.t>g.age*g.rate&&!f.fail);
 if(landing.visible){landing.position.set(f.landing.x,.005,f.landing.z);landing.material.opacity=.74;}
 const spot=target?.landing;
 aim.visible=!!spot;
 if(spot){
  aim.position.set(spot.x,target.fail==='net'?spot.y+.016:.009,spot.z);
  aim.material.color.setHex(target.fail?0xff7b69:0xa7ffb7);
 }
 dots.forEach((d,i)=>{
  d.visible=!!spot;
  if(spot){const q=sample(target,spot.t*(i+1)/13);d.position.set(q.x,q.y+.014,q.z);d.material.color.copy(aim.material.color);}
 });
}

// Perspective fallback shares the shot simulation and camera. It is used if
// WebGL 2 has been disabled or the browser cannot allocate a GPU context.
function canvasDraw(ctx,camera,w,h,g,state,pixel){
 const {ball,hide,poses,pipX,mood,target}=state;
 const project=p=>projected(camera,w,h,p),at=(x,y,z)=>project({x,y,z});
 const unit=p=>at(p.x+.1,p.y,p.z).x-project(p).x;
 ctx.setTransform(pixel,0,0,pixel,0,0);ctx.clearRect(0,0,w,h);
 function path(points,colour,stroke=0){
  ctx.beginPath();for(const [i,p] of points.entries())i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);
  if(stroke){ctx.strokeStyle=colour;ctx.lineWidth=stroke;ctx.stroke();}
  else{ctx.fillStyle=colour;ctx.fill();}
 }
 function oval(p,x,y,c){
  ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(p.x,p.y,x,y,0,0,2*Math.PI);ctx.fill();
 }
 const top=at(0,0,-2).y;
 ctx.fillStyle='#653a3c';ctx.fillRect(0,top,w,h-top);
 const head=at(pipX,.46,-1.76),r=unit({x:pipX,y:.46,z:-1.76})*2.9;
 oval({...head,y:head.y+1.1*r},r*.72,r,'#173360');
 for(const s of [-1,1]){
  oval({x:head.x+s*r*.72,y:head.y-r*.62},r*.34,r*.42,'#77282c');
  oval({x:head.x+s*r*.72,y:head.y-r*.62},r*.25,r*.31,'#ffb989');
 }
 oval(head,r,r*.83,'#d95629');
 for(const s of [-1,1]){
  oval({x:head.x+s*r*.56,y:head.y+r*.14},r*.41,r*.43,'#ffe6bb');
  oval({x:head.x+s*r*.36,y:head.y},r*.21,r*.24,'#54202a');
  oval({x:head.x+s*r*.36,y:head.y},r*.095,mood==='won'?r*.025:r*.135,'#101220');
  oval({x:head.x+s*r*.39,y:head.y-r*.06},r*.04,r*.04,'white');
 }
 oval({x:head.x,y:head.y+r*.19},r*.27,r*.19,'#ffe8c1');
 oval({x:head.x,y:head.y+r*.16},r*.105,r*.075,'#312238');
 path([{x:head.x-r*.97,y:head.y-r*.34},{x:head.x+r*.97,y:head.y-r*.34}],'#6ce2cf',r*.14);
 const corners=[at(-HALF,0,-END),at(HALF,0,-END),at(HALF,0,END),at(-HALF,0,END)];
 path([corners[2],corners[3],at(-HALF,-.1,END),at(HALF,-.1,END)],'#12213c');
 path(corners,'#107789');path([...corners,corners[0]],'#dbf9e8',3);
 path([at(0,0,-END),at(0,0,END)],'#a8d4cf',1);
 const bat=(u,i)=>{
  const a=project(u),r=unit(u)*1.35;
  ctx.save();ctx.translate(a.x,a.y);ctx.rotate(-u.roll);
  path([{x:0,y:0},{x:0,y:2.3*r}],'#e3a35b',r*.44);
  oval({x:0,y:0},r,r*.97,'#ffcd80');
  oval({x:0,y:-r*.05},r*.97,r*.95,i?'#262345':'#ef3931');ctx.restore();
 };
 bat(poses[1],1);
 const netL=at(-.82,NET,0),netR=at(.82,NET,0);
 path([netL,netR,at(.82,0,0),at(-.82,0,0)],'#092342a3');
 path([netL,netR],'#fff4ca',3);
 for(const x of [-.82,.82])path([at(x,-.07,0),at(x,NET,0)],'#101e3a',5);
 const next=g.phase==='flight'&&g.plan.side?g.plan.landing:null;
 if(next&&!g.plan.fail&&next.t>g.age*g.rate)oval(at(next.x,0,next.z),unit(next),unit(next)*.5,'#ffaf4b88');
 if(target?.landing){
  for(let i=1;i<=12;i++){
   const q=sample(target,i*target.landing.t/12);
   oval(project(q),i===12?8:2,i===12?5:2,target.fail?'#f76c64':'#afffba');
  }
 }
 bat(poses[0],0);
 if(!hide){
  const r=Math.max(5,unit(ball)*.39);
  oval(at(ball.x,0,ball.z),r*1.3,r*.46,'#00142370');
  ctx.shadowColor=state.live?'#38ffb0':'#ffa415';ctx.shadowBlur=state.live?14:9;
  oval(project(ball),r,r,'#fffbd7');ctx.shadowBlur=0;
 }
}

export function createView(canvas){
 const camera=new T.PerspectiveCamera(45,1,.05,35);
 const options={alpha:true,antialias:true,powerPreference:'high-performance'};
 const gl=canvas.getContext('webgl2',options);
 const renderer=gl?new T.WebGLRenderer({canvas,context:gl,...options}):null;
 const scene=new T.Scene();
 const objects=renderer?build(scene):null;
 const ctx=renderer?null:canvas.getContext('2d');
 let width=0,height=0,pixel=1;
 function resize(w,h,top,bottom,dpr){
  width=w;height=h;pixel=Math.min(dpr||1,2,Math.sqrt(1600000/(w*h)));
  if(renderer){renderer.setPixelRatio(pixel);renderer.setSize(w,h,false);}
  else{canvas.width=Math.round(w*pixel);canvas.height=Math.round(h*pixel);}
  fitCamera(camera,w,h,top,bottom);
 }
 function draw(g,drag,time,reduce){
  if(!width||!height)return;
  const state=figures(g,drag,time,reduce);
  if(renderer){
   setPose(objects,g,state,time,reduce);
   renderer.render(scene,camera);
  }else canvasDraw(ctx,camera,width,height,g,state,pixel);
 }
 return {draw,resize,gpu:!!renderer};
}
