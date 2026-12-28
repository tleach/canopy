import * as T from './three.module.min.js';
import {makeBike} from './motor-bikes.js';
import {tracks,point,curve,HALF} from './motor-tracks.js';
import {addScenery} from './motor-scenery.js';

const PI=Math.PI, TAU=PI*2;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const themes=[
 {sky:'#218bf2',haze:'#fff9d8',grass:'#89c841',verge:'#9fce43',ridge:'#92bad5',hill:'#70a780',line:'#e93639'},
 {sky:'#397ee0',haze:'#d2fff1',grass:'#4fa354',verge:'#85c54d',ridge:'#5c92b2',hill:'#477d78',line:'#e74a28'},
 {sky:'#6864ed',haze:'#ffdf97',grass:'#ffe498',verge:'#f5d08b',ridge:'#b18eca',hill:'#b78cac',line:'#1483bf'}
];
const basic=(c,opts)=>new T.MeshBasicMaterial({color:c,...opts});
function mesh(parent,g,m,x=0,y=0,z=0){
 const obj=new T.Mesh(g,m);obj.position.set(x,y,z);parent.add(obj);return obj;
}
function tex(w,h,paint){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 paint(canvas.getContext('2d'),w,h);
 const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;
 return t;
}
function rand(seed=34){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
function shadow(){
 const map=tex(96,96,c=>{
  const g=c.createRadialGradient(48,48,1,48,48,48);
  g.addColorStop(0,'#0b142ee6');g.addColorStop(.5,'#0c162c99');g.addColorStop(.75,'#0b153644');g.addColorStop(1,'#0b1b2c00');
  c.fillStyle=g;c.fillRect(0,0,96,96);
 });
 return basic(0xffffff,{map,transparent:true,depthWrite:false});
}
function lights(scene,indoors=false){
 scene.add(new T.HemisphereLight(0xfffcff,indoors?0xffdcc5:0xffefd5,1.8));
 const sun=new T.DirectionalLight(0xfff5e9,2.2);
 sun.position.set(-35,55,indoors?30:-30);scene.add(sun);
}
function horizon(root,track){
 const {sky,haze,ridge,hill}=themes[track],rng=rand();
 const map=tex(3072,768,(c,w,h)=>{
  const g=c.createLinearGradient(0,0,0,h*.83);
  g.addColorStop(0,sky);g.addColorStop(.45,track===2?'#f194a0':'#65ceff');g.addColorStop(1,haze);
  c.fillStyle=g;c.fillRect(0,0,w,h);
  // Wrap silhouettes so there is no visible seam as the camera turns.
  for(let i=0;i<26;i++){
   const x=rng()*w,y=130+rng()*365,r=13+rng()*47;
   const cloud=c.createLinearGradient(0,y-r,0,y+.45*r);
   cloud.addColorStop(0,'#fffffbfb');cloud.addColorStop(1,track===2?'#ffda9cb0':'#e6faffce');
   c.fillStyle=cloud;
   const puffs=Array.from({length:9},(_,i)=>[(i-4)*.52*r,(.55+rng()*.6)*(1-Math.abs(i-4)*.15)*r]);
   for(const dx of [-w,0,w]){
    c.beginPath();
    for(const [o,k] of puffs){
     c.moveTo(x+dx+o+k,y);
     c.ellipse(x+dx+o,y,k*1.3,k,0,PI,TAU);
    }
    c.ellipse(x+dx,y,r*2.6,r*.17,0,0,PI);c.fill();
   }
  }
  c.fillStyle='#fffde1';c.beginPath();c.arc(1120,track===2?449:267,50,0,TAU);c.fill();
  for(let j=0;j<2;j++){
   c.fillStyle=j?hill:ridge;
   c.beginPath();c.moveTo(0,h);
   for(let x=0;x<=w;x+=4){
    const a=x*TAU/w;
    const peaks=Math.sin(a*11+j*3)*44+Math.cos(a*23+4*j)*22+Math.sin(a*4+j)*34+Math.cos(a*51)*5;
    c.lineTo(x,track===2?600+peaks*.29+j*32:550+j*62+peaks*(j?.56:1));
   }
   c.lineTo(w,h);c.closePath();c.fill();
  }
 });
 const skyBox=mesh(root,new T.CylinderGeometry(192,192,302,96,1,true),basic(0xffffff,{map,side:T.BackSide,fog:false,depthWrite:false}),0,85,0);
 skyBox.renderOrder=-2;
 return skyBox;
}
function paintRoad(theme){
 const rng=rand();
 const map=tex(1024,1024,(c,w,h)=>{
  const g=c.createLinearGradient(0,0,w,0);
  for(const [t,col] of [[0,'#4a5063'],[.18,'#686e7d'],[.32,'#596174'],[.5,'#696e7d'],[.68,'#596174'],[.82,'#686e7d'],[1,'#4a5063']])g.addColorStop(t,col);
  c.fillStyle=g;c.fillRect(0,0,w,h);
  for(let i=0;i<27000;i++){
   c.fillStyle=i%2?'#1820371c':'#f5f4ed1e';
   c.fillRect(rng()*w,rng()*h,1+rng()*2,rng()*4+.5);
  }
  for(const x of [0,w-48]){
   c.fillStyle='#fdf7de';c.fillRect(x,0,48,h);
   c.fillStyle=theme.line;
   for(let y=0;y<h;y+=256)c.fillRect(x,y,48,128);
   c.fillStyle='#31363e6b';c.fillRect(x,0,48,h);
   for(const col of ['#fffdf3',theme.line]){
    c.fillStyle=col;
    for(let y=col===theme.line?0:128;y<h;y+=256)c.fillRect(x+3,y,43,128);
   }
  }
  c.fillStyle='#fffcef';
  for(const x of [55,w-65])c.fillRect(x,0,10,h);
  for(const x of [356,658])for(let y=0;y<h;y+=512)c.fillRect(x,y,10,192);
  for(const x of [80,930]){
   c.fillStyle='#f8bf35';
   for(let y=0;y<h;y+=256)c.fillRect(x,y,11,23);
  }
 });
 map.wrapT=T.RepeatWrapping;map.anisotropy=4;
 return map;
}
function road(root,track,at){
 const theme=themes[track],len=tracks[track].length;
 function ribbon(l,r,y,material,period=len){
  const pos=[],uv=[],idx=[];
  for(let i=0;i<=len;i++){
   const a=at(i,l),b=at(i,r),n=i*2,v=i/len*Math.round(len/period);
   pos.push(a.x,y,a.z,b.x,y,b.z);uv.push(0,v,1,v);
   if(i)idx.push(n-2,n-1,n,n,n-1,n+1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx);material.side=T.DoubleSide;
  return mesh(root,g,material);
 }
 if(track===2){
  const sea=tex(256,256,(c,w,h)=>{
   const rng=rand();
   c.fillStyle='#22b9d5';c.fillRect(0,0,w,h);
   for(let i=0;i<100;i++){
    c.fillStyle=i%3?'#a3faff6b':'#048ccb56';c.fillRect(rng()*w,rng()*h,rng()*12,1.4);
   }
  });
  sea.wrapS=sea.wrapT=T.RepeatWrapping;sea.repeat.set(36,36);
  mesh(root,new T.PlaneGeometry(740,740),basic(0xffffff,{map:sea}),0,-.2).rotation.x=-PI/2;
  // Fill the centre of the island and extend its sand 18 m past the track.
  const polygon=tracks[track].line.filter((_,i)=>i%5===0).map(p=>new T.Vector2(p.x,-p.z));
  mesh(root,new T.ShapeGeometry(new T.Shape(polygon)),basic(theme.grass)).rotation.x=-PI/2;
  ribbon(-18,1,.001,basic(theme.grass));
  ribbon(-18.9,-18,.001,basic('#f5fff3'));
 }else{
  const grass=tex(256,256,(c,w,h)=>{
   c.fillStyle=theme.grass;c.fillRect(0,0,w,h);
   c.fillStyle='#264c3110';c.fillRect(0,0,128,h);
   const rng=rand();
   for(let i=0;i<4500;i++){
    c.fillStyle=i%2?'#30684612':'#fffd971a';c.fillRect(rng()*256,rng()*256,1+rng()*5,2);
   }
  });
  grass.wrapS=grass.wrapT=T.RepeatWrapping;grass.repeat.set(42,42);
  mesh(root,new T.PlaneGeometry(600,600),basic(0xffffff,{map:grass})).rotation.x=-PI/2;
 }
 ribbon(-9,9,.006,basic(theme.verge));
 ribbon(-7.7,7.7,.014,basic('#464555'));
 ribbon(-7.63,7.63,.032,basic(0xffffff,{map:paintRoad(theme)}),16);
 const checker=tex(448,32,c=>{
  for(let i=0;i<28;i++)for(let j=0;j<2;j++){
   c.fillStyle=(i+j)%2?'#fffff7':'#172442';c.fillRect(i*16,j*16,16,16);
  }
 });
 const p=at(0),gate=new T.Group();gate.position.set(p.x,0,p.z);gate.rotation.y=p.yaw;root.add(gate);
 mesh(gate,new T.PlaneGeometry(2*HALF,1),basic(0xffffff,{map:checker}),0,.052,0).rotation.x=-PI/2;
 const steel=basic('#23304e'),gold=basic('#ffb620');
 for(const side of [-1,1]){
  mesh(gate,new T.BoxGeometry(.64,6.3,.72),steel,side*8.9,3.15,0);
  mesh(gate,new T.BoxGeometry(1,2,1),gold,side*8.9,1,0);
 }
 const banner=tex(1536,164,(c,w,h)=>{
  c.fillStyle='#132249';c.fillRect(0,0,w,h);c.fillStyle='#ffca36';c.fillRect(0,h-10,w,10);
  for(const x of [0,w-304])for(let i=0;i<8;i++)for(let j=0;j<4;j++){
   c.fillStyle=(i+j)%2?'#fffdf4':'#ef4338';c.fillRect(x+i*38,j*38,38,38);
  }
  c.textAlign='center';c.font='italic 950 112px Outfit, sans-serif';c.fillStyle='#ffdf58';c.fillText('MOTOR RACERS',w/2,118,630);
 });
 mesh(gate,new T.BoxGeometry(18.6,1.98,.72),steel,0,5.93,0);
 mesh(gate,new T.PlaneGeometry(18.55,1.92),basic(0xffffff,{map:banner}),0,5.93,.37);
 // Arrow boards follow the outside edge of hard turns.
 for(const side of [-1,1]){
  const map=tex(256,120,c=>{
   c.fillStyle='#152540';c.fillRect(0,0,256,120);
   c.fillStyle='#ffcd35';
   c.translate(128,60);c.scale(side,1);
   for(const x of [-104,-26,52]){
    c.beginPath();c.moveTo(x,-49);c.lineTo(x+37,-49);c.lineTo(x+78,0);c.lineTo(x+37,49);c.lineTo(x,49);c.lineTo(x+41,0);c.fill();
   }
  });
  const boards=[];
  for(let d=13;d<len-12;d+=7){
   if(curve(track,d)*side<.024)continue;
   const p=at(d,-side*9.45),m=new T.Object3D();
   m.position.set(p.x,1.04,p.z);m.rotation.y=p.yaw+side*.65;m.updateMatrix();boards.push(m.matrix);
  }
  const signs=new T.InstancedMesh(new T.PlaneGeometry(2.88,1.35),basic(0xffffff,{map,side:T.DoubleSide}),boards.length);
  boards.forEach((m,i)=>signs.setMatrixAt(i,m));root.add(signs);
 }
}
function makeCourse(track){
 const scene=new T.Scene(),at=(d,x)=>point(track,d,x);
 const theme=themes[track];
 lights(scene);
 scene.fog=new T.Fog(theme.haze,32,148);
 const sky=horizon(scene,track);
 road(scene,track,at);
 const animate=addScenery(T,scene,track,at);
 const boxFace=tex(128,128,c=>{
  const g=c.createLinearGradient(0,0,115,127);g.addColorStop(0,'#c1ffff');g.addColorStop(.36,'#1adeee');g.addColorStop(1,'#165de2');
  c.fillStyle=g;c.fillRect(0,0,128,128);
  c.lineWidth=8;c.strokeStyle='#fff';c.strokeRect(3,3,122,122);
  c.beginPath();c.moveTo(72,11);c.lineTo(24,74);c.lineTo(57,74);c.lineTo(45,117);c.lineTo(105,50);c.lineTo(70,50);c.lineTo(84,11);c.closePath();
  c.fillStyle='#ffdf39';c.strokeStyle='#13488a';c.stroke();c.fill();
 });
 const boxGeo=new T.BoxGeometry(1.2,1.2,1.2),boxMat=basic(0xffffff,{map:boxFace});
 const oilGeo=new T.CircleGeometry(1.15,20).rotateX(-PI/2),oilMat=basic('#22213c');
 const boxes=[],spills=[];
 function render(s,t,cam){
  sky.position.x=cam.position.x;sky.position.z=cam.position.z;
  animate(t);
  for(let i=0;i<s.pickups.length;i++){
   const p=s.pickups[i];
   if(!boxes[i]){
    const pos=at(p.d,p.x);
    boxes[i]=mesh(scene,boxGeo,boxMat,pos.x,1,pos.z);
   }
   const m=boxes[i];
   // A missed box should never pass between the chase camera and the bike.
   const gap=p.d-s.bikes[0].d;
   const forward=gap-Math.round(gap/tracks[track].length)*tracks[track].length;
   m.visible=!p.cooldown&&forward>-1.3;
   m.scale.setScalar(Math.min(1,Math.max(0,(forward+1.3)/1.3)));
   m.position.y=1+.16*Math.sin(t*3+i);
   m.rotation.set(.3,t*1.8+i,.24);
  }
  for(let i=0;i<Math.max(s.slicks.length,spills.length);i++){
   const oil=s.slicks[i];
   if(!spills[i]){
    const pool=spills[i]=mesh(scene,oilGeo,oilMat);
    pool.scale.z=1.3;
    mesh(pool,new T.RingGeometry(.62,.72,18).rotateX(-PI/2),basic('#7470b3'),0,.009);
   }
   const m=spills[i];
   m.visible=!!oil;
   if(oil){
    const p=at(oil.d,oil.x);
    m.position.set(p.x,.058,p.z);m.rotation.y=p.yaw;m.scale.x=Math.min(1,oil.life*2);
   }
  }
 }
 return {scene,render};
}

function freeScene(scene){
 const resources=new Set();
 scene.traverse(obj=>{
  if(obj.geometry)resources.add(obj.geometry);
  if(obj.isInstancedMesh)resources.add(obj);
  if(obj.material){
   resources.add(obj.material);
   if(obj.material.map)resources.add(obj.material.map);
  }
 });
 resources.forEach(r=>r.dispose());
}

// Preview and race use one GPU context, including when changing orientation.
export function createView(canvas){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
 const garage=new T.Scene();
 lights(garage,true);
 const cam=new T.PerspectiveCamera(33,1,.12,350);
 const fleet={},shade=shadow();
 let course,index=-1,w,h,scale,quality=1,lastDraw=0,slowFrames=0;
 function get(id){
  if(fleet[id])return fleet[id];
  const bike=makeBike(T,id);
  const holder=new T.Group();
  holder.add(bike.root);
  mesh(holder,new T.PlaneGeometry(2.1,3.42),shade,0,.01).rotation.x=-PI/2;
  const shield=mesh(holder,new T.SphereGeometry(1.41,24,14),basic('#55fcee',{transparent:true,opacity:.27,depthWrite:false}),0,1.02);
  const pulse=mesh(holder,new T.RingGeometry(.95,1,48).rotateX(-PI/2),basic('#ffe85e',{transparent:true,depthWrite:false}),0,.12);
  return fleet[id]={...bike,holder,shield,pulse};
 }
 function resize(width,height,racing){
  width=Math.max(width,1);height=Math.max(height,1);
  const ratio=Math.min(devicePixelRatio,2,Math.sqrt((racing?1150000:1500000)/(width*height)))*(racing?quality:1);
  if(w===width&&h===height&&ratio===scale)return;
  w=width;h=height;scale=ratio;
  renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
  cam.aspect=w/h;
 }
 function detach(){for(const b of Object.values(fleet))b.holder.removeFromParent();}
 let selected,turn=0;
 function preview(id,time,width,height){
  resize(width,height,false);
  const b=get(id);
  if(selected!==id||b.holder.parent!==garage){
   detach();selected=id;garage.add(b.holder);turn=time;
  }
  b.holder.visible=true;
  b.holder.position.set(0,0,0);
  b.holder.rotation.y=-2.34+.14*Math.max(0,1-(time-turn)*3)**2+.065*Math.sin(time*.82);
  b.update(0,0,false,time);
  b.shield.visible=b.pulse.visible=false;
  cam.fov=33;cam.position.set(0,1.64,Math.max(4.64,4.32/cam.aspect));
  cam.lookAt(0,1.08,0);cam.updateProjectionMatrix();
  renderer.render(garage,cam);
 }
 function start(s){
  detach();
  if(s.track!==index){
   if(course)freeScene(course.scene);
   index=s.track;course=makeCourse(index);
  }
  for(const b of s.bikes)course.scene.add(get(b.id).holder);
  lastDraw=slowFrames=0;
 }
 // Rotate the view towards upcoming turns. Follow the rider's lateral movement
 // instead of pivoting the camera round the centre of the road.
 function race(s,time,width,height){
  resize(width,height,true);
  const me=s.bikes[0],p=point(s.track,me.d,me.x);
  const portrait=clamp(1.6-cam.aspect,0,1);
  const speed=me.speed/40;
  const lead=point(s.track,me.d+4+speed*3);
  const yaw=p.yaw+Math.sin(lead.yaw-p.yaw)*.58;
  const tail=5.05+1.04*portrait+speed*.31;
  const heightAbove=3.16+portrait*.52;
  cam.position.set(p.x+Math.sin(yaw)*tail,heightAbove,p.z+Math.cos(yaw)*tail);
  cam.fov=52+12*portrait+speed*4+(me.boost?Math.sin(Math.min(1,me.boost,2-me.boost)*PI*.5)*7:0);
  cam.rotation.set(-.228+.014*portrait,yaw,0,'YXZ');
  cam.updateProjectionMatrix();
  for(const b of s.bikes){
   const {holder,shield,pulse,update}=get(b.id);
   const pos=point(index,b.d,b.x);
   const behind=(pos.x-p.x)*Math.sin(yaw)+(pos.z-p.z)*Math.cos(yaw);
   holder.visible=b===me||((b.finish===null||s.time-b.finish<1.45)&&(behind<1.65||Math.abs(b.x-me.x)>2.35));
   holder.position.set(pos.x,.049,pos.z);
   holder.rotation.y=pos.yaw-clamp(Math.atan2(b.vx,b.speed+6),-.38,.38)+(b.stun?Math.sin(b.stun*30)*.38:0);
   shield.visible=!!b.shield;
   shield.material.opacity=.2+.06*Math.cos(time*9);
   pulse.visible=!!b.pulse;
   if(b.pulse){pulse.scale.setScalar(1+19*(1-b.pulse/.55));pulse.material.opacity=b.pulse/.55;}
   update(b.speed,b.lean,b.boost>0,time);
  }
  course.render(s,time,cam);
  renderer.render(course.scene,cam);
  // Ignore one-off gaps from pausing, rotating the phone or compiling shaders.
  slowFrames=lastDraw&&time-lastDraw>.05?slowFrames+1:0;
  if(slowFrames>=5&&quality>.68){
   quality=Math.max(.66,quality-.1);slowFrames=0;
  }
  lastDraw=time;
 }
 return {preview,start,race};
}
