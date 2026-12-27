import {durations,newMatch,start,checkpoint,restore,advance,kick} from './kickabout-engine.js';
import {badges,layout,createView} from './kickabout-view.js';
import {makePitch} from './kickabout-pitch.js';

const $=id=>document.getElementById(id);
const pitch=$('pitch'),stick=$('stick'),pad=$('kick'),menu=$('menu');
const overhead=createView($('ground'),pitch);
let follow=null,view=overhead;
badges($('bear'),$('panda'),$('ballIcon'));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const names=['Park','Club','Pro'],key='canopy.kickabout.v1';
let data;
try{data=JSON.parse(localStorage.getItem(key));}catch{}
try{if(globalThis.WebGL2RenderingContext)follow=makePitch($('perspective'),$('radar'));}catch{}
if(follow&&data?.camera!=='above')view=follow;
const wins=names.map((_,i)=>Number.isSafeInteger(data?.wins?.[i])&&data.wins[i]>0?data.wins[i]:0);
let match=restore(data),frame=0,last=null,clock=0,map,move=null,pull=null,notice='',expiry=0;
// Finish games started before the clock was added under their original rules.
let legacy=!match.duration&&(data?.duration===undefined||data?.legacy===true);
let savedTime=match.remaining;
const keys=new Set();
const sound=(name,n=0)=>globalThis.canopySound?.play(name,n);
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
function save(){
 savedTime=match.remaining;
 try{localStorage.setItem(key,JSON.stringify({...checkpoint(match),wins,legacy,camera:view===follow?'follow':'above'}));$('warning').hidden=true;}
 catch{$('warning').hidden=false;}
}
function set(id,value){
 if($(id).textContent!==String(value))$(id).textContent=String(value);
}
function cancel(){
 move=pull=null;keys.clear();$('knob').style.transform='none';
}
function flash(msg,duration=.68){notice=msg;expiry=clock+duration;}
function event(name,side){
 const strength=Math.round(Math.hypot(match.ball.vx,match.ball.vy)/5);
 sound(name,clamp(strength,0,6));
 view.effect(match,name,side,clock,reduced.matches);
 if(match.owner!==0)pull=null;
 if(name==='goal'){
  cancel();notice='';
  if(!match.duration&&match.score[0]===3)wins[match.level]++;
 }else if(name==='save')flash(side?'Pip’s keeper saves!':'Great save!',.9);
 else if(name==='tackle')flash(side?'Pip tackles':'Great tackle!');
 else if(name==='block')flash(side?'Pip blocks':'You blocked!');
 else if(name==='post')flash('Off the post!');
 else if(name==='kick')flash(side?'Pip shoots!':'Shot!',.33);
 else if(name==='take')notice='';
}
function refresh(){
 const {level,phase,owner,score,scorer,duration,remaining}=match;
 const ready=phase==='ready',over=phase==='over',goal=phase==='goal';
 $('game').dataset.phase=phase;
 $('game').dataset.aiming=pull?'yes':'no';
 set('levelName',names[level]);set('you',score[0]);set('pip',score[1]);
 const seconds=Math.max(0,Math.ceil(remaining-1e-8));
 set('matchClock',duration?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):'First to 3');
 $('matchClock').dataset.mode=!duration?'classic':seconds<=10?'urgent':'timed';
 $('banner').hidden=!over&&!goal;
 if(goal||over){
  const result=scorer===null?'Draw':scorer?'Pip wins':'You win!';
  set('shout',over?result:(scorer?'Pip scores!':'Goal!'));
  set('result',over?names[level]+'  ·  '+score[0]+' – '+score[1]:score[0]+' – '+score[1]);
  $('banner').style.top=map.cy+'px';
 }
 $('go').hidden=!over;
 if(over)set('go',legacy?'Play 3 min':'Play again');
 const attack=map.wide?'Attack right':'Attack up';
 let title='',tip='';
 if(over){title='Full time';}
 else if(goal){title=!duration&&score[scorer]===3?'Full time':scorer?'Your restart':'Pip restarts';}
 else if(pull){
  const n=Math.round(100*pull.aim.power);
  title=n?n+'% power':(map.wide?'Pull left':'Pull down');
  tip=n?'Release to kick':'Drag to aim';
  $('power').style.transform='scaleX('+pull.aim.power+')';
 }else if(ready){
  title=owner?'Pip starts':attack;
  tip=owner?'Move to defend':'Move or pull to kick';
 }else if(owner===0){
  title='Your ball';tip=map.wide?'Pull left to kick':'Pull down to kick';
  if(match.players[0].y<10)tip='Aim for a corner';
 }else if(owner===1){
  title=match.windup>0?'Block!':'Tackle';tip='Run into Pip';
 }else{
  title='Loose ball';tip='Chase it down';
 }
 if(!pull&&!goal&&!over&&clock<expiry&&notice)title=notice;
 set('call',title);set('tip',tip);$('tip').hidden=!tip;
 $('gauge').hidden=!pull;
 pad.dataset.active=owner===0?pull?'yes':'no':'off';
 pad.setAttribute('aria-disabled',String(owner!==0));
}
function draw(dt=0){
 if(!map)return;
 refresh();view.draw(match,pull?.aim,clock,dt,reduced.matches);
}
function resize(){
 const w=pitch.clientWidth,h=pitch.clientHeight;
 if(!w||!h)return;
 const wide=w/h>=1.14;
 const top=$('header').getBoundingClientRect().bottom+(wide?5:0);
 const edge=$('controls').getBoundingClientRect();
 const side=Math.max(stick.getBoundingClientRect().right,w-pad.getBoundingClientRect().left)+3;
 const bottom=wide?Math.max(8,h-stick.getBoundingClientRect().bottom-12):h-edge.top;
 map=layout(w,h,top,bottom,side,wide);
 const close=view===follow;
 $('game').dataset.view=close?'follow':'above';
 $('perspective').hidden=$('radar').hidden=!close;
 $('ground').hidden=close;
 if(close){
  map.wide=false;map.world=(x,y)=>({x,y});map.screen=follow.screen;
  map.u=Math.min(w,h)*.093;
 }
 set('target',close?'straight ahead':wide?'on the right':'at the top');
 cancel();view.reset();view.resize(map,window.devicePixelRatio);draw();
}
function request(){
 if(!frame&&!menu.open&&!document.hidden)frame=requestAnimationFrame(loop);
}
function launch(){
 if(match.phase==='ready'){start(match);last=null;notice='';}
 request();
}
function keyboard(){
 const held=(a,b)=>Number(keys.has(a)||keys.has(b));
 return {x:held('ArrowRight','KeyD')-held('ArrowLeft','KeyA'),y:held('ArrowDown','KeyS')-held('ArrowUp','KeyW')};
}
function loop(now){
 frame=0;
 if(document.hidden||menu.open||!map)return;
 const elapsed=last===null?0:Math.max(0,(now-last)/1000);
 const dt=Math.min(.08,elapsed);last=now;clock+=dt;
 const k=keyboard();
 if(pull?.id==='key'){
  const d=Math.hypot(k.x,k.y);
  if(d)pull.aim=map.world(k.x/d,k.y/d);
  pull.aim.power=Math.min(1,.27+(clock-pull.since)*1.12);
 }
 const dir=move||(pull?.id==='key'?{x:0,y:0}:k);
 // Ease the action for both sides while aiming, keeping the countdown in real time.
 const focus=pull?.aim.power>0?clamp(.32+Math.max(0,clock-pull.since-.91)*.85,.32,1):1;
 const before=match.phase;
 const pace=focus*[.78,.87,.96][match.level];
 advance(match,dt*pace,map.world(dir.x,dir.y),Math.random,event,elapsed);
 if(match.phase!==before){
  if(match.phase==='over'){
   cancel();notice='';
   if(match.duration&&match.scorer===0)wins[match.level]++;
   sound(match.scorer===null?'draw':match.scorer?'error':'win');
  }
  save();
 }else if(savedTime-match.remaining>=3)save();
 draw(dt*pace);
 if(match.phase==='play'||match.phase==='goal'||pull||notice&&clock<expiry)request();
 else last=null;
}
function canPlay(){return map&&!menu.open&&!document.hidden&&(match.phase==='ready'||match.phase==='play');}
function beginMove(e){
 const r=stick.getBoundingClientRect();
 move={id:e.pointerId,x:0,y:0,cx:r.left+r.width/2,cy:r.top+r.height/2,r:r.width*.35};
}
function beginPull(e){
 if(pull||match.owner!==0)return false;
 const direct=e.currentTarget===pitch;
 if(direct){
  const p=match.players[0],origin=map.screen(p.x,p.y,1.3),b=map.screen(match.ball.x,match.ball.y,.38);
  const reach=Math.max(map.u*(view===follow?2.65:1.86),32);
  if(Math.min(Math.hypot(e.clientX-origin.x,e.clientY-origin.y),Math.hypot(e.clientX-b.x,e.clientY-b.y))>reach)return false;
 }
 const room=map.wide?e.clientX:map.h-e.clientY;
 const range=direct?clamp(map.u*4.85,65,123):map.wide?96:68;
 pull={id:e.pointerId,x:e.clientX,y:e.clientY,since:clock,range:clamp(room-10,32,range),aim:{x:0,y:-1,power:0}};
 return true;
}
function updatePointer(e){
 if(move?.id===e.pointerId){
  const dx=e.clientX-move.cx,dy=e.clientY-move.cy,d=Math.hypot(dx,dy);
  const speed=clamp((d-3)/(move.r-3),0,1);
  move.x=speed*dx/(d||1);move.y=speed*dy/(d||1);
  $('knob').style.transform='translate('+move.x*move.r*.79+'px,'+move.y*move.r*.79+'px)';
  if(speed>.04)launch();
 }else if(pull?.id===e.pointerId){
  const dx=pull.x-e.clientX,dy=pull.y-e.clientY,d=Math.hypot(dx,dy);
  pull.aim={...map.world(dx/(d||1),dy/(d||1)),power:clamp((d-8)/(pull.range-8),0,1)};
  draw();request();
 }
}
function shoot(){
 const aim=pull?.aim;pull=null;
 if(aim?.power>0&&match.owner===0){
  launch();kick(match,aim,event);
 }else if(match.owner===0){flash(map.wide?'Pull left':'Pull down');request();}
 draw();
}
function endPointer(e){
 if(move?.id===e.pointerId){move=null;$('knob').style.transform='none';}
 if(pull?.id!==e.pointerId)return;
 if(e.type==='pointerup'){updatePointer(e);shoot();}
 else{pull=null;draw();}
}
for(const el of [stick,pad,pitch]){
 el.addEventListener('pointerdown',e=>{
  if(!canPlay()||e.button!==0)return;
  e.preventDefault();
  if(el===stick){
   if(move)return;
   beginMove(e);
  }else if(el===pad&&match.owner!==0){
   flash('Win the ball');draw();request();return;
  }else if(!beginPull(e))return;
  el.setPointerCapture(e.pointerId);updatePointer(e);
 });
 el.addEventListener('pointermove',updatePointer);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(type,endPointer);
 el.addEventListener('contextmenu',e=>e.preventDefault());
}

function newGame(level,duration){
 cancel();legacy=false;match=newMatch(level,duration);clock=0;last=null;notice='';view.reset();save();
 if(menu.open)menu.close();
 draw();
}
$('go').onclick=()=>newGame(match.level,legacy?180:match.duration);
function panel(id,title){
 if(!menu.open)save();
 cancel();last=null;notice='';
 for(const name of ['instructions','options','confirmation'])$(name).hidden=name!==id;
 $('confirm').hidden=id!=='confirmation';
 set('heading',title);set('resume',id==='confirmation'?'Cancel':['play','goal'].includes(match.phase)?'Resume':'Back to game');
 if(!menu.open)menu.showModal();
 menu.scrollTop=0;draw();
}
function options(){
 $('follow').disabled=!follow;$('cameraHelp').hidden=!!follow;
 $('follow').setAttribute('aria-pressed',String(view===follow));
 $('above').setAttribute('aria-pressed',String(view===overhead));
 for(const d of durations)$('duration'+d).setAttribute('aria-pressed',String(d===match.duration));
 for(const i of [0,1,2])$('level'+i).setAttribute('aria-pressed',String(i===match.level));
 set('record',names[match.level]+' wins on this device · '+wins[match.level]);
 panel('options','Kickabout');
}
function rules(){panel('instructions','How to play');}
function camera(next){
 if(!next)return;
 view=next;resize();save();menu.close();
}
$('follow').onclick=()=>camera(follow);
$('above').onclick=()=>camera(overhead);
$('perspective').addEventListener('webglcontextlost',e=>{
 e.preventDefault();follow=null;view=overhead;resize();save();options();
});
function change(level,duration=match.duration){
 const fresh=match.phase==='ready'&&!match.score.some(Boolean)&&match.remaining===match.duration;
 if(match.phase==='over'||fresh){newGame(level,duration);return;}
 const format=duration?duration/60+' minutes':'First to 3';
 const title=duration!==match.duration?'Switch to '+format+'?':level!==match.level?'Switch to '+names[level]+'?':'New match?';
 set('confirmation','This will end the current match and reset the score. Your match wins will stay saved.');
 panel('confirmation',title);
 $('confirm').onclick=()=>newGame(level,duration);
}
for(const d of durations)$('duration'+d).onclick=()=>{if(d===match.duration&&!legacy)menu.close();else change(match.level,d);};
for(const i of [0,1,2])$('level'+i).onclick=()=>{if(i===match.level)menu.close();else change(i);};
$('restart').onclick=()=>change(match.level,legacy?180:match.duration);
$('pause').onclick=$('level').onclick=options;
$('help').onclick=$('rules').onclick=rules;
$('resume').onclick=()=>menu.close();
menu.addEventListener('close',()=>{last=null;pitch.focus({preventScroll:true});draw();request();});
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||menu.open||e.repeat)return;
 if(e.code==='KeyP'){options();return;}
 if(e.code==='Escape'&&pull){pull=null;draw();return;}
 if(!canPlay())return;
 if(e.code==='Space'){
  if(e.target?.tagName==='BUTTON'||e.target?.tagName==='A')return;
  e.preventDefault();
  if(!pull&&match.owner===0){
   const p=match.players[0],d=Math.hypot(9-p.x,p.y);
   pull={id:'key',since:clock,aim:{x:(9-p.x)/d,y:-p.y/d,power:.27}};
   request();
  }
 }else if(['ArrowLeft','ArrowUp','ArrowDown','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(e.code)){
  e.preventDefault();keys.add(e.code);launch();
 }
});
document.addEventListener('keyup',e=>{
 keys.delete(e.code);
 if(e.code==='Space'&&pull?.id==='key'){e.preventDefault();shoot();}
});
function leave(){
 cancel();last=null;
 if(!menu.open&&['play','goal'].includes(match.phase))options();
 else save();
}
window.addEventListener('blur',leave);
window.addEventListener('pagehide',leave);
window.addEventListener('pageshow',()=>{resize();last=null;request();});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)leave();else{last=null;request();}
});
new ResizeObserver(resize).observe(pitch);
resize();save();
