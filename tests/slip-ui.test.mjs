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
function start(storage=new Map(),hidden=false,reduced=true){
  const nodes={},timers=new Map();
  let time=0,serial=0;
  class Element{
    events={}; children=[]; open=false; dataset={}; classes=new Set();
    style={setProperty(name,value){this[name]=value}};
    classList={
      contains:name=>this.classes.has(name),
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
    getAttribute(k){return this[k]}
    removeAttribute(k){delete this[k]}
    addEventListener(name,fn){this.events[name]=fn}
    setPointerCapture(){}
    focus(){document.activeElement=this}
    getBoundingClientRect(){return {width:600,height:600,left:24,top:65}}
    showModal(){this.open=true}
    close(){this.open=false;this.onclose?.()}
  }
  const document=new Element(),window=new Element();
  document.hidden=hidden;
  const location=window.location={assign(url){this.href=url}};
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
    ...engine,document,window,location,navigator:{onLine:false},matchMedia:()=>({matches:reduced}),
    requestAnimationFrame:fn=>timer(()=>fn(time),16),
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
  function cellEvent(cell,n,h=n){
    const rect=nodes.board.getBoundingClientRect();
    return {
      pointerId:1,button:0,
      detail:1,pointerType:'touch',preventDefault(){},
      clientX:rect.left+(cell%n+.5)*rect.width/n,
      clientY:rect.top+(Math.floor(cell/n)+.5)*rect.height/h
    };
  }
  function tapCell(cell,n,h=n){
    nodes.board.onclick(cellEvent(cell,n,h));
  }
  function hide(hidden){
    document.hidden=hidden;
    document.events.visibilitychange();
  }
  return {nodes,storage,saved,game,advance,press,cellEvent,tapCell,hide,location,
    leave:window.events.pagehide,show:window.events.pageshow};
}

const board=engine.puzzle(1);
const closed=board.paths.findIndex((_,i)=>engine.block(board,[],i));
const open=engine.hint(board,[]);
const empty=Array.from({length:board.n**2},(_,i)=>i).find(i=>!board.paths.some(path=>path.includes(i)));
const standard=engine.budget(board,'drift'),sprint=engine.budget(board,'rush');
function clock(ms){
  const seconds=Math.ceil(ms/1000);
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
const storageFor=(games,mode='drift')=>new Map([[key,JSON.stringify({mode,games})]]);

function checkStrikes(ui,n){
  assert.equal(ui.game().strikes,n);
  assert.equal(ui.nodes.strikes['aria-label'],n+' of 3 strikes');
  for(let i=1;i<=3;i++)assert.equal(ui.nodes['strike'+i].classes.has('hit'),i<=n);
}

test('Slipstream · only blocked arrows earn strikes. Reload and undo preserve time and strikes',()=>{
  let ui=start();
  assert.equal(ui.saved().mode,'drift');
  assert.equal(ui.game().level,1);
  assert.equal(ui.game().layout,4);
  checkStrikes(ui,0);
  assert.ok(Number.isInteger(empty));
  ui.tapCell(empty,board.n);
  checkStrikes(ui,0);
  ui.advance(750);
  ui.tapCell(board.paths[closed].at(-1),board.n);
  assert.match(ui.nodes.note.textContent,/Blocked/);
  assert.deepEqual(ui.game().gone,[]);
  checkStrikes(ui,1);
  ui.advance(525);
  ui.tapCell(board.paths[open][0],board.n);
  ui.tapCell(board.paths[open].at(-1),board.n);
  assert.deepEqual(ui.game().gone,[open]);
  checkStrikes(ui,1);
  ui=start(ui.storage);
  assert.deepEqual(ui.game().gone,[open]);
  checkStrikes(ui,1);
  ui.advance(357);
  ui.press('undo');
  assert.deepEqual(ui.game().gone,[]);
  assert.equal(ui.game().left,standard-750-525-357);
  checkStrikes(ui,1);
  assert.ok(ui.nodes.undo.disabled);
});

test('Slipstream · third blocked move immediately ends the level and only a fresh attempt can continue',()=>{
  let ui=start();
  ui.tapCell(board.paths[open][0],board.n);
  const blocked=board.paths.flatMap((_,i)=>engine.block(board,[open],i)?[i]:[]);
  for(let i=1;i<=3;i++){
    ui.advance(551);
    ui.tapCell(board.paths[blocked[i-1]][0],board.n);
    checkStrikes(ui,i);
    assert.equal(ui.nodes.modal.open,i===3);
  }
  assert.equal(ui.nodes.heading.textContent,'Three strikes');
  let prevented=false;
  ui.nodes.modal.oncancel({preventDefault(){prevented=true}});
  assert.ok(prevented,'Escape cannot dismiss a failed attempt');
  assert.ok(ui.nodes.hint.disabled&&ui.nodes.undo.disabled);
  const lost=ui.game();
  assert.equal(lost.left,standard-3*551);
  ui.advance(standard);
  ui.tapCell(board.paths[engine.hint(board,[open])][0],board.n);
  assert.deepEqual(ui.game(),lost);
  ui=start(ui.storage);
  assert.ok(ui.nodes.modal.open);
  assert.equal(ui.nodes.heading.textContent,'Three strikes');
  assert.deepEqual(ui.game(),lost);
  ui.press('accept');
  assert.equal(ui.nodes.modal.open,false);
  assert.equal(ui.game().level,lost.level);
  assert.deepEqual(ui.game().gone,[]);
  checkStrikes(ui,0);
  assert.equal(ui.game().left,standard);
  ui.advance(1000);
  assert.equal(ui.nodes.counter.textContent,clock(standard-1000));
});

test('Slipstream · hint, keyboard activation, final exit and next level survive interruption',()=>{
  let ui=start();
  ui.nodes.keys.children[closed].onclick({detail:0});
  checkStrikes(ui,1);
  let gone=[];
  while(gone.length<board.paths.length){
    const id=engine.hint(board,gone);
    ui.press('hint');
    assert.deepEqual(ui.game().gone,gone);
    ui.nodes.keys.children[id].onclick({detail:0});
    gone=engine.release(board,gone,id);
    if(!gone.includes(closed)&&!engine.block(board,gone,closed))gone=engine.release(board,gone,closed);
    assert.deepEqual(ui.game().gone,gone);
    ui.advance(300);
  }
  const won=ui.game();
  assert.ok(ui.nodes.undo.disabled&&ui.nodes.hint.disabled);
  ui.advance(standard);
  assert.deepEqual(ui.game(),won);
  ui=start(ui.storage);
  ui.advance(standard);
  assert.deepEqual(ui.game(),won);
  assert.equal(ui.nodes.modal.open,false);
  assert.equal(ui.nodes.next.hidden,false);
  ui.press('next');
  assert.equal(ui.game().level,2);
  assert.deepEqual(ui.game().gone,[]);
  checkStrikes(ui,0);
  assert.equal(ui.game().left,engine.budget(engine.puzzle(2),'drift'));
  assert.equal(start(ui.storage).game().level,2);
});

test('Slipstream · both clocks start immediately and modes save independent attempts',()=>{
  let ui=start();
  assert.ok(standard>sprint&&sprint>0);
  assert.equal(ui.nodes.counter.textContent,clock(standard));
  ui.advance(1000);
  assert.equal(ui.nodes.counter.textContent,clock(standard-1000));
  ui.tapCell(board.paths[closed][0],board.n);
  ui.tapCell(board.paths[open][0],board.n);
  ui.advance(413);
  ui.press('rush');
  const drift=ui.saved().games.drift;
  assert.equal(drift.left,standard-1413);
  assert.equal(drift.strikes,1);
  assert.deepEqual(drift.gone,[open]);
  assert.deepEqual(ui.game().gone,[]);
  checkStrikes(ui,0);
  assert.equal(ui.nodes.counter.textContent,clock(sprint));
  ui.advance(2000);
  assert.equal(ui.nodes.counter.textContent,clock(sprint-2000));
  ui.leave();
  ui=start(ui.storage);
  assert.equal(ui.saved().mode,'rush');
  ui.advance(467);
  ui.press('drift');
  assert.deepEqual(ui.game(),drift);
  ui.press('rush');
  assert.equal(ui.game().left,sprint-2467);
  checkStrikes(ui,0);
});

test('Slipstream · clocks pause while hidden or in a dialog and resume on return',()=>{
  const ui=start(new Map(),true);
  ui.advance(standard);
  assert.equal(ui.game().left,standard);
  ui.hide(false);
  ui.advance(2435);
  ui.hide(true);
  assert.equal(ui.game().left,standard-2435);
  ui.advance(standard);
  ui.hide(false);
  ui.show();
  ui.advance(1000);
  ui.leave();
  assert.equal(ui.game().left,standard-3435);
  ui.advance(standard);
  ui.show();
  ui.advance(423);
  ui.press('help');
  assert.ok(ui.nodes.modal.open);
  ui.hide(true);
  ui.hide(false);
  ui.advance(standard);
  ui.press('accept');
  assert.equal(ui.game().left,standard-3858);
  ui.advance(321);
  ui.tapCell(board.paths[closed][0],board.n);
  ui.tapCell(board.paths[open][1],board.n);
  ui.press('restart');
  ui.advance(standard);
  ui.press('cancel');
  assert.deepEqual(ui.game().gone,[open]);
  checkStrikes(ui,1);
  ui.advance(301);
  ui.press('restart');
  assert.equal(ui.game().left,standard-3858-321-301);
  ui.press('accept');
  assert.deepEqual(ui.game().gone,[]);
  checkStrikes(ui,0);
  assert.equal(ui.game().left,standard);
});

test('Slipstream · old saves without strikes keep their level, arrows and remaining trial time',()=>{
  const maze=engine.puzzle(3,1),gone=[engine.hint(maze,[])];
  const old={level:3,gone,left:1000*(14+maze.paths.length*2)};
  const ui=start(storageFor({drift:old,rush:{...old,left:12456}}));
  assert.equal(ui.game().left,engine.budget(maze,'drift'));
  assert.equal(ui.game().level,3);
  assert.deepEqual(ui.game().gone,gone);
  checkStrikes(ui,0);
  ui.press('rush');
  assert.equal(ui.game().level,3);
  assert.deepEqual(ui.game().gone,gone);
  assert.equal(ui.game().left,12456);
  checkStrikes(ui,0);
  ui.advance(12500);
  assert.equal(ui.nodes.heading.textContent,'Time’s up');
  ui.press('accept');
  assert.equal(ui.game().level,3);
  assert.deepEqual(ui.game().gone,[]);
  assert.equal(ui.game().left,engine.budget(maze,'rush'));
});

test('Slipstream · blocked storage still allows timed play',()=>{
  const unavailable=()=>{throw Error('Storage disabled')};
  const ui=start({get:unavailable,set:unavailable});
  ui.tapCell(board.paths[open][0],board.n);
  assert.equal(ui.nodes.storage.hidden,false);
  assert.equal(Number(ui.nodes.left.textContent),board.paths.length-1);
  ui.press('undo');
  assert.equal(Number(ui.nodes.left.textContent),board.paths.length);
  ui.advance(standard);
  assert.equal(ui.nodes.heading.textContent,'Time’s up');
});

test('Slipstream · invalid or truncated saves cannot skip blocked arrows',()=>{
  const impossible={level:1,layout:2,gone:[closed],left:engine.budget(board)};
  for(const raw of ['{','null',JSON.stringify({mode:'drift',games:{drift:impossible}})]){
    const ui=start(new Map([[key,raw]]));
    assert.deepEqual(ui.game().gone,[]);
    assert.equal(ui.game().level,1);
    assert.ok(ui.nodes.undo.disabled);
  }
});

test('Slipstream · Sprint expires without input. Retry resets the clock and cancel returns to the library',()=>{
  let ui=start();
  ui.press('rush');
  assert.equal(ui.nodes.timeBar.style.transform,'scaleX(1)');
  ui.advance(sprint/2);
  assert.equal(ui.nodes.timeBar.style.transform,'scaleX(0.5)');
  ui.advance(sprint/2-100);
  assert.equal(ui.nodes.modal.open,false);
  assert.equal(ui.nodes.counter.textContent,'0:01');
  assert.ok(ui.nodes.timeBar.classes.has('urgent'));
  ui.advance(100);
  assert.equal(ui.game().left,0);
  assert.equal(ui.nodes.counter.textContent,'0:00');
  assert.equal(ui.nodes.timeBar.style.transform,'scaleX(0)');
  assert.ok(ui.nodes.modal.open);
  assert.equal(ui.nodes.heading.textContent,'Time’s up');
  assert.ok(ui.nodes.hint.disabled);
  ui.tapCell(board.paths[open][0],board.n);
  assert.deepEqual(ui.game().gone,[]);
  ui=start(ui.storage);
  assert.ok(ui.nodes.modal.open);
  ui.press('cancel');
  assert.equal(ui.location.href,'./');
  ui=start(ui.storage);
  ui.press('accept');
  assert.equal(ui.game().left,sprint);
  assert.equal(ui.nodes.modal.open,false);
  ui.tapCell(board.paths[open][0],board.n);
  assert.deepEqual(ui.game().gone,[open]);
});

test('Slipstream · a last exit after the deadline loses even before the next timer tick',()=>{
  let gone=[];
  while(gone.length<board.paths.length-1)gone=engine.release(board,gone,engine.hint(board,gone));
  const ui=start(storageFor({drift:{level:1,layout:2,gone,left:41,strikes:2}}));
  ui.advance(42);
  ui.tapCell(board.paths[engine.hint(board,gone)][0],board.n);
  assert.deepEqual(ui.game().gone,gone);
  assert.equal(ui.game().left,0);
  checkStrikes(ui,2);
  assert.equal(ui.nodes.heading.textContent,'Time’s up');
  assert.ok(ui.nodes.modal.open);
});

function animatedArrow(ui,id){
  // Supply the three SVG children for the animated arrow in the minimal DOM.
  const group=ui.nodes['stream'+id],Element=group.constructor;
  const line=new Element(),shine=new Element(),head=new Element();
  group.children=[line,shine,head];
  group.isConnected=true;
  group.firstElementChild=line;
  line.getTotalLength=()=>300;
  const curve=line.d=shine.d='M50,50 L350,50',origin=head.transform='translate(350,50)';
  return {group,line,shine,head,curve,origin};
}

test('Slipstream · blocked arrows return to their exact path even after repeated taps',()=>{
  const ui=start(new Map(),false,false);
  const {group,line,shine,head,curve,origin}=animatedArrow(ui,closed);
  for(let n=1;n<=2;n++){
    ui.tapCell(board.paths[closed][0],board.n);
    ui.advance(64);
    assert.notEqual(head.transform,origin);
    assert.notEqual(line.d,curve);
    checkStrikes(ui,1);
  }
  ui.advance(600);
  for(const item of [line,shine]){
    assert.equal(item.d,curve);
    assert.equal(item['stroke-dasharray'],undefined);
    assert.equal(item['stroke-dashoffset'],undefined);
  }
  assert.equal(head.transform,origin);
  assert.equal(group.display,'inline');
  assert.deepEqual(ui.game().gone,[]);
});

test('Slipstream · clearing a blocker mid-bounce cancels the bounce and animates the automatic exit once',()=>{
  const ui=start(new Map(),false,false);
  const follower=animatedArrow(ui,0),leader=animatedArrow(ui,6);
  tapArrow(ui,0);
  ui.advance(48);
  assert.notEqual(follower.head.transform,follower.origin);
  tapArrow(ui,6);
  assert.deepEqual(ui.game().gone,[6,0]);
  ui.advance(48);
  assert.notEqual(leader.head.transform,leader.origin);
  assert.equal(follower.head.transform,follower.origin);
  ui.advance(96);
  assert.notEqual(follower.head.transform,follower.origin);
  ui.advance(800);
  for(const arrow of [leader,follower]){
    assert.equal(arrow.group.display,'none');
    assert.equal(arrow.line.d,arrow.curve);
    assert.equal(arrow.head.transform,arrow.origin);
  }
  checkStrikes(ui,1);
});

test('Slipstream · an old level 103 stays intact until cleared, then advances to a larger maze',()=>{
  const old={level:103,gone:[7,2,1,9,6],left:23456,strikes:1};
  const ui=start(storageFor({drift:old,rush:{level:103,gone:[],strikes:0,left:40000}}));
  assert.deepEqual(ui.game(),{...old,layout:1});
  assert.equal(ui.nodes.size.textContent,'9×9');
  assert.equal(ui.nodes.left.textContent,8);
  const maze=engine.puzzle(103,1);
  let gone=old.gone;
  while(gone.length<maze.paths.length){
    const id=engine.hint(maze,gone);
    ui.tapCell(maze.paths[id].at(-1),maze.n);
    gone=engine.release(maze,gone,id);
    assert.deepEqual(ui.game().gone,gone);
  }
  ui.press('next');
  assert.equal(ui.game().layout,4);
  assert.equal(ui.game().level,104);
  assert.equal(ui.nodes.size.textContent,'25×28');
  assert.equal(ui.nodes.left.textContent,engine.puzzle(104).paths.length);
  ui.press('rush');
  assert.equal(ui.game().layout,4);
  assert.equal(ui.nodes.size.textContent,'25×28');
  assert.equal(ui.nodes.left.textContent,engine.puzzle(103).paths.length);
  assert.equal(ui.game().left,engine.budget(engine.puzzle(103),'rush'));
});

test('Slipstream · pinch and pan on a large board never play an arrow, hints and taps follow the viewport',()=>{
  const maze=engine.puzzle(103);
  const ui=start(storageFor({drift:{level:103,layout:4,gone:[],left:200000,strikes:0}}));
  const {board,locator,region,zoomLabel}=ui.nodes;
  function pointer(type,id,x,y){
    const e={type,pointerId:id,button:0,detail:1,clientX:24+x*600,clientY:65+y*600};
    if(type==='click')board.onclick(e);
    else board.events[type](e);
  }
  const view=()=>ui.nodes.maze.viewBox.split(' ').map(v=>Number(v)/100);
  assert.deepEqual(view(),[0,0,25,28]);
  ui.press('zoom');
  assert.deepEqual(view(),[8,8.96,9,10.08]);
  assert.equal(zoomLabel.textContent,'Fit');
  assert.equal(locator.hidden,undefined);
  assert.equal(Number(region.width),36);
  pointer('pointerdown',1,.5,.5);
  pointer('pointermove',1,.9,.8);
  pointer('pointerup',1,.9,.8);
  pointer('click',1,.9,.8);
  assert.ok(view()[0]<8&&view()[1]<8);
  assert.ok(Number(region.x)<32);
  pointer('pointerdown',1,.25,.5);
  pointer('pointerdown',2,.75,.5);
  pointer('pointermove',1,.125,.5);
  pointer('pointermove',2,.875,.5);
  pointer('pointerup',2,.875,.5);
  pointer('pointerup',1,.125,.5);
  pointer('click',1,.125,.5);
  assert.equal(view()[2],6);
  checkStrikes(ui,0);
  assert.deepEqual(ui.game().gone,[]);
  ui.press('hint');
  const id=engine.hint(maze,[]),end=maze.paths[id].at(-1);
  function tapPosition(){
    const [x,y,span,height]=view();
    const u=(end%maze.n+.5-x)/span,v=(Math.floor(end/maze.n)+.5-y)/height;
    assert.ok(u>0&&u<1&&v>0&&v<1);
    return [u,v];
  }
  tapPosition();
  ui.press('zoom');
  assert.deepEqual(view(),[0,0,25,28]);
  assert.equal(locator.hidden,'');
  ui.press('zoom');
  const [u,v]=tapPosition();
  for(const name of ['pointerdown','pointerup','click'])pointer(name,3,u,v);
  assert.deepEqual(ui.game().gone,[id]);
  checkStrikes(ui,0);
  ui.press('zoom');
  assert.equal(zoomLabel.textContent,'Zoom');
  assert.deepEqual(view(),[0,0,25,28]);
  assert.deepEqual(start(ui.storage).game(),ui.game());
});

test('Slipstream · freezing, pausing and switching modes preserve the active clock and number of freezes',()=>{
 let ui=start();
 ui.press('freeze');
 ui.advance(3200);
 ui.press('pause');
 assert.equal(ui.nodes.settings.hidden,false);
 assert.equal(ui.game().left,standard);
 assert.equal(ui.game().freezeLeft,6800);
 ui.advance(13000);
 assert.equal(ui.nodes.otherMode.textContent,'Switch to Sprint');
 ui.press('otherMode');
 assert.equal(ui.nodes.modal.open,false);
 assert.equal(ui.nodes.charges.textContent,'3');
 ui.press('pause');
 assert.equal(ui.nodes.otherMode.textContent,'Switch to Standard');
 ui.press('otherMode');
 ui=start(ui.storage);
 assert.equal(ui.game().charges,2);
 ui.advance(7800);
 assert.equal(ui.game().left,standard-1000);
 for(let i=0;i<2;i++){
  ui.press('freeze');
  ui.advance(10000);
 }
 assert.equal(ui.nodes.freeze.disabled,true);
 ui.press('pause');ui.press('retry');ui.press('accept');
 assert.equal(ui.nodes.charges.textContent,'3');
 assert.equal(ui.game().left,standard);
});

test('Slipstream · the coastal board keeps direct controls and coloured paths on both layers',()=>{
 const ui=start(storageFor({drift:{level:109,layout:4,gone:[],left:120000,strikes:0}}));
 const {nodes}=ui;
 const main=markup.split('<dialog')[0];
 for(const id of ['coast','drift','rush','pause','freeze','undo','hint','zoom','restart']){
  assert.ok(main.includes('id="'+id+'"'));
  assert.equal(markup.split('id="'+id+'"').length,2);
 }
 const colours=[...nodes.paths.innerHTML.matchAll(/class="stream" color="(#[0-9a-f]+)"/g)].map(m=>m[1]);
 assert.equal(colours.length,engine.puzzle(109).paths.length);
 assert.equal(new Set(colours).size,7);
 assert.equal(nodes.tray.style['--ratio'],26/30);
 assert.match(nodes.decks.innerHTML,/url\(#shelf\)/);
 ui.press('rush');
 assert.equal(ui.saved().mode,'rush');
 ui.press('drift');
 assert.equal(ui.game().level,109);
 ui.press('restart');ui.press('cancel');
 assert.equal(ui.game().left,120000);
});

test('Slipstream · holding a blocked arrow previews it safely, a tap marks the mistake red across reloads',()=>{
 let ui=start();
 const event=ui.cellEvent(board.paths[closed].at(-1),board.n);
 const b=ui.nodes.board;
 b.events.pointerdown(event);
 ui.advance(400);
 assert.match(ui.nodes.cue.innerHTML,/path/);
 b.events.pointerup(event);b.onclick(event);
 assert.equal(ui.nodes.cue.innerHTML,'');
 checkStrikes(ui,0);
 b.events.pointerdown(event);b.events.pointerup(event);b.onclick(event);
 checkStrikes(ui,1);
 ui=start(ui.storage);
 assert.ok(ui.nodes['stream'+closed].classes.has('wrong'));
 checkStrikes(ui,1);
});

test('Slipstream · tapping a revealed layer, undo and restoring the same offline board work together',()=>{
 const level=109,maze=engine.puzzle(level),layer=maze.layers[0];
 let ui=start(storageFor({drift:{level,layout:4,gone:[],strikes:0,left:180000}}));
 const tap=id=>ui.tapCell(maze.paths[id].at(-1),maze.n,maze.h);
 const hidden=layer.under.at(-1),tube='tube'+layer.pipes[0];
 assert.equal(ui.nodes[tube].display,'none');
 assert.equal(ui.nodes.keys.children[hidden].hidden,true);
 for(const id of layer.top.slice().reverse())tap(id);
 assert.equal(ui.nodes.deck0.display,'none');
 assert.equal(ui.nodes.deck1.display,'inline');
 assert.equal(ui.nodes[tube].display,'inline');
 assert.equal(ui.nodes.keys.children[hidden].hidden,false);
 ui.press('undo');
 assert.equal(ui.nodes.deck0.display,'inline');
 assert.equal(ui.nodes[tube].display,'none');
 tap(layer.top[0]);
 ui=start(ui.storage);
 assert.equal(ui.nodes.deck0.display,'none');
 tap(hidden);
 assert.equal(ui.game().gone.at(-1),hidden);
 checkStrikes(ui,0);
});

test('Slipstream · v17 partial saves finish their original board before switching to layered levels',()=>{
 const maze=engine.puzzle(109,2);
 const old={level:109,layout:2,gone:[engine.hint(maze,[])],strikes:1,left:123456};
 const ui=start(storageFor({drift:old}));
 assert.deepEqual(ui.game(),old);
 assert.equal(ui.nodes.size.textContent,'26×26');
 let gone=old.gone;
 while(gone.length<maze.paths.length){
  const id=engine.hint(maze,gone);
  ui.tapCell(maze.paths[id].at(-1),maze.n);
  gone=engine.release(maze,gone,id);
 }
 ui.press('next');
 assert.equal(ui.game().layout,4);
 assert.equal(ui.game().level,110);
 assert.equal(ui.nodes.size.textContent,'26×30');
});

test('Slipstream · a v19 level 39 mid-pipe survives while the untouched mode upgrades immediately',()=>{
 const old={level:39,layout:3,gone:[44,43,42],strikes:0,left:58600};
 let ui=start(storageFor({drift:old,rush:{...old,gone:[]}}));
 assert.deepEqual(ui.game(),old);
 assert.equal(ui.nodes.size.textContent,'16×17');
 assert.equal(ui.nodes.locks.innerHTML,'');
 assert.equal(ui.nodes.count0.textContent,2);
 assert.equal(ui.nodes.count1.textContent,2);
 ui.press('rush');
 assert.deepEqual(ui.game(),{...old,layout:4,gone:[],left:engine.budget(engine.puzzle(39),'rush')});
 ui.press('drift');
 // Cell 57 fed both pipes in the original 16×17 puzzle.
 ui.tapCell(57,16,17);
 ui=start(ui.storage);
 assert.deepEqual(ui.game(),{...old,gone:[44,43,42,41]});
 assert.equal(ui.nodes.count0.textContent,1);
 assert.equal(ui.nodes.count1.textContent,1);
 const maze=engine.puzzle(39,3);
 while(ui.game().gone.length<maze.paths.length){
  const id=engine.hint(maze,ui.game().gone);
  ui.tapCell(maze.paths[id].at(-1),maze.n,maze.h);
  assert.equal(ui.game().gone.at(-1),id);
 }
 ui=start(ui.storage);
 assert.equal(ui.game().layout,3);
 ui.press('next');
 assert.equal(ui.game().level,40);
 assert.equal(ui.game().layout,4);
});

test('Slipstream · v19 freezes, strikes and failed attempts still count before the first exit',()=>{
 const old={level:39,layout:3,gone:[],left:43210,strikes:0};
 for(const progress of [{charges:2,freezeLeft:3200},{charges:2,freezeLeft:0},{strikes:1},{strikes:3},{left:0}]){
  const game={...old,...progress};
  const ui=start(storageFor({drift:game,rush:game},'rush'));
  assert.deepEqual(ui.saved().games,{drift:game,rush:game});
  assert.equal(ui.nodes.modal.open,game.strikes===3||!game.left);
 }
});

test('Slipstream · tapping or holding a gold region is safe, even on an arrow, and keyboard play respects the lock',()=>{
 const level=18,maze=engine.puzzle(level),[lock]=maze.locks;
 const ui=start(storageFor({drift:{level,layout:4,gone:[],strikes:0,left:engine.budget(maze,'drift')}}));
 const {board,keys,note}=ui.nodes;
 assert.equal(ui.nodes.lock0.display,'inline');
 assert.equal(ui.nodes.lockCount0.textContent,lock.need);
 const explanation=new RegExp(lock.need+'.*unlock','i');
 for(const id of lock.ids){
  assert.equal(ui.nodes['stream'+id].display,'inline');
  assert.ok(keys.children[id].disabled);
  keys.children[id].onclick({detail:0});
 }
 for(let y=lock.y;y<lock.y+lock.h;y++)for(let x=lock.x;x<lock.x+lock.w;x++){
  note.textContent='';
  ui.tapCell(y*maze.n+x,maze.n,maze.h);
  assert.match(note.textContent,explanation);
 }
 const event=ui.cellEvent(maze.paths[lock.ids[0]].at(-1),maze.n,maze.h);
 note.textContent='';
 board.events.pointerdown(event);
 ui.advance(400);
 assert.match(note.textContent,explanation);
 assert.equal(ui.nodes.cue.innerHTML,'');
 board.events.pointerup(event);
 board.onclick(event);
 assert.deepEqual(ui.game().gone,[]);
 checkStrikes(ui,0);
});

test('Slipstream · the gold countdown and keyboard access follow clears, reload and undo in both directions',()=>{
 const level=18,maze=engine.puzzle(level),[lock]=maze.locks;
 let ui=start(storageFor({rush:{level,layout:4,gone:[],strikes:0,left:engine.budget(maze,'rush')}},'rush'));
 function check(left){
  assert.equal(ui.nodes.lock0.display,left?'inline':'none');
  assert.equal(ui.nodes.lockCount0.textContent,left);
  for(const id of lock.ids)assert.equal(ui.nodes.keys.children[id].disabled,!!left);
  checkStrikes(ui,0);
 }
 function clear(){
  const id=engine.hint(maze,ui.game().gone);
  ui.tapCell(maze.paths[id].at(-1),maze.n,maze.h);
  assert.equal(ui.game().gone.at(-1),id);
 }
 for(let left=lock.need;left>1;left--){check(left);clear();}
 ui=start(ui.storage);
 check(1);
 clear();
 check(0);
 assert.match(ui.nodes.note.textContent,/unlocked/i);
 ui=start(ui.storage);
 check(0);
 ui.press('undo');
 check(1);
 ui=start(ui.storage);
 check(1);
 clear();
 check(0);
 while(!ui.game().gone.some(id=>lock.ids.includes(id)))clear();
 checkStrikes(ui,0);
});

function findLockBoard(from,to,matches){
 for(let level=from;level<=to;level++){
  const maze=engine.puzzle(level);
  if(maze.locks?.length&&matches(maze))return maze;
 }
 assert.fail('No matching lock board from '+from+' to '+to);
}

test('Slipstream · firing into a lock costs one strike without lowering its countdown',()=>{
 // Find a collision from outside. An arrow inside the region also reports
 // a lock obstacle, but tapping that arrow should only explain the lock.
 const outside=maze=>maze.paths.findIndex((_,i)=>!maze.locks[0].ids.includes(i)&&engine.block(maze,[],i)?.lock===0);
 const maze=findLockBoard(18,39,board=>outside(board)>=0),id=outside(maze);
 const {level,locks:[lock]}=maze;
 let ui=start(storageFor({drift:{level,layout:4,gone:[],strikes:0,left:engine.budget(maze,'drift')}}));
 ui.tapCell(maze.paths[id].at(-1),maze.n,maze.h);
 assert.match(ui.nodes.note.textContent,/lock/i);
 checkStrikes(ui,1);
 ui=start(ui.storage);
 assert.deepEqual(ui.game().gone,[]);
 assert.equal(ui.nodes.lockCount0.textContent,lock.need);
 assert.ok(ui.nodes['stream'+id].classes.has('wrong'));
 checkStrikes(ui,1);
});

test('Slipstream · two locks open separately, and tapping the second reports its own remaining count',()=>{
 const maze=findLockBoard(57,99,board=>board.locks.length>1);
 const {level,locks:[first,second]}=maze;
 assert.ok(second.need>first.need);
 const ui=start(storageFor({drift:{level,layout:4,gone:[],strikes:0,left:engine.budget(maze,'drift')}}));
 for(let turn=1;turn<=second.need;turn++){
  const id=engine.hint(maze,ui.game().gone);
  ui.tapCell(maze.paths[id].at(-1),maze.n,maze.h);
  assert.equal(ui.nodes.lock0.display,turn>=first.need?'none':'inline');
  assert.equal(ui.nodes.lock1.display,turn>=second.need?'none':'inline');
  assert.equal(ui.nodes.lockCount1.textContent,second.need-turn);
  if(turn===first.need){
   ui.tapCell(maze.paths[second.ids[0]].at(-1),maze.n,maze.h);
   assert.ok(ui.nodes.note.textContent.includes(String(second.need-turn)));
   assert.equal(ui.game().gone.length,turn);
  }
 }
 checkStrikes(ui,0);
});

test('Slipstream · early lessons explain previews and count down to the first unlock',()=>{
 const lesson=level=>start(storageFor({drift:{level,layout:4,gone:[],strikes:0,left:30000}}));
 assert.match(lesson(2).nodes.note.textContent,/Hold an arrow/);
 assert.match(lesson(15).nodes.note.textContent,/pipe wall/);
 assert.match(lesson(24).nodes.note.textContent,/two pipes/);
 const ui=lesson(18),b=engine.puzzle(18);
 assert.match(ui.nodes.note.textContent,/three arrows/);
 for(const expected of [/Two more/,/One more/,/unlocked/]){
  ui.tapCell(b.paths[engine.hint(b,ui.game().gone)].at(-1),b.n,b.h);
  assert.match(ui.nodes.note.textContent,expected);
 }
});

// Level 1 has a short chain. Arrow 1 needs 2 to move. Arrow 2 first
// meets 5 and then 3. Arrow 0, on a separate route, needs only 6.
function tapArrow(ui,id,maze=board){
 const event=ui.cellEvent(maze.paths[id].at(-1),maze.n,maze.h);
 const target=ui.nodes.board;
 target.events.pointerdown(event);
 target.events.pointerup(event);
 target.onclick(event);
}

test('Slipstream · two pending arrows leave in route order on the same tap, and Undo restores the whole action',()=>{
 let ui=start();
 for(const id of [1,2,2])tapArrow(ui,id);
 checkStrikes(ui,2);
 assert.deepEqual(ui.game().gone,[]);
 tapArrow(ui,5);
 assert.equal(engine.block(board,[5],2).by,3,'a second obstacle is still present');
 assert.deepEqual(ui.game().gone,[5]);
 assert.equal(ui.nodes.stream2.display,'inline');
 checkStrikes(ui,2);
 ui.advance(750);
 tapArrow(ui,3);
 assert.deepEqual(ui.game().gone,[5,3,2,1]);
 assert.equal(ui.nodes.left.textContent,3);
 for(const id of [1,2]){
  assert.equal(ui.nodes['stream'+id].display,'none');
  assert.equal(ui.nodes.keys.children[id].hidden,true);
 }
 checkStrikes(ui,2);
 ui=start(ui.storage);
 ui.press('undo');
 assert.deepEqual(ui.game().gone,[5]);
 assert.equal(ui.game().left,standard-750);
 checkStrikes(ui,2);
 for(const id of [1,2])assert.ok(ui.nodes['stream'+id].classes.has('wrong'));
 tapArrow(ui,3);
 assert.deepEqual(ui.game().gone,[5,3,2,1]);
 tapArrow(ui,6);
 assert.deepEqual(ui.game().gone,[5,3,2,1,6],'untouched 0 stays even after 6 leaves');
});

test('Slipstream · an older save with an open red arrow settles once, without reviving failed attempts',()=>{
 const previous={level:1,layout:4,gone:[6],misses:[0],strikes:1,left:12000};
 let ui=start(storageFor({drift:previous}));
 assert.deepEqual(ui.game().gone,[6,0]);
 ui=start(ui.storage);
 assert.deepEqual(ui.game().gone,[6,0]);
 ui.press('undo');
 assert.deepEqual(ui.game().gone,[]);
 assert.equal(ui.nodes.stream0.classes.has('wrong'),true);
 assert.match(ui.nodes.keys.children[0]['aria-description'],/automatically/);
 for(const end of [{left:0},{strikes:3}]){
  ui=start(storageFor({drift:{...previous,...end}}));
  assert.deepEqual(ui.game(),{...previous,...end});
  assert.ok(ui.nodes.modal.open);
 }
});

test('Slipstream · previewing a blocked arrow never queues it, even when the blocker subsequently exits',()=>{
 const ui=start(),b=ui.nodes.board,event=ui.cellEvent(board.paths[0].at(-1),board.n);
 b.events.pointerdown(event);
 ui.advance(400);
 assert.match(ui.nodes.cue.innerHTML,/path/);
 b.events.pointerup(event);b.onclick(event);
 tapArrow(ui,6);
 ui.advance(1000);
 assert.deepEqual(ui.game().gone,[6]);
 assert.equal(ui.nodes.stream0.display,'inline');
 checkStrikes(ui,0);
});

test('Slipstream · pending exits persist offline and stay in the mode where they were requested',()=>{
 let ui=start();
 tapArrow(ui,0);
 ui.press('rush');
 ui=start(ui.storage);
 tapArrow(ui,6);
 assert.deepEqual(ui.game().gone,[6]);
 checkStrikes(ui,0);
 ui.press('drift');
 ui=start(ui.storage);
 assert.deepEqual(ui.game().gone,[]);
 ui.nodes.keys.children[6].onclick({detail:0});
 assert.deepEqual(ui.game().gone,[6,0]);
 checkStrikes(ui,1);
 assert.deepEqual(ui.saved().games.rush.gone,[6]);
});

test('Slipstream · a pending arrow can complete the level and the timer stops immediately',()=>{
 const ui=start();
 for(const id of [5,3,2,1,4,0,6])tapArrow(ui,id);
 assert.deepEqual(ui.game().gone,[5,3,2,1,4,6,0]);
 checkStrikes(ui,1);
 assert.equal(ui.nodes.next.hidden,false);
 const finished=ui.game();
 ui.advance(standard);
 assert.deepEqual(ui.game(),finished);
 ui.press('next');
 assert.equal(ui.game().level,2);
 assert.deepEqual(ui.game().gone,[]);
 checkStrikes(ui,0);
});

test('Slipstream · three different collisions end the attempt and restart forgets pending arrows',()=>{
 let ui=start();
 for(const id of [0,1,2])tapArrow(ui,id);
 checkStrikes(ui,3);
 assert.equal(ui.nodes.heading.textContent,'Three strikes');
 ui=start(ui.storage);
 tapArrow(ui,6);
 assert.deepEqual(ui.game().gone,[]);
 ui.press('accept');
 tapArrow(ui,6);
 assert.deepEqual(ui.game().gone,[6]);
 checkStrikes(ui,0);
});

test('Slipstream · a pipe wall can disappear and release a waiting arrow, Undo restores the last pipe use',()=>{
 const level=10,maze=engine.puzzle(level),gone=[12,13,1,11,10,9,8,14];
 assert.equal(engine.block(maze,gone,7).pipe,0);
 assert.equal(engine.counts(maze,gone)[0],1);
 let ui=start(storageFor({drift:{level,layout:4,gone,strikes:0,left:engine.budget(maze,'drift')}}));
 tapArrow(ui,7,maze);
 tapArrow(ui,15,maze);
 assert.deepEqual(ui.game().gone,[...gone,15,7]);
 assert.equal(ui.nodes.tube0.display,'none');
 checkStrikes(ui,1);
 ui=start(ui.storage);
 ui.press('undo');
 assert.deepEqual(ui.game().gone,gone);
 assert.equal(ui.nodes.tube0.display,'inline');
 assert.equal(ui.nodes.count0.textContent,1);
 tapArrow(ui,15,maze);
 assert.deepEqual(ui.game().gone,[...gone,15,7]);
});

test('Slipstream · opening the gold region does not bypass an arrow still blocking the route inside it',()=>{
 const level=18,maze=engine.puzzle(level);
 assert.equal(engine.block(maze,[],1).lock,0);
 const ui=start(storageFor({drift:{level,layout:4,gone:[],strikes:0,left:engine.budget(maze,'drift')}}));
 for(const id of [1,17,21,22])tapArrow(ui,id,maze);
 assert.equal(ui.nodes.lock0.display,'none');
 assert.deepEqual(ui.game().gone,[17,21,22]);
 assert.equal(engine.block(maze,ui.game().gone,1).by,19);
 tapArrow(ui,19,maze);
 assert.deepEqual(ui.game().gone,[17,21,22,19,1]);
 checkStrikes(ui,1);
});
