import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as engine from '../dist/crown-engine.js';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const code=read('crown.js').replace(/^import .*?;$/gm,'');
const key='canopy.crown.v1';
function open(store=new Map(),workers=false){
 const timers=new Map(),sounds=[],jobs=[];
 let timer=0;
 class Node {
  events={};children=[];style={};dataset={};
  className='';
  classList={
   add:(...list)=>this.className+=' '+list.join(' '),
   remove:(...list)=>this.className=this.className.split(' ').filter(x=>!list.includes(x)).join(' ')
  };
  append(e){this.children.push(e);}
  replaceChildren(){this.children=[];}
  addEventListener(event,fn){this.events[event]=fn;}
  setAttribute(name,value){this[name]=value;}
  focus(){document.activeElement=this;}
  showModal(){this.open=true;}
  close(){this.open=false;}
  setPointerCapture(){}
  getBoundingClientRect(){return {width:320,height:320,left:10,top:150};}
 }
 class Worker{
  constructor(){jobs.push(this);}
  postMessage(data){this.data=data;}
  terminate(){this.terminated=true;}
 }
 const nodes=Object.fromEntries([...read('crown.html').matchAll(/id="(.*?)"/g)].map(([,id])=>[id,new Node()]));
 const document=Object.assign(new Node(),{getElementById:id=>nodes[id],createElement:()=>new Node()});
 vm.runInNewContext(code,{
  ...engine,document,canopySound:{play:k=>sounds.push(k)},
  localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
  setTimeout:fn=>{timers.set(++timer,fn);return timer;},clearTimeout:id=>timers.delete(id),
  Worker:workers?Worker:undefined
 },{filename:'crown.js'});
 const saved=()=>JSON.parse(store.get(key));
 const cells=nodes.board.children;
 const wait=()=>{for(const [id,fn] of [...timers]){timers.delete(id);fn();}};
 const press=(...list)=>list.forEach(id=>nodes[id].onclick());
 const cell=s=>cells.find(c=>c['aria-label'].startsWith(s+','));
 function pointer(event,s){
  const i=cells.indexOf(cell(s));
  nodes.board.events[event]({button:0,pointerId:1,clientX:30+40*(i%8),clientY:170+40*(i>>3),preventDefault(){}});
 }
 function tap(...list){
  for(const s of list){
   pointer('pointerdown',s);pointer('pointerup',s);
   cell(s).onclick({detail:1});
  }
 }
 return {nodes,store,cells,saved,wait,press,cell,pointer,tap,sounds,jobs,document};
}

test('Crown · touch selection, legal highlights, captures and sound with two local players',()=>{
 const ui=open(),{nodes,saved,press,tap,cell,sounds}=ui;
 assert.equal(ui.cells.length,64);
 assert.equal(sounds.length,0);
 assert.equal(saved().mode,'cpu');
 press('new','local','start');
 assert.equal(saved().mode,'local');
 assert.equal(nodes.status.textContent,'White to move');
 tap('e2');
 assert.match(cell('e3').className,/dest/);
 assert.match(cell('e4').className,/dest/);
 tap('e5');
 assert.equal(saved().moves.length,0);
 tap('e4');
 assert.equal(nodes.status.textContent,'Black to move');
 tap('d7','d5','e4');
 assert.match(cell('d5').className,/take/);
 tap('d5');
 assert.equal(sounds.at(-1),'pair');
 assert.deepEqual(saved().moves,['e2e4','d7d5','e4d5']);
 assert.match(nodes.nearTakes.innerHTML,/piece1/);
 press('moves');
 assert.match(nodes.history.innerHTML,/exd5/);
 press('done','flip');
 assert.equal(saved().view,-1);
 assert.match(ui.cells[0]['aria-label'],/^h1/);
 assert.match(nodes.farTakes.innerHTML,/piece1/);
 const restored=open(ui.store);
 assert.deepEqual(restored.saved(),saved());
 restored.press('undo');
 assert.equal(restored.saved().moves.length,2);
 assert.equal(restored.nodes.farTakes.innerHTML,'');
});
test('Crown · pointer capture, cancelled drags, keyboard navigation and selection',()=>{
 const {nodes,press,cell,pointer,saved,document}=open();
 press('new','local','start');
 pointer('pointerdown','b1');pointer('pointermove','a3');
 assert.equal(nodes.lift.hidden,false);
 pointer('pointercancel','a3');
 assert.equal(nodes.lift.hidden,true);
 assert.equal(saved().moves.length,0);
 pointer('pointerdown','b1');pointer('pointermove','c3');pointer('pointerup','c3');
 assert.deepEqual(saved().moves,['b1c3']);
 cell('d7').onkeydown({key:'ArrowRight',preventDefault(){}});
 assert.equal(document.activeElement,cell('e7'));
 cell('e7').onclick({detail:0});
 cell('e5').onclick({detail:0});
 assert.deepEqual(saved().moves,['b1c3','e7e5']);
});
test('Crown · AI pauses for its turn, resumes offline, hint does not move and Undo rewinds a full pair',()=>{
 const ui=open();
 ui.tap('e2','e4','e7','e5');
 assert.equal(ui.saved().moves.length,1);
 assert.equal(ui.nodes.hint.disabled,true);
 const resumed=open(ui.store);
 resumed.wait();
 assert.equal(resumed.saved().moves.length,2);
 assert.equal(resumed.nodes.hint.disabled,false);
 resumed.press('hint');resumed.wait();
 assert.equal(resumed.saved().moves.length,2);
 assert.ok(resumed.nodes.arrow.d);
 resumed.press('undo');resumed.wait();
 assert.equal(resumed.saved().moves.length,0);
 assert.ok(resumed.nodes.undo.disabled);
});
test('Crown · changing sides, cancelling an obsolete worker, setup cancellation and black undo',()=>{
 const {press,wait,nodes,saved,tap,jobs}=open(new Map(),true);
 press('new','expert','black','start');
 assert.equal(saved().view,-1);
 assert.equal(saved().level,2);
 wait();
 assert.equal(jobs[0].data.level,2);
 press('new','local','start');
 assert.ok(jobs[0].terminated);
 jobs[0].onmessage({data:{from:52,to:36}});
 assert.equal(saved().moves.length,0);
 press('new','cpu','regular','black','start');wait();
 jobs[1].onmessage({data:{from:52,to:36}});
 assert.ok(nodes.undo.disabled);
 tap('e7','e5');wait();
 press('undo');
 assert.ok(jobs[2].terminated);
 assert.deepEqual(saved().moves,['e2e4']);
 press('new','local','cancel');
 assert.equal(saved().mode,'cpu');
 assert.equal(saved().level,1);
});
test('Crown · underpromotion requires explicit selection and can be cancelled',()=>{
 const moves=['a2a4','h7h5','a4a5','h5h4','a5a6','h4h3','a6b7','h3g2'];
 const {tap,press,nodes,saved,cell}=open(new Map([[key,JSON.stringify({mode:'local',moves})]]));
 tap('b7','a8');
 assert.equal(nodes.promotion.open,true);
 assert.equal(nodes.options.children.length,4);
 press('back');
 assert.deepEqual(saved().moves,moves);
 tap('a8');
 nodes.options.children[3].onclick();
 assert.equal(saved().moves.at(-1),'b7a8n');
 assert.match(cell('a8')['aria-label'],/White Knight/);
});
test('Crown · checkmate locks moves and reloads, undo returns to play, failed storage still plays',()=>{
 const ui=open();
 ui.press('new','local','start');
 ui.tap('f2','f3','e7','e5','g2','g4','d8','h4');
 assert.equal(ui.nodes.status.textContent,'Black wins');
 assert.equal(ui.nodes.note.textContent,'Checkmate');
 const next=open(ui.store);
 assert.equal(next.nodes.note.textContent,'Checkmate');
 next.tap('e2','e3');
 assert.equal(next.saved().moves.length,4);
 next.press('undo');
 assert.equal(next.nodes.status.textContent,'Black to move');
 const failed=()=>{throw Error('Storage disabled');};
 const noStorage=open({get:failed,set:failed});
 assert.equal(noStorage.nodes.storage.hidden,false);
 noStorage.tap('d2','d4');
 assert.equal(noStorage.nodes.last.textContent,'1. d4');
});
test('Crown · a stalled module worker falls back once, ignoring its eventual late reply',()=>{
 const {jobs,saved,tap,wait}=open(new Map(),true);
 tap('e2','e4');
 wait();
 assert.equal(jobs.length,1);
 assert.equal(saved().moves.length,1);
 wait();
 assert.ok(jobs[0].terminated);
 const after=saved();
 assert.equal(after.moves.length,2);
 jobs[0].onmessage({data:{from:62,to:45}});
 assert.deepEqual(saved(),after);
});
