import {modes,begin,trace,readStroke,server,newMatch,checkpoint,restore,serve,canQueue,queue,receiving,remaining,advance} from './rally-engine.js';
import {createView} from './rally-view.js';

const $=id=>document.getElementById(id);
const court=$('court'),scene=$('scene'),modal=$('modal'),view=createView(court);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const saveKey='canopy.rally.v1';
const sound=(event,n)=>globalThis.canopySound?.play(event,n);
let stored;
try{stored=JSON.parse(localStorage.getItem(saveKey));}catch{}
let game=restore(stored),gesture=null,last=null,frame=0,flash='',expires=0,lost=false;
function save(){
 try{localStorage.setItem(saveKey,JSON.stringify(checkpoint(game)));$('storage').hidden=true;}
 catch{$('storage').hidden=false;}
}
function resize(){
 const w=court.clientWidth,h=court.clientHeight;
 if(!w||!h)return;
 const wide=w/h>=10/11;
 const top=(wide?$('score'):$('info')).getBoundingClientRect().bottom+6;
 const pad=wide?Math.max(21,h*.055):Math.max(0,h-$('guide').getBoundingClientRect().top)+Math.min(42,h*.052);
 view.resize(w,h,top,pad,window.devicePixelRatio);
 draw();
}
function draw(){
 if(lost)return;
 view.draw(game,gesture?.stroke||null,game.time,reduced.matches);
}
function say(text,sec=.75){
 flash=text;expires=game.time+sec;paint();schedule();
}
function text(id,value){
 if($(id).textContent!==String(value))$(id).textContent=String(value);
}
function paint(){
 const g=game,ready=g.phase==='ready',servePip=ready&&server(g.score);
 const over=g.phase==='over',point=g.phase==='point',inbound=receiving(g);
 const charging=gesture?.stroke;
 let title='',tip='',label='';
 if(over){
  title=g.winner?'Pip wins':'You win!';
  tip='Best rally · '+g.best+' hits';label='Play again';
 }else if(point){
  title=g.winner?'Pip’s point':'Your point!';
  tip=g.reason==='missed'?'Swipe earlier on the next one':g.reason==='out'?(g.winner?'Your shot went wide':'Pip hit it wide'):g.reason==='net'?'Into the net':'Past Pip’s bat!';
 }else if(servePip){
  title='Pip serves';tip='Get ready to swipe back';label='Ready';
 }else if(charging){
  title=charging.forward?'Release to hit':charging.pulled?'Swipe up to aim':'Pull back for power';
  if(charging.ready&&!charging.forward)title='Release or swipe up';
 }else if(ready){
  title='Your serve';
  tip=g.score[0]+g.score[1]?'Swipe up · Pull back to add power':'Swipe up anywhere to serve';
 }else if(g.phase==='toss'){
  title=server(g.score)?'Pip serves':'Serving';
  tip='Watch the bounce';
 }else if(g.pending){
  title='Shot lined up';tip='Your bat will hit after the bounce';
 }else if(inbound){
  title='Swipe up!';tip='Aim left or right';
 }else if(g.plan.fail){
  title=g.plan.fail==='net'?'Net!':'Wide!';tip=g.plan.side?'Pip missed the table':'Try less angle or spin';
 }else{
  title='Pip’s turn';tip='Swipe when it comes back';
 }
 if(lost){title='Restoring the court…';tip='The game is paused';label='';}
 else if(flash&&expires>g.time&&!charging&&!point&&!over)tip=flash;
 text('call',title);text('tip',tip);
 $('tip').hidden=!!charging;
 $('swipe').hidden=!!label||!!charging||point||over||(!ready&&!inbound)||!!g.pending;
 $('meters').hidden=!charging;
 if(charging){
  text('power',Math.round(charging.power*100)+'%');
  text('spin',!charging.spin?'None':(charging.spin>0?'R ':'L ')+Math.round(Math.abs(charging.spin)*100)+'%');
  $('force').style.transform='scaleX('+charging.power+')';
  $('curve').style.transform='scaleX('+charging.spin+')';
 }
 $('guide').dataset.state=g.phase;
 $('guide').classList.toggle('incoming',!!inbound&&!g.pending);
 if(inbound)$('timing').firstElementChild.style.transform='scaleX('+Math.max(0,1-g.age*g.rate/g.plan.duration)+')';
 $('play').hidden=!label;
 if(label)text('play',label);
 text('mode',modes[g.mode].name);
 text('you',g.score[0]);text('pip',g.score[1]);
 text('hits',ready?0:g.rally);text('best',Math.max(g.record,g.best));
 text('toWin',over?'Final':Math.min(...g.score)>=6?'Win by 2':Math.max(...g.score)===6?'Game point':'First to 7');
 $('home').classList.toggle('serving',!over&&!server(g.score));
 $('away').classList.toggle('serving',!over&&!!server(g.score));
}
function release(){
 gesture=null;$('trace').style.display='none';
}
function loop(now){
 frame=0;
 if(document.hidden||modal.open||lost)return;
 const dt=last===null?0:Math.min(.075,Math.max(0,(now-last)/1000));
 last=now;
 const prev=game.phase,rally=game.rally;
 // A stroke already moving upwards when the ball arrives counts even if
 // the player is still touching the glass. Ignore a held backswing here.
 if(gesture?.stroke?.forward&&receiving(game)&&remaining(game)<=dt+.035){
  queue(game,gesture.stroke);release();
 }
 advance(game,dt,Math.random,sound);
 if(game.phase!==prev||game.rally!==rally){
  flash='';
  if(game.phase==='point'||game.phase==='over'){
   release();save();
  }
  if(game.phase==='ready')release();
  if(game.phase==='flight'&&game.plan.side===0)release();
 }
 paint();draw();
 if(game.phase==='over'||game.phase==='ready'){
  if(flash&&expires>game.time||!reduced.matches&&game.phase==='ready'&&game.age===0&&game.time<8)schedule();
  else last=null;
 }else schedule();
}
function schedule(){
 if(!frame&&!document.hidden&&!lost&&!modal.open)frame=requestAnimationFrame(loop);
}
function act(stroke){
 if(game.phase==='ready'){
  if(!server(game.score)&&!stroke?.ready){say('Swipe a little further');return;}
  serve(game,stroke);last=null;
 }else if(stroke?.ready&&queue(game,stroke)){
  sound('tick',1);
 }else{
  if(receiving(game))say('Swipe up a little further',.45);
  else if(game.phase==='flight'&&!game.plan.side)say('Wait for Pip to hit',.46);
  return;
 }
 flash='';paint();draw();schedule();
}
function start(){
 release();game=newMatch(game.mode,game.record);save();last=null;flash='';
 if(modal.open)modal.close();
 paint();draw();schedule();
}
$('play').onclick=()=>{
 if(game.phase==='over')start();
 else if(game.phase==='ready'&&server(game.score))act(null);
};
function pointer(e){
 if(!gesture||gesture.id!==e.pointerId)return;
 const g=gesture;
 g.stroke=trace(g,e.clientX,e.clientY);
 $('origin').setAttribute('cx',g.x);$('origin').setAttribute('cy',g.y);
 $('grip').setAttribute('cx',e.clientX);$('grip').setAttribute('cy',e.clientY);
 $('pull').setAttribute('d','M'+g.x+' '+g.y+'L'+g.pivot+' '+g.low);
 $('flick').setAttribute('d','M'+g.pivot+' '+g.low+'L'+e.clientX+' '+e.clientY);
 $('trace').style.display='block';
 paint();draw();
}
scene.addEventListener('pointerdown',e=>{
 if(gesture||e.button!==0||lost||modal.open||game.phase==='over'||game.phase==='point')return;
 e.preventDefault();
 if(game.phase==='ready'&&server(game.score)){act(null);return;}
 if(game.phase!=='ready'&&game.phase!=='flight')return;
 if(game.phase==='flight'&&!canQueue(game)&&remaining(game)>.48){say('Wait for Pip to hit',.5);return;}
 scene.setPointerCapture(e.pointerId);
 gesture={id:e.pointerId,...begin(e.clientX,e.clientY,court.clientWidth,court.clientHeight)};
 pointer(e);
});
scene.addEventListener('pointermove',pointer);
scene.addEventListener('pointerup',e=>{
 if(gesture?.id!==e.pointerId)return;
 pointer(e);
 const stroke=readStroke(gesture);
 release();act(stroke);paint();draw();
});
function cancel(e){
 if(gesture&&(!e||e.pointerId===gesture.id)){release();paint();draw();}
}
for(const type of ['pointercancel','lostpointercapture'])scene.addEventListener(type,cancel);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&gesture){cancel();return;}
 if(e.repeat||modal.open||lost||e.metaKey||e.ctrlKey||e.altKey)return;
 if(e.key==='p'){menu();return;}
 if(!['ArrowUp','ArrowLeft','ArrowRight',' '].includes(e.key))return;
 if(e.key===' '&&['A','BUTTON'].includes(e.target.tagName))return;
 e.preventDefault();
 const aim=e.key==='ArrowRight'?.76:e.key==='ArrowLeft'?-.76:0;
 if(game.phase==='over')start();
 else act({ready:true,power:e.shiftKey?.84:.46,aim,spin:e.shiftKey?aim*.75:0});
});
function panel(title,body){
 release();last=null;flash='';
 text('heading',title);$('body').innerHTML=body;
 text('resume',game.phase==='ready'||game.phase==='over'?'Back to court':'Resume');
 if(!modal.open)modal.showModal();
}
function rules(){
 panel('How to play',
  '<p><strong>Serve.</strong> Swipe up anywhere on the court. Tap Ready when it’s Pip’s serve.</p>'+
  '<p><strong>Return.</strong> Swipe up while the ball is coming towards you. Your bat follows it and hits after the bounce. You can change your shot with another swipe before it arrives.</p>'+
  '<p><strong>Power and spin.</strong> Pull down before swiping up. A longer pull hits harder. Pull diagonally left or right to curve the ball that way. Release at the bottom for a straight drive.</p>'+
  '<p><strong>Aim.</strong> Angle the upward swipe towards the corner you want. The dotted line shows your shot. A red target means it will land wide.</p>'+
  '<p>First to 7 wins by two. Serve changes every two points, then every point from 6–6. The gold dot shows who serves.</p>'+
  '<p>On a keyboard use the left, up or right keys to hit. Hold Shift for a stronger shot. P pauses play.</p>');
}
function menu(){
 panel('Rally','<p>Game speed</p><div id="speeds">'+modes.map((m,i)=>'<button id="speed'+i+'" aria-pressed="'+(i===game.mode)+'">'+m.name+'</button>').join('')+
  '</div><p id="description"></p><button id="how">How to play</button><button id="reset">New match</button>');
 function choose(i){
  game.mode=i;save();
  modes.forEach((_,j)=>$('speed'+j).setAttribute('aria-pressed',String(i===j)));
  text('description',['Longer to line up your shot. A good place to start.','Quicker exchanges that build speed as you play.','Pip reacts faster and pushes you to the corners.'][i]);
 }
 modes.forEach((_,i)=>$('speed'+i).onclick=()=>choose(i));
 choose(game.mode);
 $('how').onclick=rules;
 $('reset').onclick=()=>{
  if(game.phase==='over'||game.phase==='ready'&&!game.score.some(Boolean)){start();return;}
  panel('Start a new match?','<p>The score will reset. Your best rally stays saved.</p><button id="confirm">Start new match</button>');
  $('confirm').onclick=start;
 };
}
$('pause').onclick=$('pace').onclick=menu;$('help').onclick=rules;
$('resume').onclick=()=>modal.close();
modal.addEventListener('close',()=>{last=null;cancel();paint();draw();schedule();});
function hide(){
 release();last=null;save();
 if(!modal.open&&['toss','flight'].includes(game.phase))menu();
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)hide();else{last=null;resize();schedule();}
});
window.addEventListener('pagehide',hide);
window.addEventListener('pageshow',()=>{last=null;resize();schedule();});
court.addEventListener('webglcontextlost',e=>{
 e.preventDefault();lost=true;hide();paint();
});
court.addEventListener('webglcontextrestored',()=>{lost=false;last=null;resize();paint();schedule();});
new ResizeObserver(()=>{cancel();resize();}).observe(court);
release();save();paint();resize();schedule();
