import {nearest} from './golf-course.js';

// Bark and leaves are painted straight into RGBA buffers once. Each hole
// owns its GPU textures, keeping the cached pixels for the next course.
const leaves=new Map();
const tau=Math.PI*2;
function random(seed){
 return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
function crown(species){
 if(leaves.has(species))return leaves.get(species);
 const pine=species<2,bush=species===4;
 const rand=random(37793+41*species);
 const w=bush?144:320,h=w;
 const pixels=new Uint8ClampedArray(w*h*4);
 // Sunlit outer growth, blue-green shade under each bough.
 const [shade,light]=[
  [[14,35,27],[127,155,73]],[[14,36,31],[100,143,98]],
  [[21,43,22],[148,178,84]],[[24,45,21],[179,191,74]],
  [[23,47,19],[180,192,60]]
 ][species];
 const d=light.map((v,i)=>v-shade[i]);
 function mark(x,y,size,t,bark=false){
  const r=bark?46+78*t:shade[0]+t*d[0];
  const g=bark?39+58*t:shade[1]+t*d[1];
  const b=bark?31+41*t:shade[2]+t*d[2];
  const radius=Math.max(.77,size*w);
  x*=w;y*=h;
  for(let j=Math.max(2,Math.ceil(y-radius));j<=y+radius&&j<h-2;j++){
   const k=Math.sqrt(Math.max(0,radius*radius-(j-y)**2));
   for(let i=Math.max(2,Math.ceil(x-k));i<=x+k&&i<w-2;i++){
    const p=(j*w+i)*4;
    pixels[p]=r;pixels[p+1]=g;pixels[p+2]=b;pixels[p+3]=255;
   }
  }
 }
 function branch(x,y,u,v,r){
  const n=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)/Math.max(.32*r,.85/w)));
  const bow=.018*(rand()-.5);
  for(let i=0;i<=n;i++){
   const t=i/n;
   mark(x+(u-x)*t+bow*t*(1-t)*4,y+(v-y)*t,r*(1-.83*t),.1+rand()*.45,true);
  }
 }
 function tuft(x,y,r,aspect,sun,count){
  const a=rand()*tau;
  for(let j=0;j<count;j++){
   const phi=tau*rand(),q=Math.sqrt(rand())*(.62+rand()*.48);
   const u=q*Math.cos(phi),v=q*Math.sin(phi);
   const t=sun+.18*v-.09*u+.1*Math.sin(a+v*5-u*3)+(rand()-.5)*.51;
   mark(x+r*u,y+aspect*r*v,(.0016+rand()*.0042)*(bush?2:1),Math.max(0,t));
  }
 }
 branch(.5,.015,.496,pine?.948:.73,pine?.025:.03);
 if(pine){
  // Whorls radiate around the stem, with extra drooping lateral sprays.
  for(let i=0;i<96;i++){
   const f=i/96,angle=i*(2.37+.072*species)+species,side=Math.cos(angle),near=Math.sin(angle);
   const r=(.228+.24*Math.sin((f*.94+.06)*Math.PI)**.62)*(1-f)**(.29+.16*species);
   const reach=r*(.69+.29*rand())*side,y=.153+f*.81;
   const drop=(.028+.134*rand())*(1-f);
   const sun=.14+f*.21-.1*side+.09*near+.14*rand();
   branch(.5,y,.5+.74*reach,y-.74*drop+.013,.006*(1-f));
   for(let j=0;j<=17;j++){
    const t=j/17;
    const x=.5+t*reach,v=y-t*drop+.026*t*t*t;
    const spread=(.044+.045*rand())*(1-f*.84)*(1-.66*t);
    const q=.72*spread*(rand()-.5);
    tuft(x+q,v,spread,.61,sun+(t-.62)*.24,19);
    for(let k=0;k<6;k++){
     const a=rand(),u=x+q+a*spread*(.77*side+.35*(rand()-.5));
     const h=v-a*spread*(.62+rand()*.76);
     tuft(u,h,spread*.16,.95,sun-.13*a+.1*t,4);
    }
   }
  }
  tuft(.497,.949,.021,1.8,.65,88);
 }else{
  const sprays=[];
  for(let j=0;j<86;j++){
   const a=j*(2.33+.028*species),r=Math.sqrt(rand()),u=Math.cos(a)*r,v=Math.sin(a)*r;
   const x=.5+u*.36,y=.532+v*.345;
   const mid=.5+(x-.5)*.45,start=Math.max(.07,y*.44);
   branch(.5,start,mid,start*.43+y*.51,.01);
   branch(mid,start*.43+y*.51,x,y,.007);
   const sun=.264+.12*v-.11*u+.16*(rand()-.5);
   sprays.push({x,y,sun});
  }
  for(const {x,y,sun} of sprays){
   const size=.062+.039*rand();
   tuft(x,y,size,1,sun-.22,175);
   for(let k=0;k<17;k++){
    const a=rand()*tau,r=Math.sqrt(rand());
    const u=Math.cos(a)*r,v=Math.sin(a)*r,depth=.46+.52*rand();
    tuft(x+size*u,y+size*v,size*(.21+rand()*.34),depth,sun+v*.25-u*.18+rand()*.28,47);
   }
  }
 }
 // Extend RGB into clear neighbours to avoid dark rims in mipmaps.
 const adjacent=[-4,4,-4*w,4*w];
 for(let p=4*w;p<pixels.length-4*w;p+=4){
  if(pixels[p+3])continue;
  for(const off of adjacent)if(pixels[p+off+3]){
   for(let k=0;k<3;k++)pixels[p+k]=pixels[p+k+off];
   break;
  }
 }
 const image={data:new Uint8Array(pixels.buffer),w,h};
 leaves.set(species,image);return image;
}

export function plantTrees(T,world,hole,terrainHeight){
 const rand=random(3000+hole.number*79),b=hole.bounds;
 const bark=[],foliage=[[],[],[],[],[]],obj=new T.Object3D();
 function place(rows,x,y,z,w,h,d,color,yaw=0,tilt=0){
  obj.position.set(x,y,z);obj.rotation.set(tilt,yaw,0,'YXZ');
  obj.scale.set(w,h,d);obj.updateMatrix();
  rows.push([obj.matrix.clone(),new T.Color(color)]);
 }
 function batch(name,geometry,material,rows){
  const mesh=new T.InstancedMesh(geometry,material,rows.length);
  mesh.name=name;
  rows.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
  world.add(mesh);
 }
 function plant(x,z,r,h,species,far=false){
  const y=terrainHeight(x,z),bush=species===4;
  const low=bush?-.12:far?.13:.418;
  const span=h*(1-low),a=tau*rand(),count=far||bush?2:3;
  const tint=new T.Color().setRGB(.83+.3*rand(),.83+.28*rand(),.84+.24*rand());
  if(!bush){
   const depth=far?.74:.18;
   // Match the engine's trunk and collision canopy, whose bottom is at .44h.
   place(bark,x,y+h*.35-depth*.5,z,h*.018,h*.7+depth,h*.018,
    [0x715942,0x645038,0x755537,0x493d32][Math.floor(4*rand())],a);
  }
  for(let i=0;i<count;i++){
   const yaw=a+i*Math.PI/count;
   place(foliage[species],x,y+h*low+span*.5,z,r*(2.08+.24*rand()),span,1,tint,yaw,(rand()-.5)*.24);
  }
  // An oblique interior canopy fills the gaps when the chase camera
  // passes above the tree. Leave the skyline to the outermost branches.
  if(!far&&!bush)place(foliage[species],x,y+h*.72,z,r*1.6,r*1.62,1,tint,a+.4,1.31);
 }
 for(const {x,z,r,h} of hole.trees){
  const pine=h>r*4.25||rand()<.48;
  plant(x,z,r,h,(pine?0:2)+(rand()<.5?0:1));
  if(rand()<.4){
   for(let j=0;j<3;j++){
    const u=x+(rand()-.5)*3,v=z+(rand()-.5)*3;
    if(hole.water.some(e=>((u-e.x)/e.rx)**2+((v-e.z)/e.rz)**2<1.035))continue;
    plant(u,v,.46+.91*rand(),.54+rand()*1.04,4);
   }
  }
 }
 // Cluster distant species in irregular stands, beyond the boundary and
 // out of reach of playable shots. Use the actual terrain mesh heights.
 for(let i=0;i<110;i++){
  const x=b.minX-140+rand()*(b.maxX-b.minX+280);
  const z=b.minZ-145+rand()*(b.maxZ-b.minZ+290);
  const species=Math.floor(rand()**1.5*4);
  for(let j=0;j<7;j++){
   const u=x+rand()*34,v=z+rand()*34;
   const edge=Math.min(hole.border-nearest(hole,u,v),u-b.minX,b.maxX-u,v-b.minZ,b.maxZ-v);
   if(edge>-9||edge<-179)continue;
   const h=7+rand()*14;
   plant(u,v,h*(.158+rand()*.133),h,species,true);
  }
 }
 batch('Bark',new T.CylinderGeometry(.56,1,1,8,1,true),new T.MeshLambertMaterial(),bark);
 foliage.forEach((rows,species)=>{
  if(!rows.length)return;
  const {data,w,h}=crown(species),map=new T.DataTexture(data,w,h);
  map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  const material=new T.MeshBasicMaterial({map,side:T.DoubleSide,alphaTest:.39,alphaToCoverage:true});
  batch(['Fir','Spruce','Beech','Oak','Understory'][species],new T.PlaneGeometry(),material,rows);
 });
}
