import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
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
    ...engine,document,window,createView:()=>view,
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
  function pointer(type,x,y,id=1){
    canvas.events[type]({type,pointerId:id,clientX:x,clientY:y,button:0,preventDefault(){}});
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
  assert.equal(ui.ids.angle.textContent,'Table');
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
