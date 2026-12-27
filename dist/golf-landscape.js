import {height,nearest,width} from './golf-course.js';
import {plantTrees} from './golf-trees.js';

// World-space cuts follow the simulation's ellipses. Keeping the surface in
// one shader avoids z-fighting between the grass, fringe, sand and water.
const vertex=`
 varying vec3 vPoint;
 varying float vDepth;
 varying vec3 vSlope;
 varying vec3 vCut;
 attribute vec3 cut;
 void main(){
   vPoint=position;
   vSlope=normal;
   vCut=cut;
   vec4 mv=modelViewMatrix*vec4(position,1.);
   vDepth=-mv.z;
   gl_Position=projectionMatrix*mv;
 }`;
const fragment=`
 varying vec3 vPoint;
 varying float vDepth;
 varying vec3 vSlope;
 varying vec3 vCut;
 uniform vec4 bunkers[6], lakes[3], green, teeBox;
 uniform vec2 cup;
 uniform sampler2D grain, shadeAtlas, skyMap;
 uniform vec4 shadeRect;
 uniform vec3 haze;
 uniform float density, pinUp, skyReady;
 const vec3 sun=vec3(-.51215,.76822,-.38411);
 const vec3 skylight=vec3(.195,.295,.421);
 const vec3 sunlight=vec3(1.11,.963,.622);
 float edge(vec4 e,vec2 p){return (length((p-e.xy)/e.zw)-1.)*min(e.z,e.w);}
 float stripes(float x){
   float w=max(.13,fwidth(x));
   return (smoothstep(-w,w,sin(x))-.5)*(1.-smoothstep(.85,3.8,w));
 }
 // The equirectangular sky is on an inward-facing sphere rotated 1.48 radians.
 vec3 mountain(vec3 d){
   vec3 tint=mix(vec3(.033,.098,.08),vec3(.45,.745,.94),smoothstep(.015,.25,d.y));
   if(skyReady>.5){
     float u=fract(.5+(atan(d.z,d.x)+1.48)*.15915494);
     float v=min(.9,.5+asin(clamp(d.y,-1.,1.))*.47746483);
     tint=mix(tint,textureLod(skyMap,vec2(u,v),2.6).rgb,.8);
   }
   return tint;
 }
 void main(){
   vec2 p=vPoint.xz;
   vec3 sight=cameraPosition-vPoint;
   float range=length(sight);
   vec3 eye=sight/max(.001,range);
   float footprint=fwidth(p.x)+fwidth(p.y);
   float aa=clamp(.65*footprint,.006,.42);
   // Independent noise octaves keep the blades, dry flecks, colour patches
   // and high cloud shadows at different scales on the course.
   vec4 valley=texture2D(grain,p*.000078)-.5;
   vec2 middle=texture2D(grain,p*.000419).rg-.5;
   vec2 clump=texture2D(grain,p*.0029).rg-.5;
   vec2 tuft=texture2D(grain,p*vec2(.035,.052)).rg-.5;
   vec4 blade=texture2D(grain,p*vec2(.235,.55))-.5;
   vec4 fine=texture2D(grain,mat2(.697,.29,-.29,.697)*p)-.5;
   float humidity=clamp(.54+.34*middle.y+.22*valley.x+.18*clump.x,.22,.85);
   float canopy=texture2D(shadeAtlas,(p-shadeRect.xy)*shadeRect.zw).r;
   float clouds=smoothstep(.02,.46,valley.g+.19*middle.x);
   float hazeLevel=1.-exp(-density*density*vDepth*vDepth);
   float dGreen=edge(green,p),dTee=edge(teeBox,p);
   float sand=1e4,lake=1e4;
   for(int i=0;i<6;i++)sand=min(sand,edge(bunkers[i],p));
   for(int i=0;i<3;i++)lake=min(lake,edge(lakes[i],p));
   float jagged=.13*tuft.x+.26*clump.y+.069*blade.z;
   float turf=min(vCut.x,dTee);
   float apron=min(dTee,dGreen);
   float onGreen=1.-smoothstep(-aa,aa,apron);
   float mown=1.-smoothstep(-aa,aa,turf-.23*jagged);
   float rough=1.-max(mown,onGreen);
   // Subtly curved mower lanes, with a second diagonal pass on the fairway.
   float line1=stripes(dot(p,vec2(.46,.29))+.7*sin(p.y*.062));
   float line2=stripes(dot(p,vec2(-.29,.46)));
   float trim=stripes(dot(p,vec2(.93,.65)))+.76*stripes(dot(p,vec2(-.65,.93)));
   float grainHeight=(.46*blade.b+.28*blade.a+.32*blade.g+.42*fine.r+.32*fine.a+.16*tuft.y);
   float grassBreakup=.16*clump.x+.13*clump.y+.16*middle.x+.24*valley.y;
   float seed=grainHeight*(1.19-.5*onGreen)+grassBreakup*(.76-.35*onGreen)+.14*tuft.x;
   vec3 grass=mix(vec3(.19,.254,.026),vec3(.022,.137,.037),humidity);
   grass=mix(grass,vec3(.16,.308,.038),1.-smoothstep(1.9,2.4,turf+jagged));
   vec3 shortGrass=mix(vec3(.26,.391,.046),vec3(.116,.294,.039),humidity);
   shortGrass*=1.+line1*.14+line2*.089;
   grass=mix(grass,shortGrass,mown);
   grass=mix(grass,vec3(.102,.25,.036),1.-smoothstep(.95-aa,.98+aa,apron));
   vec3 greenHue=mix(vec3(.171,.339,.062),vec3(.259,.443,.068),step(dGreen,dTee));
   grass=mix(grass,greenHue*(1.+trim*.087),onGreen);
   float woodland=smoothstep(.0,.10,vCut.z);
   vec3 moss=mix(vec3(.047,.075,.017),vec3(.016,.052,.025),humidity);
   float gaps=smoothstep(.12,.48,middle.r+.34*clump.r+.45*valley.g);
   grass=mix(grass,mix(moss,vec3(.089,.173,.027),gaps),woodland);
   grass*=max(.34,1.+seed);
   // Fine leaf relief, grazing-angle sheen and broken light under pines.
   vec3 n=normalize(vSlope);
   vec3 relief=normalize(n+vec3(blade.b+tuft.r*.4,0.,fine.g+blade.g*.47)*(.37+.44*rough-.16*onGreen));
   float gloss=pow(1.-clamp(dot(relief,eye),0.,1.),4.);
   float back=pow(max(0.,dot(-eye,sun)),3.);
   float shadow=clamp(canopy*(1.04+tuft.x*.54+clump.x*.51+grainHeight*.36),0.,1.);
   shadow=max(shadow,.22*clouds);
   vec2 teeShade=p-vec2(sign(p.x)*2.4,0.);
   float footprintShade=length((teeShade-vec2(.062,.052))*vec2(.89,1.));
   shadow=max(shadow,.95*(1.-smoothstep(.078,.19,footprintShade)));
   vec2 shaft=p-cup;
   float stick=clamp(dot(shaft,vec2(.8,.6)),0.,2.08);
   shadow=max(shadow,.78*pinUp*(1.-smoothstep(0.,.04+min(aa,.04),length(shaft-stick*vec2(.8,.6)))));
   float direct=clamp(dot(relief,sun),0.,1.)*(1.-shadow);
   vec3 diffuse=skylight*max(.63,n.y)+sunlight*direct;
   // Steep, sandy faces get a darker cut lip and a warm, raked floor.
   float lip=sand+.57*jagged*smoothstep(.0,.21,abs(sand));
   float curl=clamp(.5-lip,.0,1.)*smoothstep(-1.3,-.05,lip);
   vec3 color=grass*diffuse*(1.-curl*.54);
   color+=vec3(.066,.081,.013)*(gloss+.49*back)*direct*(.58+rough);
   color+=vec3(.166,.158,.061)*smoothstep(.05,.36,grainHeight)*(.26+rough*.52)*direct;
   float teeth=.064*stripes(p.x*62.+p.y*41.+sand*.51);
   float damp=1.-smoothstep(.0,1.3,-lip);
   vec3 sandHue=mix(vec3(.879,.661,.405),vec3(.499,.32,.153),damp);
   vec3 beach=sandHue*(skylight+sunlight*max(.08,dot(n,sun))*(1.-shadow));
   beach*=max(.27,1.+teeth+blade.r*.16+fine.r*.14+clump.y*.12+middle.x*.079-.46*curl);
   color=mix(color,beach,1.-smoothstep(-aa,aa,lip));
   // Ripple references stay fixed in world space. A Fresnel reflection of
   // the mountain panorama sits over tinted depths and submerged gravel.
   if(lake<.91){
    vec2 wave=textureLod(grain,p*vec2(.0031,.015),clamp(log2(1.+footprint*4.),0.,6.)).rg-.5;
    vec2 shift=vec2(dot(p,vec2(.72,.37)),dot(p,vec2(-.37,.72)));
    float swell=.37*sin(shift.x*1.5+shift.y*2.7)+.4*sin(shift.y*4.3-shift.x*1.23)+.14*sin(shift.y*7.9+1.35);
    wave.y+=swell*.35;
    float waveAmp=1.-smoothstep(.052,.95,aa);
    float ripple=waveAmp*sin(p.y*13.+p.x*1.35+wave.x*2.7+clump.g*2.+swell*4.)*cos(p.x*3.1+wave.y);
    vec3 surface=normalize(vec3(.069*wave.x+.027*clump.x+.035*swell,1.,.135*wave.y+.054*ripple));
    vec3 reflected=reflect(-eye,surface);
    float fresnel=pow(1.-clamp(dot(surface,eye),0.,1.),3.);
    vec3 water=mix(vec3(.004,.12,.17),vec3(.036,.373,.367),exp(min(0.,lake)*.24));
    vec3 reflection=mountain(reflected);
    reflection=mix(vec3(.021,.068,.036),reflection,smoothstep(.018,.19,reflected.y+.073*clump.r));
    water=mix(water,reflection,.14+.72*fresnel)+vec3(.014,.047,.052)*ripple;
    water+=vec3(1.,.9,.63)*pow(max(0.,dot(sun,reflected)),244.)*2.8;
    water+=vec3(.15,.2,.17)*smoothstep(.41,.6,wave.x+ripple*.28)*waveAmp;
    float shore=lake+(jagged+middle.x*.28)*smoothstep(.0,.45,abs(lake));
    vec3 grit=vec3(.251,.186,.101)*(1.+tuft.x+.76*blade.r+.42*clump.g)*diffuse;
    color=mix(color,grit,1.-smoothstep(.28,.6,shore));
    water=mix(water,grit*.65,.6*smoothstep(-1.3,0.,shore));
    color=mix(color,water,1.-smoothstep(-aa,aa,shore));
   }
   // White boundary paint, a real-sized dark cup with a porcelain edge.
   color*=.81+.19*smoothstep(-1.,1.,vCut.y);
   color=mix(color,vec3(.95,.94,.78)*diffuse,.82*(1.-smoothstep(.065,.065+aa,abs(vCut.y)))*min(1.,.2/aa));
   float r=distance(p,cup);
   color=mix(color,vec3(.91,.88,.71),1.-smoothstep(.054,.06,r));
   color=mix(color,vec3(.008,.016,.009),1.-smoothstep(.048,.054,r));
   gl_FragColor=vec4(color,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   gl_FragColor.rgb=mix(gl_FragColor.rgb,haze,hazeLevel);
 }`;

// Return the cell on a non-uniform Float32 axis. Positions on the last
// sample still belong to the last cell, including the corner of the mesh.
function cell(axis,x){
 let lo=0,hi=axis.length-1;
 while(hi-lo>1){
  const mid=(lo+hi)>>1;
  if(x>=axis[mid])lo=mid;else hi=mid;
 }
 return lo;
}

function texture(T,data,w,h,format){
 const t=new T.DataTexture(data,w,h,format);
 t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;
 t.magFilter=T.LinearFilter;t.needsUpdate=true;
 return t;
}

// A seamless relief texture. R and G store independent bands of grain for
// grass, stone, sand and ripples. B and A are cut blades and their highlights.
function bladeMap(T,rand){
 const size=256,data=new Uint8Array(size*size*4);
 for(let i=0;i<data.length;i+=4){
  data[i]=rand()*256;data[i+1]=rand()*256;
  data[i+2]=rand()*115;data[i+3]=32+rand()*120;
 }
 for(let i=0;i<19000;i++){
  const x=rand()*size,y=rand()*size,l=2+rand()*9,dx=rand()-.39,light=58+rand()*156;
  for(let j=0;j<l;j++){
   const k=4*((Math.floor(x+dx*j*(1+j/l*.3))&255)+(Math.floor(y-j)&255)*size);
   data[k+2]=Math.min(255,light*(.59+.58*j/l));
   data[k+3]=45+175*j/l;
  }
 }
 const t=texture(T,data,size,size,T.RGBAFormat);
 t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;
 return t;
}

// Project the crowns and shafts onto the slopes once per hole. A monochrome
// mipmapped atlas gives much finer canopy detail than terrain vertex colours.
function shadowMap(T,hole,rand,terrainHeight){
 const b=hole.bounds,res=4;
 const w=Math.ceil((b.maxX-b.minX+42)*res),h=Math.ceil((b.maxZ-b.minZ+42)*res);
 const x0=b.minX-21,z0=b.minZ-21,bytes=new Uint8Array(w*h);
 function dab(x,z,r,dark){
  const u=(x-x0)*res-.5,v=(z-z0)*res-.5,s=Math.max(r*res,1);
  const x1=Math.max(0,Math.floor(u-s)),x2=Math.min(w-1,Math.ceil(u+s));
  const z1=Math.max(0,Math.floor(v-s)),z2=Math.min(h-1,Math.ceil(v+s));
  for(let j=z1;j<=z2;j++)for(let i=x1;i<=x2;i++){
   const d=((i-u)**2+(j-v)**2)/(s*s);
   if(d<1)bytes[j*w+i]=Math.max(bytes[j*w+i],dark*Math.min(1,(1-d)*2));
  }
 }
 for(const t of hole.trees){
  const {x,z,r,h}=t,base=terrainHeight(x,z);
  const rise=h+base-terrainHeight(x+h*.667,z+h*.5);
  const dx=rise*.667,dz=rise*.5;
  dab(x,z,r*1.52,150);
  for(let i=0;i<30;i++)dab(x+i*dx/45,z+i*dz/45,h*.024,190);
  for(let i=0;i<96;i++){
   const f=.44+rand()*.55,a=i*2.39996;
   const width=r*(1.24-f)*1.15;
   const spread=width*Math.sqrt(rand());
   dab(x+dx*f+Math.cos(a)*spread,z+dz*f+Math.sin(a)*spread,.24+width*(.23+rand()*.37),143+rand()*108);
  }
 }
 return {map:texture(T,bytes,w,h,T.RedFormat),rect:new T.Vector4(x0,z0,res/w,res/h),dab};
}

export function makeLandscape(T,scene,hole){
 const world=new T.Group();
 scene.add(world);
 let seed=7801+hole.number;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const {pin,box,green,bounds:b,water,bunkers}=hole, tau=Math.PI*2;
 const clamp=x=>Math.max(0,Math.min(1,x));
 const smooth=x=>clamp(x)**2*(3-2*clamp(x));
 const grain=bladeMap(T,rand);
 const ellipse=e=>e?new T.Vector4(e.x,e.z,e.rx,e.rz):new T.Vector4(5000,5000,1,1);
 const arr=(list,n)=>Array.from({length:n},(_,i)=>ellipse(list[i]));
 const mat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{
  green:{value:ellipse(green)},teeBox:{value:ellipse(box)},cup:{value:new T.Vector2(pin.x,pin.z)},
  bunkers:{value:arr(bunkers,6)},lakes:{value:arr(water,3)},grain:{value:grain},
  skyMap:{value:scene.userData.sky||grain},skyReady:{value:0},
  shadeAtlas:{value:null},shadeRect:{value:null},pinUp:{value:1},haze:{value:new T.Color()},density:{value:0}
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
 // Finer samples around cups, slopes and hazards. Elsewhere sample
 // every three metres and coarsen gradually beyond the playable area.
 const zones=[box,...bunkers];
 function axis(min,max,name){
  const v=[];
  for(let x=min-425;x<=max+425;){
   v.push(x);
   const d=Math.max(min-x,x-max);
   const close=e=>Math.abs(x-e[name])<e['r'+name]*1.4+3;
   x+=d>100?30:d>20?9:close(green)?.81:zones.some(close)?1.17:water.some(close)?2.4:3.1;
  }
  return Float32Array.from(v);
 }
 const xs=axis(b.minX,b.maxX,'x'),zs=axis(b.minZ,b.maxZ,'z');
 const n=xs.length,m=zs.length;
 const mesh=new T.BufferGeometry(),positions=new Float32Array(3*m*n),cuts=new Float32Array(3*m*n);
 const cells=new (n*m<65536?Uint16Array:Uint32Array)(6*(m-1)*(n-1));
 for(let j=0,k=0;j<m;j++)for(let i=0;i<n;i++){
  const a=j*n+i,x=xs[i],z=zs[j],d=nearest(hole,x,z),s=edge(x,z,d);
  positions[3*a]=x;positions[3*a+1]=ground(x,z,s);positions[3*a+2]=z;
  cuts[3*a]=Math.max(d-width(hole,x,z),z+24);
  cuts[3*a+1]=s;cuts[3*a+2]=smooth((-s-4)/77);
  if(i<n-1&&j<m-1){
   cells[k++]=a;cells[k++]=a+n;cells[k++]=a+1;
   cells[k++]=a+1;cells[k++]=a+n;cells[k++]=a+n+1;
  }
 }
 mesh.setAttribute('position',new T.BufferAttribute(positions,3));
 mesh.setAttribute('cut',new T.BufferAttribute(cuts,3));mesh.setIndex(new T.BufferAttribute(cells,1));mesh.computeVertexNormals();
 const surface=new T.Mesh(mesh,mat);surface.name='Pinewater terrain';world.add(surface);

 // Read the same Float32 samples and diagonal as the indexed GPU terrain.
 // This keeps the ball, contact shadow, golfer and aiming dots on the grass.
 function terrainHeight(x,z){
  const i=cell(xs,x),j=cell(zs,z),a=3*(j*n+i)+1;
  const u=clamp((x-xs[i])/(xs[i+1]-xs[i])),v=clamp((z-zs[j])/(zs[j+1]-zs[j]));
  const right=positions[a+3],lower=positions[a+3*n];
  return u+v<=1?positions[a]*(1-u-v)+right*u+lower*v:
    positions[a+3*n+3]*(u+v-1)+right*(1-v)+lower*(1-u);
 }
 const shade=shadowMap(T,hole,rand,terrainHeight);
 mat.uniforms.shadeAtlas.value=shade.map;
 mat.uniforms.shadeRect.value=shade.rect;
 plantTrees(T,world,hole,terrainHeight);

 const rocks=[],markers=[];
 const obj=new T.Object3D();
 function place(rows,x,y,z,w,h,d,color,yaw=0){
  obj.position.set(x,y,z);obj.rotation.set(0,yaw,0);obj.scale.set(w,h,d);obj.updateMatrix();
  rows.push([obj.matrix.clone(),new T.Color(color)]);
 }
 function batch(rows,geometry,material){
  const instances=new T.InstancedMesh(geometry,material,rows.length);
  rows.forEach(([m,c],i)=>{instances.setMatrixAt(i,m);instances.setColorAt(i,c);});
  world.add(instances);
 }
 function choose(options){return options[Math.floor(rand()*options.length)];}
 // A single irregular, weathered stone mesh. The warmer flecks sit on
 // sun-facing surfaces and the underside is darkened at the waterline.
 function stones(){
  const geo=new T.IcosahedronGeometry(1,1),points=geo.attributes.position;
  const colors=[],v=new T.Vector3(),normal=geo.attributes.normal;
  for(let i=0;i<points.count;i++){
   const {x,y,z}=v.fromBufferAttribute(points,i);
   const vein=Math.sin(5.3*x+3*y)*Math.sin(4*z-3*y);
   const s=.97+.16*vein+.08*Math.sin(9*z+6*x);
   points.setXYZ(i,s*x+.14*y,s*y*.86+.13*x,s*z);
   const shade=.41+.55*smooth(y+.56)+.1*vein;
   colors.push(shade,shade*(1.-vein*.06),shade*(1.-vein*.11));
   normal.setXYZ(i,x-.13*y,y*1.12,z);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return geo;
 }

 // Short meadow clumps taper into the longer grass beside the tee and
 // along the water. Geometry is static, with one draw for all the blades.
 const tips=[],leafTint=[];
 function tuft(x,z,rise,radius,n){
  const y=terrainHeight(x,z)-Math.min(.014,rise*.23);
  const spring=.71+.49*rand();
  for(let k=0;k<n;k++){
   const a=rand()*tau,l=rise*(.42+.65*rand()),w=l*(.029+.028*rand());
   const dx=Math.cos(a),dz=Math.sin(a),s=radius*rand(),cx=x+s*dx,cz=z+s*dz;
   tips.push(cx-w*dz,y,cz+w*dx,cx+w*dz,y,cz-w*dx,cx+l*(dx*.38+.17),y+l,cz+l*dz*.4);
   const c=spring*(.67+.55*rand());
   leafTint.push(.036,.073,.014,.078,.115,.014,.384*c,.456*c,.055*c);
  }
 }
 for(const e of water)for(let i=0;i<33;i++){
  const a=rand()*tau;
  for(let j=0;j<7;j++){
   const t=a+rand()*.16,r=1.002+.025*rand(),s=.13+rand()**2*.88;
   const x=e.x+Math.cos(t)*e.rx*r,z=e.z+Math.sin(t)*e.rz*r;
   if(nearest(hole,x,z)<width(hole,x,z)+3)continue;
   place(rocks,x,terrainHeight(x,z)-.07,z,s,s*(.42+rand()*.42),s*.9,choose([0xa79983,0x897a66,0xe1d2b5,0x756d64,0xa3937b]),rand()*tau);
   shade.dab(x+s*.23,z+s*.18,s*1.52,215);
   if(j%2===0)tuft(e.x+(x-e.x)*1.02,e.z+(z-e.z)*1.02,.16+rand()*.41,.18,12);
  }
 }
 for(let j=0;j<480;j++){
  const a=rand()*tau,r=1.18+rand()*.61;
  tuft(box.x+Math.cos(a)*box.rx*r,box.z+Math.sin(a)*box.rz*r,.047+rand()*.099,.074,7);
 }
 for(let j=0;j<640;j++){
  const x=(rand()-.5)*7,z=1+rand()*3.92;
  tuft(x,z,.013+rand()*.017,.04,4);
 }
 if(tips.length){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(tips,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(leafTint,3));
  world.add(new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})));
 }
 if(rocks.length)batch(rocks,stones(),new T.MeshLambertMaterial({vertexColors:true}));

 // Domed, lacquered tee markers with a painted equatorial stripe.
 const shape=new T.SphereGeometry(1,24,16),markerColors=[];
 for(let i=0;i<shape.attributes.position.count;i++){
  const y=shape.attributes.position.getY(i);
  if(y>.05&&y<.39)markerColors.push(.96,.905,.79);
  else markerColors.push(.48,.044,.017);
 }
 shape.setAttribute('color',new T.Float32BufferAttribute(markerColors,3));
 for(const x of [-2.4,2.4])place(markers,x,terrainHeight(x,0)+.062,0,.137,.103,.137,0xffffff);
 batch(markers,shape,new T.MeshStandardMaterial({vertexColors:true,roughness:.27}));
 const flag=new T.Group();
 surface.onBeforeRender=renderer=>{
  // Match Three's FogExp2, including mixing in the renderer's output space.
  if(scene.fog?.isFogExp2)scene.fog.color.getRGB(mat.uniforms.haze.value,renderer?.outputColorSpace||T.SRGBColorSpace);
  mat.uniforms.density.value=scene.fog?.density??0;
  mat.uniforms.skyReady.value=scene.userData.sky?.image?.width?1:0;
  mat.uniforms.pinUp.value=flag.visible?1:0;
 };
 flag.position.set(pin.x,terrainHeight(pin.x,pin.z),pin.z);world.add(flag);
 function addFlag(shape,color,y){
  const mesh=new T.Mesh(shape,new T.MeshBasicMaterial({color,side:T.DoubleSide}));
  mesh.position.y=y;flag.add(mesh);
 }
 for(let i=0;i<5;i++)addFlag(new T.CylinderGeometry(.018,.018,.5,8),i%2?0x263e39:0xfffef3,.25+.5*i);
 const cloth=new T.PlaneGeometry(.66,.44,12,3);
 const attr=cloth.attributes.position;
 for(let i=0;i<attr.count;i++){
  const x=attr.getX(i)+.33,y=attr.getY(i);
  attr.setXYZ(i,x,y-x*.11+.022*x*Math.sin(18*x),.07*Math.sin(x*(11+2*y)));
 }
 const red=[];
 for(let i=0;i<attr.count;i++){
  const fold=.77+.23*Math.cos(attr.getX(i)*13);
  red.push(fold,.035*fold,.017*fold);
 }
 cloth.setAttribute('color',new T.Float32BufferAttribute(red,3));
 const pennant=new T.Mesh(cloth,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
 pennant.position.y=2.26;flag.add(pennant);
 addFlag(new T.SphereGeometry(.039,10,6),0xeeeece,2.5);
 flag.rotation.y=Math.atan2(-hole.wind.z,hole.wind.x);
 function dispose(){
  scene.remove(world);
  const materials=new Set(),textures=new Set([grain,shade.map]);
  world.traverse(o=>{
   if(!o.isMesh&&!o.isSprite)return;
   if(o.isInstancedMesh)o.dispose();
   if(o.isMesh)o.geometry.dispose();
   materials.add(o.material);
  });
  for(const material of materials){
   if(material.map)textures.add(material.map);
   material.dispose();
  }
  for(const map of textures)map.dispose();
 }
 return {flag,dispose,terrainHeight};
}
