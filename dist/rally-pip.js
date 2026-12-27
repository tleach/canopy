import * as T from './three.module.min.js';

// Pip faces the near end of the table (+z). All dimensions are in metres.
const V=(x,y,z)=>new T.Vector3(x,y,z);
const cream=0xffedca,red=0xde5929,russet=0x933520,seal=0x311a28;
const navy=0x18355b,mint=0x59efd1,ink=0x1a1421;
function group(parent,x=0,y=0,z=0){
 const part=new T.Group();
 part.position.set(x,y,z);
 parent.add(part);
 return part;
}

// Bake all the coloured pieces attached to a common joint into one indexed
// mesh. Only the joints move, so there's no per-frame geometry or texture work.
function sculpt(parent,material,build){
 const positions=[],normals=[],colours=[],indices=[];
 function add(g,colour){
  const {position,normal}=g.attributes,c=new T.Color(colour),offset=positions.length/3;
  for(let i=0;i<position.count;i++){
   positions.push(position.getX(i),position.getY(i),position.getZ(i));
   normals.push(normal.getX(i),normal.getY(i),normal.getZ(i));
   colours.push(c.r,c.g,c.b);
  }
  for(const i of g.index.array)indices.push(i+offset);
  g.dispose();
 }
 function oval(c,x,y,z,w,h,d,roll=0,yaw=0){
  add(new T.SphereGeometry(1,16,10).scale(w,h,d).rotateZ(roll).rotateY(yaw).translate(x,y,z),c);
 }
 function line(c,r,...points){
  const curve=new T.CatmullRomCurve3(points.map(v=>V(...v)));
  add(new T.TubeGeometry(curve,12,r,6),c);
 }
 build(oval,line,add);
 const g=new T.BufferGeometry();
 for(const [key,arr] of [['position',positions],['normal',normals],['color',colours]]){
  g.setAttribute(key,new T.Float32BufferAttribute(arr,3));
 }
 g.setIndex(indices);
 const mesh=new T.Mesh(g,material);
 parent.add(mesh);
 return mesh;
}

export function makePip(){
 const fur=new T.MeshPhongMaterial({vertexColors:true,specular:0x151119,shininess:10});
 const gloss=new T.MeshPhongMaterial({vertexColors:true,specular:0x423039,shininess:35});
 const glint=new T.MeshBasicMaterial({vertexColors:true});
 const root=new T.Group(),body=group(root),head=group(body,0,.475,0);
 root.name='Pip';head.name='Head';
 sculpt(body,fur,(oval,line,add)=>{
  oval(navy,0,.019,-.005,.186,.307,.144);
  // Short sleeves, with double cuffs and piping on the shoulders.
  for(const s of [-1,1]){
   oval(seal,s*.232,-.007,.013,.071,.101,.069,s*.36);
   oval(navy,s*.113,.189,0,.083,.068,.079,s*.58);
   const sleeve=new T.CylinderGeometry(.079,.092,.162,16).rotateZ(s*.58);
   add(sleeve.translate(s*.156,.126,0),navy);
   add(new T.CylinderGeometry(.092,.092,.025,16).rotateZ(s*.58).translate(s*.2,.06,0),mint);
   add(new T.CylinderGeometry(.091,.092,.008,16).rotateZ(s*.58).translate(s*.188,.079,0),cream);
   line(mint,.009,[s*.119,.201,.074],[s*.154,.16,.084],[s*.203,.109,.09]);
  }
  line(mint,.014,[-.097,.24,.075],[-.065,.179,.108],[0,.134,.13],[.065,.179,.108],[.097,.24,.075]);
  oval(cream,-.092,.086,.118,.028,.028,.009,0,-.42);
  oval(0xf88540,-.092,.086,.126,.019,.019,.007,0,-.42);
 });

 const tail=group(body,-.09,-.085,-.112);
 sculpt(tail,fur,(oval,line,add)=>{
  const spine=new T.CatmullRomCurve3([V(0,0,0),V(-.164,.044,-.066),V(-.236,.167,-.076),V(-.22,.303,-.056)]);
  const stripes=[russet,red,russet,red,russet,red];
  const g=new T.TubeGeometry(spine,24,.065,12);
  // Duplicate boundary rings so stripe edges stay crisp as the tail moves.
  for(let j=0;j<stripes.length;j++){
   const ribbon=new T.BufferGeometry();
   const first=j*4*13;
   for(const key of ['position','normal']){
    const a=g.attributes[key].array.slice(first*3,(first+5*13)*3);
    ribbon.setAttribute(key,new T.BufferAttribute(a,3));
   }
   ribbon.setIndex(Array.from(g.index.array.slice(j*288,(j+1)*288),k=>k-first));
   add(ribbon,stripes[j]);
  }
  g.dispose();
  oval(red,-.22,.303,-.056,.065,.065,.065);
 });

 const ears=[];
 for(const s of [-1,1]){
  const ear=group(head,s*.166,.139,-.031);
  ears.push(ear);
  sculpt(ear,fur,(oval,line,add)=>{
   // Pinch the tip of each lobe to give the ear a rounded triangle profile.
   function lobe(colour,y,z,w,h,d){
    const g=new T.SphereGeometry(1,16,10),p=g.attributes.position;
    for(let i=0;i<p.count;i++)p.setX(i,p.getX(i)*(1-.31*p.getY(i)));
    g.computeVertexNormals();
    add(g.scale(w,h,d).translate(0,y,z),colour);
   }
   lobe(cream,.061,0,.09,.118,.055);
   lobe(seal,.064,.029,.07,.094,.038);
   lobe(0xe6806e,.051,.053,.044,.059,.021);
  });
 }

 const radius=[.276,.229,.211];
 function depth(x,y){return radius[2]*Math.sqrt(Math.max(0,1-(x/radius[0])**2-(y/radius[1])**2));}
 sculpt(head,fur,(oval,line,add)=>{
  add(new T.SphereGeometry(1,36,24).scale(...radius),red);
  // Markings follow the dome so Pip can turn towards a wide shot without
  // the cheek patches floating off the face at the sides.
  function patch(colour,x,y,w,h,roll,lift){
   const ca=Math.cos(roll),sa=Math.sin(roll),p=[],indices=[];
   for(let i=0;i<=6;i++)for(let j=0;j<28;j++){
    const a=j*Math.PI/14,dx=w*Math.cos(a)*i/6,dy=h*Math.sin(a)*i/6;
    const u=x+dx*ca-dy*sa,v=y+dy*ca+dx*sa;
    p.push(u,v,depth(u,v)+lift);
    if(!i)continue;
    const k=i*28+j,next=i*28+(j+1)%28;
    indices.push(k-28,k,next,next,next-28,k-28);
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(p,3));
   g.setIndex(indices);g.computeVertexNormals();add(g,colour);
  }
  for(const s of [-1,1]){
   patch(cream,s*.177,-.069,.094,.066,s*.59,.003);
   patch(russet,s*.129,-.057,.042,.102,s*.49,.006);
   patch(cream,s*.096,.068,.041,.022,s*.26,.004);
   oval(cream,s*.035,-.092,.179,.086,.067,.049,0,s*.1);
  }
  // Three concentric spherical bands wrap the head just above the brows.
  function band(colour,lo,hi,scale){
   const a=Math.acos(hi/radius[1]),b=Math.acos(lo/radius[1]);
   const g=new T.SphereGeometry(1,36,4,0,2*Math.PI,a,b-a);
   add(g.scale(radius[0]*scale,radius[1],radius[2]*scale),colour);
  }
  band(0x148e8d,.1,.169,1.043);
  band(mint,.109,.169,1.055);
  band(cream,.119,.131,1.064);
 });
 sculpt(head,gloss,oval=>oval(ink,0,-.054,.225,.033,.021,.017));
 sculpt(head,glint,oval=>oval(0xffeddc,-.008,-.047,.242,.01,.004,.002));
 const smile=sculpt(head,fur,(oval,line)=>{
  for(const s of [-1,1])line(seal,.005,[0,-.098,.232],[s*.025,-.108,.229],[s*.05,-.094,.228]);
 });
 const frown=sculpt(head,fur,(oval,line)=>line(seal,.005,[-.032,-.11,.23],[0,-.098,.232],[.032,-.11,.23]));
 const eyes=[];
 for(const s of [-1,1]){
  const eye=group(head,s*.099,-.004,.194);
  eyes.push(eye);
  eye.rotation.y=s*.3;
  sculpt(eye,gloss,oval=>oval(ink,0,0,0,.034,.042,.017));
  sculpt(eye,glint,oval=>{
   oval(0xffffff,-.01,.014,.016,.011,.011,.005);
   oval(0xffd7b1,.012,-.013,.016,.005,.005,.002);
  });
 }
 const happy=sculpt(head,fur,(oval,line)=>{
  for(const s of [-1,1])line(ink,.009,[s*.071,-.01,.209],[s*.1,.012,.203],[s*.128,-.012,.194]);
 });

 function pose({time=0,lookX=0,lookY=0,swing=0,mood='idle'}={}){
  const won=mood==='won',lost=mood==='lost';
  const breath=Math.sin(time*3.3),bounce=won?Math.abs(Math.sin(time*6.9)):0;
  body.position.y=.006*breath+.061*bounce-(lost ? .025 : 0)-.026*swing;
  body.rotation.z=-.028*lookX-.067*swing;
  body.rotation.y=.055*lookX-.24*swing;
  tail.rotation.z=-.015+.12*Math.sin(time*3.1)+.055*bounce;
  head.rotation.set(-.19-.092*lookY+(lost ? .21 : 0)-bounce*.087,.25*lookX+.19*swing,
   .032*Math.sin(time*2.35)-.05*lookX+(lost ? .105 : 0)+.062*swing,'YXZ');
  smile.visible=!lost;frown.visible=lost;happy.visible=won;
  const blink=Math.max(.09,Math.min(1,Math.abs(time%4.6-3.47)*12));
  for(let j=0;j<2;j++){
   const s=2*j-1,eye=eyes[j];
   ears[j].rotation.z=-s*(.46+(lost ? .48 : 0)+.055*breath+.17*swing+.095*bounce);
   eye.visible=!won;
   eye.scale.y=blink*(lost ? .8 : 1);
   eye.position.x=s*.099+lookX*.008;
   eye.position.y=-.004+lookY*.008;
   eye.rotation.z=lost?s*.14:0;
  }
 }
 pose();
 return {root,pose};
}
