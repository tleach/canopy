import {begin,replay,play,choose,square,uci,KING} from './crown-engine.js';

const $=id=>document.getElementById(id);
const board=$('board'),setup=$('setup'),lift=$('lift'),saveKey='canopy.crown.v1';
const names=['','Pawn','Knight','Bishop','Rook','Queen','King'];
const ranks=['Gentle','Club','Expert'];
const side=p=>p>0?'White':'Black';
const glyph=p=>'<svg aria-hidden="true" class="'+(p>0?'ivory':'onyx')+'" viewBox="0 0 64 64"><use href="#piece'+Math.abs(p)+'"/></svg>';
const cells=[];
const sound=(event,step=0)=>globalThis.canopySound?.play(event,step);
const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
let game,mode,level,human,view,draft;
let current,position,selected=-1,clue=null,drag=null,thinking='',active=null,focus=52;
const index=i=>view===1?i:63-i;
const canMove=()=>!current.result&&(mode==='local'||human===position.turn);

function restore(){
 let data;
 try{data=JSON.parse(localStorage.getItem(saveKey));}catch{}
 game=replay(data?.moves);
 mode=data?.mode==='local'?'local':'cpu';
 level=[0,1,2].includes(data?.level)?data.level:0;
 human=data?.human===-1?-1:1;
 view=data?.view===-1?-1:1;
}
function save(){
 try{
  localStorage.setItem(saveKey,JSON.stringify({mode,level,human,view,moves:game.slice(1).map(p=>uci(p.move))}));
  $('storage').hidden=true;
 }catch{$('storage').hidden=false;}
}
function drawGuide(){
 const arrow=$('arrow');
 if(!clue){arrow.setAttribute('d','');return;}
 const from=index(clue.from),to=index(clue.to);
 const x=50+(from%8)*100,y=50+(from>>3)*100;
 const dx=(to%8-from%8)*100,dy=((to>>3)-(from>>3))*100;
 const angle=Math.atan2(dy,dx)*180/Math.PI,end=Math.hypot(dx,dy)-7;
 arrow.setAttribute('transform','translate('+x+' '+y+') rotate('+angle+')');
 arrow.setAttribute('d','M19 -8H'+(end-34)+'v-14L'+end+' 0l-34 22v-14H19Z');
}
function drawBoard(){
 const moves=current.moves.filter(m=>m.from===selected);
 for(let v=0;v<64;v++){
  const i=index(v),cell=cells[v],p=position.board[i],chosen=i===selected;
  const recent=[current.move?.from,current.move?.to].includes(i);
  const target=moves.some(m=>m.to===i),danger=current.inCheck&&p===KING*position.turn;
  cell.className=[((v>>3)+v)%2?'dark':'',chosen?'selected':'',recent?'recent':'',
   target?(p?'take':'dest'):'',danger?'check':''].join(' ');
  cell.tabIndex=i===focus?0:-1;
  cell.setAttribute('aria-label',square(i)+', '+(p?side(p)+' '+names[Math.abs(p)]:'empty')+
    (danger?', in check':'')+(target?', legal move':'')+(recent?', last move':''));
  cell.setAttribute('aria-pressed',String(chosen));
  if(cell.dataset.piece===String(p)&&cell.dataset.view===String(view))continue;
  cell.dataset.piece=p;
  cell.dataset.view=view;
  cell.innerHTML=(p?glyph(p):'')+
   (v%8===0?'<small class="rank">'+square(i)[1]+'</small>':'')+
   (v>55?'<small class="file">'+square(i)[0]+'</small>':'');
 }
 drawGuide();
}
function playerInfo(id,colour){
 const cpu=mode==='cpu'&&colour!==human;
 const tag=mode==='local'?side(colour):cpu?ranks[level]+' · CPU':'You · '+side(colour);
 $(id).className='player'+(colour===1?' white':'')+(position.turn===colour&&!current.result?' active':'');
 $(id==='far'?'opponent':'player').textContent=tag;
 const lost=[];
 for(let i=1;i<game.length;i++){
  const {move,position:{turn}}=game[i];
  if(turn===colour)continue;
  const b=game[i-1].position.board;
  if(b[move.to])lost.push(b[move.to]);
  else if(Math.abs(b[move.from])===1&&move.to%8!==move.from%8)lost.push(-colour);
 }
 lost.sort((a,b)=>Math.abs(a)-Math.abs(b));
 $(id+'Takes').innerHTML=lost.map(glyph).join('');
 $(id+'Takes').setAttribute('aria-label',tag+' captured '+(lost.map(p=>names[Math.abs(p)]).join(', ')||'no pieces'));
}
function updateStatus(){
 const turn=mode==='local'?side(position.turn)+' to move':canMove()?'Your move':'Computer’s move';
 let title=turn+(current.inCheck?' · Check':'');
 let note=current.inCheck?'Protect your king.':'Tap a piece or drag to move.';
 if(current.result==='Checkmate'){title=side(-position.turn)+' wins';note='Checkmate';}
 else if(current.result){title='Draw';note=current.result;}
 else if(thinking)note=thinking==='cpu'?ranks[level]+' is thinking…':'Finding a move…';
 else if(clue){
  const piece=names[Math.abs(position.board[clue.from])];
  note=piece+' '+square(clue.from)+' → '+square(clue.to)+(clue.promote?' · '+names[clue.promote]:'');
 }else if(selected!==-1){
  const choices=new Set(current.moves.filter(m=>m.from===selected).map(m=>m.to));
  note=names[Math.abs(position.board[selected])]+' '+square(selected)+' · '+(choices.size===0?'No legal moves':choices.size===1?'1 move':choices.size+' moves');
 }
 $('status').textContent=title;
 $('note').textContent=note;
 $('moves').disabled=!current.move;
 $('last').textContent=current.move?Math.floor(game.length/2)+(position.turn===-1?'. ':'… ')+current.label:'Moves';
 $('hint').disabled=!canMove()||!!thinking;
 $('undo').disabled=game.length<2||(mode==='cpu'&&human===-1&&game.length===2);
 $('new').className=current.result?'again':'';
}
function paint(){
 drawBoard();
 playerInfo('far',-view);playerInfo('near',view);
 updateStatus();
}
function refresh(){
 current=game.at(-1);position=current.position;selected=-1;clue=null;
 paint();save();
 if(!canMove()&&!current.result)think('cpu');
}
function cancel(){
 if(!active)return;
 clearTimeout(active.timer);
 active.worker?.terminate();
 active=null;
 thinking='';
}
function think(kind){
 if(active||current.result)return;
 const job=active={};
 thinking=kind;updateStatus();
 const data={position,level:kind==='cpu'?level:2,history:game.slice(0,-1).map(p=>p.key)};
 function finish(move){
  if(job!==active)return;
  cancel();
  if(!move){paint();return;}
  if(kind==='cpu')commit(move);
  else{
   selected=move.from;clue=move;
   paint();sound('pair');
  }
 }
 function fallback(){
  if(job!==active)return;
  job.worker?.terminate();
  finish(choose(position,data.level,data.history,160));
 }
 job.timer=setTimeout(()=>{
  if(job!==active)return;
  try{
   job.worker=new Worker('./crown-engine.js',{type:'module'});
   job.worker.onmessage=e=>finish(e.data);
   job.worker.onerror=e=>{e.preventDefault();fallback();};
   job.worker.postMessage(data);
   // Some WebViews can construct a worker but never finish loading a module.
   if(job===active)job.timer=setTimeout(fallback,3000);
  }catch{fallback();}
 },kind==='cpu'?460:35);
}
function glide(from,to){
 const a=index(from),b=index(to),piece=cells[b].querySelector?.('svg');
 if(!piece?.animate)return;
 const r=board.getBoundingClientRect();
 const x=(a%8-b%8)*r.width/8,y=((a>>3)-(b>>3))*r.height/8;
 const flight=piece.animate([{transform:'translate('+x+'px,'+y+'px)'},{transform:'translate(0,0)'}],
  {duration:185,easing:'cubic-bezier(.15,.55,.42,1)'});
 piece.style.zIndex=2;
 flight.onfinish=flight.oncancel=()=>{piece.style.zIndex='';};
}
function commit(move,dragged=false){
 const prev=position;
 if(!play(game,uci(move)))return;
 focus=move.to;
 refresh();
 if(!reduced?.matches&&!move.promote){
  if(!dragged)glide(move.from,move.to);
  if(current.label.startsWith('O-O')){
   const dir=Math.sign(move.to-move.from);
   glide(move.from+(dir>0?3:-4),move.to-dir);
  }
 }
 if(current.result)sound(current.result==='Checkmate'&&mode==='cpu'&&position.turn===human?'error':'win');
 else if(current.inCheck||move.promote)sound('bonus');
 else if(prev.board[move.to]||current.label.includes('x'))sound('pair');
 else sound('move',position.turn===1?0:2);
}
function promote(moves){
 $('options').replaceChildren();
 for(const move of moves){
  const b=document.createElement('button');
  b.innerHTML=glyph(position.turn*move.promote)+names[move.promote];
  b.onclick=()=>{$('promotion').close();commit(move);};
  $('options').append(b);
 }
 $('promotion').showModal();
}
function pick(i,dragged=false){
 if(!canMove()||i<0)return;
 cancel();
 clue=null;
 focus=i;
 const choices=current.moves.filter(m=>m.from===selected&&m.to===i);
 if(choices.length>1){paint();promote(choices);return;}
 if(choices.length===1){commit(choices[0],dragged);return;}
 const own=position.board[i]*position.turn>0;
 if(own){
  selected=i===selected?-1:i;
  paint();
  if(selected!==-1)sound('tick');
 }else{
  paint();
  $('note').textContent=selected===-1?'Choose a '+side(position.turn).toLowerCase()+' piece.':'Choose a highlighted square.';
 }
}

function at(e){
 const r=board.getBoundingClientRect();
 const x=(e.clientX-r.left)*8/r.width,y=(e.clientY-r.top)*8/r.height;
 return x<0||x>=8||y<0||y>=8?-1:index(Math.floor(y)*8+Math.floor(x));
}
function moveDrag(e){
 if(!drag||e.pointerId!==drag.id||!drag.own)return;
 if(!drag.moved){
  if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<9)return;
  cancel();clue=null;
  selected=drag.source;
  paint();drag.moved=true;
  cells[index(selected)].classList.add('lifted');
  lift.innerHTML=glyph(position.board[selected]);
  lift.hidden=false;
 }
 const r=board.getBoundingClientRect(),to=at(e);
 lift.style.left=e.clientX-r.left+6+'px';
 lift.style.top=e.clientY-r.top+6+'px';
 for(const c of cells)c.classList.remove('hover');
 if(to>=0&&current.moves.some(m=>m.from===selected&&m.to===to))cells[index(to)].classList.add('hover');
}
function drop(e){
 if(!drag||e&&e.pointerId!==drag.id)return;
 drag=null;lift.hidden=true;
 for(const c of cells)c.classList.remove('hover','lifted');
}
board.addEventListener('pointerdown',e=>{
 if(e.button!==0||drag||!canMove())return;
 const source=at(e);
 if(source<0)return;
 e.preventDefault();
 board.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,source,own:position.board[source]*position.turn>0};
});
board.addEventListener('pointermove',moveDrag);
board.addEventListener('pointerup',e=>{
 if(!drag||drag.id!==e.pointerId)return;
 moveDrag(e);
 const {source,moved}=drag,to=at(e);
 drop(e);
 if(!moved&&source===to||moved&&source!==to)pick(to,moved);
});
for(const event of ['pointercancel','lostpointercapture'])board.addEventListener(event,drop);
document.addEventListener('visibilitychange',()=>{if(document.hidden)drop();});
for(let v=0;v<64;v++){
 const cell=document.createElement('button');
 cell.onclick=e=>{if(e.detail===0&&!drag)pick(index(v));};
 cell.onkeydown=e=>{
  if(drag)return;
  if(e.key==='Escape'){selected=-1;clue=null;paint();return;}
  const dx={ArrowLeft:-1,ArrowRight:1}[e.key]||0,dy={ArrowUp:-1,ArrowDown:1}[e.key]||0;
  if(!dx&&!dy)return;
  e.preventDefault();
  const next=v+dx+8*dy;
  if(v%8+dx<0||v%8+dx>7||next<0||next>=64)return;
  focus=index(next);
  drawBoard();cells[next].focus({preventScroll:true});
 };
 board.append(cell);cells.push(cell);
}

$('undo').onclick=()=>{
 if(drag||$('undo').disabled)return;
 cancel();game.pop();
 if(mode==='cpu'&&game.length>1&&game.at(-1).position.turn!==human)game.pop();
 refresh();sound('undo');
};
$('hint').onclick=()=>{
 if(drag||!canMove()||thinking)return;
 clue=null;selected=-1;drawBoard();
 think('hint');
};
$('flip').onclick=()=>{
 if(drag)return;
 view=-view;paint();save();
};
$('back').onclick=()=>$('promotion').close();
$('moves').onclick=()=>{
 if(drag)return;
 let html='';
 for(let i=Math.floor(game.length/2)*2-1;i>=1;i-=2){
  html+='<tr><td>'+(i+1)/2+'</td><td>'+game[i].label+'</td><td>'+(game[i+1]?.label||'')+'</td></tr>';
 }
 $('history').innerHTML=html;
 $('records').showModal();
};
$('done').onclick=()=>$('records').close();
function choices(){
 const local=draft.mode==='local';
 $('strength').hidden=$('colour').hidden=local;
 $('shared').hidden=!local;
 for(const [id,value] of Object.entries({cpu:!local,local,white:draft.human===1,black:draft.human===-1,
    rookie:draft.level===0,regular:draft.level===1,expert:draft.level===2})){
  $(id).setAttribute('aria-pressed',String(value));
 }
}
$('new').onclick=$('opponent').onclick=()=>{
 if(drag)return;
 draft={mode,level,human};choices();
 $('warning').hidden=game.length===1||!!current.result;
 setup.showModal();
};
for(const id of ['cpu','local'])$(id).onclick=()=>{draft.mode=id;choices();};
['rookie','regular','expert'].forEach((id,i)=>{$(id).onclick=()=>{draft.level=i;choices();};});
['white','black'].forEach((id,i)=>{$(id).onclick=()=>{draft.human=i?-1:1;choices();};});
$('start').onclick=()=>{
 cancel();setup.close();
 ({mode,level,human}=draft);
 if(mode==='local')human=1;
 view=human;focus=human===1?52:12;
 game=begin();
 refresh();
};
$('cancel').onclick=()=>setup.close();
$('help').onclick=()=>{
 if(drag)return;
 $('rules').showModal();
};
$('got').onclick=()=>$('rules').close();
$('pieces').innerHTML=[
 'Steps forward one square, or two on its first move. Captures diagonally forward. Reaching the far side earns a promotion.',
 'Jumps in an L shape, two squares in one direction and one across, even over other pieces.',
 'Slides diagonally.',
 'Slides in a straight line along a row or column.',
 'Slides like a bishop or a rook.',
 'Steps one square in any direction, always out of danger.'
].map((s,i)=>'<li>'+glyph(i+1)+'<span><b>'+names[i+1]+'</b> · '+s+'</span></li>').join('');
restore();refresh();
