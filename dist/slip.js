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
 if(valid(saved))data.games[mode]=saved;
}
let game,maze,buttons=[],ticks=0,last=0;
const timed=()=>data.mode==='rush';
const won=()=>maze.paths.length===game.gone.length;
const lost=()=>timed()&&!game.left&&!won();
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
function stats(){
 $('level').textContent=game.level;
 $('left').textContent=maze.paths.length-game.gone.length;
 $('counter').textContent=timed()?Math.ceil(game.left/1000)+'s':game.gone.length;
 $('counter').classList.toggle('urgent',timed()&&game.left<=8000&&!won());
 $('undo').disabled=!game.gone.length||lost();
 $('hint').disabled=won()||lost();
 $('next').hidden=!won();
}
function message(text){
 $('note').textContent=text||(won()?'Clear skies!':lost()?'Time’s up. Restart to try again.':timed()&&!ticks?'Tap an arrow to start the clock.':
  game.gone.length?'Clear the way for the other arrows.':'Tap an arrow with a clear path out.');
}
function tick(){
 if(!ticks)return;
 const now=performance.now(),before=Math.ceil(game.left/1000);
 game.left=Math.max(0,game.left-(now-last));last=now;
 if(Math.ceil(game.left/1000)!==before){stats();save();}
 if(lost()){
  clearInterval(ticks);ticks=0;
  message();show('timeout');
 }
}
function pause(){
 if(ticks){
  tick();clearInterval(ticks);ticks=0;save();
  if(!lost()&&!won())message();
 }
}
function startTimer(){
 if(timed()&&!ticks&&!lost()&&!won()&&!document.hidden){
  last=performance.now();ticks=setInterval(tick,100);
 }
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
 $('maze').setAttribute('viewBox','0 0 '+side+' '+side);
 $('paths').innerHTML=maze.paths.map(stream).join('');
 $('cue').innerHTML='';
 $('keys').replaceChildren();
 buttons=maze.paths.map((path,i)=>{
  const {name,end}=vector(path);
  const el=document.createElement('button');
  el.setAttribute('aria-label','Arrow pointing '+name+', row '+(Math.floor(end/maze.n)+1)+', column '+(end%maze.n+1));
  el.onclick=e=>{if(e.detail===0)play(i);};
  el.onfocus=()=>$('stream'+i).classList.add('focus');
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
function escapeArrow(id){
 const group=$('stream'+id);
 if(reduced.matches||!group.firstElementChild?.getTotalLength){
  group.setAttribute('display','none');return;
 }
 const path=maze.paths[id],{end,dx,dy}=vector(path),line=group.firstElementChild;
 const length=line.getTotalLength(),distance=length+(ray(path,maze.n).length+1)*100;
 const [body,shine,head]=group.children,origin=head.getAttribute('transform');
 for(const item of [body,shine]){
  item.setAttribute('d',item.getAttribute('d')+' l'+[dx*distance,dy*distance]);
  item.setAttribute('stroke-dasharray',length+' '+(length+distance+100));
 }
 const start=performance.now();
 function frame(now){
  if(!group.isConnected)return;
  const t=Math.max(0,Math.min(1,(now-start)/Math.min(550,210+distance*.22)));
  const shift=distance*(.45*t+.55*t*t);
  for(const item of [body,shine])item.setAttribute('stroke-dashoffset',-shift);
  head.setAttribute('transform','translate('+[dx*shift,dy*shift]+') '+origin);
  if(t<1)requestAnimationFrame(frame);
  else group.setAttribute('display','none');
 }
 requestAnimationFrame(frame);
}
function play(id){
 if(modal.open||won()||lost()||game.gone.includes(id))return;
 tick();if(lost())return;
 startTimer();
 const obstruction=block(maze,game.gone,id);
 if(obstruction){
  cue(id,obstruction);message('Blocked at the cross. Free that arrow first.');return;
 }
 const next=release(maze,game.gone,id);
 if(!next)return;
 const focus=document.activeElement===buttons[id];
 game.gone=next;
 if(won())pause();
 save();
 $('cue').innerHTML='';
 buttons[id].hidden=true;
 escapeArrow(id);stats();message();
 if(focus)(won()?$('next'):buttons.find(el=>!el.hidden)).focus({preventScroll:true});
}
board.onclick=e=>{
 if(!e.detail)return;
 const r=board.getBoundingClientRect();
 const col=Math.floor((e.clientX-r.left)*maze.n/r.width),row=Math.floor((e.clientY-r.top)*maze.n/r.height);
 if(col<0||row<0||col>=maze.n||row>=maze.n)return;
 const i=maze.paths.findIndex(path=>path.includes(row*maze.n+col));
 if(i!==-1)play(i);
};
function load(mode,level){
 pause();
 if(modal.open)modal.close();
 data.mode=mode;
 const previous=data.games[mode];
 const current=level||previous?.level||1;
 maze=puzzle(current);
 game=data.games[mode]=level||!previous?{level:current,gone:[],left:budget(maze)}:previous;
 for(const id of ['drift','rush'])$(id).setAttribute('aria-pressed',String(mode===id));
 $('label').textContent=timed()?'Time left':'Released';
 save();draw();
 if(lost())show('timeout');
}
function show(kind){
 const help=kind==='help',timeout=kind==='timeout';
 $('heading').textContent=help?'How to play':timeout?'Time’s up':'Restart level '+game.level+'?';
 $('detail').hidden=help;
 $('detail').textContent=timeout?'Try this maze again, or switch to Drift for untimed play.':'This resets the maze to its original position.';
 $('rules').hidden=!help;
 $('accept').textContent=help?'Got it':timeout?'Try again':'Restart level';
 $('cancel').hidden=help;
 $('cancel').textContent=timeout?'Play Drift':'Keep playing';
 $('accept').onclick=()=>{modal.close();if(!help)load(data.mode,game.level);};
 $('cancel').onclick=()=>{modal.close();if(timeout)load('drift');};
 if(!modal.open)modal.showModal();
}
for(const mode of ['drift','rush'])$(mode).onclick=()=>{if(mode!==data.mode)load(mode);};
$('next').onclick=()=>{if(won())load(data.mode,game.level+1);};
$('help').onclick=()=>{pause();if(!modal.open)show('help');};
$('restart').onclick=()=>{pause();if(!modal.open)show('restart');};
$('hint').onclick=()=>{
 if(won()||lost())return;
 const id=hint(maze,game.gone);
 cue(id,null);
 const {name,end}=vector(maze.paths[id]);
 message('Try '+name+' from row '+(Math.floor(end/maze.n)+1)+', column '+(end%maze.n+1)+'.');
};
$('undo').onclick=()=>{
 if(!game.gone.length||lost())return;
 tick();if(lost())return;
 game.gone.pop();save();draw();
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.addEventListener('pagehide',pause);
load(data.mode);
