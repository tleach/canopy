import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as practice from '../dist/snooker-drills.js';
import * as engine from '../dist/snooker-engine.js';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const source=read('snooker.js').replace(/^import .*?;$/gm,'');
const markup=read('snooker.html');
const storageKey='canopy.snooker.v1';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' ≈ '+b);

function start(storage=new Map(),reduced=false){
  const ids={}, animations=new Map(), timers=new Map();
  let time=0, serial=0;
  class Element {
    attrs={}; events={}; style={}; classes=new Set();
    classList={toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)};
    addEventListener(type,fn){this.events[type]=fn}
    setAttribute(k,v){this.attrs[k]=String(v)}
    set innerHTML(html){
      this.html=html;
      for(const [,id] of html.matchAll(/ id="([^"]+)"/g))ids[id]=new Element();
    }
    get innerHTML(){return this.html}
    setPointerCapture(){}
    getBoundingClientRect(){return {width:this.clientWidth,height:this.clientHeight,left:10,top:60}}
    showModal(){this.open=true}
    close(){this.open=false}
  }
  const document=new Element(),window=new Element();
  document.innerHTML=markup;
  document.getElementById=id=>ids[id];
  const canvas=ids.table;
  Object.assign(canvas,{clientWidth:360,clientHeight:545});
  const view={
    gpu:false,
    render(frame,options){this.frame=frame;this.options=options},
    point(x,y){this.tap=[x,y];return this.position}
  };
  vm.runInNewContext(source,{
    ...engine,...practice,document,window,createView:()=>view,
    matchMedia:()=>({matches:reduced}),
    ResizeObserver:class {observe(){}},
    performance:{now:()=>time},
    requestAnimationFrame(fn){animations.set(++serial,fn);return serial},
    setTimeout(fn,ms){timers.set(++serial,{fn,at:time+ms});return serial},
    clearTimeout(id){timers.delete(id)},
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))}
  },{filename:'snooker.js'});
  function tick(frames=1){
    for(let i=0;i<frames;i++){
      time+=20;
      for(const [id,t] of timers)if(t.at<=time){timers.delete(id);t.fn()}
      for(const [id,fn] of [...animations]){animations.delete(id);fn(time)}
    }
  }
  function settle(){
    for(let i=0;i<1000&&animations.size;i++)tick();
    assert.equal(animations.size,0,'shot stopped within 20 simulated seconds');
    assert.equal(view.frame.rolling,false);
    assert.ok(engine.validFrame(view.frame));
  }
  function press(id){
    assert.ok(ids[id]&&!ids[id].disabled&&!ids[id].hidden,'button available '+id);
    ids[id].onclick();
  }
  function slider(id,...values){
    for(const n of values){ids[id].value=String(n);ids[id].oninput()}
    ids[id].onchange();
  }
  function pointer(type,x,y,id=1,target='table'){
    ids[target].events[type]({type,pointerId:id,clientX:x,clientY:y,button:0,preventDefault(){}});
  }
  function hide(hidden){
    document.hidden=hidden;
    document.events.visibilitychange();
  }
  const saved=()=>JSON.parse(storage.get(storageKey));
  return {ids,storage,saved,view,tick,settle,press,slider,pointer,hide};
}

test('Snooker · the initial strike reaches a red and resumes mid-roll with the same result',()=>{
  const ui=start();
  const original=ui.saved().frame;
  assert.equal(original.reds,6);
  assert.equal(original.players,1);
  ui.press('strike');
  assert.ok(ui.ids.strike.disabled&&ui.ids.power.disabled);
  ui.tick(6);
  assert.ok(ui.view.options.pull>0);
  assert.equal(ui.view.frame.rolling,false);
  ui.tick(35);
  assert.ok(ui.view.frame.rolling);
  assert.ok(ui.view.options.hideCue);
  ui.hide(true);
  const mid=ui.saved();
  assert.ok(mid.frame.rolling);
  assert.ok(engine.validFrame(mid.frame));
  assert.notDeepEqual(mid.frame.balls,original.balls);
  ui.tick(100);
  assert.deepEqual(ui.view.frame,mid.frame,'animation pauses while hidden');
  const reopened=start(new Map(ui.storage));
  assert.deepEqual(reopened.saved(),mid);
  assert.ok(reopened.ids.strike.disabled);
  reopened.settle();
  ui.hide(false);
  ui.settle();
  assert.deepEqual(reopened.saved(),ui.saved());
  const end=ui.saved().frame;
  assert.equal(end.balls[end.lastShot.first].colour,'red');
  assert.equal(end.lastShot.penalty,0);
  assert.equal(ui.ids.state.textContent,end.message);
  assert.equal(ui.ids.strike.disabled,false);
  assert.equal(ui.ids.place.disabled,true);
  assert.deepEqual(start(ui.storage).saved(),ui.saved());
});

test('Snooker · fine aim applies only the slider delta, re-centres, and saves aim and power',()=>{
  const ui=start(), initial=ui.saved().aim;
  ui.press('right');
  assert.ok(ui.saved().aim>initial);
  ui.press('left');
  near(ui.saved().aim,initial);
  ui.slider('adjust',15,27,42);
  near(ui.saved().aim,initial+42*.00075);
  assert.equal(Number(ui.ids.adjust.value),0);
  ui.slider('adjust',-7);
  near(ui.saved().aim,initial+35*.00075);
  ui.slider('power',43);
  const reopened=start(ui.storage);
  near(reopened.view.options.angle,ui.saved().aim);
  assert.equal(reopened.ids.percent.textContent,'43%');
  assert.equal(reopened.view.options.power,43);
});

test('Snooker · cue view, orbit, pinch and camera reset preserve the shot',()=>{
  const ui=start(), initial=ui.saved(), camera=ui.view.options;
  assert.equal(ui.ids.angle.textContent,'Cue');
  assert.ok(camera.focus);
  ui.press('view');
  assert.equal(ui.ids.angle.textContent,'Table');
  assert.equal(ui.view.options.focus,null);
  ui.press('view');
  assert.equal(ui.ids.angle.textContent,'Above');
  assert.ok(ui.view.options.pitch>camera.pitch);
  ui.press('view');
  assert.equal(ui.ids.angle.textContent,'Cue');
  assert.ok(ui.view.options.focus);
  ui.press('orbit');
  ui.pointer('pointerdown',100,250);
  ui.pointer('pointermove',140,270);
  ui.pointer('pointerup',140,270);
  assert.notEqual(ui.view.options.yaw,camera.yaw);
  assert.notEqual(ui.view.options.pitch,camera.pitch);
  ui.pointer('pointerdown',100,225);
  ui.pointer('pointerdown',200,225,2);
  ui.pointer('pointermove',250,225,2);
  ui.pointer('pointerup',250,225,2);
  ui.pointer('pointerup',100,225);
  near(ui.view.options.zoom,1.5);
  ui.press('resetView');
  assert.equal(ui.ids.angle.textContent,'Cue');
  assert.equal(ui.ids.orbit.attrs['aria-pressed'],'false');
  assert.ok(ui.ids.resetView.hidden);
  assert.deepEqual(ui.view.options,camera);
  assert.deepEqual(ui.saved(),initial);
});

test('Snooker · invalid cue placement stays in placement mode until a free spot in the D is selected',()=>{
  const ui=start();
  const before=ui.saved().frame.balls[0];
  ui.press('place');
  function tap(position){
    ui.view.position=position;
    ui.pointer('pointerdown',190,332.5);
    ui.pointer('pointerup',190,332.5);
    assert.deepEqual(ui.view.tap,[.5,.5]);
  }
  tap({x:0,z:0});
  assert.equal(ui.ids.place.attrs['aria-pressed'],'true');
  assert.deepEqual(ui.saved().frame.balls[0],before);
  tap({x:-.12,z:engine.BAULK+.1});
  assert.equal(ui.ids.place.attrs['aria-pressed'],'false');
  near(ui.saved().frame.balls[0].x,-.12);
  near(ui.saved().frame.balls[0].z,engine.BAULK+.1);
});

test('Snooker · mode selection, cancellation, and a 15-red two-player foul and turn change',()=>{
  const ui=start(new Map(),true), before=ui.saved();
  ui.press('new');
  ui.press('duo');
  ui.press('full');
  ui.press('cancel');
  assert.deepEqual(ui.saved(),before);
  ui.press('new');
  ui.press('duo');
  ui.press('full');
  ui.press('start');
  assert.equal(ui.saved().frame.balls.length,22);
  assert.equal(ui.saved().frame.players,2);
  assert.equal(ui.ids.twoLabel.textContent,'Player 2');
  ui.press('help');
  assert.match(ui.ids.sheet.innerHTML,/15 reds/);
  ui.press('got');
  ui.slider('power',1);
  ui.press('strike');
  ui.tick();
  assert.ok(ui.view.frame.rolling,'reduced motion skips the cue pull');
  ui.settle();
  assert.deepEqual(ui.saved().frame.scores,[0,4]);
  assert.equal(ui.saved().frame.player,1);
  assert.ok(ui.ids.two.classes.has('active'));
  assert.equal(Number(ui.ids.score2.textContent),4);
  const resumed=start(ui.storage);
  assert.ok(resumed.ids.two.classes.has('active'));
  assert.deepEqual(resumed.saved(),ui.saved());
});

test('Snooker · the cue pulls with the finger and fires once on release, then the camera opens out',()=>{
  const ui=start();
  Object.assign(ui.ids.pull,{clientWidth:46,clientHeight:265});
  const pull=(action,y)=>ui.pointer(action,30,y,4,'pull');
  pull('pointerdown',95);
  pull('pointermove',140);
  const feel=ui.view.options.pull;
  assert.ok(feel>0&&feel<.3);
  assert.ok(ui.ids.strike.disabled&&ui.ids.power.disabled);
  pull('pointermove',222);
  const strength=ui.view.options.power;
  assert.ok(strength>feel*100);
  near(ui.view.options.pull,strength/100);
  assert.ok(!ui.view.frame.rolling);
  const origin={x:ui.view.frame.balls[0].x,z:ui.view.frame.balls[0].z};
  pull('pointerup',222);
  pull('lostpointercapture',222);
  ui.tick(2);
  assert.ok(ui.view.options.pull>0&&ui.view.options.pull<strength/100);
  ui.tick(3);
  assert.ok(ui.view.frame.rolling);
  near(Math.hypot(ui.view.frame.balls[0].vx,ui.view.frame.balls[0].vz),.18+.0532*strength);
  assert.deepEqual({...ui.view.options.origin},origin);
  assert.equal(ui.view.options.overview,0);
  ui.tick(24);
  assert.ok(ui.view.options.overview>0&&ui.view.options.overview<1);
  ui.tick(30);
  assert.equal(ui.view.options.overview,1);
  ui.settle();
  assert.ok(ui.view.options.focus);
  assert.equal(ui.saved().power,strength);
  assert.equal(ui.ids.strike.disabled,false);
});

test('Snooker · tapping, returning or cancelling a pull never shoots or changes saved power',()=>{
  for(const end of ['tap','retract','left','pointercancel','lostpointercapture','hidden']){
    const ui=start(),before=ui.saved();
    Object.assign(ui.ids.pull,{clientWidth:46,clientHeight:270});
    ui.pointer('pointerdown',35,85,1,'pull');
    if(end!=='tap')ui.pointer('pointermove',35,225,1,'pull');
    if(end==='hidden'){ui.hide(true);ui.hide(false);}
    if(end==='pointercancel'||end==='lostpointercapture')ui.pointer(end,35,225,1,'pull');
    ui.pointer('pointerup',end==='left'?-40:35,end==='tap'||end==='retract'?87:225,1,'pull');
    ui.tick(20);
    assert.deepEqual(ui.saved(),before,end);
    assert.equal(ui.view.options.power,before.power);
    assert.equal(ui.view.options.pull,0);
    assert.equal(ui.ids.strike.disabled,false);
    assert.equal(ui.view.frame.rolling,false);
  }
});

test('Snooker · cue-height drags, zoom, aim and tapped ball centres work independently',()=>{
  const ui=start(),initial=ui.view.options;
  const drag=(x,y)=>{
    ui.pointer('pointerdown',130,250);
    ui.pointer('pointermove',x,y);
    ui.pointer('pointerup',x,y);
  };
  drag(132,140);
  assert.ok(ui.view.options.pitch>initial.pitch);
  near(ui.saved().aim,initial.angle);
  const pitch=ui.view.options.pitch;
  drag(240,260);
  near(ui.view.options.pitch,pitch);
  assert.ok(ui.saved().aim>initial.angle);
  const angle=ui.saved().aim;
  ui.pointer('pointerdown',50,140);
  ui.pointer('pointerdown',100,140,2);
  ui.pointer('pointermove',200,140,2);
  ui.pointer('pointerup',200,140,2);
  ui.pointer('pointerup',50,140);
  near(ui.view.options.zoom,1.65);
  near(ui.view.options.angle,angle);
  assert.ok(ui.view.options.focus);
  const cue=ui.view.frame.balls[0],red=ui.view.frame.balls[7];
  ui.view.position={x:red.x+.01,z:red.z+.01};
  ui.pointer('pointerdown',183,114);
  ui.pointer('pointerup',183,114);
  near(ui.view.options.angle,Math.atan2(red.x-cue.x,cue.z-red.z));
});

function applySpin(ui,x,y){
  ui.press('spin');
  Object.assign(ui.ids.contact,{clientWidth:200,clientHeight:200});
  ui.pointer('pointerdown',110,160,1,'contact');
  ui.pointer('pointermove',110+x*80,160-y*80,1,'contact');
  ui.pointer('pointerup',110+x*80,160-y*80,1,'contact');
  ui.press('done');
}
test('Snooker · spin touch targets are bounded, survive relaunch and reset after one shot',()=>{
  let ui=start();
  applySpin(ui,1,1);
  near(Math.hypot(ui.saved().spin.x,ui.saved().spin.y),1);
  assert.match(ui.ids.spinValue.textContent,/Topspin · Right/);
  ui.press('spin');
  ui.press('centre');ui.press('done');
  assert.deepEqual(ui.saved().spin,{x:0,y:0});
  applySpin(ui,-.4,-.8);
  ui=start(ui.storage,true);
  near(ui.view.options.spin.x,-.4);
  near(ui.view.options.spin.y,-.8);
  ui.press('strike');ui.tick();
  assert.ok(ui.view.frame.shot.spin.side<0&&ui.view.frame.shot.spin.z>0);
  ui.settle();
  assert.deepEqual(ui.saved().spin,{x:0,y:0});
  assert.ok(!ui.ids.spin.classes.has('active'));
});

test('Snooker · all six drills can be completed through the UI without altering the two-player frame',()=>{
  let ui=start(new Map(),true);
  ui.press('new');ui.press('duo');ui.press('full');ui.press('start');
  ui.slider('power',65);ui.press('right');
  applySpin(ui,.2,.3);
  const before=ui.saved();
  ui.press('drills');ui.press('drill0');
  ui.slider('power',1);ui.press('strike');ui.settle();
  assert.match(ui.ids.sheet.innerHTML,/Try again/);
  assert.deepEqual(ui.saved().completed,[]);
  ui.press('retry');
  const shots=[[25,0],[35,-60],[30,51],[35,0,.8],[50,0,-.8],[50,-24]];
  for(const [index,[power,fine,y]] of shots.entries()){
    if(index)ui.press('advance');
    ui.slider('power',power);ui.slider('adjust',fine);
    if(y)applySpin(ui,0,y);
    ui.press('strike');ui.tick(12);
    if(index===4)ui=start(ui.storage,true);
    ui.settle();
    assert.match(ui.ids.sheet.innerHTML,/Shot made/);
    assert.ok(ui.saved().completed.includes(index));
    assert.deepEqual(ui.saved().frame,before.frame);
  }
  ui=start(ui.storage,true);
  assert.equal(ui.saved().completed.length,shots.length);
  assert.match(ui.ids.sheet.innerHTML,/Shot made/);
  ui.press('back');
  assert.deepEqual(ui.saved(),{...before,completed:[0,1,2,3,4,5]});
  assert.equal(ui.view.frame.players,2);
});

test('Snooker · a pre-spin save keeps its position, aim, power and active player',()=>{
  const frame=engine.createFrame(15,2);
  engine.shoot(frame,1,-1,.3);engine.step(frame,30);
  const old={frame,aim:1.08,power:84};
  const ui=start(new Map([[storageKey,JSON.stringify(old)]]));
  assert.deepEqual(ui.saved().frame,frame);
  near(ui.view.options.angle,old.aim);
  assert.equal(ui.view.options.power,84);
  assert.deepEqual(ui.saved().spin,{x:0,y:0});
  assert.equal(ui.ids.two.classes.has('active'),true);
  assert.ok(ui.view.options.focus);
});

test('Snooker · suspended or reduced-motion cue shots do not run the camera during the roll',()=>{
  const ui=start(new Map(),true);
  ui.press('strike');ui.tick(20);
  assert.equal(ui.view.options.focus,null);
  assert.ok(ui.view.frame.rolling);
  ui.hide(true);const mid=ui.saved();
  ui.tick(50);
  assert.deepEqual(ui.view.frame,mid.frame);
  const reopened=start(ui.storage);
  assert.equal(reopened.view.options.focus,null);
  reopened.settle();
  assert.ok(reopened.view.options.focus);
});
