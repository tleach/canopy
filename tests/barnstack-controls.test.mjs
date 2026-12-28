import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as engine from '../dist/barnstack-engine.js';
import {drawPiece} from '../dist/barnstack-art.js';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const program=read('barnstack.js').replace(/^import .*?;$/gm,'');
const key='canopy.barnstack.v1';

// The real input handlers, draw loop, engine and serialisation run on a
// simulated clock. Only the DOM, rasterisation and speakers are stand-ins.
function open(game=engine.create(27),muted=false,store=new Map([[key,JSON.stringify({game,muted})],['canopy.spider.v1','keep']])){
 const sounds=[], frames=new Map();
 let serial=0,now=100;
 const noop=()=>{};
 const gradient=()=>({addColorStop:noop});
 const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{
  get:(obj,k)=>obj[k]??noop
 });
 function node(){
  return {
   addEventListener(event,fn){this[event]=fn;},setAttribute(name,value){this[name]=value;},
   getContext:()=>ctx,getBoundingClientRect:()=>({left:42,top:50,width:258,height:348}),
   setPointerCapture:noop,focus:noop,append:noop,classList:{toggle:noop},style:{setProperty:noop},
   showModal(){this.open=true;},close(){this.open=false;}
  };
 }
 const ids=Object.fromEntries([...read('barnstack.html').matchAll(/ id="([^"]+)"/g)].map(([,id])=>[id,node()]));
 const document={...node(),getElementById:id=>ids[id],createElement:node,hidden:false};
 const window=node();
 vm.runInNewContext(program,{
  ...engine,drawPiece,document,window,matchMedia:()=>({matches:false}),
  localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
  canopySound:{enabled:()=>true,onChange:noop,play:event=>sounds.push(event)},
  requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial;},
  cancelAnimationFrame:id=>frames.delete(id),setTimeout:noop,clearTimeout:noop
 });
 function run(count=1){
  for(let i=0;i<count;i++){
   const pending=[...frames.values()];frames.clear();
   now+=1000/60;
   for(const fn of pending)fn(now);
  }
 }
 const pointer=(type,x=160,y=100,pointerId=1)=>ids.board['pointer'+type]({
  pointerId,pointerType:'touch',button:0,clientX:42+(x+12)*.75,clientY:50+(y+84)*.75
 });
 const press=(key,extra={})=>window.keydown({key,target:ids.board,preventDefault:noop,...extra});
 const saved=()=>JSON.parse(store.get(key));
 run();
 return {ids,window,document,run,pointer,press,saved,store,sounds};
}

test('Barnstack · the previous round, farmer count, power charges and sound survive the rename once',()=>{
 const round=engine.create(81);
 Object.assign(round,{farmers:2,sweep:.43,star:.21,score:1105,best:1349});
 engine.drop(round,77);
 engine.step(round,.1);
 const {farmers:santas,sweep:frost,...rest}=round;
 const old=JSON.stringify({game:{...rest,santas,frost},muted:true});
 const store=new Map([['canopy.snowdrop.v1',old]]);
 const {ids,saved,run}=open(null,false,store);
 assert.deepEqual(saved(),{game:round,muted:true});
 assert.equal(ids.farmers.textContent,'2');
 assert.equal(ids.sweep['aria-label'],'Sweep, 43% charged');
 assert.equal(ids.sound['aria-pressed'],'false');
 assert.equal(ids.order['aria-label'],'Merge order, Chick, Mouse, Bunny, Duck, Piglet, Hen, Cat, Pup, Sheep, Cow, Farmer');
 run(180);
 ids.help.onclick();
 const now=saved();
 assert.notDeepEqual(round,now.game);
 assert.deepEqual(open(null,false,store).saved(),now);
 assert.equal(store.get('canopy.snowdrop.v1'),old);
});

test('Barnstack · a farmer pops once, keeps the score and is removed from the save immediately',()=>{
 const s=engine.create(4);
 s.sleeping=false;
 s.bodies=s.bodies.slice(0,2).map((b,i)=>({...b,tier:9,x:95+130*i,y:303}));
 const {ids,saved,run,sounds}=open(s);
 run(100);
 assert.equal(saved().game.bodies.length,1);
 assert.equal(engine.NAMES[saved().game.bodies[0].tier],'Farmer');
 assert.equal(ids.farmers.textContent,'1');
 assert.equal(ids.score.textContent,'66');
 assert.ok(sounds.includes('win'));
 ids.help.onclick();
 const paused=saved();
 assert.ok(paused.game.bodies[0].popIn>0 && paused.game.bodies[0].popIn<1);
 run(300);
 assert.deepEqual(saved(),paused);
 ids.resume.onclick();
 run(55);
 assert.deepEqual(saved().game.bodies,[]);
 assert.equal(ids.farmers.textContent,'1');
 assert.equal(ids.score.textContent,'66');
 run(180);
 assert.equal(sounds.filter(e=>e==='pop').length,1);
 const resumed=open(paused.game,true);
 resumed.run(56);
 assert.deepEqual(resumed.saved().game.bodies,[]);
 assert.deepEqual(resumed.sounds,[]);
});

test('Barnstack · drag, secondary touches, cancellation and rotation only drop on a valid release',()=>{
 const {window,run,pointer,saved,sounds,ids}=open();
 assert.equal(sounds.length,0);
 pointer('down',80);pointer('move',125);pointer('cancel');pointer('up');
 pointer('down',210);window.resize();pointer('up');
 assert.equal(saved().game.turns,0);
 const start=saved().game, mate=start.bodies.find(b=>b.tier===start.current);
 pointer('down',190);pointer('down',100,100,2);pointer('up',100,100,2);
 assert.equal(sounds.length,0);
 pointer('move',mate.x);pointer('up',mate.x);
 const dropped=saved().game;
 assert.equal(dropped.bodies.at(-1).x,mate.x);
 assert.equal(dropped.current,start.next);
 assert.equal(dropped.turns,1);
 assert.deepEqual(sounds,['drop']);
 run(150);
 assert.ok(sounds.includes('merge'));
 assert.ok(saved().game.score>0);
 assert.equal(Number(ids.score.textContent),saved().game.score);
});

test('Barnstack · keyboard aim, release, pause, restore in flight and restart confirmation',()=>{
 const {ids,press,saved,run,window,document}=open();
 press('ArrowRight');press(' ');press(' ',{repeat:true});
 const state=saved().game;
 assert.equal(state.turns,1);
 assert.ok(state.bodies.at(-1).x>engine.WIDTH/2);
 run(12);
 press('Escape');
 assert.ok(ids.panel.open);
 const paused=saved().game;
 run(240);press('Enter');
 assert.deepEqual(saved().game,paused);
 ids.resume.onclick();
 run(8);
 document.hidden=true;document.visibilitychange();
 const hidden=saved().game;
 assert.ok(hidden.bodies.at(-1).y>paused.bodies.at(-1).y);
 run(90);window.pagehide();
 assert.deepEqual(saved().game,hidden);
 const resumed=open(hidden);
 assert.deepEqual(resumed.saved().game,hidden);
 resumed.run(150);
 resumed.ids.help.onclick();
 const settled=resumed.saved().game;
 assert.equal(settled.turns,1);
 assert.ok(settled.bodies.every(b=>b.landed));
 resumed.ids.reset.onclick();resumed.ids.resume.onclick();
 assert.deepEqual(resumed.saved().game,settled);
 resumed.ids.help.onclick();resumed.ids.reset.onclick();resumed.ids.reset.onclick();
 assert.equal(resumed.saved().game.turns,0);
 assert.equal(resumed.saved().game.best,settled.best);
 assert.equal(resumed.store.get('canopy.spider.v1'),'keep');
});

test('Barnstack · local mute, power selection and touching an upgrade target preserve the queued piece',()=>{
 const s=engine.create(82);s.star=s.sweep=1;
 const {ids,saved,pointer,press,sounds}=open(s);
 ids.sound.onclick();
 assert.equal(saved().muted,true);
 ids.star.onclick();press('Escape');
 assert.equal(ids.star['aria-pressed'],'false');
 ids.star.onclick();
 const piglet=s.bodies.find(b=>b.tier===4);
 pointer('down',piglet.x,piglet.y);pointer('up',piglet.x,piglet.y);
 assert.equal(saved().game.bodies.find(b=>b.id===piglet.id).tier,5);
 assert.equal(saved().game.star,0);
 ids.sweep.onclick();
 const after=saved().game;
 assert.equal(after.turns,0);
 assert.equal(after.current,s.current);
 assert.equal(after.next,s.next);
 assert.ok(after.bodies.every(b=>b.tier>=2));
 assert.equal(after.sweep,0);
 assert.deepEqual(sounds,[]);
 assert.equal(open(after,true).ids.sound['aria-pressed'],'false');
});

test('Barnstack · a full pile warns, stops input and offers a fresh round even after reopening',()=>{
 const s=engine.create(27);
 s.score=85;s.best=300;s.sleeping=false;
 let y=engine.HEIGHT;
 s.bodies=[7,8,9,0,1].map((tier,i)=>{
  const r=engine.RADII[tier];
  y-=2*r;
  return {...s.bodies[i],tier,x:160,y:y+r};
 });
 const {ids,run,saved,pointer,sounds}=open(s);
 run(60);
 assert.match(ids.tip.textContent,/rim/i);
 run(90);
 assert.ok(ids.panel.open);
 assert.ok(saved().game.over);
 assert.equal(sounds.filter(event=>event==='error').length,1);
 pointer('down');pointer('up');
 assert.equal(saved().game.turns,0);
 const reopened=open(saved().game);
 assert.ok(reopened.ids.panel.open);
 reopened.ids.resume.onclick();
 const fresh=reopened.saved().game;
 assert.equal(fresh.over,false);
 assert.equal(fresh.best,300);
 assert.equal(fresh.score,0);
 assert.equal(reopened.ids.panel.open,false);
});
