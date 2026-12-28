import {libraryStatus, changeOffline, checkForUpdate} from './offline.js';
const build=39;
const games = [
  {id:'motor', name:'Motor Racers', category:'Sports', type:'Motorcycle', tags:'3D racing bikes motorbikes motorcycle gear lap boost track circuits Pip Ted Winston', copy:'Race three rivals on two wheels. Save your boost for the final bend.'},
  {id:'moonmoth', name:'Moonmoth', category:'Arcade', type:'Maze chase', tags:'night moth moon garden pollen lanterns bats', copy:'Gather pollen, light the lanterns and dodge bats in a moonlit maze.'},
  {id:'barnstack', name:'Barnstack', category:'Arcade', type:'Merge', tags:'farm animals barnyard chick mouse bunny duck piglet hen cat puppy sheep cow physics', copy:'Drop matching animals into the barn. Two cows make a farmer.'},
  {id:'spider', name:'Spider Solitaire', category:'Cards', type:'Spider', tags:'patience two decks one two four suit suits 1 2 4 spades', copy:'Build eight runs from king to ace. Choose one, two or four suits.'},
  {id:'golf', name:'Pinewater Golf', category:'Sports', type:'Golf', tags:'3D golf golfer swing par 18 holes dogleg driver greens putting Rowan Vale bunkers', copy:'Shape your swing across 18 mountain holes at Rowan Vale.'},
  {id:'kickabout', name:'Kickabout', category:'Sports', type:'Football', tags:'soccer 3D goalkeeper keeper 1v1 one on one tackle dribble shoot kick off goals joystick red panda bear', copy:'Take on Pip and beat the keeper in 3D football.'},
  {id:'rally', name:'Rally', category:'Sports', type:'Table tennis', tags:'3D ping pong ping-pong pingpong paddle bat sidespin computer opponent', copy:'Time your swing and outplay Pip across five difficulties.'},
  {id:'alibi', name:'Alibi', category:'Logic', type:'Mysteries', tags:'mystery detective grid puzzle deduction whodunit suspects clues investigation evidence case', copy:'Cross suspects off your grid and work out who did it.'},
  {id:'crown', name:'Crown', category:'Logic', type:'Chess', tags:'computer opponents local two players checkmate knight strategy board game', copy:'Play chess against three computer rivals or share the board with a friend.'},
  {id:'marbles', name:'Marble Cove', category:'Logic', type:'Peg solitaire', tags:'marbles jumps English cross puzzle wooden peg board', copy:'Jump marbles until one remains, from three jumps to the classic board.'},
  {id:'fern', name:'Fern Hunt', category:'Word', type:'Word search', tags:'wordsearch find letters swipe hunt themed puzzles', copy:'Find hidden words in the woods, at sea and under the stars.'},
  {id:'prism', name:'Prism', category:'Logic', type:'Code breaker', tags:'colour color peg codebreaker deduction gems mastermind', copy:'Read the clues and unlock a four-gem code in eight tries.'},
  {id:'gems', name:'Gemsmith', category:'Arcade', type:'Blocks', tags:'jewels gem block puzzle grid lines shapes tray', copy:'Fit the jewels together. Clear rows and columns in a single move.'},
  {id:'flowers', name:'Flower Room', category:'Calm', type:'Bouquets', tags:'poppy sunflower daisy rose peony hydrangea lily anemone dahlia greenery fern eucalyptus bunny tails grass pampas berries bouquet arrange garden simple gentle untimed', copy:'Mix flowers, berries and greenery in a sunny window.'},
  {id:'cats', name:'Catnap', category:'Logic', type:'Cat puzzle', tags:'cats kitten queens star battle region patches quilt place', copy:'Give each cat a patch of the quilt, with room to stretch.'},
  {id:'slip', name:'Slipstream', category:'Logic', type:'Arrows', tags:'maze out escape arrow clear winding paths timer strikes standard sprint tubes bends pipes hidden locks regions', copy:'Send arrows through pipes, unlock regions and uncover hidden layers.'},
  {id:'summit', name:'Summit', category:'Logic', type:'Merge', tags:'number sliding swipe puzzle doubles powers of two', copy:'Slide matching numbers together and climb to 2048.'},
  {id:'jade', name:'Jade Mahjong', category:'Logic', type:'Tile pairs', tags:'mahjongg solitaire match tiles bamboo pairs', copy:'Match free pairs to clear the layers of ivory tiles.'},
  {id:'loose', name:'Loose Ends', category:'Logic', type:'Knots', tags:'untie untangle untying ropes pegs knots string tangle', copy:'Free the top ropes to untangle the pegs beneath.'},
  {id:'solitaire', name:'Solitaire', category:'Cards', type:'Klondike', tags:'patience draw', copy:'Stack the suits and clear the table in a quiet forest.'},
  {id:'bloom', name:'Wordbloom', category:'Word', type:'Daily puzzle', tags:'letters guessing free play', copy:'Find the hidden five-letter word in six guesses.'},
  {id:'glow', name:'Glowtrail', category:'Arcade', type:'Matching', tags:'firefly 30 moves 60 seconds 60s sprint zen', copy:'Link fireflies, close loops and catch moonlight.'},
  {id:'sudoku', name:'Sudoku', category:'Logic', type:'Number grid', tags:'9x9 digits notes', copy:'Solve endless number puzzles at your own pace.'},
  {id:'tide', name:'Tideways', category:'Logic', type:'Path puzzle', tags:'matching pearls ocean 8x8 9x9 10x10 11x11 12x12', copy:'Link sea creatures across 112 levels or play endless grids up to 12×12.'},
  {id:'snooker', name:'Snooker', category:'Sports', type:'3D', tags:'cue billiards pool balls solo two players drills spin rivals computer opponents', copy:'Play four rivals, from rookie to master.'},
  {id:'wind', name:'Crosswind', category:'Word', type:'Crossword', tags:'letters wheel', copy:'Trace words across six summits or play endless crosswords.'},
  {id:'orchard', name:'Orchard Rush', category:'Arcade', type:'Match 3', tags:'match-3 matching relaxed swap cascades harvest market baskets bees daily apples oranges lemons pears grapes blueberries', copy:'Link fruit powers, deliver baskets and explore new orchards.'}
];
const slides = ['motor','moonmoth','barnstack','spider','golf','kickabout','rally','alibi','crown','marbles','fern','prism','gems','cats','slip','flowers','summit','jade','loose','orchard','snooker','glow','sudoku','bloom','tide','wind','solitaire'].map(id=>games.find(g=>g.id===id));
const $ = id => document.getElementById(id);
const paths = {
 speaker:'<path d="M11 4 5.5 9H2.6v6h2.9l5.5 5zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
 compass:'<circle cx="12" cy="12" r="9.5"/><path d="m16.5 7.5-2.8 6.2-6.2 2.8 2.8-6.2z"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-4"/>',
 search:'<circle cx="10.6" cy="10.6" r="7.5"/><path d="m16 16 5 5"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 settings:'<circle cx="12" cy="12" r="3.3"/><path d="M10 2h4l.7 2.4 2 .9 2.2-1.1 2.9 3.5-1.5 2 .3 2.6 1.6 1.9-2.1 4-2.6-.4-1.9 1.5-.5 2.4H9l-.6-2.5-2-1.4-2.4.4-2.2-4 1.7-2 .2-2.5-1.4-2 2.8-3.5 2.2 1.1 2-.9z"/>',
 left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
 play:'<path fill="currentColor" stroke="none" d="M5 4.7Q5 1.6 8 3.1l12 7.2q2.5 1.7 0 3.4L8 20.9q-3 1.5-3-1.6Z"/>',
 spark:'<path fill="currentColor" stroke="none" d="M9 2Q10 10 18 12 10 13 9 22 8 13 0 12 8 10 9 2M19 0Q20 4 24 5 20 6 19 10 18 6 14 5 18 4 19 0M19 14Q20 17 23 18 20 19 19 22 18 19 15 18 18 17 19 14"/>',
 check:'<path stroke-width="2.5" d="m5 12 4.5 4.5L19 7"/>',
 loading:'<path d="M12 3a9 9 0 1 1-9 9"/>',
 wifiOff:'<path d="m3 3 18 18M2 9a17 17 0 0 1 5-3m4-1a17 17 0 0 1 11 4M5 13a11 11 0 0 1 6-3m5 1 3 2M9 17q3-3 6 0M12 20h0"/>',
 share:'<path d="M15 8h4a1 1 0 0 1 1 1v11H4V9a1 1 0 0 1 1-1h4m3 6V2M8 6l4-4 4 4"/>'
};
function icon(key) {
 return '<svg aria-hidden="true" class="i '+key+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+paths[key]+'</svg>';
}
document.querySelectorAll('[data-icon]').forEach(node=>node.outerHTML=icon(node.dataset.icon));

// Original cover pieces scale with the picture frame, independent of screen size.
function art(id,small=false){
 const pieces={
  bloom:'<span class="tiles">'+[...(small?'ABC':'BLOOM')].map((letter,i)=>'<span class="tile t'+i+'">'+letter+'</span>').join('')+'<b>✦</b><b>✦</b><b>✦</b></span>',
  solitaire:'<span class="fan">'+['♣','♦','♠','♥'].map((s,i)=>'<span class="ace a'+i+'"><small>A<br>'+s+'</small><b>'+s+'</b><small>A<br>'+s+'</small></span>').join('')+'</span>',
  sudoku:small?'<span class="numberGrid">'+[8,'',4,'',2,'',5,9,''].map(n=>'<b>'+n+'</b>').join('')+'</span>':'',
  wind:'<svg class="plane" viewBox="0 0 340 190"><path d="M0 158C165 53 130 188 85 168S110 102 175 99" stroke="#fff9dc" stroke-width="3" stroke-linecap="round" stroke-dasharray="7 9" fill="none"/><g stroke-linejoin="round" stroke-width="1.5"><path d="M111 62 304 23 200 88Z" fill="#fffdf3" stroke="#fffdf3"/><path d="M172 80 304 23 185 135Z" fill="#f3a978" stroke="#ffb17c"/><path d="M191 98 304 23 185 135Z" fill="#a24959" stroke="#a24959"/><path d="M191 98 304 23 269 136Z" fill="#fff0ca" stroke="#fff0ca"/></g></svg>'
 };
 return '<span aria-hidden="true" class="art '+id+'">'+(pieces[id]||'')+'</span>';
}

let slide=0, filter='All', offlineTab=location.hash==='#offline';
let saved=new Set(), pending=new Set(), checked=false, problem=false, toastTimer, lastPlayed;
const playLabel=g=>lastPlayed===g.id?'Continue':'Play now';
function toast(text){
 clearTimeout(toastTimer);
 $('toast').textContent=text;
 $('toast').hidden=false;
 toastTimer=setTimeout(()=>$('toast').hidden=true,3600);
}
function download(g,compact){
 const on=saved.has(g.id),busy=pending.has(g.id);
 const title=(busy?'Saving ':on?'Manage offline copy of ':'Save offline · ')+g.name;
 return '<button data-save="'+g.id+'" title="'+title+'" aria-label="'+title+'" class="'+(compact?'circle save':'action secondary')+(on?' saved':'')+'"'+(busy?' disabled':'')+'>'+icon(busy?'loading':on?'check':'download')+(compact?'':busy?'Saving…':on?'Saved offline':'Save offline')+'</button>';
}
function feature(){
 const g=slides[slide];
 $('slide').dataset.game=g.id;
 $('slide').innerHTML=art(g.id)+'<div class="featureText"><p class="eyebrow">'+icon('spark')+'Featured game</p><h1>'+g.name+'</h1><p class="tagline">'+g.copy+'</p><div class="buttons"><a class="action" href="./'+g.id+'.html" data-play="'+g.id+'">'+icon('play')+playLabel(g)+'</a>'+download(g,false)+'</div></div>';
 $('position').textContent=(slide+1)+' / '+slides.length;
 $('position').setAttribute('aria-label','Choose featured game, '+(slide+1)+' of '+slides.length);
 $('pages').innerHTML=slides.map((it,i)=>'<button aria-label="Show '+it.name+'" aria-pressed="'+(slide===i)+'" data-slide="'+i+'">'+it.name+'</button>').join('');
}
function turn(step){ slide=(slides.length+slide+step)%slides.length;feature(); }
$('prev').onclick=()=>turn(-1);
$('next').onclick=()=>turn(1);
$('position').onclick=()=>$('picker').showModal();
$('closePicker').onclick=()=>$('picker').close();
$('picker').onclick=e=>{if(e.target===$('picker'))$('picker').close();};
$('picker').addEventListener('close',applyUpdate);
$('pages').onclick=e=>{
 if(e.target.dataset.slide){
  $('picker').close();
  slide=Number(e.target.dataset.slide);
  feature();
 }
};
let origin;
$('featured').addEventListener('touchstart',e=>{origin=e.touches.length===1?e.touches[0]:null;},{passive:true});
$('featured').addEventListener('touchend',e=>{
 if(!origin)return;
 const t=e.changedTouches[0], dx=t.clientX-origin.clientX;
 if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(t.clientY-origin.clientY)*1.6)turn(dx>0?-1:1);
 origin=null;
},{passive:true});
function show(){
 const q=$('query').value.toLowerCase().trim();
 $('notice').hidden=navigator.onLine;
 $('count').hidden=!saved.size;
 $('count').textContent=saved.size;
 $('discover').setAttribute('aria-pressed',!offlineTab);
 $('offline').setAttribute('aria-pressed',offlineTab);
 $('featured').hidden=offlineTab||!!q;
 $('heading').textContent=q?'Search results':offlineTab?'Saved offline':'All games';
 $('filters').hidden=offlineTab||!!q;
 document.querySelectorAll('[data-category]').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.category===filter));
 // Keep "match 3" together so "matching" and "30 moves" don't hit separately.
 const terms=q.replace(/\bmatch[\s-]*(?:3|three)\b/g,'match-3').split(/\s+/);
 const active=games.filter(g=>{
  if(offlineTab&&!saved.has(g.id))return false;
  if(!q)return filter==='All'||g.category===filter;
  const text=[g.name,g.category,g.type,g.tags,g.copy].join(' ').toLowerCase();
  return terms.every(term=>text.includes(term));
 });
 $('cards').innerHTML=active.map(g=>'<article><a href="./'+g.id+'.html" data-play="'+g.id+'"><span class="cover">'+art(g.id,true)+'<span class="start">'+icon('play')+'</span></span><h3>'+g.name+'</h3><span class="type">'+(!navigator.onLine&&!saved.has(g.id)?'Online only':g.category+' <span>·</span> '+g.type)+'</span></a>'+download(g,true)+'</article>').join('');
 $('gameTotal').textContent=active.length;
 $('gameTotal').hidden=!active.length;
 $('empty').hidden=active.length>0;
 if(active.length)return;
 $('emptySign').innerHTML=icon(q?'search':!checked?'loading':'download');
 $('reason').textContent=q?'No matches':!checked?'Checking downloads…':problem?'Offline storage unavailable':'No saved games yet';
 $('advice').textContent=q?'Try a game name or category.':!checked?'':problem?'Open anothergo.games in Safari while online and check again.':'Tap the download button beside a game to play it without an internet connection.';
 $('reset').hidden=!checked&&!q;
 $('reset').textContent=q?'Clear search':problem?'Check again':'Discover games';
}
function restore(){
 try{lastPlayed=localStorage.getItem('canopy.lastPlayed');}catch{}
 if(lastPlayed==='snowdrop')lastPlayed='barnstack';
 feature();show();
}
function navigate(offline){
 offlineTab=offline;
 filter='All';
 $('query').value='';
 document.body.classList.remove('searching');
 if(offlineTab!==(location.hash==='#offline'))history.pushState(null,'',offlineTab?'#offline':location.pathname);
 show();
 applyUpdate();
}
const categories=[...new Set(games.map(g=>g.category))].sort();
$('filters').innerHTML=['All',...categories].map(cat=>'<button data-category="'+cat+'">'+cat+'</button>').join('');
$('filters').onclick=e=>{if(e.target.dataset.category){filter=e.target.dataset.category;show();}};
$('discover').onclick=()=>navigate(false);
$('offline').onclick=()=>{navigate(true);sync();};
window.addEventListener('popstate',()=>navigate(location.hash==='#offline'));
$('reset').onclick=()=>{
 if($('query').value){navigate(offlineTab);return;}
 if(problem){checked=false;show();sync();}else navigate(false);
};
function search(){document.body.classList.add('searching');$('query').focus();}
$('openSearch').onclick=search;
$('cancel').onclick=()=>navigate(offlineTab);
$('query').oninput=show;
document.addEventListener('keydown',e=>{
 if($('modal').open||$('picker').open)return;
 if(e.key==='/'&&document.activeElement!==$('query')){e.preventDefault();search();}
 if(e.key==='Escape'){navigate(offlineTab);$('query').blur();}
});
// Only refresh a visible, idle library. Keep an active search, download or
// dialogue intact. A suspended iOS Home Screen app can return via pageshow.
let readyBuild=0,reloading=false,leaving=false;
const reloadKey='canopy.library.reload';
function applyUpdate(){
 if(readyBuild<=build||reloading||leaving||document.hidden||pending.size||$('modal').open||$('picker').open||
    $('query').value||document.activeElement===$('query')||document.body.classList.contains('searching'))return;
 // Avoid an automatic refresh loop if a host serves stale HTML after activation.
 try{
  if(sessionStorage.getItem(reloadKey)===String(readyBuild))return;
  sessionStorage.setItem(reloadKey,String(readyBuild));
 }catch{}
 reloading=true;
 location.reload();
}
function automaticCheck(){
 if(document.hidden||leaving||!navigator.onLine||!navigator.serviceWorker)return;
 checkForUpdate().then(version=>{
  if(version>build){readyBuild=version;applyUpdate();}
 }).catch(()=>{}); // A weak connection leaves the previous complete release usable.
}
let syncId=0;
async function sync(){
 const id=++syncId;
 try{
  const result=await libraryStatus();
  if(id!==syncId)return;
  if(!result.ready||!result.games)throw Error('Storage unavailable');
  if(Number.isSafeInteger(result.build))readyBuild=result.build;
  saved=new Set(result.games);
  problem=false;
 }catch{if(id===syncId)problem=true;}
 checked=true;
 restore();applyUpdate();
}
async function change(g,remove){
 if(pending.has(g.id))return;
 pending.add(g.id);feature();show();
 try{
  const info=await changeOffline(g.id,remove);
  if(!info?.ready||info.error||info.games.includes(g.id)===remove)throw Error('Save failed');
  if(remove)saved.delete(g.id);else saved.add(g.id);
  toast(remove?'Offline copy removed. Your progress is safe.':g.name+' is ready offline');
  problem=false;
 }catch{
  toast(remove?'Couldn’t remove the offline copy. Try again.':'Couldn’t save. Check your connection and free space, then try again.');
 }finally{pending.delete(g.id);feature();show();sync();}
}
function modal(markup){
 $('sheet').innerHTML=markup;
 $('modal').showModal();
}
document.addEventListener('click',e=>{
 const play=e.target.closest('[data-play]');
 if(play&&!navigator.onLine&&!saved.has(play.dataset.play)){
  e.preventDefault();toast('Connect to the internet to play this game or save it offline.');return;
 }
 if(play&&!e.defaultPrevented&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey)leaving=true;
 const button=e.target.closest('[data-save]');
 if(!button)return;
 const g=games.find(game=>game.id===button.dataset.save);
 if(!saved.has(g.id)){change(g,false);return;}
 modal('<h2 id="dialogName">'+g.name+'</h2><p>This game is saved for offline play on this device. Removing the download keeps your game progress.</p><button class="action remove" id="remove">Remove download</button><button class="action secondary" id="keep">Keep offline</button>');
 $('keep').onclick=()=>$('modal').close();
 $('remove').onclick=()=>{$('modal').close();change(g,true);};
});
$('close').onclick=()=>$('modal').close();
$('modal').onclick=e=>{if(e.target===$('modal'))$('modal').close();};
function setupSound(){
 const toggle=$('gameSound');
 if(!toggle)return;
 const note=$('soundNote');
 let enabled=true;
 try{enabled=localStorage.getItem('canopy.sound')!=='off';}catch{}
 function paint(){
  toggle.setAttribute('aria-checked',String(enabled));
  note.textContent=enabled?'Some games also have their own sound controls.':'All games are muted on this device.';
 }
 paint();
 toggle.onclick=()=>{
  try{localStorage.setItem('canopy.sound',enabled?'off':'on');}
  catch{note.textContent='Allow site storage to save sound settings.';return;}
  enabled=!enabled;
  paint();
 };
}
window.addEventListener('storage',e=>{if(!e.key||e.key==='canopy.sound')setupSound();});
$('settings').onclick=()=>{
 modal('<h2 id="dialogName">Settings</h2><button role="switch" id="gameSound" aria-describedby="soundNote">'+icon('speaker')+' Game sounds<span aria-hidden="true"></span></button><p id="soundNote" role="status"></p><h3>'+icon('share')+' Add to your iPhone</h3><p>In Safari, tap Share, then Add to Home Screen. Leave Open as Web App on if shown. Open the app from that icon while online.</p><h3>'+icon('download')+' Offline play</h3><p>Tap the download icon on a game to save it. Check the Offline tab before you disconnect. To remove a download, tap its checkmark.</p><p>Progress and downloads stay on this device. Safari and the Home Screen app can have separate saves. Clearing site data or running low on storage can remove them.</p><a class="privacyLink" href="./privacy.html">Privacy &amp; credits</a><h3>Automatic updates</h3><p>The app checks when you open the library or reconnect. Updates include your saved games and take effect in the library without interrupting play.</p><div class="version"><span>Version '+build+'</span><button class="action" id="update">Check for updates</button></div><p id="result" role="status" hidden></p>');
 setupSound();
 const button=$('update'),result=$('result');
 button.onclick=async()=>{
  button.disabled=true;button.textContent='Checking…';result.hidden=true;
  try{
   const version=await checkForUpdate();
   if(version>build){
    button.textContent='Reload to update';button.onclick=()=>location.reload();
    result.textContent='A new version is ready.';
   }else{
    button.textContent='Check for updates';result.textContent='You’re up to date.';sync();
   }
  }catch{button.textContent='Try again';result.textContent='Couldn’t check for updates. Please reconnect and try again.';}
  button.disabled=false;result.hidden=false;
 };
};
$('modal').addEventListener('close',applyUpdate);
window.addEventListener('pagehide',()=>{leaving=true;});
window.addEventListener('pageshow',e=>{
 leaving=false;
 if(e.persisted){setupSound();restore();sync();automaticCheck();}
});
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&!leaving){sync();automaticCheck();}
});
window.addEventListener('online',()=>{show();sync();automaticCheck();});
window.addEventListener('offline',()=>{show();sync();});
navigator.serviceWorker?.addEventListener('controllerchange',sync);
if(new URLSearchParams(location.search).has('unavailable')){
 toast('That game isn’t available offline. Choose a saved game.');
 history.replaceState(null,'',location.pathname+'#offline');offlineTab=true;
}
restore();sync();
automaticCheck();
