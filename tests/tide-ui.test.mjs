import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as engine from '../dist/tide-engine.js';
import * as generator from '../dist/tide-generator.js';
import * as endless from '../dist/endless.js';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const source=read('tide.js').replace(/^import .*?;$/gm,'');
const markup=read('tide.html');
const key='canopy.tide.v1';

// The game runs its own input handlers and serialises to a fresh copy of the
// same local store on every reload. No network globals are provided.
function start(storage=new Map([[key,JSON.stringify({current:0,levels:{},endless:{seed:12749}})]])){
  const nodes={}, timers=new Map();
  let time=0;
  class Element {
    children=[]; events={}; style={setProperty(){}}; dataset={};
    addEventListener(type,fn){this.events[type]=fn}
    setAttribute(name,value){this[name]=String(value)}
    removeAttribute(name){delete this[name]}
    replaceChildren(){this.children=[];this.innerHTML=''}
    append(child){this.children.push(child)}
    insertAdjacentHTML(_,html){this.innerHTML=html}
    querySelector(selector){
      if(selector==='[aria-current]')return this;
      return nodes[selector];
    }
    scrollIntoView(){}
    setPointerCapture(){}
    getBoundingClientRect(){return {width:325,height:325,left:24,top:150}}
    showModal(){this.open=true}
    close(){this.open=false}
  }
  for(const [,id] of markup.matchAll(/ id="([^"]+)"/g))nodes['#'+id]=new Element();
  for(const id of ['dialog','#choose span'])nodes[id]=new Element();
  const document=new Element();
  document.createElement=()=>new Element();
  vm.runInNewContext(source,{
    ...engine,...endless,...generator,document,
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))},
    setTimeout(fn){timers.set(++time,fn);return time},
    clearTimeout(id){timers.delete(id)}
  },{filename:'tide.js'});
  const saved=()=>JSON.parse(storage.get(key));
  const run=()=>{const {runs,active}=saved().endless;return runs[active]};
  function press(id){
    const button=nodes['#'+id];
    assert.ok(button&&!button.hidden&&!button.disabled,'Button available: '+id);
    button.onclick();
  }
  function select(kind,value){
    assert.ok(nodes.dialog.open);
    const panel=nodes['#panel'];
    assert.ok(panel.innerHTML.includes('data-'+kind+'="'+value+'"'),'Menu option '+kind+' '+value);
    const target={dataset:{[kind]:String(value)},closest(){return this}};
    panel.events.click({target});
  }
  function choose(mode){
    press('endless');
    select('difficulty',mode);
  }
  function tap(path){
    for(const cell of path)nodes['#touch'].children[cell].events.click({detail:0});
  }
  function drag(path,pointerType='mouse'){
    const board=nodes['#board'], n=Math.sqrt(nodes['#touch'].children.length);
    const rect=board.getBoundingClientRect();
    for(const [i,cell] of path.entries()){
      const type=i===0?'pointerdown':i===path.length-1?'pointerup':'pointermove';
      board.events[type]({clientX:rect.left+(cell%n+.5)*rect.width/n,
        clientY:rect.top+(Math.floor(cell/n)+.5)*rect.height/n,
        button:0,isPrimary:true,pointerType,pointerId:1,preventDefault(){}});
      if(pointerType==='touch'&&n>=10&&i===0)assert.equal(nodes['#lens'].hidden,undefined);
    }
    assert.equal(nodes['#lens'].hidden,'');
  }
  function solve(game){
    for(const path of game.routes)tap(path);
    assert.equal(nodes['#continue'].hidden,false);
    assert.equal(nodes['#hint'].disabled,true);
    for(const [id,fn] of [...timers])if(timers.delete(id))fn();
    assert.ok(nodes.dialog.open);
  }
  return {nodes,storage,saved,run,press,select,choose,tap,drag,solve};
}

test('Tideways · v5 save, pointer trails, undo history and hints survive reloads',()=>{
  const game=engine.puzzle(8);
  const old={current:8,levels:{0:{done:true},8:{paths:engine.blank(game),history:[],done:false}}};
  old.levels[8].paths[0]=game.routes[0];
  const ui=start(new Map([[key,JSON.stringify(old)]]));
  assert.deepEqual(ui.saved().levels,old.levels);
  ui.drag(game.routes[1]);
  assert.deepEqual(ui.saved().levels[8].paths[1],game.routes[1]);
  const restarted=start(ui.storage);
  restarted.press('undo');
  assert.deepEqual(restarted.saved().levels,old.levels);
  restarted.press('hint');
  assert.match(restarted.nodes['#echo'].innerHTML,/polyline/);
  restarted.press('reset');
  assert.deepEqual(restarted.saved().levels[8].paths,engine.blank(game));
});

test('Tideways · unfinished levels and each endless difficulty resume independently',()=>{
  let ui=start();
  ui.tap(engine.puzzle(0).routes[0]);
  const campaign=ui.saved().levels;
  const snapshots={};
  for(const difficulty of Object.keys(generator.tideModes)){
    ui.choose(difficulty);
    assert.equal(ui.saved().endless.active,difficulty);
    const {board,round}=ui.run();
    assert.equal(round,1);
    if(difficulty!=='mixed')assert.notDeepEqual(board,snapshots.mixed.board);
    assert.equal(ui.nodes['#touch'].children.length,board.size**2);
    ui.drag(board.routes[0],'touch');
    assert.deepEqual(ui.run().progress.paths[0],board.routes[0]);
    snapshots[difficulty]=ui.run();
  }
  ui=start(ui.storage);
  assert.equal(ui.saved().endless.active,'grid12');
  for(const mode of Object.keys(generator.tideModes)){
    ui.choose(mode);
    assert.deepEqual(ui.run(),snapshots[mode]);
    ui.press('undo');
    assert.deepEqual(ui.run().progress.paths,engine.blank(snapshots[mode].board));
    ui.press('hint');
    assert.match(ui.nodes['#echo'].innerHTML,/polyline/);
  }
  ui.press('choose');
  ui.select('level',0);
  assert.ok(!ui.saved().endless.active);
  assert.deepEqual(ui.saved().levels,campaign);
  assert.equal(ui.nodes['#touch'].children.length,16);
});

test('Tideways · a replay never awards the same puzzle twice, even across a reload',()=>{
  const ui=start();
  ui.choose('normal');
  const first=ui.run().board;
  ui.solve(first);
  assert.equal(ui.run().solved,1);
  ui.select('action','again');
  assert.deepEqual(ui.run().board,first);
  assert.deepEqual(ui.run().progress.paths,engine.blank(first));
  const reopened=start(ui.storage);
  reopened.solve(first);
  assert.equal(reopened.run().solved,1);
  reopened.press('close');
  reopened.press('continue');
  assert.equal(reopened.run().round,2);
  assert.notDeepEqual(reopened.run().board,first);
});

test('Tideways · endless play continues past the campaign and keeps only the current board',()=>{
  const ui=start();
  ui.press('choose');
  ui.select('size',12);
  ui.select('level',engine.levelCount-1);
  ui.solve(engine.puzzle(engine.levelCount-1));
  const campaign=ui.saved().levels;
  ui.select('action','next');
  ui.select('difficulty','mixed');
  for(let i=1;i<=5;i++){
    const {round,board,progress}=ui.run();
    assert.equal(round,i);
    assert.deepEqual(progress.paths,engine.blank(board));
    assert.deepEqual(progress.history,[]);
    ui.solve(board);
    assert.equal(ui.run().solved,i);
    ui.select('action','next');
    assert.notDeepEqual(ui.run().board,board);
  }
  assert.equal(ui.run().round,6);
  assert.deepEqual(ui.saved().levels,campaign);
  assert.equal(ui.saved().current,engine.levelCount-1);
  assert.deepEqual(Object.keys(ui.saved().endless.runs),['mixed']);
});

test('Tideways · skipping needs confirmation, does not count as a win and keeps other saves',()=>{
  const ui=start();
  ui.choose('easy');
  ui.tap(ui.run().board.routes[0]);
  const easy=ui.run();
  ui.choose('hard');
  ui.tap(ui.run().board.routes[0]);
  const hard=ui.run();
  ui.press('endless');
  ui.select('action','skip');
  ui.select('action','cancel');
  assert.deepEqual(ui.run(),hard);
  ui.press('endless');
  ui.select('action','skip');
  ui.select('action','new');
  assert.deepEqual(ui.saved().endless.runs.easy,easy);
  assert.notDeepEqual(ui.run().board,hard.board);
  assert.equal(ui.run().round,2);
  assert.equal(ui.run().solved,0);
  assert.equal(ui.run().done,false);
  assert.deepEqual(ui.run().progress.paths,engine.blank(ui.run().board));
});

test('Tideways · a corrupt endless board does not block recovery of the original campaign',()=>{
  const ui=start();
  ui.tap(engine.puzzle(0).routes[0]);
  const campaign=ui.saved().levels;
  ui.choose('easy');
  ui.choose('mixed');
  const save=ui.saved();
  save.endless.runs.mixed.board.routes=null;
  ui.storage.set(key,JSON.stringify(save));
  const recovered=start(ui.storage);
  assert.ok(!recovered.saved().endless.active);
  assert.deepEqual(recovered.saved().levels,campaign);
  recovered.choose('easy');
  assert.deepEqual(recovered.run().board,save.endless.runs.easy.board);
});

test('Tideways · an existing 7×7 win advances straight to the first generated reef',()=>{
  const cleared=engine.puzzle(31);
  const old={current:31,levels:{31:{done:true,paths:cleared.routes,history:[]}}};
  const ui=start(new Map([[key,JSON.stringify(old)]]));
  assert.equal(ui.nodes['#continue'].textContent,'Next level');
  ui.press('continue');
  assert.equal(ui.saved().current,32);
  assert.equal(ui.nodes['#touch'].children.length,64);
  assert.deepEqual(ui.saved().levels[31],old.levels[31]);
  const path=engine.puzzle(32).routes[0];
  ui.drag(path,'touch');
  const reloaded=start(ui.storage);
  assert.deepEqual(reloaded.saved().levels[32].paths[0],path);
  reloaded.press('undo');
  assert.deepEqual(reloaded.saved().levels[32].paths,engine.blank(engine.puzzle(32)));
});

test('Tideways · grid selector exposes each reef and large boards support fast touch swipes',()=>{
  const ui=start();
  for (const r of engine.reefs) {
    ui.press('choose');
    ui.select('size',r.size);
    assert.equal(ui.nodes['#panel'].innerHTML.match(/data-level=/g).length,r.count);
    ui.select('level',r.start);
    assert.equal(ui.nodes['#touch'].children.length,r.size**2);
    assert.doesNotMatch(ui.nodes['#life'].innerHTML,/undefined/);
    assert.equal(ui.nodes['#lagoon'].viewBox,'0 0 '+(100*r.size)+' '+(100*r.size));
  }
  const game=engine.puzzle(ui.saved().current);
  for(const path of game.routes){
    const corners=path.filter((cell,i)=>!i||i===path.length-1||2*cell!==path[i-1]+path[i+1]);
    ui.drag(corners,'touch');
  }
  assert.ok(ui.saved().levels[ui.saved().current].done);
  assert.equal(ui.nodes['#filled'].textContent,'100% filled');
  assert.equal(ui.nodes['#continue'].hidden,false);
});

test('Tideways · the active old Mixed puzzle stays intact across the size expansion',()=>{
  const board=generator.generateTide(81,8,'normal');
  const paths=engine.blank(board);
  paths[0]=board.routes[0].slice(0,2);
  const mixed={round:8,solved:6,board,done:false,progress:{paths,history:[],done:false,finished:false}};
  const old={current:4,levels:{},endless:{seed:81,active:'mixed',runs:{mixed}}};
  const ui=start(new Map([[key,JSON.stringify(old)]]));
  assert.deepEqual(ui.run(),mixed);
  ui.choose('grid12');
  assert.equal(ui.nodes['#touch'].children.length,144);
  ui.choose('mixed');
  assert.deepEqual(ui.run(),mixed);
});
