import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as engine from '../dist/marbles-engine.js';
const {holes,at,centre,layouts,moves,replay,hint}=engine;
const classic=layouts.length-1;

test('Marble Cove · classic English cross starts with four inward jumps',()=>{
 assert.equal(holes.length,33);
 assert.equal(centre,16);
 assert.equal(at(0,0),-1);
 assert.equal(at(4,6),32);
 const g=replay(classic,[]);
 assert.equal(g.left,32);
 assert.equal(g.board[centre],null);
 assert.deepEqual(g.choices.map(j=>j.from),[4,14,18,28]);
 assert.ok(g.choices.every(j=>j.to===centre));
});

test('Marble Cove · all 76 jumps are orthogonal and capture exactly one marble',()=>{
 let count=0;
 for(let from=0;from<33;from++)for(let to=0;to<33;to++){
  const board=holes.map((_,i)=>i===to?null:i);
  const jump=moves(board).find(m=>m.from===from);
  const dx=holes[from].x-holes[to].x,dy=holes[from].y-holes[to].y;
  assert.equal(!!jump,dx*dx+dy*dy===4);
  if(!jump)continue;
  count++;
  assert.equal(jump.over,at(holes[to].x+dx/2,holes[to].y+dy/2));
  board[jump.over]=null;
  assert.ok(!moves(board).some(m=>m.from===from&&m.to===to));
 }
 assert.equal(count,76);
});

test('Marble Cove · every layout has a verifiable centre finish using only the hint button',()=>{
 let last=0;
 for(const [stage,layout] of layouts.entries()){
  let trail=[],game=replay(stage,trail);
  assert.ok(game.left>last);
  last=game.left;
  while(!game.won){
   assert.ok(!game.stuck);
   const {move}=hint(game.board);
   assert.ok(move,layout.name+' jump '+trail.length);
   const moving=game.board[move.from],taken=game.board[move.over];
   trail.push([move.from,move.to]);
   game=replay(stage,trail);
   assert.equal(game.board[move.to],moving);
   assert.equal(game.rim.at(-1),taken);
   assert.equal(game.left+game.rim.length,last);
   assert.equal(new Set([...game.rim,...game.board.filter(id=>id!==null)]).size,last);
  }
  assert.notEqual(game.board[centre],null);
  assert.equal(hint(game.board),null);
  assert.equal(game.rim.length,last-1);
 }
});

test('Marble Cove · invalid histories are rejected and a dead end can be identified before the last jump',()=>{
 for(const bad of [null,4,{},[1],[[31]],[[31,23,1]],[[31,'23']],[[31,30]],[[0,1]],[[31,23],[31,23]]])assert.equal(replay(0,bad),null);
 for(const i of [undefined,null,-1,1.3,layouts.length])assert.equal(replay(i,[]),null);
 const g=replay(1,[[9,1]]);
 assert.ok(!g.stuck);
 assert.equal(hint(g.board).reason,'blocked');
});

test('Marble Cove · each classic opening supports a complete guided finish',()=>{
 for(const opening of replay(classic,[]).choices){
  const trail=[[opening.from,opening.to]];
  let game=replay(classic,trail);
  while(!game.won){
   const {move}=hint(game.board);
   assert.ok(move);
   trail.push([move.from,move.to]);
   game=replay(classic,trail);
  }
  assert.notEqual(game.board[centre],null);
 }
});

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const code=read('marbles.js').replace(/^import .*?;$/gm,'');
const key='canopy.marbles.v1';
function open(storage=new Map()){
 let now=0,tick;
 const sounds=[];
 class Node{
  children=[];style={};events={};classes=new Set();dataset={};
  classList={
   toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k),
   add:k=>this.classes.add(k), remove:k=>this.classes.delete(k)
  };
  append(c){this.children.push(c)}
  replaceChildren(){this.children=[]}
  setAttribute(k,v){this[k]=String(v)}
  removeAttribute(k){delete this[k]}
  addEventListener(k,f){this.events[k]=f}
  focus(){document.activeElement=this}
  setPointerCapture(){}
  getBoundingClientRect(){return {width:350,height:350,left:20,top:140}}
  showModal(){this.open=true}
  close(){this.open=false;this.events.close?.()}
 }
 const nodes=Object.fromEntries([...read('marbles.html').matchAll(/id="(.*?)"/g)].map(([,id])=>[id,new Node()]));
 const document=Object.assign(new Node(),{createElement:()=>new Node(),getElementById:id=>nodes[id]});
 const window=new Node();
 vm.runInNewContext(code,{...engine,document,window,matchMedia:()=>({matches:true}),
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,String(v))},
  setInterval:cb=>{tick=cb},performance:{now:()=>now},canopySound:{play:k=>sounds.push(k)}
 });
 const saved=()=>JSON.parse(storage.get(key));
 function pointer(event,i,id=1){
  const {x,y}=holes[i];
  nodes.board.events[event]({button:0,pointerId:id,preventDefault(){},
   clientX:20+350*(.5+.108*(x-3)),clientY:140+350*(.5+.108*(y-3))});
 }
 const buttons=nodes.sockets.children;
 function tap(i){
  pointer('pointerdown',i);
  pointer('pointerup',i);
  buttons[i].onclick({detail:1});
 }
 const press=id=>nodes[id].onclick();
 const wait=ms=>{now+=ms;tick()};
 const choose=i=>{press('boards');nodes.choices.children[i].onclick();};
 return {nodes,buttons,storage,saved,pointer,tap,press,document,window,sounds,wait,choose};
}

test('Marble Cove · taps, pointer capture, cancellation, illegal drops, rim and undo',()=>{
 const ui=open(),{buttons,nodes,tap,pointer,press,saved}=ui;
 assert.equal(buttons.length,33);
 assert.equal(nodes.rim.children.filter(b=>!b.hidden).length,0);
 pointer('pointerdown',31);pointer('pointermove',23);
 assert.equal(nodes.lift.hidden,false);
 pointer('pointerup',23,2);
 assert.equal(nodes.lift.hidden,false);
 pointer('pointercancel',23);
 assert.equal(nodes.lift.hidden,true);
 pointer('pointerdown',31);pointer('pointermove',18);pointer('pointerup',18);
 assert.equal(saved().saves[0].trail.length,0);
 tap(31);
 assert.equal(buttons[31]['aria-pressed'],'true');
 assert.ok(buttons[23].classes.has('land'));
 tap(23);
 assert.deepEqual(saved().saves[0].trail,[[31,23]]);
 assert.equal(nodes.rim.children.filter(b=>!b.hidden).length,1);
 pointer('pointerdown',16);pointer('pointermove',28);pointer('pointerup',28);
 assert.match(nodes.note.textContent,/No jumps/);
 assert.equal(nodes.hint.disabled,true);
 assert.equal(nodes.next.hidden,true);
 press('undo');
 assert.equal(nodes.count.textContent,3);
 assert.equal(nodes.hint.disabled,false);
 assert.deepEqual(ui.sounds.slice(-3),['pair','error','undo']);
});

test('Marble Cove · board switching, reset confirmation and clocks survive reloads',()=>{
 let ui=open(new Map([[key,'invalid']]));
 ui.wait(2000);assert.equal(ui.nodes.clock.textContent,'0:00');
 ui.tap(31);ui.tap(23);ui.wait(3300);
 ui.press('help');ui.wait(5500);
 assert.equal(ui.nodes.clock.textContent,'0:03');
 ui.press('accept');ui.wait(1600);
 ui.document.hidden=true;ui.document.events.visibilitychange();ui.wait(4500);
 ui.document.hidden=false;ui.document.events.visibilitychange();ui.wait(600);
 assert.equal(ui.nodes.clock.textContent,'0:05');
 ui.choose(classic);
 assert.equal(ui.nodes.count.textContent,32);
 assert.equal(ui.nodes.clock.textContent,'0:00');
 ui.tap(4);ui.tap(16);
 ui.window.events.pagehide();
 ui=open(ui.storage);
 assert.equal(ui.nodes.count.textContent,31);
 ui.choose(0);
 assert.equal(ui.nodes.count.textContent,3);
 assert.equal(ui.nodes.clock.textContent,'0:05');
 ui.press('reset');ui.press('cancel');
 assert.equal(ui.nodes.count.textContent,3);
 ui.press('reset');ui.press('accept');
 assert.equal(ui.nodes.count.textContent,4);
 assert.equal(ui.nodes.clock.textContent,'0:00');
 ui.choose(classic);
 assert.equal(ui.nodes.count.textContent,31);
});

test('Marble Cove · keyboard, hint, saved win, advance, replay, full board finish',()=>{
 let ui=open();
 ui.nodes.sockets.events.keydown({key:'ArrowUp',target:ui.buttons[16],preventDefault(){}});
 assert.equal(ui.document.activeElement,ui.buttons[9]);
 function finish(){
  let count=0;
  while(ui.nodes.next.hidden){
   assert.ok(++count<=31);
   ui.press('hint');
   const target=ui.buttons.find(b=>b.classes.has('guide'));
   assert.ok(target);
   target.onclick({detail:0});
  }
  assert.equal(ui.sounds.at(-1),'win');
  assert.match(ui.nodes.note.textContent,/Perfect centre/);
 }
 finish();
 ui=open(ui.storage);
 assert.equal(ui.nodes.next.hidden,false);
 ui.press('next');
 assert.equal(ui.saved().stage,1);
 ui.choose(classic);finish();
 assert.equal(ui.nodes.rim.children.filter(b=>!b.hidden).length,31);
 ui.press('next');
 assert.equal(ui.nodes.selector.hidden,false);
 ui.press('accept');ui.press('reset');ui.press('accept');
 assert.equal(ui.nodes.count.textContent,32);
 assert.ok(ui.saved().saves[classic].cleared);
});
