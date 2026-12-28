import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as T from '../dist/three.module.min.js';
import * as engine from '../dist/snooker-engine.js';
import * as table from '../dist/snooker-table.js';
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

test('the close camera keeps the white low and visible at every cushion, zoom and angle',()=>{
  const {camera,update,point}=tableCamera(),frame=createFrame(),cue=frame.balls[0];
  for(const [w,h] of viewports)for(const pitch of [.1,.32,.6,.9])for(const zoom of [.8,1,1.65]){
    for(const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2,Math.PI*.73]){
      const dx=Math.sin(angle),dz=-Math.cos(angle);
      for(const inset of [R,.06,.12,.6]){
        cue.x=-Math.sign(dx)*(W/2-inset);cue.z=-Math.sign(dz)*(L/2-inset);
        const focus={x:cue.x+.6*dx,z:cue.z+.6*dz};
        update(w,h,frame,{...opts,yaw:-angle,angle,pitch,zoom,focus});
        const centre=new T.Vector3(cue.x,R,cue.z),p=centre.clone().project(camera);
        const ballSize=camera.projectionMatrix.elements[5]*R/centre.distanceTo(camera.position);
        assert.ok(Math.abs(p.x)<1e-8&&Math.abs(p.y+.44)<1e-8);
        assert.ok(point(.5,.72).distanceTo(centre)<1e-8);
        if(zoom===1&&pitch===.32)assert.ok(ballSize>=.079&&ballSize<=.093);
        const far=new T.Vector3(cue.x+4*dx,R,cue.z+4*dz).project(camera);
        assert.ok(far.y<.92&&far.y>p.y);
        assert.ok(Math.abs(far.x)<1e-8);
      }
    }
  }
});

test('the shot view stays anchored during impact and eases onto the standard table projection',()=>{
  const {camera,update}=tableCamera(),frame=createFrame();
  const origin={...frame.balls[0]},table={yaw:1.55,pitch:.94};
  const config={...opts,yaw:3*Math.PI,angle:-3*Math.PI,pitch:.35,focus:true,origin,table};
  for(const [w,h] of viewports){
    update(w,h,frame,config);
    const eye=camera.position.clone();
    frame.balls[0].x+=.02;
    update(w,h,frame,config);
    assert.ok(camera.position.distanceTo(eye)<1e-9);
    for(let i=1;i<=80;i++){
      const before=camera.position.clone();
      update(w,h,frame,{...config,overview:i/80});
      assert.ok(camera.position.distanceTo(before)<.65);
    }
    const p=new T.Vector3(.5,R,1).project(camera);
    update(w,h,frame,{...opts,...table});
    assert.ok(p.distanceTo(new T.Vector3(.5,R,1).project(camera))<1e-9);
  }
});

test('a white resting on a pocket shelf remains visible in low Cue view',()=>{
  const {camera,update,point}=tableCamera(),frame=createFrame(),cue=frame.balls[0];
  for(const hole of table.holes){
    const len=Math.hypot(hole.x,hole.z),dx=hole.x/len,dz=hole.z/len;
    cue.x=hole.x-(hole.r+.001)*dx;cue.z=hole.z-(hole.r+.001)*dz;
    const centre=new T.Vector3(cue.x,R,cue.z);
    for(const [w,h] of viewports)for(const yaw of [Math.atan2(dx,dz),Math.atan2(dx,dz)+.2]){
      update(w,h,frame,{...opts,pitch:.10,yaw,angle:-yaw,focus:true,zoom:1.6});
      assert.ok(point(.5,.72).distanceTo(centre)<1e-8);
      assert.ok(camera.position.y>3*R);
      assert.ok(camera.projectionMatrix.elements.every(Number.isFinite));
    }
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
    stats,save(){},restore(){},beginPath(){},closePath(){},stroke(){},fill(){},clip(){},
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
    const low={...opts,pitch:.32,yaw:0,angle:0,focus:true,spin:{x:.5,y:-.5},pull:1,power:4};
    const turn=createFrame(15);
    turn.balls[0].z=-1.42; // Most of the table is now behind the eye.
    for(const pitch of [.1,.32,.9])for(const zoom of [.8,1.65]){
      view.render(turn,{...low,pitch,zoom});
      assert.ok(view.point(.5,.72).distanceTo(new T.Vector3(turn.balls[0].x,R,-1.42))<1e-7);
    }
    canvas.clientWidth=830;canvas.clientHeight=390;
    view.render(frame,{...opts,yaw:Math.PI/2,placing:true});
    assert.equal(ctx.stats.transforms.length,2);
    engine.shoot(frame,-.08,-2.21,4);
    engine.step(frame,.1);
    ctx.stats.dashes.length=0;
    view.render(frame,{...opts,yaw:1.4,pitch:.6});
    assert.equal(ctx.stats.dashes.length,0);
    const {x:x0,z:z0,r}=table.holes[3];
    frame.balls[7].alive=false;
    frame.shot.drops={7:{x:x0-r,z:z0,dx:1,dz:0,time:.1,speed:.2}};
    view.render(frame,{...opts,pitch:1.3});
  }finally{
    if(original===undefined)delete globalThis.window;
    else globalThis.window=original;
  }
});

function sceneBuilder(){
  // Run the unexported scene builder against Three.js. Stub only the texture
  // canvases and the final renderer, preserving geometry and camera math.
  const source=readFileSync(new URL('../dist/snooker-view.js',import.meta.url),'utf8')
    .replace(/^import .*$/gm,'').replace(/^export /gm,'');
  const document={createElement(type){
    assert.equal(type,'canvas');
    return {getContext(kind){assert.equal(kind,'2d');return drawingContext();}};
  }};
  return vm.runInNewContext(source+'\nbuildScene',{T,document,...engine,...table});
}

test('Three.js scene tracks the moving balls, both racks, cue, aim guides and potted state',()=>{
  const buildScene=sceneBuilder();
  const {camera,update}=tableCamera();
  let scene;
  const draw=buildScene({render(world,active){
    assert.equal(active,camera);
    scene=world;
    world.updateMatrixWorld(true);
    world.traverse(o=>{
      assert.ok(o.matrixWorld.elements.every(Number.isFinite));
      if(o.isLine||o.parent?.isGroup)for(const attr of Object.values(o.geometry.attributes))assert.ok(attr.array.every(Number.isFinite));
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
  const close={...opts,focus:true,yaw:0,angle:0,pitch:.32};
  const white=frame.balls[0];
  const side=white.x,marker=guide.children.find(c=>c.geometry.type==='CircleGeometry');
  assert.equal(marker.visible,false);
  check(frame,{...close,spin:{x:.8,y:.6}});
  assert.ok(cue.position.x>side&&cue.position.y>R);
  assert.ok(marker.visible&&marker.position.x>side&&marker.position.y>R);
  assert.ok(Math.abs(marker.position.distanceTo(new T.Vector3(side,R,white.z))-R)<1e-8);
  check(frame,{...close,spin:{x:-.8,y:-.6}});
  assert.ok(cue.position.x<side&&cue.position.y<R);
  const cut=createFrame();cut.balls[0].x=.026;cut.balls[0].z=.45;
  check(cut,close);
  const trails=guide.children.filter(c=>c.geometry.type==='BufferGeometry'&&c.isMesh);
  assert.equal(trails.length,3);
  assert.ok(trails.every(t=>t.visible&&t.geometry.drawRange.count>=6));
  check(frame,{...close,power:1});
  assert.equal(trails.filter(t=>t.visible).length,1);
  assert.ok(guide.children.find(c=>c.isLine).visible);
  for(const rail of [R,.1,.26,1])for(const pitch of [.10,.32,.9]){
    const around=createFrame();
    around.balls[0].z=L/2-rail;
    check(around,{...close,pull:1,pitch,zoom:1.65,spin:{x:0,y:-1}});
    const tip=cue.position.clone().project(camera);
    const shaft=cue.localToWorld(new T.Vector3(0,0,.03)).project(camera);
    assert.ok(tip.y>-.95&&tip.y<-.4&&Math.abs(tip.x)<1e-8);
    assert.ok(shaft.y<tip.y);
  }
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

function fixture(){
  const {camera,update}=tableCamera(),build=sceneBuilder();
  let scene;
  const draw=build({render(world){scene=world;scene.updateMatrixWorld(true);}},camera);
  return (frame,settings=opts)=>{
    update(720,480,frame,settings);
    draw(frame,settings);
    return scene;
  };
}

test('the cloth, cabinet, curved nose and leather match all six physical pocket mouths',()=>{
  const scene=fixture()(createFrame());
  const tableMeshes=scene.children.filter(o=>o.isMesh&&!o.material.transparent&&o.geometry.type!=='SphereGeometry');
  const down=new T.Vector3(0,-1,0),ray=new T.Raycaster();
  function surfaceAt(x,z){
    ray.set(new T.Vector3(x,1,z),down);
    return ray.intersectObjects(tableMeshes,false)[0].point.y;
  }
  for(const {x,z,r} of table.holes){
    assert.ok(surfaceAt(x,z)<-.15,'the centre is an open well');
    for(let i=0;i<16;i++){
      const ux=Math.sin(i*Math.PI/8),uz=Math.cos(i*Math.PI/8);
      assert.ok(surfaceAt(x+.8*r*ux,z+.8*r*uz)<-.02,'no raised surfaces span the hole');
      assert.ok(surfaceAt(x+1.18*r*ux,z+1.18*r*uz)>-.001,'no gaps around lip or leather');
    }
  }
  const pads=scene.children.filter(o=>o.name==='Cushion');
  assert.equal(pads.length,6);
  for(const [index,nose] of table.rails.entries()){
    const pad=pads[index],verts=pad.geometry.attributes.position;
    const points=Array.from({length:verts.count},(_,i)=>pad.localToWorld(new T.Vector3().fromBufferAttribute(verts,i)));
    for(const {x,z} of nose)assert.ok(points.some(p=>Math.hypot(p.x-x,p.z-z,p.y-.034)<1e-6));
  }
});

test('a potted ball falls through the shelf and darkens before disappearing',()=>{
  const draw=fixture(),frame=createFrame(),ball=frame.balls[7];
  ball.alive=false;frame.rolling=true;
  const sphere=scene=>scene.children.filter(o=>o.geometry?.type==='SphereGeometry')[7];
  for(const hole of table.holes){
    const len=Math.hypot(hole.x,hole.z),dx=hole.x/len,dz=hole.z/len;
    const drop={x:hole.x-dx*hole.r,z:hole.z-dz*hole.r,dx,dz,time:0,speed:.7};
    frame.shot={drops:{7:drop}};
    let previous=Infinity;
    for(const time of [0,.03,.06,.09,.13,.17]){
      drop.time=time;
      const mesh=sphere(draw(frame)),p=mesh.position;
      assert.ok(mesh.visible&&p.y<previous);
      assert.ok(Math.hypot(hole.x-p.x,hole.z-p.z)<=hole.r+1e-6);
      if(time>.08)assert.ok(p.y<0);
      if(time>.15)assert.equal(mesh.material.color.r,0);
      previous=p.y;
    }
  }
  frame.shot.drops={};
  assert.ok(!sphere(draw(frame)).visible);
});

test('the feathered object guide widens with cut angle while the cue and white guides stay crisp',()=>{
  const draw=fixture();
  function measure(offset){
    const f=createFrame();
    f.balls[0].x=offset;f.balls[0].z=.45;
    const scene=draw(f,{...opts,angle:0,pitch:Math.PI/2});
    const fan=scene.getObjectByName('Object prediction');
    assert.ok(fan.visible&&fan.material.map.image.height===128);
    const trails=fan.parent.children.filter(o=>o.isMesh&&o.geometry.type==='BufferGeometry'&&o!==fan);
    assert.ok(trails.every(t=>t.material.map.image.height===2));
    const {attributes,drawRange}=fan.geometry,idx=drawRange.count/6*2;
    const at=i=>new T.Vector3().fromBufferAttribute(attributes.position,i);
    assert.ok(at(idx).distanceTo(at(idx+1))>at(0).distanceTo(at(1)));
    assert.ok(Math.abs(attributes.uv.getX(idx)-1)<1e-6);
    return at(idx).distanceTo(at(idx+1));
  }
  assert.ok(measure(.047)>2*measure(.005));
});

test('the camera pulls back to show all six pockets clear of the landscape controls',()=>{
  const {camera,update}=tableCamera(),frame=createFrame();
  for(const [w,h] of [[532,214],[748,278],[864,330],[1024,654]]){
    const gutter={left:104/w,right:64/w};
    const overview={yaw:Math.PI/2,pitch:.94,gutter};
    for(const settings of [overview,{...opts,focus:true,overview:1,table:overview}]){
      update(w,h,frame,settings);
      for(const hole of table.holes){
        const p=new T.Vector3(hole.x,0,hole.z).project(camera);
        const pixel=(p.x+1)*w/2;
        assert.ok(pixel>104&&pixel<w-64&&Math.abs(p.y)<1);
      }
    }
  }
});
