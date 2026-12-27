import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as engine from '../dist/kickabout-engine.js';
import * as render from '../dist/kickabout-view.js';
const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const code=read('kickabout.js').replace(/^import .*?;$/gm,'');
const key='canopy.kickabout.v1';
function open(w=390,h=844,store=new Map()){
 const ids={},events=[],frames=new Map(),wide=w/h>=1.14;
 let time=0,count=0;
 class Node {
  events={};dataset={};style={};open=false;rect={};
  addEventListener(name,fn){this.events[name]=fn;}
  setPointerCapture(id){this.captured=id;}
  getBoundingClientRect(){return this.rect;}
  setAttribute(name,val){this[name]=val;}
  showModal(){this.open=true;}
  close(){this.open=false;this.events.close();}
  focus(){}
 }
 for(const [,id] of read('kickabout.html').matchAll(/ id="(.*?)"/g))ids[id]=new Node();
 const document=Object.assign(new Node(),{getElementById:id=>ids[id]});
 const window=new Node();
 ids.pitch.clientWidth=w;ids.pitch.clientHeight=h;
 ids.header.rect.bottom=wide?56:110;
 ids.controls.rect.top=h-130;
 ids.stick.rect={width:92,height:92,left:16,top:h-112,right:108,bottom:h-20};
 ids.kick.rect={left:w-108};
 const view={resize(v){this.map=v;},draw(g,a){this.g=g;this.aim=a;},reset(){},effect(){}};
 const scope=vm.createContext({...engine,...render,createView:()=>view,badges(){},document,window,
  matchMedia:()=>({matches:false}),ResizeObserver:class{observe(){}},
  localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
  canopySound:{play:name=>events.push(name)},
  requestAnimationFrame(fn){frames.set(++count,fn);return count;}
 });
 vm.runInContext('Math.random=()=>.38;'+code,scope);
 const tick=(n=1)=>{for(let i=0;i<n;i++){time+=1000/60;for(const [id,fn] of [...frames]){frames.delete(id);fn(time);}}};
 const point=(el,kind,x,y,id=1)=>ids[el].events['pointer'+kind]({
  button:0,currentTarget:ids[el],pointerId:id,clientX:x,clientY:y,type:'pointer'+kind,preventDefault(){}
 });
 const press=(...names)=>names.forEach(n=>ids[n].onclick());
 const keyboard=(type,code)=>document.events['key'+type]({code,preventDefault(){}});
 return {ids,view,tick,point,events,press,store,document,window,keyboard};
}
test('Kickabout · direct player drag previews power, sweeps left and right, then launches along the arrow',()=>{
 for(const [w,h] of [[320,568],[390,844],[844,390],[1440,810]]){
  const {point,view,events,ids}=open(w,h);
  const {x,y}=view.map.screen(9,16),side=view.map.wide;
  const pull=(distance,offset,kind='move')=>point('pitch',kind,x+(side?-distance:offset),y+(side?offset:distance));
  point('pitch','down',x,y);pull(23,0);
  const light=view.aim.power;assert.ok(light>0&&light<.55);
  pull(70,13);assert.ok(view.aim.x<0&&view.aim.y<0&&view.aim.power>light);
  assert.equal(ids.gauge.hidden,false);
  pull(70,-13);assert.ok(view.aim.x>0&&view.aim.y<0);
  const {x:dx,y:dy}=view.aim;
  pull(70,-13,'up');
  assert.equal(view.aim,undefined);assert.equal(view.g.owner,null);
  assert.deepEqual(events,['kick']);
  assert.ok(Math.abs(view.g.ball.vx/view.g.ball.vy-dx/dy)<1e-8);
  assert.equal(ids.gauge.hidden,true);
 }
});
test('Kickabout · two thumbs independently dribble and aim, lost touches and dead zone never fire',()=>{
 const {tick,point,view,ids,events}=open();
 point('stick','down',62,778);point('stick','move',97,778);
 tick(14);const x=view.g.players[0].x;assert.ok(x>9);
 point('kick','down',330,775,2);point('kick','move',350,828,2);
 tick(8);assert.ok(view.g.players[0].x>x);assert.ok(view.aim.x<0);
 point('stick','up',98,778);assert.ok(view.aim);assert.equal(ids.knob.style.transform,'none');
 point('kick','cancel',350,828,2);assert.equal(view.aim,undefined);
 point('kick','down',330,775,3);point('kick','move',330,820,3);point('kick','up',330,774,3);
 assert.ok(!events.includes('kick'));
 point('kick','down',330,775,4);point('kick','up',332,837,4);
 assert.equal(events.at(-1),'kick');
});
test('Kickabout · walking into Pip, pause mid-drag, reload, options and a keyboard shot',()=>{
 const {tick,point,view,ids,press,events,document,keyboard,store}=open();
 press('level','level1');assert.equal(view.g.level,1);
 point('stick','down',62,746);tick(12);
 point('kick','down',320,760,2);point('kick','move',320,820,2);
 document.hidden=true;document.events.visibilitychange();const before=view.g.time;tick(100);
 assert.ok(ids.menu.open);assert.equal(view.g.time,before);assert.equal(view.aim,undefined);
 document.hidden=false;document.events.visibilitychange();press('resume');
 point('kick','up',320,820,2);assert.ok(!events.includes('kick'));
 press('pause','level2','resume');assert.equal(view.g.level,1);
 press('pause','level2','confirm');assert.equal(view.g.level,2);
 assert.equal(open(390,844,store).view.g.level,2);
 keyboard('down','Space');tick(22);assert.ok(view.aim.power>.62);
 keyboard('up','Space');assert.equal(events.at(-1),'kick');
 tick(27);assert.ok(events.includes('block'));
});
test('Kickabout · goal celebration persists the winning goal once, restart keeps the win and clears scores',()=>{
 const store=new Map([[key,JSON.stringify({level:0,score:[2,1],side:0,wins:[1,0,0]})]]);
 const {view,point,tick,ids,events,press}=open(390,844,store);
 view.g.players[1].x=2;view.g.players[0].x=9;
 point('kick','down',320,768);point('kick','up',320,835);tick(60);
 assert.equal(view.g.phase,'goal');assert.ok(events.includes('goal'));assert.equal(ids.banner.hidden,false);
 const reload=open(390,844,store);
 assert.equal(reload.view.g.phase,'over');assert.equal(reload.view.g.scorer,0);
 tick(110);assert.equal(ids.go.hidden,false);assert.equal(events.at(-1),'win');
 press('go');assert.deepEqual(view.g.score,[0,0]);
 assert.deepEqual(JSON.parse(store.get(key)).wins,[2,0,0]);
});
test('Kickabout · painted pitch and football sprites render on both orientations with finite coordinates',()=>{
 const gradient={addColorStop(){}};
 let paths=0;
 const ctx=new Proxy({},{get:(obj,key)=>obj[key]??((...args)=>{
  if(key==='beginPath')paths++;
  assert.ok(args.every(v=>typeof v!=='number'||Number.isFinite(v)));
  return gradient;
 })});
 const el={getContext:()=>ctx};
 render.badges(el,el,el);
 for(const [w,h,top,bottom,side,wide] of [[320,568,93,94,0,false],[390,844,150,151,0,false],[844,390,56,20,165,true],[1280,800,64,31,185,true]]){
  const v=render.layout(w,h,top,bottom,side,wide);
  const view=render.createView(el,el);view.resize(v,2);
  for(const [x,y] of [[0,0],[18,26],[9,-1.6],[9,27.6]]){
   const b=v.screen(x,y);
   assert.ok(b.x>=side&&b.x<=w-side&&b.y>=top&&b.y<=h-bottom);
  }
  const g=engine.newMatch();
  view.draw(g,null,0,0,false);
  const aim={x:-.25,y:-.968,power:.9};
  view.draw(g,aim,.1,.016,false);
  engine.start(g);engine.kick(g,aim);
  for(const name of ['kick','post','tackle','block','goal']){
   view.effect(g,name,0,.2,false);view.draw(g,null,.22,.02,false);
  }
  view.reset();
 }
 assert.ok(paths>500);
});
