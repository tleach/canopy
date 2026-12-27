// The ball is at the origin on the turf. A right-handed golfer addresses it
// from -X, driving down -Z. Distances are in metres, all angles in radians.
export function makeGolfer(T){
 const V=(...xyz)=>new T.Vector3(...xyz);
 const down=V(0,-1,0);
 const teal=0x09636a,dark=0x093f46,sea=0x19676a,cloth=0xe7dec8,white=0xfffefa;
 const skin=0xdb916c,lip=0x894637,hair=0x372521,navy=0x173338,black=0x152729;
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
    const light=g.attributes.shade?.getX(i)??1;
    col.push(c.r*light,c.g*light,c.b*light);
   }
   for(const i of g.index.array)idx.push(i+off);
   g.dispose();
  }
  function oval(c,x,y,z,w,h,d,roll=0,pitch=0){
   add(c,new T.SphereGeometry(1,14,10).scale(w,h,d).rotateZ(roll).rotateX(pitch).translate(x,y,z));
  }
  function box(c,x,y,z,w,h,d,roll=0,pitch=0){
   add(c,new T.BoxGeometry(w,h,d).rotateZ(roll).rotateX(pitch).translate(x,y,z));
  }
  function seam(c,r,...a){
   add(c,new T.TubeGeometry(new T.CatmullRomCurve3(a.map(p=>V(...p))),a.length*2,r,5));
  }
  // Ascending sections [Y, radii X/Z, centre X, ambient occlusion].
  // Optional cloth relief combines darting vertical and diagonal folds.
  function shape(c,rings,grain=0,tilt=0,rotation=0){
   const p=[],indices=[],shade=[],n=32;
   for(const [y,x,z,cx=0,ao=1] of rings){
    const base=p.length/3;
    for(let i=0;i<n;i++){
     const a=i*Math.PI*2/n;
     const r=Math.sin(6*a+4*y)+.55*Math.cos(11*a-3*y)+.35*Math.sin(16*a+14*y);
     const relief=grain*Math.min(1,x/.05);
     const dr=1+relief*.018*r;
     const lift=relief*(.009*Math.sin(3*a+9*y)+.0055*Math.sin(2*a-6*y));
     p.push(cx+dr*x*Math.cos(a),y+lift,z*dr*Math.sin(a));
     shade.push(ao*(1+.043*relief*r));
     if(base){
      const j=base+i,k=base+(i+1)%n;
      indices.push(j-n,j,k,k,k-n,j-n);
     }
    }
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(p,3));
   g.setAttribute('shade',new T.Float32BufferAttribute(shade,1));
   g.setIndex(indices);g.computeVertexNormals();
   if(tilt)g.rotateZ(tilt);
   if(rotation)g.rotateY(rotation);
   add(c,g);
  }
  make(oval,shape,seam,box,add);
  const g=new T.BufferGeometry();
  for(const [k,a] of [['position',pos],['normal',nrm],['color',col]])g.setAttribute(k,new T.Float32BufferAttribute(a,3));
  g.setIndex(idx);const m=new T.Mesh(g,mat);part.add(m);return m;
 }
 const root=group(null,'Golfer'),hips=group(root,'Hips'),body=group(root,'Polo'),head=group(root,'Head');
 const sides=[-1,1],legs=[],arms=[];
 build(hips,(oval,shape,seam,box)=>{
  shape(cloth,[[-.128,.01,.031,-.018,.6],[-.109,.092,.128,-.018,.79],[-.05,.133,.163,-.017,.92],
   [-.016,.138,.169,-.016],[.012,.133,.168,-.009],[.03,.133,.165,-.006,.92],
   [.042,.127,.164,-.004,.69],[.085,.121,.156],[.085,.001,.001]],.35);
  shape(teal,[[.069,.124,.159],[.081,.127,.161],[.1,.131,.164],[.117,.128,.16],[.129,.115,.149],[.133,.01,.01]]);
  shape(leather,[[.036,.123,.16,-.004,.5],[.039,.13,.166,-.004],[.073,.129,.166,-.004],[.076,.105,.15,-.004,.68]]);
  box(trim,.128,.057,0,.013,.039,.061);
  box(leather,.135,.057,0,.005,.024,.044);
  for(const s of sides){
   for(const x of [-.067,.057])box(0xd8c8a9,x,.055,s*.149,.017,.041,.013);
   seam(0xb7aa93,.002,[.057,.029,s*.151],[.014,-.017,s*.174],[-.014,-.064,s*.177]);
   seam(0xc0ad8e,.004,[-.155,.0,s*.019],[-.145,-.005,s*.065],[-.119,-.011,s*.112]);
   oval(0x9e8965,-.145,-.017,s*.07,.004,.006,.006);
  }
 });
 build(body,(oval,shape,seam,box)=>{
  oval(teal,-.03,.099,0,.111,.063,.151);
  shape(teal,[[.024,.055,.086,-.023],[.059,.073,.128,-.023,.66],[.083,.081,.144,-.016,.6],
   [.092,.09,.151,-.015,.74],[.107,.107,.158,-.013],[.122,.116,.158,-.01],[.139,.12,.157,0,.71],
   [.143,.116,.155,0,.61],[.155,.126,.159],[.169,.124,.156],[.194,.118,.154,0,.88],
   [.219,.122,.153],[.227,.123,.151],[.242,.119,.149,0,.86],[.266,.128,.154],
   [.314,.14,.171],[.364,.152,.19,.004],[.404,.141,.201],[.454,.122,.202],
   [.485,.104,.193],[.508,.09,.157,0,.95],[.533,.081,.099,0,.72],[.548,.061,.084],[.55,.001,.001]],.76);
  oval(skin,.022,.555,0,.062,.105,.068);
  shape(dark,[[.508,.097,.119],[.536,.094,.106],[.56,.082,.095],[.565,.063,.071]]);
  shape(sea,[[.529,.103,.107],[.561,.095,.096],[.564,.083,.086]]);
  seam(dark,.011,[.155,.385,0],[.13,.45,0],[.095,.523,0]);
  for(const y of [.397,.429,.458])oval(0xefe9dc,.164-(y-.397)*.41,y,0,.003,.004,.004);
  for(const s of sides){
   box(sea,.106,.5,s*.047,.018,.074,.051,.51,s*.48);
   seam(sea,.002,[-.091,.511,s*.061],[-.063,.498,s*.151],[-.043,.481,s*.201]);
  }
  oval(trim,.124,.4,-.107,.004,.013,.011);
 });
 build(head,(oval,shape,seam,box)=>{
  shape(skin,[[-.14,.005,.006,.067],[-.136,.032,.034,.064,.78],[-.113,.065,.057,.036,.84],
   [-.094,.082,.073,.021],[-.066,.097,.081,.011],[-.041,.103,.088,.006],
   [-.024,.103,.091,.001,.82],[.003,.108,.094,.001,.68],[.051,.105,.091],[.09,.064,.058]]);
  shape(hair,[[-.099,.02,.031,-.051],[-.073,.041,.067,-.062],[-.049,.06,.085,-.055],
   [-.011,.074,.094,-.046],[.035,.089,.098,-.034],[.08,.067,.088,-.03]]);
  shape(skin,[[-.061,.014,.006,.099],[-.049,.019,.016,.105],[-.041,.018,.015,.106],[.003,.01,.009,.099]]);
  seam(lip,.003,[.102,-.081,-.021],[.108,-.079,0],[.102,-.081,.021]);
  for(const s of sides){
   oval(skin,-.013,-.034,s*.09,.018,.029,.012,-.24);
   oval(0xa0624c,-.014,-.035,s*.101,.011,.021,.004,-.24);
   oval(skin,-.009,-.038,s*.105,.007,.012,.003,-.24);
   oval(hair,.01,.003,s*.092,.011,.031,.006);
   seam(0x402c28,.002,[.091,-.021,s*.05],[.095,-.022,s*.04],[.099,-.021,s*.03]);
   seam(hair,.004,[.103,-.003,s*.024],[.099,.001,s*.043],[.087,-.002,s*.06]);
   for(let j=0;j<6;j++){
    const a=.38+j*.192,x=-.046-.071*Math.cos(a),z=.096*Math.sin(a)*s;
    seam(j%2?0x4a3024:0x301c19,.003,[x,.025,z],[x-.003,-.009,z],[x+.009,-.048+j*.003,z*.92]);
   }
  }
  // Curved peak, six stitched panels, rear adjuster and embroidered crest.
  shape(white,[[.013,.111,.094,-.003,.72],[.017,.121,.103,-.003],[.034,.122,.104,-.003],
   [.067,.119,.102,-.003],[.096,.105,.092,-.005],[.116,.079,.075,-.006],[.132,.047,.045,-.007],[.139,.001,.001,-.007]],0,-.078);
  oval(dark,.137,.013,0,.094,.006,.092,-.095);
  oval(white,.137,.018,0,.096,.008,.094,-.095);
  oval(white,0,.14,0,.011,.006,.011);
  oval(hair,-.124,.043,0,.006,.022,.035);
  box(white,-.129,.032,0,.008,.012,.078);
  for(const s of sides){
   for(const k of sides){
    seam(0xe4e0d7,.0014,[.001,.14,0],[.043*k,.122,s*.055],[.066*k,.08,s*.087],[.066*k,.028,s*.091]);
    oval(0xbfbeb6,.028*k,.098,s*.091,.004,.004,.004);
   }
   seam(teal,.004,[.118,.06,s*.012],[.123,.046,0],[.114,.073,0]);
  }
 });
 for(const s of sides){
  const thigh=group(root,'Thigh'),shin=group(root,'Shin'),foot=group(root,'Spikes');
  legs.push({thigh,shin,foot});
  build(thigh,(oval,shape,seam)=>{
   shape(cloth,[[-1.056,.025,.02],[-1.038,.067,.067],[-.996,.079,.077],[-.967,.081,.075],
    [-.94,.075,.071,0,.72],[-.924,.078,.073],[-.878,.08,.075],[-.839,.077,.073,0,.95],
    [-.759,.082,.08],[-.61,.092,.084],[-.41,.106,.091],[-.278,.113,.096],
    [-.17,.109,.094,.003,.91],[-.142,.112,.095],[-.114,.11,.094],[-.087,.105,.093,0,.91],
    [.0,.103,.089,0,.95],[.062,.087,.078,0,.8],[.087,.038,.045,0,.73]],.63);
   oval(cloth,0,-.988,0,.078,.167,.076);
   seam(0xc9bea8,.002,[0,-.095,s*.093],[-.016,-.33,s*.094],[-.021,-.61,s*.081],[-.02,-.87,s*.074]);
   seam(0xece3d0,.0018,[.112,-.21,0],[.103,-.461,0],[.084,-.703,.005],[.077,-.89,0]);
  });
  build(shin,(oval,shape,seam)=>{
   shape(cloth,[[-1.022,.052,.061,0,.68],[-1.021,.076,.071,0,.75],[-1.013,.079,.074],
    [-.946,.078,.075],[-.925,.073,.068,0,.74],[-.916,.072,.064,0,.69],[-.881,.08,.072],
    [-.848,.078,.071],[-.826,.072,.064,0,.9],[-.773,.073,.065],[-.552,.078,.071],
    [-.417,.083,.073,-.006],[-.287,.081,.075,-.006],[-.191,.078,.074],[-.167,.077,.071,0,.82],
    [-.146,.079,.074],[-.118,.077,.073],[-.061,.075,.072,0,.8],[-.04,.078,.076],[.017,.079,.076],[.091,.04,.05]],.91);
   seam(0xccc1aa,.002,[0,-.09,s*.072],[-.015,-.37,s*.072],[-.023,-.63,s*.069],[-.02,-.87,s*.07],[0,-1,s*.073]);
   seam(0xece4d1,.002,[.078,-.1,0],[.076,-.34,.003],[.079,-.57,.004],[.074,-.79,0]);
  });
  build(foot,(oval,shape,seam)=>{
   shape(sole,[[-.085,0,0,.043],[-.085,.134,.05,.043],[-.081,.143,.056,.046],[-.072,.154,.059,.047],[-.06,.154,.06,.048]]);
   shape(white,[[-.07,.154,.061,.048,.7],[-.067,.156,.061,.048],[-.049,.157,.062,.047],
    [-.044,.155,.06,.047,.89],[-.041,.151,.059,.047],[-.021,.147,.058,.045],
    [-.007,.122,.056,.024],[.01,.087,.05,.001],[.037,.069,.049,-.018],[.038,.001,.001,-.017]]);
   oval(teal,-.074,-.025,0,.034,.033,.048);
   oval(trim,-.107,-.026,0,.003,.008,.016);
   for(const k of sides){
    seam(dark,.004,[-.052,-.011,k*.045],[.01,-.029,k*.059],[.108,-.038,k*.055]);
    seam(0x9ca5a3,.002,[-.081,-.043,k*.034],[.026,-.045,k*.06],[.135,-.045,k*.05],[.193,-.043,k*.015]);
    for(const x of [-.059,.024,.094,.143])oval(0x121e20,x,-.081,k*.029,.012,.007,.01);
   }
   for(let j=0;j<4;j++){
    const x=.047+j*.014,y=.018-j*.005;
    seam(0xd0d5d2,.003,[x,y-.009,-.032],[x+.006,y,0],[x+.011,y-.009,.032]);
   }
  });
  const upper=group(root,'Upper arm'),lower=group(root,'Forearm');
  arms.push({upper,lower});
  build(upper,(oval,shape,seam)=>{
   shape(teal,[[-.599,.052,.056,0,.5],[-.596,.076,.071,0,.8],[-.569,.078,.073],
    [-.51,.075,.072,0,.86],[-.47,.079,.074],[-.39,.081,.075],[-.342,.079,.072,0,.86],
    [-.252,.083,.079],[-.135,.088,.083],[-.024,.086,.084],[.087,.079,.076],
    [.16,.058,.053],[.202,.037,.036],[.224,.001,.001]],.85);
   shape(dark,[[-.616,.076,.074],[-.558,.08,.075]],.35);
   shape(0x98bdb7,[[-.592,.079,.076],[-.581,.08,.077]],.35);
   seam(sea,.002,[0,.15,s*.058],[0,-.03,s*.084],[0,-.25,s*.079],[0,-.55,s*.072]);
   shape(skin,[[-1.05,.037,.036],[-.982,.046,.043],[-.861,.049,.048],[-.77,.054,.053],
    [-.682,.057,.055,0,.79],[-.595,.056,.055,0,.63],[-.5,.054,.055]]);
   oval(skin,0,-1,0,.045,.147,.044);
  });
  build(lower,(oval,shape)=>{
   shape(skin,[[-1.065,.025,.029],[-.983,.032,.029],[-.886,.033,.029],[-.756,.035,.032],
    [-.568,.04,.038],[-.382,.05,.045],[-.26,.051,.047],[-.135,.05,.047],[-.024,.045,.043],[.066,.042,.041],[.103,.026,.023]]);
   if(s<0){
    shape(white,[[-1.04,.038,.036],[-.912,.035,.034],[-.816,.038,.038]]);
    shape(teal,[[-.852,.039,.039],[-.808,.039,.039]]);
    shape(0xdfd7c8,[[-.913,.037,.036],[-.894,.037,.036]]);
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
   oval(c,-.011,y,.004*s,.039,.048,.034);
   const accent=s<0?0xc2c3bd:0xb16b4b;
   for(let j=0;j<4;j++){
    const u=y-.028+j*.018;
    seam(c,.009,[-.022,u,.018*s],[.004,u,.03*s],[.024,u-.003,.016*s],[.021,u-.004,-.007*s]);
    seam(accent,.0016,[-.023,u-.009,.022*s],[.004,u-.009,.029*s],[.021,u-.011,.016*s]);
   }
   oval(c,.013,y-.026,-s*.021,.014,.036,.014,-.34);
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
   // Anchor to the lowest point on the curved toe as the heel lifts.
   const toe=1.172*pivot;
   const a=Math.sin(toe),b=Math.cos(toe);
   const lift=Math.max(.143*a+.088*b,.177*a+.085*b,.189*a+.081*b,.204*a+.072*b);
   foot.position.copy(anchor).sub(V(.18,0,0).applyQuaternion(foot.quaternion));
   foot.position.y=lift;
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
