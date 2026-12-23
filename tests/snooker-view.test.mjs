import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as T from '../dist/three.module.min.js';
import * as engine from '../dist/snooker-engine.js';
import {tableCamera,createView} from '../dist/snooker-view.js';

const {createFrame,W,L,R}=engine;
const opts={yaw:0,pitch:1.04,zoom:1,angle:Math.atan2(-.08,2.21),pull:0,power:72,placing:false,hideCue:false};
const viewports=[[290,280],[370,515],[410,650],[600,300],[960,620],[1120,480]];

test('portrait and landscape projections fit the rails while orbiting at default zoom',()=>{
  const {camera,update}=tableCamera(),frame=createFrame(15);
  for(const [w,h] of viewports)for(const pitch of [.27,.42,.7,1.04,Math.PI/2]){
    for(let i=0;i<24;i++){
      const yaw=i*Math.PI/12;
      update(w,h,frame,{...opts,yaw,pitch});
      for(const sx of [-1,1])for(const sz of [-1,1]){
        for(const [margin,y] of [[.1185,.043],[.13,.027],[0,0]]){
          const p=new T.Vector3(sx*(W/2+margin),y,sz*(L/2+margin)).project(camera);
          assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1,
            'Clipped rail at '+[w,h,yaw,pitch,margin,p.x,p.y].join(', '));
        }
      }
    }
  }
});

test('screen-to-table aiming round trips ball centres through zoom, focus and camera changes',()=>{
  const {camera,update,point}=tableCamera(),frame=createFrame(15);
  for(const [w,h] of viewports){
    for(const config of [opts,{...opts,yaw:1.2,pitch:.6},{...opts,zoom:1.45,yaw:-2},
                         {...opts,focus:{x:.14,z:-.8},zoom:1.8,pitch:1.45}]){
      update(w,h,frame,config);
      let visible=0;
      for(const b of frame.balls){
        const position=new T.Vector3(b.x,R,b.z),p=position.clone().project(camera);
        if(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>1)continue;
        const aim=point((p.x+1)/2,(1-p.y)/2);
        assert.ok(aim&&aim.distanceTo(position)<1e-8);
        visible++;
      }
      assert.ok(visible>0);
    }
  }
});

test('cue view keeps the white and aim line centred at every bearing',()=>{
  const {camera,update}=tableCamera(),frame=createFrame(),cue=frame.balls[0];
  for(const [w,h] of viewports)for(let i=0;i<24;i++){
    const angle=i*Math.PI/12,dx=Math.sin(angle),dz=-Math.cos(angle);
    const focus={x:cue.x+.6*dx,z:cue.z+.6*dz};
    update(w,h,frame,{...opts,yaw:-angle,pitch:.42,zoom:w>1.14*h?1.95:2.1,focus});
    const p=new T.Vector3(cue.x,R,cue.z).project(camera);
    const q=new T.Vector3(focus.x,R,focus.z).project(camera);
    assert.ok(Math.abs(p.x)<1e-8&&Math.abs(q.x)<1e-8);
    assert.ok(p.y<q.y&&p.y>-1&&q.y<1);
  }
});

// Check the real paint paths without a GPU, browser or image comparison.
function drawingContext(){
  const stats={arcs:[],dashes:[],transforms:[],gradients:0};
  const finite=(...args)=>{assert.ok(args.every(Number.isFinite));};
  function gradient(...args){
    finite(...args);stats.gradients++;
    return {addColorStop(offset,colour){assert.ok(offset>=0&&offset<=1&&typeof colour==='string');}};
  }
  return {
    stats,save(){},restore(){},beginPath(){},closePath(){},stroke(){},fill(){},
    moveTo:finite,lineTo:finite,fillRect:finite,strokeRect:finite,scale:finite,
    rotate:finite,translate:finite,bezierCurveTo:finite,
    arc(...args){finite(...args.slice(0,5));stats.arcs.push(args);},
    createRadialGradient:gradient,createLinearGradient:gradient,
    getImageData(){return {data:new Uint8ClampedArray(128)};},putImageData(){},
    setTransform(...args){finite(...args);stats.transforms.push(args);},
    setLineDash(dash){finite(...dash);stats.dashes.push(dash);}
  };
}

test('Canvas fallback sizes for DPR, renders the cue and balls and suppresses guides in motion',()=>{
  const original=globalThis.window;
  try{
    globalThis.window={devicePixelRatio:3};
    const ctx=drawingContext();
    const canvas={clientWidth:375,clientHeight:512,getContext:name=>name==='2d'?ctx:null};
    const view=createView(canvas),frame=createFrame(15);
    assert.equal(view.gpu,false);
    view.render(frame,opts);
    assert.deepEqual([canvas.width,canvas.height],[750,1024]);
    assert.ok(ctx.stats.arcs.length>=frame.balls.length);
    assert.ok(ctx.stats.gradients>=frame.balls.length);
    assert.ok(ctx.stats.dashes.some(d=>d.length));
    const {camera,update}=tableCamera();
    update(canvas.clientWidth,canvas.clientHeight,frame,opts);
    const cue=frame.balls[0],p=new T.Vector3(cue.x,R,cue.z).project(camera);
    const x=(p.x+1)/2,y=(1-p.y)/2;
    assert.ok(ctx.stats.arcs.some(([u,v])=>Math.hypot(u-x*canvas.clientWidth,v-y*canvas.clientHeight)<1e-7));
    assert.ok(view.point(x,y).distanceTo(new T.Vector3(cue.x,R,cue.z))<1e-7);
    canvas.clientWidth=830;canvas.clientHeight=390;
    view.render(frame,{...opts,yaw:Math.PI/2,placing:true});
    assert.equal(ctx.stats.transforms.length,2);
    engine.shoot(frame,-.08,-2.21,4);
    engine.step(frame,.1);
    ctx.stats.dashes.length=0;
    view.render(frame,{...opts,yaw:1.4,pitch:.6});
    assert.equal(ctx.stats.dashes.length,0);
  }finally{
    if(original===undefined)delete globalThis.window;
    else globalThis.window=original;
  }
});

test('Three.js scene tracks the moving balls, both racks, cue, aim guides and potted state',()=>{
  // Run the unexported scene builder against Three.js. Stub only the texture
  // canvases and the final renderer, preserving geometry and camera math.
  const source=readFileSync(new URL('../dist/snooker-view.js',import.meta.url),'utf8')
    .replace(/^import .*$/gm,'').replace(/^export /gm,'');
  const document={createElement(type){
    assert.equal(type,'canvas');
    return {getContext(kind){assert.equal(kind,'2d');return drawingContext();}};
  }};
  const buildScene=vm.runInNewContext(source+'\nbuildScene',{T,document,...engine});
  const {camera,update}=tableCamera();
  let scene;
  const draw=buildScene({render(world,active){
    assert.equal(active,camera);
    scene=world;
    world.updateMatrixWorld(true);
    world.traverse(o=>{
      assert.ok(o.matrixWorld.elements.every(Number.isFinite));
      if(o.isLine)for(const attr of Object.values(o.geometry.attributes))assert.ok(attr.array.every(Number.isFinite));
    });
  }},camera);
  const check=(frame,settings=opts)=>{
    update(700,400,frame,settings);
    draw(frame,settings);
    const meshes=scene.children.filter(o=>o.geometry?.type==='SphereGeometry');
    assert.equal(meshes.filter(o=>o.visible).length,frame.balls.filter(b=>b.alive).length);
    for(const b of frame.balls){
      if(b.alive)assert.ok(meshes[b.id].position.distanceTo(new T.Vector3(b.x,R,b.z))<1e-10);
    }
  };
  const frame=createFrame(6);
  check(frame);
  const groups=scene.children.filter(o=>o.isGroup);
  const guide=groups.find(g=>g.children.some(o=>o.isLine));
  const cue=groups.find(g=>g!==guide);
  assert.ok(cue.visible&&guide.visible);
  const hit=engine.predict(frame,Math.sin(opts.angle),-Math.cos(opts.angle));
  const ghost=guide.children.find(o=>o.geometry?.type==='RingGeometry');
  assert.ok(Math.hypot(hit.x-ghost.position.x,hit.z-ghost.position.z)<1e-8);
  const start=cue.position.clone();
  check(frame,{...opts,pull:1});
  assert.ok(cue.position.distanceTo(start)>.1);
  engine.shoot(frame,-.08,-2.21,4);
  engine.step(frame,.17);
  check(frame);
  assert.ok(!cue.visible&&!guide.visible);
  const full=createFrame(15,2);
  check(full);
  full.balls[8].alive=false;
  check(full,{...opts,hideCue:true});
  assert.ok(!cue.visible&&!guide.visible);
  check(createFrame(6));
});
