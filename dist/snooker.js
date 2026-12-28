import {createFrame,validFrame,legalTarget,placeCue,shoot,step,predict,guides,cueSpeed,BAULK,D,R} from './snooker-engine.js';
import {createView} from './snooker-view.js';
import {drills,drillFrame,passed} from './snooker-drills.js';
import {opponents,planTurn} from './snooker-cpu.js';

const $=id=>document.getElementById(id);
const canvas=$('table'),modal=$('modal'),view=createView(canvas);
// iOS can decline orientation locking, especially in a Safari tab.
// Keep the displayed table and its touch coordinates landscape either way.
function lockLandscape(){
 try{window.screen?.orientation?.lock?.('landscape')?.catch(()=>{});}catch{}
}
const rotated=()=>window.innerHeight>=window.innerWidth;
function local(el,e){
 const r=el.getBoundingClientRect();
 return rotated()?{x:e.clientY-r.top,y:r.left+r.width-e.clientX,w:r.height,h:r.width}:
  {x:e.clientX-r.left,y:e.clientY-r.top,w:r.width,h:r.height};
}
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
const beaten=new Set(opponents.filter(o=>Array.isArray(old?.beaten)&&old.beaten.includes(o.id)).map(o=>o.id));
let match=validFrame(old?.frame)?old:{frame:createFrame()};
let drill=drillId(old?.practice?.index)&&validFrame(old.practice.frame)?old.practice.index:null;
let frame,aim,power,spin,mode;
let orbit=false,placing=false,custom=false,yaw=0,pitch=0,zoom=1,cuePitch=.32;
let last=0,animation=0,striking=false,started=0,noticeTimer,stored=true;
let finger=null,gesture=null,drag=null,follow=null,backswing=0,previousFine=0;
const touches=new Map();
// In a computer match the human always occupies the first seat. Keep the
// opponent separate from the rules so old pass-and-play saves stay local.
let rival=null,turn=null,linedUp=false,fast=old?.fast===true,ownPower=72;
const cpu=()=>!!rival&&!frame.over&&frame.player===1;
const busy=()=>frame.rolling||striking||cpu();
const finished=()=>frame.over||(drill!==null&&!!frame.lastShot);
const direction=()=>[Math.sin(aim),-Math.cos(aim)];
let sound=old?.sound!==false;
function restore(saved){
 frame=saved.frame;
 rival=frame.players===2?opponents.find(o=>o.id===saved.rival)||null:null;
 turn=null;linedUp=cpu()&&!frame.rolling&&saved.linedUp===true;
 aim=Number.isFinite(saved.aim)?saved.aim:breakAim;
 power=Number.isFinite(saved.power)?clamp(Math.round(saved.power),1,100):72;
 ownPower=Number.isFinite(saved.ownPower)?clamp(saved.ownPower,1,100):72;
 spin=boundedSpin(saved.spin?.x,saved.spin?.y);
 mode=[0,1,2].includes(saved.mode)?saved.mode:2;
 orbit=placing=custom=false;zoom=1;cuePitch=.32;follow=null;previousFine=0;
 touches.clear();gesture=drag=finger=null;
}
restore(drill===null?match:old.practice);
function save(){
 // The frame stays intact while the player works on practice shots.
 const current={frame,aim,power:drag?drag.before:power,spin,mode,rival:rival?.id,linedUp,ownPower};
 if(drill===null)match=current;
 const practice=drill===null?null:{...current,index:drill};
 try{
  localStorage.setItem(storage,JSON.stringify({frame:match.frame,aim:match.aim,power:match.power,spin:match.spin,
    mode:match.mode,rival:match.rival,ownPower:match.ownPower,linedUp:match.linedUp===true,fast,practice,beaten:[...beaten],completed:[...completed],sound}));
  stored=true;
 }catch{stored=false;}
}
// Keep shot feedback in the controls, clear of the far cushion in Cue view.
// The underlying turn or drill can change while a notice is still visible.
let statusText='',noticeText='';
function showStatus(){
 const state=$('state'),text=noticeText||statusText;
 if(state.textContent!==text)state.textContent=text;
 state.classList.toggle('notice',!!noticeText);
}
function notice(text,timeout=2100){
 clearTimeout(noticeTimer);
 noticeText=text;
 showStatus();
 if(text&&timeout)noticeTimer=setTimeout(()=>notice(''),timeout);
}

// Keep the table's four distinct impacts. Throttle a packed break.
const soundAllowed=()=>globalThis.canopySound?.enabled()!==false;
function soundButton(){
 const button=$('sound');
 button.setAttribute('aria-pressed',String(soundAllowed()&&sound));
 button.setAttribute('aria-label',soundAllowed()?'Table sounds':'Table sounds muted in library settings');
 button.title=!soundAllowed()?'Muted in library settings':sound?'Mute table sounds':'Enable table sounds';
}
globalThis.canopySound?.onChange(soundButton);
let impactContext,lastSound;
function impact(kind,speed){
 if(!sound)return;
 const audio=globalThis.canopySound?.context();
 if(!audio)return;
 // A fresh AudioContext has its own clock starting at zero.
 if(impactContext!==audio){impactContext=audio;lastSound={};}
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
 if(!soundAllowed())return notice('Sound off in library settings');
 sound=!sound;impact('ball',1);
 soundButton();save();
};

function options(pull=drag?drag.value:0){
 const cue=follow?.origin||frame.balls[0];
 const watching=cpu();
 const low=!watching&&mode===2&&!finished()&&(!frame.rolling||!!follow);
 const [dx,dz]=direction(),wide=canvas.clientWidth>canvas.clientHeight*1.14;
 // The low camera draws edge-to-edge. Fit the subsequent overview between
 // the spin pad and the pull lane, without shifting the opening cue view.
 const width=canvas.clientWidth||1;
 const gutter=mode===2&&(watching||frame.rolling||finished())?
  {left:(($('contact').clientWidth||0)+12)/width,right:64/width}:null;
 const table={yaw:wide?Math.PI/2:0,pitch:wide ? .94 : clamp(.68*canvas.clientHeight/width,.78,1.12),gutter};
 return {
  pitch:watching?table.pitch:low?cuePitch:custom?pitch:mode===1?Math.PI/2-.0001:table.pitch,
  yaw:watching?table.yaw:low?-aim:custom?yaw:table.yaw,
  zoom:watching||!low&&mode===2?1:zoom,table,overview:follow?.overview||0,origin:follow?.origin,
  focus:low?{x:cue.x+dx*.6,z:cue.z+dz*.6}:null,
  angle:aim,placing,hideCue:finished()||frame.rolling||watching&&!linedUp,power,pull,spin,gutter,
  // At rest make the aiming guide useful even after a very soft safety.
  previewPower:(drag?.value||striking||watching)?power:Math.max(power,60)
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
 spinDot('marker');
 const strength=Math.round(Math.hypot(spin.x,spin.y)*100);
 $('spinValue').textContent=spinLabel()+(strength?' '+strength+'%':'');
 $('spin').classList.toggle('active',!!(spin.x||spin.y));
 $('spin').setAttribute('aria-label','Cue ball spin · '+spinLabel());
}
function showPower(fraction=drag?.value||0){
 $('pullLabel').textContent=fraction?Math.round(fraction*100)+'%':cpu()?rival.name:'Pull';
 $('shaft').style.transform='translateY('+fraction*85+'%)';
 $('gauge').style.transform='scaleY('+fraction+')';
}
function updateButtons(){
 const training=drill!==null,solo=frame.players===1;
 $('oneLabel').textContent=training?'Drill':solo?'Score':rival?'You':'Player 1';
 $('twoLabel').textContent=training?'Cleared':solo?'Break':rival?rival.name:'Player 2';
 $('score1').textContent=training?drill+1:frame.scores[0];
 $('score2').textContent=training?completed.size+'/'+drills.length:solo?frame.breakScore:frame.scores[1];
 $('one').classList.toggle('active',!solo&&frame.player===0);
 $('two').classList.toggle('active',!solo&&frame.player===1);
 $('onLabel').textContent=training?'Shot':'Ball on';
 $('target').textContent=training?drills[drill].title:frame.over?'Frame':frame.target==='colour'?'Any colour':capital(frame.target);
 $('ball').style.background=colourStyle[frame.target];
 $('ball').hidden=frame.over||training;
 showPower();showSpin();
 soundButton();
 $('adjust').value=0;previousFine=0;
 $('result').hidden=!finished();
 $('place').disabled=busy()||!frame.inHand||finished()||!!drag;
 $('pull').disabled=busy()||finished()||placing||orbit;
 $('contact').setAttribute('aria-disabled',String(busy()||finished()||!!drag));
 for(const id of ['left','right','adjust','centre'])$(id).disabled=busy()||finished()||!!drag;
 for(const id of ['view','orbit','resetView','new','drills','help','rivals'])$(id).disabled=busy()||!!drag;
 $('watch').hidden=!cpu();
 $('fine').hidden=cpu();
 $('watch').setAttribute('aria-pressed',String(fast));
 $('rate').textContent=fast?'3× speed':'Speed up';
 $('orbit').setAttribute('aria-pressed',String(orbit));
 $('place').setAttribute('aria-pressed',String(placing));
 $('table').classList.toggle('orbit',orbit);
 $('stage').classList.toggle('full',mode!==2);
 $('angle').textContent=cpu()?'Table':custom?'View':['Table','Above','Cue'][mode];
 $('resetView').hidden=busy()||(!custom&&zoom===1&&cuePitch===.32);
 statusText=!stored?'Storage unavailable · progress may be lost':finished()?training?'Shot complete':'Frame complete':
  placing?'Tap inside the D to place the white':orbit?'Drag to orbit · Tap Orbit again to aim':
  rival&&frame.inHand&&frame.target==='black'&&!drag&&!striking?'Re-spotted black · '+(cpu()?rival.name:'Your turn'):
  cpu()?opponentStatus():busy()?'Balls in motion':drag?'Release to shoot · Slide left to cancel':
  !solo&&frame.lastShot?.penalty?foulStatus():
  rival?(frame.breakScore?'Your break · '+frame.breakScore:frame.lastShot?'Your turn':'You break first'):
  training?drills[drill].goal:frame.message==='Break off on a red'?'Drag to turn the cue · Pull down to shoot':frame.message;
 showStatus();
}
// The opponent receives a penalty as soon as the previous shot settles.
// Leave its explanation in the control strip during the computer's reply.
function foulStatus(){
 const {player,penalty,fault,first}=frame.lastShot;
 const recipient=rival?(player===0?rival.name:'you'):(player===0?'Player 2':'Player 1');
 const reason=fault==='miss'?'No contact':fault==='scratch'?'White potted':
  fault==='first'&&frame.balls[first]?capital(frame.balls[first].colour)+' first':
  fault==='pot'?'Wrong pot':'';
 return 'Foul'+(reason?' · '+reason:'')+' · +'+Number(penalty)+' to '+recipient;
}
function opponentStatus(){
 if(frame.lastShot?.penalty)return foulStatus();
 if(frame.rolling)return rival.name+(frame.breakScore?' · Break '+frame.breakScore:' is playing');
 if(frame.breakScore)return rival.name+' · Break '+frame.breakScore;
 return rival.name+(linedUp?' is aiming':' is thinking');
}
$('watch').onclick=()=>{fast=!fast;updateButtons();save();};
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
 const b=(spin.x?guides(frame,...direction(),cueSpeed(Math.max(power,60),spin),spin):predict(frame,...direction())).ball;
 if(!b||!legalTarget(frame,b))notice(!b?'Cushion first':capital(b.colour)+' first · Foul',1600);
 else notice('');
}
function tablePoint(p){
 return view.point(p.x/p.w,p.y/p.h);
}
function positionWhite(p){
 const point=tablePoint(p);
 if(!point)return;
 const dx=point.x,dz=Math.max(0,point.z-BAULK);
 const k=Math.min(1,(D-.0001)/(Math.hypot(dx,dz)||1));
 if(Math.hypot(dx,point.z-BAULK)>D+.11||point.z<BAULK-.08||!placeCue(frame,dx*k,BAULK+dz*k)){
  notice('Choose a free spot inside the D');return;
 }
 gesture.placed=true;
 notice('');draw();
}
// Grab the shaft directly in an overview. Preserve the angular offset from
// the grab point, so the stick never snaps to a tapped ball or fingertip.
function shaftAngle(p,grabbing){
 const point=tablePoint(p);
 if(!point)return null;
 const x=point.x-frame.balls[0].x,z=point.z-frame.balls[0].z;
 if(Math.hypot(x,z)<R*1.5)return null;
 if(grabbing){
  const [dx,dz]=direction(),back=-(x*dx+z*dz);
  if(back<.055||back>1.55||Math.abs(x*dz-z*dx)>.125)return null;
 }
 return Math.atan2(-x,z);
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
 if(busy()||drag||modal.open||finger!==null||touches.size>=2)return;
 e.preventDefault();canvas.setPointerCapture(e.pointerId);
 const p=local(canvas,e);touches.set(e.pointerId,p);
 if(touches.size===2){
  gesture={pinch:Math.max(1,pinchDistance()),zoom};return;
 }
 const turning=orbit||e.shiftKey||e.button===2||finished();
 if(turning)startOrbit();
 const shaft=mode!==2&&!turning&&!placing?shaftAngle(p,true):null;
 gesture={id:e.pointerId,x:p.x,y:p.y,turning,yaw,pitch,aim,cuePitch,shaft};
});
canvas.addEventListener('pointermove',e=>{
 if(!gesture||!touches.has(e.pointerId))return;
 const p=local(canvas,e);touches.set(e.pointerId,p);
 if(gesture.pinch){
  if(touches.size===2){
   const target=gesture.zoom*pinchDistance()/gesture.pinch;
   zoom=mode===2?clamp(target,.8,1.65):clamp(target,1,2.5);
   $('resetView').hidden=false;draw();
  }
  return;
 }
 if(gesture.id!==e.pointerId)return;
 const dx=p.x-gesture.x,dy=p.y-gesture.y;
 if(!gesture.moved&&Math.hypot(dx,dy)<4)return;
 gesture.moved=true;
 if(gesture.turning){
  yaw=gesture.yaw-dx*.009;pitch=clamp(gesture.pitch+dy*.007,.27,Math.PI/2-.0001);
  $('resetView').hidden=false;draw();
 }else if(placing){
  positionWhite(p);
 }else{
  if(!gesture.axis)gesture.axis=mode===2&&Math.abs(dy)>Math.abs(dx)?'lift':'turn';
  if(gesture.axis==='lift'){
   cuePitch=clamp(gesture.cuePitch-dy*.0035,.1,.9);
   $('resetView').hidden=false;
  }else if(gesture.shaft!==null){
   const angle=shaftAngle(p,false);
   if(angle===null)return;
   aim=gesture.aim+angle-gesture.shaft;aimFeedback();
  }else{
   // In every camera moving the butt to the right turns the tip left.
   aim=gesture.aim-dx*(.00068+Math.min(.0045,Math.abs(dx)*.000025))/zoom;aimFeedback();
  }
  draw();
 }
});
function endGesture(e){
 if(!touches.delete(e.pointerId))return;
 if(gesture?.id===e.pointerId&&e.type==='pointerup'){
  if(placing&&!gesture.turning&&!gesture.moved)positionWhite(local(canvas,e));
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

// Opponents use the ordinary shot controls and forward stroke. While
// choosing a shot, give the browser a chance to paint between trials.
function playTurn(now){
 turn??={search:linedUp?null:planTurn(frame,opponents.indexOf(rival)),elapsed:0,last:now};
 const t=turn;
 if(t.search){
  const until=performance.now()+6;
  do{
   const next=t.search.next();
   if(!next.done)continue;
   t.search=null;
   const shot=next.value;
   if(!shot){
    // A damaged save with no legal balls can still be opened as a local game.
    rival=turn=null;save();updateButtons();return 0;
   }
   if(shot.placement)placeCue(frame,shot.placement.x,shot.placement.z);
   ({aim,power,spin}=shot);
   linedUp=true;save();updateButtons();
   break;
  }while(performance.now()<until);
  t.last=now;
  return 0;
 }
 t.elapsed+=clamp(now-t.last,0,100)*(fast?3:1);
 t.last=now;
 const progress=clamp((t.elapsed-580)/440,0,1);
 const pull=power/100*progress*progress*(3-2*progress);
 showPower(pull);
 if(progress===1){
  turn=null;backswing=power/100;striking=true;started=now;
 }
 return reduced?0:pull;
}

function animate(now){
 animation=0;
 if(document.hidden)return;
 let pull=0;
 if(cpu()&&!frame.rolling&&!striking)pull=playTurn(now);
 if(striking){
  const t=reduced?1:clamp((now-started)/95,0,1);
  if(t<1)pull=backswing*(1-t*t);
  else{
   striking=linedUp=false;
   const cue=frame.balls[0],speed=cueSpeed(power,spin);
   if(rival&&!cpu())ownPower=power;
   if(mode===2&&!cpu()&&!reduced)follow={origin:{x:cue.x,z:cue.z},elapsed:0,overview:0};
   shoot(frame,...direction(),speed,spin);
   impact('cue',speed);
   last=now;save();updateButtons();
  }
 }
 if(frame.rolling){
  const dt=clamp((now-last)/1000,0,.1);last=now;
  step(frame,dt*(cpu()&&fast?3:1),impact);
  if(follow){
   follow.elapsed+=dt;
   const t=clamp((follow.elapsed-.24)/.78,0,1);
   follow.overview=t*t*(3-2*t);
  }
  if(!frame.rolling){
   follow=null;
   if(drill===null){
    spin=centre();
    if(rival&&!cpu())power=ownPower;
    if(rival&&frame.over&&frame.scores[0]>frame.scores[1])beaten.add(rival.id);
    if(!frame.over&&!cpu())chooseAim();
   }else if(passed(drill,frame))completed.add(drill);
   save();updateButtons();
   if(finished())result();
  }
 }
 draw(pull);
 if(busy())schedule();
}
function schedule(){if(!animation&&!document.hidden)animation=requestAnimationFrame(animate);}
function strike(amount){
 if(!amount||busy()||drag||modal.open||document.hidden)return;
 if(finished()){result();return;}
 notice('');orbit=placing=false;gesture=null;touches.clear();
 backswing=amount;
 striking=true;started=performance.now();save();updateButtons();schedule();
}
$('result').onclick=result;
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
 if(e.button!==0||touches.size||finger!==null||busy()||drag||finished()||modal.open||placing||orbit)return;
 e.preventDefault();handle.setPointerCapture(e.pointerId);
 const p=local(handle,e);
 // Leave room to reach full power even when grabbing the bottom chevrons
 // on a phone. Keep the longer, finer travel when starting higher up.
 const travel=clamp(p.h-p.y,40,.67*p.h);
 drag={id:e.pointerId,x:p.x,y:p.y,before:power,value:0,travel};
 notice('');updateButtons();
});
function pullCue(e){
 if(!drag||drag.id!==e.pointerId)return;
 const p=local(handle,e);
 const dy=p.y-drag.y;
 showPull(dy<6?0:Math.min(1,dy/drag.travel)**1.28,p.x<drag.x-52);
}
function showPull(value,cancelled=false){
 drag.value=cancelled||!value?0:Math.max(.01,Math.round(100*value)/100);
 power=drag.value?Math.round(drag.value*100):drag.before;
 notice(cancelled?'Release to cancel':'',0);
 showPower();draw();
}
function cancelPull(){
 if(!drag)return;
 power=drag.before;drag=null;notice('');updateButtons();draw();
}
handle.addEventListener('pointermove',pullCue);
handle.addEventListener('pointerup',e=>{
 if(!drag||drag.id!==e.pointerId)return;
 pullCue(e);releasePull();
});
function releasePull(){
 if(!drag.value){cancelPull();return;}
 const value=drag.value;
 drag=null;strike(value);
}
for(const event of ['pointercancel','lostpointercapture'])handle.addEventListener(event,e=>{
 if(drag?.id===e.pointerId)cancelPull();
});
handle.addEventListener('contextmenu',e=>e.preventDefault());
handle.onclick=e=>{
 if(!busy()&&!drag&&!modal.open){
  notice('Pull the cue down, then release to shoot');
 }
};

let placeView=2;
$('view').onclick=()=>{
 mode=custom?2:(mode+1)%3;custom=orbit=placing=false;zoom=1;cuePitch=.32;
 notice(['Table · Drag the cue to aim','Above · Drag the cue to aim','Cue · Slide sideways to aim'][mode]);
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
function keyboardPull(now){
 if(drag?.id!=='keyboard')return;
 showPull(clamp((now-drag.start)/1900,0,1));
 if(drag.value<1)requestAnimationFrame(keyboardPull);
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){cancelPull();return;}
 if(modal.open||e.altKey||e.ctrlKey||e.metaKey||e.target===pad)return;
 if(e.target!==handle&&e.target.closest?.('input,button,a'))return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();nudge((e.key==='ArrowLeft'?-1:1)*(e.shiftKey ? .0005 : .003));save();}
 if(e.code==='Space'&&!e.repeat&&!drag&&!touches.size&&finger===null&&!handle.disabled){
  e.preventDefault();
  drag={id:'keyboard',before:power,value:0,start:performance.now()};
  notice('');updateButtons();requestAnimationFrame(keyboardPull);
 }
});
document.addEventListener('keyup',e=>{
 if(e.code==='Space'&&drag?.id==='keyboard'){e.preventDefault();releasePull();}
});
window.addEventListener('blur',cancelPull);
function panel(title,body){
 notice('');
 modal.classList.toggle('setup',false);
 $('sheet').innerHTML='<h2 id="heading">'+title+'</h2>'+body;
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
}
const pad=$('contact');
function setSpin(x,y){
 spin=boundedSpin(x,y);
 if(Math.hypot(spin.x,spin.y)<.075)spin=centre();
 showSpin();notice('');draw();
}
function moveSpin(e){
 if(finger!==e.pointerId)return;
 const p=local(pad,e);
 setSpin((p.x/p.w-.5)/.4,(.5-p.y/p.h)/.4);
}
pad.addEventListener('pointerdown',e=>{
 if(finger!==null||touches.size||busy()||finished()||drag||modal.open)return;
 e.preventDefault();pad.setPointerCapture(e.pointerId);finger=e.pointerId;moveSpin(e);
});
pad.addEventListener('pointermove',moveSpin);
for(const type of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(type,e=>{
 if(e.pointerId===finger){if(e.type==='pointerup')moveSpin(e);finger=null;save();}
});
pad.addEventListener('keydown',e=>{
 if(busy()||finished()||drag)return;
 const delta={ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,.1],ArrowDown:[0,-.1]}[e.key];
 if(delta){e.preventDefault();setSpin(spin.x+delta[0],spin.y+delta[1]);save();}
 if(e.key==='Home'){setSpin(0,0);save();}
});
$('centre').onclick=()=>{setSpin(0,0);save();};
function changeTable(){
 modal.close();save();notice('');updateButtons();draw();
 if(finished())result();
 else if(cpu())schedule();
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
 const last=frame.players===2&&frame.lastShot?.penalty?'<p>'+foulStatus()+'</p>':'';
 if(rival){
  const won=s[0]>s[1],next=won&&opponents[opponents.indexOf(rival)+1];
  panel(won?'You win':rival.name+' wins',
   '<div class="versus">'+portrait(rival)+'<div>You <strong>'+s[0]+' – '+s[1]+'</strong> '+rival.name+
   '<br><span>'+rival.rank+' · Best break '+frame.bestBreak+'</span></div></div>'+last+
   (next?'<button id="nextRival" class="primary">Challenge '+next.name+' · '+next.rank+'</button>':'')+
   '<button id="rematch" class="'+(next?'':'primary')+'">Play '+rival.name+' again</button>'+
   '<button id="again">New frame</button><a href="./">Back to games</a>');
  if(next)$('nextRival').onclick=()=>startFrame(frame.reds,2,next);
  $('rematch').onclick=()=>startFrame(frame.reds,2,rival);
 }else{
  panel(frame.players===2?'Player '+(s[0]>s[1]?1:2)+' wins':'Frame complete',
   last+'<p>'+(frame.players===2?s[0]+' – '+s[1]:s[0]+' points · '+s[1]+' foul points')+'</p><p>Best break <strong>'+frame.bestBreak+'</strong></p><button class="primary" id="again">New frame</button><a href="./">Back to games</a>');
 }
 $('again').onclick=()=>optionsPanel();
}
function portrait(o){
 return '<svg class="portrait" viewBox="0 0 64 64" aria-hidden="true"><use href="./snooker-portraits.svg#'+o.id+'"/></svg>';
}
function startFrame(reds,players,opponent){
 drill=null;restore({frame:createFrame(reds,players),rival:opponent?.id});changeTable();
}
function optionsPanel(showRivals=false){
 let selected=opponents.find(o=>o.id===match.rival)||opponents[0];
 let kind=showRivals||match.rival?'computer':match.frame.players===2?'duo':'solo',reds=match.frame.reds;
 panel('New frame',
  '<div class="options reds" role="group" aria-label="Reds"><button id="short">6 reds</button><button id="full">15 reds</button></div>'+
  '<div class="options modes" role="group" aria-label="Players"><button id="solo">Practice</button><button id="duo">Two players</button><button id="computer">Vs computer</button></div>'+
  '<div id="lineup" role="group" aria-label="Computer opponent">'+opponents.map(o=>
   '<button id="'+o.id+'">'+portrait(o)+'<b>'+o.name+'</b><span>'+o.rank+'</span>'+
   (beaten.has(o.id)?'<i aria-label="Defeated">✓</i>':'')+'</button>').join('')+'</div>'+
  '<p id="description" aria-live="polite"></p>'+
  '<div class="actions"><button id="cancel">Cancel</button><button id="start" class="primary">Start frame</button></div>'+
  '<small>Starting a new frame replaces your saved frame.</small>');
 modal.classList.toggle('setup',true);
 function show(){
  const computer=kind==='computer';
  for(const id of ['solo','duo','computer'])$(id).setAttribute('aria-pressed',String(kind===id));
  for(const o of opponents)$(o.id).setAttribute('aria-pressed',String(selected===o));
  $('short').setAttribute('aria-pressed',String(reds===6));
  $('full').setAttribute('aria-pressed',String(reds===15));
  $('lineup').hidden=!computer;
  $('description').textContent=computer?selected.name+' · '+selected.style:
   kind==='duo'?'Take turns on this device.':'Practise on your own and build your best break.';
  $('start').textContent=computer?'Play '+selected.name:'Start frame';
 }
 for(const id of ['solo','duo','computer'])$(id).onclick=()=>{kind=id;show();};
 for(const o of opponents)$(o.id).onclick=()=>{selected=o;show();};
 $('short').onclick=()=>{reds=6;show();};$('full').onclick=()=>{reds=15;show();};
 $('start').onclick=()=>startFrame(reds,kind==='solo'?1:2,kind==='computer'?selected:null);
 $('cancel').onclick=()=>modal.close();
 show();
}
$('new').onclick=()=>optionsPanel();
$('rivals').onclick=()=>optionsPanel(true);
$('help').onclick=()=>{
 panel('How to play',(drill===null?'':'<p><strong>'+drills[drill].title+'</strong> · '+drills[drill].tip+'</p>')+
  '<p><strong>Rivals.</strong> Play the computer offline, from Pip to Rowan. You break first. Tap Speed up to watch a rival at triple speed. A tick marks each rival you have beaten.</p>'+
  '<p><strong>Aim.</strong> Drag sideways in any view to move the butt of the cue around the white. In Table and Above you can drag the shaft itself. Use Fine aim for small corrections. Slide up in Cue view to look over the shot. Pinch to zoom.</p>'+
  '<p><strong>Shoot.</strong> Pull down on the cue at the right and release. Use short pulls for gentle shots. Power builds faster above 60%. Slide left or back to the start to cancel. On a keyboard, hold Space to pull back and release to shoot.</p>'+
  '<p><strong>Spin.</strong> Move the red dot on the white at the left. Tap the label beneath it to reset. High makes the white follow the ball. Low can draw it back. Left and right change the bounce off cushions.</p>'+
  '<p>Gold shows the likely direction of the object ball. It spreads out on thin cuts because a small aiming error matters more. Blue shows the white’s path after contact. Coral warns of a foul. A dim line means the white may stop short.</p>'+
  '<p>The camera cycles through Cue, Table and Above. Tap Orbit and drag to look around. Tap it again to aim. Place lets you move the white inside the D before a break or after potting the white.</p>'+
  '<p>Alternate reds (1) with a colour. The first colour hit is your nomination. After the last red and its colour, clear yellow (2), green (3), brown (4), blue (5), pink (6), then black (7).</p>'+
  '<p>Keep playing after a legal pot. A legal shot without a pot passes the turn for no points.</p>'+
  '<p><strong>Fouls.</strong> Miss every ball, hit the wrong ball first or pot the white or a wrong ball and your opponent immediately gets 4–7 points, before their shot. Hitting black first when a red is on costs 7. Practice tracks fouls separately. Free balls and referee calls are omitted.</p>'+
  '<p>Tap the circular arrow for a new frame. This frame uses '+match.frame.reds+' reds. '+(view.gpu?'WebGL 2 rendering':'Canvas rendering')+'.</p><button id="got" class="primary">Got it</button>');
 $('got').onclick=()=>modal.close();
};
new ResizeObserver(()=>{
 // Turning the phone mid-pull must never play the stroke.
 if(drag)cancelPull();
 gesture=null;touches.clear();finger=null;
 draw();
}).observe($('stage'));
canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();notice('Restoring table…',0);});
canvas.addEventListener('webglcontextrestored',()=>{notice('');draw();});
function suspend(){
 cancelPull();gesture=finger=null;touches.clear();save();
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){suspend();return;}
 last=performance.now();draw();if(busy())schedule();
});
window.addEventListener('pagehide',()=>{
 suspend();
 try{window.screen?.orientation?.unlock?.();}catch{}
});
window.addEventListener('pageshow',()=>{lockLandscape();last=performance.now();if(busy())schedule();});
if(document.readyState==='complete')lockLandscape();
save();updateButtons();draw();
if(finished())result();
else if(busy()){last=performance.now();schedule();}
