import {isWord,evaluate,dailyKey,dailyAnswer,randomAnswer} from './bloom-engine.js';

const $ = id => document.getElementById(id);
const storage = 'canopy.bloom.v1';
const dialog = $('dialog');
const rows = $('rows');
const keyboard = $('keyboard');
const labels = {exact:'in place',present:'elsewhere',absent:'absent'};
const rank = {absent:1,present:2,exact:3};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const flower = '<svg aria-hidden="true" viewBox="-50 -50 100 100"><use href="#blossom"/></svg>';
const fresh = answer => ({answer,words:[],draft:'',reveal:-1});
const won = game => game.words.includes(game.answer);
const done = game => won(game) || game.words.length===6;
const current = () => data[data.mode];
let noticeTimer,finishTimer;

function valid(game){
  return game && typeof game.answer==='string' && /^[A-Z]{5}$/.test(game.answer)
    && Array.isArray(game.words) && game.words.length<=6
    && game.words.every(w=>typeof w==='string' && /^[A-Z]{5}$/.test(w))
    && typeof game.draft==='string' && /^[A-Z]{0,5}$/.test(game.draft)
    && Number.isInteger(game.reveal) && game.reveal>=-1 && game.reveal<5;
}

function load(){
  const date=dailyKey();
  let saved;
  try {saved=JSON.parse(localStorage.getItem(storage))} catch {}
  const stats=saved?.stats;
  return {
    date, mode:saved?.mode==='free'?'free':'daily',
    daily:saved?.date===date && valid(saved.daily)?saved.daily:fresh(dailyAnswer(date)),
    free:valid(saved?.free)?saved.free:null,
    stats:stats && ['played','wins','best','without'].every(k=>Number.isSafeInteger(stats[k]) && stats[k]>=0)
      ?stats:{played:0,wins:0,best:0,without:0}
  };
}
const data=load();
if(data.mode==='free' && !data.free)data.free=fresh(randomAnswer(data.daily.answer));
function save(){
  try{
    localStorage.setItem(storage,JSON.stringify(data));
    localStorage.setItem('canopy.lastPlayed','bloom');
  }catch{ /* Private browsing can limit storage. The current game stays playable. */ }
}
function refreshDay(){
  const date=dailyKey();
  if(date===data.date)return;
  data.date=date;
  data.daily=fresh(dailyAnswer(date));
  if(data.mode==='daily'){
    cancelPending();
    if(dialog.open)dialog.close();
    paint();
    notify('A fresh daily word is ready');
  }
  save();
}
function cancelPending(){
  clearTimeout(finishTimer);
  clearTimeout(noticeTimer);
  $('feedback').hidden=true;
}
function switchTo(mode){
  refreshDay();
  cancelPending();
  if(dialog.open)dialog.close();
  if(mode==='free' && (!data.free || (done(data.free) && data.mode!=='free'))){
    data.free=fresh(randomAnswer(data.free?.answer || data.daily.answer));
  }
  data.mode=mode;
  save();
  paint();
}
function playNext(){
  if(data.mode==='free')data.free=fresh(randomAnswer(current().answer));
  switchTo('free');
}
function notify(text){
  clearTimeout(noticeTimer);
  $('feedback').textContent=text;
  $('feedback').hidden=false;
  noticeTimer=setTimeout(()=>$('feedback').hidden=true,2000);
}
function motion(el,frames,duration,delay=0){
  if(!reduced.matches && el.animate)el.animate(frames,{duration,delay,easing:'ease-out'});
}
function warn(text){
  globalThis.canopySound?.play('error');
  notify(text);
  motion($('draft'),[{transform:'translateX(0)'},{transform:'translateX(-6px)'},{transform:'translateX(6px)'},{transform:'translateX(-3px)'},{transform:'translateX(0)'}],240);
}
function makeKeyboard(){
  for(const [i,letters] of ['QWERTYUIOP','ASDFGHJKL','ZXCVBNM'].entries()){
    const row=document.createElement('div');
    row.className='keyrow';
    const keys=[...letters];
    if(i===2){keys.unshift('Enter');keys.push('Backspace')}
    for(const key of keys){
      const el=document.createElement('button');
      el.dataset.key=key;
      el.textContent=key;
      if(key.length>1)el.className='action';
      if(key==='Enter')el.id='submit';
      if(key==='Backspace'){
        el.setAttribute('aria-label','Backspace');
        el.innerHTML='<svg viewBox="0 0 24 24"><path d="M9 5h11q2 0 2 2v10q0 2-2 2H9q-1 0-2-1l-5-6 5-6q1-1 2-1ZM12 9l6 6m0-6-6 6"/></svg>';
      }
      el.onclick=()=>type(key);
      row.append(el);
    }
    keyboard.append(row);
  }
}
const tiles=Array.from({length:5},()=>{
  const tile=document.createElement('b');
  tile.setAttribute('aria-hidden','true');
  $('draft').append(tile);
  return tile;
});
function drawDraft(pop=false){
  const {draft}=current();
  tiles.forEach((tile,i)=>{
    tile.textContent=draft[i]||'';
    tile.classList.toggle('cursor',draft.length===i);
    if(pop && draft.length===i+1)motion(tile,[{transform:'translateY(3px) scale(.93)'},{transform:'translateY(-3px) scale(1.05)'},{transform:'none'}],170);
  });
  $('draft').setAttribute('aria-label','Your guess, '+(draft.split('').join(' ') || 'empty'));
}
function drawHistory(game,animate){
  const colors={};
  rows.replaceChildren();
  game.words.forEach((word,num)=>{
    const result=evaluate(word,game.answer);
    const description=Array.from(word,(ch,i)=>ch+' '+labels[result[i]]).join(', ');
    const row=document.createElement('div');
    row.className='guess';
    row.setAttribute('role','listitem');
    row.setAttribute('aria-label',word+'. '+description);
    const last=animate && num===game.words.length-1;
    for(let i=0;i<5;i++){
      const ch=word[i],color=result[i];
      if(!colors[ch] || rank[color]>rank[colors[ch]])colors[ch]=color;
      const cell=document.createElement('b');
      cell.setAttribute('aria-hidden','true');
      cell.textContent=ch;
      cell.className=color;
      row.append(cell);
      if(last)motion(cell,[{opacity:.55,transform:'translateY(10px) scale(.92)'},{opacity:1,transform:'none'}],240,i*55);
    }
    rows.append(row);
    if(last)$('spoken').textContent=description+'. '+(6-game.words.length)+' guesses left.';
  });
  if(game.reveal>=0)colors[game.answer[game.reveal]]='exact';
  for(const btn of keyboard.querySelectorAll('button')){
    const ch=btn.dataset.key;
    if(ch.length!==1)continue;
    btn.className=colors[ch] || '';
    btn.setAttribute('aria-label',colors[ch]?ch+', '+labels[colors[ch]]:ch);
  }
}
function paint(animate=false){
  const game=current(),n=game.words.length,finished=done(game),left=6-n;
  $('daily').setAttribute('aria-pressed',String(data.mode==='daily'));
  $('free').setAttribute('aria-pressed',String(data.mode==='free'));
  $('prompt').hidden=n>0;
  $('legend').hidden=!n;
  $('garden').hidden=n>=4;
  document.querySelectorAll('#petals use').forEach((el,i)=>el.style.opacity=i<left || won(game)?1:.12);
  $('actions').hidden=$('draft').hidden=keyboard.hidden=finished;
  $('result').hidden=!finished;
  if(finished){
    $('outcome').textContent=won(game)?'Solved in '+n+(n===1?' guess!':' guesses!'):'The word was '+game.answer;
    $('again').textContent=againText();
  }else{
    $('chances').innerHTML=flower+left+(left===1?' guess left':' guesses left');
    $('reveal').hidden=game.reveal>=0;
    $('clue').hidden=game.reveal<0;
    if(game.reveal>=0){
      $('clue').innerHTML=Array.from(game.answer,(ch,i)=>i===game.reveal?'<strong>'+ch+'</strong>':'<span>_</span>').join('');
      $('clue').setAttribute('aria-label',clueText(game));
    }
  }
  drawHistory(game,animate);
  drawDraft();
}
function clueText(game){
  return game.answer[game.reveal]+' is letter '+(game.reveal+1);
}
function reveal(){
  refreshDay();
  const game=current();
  if(done(game)||game.reveal>=0)return;
  const options=[0,1,2,3,4].filter(i=>game.words.every(w=>w[i]!==game.answer[i]));
  game.reveal=options.length?options[Math.floor(Math.random()*options.length)]:0;
  save();
  paint();
  globalThis.canopySound?.play('pair');
  notify(clueText(game));
}
function enter(){
  const game=current(),word=game.draft;
  if(word.length<5)return warn('Enter five letters');
  if(!isWord(word))return warn('Word not in the list');
  if(game.words.includes(word))return warn('You tried that word already');
  game.words.push(word);
  game.draft='';
  globalThis.canopySound?.play(won(game)?'win':done(game)?'error':'pair');
  if(done(game)){
    const stats=data.stats;
    stats.played++;
    if(won(game)){
      stats.wins++;
      if(game.reveal<0)stats.without++;
      stats.best=Math.min(stats.best||6,game.words.length);
    }
    finishTimer=setTimeout(()=>{if(!dialog.open && game===current())summary()},reduced.matches?50:620);
  }
  save();
  paint(true);
}
function type(key){
  if(dialog.open)return;
  refreshDay();
  const game=current();
  if(done(game))return;
  $('feedback').hidden=true;
  if(key==='Enter')return enter();
  if(key==='Backspace'){
    if(!game.draft)return;
    game.draft=game.draft.slice(0,-1);
  }
  else if(/^[A-Z]$/.test(key) && game.draft.length<5)game.draft+=key;
  else return;
  globalThis.canopySound?.play('tick',game.draft.length);
  drawDraft(key!=='Backspace');
  $('spoken').textContent=game.draft.split('').join(' ')||'Empty';
  save();
}
function openDialog(content){
  cancelPending();
  $('sheet').innerHTML=content;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
function help(){
  openDialog('<h2 id="dialogTitle">How to play</h2>'+
    '<p>Find the five-letter word in six guesses. Type a word and press <strong>Enter</strong>. A petal fades with each miss.</p>'+
    '<div class="sample"><b class="example exact">B</b><span>B is in the right place.</span></div>'+
    '<div class="sample"><b class="example present">L</b><span>L belongs somewhere else.</span></div>'+
    '<div class="sample"><b class="example absent">O</b><span>There’s no O left to match.</span></div>'+
    '<p>Letters can repeat. Each copy in the answer counts once. Letters in the right place count first.</p>'+
    '<p><strong>Reveal a letter</strong> shows one position per puzzle. Keep typing all five letters.</p>'+
    '<p>Daily changes at local midnight. Free play lets you solve as many words as you like.</p>'+
    '<button class="primary" id="gotIt">Got it</button>');
  $('gotIt').onclick=()=>dialog.close();
}
function stats(){
  const {played,wins,best,without}=data.stats;
  const lines=[['Completed',played],['Solved',wins],['Win rate',played?Math.round(100*wins/played)+'%':'—'],['Solved without a reveal',without],['Fewest guesses',best||'—']];
  openDialog('<h2 id="dialogTitle">Statistics</h2><p>Daily and free play on this device</p><dl class="records">'+lines.map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('')+'</dl>');
}
function againText(){
  if(data.mode==='free')return 'Play another';
  return data.free && !done(data.free)?'Resume free play':'Start free play';
}
function summary(){
  const game=current(),solved=won(game),n=game.words.length;
  const title=solved?(n===1?'First try!':'In full bloom!'):'A tricky one!';
  openDialog('<div class="summary">'+flower+'<h2 id="dialogTitle">'+title+'</h2>'+
    '<p>'+(solved?'You found the word in '+n+(n===1?' guess.':' guesses.'):'The hidden word was')+'</p>'+
    '<p class="solution">'+game.answer+'</p>'+
    (data.mode==='daily'?'<p>A new daily word blooms at midnight.</p>':'')+
    '<button class="primary" id="next">'+againText()+'</button><button class="view" id="review">View guesses</button></div>');
  $('next').onclick=playNext;
  $('review').onclick=()=>dialog.close();
}
$('daily').onclick=()=>switchTo('daily');
$('free').onclick=()=>switchTo('free');
$('help').onclick=help;
$('stats').onclick=stats;
$('close').onclick=()=>dialog.close();
$('again').onclick=playNext;
$('reveal').onclick=reveal;
dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return;
  const bounds=dialog.getBoundingClientRect();
  if(e.clientX<bounds.left||e.clientX>bounds.right||e.clientY<bounds.top||e.clientY>bounds.bottom)dialog.close();
});
document.addEventListener('keydown',e=>{
  if(dialog.open||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
  const key=/^[A-Za-z]$/.test(e.key)?e.key.toUpperCase():e.key;
  if(key.length!==1 && key!=='Enter' && key!=='Backspace')return;
  if(key.length===1 && !/^[A-Z]$/.test(key))return;
  if(key==='Enter' && e.target.closest('button,a') && e.target.matches(':focus-visible') && !current().draft)return;
  e.preventDefault();
  if(!e.repeat||key==='Backspace')type(key);
});
window.addEventListener('pageshow',refreshDay);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDay()});
makeKeyboard();
paint();
save();
