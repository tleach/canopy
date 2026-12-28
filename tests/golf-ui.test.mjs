import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as round from '../dist/golf-round.js';
import * as engine from '../dist/golf-engine.js';
import {holes,inside,lie} from '../dist/golf-course.js';
import {cameraPose,sampleAt} from '../dist/golf-view.js';
import {PerspectiveCamera,Vector3} from '../dist/three.module.min.js';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const code=read('golf.js').replace(/^import .*?;$/gm,'');
const key='canopy.golf.v1';
function open(store=new Map()){
 let time=1000,count=0;
 const frames=new Map(),events=[];
 class Element{
  hidden=false;open=false;dataset={};style={};events={};clientWidth=390;clientHeight=844;
  addEventListener(name,fn){this.events[name]=fn;}
  setPointerCapture(){}
  getContext(){return new Proxy({},{get:(target,k)=>target[k]||(()=>{})});}
  showModal(){this.open=true;}
  close(){this.open=false;this.events.close();}
  focus(){}
  click(){this.onclick();}
 }
 const ids=Object.fromEntries([...read('golf.html').matchAll(/ id="(.*?)"/g)].map(([,id])=>[id,new Element()]));
 const document=Object.assign(new Element(),{getElementById:id=>ids[id]});
 const view={resize(){},draw(h,p,setup,frame){Object.assign(this,{h,p,setup,frame});return {visible:false};}};
 const scope={
  ...round,clubs:engine.clubs,slope:engine.slope,holes,inside,lie,sampleAt,
  document,window:new Element(),makeView:()=>view,paintMap:()=>()=>holes[0].path[1],
  localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
  ResizeObserver:class{observe(){}},performance:{now:()=>time},
  canopySound:{play:name=>events.push(name)},
  requestAnimationFrame(fn){frames.set(++count,fn);return count;}
 };
 vm.runInNewContext(code,scope);
 const tick=(n=1)=>{for(let i=0;i<n;i++){
  time+=50;for(const [id,fn] of [...frames]){frames.delete(id);fn(time);}
 }};
 const point=(type,x,y,ms=0)=>{
  time+=ms;
  ids.links.events['pointer'+type]({pointerId:1,button:0,clientX:x,clientY:y,timeStamp:time});
 };
 const strike=(speed,dx=0)=>{
  const length=view.setup.club===round.putter?46:158;
  point('down',173,530);point('up',173+dx,530-length,1000*length/speed);
 };
 return {view,store,ids,events,document,tick,point,strike,saved:()=>JSON.parse(store.get(key))};
}
test('Pinewater · swipe speed sets power, finishing angle sets draw/fade and invalid releases are free',()=>{
 const path=(d,x=0)=>[{x:10,y:280,t:0},{x:10,y:200,t:d*.4},{x:10+x,y:80,t:d}];
 assert.equal(round.swing(path(200)).power,1);
 assert.equal(round.swing(path(400)).power,.5);
 assert.equal(round.swing(path(200,20)).shape,-round.swing(path(200,-20)).shape);
 assert.ok(round.swing(path(200,20)).shape>0);
 assert.equal(round.swing(path(200,20),1,true).shape,0);
 const tapIn=Array.from({length:51},(_,i)=>({x:5,y:80-i*.65,t:1000*i/120}));
 assert.ok(Math.abs(round.swing(tapIn,1,true).power-.095)<.002);
 assert.equal(round.swing([{x:0,y:0,t:14},{x:20,y:9,t:20}]),null);
 const {view,point,store,ids}=open();
 point('down',160,370);point('move',246,371,100);point('up',231,373,40);
 assert.notEqual(view.setup.aim,engine.plan(holes[0],holes[0].tee).aim);
 ids.reset.click();
 assert.equal(view.setup.aim,engine.plan(holes[0],holes[0].tee).aim);
 point('down',100,370);point('move',120,221,160);point('cancel',120,221);
 point('down',100,100);point('up',98,98,90);
 assert.equal(store.has(key),false);
});
test('Pinewater · an accepted stroke is saved before playback, angle, club, menus and pausing work',()=>{
 const {tick,view,ids,events,strike,store,document,saved}=open();
 ids.bag.click();assert.equal(ids.menu.open,true);
 ids.clubs.onclick({target:{closest:()=>({dataset:{idx:'6'}})}});
 assert.equal(view.setup.club,6);
 strike(790,-30);assert.equal(ids.panel.hidden,true);
 assert.match(ids.flight.textContent,/Draw · 79%/);
 assert.equal(saved().strokes,1);
 const resumed=open(store);
 assert.equal(round.distance(resumed.view.p,saved().ball),0);
 tick(7);const age=view.frame.age;
 document.hidden=true;document.events.visibilitychange();tick(100);
 assert.equal(view.frame.age,age);
 document.hidden=false;document.events.visibilitychange();tick(250);
 assert.ok(events.includes('strike'));assert.equal(ids.outcome.hidden,false);
 ids.next.click();assert.equal(ids.panel.hidden,false);assert.equal(saved().strokes,1);
 ids.card.click();ids.restart.click();ids.close.click();assert.equal(saved().strokes,1);
 ids.card.click();ids.restart.click();ids.clear.click();assert.equal(saved().strokes,0);
});
test('Pinewater · play all 18 holes via pointer events, reload the scorecard, start a fresh round',()=>{
 const {strike,tick,view,ids,saved,store}=open();
 let i=0;
 for(;i<120;i++){
  const p=view.setup;
  strike(p.power*(p.club===round.putter?820:1000));
  tick(340);
  assert.equal(ids.outcome.hidden,false);
  const state=saved();
  if(state.scores.length===18)break;
  ids.next.click();
  assert.equal(ids.panel.hidden,false);
 }
 assert.ok(i<120);assert.equal(saved().scores.length,18);
 const last=open(store);
 assert.equal(last.ids.next.textContent,'View final scorecard');
 last.ids.next.click();assert.match(last.ids.standing.textContent,/18 of 18/);
 last.ids.restart.click();last.ids.clear.click();
 assert.equal(last.saved().index,0);assert.deepEqual(last.saved().scores,[]);
});
test('Pinewater · hazards, damaged storage and short tap-in reloads',()=>{
 assert.deepEqual(round.restoreRound('bad data'),round.nextHole());
 const state=round.nextHole([5,4]);
 const play=engine.shot(holes[2],state.ball,{club:9,power:.95});
 assert.equal(play.hazard,'water');
 const saved=round.restoreRound(JSON.stringify(round.record(state,play)));
 assert.equal(saved.strokes,2);assert.ok(round.distance(saved.ball,play.next)<1e-8);
 assert.deepEqual(round.restoreRound(JSON.stringify({...saved,ball:{x:1e9,z:5}})),round.nextHole());
});
test('Pinewater · phone cameras keep the ball visible during drives, bounces and putts on every hole',()=>{
 for(const h of holes){
  for(const start of [h.tee,{x:h.pin.x,z:h.pin.z+3}]){
   const setup=engine.plan(h,start),play=engine.shot(h,start,setup);
   for(const aspect of [390/844,844/390,320/568,568/320]){
    const camera=new PerspectiveCamera(55,aspect,.04,1700);
    for(const s of play.samples.filter((_,i)=>i%5===0)){
     cameraPose(camera,h,start,s,setup.aim,setup.club===round.putter,s.t,round.distance(start,s));
     const p=new Vector3(s.x,s.y,s.z).project(camera);
     assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1);
    }
   }
  }
 }
});
