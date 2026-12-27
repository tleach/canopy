import {puzzle,budget,valid,release,waitingExits,hint,route,visible} from './slip-engine.js';

const $=id=>document.getElementById(id);
const board=$('board'),modal=$('modal'),key='canopy.slip.v1';
const currentLayout=4;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const palette=['#66f8ec','#ff907d','#ffdc6b','#c9a1ff','#5fbaff','#ff93c2','#b6ef86'];
let raw;
try{raw=JSON.parse(localStorage.getItem(key));}catch{}
const data={mode:raw?.mode==='rush'?'rush':'drift',games:{}};
for(const mode of ['drift','rush']){
 const saved=raw?.games?.[mode];
 if(!saved||typeof saved!=='object')continue;
 if(saved.layout===undefined)saved.layout=1;
 if(!valid(saved,mode))continue;
 if(mode==='drift'&&saved.layout===1&&saved.strikes===undefined&&saved.left>0)saved.left=budget(puzzle(saved.level,saved.layout),mode);
 saved.strikes??=0;
 // An unfinished older puzzle must keep its exact geometry and time budget.
 if(saved.layout<currentLayout&&!saved.gone.length&&!saved.strikes&&saved.left>0&&!saved.freezeLeft&&(saved.charges??3)===3){
  saved.layout=currentLayout;saved.left=budget(puzzle(saved.level,currentLayout),mode);
 }
 data.games[mode]=saved;
}
let game,maze,buttons=[],ticks=0,last=0,shown,rows,streak=0,streakTime=0;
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
 const frozen=!!game.freezeLeft&&!lost()&&!won(),charges=game.charges??3;
 const urgent=seconds<=8&&!won()&&!frozen;
 $('counter').classList.toggle('urgent',urgent);
 $('timeBar').classList.toggle('urgent',urgent);
 $('counter').classList.toggle('frozen',frozen);
 $('timeBar').classList.toggle('frozen',frozen);
 $('timeBar').style.setProperty('transform','scaleX('+(game.left/budget(maze,data.mode))+')');
 const label=frozen?Math.ceil(game.freezeLeft/1000)+'s':String(charges);
 if($('charges').textContent!==label){
  $('charges').textContent=label;
  $('freeze').setAttribute('aria-pressed',String(frozen));
  $('freeze').setAttribute('aria-label',frozen?'Time frozen':'Freeze time for 10 seconds');
 }
 $('freeze').disabled=frozen||!charges||won()||lost();
}
function stats(){
 $('level').textContent=game.level;
 $('size').textContent=maze.n+'×'+rows;
 $('modeLabel').textContent=data.mode==='rush'?'Sprint':'Standard';
 $('difficulty').textContent=game.level>=85?'Super Hard':game.level>=40?'Hard':game.level>=10?'Tricky':'Easy';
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
 const lesson=game.layout===4&&{
  2:'Hold an arrow to preview its route safely.',
  10:'Enter the open end. The pipe vanishes at zero.',
  15:'A pipe wall blocks arrows until it vanishes.',
  18:'Clear three arrows to open the gold lock.',
  24:'One arrow can travel through two pipes.',
  28:'When a bend disappears, check the route again.',
  39:'Check what lies beyond the pipe outlet.',
  57:'Each clear counts towards both locks.'
 }[game.level];
 const start=lesson||(shown.locks?.some(Boolean)?'Clear arrows elsewhere to unlock gold regions.':
  shown.layers.some(Boolean)?'Clear a shaded patch to uncover its next layer.':
  shown.pipes.some(Boolean)?'Aim through an open pipe end to turn the corner.':'Tap an arrow with a clear path out.');
 $('note').textContent=text||(won()?'Clear skies!':lost()?'Restart to try again.':game.gone.length?'Clear the way for the other arrows.':start);
}
function stopTimer(){
 clearInterval(ticks);ticks=0;
}
function endAttempt(){
 stopTimer();save();stats();message();
 if(lost()){
  if(!game.left)globalThis.canopySound?.play('error');
  show(game.strikes===3?'strikes':'timeout');
 }
}
function tick(){
 if(!ticks)return;
 const now=performance.now(),before=Math.ceil(game.left/1000);
 const elapsed=Math.max(0,now-last),ice=game.freezeLeft||0;
 last=now;
 if(ice)game.freezeLeft=Math.max(0,ice-elapsed);
 game.left=Math.max(0,game.left-Math.max(0,elapsed-ice));
 if(!game.left)return endAttempt();
 clock();
 if(Math.ceil(game.left/1000)!==before||Math.ceil(ice/1000)!==Math.ceil((game.freezeLeft||0)/1000))save();
}
function pause(){
 cancelHold();
 if(!ticks)return;
 tick();stopTimer();save();
}
function startTimer(){
 if(!ticks&&!lost()&&!won()&&!modal.open&&!document.hidden){
  last=performance.now();ticks=setInterval(tick,100);
 }
}
function canPlay(){
 if(modal.open||document.hidden||won()||lost())return false;
 tick();return !lost();
}
$('freeze').onclick=()=>{
 if(!canPlay()||game.freezeLeft||game.charges===0)return;
 game.charges=(game.charges??3)-1;
 game.freezeLeft=10000;
 globalThis.canopySound?.play('pair');
 clock();save();
};

// Round only the bends, leaving the tips aligned exactly with the cells.
function curve(points,r=.17){
 let d='M'+points[0];
 for(let j=1;j<points.length-1;j++){
  const [ax,ay]=points[j-1],[bx,by]=points[j],[cx,cy]=points[j+1];
  if(ax===cx||ay===cy)continue;
  d+=' L'+[bx+(ax-bx)*r,by+(ay-by)*r]+' Q'+[bx,by]+' '+[bx+(cx-bx)*r,by+(cy-by)*r];
 }
 return d+' L'+points.at(-1);
}
function stream(path,i){
 const {end,dx,dy}=vector(path),line=curve(path.map(pt),.3);
 const angle=Math.atan2(dy,dx)*180/Math.PI;
 return '<g id="stream'+i+'" class="stream" color="'+palette[i%palette.length]+'">'+
  '<path class="line" d="'+line+'"/><path class="shine" d="'+line+'"/>'+
  '<g transform="translate('+pt(end)+') rotate('+angle+')"><path d="M37 0L-16 -27L-8 0L-16 27Z" fill="currentColor"/>'+
  '<path d="M26 0L-9 -19L-5 -7Z" stroke="none" fill="white" fill-opacity=".52"/></g></g>';
}
function pipeArt(pipe,i){
 const path=pipe.cells,d=curve(path.map(pt),.22),back=path.slice().reverse();
 const collar=points=>{
  const {end,dx,dy}=vector(points),angle=Math.atan2(dy,dx)*180/Math.PI;
  return '<g transform="translate('+pt(end)+') rotate('+angle+')">'+
   '<rect x="-8" y="-42" width="29" height="84" rx="9" fill="#387aaa" stroke="#93eaff" stroke-width="6"/>'+
   '<ellipse cx="23" rx="11" ry="38" fill="#08203c" stroke="#bbfaff" stroke-width="6"/></g>';
 };
 const bend=path.find((c,j)=>j>0&&j<path.length-1&&c-path[j-1]!==path[j+1]-c);
 return '<g id="tube'+i+'"><g fill="none" stroke-linejoin="round">'+
  '<path d="'+d+'" stroke="#77d9fc" stroke-width="73"/><path d="'+d+'" stroke="#2b658f" stroke-width="60"/>'+
  '<path d="'+d+'" stroke="#102b4c" stroke-width="33"/></g>'+
  collar(path)+collar(back)+'<g transform="translate('+pt(bend)+')">'+
  '<circle r="46" fill="#aff7ff" stroke="#70cbf4" stroke-width="6"/>'+
  '<text id="count'+i+'" text-anchor="middle" y="29" style="fill:#081c36;font:780 81px Outfit,sans-serif">'+shown.pipes[i]+'</text></g></g>';
}
function deckArt(l,k){
 const w=l.w*100-4,h=l.h*100-4;
 return '<g id="deck'+k+'" transform="translate('+(l.x*100+2)+' '+(l.y*100+2)+')">'+
  '<rect width="'+w+'" height="'+h+'" rx="31" fill="url(#shelf)" stroke="#a9a9fc" stroke-width="7"/>'+
  '<rect x="11" y="11" width="'+(w-22)+'" height="'+(h-22)+'" rx="24" fill="none" stroke="#c3c4ff" stroke-opacity=".33" stroke-width="5"/></g>';
}
function lockArt(l,k){
 const w=l.w*100,h=l.h*100;
 // Reserve both digits until the lock opens so the badge never jumps at ten.
 const width=l.need>9?304:232,scale=Math.min(1,(w-22)/width,(h-22)/154);
 return '<g id="lock'+k+'" transform="translate('+l.x*100+' '+l.y*100+')">'+
  '<rect x="5" y="5" width="'+(w-10)+'" height="'+(h-10)+'" rx="32" fill="url(#lockShade)" stroke="url(#gold)" stroke-width="7"/>'+
  '<g transform="translate('+w/2+' '+h/2+') scale('+scale+')">'+
  '<rect x="'+(-width/2)+'" y="-75" width="'+width+'" height="150" rx="75" fill="#0c1d39" stroke="#ffcd78" stroke-width="6"/>'+
  '<g transform="translate('+(70-width/2)+' 0)">'+
  '<path class="shackle" d="M-25 -5V-22a25 25 0 0 1 50 0V-5" fill="none" stroke="#ffe4a2" stroke-width="15"/>'+
  '<rect x="-42" y="-12" width="84" height="62" rx="13" fill="url(#gold)"/>'+
  '<path d="M0 12V27" stroke="#0c1d39" stroke-width="11" stroke-linecap="round"/><circle cy="14" r="10" fill="#0c1d39"/></g>'+
  '<text id="lockCount'+k+'" x="54" y="43" text-anchor="middle" style="fill:#ffe6a6;font:760 120px Outfit,sans-serif;font-variant-numeric:tabular-nums">'+shown.locks[k]+'</text></g></g>';
}
function pop(el){
 if(!reduced.matches)el.animate?.([{opacity:0},{opacity:1}],{duration:280,easing:'ease-out'});
}
function syncBoard(move){
 const before=shown;
 shown=visible(maze,game.gone);
 let lifted=false,unlocked=false;
 for(const [k,up] of shown.layers.entries()){
  const deck=$('deck'+k);
  if(!up&&before?.layers[k]){
   lifted=true;
   burst(deck,75);
  }
  deck.setAttribute('display',up?'inline':'none');
 }
 for(const [k,left] of shown.pipes.entries()){
  const pipe=$('tube'+k);
  if(before?.pipes[k]&&!left)burst(pipe,32);
  pipe.setAttribute('display',left?'inline':'none');
  if(left&&before?.pipes[k]!==left){
   $('count'+k).textContent=left;
   if(before)pop(pipe);
  }
 }
 for(const [k,region] of (maze.locks||[]).entries()){
  const cover=$('lock'+k),count=$('lockCount'+k),left=shown.locks[k];
  if(before?.locks[k]===left)continue;
  count.textContent=left;
  if(before&&left&&!reduced.matches)count.animate?.([{opacity:.55},{opacity:1}],{duration:160});
  if(before&&!left){unlocked=true;burst(cover,46);}
  cover.setAttribute('display',left?'inline':'none');
  for(const id of region.ids)buttons[id].disabled=!!left;
 }
 if(maze.locks?.length){
  const counts=shown.locks.filter(Boolean);
  $('keys').setAttribute('aria-label',counts.length?'Arrows. Gold lock countdown, '+counts.join(', ')+'.':'Arrows');
 }else if(!before)$('keys').setAttribute('aria-label','Arrows');
 for(const [i,show] of shown.arrows.entries()){
  const line=$('stream'+i);
  buttons[i].hidden=!show;
  if(i===move)continue;
  if(before&&before.arrows[i]===show)continue;
  line.setAttribute('display',show?'inline':'none');
  if(show&&game.misses?.includes(i))markWaiting(i);
  if(before&&show)pop(line);
 }
 return unlocked?'Region unlocked!':lifted?'Layer cleared! A new route is open.':'';
}
function markWaiting(id){
 $('stream'+id).classList.add('wrong');
 buttons[id].setAttribute('aria-description','Blocked. Leaves automatically when the route clears.');
}
function draw(){
 highlighted=null;shown=null;
 const ratio=maze.n/rows;
 $('tray').style.setProperty('--ratio',ratio);
 $('locator').style.setProperty('height',36/ratio+'px');
 $('paper').setAttribute('width',maze.n*100);
 $('paper').setAttribute('height',rows*100);
 viewport();
 $('paths').innerHTML=maze.paths.map(stream).join('');
 $('decks').innerHTML=(maze.layers||[]).map(deckArt).join('');
 shown=visible(maze,game.gone);
 $('pipes').innerHTML=(maze.pipes||[]).map(pipeArt).join('');
 $('locks').innerHTML=(maze.locks||[]).map(lockArt).join('');
 shown=null;
 $('cue').innerHTML='';
 $('effects').replaceChildren();
 $('keys').replaceChildren();
 buttons=maze.paths.map((path,i)=>{
  const {name,end}=vector(path);
  const el=document.createElement('button');
  el.setAttribute('aria-label','Arrow pointing '+name+', row '+(Math.floor(end/maze.n)+1)+', column '+(end%maze.n+1));
  el.onclick=e=>{if(e.detail===0)play(i);};
  el.onfocus=()=>{reveal(end);$('stream'+i).classList.add('focus');};
  el.onblur=()=>$('stream'+i).classList.remove('focus');
  $('keys').append(el);
  return el;
 });
 syncBoard();stats();message();
}
function burst(el,distance){
 if(reduced.matches||!el.animate)return;
 const copy=el.cloneNode(true);
 copy.removeAttribute('id');
 copy.querySelector('text')?.removeAttribute('id');
 $('effects').append(copy);
 const fade=copy.animate([{opacity:1},{opacity:0,transform:'translateY(-'+distance+'px)'}],
  {duration:280,easing:'ease-out',composite:'add'});
 fade.onfinish=()=>copy.remove();
}
function travel(id,move,extra=0){
 const path=maze.paths[id],points=[pt(path.at(-1)),...move.cells.map(pt)];
 const lane=[...path,...move.cells],{dx,dy}=vector(lane);
 const [x0,y0]=points.at(-1);
 const ahead=move.obstacle?48:Math.max(4,maze.n*.45)*100+extra;
 points.push([x0+dx*ahead,y0+dy*ahead]);
 return points;
}
function cue(id,move,preview=false){
 const tip=pt(maze.paths[id].at(-1)),obstacle=move.obstacle;
 const line=travel(id,move);
 $('cue').innerHTML='<path d="'+curve(line,.3)+'" fill="none" stroke="white" stroke-width="7"'+(preview?'':' stroke-dasharray="11 13"')+'/>'+
  (obstacle?'<g transform="translate('+pt(obstacle.cell)+')"><circle r="33" fill="#821636" stroke="#fff" stroke-width="5"/><path d="M-12 -12 12 12M-12 12 12 -12" stroke="white" stroke-width="8" stroke-linecap="round"/></g>':
   '<circle cx="'+tip[0]+'" cy="'+tip[1]+'" r="44" stroke="white" stroke-width="6" fill="none"/>');
}
function moveArrow(id,move,delay=0){
 const group=$('stream'+id),obstacle=move.obstacle;
 group.finishMotion?.();
 if(reduced.matches||!group.firstElementChild?.getTotalLength){
  if(!obstacle)group.setAttribute('display','none');
  return;
 }
 const path=maze.paths[id];
 const [body,shine,head]=group.children,origin=head.getAttribute('transform');
 const original=body.getAttribute('d'),length=body.getTotalLength(),line=travel(id,move,length);
 const full=original+curve(line).slice(('M'+line[0]).length);
 body.setAttribute('d',full);
 const total=body.getTotalLength(),distance=Math.max(1,total-length);
 const colour=palette[id%palette.length],combo=streak>=3;
 for(const item of [body,shine]){
  item.setAttribute('d',full);
  item.setAttribute('stroke-dasharray',length+' '+(total+100));
 }
 group.style.color=obstacle?'#ff4667':colour;
 const start=performance.now()+delay,duration=obstacle?330:Math.min(700,160+distance*.15);
 function restore(){
  group.finishMotion=null;
  for(const item of [body,shine]){
   item.setAttribute('d',original);
   item.removeAttribute('stroke-dasharray');
   item.removeAttribute('stroke-dashoffset');
  }
  group.style.color='';
  head.setAttribute('transform',origin);
  if(!obstacle)group.setAttribute('display','none');
 }
 group.finishMotion=restore;
 let lastSpark=0;
 function frame(now){
  if(!group.isConnected||group.finishMotion!==restore)return;
  if(now<start){requestAnimationFrame(frame);return;}
  const t=Math.max(0,Math.min(1,(now-start)/duration));
  const shift=distance*(obstacle?Math.sin(t*Math.PI):.55*t+.45*t*t);
  for(const item of [body,shine])item.setAttribute('stroke-dashoffset',-shift);
  if(body.getPointAtLength){
   const p=body.getPointAtLength(length+shift),a=body.getPointAtLength(length+shift-2);
   head.setAttribute('transform','translate('+[p.x,p.y]+') rotate('+Math.atan2(p.y-a.y,p.x-a.x)*180/Math.PI+')');
   if(!obstacle&&now-lastSpark>28){
    lastSpark=now;
    const tail=body.getPointAtLength(shift);
    spark(tail.x,tail.y,combo?palette[Math.floor(t*palette.length)%palette.length]:colour);
   }
  }else head.setAttribute('transform','translate('+[shift,0]+') '+origin);
  if(t<1)requestAnimationFrame(frame);else restore();
 }
 requestAnimationFrame(frame);
}
function spark(x,y,colour){
 if(!document.createElementNS)return;
 const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
 if(!dot.animate)return;
 dot.setAttribute('cx',x);dot.setAttribute('cy',y);dot.setAttribute('r',11);
 dot.setAttribute('fill',colour);$('effects').append(dot);
 const offset=()=>Math.round(Math.random()*78-39);
 const animation=dot.animate([{opacity:.95},{opacity:0,transform:'translate('+offset()+'px,'+offset()+'px)'}],{duration:270});
 animation.onfinish=()=>dot.remove();
}
function play(id){
 if(!shown.arrows[id]||buttons[id].disabled||!canPlay())return;
 highlighted=null;
 const move=route(maze,game.gone,id);
 if(move.obstacle){
  cue(id,move);
  if(game.misses?.includes(id)){
   message('Still blocked. This arrow will leave automatically.',true);
   return;
  }
  globalThis.canopySound?.play('error');
  streak=0;game.strikes++;
  (game.misses??=[]).push(id);
  markWaiting(id);
  moveArrow(id,move);
  if(lost())return endAttempt();
  const cause=move.obstacle.lock!=null?' by a lock':move.obstacle.layer!=null?' by a layer':
   move.obstacle.pipe!=null?' by a pipe wall':'';
  save();stats();message('Blocked'+cause+'. It’ll leave when the path clears.',true);
  return;
 }
 const next=release(maze,game.gone,id);
 if(!next)return;
 const now=performance.now();
 streak=now-streakTime<1300?streak+1:1;streakTime=now;
 const followers=waitingExits(maze,next,game.misses);
 const exits=[{id,move,gone:next},...followers];
 const focus=exits.some(exit=>document.activeElement===buttons[exit.id]);
 $('cue').innerHTML='';
 let notice='';
 // Commit the entire tap together. Only the animation is staggered.
 for(const [index,exit] of exits.entries()){
  game.gone=exit.gone;
  if(index)(game.auto??=[]).push(exit.id);
  notice=syncBoard(exit.id)||notice;
  $('stream'+exit.id).classList.remove('wrong');
  moveArrow(exit.id,exit.move,index*110);
 }
 const sound=won()?'win':(followers.length||notice||move.through.length>1)?'bonus':move.through.length?'pair':'move';
 globalThis.canopySound?.play(sound,Math.min(4,streak-1));
 if(won()){resetZoom();endAttempt();}
 else{
  save();stats();
  const stillLocked=shown.locks.some(Boolean);
  const followUp=game.layout===4&&game.level===18&&stillLocked?
   (shown.locks[0]===1?'One more clear opens the lock.':'Two more clears open the lock.'):'';
  const automatic=followers.length===1?'One waiting arrow flew out!':followers.length?'Both waiting arrows flew out!':'';
  message(notice||automatic||followUp||(move.through.length>2?move.through.length+' linked pipes!':move.through.length===2?'Double bend!':
   streak>=3?streak+' in a row!':move.through.length?'Through the pipe!':''));
 }
 if(focus)(won()?$('next'):buttons.find(el=>!el.hidden&&!el.disabled)).focus({preventScroll:true});
}

// Viewport coordinates are cells. The camera scales both dimensions by
// the same factor so that long boards still have square touch targets.
const touches=new Map();
let camera,gesture,moved=false,highlighted=null,hold,previewing=false;
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
const height=span=>span*rows/maze.n;
function viewport(){
 const {x,y,span}=camera;
 $('maze').setAttribute('viewBox',[x,y,span,height(span)].map(c=>c*100).join(' '));
 if(span<maze.n){
  $('region').setAttribute('x',100*x/maze.n);
  $('region').setAttribute('y',100*y/rows);
  $('region').setAttribute('width',100*span/maze.n);
  $('region').setAttribute('height',100*span/maze.n);
 }
}
function position(x,y,span){
 const limit=maze.n-span,zoomed=limit>0;
 const changed=!camera||zoomed!==board.classList.contains('zoomed');
 camera={x:clamp(x,0,limit),y:clamp(y,0,rows-height(span)),span};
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
 cancelHold();touches.clear();gesture=null;moved=false;
 position(0,0,maze.n);
}
function reveal(cell){
 const {span}=camera;
 if(span<maze.n)position((cell%maze.n)+.5-span/2,Math.floor(cell/maze.n)+.5-height(span)/2,span);
}
$('zoom').onclick=()=>{
 if(camera.span<maze.n){resetZoom();return;}
 const span=Math.min(9,maze.n*.6);
 position((maze.n-span)/2,(rows-height(span))/2,span);
 if(highlighted!==null)reveal(highlighted);
};
function point(e){
 const r=board.getBoundingClientRect();
 return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height,width:r.width};
}
function at(p){
 if(p.x<0||p.y<0||p.x>=1||p.y>=1)return {};
 const col=Math.floor(camera.x+p.x*camera.span),row=Math.floor(camera.y+p.y*height(camera.span));
 const lock=maze.locks?.findIndex((l,k)=>shown.locks[k]&&col>=l.x&&col<l.x+l.w&&row>=l.y&&row<l.y+l.h);
 if(lock>=0)return {lock};
 return {id:maze.paths.findIndex((path,i)=>shown.arrows[i]&&path.includes(row*maze.n+col))};
}
function explainLock(k){
 const left=shown.locks[k];
 highlighted=null;$('cue').innerHTML='';
 message('Clear '+left+' more arrow'+(left===1?'':'s')+' elsewhere to unlock.');
}
function fingers(){
 const [a,b]=touches.values();
 return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,width:a.width,d:Math.max(.01,Math.hypot(a.x-b.x,(a.y-b.y)*rows/maze.n))}:a;
}
function cancelHold(){
 clearTimeout(hold);
 if(previewing){$('cue').innerHTML='';previewing=false;}
}
board.addEventListener('contextmenu',e=>e.preventDefault());
board.addEventListener('pointerdown',e=>{
 if(e.button!==0||touches.size>=2||modal.open)return;
 cancelHold();
 board.setPointerCapture(e.pointerId);
 touches.set(e.pointerId,point(e));
 moved=touches.size>1;
 gesture={start:fingers(),camera};
 if(moved)return;
 const {id,lock}=at(gesture.start);
 if(lock!=null||id>=0)hold=setTimeout(()=>{
  if(!canPlay())return;
  moved=true;previewing=true;
  if(lock!=null&&shown.locks[lock])explainLock(lock);
  else if(shown.arrows[id])cue(id,route(maze,game.gone,id),true);
 },320);
});
board.addEventListener('pointermove',e=>{
 if(!touches.has(e.pointerId))return;
 touches.set(e.pointerId,point(e));
 const p=fingers(),{start,camera:from}=gesture;
 if((!moved||previewing)&&Math.hypot(p.x-start.x,(p.y-start.y)*rows/maze.n)*p.width<8)return;
 cancelHold();moved=true;
 const span=p.d?clamp(from.span*start.d/p.d,Math.min(5,maze.n/2),maze.n):from.span;
 position(from.x+start.x*from.span-p.x*span,from.y+start.y*height(from.span)-p.y*height(span),span);
});
function endTouch(e){
 if(!touches.delete(e.pointerId))return;
 cancelHold();
 if(e.type==='pointercancel')moved=true;
 gesture=touches.size?{start:fingers(),camera}:null;
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])board.addEventListener(name,endTouch);
board.onclick=e=>{
 if(!e.detail||moved||touches.size)return;
 const {id,lock}=at(point(e));
 if(lock!=null){if(canPlay())explainLock(lock);}
 else if(id>=0)play(id);
};
function load(mode,level){
 pause();
 if(modal.open)return;
 data.mode=mode;
 const previous=data.games[mode];
 const current=level||previous?.level||1;
 const layout=previous?.level===current?previous.layout:currentLayout;
 maze=puzzle(current,layout);rows=maze.h||maze.n;
 game=data.games[mode]=level||!previous?{level:current,layout,gone:[],left:budget(maze,mode),strikes:0}:previous;
 // A pre-update save may already have cleared a red arrow's last blocker.
 if(game.gone.length&&!lost()&&!won()){
  for(const exit of waitingExits(maze,game.gone,game.misses)){
   game.gone=exit.gone;
   (game.auto??=[]).push(exit.id);
  }
 }
 streak=0;resetZoom();
 for(const id of ['drift','rush'])$(id).setAttribute('aria-pressed',String(mode===id));
 save();draw();
 if(lost())show(game.strikes===3?'strikes':'timeout');
 else startTimer();
}
function show(kind){
 const help=kind==='help',failed=lost(),settings=kind==='pause';
 $('heading').textContent=help?'How to play':settings?'Paused':kind==='strikes'?'Three strikes':kind==='timeout'?'Time’s up':'Restart level '+game.level+'?';
 $('detail').hidden=help||settings;
 $('detail').textContent=failed?'Try level '+game.level+' again with a full clock and no strikes.':'This resets the maze, time and strikes.';
 if(settings)$('otherMode').textContent=data.mode==='rush'?'Switch to Standard':'Switch to Sprint';
 $('rules').hidden=!help;
 $('settings').hidden=!settings;
 $('accept').textContent=help?'Got it':settings?'Resume':'Restart level';
 $('cancel').hidden=help||settings;
 $('cancel').textContent=failed?'Back to Canopy':'Keep playing';
 $('accept').onclick=()=>{modal.close();if(help||settings)startTimer();else load(data.mode,game.level);};
 $('cancel').onclick=()=>{if(failed)location.assign('./');else{modal.close();startTimer();}};
 if(!modal.open)modal.showModal();
}
modal.oncancel=e=>{if(lost())e.preventDefault();};
modal.onclose=startTimer;
for(const mode of ['drift','rush'])$(mode).onclick=()=>{
 if(mode===data.mode||lost())return;
 if(modal.open)modal.close();
 load(mode);
};
$('next').onclick=()=>{if(won())load(data.mode,game.level+1);};
$('help').onclick=()=>{pause();if(!modal.open)show('help');};
$('pause').onclick=()=>{pause();if(!modal.open)show('pause');};
$('restart').onclick=()=>{pause();if(!lost())show('restart');};
$('retry').onclick=$('restart').onclick;
$('otherMode').onclick=()=>$(data.mode==='rush'?'drift':'rush').onclick();
$('hint').onclick=()=>{
 if(!canPlay())return;
 const id=hint(maze,game.gone);
 cue(id,route(maze,game.gone,id));
 const {name,end}=vector(maze.paths[id]);
 highlighted=end;
 reveal(end);
 message('Try '+name+' from row '+(Math.floor(end/maze.n)+1)+', column '+(end%maze.n+1)+'.');
};
$('undo').onclick=()=>{
 if(!game.gone.length||!canPlay())return;
 let last=game.gone.length-1;
 while(last>0&&game.auto?.includes(game.gone[last]))last--;
 game.gone=game.gone.slice(0,last);
 if(game.auto)game.auto=game.auto.filter(id=>game.gone.includes(id));
 streak=0;save();draw();
 globalThis.canopySound?.play('undo');
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else startTimer();});
window.addEventListener('pagehide',pause);
window.addEventListener('pageshow',startTimer);
load(data.mode);
