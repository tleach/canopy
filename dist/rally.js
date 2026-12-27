import {modes,begin,trace,readStroke,server,newMatch,checkpoint,restore,serve,canQueue,queue,receiving,remaining,timing,preview,advance} from './rally-engine.js';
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
function fault(f){
 if(f.side)return ['Pip hit wide','Pip missed the table'];
 if(f.stroke.early)return ['Too early','Wait for the green zone'];
 if(f.fail==='long')return ['Long','Ease off the power'];
 if(f.fail==='net')return ['In the net','Use a longer swipe'];
 if(f.stroke.hooked)return ['Wide on spin','Aim '+(f.stroke.drift>0?'left':'right')+' to counter the spin'];
 return ['Wide','Try less angle or spin'];
}
function paint(){
 const g=game,ready=g.phase==='ready',servePip=ready&&server(g.score);
 const over=g.phase==='over',point=g.phase==='point',inbound=receiving(g);
 const charging=gesture?.stroke,t=timing(g);
 const aim=t?.hook>0?'left':t?.hook<0?'right':'';
 const next=over&&!g.winner&&modes[g.mode+1];
 let title='',tip='',label='',tone='';
 if(over){
  title=g.winner?'Pip wins':'You win!';
  tip=g.winner&&g.plan?.fail?fault(g.plan).join(' · '):'Best rally · '+g.best+' hits';
  label=next?'Rematch':'Play again';
 }else if(point){
  title=g.winner?'Pip’s point':'Your point!';
  tip=g.reason==='missed'?'Too late · Swipe earlier':g.reason==='passed'?'Past Pip’s bat!':
   g.winner?fault(g.plan).join(' · '):'Pip hit it wide';
 }else if(servePip){
  title='Pip serves';tip=g.mode?'Release in the green zone':'Get ready to swipe back';label='Ready';
 }else if(charging){
  title=charging.forward?'Release to hit':charging.pulled?'Swipe up to aim':'Pull back for power';
  if(charging.ready&&!charging.forward)title='Release or swipe up';
  const path=charging.ready&&preview(g,charging);
  if(g.mode&&t?.early){title=aim?'Wait · Aim '+aim:'Wait for green';tone='wait';}
  else if(path?.fail){
   title=path.fail==='net'?'More power':path.fail==='long'?'Less power':aim?'Aim '+aim:'Less angle';
   tone='fault';
  }else if(aim&&!charging.ready)title='Aim '+aim+'!';
 }else if(ready){
  title='Your serve';
  tip=g.mode?'Swipe up · Aim inside the lines':
   g.score[0]+g.score[1]?'Swipe up · Pull back to add power':'Swipe up anywhere to serve';
 }else if(g.phase==='toss'){
  title=server(g.score)?'Pip serves':'Serving';
  tip=g.mode?'Release in the green zone':'Watch the bounce';
 }else if(g.pending){
  const path=preview(g,g.pending);
  if(path?.fail){[title,tip]=fault(path);tone='fault';}
  else{title=g.mode?'On time!':'Shot lined up';tip=g.mode?'Watch Pip’s bat':'Your bat will hit after the bounce';}
 }else if(inbound){
  if(aim){title='Aim '+aim+'!';tip=t.early?'Sidespin · Wait for green':'Sidespin · Swipe now';}
  else if(t.early){title='Get ready';tip='Release in the green zone';}
  else{title='Swipe up!';tip=g.mode?'Release now':'Aim left or right';}
  if(t.early)tone='wait';
 }else if(g.plan.fail){
  [title,tip]=fault(g.plan);tone=g.plan.side?'':'fault';
 }else{
  title='Pip’s turn';tip=g.mode?'Watch for the green zone':'Swipe when it comes back';
 }
 if(lost){title='Restoring the court…';tip='The game is paused';label='';tone='';}
 else if(flash&&expires>g.time&&!charging&&!point&&!over&&!aim&&!g.pending)tip=flash;
 text('call',title);text('tip',tip);
 $('guide').dataset.tone=tone;
 $('guide').dataset.hook=aim;
 $('guide').dataset.promote=next?'yes':'no';
 $('promote').hidden=!next||lost;
 if(next)text('promote','Try '+next.name);
 $('tip').hidden=!!charging;
 $('swipe').hidden=!!label||!!charging||point||over||(!ready&&!inbound)||!!g.pending||!!t?.early;
 $('meters').hidden=!charging;
 if(charging){
  text('power',Math.round(charging.power*100)+'%');
  text('spin',!charging.spin?'None':(charging.spin>0?'R ':'L ')+Math.round(Math.abs(charging.spin)*100)+'%');
  $('force').style.transform='scaleX('+charging.power+')';
  $('curve').style.transform='scaleX('+charging.spin+')';
 }
 $('guide').dataset.state=g.phase;
 $('guide').classList.toggle('incoming',!!inbound&&!g.pending);
 if(t){
  $('zone').style.left=t.start*100+'%';
  $('bounce').style.left=t.bounce*100+'%';
  $('cursor').style.left=t.progress*100+'%';
 }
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
 const prev=game.phase,rally=game.rally,waiting=game.mode&&!game.pending&&timing(game)?.early;
 // Easy assists a stroke still in progress. Timed levels use release only.
 if(!game.mode&&gesture?.stroke?.forward&&receiving(game)&&remaining(game)<=dt+.035){
  queue(game,gesture.stroke);release();
 }
 advance(game,dt,Math.random,sound);
 if(waiting&&timing(game)?.early===false)sound('tick',4);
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
  if(receiving(game)&&!game.pending)say('Swipe up a little further',.45);
  else if(game.phase==='flight'&&!game.plan.side)say('Wait for Pip to hit',.46);
  return;
 }
 flash='';paint();draw();schedule();
}
function start(mode=game.mode){
 release();game=newMatch(mode,game.record,game.wins);save();last=null;flash='';
 if(modal.open)modal.close();
 paint();draw();schedule();
}
$('promote').onclick=()=>{
 if(game.phase==='over'&&!game.winner&&modes[game.mode+1])start(game.mode+1);
};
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
 if(game.phase==='flight'&&(game.mode&&game.pending||game.plan.fail))return;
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
 const aim=e.key==='ArrowRight'?.66:e.key==='ArrowLeft'?-.66:0;
 if(game.phase==='over')start();
 else act({ready:true,power:e.shiftKey?.75:.52,aim,spin:e.shiftKey?aim*.25:0});
});
function panel(title,body){
 release();last=null;flash='';
 text('heading',title);$('body').innerHTML=body;
 text('resume',game.phase==='ready'||game.phase==='over'?'Back to court':'Resume');
 if(!modal.open)modal.showModal();
}
function rules(){
 panel('How to play',
  '<p><strong>Serve.</strong> Swipe up anywhere. Tap Ready when Pip serves.</p>'+
  '<p><strong>Return.</strong> Your bat tracks the ball. On Easy, swipe early and swipe again to adjust. From Club up, release once while the white marker is in green. A chime and a green glow around the ball signal when to release. The gold line marks the bounce.</p>'+
  '<p><strong>Control.</strong> From Club up, a short or early swipe hits the net. Too much power sends it long. Angle up to aim for a corner. Red dots warn of a miss. Adjust before you lift your finger.</p>'+
  '<p><strong>Spin.</strong> Pull back for extra power or pull diagonally for sidespin, then flick up. From Fast up, Pip can put heavy spin on the ball. Follow the left or right cue to keep your return on the table.</p>'+
  '<p><strong>Tactics.</strong> Hit away from Pip to force a softer reply. Mix up your aim as Pip learns to cover repeated shots.</p>'+
  '<p>First to 7 wins by two. Serve changes every two points, then every point from 6–6. The gold dot shows who serves.</p>'+
  '<p>On a keyboard use the left, up or right keys to hit. Hold Shift for a stronger shot. P pauses play.</p>');
}
function menu(){
 const tips=['Line up a return at any time. Swipe again to adjust.',
  'Release in green. Red dots warn of a miss.',
  'Pip punishes repeated shots with sidespin. Follow the aim cue.',
  'Pip reads patterns. Change direction and watch for spin.',
  'The shortest timing window. Vary your pace and aim for open space.'];
 panel('Rally','<p>Difficulty · Match wins</p><div id="speeds">'+modes.map((m,i)=>
  '<button id="speed'+i+'" aria-pressed="'+(i===game.mode)+'"><b>'+m.name+'</b>'+
  '<span class="rungs" aria-hidden="true">'+Array.from({length:i+1},(_,j)=>'<i style="height:'+(5+3*j)+'px"></i>').join('')+'</span>'+
  '<small>'+game.wins[i]+(game.wins[i]===1?' win':' wins')+'</small></button>').join('')+
  '</div><p id="description"></p><button id="how">How to play</button><button id="reset">New match</button>');
 const fresh=game.phase==='ready'&&!game.score.some(Boolean);
 function confirm(i){
  const change=i!==game.mode;
  panel(change?'Switch to '+modes[i].name+'?':'Start a new match?',
   (change?'<p>'+tips[i]+'</p>':'')+'<p>The score will reset. Your wins and best rally stay saved.</p><button id="confirm">Start new match</button>');
  $('confirm').onclick=()=>start(i);
 }
 modes.forEach((_,i)=>$('speed'+i).onclick=()=>{
  if(i===game.mode)return;
  if(!fresh&&game.phase!=='over'){confirm(i);return;}
  if(game.phase==='over'){start(i);return;}
  game.mode=i;save();
  modes.forEach((_,j)=>$('speed'+j).setAttribute('aria-pressed',String(i===j)));
  text('description',tips[i]);
 });
 text('description',tips[game.mode]);
 $('how').onclick=rules;
 $('reset').onclick=()=>{
  if(game.phase==='over'||fresh)start();
  else confirm(game.mode);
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
