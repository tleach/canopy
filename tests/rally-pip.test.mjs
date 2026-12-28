import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/three.module.min.js';
import {makePip} from '../dist/rally-pip.js';

function meshes(root){
 const parts=[];
 root.traverse(node=>{if(node.isMesh)parts.push(node);});
 return parts;
}

test('Rally · Pip fits behind the far edge, with an unobstructed face at table height',()=>{
 const {root}=makePip();
 const head=root.getObjectByName('Head');
 root.position.set(.08,0,-1.72);root.updateMatrixWorld(true);
 const box=new T.Box3().setFromObject(head,true);
 assert.ok(box.max.z < -1.4,'nose stays on the far side of the end line');
 assert.ok(box.max.y>.74&&box.max.y<.84);
 const width=box.max.x-box.min.x;
 assert.ok(width>.53&&width<.61);
 const camera=new T.PerspectiveCamera(32,390/680,.1,10);
 camera.position.set(0,1.6,3.4);camera.lookAt(0,.05,0);camera.updateMatrixWorld();
 const ndc=(x,y,z)=>new T.Vector3(x,y,z).project(camera);
 const net=ndc(0,.1525,0);
 const chin=ndc(root.position.x,box.min.y,box.min.z);
 assert.ok(chin.y>net.y,'face is above the net');
 const pixels=(ndc(box.max.x,.47,-1.72).x-ndc(box.min.x,.47,-1.72).x)*390/2;
 assert.ok(pixels>70,'readable face on a small screen');
});

test('Rally · low mobile geometry budget, no external textures or rebuilds while playing',()=>{
 const {root,pose}=makePip();
 const parts=meshes(root),geometries=parts.map(m=>m.geometry);
 assert.ok(parts.length<=20);
 assert.ok(geometries.reduce((n,g)=>n+g.index.count/3,0)<16000);
 for(const m of parts){
  assert.equal(m.material.map,null);
  assert.ok(m.material.vertexColors);
  const {position,normal,color}=m.geometry.attributes;
  assert.equal(position.count,normal.count);
  assert.equal(color.count,normal.count);
  assert.ok(m.geometry.index.array.every(i=>i<position.count));
  for(const attr of [position,normal,color])assert.ok(attr.array.every(Number.isFinite));
 }
 for(let k=0;k<120;k++){
  pose({time:k/16,lookX:Math.sin(k*.27),lookY:Math.cos(k*.32),swing:k%15/14,
   mood:['idle','won','lost'][Math.floor(k/40)]});
  root.updateMatrixWorld(true);
  for(const [i,m] of parts.entries()){
   assert.equal(m.geometry,geometries[i]);
   assert.ok(m.matrixWorld.elements.every(Number.isFinite));
  }
 }
});

test('Rally · gaze, strokes and reactions preserve controller placement and reset from the same clock',()=>{
 const {root,pose}=makePip(),head=root.getObjectByName('Head');
 root.position.set(-.34,0,-1.72);
 const snapshot=()=>{
  root.updateMatrixWorld(true);
  return meshes(root).map(m=>[m.visible,...m.matrixWorld.elements]);
 };
 pose({time:2,lookX:1});
 const right=snapshot();
 assert.ok(head.rotation.y>0);
 pose({time:2,lookX:-1});
 assert.ok(head.rotation.y<0);
 pose({time:2,lookX:1,swing:1});
 assert.notDeepEqual(snapshot(),right);
 pose({time:2,mood:'won'});
 const win=snapshot();
 pose({time:2,mood:'lost'});
 assert.notDeepEqual(snapshot(),win);
 pose({time:2,lookX:1});
 assert.deepEqual(snapshot(),right);
 assert.deepEqual(root.position.toArray(),[-.34,0,-1.72]);
});
