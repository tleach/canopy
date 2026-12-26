import {puzzle,valid,crossings,move,hint} from './loose-engine.js';

const $=id=>document.getElementById(id);
const board=$('board'),targets=$('targets'),modal=$('modal');
const key='canopy.loose.v1';
const colours=['#ff746d','#41ddd0','#ffbe38','#ae97ff','#55bcff','#f67fbe','#b1e36a','#ff9656','#8c9aff','#5dffc0','#ff5e8b','#e6bcff','#f6e665','#63dafa'];
// Label in initial clockwise order so the lettering does not give away the solution.
const letter=i=>'ABCDEFGHIJKL'[game.start.filter(s=>s<game.start[i]).length];
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let level,game,pos,history,moves,points,buttons,lines,pins;
let selected=-1,clue=-1,gesture=null,complete=false,frame=0;

function save(){
 try{
  localStorage.setItem(key,JSON.stringify({level,pos,history,moves}));
  $('storage').hidden=true;
 }catch{$('storage').hidden=false;}
}
function start(n,saved){
 game=puzzle(n);
 level=n;
 pos=game.start;
 history=[];
 moves=0;
 if(saved&&valid(saved.pos,game)&&Array.isArray(saved.history)&&saved.history.length<=100&&
    saved.history.every(p=>valid(p,game))&&Number.isSafeInteger(saved.moves)&&saved.moves>=saved.history.length){
  pos=saved.pos;
  moves=saved.moves;
  history=saved.history;
 }
 gesture=null;
 points=Array.from({length:game.slots},(_,i)=>{
  const t=2*Math.PI*i/game.slots;
  return {x:210+171*Math.sin(t),y:210-171*Math.cos(t)};
 });
 makeBoard();
 selected=clue=-1;
 save();
 render();
}
function makeBoard(){
 $('holes').innerHTML=points.map(({x,y},i)=>
  '<g transform="translate('+x+' '+y+')"><circle r="15" cy="1" fill="#030d26" stroke="#7998be" stroke-width="2"/><circle r="10" stroke="#020617" stroke-width="3" fill="#0b1c39"/><path d="M-12 9Q0 22 12 9" fill="none" stroke="#baddff" stroke-width="1.5"/><text y="5.6" text-anchor="middle" fill="#c1d9f9" font-size="15" font-weight="570">'+(i+1)+'</text></g>'
 ).join('');
 $('ropes').innerHTML=game.edges.map((_,i)=>
  '<g><rect y="-9" height="19" fill="#030922" opacity=".8"/><rect y="-7.5" height="15" fill="'+colours[i]+'"/><rect y="2.5" height="5" fill="#301333" opacity=".32"/><rect y="-7.5" height="15" fill="url(#twine)"/><rect y="-5.5" height="2.4" fill="white" opacity=".33"/></g>'
 ).join('');
 lines=Array.from($('ropes').children);
 $('pegs').innerHTML=pos.map((_,i)=>
  '<g><circle cy="3" r="20" fill="#030819" opacity=".62"/><circle cy="1.8" r="18" stroke="#3b241d" stroke-width="2" fill="url(#brass)"/><circle r="16.5" cy="-1" stroke="#fff4b1" stroke-width="1.4" fill="url(#face)"/><circle r="13.8" cy="-1" fill="none" stroke="#9d631a" stroke-width="1" opacity=".7"/><text y="4.9" text-anchor="middle" fill="#513116" font-size="18" font-family="Outfit, sans-serif" font-weight="680">'+letter(i)+'</text></g>'
 ).join('');
 pins=Array.from($('pegs').children);
 targets.innerHTML='';
 buttons=points.map(({x,y},i)=>{
  const button=document.createElement('button');
  button.style.left=x/4.2+'%';
  button.style.top=y/4.2+'%';
  button.tabIndex=i? -1:0;
  // Pointer clicks are handled below. Keyboard and assistive activation
  // still dispatch a click with no physical pointer event.
  button.onclick=e=>{if(e.detail===0&&!gesture)tap(i);};
  targets.append(button);
  return button;
 });
}
function draw(){
 const drag=gesture?.dragging?gesture:null;
 const loc=pos.map(s=>drag&&s===drag.source?drag:points[s]);
 game.edges.forEach(([a,b],i)=>{
  const {x,y}=loc[a],dx=loc[b].x-x,dy=loc[b].y-y;
  const length=Math.hypot(dx,dy),angle=Math.atan2(dy,dx)*180/Math.PI;
  const line=lines[i];
  line.setAttribute('transform','translate('+x+' '+y+') rotate('+angle+')');
  for(const band of line.children)band.setAttribute('width',length);
 });
 pins.forEach((pin,i)=>{
  const {x,y}=loc[i],lift=drag&&drag.source===pos[i];
  pin.setAttribute('transform','translate('+x+' '+y+') scale('+(lift?1.18:1)+')');
 });
}
function describe(){
 buttons.forEach((button,s)=>{
  const id=pos.indexOf(s);
  let name='Socket '+(s+1)+', empty';
  if(id>=0){
   const links=game.edges.filter(line=>line.includes(id)).map(line=>letter(line[0]===id?line[1]:line[0]));
   name='Socket '+(s+1)+', peg '+letter(id)+', joined to '+links.join(', ');
   button.setAttribute('aria-pressed',String(selected===s));
  }else button.removeAttribute('aria-pressed');
  if(s===clue)name+=', hint destination';
  button.setAttribute('aria-label',name);
  button.classList.toggle('destination',s===clue);
 });
}
function message(text){
 $('note').textContent=text;
}
function render(){
 draw();
 describe();
 const count=crossings(game.edges,pos);
 complete=count===0;
 $('level').textContent=level;
 $('count').textContent=count;
 $('moves').textContent=moves;
 $('undo').disabled=!history.length;
 $('hint').disabled=complete;
 $('reset').disabled=!moves;
 $('next').hidden=!complete;
 $('count').classList.toggle('solved',complete);
 board.classList.toggle('complete',complete);
 if(complete)message('All untied!');
 else if(selected>=0)message('Tap an empty socket or a peg to swap.');
 else if(!moves)message('Tap or drag a gold peg to untangle the ropes.');
 else message(count===1?'One crossing left.':count+' crossings left.');
}
function place(from,to){
 const next=move(pos,from,to,game.slots);
 if(!next||complete)return;
 const fewer=crossings(game.edges,next)<crossings(game.edges,pos);
 history.push(pos);
 if(history.length>100)history.shift();
 moves++;
 pos=next;
 selected=clue=-1;
 save();
 render();
 if(!reduce.matches){
  for(const s of [to,from]){
   const pin=pins[pos.indexOf(s)];
   pin?.animate?.([{opacity:.55},{opacity:1}],{duration:165});
  }
 }
 globalThis.canopySound?.play(complete?'win':fewer?'pair':'move');
 if(complete)$('next').focus({preventScroll:true});
}
function tap(s){
 if(complete||s===-1)return;
 if(selected!==-1&&s!==selected){place(selected,s);return;}
 if(!pos.includes(s)){message('Choose a gold peg first.');return;}
 selected=selected===s?-1:s;
 clue=-1;
 render();
}
function coords(e){
 const r=board.getBoundingClientRect();
 return {x:(e.clientX-r.left)*420/r.width,y:(e.clientY-r.top)*420/r.height};
}
function nearest({x,y}){
 let closest=-1,distance=42;
 points.forEach((p,i)=>{
  const d=Math.hypot(x-p.x,y-p.y);
  if(d<distance){distance=d;closest=i;}
 });
 return closest;
}
function hover(s){
 buttons.forEach((button,i)=>button.classList.toggle('destination',i===s));
}
function drag(e){
 if(!gesture||gesture.id!==e.pointerId||!pos.includes(gesture.source))return;
 const point=coords(e);
 if(!gesture.dragging&&Math.hypot(point.x-gesture.x0,point.y-gesture.y0)<9)return;
 gesture.dragging=true;
 // Clamp the lifted peg to the dial even if a finger leaves the board.
 const scale=Math.min(1,182/Math.hypot(point.x-210,point.y-210));
 gesture.x=210+(point.x-210)*scale;
 gesture.y=210+(point.y-210)*scale;
 gesture.dest=nearest(point);
 board.classList.add('dragging');
 if(!frame)frame=requestAnimationFrame(()=>{
  frame=0;
  if(gesture?.dragging){hover(gesture.dest);draw();}
 });
}
board.addEventListener('pointerdown',e=>{
 if(e.button!==0||gesture||complete||modal.open)return;
 const p=coords(e),source=nearest(p);
 if(source<0)return;
 e.preventDefault();
 board.setPointerCapture(e.pointerId);
 gesture={id:e.pointerId,x0:p.x,y0:p.y,source};
 if(pos.includes(source))$('pegs').append(pins[pos.indexOf(source)]);
});
board.addEventListener('pointermove',drag);
board.addEventListener('pointerup',e=>{
 if(!gesture||gesture.id!==e.pointerId)return;
 drag(e);
 const {dragging,source,dest}=gesture;
 gesture=null;
 board.classList.remove('dragging');
 if(dragging){
  if(dest<0||source===dest)render();
  else place(source,dest);
 }else if(nearest(coords(e))===source)tap(source);
});
function cancelDrag(e){
 if(!gesture||e&&e.pointerId!==gesture.id)return;
 gesture=null;
 board.classList.remove('dragging');
 render();
}
for(const type of ['lostpointercapture','pointercancel'])board.addEventListener(type,cancelDrag);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelDrag();});
targets.addEventListener('keydown',e=>{
 if(gesture)return;
 const current=buttons.indexOf(e.target);
 if(e.key==='Escape'){selected=clue=-1;render();return;}
 const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1}[e.key];
 if(!delta||current===-1)return;
 e.preventDefault();
 const dest=(current+delta+buttons.length)%buttons.length;
 buttons[current].tabIndex=-1;
 buttons[dest].tabIndex=0;
 buttons[dest].focus();
});
$('undo').onclick=()=>{
 if(gesture||!history.length)return;
 selected=clue=-1;
 pos=history.pop();
 moves--;
 save();
 render();
};
$('hint').onclick=()=>{
 if(gesture||complete)return;
 [selected,clue]=hint(game,pos);
 render();
 const target=pos.indexOf(clue);
 message('Peg '+letter(pos.indexOf(selected))+' selected. Tap '+(target===-1?'socket '+(clue+1):'peg '+letter(target))+' in the dashed ring.');
};
$('next').onclick=()=>{
 if(!complete)return;
 start(level+1);
 buttons[0].focus({preventScroll:true});
};
function show(reset){
 if(gesture)return;
 $('heading').textContent=reset?'Reset this knot?':'How to play';
 $('rules').hidden=reset;
 $('confirm').hidden=!reset;
 $('cancel').hidden=!reset;
 $('accept').textContent=reset?'Reset knot':'Got it';
 $('accept').onclick=()=>{modal.close();if(reset)start(level);};
 modal.showModal();
}
$('cancel').onclick=()=>modal.close();
$('help').onclick=()=>show(false);
$('reset').onclick=()=>show(true);
let saved;
try{saved=JSON.parse(localStorage.getItem(key));}catch{}
if(saved&&Number.isSafeInteger(saved.level)&&saved.level>0&&saved.level<Number.MAX_SAFE_INTEGER)start(saved.level,saved);
else start(1);
