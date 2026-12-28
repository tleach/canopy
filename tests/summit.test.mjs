import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as engine from '../dist/summit-engine.js';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const {start,valid,peak,slide,useLift,canSlide,ended}=engine;
const boardOf=(tiles,lift=true)=>({board:[...tiles,...Array(16-tiles.length).fill(0)],score:0,lift});
const first=()=>0;
const last=()=>.999;
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const checker=[2,4,2,4,4,2,4,2,2,4,2,4,4,2,4,2];

test('Summit · starts with two tiles, checks saves, and ignores impossible slides',()=>{
  const game=start(first);
  assert.deepEqual(game,boardOf([2,2]));
  assert.equal(peak(start(last)),4);
  assert.equal(valid(game),true);
  for(const g of [null,{},[],boardOf([]),boardOf([0,2]),boardOf([16,-2]),boardOf([2,6]),boardOf([4,1]),{...game,score:-5},{...game,lift:1},{...game,board:[2,2]}]){
    assert.equal(valid(g),false);
  }
  for(const dir of ['up','diagonal','constructor'])assert.equal(slide(game,dir,assert.fail),null);
});

test('Summit · merge order, one merge per number, scoring and animation coordinates',()=>{
  const game=boardOf([2,2,2,2,2,2,4,0,2,2,2,0,4,0,0,4]);
  const result=slide(game,'left',last);
  assert.deepEqual(result.game.board,[4,4,0,0,4,4,0,0,4,2,0,0,8,0,0,4]);
  assert.equal(result.spawn,15);
  assert.deepEqual(result.merged,[0,1,4,8,12]);
  assert.equal(result.game.score,24);
  assert.deepEqual(result.travel.slice(0,3),[{from:1,to:0},{from:2,to:1},{from:3,to:1}]);
  assert.deepEqual(slide(game,'right',first).game.board,[2,0,4,4,0,0,4,4,0,0,2,4,0,0,0,8]);
  assert.equal(game.score,0);
  assert.deepEqual(game.board,[2,2,2,2,2,2,4,0,2,2,2,0,4,0,0,4]);
  const vertical=boardOf([2,4,0,0,2,4,0,0,4]);
  assert.deepEqual(slide(vertical,'up',last).game.board,[4,8,0,0,4,0,0,0,0,0,0,0,0,0,0,4]);
  assert.deepEqual(slide(vertical,'down',first).game.board,[2,0,0,0,0,0,0,0,4,0,0,0,4,8,0,0]);
});

test('Summit · Lift can rescue a blocked board and only a new camp replenishes it',()=>{
  const blocked=boardOf(checker);
  assert.equal(canSlide(blocked),false);
  assert.equal(ended(blocked),false);
  assert.equal(ended({...blocked,lift:false}),true);
  assert.equal(ended(boardOf(Array.from({length:16},(_,i)=>2**(i+1)))),true);
  for(const b of [0,2,-1,16,.5,undefined])assert.equal(useLift(blocked,0,b),null);
  const rescue=useLift(blocked,0,1);
  assert.deepEqual(rescue.game.board,[4,2,...checker.slice(2)]);
  assert.equal(rescue.game.score,0);
  assert.ok(canSlide(rescue.game));
  assert.equal(useLift(rescue.game,0,1),null);
  const lifted=useLift(boardOf([8,2,8]),0,3);
  assert.deepEqual(lifted.travel,[{from:0,to:3}]);
  assert.deepEqual(lifted.game,boardOf([0,2,8,8],false));
  assert.equal(slide(lifted.game,'left',first).game.lift,true);
  assert.equal(slide(boardOf([4,4],false),'left',first).game.lift,false);
  assert.equal(slide(boardOf([16,8,8],false),'left',first).game.lift,false);
  assert.equal(slide(boardOf([2048,2048],false),'left',first).game.lift,true);
});

test('Summit · random runs conserve tile sum plus exactly one new number per legal slide',()=>{
  const random=rng(14);
  const total=g=>g.board.reduce((s,n)=>s+n,0);
  const dirs=['up','down','right','left'];
  let g=start(random);
  for(let turn=0;turn<2000;turn++){
    if(ended(g))g=start(random);
    if(!canSlide(g)){
      const i=g.board.findIndex(n=>n!==g.board[0]);
      g=useLift(g,0,i).game;
      continue;
    }
    const index=Math.floor(random()*4);
    let next;
    for(let i=0;i<4 && !next;i++)next=slide(g,dirs[(index+i)%4],random);
    assert.ok(valid(next.game));
    assert.ok([2,4].includes(next.game.board[next.spawn]));
    assert.equal(total(next.game)-total(g),next.game.board[next.spawn]);
    assert.equal(next.game.score-g.score,next.merged.reduce((s,i)=>s+next.game.board[i],0));
    assert.equal(new Set(next.merged).size,next.merged.length);
    assert.ok(peak(g)<=peak(next.game));
    g=next.game;
  }
});

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const source=read('summit.js').replace(/^import .*?;$/gm,'');
const markup=read('summit.html');
const storageKey='canopy.summit.v1';
const settle=()=>new Promise(resolve=>setImmediate(resolve));

function load(game,history=[]){
  let raw=JSON.stringify({game,history,best:game.score}), animations=0;
  const nodes={};
  class Element {
    children=[];style={setProperty(){}};events={};dataset={};classList={toggle(){}};
    set innerHTML(text){
      this.html=text;
      for(const [,id] of text.matchAll(/ id="([^"]+)"/g))nodes[id]=new Element();
    }
    get firstElementChild(){return this.children[0]}
    setAttribute(name,value){this[name]=value}
    removeAttribute(name){delete this[name]}
    append(child){this.children.push(child)}
    replaceChildren(){this.children=[]}
    addEventListener(type,fn){this.events[type]=fn}
    animate(){animations++;return {finished:Promise.resolve()}}
    setPointerCapture(){}
    focus(){}
    showModal(){this.open=true}
    close(){this.open=false}
  }
  const document=new Element();
  document.innerHTML=markup;
  document.getElementById=id=>nodes[id];
  document.createElement=()=>new Element();
  const storage={getItem:k=>k===storageKey?raw:null,setItem(k,v){if(k===storageKey)raw=v}};
  vm.runInNewContext(source,{
    ...engine,slide:(g,d)=>slide(g,d,first),start:()=>start(first),
    localStorage:storage,document,matchMedia:()=>({matches:false})
  },{filename:'summit.js'});
  const pointer=(type,x,y)=>nodes.field.events[type]({clientX:x,clientY:y,pointerId:3,button:0,preventDefault(){}});
  return {
    nodes,saved:()=>JSON.parse(raw),animations:()=>animations,pointer,
    key:key=>document.events.keydown({key,preventDefault(){}}),
    click:id=>{assert.ok(!nodes[id].disabled,id);nodes[id].onclick();}
  };
}

test('Summit · swipe, cancel, immediate save, keyboard, undo and restart confirmation',async()=>{
  const init=boardOf([2,2]);
  const ui=load(init);
  assert.equal(ui.nodes.board.children.length,16);
  ui.pointer('pointerdown',100,100);
  ui.pointer('pointercancel',100,100);
  ui.pointer('pointerup',0,100);
  assert.deepEqual(ui.saved().game,init);
  ui.pointer('pointerdown',100,100);
  ui.pointer('pointerup',0,100);
  const saved=ui.saved();
  assert.equal(saved.game.score,4);
  assert.equal(ui.nodes.undo.disabled,true);
  await settle();
  assert.equal(ui.nodes.score.textContent,'4');
  assert.ok(ui.animations()>1);
  const restored=load(saved.game,saved.history);
  restored.click('undo');
  assert.deepEqual(restored.saved().game,init);
  assert.equal(restored.saved().best,4);
  restored.key('ArrowRight');
  await settle();
  assert.equal(restored.saved().game.board[3],4);
  restored.click('restart');restored.click('action0');
  assert.equal(restored.saved().game.board[3],4);
  restored.click('restart');restored.click('action1');
  assert.deepEqual(restored.saved().game,init);
  assert.equal(restored.saved().best,4);
});

test('Summit · using Lift, continuing beyond the summit and undoing a stuck game',async()=>{
  const ui=load(boardOf(checker));
  assert.ok(!ui.nodes.modal.open);
  ui.click('lift');
  ui.nodes.board.children[0].onclick();
  ui.nodes.board.children[1].onclick();
  await settle();
  assert.equal(ui.saved().game.lift,false);
  assert.equal(ui.nodes.lift.disabled,true);
  const full=load(boardOf(checker,false),[start(first)]);
  assert.ok(full.nodes.modal.open);
  full.click('action0');
  assert.deepEqual(full.saved().game,start(first));
  const win=load(boardOf([1024,1024],false));
  win.key('ArrowLeft');
  await settle();
  assert.ok(win.nodes.modal.open);
  assert.match(win.nodes.sheet.html,/Summit reached/);
  win.click('action0');
  assert.equal(win.saved().game.lift,true);
  win.key('ArrowDown');
  await settle();
  assert.equal(win.saved().game.board[12],2048);
});
