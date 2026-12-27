import {$,sheet,readSave,writeSave} from './tabletop.js';
import {generate,valid,names,sizes,segment,locate} from './fern-engine.js';
const board=$('board'),ink=$('ink'),modal=$('modal');
const colours=['#ffbc4c','#60ccca','#f69cbe','#9ad66d','#b79cef','#8fc7ff','#ff936c','#ddd365','#8ddda5','#efa6e7'];
const sound=(event,n)=>globalThis.canopySound?.play(event,n);
let game=readSave('fern');
if(!valid(game))game=generate();
let last=null,gesture=null,anchor=null,hintCell=null;
const done=()=>game.found.every(Boolean);
const save=()=>writeSave('fern',game);
function clock(){
 const now=performance.now();
 if(last!==null)game.ms+=Math.max(0,now-last);
 last=game.started&&!done()&&!document.hidden&&!modal.open?now:null;
 const seconds=Math.floor(game.ms/1000);
 $('time').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
function mark(path,colour){
 if(!path?.length)return '';
 const point=(k,i)=>' x'+i+'="'+(k%game.n+.5)+'" y'+i+'="'+(Math.floor(k/game.n)+.5)+'"';
 return '<line'+point(path[0],1)+point(path.at(-1),2)+' stroke="'+colour+'"/>';
}
function paint(path){
 ink.innerHTML=game.found.map((p,i)=>mark(p,colours[i])).join('')+
  (hintCell!==null?mark([hintCell],'#ffac34'):'')+mark(path||(anchor===null?[]:[anchor]),'#41d1ac');
}
function refresh(text){
 const count=game.found.filter(Boolean).length;
 $('words').innerHTML=game.words.map((word,i)=>'<span'+(game.found[i]?' class="found" style="--colour:'+colours[i]+'" aria-label="'+word+' found"':'')+'>'+word+'</span>').join('');
 $('hint').disabled=done();
 $('new').textContent=done()?'Next search':'New game';
 $('new').classList.toggle('primary',done());
 $('note').textContent=done()?'All '+count+' found in '+$('time').textContent+'!':text||(count?count+' of '+game.words.length+' found':'Swipe a word or tap both ends.');
 paint();save();
}
function start(){
 last=anchor=gesture=hintCell=null;
 $('size').textContent=game.n+' × '+game.n;
 $('theme').textContent=game.theme;
 board.style.setProperty('--n',game.n);
 ink.setAttribute('viewBox','0 0 '+game.n+' '+game.n);
 board.innerHTML=[...game.grid].map((c,k)=>'<button data-k="'+k+'" aria-label="'+c+', row '+(1+Math.floor(k/game.n))+', column '+(1+k%game.n)+'">'+c+'</button>').join('');
 clock();refresh();
}
function begin(k){
 if(!game.started){game.started=true;clock();}
 if(anchor===null){
  anchor=k;paint();sound('tick');$('note').textContent='Now tap the other end.';return;
 }
 finish(anchor,k);
}
function finish(a,b){
 const which=locate(game,a,b);
 anchor=hintCell=null;
 clock();
 if(which>=0)sound(done()?'win':'pair');
 refresh(which<0&&a!==b?'Try a straight line between the letters.':'');
}
function cell(e){
 const r=board.getBoundingClientRect();
 const x=Math.floor((e.clientX-r.left)*game.n/r.width),y=Math.floor((e.clientY-r.top)*game.n/r.height);
 return x>=0&&x<game.n&&y>=0&&y<game.n?x+game.n*y:null;
}
// Snap small finger offsets to the nearest straight line, including diagonals.
function endCell(a,b){
 if(b===null||a===b)return b;
 const n=game.n,dx=b%n-a%n,dy=Math.floor(b/n)-Math.floor(a/n);
 const angle=Math.round(Math.atan2(dy,dx)*4/Math.PI)*Math.PI/4;
 const ux=Math.round(Math.cos(angle)),uy=Math.round(Math.sin(angle));
 const len=Math.round((dx*ux+dy*uy)/(ux*ux+uy*uy));
 const x=a%n+len*ux,y=Math.floor(a/n)+len*uy;
 return x>=0&&x<n&&y>=0&&y<n?x+y*n:null;
}
board.addEventListener('pointerdown',e=>{
 const k=cell(e);
 if(done()||gesture||modal.open||k===null||e.button!==0)return;
 e.preventDefault();board.setPointerCapture(e.pointerId);
 if(!game.started){game.started=true;clock();}
 gesture={id:e.pointerId,k};paint([k]);
});
board.addEventListener('pointermove',e=>{
 if(gesture?.id!==e.pointerId)return;
 const b=endCell(gesture.k,cell(e));
 if(b===gesture.last)return;
 gesture.last=b;
 const path=segment(game.n,gesture.k,b);
 paint(path);if(path.length>1)sound('tick',path.length%6);
});
board.addEventListener('pointerup',e=>{
 if(gesture?.id!==e.pointerId)return;
 const a=gesture.k,b=endCell(a,cell(e));gesture=null;
 if(b===null){anchor=null;refresh();}
 else if(a===b)begin(a);
 else finish(a,b);
});
function cancel(){gesture=anchor=null;paint();}
for(const event of ['pointercancel','lostpointercapture'])board.addEventListener(event,e=>{if(gesture?.id===e.pointerId)cancel();});
board.onclick=e=>{if(e.detail===0&&!done()&&e.target.dataset.k!==undefined)begin(Number(e.target.dataset.k));};
$('hint').onclick=()=>{
 const i=game.found.indexOf(null);if(i<0)return;
 hintCell=game.paths[i][0];anchor=null;sound('bonus');
 refresh('Start '+game.words[i]+' at the gold letter.');
};
function next(n){
 const others=names.filter(name=>name!==game.theme);
 game=generate(n,others[Math.floor(Math.random()*others.length)]);start();
}
function open(title,copy,choices){
 cancel();sheet(title,copy,choices);clock();save();
}
$('new').onclick=()=>done()?next(game.n):open('Fresh search',['Replace this grid with a new theme?'],[['New game',()=>next(game.n)]]);
$('size').onclick=()=>open('Choose a grid',['Start a new themed search. Larger grids add more directions.'],
 sizes.map((n,i)=>[n+' × '+n+' · '+['Across and down','Add diagonals','All directions'][i],()=>next(n)]));
$('help').onclick=()=>open('Find the words',[
 'Slide from one end of a word to the other, or tap both ends. You can trace in either direction. Words can share letters.',
 'Tap the grid size to change difficulty. On 8 × 8, look across and down. On 10 × 10, check diagonals too. On 12 × 12, words can also run backwards and upwards.',
 'Hint lights the first letter. The clock starts on your first letter and pauses when you leave. Take as long as you like.'
]);
modal.addEventListener('close',clock);
document.addEventListener('visibilitychange',()=>{cancel();clock();save();});
window.addEventListener('pagehide',()=>{clock();last=null;save();});
window.addEventListener('pageshow',clock);
setInterval(clock,500);
start();
