import {settings} from './alibi-cases.js';
import {puzzle,pairs,bookSize,maxCase,describe,evidence,leadText,fresh,valid,shown,markCell,accused,hint,address} from './alibi-engine.js';

const $=id=>document.getElementById(id);
const modal=$('modal'),sheet=$('sheet'),key='canopy.alibi.v1';
const sound=(event,n)=>globalThis.canopySound?.play(event,n);
const labels=['Suspect','Place','Item'];
const tick='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 12 5 5L20 5"/></svg>';
const cross='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></svg>';
let p,s,flag=-1,cells=[],files={current:1,games:{}};
const legal=k=>Number.isSafeInteger(k)&&k>0&&k<=maxCase;
try{
 const saved=JSON.parse(localStorage.getItem(key));
 if(legal(saved?.current)&&saved.games&&typeof saved.games==='object'&&!Array.isArray(saved.games))files=saved;
}catch{}
function save(){
 files.games[p.number]=s;
 try{localStorage.setItem(key,JSON.stringify(files));$('storage').hidden=true;}
 catch{$('storage').hidden=false;}
}
function panel(title,markup){
 $('heading').textContent=title;
 sheet.innerHTML=markup;
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
}
$('close').onclick=()=>modal.close();
function openCase(number){
 if(!legal(number))return;
 if(modal.open)modal.close();
 files.current=number;
 p=puzzle(number);s=valid(p,files.games[number])?files.games[number]:fresh(p);
 flag=-1;
 $('number').textContent=String(number).padStart(2,'0');
 $('title').textContent=p.title;
 $('intro').textContent=p.intro;
 $('lead').textContent=leadText(p);
 $('liar').hidden=!p.witnesses;
 $('list').textContent='All '+p.clues.length+' clues';
 $('clues').scrollTop=0;
 fillClues($('clues'));build();save();
}
function fillClues(el){
 el.replaceChildren();
 p.clues.forEach((c,i)=>{
  const b=document.createElement('button');
  b.className='fact';
  b.innerHTML='<small>'+(i+1)+'</small><span>'+evidence(p,c)+'</span>';
  b.setAttribute('aria-pressed',String(s.crossed.includes(i)));
  b.onclick=()=>{
   if(s.crossed.includes(i))s.crossed=s.crossed.filter(n=>n!==i);
   else s.crossed.push(i);
   for(const list of [$('clues'),$('full')])list?.children[i]?.setAttribute('aria-pressed',String(s.crossed.includes(i)));
   save();sound('tick');
  };
  el.append(b);
 });
}
$('list').onclick=()=>{
 panel('Evidence','<p><strong>'+leadText(p)+'</strong></p>'+(p.witnesses?'<p>'+$('liar').textContent+'</p>':'')+
  '<p>Tap a clue to cross it off or bring it back.</p><div id="full"></div><button class="gold" id="back">Back to grid</button>');
 fillClues($('full'));$('back').onclick=()=>modal.close();
};
function build(){
 const [a,b]=pairs[s.grid],rows=p.sets[a],cols=p.sets[b];
 pairs.forEach((_,i)=>$('tab'+i).setAttribute('aria-pressed',String(i===s.grid)));
 let markup='<table class="'+(p.n===4?'four':'three')+'" aria-label="'+labels[a]+' and '+labels[b]+'"><thead><tr><th>'+labels[a]+'</th>'+
  cols.map(v=>'<th scope="col"><span>'+v+'</span></th>').join('')+'</tr></thead><tbody>';
 cells=[];
 for(let i=0;i<p.n;i++){
  markup+='<tr><th scope="row">'+rows[i]+'</th>';
  for(let j=0;j<p.n;j++){
   const k=s.grid*p.n*p.n+i*p.n+j;cells.push(k);
   markup+='<td><button id="cell'+k+'"></button></td>';
  }
  markup+='</tr>';
 }
 $('board').innerHTML=markup+'</tbody></table>';
 for(const k of cells)$('cell'+k).onclick=()=>{
  if(s.solved)return;
  flag=-1;
  if(!markCell(p,s,k)){
   paint('Clear the tick in this row or column first.');return;
  }
  sound(s.marks[k]===1?'pair':s.marks[k]?'tick':'undo');save();paint();
 };
 paint();
}
function paint(message){
 const marks=s.solved?p.solution:shown(p,s);
 for(const k of cells){
  const b=$('cell'+k),v=marks[k],auto=!s.solved&&v&&!s.marks[k];
  b.className=(auto?'implied':v===1?'yes':'')+(flag===k?' flag':'');
  b.disabled=s.solved;
  b.setAttribute('aria-label',describe(p,k)+'. '+(auto?'Ruled out by a tick':v===1?'Confirmed':v?'Ruled out':'Unknown'));
  b.innerHTML=v===1?tick:v?cross:'';
 }
 $('undo').disabled=s.solved||!s.history.length;
 $('hint').disabled=s.solved;
 $('accuse').textContent=s.solved?'Solution':'Accuse';
 $('note').textContent=message||(s.solved?'Case closed. Review the solution or play on.':'Tap once for ×, twice for ✓, again to clear.');
}
pairs.forEach((_,i)=>$('tab'+i).onclick=()=>{
 flag=-1;s.grid=i;build();save();sound('tick',i);
});
$('undo').onclick=()=>{
 if(s.solved||!s.history.length)return;
 const previous=s.history.pop(),k=s.marks.findIndex((v,i)=>previous[i]!==v);
 if(k!==-1)s.grid=address(p.n,k)[0];
 flag=-1;s.marks=previous;build();save();sound('undo');
};
$('hint').onclick=()=>{
 if(s.solved)return;
 const tip=hint(p,s);flag=tip.k;
 if(flag>=0){
  s.hints++;s.grid=address(p.n,flag)[0];build();save();
 }
 sound('bonus');paint(tip.text);
};
function selectCase(){
 const solved=Object.values(files.games).filter(g=>g?.solved).length;
 const chapter=Math.floor((p.number-1)/bookSize);
 function page(i){
  const start=i*bookSize;
  const cases=settings.map((c,j)=>{
   const k=start+j+1;
   if(!legal(k))return '';
   const existing=files.games[k];
   return '<button class="case" id="case'+j+'" aria-current="'+(p.number===k)+'"><span>'+k+'</span>'+c.title+
    '<small>'+(existing?.solved?'Solved':existing?'Open':k<3?'Intro':k<5?'Either/or':k<10?'Four':'')+'</small></button>';
  }).join('');
  panel('Casebook','<p>'+solved+' solved · Book '+(i+1)+'</p><p>'+(i?'New evidence and solutions revisit the original settings.':'Start with the first file. Later cases introduce trickier clues and witness statements.')+'</p>'+
   cases+(start>0?'<button class="wide" id="previous">Previous book</button>':'')+
   (legal(start+bookSize+1)?'<button class="gold" id="more">Next book</button>':''));
  settings.forEach((_,j)=>{const b=$('case'+j);if(b)b.onclick=()=>openCase(start+j+1);});
  if($('more'))$('more').onclick=()=>page(i+1);
  if($('previous'))$('previous').onclick=()=>page(i-1);
 }
 page(chapter);
}
$('cases').onclick=selectCase;
function verdict(){
 const [a,b,c]=p.answer;
 const witnessNotes=p.clues.filter(c=>c.kind==='witness').map(c=>p.sets[0][c.speaker]+(c.speaker===a?' lied.':' told the truth.')).join(' ');
 panel('Case closed','<p><strong>'+p.sets[0][a]+'</strong> was in the <strong>'+p.sets[1][b].toLowerCase()+'</strong> with the <strong>'+p.sets[2][c].toLowerCase()+'</strong>.</p>'+
  '<p>'+p.reveal+'</p>'+(witnessNotes?'<p>'+witnessNotes+'</p>':'')+
  '<h3>Reconstruction</h3><ol>'+p.sets[0].map((name,i)=>{
   const room=p.sets[1].find((_,j)=>p.solution[i*p.n+j]===1);
   const item=p.sets[2].find((_,j)=>p.solution[p.n*p.n+i*p.n+j]===1);
   return '<li>'+[name,room,item].join(' · ')+'</li>';
  }).join('')+'</ol><p>'+(s.wrong+1)+' accusation'+(s.wrong?'s':'')+' · '+s.hints+' hint'+(s.hints===1?'':'s')+'</p>'+
  '<button class="gold" id="next">'+(p.number===maxCase?'Casebook':'Next case')+'</button>');
 $('next').onclick=()=>p.number===maxCase?selectCase():openCase(p.number+1);
}
function accuse(){
 if(s.solved){verdict();return;}
 panel('Make your case','<p>'+leadText(p)+' Who was it, where were they and what did they carry?</p>'+
  p.sets.map((names,i)=>'<h3>'+labels[i]+'</h3><div class="choices">'+
   names.map((name,j)=>'<button id="pick'+i+j+'">'+name+'</button>').join('')+'</div>').join('')+
  '<p id="feedback" role="status"></p><button class="gold" id="submit">Submit accusation</button>');
 function chosen(){
  p.sets.forEach((names,i)=>names.forEach((_,j)=>$('pick'+i+j).setAttribute('aria-pressed',String(s.guess[i]===j))));
  $('submit').disabled=s.guess.includes(-1);
 }
 chosen();
 p.sets.forEach((names,i)=>names.forEach((_,j)=>$('pick'+i+j).onclick=()=>{
  s.guess[i]=j;chosen();save();sound('tick',i);
 }));
 $('submit').onclick=()=>{
  if(s.guess.includes(-1)||s.solved)return;
  if(!accused(p,s.guess)){
   s.wrong++;save();sound('error');$('feedback').textContent='The evidence rules out that combination. Review the clues and try again.';
   $('submit').disabled=true;return;
  }
  s.solved=true;s.history=[];save();sound('win');paint();verdict();
 };
}
$('accuse').onclick=accuse;
$('help').onclick=()=>{
 panel('How to investigate',
  '<p><strong>Each suspect was in a different place and carried a different item.</strong> Match all three categories to work out who fits the lead in gold.</p>'+
  '<p>Choose a grid. For example, if a clue places Ivy in the study, use Who · Where. Tap the square twice for a tick. That rules out the rest of its row and column. The small crosses follow the tick.</p>'+
  '<p>Tap once to rule a pairing out yourself, twice to confirm, or a third time to clear. Undo reverses a mark. All clues opens the full list. Tap a clue to cross it off.</p>'+
  '<p><strong>Exactly one is true</strong> means one statement in the pair is true and the other is false. When witnesses speak, only the culprit lies. All unquoted clues are reliable.</p>'+
  '<p>Accuse when you can name the suspect, place and item. Your case record counts each accusation. You can keep trying without losing notes.</p>'+
  '<button class="wide" id="wipe">Clear grid and notes</button>');
 $('wipe').disabled=s.solved;
 $('wipe').onclick=()=>{
  panel('Clear your notes?','<p>This will only clear the marks and choices for this case.</p><button id="confirm" class="gold">Clear notes</button>');
  $('confirm').onclick=()=>{
   files.games[p.number]={...fresh(p),wrong:s.wrong,hints:s.hints};openCase(p.number);
  };
 };
};
openCase(files.current);
