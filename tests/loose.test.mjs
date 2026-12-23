import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as engine from '../dist/loose-engine.js';
const {puzzle,valid,hint,move,crossings}=engine;

test('Loose Ends · chord crossings exclude adjacent ropes and shared pegs',()=>{
 const pos=[0,1,2,3,4,5];
 assert.equal(crossings([[0,3],[1,4],[2,5]],pos),3);
 assert.equal(crossings([[3,0],[1,4],[5,2]],pos),3);
 assert.equal(crossings([[1,0],[3,4],[4,2],[4,5]],pos),0);
 assert.equal(crossings([[4,0],[1,3]],pos),0);
 assert.equal(crossings([[4,0],[1,5]],pos),1);
});

test('Loose Ends · each level has an untied solution and connected pegs',()=>{
 const levels=new Set();
 for(let level=1;level<=600;level++){
  const q=puzzle(level),{edges,start,slots}=q;
  assert.deepEqual(puzzle(level),q);
  levels.add(JSON.stringify(q));
  assert.ok(valid(start,q));
  assert.ok(slots<=16);
  assert.ok(crossings(edges,start)>0);
  assert.equal(crossings(edges,start.map((_,i)=>i)),0);
  const links=edges.flat();
  assert.ok(links.every(i=>i>=0&&i<start.length));
  assert.equal(new Set(links).size,start.length);
  assert.ok(edges.length<=14);
  assert.ok(start.every((_,i)=>links.filter(v=>v===i).length<=3));
 }
 assert.equal(levels.size,600);
});

test('Loose Ends · moves preserve peg identities on exchanges and reject illegal sockets',()=>{
 const q=puzzle(1);
 assert.deepEqual(move(q.start,1,5,q.slots),[5,1,3,7]);
 assert.deepEqual(move(q.start,3,4,q.slots),[1,5,4,7]);
 assert.deepEqual(q.start,[1,5,3,7]);
 for(const [a,b] of [[1,-1],[1,1],[1,8],[1,2.1],[2,1]])assert.equal(move(q.start,a,b,q.slots),null);
 for(const p of [undefined,[],[1,2,3,4,5],[1,1,2,3],[0,2,3,8],[-1,0,1,2],[2,4,6,6.1]])assert.equal(valid(p,q),false);
});

test('Loose Ends · hints terminate even after arbitrary prior moves',()=>{
 for(let level=1;level<=84;level++){
  const q=puzzle(level),{start,slots,edges}=q;
  let p=start;
  for(let i=0;i<6;i++)p=move(p,p[i%p.length],(level+i*3)%slots,slots)??p;
  for(let steps=0;crossings(edges,p);steps++){
   assert.ok(steps<p.length);
   const [from,to]=hint(q,p);
   p=move(p,from,to,slots);
   assert.ok(valid(p,q));
  }
  assert.equal(hint(q,p),null);
 }
});

// Drive the actual event handlers with a minimal SVG and DOM model.
const file=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const source=file('loose.js').replace(/^import .*?;$/gm,'');
function launch(storage=new Map()){
 const nodes={};
 class Element{
  children=[];style={};events={};classes=new Set();
  classList={
   toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k),
   add:k=>this.classes.add(k), remove:k=>this.classes.delete(k)
  };
  set innerHTML(t){
   this.children=[];
   for(const [,id] of t.matchAll(/ id="([^"]+)"/g))nodes[id]=new Element();
   for(const group of t.matchAll(/<g[ >]/g))this.children.push(new Element());
  }
  append(child){this.children=this.children.filter(c=>c!==child);this.children.push(child)}
  setAttribute(k,v){this[k]=String(v)}
  removeAttribute(k){delete this[k]}
  addEventListener(k,f){this.events[k]=f}
  focus(){document.activeElement=this}
  setPointerCapture(){}
  getBoundingClientRect(){return {width:420,height:420,left:32,top:140}}
  showModal(){this.open=true}
  close(){this.open=false}
 }
 const document=new Element();
 document.innerHTML=file('loose.html');
 document.getElementById=k=>nodes[k];
 document.createElement=()=>new Element();
 vm.runInNewContext(source,{...engine,document,matchMedia:()=>({matches:true}),
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,String(v))},
  requestAnimationFrame:cb=>{cb();return 0}
 });
 const saved=()=>JSON.parse(storage.get('canopy.loose.v1'));
 function pointer(event,i){
  const angle=i*2*Math.PI/nodes.targets.children.length;
  nodes.board.events[event]({button:0,pointerId:3,preventDefault(){},clientX:32+210+171*Math.sin(angle),clientY:140+210-171*Math.cos(angle)});
 }
 function tap(i){pointer('pointerdown',i);pointer('pointerup',i)}
 const press=id=>nodes[id].onclick();
 return {nodes,storage,saved,pointer,tap,press,document};
}

test('Loose Ends · drag, cancellation, reload, undo and reset confirmation',()=>{
 let ui=launch();
 assert.equal(ui.nodes.targets.children.length,8);
 ui.pointer('pointerdown',1);
 ui.pointer('pointermove',0);
 ui.pointer('pointercancel',0);
 assert.equal(ui.saved().moves,0);
 ui.pointer('pointerdown',1);
 ui.pointer('pointermove',0);
 ui.pointer('pointerup',0);
 ui=launch(ui.storage);
 assert.equal(ui.saved().moves,1);
 assert.deepEqual(ui.saved().pos,[0,5,3,7]);
 ui.press('undo');
 assert.deepEqual(ui.saved().pos,puzzle(1).start);
 ui.tap(1);ui.tap(5);
 ui.press('reset');ui.press('cancel');
 assert.equal(ui.saved().moves,1);
 ui.press('reset');ui.press('accept');
 assert.equal(ui.saved().moves,0);
});

test('Loose Ends · hints, keyboard, next level and interrupted win',()=>{
 let ui=launch();
 const [from,to]=hint(puzzle(1),puzzle(1).start);
 const t=ui.nodes.targets;
 t.events.keydown({key:'ArrowLeft',target:t.children[0],preventDefault(){}});
 assert.equal(ui.document.activeElement,t.children.at(-1));
 ui.press('hint');
 assert.equal(t.children[from]['aria-pressed'],'true');
 assert.ok(t.children[to].classes.has('destination'));
 t.children[to].onclick({detail:0});
 assert.equal(ui.nodes.count.textContent,0);
 ui=launch(ui.storage);
 assert.equal(ui.nodes.next.hidden,false);
 ui.press('next');
 assert.equal(ui.saved().level,2);
 assert.equal(ui.saved().moves,0);
 assert.deepEqual(ui.saved().pos,puzzle(2).start);
});
