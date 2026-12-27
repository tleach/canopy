import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {settings} from '../dist/alibi-cases.js';
import * as engine from '../dist/alibi-engine.js';

const file=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const code=file('alibi.js').replace(/^import .*?;$/gm,'');
function open(store=new Map()){
 const key='canopy.alibi.v1',ids={},sounds=[];
 class Element{
  children=[];disabled=false;
  append(e){this.children.push(e);}
  replaceChildren(){this.children=[];}
  setAttribute(k,v){this[k]=String(v);}
  set innerHTML(text){
   for(const [,id] of text.matchAll(/ id="(.*?)"/g))ids[id]=new Element();
   this.html=text;
  }
  showModal(){this.open=true;}
  close(){this.open=false;}
 }
 const document=Object.assign(new Element(),{getElementById:id=>ids[id],createElement:()=>new Element()});
 document.innerHTML=file('alibi.html');
 vm.runInNewContext(code,{...engine,settings,document,canopySound:{play:event=>sounds.push(event)},
  localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}},{filename:'alibi.js'});
 const state=()=>JSON.parse(store.get(key));
 const current=()=>state().games[state().current];
 const press=(...keys)=>keys.forEach(id=>{
  assert.ok(ids[id]&&!ids[id].disabled,'button '+id);ids[id].onclick();
 });
 function accuse(answer){
  answer.forEach((a,i)=>press('pick'+i+a));
  press('submit');
 }
 return {state,current,press,ids,store,sounds,accuse};
}
test('Alibi · tap, cross off a clue, switch sheets, undo, reload and switch cases without losing notes',()=>{
 const ui=open(),{ids,press}=ui;
 press('cell0','cell0');assert.equal(ui.current().marks[0],1);
 assert.equal(ids.cell1.className,'implied');
 press('tab1','cell9','tab2','undo');assert.equal(ui.current().grid,1);
 press('list');ids.full.children[0].onclick();assert.equal(ids.clues.children[0]['aria-pressed'],'true');
 press('back','cases','case9');
 assert.equal(ui.state().current,10);assert.equal(ids.liar.hidden,false);
 assert.equal(ui.current().marks.length,48);
 const reload=open(ui.store);reload.press('cases','case0');
 assert.deepEqual(reload.current().crossed,[0]);assert.equal(reload.current().marks[0],1);
 reload.press('help','wipe','confirm');
 assert.ok(reload.current().marks.every(m=>m===0));
 assert.deepEqual(reload.current().crossed,[]);
});
test('Alibi · incorrect accusation keeps the grid private, a correct one closes a case and advances',()=>{
 const {press,ids,current,state,accuse,sounds,store}=open();
 press('hint');assert.equal(current().hints,1);assert.match(ids.note.textContent,/Clue/);
 press('accuse');assert.ok(ids.submit.disabled);
 const p=engine.puzzle(1),bad=p.answer.slice();bad[0]=(bad[0]+1)%3;
 accuse(bad);assert.equal(current().wrong,1);assert.equal(current().solved,false);
 assert.ok(current().marks.every(v=>v===0));
 assert.equal(sounds.at(-1),'error');
 accuse(p.answer);assert.ok(current().solved);assert.equal(sounds.at(-1),'win');
 assert.equal(ids.heading.textContent,'Case closed');assert.ok(ids.sheet.html.includes(p.reveal));
 press('next');assert.equal(state().current,2);
 const back=open(store);back.press('cases','case0');
 assert.equal(back.ids.accuse.textContent,'Solution');
 assert.ok(back.ids.hint.disabled);assert.ok(back.ids.cell0.disabled);
});
test('Alibi · all 16 first-book cases can be completed, later books vary, and each score is retained',()=>{
 const ui=open();
 for(let i=1;i<=16;i++){
  ui.press('accuse');ui.accuse(engine.puzzle(i).answer);assert.ok(ui.current().solved);
  ui.press('next');
 }
 assert.equal(ui.state().current,17);
 assert.equal(ui.ids.title.textContent,settings[0].title);
 ui.press('cases','previous','case15');assert.equal(ui.state().current,16);
 assert.equal(ui.current().solved,true);
});
