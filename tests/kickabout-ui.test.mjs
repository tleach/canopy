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
  const {x,y}=view.map.screen(view.g.players[0].x,view.g.players[0].y),side=view.map.wide;
  const push=(distance,offset,kind='move')=>point('pitch',kind,x+(side?distance:offset),y+(side?offset:-distance));
  point('pitch','down',x,y);push(23,0);
  const light=view.aim.power;assert.ok(light>0&&light<.55);
  push(70,-13);assert.ok(view.aim.x<0&&view.aim.y<0&&view.aim.power>light);
  assert.equal(ids.gauge.hidden,false);
  push(70,13);assert.ok(view.aim.x>0&&view.aim.y<0);
  const {x:dx,y:dy}=view.aim;
  push(70,13,'up');
  assert.equal(view.aim,undefined);assert.equal(view.g.owner,null);
  assert.deepEqual(events,['kick']);
  assert.ok(Math.abs(view.g.ball.vx/view.g.ball.vy-dx/dy)<1e-8);
  assert.equal(ids.gauge.hidden,true);
 }
});
test('Kickabout · two thumbs independently dribble and aim, lost touches and dead zone never fire',()=>{
 const {tick,point,view,ids,events}=open();
 point('stick','down',62,778);point('stick','move',97,778);
 tick(14);const x=view.g.players[0].x;assert.ok(x>engine.W/2);
 point('kick','down',330,775,2);point('kick','move',350,722,2);
 tick(8);assert.ok(view.g.players[0].x>x);assert.ok(view.aim.x>0&&view.aim.y<0);
 point('stick','up',98,778);assert.ok(view.aim);assert.equal(ids.knob.style.transform,'none');
 point('kick','cancel',350,722,2);assert.equal(view.aim,undefined);
 point('kick','down',330,775,3);point('kick','move',330,730,3);point('kick','up',330,774,3);
 assert.ok(!events.includes('kick'));
 point('kick','down',330,775,4);point('kick','up',332,713,4);
 assert.equal(events.at(-1),'kick');
});
test('Kickabout · walking into Pip, pause mid-drag, reload, options and a keyboard shot',()=>{
 const {tick,point,view,ids,press,events,document,keyboard,store}=open();
 press('level','level1');assert.equal(view.g.level,1);
 point('stick','down',62,746);tick(12);
 point('kick','down',320,760,2);point('kick','move',320,700,2);
 document.hidden=true;document.events.visibilitychange();const before=view.g.time;tick(100);
 assert.ok(ids.menu.open);assert.equal(view.g.time,before);assert.equal(view.aim,undefined);
 document.hidden=false;document.events.visibilitychange();press('resume');
 point('kick','up',320,700,2);assert.ok(!events.includes('kick'));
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
 view.g.players[1].x=2;view.g.players[0].x=engine.W/2-engine.GOAL/3;view.g.players[0].y=4;
 point('kick','down',320,768);point('kick','up',320,701);tick(60);
 assert.equal(view.g.phase,'goal');assert.ok(events.includes('goal'));assert.equal(ids.banner.hidden,false);
 const reload=open(390,844,store);
 assert.equal(reload.view.g.phase,'over');assert.equal(reload.view.g.scorer,0);
 tick(110);assert.equal(ids.go.hidden,false);assert.equal(events.at(-1),'win');
 assert.equal(ids.go.textContent,'Play 3 min');
 press('go');assert.deepEqual(view.g.score,[0,0]);assert.equal(view.g.duration,180);
 assert.deepEqual(JSON.parse(store.get(key)).wins,[2,0,0]);
});
test('Kickabout · switch formats from the scoreboard, keep them across reloads and confirm before resetting',()=>{
 const {ids,view,press,keyboard,tick,store}=open(320,568);
 assert.equal(ids.matchClock.textContent,'3:00');
 press('level');assert.equal(ids.duration180['aria-pressed'],'true');
 press('duration300');assert.equal(ids.matchClock.textContent,'5:00');
 press('pause','level2');assert.equal(view.g.level,2);assert.equal(view.g.duration,300);
 keyboard('down','KeyW');tick(61);keyboard('up','KeyW');
 assert.equal(ids.matchClock.textContent,'4:59');
 press('pause');tick(600);assert.equal(ids.duration300['aria-pressed'],'true');
 assert.equal(ids.matchClock.textContent,'4:59');
 const reload=open(320,568,store);assert.equal(reload.view.g.remaining,view.g.remaining);
 reload.press('level','duration0');assert.equal(reload.ids.confirm.hidden,false);
 reload.press('resume');assert.equal(reload.view.g.duration,300);
 press('duration180','resume');assert.equal(view.g.duration,300);
 press('level','duration0','confirm');assert.equal(ids.matchClock.textContent,'First to 3');
 assert.equal(view.g.level,2);assert.equal(view.g.duration,0);
 assert.equal(open(320,568,store).view.g.duration,0);
 press('level','duration180');assert.equal(ids.matchClock.textContent,'3:00');
});
test('Kickabout · a first push can wait, active aiming uses real time, switching apps pauses the clock',()=>{
 const {view,ids,point,document,press,tick,store}=open();
 point('kick','down',320,760,2);point('kick','move',320,700,2);tick(120);
 assert.equal(view.g.remaining,180);
 point('kick','cancel',320,700,2);
 point('stick','down',62,746);
 point('kick','down',320,760,3);point('kick','move',320,700,3);tick(61);
 assert.ok(view.aim&&view.g.time<.4);
 assert.equal(ids.matchClock.textContent,'2:59');
 document.hidden=true;document.events.visibilitychange();const left=view.g.remaining;
 tick(180);document.hidden=false;document.events.visibilitychange();tick(120);
 assert.equal(view.g.remaining,left);assert.equal(JSON.parse(store.get(key)).remaining,left);
 press('resume');tick(61);assert.equal(ids.matchClock.textContent,'2:58');
});
test('Kickabout · the third goal is not a timed win, backgrounding during a celebration freezes play',()=>{
 const store=new Map([[key,JSON.stringify({score:[2,2],level:0,duration:180,remaining:12})]]);
 const {view,point,tick,ids,press,window}=open(390,844,store);
 view.g.players[0].x=engine.W/2-engine.GOAL/3;view.g.players[0].y=4;view.g.players[1].x=2;
 point('kick','down',320,768);point('kick','up',320,701);tick(61);
 assert.deepEqual([...view.g.score],[3,2]);assert.equal(ids.call.textContent,'Pip restarts');
 assert.deepEqual(JSON.parse(store.get(key)).wins,[0,0,0]);
 window.events.pagehide();window.events.pageshow();tick(300);
 assert.equal(view.g.phase,'goal');assert.equal(ids.matchClock.textContent,'0:11');
 press('resume');tick(121);
 assert.equal(view.g.phase,'play');assert.equal(view.g.owner,1);
 assert.equal(ids.matchClock.dataset.mode,'urgent');assert.equal(ids.matchClock.textContent,'0:09');
});
test('Kickabout · time up cancels a held kick, saves the result once, then rematches at the same length',()=>{
 for(const [pip,label,tone,won] of [[3,'You win!','win',1],[4,'Draw','draw',0],[5,'Pip wins','error',0]]){
  const store=new Map([[key,JSON.stringify({score:[4,pip],level:1,duration:300,remaining:.5})]]);
  const {ids,view,tick,point,events,press}=open(390,844,store);
  point('stick','down',62,746);
  point('kick','down',320,760,2);point('kick','move',320,700,2);tick(31);
  assert.equal(view.g.phase,'over');assert.equal(ids.matchClock.textContent,'0:00');
  assert.equal(ids.call.textContent,'Full time');assert.equal(ids.shout.textContent,label);
  assert.equal(view.aim,undefined);point('kick','up',320,700,2);tick(100);
  assert.deepEqual(events,[tone]);
  const reload=open(390,844,store);assert.equal(reload.ids.shout.textContent,label);
  assert.deepEqual(reload.events,[]);assert.deepEqual(JSON.parse(store.get(key)).wins,[0,won,0]);
  press('go');assert.equal(ids.matchClock.textContent,'5:00');
  assert.deepEqual(view.g.score,[0,0]);assert.equal(view.g.phase,'ready');
 }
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
  for(const [x,y] of [[0,0],[engine.W,engine.H],[engine.W/2,-1.6],[engine.W/2,engine.H+1.6]]){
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
