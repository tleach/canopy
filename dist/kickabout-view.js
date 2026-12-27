import {W,H,GOAL,BR} from './kickabout-engine.js';
import {drawPlayer,drawKeeper} from './kickabout-players.js';

const TAU=Math.PI*2;
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
const team=['#47beff','#ff694f'];
// Rotate the playing surface, never the characters or the controls.
export function layout(w,h,top,bottom,side,wide){
 const scale=wide?Math.min((w-2*side)/(H+3.8),(h-top-bottom)/(W+1.85)):
  Math.min(w/(W+1.86),(h-top-bottom)/(H+3.86));
 const u=Math.max(1,scale),cx=w/2,cy=(top+h-bottom)/2;
 const screen=(x,y)=>wide?{x:cx-(y-H/2)*u,y:cy+(x-W/2)*u}:{x:cx+(x-W/2)*u,y:cy+(y-H/2)*u};
 const vector=(x,y)=>wide?{x:-y,y:x}:{x,y};
 const world=(x,y)=>wide?{x:y,y:-x}:{x,y};
 return {w,h,u,cx,cy,wide,screen,vector,world};
}
function oval(c,x,y,rx,ry,fill,rot=0){
 c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,rot,0,TAU);c.fill();
}
function poly(c,fill,...points){
 c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
 c.fillStyle=fill;c.fill();
}
function line(c,a,b,width,color){
 c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();
}
function shade(c,x,y,r,a,b){
 const s=c.createRadialGradient(x,y,0,x,y,r);
 s.addColorStop(0,a);s.addColorStop(1,b);return s;
}
function angle(i,n=5,rot=0){return i*TAU/n+rot;}
function pentagon(x,y,r,rot){
 return Array.from({length:5},(_,i)=>[x+r*Math.cos(angle(i,5,rot)),y+r*Math.sin(angle(i,5,rot))]);
}
function football(c,x,y,r,rot){
 c.save();c.translate(x,y);c.scale(r,r);
 oval(c,0,.03,1.08,1.08,'#102935');
 oval(c,0,0,1,1,'#fffef2');
 c.beginPath();c.arc(0,0,1,0,TAU);c.clip();c.rotate(rot);
 const colour='#192139',core=pentagon(-.055,-.075,.375,-1.3);
 for(let i=0;i<5;i++){
  const t=angle(i,5,-1.3),px=Math.cos(t),py=Math.sin(t);
  line(c,core[i],[px,py],.052,'#7c909c');
  poly(c,colour,...pentagon(px,py,.284,t+Math.PI));
 }
 poly(c,colour,...core);
 c.rotate(-rot);oval(c,0,0,1,1,shade(c,-.33,-.4,1.4,'#ffffff2e','#0f225253'));
 oval(c,-.42,-.49,.18,.095,'#ffffffa6',-.66);c.restore();
}
export function badges(bear,panda,icon){
 [bear,panda].forEach((el,i)=>{
  const c=el.getContext('2d');c.save();c.translate(50,72);c.scale(1.24,1.24);
  drawPlayer(c,i,{dx:i?-.32:.32,dy:.4});c.restore();
 });
 football(icon.getContext('2d'),48,48,42,-.2);
}
// Seeded decoration is rendered once on resize. The match has its own clock
// and random stream, independent of the number of frames drawn.
function backdrop(c,v){
 const {w,h,u,cx,cy}=v;
 let seed=84611;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 c.fillStyle=shade(c,cx,cy,Math.max(w,h)*.69,'#31844d','#082d2b');
 c.fillRect(0,0,w,h);
 // Woodland canopy around the little park.
 for(let i=0;i<Math.min(1700,w*h/(u*u)*.73);i++){
  const x=rnd()*w,y=rnd()*h,r=(.36+rnd()*1.14)*u;
  if(Math.abs(x-cx)<u*8&&Math.abs(y-cy)<u*8)continue;
  oval(c,x+.15*r,y+.36*r,r,r*.91,'#042d2faa');
  oval(c,x,y,r,r*.91,['#0f5445','#125844','#125c42','#166447','#176849'][i%5]);
  for(let j=0;j<7;j++){
   const a=TAU*rnd(),k=r*rnd()*.69,xx=x+Math.sin(a)*k,yy=y-Math.cos(a)*k;
   oval(c,xx,yy,r*.34,r*.174,['#88ab482b','#093e343d','#3a965451','#a4bd4635'][j%4],a);
  }
  if(i%11===1)for(let j=0;j<4;j++)oval(c,x+r*rnd()*.6,y-r*rnd()*.67,.11*u,.1*u,j%2?'#f9d879':'#fff4c4');
 }
 c.fillStyle=shade(c,cx,cy,Math.min(w,h)*.83,'#00271e14','#001e3173');
 c.fillRect(0,0,w,h);
 c.save();c.translate(cx,cy);if(v.wide)c.rotate(Math.PI/2);c.scale(u,u);c.translate(-W/2,-H/2);
 c.lineJoin='round';
 // Timber rebound boards, with a bright line on the lip.
 c.fillStyle='#061d27a1';c.fillRect(-.63,-.43,W+1.45,H+1.36);
 c.fillStyle='#754032';c.fillRect(-.57,-.59,W+1.14,H+1.17);
 c.fillStyle='#ecac56';c.fillRect(-.48,-.48,W+.96,H+.96);
 for(let i=0;i<2;i++){
  c.save();if(i){c.translate(W,H);c.rotate(Math.PI);}
  for(let j=0;j<H/2;j++){
   c.fillStyle=j%2?'#955333':'#a35c30';c.fillRect(-.43,j*2,.36,1.94);
   c.fillStyle='#cc8344';c.fillRect(-.42,j*2,.1,1.94);
   oval(c,-.25,j*2+.23,.05,.05,'#e1bd7f');
   if(j===3||j===H/2-4){
    c.fillStyle=i?'#12619d':'#e65743';c.fillRect(-.5,j*2,.48,1.89);
    for(let k=0;k<3;k++)poly(c,'#fffae67a',[-.49,j*2+k*.55+.21],[-.04,j*2+k*.55+.39],[-.04,j*2+k*.55+.61],[-.49,j*2+k*.55+.43]);
   }
  }
  for(const x of [0,W/2+GOAL/2]){
   c.fillStyle=i?'#1665ae':'#cc4133';c.fillRect(x,-.43,(W-GOAL)/2,.4);
   for(let j=0;j<(W-GOAL)/1.16-1;j+=2){
    c.fillStyle='#fff3c9';c.fillRect(x+j*.58,-.43,.57,.4);
   }
  }
  c.restore();
 }
 // Alternating cuts, grass flecks, sunshine across one corner.
 for(let i=0;i<16;i++){
  c.fillStyle=i%2?'#309856':'#279055';c.fillRect(0,i*H/16,W,H/16+.016);
 }
 c.fillStyle=shade(c,5.1,6.6,20,'#b3ec494c','#03724f0a');c.fillRect(0,0,W,H);
 c.fillStyle=shade(c,W/2,H/2,W*.9,'#07623c00','#043d3d5c');c.fillRect(0,0,W,H);
 for(let i=0;i<9000;i++){
  const x=rnd()*W,y=rnd()*H;
  c.fillStyle=i%2?'#d9f9af2c':'#06462227';c.fillRect(x,y,.035+rnd()*.074,.028+rnd()*.056);
 }
 c.lineWidth=.093;c.strokeStyle='#edffdbd6';c.strokeRect(.04,.04,W-.08,H-.08);
 line(c,[0,H/2],[W,H/2],.092,'#edffdbdf');
 c.beginPath();c.arc(W/2,H/2,W*.169,0,TAU);c.stroke();
 oval(c,W/2,H/2,.165,.165,'#ffffffed');
 for(let i=0;i<2;i++){
  c.save();if(i){c.translate(W,H);c.rotate(Math.PI);}
  const box=GOAL*.92,small=GOAL*.622;
  c.strokeRect(W/2-box,.05,2*box,H*.164);
  c.strokeRect(W/2-small,.05,2*small,H*.075);
  oval(c,W/2,H*.121,.135,.135,'#f5ffed');
  c.beginPath();c.arc(W/2,H*.121,H*.081,.59,Math.PI-.59);c.stroke();
  for(const x of [0,W]){
   c.beginPath();c.arc(x,.04,.84,x?Math.PI/2:0,x?Math.PI:Math.PI/2);c.stroke();
   const s=x?-1:1;
   line(c,[x,-.15],[x,-1.28],.105,'#512b28');line(c,[x-.02,-.19],[x-.02,-1.3],.063,'#ffe9b7');
   poly(c,'#572a31',[x,-1.31],[x+s*1.03,-.94],[x,-.54]);
   poly(c,i?'#42bffe':'#ff5743',[x,-1.35],[x+s,-.99],[x,-.65]);
  }
  const left=(W-GOAL)/2,right=W-left;
  const col=i?'#187ae7':'#f34634';
  poly(c,'#082c38ec',[left,0],[left+.31,-1.45],[right-.31,-1.45],[right,0]);
  c.fillStyle=i?'#125696':'#a93836';c.fillRect(left+.24,-1.54,GOAL-.48,.41);
  for(let j=0;j<=16;j++){
   const x=left+GOAL*j/16;
   line(c,[x,0],[x+(W/2-x)*.093,-1.31],.038,'#e2ffffa1');
  }
  for(let j=0;j<4;j++)line(c,[left+j*.074,-j*.35],[right-j*.074,-j*.35],.044,'#e9fffca6');
  for(const [x,s] of [[left,1],[right,-1]]){
   line(c,[x,0],[x+s*.28,-1.39],.21,'#dbedec');
   oval(c,x,.04,.218,.22,'#1c323e');oval(c,x,0,.17,.17,'#fffffa');
  }
  line(c,[left+.21,-1.52],[right-.21,-1.52],.133,col);
  line(c,[left+.23,-1.59],[right-.23,-1.59],.047,'#ffeac9');
  c.restore();
 }
 c.restore();
}
function guide(c,v,p,aim){
 const a=v.vector(aim.x,aim.y),power=aim.power;
 if(power<=0)return;
 const start=1.44*v.u,len=(2.65+power*3.3)*v.u;
 const col=power>.91?'#ffac34':'#ffec70';
 const t=Math.min(...['x','y'].map(k=>aim[k]>0?((k==='x'?W:H)-p[k])/aim[k]:aim[k]<0?-p[k]/aim[k]:Infinity));
 const speed=4+25*power**1.15;
 const distance=Math.min(t,speed*speed/16+.69)*v.u;
 c.save();c.rotate(Math.atan2(a.y,a.x));c.lineCap='round';c.lineJoin='round';
 for(let i=start;i<=distance;i+=v.u*.5)oval(c,i,0,.085*v.u,.085*v.u,'#fff9d6db');
 if(distance>start){
  c.strokeStyle='#fffbe7';c.lineWidth=.09*v.u;c.beginPath();c.arc(distance,0,.28*v.u,0,TAU);c.stroke();
 }
 const end=Math.min(len,Math.max(1.72*v.u,distance)),tip=end-.6*v.u;
 const arrow=[[start-.35*v.u,-.15*v.u],[tip,-.15*v.u],[tip,-.40*v.u],[end,0],[tip,.4*v.u],[tip,.15*v.u],[start-.35*v.u,.15*v.u]];
 poly(c,col,...arrow);c.strokeStyle='#483a23';c.lineWidth=.085*v.u;c.stroke();
 c.restore();
}
function runner(c,v,g,i,aim,clock,kick,step,reduce){
 const p=g.players[i],pos=v.screen(p.x,p.y),u=v.u,own=g.owner===i;
 const speed=Math.hypot(p.vx,p.vy),mark=i?'#ff5245':'#28acff';
 const won=g.scorer===i;
 const dir=(!i&&aim?.power)?aim:p;
 const d=v.vector(dir.dx??dir.x,dir.dy??dir.y);
 const size=u*2.51;
 const rise=won&&!reduce?Math.abs(Math.sin(clock*9))*u*.52:0;
 c.save();c.translate(pos.x,pos.y);
 oval(c,.09*u,.49*u,u*.92,u*.52,'#0a3f328c');
 oval(c,0,.15*u,.89*u,.88*u,mark+'7d');
 c.strokeStyle=i?'#ff8367':'#a8e8ff';c.lineWidth=u*.092;
 c.beginPath();c.arc(0,.15*u,.9*u,0,TAU);c.stroke();
 if(own&&g.shield>0){
  c.strokeStyle='#ffff9c';c.lineWidth=u*.14;c.beginPath();c.arc(0,.15*u,u*1.05,-Math.PI/2,-Math.PI/2+TAU*Math.min(1,g.shield/.84));c.stroke();
 }
 if(!i&&aim)guide(c,v,p,aim);
 if(i&&g.windup>0){
  c.strokeStyle='#ffb54d';c.lineWidth=.15*u;
  c.beginPath();c.arc(0,0,1.32*u,0,TAU);c.stroke();
 }
 if(!i&&g.phase==='ready'&&!aim){
  const y=-u*3.1;
  poly(c,'#035798',[-.38*u,y],[.38*u,y],[0,y+.41*u]);
  c.strokeStyle='#deffff';c.lineWidth=.08*u;c.stroke();
 }
 c.translate(0,-.28*u-rise);
 if(p.stun>0)c.rotate(.24*Math.sin(p.stun*16));
 c.scale(size/100,size/100);
 drawPlayer(c,i,{dx:d.x,dy:d.y,step,run:reduce?0:Math.min(1,speed/5),kick,mood:g.scorer===null?'idle':won?'win':'lose'});
 c.restore();
}
function goalkeeper(c,v,g,i,reduce,contact){
 const k=g.keepers[i],pos=v.screen(k.x,k.y),d=v.vector(k.dx,k.dy),u=v.u;
 const save=reduce?0:k.save/.32;
 c.save();c.translate(pos.x,pos.y);
 oval(c,.05*u,.52*u,.82*u,.43*u,'#093a37a3');
 oval(c,0,.12*u,.73*u,.73*u,team[i]+'98');
 c.strokeStyle=i?'#ffa28f':'#a8e8ff';c.lineWidth=.09*u;
 c.beginPath();c.arc(0,.12*u,.73*u,0,TAU);c.stroke();
 c.scale(u/52,u/52);
 drawKeeper(c,i,{dx:d.x,dy:d.y,dive:k.dive,save,wide:v.wide,contact,
  run:reduce?0:Math.min(1,Math.abs(k.vx)/4),step:g.time*18,
  mood:g.scorer===null?'idle':g.scorer===i?'win':'lose'});
 c.restore();
}
export function createView(ground,canvas){
 const staticCtx=ground.getContext('2d'),c=canvas.getContext('2d');
 let v,scale=1,spin=0,steps=[0,0],foot=[-1,-1],contacts=[],particles=[],trail=[];
 function resize(info,dpr){
  v=info;scale=Math.max(1,Math.min(dpr||1,2.55,Math.sqrt(2350000/(v.w*v.h))));
  for(const layer of [ground,canvas]){
   layer.width=Math.round(v.w*scale);layer.height=Math.round(v.h*scale);
  }
  staticCtx.setTransform(scale,0,0,scale,0,0);backdrop(staticCtx,v);
  c.setTransform(scale,0,0,scale,0,0);
 }
 function effect(g,name,i,clock,reduce){
  if(name==='kick')foot[i]=clock;
  if(reduce||!v)return;
  const goal=name==='goal',tackle=name==='tackle',save=name==='save';
  if(!goal&&!tackle&&!save&&name!=='block'&&name!=='post'&&name!=='kick')return;
  if(save){
   // Keep the glove on the contact point for the follow-through, even
   // when the ball is already travelling away by the next frame.
   const k=g.keepers[i],x=g.ball.x-k.x,y=g.ball.y-k.y;
   const ratio=1-(BR+.12)/Math.max(BR+.12,Math.hypot(x,y));
   contacts[i]=v.vector(x*ratio,y*ratio);
  }
  const pos=v.screen(g.ball.x,g.ball.y);
  for(let j=0;j<(goal?60:tackle||save?11:6);j++){
   const a=(j+.2)*2.39996,mag=v.u*(2+Math.random()*(goal?16:6));
   const life=goal?.7+Math.random()*.72:.25+Math.random()*.14;
   const palette=goal?[team[i],'#fff4da','#ffe061','#88ebff']:save?['#ffdb3a','#fff8c6',team[i]]:[team[i],'#fff7b5'];
   particles.push({x:pos.x,y:pos.y,vx:Math.cos(a)*mag,vy:Math.sin(a)*mag-(goal?3:0)*v.u,birth:clock,life,
    col:palette[j%palette.length],r:v.u*(goal?.33:.19),a,goal});
  }
 }
 function reset(){contacts=[];particles=[];trail=[];foot=[-1,-1];steps=[0,0];}
 function draw(g,aim,clock,dt,reduce){
  if(!v)return;
  const {w,h,u,screen}=v;
  c.clearRect(0,0,w,h);
  const ball=g.ball,b=screen(ball.x,ball.y),speed=Math.hypot(ball.vx,ball.vy);
  if(!reduce&&dt>0){
   spin+=speed*dt*.94;
   for(const [i,p] of g.players.entries())steps[i]+=Math.hypot(p.vx,p.vy)*dt*2.65;
  }
  if(!reduce&&g.owner===null&&speed>9){
   if(dt>0)trail.push(b);
   if(trail.length>8)trail.shift();
   for(const [j,t] of trail.entries())oval(c,t.x,t.y,u*.31,u*.31,'rgba(255,244,175,'+(.03+.043*j)+')');
  }else trail=[];
  // The aim guide, attackers and live ball all stay in front of the keepers.
  for(let i=0;i<2;i++)goalkeeper(c,v,g,i,reduce,contacts[i]);
  const front=screen(g.players[0].x,g.players[0].y).y>screen(g.players[1].x,g.players[1].y).y?0:1;
  for(const i of [1-front,front]){
   runner(c,v,g,i,aim,clock,Math.max(0,1-(clock-foot[i])/.24),steps[i],reduce);
  }
  // Keep the dribbling ball visible beyond the player's face when running upfield.
  if(g.owner!==null){
   const p=g.players[g.owner],pt=screen(p.x,p.y),d=v.vector(p.dx,p.dy);
   const length=u*(1.2+Math.max(0,-d.y)*.79);
   if(Math.hypot(b.x-pt.x,b.y-pt.y)<length){
    b.x=clamp(pt.x+d.x*length,v.cx-u*(v.wide?H:W)/2,v.cx+u*(v.wide?H:W)/2);
    b.y=clamp(pt.y+d.y*length,v.cy-u*(v.wide?W:H)/2,v.cy+u*(v.wide?W:H)/2);
   }
  }
  oval(c,b.x+.09*u,b.y+.24*u,.53*u,.33*u,'#16382ca9');
  football(c,b.x,b.y,Math.max(6.6,u*(BR+.112)),spin);
  particles=particles.filter(t=>clock-t.birth<t.life);
  for(const p of particles){
   const t=clock-p.birth;
   c.save();c.globalAlpha=Math.min(1,2*(1-t/p.life));
   c.translate(p.x+t*p.vx,p.y+t*p.vy+t*t*8*u);c.rotate(p.a+9*t);
   c.fillStyle=p.col;c.fillRect(-p.r/2,-p.r/2,p.r,p.r*.64);c.restore();
  }
 }
 return {resize,draw,effect,reset};
}
