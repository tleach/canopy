import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/three.module.min.js';
import {holes} from '../dist/golf-course.js';
import {makeLandscape} from '../dist/golf-landscape.js';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' vs '+expected);

test('Pinewater · terrainHeight follows both triangles of the rendered mesh on every hole',()=>{
 const scene=new T.Scene();
 for(const h of holes){
  const {flag,terrainHeight,dispose}=makeLandscape(T,scene,h);
  const surface=scene.getObjectByName('Pinewater terrain');
  const points=surface.geometry.getAttribute('position'),index=surface.geometry.index;
  // Sample the actual Float32 data independently of the cell lookup. An odd
  // stride includes both halves of a cell as well as many different slopes.
  for(let i=0;i<index.count;i+=3*103){
   const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
   for(const [u,v] of [[1,0],[.57,.14],[.5,.5],[.23,.66]]){
    const sample=coord=>points[coord](a)*u+points[coord](b)*v+points[coord](c)*(1-u-v);
    near(terrainHeight(sample('getX'),sample('getZ')),sample('getY'));
   }
  }
  for(const i of [0,points.count-1]){
   near(terrainHeight(points.getX(i),points.getZ(i)),points.getY(i));
  }
  near(flag.position.y,terrainHeight(h.pin.x,h.pin.z));
  const materials=surface.material.uniforms;
  assert.ok(materials.shadeAtlas.value.image.data.some(v=>v>128));
  assert.ok(materials.shadeAtlas.value.image.data.some(v=>v===0));
  const sizes=[materials.shadeAtlas.value.image.width,materials.shadeAtlas.value.image.height];
  assert.ok(Math.max(...sizes)<=4096);
  dispose();assert.equal(scene.children.length,0);
 }
});

test('Pinewater · local textures freed, shared sky preserved, dynamic fog and flag update before drawing',()=>{
 const scene=new T.Scene(),sky=new T.Texture({width:512,height:256});
 scene.userData={sky};
 scene.fog=new T.FogExp2(0xadc4d2,.002);
 const {flag,dispose}=makeLandscape(T,scene,holes[2]);
 const surface=scene.getObjectByName('Pinewater terrain'),u=surface.material.uniforms;
 const local=new T.Texture();
 surface.parent.add(new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({map:local})));
 const freed=[];
 for(const resource of [sky,local,u.shadeAtlas.value,u.grain.value])resource.addEventListener('dispose',()=>freed.push(resource));
 surface.onBeforeRender({outputColorSpace:T.SRGBColorSpace});
 assert.equal(u.pinUp.value,1);assert.equal(u.skyMap.value,sky);assert.equal(u.skyReady.value,1);
 near(u.density.value,.002);near(u.haze.value.r,scene.fog.color.clone().convertLinearToSRGB().r);
 scene.fog.density=.004;flag.visible=false;surface.onBeforeRender();
 near(u.density.value,.004);assert.equal(u.pinUp.value,0);
 dispose();
 assert.equal(freed.length,3);
 assert.ok(freed.includes(u.grain.value)&&freed.includes(u.shadeAtlas.value)&&freed.includes(local));
});
