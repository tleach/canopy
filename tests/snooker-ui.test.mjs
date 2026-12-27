import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as computer from '../dist/snooker-cpu.js';
import * as practice from '../dist/snooker-drills.js';
import * as engine from '../dist/snooker-engine.js';

const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const source=read('snooker.js').replace(/^import .*?;$/gm,'');
const markup=read('snooker.html');
const storageKey='canopy.snooker.v1';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' ≈ '+b);

function start(storage=new Map(),reduced=false,portrait=false){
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
    getBoundingClientRect(){
      const {clientWidth:w,clientHeight:h}=this;
      return {width:portrait?h:w,height:portrait?w:h,left:10,top:60};
    }
    showModal(){this.open=true}
    close(){this.open=false}
  }
  const document=new Element(),window=new Element();
  window.innerWidth=portrait?390:844;
  window.innerHeight=portrait?844:390;
  document.innerHTML=markup;
  document.getElementById=id=>ids[id];
  const canvas=ids.table;
  Object.assign(canvas,{clientWidth:700,clientHeight:270});
  Object.assign(ids.pull,{clientWidth:46,clientHeight:300});
  Object.assign(ids.contact,{clientWidth:100,clientHeight:100});
  const view={
    gpu:false,
    render(frame,options){this.frame=frame;this.options=options},
    point(x,y){this.tap=[x,y];return this.position}
  };
  vm.runInNewContext(source,{
    ...engine,...practice,opponents:computer.opponents,planTurn:(f,l)=>computer.planTurn(f,l,()=>.5),document,window,createView:()=>view,
    matchMedia:query=>({matches:query.includes('portrait')?portrait:reduced}),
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
  function key(type,code){
    document.events[type]({code,key:code,target:canvas,preventDefault(){}});
  }
  // Use real drag events, with the travel measured from the displayed cue.
  function shoot(power=72){
    const distance=Math.max(7,.67*ids.pull.clientHeight*(power/100)**(1/1.28));
    const drag=(type,dy)=>pointer(type,30,82+dy,1,'pull');
    drag('pointerdown',0);
    drag('pointermove',distance);
    assert.equal(ids.pullLabel.textContent,power+'%');
    drag('pointerup',distance);
  }
  function hide(hidden){
    document.hidden=hidden;
    document.events.visibilitychange();
  }
  const saved=()=>JSON.parse(storage.get(storageKey));
  return {ids,storage,saved,view,tick,settle,press,slider,pointer,shoot,hide,key};
}

test('Snooker · the initial strike reaches a red and resumes mid-roll with the same result',()=>{
  const ui=start();
  const original=ui.saved().frame;
  assert.equal(original.reds,6);
  assert.equal(original.players,1);
  ui.shoot();
  assert.ok(ui.ids.pull.disabled&&ui.ids.adjust.disabled);
  ui.tick(2);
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
  assert.ok(reopened.ids.pull.disabled);
  reopened.settle();
  ui.hide(false);
  ui.settle();
  assert.deepEqual(reopened.saved(),ui.saved());
  const end=ui.saved().frame;
  assert.equal(end.balls[end.lastShot.first].colour,'red');
  assert.equal(end.lastShot.penalty,0);
  assert.equal(ui.ids.state.textContent,end.message);
  assert.equal(ui.ids.pull.disabled,false);
  assert.equal(ui.ids.place.disabled,true);
  assert.deepEqual(start(ui.storage).saved(),ui.saved());
});

test('Snooker · the opening break progresses in real time through close contacts in the pack',()=>{
  const ui=start(new Map(),true);
  ui.shoot(72);
  ui.tick(51);
  const first={...ui.view.frame.balls[0]};
  ui.tick(50);
  const second=ui.view.frame.balls[0];
  // The white glances away from the pack. A crowded contact must never
  // freeze the whole simulation while the camera clock keeps advancing.
  assert.ok(Math.hypot(second.x-first.x,second.z-first.z)>.1,'white should travel between 1 s and 2 s');
});

test('Snooker · fine aim applies only the slider delta, re-centres, and saves aim',()=>{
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
  const reopened=start(ui.storage);
  near(reopened.view.options.angle,ui.saved().aim);
  assert.equal(reopened.ids.pullLabel.textContent,'Pull');
});

test('Snooker · aim warnings stay in the controls, then restore the latest status in every camera',()=>{
  assert.doesNotMatch(markup,/id="aimNotice"/);
  assert.match(markup,/<section id="controls"[^>]*>[\s\S]*id="state" role="status"/);
  for(const portrait of [false,true])for(const mode of [2,0,1]){
    const saved={frame:engine.createFrame(6,2),rival:'ivy',mode,aim:Math.PI/2};
    const ui=start(new Map([[storageKey,JSON.stringify(saved)]]),false,portrait);
    const status=ui.ids.state;
    ui.press('right');
    assert.equal(status.textContent,'Cushion first');
    assert.ok(status.classes.has('notice'));
    ui.tick(60);
    ui.press('left');ui.tick(25);
    assert.equal(status.textContent,'Cushion first');
    ui.tick(56);
    assert.equal(status.textContent,'You break first');
    assert.ok(!status.classes.has('notice'));
    ui.press('left');
    ui.key('keydown','Space');
    assert.match(status.textContent,/Release to shoot/);
    ui.key('keydown','Escape');
    assert.equal(status.textContent,'You break first');
  }
});

test('Snooker · wrong-ball feedback clears on a legal aim or a pull, with no stale timer after release',()=>{
  const frame=engine.createFrame();
  for(const ball of frame.balls)ball.alive=[0,4,7].includes(ball.id);
  Object.assign(frame.balls[0],{x:0,z:1});
  Object.assign(frame.balls[7],{x:.074,z:0});
  const ui=start(new Map([[storageKey,JSON.stringify({frame,aim:0})]]));
  const status=ui.ids.state,original=status.textContent;
  ui.press('right');
  assert.equal(status.textContent,'Blue first · Foul');
  ui.slider('adjust',99);
  assert.equal(status.textContent,original);
  ui.slider('adjust',-99);
  assert.equal(status.textContent,'Blue first · Foul');
  ui.shoot(65);ui.tick(85);
  assert.equal(status.textContent,'Balls in motion');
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
    ui.pointer('pointerdown',360,195);
    ui.pointer('pointerup',360,195);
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
  ui.shoot(1);
  ui.tick();
  assert.ok(ui.view.frame.rolling,'reduced motion skips the cue pull');
  ui.settle();
  assert.deepEqual(ui.saved().frame.scores,[0,4]);
  assert.equal(ui.saved().frame.player,1);
  assert.ok(ui.ids.two.classes.has('active'));
  assert.equal(Number(ui.ids.score2.textContent),4);
  assert.equal(ui.ids.state.textContent,'Foul · No contact · +4 to Player 2');
  const resumed=start(ui.storage);
  assert.ok(resumed.ids.two.classes.has('active'));
  assert.deepEqual(resumed.saved(),ui.saved());
});

test('Snooker · the cue pulls with the finger and fires once on release, then the camera opens out',()=>{
  const ui=start();
  for(const id of ['power','percent','strike','spot'])assert.ok(!ui.ids[id],id);
  assert.doesNotMatch(markup,/<button[^>]+id="spin"/);
  const pull=(action,y)=>ui.pointer(action,30,y,4,'pull');
  assert.equal(ui.ids.pullLabel.textContent,'Pull');
  pull('pointerdown',82);
  pull('pointermove',140);
  const feel=ui.view.options.pull;
  assert.ok(feel>0&&feel<.3);
  assert.ok(ui.ids.adjust.disabled);
  pull('pointermove',222);
  const strength=ui.view.options.power;
  assert.ok(strength>feel*100);
  assert.equal(ui.ids.pullLabel.textContent,strength+'%');
  near(ui.view.options.pull,strength/100);
  assert.ok(!ui.view.frame.rolling);
  const origin={x:ui.view.frame.balls[0].x,z:ui.view.frame.balls[0].z};
  pull('pointerup',222);
  pull('lostpointercapture',222);
  ui.tick(2);
  assert.ok(ui.view.options.pull>0&&ui.view.options.pull<strength/100);
  ui.tick(3);
  assert.ok(ui.view.frame.rolling);
  near(Math.hypot(ui.view.frame.balls[0].vx,ui.view.frame.balls[0].vz),engine.cueSpeed(strength,{x:0,y:0}));
  assert.deepEqual({...ui.view.options.origin},origin);
  assert.equal(ui.view.options.overview,0);
  ui.tick(24);
  assert.ok(ui.view.options.overview>0&&ui.view.options.overview<1);
  ui.tick(30);
  assert.equal(ui.view.options.overview,1);
  ui.settle();
  assert.ok(ui.view.options.focus);
  assert.equal(ui.saved().power,strength);
  assert.equal(ui.ids.pull.disabled,false);
  assert.equal(ui.ids.pullLabel.textContent,'Pull');
});

test('Snooker · drawing to 100% from the top or chevrons fires the same shot in either phone orientation',()=>{
  for(const portrait of [false,true])for(const fromBottom of [false,true]){
    const ui=start(new Map(),true,portrait);
    const h=ui.ids.pull.clientHeight=240;
    // Leave the bottom control strip available for the end of the drag.
    ui.ids.pull.getBoundingClientRect=()=>portrait
      ?{left:60,top:720,width:h,height:52}
      :{left:720,top:90,width:52,height:h};
    const startY=fromBottom?h-12:20;
    const pull=(action,distance)=>{
      const y=startY+distance;
      if(portrait)ui.pointer(action,60+h-y,746,1,'pull');
      else ui.pointer(action,746,90+y,1,'pull');
    };
    pull('pointerdown',0);
    pull('pointermove',fromBottom?40:h*.67);
    assert.equal(ui.ids.pullLabel.textContent,'100%');
    assert.equal(ui.view.options.previewPower,100);
    assert.equal(ui.view.options.pull,1);
    assert.equal(ui.view.frame.rolling,false);
    pull('pointerup',fromBottom?40:h*.7);
    ui.tick();
    const {vx,vz}=ui.view.frame.balls[0];
    near(Math.hypot(vx,vz),7.2);
    assert.ok(engine.validFrame(ui.saved().frame));
    ui.settle();
  }
});

test('Snooker · tapping, returning or cancelling a pull never shoots or changes saved power',()=>{
  for(const end of ['tap','retract','left','pointercancel','lostpointercapture','hidden']){
    const ui=start(),before=ui.saved();
    ui.pointer('pointerdown',35,82,1,'pull');
    if(end!=='tap')ui.pointer('pointermove',35,225,1,'pull');
    if(end==='hidden'){ui.hide(true);ui.hide(false);}
    if(end==='pointercancel'||end==='lostpointercapture')ui.pointer(end,35,225,1,'pull');
    ui.pointer('pointerup',end==='left'?-40:35,end==='tap'?82:end==='retract'?84:225,1,'pull');
    ui.tick(20);
    assert.deepEqual(ui.saved(),before,end);
    assert.equal(ui.view.options.power,before.power);
    assert.equal(ui.view.options.pull,0);
    assert.equal(ui.ids.pull.disabled,false);
    assert.equal(ui.ids.pullLabel.textContent,'Pull');
    assert.equal(ui.view.frame.rolling,false);
  }
});

test('Snooker · holding Space draws the cue and releasing fires, unless cancelled first',()=>{
  const ui=start(new Map(),true),saved=ui.saved();
  ui.key('keydown','Space');
  ui.tick(20);
  assert.ok(ui.view.options.pull>0&&!ui.view.frame.rolling);
  ui.key('keydown','Escape');ui.key('keyup','Space');
  ui.tick(10);
  assert.deepEqual(ui.saved(),saved);
  assert.equal(ui.view.options.pull,0);
  ui.key('keydown','Space');
  ui.tick(40);
  const power=ui.view.options.power;
  assert.ok(power>0&&power<100);
  ui.key('keyup','Space');
  ui.tick();
  const cue=ui.view.frame.balls[0];
  assert.ok(ui.view.frame.rolling);
  near(Math.hypot(cue.vx,cue.vz),engine.cueSpeed(power,{x:0,y:0}));
});

test('Snooker · a tap never re-aims, dragging right swings the butt right around the white in every view',()=>{
  const ui=start(),white={...ui.view.frame.balls[0]};
  ui.view.position={x:-.4,z:-.6};
  for(const name of ['Cue','Table','Above']){
    assert.equal(ui.ids.angle.textContent,name);
    const initial=ui.saved().aim;
    ui.pointer('pointerdown',260,195);
    ui.pointer('pointerup',260,195);
    near(ui.view.options.angle,initial);
    near(ui.saved().aim,initial);
    ui.pointer('pointerdown',240,195);
    ui.pointer('pointermove',360,195);
    ui.pointer('pointerup',360,195);
    const right=ui.saved().aim;
    assert.ok(right<initial,name+' right drag');
    ui.pointer('pointerdown',360,195);
    ui.pointer('pointermove',240,195);
    ui.pointer('pointerup',240,195);
    assert.ok(ui.saved().aim>right,name+' left drag');
    assert.deepEqual(ui.view.frame.balls[0],white);
    ui.press('view');
  }
});

test('Snooker · overhead shaft drags follow the bearing of the butt around a fixed white',()=>{
  const ui=start(),cue=ui.view.frame.balls[0],initial=ui.saved().aim;
  ui.press('view');ui.press('view');
  const at=(angle)=>({x:cue.x-.4*Math.sin(angle),z:cue.z+.4*Math.cos(angle)});
  ui.view.position=at(initial);
  ui.pointer('pointerdown',320,160);
  ui.view.position=at(initial-.23);
  ui.pointer('pointermove',365,155);
  near(ui.view.options.angle,initial-.23);
  ui.pointer('pointerup',365,155);
  near(ui.saved().aim,initial-.23);
});

test('Snooker · cue-height drags, zoom and aim work independently',()=>{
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
  assert.ok(ui.saved().aim<initial.angle);
  const angle=ui.saved().aim;
  ui.pointer('pointerdown',50,140);
  ui.pointer('pointerdown',100,140,2);
  ui.pointer('pointermove',200,140,2);
  ui.pointer('pointerup',200,140,2);
  ui.pointer('pointerup',50,140);
  near(ui.view.options.zoom,1.65);
  near(ui.view.options.angle,angle);
  assert.ok(ui.view.options.focus);
});

test('Snooker · the rotated landscape table maps drag, placement, spin and cue pull in portrait',()=>{
  const ui=start(new Map(),true,true);
  const initial=ui.saved().aim;
  // CSS rotates clockwise. A drag down the physical screen is right on the cloth.
  ui.pointer('pointerdown',145,240);
  ui.pointer('pointermove',145,360);
  ui.pointer('pointerup',145,360);
  assert.ok(ui.saved().aim<initial);
  const prior=ui.saved().aim,height=ui.view.options.pitch;
  ui.pointer('pointerdown',145,360);
  ui.pointer('pointermove',220,360);
  ui.pointer('pointerup',220,360);
  near(ui.saved().aim,prior);
  assert.ok(ui.view.options.pitch>height);
  ui.press('place');
  ui.view.position={x:-.12,z:engine.BAULK+.1};
  ui.pointer('pointerdown',77.5,235);
  ui.pointer('pointerup',77.5,235);
  assert.deepEqual(ui.view.tap,[.25,.75]);
  near(ui.view.frame.balls[0].x,-.12);
  ui.pointer('pointerdown',60,110,1,'contact');
  ui.pointer('pointermove',76,122,1,'contact');
  ui.pointer('pointerup',76,122,1,'contact');
  const spin=ui.saved().spin;
  near(spin.x,.3);
  near(spin.y,.4);
  ui.pointer('pointerdown',288,80,1,'pull');
  ui.pointer('pointermove',148,80,1,'pull');
  const power=ui.view.options.power;
  assert.ok(power>50&&power<80);
  assert.equal(ui.ids.pullLabel.textContent,power+'%');
  ui.pointer('pointerup',148,80,1,'pull');
  ui.tick();
  assert.ok(ui.view.frame.rolling);
  const white=ui.view.frame.balls[0];
  near(Math.hypot(white.vx,white.vz),engine.cueSpeed(power,spin));
  ui.settle();
});

function applySpin(ui,x,y){
  assert.ok(!ui.ids.modal.open);
  ui.pointer('pointerdown',60,110,1,'contact');
  ui.pointer('pointermove',60+x*40,110-y*40,1,'contact');
  ui.pointer('pointerup',60+x*40,110-y*40,1,'contact');
  assert.ok(!ui.ids.modal.open);
}
test('Snooker · spin touch targets are bounded, survive relaunch and reset after one shot',()=>{
  let ui=start();
  applySpin(ui,1,1);
  near(Math.hypot(ui.saved().spin.x,ui.saved().spin.y),1);
  assert.match(ui.ids.spinValue.textContent,/Top.*Right.*100%/i);
  ui.press('centre');
  assert.deepEqual(ui.saved().spin,{x:0,y:0});
  applySpin(ui,-.4,-.8);
  ui=start(ui.storage,true);
  near(ui.view.options.spin.x,-.4);
  near(ui.view.options.spin.y,-.8);
  ui.shoot();ui.tick();
  assert.ok(ui.view.frame.shot.spin.side<0&&ui.view.frame.shot.spin.z>0);
  ui.settle();
  assert.deepEqual(ui.saved().spin,{x:0,y:0});
  assert.equal(ui.ids.marker.style.left,'50%');
  assert.equal(ui.ids.marker.style.top,'50%');
});

test('Snooker · touches on the inline spin pad and cue handle cannot interfere',()=>{
  const ui=start();
  ui.pointer('pointerdown',60,80,1,'contact');
  ui.pointer('pointerdown',30,82,2,'pull');
  ui.pointer('pointermove',30,190,2,'pull');
  ui.pointer('pointerup',30,190,2,'pull');
  ui.pointer('pointerup',60,80,1,'contact');
  ui.tick(10);
  assert.ok(!ui.view.frame.rolling);
  assert.equal(ui.ids.pullLabel.textContent,'Pull');
  near(ui.saved().spin.y,.75);
  ui.pointer('pointerdown',30,82,2,'pull');
  ui.pointer('pointermove',30,190,2,'pull');
  ui.pointer('pointerdown',20,120,1,'contact');
  ui.pointer('pointerup',20,120,1,'contact');
  near(ui.view.options.spin.x,0);near(ui.view.options.spin.y,.75);
  ui.pointer('pointercancel',30,190,2,'pull');
  near(ui.saved().spin.y,.75);
});

test('Snooker · all six drills can be completed through the UI without altering the two-player frame',()=>{
  let ui=start(new Map(),true);
  ui.press('new');ui.press('duo');ui.press('full');ui.press('start');
  ui.press('right');
  applySpin(ui,.2,.3);
  const before=ui.saved();
  ui.press('drills');ui.press('drill0');
  ui.shoot(1);ui.settle();
  assert.match(ui.ids.sheet.innerHTML,/Try again/);
  assert.deepEqual(ui.saved().completed,[]);
  ui.press('retry');
  const shots=[[30,0],[40,-61],[35,51],[40,0,.8],[56,0,-.8],[60,10]];
  for(const [index,[power,fine,y]] of shots.entries()){
    if(index)ui.press('advance');
    ui.slider('adjust',fine);
    if(y)applySpin(ui,0,y);
    ui.shoot(power);ui.tick(12);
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
  ui.shoot();ui.tick(20);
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

test('Rivals · choose any computer or cancel, keep the match through a drill, switch to pass-and-play',()=>{
 const ui=start();
 const original=ui.saved();
 ui.press('rivals');
 assert.equal(ui.ids.computer.attrs['aria-pressed'],'true');
 for(const {id,name} of computer.opponents){
  ui.press(id);
  assert.equal(ui.ids[id].attrs['aria-pressed'],'true');
  assert.equal(ui.ids.start.textContent,'Play '+name);
 }
 ui.press('cancel');
 assert.deepEqual(ui.saved(),original);
 ui.press('new');ui.press('computer');ui.press('ivy');ui.press('full');ui.press('start');
 assert.equal(ui.saved().rival,'ivy');
 assert.equal(ui.saved().frame.reds,15);
 assert.equal(ui.ids.oneLabel.textContent,'You');
 assert.equal(ui.ids.twoLabel.textContent,'Ivy');
 assert.ok(ui.ids.watch.hidden&&!ui.ids.pull.disabled);
 const saved=ui.saved();
 ui.press('drills');ui.press('drill1');
 assert.equal(ui.ids.oneLabel.textContent,'Drill');
 const back=start(ui.storage);
 back.press('drills');back.press('resume');
 assert.deepEqual(back.saved(),saved);
 assert.equal(back.ids.twoLabel.textContent,'Ivy');
 back.press('new');back.press('duo');back.press('start');
 assert.equal(back.saved().rival,undefined);
 assert.equal(back.ids.twoLabel.textContent,'Player 2');
});

test('Rivals · a foul triggers a visible reply, locked controls and automatic handback across reloads',()=>{
 const ui=start();
 ui.press('rivals');ui.press('ash');ui.press('start');
 ui.shoot(1);
 ui.tick(30);
 assert.equal(ui.view.frame.player,1);
 assert.ok(ui.saved().linedUp&&ui.ids.pull.disabled&&!ui.ids.watch.hidden);
 assert.equal(ui.view.options.focus,null);
 assert.equal(ui.ids.contact.attrs['aria-disabled'],'true');
 assert.equal(ui.ids.state.textContent,'Foul · No contact · +4 to Ash');
 assert.equal(ui.view.frame.scores[1],4);
 const lined=ui.saved();
 ui.pointer('pointerdown',30,82,1,'pull');
 ui.pointer('pointerup',30,280,1,'pull');
 ui.key('keydown','Space');ui.key('keyup','Space');
 ui.pointer('pointerdown',90,110,1,'contact');
 ui.pointer('pointerup',90,110,1,'contact');
 assert.deepEqual(ui.saved(),lined);
 ui.hide(true);ui.tick(100);
 assert.deepEqual(ui.saved(),lined);
 const resumed=start(ui.storage);
 assert.equal(resumed.view.options.angle,lined.aim);
 resumed.tick(42);
 assert.ok(resumed.view.options.pull>0&&!resumed.view.frame.rolling);
 resumed.tick(28);
 assert.ok(resumed.view.frame.rolling);
 assert.equal(resumed.ids.state.textContent,'Foul · No contact · +4 to Ash');
 assert.deepEqual(resumed.saved().frame.scores,[0,4]);
 resumed.press('watch');
 assert.equal(resumed.ids.rate.textContent,'3× speed');
 resumed.hide(true);
 const mid=resumed.saved();
 assert.ok(mid.frame.rolling&&!mid.linedUp&&mid.fast);
 const reloaded=start(resumed.storage);
 reloaded.settle();
 assert.equal(reloaded.saved().frame.player,0);
 assert.equal(reloaded.saved().power,1);
 assert.equal(reloaded.saved().frame.lastShot.player,1);
 assert.ok(reloaded.ids.watch.hidden&&!reloaded.ids.pull.disabled&&reloaded.view.options.focus);
});

function onBlack(player,rival='pip'){
 const frame=engine.createFrame(6,2);
 frame.target='black';frame.player=player;frame.inHand=false;
 for(const b of frame.balls)b.alive=b.id===0||b.id===6;
 Object.assign(frame.balls[0],{x:.18,z:0});
 Object.assign(frame.balls[6],{x:.54,z:0});
 return new Map([[storageKey,JSON.stringify({frame,rival,aim:Math.PI/2,fast:true})]]);
}

test('Rivals · beating a player records the win and offers the next opponent, including after reload',()=>{
 const ui=start(onBlack(0),true);
 ui.shoot(32);ui.settle();
 assert.match(ui.ids.sheet.innerHTML,/You win/);
 assert.deepEqual(ui.saved().beaten,['pip']);
 const next=start(ui.storage);
 assert.match(next.ids.sheet.innerHTML,/Challenge Ash/);
 next.press('nextRival');
 assert.equal(next.saved().rival,'ash');
 assert.equal(next.view.frame.player,0);
 assert.deepEqual(next.view.frame.scores,[0,0]);
 next.press('rivals');
 assert.match(next.ids.sheet.innerHTML,/Defeated/);
});

test('Rivals · a computer pot continues the break through the black and stops at the result',()=>{
 const storage=onBlack(1,'rowan');
 const save=JSON.parse(storage.get(storageKey)),f=save.frame;
 f.target='pink';
 Object.assign(f.balls[5],{alive:true,x:.54,z:0});
 Object.assign(f.balls[6],{x:-.54,z:0});
 storage.set(storageKey,JSON.stringify(save));
 const ui=start(storage,true);
 ui.settle();
 assert.ok(ui.view.frame.over);
 assert.equal(ui.view.frame.scores[1],13);
 assert.match(ui.ids.sheet.innerHTML,/Rowan wins/);
 assert.ok(ui.ids.watch.hidden);
 ui.press('rematch');
 assert.equal(ui.saved().rival,'rowan');
 assert.equal(ui.saved().frame.player,0);
 assert.ok(!ui.ids.pull.disabled);
});
