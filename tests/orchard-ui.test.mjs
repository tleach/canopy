import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as engine from '../dist/orchard-engine.js';
import * as trail from '../dist/orchard-trail.js';
import * as drawings from '../dist/orchard-art.js';
import {fruitArt} from '../dist/orchard-fruit.js';

const read=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const source=read('orchard.js').replace(/^import .*?;$/gm,'');
const markup=read('orchard.html');
const storageKey='canopy.orchard.v1';
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

// Drive the real UI, artwork and engine with fixed random draws. Animations
// resolve through the microtask queue to exercise the asynchronous input lock.
function start(storage=new Map(),reduced=false){
  const nodes={};
  let animations=0;
  class Element {
    children=[];style={};events={};classes=new Set();
    classList={toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)};
    set innerHTML(text){
      this.html=text;
      for(const [,id] of text.matchAll(/ id="([^"]+)"/g))nodes[id]=new Element();
    }
    get innerHTML(){return this.html}
    get firstElementChild(){return this.children[0]}
    setAttribute(name,value){this[name]=String(value)}
    addEventListener(type,fn){this.events[type]=fn}
    append(child){child.parent=this;this.children.push(child)}
    remove(){this.parent.children.splice(this.parent.children.indexOf(this),1)}
    focus(){document.activeElement=this}
    setPointerCapture(id){this.pointer=id}
    getBoundingClientRect(){return {width:323,height:323,left:31,top:209}}
    animate(frames){
      animations++;
      this.frames=frames;this.animating=true;
      return {finished:Promise.resolve(),cancel:()=>{this.animating=false;}};
    }
    showModal(){this.open=true}
    close(){this.open=false}
  }
  const document=new Element();
  document.innerHTML=markup;
  document.getElementById=id=>nodes[id];
  document.createElement=()=>new Element();
  vm.runInNewContext(source,{
    ...engine,...trail,...drawings,fruitArt,document,window:{},matchMedia:()=>({matches:reduced}),
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))},
    setTimeout(){},clearTimeout(){}
  },{filename:'orchard.js'});
  const board=nodes.board,cells=board.children;
  const saved=()=>JSON.parse(storage.get(storageKey));
  const game=()=>{const {games,mode,daily}=saved();return games[daily?'daily':mode];};
  function press(id){
    assert.ok(nodes[id]?.onclick&&!nodes[id].disabled,id);
    return nodes[id].onclick();
  }
  function pointer(type,i,pointerId=7){
    const r=board.getBoundingClientRect();
    board.events[type]({pointerId,button:0,preventDefault(){},
      clientX:r.left+(i%7+.5)*r.width/7,clientY:r.top+(Math.floor(i/7)+.5)*r.height/7});
  }
  function tap(i){pointer('pointerdown',i);pointer('pointerup',i)}
  function swipe(a,b){pointer('pointerdown',a);pointer('pointermove',b);pointer('pointerup',b)}
  function key(i,key){board.events.keydown({target:cells[i],key,preventDefault(){}})}
  return {nodes,board,cells,document,game,saved,storage,press,pointer,tap,swipe,key,animations:()=>animations};
}

test('Orchard Rush · valid swipe locks the board, stores cascades before animation and survives reload',async()=>{
  const ui=start();
  ui.press('restart');ui.press('action0');
  const initial=ui.game(),d=trail.stageFor(initial),pair=engine.hint(initial.board,trail.context(initial,d));
  const outcome=trail.move(initial,d,...pair);
  assert.equal(outcome.waves.length,2);
  assert.equal(ui.cells.length,49);
  assert.equal(ui.nodes.symbols.innerHTML.match(/<symbol id="fruit/g).length,6);
  assert.doesNotMatch(ui.nodes.symbols.innerHTML,/orchUid/);
  ui.press('hint');
  assert.deepEqual(ui.cells.flatMap((c,i)=>c.classes.has('hint')?[i]:[]),pair);
  ui.swipe(...pair);
  assert.equal(ui.board['aria-busy'],'true');
  ui.swipe(...pair); // Ignored while busy.
  const snapshot=ui.game();
  assert.equal(snapshot.turns,1);
  assert.equal(snapshot.left,19);
  assert.equal(snapshot.sun,1);
  assert.equal(snapshot.score,outcome.score);
  assert.deepEqual(snapshot.counts,outcome.counts);
  assert.deepEqual(snapshot.board,outcome.board);
  assert.deepEqual(start(ui.storage).game(),snapshot);
  await settle();
  assert.ok(ui.animations()>10);
  assert.equal(ui.board['aria-busy'],'false');
  assert.equal(ui.nodes.flare.children.length,0);
  assert.deepEqual(ui.cells.map(c=>c.valueId),snapshot.board);
  assert.equal(Number(ui.nodes.moves.textContent),19);
  assert.equal(ui.saved().best.harvest,snapshot.score);
});

test('Orchard Rush · invalid moves and cancelled touches are free, keyboard and taps select neighbours',async()=>{
  const ui=start(new Map(),true),initial=ui.game();
  const i=initial.board.findIndex((_,i)=>i%7!==6&&!engine.play(initial.board,i,i+1,random(1)));
  assert.ok(i>=0);
  ui.tap(i);ui.tap(i+1);
  await settle();
  assert.deepEqual(ui.game(),initial);
  assert.match(ui.nodes.note.textContent,/No move used/);
  const [a,b]=engine.hint(initial.board);
  ui.pointer('pointerdown',a);ui.pointer('pointerup',b,9);ui.pointer('pointercancel',a);
  ui.pointer('pointerup',b);
  assert.deepEqual(ui.game(),initial);
  ui.key(6,'ArrowRight');
  assert.equal(ui.cells[7].tabIndex,-1);
  ui.key(0,'ArrowRight');
  assert.equal(ui.document.activeElement,ui.cells[1]);
  ui.cells[a].onclick({detail:0});
  assert.equal(ui.cells[a]['aria-pressed'],'true');
  ui.key(a,'Escape');
  assert.equal(ui.cells[a]['aria-pressed'],'false');
  ui.tap(a);ui.tap(b);
  await settle();
  assert.equal(ui.game().turns,1);
  assert.equal(ui.animations(),0);
});

test('Orchard Rush · nonmatching taps and swipes reverse both animated fruits without saving',async()=>{
  for(const [x,y] of [[4,0],[1,2],[4,4],[0,0]]){
    const {saved,storage}=start(),data=saved(),board=data.games.harvest.board;
    const a=board.findIndex((kind,i)=>i%7!==6&&kind!==board[i+1]&&!engine.play(board,i,i+1,random(1)));
    assert.ok(a>=0);
    const b=a+1;
    board[a]+=6*x;board[b]+=6*y;
    storage.set(storageKey,JSON.stringify(data));
    const ui=start(storage);
    for(const move of [()=>{ui.tap(a);ui.tap(b);},()=>ui.swipe(b,a)]){
      move();
      assert.equal(ui.board['aria-busy'],'true');
      assert.deepEqual(ui.saved(),data);
      ui.swipe(...engine.hint(board)); // A valid swap must wait until both pieces return.
      await settle();
      for(const i of [a,b]){
        const piece=ui.cells[i].firstElementChild;
        assert.equal(piece.frames[0].transform,'translate(0,0)');
        assert.notEqual(piece.frames[1].transform,piece.frames[0].transform);
        assert.equal(piece.frames.at(-1).transform,piece.frames[0].transform);
        assert.equal(piece.animating,false);
      }
      assert.equal(ui.board['aria-busy'],'false');
      assert.match(ui.nodes.note.textContent,/No match/);
      assert.deepEqual(ui.cells.map(c=>c.valueId),board);
      assert.deepEqual(ui.saved(),data);
    }
  }
});

test('Orchard Rush · legacy boards with only power swaps are repaired for free in both modes',()=>{
  let ui=start();
  ui.press('relaxed');
  const data=ui.saved();
  for(const game of Object.values(data.games)){
    const board=Array.from({length:49},(_,i)=>(i%7+2*Math.floor(i/7))%6);
    board[0]+=24;board[1]+=18;
    assert.equal(engine.hint(board),null);
    Object.assign(game,{board,score:340,level:4,turns:9,left:13,sun:2,counts:[1,2,3,4,5,6]});
  }
  data.games.relaxed.shuffled=true;
  ui.storage.set(storageKey,JSON.stringify(data));
  ui=start(ui.storage);
  const repaired=ui.saved();
  for(const [mode,game] of Object.entries(repaired.games)){
    const previous=data.games[mode],powers=b=>b.map(tile=>Math.floor(tile/6)).sort();
    assert.ok(engine.validBoard(game.board));
    assert.deepEqual(powers(game.board),powers(previous.board));
    assert.notEqual(game.seed,previous.seed);
    assert.deepEqual(game,{...previous,board:game.board,seed:game.seed});
  }
  assert.deepEqual(start(ui.storage).saved(),repaired);
});

test('Orchard Rush · shuffle, sound, restart and both modes are persisted independently',async()=>{
  let ui=start();
  assert.equal(ui.saved().sound,true);
  ui.press('sound');
  assert.equal(ui.saved().sound,false);
  ui=start(ui.storage);ui.press('sound');
  assert.equal(ui.saved().sound,true);
  ui.swipe(...engine.hint(ui.game().board));await settle();
  const harvest=ui.game();
  ui.press('relaxed');
  assert.equal(ui.nodes.movesLabel.textContent,'Moves');
  const initial=ui.game();
  await ui.press('shuffle');
  assert.notDeepEqual(ui.game().board,initial.board);
  assert.equal(ui.game().turns,0);
  assert.ok(ui.nodes.shuffle.disabled);
  for(let i=0;i<5;i++){
    ui.swipe(...engine.hint(ui.game().board));await settle();
    if(ui.nodes.modal.open)break;
  }
  const relaxed=ui.game();
  assert.equal(relaxed.left,initial.left);
  ui=start(ui.storage);
  assert.equal(ui.saved().mode,'relaxed');
  assert.equal(ui.nodes.sound['aria-pressed'],'true');
  assert.ok(ui.nodes.shuffle.disabled);
  assert.deepEqual(ui.game(),relaxed);
  ui.press('harvest');
  assert.deepEqual(ui.game(),harvest);
  assert.ok(!ui.nodes.shuffle.disabled);
  ui.press('restart');ui.press('action1');
  assert.deepEqual(ui.game(),harvest);
  ui.press('restart');ui.press('action0');
  assert.equal(ui.game().turns,0);
  assert.equal(ui.saved().best.harvest,harvest.score);
  assert.deepEqual(ui.saved().games.relaxed,relaxed);
});

test('Orchard Rush · a completed order survives a reload and advances to a fresh level',async()=>{
  let ui=start();
  const data=ui.saved(),g=data.games.harvest;
  const [a,b]=engine.hint(g.board);
  g.board[a]+=24;g.board[b]+=24;
  g.counts=[7,7,0,0,0,0];
  g.left=1;
  ui.storage.set(storageKey,JSON.stringify(data));
  ui=start(ui.storage);
  ui.swipe(a,b);await settle();
  assert.ok(ui.nodes.modal.open);
  assert.match(ui.nodes.sheet.innerHTML,/Harvest complete/);
  assert.ok(ui.game().score>=550);
  ui=start(ui.storage);
  assert.ok(ui.nodes.modal.open);
  ui.press('action0');
  assert.equal(ui.game().level,2);
  assert.equal(ui.game().score,0);
  assert.equal(ui.game().left,20);
  assert.ok(engine.validBoard(ui.game().board));
  assert.ok(ui.saved().best.harvest>=550);
});

test('Orchard Rush · a failed round offers a retry without losing the high score',()=>{
  let ui=start();
  const data=ui.saved();
  data.games.harvest.left=0;
  data.best.harvest=400;
  ui.storage.set(storageKey,JSON.stringify(data));
  ui=start(ui.storage);
  assert.match(ui.nodes.sheet.innerHTML,/Out of moves/);
  ui.press('action0');
  assert.equal(ui.game().level,1);
  assert.equal(ui.game().left,20);
  assert.equal(ui.saved().best.harvest,400);
});

async function playHint(ui){
  const g=ui.game();
  ui.press('hint');
  const pair=ui.cells.flatMap((c,i)=>c.classes.has('hint')?[i]:[]);
  assert.equal(pair.length,2,'level '+g.level);
  ui.swipe(...pair);
  await settle();
  assert.equal(ui.game().turns,g.turns+1);
}

test('Orchard Rush · ten campaign maps can be browsed, earlier levels replay without losing a later round',async()=>{
  let ui=start();
  ui.press('map');
  assert.match(ui.nodes.sheet.innerHTML,/Apple Green/);
  assert.equal(ui.nodes.stop1.onclick,undefined);
  for(let j=1;j<10;j++)ui.press('nextPage');
  assert.match(ui.nodes.sheet.innerHTML,/Golden Ridge/);
  assert.match(ui.nodes.sheet.innerHTML,/Level 100 · Market Day · Locked/);
  ui.press('action1');
  for(let i=0;i<30&&!ui.nodes.modal.open;i++)await playHint(ui);
  assert.match(ui.nodes.sheet.innerHTML,/Harvest complete/);
  const record=ui.saved().records.harvest[1];
  assert.equal(record.stars,trail.rating(ui.game(),trail.design(1)));
  assert.equal(record.score,ui.game().score);
  assert.equal(ui.saved().unlocked.harvest,2);
  ui.press('action0');await playHint(ui);
  const later=ui.game();
  ui.press('map');ui.press('stop0');ui.press('action0');
  assert.equal(ui.game().level,1);
  assert.equal(ui.game().turns,0);
  await playHint(ui);
  ui=start(ui.storage);
  ui.press('map');ui.press('action0');
  assert.deepEqual(ui.game(),later);
  assert.deepEqual(ui.saved().records.harvest[1],record);
  ui.press('objectives');
  assert.match(ui.nodes.sheet.innerHTML,/Make a line of four/);
  ui.press('action0');
  assert.ok(!ui.nodes.modal.open);
});

test('Orchard Rush · same daily challenge and refills across reload, restart and separate offline saves',async()=>{
  let ui=start();
  await playHint(ui);const org=ui.game();
  ui.press('daily');ui.press('action0');
  const first=ui.game();
  assert.equal(first.day,trail.today());
  await playHint(ui);const second=ui.game();
  ui=start(ui.storage);
  assert.deepEqual(ui.game(),second);
  ui.press('restart');ui.press('action0');
  assert.deepEqual(ui.game(),first);
  await playHint(ui);
  assert.deepEqual(ui.game(),second);
  ui.press('harvest');
  assert.deepEqual(ui.game(),org);
  const offline=start();
  offline.press('daily');offline.press('action0');
  await playHint(offline);
  assert.deepEqual(offline.game(),second);
});

test('Orchard Rush · saved v20 round keeps its rules, score, board and mute setting until restart',()=>{
  const board=engine.createBoard(random(4),{legacy:true});
  const legacy={board,score:40,turns:1,left:21,sun:0,counts:[0,1,0,0,3,0],shuffled:false,level:25};
  const ui=start(new Map([[storageKey,JSON.stringify({games:{harvest:legacy},mode:'harvest',sound:false,best:{harvest:4000}})]]));
  for(const [key,value] of Object.entries(legacy))assert.deepEqual(ui.game()[key],value);
  assert.equal(ui.nodes.sound['aria-pressed'],'false');
  assert.equal(ui.saved().unlocked.harvest,25);
  assert.ok(ui.game().legacy);
  ui.press('restart');ui.press('action0');
  assert.equal(ui.nodes.stageLabel.textContent,'Market Day');
  assert.match(ui.nodes.marketGoals.innerHTML,/Play all 10 moves to advance/);
  assert.match(ui.nodes.marketGoals.innerHTML,/Fire 2 powers at once/);
  assert.equal(ui.game().left,10);
  assert.equal(ui.saved().best.harvest,4000);
});

test('Orchard Rush · Market Day always advances, even on a low score',async()=>{
  const g=trail.fresh(5);
  g.left=1;g.turns=9;
  const ui=start(new Map([[storageKey,JSON.stringify({games:{harvest:g}})]]));
  const w=engine.options(g.board,trail.context(g,trail.stageFor(g))).sort((a,b)=>a.score-b.score)[0];
  ui.swipe(w.from,w.to);await settle();
  assert.match(ui.nodes.sheet.innerHTML,/Market Day complete/);
  assert.ok(ui.game().score<trail.design(5).target);
  assert.equal(ui.saved().unlocked.harvest,6);
  ui.press('action0');
  assert.equal(ui.game().level,6);
  assert.match(ui.nodes.goals.innerHTML,/sunlit plots/);
});

test('Orchard Rush · touching vines and gaps does not use moves or persist a different board',async()=>{
  const g=trail.fresh(37),ui=start(new Map([[storageKey,JSON.stringify({games:{harvest:g}})]]));
  const vine=+Object.keys(g.terrain)[0],hole=g.board.indexOf(-1);
  assert.ok(vine>=0&&hole>=0);
  for(const i of [vine,hole]){
    assert.equal(ui.cells[i]['aria-disabled'],'true');
    ui.swipe(i,i%7===0?i+1:i-1);await settle();
    assert.deepEqual(ui.game(),g);
  }
});

test('Orchard Rush · all ten Market Day combinations animate and release the board',async()=>{
  const seen=new Set();
  for(let level=5;level<=50;level+=5){
    const g=trail.fresh(level),ui=start(new Map([[storageKey,JSON.stringify({games:{harvest:g}})]]));
    const pair=g.board.flatMap((c,j)=>c>=6?[j]:[]);
    assert.equal(pair.length,2);
    const result=trail.move(g,trail.stageFor(g),...pair);
    const name=result.waves[0].combo;
    assert.ok(name);
    seen.add(name);
    ui.swipe(...pair);await settle();
    assert.ok(ui.nodes.note.textContent.includes(name));
    assert.equal(ui.nodes.flare.children.length,0);
    assert.ok(ui.animations()>12);
    assert.equal(ui.board['aria-busy'],'false');
    assert.deepEqual(ui.game(),g);
  }
  assert.equal(seen.size,10);
});
