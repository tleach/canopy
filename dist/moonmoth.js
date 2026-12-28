import {W,H,create,restore,step,steer,next,position,lightTime} from './moonmoth-engine.js';

const $=id=>document.getElementById(id);
const board=$('board'),ctx=board.getContext('2d'),panel=$('panel');
const key='anothergo.moonmoth.v1',sound=globalThis.canopySound;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let game,best=0,muted=false,warning=false,savedAt=0,confirming=false;
try{
 const save=JSON.parse(localStorage.getItem(key));
 game=restore(save?.game);
 if(Number.isSafeInteger(save?.best)&&save.best>0)best=save.best;
 muted=save?.muted===true;
}catch{}
game ||= create();
function save(){
 savedAt=game.clock;
 try{localStorage.setItem(key,JSON.stringify({game,best,muted}));}
 catch{
  if(warning)return;
  warning=true;$('notice').textContent='Storage full. This run may not be saved.';
  $('notice').hidden=false;setTimeout(()=>$('notice').hidden=true,3300);
 }
}
function play(name,n=0){if(!muted)sound?.play(name,n);}
function audio(){
 $('sound').setAttribute('aria-pressed',String(!muted && sound?.enabled()!==false));
}
$('sound').onclick=()=>{
 if(sound?.enabled()===false){
  $('notice').textContent='Enable game sounds in the library settings.';
  $('notice').hidden=false;setTimeout(()=>$('notice').hidden=true,2600);
  return;
 }
 muted=!muted;audio();save();play('tick');
};
sound?.onChange(audio);audio();

const TAU=Math.PI*2,S=50;
const px=i=>(i%W+.5)*S,py=i=>(Math.floor(i/W)+.5)*S;
const backdrop=document.createElement('canvas'),layer=backdrop.getContext('2d');
backdrop.width=board.width;backdrop.height=board.height;
function oval(c,x,y,rx,ry,fill,angle=0){
 c.beginPath();c.ellipse(x,y,rx,ry,angle,0,TAU);c.fillStyle=fill;c.fill();
}
function soft(c,x,y,r,color){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
 oval(c,x,y,r,r,g);
}
function rod(c,a,b,size,color){
 c.beginPath();c.moveTo(...a);c.lineTo(...b);c.lineWidth=size;c.strokeStyle=color;c.lineCap='round';c.stroke();
}
function star(c,x,y,r,fill){
 c.beginPath();c.moveTo(x,y-r);c.quadraticCurveTo(x,y,x+r*.8,y);
 c.quadraticCurveTo(x,y,x,y+r);c.quadraticCurveTo(x,y,x-r*.8,y);
 c.quadraticCurveTo(x,y,x,y-r);c.fillStyle=fill;c.fill();
}
function gradient(c,x,y,dist,...stops){
 const g=c.createLinearGradient(x,y,x,y+dist);
 stops.forEach((color,i)=>g.addColorStop(i/(stops.length-1),color));
 return g;
}
// The hedges are repainted only when a flower gate opens or a garden changes.
function garden(){
 const c=layer,w=backdrop.width,h=backdrop.height;
 let seed=19+game.stage;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 c.fillStyle=gradient(c,0,0,h,'#131438','#0c1332','#171235');c.fillRect(0,0,w,h);
 c.lineCap='round';c.lineJoin='round';
 const hedge=new Path2D();
 const cells=[];
 game.open.forEach((open,i)=>{
  if(open)return;
  const x=px(i),y=py(i);
  hedge.moveTo(x,y);hedge.lineTo(x+.05,y);
  if(i%W<W-1&&!game.open[i+1])hedge.lineTo(x+S,y);
  if(i<game.open.length-W&&!game.open[i+W]){hedge.moveTo(x,y);hedge.lineTo(x,y+S);}
  cells.push(i);
 });
 const stroke=(width,color)=>{
  c.lineWidth=width;c.strokeStyle=color;c.stroke(hedge);
 };
 c.save();c.translate(0,5);stroke(39,'#060d23');c.restore();
 c.shadowColor='#2bf5e861';c.shadowBlur=11;stroke(37,'#2aa999');c.shadowBlur=0;
 stroke(33,'#125b68');stroke(25,'#0a4259');
 c.save();c.translate(0,-3);stroke(28,gradient(c,0,0,h,'#125371','#185763','#104e61'));c.restore();
 for(const i of cells){
  const x=px(i),y=py(i);
  const patch=(x,y)=>{
   for(let j=0;j<14;j++){
    const t=j*2.4,rad=random()*11;
    const col=['#146268','#167770','#207982','#269684','#3fae90','#134362'][Math.floor(random()*6)];
    oval(c,x+Math.cos(t)*rad,y-2+Math.sin(t)*rad,2.3+random(),4+random()*2,col,t+.55);
   }
  };
  patch(x,y);
  if(i%W<W-1&&!game.open[i+1])patch(x+S*.5,y);
  if(i<game.open.length-W&&!game.open[i+W])patch(x,y+S*.5);
  if(random()>.65){
   const cx=x+random()*8-4,cy=y+random()*9-4;
   for(let j=0;j<5;j++){
    const a=j*TAU/5;
    oval(c,cx+Math.cos(a)*5,cy+Math.sin(a)*5,4.5,3.15,j<3?'#7862bf':'#b48af0',a);
   }
   oval(c,cx,cy,2.8,2.8,'#ffda85');
  }
 }
 for(const {gate} of game.gates){
  if(game.open[gate])continue;
  const x=px(gate),y=py(gate);
  soft(c,x,y,25,'#6e39bd');
  for(let j=0;j<6;j++){
   const a=j*TAU/6;
   oval(c,x+Math.sin(a)*8,y+Math.cos(a)*8,4.5,7,'#da93ff',-a);
  }
  oval(c,x,y,5,5,'#ffeb92');
 }
 for(let i=0;i<170;i++)star(c,random()*w,random()*h,random()*3,'#cffcff55');
}
const grains=document.createElement('canvas'),grainCtx=grains.getContext('2d');
grains.width=grains.height=32;
soft(grainCtx,16,16,15,'#ffac2888');
oval(grainCtx,16,16,5.3,5.3,'#ffbc42');oval(grainCtx,15.4,15,3.9,3.9,'#fff7b9');
function lantern(i,t){
 const x=px(i),y=py(i)+Math.sin(t*2+i)*2;
 soft(ctx,x,y,47+Math.sin(t*3+i)*7,'#ffbb4499');
 ctx.save();ctx.translate(x,y);
 rod(ctx,[0,-12],[0,-17],3,'#fff696');
 for(const side of [-1,1]){
  oval(ctx,side*4,-14,4.5,7,'#6addae',side*.97);
  oval(ctx,side*8,1,7,13,gradient(ctx,0,-11,25,'#ffb530','#ff7852','#fff2a2'),-side*.46);
 }
 oval(ctx,0,1,9,14,gradient(ctx,0,-11,25,'#ffffce','#ffc03a','#fff9b0'));
 star(ctx,0,2,10,'#fffef3');
 star(ctx,17,-13,4,'#fff798');star(ctx,-15,13,4,'#fff798');
 ctx.restore();
}
function moth(x,y,t){
 const beat=.79+.21*Math.cos(t*15);
 ctx.save();ctx.translate(x,y);
 if(game.power>0)soft(ctx,0,0,55,'#8afff6dc');
 else soft(ctx,0,0,44,'#fabb3d85');
 if(game.grace>0 && game.phase==='fly'){
  ctx.beginPath();ctx.arc(0,0,31,0,TAU);ctx.strokeStyle='#adfff480';ctx.lineWidth=2.5;ctx.stroke();
 }
 ctx.rotate(game.moth.dir===1?.21:game.moth.dir===3?-.21:0);
 for(const side of [-1,1]){
  ctx.save();ctx.scale(side,1);ctx.rotate(Math.sin(t*15)*.1);
  rod(ctx,[4,-7],[11,-23],2.8,'#ffd569');
  for(let j=0;j<4;j++)rod(ctx,[7+j,-13-2*j],[12+j,-13-2*j],1.3,'#ffeaae');
  ctx.scale(beat,1);
  oval(ctx,16,9,14,8,'#804019',-.1);
  oval(ctx,16,8,12,7,'#ffbc4f',-.1);
  oval(ctx,17,-4,19,11,'#82432a',-.69);
  oval(ctx,17,-4,18,10,gradient(ctx,0,-19,26,'#fff6bd','#ffe085','#ed9143'),-.69);
  oval(ctx,22,-7,6,6,'#e99231');oval(ctx,22,-7,3.6,3.6,'#fff8bd');
  oval(ctx,20,9,3,3,'#ffe899');
  ctx.restore();
 }
 oval(ctx,0,9,8,12,'#E48F31');
 const fuzz=gradient(ctx,0,-14,32,'#fffde2','#ffeab0','#ffbd57');
 for(let j=0;j<15;j++){
  const a=TAU*j/15;
  oval(ctx,Math.cos(a)*10,Math.sin(a)*10,4,4,fuzz);
 }
 oval(ctx,0,0,13,12,fuzz);
 for(const s of [-1,1]){
  oval(ctx,s*6,-1,3.6,4.55,'#301a26');
  oval(ctx,s*6-1,-2.6,1.45,1.45,'#fff');
  oval(ctx,s*8.6,4.3,2.5,1.55,'#f78f74');
 }
 oval(ctx,0,3,2.3,2.7,'#813642');oval(ctx,0,4.25,1.7,1.3,'#ff8092');
 ctx.restore();
}
function bat(a,t,j){
 const [x,y]=position(a),dim=game.power>0;
 ctx.save();ctx.translate((x+.5)*S,(y+.5)*S+Math.sin(t*3+j)*2);
 if(a.sleep>0){star(ctx,0,0,11,'#afdcff85');ctx.restore();return;}
 const hue=dim?'#49e8ff':'#975eea',eye=dim?'#fffbdc':'#ff795c';
 soft(ctx,0,0,38,dim?'#1fc1eb8f':'#9061e578');
 for(const s of [-1,1]){
  ctx.save();ctx.scale(s,1);ctx.rotate(Math.sin(t*12+j)*.31);
  ctx.beginPath();ctx.moveTo(8,-4);ctx.quadraticCurveTo(20,-22,33,-17);ctx.quadraticCurveTo(28,-11,32,4);
  ctx.quadraticCurveTo(24,0,21,10);ctx.quadraticCurveTo(15,5,11,13);ctx.closePath();
  ctx.fillStyle=gradient(ctx,0,-18,29,hue,dim?'#1a8cae':'#392476');ctx.fill();
  ctx.strokeStyle=hue;ctx.lineWidth=1.5;ctx.stroke();
  ctx.restore();
  oval(ctx,11*s,-11,5,11,hue,.45*s);
  oval(ctx,11*s,-11,2.7,7,dim?'#086a96':'#eb799a',.45*s);
 }
 oval(ctx,0,0,16,15,gradient(ctx,0,-14,27,dim?'#57c9ff':'#7352b3',dim?'#12679e':'#211450'));
 for(const s of [-1,1]){
  oval(ctx,s*6,0,4.7,5.5,eye);oval(ctx,s*6,0,2,3.6,'#141334');oval(ctx,s*6-1,-1,1.1,1.2,'#fff');
  oval(ctx,s*2.35,8.2,1.36,2.2,'#fffce2');
 }
 ctx.restore();
}

let last=0,elapsed=0,frame=0,particles=[],trail=[],pauseReason='',lifeLost=false;
let touch=null;
const fmt=n=>n.toLocaleString('en-GB');
function refresh(){
 best=Math.max(best,game.score);
 $('score').textContent=fmt(game.score);$('best').textContent=fmt(best);
 $('stage').textContent=game.stage;$('left').textContent=game.left;
 $('lives').setAttribute('aria-label',game.lives+' lives');
 [...$('lives').children].forEach((icon,i)=>icon.classList.toggle('lost',i>=game.lives));
 const active=game.phase==='fly';
 $('energy').hidden=!active||game.power<=0;
 const tip=game.phase==='ready'?(lifeLost?'Life lost · Swipe to fly again':'Swipe to fly and gather the pollen'):
  game.phase==='clear'?'Every flower is lit!':game.phase==='over'?'The garden is asleep':
  game.power>0?'Chase the glowing bats!':game.moth.dir<0?'Pick a direction to keep flying':
  game.food.includes(2)?'Light a lantern to chase the bats':'Avoid the red-eyed bats';
 if($('tip').textContent!==tip)$('tip').textContent=tip;
}
function burst(i,points){
 if(i===undefined||reduced)return;
 particles.push({i,start:elapsed,points});
}
function draw(){
 const t=reduced?0:elapsed;
 ctx.drawImage(backdrop,0,0);
 for(let i=0;i<game.food.length;i++){
  if(game.food[i]===1)ctx.drawImage(grains,px(i)-16,py(i)-16);
  if(game.food[i]===2)lantern(i,t);
 }
 const [u,v]=position(game.moth),x=(u+.5)*S,y=(v+.5)*S;
 for(const dot of trail){
  const a=1-(elapsed-dot.start)*4;
  if(a>0){ctx.globalAlpha=a*.72;oval(ctx,dot.x,dot.y,3+a*3,3+a*3,'#ffdf86');}
 }
 ctx.globalAlpha=1;
 game.bats.forEach((a,i)=>bat(a,t,i));
 moth(x,y,t);
 if(game.power>0)$('energy').firstElementChild.style.transform='scaleX('+(game.power/lightTime(game.stage))+')';
 for(const {i,start,points} of particles){
  const a=(elapsed-start)/.75;
  ctx.globalAlpha=Math.max(0,1-a*a);
  for(let j=0;j<10;j++){
   const f=TAU*j/10,r=15+38*a;
   star(ctx,px(i)+Math.cos(f)*r,py(i)+Math.sin(f)*r,5*(1-a),'#fff7af');
  }
  if(points){
   ctx.font='800 27px Outfit, sans-serif';ctx.textAlign='center';
   ctx.strokeStyle='#382951';ctx.lineWidth=5;ctx.fillStyle='#fff6bc';
   const label='+'+points,yy=py(i)-15-a*32;
   ctx.strokeText(label,px(i),yy);ctx.fillText(label,px(i),yy);
  }
 }
 ctx.globalAlpha=1;
}
function animate(now){
 frame=0;
 if(panel.open||document.hidden)return;
 const dt=last?Math.min(.105,(now-last)/1000):0;
 if(game.phase==='ready'&&dt&&dt<1/30){wake();return;}
 last=now;elapsed+=dt;
 if(game.phase==='fly'){
  const powered=game.power>0,wasStopped=game.moth.dir<0;
  const events=step(game,dt);
  for(const e of events){
   if(e.type==='collect')play('tick',(game.total-game.left)%5);
   else{
    play(e.type);
    if(e.type==='light'){garden();burst(e.gate);}
    if(e.type==='lose'){lifeLost=true;trail=[];}
    burst(e.at,e.points);
   }
  }
  if(!reduced&&game.moth.dir>=0){
   const [x,y]=position(game.moth);
   trail.push({x:(x+.5)*S,y:(y+.5)*S,start:elapsed});
  }
  if(events.length||powered!==(game.power>0)||wasStopped!==(game.moth.dir<0))refresh();
  if(game.phase!=='fly'||game.clock-savedAt>.85||events.some(e=>e.type==='light'))save();
 }
 trail=trail.filter(p=>elapsed-p.start<.25);
 particles=particles.filter(p=>elapsed-p.start<.75);
 draw();
 if(game.phase==='clear'||game.phase==='over'){show(game.phase);return;}
 if(game.phase==='fly'||!reduced)wake();
}
function wake(){if(!frame&&!panel.open&&!document.hidden)frame=requestAnimationFrame(animate);}
function pause(){
 cancelAnimationFrame(frame);last=frame=0;touch=null;
 save();
}
function show(reason){
 pause();
 pauseReason=reason;confirming=false;
 const clear=reason==='clear',over=reason==='over',rules=reason==='help',done=clear||over;
 $('heading').textContent=clear?'Garden '+game.stage+' cleared!':over?'Out of lives':rules?'How to play':'Flight paused';
 $('rules').hidden=!rules;$('summary').hidden=rules;
 $('summary').textContent=clear?'All pollen collected. '+(game.lives<3?'You earned a life! ':'')+fmt(game.score)+' points.':
  over?'Garden '+game.stage+' · '+fmt(game.score)+' points · Best '+fmt(best):
  'Garden '+game.stage+' · '+fmt(game.score)+' points · '+game.left+' to gather';
 $('restart').hidden=done;$('restart').textContent='Restart';
 $('resume').textContent=clear?'Next garden':over?'Play again':game.phase==='ready'?'Got it':'Resume';
 if(!panel.open)panel.showModal();
}
function resume(){
 if(pauseReason==='clear'||pauseReason==='over'||confirming){
  if(pauseReason==='clear'&&!confirming)next(game);else game=create();
  particles=[];trail=[];lifeLost=false;garden();
 }
 confirming=false;panel.close();refresh();save();last=0;wake();
}
function back(){
 if(confirming)show(pauseReason);else if(pauseReason!=='over'&&pauseReason!=='clear')resume();
}
$('resume').onclick=()=>{play('tick');resume();};
$('restart').onclick=()=>{
 if(confirming){back();return;}
 confirming=true;
 $('heading').textContent='Start a new run?';
 $('summary').hidden=false;$('rules').hidden=true;
 $('summary').textContent='Return to the first garden with three lives. Your best score stays.';
 $('restart').textContent='Cancel';$('resume').textContent='Restart';
};
panel.addEventListener('cancel',e=>{e.preventDefault();back();});
$('pause').onclick=()=>show('pause');
$('help').onclick=()=>show('help');
function fly(dir){
 if(panel.open)return;
 if(steer(game,dir)){lifeLost=false;refresh();wake();}
}
function swipe(e){
 if(touch?.id!==e.pointerId)return;
 const dx=e.clientX-touch.x,dy=e.clientY-touch.y;
 if(Math.max(Math.abs(dx),Math.abs(dy))<14)return;
 touch.x=e.clientX;touch.y=e.clientY;
 const dir=Math.abs(dx)>Math.abs(dy)?(dx>0?1:3):(dy>0?2:0);
 if(dir!==touch.dir){fly(dir);touch.dir=dir;}
}
const area=document.querySelector('.game');
area.addEventListener('pointerdown',e=>{
 if(e.target.closest('button,a')||e.button!==0||touch||panel.open)return;
 touch={x:e.clientX,y:e.clientY,id:e.pointerId,dir:-1};
 area.setPointerCapture(e.pointerId);
});
area.addEventListener('pointermove',swipe);
area.addEventListener('pointerup',e=>{swipe(e);if(touch?.id===e.pointerId)touch=null;});
area.addEventListener('pointercancel',e=>{if(touch?.id===e.pointerId)touch=null;});
const arrows=[...document.querySelectorAll('[data-dir]')];
for(const button of arrows){
 const d=Number(button.dataset.dir);
 button.onpointerdown=e=>{if(e.button===0)fly(d);};
 button.onclick=e=>{if(!e.detail)fly(d);};
}
const keys={arrowup:0,arrowright:1,arrowdown:2,arrowleft:3,w:0,d:1,s:2,a:3};
document.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||panel.open)return;
 const k=e.key.toLowerCase();
 if(k==='escape'||k==='p'){e.preventDefault();if(!e.repeat)show('pause');return;}
 if(!Object.hasOwn(keys,k))return;
 e.preventDefault();
 if(!e.repeat)fly(keys[k]);
});
function suspend(){
 if(game.phase==='fly'&&!panel.open)show('pause');
 else pause();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();else wake();});
window.addEventListener('pagehide',suspend);
window.addEventListener('pageshow',wake);
garden();refresh();draw();save();
if(game.phase==='fly')show('pause');
else if(game.phase==='ready')wake();
else show(game.phase);
