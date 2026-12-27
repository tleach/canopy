import {$,sheet,readSave,writeSave} from './tabletop.js';
import {shapes,valid,fresh,preview,place,stuck,fits} from './gems-engine.js';

const board=$('board'),rack=$('rack'),sound=(event,n)=>globalThis.canopySound?.play(event,n);
const stored=readSave('gems'),colours=['Empty','Turquoise','Gold','Ruby','Emerald','Amethyst','Pearl'];
let game=valid(stored?.game)?stored.game:fresh();
let undo=valid(stored?.undo)?stored.undo:null;
let best=Number.isSafeInteger(stored?.best)?stored.best:0;
let selected=-1,gesture=null,over=false,lit=[];
const square=Array.from({length:100},(_,i)=>{
 const b=document.createElement('button');
 b.onclick=e=>{if(!e.detail)tap(i);};
 board.append(b);return b;
});
const label=i=>'Row '+(Math.floor(i/10)+1)+', column '+(i%10+1);
const tile=c=>'<i class="gem g'+c+'"></i>';
function miniature(piece){
 const {w,h,cells}=shapes[piece.shape];
 return '<span class="piece" style="--w:'+w+';--h:'+h+'">'+cells.map(([x,y])=>
  '<i class="gem g'+piece.colour+'" style="grid-area:'+(y+1)+'/'+(x+1)+'"></i>').join('')+'</span>';
}
function clear(){
 for(const i of lit){
  square[i].classList.remove('ghost','line');
  square[i].innerHTML=game.board[i]?tile(game.board[i]):'';
 }
 lit=[];
}
function mark(x,y){
 clear();
 const p=preview(game,selected,x,y);
 if(!p)return;
 lit=[...p.cells,...p.clear];
 for(const i of p.cells){square[i].innerHTML=tile(game.rack[selected].colour);square[i].classList.add('ghost');}
 for(const i of p.clear)square[i].classList.add('line');
}
function render(message){
 clear();over=stuck(game);
 best=Math.max(best,game.score);
 $('score').textContent=game.score;
 $('best').textContent=best;
 $('lines').textContent=game.lines;
 $('undo').disabled=!undo;
 $('new').classList.toggle('primary',over);
 square.forEach((b,i)=>{
  const c=game.board[i];
  b.innerHTML=c?tile(c):'';
  b.setAttribute('aria-label',label(i)+', '+colours[c]);
 });
 rack.replaceChildren();
 game.rack.forEach((p,index)=>{
  const b=document.createElement('button');
  if(p){
   b.innerHTML=miniature(p);
   const shape=shapes[p.shape];
   b.setAttribute('aria-label',colours[p.colour]+', '+shape.cells.length+' gems. Rows '+shape.key.split('/').join(', ')+'.');
   b.disabled=!fits(game.board,p);
   b.setAttribute('aria-pressed',String(index===selected));
   b.addEventListener('pointerdown',e=>down(e,index));
   b.onclick=e=>{if(e.detail===0)choose(index);};
  }else{b.disabled=true;b.setAttribute('aria-label','Played');}
  rack.append(b);
 });
 $('note').textContent=over?'No shapes fit. Undo or start a new game.':message||'Drag a shape or tap a shape and a square.';
 writeSave('gems',{game,undo,best});
}
function choose(index){
 if(gesture||over||!fits(game.board,game.rack[index]))return;
 selected=selected===index?-1:index;
 sound('tick');render(selected<0?'':'Tap where the first gem of the top row goes.');
}
function drop(x,y){
 const move=place(game,selected,x,y);
 clear();
 if(!move){$('note').textContent='That shape won’t fit there.';return;}
 const colour=game.rack[selected].colour;
 undo=game;game=move.game;selected=-1;
 const {gain,count,cells,clear:removed}=move;
 const bonus=count>1?count+' lines! ':count?'Line cleared! ':'';
 render('+'+gain+' · '+(bonus||'Keep going')+(game.streak>1?' · Streak ×'+game.streak:''));
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  for(const i of cells)if(!removed.includes(i))square[i].animate?.([{transform:'scale(1.13)'},{transform:'scale(1)'}],{duration:165});
  for(const i of removed){
   const b=square[i];
   b.innerHTML=tile(undo.board[i]||colour);
   const jewel=b.firstChild;
   const anim=jewel.animate?.([{filter:'brightness(1.8)'},{opacity:0,transform:'scale(.3)'}],{duration:230});
   if(anim)anim.onfinish=()=>jewel.remove();else b.innerHTML='';
  }
 }
 sound(over?'error':count>1?'bonus':count?'pair':'move');
}
function tap(i){
 if(over||gesture)return;
 if(selected<0){$('note').textContent='Choose a shape below first.';return;}
 drop(i%10-shapes[game.rack[selected].shape].cells[0][0],Math.floor(i/10));
}
function down(e,index){
 if(e.button!==0||over||gesture||$('modal').open||!fits(game.board,game.rack[index]))return;
 e.preventDefault();
 rack.setPointerCapture(e.pointerId);
 gesture={id:e.pointerId,index,x:e.clientX,y:e.clientY,prior:selected};
}
function track(e){
 const g=gesture;
 if(!g||g.id!==e.pointerId)return;
 if(!g.drag&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<6)return;
 const piece=game.rack[g.index],s=shapes[piece.shape];
 if(!g.drag){
  g.drag=true;selected=g.index;
  g.float=document.createElement('div');g.float.className='floating';
  g.float.innerHTML=miniature(piece);g.float.setAttribute('aria-hidden','true');
  document.body.append(g.float);rack.children[selected].classList.add('held');
 }
 const rect=board.getBoundingClientRect(),size=rect.width/10;
 // Raise the piece over a finger. Keep all four corners reachable even
 // when the play area nearly fills the screen.
 const lift=e.pointerType==='touch'?size*(s.h/2+.6):0;
 const px=e.clientX-rect.left,py=e.clientY-rect.top-lift;
 const clamp=(v,max)=>Math.max(0,Math.min(max,v));
 const x=clamp(Math.round(px/size-s.w/2),10-s.w),y=clamp(Math.round(py/size-s.h/2),10-s.h);
 g.inside=px>=-.5*size&&px<=rect.width+.5*size&&py>=-size*(s.h/2+1)&&py<=rect.height+.5*size&&e.clientY>=rect.top-size;
 const valid=g.inside&&preview(game,selected,x,y);
 g.float.style.setProperty('--unit',size+'px');
 g.float.style.left=e.clientX-s.w*size/2+'px';g.float.style.top=e.clientY-lift-s.h*size/2+'px';
 g.float.hidden=!!valid;
 if(g.atX===x&&g.atY===y&&g.shown===!!valid)return;
 g.atX=x;g.atY=y;g.shown=!!valid;
 if(valid){mark(x,y);sound('tick');}else clear();
}
rack.addEventListener('pointermove',track);
rack.addEventListener('pointerup',e=>{
 if(e.pointerId!==gesture?.id)return;
 track(e);
 const g=gesture;gesture=null;
 if(!g.drag){choose(g.index);return;}
 g.float.remove();rack.children[g.index].classList.remove('held');
 if(g.inside&&g.shown)drop(g.atX,g.atY);
 else{selected=g.prior;render(g.inside?'That shape won’t fit there.':'');}
});
function cancel(){
 if(!gesture)return;
 gesture.float?.remove();selected=gesture.prior;gesture=null;render();
}
for(const type of ['pointercancel','lostpointercapture'])rack.addEventListener(type,e=>{if(gesture?.id===e.pointerId)cancel();});
document.addEventListener('visibilitychange',cancel);
board.addEventListener('click',e=>{
 if(e.detail&&e.target.closest('button'))tap(square.indexOf(e.target.closest('button')));
});
$('undo').onclick=()=>{
 if(!undo||gesture)return;
 game=undo;undo=null;selected=-1;sound('undo');render('Last shape returned.');
};
function start(){
 game=fresh();selected=-1;undo=null;render();
}
$('new').onclick=()=>{
 if(gesture)return;
 if(over||!game.score)start();
 else sheet('New board?',['Your best score stays on this device.'],[['New game',start]]);
};
$('help').onclick=()=>{
 cancel();sheet('Fit the jewels',[
 'Slide a shape onto the velvet and let go when it lights up. Or tap a shape, then tap where the leftmost gem in its top row should go.',
 'Fill a row or column to clear it. Colours can mix. Use all three shapes to refill the tray. Shapes keep their orientation.',
 'Earn one point per gem. Clearing one line adds 10 points, two at once adds 40, three adds 90. Clear on consecutive moves for an extra 5 points per streak step.',
 'A dim shape has no room yet. If none fit, use Undo to try a different move or start a new board.'
 ]);
};
render();
