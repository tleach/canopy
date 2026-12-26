import {endlessModes, modePicker, skipPrompt} from './endless.js';
import {generateWind} from './wind-generator.js';
import {levels} from './wind-engine.js';

const $=id=>document.getElementById(id);
const summits=['Sunrise Pass','Amber Ridge','Cloudrest','Silver Crag','Starlight Peak','Windspire'];
const storage='canopy.wind.v1';
const dialog=$('dialog'),wheel=$('wheel');
let data={index:0,boards:{},completed:[]};
try{
 const raw=JSON.parse(localStorage.getItem(storage));
 if(raw&&Number.isInteger(raw.index)&&levels[raw.index]&&raw.boards&&typeof raw.boards==='object'&&Array.isArray(raw.completed))data=raw;
}catch{}
let board,game,slots,rack,points,targets,trail=[],pointer=null,messageTimer,winTimer;
const positions=word=>[...word.text].map((_,i)=>word.x+i*word.dx+(word.y+i*word.dy)*board.width);
const finished=()=>game.words.length===board.words.length;
const selected=()=>trail.map(i=>rack[i]).join('');
const answer=word=>board.words.find(w=>w.text===word);
function usable(b){
 if(!b||typeof b.rack!=='string'||!/^[A-Z]{5,7}$/.test(b.rack)||!Array.isArray(b.words)||b.words.length<2||b.words.length>12)return false;
 if(![b.width,b.height].every(n=>Number.isInteger(n)&&n>=2&&n<=8))return false;
 return b.words.every(w=>w&&typeof w.text==='string'&&/^[A-Z]{3,7}$/.test(w.text)
  &&Number.isInteger(w.x)&&Number.isInteger(w.y)&&w.x>=0&&w.y>=0
  &&((w.dx===0&&w.dy===1)||(w.dx===1&&w.dy===0))
  &&w.x+w.dx*(w.text.length-1)<b.width&&w.y+w.dy*(w.text.length-1)<b.height);
}
const endless=endlessModes(data,generateWind,usable);
function save(){
 if(endless.current){
  game.order=rack.join('');
  game.finished=finished();
  endless.current.progress=game;
  if(game.finished)endless.complete();
 }
 try{localStorage.setItem(storage,JSON.stringify(data));}
 catch{$('progress').textContent='Storage unavailable · playing without saves';}
}

function scrambled(text){
 const next=[...text];
 for(let i=next.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [next[i],next[j]]=[next[j],next[i]];
 }
 if(next.join('')===text)next.push(next.shift());
 return next;
}
function makeWheel(){
 points=rack.map((_,i)=>{
  const theta=i*2*Math.PI/rack.length;
  return [50+36.3*Math.sin(theta),50-36.3*Math.cos(theta)];
 });
 $('letters').replaceChildren();
 targets=rack.map((ch,i)=>{
  const b=document.createElement('button');
  b.textContent=ch;
  b.style.left=points[i][0]+'%';b.style.top=points[i][1]+'%';
  b.dataset.index=i;
  b.onclick=e=>{if(e.detail===0&&!finished())tap(i);};
  $('letters').append(b);
  return b;
 });
}
function load(index){
 clearTimeout(winTimer);clearTimeout(messageTimer);
 pointer=null;
 if(index!==undefined){
  endless.campaign();
  data.index=index;
 }
 const run=endless.current;
 board=run?run.board:levels[data.index];
 slots=new Map();
 for(const w of board.words)positions(w).forEach((id,i)=>slots.set(id,w.text[i]));
 const old=run?run.progress:data.boards[data.index];
 game={
  words:[...new Set(Array.isArray(old?.words)?old.words.filter(answer):[])],
  clues:Array.isArray(old?.clues)?old.clues.filter(n=>slots.has(n)):[],
  hints:Number.isInteger(old?.hints)?old.hints:0
 };
 if(!run)data.boards[data.index]=game;
 const order=run&&typeof old?.order==='string'?old.order:'';
 rack=[...order].sort().join('')===[...board.rack].sort().join('')?[...order]:scrambled(board.rack);
 trail=[];
 $('level').setAttribute('aria-pressed',String(!run));
 $('endless').setAttribute('aria-pressed',String(!!run));
 $('modeTitle').textContent=run?endless.label+' · '+run.round:'Endless';
 $('endless').setAttribute('aria-label',run?'Endless · '+endless.label+' · Puzzle '+run.round:'Endless play');
 makeWheel();paint();draw();save();
 if(finished())finish();
}
function filled(){
 return new Set(game.words.flatMap(text=>positions(answer(text))));
}
function paint(fresh=[]){
 const grid=$('grid'),done=filled();
 grid.style.setProperty('--cols',board.width);
 grid.style.setProperty('--rows',board.height);
 grid.replaceChildren();
 $('title').textContent=endless.current?'Summits':summits[Math.floor(data.index/6)]+' · '+(data.index+1);
 for(const [id,letter] of slots){
  const cell=document.createElement('div');
  const solved=done.has(id),hint=game.clues.includes(id);
  cell.className='cell'+(solved?' filled':hint?' clue':'')+(fresh.includes(id)?' new':'');
  cell.style.gridColumn=id%board.width+1;
  cell.style.gridRow=Math.floor(id/board.width)+1;
  if(solved||hint)cell.textContent=letter;
  grid.append(cell);
 }
 $('progress').innerHTML=board.words.map(w=>'<i aria-hidden="true" class="'+(game.words.includes(w.text)?'done':'')+'"></i>').join('')+'<span>'+game.words.length+' / '+board.words.length+' words</span>';
 $('hint').disabled=finished();
 $('shuffle').disabled=finished();
}
function line(tip){
 const path=trail.map(i=>points[i]);
 if(tip)path.push(tip);
 $('trace').setAttribute('points',path.map(p=>p.join(',')).join(' '));
}
function draw(note=''){
 clearTimeout(messageTimer);
 targets.forEach((b,i)=>b.setAttribute('aria-pressed',trail.includes(i)));
 $('selection').classList.toggle('spelt',!!trail.length);
 $('selection').textContent=selected()||note||(finished()?'Crossword complete':'Trace letters or tap them, then tap ✓');
 $('enter').disabled=!trail.length;
 line();
 if(note)messageTimer=setTimeout(()=>draw(),1900);
}
function reveal(){
 const done=filled();
 const blanks=[...slots.keys()].filter(n=>!done.has(n)&&!game.clues.includes(n));
 if(!blanks.length)return null;
 // Prefer letters that help two unsolved words.
 const intersections=blanks.filter(n=>board.words.filter(w=>positions(w).includes(n)).length>1);
 const choices=intersections.length?intersections:blanks;
 const id=choices[Math.floor(Math.random()*choices.length)];
 game.clues.push(id);
 return id;
}
function submit(){
 if(!trail.length||finished())return;
 const text=selected(),word=answer(text);
 trail=[];
 if(!word||game.words.includes(text))globalThis.canopySound?.play('error');
 if(!word){draw(text.length<3?'Use at least three letters':text+' isn’t in this crossword');return;}
 if(game.words.includes(text)){draw(text+' is already filled in');return;}
 game.words.push(text);
 const fresh=positions(word);
 let note=text+' fits!';
 if(text.length>=4&&!finished()){
  const id=reveal();
  if(id!==null){fresh.push(id);note='Tailwind! A free letter for '+text;}
 }
 if(!endless.current&&finished()&&!data.completed.includes(data.index))data.completed.push(data.index);
 paint(fresh);save();draw(note);
 globalThis.canopySound?.play(finished()?'win':text.length>=4?'bonus':'pair');
 if(finished())winTimer=setTimeout(finish,600);
}
function tap(i){
 if(trail.includes(i))trail=trail.slice(0,trail.indexOf(i));
 else {trail.push(i);globalThis.canopySound?.play('tick',trail.length-1);}
 draw();
}
function locationOf(e){
 const r=wheel.getBoundingClientRect();
 return [(e.clientX-r.left)*100/r.width,(e.clientY-r.top)*100/r.height];
}
function traceTo(p){
 const i=points.findIndex(([x,y])=>Math.hypot(p[0]-x,p[1]-y)<11.8);
 if(i===-1||i===trail.at(-1))return;
 if(i===trail.at(-2))trail.pop();
 else if(!trail.includes(i)){trail.push(i);globalThis.canopySound?.play('tick',trail.length-1);}
 draw();
}
function drag(e){
 const p=locationOf(e),start=pointer.last;
 if(!pointer.moved&&Math.hypot(start[0]-p[0],start[1]-p[1])<5)return;
 if(!pointer.moved){
  pointer.moved=true;
  trail=[pointer.index];draw();
 }
 // Sample between touch events so a quick swipe can cross several letters.
 const steps=Math.ceil(Math.hypot(p[0]-start[0],p[1]-start[1])/4);
 for(let i=1;i<=steps;i++)traceTo(start.map((a,j)=>a+(p[j]-a)*i/steps));
 pointer.last=p;line(p);
}
wheel.addEventListener('pointerdown',e=>{
 const index=e.target.dataset.index;
 if(index===undefined||pointer||finished()||e.button!==0)return;
 e.preventDefault();
 pointer={id:e.pointerId,index:Number(index),last:locationOf(e),moved:false};
 wheel.setPointerCapture(e.pointerId);
});
wheel.addEventListener('pointermove',e=>{if(pointer?.id===e.pointerId)drag(e);});
wheel.addEventListener('pointerup',e=>{
 if(pointer?.id!==e.pointerId)return;
 drag(e);
 const {index,moved}=pointer;
 pointer=null;
 if(moved)submit();
 else tap(index);
});
function cancel(e){
 if(pointer?.id===e.pointerId){pointer=null;trail=[];draw();}
}
wheel.addEventListener('pointercancel',cancel);
wheel.addEventListener('lostpointercapture',cancel);
$('enter').onclick=submit;
$('shuffle').onclick=()=>{
 if(pointer)return;
 trail=[];rack=scrambled(rack.join(''));makeWheel();draw();save();
};
$('hint').onclick=()=>{
 if(pointer)return;
 trail=[];
 const hint=reveal();
 if(hint===null){draw('Trace the words shown to finish');return;}
 game.hints++;paint([hint]);save();draw('One letter revealed');
};
document.addEventListener('keydown',e=>{
 if(dialog.open||pointer||finished()||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
 const key=e.key.toUpperCase();
 if(key==='ENTER'&&trail.length){e.preventDefault();submit();return;}
 if(key==='BACKSPACE'||key==='ESCAPE'){
  e.preventDefault();
  if(key==='ESCAPE')trail=[];else trail.pop();
  draw();return;
 }
 if(!/^[A-Z]$/.test(key))return;
 const i=rack.findIndex((ch,n)=>ch===key&&!trail.includes(n));
 if(i!==-1)tap(i);
});
function show(html,win=false){
 $('close').hidden=win;
 $('sheet').innerHTML=html;
 dialog.scrollTop=0;
 if(!dialog.open)dialog.showModal();
}
function leave(){
 if(finished())finish();
 else dialog.close();
}
function finish(){
 const run=endless.current;
 const ended=!run&&data.index===levels.length-1;
 const title=run?'Puzzle '+run.round+' complete':ended?'Windspire reached!':(data.index+1)%6===0?'Summit reached!':'Clear skies!';
 const score=run?'<strong>'+endless.label+'</strong> · '+run.solved+' solved.':
  '<strong>'+data.completed.length+' of '+levels.length+'</strong> crosswords completed.';
 show('<h2 id="modalName">'+title+'</h2><p>You found all '+board.words.length+' words '+(game.hints?'with '+game.hints+' hint'+(game.hints===1?'':'s'):'without asking for a hint')+'.</p><p>'+score+'</p>'+
   '<button class="pill" id="next">'+(ended?'Choose a puzzle':'Next puzzle')+'</button>'+
   (ended||run?'<button class="campaignEndless" data-action="endless">'+(run?'Change difficulty':'∞ &nbsp; Endless play')+'</button>':'')+
   '<button class="pill alt" id="replay">Play again</button><a href="./" class="pill alt" style="text-align:center">Back to Canopy</a>',true);
 $('next').onclick=()=>{
  if(ended)chooseLevel();
  else if(run)nextEndless();
  else{dialog.close();load(data.index+1);}
 };
 $('replay').onclick=()=>{
  if(run)run.progress=null;
  else delete data.boards[data.index];
  dialog.close();load();
 };
}
function chooseLevel(){
 show('<h2 id="modalName">Choose a puzzle</h2><button class="campaignEndless" data-action="endless">∞ &nbsp; Endless play</button>'+summits.map((title,n)=>'<h3>'+title+'</h3><div class="stops">'+levels.slice(n*6,n*6+6).map((_,i)=>{
  const id=n*6+i,done=data.completed.includes(id);
  return '<button data-level="'+id+'" class="'+(done?'done':'')+'" aria-label="Puzzle '+(id+1)+(done?', completed':'')+'" aria-current="'+(data.index===id)+'">'+(id+1)+'</button>';
 }).join('')+'</div>').join(''));
}
function pickMode(){
 if(!pointer&&(!finished()||dialog.open))show(modePicker(data.endless,'wind','modalName',finished()));
}
function nextEndless(){
 endless.next();
 dialog.close();
 load();
}
$('sheet').onclick=e=>{
 const b=e.target.closest?.('button')||e.target;
 const {level,difficulty,action}=b.dataset;
 if(level!==undefined){
  const index=Number(level);
  if(data.boards[index]?.words?.length===levels[index].words.length)delete data.boards[index];
  dialog.close();load(index);
 }else if(difficulty){
  endless.select(difficulty,!!data.endless.runs[difficulty]?.progress?.finished);
  dialog.close();load();
 }else if(action==='endless')pickMode();
 else if(action==='skip'&&endless.current)show(skipPrompt('modalName',endless.current));
 else if(action==='new')nextEndless();
 else if(action==='cancel')leave();
};
$('level').onclick=()=>{if(!pointer&&!finished())chooseLevel();};
$('endless').onclick=pickMode;
$('close').onclick=leave;
dialog.oncancel=e=>{e.preventDefault();leave();};
$('help').onclick=()=>{
 if(pointer||finished())return;
 show('<h2 id="modalName">How to play</h2><p>Trace a word around the wheel and lift your finger to try it in the crossword. Slide back a letter to undo. Use each letter once per word.</p><p>You can also tap letters in order, then tap the centre checkmark. Tap a selected letter to undo back to it. On a keyboard use Enter and Backspace.</p><p><strong>Catch a tailwind.</strong> Finding a word of four letters or more reveals a bonus letter if there’s space. Trace a word to claim it even if every letter is showing.</p><p>Shuffle the wheel or take a hint whenever you like. Tap Endless for fresh puzzles offline. Tap the summit name to return to the original puzzles.</p><button class="pill" id="got">Got it</button>');
 $('got').onclick=leave;
};
load();
