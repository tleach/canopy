import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as engine from '../dist/cats-engine.js';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const code=read('cats.js').replace(/^import .*?;$/gm,'');
const key='canopy.cats.v1';
function open(storage=new Map()){
  class Element{
    style={setProperty(){}};
    children=[];
    dataset={};
    classList={toggle:(name,on)=>{this[name]=on}};
    setAttribute(name,value){this[name]=value;}
    append(b){this.children.push(b);}
    replaceChildren(){this.children=[];}
    set innerHTML(markup){this.markup=markup;this.replaceChildren();}
    get innerHTML(){return this.markup;}
    focus(){document.activeElement=this;}
    showModal(){this.open=true;}
    close(){this.open=false;}
  }
  const nodes=Object.fromEntries([...read('cats.html').matchAll(/id="(.*?)"/g)].map(([,id])=>[id,new Element()]));
  const document={body:new Element(),createElement:()=>new Element(),getElementById:id=>nodes[id]};
  vm.runInNewContext(code,{...engine,document,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
  const saved=()=>JSON.parse(storage.get(key));
  const buttons=()=>nodes.board.children;
  const state=i=>buttons()[i].dataset.state;
  const tap=i=>buttons()[i].onclick();
  const press=id=>nodes[id].onclick();
  const action=i=>nodes.sheet.children[i].onclick();
  const quilt=()=>saved().quilts[saved().size];
  const solution=()=>engine.generate(saved().size,quilt().seed).solution;
  return {nodes,storage,saved,document,buttons,tap,state,press,action,quilt,solution};
}

test('Catnap · placement, moonlight, conflict checks, crosses and undo persist',()=>{
  let ui=open(new Map([[key,'invalid']]));
  assert.equal(ui.buttons().length,25);
  ui.tap(0);
  assert.equal(ui.state(0),'cat');
  for(const i of [1,4,5,6,20]){
    assert.equal(ui.state(i),'blocked');
    ui.tap(i);
    assert.ok(ui.buttons()[i].warning);
    assert.equal(ui.quilt().history.length,1);
  }
  ui.press('light');
  assert.equal(ui.state(1),'empty');
  ui.press('mark');
  ui.tap(1);
  assert.equal(ui.state(1),'cross');
  ui=open(ui.storage);
  assert.equal(ui.state(1),'cross');
  assert.equal(ui.state(5),'empty');
  ui.press('undo');ui.press('undo');
  assert.ok(ui.nodes.undo.disabled);
  assert.ok(ui.quilt().cells.every(v=>v===0));
});

test('Catnap · hints recover misplaced cats and crosses, finish each size and advance',()=>{
  let ui=open();
  for(let size=5;size<=8;size++){
    ui.press('new');ui.action(size-5);
    assert.equal(ui.buttons().length,size*size);
    const solution=ui.solution();
    const wrong=ui.buttons().findIndex((_,i)=>!solution.includes(i));
    ui.tap(wrong);
    ui.press('hint');
    assert.ok(ui.buttons()[wrong].clue);
    ui.tap(wrong);
    ui.press('mark');
    ui.tap(solution[0]);
    for(let i=0;i<size;i++){
      ui.press('hint');
      const target=ui.buttons().findIndex(b=>b.clue);
      assert.ok(solution.includes(target));
      assert.equal(ui.document.activeElement,ui.buttons()[target]);
      ui.tap(target);
      if(i===2)ui=open(ui.storage);
    }
    assert.equal(ui.nodes.next.hidden,false);
    ui=open(ui.storage);
    assert.equal(ui.nodes.next.hidden,false);
    const prior=ui.quilt().seed;
    ui.press('next');
    assert.notEqual(ui.quilt().seed,prior);
    assert.equal(ui.quilt().number,2);
    assert.equal(ui.nodes.next.hidden,true);
    assert.equal(ui.buttons().length,size*size);
  }
});

test('Catnap · keyboard movement, reset and independent progress by size',()=>{
  let ui=open();
  const keypress=(i,key)=>ui.buttons()[i].onkeydown({key,preventDefault(){}});
  keypress(4,'ArrowRight');assert.equal(ui.document.activeElement,ui.buttons()[4]);
  keypress(4,'ArrowDown');assert.equal(ui.document.activeElement,ui.buttons()[9]);
  keypress(9,'c');assert.equal(ui.state(9),'cat');
  keypress(4,'x');assert.equal(ui.state(4),'cross');
  const first=ui.quilt();
  ui.press('new');ui.action(3);
  assert.equal(ui.buttons().length,64);
  ui.tap(7);
  const larger=ui.quilt();
  ui=open(ui.storage);
  ui.press('new');ui.action(0);
  assert.deepEqual(ui.quilt(),first);
  ui.press('reset');ui.action(0);
  assert.deepEqual(ui.quilt(),first);
  ui.press('reset');ui.action(1);
  assert.ok(ui.quilt().cells.every(v=>!v));
  ui.press('undo');
  assert.deepEqual(ui.quilt(),first);
  ui.press('new');ui.action(3);
  assert.deepEqual(ui.quilt(),larger);
  ui.press('new');ui.action(4);ui.action(1);
  assert.equal(ui.quilt().number,2);
  assert.equal(ui.quilt().cells[7],0);
});
