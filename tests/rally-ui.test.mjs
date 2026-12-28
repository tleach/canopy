import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as engine from '../dist/rally-engine.js';
import {fitCamera,createView} from '../dist/rally-view.js';
import * as T from '../dist/three.module.min.js';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const code=read('rally.js').replace(/^import .*?;$/gm,'');
const key='canopy.rally.v1';

function open(store=new Map(),width=390,height=844){
 const ids={},tasks=new Map(),sounds=[];
 let frame=0,time=0;
 class Node{
  style={};dataset={};classList={toggle(){}};events={};firstElementChild={style:{}};
  addEventListener(name,fn){this.events[name]=fn;}
  setAttribute(name,value){this[name]=String(value);}
  set innerHTML(s){for(const [,id] of s.matchAll(/ id="(.*?)"/g))ids[id]=new Node();}
  showModal(){this.open=true;}
  close(){this.open=false;this.events.close?.();}
  setPointerCapture(){}
  getBoundingClientRect(){return {top:height-150,bottom:103};}
 }
 const document=Object.assign(new Node(),{getElementById:id=>ids[id]});
 document.innerHTML=read('rally.html');
 Object.assign(ids.court,{clientWidth:width,clientHeight:height});
 const view={draw(g,stroke){this.game=g;this.stroke=stroke;},resize(){}};
 const realm=vm.createContext({...engine,document,window:new Node(),createView:()=>view,matchMedia:()=>({matches:false}),
  canopySound:{play:e=>sounds.push(e)},ResizeObserver:class{observe(){}},
  requestAnimationFrame:fn=>{tasks.set(++frame,fn);return frame;},
  localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
 });
 vm.runInContext('Math.random=()=>.56;'+code,realm,{filename:'rally.js'});
 const tick=(n=1)=>{for(let i=0;i<n;i++){time+=16;for(const [k,f] of [...tasks]){tasks.delete(k);f(time);}}};
 function wait(fn){for(let k=0;k<350;k++){if(fn())return;tick();}assert.fail('Timed out waiting for '+fn);}
 function pointer(type,x,y,pointerId=1){ids.scene.events['pointer'+type]({pointerId,clientX:x,clientY:y,button:0,preventDefault(){}});}
 function swipe(dx=0,dy=-80){pointer('down',width/2,height*.73);pointer('up',width/2+dx,height*.73+dy);}
 const click=id=>ids[id].onclick();
 return {click,pointer,swipe,tick,wait,view,ids,sounds,store,document};
}
test('Rally · serve, pull and curve, preview and re-aim on a small phone and landscape screen',()=>{
 for(const [w,h] of [[320,568],[390,844],[844,390]]){
  const ui=open(new Map(),w,h);
  const {view,pointer,ids,swipe,wait}=ui;
  swipe(0,-4);assert.equal(view.game.phase,'ready');
  pointer('down',160,200);pointer('move',110,300);
  assert.ok(view.stroke.power>.85&&view.stroke.spin<-.5);
  assert.equal(ids.meters.hidden,false);
  assert.equal(ids.trace.style.display,'block');
  pointer('up',198,178);
  assert.ok(view.game.stroke.aim>.68&&view.game.stroke.spin<-.5);
  assert.equal(ids.trace.style.display,'none');
  wait(()=>engine.receiving(view.game));
  swipe(-49);assert.ok(view.game.pending.aim<0);
  swipe(40);assert.ok(view.game.pending.aim>0);
  wait(()=>view.game.rally===3);
  assert.ok(view.game.plan.stroke.aim>0);
  assert.deepEqual(ui.sounds.filter(s=>s!=='tick'),['bat','bounce','bounce','rival','bounce','bat']);
 }
});
test('Rally · a swipe still in progress at impact returns the ball, multi-touch and cancellation are safe',()=>{
 const {pointer,view,swipe,wait}=open();
 pointer('down',170,520);pointer('move',168,418);pointer('up',133,441,2);
 assert.equal(view.game.phase,'ready');pointer('cancel',168,418);
 assert.equal(view.stroke,null);swipe();
 wait(()=>engine.receiving(view.game)&&engine.remaining(view.game)<.15);
 pointer('down',144,480);pointer('move',202,377);
 wait(()=>view.game.rally===3);pointer('up',202,377);
 assert.ok(view.game.plan.stroke.aim>.5);
});
test('Rally · hide pauses the rally, two losses change serve, and saved scores restart at serve',()=>{
 const {view,ids,swipe,tick,click,wait,document,store}=open();
 swipe();wait(()=>engine.receiving(view.game));
 const before=view.game.ball;
 document.hidden=true;document.events.visibilitychange();tick(100);
 assert.ok(ids.modal.open);assert.deepEqual(view.game.ball,before);
 document.hidden=false;document.events.visibilitychange();click('resume');
 wait(()=>view.game.phase==='ready');
 assert.deepEqual(view.game.score,[0,1]);
 swipe();wait(()=>view.game.phase==='ready');
 assert.equal(ids.play.hidden,false);
 const saved=open(store);
 assert.deepEqual([...saved.view.game.score],[0,2]);saved.click('play');
 assert.equal(saved.view.game.phase,'toss');
 saved.wait(()=>engine.receiving(saved.view.game));saved.swipe();
 saved.wait(()=>saved.view.game.rally===2);
 assert.equal(saved.view.game.plan.side,0);
});
test('Rally · speed selection, help, cancelled and confirmed new matches',()=>{
 const {view,ids,swipe,click,wait,store}=open();
 click('pace');click('speed1');click('how');click('resume');
 assert.equal(view.game.mode,1);assert.equal(open(store).view.game.mode,1);
 swipe();wait(()=>view.game.phase==='point');
 click('pause');click('reset');click('resume');
 assert.equal(view.game.score[1],1);
 click('pause');click('reset');click('confirm');
 assert.equal(view.game.score[1],0);assert.equal(view.game.mode,1);
 assert.equal(view.game.record,2);
});
test('Rally · the court, player contact and ears fit above the shot controls',()=>{
 for(const [w,h,t,b] of [[320,568,104,155],[390,844,165,235],[844,390,60,21],[1366,768,85,45],[1024,1366,130,260]]){
  const c=fitCamera(new T.PerspectiveCamera(),w,h,t,b);
  const p=(x,y,z)=>new T.Vector3(x,y,z).project(c);
  const head=p(.29,.84,-1.72),front=p(engine.HALF,0,engine.END);
  assert.ok(front.x<.95&&(1-front.y)*h/2<h-b);
  assert.ok((1-head.y)*h/2>t);
  assert.ok(p(.68,.31,engine.CONTACT).x<.95);
  assert.ok(p(0,engine.NET,0).y>front.y);
 }
});
test('Rally · a refused GPU context still renders perspective shots in Canvas',()=>{
 const calls=[];
 const ctx=new Proxy({},{get:(o,k)=>o[k]??((...args)=>calls.push([k,...args]))});
 const v=createView({getContext:type=>type==='2d'?ctx:null});
 assert.equal(v.gpu,false);
 v.resize(390,844,150,230,3);
 const g=engine.newMatch();
 const input={aim:-.6,spin:.8,power:.85};
 v.draw(g,input,0,false);
 engine.serve(g,input);engine.advance(g,1.84,()=>.2);
 v.draw(g,null,1.84,false);
 assert.ok(calls.filter(c=>c[0]==='ellipse').length>40);
 for(const [, ...args] of calls)assert.ok(args.every(x=>typeof x!=='number'||Number.isFinite(x)));
});

test('Rally · release cue, held swing and early double swiping on Fast',()=>{
 const {view,click,ids,swipe,wait,pointer,sounds}=open();
 click('pace');click('speed2');click('resume');
 swipe();wait(()=>engine.receiving(view.game));
 assert.ok(parseFloat(ids.zone.style.left)>parseFloat(ids.cursor.style.left));
 assert.equal(ids.call.textContent,'Get ready');
 swipe();assert.equal(ids.call.textContent,'Too early');
 const pending=view.game.pending;
 wait(()=>!engine.timing(view.game).early);swipe(50);
 assert.equal(view.game.pending,pending);
 wait(()=>view.game.phase==='point');
 assert.match(ids.tip.textContent,/Too early/);
 wait(()=>view.game.phase==='ready');
 swipe();wait(()=>engine.receiving(view.game));
 pointer('down',180,410);pointer('move',220,320);
 assert.equal(ids.call.textContent,'Wait for green');
 const count=sounds.length;
 wait(()=>ids.call.textContent==='Release to hit');
 assert.ok(sounds.slice(count).includes('tick'));
 assert.ok(parseFloat(ids.cursor.style.left)>=parseFloat(ids.zone.style.left));
 pointer('up',220,320);assert.equal(ids.call.textContent,'On time!');
 wait(()=>view.game.rally===3);
 assert.equal(view.game.plan.fail,null);
});
test('Rally · mobile net, long and wide calls and switching difficulty with an ongoing score',()=>{
 const {click,ids,swipe,wait,view,store}=open();
 click('pace');click('speed3');click('resume');
 for(const [x,y,reason] of [[0,-32,'net'],[0,105,'long'],[100,-80,'out']]){
  if(engine.server(view.game.score)){
   for(let k=0;k<2;k++){click('play');wait(()=>view.game.phase==='ready');}
  }
  swipe(x,y);
  wait(()=>view.game.phase==='point');assert.equal(view.game.reason,reason);wait(()=>view.game.phase==='ready');
 }
 click('pace');click('speed4');
 assert.equal(view.game.mode,3);
 click('resume');assert.equal(view.game.score[1],5);
 click('pace');click('speed4');click('confirm');
 assert.equal(view.game.mode,4);assert.deepEqual(view.game.score,[0,0]);
 assert.equal(open(store).view.game.mode,4);
});
test('Rally · rematch or move up from a saved win, keeping the best rally and per-level wins',()=>{
 const g=engine.newMatch(2,23,[0,2,1,0,0]);g.score=[8,6];g.best=9;
 const saved=new Map([[key,JSON.stringify(engine.checkpoint(g))]]);
 const {ids,click,view}=open(saved,320,568);
 assert.equal(ids.promote.hidden,false);assert.equal(ids.promote.textContent,'Try Pro');
 click('promote');assert.equal(view.game.mode,3);assert.equal(view.game.record,23);
 assert.equal(view.game.wins[2],1);assert.equal(ids.promote.hidden,true);
 assert.deepEqual(view.game.score,[0,0]);assert.equal(open(saved).view.game.mode,3);
});
