import {generate,conflict} from './cats-engine.js';

const $=id=>document.getElementById(id);
const board=$('board'),modal=$('modal'),key='canopy.cats.v1';
const patches=['#ffafbb','#95dfcf','#ffdc86','#bcb7fa','#ffb17c','#94cdfb','#c4e694','#efa9e4'];
const sizes=[5,6,7,8],names=['Easy','Medium','Hard','Expert'];
const blank=n=>Array(n*n).fill(0);
const seed=()=>Math.floor(2147483646*Math.random())+1;
function fresh(n,number=1,previous=0){
 const value=seed();
 return {number,seed:value===previous?value+1:value,cells:blank(n),history:[]};
}
function valid(quilt,n){
 const validBoard=list=>Array.isArray(list)&&list.length===n*n&&list.every(v=>[0,1,2].includes(v));
 return Number.isSafeInteger(quilt?.number)&&quilt.number>0&&Number.isInteger(quilt.seed)&&quilt.seed>0&&quilt.seed<=2147483647&&
   validBoard(quilt.cells)&&Array.isArray(quilt.history)&&quilt.history.length<=80&&quilt.history.every(validBoard);
}
let raw;
try{raw=JSON.parse(localStorage.getItem(key));}catch{}
const data={size:sizes.includes(raw?.size)?raw.size:5,light:raw?.light!==false,quilts:{}};
for(const n of sizes)if(valid(raw?.quilts?.[n],n))data.quilts[n]=raw.quilts[n];
let n,puzzle,quilt,buttons,asleep,done,mode=1,stored=true;
function save(){
 try{localStorage.setItem(key,JSON.stringify(data));stored=true;}catch{stored=false;}
}
function select(size){
 n=data.size=size;
 quilt=data.quilts[n]??=fresh(n);
 puzzle=generate(n,quilt.seed);
 mode=1;
 board.replaceChildren();
 board.style.setProperty('--n',n);
 buttons=puzzle.regions.map((patch,i)=>{
  const button=document.createElement('button');
  button.className='square';
  button.tabIndex=i? -1:0;
  button.style.setProperty('--patch',patches[patch]);
  const edge=(inside,j)=>inside&&puzzle.regions[j]!==patch?'1.7px':'0';
  button.style.borderWidth=[edge(i>=n,i-n),edge(i%n<n-1,i+1),edge(i<n*(n-1),i+n),edge(i%n>0,i-1)].join(' ');
  button.onclick=()=>play(i,mode);
  button.onkeydown=e=>keys(e,i);
  board.append(button);
  return button;
 });
 $('size').textContent=n+' × '+n;
 $('new').setAttribute('aria-label','Choose puzzle size. '+names[n-5]+', '+n+' by '+n);
 $('level').textContent='Quilt '+quilt.number;
 save();
 render();
}
function position(i){return 'Row '+(Math.floor(i/n)+1)+', column '+(i%n+1);}
function render(note='',clue=-1,warnings=[]){
 asleep=quilt.cells.flatMap((v,i)=>v===1?[i]:[]);
 done=asleep.length===n&&puzzle.solution.every(i=>quilt.cells[i]===1);
 document.body.classList.toggle('finished',done);
 buttons.forEach((b,i)=>{
  const value=quilt.cells[i],blocked=data.light&&asleep.some(a=>conflict(a,i,puzzle));
  const state=value===1?'cat':value===2?'cross':blocked?'blocked':'empty';
  if(b.dataset.state!==state){
   b.dataset.state=state;
   b.innerHTML=value===1?'<svg aria-hidden="true" viewBox="0 0 100 100"><use href="#kitten"/></svg>':
    value===2?'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 4 16 16M4 20 20 4"/></svg>':'';
  }
  b.classList.toggle('clue',i===clue);
  b.classList.toggle('warning',warnings.includes(i));
  b.setAttribute('aria-label',position(i)+', patch '+(puzzle.regions[i]+1)+', '+state+(i===clue?', hint':''));
  b.setAttribute('aria-disabled',String(done));
 });
 $('count').textContent=asleep.length+' / '+n;
 $('count').setAttribute('aria-label',asleep.length+' of '+n+' cats');
 $('cat').setAttribute('aria-pressed',String(mode===1));
 $('mark').setAttribute('aria-pressed',String(mode===2));
 $('light').setAttribute('aria-pressed',String(data.light));
 $('next').hidden=!done;
 $('undo').disabled=!quilt.history.length;
 $('hint').disabled=done;
 $('reset').disabled=!quilt.cells.some(Boolean);
 const message=done?'All tucked in! Every cat has its own patch.':note||
  (mode===2?'Tap to add or remove a cross.':'One cat per row, column and patch. No touching, even diagonally.');
 $('note').textContent=message+(stored?'':' Progress may not be saved.');
}
function commit(cells,note){
 quilt.history.push(quilt.cells);
 if(quilt.history.length>80)quilt.history.shift();
 quilt.cells=cells;
 save();render(note);
}
function play(i,tool){
 if(done||modal.open)return;
 const next=quilt.cells.slice();
 if(next[i]===1||next[i]===tool)next[i]=0;
 else if(tool===1){
  const blocks=asleep.filter(a=>conflict(i,a,puzzle));
  if(blocks.length){
   const j=blocks[0];
   const why=Math.floor(j/n)===Math.floor(i/n)?'Each row gets one cat.':
    j%n===i%n?'Each column gets one cat.':
    puzzle.regions[i]===puzzle.regions[j]?'Each patch gets one cat.':'Cats cannot touch corners.';
   render(why,-1,[i,...blocks]);
   return;
  }
  next[i]=1;
 }else next[i]=2;
 commit(next);
}
function hint(){
 if(done)return;
 const wrong=asleep.find(i=>!puzzle.solution.includes(i));
 const crossed=puzzle.solution.find(i=>quilt.cells[i]===2);
 let target=wrong??crossed;
 if(target===undefined){
  // Favour a forced position with the fewest unblocked cells in its patch.
  const possible=puzzle.regions.map((_,i)=>!quilt.cells[i]&&!asleep.some(a=>conflict(a,i,puzzle)));
  const count=i=>puzzle.regions.filter((patch,j)=>patch===puzzle.regions[i]&&possible[j]).length;
  target=puzzle.solution.filter(i=>!quilt.cells[i]).sort((a,b)=>count(a)-count(b))[0];
 }
 mode=1;
 const action=wrong!==undefined?'Remove this cat.':crossed!==undefined?'Replace this cross with a cat.':'Place a cat here.';
 render(position(target)+'. '+action,target);
 focus(target);
}
function focus(i){
 buttons.forEach((b,j)=>b.tabIndex=i===j?0:-1);
 buttons[i].focus({preventScroll:true});
}
function keys(e,i){
 if(e.altKey||e.ctrlKey||e.metaKey||modal.open)return;
 const dest={ArrowLeft:i%n?i-1:i,ArrowRight:i%n<n-1?i+1:i,ArrowUp:i>=n?i-n:i,ArrowDown:i<n*(n-1)?i+n:i}[e.key];
 if(dest!==undefined){e.preventDefault();focus(dest);}
 if(e.key.toLowerCase()==='x')play(i,2);
 if(e.key.toLowerCase()==='c')play(i,1);
}
function show(title,text,actions){
 $('sheet').innerHTML='<h2 id="heading">'+title+'</h2><p>'+text+'</p>';
 actions.forEach(([label,action],i)=>{
  const b=document.createElement('button');
  b.textContent=label;
  if(!i)b.className='primary';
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
$('new').onclick=()=>show('Choose a quilt','Each size saves its own puzzle.',[
 ...sizes.map((size,i)=>[names[i]+' · '+size+' × '+size+(size===n?' · Current':''),()=>select(size)]),
 ...(done?[]:[['Skip this quilt',()=>show('Skip quilt '+quilt.number+'?','A new puzzle will replace this one.',[['Keep playing'],['Skip quilt',advance]])]]),
 ['Cancel']
]);
$('help').onclick=()=>show('How to play',
 '<b>Place one cat in every row, column and coloured patch.</b> Cats cannot touch, even corner to corner.</p>'+
 '<p>Tap a square to place a cat or tap a cat to remove it. Select <b>Cross</b> to rule out squares by hand. Use <b>Cat</b> to place cats again.</p>'+
 '<p><b>Moonlight</b> dots the squares blocked by your cats. Tap it to turn it off. A red outline shows a clash. <b>Hint</b> helps you undo a mistake or find a safe place.</p>'+
 '<p>Tap the size above the quilt to switch puzzles. With a keyboard, use arrow keys to move, C for cat and X for cross.',[['Got it']]);
$('reset').onclick=()=>show('Clear this quilt?','Remove your cats and crosses without changing the puzzle.',[
 ['Keep playing'],['Clear quilt',()=>{mode=1;commit(blank(n),'Quilt cleared. Undo can bring your cats back.');}]
]);
$('undo').onclick=()=>{
 if(!quilt.history.length)return;
 quilt.cells=quilt.history.pop();
 save();render('Last move undone.');
};
$('cat').onclick=()=>{mode=1;render('Tap to place or remove a cat.');};
$('mark').onclick=()=>{mode=2;render();};
$('light').onclick=()=>{
 data.light=!data.light;
 save();render(data.light?'Moonlight marks blocked squares with dots.':'Moonlight off. Your crosses stay in place.');
};
$('hint').onclick=hint;
$('next').onclick=()=>{if(done)advance();};
select(data.size);
