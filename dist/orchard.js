import {createBoard, stable, validBoard, hint, play, reshuffle} from './orchard-engine.js';
import {fruitArt} from './orchard-fruit.js';

const $=id=>document.getElementById(id);
const board=$('board'), modal=$('modal'), cells=[];
const fruitNames=['apple','orange','lemon','pear','blueberries','grapes'];
const powers=['','row','column','burst','wild'];
const storage='canopy.orchard.v1';
const modes=['harvest','relaxed'];
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const row=i=>Math.floor(i/7),col=i=>i%7;
const adjacent=(a,b)=>a>=0&&b>=0&&a<49&&b<49&&Math.abs(row(a)-row(b))+Math.abs(col(a)-col(b))===1;
const count=n=>Number.isSafeInteger(n)&&n>=0;
const icon=id=>'<svg aria-hidden="true" viewBox="0 0 100 100"><use href="#fruit'+id+'"/></svg>';
$('symbols').innerHTML=fruitArt.map((svg,i)=>svg.replaceAll('orchUid','f'+i).replace('<svg ','<symbol id="fruit'+i+'" ').replace('</svg>','</symbol>')).join('');

function order(level){
 // Vary the fruit and soften every fifth round between the harder orders.
 // Rotate four patterns to cover all 20 ways to choose three fruits.
 const n=level-3;
 const offset=level<3?0:Math.floor(n/4);
 const pattern=level===1?[0,1]:level===2?[2,3]:[[4,5,0],[1,2,4],[2,3,0],[1,3,5]][n%4];
 return pattern.map((fruit,i)=>({
  fruit:(fruit+offset)%6,
  amount:level<=2?6+2*level:level%5===0?9:Math.min(14,8+Math.floor(level/2))-(i===2?2:0)
 }));
}
function fresh(level){
 return {board:createBoard(),level,score:0,turns:0,left:level<3?20:22,counts:Array(6).fill(0),sun:0,shuffled:false};
}
function valid(g){
 return g&&stable(g.board)&&[g.level,g.score,g.turns,g.left,g.sun].every(count)&&g.level>0&&g.sun<3
  &&Array.isArray(g.counts)&&g.counts.length===6&&g.counts.every(count)&&typeof g.shuffled==='boolean';
}
let raw;
try{raw=JSON.parse(localStorage.getItem(storage));}catch{}
const data={mode:raw?.mode==='relaxed'?'relaxed':'harvest',sound:raw?.sound===true,games:{},best:{}};
for(const id of modes){
 const saved=raw?.games?.[id];
 if(valid(saved)){
  // An older board might have allowed only a power swap with no match.
  if(!validBoard(saved.board))saved.board=reshuffle(saved.board);
  data.games[id]=saved;
 }
 data.best[id]=count(raw?.best?.[id])?raw.best[id]:0;
}
let game,goals,selected=-1,gesture=null,busy=false,stored=true,clue=[],noteTimer,audio;
const relaxed=()=>data.mode==='relaxed';
const won=()=>goals.every(({fruit,amount})=>game.counts[fruit]>=amount);
const ended=()=>won()||(!relaxed()&&game.left===0);
function save(){
 try{localStorage.setItem(storage,JSON.stringify(data));stored=true;}
 catch{stored=false;}
}
function message(text,until=0){
 clearTimeout(noteTimer);
 $('note').textContent=!stored?'Storage unavailable · progress may be lost':text||
  (selected>=0?'Tap a neighbouring fruit to swap.':game.turns===0?'Swap neighbours to match 3 or more.':
   relaxed()?'Fill the order at your own pace.':'Three cascades earn two extra moves.');
 if(until)noteTimer=setTimeout(()=>message(),until);
}
function startAudio(){
 if(!data.sound)return;
 try{
  if(!audio)audio=new (window.AudioContext||window.webkitAudioContext)();
  if(audio.state==='suspended')audio.resume().catch(()=>{});
 }catch{}
}
function chime(notes,length=.15){
 if(!audio||!data.sound)return;
 try{
  notes.forEach((note,i)=>{
   const wave=audio.createOscillator(),gain=audio.createGain(),start=audio.currentTime+i*.065;
   wave.type='sine';wave.frequency.value=note;
   gain.gain.setValueAtTime(.0001,start);
   gain.gain.exponentialRampToValueAtTime(.064,start+.009);
   gain.gain.exponentialRampToValueAtTime(.0001,start+length);
   wave.connect(gain);gain.connect(audio.destination);
   wave.start(start);wave.stop(start+length+.02);
  });
 }catch{}
}
function stats(){
 $('level').textContent=game.level;
 $('score').textContent=game.score.toLocaleString('en-GB');
 $('movesLabel').textContent=relaxed()?'Moves':'Moves left';
 $('moves').textContent=relaxed()?game.turns:game.left;
 $('moves').classList.toggle('urgent',!relaxed()&&game.left<=4);
 $('goals').innerHTML=goals.map(({fruit,amount})=>{
  const remaining=Math.max(0,amount-game.counts[fruit]);
  return '<span class="goal'+(remaining?'':' done')+'" aria-label="'+fruitNames[fruit]+', '+remaining+' left">'+icon(fruit)+(remaining||'✓')+'</span>';
 }).join('');
 const sunlight=$('sunlight');
 sunlight.innerHTML=[0,1,2].map(n=>'<svg viewBox="0 0 24 24" class="'+(n<game.sun?'lit':'')+'" aria-hidden="true"><use href="#sun"/></svg>').join('');
 sunlight.setAttribute('aria-label',game.sun+' of 3 sunlight · '+(relaxed()?'100 bonus points':'2 extra moves'));
 for(const id of modes)$(id).setAttribute('aria-pressed',String(data.mode===id));
 $('sound').setAttribute('aria-pressed',String(data.sound));
}
function lock(on){
 busy=on;
 for(const id of [...modes,'hint','restart','help'])$(id).disabled=on;
 $('shuffle').disabled=on||game.shuffled;
 $('shuffle').title=game.shuffled?'Shuffle used this round':'One free shuffle per round';
 board.setAttribute('aria-busy',String(on));
}
function mark(index=-1,pair=[]){
 selected=index;clue=pair;
 cells.forEach((cell,i)=>{
  cell.classList.toggle('selected',i===selected);
  cell.classList.toggle('hint',clue.includes(i));
  cell.setAttribute('aria-pressed',String(i===selected));
 });
}
function paint(tiles){
 cells.forEach((cell,i)=>{
  const value=tiles[i];
  if(cell.valueId===value)return;
  cell.valueId=value;
  const power=Math.floor(value/6);
  const piece=cell.firstElementChild;
  piece.className=power?'piece special p'+power:'piece';
  piece.innerHTML=icon(value%6);
  cell.setAttribute('aria-label','Row '+(row(i)+1)+', column '+(col(i)+1)+', '+fruitNames[value%6]+(power?', '+powers[power]+' power':''));
 });
}
function load(mode,level){
 data.mode=mode;
 if(level||!data.games[mode])data.games[mode]=fresh(level||1);
 game=data.games[mode];
 goals=order(game.level);
 gesture=null;mark();save();stats();paint(game.board);lock(false);message();
 if(ended())finish();
}

// Animate only the fruit inside each stationary grid square. Input, focus
// and layout stay fixed for the entire swap and its automatic cascades.
async function motion(el,frames,duration,easing='ease-out'){
 if(reduce.matches||document.hidden||!el.animate)return;
 let animation;
 try{
  animation=el.animate(frames,{duration,easing});
  await animation.finished;
 }catch{}finally{
  // Release the transform before the next gesture, even if interrupted.
  animation?.cancel?.();
 }
}
function swapMotion(a,b,invalid){
 return Promise.all([[a,b],[b,a]].map(([i,j])=>{
  const dx=(col(j)-col(i))*116.28,dy=(row(j)-row(i))*116.28;
  const moved={transform:'translate('+dx+'%,'+dy+'%) scale(1.05)'};
  const rest={transform:'translate(0,0)'};
  const frames=invalid?[rest,{...moved,offset:.4},{...moved,offset:.55},rest]:[rest,moved];
  return motion(cells[i].firstElementChild,frames,invalid?310:128,'ease-in-out');
 }));
}
function burst(wave,n){
 if(reduce.matches||document.hidden||!$('flare').animate)return;
 const middle=wave.cleared[Math.floor(wave.cleared.length/2)];
 const popup=document.createElement('b');
 popup.textContent='+'+wave.score;
 popup.style.left=(15+col(middle)*11.5)+'%';
 popup.style.top=(10+row(middle)*13)+'%';
 $('flare').append(popup);
 motion(popup,[{opacity:0,transform:'translate(-50%,0) scale(.5)'},{offset:.2,opacity:1,transform:'translate(-50%,-40%) scale(1.12)'},{opacity:0,transform:'translate(-50%,-150%)'}],550).then(()=>popup.remove());
 for(const i of wave.cleared.slice(0,14)){
  for(let k=0;k<3;k++){
   const spark=document.createElement('i');
   spark.style.left=(8+col(i)*13.6)+'%';spark.style.top=(8+row(i)*13.6)+'%';
   $('flare').append(spark);
   const phi=(i+n+k*2.094),dist=19+(i%5)*4;
   motion(spark,[{transform:'scale(1.15)'},{opacity:0,transform:'translate('+Math.sin(phi)*dist+'px,'+Math.cos(phi)*dist+'px) scale(.15)'}],335).then(()=>spark.remove());
  }
 }
}
async function waveMotion(wave,n){
 paint(wave.before);
 const duration=n>2?88:132;
 burst(wave,n);
 chime([392,494,587,784,988].slice(Math.min(n,4),Math.min(n,4)+1));
 await Promise.all(wave.cleared.map(i=>motion(cells[i].firstElementChild,[
  {transform:'scale(1)'},{transform:'scale(1.17)',offset:.32},{transform:'scale(.25)',opacity:0}
 ],duration)));
 paint(wave.after);
 await Promise.all(cells.map((cell,i)=>{
  const source=wave.sources[i],drop=row(source)-row(i),made=wave.created.includes(source);
  if(!drop&&!made)return;
  return motion(cell.firstElementChild,[
   {transform:'translateY('+drop*116.28+'%) scale('+(made ? .65 : 1)+')',opacity:source<0?0:1},
   {offset:.8,transform:'translateY(5%) scale('+(made?1.13:1)+')',opacity:1},
   {transform:'none'}
  ],(n>2?105:158)+Math.min(120,-drop*21),'cubic-bezier(.35,.07,.63,1)');
 }));
}
async function swap(a,b){
 if(busy||ended()||!adjacent(a,b))return;
 mark();lock(true);message(' ');
 const outcome=play(game.board,a,b);
 if(!outcome){
  chime([185,150],.11);
  try{await swapMotion(a,b,true);}
  finally{lock(false);message('No match. No move used.',2400);}
  return;
 }
 const {waves,counts,score,board:finalBoard}=outcome;
 // Save the final, playable board before starting the first animation.
 game.board=finalBoard;game.turns++;
 if(!relaxed())game.left--;
 game.score+=score;
 counts.forEach((n,i)=>game.counts[i]+=n);
 const bonus=waves.length>1&&game.sun===2;
 if(waves.length>1)game.sun=(game.sun+1)%3;
 if(bonus){if(relaxed())game.score+=100;else game.left+=2;}
 data.best[data.mode]=Math.max(data.best[data.mode],game.score);
 save();
 try{
  await swapMotion(a,b,false);
  for(const [i,wave] of waves.entries()){
   if(i)message('Cascade ×'+Math.min(i+1,5)+' · +'+wave.score);
   await waveMotion(wave,i);
  }
 }finally{
  paint(game.board);stats();lock(false);
  if(ended())finish();
  else if(bonus){chime([523,659,784,1047],.3);message(relaxed()?'Sun bonus! +100 points':'Sun bonus! +2 moves',3000);}
  else if(outcome.reshuffled)message('Fresh fruit · no swaps were left',2600);
  else if(waves.length>1)message('Cascade! +'+score+' points · +1 sun',2400);
  else if(waves[0].created.length)message('Special fruit! Match it to use its power.',2900);
  else message('+'+score+' points',1300);
 }
}
function tap(i){
 if(busy||modal.open)return;
 if(ended()){finish();return;}
 if(selected===i){mark();message();return;}
 if(adjacent(selected,i)&&selected>=0){swap(selected,i);return;}
 mark(i);chime([355],.065);message();
}
function cellAt(e){
 const r=board.getBoundingClientRect();
 const x=Math.floor(7*(e.clientX-r.left)/r.width),y=Math.floor(7*(e.clientY-r.top)/r.height);
 return x>=0&&x<7&&y>=0&&y<7?x+y*7:-1;
}
board.addEventListener('pointerdown',e=>{
 if(busy||gesture||e.button!==0||modal.open)return;
 const cell=cellAt(e);
 if(cell<0)return;
 e.preventDefault();startAudio();
 board.setPointerCapture(e.pointerId);
 gesture={pointer:e.pointerId,x:e.clientX,y:e.clientY,cell};
});
function swipe(e){
 if(!gesture||gesture.pointer!==e.pointerId)return;
 const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
 if(Math.max(Math.abs(dx),Math.abs(dy))<board.getBoundingClientRect().width*.045)return;
 const a=gesture.cell;
 const b=a+(Math.abs(dx)>Math.abs(dy)?Math.sign(dx):Math.sign(dy)*7);
 gesture=null;
 if(adjacent(a,b))swap(a,b);
 else{mark();message('Swipe towards a neighbouring fruit.',2000);}
}
board.addEventListener('pointermove',swipe);
board.addEventListener('pointerup',e=>{
 if(gesture?.pointer!==e.pointerId)return;
 swipe(e);
 if(gesture){const i=gesture.cell;gesture=null;tap(i);}
});
for(const event of ['pointercancel','lostpointercapture'])board.addEventListener(event,e=>{if(gesture?.pointer===e.pointerId)gesture=null;});
for(let i=0;i<49;i++){
 const cell=document.createElement('button');
 cell.className='cell';cell.tabIndex=i? -1:0;
 cell.append(document.createElement('span'));
 cell.onclick=e=>{if(e.detail===0){startAudio();tap(i);}};
 cells.push(cell);board.append(cell);
}
board.addEventListener('keydown',e=>{
 if(busy||gesture)return;
 const i=cells.indexOf(e.target);
 if(e.key==='Escape'){mark();message();return;}
 const step={ArrowUp:-7,ArrowDown:7,ArrowLeft:-1,ArrowRight:1}[e.key];
 if(!step||i<0)return;
 e.preventDefault();
 if(adjacent(i,i+step)){
  cells[i].tabIndex=-1;cells[i+step].tabIndex=0;cells[i+step].focus();
 }
});
function show(title,description,actions,win=false){
 $('sheet').className=win?'win':'';
 $('sheet').innerHTML=(win?'<svg id="badge" viewBox="0 0 24 24"><use href="#sun"/></svg>':'')+'<h2 id="heading">'+title+'</h2>'+description+
  actions.map(([text],i)=>'<button class="'+(i?'':'primary')+'" id="action'+i+'">'+text+'</button>').join('');
 actions.forEach(([,fn],i)=>$('action'+i).onclick=()=>{modal.close();fn?.();});
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
}
function finish(){
 const success=won(),name=relaxed()?'Relaxed':'Harvest';
 if(success)chime([523,659,784,1047],.36);
 message(success?'Order complete!':'Out of moves');
 show(success?'Harvest complete!':'Out of moves',
  '<p>'+name+' · Level '+game.level+'</p><p><strong>'+game.score.toLocaleString('en-GB')+' points</strong> in '+game.turns+' moves<br>Best round · '+data.best[data.mode].toLocaleString('en-GB')+'</p>',
  [[success?'Next level':'Try again',()=>load(data.mode,game.level+Number(success))],
   [success?'Replay level':'Play relaxed',()=>load(success?data.mode:'relaxed',success?game.level:undefined)],
   ['Back to Canopy',()=>location.assign('./')]],success);
}
modal.oncancel=e=>{if(ended())e.preventDefault();};
$('help').onclick=()=>{
 if(gesture||busy)return;
 show('How to play','<p>Swipe or tap two neighbours to line up three or more of the same fruit across or down. Without a match, even special fruits swap back for free. Collect the quantities shown above the board.</p>'+
  '<div class="rules"><b>↔</b><span>Four in a line clears a row or column when matched again.</span><b>✹</b><span>A T or L creates a burst that clears the surrounding squares.</span><b>★</b><span>Five in a line creates a wild fruit. Make a match by swapping it to collect every fruit of the other kind.</span></div>'+
  '<p>Make a match by swapping two special fruits to activate both. Each move with a cascade earns a sun. Three suns give you two extra moves in Harvest or 100 points in Relaxed.</p>'+
  '<p>Relaxed has unlimited moves. Both modes save separately. You get one free shuffle per level.</p>',[['Got it']]);
};
$('hint').onclick=()=>{
 if(gesture||busy)return;
 mark(-1,hint(game.board)||[]);
 message('Swap the two highlighted fruits.');
};
$('shuffle').onclick=async()=>{
 if(gesture||busy||game.shuffled)return;
 mark();lock(true);game.board=reshuffle(game.board);game.shuffled=true;save();
 try{
  await Promise.all(cells.map(cell=>motion(cell.firstElementChild,[{transform:'scale(1)'},{transform:'scale(.05) rotate(-35deg)'}],138)));
  paint(game.board);
  await Promise.all(cells.map(cell=>motion(cell.firstElementChild,[{transform:'scale(.05) rotate(25deg)'},{transform:'none'}],175)));
 }finally{paint(game.board);lock(false);message('Shuffled · Your progress is safe.',2200);}
};
$('restart').onclick=()=>{
 if(gesture||busy)return;
 show('Restart level '+game.level+'?','<p>Start this order with a new board. Your current score and collected fruit will reset.</p>',
  [['Restart level',()=>load(data.mode,game.level)],['Keep playing']]);
};
$('sound').onclick=()=>{data.sound=!data.sound;startAudio();chime([523,659,784]);stats();save();};
for(const mode of modes)$(mode).onclick=()=>{if(!gesture&&!busy&&data.mode!==mode)load(mode);};
document.addEventListener('visibilitychange',()=>{if(document.hidden)gesture=null;});
load(data.mode);
