// Kickabout's four woodland footballers. Local +Z faces the ball, Y is up.
// Each joint is a single coloured mesh. No per-frame geometry or textures.
export function makeActor(T,side,keeper){
 const pip=side&&!keeper,bear=!side&&!keeper,rabbit=side&&keeper,cat=!side&&keeper;
 const cream=0xfff0cc,white=0xfffdf5,ink=0x211522,seal=0x451b24;
 const shirt=side?0xe42c2b:0x195cff,trim=side?0xff6547:0x43b9ff;
 const shadow=side?0xa71828:0x1139b9,shorts=side?0x251d31:0x132866;
 const gold=0xffbe29,fur=bear?0xf9ac31:pip?0xdf5021:cat?0x9ab6d3:0xfff4ea;
 const tawny=bear?0xdc7120:pip?0x96331e:cat?0x42527b:0xff8e97;
 const paw=pip?0x51202b:fur;
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.79});
 const gloss=new T.MeshStandardMaterial({vertexColors:true,roughness:.25});
 const V=(...a)=>new T.Vector3(...a);
 function joint(parent,name,x=0,y=0,z=0){
  const g=new T.Group();g.name=name;g.position.set(x,y,z);parent?.add(g);return g;
 }
 const root=joint(null,keeper?(side?'Rabbit':'Tabby'):(side?'Pip':'Bear'));
 const torso=joint(root,'Body',0,.66),head=joint(torso,'Head',0,1.08,.04);
 const both=[-1,1];
 function sculpt(j,fn,mat=material){
  const pos=[],norm=[],col=[],idx=[];
  function add(color,g){
   const {position:p,normal:n}=g.attributes,offset=pos.length/3,c=new T.Color(color);
   for(let i=0;i<p.count;i++){
    pos.push(p.getX(i),p.getY(i),p.getZ(i));
    norm.push(n.getX(i),n.getY(i),n.getZ(i));
    col.push(c.r,c.g,c.b);
   }
   for(const i of g.index.array)idx.push(i+offset);
   g.dispose();
  }
  function ball(c,x,y,z,w,h,d,roll=0,yaw=0,segments=12,taper=0){
   const g=new T.SphereGeometry(1,segments,Math.ceil(segments*.67));
   if(taper){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++)p.setX(i,p.getX(i)*(1-taper*p.getY(i)));
    g.computeVertexNormals();
   }
   add(c,g.scale(w,h,d).rotateZ(roll).rotateY(yaw).translate(x,y,z));
  }
  function band(c,y,r,h,depth=1,top=r,x=0,z=0){
   add(c,new T.CylinderGeometry(top,r,h,20).scale(1,1,depth).translate(x,y,z));
  }
  function tube(c,r,...a){
   const curve=new T.CatmullRomCurve3(a.map(p=>V(...p)));
   add(c,new T.TubeGeometry(curve,a.length*2,r,6));
  }
  fn(ball,tube,band,add);
  const g=new T.BufferGeometry();
  for(const [name,data] of [['position',pos],['normal',norm],['color',col]])g.setAttribute(name,new T.Float32BufferAttribute(data,3));
  g.setIndex(idx);
  const m=new T.Mesh(g,mat);j.add(m);return m;
 }
 // Round neckline, tailored hem and double shoulder stripes. The player
 // number follows the curvature of the jersey, visible from chase view.
 sculpt(torso,(ball,tube,band,add)=>{
  ball(shorts,0,-.055,0,.458,.19,.345);
  const body=[[.31,.005],[.439,.015],[.503,.065],[.516,.12],[.497,.24],[.484,.41],[.452,.522],[.379,.596],[.27,.64],[0,.64]];
  add(shirt,new T.LatheGeometry(body.map(([r,y])=>new T.Vector2(r,y)),28).scale(1,1,.795));
  band(shadow,.068,.51,.048,.8,.521);
  band(trim,.092,.524,.014,.795);
  band(white,.596,.417,.047,.813,.345);
  for(const s of both){
   tube(white,.029,[s*.3,.584,.206],[s*.188,.497,.35],[0,.39,.395]);
   tube(trim,.019,[s*.43,.486,.11],[s*.489,.34,.052],[s*.515,.104,.081]);
   tube(white,.018,[s*.172,.567,-.276],[s*.279,.555,-.243],[s*.406,.513,-.18]);
  }
  ball(white,-.237,.305,.347,.072,.077,.014,0,-.406);
  ball(gold,-.244,.31,.361,.049,.051,.011,0,-.406);
  const digits=keeper?['1']:side?['9']:['1','0'];
  const strokes={'1':[[[-.06,.08],[.015,.124],[.015,-.125]],[[-.053,-.125],[.08,-.125]]],
   '0':[[[-.082,0],[-.068,.097],[0,.13],[.068,.097],[.082,0],[.068,-.097],[0,-.13],[-.068,-.097],[-.082,0]]],
   '9':[[[.082,.054],[.055,.122],[-.043,.125],[-.084,.062],[-.06,-.01],[.018,-.024],[.082,.048],[.068,-.079],[.019,-.132],[-.077,-.115]]]};
  digits.forEach((digit,i)=>{
   for(const stroke of strokes[digit])tube(white,.035,...stroke.map(([x,y])=>{
    const a=-(x+(i-(digits.length-1)/2)*.224);
    return [a,.287+y,-.8*Math.sqrt((.493-.087*y)**2-a*a)];
   }));
  });
  // Three gold studs above the squad number.
  for(const s of [-1,0,1])ball(gold,s*.064,.503-Math.abs(s)*.009,-.369,.021,.022,.015);
 });
 const arms=[],legs=[];
 for(const s of both){
  const arm=joint(torso,'Arm',s*.421,.442),leg=joint(torso,'Leg',s*.234,-.048);
  arms.push(arm);legs.push(leg);
  sculpt(arm,(ball,tube,band)=>{
   ball(paw,0,-.308,0,.137,.233,.136);
   ball(shirt,0,-.024,0,.192,.191,.2);
   band(shirt,-.124,.187,.178,1,.19);
   band(white,-.211,.191,.041,1,.191);
   band(trim,-.163,.193,.026);
   for(const z of [-.074,.014])tube(white,.013,[0,.15,z],[s*.13,.103,z],[s*.177,.018,z]);
   if(keeper){
    band(ink,-.384,.145,.098);
    band(white,-.408,.153,.045);
    ball(gold,0,-.56,.013,.18,.194,.129);
    for(let i=-1;i<=1;i++)ball(0xffcf34,i*.104,-.674,.013,.071,.129-Math.abs(i)*.034,.105);
    ball(gold,-s*.145,-.537,.043,.094,.141,.098,-s*.59);
    ball(white,0,-.537,.141,.106,.041,.013);
   }else{
    ball(paw,0,-.493,.028,.157,.157,.158);
    ball(paw,-s*.106,-.464,.122,.082,.102,.079);
    for(let i=-1;i<=1;i++)ball(paw,i*.082,-.558,.095,.063,.078,.073);
   }
  });
  sculpt(leg,(ball,tube,band)=>{
   const cleat=side?0x33253a:0xff661e;
   ball(paw,0,-.209,0,.169,.196,.172);
   band(shorts,-.108,.225,.21,1.21,.219);
   band(white,-.195,.227,.029,1.212);
   band(shirt,-.372,.145,.177,1,.156);
   band(white,-.318,.162,.031);
   band(trim,-.362,.161,.018);
   ball(ink,0,-.532,.068,.192,.066,.288);
   ball(cleat,0,-.477,.06,.19,.121,.277);
   for(const x of [-.1,.1])for(const z of [-.054,.185])band(ink,-.584,.04,.056,1,.05,x,z);
   for(const z of [.145,.194])tube(white,.014,[-.09,-.385,z],[0,-.365,z],[.09,-.385,z]);
   tube(white,.016,[-.15,-.463,-.103],[0,-.444,-.218],[.15,-.463,-.103]);
  });
 }
 // Broad cheeks, a lower muzzle, and independently animated ears.
 const ears=[];
 for(const s of both){
  const ear=joint(head,'Ear',s*(rabbit?.322:.514),.401,-.094);ears.push(ear);
  sculpt(ear,ball=>{
   const high=rabbit?.322:pip||cat?.244:.216;
   const wide=rabbit?.147:.219,lift=rabbit?.145:.062;
   const taper=cat||pip?.475:0;
   ball(pip?cream:fur,0,lift,0,wide,high,.145,0,0,18,taper);
   ball(pip?0x672b27:tawny,0,lift,.067,wide*.716,high*.761,.109,0,0,16,taper);
   ball(bear?0xaf491d:0xf78e84,0,lift-.019,.11,wide*.456,high*.464,.076,0,0,12,taper);
  });
 }
 const rx=.761,ry=.604,rz=.617;
 const skin=(x,y)=>rz*Math.sqrt(Math.max(0,1-(x/rx)**2-(y/ry)**2));
 sculpt(head,(ball,tube,band,add)=>{
  ball(fur,0,0,0,rx,ry,rz,0,0,32);
  if(pip||rabbit){
   // Coloured sweatband wraps all the way around the ears.
   function wrap(c,a,b,r){
    const lat=y=>Math.acos(y/ry);
    add(c,new T.SphereGeometry(1,36,5,0,Math.PI*2,lat(b),lat(a)-lat(b)).scale(rx+r,ry,rz+r));
   }
   wrap(pip?0x097f87:shadow,.18,.354,.032);
   wrap(pip?0x17cdd1:shirt,.195,.339,.041);
   wrap(pip?0x94ffea:cream,.224,.247,.046);
  }
  if(bear||pip){
   for(const s of [-1,0,1])ball(fur,s*.099,.563,.063,.071,.128,.071,-.35-s*.464);
  }
  for(const s of both){
   if(pip){
    ball(cream,s*.486,-.166,.429,.227,.118,.049,s*.48,s*.65);
    ball(0x812d24,s*.329,-.133,.517,.077,.178,.035,s*.48,s*.34);
   }else if(cat){
    for(const dy of [-.02,-.143])ball(tawny,s*.546,dy,.411,.155,.04,.046,s*.183,s*.725);
   }else ball(0xfa8867,s*.441,-.143,.484,.086,.041,.02,0,s*.556);
   const brow=pip?cream:bear?0xa25916:cat?tawny:0x723728;
   tube(brow,.039,[s*.125,.079,skin(.125,.079)+.012],[s*.229,.144,skin(.229,.144)+.018],[s*.332,.13,skin(.332,.13)+.01]);
  }
  if(cat)for(const x of [-.167,0,.167]){
   tube(tawny,.039,...[.233,.312,.388,.471,.526,.553].map(y=>[x,y,skin(x,y)-.013]));
  }
  ball(cream,0,-.23,.543,.299,.218,.113);
  for(const s of both)ball(cream,s*.097,-.196,.624,.154,.102,.068);
 });
 sculpt(head,ball=>{
  for(const s of both){
   ball(seal,s*.237,-.019,.556,.142,.147,.079,0,s*.268);
   ball(white,s*.236,-.02,.566,.134,.134,.084,0,s*.268);
   ball(0x6a3219,s*.214,-.036,.607,.106,.115,.071);
   ball(ink,s*.21,-.032,.635,.083,.093,.057);
   ball(white,s*.21-.03,.01,.684,.031,.03,.015);
   ball(cream,s*.21+.032,-.062,.687,.012,.012,.009);
  }
  ball(seal,0,-.143,.694,.099,.063,.052,0,0,14,-.27);
  ball(0xffdbba,-.029,-.118,.74,.022,.009,.006);
 },gloss);
 const smile=sculpt(head,(ball,tube)=>{
  for(const s of both)tube(seal,.014,[0,-.248,.674],[s*.07,-.284,.657],[s*.123,-.257,.65]);
 });
 const cheer=sculpt(head,ball=>{
  ball(seal,0,-.319,.65,.128,.096,.028);
  ball(0xff6381,0,-.355,.669,.082,.043,.016);
 });
 const frown=sculpt(head,(ball,tube)=>tube(seal,.015,[-.098,-.343,.639],[0,-.301,.658],[.098,-.343,.639]));
 const tail=joint(torso,'Tail',0,-.025,-.278);
 sculpt(tail,(ball,tube,band,add)=>{
  if(pip||cat){
   const curve=new T.CatmullRomCurve3([V(0,0,0),V(-.132,-.104,-.35),V(-.478,.002,-.562),V(-.752,.328,-.592),V(-.849,.517,-.604)]);
   const r=pip?.188:.086;
   const g=new T.TubeGeometry(curve,24,r,12);
   // Split each stripe at a ring boundary for hard edges.
   for(let j=0;j<6;j++){
    const stripe=new T.BufferGeometry(),first=j*4*13;
    for(const name of ['position','normal'])stripe.setAttribute(name,new T.BufferAttribute(g.attributes[name].array.slice(first*3,(first+65)*3),3));
    stripe.setIndex(Array.from(g.index.array.slice(j*288,(j+1)*288),i=>i-first));
    add(j%2?fur:tawny,stripe);
   }
   g.dispose();
   ball(fur,-.849,.517,-.604,r,r,r);
  }else ball(rabbit?white:fur,0,-.007,-.048,.135,.134,.13);
 });
 function pose({step=0,run=0,kick=0,dive=0,save=0,mood='idle',stun=0}={}){
  const gait=Math.sin(step)*run,bounce=Math.abs(gait),win=mood==='win',lose=mood==='lose';
  const lean=keeper?dive:0;
  torso.position.set(lean*.151,.66+bounce*.074+kick*.041-.041*save,.02);
  torso.rotation.set(run*.128-kick*.168+.044*lose,-gait*.117-kick*.214,-lean*.56+.194*stun);
  head.rotation.set(-run*.102+lose*.18-win*.161,gait*.064+kick*.141,lean*.245+.028*gait+.059*lose);
  tail.rotation.set(.103*bounce-.132*kick,.153*gait,.152-gait*.172);
  for(let i=0;i<2;i++){
   const s=both[i],strike=kick*(s===1?1:-.239);
   legs[i].rotation.set(-s*gait*.823*(1-kick)-strike*1.25,s*.097,s*.061);
   const extension=Math.max(0,s*lean);
   arms[i].rotation.set(keeper?-.16-.62*save:s*gait*.71-kick*.27,
    0,s*(win?2.36:keeper?1.128+.568*extension:.345+run*.186+kick*.597));
   ears[i].rotation.z=-s*((rabbit?.206:.403)+.098*bounce+.114*kick+.183*lose);
  }
  smile.visible=!win&&!lose;cheer.visible=win;frown.visible=lose;
 }
 pose();
 return {root,pose};
}
