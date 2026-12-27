import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as gems from '../dist/gems-engine.js';
import * as prism from '../dist/prism-engine.js';
import * as fern from '../dist/fern-engine.js';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
function open(id,store=new Map(),initial=null){
 const key='canopy.'+id+'.v1',sounds=[];
 if(initial)store.set(key,JSON.stringify(initial));
 class Element{
  children=[];events={};dataset={};classes=new Set();
  classList={
   add:(...cs)=>cs.forEach(c=>this.classes.add(c)),
   remove:(...cs)=>cs.forEach(c=>this.classes.delete(c)),
   toggle:(c,on)=>on?this.classes.add(c):this.classes.delete(c)
  };
  style={setProperty(name,x){this[name]=x;}};
  getBoundingClientRect(){return {left:0,top:0,width:300,height:300};}
  setPointerCapture(){}
  addEventListener(name,fn){this.events[name]=fn;}
  setAttribute(name,x){this[name]=String(x);}
  append(e){this.children.push(e);}
  remove(){this.removed=true;}
  replaceChildren(){this.children=[];}
  showModal(){this.open=true;}
  close(){this.open=false;this.events.close?.();}
  click(){if(!this.disabled)this.onclick?.({detail:0,target:this});}
 }
 const nodes=Object.fromEntries(Array.from(read(id+'.html').matchAll(/id="(.*?)"/g),([,k])=>[k,new Element()]));
 const document=Object.assign(new Element(),{body:new Element(),createElement:()=>new Element(),getElementById:k=>nodes[k]});
 const window=new Element();
 let now=0,tick;
 const context=vm.createContext({
  ...{prism,gems,fern}[id],document,window,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
  matchMedia:()=>({matches:true}),canopySound:{play:k=>sounds.push(k)},
  performance:{now:()=>now},setInterval:fn=>{tick=fn;}
 });
 vm.runInContext(read('tabletop.js').replace(/^export /gm,''),context);
 vm.runInContext(read(id+'.js').replace(/^import .*?;$/gm,''),context,{filename:id+'.js'});
 function point(el,name,x,y,type='touch'){
  el.events['pointer'+name]({pointerId:5,button:0,pointerType:type,clientX:x,clientY:y,preventDefault(){}});
 }
 function tap(el,x,y){point(el,'down',x,y);point(el,'up',x,y);}
 return {nodes,store,saved:()=>JSON.parse(store.get(key)),point,tap,sounds,document,wait(ms){now+=ms;tick?.();}};
}
test('Prism · no secret in the board until solved, partial row persists, colours can be corrected',()=>{
 const ui=open('prism'),{nodes:n}=ui;
 const code=ui.saved().code;
 assert.equal(n.secret.innerHTML.match(/\?/g).length,4);
 n.palette.children[(code[0]+1)%6].click();
 n.erase.click();n.palette.children[code[0]].click();
 assert.ok(n.guess.disabled);
 const other=open('prism',ui.store),b=other.nodes;
 for(const v of code.slice(1))b.palette.children[v].click();
 assert.equal(b.guess.disabled,false);
 b.guess.click();
 assert.equal(other.saved().wins,1);assert.equal(other.sounds.at(-1),'win');
 assert.match(b.note.textContent,/Unlocked/);
 assert.equal(b.secret.innerHTML.includes('?'),false);
 b.guess.click();assert.equal(other.saved().rows.length,0);
 assert.equal(other.saved().wins,1);
});
test('Prism · the eighth miss reveals the code and blocks all further edits',()=>{
 const g=prism.deal(false);g.rows=Array(7).fill([0,0,0,0]);
 const ui=open('prism',undefined,g),n=ui.nodes;
 for(let i=0;i<4;i++)n.palette.children[1].click();
 n.guess.click();assert.match(n.note.textContent,/Out of tries/);
 assert.ok(n.palette.children.every(b=>b.disabled));
 const other=open('prism',ui.store);
 assert.equal(other.nodes.guess.textContent,'Again');
 assert.equal(other.saved().rows.length,8);
});
test('Fern Hunt · trace words backwards or tap both ends, complete and resume a timed search',()=>{
 let ui=open('fern');
 const {paths,n}=ui.saved(),coords=i=>[(i%n+.5)*300/n,(Math.floor(i/n)+.5)*300/n];
 paths.forEach((p,i)=>{
  const {board}=ui.nodes,a=coords(p[0]),b=coords(p.at(-1));
  if(i%2){ui.tap(board,...a);ui.tap(board,...b);}
  else{
   ui.point(board,'down',...b);ui.point(board,'move',...a);ui.point(board,'up',...a);
  }
  assert.ok(ui.saved().found[i]);
  if(!i){
   ui.wait(2200);ui.nodes.help.click();ui.wait(4200);
   ui.nodes.close.click();ui.wait(1100);
   assert.equal(ui.nodes.time.textContent,'0:03');
   ui.document.hidden=true;ui.document.events.visibilitychange();
   ui=open('fern',ui.store);assert.equal(ui.nodes.time.textContent,'0:03');
  }
 });
 assert.match(ui.nodes.note.textContent,/All 8 found/);assert.equal(ui.sounds.at(-1),'win');
 ui.wait(5000);assert.equal(ui.nodes.time.textContent,'0:03');
 ui.nodes.new.click();
 assert.ok(ui.saved().found.every(x=>x===null));
});
test('Fern Hunt · interrupted strokes reset safely and new-grid dialogue preserves the current puzzle until confirmed',()=>{
 const {nodes:n,point,saved}=open('fern');
 const g=saved();
 point(n.board,'down',45,105);point(n.board,'cancel',15,15);
 n.size.click();n.close.click();assert.deepEqual(saved().grid,g.grid);
 n.hint.click();assert.match(n.note.textContent,/gold/);
 n.size.click();n.sheet.children.at(-1).click();
 assert.equal(saved().n,12);assert.ok(fern.valid(saved()));
});
test('Gemsmith · tap, invalid overlap, undo, persistent high score and touch drag',()=>{
 const game=gems.fresh(()=>0);
 const ui=open('gems',undefined,{game,best:0}),{nodes:n,point,saved}=ui;
 n.rack.children[0].click();n.board.children[40].click();
 assert.equal(saved().game.board[40],1);assert.equal(saved().game.score,1);
 n.rack.children[1].click();n.board.children[40].click();
 assert.equal(saved().game.score,1);
 n.undo.click();assert.deepEqual(saved().game,game);assert.equal(saved().best,1);
 const resumed=open('gems',ui.store);
 const rack=resumed.nodes.rack;
 point(rack.children[1],'down',140,430);point(rack,'move',285,318);
 assert.ok(resumed.nodes.board.children[99].classes.has('ghost'));
 point(rack,'up',285,318);
 assert.equal(resumed.saved().game.board[99],1);
 assert.equal(resumed.saved().game.score,1);
});
test('Gemsmith · cancellation preserves pieces, a game over can be undone',()=>{
 const game=gems.fresh(()=>0);
 // Leave two non-adjacent holes per row and column, precluding a domino.
 game.board=game.board.map((_,i)=>[0,4].includes((i%10+10-Math.floor(i/10))%10)?0:1);
 game.rack=[game.rack[0],{shape:1,colour:2},null];
 const {nodes:n,point,saved}=open('gems',undefined,{game});
 point(n.rack.children[0],'down',150,410);
 point(n.rack,'move',15,48);point(n.rack,'cancel',15,48);
 assert.deepEqual(saved().game,game);
 n.rack.children[0].click();n.board.children[0].click();
 assert.equal(gems.stuck(saved().game),true);
 assert.match(n.note.textContent,/No shapes fit/);
 n.undo.click();assert.deepEqual(saved().game,game);
});
