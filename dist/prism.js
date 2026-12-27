import {$,sheet,readSave,writeSave} from './tabletop.js';
import {deal,grade,valid,outcome,submit} from './prism-engine.js';

const gems=['Ruby','Topaz','Jade','Amethyst','Sapphire','Pearl'];
const symbols=['⬡','◆','■','●','▲','★'];
const sound=(event,n)=>globalThis.canopySound?.play(event,n);
const stone=n=>n===null?'':'<i aria-hidden="true" class="cut c'+n+'"><b>'+symbols[n]+'</b></i>';
let game=readSave('prism');
if(!valid(game))game=deal();
let focus=game.draft.indexOf(null);
function clue(row){
 const {exact,near}=grade(game.code,row);
 return exact+' right place, '+near+' wrong place';
}
function render(){
 const end=outcome(game),active=end==='playing',n=game.rows.length;
 $('mode').textContent=game.repeats?'Repeats':'Distinct';
 $('turn').textContent=Math.min(n+Number(active),8);
 $('count').textContent=game.wins;
 $('secret').innerHTML=game.code.map(i=>'<span>'+(active?'?':stone(i))+'</span>').join('');
 $('secret').setAttribute('aria-label',active?'Hidden code':'Code '+game.code.map(i=>gems[i]).join(', '));
 const rows=[];
 for(let i=0;i<8;i++){
  const live=active&&i===n,attempt=game.rows[i];
  const row=attempt||(live?game.draft:Array(4).fill(null));
  const result=attempt?grade(game.code,row):{exact:0,near:0};
  const line=row.map((v,k)=>live?
   '<button data-cell="'+k+'" aria-pressed="'+(focus===k)+'" aria-label="Place '+(k+1)+', '+(gems[v]||'empty')+'">'+stone(v)+'</button>':
   '<span>'+stone(v)+'</span>').join('');
  const marks=Array.from({length:4},(_,j)=>'<i class="'+(j<result.exact?'exact':j<result.exact+result.near?'near':'')+'"></i>').join('');
  const label=attempt?' aria-label="Try '+(i+1)+', '+row.map(v=>gems[v]).join(', ')+', '+clue(row)+'"':'';
  rows.push('<div class="row '+(live?'live':attempt?'used':'')+'" role="group"'+label+'><small>'+(i+1)+'</small>'+line+'<div class="marks">'+marks+'</div></div>');
 }
 $('board').innerHTML=rows.join('');
 $('guess').disabled=active&&game.draft.includes(null);
 $('guess').textContent=active?'Check':'Again';
 $('erase').disabled=!active||game.draft.every(v=>v===null);
 for(const b of $('palette').children)b.disabled=!active;
 $('note').textContent=!active?(end==='won'?'Unlocked in '+n+(n===1?' try!':' tries!'):'Out of tries. The code is above.'):
  n?'Last clue · '+clue(game.rows.at(-1)):game.repeats?'The secret can repeat a gem.':'The secret uses four different gems.';
 writeSave('prism',game);
}
function input(i){
 if(outcome(game)!=='playing')return;
 if(focus<0){$('note').textContent='Tap a gem in your row to replace it.';return;}
 game.draft[focus]=i;
 focus=game.draft.indexOf(null);
 sound('move',i);render();
}
gems.forEach((name,i)=>{
 const b=document.createElement('button');
 b.setAttribute('aria-label',name);b.innerHTML=stone(i);
 b.onclick=()=>input(i);
 $('palette').append(b);
});
$('board').onclick=e=>{
 const b=e.target.closest('[data-cell]');
 if(!b)return;
 focus=Number(b.dataset.cell);render();
 $('board').querySelector('[data-cell="'+focus+'"]').focus({preventScroll:true});
};
$('erase').onclick=()=>{
 const i=focus>=0&&game.draft[focus]!==null?focus:game.draft.map(v=>v!==null).lastIndexOf(true);
 if(i<0||outcome(game)!=='playing')return;
 game.draft[i]=null;focus=i;sound('undo');render();
};
function start(repeats){
 game=deal(repeats,game.wins);focus=0;render();
}
$('guess').onclick=()=>{
 if(outcome(game)!=='playing'){start(game.repeats);return;}
 if(!submit(game))return;
 focus=0;
 const end=outcome(game);
 sound(end==='won'?'win':end==='lost'?'error':'pair');render();
};
$('mode').onclick=$('new').onclick=()=>sheet('New code',[
 'Solve a four-gem code in eight tries. Starting a new code replaces this one.',
 'Distinct uses four different gems. Repeats allows the same gem more than once.'
],[['Distinct',()=>start(false)],['Repeats',()=>start(true)]]);
$('help').onclick=()=>sheet('Unlock the case',[
 'Tap four gems, then Check. Tap a slot in the active row to change it. Use the mode button for codes with repeated gems.',
 'A gold dot means a correct gem in the right place. A white ring means a correct gem in another place. Dark holes mean no match.',
 'The clues count matches across the whole row. Their positions give nothing away. Each gem in the code only counts once.',
 'Swap two different gems in a correct row and you’ll get two gold dots and two white rings.'
]);
document.addEventListener('keydown',e=>{
 if($('modal').open||e.metaKey||e.ctrlKey||e.altKey)return;
 if(/^[1-6]$/.test(e.key))input(Number(e.key)-1);
 if(e.key==='Backspace'){e.preventDefault();$('erase').click();}
});
render();
