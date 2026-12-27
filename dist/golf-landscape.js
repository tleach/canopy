import {height,nearest,width} from './golf-course.js';

// World-space cuts follow the simulation's ellipses. Keeping the surface in
// one shader avoids z-fighting between the grass, fringe, sand and water.
const vertex=`
 varying vec3 vPoint;
 varying vec3 vSlope;
 varying vec3 vCut;
 attribute vec3 cut;
 void main(){
   vPoint=position;
   vSlope=normal;
   vCut=cut;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`;
const fragment=`
 varying vec3 vPoint;
 varying vec3 vSlope;
 varying vec3 vCut;
 uniform vec4 bunkers[6], lakes[3], green, teeBox;
 uniform vec2 cup;
 uniform sampler2D grain;
 uniform vec3 haze;
 uniform float density;
 uniform float pinUp;
 float edge(vec4 e,vec2 p){return (length((p-e.xy)/e.zw)-1.)*min(e.z,e.w);}
 float stripes(float x){
   float w=max(.035,fwidth(x));
   return smoothstep(-w,w,sin(x))-.5;
 }
 void main(){
   vec2 p=vPoint.xz;
   vec2 detail=p*vec2(.82,1.34);
   vec3 tex=texture2D(grain,detail*.0026).rgb-.5;
   float fleck=texture2D(grain,detail*.137).r-.5;
   float dust=texture2D(grain,detail*.64).b-.5;
   float patchiness=tex.r*.11+tex.b*.08+(texture2D(grain,p*.00028).g-.5)*.29;
   vec3 n=normalize(vSlope);
   vec3 sun=normalize(vec3(-4.,6.,-3.));
   vec3 sight=cameraPosition-vPoint;
   float range=length(sight);
   float illum=clamp(.53+.69*dot(n,sun),.52,1.22);
   float dGreen=edge(green,p),dTee=edge(teeBox,p);
   float sand=1e4,lake=1e4;
   for(int i=0;i<6;i++)sand=min(sand,edge(bunkers[i],p));
   for(int i=0;i<3;i++)lake=min(lake,edge(lakes[i],p));
   float aa=clamp(fwidth(p.x)+fwidth(p.y),.012,.62);
   float turf=min(vCut.x,dTee);
   float band=stripes(dot(p,vec2(.43,.32)))+stripes(dot(p,vec2(-.32,.43)));
   float closeCut=min(dTee,dGreen);
   float trim=stripes(dot(p,vec2(.82,1.02)))+stripes(dot(p,vec2(-1.02,.82)));
   vec3 grass=vec3(.123,.296,.043)*(1.+patchiness*.93+.36*fleck+.45*dust);
   grass=mix(grass,vec3(.18,.37,.036)*(1.+patchiness*.48+.32*fleck),1.-smoothstep(2.,2.7,turf));
   vec3 shortGrass=vec3(.256,.462,.056)*(1.+band*.124+patchiness*.44+.26*fleck+.32*dust);
   grass=mix(grass,shortGrass,1.-smoothstep(-aa,aa,turf));
   grass=mix(grass,vec3(.145,.316,.044)*(1.+.18*fleck),1.-smoothstep(.85-aa,.85+aa,closeCut));
   vec3 lawn=mix(vec3(.24,.45,.071),vec3(.33,.56,.11),step(dGreen,dTee));
   grass=mix(grass,lawn*(1.+trim*.084+.29*patchiness+.23*fleck+.31*dust),1.-smoothstep(-aa,aa,closeCut));
   // Cut lips, a gently raked hollow and the shallow wet strip at the shore.
   float lip=min(sand,lake);
   grass*=.69+.31*smoothstep(-.2,.51,lip);
   vec3 beach=vec3(.92,.693,.416)*(.8+.24*smoothstep(0.,1.4,-sand)+.13*fleck+.29*dust+.09*tex.r);
   vec3 color=mix(grass,beach,1.-smoothstep(-aa,aa,sand));
   float shadow=vCut.z;
   vec2 teeShade=p-vec2(sign(p.x)*2.4,0.);
   vec2 foot=abs(teeShade-vec2(.055,.041))-vec2(.15,.128);
   shadow=max(shadow,.79*(1.-smoothstep(-.04,.061,max(foot.x,foot.y))));
   vec2 shaft=p-cup;
   float stick=clamp(dot(shaft,vec2(.8,.6)),0.,2.08);
   shadow=max(shadow,.62*pinUp*(1.-smoothstep(0.,.04+min(aa,.04),length(shaft-stick*vec2(.8,.6)))));
   color*=vec3(illum)*mix(vec3(1.),vec3(.32,.44,.54),shadow);
   // Ripple references are fixed to the course so camera movement changes
   // the glints without making the whole lake slide across the landscape.
   if(lake<.52){
    vec2 wave=texture2D(grain,p*vec2(.004,.027)).rg-.5;
    float ripple=(1.-smoothstep(.032,.42,aa))*sin(p.y*8.+p.x*1.35+wave.x*2.7+tex.g*2.)*cos(p.x*3.1+wave.y);
    vec3 surface=normalize(vec3(.14*wave.x,1.,.2*wave.y+.071*ripple));
    vec3 reflected=reflect(-normalize(sight),surface);
    float fresnel=pow(1.-clamp(dot(surface,normalize(sight)),0.,1.),3.);
    vec3 water=mix(vec3(.012,.205,.251),vec3(.039,.512,.48),exp(min(0.,lake)*.31));
    vec3 sky=mix(vec3(.026,.145,.12),vec3(.281,.676,.913),smoothstep(.01,.20,reflected.y+.043*tex.b));
    water=mix(water,sky,.26+.61*fresnel)+vec3(.026,.067,.078)*ripple;
    water+=vec3(1.,.94,.76)*pow(max(0.,dot(sun,reflected)),114.)*1.67;
    color=mix(color,vec3(.31,.303,.126),1.-smoothstep(0.,.39,lake));
    color=mix(color,water,1.-smoothstep(-aa,aa,lake));
   }
   // White boundary paint, a real-sized dark cup with a porcelain edge.
   color*=.62+.38*smoothstep(-1.,1.,vCut.y);
   color=mix(color,vec3(.96,.96,.8),.9*(1.-smoothstep(.065,.065+aa,abs(vCut.y)))*min(1.,.2/aa));
   float r=distance(p,cup);
   color=mix(color,vec3(.91,.88,.71),1.-smoothstep(.054,.06,r));
   color=mix(color,vec3(.008,.016,.009),1.-smoothstep(.048,.054,r));
   gl_FragColor=vec4(mix(color,haze,1.-exp(-density*density*range*range)),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`;

export function makeLandscape(T,scene,hole){
 const world=new T.Group();
 scene.add(world);
 let seed=7801+hole.number;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const {pin,box,green,trees,bounds:b,water,bunkers}=hole, tau=Math.PI*2;
 const clamp=x=>Math.max(0,Math.min(1,x));
 const smooth=x=>clamp(x)**2*(3-2*clamp(x));
 const noise=new Uint8Array(256*256*4);
 for(let i=0;i<noise.length;i++)noise[i]=rand()*256;
 const grain=new T.DataTexture(noise,256,256);
 grain.generateMipmaps=true;grain.wrapS=grain.wrapT=T.RepeatWrapping;
 grain.minFilter=T.LinearMipmapLinearFilter;grain.magFilter=T.LinearFilter;grain.needsUpdate=true;
 const ellipse=e=>e?new T.Vector4(e.x,e.z,e.rx,e.rz):new T.Vector4(5000,5000,1,1);
 const arr=(list,n)=>Array.from({length:n},(_,i)=>ellipse(list[i]));
 const mat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{
  green:{value:ellipse(green)},teeBox:{value:ellipse(box)},cup:{value:new T.Vector2(pin.x,pin.z)},
  bunkers:{value:arr(bunkers,6)},lakes:{value:arr(water,3)},grain:{value:grain},
  pinUp:{value:1},haze:{value:scene.fog?.color||new T.Color(0xbde3f7)},density:{value:scene.fog?.density??.00165}
 }});

 function edge(x,z,d){
  return Math.min(hole.border-d,x-b.minX,b.maxX-x,z-b.minZ,b.maxZ-z);
 }
 function ground(x,z,s){
  const y=height(hole,x,z);
  if(s>=-2)return y;
  const hill=(Math.sin(x*.037-z*.016)+Math.cos(z*.051+x*.032))*.48;
  return y+smooth((-s-2)/115)*(12+10*hill+4*Math.sin(x*.12)*Math.sin(z*.068))-42*smooth((-s-175)/170);
 }
 // Place soft tree shadows in course space once, in the direction opposite
 // the sun. Spatial buckets keep the cost independent of the total tree count.
 const shade=new Map();
 const cell=(x,z)=>Math.floor(x/16)*1000+Math.floor(z/16);
 for(const t of trees){
  const ax=t.h*.48,az=t.h*.36;
  const shape={x:t.x,z:t.z,ax,az,r2:t.r*t.r,len:ax*ax+az*az};
  for(let x=t.x-8;x<t.x+ax+24;x+=16)for(let z=t.z-8;z<t.z+az+24;z+=16){
   const key=cell(x,z);if(!shade.has(key))shade.set(key,[]);
   shade.get(key).push(shape);
  }
 }
 function shadow(x,z){
  const nearby=shade.get(cell(x,z));if(!nearby)return 0;
  let v=0;
  for(const a of nearby){
   const u=x-a.x,w=z-a.z,k=clamp((u*a.ax+w*a.az)/a.len);
   const d=(u-a.ax*k)**2+(w-a.az*k)**2;
   v=Math.max(v,.7*(1-smooth((u*u+w*w)/a.r2)),(1-smooth((d/a.r2-.31)*.72))*(.21+.79*k));
  }
  return v;
 }
 // Finer samples around cups, slopes and hazards. Elsewhere sample
 // every three metres and coarsen gradually beyond the playable area.
 const zones=[green,box,...bunkers];
 function axis(min,max,name){
  const v=[];
  for(let x=min-425;x<=max+425;){
   v.push(x);
   const d=Math.max(min-x,x-max);
   const close=e=>Math.abs(x-e[name])<e['r'+name]*1.4+3;
   x+=d>100?30:d>20?9:close(green)?.85:zones.some(close)?1.35:3.1;
  }
  return v;
 }
 const xs=axis(b.minX,b.maxX,'x'),zs=axis(b.minZ,b.maxZ,'z');
 const n=xs.length,m=zs.length;
 const mesh=new T.BufferGeometry(),positions=new Float32Array(3*m*n),cuts=new Float32Array(3*m*n);
 const cells=new (n*m<65536?Uint16Array:Uint32Array)(6*(m-1)*(n-1));
 for(let j=0,k=0;j<m;j++)for(let i=0;i<n;i++){
  const a=j*n+i,x=xs[i],z=zs[j],d=nearest(hole,x,z),s=edge(x,z,d);
  positions[3*a]=x;positions[3*a+1]=ground(x,z,s);positions[3*a+2]=z;
  cuts[3*a]=Math.max(d-width(hole,x,z),z+24);
  cuts[3*a+1]=s;cuts[3*a+2]=shadow(x,z);
  if(i<n-1&&j<m-1){
   cells[k++]=a;cells[k++]=a+n;cells[k++]=a+1;
   cells[k++]=a+1;cells[k++]=a+n;cells[k++]=a+n+1;
  }
 }
 mesh.setAttribute('position',new T.BufferAttribute(positions,3));
 mesh.setAttribute('cut',new T.BufferAttribute(cuts,3));mesh.setIndex(new T.BufferAttribute(cells,1));mesh.computeVertexNormals();
 const surface=new T.Mesh(mesh,mat);world.add(surface);

 const lit=new T.MeshLambertMaterial();
 const trunks=[],pine=[],groves=[],rocks=[],bushes=[],markers=[];
 const obj=new T.Object3D();
 function place(rows,x,y,z,w,h,d,color,yaw=0){
  obj.position.set(x,y,z);obj.rotation.set(0,yaw,0);obj.scale.set(w,h,d);obj.updateMatrix();
  rows.push([obj.matrix.clone(),new T.Color(color)]);
 }
 function batch(rows,geometry,material=lit){
  const tree=new T.InstancedMesh(geometry,material,rows.length);
  rows.forEach(([m,c],i)=>{tree.setMatrixAt(i,m);tree.setColorAt(i,c);});
  world.add(tree);
 }
 function choose(options){return options[Math.floor(rand()*options.length)];}
 // Sculpt a pine from irregular whorls. Drooping branch tips and lighter
 // new growth give a broken silhouette without transparent foliage cards.
 function whorls(blades,tiers){
  const xyz=[],rgb=[],idx=[];
  for(let j=0;j<tiers;j++){
   const k=j/tiers,w=Math.sqrt(1-k*k)*(.98-.4*k);
   const phi=tau*rand(),base=k*.9,tip=j===tiers-1?1:base+.49*(1-k*.42);
   const verts=xyz.length/3;
   xyz.push(0,tip,0,0,base+.04,0);rgb.push(1,1.05,.96,.29,.48,.48);
   for(let i=0;i<blades;i++){
    const a=phi+tau*i/blades;
    const r=w*(.78+.22*rand())*(i%2?.52:1);
    xyz.push(Math.cos(a)*r,base+rand()*.085-(i%2?0:.056),Math.sin(a)*r);
    const sunlight=rand()*.18+k*.36;
    rgb.push(.71+sunlight,.79+sunlight,.7+sunlight*.73);
    const p=verts+2+i,q=verts+2+(i+1)%blades;
    idx.push(verts,q,p,verts+1,p,q);
   }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.setIndex(idx);geo.computeVertexNormals();
  return geo;
 }
 for(const {x,z,r,h} of trees){
  const y=height(hole,x,z);
  place(trunks,x,y+h*.35-.2,z,h*.018,h*.73+.4,h*.018,choose([0x805331,0x71442a,0x654422]));
  place(pine,x,y+h*.44,z,r,h*.56,r,choose([0x3e722a,0x285e36,0x568534,0x40773f,0x2d683a]),rand()*tau);
 }
 // Far pines only grow outside the actual course. Gaps open towards the
 // mountains beyond the green and show the shape of the surrounding hills.
 // The far hills have a coarser triangle grid. Anchor each tree to the
 // same triangle the viewer sees, even where an outcrop crosses a ridge.
 function meshHeight(x,z){
  const i=xs.findIndex(u=>u>x)-1,j=zs.findIndex(u=>u>z)-1;
  const u=(x-xs[i])/(xs[i+1]-xs[i]),v=(z-zs[j])/(zs[j+1]-zs[j]);
  const y=(a,d)=>positions[((j+d)*n+i+a)*3+1];
  return u+v<=1?y(0,0)*(1-u-v)+y(1,0)*u+y(0,1)*v:
   y(1,1)*(u+v-1)+y(1,0)*(1-v)+y(0,1)*(1-u);
 }
 for(let i=0;i<96;i++){
  const x=b.minX-148+rand()*(b.maxX-b.minX+296);
  const z=b.minZ-153+rand()*(b.maxZ-b.minZ+306);
  for(let j=0;j<6;j++){
   const a=x+rand()*35,d=z+rand()*32,s=edge(a,d,nearest(hole,a,d));
   if(s>-8||s<-192)continue;
   const h=7+rand()*14,r=h*(.17+.12*rand()),y=meshHeight(a,d);
   place(trunks,a,y+.24*h-.9,d,.019*h,.65*h,.019*h,0x514730);
   place(groves,a,y+.168*h,d,r,.83*h,r,choose([0x2a5c43,0x3c7747,0x275547,0x346d38]),rand()*tau);
  }
 }
 // Shore boulders are deliberately low and outside the waterline.
 for(const e of water)for(let i=0;i<18;i++){
  const a=rand()*tau;
  for(let j=0;j<4;j++){
   const t=a+rand()*.12,r=1.008+.038*rand(),s=.13+rand()*.41;
   const x=e.x+Math.cos(t)*e.rx*r,z=e.z+Math.sin(t)*e.rz*r;
   if(nearest(hole,x,z)<width(hole,x,z)+3)continue;
   place(rocks,x,height(hole,x,z)-.06,z,s,s*.49,s*.85,choose([0xb0a38e,0x867b65,0xe6d5aa]),rand()*tau);
  }
 }
 for(const t of trees){
  if(rand()<.49)continue;
  for(let i=0;i<5;i++){
   const x=t.x+(rand()-.5)*5,z=t.z+(rand()-.5)*5;
   const r=.39+rand()*.68;
   place(bushes,x,height(hole,x,z)-.08,z,r,r*.75,r*.8,choose([0x638d37,0x86a947,0x31743d,0x9cae32]),rand()*tau);
  }
 }
 for(const x of [-2.4,2.4])place(markers,x,hole.tee.y+.088,0,.24,.18,.21,0x9b5630);
 batch(trunks,new T.CylinderGeometry(.69,1,1,7));
 const foliage=new T.MeshLambertMaterial({vertexColors:true,flatShading:true});
 batch(pine,whorls(18,5),foliage);
 batch(groves,whorls(8,3),foliage);
 batch([...rocks,...bushes],new T.IcosahedronGeometry(1,0));
 batch(markers,new T.BoxGeometry());

 const flag=new T.Group();
 surface.onBeforeRender=()=>{mat.uniforms.pinUp.value=flag.visible?1:0;};
 flag.position.set(pin.x,pin.y,pin.z);world.add(flag);
 function addFlag(shape,color,y){
  const mesh=new T.Mesh(shape,new T.MeshBasicMaterial({color,side:T.DoubleSide}));
  mesh.position.y=y;flag.add(mesh);
 }
 for(let i=0;i<5;i++)addFlag(new T.CylinderGeometry(.018,.018,.5,8),i%2?0x263e39:0xfffef3,.25+.5*i);
 const cloth=new T.PlaneGeometry(.66,.44,12,3);
 const attr=cloth.attributes.position;
 for(let i=0;i<attr.count;i++){
  const x=attr.getX(i)+.33;
  attr.setXYZ(i,x,attr.getY(i)-x*.11,.07*Math.sin(x*11));
 }
 addFlag(cloth,0xf33927,2.26);
 addFlag(new T.SphereGeometry(.039,10,6),0xeeeece,2.5);
 flag.rotation.y=Math.atan2(-hole.wind.z,hole.wind.x);
 function dispose(){
  scene.remove(world);
  const materials=new Set();
  world.traverse(o=>{
   if(!o.isMesh)return;
   if(o.isInstancedMesh)o.dispose();
   o.geometry.dispose();materials.add(o.material);
  });
  for(const material of materials)material.dispose();
  grain.dispose();
 }
 return {flag,dispose};
}
