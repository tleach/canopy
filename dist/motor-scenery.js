import {tracks} from './motor-tracks.js';

// Solid colour parts share a draw call across the course. No texture downloads.
export function addScenery(T,scene,track,point){
 const {line,length}=tracks[track],farm=track===0,woods=track===1,coast=track===2;
 const PI=Math.PI,TAU=PI*2,root=new T.Group();
 root.name=tracks[track].name+' scenery';scene.add(root);
 let seed=908+track;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const pick=a=>a[Math.floor(random()*a.length)];
 const cream=0xfff6dc,timber=0x865135,navy=0x253555,red=0xeb4335;
 const festive=[0xf75246,0xffc434,0x30cfc2,0x5587fc,0xff72a2];
 const parts=new Map(),lit=new T.MeshLambertMaterial();
 const box=new T.BoxGeometry(),trunk=new T.CylinderGeometry(.83,1,1,7);
 const round=new T.CylinderGeometry(1,1,1,12),cone=new T.ConeGeometry(1,1,9);
 const leaf=new T.IcosahedronGeometry(1,0),crown=new T.IcosahedronGeometry(1,1);
 const disc=new T.CircleGeometry(1,12).rotateX(-PI/2);
 const flag=new T.ConeGeometry(1,1,3).rotateZ(PI);
 const up=new T.Vector3(0,1,0);
 function place(shape,c,x,y,z,w,h,d,rx=0,ry=0,rz=0){
  if(!parts.has(shape))parts.set(shape,[]);
  const obj=new T.Object3D();
  obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.set(rx,ry,rz,'YXZ');obj.updateMatrix();
  parts.get(shape).push(obj);
  obj.color=new T.Color(c);
  return obj;
 }
 function beam(a,b,r,c,shape=box){
  const v=new T.Vector3().subVectors(b,a),p=new T.Vector3().lerpVectors(a,b,.5);
  const obj=place(shape,c,p.x,p.y,p.z,r,v.length(),r);
  obj.quaternion.setFromUnitVectors(up,v.normalize());obj.updateMatrix();
 }
 function shadow(p,r,h=r*.78){
  place(disc,0x13243a,p.x+r*.13,.018,p.z+r*.15,r,1,h);
 }
 // Author each landmark around a local origin with the front facing +Z.
 function frame(p,yaw){
  const s=Math.sin(yaw),c=Math.cos(yaw);
  const at=(x,y,z)=>new T.Vector3(p.x+x*c+z*s,y,p.z+z*c-x*s);
  function part(g,color,x,y,z,w,h,d,rz=0,rx=0){
   const v=at(x,y,z);
   return place(g,color,v.x,y,v.z,w,h,d,rx,yaw,rz);
  }
  return {at,part};
 }
 // Reserve ground for large props first. Check the whole route at hairpins.
 const occupied=[];
 function clear(p,r){
  if(line.some(q=>(q.x-p.x)**2+(q.z-p.z)**2<(9+r)**2))return false;
  if(occupied.some(q=>(p.x-q.x)**2+(p.z-q.z)**2<(r+q.r)**2))return false;
  occupied.push({x:p.x,z:p.z,r});return true;
 }
 function tree(p,h,far){
  const {x,z}=p;
  if(woods){
   const colors=pick([[0x095b50,0x168256,0x50ae5f],[0x124553,0x13655e,0x2c9580],[0x185441,0x41864f,0x78b84e]]);
   shadow(p,h*.21);
   place(trunk,timber,x,h*.21,z,.038*h,.42*h,.038*h);
   for(let j=0;j<3;j++){
    const r=h*(.204-.038*j);
    place(cone,colors[j],x,h*(.4+.192*j),z,r,h*.455,r,0,j);
   }
  }else if(farm){
   const green=pick([[0x498c34,0x80b82e,0xacda45],[0x287e47,0x52a843,0x88cf38],[0x6d9e29,0xbaca29,0xe3da43]]);
   shadow(p,h*.37);
   place(trunk,timber,x,h*.28,z,h*.06,h*.56,h*.06);
   const a=random()*TAU,b=Math.sin(a)*h*.16,c=Math.cos(a)*h*.16;
   place(crown,green[0],x+b,h*.58,z+c,h*.27,h*.26,h*.27);
   place(far?leaf:crown,green[1],x-b,h*.59,z-c,h*.24,h*.26,h*.24);
   place(crown,green[2],x,h*.76,z,h*.25,h*.28,h*.25);
   if(!far)for(let i=0;i<7;i++){
    const t=a+i*2.4,s=h*.031,sign=i%2?1:-1;
    const r=sign>0?h*.253:h*.22;
    place(leaf,red,x+sign*b+Math.sin(t)*r,h*(.53+random()*.15),z+sign*c+Math.cos(t)*r,s,s,s);
   }
  }else{
   shadow(p,h*.22);
   const a=random()*TAU;
   const stem=t=>new T.Vector3(x+h*.15*Math.sin(a)*(2*t-t*t),h*.75*t,z+h*.15*Math.cos(a)*(2*t-t*t));
   for(let i=0;i<4;i++)beam(stem(i/4),stem((i+1)/4),h*(.048-i*.005),i%2?0xad6537:0xc57a43,trunk);
   const v=stem(1);
   for(let j=0;j<8;j++){
    const t=a+j*2.4,k=j<4?.04:.12;
    const frond=(r,y)=>new T.Vector3(v.x+Math.sin(t)*r*h,v.y+y*h,v.z+Math.cos(t)*r*h);
    const col=j<4?0x169e63:0x74c83b;
    const mid=frond(.18,k),tip=frond(.37,k*2-.19);
    beam(v,mid,h*.085,col,leaf);
    beam(mid,tip,h*.078,col,leaf);
   }
   for(let i=0;i<3;i++)place(leaf,timber,v.x+.28*Math.sin(i*2.1),v.y-.23,v.z+.28*Math.cos(i*2.1),.23,.32,.23);
  }
 }
 function house(p,yaw){
  const {part:b}=frame(p,yaw);
  const w=farm?10:woods?7.5:4.4,d=farm?11:woods?7:4.6,h=farm?5:woods?4.3:3.1;
  const c=farm?red:woods?0xab6339:pick(festive),roof=farm?0x355072:woods?0x285263:0x294e71;
  const a=woods?.72:.52,top=h+w/2*Math.tan(a),z=d/2;
  shadow(p,w*.82,d*.75);
  b(box,c,0,h/2,0,w,h,d);
  // Stacked gable siding and overhanging pitched roof.
  for(let i=0;i<8;i++)b(box,c,0,h+(top-h)*(i+.5)/8,0,w*(1-i/8),(top-h)/8+.01,d);
  for(const side of [-1,1]){
   const x=side*w*.25,tilt=-side*a;
   b(box,roof,x,(h+top)/2+.25,0,w*.5/Math.cos(a)+.96,.36,d+1.1,tilt);
   for(const e of [-1,1]){
    b(box,cream,x,(h+top)/2+.25,e*(z+.56),w*.5/Math.cos(a)+.96,.29,.14,tilt);
    b(box,cream,side*(w*.5-.07),h/2,e*z,.22,h,.22);
   }
   for(const off of [-.25,0,.25]){
    b(box,cream,side*w*.5,h*.58,d*off,.1,h*.38,d*.17);
    b(box,navy,side*(w*.5+.05),h*.58,d*off,.05,h*.31,d*.14);
    b(box,cream,side*(w*.5+.1),h*.58,d*off,.06,.11,d*.15);
   }
  }
  const door=farm?4.4:1.6;
  b(box,cream,0,h*.41,z+.05,door+.38,h*.82,.12);
  b(box,farm?0xb72031:navy,0,h*.39,z+.14,door,h*.78,.1);
  if(farm){
   for(const dir of [-1,1])b(box,cream,0,h*.39,z+.21,5.65,.22,.1,dir*.72);
   b(box,cream,0,h+.48,z+.08,1.75,1.55,.15);
   b(box,navy,0,h+.48,z+.18,1.42,1.25,.08);
   b(box,cream,0,h+.48,z+.26,.12,1.25,.05);
  }else if(woods){
   b(box,0x993e28,1.8,top-.6,1,.86,2,.9);
   b(box,0x63423b,1.8,top+.48,1,1.1,.28,1.15);
  }else{
   for(let j=0;j<7;j++)b(box,j%2?cream:c,(j-3)*.59,h-.19,z+.31,.59,.16,.95,0,.2);
  }
 }
 const sails=[];
 function mill(p,yaw){
  const {part:b,at}=frame(p,yaw);
  shadow(p,4.4);
  b(trunk,cream,0,5.5,0,3.2,11,3.2);
  b(round,red,0,10.6,0,3.1,.6,3.1);
  b(cone,red,0,12.2,0,3.45,3,3.45);
  b(box,navy,0,1.56,3.04,1.8,3.12,.28);
  const blades=new T.Group();
  blades.position.copy(at(0,9.8,3.66));blades.rotation.order='YXZ';blades.rotation.y=yaw;
  const geo=new T.BoxGeometry(),wood=new T.MeshLambertMaterial({color:timber}),canvas=new T.MeshLambertMaterial({color:0xffe6ad});
  for(let i=0;i<4;i++){
   const group=new T.Group();group.rotation.z=i*PI/2;
   const arm=new T.Mesh(geo,wood),sail=new T.Mesh(geo,canvas);
   arm.scale.set(.27,6.4,.23);arm.position.y=3.2;
   sail.scale.set(1.38,4.8,.16);sail.position.set(.8,4,-.05);
   group.add(sail,arm);blades.add(group);
  }
  b(round,red,0,9.8,3.99,.68,.9,.68,0,PI/2);
  root.add(blades);sails.push(blades);
 }
 function beacon(p){
  const {x,z}=p;
  shadow(p,4);
  for(let i=0;i<5;i++){
   const r=3-i*.28;
   place(round,i%2?red:cream,x,i*2.65+1.33,z,r,2.67,r);
  }
  place(round,navy,x,13.37,z,2.72,.49,2.72);
  place(round,0xffe74c,x,14.8,z,1.62,2.6,1.62);
  for(let i=0;i<8;i++)place(box,navy,x+1.6*Math.cos(i*PI/4),14.8,z+1.6*Math.sin(i*PI/4),.21,2.6,.21);
  place(cone,red,x,17.05,z,2.22,2.35,2.22);
  place(round,navy,x,18.5,z,.075,1.55,.075);
 }
 function landmark(d,offset,r,build){
  const p=point(d,offset);
  if(clear(p,r))build(p,p.yaw-Math.sign(offset)*(PI/2-.48));
 }
 if(farm){
  for(const [d,x] of [[38,21],[164,-24],[317,26],[475,-27]])landmark(d,x,8,house);
  for(const [d,x] of [[58,-20],[353,21]])landmark(d,x,6.6,mill);
 }else if(woods){
  for(const d of [43,122,274,371,500,601])landmark(d,d%2?19:-20,6,house);
 }else{
  for(const [d,x] of [[54,-14],[251,17],[418,-14],[664,17]])landmark(d,x,4,beacon);
  for(const d of [23,142,345,493,587,711])for(let i=0;i<3;i++)landmark(d+8*i,d%2?17:-14,3.44,house);
 }
 // Put the boats far enough out to miss the sand at concave inlets.
 if(coast){
  const canvas=new T.MeshBasicMaterial({side:T.DoubleSide});
  const canvasShapes=[[.18,1.42,0,.18,7.67,0,3.54,1.42,0],[-.18,1.38,0,-.18,8.5,0,-3.58,1.38,0]].map(positions=>{
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
   g.userData.fabric=canvas;
   return g;
  });
  for(let d=53;d<length;d+=81){
   const p=point(d,-39);
   if(line.some(q=>(q.x-p.x)**2+(q.z-p.z)**2<28**2))continue;
   const {part:b}=frame(p,p.yaw+PI/2);
   b(crown,0x243751,0,-.17,0,4.9,1.12,1.45);
   b(crown,cream,0,.31,0,4.46,.94,1.27);
   b(round,navy,0,4.52,0,.089,8,.089);
   b(canvasShapes[0],cream,0,0,0,1,1,1);
   b(canvasShapes[1],festive[d%festive.length],0,0,0,1,1,1);
  }
 }
 // Different clusters mark the inside and outside of bends.
 function hay(p,yaw){
  const {part:b}=frame(p,yaw);
  shadow(p,1.96);
  b(round,0xe49927,0,1.12,0,1.14,2.1,1.14,0,PI/2);
  b(round,0xffd453,0,1.12,0,.95,2.15,.95,0,PI/2);
  b(round,0xe99c26,0,1.12,0,.51,2.17,.51,0,PI/2);
  for(const side of [-1,1])b(round,0xa9672e,0,1.12,side*.64,1.17,.11,1.17,0,PI/2);
 }
 function timberStack(p,yaw){
  const {part:b}=frame(p,yaw);
  shadow(p,2.55);
  for(let i=0;i<3;i++){
   const x=i===2?0:i-.5,y=i===2?1.33:.48;
   b(trunk,timber,x,y,0,.54,4,.54,0,PI/2);
   b(trunk,0xf4bb72,x,y,0,.41,4.1,.41,0,PI/2);
  }
 }
 function parasol(p,yaw){
  const {part:b}=frame(p,yaw);
  const c=pick(festive);
  shadow(p,1.95);
  b(round,timber,0,1.55,0,.056,3.1,.056);
  b(cone,c,0,3,0,1.94,1.12,1.94);
  b(cone,cream,0,3.24,0,1.29,.74,1.29);
  b(cone,c,0,3.48,0,.61,.36,.61);
  b(box,c,-.76,.048,.66,.82,.08,1.96);
 }
 for(const side of [-1,1]){
  for(let d=19;d<length-13;d+=16+random()*13){
   const p=point(d,side*(13+random()*2));
   if(!clear(p,2))continue;
   if(farm)hay(p,p.yaw-.62*side);
   else if(woods)timberStack(p,p.yaw+.25*side);
   else parasol(p,p.yaw);
  }
  const rows=farm?2:woods?3:side<0?1:2;
  for(let row=0;row<rows;row++){
   for(let d=5;d<length;d+=(farm?15:woods?7:20)*(.8+random())){
    const offset=coast&&side<0?15:16+row*12+random()*7;
    const p=point(d,offset*side),h=(farm?6:woods?8:6)+random()*(woods?7:4);
    if(clear(p,h*(farm?.37:woods?.2:.31)))tree(p,h,row>0);
   }
  }
 }
 // Light and dark crop rows behind the fences.
 if(farm)for(const [d,x] of [[96,29],[221,29],[251,-36],[423,34],[545,34]]){
  const p=point(d,x),{part:b}=frame(p,p.yaw);
  if(line.some(q=>(q.x-p.x)**2+(q.z-p.z)**2<23**2))continue;
  for(let i=-5;i<6;i++){
   b(box,i%2?0xe79d21:0xffcc36,i*2,.3,0,2,.68,26);
   for(let j=-6;j<=6;j++)b(leaf,0xffda53,i*2,.57,j*2,.92,.6,.96);
  }
 }
 function fence(start,side,bays,flags){
  const poles=[],height=coast?.96:1.16;
  for(let i=0;i<=bays;i++){
   const p=point(start+i*3.25,10.85*side);
   const pin=flags&&(i===0||i===bays);
   const h=pin?4.2:height+.22;
   const c=woods?0xa76635:coast?0x8b603e:cream;
   const old=poles.at(-1);
   poles.push(p);
   place(box,c,p.x,h/2,p.z,.24,h,.24,0,p.yaw);
   if(!old)continue;
   for(const y of [height*.46,height*.87]){
    beam(new T.Vector3(old.x,y,old.z),new T.Vector3(p.x,y,p.z),coast?.06:.17,coast?cream:c);
   }
  }
  if(!flags)return;
  const n=3*bays;
  let prev;
  for(let j=0;j<=n;j++){
   const f=j/n,p=point(start+f*bays*3.25,10.85*side);
   const v=new T.Vector3(p.x,4.1-2.5*f*(1-f),p.z);
   if(prev){
    beam(prev,v,.047,navy);
    const m=v.clone().lerp(prev,.5);
    place(flag,festive[j%festive.length],m.x,m.y-.4,m.z,.51,.82,.06,0,p.yaw+PI/2);
   }
   prev=v;
  }
 }
 for(const side of [-1,1]){
  for(let d=13;d<length-28;d+=coast?49:38){
   const bays=(coast?5:8);
   if(d+bays*3.25<length-12)fence(d,side,bays,d===13||random()>.7);
  }
 }
 // Use little groups instead of a continuous border, so the verges read at speed.
 for(const side of [-1,1])for(let d=13;d<length-13;d+=3.5+random()*3){
  const p=point(d,(9.33+random()*4.2)*side),{x,z}=p;
  const r=.28+random()*.49;
  if(woods&&random()<.19){
   shadow(p,r);
   place(trunk,cream,x,r*.56,z,.33*r,r*1.13,.33*r);
   place(crown,0xf3442d,x,r*1.19,z,r,r*.7,r);
   for(let k=0;k<3;k++){
    const t=k*2.1;
    place(leaf,cream,x+.7*r*Math.sin(t),r*1.61,z+.7*r*Math.cos(t),.18*r,.17*r,.18*r);
   }
  }else if(coast||random()<.25){
   place(leaf,pick(coast?[0xd29062,0xf4b177,0xe0a270]:[0x708681,0x8a9272,0x8d8b79]),x,r*.2,z,r*1.46,r,r,0,d);
   place(leaf,0xb2b59e,x+r,r*.13,z+r*.35,r*.64,r*.53,r*.65,0,d);
  }else{
   const c=pick(woods?[0x53b335,0x369b4f,0x0a694e]:[0x579918,0x99cb28,0x5eb021]);
   place(leaf,c,x,.22,z,r*1.55,r,r,0,d);
   if(random()<.58){
    const flower=pick([0xfff8c8,0xffb625,0xfa624a,0xf974ab]);
    for(let i=-1;i<=1;i++)place(leaf,flower,x+i*.32,r+.08-r*.12*Math.abs(i),z+.1*i,.15,.16,.16);
   }
  }
 }
 for(const [shape,objects] of parts){
  const mat=shape===disc?new T.MeshBasicMaterial({transparent:true,opacity:.22,depthWrite:false}):
   shape.userData.fabric??lit;
  const batch=new T.InstancedMesh(shape,mat,objects.length);
  objects.forEach((obj,i)=>{
   batch.setMatrixAt(i,obj.matrix);
   batch.setColorAt(i,obj.color);
  });
  root.add(batch);
 }
 return seconds=>{
  for(const blades of sails)blades.rotation.z=seconds*.42+.51;
 };
}
