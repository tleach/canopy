// Kickabout's players. The neutral pose is centred around (0,0)
// and stands 100 drawing units tall. The face stays visible even on upfield runs.
const ink='#201932', cocoa='#482033', cream='#fff5d9';
const sides=[-1,1];
const kits=[
 {light:'#67daff',mid:'#1876ff',dark:'#163bb3',paw:'#ffbd46',shade:'#b15123',trim:'#ffb53d',boot:'#ff6326',shorts:'#193067'},
 {light:'#ff9865',mid:'#ff4231',dark:'#aa1438',paw:'#63313a',shade:'#311a2c',trim:'#e6f4ff',boot:'#313454',shorts:'#272039'}
];
function paint(c,fill,border,width){
 if(fill){c.fillStyle=fill;c.fill();}
 if(border){c.strokeStyle=border;c.lineWidth=width;c.stroke();}
}
function oval(c,x,y,w,h,fill,border,width=2.7,angle=0){
 c.beginPath();c.ellipse(x,y,w,h,angle,0,Math.PI*2);paint(c,fill,border,width);
}
// Each arc has an endpoint and zero, one or two controls.
function path(c,fill,border,width,start,...arcs){
 c.beginPath();c.moveTo(...start);
 for(const a of arcs){
  if(a.length===2)c.lineTo(...a);
  else if(a.length===4)c.quadraticCurveTo(...a);
  else c.bezierCurveTo(...a);
 }
 if(fill)c.closePath();
 paint(c,fill,border,width);
}
function blend(s,a,b,d){
 s.addColorStop(0,a);
 if(d)s.addColorStop(.64,b);
 s.addColorStop(1,d||b);
 return s;
}
function light(c,x,y,r,a,b,d){
 return blend(c.createRadialGradient(x,y,0,x,y,r),a,b,d);
}
function fade(c,y,h,a,b,d){
 return blend(c.createLinearGradient(0,y,0,y+h),a,b,d);
}
function tail(c,turn,sway){
 // Fold the tail behind the body as Pip turns through centre.
 const direction=Math.tanh(turn*4+1.85);
 if(Math.abs(direction)<.32)return;
 c.save();c.translate(-9*direction,21);c.rotate(sway*direction);
 c.scale(direction,1);
 path(c,fade(c,-25,38,'#ffb13c','#ef5125','#90212a'),ink,3,
  [4,5],[-5,13,-21,14,-29,3],[-38,-9,-35,-25,-26,-25],
  [-15,-26,-20,-11,-13,-7],[-8,-4,0,-6,4,5]);
 c.clip();
 path(c,'#8e2924',null,0,[-38,-13],[-29,-8,-16,-15],[-16,-9],[-27,-2,-36,-5]);
 path(c,'#8e2924',null,0,[-34,2],[-22,4,-17,-8],[-10,-5],[-12,6,-23,10],[-33,8]);
 path(c,null,'#ffca73',2,[-30,-17],[-29,-21,-26,-21]);
 c.restore();
}
function boot(c,k,s,stride,kick,dx,dy){
 const swing=stride*s*(1-kick),extension=kick*(s===(dx<-.18?-1:1)?1:-.12);
 const x=s*9+dx*(swing*6+14*extension),y=40+swing*dy*4-3*Math.abs(swing)+extension*(dy*5-4);
 // A studs-up finish is foreshortened towards the viewer.
 const r=1+swing*dy*.1+extension*.19;
 path(c,null,ink,13,[s*9,28],[x,y+1]);
 path(c,null,k.mid,8,[s*9,28],[x,y+1]);
 path(c,null,cream,2.4,[x-4,y-4],[x+4,y-4]);
 c.save();c.translate(x,y+3);c.scale(s*r,r);c.rotate(-.08-.32*extension-.18*swing*dy);
 path(c,fade(c,-6,13,k.boot,k.boot,'#311737'),ink,2.7,
  [-6,3],[-8,-4,-4,-7,2,-6],[8,-6,13,-3,11,3],[8,6,-2,6,-6,3]);
 path(c,null,k.trim,2.2,[-4,3],[3,5,10,2]);
 path(c,null,'#fff9ee',1.8,[0,-3],[4,-2]);
 c.restore();
}
function arm(c,k,side,stride,turn,kick,win){
 const swing=-stride*side;
 c.save();c.scale(side,1);c.translate(16,6);
 c.rotate(win?-1.89:-.45-.36*swing-.51*kick+.23*turn*side);
 const paw=18+3*swing;
 oval(c,0,paw,7.6,8.5,light(c,-2,paw-3,11,k.paw,k.shade),ink);
 oval(c,-4.5,paw+1,3.8,3.8,k.paw);
 path(c,fade(c,-5,19,k.light,k.mid,k.dark),ink,2.7,
  [-8,11],[-10,1,-7,-7,0,-7],[7,-7,10,-1,8,11],[1,15,-8,11]);
 path(c,null,cream,3,[-7,8],[0,11,7,8]);
 c.restore();
}
function strip(c,k,turn){
 path(c,fade(c,22,12,k.shorts,'#12162e'),ink,2.7,
  [-17,20],[17,20],[19,32],[8,35,3,34],[0,31],[-3,34],[-12,35,-19,32]);
 for(const s of sides)path(c,null,cream,2.1,[s*4,31],[s*10,32,s*17,30]);
 path(c,light(c,-5,7,26,k.light,k.mid,k.dark),ink,2.8,
  [-16,-1],[0,-9,16,-1],[19,8,18,14,20,23],[11,28,-11,28,-20,23],[-18,9,-18,4,-16,-1]);
 c.save();c.clip();c.translate(turn*4,0);
 path(c,'#ffffff24',null,0,[-13,0],[-5,0],[-8,27],[-15,27]);
 path(c,'#1110332e',null,0,[-22,-9],[22,-9],[22,9],[0,16,-22,9]);
 path(c,null,cream,3.5,[-10,5],[-8,10,0,13],[8,10,10,5]);
 path(c,null,'#ffffffaf',2,[-18,19],[-21,7,-14,2]);
 // Little gold club shield, legible at thumbnail sizes.
 path(c,'#ffcf47',cream,1.35,[5,14],[12,14],[12,19,8.5,20],[5,19,5,14]);
 c.restore();
}
function ear(c,pip,s){
 c.save();c.scale(s,1);
 if(pip){
  path(c,fade(c,-32,23,'#fff9df','#ffca82'),ink,2.9,
   [12,-19],[16,-26,24,-33,30,-31],[36,-29,37,-12,30,-4]);
  path(c,'#602637',null,0,[18,-18],[22,-23,27,-28,29,-26],[32,-23,32,-14,29,-8]);
  path(c,'#ff9690',null,0,[21,-16],[24,-21,28,-22],[31,-19,28,-13]);
 }else{
  oval(c,22,-19,11.9,11.4,fade(c,-30,18,'#ffe27b','#ffad31','#cc661d'),ink,3);
  oval(c,22.5,-18.7,6.8,6.6,fade(c,-26,13,'#8e3f2a','#fb8a47'));
  path(c,null,'#fff3ad',2,[19,-27],[23,-29,27,-26]);
 }
 c.restore();
}
function crown(c,pip){
 const fur=pip?light(c,-9,-18,43,'#ffb73b','#f46525','#b73325'):
  light(c,-9,-16,42,'#ffe985','#ffb033','#da6922');
 if(pip){
  path(c,fur,ink,3,[-32,-1],[-32,-17,-18,-25,0,-25],[18,-25,32,-16,32,-1],
   [33,3,36,6],[33,7],[36,11],[26,22,12,25,0,25],[-15,25,-30,19,-36,11],
   [-33,7],[-36,6],[-32,-1]);
  c.clip();
  // Stripe on Pip's turquoise sweatband follows the round of the brow.
  path(c,fade(c,-22,14,'#9bffdc','#11d2b3','#11899a'),cocoa,1.8,
   [-31,-12],[-24,-22,22,-22,31,-12],[34,-8,33,-4],[17,-12,-17,-12,-33,-4],[-34,-9,-31,-12]);
  path(c,null,'#f1ffca',1.7,[-31,-8],[-16,-15,16,-15,31,-8]);
 }else{
  path(c,fur,ink,3,[-32,2],[-32,-16,-18,-25,0,-25],[18,-25,32,-16,32,2],
   [35,18,14,25,0,25],[-16,25,-35,18,-32,2]);
  c.clip();
  path(c,null,'#fff1a4',2.6,[-26,-9],[-21,-17,-14,-18]);
  path(c,'#da741e',null,0,[-10,-14],[-4,-27,8,-17,12,-20],[10,-15,6,-13,1,-14],[4,-13,3,-10],[-5,-14,-10,-14]);
  path(c,null,'#ffd961',2.3,[-8,-18],[-3,-23,1,-18,6,-18]);
 }
}
function eye(c,s,win,lose,pip,browColour){
 c.save();c.scale(s,1);
 if(pip){
  path(c,cream,null,0,[17,10],[22,9,24,1,31,1],[32,3,33,5],[30,6],[33,10],[26,18,17,19],[15,17,17,10]);
  path(c,'#832a25',null,0,[6,3],[7,-4,16,-2,17,4],[19,10,22,12,24,15],[15,15,8,11,6,3]);
 }
 const brow=lose?-3:-5;
 oval(c,12,brow,5,pip?2.45:1.75,browColour||(pip?cream:'#a3521d'),null,0,lose?.38:win?0:-.22);
 if(win){
  path(c,null,ink,3.4,[7,5],[11,-3,17,5]);
 }else{
  const h=lose?4.8:6.1;
  oval(c,12,4,4.9,h,fade(c,-2,12,'#150f2b','#241529','#683221'),ink,1.1);
  oval(c,12-1.6*s,2,1.95,1.95,'white');
  oval(c,12+1.6*s,6.5,.87,.87,'#ffdda0');
 }
 oval(c,21,11,4.8,2.3,pip?'#ff8b79':'#f77b47');
 c.restore();
}
function face(c,pip,dx,dy,win,lose,browColour){
 c.save();c.translate(dx*4.4,dy*2.1+(lose?1:0));c.scale(1-Math.abs(dx)*.08,1);
 for(const s of sides)eye(c,s,win,lose,pip,browColour);
 oval(c,0,12,12,9.3,fade(c,4,18,'#fffce5',cream,'#ffd68a'));
 if(win){
  path(c,cocoa,cocoa,1,[ -6,12],[0,14,6,12],[5,21,-5,21,-6,12]);
  oval(c,0,16.9,3.5,1.65,'#fe858d');
 }else if(lose){
  path(c,null,cocoa,2,[-4,16],[0,12,4,16]);
 }else{
  path(c,null,cocoa,1.8,[-6,13],[-4,16,-1,16,0,13],[1,16,4,16,6,13]);
  path(c,null,cocoa,1.7,[0,10],[0,13]);
 }
 path(c,ink,null,0,[-5,8],[-5,5,5,5,5,8],[5,10,1,12,0,12],[-1,12,-5,10,-5,8]);
 oval(c,-1.7,7.6,1.65,.85,'#ffffffa8');
 c.restore();
}

export function drawPlayer(ctx,side=0,{dx=0,dy=0,run=0,step=0,kick=0,mood='idle'}={}){
 const c=ctx,pip=side===1,k=kits[+pip],win=mood==='win',lose=mood==='lose';
 const stride=Math.sin(step)*run,bob=Math.abs(stride),tilt=dx*(.05*run+.10*kick);
 c.save();c.lineJoin='round';c.lineCap='round';
 if(pip)tail(c,dx,.1*stride+.13*kick);
 for(const s of sides)boot(c,k,s,stride,kick,dx,dy);
 c.translate(2*dx*run,-2.5*bob+2*lose-2*kick);
 c.rotate(tilt);
 for(const s of sides)arm(c,k,s,stride,dx,kick,win);
 strip(c,k,dx);
 c.translate(dx*2,-17+(lose?2:0));
 c.rotate(.044*stride+.11*lose-.055*dx*kick);
 for(const s of sides)ear(c,pip,s);
 crown(c,pip);
 face(c,pip,dx,dy,win,lose);
 c.restore();
}

// A silver tabby keeps the blue goal and a white rabbit keeps the red one.
// Both wear the team strip. Tall ears fold back to leave room for the net.
function keeperHead(c,rabbit,dx,dy,win,lose){
 for(const s of sides){
  c.save();c.scale(s,1);
  if(rabbit){
   c.rotate(-.05*dy);
   oval(c,17,-23,8.5,17,fade(c,-38,30,'#fffff8','#ffe6d1'),ink,3.2,.43);
   oval(c,17,-23,4.2,12,'#ff93a3',null,0,.43);
  }else{
   path(c,fade(c,-32,23,'#beddf7','#6386aa'),ink,3,
    [6,-19],[14,-26,25,-35,29,-32],[33,-30,32,-13,29,-5]);
   path(c,'#f28a90',null,0,[15,-17],[22,-26,27,-27],[29,-18,26,-11]);
  }
  c.restore();
 }
 c.save();
 const fur=rabbit?light(c,-8,-16,42,'#fffffa','#fff7ec','#f5c5b7'):
  light(c,-9,-18,42,'#e1f4ff','#9abde0','#6183ac');
 path(c,fur,ink,3.1,[-31,2],[-31,-14,-20,-24,0,-24],[20,-24,31,-13,31,2],
  [34,16,15,24,0,24],[-15,24,-34,16,-31,2]);
 c.clip();
 if(!rabbit){
  for(const x of [-11,0,11])path(c,'#41517c',null,0,
   [x-5,-25],[x+5,-25],[x*.75+2,-9,x*.75,-9],[x*.75-2,-9,x-5,-25]);
  for(const s of sides){
   path(c,'#475787',null,0,[s*33,-5],[s*22,0],[s*33,3]);
   path(c,'#475787',null,0,[s*33,5],[s*22,8],[s*33,12]);
  }
 }else{
  path(c,fade(c,-22,13,'#ff9361','#ef3230','#b72144'),cocoa,1.8,
   [-31,-15],[-13,-22,13,-22,31,-15],[32,-6],[13,-13,-13,-13,-32,-6]);
  path(c,null,'#ffefb0',1.8,[-30,-12],[-12,-18,12,-18,30,-12]);
 }
 face(c,false,dx,dy,win,lose,rabbit?'#914249':'#313352');
 c.restore();
}

// Segmented yellow catching mitt, in local space with the cuff facing down.
function glove(c,s,x,y,angle){
 c.save();c.translate(x,y);c.scale(s,1);c.rotate(angle);
 path(c,fade(c,5,11,'#ffffff','#aedff5'),ink,2.7,
  [-8,4],[8,4],[8,15],[0,17,-8,15]);
 path(c,light(c,-4,-9,21,'#fffaae','#ffcd37','#ea8614'),ink,2.9,
  [-9,7],[-14,3,-18,-4,-15,-7],[-13,-9,-10,-6,-9,-4],
  [-10,-15,-9,-17,-5,-16],[-3,-20,2,-19,3,-16],[7,-18,10,-16,10,-13],
  [14,-12,12,4,8,7],[0,11,-9,7]);
 for(const r of [-4,3])path(c,null,'#cd7518',1.9,[r,-15],[r,-8]);
 path(c,null,'#fff8bc',2.2,[-7,-1],[-1,-5,7,-3]);
 c.restore();
}

export function drawKeeper(c,i,{dx,dy,dive,save,wide,step,run,mood,contact}){
 const k=kits[i],win=mood==='win',lose=mood==='lose';
 const stride=Math.sin(step)*run;
 // Dive is signed along the line of the goal. The hands reach sideways
 // in portrait and up or down in landscape while the face stays upright.
 const slide=wide?0:dive,vertical=wide?dive:0;
 const field=i?-1:1,lean=slide*.49+field*vertical*.32;
 const hands=sides.map(s=>{
  const across=Math.max(0,slide*s),along=s===field?Math.abs(vertical):0;
  // Sweep past the ear on a high save rather than across the eyes.
  const sweep=vertical<0?Math.sin(Math.PI*along)*15:0;
  const x=s*(36+22*across-12*along+sweep);
  const raise=4-8*across-save*7-(win?13:0);
  return {s,x,y:raise*(1-along)+Math.sign(vertical)*57*along,elbow:s*(22+17*along+sweep),
   angle:.32+.96*across+along*(vertical>0?2.97:-.78)};
 });
 c.save();c.lineJoin='round';c.lineCap='round';
 const x=slide*10,y=vertical*10;
 for(const hand of hands){
  if(save&&contact&&contact.x*hand.s>-.21){
   const amount=Math.min(1,save*1.6);
   const reach=hand.s*Math.max(contact.y<-.3?22:14,contact.x*hand.s*52);
   hand.x+=(reach-hand.x)*amount;
   hand.y+=(contact.y*52-hand.y)*amount;
   hand.elbow+=(hand.x-hand.elbow)*amount*.6;
   hand.angle+=(Math.atan2(Math.abs(reach),-52*contact.y)-hand.angle)*amount;
  }
  const base=[x+hand.s*13,y+8],elbow=[hand.elbow,hand.y*.5+7],end=[hand.x,hand.y];
  path(c,null,ink,17,base,elbow,end);
  path(c,null,k.mid,11,base,elbow,end);
 }
 c.save();c.translate(x,y-2*Math.abs(stride)-save*4);
 c.rotate(lean);
 for(const s of sides)boot(c,k,s,stride,0,dx,dy);
 strip(c,k,dx);
 c.translate(dx*2,-16+(lose?3:0));c.rotate(-lean*.5+.1*lose);
 keeperHead(c,i===1,dx,dy,win,lose);
 c.restore();
 for(const hand of hands)glove(c,hand.s,hand.x,hand.y,hand.angle);
 c.restore();
}
