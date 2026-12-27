import {generateSudoku,countSolutions} from './sudoku-engine.js';

const $=id=>document.getElementById(id);
const storage='canopy.sudoku.v1';
const modes={easy:'Easy',normal:'Normal',hard:'Hard'};
const dialog=$('dialog');
const range=n=>Array.from({length:n},(_,i)=>i);
const row=i=>Math.floor(i/9);
const column=i=>i%9;
const box=i=>3*Math.floor(i/27)+Math.floor(i%9/3);
const peers=range(81).map(i=>range(81).filter(j=>i!==j&&(row(i)===row(j)||column(i)===column(j)||box(i)===box(j))));
const bit=n=>1<<(n-1);
const marks=mask=>range(9).map(i=>i+1).filter(digit=>mask&bit(digit));
const filled=values=>values.filter(Boolean).length;
const validArray=(a,max)=>Array.isArray(a)&&a.length===81&&a.every(n=>Number.isInteger(n)&&n>=0&&n<=max);
const validState=(state,puzzle)=>validArray(state?.values,9)&&validArray(state.notes,511)&&
  state.values.every((n,i)=>(!puzzle[i]||n===puzzle[i])&&(!n||!state.notes[i]))&&
  Number.isInteger(state.selected)&&state.selected>=0&&state.selected<81;
function load(){
  try{
    const old=JSON.parse(localStorage.getItem(storage));
    if(!old||!Object.hasOwn(modes,old.difficulty)||!validArray(old.puzzle,9)||
       !validArray(old.solution,9)||old.solution.includes(0)||countSolutions(old.solution)!==1||
       !old.puzzle.every((n,i)=>n===0||n===old.solution[i])||!validState(old,old.puzzle))return;
    old.history=Array.isArray(old.history)?old.history.slice(-120).filter(s=>validState(s,old.puzzle)):[];
    old.hints=Number.isSafeInteger(old.hints)&&old.hints>=0?old.hints:0;
    old.pencil=old.pencil===true;
    return old;
  }catch{}
}
function fresh(difficulty){
  const {puzzle,solution}=generateSudoku(difficulty);
  return {puzzle,solution,difficulty,values:puzzle.slice(),notes:Array(81).fill(0),
    selected:puzzle.indexOf(0),pencil:false,hints:0,history:[]};
}
let game=load()||fresh('normal'),stored=true;
const won=()=>game.values.every((n,i)=>n===game.solution[i]);
const editable=()=>!game.puzzle[game.selected]&&!won();
const dirty=()=>game.notes.some(Boolean)||game.values.some((n,i)=>n!==game.puzzle[i]);
function store(){
  try{localStorage.setItem(storage,JSON.stringify(game));stored=true;}
  catch{stored=false;}
}
function select(i,focus=false){
  game.selected=i;
  redraw();
  if(focus)cells[i].focus();
}
const cells=range(81).map(i=>{
  const button=document.createElement('button');
  button.onclick=()=>select(i);
  $('grid').append(button);
  return button;
});
const keys=range(9).map(i=>{
  const button=document.createElement('button');
  button.textContent=i+1;
  button.onclick=()=>enter(i+1);
  $('numbers').append(button);
  return button;
});

function redraw(notice=''){
  store();
  const {values,selected,puzzle,notes,pencil}=game;
  const done=won(), focus=values[selected];
  const conflicts=values.map((n,i)=>n!==0&&peers[i].some(j=>values[j]===n));
  const digits=Array(10).fill(0);
  cells.forEach((cell,i)=>{
    const value=values[i];
    digits[value]++;
    const same=focus&&value===focus;
    const related=peers[selected].includes(i);
    const chosen=selected===i;
    cell.className='cell'+(related?' peer':'')+(same?' match':'')+(chosen?' chosen':'')+
      (!puzzle[i]&&value?' entered':'')+(conflicts[i]?' bad':'');
    cell.tabIndex=chosen?0:-1;
    cell.setAttribute('aria-pressed',String(chosen));
    if(notes[i]){
      cell.innerHTML='<span class="marks">'+range(9).map(j=>'<span>'+(notes[i]&bit(j+1)?j+1:'')+'</span>').join('')+'</span>';
    }else cell.textContent=value||'';
    const label=value?value+(puzzle[i]?', given':''):notes[i]?'notes '+marks(notes[i]).join(' '):'empty';
    cell.setAttribute('aria-label','Row '+(row(i)+1)+', column '+(column(i)+1)+', '+label+(conflicts[i]?', conflict':''));
  });
  keys.forEach((key,i)=>{
    const active=pencil&&!focus?notes[selected]&bit(i+1):focus===i+1;
    key.className=active?'active':digits[i+1]===9?'used':'';
    key.disabled=done;
    key.setAttribute('aria-label',(pencil?'Toggle note ':'Enter ')+(i+1));
  });
  $('difficulty').textContent=modes[game.difficulty];
  $('progress').textContent=filled(values)+' / 81';
  $('undo').disabled=done||!game.history.length;
  $('erase').disabled=!editable()||!(focus||notes[selected]);
  $('notes').disabled=done;
  $('notes').setAttribute('aria-pressed',String(pencil));
  $('hint').disabled=done;
  $('message').textContent=!stored?'Storage unavailable. Progress may be lost.':
    done?'Puzzle complete!':notice||
    (conflicts.some(Boolean)?'Check the repeated digits in red.':
      pencil?'Notes on · Tap a digit to add or remove it.':
      puzzle[selected]?'Select a blank square to enter a digit.':
      'Choose a square, then tap a digit.');
}

function remember(){
  game.history.push({values:game.values.slice(),notes:game.notes.slice(),selected:game.selected});
  if(game.history.length>120)game.history.shift();
}
function setValue(n,hint=false){
  const i=game.selected;
  if(game.values[i]===n&&!game.notes[i])return;
  remember();
  game.values[i]=n;
  game.notes[i]=0;
  if(n)for(const j of peers[i])game.notes[j]&=~bit(n);
  if(won())game.pencil=false;
  redraw(hint?'Revealed '+n+' in the selected square.':'');
  const conflict=n&&peers[i].some(j=>game.values[j]===n);
  globalThis.canopySound?.play(won()?'win':conflict?'error':!n?'tick':'move');
  if(won())celebrate();
}
function enter(n){
  if(won())return;
  if(!editable()){redraw('This digit is given. Choose another square.');return;}
  if(game.pencil){
    const i=game.selected;
    if(game.values[i]){redraw('Clear this square before adding notes.');return;}
    remember();
    game.notes[i]^=bit(n);
    globalThis.canopySound?.play('tick',2);
    redraw();
  }else setValue(n);
}
$('erase').onclick=()=>{if(editable())setValue(0);};
$('notes').onclick=()=>{if(!won()){game.pencil=!game.pencil;redraw();}};
$('undo').onclick=()=>{
  if(won()||!game.history.length)return;
  // Hints already seen still count after undo.
  const {values,notes,selected}=game.history.pop();
  Object.assign(game,{values,notes,selected});
  redraw();
};
$('hint').onclick=()=>{
  if(won())return;
  if(game.values[game.selected]===game.solution[game.selected]){
    const wrong=game.values.findIndex((v,i)=>v&&v!==game.solution[i]);
    game.selected=wrong<0?game.values.indexOf(0):wrong;
  }
  game.hints++;
  setValue(game.solution[game.selected],true);
};

function show(title,contents){
  $('sheet').innerHTML='<h2 id="modalName">'+title+'</h2>'+contents;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
function begin(difficulty){
  dialog.close();
  game=fresh(difficulty);
  redraw();
}
function choose(){
  const replace=!won()&&dirty();
  show('New puzzle','<p>Each puzzle is made on this device with one possible solution.</p>'+
    Object.keys(modes).map((id,i)=>'<button class="option" id="'+id+'">'+modes[id]+'<span>'+
      ['More starting digits','A balanced challenge','Fewer starting digits'][i]+'</span></button>').join(''));
  for(const [id,label] of Object.entries(modes)){
    $(id).onclick=()=>{
      if(!replace){begin(id);return;}
      show('Start over?','<p>Starting a new '+label.toLowerCase()+' puzzle will replace your unfinished puzzle.</p>'+
        '<button class="action primary" id="start">Start new puzzle</button><button class="action" id="keep">Keep playing</button>');
      $('start').onclick=()=>begin(id);
      $('keep').onclick=()=>dialog.close();
    };
  }
}
function celebrate(){
  const hints=game.hints===0?'without a hint':'with '+game.hints+(game.hints===1?' hint':' hints');
  show('Puzzle complete!','<p>You solved the '+modes[game.difficulty].toLowerCase()+' puzzle '+hints+'.</p>'+
    '<button class="action primary" id="next">Next puzzle</button>'+
    '<button class="action" id="change">Change difficulty</button><a href="./" class="action">Back to Canopy</a>');
  $('next').onclick=()=>begin(game.difficulty);
  $('change').onclick=choose;
}
$('close').onclick=()=>dialog.close();
$('new').onclick=choose;
$('help').onclick=()=>{
  show('How to play','<p>Fill each row, column and outlined 3 × 3 box with the digits 1 to 9, once each.</p>'+
    '<p>Select a square, then tap a digit. Your entries appear in teal. Red highlights show duplicated digits.</p>'+
    '<p>Turn on <strong>Notes</strong> to mark possible digits. Tap a digit again to remove it. Placing an answer clears matching notes nearby.</p>'+
    '<p><strong>Hint</strong> fills the selected square or finds an unsolved one. Use Undo to take back an edit.</p>'+
    '<p>Use arrow keys and digits on a keyboard. Press N for notes, H for a hint, U to undo or Backspace to erase.</p>'+
    '<button class="action primary" id="got">Got it</button>');
  $('got').onclick=()=>dialog.close();
};
document.addEventListener('keydown',e=>{
  if(dialog.open||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  const i=game.selected;
  const move={ArrowRight:column(i)<8?i+1:i,ArrowLeft:column(i)>0?i-1:i,
    ArrowUp:row(i)>0?i-9:i,ArrowDown:row(i)<8?i+9:i};
  if(Object.hasOwn(move,e.key)){e.preventDefault();select(move[e.key],true);return;}
  const action={Backspace:'erase',Delete:'erase',n:'notes',u:'undo',h:'hint'}[e.key];
  if(/^[1-9]$/.test(e.key)){e.preventDefault();enter(Number(e.key));}
  else if(action){e.preventDefault();$(action).onclick();}
});
redraw();
