import {endlessModes, modePicker, skipPrompt} from './endless.js';
import {generateTide,tideModes} from './tide-generator.js';
import {levelCount, reefs, puzzle, blank, paired, solved, pickup, step, assign, valid, hint, owner} from './tide-engine.js';

const $ = selector => document.querySelector(selector);
const board = $('#board'), touch = $('#touch'), modal = $('dialog'), panel = $('#panel');
const colours = ['#ff526e','#51eba5','#ffcf41','#d489ff','#57bcff','#ff873d','#ff95dc','#3eeaf1','#b6ef37','#e7efff'];
const shapes = ['star','turtle','fish','jelly','whale','crab','shell','ray','squid','seal'];
const animals = ['starfish','turtle','fish','jellyfish','whale','crab','scallop','manta ray','squid','seal'];
const lens = $('#lens');
const key = 'canopy.tide.v1';
let data = {current:0,levels:{}};
let saved = true;

try {
  localStorage.setItem('canopy.lastPlayed','tide');
  const previous = JSON.parse(localStorage.getItem(key));
  if (previous?.levels && typeof previous.levels === 'object' && Number.isInteger(previous.current) && previous.current >= 0 && previous.current < levelCount) data = previous;
} catch { saved = false; }

let game, n, paths, history, held, gesture, preview, clueIndex, clueTimer, tipTimer, winTimer;
const cells = [];
const x = cell => (cell%n)*100 + 50;
const y = cell => Math.floor(cell/n)*100 + 50;
const centre = cell => 'translate(' + x(cell) + ' ' + y(cell) + ')';

function usable(game) {
  if(!Number.isInteger(game?.size)||game.size<5||game.size>12||!Array.isArray(game.routes)||!game.ends||!game.pearls)return false;
  const ids=Object.values(game.ends).concat(Object.values(game.pearls));
  return game.routes.length<=shapes.length && Object.keys(game.ends).length===game.routes.length*2 &&
    ids.every(i=>Number.isInteger(i)&&i>=0&&i<game.routes.length)
    && game.routes.every(line=>Array.isArray(line)&&line.length>=3) && valid(game,game.routes) && solved(game,game.routes);
}
const endless=endlessModes(data,generateTide,usable,tideModes);

function save() {
  const finished=solved(game,paths);
  if(endless.current){
    if(finished)endless.complete();
    endless.current.progress={paths,history,done:endless.current.done,finished};
  }else{
    data.levels[data.current]={paths,history,done:!!(data.levels[data.current]?.done || finished)};
  }
  try {
    localStorage.setItem(key,JSON.stringify(data));
    saved = true;
  } catch { saved = false; }
}

function load(index) {
  clearTimeout(winTimer);
  clearTimeout(tipTimer);
  gesture = held = null;
  lens.setAttribute('hidden','');
  clearClue();
  if(index!==undefined){
    endless.campaign();
    data.current=index;
  }
  const run=endless.current;
  game=run?run.board:puzzle(data.current);
  n=game.size;
  const entry=run?run.progress:data.levels[data.current];
  paths = valid(game,entry?.paths) ? entry.paths : blank(game);
  history = Array.isArray(entry?.history) ? entry.history.slice(-48).filter(item=>valid(game,item)) : [];
  $('#choose span').textContent=run?'Levels':'Level '+(data.current+1);
  $('#choose').setAttribute('aria-pressed',String(!run));
  $('#modeTitle').textContent=run?(n+'×'+n+' · '+run.round):'Endless';
  $('#endless').setAttribute('aria-pressed',String(!!run));
  $('#endless').setAttribute('aria-label',run?'Endless · '+endless.label+' · Puzzle '+run.round:'Endless play');
  $('#lagoon').setAttribute('viewBox','0 0 '+(n*100)+' '+(n*100));
  board.setAttribute('aria-label',n+' by '+n+' puzzle board');
  touch.style.setProperty('--n',n);
  touch.replaceChildren();
  cells.length = 0;
  let grid = '';
  for (let cell=0;cell<n*n;cell++) {
    grid += '<g transform="'+centre(cell)+'"><rect x="-48" y="-48" width="96" height="96" rx="14" fill="#061f44" fill-opacity=".72" stroke="#78e6ff" stroke-opacity=".14" stroke-width="1.5"/><circle r="3" fill="#96eaff" opacity=".27"/></g>';
    const button = document.createElement('button');
    if (game.ends[cell] !== undefined) button.className = 'animal';
    button.tabIndex = cell === 0 ? 0 : -1;
    button.addEventListener('click',e => {
      if (e.detail === 0 && !gesture) tap(cell);
    });
    touch.append(button);
    cells.push(button);
  }
  $('#seabed')?.remove();
  $('#lagoon').insertAdjacentHTML('afterbegin','<g id="seabed">'+grid+'</g>');
  save();
  render();
}

function renderRoutes() {
  let s = '';
  paths.forEach((path,id) => {
    if (!path.length) return;
    const points = path.map(cell => x(cell)+','+y(cell)).join(' ');
    s += '<g fill="none" stroke="'+colours[id]+'" stroke-linecap="round" stroke-linejoin="round"><polyline points="'+points+'" stroke-width="42" opacity=".13"/><polyline points="'+points+'" stroke-width="29" opacity=".24"/><polyline points="'+points+'" stroke-width="20"/><polyline points="'+points+'" stroke-width="8" stroke="white" opacity=".18"/></g>';
    if (!paired(game,path)) s += '<circle cx="'+x(path.at(-1))+'" cy="'+y(path.at(-1))+'" r="14" fill="'+colours[id]+'" stroke="white" stroke-width="3"/>';
  });
  $('#routes').innerHTML = s;
}

function renderLife(pop) {
  let s = '';
  for (const [pos,id] of Object.entries(game.pearls)) {
    const caught = paths[id].includes(+pos);
    s += '<g transform="'+centre(+pos)+' scale('+(caught ? .6 : n>=8?1.12:.9)+') translate(-50 -50)" color="'+colours[id]+'"><use href="#pearl"/></g>';
  }
  for (const [pos,id] of Object.entries(game.ends)) {
    const lit = held?.id === id;
    const done = paired(game,paths[id]);
    s += '<g transform="'+centre(+pos)+'" color="'+colours[id]+'" fill="currentColor">'+
      '<circle r="44" opacity="'+(lit ? .26 : done ? .14 : .05)+'"/>'+
      (lit ? '<circle r="45" fill="none" stroke="currentColor" stroke-width="3"/>' : '')+
      '<g transform="scale('+(n>=8?1:.86)+') translate(-50 -50)"><g '+(pop===id?'class="swim"':'')+'><use href="#'+shapes[id]+'"/></g></g></g>';
  }
  $('#life').innerHTML = s;
}

function render(pop) {
  renderRoutes();
  renderLife(pop);
  cells.forEach((button,cell) => {
    const id = owner(game,paths,cell);
    const bead = game.pearls[cell];
    let detail = id !== -1 ? animals[id]+(game.ends[cell] === id ? (paired(game,paths[id])?' connected':'') : ' trail') : 'open';
    if (bead !== undefined) detail += ', '+animals[bead]+' pearl';
    if (button.detail!==detail) {
      button.detail=detail;
      button.setAttribute('aria-label','Row '+(Math.floor(cell/n)+1)+', column '+(cell%n+1)+', '+detail);
    }
  });
  const count = paths.filter(p=>paired(game,p)).length;
  // Every full cover has one fewer link than squares per pair.
  const links = paths.reduce((sum,p)=>sum+Math.max(0,p.length-1),0);
  const percent = Math.floor(links*100/(n*n-paths.length));
  $('#ring').style.setProperty('--done',percent+'%');
  $('#filled').textContent = percent+'% filled';
  $('#pairs').textContent = count+' / '+paths.length+' pairs';
  $('#undo').disabled = history.length === 0;
  $('#reset').disabled = !paths.some(p=>p.length);
  $('#hint').disabled = solved(game,paths);
  clearTimeout(tipTimer);
  const done = solved(game,paths);
  $('#continue').hidden = !done;
  $('#continue').textContent = nextLabel();
  $('#instruction').hidden = done;
  instructions();
}

function instructions() {
  const beads = Object.keys(game.pearls).filter(k=>!paths[game.pearls[k]].includes(+k));
  $('#instruction').textContent = !saved ? 'Storage unavailable. Progress may not be saved.' :
    paths.every(p=>paired(game,p)) ? 'Fill every square to finish.' :
    beads.length ? 'Pass through pearls with a matching colour.' :
    paths.some(p=>p.length) ? 'Connect each pair and fill every square.' :
    'Drag between matching creatures. Fill every square.';
}
function tip(text,ms=2000) {
  clearTimeout(tipTimer);
  $('#instruction').textContent = text;
  tipTimer = setTimeout(instructions,ms);
}
function clearClue() {
  clearTimeout(clueTimer);
  preview = null;
  clueIndex = 0;
  $('#echo').replaceChildren();
}
function showClue() {
  const start = preview ? clueIndex : (held?.id ?? 0);
  clearClue();
  preview = hint(game,paths,start);
  if (!preview) return;
  const {id,path} = preview;
  clueIndex = (id+1)%paths.length;
  const points = path.map(c=>x(c)+','+y(c)).join(' ');
  $('#echo').innerHTML = '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline stroke="'+colours[id]+'" stroke-width="16" class="trace" pathLength="1" stroke-dasharray="1" points="'+points+'"/><polyline stroke="white" stroke-width="5" stroke-dasharray="5 13" points="'+points+'"/></g>';
  tip('Try this route for the '+animals[id]+'.',3800);
  clueTimer = setTimeout(clearClue,3800);
}

function commit(before) {
  if (JSON.stringify(before) === JSON.stringify(paths)) {render();return;}
  history = [...history.slice(-47),before];
  const pop = paths.findIndex((path,id)=>paired(game,path) && !paired(game,before[id]));
  save();
  render(pop);
  globalThis.canopySound?.play(solved(game,paths)?'win':pop>=0?'pair':'move');
  if (solved(game,paths)) winTimer = setTimeout(winScreen,500);
}

function begin(cell) {
  clearClue();
  clearTimeout(winTimer);
  gesture = {before:paths,moved:false,changed:false};
  const extend = held && step(game,paths,held,cell);
  if (extend) {
    held = extend;
    gesture.changed = true;
    paths = assign(paths,held);
  } else {
    held = pickup(game,paths,cell);
  }
  render();
  if (!held) {
    const bead = game.pearls[cell];
    tip(bead===undefined?'Start on a creature or a trail.':'This pearl belongs to the '+animals[bead]+'.');
  }
}
function travel(cell) {
  if (!held || cell===held.path.at(-1) || paired(game,held.path)) return;
  gesture.moved = true;
  const next = step(game,paths,held,cell);
  if (!next) return;
  if(next.path.length>held.path.length&&!paired(game,next.path))globalThis.canopySound?.play('tick',(next.path.length-2)%5);
  held = next;
  paths = assign(paths,held);
  gesture.changed = true;
  return true;
}
function end() {
  if (!gesture) return;
  lens.setAttribute('hidden','');
  const {before,changed,moved} = gesture;
  gesture = null;
  if (!held) return;
  if (held && !changed && !moved) {
    // A tap on an animal clears its previous route. Tapping the trail
    // shortens it, leaving the cut end ready for the next tap.
    paths = assign(paths,held);
  }
  if (held && paired(game,held.path)) held = null;
  commit(before);
}
function tap(cell) {
  if (solved(game,paths)) return;
  begin(cell);
  end();
}

// Sample the segment between pointer events. Fast swipes across an entire
// row on a small phone still visit each intermediate square in order.
function point(event) {
  const rect = board.getBoundingClientRect();
  return {x:n*(event.clientX - rect.left)/rect.width,y:n*(event.clientY - rect.top)/rect.height};
}
function at(p) {
  return p.x<0||p.y<0||p.x>=n||p.y>=n ? -1 : Math.floor(p.y)*n + Math.floor(p.x);
}
// A small loupe keeps the precise drag position visible above the
// fingertip. In short landscape viewports it can move below the finger.
function magnify(cell,rect){
  if(!gesture?.lens || cell<0 || !held || gesture.displayed===cell)return;
  gesture.displayed=cell;
  const reach=260;
  const origin=c=>Math.max(0,Math.min(n*100-reach,c-reach/2));
  const cx=x(cell),cy=y(cell);
  const dx=rect.width*cx/(n*100),dy=rect.height*cy/(n*100);
  lens.setAttribute('viewBox',[origin(cx),origin(cy),reach,reach].join(' '));
  $('#target').setAttribute('x',cx-47);
  $('#target').setAttribute('y',cy-47);
  lens.style.setProperty('left',Math.max(54,Math.min(rect.width-54,dx))+'px');
  lens.style.setProperty('top',(rect.top+dy>156 ? dy-148 : dy+48)+'px');
  lens.removeAttribute('hidden');
}
board.addEventListener('pointerdown',e=>{
  if (gesture || e.button !== 0 || !e.isPrimary || solved(game,paths)) return;
  const p = point(e), cell = at(p);
  if (cell<0) return;
  e.preventDefault();
  board.setPointerCapture(e.pointerId);
  begin(cell);
  gesture.pointer = e.pointerId;
  gesture.last = p;
  const rect=board.getBoundingClientRect();
  gesture.lens=n>=8&&e.pointerType==='touch'&&rect.width/n<36;
  magnify(cell,rect);
});
function motion(e) {
  if (gesture?.pointer!==e.pointerId) return;
  const p = point(e), prev = gesture.last;
  const dx=p.x-prev.x, dy=p.y-prev.y;
  const samples = Math.ceil(Math.hypot(dx,dy)*6);
  let changed=false;
  for(let i=1;i<=samples;i++) {
    const pos = {x:prev.x+dx*i/samples,y:prev.y+dy*i/samples};
    const cell = at(pos);
    if (cell<0 || Math.hypot(pos.x%1-.5,pos.y%1-.5)>.54) continue;
    if(travel(cell))changed=true;
  }
  // One render per event, even if a quick swipe crossed many cells.
  if(changed)render();
  if(gesture.lens)magnify(at(p),board.getBoundingClientRect());
  gesture.last = p;
}
board.addEventListener('pointermove',motion);
board.addEventListener('pointerup',e=>{
  if (gesture?.pointer!==e.pointerId) return;
  motion(e);
  end();
});
board.addEventListener('lostpointercapture',e=>{if(gesture?.pointer===e.pointerId) end()});
board.addEventListener('pointercancel',e=>{if(gesture?.pointer===e.pointerId) end()});
document.addEventListener('visibilitychange',()=>{if (document.hidden) end()});

touch.addEventListener('keydown',e=>{
  const i=cells.indexOf(e.target), col=i%n;
  const next = {ArrowUp:i-n,ArrowDown:i+n,ArrowLeft:col?i-1:-1,ArrowRight:col===n-1?-1:i+1}[e.key];
  if (!cells[next]) return;
  e.preventDefault();
  cells[i].tabIndex=-1;
  cells[next].tabIndex=0;
  cells[next].focus();
});

function openPanel(content) {
  clearTimeout(winTimer);
  clearClue();
  panel.innerHTML = content;
  modal.showModal();
  modal.scrollTop = 0;
}
function pickMode(){
  if(gesture)return;
  openPanel(modePicker(data.endless,'tide','heading',solved(game,paths),tideModes));
}
function levels(size = reefs.find(r=>data.current<r.start+r.count).size) {
  if(gesture)return;
  let html='<h2 id="heading">Choose a level</h2><div class="sizes" role="group" aria-label="Grid size">';
  for (const r of reefs) {
    html+='<button data-size="'+r.size+'" aria-pressed="'+(size===r.size)+'">'+r.size+'×'+r.size+'</button>';
  }
  html+='</div>';
  const r=reefs.find(r=>r.size===size);
  let buttons='',solvedCount=0;
  for(let i=r.start;i<r.start+r.count;i++){
    const done=data.levels[i]?.done;
    if(done)solvedCount++;
    buttons+='<button data-level="'+i+'" aria-label="Level '+(i+1)+(done?', completed':'')+'"'+(done?' class="done"':'')+(data.current===i?' aria-current="true"':'')+'>'+(i+1)+'</button>';
  }
  html+='<h3>'+r.name+' <span>'+solvedCount+' / '+r.count+'</span></h3><div class="levels">'+buttons+'</div>';
  html+='<button class="campaignEndless" data-action="endless">∞ &nbsp; Endless play</button>';
  if(modal.open)panel.innerHTML=html;
  else openPanel(html);
}
function nextLabel(){
  return endless.current?'Next puzzle':data.current===levelCount-1?'Endless play':'Next level';
}
function winScreen() {
  const run=endless.current;
  const all=Array.from({length:levelCount},(_,i)=>data.levels[i]?.done).every(Boolean);
  const number=run?run.round:data.current+1;
  const id=(number-1)%paths.length;
  const title=run?'Puzzle '+number+' complete':all?'All reefs explored!':'Level '+number+' complete';
  const note=run?endless.label+' · '+run.solved+' solved. All '+n*n+' squares are full.':
    all?'You’ve brought every pair together across all '+levelCount+' levels.':'Every pair is together and every square is full.';
  openPanel('<div class="victory"><svg class="mascot swim" viewBox="0 0 100 100" fill="currentColor" style="color:'+colours[id]+'" aria-hidden="true"><use href="#'+shapes[id]+'"/></svg>'+
    '<h2 id="heading">'+title+'</h2><p>'+note+'</p><button class="primary" data-action="next">'+nextLabel()+'</button>'+
    '<button class="secondary" data-action="again">Play again</button></div>');
}
function next() {
  if(endless.current){endless.next();load();}
  else if(data.current+1<levelCount)load(data.current+1);
  else pickMode();
}
$('#endless').onclick=pickMode;
$('#help').onclick=()=>openPanel(`<h2 id="heading">How to play</h2>
  <p>Drag between two matching creatures. Move up, down, left or right without crossing another trail. You can also tap one square at a time.</p>
  <p>Fill every square. In Endless and from level 5, collect each pearl with a trail that matches its coloured rim.</p>
  <p>Trace backwards to shorten a trail, or tap a creature to clear its trail. Undo takes back the last move, including a reset.</p>
  <p>Hint previews one solution. Tap it again to see another pair. You may need to reroute earlier trails.</p>
  <p>Tap the level button to choose a grid from 4×4 to 12×12. On larger grids, a magnifier follows your finger as you drag.</p>
  <p>Endless makes fresh puzzles on this device, even offline. Mixed visits every size from 5×5 to 12×12.</p>
  <button class="primary" data-action="close">Got it</button>`);
$('#choose').onclick=()=>levels();
$('#continue').onclick=next;
$('#close').onclick=()=>modal.close();
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();}});
panel.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b) return;
  if(b.dataset.size){
    levels(Number(b.dataset.size));
    panel.querySelector('.sizes [aria-pressed=true]')?.focus({preventScroll:true});
    return;
  }
  modal.close();
  const {difficulty,action}=b.dataset;
  if(difficulty){
    endless.select(difficulty,!!data.endless.runs[difficulty]?.progress?.finished);
    load();
    return;
  }
  if(b.dataset.level!==undefined) load(Number(b.dataset.level));
  if(action==='endless') pickMode();
  if(action==='skip'&&endless.current)openPanel(skipPrompt('heading',endless.current));
  if(action==='next'||action==='new') next();
  if(b.dataset.action==='again') reset();
});
function reset() {
  clearClue();
  clearTimeout(winTimer);
  held=null;
  const prev = paths;
  paths = blank(game);
  commit(prev);
}
$('#reset').onclick=reset;
$('#undo').onclick=()=>{
  if (!history.length || gesture) return;
  clearTimeout(winTimer);
  clearClue();
  held = null;
  paths = history.pop();
  save();
  render();
};
$('#hint').onclick=showClue;
load();
