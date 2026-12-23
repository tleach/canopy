import {createFrame,validFrame,legalTarget,placeCue,shoot,step,predict,BAULK,D} from './snooker-engine.js';
import {createView} from './snooker-view.js';
const $=id=>document.getElementById(id);
const canvas=$('table'),modal=$('modal'),view=createView(canvas);
const storage='canopy.snooker.v1';
const colourStyle={yellow:'#ffda2e',green:'#22a864',brown:'#b46633',blue:'#3983ff',pink:'#ff8daa',black:'#12131b',red:'#f32835',colour:'conic-gradient(#ffdc3f,#309c66,#ad6431,#407aff,#ff7d93,#222,#ffdc3f)'};
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let old;
try{old=JSON.parse(localStorage.getItem(storage));}catch{}
const resume=validFrame(old?.frame);
let frame=resume?old.frame:createFrame();
let aim=resume&&Number.isFinite(old.aim)?old.aim:Math.atan2(-.08,2.21);
let power=resume&&Number.isFinite(old.power)?clamp(old.power,1,100):72;
let orbit=false,placing=false,mode=0,custom=false,yaw=0,pitch=0,zoom=1;
let last=0,animation=0,striking=false,started=0,noticeTimer,stored=true,ratio;
let gesture=null;
const touches=new Map();
const busy=()=>frame.rolling||striking;
const direction=()=>[Math.sin(aim),-Math.cos(aim)];
const capital=s=>s[0].toUpperCase()+s.slice(1);
function save(){
 try{localStorage.setItem(storage,JSON.stringify({frame,aim,power}));stored=true;}
 catch{stored=false;}
}
function notice(text,timeout=2400){
 clearTimeout(noticeTimer);
 $('aimNotice').hidden=!text;
 $('aimNotice').textContent=text;
 if(text&&timeout)noticeTimer=setTimeout(()=>notice(''),timeout);
}
function options(pull=0){
 const cue=frame.balls[0];
 const low=mode===2&&!frame.rolling&&!frame.over;
 const [dx,dz]=direction();
 const wide=canvas.clientWidth>canvas.clientHeight*1.14;
 return {
  pitch:low ? .42 : custom ? pitch : mode===1 ? Math.PI/2-.0001 : wide ? .94 : clamp(.68*canvas.clientHeight/canvas.clientWidth,.78,1.12),
  yaw:low?-aim:custom?yaw:wide?Math.PI/2:0,
  zoom:low?(wide?1.95:2.1):zoom,
  focus:low?{x:cue.x+dx*.6,z:cue.z+dz*.6}:null,
  angle:aim,placing,hideCue:frame.over||frame.rolling,power,pull
 };
}
function draw(pull){
 view.render(frame,options(pull));
}
function updateButtons(){
 $('oneLabel').textContent=frame.players===1?'Score':'Player 1';
 $('twoLabel').textContent=frame.players===1?'Break':'Player 2';
 $('score1').textContent=frame.scores[0];
 $('score2').textContent=frame.players===1?frame.breakScore:frame.scores[1];
 $('one').classList.toggle('active',frame.players===2&&frame.player===0);
 $('two').classList.toggle('active',frame.players===2&&frame.player===1);
 $('target').textContent=frame.over?'Frame':frame.target==='colour'?'Any colour':capital(frame.target);
 $('ball').style.background=colourStyle[frame.target];
 $('ball').hidden=frame.over;
 $('power').value=power;
 $('percent').textContent=power+'%';
 $('adjust').value=0;
 $('strike').disabled=busy();
 $('strike').textContent=frame.over?'Result':busy()?'Playing…':'Strike';
 $('place').disabled=busy()||!frame.inHand||frame.over;
 for(const id of ['left','right','adjust','power'])$(id).disabled=busy()||frame.over;
 $('orbit').setAttribute('aria-pressed',String(orbit));
 $('place').setAttribute('aria-pressed',String(placing));
 $('table').classList.toggle('orbit',orbit);
 $('angle').textContent=custom?'View':['Table','Above','Cue'][mode];
 $('resetView').hidden=!custom&&zoom===1&&mode===0;
 $('state').textContent=!stored?'Storage unavailable · progress may be lost':frame.over?'Frame complete':
  placing?'Tap inside the D to place the white':orbit?'Drag to orbit · Tap Orbit again to aim':
  busy()?'Balls in motion':frame.message==='Break off on a red'?'Tap the table to aim · Strike to break':frame.message;
}
function resetCamera(){
 custom=false;mode=0;zoom=1;orbit=placing=false;
 notice('');updateButtons();draw();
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
  aim=Math.atan2(p.x-cue.x,cue.z-p.z);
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
 if(striking||touches.size>=2)return;
 e.preventDefault();canvas.setPointerCapture(e.pointerId);
 touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(touches.size===2){
  if(mode===2)resetCamera();
  gesture={pinch:Math.max(1,pinchDistance()),zoom};return;
 }
 const turning=orbit||e.shiftKey||e.button===2||frame.rolling||frame.over;
 if(turning)startOrbit();
 gesture={id:e.pointerId,x:e.clientX,y:e.clientY,turning,yaw,pitch,aim};
});
canvas.addEventListener('pointermove',e=>{
 if(!gesture||!touches.has(e.pointerId))return;
 touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(gesture.pinch){
  if(touches.size===2){zoom=clamp(gesture.zoom*pinchDistance()/gesture.pinch,1,2.5);$('resetView').hidden=false;draw();}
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
  aim=gesture.aim+dx*.0023;aimFeedback();draw();
 }else aimAt(e);
});
function endGesture(e){
 if(!touches.delete(e.pointerId))return;
 if(gesture?.id===e.pointerId&&e.type==='pointerup'){
  if(!gesture.turning&&!gesture.moved&&mode!==2&&!busy()&&!frame.over)aimAt(e);
  if(gesture.placed)placing=false;
  updateButtons();draw();save();
 }
 if(!touches.size)gesture=null;
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,endGesture);
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{
 e.preventDefault();
 if(mode===2)return;
 zoom=clamp(zoom*Math.exp(-e.deltaY*.0012),1,2.5);
 $('resetView').hidden=!custom&&!mode&&zoom===1;draw();
},{passive:false});

function animate(now){
 animation=0;
 if(document.hidden)return;
 let pull=0;
 if(striking){
  const t=reduced?1:Math.min(1,(now-started)/240);
  if(t<1)pull=(t<.67?t/.67:(1-t)/.33)*power/100;
  else{
   striking=false;
   shoot(frame,...direction(),.18+power*.0532);
   last=now;save();updateButtons();
  }
 }
 if(frame.rolling){
  step(frame,Math.max(0,Math.min(.1,(now-last)/1000)));last=now;
  if(!frame.rolling){
   if(!frame.over)chooseAim();
   save();updateButtons();
   if(frame.over)result();
  }
 }
 draw(pull);
 if(busy())schedule();
}
function schedule(){if(!animation&&!document.hidden)animation=requestAnimationFrame(animate);}
function strike(){
 if(busy()||modal.open)return;
 if(frame.over){result();return;}
 notice('');orbit=placing=false;gesture=null;
 striking=true;started=performance.now();updateButtons();schedule();
}
$('strike').onclick=strike;
$('power').oninput=()=>{power=Number($('power').value);$('percent').textContent=power+'%';draw();};
$('power').onchange=save;
let previousFine=0;
$('adjust').oninput=()=>{
 const next=Number($('adjust').value);
 nudge((next-previousFine)*.00075);previousFine=next;
};
$('adjust').onchange=()=>{previousFine=0;$('adjust').value=0;save();};
function nudge(amount){
 if(busy()||frame.over)return;
 aim+=amount;aimFeedback();draw();
}
$('left').onclick=()=>{nudge(-.0009);save();};
$('right').onclick=()=>{nudge(.0009);save();};
$('view').onclick=()=>{
 mode=custom?0:(mode+1)%3;custom=orbit=placing=false;zoom=1;
 if(mode===2&&busy())mode=0;
 notice(mode===2?'Cue view · Slide sideways to aim':mode===1?'Overhead view':'Table view');
 updateButtons();draw();
};
$('orbit').onclick=()=>{
 orbit=!orbit;placing=false;
 if(mode===2){mode=0;custom=false;zoom=1;}
 updateButtons();draw();
};
$('place').onclick=()=>{
 placing=!placing;orbit=false;
 if(placing){mode=1;custom=false;zoom=1;}
 updateButtons();draw();
};
$('resetView').onclick=resetCamera;
document.addEventListener('keydown',e=>{
 if(modal.open||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('input,button,a'))return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();nudge((e.key==='ArrowLeft'?-1:1)*(e.shiftKey ? .0005 : .003));save();}
 if(e.code==='Space'){e.preventDefault();if(!e.repeat)strike();}
});
function panel(title,body){
 $('sheet').innerHTML='<h2 id="heading">'+title+'</h2>'+body;
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
}
function result(){
 const s=frame.scores;
 panel(frame.players===2?'Player '+(s[0]>s[1]?1:2)+' wins':'Frame complete',
 '<p>'+(frame.players===2?s[0]+' – '+s[1]:s[0]+' points · '+s[1]+' foul points')+'</p><p>Best break <strong>'+frame.bestBreak+'</strong></p><button class="primary" id="again">New frame</button><a href="./">Back to Canopy</a>');
 $('again').onclick=optionsPanel;
}
function optionsPanel(){
 let players=frame.players,reds=frame.reds;
 panel('New frame','<h3>Players</h3><div class="options"><button id="solo">Practice</button><button id="duo">Two players</button></div><h3>Reds</h3><div class="options"><button id="short">6 reds</button><button id="full">15 reds</button></div>'+
  '<p>Share one device for two players. Starting a new frame replaces this table.</p><button id="start" class="primary">Start frame</button><button id="cancel">Cancel</button>');
 function show(){
  for(const [id,selected] of Object.entries({solo:players===1,duo:players===2,short:reds===6,full:reds===15}))$(id).setAttribute('aria-pressed',String(selected));
 }
 $('solo').onclick=()=>{players=1;show();};$('duo').onclick=()=>{players=2;show();};
 $('short').onclick=()=>{reds=6;show();};$('full').onclick=()=>{reds=15;show();};
 $('start').onclick=()=>{
  modal.close();frame=createFrame(reds,players);striking=false;gesture=null;aim=Math.atan2(-.08,2.21);power=72;
  save();resetCamera();
 };
 $('cancel').onclick=()=>modal.close();
 show();
}
$('new').onclick=optionsPanel;
$('help').onclick=()=>{
 panel('How to play','<p>Tap or drag across the cloth to aim. The thin line ends at the first contact. The gold line shows the object ball’s direction. A coral guide warns of an illegal hit.</p>'+
  '<p>Use Fine aim or the − and + buttons for a small correction. Set power and press <strong>Strike</strong>. When Place is available, tap it to move the white inside the D.</p>'+
  '<p>Tap the camera to cycle views. Slide sideways in Cue view. Choose Orbit and drag to rotate, then turn Orbit off to aim. Pinch or scroll to zoom.</p>'+
  '<p>Alternate reds (1) with a colour. The first colour hit is your nomination. After the last red and its colour, clear yellow (2), green (3), brown (4), blue (5), pink (6), then black (7).</p>'+
  '<p>Keep playing after a legal pot. Fouls award at least four points to your opponent. Practice tracks foul points separately. This casual version omits spin, free balls and referee decisions.</p>'+
  '<p>Choose the circular arrow for a new frame. This frame uses '+frame.reds+' reds. '+(view.gpu?'WebGL 2 rendering':'Canvas rendering')+'.</p><button id="got" class="primary">Got it</button>');
 $('got').onclick=()=>modal.close();
};
function resize(){
 const wide=canvas.clientWidth>canvas.clientHeight*1.14;
 if(wide!==ratio){ratio=wide;resetCamera();}else draw();
}
new ResizeObserver(resize).observe($('stage'));
canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();notice('Restoring table…',0);});
canvas.addEventListener('webglcontextrestored',()=>{notice('');draw();});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){save();return;}
 last=performance.now();draw();if(busy())schedule();
});
window.addEventListener('pagehide',save);
window.addEventListener('pageshow',()=>{last=performance.now();if(busy())schedule();});
save();resize();
if(frame.over)result();
else if(frame.rolling){last=performance.now();schedule();}
