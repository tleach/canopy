import {holes,at,centre,layouts,replay,hint} from './marbles-engine.js';

const $=id=>document.getElementById(id);
const board=$('board'),sockets=$('sockets'),modal=$('modal'),lift=$('lift');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const storageKey='canopy.marbles.v1';
const fresh=()=>({trail:[],elapsed:0,cleared:false});
let stage=0,saves=layouts.map(fresh),state,game;
let selected=-1,guide=-1,gesture=null,started=null;
const sound=(event,step)=>globalThis.canopySound?.play(event,step);
const name=i=>'ABCDEFG'[holes[i].x]+(holes[i].y+1);
const locationOf=i=>({x:50+10.8*(holes[i].x-3),y:50+10.8*(holes[i].y-3)});
const rimPosition=i=>{
 const angle=i*2*Math.PI/31;
 return {x:50+45.3*Math.sin(angle),y:50-45.3*Math.cos(angle)};
};
function position(node,{x,y}){
 node.style.left=x+'%';
 node.style.top=y+'%';
}
function colour(id){
 const {x,y}=holes[id];
 return (x+2*y)%5;
}

function restore(){
 let data;
 try{data=JSON.parse(localStorage.getItem(storageKey));}catch{return;}
 if(!data||!Array.isArray(data.saves))return;
 if(Number.isInteger(data.stage)&&layouts[data.stage])stage=data.stage;
 for(let i=0;i<layouts.length;i++){
  const saved=data.saves[i];
  if(!saved||!Number.isSafeInteger(saved.elapsed)||saved.elapsed<0)continue;
  const check=replay(i,saved.trail);
  if(check)saves[i]={trail:saved.trail,elapsed:saved.elapsed,cleared:check.won||saved.cleared===true};
 }
}
function elapsed(){
 return state.elapsed+(started===null?0:Math.max(0,Math.floor(performance.now()-started)));
}
function tick(){
 const seconds=Math.floor(elapsed()/1000);
 $('clock').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
function save(){
 try{
  localStorage.setItem(storageKey,JSON.stringify({stage,saves}));
  $('storage').hidden=true;
 }catch{$('storage').hidden=false;}
}
function pause(){
 state.elapsed=elapsed();
 started=null;
 tick();
 save();
}
function resume(){
 if(started===null&&!document.hidden&&!modal.open&&!game.won&&!game.stuck&&(state.trail.length||state.elapsed))started=performance.now();
 tick();
}
function marble(){
 const ball=document.createElement('span');
 ball.className='ball';
 ball.setAttribute('aria-hidden','true');
 return ball;
}
const balls=[],buttons=holes.map((_,i)=>{
 const button=document.createElement('button');
 position(button,locationOf(i));
 button.classList.toggle('middle',i===centre);
 button.tabIndex=i===centre?0:-1;
 button.onclick=e=>{if(e.detail===0&&!gesture&&!modal.open)tap(i);};
 const ball=marble();
 balls.push(ball);
 button.append(ball);
 sockets.append(button);
 return button;
});
const captured=Array.from({length:31},(_,i)=>{
 const ball=marble();
 position(ball,rimPosition(i));
 $('rim').append(ball);
 return ball;
});
function marks(){
 buttons.forEach((button,i)=>{
  const id=game.board[i];
  const landing=game.choices.some(m=>m.from===selected&&m.to===i);
  const mobile=game.choices.some(m=>m.from===i);
  let label=name(i)+(i===centre?', centre':'');
  if(id===null){
   label+=landing?', available landing':', empty';
   button.removeAttribute('aria-pressed');
  }else{
   label+=mobile?', marble, can jump':', marble';
   button.setAttribute('aria-pressed',String(selected===i));
  }
  if(i===guide)label+=', hint';
  button.setAttribute('aria-label',label);
  button.classList.toggle('land',landing);
  button.classList.toggle('guide',i===guide);
  button.classList.toggle('hover',false);
 });
}
function note(message){$('note').textContent=message;}
function render(){
 const {name:title}=layouts[stage];
 $('level').textContent='Board '+(stage+1);
 $('layout').textContent=title;
 $('boards').setAttribute('aria-label','Choose a board. Playing '+title);
 $('count').textContent=game.left;
 $('next').hidden=!game.won;
 $('next').textContent=stage===layouts.length-1?'All boards':'Next board';
 $('undo').disabled=!state.trail.length;
 $('hint').disabled=game.won||game.stuck;
 $('reset').disabled=!state.trail.length&&!state.elapsed;
 board.classList.toggle('complete',game.won);
 balls.forEach((ball,i)=>{
  const id=game.board[i];
  ball.hidden=id===null;
  if(id!==null)ball.dataset.colour=colour(id);
 });
 captured.forEach((ball,i)=>{
  ball.hidden=i>=game.rim.length;
  if(!ball.hidden)ball.dataset.colour=colour(game.rim[i]);
 });
 marks();
 if(game.won)note(game.board[centre]!==null?'Perfect centre finish!':'Just one left. Well played!');
 else if(game.stuck)note('No jumps left. Undo a jump or restart.');
 else if(selected>=0)note('Tap a glowing hole to land.');
 else if(!stage&&!state.trail.length)note('Jump the bottom marble over the one above it.');
 else if(!state.trail.length)note('Jump over a neighbour. Leave just one marble.');
 else note(game.choices.length===1?'One jump available.':game.choices.length+' jumps available.');
}
function load(index){
 stage=index;
 state=saves[stage];
 game=replay(stage,state.trail);
 selected=guide=-1;
 started=null;
 render();
 resume();
 save();
}
function animate(ball,origin,target,scale,duration){
 if(reduce.matches||!ball.animate)return;
 const factor=board.getBoundingClientRect().width/100;
 const dx=(origin.x-target.x)*factor,dy=(origin.y-target.y)*factor;
 const pose=(x,y,n)=>({transform:'translate(-50%, -50%) translate('+x+'px,'+y+'px) scale('+n+')'});
 ball.animate([pose(dx,dy,scale),pose(dx*.52,dy*.52-factor*3,scale*1.14),pose(0,0,1)],{duration,easing:'ease-out'});
}
function play(from,to,dragged=false){
 const move=game.choices.find(m=>m.from===from&&m.to===to);
 if(!move)return false;
 state.trail.push([from,to]);
 game=replay(stage,state.trail);
 if(game.won)state.cleared=true;
 if(game.won||game.stuck)pause();
 else {resume();save();}
 selected=guide=-1;
 render();
 if(!dragged)animate(balls[to],locationOf(from),locationOf(to),1,190);
 const index=game.rim.length-1;
 animate(captured[index],locationOf(move.over),rimPosition(index),1.5,340);
 sound(game.won?'win':game.stuck?'error':'pair');
 if(game.won)$('next').focus({preventScroll:true});
 return true;
}
function tap(i){
 if(game.won||game.stuck||i<0)return;
 if(selected!==-1&&play(selected,i))return;
 if(game.board[i]===null){
  note(selected<0?'Choose a marble first.':'Jump over one marble into a glowing hole.');
  return;
 }
 if(!game.choices.some(m=>m.from===i)){
  note('That marble can’t jump. Try another.');
  return;
 }
 selected=selected===i?-1:i;
 guide=-1;
 marks();
 if(selected<0)render();
 else {
  note('Tap a glowing hole to land.');
  sound('tick',1);
 }
}

// Hit-test in board coordinates. Pointer capture also permits drags which
// briefly leave the board before returning to a legal hole.
function point(event){
 const rect=board.getBoundingClientRect();
 return {x:(event.clientX-rect.left)*100/rect.width,y:(event.clientY-rect.top)*100/rect.height};
}
function nearest({x,y}){
 return at(3+Math.round((x-50)/10.8),3+Math.round((y-50)/10.8));
}
board.addEventListener('pointerdown',event=>{
 if(gesture||event.button!==0||game.stuck||game.won||modal.open)return;
 const start=point(event),from=nearest(start);
 if(from<0)return;
 event.preventDefault();
 board.setPointerCapture(event.pointerId);
 gesture={id:event.pointerId,start,from,dragged:false,selected,guide};
});
function drag(event){
 if(!gesture||gesture.id!==event.pointerId)return;
 const {from,start}=gesture;
 if(!game.choices.some(m=>m.from===from))return;
 const p=point(event);
 if(!gesture.dragged&&Math.hypot(start.x-p.x,start.y-p.y)<2.2)return;
 if(!gesture.dragged){
  gesture.dragged=true;
  selected=from;
  guide=-1;
  marks();
  buttons[from].classList.add('dragged');
  lift.dataset.colour=colour(game.board[from]);
  lift.hidden=false;
 }
 position(lift,{x:Math.min(96,Math.max(4,p.x)),y:Math.min(96,Math.max(4,p.y))});
 const target=nearest(p);
 for(const m of game.choices)if(m.from===from)buttons[m.to].classList.toggle('hover',target===m.to);
}
function cancel(event){
 if(!gesture||event&&event.pointerId!==gesture.id)return;
 buttons[gesture.from].classList.remove('dragged');
 lift.hidden=true;
 selected=gesture.selected;
 guide=gesture.guide;
 gesture=null;
 marks();
}
board.addEventListener('pointermove',drag);
board.addEventListener('pointerup',event=>{
 if(!gesture||event.pointerId!==gesture.id)return;
 drag(event);
 const {from,dragged}=gesture;
 const to=nearest(point(event));
 cancel();
 if(dragged){
  if(!play(from,to,true))note('Jump over one marble in a straight line.');
 }else if(from===to)tap(from);
});
for(const event of ['pointercancel','lostpointercapture'])board.addEventListener(event,cancel);
sockets.addEventListener('keydown',event=>{
 if(gesture)return;
 const i=buttons.indexOf(event.target);
 if(i<0)return;
 if(event.key==='Escape'){selected=guide=-1;render();return;}
 const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
 if(!delta)return;
 event.preventDefault();
 const j=at(holes[i].x+delta[0],holes[i].y+delta[1]);
 if(j===-1)return;
 buttons.forEach((button,k)=>button.tabIndex=k===j?0:-1);
 buttons[j].focus({preventScroll:true});
});

$('undo').onclick=()=>{
 if(gesture||!state.trail.length)return;
 state.trail.pop();
 game=replay(stage,state.trail);
 selected=guide=-1;
 render();
 resume();
 save();
 sound('undo');
};
$('hint').onclick=()=>{
 if(gesture||game.stuck||game.won)return;
 const {move,reason}=hint(game.board);
 selected=move?.from??-1;
 guide=move?.to??-1;
 marks();
 if(move){
  note('Jump the glowing marble into the gold hole.');
  sound('tick',3);
 }else note(reason==='blocked'?'No finish from here. Undo a jump.':'No clear route yet. Try another jump or undo.');
};
function show(type){
 if(gesture)return;
 pause();
 $('heading').textContent=type==='boards'?'Choose a board':type==='reset'?'Restart '+layouts[stage].name+'?':'How to play';
 $('rules').hidden=type!=='help';
 $('selector').hidden=type!=='boards';
 $('confirm').hidden=type!=='reset';
 $('confirm').textContent='Put the marbles back and reset the clock for this board?';
 $('cancel').hidden=type!=='reset';
 $('accept').textContent=type==='reset'?'Restart board':type==='boards'?'Back to game':'Got it';
 if(type==='boards'){
  const choices=$('choices');
  choices.replaceChildren();
  layouts.forEach(({name:title,start},i)=>{
   const button=document.createElement('button');
   const detail=document.createElement('small');
   const {trail,cleared}=saves[i];
   button.textContent=(i+1)+' · '+title;
   button.setAttribute('aria-current',String(i===stage));
   detail.textContent=trail.length===start.length-1?'✓ Solved':(cleared?'✓ ':'')+(start.length-trail.length)+(trail.length?' left':' marbles');
   button.append(detail);
   button.onclick=()=>{modal.close();load(i);};
   choices.append(button);
  });
 }
 $('accept').onclick=()=>{
  modal.close();
  if(type==='reset'){
   saves[stage]={...fresh(),cleared:state.cleared};
   load(stage);
  }
 };
 modal.showModal();
}
$('cancel').onclick=()=>modal.close();
modal.addEventListener('close',resume);
$('boards').onclick=()=>show('boards');
$('help').onclick=()=>show('help');
$('reset').onclick=()=>show('reset');
$('next').onclick=()=>{
 if(!game.won)return;
 if(stage===layouts.length-1)show('boards');
 else load(stage+1);
};
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){cancel();pause();}
 else resume();
});
window.addEventListener('pagehide',()=>{cancel();pause();});
window.addEventListener('pageshow',resume);
restore();
load(stage);
setInterval(tick,500);
