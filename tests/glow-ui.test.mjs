import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as engine from '../dist/glow-engine.js';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const source=read('glow.js').replace(/^import .*?;$/gm,'');
const markup=read('glow.html');
const key='canopy.glow.v1';

function fixture(chain,moon,overrides={},mode='moves'){
  const cells=Array.from({length:36},(_,i)=>i%5);
  for(const id of chain)cells[id]=0;
  const game={board:{cells,moon},moves:0,moons:0,score:0,left:60000,...overrides};
  return new Map([[key,JSON.stringify({mode,games:{[mode]:game},best:{[mode]:game.score}})]]);
}

// Load the real UI and engine with deterministic refills and a virtual clock.
// Only serialised state passes between instances on a simulated reload.
function start(storage=new Map()){
  const nodes={}, timers=new Map();
  let time=0, serial=0, seed=613;
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  class Element {
    events={}; children=[]; style={setProperty(k,v){this[k]=v}};
    open=false; className=''; frames=[];
    classList={toggle:(name,on)=>{
      const active=new Set(this.className.split(' ').filter(Boolean));
      if(on)active.add(name);else active.delete(name);
      this.className=[...active].join(' ');
    }};
    set innerHTML(text){
      this.html=text;
      for(const [,id] of text.matchAll(/ id="([^"]+)"/g))nodes[id]=new Element();
      if(text.startsWith('<span class="fly"'))this.firstElementChild=new Element();
    }
    get innerHTML(){return this.html}
    insertAdjacentHTML(_,text){this.innerHTML=this.innerHTML+text}
    setAttribute(k,v){this[k]=String(v)}
    addEventListener(type,fn){this.events[type]=fn}
    append(b){this.children.push(b)}
    getBoundingClientRect(){return {width:312,height:312,left:22,top:118}}
    setPointerCapture(){}
    animate(frames){this.frames=frames}
    showModal(){this.open=true}
    close(){this.open=false;this.onclose?.()}
  }
  const document=new Element(),window=new Element();
  document.innerHTML=markup;
  document.getElementById=id=>nodes[id];
  document.createElement=()=>new Element();
  function timer(fn,delay,repeat=false){
    timers.set(++serial,{fn,at:time+delay,repeat:repeat?delay:0});
    return serial;
  }
  function advance(ms){
    const until=time+ms;
    for(;;){
      const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next||next[1].at>until)break;
      const [id,task]=next;
      time=task.at;
      if(task.repeat)task.at+=task.repeat;else timers.delete(id);
      task.fn();
    }
    time=until;
  }
  vm.runInNewContext(source,{
    ...engine,newBoard:()=>engine.newBoard(rng),play:(board,path,moons)=>engine.play(board,path,moons,rng),
    window,document,matchMedia:()=>({matches:false}),performance:{now:()=>time},
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))},
    setTimeout:timer,setInterval:(fn,delay)=>timer(fn,delay,true),
    clearTimeout:id=>timers.delete(id),clearInterval:id=>timers.delete(id)
  },{filename:'glow.js'});
  const saved=()=>JSON.parse(storage.get(key));
  const game=()=>{const {mode,games}=saved();return games[mode]};
  function press(id){
    assert.ok(nodes[id]?.onclick&&!nodes[id].disabled,'Button available: '+id);
    nodes[id].onclick();
  }
  function pointer(type,i,pointerId=1){
    const field=nodes.field,r=field.getBoundingClientRect();
    field.events[type]({pointerId,button:0,preventDefault(){},
      clientX:r.left+(i%6+.5)*r.width/6,clientY:r.top+(Math.floor(i/6)+.5)*r.height/6});
  }
  function tap(i){pointer('pointerdown',i);pointer('pointerup',i)}
  function drag(path){
    pointer('pointerdown',path[0]);
    for(const i of path.slice(1,-1))pointer('pointermove',i);
    pointer('pointerup',path.at(-1));
  }
  function hide(hidden){
    document.hidden=hidden;
    document.events.visibilitychange();
  }
  return {nodes,storage,saved,game,advance,press,pointer,tap,drag,hide,leave:window.events.pagehide};
}

test('Glowtrail · tapped chains fall in column order and the moon follows its firefly',()=>{
  const path=[18,24,30,31,25];
  const ui=start(fixture(path,12));
  const {collect,tiles,score,remaining}=ui.nodes;
  assert.equal(tiles.children.length,36);
  assert.ok(collect.disabled);
  for(const i of path)ui.tap(i);
  assert.equal(ui.game().moves,0);
  assert.ok(!collect.disabled);
  ui.press('collect');
  assert.equal(ui.game().score,5);
  assert.equal(Number(score.textContent),5);
  assert.equal(Number(remaining.textContent),29);
  assert.equal(ui.game().board.moon,30);
  assert.equal(tiles.children[30].frames[0].transform,'translateY(-300%)');
  assert.equal(tiles.children[0].frames[0].opacity,0);
  assert.match(tiles.children[30]['aria-label'],/moonlit/);
  assert.ok(collect.disabled);
  const reopened=start(ui.storage);
  assert.deepEqual(reopened.game(),ui.game());
  assert.equal(Number(reopened.nodes.best.textContent),5);
});

test('Glowtrail · a quick drag fills skipped cells, closes a loop, and earns a fifth moon',()=>{
  const path=[0,1,2,8,7,1];
  const ui=start(fixture(path,35,{moons:4,score:42,moves:5}));
  ui.pointer('pointerdown',0);
  ui.pointer('pointermove',2);
  assert.equal(ui.nodes.line.points,'50,50 150,50 250,50');
  ui.pointer('pointerup',2,2);
  ui.pointer('pointercancel',2);
  assert.equal(ui.nodes.line.points,'');
  assert.equal(ui.game().moves,5);
  const expected=engine.play(ui.game().board,path,4);
  ui.drag([0,2,8,7,1]);
  assert.equal(ui.game().moves,6);
  assert.equal(ui.game().score,42+expected.cleared.length+20);
  assert.equal(ui.game().moons,5);
  assert.match(ui.nodes.note.textContent,/Colour sweep.*Five moons/);
  assert.ok(ui.nodes.tiles.children[ui.game().board.moon].firstElementChild.frames.length);
  assert.equal(ui.nodes.moons['aria-label'],'0 out of five moons for a bonus');
});

test('Glowtrail · each mode resumes its own progress and Sprint pauses on hide, help and page exit',()=>{
  let ui=start();
  ui.drag(engine.hint(ui.game().board.cells));
  const moves=ui.game();
  ui.press('sprint');
  ui.press('hint');
  ui.advance(3200);
  assert.equal(Number(ui.nodes.remaining.textContent),60);
  ui.drag(engine.hint(ui.game().board.cells));
  ui.advance(9250);
  ui.hide(true);
  assert.equal(ui.game().left,50750);
  ui.advance(70000);
  ui.hide(false);
  ui.advance(500);
  assert.equal(ui.game().left,50750);
  ui.tap(0);
  ui.advance(750);
  ui.press('help');
  ui.advance(90000);
  ui.press('ok');
  assert.equal(ui.game().left,50000);
  ui.tap(0);
  ui.advance(2555);
  ui.leave();
  const sprint=ui.game();
  assert.equal(sprint.left,47445);
  ui=start(ui.storage);
  ui.advance(90000);
  assert.deepEqual(ui.game(),sprint);
  ui.press('zen');
  for(let turn=0;turn<31;turn++)ui.drag(engine.hint(ui.game().board.cells));
  const zen=ui.game();
  assert.equal(zen.moves,31);
  assert.ok(!ui.nodes.modal.open);
  ui=start(ui.storage);
  assert.deepEqual(ui.game(),zen);
  ui.press('moves');
  assert.deepEqual(ui.game(),moves);
  ui.press('sprint');
  assert.deepEqual(ui.game(),sprint);
  ui.press('restart');
  ui.press('keep');
  assert.deepEqual(ui.game(),sprint);
  ui.press('restart');
  ui.press('ok');
  assert.equal(ui.game().left,60000);
  assert.equal(ui.game().moves,0);
  assert.deepEqual(ui.saved().games.zen,zen);
  assert.deepEqual(ui.saved().games.moves,moves);
});

test('Glowtrail · expiration during a gesture blocks the late release and survives reload',()=>{
  const ui=start(fixture([0,1],0,{left:500,moves:9,score:20},'sprint'));
  ui.pointer('pointerdown',0);
  ui.pointer('pointermove',1);
  ui.advance(600);
  ui.pointer('pointerup',1);
  assert.equal(ui.game().score,20);
  assert.equal(ui.game().moves,9);
  assert.equal(ui.game().left,0);
  assert.ok(ui.nodes.modal.open);
  const reopened=start(ui.storage);
  assert.ok(reopened.nodes.modal.open);
  reopened.press('ok');
  assert.equal(reopened.game().left,60000);
  assert.equal(reopened.game().score,0);
  assert.equal(reopened.saved().best.sprint,20);
});

test('Glowtrail · the 30th move finishes exactly once, with a persistent best after replay',()=>{
  let ui=start();
  for(let turn=1;turn<=30;turn++){
    const path=engine.hint(ui.game().board.cells);
    for(const i of path)ui.nodes.tiles.children[i].onclick({detail:0});
    ui.press('collect');
    assert.equal(ui.game().moves,turn);
    assert.equal(ui.nodes.modal.open,turn===30);
  }
  const final=ui.game();
  assert.ok(final.score>0);
  ui=start(ui.storage);
  assert.ok(ui.nodes.modal.open);
  ui.press('other');
  ui.drag(engine.hint(final.board.cells));
  assert.deepEqual(ui.game(),final);
  ui.press('moves');
  assert.ok(ui.nodes.modal.open);
  ui.press('ok');
  assert.equal(ui.game().moves,0);
  assert.equal(ui.game().score,0);
  assert.equal(ui.saved().best.moves,final.score);
});
