// The three Kickabout friends and their fourth grid mate ride in local -Z.
import {makeActor} from './kickabout-models.js';

const colours={
 pip:    [0xf43d24,0x9e1525,0xff8f43,0x55222a,'9'],
 ted:    [0xffb316,0xcc4c09,0xffed78,0xf2a130,'10'],
 winston:[0x1782ff,0x113db1,0x55ddff,0x96bbde,'1'],
 clover: [0xa45afb,0x5326a4,0xf5a2ff,0xfff4ea,'7']
};
const sides=[-1,1];
const digits={
 '0':[[-.07,-.07],[-.061,.069],[0,.1],[.061,.069],[.07,-.07],[0,-.1],[-.07,-.07]],
 '1':[[-.06,.05],[.017,.10],[.017,-.1]],
 '7':[[-.076,.1],[.07,.1],[.02,-.012],[-.014,-.11]],
 '9':[[.05,-.037],[-.043,-.012],[-.061,.064],[0,.11],[.058,.064],[.053,-.03],[0,-.09],[-.054,-.103]]
};

export function makeBike(T,id){
 const [paint,low,high,paw,number]=colours[id]||colours.pip;
 const white=0xfffcf0,ink=0x18203b,rubber=0x202234,silver=0xdceaff,steel=0x788bab,gold=0xffb830;
 const pi=Math.PI, V=(...xyz)=>new T.Vector3(...xyz);
 const satin=new T.MeshStandardMaterial({vertexColors:true,roughness:.64});
 const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.30,metalness:.08});
 const lit=new T.MeshBasicMaterial({vertexColors:true});
 function group(parent,name,x=0,y=0,z=0){
  const obj=new T.Group();
  obj.name=name;obj.position.set(x,y,z);parent?.add(obj);
  return obj;
 }
 const root=group(null,id),frame=group(root,'Lean');
 const detail=new T.LOD();frame.add(detail);
 const close=group(null,'Racing motorcycle'),far=group(null,'Distant motorcycle');
 detail.addLevel(close,0);detail.addLevel(far,24,.1);
 far.visible=false;
 const head=group(close,'Helmet',0,1.64,-.118);
 const tail=group(close,'Tail',0,.965,.32);
 const jet=group(frame,'Exhaust',0,0,1.06);
 const wheels=[];
 // Batch the moving parts separately. Vertices and normals are transformed
 // once at construction, so updating a racer only changes joint transforms.
 function part(parent,material,build){
  const xyz=[],col=[],nor=[],indices=[];
  function add(color,g){
   const c=color===null?null:new T.Color(color),offset=xyz.length/3;
   const {position,normal,color:tint}=g.attributes;
   for(let i=0;i<position.count;i++){
    xyz.push(position.getX(i),position.getY(i),position.getZ(i));
    nor.push(normal.getX(i),normal.getY(i),normal.getZ(i));
    if(c)col.push(c.r,c.g,c.b);
    else col.push(tint.getX(i),tint.getY(i),tint.getZ(i));
   }
   for(const n of g.index.array)indices.push(offset+n);
   g.dispose();
  }
  function ball(color,x,y,z,w,h,d,pitch=0,n=Math.max(w,h,d)<.16?9:12){
   add(color,new T.SphereGeometry(1,n,Math.ceil(n*.58)).scale(w,h,d).rotateX(pitch).translate(x,y,z));
  }
  function bar(color,r,a,b,top=r,n=8){
   const p=V(...a),q=V(...b),dir=q.clone().sub(p);
   const geometry=new T.CylinderGeometry(top,r,dir.length(),n);
   geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),dir.normalize()));
   add(color,geometry.translate(...p.lerp(q,.5).toArray()));
  }
  function hose(color,r,points,n=points.length*2){
   const path=new T.CatmullRomCurve3(points.map(p=>V(...p)));
   add(color,new T.TubeGeometry(path,n,r,6));
  }
  function badge(color,y,z,scale,front=false){
   for(const [i,digit] of [...number].entries()){
    hose(color,.024*scale,digits[digit].map(([x,h])=>{
     const u=x+(i-(number.length-1)/2)*.18;
     return [(front?-u:u)*scale,y+h*scale,z+(front?-1:1)*(-h*.28-u*u)*scale];
    }));
   }
  }
  build(ball,bar,hose,add,badge);
  const g=new T.BufferGeometry();
  for(const [name,data] of [['position',xyz],['normal',nor],['color',col]]){
   g.setAttribute(name,new T.Float32BufferAttribute(data,3));
  }
  g.setIndex(indices);
  parent.add(new T.Mesh(g,material));
 }
 const wheelRadius=.392;
 for(const front of [false,true]){
  const z=front?-.78:.76,half=front ? .138 : .165;
  const wheel=group(close,front?'Front':'Rear',0,wheelRadius,z);
  wheels.push(wheel);
  part(wheel,satin,(ball,bar,hose,add)=>{
   // Round shoulders and a flat contact patch. The rim flash and chevrons
   // make the rotation visible from both the side and the chase camera.
   const profile=[[.208,-1],[.31,-1],[.368,-.79],[.392,-.51],[.392,.51],[.368,.79],[.31,1],[.208,1]];
   add(rubber,new T.LatheGeometry(profile.map(([r,t])=>new T.Vector2(r,t*half)),32).rotateZ(-pi/2));
   bar(ink,.232,[-half,0,0],[half,0,0],.232,24);
   for(const s of sides){
    const side=s*half,outer=side+s*.012;
    add(paint,new T.TorusGeometry(.237,.025,6,28).rotateY(pi/2).translate(side,0,0));
    add(high,new T.TorusGeometry(.263,.006,5,28).rotateY(pi/2).translate(side,0,0));
    for(let i=0;i<5;i++){
     const angle=i*pi*.4;
     bar(steel,.026,[outer,0,0],[outer,.207*Math.cos(angle),.207*Math.sin(angle)],.016,6);
    }
    bar(steel,.105,[side,0,0],[outer+s*.01,0,0],.105,16);
    bar(silver,.048,[outer,0,0],[outer+s*.025,0,0]);
    for(let i=0;i<16;i++){
     const angle=pi*i/8;
     const groove=new T.BoxGeometry(half*.65,.006,.031).rotateY(s*.51).translate(s*half*.24,.39,0);
     add(0x34394e,groove.rotateX(angle));
    }
   }
  });
 }
 part(close,enamel,(ball,bar,hose,add,badge)=>{
  // Tank, saddle, tail cowling, number plate and a wrap-around mudguard.
  ball(low,0,.61,-.09,.307,.28,.515);
  ball(paint,0,.79,-.239,.303,.25,.394,.17,16);
  ball(ink,0,.815,.189,.247,.113,.415,.099,16);
  ball(low,0,.836,.636,.254,.123,.408,-.133);
  ball(paint,0,.887,.679,.257,.101,.38,-.148);
  ball(paint,0,.907,-.72,.316,.237,.21,.25,16);
  ball(ink,0,1.068,-.736,.233,.137,.108,-.6,16);
  ball(0x355a8b,0,1.076,-.74,.216,.128,.107,-.6,16);
  ball(white,0,.953,-.906,.141,.129,.039,.26,18);
  badge(ink,.953,-.951,.754,true);
  for(const [col,r,thickness] of [[paint,.421,.048],[high,.45,.024]]){
   add(col,new T.TorusGeometry(r,thickness,8,24,1.94)
    .rotateZ(.65).scale(1,1,3.6).rotateY(pi/2).translate(0,wheelRadius,-.78));
  }
  ball(ink,0,.878,.992,.185,.084,.093);
  for(const s of sides){
   const x=n=>n*s;
   for(const [col,w,h,d] of [[ink,.099,.054,0],[0xffcd42,.079,.039,.013]]){
    add(col,new T.SphereGeometry(1,14,8).scale(w,h,.03).rotateZ(s*.45).rotateY(-s*.48).translate(x(.22),.918,-.875-d));
   }
   // Fork, engine block, finning and rear shock.
   bar(steel,.049,[x(.19),.39,-.78],[x(.19),.784,-.63]);
   bar(gold,.043,[x(.19),.63,-.69],[x(.19),1.028,-.553]);
   bar(ink,.06,[x(.19),.395,-.786],[x(.19),.535,-.735]);
   bar(silver,.04,[x(.181),.392,-.78],[x(.25),.392,-.78]);
   bar(ink,.072,[x(.199),.395,.77],[x(.199),.407,.035]);
   bar(silver,.037,[x(.206),.392,.76],[x(.274),.392,.76]);
   bar(gold,.042,[x(.178),.469,.545],[x(.178),.832,.383]);
   ball(ink,x(.163),.45,-.069,.128,.193,.291,.07);
   for(let i=0;i<3;i++){
    bar(steel,.017,[x(.224),.422+.047*i,-.271],[x(.224),.388+.047*i,-.126]);
   }
   bar(steel,.126,[x(.202),.45,.037],[x(.286),.45,.037],.12,16);
   bar(ink,.074,[x(.274),.45,.037],[x(.303),.45,.037]);
   ball(paint,x(.25),.649,-.283,.073,.143,.267,-.32);
   for(let row=0;row<2;row++)for(let i=0;i<4;i++){
    const flank=new T.BoxGeometry(.016,.058,.062);
    const h=row*.057-.028,l=i*.061-.091;
    add((i+row)%2?ink:white,flank.rotateX(-.38).translate(x(.323),.66+h+.38*l,-.312+l-.38*h));
   }
   // Pegs, upturned silencer and annular exhaust outlet.
   bar(ink,.036,[x(.19),.361,.16],[x(.435),.361,.16]);
   hose(steel,.048,[[x(.223),.38,-.056],[x(.275),.332,.256],[x(.301),.503,.53]]);
   bar(steel,.084,[x(.29),.5,.50],[x(.322),.726,1.035],.113,12);
   bar(ink,.089,[x(.298),.547,.62],[x(.32),.693,.97],.112,12);
   bar(silver,.106,[x(.317),.671,.92],[x(.324),.73,1.054],.112,16);
   bar(ink,.078,[x(.324),.724,1.04],[x(.326),.74,1.076],.078,16);
   // Bars and grips.
   bar(steel,.027,[0,.957,-.633],[x(.445),1.043,-.463]);
   bar(ink,.043,[x(.349),1.042,-.48],[x(.562),1.042,-.452]);
   ball(high,x(.568),1.043,-.45,.034,.052,.046);
  }
 });
 part(close,lit,(ball,bar,hose,add)=>{
  ball(0xfb2741,0,.885,1.048,.146,.046,.043);
  ball(0xffada3,0,.892,1.084,.116,.017,.009);
  for(const s of sides){
   add(0xffffdd,new T.SphereGeometry(1,12,6).scale(.062,.027,.022).rotateZ(s*.45).rotateY(-s*.48).translate(.22*s,.918,-.909));
  }
 });
 part(jet,lit,(ball,bar)=>{
  for(const s of sides){
   const x=.326*s;
   bar(0x00cfff,.074,[x,.74,0],[x,.64,.72],.001);
   bar(0x8dffff,.069,[x,.74,.065],[x,.68,.55],.001);
   bar(white,.058,[x,.74,.094],[x,.721,.41],.001);
  }
 });
 // Match the faces and distinctive striped tails already seen in Kickabout.
 const actor=makeActor(T,id==='pip'||id==='clover',id==='winston'||id==='clover');
 actor.pose({mood:'win'});
 const face=actor.root.getObjectByName('Head'),plume=actor.root.getObjectByName('Tail');
 face.removeFromParent();face.position.set(0,0,0);face.rotation.set(0,pi,0);
 face.scale.setScalar(id==='clover' ? .611 : .655);
 for(const ear of face.children.filter(child=>child.name==='Ear')){
  ear.position.y+=.1;
  ear.position.z-=.032;
 }
 // Freeze the footballer's smile and ears into one vertex-coloured part.
 face.updateMatrixWorld(true);
 part(head,satin,(_ball,_bar,_hose,add)=>{
  face.traverseVisible(m=>{
   if(m.isMesh)add(null,m.geometry.applyMatrix4(m.matrixWorld));
  });
 });
 tail.add(plume);plume.position.set(0,0,0);plume.rotation.set(0,pi,0);
 plume.scale.setScalar(.62);
 // An open-face racing shell with ear cutouts and a contrasting centre stripe.
 part(head,enamel,(ball,bar,hose,add)=>{
  function shell(col,w,h,d,theta,phi=0,arc=pi*2,start=0){
   const steps=Math.ceil(32*arc/(2*pi)),bands=Math.ceil((theta-start)*7);
   add(col,new T.SphereGeometry(1,steps,bands,phi,arc,start,theta-start).scale(w,h,d));
  }
  shell(ink,.56,.454,.463,1.403,pi,pi,1.17);
  shell(low,.555,.454,.458,1.316,pi,pi,1.154);
  shell(paint,.56,.46,.462,1.255);
  shell(ink,.539,.449,.447,2.085,.012,pi-.024,1.16);
  shell(low,.549,.456,.456,2.019,.043,pi-.086,1.16);
  shell(paint,.562,.461,.468,1.961,.065,pi-.13,1.165);
  // A solid padded lining meets the cheeks along the open sides.
  for(const s of sides)ball(ink,s*.472,-.051,.033,.084,.171,.157);
  for(const alpha of [pi/2,pi*1.5]){
   shell(white,.57,.474,.48,alpha<pi?1.962:1.254,alpha-.137,.274);
  }
  // The driver's goggles rest above the eyes on a contrast headband.
  shell(ink,.579,.48,.486,1.206,0,2*pi,1.018);
  bar(ink,.029,[-.074,.23,-.421],[.074,.23,-.421]);
  for(const s of sides){
   function lens(c,w,h,d,offset){
    add(c,new T.SphereGeometry(1,12,7).scale(w,h,d).rotateX(.49).rotateY(-s*.26).translate(s*.157,.242+.6*offset,-.388-offset));
   }
   lens(ink,.162,.111,.066,0);
   lens(low,.157,.103,.064,.013);
   lens(silver,.147,.092,.063,.026);
   lens(0x1c3856,.131,.081,.063,.037);
   lens(0x416895,.118,.069,.056,.048);
   ball(white,s*.154,.313,-.504,.045,.013,.01);
   ball(0x88eaff,s*.215,.286,-.497,.012,.015,.01);
   ball(gold,s*.501,.187,-.152,.041,.04,.042);
   ball(ink,s*.493,.013,-.051,.065,.129,.13);
   ball(paint,s*.52,.018,-.055,.055,.102,.104);
   ball(high,s*.556,.02,-.056,.027,.062,.063);
  }
 });
 part(close,satin,(ball,bar,hose,add,badge)=>{
  // Crouch forward with elbows out and both feet on the pegs.
  ball(ink,0,.956,.125,.259,.155,.209);
  ball(paint,0,1.127,.031,.284,.302,.221,-.34,16);
  ball(low,0,1.014,.12,.275,.086,.184,-.24);
  ball(white,0,1.153,.243,.143,.13,.039,-.28,16);
  badge(ink,1.146,.286,.786);
  ball(ink,0,1.304,.04,.219,.091,.178);
  ball(high,0,1.278,.059,.213,.052,.185);
  for(const s of sides){
   const x=n=>s*n;
   const hip=[x(.18),.925,.141],knee=[x(.332),.707,-.184],foot=[x(.362),.461,.127];
   bar(ink,.116,hip,knee,.103);
   ball(ink,...knee,.105,.106,.106);
   bar(ink,.098,knee,foot,.085);
   ball(paint,x(.373),.71,-.183,.086,.099,.101);
   ball(white,x(.407),.718,-.197,.053,.047,.051);
   ball(ink,x(.372),.413,.069,.108,.056,.195);
   ball(paint,x(.372),.466,.078,.102,.078,.178);
   ball(white,x(.369),.495,.118,.108,.03,.115);
   const shoulder=[x(.222),1.239,-.025],elbow=[x(.396),1.084,-.103],grip=[x(.446),1.045,-.467];
   ball(paint,...shoulder,.117,.119,.121);
   bar(paint,.117,shoulder,elbow,.093);
   ball(low,...elbow,.099,.103,.096);
   bar(paint,.096,elbow,grip,.061);
   for(let row=0;row<2;row++)for(let i=0;i<10;i++){
    // Checkerboard cuff wraps the forearm.
    const col=(row+i)%2?ink:white;
    const cuff=new T.CylinderGeometry(.097,.097,.068,1,1,true,i*pi/5,pi/5);
    add(col,cuff.rotateX(pi/2).rotateZ(.1).translate(x(.403+row*.01),1.079-.008*row,-.178-.064*row));
   }
   bar(ink,.089,[x(.436),1.053,-.31],[x(.442),1.05,-.374],.083);
   ball(paw,...grip,.095,.091,.094);
   ball(paw,x(.402),1.06,-.516,.05,.051,.056);
   hose(white,.02,[[x(.138),1.272,.155],[x(.262),1.229,.084],[x(.376),1.137,-.017]]);
  }
 });
 // Further down the road, retain the silhouette, colour and lights in
 // a single draw call. Boost flames and banking still use the near rig.
 part(far,satin,(ball,bar,hose,add)=>{
  for(const z of [-.78,.76]){
   bar(rubber,.39,[-.16,.39,z],[.16,.39,z],.39,12);
   bar(paint,.24,[-.17,.39,z],[.17,.39,z],.24,10);
   bar(steel,.12,[-.18,.39,z],[.18,.39,z],.12,8);
  }
  ball(paint,0,.716,-.178,.329,.339,.702,0,8);
  ball(paint,0,.851,.615,.26,.14,.443,0,7);
  ball(paint,0,.93,-.677,.31,.21,.229,0,7);
  ball(white,0,.955,-.881,.147,.129,.051,0,7);
  ball(0xff3a4e,0,.875,1.05,.15,.065,.03,0,6);
  for(const s of sides){
   bar(ink,.106,[s*.305,.875,-.076],[s*.37,.423,.12],.096,6);
   bar(paint,.111,[s*.169,1.201,-.028],[s*.472,1.043,-.422],.091,6);
   ball(paw,s*.448,1.041,-.441,.097,.088,.092,0,6);
   bar(steel,.055,[s*.182,.394,-.78],[s*.182,.965,-.553],.052,6);
   ball(paint,s*.366,.429,.09,.116,.08,.194,0,6);
   bar(steel,.085,[s*.276,.45,.452],[s*.324,.721,1.06],.113,6);
   bar(ink,.079,[s*.324,.72,1.039],[s*.328,.74,1.081],.079,6);
   const bunny=id==='clover',fur=id==='pip'?white:paw;
   ball(fur,s*(bunny ? .214 : .339),1.948,-.12,.122,bunny ? .318 : .2,.087,0,7);
  }
  ball(paint,0,1.126,.014,.304,.267,.23,0,8);
  ball(white,0,1.149,.243,.136,.117,.045,0,7);
  ball(paint,0,1.669,-.127,.551,.438,.486,0,10);
  ball(white,0,1.669,-.127,.14,.449,.495,0,10);
  add(ink,new T.CylinderGeometry(.546,.561,.069,12,1,true).scale(1,1,.912).translate(0,1.809,-.128));
  const fur=id==='pip'?0xd6471c:paw;
  ball(fur,0,1.571,-.414,.48,.327,.226,0,9);
  for(const s of sides)ball(ink,.166*s,1.604,-.61,.061,.068,.042,0,6);
  ball(white,0,1.483,-.656,.177,.106,.058,0,7);
  ball(ink,0,1.529,-.711,.063,.041,.036,0,6);
  if(id==='pip'||id==='winston'){
   const r=id==='pip' ? .117 : .06;
   const dark=id==='pip'?0x8c3522:0x556b92;
   bar(dark,r,[0,.96,.497],[.313,1.012,.594],r,7);
   bar(fur,r,[.304,1.01,.594],[.462,1.147,.629],r,7);
   bar(dark,r,[.461,1.145,.629],[.538,1.226,.661],r,7);
   ball(fur,.568,1.27,.677,r,r,r,0,7);
  }else ball(fur,0,.965,.411,.099,.097,.087,0,6);
 });
 // Release the unused football kit. Its geometry was never sent to the GPU.
 actor.root.traverse(m=>m.geometry?.dispose());
 let previous=0;
 function update(speed,lean,boost,time){
  const dt=Math.max(0,Math.min(.08,time-previous));
  previous=time;
  const speedRatio=Math.min(1,speed/26);
  const tilt=lean*.51;
  frame.rotation.z=-tilt;
  frame.position.y=.085*Math.abs(Math.sin(tilt));
  for(const wheel of wheels)wheel.rotation.x=(wheel.rotation.x-speed*dt/wheelRadius)%(2*pi);
  head.rotation.y=-lean*.31-(.24+.105*Math.sin(time*1.63))*(1-speedRatio);
  head.rotation.z=tilt*.45+.044*Math.sin(time*1.91)*(1-speedRatio);
  head.rotation.x=.061-.123*speedRatio-(boost ? .076 : 0);
  head.position.y=1.64+.009*Math.sin(time*(4+speedRatio*13))-(boost ? .038 : 0);
  tail.rotation.y=Math.sin(time*5.8)*.17-lean*.3;
  tail.rotation.z=lean*.14;
  jet.visible=!!boost;
  jet.scale.z=.87+.16*Math.cos(time*46);
 }
 update(0,0,false,0);
 return {root,update};
}
