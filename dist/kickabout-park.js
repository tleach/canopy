import {W,H} from './kickabout-engine.js';
// Fixed scenery. Bake the distant ridges and the two woodland layers once.
// Coordinates follow the pitch, with the visitor's goal at z = 0.
export function makePark(T,scene){
 let state=125;
 const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
 const pick=list=>list[Math.floor(rand()*list.length)];
 const tau=2*Math.PI, park=new T.Group();
 park.name='Hillside park';scene.add(park);

 // Angular samples of two overlapping skylines, with spurs on the near
 // slopes. Haze is baked here so that the sunlit edges stay visible.
 const hills=[],colors=[];
 function face(a,b,c,shade){
  hills.push(...a,...b,...c);
  for(let i=0;i<3;i++)colors.push(shade.r,shade.g,shade.b);
 }
 function ridge(radius,peaks,base,shade,sun){
  const n=144,palette=[base,shade,sun].map(c=>new T.Color(c));
  let prev;
  for(let i=0;i<=n;i++){
   const j=i*peaks.length/n,k=Math.floor(j),f=j-k;
   const h=peaks[k%peaks.length]*(1-f)+peaks[(k+1)%peaks.length]*f+rand()*1.75;
   const row=[0,.47,.77,1].map((q,l)=>{
    const a=tau*i/n+(l===3?0:(rand()-.5)*.032);
    const r=radius*(.71+.28*q)+rand()*3;
    return [W/2+Math.sin(a)*r,l?h*q+rand()*.65:-7,H/2-Math.cos(a)*r];
   });
   if(prev)for(let l=0;l<3;l++){
    const a=prev[l],b=row[l],c=row[l+1],d=prev[l+1];
    const slope=(d[1]-c[1])*.27+.24*Math.cos(i*.8)+.12;
    const color=palette[0].clone().lerp(palette[1],l*.38+.13).lerp(palette[2],Math.max(0,Math.min(.94,slope))*(l===2?.94:.39));
    face(a,b,c,color);face(a,c,d,color.clone().multiplyScalar(.91+.15*rand()));
   }
   prev=row;
  }
 }
 ridge(94,[16,23,14,22,12,17,14,20,12,24,13,16,19,11,21,15,12,26],0x769484,0x7186a1,0xffddb0);
 ridge(61,[7,9,14,12,10,14,9,13,8,7,10,12,7,12,13,16,8,11],0x3f796b,0x709a84,0xb7bd79);
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(hills,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 park.add(new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,fog:false})));

 // Each source mesh is sent in one draw call, including its color variants.
 const wood=[],leaves=[],needles=[],flags=[],shadow=[];
 const item=new T.Object3D();
 function place(list,x,y,z,w,h,d,color,angle=0){
  item.position.set(x,y,z);item.scale.set(w,h,d);item.rotation.set(0,angle,0);item.updateMatrix();
  list.push([item.matrix.clone(),new T.Color(color)]);
 }
 const axis=new T.Vector3(0,1,0);
 function beam(a,b,r,color){
  const from=new T.Vector3(...a),to=new T.Vector3(...b),dir=to.clone().sub(from);
  item.position.lerpVectors(from,to,.5);item.scale.set(r,dir.length(),r);
  item.quaternion.setFromUnitVectors(axis,dir.normalize());item.updateMatrix();
  wood.push([item.matrix.clone(),new T.Color(color)]);
 }
 function tree(x,z,h,pine,far=false){
  const w=h*(pine?.175:.29);
  place(shadow,x-.55*w,.016,z-w*.17,w*1.6,1,w*1.16,0x122a19);
  beam([x,-.15,z],[x,h*.76,z],h*.024,far?0x594d33:0x75462a);
  if(pine){
   const palette=pick([[0x144438,0x216546,0x39834a],[0x153f34,0x295a39,0x527f43],[0x124239,0x195641,0x2d764f]]);
   for(let j=0;j<3;j++)place(needles,x,h*(.42+.18*j),z,w*(1-.18*j),h*(.45+.01*j),w*(1-.18*j),palette[j],rand()*tau);
  }else{
   const shades=pick([[0x276032,0x5e962f,0x98b841],[0x124e35,0x417932,0x77a836],[0x306328,0x78972c,0xc0c642]]);
   for(let j=0;j<6;j++){
    const a=j*2.4,r=j===5?.08:w*(.52+rand()*.18),cx=x+r*Math.cos(a),cz=z+r*Math.sin(a);
    const cy=h*(j===5?.87:.60+.14*rand()),s=w*(.54+.28*rand());
    if(!far&&j<5)beam([x,h*.29,z],[cx,cy,cz],h*.013,0x644327);
    place(leaves,cx,cy,cz,s,s*.95,s,shades[j===5?2:(cy>h*.68?1:0)],a);
   }
  }
 }
 // Leave a valley over the far goal, framing the mountains.
 for(let i=0;i<46;i++){
  const a=i/46*tau,r=48+rand()*4;
  tree(W/2+r*Math.sin(a),H/2-r*Math.cos(a),(6+rand()*6)*(.62+.44*Math.min(1,Math.abs(Math.sin(a))*3)),true,true);
 }
 for(let i=0;i<15;i++){
  const x=-19+i*4+rand()*1.2;
  tree(x,-9-rand()*5,(6+rand()*4)*(.55+.55*Math.min(1,Math.abs(x-W/2)/13)),i%3===0);
 }
 for(const sign of [-1,1])for(let i=0;i<10;i++){
  tree(W/2+sign*(29+rand()*3),-4+i*6.2,6.8+rand()*5,i%3===1);
 }
 for(let i=0;i<11;i++)tree(-12+i*4,H+27+rand()*3,6+rand()*5,i%2===0);

 const colours=[0xed4055,0xffbf39,0x2785ff,0xfb6951,0x2fbca3,0x4377ee];
 function fence(x,z,dx,dz,bays,festive){
  const point=(i,y)=>[x+dx*i,y,z+dz*i];
  for(let i=0;i<=bays;i++){
   beam(point(i,-.08),point(i,1.31),.092,0x975e3d);
   if(i<bays){
    for(const y of [.44,1])beam(point(i,y),point(i+1,y),.072,0xa4714d);
    const p=point(i+.55,0);
    if((!dx||Math.abs(p[0]-W/2)>4)&&rand()>.21){
     const x=p[0]+(dx?0:Math.sign(p[0]-W/2)*2.65),z=p[2]+(dz?0:Math.sign(p[2]-H/2)*1.6);
     for(let j=0;j<4;j++)place(leaves,x+rand()*1.7-.85,.35+rand()*.27,z+rand()*.8,1,.65+rand()*.4,.92,pick([0x517d32,0x75a434,0x2c6833]),rand()*tau);
    }
   }
  }
  if(!festive)return;
  // The posts sit behind the rail, beyond the range of the following camera.
  if(!dx)x+=Math.sign(x-W/2)*2.3;
  const post=i=>beam(point(i,0),point(i,3.8),.065,0x9c613b);
  for(let i=0;i+3<=bays;i+=3){
   if(dx&&i===6||dz&&i>=9)continue;
   post(i);if(dx&&i===3||i===bays-3||dz&&i===6)post(i+3);
   const rope=t=>point(i+t*3,3.6-2.2*t*(1-t));
   for(let j=0;j<11;j++){
    const a=rope(j/11),b=rope((j+1)/11);
    beam(a,b,.015,0x654331);
    place(flags,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,.47,.48+rand()*.17,1,colours[(i+j)%colours.length],(dx?0:Math.PI/2)+rand()*.28-.14);
   }
  }
 }
 fence(-9,-3.5,(W+18)/15,0,15,true);fence(-9,H+23,(W+18)/15,0,15,false);
 for(const x of [-9,W+9])fence(x,-3.5,0,(H+26.5)/21,21,true);

 const lit=new T.MeshLambertMaterial();
 function batch(parts,geometry,material=lit){
  const group=new T.InstancedMesh(geometry,material,parts.length);
  parts.forEach(([m,c],i)=>{group.setMatrixAt(i,m);group.setColorAt(i,c);});
  park.add(group);
 }
 batch(wood,new T.CylinderGeometry(.92,1,1,7));
 batch(leaves,new T.IcosahedronGeometry(1,1));
 batch(needles,new T.ConeGeometry(1,1,9));
 const pennant=new T.BufferGeometry();
 pennant.setAttribute('position',new T.Float32BufferAttribute([-.5,.015,0,.5,.015,0,.12,-1,.17],3));
 batch(flags,pennant,new T.MeshBasicMaterial({side:T.DoubleSide}));
 batch(shadow,new T.CircleGeometry(1,12).rotateX(-Math.PI/2),new T.MeshBasicMaterial({transparent:true,opacity:.31,depthWrite:false}));
 return park;
}
