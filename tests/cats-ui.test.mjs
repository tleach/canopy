import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as engine from '../dist/cats-engine.js';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const code=read('cats.js').replace(/^import .*?;$/gm,'');
const key='canopy.cats.v1';

// The simulated clock advances only on input or an explicit wait. That lets us
// assert feedback on the second tap and check for stray delayed crosses later.
function open(storage=new Map()){
  let now=1000,nextTimer=0,randomSeed=378;
  const timers=new Map();
  function setTimeout(fn,delay){
    timers.set(++nextTimer,{fn,time:now+delay});
    return nextTimer;
  }
  function wait(ms){
    const until=now+ms;
    for(;;){
      const first=[...timers].sort((a,b)=>a[1].time-b[1].time)[0];
      if(!first||first[1].time>until)break;
      timers.delete(first[0]);now=first[1].time;first[1].fn();
    }
    now=until;
  }
  class Element{
    style={setProperty(name,value){this[name]=value;}};
    children=[];dataset={};events={};classes=new Set();
    clientLeft=2;clientTop=2;clientWidth=340;clientHeight=340;
    classList={
      add:name=>this.classes.add(name),remove:name=>this.classes.delete(name),
      toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name),
      contains:name=>this.classes.has(name)
    };
    setAttribute(name,value){this[name]=String(value);}
    addEventListener(name,fn){this.events[name]=fn;}
    setPointerCapture(id){this.pointer=id;}
    getBoundingClientRect(){return {left:16,top:142,width:344,height:344};}
    append(b){this.children.push(b);}
    replaceChildren(){this.children=[];}
    set innerHTML(markup){this.markup=markup;this.replaceChildren();}
    get innerHTML(){return this.markup;}
    focus(){document.activeElement=this;}
    showModal(){this.open=true;}
    close(){this.open=false;}
  }
  const nodes=Object.fromEntries([...read('cats.html').matchAll(/id="(.*?)"/g)].map(([,id])=>[id,new Element()]));
  const document=Object.assign(new Element(),{body:new Element(),createElement:()=>new Element(),getElementById:id=>nodes[id]});
  const window=new Element();
  const math=Object.create(Math);
  math.random=()=>((randomSeed=(Math.imul(randomSeed,1664525)+1013904223)>>>0)/4294967296);
  vm.runInNewContext(code,{
    ...engine,document,window,Math:math,performance:{now:()=>now},setTimeout,clearTimeout:id=>timers.delete(id),
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))}
  },{filename:'cats.js'});
  const saved=()=>JSON.parse(storage.get(key));
  const buttons=()=>nodes.board.children;
  const state=i=>buttons()[i].dataset.state;
  const press=id=>nodes[id].onclick();
  const action=i=>nodes.sheet.children[i].onclick();
  const quilt=()=>saved().quilts[saved().size];
  const puzzle=()=>engine.generate(saved().size,quilt().seed,quilt().single===true);
  const choose=size=>{press('new');action(size-5);};
  const keypress=(i,key)=>buttons()[i].onkeydown({key,preventDefault(){}});
  function pointer(type,i,id=1,dx=0,dy=0){
    const n=saved().size,b=nodes.board,box=b.getBoundingClientRect();
    b.events[type]({
      type,target:type==='pointerdown'?buttons()[i]:b,currentTarget:b,
      pointerId:id,isPrimary:id===1,pointerType:'touch',button:0,timeStamp:now,
      clientX:box.left+b.clientLeft+(i%n+.5)*b.clientWidth/n+dx,
      clientY:box.top+b.clientTop+(Math.floor(i/n)+.5)*b.clientHeight/n+dy,
      preventDefault(){}
    });
    if(type==='pointerup'||type==='pointercancel'){
      b.events.lostpointercapture?.({pointerId:id});
      b.pointer=undefined;
    }
  }
  function tap(i,delay=500){
    pointer('pointerdown',i);wait(42);pointer('pointerup',i);
    // Browsers can also send a compatibility click after pointerup.
    buttons()[i].onclick?.({detail:1,preventDefault(){}});
    wait(delay);
  }
  function doubleTap(i){tap(i,95);tap(i,0);}
  function swipe(a,b){
    pointer('pointerdown',a);wait(20);pointer('pointermove',b);wait(20);pointer('pointerup',b);
    wait(500);
  }
  return {nodes,storage,saved,document,window,buttons,tap,doubleTap,swipe,pointer,wait,state,press,action,quilt,puzzle,choose,keypress};
}

function checkHearts(ui,left){
  assert.equal(ui.quilt().hearts,left);
  assert.equal(ui.nodes.hearts['aria-label'],left+' of 3 hearts');
}

test('Catnap · individual taps toggle marks, quick taps on different squares never form a double tap',()=>{
  const ui=open(new Map([[key,'invalid']]));
  assert.equal(ui.buttons().length,25);
  ui.tap(0,55);ui.tap(1,55);ui.tap(2);
  assert.deepEqual(ui.quilt().cells.slice(0,4),[2,2,2,0]);
  assert.equal(ui.quilt().history.length,3);
  ui.tap(1);
  assert.equal(ui.state(1),'empty');
  ui.press('undo');
  assert.equal(ui.state(1),'cross');
  assert.deepEqual(open(ui.storage).quilt(),ui.quilt());
});

test('Catnap · a wrong first guess is flagged on the second tap without using undo or revealing a solution',()=>{
  const ui=open(),solution=ui.puzzle().solution;
  const wrong=ui.buttons().findIndex((_,i)=>!solution.includes(i));
  const before=ui.quilt();
  checkHearts(ui,3);
  ui.doubleTap(wrong);
  checkHearts(ui,2);
  assert.equal(ui.state(wrong),'empty');
  assert.ok(ui.buttons()[wrong].classList.contains('warning'));
  assert.match(ui.nodes.note.textContent,/No cat here/i);
  assert.ok(ui.buttons().every(el=>!el.classList.contains('clue')));
  assert.ok(ui.nodes.undo.disabled);
  ui.wait(700);
  assert.deepEqual(ui.quilt(),{...before,hearts:2});
  ui.tap(wrong);
  checkHearts(ui,2);
  const crossed=ui.quilt();
  ui.doubleTap(wrong);
  assert.match(ui.nodes.note.textContent,/No cat here/i);
  ui.wait(700);
  assert.deepEqual(ui.quilt(),{...crossed,hearts:1});
  ui.doubleTap(solution[0]);
  assert.equal(ui.state(solution[0]),'cat');
  ui.wait(700);
  assert.equal(ui.quilt().history.length,2);
  assert.ok(ui.buttons().every(el=>el.dataset.state!=='blocked'));
  assert.equal(ui.nodes.light,undefined);
  ui.press('undo');
  assert.deepEqual(ui.quilt(),{...crossed,hearts:1});
});

test('Catnap · a third wrong double-tap ends the attempt, even across reloads, and retry starts the same quilt clean',()=>{
  let ui=open();
  const initial=ui.quilt(),{solution}=ui.puzzle();
  const wrong=ui.buttons().flatMap((_,i)=>solution.includes(i)?[]:[i]);
  ui.doubleTap(solution[0]);
  ui.tap(wrong[3]);
  ui.doubleTap(wrong[0]);
  ui.doubleTap(wrong[1]);
  checkHearts(ui,1);
  assert.ok(!ui.nodes.modal.open);
  const before=ui.quilt();
  ui=open(ui.storage);
  checkHearts(ui,1);
  ui.doubleTap(wrong[2]);
  const lost={...before,hearts:0};
  for(let pass=0;pass<2;pass++){
    if(pass)ui=open(ui.storage);
    checkHearts(ui,0);
    const modal=ui.nodes.modal;
    assert.ok(modal.open);
    let prevented=false;
    (modal.oncancel||modal.events.cancel).call(modal,{preventDefault(){prevented=true;}});
    assert.ok(prevented,'Escape cannot resume a failed quilt');
    ui.doubleTap(solution[1]);
    ui.keypress(solution[2],'Enter');
    ui.swipe(15,19);
    assert.deepEqual(ui.quilt(),lost);
  }
  ui.action(0);
  assert.ok(!ui.nodes.modal.open);
  checkHearts(ui,3);
  assert.deepEqual(ui.quilt(),initial);
  assert.ok(ui.nodes.undo.disabled);
  ui.doubleTap(solution[0]);
  assert.equal(ui.state(solution[0]),'cat');
  checkHearts(ui,3);
});

test('Catnap · a swipe marks the full row, skips cats and prior marks, and undoes as one move',()=>{
  const ui=open();
  ui.choose(10);
  const cat=ui.puzzle().solution[0];
  const marked=(cat+3)%10;
  ui.doubleTap(cat);
  ui.tap(marked);
  const before=ui.quilt();
  ui.swipe(9,0);
  checkHearts(ui,3);
  assert.deepEqual(ui.quilt().cells.slice(0,10),Array.from({length:10},(_,i)=>i===cat?1:2));
  assert.ok(ui.quilt().cells.slice(10).every(c=>!c));
  assert.equal(ui.quilt().history.length,before.history.length+1);
  const resumed=open(ui.storage);
  resumed.press('undo');
  assert.deepEqual(resumed.quilt(),before);
  resumed.swipe(1,91);
  for(let i=1;i<100;i+=10)assert.equal(resumed.state(i),i===cat?'cat':'cross');
  resumed.press('undo');
  assert.deepEqual(resumed.quilt(),before);
});

test('Catnap · cancelling a swipe restores the original board, quick flicks include skipped cells',()=>{
  const ui=open(),before=ui.quilt();
  ui.pointer('pointerdown',0);ui.pointer('pointermove',3);
  ui.pointer('pointercancel',3);
  ui.wait(500);
  assert.deepEqual(ui.quilt(),before);
  assert.ok(ui.buttons().every(el=>el.dataset.state==='empty'));
  ui.pointer('pointerdown',0);ui.pointer('pointerup',4);
  ui.wait(500);
  assert.deepEqual(ui.quilt().cells.slice(0,5),[2,2,2,2,2]);
  ui.press('undo');assert.deepEqual(ui.quilt(),before);
});

test('Catnap · explicit hints, completion, reloads and fresh puzzles on each of six sizes',()=>{
  let ui=open();
  for(let size=5;size<=10;size++){
    ui.choose(size);
    assert.equal(ui.buttons().length,size*size);
    const {solution,regions}=ui.puzzle();
    const singletons=rs=>new Set(rs.filter(c=>rs.indexOf(c)===rs.lastIndexOf(c))).size;
    assert.equal(singletons(regions),1);
    ui.doubleTap(regions.findIndex((_,i)=>!solution.includes(i)));
    ui.tap(solution[0]);
    for(let i=0;i<size;i++){
      ui.press('hint');
      const target=ui.buttons().findIndex(b=>b.classList.contains('clue'));
      assert.ok(solution.includes(target));
      assert.equal(ui.document.activeElement,ui.buttons()[target]);
      ui.doubleTap(target);
      assert.equal(ui.state(target),'cat');
      if(i===2)ui=open(ui.storage);
    }
    assert.equal(ui.nodes.next.hidden,false);
    checkHearts(ui,2);
    ui=open(ui.storage);
    assert.equal(ui.nodes.next.hidden,false);
    checkHearts(ui,2);
    const prior=ui.quilt().seed;
    ui.press('next');
    checkHearts(ui,3);
    assert.notEqual(ui.quilt().seed,prior);
    assert.equal(ui.quilt().number,2);
    assert.equal(singletons(ui.puzzle().regions),0);
    assert.equal(ui.nodes.next.hidden,true);
    assert.equal(ui.buttons().length,size*size);
  }
});

test('Catnap · keyboard movement, reset and independent progress by size',()=>{
  let ui=open();
  const cat=ui.puzzle().solution[1];
  ui.keypress(4,'ArrowRight');assert.equal(ui.document.activeElement,ui.buttons()[4]);
  ui.keypress(4,'ArrowDown');assert.equal(ui.document.activeElement,ui.buttons()[9]);
  ui.keypress(cat,'c');assert.equal(ui.state(cat),'cat');
  ui.keypress(4,'x');assert.equal(ui.state(4),'cross');
  ui.keypress(cat-5,'Enter'); // Same column as the cat in row two.
  checkHearts(ui,2);
  const first=ui.quilt();
  ui.choose(9);
  ui.tap(7);
  checkHearts(ui,3);
  const larger=ui.quilt();
  ui=open(ui.storage);
  ui.choose(5);
  assert.deepEqual(ui.quilt(),first);
  ui.press('reset');ui.action(0);
  assert.deepEqual(ui.quilt(),first);
  ui.press('reset');ui.action(1);
  assert.ok(ui.quilt().cells.every(v=>!v));
  checkHearts(ui,2);
  ui.press('undo');
  assert.deepEqual(ui.quilt(),first);
  ui.choose(9);
  assert.deepEqual(ui.quilt(),larger);
  ui.press('new');ui.action(6);ui.action(1);
  assert.equal(ui.quilt().number,2);
  assert.equal(ui.quilt().cells[7],0);
});

test('Catnap · existing v9 saves retain their puzzles and mark an old incorrect guess',()=>{
  const cells=Array(25).fill(0);
  cells[3]=1;cells[4]=2;cells[10]=1;
  const old={size:5,light:true,quilts:{5:{number:1,seed:13,cells,history:[]}}};
  const ui=open(new Map([[key,JSON.stringify(old)]]));
  checkHearts(ui,3);
  assert.deepEqual(ui.puzzle().solution,[3,5,12,19,21]);
  assert.equal(ui.state(3),'cat');
  assert.equal(ui.state(4),'cross');
  assert.ok(ui.buttons()[10].classList.contains('warning'));
  assert.ok(ui.buttons().every(el=>el.dataset.state!=='blocked'));
  ui.doubleTap(10);
  checkHearts(ui,3);
  assert.equal(ui.state(10),'empty');
  assert.equal(ui.nodes.count.textContent,'1 / 5');
  ui.press('undo');
  assert.ok(ui.buttons()[10].classList.contains('warning'));
});

test('Catnap · a pending mark cannot leak across boards or disappear when the app is hidden',()=>{
  let ui=open();
  ui.tap(8,30);
  ui.choose(6);
  ui.wait(700);
  assert.ok(ui.quilt().cells.every(c=>!c));
  ui.choose(5);
  assert.equal(ui.state(8),'cross');
  ui.tap(7,30);
  ui.document.hidden=true;
  ui.document.events.visibilitychange();
  ui=open(ui.storage);
  assert.equal(ui.state(7),'cross');
  assert.equal(ui.state(8),'cross');
});

test('Catnap · pressing C and double-tapping both reject a wrong square that fits local constraints',()=>{
  const ui=open();
  const puzzle=ui.puzzle();
  const cat=puzzle.solution[0];
  const wrong=puzzle.regions.findIndex((_,i)=>!puzzle.solution.includes(i)&&!engine.conflict(cat,i,puzzle));
  assert.ok(wrong>=0);
  ui.doubleTap(cat);
  const before=ui.quilt();
  ui.doubleTap(wrong);
  assert.ok(ui.buttons()[wrong].classList.contains('warning'));
  assert.match(ui.nodes.note.textContent,/No cat here/i);
  assert.deepEqual(ui.quilt(),{...before,hearts:2});
  ui.keypress(wrong,'c');
  assert.equal(ui.state(wrong),'empty');
  assert.deepEqual(ui.quilt(),{...before,hearts:1});
  ui.buttons()[wrong].onclick({detail:0});
  checkHearts(ui,1);
  ui.action(0);
  checkHearts(ui,0);
  assert.ok(ui.nodes.modal.open);
  assert.deepEqual(ui.quilt(),{...before,hearts:0});
});

test('Catnap · assistive activation offers both actions without a timed double tap',()=>{
  const ui=open(),cat=ui.puzzle().solution[0];
  const activate=i=>ui.buttons()[i].onclick({detail:0});
  activate(cat);
  assert.ok(ui.nodes.modal.open);
  ui.action(1);assert.equal(ui.state(cat),'cross');
  activate(cat);ui.action(0);assert.equal(ui.state(cat),'cat');
  activate(cat);ui.action(0);assert.equal(ui.state(cat),'empty');
  ui.keypress(cat,'Enter');assert.equal(ui.state(cat),'cat');
  ui.keypress(cat,' ');assert.equal(ui.state(cat),'cat');
  ui.doubleTap(cat);assert.equal(ui.state(cat),'empty');
  ui.keypress(cat,' ');assert.equal(ui.state(cat),'cross');
  checkHearts(ui,3);
});

test('Catnap · repeated swipes leave crosses in place and an interrupted gesture is never committed',()=>{
  const ui=open();
  ui.swipe(0,4);
  const once=ui.quilt();
  ui.swipe(4,0);
  assert.deepEqual(ui.quilt(),once);
  ui.pointer('pointerdown',10);
  ui.pointer('pointermove',13);
  ui.pointer('lostpointercapture',13);
  ui.pointer('pointerup',14);
  ui.wait(700);
  assert.deepEqual(ui.quilt(),once);
  ui.pointer('pointerdown',24,2);
  ui.pointer('pointerup',24,2);
  ui.wait(700);
  assert.deepEqual(ui.quilt(),once);
  ui.press('undo');
  ui.tap(9,20);
  ui.press('undo');
  ui.wait(700);
  assert.ok(ui.quilt().cells.every(c=>!c));
});

test('Catnap · 10×10 taps near cell edges exclude the board border from hit testing',()=>{
  const ui=open();
  ui.choose(10);
  // 34px squares. Touch 1px inside the corner closest to the board centre.
  for(const [i,shift] of [[0,16],[99,-16]]){
    ui.pointer('pointerdown',i,1,shift,shift);
    ui.pointer('pointerup',i,1,shift,shift);
    ui.wait(500);
  }
  assert.deepEqual(ui.quilt().cells.flatMap((v,i)=>v?[i]:[]),[0,99]);
});
