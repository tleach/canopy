import {holes,lie,inside} from './golf-course.js';
import {clubs,slope} from './golf-engine.js';
import {nextHole,restoreRound,record,swing,hit,putter,targetPlan,metres,format,total,clamp,distance,result} from './golf-round.js';
import {makeView,sampleAt} from './golf-view.js';
import {paintMap} from './golf-map.js';

const $=id=>document.getElementById(id);
const links=$('links'),menu=$('menu'),overlay=$('gesture'),ink=overlay.getContext('2d');
const key='canopy.golf.v1',sound=(name,n)=>globalThis.canopySound?.play(name,n);
let round=nextHole();
try{round=restoreRound(localStorage.getItem(key));}catch{$('warning').hidden=false;}
let view,h,setup,base,anim,frame=0,last=null,drag=null,mode,lookup,charge=0,keys=new Set();
let width=0,height=0,scale=1;
function write(state){
 try{localStorage.setItem(key,JSON.stringify(state));$('warning').hidden=true;}
 catch{$('warning').hidden=false;}
}
function set(id,text){$(id).textContent=text;}
function popup(id,title){
 cancel();
 for(const item of ['instructions','chart','clubs','scores','confirm','noGPU'])$(item).hidden=item!==id;
 set('heading',title);$('close').hidden=id==='noGPU';
 if(!menu.open)menu.showModal();
 menu.scrollTop=0;last=null;
}
function status(){
 const putt=setup.club===putter,club=clubs[setup.club],b=round.ball;
 set('left',metres(distance(b,h.pin)));
 const ground=lie(h,b.x,b.z);
 set('lie',ground[0].toUpperCase()+ground.slice(1)+' · Shot '+(round.strokes+1));
 const v=putt?slope(h,b.x,b.z):h.wind;
 const angle=Math.atan2(putt?-v.x:v.x,putt?v.z:-v.z)-setup.aim;
 $('arrow').style.transform='rotate('+angle+'rad)';
 const magnitude=Math.hypot(v.x,v.z);
 set('wind',putt?'Slope '+(magnitude*100).toFixed(1)+'%':'Wind '+magnitude.toFixed(1)+' m/s');
 set('club',club.name);set('range',club.carry+' m '+(putt?'roll':'carry'));
 set('power',Math.round(setup.power*100)+'%');
 $('mark').style.left=100*setup.power/1.07+'%';
 set('aim',Math.round((setup.aim-base.aim)*1800/Math.PI)/10+'°');
 set('swingHint',putt?'Swipe gently to putt':'Swipe up to swing');
 paintMap($('mini'),h,b,setup);
}
function display(){
 if(!view||!h||!width)return;
 const marker=view.draw(h,anim?.start||round.ball,setup,anim||{});
 const isPutt=setup.club===putter;
 $('marker').hidden=mode!=='ready'||!marker.visible||drag?.kind==='swing';
 if(!$('marker').hidden){
  $('marker').style.left=marker.x+'%';$('marker').style.top=marker.y+'%';
  set('marker',isPutt?'Cup':metres(distance(round.ball,setup.target)));
 }
}
function resize(){
 width=links.clientWidth;height=links.clientHeight;
 if(!width||!height||!view)return;
 scale=clamp(Math.min(width,height)/390,.78,1.35);
 overlay.width=width*2;overlay.height=height*2;ink.setTransform(2,0,0,2,0,0);
 view.resize(width,height);display();
}
function resetAim(){
 setup={...base};status();display();
}
function prepare(){
 h=holes[round.index];anim=null;mode='ready';drag=null;$('course').dataset.moving='no';
 $('outcome').hidden=$('flight').hidden=true;
 $('panel').hidden=$('map').hidden=false;
 $('fill').style.transform='scaleX(0)';
 set('number',String(h.number).padStart(2,'0'));set('name',h.name);
 set('par','Par '+h.par+' · '+h.length+' m');set('score',format(total(round.scores)));
 base=targetPlan(h,round.ball);
 resetAim();
 if(round.scores.length>round.index)finishHole();
}
function finishHole(){
 mode='scored';
 $('course').dataset.moving='yes';
 $('outcome').hidden=false;$('panel').hidden=$('map').hidden=$('marker').hidden=true;
 const final=round.scores.length===18;
 const n=round.scores[round.index];
 set('detail',final?'Rowan Vale · '+round.scores.reduce((a,b)=>a+b,0)+' strokes · '+format(total(round.scores)):
  'Hole '+h.number+' · '+n+' strokes · '+format(total(round.scores))+' overall');
 set('message',result(n,h.par));
 set('next',final?'View final scorecard':'Next hole');
 set('score',format(total(round.scores)));
}
function rotate(delta){
 if(mode!=='ready')return;
 setup.aim=clamp(setup.aim+delta,base.aim-Math.PI,base.aim+Math.PI);
 status();display();
}
function map(){
 if(mode!=='ready')return;
 popup('chart','Hole '+h.number+' · '+h.name);
 lookup=paintMap($('atlas'),h,round.ball,setup,true);
}
$('map').onclick=map;
$('atlas').onclick=e=>{
 const b=$('atlas').getBoundingClientRect();
 const target=lookup((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height);
 if(!inside(h,target.x,target.z)||distance(round.ball,target)<.1){
  set('heading','Pick a spot inside the course');return;
 }
 setup=targetPlan(h,round.ball,target);
 if(distance(round.ball,target)>clubs[0].carry*1.1)setup.power=1;
 menu.close();status();display();
};
$('auto').onclick=()=>{resetAim();menu.close();};
$('reset').onclick=resetAim;
$('bag').onclick=()=>{
 popup('clubs','Choose a club');
 $('clubs').innerHTML=clubs.map((c,i)=>'<button data-idx="'+i+'" aria-pressed="'+(setup.club===i)+'"><b>'+c.name+'</b><span>'+c.carry+' m '+(i===putter?'roll':'carry')+'</span></button>').join('');
};
$('clubs').onclick=e=>{
 const btn=e.target.closest('button');
 if(!btn)return;
 const i=Number(btn.dataset.idx),d=distance(round.ball,setup.target);
 setup.club=i;
 setup.power=i===base.club&&setup.target===base.target?base.power:clamp((d/clubs[i].carry)**(i===putter?.5:.6),.07,1.04);
 menu.close();status();display();
};
function card(){
 popup('scores','Rowan Vale');
 const scores=round.scores,strokes=scores.reduce((a,b)=>a+b,0);
 set('standing',scores.length+' of 18 · '+strokes+' strokes · '+format(total(scores))+' to par');
 $('table').innerHTML=holes.map((hole,i)=>'<div class="row '+(i===round.index?'current':'')+'"><b>'+hole.number+'</b><span>'+hole.name+'</span><small>Par '+hole.par+'</small><b>'+(scores[i]??(i===round.index?round.strokes||'–':'–'))+'</b></div>').join('');
}
$('card').onclick=card;
$('restart').onclick=()=>popup('confirm','New round?');
$('clear').onclick=()=>{round=nextHole();write(round);menu.close();prepare();};
$('help').onclick=()=>popup('instructions','Pinewater Golf');
$('close').onclick=()=>menu.close();
$('minus').onclick=()=>rotate(-(setup.club===putter?.25:.75)*Math.PI/180);
$('plus').onclick=()=>rotate((setup.club===putter?.25:.75)*Math.PI/180);
$('next').onclick=()=>{
 if(mode==='scored'){
  if(round.scores.length===18){card();return;}
  round=nextHole(round.scores);write(round);
 }
 if(mode==='result')round=anim.after;
 prepare();
};
function launch(input){
 if(mode!=='ready'||!input||menu.open)return;
 const play=hit(h,round.ball,setup,input),after=record(round,play);
 write(after);
 anim={play,after,start:round.ball,time:0,age:0,phase:0,power:input.power,contact:false,impacts:play.samples.filter(s=>s.phase==='bounce'||play.hazard==='water'&&s.t===play.duration),heard:0};
 mode='playing';last=null;$('course').dataset.moving='yes';
 $('panel').hidden=$('marker').hidden=$('map').hidden=true;
 $('flight').hidden=false;
 const curve=Math.abs(input.shape)<.1?'Straight':input.shape>0?'Fade':'Draw';
 set('flight',(setup.club===putter?'Putt':curve)+' · '+Math.round(input.power*100)+'%');
 schedule();
}
function settle(){
 const {play,after}=anim;
 $('flight').hidden=true;
 if(play.holed){
  round=after;sound('win');finishHole();return;
 }
 mode='result';
 const d=metres(distance(after.ball,h.pin));
 set('detail',metres(play.distance)+' shot · '+d+' to pin');
 const where=play.lie==='green'?'On the green':play.lie[0].toUpperCase()+play.lie.slice(1);
 const penalty=play.hazard==='water'?'Water · +1 stroke':'Out of bounds · +1';
 set('message',play.penalty?penalty:(play.hitTree?'Hit a tree · ':'')+where);
 set('next',play.penalty?(play.hazard==='out'?'Replay shot':'Play from drop'):'Next shot');
 $('outcome').hidden=false;
 if(play.penalty)sound('error');
}
function schedule(){
 if(!frame&&!menu.open&&!document.hidden)frame=requestAnimationFrame(loop);
}
function loop(t){
 frame=0;
 if(document.hidden||menu.open||!view)return;
 const dt=last===null?0:clamp((t-last)/1000,0,.066);last=t;
 if(charge){
  meter(clamp((t-charge)/1050,.06,1.07));schedule();
 }
 if(mode!=='playing')return;
 const a=anim,putt=setup.club===putter;
 a.age+=dt;
 const impact=putt?.54:.71;
 a.phase=a.age<impact?.56*a.age/impact:Math.min(1,.56+(a.age-impact)*.76);
 if(a.age>=impact&&!a.contact){
  sound(putt?'putt':'strike',Math.round(a.power*6));a.contact=true;
 }
 const elapsed=Math.max(0,a.age-impact);
 // Speed through the middle of a long flight. Let the player see the
 // final descent, every rebound and the run out at normal speed.
 const landing=a.impacts[0]?.t??a.play.duration;
 const cruise=Math.max(0,landing-.85)/1.72;
 const skip=putt?0:.72*clamp(elapsed-.48,0,cruise);
 a.time=Math.min(a.play.duration,elapsed+skip);
 while(a.heard<a.impacts.length&&a.impacts[a.heard].t<=a.time){
  const wet=a.play.hazard==='water'&&a.impacts[a.heard].t===a.play.duration;
  sound(wet?'splash':'bounce',a.heard++);
 }
 if(a.time>.62)set('flight',metres(distance(sampleAt(a.play.samples,a.time),round.ball))+' · '+Math.round(a.power*100)+'%');
 display();
 if(a.time>=a.play.duration&&a.phase>=.99)settle();
 else schedule();
}
function meter(power){
 $('fill').style.transform='scaleX('+power/1.07+')';
 set('swingHint',Math.round(power*100)+'% power');
}
function cancel(){
 charge=0;drag=null;keys.clear();ink.clearRect(0,0,width,height);
 if(mode==='ready'){
  $('fill').style.transform='scaleX(0)';status();
 }
}
const point=e=>({x:e.clientX,y:e.clientY,t:e.timeStamp});
links.addEventListener('pointerdown',e=>{
 if(mode!=='ready'||drag||charge||menu.open||e.button!==0)return;
 links.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,points:[point(e)],kind:'pending',aim:setup.aim};
});
function move(e){
 if(!drag||drag.id!==e.pointerId)return;
 const p=point(e),a=drag.points[0];
 drag.points.push(p);
 if(drag.kind==='pending'&&Math.hypot(p.x-a.x,p.y-a.y)>12)
  drag.kind=Math.abs(p.x-a.x)>Math.abs(p.y-a.y)*1.3?'aim':'swing';
 if(drag.kind==='aim'){
  const factor=setup.club===putter?.19:.84;
  rotate((p.x-a.x)/width*factor+drag.aim-setup.aim);
 }else if(drag.kind==='swing'){
  const input=swing(drag.points,scale,setup.club===putter);
  $('marker').hidden=true;
  ink.clearRect(0,0,width,height);ink.strokeStyle='#fff9bdde';ink.lineCap='round';ink.lineJoin='round';ink.lineWidth=5;
  ink.beginPath();for(const q of drag.points)ink.lineTo(q.x,q.y);ink.stroke();
  if(input)meter(input.power);
 }
}
links.addEventListener('pointermove',move);
links.addEventListener('pointerup',e=>{
 if(!drag||drag.id!==e.pointerId)return;
 move(e);const input=drag.kind==='swing'?swing(drag.points,scale,setup.club===putter):null;
 cancel();if(input)launch(input);else display();
});
for(const event of ['pointercancel','lostpointercapture'])links.addEventListener(event,e=>{
 if(drag?.id===e.pointerId){cancel();display();}
});
document.addEventListener('keydown',e=>{
 if(e.repeat||menu.open||e.ctrlKey||e.altKey||e.metaKey||mode!=='ready')return;
 if(e.code==='Escape'){cancel();return;}
 if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
  e.preventDefault();$(e.code==='ArrowLeft'?'minus':'plus').click();
 }
 if(e.code==='Space'&&e.target?.tagName!=='BUTTON'&&e.target?.tagName!=='A'&&!drag){
  e.preventDefault();charge=performance.now();schedule();
 }
 keys.add(e.code);
});
document.addEventListener('keyup',e=>{
 if(charge&&e.code==='Space'){
  e.preventDefault();
  const power=clamp((performance.now()-charge)/1050,.06,1.07);
  const shape=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
  cancel();launch({power,shape:setup.club===putter?0:shape,offset:0});
 }
 keys.delete(e.code);
});
menu.addEventListener('close',()=>{last=null;links.focus({preventScroll:true});display();schedule();});
window.addEventListener('blur',()=>{cancel();last=null;});
document.addEventListener('visibilitychange',()=>{last=null;if(document.hidden)cancel();else schedule();});
links.addEventListener('webglcontextlost',e=>{e.preventDefault();cancel();popup('noGPU','Graphics paused');});
links.addEventListener('webglcontextrestored',()=>{menu.close();resize();});
try{view=makeView(links,display);}catch(err){console.error(err);popup('noGPU','3D unavailable');}
if(view){
 new ResizeObserver(resize).observe(links);
 resize();prepare();
}
