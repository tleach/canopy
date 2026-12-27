// The ball is at the origin on the turf. A right-handed golfer addresses it
// from -X, driving down -Z. Distances are in metres, all angles in radians.
export function makeGolfer(T){
 const V=(...xyz)=>new T.Vector3(...xyz);
 const down=V(0,-1,0);
 const teal=0x076163,dark=0x074649,sea=0x13817f,cloth=0xf5ebd6,white=0xfffefa;
 const skin=0xca8159,lip=0x894637,hair=0x372521,navy=0x173338,black=0x152729;
 const trim=0xd4b980,leather=0x694633,sole=0x233d40;
 const fabric=new T.MeshStandardMaterial({roughness:.84,vertexColors:true});
 const metal=new T.MeshStandardMaterial({roughness:.23,metalness:.27,vertexColors:true});
 const group=(parent,name,x=0,y=0,z=0)=>{
  const g=new T.Group();g.name=name;g.position.set(x,y,z);parent?.add(g);return g;
 };
 // One indexed mesh per rigid segment. Joint transforms are the only
 // changes made while playing the swing.
 function build(part,make,mat=fabric){
  const pos=[],nrm=[],col=[],idx=[];
  function add(color,g){
   const {position:p,normal:n}=g.attributes,c=new T.Color(color),off=pos.length/3;
   for(let i=0;i<p.count;i++){
    pos.push(p.getX(i),p.getY(i),p.getZ(i));
    nrm.push(n.getX(i),n.getY(i),n.getZ(i));
    col.push(c.r,c.g,c.b);
   }
   for(const i of g.index.array)idx.push(i+off);
   g.dispose();
  }
  function oval(c,x,y,z,w,h,d,roll=0,pitch=0){
   add(c,new T.SphereGeometry(1,16,12).scale(w,h,d).rotateZ(roll).rotateX(pitch).translate(x,y,z));
  }
  function box(c,x,y,z,w,h,d,roll=0,pitch=0){
   add(c,new T.BoxGeometry(w,h,d).rotateZ(roll).rotateX(pitch).translate(x,y,z));
  }
  function seam(c,r,...a){
   add(c,new T.TubeGeometry(new T.CatmullRomCurve3(a.map(p=>V(...p))),a.length*3,r,6));
  }
  // Ring list in ascending Y, each [height,width radius,depth radius].
  function shape(c,rings){
   const p=[],indices=[],n=24;
   for(const [y,x,z] of rings){
    const base=p.length/3;
    for(let i=0;i<n;i++){
     const a=i*Math.PI*2/n;
     p.push(x*Math.cos(a),y,z*Math.sin(a));
     if(base){
      const j=base+i,k=base+(i+1)%n;
      indices.push(j-n,j,k,k,k-n,j-n);
     }
    }
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(indices);g.computeVertexNormals();add(c,g);
  }
  make(oval,shape,seam,box,add);
  const g=new T.BufferGeometry();
  for(const [k,a] of [['position',pos],['normal',nrm],['color',col]])g.setAttribute(k,new T.Float32BufferAttribute(a,3));
  g.setIndex(idx);const m=new T.Mesh(g,mat);part.add(m);return m;
 }
 const root=group(null,'Golfer'),hips=group(root,'Hips'),body=group(root,'Polo'),head=group(root,'Head');
 const sides=[-1,1],legs=[],arms=[];
 build(hips,(oval,shape,seam,box)=>{
  oval(cloth,-.016,-.026,0,.138,.119,.172);
  shape(cloth,[[-.064,.135,.158],[.003,.129,.171],[.089,.108,.146],[.089,.001,.001]]);
  shape(leather,[[.043,.133,.168],[.082,.13,.166],[.082,.09,.11]]);
  box(trim,.132,.063,0,.013,.043,.062);
  for(const s of sides){
   box(0xe4d8c2,-.104,.057,s*.097,.022,.052,.022);
   seam(0xb9ac94,.003,[-.149,.004,s*.019],[-.145,.001,s*.068],[-.126,-.002,s*.119]);
  }
 });
 build(body,(oval,shape,seam,box)=>{
  oval(teal,0,.074,0,.118,.089,.147);
  shape(teal,[[.035,.112,.14],[.088,.123,.16],[.113,.131,.164],[.135,.121,.155],
   [.182,.112,.147],[.304,.142,.166],[.402,.145,.2],[.467,.121,.207],[.504,.09,.16],[.549,.061,.084],[.553,.001,.001]]);
  shape(dark,[[.09,.127,.162],[.104,.134,.167]]);
  oval(skin,.022,.555,0,.062,.105,.068);
  shape(dark,[[.5,.098,.115],[.547,.08,.095],[.564,.077,.086]]);
  shape(sea,[[.54,.088,.101],[.572,.083,.093]]);
  box(dark,.137,.425,0,.015,.087,.026,.26);
  for(const y of [.404,.433])oval(white,.148-(y-.404)*.24,y,0,.005,.006,.006);
  for(const s of sides){
   box(sea,.098,.503,s*.052,.042,.08,.053,.51,s*.4);
   seam(sea,.005,[-.082,.514,s*.047],[-.064,.499,s*.144],[-.04,.482,s*.205]);
  }
  oval(trim,.124,.391,-.105,.008,.018,.014);
 });
 build(head,(oval,shape,seam,box)=>{
  oval(skin,0,0,0,.106,.133,.097);
  oval(skin,.022,-.048,0,.091,.092,.084);
  oval(skin,.099,-.035,0,.032,.025,.019,-.48);
  oval(skin,.056,-.099,0,.057,.043,.061);
  oval(hair,-.046,.009,0,.08,.112,.099);
  oval(0x744436,.095,-.089,0,.019,.022,.053);
  seam(lip,.004,[.111,-.07,-.023],[.115,-.072,0],[.111,-.07,.023]);
  for(const s of sides){
   oval(skin,-.019,-.023,s*.092,.024,.038,.016);
   oval(lip,-.02,-.023,s*.104,.009,.019,.005);
   oval(hair,.01,.024,s*.092,.019,.038,.009);
   oval(white,.097,-.018,s*.043,.006,.007,.015);
   oval(hair,.1,-.019,s*.043,.005,.007,.007);
   seam(hair,.004,[.102,.002,s*.026],[.099,.008,s*.045],[.085,.003,s*.062]);
  }
  // Six-panel cap, rear opening, peak edge and small embroidered crest.
  oval(white,-.007,.06,0,.13,.09,.112);
  shape(white,[[.027,.134,.112],[.07,.126,.112]]);
  oval(white,.125,.043,0,.102,.011,.106,-.119);
  oval(dark,.132,.034,0,.095,.006,.1,-.119);
  oval(white,-.011,.148,0,.012,.007,.012);
  oval(hair,-.136,.045,0,.005,.022,.035);
  box(white,-.138,.033,0,.008,.012,.077);
  for(const s of sides){
   seam(0xe5e3d8,.002,[-.009,.152,0],[-.052,.128,s*.065],[-.082,.081,s*.09],[-.085,.033,s*.09]);
   oval(0xbfbeb6,-.032,.105,s*.095,.005,.005,.005);
   seam(teal,.005,[.108,.085,s*.017],[.118,.066,0],[.102,.095,0]);
  }
 });
 for(const s of sides){
  const thigh=group(root,'Thigh'),shin=group(root,'Shin'),foot=group(root,'Spikes');
  legs.push({thigh,shin,foot});
  build(thigh,(oval,shape)=>{
   shape(cloth,[[-1.035,.072,.076],[-.962,.083,.078],[-.885,.077,.081],
    [-.62,.091,.087],[-.318,.116,.097],[-.19,.114,.098],[.046,.101,.084]]);
   oval(cloth,0,-.988,0,.078,.152,.078);
  });
  build(shin,(oval,shape)=>{
   shape(cloth,[[-1.072,.078,.07],[-.949,.085,.075],[-.91,.083,.073],[-.827,.072,.065],
    [-.494,.084,.073],[-.28,.09,.078],[-.137,.077,.074],[-.024,.08,.079]]);
   shape(0xeee3ce,[[-.97,.087,.076],[-.928,.078,.072]]);
  });
  build(foot,(oval,shape,seam,box)=>{
   oval(sole,.049,-.063,0,.156,.025,.064);
   oval(white,.05,-.044,0,.156,.037,.064);
   oval(white,.07,-.028,0,.133,.042,.061);
   oval(white,-.017,-.014,0,.082,.058,.061);
   oval(teal,-.074,-.028,0,.031,.034,.057);
   box(trim,-.104,-.026,0,.008,.019,.035);
   for(const k of sides){
    seam(dark,.005,[-.042,-.011,k*.057],[.014,-.029,k*.061],[.108,-.038,k*.058]);
    for(const x of [-.046,.104,.144])oval(0x121e20,x,-.078,k*.031,.013,.012,.012);
   }
   for(const x of [.052,.071,.089])seam(0xe1e6e2,.004,[x,.005,-.032],[x,.017,0],[x,.005,.032]);
  });
  const upper=group(root,'Upper arm'),lower=group(root,'Forearm');
  arms.push({upper,lower});
  build(upper,(oval,shape)=>{
   oval(teal,0,-.036,0,.087,.247,.081);
   shape(teal,[[-.578,.076,.073],[-.339,.084,.082],[-.01,.087,.081]]);
   shape(sea,[[-.619,.077,.074],[-.57,.078,.075]]);
   shape(white,[[-.593,.079,.076],[-.585,.079,.076]]);
   oval(skin,0,-.721,0,.053,.37,.056);
   oval(skin,0,-1,0,.046,.15,.046);
  });
  build(lower,(oval,shape)=>{
   shape(skin,[[-1.03,.032,.03],[-.69,.035,.034],[-.378,.05,.045],
    [-.23,.054,.049],[-.041,.046,.046]]);
   if(s<0){
    shape(white,[[-1.04,.039,.037],[-.816,.038,.038]]);
    shape(teal,[[-.852,.039,.039],[-.808,.039,.039]]);
   }
  });
 }
 // One grip, aligned between both palms. Iron, driver and putter faces
 // each meet the near edge of a regulation ball at the strike frame.
 const club=group(root,'Club'),shaft=group(club,'Shaft'),grip=group(club,'Grip'),end=group(club,'Clubhead');
 build(shaft,(oval,shape)=>shape(0xc8d7dc,[[-1,.006,.006],[-.13,.009,.009],[0,.01,.01]]),metal);
 build(grip,(oval,shape,seam)=>{
  shape(black,[[-.127,.012,.012],[.147,.017,.017]]);
  shape(teal,[[.112,.018,.018],[.125,.018,.018]]);
  for(const s of sides){
   const c=s<0?white:skin,y=-s*.044;
   oval(c,0,y,0,.04,.05,.041);
   for(let j=0;j<4;j++)oval(c,-.026,y-.028+j*.018,0,.022,.012,.03);
   oval(c,.029,y-.024,s*.021,.017,.038,.015,-.28);
  }
 });
 const wood=build(end,(oval,shape,seam,box)=>{
  oval(navy,.038,-.014,.042,.065,.037,.054);
  box(0xb6c4ce,.038,-.013,.002,.111,.04,.008);
  seam(teal,.004,[.007,.01,.05],[.033,.013,.062],[.075,.008,.05]);
 },metal);
 const iron=build(end,(oval,shape,seam,box)=>{
  box(0xbec9cd,.038,-.018,.006,.089,.045,.018,0,.33);
  box(navy,.042,-.017,.017,.061,.025,.007,0,.33);
 },metal);
 const putter=build(end,(oval,shape,seam,box)=>{
  box(navy,.038,-.021,.013,.104,.032,.033);
  box(0xdde8e9,.038,-.021,-.003,.107,.031,.006);
  box(white,.038,-.004,.012,.006,.002,.026);
 },metal);
 // A rigid grip drives both hands. The elbows and knees solve against
 // their endpoints so neither hand leaves the club as the wrists uncock.
 function segment(part,a,b){
  const axis=b.clone().sub(a);
  part.position.copy(a);part.scale.y=axis.length();
  part.quaternion.setFromUnitVectors(down,axis.normalize());
 }
 function bend(a,b,pole,upper,lower){
  const axis=b.clone().sub(a),distance=Math.max(.001,axis.length());
  axis.normalize();pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  const along=(distance*distance+upper*upper-lower*lower)/(2*distance);
  const height=Math.sqrt(Math.max(0,upper*upper-along*along));
  return a.clone().addScaledVector(axis,Math.min(distance*.55,along)).addScaledVector(pole,height);
 }
 const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
 // Phase, inclination of shaft, hand travel (X,Y,Z), hips, shoulders,
 // spine inclination and weight transfer. A short stroke samples a smaller
 // region of the very same path. The strike point is fixed for every swing.
 const keys=[
  [0,0,0,0,0,0,0,.49,0],
  [.14,.94,-.078,.097,.402,-.175,-.39,.484,.038],
  [.265,2.49,-.246,.467,.606,-.487,-.961,.455,.079],
  [.4,4.52,-.411,.858,.532,-.636,-1.408,.429,.083],
  [.466,3.54,-.304,.643,.591,-.187,-.865,.51,.015],
  [.522,1.96,-.088,.196,.474,.211,-.157,.533,-.044],
  [.56,0,0,0,0,.48,.162,.503,-.093],
  [.6,-1.972,-.084,.198,-.501,.797,.718,.425,-.128],
  [.676,-3.39,-.27,.64,-.594,1.089,1.235,.274,-.162],
  [.83,-4.844,-.65,.941,-.388,1.37,1.768,.082,-.181],
  [1,-4.94,-.679,.889,-.32,1.386,1.884,.056,-.177]
 ];
 function at(t){
  let j=0;
  while(j<keys.length-2&&keys[j+1][0]<t)j++;
  const b=keys[j],c=keys[j+1],a=keys[j-1]||b,d=keys[j+2]||c;
  const dt=c[0]-b[0],k=(t-b[0])/dt,u=k*k;
  return b.map((val,i)=>{
   const m=a===b||j===3?0:(c[i]-a[i])*dt/(c[0]-a[0]);
   const n=c===d||j===2?0:(d[i]-b[i])*dt/(d[0]-b[0]);
   return val+(c[i]-val)*u*(3-2*k)+m*k*(1-k)**2+n*u*(k-1);
  });
 }
 function pose({phase=0,club:name='Driver',putt=false,power=1}={}){
  const t=Math.max(0,Math.min(1,phase));
  const strength=Math.max(.01,Math.min(1.07,power));
  const drive=name==='Driver',wooden=drive||/Wood/.test(name);
  putt=putt||name==='Putter';
  wood.visible=wooden&&!putt;iron.visible=!wooden&&!putt;putter.visible=putt;
  const length=putt?.793:drive?.984:wooden?.95:/Iron/.test(name)?.942-.009*Number(name[0]):.838;
  const rise=putt?.756:.771,reach=Math.sqrt(length*length-rise*rise);
  const tilt=Math.atan2(reach,rise);
  const X=-.038-reach, Y=.043+rise, Z=wood.visible?.02335:putt?.02735:.03;
  const base=X-(putt?.483:.507),center=drive?.064:wooden?.03:0;
  const fraction=putt?0:Math.min(1,.11+.89*Math.sqrt(strength));
  const [,angle,x,y,z,hip,turn,spine,shift]=at(t);
  const back=t<.4?smooth(t/.4):t<.56?1-smooth((t-.4)/.16):0;
  const finish=smooth((t-.56)/.3),open=finish*fraction;
  const pendulum=t<.4?back:Math.cos(Math.PI*Math.min(1,(t-.4)/.32));
  const putting=putt?(.026+.286*Math.sqrt(strength))*pendulum:0;
  const phi=angle*fraction+putting;
  const weight=shift*fraction,hipsY=.894+.036*open-.017*back*fraction;
  hips.position.set(base,hipsY,center+weight);
  hips.rotation.y=hip*fraction;
  body.position.copy(hips.position);
  const pitch=putt?.598:.49+(spine-.49)*fraction;
  body.rotation.set(0,0,-pitch);
  body.rotateY(turn*fraction);
  const world=(obj,x,y,z)=>V(x,y,z).applyQuaternion(obj.quaternion).add(obj.position);
  head.position.copy(world(body,.036,.677,0));
  head.rotation.set(0,1.408*smooth((t-.572)/.193)*fraction,-.79+.702*open,'YZX');
  // The trail hand sits lower on the grip. Drop that shoulder at address.
  body.rotateX(putt?.089+putting*.11:.127*(1-back)*(1-open));
  // Rotate the shaft in its inclined swing plane, preserving length.
  const trail=putt?.38*putting:0;
  const address=(putt?.058:.186)*(1-smooth(t/.18));
  club.position.set(X+x*fraction,Y+y*fraction+.19*putting*putting,Z+z*fraction+trail+address);
  club.rotation.set(-phi,0,tilt,'ZXY');
  shaft.scale.y=length;end.position.y=-length;end.rotation.z=-tilt;
  const shoulders=sides.map(s=>world(body,.002,.438,s*.192));
  const gripPoint=s=>world(club,-.021,-s*.044,.006*s);
  // Pin both palms to the rigid grip. At the top, shorten the arc as the
  // lead arm straightens. This keeps reach consistent across club lengths.
  for(let i=0;i<2;i++){
   const offset=gripPoint(sides[i]).sub(shoulders[i]),d=offset.length();
   if(d>.59){
    const reach=.59+.05*Math.tanh((d-.59)/.05);
    club.position.addScaledVector(offset,(reach/d-1)*smooth(Math.abs(t-.56)/.055)*smooth(t/.116));
   }
  }
  for(let i=0;i<2;i++){
   const s=sides[i],{thigh,shin,foot}=legs[i];
   const offset=putt?.173:drive?.249:.211;
   const pivot=i?open:0;
   foot.rotation.set(0,i?-.051+1.18*pivot:.205,-1.172*pivot,'YZX');
   const anchor=V(base+.222,0,center+s*offset);
   foot.position.copy(anchor).sub(V(.18,-.087,0).applyQuaternion(foot.quaternion));
   const pelvis=world(hips,-.006,-.028,s*.091),ankle=foot.position;
   const knee=bend(pelvis,ankle,V(1,0,s*.175-pivot*1.63+back*fraction*.395),.415,.409);
   segment(thigh,pelvis,knee);segment(shin,knee,ankle);
   const shoulder=shoulders[i],hand=gripPoint(s);
   const elbow=bend(shoulder,hand,V(-.76,-.44,s*.68),.327,.313);
   segment(arms[i].upper,shoulder,elbow);segment(arms[i].lower,elbow,hand);
  }
 }
 pose();
 return {root,pose};
}
