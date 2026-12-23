import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as engine from '../dist/jade-engine.js';

const {layouts,deal,free,matches,removePair,valid,reshuffle}=engine;
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

function solve({board,path},layout){
  assert.ok(valid(board,layout));
  for(const [a,b] of path){
    board=removePair(board,layout,a,b);
    assert.ok(board,'Each planned move is available');
    assert.ok(valid(board,layout));
  }
  assert.ok(board.every(face=>face===-1));
  assert.deepEqual(matches(board,layout),[]);
}
test('Jade Mahjong · each difficulty has a complete solution with random and constant sources',()=>{
  assert.deepEqual(layouts.map(l=>l.tiles.length),[32,56,80]);
  for(const layout of layouts){
    for(const random of [rng(1),()=>0,()=>.99999])solve(deal(layout,random),layout);
    const random=rng(5);
    for(let i=0;i<100;i++)solve(deal(layout,random),layout);
  }
});
test('Jade Mahjong · all legal easy matches can be removed in any order',()=>{
  const layout=layouts[0],random=rng(934);
  for(let i=0;i<75;i++){
    let {board}=deal(layout,random);
    for(let j=0;j<16;j++){
      const pairs=matches(board,layout);
      assert.ok(pairs.length);
      board=removePair(board,layout,...pairs[Math.floor(random()*pairs.length)]);
    }
    assert.ok(board.every(face=>face===-1));
  }
});
test('Jade Mahjong · open ends, both sides, overhangs, mismatches and invalid boards',()=>{
  const layout=layouts[2],{board}=deal(layout,rng(13));
  assert.equal(free(board,layout,0),true);
  assert.equal(free(board,layout,1),false);
  assert.equal(free(board,layout,3),true);
  const mid=layout.tiles.findIndex(({x,y,z})=>x===2&&y===2&&z===1);
  assert.equal(layout.tiles[mid].above.length,1);
  const isolated=board.map(()=>-1);
  isolated[mid]=1;
  isolated[layout.tiles[mid].above[0]]=1;
  assert.equal(free(isolated,layout,mid),false);
  isolated[layout.tiles[mid].above[0]]=-1;
  assert.equal(free(isolated,layout,mid),true);
  isolated[0]=0;
  assert.equal(removePair(isolated,layout,mid,0),null);
  assert.equal(removePair(board,layout,0,0),null);
  assert.equal(removePair(board,layout,-1,0),null);
  assert.equal(removePair(board,layout,0,1),null);
  assert.ok(!valid(isolated,layout));
  assert.ok(!valid([1],layout));
  assert.ok(!valid(board.map(()=>100),layout));
  assert.ok(!valid(board,undefined));
  assert.ok(!valid(board.map((v,i)=>i===0?null:v),layout));
});
test('Jade Mahjong · reshuffling partial boards and impossible stacks preserves all faces and guarantees a solution',()=>{
  const random=rng(351);
  function check(board,layout){
    const sort=b=>b.filter(v=>v>=0).sort();
    const result=reshuffle(board,layout,random);
    assert.deepEqual(sort(result.board),sort(board));
    solve(result,layout);
  }
  for(const layout of layouts){
    for(let i=0;i<40;i++){
      let {board}=deal(layout,random);
      const n=Math.floor(random()*layout.tiles.length/2);
      for(let j=0;j<n;j++){
        const pairs=matches(board,layout);
        if(!pairs.length)break;
        board=removePair(board,layout,...pairs[Math.floor(random()*pairs.length)]);
      }
      check(board,layout);
    }
    const blocked=layout.tiles.map(()=>-1);
    const bottom=layout.tiles.findIndex(t=>t.above.length===1);
    blocked[bottom]=blocked[layout.tiles[bottom].above[0]]=2;
    assert.deepEqual(matches(blocked,layout),[]);
    check(blocked,layout);
    check(blocked.map(()=>-1),layout);
  }
});

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const source=read('jade.js').replace(/^import .*?;$/gm,'');
const key='canopy.jade.v1';
function open(storage=new Map()){
  class Element {
    style={setProperty(){}};
    children=[];
    classList={toggle:(name,on)=>{this[name]=on}};
    setAttribute(name,value){this[name]=value}
    append(node){this.children.push(node)}
    replaceChildren(){this.children=[]}
    set innerHTML(markup){this.markup=markup;this.replaceChildren()}
    get innerHTML(){return this.markup}
    showModal(){this.open=true}
    close(){this.open=false}
  }
  const nodes=Object.fromEntries([...read('jade.html').matchAll(/id="(.*?)"/g)].map(([,id])=>[id,new Element()]));
  const context=vm.createContext({...engine,document:{createElement:()=>new Element(),getElementById:id=>nodes[id]},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},matchMedia:()=>({matches:true}),
    location:{assign(){}},deal:l=>engine.deal(l,rng(1))});
  vm.runInContext(source,context);
  assert.equal(vm.runInContext('designs.length',context),engine.faceCount);
  return {nodes,storage,saved:()=>JSON.parse(storage.get(key)),tap:i=>nodes.board.children[i].onclick()};
}

test('Jade Mahjong · tap hints to the end, save, reload, undo and change difficulty',()=>{
  let ui=open(new Map([[key,'bad-json']]));
  assert.equal(ui.nodes.board.children.length,32);
  for(let n=0;n<16;n++){
    ui.nodes.hint.onclick();
    const pair=ui.nodes.board.children.flatMap((b,i)=>!b.hidden&&b.hint?[i]:[]);
    assert.equal(pair.length,2);
    pair.forEach(ui.tap);
    if(n===4)ui=open(ui.storage);
    assert.equal(ui.nodes.board.children.filter(b=>b.hidden).length,2*(n+1));
  }
  assert.ok(ui.nodes.modal.open);
  assert.match(ui.nodes.sheet.innerHTML,/Table cleared/);
  ui.nodes.modal.close();
  ui.nodes.undo.onclick();
  const before=ui.saved().board;
  assert.equal(before.filter(v=>v>=0).length,2);
  ui.nodes.new.onclick();
  ui.nodes.sheet.children[2].onclick();
  assert.equal(ui.saved().level,2);
  assert.equal(ui.nodes.board.children.length,80);
  const original=ui.saved().board;
  ui.nodes.shuffle.onclick();
  ui.nodes.undo.onclick();
  assert.deepEqual(ui.saved().board,original);
  assert.ok(ui.nodes.undo.disabled);
});
test('Jade Mahjong · a blocked final pair offers a shuffle on restart',()=>{
  const layout=layouts[0],board=layout.tiles.map(({x,y})=>x===2&&y===1?3:-1);
  const ui=open(new Map([[key,JSON.stringify({level:0,board})]]));
  assert.match(ui.nodes.sheet.innerHTML,/No free pairs/);
  assert.ok(ui.nodes.hint.disabled);
  ui.nodes.sheet.children[0].onclick();
  assert.equal(matches(ui.saved().board,layout).length,1);
  assert.ok(!ui.nodes.hint.disabled);
});
