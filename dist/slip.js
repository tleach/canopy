import {puzzle,budget,valid,release,hint,block,ray} from './slip-engine.js';

const $=id=>document.getElementById(id);
const board=$('board'),modal=$('modal'),key='canopy.slip.v1';
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const palette=['#66f8ec','#ff907d','#ffdc6b','#c9a1ff','#5fbaff','#ff93c2','#b6ef86'];
let raw;
try{raw=JSON.parse(localStorage.getItem(key));}catch{}
const data={mode:raw?.mode==='rush'?'rush':'drift',games:{}};
for(const mode of ['drift','rush']){
 const saved=raw?.games?.[mode];
 if(!saved||typeof saved!=='object')continue;
 const legacy=saved.layout===undefined;
 if(legacy)saved.layout=1;
 if(!valid(saved,mode))continue;
 // Drift used to be untimed. Its saved clock was a placeholder.
 if(mode==='drift'&&saved.strikes===undefined)saved.left=budget(puzzle(saved.level,saved.layout),mode);
 saved.strikes??=0;
 // Start untouched older levels on the larger board immediately. Never
 // reinterpret a move, a loss or a completed board on a different layout.
 if(legacy&&!saved.gone.length&&!saved.strikes&&saved.left>0){
  saved.layout=2;saved.left=budget(puzzle(saved.level),mode);
 }
 data.games[mode]=saved;
}
let game,maze,buttons=[],ticks=0,last=0;
const won=()=>maze.paths.length===game.gone.length;
const lost=()=>!won()&&(game.left===0||game.strikes===3);
const x=cell=>cell%maze.n*100+50,y=cell=>Math.floor(cell/maze.n)*100+50;
const pt=cell=>[x(cell),y(cell)];
function vector(path){
 const end=path.at(-1),d=end-path.at(-2);
 return {end,dx:Math.abs(d)===1?d:0,dy:Math.trunc(d/maze.n),
  name:d===1?'right':d===-1?'left':d>0?'down':'up'};
}
function save(){
 try{localStorage.setItem(key,JSON.stringify(data));$('storage').hidden=true;}
 catch{$('storage').hidden=false;}
}
function clock(){
 const seconds=Math.ceil(game.left/1000);
 const value=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 if($('counter').textContent!==value)$('counter').textContent=value;
 const urgent=seconds<=8&&!won();
 $('counter').classList.toggle('urgent',urgent);
 $('timeBar').classList.toggle('urgent',urgent);
 $('timeBar').style.setProperty('transform','scaleX('+(game.left/budget(maze,data.mode))+')');
}
function stats(){
 $('level').textContent=game.level;
 $('size').textContent=maze.n+'×'+maze.n;
 $('left').textContent=maze.paths.length-game.gone.length;
 clock();
 $('strikes').setAttribute('aria-label',game.strikes+' of 3 strikes');
 for(let i=1;i<=3;i++)$('strike'+i).classList.toggle('hit',game.strikes>=i);
 $('undo').disabled=!game.gone.length||lost()||won();
 $('hint').disabled=won()||lost();
 $('next').hidden=!won();
}
function message(text,blocked=false){
 $('note').classList.toggle('blocked',blocked);
 $('note').textContent=text||(won()?'Clear skies!':lost()?'Restart to try again.':
  game.gone.length?'Clear the way for the other arrows.':'Tap an arrow with a clear path out.');
}
function stopTimer(){
 clearInterval(ticks);ticks=0;
}
function endAttempt(){
 stopTimer();save();stats();message();
 if(lost())show(game.strikes===3?'strikes':'timeout');
}
function tick(){
 if(!ticks)return;
 const now=performance.now(),before=Math.ceil(game.left/1000);
 game.left=Math.max(0,game.left-(now-last));last=now;
 if(!game.left)return endAttempt();
 clock();
 if(Math.ceil(game.left/1000)!==before)save();
}
function pause(){
 if(!ticks)return;
 tick();stopTimer();save();
}
function startTimer(){
 if(!ticks&&!lost()&&!won()&&!modal.open&&!document.hidden){
  last=performance.now();ticks=setInterval(tick,100);
 }
}
// Check the exact deadline before processing input between display ticks.
function canPlay(){
 if(modal.open||document.hidden||won()||lost())return false;
 tick();return !lost();
}
function stream(path,i){
 const {end,dx,dy}=vector(path);
 // Round each inner corner without leaving the cell it occupies.
 let curve='M'+pt(path[0]);
 for(let j=1;j<path.length-1;j++){
  const a=path[j-1],b=path[j],c=path[j+1];
  if(a+c===2*b)continue;
  curve+=' L'+[x(b)*.7+x(a)*.3,y(b)*.7+y(a)*.3]+' Q'+pt(b)+' '+[x(b)*.7+x(c)*.3,y(b)*.7+y(c)*.3];
 }
 curve+=' L'+pt(end);
 const angle=Math.atan2(dy,dx)*180/Math.PI;
 return '<g id="stream'+i+'" class="stream" style="color:'+palette[i%palette.length]+'">'+
  '<path class="line" d="'+curve+'"/><path class="shine" d="'+curve+'"/>'+
  '<g transform="translate('+pt(end)+') rotate('+angle+')"><path d="M37 0L-16 -27L-8 0L-16 27Z" fill="currentColor"/>'+
  '<path d="M26 0L-9 -19L-5 -7Z" stroke="none" fill="#ffffff85"/></g></g>';
}
function draw(){
 const side=maze.n*100;
 highlighted=null;
 $('paper').setAttribute('width',side);
 $('paper').setAttribute('height',side);
 viewport();
 $('paths').innerHTML=maze.paths.map(stream).join('');
 $('cue').innerHTML='';
 $('keys').replaceChildren();
 buttons=maze.paths.map((path,i)=>{
  const {name,end}=vector(path);
  const el=document.createElement('button');
  el.setAttribute('aria-label','Arrow pointing '+name+', row '+(Math.floor(end/maze.n)+1)+', column '+(end%maze.n+1));
  el.onclick=e=>{if(e.detail===0)play(i);};
  el.onfocus=()=>{reveal(end);$('stream'+i).classList.add('focus');};
  el.onblur=()=>$('stream'+i).classList.remove('focus');
  const gone=game.gone.includes(i);
  el.hidden=gone;
  $('stream'+i).setAttribute('display',gone?'none':'inline');
  $('keys').append(el);
  return el;
 });
 stats();message();
}
function cue(id,obstacle){
 const path=maze.paths[id],{end,dx,dy}=vector(path);
 const dist=ray(path,maze.n).length*100+50;
 const stop=obstacle?pt(obstacle.cell):[x(end)+dx*dist,y(end)+dy*dist];
 $('cue').innerHTML='<path d="M'+pt(end)+' L'+stop+'" stroke="white" stroke-width="6" stroke-dasharray="11 13"/>'+
  (obstacle?'<g transform="translate('+stop+')"><circle r="33" fill="#821636" stroke="#fff" stroke-width="5"/><path d="M-12 -12 12 12M-12 12 12 -12" stroke="white" stroke-width="8" stroke-linecap="round"/></g>':
   '<circle cx="'+x(end)+'" cy="'+y(end)+'" r="44" stroke="white" stroke-width="6" fill="none"/>');
}
function moveArrow(id,obstacle){
 const group=$('stream'+id);
 group.finishMotion?.();
 if(reduced.matches||!group.firstElementChild?.getTotalLength){
  if(!obstacle)group.setAttribute('display','none');
  return;
 }
 const path=maze.paths[id],{end,dx,dy}=vector(path);
 const [body,shine,head]=group.children,origin=head.getAttribute('transform');
 const curve=body.getAttribute('d'),length=body.getTotalLength();
 const distance=obstacle?Math.hypot(x(obstacle.cell)-x(end),y(obstacle.cell)-y(end))-55:
  length+(ray(path,maze.n).length+1)*100;
 for(const item of [body,shine]){
  item.setAttribute('d',curve+' l'+[dx*distance,dy*distance]);
  item.setAttribute('stroke-dasharray',length+' '+(length+distance+100));
 }
 const start=performance.now();
 function restore(){
  group.finishMotion=null;
  for(const item of [body,shine]){
   item.setAttribute('d',curve);
   item.removeAttribute('stroke-dasharray');
   item.removeAttribute('stroke-dashoffset');
  }
  head.setAttribute('transform',origin);
  if(!obstacle)group.setAttribute('display','none');
 }
 group.finishMotion=restore;
 function frame(now){
  if(!group.isConnected||group.finishMotion!==restore)return;
  const t=Math.max(0,Math.min(1,(now-start)/Math.min(550,210+distance*.22)));
  const shift=distance*(obstacle?Math.sin(t*Math.PI):.45*t+.55*t*t);
  for(const item of [body,shine])item.setAttribute('stroke-dashoffset',-shift);
  head.setAttribute('transform','translate('+[dx*shift,dy*shift]+') '+origin);
  if(t<1)requestAnimationFrame(frame);
  else restore();
 }
 requestAnimationFrame(frame);
}
function play(id){
 if(!maze.paths[id]||game.gone.includes(id)||!canPlay())return;
 highlighted=null;
 const obstruction=block(maze,game.gone,id);
 if(obstruction){
  game.strikes++;
  cue(id,obstruction);moveArrow(id,obstruction);
  if(lost())return endAttempt();
  save();stats();message('Blocked. Strike '+game.strikes+' of 3.',true);
  return;
 }
 const next=release(maze,game.gone,id);
 if(!next)return;
 const focus=document.activeElement===buttons[id];
 game.gone=next;
 $('cue').innerHTML='';
 buttons[id].hidden=true;
 moveArrow(id);
 if(won()){resetZoom();endAttempt();}
 else{save();stats();message();}
 if(focus)(won()?$('next'):buttons.find(el=>!el.hidden)).focus({preventScroll:true});
}
// Keep the viewport and touch coordinates in cells. A pinch stays anchored
// at the two fingers and a drag must never turn into a strike on release.
const touches=new Map();
let camera,gesture,moved=false,highlighted=null;
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
function viewport(){
 const {x,y,span}=camera;
 $('maze').setAttribute('viewBox',[x,y,span,span].map(c=>c*100).join(' '));
 if(span<maze.n){
  const scale=100/maze.n;
  $('region').setAttribute('x',x*scale);
  $('region').setAttribute('y',y*scale);
  $('region').setAttribute('width',span*scale);
  $('region').setAttribute('height',span*scale);
 }
}
function position(x,y,span){
 const limit=maze.n-span,zoomed=limit>0;
 const changed=!camera||zoomed!==board.classList.contains('zoomed');
 camera={x:clamp(x,0,limit),y:clamp(y,0,limit),span};
 viewport();
 if(!changed)return;
 board.classList.toggle('zoomed',zoomed);
 if(zoomed)$('locator').removeAttribute('hidden');
 else $('locator').setAttribute('hidden','');
 $('zoomLabel').textContent=zoomed?'Fit':'Zoom';
 $('zoom').setAttribute('aria-label',zoomed?'Fit whole maze':'Zoom in');
 $('plus').style.setProperty('display',zoomed?'none':'inline');
}
function resetZoom(){
 touches.clear();gesture=null;moved=false;
 position(0,0,maze.n);
}
function reveal(cell){
 const {span}=camera;
 if(span<maze.n)position((cell%maze.n)+.5-span/2,Math.floor(cell/maze.n)+.5-span/2,span);
}
$('zoom').onclick=()=>{
 if(camera.span<maze.n){resetZoom();return;}
 const span=Math.min(9,maze.n*.6);
 position((maze.n-span)/2,(maze.n-span)/2,span);
 if(highlighted!==null)reveal(highlighted);
};
function point(e){
 const r=board.getBoundingClientRect();
 return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height,width:r.width};
}
function fingers(){
 const [a,b]=touches.values();
 return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,width:a.width,d:Math.max(.01,Math.hypot(a.x-b.x,a.y-b.y))}:a;
}
board.addEventListener('pointerdown',e=>{
 if(e.button!==0||touches.size>=2||modal.open)return;
 board.setPointerCapture(e.pointerId);
 touches.set(e.pointerId,point(e));
 moved=touches.size>1;
 gesture={start:fingers(),camera};
});
board.addEventListener('pointermove',e=>{
 if(!touches.has(e.pointerId))return;
 touches.set(e.pointerId,point(e));
 const p=fingers(),{start,camera:from}=gesture;
 if(!moved&&Math.hypot(p.x-start.x,p.y-start.y)*p.width<8)return;
 moved=true;
 const span=p.d?clamp(from.span*start.d/p.d,Math.min(5,maze.n/2),maze.n):from.span;
 position(from.x+start.x*from.span-p.x*span,from.y+start.y*from.span-p.y*span,span);
});
function endTouch(e){
 if(!touches.delete(e.pointerId))return;
 if(e.type==='pointercancel')moved=true;
 gesture=touches.size?{start:fingers(),camera}:null;
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])board.addEventListener(name,endTouch);
board.onclick=e=>{
 if(!e.detail||moved||touches.size)return;
 const p=point(e);
 if(p.x<0||p.y<0||p.x>=1||p.y>=1)return;
 const col=Math.floor(camera.x+p.x*camera.span),row=Math.floor(camera.y+p.y*camera.span);
 const i=maze.paths.findIndex(path=>path.includes(row*maze.n+col));
 if(i!==-1)play(i);
};
function load(mode,level){
 pause();
 if(modal.open)return;
 data.mode=mode;
 const previous=data.games[mode];
 const current=level||previous?.level||1;
 const layout=previous?.level===current?previous.layout:2;
 maze=puzzle(current,layout);
 game=data.games[mode]=level||!previous?{level:current,layout,gone:[],left:budget(maze,mode),strikes:0}:previous;
 resetZoom();
 for(const id of ['drift','rush'])$(id).setAttribute('aria-pressed',String(mode===id));
 save();draw();
 if(lost())show(game.strikes===3?'strikes':'timeout');
 else startTimer();
}
function show(kind){
 const help=kind==='help',failed=lost();
 $('heading').textContent=help?'How to play':kind==='strikes'?'Three strikes':kind==='timeout'?'Time’s up':'Restart level '+game.level+'?';
 $('detail').hidden=help;
 $('detail').textContent=failed?'Try level '+game.level+' again with a full clock and no strikes.':'This resets the maze, time and strikes.';
 $('rules').hidden=!help;
 $('accept').textContent=help?'Got it':'Restart level';
 $('cancel').hidden=help;
 $('cancel').textContent=failed?'Back to Canopy':'Keep playing';
 $('accept').onclick=()=>{modal.close();if(help)startTimer();else load(data.mode,game.level);};
 $('cancel').onclick=()=>{if(failed)location.assign('./');else{modal.close();startTimer();}};
 if(!modal.open)modal.showModal();
}
modal.oncancel=e=>{if(lost())e.preventDefault();};
modal.onclose=startTimer;
for(const mode of ['drift','rush'])$(mode).onclick=()=>{if(mode!==data.mode)load(mode);};
$('next').onclick=()=>{if(won())load(data.mode,game.level+1);};
$('help').onclick=()=>{pause();if(!modal.open)show('help');};
$('restart').onclick=()=>{pause();if(!modal.open)show('restart');};
$('hint').onclick=()=>{
 if(!canPlay())return;
 const id=hint(maze,game.gone);
 cue(id,null);
 const {name,end}=vector(maze.paths[id]);
 highlighted=end;
 reveal(end);
 message('Try '+name+' from row '+(Math.floor(end/maze.n)+1)+', column '+(end%maze.n+1)+'.');
};
$('undo').onclick=()=>{
 if(!game.gone.length||!canPlay())return;
 game.gone.pop();save();draw();
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else startTimer();});
window.addEventListener('pagehide',pause);
window.addEventListener('pageshow',startTimer);
load(data.mode);
