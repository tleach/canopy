import {newBoard,validBoard,extend,isLoop,clearIds,play,hint} from './glow-engine.js';

const $=id=>document.getElementById(id);
const field=$('field'),modal=$('modal'),buttons=[];
const names=['rose','aqua','gold','purple','blue'];
const colours=['#ff6487','#3aedd1','#ffcf4c','#c394ff','#55acff'];
const marks=['M6 12h12 M12 6v12','M6 15l6-7 6 7','M12 5l7 7-7 7-7-7Z','M6 9h12 M6 15h12','M7 17 17 7'];
const modes={moves:'30 moves',sprint:'60 seconds',zen:'Zen'};
const storage='canopy.glow.v1';
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const x=i=>i%6*100+50,y=i=>Math.floor(i/6)*100+50;
const count=n=>Number.isSafeInteger(n)&&n>=0;
let saved;
try{saved=JSON.parse(localStorage.getItem(storage));}catch{}
const data={mode:Object.hasOwn(modes,saved?.mode)?saved.mode:'moves',games:{},best:{}};
for(const mode of Object.keys(modes)){
 const g=saved?.games?.[mode];
 if(validBoard(g?.board)&&[g.moves,g.score,g.moons].every(count)&&Number.isFinite(g.left)&&g.left>=0&&g.left<=60000)data.games[mode]=g;
 data.best[mode]=count(saved?.best?.[mode])?saved.best[mode]:0;
}
let game,path=[],pointer=null,preview=[],tipTimer,ticking=0,stamp=0,canSave=true;
const over=()=>data.mode==='moves'?game.moves>=30:data.mode==='sprint'&&game.left===0;
function save(){
 try{localStorage.setItem(storage,JSON.stringify(data));canSave=true;}catch{canSave=false;}
}
function message(text){
 clearTimeout(tipTimer);
 $('note').textContent=text||(!canSave?'Storage unavailable. Progress may not be saved.':
   over()?'Round complete':data.mode==='sprint'&&!ticking?'Touch a firefly to start the clock':
   !game.moves?'Connect matching lights. Close a loop to clear a colour.':'Catch the gold ring for +5. Five rings earn +15.');
 if(text)tipTimer=setTimeout(()=>{if(!path.length&&!preview.length)message();},2900);
}
function stats(){
 $('score').textContent=game.score;
 $('counter').textContent=data.mode==='moves'?'Moves left':data.mode==='sprint'?'Seconds':'Moves';
 $('remaining').textContent=data.mode==='moves'?30-game.moves:data.mode==='sprint'?Math.ceil(game.left/1000):game.moves;
 $('stats').classList.toggle('urgent',data.mode==='sprint'&&game.left<=10000);
 $('best').textContent=data.best[data.mode];
 const progress=game.moons%5;
 $('moons').innerHTML=Array.from({length:5},(_,i)=>'<svg class="'+(i<progress?'lit':'')+'" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.8 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z"/></svg>').join('');
 $('moons').setAttribute('aria-label',progress+' out of five moons for a bonus');
}
function clock(){
 if(!ticking)return;
 const now=performance.now(),before=Math.ceil(game.left/1000);
 game.left=Math.max(0,game.left-(now-stamp));stamp=now;
 if(Math.ceil(game.left/1000)!==before){stats();save();}
 if(!game.left){clearInterval(ticking);ticking=0;globalThis.canopySound?.play('win');finish();}
}
function pause(){
 if(ticking){clock();clearInterval(ticking);ticking=0;save();}
}
function startClock(){
 if(data.mode!=='sprint'||ticking||over())return;
 stamp=performance.now();ticking=setInterval(clock,100);
}
function paint(result){
 const {cells,moon}=game.board;
 cells.forEach((value,i)=>{
  const button=buttons[i];
  button.className=i===moon?'moon':'';
  button.style.setProperty('--hue',colours[value]);
  button.style.setProperty('--shine',colours[value]+'63');
  button.setAttribute('aria-label','Row '+(Math.floor(i/6)+1)+', column '+(i%6+1)+', '+names[value]+(i===moon?', moonlit':''));
  button.innerHTML='<span class="fly"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+marks[value]+'"/></svg></span>';
  if(result&&!reduced&&button.animate){
   const source=result.sources[i];
   if(source!==i)button.animate([{transform:'translateY('+((source-i)*100/6)+'%)',opacity:source<0?0:1},{offset:.83,transform:'translateY(4%)',opacity:1},{transform:'translateY(0)'}],{duration:225+Math.min(160,(i-source)*5),easing:'ease-out'});
   if(result.caught&&i===moon)button.firstElementChild.animate([{transform:'scale(.4)'},{transform:'scale(1.36)'},{transform:'scale(1)'}],{duration:460});
  }
 });
 stats();trace();message();
}
function trace(){
 const cells=game.board.cells;
 const route=preview.length?preview:path;
 const loop=isLoop(route),selected=loop?clearIds(cells,route):route;
 $('thread').style.color=colours[cells[route[0]]]||'transparent';
 $('thread').classList.toggle('suggest',!!preview.length);
 $('line').setAttribute('points',route.map(i=>x(i)+','+y(i)).join(' '));
 buttons.forEach((b,i)=>{
  b.classList.toggle('on',selected.includes(i));
  b.classList.toggle('muted',route.length>0&&cells[i]!==cells[route[0]]);
  b.setAttribute('aria-pressed',String(path.includes(i)));
 });
 $('collect').disabled=path.length<2;
 if(preview.length)message(loop?'Try this loop to collect every '+names[cells[route[0]]]+' light.':'Trace the dotted path.');
 else if(route.length)message(loop?'Loop! Collect '+selected.length+' lights':route.length===1?'Slide to a matching neighbour.':route.length+' linked · Join back to make a loop');
 else message();
}
function cancel(){
 path=[];pointer=null;preview=[];trace();
}
function load(mode,fresh=false){
 pause();
 if(modal.open)modal.close();
 data.mode=mode;pointer=null;path=[];preview=[];
 if(fresh||!data.games[mode])data.games[mode]={board:newBoard(),score:0,moons:0,moves:0,left:60000};
 game=data.games[mode];
 Object.keys(modes).forEach(id=>$(id).setAttribute('aria-pressed',String(mode===id)));
 save();paint();
 if(over())finish();
}
function collect(){
 if(ticking)clock();
 if(over()||pointer)return;
 const result=play(game.board,path,game.moons);
 if(!result)return;
 path=[];preview=[];
 game.board=result.board;
 game.moves++;
 game.score+=result.points;
 game.moons+=Number(result.caught);
 data.best[data.mode]=Math.max(game.score,data.best[data.mode]);
 save();paint(result);
 globalThis.canopySound?.play(over()?'win':result.loop?'bonus':result.caught?'pair':'move');
 message((result.loop?'Colour sweep!  ':'')+'+'+result.points+(result.caught?(game.moons%5?' · Moon caught':' · Five moons!'):''));
 if(over())finish();
}
function add(index){
 const next=extend(game.board.cells,path,index);
 if(next!==path){
  if(next.length>path.length)globalThis.canopySound?.play('tick',next.length-1);
  path=next;trace();
 }
}
function tap(i){
 if(over()||pointer||modal.open)return;
 startClock();preview=[];
 if(path.at(-1)===i){
  if(path.length>1)collect();else cancel();
  return;
 }
 const next=extend(game.board.cells,path,i);
 if(next.length>path.length)globalThis.canopySound?.play('tick',next.length-1);
 path=next===path?[i]:next;
 trace();
}
function locate(e){
 const r=field.getBoundingClientRect();
 return [(e.clientX-r.left)*600/r.width,(e.clientY-r.top)*600/r.height];
}
function near([a,b],radius){
 const i=Math.floor(a/100)+Math.floor(b/100)*6;
 return a>=0&&b>=0&&a<600&&b<600&&Math.hypot(x(i)-a,y(i)-b)<=radius?i:-1;
}
function move(e){
 const point=locate(e),prev=pointer.last;
 const distance=Math.hypot(...point.map((v,i)=>v-prev[i]));
 if(!pointer.moved&&distance<29)return;
 if(!pointer.moved){
  pointer.moved=true;path=[pointer.cell];trace();
 }
 const steps=Math.ceil(distance/14);
 for(let j=1;j<=steps;j++){
  const i=near(prev.map((v,k)=>v+(point[k]-v)*j/steps),43);
  if(i>=0&&i!==path.at(-1))add(i);
 }
 pointer.last=point;
}
field.addEventListener('pointerdown',e=>{
 if(e.button!==0||pointer||over())return;
 const last=locate(e),cell=near(last,67);
 if(cell<0)return;
 e.preventDefault();startClock();field.setPointerCapture(e.pointerId);
 preview=[];
 pointer={id:e.pointerId,last,cell,moved:false,original:path};
 if(!path.length)path=[cell];
 trace();
});
field.addEventListener('pointermove',e=>{if(pointer?.id===e.pointerId)move(e);});
field.addEventListener('pointerup',e=>{
 if(pointer?.id!==e.pointerId)return;
 move(e);
 const {original,moved,cell}=pointer;pointer=null;
 if(moved){if(path.length>1)collect();else cancel();}
 else{path=original;tap(cell);}
});
for(const event of ['pointercancel','lostpointercapture'])field.addEventListener(event,e=>{if(pointer?.id===e.pointerId)cancel();});
for(let i=0;i<36;i++){
 const b=document.createElement('button');
 b.tabIndex=i? -1:0;
 b.onclick=e=>{if(e.detail===0)tap(i);};
 buttons.push(b);$('tiles').append(b);
}
field.addEventListener('keydown',e=>{
 const i=buttons.indexOf(e.target);
 if(e.key==='Escape'){cancel();return;}
 if(e.key==='Enter'&&path.length>1){e.preventDefault();collect();return;}
 const next={ArrowDown:i+6,ArrowUp:i-6,ArrowLeft:i%6?i-1:-1,ArrowRight:i%6!==5?i+1:-1}[e.key];
 if(!buttons[next])return;
 e.preventDefault();buttons[i].tabIndex=-1;buttons[next].tabIndex=0;buttons[next].focus();
});
function panel(title,content,action){
 $('sheet').innerHTML='<h2 id="heading">'+title+'</h2>'+content+'<button class="primary" id="ok">'+action+'</button>';
 if(!modal.open)modal.showModal();
 $('ok').onclick=()=>modal.close();
}
function finish(){
 cancel();
 panel('Grove illuminated','<p>You scored <strong>'+game.score+' points</strong> in '+game.moves+' moves and caught '+game.moons+' moons. Your best in '+modes[data.mode]+' is '+data.best[data.mode]+'.</p>','Play again');
 $('sheet').insertAdjacentHTML('beforeend','<button id="other">Change mode</button><a href="./">Back to Canopy</a>');
 $('ok').onclick=()=>load(data.mode,true);
 $('other').onclick=()=>modal.close();
}
$('help').onclick=()=>{
 pause();cancel();
 panel('How to play','<p>Link two or more matching fireflies horizontally or vertically. Drag back to undo. Release to collect, or tap a path and press Collect.</p><p><strong>Close a loop</strong> to catch every firefly of that colour. Each light is worth one point. The gold ring adds five points and every fifth ring adds another 15.</p><p>Try 30 moves, race the clock or play Zen for as long as you like. Each mode saves separately. The clock starts on touch and pauses when you leave.</p>','Got it');
};
$('hint').onclick=()=>{
 if(over()){finish();return;}
 cancel();preview=hint(game.board.cells);trace();
};
$('restart').onclick=()=>{
 pause();cancel();
 if(over()){load(data.mode,true);return;}
 panel('New round?','<p>Start again in '+modes[data.mode]+'? Your best score and other modes are kept.</p><button id="keep">Keep playing</button>','Start again');
 $('keep').onclick=()=>modal.close();
 $('ok').onclick=()=>load(data.mode,true);
};
$('collect').onclick=collect;
modal.onclose=()=>{if(!over())message();};
for(const mode of Object.keys(modes))$(mode).onclick=()=>load(mode);
function suspend(){pause();cancel();save();}
window.addEventListener('pagehide',suspend);
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();});
load(data.mode);
