import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {levels} from '../dist/wind-engine.js';
import * as endlessTools from '../dist/endless.js';
import {generateWind} from '../dist/wind-generator.js';

const source=readFileSync(new URL('../dist/wind.js',import.meta.url),'utf8')
  .replace(/^import .*?;$/gm,'');
const markup=readFileSync(new URL('../dist/wind.html',import.meta.url),'utf8');

function start(storage=new Map()){
  const ids={}, timers=new Map();
  let timeId=0;
  class Element {
    children=[]; handlers={}; dataset={}; attributes={}; textContent='';
    style={setProperty(k,v){this[k]=String(v)}};
    classList={toggle(){}};
    set innerHTML(html){
      this.html=html;
      for(const [,id] of html.matchAll(/ id="([^"]+)"/g))ids[id]=new Element();
    }
    get innerHTML(){return this.html}
    append(el){this.children.push(el)}
    replaceChildren(){this.children=[]}
    setAttribute(k,v){this.attributes[k]=String(v)}
    addEventListener(type,fn){this.handlers[type]=fn}
    setPointerCapture(id){this.pointer=id}
    getBoundingClientRect(){return {width:213,height:213,left:72.5,top:411.25}}
    showModal(){this.open=true}
    close(){this.open=false}
  }
  const document=new Element();
  document.innerHTML=markup;
  document.getElementById=id=>ids[id];
  document.createElement=()=>new Element();
  vm.runInNewContext(source,{
    document,levels,generateWind,...endlessTools,
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))},
    setTimeout(fn,ms){timers.set(++timeId,{fn,ms});return timeId},
    clearTimeout(id){timers.delete(id)}
  },{filename:'wind.js'});
  const key=key=>document.handlers.keydown({key,preventDefault(){}});
  const spell=word=>{for(const ch of word)key(ch);key('Enter')};
  function advance(){
    for(const [id,t] of [...timers].sort((a,b)=>a[1].ms-b[1].ms)){
      if(timers.delete(id))t.fn();
    }
  }
  function point(event,ch,pointerId=7){
    const target=ids.letters.children.find(b=>b.textContent===ch);
    assert.ok(target,'letter '+ch+' on the wheel');
    const r=ids.wheel.getBoundingClientRect();
    const clientX=r.left+parseFloat(target.style.left)*r.width/100;
    const clientY=r.top+parseFloat(target.style.top)*r.height/100;
    ids.wheel.handlers[event]({target,clientX,clientY,pointerId,button:0,preventDefault(){}});
  }
  const saved=()=>JSON.parse(storage.get('canopy.wind.v1'));
  return {ids,storage,saved,key,spell,advance,point};
}

test('Crosswind · keyboard completes the first crossword, then advances and reopens the next one',()=>{
  const {ids,saved,storage,key,spell,advance}=start();
  const board=levels[0];
  assert.equal(saved().index,0);
  assert.equal(ids.letters.children.length,board.rack.length);
  ids.help.onclick();
  key('s');
  assert.equal(ids.enter.disabled,true);
  ids.got.onclick();
  key('s');key('t');key('Backspace');
  assert.equal(ids.selection.textContent,'S');
  key('Escape');
  assert.equal(ids.enter.disabled,true);
  spell('so');
  assert.match(ids.selection.textContent,/three letters/i);
  assert.deepEqual(saved().boards[0].words,[]);
  for(const [i,w] of board.words.entries()){
    spell(w.text.toLowerCase());
    assert.ok(saved().boards[0].words.includes(w.text));
    assert.ok(ids.progress.innerHTML.includes((i+1)+' / '+board.words.length));
    for(let n=0;n<w.text.length;n++){
      const tile=ids.grid.children.find(c=>c.style.gridColumn===w.x+w.dx*n+1 && c.style.gridRow===w.y+w.dy*n+1);
      assert.equal(tile.textContent,w.text[n]);
      assert.match(tile.className,/\bfilled\b/);
    }
  }
  assert.deepEqual(saved().completed,[0]);
  assert.equal(ids.hint.disabled,true);
  assert.equal(ids.shuffle.disabled,true);
  advance();
  assert.ok(ids.dialog.open);
  ids.next.onclick();
  assert.equal(saved().index,1);
  assert.equal(ids.dialog.open,false);
  assert.deepEqual(saved().boards[1].words,[]);
  const reopened=start(storage);
  assert.equal(reopened.ids.title.textContent,ids.title.textContent);
  assert.deepEqual(reopened.saved(),saved());
});

test('Crosswind · drag backtracks, ignores unrelated fingers and submits once on release',()=>{
  const {point,ids,saved,storage,spell}=start();
  point('pointerdown','S');
  assert.equal(ids.wheel.pointer,7);
  point('pointermove','T');
  point('pointermove','E',9);
  assert.equal(ids.selection.textContent,'ST');
  point('pointermove','S');
  assert.equal(ids.selection.textContent,'S');
  for(const ch of 'TON')point('pointermove',ch);
  assert.equal(ids.selection.textContent,'STON');
  assert.ok(ids.trace.attributes.points.length);
  assert.deepEqual(saved().boards[0].words,[]);
  point('pointerup','E');
  assert.deepEqual(saved().boards[0].words,['STONE']);
  assert.equal(ids.trace.attributes.points,'');
  assert.equal(saved().boards[0].clues.length,1);
  assert.equal(saved().boards[0].hints,0);
  spell('STONE');
  assert.match(ids.selection.textContent,/already/i);
  assert.equal(saved().boards[0].clues.length,1);
  ids.hint.onclick();
  assert.equal(saved().boards[0].hints,1);
  const partial=saved();
  assert.equal(partial.boards[0].clues.length,2);
  const resumed=start(storage);
  assert.deepEqual(resumed.saved(),partial);
  assert.equal(resumed.ids.grid.children.filter(c=>c.className.includes('clue')).length,2);
  assert.equal(resumed.ids.grid.children.filter(c=>c.className.includes('filled')).length,5);
});

test('Crosswind · cancelling a gesture clears the trail, taps wait for the centre button',()=>{
  const {point,ids,saved}=start();
  point('pointerdown','T');
  point('pointermove','O');
  point('pointercancel','O');
  point('pointerup','N');
  assert.equal(ids.enter.disabled,true);
  assert.equal(ids.trace.attributes.points,'');
  ids.shuffle.onclick();
  for(const ch of 'SET'){
    point('pointerdown',ch);
    point('pointerup',ch);
  }
  assert.equal(ids.selection.textContent,'SET');
  assert.deepEqual(saved().boards[0].words,[]);
  ids.enter.onclick();
  assert.deepEqual(saved().boards[0].words,['SET']);
  assert.deepEqual(saved().boards[0].clues,[]);
});

test('Crosswind · all racks accept their target words, including repeats, with replay after the last summit',()=>{
  const {ids,saved,spell,advance}=start();
  for(const [i,board] of levels.entries()){
    assert.equal(saved().index,i);
    for(const word of board.words)spell(word.text);
    advance();
    assert.ok(ids.dialog.open);
    assert.equal(saved().completed.length,i+1);
    ids.next.onclick();
  }
  assert.match(ids.sheet.innerHTML,/Choose a puzzle/);
  ids.sheet.onclick({target:{dataset:{level:'0'}}});
  assert.equal(saved().index,0);
  assert.deepEqual(saved().boards[0].words,[]);
  for(const word of levels[0].words)spell(word.text);
  advance();
  assert.equal(saved().completed.length,levels.length);
  ids.replay.onclick();
  assert.equal(saved().completed.length,levels.length);
  assert.deepEqual(saved().boards[0].words,[]);
});

test('Crosswind · four independent endless games retain clues, letters, positions and v5 progress',()=>{
  let ui=start();
  ui.spell('SET');
  const old=ui.saved();
  delete old.endless;
  ui.storage.set('canopy.wind.v1',JSON.stringify(old));
  ui=start(ui.storage);
  const runs={};
  for(const difficulty of ['mixed','easy','normal','hard']){
    ui.ids.endless.onclick();
    ui.ids.sheet.onclick({target:{dataset:{difficulty}}});
    const board=ui.saved().endless.runs[difficulty].board;
    ui.spell(board.words[0].text);
    ui.ids.shuffle.onclick();
    ui.ids.hint.onclick();
    runs[difficulty]=ui.saved().endless.runs[difficulty];
    assert.equal(runs[difficulty].progress.hints,1);
    assert.deepEqual(runs[difficulty].progress.words,[board.words[0].text]);
    assert.deepEqual(ui.saved().boards,old.boards);
  }
  ui=start(ui.storage);
  assert.deepEqual(ui.saved().endless.runs,runs);
  assert.equal(ui.ids.letters.children.map(l=>l.textContent).join(''),runs.hard.progress.order);
  ui.ids.level.onclick();
  ui.ids.sheet.onclick({target:{dataset:{level:'0'}}});
  assert.equal(ui.saved().endless.active,'');
  assert.deepEqual(ui.saved().boards,old.boards);
  assert.deepEqual(ui.saved().endless.runs,runs);
});

test('Crosswind · advance, replay, skip confirmation and a bounded history',()=>{
  const ui=start();
  const select=dataset=>ui.ids.sheet.onclick({target:{dataset}});
  const run=()=>ui.saved().endless.runs.mixed;
  ui.ids.endless.onclick();
  select({difficulty:'mixed'});
  const first=run().board;
  const solve=()=>{for(const {text} of run().board.words)ui.spell(text);ui.advance();};
  solve();
  assert.equal(run().solved,1);
  ui.ids.replay.onclick();
  solve();
  assert.equal(run().solved,1);
  ui.ids.next.onclick();
  assert.notDeepEqual(run().board,first);
  const second=run();
  ui.ids.endless.onclick();
  select({action:'skip'});
  select({action:'cancel'});
  assert.deepEqual(run(),second);
  ui.ids.endless.onclick();
  select({action:'skip'});
  select({action:'new'});
  assert.equal(run().solved,1);
  assert.equal(run().round,3);
  assert.notDeepEqual(run().board,second.board);
  for(let i=3;i<40;i++){solve();ui.ids.next.onclick();}
  assert.deepEqual(ui.saved().completed,[]);
  assert.equal(run().solved,38);
  assert.equal(run().round,40);
  assert.ok(JSON.stringify(ui.saved()).length<3000);
});
