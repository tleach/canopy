import {start,valid,peak,slide,useLift,canSlide,ended} from './summit-engine.js';

const $=id=>document.getElementById(id);
const board=$('board'), modal=$('modal'), cells=[];
const key='canopy.summit.v1';
const camps=[16,32,64,128,256,512,1024,2048];
const campNames=['Pine Ridge','Blue Lake','Tree Line','Sun Pass','Icefield','High Ridge','Crown Camp','Summit'];
const colours=['#e1f4ff','#89dfed','#ffdf94','#ffb274','#ff8972','#c44358','#9d458b','#7251b8','#3a64bb','#007788','#ffca55'];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const fmt=n=>n.toLocaleString('en-GB');
let stored;
try{stored=JSON.parse(localStorage.getItem(key));}catch{}
const continuing=valid(stored?.game);
let game=continuing?stored.game:start();
let history=continuing && Array.isArray(stored.history)?stored.history.filter(valid).slice(-20):[];
let best=Number.isSafeInteger(stored?.best)?Math.max(stored.best,game.score):game.score;
let lifting=false,selected=-1,touch=null,sliding=false,queued=null,saved=true;

function save(){
  try{
    localStorage.setItem(key,JSON.stringify({game,history,best}));
    saved=true;
  }catch{saved=false;}
}

function info(text){
  let note='Swipe to join equal tiles. Reach 2048.';
  const high=peak(game);
  if(high>=16)note=game.lift?'Tap Lift to swap any two squares.':'Reach '+(high*2)+' to recharge your Lift.';
  if(high>=2048)note='Summit reached! Keep climbing.';
  if(!saved)note='Storage unavailable. Progress may be lost.';
  if(!canSlide(game))note='No slides left. Use Lift to swap two tiles.';
  if(lifting)note=selected<0?'Pick a square to lift.':'Pick another square to swap.';
  const next=text || note;
  if($('note').textContent!==next)$('note').textContent=next;
}

function controls(){
  $('undo').disabled=sliding || !history.length;
  $('restart').disabled=sliding;
  $('help').disabled=sliding;
  $('lift').disabled=sliding || !game.lift;
  $('lift').setAttribute('aria-pressed',String(lifting));
  $('lift').title=game.lift?'Swap two squares':'Reach a new camp to recharge';
  board.classList.toggle('lifting',lifting);
  board.setAttribute('aria-busy',String(sliding));
  for(const [i,cell] of cells.entries()){
    cell.classList.toggle('chosen',selected===i);
    cell.setAttribute('role',lifting?'button':'img');
    cell.tabIndex=lifting?0:-1;
    if(lifting)cell.setAttribute('aria-pressed',String(selected===i));
    else cell.removeAttribute('aria-pressed');
  }
}

function paint(text){
  const high=peak(game),reached=camps.filter(c=>high>=c).length;
  $('score').textContent=fmt(game.score);
  $('best').textContent=fmt(best);
  $('goal').textContent=reached<7?'Next camp':reached===7?'Summit':'Next peak';
  $('camp').textContent=camps[reached] || high*2;
  const trail=$('trail');
  trail.setAttribute('aria-label',reached+' of 8 camps reached. Highest tile '+high);
  trail.style.setProperty('--path',Math.max(0,reached-1)/7*100+'%');
  trail.innerHTML=camps.map((c,i)=>'<i class="'+(c<=high?'reached':i===reached?'next':'')+'"></i>').join('');
  for(const [i,cell] of cells.entries()){
    const n=game.board[i];
    cell.style.zIndex='';
    cell.replaceChildren();
    cell.setAttribute('aria-label','Row '+(Math.floor(i/4)+1)+', column '+(i%4+1)+', '+(n || 'empty'));
    if(!n)continue;
    const tile=document.createElement('span');
    tile.textContent=String(n);
    tile.className='num'+(n>=2048?' summit':n>=64?' high':'');
    tile.dataset.digits=Math.min(6,String(n).length);
    tile.style.setProperty('--tile',colours[Math.log2(n)-1] || '#ffcd70');
    cell.append(tile);
  }
  controls();
  info(text);
}

function show(title,description,actions){
  touch=null;
  queued=null;
  $('sheet').innerHTML='<h2 id="heading">'+title+'</h2>'+description+
    actions.map(([text],i)=>'<button class="'+(i?'':'primary')+'" id="action'+i+'">'+text+'</button>').join('');
  actions.forEach(([,fn],i)=>$('action'+i).onclick=()=>{modal.close();fn?.();});
  modal.showModal();
  modal.scrollTop=0;
}

function finish(){
  const actions=[];
  if(history.length)actions.push(['Undo last move',undo]);
  actions.push(['New climb',restart],['Back to Canopy',()=>location.assign('./')]);
  info('Climb complete');
  show('No moves left','<p>Highest tile <strong>'+peak(game)+'</strong><br>Score <strong>'+fmt(game.score)+'</strong></p>',actions);
}
modal.oncancel=e=>{if(ended(game))e.preventDefault();};

function animate(tile,frames,duration){
  if(!tile?.animate || reduced.matches || document.hidden)return;
  try{return tile.animate(frames,{duration,easing:'ease-out',fill:'forwards'}).finished?.catch(()=>{});}
  catch{}
}

async function commit(result){
  if(!result){globalThis.canopySound?.play('error');info('Try a different direction.');return;}
  const old=peak(game);
  history.push(game);
  if(history.length>20)history.shift();
  game=result.game;
  best=Math.max(best,game.score);
  save();
  lifting=false;
  selected=-1;
  sliding=true;
  controls();
  // Each number is inset by 4% on both sides. Translate between cell centres.
  const scale=100/.92;
  await Promise.all(result.travel.map(({from,to})=>{
    const dx=(to%4-from%4)*scale,dy=(Math.floor(to/4)-Math.floor(from/4))*scale;
    const cell=cells[from];
    cell.style.zIndex='2';
    return animate(cell.firstElementChild,[
      {transform:'none'},{transform:'translate('+dx+'%,'+dy+'%)'}
    ],result.spawn<0?175:102);
  }));
  sliding=false;
  const reached=peak(game)>old && peak(game)>=16;
  globalThis.canopySound?.play(old<2048&&peak(game)>=2048?'win':reached?'bonus':result.merged.length?'pair':'tick');
  const camp=campNames[camps.indexOf(peak(game))] || 'Peak';
  paint(reached && canSlide(game)?camp+' · '+peak(game)+' reached! Lift ready.':'');
  if(result.spawn>=0){
    animate(cells[result.spawn].firstElementChild,[{transform:'scale(.42)',opacity:.3},{transform:'none',opacity:1}],116);
  }
  for(const i of result.merged){
    animate(cells[i].firstElementChild,[{transform:'scale(.94)'},{transform:'scale(1.09)'},{transform:'none'}],145);
  }
  if(ended(game))finish();
  else if(old<2048 && peak(game)>=2048){
    show('Summit reached!','<p>You joined two 1024 tiles to reach 2048. Your score is <strong>'+fmt(game.score)+'</strong>.</p>',
      [['Keep climbing'],['Back to Canopy',()=>location.assign('./')]]);
  }
  const next=queued;
  queued=null;
  if(next)move(next);
}

function move(direction){
  if(modal.open || lifting)return;
  if(sliding){queued=direction;return;}
  if(!canSlide(game)){info();return;}
  commit(slide(game,direction));
}

function resetSelection(){
  lifting=false;
  selected=-1;
  touch=null;
}

function undo(){
  if(!history.length || sliding)return;
  resetSelection();
  game=history.pop();
  save();
  paint();
}

function restart(){
  resetSelection();
  game=start();
  history=[];
  save();
  paint();
}

function pick(i){
  if(!lifting || sliding || modal.open)return;
  if(i===selected || selected<0){
    selected=selected<0?i:-1;
    controls();info();
    return;
  }
  const swap=useLift(game,selected,i);
  if(!swap){info('Choose two different values.');return;}
  commit(swap);
}

for(let i=0;i<16;i++){
  const cell=document.createElement('div');
  cell.className='cell';
  cell.onclick=()=>pick(i);
  cell.onkeydown=e=>{
    if(lifting && (e.key===' ' || e.key==='Enter')){
      e.preventDefault();
      pick(i);
    }
  };
  cells.push(cell);
  board.append(cell);
}

const field=$('field');
field.addEventListener('pointerdown',e=>{
  if(e.button!==0 || touch || modal.open || lifting)return;
  e.preventDefault();
  field.setPointerCapture(e.pointerId);
  touch={id:e.pointerId,x:e.clientX,y:e.clientY};
});
field.addEventListener('pointerup',e=>{
  if(touch?.id!==e.pointerId)return;
  const dx=e.clientX-touch.x,dy=e.clientY-touch.y;
  touch=null;
  if(Math.max(Math.abs(dx),Math.abs(dy))<16)return;
  move(Math.abs(dx)>Math.abs(dy)?dx<0?'left':'right':dy<0?'up':'down');
});
for(const type of ['lostpointercapture','pointercancel']){
  field.addEventListener(type,e=>{if(touch?.id===e.pointerId)touch=null;});
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){touch=null;queued=null;}
});
document.addEventListener('keydown',e=>{
  if(modal.open || e.ctrlKey || e.metaKey || e.altKey || touch)return;
  if(e.key==='Escape' && lifting){resetSelection();controls();info();$('lift').focus();return;}
  if(lifting)return;
  const direction={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',a:'left',s:'down',d:'right'}[e.key];
  if(direction){e.preventDefault();move(direction);}
  if(e.key==='u')undo();
});

$('undo').onclick=undo;
$('lift').onclick=()=>{
  if(sliding || !game.lift)return;
  touch=null;
  lifting=!lifting;
  selected=-1;
  controls();info();
  if(lifting)cells[0].focus({preventScroll:true});
};
$('restart').onclick=()=>show('Start a new climb?','<p>This replaces your current board and keeps your best score.</p>',
  [['Keep playing'],['Start again',restart]]);
$('help').onclick=()=>show('How to play',
  '<p>Swipe across the board or use the arrow keys to slide all tiles. Equal numbers join once per move. Each merge adds the new tile’s value to your score.</p>'+
  '<p>After a slide, a 2 or 4 appears. Reach 2048 to summit, then keep climbing for a higher score.</p>'+
  '<p><strong>Lift</strong> swaps any two squares, even an empty one, without adding a tile. Tap Lift, then choose two squares. Tap Lift again to cancel.</p>'+
  '<p>Each new highest tile from 16 onward refills one Lift. Use it to escape a blocked board.</p>',
  [['Got it']]);

save();
paint();
if(ended(game))finish();
