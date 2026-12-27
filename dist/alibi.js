import {settings} from './alibi-cases.js';
import {puzzle,bookSize,maxCase,describe,evidence,leadText,fresh,valid,shown,markCell,accused,hint} from './alibi-engine.js';

const $=id=>document.getElementById(id);
const modal=$('modal'),sheet=$('sheet'),key='canopy.alibi.v1';
const sound=(event,n)=>globalThis.canopySound?.play(event,n);
const labels=['Suspect','Place','Item'];
const tick='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 12 5 5L20 5"/></svg>';
const cross='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></svg>';
let p,s,flag=-1,highlight=-1,cells=[],files={current:1,games:{}};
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
// Keep the original three square blocks in storage. The lower block
// shares place columns with the top left, so its saved indices transpose.
function build(){
 const {n,sets}=p;
 const categories=['Suspects','Places','Items'];
 const columns=[...sets[1],...sets[2]];
 const band=(cat,scope,span)=>'<th class="band cat'+cat+'" scope="'+scope+'" '+span+'="'+n+'"><span>'+categories[cat]+'</span></th>';
 const legend='<td class="legend" rowspan="'+n+'" colspan="'+n+'">'+
  '<div><span>'+cross+'1 tap</span><span>'+tick+'2 taps</span><span><i></i>3 to clear</span></div></td>';
 let markup='<table class="'+(n===4?'four':'three')+'" aria-label="Suspects, places and items">'+
  '<colgroup><col class="axis"><col class="names"></colgroup><colgroup span="'+n+'"></colgroup><colgroup span="'+n+'"></colgroup>'+
  '<thead><tr><td class="seal" colspan="2" rowspan="2" aria-hidden="true">'+
  '<svg viewBox="0 0 42 42"><circle cx="18" cy="18" r="13"/><path d="M10 18a8 8 0 0 1 8-8M27 27l11 11M29 32l3-3M35 38l3-3"/></svg></td>'+
  band(1,'colgroup','colspan')+band(2,'colgroup','colspan')+'</tr><tr>'+
  columns.map((v,j)=>'<th scope="col" id="col'+j+'" class="name'+(j%n===0?' edge':'')+'"><span>'+v+'</span></th>').join('')+'</tr></thead>';
 cells=[];highlight=-1;
 for(const cat of [0,2]){
  const lower=cat===2;
  markup+='<tbody>';
  sets[cat].forEach((name,i)=>{
   const row=lower?n+i:i;
   markup+='<tr>'+(i?'':band(cat,'rowgroup','rowspan'))+
    '<th scope="row" id="row'+row+'" class="name">'+name+'</th>';
   for(let j=0;j<(lower?n:2*n);j++){
    const k=lower?2*n*n+j*n+i:j<n?i*n+j:n*n+i*n+j-n;
    cells.push({k,row,col:j});
    markup+='<td class="box'+(j%n===0?' edge':'')+'"><button id="cell'+k+'"></button></td>';
   }
   if(lower&&!i)markup+=legend;
   markup+='</tr>';
  });
  markup+='</tbody>';
 }
 $('board').innerHTML=markup+'</table>';
 for(const {k} of cells)$('cell'+k).onclick=()=>{
  if(s.solved)return;
  flag=-1;highlight=k;
  if(!markCell(p,s,k)){
   paint('Clear the tick in this block’s row or column first.');return;
  }
  sound(s.marks[k]===1?'pair':s.marks[k]?'tick':'undo');save();paint();
 };
 paint();
}
function paint(message){
 const marks=s.solved?p.solution:shown(p,s);
 const active=cells.find(c=>c.k===(flag>=0?flag:highlight));
 for(let i=0;i<2*p.n;i++){
  for(const axis of ['row','col'])$(axis+i).setAttribute('data-lit',String(!s.solved&&active?.[axis]===i));
 }
 for(const {k} of cells){
  const b=$('cell'+k),v=marks[k],auto=!s.solved&&v&&!s.marks[k];
  b.className=(auto?'implied':v===1?'yes':'')+(flag===k?' flag':'');
  b.disabled=s.solved;
  b.setAttribute('aria-label',describe(p,k)+'. '+(auto?'Ruled out by a tick':v===1?'Confirmed':v?'Ruled out':'Unknown'));
  b.innerHTML=v===1?tick:v?cross:'';
 }
 $('undo').disabled=s.solved||!s.history.length;
 $('hint').disabled=s.solved;
 $('accuse').textContent=s.solved?'Solution':'Accuse';
 $('note').textContent=message||(s.solved?'Case closed. Review the solution or play on.':'');
}
$('undo').onclick=()=>{
 if(s.solved||!s.history.length)return;
 const previous=s.history.pop(),k=s.marks.findIndex((v,i)=>previous[i]!==v);
 highlight=k;flag=-1;s.marks=previous;paint();save();sound('undo');
};
$('hint').onclick=()=>{
 if(s.solved)return;
 const tip=hint(p,s);flag=tip.k;
 if(flag>=0){s.hints++;save();}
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
  '<p>Read across a suspect’s row to match them to a place and an item. Follow a place’s column down to match it to an item. Each block needs one tick in each row and column. Small crosses show what a tick rules out in that block.</p>'+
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
