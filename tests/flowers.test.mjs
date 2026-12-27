import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as flowers from '../dist/flowers-engine.js';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const html=read('flowers.html'),code=read('flowers.js').replace(/^import .*?;$/gm,'');

function open(storage=new Map()){
  let time=0;
  const nodes=Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(([,id])=>[id,{
    attrs:{},hidden:false,focus(){this.focused=true;},
    setAttribute(k,v){this.attrs[k]=v;},
    querySelector(){return {getAttribute:()=>html.split('id="'+id+'"><img src="')[1].split('"')[0]};}
  }]));
  const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
  vm.runInNewContext(code,{document:{getElementById:id=>nodes[id]},performance:{now:()=>time},localStorage,...flowers});
  return {nodes,storage,tap:(id,elapsed=1000)=>{time+=elapsed;nodes[id].onclick({detail:1});}};
}

test('Flower Room accepts every three-stem combination and keeps complete bouquets intact',()=>{
  let bouquets=[[]];
  for(let i=0;i<3;i++){
    bouquets=bouquets.flatMap(list=>flowers.kinds.map(kind=>flowers.add(list,kind)));
    for(const list of bouquets)assert.deepEqual(flowers.restore(JSON.stringify(list)),list);
  }
  assert.equal(new Set(bouquets.map(JSON.stringify)).size,flowers.kinds.length**3);
  const full=Array(flowers.places.length).fill('rose'); assert.equal(flowers.add(full,'sunflower'),full);
  for(const invalid of ['null','{','{"vase":1}','["unknown"]','["poppy",{},0]',JSON.stringify(Array(9).fill('daisy'))])
    assert.deepEqual(flowers.restore(invalid),[]);
});

test('A flower appears immediately, persists at rest and survives a reload',()=>{
  const {storage,nodes,tap}=open();
  assert.equal(nodes.prompt.textContent,'Tap a flower');
  assert.equal(nodes.finished.hidden,true);
  tap('sunflower');tap('daisy');
  assert.match(nodes.heads.innerHTML,/flowers-sunflower.webp/);
  assert.match(nodes.heads.innerHTML,/flowers-daisy.webp/);
  assert.match(nodes.stems.innerHTML,/path d=/);
  const resumed=open(storage);
  assert.equal(resumed.nodes.heads.attrs['aria-label'],'Blue vase with sunflower, daisy');
  resumed.tap('sunflower');resumed.tap('sunflower');resumed.tap('poppy');
  assert.equal(resumed.nodes.finished.hidden,false);
  assert.equal(resumed.nodes.choices.hidden,true);
  assert.ok(resumed.nodes.prompt.focused);
  resumed.tap('again',120);
  assert.equal(resumed.nodes.prompt.textContent,'Your bouquet');
  const complete=open(storage);
  assert.equal(complete.nodes.choices.hidden,true);
  assert.equal(complete.nodes.heads.innerHTML.match(/<img/g).length,5);
  complete.tap('again');
  assert.equal(complete.nodes.heads.innerHTML,'');
  assert.equal(complete.nodes.choices.hidden,false);
  assert.equal(open(storage).nodes.finished.hidden,true);
});

test('The whole picture can be used as a single easy target. No automatic clearing or penalty',()=>{
  const {nodes,tap}=open();
  for(let i=0;i<5;i++)tap('arrange',90);
  assert.match(nodes.feedback.textContent,/bouquet is complete/);
  assert.equal(nodes.arrange.hidden,true);
  const full=nodes.heads.innerHTML;
  tap('arrange',1000000);
  assert.equal(nodes.heads.innerHTML,full);
  tap('again');
  assert.equal(nodes.arrange.hidden,false);
  assert.doesNotMatch(code,/setTimeout|setInterval|AudioContext|new Audio/);
});

test('The activity can still be enjoyed if the device has no available storage',()=>{
  const blocked=()=>{throw Error('Storage disabled')};
  const {nodes,tap}=open({get:blocked,set:blocked});
  for(let i=0;i<5;i++)tap('poppy');
  assert.equal(nodes.finished.hidden,false);
  assert.match(nodes.feedback.textContent,/Changes may be lost/);
});
test('The three trays cover all 15 choices, including greenery. Legacy five-flower saves can be extended one stem at a time',()=>{
 const store=new Map([['canopy.flowers.v1',JSON.stringify(['daisy','poppy','sunflower','poppy','daisy'])]]);
 const {nodes,tap}=open(store);
 assert.equal(nodes.finished.hidden,false);
 for(const id of ['fern','pampas','gypsophila']){
  tap('more');
  for(const [group,items] of Object.entries(flowers.groups)){
   tap(group);
   assert.equal(nodes[group].attrs['aria-pressed'],'true');
   for(const kind of flowers.kinds)assert.equal(nodes[kind].hidden,!items.includes(kind));
  }
  tap(id==='gypsophila'?'blooms':'foliage');tap(id);
  assert.match(nodes.heads.innerHTML,new RegExp('flowers-'+id+'.webp'));
  assert.equal(nodes.finished.hidden,false);
 }
 const restored=open(store);
 assert.equal(restored.nodes.more.hidden,true);
 assert.match(restored.nodes.heads.attrs['aria-label'],/fern, pampas grass, baby’s breath/);
 assert.equal(restored.nodes.heads.innerHTML.match(/<img/g).length,8);
});
test('Every plant in every slot has art and a connected stem',()=>{
 assert.equal(flowers.kinds.length,15);
 for(const kind of flowers.kinds){
  assert.match(html,new RegExp('id="'+kind+'"><img src="./flowers-'+kind+'.webp"'));
  for(const i of flowers.places.keys()){
   assert.doesNotMatch(flowers.sprig(i,kind),/undefined|NaN/);
   const p=flowers.placement(i,kind);
   assert.ok(p.x>p.w/2&&p.x+p.w/2<1000&&p.y>p.w/2);
  }
 }
});
