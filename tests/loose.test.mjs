import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as engine from '../dist/loose-engine.js';
const {puzzle,valid,hint,move,crossings,leadsHome,reroute}=engine;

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
  assert.ok(leadsHome(q,start,q.route));
  assert.equal(crossings(edges,start.map((_,i)=>i)),0);
  const links=edges.flat();
  assert.ok(links.every(i=>i>=0&&i<start.length));
  assert.equal(new Set(links).size,start.length);
  assert.ok(edges.length<=14);
  assert.ok(start.every((_,i)=>links.filter(v=>v===i).length<=3));
 }
 assert.equal(levels.size,600);
});

test('Loose Ends · a lower rope cannot slip through the upper one or swap sockets',()=>{
 const q=puzzle(1);
 assert.equal(move(q,q.start,1,5),null);
 assert.equal(move(q,q.start,1,4),null);
 assert.deepEqual(move(q,q.start,3,4),[1,5,4,7]);
 assert.deepEqual(move(q,q.start,1,0),[0,5,3,7]);
 assert.deepEqual(q.start,[1,5,3,7]);
 for(const [a,b] of [[1,-1],[1,1],[1,8],[1,2.1],[2,1]])assert.equal(move(q,q.start,a,b),null);
 for(const p of [undefined,[],[1,2,3,4,5],[1,1,2,3],[0,2,3,8],[-1,0,1,2],[2,4,6,6.1]])assert.equal(valid(p,q),false);
 // A peg with a free strand and a trapped one is still trapped.
 const shared={slots:8,edges:[[0,1],[2,3],[0,4]]};
 const pos=[1,5,3,7,2];
 assert.equal(move(shared,pos,1,4),null);
 // Move the top rope out of the way, then the blocked peg can pass.
 const loose=move(shared,pos,3,6);
 assert.ok(move(shared,loose,1,4));
});

test('Loose Ends · hints terminate even after arbitrary prior moves',()=>{
 for(let level=1;level<=84;level++){
  const q=puzzle(level),{start,slots,edges}=q;
  let p=start,route=q.route;
  for(let i=0;i<30&&crossings(edges,p);i++){
   const from=p[i%p.length],to=(level+i*3)%slots;
   const next=move(q,p,from,to);
   if(!next)continue;
   assert.deepEqual(move(q,next,to,from),p);
   p=next;
   route=reroute(q,route,p,from,to);
   assert.ok(leadsHome(q,p,route));
  }
  let remaining=route.length;
  while(crossings(edges,p)){
   route=hint(q,p,route);
   const [[from,to]]=route;
   p=move(q,p,from,to);
   assert.ok(valid(p,q));
   route=reroute(q,route,p,from,to);
   assert.ok(route.length<remaining);
   remaining=route.length;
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
 ui.tap(1);ui.tap(0);
 ui.press('reset');ui.press('cancel');
 assert.equal(ui.saved().moves,1);
 ui.press('reset');ui.press('accept');
 assert.equal(ui.saved().moves,0);
});

test('Loose Ends · hints, keyboard, next level and interrupted win',()=>{
 let ui=launch();
 const [[from,to]]=hint(puzzle(1),puzzle(1).start);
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

test('Loose Ends · taps, wiggling around a rope end, swaps, fast flicks and keyboard respect the same block',()=>{
 const ui=launch(),{nodes,tap,pointer,saved}=ui,t=nodes.targets.children;
 tap(1);
 assert.ok(t[0].classes.has('available'));
 assert.ok(!t[4].classes.has('available'));
 tap(4);
 assert.match(nodes.note.textContent,/in the way/);
 assert.ok(nodes.ropes.children[1].classes.has('blocked'));
 assert.equal(saved().moves,0);
 t[4].onclick({detail:0});
 assert.equal(saved().moves,0);
 tap(5);
 assert.equal(saved().moves,0);
 pointer('pointerdown',1);
 pointer('pointerup',5);
 assert.match(nodes.note.textContent,/occupied/);
 assert.equal(saved().moves,0);
 for(let i=0;i<5;i++){
  pointer('pointerdown',1);
  if(i){
   for(const s of [0,7,6,7,0,2,3,4])pointer('pointermove',s);
   assert.match(nodes.note.textContent,/in the way/);
   const [,x,y]=nodes.pegs.children.at(-1).transform.match(/translate\(([.\d]+) ([.\d]+)/);
   assert.ok(Number(x)>Number(y),'drag preview remains on the original side of the upper diagonal');
  }
  pointer('pointerup',4);
  assert.deepEqual(saved().pos,puzzle(1).start);
  assert.equal(saved().moves,0);
 }
 tap(3);tap(0);
 assert.equal(nodes.count.textContent,0);
 ui.press('undo');
 assert.equal(nodes.count.textContent,1);
 assert.ok(leadsHome(puzzle(1),saved().pos,saved().route));
});

test('Loose Ends · migrate previous progress, retire old swaps and preserve the level if a knot needs retying',()=>{
 const legacy=(level,pos,history=[])=>launch(new Map([['canopy.loose.v1',JSON.stringify({level,pos,history,moves:5})]]));
 const ui=legacy(1,[0,5,3,7],[[5,1,3,7],[1,5,3,7]]);
 assert.deepEqual(ui.saved().pos,[0,5,3,7]);
 assert.equal(ui.saved().moves,5);
 assert.deepEqual(ui.saved().history,[[1,5,3,7]]);
 ui.press('undo');
 assert.equal(ui.nodes.undo.disabled,true);
 const solved=legacy(7,[0,1,2,3,4,5,6,7]);
 assert.equal(solved.nodes.next.hidden,false);
 const migrated=legacy(5,[6,8,2,10,9,1,3]);
 const {level,pos,route}=migrated.saved();
 assert.equal(level,5);
 assert.ok(leadsHome(puzzle(5),pos,route));
});
