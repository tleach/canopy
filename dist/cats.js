import {generate,conflict} from './cats-engine.js';

const $=id=>document.getElementById(id);
const board=$('board'),modal=$('modal'),key='canopy.cats.v1';
const patches=['#ffafbb','#95dfcf','#ffdc86','#bcb7fa','#ffb17c','#94cdfb','#c4e694','#efa9e4','#54b1ae','#fff5d5'];
const sizes=[5,6,7,8,9,10],names=['Easy','Medium','Hard','Expert','Master','Grandmaster'];
const blank=n=>Array(n*n).fill(0);
const fullHearts=3;
const attempt=n=>({cells:blank(n),history:[],hearts:fullHearts});
const seed=()=>Math.floor(2147483646*Math.random())+1;
function fresh(n,number=1,previous=0){
 const value=seed();
 // Start each size with one small patch and vary the next quilts. A saved
 // board without this flag always uses the original v9 generator.
 return {number,seed:value===previous?value+1:value,single:number%3===1,...attempt(n)};
}
function valid(quilt,n){
 const validBoard=list=>Array.isArray(list)&&list.length===n*n&&list.every(v=>[0,1,2].includes(v));
 return Number.isSafeInteger(quilt?.number)&&quilt.number>0&&Number.isInteger(quilt.seed)&&quilt.seed>0&&quilt.seed<=2147483647&&
   validBoard(quilt.cells)&&Array.isArray(quilt.history)&&quilt.history.length<=80&&quilt.history.every(validBoard);
}
let raw;
try{raw=JSON.parse(localStorage.getItem(key));}catch{}
const data={size:sizes.includes(raw?.size)?raw.size:5,quilts:{}};
for(const n of sizes)if(valid(raw?.quilts?.[n],n))data.quilts[n]=raw.quilts[n];
let n,puzzle,quilt,buttons,asleep,done,stored=true;
let gesture=null,pending=null;
function save(){
 try{localStorage.setItem(key,JSON.stringify(data));stored=true;}catch{stored=false;}
}
function select(size){
 n=data.size=size;
 quilt=data.quilts[n]??=fresh(n);
 // Earlier quilts stored only the marks. Keep their puzzle and undo history.
 if(!Number.isInteger(quilt.hearts)||quilt.hearts<0||quilt.hearts>fullHearts)quilt.hearts=fullHearts;
 puzzle=generate(n,quilt.seed,quilt.single===true);
 board.replaceChildren();
 board.style.setProperty('--n',n);
 // Region numbers describe construction order. Vary their paint so the small
 // patches have no telltale colour. Preserve the palette on existing quilts.
 const colours=patches.slice(0,n);
 if(typeof quilt.single==='boolean'){
  let paintSeed=quilt.seed;
  for(let i=n-1;i>0;i--){
   paintSeed=(Math.imul(paintSeed,1664525)+1013904223)>>>0;
   const j=Math.floor((i+1)*paintSeed/4294967296);
   [colours[i],colours[j]]=[colours[j],colours[i]];
  }
 }
 buttons=puzzle.regions.map((patch,i)=>{
  const button=document.createElement('button');
  button.className='square';
  button.tabIndex=i? -1:0;
  button.style.setProperty('--patch',colours[patch]);
  const edge=(inside,j)=>inside&&puzzle.regions[j]!==patch?'1.7px':'0';
  button.style.borderWidth=[edge(i>=n,i-n),edge(i%n<n-1,i+1),edge(i<n*(n-1),i+n),edge(i%n>0,i-1)].join(' ');
  // VoiceOver activation sends a click without a preceding pointer gesture.
  button.onclick=e=>{
   if(e.detail!==0||done||!quilt.hearts||gesture||modal.open)return;
   flushTap();
   const actions=quilt.cells[i]===1?[['Remove cat',()=>cat(i)]]:
    [['Place cat',()=>cat(i)],[quilt.cells[i]?'Remove cross':'Add cross',()=>mark(i)]];
   show(position(i),'Patch '+(patch+1),[...actions,['Cancel']]);
  };
  button.onkeydown=e=>keys(e,i);
  board.append(button);
  return button;
 });
 $('size').textContent=n+' × '+n;
 $('new').setAttribute('aria-label','Choose puzzle size. '+names[n-5]+', '+n+' by '+n);
 $('level').textContent='Quilt '+quilt.number;
 save();
 render();
 if(!quilt.hearts)outOfHearts();
}
function position(i){return 'Row '+(Math.floor(i/n)+1)+', column '+(i%n+1);}
function paint(i,value){
 const b=buttons[i],state=value===1?'cat':value===2?'cross':'empty';
 if(b.dataset.state!==state){
  b.dataset.state=state;
  b.innerHTML=value===1?'<svg aria-hidden="true" viewBox="0 0 100 100"><use href="#kitten"/></svg>':
    value===2?'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 4 16 16M4 20 20 4"/></svg>':'';
 }
}
function render(note='',clue=-1,wrong=-1){
 asleep=quilt.cells.flatMap((v,i)=>v===1?[i]:[]);
 // A v9 save or its undo history can already contain an incorrect guess.
 const oldErrors=asleep.filter(i=>!puzzle.solution.includes(i));
 done=asleep.length===n&&!oldErrors.length;
 document.body.classList.toggle('finished',done);
 buttons.forEach((b,i)=>{
  paint(i,quilt.cells[i]);
  const warning=wrong===i||oldErrors.includes(i);
  b.classList.toggle('clue',i===clue);
  b.classList.toggle('warning',warning);
  b.setAttribute('aria-label',position(i)+', patch '+(puzzle.regions[i]+1)+', '+b.dataset.state+
    (warning?', incorrect cat':i===clue?', hint':''));
  b.setAttribute('aria-disabled',String(done||!quilt.hearts));
 });
 $('hearts').setAttribute('aria-label',quilt.hearts+' of '+fullHearts+' hearts');
 for(let i=1;i<=fullHearts;i++){
  const heart=$('heart'+i);
  heart.classList.toggle('empty',i>quilt.hearts);
  heart.classList.toggle('lost',wrong>=0&&i===quilt.hearts+1);
 }
 $('count').textContent=(asleep.length-oldErrors.length)+' / '+n;
 $('count').setAttribute('aria-label',(asleep.length-oldErrors.length)+' of '+n+' cats');
 $('next').hidden=!done;
 $('undo').disabled=!quilt.hearts||!quilt.history.length;
 $('hint').disabled=done||!quilt.hearts;
 $('reset').disabled=!quilt.hearts||!quilt.cells.some(Boolean);
 const message=done?'All tucked in! Every cat has its own patch.':
  !quilt.hearts?'No hearts left.':
  wrong>=0?'No cat here. '+(quilt.hearts===1?'One heart left.':quilt.hearts+' hearts left.'):
  oldErrors.length?'Double-tap the cats outlined in red to remove them.':
  note||'One cat per row, column and patch. No touching, even diagonally.';
 $('note').classList.toggle('error',wrong>=0||oldErrors.length>0);
 $('note').textContent=message+(stored?'':' Progress may not be saved.');
}
function commit(cells,note){
 const found=cells.some((value,i)=>value===1&&quilt.cells[i]!==1);
 quilt.history.push(quilt.cells);
 if(quilt.history.length>80)quilt.history.shift();
 quilt.cells=cells;
 save();render(note);
 globalThis.canopySound?.play(done?'win':found?'pair':'tick');
}
function mark(i){
 if(done||quilt.cells[i]===1)return;
 const next=quilt.cells.slice();
 next[i]=next[i]===2?0:2;
 commit(next);
}
function cat(i){
 if(done||!quilt.hearts)return;
 if(quilt.cells[i]!==1&&!puzzle.solution.includes(i)){
  // Only a placement can cost a heart. Undo stores marks, never hearts.
  quilt.hearts--;
  save();
  globalThis.canopySound?.play('error');
  render('',-1,i);
  if(!quilt.hearts)outOfHearts();
  return;
 }
 const next=quilt.cells.slice();
 next[i]=next[i]===1?0:1;
 commit(next);
}

// Delay only a lone tap. The next distinct tap settles it immediately, so
// fast marking never loses a square or leaves a stray undo step for a cat.
function flushTap(apply=true){
 if(!pending)return;
 const {i,timer}=pending;
 clearTimeout(timer);
 pending=null;
 buttons[i].classList.toggle('primed',false);
 if(apply)mark(i);
}
function queueTap(i){
 buttons[i].classList.toggle('primed',true);
 pending={i,timer:setTimeout(()=>flushTap(),330)};
 if(quilt.cells[i]!==1){
  $('undo').disabled=false;
  $('reset').disabled=false;
 }
}
function squareAt(e,r){
 const x=Math.min(n-1,Math.max(0,Math.floor((e.clientX-r.left)*n/r.width)));
 const y=Math.min(n-1,Math.max(0,Math.floor((e.clientY-r.top)*n/r.height)));
 return y*n+x;
}
board.addEventListener('pointerdown',e=>{
 if(done||!quilt.hearts||modal.open||gesture||e.button!==0||e.isPrimary===false)return;
 const box=board.getBoundingClientRect();
 const bx=board.clientLeft||0,by=board.clientTop||0;
 const r={left:box.left+bx,top:box.top+by,width:box.width-2*bx,height:box.height-2*by};
 if(r.width<=0||r.height<=0)return;
 e.preventDefault();
 const i=squareAt(e,r),double=pending?.i===i;
 flushTap(!double);
 board.setPointerCapture(e.pointerId);
 gesture={pointer:e.pointerId,r,i,double,x:e.clientX,y:e.clientY,last:i};
 buttons[i].classList.toggle('primed',true);
});
function drag(e){
 const g=gesture;
 if(!g||g.pointer!==e.pointerId)return;
 let dest=squareAt(e,g.r);
 const dx=Math.abs(e.clientX-g.x),dy=Math.abs(e.clientY-g.y);
 if(!g.preview){
  if(dest===g.i||Math.max(dx,dy)<Math.min(9,g.r.width/n*.26))return;
  g.axis=dx>=dy*1.6?'row':dy>=dx*1.6?'column':'free';
  g.preview=quilt.cells.slice();
  buttons[g.i].classList.toggle('primed',false);
 }
 if(g.axis==='row')dest=g.i-g.i%n+dest%n;
 if(g.axis==='column')dest=dest-dest%n+g.i%n;
 const x=g.last%n,y=Math.floor(g.last/n);
 const sx=dest%n-x,sy=Math.floor(dest/n)-y;
 const span=Math.max(Math.abs(sx),Math.abs(sy));
 if(!span)return;
 // Sparse touch events can jump several squares on a phone. Fill the
 // whole segment, locking straight sweeps to the starting row or column.
 for(let k=0;k<=span;k++){
  const i=Math.round(y+k*sy/span)*n+Math.round(x+k*sx/span);
  if(g.preview[i]!==0)continue;
  g.preview[i]=2;
  paint(i,2);
  g.changed=true;
 }
 g.last=dest;
}
board.addEventListener('pointermove',drag);
board.addEventListener('pointerup',e=>{
 if(!gesture||gesture.pointer!==e.pointerId)return;
 drag(e);
 const g=gesture;
 gesture=null;
 buttons[g.i].classList.toggle('primed',false);
 if(g.preview){
  if(g.changed)commit(g.preview);
  else render();
 }else if(g.double)cat(g.i);
 else queueTap(g.i);
});
function cancel(e){
 if(!gesture||(e&&gesture.pointer!==e.pointerId))return;
 buttons[gesture.i].classList.toggle('primed',false);
 gesture=null;
 render();
}
for(const type of ['pointercancel','lostpointercapture'])board.addEventListener(type,cancel);
function suspend(){cancel();flushTap();}
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();});
window.addEventListener('pagehide',suspend);
// Safari can restore this page after the player left via the loss dialog.
window.addEventListener('pageshow',()=>{if(!quilt.hearts&&!modal.open)outOfHearts();});

function hint(){
 if(done)return;
 const wrong=asleep.find(i=>!puzzle.solution.includes(i));
 const crossed=puzzle.solution.find(i=>quilt.cells[i]===2);
 let target=wrong??crossed;
 if(target===undefined){
  const possible=puzzle.regions.map((_,i)=>!quilt.cells[i]&&!asleep.some(a=>conflict(a,i,puzzle)));
  const count=i=>puzzle.regions.filter((patch,j)=>patch===puzzle.regions[i]&&possible[j]).length;
  target=puzzle.solution.filter(i=>!quilt.cells[i]).sort((a,b)=>count(a)-count(b))[0];
 }
 const action=wrong!==undefined?'Remove this cat.':'Double-tap here for a cat.';
 render(position(target)+'. '+action,target);
 focus(target);
}
function focus(i){
 buttons.forEach((b,j)=>b.tabIndex=i===j?0:-1);
 buttons[i].focus({preventScroll:true});
}
function keys(e,i){
 if(e.altKey||e.ctrlKey||e.metaKey||!quilt.hearts||modal.open||gesture)return;
 const dest={ArrowLeft:i%n?i-1:i,ArrowRight:i%n<n-1?i+1:i,ArrowUp:i>=n?i-n:i,ArrowDown:i<n*(n-1)?i+n:i}[e.key];
 if(dest!==undefined){e.preventDefault();flushTap();focus(dest);return;}
 const key=e.key.toLowerCase();
 if(['c','x','enter',' '].includes(key)){
  e.preventDefault();
  if(e.repeat)return;
  flushTap();
  if(key==='x'||key===' ')mark(i);else cat(i);
 }
}
function show(title,text,actions){
 const choosing=title==='Choose a quilt';
 $('sheet').classList.toggle('sizes',choosing);
 $('sheet').innerHTML='<h2 id="heading">'+title+'</h2><p>'+text+'</p>';
 actions.forEach(([label,action],i)=>{
  const b=document.createElement('button');
  b.textContent=label;
  if(choosing&&i<sizes.length){
   b.className='sizeChoice';
   b.setAttribute('aria-pressed',String(n===sizes[i]));
  }else if(!i)b.className='primary';
  b.onclick=()=>{modal.close();action?.();};
  $('sheet').append(b);
 });
 modal.showModal();
 modal.scrollTop=0;
}
function advance(){
 data.quilts[n]=fresh(n,quilt.number+1,quilt.seed);
 select(n);
 focus(0);
}
function outOfHearts(){
 show('Out of hearts','Three wrong guesses. Try quilt '+quilt.number+' again with a clear board and three hearts.',[
  ['Try again',()=>{
   Object.assign(quilt,attempt(n));
   save();render('Same quilt, fresh start.');focus(0);
  }],
  ['Back to Canopy',()=>location.assign('./')]
 ]);
}
modal.oncancel=e=>{if(!quilt.hearts)e.preventDefault();};
function control(id,action){
 $(id).onclick=()=>{if(!gesture&&quilt.hearts&&!modal.open){flushTap();action();}};
}
control('new',()=>show('Choose a quilt','Each size saves its own puzzle.',[
 ...sizes.map((size,i)=>[names[i]+'\n'+size+' × '+size,()=>select(size)]),
 ...(done?[]:[['Skip this quilt',()=>show('Skip quilt '+quilt.number+'?','A new puzzle will replace this one.',[['Keep playing'],['Skip quilt',advance]])]]),
 ['Cancel']
]));
control('help',()=>show('How to play',
 '<b>Place one cat in every row, column and coloured patch.</b> Cats cannot touch, even corner to corner.</p>'+
 '<p><b>Tap</b> to add or remove a cross. <b>Swipe</b> to cross out several squares. Swiping leaves cats in place. Undo reverses a whole swipe.</p>'+
 '<p><b>Double-tap</b> to place or remove a cat. Each wrong placement costs one of your <b>three hearts</b> and outlines that square in red. Lose all three and you’ll start the same quilt again.</p>'+
 '<p>Crosses and removing cats are free. Undo and Reset keep your remaining hearts.</p>'+
 '<p>Choose the size above the quilt to switch puzzles. With a keyboard, use the arrows to move, C for cat and X for cross.',[['Got it']]));
control('reset',()=>show('Clear this quilt?','Remove your cats and crosses. Your remaining hearts stay the same.',[
 ['Keep playing'],['Clear quilt',()=>commit(blank(n),'Quilt cleared. Undo can bring your cats back.')]
]));
control('undo',()=>{
 if(!quilt.history.length)return;
 quilt.cells=quilt.history.pop();
 save();render('Last move undone.');
});
control('hint',hint);
control('next',()=>{if(done)advance();});
select(data.size);
