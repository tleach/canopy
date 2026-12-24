import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as engine from '../dist/slip-engine.js';

const read=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const source=read('slip.js').replace(/^import .*?;$/gm,'');
const markup=read('slip.html');
const key='canopy.slip.v1';

// The game runs offline with a virtual monotonic clock. For a restart,
// transfer only the JSON that the real event handlers saved on the device.
function start(storage=new Map()){
  const nodes={},timers=new Map();
  let time=0,serial=0;
  class Element{
    events={}; children=[]; open=false; dataset={}; classes=new Set();
    style={setProperty(name,value){this[name]=value}};
    classList={
      add:name=>this.classes.add(name),
      remove:name=>this.classes.delete(name),
      toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)
    };
    set innerHTML(text){
      this.html=text;
      for(const [,id] of text.matchAll(/ id="([^"]+)"/g))nodes[id]=new Element();
    }
    get innerHTML(){return this.html}
    append(...children){this.children.push(...children)}
    replaceChildren(...children){this.children=children}
    setAttribute(k,v){this[k]=String(v)}
    removeAttribute(k){delete this[k]}
    addEventListener(name,fn){this.events[name]=fn}
    focus(){document.activeElement=this}
    getBoundingClientRect(){return {width:600,height:600,left:24,top:65}}
    showModal(){this.open=true}
    close(){this.open=false;this.onclose?.()}
  }
  const document=new Element(),window=new Element();
  document.innerHTML=markup;
  document.getElementById=k=>nodes[k];
  document.createElement=()=>new Element();
  function timer(fn,delay,repeat=false){
    timers.set(++serial,{fn,at:time+delay,every:repeat?delay:0});
    return serial;
  }
  function advance(ms){
    const until=time+ms;
    for(;;){
      const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next||next[1].at>until)break;
      const [id,task]=next;
      time=task.at;
      if(task.every)task.at+=task.every;else timers.delete(id);
      task.fn();
    }
    time=until;
  }
  vm.runInNewContext(source,{
    ...engine,document,window,navigator:{onLine:false},matchMedia:()=>({matches:true}),
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))},
    performance:{now:()=>time},setTimeout:timer,setInterval:(fn,delay)=>timer(fn,delay,true),
    clearTimeout:id=>timers.delete(id),clearInterval:id=>timers.delete(id)
  },{filename:'slip.js'});
  const saved=()=>JSON.parse(storage.get(key));
  const game=()=>{const {mode,games}=saved();return games[mode]};
  function press(id){
    assert.ok(nodes[id]?.onclick&&!nodes[id].disabled,'Button available: '+id);
    nodes[id].onclick();
  }
  function tapCell(cell,n){
    const rect=nodes.board.getBoundingClientRect();
    nodes.board.onclick({
      detail:1,pointerType:'touch',preventDefault(){},
      clientX:rect.left+(cell%n+.5)*rect.width/n,
      clientY:rect.top+(Math.floor(cell/n)+.5)*rect.height/n
    });
  }
  function hide(hidden){
    document.hidden=hidden;
    document.events.visibilitychange();
  }
  return {nodes,storage,saved,game,advance,press,tapCell,hide,leave:window.events.pagehide};
}

test('Slipstream · taps on a shaft release only clear paths. Reload and undo restore the board',()=>{
  let ui=start();
  const first=engine.puzzle(1);
  assert.equal(ui.saved().mode,'drift');
  assert.equal(ui.game().level,1);
  const closed=first.paths.findIndex((_,i)=>engine.block(first,[],i));
  const open=engine.hint(first,[]);
  ui.tapCell(first.paths[closed].at(-1),first.n);
  assert.deepEqual(ui.game().gone,[]);
  ui.advance(750);
  ui.tapCell(first.paths[open][0],first.n);
  assert.deepEqual(ui.game().gone,[open]);
  ui.tapCell(first.paths[open].at(-1),first.n);
  assert.deepEqual(ui.game().gone,[open]);
  ui.advance(90000);
  assert.equal(ui.game().left,engine.budget(first));
  ui=start(ui.storage);
  assert.deepEqual(ui.game().gone,[open]);
  ui.press('undo');
  assert.deepEqual(ui.game().gone,[]);
  assert.ok(ui.nodes.undo.disabled);
  assert.deepEqual(start(ui.storage).game(),ui.game());
});

test('Slipstream · hint, keyboard activation, final exit and next level survive interruption',()=>{
  let ui=start();
  const board=engine.puzzle(1);
  let gone=[];
  for(let turn=0;turn<board.paths.length;turn++){
    const id=engine.hint(board,gone);
    ui.press('hint');
    assert.deepEqual(ui.game().gone,gone);
    ui.nodes.keys.children[id].onclick({detail:0});
    gone=engine.release(board,gone,id);
    assert.deepEqual(ui.game().gone,gone);
    ui.advance(300);
  }
  ui=start(ui.storage);
  assert.equal(ui.nodes.next.hidden,false);
  ui.press('next');
  assert.equal(ui.game().level,2);
  assert.deepEqual(ui.game().gone,[]);
  assert.equal(start(ui.storage).game().level,2);
});

test('Slipstream · Time trial uses active time only and each mode keeps a separate run',()=>{
  let ui=start();
  const board=engine.puzzle(1),budget=engine.budget(board);
  const first=engine.hint(board,[]),second=engine.hint(board,[first]);
  ui.tapCell(board.paths[first].at(-1),board.n);
  const drift=ui.game();
  ui.press('rush');
  assert.deepEqual(ui.game().gone,[]);
  ui.advance(70000);
  assert.equal(ui.game().left,budget);
  ui.tapCell(board.paths[first].at(-1),board.n);
  ui.advance(2435);
  ui.hide(true);
  assert.equal(ui.game().left,budget-2435);
  ui.advance(90000);
  ui.hide(false);
  assert.equal(ui.game().left,budget-2435);
  ui.advance(1000);
  ui.tapCell(board.paths[second].at(-1),board.n);
  ui.advance(1678);
  ui.leave();
  const rush=ui.game();
  assert.deepEqual(rush.gone,[first,second]);
  assert.equal(rush.left,budget-2435-1678);
  ui=start(ui.storage);
  assert.equal(ui.saved().mode,'rush');
  ui.advance(90000);
  assert.deepEqual(ui.game(),rush);
  ui.press('drift');
  assert.deepEqual(ui.game(),drift);
  ui.press('rush');
  assert.deepEqual(ui.game(),rush);
});

test('Slipstream · Time trial pauses during instructions. Undo does not refund elapsed time',()=>{
  const ui=start();
  const board=engine.puzzle(1),budget=engine.budget(board);
  const first=engine.hint(board,[]);
  ui.press('rush');
  ui.press('hint');
  ui.advance(40000);
  assert.equal(ui.game().left,budget);
  ui.tapCell(board.paths[first][1],board.n);
  ui.advance(1750);
  ui.press('help');
  assert.ok(ui.nodes.modal.open);
  ui.advance(60000);
  ui.press('accept');
  ui.press('undo');
  assert.equal(ui.game().left,budget-1750);
  assert.deepEqual(ui.game().gone,[]);
  ui.tapCell(board.paths[first].at(-1),board.n);
  ui.advance(300);
  ui.press('restart');ui.press('cancel');
  assert.deepEqual(ui.game().gone,[first]);
  ui.press('restart');ui.press('accept');
  assert.deepEqual(ui.game().gone,[]);
  assert.equal(ui.game().left,budget);
});

test('Slipstream · blocked storage still allows untimed play',()=>{
  const unavailable=()=>{throw Error('Storage disabled')};
  const ui=start({get:unavailable,set:unavailable});
  const board=engine.puzzle(1);
  ui.tapCell(board.paths[engine.hint(board,[])][0],board.n);
  assert.equal(ui.nodes.storage.hidden,false);
  assert.equal(Number(ui.nodes.left.textContent),board.paths.length-1);
  ui.press('undo');
  assert.equal(Number(ui.nodes.left.textContent),board.paths.length);
});

test('Slipstream · invalid or truncated saves cannot skip blocked arrows',()=>{
  const board=engine.puzzle(1);
  const closed=board.paths.findIndex((_,i)=>engine.block(board,[],i));
  const impossible={level:1,gone:[closed],left:engine.budget(board)};
  for(const raw of ['{','null',JSON.stringify({mode:'drift',games:{drift:impossible}})]){
    const ui=start(new Map([[key,raw]]));
    assert.deepEqual(ui.game().gone,[]);
    assert.equal(ui.game().level,1);
    assert.ok(ui.nodes.undo.disabled);
  }
});

test('Slipstream · a blocked tap starts the trial. Timeouts persist until a retry or mode change',()=>{
  let ui=start();
  const board=engine.puzzle(1),budget=engine.budget(board);
  const closed=board.paths.findIndex((_,i)=>engine.block(board,[],i));
  const open=engine.hint(board,[]);
  ui.press('rush');
  ui.tapCell(board.paths[closed][0],board.n);
  assert.match(ui.nodes.note.textContent,/Blocked/);
  assert.deepEqual(ui.game().gone,[]);
  ui.advance(budget-100);
  assert.equal(ui.nodes.modal.open,false);
  ui.advance(100);
  assert.equal(ui.game().left,0);
  assert.ok(ui.nodes.modal.open);
  assert.ok(ui.nodes.hint.disabled);
  ui.tapCell(board.paths[open][0],board.n);
  assert.deepEqual(ui.game().gone,[]);
  ui=start(ui.storage);
  assert.ok(ui.nodes.modal.open);
  ui.press('cancel');
  assert.equal(ui.saved().mode,'drift');
  ui.press('rush');
  assert.ok(ui.nodes.modal.open);
  ui.press('accept');
  assert.equal(ui.game().left,budget);
  assert.equal(ui.nodes.modal.open,false);
  ui.tapCell(board.paths[open][0],board.n);
  assert.deepEqual(ui.game().gone,[open]);
});
