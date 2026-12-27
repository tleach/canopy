import {deal,apply,legal,hints,won,restore,suits,draggable} from './spider-engine.js';

const $=id=>document.getElementById(id);
const board=$('board'),stock=$('stock'),modal=$('modal'),sheet=$('sheet');
const key='canopy.spider.v1',limit=60;
const ranks=['','A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const names={S:'spades',H:'hearts',C:'clubs',D:'diamonds'};
const symbol=(s,extra='')=>`<svg class="suit ${extra}" aria-hidden="true"><use href="#${s}"/></svg>`;
const red=s=>s==='D'||s==='H'?' red':'';
const label=c=>(({1:'Ace',11:'Jack',12:'Queen',13:'King'})[c.rank]||c.rank)+' of '+names[c.suit];
const mode=n=>n===1?'1 suit':n+' suits';
const announce=message=>{$('message').textContent=message;};
const sound=(event,step=0)=>globalThis.canopySound?.play(event,step);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let state,history=[],selected=null,suggestion=null,cycle=0,gesture=null;
let suppressClick=false;

function load(){
 try{
  const saved=JSON.parse(localStorage.getItem(key));
  state=restore(saved?.state);
  if(state&&Array.isArray(saved.history)){
   let moves=state.moves;
   for(const previous of saved.history.slice(-limit).reverse()){
    const s=restore(previous);
    if(!s||s.seed!==state.seed||s.suitCount!==state.suitCount||s.moves!==--moves)break;
    history.unshift(s);
   }
  }
 }catch{}
 state??=deal();
}
function save(){
 try{
  localStorage.setItem(key,JSON.stringify({state,history}));
  $('storage').hidden=true;
 }catch{
  try{
   localStorage.setItem(key,JSON.stringify({state}));
  }catch{$('storage').hidden=false;}
 }
}
function guide(){
 if(won(state))return 'All eight runs complete. Well played!';
 return state.moves?'Build each suit from King down to Ace.':'Tap a card, then its destination. You can also drag.';
}
function cardHTML(c,index,col,covered){
 const attrs=`data-index="${index}" data-id="${c.id}"`;
 if(!c.up)return `<button class="card back" disabled aria-label="Face down" ${attrs}></button>`;
 const extra=c.rank===10?' ten':'';
 return `<button class="card face${red(c.suit)}${extra}${covered?' covered':''}" ${attrs}
   aria-label="${label(c)}, column ${col+1}" aria-pressed="false">
   <span class="corner">${ranks[c.rank]}${symbol(c.suit)}</span>${covered?'':symbol(c.suit,'pip')}
  </button>`;
}
function render(){
 $('moves').textContent=state.moves;
 $('runs').textContent=state.completed.length;
 $('suits').firstElementChild.textContent=mode(state.suitCount);
 $('suits').setAttribute('aria-label',mode(state.suitCount)+'. Change game');
 $('undo').disabled=!history.length;
 $('hint').disabled=won(state);
 const rows=state.stock.length/10;
 $('deals').textContent=rows;
 stock.disabled=!rows;
 stock.setAttribute('aria-label',rows?`Deal a new row. ${rows} remaining`:'No more rows');
 $('rack').innerHTML=Array.from({length:8},(_,i)=>{
  const s=state.completed[i];
  return s?`<span class="finished${red(s)}" aria-label="Completed ${names[s]}">${symbol(s)}</span>`
   :`<span aria-hidden="true">${symbol('emblem')}</span>`;
 }).join('');
 board.innerHTML=state.columns.map((pile,col)=>`<div class="column" data-column="${col}" role="group" aria-label="Column ${col+1}">
  ${pile.length?pile.map((c,i)=>cardHTML(c,i,col,i<pile.length-1)).join(''):
    `<button class="slot" aria-label="Empty column ${col+1}">+</button>`}
 </div>`).join('');
 fit();
 showSelection();
}

// Compress the backs before shrinking exposed ranks. Keep all ten columns
// fixed while a run is selected, even if a different column is much longer.
function fit(){
 const width=board.firstElementChild.getBoundingClientRect().width;
 const height=board.clientHeight-3;
 if(!width||height<1)return;
 const ch=Math.min(width*1.63,Math.max(45,height*.32),width*1.37+14);
 const rank=Math.min(width*.47,ch*.308,32),strip=rank*1.27;
 const down=Math.min(ch*.64,height*.064);
 const style=board.style;
 style.setProperty('--ch',ch+'px');
 style.setProperty('--corner',Math.min(8,width*.115)+'px');
 for(const [col,pile] of state.columns.entries()){
  const column=board.children[col],backs=pile.filter(c=>!c.up).length;
  const exposed=Math.max(0,pile.length-backs-1);
  const gap=Math.min(down,Math.max(3,(height-ch-exposed*strip)/(backs||1)));
  const available=(height-ch-gap*backs)/(exposed||1);
  const step=Math.min(strip,Math.max(1,available));
  const size=Math.max(9,Math.min(rank,step*.87));
  column.style.setProperty('--rank',size+'px');
  column.style.setProperty('--strip',Math.max(step,10)+'px');
  column.style.setProperty('--step',step+'px');
  for(const [i,c] of pile.entries()){
   const el=column.children[i];
   el.style.top=(i<=backs?i*gap:backs*gap+(i-backs)*step)+'px';
   if(i===pile.length-1){
    el.style.setProperty('--rank',rank+'px');
    el.style.setProperty('--strip',strip+'px');
   }
  }
 }
}
function showSelection(){
 stock.classList.toggle('arrive',suggestion?.type==='deal');
 for(const [i,col] of Array.from(board.children).entries()){
  for(const el of col.children){
   const on=selected?.from===i&&Number(el.dataset.index)>=selected.index;
   el.classList.toggle('chosen',on);
   el.classList.toggle('lead',on&&Number(el.dataset.index)===selected.index);
   el.classList.toggle('arrive',suggestion?.to===i&&el===col.lastElementChild);
   if(el.classList.contains('face'))el.setAttribute('aria-pressed',String(on));
  }
 }
}
function clear(){
 selected=suggestion=null;
 cycle=0;
}
function reset(){
 clear();showSelection();announce(guide());
}
function reject(message){
 sound('error');announce(message);
}
function change(next,action){
 const motion=board.animate&&!reduced.matches&&!action.dragged;
 const old=new Map();
 if(motion)for(const card of board.querySelectorAll('.card')){
  old.set(card.dataset.id,{rect:card.getBoundingClientRect(),back:card.classList.contains('back')});
 }
 const fromStock=action.type==='deal',undo=action.type==='undo';
 const gain=next.completed.length-state.completed.length;
 if(!undo){
  history.push(state);
  if(history.length>limit)history.shift();
 }
 state=next;
 clear();save();render();
 if(motion){
  const pack=stock.getBoundingClientRect();
  for(const card of board.querySelectorAll('.card.face')){
   const origin=old.get(card.dataset.id);
   if(!origin&&!fromStock)continue;
   const box=card.getBoundingClientRect(),start=origin?.rect||pack;
   const dx=start.left-box.left,dy=start.top-box.top;
   if(origin?.back)card.animate([{transform:'scaleX(.1)'},{transform:'scaleX(1)'}],{duration:165});
   else if(Math.abs(dx)+Math.abs(dy)>1){
    const delay=origin?0:Number(card.parentElement.dataset.column)*22;
    card.animate([{transform:`translate(${dx}px,${dy}px)`,zIndex:3},{transform:'none',zIndex:3}],
     {duration:185,easing:'ease-out',delay,fill:'backwards'});
   }
  }
 }
 if(won(state)){
  sound('win');victory();announce(guide());return;
 }
 sound(gain>0?'bonus':undo?'undo':'move',fromStock?3:1);
 if(gain>0)announce(`Run complete! ${state.completed.length} of 8 collected.`);
 else if(undo)announce('Move undone.');
 else if(!hints(state).length)announce('No useful moves left. Try Undo or start a new game.');
 else announce(fromStock?'New row dealt.':guide());
}
function perform(action){
 const next=apply(state,action);
 if(next!==state)change(next,action);
 else if(action.type==='deal')reject('Fill every empty column before dealing another row.');
 else reject('Choose a card one rank higher, or an empty column.');
}
function tap(col,index){
 if(won(state)){victory();return;}
 if(selected&&col!==selected.from){
  perform({...selected,to:col});return;
 }
 if(index<0||selected?.index===index){reset();return;}
 if(!draggable(state,col,index)){
  reject('Only a descending run in one suit can move together.');return;
 }
 clear();selected={type:'move',from:col,index};
 sound('tick');showSelection();
 announce(label(state.columns[col][index])+' selected. Tap the destination column.');
}
function hint(){
 const choices=hints(state,history.at(-1));
 if(!choices.length){reset();reject('No useful moves left. Try Undo or start a new game.');return;}
 suggestion=choices[cycle++%choices.length];
 selected=suggestion.type==='move'?suggestion:null;
 sound('tick',3);showSelection();
 if(!selected){announce('Try dealing another row from the stock.');return;}
 const {from,index,to}=selected;
 announce(`Move the ${label(state.columns[from][index])} from column ${from+1} to ${to+1}.`);
}
function undo(){
 if(!history.length)return;
 stopDrag();change(history.pop(),{type:'undo'});
}

function target(node){
 const column=node.closest('.column');
 if(!column)return null;
 const from=Number(column.dataset.column);
 const card=node.closest('.card');
 return {from,index:card?Number(card.dataset.index):state.columns[from].length-1};
}
board.addEventListener('click',e=>{
 if(suppressClick&&e.detail){suppressClick=false;return;}
 const p=target(e.target);
 if(!selected&&e.target.classList.contains('column')){reset();return;}
 if(p)tap(p.from,p.index);
 else reset();
});

// Capture only once a drag begins so ordinary taps and keyboard activation
// still use the same accessible button actions.
board.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0||gesture)return;
 suppressClick=false;
 const p=target(e.target),el=e.target.closest('.face');
 if(!p||!el||!draggable(state,p.from,p.index))return;
 gesture={...p,el,id:e.pointerId,x:e.clientX,y:e.clientY};
});
function destination(e){
 const b=board.getBoundingClientRect();
 if(e.clientY<b.top-16||e.clientY>b.bottom+16||e.clientX<b.left-8||e.clientX>b.right+8)return -1;
 return Math.min(9,Math.max(0,Math.floor((e.clientX-b.left)*10/b.width)));
}
function lift(g){
 try{board.setPointerCapture(g.id);}catch{stopDrag();return;}
 clear();showSelection();
 const stack=g.stack=document.createElement('div'),rect=g.el.getBoundingClientRect();
 stack.id='floating';stack.setAttribute('aria-hidden','true');stack.inert=true;
 const style=getComputedStyle(g.el);
 for(const prop of ['--ch','--rank','--strip','--step','--corner'])stack.style.setProperty(prop,style.getPropertyValue(prop));
 stack.style.width=rect.width+'px';
 g.left=rect.left;g.top=rect.top;
 for(let el=g.el;el;el=el.nextElementSibling){
  const copy=el.cloneNode(true);
  copy.style.top=(el.getBoundingClientRect().top-rect.top)+'px';
  stack.append(copy);el.classList.add('dragging');
 }
 document.body.append(stack);sound('tick');
}
function stopDrag(){
 const g=gesture;
 if(!g)return;
 gesture=null;
 if(g.stack){
  suppressClick=true;
  g.stack.remove();
  for(const el of board.querySelectorAll('.dragging,.arrive'))el.classList.remove('dragging','arrive');
  if(board.hasPointerCapture(g.id))board.releasePointerCapture(g.id);
 }
}
window.addEventListener('pointermove',e=>{
 const g=gesture;
 if(!g||e.pointerId!==g.id)return;
 const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(!g.stack){
  if(dx*dx+dy*dy<49)return;
  if(!board.isConnected||!e.buttons&&e.pointerType==='mouse'){stopDrag();return;}
  lift(g);
  if(!g.stack)return;
 }
 g.stack.style.transform=`translate3d(${g.left+dx}px,${g.top+dy-6}px,0)`;
 const to=destination(e);
 if(g.to===to)return;
 g.to=to;
 for(const el of board.querySelectorAll('.arrive'))el.classList.remove('arrive');
 if(legal(state,{type:'move',from:g.from,index:g.index,to}))board.children[to].lastElementChild.classList.add('arrive');
});
window.addEventListener('pointerup',e=>{
 const g=gesture;
 if(!g||g.id!==e.pointerId)return;
 stopDrag();
 if(!g.stack)return;
 const to=destination(e);
 if(to<0||to===g.from)reset();
 else perform({type:'move',from:g.from,index:g.index,to,dragged:true});
});
// Touch starts with implicit capture on the card. Its lost-capture event
// bubbles through the board when we transfer the drag to the board.
board.addEventListener('lostpointercapture',e=>{
 if(e.target===board&&gesture?.id===e.pointerId)stopDrag();
});
window.addEventListener('pointercancel',e=>{if(gesture?.id===e.pointerId)stopDrag();});
window.addEventListener('blur',stopDrag);

function open(title,html){
 stopDrag();
 $('heading').textContent=title;
 sheet.innerHTML=html;
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
}
function start(count,seed){
 state=deal(count,seed);history=[];
 modal.close();
 clear();save();render();sound('move',3);announce(guide());
}
function newGame(){
 let count=state.suitCount;
 const options=[1,2,4].map(n=>`<button data-suits="${n}" aria-pressed="${count===n}">
  <span>${suits.slice(0,n).map(s=>symbol(s)).join('')}</span>${mode(n)}</button>`).join('');
 open('New game',`<div class="options" role="group" aria-label="Number of suits">${options}</div>
  <p id="difficulty"></p>
  <p>Starting a new game or restarting this deal replaces your current progress.</p>
  <button class="primary" id="start">Start new game</button>
  <button id="restart">Restart this deal</button>`);
 function describe(){
  $('difficulty').textContent=count===1?'One suit is the gentlest way to learn.':count===2?'Two suits give you a little more to untangle.':'Four suits is the classic Spider challenge.';
 }
 describe();
 const buttons=sheet.querySelectorAll('[data-suits]');
 for(const button of buttons)button.onclick=()=>{
  count=Number(button.dataset.suits);
  for(const other of buttons)other.setAttribute('aria-pressed',String(other===button));
  describe();
 };
 $('start').onclick=()=>start(count);
 $('restart').onclick=()=>start(state.suitCount,state.seed);
}
function help(){
 open('How to play',`<p><strong>Build eight runs.</strong> Each run goes from King down to Ace in one suit. Complete a run and it moves to the rack automatically.</p>
 <p><strong>Tap or drag.</strong> Tap a face-up card, then the column to move it to. You can also drag a card or a descending run in one suit.</p>
 <p><strong>Stack down by one.</strong> A 7 goes on an 8 of any suit. Mixed suits can stack, but only matching suits move together. Any movable card or run fits in an empty column.</p>
 <p><strong>Deal a row.</strong> Fill all ten columns before tapping Deal. Each column gets one fresh card. The number beside Deal shows rows left.</p>
 <p><strong>Need a hand?</strong> Hint selects a card and lights its destination. Tap Hint again to cycle through options. Undo reverses moves and deals.</p>
 <button id="gotIt" class="primary">Got it</button>`);
 $('gotIt').onclick=()=>modal.close();
}
function victory(){
 open('All eight runs!',`<p>You cleared the table in <strong>${state.moves} moves</strong> playing with ${mode(state.suitCount)}.</p>
 <button class="primary" id="again">Play again</button>
 <button id="change">Choose suits</button>`);
 $('again').onclick=()=>start(state.suitCount);
 $('change').onclick=newGame;
}

// A quick drag can suppress the next synthetic click on mobile. Accept
// a tap on release, cancel if it moved off the stock, and consume only
// the matching compatibility click. Keep mouse and keyboard activation.
function dealRow(){
 stopDrag();clear();showSelection();perform({type:'deal'});
}
let stockTouch,handled=false;
stock.addEventListener('pointerdown',e=>{
 if(!e.isPrimary)return;
 handled=false;
 stockTouch=e.pointerType==='touch'?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;
});
stock.addEventListener('pointercancel',()=>{stockTouch=null;});
stock.addEventListener('pointerup',e=>{
 const touch=stockTouch;
 if(touch?.id!==e.pointerId)return;
 stockTouch=null;handled=true;
 if(Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>16||stock.disabled)return;
 if(stock.contains(document.elementFromPoint(e.clientX,e.clientY)))dealRow();
});
stock.onclick=e=>{
 if(handled&&e.detail){handled=false;return;}
 dealRow();
};
$('undo').onclick=undo;
$('hint').onclick=()=>{stopDrag();hint();};
$('new').onclick=$('suits').onclick=newGame;
$('help').onclick=help;
$('close').onclick=()=>modal.close();
window.addEventListener('keydown',e=>{
 if(modal.open)return;
 if(e.key==='Escape'){stopDrag();reset();}
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){
  e.preventDefault();undo();
 }
});
window.addEventListener('resize',()=>{stopDrag();fit();});
load();save();render();announce(guide());
if(won(state))victory();
if('ResizeObserver' in window)new ResizeObserver(fit).observe(board);
