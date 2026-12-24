import {createFrame,validFrame,legalTarget,placeCue,shoot,step,predict,BAULK,D,R} from './snooker-engine.js';
import {createView} from './snooker-view.js';
import {drills,drillFrame,passed} from './snooker-drills.js';

const $=id=>document.getElementById(id);
const canvas=$('table'),modal=$('modal'),view=createView(canvas);
const storage='canopy.snooker.v1';
const colourStyle={yellow:'#ffda2e',green:'#22a864',brown:'#b46633',blue:'#3983ff',pink:'#ff8daa',black:'#12131b',red:'#f32835',colour:'conic-gradient(#ffdc3f,#309c66,#ad6431,#407aff,#ff7d93,#222,#ffdc3f)'};
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const capital=s=>s[0].toUpperCase()+s.slice(1);
const centre=()=>({x:0,y:0});
function boundedSpin(x,y){
 if(!Number.isFinite(x)||!Number.isFinite(y))return centre();
 const scale=Math.max(1,Math.hypot(x,y));
 return {x:x/scale,y:y/scale};
}
const breakAim=Math.atan2(-.08,2.21);
const drillId=i=>Number.isInteger(i)&&i>=0&&i<drills.length;
let old;
try{old=JSON.parse(localStorage.getItem(storage));}catch{}
const completed=new Set(Array.isArray(old?.completed)?old.completed.filter(drillId):[]);
let match=validFrame(old?.frame)?old:{frame:createFrame()};
let drill=drillId(old?.practice?.index)&&validFrame(old.practice.frame)?old.practice.index:null;
let frame,aim,power,spin,mode;
let orbit=false,placing=false,custom=false,yaw=0,pitch=0,zoom=1,cuePitch=.32;
let last=0,animation=0,striking=false,started=0,noticeTimer,stored=true;
let gesture=null,drag=null,follow=null,backswing=0,previousFine=0;
const touches=new Map();
const busy=()=>frame.rolling||striking;
const finished=()=>frame.over||(drill!==null&&!!frame.lastShot);
const direction=()=>[Math.sin(aim),-Math.cos(aim)];
let sound=old?.sound===true,audio;
function restore(saved){
 frame=saved.frame;
 aim=Number.isFinite(saved.aim)?saved.aim:breakAim;
 power=Number.isFinite(saved.power)?clamp(Math.round(saved.power),1,100):72;
 spin=boundedSpin(saved.spin?.x,saved.spin?.y);
 mode=[0,1,2].includes(saved.mode)?saved.mode:2;
 orbit=placing=custom=false;zoom=1;cuePitch=.32;follow=null;previousFine=0;
 touches.clear();gesture=drag=null;
}
restore(drill===null?match:old.practice);
function save(){
 // The frame stays intact while the player works on practice shots.
 const current={frame,aim,power:drag?drag.before:power,spin,mode};
 if(drill===null)match=current;
 const practice=drill===null?null:{...current,index:drill};
 try{
  localStorage.setItem(storage,JSON.stringify({frame:match.frame,aim:match.aim,power:match.power,spin:match.spin,
    mode:match.mode,practice,completed:[...completed],sound}));
  stored=true;
 }catch{stored=false;}
}
function notice(text,timeout=2100){
 clearTimeout(noticeTimer);
 $('aimNotice').hidden=!text;
 $('aimNotice').textContent=text;
 if(text&&timeout)noticeTimer=setTimeout(()=>notice(''),timeout);
}

// Synthesise short impacts only after the player opts in. Throttle a packed break.
function enableAudio(){
 if(!sound)return;
 try{
  audio??=new (window.AudioContext||window.webkitAudioContext)();
  if(audio.state==='suspended')audio.resume().catch(()=>{});
 }catch{sound=false;}
}
const lastSound={};
function impact(kind,speed){
 if(!sound||!audio||audio.state!=='running')return;
 const t=audio.currentTime;
 if(t-lastSound[kind]<.021)return;
 lastSound[kind]=t;
 const [hz,length]=({ball:[1450,.046],rail:[167,.094],pocket:[98,.2],cue:[520,.075]})[kind];
 for(const scale of [1,2.61]){
  const tone=audio.createOscillator(),gain=audio.createGain();
  tone.frequency.value=hz*scale;
  tone.frequency.exponentialRampToValueAtTime(hz*scale*.72,t+length);
  gain.gain.setValueAtTime(Math.min(.13,.055*speed)/scale,t);
  gain.gain.exponentialRampToValueAtTime(.0001,t+length);
  tone.connect(gain);gain.connect(audio.destination);
  tone.start(t);tone.stop(t+length);
 }
}
$('sound').onclick=()=>{
 sound=!sound;enableAudio();impact('ball',1);
 $('sound').setAttribute('aria-pressed',String(sound));save();
};

function options(pull=drag?drag.value:0){
 const cue=follow?.origin||frame.balls[0];
 const low=mode===2&&!finished()&&(!frame.rolling||!!follow);
 const [dx,dz]=direction(),wide=canvas.clientWidth>canvas.clientHeight*1.14;
 const table={yaw:wide?Math.PI/2:0,pitch:wide ? .94 : clamp(.68*canvas.clientHeight/canvas.clientWidth,.78,1.12)};
 return {
  pitch:low?cuePitch:custom?pitch:mode===1?Math.PI/2-.0001:table.pitch,
  yaw:low?-aim:custom?yaw:table.yaw,
  zoom:!low&&mode===2?1:zoom,table,overview:follow?.overview||0,origin:follow?.origin,
  focus:low?{x:cue.x+dx*.6,z:cue.z+dz*.6}:null,
  angle:aim,placing,hideCue:finished()||frame.rolling,power,pull,spin
 };
}
function draw(pull){
 view.render(frame,options(pull));
}
function spinDot(id){
 $(id).style.left=(50+spin.x*40)+'%';
 $(id).style.top=(50-spin.y*40)+'%';
}
function spinLabel(){
 const names=[];
 if(Math.abs(spin.y)>.05)names.push(spin.y>0?'Topspin':'Backspin');
 if(Math.abs(spin.x)>.05)names.push(spin.x>0?'Right':'Left');
 return names.join(' · ')||'Centre';
}
function showSpin(){
 spinDot('spot');
 $('spin').classList.toggle('active',!!(spin.x||spin.y));
 $('spin').setAttribute('aria-label','Cue ball spin · '+spinLabel());
}
function showPower(){
 $('power').value=power;
 $('percent').textContent=power+'%';
 const fraction=drag?.value||0;
 $('pullLabel').textContent=fraction?power+'%':'Pull';
 $('shaft').style.transform='translateY('+fraction*85+'%)';
 $('gauge').style.transform='scaleY('+fraction+')';
}
function updateButtons(){
 const training=drill!==null,solo=frame.players===1;
 $('oneLabel').textContent=training?'Drill':solo?'Score':'Player 1';
 $('twoLabel').textContent=training?'Cleared':solo?'Break':'Player 2';
 $('score1').textContent=training?drill+1:frame.scores[0];
 $('score2').textContent=training?completed.size+'/'+drills.length:solo?frame.breakScore:frame.scores[1];
 $('one').classList.toggle('active',!solo&&frame.player===0);
 $('two').classList.toggle('active',!solo&&frame.player===1);
 $('onLabel').textContent=training?'Shot':'Ball on';
 $('target').textContent=training?drills[drill].title:frame.over?'Frame':frame.target==='colour'?'Any colour':capital(frame.target);
 $('ball').style.background=colourStyle[frame.target];
 $('ball').hidden=frame.over||training;
 showPower();showSpin();
 $('sound').setAttribute('aria-pressed',String(sound));
 $('adjust').value=0;previousFine=0;
 $('strike').disabled=busy()||!!drag;
 $('strike').textContent=finished()?'Result':busy()?'Playing…':'Strike';
 $('place').disabled=busy()||!frame.inHand||finished()||!!drag;
 // Leave the power lane in place beside the overview so the table doesn't
 // jump sideways as soon as the player lets go.
 $('pull').disabled=busy()||finished()||placing||orbit;
 $('pull').hidden=mode===2&&$('pull').disabled;
 for(const id of ['left','right','adjust','power','spin'])$(id).disabled=busy()||finished()||!!drag;
 for(const id of ['view','orbit','resetView','new','drills','help'])$(id).disabled=busy()||!!drag;
 $('orbit').setAttribute('aria-pressed',String(orbit));
 $('place').setAttribute('aria-pressed',String(placing));
 $('table').classList.toggle('orbit',orbit);
 $('stage').classList.toggle('full',mode!==2);
 $('state').classList.toggle('goal',training);
 $('angle').textContent=custom?'View':['Table','Above','Cue'][mode];
 $('resetView').hidden=busy()||(!custom&&zoom===1&&cuePitch===.32);
 $('state').textContent=!stored?'Storage unavailable · progress may be lost':finished()?training?'Shot complete':'Frame complete':
  placing?'Tap inside the D to place the white':orbit?'Drag to orbit · Tap Orbit again to aim':
  busy()?'Balls in motion':drag?'Release to shoot · Slide left to cancel':
  training?drills[drill].goal:frame.message==='Break off on a red'?'Drag to aim · Pull the cue down to shoot':frame.message;
}
function resetCamera(){
 custom=orbit=placing=false;zoom=1;mode=2;cuePitch=.32;
 notice('');updateButtons();draw();save();
}
function chooseAim(){
 const cue=frame.balls[0],distance=b=>Math.hypot(b.x-cue.x,b.z-cue.z);
 const options=frame.balls.filter(b=>legalTarget(frame,b)).sort((a,b)=>distance(a)-distance(b));
 for(const b of options){
  const next=Math.atan2(b.x-cue.x,cue.z-b.z);
  if(predict(frame,Math.sin(next),-Math.cos(next)).ball===b){aim=next;return;}
 }
 if(options.length)aim=Math.atan2(options[0].x-cue.x,cue.z-options[0].z);
}
function aimFeedback(){
 const b=predict(frame,...direction()).ball;
 if(!b||!legalTarget(frame,b))notice(!b?'Cushion first':'First contact · '+b.colour+' (foul)',1600);
 else notice('');
}
function aimAt(e){
 const r=canvas.getBoundingClientRect();
 const p=view.point((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
 if(!p)return;
 const cue=frame.balls[0];
 if(placing){
  const dx=p.x,dz=Math.max(0,p.z-BAULK);
  const k=Math.min(1,(D-.0001)/(Math.hypot(dx,dz)||1));
  if(Math.hypot(dx,p.z-BAULK)>D+.11||p.z<BAULK-.08||!placeCue(frame,dx*k,BAULK+dz*k)){
   notice('Choose a free spot inside the D');return;
  }
  gesture.placed=true;
  notice('');chooseAim();
 }else if(Math.hypot(p.x-cue.x,p.z-cue.z)>.03){
  const target=!gesture.moved&&frame.balls.find(b=>b.alive&&b!==cue&&Math.hypot(b.x-p.x,b.z-p.z)<R);
  aim=Math.atan2((target||p).x-cue.x,cue.z-(target||p).z);
  aimFeedback();
 }
 draw();
}
function startOrbit(){
 const o=options();
 yaw=o.yaw;pitch=o.pitch;custom=true;mode=0;
}
function pinchDistance(){
 const [a,b]=[...touches.values()];
 return Math.hypot(a.x-b.x,a.y-b.y);
}
canvas.addEventListener('pointerdown',e=>{
 if(busy()||drag||modal.open||touches.size>=2)return;
 e.preventDefault();canvas.setPointerCapture(e.pointerId);
 touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(touches.size===2){
  gesture={pinch:Math.max(1,pinchDistance()),zoom};return;
 }
 const turning=orbit||e.shiftKey||e.button===2||finished();
 if(turning)startOrbit();
 gesture={id:e.pointerId,x:e.clientX,y:e.clientY,turning,yaw,pitch,aim,cuePitch};
});
canvas.addEventListener('pointermove',e=>{
 if(!gesture||!touches.has(e.pointerId))return;
 touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(gesture.pinch){
  if(touches.size===2){
   const target=gesture.zoom*pinchDistance()/gesture.pinch;
   zoom=mode===2?clamp(target,.8,1.65):clamp(target,1,2.5);
   $('resetView').hidden=false;draw();
  }
  return;
 }
 if(gesture.id!==e.pointerId)return;
 const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
 if(!gesture.moved&&Math.hypot(dx,dy)<4)return;
 gesture.moved=true;
 if(gesture.turning){
  yaw=gesture.yaw-dx*.009;pitch=clamp(gesture.pitch+dy*.007,.27,Math.PI/2-.0001);
  $('resetView').hidden=false;draw();
 }else if(mode===2){
  // Short drags let you feather the aim. Longer swipes turn around the white.
  if(!gesture.axis)gesture.axis=Math.abs(dx)>Math.abs(dy)?'aim':'lift';
  if(gesture.axis==='aim'){
   aim=gesture.aim+dx*(.00068+Math.min(.0045,Math.abs(dx)*.000025))/zoom;aimFeedback();
  }else{
   cuePitch=clamp(gesture.cuePitch-dy*.0035,.1,.9);
   $('resetView').hidden=false;
  }
  draw();
 }else aimAt(e);
});
function endGesture(e){
 if(!touches.delete(e.pointerId))return;
 if(gesture?.id===e.pointerId&&e.type==='pointerup'){
  if(!gesture.turning&&!gesture.moved&&!busy()&&!finished())aimAt(e);
  if(gesture.placed){placing=false;mode=placeView;}
  updateButtons();draw();save();
 }
 if(!touches.size)gesture=null;
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,endGesture);
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{
 e.preventDefault();
 if(busy()||drag)return;
 const target=zoom*Math.exp(-e.deltaY*.0012);
 zoom=mode===2?clamp(target,.8,1.65):clamp(target,1,2.5);
 $('resetView').hidden=!custom&&zoom===1&&cuePitch===.32;draw();
},{passive:false});

// A direct pull already drew the cue back. Only animate its forward stroke.
function animate(now){
 animation=0;
 if(document.hidden)return;
 let pull=0;
 if(striking){
  const t=reduced?1:clamp((now-started)/(backswing?95:240),0,1);
  if(t<1)pull=backswing?backswing*(1-t*t):(t<.67?t/.67:(1-t)/.33)*power/100;
  else{
   striking=false;
   const cue=frame.balls[0],speed=.18+power*.0532;
   if(mode===2&&!reduced)follow={origin:{x:cue.x,z:cue.z},elapsed:0,overview:0};
   shoot(frame,...direction(),speed,spin);
   impact('cue',speed);
   last=now;save();updateButtons();
  }
 }
 if(frame.rolling){
  const dt=clamp((now-last)/1000,0,.1);last=now;
  step(frame,dt,impact);
  if(follow){
   follow.elapsed+=dt;
   const t=clamp((follow.elapsed-.24)/.78,0,1);
   follow.overview=t*t*(3-2*t);
  }
  if(!frame.rolling){
   follow=null;
   if(drill===null){
    spin=centre();
    if(!frame.over)chooseAim();
   }else if(passed(drill,frame))completed.add(drill);
   save();updateButtons();
   if(finished())result();
  }
 }
 draw(pull);
 if(busy())schedule();
}
function schedule(){if(!animation&&!document.hidden)animation=requestAnimationFrame(animate);}
function strike(amount=0){
 if(busy()||drag||modal.open||document.hidden)return;
 if(finished()){result();return;}
 notice('');orbit=placing=false;gesture=null;touches.clear();
 enableAudio();backswing=amount;
 striking=true;started=performance.now();save();updateButtons();schedule();
}
$('strike').onclick=()=>strike();
$('power').oninput=()=>{power=Number($('power').value);showPower();draw();};
$('power').onchange=save;
$('adjust').oninput=()=>{
 const next=Number($('adjust').value);
 nudge((next-previousFine)*.00075);previousFine=next;
};
$('adjust').onchange=()=>{previousFine=0;$('adjust').value=0;save();};
function nudge(amount){
 if(busy()||drag||finished())return;
 aim+=amount;aimFeedback();draw();
}
$('left').onclick=()=>{nudge(-.0009);save();};
$('right').onclick=()=>{nudge(.0009);save();};
const handle=$('pull');
handle.addEventListener('pointerdown',e=>{
 if(e.button!==0||touches.size||busy()||drag||finished()||modal.open||placing||orbit)return;
 e.preventDefault();handle.setPointerCapture(e.pointerId);
 const r=handle.getBoundingClientRect();
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,before:power,value:0,travel:Math.max(58,Math.min(.67*r.height,r.top+r.height-e.clientY))};
 notice('');updateButtons();
});
function pullCue(e){
 if(!drag||drag.id!==e.pointerId)return;
 const dy=e.clientY-drag.y;
 const cancelled=e.clientX<drag.x-52;
 drag.value=cancelled||dy<6?0:Math.max(.01,Math.round(100*Math.min(1,dy/drag.travel)**1.28)/100);
 power=drag.value?Math.round(drag.value*100):drag.before;
 notice(cancelled?'Release to cancel':drag.value?power+'% · Release to shoot':'',0);
 showPower();draw();
}
function cancelPull(){
 if(!drag)return;
 power=drag.before;drag=null;notice('');updateButtons();draw();
}
handle.addEventListener('pointermove',pullCue);
handle.addEventListener('pointerup',e=>{
 if(!drag||drag.id!==e.pointerId)return;
 pullCue(e);
 if(!drag.value){cancelPull();return;}
 const value=drag.value;
 drag=null;strike(value);
});
for(const event of ['pointercancel','lostpointercapture'])handle.addEventListener(event,e=>{
 if(drag?.id===e.pointerId)cancelPull();
});
handle.addEventListener('contextmenu',e=>e.preventDefault());
handle.onclick=e=>{
 if(!busy()&&!drag&&!modal.open){
  if(e.detail===0)$('power').focus();
  notice('Pull down to shoot, or set Power and tap Strike');
 }
};

let placeView=2;
$('view').onclick=()=>{
 mode=custom?2:(mode+1)%3;custom=orbit=placing=false;zoom=1;cuePitch=.32;
 notice(['Table view · Tap to aim','Overhead view · Tap to aim','Cue view · Slide sideways to aim'][mode]);
 updateButtons();draw();save();
};
$('orbit').onclick=()=>{
 orbit=!orbit;placing=false;
 if(mode===2){mode=0;custom=false;zoom=1;cuePitch=.32;}
 notice('');updateButtons();draw();
};
$('place').onclick=()=>{
 placing=!placing;orbit=false;
 if(placing){placeView=mode;mode=1;custom=false;zoom=1;}
 else mode=placeView;
 notice('');updateButtons();draw();
};
$('resetView').onclick=resetCamera;
document.addEventListener('keydown',e=>{
 if(modal.open||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('input,button,a'))return;
 if(e.key==='Escape'){cancelPull();return;}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();nudge((e.key==='ArrowLeft'?-1:1)*(e.shiftKey ? .0005 : .003));save();}
 if(e.code==='Space'){e.preventDefault();if(!e.repeat)strike();}
});
function panel(title,body){
 notice('');
 $('sheet').innerHTML='<h2 id="heading">'+title+'</h2>'+body;
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
}
$('spin').onclick=()=>{
 panel('Cue ball spin','<div id="spinPanel"><p>Move the dot above centre for follow, below for screw back, or sideways for side spin.</p>'+
  '<div id="contact" role="group" tabindex="0" aria-label="Strike point. Tap, drag or use the arrow keys to adjust." class="white"><i id="marker"></i></div>'+
  '<output id="spinValue" aria-live="polite"></output><div class="options"><button id="centre">Centre</button><button id="done" class="primary">Done</button></div></div>');
 const pad=$('contact');
 let finger=null;
 function setSpin(x,y){
  spin=boundedSpin(x,y);
  const magnitude=Math.hypot(spin.x,spin.y);
  if(magnitude<.06)spin=centre();
  $('spinValue').textContent=spinLabel()+(spin.x||spin.y?' · '+Math.round(100*magnitude)+'%':'');
  spinDot('marker');showSpin();draw();
 }
 function move(e){
  if(finger!==e.pointerId)return;
  const r=pad.getBoundingClientRect();
  setSpin(((e.clientX-r.left)/r.width-.5)/.4,(.5-(e.clientY-r.top)/r.height)/.4);
 }
 pad.addEventListener('pointerdown',e=>{
  if(finger!==null)return;
  e.preventDefault();pad.setPointerCapture(e.pointerId);finger=e.pointerId;move(e);
 });
 pad.addEventListener('pointermove',move);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(type,e=>{
  if(e.pointerId===finger){if(e.type==='pointerup')move(e);finger=null;save();}
 });
 pad.addEventListener('keydown',e=>{
  const delta={ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,.1],ArrowDown:[0,-.1]}[e.key];
  if(delta){e.preventDefault();setSpin(spin.x+delta[0],spin.y+delta[1]);save();}
 });
 $('centre').onclick=()=>{setSpin(0,0);save();};
 $('done').onclick=()=>{modal.close();save();};
 setSpin(spin.x,spin.y);
};
function changeTable(){
 modal.close();save();notice('');updateButtons();draw();
 if(finished())result();
}
function startDrill(index,retry=false){
 const next={frame:drillFrame(index),power:retry?power:35,spin:retry?spin:centre(),aim};
 restore(next);drill=index;
 if(!retry)chooseAim();
 changeTable();
}
function returnToFrame(){
 drill=null;restore(match);changeTable();
}
function drillList(){
 panel('Shot drills','<p>One shot per challenge. Your regular frame stays saved.</p>'+
  drills.map((d,i)=>'<button class="drill" id="drill'+i+'"><b>'+(i+1)+'</b><span>'+d.title+'</span><i>'+(completed.has(i)?'✓':'›')+'</i></button>').join('')+
  '<button class="primary" id="resume">'+(drill===null?'Close':'Return to frame')+'</button>');
 drills.forEach((_,i)=>$('drill'+i).onclick=()=>startDrill(i));
 $('resume').onclick=()=>{if(drill===null)modal.close();else returnToFrame();};
}
$('drills').onclick=drillList;
function result(){
 if(drill!==null){
  const d=drills[drill],won=passed(drill,frame);
  const next=won&&drill<drills.length-1;
  const shot=frame.lastShot;
  const outcome=shot?.potted?.includes(0)?'The white went in.':shot?.first===null?'You missed the red.':
   !shot?.points?'No red potted.':drill===1?'That was a middle pocket.':drill===2?'The far red stayed up.':
   drill===5?'The red went straight in.':'The white finished on the wrong side of the line.';
  panel(won?'Shot made':'Try again',
   '<p><strong>'+d.title+'</strong> · '+(won?completed.size+' of '+drills.length+' drills cleared':d.goal)+'</p>'+
   (won?'':'<p>'+outcome+' '+d.tip+'</p>')+
   (next?'<button id="advance" class="primary">Next drill</button>':'')+
   '<button id="retry" class="'+(won?'':'primary')+'">Retry shot</button><button id="list">All drills</button><button id="back">Return to frame</button>');
  if(next)$('advance').onclick=()=>startDrill(drill+1);
  $('retry').onclick=()=>startDrill(drill,true);
  $('list').onclick=drillList;$('back').onclick=returnToFrame;
  return;
 }
 const s=frame.scores;
 panel(frame.players===2?'Player '+(s[0]>s[1]?1:2)+' wins':'Frame complete',
 '<p>'+(frame.players===2?s[0]+' – '+s[1]:s[0]+' points · '+s[1]+' foul points')+'</p><p>Best break <strong>'+frame.bestBreak+'</strong></p><button class="primary" id="again">New frame</button><a href="./">Back to Canopy</a>');
 $('again').onclick=optionsPanel;
}
function optionsPanel(){
 let players=match.frame.players,reds=match.frame.reds;
 panel('New frame','<h3>Players</h3><div class="options"><button id="solo">Practice</button><button id="duo">Two players</button></div><h3>Reds</h3><div class="options"><button id="short">6 reds</button><button id="full">15 reds</button></div>'+
  '<p>Share one device for two players. Starting a new frame replaces your saved frame.</p><button id="start" class="primary">Start frame</button><button id="cancel">Cancel</button>');
 function show(){
  for(const [id,selected] of Object.entries({solo:players===1,duo:players===2,short:reds===6,full:reds===15}))$(id).setAttribute('aria-pressed',String(selected));
 }
 $('solo').onclick=()=>{players=1;show();};$('duo').onclick=()=>{players=2;show();};
 $('short').onclick=()=>{reds=6;show();};$('full').onclick=()=>{reds=15;show();};
 $('start').onclick=()=>{
  drill=null;restore({frame:createFrame(reds,players)});changeTable();
 };
 $('cancel').onclick=()=>modal.close();
 show();
}
$('new').onclick=optionsPanel;
$('help').onclick=()=>{
 panel('How to play',(drill===null?'':'<p><strong>'+drills[drill].title+'</strong> · '+drills[drill].tip+'</p>')+
  '<p><strong>Aim.</strong> Tap a ball or drag sideways in Cue view. Drag up to look over the shot. Use Fine aim or the arrows for a small correction. Pinch to zoom.</p>'+
  '<p><strong>Shoot.</strong> Pull the cue on the right down and release. A longer pull hits harder. Slide left or back to the start to cancel. You can also set Power and tap Strike.</p>'+
  '<p><strong>Spin.</strong> Tap Spin to move the strike point. High makes the white follow the ball. Low can draw it back. Left and right change the bounce off cushions.</p>'+
  '<p>The gold line shows the object ball’s path and the blue line shows the white’s. Coral warns of a foul. A dim line means the white may stop short.</p>'+
  '<p>The camera cycles through Cue, Table and Above. Tap Orbit and drag to look around. Tap it again to aim. Place lets you move the white inside the D before a break or after potting the white.</p>'+
  '<p>Alternate reds (1) with a colour. The first colour hit is your nomination. After the last red and its colour, clear yellow (2), green (3), brown (4), blue (5), pink (6), then black (7).</p>'+
  '<p>Keep playing after a legal pot. Fouls award at least four points to your opponent. Practice tracks fouls separately. Free balls and referee calls are omitted.</p>'+
  '<p>Tap the circular arrow for a new frame. This frame uses '+match.frame.reds+' reds. '+(view.gpu?'WebGL 2 rendering':'Canvas rendering')+'.</p><button id="got" class="primary">Got it</button>');
 $('got').onclick=()=>modal.close();
};
new ResizeObserver(()=>draw()).observe($('stage'));
canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();notice('Restoring table…',0);});
canvas.addEventListener('webglcontextrestored',()=>{notice('');draw();});
function suspend(){
 cancelPull();gesture=null;touches.clear();save();
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){suspend();return;}
 last=performance.now();draw();if(busy())schedule();
});
window.addEventListener('pagehide',suspend);
window.addEventListener('pageshow',()=>{last=performance.now();if(busy())schedule();});
save();updateButtons();draw();
if(finished())result();
else if(frame.rolling){last=performance.now();schedule();}
